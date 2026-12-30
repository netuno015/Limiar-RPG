import { supabase } from './supabase'

export type Scope = {p_campaign:string; p_board:string|null; p_viewer:string|null}
export type Signal = {id:string; campaign_id:string; user_id:string; revision:string; presentation:string|null; board_id:string|null;phone_revision?:string|null}
export type Action = 'create'|'edit'|'present'|'clue'|'move'|'visibility'|'connect'|'disconnect'|'note'|'remove_note'|'arrange'|'delete'
  |'layout'|'duplicate'|'seal'|'unlock'|'uv'|'light'|'ink'|'erase'|'spotlight'
  |'record'|'ambient'|'manifest'|'dismiss'|'sigil'
export type Mutation = {p_campaign:string; p_board:string|null; p_version:number|null; p_action:Action; p_data:Record<string,unknown>}
export type Point = {x:number;y:number}
export const kinds = {note:'Anotação',photo:'Fotografia',document:'Documento',audio:'Áudio'}
export const symbols = {note:'pinned',photo:'evidence',document:'document',audio:'audio'} as const
export const states = {secret:'Secreta',revealed:'Revelada',individual:'Individual',archived:'Arquivada'}
export const stateIcons = {secret:'lock',revealed:'eye',individual:'users',archived:'archive'} as const
export type Kind = keyof typeof kinds
export type Visibility = keyof typeof states
export type UvMark = {id:string;x:number;y:number;color:string;size:number;angle:number} &
  ({kind:'text';text:string}|{kind:'stroke';width:number;points:[number,number][]})
export type Tack = {color:string;shown:boolean;anchor:boolean}
export const defaultTack:Tack = {color:'#bd384d',shown:true,anchor:true}
export type Picture = {free:boolean;size:number;angle:number;layer:number;revision:string;editable:boolean
  pin?:Tack;uvKey?:string|null;marks?:UvMark[]}
export type CaseFields={dossier?:string|null;day?:string|null;stamp?:string|null;aged?:boolean;angle?:number|null;scale?:number}
export type EventKind='photo'|'document'|'symbol'|'static'|'message'|'audio'|'night'
export type Apparition={id:string;kind:EventKind;target?:string|null;body?:string|null;strength:number;duration:number;remaining:number;recipients:string[]|null}
export type Clue = Point & CaseFields & {id:string;title:string;body:string;kind:Kind;visibility:Visibility;audience:string[];file_id:string|null;mime:string|null;image?:Picture
  fixed?:boolean;bundle?:string|null;tag?:string;layer?:number;protected?:boolean;sealed?:boolean;uv?:string;hasUV?:boolean
  masks?:Array<{start:number;text:string}>;redacted?:boolean;agent_access?:string[]}
export type Thread = {a:string;b:string;color:string;weight?:number;pattern?:'solid'|'dash'|'dot';caption?:string|null;arrow?:string|null}
export type Stroke = {id:string;points:number[][];color:string;weight:number}
export type Person = {id:string;name:string}
export type Metadata = {id:string;name:string;description:string;published:boolean;allow_notes:boolean}
export type SurfaceModel = 'normal'|'cork'|'chalk'
export type Surface = {model:SurfaceModel;revision:number}
export type Listing = {boards:(Metadata & {count:number;version?:number})[];surface:Surface}
export type Board = Metadata & {
  sigils?:import('./sigilModel').Sigil[];tickAfter?:number|null
  surface:Surface
  events?:Apparition[];ambient?:number
  agents?:Array<Person & {owner:string}>
  drawings?:Stroke[];spotlight?:{id:string;token:string}
  master:boolean; version:number|null; clues:Clue[]; threads:Thread[]; players:Person[]
  notes:{id:string;body:string;at:string;name:string;kind:'note'|'theory';mine:boolean}[]
  history:{name:string;at:string;detail:string;action:Action}[]
}
export type Save = (action:Action,data?:Record<string,unknown>)=>Promise<boolean>
export const everyone = '00000000-0000-0000-0000-000000000000'

