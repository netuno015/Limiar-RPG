import {useEffect,useRef,useState} from 'react'
import {hm,stamp,type Model,type Note} from './api'
import {Attachment,encode,Media,Upload,useFile} from './media'
import {Evidence} from './Evidence'

import {Organizer,AudioLab,PhotoLab,filters,effects} from './apps/Lab'
import {Share} from './apps/shared'
import {Options} from './os/Fields'
import {toggle} from './os/model'

export function Vault({model:m,app,active=true}:{model:Model;app:string;active?:boolean}){
 const [lab,examine]=useState('')
 const [open,pick]=useState(m.context||''),[filter,search]=useState('')
 const [ids,select]=useState<string[]>([]),[folder,enter]=useState(''),[sort,order]=useState('date'),[favorites,only]=useState(false)
 const src=useFile(m.run,m.state.files.find(f=>f.id===open)?.id)
 const clear=()=>{select([]);pick('')}
 const files=m.state.files.filter(f=>(app==='files'||app==='gallery'&&/^(image|video)/.test(f.mime)||app==='recorder'&&f.mime.startsWith('audio/'))&&(!favorites||f.info?.favorite)&&(!folder&&!filter?(f.folder||'')==='':!folder||f.folder===folder)
    &&[f.name,f.info?.category,f.info?.origin,f.mime].join(' ').toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>sort==='size'?(b.size||0)-(a.size||0):sort==='category'?String(a.info?.category||a.mime).localeCompare(b.info?.category||b.mime):sort==='recent'?(b.opened||'').localeCompare(a.opened||''):b.created.localeCompare(a.created))
 return <>
   {app==='recorder'?<Recorder model={m} activeApp={active}/>:<Upload run={m.run} report={m.report} after={pick}/>}
   <input type="search" aria-label="Pesquisar arquivos" placeholder="Pesquisar arquivos" value={filter} onChange={e=>search(e.target.value)}/>
   <div className="ph-row"><select aria-label="Ordenar arquivos" value={sort} onChange={e=>order(e.target.value)}><Options dict={{date:'Data',category:'Categoria',size:'Tamanho',recent:'Recentes'}}/></select>
   <button aria-pressed={favorites} onClick={()=>only(!favorites)}>★ Favoritos</button></div>
   <Organizer m={m} folder={folder} enter={id=>{enter(id);clear()}} ids={ids} clear={clear}/>
   {!m.device.npc&&<div className="ph-row"><button onClick={()=>m.launch('os:bin')}>Lixeira</button><button onClick={()=>m.launch('os:recover')}>Recuperar arquivos</button><button onClick={()=>m.launch('os:file')}>Arquivos de NPCs</button></div>}
   {files.map(f=><article className="ph-box" key={f.id}>
     <div className="ph-row">{f.own&&<input type="checkbox" aria-label={'Selecionar '+f.name} checked={ids.includes(f.id)} onChange={()=>select(toggle(ids,f.id))}/>}
     <button onClick={()=>{pick(f.id===open?'':f.id);if(f.id!==open&&f.own)void m.run('app_files',{ids:[f.id],action:'recent'},true)}}>{f.name}</button>
     {f.own&&<button aria-label="Favoritar arquivo" onClick={()=>void m.run('app_files',{ids:[f.id],action:'metadata',info:{...f.info,favorite:!f.info?.favorite}})}>{f.info?.favorite?'★':'☆'}</button>}</div>
     <small>{f.mime} · {stamp(f.created)}</small>
     {f.id===open&&<>
       <Media run={m.run} file={f}/>
       <small>{Math.ceil((f.size||0)/1024)} KB · {f.info?.category} · {f.info?.origin}</small>
       {src&&f.mime.startsWith('image/')&&<details onToggle={e=>examine(e.currentTarget.open?f.id:'')}><summary>Examinar imagem</summary>{lab===f.id&&<PhotoLab m={m} src={src}/>}</details>}
       {src&&f.mime.startsWith('audio/')&&<details onToggle={e=>examine(e.currentTarget.open?f.id:'')}><summary>Laboratório de áudio</summary>{lab===f.id&&<AudioLab m={m} src={src} file={f}/>}</details>}
       <Share m={m} body={f.name} file={f.id}/>
       <button onClick={async()=>{if(await m.run('app_copy',{file:f.id}))m.report('Cópia salva.')}}>{f.own?'Duplicar':'Salvar cópia'}</button>
       {f.own&&<div className="ph-row"><button onClick={()=>{const title=prompt('Nome do arquivo',f.name);if(title)void m.run('app_files',{ids:[f.id],title,action:'rename'})}}>Renomear</button>
       <button onClick={()=>{const category=prompt('Categoria',f.info?.category);if(category===null)return;const origin=prompt('Local ou origem narrativa',f.info?.origin);if(origin!==null)void m.run('app_files',{ids:[f.id],action:'metadata',info:{...f.info,category,origin}})}}>Metadados</button></div>}
       <Evidence model={m} source={{file:f.id}}/>
       {f.own&&<button onClick={()=>{if(confirm(m.device.npc?'Excluir o arquivo do celular?':'Mover o arquivo para a lixeira?'))void (m.device.npc?m.run('remove',{file:f.id}):m.run('os_bin',{id:f.id}))}}>Excluir arquivo</button>}
     </>}
   </article>)}
   {app==='files'&&m.state.evidence.length>0&&<>
    <strong>Histórico de evidências</strong>
    {m.state.evidence.map(e=><div key={e.id} className="ph-box"><b>{e.description}</b>
      <small>{stamp(e.found)} · {e.shared?'Equipe':'Caderno privado'}</small><small>Origem · {e.source}</small></div>)}
   </>}
 </>
}

