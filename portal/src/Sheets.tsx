import { useCallback, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useUser } from './auth'
import { useResource } from './useResource'
import { useTransfers } from './Transfers'
import * as api from './api'
import { copyIntoAccount, isLocal, listLocal, onlineCopy } from './localSheets'
import type { Campaign, Character } from './database'
import { attrs, Bars, Icon, Modal, Pentagram, date, person } from './UI'
import figure from '../../assent/retrato.jpg?no-inline'

const classes = ['Combatente', 'Especialista', 'Ocultista']
export const myLibrary = async (owner: string) => {
  const [characters, campaigns] = await Promise.all([api.characters(owner), api.campaigns()])
  return { characters, campaigns }
}
type Library = Awaited<ReturnType<typeof myLibrary>>
function affiliation(c: Character, library: Library) {
  return (
    library.campaigns
      .filter((x) => x.agents.some((a) => a.id === c.id && !a.pending))
      .map((x) => x.name)
      .join(', ') || 'Sem campanha'
  )
}
function tone(color: string) {
  return { '--tone': color } as CSSProperties
}
export function Sheets() {
  const user = useUser()
  const { open, revision } = useTransfers()
  const { value, fallback, refresh } = useResource(useCallback(() => myLibrary(user.id), [user.id, revision]))
  const [query, search] = useState(''),
    [job, filter] = useState(''),
    [order, sort] = useState('recentes'),
    [list, toggle] = useState(false)
  const [manage, select] = useState<Character | null>(null),
    [rules, show] = useState(false)
  const [confirm, ask] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [notice, inform] = useState('')
  function close() {
    if (busy) return
    select(null)
    ask(false)
    fail('')
  }
  async function remove() {
    if (!manage || !confirm || busy) return
    wait(true)
    fail('')
    try {
      await api.deleteCharacter(user.id, manage)
      inform(`“${manage.name}” foi excluído da conta.`)
      select(null)
      ask(false)
      refresh()
    } catch (e) { fail(api.explain(e)) }
    finally { wait(false) }
  }
  const name = user.user_metadata?.display_name
  if (!value) return fallback
  const { characters, campaigns } = value
  const items = characters.filter(
    (c) =>
      (!job || person(c).job === job) && c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()),
  )
  if (order === 'antigos') items.reverse()
  if (order === 'nome') items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return (
    <div className="stack entrance">
      <div className="row heading landscape">
        <div>
          <h1 className="overline">Agentes</h1>
          <h2>{characters.length ? 'Bem-vindo de volta' : 'Boas-vindas'}, {typeof name === 'string' ? name : 'Agente'}.</h2>
          <p className="sub">
            {characters.length} agente{characters.length === 1 ? '' : 's'} · {campaigns.length} campanha
            {campaigns.length === 1 ? '' : 's'}
          </p>
          <div className="actions">
            {!!characters.length && <>
              <Link className="button primary" to="/agentes/novo">
                <Icon name="plus" /> Novo agente
              </Link>
              <Link className="button" to="/campanhas">Minhas campanhas</Link>
            </>}
            <button onClick={open}>Importar fichas locais</button>
          </div>
        </div>
      </div>
      {notice && <p role="status">{notice}</p>}
      {!characters.length ? (
        <section className="welcome card">
          <Icon name="seal" />
          <h2>Sua jornada começa aqui</h2>
          <p>Crie seu primeiro agente, desenvolva suas habilidades e prepare-se para enfrentar o paranormal.</p>
          <div className="actions">
            <Link className="button primary" to="/agentes/novo">
              <Icon name="plus" /> Criar primeiro agente
            </Link>
            <button onClick={() => show(true)}>Explorar regras de classes</button>
          </div>
        </section>
      ) : (
        <>
          <div className="filters">
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Pesquisar agente"
                placeholder="Pesquisar agente"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select aria-label="Filtrar classe" value={job} onChange={(e) => filter(e.target.value)}>
              <option value="">Todas as classes</option>
              {[...new Set([...classes, ...characters.map((c) => person(c).job)])].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <select aria-label="Ordenar agentes" value={order} onChange={(e) => sort(e.target.value)}>
              <option value="recentes">Edição mais recente</option>
              <option value="antigos">Edição mais antiga</option>
              <option value="nome">Nome</option>
            </select>
            <div className="switch">
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  aria-pressed={list === v}
                  aria-label={v ? 'Lista' : 'Grade'}
                  onClick={() => toggle(v)}
                >
                  <Icon name={v ? 'list' : 'grid'} />
                </button>
              ))}
            </div>
          </div>
          {!items.length && <p>Nenhum agente encontrado com esses filtros.</p>}
          <div className={list ? 'agent-list stack' : 'collection'}>
            {items.map((c) => {
              const a = person(c)
              return (
                <article className="agent-card" key={c.id} data-job={a.job} style={tone(a.tone)}>
                  <div className="portrait">
                    <img src={a.avatar || figure} className={a.avatar ? '' : 'silhouette'} alt="" loading="lazy" />
                    <div>
                      <b className="badge"><Icon name={a.job === 'Combatente' ? 'shield' : a.job === 'Especialista' ? 'target' : 'seal'} /> {a.job}</b>
                      <h2>{a.name}</h2>
                    </div>
                  </div>
                  <div className="stack details">
                    <small>
                      {a.origin} · Nível {a.level} · NEX {a.nex}%
                    </small>
                    <Bars agent={a} />
                    <div>
                      <p>
                        <Icon name="book" /> {affiliation(c, value)}
                      </p>
                      <small>Editado em {date(c.updated_at)}</small>
                    </div>
                  </div>
                  <div className="actions">
                    <Link className="button primary" to={'/fichas/' + c.id}>
                      Acessar ficha <Icon name="arrow" />
                    </Link>
                    <button aria-label={'Gerenciar ' + a.name} onClick={() => select(c)}>
                      <Icon name="dots" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
      {manage && confirm && (
        <Modal title="Excluir agente" close={close}>
          <p>Tem certeza de que deseja excluir o agente “{manage.name}”? Todos os dados dessa ficha serão perdidos permanentemente.</p>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button disabled={busy} onClick={close}>Cancelar</button>
            <button className="danger" disabled={busy} onClick={() => void remove()}>
              {busy ? 'Excluindo…' : 'Excluir permanentemente'}
            </button>
          </div>
        </Modal>
      )}
      {manage && !confirm && (
        <Modal title={manage.name} close={close}>
          <p>{affiliation(manage, value)}</p>
          <Link className="button primary" to={'/fichas/' + manage.id}>
            Editar ficha
          </Link>
          <Link className="button" to="/campanhas">
            Gerenciar vínculos nas campanhas
          </Link>
          <button
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob(
                  [
                    JSON.stringify({
                      version: 1,
                      character: {
                        ...manage.data,
                        identity: { ...Object(manage.data.identity), name: manage.name },
                      },
                    }),
                  ],
                  { type: 'application/json' },
                ),
              )
              const node = document.createElement('a')
              node.href = url
              node.download = 'ficha-limiar.json'
              node.click()
              setTimeout(() => URL.revokeObjectURL(url), 1500)
            }}
          >
            Baixar backup pessoal
          </button>
          {manage.owner_id === user.id && <button className="danger" onClick={() => ask(true)}>Excluir agente</button>}
        </Modal>
      )}
      {rules && (
        <Modal title="Regras de classes" close={() => show(false)}>
          <p>
            Na criação, distribua 9 pontos entre os cinco atributos. Cada atributo começa com 1 e pode chegar a 3.
          </p>
          <p>
            <strong>Combatente</strong> · Priorize Força e Vigor para a linha de frente.
          </p>
          <p>
            <strong>Especialista</strong> · Intelecto e Agilidade ampliam as opções em campo.
          </p>
          <p>
            <strong>Ocultista</strong> · Presença e Intelecto apoiam o uso de rituais.
          </p>
          <p>
            O criador calcula Vida, Determinação e perícias a cada escolha. Consulte Regras de Classe na ficha para
            acompanhar a progressão.
          </p>
          <Link className="button primary" to="/agentes/novo">
            Criar agente
          </Link>
        </Modal>
      )}
    </div>
  )
}

