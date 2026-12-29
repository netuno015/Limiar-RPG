import test from 'node:test'
import assert from 'node:assert/strict'
import {muralDatabase} from './muralDb.mjs'
import {randomUUID} from 'node:crypto'

test('documento censura só a ocorrência escolhida e bloqueia o original até a última revelação',async t=>{
  const {one,gm,login,campaign,rpc}=await muralDatabase(t)
  const {id}=(await rpc('mural_write',campaign,null,null,'create',{name:'Jornal'})).mural_write
  const read=async()=>(await rpc('mural_read',campaign,id,null)).mural_read
  const write=async(action,data)=>rpc('mural_write',campaign,id,(await read()).version,action,data)
  await write('clue',{kind:'document',mime:'application/pdf',title:'Ficha antiga',body:'🔎 Lia e Lia',visibility:'revealed',
    content:Buffer.from('%PDF-1.5 teste').toString('base64'),x:0,y:0})
  const key=(await read()).clues[0].id
  const file=()=>rpc('mural_file',campaign,id,key,null)
  const mask=masks=>write('seal',{id:key,masks})
  await assert.rejects(mask([{start:6,text:'Lia'}]),/mural_invalid/)
  await assert.rejects(mask([{start:2,text:'Lia'},{start:3,text:'ia'}]),/mural_invalid/)
  await mask([{start:8,text:'Lia'}])
  await assert.rejects(write('clue',{id:key,title:'Ficha antiga',body:'Outro texto',visibility:'revealed'}),/mural_masked/)
  await write('present',{})
  await login(one)
  const doc=(await read()).clues[0]
  assert.equal(doc.body,'🔎 Lia e ████')
  assert.equal(doc.file_id,null)
  await assert.rejects(file(),/mural_denied/)
  await login(gm)
  assert.ok((await file()).mural_file.content)
  await mask([])
  await login(one)
  assert.equal((await read()).clues[0].body,'🔎 Lia e Lia')
  assert.ok((await file()).mural_file.content)
})

test('a pista enviada a um agente perde acesso ao desfazer o vínculo, inclusive após novo ingresso',async t=>{
  const {one,two,gm,login,campaign,rpc,query}=await muralDatabase(t)
  const {id}=(await rpc('mural_write',campaign,null,null,'create',{name:'A carta'})).mural_write
  const read=async()=>(await rpc('mural_read',campaign,id,null)).mural_read
  await login(one)
  const [{id:agent}]=await query("insert into public.characters(owner_id,name) values ($1,'Aurora') returning id",[one])
  const link=action=>rpc('campaign_action',campaign,action,agent,'')
  await link('link')
  await login(gm)
  const note={kind:'note',title:'Carta',body:'Selada',x:50,y:70,visibility:'individual',agent_access:[agent]}
  assert.deepEqual((await read()).agents,[{id:agent,owner:one,name:'Aurora'}])
  await assert.rejects(rpc('mural_write',campaign,id,1,'clue',{...note,audience:[two]}),/mural_audience/)
  await rpc('mural_write',campaign,id,1,'clue',{...note,audience:[one]})
  assert.deepEqual((await read()).clues[0].agent_access,[agent])
  await rpc('mural_write',campaign,id,2,'present',{})
  await login(two)
  assert.deepEqual((await read()).clues,[])
  await login(one)
  assert.equal((await read()).agents,undefined)
  assert.equal((await read()).clues[0].body,'Selada')
  await link('unlink')
  assert.deepEqual((await read()).clues,[])
  await link('link')
  assert.deepEqual((await read()).clues,[])
})

test('mural filtra senha, UV, anexos e censura e mantém agrupamentos e foco por audiência',async t=>{
  const {one,two,gm,login,campaign,rpc,query}=await muralDatabase(t)
  const {id}=(await rpc('mural_write',campaign,null,null,'create',{name:'Arquivo'})).mural_write
  const read=async(viewer=null)=>(await rpc('mural_read',campaign,id,viewer)).mural_read
  const write=async(action,data,version)=>(await rpc('mural_write',campaign,id,version??(await read()).version,action,data)).mural_write
  const png={kind:'photo',title:'Arquivo',body:'Nome: Carlos, Centro',x:10,y:10,mime:'image/png',visibility:'revealed',
    content:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}
  await write('clue',png)
  const a=(await read()).clues[0].id
  const file=()=>rpc('mural_file',campaign,id,a,null)
  await write('clue',{kind:'note',title:'Mapa',body:'Aqui',x:80,y:90,visibility:'individual',audience:[one]})
  const b=(await read()).clues.find(c=>c.title==='Mapa').id
  await write('connect',{a,b,color:'#992211',pattern:'dot',weight:9})
  const bundle=randomUUID()
  await write('layout',{items:[{id:a,bundle,tag:'Local',layer:18},{id:b,bundle}]})
  await assert.rejects(write('move',{id:a,x:20,y:0}),/position_locked/)
  await write('layout',{items:[{id:a,x:20,y:40},{id:b,x:90,y:120,fixed:true}]})
  await assert.rejects(write('layout',{items:[{id:a,x:25,y:45},{id:b,x:95,y:125}]}),/position_locked/)
  await write('seal',{id:a,answer:'azul',uv:'invisível',masks:[{start:6,text:'Carlos'}]})
  const line={id:randomUUID(),points:[[5,50],[85,100]],color:'#ff1200',weight:7}
  await write('ink',line)
  await assert.rejects(write('ink',{...line,id:randomUUID(),points:[[0,2],['script',5]]}),/mural_invalid/)
  const clone=await write('duplicate',{id:a})
  assert.equal((await read()).clues.find(c=>c.id===clone.copied).visibility,'secret')
  await write('present',{})
  await write('spotlight',{id:b})
  const peek=await read(one)
  assert.equal(peek.threads[0].weight,9)
  assert.equal(peek.threads[0].pattern,'dot')
  assert.equal(peek.clues.find(c=>c.id===a).x,20)
  assert.doesNotMatch(JSON.stringify(peek),/Carlos|invisível|azul/)
  await login(one)
  assert.equal((await read()).spotlight.id,b)
  await assert.rejects(file(),/mural_denied/)
  await assert.rejects(write('uv',{id:a}),/mural_denied/)
  await assert.rejects(write('seal',{id:a,answer:''}),/mural_denied/)
  assert.equal((await write('unlock',{id:a,answer:'erro'})).ok,false)
  assert.equal((await write('unlock',{id:a,answer:'azul'})).ok,true)
  assert.equal((await write('uv',{id:a})).uv,'invisível')
  assert.equal((await read()).clues.find(c=>c.id===a).body,'Nome: ████, Centro')
  assert.ok((await file()).mural_file.content)
  await login(two)
  assert.equal((await read()).spotlight,null)
  assert.deepEqual((await read()).drawings,[line])
  await assert.rejects(file(),/mural_denied/)
  for(let i=0;i<6;i++)await write('unlock',{id:a,answer:'erro'})
  await assert.rejects(write('unlock',{id:a,answer:'azul'}),/puzzle_wait/)
  await assert.rejects(query('select * from limiar_private.puzzle_keys'),{code:'42501'})
  await login(gm)
  await write('erase',{id:line.id})
  await write('seal',{id:a,answer:'outra',masks:[]})
  await login(one)
  await assert.rejects(file(),/mural_denied/)
  assert.deepEqual((await read()).drawings,[])
})
