-- O esquema privado fica fora do PostgREST. A lista começa vazia.
begin;
create schema if not exists tomo_private;
revoke all on schema tomo_private from public, anon, authenticated;
create table if not exists tomo_private.invites (
  email_hash bytea primary key check (octet_length(email_hash) = 32)
);
revoke all on tomo_private.invites from public, anon, authenticated;

create or replace function tomo_private.guard_signup() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.raw_app_meta_data->>'provider' is distinct from 'google'
    or not exists (select from tomo_private.invites
      where email_hash = sha256(convert_to(lower(new.email), 'UTF8'))) then
    raise exception 'Piloto privado' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Bloqueia também novas sessões se o convite foi removido.
create or replace function tomo_private.guard_session() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not exists (
    select from auth.users u
    join auth.identities i on i.user_id = u.id and i.provider = 'google'
    join tomo_private.invites a on a.email_hash = sha256(convert_to(lower(u.email), 'UTF8'))
    where u.id = new.user_id and u.email_confirmed_at is not null
      and lower(i.identity_data->>'email') = lower(u.email)
      and i.identity_data->>'email_verified' = 'true'
  ) then
    raise exception 'Piloto privado' using errcode = '42501';
  end if;
  insert into tomo_social.participants(id) values (new.user_id) on conflict do nothing;
  return new;
end;
$$;
revoke all on function tomo_private.guard_signup(), tomo_private.guard_session() from public, anon, authenticated;
create or replace trigger tomo_private_signup before insert on auth.users
  for each row execute function tomo_private.guard_signup();
create or replace trigger tomo_private_session before insert on auth.sessions
  for each row execute function tomo_private.guard_session();
commit;
