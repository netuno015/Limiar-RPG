import {Component,useCallback,useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {supabase} from '../supabase'
import {useUser} from '../auth'
import {call,effects,hm,peerName,reason,stamp,type Device,type Model,type State} from './api'
import {Home,names,PIcon} from './Home'
import {Calculator,Camera,Clock,Library,Notes,Pattern,Settings,Vault} from './Tools'
import {Attachment,useFile} from './media'
import {Chat,Contacts} from './Communicate'
import {useDevice} from './useDevice'
import {useVoice} from './Voice'
import {Scene} from './os/Scene'
import {Player} from './os/Player'

class PhoneBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<button className="ph-launch" onClick={()=>this.setState({failed:false})}>Reabrir celular</button>:this.props.children}
}

type Scope={campaign:string|null;agent:string|null;revision:number;mural:boolean}
export function PhoneHub(props:Scope){return <PhoneBoundary><Hub {...props}/></PhoneBoundary>}
function Hub({campaign,agent,revision,mural}:Scope){
 const [devices,list]=useState<Device[]>([]),[id,pick]=useState(''),[open,show]=useState(false)
 const [error,report]=useState(''),[change,sync]=useState(0),[attempt,retry]=useState(0)
 const [root,mount]=useState<Element>(document.body)
 const user=useUser()
 const selected=devices.find(d=>d.id===id)||devices[0]
 useEffect(()=>{
   const timer=requestAnimationFrame(()=>mount(mural?document.querySelector('dialog.mural-window[open]')||document.body:document.body))
   return ()=>cancelAnimationFrame(timer)
 },[mural])
 useEffect(()=>{
   const switchTo=(event:Event)=>{pick((event as CustomEvent<string>).detail);show(true);retry(n=>n+1)}
   const reload=()=>{retry(n=>n+1);sync(n=>n+1)}
   window.addEventListener('limiar-device',switchTo)
   window.addEventListener('limiar-phone-refresh',reload)
   window.addEventListener('online',reload)
   return ()=>{window.removeEventListener('limiar-device',switchTo);window.removeEventListener('limiar-phone-refresh',reload);window.removeEventListener('online',reload)}
 },[])
 useEffect(()=>{
   const controller=new AbortController()
   void call<{devices:Device[]}>(campaign,null,'list',agent?{agent}:{},controller.signal).then(r=>{
     if(!controller.signal.aborted){list(r.devices);report('')}
   }).catch(e=>{if(!controller.signal.aborted)report(reason(e))})
   return ()=>controller.abort()
 },[campaign,agent,attempt,revision])
 // Fichas abertas fora da campanha ainda recebem o sinal individual.
 useEffect(()=>{
   if(campaign||!selected)return
   const api=supabase(),filter='user_id=eq.'+user.id
   const receive=()=>sync(n=>n+1)
   const channel=api.channel('phone-'+selected.id)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'mural_events',filter},receive)
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'mural_events',filter},receive)
    .subscribe(s=>{if(s==='SUBSCRIBED')receive()})
   return ()=>{void api.removeChannel(channel)}
 },[campaign,selected?.id,user.id])
 const props={open,show,devices,pick,revision:revision+change}
 if(!selected&&agent&&!error)return null
 return selected?<Session key={selected.id} {...props} device={selected} root={root}/>:
  createPortal(<div className="ph-root">{open?<div className="ph-empty">
    <b>Smartphone</b><p>{error||'Vincule um agente aprovado ou crie uma linha de NPC em Gerenciamento de Dispositivos.'}</p>
    <button onClick={()=>retry(n=>n+1)}>Atualizar linhas</button> <button onClick={()=>show(false)}>Fechar</button>
  </div>:<Launcher badge={0} open={()=>{retry(n=>n+1);show(true)}}/>}</div>,root)
}

