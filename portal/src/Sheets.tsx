import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useUser } from './auth'
import { useResource } from './useResource'
import * as api from './api'
import type { Character } from './database'

export function Sheets() {
  const { id } = useUser()
  const list = useResource(useCallback(() => api.characters(id), [id]))
  return <>
    <h1>Minhas fichas</h1>{list.fallback}
    <div className="grid">{list.value?.map(sheet =>
      <Link className="card tile" key={sheet.id} to={`/fichas/${sheet.id}`}><h2>{sheet.name}</h2><span>Abrir ficha →</span></Link>
    )}</div>
    <Editor />
  </>
}
export function Sheet() {
  const { id = '' } = useParams()
  return <LoadSheet key={id} id={id} />
}
function LoadSheet({ id }: { id: string }) {
  const { value, fallback } = useResource(useCallback(() => api.character(id), [id]))
  return value ? <Editor sheet={value} /> : fallback
}
function Editor({ sheet }: { sheet?: Character }) {
  const owner = useUser()
  const canEdit = !sheet || sheet.owner_id === owner.id
  const navigate = useNavigate()
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canEdit || busy) return
    setBusy(true)
    fail('')
    const values = new FormData(e.currentTarget)
    try {
      const id = await api.saveCharacter(String(values.get('name')), String(values.get('notes')), sheet)
      if (!sheet) navigate('/fichas/' + id)
      else setSaved(true)
    } catch (error) { fail(api.explain(error)) }
    finally { setBusy(false) }
  }
  return <section className="card">
    <h2>{!sheet ? 'Nova ficha' : canEdit ? 'Editar ficha' : 'Ficha vinculada · Somente leitura'}</h2>
    <form onSubmit={submit} onChange={() => setSaved(false)}>
      <label>Nome do agente<input name="name" required readOnly={!canEdit} maxLength={100} defaultValue={sheet?.name} /></label>
      <label>Anotações<textarea name="notes" rows={6} readOnly={!canEdit} maxLength={20000}
        defaultValue={typeof sheet?.data.notes === 'string' ? sheet.data.notes : ''} /></label>
      {error && <p role="alert">{error}</p>}{saved && <p role="status">Ficha salva.</p>}
      {canEdit && <button className="primary" disabled={busy}>Salvar ficha</button>}
    </form>
  </section>
}
