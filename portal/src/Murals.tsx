import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useUser } from './auth'
import { isId } from './paths'
import { Icon, Modal } from './UI'
import { supabase } from './supabase'
import { listing, message, writeBoard, type Listing, type Signal } from './muralApi'
import { MuralWindow } from './MuralWindow'
import { PhoneHub } from './phone/PhoneHub'
import { PhoneRevision } from './phone/clock'
import { DiceHub } from './dice/DiceHub'
import { SurfaceButton, SurfaceSample } from './MuralSurface'

const Session=createContext<{revision:number;open:(id:string)=>void}>({revision:0,open:()=>{}})

// Uma apresentação cobre a campanha ou a ficha vinculada sem desmontar o editor em uso.
export function LiveMurals({children}:{children:ReactNode}) {
  const {id:user}=useUser()
  const {pathname,search}=useLocation()
  const campaign=pathname.match(/^\/campanhas\/([^/]+)\/?$/)?.[1] ||
    (pathname.startsWith('/fichas/')?new URLSearchParams(search).get('campanha'):null) || ''
  const key=user+'/'+campaign
  const [revision,tick]=useState(0)
  const [phoneRevision,notify]=useState(0)
  const agent=pathname.match(/^\/fichas\/([^/]+)\/?$/)?.[1]||''
  const [opened,setOpened]=useState<{key:string;id:string;token?:string}|null>(null)
  const active=opened?.key===key?opened.id:null
  const showing=useRef(false)
  showing.current=!!active
  useEffect(()=>{
    setOpened(null)
    if(!isId(campaign))return
    const api=supabase()
    let alive=true, running=false, repeat=false, ready=false, previous:Signal|null=null
    const sync=async()=>{
      if(!alive)return
      // Uma única consulta em curso. Se houver um evento durante a leitura,
      // releia depois, inclusive quando a primeira apresentação ainda não chegou.
      if(running){repeat=true;return}
      running=true
      try {
        const {data,error}=await api.from('mural_events').select('*').eq('user_id',user).eq('campaign_id',campaign).maybeSingle()
        if(!alive)return
        if(error){ if(showing.current)tick(n=>n+1);return }
        if(ready && data?.presentation && data.presentation!==previous?.presentation && data.board_id)
          setOpened({key,id:data.board_id,token:data.presentation})
        if(previous?.revision!==data?.revision || (!data && showing.current))tick(n=>n+1)
        if(ready&&previous?.phone_revision!==data?.phone_revision)notify(n=>n+1)
        previous=data
        ready=true
      }finally{
        running=false
        if(repeat){repeat=false;void sync()}
      }
    }
    void sync()
    const channel=api.channel('murais-'+campaign+'-'+user)
    for(const event of ['INSERT','UPDATE'] as const){
      // O payload nunca abre o mural diretamente. Releia o sinal autenticado no servidor.
      const filter={schema:'public',table:'mural_events',filter:'user_id=eq.'+user}
      if(event==='INSERT')channel.on('postgres_changes',{...filter,event:'INSERT'},()=>void sync())
      else channel.on('postgres_changes',{...filter,event:'UPDATE'},()=>void sync())
    }
    channel.subscribe(status=>{if(status==='SUBSCRIBED' && alive)void sync()})
    const wake=()=>{if(!document.hidden) void sync()}
    const reconnect=()=>{tick(n=>n+1);void sync()}
    const timer=window.setInterval(wake,12000)
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',reconnect)
    return ()=>{
      alive=false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('online',reconnect)
      void api.removeChannel(channel)
    }
  },[campaign,user,key])
  return <Session.Provider value={{revision,open:id=>setOpened({key,id})}}>
    <PhoneRevision.Provider value={phoneRevision}>{children}</PhoneRevision.Provider>
    {isId(campaign)&&<DiceHub key={'dice/'+key+'/'+agent} campaign={campaign} user={user} initial={agent} mural={!!active}/>}
    {(isId(campaign)||isId(agent))&&<PhoneHub key={key+'/'+agent} campaign={isId(campaign)?campaign:null}
      agent={isId(agent)?agent:null} revision={phoneRevision} mural={!!active}/>}
    {active && <MuralWindow key={key+active} campaign={campaign} id={active} revision={revision} presentation={opened?.token}
      close={()=>{setOpened(null);tick(n=>n+1)}}/>}
  </Session.Provider>
}

