import test from 'node:test'
import assert from 'node:assert/strict'
import {muralDatabase} from './muralDb.mjs'

test('autorização e recursos são por vínculo, reset preserva condições e saldos', async t=>{
  const {login,one,two,gm,campaign,other,query,rpc}=await muralDatabase(t)
  const play=async(action,data={},id=campaign)=>(await rpc('campaign_play',id,action,data)).campaign_play
  const original={identity:{name:'Íris'},notes:'Privado',resources:{hp:{current:4,max:20},determination:{current:9,max:10}},
    combat:{turn:4,spent:3,conditions:[{name:'Ferida',turns:2}],scene:{surged:true,temporary:1}}}
  const add=async uid=>{
    await login(uid)
    const [{id}]=await query("insert into public.characters(owner_id,name,data) values ($1,'Íris',$2) returning id",[uid,original])
    await rpc('campaign_action',campaign,'link',id,'')
    return id
  }
  const id=await add(one), second=await add(two)
  await assert.rejects(play('access',{id,field:'edit',value:true}),/LINK_GONE/)
  await assert.rejects(play('mode',{mode:'pd'}),/GM_REQUIRED/)
  await assert.rejects(play('restart',{confirmed:true}),/GM_REQUIRED/)
  await login(gm)
  assert.deepEqual(await query('select * from public.characters where id=$1',[id]),[])
  await assert.rejects(play('sheet',{id},other),/LINK_GONE/)
  const sheet=await play('sheet',{id})
  assert.equal(sheet.data.notes,undefined)
  const update={id,name:'Íris',data:{...sheet.data,notes:'X',description:'História'},version:sheet.updated_at}
  await assert.rejects(play('save',update),/EDIT_DENIED/)
  await login(one)
  await play('access',{id,field:'edit',value:true})
  await login(gm)
  assert.equal((await play('save',update)).data.description,'História')
  await assert.rejects(play('save',update),/CONFLICT/)
  await play('mode',{mode:'pd'})
  const config=await play('mode',{id,mode:'classic'})
  assert.equal(config.mode,'pd')
  assert.equal(config.links[id].mode,'classic')
  assert.equal((await play('read')).links[second].mode,null)
  const a=await play('start',{order:[{id,initiative:3},{id:second,initiative:15}],revision:config.turns.revision})
  const b=await play('next',{revision:a.turns.revision})
  const c=await play('next',{revision:b.turns.revision})
  assert.equal(c.turns.round,2)
  await login(one)
  await query('update public.characters set data=$1 where id=$2',[original,id])
  await play('access',{id,field:'edit',value:false})
  await login(gm)
  await assert.rejects(play('save',update),/EDIT_DENIED/)
  await assert.rejects(play('restart',{revision:b.turns.revision,confirmed:true}),/PLAY_CONFLICT/)
  await assert.rejects(play('restart',{revision:c.turns.revision}),/BAD_SETTINGS/)
  const end=await play('restart',{revision:c.turns.revision,confirmed:true})
  assert.equal(end.turns.round,1)
  assert.equal(end.turns.position,0)
  assert.deepEqual(end.turns.order.map(a=>a.id),[second,id])
  await login(one)
  const [{data}]=await query('select data from public.characters where id=$1',[id])
  assert.deepEqual(data,{...original,combat:{...original.combat,turn:1,spent:0,scene:{temporary:1}}})
  await play('access',{id,field:'notes',value:true})
  await login(gm)
  assert.equal((await play('sheet',{id})).data.notes,'Privado')
  await rpc('campaign_action',campaign,'unlink',id,'')
  await assert.rejects(play('sheet',{id}),/LINK_GONE/)
})
