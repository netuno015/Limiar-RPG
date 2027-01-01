import {useEffect,useState,type ChangeEvent} from 'react'
import {allowed,attachmentBlob} from '../muralApi'
import type {FileInfo,Run} from './api'

const formats=[...allowed.document,...allowed.audio,'video/mp4','video/webm']
export async function encode(blob:Blob,name:string,narrative=false){
  const mime=blob.type.split(';')[0]!.replace('audio/x-wav','audio/wav').replace('audio/x-m4a','audio/mp4')
  if(!(formats.includes(mime)||narrative&&['image/gif','text/plain'].includes(mime))||blob.size<(mime==='text/plain'?1:12)||blob.size>4194304)throw new Error('phone_file')
  if(mime.startsWith('image/')){
    const image=new Image(),url=URL.createObjectURL(blob)
    try{image.src=url;await image.decode();if(image.naturalHeight*image.naturalWidth>24000000)throw new Error('phone_file')}
    finally{URL.revokeObjectURL(url)}
  }
  const content=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result).split(',')[1]!)
    reader.onerror=reader.onabort=()=>reject(new Error('phone_file'))
    reader.readAsDataURL(blob)
  })
  return {name:name.slice(0,96),mime,content}
}
export function Upload({run,report,camera=false,imageOnly=false,after}:{imageOnly?:boolean;run:Run;report:(s:string)=>void;camera?:boolean;after?:(id:string)=>void}){
 const [busy,set]=useState(false)
 async function send(e:ChangeEvent<HTMLInputElement>){
   const file=e.target.files?.[0];e.target.value=''
   if(!file)return
   if(imageOnly&&!allowed.photo.some(mime=>mime===file.type)){report('Escolha uma imagem JPG, PNG ou WebP.');return}
   set(true)
   try{
     const r=await run('upload',await encode(file,file.name))
     if(r){report('Arquivo salvo.');after?.(r.id)}
   }catch{report('Escolha uma mídia válida de até 4 MB. Imagens aceitam até 24 megapixels.')}
   finally{set(false)}
 }
 return <label className="ph-upload">{busy?'Enviando…':camera?'Fotografar ou importar':imageOnly?'Importar imagem':'Importar arquivo'}
   <input disabled={busy} type="file" accept={(camera||imageOnly?allowed.photo:formats).join(',')} capture={camera?'environment':undefined} onChange={send}/>
   <small>{camera||imageOnly?'JPG, PNG ou WebP':'Imagem, PDF, áudio ou vídeo'} · até 4 MB</small>
 </label>
}
export function useFile(run:Run,id?:string,retry=0,op='download'){
 const [resource,set]=useState<{id:string;src:string|null}>()
 useEffect(()=>{
   set(undefined)
   if(!id)return
   let active=true,url=''
   void run<{content:string;mime:string}>(op,{file:id},true).then(data=>{
     if(!active)return
     if(!data||![...formats,'text/plain','image/gif'].includes(data.mime))throw new Error('phone_file')
     url=URL.createObjectURL(attachmentBlob(data.content,data.mime))
     set({id,src:url})
   }).catch(()=>{if(active)set({id,src:null})})
   return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
 },[id,run,retry,op])
 return resource?.id===id?resource?.src:undefined
}
export function Media({run,file}:{run:Run;file:FileInfo}){
 const [retry,again]=useState(0)
 const src=useFile(run,file.id,retry)
 if(src===null)return <button onClick={()=>again(n=>n+1)}>Recarregar arquivo</button>
 if(!src)return <small role="status">Carregando arquivo…</small>
 return <div className="ph-media">
   {file.mime.startsWith('image/')?<a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={file.name}/></a>:
    file.mime.startsWith('video/')?<video src={src} controls playsInline/>:
    file.mime.startsWith('audio/')?<audio src={src} controls/>:file.mime==='application/pdf'?<iframe title={file.name} sandbox="" src={src}/>:null}
   <a href={src} download={'limiar.'+file.mime.split('/')[1]}>Baixar {file.name}</a>
 </div>
}
export function Attachment({run,files,id}:{run:Run;files:FileInfo[];id?:string}){
 const [open,toggle]=useState(false)
 const file=files.find(f=>f.id===id)
 if(!file)return null
 return <><button onClick={()=>toggle(!open)}>{open?'Recolher':'Abrir'} · {file.name}</button>{open&&<Media file={file} run={run}/>}</>
}