export function Murals({campaign,master}:{campaign:string;master:boolean}) {
  const {revision,open}=useContext(Session)
  const [boards,set]=useState<Listing['boards']>()
  const [surface,paint]=useState<Listing['surface']>()
  const [creating,create]=useState(false)
  const [manage,select]=useState<Listing['boards'][number]>()
  const [confirming,ask]=useState(false)
  const [notice,tell]=useState('')
  const [removeError,warn]=useState('')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    let live=true
    void listing(campaign).then(result=>{if(live){set(result.boards);paint(result.surface);fail('')}})
      .catch(e=>{if(live){set(undefined);paint(undefined);fail(message(e))}})
    return ()=>{live=false}
  },[campaign,revision,attempt])
  function cancel(){
    if(busy)return
    select(undefined)
    ask(false)
    warn('')
  }
  async function remove(){
    if(!master || !manage?.version || busy || !confirming)return
    wait(true)
    warn('')
    try{
      await writeBoard(campaign,{id:manage.id,version:manage.version},'delete',{confirmed:true})
      set(list=>list?.filter(b=>b.id!==manage.id))
      tell('Mural “'+manage.name+'” excluído.')
      select(undefined)
      ask(false)
      retry(n=>n+1)
    }catch(e){
      warn(e instanceof Error && e.message==='mural_conflict'?
        'O mural mudou. Cancele e confira a versão atual antes de excluir.':message(e))
      retry(n=>n+1)
    }finally{wait(false)}
  }
  async function start(fields:FormData){
    if(busy)return
    wait(true)
    fail('')
    try{
      const result=await writeBoard(campaign,null,'create',{name:fields.get('name'),description:fields.get('description'),allow_notes:fields.has('allow_notes')})
      create(false)
      open(result.id)
      retry(n=>n+1)
    }catch(e){fail(message(e))}
    finally{wait(false)}
  }
  return <section className="stack mural-shelf">
    <div className="row surface-bar">
      <h2>{master?'Meus murais de investigação':'Murais de investigação'}</h2>
      {master && surface && <SurfaceButton campaign={campaign} surface={surface} disabled={busy}
        update={value=>{paint(value);retry(n=>n+1)}}/>}
      {master && <button className="primary" onClick={()=>{fail('');create(true)}}><Icon name="plus"/>Criar mural</button>}
    </div>
    {error && !creating && <p role="alert">{error} <button onClick={()=>retry(n=>n+1)}>Tentar novamente</button></p>}
    {notice && <p role="status">{notice}</p>}
    {!boards && !error && <p role="status">Consultando murais…</p>}
    {boards && !boards.length && <div className="card mural-empty"><Icon name="thread"/>
      <h3>{master?'Abra uma nova investigação':'Nenhum mural publicado'}</h3>
      <p>{master?'Reúna documentos, conecte as evidências e escolha o que cada jogador pode descobrir.':'Quando o mestre apresentar um mural, ele abrirá nesta tela.'}</p>
    </div>}
    <div className="mural-shelves">
      {boards?.map((b,i)=><article className="mural-case" key={b.id}>
        <button className="mural-cover" onClick={()=>open(b.id)}>
        <SurfaceSample model={surface?.model||'normal'} number={i+1}/>
        <span className="mural-caption"><small>{b.published?'Publicado':'Rascunho'} · {b.count} {b.count===1?'pista':'pistas'}</small>
          <strong>{b.name}</strong>{b.description && <span>{b.description}</span>}
          <b>Abrir mural <Icon name="arrow"/></b></span>
        </button>
        {master && <button className="mural-options square" aria-label={'Gerenciar mural '+b.name} aria-haspopup="dialog"
          onClick={()=>{select(b);tell('')}}><Icon name="dots"/></button>}
      </article>)}
    </div>
    {master && manage && (confirming?
      <Modal key="delete" title="Excluir mural" close={cancel}>
        <p>Tem certeza de que deseja excluir permanentemente o mural “{manage.name}”?</p>
        <p>As pistas, arquivos, fios, teorias, cadernos e segredos deste mural serão apagados para todos. Esta ação não pode ser desfeita.</p>
        {removeError && <p role="alert">{removeError}</p>}
        <div className="actions">
          <button disabled={busy} onClick={cancel}>Cancelar</button>
          <button className="danger" disabled={busy||!manage.version} onClick={()=>void remove()}>
            {busy?'Excluindo…':'Excluir permanentemente'}
          </button>
        </div>
      </Modal>:
      <Modal key="manage" title={manage.name} close={cancel}>
        <button onClick={()=>{open(manage.id);cancel()}}>Abrir mural</button>
        <button className="danger" onClick={()=>ask(true)}>Excluir mural</button>
      </Modal>)}
    {creating && <Modal title="Criar mural" close={()=>{if(!busy)create(false)}}>
      <form onSubmit={e=>{e.preventDefault();void start(new FormData(e.currentTarget))}}>
        <label>Nome do mural<input autoFocus required name="name" maxLength={100} placeholder="Sanatório abandonado"/></label>
        <label>Descrição<textarea name="description" rows={3} maxLength={1600}/></label>
        <label className="mural-check"><input type="checkbox" name="allow_notes"/>Permitir teorias e anotações dos jogadores</label>
        <small>O mural começa em rascunho. Ao publicar, todos os membros verão o nome e a descrição.</small>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">{busy?'Criando…':'Criar mural'}</button>
      </form>
    </Modal>}
  </section>
}
