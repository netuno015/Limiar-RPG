-- Somente notificações sem conteúdo entram no Realtime. A leitura sempre revalida o vínculo.
create table limiar_private.murals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  description text not null default '' check (length(description)<=1600),
  allow_notes boolean not null default false,
  published boolean not null default false,
  version int not null default 1,
  updated_at timestamptz not null default now(),
  unique (campaign_id,id)
);
create table limiar_private.clues (
  id uuid primary key default gen_random_uuid(),
  mural_id uuid not null references limiar_private.murals on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(body)<=8000),
  kind text not null check (kind in ('photo','document','audio','note')),
  visibility text not null check (visibility in ('secret','revealed','individual','archived')),
  x integer not null check(x between 0 and 3800),
  y integer not null check(y between 0 and 2600),
  unique (mural_id,id)
);
create table limiar_private.clue_audience (
  campaign_id uuid not null,
  mural_id uuid not null,
  clue_id uuid not null,
  user_id uuid not null,
  primary key (clue_id,user_id),
  foreign key (campaign_id,mural_id) references limiar_private.murals(campaign_id,id) on delete cascade,
  foreign key (mural_id,clue_id) references limiar_private.clues(mural_id,id) on delete cascade,
  foreign key (campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade
);
create index audience_member on limiar_private.clue_audience(campaign_id,user_id);
create index audience_board on limiar_private.clue_audience(campaign_id,mural_id);
create index audience_clue on limiar_private.clue_audience(mural_id,clue_id);
-- O arquivo tem o mesmo ciclo de vida da pista. Não há URLs públicas nem cópias no histórico.
create table limiar_private.clue_files (
  clue_id uuid primary key references limiar_private.clues on delete cascade,
  file_id uuid not null default gen_random_uuid(), mime text not null, bytes bytea not null check(octet_length(bytes) between 12 and 4194304)
);
create table limiar_private.threads (
  mural_id uuid not null,
  a uuid not null, b uuid not null, color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  primary key (mural_id,a,b), check(a<b),
  foreign key(mural_id,a) references limiar_private.clues(mural_id,id) on delete cascade,
  foreign key(mural_id,b) references limiar_private.clues(mural_id,id) on delete cascade
);
create index thread_end on limiar_private.threads(mural_id,b);
create table limiar_private.theories (
  id uuid primary key default gen_random_uuid(),
  mural_id uuid not null references limiar_private.murals on delete cascade,
  author uuid references public.users on delete set null,
  kind text not null check(kind in ('theory','note')),
  body text not null check(length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index theories_board on limiar_private.theories(mural_id,created_at);
create index theories_author on limiar_private.theories(author);
create table limiar_private.mural_history (
  id bigint generated always as identity primary key,
  mural_id uuid not null references limiar_private.murals on delete cascade,
  actor uuid references public.users on delete set null,
  action text not null,
  detail text not null,
  created_at timestamptz not null default now()
);
create index history_board on limiar_private.mural_history(mural_id,id desc);
create index history_actor on limiar_private.mural_history(actor);
do $guard$
declare t text;
begin
  foreach t in array array['murals','clues','clue_audience','clue_files','threads','theories','mural_history'] loop
    execute format('revoke all on limiar_private.%I from public, anon, authenticated',t);
    execute format('alter table limiar_private.%I enable row level security',t);
    execute format('create policy deny_direct on limiar_private.%I for all to authenticated, anon using(false) with check(false)',t);
  end loop;
end $guard$;

create table public.mural_events (
  -- As exclusões no Realtime devem carregar somente uma chave opaca.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  campaign_id uuid not null,
  revision uuid not null default gen_random_uuid(),
  presentation uuid,
  board_id uuid,
  unique(user_id,campaign_id),
  foreign key(campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade
);
revoke all on public.mural_events from public,anon,authenticated;
grant select on public.mural_events to authenticated;
alter table public.mural_events enable row level security;
create policy own_mural_event on public.mural_events for select to authenticated
  using (user_id=(select auth.uid()));
alter publication supabase_realtime add table public.mural_events;

-- Retorna o observador efetivo. Só o mestre pode simular outro membro ou a visão comum.
create function limiar_private.mural_observer(p_campaign uuid, p_viewer uuid)
returns uuid language plpgsql stable security invoker set search_path='' as $$
declare me uuid:=auth.uid(); master uuid;
begin
  select c.gm_id into master from public.campaigns c join public.campaign_members m
    on m.campaign_id=c.id and m.user_id=me where c.id=p_campaign;
  if me is null or master is null then raise exception 'mural_denied'; end if;
  if p_viewer is null then return me; end if;
  if master<>me or (p_viewer<>'00000000-0000-0000-0000-000000000000' and not exists(
    select 1 from public.campaign_members where campaign_id=p_campaign and user_id=p_viewer and role='player'
  )) then raise exception 'mural_denied'; end if;
  return p_viewer;
end $$;

create function limiar_private.clue_visible(p_clue uuid,p_visibility text,p_who uuid,p_master boolean)
returns boolean language sql stable security invoker set search_path='' as $$
  select p_master or p_visibility='revealed' or (p_visibility='individual' and exists(
    select 1 from limiar_private.clue_audience where clue_id=p_clue and user_id=p_who
  ))
$$;

create function limiar_private.mural_read(p_campaign uuid,p_board uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=limiar_private.mural_observer(p_campaign,p_viewer);
  master boolean:=(select gm_id=who from public.campaigns where id=p_campaign);
  board limiar_private.murals;
  result jsonb;
begin
  if p_board is null then
    select jsonb_build_object('boards',coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'name',m.name,'description',m.description,'published',m.published,'allow_notes',m.allow_notes,
      'count',(select count(*) from limiar_private.clues c where c.mural_id=m.id and c.visibility<>'archived'
        and limiar_private.clue_visible(c.id,c.visibility,who,master))
    ) order by case when master then m.updated_at end desc,m.name,m.id),'[]'::jsonb)) into result
    from limiar_private.murals m where m.campaign_id=p_campaign and (master or m.published);
    return result;
  end if;
  select * into board from limiar_private.murals where id=p_board and campaign_id=p_campaign;
  if not found or (not board.published and not master and p_viewer is null) then raise exception 'mural_denied'; end if;
  with visible as materialized (
    select c.* from limiar_private.clues c where c.mural_id=p_board
    and limiar_private.clue_visible(c.id,c.visibility,who,master)
  )
  select jsonb_build_object(
    'id',board.id,'name',board.name,'description',board.description,'allow_notes',board.allow_notes,
    'published',board.published,'master',master,'version',case when master then board.version end,
    'players',case when master then coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',u.display_name) order by u.display_name,m.user_id)
      from public.campaign_members m join public.users u on u.id=m.user_id where m.campaign_id=p_campaign and m.role='player'),'[]') else '[]'::jsonb end,
    'clues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'title',v.title,'body',v.body,
        'x',v.x,'y',v.y,'kind',v.kind,'mime',f.mime,'file_id',f.file_id,
        'visibility',case when master then v.visibility else 'revealed' end,
        'audience',case when master then coalesce((select jsonb_agg(a.user_id) from limiar_private.clue_audience a where a.clue_id=v.id),'[]') else '[]'::jsonb end)
        order by v.id) from visible v left join limiar_private.clue_files f on f.clue_id=v.id),'[]'),
    'threads',coalesce((select jsonb_agg(jsonb_build_object('a',t.a,'b',t.b,'color',t.color))
        from limiar_private.threads t join visible v on v.id=t.a join visible w on w.id=t.b where t.mural_id=p_board),'[]'),
    'notes',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'name',coalesce(u.display_name,'Ex-participante'),
        'kind',n.kind,'body',n.body,'mine',n.author=who,'at',n.created_at) order by n.created_at desc)
        from limiar_private.theories n left join public.users u on u.id=n.author where n.mural_id=p_board),'[]'),
    'history',case when master then coalesce((select jsonb_agg(to_jsonb(h)) from (
        select l.action,l.detail,l.created_at as at,coalesce(u.display_name,'Ex-participante') as name
        from limiar_private.mural_history l left join public.users u on u.id=l.actor
        where l.mural_id=p_board order by l.id desc limit 100
      ) h),'[]') else '[]'::jsonb end
  ) into result;
  return result;
