'use strict';

const { createServer } = require('node:http');
const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, statSync, readdirSync } = require('node:fs');
const { brotliCompressSync, constants } = require('node:zlib');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createAccounts } = require('./contas.cjs');
const { createPlatform } = require('./plataforma.cjs');
const { createMailer } = require('./mail.cjs');
const { config, validOrigin, clientIp } = require('./infraestrutura.cjs');
const { monitor } = require('./monitor.cjs');

const staticFiles = new Map(Object.entries({
  '/assent/fontes.css': ['assent/fontes.css', 'text/css; charset=utf-8'],
  '/assent/design.css': ['assent/design.css', 'text/css; charset=utf-8'],
  '/assent/tokens.css': ['assent/tokens.css', 'text/css; charset=utf-8'],
  '/assent/estilos.css': ['assent/estilos.css', 'text/css; charset=utf-8'],
  '/assent/estilos.js': ['assent/estilos.js', 'text/javascript; charset=utf-8'],
  '/assent/eclipse.webp': ['assent/eclipse.webp', 'image/webp'],
  '/assent/nevoa.webp': ['assent/nevoa.webp', 'image/webp'],
  '/assent/api.js': ['assent/api.js', 'text/javascript; charset=utf-8'],
  '/assent/compartilhar.js': ['assent/compartilhar.js', 'text/javascript; charset=utf-8'],
  '/assent/publicacao.js': ['assent/publicacao.js', 'text/javascript; charset=utf-8'],
  '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/assent/style.css': ['assent/style.css', 'text/css; charset=utf-8'], '/assent/regras.js': ['assent/regras.js', 'text/javascript; charset=utf-8'],
  '/assent/function.js': ['assent/function.js', 'text/javascript; charset=utf-8'], '/assent/mesa.js': ['assent/mesa.js', 'text/javascript; charset=utf-8'],
  '/assent/progressao.js': ['assent/progressao.js', 'text/javascript; charset=utf-8'], '/assent/plataforma.js': ['assent/plataforma.js', 'text/javascript; charset=utf-8'],
  '/assent/mecanicas.js': ['assent/mecanicas.js', 'text/javascript; charset=utf-8'],
  '/assent/origens.js': ['assent/origens.js', 'text/javascript; charset=utf-8'],
  '/assent/origens-ui.js': ['assent/origens-ui.js', 'text/javascript; charset=utf-8'],
  '/assent/origem-ficha.js': ['assent/origem-ficha.js', 'text/javascript; charset=utf-8'],
  '/assent/origens.css': ['assent/origens.css', 'text/css; charset=utf-8'],
  '/assent/motor.js': ['assent/motor.js', 'text/javascript; charset=utf-8'],
  '/assent/poder-combate.js': ['assent/poder-combate.js', 'text/javascript; charset=utf-8'],
  '/assent/poderes.js': ['assent/poderes.js', 'text/javascript; charset=utf-8'],
  '/assent/aprendizado.js': ['assent/aprendizado.js', 'text/javascript; charset=utf-8'],
  '/assent/rituais.js': ['assent/rituais.js', 'text/javascript; charset=utf-8'],
  '/assent/acervo.js': ['assent/acervo.js', 'text/javascript; charset=utf-8'],
  '/assent/ficha-editor.js': ['assent/ficha-editor.js', 'text/javascript; charset=utf-8'],
  '/assent/biblioteca.js': ['assent/biblioteca.js', 'text/javascript; charset=utf-8'],
  '/assent/biblioteca.css': ['assent/biblioteca.css', 'text/css; charset=utf-8'],
  '/assent/ficha-paineis.js': ['assent/ficha-paineis.js', 'text/javascript; charset=utf-8'],
  '/assent/classes.js': ['assent/classes.js', 'text/javascript; charset=utf-8'],
  '/assent/guia.js': ['assent/guia.js', 'text/javascript; charset=utf-8'],
  '/assent/guia.css': ['assent/guia.css', 'text/css; charset=utf-8'],
  '/assent/ficha-editor.css': ['assent/ficha-editor.css', 'text/css; charset=utf-8'],
  '/assent/armas.js': ['assent/armas.js', 'text/javascript; charset=utf-8'],
  '/assent/ataques.js': ['assent/ataques.js', 'text/javascript; charset=utf-8'],
  '/assent/ataques-ui.js': ['assent/ataques-ui.js', 'text/javascript; charset=utf-8'],
  '/assent/ataques.css': ['assent/ataques.css', 'text/css; charset=utf-8'],
  '/assent/temas.js': ['assent/temas.js', 'text/javascript; charset=utf-8'],
  '/assent/personalizacao.js': ['assent/personalizacao.js', 'text/javascript; charset=utf-8'],
  '/assent/personalizacao.css': ['assent/personalizacao.css', 'text/css; charset=utf-8'],
  '/assent/criacao.js': ['assent/criacao.js', 'text/javascript; charset=utf-8'], '/assent/plataforma.css': ['assent/plataforma.css', 'text/css; charset=utf-8'],
  '/assent/retrato.jpg': ['assent/retrato.jpg', 'image/jpeg'], '/assent/horror.jpg': ['assent/horror.jpg', 'image/jpeg'],
  '/assent/limiar.webp': ['assent/limiar.webp', 'image/webp'],
  '/assent/aba/limiar-aba.svg': ['assent/aba/limiar-aba.svg', 'image/svg+xml; charset=utf-8'],
  '/assent/aba/favicon.ico': ['assent/aba/favicon.ico', 'image/x-icon'],
  '/favicon.ico': ['assent/aba/favicon.ico', 'image/x-icon'],
  '/assent/limiar.svg': ['assent/limiar.svg', 'image/svg+xml; charset=utf-8'],
  '/assent/ameacas.js': ['assent/ameacas.js', 'text/javascript; charset=utf-8'],
  '/assent/bestiario.js': ['assent/bestiario.js', 'text/javascript; charset=utf-8'],
  '/assent/bestiario.css': ['assent/bestiario.css', 'text/css; charset=utf-8'],
}));

