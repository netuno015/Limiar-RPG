-- A projeção continua partindo da leitura autorizada. As configurações
-- gráficas não alteram o conteúdo dos anexos nem a superfície da campanha.
set local lock_timeout='3s';
alter table limiar_private.clues
  drop constraint clues_x_check, drop constraint clues_y_check,
  add constraint clues_x_check check(x between -1000000 and 1000000),
  add constraint clues_y_check check(y between -1000000 and 1000000),
  add column dossier text check(length(dossier)<=60),
  add column case_day date,
  add column stamp text check(stamp in ('suspect','verified','urgent','classified')),
  add column aged boolean,
  add column card_scale integer check(card_scale between 45 and 250),
  add column card_angle integer check(card_angle between -180 and 180);
alter table limiar_private.threads add column caption text check(length(caption)<=72),
  add column arrow uuid check(arrow in (a,b));
alter table limiar_private.murals add column ambient integer check(ambient between 0 and 65);

create table limiar_private.apparitions(
  id uuid primary key default gen_random_uuid(),
  board uuid not null references limiar_private.murals on delete cascade,
  kind text not null check(kind in ('photo','document','symbol','static','message','audio','night')),
  target uuid, body text check(length(body)<=400),
  strength int not null check(strength between 1 and 100),
  duration int not null check(duration between 3 and 300),
  ends timestamptz not null,
  recipients uuid[] not null check(cardinality(recipients)<=100),
  foreign key(board,target) references limiar_private.clues(mural_id,id) on delete cascade
);
create index apparitions_board on limiar_private.apparitions(board,target);
-- Uma posição por membro e campanha. Não há trilha dos movimentos.
create table limiar_private.live_pointers(
  campaign uuid not null, board uuid not null, actor uuid not null,
  token uuid not null default gen_random_uuid(), x integer not null,y integer not null,seen timestamptz not null,
  primary key(campaign,actor),
  foreign key(campaign,actor) references public.campaign_members(campaign_id,user_id) on delete cascade,
  foreign key(campaign,board) references limiar_private.murals(campaign_id,id) on delete cascade
);
create index live_pointers_board on limiar_private.live_pointers(campaign,board);
alter table limiar_private.live_pointers enable row level security;
alter table limiar_private.apparitions enable row level security;
revoke all on limiar_private.live_pointers,limiar_private.apparitions from public,anon,authenticated;
create policy deny_direct on limiar_private.live_pointers to anon,authenticated using(false) with check(false);
create policy deny_direct on limiar_private.apparitions to anon,authenticated using(false) with check(false);

create function limiar_private.pulse(p_campaign uuid,p_board uuid,p_x int,p_y int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=limiar_private.mural_observer(p_campaign,null); moment timestamptz:=clock_timestamp();
begin
  if not exists(select from limiar_private.murals where id=p_board and campaign_id=p_campaign and published)
    then raise exception 'mural_denied'; end if;
  if p_x is null and p_y is null then
    delete from limiar_private.live_pointers where campaign=p_campaign and actor=who and board=p_board;
    return '[]';
  end if;
  -- Remova presenças abandonadas na próxima consulta, mesmo após queda de rede.
  delete from limiar_private.live_pointers where campaign=p_campaign and board=p_board
    and seen<moment-interval '10 seconds';
  if p_x is not null or p_y is distinct from 0 then
  if p_x is null or p_y is null or p_x not between -1001000 and 1001000 or p_y not between -1001000 and 1001000
    then raise exception 'mural_invalid'; end if;
  insert into limiar_private.live_pointers as p(campaign,board,actor,x,y,seen)
    values(p_campaign,p_board,who,p_x,p_y,moment)
    on conflict(campaign,actor) do update set board=p_board,x=p_x,y=p_y,seen=moment
    where p.seen<moment-interval '180 milliseconds'
      and (p.board<>p_board or p.x<>p_x or p.y<>p_y or p.seen<moment-interval '2 seconds');
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',p.token,'name',u.display_name,'x',p.x,'y',p.y))
    from limiar_private.live_pointers p join public.users u on u.id=p.actor
    where p.campaign=p_campaign and p.board=p_board and p.actor<>who and p.seen>moment-interval '5 seconds'),'[]');
end $$;

