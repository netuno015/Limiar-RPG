import * as api from './api'
import { editorUrl, isId } from './paths'
import type { Character } from './database'

type Source = Pick<Character, 'id' | 'name' | 'data'>
type Catalog = { copies: Source[]; invalid: number }
type LocalWindow = Window & { LimiarHost?: { localCopies: () => Catalog } }

// Executa o normalizador compartilhado no modo incorporado, sem montar uma sessão de edição.
function readDevice(): Promise<Catalog> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.hidden = true
    frame.title = 'Leitura das fichas locais'
    const finish = () => { clearTimeout(timer); frame.remove() }
    const fail = () => { finish(); reject(new Error('LOCAL_ACCESS')) }
    const timer = window.setTimeout(fail, 15000)
    frame.onerror = fail
    frame.onload = () => {
      try {
        const host = (frame.contentWindow as LocalWindow | null)?.LimiarHost
        if (!host) return fail()
        resolve(structuredClone(host.localCopies()))
        finish()
      } catch { fail() }
    }
    frame.src = editorUrl
    document.body.append(frame)
  })
}

export async function listLocal(owner: string) {
  const { copies, invalid } = await readDevice()
  const agents = copies.map(({ id, name, data }): Character => ({
    id: 'local:' + id, name, data, owner_id: owner, created_at: '', updated_at: '',
  }))
  return { agents, invalid }
}

export const isLocal = (agent: Character) => agent.id.startsWith('local:')
const key = (agent: Character) => 'limiar-copia-v1:' + agent.owner_id + ':' + agent.id

function marker(agent: Character, create: boolean) {
  if (!isLocal(agent)) throw new Error('CHARACTER_UNAVAILABLE')
  try {
    const saved = localStorage.getItem(key(agent))
    if (saved && isId(saved)) return saved
    if (create) {
      const id = crypto.randomUUID()
      localStorage.setItem(key(agent), id)
      return id
    }
  } catch {
    if (create) throw new Error('LOCAL_ACCESS')
  }
}

export function onlineCopy(agent: Character, online: Character[]) {
  const id = marker(agent, false)
  return id && online.find(c => c.owner_id === agent.owner_id && c.data.localImport === id)
}

export async function copyIntoAccount(owner: string, agent: Character): Promise<Character> {
  if (agent.owner_id !== owner || !isLocal(agent)) throw new Error('CHARACTER_UNAVAILABLE')
  const copy = async () => {
    // A chave aleatória por usuário e ficha evita expor o identificador local na campanha.
    const localImport = marker(agent, true)
    const latest = await api.characters(owner)
    if (onlineCopy(agent, latest)) throw new Error('LOCAL_CHANGED')
    const data = { ...agent.data, localImport }
    const saved = await api.saveCharacter(owner, agent.name, data)
    return { ...agent, ...saved, data }
  }
  return navigator.locks ? navigator.locks.request(key(agent), copy) : copy()
}
