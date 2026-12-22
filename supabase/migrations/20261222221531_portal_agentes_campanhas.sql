-- Atualização aditiva. As fichas e campanhas mantêm seus IDs e o conteúdo original.
begin;
-- A escrita inclui o dono esperado. Se a sessão trocar de conta, o RLS rejeita a operação.
grant insert(owner_id) on public.characters to authenticated;
alter table public.characters add column updated_at timestamptz;
update public.characters set updated_at = created_at;
alter table public.characters alter column updated_at set default now(), alter column updated_at set not null;
alter table public.campaigns
  add column settings jsonb not null default '{}' check (jsonb_typeof(settings)='object' and octet_length(settings::text)<=1400000),
  add column notes text not null default '' check (length(notes)<=30000),
  add column diary text not null default '' check (length(diary)<=30000),
  add column activity text not null default 'Campanha criada',
  add column updated_at timestamptz not null default now(),
  add column changes jsonb not null default '[]',
  add column draft_key uuid;
create unique index campaign_creation_key on public.campaigns(gm_id,draft_key) where draft_key is not null;

create table public.campaign_agents (
  campaign_id uuid not null, user_id uuid not null, character_id uuid not null,
  pending boolean not null default false, linked_at timestamptz not null default now(),
  primary key (campaign_id,character_id),
  foreign key (campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade,
  foreign key (character_id,user_id) references public.characters(id,owner_id) on delete cascade
);
create index agents_by_owner on public.campaign_agents(user_id,campaign_id);
create index agents_by_character on public.campaign_agents(character_id,user_id);
create index agents_by_member on public.campaign_agents(campaign_id,user_id);
insert into public.campaign_agents(campaign_id,user_id,character_id,linked_at)
  select campaign_id,user_id,character_id,joined_at from public.campaign_members where character_id is not null;

-- Um pedido não confere acesso à campanha. Preferências e ameaças não são dados do elenco.
create table limiar_private.requests (
  campaign_id uuid references public.campaigns(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  sent_at timestamptz not null default now(), primary key(campaign_id,user_id)
);
create index requests_user on limiar_private.requests(user_id);
create table limiar_private.preferences (
  campaign_id uuid, user_id uuid, favorite boolean not null default false, archived boolean not null default false,
  primary key(campaign_id,user_id),
  foreign key (campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade
);
create table limiar_private.threats (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name text not null check(length(btrim(name)) between 1 and 100), details text not null check(length(details)<=12000)
);
create index threats_campaign on limiar_private.threats(campaign_id);
create table public.campaign_drafts (
  owner_id uuid primary key default auth.uid() references public.users(id) on delete cascade,
  content jsonb not null check (jsonb_typeof(content)='object' and octet_length(content::text)<=1500000)
);
alter table public.campaign_agents enable row level security;
alter table public.campaign_drafts enable row level security;
alter table limiar_private.requests enable row level security;
alter table limiar_private.preferences enable row level security;
alter table limiar_private.threats enable row level security;
revoke all on public.campaign_agents,public.campaign_drafts,limiar_private.requests,limiar_private.preferences,limiar_private.threats from public,anon,authenticated;
grant select on public.campaign_agents to authenticated;
grant select,insert,update,delete on public.campaign_drafts to authenticated;
create policy my_draft on public.campaign_drafts for all to authenticated
  using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create table public.character_drafts (
  owner_id uuid primary key default auth.uid() references public.users(id) on delete cascade,
  content jsonb not null check (jsonb_typeof(content)='object' and octet_length(content::text)<=1600000)
);
alter table public.character_drafts enable row level security;
revoke all on public.character_drafts from public,anon,authenticated;
grant select,insert,update,delete on public.character_drafts to authenticated;
create policy my_character_draft on public.character_drafts for all to authenticated
  using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy own_or_gm_link on public.campaign_agents for select to authenticated
  using (user_id=(select auth.uid()) or campaign_id in (select id from public.campaigns where gm_id=(select auth.uid())));
alter policy own_or_linked_gm on public.characters using (
  owner_id=(select auth.uid()) or exists(
    select 1 from public.campaign_agents a join public.campaigns c on a.campaign_id=c.id
    where a.character_id=characters.id and not a.pending and c.gm_id=(select auth.uid())
  )
);

create function limiar_private.touch_sheet() returns trigger
language plpgsql set search_path='' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
create trigger sheet_changed before update on public.characters for each row execute function limiar_private.touch_sheet();

-- Registro curto, sem nomes de agentes, códigos nem conteúdo privado.
create function limiar_private.activity_log() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.invite_code is distinct from old.invite_code then
    new.activity := 'Convite renovado';
    new.updated_at := clock_timestamp();
  end if;
  new.changes := jsonb_build_array(jsonb_build_object('at',new.updated_at,'title',new.activity)) || (old.changes - 5);
  return new;
end $$;
create trigger campaign_changed before update on public.campaigns for each row execute function limiar_private.activity_log();

create function limiar_private.save_campaign(p_id uuid, p_doc jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  opts jsonb := p_doc->'settings';
  cid uuid := p_id;
  k text;
  request_id uuid := (p_doc->>'key')::uuid;
  capacity int;
  slots int;
begin
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_id is not null then
    perform 1 from public.campaigns where id=p_id and gm_id=actor for update;
    if not found then raise exception 'GM_REQUIRED'; end if;
  end if;
  if jsonb_typeof(opts) is distinct from 'object' or coalesce(length(btrim(p_doc->>'name')),0) not between 1 and 100
    or length(p_doc->>'description')>2000 or length(opts->>'subtitle')>140 or length(opts->>'synopsis')>1200
    or length(opts->>'rules')>8000 or coalesce(opts->>'resource','') not in ('PE','PD') then raise exception 'BAD_SETTINGS'; end if;
  foreach k in array array['players','slots','level','nex','maxNex','opacity','dark','blur','x','y','zoom'] loop
    if jsonb_typeof(opts->k) is distinct from 'number' or (opts->>k) !~ '^[0-9]{1,3}$' then raise exception 'BAD_SETTINGS'; end if;
  end loop;
  foreach k in array array['manualPlayers','manualAgents','multiple','publicInfo'] loop
    if jsonb_typeof(opts->k) is distinct from 'boolean' then raise exception 'BAD_SETTINGS'; end if;
  end loop;
  foreach k in array array['primary','secondary'] loop
    if coalesce(opts->>k,'') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'BAD_SETTINGS'; end if;
  end loop;
  foreach k in array array['cover','wall','icon'] loop
    if coalesce(opts->>k,'')<>'' and (left(opts->>k,23)<>'data:image/webp;base64,' or
       length(opts->>k)>case when k='icon' then 80000 else 650000 end) then raise exception 'BAD_SETTINGS'; end if;
  end loop;
  capacity := (opts->>'players')::int;
  slots := case when (opts->>'multiple')::boolean then (opts->>'slots')::int else 1 end;
  if capacity not between 1 and 100 or (opts->>'slots')::int not between 1 and 10
    or (opts->>'level')::int not between 1 and 99 or (opts->>'nex')::int>(opts->>'maxNex')::int
    or greatest((opts->>'maxNex')::int,(opts->>'x')::int,(opts->>'y')::int,(opts->>'opacity')::int,(opts->>'dark')::int)>100
    or (opts->>'zoom')::int not between 100 and 250 or (opts->>'blur')::int>24 then raise exception 'BAD_SETTINGS'; end if;
  if cid is null then
    if request_id is null then raise exception 'BAD_SETTINGS'; end if;
    perform pg_advisory_xact_lock(hashtext(actor::text),hashtext(request_id::text));
    select id into cid from public.campaigns where gm_id=actor and draft_key=request_id;
    if found then return cid; end if;
    cid := limiar_private.create_campaign(p_doc->>'name',p_doc->>'description');
    delete from public.campaign_drafts where owner_id=actor and content->>'key'=request_id::text;
  else
    if (select count(*) from public.campaign_members where campaign_id=cid and role='player')>capacity
      or exists(select from public.campaign_agents where campaign_id=cid group by user_id having count(*)>slots)
      then raise exception 'LIMIT_CONFLICT'; end if;
  end if;
  update public.campaigns set name=btrim(p_doc->>'name'), description=coalesce(p_doc->>'description',''),
    settings=opts, draft_key=coalesce(draft_key,request_id), updated_at=clock_timestamp(),
    activity=case when p_id is null then 'Campanha criada' else 'Configurações atualizadas' end where id=cid;
  return cid;
end $$;

create or replace function limiar_private.preview_invite(p_code uuid)
returns table(name text, description text, gm_name text)
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return query select c.name, case when c.settings->>'publicInfo'='false' then '' else c.description end,u.display_name
    from public.campaigns c join public.users u on c.gm_id=u.id
    where c.invite_code=p_code and c.invite_expires_at>statement_timestamp();
  if not found then raise exception 'INVITE_UNAVAILABLE'; end if;
end $$;

create or replace function limiar_private.accept_invite(p_code uuid)
returns table (campaign_id uuid, already_member boolean)
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  c public.campaigns;
begin
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into c from public.campaigns where invite_code=p_code for update;
  if not found or c.invite_expires_at<=clock_timestamp() then raise exception 'INVITE_UNAVAILABLE'; end if;
  if exists(select from public.campaign_members m where m.campaign_id=c.id and m.user_id=actor) then
    return query select c.id,true; return;
  end if;
  if (select count(*) from public.campaign_members m where m.campaign_id=c.id and role='player')>=coalesce((c.settings->>'players')::int,100)
    then raise exception 'PLAYER_LIMIT'; end if;
  if c.settings->>'manualPlayers'='true' then
    insert into limiar_private.requests(campaign_id,user_id) values(c.id,actor) on conflict do nothing;
    return query select null::uuid,false; return;
  end if;
  delete from limiar_private.requests r where r.campaign_id=c.id and r.user_id=actor;
  insert into public.campaign_members(campaign_id,user_id,role) values(c.id,actor,'player');
  update public.campaigns set updated_at=clock_timestamp(),activity='Participante entrou' where id=c.id;
  return query select c.id,false;
end $$;

-- A mesma trava serializa entrada, saída, alteração de limites e aprovações.
create function limiar_private.campaign_action(p_id uuid, p_action text, p_target uuid, p_body text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  c public.campaigns;
  master boolean;
  owner uuid;
  nex integer;
  slots int;
  approval boolean;
  message text;
begin
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into c from public.campaigns where id=p_id for update;
  if not found or not exists(select from public.campaign_members where campaign_id=p_id and user_id=actor)
    then raise exception 'MEMBER_REQUIRED'; end if;
  master := actor=c.gm_id;
  if p_action in ('favorite','archive') then
    insert into limiar_private.preferences(campaign_id,user_id) values(p_id,actor) on conflict do nothing;
    update limiar_private.preferences set
      favorite=case when p_action='favorite' then p_body::boolean else favorite end,
      archived=case when p_action='archive' then p_body::boolean else archived end
      where campaign_id=p_id and user_id=actor;
    return;
  end if;
  if not master and p_action not in ('link','unlink') then raise exception 'GM_REQUIRED'; end if;
  if p_action in ('link','unlink','approve_agent') then
    if p_action='unlink' then
      delete from public.campaign_agents where campaign_id=p_id and character_id=p_target and (master or user_id=actor)
        returning user_id into owner;
      if not found then raise exception 'CHARACTER_UNAVAILABLE'; end if;
      message := 'Vínculos atualizados';
    else
      select owner_id,case when data#>>'{progress,nex}' ~ '^[0-9]{1,3}$' then (data#>>'{progress,nex}')::int else 0 end
        into owner,nex from public.characters where id=p_target and (owner_id=actor or p_action='approve_agent') for share;
      if not found then raise exception 'CHARACTER_UNAVAILABLE'; end if;
      if nex>coalesce((c.settings->>'maxNex')::int,100) then raise exception 'INCOMPATIBLE'; end if;
      if p_action='approve_agent' then
        update public.campaign_agents set pending=false where campaign_id=p_id and character_id=p_target and pending;
        if not found then raise exception 'CHARACTER_UNAVAILABLE'; end if;
        message := 'Vínculo aprovado';
      else
        if exists(select from public.campaign_agents where campaign_id=p_id and character_id=p_target) then return; end if;
        slots := case when c.settings->>'multiple'='true' then (c.settings->>'slots')::int else 1 end;
        if (select count(*) from public.campaign_agents where campaign_id=p_id and user_id=actor)>=slots
          then raise exception 'AGENT_LIMIT'; end if;
        approval := not master and coalesce(c.settings->>'manualAgents'='true',false);
        insert into public.campaign_agents(campaign_id,user_id,character_id,pending) values(p_id,actor,p_target,approval);
        message := case when approval then 'Vínculo solicitado' else 'Agente vinculado' end;
      end if;
    end if;
    -- Compatibilidade com clientes que exibem um único agente por membro.
    update public.campaign_members set character_id=(select a.character_id from public.campaign_agents a
      where a.campaign_id=p_id and a.user_id=owner and not a.pending order by a.linked_at,a.character_id limit 1)
      where campaign_id=p_id and user_id=owner;
  elsif p_action in ('admit','deny') then
    delete from limiar_private.requests where campaign_id=p_id and user_id=p_target;
    if not found then raise exception 'REQUEST_GONE'; end if;
    if p_action='admit' then
      if (select count(*) from public.campaign_members where campaign_id=p_id and role='player')>=coalesce((c.settings->>'players')::int,100)
        then raise exception 'PLAYER_LIMIT'; end if;
      insert into public.campaign_members(campaign_id,user_id,role) values(p_id,p_target,'player');
    end if;
    message := 'Solicitação avaliada';
  elsif p_action in ('notes','diary') then
    if p_action='diary' then update public.campaigns set diary=p_body where id=p_id;
    else update public.campaigns set notes=p_body where id=p_id; end if;
    message := case when p_action='notes' then 'Anotações atualizadas' else 'Diário atualizado' end;
  elsif p_action='threat' then
    if p_target is null then
      insert into limiar_private.threats(campaign_id,name,details) values(p_id,p_body::jsonb->>'name',p_body::jsonb->>'details');
    else
      update limiar_private.threats set name=p_body::jsonb->>'name',details=p_body::jsonb->>'details' where id=p_target and campaign_id=p_id;
      if not found then raise exception 'REQUEST_GONE'; end if;
    end if;
    return;
  elsif p_action='delete_threat' then
    delete from limiar_private.threats where campaign_id=p_id and id=p_target;
    return;
  elsif p_action='delete' then
    delete from public.campaigns where id=p_id and gm_id=actor;
    return;
  else raise exception 'BAD_SETTINGS';
  end if;
  update public.campaigns set updated_at=clock_timestamp(),activity=message where id=p_id;
end $$;

create or replace function limiar_private.link_character(p_campaign_id uuid,p_character_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if p_character_id is null then
    select character_id into target from public.campaign_members where campaign_id=p_campaign_id and user_id=auth.uid();
    if not found then raise exception 'MEMBER_REQUIRED'; end if;
    if target is not null then perform limiar_private.campaign_action(p_campaign_id,'unlink',target,''); end if;
  else perform limiar_private.campaign_action(p_campaign_id,'link',p_character_id,''); end if;
end $$;

-- Projeção explícita. Nenhuma ficha, anotação pessoal ou código de convite na lista.
create function limiar_private.campaign_overview(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'name',c.name,'description',c.description,'created_at',c.created_at,'updated_at',c.updated_at,
    'gm_id',c.gm_id,'gm_name',u.display_name,'activity',c.activity,
    'favorite',coalesce(pref.favorite,false),'archived',coalesce(pref.archived,false),
    'settings',case when p_id is null then c.settings - 'wall' else c.settings end,
    'participants',(select count(*) from public.campaign_members m where m.campaign_id=c.id),
    'count',(select count(*) from public.campaign_agents a where a.campaign_id=c.id and not a.pending),
    'agents',coalesce((select jsonb_agg(jsonb_build_object('id',a.character_id,'user_id',a.user_id,'pending',a.pending,
      'name',ch.name,'class',left(ch.data#>>'{identity,class}',60),'nex',left(ch.data#>>'{progress,nex}',3))
      order by a.linked_at) from public.campaign_agents a join public.characters ch on ch.id=a.character_id
      where a.campaign_id=c.id and (a.user_id=me.user_id or (p_id is not null and
        (me.role='gm' or (not a.pending and coalesce(c.settings->>'publicInfo','true')='true'))))),'[]'::jsonb)
  ) || case when p_id is null then '{}'::jsonb else jsonb_build_object(
    'notes',c.notes,'diary',c.diary,'changes',c.changes,
    'members',(select jsonb_agg(jsonb_build_object('user_id',m.user_id,'role',m.role,'name',p.display_name,'joined_at',m.joined_at)
       order by m.joined_at) from public.campaign_members m join public.users p on p.id=m.user_id where m.campaign_id=c.id)
  ) end || case when p_id is null or me.role<>'gm' then '{}'::jsonb else jsonb_build_object(
    'requests',coalesce((select jsonb_agg(jsonb_build_object('user_id',r.user_id,'name',p.display_name) order by r.sent_at)
      from limiar_private.requests r join public.users p on p.id=r.user_id where r.campaign_id=c.id),'[]'::jsonb),
    'threats',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'details',t.details) order by t.name)
      from limiar_private.threats t where t.campaign_id=c.id),'[]'::jsonb),
    'expires',c.invite_expires_at
  ) end order by c.updated_at desc),'[]'::jsonb)
  from public.campaign_members me join public.campaigns c on c.id=me.campaign_id
    join public.users u on u.id=c.gm_id
    left join limiar_private.preferences pref on pref.campaign_id=c.id and pref.user_id=me.user_id
  where me.user_id=(select auth.uid()) and (p_id is null or c.id=p_id)
$$;

create function public.save_campaign(p_id uuid,p_doc jsonb) returns uuid
language sql security invoker set search_path='' as $$ select limiar_private.save_campaign(p_id,p_doc) $$;
create function public.campaign_action(p_id uuid,p_action text,p_target uuid,p_body text) returns void
language sql security invoker set search_path='' as $$ select limiar_private.campaign_action(p_id,p_action,p_target,p_body) $$;
create function public.campaign_overview(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select limiar_private.campaign_overview(p_id) $$;

revoke all on function limiar_private.activity_log(),limiar_private.touch_sheet(),limiar_private.save_campaign(uuid,jsonb),
  limiar_private.campaign_action(uuid,text,uuid,text),limiar_private.campaign_overview(uuid),
  public.save_campaign(uuid,jsonb),public.campaign_action(uuid,text,uuid,text),public.campaign_overview(uuid)
  from public,anon,authenticated;
grant execute on function limiar_private.save_campaign(uuid,jsonb),
  limiar_private.campaign_action(uuid,text,uuid,text),limiar_private.campaign_overview(uuid),
  public.save_campaign(uuid,jsonb),public.campaign_action(uuid,text,uuid,text),public.campaign_overview(uuid)
  to authenticated;
commit;
