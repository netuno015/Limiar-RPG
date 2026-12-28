import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useUser, Logout } from './auth'
import { LiveMurals } from './Murals'
import { DeviceTransfers } from './Transfers'
import { Icon, Modal, date, record } from './UI'
import { useResource } from './useResource'
import { myLibrary } from './Sheets'
import * as api from './api'
import emblem from '../../assent/limiar.webp?no-inline'
import wordmark from '../../assent/limiar.svg?no-inline'

type Ruleset = {
  classes: Record<string, { name: string; description: string }>
  evaluate: (key: string, nex: number) => { rows: {
    level: number; nex: number; benefits: { name: string; value?: string; cost?: string }[]
  }[] }
}
type Themes = {
  validate: (input: unknown) => { effects: { performance: boolean; animations: boolean }; colors: Record<string,string> }
  typeCSS: (theme: unknown, selectors: Record<string,string>) => string
}
declare global {
  interface Window { LimiarClasses: Ruleset; LimiarTemas: Themes }
}

const links = [
  ['/agentes', 'Agentes', 'users'], ['/campanhas', 'Campanhas', 'map'],
  ['/ameacas', 'Ameaças', 'eye'], ['/regras', 'Regras de classe', 'book'],
] as const
export function Brand() {
  return <Link className="brand" to="/" aria-label="Limiar RPG">
    <img className="brand-mark" src={emblem} alt="" width="84" height="84" />
    <span><img className="brand-name" src={wordmark} alt="LIMIAR" width="168" height="45" /><small>RPG</small></span>
  </Link>
}

function Finder({ kind }: { kind: string }) {
  const { id } = useUser()
  const [query, search] = useState('')
  const { value, fallback } = useResource(useCallback(() => myLibrary(id), [id]))
  if (!value) return fallback
  if (kind === 'Notificações') return <div className="stack">
    {!value.campaigns.length && <p>Nenhuma atividade nas suas campanhas.</p>}
    {value.campaigns.map(c => <Link to={'/campanhas/' + c.id} className="card" key={c.id}>
      <strong>{c.name}</strong>{c.settings.announcement || c.activity || 'Campanha atualizada'}
      <small>{date(c.updated_at)}</small>
    </Link>)}
  </div>
  const quick = [
    ...links.map(([path, name]) => ({ path, name })),
    { path: '/agentes/novo', name: 'Novo agente' }, { path: '/campanhas/nova', name: 'Nova campanha' },
    ...value.characters.map(c => ({ path: '/fichas/' + c.id, name: c.name })),
    ...value.campaigns.map(c => ({ path: '/campanhas/' + c.id, name: c.name })),
  ]
  const fold = (s: string) => s.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const results = quick.filter(item => fold(item.name).includes(fold(query)))
  return <div className="stack">
    <input autoFocus type="search" aria-label="Pesquisar no Limiar" placeholder="Agentes, campanhas ou ações" value={query} onChange={e => search(e.target.value)}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.closest('dialog')?.dispatchEvent(new Event('cancel')) } }} />
    {!results.length && <p>Nenhum resultado.</p>}
    {results.map(item => <Link className="row" key={item.path} to={item.path}>{item.name} <Icon name="arrow"/></Link>)}
  </div>
}

function themeStyle(owner: string, path: string) {
  let current = true
  const tag = document.createElement('style')
  document.head.append(tag)
  const root = document.documentElement
  // Só a biblioteca do dono autenticado participa da aparência do portal.
  const render = (raw: unknown) => {
    if (!current) return
    const theme = window.LimiarTemas.validate(record(raw).default ?? {})
    const view = path.startsWith('/campanhas') ? 'campaigns' : path === '/ameacas' ? 'threats' : ''
    const selectors = {
      ...(view ? { [view]: '.portal-body :is(h1,h2,h3,p,small,.button,summary)' } : {}),
      threats: '.bestiary :is(h1,h2,h3,p,small,.button,summary)',
    }
    tag.textContent = window.LimiarTemas.typeCSS(theme, selectors)
    root.dataset.reduced = String(theme.effects.performance || !theme.effects.animations)
    root.style.setProperty('--theme-text', theme.colors.text!)
    for (const job of ['combatente','especialista','ocultista']) root.style.setProperty('--' + job, theme.colors[job]!)
  }
  try {
    const local = JSON.parse(localStorage.getItem('limiar-aparencia-v1:portal-' + owner) || 'null')
    if (local?.library) render(local.library)
  } catch { /* Sem cache. */ }
  if (!path.startsWith('/fichas/')) void api.appearance(owner).then(data => render(data.library)).catch(() => {})
  return () => {
    current = false
    tag.remove()
    delete root.dataset.reduced
    root.style.removeProperty('--theme-text')
    for (const job of ['combatente','especialista','ocultista']) root.style.removeProperty('--' + job)
  }
}

