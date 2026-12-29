import { useState, type FormEvent } from 'react'
import { Icon, date } from './UI'
import { allowed, attachment, message } from './muralApi'
import { downloadPrivate, type Entry, type Tools } from './investigationApi'
import { References, TextAction, change } from './CaseDiscussion'

export function AgentNotebook({tools,privateMail}:{tools:Tools;privateMail:boolean}) {
  const {team}=tools.data
  const mine=team.filter(a=>a.mine)
  const [agent,setAgent]=useState('')
  const active=mine.find(a=>a.id===agent)??mine[0]
  if(!active)return <p>Vincule um agente à campanha e aguarde a aprovação para usar o caderno e os segredos.</p>
  return <>
    <label>Meu agente<select disabled={tools.busy} value={active.id} onChange={e=>setAgent(e.target.value)}>
      {mine.map(a=><option key={a.id} value={a.id}>{a.name} · {a.id.slice(0,6)}</option>)}
    </select></label>
    <Notebook key={active.id} agent={active.id} tools={tools} privateMail={privateMail}/>
  </>
}

function Notebook({agent,tools,privateMail}:{agent:string;tools:Tools;privateMail:boolean}){
  const [editing,edit]=useState<Entry>()
  const [share,start]=useState<Entry>()
  const {data,busy,run}=tools
  const journal=data.items.filter(i=>i.kind==='journal' && i.agent===agent)
  const messages=data.items.filter(i=>i.kind==='secret'&&(i.agent===agent||i.recipient===agent))
  const name=(id:string|null)=>data.team.find(a=>a.id===id)?.name||'Agente'
  if(privateMail)return <>
    <SecretForm tools={tools} agent={agent}/>
    <h4>Conversas · {messages.length}</h4>
    {messages.map(i=><div key={i.id} className="case-card">
      <small>{i.mine?'Para '+name(i.recipient):'De '+name(i.agent)} · {date(i.at)}</small>
      <p className="prose">{i.body}</p>
      <References item={i} tools={tools}/>
      {i.mime && <SecretFile item={i} tools={tools}/>}
      {i.mine && <button disabled={busy} onClick={()=>{if(confirm('Retirar este segredo das duas caixas? Arquivos já baixados continuarão com o destinatário.'))void run(change(i))}}>Retirar segredo</button>}
    </div>)}
  </>
  return <>
    <small>Somente a sua conta acessa as anotações deste agente neste mural.</small>
    <TextAction key={editing?.id||'new'} tools={tools} label={editing?'Editar anotação':'Anotação privada'} button={editing?'Salvar alterações':'Salvar no caderno'}
      command={editing?{action:'edit_journal',id:editing.id,revision:editing.revision}:{action:'journal',agent}}
      initial={editing?.body} onSave={()=>edit(undefined)}/>
    {editing && <button onClick={()=>edit(undefined)}>Cancelar edição</button>}
    {journal.map(i=><article key={i.id} className="case-card">
      <small>{date(i.at)}</small>
      <p className="prose">{i.body}</p>
      <div className="mural-buttons">
        <button disabled={busy} onClick={()=>edit(i)}>Editar</button>
        {!tools.board.master && <button onClick={()=>start(share?.id===i.id?undefined:i)}><Icon name="lock"/>Enviar em segredo</button>}
        <button disabled={busy} onClick={()=>{if(confirm('Remover a anotação deste caderno?'))void run(change(i)).then(ok=>{if(ok)edit(undefined)})}}>Remover</button>
      </div>
      {share?.id===i.id && <SecretForm agent={agent} tools={tools} initial={i.body} sent={()=>start(undefined)}/>}
    </article>)}
  </>
}

function SecretFile({item,tools}:{item:Entry;tools:Tools}){
  const [error,fail]=useState('')
  return <>
    <button onClick={()=>void downloadPrivate(tools.scope,item).catch(e=>fail(message(e)))}>Baixar anexo privado</button>
    {error && <small role="alert">{error}</small>}
  </>
}

function SecretForm({agent,tools,initial='',sent}:{agent:string;tools:Tools;initial?:string;sent?:()=>void}){
  const [error,fail]=useState(''),[uploading,wait]=useState(false)
  const team=tools.data.team.filter(a=>!a.mine)
  const common=tools.board.clues.filter(c=>tools.data.common.includes(c.id))
  if(!team.length)return <small>Para enviar segredos, outro jogador precisa ter um agente aprovado e a lista de agentes deve estar visível.</small>
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=e.currentTarget, data=new FormData(form)
    const file=data.get('file'), ref=data.get('ref')
    const recipient=team.find(a=>a.id===data.get('recipient'))
    fail('')
    if(!recipient)return
    if(!String(data.get('body')||'').trim() && !ref && !(file instanceof File&&file.size))return fail('Inclua um texto, arquivo ou pista.')
    if(!confirm('Enviar somente para '+recipient.name+' ('+recipient.owner+')?'))return
    wait(true)
    try {
      if(file instanceof File && file.size>1048576)throw new Error('mural_private_limit')
      const upload=file instanceof File && file.size?await attachment('document',file):{}
      if(!form.isConnected)return
      if(await tools.run({action:'secret',agent,recipient:recipient.id,body:data.get('body'),refs:ref?[ref]:[],...upload})){
        form.reset()
        sent?.()
      }
    }catch(err){fail(message(err))}finally{wait(false)}
  }
  return <form className="case-private" onSubmit={submit}>
    <small>Só as contas dos dois agentes podem ler esta mensagem. O mestre não tem acesso.</small>
    <label>Destinatário<select required name="recipient" defaultValue="">
      <option value="">Escolha um agente</option>
      {team.map(a=><option key={a.id} value={a.id}>{a.name} · {a.owner} · {a.id.slice(0,6)}</option>)}
    </select></label>
    <label>Mensagem privada<textarea rows={3} name="body" maxLength={4000} defaultValue={initial}/></label>
    {!!common.length&&<label>Pista já revelada<select name="ref"><option value="">Sem referência</option>
      {common.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
    </select><small>O segredo é a mensagem. Uma pista revelada continua visível à equipe.</small></label>}
    {tools.data.allow_clues && <label>Anexo só para a dupla<input type="file" name="file" accept={allowed.document.join(',')}/>
      <small>Imagem ou PDF de até 1 MB. O anexo fica fora do mural público.</small></label>}
    {error && <small role="alert">{error}</small>}
    <button disabled={tools.busy||uploading} className="primary"><Icon name="lock"/>Enviar segredo</button>
  </form>
}
