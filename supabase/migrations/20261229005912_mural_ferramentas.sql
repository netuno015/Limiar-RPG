-- O conteúdo protegido fica no banco. A visão dos participantes nunca inclui
-- o verificador do enigma, o texto UV ou os trechos retirados pelo mestre.
alter table limiar_private.clues
  add column fixed boolean, add column bundle uuid, add column tag text check(length(tag)<=40),
  add column uv text check(length(uv)<=2000), add column masks jsonb,
  add column verifier text, add column layer int check(layer between -50 and 50);
alter table limiar_private.threads add column weight int default 4 check(weight between 1 and 14),
  add column pattern text default 'solid' check(pattern in ('solid','dash','dot'));
alter table limiar_private.murals add column focus_clue uuid,add column focus_token uuid;
-- Uma concessão vinculada desaparece se a ficha sair da campanha.
alter table limiar_private.clue_audience add column agent_id uuid,
  add foreign key (campaign_id,agent_id) references public.campaign_agents(campaign_id,character_id) on delete cascade;
create index audience_agent_link on limiar_private.clue_audience(campaign_id,agent_id);
create function limiar_private.studio_roster() returns trigger
language plpgsql security definer set search_path='' as $$
declare campaign uuid:=case when tg_op='DELETE' then old.campaign_id else new.campaign_id end;
begin
  if tg_op='UPDATE' and new.pending then
    delete from limiar_private.clue_audience where campaign_id=campaign and agent_id=new.character_id;
  end if;
  update public.mural_events e set revision=gen_random_uuid() from public.campaigns g
    where g.id=campaign and e.campaign_id=g.id and e.user_id=g.gm_id;
  return null;
end $$;
revoke all on function limiar_private.studio_roster() from public,anon,authenticated;
create trigger refresh_mural_roster after insert or delete or update of pending on public.campaign_agents
  for each row execute function limiar_private.studio_roster();
