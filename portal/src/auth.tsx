import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { Link, Navigate, Outlet, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from './supabase'
import { confirmationUrl, destination, forget, isId, loginUrl, recall, remember } from './paths'
import { ForgotPassword } from './Recovery'
import type { AuthReturn } from './return'

type SessionState = { state: 'loading' | 'guest' | 'error' } | { state: 'ready'; user: User }
const Session = createContext<SessionState>({ state: 'loading' })
const Confirmed = createContext<(id: string) => void>(() => {})
let explicitLogout = false
export function useUser() {
  const current = useContext(Session)
  if (current.state !== 'ready') throw new Error('AUTH_REQUIRED')
  return current.user
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ state: 'loading' })
  const [confirmed, setConfirmed] = useState('')
  useEffect(() => {
    if (!confirmed) return
    const timer = setTimeout(() => setConfirmed(''), 9000)
    return () => clearTimeout(timer)
  }, [confirmed])
  useEffect(() => {
    if (session.state !== 'loading') return
    const timer = setTimeout(() => setSession(old => old.state === 'loading' ? { state: 'error' } : old), 25000)
    return () => clearTimeout(timer)
  }, [session.state])
  useEffect(() => {
    const { auth } = supabase()
    let generation = 0
    let timer: ReturnType<typeof setTimeout>
    const { data } = auth.onAuthStateChange((event, candidate) => {
      const ticket = ++generation
      clearTimeout(timer)
      if (!candidate || event === 'SIGNED_OUT') {
        setConfirmed('')
        setSession({ state: 'guest' })
        return
      }
      setSession(old => old.state === 'ready' && old.user.id === candidate.user.id ? old : { state: 'loading' })
      // A consulta ao Auth ocorre fora do callback para não bloquear o lock do SDK.
      timer = setTimeout(async () => {
        try {
          const { data: verified, error } = await auth.getUser()
          if (ticket !== generation) return
          if (error || !verified.user || candidate.user.id !== verified.user.id) {
            setSession({ state: error?.status === 401 || error?.status === 403 ? 'guest' : 'error' })
          } else setSession({ state: 'ready', user: verified.user })
        } catch { if (ticket === generation) setSession({ state: 'error' }) }
      }, 0)
    })
    return () => { ++generation; clearTimeout(timer); data.subscription.unsubscribe() }
  }, [])
  return <Session.Provider value={session}><Confirmed.Provider value={setConfirmed}>
    {session.state === 'ready' && confirmed === session.user.id &&
      <p className="auth-success" role="status">E-mail confirmado com sucesso!</p>}
    {children}
  </Confirmed.Provider></Session.Provider>
}

function SessionCheck() {
  const session = useContext(Session)
  if (session.state === 'error') return <section className="card narrow">
    <p role="alert">Não foi possível verificar sua sessão.</p>
    <button onClick={() => location.reload()}>Tentar novamente</button>
  </section>
  return <p role="status" className="sub">Verificando sessão…</p>
}

function SignInRedirect({ path }: { path: string }) {
  useEffect(() => { explicitLogout = false; remember(path) }, [path])
  return <Navigate replace to={loginUrl(path)} />
}

export function Guard() {
  const session = useContext(Session)
  const { pathname, search } = useLocation()
  if (session.state === 'guest') return <SignInRedirect path={explicitLogout ? '/agentes' : destination(pathname + search) || pathname} />
  if (session.state !== 'ready') return <SessionCheck />
  return <Outlet key={session.user.id} />
}

