import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from './useResource'
import { useUser } from './auth'
import { base, isId } from './paths'
import type { Character } from './database'
import * as api from './api'
import { Bars, Pentagram, person, record, safeImage } from './UI'

type Data = Record<string, unknown>
type Adapter = {
  appearance: (data?: Parameters<typeof api.appearance>[1]) => ReturnType<typeof api.appearance>
  draft: Data | null
  saveDraft: (data: Data, now?: boolean) => void
  owner: string
  name: string
  campaign?: string
  exit: () => void
  ready: (data: Data) => void
  change: (data: Data) => void
  create: (data: Data) => Promise<void>
}
type EditorHost = { mountPortal: (adapter: Adapter, entry: Character | null) => void }
function clean(data: Data) {
  const { cloud, cloudVersion, campaignId, id, effectSources, ...rest } = data
  return rest
}
function sheetName(data: Data) {
  return String(record(data.identity).name || 'Agente').trim()
}
export function Editor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const campaign = params.get('campanha') || ''
  return <Connected key={id + '/' + campaign} id={id} campaign={isId(campaign) ? campaign : ''} />
}
function Connected({ id, campaign }: { id?: string; campaign: string }) {
  const user = useUser()
  const result = useResource(
    useCallback(async () => {
      const [sheet, draft, group] = await Promise.all([
        id ? api.character(id) : null,
        id ? null : api.characterDraft(),
        campaign ? api.readCampaign(campaign) : null,
      ])
      return { sheet, draft, group }
    }, [id, campaign]),
  )
  const back = campaign ? '/campanhas/' + campaign : '/agentes'
  if (result.value === undefined) return result.fallback
  const data = result.value.sheet
  if (data && data.owner_id !== user.id) return <ReadOnly sheet={data} back={back} />
  return <Workspace current={data} draft={result.value.draft} campaign={campaign} back={back}
    campaignName={result.value.group?.name} resource={result.value.group?.settings.resource} />
}

function Workspace({
  current,
  campaign,
  back,
  draft,
  resource,
  campaignName,
}: {
  current: Character | null
  campaign: string
  back: string
  draft: Data | null
  resource?: string
  campaignName?: string
}) {
  const user = useUser(),
    navigate = useNavigate()
  const [error, fail] = useState(''),
    [status, show] = useState('Carregando editor…')
  const started = useRef(false),
    flush = useRef<() => Promise<void>>(async () => {}),
    dirty = useRef(false),
    active = useRef(true)
  const latest = useRef<Data | null>(null)
  const finishDraft = useRef<() => void>(() => {})
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const check = (e: MouseEvent) => {
      if (dirty.current && (e.target as Element)?.closest('a,nav button')) {
        e.preventDefault()
        e.stopPropagation()
        void flush.current()
        show('Aguarde o salvamento antes de sair.')
      }
    }
    const timer = setTimeout(() => {
      if (!started.current) fail('O editor demorou para carregar. Recarregue a página.')
    }, 20000)
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', check, true)
    return () => {
      active.current = false
      clearTimeout(timer)
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', check, true)
      finishDraft.current()
      if (dirty.current) void flush.current()
    }
  }, [])
  function open(element: HTMLIFrameElement) {
    if (started.current) return
    const host = (element.contentWindow as (Window & { LimiarHost?: EditorHost }) | null)?.LimiarHost
    if (!host) {
      fail('Não foi possível abrir o editor. Atualize esta página.')
      return
    }
    started.current = true
    let previous = '',
      version = current,
      writing = false,
      delay = 0
    let draftTimer = 0,
      draftQueue = Promise.resolve(),
      unsent: Data | null = null,
      submitting = false
    function sendDraft() {
      clearTimeout(draftTimer)
      const data = unsent
      if (!data || submitting) return
      unsent = null
      draftQueue = draftQueue
        .then(() => api.storeDraft(user.id, data))
        .then(() => {
          if (!unsent) show('Rascunho salvo na conta')
        })
        .catch(() => {
          if (!unsent) {
            unsent = data
            fail('O rascunho não foi salvo. Tente salvar novamente.')
          }
        })
    }
    finishDraft.current = sendDraft
    const exit = () => navigate(back)
    flush.current = async () => {
      clearTimeout(delay)
      if (!version || writing || !dirty.current || !latest.current) return
      writing = true
      fail('')
      try {
        while (dirty.current) {
          const snapshot: Data = latest.current!
          // A campanha escolhe o rótulo durante a partida, sem mudar outras mesas.
          const data: Data = { ...version.data, ...snapshot }
          if (resource) data.pointsLabel = version.data.pointsLabel ?? 'PD'
          const saved = await api.saveCharacter(user.id, sheetName(snapshot), data, version)
          version = { ...version, ...saved, data }
          if (snapshot === latest.current) dirty.current = false
        }
        show('Salvo na conta')
      } catch (e) {
        fail(api.explain(e))
        show('Alterações pendentes')
      } finally {
        writing = false
      }
    }
    const adapter: Adapter = {
      appearance: data => api.appearance(user.id, data),
      draft,
      saveDraft(data, now) {
        if (submitting) return
        clearTimeout(draftTimer)
        unsent = structuredClone(data)
        fail('')
        show('Preparando rascunho…')
        if (now) sendDraft()
        else draftTimer = window.setTimeout(sendDraft, 650)
      },
      owner: user.id,
      campaign: campaignName,
      name: typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : '',
      exit,
      ready(data) {
        previous = JSON.stringify(clean(data))
        show('Ficha da conta')
      },
      change(data) {
        if (!previous || !current) return
        const next = JSON.stringify(clean(data))
        if (previous === next) return
        previous = next
        latest.current = JSON.parse(next)
        dirty.current = true
        show('Salvando…')
        clearTimeout(delay)
        delay = window.setTimeout(() => void flush.current(), 500)
      },
      async create(data) {
        try {
          if (!active.current || submitting) return
          sendDraft()
          submitting = true
          await draftQueue
          const result = await api.saveCharacter(user.id, sheetName(data), {
            ...clean(data), pointsLabel: resource ?? data.pointsLabel,
          })
          await api
            .storeDraft(user.id, null)
            .catch(() => fail('Agente criado. Não foi possível limpar o rascunho.'))
          if (active.current)
            navigate(campaign ? back : '/fichas/' + result.id, {
              replace: true,
              state: campaign ? { choose: result.id } : null,
            })
        } catch (e) {
          submitting = false
          throw new Error(api.explain(e))
        }
      },
    }
    try {
      if (!current) show(draft ? 'Rascunho recuperado' : 'Novo agente')
      const entry = current
        ? {
            ...current,
            data: { ...current.data, pointsLabel: resource ?? current.data.pointsLabel,
              identity: { ...record(current.data.identity), name: current.name } },
          }
        : null
      host.mountPortal(adapter, entry)
    } catch {
      fail('Não foi possível carregar esta ficha. Os dados originais foram mantidos.')
    }
  }
  const src =
    base === '/Limiar-RPG/conta' ? '/Limiar-RPG/?local=1&editor=conta&v=estilos-1' : '/editor/?local=1&editor=conta'
  return (
    <div className="workspace stack">
      <div className="row">
        <Link to={back}>← Voltar {campaign ? 'à campanha' : 'aos agentes'}</Link>
        <small aria-live="polite">{status}</small>
      </div>
      {error && (
        <div className="actions">
          <p role="alert">{error}</p>
          {dirty.current && (
            <>
              <button onClick={() => void flush.current()}>Tentar salvar</button>
              <button
                onClick={() => {
                  const link = document.createElement('a')
                  link.href = URL.createObjectURL(
                    new Blob([JSON.stringify({ version: 1, character: latest.current })], {
                      type: 'application/json',
                    }),
                  )
                  link.download = 'alteracoes.json'
                  link.click()
                  setTimeout(() => URL.revokeObjectURL(link.href), 1500)
                }}
              >
                Exportar alterações
              </button>
              <button
                onClick={() => {
                  if (confirm('Descartar as alterações não salvas e recarregar a ficha?')) {
                    dirty.current = false
                    location.reload()
                  }
                }}
              >
                Descartar alterações
              </button>
            </>
          )}
        </div>
      )}
      <iframe
        src={src}
        title={current ? 'Ficha completa' : 'Criação de agente'}
        onLoad={(e) => open(e.currentTarget)}
      />
    </div>
  )
}

