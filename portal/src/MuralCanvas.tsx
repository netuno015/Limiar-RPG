import { useEffect, useRef, useState, type PointerEvent, type CSSProperties } from 'react'
import { Icon, Modal } from './UI'
import { media, clamp, kinds, states, stateIcons, symbols, type Board, type Clue, type Point, type Scope, type Save } from './muralApi'

export function Evidence({scope,clue,thumbnail=false,onAspect}:{scope:Scope;clue:Clue;thumbnail?:boolean;onAspect?:(ratio:number)=>void}) {
  const [url,set]=useState(''), [failed,fail]=useState(false)
  const box=useRef<HTMLDivElement>(null)
  const [visible,show]=useState(!thumbnail)
  useEffect(()=>{
    if(!thumbnail || !box.current)return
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
    void media(scope,clue,controller.signal).then(blob=>{
      if(controller.signal.aborted)return
      resource=URL.createObjectURL(blob)
      set(resource)
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();if(resource)URL.revokeObjectURL(resource)}
  },[visible,scope.p_campaign,scope.p_board,scope.p_viewer,clue.id,clue.file_id])
  return <div ref={box} className={thumbnail?'mural-thumb':'mural-file'}>
    {failed?<small>Arquivo indisponível</small>:!url?<small>Carregando…</small>:
      clue.kind==='audio'?<audio preload="metadata" aria-label={clue.title} controls src={url}/>:
      clue.mime==='application/pdf'?<>
        <a className="button" target="_blank" rel="noopener noreferrer" href={url}>Abrir PDF ampliado <Icon name="arrow"/></a>
        <a download="documento.pdf" href={url}>Baixar PDF</a>
      </>:thumbnail?<img alt="" src={url} draggable={false} onError={()=>fail(true)}
        onLoad={({currentTarget:img})=>onAspect?.(img.naturalWidth/img.naturalHeight)}/>:
        <Examine key={url} url={url} name={clue.title} failed={()=>fail(true)}/>}
  </div>
}

function Examine({url,name,failed}:{url:string;name:string;failed:()=>void}){
  const [zoom,scale]=useState(1),[turn,rotate]=useState(0),[ratio,resize]=useState(1)
  const [marking,highlight]=useState(false),[pins,place]=useState<Point[]>([])
  const sideways=turn%2===1
  return <>
    <div className="mural-buttons">
      <button aria-label="Reduzir imagem" disabled={zoom<=.5} onClick={()=>scale(z=>z-.25)}><Icon name="minus"/></button>
      <button aria-label="Tamanho inicial" onClick={()=>scale(1)}>{Math.round(zoom*100)}%</button>
      <button aria-label="Ampliar imagem" disabled={zoom>=5} onClick={()=>scale(z=>z+.25)}><Icon name="plus"/></button>
      <button onClick={()=>rotate(n=>(n+1)%4)}>Girar 90°</button>
      <button aria-pressed={marking} onClick={()=>highlight(v=>!v)}>Destacar detalhe</button>
      {!!pins.length && <button onClick={()=>place(list=>list.slice(0,-1))}>Desfazer destaque</button>}
    </div>
    {marking && <small>Toque na imagem para marcar. Os destaques ficam só nesta visualização.</small>}
    <div className="mural-photo">
      <div className="case-frame" style={{width:100*zoom+'%',aspectRatio:sideways?1/ratio:ratio}}>
        <div style={{width:sideways?100*ratio+'%':'100%',transform:'translate(-50%,-50%) rotate('+turn*90+'deg)'}}>
          <img alt={name} src={url} draggable={false} style={{cursor:marking?'crosshair':'auto'}} onError={failed}
            onLoad={e=>resize(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
            onClick={e=>{
              if(!marking)return
              const box=e.currentTarget.getBoundingClientRect()
              let x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
              for(let i=0;i<turn;i++)[x,y]=[y,1-x]
              place(list=>[...list.slice(-39),{x,y}])
            }}/>
          {pins.map(({x,y},i)=><i aria-hidden="true" key={i} style={{left:100*x+'%',top:100*y+'%'}}/>)}
        </div>
      </div>
    </div>
  </>
}

type Drag = {item:Clue;start:Point;ratio:number;point:Point;moved:boolean}
const center=(p:Point)=>({x:p.x+110,y:p.y+90})
// O centro da pista é fixo nos dois estilos e serve de âncora para os fios.
const margin=900 // meia diagonal da maior imagem girada, arredondada para cima
function dimensions(item:Clue,ratios:Record<string,number>){
  if(!item.image?.free)return {width:220,height:180}
  const r=ratios[item.file_id!]||1
  return {width:item.image.size*Math.min(1,r),height:item.image.size*Math.min(1,1/r)}
}
function bounds(items:Clue[],ratios:Record<string,number>){
  const boxes=items.map(item=>{
    const {width,height}=dimensions(item,ratios)
    const angle=item.image?.free?item.image.angle*Math.PI/180:0
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
    return {...center(item),dx:(c*width+s*height)/2,dy:(s*width+c*height)/2}
  })
  const left=Math.min(...boxes.map(c=>c.x-c.dx)),top=Math.min(...boxes.map(c=>c.y-c.dy))
  const width=Math.max(...boxes.map(c=>c.x+c.dx))-left,height=Math.max(...boxes.map(c=>c.y+c.dy))-top
  return {width,height,x:left+width/2,y:top+height/2}
}
function wire(from:Point,to:Point){
  const a=center(from),b=center(to)
  return `M${a.x},${a.y} Q${(a.x+b.x)/2},${(a.y+b.y)/2+Math.min(52,Math.abs(a.x-b.x)*.08)} ${b.x},${b.y}`
}

export function MuralCanvas({board,scope,selected,choose,save,busy,add,focus,contributions=[]}:
  {board:Board;scope:Scope;selected?:string;choose:(id:string)=>void;save:Save;busy:boolean;add:()=>void;focus?:Point;contributions?:import('./investigationApi').Entry[]}) {
  const viewport=useRef<HTMLDivElement>(null), plane=useRef<HTMLDivElement>(null)
  const drag=useRef<Drag|null>(null), ignoreClick=useRef(false)
  const [moving,move]=useState<(Point & {id:string})|null>(null)
  const [ratios,measure]=useState<Record<string,number>>({})
  const [zoom,scale]=useState(1), [enlarge,expand]=useState('')
  const active=board.clues.filter(c=>c.visibility!=='archived')
  const favorites=new Set(contributions.filter(i=>i.kind==='favorite').map(i=>i.refs[0]))
  const positions=new Map(active.map(c=>[c.id,moving?.id===c.id?moving:c]))
  const preview=active.find(c=>c.id===enlarge)
  const pan=useRef<{start:Point;left:number;top:number}|null>(null)
  const follow=useRef(true)
  function fit(){
    const box=viewport.current
    if(!box || !active.length)return
    const {width,height,x,y}=bounds(active,ratios)
    const z=Math.max(.04,Math.min(1,(box.clientWidth-40)/width,(box.clientHeight-96)/height))
    scale(z)
    requestAnimationFrame(()=>box.scrollTo((x+margin)*z,(y+margin)*z))
  }
  // O espectador acompanha o enquadramento até navegar por conta própria.
  const layout=active.map(c=>[c.id,c.x,c.y,c.image?.revision,ratios[c.file_id!]].join(',')).join('|')
  useEffect(()=>{
    if(!active.length){follow.current=true;return}
    if(follow.current && !selected && !focus)fit()
  },[layout,selected,focus])
  useEffect(()=>{
    const item=selected?active.find(c=>c.id===selected):focus
    const el=viewport.current
    if(!item || !el || !active.length)return
    // A abertura do painel estreita a mesa. Mantenha a seleção e os fios em
    // vista sem desfazer o zoom escolhido pelo participante.
    const area=bounds(active,ratios)
    const target=area.width*zoom<=el.clientWidth-40 && area.height*zoom<=el.clientHeight-96 ? area : center(item)
    el.scrollTo((target.x+margin)*zoom,(target.y+margin)*zoom)
  },[focus,selected])
  function changeZoom(delta:number){
    follow.current=false
    const box=viewport.current!
    const z=Math.max(.1,Math.min(2,Math.round((zoom+delta)*10)/10))
    const x=box.scrollLeft/zoom, y=box.scrollTop/zoom
    scale(z)
    requestAnimationFrame(()=>box.scrollTo(x*z,y*z))
  }
  const movable=(item:Clue)=>board.master||!!item.image?.editable
  function movePin(item:Clue,{x,y}:Point){
    return item.image?save('arrange',{id:item.id,revision:item.image.revision,x,y}):save('move',{id:item.id,x,y})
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
    d.point={x:clamp(d.item.x+x/d.ratio,3800),y:clamp(d.item.y+y/d.ratio,2600)}
    move({...d.point,id:d.item.id})
  }
  function stop(cancel=false){
    const d=drag.current
    drag.current=null
    if(!d?.moved || cancel){move(null);return}
    ignoreClick.current=true
    void movePin(d.item,d.point).finally(()=>move(null))
  }
  return <div className="mural-stage">
    <div className="mural-viewport" ref={viewport} tabIndex={0} aria-label="Área de investigação"
      onWheel={()=>{follow.current=false}}
      onTouchMove={()=>{follow.current=false}}
      onKeyDown={()=>{follow.current=false}}
      onPointerDown={e=>{
        if(e.pointerType!=='mouse' || e.button!==0 || (e.target as HTMLElement).closest('button'))return
        const el=e.currentTarget
        pan.current={start:{x:e.clientX,y:e.clientY},left:el.scrollLeft,top:el.scrollTop}
        el.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e=>{
        const p=pan.current
        if(p){follow.current=false;e.currentTarget.scrollTo(p.left+p.start.x-e.clientX,p.top+p.start.y-e.clientY)}
      }}
      onPointerUp={()=>{pan.current=null}} onPointerCancel={()=>{pan.current=null}}>
      <div className="mural-world" style={{width:'calc(100% + '+(4100+2*margin)*zoom+'px)',height:'calc(100% + '+(2900+2*margin)*zoom+'px)',
        padding:'calc(50cqh + '+margin*zoom+'px) calc(50cqw + '+margin*zoom+'px)'}}>
        <div className="mural-plane" ref={plane} style={{transform:'scale('+zoom+')'}}>
          <svg className="mural-wires" aria-hidden="true" width="4100" height="2900">
            {contributions.map(t=>{
              if(t.kind!=='thread'||!t.color)return null
              const a=positions.get(t.refs[0]!),b=positions.get(t.refs[1]!)
              if(!a||!b)return null
              return <path key={t.id} d={wire(a,b)} fill="none" stroke={t.color} strokeWidth={4} strokeDasharray="10 4"><title>{t.body}</title></path>
            })}
            {board.threads.map(t=>{
              const a=positions.get(t.a),b=positions.get(t.b)
              if(!a || !b)return null
              return <path key={t.a+t.b} d={wire(a,b)} fill="none" stroke={t.color} strokeWidth={3.5}/>
            })}
          </svg>
          {active.map(item=>{
            const p=positions.get(item.id)!
            const loose=item.image?.free
            const pos=loose?center(p):p
            return <button key={item.id} data-clue={item.id} data-movable={movable(item)} className={'mural-pin '+(loose?'loose':item.kind)}
              style={{left:pos.x,top:pos.y,...dimensions(item,ratios),zIndex:loose?51+item.image!.layer:undefined,
                '--tilt':(loose?item.image!.angle:((item.id.charCodeAt(0)%5)-2)*.7)+'deg'} as CSSProperties}
              aria-pressed={selected===item.id} aria-label={item.title+(board.master?' · '+states[item.visibility]:'')}
              onPointerDown={e=>start(e,item)} onPointerMove={slide} onPointerUp={()=>stop()} onPointerCancel={()=>stop(true)}
              onKeyDown={e=>{
                if(!movable(item) || busy || !['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key))return
                e.preventDefault()
                const step=e.shiftKey?60:10
                void movePin(item,{x:clamp(item.x+step*(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')),3800),
                  y:clamp(item.y+step*(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')),2600)})
              }}
              onClick={e=>{if(!ignoreClick.current || e.detail===0)choose(item.id);ignoreClick.current=false}}
              onDoubleClick={()=>{if(item.file_id)expand(item.id)}}>
              {!loose && <span className="mural-tag"><Icon name={symbols[item.kind]}/>{kinds[item.kind]}
                {board.master && <span data-state={item.visibility}><Icon name={stateIcons[item.visibility]}/>{states[item.visibility]}</span>}</span>}
              {item.mime?.startsWith('image/')?<Evidence key={item.file_id} scope={scope} clue={item} thumbnail
                onAspect={ratio=>measure(old=>old[item.file_id!]===ratio?old:{...old,[item.file_id!]:ratio})}/>:
                item.kind==='audio'?<span className="mural-wave">{Array.from({length:40},(_,i)=><i key={i} style={{height:(12+Math.abs(Math.sin(i*2.1)*Math.cos(i*.24))*80)+'%'}}/>)}</span>:
                <span className="mural-fragment">{item.body || (item.mime?'Documento em PDF':'')}</span>}
              {!loose && <strong>{favorites.has(item.id)&&<span aria-label="Favorita">★ </span>}{item.title}</strong>}
            </button>
          })}
        </div>
      </div>
    </div>
    {!active.length && <div className="mural-blank"><Icon name="thread"/>
      <h3>{board.master?'Comece com uma pista':'Nenhuma pista revelada'}</h3>
      <p>{board.master?'Arraste as evidências pelo mural e ligue as que têm algo em comum.':'As próximas descobertas aparecerão aqui durante a sessão.'}</p>
      {board.master && <button onClick={add}>Adicionar pista</button>}</div>}
    <div className="mural-zoom">
      <button aria-label="Reduzir mural" onClick={()=>changeZoom(-.2)}><Icon name="minus"/></button>
      <button onClick={()=>changeZoom(1-zoom)} aria-label="Tamanho original">{Math.round(zoom*100)}%</button>
      <button aria-label="Ampliar mural" onClick={()=>changeZoom(.2)}><Icon name="plus"/></button>
      <button onClick={()=>{follow.current=true;fit()}} aria-label="Enquadrar pistas" title="Enquadrar pistas"><Icon name="fit"/></button>
    </div>
    {preview && <Modal title={preview.title} wide close={()=>expand('')}><Evidence scope={scope} clue={preview}/></Modal>}
  </div>
}
