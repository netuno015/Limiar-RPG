import {useState} from 'react'
import {stamp} from '../api'
import {encode} from '../media'
import {kinds,statuses,skills,draft,when,toggle,unique,type Item,type Desk,type Kind,type Msg} from './model'
import {Options,FileSelect,Links,toIso,Num} from './Fields'
import {Thread,AssetView} from './Media'

export function StoryBody({text}:{text:string}){
 return <div className="os-text">{text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((s,i)=>s.startsWith('**')?<b key={i}>{s.slice(2,-2)}</b>:s.startsWith('_')?<em key={i}>{s.slice(1,-1)}</em>:s)}</div>
}
function Conversation({desk:d,participants,messages,save}:{desk:Desk;participants:string;messages:Msg[];save:(a:Msg[])=>void}){
 const [i,pick]=useState(0),m=messages[i]
 function change(fields:Partial<Msg>){save(messages.map((v,j)=>i===j?{...v,...fields}:v))}
 const names=unique(participants)
 return <div className="os-split">
  <div className="stack">
   <div className="os-timeline">{messages.map((v,j)=><button key={j} aria-pressed={i===j} onClick={()=>pick(j)}>{j+1} · {v.sender}</button>)}</div>
   <button onClick={()=>{pick(messages.length);save([...messages,{sender:names[0]||'',body:'',kind:'text'}])}}>+ Mensagem</button>
   {m&&<>
    <label>Remetente<input list="os-names" value={m.sender} onChange={e=>change({sender:e.target.value})}/></label>
    <datalist id="os-names">{names.concat(d.npcs.map(n=>n.label)).map((name,j)=><option key={j} value={name}/>)}</datalist>
    <label>Tipo de mensagem<select value={m.kind} onChange={e=>change({kind:e.target.value})}><Options dict={{text:'Normal',draft:'Rascunho',deleted:'Apagada',missed:'Chamada perdida',forward:'Encaminhada'}}/></select></label>
    <label>Mensagem histórica<textarea value={m.body||''} onChange={e=>change({body:e.target.value})}/></label>
    <FileSelect value={m.file} files={d.panel.media} onChange={file=>change({file})}/>
    <label>Data na história<input value={m.at||''} onChange={e=>change({at:e.target.value})}/></label>
    <label>Entregar em<input type="datetime-local" value={when(m.send)} onChange={e=>change({send:toIso(e.target.value)})}/></label>
    <label><input type="checkbox" checked={!!m.seen} onChange={e=>change({seen:e.target.checked})}/> Lida</label>
    <button onClick={()=>{if(confirm('Remover esta mensagem?')){save(messages.filter((_,j)=>i!==j));pick(0)}}}>Remover mensagem</button>
   </>}
  </div>
  <Thread messages={messages} run={d.run} media/>
 </div>
}

