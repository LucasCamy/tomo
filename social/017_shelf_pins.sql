begin;
set local lock_timeout = '4s';

-- NULL significa que nenhum dispositivo escolheu fixar ou desafixar ainda.
-- Revogar o convite também remove as preferências daquele leitor.
alter table tomo_private.readers
  add column if not exists pinned boolean,
  add column if not exists seen_revision integer,
  add column if not exists seen_works bytea[];

-- Derivar a identidade somente do conteúdo já publicado. Não receber dados
-- da biblioteca pessoal nem confiar em uma lista de obras enviada pelo cliente.
create or replace function tomo_private.work_key(address text) returns bytea
language plpgsql immutable strict set search_path=pg_catalog as $$
declare
  origin text := substring(address from '^https?://[^/]+');
  path text := rtrim(substr(address,length(origin)+1),'/');
  base text;
  slug text;
  identity text := address;
begin
  base := regexp_replace(path,'(/|[-_])(cap((i|%c3%ad)tulo)?|chapter|chap|ch|ep(isodio)?|c)[-_./]?[0-9]+([.,][0-9]+)?([-_./].*)?$','','i');
  slug := substring(base from '(?i)^/(?:mangas?|manhwas?|manhuas?|obras?|series?|ler|leitor|read|reader|comics?|webtoons?|titles?)/([^/]+)(?:/[0-9]+(?:[.,][0-9]+)?)?$');
  if slug is not null and slug !~* '^(index|view|show|read)([.]php)?$' then
    identity := 'series:'||regexp_replace(origin,'^https?://(www[.])?','')||'/'||lower(slug);
  elsif base<>path and base<>'' and base !~* '^/(mangas?|manhwas?|manhuas?|obras?|series?|ler|leitor|read|reader|comics?|webtoons?|titles?)$' then
    identity := origin||base;
  end if;
  return sha256(convert_to(identity,'UTF8'));
end $$;

create or replace function tomo_social.shelf_pins(action text,shelf uuid,expected integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid; source tomo_social.shared_shelves; invitation tomo_private.readers;
begin
  select uid into me from tomo_private.actor();
  if me is null then return null; end if;
  if $1='list' then
    return coalesce((select jsonb_agg(jsonb_build_object(
      'id',s.id,'title',s.title,'revision',s.revision,'count',jsonb_array_length(s.items),
      'mine',false,'pending',false,'visibility','specific','readers','[]'::jsonb,'items',s.items,
      'owner',case when p.id is not null then jsonb_build_object('name',p.name,'handle',p.handle) end,
      'role',case when r.editor then 'editor' else 'reader' end,
      'unseen',case when r.seen_revision=s.revision then '[]'::jsonb else to_jsonb(array(
        select e.ord-1 from jsonb_array_elements(s.items) with ordinality e(item,ord)
        left join unnest(r.seen_works) old(key) on old.key=tomo_private.work_key(e.item->>'url')
        where old.key is null order by e.ord)) end
      ) order by s.title,s.id)
      from tomo_private.readers r join tomo_social.shared_shelves s on s.id=r.shelf_id
      left join tomo_private.profiles p on p.id=s.owner_id
      where r.reader_id=me and r.pinned and tomo_private.can_read_shelf(me,s.id)), '[]'::jsonb);
  end if;
  if $1 is null or $1 not in ('pin','unpin','seen','migrate') then return 'false'::jsonb; end if;
  select * into source from tomo_social.shared_shelves s
    where s.id=$2 and tomo_private.can_read_shelf(me,s.id) for share;
  if not found then return 'false'::jsonb; end if;
  select * into invitation from tomo_private.readers r
    where r.shelf_id=$2 and r.reader_id=me for update;
  if not found then return 'false'::jsonb; end if;
  if $1='unpin' then
    update tomo_private.readers set pinned=false,seen_revision=null,seen_works=null where id=invitation.id;
  else
    if $1='migrate' and invitation.pinned is not null then return 'true'::jsonb; end if;
    if $1='seen' and invitation.pinned is not true then return 'false'::jsonb; end if;
    if $1<>'migrate' and source.revision is distinct from $3 then return 'false'::jsonb; end if;
    if invitation.pinned and invitation.seen_revision=source.revision then return 'true'::jsonb; end if;
    update tomo_private.readers set pinned=true,seen_revision=source.revision,
      seen_works=array(select distinct tomo_private.work_key(item->>'url') from jsonb_array_elements(source.items) item)
      where id=invitation.id;
  end if;
  return 'true'::jsonb;
end $$;

revoke all on function tomo_private.work_key(text),tomo_social.shelf_pins(text,uuid,integer)
  from public,anon,authenticated;
grant execute on function tomo_social.shelf_pins(text,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
