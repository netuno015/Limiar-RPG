import { useState, type FormEvent } from 'react'
import { Icon } from './UI'
import { allowed, attachment, message } from './muralApi'
import { freePosition } from './MuralPanels'
import { AgentNotebook } from './AgentNotebook'
import type { Tools } from './investigationApi'
import { Author, References, TextAction, Reactions, Connect, writable, change } from './CaseDiscussion'
import './investigation.css'
export { Reactions, ClueActions, Presentation } from './CaseDiscussion'

const sections=[
  ['deduction','Deduções','thread'],['suspect','Suspeitos','users'],['goal','Objetivos','target'],
  ['evidence','Adicionar pista','plus'],['thread','Conexões','map'],['found','Descobertas','history'],
  ['journal','Caderno pessoal','book'],['secret','Segredos','lock'],['favorite','Favoritos','star'],
] as const
type Section=typeof sections[number][0]

export function CluePermission({data,run,busy}:Tools){
  return <div className="case-card">
    <label className="mural-check"><input type="checkbox" checked={data.allow_clues} disabled={busy}
      onChange={e=>void run({action:'permission',value:e.target.checked})}/>Permitir pistas e anexos dos jogadores</label>
    <small>Aplica-se imediatamente. Permite publicar pistas para o grupo e enviar arquivos em segredo.</small>
  </div>
}

export function Investigation(tools:Tools & {discuss:()=>void}){
  const {board,data,run,busy}=tools
  const [section,open]=useState<Section>()
  const active=sections.find(([key])=>key===section)
  const editable=writable(tools)
  const rows=data.items.filter(i=>i.kind===section || (section==='found'&&i.kind==='evidence'))
  const restricted=!editable && (section==='goal'||section==='thread'||section==='deduction'||section==='suspect')
  if(!active)return <>
    <small className="case-label">Com a equipe</small>
    <div className="case-menu">
      <button onClick={tools.discuss}><Icon name="pinned"/>Teorias</button>
      {sections.slice(0,6).map(([id,title,icon])=><button key={id} onClick={()=>open(id)}><Icon name={icon}/>{title}</button>)}
    </div>
    <small className="case-label">Área pessoal</small>
    <div className="case-menu">
      {sections.slice(6).map(([id,title,icon])=>board.master&&id==='secret'?null:
        <button key={id} onClick={()=>open(id)}><Icon name={icon}/>{title}</button>)}
    </div>
    <small>Abra uma pista para comentar, criar conexões, marcar como favorita ou registrar a descoberta.</small>
  </>
  return <>
    <div className="case-back"><button className="square quiet" aria-label="Voltar às ferramentas" onClick={()=>open(undefined)}><Icon name="back"/></button>
      <h3>{active[1]}</h3></div>
    {restricted && <small>O mestre pode liberar a colaboração em Configurações do mural.</small>}
    {(section==='journal'||section==='secret') && <AgentNotebook tools={tools} privateMail={section==='secret'}/>}
    {section==='evidence' && (board.master||data.allow_clues?<AddEvidence tools={tools}/>:<small>O mestre ainda não liberou o envio de pistas neste mural.</small>)}
    {section==='deduction' && editable && <Deduction tools={tools}/>}
    {section==='suspect' && editable && <TextAction tools={tools} label="Suspeito e motivo" button="Adicionar suspeito" command={{action:'suspect'}}/>}
    {section==='goal' && <>
      <small>{rows.filter(i=>i.done).length} de {rows.length} objetivos concluídos pela equipe</small>
      {editable && <TextAction tools={tools} label="Novo objetivo" button="Adicionar objetivo" command={{action:'goal'}}/>}
    </>}
    {section==='found' && <small>Quem adicionou uma pista ou registrou uma descoberta, da mais recente à mais antiga.</small>}
    {section==='favorite' && <small>Suas pistas favoritas ficam marcadas com uma estrela no mural.</small>}
    {section==='thread' && <div className="case-connect"><Connect tools={tools}/></div>}
    {section!=='journal'&&section!=='secret'&&section!=='evidence'&&<>
      {!rows.length && <p className="sub">Nenhum registro por enquanto.</p>}
      {rows.map(i=><article key={i.id} className="case-card">
        <Author item={i}/>
        {section==='found' && <strong>{i.kind==='evidence'?'Adicionou ao mural':'Encontrou a pista'}</strong>}
        <References item={i} tools={tools}/>
        {i.kind==='goal'?<label className="mural-check"><input type="checkbox" checked={i.done} disabled={!editable||busy}
          onChange={()=>void run(change(i,'complete'))}/><span className={i.done?'case-completed':''}>{i.body}</span></label>:
          i.body && <p className={i.color?'case-thread prose':'prose'} style={{borderColor:i.color||undefined}}>{i.body}</p>}
        {(i.kind==='deduction'||i.kind==='suspect')&&<Reactions {...tools} target={i.id} canPresent={i.kind==='deduction'}/>}
        {i.mine && i.kind!=='evidence' && (editable || i.kind==='favorite') &&
          <button disabled={busy} className="quiet" onClick={()=>void run(change(i))}>{i.kind==='favorite'?'Remover dos favoritos':'Retirar registro'}</button>}
      </article>)}
    </>}
  </>
}

