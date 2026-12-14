begin;

-- Uma linha por escolha ativa. Favoritos e identidade ficam restritos ao titular.
create table if not exists tomo_private.shelf_interactions (
  account uuid not null references tomo_social.participants(id) on delete cascade,
  shelf_id uuid not null references tomo_social.shared_shelves(id) on delete cascade,
  action text not null check (action in ('like','favorite','follow')),
  primary key (account,shelf_id,action)
);
create index if not exists by_shelf_action on tomo_private.shelf_interactions(shelf_id,action,account);
alter table tomo_private.shelf_interactions enable row level security;
revoke all on tomo_private.shelf_interactions from public,anon,authenticated;
do $$ begin
  if exists(select from pg_roles where rolname='tomo_backup') then
    grant select on tomo_private.shelf_interactions to tomo_backup;
  end if;
end $$;

create or replace function tomo_social.social_interactions(shelf_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  if cardinality($1)>100 then return '[]'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(stats)),'[]') from (
      select s.id as shelf_id,
        count(*) filter(where i.action='like' and i.account=me)>0 as liked,
        count(*) filter(where i.action='favorite' and i.account=me)>0 as favorited,
        count(*) filter(where i.action='follow' and i.account=me)>0 as following,
        count(*) filter(where i.action='like') as likes,
        count(*) filter(where i.action='follow') as followers
      from tomo_social.shared_shelves s
      left join tomo_private.shelf_interactions i on i.shelf_id=s.id
        and (i.account=me or (i.action<>'favorite' and tomo_private.verified(i.account)
          and not tomo_private.discussion_blocked(i.account,me)))
      where s.id=any($1) and s.visibility='public' and tomo_private.verified(s.owner_id)
        and not tomo_private.discussion_blocked(s.owner_id,me)
      group by s.id
    ) stats
  );
end $$;

create or replace function tomo_social.social_set_interaction(shelf_id uuid,action text,enabled boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  if $2 is null or $2 not in ('like','favorite','follow') or $3 is null then return null; end if;
  lock table tomo_private.blocks in share mode;
  perform 1 from tomo_social.shared_shelves s where s.id=$1 and s.visibility='public'
    and s.owner_id<>me and tomo_private.verified(s.owner_id)
    and not tomo_private.discussion_blocked(s.owner_id,me) for share;
  if not found then return null; end if;
  perform 1 from tomo_private.profiles p where p.id=me for no key update;
  if not found then return null; end if;
  if $3 then
    if not exists(select from tomo_private.shelf_interactions i where i.account=me and i.shelf_id=$1)
      and (select count(distinct i.shelf_id) from tomo_private.shelf_interactions i where i.account=me)>=500
    then return null; end if;
    insert into tomo_private.shelf_interactions values(me,$1,$2) on conflict do nothing;
  else
    delete from tomo_private.shelf_interactions i where i.account=me and i.shelf_id=$1 and i.action=$2;
    if $2='follow' then
      delete from tomo_private.notifications n where n.recipient=me and n.shelf_id=$1 and n.kind='update';
    end if;
  end if;
  return tomo_social.social_interactions(array[$1])->0;
end $$;

create or replace function tomo_private.maintain_interactions() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare follower uuid;
begin
  if tg_table_name='blocks' then
    delete from tomo_private.shelf_interactions i using tomo_social.shared_shelves s
      where i.shelf_id=s.id and ((i.account=new.blocker and s.owner_id=new.blocked)
        or (i.account=new.blocked and s.owner_id=new.blocker));
  elsif old.visibility='public' and new.visibility<>'public' then
    delete from tomo_private.shelf_interactions where shelf_id=new.id;
    delete from tomo_private.notifications where shelf_id=new.id and kind='update';
  elsif old.visibility='public' and new.visibility='public' and old.items is distinct from new.items
    and exists(select item->>'url' from jsonb_array_elements(new.items) item
      except select item->>'url' from jsonb_array_elements(old.items) item) then
    -- Uma única atualização por lote. Renomear, remover ou reordenar não dispara alerta.
    for follower in select account from tomo_private.shelf_interactions
      where shelf_id=new.id and action='follow' order by account
    loop
      perform tomo_private.push_notification(follower,new.owner_id,'update',new.id);
    end loop;
  end if;
  return null;
end $$;
create or replace trigger clear_blocked_interactions after insert on tomo_private.blocks
  for each row execute function tomo_private.maintain_interactions();
create or replace trigger update_interactions after update of visibility,items on tomo_social.shared_shelves
  for each row execute function tomo_private.maintain_interactions();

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
       when 'update' then (tomo_private.can_read_shelf($1,n.shelf_id)
         and tomo_private.can_read_shelf(n.sender,n.shelf_id)) or exists(
           select from tomo_private.shelf_interactions i join tomo_social.shared_shelves s on s.id=i.shelf_id
           where i.account=$1 and i.action='follow' and s.visibility='public'
             and s.id=n.shelf_id and s.owner_id=n.sender)
       else tomo_private.can_read_shelf($1,n.shelf_id)
         and tomo_private.can_read_shelf(n.sender,n.shelf_id)
         and (n.comment_id is null or exists(select from tomo_social.shared_shelves s
           where s.id=n.shelf_id and s.comments_enabled))
     end
$$;

create or replace function tomo_social.social_notifications() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare me uuid;
begin
  select uid into me from tomo_private.actor();
  return (select jsonb_build_object(
    'unread',count(*) filter (where not n.is_read),
    'items',coalesce(jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,
      'handle',p.handle,'shelf',n.shelf_id,'item',c.item,
      'createdAt',n.created_at,'read',n.is_read)
      || case when n.kind='update' and exists(select from tomo_social.shared_shelves s
        where s.id=n.shelf_id and s.visibility='public') then '{"public":true}'::jsonb else '{}'::jsonb end
      order by n.created_at desc,n.id desc),'[]'))
    from tomo_private.visible_notifications(me) n
    left join tomo_private.profiles p on p.id=n.sender
    left join tomo_private.comments c on c.id=n.comment_id);
