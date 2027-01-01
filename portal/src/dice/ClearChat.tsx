import {useEffect,useId,useRef,useState} from 'react'
import {rpc,type Card,type ChatPage,type State} from './api'

type Selection='all'|'session'|'selected'
type Audience='self'|'everyone'
type Props={
  campaign:string
  state:State
  roll?:Card
  cancel:()=>void
  done:(page:ChatPage,notice:string)=>void
}

export function Trash(){
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/>
  </svg>
}

function Summary({card}:{card:Card}){
  return <span className="dx-roll-caption">
    <b>{card.actor||card.player} · {card.title}</b>
    <small>{card.expression} = {card.final} · {card.session} · {new Date(card.at).toLocaleTimeString('pt-BR')}</small>
  </span>
}

export function ClearChat({campaign,state,roll,cancel,done}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const title=useId(),description=useId()
  // Uma chegada pelo Realtime nunca altera os alvos de uma confirmação aberta.
  const [{master,session,asOf}]=useState(()=>({master:state.master,session:state.rules.session,asOf:state.asOf}))
  const [selection,choose]=useState<Selection>(roll?'selected':'all')
  const [ids,select]=useState<string[]>(roll?[roll.id]:[])
  const [cards,setCards]=useState(state.cards)
  const [more,setMore]=useState(state.cards.length===40)
  const [sending,send]=useState(false),[loading,load]=useState(false),[error,fail]=useState('')
  const inFlight=useRef(false)
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  const rolls=cards.filter(c=>c.expression)
  const disabled=sending||loading||(selection==='selected'&&!ids.length)
  const close=()=>{if(!inFlight.current)cancel()}
  async function earlier(){
    load(true);fail('')
    try{
      const next=await rpc<ChatPage>(campaign,'fetch',{before:cards.at(-1)?.id})
      setCards(all=>[...all,...next.cards])
      setMore(next.cards.length===40)
    }catch(e){fail((e as Error).message)}
    finally{load(false)}
  }
  async function confirm(audience:Audience){
    if(inFlight.current||disabled)return
    inFlight.current=true;send(true);fail('')
    try{
      const result=await rpc<ChatPage & {cleared:boolean}>(campaign,'clear',{
        confirmed:true,audience,selection,asOf,
        session:selection==='session'?session:undefined,
        ids:selection==='selected'?ids:undefined
      })
      if(!result.cleared)throw Error('A limpeza não foi confirmada. Atualize o chat.')
      const action=selection==='all'?'Chat limpo':selection==='session'?'Rolagens da sessão ocultadas':
        ids.length===1?'Rolagem ocultada':'Rolagens selecionadas ocultadas'
      done(result,action+(audience==='self'?' só para você.':' para todos.'))
    }catch(e){
      fail((e as Error).message)
      inFlight.current=false;send(false)
    }
  }
  return <dialog ref={dialog} className="dx-clear" aria-labelledby={title} aria-describedby={description}
    onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="dx-clear-inner">
      <div className="dx-clear-title"><span><Trash/></span><h3 id={title}>Limpar chat de dados?</h3></div>
      <p id={description}>Selecione como deseja limpar o histórico de rolagens.</p>
      {roll?<div className="dx-clear-one"><Summary card={roll}/></div>:master?
        <fieldset className="dx-range" disabled={sending}>
          <legend>Quais rolagens?</legend>
          <label><input type="radio" name="range" checked={selection==='all'} onChange={()=>choose('all')}/>Todas as rolagens do chat</label>
          <label><input type="radio" name="range" checked={selection==='session'} onChange={()=>choose('session')}/>Sessão atual · {session}</label>
          <label><input type="radio" name="range" checked={selection==='selected'} onChange={()=>choose('selected')}/>Selecionar rolagens</label>
        </fieldset>:<p>Só a sua visão do chat será alterada.</p>}
      {!roll&&selection==='selected'&&<>
        <small role="status">{ids.length} de 40 selecionadas</small>
        <div className="dx-pick" role="group" aria-label="Rolagens para remover">
          {rolls.map(c=><label key={c.id}>
            <input type="checkbox" checked={ids.includes(c.id)} disabled={sending||ids.length>=40&&!ids.includes(c.id)}
              onChange={e=>select(e.target.checked?[...ids,c.id]:ids.filter(id=>id!==c.id))}/>
            <Summary card={c}/>
          </label>)}
          {!rolls.length&&<small>Nenhuma rolagem nesta página.</small>}
          {more&&<button type="button" disabled={loading||sending} onClick={()=>void earlier()}>{loading?'Carregando…':'Ver mais antigas'}</button>}
        </div>
      </>}
      <small>As novas rolagens, as mensagens e os pedidos de teste ficam no chat. O histórico e as estatísticas são preservados.</small>
      {error&&<p role="alert">{error}</p>}
      <div className="dx-clear-buttons">
        <button disabled={sending} onClick={close}>Cancelar</button>
        <button disabled={disabled} onClick={()=>void confirm('self')}>Limpar para mim</button>
        {master&&<button className="dx-clear-all" disabled={disabled} onClick={()=>void confirm('everyone')}>Limpar para todos</button>}
      </div>
    </div>
  </dialog>
}