const labels: Record<string, string> = {
  attributes: 'Atributos',
  defense: 'Defesa',
  inventory: 'Inventário',
  attacks: 'Armas',
  combatAttacks: 'Ataques',
  progress: 'Progressão',
  skills: 'Perícias',
  description: 'História',
  personality: 'Personalidade',
  notes: 'Anotações',
  appearance: 'Aparência',
  rituals: 'Rituais',
  abilities: 'Habilidades',
  text: 'Proteções',
  combat: 'Combate',
  identity: 'Identidade',
  name: 'Nome',
  training: 'Treino',
  others: 'Outros',
  origin: 'Origem',
  class: 'Classe',
  age: 'Idade',
  player: 'Jogador',
  resources: 'Recursos',
  level: 'Nível',
  nex: 'NEX',
}
function Fields({ v, depth = 0 }: { v: unknown; depth?: number }) {
  if (depth > 12) return <span>…</span>
  if (v === null || v === '') return <>—</>
  if (typeof v === 'boolean') return <>{v ? 'Sim' : 'Não'}</>
  if (typeof v !== 'object') return safeImage(v) ? <img width="90" alt="" src={String(v)} /> : <>{String(v)}</>
  return (
    <dl>
      {Object.entries(v).map(([key, item]) => (
        <div key={key}>
          <dt>{Object.hasOwn(labels, key) ? labels[key] : key}</dt>
          <dd>
            <Fields v={item} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  )
}
function ReadOnly({ sheet, back }: { sheet: Character; back: string }) {
  const a = person(sheet)
  return (
    <section className="stack">
      <Link to={back}>← Voltar</Link>
      <p className="overline">Ficha vinculada · Somente leitura</p>
      <div className="card split">
        <div className="stack">
          {a.avatar && <img width={96} alt="" src={a.avatar} />}
          <h1>{a.name}</h1>
          <p>
            {a.job} · {a.origin} · Nível {a.level} · NEX {a.nex}%
          </p>
          <Bars agent={a} />
        </div>
        <Pentagram values={a.attributes} />
      </div>
      {Object.entries(sheet.data).map(([key, data]) => (
        <details key={key} className="card readonly">
          <summary>{Object.hasOwn(labels, key) ? labels[key] : key}</summary>
          <Fields v={data} />
        </details>
      ))}
    </section>
  )
}
