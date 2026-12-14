begin;

-- Estado efêmero do dispositivo. Nunca armazenar aqui o segredo VAPID ou a sessão do usuário.
create table if not exists tomo_private.push_config (
  singleton boolean primary key default true check(singleton),
  public_key text not null check(public_key ~ '^B[A-Za-z0-9_-]{86}$')
);
create table if not exists tomo_private.push_devices (
  endpoint text primary key check(octet_length(endpoint)<=2048),
  account uuid not null references tomo_social.participants(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  kinds text[] not null,
  interval_minutes integer not null check(interval_minutes in (0,15,60,1440)),
  active_at timestamptz not null default clock_timestamp(),
  after_at timestamptz not null default clock_timestamp(),
  next_at timestamptz not null default now(),
  event_at timestamptz,
  attempts smallint not null default 0,
  claim_id uuid unique
);
create index if not exists push_devices_account on tomo_private.push_devices(account);
alter table tomo_private.push_devices enable row level security;
alter table tomo_private.push_config enable row level security;
revoke all on tomo_private.push_config,tomo_private.push_devices from public,anon,authenticated;
do $$ begin
  if exists(select from pg_roles where rolname='tomo_backup') then
    revoke all on tomo_private.push_config,tomo_private.push_devices from tomo_backup;
  end if;
end $$;

-- Uma troca de chave invalida as inscrições anteriores no navegador.
create or replace function tomo_private.reset_push() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if tg_op='DELETE' or old.public_key is distinct from new.public_key then
    delete from tomo_private.push_devices;
  end if;
  return null;
end $$;
create or replace trigger reset_push after delete or update of public_key on tomo_private.push_config
  for each row execute function tomo_private.reset_push();

create or replace function tomo_private.valid_endpoint(value text) returns boolean
language sql immutable strict set search_path=pg_catalog as $$
  select octet_length($1)<=2048 and $1 !~* '/(\.|%2e){1,2}(/|$)' and (
    $1 ~ '^https://(fcm\.googleapis\.com/(fcm/send|wp)|updates\.push\.services\.mozilla\.com/wpush/v2|web\.push\.apple\.com)/[a-zA-Z0-9_.:~%+=/-]+$'
    or $1 ~ '^https://[a-z0-9-]{1,63}\.notify\.windows\.com/w/\?token=[a-zA-Z0-9_.:~%+=/&-]+$'
  )
$$;

create or replace function tomo_social.social_push_settings(endpoint text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare me uuid; device tomo_private.push_devices;
begin
  select uid into me from tomo_private.actor();
  select d.* into device from tomo_private.push_devices d where d.account=me and d.endpoint=$1;
  return jsonb_build_object(
    'publicKey',coalesce((select c.public_key from tomo_private.push_config c),''),
    'subscribed',device.account is not null,
    'kinds',coalesce(device.kinds,array['friend','invite','update','comment','reply','reaction']),
    'intervalMinutes',coalesce(device.interval_minutes,0));
end $$;

create or replace function tomo_social.social_push_save(
  endpoint text,p256dh text,auth text,kinds text[],interval_minutes integer
) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid; previous tomo_private.push_devices;
begin
  select uid into me from tomo_private.actor();
  if tomo_private.valid_endpoint($1) is not true
    or $2 is null or $2 !~ '^B[A-Za-z0-9_-]{86}=?$'
    or $3 is null or $3 !~ '^[A-Za-z0-9_-]{22}(==)?$'
    or $4 is null or cardinality($4) not between 1 and 6 or array_ndims($4)<>1
    or not ($4 <@ array['friend','invite','update','comment','reply','reaction'])
    or (select count(distinct kind) from unnest($4) kind)<>cardinality($4)
    or $5 is null or $5 not in (0,15,60,1440) then return false; end if;
  perform 1 from tomo_private.push_config for share;
  if not found then return false; end if;
  perform 1 from tomo_social.participants where id=me for no key update;
  select d.* into previous from tomo_private.push_devices d where d.endpoint=$1 for update;
  if previous.account is distinct from me then
    -- Trocar de conta só com as chaves da inscrição anterior, nunca só com o endereço.
    if previous.account is not null and
      (previous.p256dh<>rtrim($2,'=') or previous.auth<>rtrim($3,'=')) then return false; end if;
    if (select count(*) from tomo_private.push_devices d where d.account=me)>=5 then return false; end if;
  end if;
  if previous.account is not null then delete from tomo_private.push_devices d where d.endpoint=$1; end if;
  -- O novo consentimento só vale para eventos futuros, inclusive após trocar de conta.
  insert into tomo_private.push_devices(endpoint,account,p256dh,auth,kinds,interval_minutes)
    values ($1,me,rtrim($2,'='),rtrim($3,'='),$4,$5) on conflict do nothing;
  return found;
end $$;

create or replace function tomo_social.social_push_remove(endpoint text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  delete from tomo_private.push_devices d where d.account=me and d.endpoint=$1;
  return true;
end $$;

-- O worker recebe apenas a inscrição e uma autorização de entrega descartável.
-- Agrupar todos os eventos pendentes num alerta genérico. Revalidar a leitura
-- a cada tentativa, inclusive para notificações revogadas durante uma falha.
create or replace function tomo_private.claim_push(batch integer)
returns table(id uuid,endpoint text,p256dh text,auth text)
language plpgsql security definer set search_path=pg_catalog as $$
begin
  delete from tomo_private.push_devices d where d.active_at<now()-interval '90 days';
  -- Uma reserva abandonada pelo processo também conta para o limite de tentativas.
  update tomo_private.push_devices d set after_at=d.event_at,claim_id=null,attempts=0,event_at=null
    where d.claim_id is not null and d.next_at<=now() and d.attempts>=4;
  return query
    with eligible as (
      select d.endpoint,v.latest from tomo_private.push_devices d
      cross join lateral (
        select max(n.created_at) as latest from tomo_private.visible_notifications(d.account) n
          where n.created_at>d.after_at and n.kind=any(d.kinds) and not n.is_read
      ) v
      where d.next_at<=now() and v.latest is not null and tomo_private.verified(d.account)
        and exists(select from tomo_private.notifications n where n.recipient=d.account
          and n.created_at>d.after_at and n.kind=any(d.kinds) and not n.is_read)
      order by d.next_at,d.endpoint limit greatest(0,least(coalesce($1,0),50))
      for update of d skip locked
    )
    update tomo_private.push_devices d
      set claim_id=gen_random_uuid(),event_at=e.latest,next_at=now()+interval '5 minutes',
        attempts=case when e.latest=d.event_at then d.attempts+1 else 1 end
      from eligible e where d.endpoint=e.endpoint
      returning d.claim_id,d.endpoint,d.p256dh,d.auth;
end $$;

create or replace function tomo_private.finish_push(id uuid,status text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare device tomo_private.push_devices;
begin
  select d.* into device from tomo_private.push_devices d where d.claim_id=$1 for update;
  if not found then return; end if;
  if $2='expired' then
    delete from tomo_private.push_devices d where d.claim_id=$1;
  elsif $2='retry' and device.attempts<4 then
    update tomo_private.push_devices d set claim_id=null,
      next_at=now()+make_interval(mins=>(array[1,5,15])[device.attempts]) where d.claim_id=$1;
  elsif $2 in ('sent','retry') then
    update tomo_private.push_devices d set after_at=d.event_at,claim_id=null,event_at=null,attempts=0,
      active_at=case when $2='sent' then now() else d.active_at end,
      next_at=now()+make_interval(mins=>device.interval_minutes) where d.claim_id=$1;
  end if;
end $$;

revoke all on function tomo_private.valid_endpoint(text),tomo_private.reset_push(),
  tomo_private.claim_push(integer),tomo_private.finish_push(uuid,text),
  tomo_social.social_push_settings(text),tomo_social.social_push_save(text,text,text,text[],integer),
  tomo_social.social_push_remove(text) from public,anon,authenticated;
grant execute on function tomo_social.social_push_settings(text),
  tomo_social.social_push_save(text,text,text,text[],integer),tomo_social.social_push_remove(text) to authenticated;
notify pgrst,'reload schema';
commit;
