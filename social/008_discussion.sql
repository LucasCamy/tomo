begin;

alter table tomo_social.shared_shelves add column if not exists comments_enabled boolean not null default true;
create table if not exists tomo_private.comments (
  id uuid primary key default gen_random_uuid(),
  shelf_id uuid not null references tomo_social.shared_shelves(id) on delete cascade,
  revision integer not null,
  item integer check (item>=0),
  author_id uuid not null references tomo_private.profiles(id) on delete cascade,
  parent_id uuid references tomo_private.comments(id) on delete set null,
  body text not null check(length(body) between 1 and 1000 and body ~ '[^[:space:]]'),
  spoiler boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  edited_at timestamptz
);
create index if not exists comments_thread on tomo_private.comments(shelf_id,item,created_at);
create index if not exists comments_parent on tomo_private.comments(parent_id);
create index if not exists comments_author on tomo_private.comments(author_id);
create table if not exists tomo_private.comment_reactions (
  comment_id uuid not null references tomo_private.comments(id) on delete cascade,
  author_id uuid not null references tomo_private.profiles(id) on delete cascade,
  reaction text not null check(reaction in ('like','love','insightful')),
  primary key(comment_id,author_id)
);
create index if not exists comment_reactions_author on tomo_private.comment_reactions(author_id);
create table if not exists tomo_private.discussion_usage (
  id uuid primary key references tomo_private.profiles(id) on delete cascade,
  day date not null,
  posts integer not null,
  reactions integer not null
);
alter table tomo_private.comments enable row level security;
alter table tomo_private.comment_reactions enable row level security;
alter table tomo_private.discussion_usage enable row level security;
revoke all on tomo_private.comments,tomo_private.comment_reactions,tomo_private.discussion_usage
  from public,anon,authenticated;

alter table tomo_private.reports add column if not exists comment_id uuid
  references tomo_private.comments(id) on delete set null;
-- Manter a cota de denúncias das últimas 24h sem reter o texto removido.
create or replace function tomo_private.close_comment_reports() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  update tomo_private.reports set resolved_at=now() where comment_id=old.id and resolved_at is null;
  return old;
end $$;
revoke all on function tomo_private.close_comment_reports() from public,anon,authenticated;
create or replace trigger close_comment_reports before delete on tomo_private.comments
  for each row execute function tomo_private.close_comment_reports();
drop index if exists tomo_private.reports_pending;
create unique index reports_pending on tomo_private.reports(reporter_id,target_id)
  where resolved_at is null and comment_id is null;
create unique index if not exists pending_comment_report on tomo_private.reports(reporter_id,comment_id)
  where resolved_at is null and comment_id is not null;
create index if not exists reports_comment on tomo_private.reports(comment_id);
alter table tomo_private.admin_audit drop constraint if exists admin_audit_action_check;
alter table tomo_private.admin_audit add constraint admin_audit_action_check
  check(action in ('suspend','resume','resolve','remove_comment'));

create or replace function tomo_private.discussion_blocked(a uuid,b uuid) returns boolean
language sql stable set search_path = pg_catalog as $$
  select exists(select from tomo_private.blocks where
    (blocker=$1 and blocked=$2) or (blocker=$2 and blocked=$1))
$$;

create or replace function tomo_private.can_read_shelf(account uuid,shelf uuid) returns boolean
language sql stable set search_path = pg_catalog as $$
  select exists(select from tomo_social.shared_shelves s where s.id=$2 and
    (s.owner_id=$1 or (
      not tomo_private.discussion_blocked($1,s.owner_id) and
      exists(select from tomo_private.readers r where r.shelf_id=s.id and r.reader_id=$1)
    )))
$$;

-- A conversa da obra acompanha a URL quando a posição muda.
create or replace function tomo_private.reindex_comments() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if old.items is distinct from new.items and exists (
      select from tomo_private.comments where shelf_id=new.id and item is not null
  ) then
    -- A posição sozinha não identifica uma obra. Não mesclar conversas de URLs duplicadas.
    with previous as (
      select value->>'url' url,(ordinality-1)::int idx,
        count(*) over (partition by value->>'url') copies
      from jsonb_array_elements(old.items) with ordinality
    ), current_items as (
      select value->>'url' url,(ordinality-1)::int idx,
        count(*) over (partition by value->>'url') copies
      from jsonb_array_elements(new.items) with ordinality
    )
    update tomo_private.comments c set item=n.idx,revision=new.revision
      from previous p join current_items n on p.url=n.url and
        ((p.copies=1 and n.copies=1) or (p.idx=n.idx and p.copies=n.copies))
      where c.shelf_id=new.id and c.item=p.idx;
    delete from tomo_private.comments c
      where c.shelf_id=new.id and c.item is not null and c.revision<>new.revision;
  end if;
  update tomo_private.comments c set revision=new.revision
    where c.shelf_id=new.id and c.revision<>new.revision;
  return new;
