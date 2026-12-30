import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useUser } from './auth'
import { useResource } from './useResource'
import { inviteUrl } from './paths'
import type { Action, Campaign, Invite, Threat } from './database'
import { Art, Icon, Modal, Rich, background, date, safeImage } from './UI'
import { CampaignWizard } from './CampaignWizard'
import { Creature, ThreatFields } from './Bestiary'
import { Picker } from './Sheets'
import { Murals } from './Murals'
import { Admin as DeviceAdmin } from './phone/Admin'
import { AgentMeters, Difficulty, useAgentPanel } from './AgentStatus'
import { AccessOptions, AgentMode, Combat, usePlay } from './CampaignPlay'
import * as api from './api'

export function Dashboard() {
  const user = useUser()
  const { value, fallback, refresh } = useResource(useCallback(() => api.campaigns(), []))
  const [names, setNames] = useState(new Map<string, string[]>())
  useEffect(() => {
    if (!value) return
    let live = true
    void api.playerNames(value.map(c => c.id)).then(result => { if (live) setNames(result) }).catch(() => {})
    return () => { live = false }
  }, [value])
  const [filter, set] = useState('Todas'),
    [query, find] = useState(''),
    [menu, show] = useState<Campaign | null>(null)
  const [pending, busy] = useState(false),
    [error, fail] = useState('')
  async function preference(c: Campaign, key: 'favorite' | 'archive') {
    if (pending) return
    busy(true)
    fail('')
    try {
      await api.action(c.id, key, null, String(!(key === 'favorite' ? c.favorite : c.archived)))
      show(null)
      refresh()
    } catch (e) {
      fail(api.explain(e))
      show(null)
    } finally {
      busy(false)
    }
  }
  if (!value) return fallback
  const groups = value.filter((c) => {
    if (!c.name.toLowerCase().includes(query.trim().toLowerCase())) return false
    if (filter === 'Arquivadas') return c.archived
    if (c.archived) return false
    if (filter === 'Favoritas') return c.favorite
    if (filter === 'Mestre') return c.gm_id === user.id
    if (filter === 'Jogador') return c.gm_id !== user.id
    if (filter === 'Minhas campanhas')
      return c.gm_id === user.id || c.agents.some((a) => a.user_id === user.id && !a.pending)
    return true
  })
  return (
    <section className="entrance stack">
      <div className="row heading">
        <div>
          <p className="overline">Arquivo de investigações</p>
          <h1>Campanhas</h1>
        </div>
        <Link className="button primary" to="/campanhas/nova">
          <Icon name="plus" /> Nova campanha
        </Link>
      </div>
      <div className="filters">
        <label className="search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Pesquisar campanha"
            placeholder="Pesquisar campanha"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <select aria-label="Filtrar campanhas" value={filter} onChange={(e) => set(e.target.value)}>
          {['Todas', 'Minhas campanhas', 'Mestre', 'Jogador', 'Favoritas', 'Arquivadas'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      {!groups.length && (
        <div className="welcome card">
          <Icon name="book" />
          <h2>{value.length ? 'Nenhuma campanha com esses filtros' : 'Comece sua primeira campanha'}</h2>
          <p>
            {value.length
              ? 'Confira a pesquisa e as campanhas arquivadas.'
              : 'Crie sua história como mestre ou abra o convite de outro mestre para jogar.'}
          </p>
        </div>
      )}
      <div className="collection">
        {groups.map((c) => (
          <article className="campaign-tile stack" key={c.id} style={background(c.settings)}>
            <div className="cover">
              <Art s={c.settings} />
              <div className="row">
                <span className="badge">{c.gm_id === user.id ? 'Mestre' : 'Jogador'}</span>
                <button
                  className="square"
                  aria-pressed={c.favorite}
                  aria-label={'Favoritar ' + c.name}
                  disabled={pending}
                  onClick={() => preference(c, 'favorite')}
                >
                  <Icon name="star" />
                </button>
              </div>
              <div>
                <p className="overline">{c.settings.subtitle}</p>
                <h2>{c.name}</h2>
              </div>
            </div>
            <div className="details stack">
              <p className="excerpt">
                {c.settings.synopsis || c.description.replace(/[*_#]/g, '') || 'Sem descrição.'}
              </p>
              <p>
                <Icon name="users" /> Mestre · {c.gm_name}
              </p>
              <small>
                <span className="avatars">
                  {[c.gm_name, ...(names.get(c.id) || [])].map((name, i) =>
                    <b key={i} title={name} aria-label={name}>{Array.from(name)[0]?.toUpperCase()}</b>)}
                </span>
                {c.participants} participante{c.participants === 1 ? '' : 's'} · {c.count} agente{c.count === 1 ? '' : 's'}
              </small>
              <small>
                Criada em {date(c.created_at, true)} · Atividade em {date(c.updated_at)}
              </small>
              <div className="actions">
                <Link className="button primary" to={'/campanhas/' + c.id}>
                  Acessar <Icon name="arrow" />
                </Link>
                <button aria-label={'Configurações de ' + c.name} onClick={() => show(c)}>
                  <Icon name="sliders" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {menu && (
        <Modal title={menu.name} close={() => show(null)}>
          {menu.gm_id === user.id && (
            <Link className="button" to={'/campanhas/' + menu.id + '?editar=1'}>
              Editar campanha
            </Link>
          )}
          <button disabled={pending} onClick={() => preference(menu, 'favorite')}>
            {menu.favorite ? 'Remover das favoritas' : 'Favoritar'}
          </button>
          <button disabled={pending} onClick={() => preference(menu, 'archive')}>
            {menu.archived ? 'Desarquivar' : 'Arquivar na minha conta'}
          </button>
        </Modal>
      )}
    </section>
  )
}
function ManageInvite({ id, onRotate }: { id: string; onRotate: () => void }) {
  const { value, fallback } = useResource(useCallback(() => api.invitation(id), [id]))
  const [replacement, setReplacement] = useState<Invite>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, fail] = useState('')
  const invite = replacement ?? value
  if (!invite) return fallback
  const url = inviteUrl(invite.invite_code)
  const expiry = new Date(invite.expires_at)
  async function rotate() {
    if (busy || !window.confirm('Invalidar o link atual e criar outro?')) return
    setBusy(true)
    setMessage('')
    fail('')
    try {
      setReplacement(await api.invitation(id, true))
      onRotate()
      setMessage('Novo convite gerado. O link anterior foi revogado.')
    } catch (error) {
      fail(api.explain(error))
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Link copiado.')
    } catch {
      setMessage('Selecione o endereço no campo e copie o link.')
    }
  }
  return (
    <section className="card">
      <h2>Convidar jogadores</h2>
      <label>
        Link de convite
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
      </label>
      <small>
        {expiry.getTime() > Date.now()
          ? 'Válido até ' + expiry.toLocaleString('pt-BR')
          : 'Convite expirado. Gere outro link.'}
      </small>
      <div className="actions">
        <button className="primary" disabled={busy || expiry.getTime() <= Date.now()} onClick={copy}>
          Copiar link
        </button>
        <button disabled={busy} onClick={rotate}>
          Regenerar convite
        </button>
      </div>
      {failure && <p role="alert">{failure}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}

export function CampaignPage() {
  const { id = '' } = useParams()
  return <Detail key={id} id={id} />
}
const tabs = ['Visão geral', 'Agentes', 'Jogadores', 'Ameaças', 'Anotações', 'Diário', 'Convites', 'Configurações', 'Murais','Combate','Gerenciamento de Dispositivos']
function Detail({ id }: { id: string }) {
  const user = useUser(),
    location = useLocation(),
    navigate = useNavigate(),
    [params] = useSearchParams()
  const [notice, notify] = useState<string>(
    typeof location.state?.notice === 'string' ? location.state.notice : '',
  )
  const [choose, pick] = useState<string | null>(
    typeof location.state?.choose === 'string' ? location.state.choose : null,
  )
  const [failure, fail] = useState(''),
    [busy, wait] = useState(false),
    [tab, select] = useState(0)
  const [threat, edit] = useState<Threat | null>(null)
  const inviteChanged = useRef(false)
  const { value, refresh, fallback } = useResource(useCallback(() => api.readCampaign(id), [id]))
  const game = usePlay(tab===1||tab===9?id:'',user.id)
  const panel = useAgentPanel((tab===1||tab===9) && value?.gm_id === user.id ? id : null, value?.agents ?? [])
  useEffect(() => {
    if (value?.gm_id === user.id && params.get('aba') === 'ameacas') select(3)
  }, [value?.gm_id, user.id, params])
  useEffect(() => {
    if (location.state) navigate(location.pathname + location.search, { replace: true, state: null })
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(''), 5500)
      return () => clearTimeout(t)
    }
  }, [notice])
  if (!value) return fallback
  const c = value,
    s = c.settings,
    master = c.gm_id === user.id
  const active = c.agents.filter((a) => !a.pending),
    pending = c.agents.filter((a) => a.pending)
  const players = c.members.filter((m) => m.role === 'player')
  const without = players.filter((m) => !active.some((a) => a.user_id === m.user_id))
  const avg = active.length
    ? Math.round(active.reduce((n, a) => n + (Number(a.nex) || 0), 0) / active.length) + '%'
    : '—'
  function openTab(i: number) {
    if (inviteChanged.current && i !== 6) {
      inviteChanged.current = false
      refresh()
    }
    select(i)
    fail('')
    notify('')
  }
  function done(msg: string) {
    notify(msg)
    fail('')
    edit(null)
    pick(null)
    refresh()
  }
  async function run(op: Action | 'remove', target: string | null, success: string, body = '', question = '') {
    if (busy || (question && !window.confirm(question))) return
    wait(true)
    fail('')
    notify('')
    try {
      if (op === 'remove') await api.removeMember(id, target!)
      else await api.action(id, op, target, body)
      if (op === 'delete') navigate('/campanhas', { replace: true })
      else done(success)
    } catch (e) {
      fail(api.explain(e))
    } finally {
      wait(false)
    }
  }
  if (master && params.get('editar') === '1')
    return (
      <CampaignWizard
        campaign={c}
        close={() => {
          navigate('/campanhas/' + id, { replace: true })
          done('Configurações salvas.')
        }}
      />
    )
  const roleName = (uid: string) => c.members.find((m) => m.user_id === uid)?.name || 'Agente'
  const sheetLink = (key: string) => '/fichas/' + key + '?campanha=' + id
  const permissions = (i: number) => master || ![3, 6, 7,9,10].includes(i)
  const stats = [
    ['Jogadores', players.length + '/' + s.players],
    ['Agentes', c.count],
    ['NEX médio', avg],
    ['Sem agente', without.length],
    ['Pendências', pending.length + (c.requests?.length || 0)],
    ['Convites ativos', Date.parse(c.expires || '') > Date.now() ? 1 : 0],
  ]
  return (
    <div className="campaign stack entrance" style={background(s)}>
      {s.wall && <Art wall s={s} />}
      <div className="banner stack">
        <Art s={s} />
        <div className="row">
          <div className="actions">
            {safeImage(s.icon) && <img alt="" className="insignia" src={s.icon} />}
            <span className="badge">{master ? 'Mestre' : 'Jogador'}</span>
          </div>
          <small className="live">Atividade em {date(c.updated_at)}</small>
        </div>
        <div className="banner-title">
          <p className="overline">{s.subtitle}</p>
          <h1>{c.name}</h1>
          <p>{s.synopsis}</p>
        </div>
        <div className="row">
          <div className="actions">
            <b className="avatar">{Array.from(c.gm_name)[0]}</b> Mestre · {c.gm_name}{' '}
            <span>· {c.participants} participante(s)</span>
          </div>
          <div className="actions">
            <button className="primary" onClick={() => pick('')}>
              <Icon name="plus" /> Adicionar agente
            </button>
            {master && (
              <>
                <button onClick={() => openTab(6)}>Convidar jogador</button>
                <button aria-label="Administrar campanha" title="Configurações" onClick={() => openTab(7)}>
                  <Icon name="sliders" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="tabs" aria-label="Seções da campanha">
        {[0,1,2,8,9,3,4,5,6,7,10].map(
          (i) =>
            permissions(i) && (
              <button key={i} aria-pressed={tab === i} onClick={() => openTab(i)}>
                {tabs[i]}
              </button>
            ),
        )}
      </div>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {failure && !threat && <p role="alert">{failure}</p>}
      {game.error && <p role="alert">{game.error} <button onClick={game.refresh}>Atualizar</button></p>}
      {master && tab===9 && <Combat game={game} agents={panel.cards.filter(a=>!a.pending)}/>}
      {tab === 8 && <Murals campaign={id} master={master} />}
      {master && tab===10 && <DeviceAdmin campaign={id}/>}
      {tab === 0 && (
        <>
          {master && (
            <div className="stats">
              {stats.map(([key, n]) => (
                <div key={key}>
                  <small>{key}</small>
                  <b>{n}</b>
                </div>
              ))}
            </div>
          )}
          <div className="split">
            <div className="card">
              <h2>Visão geral</h2>
              {s.nextSession && <p className="badge">Próxima sessão · {s.nextSession.replace('T',' às ')} (horário da mesa)</p>}
              {s.announcement && <aside className="announcement"><h3>Aviso do mestre</h3><p className="prose">{s.announcement}</p></aside>}
              <Rich text={c.description || 'A campanha ainda não tem uma descrição.'} />
              <p className="sub">
                Nível inicial {s.level} · NEX sugerido {s.nex}% · {s.resource}
              </p>
              <small>
                Máximo de {s.multiple ? s.slots : 1} agente(s) por jogador · NEX até {s.maxNex}%
              </small>
              {s.start && <p>Início · {s.start.split('-').reverse().join('/')}</p>}
              {s.rules && (
                <>
                  <h3>Regras da campanha</h3>
                  <p className="prose">{s.rules}</p>
                </>
              )}
            </div>
            <div className="card">
              <h2>Últimas atividades</h2>
              {c.changes?.length ? (
                c.changes.map((event, i) => (
                  <p key={i}>
                    {event.title} · <small>{date(event.at)}</small>
                  </p>
                ))
              ) : (
                <p>
                  {c.activity} · {date(c.updated_at)}
                </p>
              )}
              {master && (
                <>
                  <h3>Painel do mestre</h3>
                  {!!without.length && <p className="sub">Sem agente · {without.map((m) => m.name).join(', ')}</p>}
                  <div className="actions">
                    <button onClick={() => openTab(2)}>Pedidos de entrada ({c.requests.length})</button>
                    <button onClick={() => openTab(1)}>Vínculos pendentes ({pending.length})</button>
                    <button onClick={() => openTab(3)}>Gerenciar ameaças</button>
                  </div>
                </>
              )}
              {active
                .filter((a) => master || a.user_id === user.id)
                .map((a) => (
                  <Link key={a.id} to={sheetLink(a.id)}>
                    Acessar ficha · {a.name} →
                  </Link>
                ))}
              <button onClick={refresh}>Atualizar campanha</button>
            </div>
          </div>
        </>
      )}
      {tab === 1 && (
        <section className="card campaign-roster">
          <div className="row">
            <h2>Agentes da campanha</h2>
            {master && !panel.error && <small className={panel.live ? 'sync-live' : ''}>
              {panel.loading ? 'Consultando fichas…' : panel.live ? 'Ao vivo' : 'Atualização periódica'}
            </small>}
          </div>
          {master && panel.error && <div className="row">
            <p role="alert">Não foi possível atualizar os indicadores das fichas.</p>
            <button onClick={panel.retry}>Tentar novamente</button>
          </div>}
          {!panel.cards.length && !panel.loading && !panel.error && (
            <p className="sub">
              {s.publicInfo ? 'Nenhum agente vinculado.' : 'Somente seus vínculos estão visíveis.'}
            </p>
          )}
          {master && <AgentMode game={game}/>}
          <div className="roster-grid">
            {panel.cards.map((a) => (
              <article className="roster-agent" key={a.id}>
                <header>
                  <div>
                    <h3>{a.name}</h3>
                    <small>
                      {roleName(a.user_id)} · {a.class || 'Sem classe'} · NEX {a.nex || 0}%
                    </small>
                    {a.pending && (
                      <span className="availability" data-state="pending">
                        Aguardando aprovação
                      </span>
                    )}
                  </div>
                  {master && !a.pending && a.reading && <Difficulty value={a.reading.dt} />}
                </header>
                {master && !a.pending && a.reading && <AgentMeters reading={a.reading}
                  alternative={(game.value?.links[a.id]?.mode??game.value?.mode)==='pd'} />}
                {master && !a.pending && <AgentMode game={game} agent={a}/>}
                {!master && a.user_id===user.id && !a.pending && <AccessOptions agent={a} game={game}/>}
                <div className="actions">
                  {(a.user_id === user.id || (master && !a.pending)) && (
                    <Link className="button" to={sheetLink(a.id)}>
                      Abrir ficha
                    </Link>
                  )}
                  {master && a.pending && (
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() => run('approve_agent', a.id, 'Agente aprovado.')}
                    >
                      Aprovar
                    </button>
                  )}
                  {(master || a.user_id === user.id) && (
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() =>
                        run(
                          'unlink',
                          a.id,
                          'Vínculo removido. A ficha foi mantida.',
                          '',
                          'Remover este vínculo e manter a ficha original?',
                        )
                      }
                    >
                      {a.pending ? (master ? 'Recusar' : 'Cancelar pedido') : 'Desvincular'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {tab === 2 && (
        <section className="card">
          <div className="row">
            <h2>Jogadores e permissões</h2>
            <button onClick={refresh}>Atualizar</button>
          </div>
          {master &&
            c.requests.map((p) => (
              <div key={p.user_id} className="row member">
                <div>
                  <b>{p.name}</b>
                  <small>Solicitação de entrada</small>
                </div>
                <div className="actions">
                  <button disabled={busy} onClick={() => run('admit', p.user_id, 'Participante aprovado.')}>
                    Aprovar
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run('deny', p.user_id, 'Solicitação recusada.', '', 'Recusar esta solicitação?')
                    }
                  >
                    Recusar
                  </button>
                </div>
              </div>
            ))}
          {c.members.map((m) => (
            <div key={m.user_id} className="row member">
              <div>
                <b>{m.name}</b>
                <small>
                  {m.role === 'gm' ? 'Mestre' : 'Jogador'} · Desde {date(m.joined_at, true)}
                </small>
              </div>
              {master && m.role === 'player' && (
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() =>
                    run(
                      'remove',
                      m.user_id,
                      'Participante removido. O convite anterior foi revogado.',
                      '',
                      'Remover o jogador e seus vínculos e trocar o convite? As fichas serão mantidas.',
                    )
                  }
                >
                  Remover
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {master && tab === 3 && (
        <section className="card">
          <div className="row">
            <h2>Ameaças privadas</h2>
            <button className="primary" onClick={() => edit({ id: '', name: '', details: '' })}>
              Nova ameaça
            </button>
          </div>
          {!c.threats.length && <p>Cadastre criaturas e guarde as regras de encontro em segredo.</p>}
          {c.threats.map((t) => (
            <div className="bestiary stack" key={t.id}>
              <Creature t={t} />
              <div className="actions">
                <button onClick={() => edit(t)}>Editar</button>
                <button
                  disabled={busy}
                  className="danger"
                  onClick={() => run('delete_threat', t.id, 'Ameaça excluída.', '', 'Excluir esta ameaça?')}
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
          {threat && (
            <Modal wide title={threat.id ? 'Editar ameaça' : 'Nova ameaça'} close={() => edit(null)}>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (threat.details.length > 12000 || e.currentTarget.querySelector('fieldset:disabled')) return
                  void run('threat', threat.id || null, 'Ameaça salva.', JSON.stringify(threat))
                }}
              >
                <label>
                  Nome
                  <input
                    required
                    maxLength={100}
                    value={threat.name}
                    onChange={(e) => edit({ ...threat, name: e.target.value })}
                  />
                </label>
                <ThreatFields value={threat.details} update={details => edit(old => old && ({ ...old, details }))} />
                {failure && <p role="alert">{failure}</p>}
                <button className="primary" disabled={busy || !threat.name.trim() || threat.details.length > 12000}>
                  Salvar ameaça
                </button>
              </form>
            </Modal>
          )}
        </section>
      )}
      {(tab === 4 || tab === 5) && (
        <section key={tab} className="card">
          <h2>{tabs[tab]}</h2>
          {master ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void run(
                  tab === 4 ? 'notes' : 'diary',
                  null,
                  'Texto salvo.',
                  String(new FormData(e.currentTarget).get('body')),
                )
              }}
            >
              <label>
                Visível para os membros
                <textarea name="body" rows={12} maxLength={30000} defaultValue={tab === 4 ? c.notes : c.diary} />
              </label>
              <button className="primary" disabled={busy}>
                Salvar
              </button>
            </form>
          ) : (
            <p className="prose">{(tab === 4 ? c.notes : c.diary) || 'Nenhum registro publicado.'}</p>
          )}
        </section>
      )}
      {master && tab === 6 && <ManageInvite id={id} onRotate={() => { inviteChanged.current = true }} />}
      {master && tab === 7 && (
        <section className="card">
          <h2>Configurações da campanha</h2>
          <Link className="button primary" to="?editar=1">
            Editar campanha
          </Link>
          <button
            className="danger"
            disabled={busy}
            onClick={() =>
              run(
                'delete',
                null,
                '',
                '',
                'Excluir a campanha, murais e arquivos, ameaças, diário, anotações e vínculos definitivamente? As fichas continuarão nas contas.',
              )
            }
          >
            Excluir campanha
          </button>
        </section>
      )}
      {choose !== null && (
        <Picker
          group={c}
          initial={choose}
          close={() => pick(null)}
          done={(msg) => {
            select(1)
            done(msg)
          }}
        />
      )}
    </div>
  )
}
