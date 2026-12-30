-- Limiar OS. Os itens investigáveis são independentes das contas que interpretam NPCs.
alter table limiar_private.devices add column os jsonb not null default '{}',
 add column preferences jsonb not null default '{}', add column credits bigint not null default 0 check(credits>=0);
alter table limiar_private.device_files drop constraint device_files_bytes_check,
 add constraint device_files_bytes_check check(octet_length(bytes) between (case when mime='text/plain' then 1 else 12 end) and 4194304);
create table limiar_private.os_nodes (
 id uuid primary key default gen_random_uuid(), campaign uuid not null references public.campaigns on delete cascade,
 npc uuid references limiar_private.devices on delete cascade, parent uuid references limiar_private.os_nodes on delete cascade,
 kind text not null check(kind in ('profile','found','folder','file','chat','page','post','news','weather','mail','calendar','wallet',
  'record','scan','puzzle','spectrum','emf','match','flash','mission','assistant','template','rule')),
 title text not null check(length(btrim(title)) between 1 and 100),
 data jsonb not null, audience uuid[] not null default '{}', published boolean not null default false,
 media uuid references limiar_private.device_files on delete set null, verifier text,
 rev int not null default 1, removed boolean not null default false,
 created timestamptz not null default now(), changed timestamptz not null default now()
);
create index os_campaign on limiar_private.os_nodes(campaign,kind);
create index os_owner on limiar_private.os_nodes(npc);
create index os_parent on limiar_private.os_nodes(parent);
create index os_asset on limiar_private.os_nodes(media);
create table limiar_private.os_versions(
 node uuid references limiar_private.os_nodes on delete cascade,rev int, snapshot jsonb not null,
 primary key(node,rev)
);
create table limiar_private.os_progress(
 device uuid references limiar_private.devices on delete cascade,node uuid references limiar_private.os_nodes on delete cascade,
 rev int not null, attempts int not null default 0, unlocked boolean not null default false, opened timestamptz,
 fired timestamptz, matched boolean not null default false, decision text, primary key(device,node)
);
create index os_progress_node on limiar_private.os_progress(node);
create table limiar_private.os_runs(
 id uuid primary key default gen_random_uuid(),campaign uuid not null references public.campaigns on delete cascade,
 title text not null, steps jsonb not null,targets uuid[] not null, started timestamptz default now(),
 created timestamptz not null default now(), cursor_ms bigint not null default 0, span_ms int not null,
 intensity int check(intensity between 0 and 100),rev int not null default 1,ended timestamptz
);
create index os_runs_campaign on limiar_private.os_runs(campaign,created desc);
create table limiar_private.os_delivery(
 run uuid references limiar_private.os_runs on delete cascade,device uuid references limiar_private.devices on delete cascade,
 seen timestamptz,stage int, dismissed int[] not null default '{}',primary key(run,device)
);
create index os_delivery_device on limiar_private.os_delivery(device);
create table limiar_private.os_log(
 id bigint generated always as identity primary key,campaign uuid not null references public.campaigns on delete cascade,
 label text not null, at timestamptz not null default now()
);
create index os_log_campaign on limiar_private.os_log(campaign,id desc);
create table limiar_private.os_posts(
 id uuid primary key default gen_random_uuid(),node uuid references limiar_private.os_nodes on delete cascade,
 author uuid not null references limiar_private.devices on delete cascade, body text not null check(length(btrim(body)) between 1 and 500),
 at timestamptz not null default now()
);
create index os_comments on limiar_private.os_posts(node,at);
create index os_comment_author on limiar_private.os_posts(author);
create table limiar_private.os_trades(
 id uuid primary key default gen_random_uuid(), seller uuid not null references limiar_private.devices on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 80),price int not null check(price between 1 and 1000000),
 buyer uuid references limiar_private.devices on delete cascade,created timestamptz not null default now()
);
create index os_seller on limiar_private.os_trades(seller);
create index os_buyer on limiar_private.os_trades(buyer);
create table limiar_private.os_ledger(
 device uuid references limiar_private.devices on delete cascade, nonce uuid, amount int not null, label text not null,
 at timestamptz not null default now(),primary key(device,nonce)
);
create table limiar_private.os_trash(
 device uuid references limiar_private.devices on delete cascade,file_id uuid references limiar_private.device_files on delete cascade,primary key(device,file_id)
);
create index os_trash_file on limiar_private.os_trash(file_id);
do $$
declare t text;
begin
 foreach t in array array['nodes','versions','progress','runs','delivery','log','posts','trades','ledger','trash'] loop
  execute format('revoke all on limiar_private.os_%I from public,anon,authenticated',t);
  execute format('alter table limiar_private.os_%I enable row level security',t);
  execute format('create policy private_only on limiar_private.os_%I for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end $$;

create function limiar_private.os_targets(c uuid,v jsonb) returns uuid[]
language plpgsql stable security invoker set search_path='' as $$
declare ids uuid[]:=array(select distinct x::uuid from jsonb_array_elements_text(v) x);
begin
 if cardinality(ids)>64 or cardinality(ids)<>(select count(*) from limiar_private.phone_users(c) u where not u.npc and u.id=any(ids))
 then raise exception 'phone_denied';end if;
 return ids;
end $$;
create function limiar_private.os_asset(c uuid,f uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from limiar_private.device_files x join limiar_private.devices d on d.id=x.device where x.id=f and d.campaign=c and d.npc is not null)
$$;
create function limiar_private.os_number(val text,fallback int default 0) returns int language sql immutable set search_path='' as $$
 select case when val ~ '^-?[0-9]{1,8}$' then val::int else fallback end
$$;
create function limiar_private.os_stats(ch jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare base int; total int; nex int:=limiar_private.os_number(ch#>>'{progress,nex}'); levels int;
 origin text:=ch#>>'{trainingPlan,originId}'; loss int:=limiar_private.os_number(ch#>>'{combat,originUse,loss}');
begin
 base:=case lower(ch#>>'{identity,class}') when 'combatente' then 12 when 'especialista' then 16 when 'ocultista' then 20 end;
 levels:=case when nex>=99 then 20 else greatest(0,nex/5) end;
 total:=case when origin='cultista-arrependido' then base/2 else base end+greatest(0,levels-1)*base/4+case when origin='vitima' then levels else 0 end;
 return jsonb_build_object('nex',nex,'san',case when total>0 then greatest(0,100-floor(100.0*loss/total)) end,
    'hp',limiar_private.os_number(ch#>>'{resources,hp,current}',1),'pd',limiar_private.os_number(ch#>>'{resources,determination,current}'));
end $$;
create function limiar_private.os_position(r limiar_private.os_runs) returns bigint language sql stable set search_path='' as $$
 select least(r.span_ms,r.cursor_ms+case when r.started is null then 0 else greatest(0,floor(extract(epoch from now()-r.started)*1000)::bigint) end)
$$;

create function limiar_private.os_steps(c uuid,steps jsonb) returns int language plpgsql stable security invoker set search_path='' as $$
declare s jsonb;last_at int:=-1;span int:=0; k text;
begin
 if jsonb_typeof(steps) is distinct from 'array' or jsonb_array_length(steps) not between 1 and 24 then raise exception 'phone_invalid';end if;
 for s in select * from jsonb_array_elements(steps) loop
   if s-array['kind','element','color','text','sender','end','app','file','at','duration','speed','frequency','intensity','volume','chance']<>'{}'
    or coalesce(s->>'kind','') not in ('glitch','shatter','call','message','invade','black','noise','image','countdown','clock','app',
     'contact','corrupt','type','glyph','sticky','mirror','boot','signal','restore','heartbeat','spiral','runes','mist','echo','future','self','memory')
    or coalesce(s->>'element','') not in ('blood','death','energy','knowledge','fear')
    or coalesce(s->>'color','') !~ '^#[a-fA-F0-9]{6}$' or length(s->>'text')>1200 or length(s->>'sender')>75
    or coalesce(s->>'end','') not in ('timer','dismiss','answer')
    or jsonb_typeof(s->'text') is distinct from 'string' or jsonb_typeof(s->'sender') is distinct from 'string'
    or coalesce(s->>'app','') not in ('messages','calls','contacts','gallery','camera','notes','recorder','maps','browser','files','calculator','clock','store','alerts','limiar')
    or (s->>'file' is not null and not limiar_private.os_asset(c,(s->>'file')::uuid))
    then raise exception 'phone_invalid';end if;
   perform limiar_private.sigil_number(s,'at',0,86400),limiar_private.sigil_number(s,'duration',1,86400),
    limiar_private.sigil_number(s,'speed',25,300),limiar_private.sigil_number(s,'frequency',1,120);
   foreach k in array array['intensity','volume','chance'] loop perform limiar_private.sigil_number(s,k,0,100);end loop;
   if (s->>'at')::int<last_at then raise exception 'phone_invalid';end if;
   last_at:=(s->>'at')::int;span:=greatest(span,last_at+(s->>'duration')::int);
 end loop;
 return span*1000;
end $$;
create function limiar_private.os_start(c uuid,targets uuid[],title text,stages jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare span int:=limiar_private.os_steps(c,stages); key_id uuid; chosen jsonb;
begin
 if cardinality(targets)=0 or length(btrim(title)) not between 1 and 100 then raise exception 'phone_invalid';end if;
 if (select count(*) from limiar_private.os_runs r where r.campaign=c and r.ended is null and limiar_private.os_position(r)<r.span_ms)>=24
 then raise exception 'phone_limit';end if;
 select jsonb_agg(s||jsonb_build_object('enabled',random()*100<(s->>'chance')::int) order by n) into chosen
  from jsonb_array_elements(stages) with ordinality t(s,n);
 insert into limiar_private.os_runs(campaign,title,steps,targets,span_ms) values(c,title,chosen,targets,span) returning id into key_id;
 insert into limiar_private.os_delivery(run,device) select key_id,x from unnest(targets) x;
 insert into limiar_private.os_log(campaign,label) values(c,'Executou · '||title);
 perform limiar_private.phone_ping(c,targets);
 return key_id;
end $$;

-- Somente etapas ativas e liberadas. Não envia a sequência, o arquivo original ou os traços futuros.
create function limiar_private.os_frame(d limiar_private.devices) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r limiar_private.os_runs;pos bigint;i int;s jsonb;offset_ms int;duration_ms int;part jsonb;
 prior jsonb;result jsonb:='[]'; ignored int[];next_ms int;selected int;glyph jsonb;
begin
 for r in select * from limiar_private.os_runs t where t.campaign=d.campaign and d.id=any(t.targets)
   and t.ended is null and limiar_private.os_position(t)<t.span_ms order by t.created loop
   prior:=result;pos:=limiar_private.os_position(r);selected:=-1;
   select dismissed into ignored from limiar_private.os_delivery where run=r.id and device=d.id;
   for i in 0..jsonb_array_length(r.steps)-1 loop
    s:=r.steps->i;offset_ms:=pos-(s->>'at')::int*1000;duration_ms:=(s->>'duration')::int*1000;
    if offset_ms<0 then
      if r.started is not null then next_ms:=least(next_ms,-offset_ms+30);end if;
      exit;
    end if;
    selected:=i;
    if s->>'kind'='restore' and (s->>'enabled')::boolean then result:=prior;continue;end if;
    if offset_ms>=duration_ms or i=any(ignored) or not (s->>'enabled')::boolean then continue;end if;
    if r.started is not null then next_ms:=least(next_ms,duration_ms-offset_ms+15);end if;
    part:=(s-array['chance','enabled','at','file','answer','private','notes'])||jsonb_build_object('run',r.id,'stage',i,
     'rev',r.rev,'elapsed',offset_ms,'intensity',coalesce(r.intensity,(s->>'intensity')::int),'paused',r.started is null,
     'mime',(select mime from limiar_private.device_files where id=(s->>'file')::uuid));
    if s->>'kind'='glyph' then
     select coalesce(jsonb_agg(strokes->n order by n),'[]') into glyph from limiar_private.sigil_art,
       generate_series(0,least(99,floor(100.0*offset_ms/duration_ms)::int)) n where element=s->>'element';
     part:=part||jsonb_build_object('art',glyph);
     if r.started is not null then next_ms:=least(next_ms,850);end if;
    end if;
    result:=result||jsonb_build_array(part);
   end loop;
   update limiar_private.os_delivery set seen=now(),stage=selected where run=r.id and device=d.id and stage is distinct from selected;
 end loop;
 return jsonb_build_object('layers',result,'next',next_ms,'server',now());
end $$;

create function limiar_private.os_control(c uuid,op text,v jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r limiar_private.os_runs; ids uuid[]; previous uuid[]; pos bigint; new_pos int;
 action text:=v->>'action'; key_id uuid:=(v->>'id')::uuid;
begin
 if op='os_start' then
  return jsonb_build_object('id',limiar_private.os_start(c,limiar_private.os_targets(c,v->'targets'),v->>'title',v->'steps'));
 end if;
 select * into r from limiar_private.os_runs where campaign=c and id=key_id for update;
 if not found or r.rev is distinct from (v->>'rev')::int then raise exception 'phone_conflict';end if;
 previous:=r.targets;pos:=limiar_private.os_position(r);
 if action='stop' then r.ended:=now();r.started:=null;r.cursor_ms:=pos;
 elsif action='restart' then
  r.started:=now();r.ended:=null;r.cursor_ms:=0;
  update limiar_private.os_delivery set dismissed='{}',stage=null,seen=null where run=r.id;
 elsif action='pause' then r.cursor_ms:=pos;r.started:=null;
 elsif action='resume' then r.started:=now();r.cursor_ms:=pos;
 elsif action in ('next','prev') then
  select case when action='next' then min(t) filter(where t>pos) else max(t) filter(where t<(
   select max((q->>'at')::int*1000) from jsonb_array_elements(r.steps) q where (q->>'at')::int*1000<=pos)) end into new_pos
   from (select (x->>'at')::int*1000 t from jsonb_array_elements(r.steps) x) times;
  r.cursor_ms:=coalesce(new_pos,case when action='next' then r.span_ms else 0 end);
  if r.started is not null then r.started:=now();end if;
  update limiar_private.os_delivery set dismissed='{}',stage=null where run=r.id;
 elsif action='update' then
  ids:=limiar_private.os_targets(c,v->'targets');
  if cardinality(ids)=0 then raise exception 'phone_invalid';end if;
  r.targets:=ids;r.intensity:=limiar_private.sigil_number(v,'intensity',0,100);
  delete from limiar_private.os_delivery where run=r.id and not device=any(ids);
  insert into limiar_private.os_delivery(run,device) select r.id,x from unnest(ids) x on conflict do nothing;
 else raise exception 'phone_invalid';end if;
 update limiar_private.os_runs set started=r.started,cursor_ms=r.cursor_ms,ended=r.ended,targets=r.targets,
  intensity=r.intensity,rev=r.rev+1 where id=r.id;
 insert into limiar_private.os_log(campaign,label) values(c,action||' · '||r.title);
 perform limiar_private.phone_ping(c,previous||r.targets);
 return '{}';
end $$;

create function limiar_private.os_admin(c uuid,op text,v jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare n limiar_private.os_nodes; old limiar_private.os_nodes; ids uuid[]; snap limiar_private.os_nodes;
 x jsonb; k text; parent_id uuid; depth int:=0; actor_id uuid; amount int; mime text; buf bytea; a uuid;
begin
 if op='os_admin' then
   return jsonb_build_object('boards',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'title',m.name,
      'clues',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'title',q.title)) from limiar_private.clues q where q.mural_id=m.id),'[]'),
      'symbols',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.cfg->>'element')) from limiar_private.sigils s where s.board=m.id),'[]')))
       from limiar_private.murals m where m.campaign_id=c),'[]'),'items',coalesce((select jsonb_agg((to_jsonb(t)-'verifier')||jsonb_build_object('protected',t.verifier is not null)
      order by t.changed desc) from limiar_private.os_nodes t where campaign=c),'[]'),
    'runs',coalesce((select jsonb_agg(to_jsonb(y)) from (
      select id,title,rev,started,ended,span_ms,limiar_private.os_position(r) pos,targets,intensity,steps,
       coalesce((select jsonb_agg(jsonb_build_object('device',device,'seen',seen,'stage',stage,'dismissed',dismissed)) from limiar_private.os_delivery where run=r.id),'[]') delivery
      from limiar_private.os_runs r where campaign=c order by (ended is null and limiar_private.os_position(r)<span_ms) desc,created desc limit 40) y),'[]'),
    'history',coalesce((select jsonb_agg(to_jsonb(y)) from (select id,at,label from limiar_private.os_log where campaign=c order by id desc limit 100) y),'[]'),
    'lines',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'os',d.os,'balance',d.credits)) from limiar_private.devices d where d.campaign=c),'[]'),
    'media',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'npc',f.device,'name',f.name,'mime',f.mime,'created',f.created))
      from limiar_private.device_files f join limiar_private.devices d on d.id=f.device where d.campaign=c and d.npc is not null),'[]'),
    'templates',coalesce((select jsonb_agg(jsonb_build_object('title',t.title,'data',t.data,'kind',t.kind)) from limiar_private.os_nodes t
      join public.campaigns g on g.id=t.campaign where g.gm_id=auth.uid() and g.id<>c and t.kind in ('template','rule') and not t.removed),'[]'));
 end if;
 if op in ('os_start','os_control') then return limiar_private.os_control(c,op,v);end if;
 if op='os_config' then
   ids:=limiar_private.os_targets(c,v->'targets');x:=v->'settings';
   if cardinality(ids)<1 or jsonb_typeof(x) is distinct from 'object' or octet_length(x::text)>2000
    or x-array['strength','internet','integrity','activity','where','x','y','blocked','limiar']<>'{}'
    or coalesce(x->>'internet','') not in ('full','limited','off') or jsonb_typeof(x->'blocked') is distinct from 'array'
    or jsonb_typeof(x->'limiar') is distinct from 'boolean' or jsonb_typeof(x->'where') is distinct from 'string'
    or exists(select from jsonb_array_elements(x->'blocked') z where jsonb_typeof(z)<>'string') then raise exception 'phone_invalid';end if;
   foreach k in array array['strength','integrity','activity','x','y'] loop perform limiar_private.sigil_number(x,k,0,100);end loop;
   update limiar_private.devices set os=x where id=any(ids);
   perform limiar_private.phone_ping(c,ids);
   insert into limiar_private.os_log(campaign,label) values(c,'Ajustou dispositivos · '||cardinality(ids));
   return '{}';
 elsif op='os_credit' then
   ids:=limiar_private.os_targets(c,v->'targets');amount:=limiar_private.sigil_number(v,'amount',1,1000000);
   foreach a in array ids loop
    insert into limiar_private.os_ledger(device,nonce,amount,label) values(a,(v->>'nonce')::uuid,amount,'Crédito da campanha') on conflict do nothing;
    if found then update limiar_private.devices set credits=credits+amount where id=a;end if;
   end loop;
   perform limiar_private.phone_ping(c,ids);return '{}';
 elsif op='os_upload' then
   actor_id:=(v->>'npc')::uuid;
   if not exists(select from limiar_private.devices where campaign=c and id=actor_id and npc is not null) then raise exception 'phone_denied';end if;
   mime:=v->>'mime';
   if mime not in ('image/gif','text/plain') then return limiar_private.phone_request(c,actor_id,'upload',v);end if;
   buf:=decode(v->>'content','base64');
   if mime='image/gif' and encode(substring(buf from 1 for 6),'hex') not in ('474946383761','474946383961') then raise exception 'phone_file';end if;
   if mime='text/plain' then perform convert_from(buf,'UTF8');end if;
   if octet_length(buf)>4194304 or octet_length(buf)=0 then raise exception 'phone_file';end if;
   if (select count(*) from limiar_private.device_files where device=actor_id)>=120 or
    (select coalesce(sum(octet_length(f.bytes)),0) from limiar_private.device_files f join limiar_private.devices d on d.id=f.device
        where d.campaign=c)+octet_length(buf)>25165824 then raise exception 'phone_limit';end if;
   insert into limiar_private.device_files(device,name,mime,bytes) values(actor_id,v->>'name',mime,buf) returning id into a;
   return jsonb_build_object('id',a);
 elsif op='os_preview' then
   select jsonb_build_object('mime',f.mime,'content',encode(f.bytes,'base64')) into x from limiar_private.device_files f
    where f.id=(v->>'id')::uuid and limiar_private.os_asset(c,f.id);
   if not found then raise exception 'phone_denied';end if;
   return x;
 end if;
 if v->>'id' is not null then
   select * into old from limiar_private.os_nodes where id=(v->>'id')::uuid and campaign=c for update;
   if not found or old.rev is distinct from (v->>'rev')::int then raise exception 'phone_conflict';end if;
 end if;
 if op='os_grant' and old.id is not null then
   ids:=limiar_private.os_targets(c,v->'targets');
   insert into limiar_private.os_progress(device,node,rev,unlocked) select p,old.id,old.rev,true from unnest(ids) p
    on conflict(device,node) do update set rev=old.rev,unlocked=true,attempts=0;
   perform limiar_private.phone_ping(c,ids);return '{}';
 end if;
 if old.id is not null then
   insert into limiar_private.os_versions values(old.id,old.rev,to_jsonb(old));
   delete from limiar_private.os_versions where node=old.id and rev<old.rev-15;
 end if;
 n:=old;
 if op='os_undo' and old.id is not null then
   select (jsonb_populate_record(null::limiar_private.os_nodes,snapshot)).* into n from limiar_private.os_versions
      where node=old.id and rev=old.rev-1;
   if not found then raise exception 'phone_conflict';end if;
 elsif op='os_trash' and old.id is not null then n.removed:=not old.removed;
 elsif op='os_save' then
   n.kind:=v->>'kind';n.npc:=(v->>'npc')::uuid;n.title:=btrim(v->>'title');n.parent:=(v->>'parent')::uuid;
   n.data:=v->'data';n.published:=coalesce((v->>'published')::boolean,false);
   n.audience:=limiar_private.os_targets(c,v->'targets');n.media:=(v->>'media')::uuid;
   if v ? 'password' then
     if length(v->>'password')>64 then raise exception 'phone_invalid';end if;
     n.verifier:=case when length(v->>'password')>0 then extensions.crypt(v->>'password',extensions.gen_salt('bf',9)) end;
   end if;
 else raise exception 'phone_invalid';end if;
 if n.npc is not null and not exists(select from limiar_private.devices where id=n.npc and campaign=c and npc is not null)
    or n.media is not null and not limiar_private.os_asset(c,n.media)
    or n.kind in ('found','profile','chat') and n.npc is null then raise exception 'phone_denied';end if;
 if jsonb_typeof(n.data) is distinct from 'object' or octet_length(n.data::text)>44000 or
    (old.id is not null and old.kind<>n.kind) or
    (n.data->>'status'='protected' and n.verifier is null) or
    (n.data->>'status'='confidential' and cardinality(n.audience)=0) then raise exception 'phone_invalid';end if;
 if n.data->>'status'='temporary' and n.data->>'until' is null then raise exception 'phone_invalid';end if;
 if n.data->>'status'='fragmented' and coalesce(jsonb_array_length(n.data->'parts'),0)<1 then raise exception 'phone_invalid';end if;
 if n.data->>'skill' is not null and n.data->>'skill' not in ('tecnologia','investigacao','percepcao','ocultismo','intuicao','vontade') then raise exception 'phone_invalid';end if;
 if n.data->>'until' is not null then perform (n.data->>'until')::timestamptz;end if;
 if n.data->>'release' is not null then perform (n.data->>'release')::timestamptz;end if;
 if n.kind in ('template','rule') then perform limiar_private.os_steps(c,n.data->'steps');end if;
 if n.kind='rule' and (coalesce(n.data->>'trigger','') not in
    ('open','read','wrong','unlock','recover','play','success','failure','critical','ritual','place','san','nex','death','clock','clues','sigil','npc','delete','accept','reject')
    or n.data->>'trigger' in ('clues','sigil') and not exists(select from limiar_private.murals where campaign_id=c and id::text=n.data->>'board')
    or n.data->>'trigger' in ('clock','place') and nullif(n.data->>'match','') is null) then raise exception 'phone_invalid';end if;
 if n.data->>'profile' is not null and not exists(select from limiar_private.os_nodes j where j.campaign=c and j.kind='profile' and j.id::text=n.data->>'profile')
   then raise exception 'phone_denied';end if;
 if n.data->>'clue' is not null and not exists(select from limiar_private.clues q join limiar_private.murals b on q.mural_id=b.id
   where b.campaign_id=c and q.id::text=n.data->>'clue') then raise exception 'phone_denied';end if;
 if n.data ? 'parts' and exists(select from jsonb_array_elements_text(n.data->'parts') part where not exists(
    select from limiar_private.os_nodes j where j.campaign=c and j.id::text=part and j.id is distinct from old.id))
   then raise exception 'phone_denied';end if;
 foreach k in array array['thumb','alternate','partial'] loop
   if n.data->>k is not null and not limiar_private.os_asset(c,(n.data->>k)::uuid) then raise exception 'phone_denied';end if;
 end loop;
 if n.data ? 'messages' then
   for x in select * from jsonb_array_elements(n.data->'messages') loop
    if x->>'file' is not null and not limiar_private.os_asset(c,(x->>'file')::uuid) then raise exception 'phone_denied';end if;
    if x->>'send' is not null then perform (x->>'send')::timestamptz;end if;
   end loop;
 end if;
 if n.data ? 'variants' then
   for x in select * from jsonb_array_elements(n.data->'variants') loop
    if not limiar_private.os_asset(c,(x->>'file')::uuid) then raise exception 'phone_denied';end if;
   end loop;
 end if;
 parent_id:=n.parent;
 while parent_id is not null loop
  depth:=depth+1;
  if depth>8 or parent_id=old.id then raise exception 'phone_invalid';end if;
  select parent into parent_id from limiar_private.os_nodes where campaign=c and id=parent_id and kind in ('folder','found') and not removed;
  if not found then raise exception 'phone_denied';end if;
 end loop;
 if old.id is null then
  if (select count(*) from limiar_private.os_nodes where campaign=c)>=500 then raise exception 'phone_limit';end if;
  insert into limiar_private.os_nodes(campaign,npc,parent,kind,title,data,audience,published,media,verifier)
   values(c,n.npc,n.parent,n.kind,n.title,n.data,n.audience,n.published,n.media,n.verifier) returning * into n;
 else
  update limiar_private.os_nodes set npc=n.npc,parent=n.parent,title=n.title,data=n.data,media=n.media,
    verifier=n.verifier,audience=n.audience,published=n.published,removed=n.removed,changed=now(),rev=old.rev+1
    where id=old.id returning * into n;
 end if;
 insert into limiar_private.os_log(campaign,label) values(c,op||' · '||n.title);
 if n.kind not in ('rule','template') then perform limiar_private.phone_ping(c,null);end if;
 return jsonb_build_object('id',n.id,'rev',n.rev);