end $$;
create or replace trigger remap_discussions after update of revision on tomo_social.shared_shelves
  for each row execute function tomo_private.reindex_comments();

create or replace function tomo_private.visible_comments(viewer uuid,shelf uuid,item integer)
returns setof tomo_private.comments language sql stable set search_path = pg_catalog as $$
  select c.* from tomo_private.comments c
    left join tomo_private.comments parent on parent.id=c.parent_id
    where c.shelf_id=$2 and c.item is not distinct from $3
      and not tomo_private.discussion_blocked($1,c.author_id)
      and (c.parent_id is null or not tomo_private.discussion_blocked($1,parent.author_id))
$$;

create or replace function tomo_social.discussion_list(shelf uuid, revision integer, item integer)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare me uuid; enabled boolean; can_post boolean;
begin
  select uid into me from tomo_private.actor();
  select s.comments_enabled into enabled from tomo_social.shared_shelves s
    where s.id=$1 and s.revision=$2 and ($3 is null or $3 between 0 and jsonb_array_length(s.items)-1)
      and tomo_private.can_read_shelf(me,s.id);
  if not found then raise exception 'discussion_unavailable'; end if;
  can_post:=exists(select from tomo_private.profiles where id=me);
  return jsonb_build_object('enabled',enabled,'canPost',can_post,'comments',
    case when not enabled then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'parent',c.parent_id,'body',c.body,'spoiler',c.spoiler,
        'handle',p.handle,'name',p.name,'mine',c.author_id=me,
        'createdAt',c.created_at,'edited',c.edited_at is not null,
        'reaction',r.mine,'reactions',r.counts
      ) order by c.created_at,c.id)
      from tomo_private.visible_comments(me,$1,$3) c
      join tomo_private.profiles p on p.id=c.author_id
      cross join lateral (
        select max(reaction) filter(where author_id=me) mine,
          jsonb_build_object('like',count(*) filter(where reaction='like'),
            'love',count(*) filter(where reaction='love'),
            'insightful',count(*) filter(where reaction='insightful')) counts
        from tomo_private.comment_reactions
        where comment_id=c.id and not tomo_private.discussion_blocked(me,author_id)
      ) r
    ),'[]'::jsonb) end);
end $$;

create or replace function tomo_private.charge_discussion(account uuid,post boolean) returns void
language plpgsql set search_path = pg_catalog as $$
declare counters tomo_private.discussion_usage;
begin
  insert into tomo_private.discussion_usage as d values($1,(now() at time zone 'UTC')::date,$2::int,(not $2)::int)
    on conflict(id) do update set
      day=excluded.day,
      posts=excluded.posts + case when d.day=excluded.day then d.posts else 0 end,
      reactions=excluded.reactions + case when d.day=excluded.day then d.reactions else 0 end
    returning * into counters;
  if counters.posts>100 or counters.reactions>300 then raise exception 'discussion_limit'; end if;
end $$;

create or replace function tomo_social.discussion_action(
  shelf uuid,revision integer,item integer,action text,target uuid,body text,spoiler boolean)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid; owner uuid; enabled boolean; subject tomo_private.comments;
