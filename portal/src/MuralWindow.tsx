import {openDice} from './dice/api'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './UI'
import { defaultTack, everyone, listing, message, readBoard, readSymbols, writeBoard, type Board, type Person, type Picture, type Point, type Save, type Scope, type Tack } from './muralApi'
import { MuralCanvas } from './MuralCanvas'
import { UvEditor } from './UvEditor'
import { SurfaceButton } from './MuralSurface'
import { CaseIndex,CaseRecord } from './CaseFiles'
import { ManifestPanel } from './Manifestations'
import './liveBoard.css'
import { inverse, Secrets } from './Studio'
import { ClueForm, Discussion, History, Inspector, Settings } from './MuralPanels'
import { investigate, execute, remember, type Workspace, type Steps, type Command } from './investigationApi'
import { Investigation, ClueActions, Reactions, Presentation, CluePermission } from './Investigation'

type Panel='list'|'archive'|'history'|'discussion'|'new'|'edit'|'details'|'settings'|'lab'|'events'|''
const titles={list:'Evidências',archive:'Arquivo do mestre',history:'Histórico',discussion:'Teorias e anotações',
  new:'Nova pista',edit:'Editar pista',details:'Detalhes',settings:'Configurações do mural',lab:'Investigar',events:'Manifestações','':''}

function ImageControls({image,disabled,change,hold}:{image:Picture;disabled:boolean;change:(value:Picture)=>void;hold:(value:boolean)=>void}){
  const pin=image.pin||defaultTack
  const tack=(update:Partial<Tack>)=>change({...image,pin:{...pin,...update}})
  const range=(field:'size'|'angle'|'layer',label:string,min:number,max:number,unit='')=>
    <label><span>{label}<b>{image[field]}{unit}</b></span>
      <input type="range" aria-label={label} min={min} max={max} value={image[field]}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);hold(true)}}
        onLostPointerCapture={()=>hold(false)} onBlur={()=>hold(false)}
        onChange={e=>change({...image,[field]:e.currentTarget.valueAsNumber})}/>
    </label>
  return <fieldset className="mural-adjust" disabled={disabled}>
    <legend>Imagem no mural</legend>
    <label>Estilo da imagem<select value={image.free?'free':'photo'} onChange={e=>change({...image,free:e.target.value==='free'})}>
      <option value="photo">Fotografia</option><option value="free">Imagem livre</option>
    </select></label>
    {image.free && <>
      {range('size','Tamanho',40,1200,' px')}
      {range('angle','Rotação',-180,180,'°')}
      {range('layer','Camada',-50,50)}
      <small><span>Atrás</span><span>À frente</span></small>
      <div className="uv-pin-options">
        <label className="mural-check"><input type="checkbox" checked={pin.shown}
          onChange={e=>tack({shown:e.target.checked})}/>Exibir alfinete</label>
        {pin.shown&&<>
          <label className="mural-check"><input type="color" aria-label="Cor do alfinete" value={pin.color}
            onChange={e=>tack({color:e.target.value})}/>Cor do alfinete</label>
          <label className="mural-check"><input type="checkbox" checked={pin.anchor}
            onChange={e=>tack({anchor:e.target.checked})}/>Ligar barbantes ao alfinete</label>
        </>}
      </div>
      <small>Arraste a imagem no mural ou use as setas para mover. Os ajustes são salvos automaticamente.</small>
    </>}
  </fieldset>
}

