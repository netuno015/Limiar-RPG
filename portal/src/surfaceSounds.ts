import {useEffect,useRef,useState} from 'react'
import type {SurfaceModel} from './muralApi'

// Ruídos curtos filtrados. Os buffers ficam em memória só enquanto o mural está aberto.
const key='limiar.mural.sons'
function effect(ctx:AudioContext,model:SurfaceModel) {
  const rate=ctx.sampleRate
  const samples=ctx.createBuffer(1,Math.ceil(rate*.25),rate)
  const pcm=samples.getChannelData(0)
  let low=0
  for(let i=0;i<pcm.length;i++){
    const t=i/rate,n=Math.random()*2-1
    low+=.26*(n-low)
    if(model==='chalk'){
      const friction=(.32+.68*Math.sin(t*56)**2)*Math.sin(t*4*Math.PI)
      pcm[i]=t<.25?(n-low)*friction*.075:0
    }else if(model==='cork'){
      const pin=Math.exp(-t*67)*Math.sin(t*2*Math.PI*293)
      const paper=Math.sin(t*4*Math.PI)**2*Math.exp(-t*9)
      pcm[i]=pin*.16+low*(.4*Math.exp(-t*120)+paper*.24)
    }else pcm[i]=(.17*low+.08*Math.sin(t*2*Math.PI*615))*Math.exp(-t*88)
  }
  return samples
}

export function useSurfaceSounds(model:SurfaceModel){
  const [enabled,set]=useState(()=>{try{return localStorage.getItem(key)==='1'}catch{return false}})
  const [error,fail]=useState(false)
  const context=useRef<AudioContext|null>(null)
  const buffers=useRef(new Map<SurfaceModel,AudioBuffer>())
  const last=useRef(-Infinity)
  function release(){
    const audio=context.current
    context.current=null
    buffers.current.clear()
    if(audio)void audio.close().catch(()=>{})
  }
  useEffect(()=>release,[])
  function play(){
    if(performance.now()-last.current<80)return
    last.current=performance.now()
    try{
      const audio=context.current??=new AudioContext()
      if(audio.state==='suspended')void audio.resume().catch(()=>{if(context.current===audio)fail(true)})
      let buffer=buffers.current.get(model)
      if(!buffer){buffer=effect(audio,model);buffers.current.set(model,buffer)}
      const sound=audio.createBufferSource()
      sound.buffer=buffer
      sound.connect(audio.destination)
      sound.onended=()=>sound.disconnect()
      sound.start()
    }catch{fail(true)}
  }
  function toggle(){
    const next=!enabled
    set(next);fail(false)
    try{localStorage.setItem(key,next?'1':'0')}catch{/* Preferência temporária */}
    if(next)play()
    else release()
  }
  return {enabled,error,toggle,tap:()=>{if(enabled&&!error)play()}}
}
