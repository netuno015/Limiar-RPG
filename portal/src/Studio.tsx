import {useRef,useState} from 'react'
import {message,writeBoard,type Action,type Board,type Clue,type Save} from './muralApi'
import type {Graphic} from './investigationApi'
import './studio.css'

type Fields=Record<string,unknown>
export function inverse(board:Board,op:Action,data:Fields,result:{version:number;copied?:string}):Graphic|undefined{
  const step=(op:Action,data:Fields):Graphic=>({action:'graphic',id:board.id,op,data,revision:result.version})
  const clue=board.clues.find(c=>c.id===data.id)
  if(op==='ambient')return step(op,{level:board.ambient||0})
  if(op==='record'&&clue){
    const {id,dossier,day,stamp,aged,scale,angle}=clue
    return step(op,{id,dossier,day,stamp,aged,scale,angle})
  }
  if(op==='light' && clue?.image)return step(op,{id:clue.id,file:clue.file_id,marks:clue.image.marks||[]})
  if(op==='layout' && Array.isArray(data.items)){
    const items=data.items.map((item:Fields)=>{
      const old=board.clues.find(c=>c.id===item.id)!
      const change:Fields={id:item.id}
      for(const key of ['fixed','bundle','x','y','tag','layer'] as const)
        if(key in item)change[key]=key==='layer'?old.image?.layer??old.layer??null:old[key]??null
      return change
    })
    return step('layout',{items})
  }
  if(op==='duplicate' && result.copied)return step('visibility',{id:result.copied,visibility:'archived'})
  if(op==='visibility' && clue)return step(op,{id:clue.id,visibility:clue.visibility,audience:clue.audience,agent_access:clue.agent_access})
  if((op==='move'||op==='arrange') && clue){
    if('x' in data)return step(op,{id:clue.id,x:clue.x,y:clue.y})
    if(clue.image){
      const {free,size,angle,layer,pin}=clue.image
      return step(op,{id:clue.id,free,size,angle,layer,pin})
    }
  }
  if(op==='ink')return step('erase',{id:data.id})
  if(op==='erase'){
    const line=board.drawings?.find(d=>d.id===data.id)
    if(line)return step('ink',{...line})
  }
  if(op==='connect'||op==='disconnect'){
    const old=board.threads.find(t=>(t.a===data.a&&t.b===data.b)||(t.a===data.b&&t.b===data.a))
    return old?step('connect',{...old}):step('disconnect',{a:data.a,b:data.b})
  }
}

