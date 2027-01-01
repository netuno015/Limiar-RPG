import {useState} from 'react'
import type {Model} from '../api'
import {Share} from '../apps/shared'
import {style,dataOf} from './common'

function address(raw:string){
 const value=raw.trim()
 if(!value||value.length>1500)return ''
 if(!value.includes('.')||/\s/.test(value)){
   if(/^[a-z]+:/i.test(value))return ''
   return 'https://duckduckgo.com/?q='+encodeURIComponent(value)
 }
 try{
  const u=new URL(/^[a-z]+:/i.test(value)?value:'https://'+value)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname===location.hostname||!u.hostname.includes('.')||
    /(^|\.)(localhost|local|internal|supabase\.co)\.?$|^[\d.]+$|:/.test(u.hostname))return ''
  return u.href
 }catch{return ''}
}
type Page={urls:string[];index:number}
const empty=():Page=>({urls:[''],index:0})
export function Internet({m}:{m:Model}){
 const [tabs,set]=useState<Page[]>([empty()]),[idx,pick]=useState(0),[q,write]=useState(''),[local,privateMode]=useState(false)
 const [serial,reload]=useState(0),[loading,wait]=useState(false)
 const cfg=m.state.style||{},page=tabs[idx]!,url=page.urls[page.index]||''
 const list=(key:string)=>dataOf<string[]>(cfg[key],[],a=>Array.isArray(a)&&a.every(x=>typeof x==='string'&&!!address(x)))
 const marks=list('marks'),hist=list('history')
 function change(next:Page){
   const u=next.urls[next.index]||''
   set(tabs.map((t,i)=>i===idx?next:t));write(u);wait(!!u);reload(n=>n+1)
 }
 function visit(value:string){
   const u=address(value)
   if(!u){m.report('Use um endereço HTTPS externo ou termos de pesquisa.');return}
   const urls=[...page.urls.slice(0,page.index+1),u].slice(-40)
   change({urls,index:urls.length-1})
   if(!local){
     const recent=[u,...hist.filter(k=>k!==u)].slice(0,12)
     while(recent.length>1&&JSON.stringify(recent).length>6000)recent.pop()
     void style(m,{history:JSON.stringify(recent)})
   }
 }
 function choose(next:Page[],index:number){
   const u=next[index]?.urls[next[index]!.index]||''
   set(next);pick(index);write(u);wait(!!u)
 }
 return <section className="v2-web">
  <small>INTERNET EXTERNA · A página pode receber seu IP. Fora do modo privado, endereços e buscas ficam no histórico deste aparelho virtual.</small>
  <div className="v2-actions">{tabs.map((a,i)=><button key={i} aria-pressed={idx===i} onClick={()=>choose(tabs,i)}>{i+1} {a.urls[a.index]?new URL(a.urls[a.index]!).hostname.slice(0,12):'Nova aba'}</button>)}
  <button disabled={tabs.length>=6} onClick={()=>choose([...tabs,empty()],tabs.length)}>+</button>
  <button onClick={()=>choose(tabs.length>1?tabs.filter((_,i)=>i!==idx):[empty()],0)}>Fechar</button></div>
  <form onSubmit={e=>{e.preventDefault();visit(q)}}>
   <input type="text" aria-label="Endereço externo" value={q} onChange={e=>write(e.target.value)} placeholder="Pesquisar ou acessar https://" autoComplete="off"/>
   <nav className="v2-actions">
    <button type="button" disabled={!page.index} onClick={()=>change({...page,index:page.index-1})}>←</button>
    <button type="button" disabled={page.index>=page.urls.length-1} onClick={()=>change({...page,index:page.index+1})}>→</button>
    <button type="button" disabled={!url} onClick={()=>change(page)}>Atualizar</button><button>Acessar</button>
   </nav>
  </form>
  <label><input type="checkbox" checked={local} onChange={e=>{privateMode(e.target.checked);choose([empty()],0)}}/> Privado · trocar fecha as abas externas</label>
  {url&&<>
   <a href={url} target="_blank" rel="noopener noreferrer">Abrir em nova aba ↗</a>
   <small>{loading?'Carregando…':'Se a página impedir a visualização, use a nova aba.'}</small>
   <iframe key={idx+'-'+serial} src={url} title="Internet externa isolada" sandbox="allow-scripts" referrerPolicy="no-referrer" allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'" onLoad={()=>wait(false)}/>
   <div className="ph-row"><button onClick={async()=>{try{await navigator.clipboard.writeText(url);m.report('Endereço copiado.')}catch{m.report('Copie pela barra de endereço.')}}}>Copiar URL</button>
   {!local&&<><button onClick={()=>void style(m,{marks:JSON.stringify(marks.includes(url)?marks.filter(k=>k!==url):[url,...marks].slice(0,10))})}>{marks.includes(url)?'★ Remover':'☆ Favoritar'}</button>
   <button onClick={()=>void style(m,{homepage:url})}>Usar como início</button></>}</div>
   <Share m={m} title="Compartilhar link" body={url}/>
  </>}
  {cfg.homepage&&<button onClick={()=>visit(cfg.homepage!)}>Início · {cfg.homepage}</button>}
  {!local&&<details><summary>Favoritos e histórico</summary>
   {marks.map(k=><button key={k} onClick={()=>visit(k)}>★ {k}</button>)}
   {hist.map(k=><button key={k} onClick={()=>visit(k)}>{k}</button>)}
   <button onClick={()=>void style(m,{history:'[]'})}>Limpar histórico externo</button>
  </details>}
 </section>
}
