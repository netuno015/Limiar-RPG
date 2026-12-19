-- Executar como proprietário da migração. "limiar_private" não integra os schemas expostos.
begin;
create schema limiar_private;
revoke all on schema limiar_private from public, anon, authenticated;
grant usage on schema limiar_private to authenticated;

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 70),
  created_at timestamptz not null default now()
);

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1600000),
  created_at timestamptz not null default now(),
  unique(id, owner_id)
);
create index characters_owner on public.characters(owner_id);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  gm_id uuid not null references public.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  description text not null default '' check (length(description) <= 2000),
  invite_code uuid not null unique default gen_random_uuid(),
  invite_expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);
create index campaigns_gm on public.campaigns(gm_id);

create table public.campaign_members (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('gm', 'player')),
  character_id uuid,
  joined_at timestamptz not null default now(),
  primary key (campaign_id, user_id),
  foreign key (character_id, user_id) references public.characters(id, owner_id)
    on delete set null (character_id)
);
create unique index one_gm on public.campaign_members(campaign_id) where role = 'gm';
create index membership_user on public.campaign_members(user_id, campaign_id);
create index membership_character on public.campaign_members(character_id, user_id);

alter table public.users enable row level security;
alter table public.characters enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;

revoke all on public.users, public.characters, public.campaigns, public.campaign_members from public, anon, authenticated;
grant select (id, display_name) on public.users to authenticated;
grant select (id, gm_id, name, description, created_at) on public.campaigns to authenticated;
grant select on public.campaign_members, public.characters to authenticated;
grant insert (name, data), update (name, data) on public.characters to authenticated;

create function limiar_private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, display_name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'), 70), ''), 'Agente'))
  on conflict (id) do nothing;
  return new;
end; $$;
create trigger limiar_user_created after insert on auth.users
for each row execute function limiar_private.sync_profile();

insert into public.users (id, display_name)
select id, coalesce(nullif(left(btrim(raw_user_meta_data->>'display_name'), 70), ''), 'Agente')
from auth.users on conflict (id) do nothing;

-- Não recebe o ID do usuário do navegador. Evita políticas recursivas em campaign_members.
create function limiar_private.my_campaigns() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select campaign_id from public.campaign_members where user_id = (select auth.uid())
$$;
create policy members_can_read_campaign on public.campaigns for select to authenticated
  using (id in (select limiar_private.my_campaigns()));
create policy members_can_read_roster on public.campaign_members for select to authenticated
  using (campaign_id in (select limiar_private.my_campaigns()));
create policy shared_names on public.users for select to authenticated
  using (id = (select auth.uid()) or exists (
    select 1 from public.campaign_members m where m.user_id = users.id
      and m.campaign_id in (select limiar_private.my_campaigns())
  ));
create policy own_or_linked_gm on public.characters for select to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from public.campaign_members m join public.campaigns c on c.id = m.campaign_id
    where m.character_id = characters.id and c.gm_id = (select auth.uid())
  ));
