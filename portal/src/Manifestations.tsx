import {useEffect,useState,type CSSProperties} from 'react'
import {type Board,type Save,type Scope,type Apparition,type EventKind} from './muralApi'
import {Modal} from './UI'
import {Evidence} from './MuralCanvas'
import {SymbolShelf} from './SymbolShelf'

const names:Record<EventKind,string>={message:'Mensagem misteriosa',photo:'Fotografia espectral',document:'Documento corrompido',
  symbol:'Símbolo progressivo',static:'Interferência',audio:'Evidência sonora',night:'Escuridão temporária'}

export function useActive(events?:Apparition[]){
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const next=events?.filter(e=>e.remaining>now).sort((a,b)=>a.remaining-b.remaining)[0]
    if(!next)return
    const timer=window.setTimeout(()=>tick(Date.now()),Math.max(0,next.remaining-Date.now())+10)
    const wake=()=>tick(Date.now())
    window.addEventListener('pageshow',wake)
    document.addEventListener('visibilitychange',wake)
    return ()=>{window.clearTimeout(timer);window.removeEventListener('pageshow',wake);document.removeEventListener('visibilitychange',wake)}
  },[events,now])
  return events?.filter(e=>e.remaining>Math.max(now,Date.now()))||[]
}

export function preference(key:string){
  try{return localStorage.getItem('limiar.mural.'+key)==='1'}catch{return false}
}
export function usePreference(key:string){
  const [enabled,set]=useState(()=>preference(key))
  return [enabled,()=>{
    try{localStorage.setItem('limiar.mural.'+key,enabled?'0':'1')}catch{/* navegador privado */}
    set(!enabled)
  }] as const
}

function Rune(){
  return <svg viewBox="-110 -110 220 220" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
    <path pathLength="1" d="M0-89a89 89 0 1 1-1 0L77 45H-77L0-89M0 89L-77-45H77L0 89M0-65V65M-48 0Q0-49 48 0Q0 49-48 0M0-13a13 13 0 1 1-1 0"/>
  </svg>
}

export function ApparitionLayer({events,board,scope,preview=false,focus,dim,still,dismiss}:{
  events:Apparition[];board:Board;scope:Scope;preview?:boolean;focus?:(id:string)=>void;dim:boolean;still:boolean;dismiss?:(id:string)=>void
}){
  if(!events.length)return null
  return <div className="case-haunt" data-dim={dim} data-still={still}>
    <div className="haunt-feed">
    {events.map(e=>{
      const target=board.clues.find(c=>c.id===e.target)
      if(e.target&&!target)return null
      const field=['symbol','night','static'].includes(e.kind)
      return <div key={e.id} className={'haunt-event '+(field?'haunt-field':'haunt-notice')} data-kind={e.kind}
        style={{'--force':(dim?.22:1)*e.strength/100,'--time':Math.min(10,e.duration*.8)+'s',
          '--elapsed':Math.min(0,e.remaining-Date.now()-e.duration*1000)+'ms'} as CSSProperties}>
        {field&&<div className="haunt-effect">{e.kind==='symbol'&&<Rune/>}</div>}
        <div className="haunt-text" role="status">
          <small>{names[e.kind]}</small>
          {e.kind==='message'&&<strong>{e.body}</strong>}
          {target&&e.kind==='audio'&&<><b>{target.title}</b><Evidence key={target.file_id} clue={target} scope={scope} volume={e.strength/100}/></>}
          {target&&e.kind!=='audio'&&(preview?<div className="haunt-sample" data-haunted={e.kind}>
            {target.mime?.startsWith('image/')?<Evidence thumbnail scope={scope} clue={target}/>:<p>{target.body||target.title}</p>}
          </div>:<button onClick={()=>focus?.(target.id)}>Ver {target.title}</button>)}
          {!preview&&<button className="haunt-hide" aria-label={'Dispensar '+names[e.kind]} onClick={()=>dismiss?.(e.id)}>×</button>}
        </div>
      </div>
    })}
    </div>
  </div>
}

