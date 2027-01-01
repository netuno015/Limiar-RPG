import {useState} from 'react'
import {Num,Options} from '../os/Fields'
import {encode} from '../media'
import {toggle,type Desk} from '../os/model'
import {Art} from './ProductArt'
import {ranks,skills,type Spec,type Product,type Seller} from './common'

type Change=(patch:Partial<Product>)=>void
export function CatalogEditor({d,g,change}:{d:Desk;g:Product;change:Change}){
 const [uploading,wait]=useState(false),[npc,select]=useState('')
 const s=g.spec||{},targets=g.audience||[]
 const update=(patch:Partial<Spec>)=>change({spec:{...s,...patch}})
 function number(k:keyof Spec,name:string,max:number,min=0){
   return <Num name={name} min={min} max={max} value={Number(s[k]||0)} change={v=>update({[k]:v})}/>
 }
 function check(k:keyof Spec,name:string){
  return <label><input type="checkbox" checked={!!s[k]} onChange={e=>update({[k]:e.target.checked})}/>{name}</label>
 }
 async function upload(file?:File){
  if(!file||uploading)return
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)){d.tell('Importe uma imagem JPG, PNG ou WebP.');return}
  wait(true)
  try{
    const line=npc||d.npcs[0]?.id||(await d.run('npc',{label:'Central de vendas'}))?.id
    if(!line)return
    const r=await d.run('os_upload',{npc:line,...await encode(file,file.name)})
    if(r)change({image:r.id})
  }catch{d.tell('Imagem inválida. Use até 4 MB e 24 megapixels.')}finally{wait(false)}
 }
 return <>
  <details className="lc-admin">
   <summary>Imagem e propriedades</summary>
   {!g.image&&<Art sku={g.sku} title={g.title} element={s.element}/>}
   {d.npcs.length?<label>Linha que guarda o arquivo<select value={npc||d.npcs[0]?.id} onChange={e=>select(e.target.value)}>
     {d.npcs.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>:<small>Ao importar, será criada a linha de NPC Central de vendas para guardar a imagem.</small>}
   <label>{uploading?'Enviando…':'Importar imagem pública'}<input type="file" disabled={uploading} accept="image/png,image/jpeg,image/webp" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/></label>
   <label>Raridade<select value={s.rarity||'Comum'} onChange={e=>update({rarity:e.target.value})}>{ranks.map(k=><option key={k}>{k}</option>)}</select></label>
   <label>Elemento<select value={s.element||''} onChange={e=>update({element:e.target.value})}><option value="">Sem elemento</option>{['Sangue','Morte','Energia','Conhecimento','Medo'].map(k=><option key={k}>{k}</option>)}</select></label>
   <div className="os-fields">{number('grams','Peso em gramas',99999999)}{number('durability','Durabilidade',99999)}{number('sale','Desconto direto (%)',95)}</div>
   {check('vehicle','Enviar para a garagem')}{check('consumable','Consumível')}{check('featured','Destaque na vitrine')}
  </details>
  <details className="lc-admin">
   <summary>Efeitos na ficha e manifestações</summary>
   <label>Propriedade passiva<textarea maxLength={500} value={s.passive||''} onChange={e=>update({passive:e.target.value})}/></label>
   <label>Propriedade ativa<textarea maxLength={500} value={s.active||''} onChange={e=>update({active:e.target.value})}/></label>
   <label>Perícia favorecida<select value={s.skill||''} onChange={e=>update({skill:e.target.value})}><option value="">Nenhuma</option><Options dict={skills}/></select></label>
   {number('bonus','Bônus de perícia',99)}
   <label>Perícia prejudicada<select value={s.penaltySkill||''} onChange={e=>update({penaltySkill:e.target.value})}><option value="">Nenhuma</option><Options dict={skills}/></select></label>
   {number('penalty','Penalidade de perícia',0,-99)}
   {number('carry','Ajuste de capacidade ao equipar',999,-99)}
   {check('manual','Ativar modificadores de perícia manualmente')}
   <small>Sem ativação manual, os modificadores valem ao equipar. Os efeitos descritos em texto são narrados pelo mestre.</small>
   <label>Manifestação na entrega<select value={s.manifest||''} onChange={e=>update({manifest:e.target.value})}>
    <option value="">Nenhuma</option><Options dict={{glitch:'Interferência',clock:'Relógio anômalo',phantom:'Chamada fantasma',fault:'Falha',boot:'Reinício',notice:'Aviso'}}/></select></label>
  </details>
  <details className="lc-admin">
   <summary>Acesso, aprovação e reposição</summary>
   {check('special','Exigir aprovação para cada unidade')}{check('mystery','Ocultar produto até a entrega')}
   {number('nex','NEX mínimo para compra',100)}
   <label>Requisitos de uso<input maxLength={250} value={s.needs||''} onChange={e=>update({needs:e.target.value})}/></label>
   <small>Visível para {targets.length?targets.length+' agente(s)':'todos os agentes'}</small>
   {d.agents.map(a=><label key={a.id}><input type="checkbox" checked={targets.includes(a.id)} onChange={()=>change({audience:toggle(targets,a.id)})}/>{a.label}</label>)}
   {!!targets.length&&<button onClick={()=>change({audience:[]})}>Liberar para todos</button>}
   {!g.auction&&<>{number('hours','Reposição em horas · 0 desliga',8760)}{!!s.hours&&number('refill','Repor até o estoque de',9999)}</>}
  </details>
 </>
}
type VendorForm=Pick<Seller,'name'|'bio'|'specialty'|'reputation'>
const empty:VendorForm={name:'',specialty:'',bio:'',reputation:4}
export function Sellers({list,save}:{list:Seller[];save:(a:VendorForm)=>Promise<unknown>}){
 const [name,pick]=useState(''),[form,edit]=useState(empty)
 return <details className="lc-admin"><summary>Vendedores e reputação</summary>
   <select aria-label="Editar vendedor" value={name} onChange={e=>{pick(e.target.value);edit(list.find(s=>s.name===e.target.value)||empty)}}>
    <option value="">Novo vendedor</option>{list.map(s=><option key={s.name}>{s.name}</option>)}
   </select>
   <label>Nome do vendedor<input maxLength={48} disabled={!!name} value={form.name} onChange={e=>edit({...form,name:e.target.value})}/></label>
   <label>Especialidade<input maxLength={80} value={form.specialty} onChange={e=>edit({...form,specialty:e.target.value})}/></label>
   <label>Biografia<textarea maxLength={500} value={form.bio} onChange={e=>edit({...form,bio:e.target.value})}/></label>
   <label>Reputação inicial · {form.reputation}<input type="range" min="0" max="5" step=".1" value={form.reputation} onChange={e=>edit({...form,reputation:+e.target.value})}/></label>
   <button disabled={!form.name.trim()} onClick={async()=>{if(await save(form)){pick('');edit(empty)}}}>Salvar vendedor</button>
 </details>
}
