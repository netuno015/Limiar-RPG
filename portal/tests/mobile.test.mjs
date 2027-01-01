import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import motor from '../../assent/motor.js'
import {muralDatabase} from './muralDb.mjs'

async function setup(t){
  const env=await muralDatabase(t)
  const {rpc,campaign,gm,login,one,two,query}=env
  const act=async(id,k,v={},c=campaign)=>(await rpc('handset',c,id,k,v)).handset
  const admin=(k='admin',v={})=>act(null,k,v)
  async function character(uid,name){
    await login(uid)
    const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[uid,name])
    await rpc('campaign_action',campaign,'link',id,'')
    const [phone]=(await admin('list')).devices
    assert.equal(phone.agent,id)
    return phone
  }
  const a=await character(one,'Luna'),b=await character(two,'Raul')
  await login(gm)
  const npc=(await admin('npc',{label:'Delegacia'})).id
  return {...env,act,admin,a,b,npc}
}

const nonce=()=>({nonce:randomUUID()})
test('OS 2 · reserva o mesmo espaço da ficha com armas, equipamento, consumo e poder',async t=>{
 const {admin,act,one,a,query,login}=await setup(t)
 await admin('m2_adjust',{targets:[a.id],mode:'set',cents:5000,...nonce()})
 const {id}=await admin('m2_product',{title:'Bateria',category:'Ferramentas',seller:'Museu',deep:false,cents:10,stock:80,weight:1,...nonce()})
 await login(one)
 const data={
  attributes:{FOR:1,INT:2},attributeAdjustments:{FOR:{manual:2,penalty:1}},loadAdjustment:1,
  progress:{level:5,nex:25},combat:{equipment:{belt:{carryBonus:2}},used:{ammo:1}},
  inventory:[{id:'ammo',quantity:3,weight:2},{id:'belt',weight:1,quantity:1,effects:[{id:'strong',target:'attribute',key:'FOR',value:1}]}],
  attacks:[{id:'spear',spaces:3}],abilities:[{id:'tech',power:{key:'inventario-otimizado'}}]
 }
 await query('update public.characters set data=$1 where id=$2',[data,a.agent])
 const {capacity,used}=motor.load(data)
 assert.equal(capacity-used,20)
 const quote=quantity=>act(a.id,'m2_quote',{cart:[{id,quantity,rev:1}]})
 assert.equal((await quote(capacity-used)).total,200)
 await assert.rejects(quote(capacity-used+1),/bag_full/)
})
test('OS 2 · Pix, troco, bloqueio e permissões',async t=>{
 const {act,admin,login,gm,one,two,a,b}=await setup(t)
 const change={targets:[a.id,b.id],mode:'set',cents:500099,...nonce()}
 await admin('m2_adjust',change)
 const panel=await admin('m2_admin',{id:a.id})
 assert.equal(panel.accounts.find(q=>q.id===a.id).balance,500099)
 await login(one)
 await assert.rejects(admin('m2_adjust',{...change,...nonce()}),/phone_denied/)
 await assert.rejects(act(a.id,'m2_self',{cents:200,...nonce()}),/phone_denied/)
 const pix={number:b.number,cents:20001,...nonce()}
 await act(a.id,'m2_pay',pix)
 await act(a.id,'m2_pay',pix)
 await act(a.id,'m2_reserve',{cents:99,...nonce()})
 assert.equal((await act(a.id,'m2_wallet')).balance,479999)
 await login(two)
 assert.equal((await act(b.id,'m2_wallet')).balance,520100)
 await login(gm)
 await admin('m2_adjust',{targets:[a.id],mode:'block',on:true,...nonce()})
 await login(one)
 await assert.rejects(act(a.id,'os_pay',{peer:b.id,amount:1,...nonce()}),/bank_locked/)
 await assert.rejects(act(a.id,'m2_pay',{...pix,...nonce()}),/phone_denied/)
})
test('OS 2 · estoque, cupom, reserva de capacidade, confirmação repetida e estorno',async t=>{
 const {act,admin,login,gm,one,two,a,b,query}=await setup(t)
 await admin('m2_adjust',{targets:[a.id,b.id],mode:'set',cents:500000,...nonce()})
 const input={title:'Lanterna',category:'Ferramentas',seller:'Museu',deep:false,cents:15001,stock:6,weight:1,coupon:'SUL',discount:20,secret:'runa secreta'}
 const {id}=await admin('m2_product',{...input,...nonce()})
 await login(one)
 const go=(k,v)=>act(a.id,k,v)
 await go('m2_cart',{id,quantity:2,favorite:true})
 assert(!JSON.stringify(await go('m2_shop')).includes('runa secreta'))
 const cart=[{id,rev:1,quantity:2}]
 const v={cart,coupon:'Sul'}
 await assert.rejects(go('m2_quote',{cart:[{id,rev:1,quantity:6}]}),/bag_full/)
 const quote=await go('m2_quote',v)
 assert.equal(quote.total,24002)
 const buy={...v,cents:quote.total,...nonce()}
 await assert.rejects(go('m2_buy',{...buy,cents:1}),/phone_conflict/)
 await go('m2_buy',buy);await go('m2_buy',buy)
 const state=await go('m2_shop')
 assert.equal(state.balance,475998)
 assert.equal(state.products[0].stock,4)
 assert.equal(state.orders[0].secret,'runa secreta')
 const inventory=async()=>(await query('select data from public.characters where id=$1',[a.agent]))[0].data.inventory
 assert.equal((await inventory())[0].quantity,2)
 await login(two)
 await assert.rejects(act(b.id,'m2_buy',{...buy,...nonce()}),/phone_conflict/)
 await login(gm)
 await admin('m2_refund',{id:state.orders[0].id,...nonce()})
 await login(one)
 assert.equal((await go('m2_shop')).balance,500000)
 assert.equal((await inventory()).length,0)
})
test('OS 2 · lixeira, ocultação pessoal, expiração, exclusão autorizada e cronômetro',async t=>{
 const {act,login,one,two,a,b,npc,admin}=await setup(t)
 const node=await admin('os_save',{npc,title:'Sinal',kind:'puzzle',published:true,targets:[],password:'gelo',data:{seconds:30,body:'pista'}})
 await login(one)
 const go=(k,v)=>act(a.id,k,v)
 await assert.rejects(go('os_open',{...node,code:'gelo'}),/challenge_time/)
 await go('m2_begin',node)
 assert.equal((await go('os_open',{...node,code:'gelo'})).data.body,'pista')
 const {id:room}=await go('room',{peers:[b.id]})
 const {id}=await go('send',{room,body:'alpha',...nonce()})
 await go('send',{room,body:'efêmera',ttl:600,...nonce()})
 await go('m2_hide',{room,ids:[id]})
 assert.equal((await go('history',{room})).messages.length,1)
 assert.equal((await go('app_search',{room,query:'alpha'})).items.length,0)
 await go('m2_trash',{room,on:true})
 assert.equal((await go('read')).rooms[0].discarded,true)
 await go('m2_trash',{room,on:false})
 await login(two)
 assert.equal((await act(b.id,'history',{room})).messages.length,2)
 await assert.rejects(act(b.id,'m2_hide',{room,ids:[id],everyone:true}),/phone_denied/)
 const ids=[]
 for(const body of ['eco','sinal'])ids.push((await act(b.id,'send',{room,body,...nonce()})).id)
 await act(b.id,'m2_hide',{room,ids,everyone:true})
 await login(one)
 const remaining=(await go('history',{room})).messages
 assert.equal(remaining.filter(m=>m.body==='Mensagem apagada').length,2)
 await go('m2_hide',{room,clear:true})
 assert.equal((await go('history',{room})).messages.length,0)
})

