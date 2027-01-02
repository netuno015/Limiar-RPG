import {supabase} from '../supabase'
import type {Config,Prefs,Scene} from './os/model'

export type Device={id:string;label:string;number:string;npc:boolean;agent:string|null;campaign:string;campaignName:string}
export type Peer=Pick<Device,'id'|'label'|'number'|'npc'>
export type Folder={id:string;title:string;parent?:string;locked:boolean;protected:boolean}
export type ItemInfo={favorite?:boolean;album?:string;category?:string;origin?:string;markers?:number[];ink?:string;tags?:string;assets?:string[];pinned?:boolean;link?:string}
export type Book={alias?:string;description?:string;photo?:string;numbers?:string;address?:string;job?:string;organization?:string;category?:string;private?:string;favorite?:boolean;tone?:string}
export type Personal={levels?:Record<string,number>;signature?:string;webHistory?:string[];bookmarks?:string[];font?:number;icons?:number;accent?:string;lock?:string;motion?:boolean;quiet?:boolean;music?:number;ring?:number;alerts?:number;alarms?:{name:string;time:string;sound:string;days:string}[];zones?:{name:string;offset:number}[]}
export type Policy={apps?: Record<string,{mode:string;name?:string;icon?:string}>;base?:string;virtual?:string;speed?:number}
export type Meeting={id:string;host:string;active:string[];signals:Record<string,string>;ends:string}
export type FileInfo={size?:number;folder?:string;info?:ItemInfo;opened?:string;id:string;name:string;mime:string;created:string;own:boolean}
export type Content={id:string;title:string;kind:'app'|'map'|'page';body:string;file_id?:string}
export type Contact={details?:Book;label:string;peer:string;blocked:boolean}
export type Room={discarded?:boolean;prefs?:{pinned?:boolean;archive?:boolean;mute?:boolean;wall?:string};owner?:boolean;id:string;peers:string[];title?:string;grouped:boolean;typing?:string;unread:number;pending:boolean;latest?:string}
export type Message={once?:boolean;viewed?:boolean;quote?:string;details?:{corrupt?:boolean;edited?:boolean;forward?:boolean;deleted?:boolean;voicemail?:boolean;location?:string};reactions?:string[];id:string;sender:string;body:string;file_id?:string;sent:string;vanish?:string;seen:number;delivered:number}
export type Note={info?:ItemInfo;mine?:boolean;writers?:string[];vault?:string;id:string;body:string;folder:string;revision:number;changed:string}
export type EventKind=keyof typeof effects
export const effects={glitch:'Distorção de sinal',noise:'Ruído de estática',corrupt:'Mensagens corrompidas',
  phantom:'Ligação fantasma',wall:'Papel de parede alterado',notice:'Aviso sem remetente',app:'Aplicativo misterioso',
  file:'Arquivo desconhecido',clock:'Tempo anômalo',boot:'Reinício',fault:'Falha nos aplicativos',vanish:'Mensagem efêmera'}
export type Manifest={id:string;device:string;kind:EventKind;body:string;starts:string;ends:string;intensity:number;frequency:number;file_id?:string;seen:boolean}
export type Line={id:string;peer?:string;outgoing:boolean;answered?:string;deadline:string;sdp?:string;created:string;ended?:string}
export type Settings={wall?:string;wallFile?:string;theme?:string;icons?:string;tone?:string;quiet?:boolean;still?:boolean
  alarm?:string;timer?:number;elapsed?:number;watch?:number}
export type CampaignClock={time:string;server:string;enabled:boolean;paused:boolean;revision:number;received:number}
export type Base={campaignClock?:CampaignClock;paid?:string[];fin?:string;anonymous?:boolean;style?:Record<string,string>;special?:boolean;lockLabel?:string;locked?:boolean;notice?:boolean;signal:boolean;battery:number;suspended:boolean;pinned:boolean;offset:number;server:string}
export type State=Base & {policy?:Policy;personal?:Personal;meeting?:Meeting;folders?:Folder[];alerts?:{id:string;title:string;category:string;delivery:string}[];config?:Config;preferences?:Prefs;scene?:Scene;settings:Settings;notes:Note[];contacts:Contact[];files:FileInfo[];apps:Content[];installed:string[];
  rooms:Room[];people:Peer[];events:Manifest[];calls:Line[];live?:Line;next?:string;
  evidence:{id:string;board:string;shared:boolean;source:string;found:string;description:string}[]}