end $$;

create function limiar_private.mural_file(p_campaign uuid,p_board uuid,p_clue uuid,p_viewer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=limiar_private.mural_observer(p_campaign,p_viewer);
  master boolean:=(select gm_id=who from public.campaigns where id=p_campaign);
  result jsonb;
begin
  select jsonb_build_object('mime',f.mime,'content',encode(f.bytes,'base64')) into result
  from limiar_private.clue_files f join limiar_private.clues c on f.clue_id=c.id
  join limiar_private.murals b on b.id=c.mural_id
  where b.campaign_id=p_campaign and b.id=p_board and c.id=p_clue and (b.published or master or p_viewer is not null)
    and limiar_private.clue_visible(c.id,c.visibility,who,master);
  if result is null then raise exception 'mural_denied'; end if;
  return result;
end $$;

create function limiar_private.mural_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  master boolean;
  board limiar_private.murals;
  clue limiar_private.clues;
  old_state text;
  old_viewers uuid[];
  other_clue limiar_private.clues;
  target uuid;
  a_id uuid; b_id uuid;
  who uuid;
  note text;
  detail text;
  filedata bytea; mime text; head text;
  old_published boolean;
  player_action boolean:=p_action in ('note','remove_note');
  present_id uuid;
begin
  if me is null or p_action is null or jsonb_typeof(p_data) is distinct from 'object'
      or octet_length(p_data::text)>5700000 then raise exception 'mural_invalid'; end if;
  -- Ordem fixa de bloqueio para editar a ficha de acesso e o mural sem perder alterações.
  select c.gm_id=me into master from public.campaigns c join public.campaign_members m
      on m.campaign_id=c.id and m.user_id=me
      where c.id=p_campaign for update of c;
  if master is null or (not master and not player_action) then raise exception 'mural_denied'; end if;
  if p_action='create' then
    if (select count(*) from limiar_private.murals where campaign_id=p_campaign)>=30 then raise exception 'mural_limit'; end if;
    insert into limiar_private.murals(campaign_id,name,description,allow_notes)
      values (p_campaign,btrim(p_data->>'name'),coalesce(p_data->>'description',''),coalesce((p_data->>'allow_notes')::boolean,false))
      returning * into board;
    detail:=board.name;
  else
    select * into board from limiar_private.murals where id=p_board and campaign_id=p_campaign for update;
    if not found or (not master and not board.published) then raise exception 'mural_denied'; end if;
    if not player_action and board.version is distinct from p_version then raise exception 'mural_conflict'; end if;
    old_published:=board.published;
    if p_action='edit' then
      update limiar_private.murals set name=btrim(p_data->>'name'),description=p_data->>'description',
        allow_notes=(p_data->>'allow_notes')::boolean,published=(p_data->>'published')::boolean
        where id=p_board returning * into board;
      detail:=board.name||case when board.published then ' · Publicado' else ' · Rascunho' end||
        case when board.allow_notes then ' · Escrita liberada' else ' · Escrita restrita' end;
    elsif p_action='present' then
      update limiar_private.murals set published=true where id=p_board returning * into board;
      present_id:=gen_random_uuid();
      detail:=board.name;
    elsif p_action in ('clue','move','visibility') then
      target:=(p_data->>'id')::uuid;
      if target is not null then
        select * into clue from limiar_private.clues where id=target and mural_id=p_board;
        if not found then raise exception 'mural_invalid'; end if;
        old_state:=clue.visibility;
        old_viewers:=array(select user_id from limiar_private.clue_audience where clue_id=target);
      elsif p_action<>'clue' then raise exception 'mural_invalid';
      else
        if (select count(*) from limiar_private.clues where mural_id=p_board)>=150 then raise exception 'mural_limit'; end if;
        clue.id:=gen_random_uuid();
        clue.mural_id:=p_board;
        clue.visibility:='secret';
      end if;
      if p_action='move' or target is null then
        clue.x:=(p_data->>'x')::integer;
        clue.y:=(p_data->>'y')::integer;
      end if;
      if p_action='clue' then
        clue.title:=btrim(p_data->>'title');
        clue.body:=coalesce(p_data->>'body','');
        if target is null then clue.kind:=p_data->>'kind'; end if;
      end if;
      if p_action<>'move' then clue.visibility:=coalesce(p_data->>'visibility',clue.visibility); end if;
      if target is null then
        insert into limiar_private.clues select clue.*;
      else
        update limiar_private.clues set title=clue.title,body=clue.body,visibility=clue.visibility,x=clue.x,y=clue.y
          where id=clue.id and mural_id=p_board;
      end if;
      if p_action<>'move' then
        delete from limiar_private.clue_audience where clue_id=clue.id;
        if clue.visibility='individual' then
          if jsonb_typeof(p_data->'audience') is distinct from 'array' or jsonb_array_length(p_data->'audience') not between 1 and 100
            then raise exception 'mural_audience'; end if;
          for who in select distinct v::uuid from jsonb_array_elements_text(p_data->'audience') v loop
            if not exists(select 1 from public.campaign_members m where m.campaign_id=p_campaign and m.user_id=who and m.role='player')
              then raise exception 'mural_audience'; end if;
            insert into limiar_private.clue_audience values(p_campaign,p_board,clue.id,who);
          end loop;
        end if;
      end if;
      if p_action='clue' and (p_data ? 'content' or (target is null and clue.kind in ('audio','photo'))) then
        mime:=p_data->>'mime';
        filedata:=decode(p_data->>'content','base64');
        head:=encode(substring(filedata from 1 for 12),'hex');
        if filedata is null or octet_length(filedata) not between 12 and 4194304 or not coalesce((
          (clue.kind in ('photo','document') and (
            (mime='image/jpeg' and head like 'ffd8ff%') or (mime='image/png' and head like '89504e470d0a1a0a%')
            or (mime='image/webp' and head like '52494646________57454250')))
          or (clue.kind='document' and mime='application/pdf' and head like '255044462d%')
          or (clue.kind='audio' and (
            (mime='audio/mpeg' and (head like '494433%' or head ~ '^ff[ef][ab32]'))
            or (mime='audio/wav' and head like '52494646________57415645')
            or (mime='audio/ogg' and head like '4f676753%')
            or (mime='audio/mp4' and head like '________66747970%')
            or (mime='audio/webm' and head like '1a45dfa3%')))
        ),false) then raise exception 'mural_file'; end if;
        if (select coalesce(sum(octet_length(f.bytes)),0) from limiar_private.clue_files f
          join limiar_private.clues c on c.id=f.clue_id join limiar_private.murals b on b.id=c.mural_id
          where b.campaign_id=p_campaign and c.id<>clue.id)+octet_length(filedata)>25165824
          then raise exception 'mural_storage_limit'; end if;
        insert into limiar_private.clue_files(clue_id,mime,bytes) values(clue.id,mime,filedata)
          on conflict(clue_id) do update set bytes=excluded.bytes,mime=excluded.mime,file_id=excluded.file_id;
      end if;
      detail:=clue.title||' · '||case when p_action='move' then format('(%s, %s)',clue.x,clue.y)
        else (case clue.visibility when 'archived' then 'Arquivada' when 'revealed' then 'Revelada' when 'individual' then 'Individual' else 'Secreta' end) end;
    elsif p_action in ('connect','disconnect') then
      a_id:=least((p_data->>'a')::uuid,(p_data->>'b')::uuid);
      b_id:=greatest((p_data->>'a')::uuid,(p_data->>'b')::uuid);
      select a.title||' ↔ '||b.title into detail from limiar_private.clues a join limiar_private.clues b on a.mural_id=b.mural_id
        where a.id=a_id and b.id=b_id and a_id<>b_id and a.mural_id=p_board;
      if detail is null then raise exception 'mural_invalid'; end if;
      select * into clue from limiar_private.clues where id=a_id;
      select * into other_clue from limiar_private.clues where id=b_id;
      if p_action='connect' then
        if (select count(*) from limiar_private.threads where mural_id=p_board)>=500 then raise exception 'mural_limit'; end if;
        insert into limiar_private.threads values(p_board,a_id,b_id,p_data->>'color')
          on conflict(mural_id,a,b) do update set color=excluded.color;
        detail:=detail||' · '||(p_data->>'color');
      else
        delete from limiar_private.threads where mural_id=p_board and a=a_id and b=b_id;
        if not found then raise exception 'mural_invalid'; end if;
      end if;
    elsif p_action='note' then
      if not master and not board.allow_notes then raise exception 'mural_denied'; end if;
      if (select count(*) from limiar_private.theories where mural_id=p_board)>=250
        or (select count(*) from limiar_private.mural_history where mural_id=p_board and actor=me and action='note' and created_at>now()-interval '1 minute')>=12
        then raise exception 'mural_limit'; end if;
      note:=btrim(p_data->>'body');
      insert into limiar_private.theories(mural_id,author,kind,body) values(p_board,me,p_data->>'kind',note);
      detail:=left(note,120);
    elsif p_action='remove_note' then
      delete from limiar_private.theories where mural_id=p_board and id=(p_data->>'id')::uuid and (author=me or master)
        returning left(body,120) into detail;
      if not found then raise exception 'mural_denied'; end if;
    else raise exception 'mural_invalid'; end if;
    update limiar_private.murals set updated_at=now(),version=version+case when player_action then 0 else 1 end
      where id=p_board returning * into board;
  end if;
  insert into limiar_private.mural_history(mural_id,actor,action,detail) values(board.id,me,p_action,detail);
  -- Uma edição privada não notifica jogadores. A retirada de uma pista visível também precisa atualizar a tela.
  insert into public.mural_events as e(user_id,campaign_id,presentation,board_id)
    select m.user_id,m.campaign_id,case when m.role='player' then present_id end,
      case when m.role='player' and present_id is not null then board.id end
    from public.campaign_members m where m.campaign_id=p_campaign and (
      m.role='gm' or ((board.published or old_published) and (
        p_action not in ('clue','move','visibility','connect','disconnect') or old_state='revealed'
        or m.user_id=any(old_viewers)
        or (limiar_private.clue_visible(clue.id,clue.visibility,m.user_id,false)
          and (other_clue.id is null or limiar_private.clue_visible(other_clue.id,other_clue.visibility,m.user_id,false))))))
    on conflict(user_id,campaign_id) do update set revision=gen_random_uuid(),
      presentation=coalesce(excluded.presentation,e.presentation), board_id=coalesce(excluded.board_id,e.board_id);
  return jsonb_build_object('id',board.id,'version',board.version);
end $$;

-- A API exposta é invocadora. As quatro operações privadas conferem auth.uid() e o vínculo no banco.
create function public.mural_read(p_campaign uuid,p_board uuid default null,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.mural_read(p_campaign,p_board,p_viewer)
$$;
create function public.mural_file(p_campaign uuid,p_board uuid,p_clue uuid,p_viewer uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select limiar_private.mural_file(p_campaign,p_board,p_clue,p_viewer)
$$;
create function public.mural_write(p_campaign uuid,p_board uuid,p_version int,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select limiar_private.mural_write(p_campaign,p_board,p_version,p_action,p_data)
$$;
revoke all on function limiar_private.clue_visible(uuid,text,uuid,boolean),limiar_private.mural_observer(uuid,uuid)
  from public,anon,authenticated;
revoke all on function limiar_private.mural_read(uuid,uuid,uuid),limiar_private.mural_file(uuid,uuid,uuid,uuid),
  limiar_private.mural_write(uuid,uuid,int,text,jsonb),public.mural_read(uuid,uuid,uuid),public.mural_file(uuid,uuid,uuid,uuid),
  public.mural_write(uuid,uuid,int,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.mural_read(uuid,uuid,uuid),limiar_private.mural_file(uuid,uuid,uuid,uuid),
  limiar_private.mural_write(uuid,uuid,int,text,jsonb),public.mural_read(uuid,uuid,uuid),public.mural_file(uuid,uuid,uuid,uuid),
  public.mural_write(uuid,uuid,int,text,jsonb) to authenticated;
