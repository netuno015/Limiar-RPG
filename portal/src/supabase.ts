import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database'
import { validatedUrl } from './urls'

let client: SupabaseClient<Database> | undefined

export function supabase() {
  if (client) return client
  const endpoint = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!endpoint || !key?.startsWith('sb_publishable_')) throw new Error('Configuração incompleta.')
  const url = validatedUrl(endpoint, import.meta.env.DEV)
  if (url.pathname !== '/') throw new Error('Origem inválida.')
  client = createClient<Database>(url.origin, key, {
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.any([
      AbortSignal.timeout(20000), ...(init?.signal ? [init.signal] : [])
    ]) }) },
    auth: { flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
  })
  return client
}