create function limiar_private.case_read(p_campaign uuid,p_board uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  data jsonb:=limiar_private.surface_read(p_campaign,p_board,p_viewer);
  who uuid:=limiar_private.mural_observer(p_campaign,p_viewer);
  gm boolean:=(data->>'master')::boolean;
  cards jsonb; wires jsonb; events jsonb; visible uuid[]; available uuid[];
begin
  if p_board is null then return data; end if;
  -- A senha e a censura também protegem os metadados, legendas e efeitos.
  with items as (
    select v,n,c.*,gm or (not coalesce((v->>'sealed')::boolean,false) and
      not coalesce((v->>'redacted')::boolean,false)) as ok
    from jsonb_array_elements(data->'clues') with ordinality t(v,n)
    join limiar_private.clues c on c.id=(v->>'id')::uuid and c.mural_id=p_board)
  select jsonb_agg(v||case when ok then jsonb_build_object('dossier',dossier,'day',case_day,'stamp',stamp,
    'aged',coalesce(aged,false),'scale',coalesce(card_scale,100),'angle',card_angle)
    else jsonb_build_object('tag',null) end order by n),
    array_agg(id) filter(where ok),array_agg(id) filter(where ok and visibility<>'archived')
    into cards,visible,available from items;
  select jsonb_agg(v||case when w.a=any(visible) and w.b=any(visible)
    then jsonb_build_object('caption',w.caption,'arrow',w.arrow) else '{}' end order by n)
    into wires from jsonb_array_elements(data->'threads') with ordinality t(v,n)
      join limiar_private.threads w on w.mural_id=p_board and w.a=(v->>'a')::uuid and w.b=(v->>'b')::uuid;
  select jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'target',e.target,'body',e.body,
    'strength',e.strength,'duration',e.duration,'remaining',floor(extract(epoch from e.ends-now())*1000),
    'recipients',case when gm then e.recipients end) order by e.ends)
    into events from limiar_private.apparitions e where e.board=p_board and e.ends>now() and
      (gm or ((cardinality(e.recipients)=0 or who=any(e.recipients))
        and (e.target is null or e.target=any(available))));
  return data||jsonb_build_object('clues',coalesce(cards,'[]'),'threads',coalesce(wires,'[]'),
    'ambient',coalesce((select ambient from limiar_private.murals where id=p_board),0),
    'events',coalesce(events,'[]'));
end $$;

create function limiar_private.case_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid; c_event limiar_private.apparitions; b limiar_private.murals; c limiar_private.clues; answer jsonb; dest uuid;
  a_id uuid; b_id uuid; target_id uuid; recipients uuid[]; duration int; kind text; body text; pt jsonb;