export function message(error: unknown) {
  const code=error instanceof Error?error.message:''
  const messages:Record<string,string>={
    mural_light_limit:'Limite de tinta UV atingido. Reduza o número ou o comprimento dos traços.',
    mural_unpublished:'Publique o mural antes de transmitir a manifestação.',
    mural_surface_conflict:'Outra sessão mudou a aparência. Confira a nova seleção antes de aplicar.',
    puzzle_wait:'Muitas tentativas. Aguarde um minuto e tente novamente.',
    wrong_answer:'Senha incorreta. Confira as pistas e tente novamente.',
    position_locked:'Desbloqueie a pista ou mova o grupo inteiro.',
    mural_denied:'Você não tem acesso a este conteúdo. Confira o vínculo com a campanha e a publicação do mural.',
    mural_conflict:'Outra sessão alterou o mural. Recarregue antes de tentar novamente.',
    mural_invalid:'Confira os campos e tente novamente.',
    mural_limit:'Limite atingido. Confira o número de registros ou aguarde antes de enviar outra anotação.',
    mural_storage_limit:'A campanha atingiu o limite de 24 MB em anexos. Escolha um arquivo menor.',
    mural_private_limit:'Use até 1 MB por anexo privado e 4 MB de anexos privados por remetente na campanha.',
    mural_audience:'Escolha pelo menos um jogador que ainda pertença à campanha.',
    mural_file:'Arquivo inválido. Verifique o formato e o tamanho máximo de 4 MB.',
    mural_masked:'Oculte a pista e retire a censura antes de alterar o texto.',
    mural_offline:'Não foi possível sincronizar o mural. Verifique sua conexão e tente novamente.',
  }
  return Object.hasOwn(messages,code)?messages[code]!:'Não foi possível concluir a operação. Confira os dados e tente novamente.'
}
function failure(error:{message:string;code:string}|null):never {
  throw new Error(error && (error.message.startsWith('mural_')||['position_locked','puzzle_wait'].includes(error.message))?error.message:error?.code?.startsWith('2')?'mural_invalid':'mural_offline')
}
export async function listing(id:string) {
  const {data,error}=await supabase().rpc('mural_read',{p_campaign:id,p_board:null,p_viewer:null})
  if (error || !data || !('boards' in data)) return failure(error)
  return data
}
export async function changeSurface(campaign:string,model:SurfaceModel,revision:number) {
  const {data,error}=await supabase().rpc('mural_surface',{p_campaign:campaign,p_model:model,p_revision:revision})
  if(error||!data)return failure(error)
  return data
}
export async function readBoard(scope:Scope) {
  const {data,error}=await supabase().rpc('mural_read',scope)
  if (error || !data || !('clues' in data)) return failure(error)
  return {...data,events:data.events?.map(e=>({...e,remaining:Date.now()+e.remaining}))}
}
export async function readGlyphs(campaign:string,signal:AbortSignal){
  const {data,error}=await supabase().rpc('mural_glyphs',{p_campaign:campaign}).abortSignal(signal)
  if(error||!data)return failure(error)
  return data
}
export async function readSymbols(scope:Scope,board:Board,signal:AbortSignal){
  const p_seen=Object.fromEntries((board.sigils||[]).flatMap(s=>s.clock?[[s.clock,s.percent]]:[]))
  const {data,error}=await supabase().rpc('mural_symbols',{...scope,p_seen}).abortSignal(signal)
  if(error||!data)return failure(error)
  return data
}
export async function pulse(scope:Scope,position:Point|null,signal?:AbortSignal,observe=false){
  const request=supabase().rpc('mural_pulse',{p_campaign:scope.p_campaign,p_board:scope.p_board!,
    p_x:position?.x??null,p_y:position?.y??(observe?0:null)})
  const {error,data}=await (signal?request.abortSignal(signal):request)
  if(error||!data)return failure(error)
  return data
}
export async function readLight(scope:Scope,signal:AbortSignal) {
  const {data,error}=await supabase().rpc('mural_light',scope).abortSignal(signal)
  if(error || !data)return failure(error)
  return data
}
export async function writeBoard(campaign:string,board:Pick<Board,'id'|'version'>|null,action:Action,fields:Record<string,unknown>) {
  const {data,error}=await supabase().rpc('mural_write',{
    p_campaign:campaign,p_board:board?.id??null,p_version:board?.version??null,p_action:action,p_data:fields,
  })
  if (error || !data) return failure(error)
  if(data.ok===false)throw new Error('wrong_answer')
  return data
}

export const allowed = {
  photo:['image/png','image/jpeg','image/webp'],
  document:['image/png','image/jpeg','image/webp','application/pdf'],
  audio:['audio/mpeg','audio/wav','audio/ogg','audio/mp4','audio/webm'],
  note:[] as string[],
}
export async function attachment(kind:Kind,file:File) {
  const mime=({'audio/x-wav':'audio/wav','audio/x-m4a':'audio/mp4'} as Record<string,string>)[file.type] || file.type
  if (!allowed[kind].includes(mime) || file.size>4194304 || file.size<12) throw new Error('mural_file')
  // Confere a decodificação, mas envia o arquivo original, inclusive seu canal alfa.
  if (mime.startsWith('image/')) {
    const image = new Image()
    const url = URL.createObjectURL(file)
    try {
      image.src = url
      await image.decode()
      if (!image.naturalWidth || !image.naturalHeight) throw new Error()
    } catch { throw new Error('mural_file') }
    finally { URL.revokeObjectURL(url) }
  }
  return new Promise<{content:string;mime:string}>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve({mime,content:String(reader.result).split(',')[1]!})
    reader.onerror=reader.onabort=()=>reject(new Error('mural_file'))
    reader.readAsDataURL(file)
  })
}
export function attachmentBlob(content: string, mime: string, limit = 4194304) {
  // O Postgres pode inserir quebras de linha no Base64. Limite antes e depois
  // da decodificação e evite a lista intermediária de milhões de caracteres.
  if (content.length > 1.5 * limit) throw new Error('mural_file')
  const binary = atob(content)
  if (!binary.length || binary.length > limit) throw new Error('mural_file')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; ++i) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
export async function media(scope:Scope,clue:Clue,signal:AbortSignal) {
  const {data,error}=await supabase().rpc('mural_file',{...scope,p_clue:clue.id}).abortSignal(signal)
  const clip=clue.kind==='document'&&data&&['video/webm','video/mp4'].includes(data.mime)
  if (signal.aborted || error || !data || (!clip&&!allowed[clue.kind].includes(data.mime)) || data.mime!==clue.mime) return failure(error)
  return attachmentBlob(data.content, data.mime)
}
export const clamp=(v:number,max:number)=>Math.max(0,Math.min(max,Math.round(v)))
