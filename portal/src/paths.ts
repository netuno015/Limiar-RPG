const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
export const isId = (value: string): boolean => uuid.test(value)
export const base = import.meta.env.BASE_URL.replace(/\/$/, '')
export const absolute = (path: string) => new URL(base + path, location.origin).href

// Apenas segmentos conhecidos. Nunca usar URLs externas, barras invertidas ou destinos recursivos.
export function destination(raw: string | null): string | null {
  if (!raw || raw.length > 96) return null
  if (['/', '/dashboard', '/fichas', '/campanhas/nova'].includes(raw)) return raw
  // O componente pode explicar o erro de um código malformado sem chamar o banco.
  if (/^\/convite\/[a-z0-9_-]+$/i.test(raw)) return raw
  const parts = raw.split('/')
  if (parts.length === 3 && !parts[0] && ['campanhas','fichas'].includes(parts[1]!) && isId(parts[2]!)) return raw
  return null
}

const slot = 'limiar.portal.retorno'
export function loginUrl(path: string) {
  const safe = destination(path)
  return safe ? '/login?redirect=' + safe : '/login'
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
