import type {Peer,Run} from '../api'
export const kinds={profile:'Perfil de NPC',found:'Celular encontrado',folder:'Pasta',file:'Arquivo',chat:'Conversa',page:'Site fictício',post:'Publicação',news:'Notícias',weather:'Clima',mail:'E-mail',calendar:'Calendário',wallet:'Carteira digital',record:'Banco de dados',scan:'Scanner',puzzle:'Enigma do Terminal',spectrum:'Espectrograma',emf:'Detector EMF',match:'Reconhecimento facial',flash:'Lanterna',mission:'LIMIAR',assistant:'Assistente',template:'Modelo',rule:'Automação'}
export const statuses={normal:'Normal',hidden:'Oculto',protected:'Protegido',corrupt:'Corrompido',deleted:'Excluído',fragmented:'Fragmentado',confidential:'Confidencial',paranormal:'Paranormal',temporary:'Temporário',dynamic:'Dinâmico'}
export const skills={tecnologia:'Tecnologia',investigacao:'Investigação',percepcao:'Percepção',ocultismo:'Ocultismo',intuicao:'Intuição',vontade:'Vontade'}
export const apps={messages:'Mensagens',calls:'Ligações',contacts:'Contatos',gallery:'Galeria',camera:'Câmera',notes:'Notas',recorder:'Gravador',maps:'Mapas',browser:'Navegador',files:'Arquivos',calculator:'Calculadora',clock:'Relógio',store:'Loja',alerts:'Avisos',limiar:'LIMIAR'}
export const colors={blood:'#ff4b60',death:'#aea89f',energy:'#bc84ff',knowledge:'#ffd771',fear:'#f5f6ff'}
export const elements={blood:'Sangue',death:'Morte',energy:'Energia',knowledge:'Conhecimento',fear:'Medo'}
export const fx={glitch:'Glitch digital',shatter:'Tela corrompida',call:'Chamada desconhecida',message:'Mensagem impossível',invade:'Invasão paranormal',black:'Apagão',noise:'Interferência sonora',image:'Imagem intrusiva',countdown:'Contagem regressiva',clock:'Distorção temporal',app:'Aplicativo desconhecido',contact:'Contato fantasma',corrupt:'Corrupção de arquivos',type:'Escrita automática',glyph:'Símbolo paranormal',sticky:'Notificação persistente',mirror:'Reflexo paranormal',boot:'Reinicialização anormal',signal:'Perda de sinal',restore:'Restaurar tela',heartbeat:'Pulso e batimentos',spiral:'Espiral do tempo',runes:'Inscrições douradas',mist:'Névoa e silhueta',echo:'Minha voz',future:'Registro do futuro',self:'Meu próprio número',memory:'Conversa esquecida'}
export const triggers={open:'Abrir arquivo ou aplicativo',read:'Ler conversa',wrong:'Errar senha',unlock:'Desbloquear celular',recover:'Recuperar arquivo',play:'Reproduzir mídia',success:'Sucesso no teste',failure:'Falha no teste',critical:'Falha crítica',ritual:'Conjurar ritual',place:'Chegar ao local',san:'SAN abaixo de (%)',nex:'NEX a partir de (%)',death:'PV esgotados',clock:'Horário da campanha',clues:'Pistas visíveis no mural',sigil:'Progresso de símbolo (%)',npc:'Enviar mensagem ao NPC',delete:'Excluir arquivo pessoal',accept:'Aceitar missão',reject:'Recusar missão'}
export type Effect=keyof typeof fx
export type Element=keyof typeof elements
export type Step={kind:Effect;element:Element;color:string;text:string;sender:string;end:'timer'|'dismiss'|'answer';app:keyof typeof apps;file?:string|null;at:number;duration:number;speed:number;frequency:number;volume:number;chance:number;intensity:number}
export type Layer=Step&{run:string;stage:number;rev:number;elapsed:number;paused:boolean;mime?:string;art?:string[]}
export type Scene={layers:Layer[];server:string;next?:number}
export const preset=(kind:Effect='glitch',at=0):Step=>{
 const element:Element=kind==='heartbeat'?'blood':['spiral','clock','memory'].includes(kind)?'death':['runes','type','glyph'].includes(kind)?'knowledge':['mist','call','echo','mirror','self'].includes(kind)?'fear':'energy'
 return {kind,element,color:colors[element],at,text:'',sender:'',duration:10,speed:100,volume:20,intensity:60,frequency:3,chance:100,end:['call','echo'].includes(kind)?'answer':['sticky','message','contact','app'].includes(kind)?'dismiss':'timer',app:'messages'}
}
export type Kind=keyof typeof kinds
export type Msg={kind:string;sender:string;body?:string;at?:string;file?:string|null;send?:string|null;seen?:boolean;mime?:string;index?:number}
export type Story={body?:string;private?:string;tags?:string;category?:string;description?:string;status?:keyof typeof statuses;skill?:keyof typeof skills;cost?:number;trigger?:string;source?:string;messages?:Msg[];variants?:{device:string;file:string}[];parts?:string[];steps?:Step[];board?:string;favorite?:boolean;[field:string]:unknown}
export type Item={id:string;rev:number;title:string;kind:Kind;data:Story;parent?:string|null;npc?:string|null;media?:string|null;protected?:boolean;removed?:boolean;audience:string[];published:boolean;changed?:string;password?:string}
export const draft=(kind:Kind,npc?:string):Item=>({kind,npc,id:'',rev:0,title:'',data:{status:'normal'},audience:[],published:false})
export type Ref={id:string;title:string}
export type Asset={id:string;name:string;mime:string;npc:string}
export type Config={strength:number;integrity:number;activity:number;where:string;x:number;y:number;internet:string;limiar:boolean;blocked:string[]}
export const defaults:Config={strength:100,integrity:100,activity:0,where:'',x:50,y:50,internet:'full',limiar:false,blocked:[]}
export type Prefs={airplane?:boolean;quiet?:boolean;economy?:boolean;animated?:boolean;model?:string;color?:string;share?:boolean;widget?:string;folders?:Record<string,string>}
export type Show={id:string;title:string;rev:number;started?:string;ended?:string;span_ms:number;pos:number;targets:string[];intensity?:number;steps:Step[];delivery:{device:string;seen?:string;stage:number|null;dismissed:number[]}[]}
export type Panel={items:Item[];media:Asset[];boards:(Ref&{clues:Ref[];symbols:Ref[]})[];runs:Show[];templates:Pick<Item,'kind'|'title'|'data'>[];history:{id:number;label:string;at:string}[];lines:{id:string;balance:number;os:Config}[]}
export type Desk={panel:Panel;run:Run;agents:Peer[];npcs:Peer[];edit:(n:Item)=>void;save:(n:Item)=>Promise<Item|undefined>;tell:(s:string)=>void}
export type Entry=Ref&{seconds?:number;ends?:string;rev:number;kind:Kind;parent?:string;status?:keyof typeof statuses;skill?:keyof typeof skills;dt:string;protected:boolean;locked:boolean;hint?:string;tags?:string;category?:string;read?:boolean;changed:string}
export type Library={history:{at:string;body:string}[];items:Entry[];people:(Peer&{position?:{x:number;y:number;where:string}})[];config:Config;preferences:Prefs;balance:number;trades:(Ref&{seller:string;price:number;buyer?:string})[];ledger:{amount:number;label:string;at:string}[];trash:{id:string;name:string}[]}
export type Detail={data:Story;messages:Msg[];locked?:boolean;outcome?:string;note?:string;die?:number;total?:number;left?:number;partial?:string;mime?:string;thumb?:string;decision?:string;result?:string;comments:{name:string;text:string;at:string}[]}
export const toggle=(ids:string[],id:string)=>ids.includes(id)?ids.filter(k=>k!==id):[...ids,id]
export const mmss=(seconds:number)=>[Math.floor(seconds/60),Math.floor(seconds%60)].map(i=>String(i).padStart(2,'0')).join(':')
export const when=(iso:unknown)=>typeof iso==='string'&&iso?new Date(Date.parse(iso)-new Date(iso).getTimezoneOffset()*60000).toISOString().slice(0,16):''
export const unique=(s:string)=>s.split(',').map(t=>t.trim()).filter(Boolean)
