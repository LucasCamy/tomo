begin;

-- Um editor é sempre um leitor que aceitou o convite. Excluir o convite
-- (inclusive ao bloquear) remove a permissão sem um segundo cadastro.
alter table tomo_private.readers add column if not exists editor boolean not null default false
  check(not editor or reader_id is not null);

-- Créditos esparsos para obras de colaboradores. Ausência = obra do dono.
-- Quando uma conta é excluída, o crédito passa a ser anônimo.
create table if not exists tomo_private.team_credits (
  shelf_id uuid not null references tomo_social.shared_shelves(id) on delete cascade,
  url text not null,
  author uuid references tomo_social.participants(id) on delete set null,
  primary key(shelf_id,url)
);
create index if not exists team_credit_author on tomo_private.team_credits(author);
create table if not exists tomo_private.team_history (
  id uuid primary key default gen_random_uuid(),
  shelf_id uuid not null references tomo_social.shared_shelves(id) on delete cascade,
  revision integer not null,
  at timestamptz not null default clock_timestamp(),
  sequence_no bigint generated always as identity,
  actor uuid references tomo_social.participants(id) on delete set null,
  action text not null check(action in ('add','edit','remove','restore','update','grant','revoke')),
  title text,
  removed jsonb,
  author uuid references tomo_social.participants(id) on delete set null
);
create index if not exists team_history_shelf on tomo_private.team_history(shelf_id,sequence_no desc);
create table if not exists tomo_private.team_usage (
  account uuid primary key references tomo_social.participants(id) on delete cascade,
  day date not null,
  changes integer not null
);
alter table tomo_private.team_history enable row level security;
alter table tomo_private.team_usage enable row level security;
alter table tomo_private.team_credits enable row level security;
revoke all on tomo_private.team_history,tomo_private.team_usage,tomo_private.team_credits
  from public,anon,authenticated;
do $$ begin
  if exists(select from pg_roles where rolname='tomo_backup') then
    grant select on sequence tomo_private.team_history_sequence_no_seq to tomo_backup;
    grant select on tomo_private.team_history,tomo_private.team_usage,tomo_private.team_credits to tomo_backup;
  end if;
end $$;

create or replace function tomo_private.team_charge(account uuid) returns void
language plpgsql set search_path=pg_catalog as $$
declare total integer;
begin
  insert into tomo_private.team_usage as u values($1,(now() at time zone 'UTC')::date,1)
    on conflict on constraint team_usage_pkey do update set day=excluded.day,
    changes=case when u.day=excluded.day then u.changes+1 else 1 end
    returning changes into total;
  if total>100 then raise check_violation; end if;
end $$;

create or replace function tomo_private.trim_team(shelf uuid) returns void
language sql set search_path=pg_catalog as $$
  delete from tomo_private.team_history h where h.id in (
    select id from tomo_private.team_history where shelf_id=$1 order by sequence_no desc offset 50
  )
$$;

create or replace function tomo_private.audit_team() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
  if old.visibility<>'specific' then return null; end if;
  if new.visibility<>'specific' then
    delete from tomo_private.team_history where shelf_id=new.id;
    delete from tomo_private.team_credits where shelf_id=new.id;
    return null;
  end if;
  -- Uma alteração individual já gravou o evento nesta revisão. A substituição
  -- pelo dono (inclusive via versões antigas) registra as URLs retiradas em lote.
  if not exists(select from tomo_private.team_history where shelf_id=new.id and revision=new.revision) then
    insert into tomo_private.team_history(shelf_id,revision,actor,action,title,removed,author)
      select new.id,new.revision,new.owner_id,'remove',old_item->>'title',old_item,
        case when c.shelf_id is null then new.owner_id else c.author end
      from jsonb_array_elements(old.items) old_item
      left join tomo_private.team_credits c on c.shelf_id=new.id and c.url=old_item->>'url'
      where old_item->>'url' not in (select item->>'url' from jsonb_array_elements(new.items) item)
      limit 49;
    insert into tomo_private.team_history(shelf_id,revision,actor,action,title)
      values(new.id,new.revision,new.owner_id,'update',new.title);
  end if;
  -- Uma duplicação de URL por substituição em lote deixa a autoria ambígua.
  delete from tomo_private.team_credits c where c.shelf_id=new.id and c.url not in
    (select item->>'url' from jsonb_array_elements(new.items) item group by 1 having count(*)=1);
  perform tomo_private.trim_team(new.id);
  return null;
