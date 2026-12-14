begin;

-- A coluna inicial preserva o acesso de todos os convites anteriores.
alter table tomo_private.profiles
  add column if not exists bio text not null default '' check (length(bio)<=160 and bio !~ '[[:cntrl:]]'),
  add column if not exists avatar text not null default '' check (octet_length(avatar)<=21871);
alter table tomo_social.shared_shelves
  add column if not exists visibility text not null default 'specific'
    check (visibility in ('private','specific','friends','public')),
  add column if not exists featured boolean not null default false;

-- Fotos do canvas. Aceitar JPEG baseline quadrado de 96 px e até 16 KiB.
-- Não aceitar metadados EXIF, comentários, URLs de terceiros ou SVG.
create or replace function tomo_private.valid_avatar(value text) returns boolean
language plpgsql immutable strict set search_path = pg_catalog as $$
declare picture bytea; pos integer=2; marker integer; bytes integer; frame boolean=false;
begin
  if $1 in ('','book','cat','coffee','moon','compass','star') then return true; end if;
  if octet_length($1)>21871 or $1 !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then return false; end if;
  picture:=decode(substr($1,24),'base64');
  if length(picture) not between 64 and 16384 or substr(picture,1,2)<>decode('ffd8','hex')
    or substr(picture,length(picture)-1)<>decode('ffd9','hex') then return false; end if;
  while pos+4<length(picture) loop
    if get_byte(picture,pos)<>255 then return false; end if;
    marker:=get_byte(picture,pos+1);
    bytes:=get_byte(picture,pos+2)*256+get_byte(picture,pos+3);
    if bytes<2 or pos+bytes+4>=length(picture) then return false; end if;
    if marker=192 then
      if frame or bytes<>17 or substr(picture,pos+5,6)<>decode('080060006003','hex') then return false; end if;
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

create or replace function tomo_social.profile_edit(bio text,avatar text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  if $1 is null or length($1)>160 or tomo_private.valid_avatar($2) is not true then return false; end if;
  update tomo_private.profiles set bio=btrim($1),avatar=$2 where id=me;
  return found;
exception when check_violation then return false;
end $$;

-- Não multiplicar o custo de fotos em cada lista da navegação.
create or replace function tomo_private.relationship_state() returns jsonb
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
      select r.kind,jsonb_agg(jsonb_build_object('handle',p.handle,'name',p.name,
        'avatar',case when length(p.avatar)<=16 then p.avatar else '' end) order by p.handle) as members
        from related r join tomo_private.profiles p using(id) group by r.kind
    )
    select jsonb_build_object(
      'profile',(select jsonb_build_object('handle',p.handle,'name',p.name,'bio',p.bio,'avatar',p.avatar)
        from tomo_private.profiles p where p.id=me.uid),
      'friends','[]'::jsonb,'incoming','[]'::jsonb,'outgoing','[]'::jsonb,'blocked','[]'::jsonb
    ) || coalesce((select jsonb_object_agg(kind,members) from grouped),'{}'::jsonb)
  );
end $$;

-- Com subject nulo, somente as próprias publicações e os convites diretos.
-- No perfil do colega, incluir também a audiência autorizada no momento da consulta.
create or replace function tomo_private.profile_shelves(viewer uuid,digest bytea,subject uuid,friends boolean)
returns jsonb language sql stable set search_path = pg_catalog as $$
  with visible as (
    select s.*,r.reader_id is null and s.owner_id<>$1 and s.visibility='specific' as pending,
      case when $3 is null or $3=$1 or s.visibility<>'specific' then 'published'
        when s.owner_id=$1 then 'sent' else 'received' end as direction
    from tomo_social.shared_shelves s
    left join tomo_private.readers r on r.shelf_id=s.id and s.visibility='specific' and s.owner_id<>$1
      and (r.reader_id=$1 or (r.reader_id is null and (r.account_id=$1 or (r.account_id is null and r.target=$2))))
    where case
      when s.owner_id=$1 then $3 is null or $3=$1 or (s.visibility='specific' and exists(
        select from tomo_private.readers g where g.shelf_id=s.id and (g.reader_id=$3 or g.account_id=$3)))
      when $3 is null then r.id is not null and tomo_private.verified(s.owner_id)
        and not tomo_private.discussion_blocked($1,s.owner_id)
      else s.owner_id=$3 and (r.id is not null or s.visibility='public' or (s.visibility='friends' and $4))
    end
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'owner',case when s.owner_id<>$1 and p.id is not null then
      jsonb_build_object('handle',p.handle,'name',p.name) end,
    'id',s.id,'title',s.title,'count',jsonb_array_length(s.items),'revision',s.revision,
    'mine',s.owner_id=$1,'pending',s.pending,'visibility',s.visibility,'featured',s.featured,
    'direction',s.direction,'items',case when s.pending then '[]'::jsonb else s.items end,
    'readers',case when s.owner_id=$1 then coalesce((select jsonb_agg(
      jsonb_build_object('id',g.id,'hint',coalesce('@'||gp.handle,g.hint),'pending',g.reader_id is null) order by g.hint,g.id)
      from tomo_private.readers g left join tomo_private.profiles gp on gp.id=g.account_id where g.shelf_id=s.id),'[]'::jsonb) else '[]'::jsonb end
  ) order by s.featured desc,s.title,s.id),'[]'::jsonb)
  from visible s left join tomo_private.profiles p on p.id=s.owner_id
