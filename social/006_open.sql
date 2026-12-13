begin;

-- A migração não abre cadastros sozinha e não muda o modo numa reaplicação.
create table if not exists tomo_private.registration (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into tomo_private.registration default values on conflict do nothing;
create table if not exists tomo_private.suspended (
  id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists tomo_private.daily_usage (
  id uuid primary key references tomo_social.participants(id) on delete cascade,
  day date not null,
  requests integer not null default 0,
  invitations integer not null default 0
);
alter table tomo_private.registration enable row level security;
alter table tomo_private.suspended enable row level security;
alter table tomo_private.daily_usage enable row level security;
revoke all on tomo_private.registration,tomo_private.suspended,tomo_private.daily_usage
  from public,anon,authenticated;

-- Administração somente pelo proprietário do banco, fora do esquema da API.
create or replace function tomo_private.set_registration(enabled boolean) returns boolean
language plpgsql set search_path = pg_catalog as $$
begin
  update tomo_private.registration set enabled=$1 where singleton;
  return found;
end $$;

create or replace function tomo_private.set_suspended(account uuid, suspended boolean) returns boolean
language plpgsql set search_path = pg_catalog as $$
begin
  perform 1 from auth.users where id=$1 for update;
  if not found or $2 is null then return false; end if;
  if $2 then
    insert into tomo_private.suspended values($1) on conflict do nothing;
    delete from auth.flow_state where user_id=$1;
    delete from auth.sessions where user_id=$1;
  else
    delete from tomo_private.suspended where id=$1;
  end if;
  return true;
end $$;

create or replace function tomo_private.guard_signup() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.raw_app_meta_data->>'provider' is distinct from 'google'
    or nullif(btrim(new.email),'') is null
    or not exists(select from tomo_private.registration where enabled for share) then
    raise exception 'Cadastro indisponível' using errcode='42501';
  end if;
  return new;
end $$;

-- O Auth cria a identidade depois do cadastro. Exigir a confirmação ao
-- abrir a sessão e revalidá-la nas chamadas, sem confiar no perfil editável.
create or replace function tomo_private.verified(account uuid) returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select exists(
    select from auth.users u join auth.identities i on i.user_id=u.id
    where u.id=$1 and i.provider='google' and u.email_confirmed_at is not null
      and lower(i.identity_data->>'email')=lower(u.email)
      and i.identity_data->>'email_verified'='true'
      and not exists(select from tomo_private.suspended s where s.id=u.id)
  )
$$;

create or replace function tomo_private.guard_session() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform 1 from auth.users where id=new.user_id for share;
  if not tomo_private.verified(new.user_id) then
    raise exception 'Acesso indisponível' using errcode='42501';
  end if;
  insert into tomo_social.participants(id) values(new.user_id) on conflict do nothing;
  return new;
end $$;

create or replace function tomo_private.actor(out uid uuid, out digest bytea)
language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  select u.id,sha256(convert_to(lower(u.email),'UTF8')) into uid,digest
    from auth.users u join auth.sessions s on s.user_id=u.id
    join tomo_social.participants p on p.id=u.id
    where u.id=auth.uid() and tomo_private.verified(u.id)
      and s.id::text=(current_setting('request.jwt.claims',true)::jsonb->>'session_id');
  if uid is null then raise exception 'Sessão encerrada' using errcode='42501'; end if;
end $$;

-- Uma linha por usuário. O upsert serializa eventos concorrentes e o
-- contador só vira na mudança de dia UTC. Cancelar um pedido não devolve cota.
create or replace function tomo_private.charge(account uuid, requests integer, invitations integer)
returns void language plpgsql set search_path = pg_catalog as $$
declare usage_row tomo_private.daily_usage;
begin
  insert into tomo_private.daily_usage as d values($1,(now() at time zone 'UTC')::date,$2,$3)
    on conflict(id) do update set
      day=excluded.day,
      requests=case when d.day=excluded.day then d.requests+$2 else $2 end,
      invitations=case when d.day=excluded.day then d.invitations+$3 else $3 end
    returning * into usage_row;
  if usage_row.requests>30 then raise exception 'request_limit'; end if;
  if usage_row.invitations>100 then raise exception 'invite_limit'; end if;
end $$;

revoke all on function tomo_private.set_registration(boolean),tomo_private.set_suspended(uuid,boolean),
  tomo_private.verified(uuid),tomo_private.charge(uuid,integer,integer),tomo_private.guard_signup(),
  tomo_private.guard_session(),tomo_private.actor() from public,anon,authenticated;

create or replace function tomo_social.social_delete(confirmation text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  if confirmation is distinct from 'EXCLUIR' then return false; end if;
  lock table tomo_private.blocks in share row exclusive mode;
  select * into me from tomo_private.actor();
  perform 1 from auth.users where id=me.uid for update;
  -- Os convites por e-mail pendentes não têm uma FK para a conta.
  delete from tomo_private.readers where target=me.digest and account_id is null and reader_id is null;
  delete from tomo_private.invites where email_hash=me.digest;
  delete from auth.flow_state where user_id=me.uid;
  -- Cascatas removem sessões, tokens associados, identidades, perfil,
  -- amizades, bloqueios, cotas, coleções e vínculos de leitura.
  delete from auth.users where id=me.uid;
  return found;
end $$;
revoke all on function tomo_social.social_delete(text) from public,anon,authenticated;
grant execute on function tomo_social.social_delete(text) to authenticated;

create or replace function tomo_social.social_action(handle text,action text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record; other uuid; other_digest bytea;
begin
  select * into me from tomo_private.actor();
  if not exists(select from tomo_private.profiles p where p.id=me.uid) then return false; end if;
  -- Um bloqueio deve ser ordenado em relação a convites concorrentes, inclusive por e-mail.
  if action in ('block','unblock') then
    lock table tomo_private.blocks in share row exclusive mode;
  else
    lock table tomo_private.blocks in share mode;
  end if;
  select p.id,sha256(convert_to(lower(u.email),'UTF8')) into other,other_digest
    from tomo_private.profiles p join auth.users u on u.id=p.id
    where p.handle=tomo_private.normalize_handle($1) and p.id<>me.uid;
  if not found then return false; end if;

  if action='unblock' then
    delete from tomo_private.blocks where blocker=me.uid and blocked=other;
    return found;
  elsif action='block' then
    insert into tomo_private.blocks values(me.uid,other) on conflict do nothing;
    if not found then return false; end if;
    delete from tomo_private.friendships where
      (sender=me.uid and recipient=other) or (sender=other and recipient=me.uid);
    delete from tomo_private.readers r using tomo_social.shared_shelves s
      where r.shelf_id=s.id and (
        (s.owner_id=me.uid and (r.reader_id=other or r.account_id=other or r.target=other_digest)) or
        (s.owner_id=other and (r.reader_id=me.uid or r.account_id=me.uid or r.target=me.digest))
      );
    return true;
  end if;
  if exists(select from tomo_private.blocks where
      (blocker=me.uid and blocked=other) or (blocker=other and blocked=me.uid)) then return false; end if;

  if action in ('request','accept') then
    if not tomo_private.verified(other) then return false; end if;
    -- Ordenar os dois perfis impede que aceites simultâneos excedam a cota.
    perform 1 from tomo_private.profiles where id in (me.uid,other) order by id for update;
    if exists(select from tomo_private.profiles p where p.id in (me.uid,other)
      and (select count(*) from tomo_private.friendships f
        where f.accepted and p.id in (f.sender,f.recipient)) >= 200)
    then raise exception 'friend_limit'; end if;
  end if;
  if action='request' then
    insert into tomo_private.friendships(sender,recipient) values(me.uid,other) on conflict do nothing;
    if not found then return false; end if;
    perform tomo_private.charge(me.uid,1,0);
    return true;
  elsif action='accept' then
    update tomo_private.friendships set accepted=true where sender=other and recipient=me.uid and not accepted;
  elsif action='decline' then
    delete from tomo_private.friendships where sender=other and recipient=me.uid and not accepted;
  elsif action='cancel' then
    delete from tomo_private.friendships where sender=me.uid and recipient=other and not accepted;
  elsif action='remove' then
    delete from tomo_private.friendships where accepted and
      ((sender=me.uid and recipient=other) or (sender=other and recipient=me.uid));
  else return false;
  end if;
  return found;
end $$;

create or replace function tomo_social.shelf_publish(shelf uuid, expected integer, name text, entries jsonb, targets jsonb)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me record; sid uuid; invitee jsonb; added integer=0;
  target_id uuid; target_digest bytea; label text;
begin
  select * into me from tomo_private.actor();
  if targets is null or jsonb_typeof(targets)<>'array' then return false; end if;
  if jsonb_array_length(targets)>50 then raise exception 'reader_limit'; end if;
  lock table tomo_private.blocks in share mode;
  if shelf is null then
    if jsonb_array_length(targets)=0 then return false; end if;
    perform 1 from tomo_social.participants where id=me.uid for update;
    if (select count(*) from tomo_social.shared_shelves where owner_id=me.uid)>=20 then
      raise exception 'shelf_limit';
    end if;
    insert into tomo_social.shared_shelves(owner_id,title,items) values(me.uid,name,entries) returning id into sid;
  else
    select id into sid from tomo_social.shared_shelves
      where owner_id=me.uid and id=shelf and revision=expected for update;
    if not found then return false; end if;
    if entries is not null then
      update tomo_social.shared_shelves set title=name,items=entries,revision=revision+1 where id=sid;
    end if;
  end if;
  for invitee in select value from jsonb_array_elements(targets) loop
    target_id := null;
    if invitee ? 'handle' then
      -- Resolver o usuário no servidor e manter a identidade sem vazar e-mail ao remetente.
      select p.id,sha256(convert_to(lower(u.email),'UTF8')),'@'||p.handle into target_id,target_digest,label
      from tomo_private.profiles p
      join auth.users u on u.id=p.id
      join tomo_private.friendships f on f.accepted and
        ((f.sender=p.id and f.recipient=me.uid) or (f.sender=me.uid and f.recipient=p.id))
      where p.handle=tomo_private.normalize_handle(invitee->>'handle') and tomo_private.verified(p.id)
      for share of f;
      if not found then raise check_violation; end if;
    else
      if (invitee->>'target') !~ '^[a-f0-9]{64}$' or btrim(invitee->>'hint') like '@%' then
        raise check_violation;
      end if;
      target_digest := decode(invitee->>'target','hex');
      label := invitee->>'hint';
    end if;
    if target_digest=me.digest or exists (
      select from tomo_private.blocks b join auth.users u
        on u.id=case when b.blocker=me.uid then b.blocked else b.blocker end
        where me.uid in (b.blocker,b.blocked) and sha256(convert_to(lower(u.email),'UTF8'))=target_digest
    ) then raise check_violation; end if;
    insert into tomo_private.readers(shelf_id,target,hint,account_id)
      values(sid,target_digest,label,target_id)
      on conflict(shelf_id,target) do nothing;
    if found then added=added+1; end if;
  end loop;
  if added>0 then
    if (select count(*) from tomo_private.readers where shelf_id=sid)>50 then
      raise exception 'reader_limit';
    end if;
    perform tomo_private.charge(me.uid,0,added);
  end if;
  return entries is not null or added>0;
exception when check_violation or not_null_violation then return false;
end $$;

notify pgrst,'reload schema';
commit;
