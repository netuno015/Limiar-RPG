-- Dispositivos de ficção. O sinal público carrega só uma revisão opaca por conta.
alter table public.mural_events add column phone_revision uuid;
create sequence limiar_private.phone_numbers start 10000001;
create table limiar_private.devices (
 id uuid primary key default gen_random_uuid(),
 campaign uuid not null references public.campaigns on delete cascade,
 agent uuid references public.characters on delete cascade,
 npc text check(length(btrim(npc)) between 1 and 48),
 number text not null unique default ('L-'||nextval('limiar_private.phone_numbers')),
 battery int not null default 100 check(battery between 0 and 100),
 signal boolean not null default true, suspended boolean not null default false,
 offset_min int not null default 0 check(abs(offset_min)<=5256000),
 settings jsonb not null default '{}', installed uuid[] not null default '{}',
 pin_hash text, ticket uuid, expires timestamptz, failures int not null default 0, retry timestamptz,
 check((agent is null)<>(npc is null)), unique(campaign,agent)
);
create index device_agent on limiar_private.devices(agent);
create table limiar_private.device_contacts (
 device uuid references limiar_private.devices on delete cascade,
 peer uuid references limiar_private.devices on delete cascade,
 label text not null check(length(btrim(label)) between 1 and 48),
 blocked boolean not null default false, primary key(device,peer), check(device<>peer)
);
create index device_contact_peer on limiar_private.device_contacts(peer);
create table limiar_private.device_notes (
 id uuid primary key default gen_random_uuid(), device uuid not null references limiar_private.devices on delete cascade,
 folder text not null check(length(folder)<=40), body text not null check(length(btrim(body)) between 1 and 4000),
 revision int not null default 1, changed timestamptz not null default now()
);
create index device_note_list on limiar_private.device_notes(device,changed);
create table limiar_private.device_files (
 id uuid primary key default gen_random_uuid(), device uuid not null references limiar_private.devices on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 96), mime text not null,
 bytes bytea not null check(octet_length(bytes) between 12 and 4194304), created timestamptz not null default now()
);
create index device_file_list on limiar_private.device_files(device,created);
create table limiar_private.device_conversations (
 id uuid primary key default gen_random_uuid(),campaign uuid not null references public.campaigns on delete cascade,
 creator uuid references limiar_private.devices on delete set null,
 title text check(length(btrim(title)) between 1 and 60), pair text, unique(campaign,pair)
);
create index phone_room_creator on limiar_private.device_conversations(creator);
create table limiar_private.device_conversation_members (
 room uuid references limiar_private.device_conversations on delete cascade,
 device uuid references limiar_private.devices on delete cascade,
 typing_until timestamptz, delivered timestamptz, seen timestamptz, primary key(room,device)
);
create index phone_rooms on limiar_private.device_conversation_members(device);
create table limiar_private.device_messages (
 id bigint generated always as identity primary key,
 sender uuid not null references limiar_private.devices on delete cascade,
 room uuid not null references limiar_private.device_conversations on delete cascade,
 nonce uuid not null, body text not null check(length(body)<=2000),
 file_id uuid references limiar_private.device_files on delete cascade,
 created timestamptz not null default now(), sent timestamptz not null, vanish timestamptz,
 unique(sender,nonce),check(length(btrim(body))>0 or file_id is not null)
);
create index phone_page on limiar_private.device_messages(room,sent desc,id desc);
create index phone_attachment on limiar_private.device_messages(file_id);
create table limiar_private.device_calls (
 id uuid primary key default gen_random_uuid(), caller uuid not null references limiar_private.devices on delete cascade,
 receiver uuid not null references limiar_private.devices on delete cascade,
 anonymous boolean not null default false, created timestamptz not null default now(),
 offer text, answer text, answered timestamptz, ended timestamptz, deadline timestamptz not null default now()+interval '60 seconds',
 caller_seen timestamptz, receiver_seen timestamptz,
 check(caller<>receiver)
);
create index phone_caller on limiar_private.device_calls(caller,created);
create index phone_receiver on limiar_private.device_calls(receiver,created);
create table limiar_private.device_apps (
 id uuid primary key default gen_random_uuid(), campaign uuid not null references public.campaigns on delete cascade,
 kind text not null check(kind in ('app','map','page')), title text not null check(length(btrim(title)) between 1 and 64),
 body text not null check(length(body)<=4000), file_id uuid references limiar_private.device_files on delete cascade
);
create index phone_catalog on limiar_private.device_apps(campaign);
create index phone_catalog_file on limiar_private.device_apps(file_id);
-- Eventos agendados e efeitos compartilham o mesmo relógio de entrega.
create table limiar_private.device_events (
 id uuid primary key default gen_random_uuid(),device uuid not null references limiar_private.devices on delete cascade,
 kind text not null check(kind in ('glitch','noise','corrupt','phantom','wall','notice','app','file','clock','boot','fault','vanish')),
 body text not null check(length(body)<=1000), file_id uuid references limiar_private.device_files on delete cascade,
 intensity int not null check(intensity between 1 and 100), frequency int not null check(frequency between 1 and 120),
 starts timestamptz not null, ends timestamptz not null, seen boolean not null default false
);
create index phone_event_schedule on limiar_private.device_events(device,ends);
create index phone_event_file on limiar_private.device_events(file_id);
create table limiar_private.device_evidence (
 entry uuid primary key references limiar_private.investigation on delete cascade,
 device uuid not null references limiar_private.devices on delete cascade, source text not null,
 found timestamptz not null default now(), description text not null
);
create index phone_evidence_device on limiar_private.device_evidence(device);
do $privacy$
declare t text;
begin
 foreach t in array array['devices','device_contacts','device_notes','device_files','device_conversations',
  'device_conversation_members','device_messages','device_calls','device_apps','device_events','device_evidence'] loop
  execute format('revoke all on limiar_private.%I from public,anon,authenticated',t);
  execute format('alter table limiar_private.%I enable row level security',t);
  execute format('create policy private_only on limiar_private.%I for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end $privacy$;
revoke all on sequence limiar_private.phone_numbers from public,anon,authenticated;
create function limiar_private.phone_link() returns trigger language plpgsql security definer set search_path='' as $$
declare lost uuid;
begin
 if tg_op='INSERT' and new.pending then return null;end if;
 if tg_op='DELETE' or new.pending then
   update limiar_private.devices set ticket=null,expires=null where campaign=old.campaign_id and agent=old.character_id returning id into lost;
   update limiar_private.device_calls set ended=now(),offer=null,answer=null where lost in (caller,receiver) and ended is null;
   update public.mural_events set phone_revision=gen_random_uuid() where campaign_id=old.campaign_id;
 else
   insert into limiar_private.devices(campaign,agent) values(new.campaign_id,new.character_id) on conflict do nothing;
 end if;
 return null;
end $$;
create trigger phone_link after insert or update of pending or delete on public.campaign_agents
 for each row execute function limiar_private.phone_link();
insert into limiar_private.devices(campaign,agent) select campaign_id,character_id from public.campaign_agents where not pending;

-- Resolve a titularidade atual a cada acesso, inclusive após expulsão ou desvinculação.
create function limiar_private.phone_users(c uuid)
returns table(id uuid,uid uuid,label text,number text,npc boolean,agent uuid)
language sql stable security invoker set search_path='' as $$
 select d.id,case when d.agent is null then g.gm_id else a.user_id end,coalesce(d.npc,h.name),d.number,d.agent is null,d.agent
 from limiar_private.devices d join public.campaigns g on g.id=d.campaign
 left join public.campaign_agents a on a.campaign_id=c and a.character_id=d.agent and not a.pending
 left join public.characters h on h.id=a.character_id
 where d.campaign=c and (d.npc is not null or a.user_id is not null)
$$;
create function limiar_private.phone_ping(c uuid,targets uuid[])
returns void language sql security invoker set search_path='' as $$
 insert into public.mural_events(user_id,campaign_id,phone_revision)
 select a.uid,c,gen_random_uuid() from (select distinct u.uid from limiar_private.phone_users(c) u where targets is null or u.id=any(targets)) a
 on conflict(user_id,campaign_id) do update set phone_revision=gen_random_uuid()
$$;
create function limiar_private.phone_blocked(a uuid,b uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from limiar_private.device_contacts where blocked and (device=a and peer=b or device=b and peer=a))
$$;
create function limiar_private.phone_file(c uuid,d uuid,f uuid,online boolean)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from limiar_private.device_files x join limiar_private.devices owner on x.device=owner.id
 where x.id=f and owner.campaign=c and (x.device=d or (online and (
 exists(select from limiar_private.device_messages m join limiar_private.device_conversation_members r on m.room=r.room
  where r.device=d and m.file_id=f and m.sent<=now() and (m.vanish is null or m.vanish>now()))
 or exists(select from limiar_private.device_apps a where a.campaign=c and a.file_id=f)
 or exists(select from limiar_private.device_events e where e.device=d and e.file_id=f and now()>=e.starts and now()<e.ends)))))
