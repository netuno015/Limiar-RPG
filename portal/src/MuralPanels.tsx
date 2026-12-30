import { useEffect, useRef, useState, type FormEvent } from 'react'
import { date, Icon, Modal } from './UI'
import { Evidence } from './MuralCanvas'
import { kinds, states, allowed, symbols, message, attachment, type Action, type Board, type Clue, type Kind, type Save, type Scope, type Visibility } from './muralApi'

type EditProps={board:Board;save:Save;busy:boolean;close:()=>void}

// O texto de um registro existente é salvo depois de uma pausa. Nunca antecipe uma
// mudança de permissão, um novo arquivo ou a publicação de uma pista em preparação.
function useTextSave(save:Save,busy:boolean) {
  type Draft={action:'edit'|'clue';fields:Record<string,unknown>}
  const [pending,queue]=useState<Draft>()
  const latest=useRef(save)
  latest.current=save
  function cancel(){queue(undefined)}
  function schedule(action:'edit'|'clue',fields:Record<string,unknown>){
    if(!String(fields.name??fields.title??'').trim())return cancel()
    queue({action,fields})
  }
  // O mestre pode continuar digitando enquanto a gravação anterior termina.
  // Use a versão já confirmada e mantenha só o último texto ainda não enviado.
  useEffect(()=>{
    if(!pending || busy)return
    const timer=window.setTimeout(()=>{
      queue(undefined)
      void latest.current(pending.action,pending.fields)
    },950)
    return ()=>window.clearTimeout(timer)
  },[pending,busy])
  return {cancel,schedule,pending}
}

export function freePosition(board:Board,at?:{x:number;y:number}) {
  if(at){
    const within=(n:number)=>Math.max(-1000000,Math.min(1000000,Math.round(n)))
    for(let i=0;i<160;i++){
      const radius=Math.sqrt(i)*255
      const x=within(at.x-110+radius*Math.cos(i*2.4)),y=within(at.y-90+radius*Math.sin(i*2.4))
      if(!board.clues.some(c=>c.visibility!=='archived'&&Math.abs(c.x-x)<225&&Math.abs(c.y-y)<190))return {x,y}
    }
  }
  for(let i=0;i<160;i++){
    const x=60+((i%4)+Math.floor(i/40)*4)*245
    const y=65+(Math.floor(i/4)%10)*245
    if(!board.clues.some(c=>c.visibility!=='archived' && Math.abs(c.x-x)<225 && Math.abs(c.y-y)<190))return {x,y}
  }
  return {x:60,y:65}
}
const log:Record<Action,string>={create:'Criou o mural',edit:'Atualizou o mural',present:'Apresentou o mural',
  record:'Atualizou o dossiê e o cartão',ambient:'Ajustou a iluminação',manifest:'Iniciou uma manifestação',dismiss:'Encerrou uma manifestação',
  sigil:'Atualizou um símbolo progressivo',
  layout:'Organizou pistas',duplicate:'Duplicou uma pista',ink:'Desenhou',erase:'Apagou um traço',spotlight:'Apresentou uma pista',
  seal:'Preparou uma pista',uv:'Lanterna UV',light:'Editou tinta UV na imagem',unlock:'Abriu um enigma',
  move:'Moveu uma pista',clue:'Salvou uma pista',visibility:'Alterou a visibilidade',connect:'Ligou pistas',disconnect:'Removeu o fio',
  note:'Publicou na discussão',remove_note:'Retirou da discussão',delete:'Excluiu o mural',arrange:'Ajustou uma imagem'}

export function History({board}:{board:Board}) {
  return <><small>Até 100 alterações recentes · Apenas o mestre</small>
    {board.history.map((event,i)=><article className="mural-entry" key={i}>
      <small>{event.name} · {date(event.at)}</small><b>{log[event.action]}</b>{event.detail}
    </article>)}</>
}

