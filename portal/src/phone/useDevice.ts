import {useCallback,useEffect,useRef,useState} from 'react'
import {call,reason,type Device,type Fields,type Run,type State} from './api'

export function useDevice(device:Device,revision:number,visible:boolean){
 const {id,campaign}=device
 const token=useRef(''),epoch=useRef(0),pending=useRef<Fields[]>([]),sending=useRef(false)
 const [state,set]=useState<State>(),[error,report]=useState(''),[offline,disconnect]=useState(false)
 const [count,queued]=useState(0),[serial,reload]=useState(0),[now,tick]=useState(0)
 const [activity,signal]=useState(''),until=useRef(0)
 useEffect(()=>()=>clearTimeout(until.current),[])
 const refresh=useCallback(()=>reload(x=>x+1),[])
 const run:Run=useCallback(async<T,>(op:string,fields:Fields={},quiet=false)=>{
   try{
     const busy=({download:'Baixando…',app_copy:'Importando…',m2_pay:'Transferindo…',m2_buy:'Pagando…',upload:'Enviando…'} as Record<string,string>)[op]
     if(busy){signal(busy);clearTimeout(until.current);until.current=window.setTimeout(()=>signal(''),3000)}
     const result=await call<T>(campaign,id,op,{...fields,ticket:token.current})
     if(op==='unlock')token.current=(result as {ticket:string}).ticket
     if(op==='pin'||op==='lock'){token.current='';set(undefined)}
     if(!quiet)refresh()
     return result
   }catch(e){
     if(!['typing','heartbeat'].includes(op))report(reason(e))
     if(e instanceof Error&&(e.message==='phone_locked'||e.message==='phone_denied'&&!quiet))refresh()
     return undefined
   }
 },[campaign,id,refresh])
 useEffect(()=>{
    // A hora de parede do dispositivo pode mudar durante a sessão.
    const every=setInterval(()=>{if(!document.hidden&&epoch.current)tick(performance.now()+epoch.current)},1000)
    const wake=()=>{if(!document.hidden)refresh()}
    window.addEventListener('online',wake)
    document.addEventListener('visibilitychange',wake)
    return ()=>{clearInterval(every);window.removeEventListener('online',wake);document.removeEventListener('visibilitychange',wake)}
 },[refresh])
 useEffect(()=>{
    const controller=new AbortController()
    let timer=0
    void call<State>(campaign,id,'read',{ticket:token.current},controller.signal).then(next=>{
      if(controller.signal.aborted)return
      const server=Date.parse(next.campaignClock?.server??next.server)
      epoch.current=server-(next.campaignClock?.received??performance.now())
      tick(server)
      if(next.locked)token.current=''
      set(next);disconnect(false)
      const deadline=Math.min(next.next?Date.parse(next.next):Infinity,next.live?Date.parse(next.live.deadline):Infinity)
      const retry=Math.min(next.live||next.meeting?5000:next.locked||visible?30000:55000,next.scene?.next??Infinity)
      timer=window.setTimeout(refresh,Math.max(250,Math.min(retry,deadline-Date.parse(next.server)+80)))
      if(!next.locked&&next.signal){
        for(const r of next.rooms.filter(r=>r.pending))void run('delivered',{room:r.id},true)
      }
    }).catch(e=>{
      if(controller.signal.aborted)return
      if(e.message==='network')disconnect(true)
      else{set(undefined);report(reason(e))}
      timer=window.setTimeout(refresh,8000)
    })
    return ()=>{controller.abort();clearTimeout(timer)}
 },[id,campaign,revision,serial,visible,refresh,run])
 useEffect(()=>{
   if(!device.agent||state?.locked)return
   const onCast=(event:Event)=>{
     const detail=(event as CustomEvent<{agent:string;id:string}>).detail
     if(detail?.agent===device.agent)void run('os_ritual',{id:detail.id})
   }
   window.addEventListener('limiar-os-ritual',onCast)
   return ()=>window.removeEventListener('limiar-os-ritual',onCast)
 },[device.agent,state?.locked,run])
 const flush=useCallback(async()=>{
   if(sending.current||!pending.current.length||!navigator.onLine||!state?.signal||state.locked)return
   sending.current=true
   try{
     while(pending.current.length){
       try{
         await call(campaign,id,'send',{...pending.current[0],ticket:token.current})
         pending.current.shift();queued(pending.current.length)
       }catch(e){
         if(e instanceof Error&&['network','phone_offline','phone_locked'].includes(e.message)){report('Aguardando conexão para enviar.');break}
         report(reason(e)+' Confira a fila de envios.');break
       }
     }
   }finally{sending.current=false;if(!pending.current.length)refresh()}
 },[id,campaign,state?.signal,state?.locked,refresh])
 useEffect(()=>{
   if(!count)return
   const timer=setInterval(()=>void flush(),8000)
   const resume=()=>void flush()
   window.addEventListener('online',resume);resume()
   return ()=>{clearInterval(timer);window.removeEventListener('online',resume)}
 },[flush,count])
 async function send(data:Fields){
   if(count>=20){report('Fila cheia. Aguarde a reconexão.');return false}
   if(navigator.onLine&&state?.signal&&!count)try{
     await call(campaign,id,'send',{...data,ticket:token.current});refresh();return true
   }catch(e){
     if(!(e instanceof Error)||!['network','phone_offline'].includes(e.message)){report(reason(e));return false}
   }
   pending.current.push(data);queued(pending.current.length)
   report('Em fila nesta aba. Mantenha a campanha aberta até reconectar.');return true
 }
 useEffect(()=>{
   if(!count)return
   const leaving=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''}
   window.addEventListener('beforeunload',leaving)
   return ()=>window.removeEventListener('beforeunload',leaving)
 },[count])
 return {run,state,now,activity,offline,refresh,error,report,send,count,discard:()=>{pending.current=[];queued(0)}}
}