end $$;
create or replace trigger audit_team after update of items,visibility on tomo_social.shared_shelves
  for each row execute function tomo_private.audit_team();

-- A publicação continua sendo do dono, mas o alerta é de quem fez a alteração.
-- O acesso de ambos é revalidado por visible_notifications ao consultar ou enviar.
create or replace function tomo_private.notify_team() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare source uuid; recipient uuid;
begin
  if old.revision=new.revision or new.visibility<>'specific' then return null; end if;
  select h.actor into source from tomo_private.team_history h
    where h.shelf_id=new.id and h.revision=new.revision order by h.sequence_no desc limit 1;
  source:=coalesce(source,new.owner_id);
  for recipient in
    select new.owner_id union select r.reader_id from tomo_private.readers r
      where r.shelf_id=new.id and r.reader_id is not null order by 1
  loop
    perform tomo_private.push_notification(recipient,source,'update',new.id);
  end loop;
  return null;
end $$;
create or replace trigger notify_revision after update of revision on tomo_social.shared_shelves
  for each row execute function tomo_private.notify_team();

create or replace function tomo_private.team_handle(account uuid,viewer uuid)
returns text language sql stable strict set search_path=pg_catalog as $$
  select handle from tomo_private.profiles where id=$1 and tomo_private.verified($1)
    and not tomo_private.discussion_blocked($1,$2)
$$;

