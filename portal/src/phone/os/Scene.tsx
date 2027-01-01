import {openDice} from '../../dice/api'
import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {GlyphArt} from '../../SigilLayer'
import {stamp,type Run} from '../api'
import {AssetView} from './Media'
import {apps,fx,mmss,type Layer} from './model'
import './os.css'

export const layerId=(s:Layer)=>s.run+':'+s.stage
export function Scene({layers,run,quiet,still,number,open,dismiss,preview=false}:{layers:Layer[];run:Run;quiet?:boolean;still?:boolean;number:string;open:(app:string)=>void;dismiss:(s:Layer)=>void;preview?:boolean}){
 const audio=useRef<AudioContext|null>(null),played=useRef(new Map<string,number>())
 const [answered,answer]=useState<string[]>([])
 const top=layers.at(-1)
 useEffect(()=>()=>{void audio.current?.close().catch(()=>{})},[])
 useEffect(()=>{
   if(!top||quiet||top.paused||!top.volume||top.mime||document.hidden)return
   const pulse=top.kind==='heartbeat',id=layerId(top),key=Math.floor(top.elapsed/(1000*(pulse?1:top.frequency)))
   if(played.current.get(id)===key)return
   played.current.set(id,key)
   try{
     const ctx=audio.current??=new AudioContext()
     if(ctx.state==='suspended')void ctx.resume().catch(()=>{})
     const t=ctx.currentTime,vol=top.volume*.00052
     for(const dt of pulse?[0,.21]:[0]){
       const g=ctx.createGain();g.connect(ctx.destination)
       g.gain.setValueAtTime(.0001,t+dt);g.gain.exponentialRampToValueAtTime(vol,t+dt+.025);g.gain.exponentialRampToValueAtTime(.0001,t+dt+.38)
       if(['noise','glitch','mist','shatter'].includes(top.kind)){
        const src=ctx.createBufferSource(),buf=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.38),ctx.sampleRate),filter=ctx.createBiquadFilter()
        const a=buf.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
        filter.frequency.value=top.kind==='mist'?700:2600;src.buffer=buf;src.connect(filter);filter.connect(g);src.start(t)
       }else{
        const src=ctx.createOscillator()
        src.frequency.value={blood:94,death:146,energy:640,knowledge:850,fear:355}[top.element]
        src.frequency.exponentialRampToValueAtTime(src.frequency.value*(pulse?.55:1.3),t+dt+.32)
        src.connect(g);src.start(t+dt);src.stop(t+dt+.4)
       }
     }
   }catch{/* Reprodução opcional, conforme a política do navegador. */}
 },[top,quiet])
 return <>{layers.slice(-6).map(s=>{
   const id=layerId(s),k=s.kind,phone=k==='call'||k==='echo',picked=answered.includes(id)
   const interactive=s.end!=='timer'||phone||['contact','app'].includes(k)||!!s.mime
   const header=k==='self'||k==='echo'?number:s.sender||(phone?'Número desconhecido':fx[k])
   const text=k==='type'?s.text.slice(0,Math.ceil(s.text.length*Math.min(1,(s.elapsed+100)*s.speed/(Math.max(1,s.duration-1)*100000)))):s.text
   const style={'--c':s.color,'--str':s.intensity/100,'--speed':(200/s.speed)+'s',animationPlayState:s.paused?'paused':'running'} as CSSProperties
   return <div className="os-scene" data-still={!!still} data-kind={k} data-element={s.element} data-paused={s.paused} key={id} style={style}>
    <div className="os-veil"/>
    {k==='glyph'&&s.art?.length?<div className="os-symbol"><GlyphArt lines={s.art} animate={!still} style={{element:s.element,fine:false,color:s.color,opacity:100,glow:s.intensity,effects:!still,speed:s.speed}}/></div>:null}
    {k==='runes'&&<strong>ᚱ ᛉ ᛟ ᚲ ᚨ ᚾ ᚷ ᛇ</strong>}
    {k==='heartbeat'&&<strong>♥</strong>}
    {k==='countdown'&&<strong>{mmss(Math.ceil(s.duration-s.elapsed/1000))}</strong>}
    {k==='boot'&&<strong>L I M I A R <progress value={s.elapsed} max={s.duration*1000}/></strong>}
    {k!=='black'&&(text||s.mime||interactive||['future','clock','memory','signal','sticky','message','self','type'].includes(k))&&
      <article data-interactive={interactive} data-bubble={k==='sticky'?Math.floor(s.elapsed/1000)%s.frequency===0:false}>
       <small>{header}{s.paused?' · pausado':''}</small>
       {['future','memory','clock'].includes(k)&&<small>{stamp(Date.now()+(k==='future'?86400000:k==='memory'?-86400000:-s.elapsed*3))}</small>}
       {(!phone||picked)&&<>{s.mime&&<AssetView run={run} op={preview?'os_preview':'os_layer'} args={preview?{id:s.file}:{run:s.run,stage:s.stage,rev:s.rev}} volume={quiet?0:s.volume} paused={s.paused} elapsed={s.elapsed}/>}
       {text&&<p>{text}</p>}</>}
       {!preview&&interactive&&document.querySelector('.dx-root')&&<button onClick={()=>openDice({kind:'sanity',title:'Manifestação digital'})}>Testar sanidade</button>}
       {k==='app'&&<button onClick={()=>open(s.app)}>Abrir {apps[s.app]}</button>}
       {k==='contact'&&<button onClick={()=>open('contacts')}>Contatos · {s.sender}</button>}
       {(phone||s.end==='answer')&&!picked&&<button onClick={()=>answer(a=>[...a,id])}>Atender</button>}
       {s.end!=='timer'&&<button onClick={()=>dismiss(s)}>{phone?picked?'Desligar':'Recusar':'Dispensar'}</button>}
      </article>}
    {k==='black'&&interactive&&<button onClick={()=>dismiss(s)}>Religar</button>}
   </div>
 })}</>
}
