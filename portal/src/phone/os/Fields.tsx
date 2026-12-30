import type {Asset,Ref} from './model'
export function Options({dict}:{dict:Record<string,string>}){
 return <>{Object.entries(dict).map(([id,name])=><option key={id} value={id}>{name}</option>)}</>
}
export function Links({items}:{items:Ref[]}){
 return <>{items.map(i=><option key={i.id} value={i.id}>{i.title}</option>)}</>
}
export function FileSelect({name='Anexo',value,files,onChange}:{name?:string;value?:unknown;files:Asset[];onChange:(id:string|null)=>void}){
 return <label>{name}<select value={String(value||'')} onChange={e=>onChange(e.target.value||null)}><option value="">Sem mídia</option>{files.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
}
export function Num({name,value,min=0,max=100,change}:{name:string;value:number;min?:number;max?:number;change:(x:number)=>void}){
 return <label>{name}<input type="number" value={value} min={min} max={max} onChange={e=>change(Math.max(min,Math.min(max,Math.round(Number(e.target.value)))))}/></label>
}
export const toIso=(time:string)=>time?new Date(time).toISOString():null
