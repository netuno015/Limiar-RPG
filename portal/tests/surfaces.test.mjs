import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { muralDatabase } from './muralDb.mjs'

test('aparência da campanha respeita a migração, o mestre, o isolamento e os sinais de cada jogador',async t=>{
  const file='20261229134439_mural_aparencia_campanha.sql'
  const {db,query,rpc,login,campaign,gm,one,two,out}=await muralDatabase(t,{deferMigration:file})
  const create=async name=>(await rpc('mural_write',campaign,null,null,'create',{name,allow_notes:true})).mural_write.id
  const board=await create('Arquivo'),second=await create('Diário')
  const read=async(id=board,group=campaign,viewer=null)=>(await rpc('mural_read',group,id,viewer)).mural_read
  const write=async(action,data)=>rpc('mural_write',campaign,board,(await read()).version,action,data)
  const change=async(model,revision,group=campaign)=>(await rpc('mural_surface',group,model,revision)).mural_surface
  const signal=async()=> (await query('select revision,presentation,board_id from public.mural_events where campaign_id=$1',[campaign]))[0]
  await write('clue',{kind:'note',title:'Bilhete',body:'Sair pela janela',visibility:'revealed',x:10,y:80})
  await write('clue',{kind:'photo',title:'Foto',x:420,y:370,image_style:'free',mime:'image/png',visibility:'individual',audience:[one],
    content:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='})
  const {clues}=await read()
  const photo=clues.find(c=>c.image)
  await write('arrange',{id:photo.id,revision:photo.image.revision,free:true,angle:71,size:328,layer:4})
  await write('connect',{a:clues[0].id,b:clues[1].id,color:'#115599',weight:7,pattern:'dash'})
  await write('present',{})
  const original=await read()
  await db.exec('reset role')
  await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'))
  await login(gm)
  assert.deepEqual(await read(),{...original,surface:{model:'normal',revision:0}})
  const {create_campaign:fresh}=await rpc('create_campaign','Nova','')
  assert.deepEqual((await read(null,fresh)).surface,{model:'cork',revision:0})
  assert.deepEqual(await change('cork',0,fresh),{model:'cork',revision:0})
  await assert.rejects(change('red',0),/mural_invalid/)
  await assert.rejects(change(null,0),/mural_invalid/)
  await assert.rejects(change('chalk',null),/mural_surface_conflict/)
  await login(one)
  const before=await signal()
  await assert.rejects(change('chalk',0),/mural_denied/)
  await assert.rejects(query('update limiar_private.mural_surfaces set model=$1',['cork']),/permission denied/)
  await login(out)
  await assert.rejects(change('cork',0),/mural_denied/)
  await login(null)
  await assert.rejects(change('cork',0),/permission denied/)
  await login(gm)
  const surface=await change('chalk',0)
  assert.deepEqual(surface,{model:'chalk',revision:1})
  await assert.rejects(change('cork',0),/mural_surface_conflict/)
  for(const id of [board,second,null])assert.deepEqual((await read(id)).surface,surface)
  assert.deepEqual((await read(board,campaign,two)).surface,surface)
  await login(one)
  const after=await signal()
  assert.notEqual(before.revision,after.revision)
  assert.equal(before.presentation,after.presentation)
  assert.equal(before.board_id,after.board_id)
  assert.deepEqual((await read()).surface,surface)
  await login(two)
  assert.equal((await read()).clues.length,1)
  await login(gm)
  assert.deepEqual(await change('chalk',1),surface)
  await change('cork',1)
  await change('normal',2)
  assert.deepEqual(await read(),{...original,surface:{model:'normal',revision:3}})
  assert.equal((await read(null,fresh)).surface.model,'cork')
  assert.equal((await change('chalk',0,fresh)).model,'chalk')
  assert.equal((await read()).surface.model,'normal')
})
