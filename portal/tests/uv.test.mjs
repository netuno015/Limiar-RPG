import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { muralDatabase } from './muralDb.mjs'

const photo={kind:'photo',title:'Mapa',x:100,y:120,image_style:'free',mime:'image/png',
  content:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}
const text={id:randomUUID(),kind:'text',text:'Leste secreto',angle:30,size:64,color:'#22ffcc',x:2200,y:4000}
const line={id:randomUUID(),kind:'stroke',points:[[-8,30],[8,-30]],angle:-45,size:120,width:6,color:'#ecff55',x:5000,y:6000}
const pin={shown:true,anchor:true,color:'#3987ee'}

test('UV vinculado ao anexo e alfinete respeitam a audiência, a senha, a versão e a troca de arquivo',async t=>{
  const {login,rpc,query,campaign,other,gm,one,two,out}=await muralDatabase(t)
  const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Pistas'})).mural_write.id
  const read=async(viewer=null)=>(await rpc('mural_read',campaign,board,viewer)).mural_read
  const light=async(viewer=null)=>(await rpc('mural_light',campaign,board,viewer)).mural_light
  const write=async(action,data,v)=>(await rpc('mural_write',campaign,board,v??(await read()).version,action,data)).mural_write
  const card=async()=> (await read()).clues.find(c=>c.title==='Mapa')
  await write('clue',{...photo,visibility:'individual',audience:[one]})
  const {id,file_id:file}=await card()
  const payload={id,file,marks:[text,line]}
  const stale=(await read()).version
  await write('light',payload)
  await assert.rejects(write('light',{...payload,marks:[]},stale),/mural_conflict/)
  const key=(await card()).image.uvKey
  assert.deepEqual((await light())[key],payload.marks)
  for(const bad of [{...text,x:-1},{...text,color:'url(x)'},{...text,text:''},{...line,points:[[4,2],['2',8]]},
    {...line,width:45},{...line,points:Array(513).fill([0,1])},{...text,kind:'html'}]){
    await assert.rejects(write('light',{id,file,marks:[bad]}),/mural_invalid/)
  }
  await assert.rejects(write('light',{id,file,marks:[text,text]}),/mural_invalid/)
  const adjust=async (free,p=pin)=>write('arrange',{id,revision:(await card()).image.revision,free,size:402,angle:35,layer:2,pin:p})
  await assert.rejects(adjust(true,{...pin,color:'red'}),/mural_invalid/)
  await adjust(false)
  assert.deepEqual((await card()).image.pin,pin)
  await adjust(true)
  await write('layout',{items:[{id,x:123,y:567}]})
  assert.deepEqual((await card()).image.marks,payload.marks)
  await write('present',{})
  assert.deepEqual(await light(two),{})
  assert.deepEqual((await light(one))[key],payload.marks)
  const copy=await write('duplicate',{id})
  const cloned=(await read()).clues.find(c=>c.id===copy.copied)
  assert.equal(cloned.visibility,'secret')
  assert.deepEqual(cloned.image.marks,payload.marks)
  assert.deepEqual(cloned.image.pin,pin)
  assert.notEqual(cloned.image.uvKey,key)
  await login(one)
  assert.ok(!JSON.stringify(await read()).includes(text.text))
  assert.deepEqual(await light(),{[key]:payload.marks})
  await assert.rejects(write('light',payload),/mural_denied/)
  await assert.rejects(adjust(true),/mural_denied/)
  await assert.rejects(light(two),/mural_denied/)
  await assert.rejects(query('select uv_marks from limiar_private.clue_files'),/permission denied/)
  await login(two)
  assert.deepEqual(await light(),{})
  await login(out)
  await assert.rejects(light(),/mural_denied/)
  await login(null)
  await assert.rejects(light(),/permission denied/)
  await login(gm)
  await assert.rejects(rpc('mural_light',other,board,null),/mural_denied/)
  await write('seal',{id,answer:'lua'})
  await login(one)
  assert.deepEqual(await light(),{})
  await write('unlock',{id,answer:'lua'})
  assert.deepEqual((await light())[key],payload.marks)
  await login(gm)
  await write('light',{id,file,marks:[]})
  assert.equal((await card()).image.uvKey,null)
  await write('light',payload)
  await write('clue',{...photo,id,visibility:'revealed'})
  assert.deepEqual((await card()).image.marks,[])
  await assert.rejects(write('light',payload),/mural_conflict/)
})
