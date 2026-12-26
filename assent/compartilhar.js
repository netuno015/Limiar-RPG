(() => {
  'use strict';
  const pages = 'https://netuno015.github.io/Limiar-RPG/';
  const maxHash = 100000;
  const maxDecoded = 512 * 1024;
  const collections = ['attacks', 'combatAttacks', 'abilities', 'inventory', 'rituals'];
  const fields = ['identity', 'attributes', 'attributeAdjustments', 'progress', 'progression', 'classChoices', 'affinity',
    'bonuses', 'resourceRules', 'defense', 'skills', 'trainingPlan', 'skillFavorites', 'text', 'description',
    'appearance', 'personality', 'notes', 'loadAdjustment', 'loadPenalty', 'accent', 'dtBonus', 'pointsLabel',
    'graphScale', 'resources', 'combat', 'hpMax', 'damageProfile', ...collections];

  function baseUrl(location) {
    const url = new URL(location.href);
    // Um caminho de arquivo ou um servidor de desenvolvimento não é um destino para o destinatário.
    const local = url.protocol !== 'https:' || /^(?:localhost|.+\.localhost|.+\.local|[\d.]+|\[.*\])$/i.test(url.hostname);
    const base = local ? new URL(pages) : new URL(url.pathname.startsWith('/campanhas/') ? '/' : './', url);
    base.username = base.password = '';
    if (base.hostname.endsWith('.github.io')) base.searchParams.set('local', '1');
    return base.href;
  }

  // O backup da ficha continua separado. Não copie campanhas, histórico, sessão ou versões da conta.
  function snapshot(agent, personal = false) {
    const character = structuredClone(Object.fromEntries(fields.filter((key) => Object.hasOwn(agent, key)).map((key) => [key, agent[key]])));
    if (!personal) {
      delete character.identity.player;
      delete character.notes;
      if (character.trainingPlan?.originId === 'criminoso') delete character.trainingPlan.profession;
      if (character.combat?.originUse) {
        for (const key of ['meal','adaptation','person','work','conversion']) delete character.combat.originUse[key];
      }
      for (const key of collections) for (const entry of character[key] || []) delete entry.notes;
    }
    return { version: 1, character };
  }

  function stripImages(agent) {
    let removed = Boolean(agent.identity.avatar);
    delete agent.identity.avatar;
    for (const key of collections) for (const item of agent[key] || []) {
      if (item.photo) removed = true;
      delete item.photo;
    }
    return removed;
  }

  function encode(bytes) {
    let binary = '';
    for (let pos = 0; pos < bytes.length; pos += 8192) binary += String.fromCharCode(...bytes.subarray(pos, pos + 8192));
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }

  function decode(encoded) {
    const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }

  async function format(data) {
    const raw = new TextEncoder().encode(JSON.stringify(data));
    if (raw.length > maxDecoded) return '';
    if (typeof CompressionStream === 'function' && typeof DecompressionStream === 'function') {
      const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
      return '2g.' + encode(new Uint8Array(await new Response(stream).arrayBuffer()));
    }
    return '2j.' + encode(raw);
  }

  async function makeLink(data, location) {
    const base = baseUrl(location) + '#ficha=';
    const compact = structuredClone(data);
    // O arquivo conserva todas as imagens, mesmo quando não cabem no link.
    const imageSize = (compact.character.identity.avatar?.length || 0) + collections.reduce((total, key) =>
      total + (compact.character[key] || []).reduce((n, item) => n + (item.photo?.length || 0), 0), 0);
    let omitted = imageSize > 2000 && stripImages(compact.character);
    let payload = await format(compact);
    if (!omitted && (!payload || base.length + payload.length > 2000) && stripImages(compact.character)) {
      omitted = true;
      payload = await format(compact);
    }
    return { link: payload && payload.length < maxHash - 7 ? base + payload : '', omitted };
  }

  async function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('Abra o link em um navegador atualizado ou peça o arquivo JSON.');
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxDecoded) {
        await reader.cancel();
        throw new Error('O conteúdo da ficha ultrapassa o limite do link.');
      }
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }

  async function parseLink(hash) {
    if (!hash.startsWith('#ficha=') || hash.length >= maxHash) throw new Error('Link inválido ou muito longo.');
    const value = decodeURIComponent(hash.slice(7));
    const version = value.match(/^2([gj])\.([a-zA-Z0-9_-]+)$/);
    // Versão anterior ao formato compacto, com Base64 convencional.
    if (!version && !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('Link incompleto.');
    let bytes = decode(version ? version[2] : value);
    if (version?.[1] === 'g') bytes = await inflate(bytes);
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const agent = data?.character;
    if (data?.version !== 1 || typeof agent?.identity?.name !== 'string' || !agent.identity.name.trim()) throw new Error('Ficha inválida.');
    for (const key of collections) {
      if (agent[key] === undefined) continue;
      if (!Array.isArray(agent[key]) || agent[key].length > 200) throw new Error('Lista inválida.');
      const seen = new Set();
      for (const item of agent[key]) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Item inválido.');
        if (item.id == null) continue;
        if (typeof item.id !== 'string' || !/^[\w-]{1,100}$/.test(item.id) || Object.hasOwn(Object.prototype, item.id) || seen.has(item.id)) throw new Error('Identificador inválido.');
        seen.add(item.id);
      }
    }
    return snapshot(agent, true).character;
  }

  const api = { snapshot, makeLink, parseLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarCompartilhar = api;
})();
