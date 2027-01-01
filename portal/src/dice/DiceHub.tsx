import {useCallback,useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {supabase} from '../supabase'
import {command,help,rpc,scopes,type Card,type ChatPage,type Pending,type Preset,type Send,type State} from './api'
import {Cards,History} from './Cards'
import {ClearChat,Trash} from './ClearChat'
import {Master,RollForm} from './Controls'
import {Appearance,defaults,themes,enableAudio,Tray,type Style} from './Tray'
import './dice.css'

function D20(){return <svg viewBox="0 0 44 46" aria-hidden="true" width="35" height="37" fill="none" stroke="currentColor" strokeWidth="1.25">
 <path d="M22 2 42 13v21L22 44 2 34V13Z M22 2v8L2 13l7 18-7 3m40 0-7-3 7-18-20-3L9 31h26L22 10M9 31l13 13 13-13"/>
 <text fill="currentColor" stroke="none" x="22" y="28" fontSize="11" textAnchor="middle" fontWeight="bold">20</text></svg>}
const tabs=['Chat','Rolar','Histórico','Mestre','Opções','Ajuda'] as const
type Tab=typeof tabs[number]
function loadStyle(key:string){
 try{
   const saved:Partial<Style>|null=JSON.parse(localStorage.getItem(key)||'null')
   if(!saved||typeof saved!=='object'||Array.isArray(saved))return defaults
   const style={...defaults,...saved}
   if(typeof style.theme==='string'&&Object.hasOwn(themes,style.theme))return style
   return {...style,theme:defaults.theme,color:defaults.color}
 }catch{return defaults}
}
export function DiceHub({campaign,user,initial,mural}:{campaign:string;user:string;initial:string;mural:boolean}){
 const [root,mount]=useState<Element>(document.body),dialog=useRef<HTMLDialogElement>(null),body=useRef<HTMLDivElement>(null)
 const [open,show]=useState(false),[tab,change]=useState<Tab>('Chat'),[s,set]=useState<State>(),[pending,notify]=useState<Pending[]>([])
 const [id,select]=useState<string|null>(initial||null),[scope,visibility]=useState('all'),[npc,name]=useState(''),[message,write]=useState('')
 const [preset,fill]=useState<Preset>({}),[revision,bump]=useState(0),[busy,wait]=useState(false),[error,fail]=useState(''),[status,say]=useState('')
 const [offline,report]=useState(''),[animation,animate]=useState<Card>(),[connected,live]=useState(false),[retry,retryWith]=useState<()=>void>()
 const [clearing,confirmClear]=useState<{roll?:Card}>()
 const styleKey='limiar-dados-'+user,[style,paint]=useState(()=>loadStyle(styleKey)),submitting=useRef(false)
 useEffect(()=>{
   try{localStorage.setItem(styleKey,JSON.stringify(style))}
   catch{fail('O navegador não permitiu salvar a aparência.')}
 },[styleKey,style])
 const current=useRef(''),serial=useRef(0),isOpen=useRef(false),locked=useRef(false),queued=useRef(false)
 const agent=s?.agents.find(a=>a.id===(id??s.agents.find(a=>a.own)?.id))
 const updateTray=useCallback((cards:Card[])=>{
   const last=cards[0]
   // Limpar pode trazer uma rolagem antiga ao topo. Anime só lançamentos novos.
   if(!current.current)current.current=last?.id||'0'
   if(last&&BigInt(last.id)>BigInt(current.current)){
     current.current=last.id
     if(last.expression)animate(last)
   }
   animate(previous=>previous&&cards.some(c=>c.id===previous.id)?previous:undefined)
 },[])
 const refresh=useCallback(async()=>{
   if(document.hidden)return
   if(locked.current){queued.current=true;return}
   locked.current=true
   const seq=++serial.current,full=isOpen.current
   try{
     const next=await rpc<State>(campaign,full?'fetch':'pending')
     if(seq!==serial.current)return
     notify(next.pending);report('')
     if(full&&isOpen.current){
       updateTray(next.cards);set(next)
     }
   }catch(e){if(seq===serial.current){report((e as Error).message);if((e as Error).message.includes('acesso')){set(undefined);notify([])}}}
   finally{locked.current=false;if(queued.current){queued.current=false;void refresh()}}
 },[campaign,updateTray])
 const cleared=(result:ChatPage,notice:string)=>{
   // Invalidar uma leitura iniciada antes da confirmação, mesmo em rede lenta.
   serial.current++
   set(old=>old&&{...old,cards:result.cards,asOf:result.asOf})
   updateTray(result.cards)
   confirmClear(undefined);say(notice)
   void refresh()
 }
 useEffect(()=>{
   const frame=requestAnimationFrame(()=>mount(mural?document.querySelector('dialog.mural-window[open]')||document.body:document.body))
   return ()=>cancelAnimationFrame(frame)
 },[mural])
 useEffect(()=>{
   const api=supabase(),filter={schema:'public',table:'dice_events',filter:'user_id=eq.'+user}
   let timer=0
   const sync=()=>{clearTimeout(timer);timer=window.setTimeout(refresh,90)}
   const channel=api.channel('dados-'+campaign+'-'+user)
     .on('postgres_changes',{...filter,event:'INSERT'},sync)
     .on('postgres_changes',{...filter,event:'UPDATE'},sync)
     .subscribe(state=>{live(state==='SUBSCRIBED');if(state==='SUBSCRIBED')sync()})
   const poll=setInterval(sync,18000)
   window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync)
   return ()=>{serial.current++;clearTimeout(timer);clearInterval(poll);void api.removeChannel(channel)
     window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',sync)}
 },[campaign,user,refresh])
 useEffect(()=>{
   isOpen.current=open
   if(open){if(dialog.current&&!dialog.current.open)dialog.current.showModal()}
   else{
     dialog.current?.close();current.current='';animate(undefined)
     serial.current++;set(undefined);confirmClear(undefined);say('')
   }
   void refresh()
 },[open,root,refresh])
 const rollForm=useCallback((data:Preset={})=>{
   if(data.agent)select(data.agent)
   fail('');say('');fill(data);bump(n=>n+1);change('Rolar');show(true)
 },[])
 useEffect(()=>{
   const fromSheet=(e:Event)=>{
     e.preventDefault()
     const data=(e as CustomEvent<Preset>).detail
     if(!Object.keys(data).length){change('Chat');show(true)}
     else rollForm(data)
   }
   window.addEventListener('limiar-roll',fromSheet)
   return ()=>window.removeEventListener('limiar-roll',fromSheet)
 },[rollForm])
 useEffect(()=>{if(body.current)body.current.scrollTop=0},[tab,revision])
 useEffect(()=>{if(animation){const timeout=setTimeout(()=>animate(undefined),4200);return ()=>clearTimeout(timeout)}},[animation])
 const send:Send=async(op,data)=>{
   if(submitting.current)return false
   if(style.sound)enableAudio()
   const payload={nonce:crypto.randomUUID(),...data}
   submitting.current=true;wait(true);fail('');say('');retryWith(undefined)
   try{
     const res=await rpc<{concealed?:boolean;final?:number;applied?:unknown[]}>(campaign,op,payload)
     if(op==='roll'&&tab==='Rolar'&&preset.committed){
       try{preset.committed(res.final)}catch{fail('Rolagem registrada. Confira os recursos da ficha.')}
     }
     if(res.concealed)say('Rolagem enviada somente ao mestre.')
     if(op==='apply')say(res.applied?.length?'PV atualizados na ficha.':'Esse resultado já foi aplicado.')
     if(['rules','effect','request'].includes(op))say(op==='request'?'Teste enviado.':'Alteração salva.')
     if(['roll','repeat','chat','batch'].includes(op)){write('');change('Chat');fill({});if(body.current)body.current.scrollTop=0}
     await refresh()
     return true
   }catch(e){
     const reason=(e as Error).message;fail(reason)
     if(reason.includes('Conexão'))retryWith(()=>()=>void send(op,payload))
     return false
   }finally{wait(false);submitting.current=false}
 }
 const submit=()=>{
   try{
     const {op,data}=command(message,agent)
     if(op==='help'){change('Ajuda');write('');return}
     void send(op,{scope,agent:agent?.id,npc,...data})
   }catch(e){fail((e as Error).message)}
 }
 const respond=(r:Pending)=>{
   visibility('secret')
   rollForm({kind:'skill',request:r.id,skill:r.skill,title:r.actor+' · '+r.title,agent:r.agent,dt:r.dt??undefined,hidden:r.hidden})
 }
 const requests=pending.map(r=><button className="dx-request" key={r.id+r.agent} onClick={()=>respond(r)}>
 <small>O mestre solicitou um teste · {r.actor}</small>Rolar {r.title} {r.hidden?' · DT secreta':r.dt!=null?' · DT '+r.dt:''}</button>)
 return createPortal(<div className="dx-root" onKeyDown={e=>{if(open)e.stopPropagation()}}>
 {!open&&<><button className="dx-launch" aria-label="Dados e chat da campanha" title="Dados e chat" onClick={()=>{change('Chat');show(true)}}><D20/>{!!pending.length&&<b>{pending.length}</b>}</button>
 {pending[0]&&<div className="dx-alert" role="status">{requests[0]}</div>}</>}
 <dialog ref={dialog} className="dx-panel" aria-label="Dados da campanha" onCancel={e=>{e.preventDefault();show(false)}} onClick={e=>{if(e.target===dialog.current)show(false)}}>
 <div className="dx-shell">
 <header className="dx-head"><D20/><div><h2>Dados da campanha</h2><small>{s?.rules.session||'Mesa'} · {connected?'Ao vivo':'Atualização periódica'}</small></div>
 {tab==='Chat'&&<button className="dx-trash" type="button" aria-label="Limpar chat" title="Limpar chat"
   disabled={busy||!s?.asOf} onClick={()=>confirmClear({})}><Trash/></button>}
 <button aria-label="Atualizar dados" onClick={()=>void refresh()}>↻</button><button aria-label="Fechar dados" onClick={()=>show(false)}>×</button></header>
 <nav>{tabs.map(label=>(label!=='Mestre'||s?.master)&&<button key={label} aria-pressed={tab===label} onClick={()=>{fail('');say('');if(label==='Rolar')rollForm();else change(label)}}>{label}</button>)}</nav>
 {offline&&<p role="alert">{offline} <button onClick={()=>void refresh()}>Tentar novamente</button></p>}
 <fieldset className="dx-content" disabled={busy}>
 {s&&(tab==='Chat'||tab==='Rolar')&&<div className="dx-actor"><select aria-label="Agente da rolagem" disabled={tab==='Rolar'&&!!preset.agent} value={agent?.id||''} onChange={e=>select(e.target.value)}>
 <option value="">{s.master?'Mestre ou NPC':'Como jogador'}</option>{s.agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
 <select aria-label="Visibilidade" value={scope} onChange={e=>visibility(e.target.value)}>{Object.entries(scopes).filter(([k])=>tab!=='Rolar'||!preset.request||k==='secret'||k==='all').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 {s.master&&!agent&&<input placeholder="Nome do NPC ou criatura (opcional)" maxLength={80} value={npc} onChange={e=>name(e.target.value)}/>}</div>}
 <div className="dx-body" ref={body}>
 {!s&&!offline&&<p>Carregando a mesa…</p>}
 {s&&tab==='Chat'&&<>{requests}{style.enabled&&animation&&<Tray card={animation} style={style}/>}
 <Cards cards={s.cards} s={s} send={send} campaign={campaign} onClear={s.asOf?roll=>confirmClear({roll}):undefined}/></>}
 {s&&tab==='Rolar'&&<RollForm key={revision} s={s} send={send} preset={preset} agent={agent} scope={scope} npc={npc}/>}
 {s&&tab==='Histórico'&&<History campaign={campaign} s={s} send={send} revision={s.cards[0]?.id||''}/>}
 {s?.master&&tab==='Mestre'&&<><label>Visibilidade das rolagens em massa<select value={scope} onChange={e=>visibility(e.target.value)}>{Object.entries(scopes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><Master s={s} send={send} scope={scope}/></>}
 {tab==='Opções'&&<Appearance style={style} update={v=>{paint(v);if(v.sound)enableAudio()}}/>}
 {tab==='Ajuda'&&<div className="dx-block">{help.map(([cmd,info])=><div key={cmd}><code>{cmd}</code><p>{info}</p></div>)}</div>}
 </div>
 {error&&<p role="alert">{error} {retry&&<button onClick={retry}>Reenviar com segurança</button>}</p>}
 {status&&<p role="status">{status}</p>}
 {s&&tab==='Chat'&&<form className="dx-chat" onSubmit={e=>{e.preventDefault();submit()}}>
 <input autoComplete="off" aria-label="Mensagem ou rolagem" placeholder="Mensagem, 3#d20+5 ou /help" value={message} onChange={e=>write(e.target.value)} maxLength={1500}/>
 <button className="dx-main" disabled={!message.trim()||!!retry}>Enviar</button></form>}
 </fieldset>
 </div></dialog>
 {open&&clearing&&s&&<ClearChat campaign={campaign} state={s} roll={clearing.roll} done={cleared} cancel={()=>confirmClear(undefined)}/>}
 </div>,root)
}
