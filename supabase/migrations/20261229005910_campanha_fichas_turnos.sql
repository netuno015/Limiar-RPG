-- As permissões pertencem ao vínculo e desaparecem ao desfazê-lo.
alter table public.campaign_agents
  add column gm_edit boolean not null default false,
  add column public_notes boolean not null default false,
  add column meter_mode text check (meter_mode in ('classic','pd'));
alter policy own_or_linked_gm on public.characters using (owner_id=(select auth.uid()));

-- O painel recebe apenas os campos calculáveis da consulta anterior.
alter function public.campaign_agent_status(uuid) set schema limiar_private;
revoke execute on function limiar_private.campaign_agent_status(uuid) from public,anon,authenticated;
create function limiar_private.agent_panel(p_id uuid)
returns table(id uuid,user_id uuid,name text,stats jsonb)
language sql stable security definer set search_path='' as $$
  select * from limiar_private.campaign_agent_status(p_id)
  where exists(select from public.campaigns where campaigns.id=p_id and gm_id=auth.uid())
$$;
create function public.campaign_agent_status(p_id uuid)
returns table(id uuid,user_id uuid,name text,stats jsonb)
language sql stable security invoker set search_path='' as $$
  select * from limiar_private.agent_panel(p_id)
$$;

create table limiar_private.play_state(
  campaign uuid primary key references public.campaigns on delete cascade,
  mode text not null default 'classic' check(mode in ('classic','pd')),
  lineup jsonb not null default '[]', round_no int not null default 0,
  position int not null default 0, revision uuid not null default gen_random_uuid()
);
alter table limiar_private.play_state enable row level security;
revoke all on limiar_private.play_state from public,anon,authenticated;
create policy deny_direct on limiar_private.play_state to authenticated,anon using(false) with check(false);