$$;

create function limiar_private.phone_admin(c uuid,op text,v jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare ids uuid[]; rid uuid:=(v->>'id')::uuid; f uuid:=(v->>'file')::uuid; moment timestamptz; duration int;
begin
 if not exists(select from public.campaigns where id=c and gm_id=auth.uid()) then raise exception 'phone_denied';end if;
 if op='admin' then
  return jsonb_build_object(
   'phones',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'label',u.label,'number',u.number,'npc',u.npc,
    'battery',d.battery,'signal',d.signal,'suspended',d.suspended,'offset',d.offset_min) order by d.number)
    from limiar_private.phone_users(c) u join limiar_private.devices d on d.id=u.id),'[]'),
   'apps',coalesce((select jsonb_agg(to_jsonb(a)-'campaign') from limiar_private.device_apps a where a.campaign=c),'[]'),
   'files',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'mime',x.mime))
    from limiar_private.device_files x join limiar_private.devices d on d.id=x.device where d.campaign=c and d.npc is not null),'[]'),
   'events',coalesce((select jsonb_agg(to_jsonb(e)) from limiar_private.device_events e join limiar_private.devices d on d.id=e.device
    where d.campaign=c and e.ends>now()),'[]'),
   'scheduled',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'sent',m.sent,'sender',d.npc))
    from limiar_private.device_messages m join limiar_private.devices d on d.id=m.sender
    where d.campaign=c and d.npc is not null and m.sent>now()),'[]'));
 end if;
 if f is not null and not exists(select from limiar_private.device_files x join limiar_private.devices d on d.id=x.device
   where x.id=f and d.campaign=c and d.npc is not null) then raise exception 'phone_denied';end if;
 if op='npc' then
   if (select count(*) from limiar_private.devices where campaign=c and npc is not null)>=32 then raise exception 'phone_limit';end if;
   insert into limiar_private.devices(campaign,npc) values(c,btrim(v->>'label')) returning id into rid;
 elsif op='catalog' then
   if (select count(*) from limiar_private.device_apps where campaign=c)>=64 then raise exception 'phone_limit';end if;
   if v->>'kind'='map' and not exists(select from limiar_private.device_files where id=f and mime like 'image/%') then raise exception 'phone_invalid';end if;
   insert into limiar_private.device_apps(campaign,kind,title,body,file_id)
    values(c,v->>'kind',btrim(v->>'title'),coalesce(v->>'body',''),f) returning id into rid;
 elsif op='unpublish' then
   delete from limiar_private.device_apps where campaign=c and id=rid;
   update limiar_private.devices set installed=array_remove(installed,rid) where campaign=c;
 elsif op='cancel' then
   delete from limiar_private.device_events e using limiar_private.devices d where d.id=e.device and d.campaign=c and e.id=rid;
 elsif op='unsend' then
   delete from limiar_private.device_messages m using limiar_private.devices d
    where d.id=m.sender and d.campaign=c and d.npc is not null and m.id=(v->>'message')::bigint and m.sent>now();
 else
   ids:=array(select distinct x::uuid from jsonb_array_elements_text(v->'targets') x);
   if cardinality(ids) not between 1 and 64 or (select count(*) from limiar_private.phone_users(c) u
       where u.id=any(ids) and not u.npc)<>cardinality(ids) then raise exception 'phone_denied';end if;
   if op='control' then
     if not v ?| array['battery','signal','suspended','offset','install'] then raise exception 'phone_invalid';end if;
     if v ? 'install' and not exists(select from limiar_private.device_apps where campaign=c and id=(v->>'install')::uuid and kind='app')
       then raise exception 'phone_invalid';end if;
     update limiar_private.devices set battery=coalesce((v->>'battery')::int,battery),
      signal=coalesce((v->>'signal')::boolean,signal),suspended=coalesce((v->>'suspended')::boolean,suspended),
      offset_min=coalesce((v->>'offset')::int,offset_min),
      ticket=case when (v->>'suspended')::boolean then null else ticket end,
      installed=case when v ? 'install' then array_append(array_remove(installed,(v->>'install')::uuid),(v->>'install')::uuid) else installed end
      where id=any(ids) and campaign=c;
     if (v->>'battery')::int=0 or not (v->>'signal')::boolean or (v->>'suspended')::boolean then
       update limiar_private.device_calls set ended=now(),offer=null,answer=null where ended is null and deadline>now()
        and (caller=any(ids) or receiver=any(ids));
       ids:=null;
     end if;
   elsif op='effect' then
     delete from limiar_private.device_events where device=any(ids) and ends<now()-interval '1 day';
     moment:=coalesce((v->>'at')::timestamptz,now());duration:=(v->>'duration')::int;
     if moment<now()-interval '1 minute' or moment>now()+interval '365 days' or duration not between 3 and 86400
      or (v->>'kind'='file' and f is null) or (v->>'kind'='wall' and f is not null and
         not exists(select from limiar_private.device_files where id=f and mime like 'image/%')) then raise exception 'phone_invalid';end if;
     if exists(select from limiar_private.device_events where device=any(ids) and ends>now() group by device having count(*)>=24)
       then raise exception 'phone_limit';end if;
     insert into limiar_private.device_events(device,kind,body,file_id,intensity,frequency,starts,ends)
      select x,v->>'kind',coalesce(v->>'body',''),f,(v->>'intensity')::int,(v->>'frequency')::int,moment,
       moment+make_interval(secs=>duration) from unnest(ids) x;
   else raise exception 'phone_invalid';end if;
 end if;
 perform limiar_private.phone_ping(c,ids);
 return jsonb_build_object('id',rid);
