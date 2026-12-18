(() => {
  'use strict';

  const available = ['http:', 'https:'].includes(location.protocol);
  const staticHost = location.hostname.endsWith('.github.io');
  const insecure = location.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const endpoints = {
    api: (path) => new URL(`/api/${path}`, location.origin),
    socket: () => {
      const url = new URL('/live', location.origin);
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      return url;
    },
  };
  const offlineMessage = 'Verifique sua conexão com a internet.';
  const serverMessage = 'Não foi possível conectar ao servidor.';
  const staticMessage = 'O GitHub Pages hospeda apenas a ficha local. O servidor de contas e mesas ainda não está publicado neste endereço.';
  if (staticHost) {
    const warning = document.createElement('p');
    warning.className = 'play-note';
    warning.setAttribute('role', 'status');
    warning.textContent = 'Modo local · As fichas ficam neste navegador. Contas e mesas online indisponíveis neste endereço.';
    document.querySelector('#connections').append(warning);
  }
  const labels = {
    connecting: 'Conectando ao servidor', connected: 'Conectado', retrying: 'Reconectando',
    unavailable: 'Servidor indisponível', offline: 'Sem conexão com a internet', denied: 'Sem acesso à mesa',
  };
  const retryDelay = (attempt) => Math.round(Math.min(30000, 1000 * 2 ** Math.min(5, attempt) * (0.85 + Math.random() * 0.3)));
  const networkError = () => Object.assign(new Error(navigator.onLine === false ? offlineMessage : serverMessage), { transient: true });

  async function api(path, { token, method = 'GET', data, key, timeout } = {}) {
    if (staticHost) throw new Error(staticMessage);
    if (!available || insecure) throw new Error('Abra o endereço HTTPS do Limiar para acessar o servidor.');
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (data) headers['Content-Type'] = 'application/json';
    const url = endpoints.api(path);
    const body = data && JSON.stringify(data);
    const owner = window.LimiarPlatform?.user?.id;
    // Só repetir uma escrita se o servidor já deduplica a operação pela mesma chave.
    const canReplay = key && /\/(rolls|actions|private-roll|encounter|mesa)$/.test(url.pathname);
    for (let attempt = 0; ; attempt++) {
      if (navigator.onLine === false) throw networkError();
      let response, result;
      try {
        response = await fetch(url, { method, headers, body, credentials: 'same-origin', redirect: 'error',
          cache: 'no-store', signal: AbortSignal.timeout(timeout ?? (path.startsWith('platform/auth/') ? 15000 : 10000)) });
        if (response.headers.get('content-type')?.includes('application/json')) result = await response.json();
      } catch { /* Queda ou resposta truncada. Abaixo decidimos se a operação pode ser repetida. */ }
      if ((!result || [502, 503, 504].includes(response.status)) && canReplay && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay(0)));
        continue;
      }
      if (!result || typeof result !== 'object') throw networkError();
      if (!response.ok) {
        if (result.code === 'SESSION_EXPIRED' && owner && owner === window.LimiarPlatform?.user?.id) window.dispatchEvent(new Event('limiar-expired'));
        throw Object.assign(new Error(result.message || 'Não foi possível carregar suas informações.'),
          { status: response.status, data: result, transient: response.status >= 500 || response.status === 429 });
      }
      return result;
    }
  }

  // Cada canal tem um único transporte e um único temporizador. Um callback atrasado
  // de uma geração anterior não pode fechar uma conexão nova ou reabrir após logout.
  function watch({ title, validate, open, onStatus = () => {} }) {
    const indicator = document.createElement('div');
    indicator.className = 'connection-indicator';
    indicator.setAttribute('role', 'status');
    const description = document.createElement('span');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'plain-button';
    retry.textContent = 'Tentar novamente';
    indicator.append(description, retry);
    document.querySelector('#connections').append(indicator);
    let generation = 0, attempts = 0, timer, transport, closed = false;
    function status(state) {
      indicator.dataset.state = state;
      const warning = ['retrying', 'unavailable'].includes(state) ? ' · A mesa está temporariamente indisponível. Tentando reconectar.' : '';
      description.textContent = `${title} · ${labels[state]}${warning}`;
      retry.hidden = !['retrying', 'unavailable', 'offline'].includes(state);
      onStatus(state === 'connected', state);
    }
    function reset() {
      generation++;
      clearTimeout(timer);
      transport?.close();
      transport = undefined;
    }
    function failed(denied = false) {
      if (closed) return;
      reset();
      if (denied) { status('denied'); return; }
      if (navigator.onLine === false) { status('offline'); return; }
      status(attempts >= 3 ? 'unavailable' : 'retrying');
      timer = setTimeout(connect, retryDelay(attempts++));
    }
    async function connect() {
      if (closed) return;
      reset();
      if (navigator.onLine === false) { status('offline'); return; }
      status(attempts ? 'retrying' : 'connecting');
      const id = generation;
      const active = () => !closed && id === generation;
      function arm(delay) {
        clearTimeout(timer);
        timer = setTimeout(() => { if (active()) failed(); }, delay);
      }
      try {
        if (validate) await validate(attempts);
        if (!active()) return;
        arm(attempts ? 5500 : 12000);
        transport = open({
          active,
          ready() { if (active()) { attempts = 0; arm(45000); status('connected'); } },
          heartbeat() { if (active()) arm(45000); },
          error(denied) { if (active()) failed(denied); },
        });
      } catch { if (active()) failed(); }
    }
    const offline = () => failed();
    retry.addEventListener('click', connect);
    window.addEventListener('online', connect);
    window.addEventListener('offline', offline);
    connect();
    return () => {
      closed = true;
      reset();
      window.removeEventListener('online', connect);
      window.removeEventListener('offline', offline);
      indicator.remove();
    };
  }

  function campaignStream(validate, onChange, onStatus) {
    return watch({ title: 'Campanhas', validate, onStatus, open(context) {
      const stream = new EventSource(endpoints.api('platform/events'));
      stream.addEventListener('ready', () => { if (context.active()) { context.ready(); onChange({}); } });
      stream.addEventListener('heartbeat', context.heartbeat);
      stream.addEventListener('change', (event) => {
        if (!context.active()) return;
        let detail;
        try { detail = JSON.parse(event.data); } catch { return; }
        onChange(detail);
      });
      stream.onerror = () => context.error(false);
      return stream;
    } });
  }

  function subscribe(credentials, onMessage, onStatus) {
    if (staticHost || insecure) { onStatus?.(false, 'unavailable'); return () => {}; }
    // Durante uma reinicialização, não deixar o upgrade pendurado numa porta ainda fechada.
    return watch({ title: 'Mesa', onStatus, validate: (attempts) => attempts && api('health', { timeout: 2500 }), open(context) {
      const socket = new WebSocket(endpoints.socket());
      socket.onopen = () => { if (context.active()) socket.send(JSON.stringify(credentials)); };
      socket.onmessage = ({ data }) => {
        if (!context.active()) return;
        let event;
        try { event = JSON.parse(data); } catch { return; }
        if (event.type === 'heartbeat') return context.heartbeat();
        if (event.type === 'ready') context.ready();
        onMessage(event);
      };
      socket.onclose = ({ code }) => context.error(code === 4003);
      return socket;
    } });
  }

  function update(session, item) {
    const { command, version, id } = item;
    if (session.platform) return api(`platform/characters/${session.platform}/combat`, { method: 'PATCH', data: { command, expectedVersion: version }, key: id });
    let suffix;
    let data;
    if (command.kind === 'progression') {
      const onlyAttributes = Object.keys(command.patch).length === 1 && command.patch.attributes;
      suffix = onlyAttributes ? 'attributes' : 'progression';
      data = { patch: onlyAttributes ? command.patch.attributes : command.patch };
    } else {
      suffix = { resource: 'resources', combat: 'combat' }[command.kind] || 'history';
      data = command.kind === 'combat' ? { command } : command;
    }
    return api(`sheets/${session.id}/${suffix}`, { token: session.ownerToken, method: 'PATCH', data: { ...data, expectedVersion: version }, key: id });
  }

  const sheetPath = (session, action) => session.platform ? `platform/characters/${session.platform}/${action}` : `sheets/${session.id}/${action}`;
  window.LimiarMesa = { available, staticHost, staticMessage, api, endpoints, subscribe, campaignStream, retryDelay, labels, update, sheetPath };
})();
