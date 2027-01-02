import {Economy} from '../v2/Economy'
import {CampaignClockPanel} from '../CampaignClockPanel'
import {Manager} from '../apps/Control'
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react'
import {call,reason,stamp,type Fields,type Management,type Run} from '../api'
import {draft,toggle,defaults,apps,kinds,type Config,type Desk,type Item,type Panel} from './model'
import {Num,Options} from './Fields'
import {Director,Live} from './Director'
import {Explorer,Inspector} from './Explorer'
import './os.css'

const tabs=['Visão geral','Economia','Aplicativos','Manifestações','Editor de sequências','NPCs','Arquivos','Dispositivos','Automações','Biblioteca','Histórico','Simulador']
function Control({desk:d,targets}:{desk:Desk;targets:string[]}){
 const line=d.panel.lines.find(l=>l.id===targets[0])
 const [cfg,set]=useState<Config>({...defaults,...line?.os}),[amount,value]=useState(10)
 const keys={strength:'Sinal (%)',integrity:'Integridade (%)',activity:'Atividade paranormal (%)',x:'Mapa X (%)',y:'Mapa Y (%)'} as const
 return <details className="os-card"><summary>Rede, localização, integridade e créditos · {targets.length} linha(s)</summary>
   <div className="os-fields">
    {Object.entries(keys).map(([k,name])=><Num key={k} name={name} value={cfg[k as keyof typeof keys]} change={v=>set({...cfg,[k]:v})}/>)}
    <label>Local narrativo<input value={cfg.where} maxLength={100} onChange={e=>set({...cfg,where:e.target.value})}/></label>
    <label>Internet<select value={cfg.internet} onChange={e=>set({...cfg,internet:e.target.value})}><Options dict={{full:'Normal',limited:'Limitada · sem rede social',off:'Desligada'}}/></select></label>
    <label><input type="checkbox" checked={cfg.limiar} onChange={e=>set({...cfg,limiar:e.target.checked})}/> Liberar LIMIAR</label>
   </div>
   <details><summary>Aplicativos bloqueados</summary><div className="os-grid">
    {Object.entries({...apps,...kinds,bank:'Banco',market:'Marketplace'}).filter(([id])=>!['rule','template','limiar'].includes(id)).map(([id,name])=><label key={id}>
      <input type="checkbox" checked={cfg.blocked.includes(id)} onChange={()=>set({...cfg,blocked:toggle(cfg.blocked,id)})}/> {name}</label>)}
   </div></details>
   <button disabled={!targets.length} onClick={()=>void d.run('os_config',{targets,settings:cfg})}>Aplicar configuração à seleção</button>
   <div className="row"><Num name="Créditos fictícios" value={amount} change={value} max={1000000} min={1}/>
    <button disabled={!targets.length} onClick={()=>{if(confirm('Conceder '+amount+' créditos a cada agente selecionado?'))void d.run('os_credit',{targets,amount,nonce:crypto.randomUUID()})}}>Conceder créditos</button></div>
   {d.agents.filter(p=>targets.includes(p.id)).map(p=>{const l=d.panel.lines.find(v=>v.id===p.id);return <small key={p.id}>{p.label} · {l?.balance} créditos · {l?.os.where||'Sem local definido'}</small>})}
 </details>
}

