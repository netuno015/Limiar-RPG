-- O canal transmite somente uma revisão por destinatário. Os resultados
-- ficam fora dos schemas expostos, inclusive os de /gm e /private.
create table public.dice_events(
 id uuid primary key default gen_random_uuid(), campaign_id uuid not null,user_id uuid not null,
 revision uuid not null default gen_random_uuid(), unique(campaign_id,user_id),
 foreign key(campaign_id,user_id) references public.campaign_members(campaign_id,user_id) on delete cascade
);
create index dice_recipient on public.dice_events(user_id);
alter table public.dice_events enable row level security;
revoke all on public.dice_events from public,anon,authenticated;
grant select on public.dice_events to authenticated;
create policy dice_self on public.dice_events for select to authenticated using(user_id=(select auth.uid()));
alter publication supabase_realtime add table public.dice_events;

create table limiar_private.dice_config(
 campaign uuid primary key references public.campaigns on delete cascade, rules jsonb not null
);
create table limiar_private.dice_log(
 id bigint generated always as identity primary key,
 campaign uuid not null references public.campaigns on delete cascade,
 author uuid not null references public.users on delete cascade, nonce uuid not null,
 agent uuid, kind text not null, audience uuid[] not null, session_name text not null,
 stamp timestamptz not null default clock_timestamp(), card jsonb not null, recipe jsonb, secret_dt int,
 request_id bigint, unique(author,campaign,nonce),unique(request_id,agent)
);
create index dice_timeline on limiar_private.dice_log(campaign,id desc);
create index dice_requests on limiar_private.dice_log(campaign,stamp desc) where kind='request';
create index dice_authored on limiar_private.dice_log(author,campaign,id desc);
create table limiar_private.dice_macros(
 campaign uuid not null, player uuid not null, name text not null, formula text not null,
 primary key(player,campaign,name),foreign key(campaign,player) references public.campaign_members(campaign_id,user_id) on delete cascade
);
create index dice_saved on limiar_private.dice_macros(campaign,player);
create table limiar_private.dice_effects(
 campaign uuid not null references public.campaigns on delete cascade,
 agent uuid not null references public.characters on delete cascade,
 skill text not null, bonus int not null, expires timestamptz not null, primary key(campaign,agent,skill)
);
create index dice_affected on limiar_private.dice_effects(agent);
create table limiar_private.dice_batches(
 campaign uuid not null references public.campaigns on delete cascade,
 author uuid not null references public.users on delete cascade,
 nonce uuid not null, results jsonb not null, primary key(author,campaign,nonce)
);
create index dice_mass_campaign on limiar_private.dice_batches(campaign);
revoke all on limiar_private.dice_batches from public,anon,authenticated;
-- Uma intervenção nunca reescreve o resultado nem pode aplicar o mesmo evento duas vezes.
create table limiar_private.dice_changes(
 source_id bigint references limiar_private.dice_log on delete cascade, agent uuid not null,
 actor uuid not null, previous_hp int not null, current_hp int not null, detail jsonb not null,
 stamp timestamptz not null default clock_timestamp(), primary key(source_id,agent)
);
revoke all on limiar_private.dice_config,limiar_private.dice_log,limiar_private.dice_effects,
 limiar_private.dice_macros,limiar_private.dice_changes from public,anon,authenticated;

-- Valida o plano completo antes do sorteio. Um termo kh/kl mantém os
-- índices (não apenas os valores) para distinguir empates e descartes.
create function limiar_private.dice_throw(formula text, extra int default 0, low boolean default false, mult int default 1)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
 f text:=lower(regexp_replace(formula,'[[:space:]]','','g')); reps int:=1; token text[]; parts text[];
 n int; faces int; kept int; direction int; fixed int:=extra; throws int:=0; terms int:=0;
 plan jsonb:='[]'; part jsonb; groups jsonb; rows_out jsonb:='[]'; total int; winner int; best int;
 vals int[]; winners int[]; nat int; chosen int; rand bytea; pos int:=128; x int; threshold int;
 expanded text:=''; subtotal int; raw_sum int:=0; face_count int:=0;
begin
 if formula is null or length(formula)>200 or extra not between -10000 and 10000 or mult not between 1 and 20 or
 f !~ '^([0-9]{1,3}#)?[+-]?([0-9]{0,3}d[0-9]{1,4}(k[hl][0-9]{1,3})?|[0-9]{1,5})([+-]([0-9]{0,3}d[0-9]{1,4}(k[hl][0-9]{1,3})?|[0-9]{1,5}))*$'
 then raise exception 'dice_invalid';end if;
 if strpos(f,'#')>0 then reps:=split_part(f,'#',1)::int; f:=split_part(f,'#',2);end if;
 for token in select regexp_matches(f,'([+-]?)([0-9]*d[0-9]+(?:k[hl][0-9]+)?|[0-9]+)','g') loop
   direction:=case when token[1]='-' then -1 else 1 end;terms:=terms+1;
   parts:=regexp_match(token[2],'^([0-9]*)d([0-9]+)(?:k([hl])([0-9]+))?$');
   if parts is null then
     if token[2]::int>10000 then raise exception 'dice_limit';end if;
     fixed:=fixed+token[2]::int*direction;
   else
     n:=coalesce(nullif(parts[1],'')::int,1)*mult; faces:=parts[2]::int; kept:=coalesce(parts[4]::int,n);
     if n not between 1 and 100 or faces not between 2 and 1000 or kept not between 1 and n then raise exception 'dice_limit';end if;
     throws:=throws+n;
     plan:=plan||jsonb_build_object('n',n,'faces',faces,'keep',kept,'low',coalesce(parts[3]='l',false),'sign',direction);
     expanded:=expanded||case when direction=-1 then '-' when expanded='' then '' else '+' end||
       case when mult=1 then token[2] else n||'d'||faces end;
   end if;
 end loop;
 if terms>16 or reps not between 1 and 100 or throws*reps not between 1 and 100 or abs(fixed)>10000 then raise exception 'dice_limit';end if;
 for r in 1..reps loop
   groups:='[]';total:=fixed;nat:=null;
   for part in select value from jsonb_array_elements(plan) loop
     vals:='{}';faces:=(part->>'faces')::int;threshold:=65536-65536%faces;
     for i in 1..(part->>'n')::int loop
       -- Rejeição da cauda impede viés de módulo em dados não binários.
       loop
         if pos>=128 then rand:=extensions.gen_random_bytes(128);pos:=0;end if;
         x:=get_byte(rand,pos)*256+get_byte(rand,pos+1);pos:=pos+2;
         exit when x<threshold;
       end loop;
       vals:=array_append(vals,1+x%faces);raw_sum:=raw_sum+1+x%faces;face_count:=face_count+1;
     end loop;
     select array_agg(idx),sum(val) into winners,subtotal from (
       select idx,val from unnest(vals) with ordinality as u(val,idx)
       order by case when (part->>'low')::boolean then val else -val end,idx limit (part->>'keep')::int
     ) ranked;
     if jsonb_array_length(plan)=1 and (part->>'keep')::int=1 and (part->>'sign')::int=1 then nat:=subtotal;end if;
     total:=total+subtotal*(part->>'sign')::int;
     groups:=groups||jsonb_build_object('faces',faces,'values',vals,'kept',winners,'sign',part->'sign');
   end loop;
   rows_out:=rows_out||jsonb_build_object('groups',groups,'total',total,'natural',nat,'fixed',fixed);
   if best is null or (low and total<best) or (not low and total>best) then
     best:=total;winner:=r-1;chosen:=nat;
   end if;
 end loop;
 return jsonb_build_object('expression',case when reps>1 then reps||'#' else '' end||expanded||
     case when fixed>0 then '+'||fixed when fixed<0 then fixed::text else '' end,
   'rows',rows_out,'final',best,'winner',winner,'low',low,'natural',chosen,'count',face_count,'sum',raw_sum);