end $$;

-- O catálogo não contém mídia, anotações do mestre, respostas ou variantes.
create function limiar_private.os_gate(d limiar_private.devices,n limiar_private.os_nodes)
returns int language plpgsql stable set search_path='' as $$
declare a limiar_private.os_nodes:=n; is_locked boolean;locked boolean; depth int:=0; state text; x jsonb;
begin
 loop
   depth:=depth+1;x:=a.data;state:=x->>'status';
   if depth>12 or a.id is null or a.campaign<>d.campaign or not a.published or a.removed or a.kind in ('template','rule')
    or (cardinality(a.audience)>0 and not d.id=any(a.audience))
    or (x->>'release')::timestamptz>now() or (x->>'until')::timestamptz<=now()
    or (d.os->'blocked') ? a.kind
    or (a.kind in ('page','post','mail','news','weather') and (not d.signal or d.preferences->>'airplane'='true' or d.os->>'strength'='0' or d.os->>'internet'='off'))
    or (d.os->>'internet'='limited' and (a.kind='post' or x->>'category'='DeepWeb'))
    or a.kind='mission' and coalesce(d.os->>'limiar','false')<>'true'
    or a.kind='emf' and x->>'place' is distinct from d.os->>'where'
    then return 0;end if;
   if not exists(select from limiar_private.os_progress p where p.node=a.id and p.device=d.id and p.rev=a.rev and p.unlocked) then
     if state='hidden' then return 0;end if;
     locked:=a.verifier is not null or x->>'skill' is not null or state in ('deleted','corrupt')
      or (state='fragmented' and exists(select from jsonb_array_elements_text(x->'parts') k where not exists(
        select from limiar_private.os_progress p join limiar_private.os_nodes j on j.id=p.node and j.rev=p.rev
          where p.node::text=k and p.device=d.id and p.opened is not null and j.campaign=d.campaign and not j.removed)))
      or (x->>'clue' is not null and not exists(select from (select id,visibility,mural_id from limiar_private.clues) h join limiar_private.murals m on m.id=h.mural_id
        where m.published and m.campaign_id=d.campaign and h.id::text=x->>'clue'
         and limiar_private.clue_visible(h.id,h.visibility,auth.uid(),false)));
     if a.id=n.id then is_locked:=locked;end if;
     if locked and a.id<>n.id then return 0;end if;
   end if;
   exit when a.parent is null;
   select * into a from limiar_private.os_nodes where id=a.parent;
 end loop;
 return case when is_locked then 1 else 2 end;
