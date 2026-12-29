import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {Beam,dimensionsUV,FocusSize,Ink,useFocusSize} from './Ultraviolet'
import {media,type Clue,type Scope,type UvMark} from './muralApi'
import {Modal} from './UI'

type XY=[number,number]
type Gesture={pointer:number;start:XY;from?:UvMark;points:XY[]}
const bounded=(n:number)=>Math.min(10000,Math.max(0,Math.round(n)))
const colors=['#94ffbd','#64f5ff','#d9a1ff','#ff69c5','#ffbf53','#faff95']

function stroke(points:XY[],w:number,h:number,color:string,width:number):UvMark{
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const x=Math.round((Math.min(...xs)+Math.max(...xs))/2)
  const y=Math.round((Math.min(...ys)+Math.max(...ys))/2)
  return {id:crypto.randomUUID(),kind:'stroke',size:100,angle:0,color,width,
    x:bounded(x*10000/w),y:bounded(y*10000/h),points:points.map(([a,b])=>[a-x,b-y])}
}

export function UvEditor({clue,scope,save,close,busy}:{
  clue:Clue;scope:Scope;save:(marks:UvMark[])=>Promise<boolean>;close:()=>void;busy:boolean
}){
  const [url,setUrl]=useState(''),[ratio,resize]=useState(0)
  const [failed,fail]=useState(false),[attempt,retry]=useState(0)
  const [initial]=useState(()=>({marks:clue.image?.marks||[],file:clue.file_id,key:clue.image?.uvKey}))
  const [marks,setMarks]=useState(initial.marks)
  const [active,select]=useState(initial.marks[0]?.id)
  const [mode,switchTo]=useState<'move'|'draw'|'test'>('move')
  const [tint,color]=useState(colors[0]!),[weight,pen]=useState(9)
  const [trail,draw]=useState<UvMark>()
  const [error,report]=useState('')
  const [dirty,touch]=useState(false)
  const surface=useRef<HTMLDivElement>(null),gesture=useRef<Gesture|null>(null)
  const {w,h}=dimensionsUV(ratio||1)
  const focus=useFocusSize()
  const selected=marks.find(m=>m.id===active)
  const changed=clue.file_id!==initial.file||clue.image?.uvKey!==initial.key
  const testing=mode==='test',drawing=mode==='draw'
  useEffect(()=>{
    const controller=new AbortController()
    let resource=''
    fail(false)
    void media(scope,clue,controller.signal).then(file=>{
      if(controller.signal.aborted)return
      resource=URL.createObjectURL(file)
      setUrl(resource)
    }).catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();if(resource)URL.revokeObjectURL(resource)}
  },[scope,attempt,clue.file_id])
  function edit(mark:UvMark){
    setMarks(prev=>prev.map(m=>m.id===mark.id?mark:m))
    touch(true)
  }
  function insert(mark:UvMark){
    setMarks(prev=>[...prev,mark])
    select(mark.id);touch(true);report('')
  }
  function addText(){
    if(marks.length>=48)return
    switchTo('move')
    insert({id:crypto.randomUUID(),kind:'text',text:'',angle:0,size:68,x:5000,y:5000,color:tint})
  }
  function remove(){
    const next=marks.filter(m=>m.id!==active)
    setMarks(next);select(next.at(-1)?.id);touch(true)
  }
  function local(e:PointerEvent<HTMLDivElement>):XY{
    const r=e.currentTarget.getBoundingClientRect()
    return [Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*w),
      Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*h)]
  }
  function start(e:PointerEvent<HTMLDivElement>){
    if(testing||busy||!ratio||e.button!==0||!e.isPrimary||gesture.current)return
    if(drawing && marks.length>=48){report('Limite de 48 elementos nesta imagem.');return}
    const point=local(e)
    const nearest=marks.map(m=>({m,d:Math.hypot(point[0]-m.x*w/10000,point[1]-m.y*h/10000)}))
      .sort((a,b)=>a.d-b.d)[0]
    const from=!drawing && nearest && nearest.d<36?nearest.m:selected
    if(!drawing&&!from)return
    if(!drawing)select(from!.id)
    gesture.current={pointer:e.pointerId,start:point,from,points:[point]}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const g=gesture.current
    if(g?.pointer!==e.pointerId)return
    const [x,y]=local(e)
    if(drawing){
      const last=g.points.at(-1)!
      if(g.points.length>=512||Math.hypot(x-last[0],y-last[1])<3)return
      g.points.push([x,y])
      draw(stroke(g.points,w,h,tint,weight))
    }else if(g.from){
      edit({...g.from,x:bounded(g.from.x+(x-g.start[0])*10000/w),y:bounded(g.from.y+(y-g.start[1])*10000/h)})
    }
  }
  function finish(e:PointerEvent<HTMLDivElement>){
    const g=gesture.current
    if(g?.pointer!==e.pointerId)return
    const [x,y]=local(e)
    if(drawing){
      if(g.points.length===1)g.points.push([x===g.start[0]?x+1:x,y])
      insert(stroke(g.points,w,h,tint,weight))
    }else if(g.from&&Math.hypot(x-g.start[0],y-g.start[1])<2){
      edit({...g.from,x:bounded(x*10000/w),y:bounded(y*10000/h)})
    }
    gesture.current=null;draw(undefined)
  }
  const shade=drawing||!selected?tint:selected.color
  function changeColor(value:string){
    color(value)
    if(!drawing&&selected)edit({...selected,color:value})
  }
  async function commit(){
    if(changed||busy)return
    const blank=marks.find(m=>m.kind==='text'&&!m.text.trim())
    if(blank){select(blank.id);switchTo('move');report('Preencha ou exclua o texto vazio.');return}
    if(marks.reduce((sum,m)=>sum+(m.kind==='stroke'?m.points.length:0),0)>3200){
      report('Muitos pontos. Remova ou simplifique alguns traços.');return
    }
    if(await save(marks))close()
    else report('Não foi possível salvar a tinta. Verifique a conexão e a versão do mural.')
  }
  const range=(label:string,value:number,min:number,max:number,onChange:(n:number)=>void,suffix='')=>
    <label className="uv-range">{label}<output>{value}{suffix}</output>
      <input type="range" aria-label={label} min={min} max={max} value={value} onChange={e=>onChange(e.target.valueAsNumber)}/>
    </label>
  return <Modal wide title="Tinta UV na imagem" close={()=>{
    if(!busy&&(!dirty||confirm('Descartar as alterações de tinta UV ainda não salvas?')))close()
  }}>
    <div className="uv-editor">
      <div className="uv-scene">
        <div className="uv-modes">
          <button aria-pressed={!testing&&!drawing} onClick={()=>switchTo('move')}>Mover</button>
          <button aria-pressed={drawing} onClick={()=>switchTo('draw')}>Desenhar UV</button>
          <button aria-pressed={testing} onClick={()=>switchTo(testing?'move':'test')}>Testar luz</button>
        </div>
        <div className="uv-mat">
          {failed?<button onClick={()=>retry(n=>n+1)}>Tentar carregar imagem</button>:!url?<p>Preparando imagem…</p>:
          <div ref={surface} className={'uv-surface '+mode} style={{aspectRatio:ratio||1,width:'min(100%, '+(ratio||1)*100+'cqh)'}}
            onPointerDown={start} onPointerMove={move} onPointerUp={finish}
            onPointerCancel={()=>{gesture.current=null;draw(undefined)}}>
            <img src={url} draggable={false} alt={clue.title} onError={()=>fail(true)}
              onLoad={e=>resize(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}/>
            {!!ratio&&<Ink marks={trail?[...marks,trail]:marks} ratio={ratio} preview={!testing} selected={drawing?undefined:active}/>}
            {testing&&<Beam target={surface} radius={focus.radius}/>}
          </div>}
        </div>
        {testing?<FocusSize {...focus}/>:<small>{drawing?'Desenhe sobre a imagem. Cada traço pode ser ajustado depois.':
          'Selecione uma camada e arraste ou toque na imagem para posicioná-la.'}</small>}
      </div>
      <fieldset className="uv-controls" disabled={busy||changed||!ratio}>
        <div className="row"><b>Camadas · {marks.length}/48</b>
          <button disabled={marks.length>=48} onClick={addText}>+ Texto UV</button></div>
        {marks.length>0&&<select aria-label="Camada UV" value={active} onChange={e=>{select(e.target.value);switchTo('move')}}>
          {marks.map((m,i)=><option key={m.id} value={m.id}>{i+1} · {m.kind==='stroke'?'Desenho':m.text.slice(0,32)||'Novo texto'}</option>)}
        </select>}
        {!testing&&<>
          {selected?.kind==='text'&&!drawing&&<label>Texto invisível
            <textarea key={selected.id} autoFocus rows={2} maxLength={240} value={selected.text}
              onChange={e=>edit({...selected,text:e.target.value})}/></label>}
          <div className="uv-colors">
            {colors.map(c=><button key={c} aria-label={'Cor '+c} aria-pressed={shade===c} style={{background:c}} onClick={()=>changeColor(c)}/>)}
            <input type="color" aria-label="Cor da tinta UV" value={shade} onChange={e=>changeColor(e.target.value)}/>
          </div>
          {drawing?range('Pincel UV',weight,1,32,pen):selected&&<>
            {range('Tamanho UV',selected.size,10,selected.kind==='text'?200:400,size=>edit({...selected,size}),selected.kind==='stroke'?'%':'')}
            {range('Rotação UV',selected.angle,-180,180,angle=>edit({...selected,angle}),'°')}
            {selected.kind==='stroke'&&range('Espessura UV',selected.width,1,32,width=>edit({...selected,width}))}
            <div className="uv-axes">{range('Horizontal',Math.round(selected.x/100),0,100,x=>edit({...selected,x:x*100}),'%')}
              {range('Vertical',Math.round(selected.y/100),0,100,y=>edit({...selected,y:y*100}),'%')}</div>
          </>}
          {selected&&(!drawing||selected.kind==='stroke')&&<button className="danger" onClick={remove}>{drawing?'Remover traço selecionado':'Excluir camada'}</button>}
        </>}
        {testing&&<small>Somente a parte iluminada fica visível. Desative o teste para editar.</small>}
        <button className="primary" disabled={!dirty} onClick={commit}>{busy?'Salvando…':'Salvar tinta UV'}</button>
        {(changed||error)&&<p role="alert">{changed?'A imagem ou a tinta mudou em outra sessão. Feche e abra a edição novamente.':error}</p>}
      </fieldset>
    </div>
  </Modal>
}
