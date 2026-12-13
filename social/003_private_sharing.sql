begin;
-- Corrige identidades Google do piloto criadas antes da configuração do papel JWT.
update auth.users u set role='authenticated'
  where coalesce(u.role,'')='' and u.aud='authenticated'
    and u.raw_app_meta_data->>'provider'='google'
    and exists(select from tomo_social.participants p where p.id=u.id);
-- Um convite pendente reserva a única coleção do dono. Só o aceite define o leitor.
alter table tomo_social.shared_shelves alter column reader_id drop not null;
alter table tomo_social.shared_shelves add column if not exists recipient bytea;
alter table tomo_social.shared_shelves drop constraint if exists valid_recipient;
alter table tomo_social.shared_shelves add constraint valid_recipient
  check ((reader_id is not null and recipient is null) or
         (reader_id is null and recipient is not null and octet_length(recipient) = 32));
revoke all on tomo_social.shared_shelves from public, anon, authenticated;
revoke insert(reader_id,title,items), update(title,items) on tomo_social.shared_shelves from authenticated;

-- O JWT não prolonga uma sessão revogada. O e-mail vem da identidade confirmada.
create or replace function tomo_private.actor(out uid uuid, out digest bytea)
language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  select u.id,a.email_hash into uid,digest
    from auth.users u join auth.sessions s on s.user_id=u.id
    join tomo_private.invites a on a.email_hash=sha256(convert_to(lower(u.email),'UTF8'))
    join tomo_social.participants p on p.id=u.id
    where u.id=auth.uid() and u.email_confirmed_at is not null
      and s.id::text=(current_setting('request.jwt.claims',true)::jsonb->>'session_id');
  if uid is null then raise exception 'Sessão encerrada' using errcode='42501'; end if;
end $$;
revoke all on function tomo_private.actor() from public, anon, authenticated;

create or replace function tomo_social.shelf_list() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'title',s.title,'count',jsonb_array_length(s.items),
    'mine',s.owner_id=me.uid,'pending',s.reader_id is null,
    'items',case when s.owner_id=me.uid or s.reader_id=me.uid then s.items else '[]'::jsonb end
  ) order by s.title,s.id),'[]'::jsonb)
  from tomo_social.shared_shelves s
  where s.owner_id=me.uid or s.reader_id=me.uid or s.recipient=me.digest);
end $$;

create or replace function tomo_social.shelf_invite(target text, name text, entries jsonb) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  if target is null or target !~ '^[0-9a-f]{64}$' or decode(target,'hex')=me.digest then return false; end if;
  insert into tomo_social.shared_shelves(owner_id,recipient,title,items)
    values(me.uid,decode(target,'hex'),name,entries) on conflict(owner_id) do nothing;
  return found;
exception when check_violation or not_null_violation then return false;
end $$;

create or replace function tomo_social.shelf_action(shelf uuid, action text) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me record;
begin
  select * into me from tomo_private.actor();
  if action='accept' then
    update tomo_social.shared_shelves set reader_id=me.uid,recipient=null
      where id=shelf and reader_id is null and recipient=me.digest;
  elsif action='decline' then
    delete from tomo_social.shared_shelves where id=shelf and reader_id is null and recipient=me.digest;
  elsif action='revoke' then
    delete from tomo_social.shared_shelves where id=shelf and owner_id=me.uid;
  else return false;
  end if;
  return found;
end $$;

revoke all on function tomo_social.shelf_list(), tomo_social.shelf_invite(text,text,jsonb),
  tomo_social.shelf_action(uuid,text) from public, anon, authenticated;
grant execute on function tomo_social.shelf_list(), tomo_social.shelf_invite(text,text,jsonb),
  tomo_social.shelf_action(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
