import {useEffect,useState} from 'react'
import {call,focusPhone,hm,type Model,type Personal,type Policy} from '../api'
import {Num,Options,toIso,Links} from '../os/Fields'
import {apps,toggle,when,type Desk} from '../os/model'
import {setPrefs} from './shared'
export const catalog:Record<string,string>={...apps,mail:'E-mail',clipboard:'Limiar Cloud',task:'Limiar Tasks',post:'Limiar Social',bank:'Limiar Bank',market:'Limiar Market',news:'Limiar News',wallet:'Limiar ID',record:'Arquivo Oculto',scan:'Scanner Paranormal',emf:'Detector EMF',puzzle:'Decodificador',terminal:'Terminal'}
type Line={id:string;policy:Policy;rev:number;restore:boolean;os:{blocked?:string[]}}
export function Manager({d,campaign}:{d:Desk;campaign:string}){
 const [rows,set]=useState<Line[]>([]),[selected,pick]=useState<string[]>([]),[id,choose]=useState('messages'),[cfg,edit]=useState<Policy>({})
 const [rev,reload]=useState(0),[title,name]=useState(''),[saved,templates]=useState<{id:string;title:string;data:{options:string}}[]>([])
 const npc=d.npcs[0]
 useEffect(()=>{
   let alive=true
   void d.run<{lines:Line[]}>('app_panel',{},true).then(r=>{if(alive&&r)set(r.lines)})
   if(npc&&campaign)void call<{items:typeof saved}>(campaign,npc.id,'app_list',{category:'template'}).then(r=>{if(alive)templates(r.items)}).catch(()=>d.tell('Confira a linha de NPC.'))
   return ()=>{alive=false}
 },[d.run,npc?.id,campaign,rev])
 const rule=cfg.apps?.[id]||{mode:'default'}
 function change(k:string,v:string){edit({...cfg,apps:{...cfg.apps,[id]:{...rule,[k]:v}}})}
 const base=rows.find(l=>l.id===selected[0])
 async function apply(op:string){
   if(selected.length>1&&!confirm('Aplicar a mesma configuração aos aparelhos selecionados?'))return
   const policy={...cfg,speed:cfg.speed??1,apps:cfg.apps||{}}
   if(await d.run(op,{targets:selected,policy,versions:Object.fromEntries(rows.map(l=>[l.id,l.rev]))}))reload(n=>n+1)
 }
 return <div className="os-split">
  <div className="os-card stack">
   <h3>Gerenciamento de aplicativos</h3>
   {d.agents.map(p=><label key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={()=>{
    const ids=toggle(selected,p.id);pick(ids);if(ids[0]!==selected[0])edit(rows.find(a=>a.id===ids[0])?.policy||{})
   }}/>{p.label}</label>)}
   <label>Aplicativo<select value={id} onChange={e=>choose(e.target.value)}><Options dict={catalog}/></select></label>
   <label>Acesso<select value={rule.mode} onChange={e=>change('mode',e.target.value)}><Options dict={{default:'Padrão',installed:'Instalar na tela inicial',blocked:'Bloquear',removed:'Desinstalar'}}/></select></label>
   <label>Nome personalizado<input maxLength={30} value={rule.name||''} onChange={e=>change('name',e.target.value)}/></label>
   <label>Ícone<input maxLength={5} placeholder="Símbolo ou emoji" value={rule.icon||''} onChange={e=>change('icon',e.target.value)}/></label>
   <label>Velocidade do relógio<select value={cfg.speed??1} onChange={e=>edit({...cfg,speed:Number(e.target.value)})}><Options dict={{'0':'Congelado','0.5':'0,5×','1':'Normal','2':'2×','5':'5×','10':'10×','60':'60×'}}/></select></label>
   <label>Início da campanha em UTC<input type="datetime-local" value={cfg.virtual?.slice(0,16)||''} onChange={e=>edit({...cfg,virtual:e.target.value?e.target.value+':00Z':undefined})}/></label>
   <button disabled={!selected.length} onClick={()=>void apply('app_policy')}>Salvar configuração</button>
   <button disabled={!selected.length||selected.some(p=>!rows.find(r=>r.id===p)?.restore)} onClick={()=>void apply('app_restore')}>Restaurar anterior</button>
  </div>
  <div className="stack">
   <section className="os-card"><small>PRÉVIA DE ACESSO · {d.agents.find(a=>a.id===selected[0])?.label}</small>
    <div className="os-grid">{Object.entries(catalog).map(([k,v])=>{
      const r=cfg.apps?.[k]
      if(r?.mode==='removed')return null
      return <span key={k}>{r?.icon} {r?.name||v} {r?.mode==='blocked'||base?.os?.blocked?.includes(k)?'· bloqueado':r?.mode==='installed'?'· instalado':''}</span>
    })}</div>
   </section>
   {npc&&<><label>Modelo da campanha<input maxLength={90} value={title} onChange={e=>name(e.target.value)}/></label>
   <button disabled={!title.trim()} onClick={async()=>{
    try{await call(campaign||'',npc.id,'app_save',{category:'template',title,data:{options:JSON.stringify(cfg)}});name('');reload(n=>n+1)}
    catch{d.tell('Não foi possível gravar o modelo.')}
   }}>Guardar modelo</button>
   {saved.map(a=><button key={a.id} onClick={()=>{try{edit(JSON.parse(a.data.options))}catch{d.tell('Modelo inválido.')}}}>{a.title}</button>)}</>}
   <small>Para criar sites, centrais de voz, zonas, cartas e tarefas, abra uma linha de NPC e escolha Serviços da campanha.</small>
   {d.npcs.map(n=><button key={n.id} onClick={()=>focusPhone(n.id)}>Usar linha · {n.label}</button>)}
  </div>
 </div>
}
export function Extras({m}:{m:Model}){
 const [p,set]=useState<Personal>(m.state.personal||{})
 const controls={font:'Fonte (%)',icons:'Ícones (%)',ring:'Chamadas (%)',alerts:'Mensagens (%)',music:'Manifestações (%)'}
 return <details className="ph-box"><summary>Aparência, armazenamento e sons</summary>
  <small>{m.state.files.filter(f=>f.own).length} arquivos acessíveis · {(m.state.files.filter(f=>f.own).reduce((n,f)=>n+(f.size||0),0)/1048576).toFixed(2)} MiB</small>
  <label>Cor de destaque<input type="color" value={p.accent||'#af86ff'} onChange={e=>set({...p,accent:e.target.value})}/></label>
  <label>Tela de bloqueio<input maxLength={65} value={p.lock||''} onChange={e=>set({...p,lock:e.target.value})}/></label>
  {Object.entries(controls).map(([k,v])=><Num key={k} name={v} value={Number(p[k as keyof Personal]??100)} min={['icons','font'].includes(k)?85:0} max={['icons','font'].includes(k)?135:100} change={n=>set({...p,[k]:n})}/>)}
  <label><input type="checkbox" checked={!!p.motion} onChange={e=>set({...p,motion:e.target.checked})}/> Reduzir flashes</label>
  <label><input type="checkbox" checked={!!p.quiet} onChange={e=>set({...p,quiet:e.target.checked})}/> Não perturbe</label>
  <details><summary>Volume por aplicativo</summary>
    {['messages','mail','task','clipboard','invoice','clock'].map(k=><Num key={k} name={k==='invoice'?'Cobranças':catalog[k]||k}
     min={0} max={100} value={p.levels?.[k]??100} change={v=>set({...p,levels:{...p.levels,[k]:v}})}/>)}
  </details>
  <button onClick={()=>void setPrefs(m,p)}>Salvar ajustes</button>
 </details>
}
export function Clocks({m}:{m:Model}){
 const [name,set]=useState(''),[time,when]=useState(''),[sound,tone]=useState('echo'),[days,repeat]=useState('0123456'),[offset,change]=useState(0)
 const alarms=m.state.personal?.alarms||[],zones=m.state.personal?.zones||[]
 return <section className="ph-box">
  <input placeholder="Nome do alarme ou fuso" maxLength={50} value={name} onChange={e=>set(e.target.value)}/>
  <label>Horário<input type="time" value={time} onChange={e=>when(e.target.value)}/></label>
  <div className="ph-row">{Array.from('DSTQQSS').map((v,i)=><button key={i} aria-pressed={days.includes(String(i))} onClick={()=>repeat(toggle(days.split(''),String(i)).join(''))}>{v}</button>)}</div>
  <select value={sound} onChange={e=>tone(e.target.value)}><Options dict={{echo:'Eco',pulse:'Pulso',off:'Silencioso'}}/></select>
  <button disabled={!name.trim()||!time||!days||alarms.length>=12} onClick={()=>void setPrefs(m,{alarms:[...alarms,{name,time,sound,days}]})}>Criar alarme recorrente</button>
  {alarms.map((a,i)=><button key={i} onClick={()=>void setPrefs(m,{alarms:alarms.filter(t=>t!==a)})}>{a.time} · {a.name} ×</button>)}
  <Num name="Fuso em minutos" value={offset} change={change} min={-1440} max={1440}/>
  <button disabled={!name.trim()||zones.length>=8} onClick={()=>void setPrefs(m,{zones:[...zones,{name,offset}]})}>Adicionar fuso</button>
  {zones.map((a,i)=><button key={i} onClick={()=>void setPrefs(m,{zones:zones.filter(t=>t!==a)})}>{a.name} · {hm(new Date(m.time.getTime()+a.offset*60000))} ×</button>)}
 </section>
}
