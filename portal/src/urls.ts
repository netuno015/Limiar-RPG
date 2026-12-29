export function validatedUrl(value: string, dev: boolean): URL {
  const url = new URL(value)
  const host = url.hostname.replace(/\.+$/, '')
  const local = ['localhost', '[::1]', '[::]', '0.0.0.0'].includes(host) ||
    host.endsWith('.localhost') || /^127\./.test(host) || /^\[::ffff:7f[\da-f]{2}:/.test(host)
  if (url.username || url.password || /[?#\\]/.test(value) || (!dev && local) ||
      (url.protocol !== 'https:' && !(dev && local && url.protocol === 'http:'))) {
    throw new Error('URL pública inválida.')
  }
  return url
}

// A base do Vite é um caminho. O domínio vem do navegador ou do build.
export function appUrl(configured: string | undefined, origin: string, base: string, dev: boolean): URL {
  const url = validatedUrl(configured?.trim() || origin, dev)
  if (url.pathname === '/') url.pathname = base
  url.pathname = url.pathname.replace(/\/+$/, '') + '/'
  return url
}

export const isId = (value: string) => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)

export function invitePath(path: string): string | null {
  const prefix = '/convite/'
  return path.startsWith(prefix) && isId(path.slice(prefix.length)) ? path : null
}

export const callbackPath = '/auth/callback'
export const recoveryPath = '/auth/recovery'
export function confirmationPath(target: string) {
  return callbackPath + (invitePath(target) || '')
}
