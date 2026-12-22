const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { createLimiarServer } = require('../server.cjs');
const themes = require('../assent/temas.js');

const password = 'senha de teste bastante longa';
const sheet = { identity: { name: 'Agente de ensaio', class: 'Especialista', origin: 'Pesquisador' }, attributes: { AGI: 2, VIG: 2 }, progress: { level: 1 }, notes: 'Anotação particular' };

async function setup(t, filename, options = {}) {
  const mail = [];
  let now = Date.now();
  const app = createLimiarServer({ filename, ...options, mailer: async (entry) => { mail.push(entry); }, now: () => now });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.close());
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  const api = async (path, { method = 'GET', data, cookie, key } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = cookie;
    if (key) headers['Idempotency-Key'] = key;
    const response = await fetch(`${origin}/api/platform/${path}`, { method, body: data && JSON.stringify(data), headers });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const register = (email, name = 'Jogador de teste') => api('auth/register', { method: 'POST', data: { email, name, password, confirm: password, accept: true } });
  const login = (email, secret = password) => api('auth/login', { method: 'POST', data: { email, password: secret } });
  const confirm = (token) => api('auth/confirm', { method: 'POST', data: { token, password, confirm: password } });
  async function user(email, name) {
    assert.equal((await register(email, name)).status, 202);
    assert.equal((await confirm(mail.findLast((item) => item.to === email).token)).status, 200);
    const credentials = await login(email);
    assert.equal(credentials.status, 200);
    const scoped = (path, opts = {}) => api(path, { ...opts, cookie: credentials.cookie });
    return { ...credentials, id: credentials.body.user.id, call: scoped };
  }
  return { api, register, login, confirm, user, mail, origin, advance(ms) { now += ms; } };
}

test('guia sem mesa serve os arquivos, valida escolhas e respeita a propriedade da ficha e versões antigas', async (t) => {
  const env = await setup(t, undefined, { multiplayer: false });
  for (const asset of ['classes.js', 'guia.js', 'guia.css']) {
    const res = await fetch(env.origin + '/assent/' + asset + '?v=1');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), asset.endsWith('css') ? /css/ : /javascript/);
  }
  const owner = await env.user('dona@example.test');
  const other = await env.user('outra@example.test');
  const classChoices = { 'especialista:10:trail': 'Investigação' };
  const created = await owner.call('characters', { method: 'POST', data: { data: { ...sheet, progress: { level: 2 }, classChoices } } });
  assert.equal(created.status, 201);
  const { id, version, data } = created.body;
  const path = 'characters/' + id;
  const patch = (content) => ({ method: 'PATCH', data: { version, data: content } });
  assert.deepEqual(data.classChoices, classChoices);
  assert.equal((await other.call(path, patch({ ...data, classChoices: {} }))).status, 404);
  for (const bad of [{ 'especialista:5:attack': '+50' }, { 'especialista:10:trail': { value: 3 } }, null]) {
    assert.equal((await owner.call(path, patch({ ...data, classChoices: bad }))).status, 422);
  }
  assert.deepEqual((await owner.call(path)).body.data.classChoices, classChoices);
  const legacy = { ...data, progress: { ...data.progress, level: 1 } };
  delete legacy.classChoices;
  const updated = await owner.call(path, patch(legacy));
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body.data.classChoices, classChoices);
  assert.equal((await owner.call(path, patch({ ...data, classChoices: {} }))).status, 409);
  const clear = await owner.call(path, { method: 'PATCH', data: { version: updated.body.version, data: { ...legacy, classChoices: {} } } });
  assert.deepEqual(clear.body.data.classChoices, {});
});

test('sem mesa, valida cadastro, confirma por token único e invalida sessões na recuperação', async (t) => {
  const env = await setup(t, undefined, { multiplayer: false });
  assert.equal((await env.register('sem-arroba')).status, 422);
  assert.equal((await env.register('jogador@example.test')).status, 202);
  const token = env.mail[0].token;
  assert.equal((await env.login('jogador@example.test')).status, 401);
  assert.equal((await env.confirm(token)).status, 200);
  assert.equal((await env.confirm(token)).status, 422);
  const login = await env.login('jogador@example.test');
  assert.equal(login.status, 200);
  await env.api('auth/forgot', { method: 'POST', data: { email: 'jogador@example.test' } });
  const reset = env.mail.at(-1);
  assert.equal(reset.purpose, 'reset');
  const next = 'nova senha do jogador de teste';
  assert.equal((await env.api('auth/reset', { method: 'POST', data: { token: reset.token, password: next, confirm: next } })).status, 200);
  assert.equal((await env.api('auth/me', { cookie: login.cookie })).body.user, null);
  assert.equal((await env.login('jogador@example.test', next)).status, 200);
});

