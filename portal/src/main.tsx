import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { Guard, Logout, Login, Confirmation, SessionProvider } from './auth'
import { Dashboard, CampaignPage } from './Campaigns'
import { CreateCampaign } from './CampaignWizard'
import { Invitation } from './Invitation'
import { Sheets } from './Sheets'
import { Editor } from './Editor'
import { base, portalUrl } from './paths'
import { readReturn, isReturnFragment } from './return'
import { supabase } from './supabase'
import emblem from '../../assent/limiar.webp?no-inline'
import wordmark from '../../assent/limiar.svg?no-inline'
import './style.css'

const authReturn = readReturn()
// Dois e-mails abertos na mesma aba podem diferir só pelo fragmento.
// Descarte a tela anterior e leia o novo link antes de permitir a confirmação.
window.addEventListener('hashchange', () => {
  if (isReturnFragment(window.location)) window.location.reload()
})

function Frame() {
  return <>
    <nav aria-label="Navegação principal">
      <NavLink to="/agentes">Agentes</NavLink>
      <NavLink to="/campanhas">Campanhas</NavLink>
      <Logout />
    </nav>
    <Outlet />
  </>
}

function Portal() {
  try { portalUrl(); supabase() }
  catch { return <section className="card narrow"><h1>Portal em configuração</h1>
    <p role="alert">O acesso às contas ainda não está configurado neste endereço.</p></section> }
  return <SessionProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<Confirmation result={authReturn} />} />
      <Route path="/auth/callback/convite/:codigo" element={<Confirmation result={authReturn} />} />
      <Route element={<Guard />}>
        <Route element={<Frame />}>
          <Route path="/" element={<Navigate to="/agentes" replace />} />
          <Route path="/agentes" element={<Sheets />} />
          <Route path="/agentes/novo" element={<Editor />} />
          <Route path="/dashboard" element={<Navigate to="/campanhas" replace />} />
          <Route path="/campanhas" element={<Dashboard />} />
          <Route path="/convite/:codigo" element={<Invitation />} />
          <Route path="/campanhas/nova" element={<CreateCampaign />} />
          <Route path="/campanhas/:id" element={<CampaignPage />} />
          <Route path="/fichas" element={<Navigate to="/agentes" replace />} />
          <Route path="/fichas/:id" element={<Editor />} />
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
      <img className="brand-mark" src={emblem} alt="" width="84" height="84" />
      <span><img className="brand-name" src={wordmark} alt="LIMIAR" width="168" height="45" /><small>RPG</small></span>
    </Link></header>
    <main><Portal />
      {base === '/Limiar-RPG/conta' && <a className="local" href="/Limiar-RPG/?local=1">Abrir editor de fichas locais</a>}
    </main>
  </BrowserRouter>
)
