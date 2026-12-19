import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { Guard, Logout, Login, Confirmation, SessionProvider } from './auth'
import { Dashboard, CampaignPage, CreateCampaign } from './Campaigns'
import { Invitation } from './Invitation'
import { Sheet, Sheets } from './Sheets'
import { base, destination } from './paths'
import { supabase } from './supabase'
import './style.css'

// No Pages o documento 404 redireciona para a raiz do portal com o caminho no fragmento.
if (location.hash.startsWith('#rota=')) {
  const path = new URLSearchParams(location.hash.slice(1)).get('rota') || ''
  const [pathname, search] = path.split('?')
  if (pathname && (destination(pathname) || ['/auth/callback', '/login'].includes(pathname))) {
    history.replaceState(null, '', base + pathname + (search ? '?' + search : ''))
  }
}

function Frame() {
  return <>
    <nav aria-label="Navegação principal">
      <NavLink to="/dashboard">Campanhas</NavLink>
      <NavLink to="/fichas">Fichas</NavLink>
      <Logout />
    </nav>
    <Outlet />
  </>
}

function Portal() {
  try { supabase() }
  catch { return <section className="card narrow"><h1>Portal em configuração</h1>
    <p role="alert">O acesso às contas ainda não está configurado neste endereço.</p></section> }
  return <SessionProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<Confirmation />} />
      <Route element={<Guard />}>
        <Route element={<Frame />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/convite/:codigo" element={<Invitation />} />
          <Route path="/campanhas/nova" element={<CreateCampaign />} />
          <Route path="/campanhas/:id" element={<CampaignPage />} />
          <Route path="/fichas" element={<Sheets />} />
          <Route path="/fichas/:id" element={<Sheet />} />
        </Route>
      </Route>
      <Route path="*" element={<section className="card narrow">
        <h1>Endereço não encontrado</h1><Link to="/">Voltar ao início</Link>
      </section>} />
    </Routes>
  </SessionProvider>
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter basename={base || '/'}>
    <header><Link className="brand" to="/" aria-label="Limiar RPG">
      <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M24 2 44 36H4ZM24 46 4 12h40Z" /><circle cx="24" cy="24" r="14"/>
        <path d="m24 16 5 8-5 8-5-8Z" fill="currentColor" />
      </svg> LIMIAR <small>RPG</small>
    </Link></header>
    <main><Portal />
      {base === '/Limiar-RPG/conta' && <a className="local" href="/Limiar-RPG/?local=1">Abrir editor de fichas locais</a>}
    </main>
  </BrowserRouter>
)
