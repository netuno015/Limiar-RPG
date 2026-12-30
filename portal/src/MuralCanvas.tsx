import { memo, useEffect, useRef, useState, type PointerEvent, type CSSProperties } from 'react'
import { MiniMap, useCamera } from './MuralCamera'
import { SigilLayer } from './SigilLayer'
import { ApparitionLayer,useActive,usePreference } from './Manifestations'
import { LivePointers } from './LivePointers'
import { stamps } from './CaseFiles'
import { draw as trace, hit, tools, WireNote,type Tool } from './Drawing'
import { Icon, Modal } from './UI'
import { media, kinds, states, stateIcons, symbols, defaultTack, type Board, type Clue, type Point, type Scope, type Save, type UvMark } from './muralApi'
const coord=(n:number)=>Math.min(1000000,Math.max(-1000000,Math.round(n)))
import { Beam, FocusSize, Ink, useFocusSize, useLight } from './Ultraviolet'
import { useSurfaceSounds } from './surfaceSounds'

// Limita as transferências simultâneas ao enquadrar dezenas de anexos.
const queue:Array<()=>void>=[]
let loading=0
async function thumbnailFile(scope:Scope,clue:Clue,signal:AbortSignal){
  if(signal.aborted)throw new DOMException('Cancelado','AbortError')
  if(loading>=5)await new Promise<void>((resolve,reject)=>{
    const resume=()=>{signal.removeEventListener('abort',cancel);resolve()}
    function cancel(){
      const index=queue.indexOf(resume)
      if(index!==-1)queue.splice(index,1)
      reject(new DOMException('Cancelado','AbortError'))
    }
    queue.push(resume)
    signal.addEventListener('abort',cancel,{once:true})
  })
  else loading++
  try{
    if(signal.aborted)throw new DOMException('Cancelado','AbortError')
    return await media(scope,clue,signal)
  }finally{
    const next=queue.shift()
    if(next)next()
    else loading--
  }
}
export function Evidence({scope,clue,thumbnail=false,onAspect,marks,volume=1}:{scope:Scope;clue:Clue;thumbnail?:boolean;onAspect?:(ratio:number)=>void;marks?:UvMark[];volume?:number}) {
  const [ratio,setRatio]=useState(0)
  const [url,set]=useState(''), [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const box=useRef<HTMLDivElement>(null)
  const [visible,show]=useState(!thumbnail)
  useEffect(()=>{
    if(!thumbnail || !box.current)return
    if(typeof IntersectionObserver==='undefined'){show(true);return}
    const observer=new IntersectionObserver(([item])=>show(!!item?.isIntersecting),{rootMargin:'160px'})
    observer.observe(box.current)
    return ()=>observer.disconnect()
  },[thumbnail])
  useEffect(()=>{
    set('')
    fail(false)
    if(!visible || !clue.file_id)return
    const controller=new AbortController()
    let resource=''
    void (thumbnail?thumbnailFile:media)(scope,clue,controller.signal).then(blob=>{
      if(controller.signal.aborted)return
      resource=URL.createObjectURL(blob)
      set(resource)
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();if(resource)URL.revokeObjectURL(resource)}
  },[visible,scope.p_campaign,scope.p_board,scope.p_viewer,clue.id,clue.file_id,clue.mime,clue.kind,thumbnail,attempt])
  useEffect(()=>{
    if(!failed || !visible)return
    const reload=()=>retry(n=>n+1)
    window.addEventListener('online',reload)
    return ()=>window.removeEventListener('online',reload)
  },[failed,visible])
  return <div ref={box} className={thumbnail?'mural-thumb':'mural-file'} data-uv={!!clue.image?.uvKey}>
    {failed?<><small>Arquivo indisponível</small>{!thumbnail && <button type="button" onClick={()=>retry(n=>n+1)}>Tentar novamente</button>}</>:!url?<small>Carregando…</small>:
      clue.kind==='audio'?<audio preload="metadata" aria-label={clue.title} controls src={url} onLoadedMetadata={e=>{e.currentTarget.volume=volume}} onError={()=>fail(true)}/>:
      clue.mime?.startsWith('video/')?<video src={url} playsInline preload="metadata" controls={!thumbnail} style={{maxWidth:'100%',maxHeight:'52vh'}}/>:
      clue.mime==='application/pdf'?<>
        <a className="button" target="_blank" rel="noopener noreferrer" href={url}>Abrir PDF ampliado <Icon name="arrow"/></a>
        <a download="documento.pdf" href={url}>Baixar PDF</a>
      </>:thumbnail?<><img alt="" decoding="async" src={url} draggable={false} onError={()=>fail(true)}
        onLoad={({currentTarget:img})=>{
          const aspect=img.naturalWidth/img.naturalHeight
          setRatio(aspect);onAspect?.(aspect)
        }}/>
        {!!marks?.length&&!!ratio&&<Ink thumbnail marks={marks} ratio={ratio}/>}</>:
        <Examine key={url} url={url} scope={scope} clue={clue} name={clue.title} failed={()=>fail(true)}/>}
  </div>
}

function Examine({url,name,failed,scope,clue}:{url:string;name:string;failed:()=>void;scope:Scope;clue:Clue}){
  const [zoom,scale]=useState(1),[turn,rotate]=useState(0),[ratio,resize]=useState(1)
  const [marking,highlight]=useState(false),[pins,place]=useState<Point[]>([])
  const sideways=turn%2===1
  const [lamp,light]=useState(false)
  const photo=useRef<HTMLDivElement>(null)
  const focus=useFocusSize()
  const layer=useLight({master:!!clue.image?.marks,clues:[clue]},scope,lamp)
  const marks=clue.image?.marks||layer.layers?.[clue.image?.uvKey||'']
  useEffect(()=>{
    const toggle=(e:KeyboardEvent)=>{
      if(!shortcut(e)||!photo.current?.closest('dialog')?.contains(e.target as Node))return
      e.preventDefault();highlight(false);light(on=>!on)
    }
    window.addEventListener('keydown',toggle)
    return ()=>window.removeEventListener('keydown',toggle)
  },[])
  return <>
    <div className="mural-buttons">
      <button aria-label="Reduzir imagem" disabled={zoom<=.5} onClick={()=>scale(z=>z-.25)}><Icon name="minus"/></button>
      <button aria-label="Tamanho inicial" onClick={()=>scale(1)}>{Math.round(zoom*100)}%</button>
      <button aria-label="Ampliar imagem" disabled={zoom>=5} onClick={()=>scale(z=>z+.25)}><Icon name="plus"/></button>
      <button onClick={()=>rotate(n=>(n+1)%4)}>Girar 90°</button>
      <button aria-pressed={marking} onClick={()=>{light(false);highlight(v=>!v)}}>Destacar detalhe</button>
      <button aria-pressed={lamp} aria-keyshortcuts="U" onClick={()=>{highlight(false);light(v=>!v)}}>Lanterna UV da imagem</button>
      {!!pins.length && <button onClick={()=>place(list=>list.slice(0,-1))}>Desfazer destaque</button>}
    </div>
    {marking && <small>Toque na imagem para marcar. Os destaques ficam só nesta visualização.</small>}
    {lamp&&<FocusSize {...focus}/>}
    {lamp&&layer.failed&&<button onClick={layer.retry}>Tentar carregar tinta novamente</button>}
    <div className="uv-examine">
    <div className={'mural-photo'+(lamp?' uv-on':'')} ref={photo}>
      <div className="case-frame" style={{width:100*zoom+'%',aspectRatio:sideways?1/ratio:ratio}}>
        <div className="uv-rotor" style={{width:sideways?100*ratio+'%':'100%',transform:'translate(-50%,-50%) rotate('+turn*90+'deg)'}}>
          <img alt={name} src={url} draggable={false} style={{cursor:marking?'crosshair':'auto'}} onError={failed}
            onLoad={e=>resize(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
            onClick={e=>{
              if(!marking)return
              const box=e.currentTarget.getBoundingClientRect()
              let x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
              for(let i=0;i<turn;i++)[x,y]=[y,1-x]
              place(list=>[...list.slice(-39),{x,y}])
            }}/>
          {lamp&&!!marks?.length&&<Ink marks={marks} ratio={ratio}/>}
          {pins.map(({x,y},i)=><i aria-hidden="true" key={i} style={{left:100*x+'%',top:100*y+'%'}}/>)}
        </div>
      </div>
    </div>
    {lamp&&<Beam target={photo} radius={focus.radius}/>}
    </div>
  </>
}

const shortcut=(e:KeyboardEvent)=>!e.isComposing&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&
  e.key.toLowerCase()==='u'&&!(e.target as HTMLElement)?.closest?.('input:not([type=range]),textarea,select,[contenteditable],audio')
const Thumbnail=memo(Evidence,(a,b)=>a.scope===b.scope && a.clue.id===b.clue.id && a.clue.file_id===b.clue.file_id &&
  a.clue.mime===b.clue.mime && a.clue.image?.uvKey===b.clue.image?.uvKey && a.marks===b.marks)
type Drag = {item:Clue;start:Point;ratio:number;point:Point;moved:boolean}
const center=(p:Point)=>({x:p.x+110,y:p.y+90})
// A troca de estilo mantém o centro fixo. O alfinete pode deslocar a âncora dos fios.
function dimensions(item:Clue,ratios:Record<string,number>){
  if(!item.image?.free)return {width:220,height:180}
  const r=ratios[item.file_id!]||1
  return {width:item.image.size*Math.min(1,r),height:item.image.size*Math.min(1,1/r)}
}
function bounds(items:Clue[],ratios:Record<string,number>,sigils:Board['sigils']=[]){
  const boxes=items.map(item=>{
    const {width,height}=dimensions(item,ratios)
    const angle=(item.image?.free?item.image.angle:item.angle||0)*Math.PI/180
    const f=item.image?.free?1:(item.scale||100)/100
    const c=Math.abs(Math.cos(angle))*f,s=Math.abs(Math.sin(angle))*f
    return {...center(item),dx:(c*width+s*height)/2,dy:(s*width+c*height)/2}
  })
  for(const s of sigils){
    const a=s.angle*Math.PI/180,d=s.size*(Math.abs(Math.sin(a))+Math.abs(Math.cos(a)))/2
    boxes.push({x:s.x,y:s.y,dx:d,dy:d})
  }
  const left=Math.min(...boxes.map(c=>c.x-c.dx)),top=Math.min(...boxes.map(c=>c.y-c.dy))
  const width=Math.max(...boxes.map(c=>c.x+c.dx))-left,height=Math.max(...boxes.map(c=>c.y+c.dy))-top
  return {width,height,x:left+width/2,y:top+height/2}
}
function wire(a:Point,b:Point){
  return `M${a.x},${a.y} Q${(a.x+b.x)/2},${(a.y+b.y)/2+Math.min(52,Math.abs(a.x-b.x)*.08)} ${b.x},${b.y}`
}

export function MuralCanvas({board,scope,selected,choose,save,busy,add,focus,full,expandView,contributions=[],cameraTarget}:
  {board:Board;scope:Scope;selected?:string;choose:(id:string)=>void;save:Save;busy:boolean;add:()=>void;focus?:Point&{id?:string};full:boolean;expandView:()=>void;contributions?:import('./investigationApi').Entry[];cameraTarget:{current:()=>Point|undefined}}) {
  const viewport=useRef<HTMLDivElement>(null), plane=useRef<HTMLDivElement>(null)
  const drag=useRef<Drag|null>(null), ignoreClick=useRef(false)
  const [moving,move]=useState<(Point & {id:string})|null>(null)
  const [ratios,measure]=useState<Record<string,number>>({})
  const [zoom,scale]=useState(1), [enlarge,expand]=useState('')
  const active=board.clues.filter(c=>c.visibility!=='archived')
  const sigils=board.sigils?.filter(s=>s.percent>0&&s.opacity>0)||[]
  const favorites=new Set(contributions.filter(i=>i.kind==='favorite').map(i=>i.refs[0]))
  const [map,toggleMap]=useState(false),[options,toggle]=useState(false)
  const [multi,pickMany]=useState(false),[picked,pick]=useState<string[]>([])
  const [drawing,draw]=useState(false),[color,tint]=useState('#ff6a79'),[weight,thicken]=useState(6)
  const [lamp,light]=useState(false)
  const focusSize=useFocusSize()
  const [tool,useTool]=useState<Tool>('pen')
  const [cursors,share]=useState(false)
  const [dim,dimLight]=usePreference('dim'),[still,reduce]=usePreference('still')
  const activeEvents=useActive(board.master?undefined:board.events)
  const [dismissed,dismiss]=useState<string[]>([])
  const events=activeEvents.filter(e=>!dismissed.includes(e.id))
  const lighting=board.ambient||0
  const layer=useLight(board,scope,lamp)
  const model=board.surface?.model||'normal'
  const sounds=useSurfaceSounds(model)
  function toggleLamp(){
    if(drag.current||points.current.length)return
    draw(false);pickMany(false);pick([]);toggle(false);light(on=>!on)
  }
  useEffect(()=>{
    function press(e:KeyboardEvent){
      if(!shortcut(e)||viewport.current?.closest('dialog')?.querySelector('dialog[open]'))return
      e.preventDefault();toggleLamp()
    }
    window.addEventListener('keydown',press)
    return ()=>window.removeEventListener('keydown',press)
  },[])
  const traceRef=useRef<SVGPathElement>(null)
  const points=useRef<number[][]>([])
  const selectedItems=board.master?active.filter(c=>picked.includes(c.id)):[]
  function pack(item:Clue){
    if(!board.master)return [item]
    const root=picked.includes(item.id)?selectedItems:[item]
    const bundles=new Set(root.flatMap(c=>c.bundle?[c.bundle]:[]))
    return active.filter(c=>root.includes(c)||c.bundle&&bundles.has(c.bundle))
  }
  function shifted(item:Clue,target:Point){
    const set=pack(item)
    const dx=Math.min(...set.map(c=>1000000-c.x),Math.max(...set.map(c=>-1000000-c.x),target.x-item.x))
    const dy=Math.min(...set.map(c=>1000000-c.y),Math.max(...set.map(c=>-1000000-c.y),target.y-item.y))
    return set.map(c=>({id:c.id,x:c.x+dx,y:c.y+dy}))
  }
  const positions=new Map<string,Point>(active.map(c=>[c.id,c]))
  const current=active.find(c=>c.id===moving?.id)
  if(moving&&current)for(const point of shifted(current,moving))positions.set(point.id,point)
  const anchors=new Map(active.map(c=>{
    const p=center(positions.get(c.id)!),pin=c.image?.pin||defaultTack
    if(!c.image?.free||!pin.shown||!pin.anchor)return [c.id,p] as const
    const angle=c.image.angle*Math.PI/180
    const offset=dimensions(c,ratios).height/2
    return [c.id,{x:p.x+Math.sin(angle)*offset,y:p.y-Math.cos(angle)*offset}] as const
  }))
  // O corpo da imagem pode cobrir o barbante que chega pelo lado oposto.
  // Repita apenas o trecho dentro dela, abaixo da cabeça do alfinete.
  const attached=new Map<string,string[]>()
  function attach(a:string,b:string,key:string){
    for(const id of [a,b]){
      const list=attached.get(id)||[]
      list.push(key)
      attached.set(id,list)
    }
  }
  for(const t of contributions)if(t.kind==='thread'&&t.color&&anchors.has(t.refs[0]!)&&anchors.has(t.refs[1]!))
    attach(t.refs[0]!,t.refs[1]!,'thread-'+t.id)
  for(const t of board.threads)if(anchors.has(t.a)&&anchors.has(t.b))attach(t.a,t.b,'wire-'+t.a+t.b)
  function layout(data:Record<string,unknown>){
    void save('layout',{items:selectedItems.map(c=>({id:c.id,...data}))}).then(ok=>{if(ok){pick([]);pickMany(false)}})
  }
  const preview=active.find(c=>c.id===enlarge)
  const follow=useRef(true)
  const camera=useCamera(viewport,zoom,scale,follow)
  useEffect(()=>{
    cameraTarget.current=()=>follow.current||!viewport.current?undefined:camera.location()
    return ()=>{cameraTarget.current=()=>undefined}
  },[cameraTarget])
  function jump(target:Point){
    follow.current=false
    camera.halt()
    camera.centerOn(target)
  }
  function fit(){
    const box=viewport.current
    if(!box || !active.length&&!sigils.length)return
    camera.halt()
    const {width,height,x,y}=bounds(active,ratios,sigils)
    const z=Math.max(.0001,Math.min(1,(box.clientWidth-40)/width,(box.clientHeight-96)/height))
    camera.frame({x,y},z)
  }
  // O espectador acompanha o enquadramento até navegar por conta própria.
  const signature=active.map(c=>[c.id,c.x,c.y,c.scale,c.angle,c.image?.revision,ratios[c.file_id!]].join(',')).join('|')
    +'#'+sigils.map(s=>[s.id,s.x,s.y,s.size,s.angle].join(',')).join('|')
  useEffect(()=>{
    if(!active.length&&!sigils.length){follow.current=true;return}
    if(follow.current && !selected && !focus)fit()
  },[signature,selected,focus])
  useEffect(()=>{
    const item=selected?active.find(c=>c.id===selected):focus
    const el=viewport.current
    if(!item || !el || !active.length)return
    camera.halt()
    if((!selected && item.id) || (selected && focus?.id===selected && zoom<.35)){
      const card=active.find(a=>a.id===item.id)
      if(!card)return
      const size=bounds([card],ratios)
      const z=Math.max(.1,Math.min(1.4,(el.clientWidth-40)/size.width,(el.clientHeight-110)/size.height))
      follow.current=false
      camera.frame(size,z)
      return
    }
    // A abertura do painel estreita a mesa. Mantenha a seleção e os fios em
    // vista sem desfazer o zoom escolhido pelo participante.
    const area=bounds(active,ratios)
    const target=area.width*zoom<=el.clientWidth-40 && area.height*zoom<=el.clientHeight-96 ? area : center(item)
    camera.centerOn(target)
  },[focus,selected])
  const fixedGroups=new Set(active.flatMap(c=>c.bundle&&c.fixed?[c.bundle]:[]))
  const blocked=(c:Clue)=>c.fixed||!!(c.bundle&&fixedGroups.has(c.bundle))
  const blockedSelection=selectedItems.some(blocked)
  const movable=(item:Clue)=>!lamp && !full && !drawing && (board.master||!!item.image?.editable) && !blocked(item) &&
    !(blockedSelection&&picked.includes(item.id))
  function movePin(item:Clue,{x,y}:Point){
    sounds.tap()
    if(board.master)return save('layout',{items:shifted(item,{x,y})})
    return save('arrange',{id:item.id,revision:item.image?.revision,x,y})
  }
  function start(e:PointerEvent<HTMLButtonElement>,item:Clue){
    ignoreClick.current=false
    if(!movable(item) || busy || !e.isPrimary || e.button!==0 || !plane.current)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={item,start:{x:e.clientX,y:e.clientY},point:item,moved:false,ratio:plane.current.getBoundingClientRect().width/4100}
  }
  function slide(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current
    if(!d || !e.currentTarget.hasPointerCapture(e.pointerId))return
    const x=e.clientX-d.start.x,y=e.clientY-d.start.y
    if(Math.hypot(x,y)<5 && !d.moved)return
    follow.current=false
    d.moved=true
    d.point={x:coord(d.item.x+x/d.ratio),y:coord(d.item.y+y/d.ratio)}
    move({...d.point,id:d.item.id})
  }
  function stop(cancel=false){
    const d=drag.current
    drag.current=null
    if(!d?.moved || cancel){move(null);return}
    ignoreClick.current=true
    void movePin(d.item,d.point).finally(()=>move(null))
  }
  function mark(e:PointerEvent<HTMLDivElement>){
    const r=plane.current!.getBoundingClientRect()
    const x=coord((e.clientX-r.left)/zoom),y=coord((e.clientY-r.top)/zoom)
    if(tool==='eraser'){
      const line=board.drawings?.slice().reverse().find(l=>hit(l,x,y,9/zoom))
      if(line)void save('erase',{id:line.id})
      return
    }
    const last=points.current.at(-1)
    if(tool==='pen'&&last && (points.current.length>=512 || Math.hypot(last[0]!-x,last[1]!-y)<2))return
    if(!points.current.length)anchor.current=[x,y]
    points.current=trace(tool,tool==='pen'||!points.current.length?points.current:[anchor.current],x,y)
    if(!painting.current)painting.current=requestAnimationFrame(()=>{
      painting.current=0
      if(points.current.length)traceRef.current?.setAttribute('d','M'+points.current.join(' L'))
    })
  }
  function release(){
    cancelAnimationFrame(painting.current)
    painting.current=0
    points.current=[]
    traceRef.current?.removeAttribute('d')
    camera.up()
  }
  const painting=useRef(0)
  const anchor=useRef<number[]>([])
  useEffect(()=>()=>cancelAnimationFrame(painting.current),[])
  const pen=board.master && drawing && !full
  return <div className="mural-stage" data-surface={model} data-dim={dim} data-still={still}>
    <div className={'mural-viewport'+(pen?' inking':lamp?' uv-on':'')} ref={viewport} tabIndex={0} aria-label="Área de investigação"
      onTouchMove={()=>{follow.current=false}}
      onPointerDown={e=>{
        if(lamp&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);return}
        if(pen && e.button===0 && !busy){
          sounds.tap()
          points.current=[];e.currentTarget.setPointerCapture(e.pointerId);mark(e)
        }else camera.down(e)
      }}
      onPointerMove={e=>{if(pen&&points.current.length)mark(e);else camera.move(e)}}
      onPointerUp={e=>{
        if(pen&&points.current.length)mark(e)
        if(pen&&points.current.length>1)void save('ink',{id:crypto.randomUUID(),color,weight,points:points.current})
        release()
      }}
      onPointerCancel={release}>
      <div className="mural-world" style={{width:'calc(100% + 16000px)',height:'calc(100% + 16000px)'}}>
        <div className="mural-plane" ref={plane} style={{left:'var(--plane-x)',top:'var(--plane-y)',transform:'scale('+zoom+')'}}>
          <svg className="mural-wires" aria-hidden="true" width="4100" height="2900">
            {contributions.map(t=>{
              if(t.kind!=='thread'||!t.color)return null
              const a=anchors.get(t.refs[0]!),b=anchors.get(t.refs[1]!)
              if(!a||!b)return null
              return <path key={t.id} id={'thread-'+t.id} d={wire(a,b)} fill="none" stroke={t.color} strokeWidth={4} strokeDasharray="10 4"><title>{t.body}</title></path>
            })}
            {board.threads.map(t=>{
              const a=anchors.get(t.a),b=anchors.get(t.b)
              if(!a || !b)return null
              return <g key={t.a+t.b}><path id={'wire-'+t.a+t.b} d={wire(a,b)} fill="none" stroke={t.color} strokeWidth={t.weight||4} strokeLinecap="round" strokeDasharray={t.pattern==='dash'?'16 12':t.pattern==='dot'?'1 '+((t.weight||4)*2+4):undefined}/>
                <WireNote a={a} b={b} t={t}/></g>
            })}
          </svg>
          {active.map(item=>{
            const p=positions.get(item.id)!
            const loose=item.image?.free
            const tack=item.image?.pin||defaultTack
            const pos=loose?center(p):p
            const bounds=dimensions(item,ratios)
            const haunt=events.find(e=>e.target===item.id&&e.kind!=='audio')
            return <button key={item.id} data-clue={item.id} data-movable={movable(item)} className={'mural-pin '+(loose?'loose':item.kind)}
              data-aged={!!item.aged} data-haunted={haunt?.kind} data-angled={!loose&&item.angle!=null}
              data-private={item.visibility!=='revealed'||!!item.protected||!!item.masks?.length}
              style={{left:pos.x,top:pos.y,...bounds,zIndex:51+(item.image?.layer??item.layer??0),
                scale:loose?undefined:(item.scale||100)/100,'--force':(dim?.22:1)*(haunt?.strength||0)/100,
                '--tilt':(loose?item.image!.angle:item.angle??((item.id.charCodeAt(0)%5)-2)*.7)+'deg'} as CSSProperties}
              aria-pressed={selected===item.id||picked.includes(item.id)} data-picked={board.master && picked.includes(item.id)} aria-label={item.title+(board.master?' · '+states[item.visibility]:'')}
              onPointerDown={e=>start(e,item)} onPointerMove={slide} onPointerUp={()=>stop()} onPointerCancel={()=>stop(true)}
              onKeyDown={e=>{
                if(!movable(item) || busy || !['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key))return
                e.preventDefault()
                const step=e.shiftKey?60:10
                void movePin(item,{x:coord(item.x+step*(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))),
                  y:coord(item.y+step*(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')))})
              }}
              onClick={e=>{
                if(lamp)return
                if(!ignoreClick.current||e.detail===0){
                  sounds.tap()
                  if(!full&&board.master&&(multi||e.shiftKey||e.ctrlKey||e.metaKey)){
                    pickMany(true);pick(list=>list.includes(item.id)?list.filter(k=>k!==item.id):[...list,item.id])
                  }else choose(item.id)
                }
                ignoreClick.current=false
              }}
              onDoubleClick={()=>{if(item.file_id)expand(item.id)}}>
              {!loose && <span className="mural-tag"><Icon name={symbols[item.kind]}/>{kinds[item.kind]}
                {board.master && <span data-state={item.visibility}><Icon name={stateIcons[item.visibility]}/>{states[item.visibility]}</span>}</span>}
              {item.mime?.startsWith('image/')?<Thumbnail key={item.file_id} scope={scope} clue={item} thumbnail
                marks={lamp?(item.image?.marks||layer.layers?.[item.image?.uvKey||'']):undefined}
                onAspect={ratio=>measure(old=>old[item.file_id!]===ratio?old:{...old,[item.file_id!]:ratio})}/>:
                item.kind==='audio'?<span className="mural-wave">{Array.from({length:40},(_,i)=><i key={i} style={{height:(12+Math.abs(Math.sin(i*2.1)*Math.cos(i*.24))*80)+'%'}}/>)}</span>:
                <span className="mural-fragment">{item.body || (item.mime?'Documento em PDF':'')}</span>}
              {loose&&tack.shown&&tack.anchor&&attached.has(item.id)&&<svg aria-hidden="true" className="uv-pin-wire">
                <g transform={`translate(${bounds.width/2} ${bounds.height/2}) rotate(${-item.image!.angle}) translate(${-pos.x} ${-pos.y})`}>
                  {attached.get(item.id)!.map(id=><use key={id} href={'#'+id}/>)}
                </g>
              </svg>}
              {loose&&tack.shown&&<span aria-hidden="true" className="uv-tack" style={{'--tack':tack.color} as CSSProperties}/>}
              {!loose && item.tag&&<span className="studio-pin-tag">{item.tag}</span>}
              {item.stamp&&<span className="case-stamp" data-seal={item.stamp}>{stamps[item.stamp]}</span>}
              {!loose && <strong>{(item.sealed||item.fixed)&&<Icon name="lock"/>}{favorites.has(item.id)&&<span aria-label="Favorita">★ </span>}{item.title}</strong>}
            </button>
          })}
          <SigilLayer items={sigils} zoom={zoom} save={save} enabled={board.master&&!busy&&!lamp&&!pen&&!multi}/>
          <svg className="studio-ink" aria-hidden="true" width="4100" height="2900" style={{overflow:'visible'}}>
            {board.drawings?.map(line=><polyline key={line.id} stroke={line.color} strokeWidth={line.weight} points={line.points.join(' ')}/>)}
            <path ref={traceRef} stroke={color} strokeWidth={weight}/>
          </svg>
          {cursors&&board.published&&!scope.p_viewer&&!lamp&&!pen&&<LivePointers scope={scope} plane={plane} still={still}/>}
        </div>
      </div>
    </div>
    {model!=='normal'&&<div className="surface-shade" aria-hidden="true"/>}
    {!!lighting&&<div aria-hidden="true" className="case-night" style={{opacity:(dim?Math.min(20,lighting):lighting)/100}}/>}
    {lamp&&<Beam target={viewport} radius={focusSize.radius}/>}
    <ApparitionLayer events={events} board={board} scope={scope} dim={dim} still={still}
      dismiss={id=>dismiss(old=>[...old.slice(-5),id])} focus={id=>{const c=active.find(c=>c.id===id);if(c)jump(center(c))}}/>
    {!active.length&&!sigils.length&&!pen&&!board.drawings?.length&&!events.length && <div className="mural-blank"><Icon name="thread"/>
      <h3>{board.master?'Comece com uma pista':'Nenhuma pista revelada'}</h3>
      <p>{board.master?'Arraste as evidências pelo mural e ligue as que têm algo em comum.':'As próximas descobertas aparecerão aqui durante a sessão.'}</p>
      {board.master && <button onClick={add}>Adicionar pista</button>}</div>}
    {!full&&<div className="studio-dock">
      <div className="studio-row">
        <button aria-label="Câmera e ferramentas" title="Câmera e ferramentas" aria-expanded={options} onClick={()=>toggle(!options)}><Icon name="sliders"/></button>
        <button aria-pressed={map} onClick={()=>toggleMap(!map)}>Minimapa</button>
        <button onClick={expandView}>Tela cheia</button>
      </div>
      {(options||multi||pen)&&<div className="studio-pop">
        {options&&<>
          <label>Sensibilidade · {camera.sensitivity.toFixed(1)}×
          <input type="range" min=".5" max="3" step=".1" value={camera.sensitivity} onChange={e=>camera.configure(e.target.valueAsNumber)}/></label>
          <small>Use WASD ou arraste com o botão central. A roda aproxima o ponto sob o cursor.</small>
          <label className="mural-check surface-audio">
            <input type="checkbox" checked={sounds.enabled} onChange={sounds.toggle}/>Sons do mural
          </label>
          {sounds.error&&<small role="status">O navegador não conseguiu reproduzir os sons.</small>}
          {board.published&&!scope.p_viewer&&<label className="mural-check surface-audio"><input type="checkbox" checked={cursors} onChange={()=>share(!cursors)}/>Compartilhar cursor</label>}
          {cursors&&<small>Compartilha nome e posição no mural. O envio pausa ao desenhar, usar a lanterna ou passar por uma pista privada.</small>}
          <label className="mural-check surface-audio"><input type="checkbox" checked={still} onChange={reduce}/>Reduzir movimentos</label>
          <label className="mural-check surface-audio"><input type="checkbox" checked={dim} onChange={dimLight}/>Reduzir efeitos luminosos</label>
          <button onClick={()=>{follow.current=true;fit();toggle(false)}}>Centralizar evidências</button>
        </>}
        {board.master&&<>
        <div className="studio-row">
          <button aria-pressed={multi} onClick={()=>{light(false);pickMany(!multi);pick([]);draw(false);toggle(false);viewport.current?.focus({preventScroll:true})}}>Seleção múltipla</button>
          <button aria-pressed={drawing} onClick={()=>{light(false);draw(!drawing);pickMany(false);pick([]);toggle(false);viewport.current?.focus({preventScroll:true})}}>Desenhar</button>
        </div>
        {multi&&<>
          <small>{selectedItems.length} selecionadas · Toque nas pistas e arraste em conjunto.</small>
          <div className="mural-buttons">
            <button disabled={busy||selectedItems.length<2} onClick={()=>layout({bundle:crypto.randomUUID()})}>Agrupar</button>
            <button disabled={busy||!selectedItems.length} onClick={()=>layout({bundle:null})}>Desagrupar</button>
            <button disabled={busy||!selectedItems.length} onClick={()=>layout({fixed:!selectedItems.every(c=>c.fixed)})}>
              {selectedItems.length&&selectedItems.every(c=>c.fixed)?'Desbloquear':'Bloquear'}</button>
          </div>
        </>}
        {pen&&<>
          <small>Traços visíveis para todos ao publicar. Evite marcar pistas secretas.</small>
          <select aria-label="Ferramenta de desenho" value={tool} onChange={e=>useTool(e.target.value as Tool)}>
            {Object.entries(tools).map(([key,name])=><option value={key} key={key}>{name}</option>)}
          </select>
          {tool==='eraser'&&<small>Toque no traço que deseja apagar.</small>}
          <div className="studio-row">
            <input type="color" aria-label="Cor do desenho" value={color} onChange={e=>tint(e.target.value)}/>
            <input type="range" aria-label="Espessura do desenho" min={1} max={32} value={weight} onChange={e=>thicken(e.target.valueAsNumber)}/>
          </div>
          <button disabled={busy||!board.drawings?.length} onClick={()=>void save('erase',{id:board.drawings?.at(-1)?.id})}>Apagar último traço</button>
        </>}
        </>}
      </div>}
    </div>}
    {map&&!full&&<MiniMap viewport={viewport} origin={camera.origin} zoom={zoom} items={active} sigils={sigils} wires={board.threads} go={jump}/>}
    <div className="mural-zoom">
      <button aria-label="Reduzir mural" onClick={()=>camera.changeZoom(-Math.min(.2,zoom*.45))}><Icon name="minus"/></button>
      <button onClick={()=>camera.changeZoom(1-zoom)} aria-label="Tamanho original">{zoom<.01?(zoom*100).toFixed(2):Math.round(zoom*100)}%</button>
      <button aria-label="Ampliar mural" onClick={()=>camera.changeZoom(Math.min(.2,zoom*.8))}><Icon name="plus"/></button>
      <button onClick={()=>{follow.current=true;fit()}} aria-label="Enquadrar pistas" title="Enquadrar pistas"><Icon name="fit"/></button>
      <button className="uv-switch" aria-label="Lanterna UV do mural" aria-keyshortcuts="U" title="Lanterna UV (U)" aria-pressed={lamp} onClick={toggleLamp}>
        <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 11 13 21l3-3-1-6 5-5-3-3-5 5-6-1Z" transform="rotate(90 12 12)"/><path d="m17 3-1 2m6 2-3 1m3 4h-2"/></svg> UV
      </button>
      {lamp&&<div className="uv-settings"><FocusSize {...focusSize}/>
        {layer.failed&&<button onClick={layer.retry}>Recarregar tinta UV</button>}</div>}
    </div>
    {preview && <Modal title={preview.title} wide close={()=>expand('')}><Evidence scope={scope} clue={preview}/></Modal>}
  </div>
}
