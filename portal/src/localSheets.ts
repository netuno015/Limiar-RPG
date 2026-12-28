import * as api from './api'
import { editorUrl, isId } from './paths'
import type { Character } from './database'

type Source = Pick<Character, 'id' | 'name' | 'data'> & { snapshot: string }
type Catalog = { copies: Source[]; invalid: number }
type LocalWindow = Window & { LimiarHost?: { localCopies: () => Catalog } }
const deviceKey = 'limiar-rpg-v1'
// A versão local pode conter credenciais de mesa. Nunca faz parte do objeto enviado à conta.
const sources = new WeakMap<Character, { snapshot: string; marker: string }>()

export function hasDeviceSheets() {
  try {
    const device = JSON.parse(localStorage.getItem(deviceKey) || '{}')
    return Array.isArray(device?.characters) && device.characters.some((c: {id?: string, cloud?: boolean}) =>
      c?.id && !c.cloud && c.id !== 'ficha-de-exemplo')
  } catch { return false }
}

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
  const agents = await Promise.all(copies.map(async ({ id, name, data, snapshot }): Promise<Character> => {
    const agent = { id: 'local:' + id, name, data, owner_id: owner, created_at: '', updated_at: '' }
    sources.set(agent, { snapshot, marker: await importId(agent) })
    return agent
  }))
  return { agents, invalid }
}

export const isLocal = (agent: Character) => agent.id.startsWith('local:')
const key = (agent: Character) => 'limiar-copia-v1:' + agent.owner_id + ':' + agent.id

async function importId(agent: Character) {
  // Respeita os UUIDs que o seletor de campanhas já gravou neste dispositivo.
  const saved = localStorage.getItem(key(agent))
  if (saved && isId(saved)) return saved
  // O mesmo par conta/ficha produz o mesmo UUIDv8 inclusive em duas abas sem Web Locks.
  // Não exige espaço extra no armazenamento local nem publica o identificador do dispositivo.
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key(agent))))
  bytes[6] = (bytes[6]! & 15) | 128
  bytes[8] = (bytes[8]! & 63) | 128
  const hex = Array.from(bytes.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function onlineCopy(agent: Character, online: Character[]) {
  const id = sources.get(agent)?.marker
  return id ? online.find(c => c.owner_id === agent.owner_id && c.data.localImport === id) : undefined
}

// JSONB pode devolver as chaves em outra ordem. A ordem das listas continua significativa.
function canonical(value: unknown) {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)
}

export function identicalCopy(agent: Character, online: Character) {
  const id = sources.get(agent)?.marker
  return !!id && agent.owner_id === online.owner_id && agent.name.trim() === online.name &&
    canonical({ ...agent.data, localImport: id }) === canonical(online.data)
}

function currentSource(agent: Character) {
  const id = agent.id.slice('local:'.length)
  const raw = localStorage.getItem(deviceKey)
  const device = JSON.parse(raw || '{}')
  const rows = Array.isArray(device?.characters)
    ? device.characters.filter((c: {id?: string}) => c?.id === id) : []
  if (!isLocal(agent) || rows.length !== 1 || rows[0].cloud || id === 'ficha-de-exemplo' ||
      JSON.stringify(rows[0]) !== sources.get(agent)?.snapshot) throw new Error('LOCAL_STALE')
  return { raw, device, id }
}

export async function copyIntoAccount(owner: string, agent: Character): Promise<Character> {
  if (agent.owner_id !== owner || !isLocal(agent)) throw new Error('CHARACTER_UNAVAILABLE')
  const copy = async () => {
    const localImport = sources.get(agent)?.marker
    if (!localImport) throw new Error('LOCAL_STALE')
    let online = await api.importedCharacter(owner, localImport)
    currentSource(agent)
    if (!online) {
      try {
        const saved = await api.saveCharacter(owner, agent.name, { ...agent.data, localImport })
        online = await api.character(saved.id)
      } catch (error) {
        if ((error as {code?: string})?.code !== '23505') throw error
        online = await api.importedCharacter(owner, localImport)
      }
    }
    if (!online || !identicalCopy(agent, online)) throw new Error('VERIFY_COPY')
    return online
  }
  return navigator.locks ? navigator.locks.request(key(agent), copy) : copy()
}

// A autorização para importar nunca autoriza apagar o original. Esta operação é separada
// e confere novamente as duas versões, inclusive após uma espera no diálogo de confirmação.
export async function removeVerifiedLocal(owner: string, agent: Character, target: Character) {
  if (owner !== agent.owner_id || !identicalCopy(agent, target)) throw new Error('VERIFY_COPY')
  const saved = await api.character(target.id)
  if (saved.id !== target.id || !identicalCopy(agent, saved)) throw new Error('VERIFY_COPY')
  const { raw, device, id } = currentSource(agent)
  if (device.liveSessions?.[id]) throw new Error('LOCAL_SESSION')
  device.characters = device.characters.filter((c: {id?: string}) => c?.id !== id)
  if (device.active === id) device.active = device.characters.find((c: {id?: string}) => c?.id)?.id || 'ficha-de-exemplo'
  if (Array.isArray(device.history)) device.history = device.history.filter((r: {context?: string}) => r?.context !== id)
  if (localStorage.getItem(deviceKey) !== raw) throw new Error('LOCAL_STALE')
  localStorage.setItem(deviceKey, JSON.stringify(device))
}
