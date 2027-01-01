import {useEffect,useState} from 'react'
import type {Fields,Model,Run} from '../api'
export const money=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100)
export function cents(value:string){
 const match=/^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(value.trim())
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
export const categories=['Equipamentos investigativos','Vestimentas','Eletrônicos','Ferramentas','Consumíveis','Medicamentos fictícios','Proteção','Acessórios','Especiais','Aplicativos']
export const underground=['Artefatos amaldiçoados','Sangue','Morte','Energia','Conhecimento','Medo','Informações','Rituais','Tecnologia','Serviços']
export type Product={id:string;rev:number;active:boolean;deep:boolean;title:string;description:string;category:string;seller:string;price:number;stock:number;weight:number;image?:string;install?:string;auction:boolean;deadline?:string;delay:number;top?:number;winner?:boolean;rating?:number;mine?:{quantity:number;favorite:boolean;accepted?:number;bid?:number;reply?:string;proposed?:number}}
export type Order={device:string;id:string;title:string;seller:string;cents:number;receipt:string;quantity:number;created:string;due:string;delivered?:string;refunded?:string;scam?:boolean;secret?:string;cancellation?:boolean;rating?:number}
export type Entry={at:string;cents:number;id:string;label:string}
export type Wallet={balance:number;blocked:boolean;self:boolean;reserve:number;log:Entry[];accounts:{number:string;name:string}[]}
export type Shop={balance:number;blocked:boolean;products:Product[];orders:Order[]}
