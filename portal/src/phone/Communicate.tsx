import {useEffect,useRef,useState} from 'react'
import {stamp,type Model,type Message,type Fields} from './api'
import {Evidence} from './Evidence'
import {Attachment,Upload} from './media'
import {Recorder} from './Tools'
import {ContactCard,Dialer,MessageActions,RoomOptions} from './apps/Comms'

export function Contacts({model:m,mode,chat}:{model:Model;mode:'contacts'|'calls';chat:(peers:string[])=>void}){
 const {state:s,device,run,name,dial}=m
 const [number,numberTo]=useState(m.context||''),[label,type]=useState(''),[anonymous,hide]=useState(false)
 const [editing,edit]=useState('')
 return <>
  {mode==='calls'?<><Dialer m={m}/>
   {device.npc&&<label><input type="checkbox" checked={anonymous} onChange={e=>hide(e.target.checked)}/> Ocultar meu número</label>}
   <small>As chamadas usam o microfone apenas após confirmação. O número oculto é um recurso narrativo.</small>
  </>:<form className="ph-box" onSubmit={async e=>{
    e.preventDefault()
    if(await run('contact',{number,label,blocked:s.contacts.find(c=>c.peer===editing)?.blocked})){type('');numberTo('');edit('')}
  }}>
    <label>Nome<input value={label} required maxLength={48} onChange={e=>type(e.target.value)}/></label>
    <label>Número fictício<input placeholder="L-12345678" value={number} readOnly={!!editing} required maxLength={18} onChange={e=>numberTo(e.target.value)}/></label>
    <button disabled={!label.trim()||!number.trim()}>{editing?'Atualizar contato':'Salvar contato'}</button>
    {editing&&<button type="button" onClick={()=>{edit('');type('');numberTo('')}}>Cancelar</button>}
  </form>}
  <small>Linhas da campanha</small>
  {[...s.people].sort((a,b)=>Number(!!s.contacts.find(t=>t.peer===b.id)?.details?.favorite)-Number(!!s.contacts.find(t=>t.peer===a.id)?.details?.favorite)).map(p=>{
    const contact=s.contacts.find(c=>c.peer===p.id)
    return <article className="ph-box" key={p.id}><strong>{name(p.id)}</strong><small>{p.number}</small>
      <div className="ph-row">
       <button disabled={!s.signal||contact?.blocked||!!s.live} onClick={()=>dial(p.id,anonymous)}>Ligar</button>
       <button disabled={!s.signal||contact?.blocked} onClick={()=>chat([p.id])}>Conversar</button>
       {mode==='contacts'&&<>
        <button onClick={()=>{edit(p.id);type(name(p.id));numberTo(p.number);document.querySelector('.ph-body')?.scrollTo(0,0)}}>{contact?'Editar':'Adicionar'}</button>
        <button onClick={()=>void run('contact',{number:p.number,label:name(p.id),blocked:!contact?.blocked})}>{contact?.blocked?'Desbloquear':'Bloquear'}</button>
        {contact&&<button onClick={()=>{if(confirm('Excluir o contato e retirar o bloqueio?'))void run('forget',{peer:p.id})}}>Excluir</button>}
       </>}
      </div>
      <ContactCard m={m} peer={p.id}/>
      {mode==='contacts'&&contact&&<Evidence model={m} source={{contact:p.id}}/>}
    </article>
  })}
  {mode==='calls'&&<><small>Histórico de chamadas</small>{s.calls.map(l=><div key={l.id} className="ph-box">
    <b>{l.outgoing?'↗':'↙'} {name(l.peer)}</b><small>{stamp(l.created)} · {l.answered?'Atendida':l.ended||Date.parse(l.deadline)<m.now?'Não atendida':'Chamando'}</small>
  </div>)}</>}
 </>
}

