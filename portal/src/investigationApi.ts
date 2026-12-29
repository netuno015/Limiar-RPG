import { supabase } from './supabase'
import type { Board, Scope } from './muralApi'

export type EntryKind = 'journal'|'secret'|'favorite'|'thread'|'goal'|'comment'|'found'|'deduction'|'suspect'|'vote'|'reply'|'evidence'
export type Entry = {
  id:string; kind:EntryKind; revision:number; body:string; at:string; name:string; mine:boolean
  refs:string[]; target:string|null; agent:string|null; recipient:string|null; done:boolean
  choice:number; color:string|null; mime:string|null
}
export type Workspace = {
  allow_clues:boolean; common:string[]; items:Entry[]
  team:{id:string;name:string;owner:string;mine:boolean}[]
  votes:Record<string,{yes:number;no:number}>
  presentation:{target:string;token:string}|null
}
type Action = EntryKind|'complete'|'toggle'|'edit_journal'|'present'|'permission'|'publication'|'unpublish'
export type Command = {action:Action; id?:string; revision?:number; [key:string]:unknown}
type Saved = {id:string|null;inverse:Command|null;token?:string}
export type Run = (command:Command)=>Promise<boolean>
export type Tools = {board:Board;data:Workspace;run:Run;busy:boolean;choose:(id:string)=>void;scope:Scope}
export type Request = {p_campaign:string;p_board:string;p_action:Action|'read'|'download';p_data:Record<string,unknown>}
export type Response = Workspace|Saved|{content:string;mime:string}

async function request(scope:Scope,action:Request['p_action'],fields:Record<string,unknown>={}){
  if(!scope.p_board || scope.p_viewer!==null)throw new Error('mural_denied')
  const {data,error}=await supabase().rpc('mural_workspace',{
    p_campaign:scope.p_campaign,p_board:scope.p_board,p_action:action,p_data:fields,
  })
  if(error||!data)throw new Error(error?.message.startsWith('mural_')?error.message:'mural_offline')
  return data
}
export async function investigate(scope:Scope){
  const result=await request(scope,'read')
  if(!('items' in result))throw new Error('mural_offline')
  return result
}
export async function execute(scope:Scope,{action,...fields}:Command){
  const result=await request(scope,action,fields)
  if(!('inverse' in result))throw new Error('mural_offline')
  return result
}
export async function downloadPrivate(scope:Scope,item:Entry){
  const result=await request(scope,'download',{id:item.id})
  if(!('content' in result)||result.mime!==item.mime)throw new Error('mural_denied')
  const ext=new Map([['image/png','png'],['image/jpeg','jpg'],['image/webp','webp'],['application/pdf','pdf']]).get(result.mime)
  if(!ext)throw new Error('mural_file')
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.content),c=>c.charCodeAt(0))],{type:result.mime}))
  const link=document.createElement('a')
  link.href=url
  link.download='evidencia-privada.'+ext
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),10000)
}

export type Graphic = {action:'graphic';op:import('./muralApi').Action;id:string;revision:number;data:Record<string,unknown>}
type Step=Command|Graphic
export type Steps = {past:Step[];future:Step[]}
export function remember(steps:Steps,inverse:Step,direction?:keyof Steps):Steps {
  // Nunca substituir uma revisão por outra obtida em uma atualização externa.
  // Só a gravação da própria operação pode avançar a revisão do passo anterior.
  const advance=(list:Step[])=>list.map(step=>direction && step.id && step.id===inverse.id && inverse.revision
    ? {...step,revision:inverse.revision}:step)
  const append=(list:Step[])=>[...advance(list).slice(-29),inverse]
  if(direction==='past')return {past:advance(steps.past.slice(0,-1)),future:append(steps.future)}
  if(direction==='future')return {past:append(steps.past),future:advance(steps.future.slice(0,-1))}
  return {past:append(steps.past),future:[]}
}
