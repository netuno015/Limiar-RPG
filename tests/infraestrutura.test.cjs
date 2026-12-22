'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { join, resolve } = require('node:path');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { config, clientIp, validOrigin, inviteOrigin } = require('../infraestrutura.cjs');
const { createLimiarServer } = require('../server.cjs');

const production = { NODE_ENV: 'production', RENDER_EXTERNAL_URL: 'https://jogo.example.test/', PORT: '10000', LIMIAR_DATA: resolve('data') };
test('produção exige origem HTTPS, dados persistentes e porta válida', () => {
  const local = config({});
  assert.equal(local.host, '127.0.0.1');
  assert.equal(local.multiplayer, true);
  assert.equal(config({ ...production, LIMIAR_MULTIPLAYER: 'off' }).multiplayer, false);
  assert.throws(() => config({ LIMIAR_MULTIPLAYER: 'maybe' }), /MULTIPLAYER/);
  const deployed = config({ ...production, LIMIAR_PORT: '4173' });
  assert.equal(deployed.host, '0.0.0.0');
  assert.equal(deployed.port, 10000);
  assert.equal(deployed.publicUrl, 'https://jogo.example.test');
  for (const url of ['http://host.test', 'https://localhost', 'https://localhost.', 'https://[::ffff:127.0.0.1]', 'https://127.0.0.1', 'https://usuario@host.test', 'https://host.test/site', 'https://netuno015.github.io/', 'inválido']) {
    assert.throws(() => config({ ...production, LIMIAR_PUBLIC_URL: url }), /LIMIAR_PUBLIC_URL/);
  }
  assert.throws(() => config({ ...production, PORT: '99999' }), /PORT/);
  assert.throws(() => config({ ...production, LIMIAR_DATA: '' }), /LIMIAR_DATA/);
  assert.throws(() => config({ ...production, LIMIAR_MAIL_FROM: 'exemplo' }), /RESEND_KEY/);
  assert.throws(() => config({ ...production, RENDER_EXTERNAL_URL: '' }), /PUBLIC_URL/);
});

test('convites e QR usam a origem configurada ou a porta local do servidor', () => {
  const req = { headers: { host: 'interno:10000' }, socket: { localPort: 4173 } };
  assert.equal(inviteOrigin(req, config(production).publicUrl), 'https://jogo.example.test');
  assert.throws(() => inviteOrigin(req), /PUBLIC_URL/);
  req.headers.host = 'localhost:5173';
  assert.throws(() => inviteOrigin(req), /PUBLIC_URL/);
  req.headers.host = '127.0.0.1:4173';
  assert.equal(inviteOrigin(req), 'http://127.0.0.1:4173');
});

test('proxy só usa endereços confiáveis e a origem canônica para a API e o WebSocket', () => {
  const req = { socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'interno:10000', origin: 'https://jogo.example.test', 'x-forwarded-for': '203.0.113.80, 192.0.2.11' } };
  assert.equal(clientIp(req, 0), '127.0.0.1');
  assert.equal(clientIp(req, 1), '192.0.2.11');
  assert.equal(clientIp(req, 3), '127.0.0.1');
  const { publicUrl } = config(production);
  assert.ok(validOrigin(req, publicUrl));
  req.headers.origin = 'https://interno:10000';
  assert.ok(!validOrigin(req, publicUrl));
});

async function start(t, options = {}) {
  const app = createLimiarServer(options);
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const get = (path, headers) => fetch(base + path, { headers });
  const post = (path, data, headers) => fetch(base + '/api/platform/' + path, { method: 'POST', headers, body: JSON.stringify(data) });
  return { get, post };
}

test('a ficha e as rotas de campanha entregam os ícones da aba, inclusive no endereço padrão', async (t) => {
  const { get } = await start(t);
  for (const page of ['/', '/campanhas/11111111-1111-1111-1111-111111111111/mesa']) {
    const html = await (await get(page)).text();
    const paths = [...html.matchAll(/rel="icon" href="([^"]+)"/g)].map((match) => new URL(match[1], 'http://localhost' + page).pathname);
    assert.deepEqual(paths, ['/assent/aba/favicon.ico', '/assent/aba/limiar-aba.svg']);
  }
  for (const path of ['/favicon.ico', '/assent/aba/favicon.ico', '/assent/aba/limiar-aba.svg']) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), path.endsWith('.ico') ? /^image\/x-icon/ : /^image\/svg\+xml/);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
});

