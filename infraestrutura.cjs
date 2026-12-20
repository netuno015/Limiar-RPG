'use strict';

const path = require('node:path');
const { isIP } = require('node:net');

function config(env = process.env) {
  const production = env.NODE_ENV === 'production' || Boolean(env.RENDER_EXTERNAL_URL);
  const port = env.PORT || env.LIMIAR_PORT || '4173';
  const host = env.LIMIAR_BIND || (production ? '0.0.0.0' : '127.0.0.1');
  const local = ['localhost', '127.0.0.1', '::1'];
  if (!/^\d+$/.test(port) || +port < 1 || +port > 65535) throw new Error('Porta inválida. Confira PORT ou LIMIAR_PORT.');
  if (!isIP(host) && host !== 'localhost') throw new Error('LIMIAR_BIND deve ser um IP ou localhost.');
  const external = production || !local.includes(host);
  const base = env.LIMIAR_PUBLIC_URL || env.RENDER_EXTERNAL_URL;
  if (external && !base) throw new Error('Configure LIMIAR_PUBLIC_URL com a origem HTTPS pública.');
  let publicUrl;
  if (base) {
    const url = URL.parse(base);
    const hostname = url?.hostname.replace(/\.+$/, '') || '';
    const loopback = ['localhost', '[::1]', '0.0.0.0', '[::]'].includes(hostname) ||
      /^127\./.test(hostname) || hostname.endsWith('.localhost') || /^\[::ffff:7f[\da-f]{2}:/.test(hostname);
    if (!url || url.username || url.password || url.href !== url.origin + '/' ||
        (url.protocol !== 'https:' && !(loopback && !external && url.protocol === 'http:')) ||
        (external && loopback) || hostname.endsWith('.github.io')) {
      throw new Error('LIMIAR_PUBLIC_URL deve apontar à raiz HTTPS do servidor Node, sem caminho ou credenciais.');
    }
    publicUrl = url.origin;
  }
  if (production && !path.isAbsolute(env.LIMIAR_DATA || '')) {
    throw new Error('Em produção, use LIMIAR_DATA absoluto no volume persistente.');
  }
  const data = path.resolve(env.LIMIAR_DATA || path.join(__dirname, '.limiar'));
  const multiplayer = env.LIMIAR_MULTIPLAYER ?? 'on';
  if (!['on', 'off'].includes(multiplayer)) throw new Error('LIMIAR_MULTIPLAYER deve ser on ou off.');
  const proxyHops = env.LIMIAR_PROXY_HOPS || '0';
  if (!/^[0-5]$/.test(proxyHops)) throw new Error('LIMIAR_PROXY_HOPS deve ser um inteiro de 0 a 5.');
  for (const [a, b] of [['RESEND_KEY', 'MAIL_FROM'], ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'], ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET']]) {
    const first = env['LIMIAR_' + a]?.trim();
    const second = env['LIMIAR_' + b]?.trim();
    if ((first || second) && !(first && second && publicUrl)) throw new Error(`Confira LIMIAR_${a}, LIMIAR_${b} e a origem pública.`);
  }
  return { production, multiplayer: multiplayer === 'on', host, port: Number(port), data, publicUrl, proxyHops: Number(proxyHops) };
}

// Só confiar nos saltos à direita adicionados pelos proxies que isolam o processo.
function clientIp(req, hops) {
  const chain = req.headers['x-forwarded-for'];
  const ip = hops && chain && chain.split(',').at(-hops)?.trim();
  return ip && isIP(ip) ? ip : req.socket.remoteAddress || 'local';
}

function validOrigin(req, publicUrl) {
  const { origin, host } = req.headers;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  if (!origin) return true;
  return publicUrl ? origin === publicUrl : origin === `http://${host}` || origin === `https://${host}`;
}

// A origem pública é validada por config(). Em desenvolvimento, só aceite
// o endereço local na porta real do servidor. Nunca publique um Host arbitrário.
function inviteOrigin(req, publicUrl) {
  if (publicUrl) return publicUrl;
  const { localPort, encrypted } = req.socket;
  const scheme = encrypted ? 'https' : 'http';
  const port = localPort === (encrypted ? 443 : 80) ? '' : ':' + localPort;
  const host = req.headers.host?.toLowerCase();
  if (!localPort || !['localhost', '127.0.0.1', '[::1]'].some(name => host === name + port)) {
    throw new Error('Configure LIMIAR_PUBLIC_URL para gerar convites externos.');
  }
  return scheme + '://' + host;
}

module.exports = { config, clientIp, validOrigin, inviteOrigin };
