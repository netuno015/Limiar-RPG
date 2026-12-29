import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react'
import {readLight,type Board,type Scope,type UvMark} from './muralApi'
import './uv.css'

type Layers=Record<string,UvMark[]>
export function useLight(board:Pick<Board,'master'|'clues'>,scope:Scope,enabled:boolean){
  const [loaded,set]=useState<{key:string;layers:Layers}>()
  const [failed,fail]=useState(false),[attempt,retry]=useState(0)
  const stamps=board.clues.flatMap(c=>c.image?.uvKey&&c.visibility!=='archived'?[c.image.uvKey]:[]).sort().join(',')
  const key=enabled && !board.master && stamps ? [scope.p_campaign,scope.p_board,scope.p_viewer,stamps].join('/'):''
  useEffect(()=>{
    fail(false)
    set(undefined)
    if(!key)return
    const controller=new AbortController()
    void readLight(scope,controller.signal).then(layers=>{
      if(!controller.signal.aborted)set({key,layers})
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>controller.abort()
  },[key,scope,attempt])
  return {layers:loaded?.key===key?loaded.layers:undefined,failed,retry:()=>retry(a=>a+1)}
}

export function dimensionsUV(ratio:number){
  return {w:Math.max(1,Math.round(1000*Math.min(1,ratio))),h:Math.max(1,Math.round(1000*Math.min(1,1/ratio)))}
}

// Um plano local por imagem, sem alterar os bytes do arquivo original.
export function Ink({marks,ratio,preview=false,selected,thumbnail=false}:{marks:UvMark[];ratio:number;preview?:boolean;selected?:string;thumbnail?:boolean}){
  const ref=useRef<HTMLCanvasElement>(null)
  const {w,h}=dimensionsUV(ratio)
  const scale=thumbnail ? .5 : 1
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
  useLayoutEffect(()=>{
    const ctx=ref.current?.getContext('2d')
    if(!ctx)return
    ctx.setTransform(width/w,0,0,height/h,0,0)
    ctx.clearRect(0,0,w,h)
    ctx.lineCap='round'
    ctx.lineJoin='round'
    for(const m of marks){
      ctx.save()
      ctx.translate(m.x*w/10000,m.y*h/10000)
      ctx.rotate(m.angle*Math.PI/180)
      ctx.shadowColor=m.color
      ctx.strokeStyle=ctx.fillStyle=m.color
      ctx.shadowBlur=14*scale
      const text=m.kind==='text'
      if(text){
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.font='bold '+m.size+'px "Segoe UI",system-ui,sans-serif'
      }else{
        ctx.scale(m.size/100,m.size/100)
        ctx.lineWidth=m.width
        ctx.beginPath()
        for(const [x,y] of m.points)ctx.lineTo(x,y)
      }
      // Contorno para fundos claros, halo difuso, tinta e núcleo de luz.
      for(let pass=-1;pass<3;pass++){
        if(pass===-1){
          ctx.save()
          ctx.shadowBlur=0
          ctx.strokeStyle='#110728a6'
          ctx.lineWidth=text?4:ctx.lineWidth+4
        }
        if(pass===1)ctx.shadowBlur=5*scale
        if(pass===2){
          ctx.shadowBlur=0
          ctx.globalAlpha=.44
          ctx.fillStyle=ctx.strokeStyle='#fff'
          ctx.lineWidth*=.42
        }
        if(text){
          const lines=m.text.split('\n')
          lines.forEach((value,i)=>{
            const y=(i-(lines.length-1)/2)*m.size*1.16
            if(pass===-1)ctx.strokeText(value,0,y,w*.96)
            else ctx.fillText(value,0,y,w*.96)
          })
        }else ctx.stroke()
        if(pass===-1)ctx.restore()
      }
      if(selected===m.id && preview){
        ctx.restore()
        ctx.save()
        ctx.beginPath()
        ctx.arc(m.x*w/10000,m.y*h/10000,13,0,Math.PI*2)
        ctx.strokeStyle='#251434'
        ctx.lineWidth=6
        ctx.stroke()
        ctx.strokeStyle='white'
        ctx.lineWidth=2
        ctx.stroke()
      }
      ctx.restore()
    }
  },[marks,w,h,width,height,scale,selected,preview])
  return <canvas aria-hidden="true" ref={ref} width={width} height={height} className={preview?'uv-ink':'uv-ink uv-masked'}/>
}

const preference='limiar.mural.uv.focus'
export function useFocusSize(){
  const [radius,set]=useState(()=>{
    try{return Math.max(36,Math.min(220,Number(localStorage.getItem(preference))||96))}catch{return 96}
  })
  useEffect(()=>{
    const update=(e:Event)=>set((e as CustomEvent<number>).detail)
    window.addEventListener(preference,update)
    return ()=>window.removeEventListener(preference,update)
  },[])
  function resize(n:number){
    window.dispatchEvent(new CustomEvent(preference,{detail:n}))
    try{localStorage.setItem(preference,String(n))}catch{/* navegação restrita */}
  }
  return {radius,resize}
}

export function FocusSize({radius,resize}:{radius:number;resize:(n:number)=>void}){
  return <label className="uv-focus">Foco
    <input aria-label="Tamanho do foco UV" type="range" min={36} max={220} value={radius} onChange={e=>resize(e.target.valueAsNumber)}/>
    <output>{radius}px</output>
  </label>
}

// O foco move apenas as máscaras já visíveis. Não reconstrói o mural nem
// transmite o percurso do cursor. Também acompanha rolagem e zoom da câmera.
export function Beam({target,radius}:{target:RefObject<HTMLDivElement|null>;radius:number}){
  const glow=useRef<HTMLDivElement>(null)
  const redraw=useRef<()=>void>(()=>{})
  const size=useRef(radius)
  useLayoutEffect(()=>{size.current=radius;redraw.current()},[radius])
  useEffect(()=>{
    const area=target.current,spot=glow.current
    if(!area||!spot)return
    let frame=0,lit=false,x=0,y=0
    const surfaces=new Set<HTMLCanvasElement>()
    const paint=()=>{
      frame=0
      const box=area.getBoundingClientRect()
      const scale=box.width/area.offsetWidth || 1
      const r=size.current
      const active=lit&&x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom
      const updates:Array<()=>void>=[]
      for(const canvas of surfaces){
        const rect=canvas.getBoundingClientRect()
        if(!active || !rect.width || x<rect.left-r*scale || x>rect.right+r*scale ||
            y<rect.top-r*scale || y>rect.bottom+r*scale){
          if(canvas.style.opacity==='1')updates.push(()=>{canvas.style.opacity='0'})
          continue
        }
        // Inverte a rotação em torno do centro, incluindo a inclinação
        // da fotografia e a escala do perfil.
        const parent=canvas.closest('.mural-pin,.uv-rotor')
        const transform=parent?getComputedStyle(parent).transform:'none'
        const m=transform==='none'?null:new DOMMatrixReadOnly(transform)
        const angle=m?Math.atan2(m.b,m.a):0
        const c=Math.cos(angle),s=Math.sin(angle)
        const w=canvas.offsetWidth,h=canvas.offsetHeight
        const factor=rect.width/(Math.abs(c)*w+Math.abs(s)*h)
        const dx=x-rect.left-rect.width/2,dy=y-rect.top-rect.height/2
        const left=w/2+(dx*c+dy*s)/factor,top=h/2+(dy*c-dx*s)/factor
        updates.push(()=>{
          canvas.style.setProperty('--spot',left+'px '+top+'px')
          canvas.style.setProperty('--radius',r*scale/factor+'px')
          canvas.style.opacity='1'
        })
      }
      spot.style.transform='translate3d('+((x-box.left)/scale-r)+'px,'+((y-box.top)/scale-r)+'px,0)'
      spot.style.opacity=active?'1':'0'
      updates.forEach(change=>change())
    }
    function queue(){if(!frame)frame=requestAnimationFrame(paint)}
    redraw.current=queue
    function scan(){
      surfaces.clear()
      area!.querySelectorAll<HTMLCanvasElement>('canvas.uv-masked').forEach(c=>surfaces.add(c))
      queue()
    }
    const observer=new MutationObserver(scan)
    observer.observe(area,{childList:true,subtree:true})
    const resize=new ResizeObserver(queue)
    resize.observe(area)
    function point(event:PointerEvent){
      if(!event.isPrimary||event.button===1)return
      x=event.clientX;y=event.clientY;lit=true;queue()
    }
    function off(){lit=false;queue()}
    function end(event:PointerEvent){if(event.pointerType!=='mouse')off()}
    scan()
    area.addEventListener('pointermove',point)
    area.addEventListener('pointerdown',point)
    area.addEventListener('pointerleave',off)
    area.addEventListener('pointercancel',off)
    area.addEventListener('pointerup',end)
    area.addEventListener('scroll',queue,{passive:true})
    window.addEventListener('blur',off)
    return ()=>{
      observer.disconnect();resize.disconnect();cancelAnimationFrame(frame)
      area.removeEventListener('pointermove',point)
      area.removeEventListener('pointerdown',point)
      area.removeEventListener('pointerleave',off)
      area.removeEventListener('pointercancel',off)
      area.removeEventListener('pointerup',end)
      area.removeEventListener('scroll',queue)
      window.removeEventListener('blur',off)
      redraw.current=()=>{}
    }
  },[target])
  useLayoutEffect(()=>{redraw.current()})
  return <div aria-hidden="true" className="uv-shade"><div ref={glow} className="uv-beam" style={{width:radius*2,height:radius*2}}/></div>
}
