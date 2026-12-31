import {useCallback,useEffect,useRef,useState} from 'react'
import type {Line,Run} from './api'

// Uma única negociação de áudio. Nunca solicita microfone ao receber um toque.
function gathering(pc:RTCPeerConnection){
 return new Promise<void>(resolve=>{
  const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve()}
  const changed=()=>{if(pc.iceGatheringState==='complete')done()}
  const timer=window.setTimeout(done,3500)
  pc.addEventListener('icegatheringstatechange',changed);changed()
 })
}

export function useVoice(run:Run,line:Line|undefined,report:(s:string)=>void,disabled:boolean){
 const pc=useRef<RTCPeerConnection|null>(null),media=useRef<MediaStream|null>(null)
 const audio=useRef<HTMLAudioElement>(null),current=useRef(''),generation=useRef(0)
 const [phase,status]=useState(''),[muted,mute]=useState(false),[blocked,unlock]=useState(false)
 const [held,hold]=useState(false)
 const cleanup=useCallback(()=>{
   ++generation.current
   current.current=''
   if(pc.current){pc.current.onconnectionstatechange=null;pc.current.close();pc.current=null}
   media.current?.getTracks().forEach(t=>t.stop());media.current=null
   if(audio.current){audio.current.srcObject=null;audio.current.muted=false}
   hold(false)
   status('');mute(false);unlock(false)
 },[])
 const hangup=useCallback(()=>{
   const id=current.current||line?.id
   cleanup()
   if(id)void run('hangup',{id})
 },[line?.id,run,cleanup])
 useEffect(()=>()=>{
   const id=current.current
   cleanup()
   if(id)void run('hangup',{id},true)
 },[cleanup,run])
 useEffect(()=>{
    if(disabled&&(pc.current||phase))cleanup()
    if(!line||disabled||current.current!==line.id||!pc.current)return
    if(line.outgoing&&line.sdp&&pc.current.signalingState==='have-local-offer'){
      void pc.current.setRemoteDescription({type:'answer',sdp:line.sdp}).catch(()=>{report('Falha ao conectar o áudio.');hangup()})
    }
 },[line,disabled,phase,cleanup,hangup,report])
 useEffect(()=>{
   if(line||!current.current)return
   const timer=setTimeout(cleanup,1400)
   return ()=>clearTimeout(timer)
 },[line,cleanup,phase])
 useEffect(()=>{
   if(!line||!line.answered||!phase)return
   const timer=setInterval(()=>{void run('heartbeat',{id:line.id},true).then(r=>{if(!r)cleanup()})},24000)
   return ()=>clearInterval(timer)
 },[line?.id,line?.answered,phase,run,cleanup])
 async function start(peer?:string,anonymous=false){
   if(disabled||pc.current||phase||(!peer&&!line?.sdp))return
   if(!confirm('Iniciar chamada de voz entre participantes? O navegador usará o microfone, conexão direta e STUN da Cloudflare. O outro aparelho pode conhecer seu endereço de rede.'))return
   const gen=++generation.current
   status('Aguardando microfone')
   try{
     const stream=await navigator.mediaDevices.getUserMedia({audio:true})
     if(gen!==generation.current){stream.getTracks().forEach(t=>t.stop());return}
     media.current=stream
     const conn=pc.current=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
     conn.ontrack=e=>{
       const el=audio.current
       if(!el||pc.current!==conn)return
       el.srcObject=e.streams[0]||new MediaStream([e.track])
       void el.play().catch(()=>unlock(true))
     }
     conn.onconnectionstatechange=()=>{
       if(conn.connectionState==='connected')status('Em ligação')
       if(conn.connectionState==='disconnected')status('Reconectando')
       if(conn.connectionState==='failed'){report('Rede incompatível com a ligação direta.');hangup()}
     }
     stream.getAudioTracks().forEach(t=>conn.addTrack(t,stream))
     status('Conectando')
     if(!peer)await conn.setRemoteDescription({type:'offer',sdp:line!.sdp!})
     await conn.setLocalDescription(peer?await conn.createOffer():await conn.createAnswer())
     await gathering(conn)
     if(gen!==generation.current)return
     const sdp=conn.localDescription?.sdp
     const sent=peer?await run('dial',{peer,anonymous,sdp}):await run('answer',{id:line!.id,sdp})
     if(gen!==generation.current){if(sent)void run('hangup',{id:sent.id});return}
     if(!sent){cleanup();return}
     current.current=sent.id
     if(peer)status('Chamando')
   }catch{
     if(gen===generation.current){cleanup();report('Não foi possível abrir o áudio. Verifique o microfone e a conexão.')}
   }
 }
 function pause(){
   if(audio.current)audio.current.muted=!held
   media.current?.getAudioTracks().forEach(t=>{t.enabled=held&&!muted})
   hold(!held)
 }
 function toggle(){
   if(held)return
   media.current?.getAudioTracks().forEach(t=>{t.enabled=muted})
   mute(!muted)
 }
 return {start,hangup,held,pause,phase,muted,toggle,audio,blocked,play:()=>void audio.current?.play().then(()=>unlock(false)).catch(()=>report('Ative o áudio no navegador.'))}
}
