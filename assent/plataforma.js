(() => {
  'use strict';

  if (document.documentElement.dataset.portal) return;
  const host = window.LimiarHost;
  const apiClient = window.LimiarApi;
  const $ = (query, root = document) => root.querySelector(query);
  const esc = host.esc;
  const request = (path, options) => apiClient.api(`platform/${path}`, options);
  const makeId = () => crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].map((value) => value.toString(16).padStart(2, '0')).join('');
  const time = (value) => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const labels = { master: 'Mestre', player: 'Jogador', public: 'Pública', online: 'Online', offline: 'Offline', away: 'Ausente', session: 'Em sessão', idle: 'Preparação', active: 'Em sessão', paused: 'Pausada', finished: 'Finalizada' };
  const button = (title, action, value = '', style = '') => `<button type="button" class="button ${style}" data-platform="${action}" data-value="${esc(value)}">${esc(title)}</button>`;
  const status = (key) => `<span class="platform-status" data-status="${esc(key)}">${esc(labels[key] || key)}</span>`;
  const picture = (source) => typeof source === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z\d+/]+=*$/i.test(source) ? source : '';
  const avatar = (entry) => picture(entry.avatar) ? `<img class="platform-avatar" src="${picture(entry.avatar)}" alt="" width="38" height="38" loading="lazy">` : `<span class="platform-avatar" aria-hidden="true">${esc(entry.name?.slice(0, 1).toUpperCase() || 'L')}</span>`;
  const none = (message) => `<p class="platform-empty">${esc(message)}</p>`;
  const title = (heading, action = '', lead = '') => `<div class="section-row platform-heading"><div>${lead ? `<p class="eyebrow">${esc(lead)}</p>` : ''}<h1>${esc(heading)}</h1></div><div class="action-row">${action}</div></div>`;
  const tabs = { agentes: 'Agentes', jogadores: 'Jogadores', ameacas: 'Ameaças', mesa: 'Mesa ao vivo', notas: 'Anotações', historico: 'Histórico', configuracoes: 'Configurações' };
  const equals = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const cache = new Map();
  const agentQueue = new Map();
  const dlg = document.createElement('dialog');
  dlg.className = 'platform-dialog';
  dlg.setAttribute('aria-labelledby', 'platform-dialog-heading');
  document.body.append(dlg);
  let currentUser = null;
  let mode = '';
  let root;
  let campaignId;
  let campaign;
  let campaignTab = 'agentes';
  let campaignList;
  let agents;
  let notices;
  let authMode = 'login';
  let failure = '';
  let message = '';
  let mail = false;
  let providers = [];
  let table;
  let connectionState = 'idle';
  let sessionVersion = 0;
  let bootVersion = 0;
  let bootFailure = '';
  let bootTimer;
  let bootAttempts = 0;
  const channel = apiClient.available && !apiClient.staticHost && window.BroadcastChannel ? new BroadcastChannel('limiar-session') : null;
  let clock;
  let redrawTimer;
  let refreshId = 0;
  let pendingLink;
  let search = '';
  let roleFilter = '';
  let filterArchived = false;
  let favorites = false;
  let discover = false;
  let lastInvite;
  let privateView;
  let tableExtras = {};

  function authLabel() {
    $('#account-avatar').setAttribute('aria-label', currentUser ? `Perfil de ${currentUser.name}` : 'Perfil e conta');
  }
  function setUser(user) {
    sessionVersion++;
    refreshId++;
    clearTimeout(bootTimer);
    clearTimeout(redrawTimer);
    leaveTable();
    for (const entry of cache.values()) clearTimeout(entry.retry);
    agentQueue.clear();
    bootFailure = failure = message = '';
    if (currentUser && currentUser.id !== user?.id) {
      if (dlg.open) dlg.close();
      dlg.replaceChildren();
      lastInvite = pendingLink = campaignId = undefined;
      host.logout();
    }
    privateView = null;
    cache.clear();
    tableExtras = {};
    currentUser = user;
    window.dispatchEvent(new CustomEvent('limiar-account', { detail: user?.id || '' }));
    authLabel();
    clearInterval(clock);
    campaignList = agents = campaign = notices = undefined;
    if (user) clock = setInterval(renewSession, 15 * 60 * 1000);
  }

  function renewSession() {
    if (!currentUser || document.hidden || navigator.onLine === false) return;
    request('auth/renew', { method: 'POST', data: {} }).catch(() => {});
  }

  function leaveTable() {
    const previous = table;
    table = undefined;
    clearTimeout(redrawTimer);
    clearInterval(previous?.clock);
    clearInterval(previous?.counter);
    previous?.back?.remove();
    previous?.stop?.();
    tableExtras = {};
    connectionState = 'idle';
  }

  function navigate(page, playing) {
    if (playing && table?.agent === playing) return;
    if (page !== 'campanhas' || campaignTab !== 'mesa') leaveTable();
    if (page === 'sheet') mode = '';
    if (currentUser && page !== 'campanhas' && location.pathname.startsWith('/campanhas')) history.pushState(null, '', '/');
  }

  function leavePlay() {
    if (table) openCampaign(table.id);
  }

  async function playCampaign(id) {
    const entry = cache.get(id);
    if (!entry?.agent) return;
    try { await saveAgent(entry.agent, { required: true }); }
    catch (error) { host.toast(error.message, true); return; }
    let result;
    try { result = await request(`characters/${id}`); }
    catch (error) { host.toast(error.message, true); return; }
    if (cache.get(id) !== entry || !host.isOpen(id)) return;
    if (!result.campaignId) {
      host.toast('Vincule o agente a uma campanha para jogar ao vivo.');
      openCampaigns();
      return;
    }
    openCampaign(result.campaignId, 'mesa');
  }

  function unavailable(attempt) {
    if (table !== attempt) return;
    if (attempt.agent) {
      connectionState = 'unavailable';
      return;
    }
    leaveTable();
    table = { id: attempt.id, failed: true, start: attempt.start };
    draw();
  }

  async function tableDetails(attempt) {
    const [reveal, presence] = await Promise.all(['revelations', 'presence-threat'].map((path) => request(`campaigns/${attempt.id}/${path}`)));
    if (table === attempt) tableExtras = { reveal: reveal.items, presence: presence.items };
  }

  async function startTable(start) {
    if (!campaign || campaign.archived || table?.connecting) return;
    leaveTable();
    if (campaignTab !== 'mesa') {
      campaignTab = 'mesa';
      history.pushState(null, '', `/campanhas/${campaignId}/mesa`);
    }
    const attempt = table = { id: campaignId, start, connecting: true };
    draw();
    try {
      const service = await apiClient.loadTable();
      if (table !== attempt) return;
      await request(`campaigns/${attempt.id}/mesa`);
      if (table !== attempt) return;
      attempt.stop = service.campaignStream(attempt.id, async () => {
        if (attempt.connected) await request(`campaigns/${attempt.id}/mesa`);
      }, updateLive, async (connected, state) => {
        if (table !== attempt) return;
        connectionState = state;
        window.dispatchEvent(new Event('limiar-connection'));
        if (!connected) {
          if (state === 'denied' || state === 'unavailable' || (!attempt.connected && state !== 'connecting')) unavailable(attempt);
          return;
        }
        if (attempt.connected) { ping(); retrySaves(); updateLive({}); return; }
        try {
          await tableDetails(attempt);
          if (table !== attempt) return;
          if (start && campaign.session !== 'active') {
            const updated = await request(`campaigns/${attempt.id}/session`, { method: 'PATCH', data: { mode: 'active' } });
            if (table !== attempt) return;
            campaign = updated;
          }
          attempt.connected = true;
          attempt.connecting = false;
          attempt.clock = setInterval(ping, 30000);
          attempt.counter = setInterval(() => {
            const target = $('[data-session-clock]');
            if (target && campaign) target.textContent = elapsed(campaign);
          }, 1000);
          ping();
          draw();
        } catch { unavailable(attempt); }
      });
      if (table !== attempt) attempt.stop();
    } catch { unavailable(attempt); }
  }

  function expire() {
    if (!currentUser) return;
    setUser(null);
    authMode = 'login';
    host.openPage('perfil');
    failure = 'Sua sessão expirou. Entre novamente.';
    draw();
  }

  function ping() {
    if (table?.connected && connectionState === 'connected' && currentUser && navigator.onLine !== false) request('presence', { method: 'POST', data: { away: document.hidden } }).catch(() => {});
  }
  document.addEventListener('visibilitychange', ping);

  function updateLive(detail) {
    window.dispatchEvent(new CustomEvent('limiar-live', { detail }));
    if (detail.revoked && detail.campaignId === campaignId) {
      leaveTable();
      campaign = undefined; tableExtras = {}; privateView = null;
      window.LimiarBestiario?.revoke(detail.campaignId);
      if (dlg.open) dlg.close();
      dlg.replaceChildren();
      failure = 'O acesso a esta campanha foi encerrado.';
      if (mode === 'campaigns') draw();
    }
    if (privateView && (!detail.campaignId || detail.campaignId === privateView.campaignId)) {
      const view = privateView;
      request(`campaigns/${view.campaignId}/agent/${view.id}`).then((data) => {
        if (privateView === view && dlg.open && !dlg.querySelector('form')) showPrivateAgent(data, view);
      }).catch((error) => {
        if (privateView === view && [401, 403, 404].includes(error.status)) { privateView = null; if (dlg.open) dlg.close(); dlg.replaceChildren(); }
      });
    }
    if (!root || root.hidden || !['campaigns', 'agents', 'profile'].includes(mode)) return;
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => { refresh(); }, 200);
  }

  function render(area, page) {
    if (page === 'ameacas' && window.LimiarBestiario) {
      mode = '';
      window.LimiarBestiario.renderLibrary(area, currentUser);
      return true;
    }
    if (!apiClient.available || (page !== 'perfil' && !currentUser) || !['perfil', 'campanhas', 'agentes'].includes(page)) { mode = ''; return false; }
    root = area;
    const next = { perfil: 'profile', campanhas: 'campaigns', agentes: 'agents' }[page];
    const changed = next !== mode;
    if (changed) { mode = next; failure = ''; message = ''; }
    draw();
    if (currentUser && (changed || (mode === 'campaigns' ? campaignId ? !campaign : !campaignList : mode === 'agents' ? !agents : !notices))) refresh();
    return true;
  }

  function draw() {
    if (!root || root.hidden || !mode) return;
    if (mode === 'profile' && !currentUser) { drawAuth(); return; }
    if (mode === 'profile') { drawProfile(); return; }
    if (mode === 'agents') { drawAgents(); return; }
    if (mode === 'campaigns') drawCampaigns();
  }
  function errorBox() {
    const error = failure || bootFailure;
    return error ? `<div class="platform-error" role="alert">${esc(error)} ${button('Tentar novamente', 'retry')}</div>` : '';
  }
  function loading() { return `<div class="platform-skeleton" role="status" aria-label="Carregando"><i></i><i></i><i></i></div>`; }
  function backToSheet() { return '<button type="button" class="plain-button" data-action="page" data-value="sheet">← Voltar à ficha</button>'; }

  async function refresh() {
    if (!currentUser || !mode || root?.hidden) return;
    const requested = ++refreshId;
    const activeMode = mode;
    const activeId = campaignId;
    try {
      if (activeMode === 'campaigns') {
        const data = await request(activeId ? `campaigns/${activeId}` : discover ? 'campaigns/public' : 'campaigns');
        if (requested !== refreshId) return;
        if (activeId) {
          campaign = data;
          if (data.archived) leaveTable();
          if (campaignTab === 'mesa' && table?.connected) {
            const attempt = table;
            try { await tableDetails(attempt); }
            catch { unavailable(attempt); }
            if (requested !== refreshId || campaignId !== activeId) return;
          }
        } else campaignList = data;
      } else if (activeMode === 'agents') {
        const { agents: next } = await request('characters');
        if (requested !== refreshId) return; agents = next;
      } else if (activeMode === 'profile') {
        const { items } = await request('notifications');
        if (requested !== refreshId) return; notices = items;
      }
      failure = '';
    } catch (error) {
      if (requested !== refreshId) return;
      if (activeId && [401, 403, 404].includes(error.status)) { leaveTable(); campaign = undefined; tableExtras = {}; if (dlg.open) dlg.close(); }
      failure = error.message;
    }
    if (activeMode === mode && !dlg.open) draw();
  }

  function drawAuth() {
    if (apiClient.staticHost) {
      root.innerHTML = `${backToSheet()}<section class="panel platform-panel"><h1>Perfil local</h1><p role="alert">${esc(apiClient.staticMessage)}</p>
        <div class="action-row">${apiClient.portal ? `<a class="button primary" href="${apiClient.portal}">Entrar ou criar conta</a>` : button('Tentar novamente', 'retry')}${button('Baixar backup local', 'backup')}</div></section>`;
      return;
    }
    const options = { login: ['Entrar', 'Entrar'], register: ['Criar conta', 'Cadastrar'], forgot: ['Recuperar acesso', 'Enviar link'], resend: ['Confirmar e-mail', 'Reenviar confirmação'], reset: ['Nova senha', 'Alterar senha'], confirm: ['Ativar conta', 'Confirmar e-mail e ativar'] };
    const [heading, action] = options[authMode];
    const login = authMode === 'login';
    const register = authMode === 'register';
    const reset = ['reset', 'confirm'].includes(authMode);
    const password = login || register || reset;
    root.innerHTML = `${backToSheet()}<section class="account-layout panel"><div class="account-art"><div class="brand"></div></div><div class="account-body"><h1>${heading}</h1>${pendingInvite() ? '<p>Entre para continuar o convite.</p>' : ''}${message ? `<p class="platform-message" role="status">${esc(message)}</p>` : ''}${errorBox()}
      <form data-platform-form="auth" class="platform-form">${register ? host.field('name', 'Nome de usuário', '', 'text', { required: true, wide: true }) : ''}${!reset ? host.field('email', 'E-mail', '', 'email', { required: true, wide: true }) : ''}
      ${password ? `<div class="field"><label for="account-password">Senha</label><span class="password-row"><input id="account-password" type="password" name="password" class="text-input" maxlength="128" ${login ? 'autocomplete="current-password"' : 'minlength="12" autocomplete="new-password"'} required>${button('Mostrar', 'toggle-password')}</span></div>` : ''}
      ${register || reset ? '<label class="field"><span>Confirmar senha</span><input class="text-input" type="password" name="confirm" minlength="12" maxlength="128" autocomplete="new-password" required></label><p data-password-feedback class="form-error" aria-live="polite"></p>' : ''}
      ${login ? '<label class="checkline"><input type="checkbox" name="remember">Lembrar de mim</label>' : ''}${register ? `<label class="checkline"><input type="checkbox" name="accept" required><span>Li os termos de uso e a política de privacidade.</span></label>${button('Ler termos e privacidade', 'terms')}` : ''}
      <p class="form-error" role="alert"></p><button type="submit" class="button primary">${action}</button></form>
      <div class="action-row">${login ? `${button('Criar conta', 'auth-mode', 'register')}${button('Esqueci minha senha', 'auth-mode', 'forgot')}${button('Confirmar e-mail', 'auth-mode', 'resend')}` : button('Voltar ao login', 'auth-mode', 'login')}</div>
      ${login ? `<div class="action-row">${providers.map((provider) => button(`Entrar com ${provider === 'google' ? 'Google' : 'Discord'}`, 'oauth', provider)).join('')}</div>` : ''}
      ${!mail ? '<p class="play-note">O envio de e-mail depende da configuração do servidor.</p>' : ''}</div></section>`;
    const signature = root.querySelector('.account-art .brand');
    for (const image of document.querySelectorAll('.topbar .brand img')) signature.append(image.cloneNode());
  }

  function drawProfile() {
    const pending = (notices || []).filter(({ state }) => state === 'open');
    root.innerHTML = `${backToSheet()}${title('Perfil', `${button('Editar perfil', 'edit-profile')}${button('Sair', 'logout')}`)}${errorBox()}
      <article class="panel platform-panel"><div class="member-card">${avatar(currentUser)}<div><h2>${esc(currentUser.name)}</h2><p>${esc(currentUser.email)}</p></div></div><div class="action-row">${button('Importar fichas e campanhas locais', 'migrate')}${button('Baixar backup local', 'backup')}${button('Preferências de visualização', 'preferences')}${button('Encerrar todas as sessões', 'logout-all')}${providers.map((provider) => button(`Vincular ${provider === 'google' ? 'Google' : 'Discord'}`, 'oauth', provider)).join('')}</div></article>
      <section class="panel platform-panel"><h2>Notificações</h2>${!notices && !failure ? loading() : pending.length ? pending.map((entry) => `<article class="entry-card"><p>${esc(entry.message)}</p><small>${time(entry.created_at)}</small><div class="action-row">${entry.kind === 'agent' ? button('Escolher agente', 'request-link', `${entry.campaign_id}:${entry.id}`, 'primary') : ''}${button('Marcar como lida', 'notice-read', entry.id)}</div></article>`).join('') : none('Nenhuma notificação pendente.')}</section>`;
  }

  function drawAgents() {
    root.innerHTML = `${backToSheet()}${title('Agentes', `${button('Importar dados locais', 'migrate')}${button('Novo agente', 'agent-new', '', 'primary')}`)}${errorBox()}
      ${!agents && !failure ? loading() : agents?.length ? `<div class="agent-browser">${agents.map((entry) => `<article class="panel platform-panel member-card">${avatar(entry)}<div><h2>${esc(entry.name)}</h2><p>${esc(entry.className || 'Sem classe')} · Nível ${entry.level} · ${entry.nex}%</p></div><div class="action-row">${button('Acessar ficha', 'agent-open', entry.id)}${button('Excluir minha ficha', 'agent-delete-own', entry.id, 'danger')}</div></article>`).join('')}</div>` : none('Você ainda não criou ou importou agentes para sua conta.')}`;
  }

  function filterCards() {
    const target = $('#campaign-cards', root);
    if (!target) return;
    const items = (campaignList?.entries || []).filter((item) => (discover || (!roleFilter || item.role === roleFilter) && item.archived === filterArchived && (!favorites || item.favorite)) && item.name.toLowerCase().includes(search.toLowerCase()));
    target.innerHTML = items.map((item) => {
      const cover = picture(item.cover);
      return `<article class="campaign-card panel"><div class="campaign-art">${cover ? `<img loading="lazy" src="${cover}" alt="" width="600" height="190">` : ''}<div>${status(item.archived ? 'Arquivada' : item.session)}</div></div><div class="campaign-card-body"><p class="eyebrow">${labels[item.role]}</p><h2>${esc(item.name)}</h2><p>${item.membersCount}/${item.capacity} participantes · ${new Date(item.since).toLocaleDateString('pt-BR')}</p><div class="action-row">${item.role === 'public' ? button('Participar', 'public-join', item.id, 'primary') : `${button('Acessar', 'campaign-open', item.id, 'primary')}${button(item.favorite ? '★ Favorita' : '☆ Favoritar', 'campaign-favorite', `${item.id}:${!item.favorite}`)}`}${item.role === 'master' ? button('Configurar', 'campaign-config', item.id) : ''}</div></div></article>`;
    }).join('') || none('Nenhuma campanha encontrada.');
  }

  function drawCampaigns() {
    if (!campaignId) {
      root.innerHTML = `${backToSheet()}${title(discover ? 'Campanhas públicas' : 'Campanhas', `${button(discover ? 'Minhas campanhas' : 'Descobrir públicas', 'discover')}${button('Nova campanha', 'campaign-new', '', 'primary')}`, campaignList ? `${campaignList.total} ${campaignList.total === 1 ? 'campanha' : 'campanhas'}` : '')}${errorBox()}
        <div class="filter-bar"><input type="search" class="text-input" name="campaign-search" placeholder="Pesquisar campanha" value="${esc(search)}" aria-label="Pesquisar campanha"><select class="text-input" name="campaign-role" aria-label="Meu papel"><option value="">Todos os papéis</option><option value="master" ${roleFilter === 'master' ? 'selected' : ''}>Mestre</option><option value="player" ${roleFilter === 'player' ? 'selected' : ''}>Jogador</option></select>${button(favorites ? '★ Favoritas' : '☆ Favoritas', 'filter-favorite')}${button(filterArchived ? 'Ver ativas' : 'Arquivadas', 'filter-archived')}</div>
        ${!campaignList && !failure ? loading() : '<div class="campaign-grid" id="campaign-cards"></div>'}`;
      filterCards();
      return;
    }
    if (!campaign) { root.innerHTML = `${button('Voltar às campanhas', 'campaign-back')}${errorBox()}${!failure ? loading() : ''}`; return; }
    const c = campaign;
    const cover = picture(c.cover);
    const master = c.role === 'master';
    const tools = `${c.canInvite ? button('Convidar jogador', 'invite-list') : ''}${master ? button('Convidar agente', 'agent-invite') : ''}${!c.archived && campaignTab !== 'mesa' ? tableButton(c) : ''}`;
    root.innerHTML = `${button('Voltar às campanhas', 'campaign-back')}<header class="campaign-hero">${cover ? `<img src="${cover}" alt="" width="900" height="280">` : ''}<div>${status(c.archived ? 'Arquivada' : c.session)}<h1>${esc(c.name)}</h1><p>${esc(c.description)}</p><p>Mestre ${esc(c.master)} · ${c.membersCount}/${c.capacity} participantes · ${c.members.filter((item) => item.status !== 'offline').length} online</p><div class="action-row">${tools}</div></div></header>${errorBox()}
      <nav class="platform-tabs" aria-label="Áreas da campanha">${Object.entries(tabs).filter(([key]) => !['configuracoes', 'ameacas'].includes(key) || master).map(([key, label]) => `<button type="button" class="button ${key === campaignTab ? 'primary' : ''}" aria-pressed="${key === campaignTab}" data-platform="campaign-tab" data-value="${key}">${label}</button>`).join('')}</nav><section class="panel platform-panel">${campaignContent(c)}</section>`;
  }

  function campaignContent(c) {
    const master = c.role === 'master';
    if (!master && ['configuracoes', 'ameacas'].includes(campaignTab)) return none('Área exclusiva do mestre.');
    if (campaignTab === 'agentes') return agentCards(c);
    if (campaignTab === 'ameacas') return master ? window.LimiarBestiario.campaignMarkup(c) : none('Área exclusiva do mestre.');
    if (campaignTab === 'jogadores') return `<h2>Jogadores</h2><div class="entry-list">${c.members.map((entry) => `<article class="entry-card member-card">${avatar(entry)}<div><h3>${esc(entry.name)} · ${labels[entry.role]}</h3>${status(entry.status)}<p>Entrou em ${time(entry.joined_at)}${entry.agents.length ? ` · ${esc(entry.agents.join(', '))}` : ''}</p></div>${master && entry.role !== 'master' ? button('Remover', 'member-remove', entry.id, 'danger') : ''}</article>`).join('')}</div>`;
    if (campaignTab === 'mesa') return campaignTable(c);
    if (campaignTab === 'historico') return `<h2>Histórico da campanha</h2>${c.events.length ? `<ol class="platform-timeline">${c.events.map((entry) => `<li><b>${esc(entry.kind)}</b><span>${esc(entry.actor)} · ${time(entry.at)}</span>${entry.detail.message ? `<p>${esc(entry.detail.message)}</p>` : ''}${entry.detail.agent ? `<p>${esc(entry.detail.agent)}${entry.detail.before && entry.detail.after ? ` · Vida ${entry.detail.before.hp.current}→${entry.detail.after.hp.current} · PD ${entry.detail.before.determination.current}→${entry.detail.after.determination.current}` : ''}</p>` : ''}</li>`).join('')}</ol>` : none('Nenhum evento registrado.')}`;
    if (campaignTab === 'notas') return `<div class="section-row"><h2>Diário da campanha</h2>${master ? button('Editar diário', 'notes', 'shared') : ''}</div><p class="platform-notes">${esc(c.notes || 'Nenhuma anotação compartilhada.')}</p>${master ? `<div class="section-row"><h3>Notas privadas</h3>${button('Editar notas privadas', 'notes', 'private')}</div><p class="platform-notes">${esc(c.secretNotes || 'Nenhuma nota privada.')}</p>` : ''}`;
    return `<h2>Configurações</h2><p>Privacidade ${c.privacy === 'private' ? 'privada' : 'pública'} · ${c.capacity} lugares</p><div class="action-row">${button('Editar campanha e permissões', 'campaign-edit', '', 'primary')}${button('Tabela de progressão', 'campaign-rules')}${button('Regras de dano', 'campaign-damage')}${button(c.archived ? 'Reativar campanha' : 'Arquivar campanha', 'archive')}</div>`;
  }

  function resourceBar(label, value) {
    return `<label class="campaign-meter"><span>${label} <b>${value.current}/${value.max}</b></span><progress aria-label="${label}" value="${value.current}" max="${Math.max(1, value.max)}"></progress></label>`;
  }
  function agentCards(c) {
    const master = c.role === 'master';
    return `<div class="section-row"><h2>Agentes vinculados <small>${c.agents.length}</small></h2>${!c.archived && (master || c.settings.playerLink) ? button('+ Adicionar agente', 'link-agent', c.id, 'primary') : ''}</div>${c.agents.length ? `<div class="agent-browser">${c.agents.map((entry) => `<article class="campaign-agent-card entry-card">${avatar(entry)}<div><h3>${esc(entry.name)}</h3><p>${esc(entry.className || 'Sem classe')}${entry.canRead ? ` · Nível ${entry.level} · NEX ${entry.nex}%` : ''}</p><p>${esc(entry.player)}${entry.canRead && entry.origin ? ` · ${esc(entry.origin)}` : ''}</p>${status(entry.status)}</div>${entry.canRead && entry.resources ? `<div class="campaign-agent-values">${resourceBar('Vida', entry.resources.hp)}${resourceBar('Determinação', entry.resources.determination)}${entry.conditions.length ? `<small>${entry.conditions.map(({ name }) => esc(name)).join(' · ')}</small>` : ''}</div>` : ''}<div class="action-row">${entry.canRead ? button(entry.own ? 'Acessar minha ficha' : 'Acessar ficha', 'campaign-agent', entry.id, 'outline-accent') : `<span class="agent-private" title="Esta ficha é privada. Somente o proprietário e o mestre da campanha possuem acesso." tabindex="0">${host.icon('lock')} Ficha privada</span>`}${master || entry.own ? `<details><summary>Gerenciar</summary>${button('Desvincular', 'agent-unlink', entry.id)}${entry.own && !master ? button(entry.grantsMaster ? 'Revogar edição do mestre' : 'Autorizar edição do mestre', 'agent-permission', `${entry.id}:${!entry.grantsMaster}`) : ''}</details>` : ''}</div></article>`).join('')}</div>` : none('Nenhum agente vinculado.')}`;
  }
  function tableButton(c) {
    const start = c.role === 'master' && c.session !== 'active';
    return button(start ? (c.session === 'paused' ? 'Retomar mesa' : 'Iniciar mesa') : 'Entrar na mesa', 'table-start', start ? 'start' : '', 'primary');
  }
  function campaignTable(c) {
    if (c.archived) return none('Campanha arquivada.');
    if (table?.failed) return `<div role="alert"><h2>Mesa virtual temporariamente indisponível</h2>
      <p>${apiClient.tableMessage}</p>
      <div class="action-row">${button('Tentar novamente', 'table-start', table.start ? 'start' : '', 'primary')}${button('Voltar à campanha', 'table-back')}</div></div>`;
    if (table?.connecting) return '<p role="status">Conectando à mesa virtual…</p>' + button('Voltar à campanha', 'table-back');
    if (!table?.connected) return tableButton(c);
    const master = c.role === 'master';
    const play = c.agents.filter((agent) => agent.own).map((agent) => button('Jogar com ' + agent.name, 'table-play', agent.id)).join('');
    return `<div class="section-row"><h2>Mesa ao vivo</h2><span data-session-clock>${elapsed(c)}</span></div><p>${esc(c.settings.tableNotes)}</p><div class="action-row">${button('Abrir encontro', 'board', '', 'primary')}${play}${button('Voltar à campanha', 'table-back')}
      ${master ? `${c.session === 'active' ? button('Pausar sessão', 'session', 'paused') : c.session === 'paused' ? button('Retomar sessão', 'session', 'active') : ''}${['active', 'paused'].includes(c.session) ? button('Finalizar sessão', 'session-end') : ''}${button('Rolagem privada', 'private-roll')}${button('Enviar aviso', 'notice-send')}` : ''}</div>${window.LimiarBestiario.tableMarkup(c, tableExtras)}`;
  }

  function elapsed(c) {
    const seconds = Math.max(0, Math.floor((c.elapsed + (c.startedAt ? Date.now() - c.startedAt : 0)) / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function openCampaign(id, tab = 'agentes', navigation = true) {
    leaveTable();
    if (dlg.open) dlg.close();
    if (navigation) window.history.pushState(null, '', `/campanhas/${id}/${tab}`);
    campaignId = id; campaignTab = tab; campaign = undefined; failure = ''; tableExtras = {};
    host.openPage('campanhas');
  }
  function openCampaigns(navigation = true) {
    leaveTable();
    if (navigation && location.pathname !== '/campanhas') window.history.pushState(null, '', '/campanhas');
    campaignList = campaignId = campaign = undefined; tableExtras = {}; failure = '';
    host.openPage('campanhas');
  }
  function routeCampaign() {
    const match = /^\/campanhas(?:\/([a-f0-9-]{36})(?:\/([a-z]+))?)?\/?$/.exec(location.pathname);
    if (!match) return false;
    if (!currentUser) host.openPage('perfil');
    else if (!match[1]) openCampaigns(false);
    else openCampaign(match[1], Object.hasOwn(tabs, match[2]) ? match[2] : 'agentes', false);
    return true;
  }
  function modal(heading, content) {
    dlg.innerHTML = `<div class="dialog-header"><h2 id="platform-dialog-heading">${esc(heading)}</h2>${button('Fechar', 'close')}</div><div class="dialog-body">${content}</div>`;
    if (!dlg.open) dlg.showModal();
    (dlg.querySelector('input,select,textarea') || dlg.querySelector('button'))?.focus();
  }
  function form(heading, fields, handler, label = 'Salvar') {
    modal(heading, `<form class="platform-form" data-platform-form="modal">${fields}<p class="form-error" role="alert"></p><button type="submit" class="button primary">${label}</button></form>`);
    dlg.querySelector('form').save = handler;
  }
  const check = (key, label, on) => `<label class="checkline"><input type="checkbox" name="${key}" ${on ? 'checked' : ''}>${esc(label)}</label>`;
  function imageField(label, source = '') { return `<label class="field"><span>${esc(label)}</span><input type="file" name="image" accept="image/jpeg,image/png,image/webp" data-image="${esc(picture(source))}"></label><div class="media-preview" data-image-preview>${picture(source) ? `<img src="${picture(source)}" alt="Imagem atual">` : ''}</div>`; }
  function rowsToText(rows) { return rows.map((row) => `${row.level}, ${row.nex}, ${row.pd}${row.benefits.length ? `, ${row.benefits.join(' | ')}` : ''}`).join('\n'); }
  function parseRows(input) {
    if (!input.trim()) return null;
    return window.LimiarProgressao.validateRules(input.trim().split(/\r?\n/).map((line) => {
      const [level, nex, pd, ...rest] = line.split(',');
      return { level: Number(level), nex: Number(nex), pd: Number(pd), benefits: rest.join(',').split('|') };
    }));
  }
  function editCampaign() {
    const c = campaignId ? campaign : null;
    const cfg = c?.settings || {};
    form(c ? 'Configurações da campanha' : 'Nova campanha', host.field('name', 'Nome da campanha', c?.name, 'text', { required: true }) + host.field('description', 'Descrição', c?.description, 'textarea') + imageField('Capa personalizada', c?.cover) +
      host.field('capacity', 'Quantidade máxima de participantes', c?.capacity || 6, 'number', { min: 1, max: 100, required: true }) + host.selectField('privacy', 'Privacidade', [['private', 'Privada'], ['public', 'Pública na listagem']], c?.privacy || 'private') +
      host.selectField('pointsLabel', 'Sigla de pontos da campanha', [['PD', 'PD'], ['PE', 'PE']], cfg.pointsLabel || 'PD') +
      host.field('metersPerSquare', 'Metros por quadrado', cfg.metersPerSquare || 1.5, 'number', { min: .01, max: 1000, step: 'any', required: true }) + check('playerInvites', 'Jogadores podem gerar convites', cfg.playerInvites) + check('playerTurns', 'Jogadores podem avançar o turno', cfg.playerTurns) + check('playerLink', 'Jogadores podem vincular seus agentes', cfg.playerLink !== false) +
      host.field('tableNotes', 'Configurações da mesa', cfg.tableNotes, 'textarea') + (!c ? host.field('progression', 'Tabela opcional: nível, NEX, PD, benefícios', '', 'textarea') : ''), async (values, element) => {
      const settings = { playerInvites: values.playerInvites === 'on', playerTurns: values.playerTurns === 'on', playerLink: values.playerLink === 'on', tableNotes: values.tableNotes, pointsLabel: values.pointsLabel, metersPerSquare: Number(values.metersPerSquare) };
      if (!c) settings.progression = parseRows(values.progression);
      const result = await request(c ? `campaigns/${c.id}` : 'campaigns', { method: c ? 'PATCH' : 'POST', data: { ...values, image: undefined, progression: undefined, cover: element.elements.image.dataset.image, capacity: Number(values.capacity), settings, version: c?.version } });
      dlg.close(); openCampaign(result.id, c ? 'configuracoes' : 'agentes');
    }, c ? 'Salvar' : 'Criar campanha');
  }

  async function showInvites() {
    const { items } = await request(`campaigns/${campaignId}/invites`);
    modal('Convidar jogador', `${button('Gerar convite', 'invite-new', '', 'primary')}${items.length ? `<ol class="platform-timeline">${items.map((item) => `<li><b>${item.uses}/${item.capacity} usos</b><span>${item.revoked ? 'Revogado' : `Até ${time(item.expires_at)}`}</span>${!item.revoked && campaign.role === 'master' ? button('Revogar', 'invite-revoke', item.id) : ''}</li>`).join('')}</ol>` : none('Nenhum convite criado.')}`);
  }
  function createInvite() {
    form('Gerar link de convite', host.field('hours', 'Validade em horas', 48, 'number', { min: 1, max: 720, required: true }) + host.field('uses', 'Limite de utilizações', 1, 'number', { min: 1, max: 100, required: true }), async (data) => {
      const result = await request(`campaigns/${campaignId}/invites`, { method: 'POST', data: { hours: Number(data.hours), uses: Number(data.uses) } });
      lastInvite = result;
      try { Object.assign(lastInvite, await request(`campaigns/${campaignId}/qr`, { method: 'POST', data: { token: result.token } })); } catch (error) { host.toast(error.message, true); }
      modal('Convite criado', `<label class="field"><span>Link de entrada</span><input class="text-input" id="platform-invite-url" readonly value="${esc(lastInvite.link)}"></label>${lastInvite.qr ? `<img class="invite-qr" src="${picture(lastInvite.qr)}" alt="Código QR do convite" width="220" height="220">` : ''}<div class="action-row">${button('Copiar link', 'invite-copy')}${navigator.share ? button('Compartilhar link', 'invite-share') : ''}${button('Ver convites', 'invite-list')}</div>`);
    }, 'Gerar link');
  }
  async function chooseAgent(id, notification) {
    const { agents: list } = await request('characters');
    pendingLink = { id, notification, creating: false };
    const selectedClasses = [...new Set(list.map((entry) => entry.className).filter(Boolean))].sort();
    form('Adicionar agente', `<div class="filter-bar agent-picker-filters"><input class="text-input" type="search" aria-label="Pesquisar personagens" placeholder="Pesquisar personagens"><select class="text-input" aria-label="Filtrar classe"><option value="">Todas as classes</option>${selectedClasses.map((label) => `<option>${esc(label)}</option>`).join('')}</select><select class="text-input" aria-label="Ordenar personagens"><option value="name">Nome</option><option value="level">Nível</option></select></div><div class="agent-picker" data-agent-picker></div><input type="hidden" name="characterId"><div class="action-row">${button('Criar novo agente', 'agent-new-linked')}${button('Cancelar', 'close')}</div>`, async ({ characterId }) => {
      if (!characterId) throw new Error('Escolha um agente.');
      await request(`campaigns/${id}/link`, { method: 'POST', data: { characterId, notification } });
      pendingLink = null; dlg.close(); openCampaign(id);
    }, 'Confirmar vinculação');
    const picker = dlg.querySelector('[data-agent-picker]');
    const formEl = picker.closest('form');
    const filters = Array.from(formEl.querySelectorAll('.agent-picker-filters input,.agent-picker-filters select'));
    const renderPicker = () => {
      const [query, category, order] = filters.map((control) => control.value);
      const visible = list.filter((entry) => (!category || entry.className === category) && entry.name.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
      visible.sort((a, b) => (order === 'level' ? b.level - a.level : 0) || a.name.localeCompare(b.name, 'pt-BR'));
      picker.innerHTML = visible.length ? visible.map((entry) => `<article class="campaign-agent-card entry-card">${avatar(entry)}<div><h3>${esc(entry.name)}</h3><p>${esc(entry.className || 'Sem classe')}${entry.origin ? ` · ${esc(entry.origin)}` : ''} · Nível ${entry.level} · NEX ${entry.nex}%</p><small>${entry.campaignId ? `Vinculado a ${esc(entry.campaignName)}` : 'Disponível'}</small></div><button class="button" type="button" data-pick="${entry.id}" aria-pressed="${formEl.elements.characterId.value === entry.id}" ${entry.campaignId ? 'disabled' : ''}>Selecionar<span class="sr-only"> ${esc(entry.name)}</span></button></article>`).join('') : none('Nenhum agente encontrado. Crie um agente ou ajuste os filtros.');
    };
    picker.addEventListener('click', (event) => {
      const selection = event.target.closest('[data-pick]');
      if (!selection || selection.disabled) return;
      formEl.elements.characterId.value = selection.dataset.pick;
      picker.querySelectorAll('[data-pick]').forEach((item) => item.setAttribute('aria-pressed', String(item === selection)));
    });
    for (const filter of filters) filter.addEventListener('input', renderPicker);
    renderPicker();
  }
  function showPrivateAgent(record, scope) {
    const data = record.data;
    const rules = window.LimiarRules;
    const values = rules.resourceValues(data);
    const list = (title, items, item) => `<details><summary>${title} · ${items.length}</summary>${items.length ? `<ul>${items.map(item).join('')}</ul>` : '<p>Sem registros.</p>'}</details>`;
    const items = (names) => names || [];
    modal(record.name, `<article class="private-sheet"><p>${esc(record.className)} · ${esc(record.origin || 'Sem origem')} · Nível ${record.level} · NEX ${record.nex}%</p>${resourceBar('Vida', values.hp)}${resourceBar('Determinação', values.determination)}<p>${esc(data.description)}</p><dl class="wizard-review">${Object.entries(rules.motor.attributes(data)).map(([key, value]) => `<dt>${key}</dt><dd>${value}</dd>`).join('')}</dl>${list('Perícias', rules.mechanics.skills, (skill) => `<li>${esc(skill.name)} · ${rules.motor.skill(data, skill.key).total}</li>`)}${list('Habilidades', items(data.abilities), (item) => `<li><b>${esc(item.name)}</b>${rules.rituals.rich(item.description)}</li>`)}${list('Inventário', [...items(data.inventory), ...items(data.attacks)], (item) => `<li>${esc(item.name)}${item.quantity ? ` · ${item.quantity} unidades` : ''}${item.notes ? ` · ${esc(item.notes)}` : ''}</li>`)}${list('Rituais', items(data.rituals), (item) => `<li><b>${esc(item.name)}</b> · ${esc(item.element)}${rules.rituals.rich(item.description)}</li>`)}${list('Condições', items(data.combat.conditions), (item) => `<li>${esc(item.name)}</li>`)}${data.notes ? `<details><summary>Anotações da ficha</summary><p>${esc(data.notes)}</p></details>` : ''}${record.canEdit ? button('Editar ficha autorizada', 'agent-edit-permitted', record.id) : ''}</article>`);
    privateView = scope;
  }
  async function openAgent(id, attempt = null) {
    const generation = sessionVersion;
    const previous = cache.get(id);
    if (previous?.agent && (previous.retry || host.pending(id) || agentQueue.has(id))) {
      if (dlg.open) dlg.close();
      if (attempt) { host.toast('Aguarde a sincronização da ficha antes de jogar.'); return; }
      host.openLocal(id);
      return;
    }
    const result = await request(`characters/${id}`);
    if (generation !== sessionVersion || (attempt && table !== attempt)) return;
    let connection;
    if (attempt) {
      try { ({ connection } = await request(`characters/${id}/connection`)); }
      catch { unavailable(attempt); return; }
      if (attempt !== table || generation !== sessionVersion) return;
      if (!connection || connection.tableId !== attempt.id) { refresh(); return; }
      attempt.agent = id;
      attempt.back = document.createElement('button');
      attempt.back.type = 'button';
      attempt.back.className = 'plain-button';
      attempt.back.textContent = 'Voltar à campanha';
      attempt.back.addEventListener('click', leavePlay);
      $('#connections').append(attempt.back);
    }
    cache.set(id, { server: result, linked: Boolean(connection) });
    if (dlg.open) dlg.close();
    const entry = cache.get(id);
    entry.agent = host.openCloud(result, connection);
    entry.local = exportable(entry.agent);
  }
  async function createAgent(data) {
    const result = await request('characters', { method: 'POST', data: { data, sourceId: data.id } });
    agents = undefined;
    if (pendingLink?.creating) {
      const waiting = pendingLink;
      openCampaign(waiting.id);
      await chooseAgent(waiting.id, waiting.notification);
      dlg.querySelector(`[data-pick="${result.id}"]`)?.click();
      return;
    }
    await openAgent(result.id);
  }

  function merge(base, edited, remote, conflict = []) {
    if (equals(base, edited)) return remote;
    if (equals(base, remote) || equals(edited, remote)) return edited;
    if ([base, edited, remote].every((item) => item && typeof item === 'object' && !Array.isArray(item))) {
      return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(edited), ...Object.keys(remote)])].map((key) => [key, merge(base[key], edited[key], remote[key], conflict)]).filter(([, value]) => value !== undefined));
    }
    conflict.push(true);
    return remote;
  }
  function applyEdits(target, before, after) {
    if (equals(before, after)) return target;
    if ([before, after].every((value) => value && typeof value === 'object' && !Array.isArray(value))) {
      return Object.fromEntries([...new Set([...Object.keys(target || {}), ...Object.keys(before), ...Object.keys(after)])]
        .map((key) => [key, applyEdits(target?.[key], before[key], after[key])]).filter(([, value]) => value !== undefined));
    }
    return after;
  }
  function exportable(agent) {
    const { cloud, cloudVersion, id, campaignId: localCampaign, resourceEvents, resourceArchive, ...data } = structuredClone(agent);
    return data;
  }
  function withoutMeta(data) { const { id, ...rest } = data; return rest; }
  function retrySaves() {
    for (const entry of cache.values()) {
      if (entry.retry && entry.agent) { clearTimeout(entry.retry); saveAgent(entry.agent); }
    }
  }
  async function saveAgent(agent, { required = false } = {}) {
    const entry = cache.get(agent.id);
    if (entry && entry.agent !== agent) {
      if (required) throw new Error('Reabra a ficha antes de executar a ação.');
      return;
    }
    if (required) {
      const deadline = Date.now() + 4500;
      while (agentQueue.has(agent.id) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      if (!currentUser || !entry || host.pending(agent.id) || agentQueue.has(agent.id)) throw new Error('Aguarde a sincronização da ficha antes de rolar.');
    } else if (!currentUser || !entry || host.pending(agent.id) || agentQueue.has(agent.id)) return;
    const data = exportable(agent);
    const captured = structuredClone(data);
    if (!entry.local) { entry.local = data; return; }
    clearTimeout(entry.retry);
    entry.retry = undefined;
    if (equals(entry.local, data)) { host.cloudStatus(agent, 'Ficha sincronizada'); return; }
    host.cloudStatus(agent, 'Sincronizando ficha…');
    const job = { user: currentUser.id, playing: entry.linked }; agentQueue.set(agent.id, job);
    try {
      const remote = await request(`characters/${agent.id}`);
      if (currentUser?.id !== job.user || cache.get(agent.id) !== entry) {
        if (required) throw new Error('Reabra a ficha antes de executar a ação.');
        return;
      }
      // Os comandos de combate da mesa já alteram estes campos no servidor.
      if (job.playing) for (const key of ['attributes', 'attributeAdjustments', 'dtBonus', 'graphScale', 'pointsLabel', 'effectSources', 'hpMax', 'bonuses', 'resourceRules', 'resources', 'combat', 'progression', 'trainingPlan', 'damageProfile']) { data[key] = remote.data[key]; entry.local[key] = remote.data[key]; }
      if (job.playing) {
        for (const key of ['level', 'pd', 'nex', 'benefits']) { data.progress[key] = remote.data.progress[key]; entry.local.progress[key] = remote.data.progress[key]; }
        for (const key of ['name', 'class']) { data.identity[key] = remote.data.identity[key]; entry.local.identity[key] = remote.data.identity[key]; }
      }
      const baseline = withoutMeta(entry.server.data);
      const recordedLocal = applyEdits(baseline, entry.local, data);
      const conflicts = [];
      const merged = merge(baseline, recordedLocal, withoutMeta(remote.data), conflicts);
      if (conflicts.length) throw new Error('Há uma edição conflitante. Baixe a ficha atual em JSON antes de reabri-la.');
      if (!equals(merged, withoutMeta(remote.data))) entry.server = await request(`characters/${agent.id}`, { method: 'PATCH', data: { version: remote.version, data: merged } });
      else entry.server = remote;
      entry.local = captured;
      entry.attempts = 0;
      host.cloudStatus(agent, 'Ficha sincronizada');
      if (!equals(captured, exportable(agent))) setTimeout(() => saveAgent(agent), 80);
    } catch (error) {
      if (cache.get(agent.id) === entry) {
        host.cloudStatus(agent, 'Alterações pendentes no servidor');
        if (error.transient || error.data?.code === 'STALE_CHARACTER') {
          entry.attempts = (entry.attempts || 0) + 1;
          entry.retry = setTimeout(() => saveAgent(agent), apiClient.retryDelay(entry.attempts - 1));
        }
        if (!required && (!entry.retry || entry.attempts === 1)) host.toast(error.message, true);
      }
      if (required) throw error;
    }
    finally { if (agentQueue.get(agent.id) === job) agentQueue.delete(agent.id); }
  }

  function pendingInvite() { return location.hash.match(/^#convite-conta=([A-Za-z0-9_-]{43})$/)?.[1]; }
  async function routeHash() {
    if (!location.hash && routeCampaign()) return;
    if (/^#oauth-(perfil|erro|vinculo)$/.test(location.hash)) {
      const result = location.hash;
      const invite = sessionStorage.getItem('limiar-oauth-invite');
      sessionStorage.removeItem('limiar-oauth-invite');
      history.replaceState(null, '', currentUser && invite ? `/#convite-conta=${invite}` : '/');
      host.openPage('perfil');
      if (result !== '#oauth-perfil') { failure = result === '#oauth-vinculo' ? 'Entre na conta por senha e vincule o provedor pelo perfil.' : 'Não foi possível concluir o login no provedor.'; draw(); }
      if (currentUser && invite) routeHash();
      return;
    }
    const confirm = location.hash.match(/^#confirmar=([\w-]{43})$/)?.[1];
    const reset = location.hash.match(/^#redefinir=([\w-]{43})$/)?.[1];
    if (confirm) {
      authMode = 'confirm'; host.openPage('perfil'); draw(); return;
    }
    if (reset) { authMode = 'reset'; host.openPage('perfil'); return; }
    const token = pendingInvite();
    if (!token) return;
    if (!currentUser) {
      host.openPage('perfil');
      try { await request(`invites/${token}`); }
      catch (error) { modal('Convite indisponível', `<p>${esc(error.message)}</p>`); }
      return;
    }
    try {
      const preview = await request(`invites/${token}`);
      form('Convite de campanha', `<p>Participar de <b>${esc(preview.name)}</b>? Você pode vincular um agente depois.</p>`, async () => {
        const result = await request(`invites/${token}`, { method: 'POST', data: {} });
        history.replaceState(null, '', '/'); dlg.close(); openCampaign(result.id);
      }, 'Confirmar participação');
    } catch (error) { modal('Convite indisponível', `<p>${esc(error.message)}</p>`); }
  }

  const control = {
    retry: () => apiClient.staticHost ? location.reload() : currentUser ? refresh() : bootstrap(),
    close: () => dlg.close(),
    'auth-mode': (stage) => { authMode = stage; message = failure = ''; draw(); },
    'toggle-password': (_, target) => { const input = target.previousElementSibling; input.type = input.type === 'password' ? 'text' : 'password'; target.textContent = input.type === 'text' ? 'Ocultar' : 'Mostrar'; },
    terms: () => modal('Termos e privacidade do Limiar', '<p>Use a plataforma para organizar suas mesas e compartilhar conteúdo com autorização dos participantes. Guarde suas credenciais e links de convite.</p><p>O servidor armazena o nome, o e-mail, a senha em forma de hash e os registros de jogo. As permissões das campanhas controlam quem vê as fichas, as notas e as rolagens. O e-mail é usado para confirmação e recuperação de acesso.</p>'),
    oauth: (provider) => form('Continuar com o provedor', `<label class="checkline"><input type="checkbox" required>Aceito os termos de uso e a política de privacidade.</label>${button('Ler termos e privacidade', 'terms')}`, async () => {
      if (pendingInvite()) sessionStorage.setItem('limiar-oauth-invite', pendingInvite());
      location.assign(apiClient.endpoints.api(`platform/auth/oauth/${provider}/start?terms=yes`));
    }, 'Continuar'),
    logout: () => logout(false), 'logout-all': () => logout(true),
    'edit-profile': () => form('Editar perfil', host.field('name', 'Nome de exibição', currentUser.name, 'text', { required: true }) + imageField('Foto de perfil', currentUser.avatar), async (values, element) => {
      currentUser = (await request('profile', { method: 'PATCH', data: { name: values.name, avatar: element.elements.image.dataset.image } })).user;
      dlg.close(); host.rerender();
    }),
    backup: host.backup,
    preferences: host.preferences,
    'global-search': async () => {
      const local = host.localAgents().map((item) => ({ id: item.id, name: item.identity.name, kind: 'local', label: 'Ficha local' }));
      modal('Buscar no Limiar', '<input type="search" id="global-query" class="text-input" aria-label="Buscar agentes e campanhas" placeholder="Agente ou campanha"><div id="global-results" class="entry-list"></div>');
      let collection = local;
      const input = $('#global-query', dlg);
      const result = $('#global-results', dlg);
      const drawResults = () => {
        const query = input.value.trim().toLowerCase();
        result.innerHTML = collection.filter((item) => item.name.toLowerCase().includes(query)).slice(0, 15).map((item) => button(`${item.name} · ${item.label}`, item.kind === 'agent' ? 'agent-open' : item.kind === 'campaign' ? 'campaign-open' : 'open-local', item.id)).join('') || none('Nenhum resultado encontrado.');
      };
      input.addEventListener('input', drawResults); drawResults();
      if (currentUser) {
        const [mine, rooms] = await Promise.all([request('characters'), request('campaigns')]);
        collection = [...mine.agents.map((item) => ({ ...item, kind: 'agent', label: 'Agente' })), ...rooms.entries.map((item) => ({ ...item, kind: 'campaign', label: 'Campanha' })), ...local];
        if (input.isConnected) drawResults();
      }
    },
    'open-local': (id) => { dlg.close(); host.openLocal(id); },
    migrate: () => form('Importar dados deste navegador', '<p>Copiar fichas e campanhas locais para a conta. Uma nova importação reconhece os registros já copiados.</p>', async () => {
      let count = 0;
      const imported = new Map();
      for (const item of host.campaigns()) { const result = await request('campaigns', { method: 'POST', data: { name: item.name, description: item.notes, sourceId: item.id } }); imported.set(item.id, result.id); count++; }
      for (const item of host.localAgents()) {
        const agent = await request('characters', { method: 'POST', data: { data: item, sourceId: item.id } });
        const destination = imported.get(item.campaignId);
        if (destination) await request(`campaigns/${destination}/link`, { method: 'POST', data: { characterId: agent.id } }).catch((error) => { if (error.status !== 409) throw error; });
        count++;
      }
      dlg.close(); host.toast(`${count} registros conferidos na conta.`); refresh();
    }, 'Importar'),
    'agent-new': () => { pendingLink = null; mode = ''; host.newAgent(); },
    'agent-new-linked': () => {
      const waiting = pendingLink;
      if (!waiting) return;
      waiting.creating = true; dlg.close(); mode = '';
      host.newAgent(() => { openCampaign(waiting.id); chooseAgent(waiting.id, waiting.notification).catch((error) => host.toast(error.message, true)); });
    },
    'agent-open': (id) => openAgent(id),
    'agent-delete-own': async (id) => {
      const record = await request(`characters/${id}`);
      form('Excluir minha ficha', `<p>Excluir ${esc(record.name)} da conta e encerrar seu vínculo com a campanha?</p>`, async () => {
        await request(`characters/${id}`, { method: 'DELETE', data: { version: record.version } });
        cache.delete(id); host.forgetCloud(id); dlg.close(); refresh();
      }, 'Excluir ficha');
    },
    'campaign-open': (id) => openCampaign(id),
    'campaign-config': (id) => openCampaign(id, 'configuracoes'),
    discover: () => { discover = !discover; campaignList = undefined; draw(); refresh(); },
    'public-join': (id) => form('Participar da campanha', '<p>Você poderá vincular um agente depois de entrar.</p>', async () => {
      await request(`campaigns/${id}/public-join`, { method: 'POST', data: {} }); dlg.close(); discover = false; campaignList = undefined; openCampaign(id);
    }, 'Confirmar participação'),
    'campaign-back': () => openCampaigns(),
    'campaign-new': editCampaign, 'campaign-edit': editCampaign,
    'campaign-tab': (value) => {
      if (!Object.hasOwn(tabs, value) || campaignTab === value) return;
      leaveTable();
      campaignTab = value;
      window.history.pushState(null, '', `/campanhas/${campaignId}/${value}`);
      draw();
      refresh();
    },
    'table-start': (value) => startTable(value === 'start'),
    'table-play': (id) => table?.connected && openAgent(id, table),
    'table-back': () => openCampaign(campaignId),
    'filter-favorite': () => { favorites = !favorites; draw(); }, 'filter-archived': () => { filterArchived = !filterArchived; draw(); },
    'campaign-favorite': async (value) => { const [id, yes] = value.split(':'); await request(`campaigns/${id}/favorite`, { method: 'PATCH', data: { value: yes === 'true' } }); refresh(); },
    'campaign-rules': () => form('Regras de progressão', '<p>Uma linha por marco. Separe nível, NEX e pontos por vírgulas. Benefícios podem ser separados por |. Uma tabela vazia restaura os marcos iniciais.</p>' + host.field('rules', 'Tabela', campaign.settings.progression ? rowsToText(campaign.settings.progression) : '', 'textarea', { placeholder: '1, 5, 1\n4, 20, 4' }), async ({ rules }) => {
      await changeCampaign({ settings: { progression: parseRows(rules) } }); dlg.close(); draw();
    }),
    'campaign-damage': () => {
      const current = window.LimiarMecanicas.damageRules(campaign.settings.damageRules);
      form('Regras de dano', '<p>A resistência fixa é aplicada uma vez por tipo de dano na rolagem. A imunidade zera o dano do tipo.</p>' + host.field('multiplier', 'Multiplicador de vulnerabilidade', current.multiplier, 'number', { min: 1, max: 5, step: .1, required: true }) +
        host.selectField('order', 'Ordem de aplicação', [['resist-first', 'Resistência antes da vulnerabilidade'], ['vulnerability-first', 'Vulnerabilidade antes da resistência']], current.order) +
        host.selectField('rounding', 'Arredondamento', [['floor', 'Para baixo'], ['round', 'Mais próximo'], ['ceil', 'Para cima']], current.rounding), async (values) => {
        await changeCampaign({ settings: { damageRules: { multiplier: Number(values.multiplier), order: values.order, rounding: values.rounding } } }); dlg.close(); draw();
      });
    },
    archive: () => form(campaign.archived ? 'Reativar campanha' : 'Arquivar campanha', '<p>O histórico e os agentes permanecem disponíveis.</p>', async () => { await changeCampaign({ archived: !campaign.archived }); dlg.close(); draw(); }, 'Confirmar'),
    'campaign-agent': async (id) => {
      const scope = { campaignId, id };
      const record = await request(`campaigns/${scope.campaignId}/agent/${id}`);
      if (scope.campaignId !== campaignId) return;
      if (record.owner === currentUser.id) return openAgent(id);
      showPrivateAgent(record, scope);
    },
    'agent-permission': (value) => {
      const [id, allow] = value.split(':');
      form(allow === 'true' ? 'Autorizar edição do mestre' : 'Revogar edição do mestre', '<p>Esta autorização vale apenas para o vínculo atual e pode ser revogada pelo proprietário.</p>', async () => {
        await request(`campaigns/${campaignId}/agent-permission/${id}`, { method: 'PATCH', data: { allow: allow === 'true' } });
        dlg.close(); refresh();
      }, 'Confirmar');
    },
    'agent-edit-permitted': async (id) => {
      const scope = { campaignId, id };
      const record = await request(`campaigns/${scope.campaignId}/agent/${id}`);
      if (!record.canEdit || campaignId !== scope.campaignId) return;
      privateView = scope;
      form('Editar ficha autorizada', host.field('notes', 'Anotações da ficha', record.data.notes, 'textarea') + host.field('description', 'Descrição', record.data.description, 'textarea'), async (values) => {
        const saved = await request(`campaigns/${scope.campaignId}/agent/${id}`, { method: 'PATCH', data: { version: record.version, data: { ...record.data, ...values } } });
        showPrivateAgent(saved, scope);
      });
    },
    'agent-unlink': (id) => form('Desvincular agente', '<p>A ficha permanece na conta do jogador.</p>', async () => { await campaignAction(`agent/${id}`, {}, 'DELETE'); dlg.close(); draw(); }, 'Desvincular'),
    'invite-list': showInvites, 'invite-new': createInvite,
    'invite-revoke': (id) => form('Revogar convite', '<p>O link deixará de aceitar novas entradas.</p>', async () => { await request(`campaigns/${campaignId}/invites/${id}`, { method: 'DELETE', data: {} }); await showInvites(); }, 'Revogar'),
    'invite-copy': async () => { try { await navigator.clipboard.writeText(lastInvite.link); host.toast('Link copiado.'); } catch { $('#platform-invite-url').select(); } },
    'invite-share': () => navigator.share({ title: 'Convite para Limiar', url: lastInvite.link }),
    'link-agent': (id) => chooseAgent(id),
    'request-link': (value) => chooseAgent(...value.split(':')),
    'agent-invite': async () => {
      campaign = await request(`campaigns/${campaignId}`);
      const items = campaign.members.filter((entry) => entry.role === 'player');
      if (!items.length) { modal('Convidar agente', none('Convide um jogador para a campanha primeiro.')); return; }
      form('Convidar agente', host.selectField('profileId', 'Jogador', items.map((item) => [item.id, item.name]), items[0].id), async (data) => { await campaignAction('agent-request', data, 'POST'); dlg.close(); host.toast('Solicitação enviada.'); }, 'Enviar solicitação');
    },
    'notice-read': async (id) => { await request('notifications', { method: 'PATCH', data: { id } }); refresh(); },
    'notice-send': () => form('Enviar aviso', host.field('message', 'Aviso aos jogadores', '', 'textarea', { required: true }), async (data) => { await campaignAction('notice', data, 'POST'); dlg.close(); draw(); }, 'Publicar'),
    'member-remove': (id) => form('Remover jogador', '<p>O jogador perderá o acesso à campanha. A ficha continua na conta dele.</p>', async () => { await campaignAction(`member/${id}`, {}, 'DELETE'); dlg.close(); draw(); }, 'Remover'),
    notes: (kind) => form(kind === 'private' ? 'Notas privadas' : 'Diário da campanha', host.field('text', 'Anotações', kind === 'private' ? campaign.secretNotes : campaign.notes, 'textarea'), async (data) => { await campaignAction('notes', { ...data, private: kind === 'private', version: campaign.version }); dlg.close(); draw(); }),
    session: async (modeValue) => { await campaignAction('session', { mode: modeValue }); draw(); },
    'session-end': () => form('Finalizar sessão', '<p>A sessão ficará registrada no histórico.</p>', async () => { await campaignAction('session', { mode: 'finished' }); dlg.close(); leavePlay(); }, 'Finalizar'),
    board: () => host.showMaster({ tableId: campaignId, platform: true }),
    'threat-edit': (id) => {
      const item = campaign.threats.find((entry) => entry.id === id);
      form(item ? 'Editar ameaça' : 'Cadastrar ameaça', host.field('name', 'Nome da ameaça', item?.name, 'text', { required: true }) + host.field('hp', 'Vida máxima', item?.hp ?? 10, 'number', { min: 1, max: 999, required: true }) +
        host.field('agility', 'Agilidade', item?.agility ?? 1, 'number', { max: 99, required: true }) + host.field('bonus', 'Bônus de iniciativa', item?.bonus ?? 0, 'number', { min: -198, max: 198, required: true }) + host.field('notes', 'Notas privadas', item?.notes, 'textarea') +
        `<details class="wide"><summary>Proteções por tipo de dano</summary>${host.damageProfileFields(item?.damageProfile || {})}</details>`, async (data) => {
        await campaignAction(`threat${id ? `/${id}` : ''}`, { name: data.name, notes: data.notes, hp: Number(data.hp), agility: Number(data.agility), bonus: Number(data.bonus), damageProfile: host.readDamageProfile(data) }, id ? 'PATCH' : 'POST'); dlg.close(); draw();
      });
    },
    'threat-archive': (id) => form('Arquivar ameaça', '<p>A ameaça sairá da lista, e o registro da campanha será preservado.</p>', async () => { await campaignAction(`threat/${id}`, {}, 'DELETE'); dlg.close(); draw(); }, 'Arquivar'),
    'threat-add': async (id) => {
      const board = await request(`campaigns/${campaignId}/mesa`);
      await request(`campaigns/${campaignId}/mesa`, { method: 'PATCH', key: makeId(), data: { expectedVersion: board.encounter.version, command: { op: 'add-threat', id } } });
      host.toast('Ameaça incluída no encontro.');
    },
    'private-roll': () => form('Rolagem privada do mestre', host.field('expression', 'Fórmula', '1d20', 'text', { required: true }), async (data) => {
      const roll = await request(`campaigns/${campaignId}/private-roll`, { method: 'POST', data, key: makeId() });
      modal('Resultado privado', `<p>${esc(roll.formula)} · ${esc(roll.detail)} → <strong>${roll.total}</strong></p>`);
    }, 'Rolar em privado'),
  };

  async function campaignAction(action, data, method = 'PATCH') { campaign = await request(`campaigns/${campaignId}/${action}`, { method, data }); }
  async function changeCampaign(data) { campaign = await request(`campaigns/${campaignId}`, { method: 'PATCH', data: { ...data, version: campaign.version } }); }
  async function logout(all) {
    // Uma falha de gravação nunca pode impedir a revogação de credenciais.
    if (unsaved() && !window.confirm('Há alterações aguardando sincronização. Sair agora pode descartar edições da ficha. Continuar?')) return;
    await request(all ? 'auth/logout-all' : 'auth/logout', { method: 'POST', data: {} });
    setUser(null); campaignId = undefined; host.openPage('perfil');
    channel?.postMessage('session');
  }

  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-platform]');
    if (!target || target.disabled || !Object.hasOwn(control, target.dataset.platform)) return;
    try { await control[target.dataset.platform](target.dataset.value, target); }
    catch (error) { if (error.name !== 'AbortError') host.toast(error.message, true); }
  });
  document.addEventListener('submit', async (event) => {
    const formEl = event.target;
    if (!formEl.dataset.platformForm) return;
    event.preventDefault();
    const submit = $('button[type="submit"]', formEl);
    if (submit.disabled || formEl.hasAttribute('aria-busy')) return;
    const errorField = $('.form-error:last-of-type', formEl) || $('.form-error', formEl);
    if (errorField) errorField.textContent = '';
    submit.disabled = true;
    const values = Object.fromEntries(new FormData(formEl));
    try {
      if (formEl.dataset.platformForm === 'modal') { await formEl.save(values, formEl); return; }
      const payload = { ...values, accept: values.accept === 'on', remember: values.remember === 'on' };
      if (['reset', 'confirm'].includes(authMode)) payload.token = location.hash.split('=')[1];
      const result = await request(`auth/${authMode}`, { method: 'POST', data: payload });
      if (authMode === 'login' && !result.user?.id) throw new Error('Não foi possível autenticar. Tente novamente.');
      if (result.user) { setUser(result.user); channel?.postMessage('session'); draw(); refresh(); routeHash(); }
      else { message = result.message; failure = ''; authMode = 'login'; if (/^#(?:redefinir|confirmar)=/.test(location.hash)) history.replaceState(null, '', '/'); draw(); }
    } catch (error) {
      if (errorField) errorField.textContent = error.message; else host.toast(error.message, true);
      if (error.transient && formEl.dataset.platformForm === 'auth') submit.textContent = 'Tentar novamente';
    }
    finally { submit.disabled = false; }
  });
  document.addEventListener('input', (event) => {
    if (event.target.name === 'campaign-search') { search = event.target.value; filterCards(); }
    const formEl = event.target.closest('form[data-platform-form="auth"]');
    const feedback = formEl && $('[data-password-feedback]', formEl);
    if (feedback) feedback.textContent = formEl.elements.confirm.value && formEl.elements.confirm.value !== formEl.elements.password.value ? 'As senhas estão diferentes.' : '';
  });
  dlg.addEventListener('change', async (event) => {
    if (event.target.name !== 'image' || !event.target.files?.[0]) return;
    const formEl = event.target.closest('form');
    formEl.setAttribute('aria-busy', 'true');
    try {
      const source = await window.LimiarCriacao.loadImage(event.target.files[0]);
      const square = dlg.querySelector('h2')?.textContent === 'Editar perfil';
      const data = await window.LimiarCriacao.cutImage(source, {}, square ? 240 : 760, square ? 240 : 300);
      event.target.dataset.image = data;
      $('[data-image-preview]', formEl).innerHTML = `<img src="${data}" alt="Prévia da imagem">`;
    } catch (error) { $('.form-error', formEl).textContent = error.message; }
    finally { formEl.removeAttribute('aria-busy'); }
  });
  document.addEventListener('change', (event) => { if (event.target.name === 'campaign-role') { roleFilter = event.target.value; filterCards(); } });
  document.addEventListener('keydown', (event) => {
    if ((event.altKey || event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { event.preventDefault(); control['global-search']().catch((error) => host.toast(error.message, true)); }
  });
  dlg.addEventListener('close', () => { if (!dlg.open) { privateView = null; dlg.replaceChildren(); if (!pendingLink?.creating) pendingLink = null; } });
  async function bootstrap() {
    clearTimeout(bootTimer);
    const generation = ++bootVersion;
    const session = sessionVersion;
    try {
      const data = await request('auth/me');
      if (generation !== bootVersion || session !== sessionVersion) return;
      bootFailure = '';
      bootAttempts = 0;
      mail = data.mail;
      providers = data.providers || [];
      if (currentUser && !data.user) return expire();
      if (data.user && data.user.id !== currentUser?.id) setUser(data.user);
      host.rerender();
      routeHash();
    } catch (error) {
      if (generation !== bootVersion || session !== sessionVersion) return;
      bootFailure = error.message;
      if (pendingInvite() || location.pathname.startsWith('/campanhas')) host.openPage('perfil');
      else if (mode === 'profile' && !currentUser) draw();
      if (error.transient && bootAttempts < 3 && navigator.onLine !== false) bootTimer = setTimeout(bootstrap, apiClient.retryDelay(bootAttempts++));
    }
  }
  function unsaved() {
    return [...cache.values()].some((entry) => entry.agent && (entry.retry || agentQueue.has(entry.agent.id) ||
      (!host.pending(entry.agent.id) && !equals(entry.local, exportable(entry.agent)))));
  }
  window.LimiarPlatform = { render, get user() { return currentUser; }, get connectionState() { return connectionState; },
    openCampaign, openCampaigns, navigate, playCampaign, leavePlay, createAgent, saveAgent, refresh, unsaved, campaign: () => campaign,
    bindingClosed: (id) => { const entry = cache.get(id); if (entry) entry.linked = false; } };
  if (apiClient.available && !apiClient.staticHost) {
    window.addEventListener('limiar-expired', expire);
    channel?.addEventListener('message', bootstrap);
    window.addEventListener('online', () => { if (bootFailure) bootstrap(); else retrySaves(); });
    window.addEventListener('hashchange', routeHash);
    window.addEventListener('popstate', routeHash);
    bootstrap();
  }
})();
