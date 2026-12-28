import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './UI'
import { everyone, message, readBoard, writeBoard, type Board, type Person, type Point, type Save, type Scope } from './muralApi'
import { MuralCanvas } from './MuralCanvas'
import { ClueForm, Discussion, History, Inspector, Settings } from './MuralPanels'

type Panel='list'|'archive'|'history'|'discussion'|'new'|'edit'|'details'|'settings'|''
const titles={list:'Evidências',archive:'Arquivo do mestre',history:'Histórico',discussion:'Teorias e anotações',
  new:'Nova pista',edit:'Editar pista',details:'Detalhes',settings:'Configurações do mural','':''}

export function MuralWindow({campaign,id,revision,close}:{campaign:string;id:string;revision:number;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  const [viewer,simulate]=useState<string|null>(null)
  const scope=useMemo<Scope>(()=>({p_campaign:campaign,p_board:id,p_viewer:viewer}),[campaign,id,viewer])
  const [board,set]=useState<Board>()
  const [players,roster]=useState<Person[]>([])
  const [panel,setPanel]=useState<Panel>(''), [selected,select]=useState('')
  const editing=panel==='edit'||panel==='new'||panel==='settings'
  const editVersion=useRef<number|null>(null)
  const [conflict,reportConflict]=useState(false)
  const [discovery,announce]=useState('')
  const known=useRef<Set<string>|null>(null)
  const [focus,center]=useState<Point>()
  const [busy,wait]=useState(false), lock=useRef(false)
  const [error,fail]=useState(''), [notice,tell]=useState('')
  const serial=useRef(0)
  const deferred=useRef(false)
  function show(next:Panel){
    const entering=next==='edit'||next==='new'||next==='settings'
    editVersion.current=entering ? board?.version??null : null
    if(entering)serial.current++
    setPanel(next)
    reportConflict(false)
  }
  const refresh=useCallback(async()=>{
    const request=++serial.current
    try{
      const next=await readBoard(scope)
      if(request!==serial.current)return
      set(next)
      if(next.master)roster(next.players)
      if(!next.master && !scope.p_viewer){
        const previous=known.current
        const added=previous && next.clues.find(c=>!previous.has(c.id))
        known.current=new Set(next.clues.map(c=>c.id))
        if(added)announce(added.id)
        else announce(id=>known.current?.has(id)?id:'')
      }
    }catch(e){
      if(request!==serial.current)return
      set(undefined)
      fail(message(e))
    }
  },[scope])
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    return ()=>{el.close();serial.current++}
  },[])
  useEffect(()=>{
    if(lock.current || editVersion.current!==null)deferred.current=true
    else void refresh()
  },[refresh,revision])
  useEffect(()=>{
    if(deferred.current && !busy && !editing){
      deferred.current=false
      void refresh()
    }
  },[busy,editing,refresh])
  useEffect(()=>{
    if(!notice)return
    const timer=window.setTimeout(()=>tell(''),3400)
    return ()=>window.clearTimeout(timer)
  },[notice])
  function preview(uid:string|null){
    if(lock.current)return
    serial.current++
    set(undefined)
    simulate(uid)
    show('')
    select('')
    center(undefined)
    fail('')
    tell('')
  }
  const save:Save=async(action,data={})=>{
    if(lock.current || !board || viewer || conflict)return false
    lock.current=true
    wait(true)
    fail('')
    tell('')
    serial.current++
    try{
      // Une a edição à versão aberta. Atualizações de outra janela não podem
      // transformar texto de uma pista secreta em texto público por acidente.
      const result=await writeBoard(campaign,editVersion.current===null?board:{...board,version:editVersion.current},action,data)
      if(editVersion.current!==null)editVersion.current=result.version
      await refresh()
      if(action==='clue' && !data.id && data.visibility!=='archived')center({x:Number(data.x),y:Number(data.y)})
      tell(action==='present'?'Mural apresentado aos jogadores conectados.':'Alterações salvas')
      return true
    }catch(e){
      fail(message(e))
      if(e instanceof Error && e.message==='mural_conflict' && editing){
        reportConflict(true)
        deferred.current=true
        fail('Outra sessão alterou o mural. Seu texto não foi enviado. Copie o que deseja manter e recarregue para revisar a versão atual.')
      }else if(e instanceof Error && ['mural_denied','mural_conflict'].includes(e.message)) {
        show('')
        await refresh()
      }
      return false
    }finally{wait(false);lock.current=false}
  }
  const clue=board?.clues.find(c=>c.id===selected)
  const master=!!board?.master && !viewer
  const discovered=board?.clues.find(c=>c.id===discovery)
  const canLeave=()=>!busy && (!editing || confirm('Fechar o formulário e descartar alterações não confirmadas?'))
  function leave(){if(canLeave())close()}
  function choose(key:string,jump=false){
    if(!canLeave())return
    const item=board?.clues.find(c=>c.id===key)
    if(!item)return
    if(key===discovery)announce('')
    select(key)
    show('details')
    if(jump)center({x:item.x,y:item.y})
  }
  function toggle(next:Panel){
    if(canLeave()){show(panel===next?'':next);fail('')}
  }
  const visible=board?.clues.filter(c=>c.visibility!=='archived')||[]
  const archived=board?.clues.filter(c=>c.visibility==='archived')||[]
  const previewing=viewer!==null
  const showPanel=panel && (!['details','edit'].includes(panel) || !!clue)
  const props=board && {board,save,busy:busy||conflict,close:()=>show('')}
  return <dialog ref={ref} className="mural-window" aria-label="Mural de investigação"
    onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(showPanel)toggle('');else leave()}}>
    <div className="mural-top">
      <div className="mural-name">
        <small>{previewing?'Prévia do jogador':master&&!board?.published?'Rascunho · Só você':'Mural de investigação'}</small>
        <h2>{board?.name||'Investigação'}</h2>
      </div>
      {master && <>
        <button disabled={busy||editing} onClick={()=>preview(everyone)}><Icon name="eye"/>Visualizar como jogador</button>
        <button className="primary" disabled={busy||editing} onClick={()=>{
          if(board?.published || confirm('Publicar o nome, a descrição, a discussão e as pistas liberadas e abrir o mural para os jogadores conectados?'))void save('present')
        }}><Icon name="present"/>Salvar e apresentar</button>
      </>}
      {previewing && <>
        <select aria-label="Visualizar como" value={viewer} onChange={e=>preview(e.target.value)}>
          <option value={everyone}>Visão comum</option>
          {players.map(p=><option value={p.id} key={p.id}>{p.name} · {p.id.slice(0,6)}</option>)}
        </select>
        <button onClick={()=>preview(null)}><Icon name="back"/>Voltar ao mestre</button>
      </>}
      <button className="square" disabled={busy} aria-label="Fechar mural" onClick={leave}><Icon name="cross"/></button>
    </div>
    {error && <div className="mural-warning" role="alert">{error}
      <button onClick={()=>{
        if(!canLeave())return
        deferred.current=false
        show('')
        fail('')
        void refresh()
      }}>Recarregar</button></div>}
    {!board && !error && <p role="status">Abrindo mural…</p>}
    {board && props && <>
      <div className="mural-toolbar">
        {master && <button className="primary" disabled={busy} onClick={()=>toggle('new')}><Icon name="plus"/>Nova pista</button>}
        <button aria-pressed={panel==='list'} onClick={()=>toggle('list')}><Icon name="list"/>Pistas · {visible.length}</button>
        <button aria-pressed={panel==='discussion'} onClick={()=>toggle('discussion')}><Icon name="pinned"/>Teorias · {board.notes.length}</button>
        {master && <>
          <button aria-pressed={panel==='archive'} onClick={()=>toggle('archive')}><Icon name="archive"/>Arquivo · {archived.length}</button>
          <button aria-pressed={panel==='history'} onClick={()=>toggle('history')}><Icon name="history"/>Histórico</button>
          <button aria-pressed={panel==='settings'} onClick={()=>toggle('settings')}><Icon name="sliders"/>Configurações</button>
        </>}
      </div>
      <div className="mural-workarea">
        <MuralCanvas board={board} scope={scope} selected={panel==='details'?selected:undefined} choose={choose}
          save={save} busy={busy||editing} add={()=>toggle('new')} focus={focus}/>
        {showPanel && <section className="mural-panel" key={panel+selected}>
          <div className="mural-side-title">
            <h3>{panel==='details'?clue?.title:titles[panel]}</h3>
            <button className="square quiet" aria-label="Fechar painel" onClick={()=>toggle('')}><Icon name="cross"/></button>
          </div>
          {(panel==='list'||panel==='archive') && <>
            {panel==='list' && board.description && <p className="prose">{board.description}</p>}
            {panel==='list' && master && <small>Arraste as pistas ou use as setas do teclado. Selecione uma pista para editar ou ligar a outra.</small>}
            {(panel==='archive'?archived:visible).map(c=><button className="mural-row" key={c.id} onClick={()=>choose(c.id,true)}>
              {c.title}<Icon name="arrow"/></button>)}
            {panel==='archive' && !archived.length && <p>Nenhuma pista arquivada.</p>}
          </>}
          {panel==='discussion' && <Discussion {...props} preview={previewing}/>}
          {master && panel==='history' && <History board={board}/>}
          {master && panel==='settings' && <Settings {...props}/>}
          {master && (panel==='new'||panel==='edit') && <ClueForm {...props} item={panel==='edit'?clue:undefined}/>}
          {panel==='details' && clue && <Inspector {...props} scope={scope} clue={clue} choose={id=>choose(id,true)} edit={()=>show('edit')}/>}
        </section>}
      </div>
    </>}
    {(busy||notice) && <div role="status" className="mural-status">{busy?'Salvando…':notice}</div>}
    {discovered && !busy && !notice && <div role="status" className="mural-discovery">
      <button onClick={()=>choose(discovered.id,true)}><Icon name="eye"/>
        <span>Nova pista · {discovered.title}</span><Icon name="arrow"/></button>
      <button className="square" aria-label="Dispensar descoberta" onClick={()=>announce('')}><Icon name="cross"/></button>
    </div>}
  </dialog>
}