export function Secrets({clue,board,save,busy,campaign,preview}:{
  clue:Clue;board:Board;save:Save;busy:boolean;campaign:string;preview:boolean
}){
  const [uv,illuminate]=useState(''),[error,fail]=useState('')
  const body=useRef<HTMLTextAreaElement>(null)
  const id=clue.id
  const layout=(changes:Fields)=>void save('layout',{items:[{id,...changes}]})
  const masks=clue.masks||[]
  const image=clue.image
  if(clue.sealed)return <form className="studio-secret" onSubmit={e=>{
    e.preventDefault()
    void save('unlock',{id,answer:new FormData(e.currentTarget).get('answer')})
  }}>
    <b>Evidência protegida</b>
    <label>Senha do enigma<input name="answer" type="password" maxLength={72} required autoComplete="off"/></label>
    <button disabled={busy||preview} className="primary">Desbloquear pista</button>
  </form>
  return <>
    {!!clue.tag&&<span className="studio-tag">{clue.tag}</span>}
    {clue.hasUV && !board.master && !preview && <div className="studio-secret">
      <button disabled={busy} aria-pressed={!!uv} onClick={async()=>{
        if(uv){illuminate('');return}
        try{illuminate((await writeBoard(campaign,board,'uv',{id})).uv||'')}catch(e){fail(message(e))}
      }}>Lanterna UV</button>
      {uv&&<p className="uv-light">{uv}</p>}{error&&<p role="alert">{error}</p>}
    </div>}
    {board.master && <div className="studio-tools">
      <div className="mural-buttons">
        <button disabled={busy} onClick={()=>layout({fixed:!clue.fixed})}>{clue.fixed?'Desbloquear posição':'Bloquear posição'}</button>
        <button disabled={busy} title="Criar uma cópia secreta" onClick={()=>void save('duplicate',{id})}>Duplicar</button>
        {clue.bundle && <button disabled={busy} onClick={()=>layout({bundle:null})}>Sair do grupo</button>}
        {board.published && ['individual','revealed'].includes(clue.visibility) &&
          <button disabled={busy} onClick={()=>void save('spotlight',{id})}>Apresentar pista</button>}
      </div>
      {image&&<div className="mural-buttons">
        <button disabled={busy||clue.fixed} onClick={()=>layout({layer:50})}>Trazer para frente</button>
        <button disabled={busy||clue.fixed} onClick={()=>layout({layer:-50})}>Enviar para trás</button>
      </div>}
      <details className="studio-fold"><summary>Etiqueta, UV e proteção</summary>
        <form onSubmit={e=>{e.preventDefault();layout({tag:new FormData(e.currentTarget).get('tag')})}}>
          <label>Etiqueta<input list="studio-tags" name="tag" defaultValue={clue.tag||''} maxLength={40} placeholder="Suspeito, vítima, local…"/></label>
          <datalist id="studio-tags">{['Suspeito','Vítima','Local','Evidência'].map(t=><option key={t} value={t}/>)}</datalist>
          <button disabled={busy}>Salvar etiqueta</button>
        </form>
        <form onSubmit={e=>{e.preventDefault();void save('seal',{id,uv:new FormData(e.currentTarget).get('uv')})}}>
          <label>Mensagem UV<textarea name="uv" maxLength={2000} defaultValue={clue.uv||''}/></label>
          <button disabled={busy}>Salvar mensagem UV</button>
        </form>
        <form onSubmit={e=>{
          e.preventDefault()
          const form=e.currentTarget
          void save('seal',{id,answer:new FormData(form).get('answer')}).then(ok=>{if(ok)form.reset()})
        }}>
          <label>Senha do enigma<input required name="answer" type="password" autoComplete="new-password" maxLength={72}/></label>
          <small>Protege o texto e o arquivo. O título permanece visível. Use uma resposta de jogo, nunca uma senha pessoal.</small>
          <button disabled={busy}>{clue.protected?'Trocar senha':'Proteger pista'}</button>
          {clue.protected&&<button type="button" disabled={busy} onClick={()=>{if(confirm('Liberar a pista para todo o público autorizado?'))void save('seal',{id,answer:''})}}>Remover senha</button>}
        </form>
        {clue.body&&<div className="stack">
          <label>Censurar trechos do texto<textarea readOnly ref={body} value={clue.body} rows={5}/></label>
          <small>Selecione o trecho exato. {clue.kind==='document'?'O anexo original fica indisponível aos jogadores enquanto houver censura.':'A censura afeta somente o texto.'}</small>
          <button disabled={busy} onClick={()=>{
            const el=body.current!
            const part=el.value.slice(el.selectionStart,el.selectionEnd)
            if(!part.trim()){fail('Selecione primeiro o trecho que deseja ocultar.');return}
            const start=Array.from(el.value.slice(0,el.selectionStart)).length
            if(masks.some(m=>start<m.start+Array.from(m.text).length&&start+Array.from(part).length>m.start)){
              fail('A seleção inclui um trecho já censurado.');return
            }
            fail('')
            void save('seal',{id,masks:[...masks,{start,text:part}]})
          }}>Censurar seleção</button>
          {error && <small role="alert">{error}</small>}
          {masks.map((part,i)=><button key={i} disabled={busy} onClick={()=>void save('seal',{id,masks:masks.filter((_,index)=>index!==i)})}>
            Revelar “{part.text.slice(0,45)}” · posição {part.start+1}</button>)}
        </div>}
      </details>
    </div>}
  </>
}
