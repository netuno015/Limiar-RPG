import { test } from 'node:test'
import assert from 'node:assert/strict'
import { muralDatabase } from './muralDb.mjs'

test('imagens livres mantêm arquivo, fios e sigilo e a exclusão só afeta o mural confirmado pelo mestre',async t=>{
  const {db,query,rpc,login,campaign,other,gm,one,two,out}=await muralDatabase(t)
  const indexes = await query("select indexdef from pg_indexes where schemaname='public' and tablename='mural_events'")
  assert.ok(indexes.some(i=>i.indexdef.includes('(campaign_id, user_id)')))
  const create=async name=>(await rpc('mural_write',campaign,null,null,'create',{name,allow_notes:true})).mural_write
  const {id}=await create('Quarto 15'),keep=await create('Outra cena')
  const read=async(viewer=null,b=id)=>(await rpc('mural_read',campaign,b,viewer)).mural_read
  const write=async(action,body,version)=>(await rpc('mural_write',campaign,id,version??(await read()).version,action,body)).mural_write
  const work=async(action,data)=>(await rpc('mural_workspace',campaign,id,action,data)).mural_workspace
  const png={kind:'photo',title:'Foto',x:100,y:120,image_style:'free',mime:'image/png',
    content:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}
  await write('clue',{...png,visibility:'individual',audience:[one]})
  const [photo]=(await read()).clues
  const file=async()=>(await rpc('mural_file',campaign,id,photo.id,null)).mural_file
  const original=await file()
  assert.ok(photo.image.free && photo.image.editable)
  assert.equal((await read(one)).clues[0].image.editable,false)
  assert.deepEqual((await read(two)).clues,[])
  await write('clue',{kind:'note',title:'Alvo',body:'Texto',x:300,y:80,visibility:'revealed'})
  const note=(await read()).clues.find(c=>c.kind==='note')
  await write('connect',{a:photo.id,b:note.id,color:'#aa5566'})
  const layout={id:photo.id,revision:photo.image.revision,free:true,size:406,angle:-33,layer:3}
  for(const invalid of [{size:1},{layer:51},{angle:181},{angle:'bad'},{free:1}]){
    await assert.rejects(write('arrange',{...layout,...invalid}),/mural_invalid/)
  }
  await write('arrange',layout)
  await assert.rejects(write('arrange',layout),/mural_conflict/)
  const current=async()=>(await read()).clues.find(c=>c.id===photo.id)
  const edit=async fields=>write('arrange',{...layout,...fields,revision:(await current()).image.revision})
  await edit({free:false})
  assert.equal((await current()).image.free,false)
  await edit({free:true})
  assert.equal((await current()).file_id,photo.file_id)
  assert.deepEqual(await file(),original)
  assert.equal((await read()).threads.length,1)
  await write('present',{})
  await work('permission',{value:true})
  const version=(await read()).version
  await login(one)
  assert.equal((await current()).image.angle,-33)
  assert.equal((await current()).image.editable,false)
  assert.ok((await read(null,null)).boards.every(b=>!('version' in b)))
  await assert.rejects(edit({free:false}),/mural_denied/)
  await assert.rejects(write('delete',{confirmed:true},version),/mural_denied/)
  await work('evidence',{...png,title:'Minha pista'})
  const mine=(await read()).clues.find(c=>c.title==='Minha pista')
  assert.ok(mine.image.editable && mine.image.free)
  await write('arrange',{id:mine.id,revision:mine.image.revision,x:200,y:350})
  const rev=(await read()).clues.find(c=>c.id===mine.id).image.revision
  await write('arrange',{...layout,id:mine.id,revision:rev})
  await work('goal',{body:'Ir ao local'})
  const theory=await work('publication',{kind:'theory',body:'Uma hipótese'})
  await work('present',{target:theory.id})
  await login(two)
  assert.ok(!(await read()).clues.some(c=>c.id===photo.id))
  await assert.rejects(write('arrange',{...layout,id:mine.id,revision:rev}),/mural_denied/)
  await login(out)
  await assert.rejects(write('delete',{confirmed:true},version),/mural_denied/)
  await login(gm)
  await assert.rejects(rpc('mural_write',other,id,version,'delete',{confirmed:true}),/mural_denied/)
  await assert.rejects(write('delete',{}),/mural_invalid/)
  await assert.rejects(write('delete',{confirmed:true},version),/mural_conflict/)
  const before=(await read(null,null)).boards.find(b=>b.id===id)
  await write('delete',{confirmed:true},before.version)
  await assert.rejects(read(),/mural_denied/)
  await assert.rejects(file(),/mural_denied/)
  assert.deepEqual((await read(null,null)).boards.map(b=>b.id),[keep.id])
  await db.exec('reset role')
  for(const table of ['clues','clue_files','clue_audience','threads','theories','mural_history','investigation','theory_show']){
    assert.equal((await query('select count(*)::int n from limiar_private.'+table+' t where '+
      (table==='clue_files'?'true':table==='theory_show'||table==='investigation'?'board=$1':'mural_id=$1'),
      table==='clue_files'?[]:[id]))[0].n,0,table)
  }
  assert.deepEqual(await query('select id from public.mural_events where board_id=$1',[id]),[])
})
