import assert from 'node:assert/strict'
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const click=(page,name)=>button(page,name).click()
const phone=p=>p.locator('.ph-device')
const pick=(page,n)=>click(phone(page),n)
const home=page=>pick(page,'Início do celular')

export async function phoneSession({env,enter,notifyPlayer}){
 const {rpc,one,campaign,query,login}=env
 await login(one)
 const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Agente Lua'])
 await rpc('campaign_action',campaign,'link',id,'')
 const gm=await enter(true,one,true),player=await enter(false,one,true)
 await click(gm,'Gerenciamento de Dispositivos')
 assert.equal(await button(player,'Gerenciamento de Dispositivos').count(),0)
 await gm.getByLabel('Nome do NPC').fill('Vigia')
 await click(gm,'Criar linha')
 await phone(gm).locator('.ph-home').waitFor()
 await click(player,'Abrir smartphone')
 await phone(player).locator('.ph-home').waitFor()
 for(const p of [gm,player]){
   assert.equal(await phone(p).locator('.ph-grid button').count(),15)
   assert.ok(await phone(p).evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth))
 }
 await pick(player,'Calculadora')
 for(const k of ['6','×','7','='])await pick(player,k)
 assert.equal((await phone(player).locator('output').innerText()).trim(),'42')
 await home(player);await pick(player,'Notas')
 await phone(player).getByLabel('Texto da nota').fill('Investigar o armazém')
 await pick(player,'Salvar nota')
 await phone(player).locator('article').getByText('Investigar o armazém').waitFor()
 await home(player);await pick(player,'Ajustes')
 await phone(player).locator('input[type=password]').fill('0974')
 await pick(player,'Definir PIN e bloquear')
 await phone(player).locator('.ph-lock input').fill('0974')
 await pick(player,'Desbloquear')
 await phone(player).locator('.ph-home').waitFor()
 await pick(player,'Minimizar celular')
 await pick(gm,'Contatos')
 await pick(gm,'Conversar')
 await phone(gm).getByLabel('Mensagem de texto').fill('O selo foi rompido.')
 await pick(gm,'Enviar')
 await phone(gm).locator('.ph-bubble').waitFor()
 notifyPlayer('UPDATE')
 await player.locator('.ph-launch b').waitFor()
 await click(player,'Abrir smartphone')
 await phone(player).locator('.ph-dock button').nth(1).click()
 const conversation=phone(player).locator('button.ph-box').filter({hasText:'Vigia'})
 const unread=conversation.getByRole('img',{name:'1 mensagem não lida'})
 await unread.waitFor()
 assert.equal(await conversation.locator('b').innerText(),'Vigia')
 assert.equal(await unread.innerText(),'1')
 for(const width of [1280,320,390]){
   await player.setViewportSize({width,height:844})
   assert.ok(await unread.evaluate(el=>{
     const badge=el.getBoundingClientRect(),card=el.parentElement.getBoundingClientRect()
     return badge.top>=card.top&&badge.top-card.top<=12&&badge.right<=card.right&&card.right-badge.right<=12
       &&getComputedStyle(el).backgroundColor==='rgb(213, 29, 53)'
   }))
 }
 await conversation.click()
 await phone(player).locator('.ph-bubble').getByText('O selo foi rompido.').waitFor()
 await phone(player).getByLabel('Mensagem de texto').fill('A caminho')
 await pick(player,'Enviar')
 await phone(player).locator('.ph-bubble[data-mine=true]').waitFor()
 await pick(player,'Conversas')
 await conversation.waitFor()
 await conversation.locator('.ph-unread').waitFor({state:'detached'})
 await pick(gm,'Minimizar celular')
 await gm.locator('.ph-targets input').check()
 await gm.locator('.ph-admin input[name=value]').fill('42')
 await gm.getByRole('button',{name:'Aplicar a 1'}).click()
 await gm.locator('.ph-targets').getByText(/42%/).waitFor()
 notifyPlayer('UPDATE')
 await phone(player).locator('.ph-status').getByText(/42%/).waitFor()
 await home(player)
 await pick(player,'Fechar celular')
 await click(player,'Abrir smartphone')
 await phone(player).locator('.ph-lock').waitFor()
}

