import assert from 'node:assert/strict'
import visualPath from '../../tests/visual-temp.cjs'

const button=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>button(p,name).click()
const field=(p,name)=>['Carimbo','Conectar a','Direção da seta','Estilo do fio','Manifestação','Evidência'].includes(name)?
  p.getByRole('combobox',{name,exact:true}):p.getByLabel(name,{exact:true})
async function open(p){
  await click(p,'Murais')
  await p.locator('.mural-cover').click()
  await p.locator('.mural-stage').waitFor()
}

export async function liveInvestigation({env,enter,notifyPlayer,failNext}){
  const {rpc,campaign,one}=env
  const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Estação Norte'})).mural_write.id
  const save=async(action,body)=>{
    const view=(await rpc('mural_read',campaign,board,null)).mural_read
    await rpc('mural_write',campaign,board,view.version,action,body)
  }
  await save('clue',{title:'Registro',kind:'document',body:'A passagem da noite',x:40,y:180,visibility:'revealed'})
  await save('clue',{title:'Portão',kind:'note',body:'Riscos',x:590,y:120,visibility:'revealed'})
  await save('clue',{title:'Chave reservada',kind:'note',body:'Esconder',x:400,y:460,visibility:'secret'})
  await save('present',{})
  const roster=(await rpc('mural_read',campaign,board,null)).mural_read.players
  const gm=await enter(true),player=await enter(false)
  const act=name=>click(gm,name)
  await open(gm);await open(player)
  const document=gm.locator('.mural-pin.document')
  assert.equal(await player.locator('.mural-pin').count(),2)
  assert.equal(await button(player,'Manifestações').count(),0)
  await document.click()
  await gm.getByText('Dossiê, data e cartão',{exact:true}).click()
  await field(gm,'Dossiê').fill('Arquivo da estação')
  await field(gm,'Data do acontecimento').fill('1999-10-20')
  await field(gm,'Carimbo').selectOption('verified')
  await field(gm,'Envelhecer documento').check()
  await field(gm,'Ângulo (°)').fill('27')
  await field(gm,'Escala (%)').fill('124')
  await act('Salvar cartão')
  await document.locator('.case-stamp').waitFor()
  assert.equal(await document.getAttribute('data-aged'),'true')
  assert.equal(await document.evaluate(el=>el.style.scale),'1.24')
  assert.equal(await document.evaluate(el=>el.style.getPropertyValue('--tilt')),'27deg')
  await field(gm,'Conectar a').selectOption({label:'Portão'})
  await field(gm,'Legenda do fio').fill('Chave do túnel')
  await field(gm,'Direção da seta').selectOption({index:1})
  await field(gm,'Estilo do fio').selectOption('dot')
  await field(gm,'Espessura').fill('8')
  await act('Conectar')
  await gm.locator('.mural-wires polygon').waitFor({state:'attached'})
  notifyPlayer('UPDATE')
  await player.locator('.mural-wires text').waitFor({state:'attached'})
  assert.equal(await player.locator('.mural-wires text').textContent(),'Chave do túnel')
  await click(player,'Pistas · 2')
  await field(player,'Pesquisar pistas').fill('estacao')
  await field(player,'Filtrar por categoria').selectOption('document')
  await field(player,'Filtrar por dossiê').selectOption({label:'Arquivo da estação'})
  await click(player,'Linha do tempo')
  await player.getByText('20/10/1999',{exact:true}).click()
  await player.getByText('A passagem da noite',{exact:true}).last().waitFor()
  await click(player,'Fechar painel')
  await act('Fechar painel')
  await act('Câmera e ferramentas')
  await act('Desenhar')
  await field(gm,'Ferramenta de desenho').selectOption('box')
  const box=await gm.locator('.mural-viewport').boundingBox()
  const x=box.x+130,y=box.y+260
  await gm.mouse.move(x,y);await gm.mouse.down()
  await gm.mouse.move(x+180,y+94,{steps:6});await gm.mouse.up()
  const drawing=gm.locator('.studio-ink polyline')
  await drawing.waitFor({state:'attached'})
  assert.equal((await drawing.getAttribute('points')).split(' ').length,5)
  await field(gm,'Ferramenta de desenho').selectOption('eraser')
  await gm.mouse.click(x+60,y)
  await drawing.waitFor({state:'detached'})
  await act('Desenhar')
  await gm.keyboard.press('Control+z')
  await drawing.waitFor({state:'attached'})
  await gm.keyboard.press('Control+y')
  await drawing.waitFor({state:'detached'})
  for(const p of [gm,player]){
    await click(p,'Câmera e ferramentas')
    if(p===player){
      await field(p,'Reduzir movimentos').check()
      await field(p,'Reduzir efeitos luminosos').check()
    }
    await field(p,'Compartilhar cursor').check()
    await click(p,'Câmera e ferramentas')
  }
  await gm.mouse.move(x,y)
  const pointer=player.locator('.case-pointers b')
  await pointer.waitFor()
  assert.ok((await pointer.textContent()).trim().length)
  await gm.locator('.mural-pin').filter({hasText:'Chave reservada'}).hover()
  await pointer.waitFor({state:'hidden'})
  await act('Manifestações')
  await gm.getByText('Iluminação ambiente',{exact:true}).click()
  await gm.locator('.case-console details input').press('End')
  await act('Aplicar iluminação')
  await gm.locator('.case-night').waitFor()
  await field(gm,'Mensagem').fill('Só você enxerga a chave.')
  await field(gm,'Duração em segundos').fill('120')
  await field(gm,'Somente jogadores selecionados').check()
  await gm.locator('.case-audience input').nth(roster.findIndex(person=>person.id===one)).check()
  if(process.env.MURAL_SNAPSHOTS)await gm.locator('.case-console').screenshot({path:visualPath('manifestacoes.png'),animations:'disabled'})
  await act('Prévia privada')
  await gm.locator('.haunt-preview strong').waitFor()
  assert.equal(await player.locator('.case-haunt').count(),0)
  await gm.keyboard.press('Escape')
  await act('Enviar aos selecionados')
  await button(gm,'Encerrar').waitFor()
  failNext(one)
  notifyPlayer('UPDATE')
  await player.getByText(/Conexão interrompida/).waitFor()
  await player.locator('.haunt-text strong').waitFor()
  assert.equal(await player.locator('.haunt-text strong').textContent(),'Só você enxerga a chave.')
  assert.equal(await player.locator('.case-night').evaluate(el=>el.style.opacity),'0.2')
  await act('Encerrar')
  await button(gm,'Encerrar').waitFor({state:'detached'})
  notifyPlayer('UPDATE')
  await player.locator('.case-haunt').waitFor({state:'detached'})
  await field(gm,'Manifestação').selectOption('document')
  await field(gm,'Evidência').selectOption({label:'Registro'})
  await field(gm,'Duração em segundos').fill('4')
  await act('Enviar aos selecionados')
  await button(gm,'Encerrar').waitFor()
  notifyPlayer('UPDATE')
  await player.locator('.mural-pin[data-haunted=document]').waitFor()
  await click(player,'Ver Registro')
  await player.locator('.mural-pin[data-haunted]').waitFor({state:'detached'})
  await button(gm,'Encerrar').waitFor({state:'detached'})
  await gm.setViewportSize({width:390,height:844})
  const overflow=await gm.locator('.case-console').evaluate(e=>{
    const edge=e.getBoundingClientRect().right
    return [...e.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().right>edge+1)
      .map(el=>[el.tagName,el.className,Math.round(el.getBoundingClientRect().right-edge)])
  })
  assert.deepEqual(overflow,[])
}