end $$;

create function limiar_private.phone_chat(d limiar_private.devices,op text,v jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r uuid:=(v->>'room')::uuid; peers uuid[]; duo text; title_text text:=nullif(btrim(v->>'title'),'');
 f uuid:=(v->>'file')::uuid; mid bigint; stamp timestamptz; ttl int:=coalesce((v->>'ttl')::int,0); result jsonb;
begin
 if op='room' then
  peers:=array(select distinct x::uuid from jsonb_array_elements_text(v->'peers') x where x::uuid<>d.id order by 1);
  if cardinality(peers) not between 1 and 32 or cardinality(peers)>1 and title_text is null or
   (select count(*) from limiar_private.phone_users(d.campaign) u where u.id=any(peers))<>cardinality(peers)
   or exists(select from unnest(peers) p where limiar_private.phone_blocked(d.id,p)) then raise exception 'phone_denied';end if;
  if title_text is null then
    duo:=least(d.id,peers[1])::text||greatest(d.id,peers[1])::text;
    select id into r from limiar_private.device_conversations where pair=duo and campaign=d.campaign;
    if found then return jsonb_build_object('id',r);end if;
  end if;
  if exists(select from limiar_private.device_conversation_members where device=any(peers||d.id) group by device having count(*)>=150)
    then raise exception 'phone_limit';end if;
  insert into limiar_private.device_conversations(campaign,title,pair,creator) values(d.campaign,title_text,duo,d.id) returning id into r;
  insert into limiar_private.device_conversation_members(room,device) select r,x from unnest(peers||d.id) x;
  return jsonb_build_object('id',r);
 end if;
 if not exists(select from limiar_private.device_conversation_members a join limiar_private.device_conversations b on b.id=a.room
    where a.device=d.id and a.room=r and b.campaign=d.campaign) then raise exception 'phone_denied';end if;
 peers:=array(select device from limiar_private.device_conversation_members where room=r and device<>d.id);
 if op='history' then
  select coalesce(jsonb_agg(to_jsonb(t) order by sent,id::bigint),'[]') into result from (
   select m.id::text id,m.sender,m.body,m.sent,m.vanish,m.file_id,
    (select count(*) from limiar_private.device_conversation_members k where k.room=r and k.device<>m.sender and k.delivered>=m.sent) delivered,
    (select count(*) from limiar_private.device_conversation_members k where k.room=r and k.device<>m.sender and k.seen>=m.sent) seen
   from limiar_private.device_messages m where m.room=r and m.sent<=now() and (m.vanish is null or m.vanish>now())
    and (not v ? 'before' or (m.sent,m.id)<(select i.sent,i.id from limiar_private.device_messages i where i.room=r and i.id=(v->>'before')::bigint))
    order by m.sent desc,m.id desc limit 40) t;
  return jsonb_build_object('messages',result);
 elsif op in ('delivered','seen') then
  update limiar_private.device_conversation_members k set delivered=now(),seen=case when op='seen' then now() else k.seen end
    where k.device=d.id and k.room=r and exists(select from limiar_private.device_messages m where m.room=r and m.sender<>d.id
       and m.sent<=now() and m.sent>coalesce(case when op='seen' then k.seen else k.delivered end,'-infinity'));
  if not found then return '{}';end if;
 else
  if exists(select from unnest(peers) p where limiar_private.phone_blocked(d.id,p)) or cardinality(peers)=0
    or (select count(*) from limiar_private.phone_users(d.campaign) u where u.id=any(peers))<>cardinality(peers)
     then raise exception 'phone_denied';end if;
  if op='typing' then
    update limiar_private.device_conversation_members set typing_until=now()+interval '4 seconds'
      where room=r and device=d.id and coalesce(typing_until,'-infinity')<now()+interval '2 seconds';
    if not found then return '{}';end if;
  elsif op='send' then
    select id into mid from limiar_private.device_messages where sender=d.id and nonce=(v->>'nonce')::uuid;
    if found then return jsonb_build_object('id',mid::text);end if;
    if f is not null and not exists(select from limiar_private.device_files where device=d.id and id=f) then raise exception 'phone_denied';end if;
    stamp:=greatest(now(),(v->>'at')::timestamptz);
    if (d.npc is null and (v ? 'at' or ttl<>0)) or ttl not between 0 and 86400 or stamp>now()+interval '365 days' then raise exception 'phone_denied';end if;
    if (select count(*) from limiar_private.device_messages where sender=d.id and created>now()-interval '1 minute')>=60 then raise exception 'phone_limit';end if;
    insert into limiar_private.device_messages(sender,room,nonce,body,file_id,sent,vanish)
     values(d.id,r,(v->>'nonce')::uuid,btrim(coalesce(v->>'body','')),f,stamp,case when ttl>0 then stamp+make_interval(secs=>ttl) end)
     returning id into mid;
    update limiar_private.device_conversation_members set typing_until=null where room=r and device=d.id;
  else raise exception 'phone_invalid';end if;
 end if;
 perform limiar_private.phone_ping(d.campaign,peers);
 return jsonb_build_object('id',mid::text);
end $$;

create function limiar_private.phone_voice(d limiar_private.devices,op text,v jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare line limiar_private.device_calls; peer uuid:=(v->>'peer')::uuid; sdp text:=v->>'sdp';
begin
 if op in ('dial','answer') and (sdp is null or length(sdp) not between 60 and 32000
    or sdp not like 'v=0%' or sdp !~ E'\nm=audio ' or sdp ~ E'\nm=(video|application)') then raise exception 'phone_invalid';end if;
 if op='dial' then
  if not exists(select from limiar_private.phone_users(d.campaign) u join limiar_private.devices x on x.id=u.id
      where x.id=peer and x.id<>d.id and x.signal and not x.suspended and x.battery>0)
      or limiar_private.phone_blocked(d.id,peer) or (v->>'anonymous')::boolean and d.npc is null then raise exception 'phone_denied';end if;
  if exists(select from limiar_private.device_calls where ended is null and deadline>now() and
    (caller in (d.id,peer) or receiver in (d.id,peer))) then raise exception 'phone_busy';end if;
  if (select count(*) from limiar_private.device_calls where caller=d.id and created>now()-interval '1 minute')>=6 then raise exception 'phone_limit';end if;
  update limiar_private.device_calls set offer=null,answer=null where deadline<now() and (caller=d.id or receiver=d.id) and offer is not null;
  insert into limiar_private.device_calls(caller,receiver,anonymous,offer) values(d.id,peer,coalesce((v->>'anonymous')::boolean,false),sdp) returning * into line;
 else
  select * into line from limiar_private.device_calls where id=(v->>'id')::uuid and d.id in (caller,receiver) and ended is null and deadline>now() for update;
  if not found then raise exception 'phone_denied';end if;
  peer:=case when line.caller=d.id then line.receiver else line.caller end;
  if op='hangup' then
    update limiar_private.device_calls set ended=now(),offer=null,answer=null where id=line.id;
  elsif not exists(select from limiar_private.phone_users(d.campaign) where id=peer) or limiar_private.phone_blocked(peer,d.id)
    then raise exception 'phone_denied';
  elsif op='answer' and line.receiver=d.id and line.answered is null then
    update limiar_private.device_calls set answer=sdp,offer=null,answered=now(),caller_seen=now(),receiver_seen=now(),
      deadline=now()+interval '90 seconds' where id=line.id;
  elsif op='heartbeat' and line.answered is not null then
    update limiar_private.device_calls set caller_seen=case when d.id=caller then now() else caller_seen end,
      receiver_seen=case when d.id=receiver then now() else receiver_seen end,
      deadline=least((case when d.id=caller then receiver_seen else caller_seen end)+interval '90 seconds',created+interval '4 hours')
      where id=line.id;
    return '{}';
  else raise exception 'phone_denied';end if;
 end if;
 perform limiar_private.phone_ping(d.campaign,array[peer]);
 return jsonb_build_object('id',line.id);
end $$;

create function limiar_private.phone_read(d limiar_private.devices)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; rooms jsonb; next_time timestamptz; live jsonb; online boolean:=d.signal;
begin
 result:=jsonb_build_object('battery',d.battery,'signal',online,'suspended',d.suspended,'offset',d.offset_min,
   'pinned',d.pin_hash is not null,'server',now(),'settings',d.settings,'installed',d.installed);
 if online then
   select jsonb_agg(to_jsonb(t) order by latest desc nulls last) into rooms from (
     select b.id,b.title,b.pair is null as grouped,
      array(select device from limiar_private.device_conversation_members where room=b.id and device<>d.id) peers,
      (select max(typing_until) from limiar_private.device_conversation_members where room=b.id and device<>d.id and typing_until>now()) typing,
      a.latest,a.unread,a.pending
     from limiar_private.device_conversation_members k join limiar_private.device_conversations b on b.id=k.room
     cross join lateral (select max(m.sent) latest,count(*) filter(where m.sender<>d.id and m.sent>coalesce(k.seen,'-infinity')) unread,
         bool_or(m.sender<>d.id and m.sent>coalesce(k.delivered,'-infinity')) pending
       from limiar_private.device_messages m where m.room=b.id and m.sent<=now() and (m.vanish is null or m.vanish>now())) a
     where k.device=d.id and (a.latest is not null or b.creator=d.id)) t;
   select min(t) into next_time from (
     select case when m.sent>now() then m.sent else m.vanish end t from limiar_private.device_messages m
     join limiar_private.device_conversation_members k on k.room=m.room where k.device=d.id and (m.sent>now() or m.vanish>now())
     union all select case when starts>now() then starts else ends end from limiar_private.device_events where device=d.id and ends>now()
   ) timers;
   select jsonb_build_object('id',l.id,'outgoing',d.id=l.caller,'peer',case when l.caller=d.id then l.receiver when not l.anonymous then l.caller end,
      'sdp',case when d.id=l.receiver and l.answered is null then l.offer when d.id=l.caller then l.answer end,'answered',l.answered,'deadline',l.deadline)
    into live from limiar_private.device_calls l where d.id in (l.caller,l.receiver) and l.ended is null and l.deadline>now()
     and exists(select from limiar_private.phone_users(d.campaign) u where u.id=case when l.caller=d.id then l.receiver else l.caller end)
     order by l.created desc limit 1;
 end if;
 return result||jsonb_build_object('rooms',coalesce(rooms,'[]'),'next',next_time,'live',live,
  'contacts',coalesce((select jsonb_agg(to_jsonb(k)-'device') from limiar_private.device_contacts k where device=d.id),'[]'),
  'notes',coalesce((select jsonb_agg(to_jsonb(n)-'device' order by changed desc) from limiar_private.device_notes n where device=d.id),'[]'),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'label',u.label,'number',u.number,'npc',u.npc) order by u.label)
    from limiar_private.phone_users(d.campaign) u where u.id<>d.id and (u.npc or d.npc is not null or
     exists(select from public.campaigns where id=d.campaign and coalesce(settings->>'publicInfo','true')='true')
     or exists(select from limiar_private.device_contacts where device=d.id and peer=u.id)
     or exists(select from limiar_private.device_conversation_members a join limiar_private.device_conversation_members b using(room)
       where a.device=d.id and b.device=u.id and exists(select from limiar_private.device_messages where room=a.room and sent<=now())))),'[]'),
  'calls',coalesce((select jsonb_agg(to_jsonb(t)) from (select id,created,answered,ended,deadline,d.id=caller as outgoing,
    case when d.id=caller then receiver when not anonymous then caller end peer from limiar_private.device_calls
      where d.id in (caller,receiver) order by created desc limit 60)t),'[]'),
  'apps',coalesce((select jsonb_agg(to_jsonb(a)-'campaign') from limiar_private.device_apps a where online and campaign=d.campaign),'[]'),
  'events',coalesce((select jsonb_agg(to_jsonb(e)-'device' order by starts desc) from limiar_private.device_events e
    where online and device=d.id and starts<=now() and ends>now()),'[]'),
  'files',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'mime',x.mime,'own',x.device=d.id,'created',x.created) order by x.created desc)
     from limiar_private.device_files x join limiar_private.devices z on z.id=x.device
     where z.campaign=d.campaign and limiar_private.phone_file(d.campaign,d.id,x.id,online)),'[]'),
  'evidence',coalesce((select jsonb_agg(jsonb_build_object('id',e.entry,'source',e.source,'found',e.found,'description',e.description,
   'board',i.board,'shared',i.kind<>'journal') order by e.found desc) from limiar_private.device_evidence e
   join limiar_private.investigation i on i.id=e.entry join limiar_private.murals b on b.id=i.board
   where e.device=d.id and b.published and i.enabled),'[]'));
