-- Limiar OS 2.0. Um crédito antigo corresponde a cem centavos.
alter table limiar_private.devices
 add column coins smallint not null default 0 check(coins between 0 and 99),
 add column blocked_bank boolean not null default false,
 add column self_bank boolean not null default false,
 add column reserve bigint not null default 0 check(reserve>=0),
 add column style jsonb not null default '{}',
 add column deep_seen timestamptz not null default now(),
 add column fin_seen timestamptz not null default now();
alter table limiar_private.os_ledger add column precise bigint,add column actor uuid default auth.uid();
create index os_statement on limiar_private.os_ledger(device,at desc);
alter table limiar_private.device_conversation_members add column discarded boolean not null default false;
alter table limiar_private.device_messages add column hidden_for uuid[] not null default '{}';
create table limiar_private.mobile_special(agent uuid primary key references public.characters(id) on delete cascade);
create table limiar_private.mobile_repeat(
 id uuid primary key default gen_random_uuid(),device uuid not null references limiar_private.devices on delete cascade,
 label text not null, cents bigint not null, days int not null check(days between 1 and 365), due timestamptz not null);
create index mobile_due on limiar_private.mobile_repeat(device,due);
create table limiar_private.mobile_goods(
 id uuid primary key default gen_random_uuid(),campaign uuid not null references public.campaigns on delete cascade,
 rev integer not null default 1, deep boolean not null, active boolean not null default true,
 title text not null check(length(btrim(title)) between 1 and 80),category text not null check(length(category) between 1 and 50),
 description text not null check(length(description)<=1200),seller text not null check(length(btrim(seller)) between 1 and 48),
 image uuid references limiar_private.device_files on delete set null,install uuid references limiar_private.device_apps deferrable initially deferred,
 price int not null check(price between 1 and 100000000),stock int not null check(stock between 0 and 9999),
 weight int not null check(weight between 0 and 999), discount int not null check(discount between 0 and 95),coupon text not null,
 deadline timestamptz,auction boolean not null default false, delay int not null check(delay between 0 and 43200),
 secret text not null check(length(secret)<=1500), scam boolean not null default false,
 check(not auction or (deep and deadline is not null and stock<=1)),check(not scam or deep));
create index mobile_catalog on limiar_private.mobile_goods(campaign,active);
create index mobile_img on limiar_private.mobile_goods(image);
create index mobile_app on limiar_private.mobile_goods(install);
create table limiar_private.mobile_interest(
 device uuid references limiar_private.devices on delete cascade,goods uuid references limiar_private.mobile_goods on delete cascade,
 favorite boolean not null default false, quantity int not null default 0 check(quantity between 0 and 99),
 bid int check(bid between 1 and 100000000), proposed integer check(proposed between 1 and 100000000),accepted integer,
 note text check(length(note)<=300),answered_at timestamptz,reply text check(length(reply)<=300),primary key(device,goods));
create index mobile_bids on limiar_private.mobile_interest(goods,bid desc);
create table limiar_private.mobile_orders(
 id uuid primary key default gen_random_uuid(),device uuid not null references limiar_private.devices on delete cascade,
 goods uuid not null references limiar_private.mobile_goods on delete cascade, receipt uuid not null,
 title text not null,seller text not null,quantity integer not null,cents bigint not null check(cents>0),
 weight int not null,install uuid,secret text not null,scam boolean not null, deep boolean not null,
 created timestamptz not null default now(),due timestamptz not null,delivered timestamptz, refunded timestamptz,
 cancellation boolean default false, rating smallint check(rating between 1 and 5),unique(device,receipt,goods));
create index mobile_orders_goods on limiar_private.mobile_orders(goods);
create index mobile_orders_device on limiar_private.mobile_orders(device,due);
create table limiar_private.mobile_timer(
 device uuid references limiar_private.devices on delete cascade,node uuid references limiar_private.os_nodes on delete cascade,
 rev int not null,ends timestamptz not null,primary key(device,node));
create index timed_node on limiar_private.mobile_timer(node);
create table limiar_private.mobile_once(
 campaign uuid references public.campaigns on delete cascade,owner_id uuid not null,nonce uuid not null,action text not null,
 response jsonb not null default '{}',primary key(campaign,owner_id,nonce));
do $$ declare name text;
begin
 foreach name in array array['mobile_special','mobile_repeat','mobile_goods','mobile_interest','mobile_orders','mobile_timer','mobile_once'] loop
   execute format('revoke all on limiar_private.%I from public,anon,authenticated',name);
   execute format('alter table limiar_private.%I enable row level security',name);
   execute format('create policy private_only on limiar_private.%I for all to anon,authenticated using(false) with check(false)',name);
 end loop;
end $$;

create function limiar_private.mobile_log(dev uuid,cents bigint,descr text,ref uuid default gen_random_uuid(),override_lock boolean default false)
returns void language plpgsql set search_path='' as $$
declare total bigint; d limiar_private.devices;
begin
 select * into strict d from limiar_private.devices where id=dev for update;
 if d.blocked_bank and not override_lock then raise exception 'bank_locked';end if;
 total:=d.credits*100+d.coins+cents;
 if total<0 then raise exception 'os_funds';end if;
 if total>100000000000 then raise exception 'phone_limit';end if;
 update limiar_private.devices set credits=total/100,coins=total%100 where id=dev;
 insert into limiar_private.os_ledger(device,nonce,amount,label,precise) values(dev,ref,(cents/100)::int,left(descr,150),cents);
end $$;