create or replace function tomo_social.shelf_team(shelf uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare me uuid; source tomo_social.shared_shelves; mine boolean; owner_handle text;
begin
  select uid into me from tomo_private.actor();
  if not tomo_private.can_read_shelf(me,$1) then return null; end if;
  select * into source from tomo_social.shared_shelves where id=$1;
  mine:=source.owner_id=me;
  owner_handle:=tomo_private.team_handle(source.owner_id,me);
  return jsonb_build_object(
    'revision',source.revision,
    'role',case when mine then 'owner' when exists(select from tomo_private.readers r
      where r.shelf_id=$1 and r.reader_id=me and r.editor) then 'editor' else 'reader' end,
    'editors',array(select r.id from tomo_private.readers r where mine and r.shelf_id=$1 and r.editor order by r.id),
    'authors',array(select case when c.shelf_id is null then owner_handle
      else tomo_private.team_handle(c.author,me) end
      from jsonb_array_elements(source.items) with ordinality e(item,ord)
      left join tomo_private.team_credits c on c.shelf_id=$1 and c.url=e.item->>'url' order by e.ord),
    'history',array(select jsonb_build_object('id',h.id,'at',h.at,'actor',tomo_private.team_handle(h.actor,me),
      'action',h.action,'title',case when mine then h.title end,'removed',case when mine then h.removed end)
      from tomo_private.team_history h where h.shelf_id=$1 order by h.sequence_no desc)
  );
end $$;

create or replace function tomo_social.shelf_editor(shelf uuid,invitation uuid,enabled boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid; rev integer;
begin
  select uid into me from tomo_private.actor();
  lock table tomo_private.blocks in share mode;
  select revision into rev from tomo_social.shared_shelves s
    where s.id=$1 and s.owner_id=me and s.visibility='specific' for update;
  if not found or $3 is null then return false; end if;
  update tomo_private.readers r set editor=$3
    where r.shelf_id=$1 and r.id=$2 and r.reader_id is not null and r.editor<>$3
      and (not $3 or (tomo_private.verified(r.reader_id) and not tomo_private.discussion_blocked(me,r.reader_id)));
  if not found then return false; end if;
  -- O limite de uso nunca impede retirar um privilégio já concedido.
  if $3 then perform tomo_private.team_charge(me); end if;
  insert into tomo_private.team_history(shelf_id,revision,actor,action)
    values($1,rev,me,case when $3 then 'grant' else 'revoke' end);
  perform tomo_private.trim_team($1);
  return true;
exception when check_violation then return false;
end $$;

create or replace function tomo_social.shelf_change(
  shelf uuid,expected integer,action text,position_index integer,entry jsonb,recovery uuid
) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid; source tomo_social.shared_shelves; previous jsonb; item jsonb; result jsonb; creator uuid;
begin
  select uid into me from tomo_private.actor();
  if $3 is null or $3 not in ('add','edit','remove','restore') then return false; end if;
  lock table tomo_private.blocks in share mode;
  select * into source from tomo_social.shared_shelves s
    where s.id=$1 and s.revision=$2 and s.visibility='specific' and tomo_private.can_read_shelf(me,s.id)
    for update;
  if not found then return false; end if;
  if source.owner_id<>me then
    if $3='restore' then return false; end if;
    perform 1 from tomo_private.readers r where r.shelf_id=$1 and r.reader_id=me and r.editor for share;
    if not found then return false; end if;
  end if;

  if ($3 in ('add','edit'))<>($5 is not null) or ($3='restore')<>($6 is not null)
     or ($3 in ('edit','remove'))<>($4 is not null) then return false; end if;
  if $5 is not null and not tomo_social.valid_items(jsonb_build_array($5)) then return false; end if;
  item:=$5;
  creator:=me;
  if $3 in ('edit','remove') then
    if $4<0 or $4>=jsonb_array_length(source.items) then return false; end if;
    previous:=source.items->$4;
    select c.author into creator from tomo_private.team_credits c where c.shelf_id=$1 and c.url=previous->>'url';
    if not found then creator:=source.owner_id; end if;
    if $3='edit' then
      if previous=item then return false; end if;
      result:=jsonb_set(source.items,array[$4::text],item,false);
    else
      if jsonb_array_length(source.items)=1 then return false; end if;
      result:=source.items-$4;
    end if;
  else
    if $3='restore' then
      select h.removed,h.author into item,creator from tomo_private.team_history h
        where h.shelf_id=$1 and h.id=$6 and h.action='remove' and h.removed is not null for update;
      if not found then return false; end if;
    end if;
    result:=source.items||jsonb_build_array(item);
  end if;
  if item is not null and item->>'url' is distinct from previous->>'url'
    and exists(select from jsonb_array_elements(source.items) e where e->>'url'=item->>'url')
    then return false; end if;

  perform tomo_private.team_charge(me);
  if $3='restore' then
    update tomo_private.team_history set removed=null,author=null where id=$6;
  end if;
  insert into tomo_private.team_history(shelf_id,revision,actor,action,title,removed,author)
    values($1,$2+1,me,$3,coalesce(item,previous)->>'title',
      case when $3='remove' then previous end,case when $3='remove' then creator end);
  update tomo_social.shared_shelves set items=result,revision=$2+1 where id=$1;
  if item is not null and creator is distinct from source.owner_id then
    insert into tomo_private.team_credits(shelf_id,url,author) values($1,item->>'url',creator)
      on conflict do nothing;
  end if;
  return true;
exception when check_violation or not_null_violation then return false;
end $$;

revoke all on function tomo_private.team_charge(uuid),tomo_private.trim_team(uuid),tomo_private.notify_team(),
  tomo_private.audit_team(),tomo_private.team_handle(uuid,uuid),tomo_social.shelf_team(uuid),
  tomo_social.shelf_editor(uuid,uuid,boolean),tomo_social.shelf_change(uuid,integer,text,integer,jsonb,uuid)
  from public,anon,authenticated;
grant execute on function tomo_social.shelf_team(uuid),tomo_social.shelf_editor(uuid,uuid,boolean),
  tomo_social.shelf_change(uuid,integer,text,integer,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