export function Recorder({model:m,after,activeApp=true}:{model:Model;after?:(id:string)=>void;activeApp?:boolean}){
 const ref=useRef<MediaRecorder|null>(null),active=useRef(true)
 const [status,set]=useState(''),[clip,save]=useState<Blob>()
 useEffect(()=>{active.current=true;return ()=>{active.current=false;m.recording?.(false);ref.current?.stream.getTracks().forEach(t=>t.stop())}},[])
 const visible=useRef(activeApp)
 useEffect(()=>{visible.current=activeApp;if(!activeApp&&ref.current&&ref.current.state!=='inactive')ref.current.stop()},[activeApp])
 async function record(){
   set('Solicitando microfone…')
   let stream:MediaStream|undefined
   try{
     stream=await navigator.mediaDevices.getUserMedia({audio:true})
     if(!active.current||!visible.current){stream.getTracks().forEach(t=>t.stop());set('');return}
     const rec=ref.current=new MediaRecorder(stream)
     const chunks:Blob[]=[]
     let size=0
     rec.ondataavailable=e=>{
       chunks.push(e.data);size+=e.data.size
       if(size>3700000&&rec.state==='recording')rec.stop()
     }
     rec.onstop=()=>{
       m.recording?.(false);rec.stream.getTracks().forEach(t=>t.stop())
       if(active.current){set('');save(new Blob(chunks,{type:rec.mimeType}))}
     }
     rec.onerror=()=>{m.report('Erro durante a gravação.');rec.stream.getTracks().forEach(t=>t.stop());set('')}
     rec.start(500);m.recording?.(true);set('Gravando áudio')
   }catch{stream?.getTracks().forEach(t=>t.stop());set('');m.report('Não foi possível usar o microfone.')}
 }
 async function store(){
   if(!clip)return
   set('Salvando…')
   try{const result=await m.run('upload',await encode(clip,'Gravação '+stamp(Date.now())));if(result){save(undefined);after?.(result.id)}}
   catch{m.report('Áudio inválido ou maior que 4 MB.')}
   finally{set('')}
 }
 return <div className="ph-box">
   {status&&<strong>{status}</strong>}
   {(status==='Gravando áudio'||status==='Em pausa')?<><button onClick={()=>{if(status==='Em pausa'){ref.current?.resume();m.recording?.(true);set('Gravando áudio')}else{ref.current?.pause();m.recording?.(false);set('Em pausa')}}}>{status==='Em pausa'?'Retomar gravação':'Pausar gravação'}</button><button onClick={()=>ref.current?.stop()}>Parar gravação</button></>:
    clip?<><button disabled={!!status} onClick={()=>void store()}>Salvar áudio</button><button onClick={()=>save(undefined)}>Descartar</button></>:
    <button disabled={!!status||!!m.state.live} onClick={()=>void record()}>Iniciar gravação</button>}
 </div>
}

