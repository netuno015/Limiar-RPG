import {useRef,useState} from 'react'
import {stamp,type Model} from '../api'
import {Share} from '../apps/shared'
import {ServiceMenu} from '../apps/Services'
import {cents,money,nonce,style,useQuery,type Wallet,type Entry} from './common'
import {Shop} from './Shop'

export function Statement({log,m,hidden=false}:{log:Entry[];m?:Model;hidden?:boolean}){
 const top=Math.max(1,...log.map(x=>Math.abs(x.cents)))
 return <>
  <div className="v2-bars" aria-label="Últimas movimentações, da mais antiga para a mais nova">
    {!hidden&&log.slice(0,18).reverse().map(x=><i key={x.id} title={x.label+' · '+money(x.cents)} data-out={x.cents<0} style={{height:Math.max(5,Math.abs(x.cents)*92/top)+'%'}}/>)}
  </div>
  {!log.length&&<small>Nenhuma movimentação.</small>}
  {log.map(x=><details className="v2-receipt" key={x.id}><summary>{x.label} <strong data-out={x.cents<0}>{hidden?'••••':money(x.cents)}</strong></summary>
   <small>{stamp(x.at)} · {x.id}</small>
   {m&&!hidden&&<Share m={m} title="Compartilhar comprovante" body={['Limiar Bank · fictício',m.device.number,x.label,money(x.cents),stamp(x.at),x.id].join('\n')}/>}
  </details>)}
 </>
}

export function Bank({m}:{m:Model}){
 const {data:w,failed,retry}=useQuery<Wallet>(m.run,m.state,'m2_wallet')
 const [tab,show]=useState('Extrato'),[value,type]=useState(''),[dest,pick]=useState(''),[note,write]=useState('')
 const [busy,wait]=useState(false),request=useRef({key:'',...nonce()})
 const cfg=m.state.style||{},hidden=cfg.secretBalance==='yes',light=cfg.bankTheme==='light'
 if(!w)return failed?<button onClick={retry}>Reconectar ao banco</button>:<small>Consultando saldo…</small>
 const amount=cents(value)
 const transfer=['Pix','Transferir','Pagar'].includes(tab)
 const peers=[...m.state.people.filter(p=>!p.npc).map(p=>({name:m.name(p.id),number:p.number})),...w.accounts]
 const to=peers.find(p=>p.number===dest)
 async function submit(withdraw=false){
   const op=transfer?'m2_pay':tab==='Cofre'?'m2_reserve':'m2_self'
   const title=(withdraw?'Retirar':tab)+(note?' · '+note:'')
   const key=[title,dest,amount,op].join('/')
   if(!confirm(title+' · '+money(amount)+(transfer?' para '+to?.name+' ('+dest+')':'')+' na campanha?'))return
   if(request.current.key!==key)request.current={key,...nonce()}
   wait(true)
   const result=await m.run(op,{cents:amount,title,number:dest,withdraw,nonce:request.current.nonce})
   wait(false)
   if(result){request.current.key='';type('');pick('');write('');show('Extrato');m.report('Movimentação confirmada. Comprovante no extrato.')}
 }
 return <section className="v2-bank" data-light={light}>
   <div className="v2-card" style={{backgroundColor:cfg.card||'#512e94'}}>
    <div className="ph-row"><b>limiar / bank</b><small>CONTA DA CAMPANHA</small></div>
    <small>{w.blocked?'Conta bloqueada':'Saldo disponível'}</small>
    <button className="v2-total" aria-label={hidden?'Mostrar saldo':'Ocultar saldo'} onClick={()=>void style(m,{secretBalance:hidden?'no':'yes'})}>{hidden?'R$ •••••':money(w.balance)} ◉</button>
    <b>{m.device.label}</b><small>Ag. 0001 · Conta {m.device.number}</small>
   </div>
   <nav className="v2-actions">{['Extrato','Pix','Transferir','Pagar','Cofre','Serviços','Compras',...(w.self?['Ajustar']:[])].map(t=>
    <button key={t} aria-pressed={tab===t} onClick={()=>{show(t);pick('');type('')}}>{t}</button>)}</nav>
   {tab==='Extrato'?<>
    <Statement log={w.log} m={m} hidden={hidden}/>
    <div className="ph-row"><label>Cor do cartão<input type="color" defaultValue={cfg.card||'#512e94'} onBlur={e=>void style(m,{card:e.target.value})}/></label>
    <button onClick={()=>void style(m,{bankTheme:light?'dark':'light'})}>{light?'Tema escuro':'Tema claro'}</button></div>
   </>:tab==='Serviços'?<ServiceMenu m={m} types={['invoice','account','card']}/>:tab==='Compras'?<><Shop m={m} history/><Shop m={m} history deep/></>:<>
   {transfer&&(tab==='Pix'?<label>Chave Pix fictícia · número da campanha<input value={dest} placeholder="L-…" onChange={e=>pick(e.target.value.trim().toUpperCase())}/><small>{to?.name||'Digite o número completo da linha fictícia.'}</small></label>:
    <label>Destino<select value={dest} onChange={e=>pick(e.target.value)}><option value="">Escolha um destinatário</option>{peers.map(p=><option key={p.number} value={p.number}>{p.name} · {p.number}</option>)}</select></label>)}
   {tab==='Cofre'&&<p>Reservado · {hidden?'••••':money(w.reserve)}</p>}
   <label>{tab==='Ajustar'?'Novo saldo':'Valor'} em R$<input inputMode="decimal" value={value} placeholder="0,00" onChange={e=>type(e.target.value)}/></label>
   <input value={note} placeholder="Descrição" maxLength={60} onChange={e=>write(e.target.value)}/>
   <button disabled={w.blocked||busy||amount<(tab==='Ajustar'?0:1)||transfer&&!to} onClick={()=>void submit()}>{tab==='Cofre'?'Reservar':tab==='Pix'?'Enviar Pix':tab}</button>
   {tab==='Cofre'&&<button disabled={w.blocked||busy||amount<1||amount>w.reserve} onClick={()=>void submit(true)}>Retirar do cofre</button>}
   {tab==='Pagar'&&<ServiceMenu m={m} types={['invoice']}/>}
   </>}
 </section>
}