test('sem mesa, persiste campanha, vínculos, fichas privadas e bestiário sem criar dados de jogo', async (t) => {
  const filename = join(tmpdir(), 'limiar-off-' + randomUUID() + '.sqlite');
  const env = await setup(t, filename, { multiplayer: false });
  t.after(() => { for (const suffix of ['', '-wal', '-shm']) rmSync(filename + suffix, { force: true }); });
  const gm = await env.user('narrador@example.test');
  const player = await env.user('jogador@example.test');
  const other = await env.user('outro@example.test');
  const post = (data) => ({ method: 'POST', data });
  const patch = (data) => ({ method: 'PATCH', data });
  assert.equal((await player.call('profile', patch({ name: 'Investigador' }))).body.user.name, 'Investigador');
  const campaign = (await gm.call('campaigns', post({ name: 'Sem sessão' }))).body;
  const path = 'campaigns/' + campaign.id;
  const invite = (await gm.call(path + '/invites', post({ hours: 1, uses: 2 }))).body;
  for (const member of [player, other]) assert.equal((await member.call('invites/' + invite.token, post({}))).status, 200);
  const agent = (await player.call('characters', post({ data: sheet }))).body;
  const char = 'characters/' + agent.id;
  assert.equal((await player.call(path + '/link', post({ characterId: agent.id }))).status, 200);
  const current = (await player.call(char)).body;
  const data = { ...current.data, notes: 'Prova privada', attributes: { ...current.data.attributes, VIG: 3 } };
  assert.equal((await player.call(char, patch({ version: current.version, data }))).status, 200);
  const view = path + '/agent/' + agent.id;
  assert.equal((await gm.call(view)).body.data.attributes.VIG, 3);
  assert.equal((await gm.call(view)).body.data.notes, data.notes);
  assert.equal((await other.call(view)).status, 404);
  assert.equal((await other.call(char)).status, 404);
  assert.ok(!JSON.stringify((await other.call(path)).body).includes(data.notes));
  const threat = (await gm.call('threats', post({ data: { name: 'Espírito' } }))).body;
  const edited = await gm.call('threats/' + threat.id, patch({ version: threat.version, data: { ...threat.data, name: 'Sentinela' } }));
  assert.equal(edited.body.data.name, 'Sentinela');
  assert.equal((await gm.call(path + '/creatures', post({ threatId: threat.id }))).status, 200);
  assert.equal((await player.call(path + '/creatures')).status, 403);
  assert.equal((await gm.call(path)).body.threats.length, 1);
  for (const [who, url, opts] of [[gm, path + '/session', patch({ mode: 'active' })], [gm, path + '/mesa'], [player, char + '/connection'],
    [player, 'events'], [player, 'presence', post({})], [gm, path + '/presence-threat']]) {
    const r = await who.call(url, opts);
    assert.equal(r.status, 503);
    assert.equal(r.body.code, 'TABLE_UNAVAILABLE');
  }
  assert.equal((await gm.call(path)).body.session, 'idle');
  assert.equal((await player.call('auth/me')).body.user.id, player.id);
  const health = await (await fetch(env.origin + '/health/ready')).json();
  assert.equal(health.ready, true);
  assert.equal(health.multiplayer, 'disabled');
  assert.deepEqual(health.connections, { websocket: 0, events: 0 });
  const db = new DatabaseSync(filename, { readOnly: true });
  try {
    for (const table of ['tables', 'sheets', 'campaign_bridge']) assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n, 0);
    assert.equal(db.prepare('SELECT sheet_id FROM campaign_agents').get().sheet_id, null);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name IN ('outbox','encounters','server_secrets')").get().n, 0);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { db.close(); }
  assert.equal((await gm.call(path + '/member/' + player.id, { method: 'DELETE', data: {} })).status, 200);
  assert.equal((await gm.call(view)).status, 404);
  assert.equal((await player.call(char)).body.data.notes, data.notes);
});

test('retoma uma mesa antiga após editar e desvincular fichas com o multiplayer desligado', async () => {
  const filename = join(tmpdir(), 'limiar-transicao-' + randomUUID() + '.sqlite');
  let close;
  const context = { after(fn) { close = fn; } };
  try {
    const initial = await setup(context, filename);
    const master = await initial.user('retorno@example.test');
    const { body: campaign } = await master.call('campaigns', { method: 'POST', data: { name: 'Retorno' } });
    const path = 'campaigns/' + campaign.id;
    const { body: agent } = await master.call('characters', { method: 'POST', data: { data: sheet } });
    const char = 'characters/' + agent.id;
    await master.call(path + '/link', { method: 'POST', data: { characterId: agent.id } });
    const { body: first } = await master.call(path + '/mesa');
    const original = first.sheets[0];
    const added = await master.call(path + '/mesa', { method: 'PATCH', key: randomUUID(),
      data: { expectedVersion: 0, command: { op: 'add-agent', id: original.id } } });
    assert.equal(added.status, 200);
    const restart = async (multiplayer) => {
      await close();
      close = null;
      const env = await setup(context, filename, { multiplayer });
      return (route, opts) => env.api(route, { ...opts, cookie: master.cookie });
    };
    const solo = await restart(false);
    const current = (await solo(char)).body;
    const data = { ...current.data, attributes: { ...current.data.attributes, VIG: 4 } };
    assert.equal((await solo(char, { method: 'PATCH', data: { version: current.version, data } })).status, 200);
    assert.equal((await solo(path + '/mesa')).status, 503);
    const play = await restart(true);
    const after = (await play(path + '/mesa')).body;
    assert.equal(after.sheets[0].id, original.id);
    assert.equal(after.sheets[0].sheet.attributes.VIG, 4);
    assert.equal(after.sheets[0].version, original.version + 1);
    assert.equal(after.encounter.state.participants[0].id, original.id);
    const off = await restart(false);
    assert.equal((await off(path + '/agent/' + agent.id, { method: 'DELETE', data: {} })).status, 200);
    const last = await restart(true);
    const board = (await last(path + '/mesa')).body;
    assert.deepEqual(board.sheets, []);
    assert.deepEqual(board.encounter.state.participants, []);
    assert.equal((await last(char)).body.data.attributes.VIG, 4);
  } finally {
    await close?.();
    for (const suffix of ['', '-wal', '-shm']) rmSync(filename + suffix, { force: true });
  }
});

