begin;

-- Perfil opcional. Nenhum nome, foto ou endereço é copiado da conta Google.
create table if not exists tomo_private.profiles (
  id uuid primary key references tomo_social.participants(id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  name text not null check (length(btrim(name)) between 1 and 50 and name !~ '[[:cntrl:]]')
);
create table if not exists tomo_private.friendships (
  sender uuid not null references tomo_private.profiles(id) on delete cascade,
  recipient uuid not null references tomo_private.profiles(id) on delete cascade,
  accepted boolean not null default false,
  primary key(sender,recipient),
  check (sender<>recipient)
);
-- Pedidos cruzados não significam aceite automático.
create unique index if not exists friendships_pair on tomo_private.friendships
  (least(sender,recipient),greatest(sender,recipient));
create index if not exists friendships_recipient on tomo_private.friendships(recipient);

create table if not exists tomo_private.blocks (
  blocker uuid not null references tomo_private.profiles(id) on delete cascade,
  blocked uuid not null references tomo_private.profiles(id) on delete cascade,
  primary key(blocker,blocked),
  check (blocker<>blocked)
);
create index if not exists blocks_recipient on tomo_private.blocks(blocked);
alter table tomo_private.profiles enable row level security;
alter table tomo_private.friendships enable row level security;
alter table tomo_private.blocks enable row level security;
revoke all on tomo_private.profiles,tomo_private.friendships,tomo_private.blocks from public,anon,authenticated;
-- Convites por usuário são vinculados ao participante, inclusive antes do aceite.
alter table tomo_private.readers add column if not exists account_id uuid
  references tomo_private.profiles(id) on delete cascade;

create or replace function tomo_private.normalize_handle(value text) returns text
language sql immutable strict set search_path = pg_catalog as $$
  select lower(regexp_replace(btrim(value),'^@',''))
$$;
revoke all on function tomo_private.normalize_handle(text) from public,anon,authenticated;

create or replace function tomo_social.social_profile(handle text,name text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  insert into tomo_private.profiles(id,handle,name)
    values(me.uid,tomo_private.normalize_handle($1),btrim($2))
    on conflict(id) do update set handle=excluded.handle,name=excluded.name;
  return true;
exception when unique_violation or not_null_violation or check_violation then return false;
end $$;

create or replace function tomo_social.social_state() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  return (
    with related as (
      select case when f.sender=me.uid then f.recipient else f.sender end as id,
        case when f.accepted then 'friends' when f.sender=me.uid then 'outgoing' else 'incoming' end as kind
        from tomo_private.friendships f where me.uid in (f.sender,f.recipient)
      union all select b.blocked,'blocked' from tomo_private.blocks b where b.blocker=me.uid
    ), grouped as (
      select r.kind,jsonb_agg(jsonb_build_object('handle',p.handle,'name',p.name) order by p.handle) as members
        from related r join tomo_private.profiles p using(id) group by r.kind
    )
    select jsonb_build_object(
      'profile',(select jsonb_build_object('handle',p.handle,'name',p.name) from tomo_private.profiles p where p.id=me.uid),
      'friends','[]'::jsonb,'incoming','[]'::jsonb,'outgoing','[]'::jsonb,'blocked','[]'::jsonb
    ) || coalesce((select jsonb_object_agg(kind,members) from grouped),'{}'::jsonb)
  );
end $$;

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

  if action='request' then
    if not exists(select from tomo_private.invites where email_hash=other_digest) then return false; end if;
    insert into tomo_private.friendships(sender,recipient) values(me.uid,other) on conflict do nothing;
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

create or replace function tomo_social.shelf_list() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'owner',case when s.owner_id<>me.uid and owner_profile.id is not null then
      jsonb_build_object('handle',owner_profile.handle,'name',owner_profile.name) end,
    'id',s.id,'title',s.title,'count',jsonb_array_length(s.items),'revision',s.revision,
    'mine',s.owner_id=me.uid,'pending',s.owner_id<>me.uid and r.reader_id is null,
    'items',case when s.owner_id=me.uid or r.reader_id=me.uid then s.items else '[]'::jsonb end,
    'readers',case when s.owner_id=me.uid then coalesce((select jsonb_agg(
      jsonb_build_object('id',g.id,'hint',coalesce('@'||gp.handle,g.hint),'pending',g.reader_id is null) order by g.hint,g.id)
      from tomo_private.readers g left join tomo_private.profiles gp on gp.id=g.account_id where g.shelf_id=s.id),'[]'::jsonb) else '[]'::jsonb end
  ) order by s.title,s.id),'[]'::jsonb)
  from tomo_social.shared_shelves s
  left join tomo_private.profiles owner_profile on owner_profile.id=s.owner_id
  left join tomo_private.readers r on r.shelf_id=s.id
    and (r.reader_id=me.uid or (r.reader_id is null and (r.account_id=me.uid or (r.account_id is null and r.target=me.digest))))
  where s.owner_id=me.uid or r.id is not null);
end $$;

create or replace function tomo_social.shelf_action(shelf uuid,action text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  if action='accept' then
    update tomo_private.readers set reader_id=me.uid
      where shelf_id=shelf and reader_id is null and (account_id=me.uid or (account_id is null and target=me.digest));
  elsif action='decline' then
    delete from tomo_private.readers where shelf_id=shelf and reader_id is null and (account_id=me.uid or (account_id is null and target=me.digest));
  elsif action='revoke' then
    delete from tomo_social.shared_shelves where id=shelf and owner_id=me.uid;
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
  lock table tomo_private.blocks in share mode;
  if shelf is null then
    if jsonb_array_length(targets)=0 then return false; end if;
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
      select p.id,a.email_hash,'@'||p.handle into target_id,target_digest,label
      from tomo_private.profiles p
      join auth.users u on u.id=p.id
      join tomo_private.invites a on a.email_hash=sha256(convert_to(lower(u.email),'UTF8'))
      join tomo_private.friendships f on f.accepted and
        ((f.sender=p.id and f.recipient=me.uid) or (f.sender=me.uid and f.recipient=p.id))
      where p.handle=tomo_private.normalize_handle(invitee->>'handle')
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
  return entries is not null or added>0;
exception when check_violation or not_null_violation then return false;
end $$;

revoke all on function tomo_social.social_profile(text,text),tomo_social.social_action(text,text),
  tomo_social.social_state() from public,anon,authenticated;
grant execute on function tomo_social.social_profile(text,text),tomo_social.social_action(text,text),
  tomo_social.social_state() to authenticated;
notify pgrst,'reload schema';
commit;