$$;

create or replace function tomo_social.shelf_list() returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select tomo_private.profile_shelves(a.uid,a.digest,null,false) from tomo_private.actor() a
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
      'friendCount',(select count(*) from tomo_private.friendships where accepted and person.id in (sender,recipient))),
    'relation',relation,'shelves',tomo_private.profile_shelves(me.uid,me.digest,person.id,relation='friend'));
end $$;

-- O contrato legado permanece restrito a convites. Um cliente antigo nunca
-- atualiza o conteúdo de uma publicação aberta sem confirmar a audiência.
do $$ begin
  if to_regprocedure('tomo_private.publish_direct(uuid,integer,text,jsonb,jsonb)') is null then
    alter function tomo_social.shelf_publish(uuid,integer,text,jsonb,jsonb) set schema tomo_private;
    alter function tomo_private.shelf_publish(uuid,integer,text,jsonb,jsonb) rename to publish_direct;
  end if;
end $$;

create or replace function tomo_social.shelf_publish(shelf uuid,expected integer,name text,entries jsonb,targets jsonb)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  if $1 is not null then
    lock table tomo_private.blocks in share mode;
    perform 1 from tomo_social.shared_shelves s where s.id=$1 and s.owner_id=me
      and s.revision=$2 and s.visibility='specific' for update;
    if not found then return false; end if;
  end if;
  return tomo_private.publish_direct($1,$2,$3,$4,$5);
end $$;

create or replace function tomo_social.shelf_create(name text,entries jsonb,visibility text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  if $3 is null or $3 not in ('private','friends','public') then return false; end if;
  perform 1 from tomo_social.participants where id=me for update;
  if not exists(select from tomo_private.profiles where id=me) then return false; end if;
  if (select count(*) from tomo_social.shared_shelves where owner_id=me)>=20 then raise exception 'shelf_limit'; end if;
  insert into tomo_social.shared_shelves(owner_id,title,items,visibility) values(me,$1,$2,$3);
  return true;
exception when check_violation or not_null_violation then return false;
end $$;

create or replace function tomo_social.shelf_update(shelf uuid,expected integer,name text,entries jsonb,visibility text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  update tomo_social.shared_shelves s set title=$3,items=$4,revision=s.revision+1
    where s.id=$1 and s.owner_id=me and s.revision=$2 and s.visibility=$5 and $5 in ('private','friends','public');
  return found;
exception when check_violation or not_null_violation then return false;
end $$;

create or replace function tomo_social.shelf_visibility(shelf uuid,revision integer,visibility text,featured boolean)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid; previous text;
begin
  select uid into me from tomo_private.actor();
  if $3 is null or $3 not in ('private','friends','public') or $4 is null or ($4 and $3='private')
    or not exists(select from tomo_private.profiles where id=me) then return false; end if;
  select s.visibility into previous from tomo_social.shared_shelves s
    where s.id=$1 and s.owner_id=me and s.revision=$2 for update;
  if not found then return false; end if;
  if previous='specific' then
    delete from tomo_private.readers where shelf_id=$1;
    delete from tomo_private.notifications where shelf_id=$1;
  end if;
  update tomo_social.shared_shelves s set visibility=$3,featured=$4,revision=s.revision+1 where s.id=$1;
  return true;
end $$;

-- Conversas só existem no âmbito direto original. A mudança é irreversível
-- para esta cópia e não reutiliza a conversa com novos leitores.
create or replace function tomo_private.can_read_shelf(account uuid,shelf uuid) returns boolean
language sql stable set search_path = pg_catalog as $$
  select exists(select from tomo_social.shared_shelves s where s.id=$2 and s.visibility='specific' and
    (s.owner_id=$1 or (
      tomo_private.verified(s.owner_id) and not tomo_private.discussion_blocked($1,s.owner_id) and
      exists(select from tomo_private.readers r where r.shelf_id=s.id and r.reader_id=$1)
    )))
$$;

revoke all on function tomo_private.publish_direct(uuid,integer,text,jsonb,jsonb),
  tomo_private.profile_shelves(uuid,bytea,uuid,boolean),tomo_private.valid_avatar(text)
  from public,anon,authenticated;
revoke all on function tomo_social.profile_view(text),tomo_social.profile_edit(text,text),
  tomo_social.shelf_publish(uuid,integer,text,jsonb,jsonb),tomo_social.shelf_create(text,jsonb,text),
  tomo_social.shelf_update(uuid,integer,text,jsonb,text),tomo_social.shelf_visibility(uuid,integer,text,boolean)
  from public,anon,authenticated;
grant execute on function tomo_social.profile_view(text),tomo_social.profile_edit(text,text),
  tomo_social.shelf_publish(uuid,integer,text,jsonb,jsonb),tomo_social.shelf_create(text,jsonb,text),
  tomo_social.shelf_update(uuid,integer,text,jsonb,text),tomo_social.shelf_visibility(uuid,integer,text,boolean)
  to authenticated;
notify pgrst,'reload schema';
commit;
