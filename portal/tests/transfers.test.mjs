import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { muralDatabase } from './muralDb.mjs'

test('banco mantém uma importação por conta e só o dono exclui a ficha vinculada', async t => {
  const {query, rpc, login, gm, one, two, campaign} = await muralDatabase(t)
  const data = {localImport: randomUUID(), identity:{name:'Luz'}, inventory:[{name:'Amuleto'}]}
  const insert = owner => query("insert into public.characters(owner_id,name,data) values ($1,'Luz',$2) returning *",[owner,data])
  await login(one)
  const [agent] = await insert(one)
  assert.deepEqual(agent.data, data)
  await assert.rejects(insert(one), {code:'23505'})
  await rpc('campaign_action',campaign,'link',agent.id,'')
  const remove = () => query('delete from public.characters where id=$1 returning id',[agent.id])
  await login(gm)
  // O mestre abre a ficha pelo vínculo e não recebe os metadados da importação.
  assert.deepEqual(await query('select * from public.characters where id=$1',[agent.id]),[])
  const {campaign_play:linked}=await rpc('campaign_play',campaign,'sheet',{id:agent.id})
  assert.equal(linked.id,agent.id)
  assert.deepEqual(linked.data.inventory,data.inventory)
  assert.equal(linked.data.localImport,undefined)
  assert.equal(linked.editable,false)
  assert.deepEqual(await remove(),[])
  await login(two)
  const [other] = await insert(two)
  assert.deepEqual(await remove(),[])
  await login(null)
  await assert.rejects(remove(), {code:'42501'})
  await login(one)
  assert.deepEqual(await query("delete from public.characters where id=$1 and updated_at='2001-01-01' returning id",[agent.id]),[])
  assert.deepEqual(await remove(),[{id:agent.id}])
  assert.deepEqual(await remove(),[])
  assert.deepEqual(await query('select character_id from public.campaign_agents where character_id=$1',[agent.id]),[])
  assert.deepEqual(await query('select character_id from public.campaign_members where user_id=$1 and campaign_id=$2',[one,campaign]),[{character_id:null}])
  await login(two)
  assert.deepEqual(await query('select id from public.characters'),[{id:other.id}])
})