end $$;

create function limiar_private.phone_export(d limiar_private.devices,v jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b uuid:=(v->>'board')::uuid; f uuid; file_row limiar_private.device_files; source_id text;
 msg limiar_private.device_messages; description text; text_body text; reply jsonb; clue_id uuid;
 shared boolean:=coalesce((v->>'shared')::boolean,false); linked uuid:=(v->>'linked')::uuid;
begin
 if d.agent is null or not exists(select from limiar_private.murals where campaign_id=d.campaign and id=b and published)
  then raise exception 'phone_denied';end if;
 if v ? 'message' then
   select m.* into msg from limiar_private.device_messages m join limiar_private.device_conversation_members k using(room)
    where k.device=d.id and m.id=(v->>'message')::bigint and m.sent<=now() and m.vanish is null;
   if not found then raise exception 'phone_denied';end if;
   f:=msg.file_id; source_id:='message/'||msg.id; description:='Mensagem · '||to_char(msg.sent at time zone 'UTC','DD/MM/YYYY HH24:MI')||' UTC';
   text_body:=msg.body;
 elsif v ? 'contact' then
   select 'Contato · '||k.label||' · '||p.number into description from limiar_private.device_contacts k join limiar_private.devices p on p.id=k.peer
     where k.device=d.id and k.peer=(v->>'contact')::uuid;
   if not found then raise exception 'phone_denied';end if;
   source_id:='contact/'||(v->>'contact');
 else
   f:=(v->>'file')::uuid;
   if f is null or not limiar_private.phone_file(d.campaign,d.id,f,true) then raise exception 'phone_denied';end if;
   select 'Arquivo · '||name into description from limiar_private.device_files where id=f;
   source_id:='file/'||f;
 end if;
 if linked is not null and not exists(select from limiar_private.clues where mural_id=b and id=linked and visibility='revealed'
    and verifier is null and coalesce(masks,'[]')='[]') then raise exception 'phone_denied';end if;
 text_body:=concat_ws(E'\n',description,'Descoberta em '||to_char(now() at time zone 'UTC','DD/MM/YYYY HH24:MI')||' UTC',text_body,
    case when linked is not null then 'Pista vinculada · '||(select title from limiar_private.clues where id=linked) end);
 if not shared then
    reply:=limiar_private.mural_workspace(d.campaign,b,'journal',jsonb_build_object('body',text_body,'agent',d.agent));
 elsif v ? 'contact' then
    reply:=limiar_private.mural_workspace(d.campaign,b,'suspect',jsonb_build_object('body',text_body,'refs',case when linked is null then '[]'::jsonb else jsonb_build_array(linked) end));
 else
    reply:=limiar_private.mural_workspace(d.campaign,b,'evidence',jsonb_build_object('kind','note','body',text_body,
      'title',left(description,110),'x',150+floor(random()*700)::int,'y',150+floor(random()*450)::int));
    select refs[1] into clue_id from limiar_private.investigation where id=(reply->>'id')::uuid;
    if f is not null then
      select * into strict file_row from limiar_private.device_files where id=f;
      if (select coalesce(sum(octet_length(cf.bytes)),0) from limiar_private.clue_files cf join limiar_private.clues ci on ci.id=cf.clue_id
        join limiar_private.murals m on m.id=ci.mural_id where m.campaign_id=d.campaign)+octet_length(file_row.bytes)>25165824 then raise exception 'phone_limit';end if;
      update limiar_private.clues set kind=case when file_row.mime like 'audio/%' then 'audio'
         when file_row.mime like 'image/%' then 'photo' else 'document' end where id=clue_id and mural_id=b;
      insert into limiar_private.clue_files(clue_id,mime,bytes) values(clue_id,file_row.mime,file_row.bytes);
    end if;
    if linked is not null then
      if (select count(*) from limiar_private.threads where mural_id=(v->>'board')::uuid)>=500 then raise exception 'phone_limit';end if;
      insert into limiar_private.threads(mural_id,a,b,color) values(b,least(linked,clue_id),greatest(linked,clue_id),'#b998fa');
    end if;
 end if;
 insert into limiar_private.device_evidence(entry,device,source,description) values((reply->>'id')::uuid,d.id,source_id,description);
 return reply;
end $$;

create function limiar_private.phone_request(p_campaign uuid,p_device uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 c uuid:=p_campaign; op text:=p_action; v jsonb:=p_data; actor uuid:=auth.uid();
 d limiar_private.devices; who uuid; rid uuid; rows jsonb; buf bytea; head text; fmt text; code text;
 cfg jsonb; k text; result jsonb; protected boolean;
begin
 if actor is null or op is null or jsonb_typeof(v) is distinct from 'object' or octet_length(v::text)>(case when op='upload' then 5700000 else 48000 end)
    then raise exception 'phone_invalid';end if;
 if op='list' then
   select jsonb_agg(jsonb_build_object('id',x.id,'number',x.number,'label',coalesce(x.npc,h.name),'npc',x.npc is not null,
       'agent',x.agent,'campaign',x.campaign,'campaignName',g.name) order by g.name,x.number) into rows
   from limiar_private.devices x join public.campaigns g on g.id=x.campaign
    join public.campaign_members m on m.campaign_id=g.id and m.user_id=actor
    left join public.campaign_agents a on a.campaign_id=g.id and a.character_id=x.agent and not a.pending
    left join public.characters h on h.id=x.agent
   where (c is null or x.campaign=c) and ((x.npc is not null and g.gm_id=actor) or a.user_id=actor)
     and (not v ? 'agent' or x.agent=(v->>'agent')::uuid);
   return jsonb_build_object('devices',coalesce(rows,'[]'));
 end if;
 if not exists(select from public.campaign_members where campaign_id=c and user_id=actor) then raise exception 'phone_denied';end if;
 if op not in ('read','admin','download','history') then perform from public.campaigns where id=c for update;end if;
 if op in ('admin','npc','catalog','unpublish','control','effect','cancel','unsend') then
    return limiar_private.phone_admin(c,op,v);
 end if;
 select x.* into d from limiar_private.devices x join limiar_private.phone_users(c) u on u.id=x.id
   where x.campaign=c and x.id=p_device and u.uid=actor;
 if not found then raise exception 'phone_denied';end if;
 protected:=d.pin_hash is not null and (d.ticket is null or d.expires<=now() or d.ticket::text is distinct from v->>'ticket');
 if d.battery=0 or d.suspended or protected and op<>'unlock' then
   if op='read' then return jsonb_build_object('locked',true,'suspended',d.suspended,'battery',d.battery,
     'pinned',d.pin_hash is not null,'signal',d.signal,'offset',d.offset_min,'server',now(),
     'notice',d.signal and d.battery>0 and not d.suspended and (
       exists(select from limiar_private.device_messages m join limiar_private.device_conversation_members r using(room)
         where r.device=d.id and m.sender<>d.id and m.sent>coalesce(r.seen,'-infinity') and m.sent<=now() and (m.vanish is null or m.vanish>now()))
       or exists(select from limiar_private.device_events where device=d.id and starts<=now() and ends>now() and not seen)
       or exists(select from limiar_private.device_calls where receiver=d.id and deadline>now() and ended is null and answered is null)));
   end if;
   raise exception 'phone_locked';
 end if;
 if op='unlock' then
    if d.retry>now() then return '{"error":"phone_retry"}';end if;
    code:=v->>'pin';
    if d.pin_hash is null or coalesce(code,'') !~ '^[0-9]{4,8}$' or extensions.crypt(code,d.pin_hash) is distinct from d.pin_hash then
       update limiar_private.devices set failures=(failures+1)%5,retry=case when failures>=4 then now()+interval '1 minute' end where id=d.id;
       return '{"error":"phone_pin"}';
    end if;
    update limiar_private.devices set ticket=gen_random_uuid(),expires=now()+interval '60 minutes',failures=0,retry=null
       where id=d.id returning ticket into rid;
    return jsonb_build_object('ticket',rid);
 elsif op='pin' then
    code:=v->>'pin';
    if d.npc is not null or (coalesce(code,'') !~ '^[0-9]{4,8}$' and code is distinct from '') then raise exception 'phone_invalid';end if;
    update limiar_private.devices set pin_hash=case when code<>'' then extensions.crypt(code,extensions.gen_salt('bf',10)) end,
      ticket=null,expires=null,failures=0,retry=null where id=d.id;
 elsif op='lock' then
    update limiar_private.devices set ticket=null,expires=null where id=d.id;
 elsif op='read' then return limiar_private.phone_read(d);
 elsif op='settings' then
    cfg:=v->'settings';
    if jsonb_typeof(cfg) is distinct from 'object' or octet_length(cfg::text)>2048
     or cfg-array['theme','wall','wallFile','tone','quiet','still','alarm','timer','watch','elapsed','icons']<>'{}'
     then raise exception 'phone_invalid';end if;
    foreach k in array array['theme','wall','wallFile','tone','alarm','icons'] loop
     if cfg ? k and (jsonb_typeof(cfg->k)<>'string' or length(cfg->>k)>64) then raise exception 'phone_invalid';end if;
    end loop;
    foreach k in array array['quiet','still'] loop
     if cfg ? k and jsonb_typeof(cfg->k)<>'boolean' then raise exception 'phone_invalid';end if;
    end loop;
    foreach k in array array['timer','watch','elapsed'] loop
     if cfg ? k and (jsonb_typeof(cfg->k)<>'number' or (cfg->>k)::bigint not between 0 and 9000000000000) then raise exception 'phone_invalid';end if;
    end loop;
    if coalesce(cfg->>'wallFile','')<>'' and not exists(select from limiar_private.device_files
      where device=d.id and id=(cfg->>'wallFile')::uuid and mime like 'image/%') then raise exception 'phone_invalid';end if;
    update limiar_private.devices set settings=settings||cfg where id=d.id;
 elsif op='contact' then
    select u.id into who from limiar_private.phone_users(c) u where u.number=upper(btrim(v->>'number')) and u.id<>d.id;
    if not found then raise exception 'phone_number';end if;
    insert into limiar_private.device_contacts(device,peer,label,blocked) values(d.id,who,btrim(v->>'label'),coalesce((v->>'blocked')::boolean,false))
     on conflict(device,peer) do update set label=excluded.label,blocked=excluded.blocked;
 elsif op='forget' then delete from limiar_private.device_contacts where device=d.id and peer=(v->>'peer')::uuid;
 elsif op='note' then
    if v->>'id' is null then
      if (select count(*) from limiar_private.device_notes where device=d.id)>=100 then raise exception 'phone_limit';end if;
      insert into limiar_private.device_notes(device,body,folder) values(d.id,v->>'body',coalesce(v->>'folder','')) returning id into rid;
    else
      update limiar_private.device_notes set body=v->>'body',folder=coalesce(v->>'folder',''),revision=revision+1,changed=now()
       where device=d.id and id=(v->>'id')::uuid and revision=(v->>'revision')::int;
      if not found then raise exception 'phone_conflict';end if;
    end if;
 elsif op='erase' then
    delete from limiar_private.device_notes where device=d.id and id=(v->>'id')::uuid and revision=(v->>'revision')::int;
    if not found then raise exception 'phone_conflict';end if;
 elsif op='upload' then
    fmt:=v->>'mime';buf:=decode(v->>'content','base64');head:=encode(substring(buf from 1 for 12),'hex');
    if buf is null or octet_length(buf) not between 12 and 4194304 or not coalesce((
      (fmt='image/jpeg' and head like 'ffd8ff%') or (fmt='image/png' and head like '89504e470d0a1a0a%')
      or (fmt='image/webp' and head like '52494646________57454250') or (fmt='application/pdf' and head like '255044462d%')
      or (fmt='audio/mpeg' and (head like '494433%' or head ~ '^ff[ef][ab32]')) or (fmt='audio/wav' and head like '52494646________57415645')
      or (fmt='audio/ogg' and head like '4f676753%') or (fmt in ('audio/mp4','video/mp4') and head like '________66747970%')
      or (fmt in ('audio/webm','video/webm') and head like '1a45dfa3%')),false) then raise exception 'phone_file';end if;
    if (select count(*) from limiar_private.device_files where device=d.id)>=120 or
      (select coalesce(sum(octet_length(x.bytes)),0) from limiar_private.device_files x join limiar_private.devices h on x.device=h.id
       where h.campaign=c)+octet_length(buf)>25165824 then raise exception 'phone_limit';end if;
    insert into limiar_private.device_files(device,name,mime,bytes) values(d.id,btrim(v->>'name'),fmt,buf) returning id into rid;
 elsif op='download' then
    rid:=(v->>'file')::uuid;
    if not limiar_private.phone_file(c,d.id,rid,d.signal) then raise exception 'phone_denied';end if;
    return (select jsonb_build_object('mime',mime,'content',encode(bytes,'base64')) from limiar_private.device_files where id=rid);
 elsif op='remove' then
    rid:=(v->>'file')::uuid;
    if not exists(select from limiar_private.device_files where device=d.id and id=rid) then raise exception 'phone_denied';end if;
    if exists(select from limiar_private.device_messages where file_id=rid and (vanish is null or vanish>now()))
       or exists(select from limiar_private.device_apps where file_id=rid)
       or exists(select from limiar_private.device_events where file_id=rid and ends>now()) then raise exception 'phone_used';end if;
    delete from limiar_private.device_files where device=d.id and id=rid;
    update limiar_private.devices set settings=settings-'wallFile' where id=d.id and settings->>'wallFile'=rid::text;
 elsif not d.signal then raise exception 'phone_offline';
 elsif op='install' then
    rid:=(v->>'id')::uuid;
    if not exists(select from limiar_private.device_apps where id=rid and campaign=c and kind='app') then raise exception 'phone_denied';end if;
    update limiar_private.devices set installed=case when (v->>'on')::boolean then array_append(array_remove(installed,rid),rid)
       else array_remove(installed,rid) end where id=d.id;
 elsif op='ack' then
    update limiar_private.device_events set seen=true where device=d.id and id=(v->>'id')::uuid and starts<=now() and ends>now();
 elsif op='export' then return limiar_private.phone_export(d,v);
 elsif op in ('dial','answer','hangup','heartbeat') then return limiar_private.phone_voice(d,op,v);
 else return limiar_private.phone_chat(d,op,v);
 end if;
 perform limiar_private.phone_ping(c,array[d.id]);
 return jsonb_build_object('id',rid);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or invalid_parameter_value
 or numeric_value_out_of_range or check_violation or not_null_violation or unique_violation or foreign_key_violation then
 raise exception 'phone_invalid';
end $$;

revoke all on function limiar_private.phone_link(),limiar_private.phone_users(uuid),limiar_private.phone_ping(uuid,uuid[]),
 limiar_private.phone_blocked(uuid,uuid),limiar_private.phone_file(uuid,uuid,uuid,boolean),limiar_private.phone_admin(uuid,text,jsonb),
 limiar_private.phone_chat(limiar_private.devices,text,jsonb),limiar_private.phone_voice(limiar_private.devices,text,jsonb),
 limiar_private.phone_read(limiar_private.devices),limiar_private.phone_export(limiar_private.devices,jsonb),
 limiar_private.phone_request(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function limiar_private.phone_request(uuid,uuid,text,jsonb) to authenticated;
create function public.handset(p_campaign uuid,p_device uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.phone_request(p_campaign,p_device,p_action,p_data)
$$;
revoke all on function public.handset(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.handset(uuid,uuid,text,jsonb) to authenticated;