end $$;

create function limiar_private.os_fire(d limiar_private.devices,event_name text,source_key text default '')
returns void language plpgsql set search_path='' as $$
declare n limiar_private.os_nodes; p limiar_private.os_progress; x jsonb; trigger_name text; matches boolean;
 stat jsonb; target limiar_private.os_nodes; threshold int; board_data jsonb; b uuid; hits int; r uuid; sym limiar_private.sigils;
begin
 for n in select * from limiar_private.os_nodes t where t.campaign=d.campaign and t.kind='rule' and t.published and not t.removed
   and (cardinality(t.audience)=0 or d.id=any(t.audience))
   and (t.data->>'trigger'=event_name or event_name='tick' and t.data->>'trigger' in ('san','nex','place','clock','clues','sigil','death'))
 loop
   x:=n.data;trigger_name:=x->>'trigger';
   select * into p from limiar_private.os_progress where device=d.id and node=n.id and rev=n.rev;
   if p.fired is not null and (coalesce(x->>'repeat','false')<>'true' or p.fired>now()-interval '3 seconds') then continue;end if;
   threshold:=limiar_private.os_number(x->>'threshold',1);
   if trigger_name in ('san','nex','death') then
    if stat is null then select limiar_private.os_stats(data) into stat from public.characters where id=d.agent;end if;
    matches:=case trigger_name when 'san' then (stat->>'san')::int<threshold when 'death' then (stat->>'hp')::int<=0 else (stat->>'nex')::int>=threshold end;
   elsif trigger_name='place' then matches:=d.os->>'where'=x->>'match';
   elsif trigger_name='clock' then matches:=to_char(timezone('UTC',now())+make_interval(mins=>d.offset_min),'HH24:MI')=x->>'match';
   elsif trigger_name in ('clues','sigil') then
    select id into b from limiar_private.murals where campaign_id=d.campaign and published and id::text=x->>'board';
    if not found then continue;end if;
    board_data:=limiar_private.sigil_read(d.campaign,b,null,false,'{}');
    if trigger_name='clues' then matches:=jsonb_array_length(board_data->'clues')>=threshold;
    else matches:=exists(select from jsonb_array_elements(board_data->'sigils') a where (a->>'percent')::int>=threshold
      and (nullif(x->>'source','') is null or a->>'id'=x->>'source'));end if;
   else matches:=nullif(x->>'source','') is null or x->>'source'=source_key;end if;
   if not coalesce(matches,false) then
    if p.matched then update limiar_private.os_progress set matched=false where device=d.id and node=n.id;end if;
    continue;
   end if;
   if p.matched and event_name='tick' then continue;end if;
   insert into limiar_private.os_progress as prev(device,node,rev,fired,matched) values(d.id,n.id,n.rev,now(),true)
     on conflict(device,node) do update set rev=n.rev,fired=now(),matched=true where prev.rev<>n.rev or prev.fired is null
       or (x->>'repeat'='true' and prev.fired<=now()-interval '3 seconds' and (event_name<>'tick' or not prev.matched));
   if not found then continue;end if;
   begin
    r:=limiar_private.os_start(d.campaign,case when trigger_name='ritual' and x->>'broadcast'='true' then
      array(select id from limiar_private.phone_users(d.campaign) where not npc) else array[d.id] end,n.title,x->'steps');
    if x->>'grant' is not null then
      select * into target from limiar_private.os_nodes where campaign=d.campaign and id::text=x->>'grant' and published and not removed;
      if found then
        insert into limiar_private.os_progress(device,node,rev,unlocked) values(d.id,target.id,target.rev,true)
         on conflict(device,node) do update set rev=target.rev,unlocked=true;
      end if;
    end if;
    if x->>'install'='true' then update limiar_private.devices set os=os||'{"limiar":true}'::jsonb where id=d.id;end if;
    if trigger_name='clues' and x->>'complete' is not null then
      update limiar_private.sigils set base=100,paused=true,revision=revision+1,clock_id=gen_random_uuid()
       where board=b and id::text=x->>'complete' and cfg->>'mode'='manual' and base<100;
      if found then update limiar_private.murals set version=version+1,updated_at=now() where id=b;
        insert into public.mural_events(user_id,campaign_id) select user_id,d.campaign from public.campaign_members where campaign_id=d.campaign
          on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();end if;
    end if;
   exception when raise_exception then
    insert into limiar_private.os_log(campaign,label) values(d.campaign,'Automação não executada · '||n.title||' · '||sqlerrm);
   end;
 end loop;