export function Chat({model:m,room,choose,chat,visible,send,pending}:{model:Model;room:string;choose:(id:string)=>void;
 chat:(peers:string[],title?:string)=>void;visible:boolean;send:(v:Fields)=>Promise<boolean>;pending:number}){
 const {state:s,run,name,device}=m
 const [peers,pick]=useState<string[]>([]),[title,rename]=useState(''),[text,type]=useState('')
 const [file,attach]=useState(''),[at,schedule]=useState(''),[ttl,expiry]=useState(0)
 const [quote,reply]=useState<Message>(),[once,only]=useState(false),[archive,archived]=useState(false)
 const [trash,bin]=useState(false),[selection,select]=useState<string[]>([]),[selecting,mode]=useState(false)
 async function discard(action:'mine'|'all'|'clear'|'trash'){
    if(!confirm({mine:'Apagar as mensagens selecionadas apenas para mim?',all:'Apagar para todos as mensagens selecionadas?',clear:'Limpar permanentemente meu histórico desta conversa?',trash:'Mover a conversa para minha lixeira?'}[action]))return
    const r=action==='trash'?await run('m2_trash',{room,on:true}):await run('m2_hide',{room,ids:selection,clear:action==='clear',everyone:action==='all'})
    if(!r)return
    select([]);mode(false);put([]);older(false)
    if(action==='trash')choose('')
 }
 const [extra,details]=useState<Fields>({}),[variants,vary]=useState<Record<string,string>>({})
 const [messages,put]=useState<Message[]>([]),[more,older]=useState(false),[busy,wait]=useState(false)
 const typing=useRef(0),tip=useRef<HTMLDivElement>(null),last=useRef(''),[loaded,ready]=useState(false)
 const current=s.rooms.find(x=>x.id===room)
 const corrupt=s.events.find(e=>e.kind==='corrupt'&&Date.parse(e.ends)>m.now)
 useEffect(()=>{
   if(!room||!visible||!s.signal)return
   let active=true
   void run<{messages:Message[]}>('history',{room},true).then(r=>{
     if(!active)return
     ready(true)
     if(!r){put([]);return}
     put(old=>{
       const first=r.messages[0]
       const keep=first&&r.messages.length===40?old.filter(x=>BigInt(x.id)<BigInt(first.id)&&!x.vanish):[]
       return [...keep,...r.messages]
     })
     if(!last.current)older(r.messages.length===40)
     const recent=r.messages.at(-1)
     if(recent&&last.current!==recent.id){last.current=recent.id;requestAnimationFrame(()=>tip.current?.scrollIntoView({block:'nearest'}))}
     if(current?.unread&&document.visibilityState==='visible')void run('seen',{room})
   })
   return ()=>{active=false}
 },[s,room,visible,run,current])
 if(!room)return <>
   <details className="ph-box">
    <summary>Nova conversa ou grupo</summary>
    {s.people.map(p=><label key={p.id}><input type="checkbox" checked={peers.includes(p.id)} onChange={()=>pick(peers.includes(p.id)?peers.filter(i=>i!==p.id):[...peers,p.id])}/> {name(p.id)}</label>)}
    <input aria-label="Nome do grupo" placeholder="Nome do grupo" maxLength={60} value={title} onChange={e=>rename(e.target.value)}/>
    <button disabled={!peers.length||!s.signal||peers.length>1&&!title.trim()} onClick={()=>chat(peers,title.trim())}>Iniciar conversa</button>
   </details>
   {!s.signal?<small>Sem sinal. As conversas voltam ao reconectar.</small>:!s.rooms.length&&<small>Você ainda não tem conversas.</small>}
   {s.rooms.some(t=>t.prefs?.archive)&&<button onClick={()=>archived(!archive)}>{archive?'Voltar às conversas':'Arquivadas'}</button>}
   <button onClick={()=>bin(!trash)}>{trash?'Voltar à caixa':'Lixeira'}</button>
   {s.rooms.filter(t=>!!t.discarded===trash&&(trash||!!t.prefs?.archive===archive)).sort((a,b)=>Number(!!b.prefs?.pinned)-Number(!!a.prefs?.pinned)).map(r=><button key={r.id} className="ph-box ph-conversation" onClick={()=>trash?void run('m2_trash',{room:r.id,on:false}):choose(r.id)}>
     <b>{trash&&'Restaurar · '}{r.title||name(r.peers[0])}</b>
     {r.unread>0&&<span className="ph-unread" role="img" aria-label={r.unread===1?'1 mensagem não lida':r.unread+' mensagens não lidas'}>
       {r.unread>99?'99+':r.unread}
     </span>}
     <small>{r.typing&&Date.parse(r.typing)>m.now?'Digitando…':r.latest?stamp(r.latest):'Conversa aberta'}</small>
   </button>)}
   {!!pending&&<small>{pending} envio(s) em fila nesta aba.</small>}
 </>
 return <>
   <div className="ph-row"><button onClick={()=>choose('')}>Conversas</button><b>{current?.title||name(current?.peers[0])}</b></div>
   <details><summary>Gerenciar mensagens</summary>
    <button onClick={()=>{mode(!selecting);select([])}}>{selecting?'Cancelar seleção':'Selecionar mensagens'}</button>
    <button onClick={()=>void discard('clear')}>Limpar histórico para mim</button>
    <button onClick={()=>void discard('trash')}>Excluir conversa</button>
   </details>
   {selecting&&<div className="ph-row"><button disabled={!selection.length} onClick={()=>void discard('mine')}>Apagar para mim · {selection.length}</button>
    <button disabled={!selection.length||selection.some(id=>messages.find(a=>a.id===id)?.sender!==device.id)} onClick={()=>void discard('all')}>Apagar para todos</button></div>}
   {current&&<RoomOptions m={m} r={current}/>}
   {current?.grouped&&<small>{current.peers.map(name).join(', ')}</small>}
   {more&&<button disabled={busy} onClick={async()=>{
     wait(true);const r=await run<{messages:Message[]}>('history',{room,before:messages[0]?.id},true);wait(false)
     if(r){put(old=>[...r.messages,...old]);older(r.messages.length===40)}
   }}>Mensagens anteriores</button>}
   {!loaded&&s.signal&&<small>Consultando histórico…</small>}
   <div className="app-thread" data-wall={current?.prefs?.wall}>{messages.filter(x=>!x.vanish||Date.parse(x.vanish)>m.now).map(x=>{
     const mine=x.sender===device.id
     return <article key={x.id} className="ph-bubble" data-mine={mine}>
      {selecting&&<label><input type="checkbox" checked={selection.includes(x.id)} onChange={()=>select(selection.includes(x.id)?selection.filter(id=>id!==x.id):[...selection,x.id])}/> Selecionar</label>}
      {!mine&&<b>{x.sender?name(x.sender):'Anônimo'}</b>}{x.quote&&<blockquote>{x.quote}</blockquote>}{x.details?.forward&&<small>Encaminhada</small>}{x.details?.edited&&<small>Editada</small>}
      <p>{x.details?.corrupt?'▓ ▓▓▒ ▒▓▒':corrupt?x.body.split('').map((c,i)=>(i+Math.floor(m.now/1000/corrupt.frequency))%Math.max(2,Math.ceil(110/corrupt.intensity))===0?'▓':c).join(''):x.body}</p>
      <Attachment run={run} files={s.files} id={x.file_id}/>
      <small>{stamp(x.sent)}{mine?(x.seen?' · Lida por '+x.seen:x.delivered?' · Entregue a '+x.delivered:' · Enviada'):''}</small>
      <MessageActions m={m} room={room} msg={x} reply={reply} visible={visible}/>
      {x.once||x.details?.deleted||x.details?.corrupt?null:x.vanish?<small>Expira em {Math.max(0,Math.ceil((Date.parse(x.vanish)-m.now)/1000))} s</small>:<Evidence model={m} source={{message:x.id}}/>}
     </article>
   })}
   </div><div ref={tip}/>
   {current?.typing&&Date.parse(current.typing)>m.now&&<small>Digitando…</small>}
   {!!pending&&<small>Envios pendentes nesta aba · {pending}</small>}
   <form className="ph-box ph-compose" onSubmit={async e=>{
     e.preventDefault();if(busy||!text.trim()&&!file)return
     wait(true)
     const fields={room,body:text,once,ttl,details:{...extra,reply:quote?.id,...(device.npc&&Object.keys(variants).length?{variants}:{})},file:file||undefined,nonce:crypto.randomUUID(),...(device.npc?{at:at?new Date(at).toISOString():undefined,ttl}:{})}
     if(await send(fields)){type('');attach('');schedule('');expiry(0);only(false);reply(undefined);details({});vary({});if(at)m.report('Mensagem agendada.')}
     wait(false)
   }}>
    {quote&&<button type="button" onClick={()=>reply(undefined)}>× Resposta · {quote.body.slice(0,50)}</button>}
    <details><summary>{file?'Com arquivo':device.npc?'Anexar ou agendar':'Anexar arquivo'}</summary>
     <select aria-label="Anexo" value={file} onChange={e=>attach(e.target.value)}><option value="">Sem arquivo</option>{s.files.filter(f=>f.own).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
     <Upload run={run} report={m.report} after={attach}/>
     <label><input type="checkbox" checked={once} onChange={e=>only(e.target.checked)}/> Visualização única</label>
     {!device.npc&&<label>Expirar após (s) · 0 mantém<input type="number" min="0" max="86400" value={ttl} onChange={e=>expiry(+e.target.value)}/></label>}
     {s.config?.where&&<button type="button" onClick={()=>{type(s.config!.where);details({...extra,location:s.config?.where})}}>Compartilhar localização fictícia</button>}
     {device.npc&&<>
       <label><input type="checkbox" checked={!!extra.anonymous} onChange={e=>details({...extra,anonymous:e.target.checked})}/> Mensagem anônima</label>
       <label><input type="checkbox" checked={!!extra.corrupt} onChange={e=>details({...extra,corrupt:e.target.checked})}/> Texto corrompido</label>
       <button type="button" onClick={()=>void run('typing',{room},true)}>Simular digitação</button>
       {current?.peers.map(id=><label key={id}>Versão para {name(id)}<input value={variants[id]||''} maxLength={1800} onChange={e=>{const next={...variants};if(e.target.value)next[id]=e.target.value;else delete next[id];vary(next)}}/></label>)}
       <label>Agendar envio<input type="datetime-local" value={at} onChange={e=>schedule(e.target.value)}/></label>
       <label>Expirar após (s) · 0 mantém<input type="number" min="0" max="86400" value={ttl} onChange={e=>expiry(+e.target.value)}/></label>
     </>}
    </details>
    <textarea rows={2} maxLength={2000} aria-label="Mensagem de texto" placeholder="Escrever mensagem" value={text} onChange={e=>{
      type(e.target.value)
      if(s.signal&&navigator.onLine&&Date.now()-typing.current>2400){typing.current=Date.now();void run('typing',{room},true)}
    }}/>
    <button className="ph-main" disabled={busy||!text.trim()&&!file}>{at?'Agendar':'Enviar'}</button>
   </form>
   <details><summary>Gravar mensagem de voz</summary><Recorder model={m} after={attach} activeApp={visible}/></details>
 </>
}
