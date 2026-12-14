begin;

-- Só referências aos eventos. Os nomes e índices são lidos do estado atual.
create table if not exists tomo_private.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references tomo_social.participants(id) on delete cascade,
  sender uuid not null references tomo_social.participants(id) on delete cascade,
  kind text not null check (kind in ('friend','invite','update','comment','reply','reaction')),
  shelf_id uuid references tomo_social.shared_shelves(id) on delete cascade,
  comment_id uuid references tomo_private.comments(id) on delete cascade,
  invitation_id uuid references tomo_private.readers(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  is_read boolean not null default false,
  check (sender<>recipient)
);
create index if not exists notifications_recent on tomo_private.notifications(recipient,created_at desc,id desc);
create index if not exists notifications_comment on tomo_private.notifications(comment_id) where comment_id is not null;
create index if not exists notifications_shelf on tomo_private.notifications(shelf_id) where shelf_id is not null;
create unique index if not exists notifications_invite on tomo_private.notifications(invitation_id) where invitation_id is not null;
alter table tomo_private.notifications enable row level security;
revoke all on tomo_private.notifications from public,anon,authenticated;

-- Serializar a retenção por destinatário. Limite igual para lidas e pendentes.
create or replace function tomo_private.push_notification(
  who uuid, source uuid, event text, shelf uuid default null, entry uuid default null, invitation uuid default null
) returns void language plpgsql set search_path = pg_catalog as $$
begin
  if who=source or not tomo_private.verified(who) or not tomo_private.verified(source)
    or tomo_private.discussion_blocked(who,source) then return; end if;
  perform 1 from tomo_social.participants where id=who for no key update;
  if not found then return; end if;
  insert into tomo_private.notifications(recipient,sender,kind,shelf_id,comment_id,invitation_id)
    values(who,source,event,shelf,entry,invitation) on conflict do nothing;
  delete from tomo_private.notifications where id in (
    select n.id from tomo_private.notifications n where n.recipient=who
      order by n.created_at desc,n.id desc offset 100
  );
end $$;

create or replace function tomo_private.notify_relationships() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if tg_table_name='blocks' then
    delete from tomo_private.notifications n where
      (n.sender=new.blocker and n.recipient=new.blocked) or
      (n.sender=new.blocked and n.recipient=new.blocker);
  elsif tg_op='INSERT' and not new.accepted then
    perform tomo_private.push_notification(new.recipient,new.sender,'friend');
  else
    delete from tomo_private.notifications n where n.kind='friend'
      and n.sender=old.sender and n.recipient=old.recipient;
  end if;
  return null;
end $$;
create or replace trigger notify_friend after insert or update of accepted or delete on tomo_private.friendships
  for each row execute function tomo_private.notify_relationships();
create or replace trigger clear_blocked after insert on tomo_private.blocks
  for each row execute function tomo_private.notify_relationships();

create or replace function tomo_private.notify_readers() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare target_account uuid; author uuid; pending record;
begin
  if tg_table_name='participants' then
    -- Um convite por e-mail pode anteceder o primeiro login.
    for pending in
      select r.id,r.shelf_id,s.owner_id from auth.users u
        join tomo_private.readers r on r.target=sha256(convert_to(lower(u.email),'UTF8'))
        join tomo_social.shared_shelves s on s.id=r.shelf_id
      where u.id=new.id and r.account_id is null and r.reader_id is null
    loop
      perform tomo_private.push_notification(new.id,pending.owner_id,'invite',pending.shelf_id,null,pending.id);
    end loop;
  elsif tg_table_name='shared_shelves' then
    if old.revision=new.revision then return null; end if;
    for target_account in select reader_id from tomo_private.readers
      where shelf_id=new.id and reader_id is not null order by reader_id
    loop
      perform tomo_private.push_notification(target_account,new.owner_id,'update',new.id);
    end loop;
  elsif tg_op='INSERT' then
    select s.owner_id into author from tomo_social.shared_shelves s where s.id=new.shelf_id;
    select u.id into target_account from auth.users u
      join tomo_social.participants p on p.id=u.id
      where sha256(convert_to(lower(u.email),'UTF8'))=new.target
        and (new.account_id is null or new.account_id=u.id);
    if target_account is not null then
      perform tomo_private.push_notification(target_account,author,'invite',new.shelf_id,null,new.id);
    end if;
  elsif tg_op='UPDATE' then
    delete from tomo_private.notifications where invitation_id=new.id;
  else
    -- Não reexibir notícias antigas se o dono convidar a mesma pessoa de novo.
    delete from tomo_private.notifications where shelf_id=old.shelf_id
      and (recipient=old.reader_id or sender=old.reader_id);
  end if;
  return null;
