import { useState } from 'react'
import { Icon, Modal, date } from './UI'
import { Evidence } from './MuralCanvas'
import type { Clue } from './muralApi'
import type { Entry, Tools, Command } from './investigationApi'

export const writable=({board}:Tools)=>board.master || board.allow_notes
export const change=(entry:Entry,action:'toggle'|'complete'='toggle'):Command=>({action,id:entry.id,revision:entry.revision})

export function Author({item}:{item:Entry}){
  return <small>{item.mine?'Você':item.name} · {date(item.at)}</small>
}

export function References({item,tools}:{item:Entry;tools:Tools}){
  return <div className="case-refs">{item.refs.map(id=>{
    const clue=tools.board.clues.find(c=>c.id===id)
    return clue && <button key={id} onClick={()=>tools.choose(id)}><Icon name="evidence"/>{clue.title}</button>
  })}</div>
}

export function TextAction({tools,label,button,command,initial='',onSave,required=true}:
  {tools:Tools;label:string;button:string;command:Command;initial?:string;onSave?:()=>void;required?:boolean}){
  const [text,set]=useState(initial)
  return <form onSubmit={e=>{
    e.preventDefault()
    void tools.run({...command,body:text}).then(ok=>{if(ok){set('');onSave?.()}})
  }}>
    <label>{label}<textarea required={required} rows={2} maxLength={4000} value={text} disabled={tools.busy}
      onChange={e=>set(e.target.value)}/></label>
    <button className="primary" disabled={tools.busy||(required&&!text.trim())}>{button}</button>
  </form>
}

export function Reactions(tools:Tools & {target:string;canPresent?:boolean}){
  const {data,busy,run,target,canPresent}=tools
  const vote=data.items.find(i=>i.kind==='vote' && i.target===target)
  const counts=data.votes[target]
  const replies=data.items.filter(i=>i.kind==='reply' && i.target===target)
  const [respond,show]=useState(false)
  return <div className="case-reactions">
    <div className="case-votes" aria-label="Votação">
      {([1,-1] as const).map(choice=><button key={choice} aria-pressed={vote?.choice===choice}
        disabled={busy||!writable(tools)} title="Toque de novo para retirar seu voto"
        onClick={()=>void run({action:'vote',target,choice:vote?.choice===choice?0:choice,revision:vote?.revision??0})}>
        {choice===1?'Concordo':'Discordo'} <b>{(choice===1?counts?.yes:counts?.no)??0}</b>
      </button>)}
    </div>
    <div className="mural-buttons">
      <button aria-expanded={respond} onClick={()=>show(!respond)}>Complementos · {replies.length}</button>
      {canPresent && writable(tools) && tools.board.published && <button disabled={busy}
        onClick={()=>{if(confirm('Apresentar esta conclusão aos participantes conectados?'))void run({action:'present',target})}}>
        <Icon name="present"/>Apresentar</button>}
    </div>
    {respond && <>
      {writable(tools) && <TextAction tools={tools} label="Complementar a discussão" button="Enviar complemento" command={{action:'reply',target}}/>}
      {replies.map(i=><div key={i.id} className="case-reply"><Author item={i}/><p className="prose">{i.body}</p></div>)}
    </>}
  </div>
}

export function Presentation(tools:Tools & {target:string;close:()=>void}){
  const {data,board,target,scope,close}=tools
  const deduction=data.items.find(i=>i.kind==='deduction' && i.id===target)
  const entry=deduction||board.notes.find(n=>n.id===target && n.kind==='theory')
  const clues=board.clues.filter(c=>deduction?.refs.includes(c.id))
  if(!entry || (deduction && clues.length!==deduction.refs.length))return null
  return <Modal wide title={deduction?'Apresentação da dedução':'Apresentação da teoria'} close={close}>
    <div className="case-slides">
      <small>{board.name} · {entry.name}</small>
      <p className="prose">{entry.body}</p>
      {!!clues.length && <div>{clues.map(clue=><article className="case-card" key={clue.id}>
        <strong>{clue.title}</strong>
        {clue.mime?.startsWith('image/') && <Evidence scope={scope} clue={clue} thumbnail/>}
        <p className="prose">{clue.body}</p>
      </article>)}</div>}
    </div>
    <Reactions {...tools} canPresent={false}/>
    <button onClick={close}>Voltar ao mural</button>
  </Modal>
}

