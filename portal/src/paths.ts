import { appUrl, confirmationPath, isId, recoveryPath } from './urls'

export { isId }
export const base = import.meta.env.BASE_URL.replace(/\/$/, '')
export const editorUrl = base === '/Limiar-RPG/conta'
  ? '/Limiar-RPG/?local=1&editor=conta&v=agentes-2' : '/editor/?local=1&editor=conta'
export function portalUrl() {
  return appUrl(import.meta.env.VITE_APP_URL, window.location.origin, base, import.meta.env.DEV)
}
export function inviteUrl(code: string) {
  if (!isId(code)) throw new Error('Código inválido.')
  return new URL('convite/' + code, portalUrl()).href
}
export function confirmationUrl(target: string) {
  return new URL(confirmationPath(target).slice(1), portalUrl()).href
}
export function recoveryUrl() {
  return new URL(recoveryPath.slice(1), portalUrl()).href
}

// Apenas segmentos conhecidos. Nunca usar URLs externas, barras invertidas ou destinos recursivos.
export function destination(raw: string | null): string | null {
  if (!raw || raw.length > 96) return null
  const [path, campaign, extra] = raw.split('?campanha=')
  if (campaign && extra === undefined && isId(campaign) && path &&
    (path === '/agentes/novo' || (path.startsWith('/fichas/') && isId(path.slice(8))))) return raw
  if (['/', '/agentes', '/agentes/novo', '/dashboard', '/fichas', '/campanhas', '/campanhas/nova', '/ameacas', '/regras'].includes(raw)) return raw
  // O componente pode explicar o erro de um código malformado sem chamar o banco.
  if (/^\/convite\/[a-z0-9_-]+$/i.test(raw)) return raw
  const parts = raw.split('/')
  if (parts.length === 3 && !parts[0] && ['campanhas','fichas'].includes(parts[1]!) && isId(parts[2]!)) return raw
  return null
}

const slot = 'limiar.portal.retorno'
export function loginUrl(path: string) {
  const safe = destination(path)
  return safe ? '/login?redirect=' + (safe.includes('?') ? encodeURIComponent(safe) : safe) : '/login'
}
export function remember(path: string, confirmation = false) {
  const safe = destination(path)
  if (!safe) return
  try {
    const storage = confirmation ? localStorage : sessionStorage
    storage.setItem(slot, JSON.stringify({ path: safe, expires: Date.now() + 3600000 }))
  } catch { /* O parâmetro redirect preserva o fluxo na aba atual. */ }
}
export function recall(confirmation = false) {
  try {
    const storage = confirmation ? localStorage : sessionStorage
    const item = JSON.parse(storage.getItem(slot) || 'null')
    if (item?.expires > Date.now()) return destination(item.path)
  } catch { /* O navegador pode bloquear o armazenamento. */ }
  return null
}
export function forget() {
  try { sessionStorage.removeItem(slot); localStorage.removeItem(slot) } catch { /* sem armazenamento */ }
}
