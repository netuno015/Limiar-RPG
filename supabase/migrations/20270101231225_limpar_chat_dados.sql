-- Cada linha altera apenas a exibição no chat. Uma marca coletiva (viewer
-- nulo) vale também para quem estiver desconectado no momento da limpeza.
create table limiar_private.dice_chat_hidden (
  roll_id bigint not null references limiar_private.dice_log(id) on delete cascade,
  viewer uuid references public.users(id) on delete cascade,
  cleared_by uuid references public.users(id) on delete set null,
  cleared_at timestamptz not null default now(),
  unique nulls not distinct (roll_id, viewer)
);
create index dice_chat_viewer on limiar_private.dice_chat_hidden(viewer);
create index dice_chat_actor on limiar_private.dice_chat_hidden(cleared_by);
alter table limiar_private.dice_chat_hidden enable row level security;
revoke all on limiar_private.dice_chat_hidden from public,anon,authenticated;

create or replace function limiar_private.dice_page(cid uuid,viewer uuid,master boolean,filters jsonb,history boolean)
returns jsonb language sql stable set search_path='' as $$
 with visible as not materialized (
   select l.* from limiar_private.dice_log l where l.campaign=cid and viewer=any(l.audience)
     -- Filtrar antes do LIMIT. O histórico e as estatísticas continuam usando
     -- a audiência original, mesmo depois de uma limpeza coletiva.
     and (history or l.recipe is null or not exists (
       select from limiar_private.dice_chat_hidden h
       where h.roll_id=l.id and (h.viewer is null or h.viewer=$2)
     ))
     and (not history or (l.recipe is not null
       and (nullif(filters->>'actor','') is null or l.agent=nullif(filters->>'actor','')::uuid)
       and (nullif(filters->>'session','') is null or l.session_name=filters->>'session')
       and (nullif(filters->>'category','') is null or l.kind=filters->>'category' or l.card->>'skill'=filters->>'category')
       and strpos(lower(l.card->>'expression'),lower(coalesce(filters->>'search','')))>0))
 ), page as (
   select * from visible where id<coalesce((filters->>'before')::bigint,9223372036854775807) order by id desc limit 40
 )
 select jsonb_build_object('asOf',case when not history then statement_timestamp() end,
 'cards',coalesce((select jsonb_agg(
   (case when master then card else card-'targets' end)||jsonb_build_object('id',id::text,'agent',agent,'kind',kind,'at',stamp,'session',session_name,
     'mine',author=viewer,'dt',case when master then coalesce(secret_dt,(card->>'dt')::int) else (card->>'dt')::int end,
     'changes',case when master then (select jsonb_agg(jsonb_build_object('agent',agent,'from',previous_hp,'to',current_hp,
        'detail',detail,'at',stamp)) from limiar_private.dice_changes where source_id=page.id) end)
   order by id desc) from page),'[]'::jsonb),
 'actors',case when history then (select jsonb_object_agg(agent::text,actor) from (
    select distinct on (agent) agent,card->>'actor' actor from limiar_private.dice_log
      where campaign=cid and viewer=any(audience) and agent is not null order by agent,id desc) names) end,
 'stats',case when history then (select jsonb_build_object(
    'total',count(*),'crit',count(*) filter(where card->>'critical'='true'),
    'failed',count(*) filter(where card->>'success'='false' or card->>'fumble'='true'),
    'average',round(sum((card->>'sum')::numeric)/nullif(sum((card->>'count')::int),0),2),
    'min',min((card->>'final')::int),'maxDamage',max((card->>'amount')::int) filter(where kind<>'heal'),
    'dice',sum((card->>'count')::int),'success',round(100.0*count(*) filter(where card->>'success'='true' and (secret_dt is null or master))/
       nullif(count(card->>'success') filter(where secret_dt is null or master),0),1)) from visible) end)
$$;

