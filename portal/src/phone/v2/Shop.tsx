import {useRef,useState} from 'react'
import {stamp,type Model} from '../api'
import {cents,money,nonce,skills,useQuery,type Shop as Catalog,type Product,type Order,type Seller} from './common'
import {Art,Picture} from './ProductArt'
import {Share} from '../apps/shared'
import './catalog.css'

const findText=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const fiction=(n:number)=>[4.2,4.3,4.8,4.6,4.9,4.7,4.5][n%7]!
function Price({p}:{p:Product}){
 const sale=p.auction||p.mine?.accepted?0:p.spec?.sale||0
 return <strong>{sale>0&&<del>{money(p.price)} </del>}{money(p.mine?.accepted||p.top||Math.max(1,Math.round(p.price*(100-sale)/100)))}</strong>
}
function Vendor({s,open}:{s:Seller;open?:()=>void}){
 const hue=[...s.name].reduce((n,c)=>n*13%360+c.charCodeAt(0),0)%360
 return <button className="lc-vendor" onClick={open} disabled={!open}>
   <i style={{background:'linear-gradient(135deg,hsl('+hue+' 53% 50%),#160f25)'}}>{s.name.slice(0,2).toUpperCase()}</i>
   <span>{s.name}<small>{s.specialty}</small></span>
   <small>{s.reputation?'★ '+s.reputation.toFixed(1):'Novo'}</small>
 </button>
}
function Rarity({p}:{p:Product}){
 const rarity=p.spec?.rarity||'Comum'
 return <small className="lc-rank" data-rank={rarity}>◆ {rarity}</small>
}
function Favorite({m,p}:{m:Model;p:Product}){
 return <button aria-label={'Favoritar '+p.title} aria-pressed={!!p.mine?.favorite} className="lc-fav" onClick={()=>void m.run('m2_cart',{id:p.id,deep:p.deep,favorite:!p.mine?.favorite})}>{p.mine?.favorite?'♥':'♡'}</button>
}
type Props={m:Model;p:Product}
function Controls({m,p,data,buy,busy}:{data:Catalog;buy:()=>void;busy:boolean}&Props){
 const args={id:p.id,deep:p.deep},s=p.spec||{},mine=p.mine,qty=mine?.quantity||0,ended=!!p.deadline&&Date.parse(p.deadline)<=m.now
 const can=p.stock>0&&(p.auction?ended&&p.winner:!ended)
 const cart=(quantity:number)=>void m.run('m2_cart',{...args,quantity})
 return <>
  {(s.nex||0)>data.nex?<small>Exige NEX {s.nex}% · atual {data.nex}%</small>:
   s.special&&mine?.permit!=='approved'?<button disabled={mine?.permit==='pending'} onClick={()=>void m.run('m2_request',args)}>{mine?.permit==='pending'?'Aguardando o mestre':mine?.permit==='denied'?'Recusado · solicitar novamente':'Pedir aprovação ao mestre'}</button>:
    <div className="ph-row">
     {qty>0&&<button aria-label="Diminuir quantidade" onClick={()=>cart(qty-1)}>−</button>}
     <button disabled={!can||qty>=(p.install||s.special?1:Math.min(99,p.stock))} onClick={()=>cart(qty+1)}>{qty>0?'Carrinho · '+qty+' +':can?'Adicionar ao carrinho':'Indisponível'}</button>
     {qty===0&&can&&<button className="lc-pay" disabled={data.blocked||busy} onClick={buy}>Comprar agora</button>}
    </div>}
  {qty>0&&<button onClick={()=>cart(0)}>Retirar do carrinho</button>}
 </>
}
function Detail({m,p,data,buy,busy,seller}:{data:Catalog;buy:()=>void;busy:boolean;seller:(name:string)=>void}&Props){
 const [bid,type]=useState(''),[note,set]=useState('')
 const args={id:p.id,deep:p.deep},s=p.spec||{},mine=p.mine,ended=!!p.deadline&&Date.parse(p.deadline)<=m.now
 const vendor=data.sellers.find(a=>a.name===p.seller)
 const score=p.rating||fiction(p.sku||1)
 return <article className="v2-product lc-detail">
  <Picture p={p} m={m}/>
  <div className="ph-row"><Rarity p={p}/><small>{p.category}</small><Favorite m={m} p={p}/></div>
  <h3>{p.title}</h3>
  <small className="lc-rating">★ {score.toFixed(1)} · {p.rating?'compradores da campanha':'avaliação fictícia'}</small>
  <Price p={p}/><p>{p.description}</p>
  <small>{p.stock} em estoque · {p.delay?'Entrega em '+p.delay+' min':'Entrega imediata'}</small>
  {p.promotion&&<small>Cupom LIMIAR10 · {p.promotion}% na compra imediata ou no carrinho com o código.</small>}
  <Controls {...{m,p,data,buy,busy}}/>
  {vendor&&<Vendor s={vendor} open={()=>seller(vendor.name)}/>}
  {p.deadline&&<small>{p.auction?'Leilão':'Oferta'} · {ended?'Encerrado':'Até'} {stamp(p.deadline)} {p.winner&&'· Melhor lance seu'}</small>}
  {p.deep&&<>
   <details className="lc-offer"><summary>{p.auction?'Dar lance':'Negociar com vendedor'}</summary>
    {mine?.messages?.map((r,i)=><p key={i}><small>{r.seller?p.seller:'Você'} · {stamp(r.at)} · {money(r.cents)}</small>{r.text}</p>)}
    {mine?.bid&&<small>Seu lance · {money(mine.bid)}</small>}
    {!ended&&p.stock>0&&<>
     <input aria-label="Oferta em reais" inputMode="decimal" placeholder="Oferta em R$" value={bid} onChange={e=>type(e.target.value)}/>
     {!p.auction&&<input placeholder="Mensagem ao vendedor" value={note} maxLength={280} onChange={e=>set(e.target.value)}/>}
     <button disabled={cents(bid)<=0} onClick={async()=>{if(await m.run('m2_offer',{...args,cents:cents(bid),note})){type('');set('');m.report('Oferta registrada.')}}}>Enviar oferta</button>
    </>}
   </details>
   {mine?.reply&&<p role="status">{p.seller} · {mine.reply}</p>}
  </>}
  <dl>
   <dt>Destino</dt><dd>{s.vehicle?'Garagem':p.install?'Aplicativos':'Inventário'}</dd>
   <dt>Peso</dt><dd>{s.grams==null?'Não informado':s.grams>=1000?(s.grams/1000).toLocaleString('pt-BR')+' kg':s.grams+' g'}</dd>
   <dt>Espaços</dt><dd>{s.vehicle||p.install?0:p.weight}</dd>
   <dt>Durabilidade</dt><dd>{s.durability?s.durability+' un.':'Não se aplica'}</dd>
   <dt>Elemento</dt><dd>{s.element||'—'}</dd>
   <dt>Requisitos</dt><dd>{s.nex?'NEX '+s.nex+'% · ':''}{s.needs||'Uso livre'}</dd>
   <dt>Passivo</dt><dd>{s.passive||'—'}{s.carry?' · Carga '+s.carry:''}</dd>
   <dt>Ativação</dt><dd>{s.active||(s.consumable?'Consumir na ficha':'—')}</dd>
  </dl>
  {(s.skill||s.penaltySkill)&&<small>{s.manual?'Ao ativar':'Ao equipar'}{s.skill?' · '+skills[s.skill]+' +'+s.bonus:''}{s.penaltySkill?' · '+skills[s.penaltySkill]+' '+s.penalty:''}</small>}
  {!p.rating&&<small>Relato fictício · {p.deep?'“O pacote chegou sem remetente. Guardei o lacre como prova.”':'“'+(p.sku&&p.sku%2?'Chegou a tempo da nossa missão.':'A descrição corresponde ao que recebemos.')+'”'}</small>}
 </article>
}
function Receipt({o,m,deep}:{o:Order;m:Model;deep:boolean}){
 return <article className="v2-product"><b>{o.quantity} × {o.title} · {money(o.cents)}</b><small>{o.seller} · {stamp(o.created)}</small>
 <small>{o.refunded?'Estornado':o.delivered?o.scam?'Golpe narrativo':'Entregue':'Entrega prevista · '+stamp(o.due)}</small>
 {o.secret&&<p>{o.secret}</p>}<small>Comprovante · {o.receipt}</small>
 <Share m={m} body={[o.title,money(o.cents),stamp(o.created),o.receipt,o.refunded?'Estornado':'Limiar Bank'].join(' · ')}/>
 {!o.refunded&&<><button disabled={o.cancellation} onClick={()=>{if(confirm('Solicitar cancelamento ao mestre?'))void m.run('m2_cancel',{id:o.id,deep})}}>{o.cancellation?'Aguardando mestre':'Pedir cancelamento'}</button>
 {o.delivered&&<div className="ph-row">{[1,2,3,4,5].map(n=><button aria-label={n+' estrelas'} key={n} onClick={()=>void m.run('m2_rate',{id:o.id,deep,stars:n})}>{(o.rating||0)>=n?'★':'☆'}</button>)}</div>}</>}
 </article>
}
export function Shop({m,deep=false,history=false}:{m:Model;deep?:boolean;history?:boolean}){
 const [tab,show]=useState(history?'Pedidos':'Produtos'),[q,search]=useState(''),[group,filter]=useState(''),[coupon,type]=useState(''),[busy,wait]=useState(false)
 const {data,failed,retry}=useQuery<Catalog>(m.run,m.state,'m2_shop',{deep})
 const [current,pick]=useState(''),[seller,select]=useState(''),[limit,more]=useState(12)
 const top=useRef<HTMLElement>(null)
 function focus(){requestAnimationFrame(()=>top.current?.scrollIntoView({block:'start'}))}
 function view(id=''){pick(id);focus()}
 function change(k:string,name=''){show(k);select(name);filter('');search('');more(12);view()}
 const token=useRef({key:'',...nonce()})
 if(!data)return failed?<button onClick={retry}>Consultar loja</button>:<small>Consultando catálogo…</small>
 const cart=data.products.filter(p=>p.mine?.quantity).map(p=>({id:p.id,rev:p.rev,quantity:p.mine!.quantity}))
 const item=data.products.find(p=>p.id===current)
 const vendor=data.sellers.find(s=>s.name===seller)
 const list=data.products.filter(p=>tab==='Carrinho'?p.mine?.quantity:(tab!=='Desejos'||p.mine?.favorite)&&(!seller||seller===p.seller)&&(!group||group===p.category)&&findText([p.title,p.description,p.seller,p.spec?.rarity,p.category].join(' ')).includes(findText(q.trim())))
 const promo=list.find(p=>p.spec?.featured&&p.stock>0)
 const categories=new Set(data.products.filter(p=>p.mine?.favorite).map(p=>p.category))
 const matches=list.filter(p=>categories.has(p.category)&&!p.mine?.favorite&&p.stock>0)
 const suggestions=matches.length?matches:list.filter(p=>p.stock>0&&p.id!==promo?.id).sort((a,b)=>(b.rating||fiction(b.sku||1))-(a.rating||fiction(a.sku||1)))
 async function buy(p?:Product){
   if(busy)return
   wait(true)
   try{
    const args={cart:p?[{id:p.id,rev:p.rev,quantity:1}]:cart,coupon:p?(p.promotion?'LIMIAR10':''):coupon,deep}
    const quote=await m.run<{total:number}>('m2_quote',args,true)
    if(!quote||!confirm('Pagar '+money(quote.total)+' pelo Limiar Bank? '+(deep?'Ofertas clandestinas podem ser golpes narrativos. ':'')+'Somente na campanha.'))return
    const key=JSON.stringify(args)
    if(token.current.key!==key)token.current={key,...nonce()}
    if(await m.run('m2_buy',{...args,cents:quote.total,nonce:token.current.nonce})){
     change('Pedidos');type('');token.current.key='';m.report('Compra aprovada · '+money(quote.total))
    }
   }finally{wait(false)}
 }
 return <section className="v2-shop" data-deep={deep}>
  <h3>{deep?'◈ DeepWeb / Mercado paranormal':'Limiar Store'}</h3>

  {!history&&<nav className="v2-actions">{['Produtos','Desejos','Carrinho','Pedidos','Garagem','Vendedores'].map(k=><button aria-pressed={k===tab} key={k} onClick={()=>change(k)}>{k}{k==='Carrinho'?' · '+cart.length:''}</button>)}</nav>}
  <article ref={top} className="lc-content">
   {current?<><button onClick={()=>view()}>‹ Voltar à lista</button>{item?<Detail key={item.id} p={item} m={m} data={data} busy={busy} buy={()=>void buy(item)} seller={name=>change('Produtos',name)}/>:<small>Anúncio indisponível.</small>}</>:
   tab==='Pedidos'?data.orders.length?data.orders.map(o=><Receipt key={o.id} o={o} m={m} deep={deep}/>):<small>Nenhum pedido.</small>:
   tab==='Garagem'?data.garage.length?data.garage.map(o=><article className="v2-product" key={o.id}>
    <Art sku={o.sku} title={o.title}/><b>{o.quantity} × {o.title}</b><small>{m.device.label} · {stamp(o.delivered!)} · {o.seller}</small>
    <small>Registro · {o.id}</small><strong>{money(o.cents)}</strong>
   </article>):<small>Nenhum veículo entregue por esta loja.</small>:
   tab==='Vendedores'?data.sellers.map(s=><Vendor key={s.name} s={s} open={()=>change('Produtos',s.name)}/>):
   tab==='Carrinho'?<>
    <small>Saldo · {m.state.style?.secretBalance==='yes'?'••••':money(data.balance)}</small>
    {list.map(p=><article key={p.id} className="v2-product"><button onClick={()=>view(p.id)}>{p.title}</button><Price p={p}/>
     <Controls m={m} p={p} data={data} buy={()=>void buy(p)} busy={busy}/></article>)}
    <input placeholder="Cupom de desconto" value={coupon} maxLength={32} onChange={e=>type(e.target.value)}/>
    <button className="lc-pay" disabled={data.blocked||!cart.length||busy} onClick={()=>void buy()}>{data.blocked?'Conta bloqueada':'Conferir e pagar'}</button>
   </>:<>
    {vendor&&<div className="lc-profile"><button onClick={()=>change('Vendedores')}>‹ Vendedores</button>
     <b>{vendor.name} · {vendor.specialty}</b><p>{vendor.bio}</p>
     <small>{vendor.sales} un. entregues · {vendor.reputation?'★ '+vendor.reputation:'Sem nota'}</small>
     {vendor.months?.map(t=><small key={t.period}>{t.period} · {t.sold} un.</small>)}
     <button onClick={()=>change('Produtos')}>Ver catálogo completo</button>
    </div>}
    <input type="search" aria-label="Pesquisar produtos" placeholder="Produto, raridade ou vendedor" value={q} onChange={e=>{search(e.target.value);more(12)}}/>
    <select value={group} aria-label="Categoria dos produtos" onChange={e=>{filter(e.target.value);more(12)}}><option value="">Todas as categorias</option>{[...new Set(data.products.filter(p=>!vendor||p.seller===vendor.name).map(p=>p.category))].map(k=><option key={k}>{k}</option>)}</select>
    {tab==='Produtos'&&!q&&!group&&!seller&&<>
     {promo&&<button className="lc-banner" onClick={()=>view(promo.id)}>
      <span><small>{deep?'TRANSMISSÃO PRIVADA':'OFERTA DE CAMPO'}</small><b>{promo.title}</b>
      <small>{promo.spec?.sale?promo.spec.sale+'% de desconto':promo.promotion?promo.promotion+'% com LIMIAR10':'Ver oferta'}</small></span><Picture m={m} p={promo}/></button>}
     {suggestions.length>0&&<details className="lc-picks"><summary>{matches.length?'Com base nos seus favoritos':'Recomendados da loja'}</summary>
      {suggestions.slice(0,4).map(p=><button key={p.id} onClick={()=>view(p.id)}>{p.title} · <Price p={p}/></button>)}</details>}
    </>}
    <small>{list.length} {list.length===1?'produto':'produtos'}</small>
    <div className="lc-grid">{list.slice(0,limit).map(p=><article key={p.id}>
     <button className="lc-tile" aria-label={'Detalhes de '+p.title} onClick={()=>view(p.id)}>
       {p.image?<Picture p={p} m={m}/>:<Art sku={p.sku} title={p.title} element={p.spec?.element}/>}
       <Rarity p={p}/><b>{p.title}</b><Price p={p}/><small>{!p.stock?'Esgotado':p.auction?'Leilão':p.spec?.sale?'-'+p.spec.sale+'%':p.stock+' un.'}</small>
     </button><Favorite p={p} m={m}/>
    </article>)}</div>
    {limit<list.length&&<button onClick={()=>more(limit+12)}>Ver mais produtos</button>}
   </>}
  </article>
 </section>
}
