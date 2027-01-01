import {useState} from 'react'
import {layout} from './v2/Appearance'
import {style} from './v2/common'
import {catalog} from './apps/Control'
import {hm,type Model} from './api'
export const names:Record<string,string>={messages:'Mensagens',calls:'Telefone',contacts:'Contatos',gallery:'Galeria',
 camera:'Câmera',notes:'Notas',recorder:'Gravador',maps:'Mapas',browser:'Navegador',files:'Arquivos',
 calculator:'Calculadora',clock:'Relógio',store:'Loja',settings:'Ajustes',alerts:'Notificações'}
const paths:Record<string,string>={
 messages:'M4 4H20Q22 4 22 7V15Q22 18 19 18H9L3 22V18Q2 18 2 15V7Q2 4 4 4M7 9H17M7 13H13',
 calls:'M5 2L9 3L10 8L7 10Q9 15 14 17L16 14L21 15L22 19Q21 23 15 21Q3 17 2 6Q2 3 5 2Z',
 contacts:'M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8M4 21Q4 14 12 14Q20 14 20 21Z',
 gallery:'M3 3H21V21H3ZM3 17L9 10L15 16L18 13L21 16M17 8A1.5 1.5 0 1 1 14 8A1.5 1.5 0 1 1 17 8',
 camera:'M2 6H7L9 3H15L17 6H22V20H2ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13',
 notes:'M4 2H20V16L15 22H4ZM15 22V16H20M8 7H16M8 11H14',
 recorder:'M3 10V14M7 6V18M12 2V22M17 8V16M21 10V14',
 maps:'M2 5L9 2L15 5L22 2V19L15 22L9 19L2 22ZM9 2V19M15 5V22',
 browser:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M16 8L13 14L8 16L11 10Z',
 files:'M2 5H9L12 8H22V20H2ZM2 11H22',
 calculator:'M4 2H20V22H4ZM7 6H17V9H7ZM8 13H9M15 13H16M8 17H9M15 17H16',
 clock:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 14',
 store:'M4 8H20L22 22H2ZM8 10V6A4 4 0 0 1 16 6V10',
 settings:'M3 6H10M14 6H21M3 12H6M10 12H21M3 18H14M18 18H21M10 4H14V8H10ZM6 10H10V14H6ZM14 16H18V20H14Z',
 alerts:'M4 18Q7 15 6 10A6 6 0 1 1 18 10Q17 15 20 18ZM10 21H14',
 phone:'M7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20V4Q5 2 7 2ZM10 5H14M11 19H13'
}
export function PIcon({id}:{id:string}){
 return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id]||'M12 1L22 12L12 23L2 12ZM12 7L16 12L12 17L8 12Z'}/></svg>
}
export function Home({model:m,go,badge}:{model:Model;go:(a:string)=>void;badge:number}){
 const {state:s}=m
 const list=['gallery','camera','notes','recorder','maps','browser','files','calculator','clock','store','settings','alerts',
  ...s.apps.filter(a=>s.installed.includes(a.id)).map(a=>a.id),...s.events.filter(e=>e.kind==='app').map(e=>e.id)]
 const cfg=s.policy?.apps||{}
 for(const [id,a] of Object.entries(cfg))if(id!=='puzzle'&&a.mode==='installed'&&!list.includes(id)&&!['messages','contacts','calls','limiar'].includes(id))list.push(id)
 const [page,choose]=useState(0),[folder,open]=useState('')
 const ui=s.style||{},prefs=layout(ui)
 const all=[...new Set([...list,'calls','messages','contacts'])].filter(k=>cfg[k]?.mode!=='removed'&&!prefs.hide.includes(k))
 const order=[...new Set([...prefs.order,...all])].filter(k=>all.includes(k))
 const dock=prefs.dock.filter(k=>all.includes(k)),rest=order.filter(k=>!dock.includes(k))
 const active=rest.filter(k=>!prefs.folders[k]?.trim())
 const folders=[...new Set(rest.map(k=>prefs.folders[k]?.trim()).filter(Boolean))]
 const size=[6,9,12].includes(Number(ui.pages))?Number(ui.pages):Math.max(1,active.length)
 const pages=Math.ceil(active.length/size),current=Math.max(0,Math.min(page,pages-1))
 function move(src:string,to:string){
   if(!order.includes(src)||src===to)return
   const sorted=order.filter(k=>k!==src)
   sorted.splice(order.indexOf(to),0,src)
   const bottom=dock.map(k=>k===src?to:k===to?src:k)
   void style(m,{order:JSON.stringify(sorted),dock:JSON.stringify(bottom)})
 }
 function tile(id:string){
  const rule=cfg[id]
  if(rule?.mode==='removed')return null
  const count=id==='alerts'?badge:id==='messages'?s.rooms.reduce((n,r)=>n+(r.discarded?0:r.unread),0):0
  return <button key={id} draggable onDragStart={e=>e.dataTransfer.setData('text/limiar',id)} onDragOver={e=>e.preventDefault()}
   onDrop={e=>{e.preventDefault();move(e.dataTransfer.getData('text/limiar'),id)}}
   onKeyDown={e=>{if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(id,order[order.indexOf(id)+(e.key==='ArrowLeft'?-1:1)]||id)}}}
   disabled={rule?.mode==='blocked'} onClick={()=>go(names[id]?id:['mail','task','post','clipboard'].includes(id)?'svc:'+id:s.apps.some(a=>a.id===id)||s.events.some(a=>a.id===id)?id:'os:'+id)}><span>{rule?.icon||<PIcon id={id}/>}{count>0&&<i>{count}</i>}</span>
    {rule?.name||names[id]||catalog[id]||s.apps.find(a=>a.id===id)?.title||'Desconhecido'}</button>
 }
 return <div className="ph-home" data-pack={ui.pack}>
   <button className="ph-face" onClick={()=>go('clock')}>
    <b>{hm(m.time)}</b>
    <span>{m.time.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})}</span>
   </button>
   {m.device.npc&&<div className="os-shortcuts"><button onClick={()=>go('services')}>Serviços da campanha</button></div>}
   {!m.device.npc&&<div className="os-shortcuts"><button onClick={()=>go('os')}>Limiar OS</button>
    <button onClick={()=>go('services')}>Serviços</button><button onClick={()=>go('os:found')}>Aparelhos</button>
    {s.config?.limiar&&<button onClick={()=>go('os:mission')}>◈ LIMIAR</button>}
    {s.preferences?.widget&&s.preferences.widget!=='clock'&&s.preferences.widget!=='found'&&<button onClick={()=>go('os:'+s.preferences?.widget)}>{{bank:'Saldo',calendar:'Agenda',weather:'Clima'}[s.preferences.widget]}</button>}
   </div>}
   {!!folders.length&&<nav className="v2-actions">{folders.map(f=><button key={f} aria-pressed={folder===f} onClick={()=>open(folder===f?'':f||'')}>▦ {f}</button>)}</nav>}
   <div className="ph-grid" style={{gridTemplateColumns:'repeat('+Math.min(5,Math.max(3,Number(ui.grid||4)))+',minmax(0,1fr))'}}>
    {(folder?rest.filter(k=>prefs.folders[k]?.trim()===folder):active.slice(current*size,(current+1)*size)).map(tile)}
   </div>
   {!folder&&pages>1&&<div className="v2-actions">{Array.from({length:pages},(_,i)=><button key={i} aria-pressed={current===i} onClick={()=>choose(i)}>{i+1}</button>)}</div>}
   {!!dock.length&&<div className="ph-grid ph-dock" style={{gridTemplateColumns:'repeat('+dock.length+',minmax(0,1fr))'}}>{dock.map(tile)}</div>}
 </div>
}
