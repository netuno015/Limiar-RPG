import {useEffect,useRef,useState} from 'react'
import {attachmentBlob} from '../../muralApi'
import {PhotoLab,AudioLab} from '../apps/Lab'
import type {Fields,Run,Model} from '../api'
import type {Msg} from './model'
import {stamp} from '../api'

export function AssetView({run,op='os_preview',args,title='Anexo',play,volume,paused,elapsed=0,spectrum=false,model,inspect}:{model?:Model;inspect?:(action:string,x?:number,y?:number)=>void;run:Run;op?:string;args:Fields;title?:string;play?:()=>void;volume?:number;paused?:boolean;elapsed?:number;spectrum?:boolean}){
 const [examining,examine]=useState(false)
 const [src,set]=useState(''),[mime,format]=useState(''),[plain,read]=useState(''),[retry,again]=useState(0)
 const ref=useRef<HTMLMediaElement|null>(null),canvas=useRef<HTMLCanvasElement>(null),ctx=useRef<AudioContext|null>(null)
 const key=JSON.stringify(args)
 useEffect(()=>{
   let alive=true,url=''
   set('');read('')
   void run<{content:string;mime:string}>(op,JSON.parse(key),true).then(async v=>{
     if(!alive)return
     if(!v||! /^(image\/(gif|png|jpeg|webp)|video\/(webm|mp4)|audio\/(mpeg|mp4|wav|ogg|webm)|application\/pdf|text\/plain)$/.test(v.mime)){set('error');return}
     const blob=attachmentBlob(v.content,v.mime)
     if(v.mime==='text/plain'){const value=await blob.text();if(alive)read(value)}
     if(alive){format(v.mime);url=URL.createObjectURL(blob);set(url)}
   }).catch(()=>{if(alive)set('error')})
   return ()=>{alive=false;if(url)URL.revokeObjectURL(url);void ctx.current?.close().catch(()=>{});ctx.current=null}
 },[run,op,key,retry])
 useEffect(()=>{
   const node=ref.current
   if(!node||volume===undefined)return
   node.volume=Math.min(.25,Math.max(0,volume/400))
   if(paused||!volume)node.pause()
   else void node.play().catch(()=>{})
 },[paused,volume,src])
 function visualize(){
   play?.()
   if(!spectrum||ctx.current||!canvas.current||!ref.current)return
   const view=canvas.current.getContext('2d')
   if(!view)return
   try{
    const audio=ctx.current=new AudioContext(),analyser=audio.createAnalyser(),input=audio.createMediaElementSource(ref.current)
    input.connect(analyser);analyser.connect(audio.destination);analyser.fftSize=256
    const bins=new Uint8Array(128)
    function draw(){
      if(audio.state==='closed'||!canvas.current||!view)return
      if(!ref.current?.paused){
       analyser.getByteFrequencyData(bins)
       view.drawImage(canvas.current,-2,0)
       bins.forEach((level,i)=>{view.fillStyle='hsl('+(265+level/4)+' 92% '+(level/3+4)+'%)';view.fillRect(298,127-i,2,1)})
      }
      requestAnimationFrame(draw)
    }
    draw()
   }catch{if(canvas.current)canvas.current.hidden=true}
 }
 const props={src,controls:true,onPlay:visualize,ref:(v:HTMLMediaElement|null)=>{ref.current=v},onLoadedMetadata:()=>{const m=ref.current;if(m&&elapsed>0&&elapsed/1000<m.duration)m.currentTime=elapsed/1000}}
 return <div className="os-media">{!src?<small>Carregando…</small>:src==='error'?<button onClick={()=>again(i=>i+1)}>Recarregar mídia</button>:
  mime.startsWith('image/')?<img src={src} alt={title}/>:mime.startsWith('audio/')?<>{spectrum&&<canvas ref={canvas} width="300" height="128" aria-label="Frequências da gravação"/>}<audio {...props}/></>:
  mime.startsWith('video/')?<video {...props} playsInline/>:mime==='text/plain'?<pre>{plain}</pre>:<a href={src} download="documento.pdf">Baixar PDF · {title}</a>}
  {model&&src&&src!=='error'&&/^(image|audio)\//.test(mime)&&<>
    <button aria-expanded={examining} onClick={()=>examine(!examining)}>{examining?'Fechar laboratório':'Examinar mídia'}</button>
    {examining&&(mime.startsWith('audio/')?<AudioLab src={src} m={model} inspect={inspect}/>:<PhotoLab m={model} src={src} inspect={inspect}/>)}
  </>}</div>
}
export function Thread({messages,run,node,media,play}:{messages:Msg[];run:Run;node?:Fields;media?:boolean;play?:()=>void}){
 return <div className="os-thread">{messages.map((m,i)=><article key={i} data-own={m.sender===messages[0]?.sender}>
   <small>{m.sender} · {m.at} {m.seen?'✓✓':''}</small>
   {m.send&&<small>Programada para {stamp(m.send)}</small>}
   {m.kind==='deleted'?<em>Mensagem apagada</em>:<>
     <small>{{draft:'Rascunho · não enviado',missed:'Ligação perdida',forward:'Encaminhada'}[m.kind]}</small>
     <p>{m.body}</p>
     {(m.file||m.mime)&&(media||node)&&<AssetView run={run} op={node?'os_media':'os_preview'} args={node?{...node,slot:'message',index:m.index}:{id:m.file}} play={play}/>}
   </>}
 </article>)}</div>
}