test('autoriza campanhas, expiração e reutilização dos convites e preserva ficha privada', async (t) => {
  const env = await setup(t);
  const gm = await env.user('mestre@example.test', 'Mestre');
  const player = await env.user('ana@example.test', 'Ana');
  const other = await env.user('bob@example.test', 'Bob');
  const created = await gm.call('campaigns', { method: 'POST', data: { name: 'Ecos da noite', capacity: 3 } });
  const id = created.body.id;
  const path = `campaigns/${id}`;
  assert.equal(created.body.role, 'master');
  assert.equal((await player.call(path)).status, 403);
  const expiring = (await gm.call(`${path}/invites`, { method: 'POST', data: { hours: 1, uses: 1 } })).body;
  env.advance(3600001);
  assert.equal((await player.call(`invites/${expiring.token}`, { method: 'POST', data: {} })).status, 410);
  const invite = (await gm.call(`${path}/invites`, { method: 'POST', data: { hours: 3, uses: 2 } })).body;
  assert.deepEqual((await env.api(`invites/${invite.token}`)).body, { valid: true });
  const qr = await gm.call(`${path}/qr`, { method: 'POST', data: { token: invite.token } });
  assert.equal(qr.status, 200);
  assert.match(qr.body.qr, /^data:image\/png;base64,/);
  for (const item of [player, player, other]) assert.equal((await item.call(`invites/${invite.token}`, { method: 'POST', data: {} })).body.id, id);
  const initial = (await player.call(path)).body;
  assert.equal(initial.membersCount, 3);
  assert.equal(initial.agents.length, 0);
  assert.equal((await gm.call(`${path}/invites`)).body.items.find((item) => item.id === invite.id).uses, 2);
  assert.equal((await gm.call(`${path}/agent-request`, { method: 'POST', data: { profileId: player.id } })).status, 200);
  const notice = (await player.call('notifications')).body.items[0];
  assert.equal(notice.kind, 'agent');
  const agent = (await player.call('characters', { method: 'POST', data: { data: sheet, sourceId: 'local-123' } })).body;
  const duplicate = (await player.call('characters', { method: 'POST', data: { data: sheet, sourceId: 'local-123' } })).body;
  assert.equal(duplicate.id, agent.id);
  assert.equal((await player.call(`${path}/link`, { method: 'POST', data: { characterId: agent.id, notification: notice.id } })).status, 200);
  assert.equal((await gm.call(`${path}/agent/${agent.id}`)).body.data.notes, 'Anotação particular');
  assert.equal((await other.call(`${path}/agent/${agent.id}`)).status, 404);
  assert.equal((await other.call(`characters/${agent.id}`)).status, 404);
  await gm.call(`${path}/notes`, { method: 'PATCH', data: { version: created.body.version, private: true, text: 'segredo da mesa' } });
  assert.ok(!JSON.stringify((await other.call(path)).body).includes('segredo da mesa'));
  assert.equal((await gm.call(path)).body.secretNotes, 'segredo da mesa');
  assert.equal((await gm.call(`${path}/private-roll`, { method: 'POST', data: { expression: 'd20' }, key: 'private-test-123456789000' })).status, 201);
  assert.equal((await gm.call(`${path}/mesa`)).body.rolls.length, 1);
  assert.equal((await other.call(`${path}/mesa`)).body.rolls.length, 0);

  const connection = (await player.call(`characters/${agent.id}/connection`)).body.connection;
  assert.equal(connection.platform, agent.id);
  const updated = await player.call(`characters/${agent.id}/combat`, { method: 'PATCH', key: 'life-max-manual-test', data: { expectedVersion: connection.version, command: { kind: 'progression', patch: { hpMax: 999 } } } });
  assert.equal(updated.body.sheet.hpMax, 999);
  const stale = await player.call(`characters/${agent.id}/combat`, { method: 'PATCH', key: 'life-max-conflict-test', data: { expectedVersion: connection.version, command: { kind: 'progression', patch: { hpMax: 998 } } } });
  assert.equal(stale.status, 409);
  assert.equal((await player.call(`characters/${agent.id}`)).body.data.hpMax, 999);
  const bad = await player.call(`characters/${agent.id}/combat`, { method: 'PATCH', key: 'life-invalid-test', data: { expectedVersion: updated.body.version, command: { kind: 'progression', patch: { hpMax: 1000 } } } });
  assert.equal(bad.status, 422);
  assert.equal((await other.call(`${path}/agent/${agent.id}`, { method: 'DELETE', data: {} })).status, 404);
  assert.equal((await player.call(`${path}/agent/${agent.id}`, { method: 'DELETE', data: {} })).status, 200);
  assert.equal((await player.call(`characters/${agent.id}`)).body.data.hpMax, 999);
});

test('entrega eventos da campanha a membros conectados e permite reconectar', async (t) => {
  const env = await setup(t);
  const gm = await env.user('online-mestre@example.test', 'Mestre online');
  const player = await env.user('online-jogador@example.test', 'Jogador online');
  const { body } = await gm.call('campaigns', { method: 'POST', data: { name: 'Sincronia' } });
  const { body: invite } = await gm.call(`campaigns/${body.id}/invites`, { method: 'POST', data: { hours: 1, uses: 1 } });
  await player.call(`invites/${invite.token}`, { method: 'POST', data: {} });
  const controller = new AbortController(); t.after(() => controller.abort());
  const stream = await fetch(`${env.origin}/api/platform/events`, { headers: { Cookie: player.cookie }, signal: controller.signal });
  const reader = stream.body.getReader();
  assert.match(Buffer.from((await reader.read()).value).toString(), /event: ready/);
  await gm.call(`campaigns/${body.id}/notice`, { method: 'POST', data: { message: 'Chegou o momento da sessão' } });
  assert.match(Buffer.from((await reader.read()).value).toString(), /event: change/);
  controller.abort();
  assert.equal((await player.call('notifications')).body.items[0].message, 'Chegou o momento da sessão');
});

