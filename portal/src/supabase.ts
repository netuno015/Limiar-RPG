import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database'

let client: SupabaseClient<Database> | undefined

export function supabase() {
  if (client) return client
  const endpoint = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!endpoint || !key?.startsWith('sb_publishable_')) throw new Error('Configuração incompleta.')
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('Origem inválida.')
  }
  client = createClient<Database>(url.origin, key, {
    auth: { flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false }
  })
  return client
}