test('OS 2 · leilão, negociação, entrega agendada e recorrência sem duplicação',async t=>{
 const {act,admin,login,gm,one,two,a,b,query}=await setup(t)
 await admin('m2_adjust',{targets:[a.id,b.id],mode:'set',cents:10000,...nonce()})
 await admin('m2_adjust',{targets:[a.id],mode:'income',cents:55,days:3,...nonce()})
 const product={title:'Selo',category:'Medo',seller:'Sombra',deep:true,cents:1999,stock:1,weight:1}
 const auction=await admin('m2_product',{...product,auction:true,deadline:new Date(Date.now()+600000).toISOString(),...nonce()})
 const lot=await admin('m2_product',{...product,title:'Pergaminho',secret:'Revelação',delay:60,...nonce()})
 const go=(k,v)=>act(a.id,k,{deep:true,...v})
 await login(one)
 await go('m2_offer',{id:auction.id,cents:2222})
 await go('m2_offer',{id:lot.id,cents:1550,note:'aceita?'})
 const args={cart:[{id:auction.id,rev:1,quantity:1}]}
 await assert.rejects(go('m2_quote',args),/phone_denied/)
 await login(two)
 await assert.rejects(act(b.id,'m2_offer',{deep:true,id:auction.id,cents:2200}),/phone_conflict/)
 await login(gm)
 await admin('m2_reply',{device:a.id,id:lot.id,cents:1550,on:true,reply:'sim',...nonce()})
 await query('reset role')
 await query("update limiar_private.mobile_goods set deadline=now()-interval '1 second' where id=$1",[auction.id])
 await login(two)
 await assert.rejects(act(b.id,'m2_quote',{deep:true,...args}),/phone_denied/)
 await login(one)
 assert.equal((await act(a.id,'read')).anonymous,true)
 args.cart.push({id:lot.id,rev:1,quantity:1})
 assert.equal((await go('m2_quote',args)).total,3772)
 await go('m2_buy',{...args,cents:3772,...nonce()})
 assert(!JSON.stringify(await go('m2_shop')).includes('Revelação'))
 await query('reset role')
 await query('update limiar_private.mobile_orders set due=now() where device=$1',[a.id])
 await query('update limiar_private.mobile_repeat set due=now() where device=$1',[a.id])
 await login(one)
 await act(a.id,'read');await act(a.id,'read')
 const state=await go('m2_shop')
 assert.equal(state.balance,6283)
 assert(state.orders.some(q=>q.secret==='Revelação'))
 assert.equal((await query('select data from public.characters where id=$1',[a.agent]))[0].data.inventory.length,2)
})

