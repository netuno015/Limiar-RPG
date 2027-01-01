import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {rpc as rollDice} from './dice/api'
import {explain} from './api'
import type {AgentLink, Character} from './database'

export type Mode='classic'|'pd'
type Access={mode:Mode|null;edit:boolean;notes:boolean}
type Entry={id:string;initiative:number}
type Turns={round:number;position:number;order:Entry[];revision:string|null}
type State={mode:Mode|null;links:Record<string,Access>;turns:Turns|null}
type Fields=Record<string,unknown>
export type Shared=Character & {editable:boolean;sharedNotes:boolean}
export type PlayRequest={p_id:string;p_action:string;p_data:Fields}
export async function play(id:string,action:string,data:Fields={}){
  const {data:result,error}=await supabase().rpc('campaign_play',{p_id:id,p_action:action,p_data:data})
  if(error||!result)throw new Error(error?.message||'LINK_GONE')
  return result
}
export async function linkedSheet(campaign:string,id:string,update?:Fields){
  const result=await play(campaign,update?'save':'sheet',{id,...update})
  if(!('owner_id' in result)||result.id!==id)throw new Error('LINK_GONE')
  return result
}
export function usePlayEvents(campaign:string,user:string,refresh:()=>void|Promise<void>,ownSheet=false){
  useEffect(()=>{
    if(!campaign&&!ownSheet)return
    const client=supabase()
    // Uma ficha aberta em Meus agentes também pode participar de um combate.
    const config={schema:'public',table:'play_events',filter:ownSheet?'user_id=eq.'+user:'campaign_id=eq.'+campaign}
    // Uma leitura por vez. Agrupa rajadas de notificações e revalida ao reconectar.
    let active=true,reading=false,pending=false
    const wake=async()=>{
      if(!active||document.hidden)return
      if(reading){pending=true;return}
      reading=true
      try{await refresh()}
      finally{
        reading=false
        if(pending){pending=false;void wake()}
      }
    }
    const channel=client.channel('partida-'+campaign+user)
      .on('postgres_changes',{...config,event:'INSERT'},wake)
      .on('postgres_changes',{...config,event:'UPDATE'},wake)
      .subscribe(s=>{if(s==='SUBSCRIBED')wake()})
    const timer=window.setInterval(wake,15000)
    window.addEventListener('online',wake)
    document.addEventListener('visibilitychange',wake)
    return ()=>{active=false;void client.removeChannel(channel);clearInterval(timer)
      window.removeEventListener('online',wake);document.removeEventListener('visibilitychange',wake)}
  },[campaign,user,refresh,ownSheet])
}
export type PlayReply=State|Shared
export function usePlay(id:string,user:string){
  const [value,set]=useState<State>()
  const [busy,wait]=useState(false),[error,fail]=useState('')
  const token=useRef(0),lock=useRef(false)
  const send=useCallback(async(action:string,data:Fields={})=>{
    if(!id||lock.current)return
    const writing=action!=='read'
    const seq=++token.current
    if(writing){lock.current=true;wait(true);fail('')}
    try{
      const next=await play(id,action,data)
      if(token.current===seq && 'links' in next){set(next);if(!writing)fail('')}
    }catch(e){
      if(seq===token.current){
        if(!writing || (e instanceof Error && ['LINK_GONE','MEMBER_REQUIRED','GM_REQUIRED'].includes(e.message)))set(undefined)
        fail(explain(e))
      }
    }finally{if(writing){wait(false);lock.current=false}}
  },[id])
  const refresh=useCallback(()=>send('read'),[send])
  useEffect(()=>{set(undefined);fail('');refresh();return ()=>{token.current++}},[refresh])
  usePlayEvents(id,user,refresh)
  return {value,send,error,busy,refresh,campaign:id}
}
type Game=ReturnType<typeof usePlay>
export function AgentMode({game,agent}:{game:Game;agent?:AgentLink}){
  const {busy,value,send}=game
  if(!value?.mode)return null
  return <label className="meter-mode">{agent?'Modelo deste agente':'Modelo da campanha'}
    <select disabled={busy} aria-label={agent?'Modelo de '+agent.name:'Modelo da campanha'}
      value={agent?value.links[agent.id]?.mode||'inherit':value.mode}
      onChange={e=>void send('mode',{id:agent?.id,mode:e.target.value})}>
      {agent&&<option value="inherit">Usar modelo da campanha</option>}
      <option value="classic">Tradicional · PV, PE, SAN e DT</option>
      <option value="pd">Alternativo · PV, PD e DT</option>
    </select>
    {!agent&&<small>Alterar aqui aplica o modelo a todos e limpa as escolhas individuais.</small>}
    {!agent&&Object.values(value.links).some(link=>link.mode)&&
      <button type="button" disabled={busy} onClick={()=>void send('mode',{mode:value.mode})}>Usar este modelo em todos os agentes</button>}
  </label>
}
export function AccessOptions({agent,game}:{agent:AgentLink;game:Game}){
  const link=game.value?.links[agent.id]
  if(!link)return null
  return <div className="stack">
    {(['edit','notes'] as const).map(field=><label key={field} className="mural-check">
      <input type="checkbox" checked={link[field]} disabled={game.busy} onChange={e=>{
        const value=e.target.checked
        if(!value||confirm(field==='edit'?'Permitir que o mestre edite a ficha original de '+agent.name+'?':'Compartilhar as anotações da ficha com o mestre desta campanha?'))
          void game.send('access',{id:agent.id,field,value})
      }}/>{field==='edit'?'Permitir edição pelo mestre':'Compartilhar também as anotações pessoais'}
    </label>)}
  </div>
}
export function Combat({game,agents}:{game:Game;agents:AgentLink[]}){
  const turn=game.value?.turns
  const {busy,send}=game
  const [values,set]=useState<Record<string,string>>({})
  const [omitted,omit]=useState<string[]>([])
  const [rolling,wait]=useState(false),[rollError,report]=useState('')
  const last=useRef<{selection:string;nonce:string}|undefined>(undefined)
  if(!turn)return game.error?null:<p role="status">Consultando turnos…</p>
  const {revision,order,round,position}=turn
  const active=order[position]
  const roster=agents.filter(a=>!omitted.includes(a.id))
  return <section className="card stack">
    <h2>{active?'Rodada '+round:'Ordem de iniciativa'}</h2>
    {!active?<form className="stack" onSubmit={e=>{
      e.preventDefault()
      void send('start',{revision,order:roster.map(a=>({id:a.id,initiative:Number(values[a.id]||0)}))})
    }}>
      <p>Marque os participantes e informe as iniciativas. Empates mantêm a ordem da lista.</p>
      <button type="button" disabled={rolling||busy||!roster.length} onClick={async()=>{
        const targets=roster.map(a=>a.id),selection=targets.join(',')
        if(last.current?.selection!==selection)last.current={selection,nonce:crypto.randomUUID()}
        wait(true);report('')
        try{
          const rolled=await rollDice<Record<string,number>>(game.campaign,'batch',{targets,nonce:last.current.nonce,skill:'iniciativa'})
          set(v=>({...v,...Object.fromEntries(Object.entries(rolled).map(([k,n])=>[k,String(n)]))}))
          last.current=undefined
        }catch(e){report((e as Error).message)}finally{wait(false)}
      }}>{rolling?'Rolando…':'Rolar iniciativas no chat'}</button>
      {rollError&&<p role="alert">{rollError}</p>}
      {agents.map(a=><div className="row play-entry" key={a.id}>
        <label className="mural-check"><input type="checkbox" checked={!omitted.includes(a.id)}
          onChange={e=>omit(e.target.checked?omitted.filter(v=>v!==a.id):[...omitted,a.id])}/>{a.name}</label>
        <input type="number" min={-200} max={999} disabled={omitted.includes(a.id)} value={values[a.id]??'0'}
          aria-label={'Iniciativa de '+a.name} onChange={e=>set({...values,[a.id]:e.target.value})}/>
      </div>)}
      {!agents.length&&<p>Vincule um agente para iniciar o combate.</p>}
      <button className="primary" disabled={busy||rolling||!roster.length}>Iniciar combate</button>
    </form>:<>
      <ol className="stack">{order.map((a,i)=><li className="row play-entry" key={a.id} aria-current={i===position?'step':undefined}>
        <span>{i===position?'Em turno · ':''}{agents.find(v=>v.id===a.id)?.name||'Desvinculado · encerre o combate'}</span>
        <b>{a.initiative}</b>
      </li>)}</ol>
      <div className="actions">
        <button disabled={busy} className="primary" onClick={()=>void send('next',{revision})}>Próximo turno</button>
        <button disabled={busy} onClick={()=>{if(confirm('Voltar à primeira rodada e ao primeiro participante? Os limites por turno serão restaurados sem alterar os saldos, as condições ou a iniciativa.'))void send('restart',{revision,confirmed:true})}}>Resetar turnos</button>
        <button disabled={busy} onClick={()=>{if(confirm('Encerrar o combate e liberar uma nova ordem de iniciativa?'))void send('finish',{revision})}}>Encerrar combate</button>
      </div>
    </>}
  </section>
}