export async function largeInvestigation({env,enter}){
  const {rpc,campaign,db,query,gm}=env
  const board=(await rpc('mural_write',campaign,null,null,'create',{name:'Teste de carga'})).mural_write.id
  // Apenas no PostgreSQL efêmero do teste. A página lê pelos mesmos RPCs da aplicação.
  await db.exec('reset role')
  await query("insert into limiar_private.clues(mural_id,title,body,kind,visibility,x,y) select $1,'Pista '||i,repeat('texto ',40),case when i%5=0 then 'photo' else 'note' end,'revealed',(i%15)*310-9500,(i/15)*230+8100 from generate_series(0,149) i",[board])
  await query("insert into limiar_private.clue_files(clue_id,mime,bytes) select id,'image/png',decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64') from limiar_private.clues where mural_id=$1 and kind='photo'",[board])
  await query("insert into limiar_private.threads(mural_id,a,b,color) select $1,a,b,'#cc2544' from (select id a,lead(id) over(order by id) b from limiar_private.clues where mural_id=$1) v where b is not null",[board])
  await env.login(gm)
  const page=await enter(true)
  await page.setViewportSize({width:1024,height:768})
  const client=await page.context().newCDPSession(page)
  const heap=async()=>{
    await client.send('HeapProfiler.collectGarbage')
    return Math.round((await client.send('Runtime.getHeapUsage')).usedSize/1024/1024*10)/10
  }
  await click(page,'Murais')
  await page.evaluate(()=>{
    const create=URL.createObjectURL,revoke=URL.revokeObjectURL
    window.activeBlobs=new Set()
    URL.createObjectURL=obj=>{const url=create(obj);window.activeBlobs.add(url);return url}
    URL.revokeObjectURL=url=>{window.activeBlobs.delete(url);revoke(url)}
  })
  const initial=await heap()
  const start=Date.now()
  await page.locator('.mural-cover').click()
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.mural-pin.photo img')).filter(img=>img.naturalWidth).length===30)
  const loadMs=Date.now()-start
  assert.equal(await page.locator('.mural-pin').count(),150)
  assert.equal(await page.locator('.mural-wires path').count(),149)
  const filled=await heap()
  await click(page,'Minimapa')
  await page.locator('.studio-map').click()
  await click(page,'Enquadrar pistas')
  await page.locator('.mural-pin').first().waitFor()
  const metrics=await page.locator('.mural-viewport').evaluate(async el=>{
    const intervals=[]
    let last=performance.now()
    for(let i=0;i<45;i++){
      await new Promise(requestAnimationFrame)
      el.scrollBy(9,3)
      const now=performance.now()
      if(i>2)intervals.push(now-last)
      last=now
    }
    intervals.sort((a,b)=>a-b)
    return {medianMs:Math.round(intervals[21]),p95Ms:Math.round(intervals[39])}
  })
  await click(page,'Fechar mural')
  await page.waitForFunction(()=>window.activeBlobs.size===0)
  const final=await heap()
  await client.detach()
  console.log('Métricas do mural',JSON.stringify({loadMs,initial,filled,final,...metrics}))
  assert.ok(final-initial<16,'crescimento de heap depois de fechar o mural')
}