export function MuralWindow({campaign,id,revision,close,presentation}:{campaign:string;id:string;revision:number;close:()=>void;presentation?:string}){
  const ref=useRef<HTMLDialogElement>(null)
  const [viewer,simulate]=useState<string|null>(null)
  const scope=useMemo<Scope>(()=>({p_campaign:campaign,p_board:id,p_viewer:viewer}),[campaign,id,viewer])
  const [board,set]=useState<Board>()
  const [workspace,load]=useState<Workspace>()
  const [steps,record]=useState<Steps>({past:[],future:[]})
  const [stage,present]=useState<string>()
  const [dismissed,dismiss]=useState<string>()
  const [players,roster]=useState<Person[]>([])
  const [panel,setPanel]=useState<Panel>(''), [selected,select]=useState('')
  const editing=panel==='edit'||panel==='new'||panel==='settings'
  const editVersion=useRef<number|null>(null)
  const [conflict,reportConflict]=useState(false)
  const [discovery,announce]=useState('')
  const known=useRef<Set<string>|null>(null)
  const [focus,center]=useState<Point&{id?:string}>()
  const cameraTarget=useRef<()=>Point|undefined>(()=>undefined)
  const [full,maximize]=useState(false)
  const [uvEdit,openUv]=useState('')
  const received=useRef('')
  const [writing,wait]=useState(false), lock=useRef(false)
  const [draft,adjust]=useState<{id:string;image:Picture}>()
  const [sliding,hold]=useState(false)
  const busy=writing||!!draft
  const [error,fail]=useState(''), [notice,tell]=useState('')
  const serial=useRef(0)
  const deferred=useRef(false)
  const [misses,retry]=useState(0)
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
      const [next,data]=await Promise.all([readBoard(scope),scope.p_viewer?undefined:investigate(scope)])
      if(request!==serial.current)return
      retry(0)
      load(data)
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
      if(e instanceof Error&&e.message==='mural_offline'){
        retry(n=>n+1)
        return
      }
      retry(0)
      set(undefined)
      load(undefined)
      fail(e instanceof Error && e.message==='mural_denied'?'Mural excluído ou acesso encerrado.':message(e))
    }
  },[scope])
  // Só temporais em andamento consultam o relógio. Nunca antecipa geometria
  // nem substitui a resposta de uma leitura mais recente por um quadro antigo.
  useEffect(()=>{
    if(!board?.tickAfter||writing||misses)return
    const abort=new AbortController()
    const tick=async()=>{
      const request=serial.current
      if(document.hidden||lock.current){timer=window.setTimeout(tick,1500);return}
      try{
        const frame=await readSymbols(scope,board,abort.signal)
        if(abort.signal.aborted)return
        if(request!==serial.current){timer=window.setTimeout(tick,1000);return}
        if(frame.refresh){void refresh();return}
        const next=new Map(board.sigils?.map(s=>[s.id,s]))
        for(const s of frame.sigils){
          const old=next.get(s.id)
          if(!s.skip)next.set(s.id,s)
          else if(old&&old.clock===s.clock&&old.percent===s.skip){
            next.set(s.id,board.master?{...old,percent:s.percent}:{...s,art:old.art.concat(s.art)})
          }else{void refresh();return}
        }
        set(old=>{
          if(old!==board)return old
          return {...old,sigils:[...next.values()],tickAfter:frame.tickAfter}
        })
      }catch{
        if(!abort.signal.aborted&&request===serial.current)void refresh()
      }
    }
    let timer=window.setTimeout(tick,board.tickAfter)
    return ()=>{abort.abort();clearTimeout(timer)}
  },[board,scope,writing,misses,refresh])
  // Retoma a leitura mesmo se o sinal do Realtime já foi recebido. Não
  // reproduz gravações ambíguas após uma queda nem recria pistas.
  useEffect(()=>{
    if(!misses||writing)return
    const timer=window.setTimeout(()=>void refresh(),Math.min(15000,1000*2**Math.min(misses,4)))
    return ()=>clearTimeout(timer)
  },[misses,writing,refresh])
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    return ()=>{el.close();serial.current++}
  },[])
  useEffect(()=>{
    if(lock.current || editVersion.current!==null){
      deferred.current=true
      // Mesmo com o formulário aberto, descarte a visão de um mural removido.
      if(!lock.current){
        const request=serial.current
        void listing(campaign).then(({boards})=>{
          if(request===serial.current && !boards.some(b=>b.id===id))void refresh()
        }).catch(e=>{if(request===serial.current && e.message==='mural_denied')void refresh()})
      }
    }else void refresh()
  },[refresh,revision,campaign,id])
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
    load(undefined)
    present(undefined)
    dismiss(presentation)
    simulate(uid)
    show('')
    select('')
    center(undefined)
    fail('')
    tell('')
  }
  async function run(command:Command,direction?:keyof Steps) {
    if(lock.current || !board || viewer || !workspace || conflict)return false
    lock.current=true
    wait(true)
    serial.current++
    fail('')
    tell('')
    try {
      const {inverse}=await execute(scope,command)
      if(inverse)record(s=>remember(s,inverse,direction))
      await refresh()
      if(command.action==='present')present(String(command.target))
      if(command.action==='evidence')center({x:Number(command.x),y:Number(command.y)})
      tell(direction==='past'?'Alteração desfeita':direction==='future'?'Alteração refeita':
        command.action==='present'?'Apresentação enviada':'Alterações salvas')
      return true
    } catch(e) {
      fail(e instanceof Error && command.action==='present' && e.message==='mural_limit'
        ?'Aguarde 15 segundos entre apresentações.':message(e))
      if(e instanceof Error && ['mural_conflict','mural_denied'].includes(e.message)){
        if(direction)record({past:[],future:[]})
        await refresh()
      }
      return false
    } finally {lock.current=false;wait(false)}
  }
  const save=async(action:Parameters<Save>[0],data:Record<string,unknown>={},direction?:keyof Steps):Promise<boolean>=>{
    if(action==='note')return run({action:'publication',...data})
    if(lock.current || !board || viewer || conflict)return false
    lock.current=true
    wait(true)
    fail('')
    tell('')
    serial.current++
    try{
      // Une a edição à versão aberta. Atualizações de outra janela não podem
      // transformar texto de uma pista secreta em texto público por acidente.
      const result=await writeBoard(campaign,{id,version:editVersion.current??board.version},action,data)
      if(board.master){
        const step=inverse(board,action,data,result)
        // Não avançar a versão de uma ação anterior a uma alteração externa.
        record(s=>{
          if(direction&&step)return remember(s,step,direction)
          const last=[...s.past].reverse().find(item=>item.action==='graphic')
          const past=step&&(!last||last.revision===board.version)?s.past:s.past.filter(item=>item.action!=='graphic')
          return step?remember({past,future:[]},step):{past,future:[]}
        })
      }
      if(editVersion.current!==null)editVersion.current=result.version
      await refresh()
      if(action==='clue' && !data.id && data.visibility!=='archived')center({x:Number(data.x),y:Number(data.y)})
      tell(action==='present'?'Mural apresentado aos jogadores conectados.':action==='spotlight'?'Pista apresentada ao público autorizado.':
        action==='duplicate'?'Cópia criada como pista secreta.':direction==='past'?'Alteração desfeita':direction?'Alteração refeita':'Alterações salvas')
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
  const pending=draft && draft.id===clue?.id && clue.image?.editable && clue.visibility!=='archived'
    && clue.image.revision===draft.image.revision ? draft.image : undefined
  const canvas=board && pending?{...board,clues:board.clues.map(c=>c.id===selected?{...c,image:pending}:c)}:board
  useEffect(()=>{
    if(!draft || writing)return
    if(!pending){
      adjust(undefined)
      hold(false)
      if(board)fail('A pista mudou em outra sessão. Confira a versão atual antes de ajustar novamente.')
      return
    }
    if(sliding)return
    const {revision,free,size,angle,layer,pin}=pending
    const timer=window.setTimeout(()=>{
      void save('arrange',{id:draft.id,revision,free,size,angle,layer,pin}).finally(()=>adjust(undefined))
    },350)
    return ()=>window.clearTimeout(timer)
  },[draft,pending,writing,sliding,board])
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
    if(jump)center({id:item.id,x:item.x,y:item.y})
  }
  function toggle(next:Panel){
    if(canLeave()){show(panel===next?'':next);fail('')}
  }
  const visible=board?.clues.filter(c=>c.visibility!=='archived')||[]
  const archived=board?.clues.filter(c=>c.visibility==='archived')||[]
  const previewing=viewer!==null
  const showPanel=panel && (!['details','edit'].includes(panel) || !!clue)
  const props=board && {board,save,busy:busy||conflict,close:()=>show('')}
  const tools=workspace && board && !previewing ? {board,data:workspace,run,busy,choose:(key:string)=>choose(key,true),scope} : undefined
  const showToken=workspace?.presentation
  const incoming=presentation && presentation!==dismissed && showToken?.token===presentation ? showToken.target:undefined
  const onStage=incoming||stage
  const undo=steps.past.at(-1),redo=steps.future.at(-1)
  function replay(direction:keyof Steps){
    if(!board||busy||editing||viewer)return
    const step=steps[direction].at(-1)
    if(!step)return
    if(step.action!=='graphic'){void run(step,direction);return}
    if(board.version!==step.revision){fail('O mural mudou. Esta ação não pode mais ser desfeita com segurança.');return}
    const fields={...step.data}
    if(step.op==='arrange')fields.revision=board.clues.find(c=>c.id===fields.id)?.image?.revision
    void save(step.op,fields,direction)
  }
  useEffect(()=>{
    if(!board?.spotlight||!presentation||presentation!==board.spotlight.token||received.current===presentation||busy||editing)return
    const target=board.clues.find(c=>c.id===board.spotlight?.id)
    if(!target)return
    received.current=presentation
    show('');select('');center({...target});tell('O mestre destacou “'+target.title+'”.')
  },[presentation,board,busy,editing])
  return <dialog ref={ref} className={'mural-window'+(full?' studio-full':'')} aria-label="Mural de investigação"
    onKeyDown={e=>{
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.repeat||(e.target as HTMLElement).closest('input,textarea,select,[contenteditable],dialog dialog'))return
      const key=e.key.toLowerCase()
      if(key==='z'||key==='y'){e.preventDefault();replay(key==='y'||e.shiftKey?'future':'past')}
    }}
    onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(full)maximize(false);else if(showPanel)toggle('');else leave()}}>
    {full&&<button className="studio-exit" onClick={()=>maximize(false)}>Sair da tela cheia</button>}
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
    {!!misses&&<div role="status" className="mural-warning">Conexão interrompida. Atualizando o mural…
      <button disabled={busy} onClick={()=>void refresh()}>Tentar agora</button></div>}
    {!board && !error && !misses && <p role="status">Abrindo mural…</p>}
    {board && props && <>
      <div className="mural-toolbar">
        <button type="button" onClick={()=>openDice({})}>D20 · Dados e chat</button>
        {master && <button className="primary" disabled={busy} onClick={()=>toggle('new')}><Icon name="plus"/>Nova pista</button>}
        {master && board.surface && <SurfaceButton campaign={campaign} surface={board.surface} disabled={busy||editing}
          update={surface=>{set(old=>old&&{...old,surface});void refresh()}}/>}
        {tools && <button className={master?'':'primary'} aria-pressed={panel==='lab'} onClick={()=>toggle('lab')}><Icon name="search"/>Investigar</button>}
        <button aria-pressed={panel==='list'} onClick={()=>toggle('list')}><Icon name="list"/>Pistas · {visible.length}</button>
        {master&&<button className="case-signal" aria-pressed={panel==='events'} onClick={()=>toggle('events')}><span aria-hidden="true">◈</span> Manifestações</button>}
        <button aria-pressed={panel==='discussion'} onClick={()=>toggle('discussion')}><Icon name="pinned"/>Teorias · {board.notes.length}</button>
        {tools && <>
          <button disabled={!undo||busy||editing} onClick={()=>replay('past')}>↶ Desfazer</button>
          <button disabled={!redo||busy||editing} onClick={()=>replay('future')}>↷ Refazer</button>
        </>}
        {master && <>
          <button aria-pressed={panel==='archive'} onClick={()=>toggle('archive')}><Icon name="archive"/>Arquivo · {archived.length}</button>
          <button aria-pressed={panel==='history'} onClick={()=>toggle('history')}><Icon name="history"/>Histórico</button>
          <button aria-pressed={panel==='settings'} onClick={()=>toggle('settings')}><Icon name="sliders"/>Configurações</button>
        </>}
      </div>
      <div className="mural-workarea">
        <MuralCanvas board={canvas!} scope={scope} cameraTarget={cameraTarget} selected={panel==='details'?selected:undefined} choose={key=>{maximize(false);choose(key)}}
          full={full} expandView={()=>{if(canLeave()){show('');maximize(true)}}}
          contributions={tools?.data.items}
          save={save} busy={busy||editing} add={()=>toggle('new')} focus={focus}/>
        {showPanel && <section className="mural-panel" key={panel+selected}>
          <div className="mural-side-title">
            <h3>{panel==='details'?clue?.title:titles[panel]}</h3>
            <button className="square quiet" aria-label="Fechar painel" disabled={busy} onClick={()=>toggle('')}><Icon name="cross"/></button>
          </div>
          {(panel==='list'||panel==='archive') && <>
            {panel==='list' && board.description && <p className="prose">{board.description}</p>}
            {panel==='list' && master && <small>Arraste as pistas ou use as setas do teclado. Selecione uma pista para editar ou ligar a outra.</small>}
            <CaseIndex clues={panel==='list'?visible:archived} go={id=>choose(id,true)}/>
            {panel==='archive' && !archived.length && <p>Nenhuma pista arquivada.</p>}
          </>}
          {panel==='lab' && tools && <Investigation {...tools} discuss={()=>show('discussion')}/>}
          {panel==='discussion' && <Discussion {...props} preview={previewing}>
            {target=>tools && <Reactions {...tools} target={target} canPresent/>}
          </Discussion>}
          {master && panel==='history' && <History board={board}/>}
          {master && panel==='events' && <ManifestPanel board={board} scope={scope} busy={busy} save={save} at={cameraTarget.current} error={error}/>}
          {master && panel==='settings' && <>{tools && <CluePermission {...tools}/>}<Settings {...props}/></>}
          {master && (panel==='new'||panel==='edit') && <ClueForm {...props} at={cameraTarget.current} item={panel==='edit'?clue:undefined}/>}
          {panel==='details'&&clue&&!clue.sealed&&clue.visibility!=='archived'&&
            <CaseRecord key={JSON.stringify([clue.id,clue.dossier,clue.day,clue.stamp,clue.aged,clue.scale,clue.angle])} clue={clue} board={board} busy={busy} save={save}/>}
          {master && panel==='details' && clue?.image && clue.visibility!=='archived' &&
            <button className="uv-open" aria-label="Tinta UV na imagem" disabled={busy} onClick={()=>openUv(clue.id)}>
              <span aria-hidden="true">✧</span> Tinta UV na imagem
              {!!clue.image.marks?.length && <small>{clue.image.marks.length}</small>}
            </button>}
          {panel==='details' && clue && clue.visibility!=='archived' &&
            <Secrets key={clue.id+String(clue.hasUV)+String(clue.sealed)+String(board.version??revision)} board={board} clue={clue} busy={busy} campaign={campaign} save={save} preview={previewing}/>}
          {panel==='details' && clue?.image?.editable && !clue.fixed && clue.visibility!=='archived' &&
            <ImageControls image={pending||clue.image} disabled={writing} hold={hold} change={image=>adjust({id:clue.id,image})}/>}
          {panel==='details' && clue && !clue.sealed && <Inspector {...props} scope={scope} clue={pending?{...clue,image:pending}:clue} choose={id=>choose(id,true)} edit={()=>show('edit')}/>}
          {panel==='details' && clue && tools && <ClueActions {...tools} clue={clue}/>}
        </section>}
      </div>
    </>}
    {master && uvEdit && clue?.id===uvEdit && clue.image && clue.visibility!=='archived' &&
      <UvEditor key={clue.id} clue={clue} scope={scope} busy={busy} close={()=>openUv('')}
        save={marks=>save('light',{id:clue.id,file:clue.file_id,marks})}/>}
    {onStage && tools && <Presentation {...tools} target={onStage} close={()=>{present(undefined);dismiss(presentation)}}/>}
    {(busy||notice) && <div role="status" className="mural-status">{busy?'Salvando…':notice}</div>}
    {discovered && !busy && !notice && <div role="status" className="mural-discovery">
      <button onClick={()=>choose(discovered.id,true)}><Icon name="eye"/>
        <span>Nova pista · {discovered.title}</span><Icon name="arrow"/></button>
      <button className="square" aria-label="Dispensar descoberta" onClick={()=>announce('')}><Icon name="cross"/></button>
    </div>}
  </dialog>
}
