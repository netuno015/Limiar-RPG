import {useEffect,useState} from 'react'
import type {Model,Fields} from './api'
import {listing,readBoard,type Listing,type Clue} from '../muralApi'

export function Evidence({model,source}:{model:Model;source:Fields}){
 const {device,run,report}=model
 const [active,open]=useState(false),[boards,set]=useState<Listing['boards']>(),[board,pick]=useState('')
 const [shared,share]=useState(false),[clues,load]=useState<Clue[]>([]),[linked,link]=useState('')
 const [busy,wait]=useState(false)
 useEffect(()=>{
   if(!active)return
   let alive=true
   void listing(device.campaign).then(x=>{if(alive)set(x.boards.filter(b=>b.published))}).catch(()=>{if(alive){open(false);report('Murais indisponíveis.')}})
   return ()=>{alive=false}
 },[active,device.campaign,report])
 useEffect(()=>{
   load([]);link('')
   if(!board||!active)return
   let alive=true
   void readBoard({p_campaign:device.campaign,p_board:board,p_viewer:null}).then(x=>{
     if(alive)load(x.clues.filter(c=>c.visibility==='revealed'&&!c.sealed&&!c.redacted&&!c.protected&&!c.masks?.length))
   }).catch(()=>{if(alive)report('Sem acesso às pistas deste mural.')})
   return ()=>{alive=false}
 },[board,device.campaign,active,report])
 if(device.npc)return null
 if(!active)return <button className="ph-text" disabled={!model.state.signal} onClick={()=>open(true)}>Enviar ao mural</button>
 return <div className="ph-box">
   {boards?.length?<><label>Mural<select value={board} onChange={e=>pick(e.target.value)}><option value="">Escolha o mural</option>
    {boards.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
   {clues.length>0&&<label>Relacionar a<select value={linked} onChange={e=>link(e.target.value)}><option value="">Sem vínculo</option>
    {clues.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>}
   <label>Destino<select value={shared?'shared':'private'} onChange={e=>share(e.target.value==='shared')}>
    <option value="private">Caderno privado · referência</option><option value="shared">{source.contact?'Suspeitos da equipe':'Pista compartilhada'}</option>
   </select></label>
   <button disabled={!board||busy} onClick={async()=>{
     if(shared&&!confirm('Publicar uma cópia para todos no mural? A cópia permanece mesmo que o conteúdo original seja removido.'))return
     wait(true);const ok=await run('export',{board,shared,...source,linked:linked||null});wait(false)
     if(ok){report(shared?'Compartilhado com a equipe.':'Referência salva no caderno do agente.');open(false)}
   }}>Confirmar destino</button></>:<small>{boards?'Nenhum mural publicado.':'Consultando murais…'}</small>}
   <button onClick={()=>open(false)}>Cancelar</button>
 </div>
}