end $$;


create function limiar_private.dice_skills() returns jsonb language sql immutable set search_path='' as $$
 select '{"acrobacia":{"name":"Acrobacia","attr":"AGI","marks":"+"},"adestramento":{"name":"Adestramento","attr":"PRE","marks":"*"},"artes":{"name":"Artes","attr":"PRE","marks":"*"},"atletismo":{"name":"Atletismo","attr":"FOR","marks":""},"atualidades":{"name":"Atualidades","attr":"INT","marks":""},"ciencias":{"name":"Ciências","attr":"INT","marks":"*"},"crime":{"name":"Crime","attr":"AGI","marks":"*+"},"diplomacia":{"name":"Diplomacia","attr":"PRE","marks":""},"enganacao":{"name":"Enganação","attr":"PRE","marks":""},"fortitude":{"name":"Fortitude","attr":"VIG","marks":""},"furtividade":{"name":"Furtividade","attr":"AGI","marks":"+"},"iniciativa":{"name":"Iniciativa","attr":"AGI","marks":""},"intimidacao":{"name":"Intimidação","attr":"PRE","marks":""},"intuicao":{"name":"Intuição","attr":"PRE","marks":""},"investigacao":{"name":"Investigação","attr":"INT","marks":""},"luta":{"name":"Luta","attr":"FOR","marks":""},"medicina":{"name":"Medicina","attr":"INT","marks":""},"ocultismo":{"name":"Ocultismo","attr":"INT","marks":"*"},"percepcao":{"name":"Percepção","attr":"PRE","marks":""},"pilotagem":{"name":"Pilotagem","attr":"AGI","marks":"*"},"pontaria":{"name":"Pontaria","attr":"AGI","marks":""},"profissao":{"name":"Profissão","attr":"INT","marks":"*"},"reflexos":{"name":"Reflexos","attr":"AGI","marks":""},"religiao":{"name":"Religião","attr":"PRE","marks":"*"},"sobrevivencia":{"name":"Sobrevivência","attr":"INT","marks":""},"tatica":{"name":"Tática","attr":"INT","marks":"*"},"tecnologia":{"name":"Tecnologia","attr":"INT","marks":"*"},"vontade":{"name":"Vontade","attr":"PRE","marks":""}}'::jsonb
