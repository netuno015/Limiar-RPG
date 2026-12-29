-- Nenhum conteúdo do caderno ou de uma troca privada é publicado no Realtime.
alter table limiar_private.murals add column allow_player_clues boolean not null default false;
create table limiar_private.investigation (
  id uuid primary key default gen_random_uuid(),
  board uuid not null references limiar_private.murals on delete cascade,
  author uuid not null references public.users on delete cascade,
  kind text not null check(kind in ('journal','secret','favorite','thread','goal','comment','found','deduction','suspect','vote','reply','evidence')),
  body text not null default '' check(length(body)<=4000),
  refs uuid[] not null default '{}', target uuid, color text check(color ~ '^#[0-9a-fA-F]{6}$'),
  agent uuid references public.characters on delete cascade,
  recipient uuid references public.characters on delete cascade,
  audience uuid[], choice smallint not null default 0 check(choice in (-1,0,1)),
  done boolean not null default false, enabled boolean not null default true,
  revision int not null default 1, board_version int, created_at timestamptz not null default now(),
  mime text, attachment bytea check(octet_length(attachment) between 12 and 1048576)
);
create index investigation_board on limiar_private.investigation(board,created_at);
create index investigation_actor on limiar_private.investigation(author,board);
create index investigation_agent on limiar_private.investigation(agent);
create index investigation_recipient on limiar_private.investigation(recipient);
create index investigation_target on limiar_private.investigation(board,target) where target is not null;
create unique index investigation_vote on limiar_private.investigation(board,target,author) where kind='vote';
create unique index investigation_star on limiar_private.investigation(board,author,(refs[1])) where kind='favorite' and enabled;
create unique index investigation_find on limiar_private.investigation(board,author,(refs[1])) where kind='found' and enabled;
create table limiar_private.theory_show (
  board uuid primary key references limiar_private.murals on delete cascade,
  target uuid not null, token uuid not null default gen_random_uuid(), sent_at timestamptz not null default now()
);
revoke all on limiar_private.investigation,limiar_private.theory_show from public,anon,authenticated;
alter table limiar_private.investigation enable row level security;
alter table limiar_private.theory_show enable row level security;
create policy deny_direct on limiar_private.investigation for all to anon,authenticated using(false) with check(false);
create policy deny_direct on limiar_private.theory_show for all to anon,authenticated using(false) with check(false);

-- Revalidar os dois agentes e cada pista também nas leituras e downloads.
create function limiar_private.investigation_visible(b uuid,me uuid)
returns setof limiar_private.investigation language sql stable security invoker set search_path='' as $$
  with roster as materialized (
    select a.character_id as id,a.user_id as uid from public.campaign_agents a
    join limiar_private.murals m on m.campaign_id=a.campaign_id
    where m.id=b and not a.pending
  ), visible as materialized (
    select c.id from limiar_private.clues c where c.mural_id=b and
      limiar_private.clue_visible(c.id,c.visibility,me,false)
  )
  select i.* from limiar_private.investigation i
  left join roster src on src.id=i.agent and src.uid=i.author
  left join roster dst on dst.id=i.recipient
  where i.board=b and i.enabled
    and case i.kind
      when 'journal' then src.uid=me
      when 'secret' then src.uid is not null and dst.uid is not null and me in (src.uid,dst.uid)
      when 'favorite' then i.author=me
      else i.audience is null or me=any(i.audience) end
    and not exists(select from unnest(i.refs) r where not exists(select from visible v where v.id=r))
    and (i.kind not in ('vote','reply') or exists(
      select from limiar_private.investigation t where t.id=i.target and t.board=b and t.enabled and t.kind in ('deduction','suspect')
    ) or exists(select from limiar_private.theories t where t.id=i.target and t.mural_id=b and t.kind='theory'))
$$;
revoke all on function limiar_private.investigation_visible(uuid,uuid) from public,anon,authenticated;

-- Qualquer edição posterior do mestre impede que um desfazer ou refazer
-- do jogador volte a publicar aquela pista. Outras pistas são independentes.
create function limiar_private.invalidate_evidence_undo() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update limiar_private.investigation set board_version=null
    where board=new.mural_id and kind='evidence' and refs[1]=new.id;
  return null;
end $$;
revoke all on function limiar_private.invalidate_evidence_undo() from public,anon,authenticated;
create trigger invalidate_evidence_undo after update on limiar_private.clues
  for each row execute function limiar_private.invalidate_evidence_undo();

