import {ServiceMenu,Services} from '../apps/Services'
import {Share} from '../apps/shared'
import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {hm,stamp,type Fields,type Model} from '../api'
import {PIcon} from '../Home'
import {GlyphArt} from '../../SigilLayer'
import {visibleArt,type Sigil} from '../../sigilModel'
import {kinds,skills,statuses,unique,type Entry,type Library,type Detail,type Prefs} from './model'
import {AssetView,Thread} from './Media'
import {Options,Num} from './Fields'
import {StoryBody} from './Explorer'

const labels:Record<string,string>={terminal:'Terminal',clipboard:'Limiar Cloud',task:'Limiar Tasks',profile:'Perfis',file:'Arquivos',folder:'Pastas',found:'Aparelhos encontrados',chat:'Conversas antigas',page:'Navegador',post:'Limiar Social',news:'Limiar News',weather:'Clima',mail:'E-mail',calendar:'Calendário',wallet:'Limiar ID',record:'Arquivo Oculto',scan:'Scanner',puzzle:'Decodificador',spectrum:'Espectrograma',emf:'Detector EMF',match:'Reconhecimento facial',flash:'Lanterna',mission:'LIMIAR',assistant:'Assistente',search:'Limiar Search',deep:'DeepWeb',track:'Rastreador',recover:'Arquivos recuperados',bank:'Limiar Bank',market:'Limiar Market',bin:'Lixeira',prefs:'Personalizar',history:'Histórico de avisos'}
const groups=['Investigação','Cotidiano','Dispositivo']
const sections=[['found','terminal','search','deep','scan','puzzle','spectrum','emf','record','match','track','recover','flash','mission'],['task','clipboard','bank','mail','calendar','post','news','weather','wallet','market','assistant'],['profile','page','file','folder','chat','history','bin','prefs']]
const web=['deep','page','post','news','weather','mail','market','bank','track']
const names:Record<string,string>={description:'Descrição',category:'Categoria',created:'Criação',changed:'Alteração',author:'Autor',level:'Classificação',place:'Origem',condition:'Conservação',tags:'Etiquetas',alias:'Apelido',age:'Idade',born:'Nascimento',job:'Profissão',nation:'Nacionalidade',address:'Endereço',number:'Telefone',email:'E-mail',organization:'Organização',relations:'Relacionamentos',bio:'Biografia',state:'Estado',online:'Último acesso',site:'Endereço interno',participants:'Participantes',x:'Mapa X',y:'Mapa Y'}
type Props={model:Model;db:Library;reload:()=>void}
function Symbols({model:m}:{model:Model}){
 const [art,set]=useState<Sigil[]>([])
 useEffect(()=>{
   let active=true
   void m.run<{symbols:Sigil[]}>('os_symbols',{},true).then(v=>{if(active)set(v?.symbols||[])})
   return ()=>{active=false}
 },[m.run,m.state])
 return <>{art.map(s=><div key={s.id} className="os-symbol">
   <GlyphArt lines={visibleArt(s)} style={s} animate={!m.state.settings.still}/><small>{s.percent}%</small>
 </div>)}</>
}
function Commerce({model:m,db,reload,market}:{market:boolean}&Props){
 const [peer,choose]=useState(''),[title,set]=useState(''),[amount,value]=useState(1),[busy,wait]=useState(false)
 async function submit(op:string,fields:Fields,description:string){
   if(busy||!confirm(description+' · apenas na campanha?'))return
   wait(true)
   if(await m.run(op,{...fields,nonce:crypto.randomUUID()})){set('');reload()}
   wait(false)
 }
 return <>
  <article className="os-balance"><small>CRÉDITOS DA CAMPANHA</small><h2>{db.balance} ◈</h2></article>
  {!market&&<label>Destino<select value={peer} onChange={e=>choose(e.target.value)}><option value="">Selecionar agente</option>{db.people.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>}
  <label>{market?'Equipamento narrativo':'Descrição'}<input maxLength={80} value={title} onChange={e=>set(e.target.value)}/></label>
  <Num name="Créditos" value={amount} min={1} max={1000000} change={value}/>
  <button disabled={busy||(market?!title.trim():!peer)} onClick={()=>void(market?submit('os_sell',{title,price:amount},'Anunciar '+title):submit('os_pay',{peer,amount,label:title||'Pagamento'},'Transferir '+amount+' para '+db.people.find(a=>a.id===peer)?.label))}>{market?'Anunciar':'Transferir'}</button>
  {market?db.trades.map(t=><article key={t.id} className="ph-box">
    {t.title} · {t.price} ◈
    {t.buyer?<small>{t.buyer===m.device.id?'Adquirido · meu inventário digital':'Vendido'}</small>:t.seller===m.device.id?
      <button disabled={busy} onClick={()=>void submit('os_cancel',{id:t.id},'Retirar anúncio')}>Retirar anúncio</button>:
      <button disabled={busy} onClick={()=>void submit('os_buy',{id:t.id,price:t.price},'Comprar '+t.title+' por '+t.price+' créditos e adicionar à ficha')}>Comprar</button>}
  </article>):<><ServiceMenu m={m} types={['card','invoice','account']}/><b>Extrato</b>{db.ledger.map((l,i)=><article key={i}>{l.amount>0?'+':''}{l.amount} · {l.label}<small>{stamp(l.at)}</small><Share m={m} title="Compartilhar comprovante" body={'Limiar Bank · '+m.device.number+' · '+l.label+' · '+l.amount+' ◈ · '+stamp(l.at)}/></article>)}</>}
 </>
}
function Personal({model:m,db,reload}:Props){
 const [p,set]=useState(db.preferences)
 const [app,pick]=useState('search')
 const patch=(v:Prefs)=>set({...p,...v})
 return <>
  <label>Modelo<select value={p.model||'round'} onChange={e=>patch({model:e.target.value})}><Options dict={{round:'Orbe',edge:'Prisma',compact:'Compacto'}}/></select></label>
  <label>Capa<input type="color" value={p.color||'#121117'} onChange={e=>patch({color:e.target.value})}/></label>
  <label>Widget<select value={p.widget||'clock'} onChange={e=>patch({widget:e.target.value})}><Options dict={{clock:'Relógio',bank:'Saldo',weather:'Clima',found:'Inventário',calendar:'Agenda'}}/></select></label>
  {Object.entries({airplane:'Modo avião',quiet:'Silencioso',economy:'Economia de bateria',animated:'Fundo animado',share:'Compartilhar posição fictícia'}).map(([k,v])=>
    <label key={k}><input type="checkbox" checked={!!p[k as keyof Prefs]} onChange={e=>patch({[k]:e.target.checked})}/> {v}</label>)}
  <label>Organizar aplicativo<select value={app} onChange={e=>pick(e.target.value)}><Options dict={Object.fromEntries(Object.entries(labels).filter(([k])=>!['prefs','mission'].includes(k)))}/></select></label>
  <label>Pasta personalizada<input maxLength={22} value={p.folders?.[app]||''} onChange={e=>patch({folders:{...p.folders,[app]:e.target.value}})}/></label>
  <button onClick={async()=>{if(await m.run('os_preferences',{settings:p})){reload();m.back()}}}>Salvar preferências</button>
 </>
}

function Reader({model:m,db,item,visit,reload,back}:Props&{item:Entry;visit:(id:string)=>void;back:()=>void}){
 const [data,set]=useState<Detail>(),[code,password]=useState(''),[busy,wait]=useState(false),[comment,write]=useState('')
 const [filter,group]=useState(''),[result,report]=useState(''),[scan,reveal]=useState(false)
 const request=useRef(0)
 const id=item.id,rev=item.rev,key={id,rev}
 const nested=db.items.filter(t=>t.parent===id),found=item.kind==='found'
 async function open(){
   const seq=++request.current
   wait(true)
   const r=await m.run<Detail>('os_open',{...key,code},true)
   if(request.current!==seq)return
   wait(false);password('');set(r)
   if(r){
     const feedback=[r.die!=null?'d20 · '+r.die+' → '+r.total:'',r.note||({wrong:'Senha incorreta.',critical:'Falha crítica.',failure:'Falha.',success:'Acesso liberado.'}[r.outcome||'']||'')].filter(Boolean).join(' · ')
     report(feedback);reload();m.refresh()
   }
 }
 const ready=!!data&&!data.locked
 const [finding,foundText]=useState('')
 const last=useRef('')
 function inspect(action:string,x?:number,y?:number){
   const token=[action,x,y].join('/')
   if(finding||last.current===token)return
   last.current=token
   void m.run<{text?:string}>('app_inspect',{id,rev,action,x,y},true).then(r=>{
     if(r?.text)foundText(r.text)
     else if(!r)last.current=''
   })
 }
 useEffect(()=>{if(ready&&data?.mime)inspect('status')},[ready,data?.mime])
 useEffect(()=>{
   if(!ready)return
   let alive=true
   void m.run<Detail>('os_view',{id,rev},true).then(r=>{if(alive)set(r)})
   return ()=>{alive=false}
 },[db,ready,id,rev,m.run])
 const play=()=>void m.run('os_play',key)
 const x=data?.data||{}
 const choices=unique(String(x.apps||''))
 const isTool=['flash','scan','match','emf','spectrum'].includes(item.kind)
 const hide=isTool&&!scan
 const [light,move]=useState('50% 50%')
 return <>
   <button onClick={back}>‹ Voltar</button>
   <h3>{item.title}</h3>
   {result&&<small role="status">{result}</small>}
   {!ready?<form className="ph-box" onSubmit={e=>{e.preventDefault();void open()}}>
     <small>{item.locked?'Acesso restrito':'Disponível'} · {kinds[item.kind]}</small>
     {item.hint&&<p>{item.hint}</p>}
     {item.protected&&<label>Senha narrativa<input type="password" autoComplete="off" required maxLength={64} value={code} onChange={e=>password(e.target.value)}/></label>}
     {item.locked&&item.skill&&<small>{skills[item.skill]} · DT {item.dt} · atributo, treino, outros e ajuste da cena</small>}
     {data?.left!=null&&<small>Tentativas restantes · {data.left}</small>}
     {data?.partial&&<AssetView run={m.run} op="os_media" args={{...key,slot:'partial'}}/>}
     <button disabled={busy||data?.left===0}>{busy?'Abrindo…':item.locked?item.skill?'Fazer teste':'Desbloquear':'Abrir conteúdo'}</button>
   </form>:<>
    {data?.thumb&&<AssetView run={m.run} op="os_media" args={{...key,slot:'thumb'}}/>}
    {found&&<article className="os-found" data-broken={!!x.broken} style={{borderColor:/^#[a-f0-9]{6}$/i.test(String(x.wall))?String(x.wall):undefined}}>
      <b>{String(x.model||'Celular')} · {Number(x.battery??100)}%</b>
      {x.notice?<p>{String(x.notice)}</p>:null}{x.alarm?<small>{hm(m.time)===x.alarm?'⏰ Tocando':'Alarme'} · {String(x.alarm)}</small>:null}
      {data?.mime&&<AssetView run={m.run} op="os_media" args={{...key,slot:'main'}}/>}
      <div className="os-icons">{[...new Set([...choices,...nested.map(i=>i.category||kinds[i.kind])])].map(a=>
        <button key={a} aria-pressed={filter===a} onClick={()=>group(a===filter?'':a)}><PIcon id="files"/>{a}</button>)}</div>
    </article>}
    {isTool&&<button aria-pressed={scan} onClick={()=>reveal(!scan)}>{scan?'Desativar':'Ativar'} · {kinds[item.kind]}</button>}
    {!found&&data?.mime&&<button onClick={async()=>{const r=await m.run('app_copy',{node:id,rev});if(r)m.launch('files',r.id)}}>Salvar em Arquivos</button>}
    {!found&&data?.mime&&<div className={item.kind==='flash'?'os-beam':scan?'os-scan':''} style={{'--beam':light,opacity:item.kind==='flash'&&!scan?.09:1} as CSSProperties}
     onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();move((e.clientX-b.left)+'px '+(e.clientY-b.top)+'px')}}>
      <AssetView run={m.run} op="os_media" args={{...key,slot:'main'}} model={m} inspect={inspect} play={play} spectrum={item.kind==='spectrum'&&scan}/>
    </div>}
    {finding&&<article className="ph-box" role="status"><b>Descoberta</b><StoryBody text={finding}/></article>}
    {!hide&&<>{Object.entries(names).map(([k,label])=>x[k]!=null&&x[k]!==''?<small key={k}>{label} · {String(x[k])}</small>:null)}
     {item.kind==='match'&&<>{db.items.filter(t=>t.id===x.profile).map(t=><Tile key={t.id} item={t} visit={visit}/>)}</>}
     <StoryBody text={String(x.body||'')}/></>}
    {item.kind==='chat'&&<Thread messages={data!.messages} node={key} run={m.run} play={play}/>}
    {['profile','post','page'].includes(item.kind)&&<>
      {data?.comments.map((v,i)=><article className="ph-box" key={i}><small>{v.name} · {stamp(v.at)}</small>{v.text}</article>)}
      <label>Comentário<input maxLength={500} value={comment} onChange={e=>write(e.target.value)}/></label>
      <button disabled={!comment.trim()} onClick={async()=>{if(await m.run('os_comment',{...key,text:comment})){write('');reload()}}}>Publicar comentário</button>
    </>}
    {item.kind==='mission'&&(data?.decision?<p>{data.decision==='accept'?'Aceita':'Recusada'} · {data.result}</p>:['accept','reject'].map(k=>{
      const cost=k==='accept'?Number(x.cost||0):0,label=k==='accept'?'Aceitar'+(cost?' e gastar '+cost+' PD':''):'Recusar'
      return <button key={k} onClick={async()=>{if(confirm(label+'? Esta escolha será registrada na ficha online.')&&await m.run('os_choice',{...key,decision:k,confirmed:cost}))reload()}}>{label}</button>
    }))}
    {nested.filter(i=>!filter||(i.category||kinds[i.kind])===filter).map(t=><Tile key={t.id} item={t} visit={visit}/>)}
    {filter&&!nested.some(i=>(i.category||kinds[i.kind])===filter)&&<small>Sem registros liberados neste aplicativo.</small>}
   </>}
 </>
}
function Tile({item:t,visit}:{item:Entry;visit:(id:string)=>void}){
 return <button className="ph-box" onClick={()=>visit(t.id)}>{t.title}<small>{t.locked?'◈ Bloqueado · ':t.read?'':'Novo · '}{kinds[t.kind]} {t.status&&t.status!=='normal'?statuses[t.status]:''}</small></button>
}

function Terminal({list,visit}:{list:Entry[];visit:(id:string)=>void}){
 const [line,write]=useState(''),[log,set]=useState<string[]>([])
 const help='listar · abrir número · limpar · ajuda'
 return <form className="ap-console" onSubmit={e=>{
   e.preventDefault()
   const cmd=line.toLowerCase().trim(),match=/^abrir\s+(\d+)$/.exec(cmd)
   write('')
   if(cmd==='limpar'){set([]);return}
   const selected=match&&list[Number(match[1])-1]
   if(selected){visit(selected.id);return}
   const out=cmd==='listar'?list.map((x,i)=>(i+1)+'  '+x.title).join('\n')||'Nenhum desafio disponível.':cmd==='ajuda'?help:'Comando ou índice inválido.'
   set([...log.slice(-5),'> '+cmd+'\n'+out])
 }}>
   <b>LIMIAR / Tecnologia</b><small>{help}</small>
   <pre role="log" style={{whiteSpace:'pre-wrap'}}>{log.join('\n')}</pre>
   <input value={line} maxLength={64} onChange={e=>write(e.target.value)} aria-label="Comando narrativo" autoComplete="off"/>
   <button>Executar</button>
 </form>
}

export function Player({model:m,start}:{model:Model;start:string}){
 const [db,set]=useState<Library>(),[app,go]=useState(start),[q,search]=useState(''),[path,route]=useState<string[]>([]),[serial,refresh]=useState(0)
 const reload=()=>refresh(i=>i+1)
 useEffect(()=>{
   let alive=true
   void m.run<Library>('os_index',{},true).then(r=>{if(alive)set(r)})
   return ()=>{alive=false}
 },[m.state,m.run,serial])
 if(!db)return <button onClick={reload}>Consultar Limiar OS</button>
 const prefs=db.preferences,config=db.config
 const blocked=config.blocked||[]
 function launch(k:string){go(k);search('');route([])}
 const visit=(id:string)=>route(v=>[...v,id])
 const up=()=>route(v=>v.slice(0,-1))
 const props={model:m,db,reload}
 const visible=(k:string)=>!blocked.includes(k)&&!['blocked','removed'].includes(m.state.policy?.apps?.[k]?.mode||'')&&(k!=='mission'||config.limiar)
 const icon=(k:string)=><button key={k} onClick={()=>launch(k)}><PIcon id={({search:'browser',bank:'calculator',market:'store',found:'phone',chat:'messages',mail:'messages',track:'maps',history:'alerts',prefs:'settings',file:'files',folder:'files',profile:'contacts',match:'camera',spectrum:'recorder'} as Record<string,string>)[k]||k}/>{labels[k]}</button>
 if(!app)return <div className="os-launcher"><small>LI M I A R  /  OS</small>
   {sections.map((section,i)=><section key={i}><h4>{groups[i]}</h4><div className="os-icons">
    {section.filter(k=>visible(k)&&!prefs.folders?.[k]?.trim()).map(icon)}</div></section>)}
   {[...new Set(Object.values(prefs.folders||{}).filter(v=>v.trim()))].map(folder=><details key={folder}><summary>{folder}</summary>
    <div className="os-icons">{Object.keys(labels).filter(k=>visible(k)&&prefs.folders?.[k]===folder).map(icon)}</div></details>)}
 </div>
 const item=db.items.find(i=>i.id===path.at(-1))
 const matches=db.items.filter(i=>!i.parent&&(app==='search'||app==='terminal'&&i.kind==='puzzle'&&i.skill==='tecnologia'||(app==='deep'?i.category==='DeepWeb':app==='recover'?['corrupt','deleted'].includes(i.status||''):app===i.kind&&(app!=='page'||i.category!=='DeepWeb')))
    &&[i.title,i.tags,i.category].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 return <div className="os-player">
   <button onClick={()=>launch('')}>‹ Limiar OS</button><b>{labels[app]}</b>
   {!visible(app)?<small>Aplicativo bloqueado.</small>:web.includes(app)&&(!m.state.signal||config.internet==='limited'&&['post','deep'].includes(app))?<small>Sem conexão disponível.</small>:
    path.length?item?<Reader key={item.id+item.rev} {...props} item={item} visit={visit} back={up}/>:<button onClick={up}>Item indisponível · voltar</button>:
    ['task','clipboard'].includes(app)?<Services m={m} kind={app}/>:
    app==='prefs'?<Personal {...props}/>:app==='market'||app==='bank'?<Commerce {...props} market={app==='market'}/>:
    app==='bin'?<>{db.trash.length===0&&<small>Lixeira vazia.</small>}{db.trash.map(f=><div key={f.id} className="ph-box">{f.name}
      <button onClick={async()=>{if(await m.run('os_bin',{id:f.id,restore:true}))reload()}}>Restaurar</button>
      <button onClick={async()=>{if(confirm('Excluir permanentemente '+f.name+'?')&&await m.run('remove',{file:f.id}))reload()}}>Excluir definitivamente</button></div>)}</>:
    app==='track'?<><div className="os-map">{db.people.map(p=>p.position?.where?<span key={p.id} style={{left:p.position.x+'%',top:p.position.y+'%'}}>{p.label}</span>:null)}</div>
     <small>Minha posição · {config.where||'indefinida'}</small>{db.people.map(p=><small key={p.id}>{p.label} · {p.position?.where||'Sem posição compartilhada'}</small>)}</>:
    app==='history'?<>{db.history.map((e,i)=><article key={i}>{stamp(e.at)} · {e.body}</article>)}{db.items.filter(t=>t.read&&!t.parent).map(t=><Tile key={t.id} item={t} visit={visit}/>)}</>:
    <>{['mission','emf'].includes(app)&&<article className="os-balance">Atividade · {config.activity??0}%<meter min={0} max={100} value={config.activity??0}/>{config.where}</article>}
     {app==='mission'&&<Symbols model={m}/>}
     {['mail','post'].includes(app)&&<Services m={m} kind={app}/>}
     {app==='terminal'&&<Terminal list={matches} visit={visit}/>}
     <input type="search" aria-label="Pesquisar no aplicativo" placeholder="Nome, categoria ou etiqueta" value={q} onChange={e=>search(e.target.value)}/>
     {!matches.length&&<small>Nenhum registro disponível.</small>}
     {matches.map(t=><Tile key={t.id} item={t} visit={visit}/>)}</>}
 </div>
}
