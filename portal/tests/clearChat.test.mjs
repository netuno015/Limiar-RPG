import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {muralDatabase} from './muralDb.mjs'

test('Limpar chat de dados • visibilidade, concorrência e integridade',async t=>{
  const {gm,one,two,out,campaign,other,login,rpc,query,db}=await muralDatabase(t)
  const call=async(op,fields={},id=campaign)=>(await rpc('campaign_dice',id,op,{nonce:randomUUID(),...fields})).campaign_dice
  const fetch=()=>call('fetch')
  const visible=async()=> (await fetch()).cards.map(row=>row.id)
  const roll=async(scope='all')=>(await call('roll',{kind:'free',formula:'3#d20+5',scope})).id
  const clear=(asOf,fields={},id=campaign)=>call('clear',{confirmed:true,audience:'self',selection:'all',asOf,...fields},id)
  const revision=async()=> (await query('select revision from public.dice_events where campaign_id=$1',[campaign]))[0]?.revision

  const chat=(await call('chat',{message:'Não remover as mensagens'})).id
  const a=await roll(),b=await roll()
  const foreign=(await call('roll',{kind:'free',formula:'d6'},other)).id
  await login(one)
  const secret=await roll('private')
  const shared=await roll('secret')
  const first=await fetch()
  const personal=await revision()
  await login(two)
  const second=await revision()

  await t.test('o servidor rejeita alvos de outras mesas, sigilosos, inválidos ou sem permissão',async()=>{
    await assert.rejects(clear(first.asOf,{audience:'everyone',master:true}),/dice_denied/)
    await assert.rejects(clear(first.asOf,{selection:'session',session:'Sessão 1'}),/dice_denied/)
    await assert.rejects(clear(first.asOf,{confirmed:false}),/dice_denied/)
    await assert.rejects(clear(null),/dice_cutoff/)
    await assert.rejects(clear('infinity'),/dice_cutoff/)
    await assert.rejects(clear('2999-01-01T00:00:00Z'),/dice_cutoff/)
    for(const ids of [[chat],[secret],[shared],[foreign],[a,b],[],['não numérico']]){
      await assert.rejects(clear(first.asOf,{selection:'selected',ids}),/dice_target/)
    }
    await assert.rejects(query('select * from limiar_private.dice_chat_hidden'),/permission denied/)
    await assert.rejects(clear(first.asOf,{},other),/dice_denied/)
    await login(out)
    await assert.rejects(clear(first.asOf),/dice_denied/)
    await login(null)
    await assert.rejects(clear(first.asOf),/permission denied/)
    await login(gm)
    await assert.rejects(clear(first.asOf,{selection:'selected',ids:[secret],audience:'everyone'}),/dice_target/)
    await assert.rejects(clear(first.asOf,{selection:'selected',ids:[foreign],audience:'everyone'}),/dice_target/)
    assert.deepEqual(await visible(),[shared,b,a,chat])
  })
  await t.test('ocultação de uma rolagem e limpeza pessoal não alteram a visão dos demais',async()=>{
    await login(one)
    const history=await call('history')
    const result=await clear(first.asOf,{selection:'selected',ids:[b],viewer:two})
    assert.equal(result.cleared,true)
    assert.deepEqual(result.cards.map(c=>c.id),[shared,secret,a,chat])
    assert.deepEqual(await visible(),[shared,secret,a,chat])
    assert.notEqual(await revision(),personal)
    await login(two)
    assert.deepEqual(await visible(),[b,a,chat])
    assert.equal(await revision(),second)
    await login(one)
    await clear(first.asOf)
    assert.deepEqual(await visible(),[chat])
    assert.deepEqual(await call('history'),history)
    await login(gm)
    assert.deepEqual(await visible(),[shared,b,a,chat])
    await clear(first.asOf,{selection:'selected',ids:[shared]})
    assert.deepEqual(await visible(),[b,a,chat])
  })
  await t.test('seleção coletiva é atômica, idempotente e não aceita mensagens',async()=>{
    await login(gm)
    const keep=await roll(),stamp=(await fetch()).asOf
    const action={selection:'selected',audience:'everyone',ids:[a,b]}
    await assert.rejects(clear(stamp,{...action,ids:[a,chat]}),/dice_target/)
    assert.ok((await visible()).includes(a))
    await clear(stamp,action)
    await clear(stamp,action)
    await login(two)
    assert.notEqual(await revision(),second)
    assert.deepEqual(await visible(),[keep,chat])
    await login(gm)
    assert.deepEqual((await call('fetch',{},other)).cards.map(c=>c.id),[foreign])
  })
  await t.test('sessão atual congela no instante da abertura e não remove testes pendentes',async()=>{
    await login(gm)
    const settings=(await fetch()).rules
    await call('rules',{...settings,session:'Arquivo'})
    const previous=await roll()
    await call('rules',{...settings,session:'Sótão'})
    const now=await roll()
    await login(one)
    const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Agente'])
    await rpc('campaign_action',campaign,'link',id,'')
    await login(gm)
    const request=(await call('request',{targets:[id],skill:'vontade',dt:10})).id
    const stamp=(await fetch()).asOf
    await login(two)
    const fresh=await roll()
    await login(gm)
    const session={selection:'session',audience:'everyone',session:'Sótão'}
    await assert.rejects(clear(stamp,{...session,session:'Arquivo'}),/dice_session_changed/)
    await assert.rejects(clear(stamp,{selection:'selected',ids:[fresh]}),/dice_target/)
    await clear(stamp,session)
    await login(one)
    assert.equal((await call('pending')).pending[0].id,request)
    for(const uid of [one,two,gm]){
      await login(uid)
      const ids=await visible()
      assert.ok(ids.includes(previous)&&ids.includes(fresh)&&ids.includes(chat))
      assert.equal(ids.includes(request),uid===gm||uid===one)
      assert.ok(!ids.includes(now))
    }
  })
  await t.test('limpeza global preserva novas rolagens, histórico, estatísticas e repetição após novo login',async()=>{
    await login(two)
    const privateRoll=await roll('private')
    await login(gm)
    const stamp=(await fetch()).asOf
    await login(one)
    const after=await roll()
    await login(gm)
    const history=await call('history')
    for(let i=0;i<2;i++)await clear(stamp,{audience:'everyone'})
    assert.deepEqual(await call('history'),history)
    for(const uid of [gm,one,two]){
      await login(null);await login(uid)
      const cards=(await fetch()).cards
      assert.deepEqual(cards.filter(c=>c.expression).map(c=>c.id),[after])
      assert.ok(cards.some(c=>c.id===chat))
    }
    const repeated=await call('repeat',{id:privateRoll})
    assert.ok((await visible()).includes(repeated.id))
    await db.exec('reset role')
    const [audit]=await query('select count(*) as n from limiar_private.dice_chat_hidden h join limiar_private.dice_log l on l.id=h.roll_id where l.recipe is null')
    assert.equal(Number(audit.n),0)
  })
})