export function Logout() {
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  async function logout() {
    setBusy(true)
    setError(false)
    try {
      forget()
      explicitLogout = true
      const { error } = await supabase().auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch { explicitLogout = false; setError(true) }
    finally { setBusy(false) }
  }
  return <><button className="quiet" onClick={logout} disabled={busy}>Sair</button>
    {error && <span role="alert">Não foi possível encerrar a sessão. Tente de novo.</span>}</>
}

function Continue({ to }: { to: string }) {
  useEffect(() => { explicitLogout = false; forget() }, [])
  return <Navigate to={to} replace />
}

function authError(code?: string) {
  switch (code) {
    case 'email_not_confirmed': return 'Confirme seu e-mail antes de entrar.'
    case 'email_address_not_authorized':
    case 'email_provider_disabled': return 'O envio de confirmações ainda não foi liberado para este endereço. Avise o responsável pela plataforma.'
    case 'weak_password': return 'Escolha uma senha mais forte.'
    case 'invalid_credentials': return 'E-mail ou senha inválidos.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Muitas tentativas. Aguarde alguns minutos.'
    default: return 'Não foi possível concluir o acesso. Confira seus dados e tente novamente.'
  }
}

export function Login() {
  const [query] = useSearchParams()
  const session = useContext(Session)
  const [target] = useState(() => destination(query.get('redirect')) || (recall()?.startsWith('/convite/') && recall()) || '/agentes')
  const [register, setRegister] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [pendingEmail, setPendingEmail] = useState('')
  if (session.state === 'ready') return <Continue to={target} />
  if (session.state !== 'guest') return <SessionCheck />
  if (forgot) return <ForgotPassword back={() => setForgot(false)} target={target} />

  async function resend() {
    if (!pendingEmail || busy) return
    setBusy(true)
    setFailure('')
    setNotice('')
    try {
      const { error } = await supabase().auth.resend({
        type: 'signup', email: pendingEmail, options: { emailRedirectTo: confirmationUrl(target) }
      })
      if (error) setFailure(authError(error.code))
      else {
        remember(target, true)
        setPendingEmail('')
        setNotice('Verifique seu e-mail e use o link mais recente.')
      }
    } catch { setFailure('Confira sua conexão e tente novamente.') }
    finally { setBusy(false) }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const password = String(form.get('password'))
    const name = String(form.get('name') || '').trim()
    setBusy(true)
    setPendingEmail('')
    setNotice('')
    setFailure('')
    try {
      const { auth } = supabase()
      if (register) {
        if (!name) { setFailure('Informe seu nome de jogador.'); return }
        const { data, error } = await auth.signUp({
          email, password, options: { data: { display_name: name }, emailRedirectTo: confirmationUrl(target) }
        })
        if (error) setFailure(authError(error.code))
        else if (!data.session) {
          remember(target, true)
          setPendingEmail(email)
          setNotice('Verifique seu e-mail. Se abrir o link em outro aparelho, pode ser necessário entrar com a senha.')
          setRegister(false)
        }
      } else {
        const { data, error } = await auth.signInWithPassword({ email, password })
        if (error?.code === 'email_not_confirmed') setPendingEmail(email)
        if (error || !data.session?.user) setFailure(authError(error?.code))
      }
    } catch { setFailure('Confira sua conexão e tente novamente.') }
    finally { setBusy(false) }
  }

  return <section className="card narrow">
    <p className="overline">Conta de jogador</p>
    <h1>{register ? 'Criar conta' : 'Entrar no Limiar'}</h1>
    {target.startsWith('/convite/') && <p className="sub">Seu convite será aberto após o acesso.</p>}
    <form onSubmit={submit}>
      {register && <label>Nome de jogador<input name="name" maxLength={70} required autoComplete="nickname" /></label>}
      <label>E-mail<input type="email" name="email" autoComplete="email" required maxLength={254}
        onChange={() => setPendingEmail('')} /></label>
      <label>Senha<input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'}
        required minLength={register ? 12 : 1} maxLength={128} /></label>
      {register && <small>Use pelo menos 12 caracteres.</small>}
      {failure && <p role="alert">{failure}</p>}
      {notice && <p role="status">{notice}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Aguarde…' : register ? 'Cadastrar' : 'Entrar'}</button>
    </form>
    {pendingEmail && <button className="quiet" disabled={busy} onClick={resend}>Reenviar confirmação</button>}
    {!register && <button className="quiet" disabled={busy} onClick={() => {
      setNotice(''); setFailure(''); setPendingEmail(''); setForgot(true)
    }}>Esqueci minha senha</button>}
    <button className="quiet" disabled={busy} onClick={() => { setRegister(!register); setFailure(''); setNotice(''); setPendingEmail('') }}>
      {register ? 'Já tenho conta' : 'Criar conta'}
    </button>
  </section>
}

export function Confirmation({ result }: { result: AuthReturn }) {
  const session = useContext(Session)
  const report = useContext(Confirmed)
  const [verified, setVerified] = useState('')
  const { codigo } = useParams()
  const [target] = useState(() => codigo && isId(codigo) ? '/convite/' + codigo : recall(true) || recall() || '/agentes')
  const [state, setState] = useState<'prompt'|'waiting'|'error'|'verified'>(
    result.kind === 'email' ? 'prompt' : result.kind === 'pkce' ? 'waiting' : 'error'
  )
  useEffect(() => {
    if (state !== 'waiting' || (result.kind !== 'pkce' && result.kind !== 'email')) return
    let active = true
    const timeout = setTimeout(() => { active = false; setState('error') }, 30000)
    const { auth } = supabase()
    const verification = result.kind === 'email'
      ? auth.verifyOtp({ type: 'email', token_hash: result.token })
      : auth.exchangeCodeForSession(result.code)
    void verification.then(({ data, error }) => {
      if (!active) return
      if (error || !data.session?.user.id) return setState('error')
      setVerified(data.session.user.id)
      setState('verified')
    }).catch(() => { if (active) setState('error') })
    return () => { active = false; clearTimeout(timeout) }
  }, [result, state])
  const complete = state === 'verified' && session.state === 'ready' && session.user.id === verified
  useEffect(() => { if (complete) report(verified) }, [complete, verified, report])
  if (state === 'prompt') {
    if (session.state === 'ready') return <section className="card narrow">
      <p>Você já entrou em uma conta. Para confirmar outra, saia e abra o e-mail novamente.</p>
      <Link to={target} replace>Continuar com a conta atual</Link> <Logout />
    </section>
    if (session.state !== 'guest') return <SessionCheck />
    return <section className="card narrow">
      <h1>Confirmar cadastro</h1>
      <p>Continue apenas se você solicitou esta conta e abriu o link do seu próprio e-mail.</p>
      <button className="primary" onClick={() => setState('waiting')}>Confirmar e-mail</button>
    </section>
  }
  if (state === 'error' || (state === 'verified' && !complete && session.state !== 'loading')) return <section className="card narrow">
    <p role="alert">Não foi possível iniciar a sessão pelo link. Tente entrar com sua senha. Se o e-mail ainda estiver pendente, solicite uma nova confirmação no login.</p>
    <Link to={loginUrl(target)} replace>Ir para o login</Link>
  </section>
  if (complete) return <Continue to={target} />
  return <SessionCheck />
}
