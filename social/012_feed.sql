begin;

-- A única atividade retida é a mais recente da audiência atual.
-- A data pública conhecida na 011 serve para estantes anteriores à migração.
alter table tomo_social.shared_shelves
  add column if not exists activity_at timestamptz,
  add column if not exists activity_updated boolean not null default false;

create or replace function tomo_private.record_activity() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.visibility not in ('public','friends') then
    new.activity_at := null;
    new.activity_updated := false;
  elsif tg_op='INSERT' or old.visibility is distinct from new.visibility then
    new.activity_at := clock_timestamp();
    new.activity_updated := false;
  elsif new.title is distinct from old.title or new.items is distinct from old.items then
    new.activity_at := clock_timestamp();
    new.activity_updated := true;
  end if;
  return new;
end $$;

create or replace trigger record_activity before insert or update of title,items,visibility
  on tomo_social.shared_shelves for each row execute function tomo_private.record_activity();

create or replace function tomo_social.social_feed(section text,page integer)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare me uuid; results jsonb[];
begin
  select uid into me from tomo_private.actor();
  if $1 is null or $1 not in ('friends','recommended') or $2 is null or $2 not between 0 and 99 then
    return '{"items":[],"more":false}'::jsonb;
  end if;

  results := array(
    with authors as (
      select p.id from tomo_private.profiles p
      where p.id<>me and ($1='recommended' or exists(
        select from tomo_private.friendships f where f.accepted
          and least(f.sender,f.recipient)=least(p.id,me)
          and greatest(f.sender,f.recipient)=greatest(p.id,me)
      )) and tomo_private.verified(p.id) and not tomo_private.discussion_blocked(me,p.id)
    ), visible as (
      select s.id,s.owner_id,coalesce(s.activity_at,s.public_since) as occurred,
        ($1='recommended' and s.featured) as priority
      from tomo_social.shared_shelves s join authors a on a.id=s.owner_id
      where s.visibility='public' or ($1='friends' and s.visibility='friends')
    ), ranked as (
      -- Em cada grupo de recomendações, alternar autores antes de repetir um.
      -- No feed de amigos, usar apenas a ordem cronológica.
      select v.*,case when $1='recommended' then row_number() over (
        partition by v.owner_id,v.priority order by v.occurred desc nulls last,v.id
      ) end as round_number from visible v
    ), selected as (
      select * from ranked
      order by priority desc,round_number,occurred desc nulls last,id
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
    order by r.priority desc,r.round_number,r.occurred desc nulls last,r.id
  );
  return jsonb_build_object('items',results[1:12],'more',$2<99 and cardinality(results)>12);
end $$;

revoke all on function tomo_private.record_activity(),tomo_social.social_feed(text,integer)
  from public,anon,authenticated;
grant execute on function tomo_social.social_feed(text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