function Launcher({open,badge,ringer}:{open:()=>void;badge:number;ringer?:string}){
 return <button type="button" className="ph-launch" aria-label="Abrir smartphone" title="Smartphone" onClick={open}>
   <PIcon id="phone"/>{badge>0&&<b>{badge}</b>}{ringer&&<span>{ringer}</span>}
 </button>
}
function useSound(){
 const audio=useRef<AudioContext|null>(null)
 const enable=()=>{
   try{audio.current??=new AudioContext();void audio.current.resume().catch(()=>{})}catch{/* som indisponível */}
 }
 useEffect(()=>()=>{void audio.current?.close().catch(()=>{})},[])
 const sound=useCallback((tone:string,noise=0)=>{
   const ctx=audio.current
   if(!ctx||ctx.state!=='running'||tone==='off')return
   const gain=ctx.createGain(),t=ctx.currentTime
   gain.connect(ctx.destination)
   gain.gain.setValueAtTime(.0001,t)
   gain.gain.exponentialRampToValueAtTime(noise?noise*.0005:.045,t+.012)
   gain.gain.exponentialRampToValueAtTime(.0001,t+.42)
   if(noise){
     const src=ctx.createBufferSource(),buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.42),ctx.sampleRate)
     const samples=buffer.getChannelData(0)
     for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
     src.buffer=buffer;src.connect(gain);src.start()
   }else{
     const beep=ctx.createOscillator()
     beep.type=tone==='echo'?'triangle':'sine';beep.frequency.value=tone==='echo'?530:760
     beep.connect(gain);beep.start();beep.stop(t+.45)
   }
 },[])
 return {enable,sound}
}
type Props={device:Device;devices:Device[];root:Element;revision:number;open:boolean;show:(v:boolean)=>void;pick:(id:string)=>void}