export function Frame() {
  const user = useUser()
  const location = useLocation()
  const [modal, open] = useState('')
  const [zoom, scale] = useState(() => {
    try { return Math.min(125, Math.max(85, Number(localStorage.getItem('scale:' + user.id)) || 100)) }
    catch { return 100 }
  })
  const display = user.user_metadata?.display_name
  const name = typeof display === 'string' ? display : 'Agente'
  useEffect(() => {
    open('')
    return themeStyle(user.id, location.pathname)
  }, [user.id, location.key])
  useEffect(() => {
    const root = document.documentElement
    root.style.zoom = String(zoom / 100)
    try { localStorage.setItem('scale:' + user.id, String(zoom)) } catch { /* Sessão privada. */ }
    return () => { root.style.removeProperty('zoom') }
  }, [zoom, user.id])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      open('Busca rápida')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  function appearance() {
    const frame = document.querySelector('iframe')
    const button = frame?.contentDocument?.querySelector<HTMLButtonElement>('[data-action="theme"]')
    if (button && frame?.title === 'Ficha completa') button.click()
    else open('Personalização')
  }
  return <>
    <header className="dock">
      <Brand />
      <nav aria-label="Navegação principal">
        {links.map(([path, label, glyph]) => <NavLink to={path} key={path} className={({ isActive }) =>
          isActive || path === '/agentes' && location.pathname.startsWith('/fichas/') ? 'active' : ''}>
          <Icon name={glyph} />{label}
        </NavLink>)}
      </nav>
      <div className="tools">
        <button title="Busca rápida (Ctrl + K)" aria-label="Busca rápida" onClick={() => open('Busca rápida')}><Icon name="search" /></button>
        <button title="Notificações" onClick={() => open('Notificações')}><Icon name="bell" /></button>
        <button title="Personalização" onClick={appearance}><Icon name="sliders" /></button>
        <button className="profile" title="Perfil e configurações" onClick={() => open('Perfil e configurações')}>{name.charAt(0).toUpperCase()}</button>
        <Logout />
      </div>
    </header>
    <div className="portal-body"><DeviceTransfers key={user.id}><LiveMurals><Outlet /></LiveMurals></DeviceTransfers></div>
    {modal && <Modal title={modal} close={() => open('')}>
      {modal === 'Perfil e configurações' ? <>
        <h3>{name}</h3>
        <label>Escala do portal · {zoom}%<input type="range" min="85" max="125" step="5" value={zoom} onChange={e => scale(+e.target.value)} /></label>
        <button onClick={() => scale(100)}>Voltar a 100%</button>
        {document.fullscreenEnabled && <button onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>Alternar tela cheia</button>}
        <button onClick={() => open('Personalização')}>Personalização</button>
      </> : modal === 'Personalização' ? <>
        <p>Abra a ficha de um agente e escolha Personalização para editar cores, tipografia e efeitos. O tema padrão também define as fontes de campanhas e ameaças no portal.</p>
        <Link className="button primary" to="/agentes">Escolher agente</Link>
      </> : <Finder kind={modal} />}
    </Modal>}
  </>
}

export function Rules() {
  const rules = window.LimiarClasses
  const [job, pick] = useState('combatente')
  const selected = rules.classes[job]!
  return <section className="stack entrance">
    <div className="landscape"><p className="overline">Guia de progressão</p><h1>Regras de classe</h1>
      <p>{selected.description}</p></div>
    <div className="actions">{Object.entries(rules.classes).map(([key, value]) =>
      <button key={key} aria-pressed={job === key} onClick={() => pick(key)}>{value.name}</button>)}</div>
    <div className="grid">{rules.evaluate(job, 99).rows.map(row =>
      <article className="card" key={row.nex}><small>Nível {row.level}</small><h2>NEX {row.nex}%</h2>
        {row.benefits.map((b,i) => <p key={i}>{b.name} {b.value || ''}{b.cost ? ' · ' + b.cost + ' PE' : ''}</p>)}
      </article>)}</div>
  </section>
}
