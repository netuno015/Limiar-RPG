-- Extensão incremental da RPC handset. Dados privados nunca vão para o canal de avisos.
alter table limiar_private.devices
 add column app_prefs jsonb not null default '{}',
 add column app_policy jsonb not null default '{}',
 add column app_previous jsonb, add column policy_rev int not null default 0;
alter table limiar_private.device_contacts add column details jsonb not null default '{}';
alter table limiar_private.device_conversation_members add column prefs jsonb not null default '{}';
alter table limiar_private.device_messages
 add column details jsonb not null default '{}', add column single_use boolean not null default false,
 add column hidden_body text, add column hidden_file uuid references limiar_private.device_files on delete set null,
 add column reactions jsonb not null default '{}', add column viewed uuid[] not null default '{}';
create index msg_special_file on limiar_private.device_messages(hidden_file);
create table limiar_private.app_folders(
 id uuid primary key default gen_random_uuid(),device uuid not null references limiar_private.devices on delete cascade,
 parent uuid references limiar_private.app_folders on delete cascade,title text not null check(length(btrim(title)) between 1 and 50),
 verifier text, attempts int not null default 0, retry timestamptz, sid uuid, until_at timestamptz
);
create index folder_parent on limiar_private.app_folders(parent);
create index folder_device on limiar_private.app_folders(device);
alter table limiar_private.device_files add column folder uuid references limiar_private.app_folders on delete set null,
 add column info jsonb not null default '{}', add column opened timestamptz;
create index media_folder on limiar_private.device_files(folder);
alter table limiar_private.device_notes add column info jsonb not null default '{}',
 add column revisions jsonb not null default '[]',add column vault uuid references limiar_private.app_folders on delete set null,
 add column writers uuid[] not null default '{}';
