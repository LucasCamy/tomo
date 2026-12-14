begin;

-- Os dados de apresentação são opcionais. Clientes antigos continuam alterando
-- só a foto e a biografia pelo contrato profile_edit(text,text).
alter table tomo_private.profiles
  add column if not exists banner text not null default '' check(octet_length(banner)<=65536),
  add column if not exists accent text not null default 'default' check(accent in ('default','green','blue','purple')),
  add column if not exists show_stats boolean not null default false,
  add column if not exists favorites jsonb not null default '[]'
    check(jsonb_typeof(favorites)='array' and jsonb_array_length(favorites)<=6);

-- O mesmo validador de JPEG baseline para os dois tamanhos de canvas.
create or replace function tomo_private.valid_canvas(value text,frame_header bytea,max_bytes integer) returns boolean
language plpgsql immutable strict set search_path = pg_catalog as $$
declare picture bytea; pos integer=2; marker integer; bytes integer; frame boolean=false;
begin
  if octet_length($1)>23+4*(($3+2)/3) or $1 !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then return false; end if;
  picture:=decode(substr($1,24),'base64');
  if length(picture) not between 64 and $3 or substr(picture,1,2)<>decode('ffd8','hex')
    or substr(picture,length(picture)-1)<>decode('ffd9','hex') then return false; end if;
  while pos+4<length(picture) loop
    if get_byte(picture,pos)<>255 then return false; end if;
    marker:=get_byte(picture,pos+1);
    bytes:=get_byte(picture,pos+2)*256+get_byte(picture,pos+3);
    if bytes<2 or pos+bytes+4>=length(picture) then return false; end if;
    if marker=192 then
      if frame or bytes<>17 or substr(picture,pos+5,6)<>$2 then return false; end if;
      frame:=true;
    elsif marker=218 then
      if not frame or bytes<>12 then return false; end if;
      -- Após SOS só aceitar dados codificados, sem outros segmentos.
      for i in pos+bytes+2..length(picture)-3 loop
        if get_byte(picture,i)=255 and get_byte(picture,i+1)<>0 then return false; end if;
      end loop;
      return true;
    elsif marker=224 then
      if bytes<>16 or substr(picture,pos+5,5)<>decode('4a46494600','hex') then return false; end if;
    elsif marker not in (196,219) then return false;
    end if;
    pos:=pos+bytes+2;
  end loop;
  return false;
exception when invalid_parameter_value or invalid_text_representation then return false;
end $$;

create or replace function tomo_private.valid_avatar(value text) returns boolean
language sql immutable strict set search_path=pg_catalog as $$
  select $1 in ('','book','cat','coffee','moon','compass','star')
    or tomo_private.valid_canvas($1,decode('080060006003','hex'),16384)
$$;

-- Resolver títulos sempre pelo estado atual da publicação. A referência salva
-- contém apenas a estante e a URL. O primeiro título vence em URLs repetidas.
create or replace function tomo_private.resolve_works(owner_id uuid,refs jsonb) returns jsonb
language sql stable set search_path=pg_catalog as $$
  select coalesce(jsonb_agg(r.entry || jsonb_build_object('title',work.title) order by r.ord),'[]')
    from jsonb_array_elements($2) with ordinality r(entry,ord)
    join tomo_social.shared_shelves s on s.id::text=r.entry->>'shelf'
      and s.owner_id=$1 and s.visibility='public'
    cross join lateral (
      select item->>'title' as title from jsonb_array_elements(s.items) item
        where item->>'url'=r.entry->>'url' limit 1
    ) work
$$;

