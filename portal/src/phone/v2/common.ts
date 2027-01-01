import {useEffect,useState} from 'react'
import type {Fields,Model,Run} from '../api'
export const money=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100)
export function cents(value:string){
 const match=/^(\d{1,9})(?:[,.](\d{1,2}))?$/.exec(value.trim())
 return match?Number(match[1])*100+Number((match[2]||'').padEnd(2,'0')):-1
}
export const style=(m:Model,patch:Record<string,string>)=>m.run('m2_style',{patch})
export const nonce=()=>({nonce:crypto.randomUUID()})
export function dataOf<T>(s:string|undefined,initial:T,guard:(x:T)=>boolean){
 try{const a=JSON.parse(s||'');return guard(a)?a as T:initial}catch{return initial}
}
export function useQuery<T>(run:Run,revision:unknown,op:string,args:Fields={}){
 const [data,set]=useState<T>(),[failed,error]=useState(false),[sequence,reload]=useState(0)
 const key=JSON.stringify(args)
 useEffect(()=>{
   let active=true
   void run<T>(op,JSON.parse(key),true).then(r=>{if(active){set(r);error(!r)}})
   return ()=>{active=false}
 },[run,revision,key,op,sequence])
 return {data,failed,retry:()=>reload(n=>n+1)}
}
export const categories=['Vestimentas e acessórios','Utilidades e sobrevivência','Alimentos e bebidas','Luxo','Veículos','Equipamentos investigativos','Vestimentas','Eletrônicos','Ferramentas','Consumíveis','Medicamentos fictícios','Proteção','Acessórios','Especiais','Aplicativos']
export const underground=['Artefatos amaldiçoados','Sangue','Morte','Energia','Conhecimento','Medo','Informações','Rituais','Tecnologia','Serviços']
export const ranks=['Comum','Incomum','Raro','Épico','Lendário','Mítico','Amaldiçoado','Desconhecido']
export const skills:Record<string,string>={acrobacia:'Acrobacia',adestramento:'Adestramento',artes:'Artes',atletismo:'Atletismo',atualidades:'Atualidades',ciencias:'Ciências',crime:'Crime',diplomacia:'Diplomacia',enganacao:'Enganação',fortitude:'Fortitude',furtividade:'Furtividade',iniciativa:'Iniciativa',intimidacao:'Intimidação',intuicao:'Intuição',investigacao:'Investigação',luta:'Luta',medicina:'Medicina',ocultismo:'Ocultismo',percepcao:'Percepção',pilotagem:'Pilotagem',pontaria:'Pontaria',profissao:'Profissão',reflexos:'Reflexos',religiao:'Religião',sobrevivencia:'Sobrevivência',tatica:'Tática',tecnologia:'Tecnologia',vontade:'Vontade'}
export type Spec={rarity?:string;grams?:number;durability?:number;active?:string;passive?:string;needs?:string;element?:string;skill?:string;bonus?:number;penaltySkill?:string;penalty?:number;manual?:boolean;carry?:number;vehicle?:boolean;consumable?:boolean;special?:boolean;mystery?:boolean;nex?:number;manifest?:string;hours?:number;refill?:number;sale?:number;featured?:boolean}
export type Seller={name:string;bio:string;specialty:string;reputation?:number;sales:number;months?:{period:string;sold:number}[]}
export type Product={sku?:number;promotion?:number;spec?:Spec;audience?:string[];id:string;rev:number;active:boolean;deep:boolean;title:string;description:string;category:string;seller:string;price:number;stock:number;weight:number;image?:string;install?:string;auction:boolean;deadline?:string;delay:number;top?:number;winner?:boolean;rating?:number;mine?:{permit?:string;messages?:{at:string;seller:boolean;text:string;cents:number}[];quantity:number;favorite:boolean;accepted?:number;bid?:number;reply?:string;proposed?:number}}
export type Order={sku?:number;spec?:Spec;device:string;id:string;title:string;seller:string;cents:number;receipt:string;quantity:number;created:string;due:string;delivered?:string;refunded?:string;scam?:boolean;secret?:string;cancellation?:boolean;rating?:number}
export type Entry={at:string;cents:number;id:string;label:string}
export type Wallet={balance:number;blocked:boolean;self:boolean;reserve:number;log:Entry[];accounts:{number:string;name:string}[]}
export type Shop={sellers:Seller[];nex:number;garage:Order[];balance:number;blocked:boolean;products:Product[];orders:Order[]}
