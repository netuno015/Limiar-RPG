-- A superfície pertence à campanha. Trocar de modelo não avança a versão
-- de nenhum mural, não invalida desfazer e não altera as pistas.
set local lock_timeout = '3s';

create table limiar_private.mural_surfaces (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  model text not null check (model in ('normal','cork','chalk')),
  revision integer not null check (revision >= 0)
);
revoke all on limiar_private.mural_surfaces from public, anon, authenticated;
alter table limiar_private.mural_surfaces enable row level security;
create policy deny_direct on limiar_private.mural_surfaces for all
  to authenticated, anon using (false) with check (false);

-- Campanhas anteriores conservam a aparência. As novas começam em cortiça
-- e só precisam de uma linha própria quando o mestre fizer a primeira troca.
insert into limiar_private.mural_surfaces(campaign_id,model,revision)
  select id,'normal',0 from public.campaigns;

create function limiar_private.surface_read(p_campaign uuid,p_board uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  data jsonb:=limiar_private.light_read(p_campaign,p_board,p_viewer,false);
  pref limiar_private.mural_surfaces;
begin
  -- A leitura acima já verifica a campanha, o observador e a publicação.
  select * into pref from limiar_private.mural_surfaces where campaign_id=p_campaign;
  return data || jsonb_build_object('surface',jsonb_build_object(
    'model',coalesce(pref.model,'cork'),'revision',coalesce(pref.revision,0)));
end $$;

create function limiar_private.surface_write(p_campaign uuid,p_model text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=limiar_private.mural_observer(p_campaign,null);
  pref limiar_private.mural_surfaces;
begin
  perform from public.campaigns where id=p_campaign and gm_id=actor for update;
  if not found then raise exception 'mural_denied'; end if;
  if p_model is null or p_model not in ('normal','cork','chalk') then
    raise exception 'mural_invalid';
  end if;
  select * into pref from limiar_private.mural_surfaces where campaign_id=p_campaign;
  if p_revision is distinct from coalesce(pref.revision,0) then
    raise exception 'mural_surface_conflict';
  end if;
  if coalesce(pref.model,'cork') <> p_model then
    insert into limiar_private.mural_surfaces(campaign_id,model,revision)
      values(p_campaign,p_model,p_revision+1)
      on conflict (campaign_id) do update set model=excluded.model,revision=excluded.revision
      returning * into pref;
    -- Preserve qualquer apresentação em andamento. O sinal só solicita nova leitura.
    insert into public.mural_events(user_id,campaign_id)
      select user_id,p_campaign from public.campaign_members where campaign_id=p_campaign
      on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();
  end if;
  return jsonb_build_object('model',p_model,'revision',coalesce(pref.revision,0));
end $$;

revoke all on function limiar_private.surface_read(uuid,uuid,uuid),
  limiar_private.surface_write(uuid,text,integer) from public,anon,authenticated;
grant execute on function limiar_private.surface_read(uuid,uuid,uuid),
  limiar_private.surface_write(uuid,text,integer) to authenticated;

create or replace function public.mural_read(p_campaign uuid,p_board uuid default null,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.surface_read(p_campaign,p_board,p_viewer)
$$;
create function public.mural_surface(p_campaign uuid,p_model text,p_revision integer)
returns jsonb language sql security invoker set search_path='' as $$
  select limiar_private.surface_write(p_campaign,p_model,p_revision)
$$;
revoke all on function public.mural_surface(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.mural_surface(uuid,text,integer) to authenticated;
