import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {muralDatabase} from './muralDb.mjs'

test('Dados nativos • interpretador, campanhas e ficha',async t=>{
 const {db,gm,one,two,out,login,query,rpc,campaign,other}=await muralDatabase(t)
 const call=async(action,data={},cid=campaign)=>(await rpc('campaign_dice',cid,action,{nonce:randomUUID(),...data})).campaign_dice
 const list=async()=> (await call('fetch')).cards
 const roll=async(data)=>{const r=await call('roll',{kind:'free',...data});return (await list()).find(x=>x.id===r.id)}
 const agents=[]
 for(const uid of [one,two]){
   await login(uid)
   const [{id}]=await query('insert into public.characters(owner_id,name,data) values($1,$2,$3) returning id',[uid,'Luna',{
     attributes:{INT:3,AGI:0,FOR:2,VIG:1,PRE:2},skills:{investigacao:{training:5,others:0},luta:{training:10},percepcao:{training:5}},
     resources:{hp:{current:19,max:20}},damageProfile:{fogo:{resistance:2,vulnerable:true},corte:{immune:true}},
     combat:{equipment:{scope:{name:'Lente'}},conditions:[{name:'Lesão',skillKey:'luta',skillDelta:-2}]},
     inventory:[{id:'scope',name:'Lente',quantity:1,effects:[{id:'plus',target:'skill',key:'luta',value:5,equipped:true}]}],
     combatAttacks:[{id:'blade',name:'Faca',check:'luta',attribute:'FOR',attackBonus:1,criticalAt:18,multiplier:3,components:[{type:'corte',formula:'2d4+2'},{type:'fogo',formula:'1d6',critical:false}]}]
   }])
   await rpc('campaign_action',campaign,'link',id,'')
   agents.push(id)
 }
 const [agent,b]=agents
 await t.test('soma, repetição, dados mistos, keep por índice e limites',async()=>{
   await db.exec('reset role')
   const parse=async f=>(await query('select limiar_private.dice_throw($1) r',[f]))[0].r
   for(const formula of ['1d20','3#d20+5','2#d20+10','4#d20+15','1d4','2d6','3d8+5','2d10-2','1d100','2d6+1d8+5','3#1d6+2','2d20kh1','2d20kl1','4d6kh3','2D6 + 5','100d2kh50','2d10-1d4+2']){
     const v=await parse(formula)
     assert.equal(v.rows.length,Number(formula.split('#').length>1?formula.split('#')[0]:1))
     assert.equal(v.final,Math.max(...v.rows.map(x=>x.total)))
     for(const row of v.rows){
       let total=row.fixed
       if(formula.endsWith('+5'))assert.equal(row.fixed,5)
       for(const g of row.groups){
         assert.ok(g.values.every(x=>x>=1&&x<=g.faces))
         const kept=g.kept.map(k=>g.values[k-1])
         assert.equal(new Set(g.kept).size,kept.length)
         if(formula.includes('k')) assert.deepEqual(kept,[...g.values].sort((a,b)=>formula.includes('kl')?a-b:b-a).slice(0,Number(formula.split(/k[hl]/)[1])))
         total+=g.sign*kept.reduce((a,b)=>a+b,0)
       }
       assert.equal(row.total,total)
     }
   }
   for(const invalid of ['1d0','1d1','1d1001','0d6','2#60d2','1d6kh2','5d6kl0','2d6+10001','1d4;select 1','40','1d20 +','##d20','0#d20','d20'.repeat(120)])await assert.rejects(parse(invalid),/dice_/)
 })
 await t.test('dados privados, canal sem conteúdo, idempotência e repetição',async()=>{
   await login(one)
   await assert.rejects(query('select * from limiar_private.dice_log'),/permission denied/)
   const nonce=randomUUID()
   const x=await call('roll',{kind:'free',formula:'3#d20+5',scope:'private',nonce,final:999,player:'X'})
   assert.equal((await call('roll',{kind:'free',formula:'d4',nonce})).id,x.id)
   const y=await call('repeat')
   assert.notEqual(x.id,y.id)
   const z=await roll({formula:'2d10',scope:'secret'})
   const w=await call('roll',{kind:'free',formula:'1d20',scope:'gm'})
   assert.equal(w.concealed,true)
   assert.equal(w.final,null)
   assert.equal((await list()).length,3)
   assert.ok((await list()).every(r=>r.final<=25 && r.player!=='X'))
   await login(gm);assert.deepEqual((await list()).map(r=>r.id),[w.id,z.id])
   await login(two);assert.deepEqual(await list(),[])
   assert.deepEqual(await query('select * from public.dice_events'),[])
   await assert.rejects(call('rules'),/dice_denied/)
   await assert.rejects(call('roll',{kind:'skill',agent,skill:'luta'}),/dice_agent/)
   await login(out);await assert.rejects(list(),/dice_denied/)
   await login(null);await assert.rejects(list(),/permission denied/)
   await login(gm);assert.deepEqual((await call('fetch',{},other)).cards,[])
 })
 await t.test('perícias, macros dinâmicas, efeitos, armas e atributo zero',async()=>{
   await login(one)
   const s=await roll({kind:'skill',agent,skill:'investigacao'})
   assert.equal(s.expression,'3#d20+5')
   const i=await roll({kind:'skill',agent,skill:'iniciativa'})
   assert.equal(i.rows.length,2);assert.equal(i.final,Math.min(...i.rows.map(r=>r.total)))
   const atk=await roll({kind:'attack',agent,weapon:'blade',mode:'test'})
   assert.equal(atk.expression,'2#d20+14');assert.equal(atk.threshold,18)
   const d=await roll({kind:'attack',agent,weapon:'blade',mode:'critical'})
   assert.equal(d.count,7);assert.equal(d.parts[0].roll.rows[0].fixed,2)
   const formula='{INT}#d20+{INVESTIGACAO}'
   await call('save',{name:'Buscar',formula})
   assert.equal((await call('fetch')).macros[0].formula,formula)
   assert.equal((await roll({formula,agent})).expression,s.expression)
   await login(gm);await call('effect',{skill:'investigacao',targets:[agent],bonus:4,minutes:5})
   await login(one);await query("update public.characters set data=jsonb_set(data,'{attributes,INT}','4') where id=$1",[agent])
   assert.equal((await roll({formula,agent})).expression,'4#d20+9')
   await login(two)
   assert.equal((await call('fetch')).macros.length,0)
   await assert.rejects(call('roll',{kind:'free',formula,agent}),/dice_agent/)
 })
 await t.test('solicitações coletivas e individuais, DT oculta e resposta única',async()=>{
   await login(gm)
   const req=await call('request',{skill:'percepcao',targets:agents,dt:913,hidden:true})
   await login(two);assert.equal((await call('pending')).pending.length,1)
   await login(one)
   const view=await call('fetch');assert.equal(view.pending.length,1);assert.equal(view.cards.find(c=>c.id===req.id).dt,null)
   assert.ok(!Object.hasOwn(view.cards.find(c=>c.id===req.id),'targets'))
   await assert.rejects(call('roll',{kind:'skill',request:req.id,agent,scope:'private'}),/dice_scope/)
   const answer=await roll({request:req.id,agent,formula:'20d20',dt:0})
   assert.equal(answer.expression,'2#d20+5');assert.equal(answer.success,false);assert.equal(answer.dt,null)
   await assert.rejects(call('roll',{kind:'skill',request:req.id,agent}),/dice_answered/)
   assert.equal((await call('pending')).pending.length,0)
   await login(gm);assert.equal((await list()).find(c=>c.id===answer.id).dt,913)
   await assert.rejects(call('roll',{kind:'skill',request:req.id,agent:b}),/dice_target/)
   await call('request',{skill:'vontade',targets:[agent],dt:20})
   await login(two);assert.equal((await call('pending')).pending.length,1)
   await assert.rejects(call('apply',{targets:[b]}),/dice_denied/)
 })
 await t.test('rolagem em massa, repetição de envio e configurações da campanha',async()=>{
   await login(two)
   await assert.rejects(call('batch',{targets:agents,skill:'iniciativa'}),/dice_denied/)
   await login(gm)
   const settings=(await call('fetch')).rules
   await call('rules',{...settings,session:'Noite',critical:18,sanity:'fortitude'})
   const input={nonce:randomUUID(),targets:agents,skill:'iniciativa'}
   const totals=await call('batch',input)
   assert.deepEqual(Object.keys(totals).sort(),agents.slice().sort())
   assert.deepEqual(await call('batch',input),totals)
   const h=await call('history',{session:'Noite',category:'iniciativa'})
   assert.equal(h.stats.total,2)
   for(const row of h.cards)assert.equal(row.final,totals[row.agent])
   assert.equal((await roll({kind:'sanity',agent})).title,'Fortitude')
 })
 await t.test('PV autorizados, imunidade, vulnerabilidade, resistência, cura, histórico',async()=>{
   await login(gm)
   const apply=id=>call('apply',{id,targets:[agent],confirmed:true})
   const dmg=await roll({kind:'damage',type:'fogo',formula:'1d2+4'})
   await assert.rejects(apply(dmg.id),/dice_consent/)
   await login(one);await rpc('campaign_play',campaign,'access',{id:agent,field:'edit',value:true})
   await login(gm)
   const hp=19-2*(dmg.final-2)
   assert.equal((await apply(dmg.id)).applied[0].to,hp)
   assert.equal((await apply(dmg.id)).applied.length,0)
   await assert.rejects(call('apply',{id:dmg.id,targets:[agent],confirmed:true},other),/dice_target/)
   assert.equal((await apply((await roll({kind:'damage',formula:'d20',type:'corte'})).id)).applied[0].to,hp)
   assert.equal((await apply((await roll({kind:'heal',formula:'1d4+20'})).id)).applied[0].to,20)
   const hist=await call('history',{category:'damage',search:'1d2+4'})
   assert.equal(hist.stats.total,1);assert.equal(hist.stats.maxDamage,dmg.final);assert.equal(hist.cards[0].changes[0].to,hp)
   await login(one);assert.equal((await list()).find(c=>c.id===dmg.id).changes,null)
   await rpc('campaign_play',campaign,'access',{id:agent,field:'edit',value:false})
   await login(gm)
   await assert.rejects(apply((await roll({kind:'damage',formula:'d6'})).id),/dice_consent/)
 })
})
