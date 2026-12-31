import {useEffect,useState} from 'react'
import type {Fields,Model,Personal} from '../api'
import {AssetView} from '../os/Media'
import {toggle} from '../os/model'
export type RecordItem={id:string;mine:boolean;owner?:string;sender:string;title:string;body:string;category:string;at:string;audience?:string[];file?:string;fileId?:string;balance:number;settled?:string;revision:number;data:Record<string,string>;flags:Record<string,string>}
export type DeviceProps={m:Model}
export function useRecords(m:Model,types:string){
 const [items,put]=useState<RecordItem[]>([]),[loading,wait]=useState(true)
 useEffect(()=>{
   let alive=true
   void m.run<{items:RecordItem[]}>('app_list',{types:types.split(' ')},true).then(r=>{if(alive){put(r?.items||[]);wait(false)}})
   return ()=>{alive=false}
 },[m.state,m.run,types])
 const save=(category:string,title:string,body:string,data:Fields={},extra:Fields={})=>m.run('app_save',{nonce:crypto.randomUUID(),category,title,body,data,...extra})
 const flag=(a:RecordItem,info:Fields)=>m.run('app_flag',{id:a.id,data:{...a.flags,...info}})
 const remove=(a:RecordItem)=>{if(confirm('Excluir “'+a.title+'”?'))void(a.mine?m.run('app_delete',{id:a.id,revision:a.revision}):flag(a,{removed:true}))}
 return {items,loading,save,flag,remove}
}
export const setPrefs=(m:Model,data:Personal)=>m.run('app_prefs',{data:{...m.state.personal,...data}})
export function People({m,ids,set}:{m:Model;ids:string[];set:(ids:string[])=>void}){
 return <details><summary>Participantes · {ids.length}</summary>{m.state.people.map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} onChange={()=>set(toggle(ids,p.id))}/>{m.name(p.id)}</label>)}</details>
}
export function Attach({m,file,set}:{m:Model;file:string;set:(v:string)=>void}){
 return <select aria-label="Escolher arquivo pessoal" value={file} onChange={e=>set(e.target.value)}><option value="">Sem arquivo</option>{m.state.files.filter(f=>f.own).map(f=><option value={f.id} key={f.id}>{f.name}</option>)}</select>
}
export function Share({m,body,file,title}:{m:Model;body:string;file?:string;title?:string}){
 const [id,choose]=useState(''),[busy,wait]=useState(false)
 async function share(){
   wait(true)
   try{
    const room=await m.run('room',{peers:[id]},true)
    if(!room)return
    let attachment=file
    if(file&&!m.state.files.some(f=>f.id===file&&f.own)){
      attachment=(await m.run('app_copy',{file}))?.id
      if(!attachment)return
    }
    if(await m.run('send',{room:room.id,nonce:crypto.randomUUID(),body:body.slice(0,2000),file:attachment,details:{forward:true}})){choose('');m.report('Encaminhado.')}
   }finally{wait(false)}
 }
 return <details><summary>{title||'Compartilhar'}</summary><select aria-label="Compartilhar com" value={id} onChange={e=>choose(e.target.value)}><option value="">Escolha uma linha</option>{m.state.people.map(p=><option key={p.id} value={p.id}>{m.name(p.id)}</option>)}</select>
 <button type="button" disabled={!id||busy} onClick={()=>void share()}>Encaminhar</button></details>
}
export function ImportFile({m,item:a}:{m:Model;item:RecordItem}){
 const [open,show]=useState(false)
 if(!a.file)return null
 return <><button aria-expanded={open} onClick={()=>show(!open)}>{open?'Fechar anexo':'Abrir anexo'} · {a.file}</button>
 {open&&<AssetView run={m.run} op="app_attachment" args={{id:a.id}} title={a.file}/>}
 <button onClick={async()=>{const r=await m.run('app_copy',{record:a.id});if(r)m.launch('files',r.id)}}>Salvar em Arquivos · {a.file}</button></>
}
export function FolderSelect({m,value,set}:{m:Model;value:string;set:(v:string)=>void}){
 return <select aria-label="Pasta de destino" value={value} onChange={e=>set(e.target.value)}><option value="">Raiz</option>{m.state.folders?.filter(t=>!t.locked).map(t=><option key={t.id} value={t.id}>{t.title}{t.protected?' · protegida':''}</option>)}</select>
}
export function Gate({m,id}:{m:Model;id:string}){
 const [code,key]=useState('')
 return <div className="ph-row"><input type="password" placeholder="Senha da pasta" maxLength={64} value={code} onChange={e=>key(e.target.value)}/><button disabled={!code} onClick={async()=>{await m.run('app_unlock',{folder:id,code});key('')}}>Abrir pasta</button></div>
}
