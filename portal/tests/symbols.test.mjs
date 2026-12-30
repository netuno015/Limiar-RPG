import assert from 'node:assert/strict'
import test from 'node:test'
import {muralDatabase} from './muralDb.mjs'

const config={x:130,y:-20,size:275,angle:-13,opacity:92,glow:75,color:'#ff0033',speed:120,
  duration:120,step:15,trigger:'cue',mode:'manual',element:'blood',pieces:[0,1,2,3,4,5,6,7,8,9],
  secret:true,effects:true,locked:false,links:[],recipients:[]}

async function setup(t){
  const env=await muralDatabase(t)
  const {rpc,campaign}=env
  const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Galeria'})).mural_write.id
  const read=async(viewer=null)=>(await rpc('mural_read',campaign,board,viewer)).mural_read
  const write=async(action,data={})=>rpc('mural_write',campaign,board,(await read()).version,action,data)
  const create=(changes={},percent=0,extra={})=>write('sigil',{op:'create',config:{...config,...changes},percent,...extra})
  const act=async(op,i=0,extra={})=>{
    const {id,revision}=(await read()).sigils[i]
    return write('sigil',{op,id,revision,...extra})
  }
  await write('present')
  return {...env,board,read,write,create,act}
}

test('símbolos privados, biblioteca, isolamento, destinatários, versões e máscaras',async t=>{
  const {read,write,create,act,login,rpc,query,gm,one,two,out,other,campaign,board}=await setup(t)
  const art=(await rpc('mural_glyphs',campaign)).mural_glyphs
  assert.deepEqual(Object.keys(art).sort(),['blood','death','energy','fear','knowledge'])
  for(const lines of Object.values(art)){assert.equal(lines.length,100);assert.ok(lines.every(p=>/^M[0-9 .]+C[0-9 .]+$/.test(p)))}
  await create({recipients:[one]})
  const s=(await read()).sigils[0]
  assert.equal((await read(one)).sigils.length,0)
  await act('edit',0,{config:s.config,percent:25})
  await assert.rejects(write('sigil',{op:'remove',id:s.id,revision:s.revision}),/mural_conflict/)
  assert.equal((await read(two)).sigils.length,0)
  const partial=(await read(one)).sigils[0]
  assert.deepEqual(partial.art,art.blood.slice(0,25))
  assert.equal(partial.effects,false)
  for(const key of ['config','element','recipients','links','custom','trigger','revision','secret'])assert.ok(!(key in partial))
  assert.ok(!JSON.stringify(partial).includes('#ff0033'))
  await login(one)
  assert.deepEqual((await read()).sigils,[partial])
  for(const table of ['sigils','sigil_art'])await assert.rejects(query('select * from limiar_private.'+table),/permission denied/)
  await assert.rejects(rpc('mural_glyphs',campaign),/mural_denied/)
  await assert.rejects(create(),/mural_denied/)
  await assert.rejects(read(two),/mural_denied/)
  await assert.rejects(rpc('mural_symbols',campaign,board,gm),/mural_denied/)
  await login(out)
  await assert.rejects(read(),/mural_denied/)
  await login(null)
  await assert.rejects(rpc('mural_glyphs',campaign),/permission denied/)
  await login(gm)
  await assert.rejects(rpc('mural_read',other,board,null),/mural_denied/)
  await assert.rejects(rpc('mural_write',other,board,1,'sigil',{op:'create'}),/mural_denied/)
  await assert.rejects(create({recipients:[out]}),/mural_audience/)
  await assert.rejects(create({links:[other]}),/mural_invalid/)
  await assert.rejects(create({},101),/mural_invalid/)
  await assert.rejects(create({pieces:Array(10).fill(1)}),/mural_invalid/)
  await assert.rejects(create({element:'custom'},50,{art:Array(100).fill('<script/>')}),/mural_invalid/)
  await act('move',0,{x:-504,y:256})
  assert.equal((await read(one)).sigils[0].x,-504)
  await act('edit',0,{config:{...config,locked:true},percent:100})
  const complete=(await read(two)).sigils[0]
  assert.equal(complete.element,'blood')
  assert.deepEqual(complete.art,art.blood)
  await assert.rejects(act('move',0,{x:100,y:90}),/position_locked/)
  const pieces=[8,3,0,1,2,4,5,6,7,9]
  const strokes=Array.from({length:100},(_,i)=>'M1 '+i+'h25')
  await create({mode:'fragments',element:'custom',pieces},20,{art:strokes})
  assert.deepEqual((await read(one)).sigils[1].art,[...strokes.slice(80,90),...strokes.slice(30,40)])
  await act('remove',1)
  assert.equal((await read()).sigils.length,1)
})

test('evidências por observador, pausa, eventos e retomada pelo relógio do servidor',async t=>{
  const {read,write,create,act,rpc,gm,one,two,campaign,board,db,login}=await setup(t)
  for(const title of ['A','B'])await write('clue',{kind:'note',title,body:'Teste',x:50,y:10,visibility:'secret'})
  const links=(await read()).clues.map(c=>c.id)
  await create({mode:'evidence',links})
  await write('visibility',{id:links[0],visibility:'individual',audience:[one]})
  const pct=async(viewer,i=0)=>(await read(viewer)).sigils[i]?.percent||0
  assert.equal(await pct(one),50)
  assert.equal(await pct(two),0)
  await act('pause')
  await write('visibility',{id:links[1],visibility:'revealed'})
  assert.equal(await pct(one),50)
  assert.equal(await pct(two),0)
  await act('resume')
  assert.equal(await pct(one),100)
  assert.equal(await pct(two),50)
  await create({mode:'event',trigger:'spotlight',links})
  await write('spotlight',{id:links[1]})
  assert.equal(await pct(two,1),15)
  await create({mode:'event',trigger:'present'})
  await write('present')
  assert.equal(await pct(one,2),15)
  await create({mode:'event'})
  await act('cue',3)
  assert.equal(await pct(one,3),15)
  await act('pause',3)
  await assert.rejects(act('cue',3),/mural_invalid/)
  await create({mode:'time',recipients:[one]},5)
  const ticks=async who=>(await rpc('mural_symbols',campaign,board,who)).mural_symbols
  assert.ok((await ticks(one)).tickAfter)
  assert.deepEqual((await ticks(two)),{sigils:[],tickAfter:null})
  async function advance(){
    await db.exec("reset role;update limiar_private.sigils set started=started-interval '60 seconds'")
    await login(gm)
  }
  await advance()
  const partial=(await ticks(one)).sigils[0]
  assert.equal(partial.art.length,55)
  const delta=async percent=>(await rpc('mural_symbols',campaign,board,one,{[partial.clock]:percent})).mural_symbols
  assert.deepEqual((await delta(5)).sigils[0].art,partial.art.slice(5))
  assert.equal((await delta(100)).sigils.length,0)
  assert.equal((await delta(-1)).sigils[0].art.length,55)
  await act('pause',4)
  assert.equal((await delta(55)).refresh,true)
  await advance()
  assert.equal(await pct(one,4),55)
  await act('rewind',4)
  assert.equal(await pct(one,4),30)
  await act('reset',4)
  assert.equal(await pct(one,4),0)
  await act('resume',4)
  await advance();await advance()
  assert.equal((await ticks(one)).tickAfter,null)
  assert.equal(await pct(one,4),100)
})