-- Espelha motor.attribute para os atributos que afetam a carga, usando somente a ficha salva.
create function limiar_private.mobile_eligible(ch jsonb,item jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce((item#>>'{requirements,level}')::int,0)<=coalesce((ch#>>'{progress,level}')::int,0)
 and coalesce((item#>>'{requirements,nex}')::int,0)<=coalesce((ch#>>'{progress,nex}')::int,0)
 and (coalesce(item#>>'{requirements,attribute}','')='' or coalesce((item#>>'{requirements,value}')::int,0)
 <=coalesce((ch->'attributes'->>(item#>>'{requirements,attribute}'))::int,0))
$$;

create function limiar_private.mobile_strength(ch jsonb,stat text) returns numeric language plpgsql immutable set search_path='' as $$
declare combat jsonb:=ch->'combat'; hp int:=(ch#>>'{resources,hp,current}')::int; ref int:=(combat->>'woundReference')::int;
 total numeric:=coalesce((ch->'attributes'->>stat)::int,1)+coalesce((ch->'attributeAdjustments'->stat->>'manual')::int,0)
   -coalesce((ch->'attributeAdjustments'->stat->>'penalty')::int,0);
 fx record; val numeric; contribution numeric; times int; duration int; auto boolean; equipped boolean; bonus int;
begin
 select coalesce(sum((a->>'attributeDelta')::int),0) into bonus from jsonb_array_elements(combat->'conditions') a where a->>'attribute'=stat;
 total:=total+bonus;
 if hp>0 and hp*2<=ref then
   select case when a#>>'{power,enhanced}'='true' then 2 else 1 end into bonus
     from jsonb_array_elements(ch->'abilities') a where a#>>'{power,key}'='sangue-fervente' and limiar_private.mobile_eligible(ch,a)
     and coalesce(nullif(combat->>'ferver',''),case when a#>>'{power,choice}'='AGI' then 'AGI' else 'FOR' end)=stat limit 1;
   total:=total+coalesce(bonus,0);
 end if;
 for fx in
  with sources as (
   select item,seq,false gear from jsonb_array_elements(ch->'abilities') with ordinality t(item,seq) where limiar_private.mobile_eligible(ch,item)
   union all select item,seq,true from jsonb_array_elements(ch->'inventory') with ordinality t(item,seq)
  ), effects as (
   select item,gear,seq,e,pos,coalesce(e->>'op','add') operation,
     row_number() over(partition by gear,item->>'id',e->>'id' order by seq,pos) seen
   from sources cross join lateral jsonb_array_elements(item->'effects') with ordinality k(e,pos)
   where e->>'target'='attribute' and e->>'key'=stat and item ? 'id'
  )
  select * from effects where seen=1 order by array_position(array['add','subtract','multiply','min','max'],operation),gear,seq,pos
 loop
   equipped:=coalesce(combat->'equipment' ? (fx.item->>'id'),false);
   duration:=coalesce((fx.e->>'duration')::int,0);
   auto:=coalesce(fx.e->>'manual','false')<>'true' and coalesce(fx.item->>'mode','')<>'active' and duration=0;
   if fx.e->>'condition'='wounded' and not coalesce(hp<ref,false) or
     (fx.e->>'condition'='equipped' or fx.gear and coalesce(fx.e->>'equipped','true')<>'false') and not equipped then continue;end if;
   if fx.gear then
     if not auto then continue;end if;
     times:=coalesce((fx.item->>'quantity')::int,1)-coalesce((combat->'used'->>(fx.item->>'id'))::int,0);
   elsif auto then times:=1;
   else select count(*) into times from jsonb_array_elements(combat->'activations'->(fx.item->>'id')) a where duration=0 or (a->>'age')::int<duration;
   end if;
   if times<1 then continue;end if;
   times:=least(times,case when fx.e->>'stack'='true' then coalesce((fx.e->>'limit')::int,1) else 1 end);
   val:=coalesce((fx.e->>'value')::int,0);
   contribution:=sign(val)*least(abs(val*times),nullif((fx.e->>'ceiling')::int,0));
   total:=case fx.operation when 'add' then total+contribution when 'subtract' then total-contribution
     when 'multiply' then total*power(val,least(8,times)::numeric) when 'min' then greatest(total,val) when 'max' then least(total,val) else total end;
   total:=greatest(-9999999,least(9999999,trunc(total)));
 end loop;
 return greatest(0,least(99,total));
end $$;

-- Verifica a ficha bloqueada e inclui as reservas ainda em trânsito.
create function limiar_private.mobile_capacity(d limiar_private.devices,extra int,extra_weight bigint) returns void language plpgsql set search_path='' as $$
declare ch jsonb; bag jsonb; used numeric; cap numeric; waiting int; pending bigint;
begin
 select data into ch from public.characters where id=d.agent and owner_id=auth.uid() for update;
 if not found or jsonb_typeof(ch)<>'object' then raise exception 'phone_denied';end if;
 bag:=coalesce(ch->'inventory','[]');
 if jsonb_typeof(bag)<>'array' then raise exception 'phone_invalid';end if;
 select count(*),coalesce(sum(weight*quantity),0) into waiting,pending from limiar_private.mobile_orders
  where device=d.id and delivered is null and refunded is null and install is null and not scam;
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
 if jsonb_array_length(bag)+waiting+extra>300 or extra_weight+pending>0 and used+pending+extra_weight>cap then raise exception 'bag_full';end if;
end $$;

create function limiar_private.mobile_deliver(d limiar_private.devices,o limiar_private.mobile_orders) returns void
language plpgsql set search_path='' as $$
begin
 if o.scam then null;
 elsif o.install is not null then
   if not exists(select from limiar_private.device_apps where campaign=d.campaign and id=o.install and kind='app') then raise exception 'phone_conflict';end if;
   update limiar_private.devices set installed=array_append(array_remove(installed,o.install),o.install) where id=d.id;
 else
   perform limiar_private.mobile_capacity(d,0,0);
   update public.characters set data=jsonb_set(data,'{inventory}',coalesce(data->'inventory','[]')||jsonb_build_array(
     jsonb_build_object('id',o.id,'name',o.title,'schema',2,'quantity',o.quantity,'weight',o.weight,'category','I',
     'effects','[]'::jsonb,'notes',concat(o.seller,' · ',o.secret)))) where id=d.agent;
   if not found then raise exception 'phone_conflict';end if;
 end if;
 update limiar_private.mobile_orders set delivered=now() where id=o.id;
end $$;

create function limiar_private.mobile_reverse(d limiar_private.devices,o limiar_private.mobile_orders,reason text)
returns void language plpgsql set search_path='' as $$
declare bag jsonb; item jsonb;
begin
 if o.refunded is not null or o.device<>d.id then raise exception 'phone_conflict';end if;
 if o.delivered is not null and not o.scam then
   if o.install is not null then update limiar_private.devices set installed=array_remove(installed,o.install) where id=d.id;
   else
     select data->'inventory' into bag from public.characters where id=d.agent for update;
     select i into item from jsonb_array_elements(bag) i where i->>'id'=o.id::text;
     if not found or (item->>'quantity')::int is distinct from o.quantity or item->>'name' is distinct from o.title or
       (select count(*) from jsonb_array_elements(bag) i where i->>'id'=o.id::text)<>1 then raise exception 'refund_changed';end if;
     update public.characters set data=jsonb_set(data,'{inventory}',coalesce((select jsonb_agg(i order by pos) from jsonb_array_elements(bag)
       with ordinality a(i,pos) where (i->>'id') is distinct from o.id::text),'[]')) where id=d.agent;
   end if;
 end if;
 update limiar_private.mobile_orders set refunded=now() where id=o.id;
 update limiar_private.mobile_goods set stock=stock+o.quantity,rev=rev+1 where id=o.goods;
 perform limiar_private.mobile_log(d.id,o.cents,reason||' · '||o.title,gen_random_uuid(),true);
end $$;

create function limiar_private.mobile_tick(d limiar_private.devices) returns void language plpgsql set search_path='' as $$
declare task limiar_private.mobile_repeat; o limiar_private.mobile_orders; changed boolean:=false;
begin
 if not d.blocked_bank then
  for task in select * from limiar_private.mobile_repeat where device=d.id and due<=now() for update loop
   for i in 1..30 loop
    exit when task.due>now();
    begin
     perform limiar_private.mobile_log(d.id,task.cents,task.label||' · recorrente');
    exception when raise_exception then exit;end;
    task.due:=task.due+make_interval(days=>task.days);changed:=true;
   end loop;
   update limiar_private.mobile_repeat set due=task.due where id=task.id;
  end loop;
 end if;
 for o in select * from limiar_private.mobile_orders where device=d.id and refunded is null and delivered is null and due<=now() for update loop
   begin
    perform limiar_private.mobile_deliver(d,o);
   exception when others then
    perform limiar_private.mobile_reverse(d,o,'Entrega cancelada');
   end;
   changed:=true;
 end loop;
 if changed then perform limiar_private.phone_ping(d.campaign,null);end if;
end $$;

create function limiar_private.mobile_statement(dev uuid) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (
 select at,nonce as id,label,coalesce(precise,amount::bigint*100) as cents from limiar_private.os_ledger
 where device=dev order by at desc limit 150) a
$$;

create function limiar_private.mobile_manager(c uuid,op text,v jsonb) returns jsonb language plpgsql set search_path='' as $$
declare d limiar_private.devices; o limiar_private.mobile_orders; g limiar_private.mobile_goods;ids uuid[];
 ref uuid:=(v->>'id')::uuid; target uuid; amount bigint:=(v->>'cents')::bigint; k text:=v->>'mode';
 note text:=left(coalesce(nullif(btrim(v->>'label'),''),'Ajuste do mestre'),100); delta bigint; x jsonb;
begin
 if op='m2_admin' then
   return jsonb_build_object('accounts',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'balance',z.credits*100+z.coins,'reserve',z.reserve,
     'blocked',z.blocked_bank,'self',z.self_bank,'log',case when z.id=ref then limiar_private.mobile_statement(z.id) end,
     'rules',coalesce((select jsonb_agg(to_jsonb(t)) from limiar_private.mobile_repeat t where t.device=z.id),'[]')))
     from limiar_private.devices z join limiar_private.phone_users(c) u on u.id=z.id where z.campaign=c and z.npc is null),'[]'),
     'products',coalesce((select jsonb_agg(to_jsonb(p) order by p.title) from limiar_private.mobile_goods p where campaign=c),'[]'),
     'apps',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title)) from limiar_private.device_apps where campaign=c and kind='app'),'[]'),
     'orders',coalesce((select jsonb_agg(to_jsonb(q)) from (select a.* from limiar_private.mobile_orders a join limiar_private.devices z on z.id=a.device
       where z.campaign=c order by a.cancellation and a.refunded is null desc,a.created desc limit 250) q),'[]'),
     'offers',coalesce((select jsonb_agg(to_jsonb(i)) from limiar_private.mobile_interest i join limiar_private.mobile_goods p on p.id=i.goods
       where p.campaign=c and i.proposed is not null),'[]'));
 elsif op='m2_adjust' then
   ids:=limiar_private.os_targets(c,v->'targets');
   if cardinality(ids)<1 then raise exception 'phone_invalid';end if;
   foreach target in array ids loop
    select * into strict d from limiar_private.devices where id=target and campaign=c and npc is null for update;
    if k='block' or k='self' then
      update limiar_private.devices set blocked_bank=case when k='block' then (v->>'on')::boolean else blocked_bank end,
         self_bank=case when k='self' then (v->>'on')::boolean else self_bank end where id=target;
    elsif k='stop' then delete from limiar_private.mobile_repeat where id=ref and device=target;
    elsif amount between 0 and 100000000 then
     if k in ('income','expense') and amount>0 then
       if (select count(*) from limiar_private.mobile_repeat where device=target)>=12 then raise exception 'phone_limit';end if;
       insert into limiar_private.mobile_repeat(device,label,cents,days,due) values(target,note,case when k='income' then amount else -amount end,
          (v->>'days')::int,now()+make_interval(days=>(v->>'days')::int));
     elsif k in ('add','take','set') then
       delta:=case when k='set' then amount-d.credits*100-d.coins when k='take' then -amount else amount end;
       perform limiar_private.mobile_log(target,delta,note,gen_random_uuid(),true);
     else raise exception 'phone_invalid';end if;
    else raise exception 'phone_invalid';end if;
   end loop;
 elsif op='m2_product' then
   if ref is not null then
     select * into g from limiar_private.mobile_goods where id=ref and campaign=c for update;
     if not found or g.rev is distinct from (v->>'rev')::int or exists(select from limiar_private.mobile_interest where goods=ref and bid is not null)
       then raise exception 'phone_conflict';end if;
     if (v->>'stock')::int+(select coalesce(sum(quantity),0) from limiar_private.mobile_orders where goods=ref and refunded is null)
       >(case when (v->>'auction')::boolean then 1 else 9999 end) then raise exception 'phone_limit';end if;
   elsif (select count(*) from limiar_private.mobile_goods where campaign=c)>=120 then raise exception 'phone_limit';end if;
   if v->>'image' is not null and not exists(select from limiar_private.device_files f join limiar_private.devices z on z.id=f.device
        where z.campaign=c and z.npc is not null and f.id=(v->>'image')::uuid and f.mime like 'image/%') then raise exception 'phone_denied';end if;
   if v->>'install' is not null and not exists(select from limiar_private.device_apps where campaign=c and id=(v->>'install')::uuid and kind='app') then raise exception 'phone_denied';end if;
   if (v->>'auction')::boolean and (v->>'deadline')::timestamptz<=now() then raise exception 'phone_invalid';end if;
   if not (v->>'active')::boolean and exists(select from limiar_private.mobile_orders where goods=ref and delivered is null and refunded is null) then raise exception 'phone_conflict';end if;
   insert into limiar_private.mobile_goods(id,campaign,title,category,description,seller,deep,active,image,install,price,stock,weight,discount,coupon,deadline,auction,delay,secret,scam)
    values(coalesce(ref,gen_random_uuid()),c,v->>'title',v->>'category',coalesce(v->>'description',''),v->>'seller',
      (v->>'deep')::boolean,coalesce((v->>'active')::boolean,true),(v->>'image')::uuid,(v->>'install')::uuid,amount,
      (v->>'stock')::int,coalesce((v->>'weight')::int,0),coalesce((v->>'discount')::int,0),upper(left(btrim(coalesce(v->>'coupon','')),32)),
      (v->>'deadline')::timestamptz,coalesce((v->>'auction')::boolean,false),coalesce((v->>'delay')::int,0),
      coalesce(v->>'secret',''),coalesce((v->>'scam')::boolean,false))
    on conflict(id) do update set rev=excluded.rev+g.rev,title=excluded.title,category=excluded.category,description=excluded.description,seller=excluded.seller,
     active=excluded.active,image=excluded.image,install=excluded.install,price=excluded.price,stock=excluded.stock,weight=excluded.weight,discount=excluded.discount,
     coupon=excluded.coupon,deadline=excluded.deadline,auction=excluded.auction,delay=excluded.delay,secret=excluded.secret,scam=excluded.scam
    returning id into ref;
   update limiar_private.mobile_interest set accepted=null,proposed=null,reply=null where goods=ref;
 elsif op='m2_reply' then
   update limiar_private.mobile_interest i set answered_at=now(),accepted=case when (v->>'on')::boolean then proposed end,reply=left(v->>'reply',300)
    where device=(v->>'device')::uuid and goods=ref and proposed=amount and exists(select from limiar_private.mobile_goods where id=ref and campaign=c and deep);
   if not found then raise exception 'phone_conflict';end if;
 elsif op='m2_refund' then
   select * into strict o from limiar_private.mobile_orders where id=ref for update;
   select * into strict d from limiar_private.devices where id=o.device and campaign=c for update;
   perform limiar_private.mobile_reverse(d,o,'Estorno autorizado');
 else raise exception 'phone_denied';end if;
 perform limiar_private.phone_ping(c,null);return jsonb_build_object('id',ref);
end $$;

create function limiar_private.mobile_shop(d limiar_private.devices,op text,v jsonb) returns jsonb language plpgsql set search_path='' as $$
<<shop>>
declare g limiar_private.mobile_goods; o limiar_private.mobile_orders; i limiar_private.mobile_interest;
 ref uuid:=(v->>'id')::uuid; deep boolean:=coalesce((v->>'deep')::boolean,false); qty int; price bigint; total bigint:=0;
 token uuid:=(v->>'nonce')::uuid; chosen uuid; top_bid int; amount bigint:=(v->>'cents')::bigint; cart jsonb:=v->'cart';
 line jsonb; pack jsonb:='[]'; matched boolean:=false; coupon text:=upper(btrim(coalesce(v->>'coupon',''))); slots int:=0; mass bigint:=0;
begin
 if op='m2_shop' then
  if deep and exists(select from limiar_private.mobile_interest a where a.device=d.id and a.answered_at>d.deep_seen) then
    update limiar_private.devices set deep_seen=now() where id=d.id;
  end if;
  return jsonb_build_object('balance',case when d.os->'blocked' ? 'bank' then 0 else d.credits*100+d.coins end,'blocked',d.blocked_bank or d.os->'blocked' ? 'bank',
   'products',coalesce((select jsonb_agg((to_jsonb(p)-array['secret','scam','discount','coupon','campaign'])||
     jsonb_build_object('mine',to_jsonb(a)-'device','top',b.bid,'winner',b.device=d.id,'rating',
      (select round(avg(h.rating),1) from limiar_private.mobile_orders h join limiar_private.mobile_goods z on z.id=h.goods
        where z.campaign=d.campaign and h.seller=p.seller and h.deep=p.deep and h.refunded is null)) order by p.title)
     from limiar_private.mobile_goods p left join limiar_private.mobile_interest a on a.goods=p.id and a.device=d.id
     left join lateral(select bid,device from limiar_private.mobile_interest where goods=p.id and bid is not null order by bid desc limit 1)b on true
     where p.active and p.campaign=d.campaign and p.deep=shop.deep),'[]'),
    'orders',coalesce((select jsonb_agg((to_jsonb(q)-array['secret','scam'])||case when q.delivered is not null then jsonb_build_object('secret',q.secret,'scam',q.scam)
       else '{}'::jsonb end) from (select * from limiar_private.mobile_orders where device=d.id and mobile_orders.deep=shop.deep order by created desc limit 150) q),'[]'));
 elsif op in ('m2_cancel','m2_rate') then
  update limiar_private.mobile_orders t set cancellation=case when op='m2_cancel' then true else cancellation end,
    rating=case when op='m2_rate' then (v->>'stars')::int else rating end
    where id=ref and device=d.id and t.deep=shop.deep and refunded is null and (op='m2_cancel' or delivered is not null);
  if not found then raise exception 'phone_denied';end if;
 elsif op in ('m2_image','m2_cart','m2_offer') then
  select * into g from limiar_private.mobile_goods p where p.id=ref and campaign=d.campaign and p.deep=shop.deep and active;
  if not found then raise exception 'phone_denied';end if;
  if op='m2_image' then
   return (select jsonb_build_object('mime',mime,'content',encode(bytes,'base64')) from limiar_private.device_files where id=g.image);
  end if;
  insert into limiar_private.mobile_interest(device,goods) values(d.id,ref) on conflict do nothing;
  if op='m2_cart' then
   update limiar_private.mobile_interest set favorite=coalesce((v->>'favorite')::boolean,favorite),quantity=coalesce((v->>'quantity')::int,quantity) where goods=ref and device=d.id;
  elsif deep and amount between 1 and 100000000 and g.stock>0 and (g.deadline is null or g.deadline>now()) and not d.blocked_bank then
    if g.auction then
     if amount<g.price or amount<=coalesce((select max(bid) from limiar_private.mobile_interest where goods=ref),0)
        or amount>d.credits*100+d.coins then raise exception 'phone_conflict';end if;
     update limiar_private.mobile_interest set bid=amount where goods=ref and device=d.id;
    else
     update limiar_private.mobile_interest set proposed=amount,accepted=null,note=left(v->>'note',300),reply=null where goods=ref and device=d.id;
    end if;
  else raise exception 'phone_denied';end if;
 elsif op in ('m2_quote','m2_buy') then
  if d.blocked_bank then raise exception 'bank_locked';end if;
  if jsonb_typeof(cart) is distinct from 'array' or jsonb_array_length(cart) not between 1 and 30
    or (select count(distinct (elem->>'id')::uuid) from jsonb_array_elements(cart) elem)<>jsonb_array_length(cart) then raise exception 'phone_invalid';end if;
  for line in select value from jsonb_array_elements(cart) order by value->>'id' loop
    select * into g from limiar_private.mobile_goods p where p.campaign=d.campaign and p.active and p.deep=shop.deep and p.id=(line->>'id')::uuid for update;
    qty:=(line->>'quantity')::int;
    if not found or g.rev is distinct from (line->>'rev')::int or qty is null or qty not between 1 and 99 or g.stock<qty then raise exception 'phone_conflict';end if;
    select * into i from limiar_private.mobile_interest where device=d.id and goods=g.id;
    price:=coalesce(i.accepted,g.price);
    if g.auction then
      select bid,device into top_bid,chosen from limiar_private.mobile_interest where goods=g.id and bid is not null order by bid desc limit 1;
      if chosen is distinct from d.id or g.deadline>now() then raise exception 'phone_denied';end if;
      price:=top_bid;
    elsif g.deadline<=now() then raise exception 'phone_conflict';
    elsif coupon<>'' and g.coupon=coupon and i.accepted is null then
      price:=greatest(1,(price*(100-g.discount)+50)/100);matched:=true;
    end if;
    if g.install is not null then
      if qty<>1 or g.install=any(d.installed) or exists(select from limiar_private.mobile_orders t where t.install=g.install and t.device=d.id and t.refunded is null)
         or exists(select from jsonb_array_elements(pack) j where j->>'install'=g.install::text) then raise exception 'phone_used';end if;
    else slots:=slots+1;mass:=mass+g.weight*qty;end if;
    total:=total+price*qty;
    pack:=pack||jsonb_build_array(jsonb_build_object('id',g.id,'quantity',qty,'install',g.install,'cents',price*qty));
  end loop;
  if coupon<>'' and not matched then raise exception 'coupon_invalid';end if;
  if total>d.credits*100+d.coins then raise exception 'os_funds';end if;
  perform limiar_private.mobile_capacity(d,slots,mass);
  if op='m2_quote' then return jsonb_build_object('total',total,'lines',pack);end if;
  if amount is distinct from total then raise exception 'phone_conflict';end if;
  perform limiar_private.mobile_log(d.id,-total,case when deep then 'DeepWeb' else 'Limiar Store' end||' · '||jsonb_array_length(pack)||' produto(s)',token);
  for line in select value from jsonb_array_elements(pack) loop
    qty:=(line->>'quantity')::int;
    update limiar_private.mobile_goods set stock=stock-qty,rev=rev+1 where id=(line->>'id')::uuid returning * into strict g;
    insert into limiar_private.mobile_orders(device,goods,receipt,title,seller,quantity,cents,weight,install,secret,scam,deep,due)
     values(d.id,g.id,token,g.title,g.seller,qty,(line->>'cents')::bigint,g.weight,g.install,g.secret,g.scam,g.deep,now()+make_interval(mins=>g.delay)) returning * into o;
    if g.delay=0 then perform limiar_private.mobile_deliver(d,o);end if;
    update limiar_private.mobile_interest set quantity=0,accepted=null,proposed=null where device=d.id and goods=g.id;
  end loop;
 else raise exception 'phone_invalid';end if;
 perform limiar_private.phone_ping(d.campaign,case when op='m2_cart' then array[d.id] end);
 return jsonb_build_object('id',token,'total',total);
end $$;

create function limiar_private.mobile_wallet(d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare target limiar_private.devices; cents bigint:=(v->>'cents')::bigint; token uuid:=(v->>'nonce')::uuid;
 title text:=left(coalesce(nullif(v->>'title',''),'Transferência'),80); delta bigint;
begin
 if op='m2_wallet' then
   update limiar_private.devices set fin_seen=now() where id=d.id and exists(select from limiar_private.os_ledger l where l.device=d.id and l.at>d.fin_seen);
   return jsonb_build_object('balance',d.credits*100+d.coins,'reserve',d.reserve,'blocked',d.blocked_bank,'self',d.self_bank,
    'log',limiar_private.mobile_statement(d.id),'accounts',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'name',z.npc,'number',z.number))
       from limiar_private.devices z where z.campaign=d.campaign and z.npc is not null and
       exists(select from limiar_private.app_records a where a.device=z.id and a.category='card' and a.data->>'business'='true')),'[]'));
 end if;
 if cents is null or cents not between 0 and 100000000 or d.blocked_bank then raise exception 'phone_denied';end if;
 if op='m2_self' and d.self_bank then
   perform limiar_private.mobile_log(d.id,cents-d.credits*100-d.coins,'Saldo ajustado pelo agente',token);
 elsif op='m2_reserve' and cents>0 then
   delta:=case when (v->>'withdraw')::boolean then -cents else cents end;
   if d.reserve+delta<0 then raise exception 'os_funds';end if;
   update limiar_private.devices set reserve=reserve+delta where id=d.id;
   perform limiar_private.mobile_log(d.id,-delta,'Cofre · '||title,token);
 elsif op='m2_pay' and cents>0 then
   select z.* into target from limiar_private.devices z join limiar_private.phone_users(d.campaign) u on u.id=z.id
    where z.campaign=d.campaign and z.id<>d.id and z.number=v->>'number'
    and (z.npc is null or exists(select from limiar_private.app_records a where a.device=z.id and a.category='card' and a.data->>'business'='true'));
   if not found or limiar_private.phone_blocked(target.id,d.id) then raise exception 'phone_denied';end if;
   perform limiar_private.mobile_log(d.id,-cents,title||' → '||target.number,token);
   perform limiar_private.mobile_log(target.id,cents,title||' ← '||d.number);
 else raise exception 'phone_denied';end if;
 perform limiar_private.phone_ping(d.campaign,array_remove(array[d.id,target.id],null));
 return jsonb_build_object('id',token);
end $$;

create function limiar_private.mobile_handle(d limiar_private.devices,op text,v jsonb) returns jsonb language plpgsql set search_path='' as $$
declare ids bigint[]; i bigint; room_id uuid:=(v->>'room')::uuid; z jsonb; n limiar_private.os_nodes; deadline timestamptz; duration int;
begin
 if op='m2_style' then
   z:=v->'patch';
   if jsonb_typeof(z) is distinct from 'object' or octet_length((d.style||z)::text)>48000 or
     exists(select from jsonb_each(z) p where jsonb_typeof(p.value)<>'string' or
      (p.key in ('shell','ink','clockColor','card') and (p.value#>>'{}')!~'^#[0-9a-fA-F]{6}$') or
      (p.key in ('grid','pages','homeX','homeY','lockX','lockY','homeScale','lockScale','homeBlur','lockBlur','homeLight','lockLight','brightness','volume') and (p.value#>>'{}')!~'^[0-9]{1,3}$') or
      (p.key in ('action','shortcut') and (p.value#>>'{}') not in ('camera','clock','alerts','calculator','notes')) or
      (p.key in ('homeFile','lockFile') and p.value#>>'{}'<>'' and not exists(select from limiar_private.device_files f
       where f.id::text=p.value#>>'{}' and f.device=d.id and f.mime like 'image/%' and limiar_private.app_folder_open(d.id,f.folder,null)))) then raise exception 'phone_invalid';end if;
   update limiar_private.devices set style=style||z where id=d.id;
   perform limiar_private.phone_ping(d.campaign,array[d.id]);return '{}';
 elsif op='m2_begin' then
   select * into n from limiar_private.os_nodes where id=(v->>'id')::uuid and campaign=d.campaign;
   if not found or n.rev is distinct from (v->>'rev')::int or limiar_private.os_gate(d,n)<>1 then raise exception 'phone_denied';end if;
   duration:=least(3600,limiar_private.os_number(n.data->>'seconds',0));
   if duration<1 then raise exception 'phone_denied';end if;
   insert into limiar_private.mobile_timer(device,node,rev,ends) values(d.id,n.id,n.rev,now()+make_interval(secs=>duration))
    on conflict(device,node) do update set rev=n.rev,ends=case when mobile_timer.rev=n.rev then mobile_timer.ends else excluded.ends end returning ends into deadline;
   return jsonb_build_object('ends',deadline);
 elsif op in ('m2_trash','m2_hide') then
   if d.os->'blocked' ? 'messages' or not exists(select from limiar_private.device_conversation_members where device=d.id and room=room_id) then raise exception 'phone_denied';end if;
   if op='m2_trash' then
     update limiar_private.device_conversation_members set discarded=(v->>'on')::boolean,seen=now() where device=d.id and room=room_id;
   else
     ids:=array(select distinct a::bigint from jsonb_array_elements_text(v->'ids') a);
     if cardinality(ids)>100 or cardinality(ids)=0 and coalesce(v->>'clear','')<>'true' then raise exception 'phone_invalid';end if;
     if v->>'everyone'='true' then
       if cardinality(ids)=0 then raise exception 'phone_invalid';end if;
       foreach i in array ids loop
         perform limiar_private.app_chat(d,'app_delete_message',jsonb_build_object('room',room_id,'message',i));
       end loop;
     else
       update limiar_private.device_messages set hidden_for=array_append(hidden_for,d.id)
        where room=room_id and sent<=now() and not d.id=any(hidden_for) and (v->>'clear'='true' or id=any(ids));
     end if;
   end if;
   perform limiar_private.phone_ping(d.campaign,array[d.id]);return '{}';
 end if;
 if not d.signal or d.preferences->>'airplane'='true' or d.os->>'strength'='0' or d.os->>'internet'='off' or exists(
   select from jsonb_array_elements(limiar_private.os_frame(d)->'layers') l where l->>'kind'='signal') then raise exception 'phone_offline';end if;
 if op in ('m2_pay','m2_self','m2_reserve','m2_wallet') then
   if d.os->'blocked' ? 'bank' then raise exception 'phone_denied';end if;
   return limiar_private.mobile_wallet(d,op,v);
 end if;
 if d.npc is not null or (coalesce((v->>'deep')::boolean,false) and (d.os->'blocked' ? 'deep' or d.os->>'internet'='limited'))
   or not coalesce((v->>'deep')::boolean,false) and d.os->'blocked' ? 'store'
   or op in ('m2_buy','m2_quote','m2_offer') and d.os->'blocked' ? 'bank' then raise exception 'phone_denied';end if;
 return limiar_private.mobile_shop(d,op,v);
end $$;

create function limiar_private.mobile_dispatch(c uuid,d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare token uuid:=(v->>'nonce')::uuid; output jsonb; prior limiar_private.mobile_once; actor uuid:=auth.uid();
 once_only boolean:=op in ('m2_adjust','m2_product','m2_reply','m2_buy','m2_pay','m2_self','m2_reserve','m2_refund');
begin
 if once_only then
   if token is null then raise exception 'phone_invalid';end if;
   select * into prior from limiar_private.mobile_once where campaign=c and owner_id=actor and nonce=token;
   if found then
     if prior.action<>op||coalesce(d.id::text,'') then raise exception 'phone_conflict';end if;
     return prior.response;
   end if;
 end if;
 if d.id is null then
   if not exists(select from public.campaigns where id=c and gm_id=actor) then raise exception 'phone_denied';end if;
   output:=limiar_private.mobile_manager(c,op,v);
 else output:=limiar_private.mobile_handle(d,op,v);end if;
 if once_only then insert into limiar_private.mobile_once values(c,actor,token,op||coalesce(d.id::text,''),output);end if;
 return output;
end $$;

do $$ declare fn regprocedure;
begin
 for fn in select p.oid::regprocedure from pg_catalog.pg_proc p
  where p.pronamespace='limiar_private'::regnamespace and left(p.proname,7)='mobile_' loop
   execute format('revoke all on function %s from public,anon,authenticated',fn);
 end loop;
end $$;

-- O catálogo anterior continua gratuito. Um app pago só entrega conteúdo após a compra ou instalação pelo mestre.
create function limiar_private.mobile_can_read_app(c uuid,dev uuid,app_id uuid) returns boolean
 language sql stable security invoker set search_path='' as $$
 select not exists(select from limiar_private.mobile_goods where campaign=c and install=app_id)
   or exists(select from limiar_private.devices z where z.campaign=c and z.id=dev and app_id=any(z.installed))
   or exists(select from limiar_private.mobile_orders o where o.device=dev and o.install=app_id and o.delivered is not null and not o.scam and o.refunded is null)
$$;
revoke all on function limiar_private.mobile_can_read_app(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function limiar_private.phone_file(c uuid,d uuid,f uuid,online boolean)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from limiar_private.device_files x join limiar_private.devices owner on x.device=owner.id
 where x.id=f and owner.campaign=c and (x.device=d or (online and (
 exists(select from limiar_private.device_messages m join limiar_private.device_conversation_members r on m.room=r.room
  where r.device=d and not d=any(m.hidden_for) and m.file_id=f and m.sent<=now() and (m.vanish is null or m.vanish>now()))
 or exists(select from limiar_private.device_apps a where a.campaign=c and a.file_id=f and limiar_private.mobile_can_read_app(c,d,a.id))
 or exists(select from limiar_private.device_events e where e.device=d and e.file_id=f and now()>=e.starts and now()<e.ends)))))
$$;

create or replace function limiar_private.phone_chat(d limiar_private.devices,op text,v jsonb)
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
   from limiar_private.device_messages m where m.room=r and not d.id=any(m.hidden_for) and m.sent<=now() and (m.vanish is null or m.vanish>now())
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
    if (d.npc is null and (v ? 'at')) or ttl not between 0 and 86400 or stamp>now()+interval '365 days' then raise exception 'phone_denied';end if;
    if (select count(*) from limiar_private.device_messages where sender=d.id and created>now()-interval '1 minute')>=60 then raise exception 'phone_limit';end if;
    insert into limiar_private.device_messages(sender,room,nonce,body,file_id,sent,vanish)
     values(d.id,r,(v->>'nonce')::uuid,btrim(coalesce(v->>'body','')),f,stamp,case when ttl>0 then stamp+make_interval(secs=>ttl) end)
     returning id into mid;
    update limiar_private.device_conversation_members set typing_until=null,discarded=false where room=r and device=d.id;
  else raise exception 'phone_invalid';end if;
 end if;
 perform limiar_private.phone_ping(d.campaign,peers);
 return jsonb_build_object('id',mid::text);
end $$;

create or replace function limiar_private.phone_read(d limiar_private.devices)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; rooms jsonb; next_time timestamptz; live jsonb; online boolean:=d.signal;
begin
 result:=jsonb_build_object('battery',d.battery,'signal',online,'suspended',d.suspended,'offset',d.offset_min,
   'pinned',d.pin_hash is not null,'server',now(),'settings',d.settings,'installed',d.installed);
 if online then
   select jsonb_agg(to_jsonb(t) order by latest desc nulls last) into rooms from (
     select k.discarded,b.id,b.title,b.pair is null as grouped,
      array(select device from limiar_private.device_conversation_members where room=b.id and device<>d.id) peers,
      (select max(typing_until) from limiar_private.device_conversation_members where room=b.id and device<>d.id and typing_until>now()) typing,
      a.latest,a.unread,a.pending
     from limiar_private.device_conversation_members k join limiar_private.device_conversations b on b.id=k.room
     cross join lateral (select max(m.sent) latest,count(*) filter(where m.sender<>d.id and m.sent>coalesce(k.seen,'-infinity')) unread,
         bool_or(m.sender<>d.id and m.sent>coalesce(k.delivered,'-infinity')) pending
       from limiar_private.device_messages m where m.room=b.id and not d.id=any(m.hidden_for) and m.sent<=now() and (m.vanish is null or m.vanish>now())) a
     where k.device=d.id and (a.latest is not null or b.creator=d.id or k.discarded)) t;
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
  'apps',coalesce((select jsonb_agg(to_jsonb(a)-'campaign') from limiar_private.device_apps a where online and campaign=d.campaign and limiar_private.mobile_can_read_app(d.campaign,d.id,a.id)),'[]'),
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

create or replace function limiar_private.app_chat(d limiar_private.devices,op text,v jsonb) returns jsonb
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
       'quote',case when not d.id=any(b.hidden_for) and not b.single_use and b.vanish is null then left(coalesce(b.details->'variants'->>d.id::text,b.body),180) end,
       'reactions',(select jsonb_agg(value) from jsonb_each(t.reactions))) order by i),'[]') into x
     from jsonb_array_elements(result->'messages') with ordinality z(a,i)
     join limiar_private.device_messages t on t.id=(a->>'id')::bigint
     left join limiar_private.device_messages b on b.id=(t.details->>'reply')::bigint and b.room=rid;
   return jsonb_build_object('messages',x);
 elsif op='app_search' then
   select coalesce(jsonb_agg(to_jsonb(xm)),'[]') into x from (
    select id::text,sent,coalesce(details->'variants'->>d.id::text,body) body from limiar_private.device_messages
     where room=rid and not d.id=any(hidden_for) and sent<=now() and not single_use and vanish is null and
      position(lower(left(v->>'query',100)) in lower(coalesce(details->'variants'->>d.id::text,body)))>0 order by sent desc limit 50) xm;
   return jsonb_build_object('items',x);
 else
   select * into m from limiar_private.device_messages where id=mid and room=rid and not d.id=any(hidden_for) and sent<=now() and (vanish is null or vanish>now()) for update;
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

create or replace function limiar_private.app_request(c uuid,dev uuid,op text,v jsonb) returns jsonb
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
 if op in ('m2_admin','m2_adjust','m2_product','m2_reply','m2_refund') then
    return limiar_private.mobile_dispatch(c,d,op,v);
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
 if op='m2_wall' then
   return (select jsonb_build_object('mime',z.mime,'content',encode(z.bytes,'base64')) from limiar_private.device_files z
    where z.device=d.id and z.id::text=d.style->>'lockFile' and z.mime like 'image/%' and limiar_private.app_folder_open(d.id,z.folder,null));
 end if;
 locked:=d.battery=0 or d.suspended or d.pin_hash is not null and
    (d.ticket is null or d.expires<=now() or d.ticket::text is distinct from v->>'ticket');
 if locked then
   if op='read' then return limiar_private.os_request(c,dev,op,v)||jsonb_build_object('lockLabel',d.app_prefs->>'lock','special',exists(select from limiar_private.mobile_special where agent=d.agent),
    'style',(select jsonb_object_agg(key,value) from jsonb_each(d.style) where key in ('lockFile','lockTheme','lockX','lockY','lockScale','lockBlur','lockLight','clockColor','clockType','shortcut','brightness','lockWidget')));end if;
   if op='unlock' then return limiar_private.os_request(c,dev,op,v);end if;
   raise exception 'phone_locked';
 end if;
 d.os:=jsonb_set(coalesce(d.os,'{}'),'{blocked}',coalesce(d.os->'blocked','[]')||
   coalesce((select jsonb_agg(key) from jsonb_each(d.app_policy->'apps') where value->>'mode' in ('blocked','removed')),'[]'));
 d.os:=jsonb_set(d.os,'{blocked}',(d.os->'blocked')||coalesce((select jsonb_agg(k) from unnest(array['page','file','folder','mission']) k where d.os->'blocked' ? limiar_private.app_key(k)),'[]'));
 if left(op,3)='m2_' then return limiar_private.mobile_dispatch(c,d,op,v);end if;
 if op='install' and (v->>'on')::boolean and exists(select from limiar_private.mobile_goods g where g.campaign=c and g.install=(v->>'id')::uuid)
    and not exists(select from limiar_private.mobile_orders t where t.device=d.id and t.install=(v->>'id')::uuid and t.delivered is not null and not t.scam and t.refunded is null)
    then raise exception 'phone_denied';end if;
 if op in ('app_settle','os_pay','os_buy','os_sell') and d.blocked_bank then raise exception 'bank_locked';end if;
 if op='export' and exists(select from limiar_private.device_messages where id=(v->>'message')::bigint and d.id=any(hidden_for)) then raise exception 'phone_denied';end if;
 if op='os_pay' and exists(select from limiar_private.devices where id=(v->>'peer')::uuid and blocked_bank) then raise exception 'bank_locked';end if;
 if d.os->'blocked' ? 'terminal' then d.os:=jsonb_set(d.os,'{blocked}',(d.os->'blocked')||'["puzzle"]'::jsonb);end if;
 if op in ('pin','lock') then update limiar_private.app_folders set sid=null,until_at=null where device=dev;end if;
 if op='read' then
   if exists(select from limiar_private.mobile_orders r where r.device=dev and r.delivered is null and r.refunded is null and r.due<=now())
     or not d.blocked_bank and exists(select from limiar_private.mobile_repeat t where t.device=dev and t.due<=now()) then
     perform from public.campaigns where id=c for update;
     perform limiar_private.mobile_tick(d);
   end if;
   raw:=limiar_private.os_request(c,dev,op,v);
   if raw->>'locked'='true' then return raw;end if;
   raw:=limiar_private.app_read(d,raw,sid_key);
   if d.os->'blocked' ? 'messages' then raw:=raw||'{"rooms":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'notes' then raw:=raw||'{"notes":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'calls' then raw:=raw||'{"meeting":null,"calls":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'contacts' then raw:=raw||'{"contacts":[]}'::jsonb;end if;
   if d.os->'blocked' ? 'files' then raw:=raw||'{"files":[],"folders":[]}'::jsonb;end if;
   return raw||jsonb_build_object('style',d.style,'special',exists(select from limiar_private.mobile_special where agent=d.agent),
     'paid',coalesce((select jsonb_agg(distinct g.install) from limiar_private.mobile_goods g where g.campaign=c and g.install is not null
       and not exists(select from limiar_private.mobile_orders o where o.device=dev and o.install=g.install and o.delivered is not null and not o.scam and o.refunded is null)),'[]'),
     'anonymous',not (d.os->'blocked' ? 'deep') and exists(select from limiar_private.mobile_interest a join limiar_private.mobile_goods g on g.id=a.goods
        where a.device=d.id and a.answered_at>d.deep_seen and g.active and g.deep and a.reply is not null),
     'fin',case when not(d.os->'blocked' ? 'bank') then (select label from limiar_private.os_ledger l where l.device=dev and l.at>d.fin_seen order by at desc limit 1) end,
     'next',least((raw->>'next')::timestamptz,(select min(due) from limiar_private.mobile_orders where device=dev and refunded is null and delivered is null),
        (select min(due) from limiar_private.mobile_repeat where device=dev and due>now())));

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
     x:=jsonb_set(x,'{items}',coalesce((select jsonb_agg(j||jsonb_build_object('seconds',least(3600,limiar_private.os_number(n.data->>'seconds',0)),'ends',t.ends))
       from jsonb_array_elements(x->'items') j join limiar_private.os_nodes n on n.id=(j->>'id')::uuid
       left join limiar_private.mobile_timer t on t.device=dev and t.node=n.id and t.rev=n.rev),'[]'));
     if d.os->'blocked' ? 'bank' then x:=x||'{"ledger":[],"balance":0}'::jsonb;end if;
     if d.os->'blocked' ? 'market' then x:=x||'{"trades":[]}'::jsonb;end if;
     return jsonb_set(x,'{trash}',coalesce((select jsonb_agg(j) from jsonb_array_elements(x->'trash') j
       join limiar_private.device_files h on h.id=(j->>'id')::uuid where limiar_private.app_folder_open(d.id,h.folder,sid_key)),'[]'));
   elsif op='app_inspect' then return limiar_private.app_inspect(d,v);
   elsif op in ('os_open','os_view','os_media','os_choice','os_comment','os_play') then
     if op='os_comment' and not online then raise exception 'phone_offline';end if;
     if op='os_open' and exists(select from limiar_private.os_nodes n where n.campaign=c and n.id=(v->>'id')::uuid
       and limiar_private.os_number(n.data->>'seconds',0)>0 and limiar_private.os_gate(d,n)=1 and not exists(
          select from limiar_private.mobile_timer t where t.device=d.id and t.node=n.id and t.rev=n.rev and t.ends>clock_timestamp()))
       then raise exception 'challenge_time';end if;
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