export function ManifestPanel({board,scope,save,busy,at,error}:{board:Board;scope:Scope;save:Save;busy:boolean;at:()=>import('./muralApi').Point|undefined;error:string}){
  const [classic,temporary]=useState(false)
  const [kind,choose]=useState<EventKind>('message'),[target,aim]=useState(''),[body,type]=useState('')
  const [strength,vary]=useState(55),[duration,time]=useState(20),[personal,limit]=useState(false)
  const [ids,select]=useState<string[]>([]),[preview,open]=useState<Apparition>()
  const [level,adjust]=useState(board.ambient||0)
  const active=useActive(board.events)
  const needs=['photo','document','audio'].includes(kind)
  const allowed=board.clues.filter(c=>c.kind===kind&&['individual','revealed'].includes(c.visibility)&&(kind==='document'||c.file_id))
  const recipients=personal?ids.filter(id=>board.players.some(p=>p.id===id)):[]
  const ready=(!needs||allowed.some(c=>c.id===target))&&(kind!=='message'||!!body.trim())&&Number.isInteger(duration)&&duration>=3&&duration<=300
  const data={kind,target:needs?target:null,body:kind==='message'?body.trim():null,strength,duration,recipients}
  useEffect(()=>{adjust(board.ambient||0)},[board.ambient])
  useEffect(()=>{
    if(!preview)return
    const timer=window.setTimeout(()=>open(undefined),Math.max(0,preview.remaining-Date.now()))
    return ()=>window.clearTimeout(timer)
  },[preview])
  return <div className="case-console" data-still={preference('still')} data-dim={preference('dim')}>
    <details className="studio-fold">
      <summary>Iluminação ambiente</summary>
      <label>Escurecimento · {level}%<input type="range" min="0" max="65" value={level} onChange={e=>adjust(e.target.valueAsNumber)}/></label>
      <button disabled={busy||level===(board.ambient||0)} onClick={()=>void save('ambient',{level})}>Aplicar iluminação</button>
    </details>
    {active.length>0&&<section className="case-active">
      <b>Em andamento · {active.length}</b>
      {active.map(e=><article key={e.id}><span>{names[e.kind]}<small>{e.recipients?.length?e.recipients.map(id=>board.players.find(p=>p.id===id)?.name).filter(Boolean).join(', '):'Todos com acesso'} · {e.duration}s</small></span>
        <button disabled={busy} onClick={()=>void save('dismiss',{id:e.id})}>Encerrar</button></article>)}
    </section>}
    <label>Manifestação<select value={kind} onChange={e=>{choose(e.target.value as EventKind);aim('');temporary(false)}}>
      {Object.entries(names).map(([key,name])=><option key={key} value={key}>{name}</option>)}
    </select></label>
    {kind==='symbol'&&<>
      <SymbolShelf board={board} scope={scope} save={save} busy={busy} at={at} error={error}/>
      <button aria-expanded={classic} onClick={()=>temporary(!classic)}>{classic?'Fechar símbolo temporário':'Símbolo temporário clássico'}</button>
    </>}
    {(kind!=='symbol'||classic)&&<>
    {needs&&<>
      <label>Evidência<select value={target} onChange={e=>aim(e.target.value)}>
        <option value="">Escolha uma pista</option>{allowed.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
      </select></label>
      <small>{allowed.length?'Só recebe o evento quem tem acesso ao conteúdo.':'Revele uma pista desse tipo ou escolha o público individual primeiro.'}
        {kind==='audio'&&' Cada participante inicia a reprodução no próprio dispositivo.'}</small>
    </>}
    {kind==='message'&&<label>Mensagem<textarea rows={3} maxLength={400} value={body} onChange={e=>type(e.target.value)}/></label>}
    <label>Intensidade · {strength}%<input type="range" min={1} max={100} value={strength} onChange={e=>vary(e.target.valueAsNumber)}/></label>
    <label>Duração em segundos<input type="number" min={3} max={300} value={duration||''} onChange={e=>time(Number(e.target.value))}/></label>
    <label className="mural-check"><input type="checkbox" checked={personal} onChange={e=>limit(e.target.checked)}/>Somente jogadores selecionados</label>
    {personal&&<div className="case-audience">{board.players.map(p=><label key={p.id} className="mural-check">
      <input type="checkbox" checked={ids.includes(p.id)} onChange={e=>select(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/>{p.name} · {p.id.slice(0,6)}
    </label>)}</div>}
    <button disabled={!ready} onClick={()=>open({...data,id:'preview',remaining:Date.now()+duration*1000})}>Prévia privada</button>
    {!board.published&&<small>Publique o mural para transmitir. A prévia fica só nesta tela.</small>}
    <button className="primary" disabled={busy||!board.published||!ready||personal&&!recipients.length||active.length>=6}
      onClick={()=>void save('manifest',data)}>{personal?'Enviar aos selecionados':'Transmitir a todos com acesso'}</button>
    </>}
    {preview&&<Modal title="Prévia privada" close={()=>open(undefined)}>
      <div className="haunt-preview"><ApparitionLayer events={[preview]} board={board} scope={scope} preview dim={preference('dim')} still={preference('still')}/></div>
    </Modal>}
  </div>
}
