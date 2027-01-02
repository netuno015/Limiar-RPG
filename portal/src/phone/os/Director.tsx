import {useEffect,useState} from 'react'
import {readGlyphs} from '../../muralApi'
import {apps,elements,colors,fx,preset,triggers,mmss,toggle,type Desk,type Effect,type Element,type Item,type Step,type Layer,type Show} from './model'
import {FileSelect,Options,Links,Num} from './Fields'
import {Scene} from './Scene'

export function Director({desk:d,item:n,change,tab,campaign}:{desk:Desk;item:Item;change:(n:Item)=>void;tab:string;campaign:string}){
 const [index,pick]=useState(0),[time,tick]=useState(0),[playing,play]=useState(false),[skip,hide]=useState<number[]>([])
 const [art,lines]=useState<Record<string,string[]>>({}),[app,go]=useState(''),[quiet,mute]=useState(true),[filter,group]=useState('')
 const x=n.data,steps=x.steps||[],i=Math.max(0,Math.min(index,steps.length-1)),s=steps[i]
 const update=(v:Partial<Item['data']>)=>change({...n,data:{...x,...v}})
 const rule=n.kind==='rule',sim=tab==='Simulador',span=Math.max(1,...steps.map(t=>t.at+t.duration))
 const sorted=[...steps].sort((a,b)=>a.at-b.at)
 useEffect(()=>{
   if(!sim||!steps.some(t=>t.kind==='glyph'))return
   const ac=new AbortController()
   void readGlyphs(campaign,ac.signal).then(lines).catch(()=>{if(!ac.signal.aborted)d.tell('Não foi possível abrir os símbolos.')})
   return ()=>ac.abort()
 },[campaign,sim,steps])
 useEffect(()=>{
   if(!sim||!playing)return
   let last=performance.now()
   const timer=setInterval(()=>{const now=performance.now();tick(t=>Math.min(span,t+(now-last)/1000));last=now},100)
   return ()=>clearInterval(timer)
 },[sim,playing,span])
 useEffect(()=>{if(time>=span)play(false)},[time,span])
 function add(t:Step){
   if(steps.length>=24)return
   pick(steps.length)
   change({...n,title:n.title||fx[t.kind],data:{...x,steps:[...steps,t]}})
 }
 function patch(v:Partial<Step>){update({steps:steps.map((t,j)=>i===j?{...t,...v}:t)})}
 function move(j:number){
   if(j<0||j>=steps.length||!s)return
   const list=[...steps],other=steps[j]!
   list[i]={...other,at:s.at};list[j]={...s,at:other.at};update({steps:list});pick(j)
 }
 const board=d.panel.boards.find(b=>b.id===x.board)
 const trigger=x.trigger||'open'
 const nextAt=Math.min(86400,steps.length?span:0)
 const valid=n.title.trim()&&steps.length>0
 const lastRestore=sorted.filter(t=>t.kind==='restore'&&t.at<=time).at(-1)?.at??-1
 const preview:Layer[]=sorted.flatMap((t,j)=>t.at<=time&&time<t.at+t.duration&&t.at>=lastRestore&&t.kind!=='restore'&&!skip.includes(j)?[{
    ...t,stage:j,rev:1,run:'sim',elapsed:(time-t.at)*1000,paused:!playing,mime:d.panel.media.find(m=>m.id===t.file)?.mime,art:art[t.element]?.slice(0,Math.ceil((time-t.at)*100/t.duration))
 }]:[])
 const openApp=preview.filter(t=>t.kind==='invade').at(-1)?.app||app
 if(sim)return <div className="os-split">
   <div className="os-preview"><small>PRÉVIA LOCAL · {mmss(time)}</small>
    <h2>{apps[openApp as keyof typeof apps]||'Limiar OS'}</h2>
    <Scene preview layers={preview} number="Minha linha" run={d.run} quiet={quiet} open={go} dismiss={s=>hide([...skip,s.stage])}/>
   </div>
   <div className="stack"><h3>{n.title||'Sequência em preparação'}</h3>
    <small>Prévia isolada. Exibe todas as etapas, inclusive as probabilísticas. Nenhuma ação é enviada aos aparelhos.</small>
    <input aria-label="Posição da prévia" type="range" value={time} min={0} max={span} step=".1" onChange={e=>tick(Number(e.target.value))}/>
    <div className="actions"><button disabled={!steps.length} onClick={()=>{if(time>=span){tick(0);hide([])}play(!playing)}}>{playing?'Pausar prévia':'Reproduzir prévia'}</button>
    <button onClick={()=>{tick(0);hide([]);go('');play(false)}}>Voltar ao início</button>
    <button onClick={()=>mute(!quiet)}>{quiet?'Ativar som':'Silenciar'}</button></div>
    {sorted.map((t,j)=><button key={j} onClick={()=>tick(t.at)}>{mmss(t.at)} · {fx[t.kind]}</button>)}
   </div></div>
 return <>
  <div className="row"><h3>{rule?'Regra narrativa':'Sequência paranormal'}</h3>
   <button onClick={()=>change({...n,id:'',rev:0,title:'',data:{steps:[],trigger:'open'},published:false})}>Nova sequência</button></div>
  <div className="os-fields">
   <label>Nome da sequência<input value={n.title} maxLength={100} onChange={e=>change({...n,title:e.target.value})}/></label>
   <label>Descrição interna<input value={String(x.private||'')} onChange={e=>update({private:e.target.value})}/></label>
  </div>
  {rule&&<div className="os-fields">
    <label>Gatilho<select value={trigger} onChange={e=>update({trigger:e.target.value,source:'',match:'',complete:'',board:''})}><Options dict={triggers}/></select></label>
    {['clues','sigil'].includes(trigger)&&<label>Mural publicado<select value={x.board||''} onChange={e=>update({board:e.target.value,source:'',complete:''})}><option value="">Escolher mural</option><Links items={d.panel.boards}/></select></label>}
    {['clues','sigil','san','nex'].includes(trigger)?<Num name="Limite" value={Number(x.threshold??1)} min={1} max={trigger==='clues'?500:100} change={threshold=>update({threshold})}/>:
     ['clock','place'].includes(trigger)?<label>{trigger==='clock'?'Hora da campanha ou do aparelho individual':'Nome do local'}<input type={trigger==='clock'?'time':'text'} value={String(x.match||'')} onChange={e=>update({match:e.target.value})}/></label>:
     !['ritual','death','delete'].includes(trigger)&&<label>Origem<select value={x.source||''} onChange={e=>update({source:e.target.value})}>
       <option value="">Qualquer</option><Links items={trigger==='npc'?d.npcs.map(p=>({id:p.id,title:p.label})):d.panel.items.filter(t=>!t.removed&&!['template','rule'].includes(t.kind))}/></select></label>}
    {board&&<label>{trigger==='sigil'?'Símbolo observado':'Completar símbolo manual'}<select value={String((trigger==='sigil'?x.source:x.complete)||'')} onChange={e=>update({[trigger==='sigil'?'source':'complete']:e.target.value})}>
     <option value="">{trigger==='sigil'?'Qualquer':'Nenhum'}</option><Links items={board.symbols}/></select></label>}
    <label>Liberar item publicado<select value={String(x.grant||'')} onChange={e=>update({grant:e.target.value||null})}><option value="">Nenhum</option>
      <Links items={d.panel.items.filter(t=>!t.removed&&!['template','rule'].includes(t.kind))}/></select></label>
    <label><input type="checkbox" checked={!!x.install} onChange={e=>update({install:e.target.checked})}/> Instalar LIMIAR</label>
    {trigger==='ritual'&&<label><input type="checkbox" checked={!!x.broadcast} onChange={e=>update({broadcast:e.target.checked})}/> Transmitir o efeito a todos após o ritual</label>}
    <label><input type="checkbox" checked={!!x.repeat} onChange={e=>update({repeat:e.target.checked})}/> Repetir em nova ocorrência</label>
    <label><input type="checkbox" checked={n.published} onChange={e=>change({...n,published:e.target.checked})}/> Automação ativa</label>
  </div>}
  <details open={tab==='Manifestações'||!s}><summary>Biblioteca de manifestações · adicionar etapa</summary>
   <select aria-label="Elemento na biblioteca" value={filter} onChange={e=>group(e.target.value)}><option value="">Todos os elementos</option><Options dict={elements}/></select>
   <div className="os-grid">{(Object.keys(fx) as Effect[]).filter(k=>!filter||preset(k).element===filter).map(k=>
    <button key={k} disabled={steps.length>=24} style={{borderLeft:'3px solid '+preset(k).color}} onClick={()=>add(preset(k,nextAt))}>{fx[k]}</button>)}</div>
  </details>
  <div className="os-timeline">{steps.map((t,j)=><button key={j} aria-pressed={i===j} onClick={()=>pick(j)}>
    <small>{mmss(t.at)} — {mmss(t.at+t.duration)}</small>{fx[t.kind]}</button>)}</div>
  {s&&<>
   <div className="actions"><button disabled={i===0} onClick={()=>move(i-1)}>← Mover</button><button disabled={i===steps.length-1} onClick={()=>move(i+1)}>Mover →</button>
    <button disabled={steps.length>=24} onClick={()=>add({...s,at:nextAt})}>Duplicar etapa</button>
    <button onClick={()=>{if(confirm('Remover esta etapa?'))update({steps:steps.filter((_,j)=>j!==i)})}}>Remover etapa</button></div>
   <div className="os-fields">
    <label>Manifestação<select value={s.kind} onChange={e=>patch({kind:e.target.value as Effect})}><Options dict={fx}/></select></label>
    <label>Elemento<select value={s.element} onChange={e=>{const element=e.target.value as Element;patch({element,color:colors[element]})}}><Options dict={elements}/></select></label>
    <label>Cor<input type="color" value={s.color} onChange={e=>patch({color:e.target.value})}/></label>
    {([['at','Início (s)',0,86400],['duration','Duração (s)',1,86400],['intensity','Intensidade (%)',0,100],['frequency','Repetição (s)',1,120],['chance','Probabilidade (%)',0,100],['speed','Velocidade (%)',25,300],['volume','Volume (%)',0,100]] as const).map(([key,label,min,max])=>
       <Num key={key} name={label} value={s[key]} min={min} max={max} change={v=>patch({[key]:v})}/>)}
    <label>Remetente / número<input maxLength={75} value={s.sender} onChange={e=>patch({sender:e.target.value})}/></label>
    <FileSelect value={s.file} files={d.panel.media} onChange={file=>patch({file})}/>
    <label>Interação até o fim<select value={s.end} onChange={e=>patch({end:e.target.value as Step['end']})}><Options dict={{timer:'Apenas tempo',dismiss:'Pode dispensar',answer:'Pode atender ou recusar'}}/></select></label>
    {['app','invade'].includes(s.kind)&&<label>Aplicativo<select value={s.app} onChange={e=>patch({app:e.target.value as Step['app']})}><Options dict={apps}/></select></label>}
   </div>
   <label>Texto da manifestação<textarea maxLength={1200} value={s.text} onChange={e=>patch({text:e.target.value})}/></label>
   <small>Para encadear ações, inicie a próxima etapa no fim desta, em {mmss(s.at+s.duration)}. Os anexos vêm de Arquivos.</small>
  </>}
  <div className="actions">
   <button disabled={!valid} onClick={async()=>{const v=await d.save({...n,data:{...x,steps:sorted,trigger}});if(v)change(v)}}>{rule?'Salvar automação':'Salvar modelo'}</button>
   {!rule&&<button className="primary" disabled={!valid||!n.audience.length} onClick={()=>void d.run('os_start',{title:n.title,targets:n.audience,steps:sorted})}>Executar agora</button>}
   {!n.audience.length&&<small>{rule?'Sem filtro, a regra vale para todos.':'Selecione destinatários para executar.'}</small>}
  </div>
 </>
}

