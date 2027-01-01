import {useState} from 'react'
import {stamp,type Model} from '../api'
import {Options,Num,toIso} from '../os/Fields'
import {StoryBody} from '../os/Explorer'
import {Attach,People,ImportFile,useRecords,setPrefs,type RecordItem} from './shared'
const titles:Record<string,string>={mail:'E-mail',task:'Limiar Tasks',post:'Limiar Social',clipboard:'Limiar Cloud',invoice:'Cobranças',account:'Conta compartilhada',card:'Cartão virtual',line:'Central telefônica',terminal:'Terminal',zone:'Zona do mapa',site:'Site da campanha'}
const folders={inbox:'Entrada',sent:'Enviados',draft:'Rascunhos',star:'Favoritos',spam:'Spam',trash:'Lixeira'}
const formats=['Hospital','Delegacia','Organização','Jornal','Empresa','Fórum','Instituição']
export function Services({m,kind}:{m:Model;kind:string}){
 const mail=kind==='mail',money=['account','invoice','card'].includes(kind)
 const {items,save,remove,flag,loading}=useRecords(m,mail?'mail draft':kind==='post'?'post comment':kind)
 const [target,pick]=useState<string[]>([]),[title,name]=useState(''),[body,type]=useState(''),[file,select]=useState('')
 const [at,time]=useState(''),[amount,price]=useState(1),[q,search]=useState(''),[folder,view]=useState('inbox')
 const [data,change]=useState<Record<string,string>>({}),[edit,set]=useState<RecordItem>(),[busy,wait]=useState(false)
 const [signature,sign]=useState(m.state.personal?.signature||''),[writing,compose]=useState(false),[comment,write]=useState('')
 function load(a?:RecordItem,mode='edit'){
  compose(true);name(a?(mode==='reply'?'Re: ':mode==='forward'?'Enc: ':'')+a.title:'');type(a?mode==='reply'?'':a.body:'')
  pick((mode==='edit'?a?.audience:a?.owner&&mode==='reply'?[a.owner]:[])||[]);set(mode==='edit'?a:undefined)
  select(mode==='edit'?a?.fileId||'':'');change(mode==='edit'?a?.data||{}:{});price(Number(a?.data?.amount||1))
 }
 async function submit(draft=false){
  if(busy)return
  wait(true)
  const cat=draft?'draft':kind
  const old=edit?.category===cat?edit:undefined
  const result=await save(cat,title,body+(mail&&!draft&&signature?'\n— '+signature:''),{...data,...(money||kind==='task'?{amount}:{})},
    {id:old?.id,revision:old?.revision,file:file||null,delivery:toIso(at),audience:draft?[]:target})
  if(result){
    if(edit?.category==='draft'&&!draft)await m.run('app_delete',{id:edit.id,revision:edit.revision})
    load();compose(false);time('');if(mail)view(draft?'draft':'sent');m.report(draft?'Rascunho salvo.':'Registro salvo.')
  }
  wait(false)
 }
 const field=(k:string,label:string)=><label key={k}>{label}<input value={data[k]||''} onChange={e=>change({...data,[k]:e.target.value})} maxLength={180}/></label>
 const dest=(a:RecordItem)=>a.flags.folder||(a.category==='draft'?'draft':a.mine?'sent':'inbox')
 const filtered=items.filter(a=>a.category!=='comment'&&(!mail||(folder==='star'?a.flags.star==='yes':dest(a)===folder))
  &&[a.title,a.body,a.sender].join(' ').toLowerCase().includes(q.toLowerCase()))
 return <div className="os-player">
   <div className="ph-row"><b>{titles[kind]}</b>{(m.device.npc||!['line','zone','site','terminal'].includes(kind))&&<button onClick={()=>writing?compose(false):load()}>{writing?'Fechar editor':'+ Criar'}</button>}</div>
   {mail&&<><select aria-label="Caixa de e-mail" value={folder} onChange={e=>view(e.target.value)}><Options dict={folders}/>{[...new Set(items.map(dest))].filter(f=>!Object.hasOwn(folders,f)).map(f=><option key={f}>{f}</option>)}</select>
    <details><summary>Assinatura</summary><input value={signature} maxLength={100} onChange={e=>sign(e.target.value)}/><button onClick={()=>void setPrefs(m,{signature})}>Salvar assinatura</button></details></>}
   {writing&&<div className="ph-box">
     <label>Título<input maxLength={100} value={title} onChange={e=>name(e.target.value)}/></label>
     <textarea rows={4} maxLength={4700} placeholder="Descrição ou mensagem" value={body} onChange={e=>type(e.target.value)}/>
     {kind==='line'&&<>{field('number','Número fictício')}{[1,2,3,4,5,6,7,8,9,0].map(n=>field('key'+n,'Opção '+n))}</>}
     {kind==='zone'&&<>{field('map','Nome do mapa')}{field('x','Posição X em %')}{field('y','Posição Y em %')}{field('scale','Metros por largura do mapa')}</>}
     {kind==='site'&&<>
      <select aria-label="Modelo de site" value={data.template||''} onChange={e=>change({...data,template:e.target.value})}><option value="">Modelo livre</option>{formats.map(t=><option key={t}>{t}</option>)}</select>
      {field('url','Endereço fictício')}{field('keywords','Palavras-chave')}{field('link','Endereço de página interna')}{field('action','Botão do formulário')}
      <article className="ap-site" data-model={data.template}><small>{data.url}</small><h3>{title}</h3><StoryBody text={body}/></article>
     </>}
     {kind==='card'&&m.device.npc&&<label><input type="checkbox" checked={data.business==='true'} onChange={e=>change({...data,business:String(e.target.checked)})}/> Conta empresarial · receber pagamentos nesta linha</label>}
   {kind==='card'&&<small>Identificador fictício vinculado ao personagem. Não informe dados de cartão real.</small>}
     {kind!=='card'&&kind!=='post'&&<People m={m} ids={target} set={pick}/>}
     {(kind==='invoice'||kind==='task')&&<Num name={kind==='invoice'?'Valor devido em reais':'Recompensa em reais'} value={amount} min={kind==='invoice'?1:0} max={1000000} change={price}/>}
     {(mail||kind==='task')&&<label>Agendar entrega<input type="datetime-local" value={at} onChange={e=>time(e.target.value)}/></label>}
     {mail&&m.device.npc&&<label><input type="checkbox" checked={data.anonymous==='true'} onChange={e=>change({...data,anonymous:String(e.target.checked)})}/> Remetente anônimo</label>}
     {!money&&<Attach m={m} file={file} set={select}/>}
     <button disabled={busy||!title.trim()||mail&&!target.length||kind==='invoice'&&target.length!==1} onClick={()=>void submit()}>{mail?'Enviar e-mail':'Confirmar'}</button>
     {mail&&<button disabled={busy||!title.trim()} onClick={()=>void submit(true)}>Salvar rascunho</button>}
   </div>}
   <input aria-label="Filtrar registros" type="search" placeholder="Buscar por nome, texto ou remetente" value={q} onChange={e=>search(e.target.value)}/>
   {loading?<small>Consultando…</small>:!filtered.length&&<small>Nenhum registro nesta seleção.</small>}
   {filtered.map(a=><article key={a.id} className={kind==='card'?'os-balance':'ph-box'}>
     <b>{a.title}</b><small>{a.sender} · {stamp(a.at)}</small>
     {kind==='card'&&<h3>◈ L-{a.id.slice(0,8).toUpperCase()}</h3>}
     <StoryBody text={a.body}/><ImportFile m={m} item={a}/>
     {!a.mine&&!a.flags.read&&<button onClick={()=>void flag(a,{read:true})}>Marcar como lido</button>}
     {mail&&<><div className="ph-row">
      {a.owner&&!a.mine&&<button onClick={()=>load(a,'reply')}>Responder</button>}
      <button onClick={()=>load(a,'forward')}>Encaminhar texto</button>
      <button onClick={()=>void flag(a,{star:a.flags.star==='yes'?'':'yes'})}>{a.flags.star==='yes'?'★':'☆'}</button>
      <button onClick={()=>{const f=prompt('Nome da pasta');if(f)void flag(a,{folder:f.slice(0,40)})}}>Pasta</button>
      <button onClick={()=>void flag(a,{folder:'spam'})}>Spam</button>
      <button onClick={()=>void flag(a,{folder:folder==='trash'?'inbox':'trash',read:true})}>{folder==='trash'?'Restaurar':'Lixeira'}</button>
     </div></>}
     {kind==='post'&&<>
       {items.filter(c=>c.data.post===a.id).map(c=><div key={c.id}><small>{c.sender} · {c.body}</small>{c.mine&&<button onClick={()=>remove(c)}>Apagar comentário</button>}</div>)}
       <details><summary>Comentar</summary><input value={comment} onChange={e=>write(e.target.value)}/><button disabled={!comment.trim()} onClick={async()=>{if(await save('comment','Comentário',comment,{post:a.id}))write('')}}>Publicar</button></details>
       {a.owner&&!a.mine&&<button onClick={()=>m.launch('messages',a.owner)}>Mensagem privada</button>}
     </>}
     {kind==='task'&&<label><input type="checkbox" checked={!!a.flags.done} onChange={()=>void flag(a,{done:!a.flags.done,read:true})}/> Concluída</label>}
     {kind==='account'&&<>
      <b>Fundo · {a.balance} ◈</b><Num name="Créditos" value={amount} min={1} max={1000000} change={price}/>
      <small>Todos os participantes podem movimentar este saldo.</small>
      {['Depositar','Retirar'].map((k,i)=><button key={k} onClick={()=>{if(confirm(k+' '+amount+' créditos?'))void m.run('app_settle',{id:a.id,amount,nonce:crypto.randomUUID(),withdraw:!!i})}}>{k}</button>)}
     </>}
     {['invoice','task'].includes(kind)&&<small>{a.data.amount} ◈ {a.settled?'· confirmado em '+stamp(a.settled):''}</small>}
     {(kind==='invoice'&&!a.mine||kind==='task'&&a.mine&&m.device.npc)&&!a.settled&&Number(a.data.amount)>0&&<button onClick={()=>{
       if(confirm('Confirmar '+a.data.amount+' créditos da campanha?'))void m.run('app_settle',{id:a.id,amount:Number(a.data.amount),nonce:crypto.randomUUID()})
     }}>{kind==='task'?'Conceder recompensa':'Pagar cobrança'}</button>}
     {a.mine&&!a.settled&&!['mail','invoice'].includes(a.category)&&<button onClick={()=>load(a)}>Editar registro</button>}
     {!a.settled&&(!mail||folder==='trash'||a.category==='draft')&&<button onClick={()=>remove(a)}>Excluir registro</button>}
   </article>)}
 </div>
}
export function ServiceMenu({m,types}:{m:Model;types:string[]}){
 const [active,pick]=useState('')
 return <><div className="ph-row">{types.map(t=><button key={t} aria-pressed={t===active} onClick={()=>pick(active===t?'':t)}>{titles[t]}</button>)}</div>
 {active&&<Services key={active} m={m} kind={active}/>}</>
}