begin
  if p_action not in ('record','ambient','manifest','dismiss','ink') then
    answer:=limiar_private.light_write(p_campaign,p_board,p_version,p_action,p_data);
    if p_action='connect' and (p_data ? 'caption' or p_data ? 'arrow') then
      a_id:=(p_data->>'a')::uuid; b_id:=(p_data->>'b')::uuid;
      update limiar_private.threads w set caption=nullif(btrim(p_data->>'caption'),''),arrow=(p_data->>'arrow')::uuid
        where w.mural_id=p_board and w.a=least(a_id,b_id) and w.b=greatest(a_id,b_id);
    elsif p_action='duplicate' then
      dest:=(answer->>'copied')::uuid;
      update limiar_private.clues q set dossier=s.dossier,case_day=s.case_day,stamp=s.stamp,aged=s.aged,
        card_scale=s.card_scale,card_angle=s.card_angle from limiar_private.clues s
        where q.id=dest and s.mural_id=p_board and s.id=(p_data->>'id')::uuid;
    elsif p_action='edit' and not coalesce((p_data->>'published')::boolean,true) then
      delete from limiar_private.apparitions where board=p_board;
      delete from limiar_private.live_pointers where board=p_board;
    end if;
    return answer;
  end if;
  actor:=limiar_private.mural_observer(p_campaign,null);
  perform from public.campaigns where id=p_campaign and gm_id=actor for update;
  if not found then raise exception 'mural_denied'; end if;
  select * into b from limiar_private.murals where id=p_board and campaign_id=p_campaign for update;
  if not found then raise exception 'mural_denied'; end if;
  if b.version is distinct from p_version then raise exception 'mural_conflict'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>32000
    then raise exception 'mural_invalid'; end if;
  if p_action='record' then
    select * into c from limiar_private.clues where mural_id=p_board and id=(p_data->>'id')::uuid and visibility<>'archived';
    if not found then raise exception 'mural_denied'; end if;
    if c.fixed and (coalesce((p_data->>'scale')::int,100)<>coalesce(c.card_scale,100)
      or (p_data->>'angle')::int is distinct from c.card_angle) then raise exception 'position_locked';end if;
    if p_data->>'day' is not null and p_data->>'day' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      then raise exception 'mural_invalid'; end if;
    if coalesce((p_data->>'aged')::boolean,false) and c.kind<>'document' then raise exception 'mural_invalid';end if;
    update limiar_private.clues set dossier=nullif(btrim(p_data->>'dossier'),''),case_day=(p_data->>'day')::date,
      stamp=nullif(p_data->>'stamp',''),aged=coalesce((p_data->>'aged')::boolean,false),
      card_scale=coalesce((p_data->>'scale')::int,100),card_angle=(p_data->>'angle')::int where id=c.id;
  elsif p_action='ambient' then
    if p_data->>'level' is null then raise exception 'mural_invalid'; end if;
    update limiar_private.murals set ambient=(p_data->>'level')::integer where id=p_board;
  elsif p_action='ink' then
    if (select count(*) from limiar_private.ink where board=p_board)>=200 then raise exception 'mural_limit';end if;
    if jsonb_typeof(p_data->'points') is distinct from 'array' or jsonb_array_length(p_data->'points') not between 2 and 512
      then raise exception 'mural_invalid';end if;
    for pt in select value from jsonb_array_elements(p_data->'points') loop
      if jsonb_typeof(pt) is distinct from 'array' or jsonb_array_length(pt)<>2 or
        jsonb_typeof(pt->0) is distinct from 'number' or jsonb_typeof(pt->1) is distinct from 'number' or
        (pt->>0)::int not between -1001000 and 1001000 or (pt->>1)::int not between -1001000 and 1001000
        then raise exception 'mural_invalid';end if;
    end loop;
    insert into limiar_private.ink(board,id,color,weight,points) values(p_board,(p_data->>'id')::uuid,
      p_data->>'color',(p_data->>'weight')::int,p_data->'points');
  elsif p_action='manifest' then
    if not b.published then raise exception 'mural_unpublished';end if;
    delete from limiar_private.apparitions where board=p_board and ends<=now();
    if (select count(*) from limiar_private.apparitions where board=p_board)>=6 then raise exception 'mural_limit';end if;
    kind:=p_data->>'kind'; duration:=(p_data->>'duration')::int;
    if jsonb_typeof(p_data->'recipients') is distinct from 'array' or jsonb_array_length(p_data->'recipients')>100
      then raise exception 'mural_audience'; end if;
    recipients:=array(select distinct value::uuid from jsonb_array_elements_text(p_data->'recipients'));
    if exists(select from unnest(recipients) u where not exists(select from public.campaign_members m
      where m.campaign_id=p_campaign and m.user_id=u and m.role='player')) then raise exception 'mural_audience';end if;
    if kind in ('document','photo','audio') then
      target_id:=(p_data->>'target')::uuid;
      select * into c from limiar_private.clues where mural_id=p_board and id=target_id and visibility in ('revealed','individual');
      if not found or c.kind<>kind or (kind in ('photo','audio') and not exists(
        select from limiar_private.clue_files where clue_id=c.id)) then raise exception 'mural_invalid'; end if;
    elsif kind='message' then
      body:=nullif(btrim(p_data->>'body'),'');
      if body is null then raise exception 'mural_invalid';end if;
    end if;
    insert into limiar_private.apparitions(board,kind,target,body,strength,duration,ends,recipients)
      values(p_board,kind,target_id,body,(p_data->>'strength')::int,duration,now()+make_interval(secs=>duration),recipients);
  elsif p_action='dismiss' then
    delete from limiar_private.apparitions where board=p_board and id=(p_data->>'id')::uuid returning * into c_event;
    if not found then raise exception 'mural_conflict';end if;
    recipients:=c_event.recipients;
    select * into c from limiar_private.clues where id=c_event.target and mural_id=p_board;
  end if;
  update limiar_private.murals set version=version+1,updated_at=now() where id=p_board returning * into b;
  insert into limiar_private.mural_history(mural_id,actor,action,detail)
    values(p_board,actor,p_action,coalesce(c.title,b.name));
  insert into public.mural_events(user_id,campaign_id)
    select m.user_id,p_campaign from public.campaign_members m where m.campaign_id=p_campaign and (m.role='gm'
      or (b.published and (recipients is null or cardinality(recipients)=0 or m.user_id=any(recipients))
        and (c.id is null or limiar_private.clue_visible(c.id,c.visibility,m.user_id,false))))
    on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();
  return jsonb_build_object('id',p_board,'version',b.version);
exception when invalid_text_representation or check_violation or not_null_violation or numeric_value_out_of_range
  or invalid_parameter_value or datetime_field_overflow or invalid_datetime_format or unique_violation then raise exception 'mural_invalid';
end $$;

revoke all on function limiar_private.case_read(uuid,uuid,uuid),limiar_private.case_write(uuid,uuid,int,text,jsonb),
 limiar_private.pulse(uuid,uuid,int,int) from public,anon,authenticated;
grant execute on function limiar_private.case_read(uuid,uuid,uuid),limiar_private.case_write(uuid,uuid,int,text,jsonb),
 limiar_private.pulse(uuid,uuid,int,int) to authenticated;
create or replace function public.mural_read(p_campaign uuid,p_board uuid default null,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select limiar_private.case_read(p_campaign,p_board,p_viewer)
$$;
create or replace function public.mural_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.case_write(p_campaign,p_board,p_version,p_action,p_data)
$$;
create function public.mural_pulse(p_campaign uuid,p_board uuid,p_x int,p_y int)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.pulse(p_campaign,p_board,p_x,p_y)
$$;
revoke all on function public.mural_pulse(uuid,uuid,int,int) from public,anon,authenticated;
grant execute on function public.mural_pulse(uuid,uuid,int,int) to authenticated;