test('saúde separa API, banco, autenticação, mesa e e-mail sem registrar dados privados', async (t) => {
  const logs = [];
  const { get, post } = await start(t, { mailer: async () => { throw new Error('privado'); }, log: (entry) => logs.push(entry) });
  assert.equal((await (await get('/health/live')).json()).live, true);
  const email = 'privado@teste.invalid';
  const password = 'privado123456789';
  const registration = await post('auth/register', { email, name: 'Teste', password, confirm: password, accept: true });
  assert.equal(registration.status, 202);
  assert.equal((await get('/api/platform/events')).status, 401);
  assert.equal((await get('/api/platform/invites/privado?token=privado')).status, 410);
  const status = await (await get('/health')).json();
  assert.equal(status.status, 'degraded');
  assert.equal(status.mail, 'error');
  assert.equal(status.database, 'ok');
  assert.equal(status.auth, 'ok');
  assert.equal(status.multiplayer, 'idle');
  assert.equal(status.metrics.requests, 2);
  assert.equal((await get('/health/ready')).status, 200);
  assert.ok(logs.some((entry) => entry.service === 'mail' && entry.level === 'error'));
  assert.doesNotMatch(JSON.stringify([logs, status]), /privado/);
});

test('falha da autenticação tira prontidão sem derrubar liveness nem vazar SQL', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'limiar-infra-'));
  const filename = join(dir, 'sandbox.sqlite');
  const { get } = await start(t, { filename, mailer: null });
  const db = new DatabaseSync(filename);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  db.exec('ALTER TABLE account_sessions RENAME TO sessions_unavailable');
  assert.equal((await get('/health/live')).status, 200);
  const response = await get('/health/ready');
  assert.equal(response.status, 503);
  assert.equal((await response.json()).auth, 'error');
  const me = await get('/api/platform/auth/me', { cookie: 'limiar_session=' + 'a'.repeat(43) });
  assert.equal(me.status, 503);
  assert.equal((await me.json()).code, 'DATABASE_UNAVAILABLE');
  db.exec('ALTER TABLE sessions_unavailable RENAME TO account_sessions');
  assert.equal((await get('/health/ready')).status, 200);
});

test('módulo de WebSocket ausente não bloqueia a plataforma nem a prontidão', async (t) => {
  const previous = process.env.LIMIAR_WEBSOCKET;
  process.env.LIMIAR_WEBSOCKET = './websocket-propositalmente-ausente.cjs';
  t.after(() => {
    if (previous === undefined) delete process.env.LIMIAR_WEBSOCKET;
    else process.env.LIMIAR_WEBSOCKET = previous;
  });
  const { get } = await start(t);
  assert.equal((await (await get('/health/ready')).json()).multiplayer, 'idle');
  assert.equal((await get('/api/tables')).status, 503);
  const status = await (await get('/health/ready')).json();
  assert.equal(status.multiplayer, 'degraded');
  assert.equal(status.ready, true);
  assert.equal((await get('/api/platform/auth/me')).status, 200);
});

test('cookie HTTPS, renovação com limite absoluto, expiração e logout', async (t) => {
  let now = Date.now(), token;
  const { publicUrl } = config(production);
  const { post, get } = await start(t, { publicUrl, multiplayer: false, now: () => now, mailer: async (mail) => { token = mail.token; } });
  const password = 'teste de renovação';
  const email = 'usuario@example.invalid';
  const day = 86400000;
  const origin = { origin: publicUrl };
  assert.equal((await post('auth/register', { name: 'Teste', password, confirm: password, email, accept: true }, origin)).status, 202);
  assert.equal((await post('auth/confirm', { token, password, confirm: password }, origin)).status, 200);
  assert.equal((await post('auth/login', { email, password }, { origin: 'https://outro.test' })).status, 403);
  const login = await post('auth/login', { email, password, remember: true }, origin);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; SameSite=Lax; Secure; Max-Age=2592000/);
  const session = { ...origin, cookie: cookie.split(';')[0] };
  for (const days of [20, 20, 20, 20]) {
    now += days * day;
    assert.equal((await post('auth/renew', {}, session)).status, 200);
  }
  now += 11 * day;
  assert.equal((await (await get('/api/platform/campaigns', session)).json()).code, 'SESSION_EXPIRED');
  const fresh = await post('auth/login', { email, password }, origin);
  session.cookie = fresh.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('auth/logout', {}, session)).status, 200);
  assert.equal((await (await get('/api/platform/auth/me', session)).json()).user, null);
});
