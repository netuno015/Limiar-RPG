import { useEffect, useRef, type ReactNode, type CSSProperties } from 'react'
import type { Character, Settings } from './database'
import gate from '../../assent/eclipse.webp?no-inline'

const icons = {
  vitality: 'M12 21 3.5 12.5A5.5 5.5 0 0 1 12 5.6a5.5 5.5 0 0 1 8.5 6.9Z',
  effort: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  sanity: 'M12 6C12 1 5 2 5 7 1 8 1 14 4 15 3 20 9 23 12 19 15 23 21 20 20 15 23 14 23 8 19 7 19 2 12 1 12 6ZM12 6v13M5 7q0 3 3 3M19 7q0 3-3 3M4 15q3-2 4 1M20 15q-3-2-4 1',
  evidence: 'M3 4h18v16H3zM3 16l5-5 4 4 4-5 5 6M12 8h.1',
  document: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h6',
  audio: 'M3 10v4m4-9v14m5-17v20m5-16v12m4-8v4',
  pinned: 'M4 4h16v11l-5 5H4zM15 20v-5h5M8 9h8m-8 3h4',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  thread: 'M7 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M22 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M7 5h8a3 3 0 0 1 0 6H9a3.5 3.5 0 0 0 0 7h8',
  present: 'M2 4h20v13H2zM12 17v4m-4 0h8M10 8l5 3-5 3z',
  archive: 'M3 3h18v5H3zM5 8v12h14V8m-10 4h6',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  minus: 'M5 12h14',
  back: 'M19 12H4m6-6-6 6 6 6',
  bell: 'M5 9a7 7 0 0 1 14 0v5l2 3H3l2-3zM10 21h4',
  shield: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM12 7v10',
  eye: 'M2 12Q12 -3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 1v6m0 10v6M1 12h6m10 0h6m-11 0h.1',
  plus: 'M12 5v14M5 12h14',
  cross: 'M6 6l12 12M6 18 18 6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',
  search: 'M18 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0ZM16 15l5 6',
  users: 'M13 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM2 21v-2q0-4 7-4t7 4v2M17 4q6 4 0 8M18 15q4 1 4 6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  seal: 'M12 2 3 17h18L12 2Zm0 20L3 7h18L12 22ZM12 9v6',
  sliders: 'M3 6h5m4 0h9M3 18h10m4 0h4M8 4h4v4H8zM13 16h4v4h-4z',
  dots: 'M5 12h.2M12 12h.2M19 12h.2',
}
export function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      className="glyph"
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={name === 'dots' ? 4 : 1.7}
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="row">
        <h2>{title}</h2>
        <button className="square quiet" aria-label="Fechar" onClick={close}>
          <Icon name="cross" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function date(value: string, short = false) {
  const d = new Date(value)
  return isNaN(d.valueOf())
    ? '—'
    : d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        ...(short ? {} : { year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      })
}
export function safeImage(v: unknown) {
  return typeof v === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : ''
}
export function background(s: Settings): CSSProperties {
  return {
    '--tint': /^#[\da-f]{6}$/i.test(s.primary) ? s.primary : '#b398ff',
    '--second': /^#[\da-f]{6}$/i.test(s.secondary) ? s.secondary : '#51408c',
    '--glass': Math.max(0, Math.min(100, s.opacity)) + '%',
  } as CSSProperties
}
export function Art({ s, wall = false }: { s: Settings; wall?: boolean }) {
  return (
    <div aria-hidden="true" className={wall ? 'art wallpaper' : 'art'}>
      <img
        alt=""
        src={safeImage(wall ? s.wall : s.cover) || gate}
        style={{
          objectPosition: `${s.x}% ${s.y}%`,
          transformOrigin: `${s.x}% ${s.y}%`,
          transform: `scale(${s.zoom / 100})`,
          filter: `blur(${wall ? s.blur : 0}px) brightness(${1 - s.dark / 120})`,
        }}
      />
    </div>
  )
}
export function Rich({ text }: { text: string }) {
  function tokens(line: string) {
    return line.split(/(\*\*[^*]+\*\*|_[^_]+_|\[#[0-9a-fA-F]{6}\][^\[]+\[\/\])/g).map((t, i) =>
      i % 2 === 0 ? (
        t
      ) : t.startsWith('**') ? (
        <strong key={i}>{t.slice(2, -2)}</strong>
      ) : t.startsWith('_') ? (
        <em key={i}>{t.slice(1, -1)}</em>
      ) : (
        <span key={i} style={{ color: t.slice(1, 8) }}>
          {t.slice(9, -3)}
        </span>
      ),
    )
  }
  return (
    <div className="rich">
      {text.split('\n').map((line, i) =>
        line.startsWith('# ') ? (
          <h3 key={i}>{tokens(line.slice(2))}</h3>
        ) : line.startsWith('- ') ? (
          <ul key={i}>
            <li>{tokens(line.slice(2))}</li>
          </ul>
        ) : (
          <p key={i}>{tokens(line) || ' '}</p>
        ),
      )}
    </div>
  )
}
export const attrs = ['FOR', 'AGI', 'INT', 'PRE', 'VIG']
export function record(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}
const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
const text = (x: unknown) => (typeof x === 'string' ? x : '')
const names = (x: unknown) => (Array.isArray(x) ? x.map((e) => text(record(e).name)).filter(Boolean) : [])
export function person(c: Character) {
  const d = c.data,
    i = record(d.identity),
    p = record(d.progress),
    a = record(d.attributes),
    r = record(d.resources)
  const res = (k: string) => {
    const v = record(r[k])
    return { current: num(v.current), max: num(v.max) }
  }
  const job = text(i.class) || 'Sem classe'
  const tone = job === 'Combatente' ? '#ff777f' : job === 'Especialista' ? '#62b8ff' : '#bd98ff'
  return {
    name: c.name,
    job,
    tone,
    avatar: safeImage(i.avatar),
    origin: text(i.origin) || 'Origem livre',
    level: num(p.level, 1),
    nex: num(p.nex),
    hp: res('hp'),
    pd: res('determination'),
    points: d.pointsLabel === 'PE' ? 'PE' : 'PD',
    attributes: attrs.map((k) => num(a[k], 1)),
    abilities: names(d.abilities),
    rituals: names(d.rituals),
    gear: [...names(d.inventory), ...names(d.attacks)],
  }
}
export function Bars({ agent }: { agent: ReturnType<typeof person> }) {
  return (
    <div className="meters">
      {[agent.hp, agent.pd].map(({ current, max }, i) => (
        <div key={i}>
          <div className="row">
            <span>{i ? (agent.points === 'PE' ? 'Esforço' : 'Determinação') : 'Vida'}</span>
            <b>{max ? current + ' / ' + max : '—'}</b>
          </div>
          <div className="meter">
            <i style={{ width: (max ? Math.min(100, Math.max(0, (100 * current) / max)) : 0) + '%' }} />
          </div>
        </div>
      ))}
    </div>
  )
}
export function Pentagram({ values }: { values: number[] }) {
  const point = (i: number, r: number) => [
    120 + Math.sin((i * 2 * Math.PI) / 5) * r,
    103 - Math.cos((i * 2 * Math.PI) / 5) * r,
  ]
  const ring = (radius: number[]) => radius.map((r, i) => point(i, r).join(',')).join(' ')
  return (
    <svg
      className="radar"
      viewBox="0 0 240 202"
      role="img"
      aria-label={attrs.map((k, i) => k + ' ' + values[i]).join(' · ')}
    >
      {[15, 30, 45, 60, 75].map((r) => (
        <polygon key={r} points={ring(attrs.map(() => r))} fill="none" stroke="#ffffff2b" />
      ))}
      <polygon
        points={ring(values.map((v) => (75 * Math.max(0, v)) / Math.max(5, ...values)))}
        fill="var(--tone)"
        fillOpacity=".3"
        stroke="var(--tone)"
        strokeWidth="2"
      />
      {attrs.map((k, i) => (
        <text
          key={k}
          textAnchor="middle"
          x={point(i, 98)[0]}
          y={point(i, 94)[1]! + 4}
          fill="currentColor"
          fontSize="11"
        >
          {k} {values[i]}
        </text>
      ))}
    </svg>
  )
}