export function Camera({model:m}:{model:Model}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null)
 const recorder=useRef<MediaRecorder|null>(null),timer=useRef(0),mounted=useRef(true)
 const [filter,mode]=useState('normal'),[zoom,magnify]=useState(1),[delay,seconds]=useState(0),[flash,pulse]=useState(false)
 const [recording,record]=useState(false),[pending,wait]=useState(false),[beam,glow]=useState(false)
 const [live,show]=useState(false),[photo,save]=useState('')
 function stop(){clearTimeout(timer.current);wait(false);if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;show(false)}
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop())}},[])
 async function start(){
   try{
     const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1600}}})
     if(!video.current||stream.current){feed.getTracks().forEach(t=>t.stop());return}
     stream.current=feed;video.current.srcObject=feed
     await video.current.play();show(true)
   }catch{stop();m.report('Câmera indisponível. Verifique a permissão do navegador.')}
 }
 function capture(){
   const el=video.current!
   if(!el.videoWidth)return
   const canvas=document.createElement('canvas')
   canvas.width=el.videoWidth;canvas.height=el.videoHeight
   const g=canvas.getContext('2d')!
   g.filter=effects[filter]||'none'
   g.drawImage(el,el.videoWidth*(1-1/zoom)/2,el.videoHeight*(1-1/zoom)/2,el.videoWidth/zoom,el.videoHeight/zoom,0,0,canvas.width,canvas.height)
   if(flash&&!m.state.settings.still&&!matchMedia('(prefers-reduced-motion: reduce)').matches){glow(true);setTimeout(()=>glow(false),250)}
   stop()
   canvas.toBlob(async blob=>{
     if(!blob)return
     try{const r=await m.run('upload',await encode(blob,'Evidência '+stamp(Date.now())+'.jpg'));if(r)save(r.id)}
     catch{m.report('Não foi possível salvar a foto.')}
   },'image/jpeg',.85)
 }
 return <>
   <div className="ap-lens" data-lit={beam}><video ref={video} hidden={!live} style={{filter:effects[filter],transform:'scale('+zoom+')'}} muted playsInline/></div>
   {live&&<>
    <select value={filter} aria-label="Modo visual" onChange={e=>mode(e.target.value)}><Options dict={filters}/></select>
    <label>Zoom · {zoom}×<input type="range" min="1" max="4" step=".1" value={zoom} onChange={e=>magnify(+e.target.value)}/></label>
    <label>Temporizador (s)<input type="number" min={0} max={30} value={delay} onChange={e=>seconds(Math.min(30,Math.max(0,+e.target.value)))}/></label>
    <label><input type="checkbox" checked={flash} onChange={e=>pulse(e.target.checked)}/> Flash virtual</label>
    <button disabled={pending} onClick={()=>{
      if(recording){recorder.current?.stop();return}
      try{
       const rec=recorder.current=new MediaRecorder(stream.current!)
       const chunks:Blob[]=[];let bytes=0
       rec.ondataavailable=e=>{chunks.push(e.data);bytes+=e.data.size;if(bytes>3100000&&rec.state==='recording')rec.stop()}
       rec.onstop=async()=>{if(!mounted.current)return;record(false)
        try{const r=await m.run('upload',await encode(new Blob(chunks,{type:rec.mimeType}),'Vídeo · '+stamp(Date.now())));if(r)save(r.id)}
        catch{m.report('Vídeo incompatível ou acima de 4 MB.')}
       }
       rec.start(250);record(true)
      }catch{m.report('Gravação de vídeo indisponível.')}
    }}>{recording?'Salvar vídeo':'Gravar vídeo sem áudio · original'}</button>
    <button onClick={async()=>{
     try{
      const Reader=(window as unknown as {BarcodeDetector:new(o:object)=>{detect:(el:HTMLVideoElement)=>Promise<{rawValue:string}[]>}}).BarcodeDetector
      const result=(await new Reader({formats:['qr_code']}).detect(video.current!))[0]?.rawValue
      if(result){stop();m.launch('browser',result.slice(0,100))}else m.report('Nenhum código detectado.')
     }catch{m.report('Leitura de QR indisponível. Digite o código no navegador fictício.')}
    }}>Ler QR narrativo</button>
   </>}
   {!m.device.npc&&<button onClick={()=>m.launch('os:scan')}>Examinar evidências do mestre</button>}
   {live?<div className="ph-row"><button disabled={pending||recording} onClick={()=>{wait(true);timer.current=window.setTimeout(capture,delay*1000)}}>{pending?'Aguardando…':'Fotografar'}</button><button onClick={stop}>Desligar</button></div>:<button onClick={()=>void start()}>Abrir câmera</button>}
   <Upload run={m.run} report={m.report} camera after={save}/>
   {photo&&<><Attachment files={m.state.files} run={m.run} id={photo}/><Evidence model={m} source={{file:photo}}/></>}
 </>
}

