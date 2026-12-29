import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database'
import { validatedUrl } from './urls'

let client: SupabaseClient<Database> | undefined

// Também funciona em navegadores sem AbortSignal.any / AbortSignal.timeout.
async function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const source = init?.signal ?? (input instanceof Request ? input.signal : null)
  if (typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function')
    return fetch(input, { ...init, signal: AbortSignal.any([AbortSignal.timeout(20000), ...(source ? [source] : [])]) })
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (source?.aborted) abort()
  else source?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 20000)
  try { return await fetch(input, { ...init, signal: controller.signal }) }
  finally { clearTimeout(timer); source?.removeEventListener('abort', abort) }
}

function connect(isolated = false) {
  const endpoint = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!endpoint || !key?.startsWith('sb_publishable_')) throw new Error('Configuração incompleta.')
  const url = validatedUrl(endpoint, import.meta.env.DEV)
  if (url.pathname !== '/') throw new Error('Origem inválida.')
  return createClient<Database>(url.origin, key, {
    global: { fetch: timedFetch },
    auth: {
      flowType: 'pkce', autoRefreshToken: !isolated, persistSession: true, detectSessionInUrl: false,
      ...(isolated ? { storageKey: 'limiar-reset-' + crypto.randomUUID(), storage: resetStorage(url.hostname) } : {})
    }
  })
}

// Somente o verificador PKCE precisa atravessar abas. Cada página possui seu
// próprio canal e mantém a sessão de recuperação exclusivamente na memória.
function resetStorage(host: string) {
  const verifier = 'limiar.reset.' + host + '.pkce'
  const memory = new Map<string, string>()
  return {
    getItem(key: string) {
      if (key.endsWith('-code-verifier')) {
        try { return localStorage.getItem(verifier) } catch { return null }
      }
      return memory.get(key) ?? null
    },
    setItem(key: string, value: string) {
      if (key.endsWith('-code-verifier')) localStorage.setItem(verifier, value)
      else memory.set(key, value)
    },
    removeItem(key: string) {
      if (key.endsWith('-code-verifier')) {
        try { localStorage.removeItem(verifier) } catch { /* link por hash não usa PKCE */ }
      } else memory.delete(key)
    }
  }
}

export function supabase() {
  return client ??= connect()
}

let recovery: SupabaseClient<Database> | undefined
export function recoveryAuth() {
  return (recovery ??= connect(true)).auth
}
