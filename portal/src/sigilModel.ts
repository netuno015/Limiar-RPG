import type {Point} from './muralApi'

export const elements={
  blood:['Sangue','#f5394b'], death:['Morte','#09080c'], energy:['Energia','#b675ff'],
  knowledge:['Conhecimento','#f4c450'], fear:['Medo','#ffffff'],
} as const
export type Glyph=keyof typeof elements
export type Library=Record<Glyph,string[]>
export type ElementKey=Glyph|'custom'
export const modes={manual:'Manual',evidence:'Por evidências',fragments:'Por fragmentos',event:'Por evento',time:'Temporal'}
export const glyphName=(key:ElementKey)=>key==='custom'?'Personalizado':elements[key][0]
export const pieces=Array.from({length:10},(_,i)=>i)
export type Style=Point & {size:number;angle:number;opacity:number;glow:number;color:string;speed:number;effects:boolean}
export type Config=Style & {
  element:ElementKey;mode:keyof typeof modes;locked:boolean;secret:boolean
  duration:number;trigger:'cue'|'present'|'spotlight';step:number;pieces:number[];links:string[];recipients:string[]
}
export type Sigil=Style & {id:string;percent:number;art:string[];element?:ElementKey;fine:boolean;
  config?:Config;paused?:boolean;revision?:number;clock?:string}
export type Frame={sigils:(Sigil&{skip?:number})[];tickAfter:number|null;refresh?:boolean}
export const defaults:Config={element:'blood',color:elements.blood[1],x:0,y:0,size:320,angle:0,glow:45,opacity:100,speed:100,
  locked:false,secret:true,effects:false,mode:'manual',step:25,trigger:'cue',duration:60,pieces,links:[],recipients:[]}

// Somente o mestre recebe o desenho original. Os demais já recebem o recorte na ordem final.
export function visibleArt(s:Sigil){
  if(!s.config)return s.art
  return s.config.pieces.flatMap(i=>s.art.slice(i*10,i*10+10)).slice(0,s.percent)
}