create table limiar_private.puzzle_keys(
  clue_id uuid references limiar_private.clues on delete cascade,
  campaign_id uuid not null, user_id uuid not null,
  primary key(clue_id,user_id), unlocked boolean not null default false,
  tries int not null default 0, since_at timestamptz not null default clock_timestamp(),
  foreign key(campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade
);
create index puzzle_user on limiar_private.puzzle_keys(campaign_id,user_id);
create table limiar_private.ink(
  board uuid references limiar_private.murals on delete cascade, id uuid not null,
  points jsonb not null,color text not null check(color ~ '^#[a-fA-F0-9]{6}$'),
  weight int not null check(weight between 1 and 32), painted_at timestamptz not null default now(),
  primary key(board,id)
);
alter table limiar_private.ink enable row level security;
alter table limiar_private.puzzle_keys enable row level security;
revoke all on limiar_private.ink,limiar_private.puzzle_keys from public,anon,authenticated;
create policy deny_direct on limiar_private.ink to authenticated,anon using(false) with check(false);
create policy deny_direct on limiar_private.puzzle_keys to authenticated,anon using(false) with check(false);

-- Um cliente antigo não pode deslocar a censura ao editar o texto de origem.
create function limiar_private.guard_masked_text() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.body is distinct from old.body and jsonb_array_length(old.masks)>0 then
    raise exception 'mural_masked';
  end if;
  return new;
end $$;
revoke all on function limiar_private.guard_masked_text() from public,anon,authenticated;
create trigger preserve_censored_document before update of body on limiar_private.clues
  for each row execute function limiar_private.guard_masked_text();

-- Intervalos contados em caracteres Unicode. Trocar da direita para a esquerda
-- mantém os índices mesmo se o mesmo trecho ocorrer mais de uma vez.
create function limiar_private.mask_text(body text,masks jsonb) returns text
language plpgsql immutable set search_path='' as $$
declare piece jsonb; pos int; part text; boundary int:=length(body);
begin
  for piece in select value from jsonb_array_elements(masks) order by (value->>'start')::int desc loop
    pos:=(piece->>'start')::int; part:=piece->>'text';
    if pos is null or pos<0 or pos>8000 or nullif(btrim(part),'') is null or
      pos+length(part)>boundary or substr(body,pos+1,length(part))<>part then return null; end if;
    body:=overlay(body placing '████' from pos+1 for length(part));
    boundary:=pos;
  end loop;
  return body;
end $$;
create function limiar_private.studio_read(p_campaign uuid,p_board uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=limiar_private.mural_observer(p_campaign,p_viewer);
  result jsonb:=limiar_private.mural_display(p_campaign,p_board,p_viewer);
  gm boolean:=(result->>'master')::boolean;
  cards jsonb; wires jsonb; ink jsonb; spotlight jsonb;
begin
  if p_board is null then return result; end if;
  if gm then
    result:=result||jsonb_build_object('agents',coalesce((select jsonb_agg(
      jsonb_build_object('id',a.character_id,'owner',a.user_id,'name',ch.name) order by ch.name,a.character_id)
      from public.campaign_agents a join public.characters ch on ch.id=a.character_id and ch.owner_id=a.user_id
      where a.campaign_id=p_campaign and not a.pending),'[]'));
  end if;
  with visible as (
    select t.item,t.idx,c.*,not gm and c.verifier is not null and not coalesce(k.unlocked,false) sealed
    from jsonb_array_elements(result->'clues') with ordinality t(item,idx)
    join limiar_private.clues c on c.id=(t.item->>'id')::uuid and c.mural_id=p_board
    left join limiar_private.puzzle_keys k on k.clue_id=c.id and k.user_id=who and k.campaign_id=p_campaign
  )
  select jsonb_agg(
    (case when sealed then (item-'image')||jsonb_build_object('body','','mime',null,'file_id',null)
     when not gm then (case when kind='document' and jsonb_array_length(masks)>0
       then (item-'image')||jsonb_build_object('mime',null,'file_id',null,'redacted',true)
       else item end)||jsonb_build_object('body',coalesce(limiar_private.mask_text(body,masks),'████')) else item end)||
    jsonb_build_object('fixed',coalesce(fixed,false),'bundle',case when gm then bundle end,'tag',tag,'layer',layer,
       'sealed',sealed,'protected',verifier is not null,'hasUV',not sealed and nullif(uv,'') is not null,
       'uv',case when gm then uv end,'masks',case when gm then masks end,
       'agent_access',case when gm then array(select a.agent_id from limiar_private.clue_audience a
          where a.clue_id=visible.id and a.agent_id is not null) end) order by idx)
    into cards from visible;
  select jsonb_agg(v||jsonb_build_object('weight',w.weight,'pattern',w.pattern)) into wires
    from jsonb_array_elements(result->'threads') v join limiar_private.threads w
      on w.mural_id=p_board and w.a=(v->>'a')::uuid and w.b=(v->>'b')::uuid;
  select jsonb_agg(jsonb_build_object('id',i.id,'color',i.color,'weight',i.weight,'points',i.points)
    order by i.painted_at,i.id) into ink from limiar_private.ink i where i.board=p_board;
  select jsonb_build_object('id',focus_clue,'token',focus_token) into spotlight from limiar_private.murals m
    where m.id=p_board and exists(select from jsonb_array_elements(cards) c where c->>'id'=m.focus_clue::text);
  return result||jsonb_build_object('clues',coalesce(cards,'[]'),'threads',coalesce(wires,'[]'),
    'drawings',coalesce(ink,'[]'),'spotlight',spotlight);
end $$;

create function limiar_private.studio_file(p_campaign uuid,p_board uuid,p_clue uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=limiar_private.mural_observer(p_campaign,p_viewer);
begin
  if not exists(select from limiar_private.clues c join public.campaigns g on g.id=p_campaign
    where c.mural_id=p_board and c.id=p_clue and (g.gm_id=who or
      ((c.kind<>'document' or coalesce(jsonb_array_length(c.masks),0)=0) and (c.verifier is null or
      exists(select from limiar_private.puzzle_keys where clue_id=p_clue and user_id=who and unlocked))))) then
    raise exception 'mural_denied';
  end if;
  return limiar_private.mural_file(p_campaign,p_board,p_clue,p_viewer);
end $$;

create function limiar_private.studio_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=limiar_private.mural_observer(p_campaign,null); gm boolean;
  b limiar_private.murals; c limiar_private.clues; k limiar_private.puzzle_keys;
  cid uuid; copied uuid; token uuid; ids uuid[]; item jsonb; answer text; result jsonb;
  chosen jsonb; agent uuid;
begin
  if p_action is null or jsonb_typeof(p_data) is distinct from 'object' then raise exception 'mural_invalid'; end if;
  if p_action in ('clue','visibility') and p_data->>'visibility'='individual' then
    -- O gravador original valida mestre, versão, público e arquivo na mesma transação.
    chosen:=coalesce(p_data->'agent_access','[]');
    if jsonb_typeof(chosen) is distinct from 'array' or jsonb_array_length(chosen)>100 then
      raise exception 'mural_audience'; end if;
    perform from public.campaigns where id=p_campaign and gm_id=actor for update;
    if not found then raise exception 'mural_denied'; end if;
    cid:=(p_data->>'id')::uuid;
    if cid is null then
      ids:=array(select id from limiar_private.clues where mural_id=p_board);
    elsif not (p_data ? 'agent_access') and exists(select from limiar_private.clue_audience
      where mural_id=p_board and clue_id=cid and agent_id is not null) then raise exception 'mural_conflict'; end if;
    result:=limiar_private.mural_control(p_campaign,p_board,p_version,p_action,p_data);
    if cid is null then
      select id into strict cid from limiar_private.clues where mural_id=p_board and id<>all(ids);
    end if;
    for agent in select value::uuid from jsonb_array_elements_text(chosen) loop
      update limiar_private.clue_audience ca set agent_id=agent from public.campaign_agents a
        where ca.clue_id=cid and ca.mural_id=p_board and ca.campaign_id=p_campaign and ca.agent_id is null
          and a.campaign_id=ca.campaign_id and a.character_id=agent and a.user_id=ca.user_id and not a.pending;
      if not found then raise exception 'mural_audience'; end if;
    end loop;
    return result;
  end if;
  if p_action not in ('move','arrange','connect','layout','duplicate','ink','erase','seal','unlock','uv','spotlight') then
    return limiar_private.mural_control(p_campaign,p_board,p_version,p_action,p_data);
  end if;
  if octet_length(p_data::text)>65000 then raise exception 'mural_limit'; end if;
  select gm_id=actor into gm from public.campaigns where id=p_campaign for update;
  select * into b from limiar_private.murals where id=p_board and campaign_id=p_campaign for update;
  if not found or gm is null or not exists(select from public.campaign_members where campaign_id=p_campaign and user_id=actor)
    then raise exception 'mural_denied'; end if;
  if p_action not in ('unlock','uv','arrange') and not gm then raise exception 'mural_denied'; end if;
  if p_action not in ('layout','connect','ink','erase') then
    cid:=(p_data->>'id')::uuid;
    select * into c from limiar_private.clues where id=cid and mural_id=b.id;
    if not found or c.visibility='archived' or (not gm and (not b.published or
      not limiar_private.clue_visible(cid,c.visibility,actor,false))) then raise exception 'mural_denied'; end if;
    ids:=array[cid];
  end if;
  if p_action in ('unlock','uv') then
    select * into k from limiar_private.puzzle_keys where clue_id=cid and user_id=actor;
    if p_action='uv' then
      if c.verifier is not null and not gm and k.unlocked is not true then raise exception 'mural_denied'; end if;
      return jsonb_build_object('uv',c.uv);
    end if;
    if c.verifier is null or gm then raise exception 'mural_invalid'; end if;
    answer:=p_data->>'answer';
    if answer is null or octet_length(answer) not between 1 and 72 then raise exception 'mural_invalid'; end if;
    if k.unlocked then return jsonb_build_object('ok',true); end if;
    if k.tries>=6 and k.since_at>clock_timestamp()-interval '60 seconds' then raise exception 'puzzle_wait'; end if;
    insert into limiar_private.puzzle_keys as saved(clue_id,campaign_id,user_id,unlocked,tries)
      values(cid,p_campaign,actor,extensions.crypt(answer,c.verifier)=c.verifier,1)
      on conflict(clue_id,user_id) do update set unlocked=excluded.unlocked,
        tries=case when saved.since_at<now()-interval '60 seconds' then 1 else saved.tries+1 end,
        since_at=case when saved.since_at<now()-interval '60 seconds' then now() else saved.since_at end
      returning * into k;
    if k.unlocked then
      insert into public.mural_events(user_id,campaign_id) values(actor,p_campaign)
        on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();
    end if;
    return jsonb_build_object('ok',k.unlocked);
  end if;
  if gm and b.version is distinct from p_version then raise exception 'mural_conflict'; end if;
  if p_action in ('move','arrange') then
    if c.fixed or (c.bundle is not null and p_data ? 'x') then raise exception 'position_locked'; end if;
    if not gm and c.verifier is not null then raise exception 'mural_denied'; end if;
    return limiar_private.mural_control(p_campaign,p_board,p_version,p_action,p_data);
  elsif p_action='connect' then
    result:=limiar_private.mural_control(p_campaign,p_board,p_version,p_action,p_data);
    update limiar_private.threads w set weight=coalesce((p_data->>'weight')::int,4), pattern=coalesce(p_data->>'pattern','solid')
      where mural_id=b.id and a=least((p_data->>'a')::uuid,(p_data->>'b')::uuid) and w.b=greatest((p_data->>'a')::uuid,(p_data->>'b')::uuid);
    return result;
  elsif p_action='layout' then
    if jsonb_typeof(p_data->'items') is distinct from 'array' or jsonb_array_length(p_data->'items') not between 1 and 150
      then raise exception 'mural_invalid'; end if;
    ids:=array(select distinct (v->>'id')::uuid from jsonb_array_elements(p_data->'items') v);
    if cardinality(ids)<>jsonb_array_length(p_data->'items') then raise exception 'mural_invalid'; end if;
    for item in select value from jsonb_array_elements(p_data->'items') loop
      select * into c from limiar_private.clues where id=(item->>'id')::uuid and mural_id=p_board and visibility<>'archived';
      if not found then raise exception 'mural_denied'; end if;
      if item ? 'x' or item ? 'y' then
        if c.fixed or exists(select from limiar_private.clues g where g.mural_id=p_board and g.bundle=c.bundle
          and g.visibility<>'archived' and not g.id=any(ids)) then raise exception 'position_locked'; end if;
        c.x:=(item->>'x')::int;c.y:=(item->>'y')::int;
      end if;
      update limiar_private.clues set x=c.x,y=c.y,
        fixed=case when item ? 'fixed' then (item->>'fixed')::boolean else c.fixed end,
        bundle=case when item ? 'bundle' then (item->>'bundle')::uuid else c.bundle end,
        tag=case when item ? 'tag' then btrim(item->>'tag') else c.tag end,
        layer=case when item ? 'layer' then (item->>'layer')::int else c.layer end
        where id=c.id;
      update limiar_private.clue_files set image_revision=gen_random_uuid(),
        image_layer=case when item ? 'layer' then coalesce((item->>'layer')::int,0) else image_layer end where clue_id=c.id;
    end loop;
  elsif p_action='duplicate' then
    if (select count(*) from limiar_private.clues where mural_id=p_board)>=150 then raise exception 'mural_limit'; end if;
    if (select coalesce(sum(octet_length(f.bytes)),0) from limiar_private.clue_files f
      join limiar_private.clues q on q.id=f.clue_id join limiar_private.murals m on q.mural_id=m.id
      where m.campaign_id=p_campaign)+coalesce((select octet_length(bytes) from limiar_private.clue_files where clue_id=cid),0)>25165824
      then raise exception 'mural_storage_limit'; end if;
    insert into limiar_private.clues(mural_id,title,body,kind,visibility,x,y,uv,verifier,masks,tag,layer)
      values(p_board,left(c.title,110)||' · cópia',c.body,c.kind,'secret',
        c.x+case when c.x>3760 then -40 else 40 end,c.y+case when c.y>2560 then -40 else 40 end,
        c.uv,c.verifier,c.masks,c.tag,c.layer) returning id into copied;
    insert into limiar_private.clue_files(clue_id,mime,bytes,free_image,image_size,image_angle,image_layer)
      select copied,mime,bytes,free_image,image_size,image_angle,image_layer from limiar_private.clue_files where clue_id=cid;
    ids:=array[copied];
  elsif p_action in ('ink','erase') then
    if p_action='erase' then
      delete from limiar_private.ink where board=p_board and id=(p_data->>'id')::uuid;
      if not found then raise exception 'mural_conflict'; end if;
    else
      if (select count(*) from limiar_private.ink where board=p_board)>=200 then raise exception 'mural_limit'; end if;
      if jsonb_typeof(p_data->'points') is distinct from 'array' or jsonb_array_length(p_data->'points') not between 2 and 512
        then raise exception 'mural_invalid'; end if;
      for item in select value from jsonb_array_elements(p_data->'points') loop
        if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item)<>2 or
          coalesce(item->>0,'')!~'^-?[0-9]{1,4}$' or coalesce(item->>1,'')!~'^-?[0-9]{1,4}$' or
          (item->>0)::int not between -900 and 5000 or (item->>1)::int not between -900 and 3800 then raise exception 'mural_invalid'; end if;
      end loop;
      insert into limiar_private.ink(board,id,color,weight,points) values(p_board,(p_data->>'id')::uuid,
        p_data->>'color',(p_data->>'weight')::int,p_data->'points');
    end if;
  elsif p_action='seal' then
    if p_data ? 'masks' then
      if jsonb_typeof(p_data->'masks') is distinct from 'array' or jsonb_array_length(p_data->'masks')>30 then raise exception 'mural_invalid'; end if;
      if limiar_private.mask_text(c.body,p_data->'masks') is null then raise exception 'mural_invalid'; end if;
      c.masks:=p_data->'masks';
    end if;
    if p_data ? 'uv' then c.uv:=nullif(p_data->>'uv',''); end if;
    if p_data ? 'answer' then
      answer:=p_data->>'answer';
      if answer is null or octet_length(answer)>72 or (answer<>'' and btrim(answer)='') then raise exception 'mural_invalid'; end if;
      c.verifier:=case when answer='' then null else extensions.crypt(answer,extensions.gen_salt('bf',9)) end;
      delete from limiar_private.puzzle_keys where clue_id=cid;
    end if;
    update limiar_private.clues set uv=c.uv,masks=c.masks,verifier=c.verifier where id=cid;
  elsif p_action='spotlight' then
    if not b.published or c.visibility not in ('individual','revealed') then raise exception 'mural_denied'; end if;
    token:=gen_random_uuid();
    update limiar_private.murals set focus_token=token,focus_clue=cid where id=p_board;
  end if;
  update limiar_private.murals set version=version+1,updated_at=now() where id=p_board returning * into b;
  insert into limiar_private.mural_history(mural_id,actor,action,detail)
    values(p_board,actor,p_action,coalesce(c.title,'Mural'));
  insert into public.mural_events as ev(user_id,campaign_id,board_id,presentation)
    select m.user_id,p_campaign,case when token is not null and m.role='player' then p_board end,
      case when m.role='player' then token end from public.campaign_members m
    where m.campaign_id=p_campaign and (m.role='gm' or (b.published and (ids is null or exists(
      select from limiar_private.clues q where q.mural_id=p_board and q.id=any(ids)
      and limiar_private.clue_visible(q.id,q.visibility,m.user_id,false)))))
    on conflict(user_id,campaign_id) do update set revision=gen_random_uuid(),
      board_id=coalesce(excluded.board_id,ev.board_id),presentation=coalesce(excluded.presentation,ev.presentation);
  return jsonb_build_object('id',p_board,'version',b.version,'copied',copied);
exception when invalid_text_representation or check_violation or not_null_violation or numeric_value_out_of_range
  then raise exception 'mural_invalid';
end $$;

revoke all on function limiar_private.mural_display(uuid,uuid,uuid),limiar_private.mural_read(uuid,uuid,uuid),
 limiar_private.mural_file(uuid,uuid,uuid,uuid),limiar_private.mural_control(uuid,uuid,int,text,jsonb),
 limiar_private.mural_write(uuid,uuid,int,text,jsonb),limiar_private.mask_text(text,jsonb),
 limiar_private.studio_read(uuid,uuid,uuid),limiar_private.studio_file(uuid,uuid,uuid,uuid),
 limiar_private.studio_write(uuid,uuid,int,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.studio_read(uuid,uuid,uuid),limiar_private.studio_file(uuid,uuid,uuid,uuid),
 limiar_private.studio_write(uuid,uuid,int,text,jsonb) to authenticated;
create or replace function public.mural_read(p_campaign uuid,p_board uuid default null,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.studio_read(p_campaign,p_board,p_viewer)
$$;
create or replace function public.mural_file(p_campaign uuid,p_board uuid,p_clue uuid,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.studio_file(p_campaign,p_board,p_clue,p_viewer)
$$;
create or replace function public.mural_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select limiar_private.studio_write(p_campaign,p_board,p_version,p_action,p_data)
$$;
create or replace function public.mural_workspace(p_campaign uuid,p_board uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select case when p_action='evidence' and p_data ? 'image_style'
    then limiar_private.studio_write(p_campaign,p_board,null,'evidence',p_data)
    else limiar_private.mural_workspace(p_campaign,p_board,p_action,p_data) end
$$;
