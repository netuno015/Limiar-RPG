import {memo,useLayoutEffect,useRef,useState,type CSSProperties,type PointerEvent} from 'react'
import type {Point,Save} from './muralApi'
import {glyphName,visibleArt,type Sigil,type ElementKey} from './sigilModel'
import './sigils.css'

function Motif({element,lines}:{element:ElementKey;lines:string[]}){
  return <g className="sigil-motes" strokeWidth="2" fill="currentColor">
    {Array.from({length:Math.min(7,lines.length)},(_,i)=>{
      const line=lines[Math.floor((i+.5)*lines.length/Math.min(7,lines.length))]!
      const [x,y]=line.slice(1).split(/[ Ch]/,2)
      return <g key={i} transform={`translate(${x} ${y})`}>
        <g style={{animationDelay:-i*.61+'s'}}>
          {element==='blood'?<path d="M0 0Q-1 10-3 15A3 3 0 1 0 3 15Q1 10 0 0"/>:
            element==='energy'?<path d="M-7 -12L1 -3L-3 -1L8 9L2 1L6 -1Z"/>:
            element==='knowledge'?<path fill="none" d={i%2?'M0 -7V7M-5 -5L0 0L5 -5':'M0 -8L5 0L0 8L-5 0ZM0 -8V8'}/>:
            <circle r={element==='fear'?19:3}/>}
        </g>
      </g>
    })}
  </g>
}

type Drawing=Pick<Sigil,'element'|'color'|'glow'|'fine'|'opacity'|'effects'|'speed'>
export function GlyphArt({lines,style:s,animate=true}:{lines:string[];style:Drawing;animate?:boolean}){
  const trace=useRef<SVGGElement>(null)
  const last=useRef<string[]>([])
  useLayoutEffect(()=>{
    const group=trace.current
    const prior=last.current
    last.current=lines
    if(!animate||!group||group.closest('[data-still="true"],[data-dim="true"]')||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const changed=lines.flatMap((p,i)=>prior[i]===p?[]:[i])
    const ms=Math.min(48,950/changed.length)*100/s.speed
    changed.forEach((i,n)=>{
      const path=group.children.item(i)
      path?.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:ms*2,delay:ms*n,fill:'backwards'})
    })
  },[lines,animate,s.speed])
  const black=parseInt(s.color.slice(1,3),16)+parseInt(s.color.slice(3,5),16)+parseInt(s.color.slice(5),16)<140
  return <svg viewBox="0 0 320 320" className="sigil-art" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth={s.fine?1.15:8} strokeLinejoin="round" strokeLinecap={s.fine?'butt':'round'}
    data-effect={s.effects?s.element:undefined} data-ink={black?'dark':'light'}
    style={{color:s.color,opacity:s.opacity/100,'--radiance':s.glow*.15+'px','--period':300/s.speed+'s'} as CSSProperties}>
    <g className="sigil-body">
      <g ref={trace} strokeDasharray={animate?'1 1':undefined}>
        {animate?lines.map((d,i)=><path key={i+d} pathLength="1" d={d}/>):<path d={lines.join('')}/>}
      </g>
      {s.effects&&s.element&&s.element!=='custom'&&lines.length>0&&<Motif element={s.element} lines={lines}/>}
    </g>
  </svg>
}

type Props={s:Sigil;enabled:boolean;zoom:number;save:Save}
const clamp=(x:number)=>Math.max(-1000000,Math.min(1000000,Math.round(x)))

const Placed=memo(function Placed({s,enabled,zoom,save}:Props){
  const [draft,move]=useState<Point>()
  const drag=useRef<{x:number;y:number;revision?:number}|undefined>(undefined)
  const movable=enabled&&s.config&&!s.config.locked
  function destination(e:PointerEvent){
    const start=drag.current!
    return {x:clamp(s.x+(e.clientX-start.x)/zoom),y:clamp(s.y+(e.clientY-start.y)/zoom)}
  }
  const push=(p:Point)=>{
    if(p.x!==s.x||p.y!==s.y)void save('sigil',{op:'move',id:s.id,revision:s.revision,...p})
  }
  if(!s.percent||!s.opacity)return null
  return <div className="sigil-placed" data-private="true" data-progress={s.percent}
    style={{left:draft?.x??s.x,top:draft?.y??s.y,width:s.size,height:s.size,transform:`translate(-50%,-50%) rotate(${s.angle}deg)`}}>
    <GlyphArt lines={visibleArt(s)} style={s}/>
    {movable&&<button className="sigil-grip" aria-label={'Mover símbolo · '+glyphName(s.config!.element)}
      title="Arraste ou use as setas para mover"
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary)return
        e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={x:e.clientX,y:e.clientY,revision:s.revision}
      }}
      onPointerMove={e=>{
        if(!drag.current)return
        e.stopPropagation();move(destination(e))
      }}
      onPointerUp={e=>{
        if(!drag.current)return
        e.stopPropagation()
        if(s.revision===drag.current.revision)push(destination(e))
        drag.current=undefined;move(undefined)
      }}
      onLostPointerCapture={()=>{drag.current=undefined;move(undefined)}}
      onKeyDown={e=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
        e.preventDefault();e.stopPropagation()
        const d=e.shiftKey?20:2
        push({x:clamp(s.x+(e.key==='ArrowLeft'?-d:e.key==='ArrowRight'?d:0)),y:clamp(s.y+(e.key==='ArrowUp'?-d:e.key==='ArrowDown'?d:0))})
      }}>✥</button>}
  </div>
})

export function SigilLayer({items=[],...props}:Omit<Props,'s'>&{items?:Sigil[]}){
  return items.map(s=><Placed key={s.id} s={s} {...props}/>)
}