end $$;

create function limiar_private.os_content(d limiar_private.devices,op text,v jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare n limiar_private.os_nodes; g int; p limiar_private.os_progress; x jsonb; msg jsonb; ch jsonb; info jsonb;
 f uuid; m jsonb; msgs jsonb:='[]';i int:=-1; k text; skill text; att int;die int; bonus int;total int;tries int;
 outcome text; note text; ok boolean; altered boolean; stat jsonb; price int; answer text; partial boolean:=false;
begin
 select * into n from limiar_private.os_nodes where id=(v->>'id')::uuid and campaign=d.campaign;
 g:=limiar_private.os_gate(d,n);
 if g=0 then raise exception 'phone_denied';end if;
 if n.rev is distinct from (v->>'rev')::int then raise exception 'phone_conflict';end if;
 x:=n.data;
 select * into p from limiar_private.os_progress where device=d.id and node=n.id and rev=n.rev;
 skill:=coalesce(x->>'skill',case when x->>'status' in ('corrupt','deleted') then 'tecnologia' end);
 tries:=greatest(1,least(25,limiar_private.os_number(x->>'tries',case when skill is null then 8 else 3 end)));
 if op='os_open' and g=1 then
   if coalesce(p.attempts,0)>=tries then return jsonb_build_object('locked',true,'left',0);end if;
   if (n.verifier is null and skill is null) or x->>'clue' is not null and not exists(
     select from (select id,visibility,mural_id from limiar_private.clues) h join limiar_private.murals b on b.id=h.mural_id where b.published and b.campaign_id=d.campaign
      and h.id::text=x->>'clue' and limiar_private.clue_visible(h.id,h.visibility,auth.uid(),false))
     or (x->>'status'='fragmented' and exists(select from jsonb_array_elements_text(x->'parts') z where not exists(
       select from limiar_private.os_progress q join limiar_private.os_nodes j on j.id=q.node and q.rev=j.rev
         where q.device=d.id and q.node::text=z and q.opened is not null and not j.removed))) then raise exception 'os_locked';end if;
   ok:=n.verifier is null or (length(coalesce(v->>'code','')) between 1 and 64 and extensions.crypt(v->>'code',n.verifier)=n.verifier);
   outcome:=case when ok then 'success' else 'wrong' end;
   if ok and skill is not null then
     select data into ch from public.characters where id=d.agent and owner_id=auth.uid();
     att:=least(10,greatest(0,limiar_private.os_number(ch->'attributes'->>case when skill in ('percepcao','intuicao','vontade') then 'PRE' else 'INT' end,1)));
     bonus:=limiar_private.os_number(ch->'skills'->skill->>'training')+limiar_private.os_number(ch->'skills'->skill->>'others')+limiar_private.os_number(x->>'modifier');
     select case when att=0 then min(r) else max(r) end into die from
       (select floor(random()*20)::int+1 r from generate_series(1,case when att=0 then 2 else att end)) rolls;
     total:=die+bonus;ok:=total>=limiar_private.os_number(x->>'dt',15);
     outcome:=case when ok then 'success' when die=1 then 'critical' else 'failure' end;
     perform limiar_private.os_fire(d,outcome,n.id::text);
   elsif not ok then perform limiar_private.os_fire(d,'wrong',n.id::text);end if;
   insert into limiar_private.os_progress(device,node,rev,attempts,unlocked) values(d.id,n.id,n.rev,coalesce(p.attempts,0)+1,ok)
    on conflict(device,node) do update set rev=n.rev,attempts=excluded.attempts,unlocked=excluded.unlocked,decision=null,opened=null returning * into p;
   note:=x->>outcome;
   if not ok then
    return jsonb_build_object('locked',true,'note',note,'total',total,'die',die,'outcome',outcome,'left',tries-p.attempts,
       'partial',(select mime from limiar_private.device_files where id=(x->>'partial')::uuid));
   end if;
   perform limiar_private.os_fire(d,case when n.kind='found' then 'unlock' else 'recover' end,n.id::text);
   g:=2;perform limiar_private.phone_ping(d.campaign,array[d.id]);
 end if;
 if g=1 then
   if op='os_media' and v->>'slot'='partial' and p.attempts>0 and x->>'partial' is not null then partial:=true;
   else raise exception 'os_locked';end if;
 end if;
 if op='os_comment' and n.kind in ('post','page','profile') then
   if (select count(*) from limiar_private.os_posts where node=n.id)>=250 then raise exception 'phone_limit';end if;
   insert into limiar_private.os_posts(node,author,body) values(n.id,d.id,v->>'text');
   perform limiar_private.phone_ping(d.campaign,null);return '{}';
 elsif op='os_choice' and n.kind='mission' then
   price:=greatest(0,limiar_private.os_number(x->>'cost'));answer:=v->>'decision';
   if p.opened is null or p.decision is not null or coalesce(answer,'') not in ('accept','reject') then raise exception 'phone_conflict';end if;
   if answer='accept' and price>0 then
     if (v->>'confirmed')::int is distinct from price then raise exception 'phone_denied';end if;
     select data into ch from public.characters where owner_id=auth.uid() and id=d.agent for update;
     if not found or limiar_private.os_number(ch#>>'{resources,determination,current}')<price then raise exception 'os_funds';end if;
     update public.characters set data=jsonb_set(data,'{resources,determination,current}',to_jsonb((ch#>>'{resources,determination,current}')::int-price))
       where id=d.agent and owner_id=auth.uid();
   end if;
   update limiar_private.os_progress set decision=answer where device=d.id and node=n.id;
   perform limiar_private.os_fire(d,answer,n.id::text);
   perform limiar_private.phone_ping(d.campaign,array[d.id]);return '{}';
 elsif op='os_play' then
   if p.opened is null then raise exception 'phone_denied';end if;
   perform limiar_private.os_fire(d,'play',n.id::text);return '{}';
 elsif op='os_open' then
   insert into limiar_private.os_progress as t(device,node,rev,opened) values(d.id,n.id,n.rev,now())
     on conflict(device,node) do update set rev=n.rev,opened=now(),unlocked=t.rev=n.rev and t.unlocked,
      attempts=case when t.rev=n.rev then t.attempts else 0 end,decision=case when t.rev=n.rev then t.decision end returning * into p;
   perform limiar_private.os_fire(d,'open',n.id::text);
   if n.kind='chat' then perform limiar_private.os_fire(d,'read',n.id::text);end if;
 elsif op not in ('os_media','os_view') then raise exception 'phone_invalid';end if;
 if p.opened is null and not partial then raise exception 'os_locked';end if;
 select limiar_private.os_stats(data) into stat from public.characters where id=d.agent;
 altered:=x->>'status'='dynamic' and (stat->>'nex')::int>=limiar_private.os_number(x->>'threshold',50);
 select (z->>'file')::uuid into f from jsonb_array_elements(x->'variants') z where z->>'device'=d.id::text limit 1;
 f:=coalesce(f,case when altered then (x->>'alternate')::uuid end,n.media);
 if op='os_media' then
   case v->>'slot'
    when 'partial' then if not partial then raise exception 'phone_denied';end if;f:=(x->>'partial')::uuid;
    when 'thumb' then f:=(x->>'thumb')::uuid;
    when 'message' then
      msg:=x->'messages'->((v->>'index')::int);
      if msg->>'kind'='deleted' or (msg->>'send')::timestamptz>now() then raise exception 'phone_denied';end if;
      f:=(msg->>'file')::uuid;
    when 'main' then null;
    else raise exception 'phone_invalid';
   end case;
   if not limiar_private.os_asset(d.campaign,f) then raise exception 'phone_denied';end if;
   return (select jsonb_build_object('mime',mime,'content',encode(bytes,'base64')) from limiar_private.device_files where id=f);
 end if;
 for msg in select * from jsonb_array_elements(x->'messages') loop
  i:=i+1;
  if (msg->>'send')::timestamptz>now() then continue;end if;
  msgs:=msgs||jsonb_build_array(jsonb_build_object('sender',msg->>'sender','kind',msg->>'kind','at',msg->>'at','seen',msg->'seen','index',i)
   ||case when msg->>'kind'='deleted' then '{}'::jsonb else jsonb_build_object('body',msg->>'body','mime',(select mime from limiar_private.device_files where id=(msg->>'file')::uuid)) end);
 end loop;
 select coalesce(jsonb_object_agg(key,value),'{}') into info from jsonb_each(x) where key=any(array['description','author','created','changed','place','tags','category','format','level',
  'condition','alias','age','born','job','nation','address','number','email','organization','relations','bio','state','online','model','battery','broken','wall','apps','cost','participants','site','x','y','alarm','notice']);
 if n.kind='match' then
  select j.id::text into answer from limiar_private.os_nodes j where j.kind='profile' and j.campaign=d.campaign and j.id::text=x->>'profile'
   and limiar_private.os_gate(d,j)=2;
  if answer is not null then info:=info||jsonb_build_object('profile',answer);end if;
 end if;
 return jsonb_build_object('data',info||jsonb_build_object('body',case when altered then coalesce(x->>'otherText',x->>'body') else x->>'body' end),
   'note',note,'total',total,'die',die,'outcome',outcome,'messages',msgs,'decision',p.decision,'result',x->>p.decision,
   'mime',(select mime from limiar_private.device_files where id=f),'thumb',(select mime from limiar_private.device_files where id=(x->>'thumb')::uuid),
   'comments',coalesce((select jsonb_agg(jsonb_build_object('text',z.body,'name',u.label,'at',z.at) order by z.at) from limiar_private.os_posts z
     join limiar_private.phone_users(d.campaign) u on u.id=z.author where z.node=n.id),'[]'));
end $$;

create function limiar_private.os_index(d limiar_private.devices) returns jsonb language sql stable set search_path='' as $$
 with available as materialized(
   select t.*, limiar_private.os_gate(d,t) access from limiar_private.os_nodes t where campaign=d.campaign and published and not removed
    and kind not in ('rule','template')
 )
 select jsonb_build_object(
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'rev',t.rev,'parent',t.parent,'title',t.title,'kind',t.kind,
    'status',t.data->>'status','hint',t.data->>'hint','category',t.data->>'category','locked',t.access=1,'protected',t.verifier is not null and t.access=1,
    'skill',coalesce(t.data->>'skill',case when t.data->>'status' in ('corrupt','deleted') then 'tecnologia' end),'dt',coalesce(t.data->>'dt','15'),
    'read',p.opened is not null,'changed',t.changed,'tags',case when t.access=2 then t.data->>'tags' end)
    order by t.changed desc) from available t left join limiar_private.os_progress p on p.node=t.id and p.device=d.id and p.rev=t.rev
    where t.access>0),'[]'),
  'balance',d.credits,'preferences',d.preferences,'config',d.os,
  'history',coalesce((select jsonb_agg(to_jsonb(h)) from (select body,starts as at from limiar_private.device_events
     where device=d.id and starts<=now() and kind<>'vanish' order by starts desc limit 50) h),'[]'),
  'trash',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name)) from limiar_private.os_trash t
     join limiar_private.device_files f on f.id=t.file_id where t.device=d.id),'[]'),
  'people',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'label',u.label,'number',u.number,'npc',u.npc,
    'position',case when z.preferences->>'share'='true' and z.signal and coalesce(z.preferences->>'airplane','false')<>'true' then
      jsonb_build_object('x',z.os->'x','y',z.os->'y','where',z.os->>'where') end))
    from limiar_private.phone_users(d.campaign) u join limiar_private.devices z on z.id=u.id where not u.npc and u.id<>d.id),'[]'),
  'ledger',coalesce((select jsonb_agg(to_jsonb(h)) from (select amount,label,at from limiar_private.os_ledger
     where device=d.id order by at desc limit 60) h),'[]'),
  'trades',coalesce((select jsonb_agg(to_jsonb(q)) from (select t.* from limiar_private.os_trades t join limiar_private.phone_users(d.campaign) u
    on u.id=t.seller where t.buyer is null or d.id in (t.seller,t.buyer) order by t.created desc limit 120) q),'[]'))
