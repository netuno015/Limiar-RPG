import {useEffect,useState} from 'react'
import {safeImage} from '../UI'
import {damageTypes,kinds,rpc,scopes,signed,type Card,type Roll,type Page,type State,type Send} from './api'
import {Targets} from './Controls'

const damageName=(key:string)=>Object.hasOwn(damageTypes,key)?damageTypes[key]:key
function Rows({r}:{r:Roll}){
 return <div className="dx-rows">{r.rows.map((row,i)=><div key={i} className={i===r.winner?'dx-best':''}>
 {r.rows.length>1&&<small>{i+1}º</small>}
 <span>{row.groups.map((g,j)=><span key={j}>{g.sign<0?' − ':j?' + ':''}{g.values.map((v,k)=>
 <span key={k}>{k>0?' + ':''}{g.kept.includes(k+1)?<b>{v}</b>:<del>{v}</del>}</span>)}</span>)}{row.fixed!==0&&' '+signed(row.fixed)}</span>
 <strong>= {row.total}</strong></div>)}</div>
}
function Apply({c,s,send}:{c:Card;s:State;send:Send}){
 const [targets,set]=useState<string[]>([]),available=s.agents.filter(a=>!c.changes?.some(x=>x.agent===a.id))
 const action=c.kind==='heal'?'cura':'dano'
 return <details><summary>Aplicar {action} · {c.amount} PV</summary>
 {c.changes?.map(d=><p key={d.agent}>{s.agents.find(a=>a.id===d.agent)?.name} · {d.from} → {d.to} PV {d.detail.map(p=><small key={p.type}>{damageName(p.type)} {p.raw} → {p.applied}</small>)}</p>)}
 {!!available.length&&<><Targets agents={available} targets={targets} set={set} edit/>
 <button disabled={!targets.length} onClick={()=>{
   const names=available.filter(a=>targets.includes(a.id)).map(a=>a.name).join(', ')
   if(window.confirm('Aplicar '+action+' de '+c.amount+' PV em '+names+'? Serão respeitadas as proteções e os limites da ficha.'))
     void send('apply',{id:c.id,targets,confirmed:true}).then(ok=>{if(ok)set([])})
 }}>Confirmar {action}</button></>}</details>
}
export function Cards({cards,campaign,s,send,onClear}:{cards:Card[];campaign:string;s:State;send:Send;onClear?:(roll:Card)=>void}){
 const [pictures,set]=useState<Record<string,string>>({})
 const ids=[...new Set(cards.map(c=>c.agent).filter(Boolean))].sort().join(',')
 useEffect(()=>{
   let active=true
   for(const agent of ids.split(',').filter(Boolean))if(!Object.hasOwn(pictures,agent))
     void rpc<{avatar:string}>(campaign,'portrait',{agent}).then(r=>{
       if(active)set(p=>({...p,[agent]:safeImage(r.avatar)}))
     }).catch(()=>{})
   return ()=>{active=false}
 },[ids,campaign])
 if(!cards.length)return <div className="dx-empty">Nenhum registro. Envie uma mensagem ou role um dado.</div>
 return <div className="dx-cards">{cards.map(c=><article key={c.id} data-scope={c.scope} data-critical={c.critical?'yes':c.fumble?'fail':''}>
 <header>{pictures[c.agent]?<img loading="lazy" src={pictures[c.agent]} alt=""/>:<i>{(c.actor||c.player).slice(0,1)}</i>}
 <div><b>{c.actor||c.player}</b><small>{c.actor?c.player+' · ':''}{scopes[c.scope]||'Destinatários'}{c.request?' · Solicitado':''}{c.kind==='free'?' · Manual':''}</small></div>
 <time title={new Date(c.at).toLocaleString('pt-BR')}>{new Date(c.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</time></header>
 {c.message?<p>{c.message}</p>:<><h4>{c.kind==='request'?'Teste solicitado · ':c.kind==='effect'?'Ajuste temporário · ':''}{c.title}
 {c.kind==='effect'&&' '+signed(c.bonus)+' · '+c.minutes+' min'}</h4>
 {c.story&&<small>{c.story}</small>}
 {c.expression&&<><code>{c.expression}</code><Rows r={c}/>
 {c.parts?.map((p,i)=><div className="dx-part" key={i}>{c.kind==='heal'?'Cura':damageName(p.type)} · {p.amount}
 {p.roll&&<><code>{p.roll.expression}</code><Rows r={p.roll}/>{p.roll.detail?.map((d,j)=><small key={j}>{d.label} {signed(d.value)}</small>)}</>}</div>)}
 <div className="dx-total"><b>{c.kind==='damage'?'Dano total':c.kind==='heal'?'Cura':c.rows.length?'Resultado final':'Dano total'}</b><strong>{c.final}</strong></div>
 {c.kind==='attack'&&c.rows.length>0&&c.amount!=null&&<strong>Dano total · {c.amount}</strong>}
 </>}
 <div className="dx-status">
 {c.success!=null&&<b className={c.success?'dx-pass':'dx-fail'}>{c.success?'Sucesso':'Fracasso'}</b>}
 {c.dt!=null?' DT '+c.dt:c.hidden?' DT secreta':''}{c.critical&&<b>Crítico</b>}{c.fumble&&<b className="dx-fail">Falha crítica</b>}</div>
 {c.expression&&<div className="dx-actions"><details><summary>Detalhes</summary><small>{c.session} · {new Date(c.at).toLocaleString('pt-BR')}</small>
 {c.attr&&<small>{c.attr} {c.score} · {c.low?'Menor':'Maior'} resultado</small>}{c.threshold&&<small>Margem de crítico {c.threshold}</small>}
 {c.detail?.map((d,i)=><small key={i}>{d.label} {signed(d.value)}</small>)}
 <small>Dados riscados são descartados.</small></details>
 {c.mine&&<button onClick={()=>void send('repeat',{id:c.id})}>Repetir</button>}
 {onClear&&<button type="button" className="dx-hide" onClick={()=>onClear(c)}
   aria-label={s.master?'Remover rolagem':'Ocultar rolagem'}>{s.master?'Remover':'Ocultar'}</button>}</div>}
 {s.master&&c.amount!=null&&<Apply c={c} s={s} send={send}/>}</>}
 </article>)}</div>
}
export function History({campaign,s,send,revision}:{campaign:string;s:State;send:Send;revision:string}){
 const [filter,change]=useState({actor:'',session:'',category:'',search:''}),[data,set]=useState<Page>(),[error,fail]=useState(''),[cursor,move]=useState<string[]>([])
 const before=cursor.at(-1)
 useEffect(()=>{
   let active=true;fail('')
   const id=setTimeout(()=>{void rpc<Page>(campaign,'history',{...filter,before}).then(page=>{if(active)set(page)}).catch(e=>{if(active)fail(e.message)})},200)
   return ()=>{active=false;clearTimeout(id)}
 },[campaign,filter,before,revision])
 const patch=(p:Partial<typeof filter>)=>{change({...filter,...p});move([]);set(undefined)}
 const stats=data?.stats
 return <div className="dx-block">
 <div className="dx-grid">
 <label>Personagem<select value={filter.actor} onChange={e=>patch({actor:e.target.value})}><option value="">Todos</option>
 {Object.entries({...Object.fromEntries(s.agents.map(a=>[a.id,a.name])),...data?.actors}).map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
 <label>Tipo<select value={filter.category} onChange={e=>patch({category:e.target.value})}><option value="">Todos</option>
 {Object.entries(kinds).filter(([k])=>k!=='sanity').map(([k,v])=><option value={k} key={k}>{v}</option>)}{Object.entries(s.skills).map(([k,v])=><option value={k} key={k}>{v.name}</option>)}</select></label></div>
 <div className="dx-grid"><label>Sessão<input value={filter.session} placeholder={s.rules.session} onChange={e=>patch({session:e.target.value})}/></label>
 <label>Expressão<input value={filter.search} placeholder="d20" onChange={e=>patch({search:e.target.value})}/></label></div>
 {error?<p role="alert">{error}</p>:data?<>{stats&&<div className="dx-stats">
 {Object.entries({'Testes':stats.total,'Dados':stats.dice,'Críticos':stats.crit,'Falhas':stats.failed,'Média natural':stats.average,'Menor total':stats.min,'Maior dano':stats.maxDamage,'Sucesso':stats.success!=null?stats.success+'%':null})
 .map(([k,v])=><small key={k}>{k}<b>{v??'—'}</b></small>)}</div>}
 <div className="dx-line">{!!cursor.length&&<button onClick={()=>move(cursor.slice(0,-1))}>Mais recentes</button>}
 {data.cards.length===40&&<button onClick={()=>move([...cursor,data.cards.at(-1)!.id])}>Mais antigas</button>}</div>
 <Cards cards={data.cards} s={s} campaign={campaign} send={send}/></>:<small>Consultando histórico…</small>}</div>
}