for (const file of readdirSync(path.join(__dirname, 'assent/fontes'))) {
  if (/^[a-z0-9-]+\.woff2$/.test(file)) staticFiles.set('/assent/fontes/' + file, ['assent/fontes/' + file, 'font/woff2']);
}
staticFiles.set('/assent/fontes/LICENCAS.txt', ['assent/fontes/LICENCAS.txt', 'text/plain; charset=utf-8']);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" };

class ApiError extends Error {
  constructor(status, message, code, data = {}) {
    super(message);
    Object.assign(this, { status, code, data });
  }
}

function json(response, status, data) {
  response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function bodyOf(request, limit = 180000) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > limit) throw new ApiError(413, 'O corpo da requisição é grande demais.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw new ApiError(400, 'Envie um objeto JSON válido.'); }
}

function createLimiarServer({ filename = ':memory:', log = () => {}, mailer = createMailer(), publicUrl = process.env.LIMIAR_PUBLIC_URL, proxyHops = 0, multiplayer = true, now = Date.now } = {}) {
  if (publicUrl) publicUrl = new URL(publicUrl).origin;
  const db = new DatabaseSync(filename);
  const health = monitor({ db, log, mailer });
  let shuttingDown = false;
  db.exec(readFileSync(path.join(__dirname, 'plataforma.sql'), 'utf8'));
  db.exec(`BEGIN IMMEDIATE;
    UPDATE characters SET version=version+1, data=json_set(data,'$.progress.level',1,'$.progress.nex',5,'$.progress.pd',1) WHERE json_extract(data,'$.progress.level')=0;
    COMMIT;`);
  const fileCache = new Map();
  const limits = new Map();

  function transaction(task) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = task(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }

  function rateLimit(key, max) {
    const minute = Math.floor(Date.now() / 60000);
    if (limits.size >= 10000) {
      for (const [address, entry] of limits) if (entry.minute !== minute) limits.delete(address);
      if (limits.size >= 10000 && !limits.has(key)) throw new ApiError(429, 'Tente novamente em um minuto.');
    }
    const previous = limits.get(key);
    const count = previous?.minute === minute ? previous.count + 1 : 1;
    limits.set(key, { minute, count });
    if (count > max) throw new ApiError(429, 'Muitas operações. Tente novamente em um minuto.');
  }

  const accounts = createAccounts({ db, transaction, ApiError, json, bodyOf, rateLimit, mailer, publicUrl, now, report: health.report });
  let table;
  let tableStatus = multiplayer ? 'idle' : 'disabled';
  function runtime() {
    if (table) return table;
    if (multiplayer) {
      try {
        table = require('./mesa-runtime.cjs').createMultiplayer({
          db, transaction, ApiError, json, bodyOf, rateLimit, log, platform, proxyHops, health,
        });
        tableStatus = 'ok';
        return table;
      } catch (error) {
        tableStatus = 'degraded';
        log({ level: 'error', service: 'multiplayer', event: 'startup_failed', code: error.code });
      }
    }
    throw new ApiError(503, 'Mesa virtual temporariamente indisponível', 'TABLE_UNAVAILABLE');
  }
  const platform = createPlatform({ db, transaction, accounts, ApiError, json, bodyOf, rateLimit, publicUrl, now,
    report: health.report, requireTable: () => runtime().bridge });

  async function route(request, response) {
    const url = new URL(request.url, publicUrl || 'http://localhost');
    const { pathname } = url;
    const method = request.method;
    if (method === 'GET' && /^\/convite\/[\w-]{43}$/.test(pathname)) {
      response.writeHead(302, { ...headers, Location: `/#convite-conta=${pathname.slice(9)}` });
      return response.end();
    }
    const campaignPage = /^\/campanhas(?:\/[a-f0-9-]{36}(?:\/(?:agentes|jogadores|ameacas|mesa|notas|historico|configuracoes))?)?\/?$/.test(pathname);
    if ((method === 'GET' || method === 'HEAD') && (campaignPage || staticFiles.has(pathname))) {
      const [file, type] = staticFiles.get(campaignPage ? '/' : pathname);
      const filePath = path.join(__dirname, file);
      const stat = statSync(filePath, { throwIfNoEntry: false });
      if (!stat) throw new ApiError(404, 'Arquivo indisponível.');
      const cacheKey = campaignPage ? 'campaign-shell' : file;
      let entry = fileCache.get(cacheKey);
      if (!entry || entry.stamp !== stat.mtimeMs) {
        const raw = readFileSync(filePath);
        const data = campaignPage ? Buffer.from(raw.toString('utf8').replace(/\b(src|href)="assent\//g, '$1="/assent/')) : raw;
        entry = { data, stamp: stat.mtimeMs, etag: `W/"${hash(data).slice(0, 24)}"`, br: type.includes('charset') ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }) : null };
        fileCache.set(cacheKey, entry);
      }
      const reusable = { ...headers, 'Cache-Control': 'no-cache', ETag: entry.etag, Vary: 'Accept-Encoding' };
      if (request.headers['if-none-match'] === entry.etag) { response.writeHead(304, reusable); return response.end(); }
      const compressed = entry.br && /(?:^|,)\s*br\s*(?:,|$)/.test(request.headers['accept-encoding'] || '');
      const bytes = compressed ? entry.br : entry.data;
      response.writeHead(200, { ...reusable, 'Content-Type': type, 'Content-Length': bytes.length, ...(compressed ? { 'Content-Encoding': 'br' } : {}) });
      return response.end(method === 'HEAD' ? undefined : bytes);
    }
    if (['GET', 'HEAD'].includes(method) && ['/health', '/health/live', '/health/ready', '/api/health'].includes(pathname)) {
      if (pathname === '/health/live') return json(response, 200, { service: 'limiar', live: true });
      const result = health.check({ multiplayer: tableStatus, sockets: table?.sockets || 0, events: platform.connections, shuttingDown });
      return json(response, result.ready ? 200 : 503, result);
    }
    if (!pathname.startsWith('/api/')) throw new ApiError(404, 'Página não encontrada.');
    request.clientIp = clientIp(request, proxyHops);
    rateLimit(request.clientIp, 450);
    if (pathname.startsWith('/api/platform/auth/')) return accounts.route(request, response, pathname.slice('/api/platform/auth/'.length));
    if (pathname.startsWith('/api/platform/')) return platform.route(request, response, url);
    if (/^\/api\/(tables|sheets)(\/|$)/.test(pathname)) return runtime().route(request, response, url);
    throw new ApiError(404, 'Rota não encontrada.');
  }

  const server = createServer((request, response) => {
    health.observe(request, response);
    route(request, response).catch((error) => {
      if (response.headersSent) return response.destroy();
      if (error instanceof ApiError) return json(response, error.status, { message: error.message, code: error.code, ...error.data });
      const database = error.code?.startsWith('ERR_SQLITE');
      log({ level: 'error', service: database ? 'database' : 'api', event: 'request_failed', code: database ? error.errcode : undefined });
      json(response, database ? 503 : 500, database ?
        { code: 'DATABASE_UNAVAILABLE', message: 'Não foi possível carregar suas informações.' } :
        { code: 'INTERNAL', message: 'Ocorreu um problema inesperado. Tente novamente.' });
    });
  });

  server.on('upgrade', (request, socket, head) => {
    if (shuttingDown || request.url !== '/live' || !validOrigin(request, publicUrl)) return socket.destroy();
    try { runtime().upgrade(request, socket, head); } catch { socket.destroy(); }
  });
  server.on('close', () => { table?.close(); db.close(); });
  function close() {
    shuttingDown = true;
    platform.close();
    table?.close();
    return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  return { server, close };
}

if (require.main === module) {
  const log = (entry) => console.log(JSON.stringify({ time: new Date().toISOString(), ...entry }));
  let stage = 'configuration';
  const fatal = (error) => {
    log({ level: 'error', service: stage, event: 'startup_failed', code: error.code, message: stage === 'configuration' ? error.message : undefined });
    process.exitCode = 1;
  };
  try {
    const { data, host, port, publicUrl, production, proxyHops, multiplayer } = config();
    const mailer = createMailer({ ...process.env, LIMIAR_PUBLIC_URL: publicUrl });
    if (!mailer) log({ level: 'warn', service: 'mail', event: 'unconfigured' });
    stage = 'database';
    mkdirSync(data, { recursive: true });
    const app = createLimiarServer({ filename: path.join(data, 'mesa.sqlite'), log, mailer, publicUrl, proxyHops, multiplayer });
    stage = 'http';
    app.server.on('error', fatal);
    app.server.listen(port, host, () => log({ service: 'http', event: 'listening', production, host, port, publicUrl }));
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().catch(() => { process.exitCode = 1; }));
  } catch (error) { fatal(error); }
}

module.exports = { createLimiarServer };
