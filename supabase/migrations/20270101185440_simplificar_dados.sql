-- Substitui as rotinas instaladas preservando assinatura, privilégios e histórico.
-- As fichas continuam sendo lidas a cada teste, inclusive na repetição.
create or replace function limiar_private.dice_resolve(cid uuid,aid uuid,ch jsonb,recipe jsonb,rules jsonb,dt int)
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
   elsif kind='damage' and recipe->>'source'='blood' then
     -- A Arma de Sangue é uma ação da ficha. O servidor decide o dado e a Força.
     select case when a#>>'{power,enhanced}'='true' then '1d10' else '1d6' end into f
       from jsonb_array_elements(ch->'abilities') a
       where a#>>'{power,key}'='arma-de-sangue' and limiar_private.mobile_eligible(ch,a) limit 1;
     if not found then raise exception 'dice_weapon';end if;
     title:='Arma de Sangue · dano';
     modifier:=limiar_private.mobile_strength(ch,'FOR');
     detail:=detail||jsonb_build_object('label','Força','value',modifier);
   else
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
     damage:=jsonb_build_array(jsonb_build_object('type',case when recipe->>'source'='blood' then 'sangue' else coalesce(nullif(left(recipe->>'type',40),''),'generic') end,'amount',damage_sum));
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

create or replace function limiar_private.campaign_dice(p_id uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();master boolean;player_label text;gm uuid;rules jsonb;skills jsonb:=limiar_private.dice_skills();reply jsonb:='{}';
 cfg jsonb:='{"session":"Sessão 1","critical":20,"zeroLow":true,"auto1":false,"auto20":false,"sanity":"vontade","multiplier":2,"order":"resist-first","rounding":"floor"}';
 aid uuid;targets uuid[];recipients uuid[];actor text;ch jsonb;recipe jsonb;card jsonb;scope text;kind text;
 dt int;hidden int;test_id bigint;prior limiar_private.dice_log;nonce_id uuid;new_id bigint;stat text;amount int;minutes int;
 queued jsonb;params jsonb:=p_data;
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
 if p_action not in ('roll','chat','repeat') and not master then raise exception 'dice_denied';end if;
 -- Serializa somente envios da mesma conta. Reconexões reutilizam a mesma chave.
 perform pg_advisory_xact_lock(hashtextextended(me::text||p_id::text,0));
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
       -- A expressão exibida no cartão já inclui o ajuste circunstancial.
       -- Reutilizar seu valor numérico evita somar o bônus duas vezes.
       if prior.kind in ('free','damage','heal') and prior.recipe->>'source' is distinct from 'blood' then
         params:=(params-'bonus')||jsonb_build_object('formula',prior.card->>'expression','low',prior.card->'low');
       end if;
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
       -- Não gravar o payload arbitrário do cliente. Guardar só os campos da ação.
       select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) into recipe from jsonb_each(params) p(k,v)
         where k in ('skill','attr','weapon','mode','include','title','type','dt','hidden','npc','story','bonus','formula','low')
           and jsonb_typeof(v) in ('number','boolean','string');
       recipe:=recipe||jsonb_build_object('kind',kind,'scope',scope,'agent',aid);
       if kind='damage' and params->>'source'='blood' then recipe:=recipe||'{"source":"blood"}'::jsonb;end if;
       card:=limiar_private.dice_resolve(p_id,aid,ch,recipe,rules,coalesce(dt,hidden))
         ||jsonb_build_object('request',test_id::text,'story',left(params->>'story',160));
       recipe:=recipe-'formula'-'low';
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

-- Não alterar o cartão, o resultado, a visibilidade nem a sequência dos eventos.
-- As rolagens antigas já têm sua expressão numérica final registrada no cartão.
update limiar_private.dice_log
   set recipe=recipe-'formula'-'low'-'source'
 where recipe ?| array['formula','low','source'];

drop function limiar_private.dice_expand(jsonb,uuid,uuid,text,boolean);
drop table limiar_private.dice_macros;
