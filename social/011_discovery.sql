begin;

-- Mudanças no título e no destaque não reiniciam a ordem de publicação.
-- Estantes públicas anteriores à migração não têm data conhecida.
alter table tomo_social.shared_shelves add column if not exists public_since timestamptz;
create or replace function tomo_private.record_publication() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.visibility <> 'public' then
    new.public_since := null;
  elsif tg_op='INSERT' or old.visibility <> 'public' then
    new.public_since := clock_timestamp();
  end if;
  return new;
end $$;
create or replace trigger record_publication before insert or update of visibility
  on tomo_social.shared_shelves for each row execute function tomo_private.record_publication();
create index if not exists public_shelves_recent on tomo_social.shared_shelves
  (featured desc,public_since desc nulls last,id) where visibility='public';

-- Normalizar acentos comuns sem exigir extensões adicionais no PostgreSQL.
create or replace function tomo_private.search_text(value text) returns text
language sql immutable strict set search_path = pg_catalog as $$
  select lower(translate($1,'áàãâäéèêëíìîïóòõôöúùûüçÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇ',
                            'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc'))
$$;

create or replace function tomo_social.social_explore(term text, section text, page integer)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  me uuid;
  needle text;
  results jsonb[];
  empty_page constant jsonb := '{"items":[],"more":false}';
begin
  select uid into me from tomo_private.actor();
  if $1 is null or length($1)>80 or $1 ~ '[[:cntrl:]]'
      or $2 is null or $2 not in ('people','shelves')
      or $3 is null or $3 not between 0 and 99 then return empty_page; end if;

  needle := tomo_private.search_text(btrim(tomo_private.normalize_handle($1)));
  if needle='' and btrim($1)<>'' then return empty_page; end if;

  -- A linha extra indica se há outra página sem contar toda a comunidade.
  if $2='people' then
    if length(needle)<2 then return empty_page; end if;
    results := array(
      select jsonb_build_object('name',p.name,'handle',p.handle,
        'avatar',case when octet_length(p.avatar)<=16 then p.avatar else '' end)
      from tomo_private.profiles p
      where p.id<>me
        and (strpos(p.handle,needle)>0 or strpos(tomo_private.search_text(p.name),needle)>0)
        and tomo_private.verified(p.id) and not tomo_private.discussion_blocked(me,p.id)
      order by (p.handle=needle) desc, starts_with(p.handle,needle) desc, p.handle
      limit 13 offset $3*12
    );
  else
    results := array(
      select jsonb_build_object(
        'id',s.id,'title',s.title,'count',jsonb_array_length(s.items),'featured',s.featured,
        'owner',jsonb_build_object('name',p.name,'handle',p.handle,
          'avatar',case when octet_length(p.avatar)<=16 then p.avatar else '' end))
      from tomo_social.shared_shelves s join tomo_private.profiles p on p.id=s.owner_id
      where s.visibility='public' and s.owner_id<>me
        and (needle='' or strpos(tomo_private.search_text(s.title),needle)>0
          or strpos(p.handle,needle)>0 or strpos(tomo_private.search_text(p.name),needle)>0)
        and tomo_private.verified(p.id) and not tomo_private.discussion_blocked(me,p.id)
      order by s.featured desc,s.public_since desc nulls last,s.id
      limit 13 offset $3*12
    );
  end if;
  return jsonb_build_object('items',results[1:12],'more',$3<99 and cardinality(results)>12);
end $$;

revoke all on function tomo_private.record_publication(),tomo_private.search_text(text),
  tomo_social.social_explore(text,text,integer) from public,anon,authenticated;
grant execute on function tomo_social.social_explore(text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