export function Library({model:m,app}:{model:Model;app:string}){
 const [q,search]=useState('')
 const catalog=m.state.apps.filter(a=>(app==='store'?a.kind==='app'&&!m.state.paid?.includes(a.id):app==='maps'?a.kind==='map':app==='browser'?a.kind==='page':a.id===app)
    &&(a.title+' '+a.body).toLowerCase().includes(q.trim().toLowerCase()))
 if(!m.state.signal)return <small>Sem sinal na campanha.</small>
 return <>
   {app==='browser'&&<><small>Rede fictícia desta campanha</small><input type="search" placeholder="Pesquisar na rede" aria-label="Pesquisar na rede" value={q} onChange={e=>search(e.target.value)}/></>}
   {!catalog.length&&app!=='store'&&<p>{q?'Nenhum resultado.':'Nenhum conteúdo publicado pelo mestre.'}</p>}
   {catalog.map(a=><article key={a.id} className="ph-box">
    <b>{a.title}</b>
    {app==='store'?<button onClick={()=>void m.run('install',{id:a.id,on:!m.state.installed.includes(a.id)})}>{m.state.installed.includes(a.id)?'Desinstalar':'Instalar'}</button>:
      <><p>{a.body}</p><Attachment run={m.run} files={m.state.files} id={a.file_id}/></>}
   </article>)}
 </>
}

export function Calculator(){
 const [display,set]=useState('0'),[value,hold]=useState(0),[op,sign]=useState(''),[fresh,reset]=useState(true)
 function key(k:string){
   if(k==='C'||display==='Erro'){set('0');hold(0);sign('');reset(true);return}
   if('+-÷×='.includes(k)){
     const x=Number(display)
     const r=fresh&&op?value:op==='+'?value+x:op==='-'?value-x:op==='×'?value*x:op==='÷'?value/x:x
     if(!Number.isFinite(r)){set('Erro');return}
     set(String(+r.toPrecision(12)));hold(r);sign(k==='='?'':k);reset(true)
   }else if(k==='±')set(String(-Number(display)))
   else if(k==='%')set(String(Number(display)/100))
   else{
     const old=fresh?'0':display
     if(old.length>14||k==='.'&&old.includes('.'))return
     set(old==='0'&&k!=='.'?k:old+k);reset(false)
   }
 }
 return <div className="ph-calc"><output aria-live="polite">{display.replace('.',',')} {op}</output>
 {Array.from('C±%÷789×456-123+0.=').map(k=><button key={k} onClick={()=>key(k)}>{k==='.'?',':k}</button>)}</div>
}