test('sem mesa, recupera os temas em outra sessão, preserva a privacidade e valida os dados', async (t) => {
  const env = await setup(t, undefined, { multiplayer: false });
  const owner = await env.user('tema@example.test');
  const other = await env.user('outro-tema@example.test');
  const call = (data) => owner.call('appearance', { method: 'PUT', data });
  const custom = themes.validate({ colors: { primary: 'hsl(270, 100%, 70%)' }, opacity: { card: 61 } });
  const library = { default: custom, characters: { 'agente-1': 'noite' }, saved: [{ id: 'noite', name: 'Noite', theme: custom }] };
  assert.equal((await env.api('appearance')).status, 401);
  assert.equal((await owner.call('appearance')).body.version, 0);
  const bad = { ...library, default: { ...custom, colors: { css: 'url(extra)' } } };
  assert.equal((await call({ version: 0, library: bad })).status, 422);
  const badImage = { ...library, default: { ...custom, wallpaper: { image: 'data:image/png;base64,AAAAAAAAAAAA' } } };
  assert.equal((await call({ version: 0, library: badImage })).status, 422);
  const stored = await call({ version: 0, library });
  assert.equal(stored.status, 200);
  assert.equal(stored.body.version, 1);
  const second = await env.login('tema@example.test');
  assert.deepEqual((await env.api('appearance', { cookie: second.cookie })).body.library, library);
  assert.deepEqual((await other.call('appearance')).body.library, themes.empty());
  const stale = await call({ version: 0, library: themes.empty() });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.current.version, 1);
});

test('persiste armas e proteções, valida cotas e aplica o dano registrado pelo servidor', async (t) => {
  const env = await setup(t);
  const gm = await env.user('dano@example.test');
  const campaign = (await gm.call('campaigns', { method: 'POST', data: { name: 'Danos e proteções', settings: { damageRules: { multiplier: 2, order: 'vulnerability-first' } } } })).body;
  const path = `campaigns/${campaign.id}`;
  const agentData = { ...sheet, identity: { ...sheet.identity, class: 'Combatente' }, attributes: { FOR: 2, INT: 0, VIG: 2 }, trainingPlan: { selected: ['luta'], origin: [] }, loadAdjustment: 2,
    attacks: [{ id: 'espada', name: 'Espada do ensaio', check: 'luta', components: [{ type: 'corte', formula: '7' }, { type: 'energia', formula: '4' }] }] };
  const invalid = await gm.call('characters', { method: 'POST', data: { data: { ...agentData, trainingPlan: { selected: ['luta', 'reflexos'], origin: [] } } } });
  assert.equal(invalid.status, 422);
  const agent = (await gm.call('characters', { method: 'POST', data: { data: agentData } })).body;
  assert.equal(agent.data.attacks[0].components.length, 2);
  assert.equal(agent.data.skills.luta.training, 5);
  assert.equal(agent.data.loadAdjustment, 2);
  assert.equal((await gm.call(`${path}/link`, { method: 'POST', data: { characterId: agent.id } })).status, 200);
  const action = await gm.call(`characters/${agent.id}/actions`, { method: 'POST', data: { weaponId: 'espada' }, key: 'ataque-tipado-123456789012' });
  assert.equal(action.status, 200, JSON.stringify(action.body));
  const mesa = (await gm.call(`${path}/mesa`)).body;
  const damage = mesa.rolls.find((roll) => roll.category === 'damage');
  assert.equal(damage.total, 11);
  assert.deepEqual(damage.components.map((part) => part.type), ['corte', 'energia']);
  const npc = await gm.call(`${path}/mesa`, { method: 'PATCH', key: 'novo-npc-tipado-123456789012', data: { expectedVersion: mesa.encounter.version, command: { op: 'add-npc', name: 'Sombra', hp: 40, agility: 1, bonus: 0, damageProfile: { corte: { resistance: 3, vulnerable: true }, energia: { immune: true } } } } });
  assert.equal(npc.status, 200, JSON.stringify(npc.body));
  const target = npc.body.state.participants.find((entry) => entry.name === 'Sombra');
  const encounter = await gm.call(`${path}/mesa`, { method: 'PATCH', key: 'iniciar-npc-tipado-123456789012', data: { expectedVersion: npc.body.version, command: { op: 'start' } } });
  assert.equal(encounter.status, 200, JSON.stringify(encounter.body));
  const applied = await gm.call(`${path}/mesa`, { method: 'PATCH', key: 'aplicar-dano-tipado-123456789012', data: { expectedVersion: encounter.body.version, command: { op: 'roll-damage', id: target.id, rollId: damage.id } } });
  assert.equal(applied.status, 200, JSON.stringify(applied.body));
  assert.equal(applied.body.state.participants.find(({ id }) => id === target.id).hp.current, 29);
  assert.match(JSON.stringify(applied.body.events), /Corte 7→11.*Energia 4→0/);
});

