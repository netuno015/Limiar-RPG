-- A hora da história e o instante de referência são gravados juntos. Não há
-- cron, atualização por segundo ou dependência de um aparelho conectado.
create table limiar_private.campaign_clocks (
  campaign uuid primary key references public.campaigns(id) on delete cascade,
  story_at timestamptz not null,
  anchored_at timestamptz not null,
  paused boolean not null,
  enabled boolean not null,
  revision bigint not null check (revision>0),
  check (enabled or not paused),
  check (story_at >= '0001-01-01T00:00:00Z' and story_at < '10000-01-01T00:00:00Z')
);
alter table limiar_private.campaign_clocks enable row level security;
revoke all on limiar_private.campaign_clocks from public,anon,authenticated;

create function limiar_private.story_time(c limiar_private.campaign_clocks, instant timestamptz)
returns timestamptz language sql immutable set search_path='' set timezone='UTC' as $$
  select case when not coalesce(c.enabled,false) then instant
              when c.paused then c.story_at
              else c.story_at+greatest(instant-c.anchored_at,interval '0') end
$$;

-- O motor de automações continua avaliando as mesmas regras. Só a cópia
-- em memória do aparelho recebe a hora comum para os gatilhos de horário.
alter function limiar_private.os_fire(limiar_private.devices,text,text) rename to os_fire_device;
create function limiar_private.os_fire(d limiar_private.devices,event_name text,source_key text default '')
returns void language plpgsql set search_path='' as $$
declare c limiar_private.campaign_clocks;
begin
  if event_name in ('tick','clock') then
    select * into c from limiar_private.campaign_clocks where campaign=d.campaign and enabled;
    if found then
      d.offset_min:=0;
      d.app_policy:=d.app_policy||jsonb_build_object('base',now(),'virtual',limiar_private.story_time(c,now()),'speed',0);
    end if;
  end if;
  perform limiar_private.os_fire_device(d,event_name,source_key);
end $$;
revoke all on function limiar_private.story_time(limiar_private.campaign_clocks,timestamptz),
 limiar_private.os_fire(limiar_private.devices,text,text),
 limiar_private.os_fire_device(limiar_private.devices,text,text) from public,anon,authenticated;

create function limiar_private.phone_clock_request(cid uuid,device_id uuid,op text,params jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  caller uuid:=auth.uid();
  c limiar_private.campaign_clocks;
  instant timestamptz;
  story timestamptz;
  command text:=params->>'command';
  result jsonb:='{}';
begin
  if op in ('admin','read') then
    -- Valida campanha, dono do aparelho ou mestre e PIN no fluxo original.
    -- Não transportar configurações individuais para a tela bloqueada.
    result:=limiar_private.app_request(cid,device_id,op,params);
    select * into c from limiar_private.campaign_clocks where campaign=cid;
    if op='read' and not coalesce(c.enabled,false) then return result;end if;
    instant:=clock_timestamp();
    story:=limiar_private.story_time(c,instant);
  elsif op='clock' then
    if caller is null or device_id is not null or jsonb_typeof(params) is distinct from 'object'
       or octet_length(params::text)>512 then raise exception 'phone_denied';end if;
    -- O bloqueio da campanha também serializa a primeira criação do relógio.
    perform 1 from public.campaigns g join public.campaign_members m on m.campaign_id=g.id
      where g.id=cid and g.gm_id=caller and m.user_id=caller and m.role='gm'
      for update of g for share of m;
    if not found then raise exception 'phone_denied';end if;
    select * into c from limiar_private.campaign_clocks where campaign=cid;
    if params->'revision' is distinct from to_jsonb(coalesce(c.revision,0)) then
      raise exception 'clock_conflict';
    end if;
    instant:=clock_timestamp();
    story:=limiar_private.story_time(c,instant);
    c.paused:=coalesce(c.paused,false);
    if command='set' then
      if coalesce(params->>'time','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'clock_invalid';end if;
      story:=((story at time zone 'UTC')::date+(params->>'time')::time) at time zone 'UTC';
    elsif command='shift' then
      if jsonb_typeof(params->'minutes') is distinct from 'number' or (params->>'minutes')!~'^-?[1-9][0-9]{0,4}$'
         then raise exception 'clock_invalid';end if;
      if abs((params->>'minutes')::int)>10080 then raise exception 'clock_invalid';end if;
      story:=story+make_interval(mins=>(params->>'minutes')::int);
    elsif command='pause' and not c.paused then c.paused:=true;
    elsif command='resume' and c.paused then c.paused:=false;
    elsif command='individual' and c.enabled then c.paused:=false;
    else raise exception 'clock_invalid';end if;
    if story<'0001-01-01T00:00:00Z' or story>='10000-01-01T00:00:00Z' then raise exception 'clock_invalid';end if;

    insert into limiar_private.campaign_clocks as existing(campaign,story_at,anchored_at,paused,enabled,revision)
      values(cid,story,instant,c.paused,command<>'individual',1)
      on conflict(campaign) do update set story_at=excluded.story_at,anchored_at=excluded.anchored_at,
        paused=excluded.paused,enabled=excluded.enabled,revision=existing.revision+1
      returning * into c;
    -- Inclusive o mestre sem NPC. O canal autenticado só avisa da mudança.
    insert into public.mural_events(user_id,campaign_id,phone_revision)
      select user_id,cid,gen_random_uuid() from public.campaign_members where campaign_id=cid order by user_id
      on conflict(user_id,campaign_id) do update set phone_revision=gen_random_uuid();
    if not c.enabled then story:=instant;end if;
  else raise exception 'phone_denied';end if;
  return result||jsonb_build_object('campaignClock',jsonb_build_object(
    'time',story,'server',instant,'paused',coalesce(c.paused,false),
    'enabled',coalesce(c.enabled,false),'revision',coalesce(c.revision,0)));
end $$;

revoke all on function limiar_private.phone_clock_request(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.phone_clock_request(uuid,uuid,text,jsonb) to authenticated;

create or replace function public.handset(p_campaign uuid,p_device uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select case when p_action in ('clock','admin','read')
    then limiar_private.phone_clock_request(p_campaign,p_device,p_action,p_data)
    else limiar_private.app_request(p_campaign,p_device,p_action,p_data) end
$$;
