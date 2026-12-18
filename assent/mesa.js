(() => {
  'use strict';

  const { staticHost, insecure, endpoints, api, retryDelay } = window.LimiarApi;
  const socketUrl = () => {
    const url = new URL('/live', location.origin);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return url;
  };
  const labels = {
    connecting: 'Conectando ao servidor', connected: 'Conectado', retrying: 'Reconectando',
    unavailable: 'Mesa virtual temporariamente indisponível', offline: 'Sem conexão com a internet', denied: 'Sem acesso à mesa',
  };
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
      const warning = state === 'unavailable' ? ' · ' + window.LimiarApi.tableMessage : '';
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
      if (!closed && attempts < 3) timer = setTimeout(connect, retryDelay(attempts++));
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

  function campaignStream(id, validate, onChange, onStatus) {
    return watch({ title: 'Mesa virtual', validate, onStatus, open(context) {
      const stream = new EventSource(endpoints.api(`platform/events?campaign=${encodeURIComponent(id)}`));
      stream.addEventListener('ready', () => { if (context.active()) context.ready(); });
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
      const socket = new WebSocket(socketUrl());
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
  window.LimiarMesa = { subscribe, campaignStream, labels, update, sheetPath };
})();