test('bônus na campanha dependem de item válido do dono, sem somar ativações repetidas ou efeitos enviados no comando', async (t) => {
  const env = await setup(t);
  const owner = await env.user('bonus@example.test');
  const other = await env.user('terceiro@example.test');
  const post = data => ({ method: 'POST', data, key: randomUUID() });
  const effect = { id: 'e', target: 'skill', key: 'luta', value: 5, manual: true, equipped: false };
  const item = { id: 'luva', name: 'Luva', effects: [effect, { id: 'extra', target: 'skill', key: 'luta', value: 2 }] };
  const attack = { id: 'ataque', name: 'Golpe', attribute: 'FOR', check: 'luta', multiplier: 20, components: [{ type: 'impacto', formula: '1d6+2' }] };
  const data = { ...sheet, skills: { luta: { training: 5, others: 1 } }, inventory: [item], combatAttacks: [attack] };
  for (const inventory of [[item, item], [{ ...item, effects: [effect, effect] }], [{ ...item, effects: [{ ...effect, key: '__proto__' }] }]]) {
    assert.equal((await owner.call('characters', post({ data: { ...data, inventory } }))).status, 422);
  }
  const campaign = (await owner.call('campaigns', post({ name: 'Bônus' }))).body;
  const agent = (await owner.call('characters', post({ data }))).body;
  assert.equal((await owner.call('campaigns/' + campaign.id + '/link', post({ characterId: agent.id }))).status, 200);
  const path = 'characters/' + agent.id;
  const version = (await owner.call(path + '/connection')).body.connection.version;
  const patch = (expectedVersion, command) => ({ method: 'PATCH', key: randomUUID(), data: { expectedVersion, command } });
  const on = { kind: 'combat', op: 'item-on', id: 'luva', value: 900, effects: [{ ...effect, value: 900 }] };
  const change = patch(version, on);
  assert.equal((await other.call(path + '/combat', change)).status, 404);
  assert.equal((await owner.call(path + '/combat', patch(version, { ...on, id: 'ausente' }))).status, 422);
  assert.equal((await owner.call(path + '/combat', patch(version, { kind: 'progression', patch: { catalogEffects: {} } }))).status, 422);
  const result = await owner.call(path + '/combat', change);
  assert.equal(result.status, 200);
  const replay = await owner.call(path + '/combat', change);
  assert.equal(replay.body.version, result.body.version);
  assert.deepEqual(replay.body.sheet.combat.activeItems, ['luva']);
  const roll = async () => {
    const result = await owner.call(path + '/actions', post({ combatAttackId: attack.id, attackMode: 'test' }));
    assert.equal(result.status, 200);
    return result.body.outcome.test.skillBonus;
  };
  assert.equal(await roll(), 11);
  assert.equal((await owner.call(path + '/combat', patch(result.body.version, { ...on, op: 'item-off' }))).status, 200);
  assert.equal(await roll(), 6);
  const saved = (await owner.call(path)).body.data;
  assert.deepEqual(saved.combat.activeItems, []);
  assert.equal(saved.skills.luta.training, 5);
  assert.equal(saved.skills.luta.others, 1);
  const current = (await owner.call(path + '/connection')).body.connection;
  const equip = await owner.call(path + '/combat', patch(current.version, { ...on, op: 'equip', modifier: 25, name: 'Outro' }));
  assert.equal(equip.status, 200);
  assert.equal(equip.body.sheet.combat.equipment.luva.name, 'Luva');
  assert.equal(await roll(), 8);
  const crit = await owner.call(path + '/actions', post({ combatAttackId: attack.id, attackMode: 'critical' }));
  assert.equal(crit.body.outcome.damage.formula, '20d6+2');
});

test('ataques da campanha usam a ficha do dono e repetição de requisição não duplica o custo', async (t) => {
  const env = await setup(t);
  const owner = await env.user('golpe@example.test');
  const other = await env.user('outro@example.test');
  const post = (data, key) => ({ method: 'POST', data, key });
  const campaign = (await owner.call('campaigns', post({ name: 'Combate' }))).body;
  const weapon = { id: 'arma', name: 'Espada', attribute: 'FOR', check: 'luta', pdCost: 1, attackBonus: 5,
    criticalAt: 19, multiplier: 3, components: [{ type: 'corte', formula: '2d8+5' }, { type: 'sangue', formula: '1d6', critical: false }] };
  const data = { ...sheet, attributes: { FOR: 4 }, progress: { level: 5 }, skills: { luta: { training: 10 } },
    attacks: [weapon], combatAttacks: [{ id: 'golpe', weaponId: 'arma' }, { ...weapon, id: 'copia', description: '<b>Nota</b>' }] };
  for (const invalid of [{ id: 'outro', weaponId: 'inexistente' }, { ...weapon, multiplier: 100 }, { ...weapon, photo: 'remota' }]) {
    assert.equal((await owner.call('characters', post({ data: { ...data, combatAttacks: [invalid] } }))).status, 422);
  }
  const agent = (await owner.call('characters', post({ data }))).body;
  const path = 'characters/' + agent.id;
  assert.equal((await owner.call('campaigns/' + campaign.id + '/link', post({ characterId: agent.id }))).status, 200);
  const current = (await owner.call(path)).body;
  assert.equal(current.data.combatAttacks.length, 2);
  assert.equal(current.data.combatAttacks[1].description, '<b>Nota</b>');
  const action = { combatAttackId: 'golpe', attackMode: 'full', difficulty: 999, cost: 0, bonus: 888, attribute: 'VIG', critical: true };
  const cast = post(action, 'ataque-completo-repetido-1234');
  assert.equal((await other.call(path + '/actions', cast)).status, 404);
  assert.equal((await owner.call(path + '/actions', post({ ...action, combatAttackId: 'outro' }, 'ataque-invalido-123456789012'))).status, 422);
  const first = await owner.call(path + '/actions', cast);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const { outcome } = first.body;
  assert.equal(outcome.hit, false);
  assert.equal(outcome.critical, false);
  assert.equal(outcome.cost, 1);
  assert.equal(outcome.test.dice.length, 4);
  assert.equal(outcome.test.total, outcome.test.natural + 15);
  assert.equal(outcome.damage, undefined);
  const retry = await owner.call(path + '/actions', cast);
  assert.deepEqual(retry.body.outcome, outcome);
  assert.equal(retry.body.sheet.combat.spent, 1);
  const damage = await owner.call(path + '/actions', post({ combatAttackId: 'golpe', attackMode: 'critical', multiplier: 5 }, 'dano-critico-completo-12345'));
  assert.deepEqual(damage.body.outcome.damage.components.map((part) => part.formula), ['6d8+5', '1d6']);
  assert.equal(damage.body.sheet.combat.spent, 1);
  assert.equal((await owner.call(path)).body.data.combatAttacks[0].weaponId, 'arma');
});