export function Inspector({desk:d,item:n}:{desk:Desk;item:Item}){
 const x=n.data
 const patch=(v:Partial<Item>)=>d.edit({...n,...v})
 const change=(key:string,v:unknown)=>patch({data:{...x,[key]:v}})
 const active=d.panel.items.filter(q=>!q.removed&&q.id!==n.id&&!['template','rule'].includes(q.kind))
 const text=(key:string,name:string,area=false)=>{
   const props={value:String(x[key]??''),onChange:(e:{target:{value:string}})=>change(key,e.target.value)}
   return <label key={key}>{name}{area?<textarea {...props}/>:<input {...props}/>}</label>
 }
 const num=(key:string,name:string,value=0,max=100,min=0)=><Num name={name} value={Number(x[key]??value)} min={min} max={max} change={v=>change(key,v)}/>
 const date=(key:string,name:string)=><label>{name}<input type="datetime-local" value={when(x[key])} onChange={e=>change(key,toIso(e.target.value))}/></label>
 const file=(key:string,name:string)=><FileSelect name={name} files={d.panel.media} value={x[key]} onChange={v=>change(key,v)}/>
 const attachments=d.panel.media
 const variants=x.variants||[]
 const test=!!x.skill||['deleted','corrupt'].includes(x.status||'')
 const isProfile=n.kind==='profile',found=n.kind==='found',chat=n.kind==='chat'
 return <article className="os-card stack">
  <div className="row"><h3>{kinds[n.kind]} · {n.id?'v'+n.rev:'Novo'}</h3>
   <label><input type="checkbox" checked={!!x.favorite} onChange={e=>change('favorite',e.target.checked)}/> ★ Favorito</label></div>
  <div className="os-fields">
   <label>{isProfile?'Nome completo':'Título do item'}<input value={n.title} maxLength={100} onChange={e=>patch({title:e.target.value})}/></label>
   <label>NPC proprietário<select value={n.npc||''} onChange={e=>patch({npc:e.target.value||null})}><option value="">Campanha</option>{d.npcs.map(p=><option value={p.id} key={p.id}>{p.label} · {p.number}</option>)}</select></label>
   <label>Dentro de<select value={n.parent||''} onChange={e=>patch({parent:e.target.value||null})}><option value="">Raiz</option><Links items={active.filter(i=>['folder','found'].includes(i.kind))}/></select></label>
   <FileSelect name={isProfile?'Retrato':found?'Papel de parede':'Arquivo principal'} files={attachments} value={n.media} onChange={media=>patch({media})}/>
   {text('tags','Etiquetas')}
   {text('category','Categoria / aplicativo')}
   {n.kind==='page'&&<>{text('site','Endereço fictício')}<label><input type="checkbox" checked={x.category==='DeepWeb'} onChange={e=>change('category',e.target.checked?'DeepWeb':'')}/> DeepWeb</label></>}
   {n.kind==='mission'&&<>{num('cost','Custo confirmado em PD')}{text('accept','Se aceitar')}{text('reject','Se recusar')}</>}
   {n.kind==='match'&&<label>Identidade correspondente<select value={String(x.profile||'')} onChange={e=>change('profile',e.target.value||null)}><option value="">Sem correspondência</option><Links items={active.filter(t=>t.kind==='profile')}/></select></label>}
  </div>
  {isProfile&&<><div className="os-fields">
    {Object.entries({alias:'Apelido',age:'Idade',born:'Nascimento',job:'Profissão',nation:'Nacionalidade',address:'Endereço fictício',number:'Telefone fictício',email:'E-mail fictício',organization:'Organização',relations:'Relacionamentos',online:'Último acesso'}).map(([k,v])=>text(k,v))}
    <label>Estado<input list="os-states" value={String(x.state||'')} onChange={e=>change('state',e.target.value)}/></label>
    <datalist id="os-states">{['Vivo','Morto','Desaparecido','Sequestrado','Possuído','Corrompido','Desconhecido'].map(v=><option key={v}>{v}</option>)}</datalist>
  </div>{text('bio','Biografia',true)}{text('autoReply','Resposta automática a mensagens diretas',true)}</>}
  {found&&<div className="os-fields">
    {text('model','Modelo')}{text('wall','Cor da capa (hex)')}{num('battery','Bateria (%)',100)}
    <label><input type="checkbox" checked={!!x.broken} onChange={e=>change('broken',e.target.checked)}/> Tela quebrada</label>
    {text('apps','Aplicativos (separe por vírgula)')}{text('alarm','Alarme (HH:MM)')}{text('notice','Notificação pendente')}
    <small>Publique os arquivos, pastas e conversas dentro deste aparelho. A entrega usa os destinatários selecionados.</small>
  </div>}
  {chat&&<>{text('participants','Participantes separados por vírgula')}<Conversation desk={d} messages={x.messages||[]} participants={String(x.participants||'')} save={v=>change('messages',v)}/></>}
  {text('description','Descrição do conteúdo')}
  {text('hint','Dica pública antes do desbloqueio')}
  {text('body','Conteúdo · **negrito** e _itálico_',true)}
  {n.media&&!found&&<details><summary>Descoberta ao examinar a mídia</summary>
    <label>Como revelar<select value={String(x.reveal||'')} onChange={e=>change('reveal',e.target.value)}>
      <option value="">Sem descoberta</option>
      <Options dict={{brightness:'Brilho ≥ 150%',contrast:'Contraste ≥ 150%',negative:'Negativo',zoom:'Ampliar ≥ 150% e tocar na região',metadata:'Metadados',compare:'Comparar fotos',night:'Visão noturna',thermal:'Térmica',paranormal:'Paranormal',reverse:'Inverter áudio'}}/>
    </select></label>
    {x.reveal==='zoom'&&<div className="os-fields">{num('focusX','Centro horizontal (%)',50)}{num('focusY','Centro vertical (%)',50)}</div>}
    {text('finding','Pista secreta após a descoberta',true)}
    <label>Completar símbolo manual ao descobrir<select value={String(x.discoverSymbol||'')} onChange={e=>change('discoverSymbol',e.target.value)}>
      <option value="">Nenhum</option>
      {d.panel.boards.map(b=><optgroup key={b.id} label={b.title}><Links items={b.symbols}/></optgroup>)}
    </select></label>
    <small>A mudança do símbolo vale para o mural inteiro.</small>
  </details>}
  {text('private','Observações privadas do mestre',true)}
  <details><summary>Propriedades narrativas e versões individuais</summary>
   <div className="os-fields">
    {text('author','Autor')}{text('created','Criação fictícia')}{text('changed','Modificação fictícia')}{text('place','Local de origem / zona EMF')}
    {text('level','Confidencialidade')}{text('condition','Conservação')}{file('thumb','Miniatura')}
    {num('x','Posição X (%)',50)}{num('y','Posição Y (%)',50)}
   </div>
   <div className="os-fields">{d.agents.map(p=><FileSelect key={p.id} name={'Versão de '+p.label} files={attachments} value={variants.find(v=>v.device===p.id)?.file}
     onChange={id=>change('variants',[...variants.filter(v=>v.device!==p.id),...(id?[{device:p.id,file:id}]:[])])}/>)}</div>
  </details>
  <div className="os-fields">
   <label>Estado do arquivo<select value={x.status||'normal'} onChange={e=>change('status',e.target.value)}><Options dict={statuses}/></select></label>
   <label>Senha narrativa {n.protected?'· já definida':''}<input type="password" autoComplete="new-password" maxLength={64} value={n.password||''} onChange={e=>patch({password:e.target.value})}/></label>
   {n.protected&&<button onClick={()=>patch({password:''})}>Remover senha ao salvar</button>}
   {date('release','Disponível a partir de')}{date('until','Indisponível após')}
   <label>Exigir pista do mural<select value={String(x.clue||'')} onChange={e=>change('clue',e.target.value||null)}><option value="">Sem exigência</option>
   {d.panel.boards.map(b=><optgroup key={b.id} label={b.title}><Links items={b.clues}/></optgroup>)}</select></label>
   {num('seconds','Prazo do desafio em segundos · 0 sem limite',0,3600)}
   <label>Perícia de recuperação<select value={x.skill||''} onChange={e=>change('skill',e.target.value||null)}><option value="">{test?'Padrão do estado':'Sem teste'}</option><Options dict={skills}/></select></label>
   {test&&<>{num('dt','DT',15,100,1)}{num('modifier','Ajuste situacional',0,100,-100)}{num('tries','Tentativas',3,25,1)}
     {text('success','Sucesso')}{text('failure','Falha')}{text('critical','Falha crítica')}{file('partial','Mídia em caso de falha')}</>}
   {x.status==='dynamic'&&<>{num('threshold','NEX mínimo',50)}{text('otherText','Texto alternativo')}{file('alternate','Versão alternativa')}</>}
  </div>
  {x.status==='fragmented'&&<fieldset><legend>Partes que precisam ser abertas</legend>{active.map(t=><label key={t.id}><input type="checkbox" checked={x.parts?.includes(t.id)||false} onChange={()=>change('parts',toggle(x.parts||[],t.id))}/> {t.title}</label>)}</fieldset>}
  <details><summary>Pré-visualizar conteúdo</summary><b>{n.title}</b><StoryBody text={x.body||''}/>{n.media&&<AssetView run={d.run} args={{id:n.media}}/>}</details>
  <label><input type="checkbox" checked={n.published} onChange={e=>patch({published:e.target.checked})}/> Publicar {n.audience.length?'para a seleção':'para todos da campanha'}</label>
  <div className="actions">
   <button className="primary" disabled={!n.title.trim()||((isProfile||found||chat)&&!n.npc)} onClick={async()=>{
    const r=await d.save(n);if(r)d.edit(r)
   }}>Salvar item</button>
   {n.id&&<>
    <button onClick={()=>d.edit({...draft('rule'),title:'Ao abrir · '+n.title,data:{trigger:'open',source:n.id,steps:[]},audience:n.audience})}>Vincular manifestação</button>
    <button disabled={!n.audience.length} onClick={()=>void d.run('os_grant',{id:n.id,rev:n.rev,targets:n.audience})}>Liberar para a seleção</button>
   </>}
   {(isProfile||found||chat)&&!n.npc&&<small>Escolha ou crie a linha do NPC na visão geral.</small>}
  </div>
 </article>
}