-- Reconsultar apenas os dois lados de uma conversa quando um vínculo é revogado.
create function limiar_private.invalidate_agent_access() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.mural_events ev set revision=gen_random_uuid()
  where ev.campaign_id=old.campaign_id and (
    ev.user_id=old.user_id or exists(
      select from limiar_private.investigation i
      join limiar_private.murals m on m.id=i.board and m.campaign_id=old.campaign_id
      join public.characters ch on ch.id=i.recipient
      where i.kind='secret' and i.enabled and old.character_id in (i.agent,i.recipient)
        and ev.user_id in (i.author,ch.owner_id)
    ));
  return null;
end $$;
revoke all on function limiar_private.invalidate_agent_access() from public,anon,authenticated;
create trigger invalidate_agent_access after delete or update of pending on public.campaign_agents
  for each row execute function limiar_private.invalidate_agent_access();

create function limiar_private.mural_workspace(p_campaign uuid,p_board uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=limiar_private.mural_observer(p_campaign,null);
  gm boolean; open_roster boolean; m limiar_private.murals;
  rowdata limiar_private.investigation; parent limiar_private.investigation;
  source_id uuid; dest_id uuid; dest_user uuid; target_id uuid;
  refs uuid[]:='{}'; audience uuid[]; txt text; cid uuid; rev int;
  filedata bytea; mime_type text; head text; val int; result jsonb;
  inverse jsonb; token uuid; c limiar_private.clues; key_id uuid; k text:=p_action;
begin
  if p_action is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>5700000
    then raise exception 'mural_invalid'; end if;
  if p_action not in ('read','download') then
    perform 1 from public.campaigns where id=p_campaign for update;
    perform 1 from limiar_private.murals where id=p_board and campaign_id=p_campaign for update;
  end if;
  select x.gm_id=me, coalesce(x.settings->>'publicInfo','true')='true' into gm,open_roster
    from public.campaigns x join public.campaign_members cm on cm.campaign_id=x.id and cm.user_id=me where x.id=p_campaign;
  select * into m from limiar_private.murals where id=p_board and campaign_id=p_campaign;
  if not found or gm is null or (not gm and not m.published) then raise exception 'mural_denied'; end if;

  if p_action='read' then
    with visible as materialized (select * from limiar_private.investigation_visible(p_board,me))
    select jsonb_build_object(
      'allow_clues',m.allow_player_clues,
      'team',coalesce((select jsonb_agg(jsonb_build_object('id',a.character_id,'name',ch.name,'owner',u.display_name,
        'mine',a.user_id=me) order by ch.name,a.character_id)
        from public.campaign_agents a join public.characters ch on ch.id=a.character_id
        join public.users u on u.id=a.user_id join public.campaign_members cm on cm.user_id=a.user_id and cm.campaign_id=a.campaign_id
        where a.campaign_id=p_campaign and not a.pending and (a.user_id=me or (open_roster and cm.role='player'))),'[]'),
      'common',coalesce((select jsonb_agg(id) from limiar_private.clues where mural_id=p_board and visibility='revealed'),'[]'),
      'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'body',i.body,'at',i.created_at,
        'name',u.display_name,'mine',i.author=me,'refs',i.refs,'target',i.target,'agent',i.agent,'recipient',i.recipient,
        'done',i.done,'choice',i.choice,'color',i.color,'revision',i.revision,'mime',i.mime)
        order by i.created_at desc,i.id) from visible i join public.users u on u.id=i.author
        where i.kind<>'vote' or i.author=me),'[]'),
      'votes',coalesce((select jsonb_object_agg(v.target,jsonb_build_object('yes',v.y,'no',v.n)) from (
        select target,count(*) filter(where choice=1) y,count(*) filter(where choice=-1) n
        from visible where kind='vote' group by target) v),'{}'),
      'presentation',(select jsonb_build_object('token',s.token,'target',s.target) from limiar_private.theory_show s
        where s.board=p_board and (exists(select from visible i where i.id=s.target and i.kind='deduction')
        or exists(select from limiar_private.theories t where t.mural_id=p_board and t.id=s.target and t.kind='theory')))
    ) into result;
    return result;
  end if;
  key_id:=(p_data->>'id')::uuid;
  if p_action='download' then
    select * into rowdata from limiar_private.investigation_visible(p_board,me) where id=key_id and kind='secret' and attachment is not null;
    if not found then raise exception 'mural_denied'; end if;
    return jsonb_build_object('content',encode(rowdata.attachment,'base64'),'mime',rowdata.mime);
  end if;
  if p_action='publication' then
    refs:=array(select id from limiar_private.theories where mural_id=p_board);
    perform limiar_private.mural_write(p_campaign,p_board,m.version,'note',p_data);
    select id into strict key_id from limiar_private.theories
      where mural_id=p_board and author=me and id<>all(refs);
    return jsonb_build_object('id',key_id,'inverse',jsonb_build_object('id',key_id,'action','unpublish'));
  elsif p_action='unpublish' then
    select jsonb_build_object('action','publication','kind',t.kind,'body',t.body) into inverse
      from limiar_private.theories t where t.id=key_id and t.mural_id=p_board and t.author=me;
    if not found then raise exception 'mural_denied'; end if;
    if exists(select from limiar_private.investigation i where i.board=p_board and i.target=key_id and i.enabled
      and (i.kind='reply' or i.choice<>0)) then raise exception 'mural_conflict'; end if;
    perform limiar_private.mural_write(p_campaign,p_board,m.version,'remove_note',jsonb_build_object('id',key_id));
    return jsonb_build_object('inverse',inverse);
  elsif p_action='permission' then
    if not gm then raise exception 'mural_denied'; end if;
    update limiar_private.murals set allow_player_clues=(p_data->>'value')::boolean where id=p_board;
  else
    txt:=btrim(coalesce(p_data->>'body',''));
    if length(txt)>4000 then raise exception 'mural_invalid'; end if;
    if p_action in ('toggle','complete','edit_journal') then
      select * into rowdata from limiar_private.investigation where id=key_id and board=p_board
        and (author=me or (p_action='complete' and kind='goal' and enabled));
      if not found then raise exception 'mural_denied'; end if;
      if rowdata.revision is distinct from (p_data->>'revision')::int then raise exception 'mural_conflict'; end if;
      k:=rowdata.kind; refs:=rowdata.refs; source_id:=rowdata.agent;dest_id:=rowdata.recipient;audience:=rowdata.audience;
      if p_action='complete' and k<>'goal' or p_action='edit_journal' and k<>'journal' or k='vote' then raise exception 'mural_invalid'; end if;
    else
      if p_data ? 'refs' then
        if jsonb_typeof(p_data->'refs')<>'array' or jsonb_array_length(p_data->'refs')>12 then raise exception 'mural_invalid'; end if;
        refs:=array(select distinct v::uuid from jsonb_array_elements_text(p_data->'refs') v where v is not null);
      end if;
      if k in ('journal','secret') then source_id:=(p_data->>'agent')::uuid; end if;
      if k='secret' then dest_id:=(p_data->>'recipient')::uuid; end if;
    end if;
    if k='evidence' then
      if not gm and not m.allow_player_clues then raise exception 'mural_denied'; end if;
    elsif k not in ('journal','favorite','secret') and not gm and not m.allow_notes then raise exception 'mural_denied'; end if;
    if k in ('journal','secret') then
      perform 1 from public.campaign_agents a where a.campaign_id=p_campaign and a.character_id=source_id and a.user_id=me and not a.pending;
      if not found then raise exception 'mural_denied'; end if;
      if k='secret' then
        select a.user_id into dest_user from public.campaign_agents a join public.campaign_members cm
          using(campaign_id,user_id) where a.campaign_id=p_campaign and a.character_id=dest_id
          and not a.pending and cm.role='player' and a.user_id<>me;
        if dest_user is null or gm or not open_roster then raise exception 'mural_denied'; end if;
      end if;
    end if;
    if k in ('reply','vote','present') then
      target_id:=case when p_action='toggle' then rowdata.target else (p_data->>'target')::uuid end;
      select * into parent from limiar_private.investigation_visible(p_board,me)
        where id=target_id and kind in ('deduction','suspect');
      if found then
        if k='present' and parent.kind<>'deduction' then raise exception 'mural_denied'; end if;
        refs:=parent.refs;
      elsif not exists(select from limiar_private.theories t where t.mural_id=p_board and t.id=target_id and t.kind='theory')
        then raise exception 'mural_denied';
      else refs:='{}'; end if;
    end if;
    if k<>'evidence' then
      foreach cid in array refs loop
        select * into c from limiar_private.clues where mural_id=p_board and id=cid;
        if not found or not limiar_private.clue_visible(cid,c.visibility,me,false) or
          (k not in ('favorite','comment','found') and c.visibility<>'revealed') then raise exception 'mural_denied'; end if;
        if c.visibility='individual' and k in ('comment','found') and p_action=k then
          audience:=array(select ca.user_id from limiar_private.clue_audience ca where ca.clue_id=cid);
        end if;
      end loop;
    end if;

    if p_action='present' then
      if not m.published then raise exception 'mural_denied'; end if;
      if exists(select from limiar_private.theory_show where board=p_board and sent_at>now()-interval '15 seconds')
        then raise exception 'mural_limit'; end if;
      insert into limiar_private.theory_show(board,target) values(p_board,target_id)
        on conflict(board) do update set target=excluded.target,token=excluded.token,sent_at=excluded.sent_at returning theory_show.token into token;
    elsif p_action='vote' then
      val:=(p_data->>'choice')::int;
      if val is null or val not in (-1,0,1) then raise exception 'mural_invalid'; end if;
      select * into rowdata from limiar_private.investigation where board=p_board and target=target_id and kind='vote' and author=me;
      inverse:=jsonb_build_object('action','vote','target',target_id,'choice',coalesce(rowdata.choice,0));
      if coalesce(rowdata.revision,0) is distinct from coalesce((p_data->>'revision')::int,0) then raise exception 'mural_conflict'; end if;
      insert into limiar_private.investigation as i(board,author,kind,refs,target,choice)
        values(p_board,me,k,refs,target_id,val) on conflict(board,target,author) where kind='vote'
        do update set choice=excluded.choice,revision=i.revision+1 returning * into rowdata;
    elsif p_action in ('toggle','complete','edit_journal') then
      if p_action='toggle' then
        if k='evidence' then
          if rowdata.board_version is null then raise exception 'mural_conflict'; end if;
          update limiar_private.clues set visibility=case when rowdata.enabled then 'archived' else 'revealed' end
            where id=refs[1] and mural_id=p_board and visibility=case when rowdata.enabled then 'revealed' else 'archived' end;
          if not found then raise exception 'mural_conflict'; end if;
          update limiar_private.murals set version=version+1 where id=p_board returning version into rev;
        end if;
        update limiar_private.investigation set enabled=not enabled,revision=revision+1,board_version=rev
          where id=key_id returning * into rowdata;
      elsif p_action='complete' then
        update limiar_private.investigation set done=not done,revision=revision+1 where id=key_id returning * into rowdata;
      else
        if txt='' or not rowdata.enabled then raise exception 'mural_invalid'; end if;
        inverse:=jsonb_build_object('action',p_action,'body',rowdata.body);
        update limiar_private.investigation set body=txt,revision=revision+1 where id=key_id returning * into rowdata;
      end if;
      inverse:=coalesce(inverse,jsonb_build_object('action',p_action));
    else
      if k not in ('journal','secret','favorite','thread','goal','comment','found','deduction','suspect','reply','evidence')
        or (k not in ('favorite','found','evidence','secret') and txt='')
        or (k='secret' and txt='' and cardinality(refs)=0 and not (p_data ? 'content'))
        or (k='thread' and (cardinality(refs)<>2 or coalesce(p_data->>'color','') !~ '^#[0-9a-fA-F]{6}$'))
        or (k='deduction' and cardinality(refs)<2)
        or (k in ('comment','found','favorite') and cardinality(refs)<>1)
        or (k in ('journal','goal','suspect','evidence') and cardinality(refs)<>0)
        or (k='secret' and cardinality(refs)>1)
        then raise exception 'mural_invalid'; end if;
      if (select count(*) from limiar_private.investigation where board=p_board and author=me and kind<>'vote')>=600
        or (select count(*) from limiar_private.investigation where board=p_board and author=me and created_at>now()-interval '1 minute')>=40
        then raise exception 'mural_limit'; end if;
      if k in ('secret','evidence') and p_data ? 'content' then
        if not gm and not m.allow_player_clues then raise exception 'mural_denied'; end if;
        mime_type:=p_data->>'mime';
        filedata:=decode(p_data->>'content','base64');
        head:=encode(substring(filedata from 1 for 12),'hex');
        if filedata is null or octet_length(filedata) not between 12 and 4194304 or not coalesce((
          (mime_type='image/jpeg' and head like 'ffd8ff%') or (mime_type='image/png' and head like '89504e470d0a1a0a%')
          or (mime_type='image/webp' and head like '52494646________57454250')
          or (mime_type='application/pdf' and head like '255044462d%')
        ),false) then raise exception 'mural_file'; end if;
        if k='secret' and (octet_length(filedata)>1048576 or
          (select coalesce(sum(octet_length(attachment)),0) from limiar_private.investigation
            where author=me and board in (select id from limiar_private.murals where campaign_id=p_campaign))
            +octet_length(filedata)>4194304)
          then raise exception 'mural_private_limit'; end if;
      end if;
      if k='evidence' then
        if (select count(*) from limiar_private.clues where mural_id=p_board)>=150 then raise exception 'mural_limit'; end if;
        if (select coalesce(sum(octet_length(f.bytes)),0) from limiar_private.clue_files f
          join limiar_private.clues ci on ci.id=f.clue_id join limiar_private.murals b on b.id=ci.mural_id
          where b.campaign_id=p_campaign)+coalesce(octet_length(filedata),0)>25165824 then raise exception 'mural_storage_limit'; end if;
        if p_data->>'kind' not in ('photo','document','note') or p_data->>'kind' is null
          or (p_data->>'kind'='photo' and (filedata is null or mime_type='application/pdf'))
          or (p_data->>'kind'='note' and filedata is not null)
          or (filedata is null and txt='') then raise exception 'mural_invalid'; end if;
        insert into limiar_private.clues(mural_id,title,body,kind,visibility,x,y)
          values(p_board,btrim(p_data->>'title'),txt,p_data->>'kind','revealed',(p_data->>'x')::int,(p_data->>'y')::int)
          returning * into c;
        if filedata is not null then
          insert into limiar_private.clue_files(clue_id,mime,bytes) values(c.id,mime_type,filedata);
        end if;
        insert into limiar_private.mural_history(mural_id,actor,action,detail) values(p_board,me,'clue',c.title||' · Revelada');
        update limiar_private.murals set version=version+1,updated_at=now() where id=p_board returning version into rev;
        refs:=array[c.id]; txt:=''; mime_type:=null;filedata:=null;
      end if;
      insert into limiar_private.investigation(board,author,kind,body,refs,target,color,agent,recipient,audience,board_version,mime,attachment)
        values(p_board,me,k,txt,refs,target_id,case when k='thread' then p_data->>'color' end,source_id,dest_id,audience,rev,mime_type,filedata)
        returning * into rowdata;
      inverse:=jsonb_build_object('action','toggle');
    end if;
    if inverse is not null then inverse:=inverse||jsonb_build_object('id',rowdata.id,'revision',rowdata.revision); end if;
  end if;
  -- Nem a existência de uma troca privada deve aparecer no histórico ou sinal do mestre.
  insert into public.mural_events as ev(user_id,campaign_id,presentation,board_id)
    select cm.user_id,p_campaign,case when cm.user_id<>me then token end,
      case when token is not null and cm.user_id<>me then p_board end
    from public.campaign_members cm where cm.campaign_id=p_campaign and (
      cm.user_id=me or case when k='secret' then cm.user_id=dest_user
        when k in ('journal','favorite') or not m.published then false
        else (audience is null or cm.user_id=any(audience)) and (k='evidence' or not exists(
          select from limiar_private.clues ci where ci.id=any(refs)
          and not limiar_private.clue_visible(ci.id,ci.visibility,cm.user_id,false))) end)
    on conflict(user_id,campaign_id) do update set revision=gen_random_uuid(),
      presentation=coalesce(excluded.presentation,ev.presentation),board_id=coalesce(excluded.board_id,ev.board_id);
  return jsonb_build_object('inverse',inverse,'id',rowdata.id,'token',token);
exception when invalid_text_representation or check_violation or not_null_violation or unique_violation or numeric_value_out_of_range
  then raise exception 'mural_invalid';
end $$;

create function public.mural_workspace(p_campaign uuid,p_board uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select limiar_private.mural_workspace(p_campaign,p_board,p_action,p_data)
$$;
revoke all on function limiar_private.mural_workspace(uuid,uuid,text,jsonb),public.mural_workspace(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.mural_workspace(uuid,uuid,text,jsonb),public.mural_workspace(uuid,uuid,text,jsonb) to authenticated;