// Duas pilhas WebRTC do Chromium, com áudio local sintético em vez do microfone físico.
export async function phoneVoice({env,enter,notifyPlayer}){
 const {rpc,one,gm:master,campaign,query,login}=env
 await login(one)
 const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Aurora'])
 await rpc('campaign_action',campaign,'link',id,'')
 await login(master)
 await rpc('handset',campaign,null,'npc',{label:'Zelador'})
 const gm=await enter(true,one,true),player=await enter(false,one,true)
 for(const p of [gm,player]){
  await p.evaluate(()=>{
   const Peer=window.RTCPeerConnection
   window.RTCPeerConnection=class extends Peer{
    constructor(){super({iceServers:[]});window.lastPeer=this}
   }
   navigator.mediaDevices.getUserMedia=async()=>{
    const ctx=new AudioContext()
    const signal=ctx.createOscillator(),dest=ctx.createMediaStreamDestination()
    signal.connect(dest);signal.start();await ctx.resume()
    window.inputTrack=dest.stream.getAudioTracks()[0]
    return dest.stream
   }
  })
  await click(p,'Abrir smartphone')
 }
 await pick(gm,'Telefone')
 await phone(gm).getByLabel('Ocultar meu número').check()
 await pick(gm,'Ligar')
 await phone(gm).locator('.ph-ringing').getByText(/Chamando/).waitFor()
 notifyPlayer('UPDATE')
 await button(phone(player),'Atender').waitFor()
 assert.match(await phone(player).locator('.ph-ringing').innerText(),/Número desconhecido/)
 assert.equal(await player.evaluate(()=>!!window.inputTrack),false)
 await pick(player,'Atender')
 for(const p of [gm,player]){
  await p.waitForFunction(async()=>window.lastPeer?.connectionState==='connected'&&
   [...(await window.lastPeer.getStats()).values()].some(s=>s.type==='inbound-rtp'&&s.packetsReceived>0),null,{timeout:20000})
 }
 await pick(player,'Colocar em espera')
 assert.equal(await player.evaluate(()=>window.inputTrack.enabled),false)
 await pick(player,'Retomar ligação')
 assert.equal(await player.evaluate(()=>window.inputTrack.enabled),true)
 await pick(player,'Silenciar')
 assert.equal(await player.evaluate(()=>window.inputTrack.enabled),false)
 await pick(player,'Desligar')
 for(const p of [player,gm])await p.waitForFunction(()=>window.inputTrack.readyState==='ended'&&window.lastPeer.connectionState==='closed')
 await phone(gm).getByText('Chamada em grupo',{exact:true}).click()
 await phone(gm).getByRole('checkbox',{name:'Aurora'}).check()
 await pick(gm,'Chamar grupo · até 5 linhas')
 await button(phone(gm),'Sair da chamada').waitFor()
 notifyPlayer('UPDATE')
 await pick(player,'Participar')
 for(const p of [gm,player]){
   await p.waitForFunction(async()=>window.lastPeer?.connectionState==='connected'&&
    [...(await window.lastPeer.getStats()).values()].some(s=>s.type==='inbound-rtp'&&s.packetsReceived>0),null,{timeout:22000})
 }
 await pick(player,'Colocar grupo em espera')
 assert.equal(await player.evaluate(()=>window.inputTrack.enabled),false)
 await pick(player,'Retomar grupo')
 assert.equal(await player.evaluate(()=>window.inputTrack.enabled),true)
 await pick(gm,'Sair da chamada')
 for(const p of [gm,player])await p.waitForFunction(()=>window.inputTrack.readyState==='ended'&&window.lastPeer.connectionState==='closed')
}

export async function phoneMedia({env,enter,notifyPlayer}){
 const {rpc,one,gm,campaign,query,login}=env
 await login(one)
 const [{id}]=await query('insert into public.characters(owner_id,name) values($1,$2) returning id',[one,'Agente Sol'])
 await rpc('campaign_action',campaign,'link',id,'')
 const [agent]=(await rpc('handset',campaign,null,'list',{})).handset.devices
 await login(gm)
 const line=(await rpc('handset',campaign,null,'npc',{label:'Arquivo'})).handset.id
 const room=(await rpc('handset',campaign,line,'room',{peers:[agent.id]})).handset.id
 await rpc('handset',campaign,line,'send',{room,body:'Escuta?',nonce:crypto.randomUUID()})
 await rpc('handset',campaign,null,'catalog',{kind:'page',title:'Jornal',body:'Relato do desaparecimento'})
 await rpc('handset',campaign,null,'catalog',{kind:'app',title:'Radar',body:'Sensor calibrado'})
 await rpc('handset',campaign,null,'effect',{kind:'notice',targets:[agent.id],intensity:40,duration:60,frequency:5,body:'No porão'})
 const p=await enter(false,one,true)
 await p.evaluate(()=>{
   navigator.mediaDevices.getUserMedia=async options=>{
     if(options.audio){
       const ctx=new AudioContext(),osc=ctx.createOscillator(),dest=ctx.createMediaStreamDestination()
       osc.connect(dest);osc.start();await ctx.resume();return dest.stream
     }
     const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
     ctx.fillStyle='red';ctx.fillRect(0,0,100,100)
     return canvas.captureStream(15)
   }
 })
 await click(p,'Abrir smartphone')
 await phone(p).getByText('Nova notificação · abrir').click()
 await phone(p).getByText('No porão').waitFor()
 await pick(p,'Marcar como lida')
 await home(p);await pick(p,'Loja');await pick(p,'Instalar')
 await button(phone(p),'Desinstalar').waitFor()
 await home(p);await pick(p,'Radar')
 await phone(p).getByText('Sensor calibrado').waitFor()
 await home(p);await pick(p,'Navegador')
 await phone(p).getByLabel('Pesquisar na rede').fill('desaparecimento')
 await phone(p).getByText('Jornal').waitFor()
 await home(p);await pick(p,'Câmera');await pick(p,'Abrir câmera');await pick(p,'Fotografar')
 await phone(p).getByRole('button',{name:/Abrir · Evidência/}).click()
 await phone(p).locator('img').waitFor()
 await home(p);await pick(p,'Gravador');await pick(p,'Iniciar gravação')
 await button(phone(p),'Parar gravação').waitFor()
 await p.waitForTimeout(800)
 await pick(p,'Parar gravação');await pick(p,'Salvar áudio')
 await phone(p).getByRole('button',{name:/Gravação/}).click()
 await phone(p).locator('audio:visible').waitFor()
 await home(p);await phone(p).locator('.ph-dock button').nth(1).click()
 await phone(p).locator('button.ph-box').filter({hasText:'Arquivo'}).click()
 await phone(p).getByText('Escuta?').waitFor()
 await p.context().setOffline(true)
 await phone(p).locator('textarea').fill('Resposta ao reconectar')
 await pick(p,'Enviar')
 await phone(p).getByText(/em fila · descartar/).waitFor()
 await p.context().setOffline(false)
 await phone(p).locator('p').filter({hasText:'Resposta ao reconectar'}).waitFor()
 notifyPlayer('UPDATE')
 assert.equal(await phone(p).locator('p').filter({hasText:'Resposta ao reconectar'}).count(),1)
}