test('Limpar chat de dados • paginação e limite da seleção',async t=>{
  const {campaign,gm,one,login,rpc}=await muralDatabase(t)
  const call=async(action,data={})=>(await rpc('campaign_dice',campaign,action,{nonce:randomUUID(),...data})).campaign_dice
  const message=await call('chat',{message:'Mensagem mais antiga'})
  const ids=[]
  for(const user of [gm,one]){
    await login(user)
    for(let i=0;i<22;i++)ids.push((await call('roll',{kind:'free',formula:'1d6'})).id)
  }
  await login(gm)
  const first=await call('fetch')
  assert.equal(first.cards.length,40)
  const before=first.cards.at(-1).id
  const older=await call('fetch',{before})
  assert.deepEqual(older.cards.map(c=>c.id),[...ids.slice(0,4).reverse(),message.id])
  const choice={confirmed:true,audience:'everyone',asOf:first.asOf,selection:'selected'}
  await assert.rejects(call('clear',{...choice,ids:ids.slice(0,41)}),/dice_target/)
  const some=await call('clear',{...choice,ids:ids.slice(0,40)})
  assert.deepEqual(some.cards.map(c=>c.id),[...ids.slice(-4).reverse(),message.id])
  const fresh=await call('roll',{kind:'free',formula:'2d6'})
  await call('clear',{...choice,selection:'all'})
  await login(one)
  assert.deepEqual((await call('fetch')).cards.map(c=>c.id),[fresh.id,message.id])
  assert.deepEqual((await call('fetch',{before})).cards.map(c=>c.id),[message.id])
  assert.equal((await call('history')).stats.total,45)
})
