import {supabase} from '../supabase'
export type Data=Record<string,unknown>
export type Agent={id:string;name:string;own:boolean;editable:boolean;weapons:{id:string;name:string}[]}
export type Rules={session:string;critical:number;zeroLow:boolean;auto1:boolean;auto20:boolean;sanity:string;multiplier:number;order:string;rounding:string}
export type Group={values:number[];kept:number[];faces:number;sign:number}
export type Roll={expression:string;rows:{fixed:number;total:number;natural?:number;groups:Group[]}[];winner:number;low:boolean;final:number;detail?:{label:string;value:number}[]}
export type Card=Roll & {id:string;mine:boolean;agent:string;actor:string;player:string;at:string;kind:string;session:string;scope:string;title:string;request?:string;story?:string;message?:string
 dt:number|null;hidden:boolean;attr?:string;score:number;critical:boolean;threshold?:number;fumble:boolean;success:boolean|null;bonus:number;minutes:number;rules?:Rules
 parts?:{amount:number;type:string;roll?:Roll}[];amount?:number;changes?:{agent:string;from:number;to:number;at:string;detail:{type:string;raw:number;applied:number}[]}[]}
export type Pending={id:string;agent:string;actor:string;title:string;skill:string;dt:number|null;hidden:boolean}
export type Page={actors?:Record<string,string>;cards:Card[];stats?:{total:number;crit:number;failed:number;average:number;min:number;maxDamage:number;dice:number;success:number}}
export type ChatPage={cards:Card[];asOf:string}
export type State=ChatPage & {pending:Pending[];master:boolean;rules:Rules;agents:Agent[]
 skills:Record<string,{name:string;attr:string}>;effects:{agent:string;skill:string;bonus:number;expires:string}[]}
export type Preset={source?:'blood';cost?:number;locked?:boolean;committed?:(final?:number)=>void;agent?:string;kind?:string;title?:string;formula?:string;skill?:string;attr?:string;weapon?:string;mode?:string;dt?:number;type?:string;include?:boolean;bonus?:number;story?:string;request?:string;hidden?:boolean}
export type Send=(op:string,data:Data)=>Promise<boolean>
export const scopes:Record<string,string>={all:'Mesa inteira',secret:'Eu e o mestre',gm:'Só o mestre',private:'Só eu'}
export const damageTypes:Record<string,string>={generic:'Genérico',balistico:'Balístico',corte:'Corte',impacto:'Impacto',perfuracao:'Perfuração',fogo:'Fogo',frio:'Frio',eletricidade:'Eletricidade',quimico:'Químico',mental:'Mental',sangue:'Sangue',morte:'Morte',energia:'Energia',conhecimento:'Conhecimento',medo:'Medo',custom:'Personalizado'}
export const kinds:Record<string,string>={free:'Expressão',skill:'Perícia',attribute:'Atributo',attack:'Ataque',damage:'Dano',heal:'Cura',sanity:'Sanidade'}
const errors:Record<string,string>={
 dice_cutoff:'Atualize o chat e abra a confirmação novamente.',
 dice_session_changed:'A sessão mudou. Feche esta janela e confira a sessão atual antes de limpar.',
 dice_scope:'Uma resposta deve ser visível ao mestre.',dice_denied:'Você não tem acesso a esta ação.',dice_agent:'Selecione um agente ativo desta campanha.',dice_invalid:'Confira o comando e os campos. Exemplo de rolagem válida — 3#d20+5.',
 dice_limit:'Use até 100 dados de 2 a 1000 faces, 16 termos e ajuste de até 10.000.',dice_skill:'Confira a perícia e o atributo selecionados.',
 dice_untrained:'Esta perícia requer treinamento.',dice_repeat:'Você ainda não fez uma rolagem nesta campanha.',dice_rate:'Aguarde alguns segundos entre os envios.',
 dice_weapon:'Confira os dados da arma na ficha.',dice_answered:'Esse agente já respondeu ao teste.',dice_target:'Confira os alvos e a validade do pedido.',
 dice_consent:'É preciso ter permissão de edição para alterar os PV.',dice_hp:'Confira os PV atuais e máximos na ficha antes de aplicar.'
}
export async function rpc<T>(campaign:string,op:string,data:Data={}):Promise<T>{
 const res=await supabase().rpc('campaign_dice',{p_id:campaign,p_action:op,p_data:data})
 if(res.error)throw new Error(errors[res.error.message]||(!res.status?'Conexão interrompida. Tente novamente.':'Não foi possível concluir. Confira os campos e atualize a mesa.'))
 return res.data as T
}
export function openDice(preset:Preset){
 return !window.dispatchEvent(new CustomEvent('limiar-roll',{detail:preset,cancelable:true}))
}
export const signed=(n:number)=>n<0?'− '+Math.abs(n):'+ '+n
export const help=[
 ['/r · /roll','3#d20+5 repete o teste três vezes. 3d20+5 soma os dados e aplica o bônus uma vez.'],
 ['kh · kl','4d6kh3 mantém os três maiores. 2d20kl1 mantém o menor.'],
 ['/secret · /gm · /private','Resultado para você e o mestre, só o mestre ou só você. Exemplo — /secret 4#d20+10.'],
 ['/initiative · /sanity','Iniciativa e resistência de sanidade da ficha selecionada.'],
 ['/attack','Usa a primeira arma do agente ou Luta. Aceita o nome da arma ou uma expressão.'],
 ['/damage · /heal','/damage 2d6+4 fogo ou /heal 2d8+2. O mestre confirma a alteração de PV.'],
 ['/repeat · /help','Repete seu último teste com novos dados ou abre este guia.'],
]
export function command(text:string,agent?:Agent):{op:string;data:Data}{
 const message=text.trim(),m=message.match(/^\/(\S+)\s*(.*)$/s)
 const op=m?.[1]?.toLowerCase(),formula=m?m[2]!.trim():message
 const roll=(data:Data)=>({op:'roll',data:{kind:'free',...data}})
 const looks=/^(?:\d+\s*#\s*)?[+-]?\s*\d*\s*d\s*\d/i.test(formula)
 if(!m)return looks&&/^[0-9dkhl#+\s-]+$/i.test(formula)?roll({formula}):{op:'chat',data:{message}}
 if(op==='repeat'||op==='help')return {op,data:{}}
 if(op==='initiative')return roll({kind:'skill',skill:'iniciativa'})
 if(op==='sanity')return roll({kind:'sanity'})
 if(op==='attack'&&!looks){
   const w=formula?agent?.weapons.find(a=>a.name.toLowerCase()===formula.toLowerCase()):agent?.weapons[0]
   if(formula&&!w)throw Error('Arma não encontrada no agente selecionado.')
   return roll({kind:'attack',weapon:w?.id,mode:'test'})
 }
 if(op==='damage'||op==='heal'){
   const type=formula.match(/\s+([a-zà-ú]+)$/i)?.[1]
   const key=Object.keys(damageTypes).find(k=>k===type?.toLowerCase()||damageTypes[k]!.toLowerCase()===type?.toLowerCase())
   return roll({kind:op,type:key||type||'generic',formula:type?formula.slice(0,-type.length).trim():formula})
 }
 if(['r','roll','secret','gm','private','attack'].includes(op!))
   return roll({formula,...(op==='attack'?{title:'Ataque manual'}:{}),...(['secret','gm','private'].includes(op!)?{scope:op}:{})})
 throw Error('Comando desconhecido. Use /help para consultar o guia.')
}
