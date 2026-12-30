import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {muralDatabase} from './muralDb.mjs'

async function setup(t){
  const env=await muralDatabase(t)
  const {rpc,campaign,gm,login,one,two,query}=env
  const act=async(id,k,v={},c=campaign)=>(await rpc('handset',c,id,k,v)).handset
  const admin=(k='admin',v={})=>act(null,k,v)
  async function character(uid,name){
    await login(uid)
    const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[uid,name])
    await rpc('campaign_action',campaign,'link',id,'')
    const [phone]=(await admin('list')).devices
    assert.equal(phone.agent,id)
    return phone
  }
  const a=await character(one,'Luna'),b=await character(two,'Raul')
  await login(gm)
  const npc=(await admin('npc',{label:'Delegacia'})).id
  return {...env,act,admin,a,b,npc}
}
const pdf={mime:'application/pdf',name:'Ata.pdf',content:Buffer.from('%PDF-1.4\n0000\n%%EOF').toString('base64')}
test('dispositivos isolados, PIN, vínculo, permissões do mestre e eventos',async t=>{
 const {gm,one,two,other,campaign,out,query,rpc,login,a,b,npc,act,admin}=await setup(t)
 assert.equal((await admin()).phones.length,3)
 assert.notEqual(a.number,b.number)
 await assert.rejects(act(a.id,'read'),/phone_denied/)
 await assert.rejects(act(a.id,'read',{},other),/phone_denied/)
 const {id:app}=await admin('catalog',{kind:'app',title:'Ouvidoria',body:'Manuscrito'})
 await admin('control',{targets:[a.id],battery:37,offset:30,install:app})
 const event={kind:'glitch',targets:[a.id],duration:600,frequency:18,intensity:60,body:'Pulso'}
 await admin('effect',event)
 await admin('effect',{...event,body:'Somente depois',at:new Date(Date.now()+60000).toISOString()})
 await login(out)
 await assert.rejects(act(a.id,'read'),/phone_denied/)
 await login(two)
 await assert.rejects(act(a.id,'read'),/phone_denied/)
 assert.deepEqual((await act(b.id,'read')).events,[])
 await login(one)
 await assert.rejects(admin(),/phone_denied/)
 await assert.rejects(admin('control',{targets:[b.id],battery:0}),/phone_denied/)
 await assert.rejects(act(npc,'read'),/phone_denied/)
 await assert.rejects(query('select * from limiar_private.devices'),/permission denied/)
 const read=()=>act(a.id,'read')
 const state=await read()
 assert.equal(state.battery,37);assert.equal(state.offset,30)
 assert.deepEqual(state.installed,[app]);assert.equal(state.events.length,1)
 assert.ok(!JSON.stringify(state).includes('Somente depois'))
 await act(a.id,'note',{folder:'X',body:'Minha nota'})
 await act(a.id,'pin',{pin:'0671'})
 assert.equal((await read()).locked,true)
 assert.equal((await act(a.id,'unlock',{pin:'0000'})).error,'phone_pin')
 const {ticket}=await act(a.id,'unlock',{pin:'0671'})
 assert.ok(ticket)
 assert.equal((await act(a.id,'read',{ticket})).notes[0].body,'Minha nota')
 await act(a.id,'lock',{ticket})
 assert.equal((await act(a.id,'read',{ticket})).locked,true)
 for(let i=0;i<5;i++)await act(a.id,'unlock',{pin:'0000'})
 assert.equal((await act(a.id,'unlock',{pin:'0671'})).error,'phone_retry')
 await rpc('campaign_action',campaign,'unlink',a.agent,'')
 await assert.rejects(read(),/phone_denied/)
})
test('mensagens, recibos, agendamento, grupos, bloqueios, mídia e chamadas',async t=>{
 const {gm,one,two,npc,act,admin,a,b,login}=await setup(t)
 const room=(await act(npc,'room',{peers:[a.id]})).id
 const svc=(op,v={})=>act(npc,op,{room,...v})
 const nonce=randomUUID()
 const file=(await act(npc,'upload',pdf)).id
 await svc('send',{body:'Reservado',nonce:randomUUID(),at:new Date(Date.now()+90000).toISOString()})
 await svc('send',{body:'Hoje',file,nonce})
 await svc('send',{body:'Hoje',file,nonce})
 assert.equal((await admin()).scheduled.length,1)
 await login(two)
 await assert.rejects(act(b.id,'history',{room}),/phone_denied/)
 await assert.rejects(act(b.id,'download',{file}),/phone_denied/)
 await login(one)
 const phone=(op,v={})=>act(a.id,op,{room,...v})
 assert.equal((await phone('history')).messages.length,1)
 assert.equal((await phone('read')).rooms[0].unread,1)
 assert.equal((await phone('download',{file})).mime,pdf.mime)
 await phone('seen')
 await phone('typing')
 await login(gm)
 assert.equal((await svc('history')).messages[0].seen,1)
 assert.ok((await svc('read')).rooms[0].typing)
 const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\n'
 const {id}=await svc('dial',{peer:a.id,anonymous:true,sdp})
 await login(one)
 assert.equal((await phone('read')).live.peer,null)
 await phone('answer',{id,sdp})
 await login(gm)
 assert.ok((await svc('read')).live.answered)
 await svc('hangup',{id})
 await login(one)
 await assert.rejects(phone('dial',{peer:b.id,anonymous:true,sdp}),/phone_denied/)
 await assert.rejects(phone('upload',{...pdf,content:Buffer.from('<script>bad</script>').toString('base64')}),/phone_file/)
 const group=(await phone('room',{peers:[npc,b.id],title:'Equipe'})).id
 await phone('send',{room:group,nonce:randomUUID(),body:'Cheguei'})
 await phone('contact',{number:b.number,label:'Contato',blocked:true})
 await login(two)
 assert.equal((await act(b.id,'history',{room:group})).messages.length,1)
 await assert.rejects(act(b.id,'send',{room:group,body:'Bloqueio',nonce:randomUUID()}),/phone_denied/)
 await login(gm)
 await admin('control',{targets:[b.id],signal:false})
 await login(two)
 assert.equal((await act(b.id,'read')).signal,false)
 await assert.rejects(act(b.id,'history',{room:group}),/phone_offline/)
})
test('mural recebe uma cópia pública autorizada e conserva as notas privadas',async t=>{
 const {rpc,campaign,one,two,gm,act,a,b,login}=await setup(t)
 const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Ecos'})).mural_write.id
 const read=async()=>(await rpc('mural_read',campaign,board,null)).mural_read
 await rpc('mural_write',campaign,board,(await read()).version,'present',{})
 await login(one)
 const file=(await act(a.id,'upload',pdf)).id
 const share=(shared,extra={})=>act(a.id,'export',{board,shared,file,...extra})
 await share(false)
 await assert.rejects(share(true),/mural_denied/)
 await login(gm)
 await rpc('mural_workspace',campaign,board,'permission',{value:true})
 await login(one)
 await share(true)
 const clue=(await read()).clues[0]
 assert.equal(clue.mime,pdf.mime)
 await share(true,{linked:clue.id})
 assert.equal((await read()).threads.length,1)
 assert.equal((await act(a.id,'read')).evidence.length,3)
 await login(two)
 assert.equal((await act(b.id,'read')).evidence.length,0)
 await assert.rejects(act(b.id,'download',{file}),/phone_denied/)
 assert.equal((await rpc('mural_file',campaign,board,clue.id,null)).mural_file.mime,pdf.mime)
})

