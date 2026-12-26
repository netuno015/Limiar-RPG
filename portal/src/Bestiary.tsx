import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { useUser } from './auth'
import { useResource } from './useResource'
import { campaigns, readCampaign } from './api'
import type { Threat } from './database'
import { Modal, Pentagram, attrs, record, safeImage } from './UI'
import { image } from './CampaignWizard'
import shadow from '../../assent/retrato.jpg?no-inline'

const fields = { element: 'Elemento', type: 'Tipo', size: 'Tamanho', vd: 'VD', hp: 'Vida', defense: 'Defesa',
  presence: 'Presença perturbadora', resist: 'Resistências', immune: 'Imunidades', phases: 'Fases', abilities: 'Habilidades' }
const stats = [...attrs, 'vd', 'hp', 'defense']
const prefix = 'LIMIAR/AMEACA/1\n'
const elements = ['Sangue', 'Morte', 'Conhecimento', 'Energia', 'Medo', 'Varia']
function decode(details: string): Record<string,string> {
  if (details.startsWith(prefix)) {
    try {
      const d = record(JSON.parse(details.slice(prefix.length)))
      const keys = [...Object.keys(fields), ...attrs, 'photo', 'notes']
      if (typeof d.notes === 'string' && Object.keys(d).every(k => keys.includes(k) && typeof d[k] === 'string'))
        return d as Record<string,string>
    } catch { /* Fichas antigas continuam sendo texto livre. */ }
  }
  return { notes: details }
}
export function ThreatFields({ value, update }: { value: string; update: (s:string) => void }) {
  const data = decode(value)
  const [error, set] = useState('')
  const [busy, wait] = useState(false)
  function change(k: string, v: string) {
    const next = { ...data, [k]: v }
    update(Object.keys(next).length > 1 ? prefix + JSON.stringify(next) : v)
  }
  return <>
    <fieldset className="threat-fields" disabled={busy}>
      <legend>Dados privados do mestre</legend>
      {Object.entries(fields).map(([k, label]) => <label key={k}>{label}
        {k === 'element' ? <select value={data[k] || ''} onChange={e => change(k,e.target.value)}>
          <option value="">Sem elemento</option>{elements.map(el => <option key={el}>{el}</option>)}
        </select> : k === 'abilities' ? <textarea value={data[k] || ''} onChange={e => change(k,e.target.value)} /> :
        <input type={stats.includes(k) ? 'number' : 'text'} min={0} max={99999} maxLength={250}
          value={data[k] || ''} onChange={e => change(k, e.target.value)} />}
      </label>)}
      {attrs.map(k => <label key={k}>{k}<input type="number" min="0" max="99" value={data[k] || ''} onChange={e => change(k,e.target.value)} /></label>)}
      <label>Imagem para apresentação
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e => {
          const file = e.target.files?.[0]
          if (!file) return
          wait(true); set('')
          try { change('photo', await image(file,true,7400)) }
          catch { set('Escolha uma imagem menor em JPG, PNG ou WebP.') }
          finally { wait(false) }
        }} />
      </label>
      {data.photo && <button type="button" onClick={() => change('photo','')}>Remover imagem</button>}
      <label>Descrição, atributos e ataques
        <textarea rows={4} maxLength={12000} value={data.notes} onChange={e => change('notes',e.target.value)} />
      </label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Preparando imagem…</p>}
    <small>{value.length} / 12000 caracteres, incluindo a imagem.</small>
    {value.length > 12000 && <p role="alert">Reduza a descrição ou remova a imagem para salvar.</p>}
  </>
}

export function Creature({ t }: { t: Threat }) {
  const [present, show] = useState(false)
  const d = decode(t.details)
  const src = safeImage(d.photo) || shadow
  return <article className="creature stack" data-element={d.element}>
    <div className="scene"><img src={src} alt="" /><span className="badge">VD {d.vd || '—'}</span><h3>{t.name}</h3></div>
    <p>{[d.element,d.type,d.size].filter(Boolean).join(' · ') || 'Elemento desconhecido'}</p>
    <div className="row"><strong>Vida {d.hp || '—'}</strong><strong>Defesa {d.defense || '—'}</strong></div>
    {!!Number(d.hp) && <meter aria-label="Vida inicial" min={0} max={Number(d.hp)} value={Number(d.hp)}/>}
    <details><summary>Ficha do mestre</summary>
      <Pentagram values={attrs.map(k => Math.min(99, Math.max(0, Number(d[k]) || 0)))} />
      {(['presence','resist','immune','phases'] as const).map(k => d[k] && <div className="fact" key={k}><b>{fields[k]}</b><p>{d[k]}</p></div>)}
      {d.abilities && <details><summary>Habilidades</summary><p className="prose">{d.abilities}</p></details>}
      <p className="prose">{d.notes}</p>
    </details>
    <button onClick={() => show(true)}>Apresentar criatura</button>
    {present && <Modal title={t.name} close={() => show(false)} wide>
      <div className="presentation"><img alt={t.name} src={src}/></div>
    </Modal>}
  </article>
}

export function Bestiary() {
  const user = useUser()
  const [q, set] = useState('')
  const { value, fallback } = useResource(useCallback(async () => {
    const list = (await campaigns()).filter(c => c.gm_id === user.id)
    const result = []
    for (const group of list) {
      const full = await readCampaign(group.id)
      if (full.gm_id === user.id) result.push({ id: full.id, name: full.name, threats: full.threats })
    }
    return result
  }, [user.id]))
  if (!value) return fallback
  return <section className="bestiary stack entrance">
    <div className="landscape"><p className="overline">Arquivo do mestre</p><h1>Ameaças</h1>
      <p>Somente as criaturas das campanhas que você mestra.</p></div>
    {!value.length ? <Link to="/campanhas/nova">Criar campanha para cadastrar ameaças</Link> :
      <input type="search" aria-label="Pesquisar ameaça" placeholder="Pesquisar ameaça" value={q} onChange={e => set(e.target.value)} />}
    {value.map(c => <section key={c.id} className="stack">
      <div className="row"><h2>{c.name}</h2><Link to={'/campanhas/'+c.id+'?aba=ameacas'}>Gerenciar ameaças</Link></div>
      {!c.threats.length && <p>Esta campanha ainda não tem criaturas.</p>}
      <div className="collection">{c.threats.filter(t => t.name.toLowerCase().includes(q.toLowerCase())).map(t => <Creature t={t} key={t.id} />)}</div>
    </section>)}
  </section>
}
