import {useState,type CSSProperties} from 'react'
import type {Model,Base} from '../api'
import {hm} from '../api'
import {Upload,useFile} from '../media'
import {Options} from '../os/Fields'
import {style,dataOf} from './common'
import {catalog} from '../apps/Control'

const themes={original:'Limiar',blood:'Sangue',death:'Morte',energy:'Energia',knowledge:'Conhecimento',fear:'Medo'}
const shortcuts={camera:'Câmera',clock:'Relógio',alerts:'Avisos',calculator:'Calculadora',notes:'Notas'}
export function layout(config:Record<string,string>){
 const strings=(k:string)=>dataOf<string[]>(config[k],[],a=>Array.isArray(a)&&a.every(v=>typeof v==='string'))
 const folders=dataOf<Record<string,string>>(config.groups,{},x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.values(x).every(v=>typeof v==='string'))
 return {order:strings('order'),hide:strings('hide'),dock:config.dock?strings('dock'):['calls','messages','contacts'],folders}
}
export function Appearance({m}:{m:Model}){
 const [cfg,set]=useState<Record<string,string>>(m.state.style||{}),[target,select]=useState('home'),[app,choose]=useState('notes')
 const [home,file]=useState(m.state.settings.wallFile||'')
 const lock=target==='lock'
 const {dock,hide,folders}=layout(cfg)
 const src=useFile(m.run,lock?cfg.lockFile:home)
 const options={...catalog,settings:'Ajustes',...Object.fromEntries(m.state.apps.filter(a=>m.state.installed.includes(a.id)).map(a=>[a.id,a.title]))}
 function change(k:string,value:string){set(old=>({...old,[k]:value}))}
 function toggle(k:string,list:string[]){change(k,JSON.stringify(list.includes(app)?list.filter(id=>id!==app):[...list,app]))}
 function option(k:string,label:string,opts:Record<string,string>){return <label>{label}<select value={cfg[k]||(k==='grid'?'4':Object.keys(opts)[0])} onChange={e=>change(k,e.target.value)}><Options dict={opts}/></select></label>}
 function slider(k:string,label:string,min:number,max:number,fallback:number){
   const value=cfg[target+k]??String(fallback)
   return <label>{label} · {value}<input type="range" min={min} max={max} value={value} onChange={e=>change(target+k,e.target.value)}/></label>
 }
 function selected(v:string){if(lock)change('lockFile',v);else file(v)}
 async function save(){
   if(cfg.lockFile&&cfg.lockFile!==m.state.style?.lockFile&&!confirm('A imagem ficará visível antes do PIN. Confirmar?'))return
   const fields=Object.fromEntries(Object.entries(cfg).filter(([key])=>/^(home|lock|clock|pages|grid|pack|shortcut|action|hide|dock|groups|motionWall)/.test(key)&&key!=='homepage'))
   if((m.state.settings.wallFile||'')!==home&&!await m.run('settings',{settings:{wallFile:home}}))return
   if(await style(m,fields))m.report('Aparência salva.')
 }
 return <details className="ph-box">
  <summary>Aparência e Personalização</summary>
  <nav className="v2-actions">{['home','lock'].map(k=><button key={k} aria-pressed={target===k} onClick={()=>select(k)}>{k==='home'?'Início':'Bloqueio'}</button>)}</nav>
  <div className="v2-preview"><div className="v2-background" data-skin={cfg[target+'Theme']} style={wallStyle(cfg,target,src)}/><b>{hm(m.time)}</b></div>
  {option(target+'Theme','Superfície',themes)}
  <label>Imagem da galeria<select value={(lock?cfg.lockFile:home)||''} onChange={e=>selected(e.target.value)}><option value="">Somente superfície</option>
   {m.state.files.filter(f=>f.own&&f.mime.startsWith('image/')).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
  <Upload imageOnly run={m.run} report={m.report} after={selected}/>
  {slider('X','Posição X',0,100,50)}{slider('Y','Posição Y',0,100,50)}{slider('Scale','Escala',100,250,100)}{slider('Blur','Desfoque',0,20,0)}{slider('Light','Luz',15,150,100)}
  <small>Para recortar a imagem, abra Galeria → Examinar imagem e salve uma cópia.</small>
  {option('motionWall','Movimento',{off:'Estático',on:'Respiração'})}
  {lock?<>{option('clockType','Fonte do relógio',{normal:'Sistema',mono:'Monoespaçada',classic:'Clássica'})}
   <label>Cor do relógio<input type="color" value={cfg.clockColor||'#ffffff'} onChange={e=>change('clockColor',e.target.value)}/></label>
   {option('shortcut','Atalho após desbloquear',shortcuts)}{option('lockWidget','Widget',{date:'Data',power:'Bateria',signal:'Sinal'})}</>:<>
   {option('grid','Colunas',{'4':'Quatro','3':'Três','5':'Cinco'})}
   {option('pages','Aplicativos por página',{'0':'Todos','6':'Seis','9':'Nove','12':'Doze'})}
   {option('pack','Pacote de ícones',{classic:'Limiar',glass:'Vidro',mono:'Monocromático',neon:'Neon'})}
   {m.state.special&&option('action','Botão de ação',shortcuts)}
   <label>Organizar aplicativo<select value={app} onChange={e=>choose(e.target.value)}><Options dict={options}/></select></label>
   <input maxLength={25} value={folders[app]||''} placeholder="Nome da pasta · vazio para retirar" onChange={e=>change('groups',JSON.stringify({...folders,[app]:e.target.value}))}/>
   <button disabled={dock.length>=5&&!dock.includes(app)} onClick={()=>toggle('dock',dock)}>{dock.includes(app)?'Retirar da barra':'Fixar na barra'}</button>
   <button disabled={app==='settings'} onClick={()=>toggle('hide',hide)}>{hide.includes(app)?'Mostrar aplicativo':'Ocultar aplicativo'}</button>
  </>}
  <button className="ph-main" onClick={()=>void save()}>Salvar aparência</button>
 </details>
}
export function wallStyle(s:Record<string,string>,k:string,src?:string|null):CSSProperties{
 return {backgroundImage:src?'url("'+src+'")':undefined,backgroundPosition:(s[k+'X']||50)+'% '+(s[k+'Y']||50)+'%',
 transform:'scale('+Math.max(1,Number(s[k+'Scale']||100)/100)+')',transformOrigin:(s[k+'X']||50)+'% '+(s[k+'Y']||50)+'%',
 filter:'blur('+(s[k+'Blur']||0)+'px) brightness('+(Number(s[k+'Light']||100)/100)+')'}
}
export function LockFace({state,time,launch}:{state:Base;time:Date;launch:(k:string)=>void}){
 const s=state.style||{}
 return <section className="v2-face">
   <b style={{color:s.clockColor,fontFamily:s.clockType==='mono'?'monospace':s.clockType==='classic'?'Georgia':undefined}}>{hm(time)}</b>
   <small>{s.lockWidget==='power'?state.battery+'%':s.lockWidget==='signal'?state.signal?'Conectado':'Sem sinal':time.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})}</small>
   <button onClick={()=>launch(s.shortcut||'camera')}>{shortcuts[s.shortcut as keyof typeof shortcuts]||'Câmera'} após desbloquear</button>
 </section>
}
export function Quick({m,go,lock}:{m:Model;go:(s:string)=>void;lock:()=>void}){
 const cfg=m.state.style||{},prefs=m.state.preferences||{}
 const [light,change]=useState(Number(cfg.brightness||100)),[volume,adjust]=useState(Number(cfg.volume??85))
 function toggle(k:string){void style(m,{[k]:cfg[k]==='on'?'off':'on'})}
 function player(){return document.querySelector<HTMLMediaElement>('.ph-device:not([hidden]) .ph-body:not([hidden]) :is(audio,video)')}
 return <section className="v2-control"><h3>Central de controle</h3>
  <div className="v2-actions">{[['wifi','Wi-Fi'],['bt','Bluetooth'],['torch','Lanterna']].map(([k,t])=><button key={k} aria-pressed={cfg[k!]==='on'} onClick={()=>toggle(k!)}>{t}</button>)}
   {!m.device.npc&&(['airplane','economy','quiet'] as const).map((k,i)=><button key={k} aria-pressed={!!prefs[k]} onClick={()=>void m.run('os_preferences',{settings:{...prefs,[k]:!prefs[k]}})}>{['Modo avião','Economia','Não perturbe'][i]}</button>)}
   <button onClick={()=>go('calculator')}>Calculadora</button><button onClick={()=>go('settings')}>Ajustes</button>
   <button onClick={lock}>{m.state.pinned?'Bloquear':'Repouso'}</button>
  </div>
  <small>Conexões simuladas · {prefs.airplane?'Modo avião':!m.state.signal?'Sem conexão':cfg.wifi==='on'?'Wi-Fi da campanha':'Rede móvel'} · {cfg.bt==='on'?'Bluetooth visível':'Bluetooth desligado'}</small>
  <label>Brilho<input type="range" min="35" max="125" value={light} onChange={e=>{change(+e.target.value);e.target.closest<HTMLElement>('.ph-device')?.style.setProperty('--brightness',String(+e.target.value/100))}}/></label>
  <label>Volume<input type="range" value={volume} onChange={e=>{adjust(+e.target.value);const el=player();if(el)el.volume=+e.target.value/100}}/></label>
  <button onClick={()=>void style(m,{brightness:String(light),volume:String(volume)})}>Salvar níveis</button>
  <button onClick={()=>{const el=player();if(!el)m.report('Abra uma mídia para controlar a reprodução.');else if(el.paused)void el.play().catch(()=>m.report('Reprodução indisponível.'));else el.pause()}}>Reproduzir ou pausar</button>
 </section>
}