export function Live({r,desk:d}:{r:Show;desk:Desk}){
 const [ids,target]=useState(r.targets),[strength,set]=useState(r.intensity??r.steps[0]?.intensity??50)
 const cmd=(action:string)=>d.run('os_control',{id:r.id,rev:r.rev,action,intensity:strength,targets:ids})
 const active=!r.ended&&r.pos<r.span_ms
 return <article className="os-card">
  <div className="row"><b>{r.title}</b><small>{!active?'Encerrada':r.started?'Em curso':'Pausada'} · {mmss(r.pos/1000)} / {mmss(r.span_ms/1000)}</small></div>
  <div className="actions">{active&&<>
    <button onClick={()=>void cmd('prev')}>Anterior</button>
    <button onClick={()=>void cmd(r.started?'pause':'resume')}>{r.started?'Pausar':'Retomar'}</button>
    <button onClick={()=>void cmd('next')}>Avançar</button>
    <button className="os-danger" onClick={()=>void cmd('stop')}>Encerrar e restaurar</button></>}
    <button onClick={()=>void cmd('restart')}>Reiniciar</button>
  </div>
  {active&&<><div className="os-grid">{d.agents.map(a=>{
    const t=r.delivery.find(row=>row.device===a.id)
    return <label key={a.id}><input type="checkbox" checked={ids.includes(a.id)} onChange={()=>target(toggle(ids,a.id))}/> {a.label}
      <small>{!t?'Fora da sessão':t.stage==null?'Aguardando aparelho':t.stage<0?'Em espera':t.dismissed.includes(t.stage)?'Dispensada':'Etapa '+(t.stage+1)}</small></label>
  })}</div><div className="row"><Num name="Intensidade ao vivo" value={strength} change={set}/><button disabled={!ids.length} onClick={()=>void cmd('update')}>Atualizar execução</button></div></>}
 </article>
}