export function Settings({board,save,busy,close}:EditProps) {
  const auto=useTextSave(save,busy)
  return <form onInput={e=>{
    const input=e.target as HTMLInputElement
    const f=new FormData(e.currentTarget)
    if(!['name','description'].includes(input.name) || f.has('published')!==board.published ||
       f.has('allow_notes')!==board.allow_notes)return auto.cancel()
    auto.schedule('edit',{name:f.get('name'),description:f.get('description'),published:board.published,allow_notes:board.allow_notes})
  }} onSubmit={e=>{
    e.preventDefault()
    auto.cancel()
    const f=new FormData(e.currentTarget)
    void save('edit',{name:f.get('name'),description:f.get('description'),published:f.has('published'),allow_notes:f.has('allow_notes')})
      .then(ok=>{if(ok)close()})
  }}>
    <label>Nome do mural<input required maxLength={100} name="name" defaultValue={board.name}/></label>
    <label>Descrição<textarea name="description" maxLength={1600} rows={4} defaultValue={board.description}/></label>
    <small>{auto.pending?'Salvando texto…':'Nome e descrição são salvos automaticamente enquanto as permissões continuam iguais.'}</small>
    <label className="mural-check"><input type="checkbox" name="published" defaultChecked={board.published}/>Visível na campanha</label>
    <small>Os membros veem o nome, a descrição, as discussões e somente as pistas permitidas. Desmarque para voltar ao rascunho.</small>
    <label className="mural-check"><input name="allow_notes" type="checkbox" defaultChecked={board.allow_notes}/>Permitir teorias e anotações dos jogadores</label>
    <button disabled={busy} className="primary">Salvar configurações</button>
  </form>
}

export function Discussion({board,busy,save,preview=false,children}:EditProps & {preview?:boolean;children?:(id:string)=>React.ReactNode}) {
  const [text,set]=useState('')
  return <>
    <small>A discussão é visível para toda a campanha quando o mural está publicado. Evite mencionar segredos individuais.</small>
    {board.master || board.allow_notes?<form onSubmit={e=>{
      e.preventDefault()
      const kind=new FormData(e.currentTarget).get('kind')
      void save('note',{body:text,kind}).then(ok=>{if(ok)set('')})
    }}>
      <select aria-label="Tipo de publicação" name="kind"><option value="theory">Teoria</option><option value="note">Anotação</option></select>
      <label>Mensagem<textarea maxLength={2000} rows={3} required value={text} disabled={busy} onChange={e=>set(e.target.value)}/></label>
      <button className="primary" disabled={preview || busy || !text.trim()}>Publicar</button>
    </form>:<p>O mestre restringiu a escrita neste mural.</p>}
    {board.notes.map(n=><article key={n.id} className="mural-entry">
      <small>{n.name} · {date(n.at)}</small>
      <strong>{n.kind==='theory'?'Teoria':'Anotação'}</strong><p className="prose">{n.body}</p>
      {n.kind==='theory' && children?.(n.id)}
      {(board.master || n.mine) && <button className="quiet" disabled={preview || busy} onClick={()=>{
        if(confirm('Remover esta publicação da discussão?'))void save('remove_note',{id:n.id})
      }}>Remover</button>}
    </article>)}
  </>
}

