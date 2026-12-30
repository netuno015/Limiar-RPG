import {useEffect,useLayoutEffect,useRef,useState,type RefObject,type PointerEvent} from 'react'
import type {Clue,Point,Thread} from './muralApi'

export const margin=900
type View=RefObject<HTMLDivElement|null>
const bounded=(n:number)=>Math.max(.0001,Math.min(2.5,n))
const pref='limiar.mural.sensitivity'
export function useCamera(viewport:View,zoom:number,scale:(z:number)=>void,follow:RefObject<boolean>){
  const [sensitivity,adjust]=useState(()=>{
    try{return Math.max(.5,Math.min(3,Number(localStorage.getItem(pref))||1.5))}catch{return 1.5}
  })
  const rate=useRef(sensitivity)
  const pointer=useRef<{id:number;start:Point;left:number;top:number;time:number}|null>(null)
  const speed=useRef({x:0,y:0})
  const level=useRef(zoom)
  const pending=useRef<Point|null>({x:0,y:0})
  // Janela deslizante. Reposicionar a origem ao chegar à borda mantém o
  // navegador longe do limite de tamanho de layout, sem mover as pistas.
  const origin=useRef({x:-margin,y:-margin})
  function centerOn(target:Point){
    const el=viewport.current
    if(!el)return
    const z=level.current,old=origin.current
    const x=(target.x-old.x)*z,y=(target.y-old.y)*z
    const left=x<180||x>15820?8000:x,top=y<180||y>15820?8000:y
    origin.current={x:target.x-left/z,y:target.y-top/z}
    el.style.setProperty('--plane-x',-origin.current.x*z+'px')
    el.style.setProperty('--plane-y',-origin.current.y*z+'px')
    const p=pointer.current
    if(p){p.left+=left-el.scrollLeft;p.top+=top-el.scrollTop}
    el.scrollTo(left,top)
  }
  function location(){
    const el=viewport.current!,z=level.current
    return {x:origin.current.x+el.scrollLeft/z,y:origin.current.y+el.scrollTop/z}
  }
  useLayoutEffect(()=>{
    const target=pending.current||location()
    level.current=zoom
    centerOn(target)
    pending.current=null
  },[zoom])
  function frame(target:Point,z:number){
    halt()
    if(z===zoom){
      level.current=z
      centerOn(target)
    }else pending.current=target
    scale(z)
  }
  function changeZoom(delta:number,cursor?:Point){
    const box=viewport.current
    if(!box)return
    follow.current=false
    const last=level.current,z=bounded(last+delta)
    if(last===z)return
    speed.current={x:0,y:0}
    const dx=cursor?cursor.x-box.clientWidth/2:0,dy=cursor?cursor.y-box.clientHeight/2:0
    // Vários eventos da roda podem chegar antes da pintura de um quadro.
    const old=pending.current||location()
    pending.current={x:old.x+dx*(1/last-1/z),y:old.y+dy*(1/last-1/z)}
    level.current=z
    scale(z)
  }
  const run=useRef(()=>{})
  useEffect(()=>{
    const el=viewport.current!
    const keys=new Set<string>()
    function extend(){
      if(!pending.current&&(el.scrollLeft<160||el.scrollLeft>15840||el.scrollTop<160||el.scrollTop>15840))
        centerOn(location())
    }
    el.addEventListener('scroll',extend,{passive:true})
    let tick=0,previous=0
    function animate(time:number){
      tick=0
      if(pointer.current)return
      const dt=Math.min(40,time-previous||16)
      previous=time
      const v=speed.current, factor=1-Math.exp(-dt/80)
      const x=Number(keys.has('d'))-Number(keys.has('a')),y=Number(keys.has('s'))-Number(keys.has('w'))
      const amount=rate.current*1.05/(Math.hypot(x,y)||1)
      v.x+=(amount*x-v.x)*factor
      v.y+=(amount*y-v.y)*factor
      if(Math.abs(v.x)+Math.abs(v.y)<.01 && !x && !y){previous=0;return}
      el.scrollBy(v.x*dt,v.y*dt)
      tick=requestAnimationFrame(animate)
    }
    run.current=()=>{if(!tick){previous=performance.now();tick=requestAnimationFrame(animate)}}
    function press(e:KeyboardEvent){
      if(e.altKey||e.ctrlKey||e.metaKey||!['w','a','s','d'].includes(e.key.toLowerCase())||
        (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable],audio,dialog dialog')||
        el.closest('dialog')?.querySelector('dialog[open]'))return
      e.preventDefault()
      keys.add(e.key.toLowerCase());follow.current=false;run.current()
    }
    function release(e:KeyboardEvent){keys.delete(e.key.toLowerCase())}
    function stop(){keys.clear();speed.current={x:0,y:0};pointer.current=null}
    function wheel(e:WheelEvent){
      if(!e.deltaY)return
      e.preventDefault()
      const r=el.getBoundingClientRect()
      changeZoom(level.current*(Math.exp(-Math.sign(e.deltaY)*.12*rate.current)-1),{x:e.clientX-r.left,y:e.clientY-r.top})
    }
    el.addEventListener('wheel',wheel,{passive:false})
    window.addEventListener('keydown',press);window.addEventListener('keyup',release);window.addEventListener('blur',stop)
    return ()=>{
      stop();cancelAnimationFrame(tick)
      el.removeEventListener('scroll',extend)
      el.removeEventListener('wheel',wheel);window.removeEventListener('keydown',press)
      window.removeEventListener('keyup',release);window.removeEventListener('blur',stop)
    }
  },[])
  function down(e:PointerEvent<HTMLDivElement>){
    if(e.pointerType!=='mouse'||(e.button!==1 && (e.button!==0||(e.target as HTMLElement).closest('button'))))return
    e.preventDefault()
    const el=e.currentTarget
    pointer.current={id:e.pointerId,start:{x:e.clientX,y:e.clientY},left:el.scrollLeft,top:el.scrollTop,time:performance.now()}
    speed.current={x:0,y:0}
    el.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const p=pointer.current
    if(!p||p.id!==e.pointerId)return
    follow.current=false
    const x=(p.start.x-e.clientX)*rate.current+p.left,y=(p.start.y-e.clientY)*rate.current+p.top
    const dt=Math.max(8,performance.now()-p.time)
    const velocity=(d:number)=>Math.max(-2,Math.min(2,d/dt))
    speed.current={x:velocity(x-e.currentTarget.scrollLeft),y:velocity(y-e.currentTarget.scrollTop)}
    p.time=performance.now();e.currentTarget.scrollTo(x,y)
  }
  function up(){
    const p=pointer.current
    pointer.current=null
    if(p&&performance.now()-p.time<60)run.current()
  }
  function configure(n:number){rate.current=n;adjust(n);try{localStorage.setItem(pref,String(n))}catch{/* Aba privada */}}
  function halt(){speed.current={x:0,y:0};pointer.current=null;pending.current=null}
  return {sensitivity,configure,down,move,up,changeZoom,halt,origin,centerOn,location,frame}
}

