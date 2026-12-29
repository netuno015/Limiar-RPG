import { useEffect, useState } from 'react'
import type { AgentLink, AgentStatus } from './database'
import { supabase } from './supabase'
import { Icon, record } from './UI'
import './agentStatus.css'

type Values = Record<string, unknown>
type Gauge = { current: number; max: number }
type Reading = { hp: Gauge | null; effort: Gauge | null; sanity: Gauge | null; dt: number | null }
type Card = AgentLink & { reading?: Reading }
type Panel = { campaign: string; cards: Card[] | null; error: boolean }
declare global {
  interface Window {
    LimiarMotor: { difficulty(sheet: Values): { total: number } }
    LimiarOrigens: { sanity(sheet: Values): Gauge | null }
  }
}

function gauge(input: unknown): Gauge | null {
  const { current, max } = record(input)
  if (typeof current !== 'number' || typeof max !== 'number' || max < 0 ||
      !Number.isSafeInteger(current) || !Number.isSafeInteger(max)) return null
  return { current, max }
}

function toCard({ id, user_id, name, stats }: AgentStatus): Card {
  const data = record(stats)
  const job = record(data.identity).class
  const progress = record(data.progress)
  const resources = record(data.resources)
  const hasNex = Number.isSafeInteger(progress.nex)
  // Aplicar os mesmos modificadores da ficha. Um dado incompleto não zera os demais.
  let dt = null, sanity = null
  if (Number.isSafeInteger(progress.pd) && Number.isSafeInteger(record(data.attributes).PRE)) {
    try {
      const total = window.LimiarMotor.difficulty(data).total
      if (Number.isSafeInteger(total)) dt = total
    } catch { /* Efeitos de uma ficha antiga podem precisar de revisão. */ }
  }
  if (hasNex && typeof job === 'string') {
    try { sanity = gauge(window.LimiarOrigens.sanity(data)) }
    catch { /* A sanidade depende da classe e da origem. */ }
  }
  return {
    id, user_id, name, pending: false, class: typeof job === 'string' ? job : null,
    nex: hasNex ? String(progress.nex) : null,
    reading: { hp: gauge(resources.hp), effort: gauge(resources.determination), sanity, dt },
  }
}

export function useAgentPanel(campaign: string | null, original: AgentLink[]) {
  const [panel, setPanel] = useState<Panel>()
  const [live, setLive] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    setPanel(undefined)
    setLive(false)
    if (!campaign) return
    const client = supabase()
    let stopped = false, busy = false, again = false, connected = false, failed = false
    const request = new AbortController()
    async function read() {
      if (stopped || !campaign) return
      if (busy) { again = true; return }
      busy = true
      try {
        const { data, error } = await client.rpc('campaign_agent_status', { p_id: campaign })
          .abortSignal(request.signal)
        if (error || !data) throw error
        if (stopped || again) return
        failed = false
        setPanel({ campaign, cards: data.map(toCard), error: false })
      } catch {
        failed = true
        if (!stopped) setPanel({ campaign, cards: null, error: true })
      } finally {
        busy = false
        if (again && !stopped) { again = false; void read() }
      }
    }
    // Um aviso só invalida a leitura. O servidor revalida o mestre e cada vínculo.
    const filter = { schema: 'public', table: 'campaign_agent_updates', filter: 'campaign_id=eq.' + campaign }
    const channel = client.channel('agentes-' + campaign)
      .on('postgres_changes', { ...filter, event: 'INSERT' }, () => void read())
      .on('postgres_changes', { ...filter, event: 'UPDATE' }, () => void read())
      .subscribe(status => {
        if (stopped) return
        connected = status === 'SUBSCRIBED'
        setLive(connected)
        if (connected) void read()
      })
    void read()
    const wake = () => { if (!document.hidden) void read() }
    const timer = window.setInterval(() => { if (!connected || failed) wake() }, 12000)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      stopped = true
      request.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      void client.removeChannel(channel)
    }
  }, [campaign, attempt])

  const current = campaign && panel?.campaign === campaign ? panel : undefined
  const cards: Card[] = current?.cards
    ? [...current.cards, ...original.filter(a => a.pending && !current.cards?.some(c => c.id === a.id))]
    : original
  return { cards, live, error: current?.error, loading: !!campaign && !current, retry: () => retry(n => n + 1) }
}

const resources = [
  ['hp', 'PV', 'Vida', 'vitality'],
  ['effort', 'PE', 'Pontos de esforço', 'effort'],
  ['sanity', 'SAN', 'Sanidade', 'sanity'],
] as const

export function AgentMeters({ reading, alternative=false }: { reading: Reading; alternative?:boolean }) {
  return <div className="agent-vitals">
    {resources.map(([key, baseLabel, baseTitle, icon]) => {
      if(alternative && key==='sanity')return null
      const label=alternative&&key==='effort'?'PD':baseLabel
      const title=label==='PD'?'Pontos de determinação':baseTitle
      const value = reading[key]
      const percent = value?.max ? Math.min(100, Math.max(0, value.current * 100 / value.max)) : 0
      return <div className={'agent-gauge ' + key} key={key} title={title}>
        <span><Icon name={icon} />{label}</span>
        <div className="agent-track" aria-hidden="true"><i style={{ width: percent + '%' }} /></div>
        <b role="img" aria-label={title + (value ? ` ${value.current} de ${value.max}` : ' indisponível')}>
          {value ? <>{value.current}<small> / {value.max}</small></> : '—'}
        </b>
      </div>
    })}
  </div>
}

export function Difficulty({ value }: { value: number | null }) {
  return <span className="agent-dt" title="Dificuldade do teste">
    <Icon name="shield" /> DT <strong>{value ?? '—'}</strong>
  </span>
}