create or replace function tomo_social.profile_showcase(
  bio text,avatar text,banner text,accent text,show_stats boolean,favorites jsonb
) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid; total integer;
begin
  select uid into me from tomo_private.actor();
  if $1 is null or length($1)>160 or tomo_private.valid_avatar($2) is not true
    or $3 is null or ($3<>'' and not tomo_private.valid_canvas($3,decode('0800f002d003','hex'),49134))
    or $4 is null or $5 is null or jsonb_typeof($6) is distinct from 'array' then return false; end if;
  total:=jsonb_array_length($6);
  if total>6 or exists(select from jsonb_array_elements($6) e where jsonb_typeof(e)<>'object') then
    return false;
  end if;
  if exists(select from jsonb_array_elements($6) e where jsonb_typeof(e->'shelf') is distinct from 'string'
    or jsonb_typeof(e->'url') is distinct from 'string' or e-'shelf'-'url'<>'{}'::jsonb)
    or (select count(distinct e) from jsonb_array_elements($6) e)<>total then return false; end if;
  -- A mesma ordem de bloqueio da manutenção automática, estantes antes do perfil.
  perform 1 from tomo_social.shared_shelves s where s.owner_id=me and s.visibility='public'
    and s.id::text in (select e->>'shelf' from jsonb_array_elements($6) e)
    order by s.id for share;
  if jsonb_array_length(tomo_private.resolve_works(me,$6))<>total then return false; end if;
  update tomo_private.profiles set bio=btrim($1),avatar=$2,banner=$3,accent=$4,show_stats=$5,favorites=$6
    where id=me;
  return found;
exception when check_violation then return false;
end $$;

create or replace function tomo_private.prune_showcase() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare remaining jsonb:='[]';
begin
  if old.visibility<>'public' then return null; end if;
  if tg_op='UPDATE' and new.visibility='public' then remaining:=new.items; end if;
  update tomo_private.profiles p set favorites=(
    select coalesce(jsonb_agg(r.entry order by r.ord),'[]')
    from jsonb_array_elements(p.favorites) with ordinality r(entry,ord)
    where r.entry->>'shelf'<>old.id::text
       or exists(select from jsonb_array_elements(remaining) item where item->>'url'=r.entry->>'url')
  ) where p.id=old.owner_id and p.favorites @> jsonb_build_array(jsonb_build_object('shelf',old.id));
  return null;
end $$;
create or replace trigger prune_showcase after update of items,visibility or delete on tomo_social.shared_shelves
  for each row execute function tomo_private.prune_showcase();

create or replace function tomo_private.public_stats(owner_id uuid,viewer uuid) returns jsonb
language sql stable set search_path=pg_catalog as $$
  with published as (
    select s.id,jsonb_array_length(s.items) as works from tomo_social.shared_shelves s
      where s.owner_id=$1 and s.visibility='public'
  )
  select jsonb_build_object('shelves',count(*),'works',coalesce(sum(works),0),
    'likes',(select count(*) from tomo_private.shelf_interactions i join published s on i.shelf_id=s.id
      where i.action='like' and tomo_private.verified(i.account)
        and not tomo_private.discussion_blocked(i.account,$2)))
  from published
$$;

create or replace function tomo_social.profile_view(handle text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me record; person tomo_private.profiles; relation text;
begin
  select * into me from tomo_private.actor();
  select * into person from tomo_private.profiles p where p.handle=tomo_private.normalize_handle($1);
  if not found or not tomo_private.verified(person.id) or tomo_private.discussion_blocked(me.uid,person.id)
    then return null; end if;
  if me.uid=person.id then relation:='self';
  else
    select case when f.accepted then 'friend' when f.sender=me.uid then 'outgoing' else 'incoming' end
      into relation from tomo_private.friendships f
      where (f.sender=me.uid and f.recipient=person.id) or (f.sender=person.id and f.recipient=me.uid);
    if not found then relation:='none'; end if;
  end if;
  return jsonb_build_object(
    'profile',jsonb_build_object('handle',person.handle,'name',person.name,'bio',person.bio,'avatar',person.avatar,
      'banner',person.banner,'accent',person.accent,'showStats',person.show_stats,
      'favorites',tomo_private.resolve_works(person.id,person.favorites),
      'stats',case when person.show_stats then tomo_private.public_stats(person.id,me.uid) end,
      'friendCount',(select count(*) from tomo_private.friendships where accepted and person.id in (sender,recipient))),
    'relation',relation,'shelves',tomo_private.profile_shelves(me.uid,me.digest,person.id,relation='friend'));
end $$;

revoke all on function tomo_private.valid_canvas(text,bytea,integer),
  tomo_private.prune_showcase(),tomo_private.public_stats(uuid,uuid),tomo_private.resolve_works(uuid,jsonb),
  tomo_social.profile_showcase(text,text,text,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function tomo_social.profile_showcase(text,text,text,text,boolean,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