export function MiniMap({viewport,zoom,items,wires,go,origin,sigils}:{viewport:View;zoom:number;items:Clue[];wires:Thread[];go:(p:Point)=>void;origin:RefObject<Point>;sigils:import('./sigilModel').Sigil[]}){
  const box=useRef<SVGRectElement>(null)
  const pins=new Map(items.map(c=>[c.id,c]))
  const x=Math.min(0,...items.map(c=>c.x),...sigils.map(s=>s.x-s.size/2))-100
  const y=Math.min(0,...items.map(c=>c.y),...sigils.map(s=>s.y-s.size/2))-100
  const w=Math.max(3900,...items.map(c=>c.x+240),...sigils.map(s=>s.x+s.size/2))+100-x
  const h=Math.max(2700,...items.map(c=>c.y+200),...sigils.map(s=>s.y+s.size/2))+100-y
  useLayoutEffect(()=>{
    const el=viewport.current!,rect=box.current!
    let frame=0
    function draw(){
      frame=0
      const w=el.clientWidth/zoom,h=el.clientHeight/zoom
      rect.setAttribute('x',String(el.scrollLeft/zoom+origin.current.x-w/2));rect.setAttribute('y',String(el.scrollTop/zoom+origin.current.y-h/2))
      rect.setAttribute('width',String(w));rect.setAttribute('height',String(h))
    }
    const update=()=>{if(!frame)frame=requestAnimationFrame(draw)}
    const observer=new ResizeObserver(update)
    observer.observe(el);el.addEventListener('scroll',update);draw()
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();el.removeEventListener('scroll',update)}
  },[zoom])
  function jump(e:PointerEvent<SVGSVGElement>){
    const matrix=e.currentTarget.getScreenCTM()
    if(matrix)go(new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()))
  }
  return <svg className="studio-map" aria-label="Minimapa das evidências" viewBox={[x,y,w,h].join(' ')}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);jump(e)}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))jump(e)}}>
    {wires.map(t=>{
      const a=pins.get(t.a),b=pins.get(t.b)
      return a&&b?<line key={a.id+b.id} x1={a.x+110} y1={a.y+90} x2={b.x+110} y2={b.y+90} stroke={t.color} strokeWidth={30}/>:null
    })}
    {items.map(c=><rect key={c.id} x={c.x} y={c.y} width={220} height={180} rx={35} fill={c.visibility==='secret'?'#da948a':'#e6dbff'}/>)}
    {sigils.map(s=><circle key={s.id} cx={s.x} cy={s.y} r={s.size*.4} stroke="#e9dbff" strokeWidth="14" fill={s.color}/>)}
    <rect ref={box} fill="#ad86ff25" stroke="#c3aaff" strokeWidth="40"/>
  </svg>
}
