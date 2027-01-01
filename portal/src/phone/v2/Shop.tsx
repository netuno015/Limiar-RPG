import {useRef,useState} from 'react'
import {stamp,type Model} from '../api'
import {AssetView} from '../os/Media'
import {cents,money,nonce,useQuery,type Shop as Catalog,type Product,type Order} from './common'
import {Share} from '../apps/shared'

function Goods({m,p}:{m:Model;p:Product}){
 const [bid,type]=useState(''),[note,set]=useState(''),[open,expand]=useState(false)
 const args={id:p.id,deep:p.deep},mine=p.mine,qty=mine?.quantity||0,ended=!!p.deadline&&Date.parse(p.deadline)<=m.now
 const can=p.stock>0&&(p.auction?ended&&p.winner:!ended)
 const cart=(quantity:number)=>void m.run('m2_cart',{...args,quantity})
 return <article className="v2-product">
  <div className="ph-row"><small>{p.category} · {p.seller} {p.rating?'★ '+p.rating:''}</small>
   <button aria-label={'Favoritar '+p.title} aria-pressed={!!mine?.favorite} onClick={()=>void m.run('m2_cart',{...args,favorite:!mine?.favorite})}>{mine?.favorite?'★':'☆'}</button></div>
  <b>{p.title}</b><p>{p.description}</p>
  {p.image&&<><button onClick={()=>expand(!open)}>{open?'Fechar imagem':'Ver imagem'}</button>{open&&<AssetView run={m.run} op="m2_image" args={args} title={p.title}/>}</>}
  <div className="ph-row"><strong>{money(mine?.accepted||p.top||p.price)}</strong><small>{p.stock} un. · {p.install?'Aplicativo':p.weight+' carga'} · {p.delay?p.delay+' min':'Imediato'}</small></div>
  {p.deadline&&<small>{p.auction?'Leilão':'Oferta'} · {ended?'Encerrado':'Até'} {stamp(p.deadline)} {p.winner&&'· Melhor lance seu'}</small>}
  {p.deep&&<>{mine?.reply&&<p role="status">{p.seller} · {mine.reply}</p>}{!ended&&p.stock>0&&<details><summary>{p.auction?'Dar lance':'Negociar com vendedor'}</summary>
   <small>{mine?.bid||mine?.proposed?'Sua oferta · '+money(mine.bid||mine.proposed||0):'O pagamento exige confirmação no carrinho.'}</small>
   <input aria-label="Oferta em reais" inputMode="decimal" value={bid} onChange={e=>type(e.target.value)}/>
   {!p.auction&&<input placeholder="Mensagem ao vendedor" value={note} maxLength={280} onChange={e=>set(e.target.value)}/>}
   <button disabled={cents(bid)<=0} onClick={async()=>{if(await m.run('m2_offer',{...args,cents:cents(bid),note})){type('');set('');m.report('Oferta registrada.')}}}>Enviar oferta</button>
  </details>}</>}
  <div className="ph-row">{qty>0&&<button onClick={()=>cart(qty-1)}>−</button>}
   <button disabled={!can||qty>=(p.install?1:Math.min(99,p.stock))} onClick={()=>cart(qty+1)}>{qty>0?'Carrinho · '+qty+' +':can?'Adicionar ao carrinho':'Indisponível'}</button>
   {qty>0&&<button onClick={()=>cart(0)}>Retirar</button>}</div>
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
 const token=useRef({key:'',...nonce()})
 if(!data)return failed?<button onClick={retry}>Consultar loja</button>:<small>Consultando catálogo…</small>
 const cart=data.products.filter(p=>p.mine?.quantity).map(p=>({id:p.id,rev:p.rev,quantity:p.mine!.quantity}))
 const list=data.products.filter(p=>tab==='Carrinho'?p.mine?.quantity:(tab!=='Desejos'||p.mine?.favorite)&&(!group||group===p.category)&&[p.title,p.description,p.seller].join(' ').toLowerCase().includes(q.toLowerCase()))
 async function buy(){
   if(busy)return
   wait(true)
   try{
    const args={cart,coupon,deep}
    const quote=await m.run<{total:number}>('m2_quote',args,true)
    if(!quote||!confirm('Pagar '+money(quote.total)+' pelo Limiar Bank? '+(deep?'Ofertas clandestinas podem ser golpes narrativos. ':'')+'Somente na campanha.'))return
    const key=JSON.stringify(args)
    if(token.current.key!==key)token.current={key,...nonce()}
    if(await m.run('m2_buy',{...args,cents:quote.total,nonce:token.current.nonce})){
     show('Pedidos');type('');token.current.key='';m.report('Compra aprovada · '+money(quote.total))
    }
   }finally{wait(false)}
 }
 return <section className="v2-shop" data-deep={deep}>
  <h3>{deep?'◈ DeepWeb / Mercado paranormal':'Limiar Store'}</h3>
  {!history&&<><div className="v2-actions">{['Produtos','Desejos','Carrinho','Pedidos'].map(k=><button aria-pressed={k===tab} key={k} onClick={()=>show(k)}>{k}{k==='Carrinho'?' · '+cart.length:''}</button>)}</div>
   {['Produtos','Desejos'].includes(tab)&&<><input type="search" aria-label="Pesquisar produtos" placeholder="Buscar produto ou vendedor" value={q} onChange={e=>search(e.target.value)}/>
    <select value={group} aria-label="Categoria dos produtos" onChange={e=>filter(e.target.value)}><option value="">Todas as categorias</option>{[...new Set(data.products.map(p=>p.category))].map(k=><option key={k}>{k}</option>)}</select></>}
   {tab==='Carrinho'&&<><small>Saldo · {m.state.style?.secretBalance==='yes'?'••••':money(data.balance)}</small>
    <input placeholder="Cupom de desconto" value={coupon} maxLength={32} onChange={e=>type(e.target.value)}/>
    <button disabled={data.blocked||!cart.length||busy} onClick={()=>void buy()}>{data.blocked?'Conta bloqueada':'Conferir e pagar'}</button></>}
  </>}
  {tab==='Pedidos'?data.orders.length?data.orders.map(o=><Receipt key={o.id} o={o} m={m} deep={deep}/>):<small>Nenhum pedido.</small>:
    list.length?list.map(p=><Goods key={p.id} p={p} m={m}/>):<small>Nenhum produto nesta seleção.</small>}
 </section>
}
