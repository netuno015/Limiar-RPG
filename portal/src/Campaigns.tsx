import { useCallback, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import * as api from './api'
import { absolute } from './paths'
import { useUser } from './auth'
import { useResource } from './useResource'
import type { Invite } from './database'

export function Dashboard() {
  const { value, fallback } = useResource(api.campaigns)
  const user = useUser()
  return <>
    <div className="row"><h1>Campanhas</h1><Link className="button primary" to="/campanhas/nova">Nova campanha</Link></div>
    {fallback}
    {value?.length === 0 && <section className="card"><h2>Seu arquivo está vazio</h2>
      <p className="sub">Crie uma campanha ou abra o convite enviado pelo mestre.</p></section>}
    <div className="grid">{value?.map(c =>
      <Link className="card tile" key={c.id} to={`/campanhas/${c.id}`}>
        <small className="overline">{c.gm_id === user.id ? 'Mestre' : 'Jogador'}</small>
        <h2>{c.name}</h2><p className="sub">{c.description}</p><span>Acessar campanha →</span>
      </Link>)}</div>
  </>
}

export function CreateCampaign() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failure, fail] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = new FormData(event.currentTarget)
    setBusy(true)
    fail('')
    try {
      const id = await api.createCampaign(String(values.get('name')), String(values.get('description')))
      navigate(`/campanhas/${id}`, { replace: true, state: { notice: 'Campanha criada. Seu convite está pronto.' } })
    } catch (error) { fail(api.explain(error)) }
    finally { setBusy(false) }
  }
  return <section className="card narrow">
    <h1>Nova campanha</h1>
    <form onSubmit={save}>
      <label>Nome<input required name="name" maxLength={100} pattern=".*\S.*" /></label>
      <label>Descrição pública<textarea name="description" rows={5} maxLength={2000} /></label>
      <small>Quem receber o convite poderá ler a descrição.</small>
      {failure && <p role="alert">{failure}</p>}
      <button disabled={busy} className="primary">Criar campanha</button>
    </form>
  </section>
}

function ManageInvite({ id }: { id: string }) {
  const { value, fallback } = useResource(useCallback(() => api.invitation(id), [id]))
  const [replacement, setReplacement] = useState<Invite>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, fail] = useState('')
  const invite = replacement ?? value
  if (!invite) return fallback
  const url = absolute('/convite/' + invite.invite_code)
  const expiry = new Date(invite.expires_at)
  async function rotate() {
    if (busy || !window.confirm('Invalidar o link atual e criar outro?')) return
    setBusy(true)
    setMessage('')
    fail('')
    try {
      setReplacement(await api.invitation(id, true))
      setMessage('Novo convite gerado. O link anterior foi revogado.')
    } catch (error) { fail(api.explain(error)) }
    finally { setBusy(false) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage('Link copiado.') }
    catch { setMessage('Selecione o endereço no campo e copie o link.') }
  }
  return <section className="card">
    <h2>Convidar jogadores</h2>
    <label>Link de convite<input readOnly value={url} onFocus={e => e.target.select()} /></label>
    <small>{expiry.getTime() > Date.now() ? 'Válido até ' + expiry.toLocaleString('pt-BR') : 'Convite expirado. Gere outro link.'}</small>
    <div className="actions">
      <button className="primary" disabled={busy || expiry.getTime() <= Date.now()} onClick={copy}>Copiar link</button>
      <button disabled={busy} onClick={rotate}>Regenerar convite</button>
    </div>
    {failure && <p role="alert">{failure}</p>}{message && <p role="status">{message}</p>}
  </section>
}

export function CampaignPage() {
  const { id = '' } = useParams()
  return <Detail key={id} id={id} />
}
function Detail({ id }: { id: string }) {
  const user = useUser()
  const location = useLocation()
  const [notice, notify] = useState<string>(typeof location.state?.notice === 'string' ? location.state.notice : '')
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const { value, refresh, fallback } = useResource(useCallback(async () => {
    const [campaign, sheets] = await Promise.all([api.readCampaign(id), api.characters(user.id)])
    return { campaign, sheets }
  }, [id, user.id]))
  if (!value) return fallback
  const { campaign: c, sheets } = value
  const master = c.gm_id === user.id
  const self = c.members.find(m => m.user_id === user.id)
  async function change(action: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true)
    fail('')
    try { await action(); notify(success); refresh() }
    catch (error) { fail(api.explain(error)) }
    finally { setBusy(false) }
  }
  return <>
    {notice && <p role="status">{notice}</p>}
    <section className="card">
      <p className="overline">{master ? 'Mestre' : 'Jogador'}</p>
      <h1>{c.name}</h1><p className="prose">{c.description}</p>
    </section>
    {master && <ManageInvite id={id} />}
    <section className="card">
      <div className="row"><h2>Participantes</h2><button className="quiet" onClick={refresh} disabled={busy}>Atualizar</button></div>
      {c.members.map(m => <div key={m.user_id} className="row member">
        <div><strong>{m.name}</strong><small>{m.role === 'gm' ? 'Mestre' : 'Jogador'} · {new Date(m.joined_at).toLocaleDateString('pt-BR')}</small></div>
        <div className="actions">
          {m.character_id && (master || m.user_id === user.id) && <Link to={`/fichas/${m.character_id}`}>Ver ficha</Link>}
          {master && m.role === 'player' && <button className="danger" disabled={busy} onClick={() => {
            if (window.confirm(`Remover ${m.name} e revogar o link de convite atual?`)) {
              void change(() => api.removeMember(id, m.user_id), 'Participante removido e convite renovado.')
            }
          }}>Remover</button>}
        </div>
      </div>)}
      <label>Minha ficha
        <select disabled={busy} value={self?.character_id || ''} onChange={event => {
          const selected = event.target.value || null
          void change(() => api.linkCharacter(id, selected), selected ? 'Ficha vinculada.' : 'Vínculo removido.')
        }}>
          <option value="">Sem ficha vinculada</option>
          {sheets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <small>O mestre poderá ler a ficha vinculada, incluindo as anotações.</small>
      {error && <p role="alert">{error}</p>}
    </section>
  </>
}
