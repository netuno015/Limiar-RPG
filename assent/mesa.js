(() => {
  'use strict';

  const available = ['http:', 'https:'].includes(location.protocol);

  async function api(path, { token, method = 'GET', data, key } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (data) headers['Content-Type'] = 'application/json';
    const response = await fetch(`/api/${path}`, { method, headers, body: data && JSON.stringify(data), signal: AbortSignal.timeout(8000) });
    let result;
    try { result = await response.json(); }
    catch { result = { message: 'Servidor de mesa indisponível.' }; }
    if (!response.ok || !result) throw Object.assign(new Error(result?.message || 'Resposta inválida.'), { status: response.status, data: result });
    return result;
  }

  function subscribe(credentials, onMessage, onStatus = () => {}) {
    let socket;
    let timer;
    let closed = false;
    let wait = 1200;
    function connect() {
      const url = new URL('/live', location.href);
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(url);
      socket.addEventListener('open', () => socket.send(JSON.stringify(credentials)));
      socket.addEventListener('message', ({ data }) => {
        let event;
        try { event = JSON.parse(data); } catch { return; }
        if (event.type === 'ready') { onStatus(true); wait = 1200; }
        onMessage(event);
      });
      socket.addEventListener('close', ({ code }) => {
        if (closed) return;
        onStatus(false);
        if (code !== 4003) { timer = setTimeout(connect, wait); wait = Math.min(10000, wait * 2); }
      });
    }
    connect();
    return () => { closed = true; clearTimeout(timer); socket?.close(); };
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
  window.LimiarMesa = { available, api, subscribe, update, sheetPath };
})();
