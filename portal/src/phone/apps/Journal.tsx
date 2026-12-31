import {useEffect,useRef,useState} from 'react'
import type {ItemInfo,Model,Note} from '../api'
import {stamp} from '../api'
import {Attachment} from '../media'
import {AssetView} from '../os/Media'
import {StoryBody} from '../os/Explorer'
import {Drawing} from './Lab'
import {Attach,FolderSelect,People,Share} from './shared'

type Draft={id?:string;revision?:number;body:string;folder:string;vault:string;writers:string[];info:ItemInfo;mine:boolean}
const fresh=():Draft=>({body:'',folder:'',info:{},writers:[],vault:'',mine:true})
const from=(n:Note):Draft=>({...fresh(),...n,info:n.info||{},vault:n.vault||'',writers:n.writers||[],mine:n.mine!==false})
export function Journal({model:m}:{model:Model}){
 const [doc,set]=useState<Draft>(fresh),[q,search]=useState(''),[dirty,mark]=useState(false),[busy,wait]=useState(false)
 const [history,versions]=useState<Note[]>([]),[paused,pause]=useState(false),[file,select]=useState('')
 const ref=useRef(doc),flight=useRef<Promise<boolean>|null>(null)
 const {body,info}=doc
 function edit(next:Draft,changed=false){ref.current=next;set(next);mark(changed);pause(false);if(!changed)versions([])}
 function update(p:Partial<Draft>){edit({...ref.current,...p},true)}
 function meta(p:ItemInfo){update({info:{...ref.current.info,...p}})}
 const run=m.run
 function save(){
   if(flight.current)return flight.current
   const n=ref.current
   if(!n.body.trim())return Promise.resolve(false)
   wait(true)
   flight.current=run<{id:string;revision:number}>('app_note',{id:n.id,revision:n.revision,body:n.body,tag:n.folder,info:n.info,writers:n.writers,folder:n.vault||null}).then(r=>{
     if(!r){pause(true);return false}
     const changed=ref.current!==n
     const next={...ref.current,...r};ref.current=next;set(next);mark(changed);return true
   }).finally(()=>{flight.current=null;wait(false)})
   return flight.current
 }
 useEffect(()=>{
   if(!dirty||paused||busy||!doc.body.trim())return
   const timer=setTimeout(()=>void save(),1400)
   return ()=>clearTimeout(timer)
 },[dirty,paused,busy,doc])
 async function change(next:Draft,copy=false){
   if(dirty&&body.trim()&&!await save())return
   edit(next,copy)
 }
 return <>
 <div className="ph-box">
   <input placeholder="Pasta" aria-label="Pasta" value={doc.folder} onChange={e=>update({folder:e.target.value})} maxLength={40}/>
   <textarea maxLength={4000} rows={5} value={body} aria-label="Texto da nota" placeholder="Anotar uma descoberta…" onChange={e=>update({body:e.target.value})}/>
   <div className="ph-row"><button onClick={()=>update({body:body+'\n[ ] '})}>+ Tarefa</button>
    <button onClick={()=>meta({pinned:!info.pinned})}>{info.pinned?'Desafixar':'Fixar'}</button>
    <button onClick={()=>void change(fresh())}>Nova nota</button></div>
   <details><summary>Formatação, anexos e acesso</summary>
    <small>**Negrito** · _ênfase_</small>
    <input placeholder="Etiquetas" value={info.tags||''} onChange={e=>meta({tags:e.target.value})}/>
    <input placeholder="Pista ou NPC relacionado" value={info.link||''} onChange={e=>meta({link:e.target.value})}/>
    <Drawing ink={info.ink} update={ink=>meta({ink})}/><button onClick={()=>meta({ink:''})}>Limpar desenho</button>
    {doc.mine&&<><Attach m={m} file={file} set={select}/><button disabled={!file} onClick={()=>{meta({assets:[...new Set([...(info.assets||[]),file])]});select('')}}>Anexar</button>
    {info.assets?.map(id=><button key={id} onClick={()=>meta({assets:info.assets?.filter(t=>t!==id)})}>Remover anexo · {m.state.files.find(f=>f.id===id)?.name||'Arquivo'}</button>)}</>}
    {doc.mine&&<><small>Para proteger a nota, escolha uma pasta protegida criada em Arquivos.</small>
     <FolderSelect m={m} value={doc.vault} set={vault=>update({vault,writers:[]})}/>
     {!doc.vault&&<People m={m} ids={doc.writers} set={writers=>update({writers})}/>}</>}
   </details>
   <button disabled={!body.trim()||busy} onClick={async()=>{if(!dirty||await save())edit(fresh())}}>{doc.id?'Atualizar nota':'Salvar nota'}</button>
   <small>{paused?'Não foi possível salvar. Verifique a versão ou duplique o texto.':busy?'Salvando…':dirty?'Alterações pendentes':doc.id?'Salva · versão '+doc.revision:''}</small>
   {paused&&<button onClick={()=>edit({...doc,id:undefined,revision:undefined,writers:[],mine:true},true)}>Salvar como cópia</button>}
   {history.map(h=><button key={h.changed} onClick={()=>update({body:h.body,info:h.info})}>Restaurar {stamp(h.changed)} · {h.body.slice(0,28)}</button>)}
 </div>
 <input type="search" aria-label="Pesquisar notas" value={q} placeholder="Buscar por pasta, etiqueta ou texto" onChange={e=>search(e.target.value)}/>
 {m.state.notes.filter(n=>[n.folder,n.body,n.info?.tags,n.info?.link].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a,b)=>Number(!!b.info?.pinned)-Number(!!a.info?.pinned)).map(n=>
  <article key={n.id} className="ph-box">
   <small>{n.info?.pinned?'★ ':''}{n.folder||'Notas'} · {stamp(n.changed)} {n.mine===false?'· colaborativa':''} {n.info?.tags} {n.info?.link}</small>
   {n.body.split('\n').map((line,i)=>/^\[[ x]\]/.test(line)?<label key={i}><input type="checkbox" checked={line[1]==='x'} onChange={async()=>{
      if(dirty||busy){m.report('Aguarde o salvamento.');return}
      const next=from(n),lines=n.body.split('\n');lines[i]=(line[1]==='x'?'[ ]':'[x]')+line.slice(3)
      edit({...next,body:lines.join('\n')},true);await save()
    }}/>{line.slice(3)}</label>:<StoryBody key={i} text={line}/>)}
   {n.info?.ink&&<svg viewBox="0 0 300 200"><path d={n.info.ink} fill="none" stroke="#ff5959" strokeWidth="2.5"/></svg>}
   {n.info?.assets?.map(id=>n.mine===false?<SharedAttachment key={id} m={m} note={n.id} file={id}/>:<Attachment key={id} id={id} files={m.state.files} run={run}/>)}
   <div className="ph-row"><button onClick={()=>void change(from(n))}>Editar</button>
    <button onClick={()=>void change({...from(n),info:{...n.info,assets:n.mine===false?[]:n.info?.assets},id:undefined,revision:undefined,writers:[],mine:true},true)}>{n.mine===false?'Duplicar sem anexos':'Duplicar'}</button>
    {n.mine!==false&&<>
     <button onClick={async()=>{if(dirty||busy)return m.report('Aguarde o salvamento.');edit(from(n));versions((await run<{items:Note[]}>('app_note_history',{id:n.id},true))?.items||[])}}>Versões</button>
     <button onClick={async()=>{if(confirm('Excluir a nota?')&&await run('erase',{id:n.id,revision:n.revision})&&doc.id===n.id)edit(fresh())}}>Excluir</button></>}
   </div>
   <Share m={m} body={n.body}/>
  </article>)}
 </>
}
function SharedAttachment({m,note,file}:{m:Model;note:string;file:string}){
 const [open,show]=useState(false)
 return <><button aria-expanded={open} onClick={()=>show(!open)}>{open?'Fechar anexo':'Ver anexo da nota'}</button>
 {open&&<AssetView run={m.run} op="app_note_asset" args={{id:note,file}}/>}</>
}
