import {CatalogEditor,Sellers} from './CatalogEditor'
import type {Seller} from './common'
import {useState} from 'react'
import {stamp,type Fields} from '../api'
import {Num,Options,toIso} from '../os/Fields'
import {toggle,when,type Desk} from '../os/model'
import {Statement} from './Bank'
import {categories,underground,nonce,cents,money,useQuery,type Wallet,type Order,type Product} from './common'

type RecordG=Product&{secret:string;discount:number;coupon:string;scam:boolean}
type Panel={sellers:Seller[];requests:{goods:string;device:string;title:string}[];products:RecordG[];orders:Order[];apps:{title:string;id:string}[];accounts:(Wallet&{id:string;rules:{id:string;cents:number;label:string;due:string}[]})[];offers:{goods:string;device:string;note:string;proposed:number}[]}
const blank={title:'',seller:'',price:0,stock:1,deep:false,active:true,category:categories[0]!,weight:0,description:'',delay:0,auction:false,discount:0,secret:'',coupon:'',scam:false} as RecordG
export function Economy({d}:{d:Desk}){
 const [targets,pick]=useState<string[]>([]),[mode,choose]=useState('add'),[amount,type]=useState(''),[label,write]=useState(''),[days,set]=useState(1)
 const [g,edit]=useState(blank),[price,cost]=useState(''),[reply,say]=useState('')
 const {data:p,retry}=useQuery<Panel>(d.run,d.panel,'m2_admin',{id:targets[0]})
 if(!p)return <button onClick={retry}>Consultar economia</button>
 const account=p.accounts.find(a=>a.id===targets[0])
 const name=(id:string)=>d.agents.find(a=>a.id===id)?.label||'Agente desvinculado'
 const run=(op:string,fields:Fields)=>d.run('m2_'+op,{...fields,...nonce()})
 const change=(patch:Partial<RecordG>)=>edit(old=>({...old,...patch}))
 function open(item:RecordG){edit(item);cost(item.id?(item.price/100).toFixed(2):'')}
 const actions={add:'Adicionar',take:'Retirar',set:'Definir saldo inicial ou atual',income:'Depósito recorrente',expense:'Despesa recorrente'}
 const cap=(key:'stock'|'delay'|'weight'|'discount',title:string,max:number)=><Num name={title} min={0} max={max} value={g[key]} change={n=>change({[key]:n})}/>
 return <div className="os-split v2-admin">
 <section className="os-card stack">
  <h3>Limiar Bank</h3>
  {p.accounts.map(a=><label key={a.id}><input type="checkbox" checked={targets.includes(a.id)} onChange={()=>pick(toggle(targets,a.id))}/>{name(a.id)} · {money(a.balance)} {a.blocked?'· bloqueada':''} {a.self?'· edição própria':''}</label>)}
  <select aria-label="Operação financeira" value={mode} onChange={e=>choose(e.target.value)}><Options dict={actions}/></select>
  <input aria-label="Valor em reais" placeholder="Valor em R$" inputMode="decimal" value={amount} onChange={e=>type(e.target.value)}/>
  <input placeholder="Descrição da transação" value={label} onChange={e=>write(e.target.value)}/>
  {['income','expense'].includes(mode)&&<Num name="Intervalo em dias reais" min={1} max={365} value={days} change={set}/>}
  <button disabled={!targets.length||cents(amount)<(mode==='set'?0:1)} onClick={async()=>{
    if(confirm(actions[mode as keyof typeof actions]+' · '+money(cents(amount))+' por agente para '+targets.map(name).join(', ')+'?')&&await run('adjust',{mode,targets,label,cents:cents(amount),days}))type('')
  }}>Confirmar movimentação</button>
  {['block','self'].map(k=><div className="ph-row" key={k}>{[true,false].map(on=>{
    const text=k==='block'?on?'Bloquear conta':'Desbloquear conta':on?'Permitir editar saldo':'Revogar edição'
    return <button key={text} disabled={!targets.length} onClick={()=>{if(confirm(text+' para '+targets.map(name).join(', ')+'?'))void run('adjust',{mode:k,on,targets})}}>{text}</button>
  })}</div>)}
  {account&&<><b>{name(account.id)} · cofre {money(account.reserve)}</b>
    {account.rules.map(r=><button key={r.id} onClick={()=>{if(confirm('Interromper recorrência?'))void run('adjust',{mode:'stop',targets:[account.id],id:r.id})}}>Parar {r.label} · {money(r.cents)} · {stamp(r.due)}</button>)}
    <Statement log={account.log||[]}/></>}
  <h3>Pedidos e estornos</h3>
  {p.requests.map(r=><article key={r.goods+r.device}><p>{name(r.device)} · {r.title}</p>
   <div className="ph-row">{[true,false].map(on=><button key={String(on)} onClick={()=>void run('product',{command:'permit',device:r.device,id:r.goods,on})}>{on?'Autorizar uma unidade':'Recusar compra'}</button>)}</div>
  </article>)}
  {p.orders.map(o=><article key={o.id}><small>{name(o.device)} · {stamp(o.created)}</small>{o.quantity} × {o.title} · {money(o.cents)}
   {o.refunded?<small>Estornado</small>:<button onClick={()=>{if(confirm('Reembolsar e retirar a entrega correspondente?'))void run('refund',{id:o.id})}}>{o.cancellation?'Aprovar cancelamento':'Estornar'}</button>}</article>)}
 </section>
 <section className="os-card stack">
  <h3>Catálogo da campanha</h3>
  <Sellers list={p.sellers} save={v=>run('product',{command:'seller',...v})}/>
  <button onClick={async()=>{if(confirm('Restaurar anúncios, preços, efeitos, permissões e estoques dos produtos padrão? Mantém itens personalizados, leilões, aplicativos e compras. As aprovações dos itens restaurados serão reiniciadas.')&&await run('product',{command:'seed',restore:true}))open(blank)}}>Restaurar catálogo padrão</button>
  <select aria-label="Editar produto" value={g.id||''} onChange={e=>open(p.products.find(a=>a.id===e.target.value)||blank)}>
    <option value="">Novo produto</option>{p.products.map(a=><option key={a.id} value={a.id}>{a.active?'':'Inativo · '}{a.title} · {a.stock}</option>)}</select>
  <label><input type="checkbox" disabled={!!g.id} checked={g.deep} onChange={e=>change({deep:e.target.checked,category:(e.target.checked?underground:categories)[0]!,auction:false,scam:false})}/> DeepWeb</label>
  <label>Produto<input maxLength={80} value={g.title} onChange={e=>change({title:e.target.value})}/></label>
  <label>Vendedor cadastrado<select value={p.sellers.some(s=>s.name===g.seller)?g.seller:''} onChange={e=>change({seller:e.target.value})}><option value="">Definir nome livre</option>
   {p.sellers.map(s=><option key={s.name}>{s.name}</option>)}</select></label>
  <label>{g.deep?'Codinome do vendedor':'Estabelecimento'}<input maxLength={48} value={g.seller} onChange={e=>change({seller:e.target.value})}/></label>
  <select aria-label="Categoria" value={g.category} onChange={e=>change({category:e.target.value})}>{(g.deep?underground:categories).map(t=><option key={t}>{t}</option>)}</select>
  <textarea placeholder="Descrição pública" maxLength={1200} value={g.description} onChange={e=>change({description:e.target.value})}/>
  <label>Imagem pública<select value={g.image||''} onChange={e=>change({image:e.target.value||undefined})}><option value="">Sem imagem</option>{d.panel.media.filter(a=>a.mime.startsWith('image/')).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
  <CatalogEditor key={g.id||'new'} d={d} g={g} change={change}/>
  <label>Entrega<select value={g.install||''} onChange={e=>change({install:e.target.value||undefined})}><option value="">Objeto no inventário</option>{p.apps.map(a=><option key={a.id} value={a.id}>Instalar {a.title}</option>)}</select></label>
  <label>Preço em R$<input inputMode="decimal" value={price} onChange={e=>cost(e.target.value)}/></label>
  <div className="os-fields">{cap('stock','Estoque',g.auction?1:9999)}{cap('weight','Carga',999)}{cap('delay','Entrega em minutos',43200)}
   <label>Expira em<input type="datetime-local" value={when(g.deadline)} onChange={e=>change({deadline:toIso(e.target.value)||undefined})}/></label>
   {!g.auction&&<><label>Cupom<input maxLength={32} value={g.coupon} onChange={e=>change({coupon:e.target.value})}/></label>{cap('discount','Desconto (%)',95)}</>}
  </div>
  {g.deep&&<><label><input type="checkbox" checked={g.auction} onChange={e=>change({auction:e.target.checked,stock:1,spec:{...g.spec,hours:0}})}/> Leilão · vence o maior lance e o vencedor confirma no carrinho</label>
  <label><input type="checkbox" checked={g.scam} onChange={e=>change({scam:e.target.checked})}/> Golpe narrativo · cobra sem entregar o item</label></>}
  <textarea placeholder="Propriedade ou consequência revelada na entrega" maxLength={1500} value={g.secret} onChange={e=>change({secret:e.target.value})}/>
  <label><input type="checkbox" checked={g.active} onChange={e=>change({active:e.target.checked})}/> Anúncio ativo</label>
  {g.spec?.vehicle&&g.install&&<small>Selecione objeto em vez de aplicativo para enviar o veículo à garagem.</small>}
  {g.spec?.consumable&&g.spec.manual&&<small>O motor da ficha exige ativação por equipamento para itens consumíveis.</small>}
  <button disabled={!g.title.trim()||!g.seller.trim()||cents(price)<1||g.auction&&!g.deadline||!!g.spec?.vehicle&&!!g.install||!!g.spec?.hours&&!g.spec.refill||!!g.spec?.consumable&&!!g.spec.manual} onClick={async()=>{
    const {id,rev,title,seller,category,description,image,install,deep,active,stock,weight,deadline,delay,discount,coupon,auction,secret,scam,spec,audience}=g
    if(await run('product',{id,rev,title,seller,category,description,image,install,deep,active,stock,weight,deadline,delay,discount,coupon,auction,secret,scam,spec,audience,cents:cents(price)}))open(blank)
  }}>Salvar produto</button>
  {g.id&&<button onClick={async()=>{if(confirm('Retirar “'+g.title+'” da loja? Os comprovantes e as compras entregues serão preservados.')&&await run('product',{command:'remove',id:g.id,rev:g.rev}))open(blank)}}>Remover produto</button>}
  <h3>Negociações</h3><input placeholder="Resposta do vendedor" value={reply} onChange={e=>say(e.target.value)}/>
  {p.offers.map(a=><article key={a.goods+a.device}>{name(a.device)} · {p.products.find(t=>t.id===a.goods)?.title} · {money(a.proposed)}<p>{a.note}</p>
   {[true,false].map(on=><button key={String(on)} onClick={()=>void run('reply',{id:a.goods,device:a.device,on,reply:reply||(on?'Aceita':'Recusada'),cents:a.proposed})}>{on?'Aceitar':'Recusar'}</button>)}</article>)}
 </section>
 </div>
}