-- Jamais publicar fichas ou permissões no Realtime.
create table public.play_events(
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null,
  user_id uuid not null, revision uuid not null default gen_random_uuid(),
  unique(campaign_id,user_id),
  foreign key(campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade
);
create index play_owner on public.play_events(user_id);
alter table public.play_events enable row level security;
revoke all on public.play_events from public,anon,authenticated;
grant select on public.play_events to authenticated;
create policy read_own_play on public.play_events for select to authenticated using(user_id=(select auth.uid()));
alter publication supabase_realtime add table public.play_events;
create function limiar_private.play_signal() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='characters' then
    insert into public.play_events(campaign_id,user_id)
      select distinct a.campaign_id,m.user_id from public.campaign_agents a
        join public.campaign_members m on a.campaign_id=m.campaign_id and (m.role='gm' or a.user_id=m.user_id)
        where a.character_id=new.id and not a.pending order by 1,2
      on conflict(campaign_id,user_id) do update set revision=gen_random_uuid();
  else
    insert into public.play_events(campaign_id,user_id)
      select m.campaign_id,m.user_id from public.campaign_members m
      where m.campaign_id=case when tg_op='DELETE' then old.campaign_id else new.campaign_id end
        and (m.role='gm' or m.user_id=case when tg_op='DELETE' then old.user_id else new.user_id end)
      on conflict(campaign_id,user_id) do update set revision=gen_random_uuid();
  end if;
  return null;
end $$;
revoke all on function limiar_private.play_signal() from public,anon,authenticated;
create trigger play_sheet after update of name,data on public.characters for each row execute function limiar_private.play_signal();
create trigger play_link after insert or update or delete on public.campaign_agents for each row execute function limiar_private.play_signal();

-- Lista explícita de campos da ficha. Notas pessoais e metadados de importação
-- nunca são substituídos por dados enviados pelo mestre.
create function limiar_private.campaign_play(p_id uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid(); gm boolean; target uuid:=(p_data->>'id')::uuid; link public.campaign_agents;
  sheet public.characters; s limiar_private.play_state; fields text[]; payload jsonb; ids uuid[]; mode_key text;
begin
  if me is null or p_action is null or jsonb_typeof(p_data) is distinct from 'object'
    or octet_length(p_data::text)>1700000 then raise exception 'BAD_SETTINGS'; end if;
  if p_action not in ('read','sheet') then
    perform from public.campaigns where id=p_id for update;
  end if;
  select c.gm_id=me into gm from public.campaigns c join public.campaign_members m on m.campaign_id=c.id
    where c.id=p_id and m.user_id=me;
  if gm is null then raise exception 'MEMBER_REQUIRED'; end if;
  if p_action not in ('read','access') and not gm then raise exception 'GM_REQUIRED'; end if;
  if (target is not null and p_action='mode') or p_action in ('access','sheet','save') then
    select * into link from public.campaign_agents where campaign_id=p_id and character_id=target and not pending;
    if not found or (p_action='access' and link.user_id<>me) then raise exception 'LINK_GONE'; end if;
  end if;
  if p_action='access' then
    if link.user_id<>me or jsonb_typeof(p_data->'value') is distinct from 'boolean'
      or coalesce(p_data->>'field','') not in ('edit','notes') then raise exception 'LINK_GONE'; end if;
    update public.campaign_agents set
      gm_edit=case when p_data->>'field'='edit' then (p_data->>'value')::boolean else gm_edit end,
      public_notes=case when p_data->>'field'='notes' then (p_data->>'value')::boolean else public_notes end
      where campaign_id=p_id and character_id=target;
  elsif p_action in ('sheet','save') then
    select * into sheet from public.characters where id=target and owner_id=link.user_id;
    if not found then raise exception 'LINK_GONE'; end if;
    fields:=array['identity','progress','classChoices','attributes','attributeAdjustments','defense','skills','trainingPlan',
      'text','description','appearance','personality','abilities','rituals','inventory','attacks','combatAttacks','combat',
      'dtBonus','resources','resourceRules','bonuses','loadAdjustment','loadPenalty','accent','skillFavorites','tracking',
      'progression','levelTracking','pointsLabel','publicNotes','protections','origin','equipment',
      'affinity','hpMax','damageProfile','graphScale'];
    if link.public_notes then fields:=array_append(fields,'notes'); end if;
    if p_action='save' then
      if not link.gm_edit or jsonb_typeof(p_data->'data') is distinct from 'object' then raise exception 'EDIT_DENIED'; end if;
      select jsonb_object_agg(key,value) into payload from jsonb_each(p_data->'data') where key=any(fields) and key<>'pointsLabel';
      if payload is null or nullif(btrim(p_data->>'name'),'') is null then raise exception 'BAD_SETTINGS'; end if;
      update public.characters set data=data||payload,name=btrim(p_data->>'name')
        where id=target and owner_id=link.user_id and updated_at=(p_data->>'version')::timestamptz returning * into sheet;
      if not found then raise exception 'CONFLICT'; end if;
    end if;
    select jsonb_object_agg(key,value) into payload from jsonb_each(sheet.data) where key=any(fields);
    return jsonb_build_object('id',sheet.id,'owner_id',sheet.owner_id,'name',sheet.name,'data',coalesce(payload,'{}'),
      'updated_at',sheet.updated_at,'created_at',sheet.created_at,'editable',link.gm_edit,'sharedNotes',link.public_notes);
  elsif p_action not in ('read','mode','start','next','restart','finish') then raise exception 'BAD_SETTINGS';
  end if;
  if p_action not in ('read','access') then
    insert into limiar_private.play_state(campaign) values(p_id) on conflict do nothing;
  end if;
  select * into s from limiar_private.play_state where campaign=p_id;
  if p_action='mode' then
    mode_key:=p_data->>'mode';
    if mode_key is null or mode_key not in ('pd','classic','inherit') or (target is null and mode_key='inherit')
      then raise exception 'BAD_SETTINGS'; end if;
    if target is null then
      update limiar_private.play_state set mode=mode_key where campaign=p_id;
      update public.campaign_agents set meter_mode=null where campaign_id=p_id and meter_mode is not null;
    else
      update public.campaign_agents set meter_mode=nullif(mode_key,'inherit') where campaign_id=p_id and character_id=target;
    end if;
  elsif p_action in ('start','next','restart','finish') then
    if (p_data->>'revision')::uuid is distinct from s.revision and not (p_action='start' and s.round_no=0 and p_data->>'revision' is null)
      then raise exception 'PLAY_CONFLICT'; end if;
    if p_action='start' then
      if s.round_no<>0 or jsonb_typeof(p_data->'order') is distinct from 'array'
        or jsonb_array_length(p_data->'order') not between 1 and 200 then raise exception 'BAD_SETTINGS'; end if;
      select jsonb_agg(jsonb_build_object('id',a.character_id,'initiative',v.score) order by v.score desc,v.pos)
        into s.lineup from (select (item->>'id')::uuid cid,(item->>'initiative')::int score,pos
          from jsonb_array_elements(p_data->'order') with ordinality as input(item,pos)) v
        join public.campaign_agents a on a.campaign_id=p_id and a.character_id=v.cid and not a.pending
        where v.score between -200 and 999;
      if s.lineup is null or (select count(distinct i->>'id') from jsonb_array_elements(s.lineup) i)<>jsonb_array_length(p_data->'order')
        then raise exception 'LINK_GONE'; end if;
      s.position:=0; s.round_no:=1;
    elsif s.round_no=0 then raise exception 'PLAY_CONFLICT';
    elsif p_action='finish' then s.position:=0; s.round_no:=0; s.lineup:='[]';
    elsif p_action='restart' then
      if p_data->'confirmed' is distinct from 'true'::jsonb then raise exception 'BAD_SETTINGS'; end if;
      s.position:=0; s.round_no:=1;
    else
      s.position:=(s.position+1)%jsonb_array_length(s.lineup);
      if s.position=0 then s.round_no:=s.round_no+1; end if;
    end if;
    if s.round_no>0 then
      select array_agg(a.character_id) into ids from jsonb_array_elements(s.lineup) i
        join public.campaign_agents a on a.campaign_id=p_id and a.character_id=(i->>'id')::uuid and not a.pending;
      if coalesce(cardinality(ids),0)<>jsonb_array_length(s.lineup) then raise exception 'LINK_GONE'; end if;
      -- Uma única transação. Sem avanço de condições, cura, reposição de saldo ou alteração de iniciativa.
      update public.characters ch set data=jsonb_set(data,'{combat}',
        (coalesce(nullif(data->'combat','null'),'{}')||jsonb_build_object('turn',s.round_no,'spent',0))
          #-'{scene,resisted}' #-'{scene,extra}' #-'{scene,surged}')
        where ch.id=any(ids) and (p_action<>'next' or ch.id=(s.lineup->s.position->>'id')::uuid);
    end if;
    update limiar_private.play_state set position=s.position,round_no=s.round_no,lineup=s.lineup,revision=gen_random_uuid() where campaign=p_id;
  end if;
  if p_action not in ('read','access') then
    insert into public.play_events(campaign_id,user_id) values(p_id,me)
      on conflict(campaign_id,user_id) do update set revision=gen_random_uuid();
  end if;
  select * into s from limiar_private.play_state where campaign=p_id;
  return jsonb_build_object('mode',case when gm then coalesce(s.mode,'classic') end,
    'turns',case when gm then jsonb_build_object('order',coalesce(s.lineup,'[]'),'round',coalesce(s.round_no,0),
      'position',coalesce(s.position,0),'revision',s.revision) end,
    'links',coalesce((select jsonb_object_agg(character_id,jsonb_build_object('mode',case when gm then meter_mode end,
      'edit',gm_edit,'notes',public_notes)) from public.campaign_agents
      where campaign_id=p_id and not pending and (gm or user_id=me)),'{}'));
end $$;
create function public.campaign_play(p_id uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.campaign_play(p_id,p_action,p_data)
$$;
revoke all on function limiar_private.agent_panel(uuid),public.campaign_agent_status(uuid),
  limiar_private.campaign_play(uuid,text,jsonb),public.campaign_play(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.agent_panel(uuid),public.campaign_agent_status(uuid),
  limiar_private.campaign_play(uuid,text,jsonb),public.campaign_play(uuid,text,jsonb) to authenticated;
