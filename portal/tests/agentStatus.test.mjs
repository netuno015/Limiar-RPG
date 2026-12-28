import test from 'node:test'
import assert from 'node:assert/strict'
import { muralDatabase } from './muralDb.mjs'

test('painel de agentes restringe leitura e sinais ao mestre e aos vínculos aprovados',async t=>{
  const {db,query,login,one,two,gm,out,campaign,other,rpc}=await muralDatabase(t)
  const stats=()=>query('select * from public.campaign_agent_status($1)',[campaign])
  const signal=async()=>(await query('select * from public.campaign_agent_updates'))[0]
  const sheet={identity:{class:'Combatente',avatar:'privado'},notes:'segredo',
    resources:{hp:{current:13,max:20},determination:{current:2,max:4}},
    progress:{level:1,nex:5,pd:1},attributes:{PRE:2},combat:{originUse:{loss:2}},
    abilities:[{id:'a1',name:'privado',requirements:{notes:'segredo'},effects:[{target:'dt',id:'d',value:2}]}],
    inventory:[{id:'o1',notes:'privado',quantity:1,effects:[]}],resourceEvents:['segredo']}
  await login(one)
  const [{id}]=await query("insert into public.characters(owner_id,name,data) values ($1,'Ana',$2) returning id",[one,sheet])
  await rpc('campaign_action',campaign,'link',id,'')
  assert.deepEqual(await stats(),[])
  assert.equal(await signal(),undefined)
  await assert.rejects(query('insert into public.campaign_agent_updates(campaign_id) values ($1)',[campaign]),{code:'42501'})
  await login(gm)
  const first=await signal()
  assert.equal(first.campaign_id,campaign)
  assert.deepEqual(Object.keys(first).sort(),['campaign_id','id','revision'])
  const [row]=await stats()
  assert.equal(row.id,id)
  assert.deepEqual(row.stats.resources,sheet.resources)
  assert.equal(row.stats.abilities[0].effects[0].value,2)
  assert.doesNotMatch(JSON.stringify(row),/segredo|privado/)
  assert.deepEqual(await query('select * from public.campaign_agent_status($1)',[other]),[])
  await login(one)
  await query("update public.characters set data=jsonb_set(data,'{resources,hp,current}','0') where id=$1",[id])
  for(const viewer of [two,out]){
    await login(viewer)
    assert.deepEqual(await stats(),[])
    assert.equal(await signal(),undefined)
  }
  await login(null)
  await assert.rejects(stats(),{code:'42501'})
  await login(gm)
  assert.notEqual((await signal()).revision,first.revision)
  assert.equal((await stats())[0].stats.resources.hp.current,0)
  await db.exec('reset role')
  await query('update public.campaign_agents set pending=true where character_id=$1',[id])
  await login(gm)
  assert.deepEqual(await stats(),[])
  const pending=await signal()
  await login(one)
  await query("update public.characters set name='Luz' where id=$1",[id])
  await login(gm)
  assert.equal((await signal()).revision,pending.revision)
  await rpc('campaign_action',campaign,'approve_agent',id,'')
  assert.equal((await stats())[0].name,'Luz')
  const linked=await signal()
  await login(one)
  await query('delete from public.characters where id=$1',[id])
  await login(gm)
  assert.notEqual((await signal()).revision,linked.revision)
  assert.deepEqual(await stats(),[])
  await rpc('campaign_action',campaign,'delete',null,'')
  assert.equal(await signal(),undefined)
})