end $$;

create or replace function tomo_social.social_feed(section text,page integer)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare me uuid; results jsonb[];
begin
  select uid into me from tomo_private.actor();
  if $1 is null or $1 not in ('friends','recommended','following','favorites') or $2 is null or $2 not between 0 and 99 then
    return '{"items":[],"more":false}'::jsonb;
  end if;

  results := array(
    with mine as (
      select i.shelf_id,i.action,s.owner_id from tomo_private.shelf_interactions i
        join tomo_social.shared_shelves s on s.id=i.shelf_id
        where i.account=me and s.visibility='public'
    ), authors as (
      select p.id from tomo_private.profiles p
      where p.id<>me and ($1<>'friends' or exists(
        select from tomo_private.friendships f where f.accepted
          and least(f.sender,f.recipient)=least(p.id,me)
          and greatest(f.sender,f.recipient)=greatest(p.id,me)
      )) and tomo_private.verified(p.id) and not tomo_private.discussion_blocked(me,p.id)
    ), visible as (
      select s.id,s.owner_id,coalesce(s.activity_at,s.public_since) as occurred,
        ($1='recommended' and s.featured) as priority,
        ($1='recommended' and exists(select from mine m where m.owner_id=a.id)) as affinity
      from tomo_social.shared_shelves s join authors a on a.id=s.owner_id
      where (s.visibility='public' or ($1='friends' and s.visibility='friends'))
        and ($1 not in ('following','favorites') or exists(
          select from mine m where m.shelf_id=s.id and m.action=case $1 when 'following' then 'follow' else 'favorite' end
        ))
    ), ranked as (
      -- Em cada grupo de recomendações, alternar autores antes de repetir um.
      -- No feed de amigos, usar apenas a ordem cronológica.
      select v.*,case when $1='recommended' then row_number() over (
        partition by v.owner_id,v.priority order by v.occurred desc nulls last,v.id
      ) end as round_number from visible v
    ), selected as (
      select * from ranked
      order by priority desc,round_number,affinity desc,occurred desc nulls last,id
      limit 13 offset $2*12
    )
    select jsonb_build_object(
      'id',s.id,'title',s.title,'count',jsonb_array_length(s.items),'featured',s.featured,
      'visibility',s.visibility,'activity',case when s.activity_updated then 'updated' else 'published' end,
      'occurredAt',r.occurred,
      'owner',jsonb_build_object('name',p.name,'handle',p.handle,
        'avatar',case when octet_length(p.avatar)<=16 then p.avatar else '' end))
    from selected r join tomo_social.shared_shelves s on s.id=r.id
      join tomo_private.profiles p on p.id=r.owner_id
    order by r.priority desc,r.round_number,r.affinity desc,r.occurred desc nulls last,r.id
  );
  return jsonb_build_object('items',results[1:12],'more',$2<99 and cardinality(results)>12);
end $$;

revoke all on function tomo_private.maintain_interactions(),tomo_social.social_interactions(uuid[]),
  tomo_social.social_set_interaction(uuid,text,boolean) from public,anon,authenticated;
grant execute on function tomo_social.social_interactions(uuid[]),tomo_social.social_set_interaction(uuid,text,boolean)
  to authenticated;
notify pgrst,'reload schema';
commit;
