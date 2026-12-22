import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import * as api from './api'
import {Rich} from './UI'
import type { Acceptance, Preview } from './database'

type State = { status: 'loading' } | { status: 'ready' | 'joining'; info: Preview }
  | { status: 'error'; message: string } | { status: 'success'; result: Acceptance }

export function Invitation() {
  const { codigo } = useParams()
  return <InvitePanel key={codigo} code={codigo || ''} />
}

function InvitePanel({ code }: { code: string }) {
  const [state, set] = useState<State>({ status: 'loading' })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    set({ status: 'loading' })
    void api.preview(code).then(info => {
      if (active) set({ status: 'ready', info })
    }).catch(error => { if (active) set({ status: 'error', message: api.explain(error) }) })
    return () => { active = false }
  }, [code, retry])

  async function join() {
    if (state.status !== 'ready') return
    set({ ...state, status: 'joining' })
    try { set({ status: 'success', result: await api.accept(code) }) }
    catch (error) { set({ status: 'error', message: api.explain(error) }) }
  }

  if (state.status === 'success') {
    if (!state.result.campaign_id) return <section className="card narrow"><h1>Solicitação enviada</h1>
      <p role="status">A campanha aparecerá na sua lista quando o mestre aprovar sua entrada.</p>
      <Link to="/campanhas">Minhas campanhas</Link></section>
    const notice = state.result.already_member ? 'Você já faz parte desta campanha.' : 'Convite aceito. Boas-vindas à campanha!'
    return <><p role="status">{notice}</p>
      <Navigate replace to={`/campanhas/${state.result.campaign_id}`} state={{ notice }} /></>
  }

  return <section className="card narrow">
    <p className="overline">Convite de campanha</p>
    {state.status === 'loading' ? <p role="status">Validando convite…</p> :
      state.status === 'error' ? <>
        <h1>Convite indisponível</h1>
        <p role="alert">{state.message}</p>
        <button onClick={() => setRetry(n => n + 1)}>Tentar novamente</button>
      </> : <>
        <h1>{state.info.name}</h1>
        <p className="sub">Mestre · {state.info.gm_name}</p>
        <Rich text={state.info.description}/>
        <button className="primary" disabled={state.status === 'joining'} onClick={join}>
          {state.status === 'joining' ? 'Entrando…' : 'Aceitar Convite'}
        </button>
      </>}
    <Link to="/campanhas" replace>Voltar às campanhas</Link>
  </section>
}