$$;

create function limiar_private.os_trade(d limiar_private.devices,op text,v jsonb) returns jsonb language plpgsql set search_path='' as $$
declare deal limiar_private.os_trades; peer uuid; cost int; ref uuid:=(v->>'nonce')::uuid; recipient text; label text;
begin
 if op='os_sell' then
   if (select count(*) from limiar_private.os_trades where seller=d.id and buyer is null)>=20 then raise exception 'phone_limit';end if;
   insert into limiar_private.os_trades(id,seller,title,price) values(ref,d.id,v->>'title',(v->>'price')::int) on conflict do nothing;
 elsif op='os_cancel' then
   delete from limiar_private.os_trades where id=(v->>'id')::uuid and seller=d.id and buyer is null;
   if not found then raise exception 'phone_conflict';end if;
 else
   if exists(select from limiar_private.os_ledger where device=d.id and nonce=ref) then return '{}';end if;
   if op='os_buy' then
     update limiar_private.os_trades set buyer=d.id where id=(v->>'id')::uuid and buyer is null and seller<>d.id
        and price=(v->>'price')::int returning * into deal;
     if not found then raise exception 'phone_conflict';end if;
     peer:=deal.seller;cost:=deal.price;label:=deal.title;
   else
     peer:=(v->>'peer')::uuid;cost:=limiar_private.sigil_number(v,'amount',1,1000000);label:=left(coalesce(v->>'label','Repasse'),80);
   end if;
   select u.label into recipient from limiar_private.phone_users(d.campaign) u where u.id=peer and peer<>d.id and not u.npc;
   if not found then raise exception 'phone_denied';end if;
   if d.credits<cost then raise exception 'os_funds';end if;
   update limiar_private.devices set credits=credits+case when id=peer then cost else -cost end where id in (peer,d.id);
   insert into limiar_private.os_ledger values(d.id,ref,-cost,label||' · '||recipient,now()),(peer,gen_random_uuid(),cost,label||' · '||d.number,now());
 end if;
 perform limiar_private.phone_ping(d.campaign,null);return '{}';
