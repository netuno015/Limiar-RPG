-- O mesmo anexo pode mudar de estilo sem recodificar a imagem nem alterar a pista.
alter table limiar_private.clue_files
  add column free_image boolean not null default false,
  add column image_size integer not null default 300 check (image_size between 40 and 1200),
  add column image_angle integer not null default 0 check (image_angle between -180 and 180),
  add column image_layer integer not null default 0 check (image_layer between -50 and 50),
  add column image_revision uuid not null default gen_random_uuid();

-- Enriquece somente a visão já filtrada pelo mural, inclusive na prévia do mestre.
create function limiar_private.mural_display(p_campaign uuid,p_board uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  view_data jsonb:=limiar_private.mural_read(p_campaign,p_board,p_viewer);
  items jsonb;
begin
  if p_board is null then
    if p_viewer is not null or not exists (
      select from public.campaigns where id=p_campaign and gm_id=auth.uid()
    ) then return view_data; end if;
    select jsonb_agg(b.item||jsonb_build_object('version',m.version) order by b.n)
      into items from jsonb_array_elements(view_data->'boards') with ordinality b(item,n)
      join limiar_private.murals m on m.id=(b.item->>'id')::uuid and m.campaign_id=p_campaign;
    return jsonb_build_object('boards',coalesce(items,'[]'::jsonb));
  end if;
  select jsonb_agg(case when f.clue_id is null then c.item else c.item||jsonb_build_object(
    'image',jsonb_build_object('free',f.free_image,'size',f.image_size,'angle',f.image_angle,
      'layer',f.image_layer,'revision',f.image_revision,
      'editable',p_viewer is null and ((view_data->>'master')::boolean or exists (
        select from limiar_private.investigation i join limiar_private.murals m on m.id=i.board
        join limiar_private.clues k on k.id=i.refs[1] and k.mural_id=m.id
        where i.board=p_board and m.allow_player_clues and m.published and i.kind='evidence'
          and i.enabled and i.author=auth.uid() and i.board_version is not null
          and k.id=f.clue_id and k.visibility='revealed'
      )))
    ) end order by c.n) into items
    from jsonb_array_elements(view_data->'clues') with ordinality c(item,n)
    left join limiar_private.clue_files f on f.clue_id=(c.item->>'id')::uuid and f.mime like 'image/%';
  return jsonb_set(view_data,'{clues}',coalesce(items,'[]'::jsonb));
end $$;

create function limiar_private.mural_control(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=limiar_private.mural_observer(p_campaign,null);
  gm boolean; locked_board limiar_private.murals; clue limiar_private.clues;
  result jsonb; previous uuid[]; clue_key uuid; style text; version_id uuid;
begin
  if p_action is null or jsonb_typeof(p_data) is distinct from 'object'
    or (p_action in ('arrange','delete') and octet_length(p_data::text)>1024)
    then raise exception 'mural_invalid'; end if;
  if p_action not in ('arrange','delete') and not (p_action in ('clue','evidence') and p_data ? 'image_style') then
    return limiar_private.mural_write(p_campaign,p_board,p_version,p_action,p_data);
  end if;
  select c.gm_id=actor into gm from public.campaigns c where c.id=p_campaign for update;
  select * into locked_board from limiar_private.murals where id=p_board and campaign_id=p_campaign for update;
  if not found or gm is null or not exists(select from public.campaign_members
    where campaign_id=p_campaign and user_id=actor) then raise exception 'mural_denied'; end if;

  if p_action='delete' then
    -- Todo mural pertence ao mestre da campanha. Nunca aceitar o papel informado pelo cliente.
    if not gm then raise exception 'mural_denied'; end if;
    if p_data->'confirmed' is distinct from 'true'::jsonb then raise exception 'mural_invalid'; end if;
    if locked_board.version is distinct from p_version then raise exception 'mural_conflict'; end if;
    -- As FKs eliminam pistas, arquivos, fios, histórico, contribuições e apresentações.
    delete from limiar_private.murals where id=p_board and campaign_id=p_campaign;
    insert into public.mural_events as ev(user_id,campaign_id)
      select cm.user_id,p_campaign from public.campaign_members cm
      where cm.campaign_id=p_campaign and (locked_board.published or cm.user_id=actor)
    on conflict(user_id,campaign_id) do update set revision=gen_random_uuid(),
      presentation=case when ev.board_id=p_board then null else ev.presentation end,
      board_id=case when ev.board_id=p_board then null else ev.board_id end;
    update public.mural_events set board_id=null,presentation=null,revision=gen_random_uuid()
      where campaign_id=p_campaign and board_id=p_board;
    return jsonb_build_object('id',p_board,'version',locked_board.version);
  end if;

  if p_action in ('clue','evidence') then
    style:=p_data->>'image_style';
    if style is null or style not in ('photo','free') then raise exception 'mural_invalid'; end if;
    if p_action='evidence' then
      result:=limiar_private.mural_workspace(p_campaign,p_board,'evidence',p_data);
      select refs[1] into clue_key from limiar_private.investigation
        where id=(result->>'id')::uuid and board=p_board and kind='evidence' and author=actor;
    else
      if not gm then raise exception 'mural_denied'; end if;
      clue_key:=(p_data->>'id')::uuid;
      if clue_key is null then
        previous:=array(select id from limiar_private.clues where mural_id=p_board);
      end if;
      result:=limiar_private.mural_write(p_campaign,p_board,p_version,p_action,p_data);
      if clue_key is null then
        select id into strict clue_key from limiar_private.clues where mural_id=p_board and id<>all(previous);
      end if;
    end if;
    update limiar_private.clue_files set free_image=style='free',image_revision=gen_random_uuid()
      where clue_id=clue_key and mime like 'image/%';
    if not found then raise exception 'mural_file'; end if;
    return result;
  end if;

  clue_key:=(p_data->>'id')::uuid;
  select * into clue from limiar_private.clues where id=clue_key and mural_id=p_board;
  if not found or clue.visibility='archived' then raise exception 'mural_denied'; end if;
  if gm then
    if locked_board.version is distinct from p_version then raise exception 'mural_conflict'; end if;
  elsif not locked_board.published or not locked_board.allow_player_clues or clue.visibility<>'revealed'
    or not exists (select from limiar_private.investigation i where i.board=p_board and i.kind='evidence'
      and i.author=actor and i.enabled and i.refs[1]=clue_key and i.board_version is not null)
    then raise exception 'mural_denied'; end if;

  select image_revision into version_id from limiar_private.clue_files
    where clue_id=clue_key and mime like 'image/%';
  if not found then raise exception 'mural_file'; end if;
  if version_id is distinct from (p_data->>'revision')::uuid then raise exception 'mural_conflict'; end if;
  if not gm and (select count(*) from limiar_private.mural_history h
    where h.mural_id=p_board and h.actor=auth.uid() and action='arrange' and created_at>now()-interval '1 minute')>=60
    then raise exception 'mural_limit'; end if;
  if p_data ? 'x' or p_data ? 'y' then
    update limiar_private.clues set x=(p_data->>'x')::int,y=(p_data->>'y')::int
      where id=clue_key and mural_id=p_board;
    update limiar_private.clue_files set image_revision=gen_random_uuid() where clue_id=clue_key;
    -- O gatilho de edição anterior invalida desfazer. Um movimento do próprio autor é seguro.
    if not gm then
      update limiar_private.investigation set board_version=locked_board.version+1 where board=p_board
        and author=actor and kind='evidence' and refs[1]=clue_key;
    end if;
  else
    if jsonb_typeof(p_data->'free') is distinct from 'boolean' then raise exception 'mural_invalid'; end if;
    update limiar_private.clue_files set free_image=(p_data->>'free')::boolean,
      image_size=(p_data->>'size')::int,image_angle=(p_data->>'angle')::int,
      image_layer=(p_data->>'layer')::int,image_revision=gen_random_uuid()
      where clue_id=clue_key;
    if gm then
      update limiar_private.investigation set board_version=null where board=p_board and kind='evidence' and refs[1]=clue_key;
    end if;
  end if;
  update limiar_private.murals set version=version+1,updated_at=now() where id=p_board returning * into locked_board;
  insert into limiar_private.mural_history(mural_id,actor,action,detail) values(p_board,actor,'arrange',clue.title);
  insert into public.mural_events as ev(user_id,campaign_id)
    select cm.user_id,p_campaign from public.campaign_members cm where cm.campaign_id=p_campaign and
      (cm.role='gm' or (locked_board.published and limiar_private.clue_visible(clue.id,clue.visibility,cm.user_id,false)))
    on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();
  return jsonb_build_object('id',p_board,'version',locked_board.version);
exception when invalid_text_representation or check_violation or not_null_violation or numeric_value_out_of_range
  then raise exception 'mural_invalid';
end $$;
revoke all on function limiar_private.mural_display(uuid,uuid,uuid),
  limiar_private.mural_control(uuid,uuid,int,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.mural_display(uuid,uuid,uuid),
  limiar_private.mural_control(uuid,uuid,int,text,jsonb) to authenticated;

create or replace function public.mural_read(p_campaign uuid,p_board uuid default null,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.mural_display(p_campaign,p_board,p_viewer)
$$;
create or replace function public.mural_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select limiar_private.mural_control(p_campaign,p_board,p_version,p_action,p_data)
$$;
create or replace function public.mural_workspace(p_campaign uuid,p_board uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select case when p_action='evidence' and p_data ? 'image_style'
    then limiar_private.mural_control(p_campaign,p_board,null,'evidence',p_data)
    else limiar_private.mural_workspace(p_campaign,p_board,p_action,p_data) end
$$;
