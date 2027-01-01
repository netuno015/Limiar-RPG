import {useRef,useState,type KeyboardEvent} from 'react'
import type {Model} from '../api'
import type {Entry} from '../os/model'
import {dataOf,style} from './common'
import {openDice} from '../../dice/api'

type Shell={cwd:string;history:string[];log:string[]}
const fresh=():Shell=>({cwd:'/',history:[],log:[]})
const commands={help:'listar comandos',clear:'limpar tela',ls:'listar pasta',cd:'entrar numa pasta ou ..',pwd:'caminho',cat:'abrir arquivo',mkdir:'criar pasta',history:'histórico',whoami:'seu agente',status:'dispositivo',analyze:'examinar pista',recover:'recuperar arquivo',decode:'resolver enigma',connect:'sistema da campanha',ritual:'arquivo paranormal',exit:'fechar sessão'}
const nameOf=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\w.-]+/g,'_').slice(0,52)
const safe=(v:unknown):v is string[]=>Array.isArray(v)&&v.every(t=>typeof t==='string')
const root=['campanha','arquivos','enigmas','recuperar','sistemas','paranormal']
export function Terminal({m,items,visit,close}:{m:Model;items:Entry[];visit:(s:string)=>void;close:()=>void}){
 const output=useRef<HTMLPreElement>(null),input=useRef<HTMLInputElement>(null),cfg=m.state.style||{}
 const [line,write]=useState(''),[mod,modifier]=useState(''),[pos,seek]=useState(0),[index,pick]=useState(0)
 const [color,tint]=useState(cfg.ink||'#83fbb4'),[bg,paint]=useState(cfg.shell||'#050709')
 const [sessions,set]=useState(()=>dataOf<Shell[]>(cfg.sessions,[fresh()],v=>Array.isArray(v)&&v.length>0&&v.length<=4&&v.every(s=>typeof s.cwd==='string'&&safe(s.history)&&safe(s.log))))
 const [folders,add]=useState(()=>dataOf<string[]>(cfg.dirs,[],safe))
 const active=sessions[index]!,user=nameOf(m.device.label),prompt=user+'@limiar:'+active.cwd+'$'
 const entries=items.map(t=>({id:t.id,label:t.title,name:nameOf(t.title)+'-'+t.id.slice(0,6),kind:t.kind,status:t.status,locked:t.locked}))
 const files=m.state.files.map(f=>({id:f.id,label:f.name,name:nameOf(f.name)+'-'+f.id.slice(0,6),kind:'local',status:'',locked:false}))
 function group(dir:string){
   switch(dir){
    case '/arquivos':return files
    case '/enigmas':return entries.filter(t=>t.kind==='puzzle')
    case '/recuperar':return entries.filter(t=>t.status==='deleted'||t.status==='corrupt')
    case '/sistemas':return entries.filter(t=>['page','record','found','profile'].includes(t.kind))
    case '/paranormal':return entries.filter(t=>['mission','record','scan','emf'].includes(t.kind))
    case '/campanha':return entries
    case '/':return [...entries,...files]
    default:return []
   }
 }
 const dirs=[...root.map(t=>'/'+t),...folders]
 const children=dirs.filter(t=>t.slice(0,t.lastIndexOf('/'))===(active.cwd==='/'?'':active.cwd)).map(t=>t.split('/').at(-1)!)
 function path(v:string){return v==='/'||v==='~'||!v?'/':v==='..'?active.cwd.substring(0,active.cwd.lastIndexOf('/'))||'/':v.startsWith('/')?v:(active.cwd==='/'?'':active.cwd)+'/'+v}
 function persist(list:Shell[],next=index,extra:Record<string,string>={}){
   requestAnimationFrame(()=>{const node=output.current;if(node)node.scrollTop=node.scrollHeight})
   set(list);pick(next);write('');seek(0);modifier('')
   const tiny=list.map(s=>({...s,log:[],history:s.history.slice(-12)}))
   void style(m,{sessions:JSON.stringify(tiny),...extra})
 }
 function run(){
   const cmd=line.trim();if(!cmd)return
   const [first,...parts]=cmd.split(/\s+/),arg=parts.join(' ')
   const aliases:Record<string,string>={listar:'ls',abrir:'cat',ajuda:'help',limpar:'clear'}
   const routes:Record<string,string>={recover:'/recuperar',decode:'/enigmas',connect:'/sistemas',ritual:'/paranormal'}
   const op=Object.hasOwn(aliases,first!)?aliases[first!]!:first!
   const filter=Object.hasOwn(routes,op)?routes[op]:undefined
   const list=group(filter||active.cwd)
   let cwd=active.cwd,result='',extra:Record<string,string>={},next=()=>{}
   const history=[...active.history,cmd].slice(-60)
   if(op==='exit'){
     const rest=sessions.filter((_,i)=>i!==index);persist(rest.length?rest:[fresh()],0);if(!rest.length)close();return
   }
   if(op==='roll'||op==='r')result=openDice({agent:m.device.agent||undefined,formula:arg||'1d20',title:'Terminal'})?'Confira a expressão e confirme no painel.':'Abra o terminal dentro da campanha para rolar.'
   else if(op==='help')result=Object.entries(commands).map(([k,v])=>k.padEnd(10)+v).join('\n')+'\nroll 2d6   rolar na campanha\nUse nome ou índice após o comando.'
   else if(op==='whoami')result=user
   else if(op==='status')result=m.device.number+' · '+m.state.battery+'% · '+(m.state.signal?'Conectado':'Sem sinal')
   else if(op==='pwd')result=cwd
   else if(op==='history')result=history.join('\n')
   else if(op==='cd'){const dest=path(arg);if(dest==='/'||dirs.includes(dest))cwd=dest;else result='Diretório inexistente.'}
   else if(op==='mkdir'){
     const dest=path(arg)
     if(!/^[a-zA-Z0-9_-]{1,24}$/.test(arg)||dirs.includes(dest)||folders.length>=20||dest.length>90)result='Nome inválido, repetido ou limite de pastas.'
     else{const v=[...folders,dest];add(v);extra={dirs:JSON.stringify(v)};result='Criada '+dest}
   }else if(op==='ls'||(!arg&&(filter||op==='analyze'))){
     result=[...(filter?[]:children.map(s=>s+'/')),...list.map((t,i)=>(i+1)+' '+t.name+(t.locked?' [restrito]':''))].join('\n')||'Pasta vazia.'
   }else if(filter||['cat','analyze'].includes(op)){
     const row=list.find(t=>t.name===arg||t.label.toLowerCase()===arg.toLowerCase())||list[Number(arg)-1]
     if(!row)result='Arquivo indisponível. Use ls ou o comando sem argumento.'
     else{result=row.label;next=()=>row.kind==='local'?m.launch('files',row.id):visit(row.id)}
   }else if(op!=='clear')result='Comando desconhecido. Digite help.'
   const log=op==='clear'?[]:[...active.log,prompt+' '+cmd,result].slice(-45)
   persist(sessions.map((s,i)=>i===index?{cwd,history,log}:s),index,extra);next()
 }
 function key(k:string){
   if(k==='Tab'){
    const [head,rest]=line.split(/\s+/,2)
    const opts=rest===undefined?Object.keys(commands):head==='cd'?children:[...entries,...files].map(t=>t.name)
    const hit=opts.find(t=>t.startsWith(rest??head??''))
    if(hit)write((rest===undefined?'':head+' ')+hit+' ')
   }else if(k==='ArrowUp'||k==='ArrowDown'){
    const n=Math.max(0,Math.min(active.history.length,pos+(k==='ArrowUp'?1:-1)));seek(n);write(active.history.at(-n)&&n?active.history.at(-n)!:'')
   }else if(k==='Escape'){write('');modifier('');seek(0)}
   input.current?.focus()
 }
 function keyboard(e:KeyboardEvent<HTMLInputElement>){
   if(e.shiftKey&&e.key==='Tab')return
   if(e.ctrlKey||mod==='CTRL'){
     if(['l','c','u'].includes(e.key.toLowerCase())){e.preventDefault();if(e.key==='l')set(sessions.map((s,i)=>i===index?{...s,log:[]}:s));key('Escape')}
     modifier('')
   }else if(mod==='ALT'||e.altKey){
     if(e.key==='Backspace'||e.key==='b'){e.preventDefault();write(line.trimEnd().replace(/\S+$/,''))}
     modifier('')
   }else if(['Tab','ArrowUp','ArrowDown','Escape'].includes(e.key)){e.preventDefault();e.stopPropagation();key(e.key)}
 }
 return <section className="v2-terminal" style={{color,backgroundColor:bg}}>
   <nav>{sessions.map((_,i)=><button key={i} aria-pressed={index===i} onClick={()=>{pick(i);key('Escape')}}>#{i+1}</button>)}<button disabled={sessions.length>=4} onClick={()=>persist([...sessions,fresh()],sessions.length)}>+ Sessão</button></nav>
   <details><summary>Paleta</summary><label>Texto<input type="color" value={color} onChange={e=>tint(e.target.value)}/></label>
   <label>Fundo<input type="color" value={bg} onChange={e=>paint(e.target.value)}/></label><button onClick={()=>void style(m,{ink:color,shell:bg})}>Salvar paleta</button></details>
   <pre className="v2-boot">{'Welcome to Limiar Terminal\nLimiar OS v2.0\nUser: '+user+'\nDevice: '+(m.state.special?'iPhone 18 Pro Max':'Limiar Mobile')+'\nSession: '+(m.state.signal?'Connected':'Offline')+'\nDigite help para começar.'}</pre>
   <pre ref={output} aria-live="polite">{active.log.join('\n')}</pre>
   <form onSubmit={e=>{e.preventDefault();run()}}><b>{prompt}</b>
    <div><i>▌</i><input aria-label="Comando narrativo" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={96} ref={input} value={line} onChange={e=>write(e.target.value)} onKeyDown={keyboard}/><button>↵</button></div></form>
   <nav>{['CTRL','ALT','ESC','TAB','↑','↓'].map(k=><button key={k} aria-pressed={mod===k} onClick={()=>{
     if(k==='CTRL'||k==='ALT'){modifier(mod===k?'':k);input.current?.focus()}else key(({ESC:'Escape',TAB:'Tab','↑':'ArrowUp','↓':'ArrowDown'} as Record<string,string>)[k]!)
   }}>{k}</button>)}</nav>
 </section>
}