function Session({device,devices,root,revision,open,show,pick}:Props){
 const {run,state,now,offline,refresh,error,report,send,count,discard}=useDevice(device,revision,open)
 const [selectedApp,go]=useState(''),[room,choose]=useState(''),[pin,key]=useState(''),[alarm,warn]=useState('')
 const [closing,fade]=useState(false),[switching,switcher]=useState(false)
 const {enable,sound}=useSound()
 const s=state&&!state.locked?state:undefined
 const current=s?.live,voice=useVoice(run,current,report,!s?.signal)
 const events=(s?.events||[]).filter(e=>Date.parse(e.ends)>now)
 const active=(kind:string)=>events.find(e=>e.kind===kind)
 const pulse=(kind:string)=>{
   const e=active(kind)
   return e&&(now-Date.parse(e.starts))%(e.frequency*1000)<Math.min(950,250+e.intensity*7)?e:undefined
 }
 const wall=active('wall'),clock=active('clock'),boot=pulse('boot'),fault=pulse('fault')
 const prefs=s?.preferences
 const settings={...s?.settings,quiet:s?.settings.quiet||prefs?.quiet,still:s?.settings.still||prefs?.economy}
 const layers=(s?.scene?.layers||[]).map(l=>({...l,elapsed:l.elapsed+(l.paused?0:Math.max(0,now-Date.parse(s!.scene!.server)))})).filter(l=>l.elapsed<l.duration*1000)
 const inverse=layers.find(l=>l.kind==='clock'||l.kind==='spiral')
 const invade=layers.filter(l=>l.kind==='invade').at(-1)
 const app=invade?(invade.app==='limiar'?'os:mission':invade.app):selectedApp
 const broken=(s?.config?.integrity??100)<50||layers.some(l=>l.kind==='shatter')
 const wallpaper=useFile(run,wall?.file_id||(!wall?settings.wallFile:undefined))
 const time=new Date(now-(inverse?inverse.elapsed*300:0)+((state?.offset||0)+(clock?Math.floor((now-Date.parse(clock.starts))/1000/clock.frequency)*clock.intensity:0))*60000)
 const unread=(s?.rooms||[]).reduce((n,r)=>n+r.unread,0)
 const phantom=events.find(e=>e.kind==='phantom'&&!e.seen)
 const incoming=current&&!current.outgoing&&!current.answered
 const badge=unread+events.filter(e=>!e.seen).length+(incoming?1:0)+(alarm?1:0)+(state?.notice?1:0)+layers.length
 const last=useRef(0),alarmKey=useRef(''),pulseKey=useRef(''),rang=useRef(0)
 useEffect(()=>{
   if(!s)return
   const key=time.toISOString().slice(0,16)
   if(settings.alarm===hm(time)&&alarmKey.current!==key){alarmKey.current=key;warn('Alarme · '+settings.alarm)}
   if(settings.timer&&settings.timer<=now&&settings.timer!==rang.current){rang.current=settings.timer;warn('Temporizador encerrado');void run('settings',{settings:{timer:0}})}
   if(!settings.quiet){
     if(badge>last.current||(incoming||alarm)&&Math.floor(now/1000)%4===0)sound(settings.tone||'pulse')
     const effect=active('noise')||phantom
     if(effect){
       const tick=effect.id+'-'+Math.floor((now-Date.parse(effect.starts))/(effect.frequency*1000))
       if(tick!==pulseKey.current){sound(settings.tone||'pulse',effect.kind==='noise'?effect.intensity:0);pulseKey.current=tick}
     }
   }
   last.current=badge
 },[now,badge,s,alarm,incoming,sound,run])
 useEffect(()=>{
   if(current&&Date.parse(current.deadline)<now&&!offline)refresh()
 },[current,now,refresh,offline])
 useEffect(()=>{
   if(!error)return
   const timer=setTimeout(()=>report(''),6500)
   return ()=>clearTimeout(timer)
 },[error,report])
 useEffect(()=>{if(state?.locked){go('');choose('');key('');switcher(false)}},[state?.locked])
 function close(full=false){
   if(full){
     if(voice.phase||current)voice.hangup()
     if(s?.pinned)void run('lock')
     key('');go('');choose('');switcher(false)
   }
   fade(true);setTimeout(()=>{show(false);fade(false)},145)
 }
 function enter(next:string){go(next);choose('');switcher(false)}
 function change(id:string){
   if(voice.phase||count){report('Finalize a ligação ou aguarde os envios antes de trocar.');return}
   pick(id)
 }
 const name=(peer?:string)=>s?peerName(s,peer):'Desconhecido'
 const m=s&&{device,state:s,run,now,time,name,report,refresh,dial:voice.start,back:()=>enter('')} satisfies Model|undefined
 async function chat(peers:string[],title?:string){
   const r=await run('room',{peers,title})
   if(r){go('messages');choose(r.id)}
 }
 const busy=!state||state.locked
 const minimizedLabel=incoming?'Recebendo chamada':voice.phase||alarm||(phantom?'Número inexistente':count?'Envios em fila':undefined)
 const glitch=pulse('glitch')
 const flare=events.find(e=>!e.seen&&['file','wall','app','notice','vanish','phantom'].includes(e.kind)&&pulse(e.kind))
 const special=events.find(e=>e.id===app)
 const liveApp=!!app&&app!=='alerts'
 const style={'--glitch':glitch?glitch.intensity/100:0,'--pulse':(flare?.intensity||0)/100,'--paper':wallpaper?'url("'+wallpaper+'")':'none'} as CSSProperties
 return <>
  <audio ref={voice.audio} autoPlay/>
  {createPortal(<div className="ph-root" data-theme={settings.theme} data-still={settings.still||false} data-wall={wall?'ember':settings.wall} data-icons={settings.icons} style={style}
    onPointerDown={enable} onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();e.preventDefault();close()}}}>
    {!open&&<Launcher open={()=>{show(true);refresh()}} badge={badge} ringer={minimizedLabel}/>}
    <section aria-label="Smartphone virtual" className="ph-device" hidden={!open} data-closing={closing} data-glitch={!!glitch} data-pulse={!!flare}
      data-model={prefs?.model} data-animated={prefs?.animated&&!settings.still&&open} style={{borderColor:prefs?.color}}>
     <header className="ph-status">
       <button onClick={()=>switcher(!switching)} title="Trocar linha" aria-label="Trocar linha">{hm(time)} ▾</button>
       <button onClick={()=>enter('alerts')} disabled={busy} aria-label="Avisos">{badge||''} <PIcon id="alerts"/></button>
       <span>{state?.signal?'▂▄▆'.slice(0,Math.ceil((s?.config?.strength??100)*.03)):prefs?.airplane?'Modo avião':'Sem sinal'} · {state?.battery??'–'}%</span>
       <button onClick={()=>close()} aria-label="Minimizar celular">−</button>
       <button onClick={()=>close(true)} aria-label="Fechar celular">×</button>
     </header>
     {switching&&<div className="ph-switch">{devices.map(x=><button key={x.id} aria-pressed={x.id===device.id} onClick={()=>{change(x.id);switcher(false)}}>{x.label} · {x.campaignName} · {x.number}</button>)}</div>}
     {offline&&<small className="ph-warning">Reconectando…</small>}
     {error&&<button role="status" className="ph-warning" onClick={()=>report('')}>{error}</button>}
     {count>0&&<button className="ph-warning" onClick={()=>{if(confirm('Descartar os envios pendentes deste aparelho?'))discard()}}>{count} em fila · descartar</button>}
     {!state?<button onClick={refresh}>Consultar aparelho</button>:!s||!m?
       <div className="ph-lock"><PIcon id="phone"/><h2>{device.label}</h2>
        {state.suspended||!state.battery?<p>{state.suspended?'Bloqueado pelo mestre':'Bateria esgotada'}</p>:
        <form onSubmit={async e=>{e.preventDefault();await run('unlock',{pin});key('')}}>
         {state.notice&&<small>Há novas notificações.</small>}
         <label>PIN do aparelho<input type="password" autoComplete="off" inputMode="numeric" value={pin} onChange={e=>key(e.target.value.replace(/\D/g,'').slice(0,8))}/></label>
         <Pattern value={pin} change={key}/>
         <button disabled={pin.length<4}>Desbloquear</button>
        </form>}</div>:
       <>
         <div className="ph-top"><button aria-label="Início do celular" onClick={()=>enter('')}>{app?'‹ Início':device.number}</button>
           <b>{app.startsWith('os')?'Limiar OS':names[app]||s.apps.find(x=>x.id===app)?.title||device.label}</b>
         </div>
         {(alarm||incoming||voice.phase||current||phantom)&&<div className="ph-ringing">
          {alarm&&<button onClick={()=>warn('')}>{alarm} · dispensar</button>}
          {phantom&&<button onClick={()=>void run('ack',{id:phantom.id})}>Número inexistente · recusar</button>}
          {(voice.phase||current)&&<><b>{voice.phase||'Chamada'} · {name(current?.peer)}</b>
           <div className="ph-row">
             {incoming&&!voice.phase&&<button onClick={()=>void voice.start()}>Atender</button>}
             {current?.answered&&voice.phase&&<button onClick={voice.toggle}>{voice.muted?'Ativar microfone':'Silenciar'}</button>}
             <button onClick={voice.hangup}>Desligar</button>{voice.blocked&&<button onClick={voice.play}>Ouvir</button>}
           </div></>}
         </div>}
         {events.some(e=>!e.seen&&e.kind!=='phantom')&&app!=='alerts'&&<button className="ph-warning" onClick={()=>enter('alerts')}>Nova notificação · abrir</button>}
         {[...new Set([selectedApp,app])].map((view,i,stack)=>{
          const app=view
          return <div key={app} hidden={i<stack.length-1} className={'ph-body'+(app?' ph-inside':'')}>
          {s.config?.blocked?.includes(app)?<small>Aplicativo bloqueado pelo mestre.</small>:
           app.startsWith('os')&&!device.npc?<Player model={m} start={app.slice(3)}/>:
           !app?<Home model={{...m,state:{...s,events}}} go={enter} badge={badge}/>:
           app==='messages'?<Chat key={room} model={m} room={room} choose={choose} chat={chat} visible={open} pending={count} send={send}/>:
           app==='contacts'||app==='calls'?<>{layers.filter(l=>l.kind==='contact').map(l=><article key={l.run+l.stage} className="ph-box">{l.sender} · {l.text}</article>)}<Contacts model={m} mode={app} chat={chat}/></>:
           app==='notes'?<Notes model={m}/>:
           app==='settings'?<Settings model={m}/>:
           app==='calculator'?<Calculator/>:
           app==='clock'?<Clock model={m}/>:
           app==='camera'?(open&&<Camera model={m}/>):
           ['gallery','files','recorder'].includes(app)?((open||app!=='recorder')&&<Vault model={m} app={app}/>):
           app==='alerts'?<>
             {unread>0&&<button onClick={()=>enter('messages')}>{unread} mensagens não lidas</button>}
             {!events.length&&!unread&&<small>Nenhuma notificação.</small>}
             {events.map(e=><article className="ph-box" key={e.id}>
              <small>{effects[e.kind]} · {stamp(e.starts)}</small><p>{e.body}</p>
              <Attachment files={s.files} run={run} id={e.file_id}/>
              {!e.seen&&<button onClick={()=>void run('ack',{id:e.id})}>Marcar como lida</button>}
             </article>)}
           </>:special?<article className="ph-box"><p>{special.body}</p><Attachment run={run} files={s.files} id={special.file_id}/></article>:<>{app==='browser'&&!device.npc&&<button onClick={()=>enter('os:page')}>Sites de investigação</button>}<Library model={m} app={app}/></>}
         </div>})}
         {broken&&<div className="os-crack"/>}
         {open&&layers.length>0&&<Scene layers={layers} number={device.number} run={run} quiet={settings.quiet} still={settings.still}
           open={a=>enter(a==='limiar'?'os:mission':a)} dismiss={l=>void run('os_dismiss',{run:l.run,stage:l.stage,rev:l.rev})}/>}
         {(boot||fault&&liveApp)&&<div className="ph-interference" role="status">{boot?'Reiniciando…':'Falha temporária no aplicativo'}</div>}
         <button className="ph-homebar" aria-label="Voltar ao início do celular" onClick={()=>enter('')}><i/></button>
       </>}
    </section>
  </div>,root)}
 </>
}
