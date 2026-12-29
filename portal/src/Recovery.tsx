import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { loginUrl, recall, recoveryUrl, remember } from './paths'
import { recoveryAuth } from './supabase'
import type { AuthReturn } from './return'

export function ForgotPassword({ back, target }: { back: () => void; target: string }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, fail] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || sent) return
    const email = String(new FormData(event.currentTarget).get('email')).trim()
    setBusy(true)
    fail('')
    try {
      const { error } = await recoveryAuth().resetPasswordForEmail(email, { redirectTo: recoveryUrl() })
      if (error && error.code !== 'user_not_found') {
        fail(error.status === 429 ? 'Muitas solicitações. Aguarde alguns minutos.' : 'Não foi possível solicitar o link. Tente novamente.')
        return
      }
      remember(target)
      setSent(true)
    } catch { fail('Confira a conexão e o armazenamento do navegador e tente novamente.') }
    finally { setBusy(false) }
  }
  return <section className="card narrow">
    <p className="overline">Conta de jogador</p>
    <h1>Recuperar senha</h1>
    {sent ? <p role="status">Se houver uma conta para este e-mail, você receberá um link para redefinir sua senha. Use apenas o link mais recente.</p> :
      <form onSubmit={submit}>
        <label>E-mail<input name="email" autoComplete="email" type="email" maxLength={254} required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Aguarde…' : 'Enviar link de recuperação'}</button>
      </form>}
    <button className="quiet" disabled={busy} onClick={back}>Voltar ao login</button>
  </section>
}

export function Recovery({ result }: { result: AuthReturn }) {
  const [state, set] = useState<'invalid'|'form'|'saving'|'done'>(
    result.kind === 'recovery' || result.kind === 'pkce' ? 'form' : 'invalid')
  const [error, fail] = useState('')
  const [target] = useState(() => recall() || '/agentes')
  const verified = useRef('')
  const active = useRef(true)
  const lock = useRef(false)
  useEffect(() => () => {
    active.current = false
    if (verified.current) void recoveryAuth().signOut({ scope: 'local' }).catch(() => {})
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state !== 'form' || lock.current) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('new') || '')
    if (password.length < 12 || password.length > 128) return fail('Use de 12 a 128 caracteres.')
    if (password !== form.get('repeat')) return fail('As senhas precisam ser iguais.')
    lock.current = true
    fail('')
    set('saving')
    try {
      const auth = recoveryAuth()
      // Só consome o link quando a pessoa envia a nova senha. Uma sessão
      // existente do portal nunca autoriza a alteração.
      if (!verified.current) {
        const response = result.kind === 'recovery'
          ? await auth.verifyOtp({ type: 'recovery', token_hash: result.token })
          : result.kind === 'pkce' ? await auth.exchangeCodeForSession(result.code) : null
        if (!response || response.error || !response.data.session?.user.id ||
          (result.kind === 'pkce' && (!('redirectType' in response.data) || response.data.redirectType !== 'recovery'))) {
          if (response?.error && (!response.error.status || response.error.status >= 500)) throw response.error
          set('invalid')
          return
        }
        verified.current = response.data.session.user.id
      }
      if (!active.current) {
        void auth.signOut({ scope: 'local' }).catch(() => {})
        return
      }
      const { data, error } = await auth.updateUser({ password })
      if (error?.code === 'weak_password' || error?.code === 'same_password') {
        fail('Escolha uma senha mais forte e diferente da anterior.')
        set('form')
        return
      }
      if (error && (!error.status || error.status >= 500)) throw error
      if (error || data.user?.id !== verified.current) { set('invalid'); return }
      verified.current = ''
      set('done')
      void auth.signOut({ scope: 'local' }).catch(() => {})
    } catch {
      fail('Não foi possível confirmar a alteração. Verifique sua conexão e tente novamente.')
      set('form')
    } finally { lock.current = false }
  }

  return <section className="card narrow">
    <p className="overline">Conta de jogador</p>
    <h1>Redefinir senha</h1>
    {state === 'invalid' ? <p role="alert">Link inválido, expirado ou já utilizado. Solicite outro link em “Esqueci minha senha” e abra no navegador em que fez o pedido.</p>
      : state === 'done' ? <p role="status">Senha alterada com sucesso! Entre com a nova senha.</p>
      : <form onSubmit={submit}>
        <label>Nova senha<input name="new" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <small>Use pelo menos 12 caracteres.</small>
        <label>Repita a senha<input name="repeat" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={state === 'saving'}>{state === 'saving' ? 'Aguarde…' : 'Salvar nova senha'}</button>
      </form>}
    {state !== 'saving' && <Link to={loginUrl(target)} replace>Ir para o login</Link>}
  </section>
}