end $$;
create or replace trigger notify_signup after insert on tomo_social.participants
  for each row execute function tomo_private.notify_readers();
create or replace trigger notify_invite after insert or update of reader_id or delete on tomo_private.readers
  for each row execute function tomo_private.notify_readers();
create or replace trigger notify_revision after update of revision on tomo_social.shared_shelves
  for each row execute function tomo_private.notify_readers();

create or replace function tomo_private.notify_discussion() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare target_account uuid; shelf uuid;
begin
  if tg_table_name='comment_reactions' then
    if tg_op='DELETE' then
      delete from tomo_private.notifications where kind='reaction' and comment_id=old.comment_id
        and sender=old.author_id;
    else
      select c.author_id,c.shelf_id into target_account,shelf
        from tomo_private.comments c where c.id=new.comment_id;
      if tomo_private.can_read_shelf(target_account,shelf) then
        perform tomo_private.push_notification(target_account,new.author_id,'reaction',shelf,new.comment_id);
      end if;
    end if;
  elsif new.parent_id is not null then
    select c.author_id into target_account from tomo_private.comments c where c.id=new.parent_id;
    if tomo_private.can_read_shelf(target_account,new.shelf_id) then
      perform tomo_private.push_notification(target_account,new.author_id,'reply',new.shelf_id,new.id);
    end if;
  else
    for target_account in
      select owner_id from tomo_social.shared_shelves where id=new.shelf_id
      union select reader_id from tomo_private.readers where shelf_id=new.shelf_id and reader_id is not null
      order by 1
    loop
      perform tomo_private.push_notification(target_account,new.author_id,'comment',new.shelf_id,new.id);
    end loop;
  end if;
  return null;
end $$;
create or replace trigger notify_comment after insert on tomo_private.comments
  for each row execute function tomo_private.notify_discussion();
create or replace trigger notify_reaction after insert or delete on tomo_private.comment_reactions
  for each row execute function tomo_private.notify_discussion();

-- Revalidar acesso no momento da consulta, mesmo para uma sessão já aberta.
create or replace function tomo_private.visible_notifications(account uuid)
returns setof tomo_private.notifications language sql stable set search_path = pg_catalog as $$
  select n.* from tomo_private.notifications n
   where n.recipient=$1 and tomo_private.verified(n.sender)
     and not tomo_private.discussion_blocked(n.sender,$1)
     and case n.kind
       when 'friend' then exists(select from tomo_private.friendships f
         where f.sender=n.sender and f.recipient=$1 and not f.accepted)
       when 'invite' then exists(select from tomo_private.readers r join auth.users u on u.id=$1
         where r.id=n.invitation_id and r.reader_id is null and
           (r.account_id=$1 or (r.account_id is null and r.target=sha256(convert_to(lower(u.email),'UTF8')))))
       else tomo_private.can_read_shelf($1,n.shelf_id)
         and tomo_private.can_read_shelf(n.sender,n.shelf_id)
         and (n.comment_id is null or exists(select from tomo_social.shared_shelves s
           where s.id=n.shelf_id and s.comments_enabled))
     end
$$;
revoke all on function tomo_private.push_notification(uuid,uuid,text,uuid,uuid,uuid),
  tomo_private.notify_relationships(),tomo_private.notify_readers(),tomo_private.notify_discussion(),
  tomo_private.visible_notifications(uuid) from public,anon,authenticated;

create or replace function tomo_social.social_notifications() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  return (select jsonb_build_object(
    'unread',count(*) filter (where not n.is_read),
    'items',coalesce(jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,
      'handle',p.handle,'shelf',n.shelf_id,'item',c.item,
      'createdAt',n.created_at,'read',n.is_read) order by n.created_at desc,n.id desc),'[]'))
    from tomo_private.visible_notifications(me) n
    left join tomo_private.profiles p on p.id=n.sender
    left join tomo_private.comments c on c.id=n.comment_id);
end $$;

create or replace function tomo_social.social_mark_read(notification uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  update tomo_private.notifications n set is_read=true
    from tomo_private.visible_notifications(me) v where n.id=v.id
      and ($1 is null or n.id=$1);
  return $1 is null or found;
end $$;
revoke all on function tomo_social.social_notifications(),tomo_social.social_mark_read(uuid)
  from public,anon,authenticated;
grant execute on function tomo_social.social_notifications(),tomo_social.social_mark_read(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
