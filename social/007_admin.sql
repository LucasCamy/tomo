begin;

-- Provisionamento explícito pelo operador. A conta perde a autorização ao
-- ser excluída, mesmo que seu e-mail ou @usuário seja reutilizado.
create table if not exists tomo_private.admin_owner (
  id uuid primary key references tomo_social.participants(id) on delete cascade,
  singleton boolean not null unique default true check (singleton)
);
create table if not exists tomo_private.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references tomo_private.profiles(id) on delete cascade,
  target_id uuid not null references tomo_private.profiles(id) on delete cascade,
  reason text not null check (reason in ('spam','abuse','inappropriate','other')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (reporter_id <> target_id)
);
create unique index if not exists reports_pending on tomo_private.reports(reporter_id,target_id)
  where resolved_at is null;
create index if not exists reports_by_author on tomo_private.reports(reporter_id,created_at);
create index if not exists reports_queue on tomo_private.reports(created_at,id)
  where resolved_at is null;
create table if not exists tomo_private.admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references tomo_social.participants(id) on delete set null,
  subject_id uuid references tomo_social.participants(id) on delete set null,
  action text not null check (action in ('suspend','resume','resolve')),
  created_at timestamptz not null default clock_timestamp()
);
alter table tomo_private.admin_owner enable row level security;
alter table tomo_private.reports enable row level security;
alter table tomo_private.admin_audit enable row level security;
revoke all on tomo_private.admin_owner,tomo_private.reports,tomo_private.admin_audit
  from public,anon,authenticated;

-- Preservar a consulta de amizades da 005, sem expor a função anterior.
do $$
begin
  if to_regprocedure('tomo_private.relationship_state()') is null then
    alter function tomo_social.social_state() set schema tomo_private;
    alter function tomo_private.social_state() rename to relationship_state;
  end if;
end $$;
revoke all on function tomo_private.relationship_state() from public,anon,authenticated;

create or replace function tomo_social.social_state() returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  -- relationship_state valida a sessão com actor() antes de devolver o estado.
  select tomo_private.relationship_state() || jsonb_build_object(
    'admin',exists(select from tomo_private.admin_owner where id=auth.uid()))
$$;

create or replace function tomo_private.require_admin() returns uuid
language plpgsql stable security definer set search_path = pg_catalog as $$
declare account uuid;
begin
  select a.uid into account from tomo_private.actor() a
    join tomo_private.admin_owner o on o.id=a.uid;
  if account is null then raise exception 'Acesso restrito' using errcode='42501'; end if;
  return account;
end $$;
revoke all on function tomo_private.require_admin() from public,anon,authenticated;

create or replace function tomo_social.social_report(handle text, reason text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid; other uuid;
begin
  select uid into me from tomo_private.actor();
  if $2 is null or $2 not in ('spam','abuse','inappropriate','other') then return false; end if;
  -- Serializar por autor. Resolver um caso não devolve cota.
  perform 1 from tomo_private.profiles where id=me for no key update;
  if not found then return false; end if;
  select p.id into other from tomo_private.profiles p
    where p.handle=tomo_private.normalize_handle($1) and p.id<>me;
  if not found then return false; end if;
  if (select count(*) from tomo_private.reports r
      where r.reporter_id=me and r.created_at>now()-interval '24 hours')>=5 then
    raise exception 'report_limit';
  end if;
  insert into tomo_private.reports(reporter_id,target_id,reason)
    values(me,other,$2) on conflict do nothing;
  return found;
end $$;

create or replace function tomo_social.admin_dashboard(search text,page integer) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me uuid; term text;
begin
  me:=tomo_private.require_admin();
  term:=tomo_private.normalize_handle(coalesce($1,''));
  if $2 is null or $2<1 or length(term)>24 then
    raise exception 'Consulta inválida' using errcode='22023';
  end if;
  return (
    with accounts as (
      select p.id,f.name,f.handle,u.last_sign_in_at as "lastLogin",
        s.id is not null as suspended,p.id=me as self
      from tomo_social.participants p join auth.users u on u.id=p.id
        left join tomo_private.profiles f on f.id=p.id
        left join tomo_private.suspended s on s.id=p.id
    ), matches as (
      select * from accounts where term='' or strpos(handle,term)>0
    ), page_rows as (
      select m.*,(select count(*) from tomo_social.shared_shelves s where s.owner_id=m.id) as shelves
        from matches m order by handle nulls last,id limit 20 offset ($2::bigint-1)*20
    ), pending as (
      select r.id,author.handle as reporter,r.target_id as target,subject.handle,
        r.reason,r.created_at as "createdAt",subject.suspended,subject.self
      from tomo_private.reports r
        join tomo_private.profiles author on author.id=r.reporter_id
        join accounts subject on subject.id=r.target_id
      where r.resolved_at is null order by r.created_at,r.id limit 50
    ), history as (
      select a.action,p.handle,a.created_at as "createdAt"
      from tomo_private.admin_audit a left join tomo_private.profiles p on p.id=a.subject_id
      order by a.created_at desc,a.id desc limit 20
    )
    select jsonb_build_object(
      'stats',jsonb_build_object(
        'users',(select count(*) from accounts),
        'active7d',(select count(*) from accounts where "lastLogin">=now()-interval '7 days'),
        'suspended',(select count(*) from tomo_private.suspended),
        'shelves',(select count(*) from tomo_social.shared_shelves),
        'bytes',(select coalesce(sum(pg_column_size(items)),0) from tomo_social.shared_shelves),
        'openReports',(select count(*) from tomo_private.reports where resolved_at is null)),
      'total',(select count(*) from matches),
      'users',coalesce((select jsonb_agg(p order by p.handle nulls last,p.id) from page_rows p),'[]'),
      'reports',coalesce((select jsonb_agg(p order by p."createdAt",p.id) from pending p),'[]'),
      'audit',coalesce((select jsonb_agg(h order by h."createdAt" desc) from history h),'[]'))
  );
end $$;

create or replace function tomo_social.admin_action(action text,target uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid; subject uuid;
begin
  me:=tomo_private.require_admin();
  perform 1 from tomo_private.admin_owner where id=me for update;
  if not found then return false; end if;
  if $1='resolve' then
    update tomo_private.reports set resolved_at=now() where id=$2 and resolved_at is null
      returning target_id into subject;
    if not found then return false; end if;
    delete from tomo_private.reports where resolved_at<now()-interval '24 hours';
  elsif $1 in ('suspend','resume') then
    subject:=$2;
    if subject=me or not exists(select from tomo_social.participants where id=subject) then
      return false;
    end if;
    perform 1 from auth.users where id=subject for update;
    if exists(select from tomo_private.suspended where id=subject)=($1='suspend') then
      return false;
    end if;
    if not tomo_private.set_suspended(subject,$1='suspend') then return false; end if;
  else return false;
  end if;
  insert into tomo_private.admin_audit(actor_id,subject_id,action) values(me,subject,$1);
  delete from tomo_private.admin_audit where id in (
    select id from tomo_private.admin_audit order by created_at desc,id desc offset 500);
  return true;
end $$;

revoke all on function tomo_social.social_state(),tomo_social.social_report(text,text),
  tomo_social.admin_dashboard(text,integer),tomo_social.admin_action(text,uuid)
  from public,anon,authenticated;
grant execute on function tomo_social.social_state(),tomo_social.social_report(text,text),
  tomo_social.admin_dashboard(text,integer),tomo_social.admin_action(text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