export function Explorer({desk:d,items,tab,current}:{desk:Desk;items:Item[];tab:string;current:Item}){
 const [filter,set]=useState(''),[order,sort]=useState('new'),[npc,pick]=useState(''),[loading,busy]=useState(false)
 const [kind,choose]=useState<Kind>('file'),[folder,inside]=useState(''),[only,restrict]=useState(false)
 const type=tab==='NPCs'?'profile':tab==='Dispositivos'?'found':tab==='Automações'?'rule':tab==='Biblioteca'?'template':kind
 const root=d.panel.items.find(i=>i.id===folder)
 const list=items.filter(t=>(filter==='trash'?t.removed:!t.removed)&&(!npc||t.npc===npc)&&(!only||t.data.favorite)
  &&(!folder||t.parent===folder)&&(!filter||filter==='trash'||t.kind===filter))
 if(order==='old')list.reverse()
 if(order==='name')list.sort((a,b)=>a.title.localeCompare(b.title))
 const owner=npc||current.npc||d.npcs[0]?.id
 async function upload(files:File[]){
   if(!owner||loading)return
   busy(true)
   let count=0
   for(const file of files){
    try{
     const data=await encode(file,file.name,true)
     const r=await d.run('os_upload',{...data,npc:owner})
     if(!r)break
     if(await d.save({...draft('file',owner),media:r.id,title:file.name.slice(0,96),parent:folder||null}))count++
    }catch{d.tell('Formato ou tamanho inválido · '+file.name);break}
   }
   busy(false)
   if(count===files.length)d.tell(count+' arquivo(s) em rascunho.')
 }
 function drop(id:string,parent:string|null){
  const t=d.panel.items.find(a=>a.id===id)
  if(t&&id!==parent)void d.save({...t,parent})
 }
 return <div className="stack">
  <div className="actions">
   {tab==='Arquivos'&&<select aria-label="Tipo de novo item" value={kind} onChange={e=>choose(e.target.value as Kind)}><Options dict={Object.fromEntries(Object.entries(kinds).filter(([k])=>!['rule','template'].includes(k)))}/></select>}
   <button onClick={()=>d.edit({...draft(type,owner),parent:folder||null})}>+ {kinds[type]}</button>
   {tab==='Arquivos'&&<button onClick={()=>d.edit({...draft('folder',owner),parent:folder||null})}>+ Pasta</button>}
  </div>
  {tab==='Arquivos'&&<label className="os-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files.length)void upload([...e.dataTransfer.files]);else drop(e.dataTransfer.getData('text/plain'),null)}}>
    {loading?'Enviando…':'Solte aqui para importar ou mover à raiz'} · {d.npcs.find(a=>a.id===owner)?.label||'Crie uma linha de NPC'}
    <input aria-label="Importar mídias" disabled={!owner||loading} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,audio/mpeg,audio/mp4,audio/ogg,audio/wav,video/mp4,video/webm" onChange={e=>{void upload([...e.target.files||[]]);e.target.value=''}}/>
  </label>}
  <div className="os-fields">
   <select aria-label="Filtrar por NPC" value={npc} onChange={e=>pick(e.target.value)}><option value="">Todos os NPCs</option>{d.npcs.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select>
   <select aria-label="Filtrar por tipo" value={filter} onChange={e=>set(e.target.value)}><option value="">Todos os tipos</option><option value="trash">Lixeira</option><Options dict={kinds}/></select>
   <select aria-label="Ordenar" value={order} onChange={e=>sort(e.target.value)}><Options dict={{new:'Mais recentes',old:'Mais antigos',name:'Nome'}}/></select>
   <label><input type="checkbox" checked={only} onChange={e=>restrict(e.target.checked)}/> Favoritos</label>
  </div>
  {folder&&<button onClick={()=>inside(root?.parent||'')}>↑ Sair de {root?.title}</button>}
  <div className="os-list">{!list.length&&<small>Nada nesta seleção.</small>}{list.map(t=>{
    const info={id:t.id,rev:t.rev},group=['folder','found'].includes(t.kind)
    return <div key={t.id} className="os-entry" draggable onDragStart={e=>e.dataTransfer.setData('text/plain',t.id)}
      onDragOver={e=>{if(group)e.preventDefault()}} onDrop={e=>{if(group){e.preventDefault();drop(e.dataTransfer.getData('text/plain'),t.id)}}}>
      <button disabled={t.removed} onClick={()=>d.edit(t)}>{t.data.favorite?'★ ':''}{t.title}<small>{kinds[t.kind]} · {t.published?'Publicado':'Rascunho'} · v{t.rev} · {stamp(t.changed!)}</small></button>
      {group&&!t.removed&&<button onClick={()=>inside(t.id)}>Abrir</button>}
      <details><summary aria-label={'Opções de '+t.title}>•••</summary>
       {!t.removed&&<><button onClick={()=>d.edit({...t,id:'',rev:0,title:(t.title+' · cópia').slice(0,100),published:false,protected:false})}>Duplicar</button>
       <button onClick={()=>void d.save({...t,data:{...t.data,favorite:!t.data.favorite}})}>★ Favorito</button></>}
       {t.rev>1&&<button onClick={()=>void d.run('os_undo',info)}>Desfazer alteração</button>}
       <button className="os-danger" onClick={()=>{if(t.removed||confirm('Mover “'+t.title+'” para a lixeira?'))void d.run('os_trash',info)}}>{t.removed?'Restaurar':'Excluir'}</button>
      </details>
    </div>
  })}</div>
 </div>
}
