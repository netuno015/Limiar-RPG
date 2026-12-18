'use strict';

// Sonda sem credenciais ou gravações no servidor de produção.
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { config } = require('../infraestrutura.cjs');

async function verify() {
  const { publicUrl } = config({ LIMIAR_PUBLIC_URL: process.env.LIMIAR_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL });
  assert.ok(publicUrl?.startsWith('https://'), 'Informe LIMIAR_PUBLIC_URL com o HTTPS do servidor Node.');
  async function get(path, code = 200) {
    const response = await fetch(publicUrl + path, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, code, `${path} retornou HTTP ${response.status}`);
    console.log(`${code} ${path}`);
    return response;
  }
  const home = await (await get('/')).text();
  assert.match(home, /<title>Limiar/i);
  assert.ok((await (await get('/health/live')).json()).live);
  const health = await (await get('/health/ready')).json();
  assert.equal(health.service, 'limiar');
  assert.equal(health.ready, true);
  console.log('Multiplayer opcional', health.multiplayer);
  const me = await (await get('/api/platform/auth/me')).json();
  assert.equal(me.user, null);
  assert.equal((await (await get('/api/platform/events', 401)).json()).code, 'SESSION_EXPIRED');
  if (process.argv.includes('--mesa')) {
    assert.ok(['ok', 'idle'].includes(health.multiplayer));
    await new Promise((resolve, reject) => {
      const socket = new WebSocket(publicUrl.replace('https:', 'wss:') + '/live');
      const timer = setTimeout(() => { socket.close(); reject(new Error('Sem resposta em /live.')); }, 12000);
      socket.onopen = () => socket.send('{}');
      socket.onclose = ({ code }) => {
        clearTimeout(timer);
        if (code === 4003) resolve();
        else reject(new Error(`Fechamento inesperado de /live (${code}).`));
      };
      socket.onerror = () => { clearTimeout(timer); reject(new Error('Falha no WebSocket seguro.')); };
    });
    console.log('WSS respondeu e rejeitou a conexão sem credenciais.');
  }
  assert.ok(me.mail && ['configured', 'ok'].includes(health.mail), 'Verifique a configuração e a entrega de e-mail.');
  console.log('A sonda passou. Confirme a entrega de e-mail e o acesso com duas contas.');
  if (process.argv.includes('--ativar-pages')) {
    const file = join(__dirname, '../assent/publicacao.js');
    const source = readFileSync(file, 'utf8');
    const setting = /const destino = '[^']*';/;
    assert.match(source, setting);
    writeFileSync(file, source.replace(setting, () => `const destino = '${publicUrl}';`));
    console.log('Destino validado. Publique a alteração de assent/publicacao.js no GitHub Pages.');
  }
}

verify().catch((error) => { console.error(error.message); process.exitCode = 1; });