$$;
create function limiar_private.dice_overload(ch jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare bag jsonb:=ch->'inventory';used numeric;cap numeric;
begin
 with stock as (
   select distinct on (coalesce(nullif(i->>'id',''),'#'||pos)) i from jsonb_array_elements(bag) with ordinality v(i,pos)
   order by coalesce(nullif(i->>'id',''),'#'||pos),pos
 ), weapons as (
   select distinct on (coalesce(nullif(i->>'id',''),'#'||pos)) i from jsonb_array_elements(ch->'attacks') with ordinality v(i,pos)
   order by coalesce(nullif(i->>'id',''),'#'||pos),pos
 )
 select round(coalesce((select sum(greatest(0,(i->>'weight')::numeric)*greatest(0,coalesce((i->>'quantity')::int,1)
     -coalesce((ch->'combat'->'used'->>(i->>'id'))::int,0))) from stock),0)
   +coalesce((select sum(greatest(0,(i->>'spaces')::numeric)) from weapons),0),2) into used;
 cap:=limiar_private.mobile_strength(ch,'FOR')*5;
 if exists(select from jsonb_array_elements(ch->'abilities') a where a#>>'{power,key}'='inventario-otimizado' and limiar_private.mobile_eligible(ch,a))
   then cap:=cap+limiar_private.mobile_strength(ch,'INT')*5;end if;
 cap:=cap+coalesce((ch->>'loadAdjustment')::numeric,nullif((ch->>'capacity')::numeric,5)-cap,0);
 with bonuses as (
   select key as item,value as data,0 as pos from jsonb_each(ch#>'{combat,equipment}')
   union all select coalesce(nullif(i->>'id',''),'#'||n),i,n from jsonb_array_elements(ch->'abilities') with ordinality a(i,n)
 )
 select greatest(0,round(cap+coalesce(sum(least(999,greatest(-99,coalesce((data->>'carryBonus')::numeric,0)))),0),2)) into cap
   from (select distinct on (item) data from bonuses order by item,pos) t;
 return used>cap;
end $$;

-- Mesma ordem de aplicação do motor da ficha, sem aceitar totais calculados pelo navegador.
create function limiar_private.dice_modifier(ch jsonb, category text, stat text, attr text, base int, cid uuid, aid uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare combat jsonb:=ch->'combat'; hp int:=(ch#>>'{resources,hp,current}')::int;ref int:=(combat->>'woundReference')::int;
 total numeric:=base;prior numeric;fx record;val numeric;contribution numeric;times int;duration int;auto boolean;equipped boolean;
 bonus int:=0; training int:=0;others int:=0;entry jsonb:=limiar_private.dice_skills()->stat;lines jsonb:='[]';p record;
begin
 if category='skill' and stat<>'' then
   training:=coalesce((ch->'skills'->stat->>'training')::int,0);others:=coalesce((ch->'skills'->stat->>'others')::int,0);
   if entry is null then raise exception 'dice_skill';end if;
   if strpos(entry->>'marks','*')>0 and training=0 then raise exception 'dice_untrained';end if;
   total:=total+training+others;
   lines:=jsonb_build_array(jsonb_build_object('label','Treino','value',training),jsonb_build_object('label','Outros','value',others));
   select coalesce(sum((a->>'skillDelta')::int),0) into bonus from jsonb_array_elements(combat->'conditions') a where a->>'skillKey'=stat;
   for p in select distinct on (a#>>'{power,key}') a#>>'{power,key}' as key,a#>>'{power,enhanced}'='true' as enhanced
     from jsonb_array_elements(ch->'abilities') a where a ? 'power' and limiar_private.mobile_eligible(ch,a) loop
     bonus:=bonus+case
       when p.key='sangue-de-ferro' and p.enhanced and stat='fortitude' then 5
       when p.key in ('precognicao','reflexos-defensivos') and stat in ('fortitude','reflexos','vontade') then 2
       when p.key='sensitivo' and stat in ('diplomacia','intimidacao','intuicao') then 5
       when p.key='campo-protetor' and stat='fortitude' or p.key='visao-do-oculto' and stat='percepcao'
         or p.key='iniciativa-aprimorada' and stat='iniciativa' or p.key='gatuno' and stat in ('atletismo','crime') then 5 else 0 end;
   end loop;
   if bonus<>0 then total:=total+bonus; lines:=lines||jsonb_build_object('label','Poderes e condições','value',bonus);end if;
 end if;
 for fx in
  with sources as (
   select item,seq,false gear from jsonb_array_elements(ch->'abilities') with ordinality t(item,seq) where limiar_private.mobile_eligible(ch,item)
   union all select item,seq,true from jsonb_array_elements(ch->'inventory') with ordinality t(item,seq)
  ), effects as (
   select item,gear,seq,e,pos,coalesce(e->>'op','add') operation,
     row_number() over(partition by gear,item->>'id',e->>'id' order by seq,pos) seen
   from sources cross join lateral jsonb_array_elements(item->'effects') with ordinality k(e,pos)
   where e->>'target'=category and coalesce(e->>'key','')=stat and item ? 'id'
  )
  select * from effects where seen=1 order by array_position(array['add','subtract','multiply','min','max'],operation),gear,seq,pos
 loop
   equipped:=coalesce(combat->'equipment' ? (fx.item->>'id'),false);
   duration:=coalesce((fx.e->>'duration')::int,0);
   auto:=coalesce(fx.e->>'manual','false')<>'true' and coalesce(fx.item->>'mode','')<>'active' and duration=0;
   if fx.e->>'condition'='wounded' and not coalesce(hp<ref,false) or
     (fx.e->>'condition'='equipped' or fx.gear and coalesce(fx.e->>'equipped','true')<>'false') and not equipped then continue;end if;
   if fx.gear then
     if not auto and not (category='skill' and fx.e->>'manual'='true' and duration=0 and coalesce(fx.item->>'consumable','')<>'sim'
        and coalesce(combat->'activeItems' ? (fx.item->>'id'),false)) then continue;end if;
     times:=coalesce((fx.item->>'quantity')::int,1)-coalesce((combat->'used'->>(fx.item->>'id'))::int,0);
   elsif auto then times:=1;
   else select count(*) into times from jsonb_array_elements(combat->'activations'->(fx.item->>'id')) a where duration=0 or (a->>'age')::int<duration;
   end if;
   if times<1 then continue;end if;
   times:=least(times,case when fx.e->>'stack'='true' then coalesce((fx.e->>'limit')::int,1) else 1 end);
   val:=coalesce((fx.e->>'value')::int,0);
   contribution:=sign(val)*least(abs(val*times),nullif((fx.e->>'ceiling')::int,0));
   prior:=total;
   total:=case fx.operation when 'add' then total+contribution when 'subtract' then total-contribution
     when 'multiply' then total*power(val,least(8,times)::numeric) when 'min' then greatest(total,val) when 'max' then least(total,val) else total end;
   total:=greatest(-9999999,least(9999999,trunc(total)));
   lines:=lines||jsonb_build_object('label',left(fx.item->>'name',80),'value',total-prior);
 end loop;
 if category='skill' then
   for p in select item from (select value item from jsonb_array_elements(combat->'conditions')
       union all select value from jsonb_each(combat->'equipment')) s
     where coalesce(item->>'attribute','') in ('',attr) and item ? 'modifier' loop
     bonus:=coalesce((p.item->>'modifier')::int,0);total:=total+bonus;
     lines:=lines||jsonb_build_object('label',left(p.item->>'name',80),'value',bonus);
   end loop;
   if strpos(entry->>'marks','+')>0 and limiar_private.dice_overload(ch) then
     bonus:=-coalesce((ch->>'loadPenalty')::int,2);total:=total+bonus;
     lines:=lines||jsonb_build_object('label','Sobrecarga','value',bonus);
   end if;
   select sum(e.bonus) into bonus from limiar_private.dice_effects e
     where campaign=cid and agent=aid and skill in ('*',stat) and expires>now();
   if bonus is not null then total:=total+bonus;lines:=lines||jsonb_build_object('label','Temporário','value',bonus);end if;
 end if;
 return jsonb_build_object('value',total,'lines',lines);
end $$;

create function limiar_private.dice_expand(ch jsonb,cid uuid,aid uuid, formula text, zero_low boolean)
returns jsonb language plpgsql stable set search_path='' as $$
declare token text[]; val int; stat text;entry jsonb;low boolean:=false;dest text:=upper(formula);hits int:=0;
begin
 for token in select regexp_matches(upper(formula),'\{([A-Z]{3,20})\}','g') loop
   hits:=hits+1;
   if ch is null or hits>12 then raise exception 'dice_agent';end if;
   stat:=lower(token[1]);entry:=limiar_private.dice_skills()->stat;
   if token[1] in ('FOR','AGI','VIG','PRE','INT') then
     val:=limiar_private.mobile_strength(ch,token[1]);
     if val=0 and dest like '{'||token[1]||'}#%' then low:=zero_low;val:=case when low then 2 else 1 end;end if;
   elsif entry is not null then
     val:=(limiar_private.dice_modifier(ch,'skill',stat,entry->>'attr',0,cid,aid)->>'value')::int;
   else raise exception 'dice_skill';end if;
   dest:=replace(dest,'{'||token[1]||'}',val::text);
 end loop;
 return jsonb_build_object('formula',replace(replace(dest,'+-','-'),'--','+'),'low',low);
end $$;


-- Resolve a ficha atual em cada uso, inclusive em repetições e macros.
create function limiar_private.dice_resolve(cid uuid,aid uuid,ch jsonb,recipe jsonb,rules jsonb,dt int)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
 kind text:=recipe->>'kind';stat text:=coalesce(recipe->>'skill','');attr text:=recipe->>'attr';title text:=left(recipe->>'title',100);
 extra int:=coalesce((recipe->>'bonus')::int,0);low boolean:=coalesce((recipe->>'low')::boolean,false);
 f text:=recipe->>'formula';att jsonb;src text:=recipe->>'weapon';mode text:=recipe->>'mode';
 crit int:=(rules->>'critical')::int;nat int;passes boolean;eligible boolean;rolled jsonb;detail jsonb:='[]';calc jsonb;
 value int;skill_def jsonb;modifier int:=0;dice_n int;bonus int:=0;melee boolean;work boolean;origin text:=ch#>>'{trainingPlan,originId}';
 powers jsonb;hit_crit boolean:=false;mult int;components jsonb;comp jsonb;each_result jsonb;damage jsonb:='[]';base int;amount int;
 damage_sum int:=0;face_count int:=0;raw_sum int:=0;override text;dtype text;damage_expr text:='';first_part boolean:=true;
begin
 if extra not between -10000 and 10000 or dt not between 0 and 999 then raise exception 'dice_limit';end if;
 if kind='attack' and src is not null then
   if ch is null or coalesce(mode,'') not in ('test','damage','full','critical') then raise exception 'dice_agent';end if;
   select w into att from jsonb_array_elements(ch->'combatAttacks') w where w->>'id'=src;
   if att is null or coalesce(att->>'weaponId','')<>'' then
     src:=coalesce(att->>'weaponId',src);
     select w into att from jsonb_array_elements(ch->'attacks') w where w->>'id'=src;
   end if;
   if att is null then raise exception 'dice_weapon';end if;
   select coalesce(jsonb_object_agg(a#>>'{power,key}',coalesce(a#>>'{power,enhanced}','false')),'{}') into powers
     from jsonb_array_elements(ch->'abilities') a where a#>>'{power,key}' is not null and limiar_private.mobile_eligible(ch,a);
   melee:=coalesce(att->>'weaponType','')='melee' or coalesce(att->>'weaponType','')='' and att->>'range'='melee';
   work:=coalesce(origin='operario' and ch#>>'{trainingPlan,approved}'='true' and ch#>>'{trainingPlan,gear}'=src
     and ch#>>'{trainingPlan,profession}'<>'',false);
   bonus:=coalesce((att->>'attackBonus')::int,0)+work::int;
   stat:=coalesce(att->>'check','');attr:=att->>'attribute';title:=left(att->>'name',100);
   crit:=greatest(2,least(crit,coalesce((att->>'criticalAt')::int,20))-(powers?'golpe-de-sorte')::int
     -case when melee and powers?'tecnica-letal' then 2 else 0 end-work::int);
 elsif kind='attack' then stat:=coalesce(nullif(stat,''),'luta');title:='Ataque';mode:='test';
 end if;
 if att is null or mode in ('test','full') then
   if kind in ('skill','attack','attribute') then
     if ch is null then raise exception 'dice_agent';end if;
     if kind='attribute' then stat:='';title:='Teste de '||attr;
     else
       skill_def:=limiar_private.dice_skills()->stat;
       if kind='skill' then
         if skill_def is null then raise exception 'dice_skill';end if;
         title:=skill_def->>'name';attr:=skill_def->>'attr';
       else attr:=coalesce(nullif(attr,''),skill_def->>'attr');end if;
     end if;
     if coalesce(attr,'') not in ('FOR','INT','VIG','PRE','AGI') then raise exception 'dice_skill';end if;
     value:=limiar_private.mobile_strength(ch,attr);
     low:=value=0 and (rules->>'zeroLow')::boolean;dice_n:=case when low then 2 else greatest(value,1) end;
     calc:=limiar_private.dice_modifier(ch,'skill',stat,attr,0,cid,aid);detail:=calc->'lines';
     modifier:=(calc->>'value')::int+bonus;
     if bonus<>0 then detail:=detail||jsonb_build_object('label','Ataque','value',bonus);end if;
     f:=dice_n||'#d20';
   else
     calc:=limiar_private.dice_expand(ch,cid,aid,f,(rules->>'zeroLow')::boolean);f:=calc->>'formula';low:=low or (calc->>'low')::boolean;
     title:=coalesce(nullif(title,''),case kind when 'heal' then 'Cura' when 'damage' then 'Dano' else 'Rolagem livre' end);
   end if;
   if extra<>0 then detail:=detail||jsonb_build_object('label','Circunstancial','value',extra);end if;
   rolled:=limiar_private.dice_throw(f,modifier+extra,low);nat:=(rolled->>'natural')::int;
   eligible:=coalesce(nat is not null and rolled#>>'{rows,0,groups,0,faces}'='20' and kind not in ('damage','heal'),false);
   passes:=case when dt is null then null when eligible and nat=20 and (rules->>'auto20')::boolean then true
     when eligible and nat=1 and (rules->>'auto1')::boolean then false else (rolled->>'final')::int>=dt end;
   hit_crit:=eligible and nat>=crit and passes is not false;
   rolled:=rolled||jsonb_build_object('critical',hit_crit,'fumble',eligible and nat=1,'success',passes,'threshold',case when eligible then crit end,
     'attr',case when value is not null then attr end,'score',value,'detail',detail);
   if kind in ('damage','heal') then
     damage_sum:=greatest(0,(rolled->>'final')::int);
     damage:=jsonb_build_array(jsonb_build_object('type',coalesce(nullif(left(recipe->>'type',40),''),'generic'),'amount',damage_sum));
   end if;
 end if;
 if att is not null and (mode in ('damage','critical') or mode='full' and passes is not false) then
   hit_crit:=mode='critical' or hit_crit;
   mult:=case when hit_crit then least(20,coalesce((att->>'multiplier')::int,2)+case when powers->>'golpe-de-sorte'='true' then 1 else 0 end) else 1 end;
   components:=coalesce(att->'components',jsonb_build_array(jsonb_build_object('formula',att->>'damage','type','generic')));
   if jsonb_array_length(components) not between 1 and 12 then raise exception 'dice_weapon';end if;
   for comp in select value_part from jsonb_array_elements(components) value_part loop
     if comp->>'condition'='critical' and not hit_crit or comp->>'condition'='manual' and coalesce(recipe->>'include','false')<>'true' then continue;end if;
     base:=coalesce((comp->>'fixed')::int,0);dtype:=coalesce(left(comp->>'type',40),'generic');override:=null;
     if comp->>'attribute' in ('AGI','INT','PRE','VIG','FOR') then base:=base+limiar_private.mobile_strength(ch,comp->>'attribute');end if;
     if first_part then
       if hit_crit then override:=nullif(att->>'criticalDamage','');base:=base+coalesce((att->>'criticalBonus')::int,0);end if;
       base:=base+case when mode='full' then 0 else extra end+case when origin='lutador' and melee or origin='militar' and att->>'weaponType'='firearm' then 2 when work then 1 else 0 end;
     end if;
     if strpos(coalesce(override,comp->>'formula'),'#')>0 then raise exception 'dice_weapon';end if;
     each_result:=limiar_private.dice_throw(coalesce(override,comp->>'formula'),base,false,case when override is null and coalesce(comp->>'critical','true')='true' then mult else 1 end);
     amount:=(each_result->>'final')::int;
     if first_part then
       calc:=limiar_private.dice_modifier(ch,'damage','','',amount,cid,aid);
       amount:=(calc->>'value')::int;each_result:=each_result||jsonb_build_object('detail',calc->'lines');
     end if;
     amount:=greatest(0,amount);face_count:=face_count+(each_result->>'count')::int;raw_sum:=raw_sum+(each_result->>'sum')::int;
     if face_count>2000 then raise exception 'dice_limit';end if;
     damage_sum:=damage_sum+amount;damage_expr:=concat_ws(' + ',nullif(damage_expr,''),each_result->>'expression');
     damage:=damage||jsonb_build_object('type',dtype,'amount',amount,'roll',each_result);
     first_part:=false;
   end loop;
   if first_part then raise exception 'dice_weapon';end if;
   rolled:=coalesce(rolled,jsonb_build_object('rows','[]'::jsonb,'expression',damage_expr,'final',damage_sum,'critical',hit_crit))
     ||jsonb_build_object('count',face_count+coalesce((rolled->>'count')::int,0),'sum',raw_sum+coalesce((rolled->>'sum')::int,0));
 end if;
 return rolled||jsonb_build_object('title',title,'parts',damage,'amount',case when damage<>'[]' then damage_sum end,'skill',stat);
end $$;


-- Apenas cartões filtrados no servidor. Uma DT secreta nunca entra no
-- cartão, na receita ou nos dados de inscrição do cliente.
create function limiar_private.dice_page(cid uuid,viewer uuid,master boolean,filters jsonb,history boolean)
returns jsonb language sql stable set search_path='' as $$
 with visible as not materialized (
   select l.* from limiar_private.dice_log l where l.campaign=cid and viewer=any(l.audience)
     and (not history or (l.recipe is not null
       and (nullif(filters->>'actor','') is null or l.agent=nullif(filters->>'actor','')::uuid)
       and (nullif(filters->>'session','') is null or l.session_name=filters->>'session')
       and (nullif(filters->>'category','') is null or l.kind=filters->>'category' or l.card->>'skill'=filters->>'category')
       and strpos(lower(l.card->>'expression'),lower(coalesce(filters->>'search','')))>0))
 ), page as (
   select * from visible where id<coalesce((filters->>'before')::bigint,9223372036854775807) order by id desc limit 40
 )
 select jsonb_build_object('cards',coalesce((select jsonb_agg(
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

create function limiar_private.dice_apply(cid uuid,source bigint,targets uuid[],viewer uuid,cfg jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare roll limiar_private.dice_log;link public.campaign_agents;ch jsonb;who uuid;prev int;maximum int;next_hp int;
 profile jsonb;part record;delta int;rd int;factor numeric;raw numeric;deduct int;breakdown jsonb;applied jsonb:='[]';
 powers jsonb;armor int;escaped boolean;
begin
 select * into roll from limiar_private.dice_log l where l.campaign=cid and l.id=source and viewer=any(l.audience);
 if not found or roll.kind not in ('attack','damage','heal') or roll.card->>'amount' is null
   or not coalesce(cardinality(targets) between 1 and 40,false) then raise exception 'dice_target';end if;
 for who in select distinct unnest(targets) order by 1 loop
   select * into link from public.campaign_agents where campaign_id=cid and character_id=who and not pending for share;
   if not found or (not link.gm_edit and link.user_id<>viewer) then raise exception 'dice_consent';end if;
   select data into ch from public.characters where id=who and owner_id=link.user_id for update;
   prev:=(ch#>>'{resources,hp,current}')::int;maximum:=coalesce((ch->>'hpMax')::int,(ch#>>'{resources,hp,max}')::int);
   if prev is null or maximum is null or maximum<1 or prev<0 or prev>maximum then raise exception 'dice_hp';end if;
   delta:=0;breakdown:='[]';
   if roll.kind='heal' then next_hp:=least(maximum,prev+(roll.card->>'amount')::int);
   else
     select coalesce(jsonb_object_agg((a#>>'{power,key}')||
          case when a#>>'{power,key}'='resistir-a-elemento' then coalesce(a#>>'{power,choice}','') else '' end,
          coalesce(a#>>'{power,enhanced}','false')),'{}') into powers
       from jsonb_array_elements(ch->'abilities') a where a#>>'{power,key}' is not null and limiar_private.mobile_eligible(ch,a);
     for part in select e->>'type' as dtype,sum((e->>'amount')::int) as amount
       from jsonb_array_elements(roll.card->'parts') e group by e->>'type' loop
       profile:=ch->'damageProfile'->part.dtype;rd:=greatest(0,coalesce((profile->>'resistance')::int,0));
       if part.dtype in ('sangue','morte','energia','conhecimento','mental','medo') then
         if powers?('resistir-a-elemento'||part.dtype) then
           rd:=greatest(rd,case when powers->>('resistir-a-elemento'||part.dtype)='true' then 20 else 10 end);
         elsif powers?'inabalavel' then rd:=greatest(rd,10);end if;
         if part.dtype='mental' and ch#>>'{trainingPlan,originId}'='teorico-da-conspiracao' then
           rd:=greatest(rd,limiar_private.mobile_strength(ch,'INT'));end if;
       end if;
       factor:=case when profile->>'vulnerable'='true' then (cfg->>'multiplier')::numeric else 1 end;
       raw:=case when profile->>'immune'='true' then 0 when cfg->>'order'='resist-first' then (part.amount-rd)*factor else part.amount*factor-rd end;
       deduct:=greatest(0,case cfg->>'rounding' when 'round' then round(raw) when 'ceil' then ceil(raw) else floor(raw) end);
       delta:=delta+deduct;breakdown:=breakdown||jsonb_build_object('type',part.dtype,'raw',part.amount,'applied',deduct);
     end loop;
     armor:=case when powers?'inquebravel' and prev>0 and prev*2<=(ch#>>'{combat,woundReference}')::int then 5 else 0 end;
     delta:=greatest(0,delta-armor);
     if armor>0 then breakdown:=breakdown||jsonb_build_object('type','Inquebrável','raw',delta+armor,'applied',delta);end if;
     escaped:=powers?'escapar-da-morte' and prev>0 and delta>=prev and coalesce(ch#>>'{combat,scene,escaped}','false')<>'true';
     if escaped then
       ch:=jsonb_set(ch,'{combat}',coalesce(ch->'combat','{}')||jsonb_build_object('scene',coalesce(ch#>'{combat,scene}','{}')||'{"escaped":true}'::jsonb));
       delta:=case when powers->>'escapar-da-morte'='true' then 0 else prev-1 end;
     end if;
     next_hp:=greatest(0,prev-delta);
   end if;
   insert into limiar_private.dice_changes values(source,who,viewer,prev,next_hp,breakdown) on conflict do nothing;
   if found then
     update public.characters set data=jsonb_set(ch,'{resources,hp,current}',to_jsonb(next_hp)) where id=who;
     applied:=applied||jsonb_build_object('agent',who,'from',prev,'to',next_hp);
   end if;
 end loop;
 return jsonb_build_object('applied',applied);
end $$;


create function limiar_private.campaign_dice(p_id uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();master boolean;player_label text;gm uuid;rules jsonb;skills jsonb:=limiar_private.dice_skills();reply jsonb:='{}';
 cfg jsonb:='{"session":"Sessão 1","critical":20,"zeroLow":true,"auto1":false,"auto20":false,"sanity":"vontade","multiplier":2,"order":"resist-first","rounding":"floor"}';
 aid uuid;targets uuid[];recipients uuid[];actor text;ch jsonb;recipe jsonb;card jsonb;scope text;kind text;
 dt int;hidden int;test_id bigint;prior limiar_private.dice_log;nonce_id uuid;new_id bigint;stat text;amount int;minutes int;
 label text:=btrim(p_data->>'name');formula text:=btrim(p_data->>'formula');queued jsonb;params jsonb:=p_data;
begin
 if me is null or p_id is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>8192 then raise exception 'dice_denied';end if;
 select m.role='gm',u.display_name,c.gm_id into master,player_label,gm from public.campaign_members m
   join public.users u on u.id=m.user_id join public.campaigns c on c.id=m.campaign_id
   where m.campaign_id=p_id and m.user_id=me for share of m;
 if not found then raise exception 'dice_denied';end if;
 select cfg||coalesce((select d.rules from limiar_private.dice_config d where campaign=p_id),'{}') into rules;
 if p_action='history' then return limiar_private.dice_page(p_id,me,master,p_data,true);end if;
 if p_action in ('fetch','pending') then
   select coalesce(jsonb_agg(to_jsonb(q)),'[]') into queued from (
     select l.id::text as id, a.character_id as agent, c.name as actor,l.card->>'skill' as skill,l.card->>'title' as title,
       l.card->'dt' as dt, l.secret_dt is not null as hidden
     from limiar_private.dice_log l join public.campaign_agents a on a.campaign_id=l.campaign and a.user_id=me and not a.pending
       and l.card->'targets' ? a.character_id::text
     join public.characters c on c.id=a.character_id
     where l.campaign=p_id and l.kind='request' and me=any(l.audience) and l.stamp>now()-interval '1 day'
       and not exists(select from limiar_private.dice_log z where z.request_id=l.id and z.agent=a.character_id)
     order by l.id desc limit 40) q;
   if p_action='pending' then return jsonb_build_object('pending',queued);end if;
   return limiar_private.dice_page(p_id,me,master,p_data,false)||jsonb_build_object(
     'master',master,'rules',rules,'skills',skills,'pending',queued,
     'macros',coalesce((select jsonb_agg(jsonb_build_object('name',m.name,'formula',m.formula) order by name)
        from limiar_private.dice_macros m where m.campaign=p_id and m.player=me),'[]'::jsonb),
     'agents',coalesce((select jsonb_agg(jsonb_build_object('id',a.character_id,'name',c.name,'own',a.user_id=me,
        'editable',a.user_id=me or a.gm_edit,'weapons',coalesce((select jsonb_agg(jsonb_build_object('id',w->>'id','name',w->>'name'))
        from (select value w from jsonb_array_elements(c.data->'attacks') union all
          select value from jsonb_array_elements(c.data->'combatAttacks') where coalesce(value->>'weaponId','')='') wlist
        where w->>'id'<>'' and w->>'name'<>''),'[]'::jsonb)) order by c.name)
        from public.campaign_agents a join public.characters c on c.id=a.character_id where a.campaign_id=p_id and not a.pending and (master or a.user_id=me)),'[]'::jsonb),
     'effects',coalesce((select jsonb_agg(jsonb_build_object('agent',e.agent,'skill',e.skill,'bonus',e.bonus,'expires',e.expires))
       from limiar_private.dice_effects e join public.campaign_agents a on a.campaign_id=e.campaign and a.character_id=e.agent
       where e.campaign=p_id and e.expires>now() and not a.pending and (master or a.user_id=me)),'[]'::jsonb));
 end if;
 if p_action='portrait' then
   select c.data#>>'{identity,avatar}' into actor from public.characters c join public.campaign_agents a on a.character_id=c.id
     where c.id=(p_data->>'agent')::uuid and a.campaign_id=p_id and not a.pending
       and exists(select from limiar_private.dice_log l where l.campaign=p_id and l.agent=c.id and me=any(l.audience));
   return jsonb_build_object('avatar',actor);
 end if;
 if p_action not in ('roll','chat','repeat','save','forget') and not master then raise exception 'dice_denied';end if;
 -- Serializa somente envios da mesma conta. Reconexões reutilizam a mesma chave.
 perform pg_advisory_xact_lock(hashtextextended(me::text||p_id::text,0));
 if p_action in ('save','forget') then
   if coalesce(length(label),0) not between 1 and 50 then raise exception 'dice_invalid';end if;
   if p_action='forget' then delete from limiar_private.dice_macros where player=me and campaign=p_id and name=label;
   else
     if coalesce(length(formula),0) not between 1 and 180 then raise exception 'dice_invalid';end if;
     for stat in select m[1] from regexp_matches(upper(formula),'\{([A-Z]{3,20})\}','g') m loop
       if stat not in ('INT','FOR','AGI','VIG','PRE') and not (skills?lower(stat)) then raise exception 'dice_skill';end if;
     end loop;
     perform limiar_private.dice_throw(regexp_replace(upper(formula),'\{[A-Z]{3,20}\}','1','g'));
     insert into limiar_private.dice_macros values(p_id,me,label,formula)
       on conflict(player,campaign,name) do update set formula=excluded.formula;
     if (select count(*) from limiar_private.dice_macros where campaign=p_id and player=me)>60 then raise exception 'dice_limit';end if;
   end if;
   return '{}';
 end if;
 if p_action in ('request','effect','apply','batch') then
   select array_agg(distinct x::uuid) into targets from jsonb_array_elements_text(p_data->'targets') x;
   if not coalesce(cardinality(targets) between 1 and 40,false) or cardinality(targets)<>(select count(*) from public.campaign_agents
     where campaign_id=p_id and character_id=any(targets) and not pending) then raise exception 'dice_target';end if;
 end if;
 if p_action='batch' then
   nonce_id:=(p_data->>'nonce')::uuid;
   if nonce_id is null or cardinality(targets)>20 then raise exception 'dice_limit';end if;
   select results into reply from limiar_private.dice_batches where campaign=p_id and author=me and nonce=nonce_id;
   if found then return reply;end if;
   reply:='{}';
   foreach aid in array targets loop
     card:=limiar_private.campaign_dice(p_id,'roll',jsonb_build_object('kind','skill','agent',aid,
       'skill',p_data->>'skill','dt',p_data->'dt','hidden',p_data->'hidden','bonus',p_data->'bonus',
       'scope',coalesce(p_data->>'scope','all'),'story',p_data->>'story','nonce',gen_random_uuid()));
     new_id:=(card->>'id')::bigint;
     select l.card into card from limiar_private.dice_log l where l.id=new_id and me=any(l.audience);
     reply:=reply||jsonb_build_object(aid::text,card->'final');
   end loop;
   insert into limiar_private.dice_batches values(p_id,me,nonce_id,reply);
   return reply;
 elsif p_action='apply' then
   if p_data->>'confirmed' is distinct from 'true' then raise exception 'dice_consent';end if;
   reply:=limiar_private.dice_apply(p_id,(p_data->>'id')::bigint,targets,me,rules);recipients:=array[me];
 else
   nonce_id:=(p_data->>'nonce')::uuid;
   if nonce_id is null then raise exception 'dice_invalid';end if;
   select * into prior from limiar_private.dice_log where campaign=p_id and author=me and nonce=nonce_id;
   if found then return jsonb_build_object('id',prior.id::text,'duplicate',true,'concealed',not me=any(prior.audience),
     'final',case when me=any(prior.audience) then prior.card->'final' end);end if;
   if (select count(*) from limiar_private.dice_log where campaign=p_id and author=me and stamp>now()-interval '10 seconds')>=24
     then raise exception 'dice_rate';end if;
   if p_action='rules' then
     rules:=jsonb_build_object('session',left(btrim(p_data->>'session'),60),'critical',(p_data->>'critical')::int,
       'zeroLow',(p_data->>'zeroLow')::boolean,'auto20',(p_data->>'auto20')::boolean,'auto1',(p_data->>'auto1')::boolean,
       'sanity',p_data->>'sanity','multiplier',(p_data->>'multiplier')::numeric,'order',p_data->>'order','rounding',p_data->>'rounding');
     if exists(select from jsonb_each_text(rules) where value is null or value='') or (rules->>'critical')::int not between 2 and 20
       or (rules->>'multiplier')::numeric not between 1 and 5 or rules->>'order' not in ('resist-first','vulnerability-first')
       or rules->>'rounding' not in ('floor','round','ceil') or not (skills?(rules->>'sanity')) then raise exception 'dice_invalid';end if;
     insert into limiar_private.dice_config values(p_id,rules) on conflict(campaign) do update set rules=excluded.rules;
     kind:='rules';card:=jsonb_build_object('title','Regras atualizadas','rules',rules);scope:='all';
   elsif p_action in ('effect','request') then
     stat:=p_data->>'skill';
     if stat is null or not (skills?stat) and not (p_action='effect' and stat='*') then raise exception 'dice_skill';end if;
     select array_agg(distinct user_id) into recipients from public.campaign_agents where campaign_id=p_id and character_id=any(targets);
     recipients:=array_append(recipients,gm);scope:='target';kind:=p_action;
     card:=jsonb_build_object('skill',stat,'targets',targets,'title',coalesce(skills->stat->>'name','Todos os testes'));
     if p_action='effect' then
       amount:=(p_data->>'bonus')::int;minutes:=(p_data->>'minutes')::int;
       if amount is null or minutes is null or abs(amount)>999 or minutes not between 1 and 1440 then raise exception 'dice_limit';end if;
       insert into limiar_private.dice_effects select p_id,x,stat,amount,now()+make_interval(mins=>minutes) from unnest(targets) x
         on conflict(campaign,agent,skill) do update set bonus=excluded.bonus,expires=excluded.expires;
       card:=card||jsonb_build_object('bonus',amount,'minutes',minutes);
     else
       dt:=(p_data->>'dt')::int;
       if dt not between 0 and 999 then raise exception 'dice_limit';end if;
       if p_data->>'hidden'='true' then hidden:=dt;dt:=null;end if;
     end if;
   elsif p_action in ('roll','chat','repeat') then
     if p_action='repeat' then
       select * into prior from limiar_private.dice_log l where campaign=p_id and author=me and l.recipe is not null
         and (p_data->>'id' is null or l.id=(p_data->>'id')::bigint) order by l.id desc limit 1;
       if not found then raise exception 'dice_repeat';end if;
       params:=prior.recipe;
     end if;
     aid:=nullif(params->>'agent','')::uuid;scope:=coalesce(params->>'scope','all');
     if scope not in ('all','gm','private','secret') then raise exception 'dice_invalid';end if;
     if aid is not null then
       select c.name,c.data into actor,ch from public.characters c join public.campaign_agents a on c.id=a.character_id
         where a.campaign_id=p_id and c.id=aid and not a.pending and (a.user_id=me or master) for share of a,c;
       if not found then raise exception 'dice_agent';end if;
     elsif master then actor:=nullif(left(btrim(params->>'npc'),80),'');end if;
     if p_action='chat' then
       if coalesce(length(btrim(params->>'message')),0) not between 1 and 1500 then raise exception 'dice_invalid';end if;
       kind:='chat';card:=jsonb_build_object('message',btrim(params->>'message'));
     else
       kind:=params->>'kind';dt:=(params->>'dt')::int;
       if kind='sanity' then kind:='skill';params:=params||jsonb_build_object('skill',rules->>'sanity');end if;
       if coalesce(kind,'') not in ('skill','attribute','attack','heal','damage','free') then raise exception 'dice_invalid';end if;
       if params->>'request' is not null then
         test_id:=(params->>'request')::bigint;
         select * into prior from limiar_private.dice_log l where l.id=test_id and l.campaign=p_id and l.kind='request' and me=any(l.audience)
            and l.card->'targets' ? aid::text and l.stamp>now()-interval '1 day';
         if not found or not exists(select from public.campaign_agents where campaign_id=p_id and character_id=aid and user_id=me)
           then raise exception 'dice_target';end if;
         if exists(select from limiar_private.dice_log where request_id=test_id and agent=aid) then raise exception 'dice_answered';end if;
         dt:=(prior.card->>'dt')::int;hidden:=prior.secret_dt;kind:='skill';
         if scope not in ('all','secret') then raise exception 'dice_scope';end if;
         params:=jsonb_build_object('skill',prior.card->>'skill','agent',aid,'bonus',params->'bonus','dt',dt);
       elsif master and params->>'hidden'='true' then hidden:=dt;dt:=null;end if;
       recipe:=(params-'nonce'-'request')||jsonb_build_object('kind',kind,'scope',scope);
       card:=limiar_private.dice_resolve(p_id,aid,ch,recipe,rules,coalesce(dt,hidden))
         ||jsonb_build_object('request',test_id::text,'story',left(params->>'story',160));
     end if;
   else raise exception 'dice_invalid';end if;
   if recipients is null then
     select array_agg(user_id) into recipients from public.campaign_members where campaign_id=p_id and
       (scope='all' or scope in ('gm','secret') and user_id=gm or scope in ('private','secret') and user_id=me);
   end if;
   card:=card||jsonb_build_object('actor',actor,'player',player_label,'scope',scope,'dt',dt,'hidden',hidden is not null);
   insert into limiar_private.dice_log(campaign,author,nonce,agent,kind,audience,session_name,card,recipe,secret_dt,request_id)
     values(p_id,me,nonce_id,aid,kind,recipients,rules->>'session',card,recipe,hidden,test_id) returning id into new_id;
   reply:=jsonb_build_object('id',new_id::text,'concealed',not me=any(recipients),
     'final',case when me=any(recipients) then card->'final' end);
 end if;
 insert into public.dice_events(campaign_id,user_id)
   select p_id,user_id from public.campaign_members where campaign_id=p_id and user_id=any(recipients) order by user_id
   on conflict(campaign_id,user_id) do update set revision=gen_random_uuid();
 return reply;
end $$;

create function public.campaign_dice(p_id uuid,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select limiar_private.campaign_dice(p_id,p_action,p_data)
$$;
do $$ declare fn regprocedure;
begin
 for fn in select p.oid::regprocedure from pg_proc p where p.pronamespace='limiar_private'::regnamespace and left(p.proname,5)='dice_' loop
   execute format('revoke all on function %s from public,anon,authenticated',fn);
 end loop;
end $$;
revoke all on function public.campaign_dice(uuid,text,jsonb),limiar_private.campaign_dice(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.campaign_dice(uuid,text,jsonb),limiar_private.campaign_dice(uuid,text,jsonb) to authenticated;