create function limiar_private.clear_dice_chat(p_id uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  master boolean;
  destination text:=p_data->>'audience';
  selection text:=p_data->>'selection';
  cutoff timestamptz;
  recipient uuid;
  ids bigint[];
  current_session text;
begin
  if me is null or jsonb_typeof(p_data) is distinct from 'object'
    or octet_length(p_data::text)>4096 or p_data->'confirmed' is distinct from 'true'::jsonb then
    raise exception 'dice_denied';
  end if;
  select m.role='gm' into master from public.campaign_members m
    where m.campaign_id=p_id and m.user_id=me for share;
  if not found or coalesce(destination,'') not in ('self','everyone')
    or coalesce(selection,'') not in ('all','session','selected')
    or (not master and (destination='everyone' or selection='session')) then
    raise exception 'dice_denied';
  end if;
  recipient:=case when destination='self' then me end;
  -- O navegador devolve exatamente o instante da leitura anterior à confirmação.
  -- Nem um reenvio nem um horário adulterado podem ocultar lançamentos futuros.
  cutoff:=(p_data->>'asOf')::timestamptz;
  if cutoff is null or not isfinite(cutoff) or cutoff>clock_timestamp() then
    raise exception 'dice_cutoff';
  end if;
  if selection='selected' then
    if jsonb_typeof(p_data->'ids') is distinct from 'array' then raise exception 'dice_target';end if;
    select array_agg(distinct x::bigint order by x::bigint) into ids from jsonb_array_elements_text(p_data->'ids') x;
    if not coalesce(cardinality(ids) between 1 and 40,false)
      or (not master and cardinality(ids)<>1) then raise exception 'dice_target';end if;
    -- Não distinguir um ID inexistente de um ID privado ou de outra campanha.
    if cardinality(ids)<>(select count(*) from limiar_private.dice_log l
      where l.id=any(ids) and l.campaign=p_id and me=any(l.audience)
        and l.recipe is not null and l.stamp<=cutoff) then raise exception 'dice_target';end if;
  elsif selection='session' then
    select coalesce((select rules->>'session' from limiar_private.dice_config where campaign=p_id),'Sessão 1')
      into current_session;
    if p_data->>'session' is distinct from current_session then raise exception 'dice_session_changed';end if;
  end if;

  -- Somente resultados possuem recipe. Mensagens, pedidos, efeitos e regras
  -- permanecem no chat. Não retornar contagens que revelem atividade privada.
  insert into limiar_private.dice_chat_hidden(roll_id,viewer,cleared_by)
    select l.id,recipient,me from limiar_private.dice_log l
    where l.campaign=p_id and l.recipe is not null and l.stamp<=cutoff
      and (recipient is null or me=any(l.audience))
      and (ids is null or l.id=any(ids))
      and (current_session is null or l.session_name=current_session)
      and not exists(select from limiar_private.dice_chat_hidden h
        where h.roll_id=l.id and (h.viewer is null or h.viewer=recipient))
    order by l.id
    on conflict do nothing;

  -- Sinalizar também uma limpeza coletiva vazia. A presença de uma rolagem
  -- privada não deve ser dedutível pela chegada (ou ausência) desse aviso.
  if found or recipient is null then
    insert into public.dice_events(campaign_id,user_id)
      select p_id,m.user_id from public.campaign_members m
       where m.campaign_id=p_id and (recipient is null or m.user_id=recipient)
       order by m.user_id
      on conflict(campaign_id,user_id) do update set revision=gen_random_uuid();
  end if;
  -- Devolve a primeira página autorizada na mesma transação para que o
  -- remetente não precise esperar pelo canal nem filtrar datas no aparelho.
  return limiar_private.dice_page(p_id,me,master,'{}',false)||jsonb_build_object('cleared',true);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception 'dice_target';
end $$;

revoke all on function limiar_private.clear_dice_chat(uuid,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.clear_dice_chat(uuid,jsonb) to authenticated;

-- Reutiliza o ponto de entrada da mesa sem replicar o motor de rolagens.
create or replace function public.campaign_dice(p_id uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select case when p_action='clear' then limiar_private.clear_dice_chat(p_id,p_data)
              else limiar_private.campaign_dice(p_id,p_action,p_data) end
$$;
