import {Internet} from '../v2/Internet'
import {useState} from 'react'
import type {Model} from '../api'
import {useFile} from '../media'
import {Share,ImportFile,useRecords,setPrefs} from './shared'
import {StoryBody} from '../os/Explorer'
import {toggle} from '../os/model'

export function Network({m,children}:{m:Model;children?:import('react').ReactNode}){
 const [real,switchMode]=useState(false)
 const {items,save}=useRecords(m,'site')
 const [tabs,set]=useState([m.context||'']),[index,pick]=useState(0),[q,type]=useState(m.context||''),[privateMode,privacy]=useState(false)
 const [form,change]=useState('')
 const prefs=m.state.personal||{},current=tabs[index]||'',marks=prefs.bookmarks||[]
 function visit(value:string){
  set(tabs.map((s,i)=>index===i?value:s));type(value)
  if(!privateMode&&value.trim())void setPrefs(m,{webHistory:[value,...(prefs.webHistory||[]).filter(t=>t!==value)].slice(0,20)})
 }
 const sites=items.filter(a=>[a.title,a.data.url,a.data.keywords,a.body].join(' ').toLowerCase().includes(current.toLowerCase()))
 return <><nav className="v2-actions"><button aria-pressed={!real} onClick={()=>switchMode(false)}>Campanha</button><button aria-pressed={real} onClick={()=>switchMode(true)}>Internet real</button></nav>
 {real?<Internet m={m}/>:<div className="ph-box">
   <div className="ph-row">{tabs.map((name,i)=><button key={i} aria-pressed={i===index} onClick={()=>{pick(i);type(name)}}>{i+1} · {name.slice(0,10)}</button>)}
   <button disabled={tabs.length>=8} onClick={()=>{pick(tabs.length);set([...tabs,'']);type('')}}>+ Aba</button>
   <button disabled={tabs.length===1} onClick={()=>{const next=tabs.filter((_,i)=>i!==index);set(next);pick(0);type(next[0]||'')}}>Fechar aba</button></div>
   <form onSubmit={e=>{e.preventDefault();visit(q)}}><input type="search" aria-label="Endereço interno" placeholder="Endereço ou palavra-chave" maxLength={110} value={q} onChange={e=>type(e.target.value)}/><button>Visitar</button></form>
   <label><input type="checkbox" checked={privateMode} onChange={e=>privacy(e.target.checked)}/> Não registrar pesquisas</label>
   <details><summary>Favoritos e histórico</summary>
    {marks.map(t=><button key={t} onClick={()=>visit(t)}>★ {t}</button>)}
    {prefs.webHistory?.map(t=><button key={t} onClick={()=>visit(t)}>{t}</button>)}
    <button onClick={()=>void setPrefs(m,{webHistory:[]})}>Limpar histórico</button>
   </details>
   {sites.map(a=><article key={a.id} className="ap-site" data-model={a.data.template}>
    <small>{a.data.template} · {a.data.url}</small><b>{a.title}</b>
    <button aria-label="Favoritar página" onClick={()=>void setPrefs(m,{bookmarks:toggle(marks,a.data.url||a.title).slice(-20)})}>{marks.includes(a.data.url||a.title)?'★':'☆'}</button>
    <StoryBody text={a.body}/><ImportFile m={m} item={a}/>
    {a.data.link&&<button onClick={()=>visit(a.data.link!)}>{a.data.link}</button>}
    {a.data.action&&a.owner&&!a.mine&&<form onSubmit={async e=>{e.preventDefault()
      if(form.trim()&&await save('mail',a.title,form,{},{audience:[a.owner]})){change('');m.report('Resposta entregue ao NPC.')}}
    }><input maxLength={500} placeholder="Resposta fictícia · não use dados reais" value={form} onChange={e=>change(e.target.value)}/><button>{a.data.action}</button></form>}
   </article>)}
 {children}</div>}</>
}
export function Maps({m}:{m:Model}){
 const maps=m.state.apps.filter(a=>a.kind==='map')
 const [id,select]=useState(''),[q,search]=useState(m.context||''),[pos,move]=useState({x:50,y:50}),[name,type]=useState(''),[memo,note]=useState(''),[route,add]=useState<string[]>([]),[scale,units]=useState(100)
 const map=maps.find(a=>a.id===id)||maps[0]
 const src=useFile(m.run,map?.file_id)
 const {items,save,remove,flag}=useRecords(m,'marker zone')
 const markers=items.filter(i=>i.data.map===map?.title||!i.data.map||i.data.map===map?.id)
 const points=route.map(t=>markers.find(a=>a.id===t)).filter(t=>!!t)
 const width=Number(markers.find(t=>t.category==='zone')?.data.scale)||scale
 const length=points.reduce((n,p,i)=>{const prev=points[i-1];return prev?n+Math.hypot(Number(prev.data.x)-Number(p!.data.x),Number(prev.data.y)-Number(p!.data.y))*width/100:n},0)
 return <div className="ph-box">
   <select aria-label="Mapa ativo" value={map?.id||''} onChange={e=>{select(e.target.value);add([])}}>{maps.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select>
   <div className="ap-map" onClick={e=>{const b=e.currentTarget.getBoundingClientRect();move({x:Math.round(100*(e.clientX-b.left)/b.width),y:Math.round(100*(e.clientY-b.top)/b.height)})}}>
     {src&&<img src={src} alt={map?.title}/>}
     <svg viewBox="0 0 100 100"><polyline fill="none" points={points.map(p=>Number(p!.data.x)+','+Number(p!.data.y)).join(' ')} stroke="#ffcc73" strokeWidth="1"/></svg>
     {markers.map((t,i)=><span key={t.id} style={{left:Number(t.data.x)+'%',top:Number(t.data.y)+'%'}}>{i+1}</span>)}
     <span style={{left:pos.x+'%',top:pos.y+'%'}}>+</span>
   </div>
   <small>Selecione uma região · {pos.x}, {pos.y}</small>
   <input placeholder="Nome ou endereço" maxLength={100} value={name} onChange={e=>type(e.target.value)}/>
   <input placeholder="Observação" value={memo} onChange={e=>note(e.target.value)}/>
   <button disabled={!name.trim()} onClick={async()=>{if(await save('marker',name,memo,{map:map?.id||'',...pos})){type('');note('')}}}>Marcar local</button>
   <input type="search" placeholder="Buscar endereço" value={q} onChange={e=>search(e.target.value)}/>
   <label>Metros por lado<input type="number" min="1" value={scale} onChange={e=>units(Math.max(1,+e.target.value))}/></label>
   <small>Rota · {points.map(p=>p?.title).join(' → ')} · {length.toFixed(1)} m</small>
   {markers.map((a,i)=>(a.title+' '+a.body).toLowerCase().includes(q.toLowerCase())&&<article key={a.id}>
      <b>{i+1} · {a.title}</b><p>{a.body}</p>
      <button onClick={()=>add(toggle(route,a.id))}>{route.includes(a.id)?'Retirar da rota':'+ Rota'}</button>
      <button onClick={()=>void flag(a,{visited:a.flags.visited?'':new Date().toLocaleString('pt-BR')})}>{a.flags.visited||'Marcar visita'}</button>
      <Share m={m} body={a.title+' · '+a.data.x+','+a.data.y}/>{a.mine&&<button onClick={()=>remove(a)}>Excluir local</button>}
   </article>)}
   {!m.device.npc&&<button onClick={()=>m.launch('os:track')}>Localizar aliados</button>}
 </div>
}