test('OS 2 · acesso ao app pago, proteção por identidade e preferência individual',async t=>{
 const {act,admin,login,one,two,a,b,query,other}=await setup(t)
 await admin('m2_adjust',{targets:[a.id],mode:'set',cents:10000,...nonce()})
 const {id:install}=await admin('catalog',{kind:'app',title:'Arquivo',body:'Cofre 83'})
 const {id}=await admin('m2_product',{title:'App',category:'Aplicativos',seller:'Museu',deep:false,install,cents:4000,stock:2,...nonce()})
 await query('reset role')
 await query('insert into limiar_private.mobile_special(agent) values($1)',[a.agent])
 await query("update public.characters set name='Matheus Rodrigues' where id in ($1,$2)",[a.agent,b.agent])
 await login(one)
 await assert.rejects(query('select * from limiar_private.mobile_special'),/permission denied/)
 await assert.rejects(act(a.id,'m2_wallet',{},other),/phone_denied/)
 assert(!JSON.stringify(await act(a.id,'read')).includes('Cofre 83'))
 await assert.rejects(act(a.id,'install',{id:install,on:true}),/phone_denied/)
 await act(a.id,'m2_buy',{cart:[{id,rev:1,quantity:1}],cents:4000,...nonce()})
 await act(a.id,'m2_style',{patch:{grid:'5',lockTheme:'energy'}})
 const phone=await act(a.id,'read')
 assert.equal(phone.special,true)
 assert.equal(phone.style.grid,'5')
 assert(phone.installed.includes(install))
 assert(phone.apps.some(v=>v.body==='Cofre 83'))
 await login(two)
 const otherPhone=await act(b.id,'read')
 assert.equal(otherPhone.special,false)
 assert.equal(otherPhone.style.grid,undefined)
 assert(!JSON.stringify(otherPhone).includes('Cofre 83'))
 await assert.rejects(act(a.id,'m2_style',{patch:{grid:'3'}}),/phone_denied/)
})