create index note_folder on limiar_private.device_notes(vault);
create table limiar_private.app_records(
 id uuid primary key default gen_random_uuid(),device uuid not null references limiar_private.devices on delete cascade,
 category text not null check(category in ('mail','draft','task','account','invoice','post','marker','card','alarm','site','terminal','line','zone','clipboard','template','comment')),
 title text not null check(length(btrim(title)) between 1 and 110),body text not null check(length(body)<=5000),
 data jsonb not null default '{}', audience uuid[] not null, public_feed boolean not null default false,
 attachment uuid references limiar_private.device_files on delete set null,
 created timestamptz not null default now(), delivery timestamptz not null default now(),
 revision integer not null default 1,balance integer not null default 0 check(balance>=0),settled timestamptz
);
create index app_record_file on limiar_private.app_records(attachment);
create index app_record_author on limiar_private.app_records(device,category,delivery);
create index app_record_people on limiar_private.app_records using gin(audience);
create table limiar_private.app_flags(
 device uuid references limiar_private.devices on delete cascade, record uuid references limiar_private.app_records on delete cascade,
 data jsonb not null,primary key(device,record)
);
create index app_flags_record on limiar_private.app_flags(record);
create table limiar_private.app_meet(
 id uuid primary key default gen_random_uuid(),campaign uuid references public.campaigns on delete cascade,
 host uuid references limiar_private.devices on delete cascade, invited uuid[] not null,active uuid[] not null,
 ends timestamptz not null,started timestamptz not null default now()
);
create index app_meet_host on limiar_private.app_meet(host);
create index app_meet_live on limiar_private.app_meet(campaign,ends);
create table limiar_private.app_rtc(
 meet uuid references limiar_private.app_meet on delete cascade,source uuid references limiar_private.devices on delete cascade,
 target uuid references limiar_private.devices on delete cascade,description text not null check(length(description) between 10 and 18000),
 primary key(meet,source,target)
);
create index app_rtc_from on limiar_private.app_rtc(source);
create index app_rtc_to on limiar_private.app_rtc(target);
do $$ declare t text;
begin
 foreach t in array array['app_folders','app_records','app_flags','app_meet','app_rtc'] loop
   execute format('revoke all on limiar_private.%I from public,anon,authenticated',t);
   execute format('alter table limiar_private.%I enable row level security',t);
   execute format('create policy private_only on limiar_private.%I for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end $$;

create function limiar_private.app_folder_open(dev uuid,folder_id uuid,session_id uuid) returns boolean
language plpgsql stable set search_path='' as $$
declare f limiar_private.app_folders; depth int:=0;
begin
 while folder_id is not null loop
  depth:=depth+1;
  select * into f from limiar_private.app_folders where device=dev and id=folder_id;
  if not found or depth>12 or f.verifier is not null and (session_id is null or session_id is distinct from f.sid or coalesce(f.until_at,'-infinity')<=now()) then return false;end if;
  folder_id:=f.parent;
 end loop;
 return true;
end $$;

alter table limiar_private.os_progress add column examined_rev integer;

create function limiar_private.app_inspect(d limiar_private.devices,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare board_id uuid; n limiar_private.os_nodes; detail limiar_private.os_progress; a text:=v->>'action';
begin
 select * into n from limiar_private.os_nodes where campaign=d.campaign and id=(v->>'id')::uuid;
 if not found or n.rev is distinct from (v->>'rev')::int or limiar_private.os_gate(d,n) is distinct from 2 then raise exception 'phone_denied';end if;
 select * into detail from limiar_private.os_progress where node=n.id and device=d.id and rev=n.rev and opened is not null for update;
 if not found then raise exception 'os_locked';end if;
 if detail.examined_rev=n.rev then return jsonb_build_object('text',n.data->>'finding');end if;
 if a in ('zoom','negative','brightness','contrast','night','thermal','paranormal','metadata','compare','reverse') and a=n.data->>'reveal'
   and nullif(n.data->>'finding','') is not null and (a<>'zoom' or
    abs((v->>'x')::numeric-coalesce((n.data->>'focusX')::int,50))<=10 and abs((v->>'y')::numeric-coalesce((n.data->>'focusY')::int,50))<=10) then
   update limiar_private.os_progress set examined_rev=n.rev where node=n.id and device=d.id;
   if nullif(n.data->>'discoverSymbol','') is not null then
     update limiar_private.sigils s set base=100,paused=true,revision=s.revision+1,clock_id=gen_random_uuid()
       from limiar_private.murals m where s.board=m.id and m.campaign_id=d.campaign and m.published
       and s.id::text=n.data->>'discoverSymbol' and s.cfg->>'mode'='manual' and s.base<100 returning s.board into board_id;
     if found then
       update limiar_private.murals set version=version+1,updated_at=now() where id=board_id;
       insert into public.mural_events(user_id,campaign_id) select user_id,d.campaign from public.campaign_members where campaign_id=d.campaign
          on conflict(user_id,campaign_id) do update set revision=gen_random_uuid();
     end if;
   end if;
   perform limiar_private.phone_ping(d.campaign,array[d.id]);
   return jsonb_build_object('text',n.data->>'finding');
 end if;
 return '{}';
end $$;

-- A compra e a inclusão na ficha fazem parte da mesma transação.
create function limiar_private.app_buy(d limiar_private.devices,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare deal limiar_private.os_trades; bag jsonb; token uuid:=(v->>'nonce')::uuid;
begin
 if token is null or d.agent is null then raise exception 'phone_denied';end if;
 if exists(select from limiar_private.os_ledger l where l.device=d.id and l.nonce=token) then return '{}';end if;
 select coalesce(data->'inventory','[]'::jsonb) into bag from public.characters where id=d.agent and owner_id=auth.uid() for update;
 if not found or jsonb_typeof(bag)<>'array' or jsonb_array_length(bag)>=300 then raise exception 'phone_limit';end if;
 perform limiar_private.os_request(d.campaign,d.id,'os_buy',v);
 select * into strict deal from limiar_private.os_trades where id=(v->>'id')::uuid and buyer=d.id;
 update public.characters set data=jsonb_set(data,'{inventory}',bag||jsonb_build_array(jsonb_build_object(
   'id',gen_random_uuid(),'name',deal.title,'schema',2,'category','I','weight',0,'quantity',1,
   'notes','Limiar Market · '||deal.price||' créditos','effects','[]'::jsonb)))
   where id=d.agent and owner_id=auth.uid();
 if not found then raise exception 'phone_denied';end if;
 return '{}';
end $$;

create function limiar_private.app_key(k text) returns text language sql immutable set search_path='' as $$
 select case when k in ('account','invoice','card') then 'bank' when k='draft' then 'mail' when k='comment' then 'post'
   when k in ('marker','zone') then 'maps' when k='line' then 'calls' when k in ('site','page') then 'browser'
   when k='mission' then 'limiar' when k in ('folder','file') then 'files' else k end
$$;

create or replace function limiar_private.os_fire(d limiar_private.devices,event_name text,source_key text default '')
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
   elsif trigger_name='clock' then matches:=to_char(timezone('UTC',coalesce((d.app_policy->>'virtual')::timestamptz+(now()-(d.app_policy->>'base')::timestamptz)*(d.app_policy->>'speed')::float,now()))+make_interval(mins=>d.offset_min),'HH24:MI')=x->>'match';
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

create function limiar_private.app_files(d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare sid_key uuid:=(v->>'sid')::uuid; folder_id uuid:=(v->>'folder')::uuid; f limiar_private.app_folders;
 entry limiar_private.device_files; fid uuid;items uuid[]; code text:=v->>'code'; extra jsonb:=v->'info';
 source jsonb; raw bytea; display text; fmt text; n limiar_private.device_notes; result jsonb; chosen uuid[];
begin
 if op='app_unlock' then
  select * into f from limiar_private.app_folders where id=folder_id and device=d.id for update;
  if not found or f.verifier is null or sid_key is null or not limiar_private.app_folder_open(d.id,f.parent,sid_key) then raise exception 'phone_denied';end if;
  if f.retry>now() then raise exception 'phone_retry';end if;
  if length(coalesce(code,'')) not between 1 and 64 or extensions.crypt(code,f.verifier) is distinct from f.verifier then
    update limiar_private.app_folders set attempts=(attempts+1)%5,retry=case when attempts>=4 then now()+interval '1 minute' end where id=folder_id;
    return jsonb_build_object('error','phone_pin');
  end if;
  update limiar_private.app_folders set sid=sid_key,until_at=now()+interval '15 minutes',attempts=0,retry=null where id=folder_id;
  return '{}';
 end if;
 if not limiar_private.app_folder_open(d.id,folder_id,sid_key) then raise exception 'os_locked';end if;
 if op='app_folder' then
   if d.npc is not null and length(code)>0 then raise exception 'phone_denied';end if;
   if length(code)>64 then raise exception 'phone_invalid';end if;
   if (select count(*) from limiar_private.app_folders where device=d.id)>=80 or (with recursive ancestors as (select id,parent from limiar_private.app_folders where id=folder_id union all select a.id,a.parent from limiar_private.app_folders a join ancestors p on p.parent=a.id) select count(*) from ancestors)>=12 then raise exception 'phone_limit';end if;
   insert into limiar_private.app_folders(device,parent,title,verifier) values(d.id,folder_id,v->>'title',
     case when length(code)>0 then extensions.crypt(code,extensions.gen_salt('bf',9)) end) returning id into fid;
   if not exists(select from limiar_private.app_folders where id=fid and verifier is not null)
    and not limiar_private.app_folder_open(d.id,fid,sid_key) then raise exception 'phone_limit';end if;
 elsif op='app_folder_manage' then
   if v->>'action'='lock' then update limiar_private.app_folders set sid=null,until_at=null where id=folder_id and device=d.id;
   elsif v->>'action'='delete' then
    if exists(select from limiar_private.device_files where folder=folder_id) or exists(select from limiar_private.app_folders where parent=folder_id)
       or exists(select from limiar_private.device_notes where vault=folder_id) then raise exception 'phone_used';end if;
    delete from limiar_private.app_folders where id=folder_id and device=d.id;
   else update limiar_private.app_folders set title=v->>'title' where id=folder_id and device=d.id;end if;
 elsif op='app_note' then
   if jsonb_typeof(extra) is distinct from 'object' or octet_length(extra::text)>16000 or extra-array['ink','link','tags','assets','pinned']<>'{}' or
      exists(select from jsonb_each(extra) z where z.key in ('ink','link','tags') and jsonb_typeof(z.value)<>'string') or
      extra->>'ink' ~ '[^ML0-9 -]' or jsonb_typeof(extra->'pinned')<>'boolean' or jsonb_typeof(extra->'assets')<>'array' or
      exists(select from jsonb_array_elements(extra->'assets') z where jsonb_typeof(z)<>'string') then raise exception 'phone_invalid';end if;
   if v->>'id' is not null then
     select * into n from limiar_private.device_notes where id=(v->>'id')::uuid for update;
     if not found or (n.device<>d.id and (not d.id=any(n.writers) or n.vault is not null or folder_id is not null or
         not exists(select from limiar_private.phone_users(d.campaign) u where u.id=n.device) or limiar_private.phone_blocked(d.id,n.device)))
        or not limiar_private.app_folder_open(n.device,n.vault,sid_key) then raise exception 'phone_denied';end if;
     if n.revision is distinct from (v->>'revision')::int then raise exception 'phone_conflict';end if;
   end if;
   if n.device<>d.id then
     if (extra->'assets') is distinct from (n.info->'assets') then raise exception 'phone_denied';end if;
   elsif jsonb_array_length(extra->'assets')>12 or exists(
     select from jsonb_array_elements_text(extra->'assets') asset where not exists(
       select from limiar_private.device_files z where z.device=d.id and z.id=asset::uuid
       and limiar_private.app_folder_open(d.id,z.folder,sid_key)
       and (limiar_private.app_folder_open(d.id,z.folder,null) or folder_id=z.folder))) then raise exception 'phone_denied';end if;
   chosen:=case when n.device<>d.id then n.writers else array(select distinct t::uuid from jsonb_array_elements_text(v->'writers') t) end;
   if cardinality(chosen)>16 or folder_id is not null and cardinality(chosen)>0 or
    cardinality(chosen)<>(select count(*) from limiar_private.phone_users(d.campaign) u where u.id=any(chosen) and u.id<>coalesce(n.device,d.id)
      and not limiar_private.phone_blocked(u.id,coalesce(n.device,d.id))) then raise exception 'phone_denied';end if;
   if n.id is null then
    result:=limiar_private.phone_request(d.campaign,d.id,'note',v||jsonb_build_object('folder',coalesce(v->>'tag','')));
    fid:=(result->>'id')::uuid;
    update limiar_private.device_notes set info=extra,vault=folder_id,writers=chosen where id=fid;
   else
    update limiar_private.device_notes set info=extra,vault=folder_id,writers=chosen,
      revisions=jsonb_build_array(jsonb_build_object('body',n.body,'info',n.info,'changed',n.changed))||
        case when jsonb_array_length(n.revisions)>=8 then n.revisions-7 else n.revisions end,
      body=v->>'body',folder=coalesce(v->>'tag',''),revision=revision+1,changed=now() where id=n.id;
    fid:=n.id;
   end if;
   perform limiar_private.phone_ping(d.campaign,coalesce(n.writers,'{}')||chosen||array[coalesce(n.device,d.id)]);
   return jsonb_build_object('id',fid,'revision',coalesce(n.revision,0)+1);
 elsif op='app_note_asset' then
   select z.* into entry from limiar_private.device_notes a join limiar_private.device_files z on z.device=a.device
    join limiar_private.phone_users(d.campaign) u on u.id=a.device
    where a.id=(v->>'id')::uuid and a.vault is null and d.id=any(a.writers) and not limiar_private.phone_blocked(d.id,a.device)
      and z.id=(v->>'file')::uuid and a.info->'assets' ? z.id::text and limiar_private.app_folder_open(a.device,z.folder,null)
      and not exists(select from limiar_private.os_trash b where b.file_id=z.id);
   if not found then raise exception 'phone_denied';end if;
   return jsonb_build_object('mime',entry.mime,'content',encode(entry.bytes,'base64'));
 elsif op='app_note_history' then
   select * into n from limiar_private.device_notes where device=d.id and id=(v->>'id')::uuid;
   if not found or not limiar_private.app_folder_open(d.id,n.vault,sid_key) then raise exception 'phone_denied';end if;
   return jsonb_build_object('items',n.revisions);
 elsif op='app_files' then
   items:=array(select distinct z::uuid from jsonb_array_elements_text(v->'ids') z);
   if cardinality(items) not between 1 and 120 or octet_length(extra::text)>16000 then raise exception 'phone_invalid';end if;
   foreach fid in array items loop
     select * into entry from limiar_private.device_files where id=fid and device=d.id;
     if not found or not limiar_private.app_folder_open(d.id,entry.folder,sid_key) then raise exception 'phone_denied';end if;
     if v->>'action'='move' then
       if folder_id is not null and exists(select from limiar_private.devices where id=d.id and settings->>'wallFile'=fid::text) then raise exception 'phone_used';end if;
       update limiar_private.device_files set folder=folder_id where id=fid;
     elsif v->>'action'='rename' then update limiar_private.device_files set name=btrim(v->>'title') where id=fid;
     elsif v->>'action'='metadata' and jsonb_typeof(extra)='object' then update limiar_private.device_files set info=extra where id=fid;
     elsif v->>'action'='recent' then update limiar_private.device_files set opened=now() where id=fid;
     elsif v->>'action'='bin' then perform limiar_private.os_request(d.campaign,d.id,'os_bin',v||jsonb_build_object('id',fid));
     else raise exception 'phone_invalid';end if;
   end loop;
 elsif op='app_copy' then
   if v->>'node' is not null then
    source:=limiar_private.os_content(d,'os_media',jsonb_build_object('id',v->>'node','rev',v->'rev','slot','main'));
    raw:=decode(source->>'content','base64');fmt:=source->>'mime';
    select left(title,96) into display from limiar_private.os_nodes where id=(v->>'node')::uuid;
   elsif v->>'record' is not null then
    select m.bytes,m.name,m.mime into raw,display,fmt from limiar_private.app_records a join limiar_private.device_files m on m.id=a.attachment
     where not ((d.os->'blocked') ? limiar_private.app_key(a.category)) and a.id=(v->>'record')::uuid and (a.device=d.id and limiar_private.app_folder_open(d.id,m.folder,sid_key) or (a.device<>d.id and a.delivery<=now() and (d.id=any(a.audience) or a.public_feed)))
      and exists(select from limiar_private.phone_users(d.campaign) u where u.id=a.device and not limiar_private.phone_blocked(u.id,d.id));
   else
    select * into entry from limiar_private.device_files where id=(v->>'file')::uuid;
    if not found or not limiar_private.phone_file(d.campaign,d.id,entry.id,true) or entry.device=d.id and not limiar_private.app_folder_open(d.id,entry.folder,sid_key)
      then raise exception 'phone_denied';end if;
    raw:=entry.bytes;fmt:=entry.mime;display:=left('Cópia · '||entry.name,96);
    if entry.device=d.id then folder_id:=entry.folder;end if;
   end if;
   if raw is null then raise exception 'phone_denied';end if;
   if (select count(*) from limiar_private.device_files where device=d.id)>=120 or
    (select coalesce(sum(octet_length(m.bytes)),0) from limiar_private.device_files m join limiar_private.devices z on z.id=m.device where z.campaign=d.campaign)+octet_length(raw)>25165824
     then raise exception 'phone_limit';end if;
   insert into limiar_private.device_files(device,name,mime,bytes,folder) values(d.id,display,fmt,raw,folder_id) returning id into fid;
 else raise exception 'phone_invalid';end if;
 perform limiar_private.phone_ping(d.campaign,array[d.id]);
 return jsonb_build_object('id',fid);
end $$;

create function limiar_private.app_data(d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare r limiar_private.app_records; kind text:=v->>'category'; ref uuid:=(v->>'id')::uuid;
 targets uuid[]:=array(select distinct k::uuid from jsonb_array_elements_text(v->'audience') k);
 info jsonb:=coalesce(v->'data','{}'); cost int; dir int; token_id uuid:=(v->>'nonce')::uuid;who uuid;
 f uuid:=(v->>'file')::uuid; delivery_at timestamptz:=greatest(now(),(v->>'delivery')::timestamptz); broadcast boolean;
begin
 if op in ('app_save','app_flag') and (jsonb_typeof(info)<>'object' or exists(select from jsonb_each(info) e
       where jsonb_typeof(e.value) not in ('string','number','boolean'))) then raise exception 'phone_invalid';end if;
 if op='app_list' then
   return jsonb_build_object('items',coalesce((select jsonb_agg(val) from (
    select jsonb_build_object('id',a.id,'title',a.title,'body',a.body,'data',a.data,'category',a.category,'mine',a.device=d.id,
      'owner',case when a.data->>'anonymous'='true' and a.device<>d.id then null else a.device end,'audience',case when a.device=d.id then to_jsonb(a.audience) end,
      'sender',case when a.data->>'anonymous'='true' and a.device<>d.id then 'Desconhecido' else u.label end,
      'at',a.delivery,'revision',a.revision,'balance',a.balance,'settled',a.settled,'flags',coalesce(t.data,'{}'),
      'file',case when a.attachment is not null then m.name end,'fileId',case when a.device=d.id then m.id end) val
     from limiar_private.app_records a join limiar_private.phone_users(d.campaign) u on u.id=a.device
      left join limiar_private.app_flags t on t.record=a.id and t.device=d.id
      left join limiar_private.device_files m on m.id=a.attachment
     where not ((d.os->'blocked') ? limiar_private.app_key(a.category)) and (a.category=kind or (v->'types') ? a.category) and (a.device=d.id or
      (a.delivery<=now() and (a.public_feed or d.id=any(a.audience)) and not limiar_private.phone_blocked(d.id,a.device)))
      and coalesce(t.data->>'removed','false')<>'true'
     order by a.delivery desc limit 300) rows),'[]'));
 end if;
 if ref is not null then
  select a.* into r from limiar_private.app_records a join limiar_private.phone_users(d.campaign) u on a.device=u.id
   where a.id=ref and not ((d.os->'blocked') ? limiar_private.app_key(a.category)) and (a.device=d.id or (a.delivery<=now() and (a.public_feed or d.id=any(a.audience)) and not limiar_private.phone_blocked(d.id,a.device))) for update of a;
  if not found then raise exception 'phone_denied';end if;
 end if;
 if op='app_attachment' then
   if r.attachment is null then raise exception 'phone_denied';end if;
   return (select jsonb_build_object('mime',a.mime,'content',encode(a.bytes,'base64'))
     from limiar_private.device_files a where a.id=r.attachment and a.device=r.device and
       (r.device<>d.id or limiar_private.app_folder_open(d.id,a.folder,(v->>'sid')::uuid)));
 elsif op='app_flag' and r.id is not null and jsonb_typeof(info)='object' and octet_length(info::text)<=700 then
   insert into limiar_private.app_flags values(d.id,ref,info)
    on conflict(device,record) do update set data=excluded.data;
   perform limiar_private.phone_ping(d.campaign,array[d.id]);return '{}';
 elsif op='app_settle' and r.id is not null and r.category in ('invoice','account','task') then
   if token_id is null then raise exception 'phone_invalid';end if;
   if exists(select from limiar_private.os_ledger where device=d.id and os_ledger.nonce=(v->>'nonce')::uuid) then return '{}';end if;
   cost:=limiar_private.sigil_number(v,'amount',1,1000000);
   if r.category='account' then
     dir:=case when v->>'withdraw'='true' then 1 else -1 end;
     if dir=1 and r.balance<cost or dir=-1 and d.credits<cost then raise exception 'os_funds';end if;
     update limiar_private.app_records set balance=balance-dir*cost where id=ref;
   elsif r.category='invoice' then
     dir:=-1;
     if r.settled is not null or d.id=r.device or cost is distinct from (r.data->>'amount')::int then raise exception 'phone_conflict';end if;
     if d.credits<cost then raise exception 'os_funds';end if;
     update limiar_private.app_records set settled=now() where id=ref;
     update limiar_private.devices set credits=credits+cost where id=r.device;
     insert into limiar_private.os_ledger values(r.device,gen_random_uuid(),cost,r.title,now());
   else
     dir:=1;
     if r.device<>d.id or d.npc is null or r.settled is not null or cost is distinct from (r.data->>'amount')::int then raise exception 'phone_denied';end if;
     update limiar_private.app_records set settled=now() where id=ref;
     foreach who in array r.audience loop
       update limiar_private.devices set credits=credits+cost where id=who;
       insert into limiar_private.os_ledger values(who,gen_random_uuid(),cost,'Recompensa · '||r.title,now());
     end loop;
   end if;
   if r.category<>'task' then
     update limiar_private.devices set credits=credits+dir*cost where id=d.id;
     insert into limiar_private.os_ledger values(d.id,token_id,dir*cost,r.title,now());
   end if;
 elsif op='app_delete' then
   if r.device is distinct from d.id or r.revision is distinct from (v->>'revision')::int or r.balance<>0 or r.settled is not null
      then raise exception 'phone_conflict';end if;
   delete from limiar_private.app_records where id=ref;
 elsif op='app_save' then
   if jsonb_typeof(info)<>'object' or octet_length(info::text)>6500 or length(v->>'body')>5000 or
    delivery_at>now()+interval '365 days' or (info->>'anonymous'='true' and d.npc is null) or
    (kind in ('template','line','zone','site','terminal') and d.npc is null) then raise exception 'phone_invalid';end if;
   if info ? 'amount' then perform limiar_private.sigil_number(info,'amount',0,1000000);end if;
   if kind='invoice' and (cardinality(targets)<>1 or coalesce((info->>'amount')::int,0)<1)
    or kind='mail' and cardinality(targets)<1 or kind in ('card','alarm','draft','template') and cardinality(targets)>0 then raise exception 'phone_invalid';end if;
   if f is not null and not exists(select from limiar_private.device_files m where m.device=d.id and m.id=f and limiar_private.app_folder_open(d.id,m.folder,(v->>'sid')::uuid))
    then raise exception 'phone_denied';end if;
   if cardinality(targets)>32 or cardinality(targets)<>(select count(*) from limiar_private.phone_users(d.campaign) u where u.id=any(targets)
    and u.id<>d.id and not limiar_private.phone_blocked(d.id,u.id)) then raise exception 'phone_denied';end if;
   broadcast:=kind in ('post','comment') or kind in ('line','site','zone','terminal') and cardinality(targets)=0;
   if kind='comment' and not exists(select from limiar_private.app_records x join limiar_private.devices y on x.device=y.id
      where y.campaign=d.campaign and x.id::text=info->>'post' and x.category='post' and x.delivery<=now() and not limiar_private.phone_blocked(d.id,y.id))
      then raise exception 'phone_denied';end if;
   if r.id is null then
    if (select count(*) from limiar_private.app_records where device=d.id and category=kind)>=150 or
       (select count(*) from limiar_private.app_records where device=d.id and created>now()-interval '1 minute')>=60 then raise exception 'phone_limit';end if;
    insert into limiar_private.app_records(id,device,category,title,body,data,audience,public_feed,attachment,delivery)
      values(coalesce(token_id,gen_random_uuid()),d.id,kind,btrim(v->>'title'),coalesce(v->>'body',''),info,targets,broadcast,f,delivery_at) returning id into ref;
   else
    if r.device<>d.id or r.revision is distinct from (v->>'revision')::int or r.category<>kind or r.settled is not null
     or kind in ('mail','invoice') or kind='account' and r.balance>0 and r.audience<>targets then raise exception 'phone_conflict';end if;
    update limiar_private.app_records set title=v->>'title',body=coalesce(v->>'body',''),data=info,audience=targets,revision=r.revision+1,
     delivery=delivery_at,attachment=f,public_feed=broadcast where id=ref;
   end if;
 else raise exception 'phone_invalid';end if;
 perform limiar_private.phone_ping(d.campaign,case when r.public_feed or broadcast then null else array[d.id]||targets||coalesce(r.audience,'{}') end);
 return jsonb_build_object('id',ref);
end $$;

create function limiar_private.app_chat(d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare rid uuid:=(v->>'room')::uuid; mid bigint:=(v->>'message')::bigint; row_m limiar_private.device_messages;
 m limiar_private.device_messages; peers uuid[]; p uuid; result jsonb; extra jsonb:=coalesce(v->'details','{}');
 once_only boolean:=coalesce((v->>'once')::boolean,false); react text:=v->>'emoji'; x jsonb; reply_id bigint; body_text text;
begin
 if not exists(select from limiar_private.device_conversation_members k join limiar_private.device_conversations b on b.id=k.room
     where k.room=rid and k.device=d.id and b.campaign=d.campaign) then raise exception 'phone_denied';end if;
 peers:=array(select device from limiar_private.device_conversation_members where room=rid);
 if op='app_room' then
   if jsonb_typeof(extra)<>'object' or octet_length(extra::text)>220 then raise exception 'phone_invalid';end if;
   update limiar_private.device_conversation_members set prefs=extra where device=d.id and room=rid;
   perform limiar_private.phone_ping(d.campaign,array[d.id]);return '{}';
 elsif op='app_invite' then
   p:=(v->>'peer')::uuid;
   if cardinality(peers)>=33 or not exists(select from limiar_private.device_conversations where id=rid and creator=d.id and pair is null)
    or not exists(select from limiar_private.phone_users(d.campaign) u where u.id=p)
    or exists(select from unnest(peers) a where limiar_private.phone_blocked(a,p)) then raise exception 'phone_denied';end if;
   insert into limiar_private.device_conversation_members(room,device) values(rid,p);
   peers:=array_append(peers,p);
 elsif op='send' then
   if exists(select from limiar_private.device_messages where sender=d.id and nonce=(v->>'nonce')::uuid)
    then return limiar_private.os_request(d.campaign,d.id,op,v);end if;
   if jsonb_typeof(extra)<>'object' or exists(select from jsonb_each(extra) e where e.key<>'variants' and jsonb_typeof(e.value) not in ('string','number','boolean')) or extra-array['reply','anonymous','variants','location','forward','corrupt','voicemail']<>'{}'
    or octet_length(extra::text)>6000 or d.npc is null and extra ?| array['anonymous','variants','corrupt'] then raise exception 'phone_invalid';end if;
   if extra->>'corrupt'='true' then
     v:=v||jsonb_build_object('body','▓ ▓▓▒ ▒▓▒');
     extra:=extra-'variants';
   end if;
   if extra ? 'reply' and not exists(select from limiar_private.device_messages t where t.id=(extra->>'reply')::bigint and t.room=rid
       and t.sent<=now() and t.vanish is null and not t.single_use) then raise exception 'phone_denied';end if;
   if extra ? 'variants' and (jsonb_typeof(extra->'variants')<>'object' or exists(select from jsonb_each(extra->'variants') a where
     not a.key::uuid=any(peers) or jsonb_typeof(a.value)<>'string' or length(a.value::text)>2002)) then raise exception 'phone_invalid';end if;
   result:=limiar_private.os_request(d.campaign,d.id,op,v);
   update limiar_private.device_messages set details=extra,single_use=once_only,hidden_file=case when once_only then file_id end,
     file_id=case when not once_only then file_id end,hidden_body=case when once_only then body end,
     body=case when once_only then 'Visualização única' else body end where id=(result->>'id')::bigint;
   return result;
 elsif op='history' then
   result:=limiar_private.os_request(d.campaign,d.id,op,v);
   select coalesce(jsonb_agg((a-'body'-'sender')||jsonb_build_object(
       'sender',case when t.sender=d.id or coalesce(t.details->>'anonymous','false')<>'true' then t.sender end,
       'body',case when t.single_use then t.body else coalesce(t.details->'variants'->>d.id::text,t.body) end,
       'once',t.single_use,'viewed',d.id=any(t.viewed),'details',t.details-'variants',
       'quote',case when not b.single_use and b.vanish is null then left(coalesce(b.details->'variants'->>d.id::text,b.body),180) end,
       'reactions',(select jsonb_agg(value) from jsonb_each(t.reactions))) order by i),'[]') into x
     from jsonb_array_elements(result->'messages') with ordinality z(a,i)
     join limiar_private.device_messages t on t.id=(a->>'id')::bigint
     left join limiar_private.device_messages b on b.id=(t.details->>'reply')::bigint and b.room=rid;
   return jsonb_build_object('messages',x);
 elsif op='app_search' then
   select coalesce(jsonb_agg(to_jsonb(xm)),'[]') into x from (
    select id::text,sent,coalesce(details->'variants'->>d.id::text,body) body from limiar_private.device_messages
     where room=rid and sent<=now() and not single_use and vanish is null and
      position(lower(left(v->>'query',100)) in lower(coalesce(details->'variants'->>d.id::text,body)))>0 order by sent desc limit 50) xm;
   return jsonb_build_object('items',x);
 else
   select * into m from limiar_private.device_messages where id=mid and room=rid and sent<=now() and (vanish is null or vanish>now()) for update;
   if not found or m.details->>'deleted'='true' then raise exception 'phone_denied';end if;
   if op='app_once' and m.single_use and m.sender<>d.id and not d.id=any(m.viewed) then
      update limiar_private.device_messages set viewed=array_append(viewed,d.id) where id=mid;
      perform limiar_private.phone_ping(d.campaign,array[d.id]);
      return jsonb_build_object('body',coalesce(m.details->'variants'->>d.id::text,m.hidden_body),
       'media',(select jsonb_build_object('mime',mime,'content',encode(bytes,'base64')) from limiar_private.device_files where id=m.hidden_file));
   elsif op='app_react' and react in ('👍','❤️','🔍','😱','😂','') then
      update limiar_private.device_messages set reactions=case when react='' then reactions-d.id::text else reactions||jsonb_build_object(d.id,react) end where id=mid;
   elsif op='app_edit' and m.sender=d.id and coalesce(m.details->>'corrupt','false')<>'true' and not m.single_use and length(btrim(v->>'body')) between 1 and 2000 then
      update limiar_private.device_messages set body=v->>'body',details=details||'{"edited":true}' where id=mid;
   elsif op='app_delete_message' and m.sender=d.id then
      update limiar_private.device_messages set body='Mensagem apagada',file_id=null,details='{"deleted":true}',single_use=false,hidden_body=null,hidden_file=null where id=mid;
   else raise exception 'phone_denied';end if;
 end if;
 perform limiar_private.phone_ping(d.campaign,peers);
 return '{}';
end $$;

create function limiar_private.app_meeting(d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare m limiar_private.app_meet;people uuid[];peer uuid:=(v->>'peer')::uuid; signal text:=v->>'sdp';
begin
 if op='app_conference' then
   delete from limiar_private.app_meet where campaign=d.campaign and ends<=now();
   people:=array(select distinct e::uuid from jsonb_array_elements_text(v->'peers') e);
   if cardinality(people) not between 1 and 4 or d.id=any(people) or cardinality(people)<>(select count(*) from limiar_private.phone_users(d.campaign) u
     where u.id=any(people) and not limiar_private.phone_blocked(d.id,u.id)) then raise exception 'phone_denied';end if;
   if exists(select from limiar_private.app_meet where campaign=d.campaign and invited&&(people||d.id)) then raise exception 'phone_busy';end if;
   insert into limiar_private.app_meet(campaign,host,invited,active,ends) values(d.campaign,d.id,people||d.id,array[d.id],now()+interval '90 seconds') returning * into m;
 else
   select * into m from limiar_private.app_meet where campaign=d.campaign and id=(v->>'id')::uuid and d.id=any(invited) and ends>now() for update;
   if not found then raise exception 'phone_denied';end if;
   people:=m.invited;
   if op='app_join' then
     if exists(select from unnest(m.active) u where limiar_private.phone_blocked(d.id,u)) then raise exception 'phone_denied';end if;
     update limiar_private.app_meet set active=array_append(array_remove(active,d.id),d.id) where id=m.id;
   elsif op='app_leave' then
     if d.id=m.host or cardinality(m.invited)<=2 then delete from limiar_private.app_meet where id=m.id;
     else
       update limiar_private.app_meet set active=array_remove(active,d.id),invited=array_remove(invited,d.id) where id=m.id;
       delete from limiar_private.app_rtc where meet=m.id and d.id in (source,target);
     end if;
   elsif op='app_keep' and d.id=m.host then
     update limiar_private.app_meet set ends=now()+interval '90 seconds' where id=m.id;return '{}';
   elsif op='app_signal' and d.id=any(m.active) and peer=any(m.active) and peer<>d.id and
      not limiar_private.phone_blocked(d.id,peer) and signal like 'v=0%' and signal ~ E'\nm=audio ' and signal !~ E'\nm=(video|application)' then
     insert into limiar_private.app_rtc values(m.id,d.id,peer,signal) on conflict(meet,source,target) do update set description=excluded.description;
     people:=array[peer];
   else raise exception 'phone_denied';end if;
 end if;
 perform limiar_private.phone_ping(d.campaign,people);
 return jsonb_build_object('id',m.id);
end $$;

create function limiar_private.app_read(d limiar_private.devices,raw jsonb,sid_key uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare online boolean:=(raw->>'signal')::boolean; detail jsonb; next_mail timestamptz;
begin
 if online then
   select jsonb_build_object('id',m.id,'host',m.host,'active',m.active,'ends',m.ends,'signals',
     coalesce((select jsonb_object_agg(k.source,k.description) from limiar_private.app_rtc k where k.meet=m.id and k.target=d.id),'{}'))
    into detail from limiar_private.app_meet m where m.campaign=d.campaign and d.id=any(m.invited) and m.ends>now()
    and exists(select from limiar_private.phone_users(d.campaign) u where u.id=m.host) limit 1;
   select min(a.delivery) into next_mail from limiar_private.app_records a join limiar_private.phone_users(d.campaign) u on u.id=a.device
     where d.id=any(a.audience) and a.delivery>now();
 end if;
 return raw||jsonb_build_object(
   'meeting',detail,'personal',d.app_prefs,'policy',d.app_policy,
   'next',least((raw->>'next')::timestamptz,next_mail),
   'alerts',case when online then coalesce((select jsonb_agg(to_jsonb(j)) from (
    select a.id,a.title,a.category,a.delivery from limiar_private.app_records a join limiar_private.phone_users(d.campaign) u on u.id=a.device
     left join limiar_private.app_flags z on z.record=a.id and z.device=d.id
     where d.id=any(a.audience) and a.delivery<=now() and not limiar_private.phone_blocked(d.id,a.device)
      and not ((d.os->'blocked') ? limiar_private.app_key(a.category)) and a.category in ('mail','task','invoice','clipboard') and coalesce(z.data->>'read','false')<>'true'
      and coalesce(z.data->>'removed','false')<>'true' order by a.delivery desc limit 30) j),'[]') else '[]'::jsonb end,
   'folders',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'parent',a.parent,'title',a.title,
     'protected',a.verifier is not null,'locked',not limiar_private.app_folder_open(d.id,a.id,sid_key)) order by a.title)
     from limiar_private.app_folders a where a.device=d.id and limiar_private.app_folder_open(d.id,a.parent,sid_key)),'[]'),
   'files',coalesce((select jsonb_agg(y||jsonb_build_object('size',octet_length(f.bytes))||
     case when f.device=d.id then jsonb_build_object('info',f.info,'folder',f.folder,'opened',f.opened) else '{}'::jsonb end)
     from jsonb_array_elements(raw->'files') y join limiar_private.device_files f on f.id=(y->>'id')::uuid
     where f.device<>d.id or limiar_private.app_folder_open(d.id,f.folder,sid_key)),'[]'),
   'notes',coalesce((select jsonb_agg((to_jsonb(n)-'revisions'-'writers')||jsonb_build_object('mine',n.device=d.id,
        'writers',case when n.device=d.id then n.writers end) order by n.changed desc) from limiar_private.device_notes n
      where (n.device=d.id and limiar_private.app_folder_open(d.id,n.vault,sid_key)) or (d.id=any(n.writers) and n.vault is null
        and exists(select from limiar_private.phone_users(d.campaign) u where u.id=n.device and not limiar_private.phone_blocked(n.device,d.id)))),'[]'),
   'rooms',coalesce((select jsonb_agg(t||jsonb_build_object('prefs',k.prefs,'owner',b.creator=d.id) order by (t->>'latest') desc nulls last)
     from jsonb_array_elements(raw->'rooms') t join limiar_private.device_conversation_members k on k.room=(t->>'id')::uuid and k.device=d.id
      join limiar_private.device_conversations b on b.id=k.room),'[]'));
end $$;

create function limiar_private.app_request(c uuid,dev uuid,op text,v jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d limiar_private.devices;u uuid:=auth.uid(); sid_key uuid:=(v->>'sid')::uuid;raw jsonb;x jsonb; ids uuid[];
 online boolean; f uuid; p uuid; row_n limiar_private.device_notes; app text; cfg jsonb; locked boolean;
begin
 if op='list' then return limiar_private.os_request(c,dev,op,v);end if;
 if u is null or op is null or jsonb_typeof(v) is distinct from 'object' or
   octet_length(v::text)>(case when op in ('upload','os_upload') then 5700000 else 48000 end)
   or not exists(select from public.campaign_members where campaign_id=c and user_id=u) then raise exception 'phone_denied';end if;
 if op not in ('read','history','app_list','app_search','app_note_history','os_preview','os_admin','os_index','os_view','os_symbols','download','os_media','os_frame','os_layer','admin','app_panel') then
   perform from public.campaigns where id=c for update;
 end if;
 if op in ('app_panel','app_policy','app_restore') then
   if not exists(select from public.campaigns where id=c and gm_id=u) then raise exception 'phone_denied';end if;
   if op='app_panel' then
     return jsonb_build_object('lines',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'policy',z.app_policy,
       'rev',z.policy_rev,'restore',z.app_previous is not null,'os',z.os)) from limiar_private.devices z where z.campaign=c and z.npc is null),'[]'));
   end if;
   ids:=limiar_private.os_targets(c,v->'targets');cfg:=v->'policy';
   if cardinality(ids)=0 then raise exception 'phone_invalid';end if;
   if op='app_policy' and ((cfg->>'virtual')::timestamptz not between '0001-01-01' and '9998-01-01' or jsonb_typeof(cfg) is distinct from 'object' or octet_length(cfg::text)>6200 or
     jsonb_typeof(cfg->'apps') is distinct from 'object' or exists(select from jsonb_each(cfg->'apps') part where jsonb_typeof(part.value)<>'object'
       or coalesce(part.value->>'mode','') not in ('default','installed','blocked','removed')
       or jsonb_typeof(part.value->'name')<>'string' or jsonb_typeof(part.value->'icon')<>'string')
     or coalesce(cfg->>'speed','') not in ('0','0.5','1','2','5','10','60')) then raise exception 'phone_invalid';end if;
   foreach p in array ids loop
     select * into d from limiar_private.devices where id=p and campaign=c for update;
     if d.policy_rev is distinct from (v->'versions'->>p::text)::int then raise exception 'phone_conflict';end if;
     if op='app_restore' and d.app_previous is null then raise exception 'phone_invalid';end if;
     update limiar_private.devices set app_policy=case when op='app_restore' then d.app_previous
       else cfg||jsonb_build_object('base',now(),'virtual',coalesce((cfg->>'virtual')::timestamptz,now())) end,
       app_previous=d.app_policy,policy_rev=d.policy_rev+1 where id=p;
   end loop;
   perform limiar_private.phone_ping(c,ids);return '{}';
 end if;
 if op in ('admin','npc','catalog','unpublish','control','effect','cancel','unsend','os_admin','os_start','os_control','os_config','os_credit','os_upload',
   'os_preview','os_grant','os_undo','os_trash','os_save') then return limiar_private.os_request(c,dev,op,v);end if;
 select z.* into d from limiar_private.devices z join limiar_private.phone_users(c) a on a.id=z.id where z.id=dev and z.campaign=c and a.uid=u;
 if not found then raise exception 'phone_denied';end if;
 locked:=d.battery=0 or d.suspended or d.pin_hash is not null and
    (d.ticket is null or d.expires<=now() or d.ticket::text is distinct from v->>'ticket');
 if locked then
   if op='read' then return limiar_private.os_request(c,dev,op,v)||jsonb_build_object('lockLabel',d.app_prefs->>'lock');end if;
   if op='unlock' then return limiar_private.os_request(c,dev,op,v);end if;
   raise exception 'phone_locked';
 end if;
 d.os:=jsonb_set(coalesce(d.os,'{}'),'{blocked}',coalesce(d.os->'blocked','[]')||
   coalesce((select jsonb_agg(key) from jsonb_each(d.app_policy->'apps') where value->>'mode' in ('blocked','removed')),'[]'));
 d.os:=jsonb_set(d.os,'{blocked}',(d.os->'blocked')||coalesce((select jsonb_agg(k) from unnest(array['page','file','folder','mission']) k where d.os->'blocked' ? limiar_private.app_key(k)),'[]'));
 if op in ('pin','lock') then update limiar_private.app_folders set sid=null,until_at=null where device=dev;end if;
 if op='read' then
   raw:=limiar_private.os_request(c,dev,op,v);
   if raw->>'locked'='true' then return raw;end if;
   raw:=limiar_private.app_read(d,raw,sid_key);
   if d.os->'blocked' ? 'messages' then raw:=raw||'{"rooms":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'notes' then raw:=raw||'{"notes":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'calls' then raw:=raw||'{"meeting":null,"calls":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'contacts' then raw:=raw||'{"contacts":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'files' then raw:=raw||'{"files":[],"folders":[]}'::jsonb;end if;
   return raw;
 end if;
 online:=d.signal and coalesce(d.os->>'internet','full')<>'off' and coalesce(d.preferences->>'airplane','false')<>'true'
   and coalesce(d.os->>'strength','100')<>'0';
 if op in ('app_conference','app_join','app_signal','app_note_asset','app_attachment','app_react','app_once','app_invite','app_search','app_settle','app_edit','app_delete_message','send','history','dial','answer')
   or op='app_save' and v->>'category' in ('mail','post','comment','invoice','account','clipboard') then
    if not online or exists(select from jsonb_array_elements(limiar_private.os_frame(d)->'layers') l where l->>'kind'='signal') then raise exception 'phone_offline';end if;
 end if;
 app:=case when op in ('send','history','room','seen','app_invite','app_react','app_once','app_edit','app_search','app_delete_message','typing') then 'messages'
   when op in ('dial','answer','app_conference','app_join','app_signal') then 'calls'
   when op in ('app_note','app_note_history','app_note_asset','note','erase') then 'notes'
   when op in ('app_files','app_copy','app_folder','app_folder_manage','upload','download','remove') then 'files'
   when op in ('app_contact','contact','forget') then 'contacts'
   when op in ('app_settle','os_pay','os_buy','os_sell') then 'bank'
   when op in ('app_save','app_list') then limiar_private.app_key(v->>'category') when op='os_symbols' then 'limiar' end;
 if d.os->'blocked' ? app or d.app_policy->'apps'->app->>'mode' in ('blocked','removed') then raise exception 'phone_denied';end if;
 if d.npc is null then
   if op='os_index' then
     x:=limiar_private.os_index(d);
     if d.os->'blocked' ? 'bank' then x:=x||'{"ledger":[],"balance":0}'::jsonb;end if;
     if d.os->'blocked' ? 'market' then x:=x||'{"trades":[]}'::jsonb;end if;
     return jsonb_set(x,'{trash}',coalesce((select jsonb_agg(j) from jsonb_array_elements(x->'trash') j
       join limiar_private.device_files h on h.id=(j->>'id')::uuid where limiar_private.app_folder_open(d.id,h.folder,sid_key)),'[]'));
   elsif op='app_inspect' then return limiar_private.app_inspect(d,v);
   elsif op in ('os_open','os_view','os_media','os_choice','os_comment','os_play') then
     if op='os_comment' and not online then raise exception 'phone_offline';end if;
     return limiar_private.os_content(d,op,v);
   elsif op in ('os_buy','os_sell','os_cancel') then
     if d.os->'blocked' ? 'market' then raise exception 'phone_denied';end if;
     if op='os_buy' then return limiar_private.app_buy(d,v);end if;
   end if;
 end if;
 if op='export' and (v ? 'message' and d.os->'blocked' ? 'messages' or v ? 'contact' and d.os->'blocked' ? 'contacts'
   or v ? 'file' and d.os->'blocked' ? 'files') then raise exception 'phone_denied';end if;
 if op in ('send','download','remove','export','os_bin','settings') then
   f:=case when op='os_bin' then (v->>'id')::uuid when op='settings' then nullif(v#>>'{settings,wallFile}','')::uuid else (v->>'file')::uuid end;
   if exists(select from limiar_private.device_files z where z.device=d.id and z.id=f and not limiar_private.app_folder_open(d.id,z.folder,sid_key)) then raise exception 'os_locked';end if;
   if op='remove' and (exists(select from limiar_private.device_notes t where t.device=d.id and t.info->'assets' ? f::text) or exists(select from limiar_private.device_messages m where m.hidden_file=f) or exists(select from limiar_private.app_records a where a.attachment=f)) then raise exception 'phone_used';end if;
   if op='export' and exists(select from limiar_private.device_messages t where t.id=(v->>'message')::bigint and
       (t.single_use or t.details ? 'variants' or t.details->>'corrupt'='true' or t.details->>'deleted'='true')) then raise exception 'phone_denied';end if;
 end if;
 if op='app_prefs' then
   x:=v->'data';
   if jsonb_typeof(x) is distinct from 'object' or octet_length(x::text)>11500
      or exists(select from jsonb_each(x) p where case
        when p.key in ('bookmarks','webHistory','alarms','zones') then jsonb_typeof(p.value)<>'array'
        when p.key='levels' then jsonb_typeof(p.value)<>'object'
        when p.key in ('icons','font','music','ring','alerts') then jsonb_typeof(p.value)<>'number'
        when p.key in ('quiet','motion') then jsonb_typeof(p.value)<>'boolean'
        else jsonb_typeof(p.value)<>'string' end)
      or exists(select from jsonb_array_elements(coalesce(x->'bookmarks','[]')||coalesce(x->'webHistory','[]')) val where jsonb_typeof(val)<>'string')
      or exists(select from jsonb_each(x->'levels') p where jsonb_typeof(p.value)<>'number' or (p.value::text)::numeric not between 0 and 100)
      or exists(select from jsonb_array_elements(x->'alarms') a where jsonb_typeof(a->'name') is distinct from 'string'
        or jsonb_typeof(a->'days') is distinct from 'string' or a->>'time' !~ '^[0-2][0-9]:[0-5][0-9]$')
      or exists(select from jsonb_array_elements(x->'zones') a where jsonb_typeof(a->'name') is distinct from 'string'
        or jsonb_typeof(a->'offset') is distinct from 'number' or (a->>'offset')::numeric not between -1440 and 1440) then raise exception 'phone_invalid';end if;
   update limiar_private.devices set app_prefs=x where id=dev;
   perform limiar_private.phone_ping(c,array[dev]);return '{}';
 elsif op='app_contact' then
   x:=v->'data';
   if jsonb_typeof(x) is distinct from 'object' or octet_length(x::text)>1800 or exists(select from jsonb_each(x) e where jsonb_typeof(e.value) not in ('string','boolean')) then raise exception 'phone_invalid';end if;
   update limiar_private.device_contacts set details=x where device=d.id and peer=(v->>'peer')::uuid;
   if not found then raise exception 'phone_denied';end if;
   perform limiar_private.phone_ping(c,array[d.id]);return '{}';
 elsif op in ('note','erase') and v->>'id' is not null then
    select * into row_n from limiar_private.device_notes where device=d.id and id=(v->>'id')::uuid;
    if not limiar_private.app_folder_open(d.id,row_n.vault,sid_key) then raise exception 'os_locked';end if;
    perform limiar_private.phone_ping(c,row_n.writers);
 elsif op in ('app_join','app_conference','app_leave','app_signal','app_keep') then
    return limiar_private.app_meeting(d,op,v);
 elsif op in ('app_list','app_attachment','app_save','app_delete','app_flag','app_settle') then
    return limiar_private.app_data(d,op,v);
 elsif op in ('app_note','app_note_history','app_note_asset','app_files','app_copy','app_unlock','app_folder','app_folder_manage') then
    return limiar_private.app_files(d,op,v);
 elsif op in ('send','history','app_room','app_search','app_invite','app_edit','app_delete_message','app_once','app_react') then
    return limiar_private.app_chat(d,op,v);
 end if;
 return limiar_private.os_request(c,dev,op,v);
end $$;
do $$ declare fn regprocedure;
begin
 for fn in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace s on s.oid=p.pronamespace
   where s.nspname='limiar_private' and left(p.proname,4)='app_' loop
   execute format('revoke all on function %s from public,anon,authenticated',fn);
 end loop;
end $$;
revoke execute on function limiar_private.os_request(uuid,uuid,text,jsonb) from authenticated;
grant execute on function limiar_private.app_request(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.handset(p_campaign uuid,p_device uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.app_request(p_campaign,p_device,p_action,p_data)
$$;