test('paginação, fila no servidor, anexos agendados e desvinculação em outra campanha',async t=>{
 const {gm,one,two,npc,act,admin,a,b,login,db,rpc,query,other,campaign}=await setup(t)
 const room=(await act(npc,'room',{peers:[a.id]})).id
 const file=(await act(npc,'upload',pdf)).id
 const scheduled={room,file,body:'Envelope selado',nonce:randomUUID(),at:new Date(Date.now()+120000).toISOString(),ttl:90}
 await act(npc,'send',scheduled)
 await login(one)
 const read=()=>act(a.id,'read')
 assert.equal((await read()).rooms.length,0)
 await assert.rejects(act(a.id,'download',{file}),/phone_denied/)
 await db.exec("reset role;update limiar_private.device_messages set sent=now()-interval '1 second',vanish=now()+interval '90 seconds'")
 await login(one)
 assert.equal((await read()).rooms[0].unread,1)
 assert.equal((await act(a.id,'download',{file})).mime,pdf.mime)
 await db.exec("reset role;update limiar_private.device_messages set vanish=now()-interval '1 second'")
 await login(one)
 await assert.rejects(act(a.id,'download',{file}),/phone_denied/)
 for(let i=0;i<44;i++)await act(a.id,'send',{room,nonce:randomUUID(),body:'Trecho '+i})
 const page=(await act(a.id,'history',{room})).messages
 const older=(await act(a.id,'history',{room,before:page[0].id})).messages
 assert.equal(page.length,40)
 assert.deepEqual(older.concat(page).map(x=>x.body),Array.from({length:44},(_,i)=>'Trecho '+i))
 await login(gm)
 const {invite_code}=await rpc('get_invite',other)
 await login(one)
 await rpc('accept_invite',invite_code)
 await rpc('campaign_action',other,'link',a.agent,'')
 const duplicate=(await act(null,'list',{},other)).devices[0]
 assert.notEqual(duplicate.number,a.number)
 await assert.rejects(act(duplicate.id,'history',{room},other),/phone_denied/)
 await assert.rejects(act(duplicate.id,'room',{peers:[b.id]},other),/phone_denied/)
 await rpc('campaign_action',other,'unlink',a.agent,'')
 assert.equal((await read()).rooms.length,1)
 await login(two)
 await assert.rejects(act(b.id,'send',{room,nonce:randomUUID(),body:'X'}),/phone_denied/)
 await login(null)
 await assert.rejects(act(null,'list'),/permission denied/)
 await login(gm)
 await rpc('campaign_action',campaign,'delete',null,'')
 await db.exec('reset role')
 assert.equal((await query('select count(*)::int n from limiar_private.devices where campaign=$1',[campaign]))[0].n,0)
})