function elapsed(ms:number){
 const n=Math.max(0,Math.floor(ms/1000))
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':')
}
export function Clock({model:m}:{model:Model}){
 const settings=m.state.settings
 const save=(fields:object)=>void m.run('settings',{settings:fields})
 const [seconds,set]=useState(60)
 const watch=(settings.elapsed||0)+(settings.watch?m.now-settings.watch:0)
 return <>
  <h2>{hm(m.time)}</h2><small>{m.state.campaignClock?.enabled?
    'Relógio da campanha · '+(m.state.campaignClock.paused?'Pausado':'Em curso'):'Hora do aparelho · UTC com ajuste do mestre'}</small>
  <section className="ph-box">
    <label>Alarme diário<input type="time" value={settings.alarm||''} onChange={e=>save({alarm:e.target.value})}/></label>
    {settings.alarm&&<button onClick={()=>save({alarm:''})}>Desativar alarme</button>}
  </section>
  <section className="ph-box"><strong>Cronômetro · {elapsed(watch)}</strong>
   <button onClick={()=>save(settings.watch?{watch:0,elapsed:Math.max(0,watch)}:{watch:m.now})}>{settings.watch?'Pausar':'Iniciar'}</button>
   <button onClick={()=>save({watch:0,elapsed:0})}>Zerar</button>
  </section>
  <section className="ph-box">
   {settings.timer?<><strong>Temporizador · {elapsed(settings.timer-m.now)}</strong><button onClick={()=>save({timer:0})}>Cancelar temporizador</button></>:
     <><label>Temporizador em segundos<input type="number" min="1" max="86400" value={seconds} onChange={e=>set(+e.target.value)}/></label>
     <button disabled={seconds<1||seconds>86400} onClick={()=>save({timer:m.now+seconds*1000})}>Iniciar temporizador</button></>}
  </section>
 </>
}

export function Pattern({value,change}:{value:string;change:(s:string)=>void}){
 return <details><summary>Usar padrão de pontos</summary>
  <div className="os-pattern">{Array.from('123456789',n=><button type="button" key={n} disabled={value.length>=8||value.includes(n)} aria-label={'Ponto '+n}
    onClick={()=>change(value+n)}>{value.includes(n)?value.indexOf(n)+1:'•'}</button>)}</div>
  <button type="button" onClick={()=>change('')}>Limpar padrão</button>
 </details>
}
export function Settings({model:m}:{model:Model}){
 const cfg=m.state.settings
 const [pin,key]=useState('')
 const save=(fields:object)=>void m.run('settings',{settings:fields})
 return <>
  <section className="ph-box"><b>{m.device.label}</b><small>{m.device.number} · {m.device.campaignName}</small>
   {m.state.special&&<small>iPhone 18 Pro Max · Preto profundo · 2 TB virtuais</small>}</section>
  <label>Tema<select value={cfg.theme||'dark'} onChange={e=>save({theme:e.target.value})}>
   <option value="dark">Noturno</option><option value="light">Luar</option><option value="red">Carmesim</option></select></label>
  <label>Papel de parede<select value={cfg.wallFile||cfg.wall||'veil'} onChange={e=>save(e.target.value.length>10?{wallFile:e.target.value}:{wall:e.target.value,wallFile:''})}>
   <option value="veil">Véu</option><option value="ember">Brasa</option><option value="sea">Abismo</option>
   {m.state.files.filter(f=>f.own&&f.mime.startsWith('image/')).map(f=><option value={f.id} key={f.id}>{f.name}</option>)}
  </select></label>
  <label>Ícones<select value={cfg.icons||'soft'} onChange={e=>save({icons:e.target.value})}><option value="soft">Arredondados</option><option value="round">Circulares</option></select></label>
  <label>Toque<select value={cfg.tone||'pulse'} onChange={e=>save({tone:e.target.value})}>
   <option value="pulse">Pulso</option><option value="echo">Eco</option><option value="off">Silencioso</option></select></label>
  <label><input type="checkbox" checked={!!cfg.still} onChange={e=>save({still:e.target.checked})}/> Reduzir efeitos visuais</label>
  <label><input type="checkbox" checked={!!cfg.quiet} onChange={e=>save({quiet:e.target.checked})}/> Desativar efeitos sonoros</label>
  {!m.device.npc&&<form className="ph-box" onSubmit={e=>{e.preventDefault();if(/^\d{4,8}$/.test(pin))void m.run('pin',{pin})}}>
    <label>PIN virtual de 4 a 8 dígitos<input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={e=>key(e.target.value.replace(/\D/g,'').slice(0,8))}/></label>
    <small>Use um código fictício. Guarde-o para reabrir o aparelho.</small>
    <Pattern value={pin} change={key}/>
    <button disabled={pin.length<4}>Definir PIN e bloquear</button>
    {m.state.pinned&&<button type="button" onClick={()=>void m.run('pin',{pin:''})}>Remover PIN</button>}
  </form>}
 </>
}
