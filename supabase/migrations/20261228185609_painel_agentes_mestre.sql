-- O canal transmite apenas uma mudança de revisão. Fichas e métricas não entram
-- na publicação do Realtime. O identificador da campanha não faz parte da PK.
create table public.campaign_agent_updates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null unique references public.campaigns(id) on delete cascade,
  revision uuid not null default gen_random_uuid()
);
alter table public.campaign_agent_updates enable row level security;
revoke all on public.campaign_agent_updates from public, anon, authenticated;
grant select on public.campaign_agent_updates to authenticated;
create policy gm_reads_agent_updates on public.campaign_agent_updates for select to authenticated
  using (campaign_id in (select id from public.campaigns where gm_id = (select auth.uid())));
alter publication supabase_realtime add table public.campaign_agent_updates;

-- As gravações vêm tanto do dono da ficha quanto das ações de vínculo.
-- A função privada só pode ser acionada pelos gatilhos abaixo.
create function limiar_private.signal_campaign_agents() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'characters' then
    insert into public.campaign_agent_updates(campaign_id)
      select a.campaign_id from public.campaign_agents a
      where a.character_id = new.id and not a.pending order by a.campaign_id
    on conflict (campaign_id) do update set revision = gen_random_uuid();
  else
    insert into public.campaign_agent_updates(campaign_id)
      select c.id from public.campaigns c
      where c.id = case when tg_op = 'DELETE' then old.campaign_id else new.campaign_id end
    on conflict (campaign_id) do update set revision = gen_random_uuid();
  end if;
  return null;
end
$$;
revoke all on function limiar_private.signal_campaign_agents() from public, anon, authenticated;
create trigger signal_sheet_update after update of name, data on public.characters
  for each row execute function limiar_private.signal_campaign_agents();
create trigger signal_sheet_link after insert or update or delete on public.campaign_agents
  for each row execute function limiar_private.signal_campaign_agents();

-- O próprio dono de uma ficha não pode consultar o painel de outra pessoa.
-- A leitura mantém a RLS das três tabelas e exige o mestre da campanha exata.
create function public.campaign_agent_status(p_id uuid)
returns table (id uuid, user_id uuid, name text, stats jsonb)
language sql stable security invoker set search_path = '' as $$
  select ch.id, a.user_id, ch.name,
    jsonb_build_object(
      'identity', jsonb_build_object('class', left(ch.data#>>'{identity,class}',60)),
      'progress', ch.data->'progress', 'attributes', ch.data->'attributes',
      'attributeAdjustments', ch.data->'attributeAdjustments', 'dtBonus', ch.data->'dtBonus',
      'resources', jsonb_build_object('hp',ch.data#>'{resources,hp}',
                                     'determination',ch.data#>'{resources,determination}'),
      'trainingPlan', jsonb_build_object('originId',ch.data#>'{trainingPlan,originId}'),
      'combat', jsonb_build_object(
        'originUse', jsonb_build_object('loss',ch.data#>'{combat,originUse,loss}'),
        'woundReference', ch.data#>'{combat,woundReference}',
        'conditions', ch.data#>'{combat,conditions}', 'equipment', ch.data#>'{combat,equipment}',
        'activations', ch.data#>'{combat,activations}', 'activeItems', ch.data#>'{combat,activeItems}',
        'used', ch.data#>'{combat,used}', 'ferver', ch.data#>'{combat,ferver}'),
      'abilities', (select jsonb_agg(jsonb_build_object('id', e->'id', 'category', e->'category',
          'mode',e->'mode', 'power',e->'power', 'effects',e->'effects',
          'requirements',jsonb_build_object('level',e#>'{requirements,level}', 'nex',e#>'{requirements,nex}',
             'attribute',e#>'{requirements,attribute}', 'value',e#>'{requirements,value}')) order by pos)
        from jsonb_array_elements(case when jsonb_typeof(ch.data->'abilities') = 'array'
          then ch.data->'abilities' else '[]'::jsonb end) with ordinality as src(e,pos)
        where pos <= 200 and (e ? 'effects' or e ? 'power')),
      'inventory', (select jsonb_agg(jsonb_build_object('id', e->'id', 'quantity', e->'quantity',
          'consumable',e->'consumable', 'effects',e->'effects') order by pos)
        from jsonb_array_elements(case when jsonb_typeof(ch.data->'inventory') = 'array'
          then ch.data->'inventory' else '[]'::jsonb end) with ordinality as src(e,pos)
        where pos <= 200 and e ? 'effects')
    )
    from public.campaigns c
    join public.campaign_agents a on a.campaign_id=c.id and not a.pending
    join public.characters ch on ch.id=a.character_id and ch.owner_id=a.user_id
    where c.id=p_id and c.gm_id=(select auth.uid())
    order by a.linked_at, a.character_id
$$;
revoke all on function public.campaign_agent_status(uuid) from public, anon, authenticated;
grant execute on function public.campaign_agent_status(uuid) to authenticated;
