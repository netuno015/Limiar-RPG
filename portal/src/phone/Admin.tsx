import {useCallback,useContext,useEffect,useRef,useState,type FormEvent} from 'react'
import {PhoneRevision} from './clock'
import {call,effects,focusPhone,reason,stamp,type Fields,type Management,type EventKind} from './api'
import './phone.css'
import {Console} from './os/Console'

const kinds=Object.keys(effects) as EventKind[]
export function Admin({campaign}:{campaign:string}){
 const phoneRevision=useContext(PhoneRevision)
 const [data,set]=useState<Management>(),[error,report]=useState(''),[busy,wait]=useState(false)
 const [selected,select]=useState<string[]>([]),[kind,mode]=useState<EventKind>('glitch')
 const [catalog,type]=useState('app'),[name,rename]=useState(''),[notice,tell]=useState('')
 const [command,choose]=useState('battery'),[file,attach]=useState(''),[loading,reload]=useState(0)
 const seq=useRef(0)
 const refresh=useCallback(async()=>{
   const key=++seq.current
   try{const r=await call<Management>(campaign,null,'admin');if(key===seq.current){set(r);report('')}}
   catch(e){
     if(key!==seq.current)return
     // Uma queda de rede durante uma atualização não deve apagar os formulários em edição.
     if(!(e instanceof Error&&e.message==='network'))set(undefined)
     report(reason(e))
   }
 },[campaign])
 useEffect(()=>{
   void refresh()
   const live=()=>{void refresh()}
   const wake=()=>{if(!document.hidden)live()}
   window.addEventListener('limiar-phone-refresh',live)
   window.addEventListener('online',live)
   document.addEventListener('visibilitychange',wake)
   return ()=>{
     seq.current++
     window.removeEventListener('limiar-phone-refresh',live)
     window.removeEventListener('online',live)
     document.removeEventListener('visibilitychange',wake)
   }
 },[refresh,loading,phoneRevision])
 async function run(op:string,fields:Fields={}){
   if(busy)return
   wait(true);report('');tell('')
   try{
     const result=await call(campaign,null,op,fields)
     await refresh()
     if(op==='npc'){rename('');focusPhone(result.id)}
     else window.dispatchEvent(new Event('limiar-phone-refresh'))
     tell('Alteração salva na campanha.')
   }catch(e){report(reason(e))}finally{wait(false)}
 }
 if(!data)return <div className="card">{error||'Abrindo dispositivos…'} {error&&<button onClick={()=>reload(n=>n+1)}>Tentar novamente</button>}</div>
 const agents=data.phones.filter(d=>!d.npc),npcs=data.phones.filter(d=>d.npc)
 const targets=agents.filter(a=>selected.includes(a.id)).map(a=>a.id)
 function submit(e:FormEvent<HTMLFormElement>,op:string){
   e.preventDefault()
   const v=Object.fromEntries(new FormData(e.currentTarget))
   if(op==='control')void run(op,{targets,[command]:v.value})
   if(op==='effect')void run(op,{...v,targets,kind,file:['file','wall'].includes(kind)?file||null:null,
     at:v.at?new Date(String(v.at)).toISOString():null})
   if(op==='catalog')void run(op,{...v,kind:catalog,file:v.file||null})
 }
 return <section className="ph-admin stack">
   <div className="row"><div><small>Central do mestre</small><h2>Gerenciamento de Dispositivos</h2></div>
     <button disabled={busy} onClick={()=>void refresh()}>Atualizar</button></div>
   {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   <Console campaign={campaign} base={data} targets={targets}>
   <section className="card stack">
    <h3>Linhas dos personagens</h3>
    <div className="actions">
     <button onClick={()=>select(agents.map(a=>a.id))}>Selecionar todos</button><button onClick={()=>select([])}>Limpar seleção</button>
    </div>
    <div className="ph-targets">{agents.map(p=><label key={p.id}>
      <input type="checkbox" checked={targets.includes(p.id)} onChange={()=>select(targets.includes(p.id)?targets.filter(i=>i!==p.id):[...targets,p.id])}/>
      <span>{p.label} · {p.number}<small>{p.battery}% · {p.signal?'Com sinal':'Sem sinal'} · {p.suspended?'Bloqueado':'Liberado'} · {p.offset} min</small></span>
    </label>)}</div>
    {!agents.length&&<small>Os aparelhos aparecem assim que os agentes são aprovados.</small>}
    <form className="ph-actions" onSubmit={e=>submit(e,'control')}>
     <label>Controle<select value={command} onChange={e=>choose(e.target.value)}>
       <option value="battery">Bateria (%)</option><option value="signal">Sinal</option><option value="suspended">Bloqueio</option>
       <option value="offset">Deslocamento do relógio (min)</option><option value="install">Instalar aplicativo</option>
     </select></label>
     {command==='offset'&&data.campaignClock?.enabled&&<small>O deslocamento voltará a valer ao usar horários individuais.</small>}
     <label>Valor{command==='install'?<select name="value" required><option value="">Escolher</option>{data.apps.filter(a=>a.kind==='app').map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select>:
      command==='battery'||command==='offset'?<input key={command} required name="value" type="number" min={command==='battery'?0:-5256000} max={command==='battery'?100:5256000} defaultValue={command==='battery'?100:0}/>:
      <select name="value"><option value="false">{command==='signal'?'Cortar sinal':'Desbloquear'}</option><option value="true">{command==='signal'?'Restaurar sinal':'Bloquear'}</option></select>}</label>
     <button className="primary" disabled={!targets.length||busy}>Aplicar a {targets.length}</button>
    </form>
   </section>
   <div className="ph-admin-grid">
    <section className="card stack">
     <h3>Identidades de NPC</h3>
     <small>Abra uma linha para conversar, programar mensagens, importar mídias ou ligar com número oculto.</small>
     <form className="ph-actions" onSubmit={e=>{e.preventDefault();void run('npc',{label:name})}}>
       <label>Nome do NPC<input required maxLength={48} value={name} onChange={e=>rename(e.target.value)}/></label>
       <button disabled={busy||!name.trim()}>Criar linha</button>
     </form>
     {npcs.map(p=><button key={p.id} onClick={()=>focusPhone(p.id)}>Abrir {p.label} · {p.number}</button>)}
     <h3>Conteúdo da campanha</h3>
     <form className="stack" onSubmit={e=>submit(e,'catalog')}>
       <label>Destino<select value={catalog} onChange={e=>type(e.target.value)}>
        <option value="app">Aplicativo da loja</option><option value="map">Mapa</option><option value="page">Página de pesquisa</option>
       </select></label>
       <label>Título<input required name="title" maxLength={64}/></label>
       <label>Conteúdo<textarea name="body" maxLength={4000} required={catalog!=='map'}/></label>
       <label>Arquivo do NPC<select name="file" required={catalog==='map'}><option value="">Sem arquivo</option>{data.files.filter(f=>catalog!=='map'||f.mime.startsWith('image/')).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
       <button disabled={busy}>Publicar para a campanha</button>
     </form>
     {data.apps.map(a=><div className="row" key={a.id}>{a.title}<button disabled={busy} onClick={()=>{if(confirm('Retirar este conteúdo dos dispositivos?'))void run('unpublish',{id:a.id})}}>Retirar</button></div>)}
    </section>
    <section className="card stack">
     <h3>Interferência paranormal</h3>
     <form className="stack" onSubmit={e=>submit(e,'effect')}>
       <label>Manifestação digital<select value={kind} onChange={e=>{mode(e.target.value as EventKind);attach('')}}>
        {kinds.map(k=><option key={k} value={k}>{effects[k]}</option>)}</select></label>
       <label>Mensagem ou descrição<textarea name="body" maxLength={1000} required={['app','notice','vanish'].includes(kind)}/></label>
       {['file','wall'].includes(kind)&&<label>Mídia do NPC<select value={file} required={kind==='file'} onChange={e=>attach(e.target.value)}>
         <option value="">Escolher mídia</option>{data.files.filter(f=>kind!=='wall'||f.mime.startsWith('image/')).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
       <label>Início local · vazio para agora<input type="datetime-local" name="at"/></label>
       <label>Intensidade<input type="range" name="intensity" min="1" max="100" defaultValue="45"/></label>
       <label>Duração em segundos<input type="number" name="duration" min="3" max="86400" required defaultValue="45"/></label>
       <label>Intervalo do pulso em segundos<input type="number" name="frequency" min="1" max="120" defaultValue="5" required/></label>
       <button className="primary" disabled={busy||!targets.length}>Transmitir a {targets.length}</button>
     </form>
     <h3>Ativos e agendados</h3>
     {data.events.map(e=><div className="row" key={e.id}><span>{effects[e.kind]} · {agents.find(p=>p.id===e.device)?.label}<small>{stamp(e.starts)} até {stamp(e.ends)}</small></span>
       <button disabled={busy} onClick={()=>void run('cancel',{id:e.id})}>Encerrar</button></div>)}
     {data.scheduled.map(m=><div className="row" key={m.id}><span>{m.sender} · {stamp(m.sent)}<small>{m.body||'Anexo'}</small></span>
       <button disabled={busy} onClick={()=>void run('unsend',{message:m.id})}>Cancelar envio</button></div>)}
    </section>
   </div>
   </Console>
 </section>
}
