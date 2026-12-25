import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { defaults, type Campaign, type CampaignDoc, type Settings } from './database'
import { Art, background, Icon, Rich, safeImage } from './UI'
import { useResource } from './useResource'
import { useUser } from './auth'
import * as api from './api'

const steps = ['Identidade', 'Visual', 'Regras', 'Revisão']
const themes: Record<string, [string, string]> = {
  'Limiar Original': ['#b398ff', '#51408c'],
  Sangue: ['#ff777b', '#8d142c'],
  Morte: ['#c7d2c9', '#465955'],
  Conhecimento: ['#ffd075', '#8c530b'],
  Energia: ['#d489ff', '#a61de0'],
  Medo: ['#b4d2f0', '#444864'],
  Abismo: ['#62e3ee', '#15498d'],
  Personalizado: ['#b398ff', '#51408c'],
}
export async function image(file: File, icon: boolean, limit = 80000) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw new Error('Use PNG, JPG ou WebP de até 8 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, (icon ? limit < 80000 ? 192 : 256 : 1920) / bitmap.width, (icon ? limit < 80000 ? 192 : 256 : 1080) / bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const q of [0.89, 0.76, 0.6, 0.45, 0.3]) {
      const url = canvas.toDataURL('image/webp', q)
      if (url.startsWith('data:image/webp;') && url.length <= (icon ? limit : 650000)) return url
    }
    throw new Error('Escolha uma imagem menor ou com menos detalhes.')
  } finally {
    bitmap.close()
  }
}
type Change = (patch: Partial<Settings>) => void
function Images({
  s,
  change,
  working,
  fail,
}: {
  s: Settings
  change: Change
  working: (v: boolean) => void
  fail: (msg: string) => void
}) {
  const [busy, wait] = useState(false)
  return (
    <div className="uploads">
      {(['cover', 'wall', 'icon'] as const).map((key, index) => (
        <div key={key} className="upload">
          <label>
            {safeImage(s[key]) ? <img alt="" src={s[key]} /> : <Icon name="plus" />}
            {['Capa', 'Imagem de fundo', 'Ícone'][index]}
            <input
              disabled={busy}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (!file) return
                working(true)
                wait(true)
                fail('')
                try {
                  change({ [key]: await image(file, key === 'icon') })
                } catch (err) {
                  fail(err instanceof Error && !(err instanceof DOMException) ? err.message : 'Imagem inválida.')
                } finally {
                  working(false)
                  wait(false)
                }
              }}
            />
          </label>
          {s[key] && (
            <button disabled={busy} className="quiet" onClick={() => change({ [key]: '' })}>
              Remover
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
function Description({ text, change }: { text: string; change: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  function apply(prefix: string, suffix = '') {
    const el = ref.current!,
      a = el.selectionStart,
      b = el.selectionEnd
    const content = text.slice(a, b) || 'Texto'
    const insert = suffix
      ? prefix + content + suffix
      : (a && text[a - 1] !== '\n' ? '\n' : '') +
        content
          .split('\n')
          .map((l) => prefix + l)
          .join('\n')
    if (text.length + insert.length - b + a > 2000) return
    change(text.slice(0, a) + insert + text.slice(b))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + insert.indexOf(content), a + insert.indexOf(content) + content.length)
    })
  }
  return (
    <div className="stack compact">
      <label htmlFor="description">Descrição</label>
      <div className="format">
        <button aria-label="Negrito" onClick={() => apply('**', '**')}>
          <b>B</b>
        </button>
        <button aria-label="Itálico" onClick={() => apply('_', '_')}>
          <i>I</i>
        </button>
        <button onClick={() => apply('# ')}>Título</button>
        <button onClick={() => apply('- ')}>Lista</button>
        <input type="color" aria-label="Cor do texto selecionado" defaultValue="#b398ff" id="rich-color" />
        <button
          onClick={() =>
            apply('[' + (document.getElementById('rich-color') as HTMLInputElement).value + ']', '[/]')
          }
        >
          Aplicar cor
        </button>
      </div>
      <textarea
        id="description"
        rows={5}
        ref={ref}
        maxLength={2000}
        value={text}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  )
}
export function Preview({ doc, gm }: { doc: CampaignDoc; gm: string }) {
  const s = doc.settings
  return (
    <aside className="preview stack" style={background(s)}>
      <p className="overline">
        <Icon name="seal" /> Prévia da campanha
      </p>
      <div className="preview-scene">
        <Art s={s} wall />
        <div className="mini-banner">
          <Art s={s} />
          <div>
            {safeImage(s.icon) && <img className="insignia" alt="" src={s.icon} />}
            <p className="overline">{s.subtitle || s.theme}</p>
            <h2>{doc.name || 'Sua campanha'}</h2>
            <p>{s.synopsis}</p>
          </div>
        </div>
        <div className="preview-body stack">
          <p>
            <Icon name="users" /> Mestre · {gm}
          </p>
          <p>
            Até {s.players} jogadores · {s.multiple ? s.slots : 1} agente(s) por jogador
          </p>
          <p>
            Nível {s.level} · NEX {s.nex}% · {s.resource}
          </p>
          {s.start && <p>Início · {s.start.split('-').reverse().join('/')}</p>}
          <Rich text={doc.description} />
        </div>
      </div>
    </aside>
  )
}
export function CreateCampaign() {
  const saved = useResource(useCallback(api.draft, []))
  if (saved.value === undefined) return saved.fallback
  return <CampaignWizard draft={saved.value} />
}
export function CampaignWizard({
  campaign,
  draft = null,
  close,
}: {
  campaign?: Campaign
  draft?: CampaignDoc | null
  close?: () => void
}) {
  const user = useUser(),
    navigate = useNavigate()
  const gm = campaign?.gm_name || String(user.user_metadata?.display_name || 'Agente')
  const [doc, set] = useState<CampaignDoc>(
    () =>
      draft || {
        key: crypto.randomUUID(),
        name: campaign?.name || '',
        description: campaign?.description || '',
        settings: campaign?.settings || defaults,
      },
  )
  const [step, go] = useState(0),
    [busy, wait] = useState(false),
    [processing, working] = useState(false),
    [error, fail] = useState('')
  const [status, show] = useState(draft ? 'Rascunho recuperado' : '')
  const chain = useRef(Promise.resolve()),
    revision = useRef(0),
    creating = useRef(false)
  const current = useRef(doc),
    dirty = useRef(false)
  const s = doc.settings
  function update(patch: Partial<CampaignDoc>) {
    dirty.current = true
    current.current = { ...current.current, ...patch }
    set(current.current)
    fail('')
  }
  function change(patch: Partial<Settings>) {
    update({ settings: { ...current.current.settings, ...patch } })
  }
  function save() {
    const item = current.current,
      token = ++revision.current
    show('Salvando rascunho…')
    chain.current = chain.current
      .then(() => api.saveDraft(user.id, item))
      .then(() => {
        if (token === revision.current && item === current.current) {
          dirty.current = false
          show('Rascunho salvo na conta')
        }
      })
      .catch(() => {
        if (token === revision.current) show('Não foi possível salvar o rascunho. Tente novamente.')
      })
    return chain.current
  }
  useEffect(() => {
    if (campaign || !dirty.current) return
    const timer = setTimeout(() => {
      if (!creating.current) void save()
    }, 800)
    return () => clearTimeout(timer)
  }, [doc, campaign])
  useEffect(
    () => () => {
      if (!campaign && dirty.current && !creating.current) void save()
    },
    [campaign],
  )
  function stepTo(n: number) {
    if (n > 0 && !doc.name.trim()) {
      fail('Informe o nome da campanha.')
      go(0)
      return
    }
    if (
      n === 3 &&
      (s.nex > s.maxNex ||
        s.players < 1 ||
        s.players > 100 ||
        s.level < 1 ||
        s.level > 99 ||
        s.slots < 1 ||
        s.slots > 10 ||
        s.nex < 0 ||
        s.maxNex > 100)
    ) {
      fail('Confira os limites de jogadores, agentes, NEX e nível.')
      go(2)
      return
    }
    fail('')
    go(n)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  async function publish() {
    if (creating.current || processing) return
    creating.current = true
    wait(true)
    fail('')
    try {
      await chain.current
      const id = await api.saveCampaign(doc, campaign?.id)
      dirty.current = false
      if (close) close()
      else navigate('/campanhas/' + id, { replace: true, state: { notice: 'Campanha criada.' } })
    } catch (e) {
      fail(api.explain(e))
      wait(false)
      creating.current = false
    }
  }
  function range(key: 'opacity' | 'blur' | 'dark' | 'x' | 'y' | 'zoom', label: string, min = 0, max = 100) {
    return (
      <label>
        {label} · {s[key]}
        {key === 'blur' ? ' px' : '%'}
        <input
          type="range"
          min={min}
          max={max}
          value={s[key]}
          onChange={(e) => change({ [key]: Number(e.target.value) })}
        />
      </label>
    )
  }
  function number(key: 'level' | 'nex' | 'players' | 'slots' | 'maxNex', label: string, min = 0, max = 100) {
    return (
      <label>
        {label}
        <input
          type="number"
          min={min}
          max={max}
          value={key === 'slots' && !s.multiple ? 1 : s[key]}
          disabled={key === 'slots' && !s.multiple}
          onChange={(e) => change({ [key]: Math.trunc(Number(e.target.value)) })}
        />
      </label>
    )
  }
  function check(key: 'manualAgents' | 'manualPlayers' | 'multiple' | 'publicInfo', label: string) {
    return (
      <label className="check">
        <input type="checkbox" checked={s[key]} onChange={(e) => change({ [key]: e.target.checked })} />
        {label}
      </label>
    )
  }
  return (
    <div className="stack entrance">
      <div className="row">
        <div>
          <p className="overline">Etapa 0{step + 1} / 04</p>
          <h1>{campaign ? 'Configurar campanha' : 'Nova campanha'}</h1>
        </div>
        {campaign ? (
          <Link to={'/campanhas/' + campaign.id}>Cancelar edição</Link>
        ) : (
          <Link to="/campanhas">Voltar às campanhas</Link>
        )}
      </div>
      <div className="steps">
        {steps.map((label, i) => (
          <button
            key={label}
            aria-current={step === i ? 'step' : undefined}
            disabled={busy || processing}
            onClick={() => stepTo(i)}
          >
            <span>0{i + 1}</span>
            {label}
          </button>
        ))}
      </div>
      <div className="wizard">
        <fieldset disabled={busy} className="card stack">
          <h2>
            {['Identidade da campanha', 'Personalização visual', 'Regras da campanha', 'Revisar campanha'][step]}
          </h2>
          {!step && (
            <>
              <label>
                Nome da campanha
                <input
                  maxLength={100}
                  required
                  value={doc.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label>
                Subtítulo
                <input maxLength={140} value={s.subtitle} onChange={(e) => change({ subtitle: e.target.value })} />
              </label>
              <div className="split">
                <label>
                  Mestre
                  <input readOnly value={gm} />
                </label>
                <label>
                  Data de início
                  <input type="date" value={s.start} onChange={(e) => change({ start: e.target.value })} />
                </label>
              </div>
              <label>
                Sinopse
                <textarea
                  rows={3}
                  value={s.synopsis}
                  maxLength={1200}
                  onChange={(e) => change({ synopsis: e.target.value })}
                />
              </label>
              <label>Próxima sessão (horário da mesa)
                <input type="datetime-local" value={s.nextSession} onChange={e => change({ nextSession: e.target.value })} />
              </label>
              <label>Aviso do mestre para participantes
                <textarea maxLength={1500} rows={2} value={s.announcement} onChange={e => change({ announcement: e.target.value })} />
              </label>
              <Description text={doc.description} change={(description) => update({ description })} />
            </>
          )}
          {step <= 1 && (
            <>
              <Images s={s} change={change} working={working} fail={fail} />
              <small>PNG, JPG ou WebP de até 8 MB. Fundo otimizado para até 1920 × 1080.</small>
            </>
          )}
          {step === 1 && (
            <>
              <div className="swatches">
                {Object.entries(themes).map(([name, [primary, secondary]]) => (
                  <button
                    key={name}
                    aria-pressed={s.theme === name}
                    onClick={() =>
                      change(name === 'Personalizado' ? { theme: name } : { theme: name, primary, secondary })
                    }
                  >
                    <i style={{ background: `linear-gradient(120deg,${primary},${secondary})` }} />
                    {name}
                  </button>
                ))}
              </div>
              <div className="split">
                {(['primary', 'secondary'] as const).map((k) => (
                  <label key={k}>
                    Cor {k === 'primary' ? 'principal' : 'secundária'}
                    <input
                      type="color"
                      value={s[k]}
                      onChange={(e) => change({ [k]: e.target.value, theme: 'Personalizado' })}
                    />
                  </label>
                ))}
                {range('opacity', 'Opacidade do painel')}
                {range('blur', 'Desfoque do fundo', 0, 24)}
                {range('dark', 'Escurecimento')}
                {range('zoom', 'Recorte', 100, 250)}
                {range('x', 'Posição horizontal')}
                {range('y', 'Posição vertical')}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              {check('multiple', 'Permitir múltiplos personagens')}
              <div className="split">
                {number('players', 'Máximo de jogadores', 1)}
                {number('slots', 'Agentes por jogador', 1, 10)}
                {number('level', 'Nível sugerido', 1, 99)}
                {number('nex', 'NEX inicial sugerido (%)')}
                {number('maxNex', 'NEX máximo para entrada (%)')}
                <label>
                  Recurso da campanha
                  <select value={s.resource} onChange={(e) => change({ resource: e.target.value })}>
                    <option>PD</option>
                    <option>PE</option>
                  </select>
                </label>
              </div>
              <small>
                Nível e NEX iniciais são sugestões. O máximo é aplicado ao vincular e aprovar um agente.
              </small>
              {check('manualPlayers', 'Aprovar manualmente novos participantes')}
              {check('manualAgents', 'Aprovar manualmente os agentes')}
              {check('publicInfo', 'Exibir descrição no convite e resumo dos agentes aos membros')}
              <label>
                Regras personalizadas
                <textarea
                  rows={6}
                  maxLength={8000}
                  value={s.rules}
                  onChange={(e) => change({ rules: e.target.value })}
                />
              </label>
            </>
          )}
          {step === 3 && (
            <>
              <h3>{doc.name}</h3>
              <p>
                {s.theme} · NEX máximo de entrada {s.maxNex}%
              </p>
              <p>Participantes · {s.manualPlayers ? 'Aprovação manual' : 'Entrada por convite'}</p>
              <p>Agentes · {s.manualAgents ? 'Aprovação manual' : 'Vínculo imediato'}</p>
              <p>
                {s.publicInfo ? 'Resumo público habilitado' : 'Resumos privados'}. Só o proprietário e o mestre
                podem consultar a ficha vinculada.
              </p>
              <p className="prose">{s.rules}</p>
              <button onClick={() => stepTo(0)}>Editar informações</button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {status && <small aria-live="polite">{status}</small>}
          <div className="actions">
            {step > 0 && (
              <button disabled={processing} onClick={() => stepTo(step - 1)}>
                Voltar
              </button>
            )}
            {!campaign && (
              <button disabled={processing} onClick={() => void save()}>
                Salvar rascunho
              </button>
            )}
            {step < 3 ? (
              <button className="primary" disabled={processing} onClick={() => stepTo(step + 1)}>
                Continuar <Icon name="arrow" />
              </button>
            ) : (
              <button className="primary" disabled={processing} onClick={publish}>
                {busy ? 'Salvando…' : campaign ? 'Salvar alterações' : 'Criar campanha'}
              </button>
            )}
          </div>
        </fieldset>
        <Preview doc={doc} gm={gm} />
      </div>
    </div>
  )
}