test('reconhece as versões salvas, valida carga e lança cada conjuração uma única vez na campanha', async (t) => {
  const env = await setup(t);
  const gm = await env.user('rituais@example.test');
  const campaign = (await gm.call('campaigns', { method: 'POST', data: { name: 'Mesa de rituais', settings: { pointsLabel: 'PE' } } })).body;
  const path = `campaigns/${campaign.id}`;
  const data = { identity: { name: 'Agente ritualista', class: 'Ocultista' }, attributes: { PRE: 5 }, progress: { level: 10 },
    rituals: [{ id: 'onda', name: 'Onda de energia', circle: 2, element: 'energia', versions: { normal: { formula: '2', cost: 1 }, discente: { formula: '4', extra: '2', modifier: 4, type: 'eletricidade', cost: 3 }, verdadeiro: { formula: '12', cost: 6, requirements: { level: 20 } } } }],
    inventory: [{ id: 'kit', name: 'Kit', category: 4, weight: 2 }] };
  const invalid = await gm.call('characters', { method: 'POST', data: { data: { ...data, inventory: [{ name: 'Inválido', weight: 1.5 }] } } });
  assert.equal(invalid.status, 422);
  const { body: actor } = await gm.call('characters', { method: 'POST', data: { data } });
  assert.equal(actor.data.inventory[0].category, 4);
  assert.equal(actor.data.rituals[0].versions.verdadeiro.formula, '12');
  assert.equal((await gm.call(`${path}/link`, { method: 'POST', data: { characterId: actor.id } })).status, 200);
  const target = `characters/${actor.id}`;
  const original = (await gm.call(target)).body.data;
  assert.equal(original.pointsLabel, 'PE');
  const cast = (version, key) => gm.call(`${target}/actions`, { method: 'POST', key, data: { ritualId: 'onda', version, cost: 0, effect: '99' } });
  const key = 'conjurar-discente-9876543210';
  const first = await cast('discente', key);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.outcome.dt, 25);
  assert.equal(first.body.outcome.cost, 3);
  assert.equal(first.body.outcome.damage.total, 10);
  assert.equal(first.body.sheet.resources.determination.current, original.resources.determination.current - 3);
  assert.deepEqual((await cast('discente', key)).body.outcome, first.body.outcome);
  assert.equal((await cast('verdadeiro', 'conjurar-verdadeiro-9876543210')).status, 422);
  assert.equal((await gm.call(`${path}/mesa`)).body.rolls.filter((item) => item.category === 'damage').length, 1);
  assert.equal((await gm.call(target)).body.data.combat.spent, 3);
});

test('mantém projeções privadas mesmo com configuração antiga, revoga vínculos e exige consentimento para editar', async (t) => {
  const env = await setup(t);
  const master = await env.user('acesso-mestre@example.test');
  const owner = await env.user('acesso-dono@example.test');
  const peer = await env.user('acesso-jogador@example.test');
  const outsider = await env.user('acesso-externo@example.test');
  const createCampaign = async (member, name, settings) => (await member.call('campaigns', { method: 'POST', data: { name, settings } })).body;
  const c = await createCampaign(master, 'Campanha privada', { visibleSheets: true, playerTurns: true });
  const another = await createCampaign(outsider, 'Outra campanha');
  const path = `campaigns/${c.id}`;
  const invite = (await master.call(`${path}/invites`, { method: 'POST', data: { hours: 1, uses: 2 } })).body;
  for (const person of [owner, peer]) assert.equal((await person.call(`invites/${invite.token}`, { method: 'POST', data: {} })).status, 200);
  const original = (await owner.call('characters', { method: 'POST', data: { data: { ...sheet, notes: 'TEXTO PRIVADO DA FICHA', rituals: [{ name: 'Ritual restrito' }] } } })).body;
  const link = () => owner.call(`${path}/link`, { method: 'POST', data: { characterId: original.id } });
  assert.equal((await link()).status, 200);
  assert.equal((await link()).status, 409);
  const agent = `${path}/agent/${original.id}`;
  assert.equal((await owner.call(agent)).status, 200);
  const vue = await master.call(agent);
  assert.equal(vue.body.data.notes, 'TEXTO PRIVADO DA FICHA');
  assert.equal(vue.body.canEdit, false);
  assert.equal((await master.call(agent, { method: 'PATCH', data: { data: vue.body.data, version: vue.body.version } })).status, 404);
  assert.equal((await peer.call(agent)).status, 404);
  assert.equal((await peer.call(`characters/${original.id}`)).status, 404);
  assert.equal((await outsider.call(`campaigns/${another.id}/agent/${original.id}`)).status, 404);
  const p = (await peer.call(path)).body;
  for (const key of ['origin', 'nex', 'level', 'resources', 'conditions', 'data', 'sourceId']) assert.equal(Object.hasOwn(p.agents[0], key), false, key);
  assert.equal(p.agents[0].name, original.name);
  assert.equal((await owner.call(`${path}/agent-permission/${original.id}`, { method: 'PATCH', data: { allow: true } })).status, 200);
  const changed = await master.call(agent, { method: 'PATCH', data: { data: { ...vue.body.data, notes: 'ALTERAÇÃO AUTORIZADA' }, version: vue.body.version } });
  assert.equal(changed.status, 200);
  const publicLog = (await peer.call(path)).body.events;
  assert.ok(!JSON.stringify(publicLog).includes('determination'));
  assert.equal((await master.call(`characters/${original.id}`, { method: 'DELETE', data: { version: changed.body.version } })).status, 404);
  assert.equal((await owner.call(agent, { method: 'DELETE', data: {} })).status, 200);
  assert.equal((await master.call(agent)).status, 404);
  assert.equal((await owner.call(`characters/${original.id}`)).body.data.notes, 'ALTERAÇÃO AUTORIZADA');
  assert.equal((await link()).status, 200);
  assert.equal((await master.call(agent)).body.canEdit, false);
  assert.equal((await master.call(`${path}/member/${owner.id}`, { method: 'DELETE', data: {} })).status, 200);
  assert.equal((await owner.call(path)).status, 403);
  assert.equal((await owner.call(`characters/${original.id}/connection`)).body.connection, null);
});

