import { base, destination } from './paths'
import { callbackPath, invitePath } from './urls'

export type AuthReturn =
  | { kind: 'pkce'; code: string }
  | { kind: 'email'; token: string }
  | { kind: 'invalid' }

export function isReturnFragment({ hash, pathname }: Location): boolean {
  const path = pathname.slice(base.length)
  if (path !== '/' && path !== '' && path !== callbackPath && !path.startsWith(callbackPath + '/convite/')) return false
  const params = new URLSearchParams(hash.slice(1))
  return ['token_hash', 'error', 'error_code', 'access_token', 'refresh_token', 'rota'].some(key => params.has(key))
}

// Antes de iniciar o roteador e o SDK, restaura a rota do Pages e retira
// os parâmetros de autenticação do histórico. Jamais usa um host do link.
export function readReturn(): AuthReturn {
  const current = new URL(window.location.href)
  const route = current.hash.startsWith('#rota=')
    ? new URLSearchParams(current.hash.slice(1)).get('rota') : null
  if (route) {
    const path = route.split(/[?#]/, 1)[0] || ''
    if (destination(path) || path === '/login' || path === callbackPath ||
        (path.startsWith(callbackPath) && invitePath(path.slice(callbackPath.length)))) {
      current.href = current.origin + base + route
    } else {
      current.hash = ''
    }
  }

  const path = current.pathname.slice(base.length)
  const invite = path.startsWith(callbackPath) ? invitePath(path.slice(callbackPath.length)) : null
  const query = current.searchParams
  const fragment = new URLSearchParams(current.hash.slice(1))
  const has = (key: string) => query.has(key) || fragment.has(key)
  const failure = ['error', 'error_code', 'access_token', 'refresh_token'].some(has)
  const code = query.get('code')
  const token = fragment.get('token_hash') || query.get('token_hash')
  const type = fragment.get('type') || query.get('type')
  const atRoot = path === '/' || !path
  if (path === callbackPath || invite || (atRoot && (failure || code || token))) {
    history.replaceState(null, '', base + callbackPath + (invite || ''))
    if (!failure && code && !token) return { kind: 'pkce', code }
    if (!failure && token && !code && type === 'email') return { kind: 'email', token }
  } else if (route) {
    history.replaceState(null, '', current.pathname + current.search)
  }
  return { kind: 'invalid' }
}