export type Management={campaignClock?:CampaignClock;phones:(Peer&Base)[];files:FileInfo[];apps:Content[];events:Manifest[];
  scheduled:{id:string;body:string;sender:string;sent:string}[]}
export type Fields=Record<string,unknown>
export type Request={p_campaign:string|null;p_device:string|null;p_action:string;p_data:Fields}
type Receipt={id:string;ticket?:string}
export type Run=<T=Receipt>(op:string,fields?:Fields,quiet?:boolean)=>Promise<T|undefined>
export type Model={recording?:(active:boolean)=>void;launch:(id:string,value?:string)=>void;context?:string;conference:(ids:string[])=>void;device:Device;state:State;run:Run;now:number;time:Date;name:(id?:string)=>string;report:(s:string)=>void;
 refresh:()=>void;dial:(peer:string,anonymous:boolean)=>void;back:()=>void}
export const stamp=(value:string|number)=>new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
export const hm=(d:Date)=>d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'})
export function peerName(state:State,id?:string){
  return state.contacts.find(c=>c.peer===id)?.label||state.people.find(p=>p.id===id)?.label||'Número desconhecido'
}
export const problems:Record<string,string>={
  clock_conflict:'O horário mudou em outro painel. Confira a hora atual antes de tentar novamente.',
  clock_invalid:'Confira o horário e o intervalo de minutos.',
  shop_nex:'NEX insuficiente para esta compra.',shop_approval:'Solicite autorização do mestre para comprar uma unidade.',
  phone_denied:'Acesso negado. Confira o vínculo, o destinatário e os bloqueios.',
  phone_conflict:'O conteúdo mudou em outra sessão. Reabra para conferir a versão atual.',
  bank_locked:'Conta bloqueada pelo mestre.',bag_full:'Espaço insuficiente no inventário. Confira peso e reservas.',coupon_invalid:'Cupom inválido para este carrinho.',
  challenge_time:'Tempo esgotado ou desafio ainda não iniciado.',refund_changed:'O item entregue foi alterado. Confira a ficha com o proprietário antes de estornar.',
  os_locked:'Faltam pistas ou fragmentos para abrir este item.',os_funds:'Recursos insuficientes para confirmar.',
  mural_invalid:'Confira os limites dos campos.',
  phone_file:'Formato de mídia inválido ou maior que 4 MB.',
  phone_limit:'Limite atingido. Confira o armazenamento ou aguarde antes de tentar novamente.',
  phone_offline:'Sem sinal na campanha.',phone_locked:'Aparelho bloqueado.',phone_used:'Arquivo em uso em uma conversa, evento ou publicação.',
  phone_number:'Número não encontrado nesta campanha.',phone_busy:'Uma das linhas já está ocupada.',
  phone_pin:'PIN incorreto.',phone_retry:'Muitas tentativas. Aguarde um minuto.',
  mural_denied:'O mural precisa estar publicado e permitir esse tipo de contribuição.',
  mural_limit:'Limite de contribuições do mural atingido.',mural_storage_limit:'O mural não tem espaço para este arquivo.',
  phone_invalid:'Confira os campos e o tamanho dos arquivos.',network:'Sem conexão. Tentando reconectar…',
}
export function reason(e:unknown){
  const code=e instanceof Error?e.message:''
  return Object.hasOwn(problems,code)?problems[code]!:'Não foi possível concluir a ação no celular.'
}
const appSession=globalThis.crypto?.randomUUID?.()
export async function call<T=Receipt>(campaign:string|null,id:string|null,op:string,data:Fields={},signal?:AbortSignal){
  const rpc=supabase().rpc('handset',{p_campaign:campaign,p_device:id,p_action:op,p_data:{...data,sid:appSession}})
  const res=await(signal?rpc.abortSignal(signal):rpc)
  if(res.error||!res.data)throw new Error(res.status===0||res.status>=500?'network':res.error?.message)
  if(typeof res.data.error==='string')throw new Error(res.data.error)
  const clock=res.data.campaignClock as CampaignClock|undefined
  if(clock)clock.received=performance.now()
  return res.data as T
}
export const focusPhone=(id='')=>window.dispatchEvent(new CustomEvent('limiar-device',{detail:id}))