test('migra ameaças antigas preservando identidade, proteções, vínculos e arquivo sem duplicar na próxima abertura', async () => {
  const filename = join(tmpdir(), `limiar-migracao-${randomUUID()}.sqlite`);
  const apps = [];
  const context = { after(close) { apps.push(close); } };
  try {
    const old = await setup(context, filename);
    const master = await old.user('migracao-mestre@example.test');
    const { body: campaign } = await master.call('campaigns', { method: 'POST', data: { name: 'Campanha anterior', settings: { damageRules: { multiplier: 3 } } } });
    const activeId = randomUUID();
    const archivedId = randomUUID();
    {
      const db = new DatabaseSync(filename);
      try {
        const insert = db.prepare('INSERT INTO campaign_threats(id,campaign_id,name,notes,hp,agility,bonus,archived) VALUES(?,?,?,?,?,?,?,?)');
        insert.run(activeId, campaign.id, 'Ameaça anterior', 'Nota antiga', 550, 7, 12, 0);
        insert.run(archivedId, campaign.id, 'Ameaça arquivada', '', 20, 2, 0, 1);
        db.prepare('INSERT INTO campaign_threat_protections VALUES(?,?)').run(activeId, JSON.stringify({ fogo: { immune: true }, energia: { resistance: 20, vulnerable: true } }));
      } finally { db.close(); }
    }
    for (let restart = 0; restart < 2; restart++) {
      const migrated = await setup(context, filename);
      const { body: listing } = await migrated.api('threats', { cookie: master.cookie });
      assert.deepEqual(listing.items.map(({ id }) => id), [activeId]);
      const { body: entry } = await migrated.api(`threats/${activeId}`, { cookie: master.cookie });
      assert.equal(entry.data.hp.max, 550);
      assert.equal(entry.data.attrs.AGI.base, 7);
      assert.equal(entry.data.skills.find(({ key }) => key === 'iniciativa').bonus, 12);
      assert.equal(entry.data.notes, 'Nota antiga');
      assert.equal(entry.data.protection.immunity[0].type, 'fogo');
      assert.equal(entry.data.protection.resistance[0].value, 20);
      assert.equal(entry.data.protection.vulnerability[0].multiplier, 3);
      assert.deepEqual(entry.campaigns, [campaign.id]);
    }
    const db = new DatabaseSync(filename, { readOnly: true });
    try {
      assert.equal(db.prepare('SELECT archived FROM threat_models WHERE id=?').get(archivedId).archived, 1);
      assert.equal(db.prepare('SELECT count(*) AS total FROM legacy_threat_imports').get().total, 2);
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    } finally { db.close(); }
  } finally {
    await Promise.all(apps.map((close) => close()));
    rmSync(filename, { force: true });
  }
});

