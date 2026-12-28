import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import * as api from './api'
import { useUser } from './auth'
import type { Character } from './database'
import { copyIntoAccount, hasDeviceSheets, identicalCopy, listLocal, onlineCopy, removeVerifiedLocal } from './localSheets'
import { Modal } from './UI'

type Entry = { agent: Character; selected: boolean; target?: Character; error?: string; verified: boolean }
const Transfers = createContext({ open: () => {}, revision: 0 })
export const useTransfers = () => useContext(Transfers)

export function DeviceTransfers({ children }: { children: ReactNode }) {
  const user = useUser()
  const [revision, update] = useState(0)
  const [visible, show] = useState(false)
  const [busy, wait] = useState(false)
  const [message, inform] = useState('')
  const [error, fail] = useState('')
  const [invalid, warn] = useState(0)
  const [entries, setEntries] = useState<Entry[]>([])
  const [removing, confirmRemoval] = useState<Entry>()
  const operation = useRef(0)

  async function scan(automatic: boolean) {
    const request = ++operation.current
    wait(true)
    inform('')
    fail('')
    warn(0)
    setEntries([])
    if (!automatic) show(true)
    try {
      const { agents, invalid } = await listLocal(user.id)
      if (request !== operation.current) return
      const online = agents.length ? await api.characters(user.id) : []
      if (request !== operation.current) return
      const rows = agents.map(agent => {
        const target = onlineCopy(agent, online)
        return { agent, target, selected: false, verified: !!target && identicalCopy(agent, target) }
      })
      warn(invalid)
      setEntries(rows)
      if (invalid || rows.some(r => !r.target)) show(true)
    } catch (e) {
      if (request !== operation.current) return
      fail(api.explain(e))
      show(true)
    } finally {
      if (request === operation.current) wait(false)
    }
  }

  useEffect(() => {
    if (hasDeviceSheets()) void scan(true)
    return () => { operation.current++ }
  }, [user.id])

  const pending = entries.filter(r => !r.target)
  const selected = pending.filter(r => r.selected)
  function patch(entry: Entry, values: Partial<Entry>) {
    setEntries(rows => rows.map(row => row.agent === entry.agent ? { ...row, ...values } : row))
  }

  async function transfer(rows: Entry[]) {
    if (busy || !rows.length) return
    const request = ++operation.current
    wait(true)
    fail('')
    let verified = 0
    for (const entry of rows) {
      if (request !== operation.current) return
      inform('Conferindo ' + entry.agent.name + '…')
      try {
        const target = await copyIntoAccount(user.id, entry.agent)
        patch(entry, { target, verified: true, selected: false, error: '' })
        verified++
      } catch (e) {
        patch(entry, { error: api.explain(e), selected: true })
      }
    }
    update(n => n + 1)
    inform(`${verified} de ${rows.length} na conta. Os originais continuam neste navegador.`)
    wait(false)
  }

  async function remove(entry: Entry) {
    if (busy || !entry.verified || !entry.target) return
    wait(true)
    fail('')
    try {
      await removeVerifiedLocal(user.id, entry.agent, entry.target)
      setEntries(rows => rows.filter(r => r.agent !== entry.agent))
      inform('Cópia local removida. O agente continua na conta.')
    } catch (e) {
      inform('')
      patch(entry, { error: api.explain(e) })
    } finally {
      confirmRemoval(undefined)
      wait(false)
    }
  }

  function close() {
    if (busy) return
    if (removing) confirmRemoval(undefined)
    else {
      show(false)
      setEntries([])
    }
  }

  return <Transfers.Provider value={{ open: () => void scan(false), revision }}>
    {children}
    {visible && (removing ?
      <Modal key="remove" title="Remover cópia local" close={close}>
        <p>Excluir permanentemente a cópia de “{removing.agent.name}” deste navegador? A ficha da conta será mantida.</p>
        <div className="actions">
          <button disabled={busy} onClick={close}>Cancelar</button>
          <button className="danger" disabled={busy} onClick={() => void remove(removing)}>
            {busy ? 'Verificando…' : 'Excluir permanentemente'}
          </button>
        </div>
      </Modal> :
      <Modal key="import" title="Importar fichas locais" close={close}>
        <p>Transferir para <strong>{user.email || 'sua conta'}</strong>?
          Marque as fichas ou transfira todas. Os originais ficam neste navegador.</p>
        {invalid > 0 && <p role="alert">{invalid === 1 ? 'Uma ficha precisa' : invalid + ' fichas precisam'} de revisão no modo local. Confira os nomes, as imagens e os dados repetidos.</p>}
        {error && <><p role="alert">{error}</p><button disabled={busy} onClick={() => void scan(false)}>Tentar novamente</button></>}
        {!entries.length && !error && !busy && !invalid && !message && <p>Nenhuma ficha local encontrada neste navegador.</p>}
        {!!entries.length && <div className="transfer-list">
          {entries.map(entry => <div key={entry.agent.id} className="transfer-row">
            <label>
              {!entry.target && <input type="checkbox" checked={entry.selected} disabled={busy}
                onChange={e => patch(entry, { selected: e.target.checked })} />}
              <strong>{entry.agent.name}</strong>
            </label>
            {entry.target && (entry.verified ?
              <button disabled={busy} onClick={() => confirmRemoval(entry)}>Remover cópia local</button> :
              <small>Já está na conta como “{entry.target.name}”. As versões são diferentes e foram preservadas.</small>)}
            {entry.verified && <small>Salva e conferida na conta</small>}
            {entry.error && <small role="alert">{entry.error}</small>}
          </div>)}
        </div>}
        {(message || busy) && <p role="status">{message || 'Procurando fichas…'}</p>}
        <div className="actions transfer-actions">
          <button disabled={busy} onClick={close}>{message || !pending.length ? 'Fechar janela' : 'Agora não'}</button>
          {!!pending.length && (selected.length ?
            <button className="primary" disabled={busy} onClick={() => void transfer(selected)}>Transferir selecionadas ({selected.length})</button> :
            <button className="primary" disabled={busy} onClick={() => void transfer(pending)}>Transferir todas ({pending.length})</button>)}
        </div>
      </Modal>)}
  </Transfers.Provider>
}