function Deduction({tools}:{tools:Tools}){
  const [selected,select]=useState<string[]>([])
  const clues=tools.board.clues.filter(c=>tools.data.common.includes(c.id))
  const refs=selected.filter(id=>clues.some(c=>c.id===id))
  if(clues.length<2)return <small>Uma dedução exige pelo menos duas pistas reveladas para todos.</small>
  return <form onSubmit={e=>{
    e.preventDefault()
    const form=e.currentTarget
    void tools.run({action:'deduction',refs,body:new FormData(form).get('body')}).then(ok=>{
      if(ok){form.reset();select([])}
    })
  }}>
    <fieldset className="mural-people case-selection"><legend>Escolha de 2 a 12 pistas · {refs.length}</legend>
      {clues.map(c=><label className="mural-check" key={c.id}>
        <input type="checkbox" checked={refs.includes(c.id)} disabled={tools.busy||(!refs.includes(c.id)&&refs.length>=12)}
          onChange={e=>select(e.target.checked?[...refs,c.id]:refs.filter(id=>id!==c.id))}/>{c.title}</label>)}
    </fieldset>
    <label>Conclusão<textarea required maxLength={4000} rows={4} name="body" placeholder="O que liga estas evidências?"/></label>
    <button className="primary" disabled={tools.busy||refs.length<2}>Compartilhar dedução</button>
  </form>
}

function AddEvidence({tools}:{tools:Tools}){
  const [style,set]=useState<'note'|'photo'|'free'|'document'>('note')
  const kind=style==='free'?'photo':style
  const [error,fail]=useState(''),[uploading,wait]=useState(false)
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=e.currentTarget, data=new FormData(form)
    const file=data.get('file')
    wait(true)
    fail('')
    try{
      const upload=file instanceof File&&file.size?await attachment(kind,file):{}
      if(!form.isConnected)return
      if(await tools.run({action:'evidence',kind,image_style:kind==='photo'?style:undefined,title:data.get('title'),body:data.get('body'),...freePosition(tools.board),...upload})){
        form.reset()
        set('note')
      }
    }catch(err){fail(message(err))}finally{wait(false)}
  }
  return <form onSubmit={submit}>
    <small>Esta pista será revelada a toda a equipe. Para enviar a um único agente, use Segredos.</small>
    <label>Tipo de pista<select value={style} onChange={e=>set(e.target.value as typeof style)}>
      <option value="note">Texto</option><option value="photo">Fotografia</option><option value="free">Imagem livre</option><option value="document">Documento</option>
    </select></label>
    <label>Título<input required name="title" maxLength={120}/></label>
    {kind!=='note'&&<label>Anexar arquivo<input key={kind} name="file" required={kind==='photo'} type="file" accept={allowed[kind].join(',')}/>
      <small>{kind==='photo'?'JPG, PNG ou WebP':'PDF ou imagem'} · até 4 MB</small></label>}
    <label>Texto da pista<textarea required={kind==='note'} maxLength={4000} name="body" rows={4}/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={uploading||tools.busy}>Publicar pista</button>
  </form>
}
