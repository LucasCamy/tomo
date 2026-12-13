-- Banco exclusivo do piloto. Exige auth.users, auth.uid() e o papel authenticated.
begin;
create schema tomo_social;
revoke all on schema tomo_social from public;
grant usage on schema tomo_social to authenticated;

-- Cadastro apenas por administração. Nenhum endereço de e-mail na API.
create table tomo_social.participants (
  id uuid primary key references auth.users(id) on delete cascade
);
alter table tomo_social.participants enable row level security;
revoke all on tomo_social.participants from public, anon, authenticated;

create function tomo_social.valid_items(entries jsonb) returns boolean
language plpgsql immutable strict set search_path = pg_catalog as $$
declare entry jsonb;
begin
  if jsonb_typeof(entries) <> 'array' then return false; end if;
  if jsonb_array_length(entries) not between 1 and 50 then return false; end if;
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
revoke all on function tomo_social.valid_items(jsonb) from public;
grant execute on function tomo_social.valid_items(jsonb) to authenticated;

-- Um único destinatário por coleção no piloto. A revogação apaga a cópia social.
create table tomo_social.shared_shelves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references tomo_social.participants(id) on delete cascade,
  reader_id uuid not null references tomo_social.participants(id) on delete cascade,
  title text not null check (length(btrim(title)) > 0 and length(title) <= 80 and title !~ '[[:cntrl:]]'),
  items jsonb not null check (tomo_social.valid_items(items)),
  check (owner_id <> reader_id)
);
alter table tomo_social.shared_shelves enable row level security;
revoke all on tomo_social.shared_shelves from public, anon, authenticated;
grant select, delete, insert(reader_id,title,items), update(title,items)
  on tomo_social.shared_shelves to authenticated;
create policy read_copy on tomo_social.shared_shelves for select to authenticated
  using ((select auth.uid()) in (owner_id, reader_id));
create policy publish on tomo_social.shared_shelves for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy edit_copy on tomo_social.shared_shelves for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy revoke_copy on tomo_social.shared_shelves for delete to authenticated
  using ((select auth.uid()) = owner_id);
commit;
