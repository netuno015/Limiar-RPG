(() => {
  'use strict';

  const available = ['http:', 'https:'].includes(location.protocol);
  const staticHost = location.hostname.endsWith('.github.io');
  const insecure = location.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const endpoints = {
    api: (path) => new URL(`/api/${path}`, location.origin),
  };
  const offlineMessage = 'Verifique sua conexão com a internet.';
  const serverMessage = 'Não foi possível conectar ao servidor.';
  const portal = location.hostname === 'netuno015.github.io' && location.pathname.startsWith('/Limiar-RPG/') ? '/Limiar-RPG/conta/' : '';
  const staticMessage = portal ? 'As fichas locais ficam neste navegador. Entre no portal para gerenciar a conta e os convites online.' : 'O GitHub Pages hospeda apenas a ficha local. Para acessar contas, configure o servidor da plataforma.';
  if (staticHost) {
    const warning = document.createElement('p');
    warning.className = 'play-note';
    warning.setAttribute('role', 'status');
    warning.textContent = 'Modo local · As fichas ficam neste navegador.';
    if (portal) {
      const access = document.createElement('a');
      access.href = portal;
      access.textContent = 'Entrar ou criar conta';
      warning.append(' ', access);
    }
    document.querySelector('#connections').append(warning);
  }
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
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout ?? (path.startsWith('platform/auth/') ? 15000 : 10000));
      try {
        response = await fetch(url, { method, headers, body, credentials: 'same-origin', redirect: 'error',
          cache: 'no-store', signal: controller.signal });
        if (response.headers.get('content-type')?.includes('application/json')) result = await response.json();
      } catch { /* Queda ou resposta truncada. Abaixo decidimos se a operação pode ser repetida. */ }
      finally { clearTimeout(timer); }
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

  const tableMessage = 'Não foi possível estabelecer conexão com o serviço de mesa virtual. Você ainda pode utilizar suas fichas, personagens e campanhas normalmente.';
  function tableFailure(target, submit, back) {
    const heading = document.createElement('strong');
    heading.textContent = 'Mesa virtual temporariamente indisponível';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'plain-button';
    button.textContent = 'Voltar à campanha';
    button.addEventListener('click', back);
    target.replaceChildren(heading, document.createElement('br'), tableMessage, button);
    submit.textContent = 'Tentar novamente';
  }

  const source = new URL('mesa.js', document.currentScript.src);
  let loading;
  function loadTable() {
    if (window.LimiarMesa) return Promise.resolve(window.LimiarMesa);
    if (!loading) loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(fail, 10000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        loading = undefined;
        reject(new Error('Mesa virtual temporariamente indisponível'));
      }
      script.src = source;
      script.onerror = fail;
      script.onload = () => {
        clearTimeout(timer);
        if (window.LimiarMesa) resolve(window.LimiarMesa);
        else fail();
      };
      document.head.append(script);
    });
    return loading;
  }
  window.LimiarApi = { available, staticHost, insecure, staticMessage, portal, api, endpoints, retryDelay, tableFailure, tableMessage, loadTable };
})();
