'use strict';

const { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { validOrigin } = require('./infraestrutura.cjs');
const derive = promisify(scrypt);
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DAY = 86400000;
const newToken = () => randomBytes(32).toString('base64url');
const digest = (value) => createHash('sha256').update(value).digest('hex');

function profileView({ id, name, avatar, email }) { return { id, name, avatar, email }; }

function createAccounts({ db, transaction, ApiError, json, bodyOf, rateLimit, mailer, publicUrl, report, env = process.env, now = Date.now }) {
  // Sessões anteriores à migração conservam o vencimento original.
  if (!db.prepare("PRAGMA table_info(account_sessions)").all().some((column) => column.name === 'absolute_expiry')) {
    db.exec('ALTER TABLE account_sessions ADD COLUMN absolute_expiry INTEGER');
  }
  if (!db.prepare("PRAGMA table_info(account_sessions)").all().some((column) => column.name === 'remember')) {
    db.exec('ALTER TABLE account_sessions ADD COLUMN remember INTEGER NOT NULL DEFAULT 0');
  }
  const findByEmail = db.prepare('SELECT * FROM profiles WHERE email = ?');
  const findById = db.prepare('SELECT * FROM profiles WHERE id = ?');
  const accountSession = db.prepare(`SELECT p.*, s.expires_at, s.absolute_expiry, s.remember FROM account_sessions s JOIN profiles p ON p.id = s.profile_id
    WHERE s.key_hash = ? AND s.expires_at > ? AND p.verified_at IS NOT NULL`);
  const cookieName = 'limiar_session';
  const generic = { message: 'Se houver uma solicitação válida, enviaremos um link ao e-mail informado.' };
  const providers = {
    google: { id: env.LIMIAR_GOOGLE_CLIENT_ID, secret: env.LIMIAR_GOOGLE_CLIENT_SECRET, login: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', info: 'https://openidconnect.googleapis.com/v1/userinfo', scope: 'openid email profile', pkce: true },
    discord: { id: env.LIMIAR_DISCORD_CLIENT_ID, secret: env.LIMIAR_DISCORD_CLIENT_SECRET, login: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token', info: 'https://discord.com/api/v10/users/@me', scope: 'identify email' },
  };
  const configured = Object.keys(providers).filter((key) => publicUrl && providers[key].id && providers[key].secret);

  function fail(status, message) { throw new ApiError(status, message); }
  function email(value) {
    const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (normalized.length > 254 || !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(normalized)) fail(422, 'Informe um e-mail válido.');
    return normalized;
  }
  function password(value) {
    if (typeof value !== 'string' || value.length < 12 || value.length > 128) fail(422, 'Use uma senha de 12 a 128 caracteres.');
    return value;
  }
  function name(value) {
    const clean = typeof value === 'string' ? value.trim() : '';
    if (clean.length < 2 || clean.length > 80) fail(422, 'O nome precisa ter de 2 a 80 caracteres.');
    return clean;
  }
  async function hashPassword(value, salt = randomBytes(16).toString('hex')) {
    const hash = await derive(value, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 });
    return `${salt}:${hash.toString('hex')}`;
  }
  async function matchPassword(value, stored) {
    const compare = stored || `${'0'.repeat(32)}:${'0'.repeat(128)}`;
    const [salt, wanted] = compare.split(':');
    const [, candidate] = (await hashPassword(value, salt)).split(':');
    return timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(wanted, 'hex')) && Boolean(stored);
  }
  const rawCookie = (req) => req.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  function get(req, required = true) {
    const token = rawCookie(req);
    const user = TOKEN.test(token || '') ? accountSession.get(digest(token), now()) : null;
    if (!user && required) throw new ApiError(401, 'Sua sessão expirou. Entre novamente.', 'SESSION_EXPIRED');
    return user || null;
  }
  function sameOrigin(req) {
    if (!validOrigin(req, publicUrl)) fail(403, 'Origem da solicitação inválida.');
  }
  function setCookie(req, res, token, ttl) {
    const secure = req.socket.encrypted || publicUrl?.startsWith('https:');
    res.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}${ttl === null ? '' : `; Max-Age=${ttl}`}`);
  }
  function startSession(req, res, user, remember) {
    const token = newToken();
    const ttl = remember ? 30 * DAY : DAY;
    db.prepare('DELETE FROM account_sessions WHERE expires_at <= ?').run(now());
    db.prepare('INSERT INTO account_sessions (key_hash,profile_id,expires_at,absolute_expiry,remember) VALUES (?,?,?,?,?)')
      .run(digest(token), user.id, now() + ttl, now() + (remember ? 90 : 7) * DAY, Number(remember));
    setCookie(req, res, token, remember ? ttl / 1000 : null);
  }
  function renew(req, res, user) {
    if (!user.absolute_expiry) return;
    const stamp = now();
    const remember = Boolean(user.remember);
    const ttl = (remember ? 30 : 1) * DAY;
    const expiry = Math.min(stamp + ttl, user.absolute_expiry);
    if (expiry <= user.expires_at || (expiry - user.expires_at < ttl / 4 && expiry !== user.absolute_expiry)) return;
    const token = rawCookie(req);
    const result = db.prepare('UPDATE account_sessions SET expires_at=? WHERE key_hash=? AND expires_at=? AND expires_at>?')
      .run(expiry, digest(token), user.expires_at, stamp);
    if (result.changes) setCookie(req, res, token, remember ? Math.floor((expiry - stamp) / 1000) : null);
  }
  function checkMailer() { if (!mailer) fail(503, 'O envio de e-mail precisa ser configurado no servidor.'); }
  async function issue(user, purpose) {
    const token = newToken();
    const key = digest(token);
    const sent = transaction(() => {
      const previous = db.prepare('SELECT issued_at FROM account_links WHERE profile_id = ? AND purpose = ?').get(user.id, purpose);
      if (previous && now() - previous.issued_at < 60000) return false;
      db.prepare(`INSERT INTO account_links (profile_id,purpose,key_hash,issued_at,expires_at) VALUES (?,?,?,?,?)
        ON CONFLICT(profile_id,purpose) DO UPDATE SET key_hash=excluded.key_hash,issued_at=excluded.issued_at,expires_at=excluded.expires_at`)
        .run(user.id, purpose, key, now(), now() + (purpose === 'confirm' ? DAY : 30 * 60000));
      return true;
    });
    if (!sent) return;
    try { await mailer({ to: user.email, purpose, token }); report('mail', true); }
    catch {
      report('mail', false);
      db.prepare('DELETE FROM account_links WHERE key_hash = ?').run(key);
      // Respostas públicas devem permanecer iguais para endereços cadastrados e desconhecidos.
    }
  }
  function link(token, purpose) {
    if (!TOKEN.test(token || '')) fail(422, 'O link é inválido ou expirou.');
    const row = db.prepare('SELECT * FROM account_links WHERE key_hash = ? AND purpose = ? AND expires_at > ?').get(digest(token), purpose, now());
    if (!row) fail(422, 'O link é inválido ou expirou.');
    return row;
  }

  async function oauth(req, res, path) {
    const [, provider, step] = path.match(/^oauth\/(google|discord)\/(start|callback)$/) || [];
    if (!configured.includes(provider)) fail(404, 'Provedor de login indisponível.');
    rateLimit(`oauth:${req.clientIp}`, 12);
    const settings = providers[provider];
    const requestUrl = new URL(req.url, publicUrl);
    const redirect = new URL(`/api/platform/auth/oauth/${provider}/callback`, publicUrl).href;
    const secure = publicUrl.startsWith('https:') ? '; Secure' : '';
    const send = (target) => { res.writeHead(302, { Location: target, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); res.end(); };
    if (step === 'start') {
      if (requestUrl.searchParams.get('terms') !== 'yes') fail(422, 'Confirme os termos antes de continuar.');
      const nonce = newToken();
      const verifier = newToken();
      db.prepare('DELETE FROM oauth_attempts WHERE expires_at <= ?').run(now());
      db.prepare('INSERT INTO oauth_attempts(key_hash,provider,verifier,expires_at) VALUES(?,?,?,?)').run(digest(nonce), provider, verifier, now() + 600000);
      res.setHeader('Set-Cookie', `limiar_oauth=${nonce}; Path=/api/platform/auth/oauth; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
      const target = new URL(settings.login);
      target.search = new URLSearchParams({ client_id: settings.id, redirect_uri: redirect, scope: settings.scope, response_type: 'code', state: nonce });
      if (settings.pkce) { target.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url')); target.searchParams.set('code_challenge_method', 'S256'); }
      return send(target.href);
    }
    const state = requestUrl.searchParams.get('state');
    const code = requestUrl.searchParams.get('code');
    const pending = req.headers.cookie?.match(/(?:^|;\s*)limiar_oauth=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
    if (!state || state !== pending || !code || code.length > 4096) return send('/#oauth-erro');
    const attempt = transaction(() => {
      const record = db.prepare('SELECT * FROM oauth_attempts WHERE key_hash=? AND provider=? AND expires_at>?').get(digest(state), provider, now());
      if (record) db.prepare('DELETE FROM oauth_attempts WHERE key_hash=?').run(digest(state));
      return record;
    });
    if (!attempt) return send('/#oauth-erro');
    try {
      const fields = new URLSearchParams({ client_id: settings.id, client_secret: settings.secret, redirect_uri: redirect, code, grant_type: 'authorization_code' });
      if (settings.pkce) fields.set('code_verifier', attempt.verifier);
      const exchange = await fetch(settings.token, { method: 'POST', body: fields, signal: AbortSignal.timeout(8000) });
      if (!exchange.ok) return send('/#oauth-erro');
      const { access_token: token } = await exchange.json();
      if (typeof token !== 'string' || token.length > 5000) return send('/#oauth-erro');
      const response = await fetch(settings.info, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
      if (!response.ok) return send('/#oauth-erro');
      const profile = await response.json();
      const subject = provider === 'google' ? profile.sub : profile.id;
      if (typeof subject !== 'string' || subject.length > 160 || (provider === 'google' ? profile.email_verified !== true : profile.verified !== true)) return send('/#oauth-erro');
      const address = email(profile.email);
      const existing = get(req, false);
      const user = transaction(() => {
        const identity = db.prepare('SELECT profile_id FROM oauth_identities WHERE provider=? AND subject=?').get(provider, subject);
        if (identity) return findById.get(identity.profile_id);
        let account = findByEmail.get(address);
        if (account?.verified_at && account.id !== existing?.id) return null;
        const id = account?.id || randomUUID();
        if (!account) db.prepare('INSERT INTO profiles(id,name,email,password,verified_at,accepted_at) VALUES(?,?,?,?,?,?)')
          .run(id, String(profile.name || profile.global_name || profile.username || 'Jogador').slice(0, 80), address, '', now(), now());
        else if (!account.verified_at) db.prepare("UPDATE profiles SET verified_at=?,password='' WHERE id=?").run(now(), id);
        db.prepare('DELETE FROM account_links WHERE profile_id=?').run(id);
        db.prepare('INSERT INTO oauth_identities(provider,subject,profile_id) VALUES(?,?,?)').run(provider, subject, id);
        return findById.get(id);
      });
      if (!user) return send('/#oauth-vinculo');
      startSession(req, res, user, false);
      return send('/#oauth-perfil');
    } catch { return send('/#oauth-erro'); }
  }

  async function route(req, res, path) {
    if (req.method === 'GET' && path === 'me') {
      const user = get(req, false);
      return json(res, 200, { user: user ? profileView(user) : null, mail: Boolean(mailer), providers: configured });
    }
    if (req.method === 'GET' && path.startsWith('oauth/')) return oauth(req, res, path);
    if (req.method !== 'POST') fail(404, 'Rota de conta inexistente.');
    sameOrigin(req);
    rateLimit(`account:${req.clientIp}`, 25);
    const body = await bodyOf(req);
    if (path === 'renew') {
      const user = get(req);
      renew(req, res, user);
      return json(res, 200, { user: profileView(user) });
    }
    if (path === 'register') {
      const addr = email(body.email);
      const display = name(body.name);
      const secret = password(body.password);
      if (body.confirm !== secret || body.accept !== true) fail(422, 'Confira a confirmação da senha e aceite os termos e a política de privacidade.');
      rateLimit(`account:register:${digest(addr)}`, 4);
      checkMailer();
      const encoded = await hashPassword(secret);
      // Não substitui a senha de um cadastro pendente durante um novo envio.
      db.prepare('INSERT OR IGNORE INTO profiles(id,name,email,password,accepted_at) VALUES(?,?,?,?,?)').run(randomUUID(), display, addr, encoded, now());
      const user = findByEmail.get(addr);
      if (!user.verified_at) await issue(user, 'confirm');
      return json(res, 202, generic);
    }
    if (path === 'resend' || path === 'forgot') {
      const addr = email(body.email);
      rateLimit(`account:mail:${digest(addr)}`, 4);
      checkMailer();
      const user = findByEmail.get(addr);
      if (user && (path === 'resend' ? !user.verified_at : user.verified_at)) await issue(user, path === 'resend' ? 'confirm' : 'reset');
      return json(res, 202, generic);
    }
    if (path === 'confirm') {
      const secret = password(body.password);
      if (body.confirm !== secret) fail(422, 'As senhas precisam ser iguais.');
      link(body.token, 'confirm');
      // Quem comprova o acesso ao e-mail escolhe a senha ativa da conta.
      const encoded = await hashPassword(secret);
      transaction(() => {
        const row = link(body.token, 'confirm');
        db.prepare('UPDATE profiles SET verified_at = ?, password = ? WHERE id = ?').run(now(), encoded, row.profile_id);
        db.prepare('DELETE FROM account_links WHERE key_hash = ?').run(row.key_hash);
      });
      return json(res, 200, { message: 'E-mail confirmado. Você já pode entrar.' });
    }
    if (path === 'reset') {
      const secret = password(body.password);
      if (body.confirm !== secret) fail(422, 'As senhas precisam ser iguais.');
      link(body.token, 'reset');
      const encoded = await hashPassword(secret);
      transaction(() => {
        const row = link(body.token, 'reset');
        db.prepare('UPDATE profiles SET password = ? WHERE id = ?').run(encoded, row.profile_id);
        db.prepare('DELETE FROM account_links WHERE key_hash = ?').run(row.key_hash);
        db.prepare('DELETE FROM account_sessions WHERE profile_id = ?').run(row.profile_id);
      });
      return json(res, 200, { message: 'Senha alterada. Entre novamente.' });
    }
    if (path === 'login') {
      const addr = email(body.email);
      rateLimit(`account:login:${digest(addr)}`, 8);
      const user = findByEmail.get(addr);
      const secret = typeof body.password === 'string' && body.password.length <= 128 ? body.password : '';
      const valid = await matchPassword(secret, user?.password);
      if (!valid) fail(401, 'E-mail ou senha incorretos.');
      if (!user?.verified_at) fail(401, 'Confirme seu e-mail antes de entrar.');
      // Uma recuperação ocorrida enquanto o hash era calculado invalida a senha anterior.
      if (findById.get(user.id)?.password !== user.password) fail(401, 'E-mail ou senha incorretos.');
      startSession(req, res, user, body.remember === true);
      return json(res, 200, { user: profileView(user) });
    }
    if (path === 'logout' || path === 'logout-all') {
      const token = rawCookie(req);
      if (path === 'logout-all') db.prepare('DELETE FROM account_sessions WHERE profile_id = ?').run(get(req).id);
      else if (TOKEN.test(token || '')) db.prepare('DELETE FROM account_sessions WHERE key_hash = ?').run(digest(token));
      setCookie(req, res, '', 0);
      return json(res, 200, { user: null });
    }
    fail(404, 'Rota de conta inexistente.');
  }
  return { route, get, sameOrigin, renew };
}

module.exports = { createAccounts, newToken, digest, TOKEN, profileView };