export function ClueForm({board,save,busy,close,item,at}:{item?:Clue;at:()=>{x:number;y:number}|undefined}&EditProps){
  const auto=useTextSave(save,busy)
  const [style,choose]=useState<Kind|'free'>(item?.kind==='photo'&&item.image?.free?'free':item?.kind||'note')
  const kind=style==='free'?'photo':style
  const [state,change]=useState<Visibility>(item?.visibility||'secret')
  const [audience,set]=useState(item?.audience||[])
  const [access,restrict]=useState<Record<string,string>>(()=>Object.fromEntries(
    (board.agents||[]).filter(a=>item?.agent_access?.includes(a.id)).map(a=>[a.owner,a.id])))
  const [uploading,wait]=useState(false), [error,fail]=useState('')
  const fileInput=useRef<HTMLInputElement>(null)
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy || uploading)return
    auto.cancel()
    const form=e.currentTarget
    const fields=new FormData(form)
    const file=fileInput.current?.files?.[0]
    if(file && item?.image?.marks?.length && !confirm('Substituir esta imagem também remove a tinta UV do arquivo anterior. Continuar?'))return
    wait(true)
    fail('')
    try{
      const content=file?await attachment(kind,file):{}
      if(!form.isConnected)return
      const ok=await save('clue',{id:item?.id,kind,title:fields.get('title'),body:fields.get('body'),visibility:state,
        image_style:kind==='photo'?style:undefined,
        audience:state==='individual'?audience:[],agent_access:state==='individual'?audience.map(user=>access[user]).filter(Boolean):[],
        ...(!item?freePosition(board,at()):{}),...content})
      if(ok)close()
    }catch(e){fail(message(e))}
    finally{wait(false)}
  }
  return <form onSubmit={submit} onInput={e=>{
    if(!item || uploading)return
    const input=e.target as HTMLInputElement
    if(!['title','body'].includes(input.name) || fileInput.current?.files?.length ||
       state!==item.visibility || item.audience.join(',')!==audience.join(','))return auto.cancel()
    const f=new FormData(e.currentTarget)
    auto.schedule('clue',{id:item.id,title:f.get('title'),body:f.get('body'),visibility:item.visibility,audience:item.audience,agent_access:item.agent_access})
  }}>
    <label>Tipo de pista<select disabled={!!item && item.kind!=='photo'} value={style} onChange={e=>choose(e.target.value as typeof style)}>
      {Object.entries({...kinds,free:'Imagem livre'}).filter(([key])=>!item||key===item.kind||(item.kind==='photo'&&key==='free'))
        .map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    {kind==='photo' && <small>{style==='free'?'Sem moldura. PNG e WebP mantêm a transparência.':'Fotografia com moldura clara e legenda.'}</small>}
    <label>Título<input name="title" required autoFocus maxLength={120} defaultValue={item?.title}/></label>
    {item && <small>{auto.pending?'Salvando texto…':'O texto é salvo automaticamente com a visibilidade atual. Para editar em sigilo, oculte a pista antes.'}</small>}
    {kind!=='note' && <label>{item?.file_id?'Substituir arquivo':'Anexar arquivo'}
      <input type="file" key={kind} required={!item?.file_id && kind!=='document'} accept={allowed[kind].join(',')} ref={fileInput}/>
      <small>{kind==='photo'?'JPG, PNG ou WebP':kind==='document'?'PDF ou imagem, opcional':'MP3, WAV, OGG, M4A ou WebM'} · até 4 MB por arquivo e 24 MB por campanha.</small>
    </label>}
    <label>{kind==='note'?'Texto':'Descrição'}<textarea name="body" maxLength={8000} rows={4} readOnly={!!item?.masks?.length} defaultValue={item?.body}/></label>
    {!!item?.masks?.length&&<small>Para editar o texto, oculte a pista e remova as censuras nos detalhes antes de continuar.</small>}
    <label>Visibilidade<select value={state} onChange={e=>change(e.target.value as Visibility)}>
      {Object.entries(states).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    {state==='individual' && <fieldset className="mural-people"><legend>Escolher jogadores</legend>
      {board.players.length===0 && <small>Não há jogadores na campanha.</small>}
      {board.players.map(person=>{
        const options=board.agents?.filter(a=>a.owner===person.id)||[]
        return <div className="stack" key={person.id}>
          <label className="mural-check">
            <input type="checkbox" checked={audience.includes(person.id)}
              onChange={e=>set(e.target.checked?[...audience,person.id]:audience.filter(id=>id!==person.id))}/>
            {person.name} · {person.id.slice(0,6)}
          </label>
          {audience.includes(person.id)&&options.length>0&&<label>Agente de {person.name}
            <select value={access[person.id]||''} onChange={e=>restrict({...access,[person.id]:e.target.value})}>
              <option value="">Conta do jogador</option>
              {options.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>}
        </div>
      })}
      {!!board.agents?.length&&<small>Ao escolher um agente, o dono da ficha só mantém o acesso enquanto o vínculo estiver aprovado.</small>}
    </fieldset>}
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy||uploading||(state==='individual'&&!audience.length)}>
      {uploading?'Salvando…':'Salvar pista'}
    </button>
  </form>
}

export function Inspector({board,scope,clue,choose,edit,save,busy,close}:
  {scope:Scope;clue:Clue;choose:(id:string)=>void;edit:()=>void}&EditProps) {
  const [view,open]=useState(false)
  const [color,tint]=useState('#eb5368')
  const [target,pick]=useState('')
  const selectedWire=board.threads.find(t=>(t.a===clue.id&&t.b===target)||(t.b===clue.id&&t.a===target))
  const related=board.threads.flatMap(t=>{
    const other=t.a===clue.id?t.b:t.b===clue.id?t.a:null
    const item=board.clues.find(c=>c.id===other && c.visibility!=='archived')
    return item?[{...t,item}]:[]
  })
  const archived=clue.visibility==='archived'
  return <>
    <div className="mural-tag"><Icon name={symbols[clue.kind]}/>{clue.image?.free?'Imagem livre':kinds[clue.kind]} {board.master && <b>{states[clue.visibility]}</b>}</div>
    {board.master && clue.visibility==='individual' && <small>Visível para {board.players.filter(p=>clue.audience.includes(p.id)).map(p=>{
      const agent=board.agents?.find(a=>a.owner===p.id&&clue.agent_access?.includes(a.id))
      return agent?p.name+' · '+agent.name:p.name
    }).join(', ')||'nenhum jogador'}</small>}
    {clue.file_id && (clue.kind==='audio'?<Evidence key={clue.file_id} scope={scope} clue={clue}/>:
      <button className="mural-enlarge" aria-label={clue.kind==='document'?'Ampliar documento':'Ampliar fotografia'} onClick={()=>open(true)}>
        {clue.mime?.startsWith('image/') && <Evidence key={clue.file_id} scope={scope} clue={clue} thumbnail/>}
        <Icon name="search"/>Ampliar {clue.kind==='document'?'documento':'fotografia'}
      </button>)}
    {clue.body && <p className="prose">{clue.body}</p>}
    {clue.redacted&&<small>Documento censurado. O anexo fica protegido até o mestre revelar o texto completo.</small>}
    {!clue.file_id && clue.kind==='document' && <button onClick={()=>open(true)}>Ampliar documento</button>}
    {view && <Modal wide title={clue.title} close={()=>open(false)}>
      {clue.file_id && <Evidence key={clue.file_id} scope={scope} clue={clue}/>}
      <p className="prose mural-document">{clue.body}</p>
    </Modal>}
    {board.master && <div className="mural-buttons">
      {!archived && clue.visibility!=='revealed' && <button disabled={busy} className="primary" onClick={()=>{
        if(confirm('Revelar esta pista a todos os jogadores quando o mural estiver publicado?'))void save('visibility',{id:clue.id,visibility:'revealed'})
      }}><Icon name="eye"/>Revelar a todos</button>}
      {clue.visibility!=='secret' && <button disabled={busy} onClick={()=>void save('visibility',{id:clue.id,visibility:'secret'})}>
        <Icon name="lock"/>{archived?'Restaurar como secreta':'Ocultar pista'}</button>}
      <button disabled={busy} onClick={edit}>Editar pista</button>
      {!archived && <button disabled={busy} onClick={()=>void save('visibility',{id:clue.id,visibility:'archived'}).then(ok=>{if(ok)close()})}>
        <Icon name="archive"/>Arquivar</button>}
    </div>}
    {!archived && <>
      <h3>Conexões · {related.length}</h3>
      {related.map(t=><div key={t.item.id} className="mural-link">
        <button onClick={()=>choose(t.item.id)}><i style={{background:t.color}}/>{t.arrow===t.item.id?'→ ':t.arrow?'← ':''}{t.item.title}{t.caption?' · '+t.caption:''}</button>
        {board.master && <button aria-label={'Remover fio de '+t.item.title} disabled={busy}
          onClick={()=>void save('disconnect',{a:t.a,b:t.b})}><Icon name="cross"/></button>}
      </div>)}
      {board.master && <form onSubmit={e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        void save('connect',{a:clue.id,b:target,color,weight:Number(form.get('weight')),pattern:form.get('pattern'),
          caption:form.get('caption'),arrow:form.get('arrow')||null}).then(ok=>{if(ok)pick('')})
      }}>
        <label>Conectar a<select required value={target} onChange={e=>{
          pick(e.target.value)
          const wire=related.find(t=>t.item.id===e.target.value)
          if(wire)tint(wire.color)
        }}>
          <option value="">Escolher outra pista</option>
          {board.clues.filter(c=>c.id!==clue.id && c.visibility!=='archived').map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
        </select></label>
        <label>Legenda do fio<input key={'caption'+target} name="caption" maxLength={72} defaultValue={selectedWire?.caption||''}/></label>
        <label>Direção da seta<select key={'arrow'+target} name="arrow" defaultValue={selectedWire?.arrow||''}>
          <option value="">Sem seta</option>
          {target&&<option value={target}>Desta pista para a outra</option>}
          <option value={clue.id}>Da outra para esta pista</option>
        </select></label>
        <div className="studio-pair" key={target}>
          <label>Estilo do fio<select name="pattern" defaultValue={related.find(t=>t.item.id===target)?.pattern||'solid'}>
            <option value="solid">Contínuo</option><option value="dash">Tracejado</option><option value="dot">Pontilhado</option>
          </select></label>
          <label>Espessura<input name="weight" type="number" required min="1" max="14" defaultValue={related.find(t=>t.item.id===target)?.weight||4}/></label>
        </div>
        <div className="mural-link"><input type="color" value={color} aria-label="Cor do fio" onChange={e=>tint(e.target.value)}/>
          <button disabled={busy||!target}><Icon name="thread"/>{related.some(t=>t.item.id===target)?'Atualizar fio':'Conectar'}</button>
        </div>
      </form>}
    </>}
  </>
}