export function Console({campaign,base,children,targets}:{campaign:string;base:Management;children:ReactNode;targets:string[]}){
 const [tab,show]=useState(tabs[0]!),[panel,set]=useState<Panel>(),[q,search]=useState(''),[notice,tell]=useState('')
 const [file,select]=useState<Item>(draft('file')),[seq,compose]=useState<Item>(draft('template')),[rule,automate]=useState<Item>(draft('rule'))
 const [busy,wait]=useState(false),serial=useRef(0),saving=useRef(false),input=useRef<HTMLInputElement>(null)
 const agents=base.phones.filter(p=>!p.npc),npcs=base.phones.filter(p=>p.npc)
 const refresh=useCallback(async()=>{
   const id=++serial.current
   try{const r=await call<Panel>(campaign,null,'os_admin');if(id===serial.current&&r.items)set(r)}
   catch(e){if(id===serial.current)tell(reason(e))}
 },[campaign])
 useEffect(()=>{void refresh();return ()=>{serial.current++}},[base,refresh])
 const run:Run=useCallback(async<T,>(op:string,data:Fields={},quiet=false)=>{
   if(!quiet&&saving.current)return
   if(!quiet){wait(true);saving.current=true;tell('')}
   try{
    const r=await call<T>(campaign,null,op,data)
    if(!quiet){await refresh();tell('Alteração salva.');window.dispatchEvent(new Event('limiar-phone-refresh'))}
    return r
   }catch(e){tell(reason(e))}finally{if(!quiet){saving.current=false;wait(false)}}
 },[campaign,refresh])
 const live=panel?.runs.some(r=>!r.ended&&r.started&&r.pos<r.span_ms)
 useEffect(()=>{
    if(!live)return
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},5000)
    return ()=>clearInterval(timer)
 },[live,refresh])
 async function save(n:Item){
   if(n.kind==='found'&&n.published&&!n.audience.length&&!confirm('Entregar o aparelho a todos os agentes da campanha?'))return
   const r=await run<{id:string;rev:number}>('os_save',{id:n.id||null,rev:n.rev,kind:n.kind,title:n.title,parent:n.parent||null,
      npc:n.npc||null,data:n.data,targets:n.audience,media:n.media||null,published:n.published,password:n.password})
   if(r)return {...n,...r,protected:n.password===undefined?n.protected:!!n.password,password:undefined}
 }
 const sim=tab==='Simulador',auto=tab==='Automações',overview=tab==='Visão geral'
 const [simRule,mode]=useState(false)
 function navigate(next:string){
   if(next==='Simulador')mode(auto)
   show(next);tell('')
   const kind=next==='NPCs'?'profile':next==='Dispositivos'?'found':null
   if(kind&&kind!==file.kind)select(draft(kind,npcs[0]?.id))
 }
 function edit(n:Item){
  if(n.kind==='template'){compose(n);show('Editor de sequências')}
  else if(n.kind==='rule'){automate(n);show('Automações')}
  else {select(n);show(n.kind==='profile'?'NPCs':n.kind==='found'?'Dispositivos':'Arquivos')}
 }
 const director=auto||sim||tab==='Manifestações'||tab==='Editor de sequências'
 const current=director?auto||sim&&simRule?rule:seq:file
 const change=director?auto||sim&&simRule?automate:compose:select
 const d=panel&&{panel,run,edit,agents,npcs,save,tell}
 const filtered=panel?.items.filter(n=>[n.title,n.data.tags,n.data.category,n.data.description].join(' ').toLocaleLowerCase().includes(q.toLocaleLowerCase()))||[]
 const list=filtered.filter(n=>tab==='NPCs'?n.kind==='profile':tab==='Dispositivos'?n.kind==='found':auto?n.kind==='rule':tab==='Biblioteca'?['template','rule'].includes(n.kind):!['template','rule'].includes(n.kind))
 const editor=tab!=='Economia'&&tab!=='Aplicativos'&&!overview&&!sim&&!['Biblioteca','Histórico'].includes(tab)
 return <div className="os-console stack" onKeyDown={e=>{
   if(e.altKey&&e.key.toLowerCase()==='f'){e.preventDefault();input.current?.focus()}
   if(e.altKey&&e.key.toLowerCase()==='p'){e.preventDefault();navigate('Simulador')}
 }}>
  <div className="os-head"><small>LIMIAR OS / MESTRE</small>
   <nav aria-label="Central Limiar OS">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>navigate(t)}>{t}</button>)}</nav>
   <input ref={input} type="search" aria-label="Busca global" placeholder="Pesquisar arquivos e modelos · Alt + F" value={q} onChange={e=>search(e.target.value)}/>
   {q&&<div className="os-list">{filtered.map(n=><button key={n.id} disabled={n.removed} onClick={()=>{edit(n);search('')}}>{n.title} · {kinds[n.kind]}</button>)}</div>}
   {notice&&<p role="status">{notice}</p>}
  </div>
  {overview&&base.campaignClock&&<CampaignClockPanel key={campaign} campaign={campaign} sample={base.campaignClock}/>}
  {tab==='Aplicativos'&&base.campaignClock?.enabled&&<small>O relógio da campanha está ativo. A velocidade e o início de cada linha voltam a valer ao usar horários individuais.</small>}
  {!panel&&!overview&&<button onClick={()=>void refresh()}>Recarregar painel</button>}
  {d&&panel&&<>
    {tab==='Economia'&&<Economy d={d}/>}
    {tab==='Aplicativos'&&<Manager d={d} campaign={campaign}/>}
    {overview&&<Control key={targets.join()} desk={d} targets={targets}/>}
    {(overview||director&&!sim||tab==='Histórico')&&panel.runs.filter(r=>tab==='Histórico'||!r.ended&&r.pos<r.span_ms).map(r=><Live r={r} desk={d} key={r.id+':'+r.rev}/>)}
    {editor&&<details open className="os-card"><summary>Destinatários · {current.audience.length||'sem filtro'}</summary>
      <div className="actions"><button onClick={()=>change({...current,audience:agents.map(a=>a.id)})}>Todos os agentes atuais</button>
       <button onClick={()=>change({...current,audience:[]})}>Sem filtro</button></div>
      <div className="os-grid">{agents.map(p=><label key={p.id}><input type="checkbox" checked={current.audience.includes(p.id)} onChange={()=>change({...current,audience:toggle(current.audience,p.id)})}/> {p.label} · {p.number}</label>)}</div>
    </details>}
    {busy&&<small role="status">Salvando…</small>}
    {director&&<Director desk={d} tab={tab} item={current} change={change} campaign={campaign}/>}
    {['Arquivos','NPCs','Dispositivos','Biblioteca','Automações'].includes(tab)&&<div className="os-split">
      <Explorer key={tab} desk={d} items={list} tab={tab} current={current}/>
      {!auto&&tab!=='Biblioteca'&&<Inspector desk={d} item={file}/>}
      {tab==='Biblioteca'&&<div><h3>Outras campanhas suas</h3><small>Revise os vínculos e escolha as mídias desta campanha antes de salvar.</small>
       {panel.templates.map((v,i)=><button key={i} onClick={()=>edit({...draft(v.kind),title:v.title,data:{...v.data,steps:v.data.steps?.map(s=>({...s,file:null})),board:'',source:'',complete:'',grant:null}})}>{v.title}</button>)}</div>}
    </div>}
    {tab==='Histórico'&&panel.history.map(v=><div className="row" key={v.id}>{v.label}<small>{stamp(v.at)}</small></div>)}
  </>}
  {overview&&children}
 </div>
}