create policy create_own on public.characters for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy edit_own on public.characters for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function limiar_private.create_campaign(p_name text, p_description text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  result uuid;
begin
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.campaigns (name, description, gm_id)
    values (btrim(p_name), btrim(coalesce(p_description,'')), actor) returning id into result;
  insert into public.campaign_members (campaign_id, user_id, role) values (result, actor, 'gm');
  return result;
end; $$;

create function limiar_private.manage_invite(p_campaign_id uuid, p_rotate boolean)
returns table (invite_code uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if p_rotate then
    return query update public.campaigns as c
      set invite_code = gen_random_uuid(), invite_expires_at = clock_timestamp() + interval '7 days'
      where c.id = p_campaign_id and c.gm_id = auth.uid()
      returning c.invite_code, c.invite_expires_at;
  else
    return query select c.invite_code, c.invite_expires_at from public.campaigns c
      where c.id = p_campaign_id and c.gm_id = auth.uid();
  end if;
  if not found then raise exception 'GM_REQUIRED'; end if;
end; $$;

create function limiar_private.preview_invite(p_code uuid)
returns table (name text, description text, gm_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return query select c.name, c.description, u.display_name
    from public.campaigns c join public.users u on u.id = c.gm_id
    where c.invite_code = p_code and c.invite_expires_at > statement_timestamp();
  if not found then raise exception 'INVITE_UNAVAILABLE'; end if;
end; $$;

-- O aceite e a rotação disputam a mesma linha. A prévia nunca autoriza a entrada.
create function limiar_private.accept_invite(p_code uuid)
returns table (campaign_id uuid, already_member boolean)
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  target uuid;
  deadline timestamptz;
begin
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  select c.id, c.invite_expires_at into target, deadline
    from public.campaigns c where c.invite_code = p_code for update;
  if not found or deadline <= clock_timestamp() then raise exception 'INVITE_UNAVAILABLE'; end if;
  insert into public.campaign_members (campaign_id, user_id, role)
    values (target, actor, 'player') on conflict on constraint campaign_members_pkey do nothing;
  already_member := not found;
  campaign_id := target;
  return next;
end; $$;

create function limiar_private.remove_member(p_campaign_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.campaigns c where c.id = p_campaign_id and c.gm_id = auth.uid() for update;
  if not found then raise exception 'GM_REQUIRED'; end if;
  if p_user_id = auth.uid() then raise exception 'CANNOT_REMOVE_GM'; end if;
  delete from public.campaign_members where campaign_id = p_campaign_id
    and user_id = p_user_id and role = 'player';
  -- Impede reentrada com um link que o participante já conhece.
  if found then
    update public.campaigns set invite_code = gen_random_uuid(),
      invite_expires_at = clock_timestamp() + interval '7 days' where id = p_campaign_id;
  end if;
end; $$;

create function limiar_private.link_character(p_campaign_id uuid, p_character_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_character_id is not null and not exists (
    select 1 from public.characters where id = p_character_id and owner_id = auth.uid()
  ) then raise exception 'CHARACTER_UNAVAILABLE'; end if;
  update public.campaign_members set character_id = p_character_id
    where campaign_id = p_campaign_id and user_id = auth.uid();
  if not found then raise exception 'MEMBER_REQUIRED'; end if;
end; $$;

-- Apenas as fachadas invoker são expostas pelo PostgREST.
create function public.create_campaign(p_name text, p_description text default '')
returns uuid language sql security invoker set search_path = '' as $$
  select limiar_private.create_campaign(p_name, p_description)
$$;
create function public.get_invite(p_campaign_id uuid)
returns table (invite_code uuid, expires_at timestamptz)
language sql security invoker set search_path = '' as $$
  select * from limiar_private.manage_invite(p_campaign_id, false)
$$;
create function public.regenerate_invite(p_campaign_id uuid)
returns table (invite_code uuid, expires_at timestamptz)
language sql security invoker set search_path = '' as $$
  select * from limiar_private.manage_invite(p_campaign_id, true)
$$;
create function public.preview_invite(p_code uuid)
returns table (name text, description text, gm_name text)
language sql stable security invoker set search_path = '' as $$
  select * from limiar_private.preview_invite(p_code)
$$;
create function public.accept_invite(p_code uuid)
returns table (campaign_id uuid, already_member boolean)
language sql security invoker set search_path = '' as $$
  select * from limiar_private.accept_invite(p_code)
$$;
create function public.remove_member(p_campaign_id uuid, p_user_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select limiar_private.remove_member(p_campaign_id, p_user_id)
$$;
create function public.link_character(p_campaign_id uuid, p_character_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select limiar_private.link_character(p_campaign_id, p_character_id)
$$;

revoke all on all functions in schema limiar_private from public, anon, authenticated;
grant execute on function limiar_private.my_campaigns(), limiar_private.create_campaign(text,text),
  limiar_private.manage_invite(uuid,boolean), limiar_private.preview_invite(uuid),
  limiar_private.accept_invite(uuid), limiar_private.remove_member(uuid,uuid),
  limiar_private.link_character(uuid,uuid) to authenticated;
revoke all on function public.create_campaign(text,text), public.get_invite(uuid),
  public.regenerate_invite(uuid), public.preview_invite(uuid), public.accept_invite(uuid),
  public.remove_member(uuid,uuid), public.link_character(uuid,uuid) from public, anon, authenticated;
grant execute on function public.create_campaign(text,text), public.get_invite(uuid),
  public.regenerate_invite(uuid), public.preview_invite(uuid), public.accept_invite(uuid),
  public.remove_member(uuid,uuid), public.link_character(uuid,uuid) to authenticated;
commit;