begin
  select uid into me from tomo_private.actor();
  lock table tomo_private.blocks in share mode;
  select s.owner_id,s.comments_enabled into owner,enabled from tomo_social.shared_shelves s
    where s.id=$1 and s.revision=$2 and ($3 is null or $3 between 0 and jsonb_array_length(s.items)-1)
      and tomo_private.can_read_shelf(me,s.id) for update;
  if not found then return false; end if;
  if me<>owner then
    perform 1 from tomo_private.readers where shelf_id=$1 and reader_id=me for share;
    if not found then return false; end if;
  end if;
  if $4 in ('enable','disable') then
    if me<>owner then return false; end if;
    update tomo_social.shared_shelves set comments_enabled=($4='enable') where id=$1;
    return true;
  end if;
  if not enabled then return false; end if;
  perform 1 from tomo_private.profiles where id=me for no key update;
  if not found then return false; end if;
  if $4 in ('add','edit') and ($6 is null or length($6)>1000 or $6 !~ '[^[:space:]]'
     or translate($6,E'\n\r\t','') ~ '[[:cntrl:]]') then return false; end if;
  if $5 is not null then
    select * into subject from tomo_private.visible_comments(me,$1,$3) where id=$5;
    if not found then return false; end if;
  elsif $4 is distinct from 'add' then return false;
  end if;
  if $4='add' then
    if subject.parent_id is not null then return false; end if;
    if (select count(*) from tomo_private.comments c where c.shelf_id=$1 and c.item is not distinct from $3)>=500
      then raise exception 'discussion_limit'; end if;
    perform tomo_private.charge_discussion(me,true);
    insert into tomo_private.comments(shelf_id,revision,item,author_id,parent_id,body,spoiler)
      values($1,$2,$3,me,$5,btrim($6),coalesce($7,false));
  elsif $4='edit' and subject.author_id=me then
    perform tomo_private.charge_discussion(me,true);
    update tomo_private.comments set body=btrim($6),spoiler=coalesce($7,false),edited_at=now() where id=$5;
  elsif $4='delete' and subject.author_id=me then
    delete from tomo_private.comments where id=$5;
  elsif $4='react' then
    if coalesce($6,'')='' then
      delete from tomo_private.comment_reactions where comment_id=$5 and author_id=me;
      return found;
    end if;
    if $6 not in ('like','love','insightful') then return false; end if;
    perform tomo_private.charge_discussion(me,false);
    insert into tomo_private.comment_reactions as r values($5,me,$6)
      on conflict(comment_id,author_id) do update set reaction=excluded.reaction where r.reaction<>excluded.reaction;
  elsif $4='report' and subject.author_id<>me then
    if $6 is null or $6 not in ('spam','abuse','inappropriate','other') then return false; end if;
    if (select count(*) from tomo_private.reports r
        where r.reporter_id=me and r.created_at>now()-interval '24 hours')>=5 then raise exception 'report_limit'; end if;
    insert into tomo_private.reports(reporter_id,target_id,reason,comment_id)
      values(me,subject.author_id,$6,$5) on conflict do nothing;
  else return false;
  end if;
  return found;
end $$;

revoke all on function tomo_private.discussion_blocked(uuid,uuid),tomo_private.can_read_shelf(uuid,uuid),
  tomo_private.visible_comments(uuid,uuid,integer),tomo_private.reindex_comments(),
  tomo_private.charge_discussion(uuid,boolean) from public,anon,authenticated;
revoke all on function tomo_social.discussion_list(uuid,integer,integer),
  tomo_social.discussion_action(uuid,integer,integer,text,uuid,text,boolean) from public,anon,authenticated;
grant execute on function tomo_social.discussion_list(uuid,integer,integer),
  tomo_social.discussion_action(uuid,integer,integer,text,uuid,text,boolean) to authenticated;


-- Reutilizar autorização, paginação e ações administrativas da migração 007.
do $$ begin
  if to_regprocedure('tomo_private.base_admin_dashboard(text,integer)') is null then
    alter function tomo_social.admin_dashboard(text,integer) set schema tomo_private;
    alter function tomo_private.admin_dashboard(text,integer) rename to base_admin_dashboard;
    alter function tomo_social.admin_action(text,uuid) set schema tomo_private;
    alter function tomo_private.admin_action(text,uuid) rename to base_admin_action;
  end if;
end $$;
revoke all on function tomo_private.base_admin_dashboard(text,integer),
  tomo_private.base_admin_action(text,uuid) from public,anon,authenticated;

create or replace function tomo_social.admin_dashboard(search text,page integer) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare base jsonb;
begin
  base:=tomo_private.base_admin_dashboard($1,$2);
  return jsonb_set(base,'{reports}',coalesce((
    select jsonb_agg(entry || jsonb_build_object(
      'commentId', c.id, 'commentBody', c.body, 'commentSpoiler', c.spoiler) order by ord)
    from jsonb_array_elements(base->'reports') with ordinality as j(entry,ord)
    join tomo_private.reports r on r.id=(entry->>'id')::uuid
    left join tomo_private.comments c on c.id=r.comment_id
  ),'[]'::jsonb));
end $$;

create or replace function tomo_social.admin_action(action text,target uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid; subject uuid; cid uuid;
begin
  if $1 is distinct from 'remove_comment' then return tomo_private.base_admin_action($1,$2); end if;
  me:=tomo_private.require_admin();
  perform 1 from tomo_private.admin_owner where id=me for update;
  if not found then return false; end if;
  select r.target_id,r.comment_id into subject,cid from tomo_private.reports r
    where r.id=$2 and r.resolved_at is null and r.comment_id is not null for update;
  if not found then return false; end if;
  delete from tomo_private.comments where id=cid;
  if not found then return false; end if;
  insert into tomo_private.admin_audit(actor_id,subject_id,action) values(me,subject,$1);
  delete from tomo_private.admin_audit where id in (
    select id from tomo_private.admin_audit order by created_at desc,id desc offset 500);
  return true;
end $$;
revoke all on function tomo_social.admin_dashboard(text,integer),tomo_social.admin_action(text,uuid)
  from public,anon,authenticated;
grant execute on function tomo_social.admin_dashboard(text,integer),tomo_social.admin_action(text,uuid)
  to authenticated;
notify pgrst,'reload schema';
commit;