end $$;

create function limiar_private.os_request(p_campaign uuid,p_device uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c uuid:=p_campaign;op text:=p_action;v jsonb:=p_data;d limiar_private.devices;actor uuid:=auth.uid();
 x jsonb; result jsonb; a uuid; f uuid; r limiar_private.os_runs; i int;offline boolean; peer uuid; target text; scene jsonb;
begin
 if op='list' then return limiar_private.phone_request(c,p_device,op,v);end if;
 if actor is null or op is null or jsonb_typeof(v) is distinct from 'object' or
   octet_length(v::text)>(case when op in ('upload','os_upload') then 5700000 else 48000 end)
   or not exists(select from public.campaign_members where campaign_id=c and user_id=actor)
 then raise exception 'phone_denied';end if;
 if op not in ('read','download','admin','history','os_admin','os_preview','os_view','os_media','os_index','os_frame','os_layer') then
    perform from public.campaigns where id=c for update;
 end if;
 if op in ('os_admin','os_start','os_control','os_config','os_credit','os_upload','os_preview','os_grant','os_undo','os_trash','os_save') then
   if not exists(select from public.campaigns where id=c and gm_id=actor) then raise exception 'phone_denied';end if;
   return limiar_private.os_admin(c,op,v);
 end if;
 if op in ('admin','npc','catalog','unpublish','control','effect','cancel','unsend') then
   return limiar_private.phone_request(c,p_device,op,v);
 end if;
 select z.* into d from limiar_private.devices z join limiar_private.phone_users(c) u on u.id=z.id where z.id=p_device and u.uid=actor;
 if not found then raise exception 'phone_denied';end if;
 if op='remove' and d.npc is not null then
   f:=(v->>'file')::uuid;
   if exists(select from limiar_private.os_nodes n where n.campaign=c and
       (n.media=f or position(f::text in n.data::text)>0 or exists(select from limiar_private.os_versions z
        where z.node=n.id and position(f::text in z.snapshot::text)>0)))
      or exists(select from limiar_private.os_runs t where t.campaign=c and t.ended is null
        and limiar_private.os_position(t)<t.span_ms and position(f::text in t.steps::text)>0)
   then raise exception 'phone_used';end if;
 end if;
 if d.npc is not null or d.suspended or d.battery=0 or d.pin_hash is not null and
   (d.ticket is null or d.expires<=now() or d.ticket::text is distinct from v->>'ticket') then
   if left(op,3)='os_' then raise exception 'phone_locked';end if;
   return limiar_private.phone_request(c,p_device,op,v);
 end if;
 if op='os_frame' then return limiar_private.os_frame(d);end if;
 if op in ('os_dismiss','os_layer') then
   select * into r from limiar_private.os_runs where campaign=c and id=(v->>'run')::uuid and d.id=any(targets) and ended is null;
   i:=(v->>'stage')::int;
   if r.id is null or r.rev is distinct from (v->>'rev')::int or not exists(select from jsonb_array_elements(limiar_private.os_frame(d)->'layers') l
      where l->>'run'=r.id::text and (l->>'stage')::int=i) then raise exception 'phone_conflict';end if;
   if op='os_dismiss' then
     if r.steps->i->>'end'='timer' then raise exception 'phone_denied';end if;
     update limiar_private.os_delivery set dismissed=array_append(dismissed,i) where run=r.id and device=d.id;
     perform limiar_private.phone_ping(c,array[d.id]);return '{}';
   end if;
   return limiar_private.os_admin(c,'os_preview',jsonb_build_object('id',r.steps->i->>'file'));
 end if;
 if op='os_preferences' then
    x:=v->'settings';
    if jsonb_typeof(x) is distinct from 'object' or octet_length(x::text)>1600 or
     exists(select from jsonb_each(x) e where e.key in ('share','economy','animated','quiet','airplane') and jsonb_typeof(e.value)<>'boolean') or
     (x ? 'model' and x->>'model' not in ('round','edge','compact')) or
     (x ? 'widget' and x->>'widget' not in ('clock','bank','weather','found','calendar')) or
     (x ? 'folders' and (jsonb_typeof(x->'folders')<>'object' or exists(
       select from jsonb_each(x->'folders') e where jsonb_typeof(e.value)<>'string' or length(e.value::text)>48))) or
     x-array['model','color','animated','airplane','share','economy','folders','quiet','widget','still']<>'{}' or
     (x ? 'color' and x->>'color' !~ '^#[a-fA-F0-9]{6}$') then raise exception 'phone_invalid';end if;
    update limiar_private.devices set preferences=x where id=d.id;
    perform limiar_private.phone_ping(c,null);return '{}';
 elsif op='os_bin' then
    f:=(v->>'id')::uuid;
    if not exists(select from limiar_private.device_files where device=d.id and id=f) then raise exception 'phone_denied';end if;
    if v->>'restore'='true' then delete from limiar_private.os_trash where device=d.id and file_id=f;
    else
      insert into limiar_private.os_trash values(d.id,f) on conflict do nothing;
      if found then perform limiar_private.os_fire(d,'delete',f::text);end if;
    end if;
    perform limiar_private.phone_ping(c,array[d.id]);return '{}';
 elsif op='os_ritual' then
    if not exists(select from public.characters h,jsonb_array_elements(h.data->'rituals') item where h.id=d.agent and h.owner_id=actor
        and item->>'id'=v->>'id') then raise exception 'phone_denied';end if;
    perform limiar_private.os_fire(d,'ritual',v->>'id');return '{}';
 end if;
 offline:=not d.signal or coalesce(d.preferences->>'airplane','false')='true' or coalesce(d.os->>'strength','100')='0';
 if op='os_index' then return limiar_private.os_index(d);end if;
 if op='os_symbols' then
   if d.os->>'limiar' is distinct from 'true' or d.os->'blocked' ? 'mission' then raise exception 'phone_denied';end if;
   select coalesce(jsonb_agg(entry),'[]') into x from (
    select s as entry from limiar_private.murals b
      cross join lateral jsonb_array_elements(limiar_private.sigil_read(c,b.id,null,false,'{}')->'sigils') s
       where b.campaign_id=c and b.published and exists(select from limiar_private.sigils z where z.board=b.id)
       limit 16) shown;
   return jsonb_build_object('symbols',x);
 end if;
 if op in ('os_pay','os_buy','os_sell','os_cancel','os_comment','send','dial','history','seen','typing','room','delivered')
    and (offline or d.os->>'internet'='off') then raise exception 'phone_offline';end if;
 if op in ('os_pay','os_buy','os_sell','os_cancel') then
    if d.os->'blocked' ? (case when op='os_pay' then 'bank' else 'market' end) then raise exception 'phone_denied';end if;
    return limiar_private.os_trade(d,op,v);
 end if;
 if op in ('os_open','os_view','os_media','os_choice','os_comment','os_play') then return limiar_private.os_content(d,op,v);end if;
 if op='read' then
    perform limiar_private.os_fire(d,'tick');
    scene:=limiar_private.os_frame(d);
    if exists(select from jsonb_array_elements(scene->'layers') l where l->>'kind'='signal') then offline:=true;end if;
    d.signal:=not offline and coalesce(d.os->>'internet','full')<>'off';
    result:=limiar_private.phone_read(d);
    return result||jsonb_build_object('config',d.os,'preferences',d.preferences,'scene',scene,'files',
      coalesce((select jsonb_agg(q) from jsonb_array_elements(result->'files') q
       where not exists(select from limiar_private.os_trash t where t.device=d.id and t.file_id::text=q->>'id')),'[]'));
 end if;
 if op in ('send','dial','history','seen','room') and exists(select from jsonb_array_elements(limiar_private.os_frame(d)->'layers') l
    where l->>'kind'='signal') then raise exception 'phone_offline';end if;
 if op in ('send','room','dial','history') and d.os->'blocked' ? (case when op='dial' then 'calls' else 'messages' end)
    then raise exception 'phone_denied';end if;
 if op='send' and exists(select from limiar_private.device_messages where sender=d.id and nonce=(v->>'nonce')::uuid) then
   return limiar_private.phone_request(c,p_device,op,v);
 end if;
 result:=limiar_private.phone_request(c,p_device,op,v);
 if op in ('seen','send') then
   select z.id into peer from limiar_private.device_conversation_members h join limiar_private.devices z on h.device=z.id
      where h.room=(v->>'room')::uuid and z.npc is not null and z.campaign=c limit 1;
   if op='seen' then perform limiar_private.os_fire(d,'read',coalesce(peer::text,''));end if;
   if peer is not null and op='send' then
     perform limiar_private.os_fire(d,'npc',peer::text);
     if (select count(*) from limiar_private.device_conversation_members where room=(v->>'room')::uuid)=2 then
       select left(btrim(n.data->>'autoReply'),2000) into target from limiar_private.os_nodes n
        where n.campaign=c and n.npc=peer and n.kind='profile' and limiar_private.os_gate(d,n)=2 order by n.changed desc limit 1;
       if length(target)>0 then
         insert into limiar_private.device_messages(sender,room,nonce,body,sent) values(peer,(v->>'room')::uuid,gen_random_uuid(),target,now()+interval '2 seconds');
       end if;
     end if;
   end if;
 end if;
 return result;
end $$;
do $$ declare fn regprocedure;
begin
 for fn in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace s on s.oid=p.pronamespace
  where s.nspname='limiar_private' and left(p.proname,3)='os_' loop
    execute format('revoke all on function %s from public,anon,authenticated',fn);
 end loop;
end $$;
revoke all on function limiar_private.phone_request(uuid,uuid,text,jsonb) from authenticated;
grant execute on function limiar_private.os_request(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.handset(p_campaign uuid,p_device uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.os_request(p_campaign,p_device,p_action,p_data)
$$;
