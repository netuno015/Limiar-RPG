-- Dados vinculados ao anexo privado. Movimentos e troca de estilo conservam a tinta.
set local lock_timeout = '3s';
alter table limiar_private.clue_files
  add column pin_color text not null default '#bd384d' check(pin_color ~ '^#[0-9a-fA-F]{6}$'),
  add column pin_shown boolean not null default true,
  add column pin_anchor boolean not null default true,
  add column uv_marks jsonb not null default '[]',
  add column uv_stamp uuid;

create function limiar_private.reset_file_light() returns trigger language plpgsql set search_path='' as $$
begin
  if new.file_id is distinct from old.file_id then
    new.uv_marks:='[]'; new.uv_stamp:=null; new.image_revision:=gen_random_uuid();
  end if;
  return new;
end $$;
revoke all on function limiar_private.reset_file_light() from public,anon,authenticated;
create trigger reset_file_light before update of file_id on limiar_private.clue_files
  for each row execute function limiar_private.reset_file_light();

-- A consulta usa a projeção já filtrada por público, publicação, senha e censura.
-- O jogador recebe a tinta somente na consulta separada da lanterna.
create function limiar_private.light_read(p_campaign uuid,p_board uuid,p_viewer uuid,p_light boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  data jsonb:=limiar_private.studio_read(p_campaign,p_board,p_viewer);
  cards jsonb;
begin
  if p_board is null then
    if p_light then raise exception 'mural_invalid'; end if;
    return data;
  end if;
  if p_light then
    return coalesce((select jsonb_object_agg(f.uv_stamp::text,f.uv_marks)
      from jsonb_array_elements(data->'clues') t(item)
      join limiar_private.clue_files f on f.clue_id=(item->>'id')::uuid and f.file_id=(item->>'file_id')::uuid
      where f.uv_stamp is not null and item ? 'image' and item->>'visibility'<>'archived'),'{}');
  end if;
  select jsonb_agg(case when f.clue_id is null or not (item ? 'image') then item else
    jsonb_set(item,'{image}',(item->'image') || jsonb_build_object(
      'pin',jsonb_build_object('shown',f.pin_shown,'color',f.pin_color,'anchor',f.pin_anchor),
      'uvKey',f.uv_stamp) || case when (data->>'master')::boolean then jsonb_build_object('marks',f.uv_marks)
        else '{}'::jsonb end) end order by n) into cards
    from jsonb_array_elements(data->'clues') with ordinality t(item,n)
    left join limiar_private.clue_files f on f.clue_id=(item->>'id')::uuid and f.file_id=(item->>'file_id')::uuid;
  return jsonb_set(data,'{clues}',coalesce(cards,'[]'));
end $$;

-- Uma posição usa décimos de milésimo da dimensão do anexo. Pontos são relativos ao
-- centro de um traço, num plano em que o maior lado mede 1000 unidades.
create function limiar_private.check_light(marks jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare m jsonb; point jsonb; k text; n int:=0; ids uuid[]:='{}'; mid uuid;
begin
  if jsonb_typeof(marks) is distinct from 'array' or jsonb_array_length(marks)>48 or
    octet_length(marks::text)>64000 then raise exception 'mural_light_limit'; end if;
  for m in select value from jsonb_array_elements(marks) loop
    if jsonb_typeof(m) is distinct from 'object' or not (m ?& array['id','kind','x','y','angle','size','color']) or
       coalesce(m->>'color','') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'mural_invalid'; end if;
    mid:=(m->>'id')::uuid;
    if mid is null or mid=any(ids) then raise exception 'mural_invalid'; end if;
    ids:=array_append(ids,mid);
    foreach k in array array['x','y','angle','size'] loop
      if jsonb_typeof(m->k) is distinct from 'number' or (m->>k)!~'^-?[0-9]{1,5}$' then raise exception 'mural_invalid'; end if;
    end loop;
    if (m->>'x')::int not between 0 and 10000 or (m->>'y')::int not between 0 and 10000 or
       (m->>'angle')::int not between -180 and 180 then raise exception 'mural_invalid'; end if;
    if m->>'kind'='text' then
      if m-array['id','kind','x','y','angle','size','color','text'] <> '{}'::jsonb or
         jsonb_typeof(m->'text') is distinct from 'string' or nullif(btrim(m->>'text'),'') is null
         or length(m->>'text')>240 or (m->>'size')::int not between 10 and 200 then raise exception 'mural_invalid'; end if;
    elsif m->>'kind'='stroke' then
      if m-array['id','kind','x','y','angle','size','color','points','width'] <> '{}'::jsonb or
        jsonb_typeof(m->'width') is distinct from 'number' or (m->>'width')!~'^[0-9]{1,2}$' or
        (m->>'width')::int not between 1 and 32 or (m->>'size')::int not between 10 and 400 or
        jsonb_typeof(m->'points') is distinct from 'array' or jsonb_array_length(m->'points') not between 2 and 512
        then raise exception 'mural_invalid'; end if;
      n:=n+jsonb_array_length(m->'points');
      if n>3200 then raise exception 'mural_light_limit'; end if;
      for point in select value from jsonb_array_elements(m->'points') loop
        if jsonb_typeof(point) is distinct from 'array' or jsonb_array_length(point)<>2 or
          jsonb_typeof(point->0) is distinct from 'number' or jsonb_typeof(point->1) is distinct from 'number' or
          (point->>0)!~'^-?[0-9]{1,4}$' or (point->>1)!~'^-?[0-9]{1,4}$' or
          abs((point->>0)::int)>1000 or abs((point->>1)::int)>1000 then raise exception 'mural_invalid'; end if;
      end loop;
    else raise exception 'mural_invalid'; end if;
  end loop;
end $$;

create function limiar_private.light_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  answer jsonb; cid uuid; actor uuid; b limiar_private.murals; c limiar_private.clues;
  marks jsonb; pin jsonb; dest uuid;
begin
  if p_action is distinct from 'light' then
    if p_action='arrange' and p_data ? 'pin' then
      pin:=p_data->'pin';
      if jsonb_typeof(pin) is distinct from 'object' or jsonb_typeof(pin->'shown') is distinct from 'boolean'
        or jsonb_typeof(pin->'anchor') is distinct from 'boolean' or coalesce(pin->>'color','') !~ '^#[0-9a-fA-F]{6}$'
        or p_data ?| array['x','y'] then raise exception 'mural_invalid'; end if;
    end if;
    -- O controle existente valida o autor, a versão e os bloqueios.
    answer:=limiar_private.studio_write(p_campaign,p_board,p_version,p_action,p_data);
    if pin is not null then
      update limiar_private.clue_files set pin_shown=(pin->>'shown')::boolean,
        pin_color=pin->>'color',pin_anchor=(pin->>'anchor')::boolean where clue_id=(p_data->>'id')::uuid;
    elsif p_action='duplicate' then
      dest:=(answer->>'copied')::uuid;
      update limiar_private.clue_files target set pin_shown=src.pin_shown,pin_color=src.pin_color,pin_anchor=src.pin_anchor,
        uv_marks=src.uv_marks,uv_stamp=case when src.uv_stamp is not null then gen_random_uuid() end
        from limiar_private.clue_files src where target.clue_id=dest and src.clue_id=(p_data->>'id')::uuid;
    else return answer;
    end if;
    if p_action='arrange' then return answer; end if;
  else
    actor:=limiar_private.mural_observer(p_campaign,null);
    perform from public.campaigns where id=p_campaign and gm_id=actor for update;
    if not found then raise exception 'mural_denied'; end if;
    select * into b from limiar_private.murals where campaign_id=p_campaign and id=p_board for update;
    if not found then raise exception 'mural_denied'; end if;
    if b.version is distinct from p_version then raise exception 'mural_conflict'; end if;
    cid:=(p_data->>'id')::uuid;
    select * into c from limiar_private.clues where mural_id=p_board and id=cid and visibility<>'archived';
    if not found then raise exception 'mural_denied'; end if;
    marks:=p_data->'marks';
    perform limiar_private.check_light(marks);
    update limiar_private.clue_files set uv_marks=marks,
      uv_stamp=case when jsonb_array_length(marks)>0 then gen_random_uuid() end,
      image_revision=gen_random_uuid()
      where clue_id=cid and mime like 'image/%' and file_id=(p_data->>'file')::uuid;
    if not found then raise exception 'mural_conflict'; end if;
    update limiar_private.investigation set board_version=null where board=p_board and kind='evidence' and refs[1]=cid;
    update limiar_private.murals set version=version+1,updated_at=now() where id=p_board returning * into b;
    insert into limiar_private.mural_history(mural_id,actor,action,detail) values(p_board,actor,'light',c.title);
    insert into public.mural_events as ev(user_id,campaign_id)
      select m.user_id,p_campaign from public.campaign_members m where m.campaign_id=p_campaign and
        (m.role='gm' or (b.published and limiar_private.clue_visible(cid,c.visibility,m.user_id,false)))
      on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();
    answer:=jsonb_build_object('id',p_board,'version',b.version);
  end if;
  if (select sum(octet_length(f.uv_marks::text)) from limiar_private.clue_files f
      join limiar_private.clues q on q.id=f.clue_id where q.mural_id=p_board and f.uv_stamp is not null)>524288
    then raise exception 'mural_light_limit'; end if;
  return answer;
exception when invalid_text_representation or check_violation or numeric_value_out_of_range or invalid_parameter_value
  then raise exception 'mural_invalid';
end $$;

revoke all on function limiar_private.light_read(uuid,uuid,uuid,boolean),limiar_private.check_light(jsonb),
  limiar_private.light_write(uuid,uuid,int,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.light_read(uuid,uuid,uuid,boolean),
  limiar_private.light_write(uuid,uuid,int,text,jsonb) to authenticated;
create or replace function public.mural_read(p_campaign uuid,p_board uuid default null,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.light_read(p_campaign,p_board,p_viewer,false)
$$;
create function public.mural_light(p_campaign uuid,p_board uuid,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.light_read(p_campaign,p_board,p_viewer,true)
$$;
revoke all on function public.mural_light(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.mural_light(uuid,uuid,uuid) to authenticated;
create or replace function public.mural_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select limiar_private.light_write(p_campaign,p_board,p_version,p_action,p_data)
$$;
