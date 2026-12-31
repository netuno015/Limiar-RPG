import {useCallback,useEffect,useState} from 'react'
import {stamp,type Book,type Fields,type Message,type Model,type Room} from '../api'
import {useFile} from '../media'
import {AssetView} from '../os/Media'
import {Share,useRecords,ImportFile} from './shared'
import {Options} from '../os/Fields'

export function Dialer({m}:{m:Model}){
 const [number,type]=useState(m.context?.replace(/^L-/,'')||''),[group,people]=useState<string[]>([]),[line,pick]=useState(''),[branch,choose]=useState('')
 const {items}=useRecords(m,'line')
 const peer=m.state.people.find(p=>p.number==='L-'+number),station=items.find(t=>t.id===line)
 function press(k:string){
  if(station)choose(k)
  else type(k==='⌫'?number.slice(0,-1):(number+k).slice(0,14))
 }
 const match=items.find(i=>i.data.number===number)
 return <div className="ph-box">
  <input aria-label="Discar número" placeholder="Número da campanha" inputMode="numeric" value={number} onChange={e=>type(e.target.value.replace(/\D/g,'').slice(0,14))}/>
  <div className="app-dial">{Array.from('123456789*0⌫').map(k=><button key={k} onClick={()=>press(k)}>{k}</button>)}</div>
  {station?<article>{station.title}<p>{station.body}</p><p>{station.data['key'+branch]||''}</p><ImportFile item={station} m={m}/><button onClick={()=>{pick('');choose('')}}>Encerrar central</button></article>:
   <button disabled={!m.state.signal||!number} onClick={()=>{if(match)pick(match.id);else if(peer)m.dial(peer.id,false);else m.report('Número indisponível na campanha.')}}>Discar {peer?.label}</button>}
  <details><summary>Chamada em grupo</summary>
   {m.state.people.map(a=><label key={a.id}><input type="checkbox" checked={group.includes(a.id)} onChange={()=>people(group.includes(a.id)?group.filter(id=>id!==a.id):[...group,a.id])}/>{m.name(a.id)}</label>)}
   <button disabled={!group.length||group.length>4||!!m.state.meeting} onClick={()=>m.conference(group)}>Chamar grupo · até 5 linhas</button>
  </details>
  <Voicemail m={m}/>
 </div>
}
function Voicemail({m}:{m:Model}){
 const {items:cloud}=useRecords(m,'clipboard')
 const items=cloud.filter(a=>a.data.voice==='true')
 return <details><summary>Correio de voz · {items.length}</summary>
 {items.map(a=><article key={a.id}>{a.title} · {a.sender} · {stamp(a.at)}<ImportFile item={a} m={m}/></article>)}</details>
}
export function ContactCard({m,peer}:{m:Model;peer:string}){
 const c=m.state.contacts.find(t=>t.peer===peer),p=m.state.people.find(t=>t.id===peer)
 const [data,put]=useState<Book>(c?.details||{}),[voice,set]=useState('')
 const src=useFile(m.run,m.state.files.find(f=>f.id===c?.details?.photo)?.id)
 if(!p)return null
 return <>
   {src&&<img className="app-avatar" src={src} alt={m.name(peer)}/>}
   {c&&<details><summary>{c.details?.favorite?'★ ':''}Ficha do contato · {c.details?.category}</summary>
     {Object.entries({alias:'Apelido',numbers:'Outros números',address:'Endereço',job:'Profissão',organization:'Organização',category:'Categoria',description:'Descrição',private:'Anotações particulares'}).map(([k,label])=>
      <label key={k}>{label}<input maxLength={160} value={String(data[k as keyof Book]||'')} onChange={e=>put({...data,[k]:e.target.value})}/></label>)}
     <label>Foto<select value={data.photo||''} onChange={e=>put({...data,photo:e.target.value})}><option value="">Nenhuma</option>{m.state.files.filter(f=>f.own&&f.mime.startsWith('image')).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
     <label>Toque<select value={data.tone||''} onChange={e=>put({...data,tone:e.target.value})}><Options dict={{'':'Padrão',off:'Silencioso',echo:'Eco',pulse:'Pulso'}}/></select></label>
     <label><input type="checkbox" checked={!!data.favorite} onChange={e=>put({...data,favorite:e.target.checked})}/> Favorito</label>
     <button onClick={()=>void m.run('app_contact',{peer,data})}>Salvar detalhes</button>
     <Share m={m} body={m.name(peer)+' · '+p.number}/>
     {m.state.calls.filter(a=>a.peer===peer).map(l=><small key={l.id}>{stamp(l.created)} · {l.outgoing?'Realizada':'Recebida'}</small>)}
   </details>}
   <details><summary>Deixar recado de voz</summary>
    <select aria-label="Gravação" value={voice} onChange={e=>set(e.target.value)}><option value="">Selecione um áudio</option>{m.state.files.filter(f=>f.own&&f.mime.startsWith('audio')).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
    <button disabled={!voice} onClick={async()=>{if(await m.run('app_save',{category:'clipboard',title:'Recado de voz',data:{voice:'true'},audience:[peer],file:voice})){set('');m.report('Recado enviado.')}}}>Enviar recado</button>
   </details>
 </>
}
export function RoomOptions({m,r}:{m:Model;r:Room}){
 const [q,type]=useState(''),[items,set]=useState<Message[]>([]),[peer,pick]=useState('')
 const prefs=r.prefs||{}
 const save=(v:Fields)=>m.run('app_room',{room:r.id,details:{...prefs,...v}})
 return <details className="ph-box"><summary>Pesquisar e configurar conversa</summary>
 <input type="search" value={q} placeholder="Texto no histórico" onChange={e=>type(e.target.value)}/>
 <button disabled={!q.trim()} onClick={async()=>set((await m.run<{items:Message[]}>('app_search',{room:r.id,query:q},true))?.items||[])}>Pesquisar histórico</button>
 {items.map(a=><article key={a.id}><small>{stamp(a.sent)}</small>{a.body}</article>)}
 {(['pinned','mute','archive'] as const).map((k,i)=><label key={k}><input type="checkbox" checked={!!prefs[k]} onChange={()=>void save({[k]:!prefs[k]})}/>{['Fixar','Silenciar','Arquivar'][i]}</label>)}
 <label>Fundo da conversa<select value={prefs.wall||''} onChange={e=>void save({wall:e.target.value})}><Options dict={{'':'Padrão',wine:'Vinho',lake:'Noturno',forest:'Bosque'}}/></select></label>
 {r.owner&&r.grouped&&<>
  <select aria-label="Adicionar participante" value={peer} onChange={e=>pick(e.target.value)}><option value="">Escolher participante</option>{m.state.people.filter(p=>!r.peers.includes(p.id)).map(p=><option value={p.id} key={p.id}>{p.label}</option>)}</select>
  <button disabled={!peer} onClick={async()=>{if(confirm('O participante terá acesso ao histórico do grupo. Adicionar?')&&await m.run('app_invite',{room:r.id,peer}))pick('')}}>Adicionar ao grupo</button>
 </>}
 </details>
}
export function MessageActions({m,msg:x,room,reply,visible}:{m:Model;msg:Message;room:string;reply:(v:Message)=>void;visible:boolean}){
 const [single,show]=useState<{body:string;media?:{content:string;mime:string}}>(),[body,set]=useState(x.body)
 const args={room,message:x.id}
 const mine=x.sender===m.device.id
 useEffect(()=>{if(!visible)show(undefined)},[visible])
 const once=useCallback(async<T,>()=>single?.media as T,[single])
 if(x.details?.deleted)return null
 if(x.once&&!mine)return single?<div><p>{single.body}</p>{single.media&&<AssetView run={once} args={{}}/>}<button onClick={()=>show(undefined)}>Fechar definitivamente</button></div>:
  <button disabled={x.viewed} onClick={async()=>{if(confirm('Abrir agora? A mensagem só poderá ser consultada uma vez.'))show(await m.run('app_once',args))}}>{x.viewed?'Já visualizada':'Ver uma vez'}</button>
 const number=x.body.match(/L-\d{8,14}/)?.[0]
 return <>
  {!!x.reactions?.length&&<small>{x.reactions.join(' ')}</small>}
  {x.details?.location&&<button onClick={()=>m.launch('maps',String(x.details?.location))}>Abrir localização no mapa</button>}
  {number&&<button onClick={()=>m.launch('contacts',number)}>Adicionar {number}</button>}
  <details><summary>Ações da mensagem</summary>
   {!x.once&&!x.vanish&&<><button onClick={()=>reply(x)}>Responder</button>
   <Share m={m} body={x.body} file={x.file_id} title="Encaminhar mensagem"/></>}
   <div className="ph-row">{['👍','❤️','🔍','😱','😂',''].map(e=><button key={e} onClick={()=>void m.run('app_react',{...args,emoji:e})}>{e||'Retirar'}</button>)}</div>
   {mine&&<>{!x.once&&!x.details?.corrupt&&<><textarea maxLength={2000} value={body} onChange={e=>set(e.target.value)}/><button disabled={!body.trim()} onClick={()=>void m.run('app_edit',{...args,body})}>Salvar edição</button></>}
    <button onClick={()=>{if(confirm('Apagar para todos?'))void m.run('app_delete_message',args)}}>Apagar mensagem</button></>}
  </details>
 </>
}
