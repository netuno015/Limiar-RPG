import {useEffect,useRef,useState,type PointerEvent} from 'react'
import type {FileInfo,Model} from '../api'
import {encode,useFile} from '../media'
import {Num,Options} from '../os/Fields'
import {Gate} from './shared'

export const filters={normal:'Original',negative:'Negativo',night:'Visão noturna',thermal:'Térmica',paranormal:'Paranormal',gray:'Monocromático'}
export const effects:Record<string,string>={normal:'none',negative:'invert(1)',night:'grayscale(1) sepia(1) hue-rotate(68deg) saturate(5) brightness(1.4)',thermal:'contrast(2) saturate(5) hue-rotate(140deg)',paranormal:'invert(.8) hue-rotate(235deg) saturate(2)',gray:'grayscale(1)'}
export function Drawing({ink,update}:{ink?:string;update:(v:string)=>void}){
 const ref=useRef<SVGSVGElement>(null),active=useRef(false)
 function move(e:PointerEvent<SVGSVGElement>,first=false){
  if(!active.current||(ink||'').length>10500)return
  const b=e.currentTarget.getBoundingClientRect()
  update((ink||'')+(first?'M':'L')+Math.round((e.clientX-b.left)*300/b.width)+' '+Math.round((e.clientY-b.top)*200/b.height))
 }
 return <svg ref={ref} className="ap-draw" viewBox="0 0 300 200" preserveAspectRatio="none" aria-label="Área de desenho"
   onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);active.current=true;move(e,true)}}
   onLostPointerCapture={()=>active.current=false} onPointerMove={e=>move(e)}>
   <path fill="none" stroke="#ff5959" strokeWidth="2.5" d={ink||''}/>
 </svg>
}
function Reference({m,id}:{m:Model;id:string}){
 const src=useFile(m.run,id)
 return src?<img src={src} alt="Referência"/>:null
}
type Inspect=(action:string,x?:number,y?:number)=>void
export function PhotoLab({m,src,inspect}:{m:Model;src:string;inspect?:Inspect}){
 const canvas=useRef<HTMLCanvasElement>(null),image=useRef<HTMLImageElement>(null)
 const [filter,set]=useState('normal'),[angle,turn]=useState(0),[other,compare]=useState(''),[ink,draw]=useState(''),[pen,mark]=useState(false)
 const [pos,center]=useState({x:50,y:50}),[cfg,change]=useState({zoom:100,brightness:100,contrast:100,saturation:100,exposure:0})
 const [show,metadata]=useState(false),[version,loaded]=useState(0)
 const {zoom,brightness,contrast,saturation,exposure}=cfg
 useEffect(()=>{
   const c=canvas.current,im=image.current
   if(!c||!im?.naturalWidth)return
   const swapped=angle%180!==0,ratio=Math.min(1,1800/Math.max(im.naturalWidth,im.naturalHeight))
   c.width=Math.round((swapped?im.naturalHeight:im.naturalWidth)*ratio)
   c.height=Math.round((swapped?im.naturalWidth:im.naturalHeight)*ratio)
   const g=c.getContext('2d')!
   g.translate(c.width/2,c.height/2);g.rotate(angle*Math.PI/180)
   g.filter='brightness('+brightness*(2**(exposure/50))+'%) contrast('+contrast+'%) saturate('+saturation+'%) '+(filter==='normal'?'':effects[filter])
   const w=im.naturalWidth,h=im.naturalHeight,z=zoom/100
   g.drawImage(im,(w-w/z)*pos.x/100,(h-h/z)*pos.y/100,w/z,h/z,-w*ratio/2,-h*ratio/2,w*ratio,h*ratio)
 },[angle,src,cfg,filter,pos,version])
 async function save(){
   const c=canvas.current;if(!c)return
   const output=document.createElement('canvas');output.width=c.width;output.height=c.height
   const g=output.getContext('2d')!;g.drawImage(c,0,0);g.scale(c.width/300,c.height/200);g.strokeStyle='#ff5959';g.lineWidth=2.5;g.stroke(new Path2D(ink))
   output.toBlob(async blob=>{
    try{if(blob&&await m.run('upload',await encode(blob,'Recorte · '+new Date().toLocaleString('pt-BR')+'.png')))m.report('Cópia salva na galeria.')}
    catch{m.report('O recorte excede o limite de 4 MB.')}
   })
 }
 return <div className="ph-box">
  <img ref={image} src={src} hidden alt="" onLoad={()=>loaded(n=>n+1)}/>
  <div className="ap-compare"><div className="ap-image">
   <canvas ref={canvas} onClick={e=>{const b=e.currentTarget.getBoundingClientRect(),x=Math.round(100*(e.clientX-b.left)/b.width),y=Math.round(100*(e.clientY-b.top)/b.height)
     center({x,y});if(zoom>=150)inspect?.('zoom',x,y)}}/>
   {pen&&<Drawing ink={ink} update={draw}/>}
  </div>{other&&<Reference m={m} id={other}/>}</div>
  <small>Toque na foto para escolher a região do recorte.</small>
  <select aria-label="Filtro investigativo" value={filter} onChange={e=>{set(e.target.value);inspect?.(e.target.value)}}><Options dict={filters}/></select>
  {(['zoom','brightness','contrast','saturation','exposure'] as const).map((key,i)=><label key={key}>{['Zoom','Brilho','Contraste','Saturação','Exposição'][i]} · {cfg[key]}
    <input type="range" min={key==='zoom'?100:key==='exposure'?-100:0} max={key==='zoom'?500:key==='exposure'?100:250} value={cfg[key]} onChange={e=>{
      const v=+e.target.value;change({...cfg,[key]:v});if(v>=150&&['brightness','contrast'].includes(key))inspect?.(key)
    }}/></label>)}
  <div className="ph-row"><button onClick={()=>turn((angle+90)%360)}>Girar 90°</button><button onClick={()=>mark(!pen)}>{pen?'Ocultar marcações':'Desenhar'}</button>
   {ink&&<button onClick={()=>draw('')}>Limpar desenho</button>}</div>
  <select aria-label="Comparar com outra imagem" value={other} onChange={e=>{compare(e.target.value);if(e.target.value)inspect?.('compare')}}>
   <option value="">Comparar com…</option>{m.state.files.filter(f=>f.mime.startsWith('image/')).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
  </select>
  <button onClick={()=>{metadata(!show);inspect?.('metadata')}}>Consultar metadados</button>
  {show&&<small>{image.current?.naturalWidth} × {image.current?.naturalHeight} px · sem localização real</small>}
  <button onClick={()=>void save()}>Salvar recorte como cópia</button>
 </div>
}
function wav(buf:AudioBuffer,start:number,end:number,reverse:boolean){
 const rate=buf.sampleRate,count=Math.min(Math.floor((end-start)*rate),buf.length-Math.floor(start*rate))
 if(count<1||count>2097100)throw Error()
 const data=new ArrayBuffer(44+count*2),view=new DataView(data)
 function str(i:number,v:string){for(let k=0;k<v.length;k++)view.setUint8(i+k,v.charCodeAt(k))}
 str(0,'RIFF');view.setUint32(4,data.byteLength-8,true);str(8,'WAVEfmt ');view.setUint32(16,16,true)
 view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true)
 view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,count*2,true)
 const samples=buf.getChannelData(0)
 for(let i=0;i<count;i++)view.setInt16(44+2*i,Math.max(-1,Math.min(1,samples[Math.floor(start*rate)+(reverse?count-1-i:i)]!))*32767,true)
 return new Blob([data],{type:'audio/wav'})
}
export function AudioLab({m,src,file,inspect}:{m:Model;src:string;file?:FileInfo;inspect?:Inspect}){
 const ref=useRef<HTMLAudioElement>(null),canvas=useRef<HTMLCanvasElement>(null),spectrum=useRef<HTMLCanvasElement>(null)
 const [clip,set]=useState<AudioBuffer>(),[first,start]=useState(0),[last,end]=useState(0),[inverse,reverse]=useState(false),[url,output]=useState('')
 const [rate,speed]=useState(1),[error,tell]=useState(''),[markers,mark]=useState<number[]>(file?.info?.markers||[])
 const ctx=useRef<AudioContext|null>(null),frame=useRef(0)
 useEffect(()=>{
   let active=true
   const audio=new AudioContext({sampleRate:24000})
   void fetch(src).then(r=>r.arrayBuffer()).then(a=>audio.decodeAudioData(a)).then(buf=>{
    if(!active||!canvas.current)return
    set(buf);end(buf.duration)
    const g=canvas.current.getContext('2d')!,samples=buf.getChannelData(0)
    g.fillStyle='#c8a2ff'
    for(let i=0;i<300;i++){
      let peak=.02
      for(let j=Math.floor(i*buf.length/300);j<(i+1)*buf.length/300;j+=8)peak=Math.max(peak,Math.abs(samples[j]||0))
      g.fillRect(i,40-peak*40,1,peak*80)
    }
   }).catch(()=>{if(active)tell('Use os controles do áudio original neste formato.')}).finally(()=>void audio.close())
   return ()=>{active=false;cancelAnimationFrame(frame.current);void ctx.current?.close()}
 },[src])
 useEffect(()=>{return ()=>{if(url)URL.revokeObjectURL(url)}},[url])
 function play(){
   inspect?.(inverse?'reverse':'play')
   if(ctx.current||!ref.current||!spectrum.current)return
   const c=ctx.current=new AudioContext(),input=c.createMediaElementSource(ref.current),an=c.createAnalyser()
   an.fftSize=256;input.connect(an);an.connect(c.destination)
   const bins=new Uint8Array(128),g=spectrum.current.getContext('2d')!
   function render(){if(!spectrum.current)return
     if(!ref.current?.paused){an.getByteFrequencyData(bins);g.drawImage(spectrum.current,-2,0);bins.forEach((v,i)=>{g.fillStyle='hsl('+(250+v/3)+' 83% '+(v/3+3)+'%)';g.fillRect(298,127-i,2,1)})}
     frame.current=requestAnimationFrame(render)}
   render()
 }
 async function cut(save=false){
   if(!clip)return
   try{
    const blob=wav(clip,first,last,inverse)
    if(save){if(await m.run('upload',await encode(blob,'Trecho · '+Math.floor(first)+'s.wav')))m.report('Trecho salvo no gravador.')}
    else output(URL.createObjectURL(blob))
   }catch{tell('Escolha um trecho válido de até 85 segundos.')}
 }
 return <div className="ph-box">
  <canvas width="300" height="80" ref={canvas} aria-label="Forma de onda"/>
  <audio ref={ref} controls src={url||src} onPlay={play} onLoadedMetadata={()=>{if(ref.current)ref.current.playbackRate=rate}}/>
  <canvas ref={spectrum} width="300" height="128" aria-label="Espectrograma"/>
  <div className="ph-row">{[-5,5].map(s=><button key={s} onClick={()=>{if(ref.current)ref.current.currentTime=Math.max(0,ref.current.currentTime+s)}}>{s} s</button>)}
  <button onClick={async()=>{const next=[...markers,Math.round(ref.current?.currentTime||0)].slice(-40);mark(next)
    if(file?.own)await m.run('app_files',{ids:[file.id],action:'metadata',info:{...file.info,markers:next}})}}>Marcar</button></div>
  <label>Velocidade<select value={rate} onChange={e=>{speed(+e.target.value);if(ref.current)ref.current.playbackRate=+e.target.value}}>{[.5,.75,1,1.5,2].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
  <div className="ph-row">{markers.map((v,i)=><button key={i} onClick={()=>{if(ref.current)ref.current.currentTime=v}}>{v}s</button>)}</div>
  {clip&&<><label>Início · {first.toFixed(1)} s<input type="range" step=".1" min="0" max={clip.duration} value={first} onChange={e=>start(+e.target.value)}/></label>
   <label>Fim · {last.toFixed(1)} s<input type="range" step=".1" min="0" max={clip.duration} value={last} onChange={e=>end(+e.target.value)}/></label>
   <label><input type="checkbox" checked={inverse} onChange={e=>{reverse(e.target.checked);output('')}}/> Inverter trecho</label>
   <button onClick={()=>void cut()}>Montar prévia</button>{url&&<button onClick={()=>output('')}>Ouvir original</button>}<button onClick={()=>void cut(true)}>Salvar trecho</button></>}
  {error&&<small>{error}</small>}
 </div>
}

export function Organizer({m,folder,enter,ids,clear}:{m:Model;folder:string;enter:(v:string)=>void;ids:string[];clear:()=>void}){
 const [title,set]=useState(''),[code,key]=useState(''),[to,move]=useState('')
 const folders=m.state.folders||[],current=folders.find(f=>f.id===folder)
 return <>
 <details className="ph-box"><summary>Nova pasta ou álbum</summary>
  <input aria-label="Nome da pasta" maxLength={50} value={title} onChange={e=>set(e.target.value)}/>
  {!m.device.npc&&<input type="password" autoComplete="new-password" placeholder="Senha opcional" value={code} onChange={e=>key(e.target.value)}/>}
  <button disabled={!title.trim()} onClick={async()=>{if(await m.run('app_folder',{title,code,folder:folder||null})){set('');key('')}}}>Criar pasta</button>
 </details>
 {current&&<div className="ph-row"><button onClick={()=>enter(current.parent||'')}>↑ {current.title}</button>
   {current.protected&&<button onClick={async()=>{if(await m.run('app_folder_manage',{folder,action:'lock'}))enter(current.parent||'')}}>Trancar</button>}
   <button onClick={()=>{const name=prompt('Nome da pasta',current.title);if(name)void m.run('app_folder_manage',{folder,title:name})}}>Renomear pasta</button>
   <button onClick={async()=>{if(confirm('Excluir pasta vazia?')&&await m.run('app_folder_manage',{folder,action:'delete'}))enter(current.parent||'')}}>Excluir pasta</button></div>}
 {folders.filter(f=>(f.parent||'')===folder).map(f=>f.locked?<details key={f.id}><summary>▣ {f.title}</summary><Gate m={m} id={f.id}/></details>:<button key={f.id} onClick={()=>enter(f.id)}>▰ {f.title}</button>)}
 {ids.length>0&&<div className="ph-box"><small>{ids.length} selecionado(s)</small>
 <select aria-label="Mover para" value={to} onChange={e=>move(e.target.value)}><option value="">Raiz</option>{folders.filter(f=>!f.locked).map(f=><option key={f.id} value={f.id}>{f.title}</option>)}</select>
 <button onClick={async()=>{if(await m.run('app_files',{ids,action:'move',folder:to||null}))clear()}}>Mover selecionados</button>
 {!m.device.npc&&<button onClick={async()=>{if(confirm('Mover seleção para a lixeira?')&&await m.run('app_files',{ids,action:'bin'}))clear()}}>Mover para lixeira</button>}</div>}
 </>
}