export function Connect({tools,first}:{tools:Tools;first?:string}){
  const {board,data,busy,run}=tools
  const [source,select]=useState(first||'')
  const [target,pick]=useState('')
  if(!writable(tools))return null
  if(data.common.length<2)return <small>É preciso ter duas pistas reveladas a todos para traçar uma conexão.</small>
  return <form onSubmit={e=>{
    e.preventDefault()
    const form=e.currentTarget, values=new FormData(form)
    void run({action:'thread',refs:[source,target],body:values.get('description'),color:values.get('color')})
      .then(ok=>{if(ok){pick('');select(first||'');form.reset()}})
  }}>
    {!first&&<label>Primeira evidência<select required value={source} onChange={e=>{select(e.target.value);pick('')}}>
      <option value="">Selecione uma pista</option>
      {board.clues.filter(c=>data.common.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
    </select></label>}
    <label>Outra evidência<select required value={target} onChange={e=>pick(e.target.value)}>
      <option value="">Selecione uma pista</option>
      {board.clues.filter(c=>c.id!==source&&data.common.includes(c.id)).map(c=><option value={c.id} key={c.id}>{c.title}</option>)}
    </select></label>
    <label>Cor da conexão<input type="color" name="color" defaultValue="#bd9eff"/></label>
    <label>Descrição da conexão<textarea required name="description" rows={2} maxLength={4000}/></label>
    <button disabled={busy||!target||!source} className="primary">Criar conexão</button>
  </form>
}

export function ClueActions(tools:Tools & {clue:Clue}){
  const {data,clue,run,busy,board}=tools
  const related=data.items.filter(i=>i.refs.includes(clue.id))
  const star=related.find(i=>i.kind==='favorite')
  const found=related.find(i=>(i.kind==='found'||i.kind==='evidence')&&i.mine)
  const isPublic=data.common.includes(clue.id)
  const threads=related.filter(i=>i.kind==='thread')
  const comments=related.filter(i=>i.kind==='comment')
  if(board.master && !isPublic)return null
  return <>
    <div className="mural-buttons">
      <button disabled={busy} aria-pressed={!!star} onClick={()=>void run(star?change(star):{action:'favorite',refs:[clue.id]})}>
        <Icon name="star"/>{star?'Favorita':'Favoritar'}</button>
      {writable(tools)&&<button disabled={busy||!!found} onClick={()=>void run({action:'found',refs:[clue.id]})}>
        {found?'Descoberta registrada':'Registrar descoberta'}</button>}
    </div>
    {threads.map(i=><div key={i.id} className="case-card">
      <Author item={i}/><p className="case-thread prose" style={{borderColor:i.color||undefined}}>{i.body}</p>
      <References tools={tools} item={{...i,refs:i.refs.filter(id=>id!==clue.id)}}/>
      {i.mine && writable(tools) && <button disabled={busy} onClick={()=>void run(change(i))}>Remover conexão</button>}
    </div>)}
    {isPublic && writable(tools) && data.common.length>1 && <details className="case-connect">
      <summary>Conectar evidências</summary>
      <Connect tools={tools} first={clue.id}/>
    </details>}
    <h3>Comentários · {comments.length}</h3>
    <small>{isPublic?'Discussão visível para a equipe.':'Somente quem recebeu esta pista pode ver os comentários.'}</small>
    {writable(tools)&&<TextAction tools={tools} label="Comentário" button="Comentar" command={{action:'comment',refs:[clue.id]}}/>}
    {comments.map(i=><div className="case-card" key={i.id}><Author item={i}/><p className="prose">{i.body}</p>
      {i.mine&&writable(tools)&&<button disabled={busy} onClick={()=>void run(change(i))}>Retirar comentário</button>}</div>)}
  </>
}