function availability(c: Character, group: Campaign, owner: string) {
  const link = group.agents.find((a) => a.id === c.id),
    s = group.settings
  if (link) return link.pending ? 'Aguardando aprovação' : 'Já vinculado à campanha'
  if (person(c).nex > s.maxNex) return 'NEX acima de ' + s.maxNex + '%'
  if (group.agents.filter((a) => a.user_id === owner).length >= (s.multiple ? s.slots : 1))
    return 'Limite de agentes atingido'
  return ''
}
export function Picker({
  group,
  initial,
  close,
  done,
}: {
  group: Campaign
  initial: string
  close: () => void
  done: (msg: string) => void
}) {
  const user = useUser(),
    navigate = useNavigate()
  const { value, fallback } = useResource(useCallback(() => myLibrary(user.id), [user.id]))
  const [selected, select] = useState(initial),
    [confirm, setConfirm] = useState(!!initial)
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  const [device, setDevice] = useState<Awaited<ReturnType<typeof listLocal>> | null>(null)
  const [copied, setCopied] = useState<Character[]>([])
  const online = [...copied, ...(value?.characters ?? [])]
  const options = [...(device?.agents ?? []), ...online]
  const sheet = options.find((c) => c.id === selected),
    a = sheet && person(sheet)
  function blockedReason(c: Character) {
    const existing = isLocal(c) && onlineCopy(c, online)
    return existing ? 'Já copiado para a conta · ' + existing.name : availability(c, group, user.id)
  }
  const reason = sheet && blockedReason(sheet)
  async function findLocal() {
    if (busy) return
    wait(true)
    fail('')
    try { setDevice(await listLocal(user.id)) }
    catch (e) { fail(api.explain(e)) }
    finally { wait(false) }
  }
  async function link() {
    if (!sheet || busy || reason) return
    wait(true)
    fail('')
    let created = false
    try {
      const target = isLocal(sheet) ? await copyIntoAccount(user.id, sheet) : sheet
      if (target !== sheet) {
        setCopied(previous => [target, ...previous])
        select(target.id)
        created = true
      }
      await api.action(group.id, 'link', target.id)
      done(
        group.settings.manualAgents && group.gm_id !== user.id
          ? 'Vínculo enviado para aprovação.'
          : 'Agente vinculado à campanha.',
      )
    } catch (e) {
      fail((created ? 'A cópia foi salva na conta. Tente o vínculo novamente. ' : '') + api.explain(e))
      wait(false)
    }
  }
  const confirming = !!(confirm && sheet && !reason)
  return (
    <Modal
      wide={!confirming}
      title={confirming ? 'Confirmar vinculação' : 'Escolha seu agente'}
      close={() => {
        if (!busy) close()
      }}
    >
      {fallback}
      {value &&
        (confirming ? (
          <>
            <p>
              Você está prestes a adicionar <strong>{sheet!.name}</strong> à campanha <strong>{group.name}</strong>
              .
            </p>
            {isLocal(sheet!) && <p>Uma cópia independente desta ficha local será salva na conta conectada.
              O original ficará neste navegador. A cópia continuará na conta mesmo se o vínculo falhar ou for recusado.</p>}
            <p>
              O mestre poderá visualizar sua ficha completa, incluindo as anotações. Os demais jogadores terão
              acesso somente às informações públicas.
            </p>
            {group.settings.manualAgents && group.gm_id !== user.id && (
              <p>O vínculo depende da aprovação do mestre.</p>
            )}
            <div className="actions">
              <button disabled={busy} onClick={() => setConfirm(false)}>
                Cancelar
              </button>
              <button disabled={busy} className="primary" onClick={link}>
                {isLocal(sheet!) ? 'Copiar e vincular' : 'Confirmar vinculação'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Selecione o personagem que participará desta campanha ou crie um novo agente.</p>
            <button type="button" disabled={busy} onClick={findLocal}>
              {busy ? 'Lendo fichas…' : device ? 'Atualizar agentes locais' : 'Usar agente local'}
            </button>
            {device && <p role="status">{device.agents.length
              ? 'Agentes locais deste navegador aparecem primeiro. Se já houver uma cópia, selecione a ficha da conta.'
              : 'Nenhum agente criado neste navegador. A ficha de exemplo não entra na lista. Abra o site no navegador em que criou o agente.'}
              {device.invalid > 0 && ` Não foi possível ler ${device.invalid} ficha(s).`}</p>}
            <div className="picker">
              <div className="choices">
                <button className="create-tile" onClick={() => navigate('/agentes/novo?campanha=' + group.id)}>
                  <Icon name="plus" /> Criar novo agente
                </button>
                {options.map((c) => {
                  const p = person(c),
                    blocked = blockedReason(c),
                    chosen = selected === c.id
                  return (
                    <button
                      key={c.id}
                      className="choice"
                      style={tone(p.tone)}
                      aria-pressed={chosen}
                      disabled={!!blocked}
                      onClick={() => select(c.id)}
                    >
                      <span className="mini">
                        {p.avatar ? <img src={p.avatar} alt="" /> : <Icon name="seal" />}
                      </span>
                      <span>
                        <strong>{p.name}</strong>
                        <small>
                          {p.job} · {p.origin} · Nível {p.level} · NEX {p.nex}%
                        </small>
                        <small>
                          Vida {p.hp.max ? p.hp.current + '/' + p.hp.max : '—'} · {group.settings.resource} {p.pd.max ? p.pd.current + '/' + p.pd.max : '—'}
                        </small>
                        <small>{attrs.map((k, i) => k + ' ' + p.attributes[i]).join(' · ')}</small>
                        <small>{isLocal(c) ? 'Agente local · neste navegador' : affiliation(c, value)}</small>
                        <span
                          className="availability"
                          data-state={
                            blocked
                              ? blocked.startsWith('Já')
                                ? 'linked'
                                : blocked.startsWith('Aguardando')
                                  ? 'pending'
                                  : 'blocked'
                              : chosen
                                ? 'selected'
                                : ''
                          }
                        >
                          {blocked || (chosen ? 'Selecionado' : 'Disponível · Selecionar agente')}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="dossier stack" style={a ? tone(a.tone) : undefined}>
                {a ? (
                  <>
                    <div className="row">
                      <div>
                        <h3>{a.name}</h3>
                        <small>
                          {a.job} · {a.origin}
                        </small>
                        <p>
                          Nível {a.level} · NEX {a.nex}%
                        </p>
                      </div>
                      {a.avatar && <img src={a.avatar} alt="" />}
                    </div>
                    <Pentagram values={a.attributes} />
                    <Bars agent={{...a, points: group.settings.resource}} />
                    <p>
                      Habilidades · {a.abilities.slice(0, 4).join(', ') || 'Nenhuma'}
                      <br />
                      Rituais · {a.rituals.length}
                      <br />
                      Equipamentos · {a.gear.slice(0, 4).join(', ') || 'Nenhum'}
                    </p>
                    <button className="primary" disabled={!!reason} onClick={() => setConfirm(true)}>
                      {reason || (sheet && isLocal(sheet) ? 'Copiar para a conta e vincular' : 'Vincular agente')}
                    </button>
                  </>
                ) : (
                  <>
                    <Icon name="seal" />
                    <h3>Prévia do agente</h3>
                    <p className="sub">
                      Escolha um agente disponível para conferir atributos, habilidades e equipamentos.
                    </p>
                  </>
                )}
              </div>
            </div>
          </>
        ))}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
