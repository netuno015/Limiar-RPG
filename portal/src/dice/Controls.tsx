import {useState} from 'react'
import {damageTypes,kinds,signed,type Agent,type Preset,type Send,type State} from './api'

const options=(items:Record<string,string>)=>Object.entries(items).map(([key,value])=><option value={key} key={key}>{value}</option>)
const skills=(s:State)=>options(Object.fromEntries(Object.entries(s.skills).map(([k,v])=>[k,v.name+' · '+v.attr])))
function number(value:string){return value===''?null:Number(value)}
export function Targets({agents,targets,set,edit=false}:{agents:Agent[];targets:string[];set:(v:string[])=>void;edit?:boolean}){
 const available=agents.filter(a=>!edit||a.editable)
 return <fieldset className="dx-targets"><legend>Destinatários</legend>
 <button type="button" onClick={()=>set(targets.length===available.length?[]:available.map(a=>a.id))}>{targets.length&&targets.length===available.length?'Limpar seleção':'Selecionar todos'}</button>
 {agents.map(a=><label key={a.id}><input type="checkbox" disabled={edit&&!a.editable} checked={targets.includes(a.id)}
 onChange={e=>set(e.target.checked?[...targets,a.id]:targets.filter(t=>t!==a.id))}/>{a.name}{edit&&!a.editable?' · sem autorização de edição':''}</label>)}
 {!agents.length&&<small>Vincule um agente à campanha para começar.</small>}</fieldset>
}
type Props={s:State;send:Send}
export function RollForm({s,send,preset:p,agent,scope,npc}:{preset:Preset;agent?:Agent;scope:string;npc:string}&Props){
 const [kind,change]=useState(p.kind||'free'),[formula,write]=useState(p.formula??'1d20'),[skill,pick]=useState(p.skill||'investigacao')
 const [name,rename]=useState(p.title||''),[attr,attribute]=useState(p.attr||'INT'),[type,damage]=useState(p.type||'generic'),[custom,specify]=useState('')
 const [faces,die]=useState(20),[count,times]=useState(1),[repeat,groups]=useState(1),[keep,choose]=useState(''),[amount,take]=useState(1)
 const [bonus,add]=useState(p.bonus||0),[penalty,subtract]=useState(0),[dt,dc]=useState(String(p.dt??'')),[hidden,hide]=useState(!!p.hidden)
 const [weapon,arm]=useState(p.weapon||''),[mode,attack]=useState(p.mode||'test'),[include,conditional]=useState(!!p.include)
 const [story,narrate]=useState(p.story||''),[low,lowest]=useState(false)
 const manual=['free','damage','heal'].includes(kind)
 function compose(n=count,d=faces,r=repeat,k=keep,a=amount){
   times(n);die(d);groups(r);choose(k);take(a)
   write((r>1?r+'#':'')+n+'d'+d+(k?k+Math.min(n,a):''))
 }
 const selected=agent?.weapons.some(w=>w.id===weapon)||p.weapon===weapon&&!!weapon?weapon:''
 return <form className="dx-block" onSubmit={e=>{e.preventDefault();void send('roll',{
   kind,agent:agent?.id,npc,scope,request:p.request,title:p.title,story,dt:number(dt),hidden,bonus:bonus-penalty,
   ...(manual?{formula,low,type:type==='custom'?custom:type}:kind==='skill'?{skill}:kind==='attribute'?{attr}:kind==='attack'?{weapon:selected||undefined,mode,include,skill:selected?undefined:skill}:{})
 })}}>
 {p.title&&<h3>{p.title}</h3>}{!!p.cost&&<small>Custo na ficha após rolar · {p.cost} pontos</small>}
 <label>Rolagem<select value={kind} disabled={!!p.request||!!p.cost||p.locked} onChange={e=>{change(e.target.value);if(e.target.value==='attack')pick('luta')}}>{options(kinds)}</select></label>
 <fieldset className="dx-block dx-inputs" disabled={p.locked}>
 {manual?<><div className="dx-faces">{[2,3,4,6,8,10,12,20,100].map(n=><button type="button" key={n} aria-pressed={faces===n} onClick={()=>compose(count,n)}>D{n}</button>)}</div>
 <div className="dx-grid">
 <label>Quantidade<input type="number" min="1" max="100" required value={count||''} onChange={e=>compose(+e.target.value)}/></label>
 <label>Faces<input type="number" min="2" max="1000" required value={faces||''} onChange={e=>compose(count,+e.target.value)}/></label>
 <label>Repetições<input type="number" min="1" max="100" required value={repeat||''} onChange={e=>compose(count,faces,+e.target.value)}/></label>
 <label>Combinar<select value={keep} onChange={e=>compose(count,faces,repeat,e.target.value)}>{options({'':'Somar',kh:'Maiores',kl:'Menores'})}</select></label>
 {keep&&<label>Manter<input type="number" min="1" max={count} required value={Math.min(count,amount)||''} onChange={e=>compose(count,faces,repeat,keep,+e.target.value)}/></label>}
 <label>Resultado<select value={low?'low':'high'} onChange={e=>lowest(e.target.value==='low')}>{options({high:'Maior',low:'Menor'})}</select></label></div>
 <label>Expressão<input value={formula} maxLength={180} required onChange={e=>write(e.target.value)} placeholder="2d6+1d8+5"/></label>
 {kind==='damage'&&<><label>Tipo de dano<select value={type} onChange={e=>damage(e.target.value)}>{options(damageTypes)}</select></label>
 {type==='custom'&&<input placeholder="Nome do tipo" maxLength={40} required value={custom} onChange={e=>specify(e.target.value)}/>}</>}</>:<>
 {kind==='attack'&&<><label>Arma<select value={selected} disabled={!!p.committed} onChange={e=>arm(e.target.value)}><option value="">Teste sem arma</option>{agent?.weapons.map(w=><option value={w.id} key={w.id}>{w.name}</option>)}
 {selected&&!agent?.weapons.some(w=>w.id===selected)&&<option value={selected}>{p.title}</option>}</select></label>
 {selected&&<><label>Ação<select value={mode} disabled={!!p.committed} onChange={e=>attack(e.target.value)}>{options({test:'Teste de ataque',full:'Teste e dano',damage:'Dano normal',critical:'Dano crítico'})}</select></label>
 <label><input type="checkbox" checked={include} onChange={e=>conditional(e.target.checked)}/> Incluir dano condicional</label></>}</>}
 {(kind==='skill'||kind==='attack'&&!selected)&&<label>Perícia<select value={skill} disabled={!!p.request} onChange={e=>pick(e.target.value)}>{skills(s)}</select></label>}
 {kind==='attribute'&&<label>Atributo<select value={attr} onChange={e=>attribute(e.target.value)}>{options({INT:'Intelecto',FOR:'Força',AGI:'Agilidade',PRE:'Presença',VIG:'Vigor'})}</select></label>}
 {kind==='sanity'&&<small>Teste de {s.skills[s.rules.sanity]?.name}</small>}</>}
 <div className="dx-grid">
 <label>Bônus<input type="number" min="-10000" max="10000" value={bonus||''} placeholder="0" onChange={e=>add(+e.target.value)}/></label>
 <label>Penalidade<input type="number" min="0" max="10000" value={penalty||''} placeholder="0" onChange={e=>subtract(+e.target.value)}/></label>
 <label>DT<input type="number" min="0" max="999" placeholder={p.hidden?'Secreta':'Opcional'} disabled={!!p.request} value={dt} onChange={e=>dc(e.target.value)}/></label></div>
 </fieldset>
 {s.master&&!p.request&&<><label><input type="checkbox" checked={hidden} onChange={e=>hide(e.target.checked)}/> Ocultar DT dos jogadores</label>
 <label>Evento narrativo<input maxLength={160} value={story} onChange={e=>narrate(e.target.value)}/></label></>}
 <button className="dx-main" disabled={!manual&&!agent}>Rolar {kind==='skill'?s.skills[skill]?.name:manual?formula:kinds[kind]}{bonus!==penalty?' '+signed(bonus-penalty):''}</button>
 {!manual&&!agent&&<small>Selecione o agente cuja ficha será usada no teste.</small>}
 {manual&&<div className="dx-line"><input aria-label="Nome da macro" value={name} onChange={e=>rename(e.target.value)} maxLength={50} placeholder="Nome do favorito"/>
 <button type="button" disabled={!name.trim()||!formula.trim()} onClick={()=>void send('save',{name,formula:formula+(bonus!==penalty?(bonus>penalty?'+':'')+(bonus-penalty):'')})}>☆ Salvar macro</button></div>}
 </form>
}
export function Master({s,send,scope}:Props&{scope:string}){
 const [targets,set]=useState<string[]>([]),[skill,pick]=useState('percepcao'),[dt,dc]=useState('20'),[hidden,hide]=useState(false)
 const [bonus,add]=useState(5),[minutes,expire]=useState(30),[rules,configure]=useState(s.rules)
 return <div className="dx-block">
 <h3>Testes da equipe</h3><Targets agents={s.agents} targets={targets} set={set}/>
 <div className="dx-grid"><label>Perícia<select value={skill} onChange={e=>pick(e.target.value)}><option value="*">Todas</option>{skills(s)}</select></label>
 <label>DT<input type="number" value={dt} min={0} max={999} onChange={e=>dc(e.target.value)}/></label>
 <label><input type="checkbox" checked={hidden} onChange={e=>hide(e.target.checked)}/> Secreta</label></div>
 <button className="dx-main" disabled={!targets.length||skill==='*'} onClick={()=>void send('request',{targets,skill,dt:number(dt),hidden})}>Solicitar teste</button>
 <button disabled={!targets.length||skill==='*'} onClick={()=>void send('batch',{targets,skill,dt:number(dt),hidden,scope})}>Rolar pelos selecionados</button>
 <h3>Modificador temporário</h3><small>Usa a seleção acima. Envie zero para remover o ajuste da perícia.</small>
 <div className="dx-grid"><label>Valor<input type="number" min={-999} max={999} value={bonus||''} placeholder="0" onChange={e=>add(+e.target.value)}/></label>
 <label>Minutos<input type="number" min={1} max={1440} value={minutes} onChange={e=>expire(+e.target.value)}/></label>
 <button disabled={!targets.length} onClick={()=>void send('effect',{targets,skill,minutes,bonus})}>Aplicar</button></div>
 {s.effects.filter(e=>e.bonus).map(e=><small key={e.agent+e.skill}>{s.agents.find(a=>a.id===e.agent)?.name} · {s.skills[e.skill]?.name||'Todos'} {signed(e.bonus)} até {new Date(e.expires).toLocaleTimeString('pt-BR')}</small>)}
 <h3>Regras da campanha</h3><label>Nome da sessão<input value={rules.session} maxLength={60} onChange={e=>configure({...rules,session:e.target.value})}/></label>
 <div className="dx-grid"><label>Crítico no D20<input type="number" min="2" max="20" value={rules.critical} onChange={e=>configure({...rules,critical:+e.target.value})}/></label>
 <label>Sanidade<select value={rules.sanity} onChange={e=>configure({...rules,sanity:e.target.value})}>{skills(s)}</select></label></div>
 {(['zeroLow','auto20','auto1'] as const).map((key,i)=><label key={key}><input type="checkbox" checked={rules[key]} onChange={e=>configure({...rules,[key]:e.target.checked})}/> {['Atributo zero usa o menor de dois dados','20 natural sempre passa','1 natural sempre falha'][i]}</label>)}
 <label>Ordem do dano<select value={rules.order} onChange={e=>configure({...rules,order:e.target.value})}>{options({'resist-first':'Resistência antes da vulnerabilidade','vulnerability-first':'Vulnerabilidade antes da resistência'})}</select></label>
 <div className="dx-grid"><label>Vulnerabilidade ×<input type="number" min="1" max="5" step=".1" value={rules.multiplier} onChange={e=>configure({...rules,multiplier:+e.target.value})}/></label>
 <label>Arredondar<select value={rules.rounding} onChange={e=>configure({...rules,rounding:e.target.value})}>{options({floor:'Para baixo',round:'Mais próximo',ceil:'Para cima'})}</select></label></div>
 <button onClick={()=>void send('rules',rules)}>Salvar regras</button>
 </div>
}
