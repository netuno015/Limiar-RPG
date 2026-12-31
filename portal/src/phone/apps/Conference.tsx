import {useCallback,useEffect,useRef,useState} from 'react'
import type {Meeting,Run} from '../api'

async function gather(pc:RTCPeerConnection){
 if(pc.iceGatheringState==='complete')return
 await new Promise<void>(done=>{
  const end=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',step);done()}
  const step=()=>{if(pc.iceGatheringState==='complete')end()}
  const timer=setTimeout(end,3200)
  pc.addEventListener('icegatheringstatechange',step);step()
 })
}
type Link={pc:RTCPeerConnection;audio:HTMLAudioElement;answering:boolean}
export function useGroup(run:Run,id:string,room:Meeting|undefined,online:boolean,report:(s:string)=>void){
 const [joined,set]=useState(''),[muted,mute]=useState(false),[pending,wait]=useState(false)
 const held=useRef(false)
 const media=useRef<MediaStream|null>(null),links=useRef(new Map<string,Link>()),generation=useRef(0),session=useRef('')
 const drop=useCallback((peer:string)=>{
  const row=links.current.get(peer)
  if(row){row.pc.close();row.audio.pause();row.audio.srcObject=null;links.current.delete(peer)}
 },[])
 const cleanup=useCallback(()=>{
   generation.current++;media.current?.getTracks().forEach(t=>t.stop());media.current=null
   session.current='';held.current=false;links.current.forEach((_,key)=>drop(key));mute(false);set('');wait(false)
 },[drop])
 const leave=useCallback(()=>{
   const key=session.current||room?.id
   cleanup();if(key)void run('app_leave',{id:key})
 },[cleanup,room?.id,run])
 useEffect(()=>()=>{const key=session.current;cleanup();if(key)void run('app_leave',{id:key},true)},[cleanup,run])
 async function start(peers?:string[]){
   if(pending||!online||joined||!confirm('Entrar na chamada em grupo? O navegador usará seu microfone e conexões diretas com os participantes. Os participantes e o STUN da Cloudflare poderão conhecer seu endereço de rede.'))return
   const token=++generation.current
   wait(true)
   try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(token!==generation.current){stream.getTracks().forEach(t=>t.stop());return}
    media.current=stream
    const response=await run(peers?'app_conference':'app_join',peers?{peers}:{id:room?.id})
    if(!response){cleanup();return}
    if(token!==generation.current){void run('app_leave',{id:response.id});return}
    session.current=response.id;set(response.id);wait(false)
   }catch{cleanup();report('Não foi possível entrar na chamada.')}
 }
 useEffect(()=>{
   if(!joined)return
   if(!online){leave();return}
   if(!room||room.id!==joined){const timer=setTimeout(cleanup,2500);return ()=>clearTimeout(timer)}
   const live=room
   links.current.forEach((_,key)=>{if(!live.active.includes(key))drop(key)})
   async function connect(peer:string){
     const offer=id<peer,signal=live.signals[peer]
     if(!media.current||!offer&&!signal)return
     let row=links.current.get(peer)
     if(row){
       if(offer&&signal&&!row.answering&&row.pc.signalingState==='have-local-offer'){
         row.answering=true
         await row.pc.setRemoteDescription({type:'answer',sdp:signal})
       }
       return
     }
     const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]}),audio=new Audio()
     audio.muted=held.current
     row={pc,audio,answering:false};links.current.set(peer,row)
     pc.ontrack=e=>{audio.srcObject=e.streams[0]||new MediaStream([e.track]);void audio.play().catch(()=>report('O navegador bloqueou o áudio.'))}
     media.current.getAudioTracks().forEach(t=>pc.addTrack(t,media.current!))
     if(!offer)await pc.setRemoteDescription({type:'offer',sdp:signal})
     await pc.setLocalDescription(offer?await pc.createOffer():await pc.createAnswer())
     await gather(pc)
     if(links.current.get(peer)===row)await run('app_signal',{id:joined,peer,sdp:pc.localDescription?.sdp},true)
   }
   for(const peer of live.active)if(peer!==id)void connect(peer).catch(()=>{drop(peer);report('A conexão de áudio com um participante falhou.')})
 },[joined,room,id,online,drop,cleanup,run,report,leave])
 useEffect(()=>{
   if(!joined||room?.host!==id)return
   const timer=setInterval(()=>void run('app_keep',{id:joined},true),25000)
   return ()=>clearInterval(timer)
 },[joined,room?.host,id,run])
 function toggle(){
   held.current=!muted
   media.current?.getTracks().forEach(t=>{t.enabled=muted})
   links.current.forEach(row=>{row.audio.muted=!muted})
   mute(!muted)
 }
 return {start,joined,pending,leave,muted,toggle}
}
