begin;
create or replace function tomo_social.valid_items(entries jsonb) returns boolean
language plpgsql immutable strict set search_path = pg_catalog as $$
declare entry jsonb;
begin
  if jsonb_typeof(entries) <> 'array' then return false; end if;
  if jsonb_array_length(entries) = 0 or octet_length(entries::text) > 2097152 then return false; end if;
  for entry in select value from jsonb_array_elements(entries) loop
    if jsonb_typeof(entry) <> 'object' then return false; end if;
    if jsonb_typeof(entry->'title') is distinct from 'string'
      or jsonb_typeof(entry->'url') is distinct from 'string'
      or entry - 'title' - 'url' <> '{}'::jsonb
      or length(btrim(entry->>'title')) < 1 or length(entry->>'title') > 180
      or entry->>'title' ~ '[[:cntrl:]]'
      or length(entry->>'url') > 2048
      or entry->>'url' !~ '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?(/[^?#[:space:][:cntrl:]]*)?$'
      or strpos(entry->>'url', chr(92)) > 0
    then return false; end if;
  end loop;
  return true;
end;
$$;

-- Preserve IDs, pending invitations and accepted copies from 5.5.
alter table tomo_social.shared_shelves drop constraint shared_shelves_owner_id_key;
alter table tomo_social.shared_shelves add column revision integer not null default 1;
create table tomo_private.readers (
  id uuid primary key default gen_random_uuid(),
  shelf_id uuid not null references tomo_social.shared_shelves(id) on delete cascade,
  target bytea not null check(octet_length(target)=32),
  hint text not null check(length(hint) between 1 and 100 and hint !~ '[[:cntrl:]]'),
  reader_id uuid references tomo_social.participants(id) on delete cascade,
  unique(shelf_id,target), unique(shelf_id,reader_id)
);
alter table tomo_private.readers enable row level security;
revoke all on tomo_private.readers from public,anon,authenticated;
insert into tomo_private.readers(shelf_id,target,hint,reader_id)
  select s.id,coalesce(s.recipient,sha256(convert_to(lower(u.email),'UTF8'))),'Convite anterior',s.reader_id
  from tomo_social.shared_shelves s left join auth.users u on u.id=s.reader_id;
drop policy read_copy on tomo_social.shared_shelves;
alter table tomo_social.shared_shelves drop constraint valid_recipient, drop column reader_id, drop column recipient;
create index on tomo_social.shared_shelves(owner_id);
create index on tomo_private.readers(target);
create index on tomo_private.readers(reader_id);

create or replace function tomo_social.shelf_list() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'title',s.title,'count',jsonb_array_length(s.items),'revision',s.revision,
    'mine',s.owner_id=me.uid,'pending',s.owner_id<>me.uid and r.reader_id is null,
    'items',case when s.owner_id=me.uid or r.reader_id=me.uid then s.items else '[]'::jsonb end,
    'readers',case when s.owner_id=me.uid then coalesce((select jsonb_agg(
      jsonb_build_object('id',g.id,'hint',g.hint,'pending',g.reader_id is null) order by g.hint,g.id)
      from tomo_private.readers g where g.shelf_id=s.id),'[]'::jsonb) else '[]'::jsonb end
  ) order by s.title,s.id),'[]'::jsonb)
  from tomo_social.shared_shelves s left join tomo_private.readers r on r.shelf_id=s.id
    and (r.reader_id=me.uid or (r.reader_id is null and r.target=me.digest))
  where s.owner_id=me.uid or r.id is not null);
end $$;

-- A criação e os convites são atômicos. Um editor desatualizado não sobrescreve outra revisão.
create function tomo_social.shelf_publish(shelf uuid, expected integer, name text, entries jsonb, targets jsonb)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me record; sid uuid; recipient jsonb; added integer=0;
begin
  select * into me from tomo_private.actor();
  if targets is null or jsonb_typeof(targets)<>'array' then return false; end if;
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
  for recipient in select value from jsonb_array_elements(targets) loop
    if (recipient->>'target') !~ '^[a-f0-9]{64}$' or decode(recipient->>'target','hex')=me.digest then
      raise check_violation;
    end if;
    insert into tomo_private.readers(shelf_id,target,hint)
      values(sid,decode(recipient->>'target','hex'),recipient->>'hint')
      on conflict(shelf_id,target) do nothing;
    if found then added=added+1; end if;
  end loop;
  return entries is not null or added>0;
exception when check_violation or not_null_violation then return false;
end $$;

create or replace function tomo_social.shelf_invite(target text,name text,entries jsonb) returns boolean
language sql security definer set search_path = pg_catalog as $$
  select tomo_social.shelf_publish(null,null,name,entries,
    jsonb_build_array(jsonb_build_object('target',target,'hint','Convite anterior')))
$$;

create or replace function tomo_social.shelf_action(shelf uuid,action text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  if action='accept' then
    update tomo_private.readers set reader_id=me.uid
      where shelf_id=shelf and reader_id is null and target=me.digest;
  elsif action='decline' then
    delete from tomo_private.readers where shelf_id=shelf and reader_id is null and target=me.digest;
  elsif action='revoke' then
    delete from tomo_social.shared_shelves where id=shelf and owner_id=me.uid;
  else return false;
  end if;
  return found;
end $$;

create function tomo_social.shelf_remove(shelf uuid, invitation uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  delete from tomo_private.readers r using tomo_social.shared_shelves s
    where s.id=shelf and s.owner_id=me.uid and r.shelf_id=s.id and r.id=invitation;
  return found;
end $$;
revoke all on function tomo_social.shelf_publish(uuid,integer,text,jsonb,jsonb),
  tomo_social.shelf_remove(uuid,uuid) from public,anon,authenticated;
grant execute on function tomo_social.shelf_publish(uuid,integer,text,jsonb,jsonb),
  tomo_social.shelf_remove(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
