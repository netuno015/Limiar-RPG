import {useEffect,useRef,useState} from 'react'
import {call,reason,type CampaignClock} from './api'
import {storyTime} from './clock'
import './clock.css'

type Command={command:'set';time:string}|{command:'shift';minutes:number}|{command:'pause'|'resume'|'individual'}

function ClockFace({clock}:{clock:CampaignClock}){
 const [now,tick]=useState(()=>performance.now())
 useEffect(()=>{
   if(clock.paused)return
   const update=()=>{if(!document.hidden)tick(performance.now())}
   update()
   const timer=window.setInterval(update,1000)
   document.addEventListener('visibilitychange',update)
   return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
 },[clock])
 const time=new Date(storyTime(clock,now-clock.received))
 return <div className="os-clock-face">
   <time dateTime={time.toISOString()}>{time.toISOString().slice(11,19)}</time>
   <small>{time.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'})}</small>
 </div>
}

export function CampaignClockPanel({campaign,sample}:{campaign:string;sample:CampaignClock}){
 const [last,save]=useState<CampaignClock>(),[time,setTime]=useState(''),[minutes,setMinutes]=useState('15')
 const [busy,wait]=useState(false),[message,tell]=useState(''),[error,fail]=useState('')
 const lock=useRef(false)
 const clock=last&&last.revision>sample.revision?last:sample
 const step=Number(minutes),valid=Number.isInteger(step)&&step>0&&step<=10080
 async function adjust(action:Command){
   if(lock.current)return
   lock.current=true;wait(true);fail('');tell('')
   try{
     const updated=await call<{campaignClock:CampaignClock}>(campaign,null,'clock',{...action,revision:clock.revision})
     save(updated.campaignClock)
     if(action.command==='set')setTime('')
     tell(action.command==='individual'?'Horários individuais restaurados.':
       action.command==='pause'?'Tempo pausado para todos.':action.command==='resume'?'Tempo retomado para todos.':'Horário atualizado para todos.')
   }catch(e){
     fail(reason(e))
   }finally{
     // Releia também quando a resposta se perder. Nunca repetir automaticamente um salto.
     lock.current=false;wait(false)
     window.dispatchEvent(new Event('limiar-phone-refresh'))
   }
 }
 return <section className="os-card os-clock" aria-label="Relógio da campanha">
   <div className="os-clock-title">
    <h3>Relógio da campanha</h3>
    <span data-state={!clock.enabled?'off':clock.paused?'paused':'on'}>
     {!clock.enabled?'Horários individuais':clock.paused?'Pausado':'Em curso'}
    </span>
   </div>
   <div className="os-clock-grid">
     <div className="os-clock-display">
       <ClockFace clock={clock}/>
       <button disabled={busy} type="button" onClick={()=>void adjust({command:clock.paused?'resume':'pause'})}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d={clock.paused?'M3 1L15 8L3 15Z':'M3 2H7V14H3ZM10 2H14V14H10Z'}/>
        </svg>{clock.paused?'Retomar tempo':'Pausar tempo'}
       </button>
     </div>
     <form className="os-clock-set" onSubmit={e=>{e.preventDefault();if(time)void adjust({command:'set',time})}}>
       <label>Nova hora<input type="time" required step="60" value={time} onChange={e=>setTime(e.target.value)}/></label>
       <button className="primary" disabled={busy||!time}>Definir horário</button>
     </form>
     <div className="os-clock-shift">
       <label>Intervalo em minutos<input type="number" inputMode="numeric" min="1" max="10080" step="1" value={minutes}
        onChange={e=>setMinutes(e.target.value)} aria-invalid={!valid}/></label>
       <button type="button" disabled={busy||!valid} onClick={()=>void adjust({command:'shift',minutes:-step})}>Retroceder</button>
       <button type="button" disabled={busy||!valid} onClick={()=>void adjust({command:'shift',minutes:step})}>Avançar</button>
       {!valid&&<small role="alert">Informe de 1 a 10.080 minutos inteiros.</small>}
     </div>
   </div>
   <div className="os-clock-note">
    <small>{clock.enabled?'Todos os celulares seguem esta hora, inclusive os novos. Os ajustes individuais estão guardados.':
      'Referência em UTC. Qualquer ajuste aqui sincroniza todos os celulares da campanha.'}</small>
    {clock.enabled&&<button type="button" disabled={busy} onClick={()=>void adjust({command:'individual'})}>Usar horários individuais</button>}
   </div>
   {error&&<p role="alert">{error}</p>}
   {(busy||message&&last?.revision===clock.revision)&&<p role="status">{busy?'Sincronizando…':message}</p>}
 </section>
}