test('persiste um bestiário privado, isola três criaturas, revela somente campos escolhidos e resolve presença individual', async (t) => {
  const env = await setup(t);
  const master = await env.user('criatura-mestre@example.test');
  const immune = await env.user('criatura-imune@example.test');
  const vulnerable = await env.user('criatura-alvo@example.test');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOoclu0CgAErQINCZGf3wAAAABJRU5ErkJggg==';
  const c = (await master.call('campaigns', { method: 'POST', data: { name: 'Cerco', settings: { playerTurns: true, metersPerSquare: 2, damageRules: { rounding: 'floor' } } } })).body;
  const path = `campaigns/${c.id}`;
  const invite = (await master.call(`${path}/invites`, { method: 'POST', data: { hours: 2, uses: 2 } })).body;
  const addAgent = async (player, level) => {
    assert.equal((await player.call(`invites/${invite.token}`, { method: 'POST', data: {} })).status, 200);
    const { body: entry } = await player.call('characters', { method: 'POST', data: { data: { ...sheet, progress: { level }, identity: { ...sheet.identity, name: `Agente ${level}` } } } });
    assert.equal((await player.call(`${path}/link`, { method: 'POST', data: { characterId: entry.id } })).status, 200);
    return { id: entry.id, sheetId: (await player.call(`characters/${entry.id}/connection`)).body.connection.id };
  };
  const first = await addAgent(immune, 13);
  const second = await addAgent(vulnerable, 12);
  const threatData = { name: 'Sentinela do Limiar', image: png, type: 'Entidade', element: 'energia', size: 6, vd: 500, notes: 'SEGREDO DA CRIATURA', description: '<b>Descrição revelável</b>', hp: { max: 5000, current: 5000 }, attrs: { AGI: { base: 4 }, FOR: { base: 8 } }, skills: [{ key: 'luta', training: 30 }],
    protection: { immunity: [{ type: 'fogo' }], resistance: [{ type: 'energia', value: 20 }], vulnerability: [{ type: 'energia', multiplier: 1.5 }] }, phases: [{ name: 'Fase sombria', threshold: 75, defense: 5 }],
    presence: { enabled: true, dt: 150, formula: '12', type: 'mental', nex: 65, skill: 'vontade', fail: { kind: 'half' } } };
  const created = await master.call('threats', { method: 'POST', data: { data: threatData } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const model = created.body.id;
  assert.equal(created.body.data.size, 6);
  assert.equal(created.body.data.vd, 500);
  assert.equal(created.body.data.hp.max, 5000);
  assert.equal((await vulnerable.call(`threats/${model}`)).status, 404);
  const copy = await master.call(`threats/${model}/duplicate`, { method: 'POST', data: {} });
  assert.equal(copy.status, 201);
  assert.notEqual(copy.body.id, model);
  assert.equal((await master.call(`${path}/creatures`, { method: 'POST', data: { threatId: model } })).status, 200);
  assert.equal((await vulnerable.call(`${path}/creatures`)).status, 403);
  assert.equal((await vulnerable.call(`${path}/creatures/${model}`)).status, 403);
  let version = 0;
  let counter = 0;
  const command = async (data, actor = master) => {
    const response = await actor.call(`${path}/mesa`, { method: 'PATCH', key: `bestiario-integracao-${++counter}-123456789`, data: { expectedVersion: version, command: data } });
    assert.equal(response.status, 200, JSON.stringify(response.body)); version = response.body.version;
    return response.body;
  };
  await command({ op: 'add-agent', id: first.sheetId });
  await command({ op: 'add-agent', id: second.sheetId });
  const encounter = await command({ op: 'add-threat', id: model, quantity: 3 });
  const cloned = encounter.state.participants.filter((entry) => entry.model);
  assert.equal(new Set(cloned.map(({ id }) => id)).size, 3);
  const target = cloned[0].id;
  await command({ op: 'start' });
  const flame = await command({ op: 'creature-health', id: target, health: { op: 'damage', amount: 400, type: 'fogo' } });
  assert.equal(flame.result.total, 0);
  const energy = await command({ op: 'creature-health', id: target, health: { op: 'damage', amount: 40, type: 'energia' } });
  assert.equal(energy.result.total, 30);
  const fatal = await command({ op: 'creature-health', id: cloned[1].id, health: { op: 'damage', amount: 15000 } });
  assert.deepEqual(cloned.map(({ id }) => fatal.state.participants.find((entry) => entry.id === id).hp.current), [4970, 0, 5000]);
  assert.equal((await master.call(`threats/${model}`)).body.data.hp.current, 5000);
  const cured = await command({ op: 'creature-health', id: cloned[1].id, health: { op: 'heal', amount: 15000 } });
  const restored = cured.state.participants.find(({ id }) => id === cloned[1].id);
  assert.equal(restored.hp.current, 5000);
  assert.equal(restored.phase, 0);
  const projected = await command({ op: 'advance' }, vulnerable);
  assert.equal(projected.events.length, 0);
  assert.ok(!JSON.stringify(projected).includes('SEGREDO DA CRIATURA'));
  assert.ok(!JSON.stringify(projected).includes('Sentinela do Limiar'));
  const reveal = await master.call(`${path}/revelations`, { method: 'POST', data: { id: target, fields: ['image', 'description', 'notes'] } });
  assert.equal(reveal.status, 201, JSON.stringify(reveal.body));
  const playerReveal = (await vulnerable.call(`${path}/revelations`)).body.items[0];
  assert.ok(playerReveal.description.includes('Descrição revelável'));
  assert.equal(playerReveal.name, undefined);
  assert.equal(playerReveal.notes, undefined);
  const photo = await fetch(`${env.origin}${playerReveal.image}`, { headers: { Cookie: vulnerable.cookie } });
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  const privateAsset = await fetch(`${env.origin}${cloned[0].model.image}`, { headers: { Cookie: vulnerable.cookie } });
  assert.equal(privateAsset.status, 403);
  const presence = await master.call(`${path}/presence-threat`, { method: 'POST', data: { instanceId: target } });
  assert.equal(presence.status, 201, JSON.stringify(presence.body));
  assert.equal(presence.body.items.find((item) => item.character_id === first.id).state, 'immune');
  assert.equal((await immune.call(`${path}/presence-threat`)).body.items.length, 0);
  const check = (await vulnerable.call(`${path}/presence-threat`)).body.items[0];
  assert.equal(check.character_id, second.id);
  assert.equal((await master.call(`${path}/presence-answer/${check.id}`, { method: 'POST', data: { accept: true } })).status, 404);
  const firstAnswer = await vulnerable.call(`${path}/presence-answer/${check.id}`, { method: 'POST', data: { accept: true } });
  assert.equal(firstAnswer.body.result.damage, 6);
  assert.equal(firstAnswer.body.result.passed, false);
  const hp = (await vulnerable.call(`characters/${second.id}`)).body.data.resources.hp.current;
  const again = await vulnerable.call(`${path}/presence-answer/${check.id}`, { method: 'POST', data: { accept: true } });
  assert.deepEqual(again.body, firstAnswer.body);
  assert.equal((await vulnerable.call(`characters/${second.id}`)).body.data.resources.hp.current, hp);
});
