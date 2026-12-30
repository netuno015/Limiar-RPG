const visualPath = require('./visual-temp.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const { chromium } = require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
const { createLimiarServer } = require('../server.cjs');

const site = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const launchOptions = process.env.LIMIAR_BROWSER ? { executablePath: process.env.LIMIAR_BROWSER } : {};

test('exclusão local confirma o nome, preserva as outras fichas e não ressuscita dados de outra aba', async t => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 360, height: 790 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const initial = { active: 'local-1', profile: 'Investigadora', characters: [
    { id: 'local-1', identity: { name: 'Ana' }, notes: 'Pista' },
    { id: 'local-2', identity: { name: 'Nina <B>' } },
  ], history: [{ context: 'local-2', total: 12 }, { context: 'local-1', total: 9 }] };
  await page.goto(site);
  await page.evaluate(data => localStorage.setItem('limiar-rpg-v1', JSON.stringify(data)), initial);
  await page.reload();
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('limiar-rpg-v1')));
  const button = name => page.getByRole('button', { name, exact: true });
  const list = () => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Agentes' }).click();
  const ask = async name => {
    await button('Gerenciar ' + name).click();
    await button('Excluir agente').click();
    await page.getByText(`Tem certeza de que deseja excluir o agente “${name}”? Todos os dados dessa ficha serão perdidos permanentemente.`).waitFor();
  };
  await list();
  await ask('Nina <B>');
  await button('Cancelar').click();
  assert.deepEqual((await read()).characters.map(c => c.id), ['local-1','local-2']);
  await ask('Nina <B>');
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'limiar-rpg-v1') throw new DOMException('Sem espaço', 'QuotaExceededError');
      return write.call(this,key,value);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = write; };
  });
  await button('Excluir permanentemente').click();
  await page.getByText(/Falha ao excluir/).waitFor();
  assert.equal((await read()).characters.length,2);
  await page.evaluate(() => window.restoreStorage());
  await button('Excluir permanentemente').click();
  assert.equal(await button('Gerenciar Nina <B>').count(),0);
  const saved = await read();
  assert.equal(saved.active, 'local-1');
  assert.equal(saved.characters[0].notes, 'Pista');
  assert.equal(saved.characters.length,1);
  assert.equal(saved.history.length,1);
  await page.reload();
  await list();
  await ask('Ana');
  const latest = {...saved,profile:'Outra aba'};
  await page.evaluate(data => localStorage.setItem('limiar-rpg-v1',JSON.stringify(data)),latest);
  await button('Excluir permanentemente').click();
  await page.getByText(/As fichas locais mudaram/).waitFor();
  assert.deepEqual(await read(),latest);
  await page.reload();
  await list();
  await ask('Ana');
  await button('Excluir permanentemente').click();
  await button('Gerenciar Ficha de exemplo').waitFor();
  assert.equal((await read()).characters.length,0);
  assert.deepEqual(errors, []);
});

// Os cenários com gastos maiores de PD e progressão usam uma ficha já salva.
async function savedLevelFour(page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('limiar-rpg-v1')) return;
    const agent = {
      id: 'ficha-de-exemplo',
      identity: { name: 'Ficha de exemplo', class: 'Ocultista' },
      attributes: { AGI: 2, FOR: 1, INT: 4, PRE: 2, VIG: 2 },
      progress: { level: 4, pd: 4, m: 9, q: 6 },
      skills: { ocultismo: { training: 5, others: 2 }, reflexos: { training: 5, others: 0 } },
    };
    localStorage.setItem('limiar-rpg-v1', JSON.stringify({ characters: [agent], active: agent.id }));
  });
}

const isRealtime = (url) => /\/(?:mesa\.js|live|events|presence|mesa|connection|rolls|combat|actions|revelations|presence-threat|tables|sheets|session)(?:\/|\?|$)/.test(new URL(url).pathname) && !url.includes('/campanhas/');

test('login com eventos fora do ar, ressincronização de Vida e PD e repetição segura de rolagem', async () => {
  const deliveries = [];
  const app = createLimiarServer({ mailer: async (mail) => deliveries.push(mail) });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  const api = origin + '/api/platform/';
  const password = 'credencial local de teste';
  let browser;
  try {
    browser = await chromium.launch(launchOptions);
    const player = await (await browser.newContext()).newPage();
    const master = await browser.newPage();
    const errors = [];
    for (const page of [player, master]) {
      page.setDefaultTimeout(9000);
      page.on('pageerror', (error) => errors.push(error.message));
    }
    async function send(page, route, data, method = 'POST') {
      const response = await page.request.fetch(api + route, { data, method });
      assert.ok(response.ok(), `${route} HTTP ${response.status()}`);
      return response.json();
    }
    for (const [page, name] of [[master, 'Mestre'], [player, 'Agente']]) {
      const email = name + '@exemplo.test';
      await send(page, 'auth/register', { name, password, confirm: password, email, accept: true });
      await send(page, 'auth/confirm', { token: deliveries.at(-1).token, password, confirm: password });
    }
    await send(master, 'auth/login', { email: 'mestre@exemplo.test', password });
    const campaign = await send(master, 'campaigns', { name: 'Ensaio de recuperação' });
    const prefix = `campaigns/${campaign.id}`;
    const invitation = await send(master, prefix + '/invites', { hours: 1, uses: 1 });
    const liveTraffic = [];
    player.on('request', (request) => { if (isRealtime(request.url())) liveTraffic.push(request.url()); });
    await player.route('**/api/platform/events*', (route) => route.abort());
    await player.goto(origin);
    await player.getByRole('button', { name: 'Perfil', exact: true }).click();
    await player.getByLabel('E-mail', { exact: true }).fill('agente@exemplo.test');
    await player.getByLabel('Senha', { exact: true }).fill(password);
    await player.getByRole('button', { name: 'Entrar', exact: true }).click();
    await player.getByRole('heading', { name: 'Agente', exact: true }).waitFor();
    assert.deepEqual(liveTraffic, []);
    await send(player, 'invites/' + invitation.token, {});
    const agent = await send(player, 'characters', { data: { identity: { name: 'Agente em missão', class: 'Combatente', origin: 'Investigação' }, attributes: { VIG: 2, PRE: 2 } } });
    await send(player, prefix + '/link', { characterId: agent.id });
    const campaignUrl = `${origin}/campanhas/${campaign.id}/agentes`;
    await master.goto(campaignUrl);
    await master.getByRole('button', { name: 'Iniciar mesa' }).click();
    await master.getByRole('button', { name: 'Abrir encontro' }).click();
    const values = async () => {
      const content = await master.locator('#master-content').innerText();
      const match = /Vida (\d+)\/\d+ · Determinação (\d+)\//.exec(content);
      return match?.slice(1).map(Number) || [];
    };
    await master.locator('#master-content').getByText(/Vida \d+\//).waitFor();
    await player.goto(campaignUrl);
    await player.getByRole('button', { name: 'Acessar minha ficha' }).waitFor();
    assert.deepEqual(liveTraffic, []);
    await player.getByRole('button', { name: 'Entrar na mesa' }).click();
    await player.getByRole('heading', { name: 'Mesa virtual temporariamente indisponível' }).waitFor();
    await player.unroute('**/api/platform/events*');
    await player.getByRole('button', { name: 'Tentar novamente' }).click();
    await player.getByRole('button', { name: 'Jogar com Agente em missão' }).click();
    await player.locator('[data-state=connected]').waitFor();
    await player.locator('#dice-expression').waitFor();
    const [life, pd] = await values();
    assert.ok(life > 0 && pd > 0);
    const combatKeys = [];
    await player.route('**/characters/*/combat', async (route) => {
      combatKeys.push(route.request().headers()['idempotency-key']);
      if (combatKeys.length === 1) {
        const response = await route.fetch();
        assert.ok(response.ok());
        await route.abort();
      } else await route.continue();
    });
    await player.context().setOffline(true);
    await player.locator('[data-state=offline]').waitFor();
    await player.locator('[data-value="hp:-1"]').click();
    await player.locator('[data-value="determination:-1"]').click();
    await player.getByText(/2 alterações aguardando/).waitFor();
    await player.context().setOffline(false);
    await player.locator('[data-state=connected]').waitFor();
    await master.waitForFunction(([hp, pd]) => {
      const text = document.querySelector('#master-content').innerText;
      return text.includes('Vida ' + (hp - 1) + '/') && text.includes('Determinação ' + (pd - 1) + '/');
    }, [life, pd]);
    assert.equal(combatKeys[0], combatKeys[1]);
    assert.notEqual(combatKeys[1], combatKeys[2]);
    const rollKeys = [];
    await player.route('**/characters/*/rolls', async (route) => {
      rollKeys.push(route.request().headers()['idempotency-key']);
      if (rollKeys.length === 1) { await route.fetch(); await route.abort(); }
      else await route.continue();
    });
    await player.locator('#dice-expression').fill('1d20');
    const rolled = player.waitForResponse((response) => response.url().endsWith('/rolls') && response.ok());
    await player.locator('#dice-form button[type=submit]').click();
    await rolled;
    assert.equal(rollKeys.length, 2);
    assert.equal(rollKeys[0], rollKeys[1]);
    const board = await (await master.request.get(api + prefix + '/mesa')).json();
    assert.equal(board.rolls.length, 1);
    assert.deepEqual(await values(), [life - 1, pd - 1]);
    await player.getByRole('button', { name: 'Voltar à campanha' }).click();
    await player.getByRole('button', { name: 'Acessar minha ficha' }).waitFor();
    assert.equal(await player.locator('.connection-indicator').count(), 0);
    liveTraffic.length = 0;
    await player.getByRole('button', { name: 'Acessar minha ficha' }).click();
    await player.locator('#dice-expression').fill('1d10');
    await player.locator('#dice-form button[type=submit]').click();
    await player.locator('#history-content .roll-result').first().waitFor();
    await player.goto(campaignUrl.replace('/agentes', '/mesa'));
    await player.getByRole('button', { name: 'Entrar na mesa' }).waitFor();
    await player.reload();
    await player.getByRole('button', { name: 'Entrar na mesa' }).waitFor();
    assert.deepEqual(liveTraffic, []);
    assert.equal(await player.locator('.connection-indicator').count(), 0);
    const sibling = await player.context().newPage();
    await sibling.goto(origin + '/campanhas');
    await sibling.getByRole('heading', { name: 'Ensaio de recuperação' }).waitFor();
    await player.getByRole('button', { name: 'Perfil', exact: true }).click();
    await player.getByRole('button', { name: 'Sair', exact: true }).click();
    await sibling.getByText(/Sua sessão expirou/).waitFor({ timeout: 5000 });
    assert.equal((await player.request.get(api + 'characters')).status(), 401);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
});

test('WebSocket recupera a mesa após reinício com alteração pendente', async () => {
  const { mkdtempSync, rmSync } = require('node:fs');
  const directory = mkdtempSync(path.join(require('node:os').tmpdir(), 'limiar-ws-'));
  const filename = path.join(directory, 'mesa.sqlite');
  let app, browser;
  try {
    app = createLimiarServer({ filename });
    app.server.listen(0, '127.0.0.1');
    await once(app.server, 'listening');
    const { port } = app.server.address();
    const origin = `http://127.0.0.1:${port}`;
    browser = await chromium.launch(launchOptions);
    const player = await browser.newPage();
    const gm = await browser.newPage();
    gm.setDefaultTimeout(10000);
    player.setDefaultTimeout(10000);
    await player.goto(origin);
    await player.getByRole('button', { name: 'Mesa ao vivo', exact: true }).click();
    await player.getByLabel('Nome da mesa').fill('Retorno');
    await player.getByRole('button', { name: 'Criar mesa', exact: true }).click();
    await gm.goto(await player.getByLabel('Link do mestre · acesso de leitura').inputValue());
    await gm.getByText(/Vida 13\/13/).waitFor();
    await player.getByRole('button', { name: 'Fechar', exact: true }).click();
    await player.locator('[data-state=connected]').waitFor();
    await app.close();
    app = undefined;
    await player.locator('[data-state=retrying]').waitFor();
    await player.locator('[data-value="hp:-1"]').click();
    await player.getByText(/1 alteração aguardando/).waitFor();
    app = createLimiarServer({ filename });
    app.server.listen(port, '127.0.0.1');
    await once(app.server, 'listening');
    await player.locator('[data-state=connected]').waitFor({ timeout: 15000 });
    await gm.getByText(/Vida 12\/13/).waitFor();
    const health = await (await gm.request.get(origin + '/health')).json();
    assert.equal(health.connections.websocket, 2);
  } finally {
    await browser?.close();
    await app?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('cria, recarrega e usa uma ameaça colossal pelo celular', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    const library = () => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Ameaças', exact: true }).click();
    const section = (name) => page.getByRole('navigation', { name: 'Seções da ameaça' }).getByRole('button', { name, exact: true }).click();
    await library();
    await page.getByRole('button', { name: 'Criar ameaça' }).click();
    await page.getByRole('textbox', { name: 'Nome da ameaça' }).fill('Guardião colossal');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOoclu0CgAErQINCZGf3wAAAABJRU5ErkJggg==', 'base64');
    await page.getByLabel('Imagem da criatura', { exact: true }).setInputFiles({ name: 'criatura.png', mimeType: 'image/png', buffer: png });
    await page.getByRole('button', { name: 'Usar imagem' }).click();
    await section('Classificação');
    await page.getByRole('dialog').getByRole('combobox', { name: 'Tamanho', exact: true }).selectOption('6');
    await page.getByRole('combobox', { name: 'Elemento', exact: true }).selectOption('energia');
    await page.getByLabel('Valor de Desafio (VD)', { exact: true }).fill('500');
    await section('Recursos');
    await page.getByLabel('Vida máxima', { exact: true }).fill('5000');
    await page.getByLabel('Vida atual', { exact: true }).fill('5000');
    await section('Perícias');
    const fight = page.locator('.config-details').filter({ has: page.locator('summary').getByText(/^Luta ·/) });
    await fight.locator('summary').click();
    await fight.getByLabel('Treinamento', { exact: true }).fill('30');
    await section('Presença perturbadora');
    await page.getByRole('checkbox', { name: 'Presença perturbadora ativa' }).check();
    await page.getByLabel('NEX imune (%)', { exact: true }).fill('65');
    await page.getByRole('button', { name: 'Salvar ameaça', exact: true }).click();
    const inspector = page.getByRole('dialog', { name: 'Guardião colossal', exact: true });
    await inspector.waitFor();
    await inspector.getByText('5.000 / 5.000', { exact: true }).waitFor();
    assert.equal(await inspector.getByText('+30', { exact: true }).getAttribute('data-modifier'), 'superior');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await inspector.getByRole('button', { name: 'Receber dano', exact: true }).click();
    await page.getByLabel('Quantidade', { exact: true }).fill('5100');
    await page.getByRole('button', { name: 'Conferir cálculo' }).click();
    await page.getByRole('button', { name: 'Aplicar dano', exact: true }).click();
    await inspector.getByText('Derrotado', { exact: true }).waitFor();
    await inspector.getByRole('button', { name: 'Desfazer alteração', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await inspector.getByText('Saudável', { exact: true }).waitFor();
    await page.reload(); await library();
    const card = page.locator('.creature-card').filter({ hasText: 'Guardião colossal' });
    await card.getByRole('heading', { name: 'Guardião colossal' }).waitFor();
    await card.getByAltText('Imagem de Guardião colossal').waitFor();
    await card.getByRole('button', { name: 'Duplicar', exact: true }).click();
    await page.getByRole('dialog', { name: 'Guardião colossal (cópia)' }).waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('personaliza a ficha ao vivo, compacta wallpapers 1080p e 4K e só guarda ao confirmar', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    const open = () => page.getByRole('button', { name: 'Personalização', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Personalização' });
    const tab = (name) => editor.getByRole('tab', { name, exact: true }).click();
    await open();
    await tab('Cores');
    const primary = editor.getByLabel('Cor — Principal', { exact: true });
    await primary.fill('rgb(180 50 220)');
    await primary.press('Tab');
    assert.equal(await page.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--accent').trim()), '#B432DC');
    await editor.getByRole('button', { name: 'Desfazer alterações', exact: true }).click();
    assert.notEqual(await primary.inputValue(), '#B432DC');
    await editor.getByRole('button', { name: 'Refazer', exact: true }).click();
    assert.equal(await primary.inputValue(), '#B432DC');

    await tab('Wallpaper');
    for (const [width, height] of [[1920, 1080], [3840, 2160]]) {
      const data = await page.evaluate(([w, h]) => {
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, w, h); gradient.addColorStop(0, '#401850'); gradient.addColorStop(1, '#0a2437');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h); return canvas.toDataURL('image/png').split(',')[1];
      }, [width, height]);
      await editor.getByLabel(/Escolher wallpaper/).setInputFiles({ name: 'wallpaper.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
      await editor.getByText(new RegExp(`${width} × ${height} → 1920 × 1080`)).waitFor();
    }
    await editor.getByRole('button', { name: 'Usar recorte 16:9' }).click();
    await editor.getByText('Wallpaper preparado em 1920 × 1080.').waitFor();
    await tab('Transparência');
    const opacity = editor.getByRole('slider', { name: 'Fundo dos cards', exact: true });
    await opacity.fill('23');
    const panel = page.locator('.skills-panel');
    assert.equal(await panel.evaluate((node) => getComputedStyle(node).opacity), '1');
    assert.match(await panel.evaluate((node) => getComputedStyle(node).backgroundColor), /0\.23/);
    await editor.getByRole('button', { name: 'Salvar personalização', exact: true }).click();
    await editor.waitFor({ state: 'hidden' });
    await page.reload();
    assert.equal(await page.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--accent').trim()), '#B432DC');
    assert.equal(await page.locator('body > .theme-wallpaper').isVisible(), true);
    await open();
    await editor.getByRole('button', { name: 'Restaurar padrão', exact: true }).click();
    assert.equal(await page.locator('body > .theme-wallpaper').isVisible(), false);
    await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
    assert.equal(await page.locator('body > .theme-wallpaper').isVisible(), true);
    await open();
    await editor.getByRole('button', { name: 'Restaurar padrão', exact: true }).click();
    await editor.getByRole('button', { name: 'Salvar personalização', exact: true }).click();
    await editor.waitFor({ state: 'hidden' });
    await page.reload();
    assert.equal(await page.locator('body > .theme-wallpaper').isVisible(), false);
    assert.equal(await page.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--accent').trim()), '#A78BFA');
    assert.deepEqual(errors, []);

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mobile.goto(site);
    await mobile.getByRole('button', { name: 'Personalização', exact: true }).click();
    await mobile.getByRole('dialog', { name: 'Personalização' }).waitFor();
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
    const bounds = await mobile.getByRole('dialog', { name: 'Personalização' }).boundingBox();
    assert.ok(bounds.width <= 390 && bounds.height <= 844);
    if (process.env.LIMIAR_APPEARANCE_PREVIEW) await page.screenshot({ path:visualPath(process.env.LIMIAR_APPEARANCE_PREVIEW)});
  } finally { await browser.close(); }
});

test('atualiza a carga por Força e apresenta dois danos com graduações independentes dos bônus', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5500);
    await page.goto(site);
    const save = () => page.getByRole('button', { name: 'Salvar', exact: true }).click();
    const strength = async (value) => {
      await page.getByRole('button', { name: 'Editar atributos' }).click();
      await page.getByRole('spinbutton', { name: /Força/ }).fill(value);
      await save();
    };
    await page.getByRole('tab', { name: 'Inventário' }).click();
    await strength('2');
    await page.getByText(/Carga 0 \/ 10/).waitFor();
    await strength('4');
    await page.getByText(/Carga 0 \/ 20/).waitFor();
    await page.getByRole('button', { name: 'Novo item' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Equipamento pesado');
    await page.getByLabel('Carga por unidade').fill('15');
    await save();
    await page.getByText('Moderada', { exact: true }).waitFor();
    await strength('2');
    await page.getByText(/Excede o limite em 5 espaços/).waitFor();
    await page.getByRole('heading', { name: 'Equipamento pesado' }).waitFor();

    for (const [rank, label, color] of [['5', 'Treinado', '34, 197, 94'], ['10', 'Veterano', '59, 130, 246'], ['15', 'Expert', '249, 115, 22']]) {
      const training = page.getByLabel('Treino de Luta', { exact: true });
      await training.selectOption(rank); await training.press('Tab');
      const others = page.getByLabel('Outros bônus de Luta', { exact: true });
      await others.fill('2'); await others.press('Tab');
      const row = page.locator('[data-skill-row="luta"]');
      await row.getByText(label, { exact: true }).waitFor();
      assert.equal(await row.getAttribute('data-rank'), rank);
      assert.equal(await row.locator('[data-bonus]').textContent(), `+${Number(rank) + 2}`);
      await page.waitForFunction((expected) => getComputedStyle(document.querySelector('[data-skill-row="luta"] [data-grade]')).color === expected, `rgb(${color})`);
    }
    await page.getByRole('tab', { name: 'Combate' }).click();
    assert.equal(await page.getByRole('heading', { name: 'Ataques', exact: true }).count(), 1);
    await page.getByRole('tab', { name: 'Inventário' }).click();
    await page.getByRole('button', { name: 'Nova arma' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Espada espectral');
    await page.getByLabel('Perícia do teste').selectOption('luta');
    await page.getByLabel('Fórmula do dano', { exact: true }).fill('4');
    await page.getByRole('button', { name: 'Adicionar dano' }).click();
    await page.getByRole('combobox', { name: 'Tipo do componente', exact: true }).selectOption('energia');
    await page.getByLabel('Dados do componente', { exact: true }).fill('3');
    await save();
    await page.locator('.inventory-card summary').filter({ hasText: 'Espada espectral' }).click();
    await page.getByRole('button', { name: 'Dano', exact: true }).click();
    const last = page.locator('#history-content .history-list > li').first();
    await last.getByText('Dano total', { exact: true }).waitFor();
    assert.equal(await last.locator('output').textContent(), '7');
    assert.match(await last.locator('.damage-summary').textContent(), /Corte.*Energia.*Dano total7/);
  } finally { await browser.close(); }
});

test('edita, salva e conjura versões de ritual com dados e DT independentes', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    await savedLevelFour(page);
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    const openRituals = () => page.getByRole('tab', { name: 'Rituais', exact: true }).click();
    await openRituals();
    await page.locator('.ritual-dt').getByText('DT 16', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Novo ritual' }).click();
    await page.getByLabel('Nome do ritual').fill('Campo escarlate');
    await page.getByRole('combobox', { name: 'Elemento', exact: true }).selectOption('sangue');
    await page.getByRole('button', { name: 'Normal', exact: true }).click();
    await page.locator('[name="v_normal_formula"]').fill('2d6');
    await page.locator('[name="v_normal_modifier"]').fill('2');
    await page.locator('[name="v_normal_cost"]').fill('1');
    await page.getByText(/Mínimo 4 · Média 9 · Máximo 14/).waitFor();
    for (const [key, label, formula, cost] of [['discente', 'Discente', '4d6', '3'], ['verdadeiro', 'Verdadeiro', '6d6', '4']]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await page.getByRole('checkbox', { name: `Disponibilizar versão ${label}` }).check();
      await page.locator(`[name="v_${key}_formula"]`).fill(formula);
      await page.locator(`[name="v_${key}_cost"]`).fill(cost);
      await page.locator(`[name="v_${key}_type"]`).selectOption('sangue');
    }
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByText('Campo escarlate', { exact: true }).waitFor();
    await page.locator('#save-status').getByText('Salvo neste dispositivo').waitFor();
    await page.reload(); await openRituals();
    await page.getByRole('button', { name: 'Verdadeiro', exact: true }).click();
    await page.getByText('6d6', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await page.getByRole('button', { name: 'Discente', exact: true }).click();
    await page.getByText('4d6', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Confirmar conjuração', exact: true }).click();
    await page.getByRole('dialog').getByText('3 PD gastos neste turno.').waitFor();
    await page.getByRole('button', { name: 'Concluir', exact: true }).click();
    await page.locator('.ritual-dt').getByText('DT 16', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Verdadeiro', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Confirmar conjuração', exact: true }).isDisabled(), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('aplica e remove uma habilidade e o bônus de um item IV com carga inteira', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.goto(site);
    const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
    const save = () => page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await tab('Habilidades');
    await page.getByRole('button', { name: 'Poderes paranormais', exact: true }).click();
    await page.getByRole('button', { name: 'Poder paranormal' }).click();
    await page.getByLabel('Nome da habilidade').fill('Pulso de força');
    await page.getByRole('combobox', { name: 'Utilização', exact: true }).selectOption('active');
    await page.getByRole('textbox', { name: 'Descrição', exact: true }).fill('Força intensificada');
    await page.getByRole('button', { name: 'Efeitos na ficha', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar efeito' }).click();
    await page.getByRole('combobox', { name: 'Alvo do efeito', exact: true }).selectOption('FOR');
    await page.getByLabel('Valor da modificação').fill('2');
    await save();
    await page.locator('.catalog-card').getByText('Força intensificada', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Ativar habilidade', exact: true }).click();
    await page.getByRole('button', { name: 'Ativar', exact: true }).click();
    await page.getByRole('button', { name: 'Rolar Força, valor 3', exact: true }).waitFor();
    await page.locator('#save-status').getByText('Salvo neste dispositivo').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Rolar Força, valor 3', exact: true }).waitFor();
    await tab('Habilidades');
    await page.locator('.catalog-card summary').click();
    await page.getByRole('button', { name: 'Desativar', exact: true }).click();
    await page.getByRole('button', { name: 'Rolar Força, valor 1', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Habilidades de trilha', exact: true }).click();
    await page.getByRole('button', { name: 'Habilidade de trilha' }).click();
    await page.getByLabel('Nome da habilidade').fill('Guardião da trilha');
    await save();
    await page.locator('.catalog-card summary').getByText('Guardião da trilha', { exact: true }).waitFor();

    await tab('Inventário');
    await page.getByRole('button', { name: 'Novo item', exact: true }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Cinto de peso');
    await page.getByRole('dialog').getByRole('combobox', { name: 'Categoria', exact: true }).selectOption('4');
    const weight = page.getByLabel('Carga por unidade');
    await weight.fill('1.5'); await save();
    assert.match(await weight.evaluate((node) => node.validationMessage), /inteiro/);
    await weight.fill('1');
    await page.getByLabel('Quantidade cadastrada').fill('3');
    await page.getByRole('button', { name: 'Bônus de atributos', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar efeito' }).click();
    await page.getByRole('combobox', { name: 'Alvo do efeito' }).selectOption('FOR');
    await page.getByLabel('Bônus por aplicação').fill('2');
    await page.getByLabel('Limite de aplicações').fill('3');
    await page.getByLabel(/Limite do bônus/).fill('5');
    await page.getByRole('checkbox', { name: 'Permitir acúmulo' }).check();
    await save();
    await page.getByText('IV · 3 unidades · 3 espaços', { exact: true }).click();
    await page.getByRole('button', { name: 'Equipar', exact: true }).click();
    await page.getByRole('button', { name: 'Rolar Força, valor 6', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Desequipar', exact: true }).click();
    await page.getByRole('button', { name: 'Rolar Força, valor 1', exact: true }).waitFor();
  } finally { await browser.close(); }
});

test('a ficha de exemplo começa limpa e pode ser reiniciada sem alterar as demais fichas', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    const sample = () => page.evaluate(() => window.LimiarHost.localAgents().find(agent => agent.id === 'ficha-de-exemplo'));
    const reset = page.getByRole('button', { name: 'Reiniciar teste', exact: true });
    await reset.waitFor();
    const clean = await sample();
    assert.equal(clean.progress.level, 1);
    assert.equal(clean.progress.nex, 5);
    assert.equal(clean.progress.pd, 1);
    assert.deepEqual(Object.values(clean.attributes), [1, 1, 1, 1, 1]);
    assert.equal(Object.keys(clean.skills).length, 28);
    assert.ok(Object.values(clean.skills).every(skill => skill.training === 0 && skill.others === 0));
    assert.equal(clean.combat.initiativeBonus, 0);
    assert.equal(clean.combat.spent, 0);
    assert.equal(clean.text.proficiencies, '');
    assert.equal(clean.resources.hp.current, 13);
    assert.equal(clean.resources.determination.current, 5);
    for (const key of ['abilities', 'attacks', 'inventory', 'rituals', 'resourceEvents', 'resourceArchive']) assert.deepEqual(clean[key], []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.getByRole('button', { name: 'Configurações da ficha' }).click();
    await page.getByRole('button', { name: 'Duplicar ficha' }).click();
    await page.getByRole('heading', { name: 'Ficha de exemplo (cópia)' }).waitFor();
    assert.equal(await reset.isVisible(), false);
    await page.getByRole('button', { name: 'Diminuir Vida em 5' }).click();
    await page.evaluate(() => window.LimiarHost.openLocal('ficha-de-exemplo'));
    await page.getByRole('button', { name: 'Diminuir Vida em 1', exact: true }).click();
    await page.getByRole('button', { name: 'Rolar Força, valor 1' }).click();
    await reset.click();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    assert.equal((await sample()).resources.hp.current, 12);
    await reset.click();
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await page.reload();
    await reset.waitFor();
    assert.deepEqual(await sample(), clean);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('limiar-rpg-v1')));
    assert.equal(saved.characters.length, 2);
    assert.equal(saved.characters.find(agent => agent.id !== clean.id).resources.hp.current, 8);
    assert.equal(saved.history.length, 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('abre a ficha, aplica regras, edita, rola dados e reabre alterações', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await savedLevelFour(page);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    await page.getByRole('heading', { name: 'Ficha de exemplo' }).waitFor();
    assert.equal(await page.locator('#skill-rows tr').count(), 28);
    assert.equal(await page.locator('#defense-value').textContent(), '12');
    assert.equal(await page.locator('#dodge-value').textContent(), '17');
    assert.equal(await page.getByRole('button', { name: 'Adestramento requer treino' }).isDisabled(), true);
    if (process.env.LIMIAR_PREVIEW) await page.screenshot({ path:visualPath(process.env.LIMIAR_PREVIEW)});

    await page.getByRole('button', { name: 'Rolar Ocultismo', exact: true }).click();
    await page.locator('#history-content').getByText('Ocultismo').waitFor();
    assert.match(await page.locator('#history-content').textContent(), /4d20 \+ 7/);
    const training = page.getByLabel('Treino de Reflexos', { exact: true });
    await training.selectOption('10');
    await training.press('Tab');
    assert.equal(await page.locator('#dodge-value').textContent(), '22');

    await page.getByRole('button', { name: 'Diminuir Vida em 5' }).click();
    await page.getByRole('button', { name: 'Editar Vida, 21 de 26' }).waitFor();
    await page.getByRole('button', { name: 'Desfazer ajuste de Vida' }).click();
    await page.getByRole('button', { name: 'Editar Vida, 26 de 26' }).waitFor();
    await page.getByRole('button', { name: 'Refazer ajuste de Vida' }).click();
    await page.getByRole('button', { name: 'Editar Vida, 21 de 26' }).waitFor();

    await page.getByRole('button', { name: 'Editar identidade' }).click();
    await page.getByLabel('Personagem', { exact: true }).fill('Agente da Névoa');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByRole('heading', { name: 'Agente da Névoa' }).waitFor();

    await page.getByLabel('Rolador de dados').fill('d1');
    await page.getByRole('button', { name: 'Rolar', exact: true }).click();
    await page.locator('#dice-error').waitFor();
    await page.getByLabel('Rolador de dados').fill('1d6+3');
    await page.getByRole('button', { name: 'Rolar', exact: true }).click();
    await page.locator('#history-content').getByText('Rolagem livre').waitFor();

    await page.getByRole('tab', { name: 'Inventário' }).click();
    await page.getByRole('button', { name: 'Nova arma' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Ataque de teste');
    await page.getByLabel('Perícia do teste').selectOption('luta');
    await page.getByLabel('Fórmula do dano').fill('1d8+2');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.locator('.inventory-card summary').filter({ hasText: 'Ataque de teste' }).click();
    await page.getByRole('button', { name: 'Dano', exact: true }).click();
    await page.locator('#history-content').getByText('Ataque de teste · dano').waitFor();

    await page.getByRole('tab', { name: 'Inventário' }).click();
    await page.getByRole('button', { name: 'Novo item' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Mochila');
    await page.getByLabel('Carga por unidade').fill('7');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByText('Carga 7 / 5 · 140%').waitFor();
    await page.getByText(/Excede o limite em 2 espaços.*Penalidade de carga −2/).waitFor();
    await page.getByRole('button', { name: 'Rolar Acrobacia', exact: true }).click();
    await page.locator('#history-content').getByText('Acrobacia').waitFor();
    assert.match(await page.locator('#history-content li').first().textContent(), /2d20 − 2/);

    await page.locator('#save-status').getByText('Salvo neste dispositivo').waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Agente da Névoa' }).waitFor();
    assert.equal(await page.locator('#dodge-value').textContent(), '22');
    await page.getByRole('tab', { name: 'Inventário' }).click();
    await page.getByRole('heading', { name: 'Ataque de teste', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Compartilhar' }).click();
    const sharedUrl = await page.getByLabel('Link da ficha').inputValue();
    const receiver = await browser.newPage();
    assert.equal(new URL(sharedUrl).origin, 'https://netuno015.github.io');
    await receiver.goto(site + new URL(sharedUrl).hash);
    await receiver.getByRole('button', { name: 'Abrir cópia' }).click();
    await receiver.getByRole('heading', { name: 'Agente da Névoa' }).waitFor();
    await receiver.close();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('compartilha no celular, permite recusar e só salva a cópia confirmada, sem vincular uma campanha', async t => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const options = { viewport: { width: 360, height: 750 }, offline: true };
  const page = await browser.newPage(options);
  const receiver = await browser.newPage(options);
  const errors = [];
  for (const view of [page, receiver]) {
    view.setDefaultTimeout(6000);
    view.on('pageerror', err => errors.push(err.message));
  }
  await page.addInitScript(() => {
    const agent = { id: 'origem', identity: { name: 'Luz <b>da Lua</b>', player: 'Jogador' }, notes: 'Privado', campaignId: 'mesa',
      combatAttacks: [{ id: 'arco', name: 'Arco', attribute: 'AGI', multiplier: 20,
        components: [{ type: 'corte', formula: '1d8' }], photo: 'data:image/png;base64,' + 'A'.repeat(90000) }] };
    localStorage.setItem('limiar-rpg-v1', JSON.stringify({ active: agent.id, characters: [agent], campaigns: [{ id: 'mesa', name: 'Mesa', notes: 'Diário' }] }));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
    Object.defineProperty(navigator, 'share', { value: async data => { window.sent = data; } });
    Object.defineProperty(navigator, 'canShare', { value: data => Boolean(data.url) });
  });
  const button = (view, name) => view.getByRole('button', { name, exact: true });
  await page.goto(site + '?privado=1');
  await button(page, 'Compartilhar').click();
  const url = await page.getByLabel('Link da ficha').inputValue();
  assert.equal(await page.locator('#dialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await button(page, 'Copiar link').click();
  assert.equal(await page.evaluate(() => window.copied), url);
  await button(page, 'Enviar link').click();
  assert.equal(await page.evaluate(() => window.sent.url), url);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('Bloqueado'); };
    document.execCommand = () => false;
  });
  await button(page, 'Copiar link').click();
  await page.getByText(/Link selecionado/).waitFor();
  assert.deepEqual(await page.locator('#share-link').evaluate(el => [el.selectionStart, el.selectionEnd]), [0, url.length]);
  const personal = page.getByLabel('Incluir nome do jogador e anotações da ficha');
  await personal.check();
  const privateUrl = await page.getByLabel('Link da ficha').inputValue();
  const personalCopy = await require('../assent/compartilhar.js').parseLink(new URL(privateUrl).hash);
  assert.equal(personalCopy.identity.player, 'Jogador');
  assert.equal(personalCopy.notes, 'Privado');
  await personal.uncheck();
  assert.equal(await page.getByLabel('Link da ficha').inputValue(), url);
  const download = page.waitForEvent('download');
  await button(page, 'Baixar JSON').click();
  const file = JSON.parse(await require('node:fs/promises').readFile(await (await download).path(), 'utf8'));
  assert.ok(file.character.combatAttacks[0].photo.length > 89000);
  assert.equal(file.character.notes, undefined);
  assert.equal(file.campaign, undefined);
  const destination = site + new URL(url).hash;
  await receiver.goto(destination);
  await button(receiver, 'Cancelar').click();
  const saved = () => receiver.evaluate(() => JSON.parse(localStorage.getItem('limiar-rpg-v1')));
  assert.ok(!((await saved())?.characters || []).some(entry => entry.identity.name.includes('Lua')));
  await receiver.goto(destination);
  await button(receiver, 'Abrir cópia').click();
  assert.equal(new URL(receiver.url()).hash, '');
  const state = await saved();
  const copy = state.characters.find(entry => entry.id === state.active);
  assert.notEqual(copy.id, 'origem');
  assert.equal(copy.identity.name, 'Luz <b>da Lua</b>');
  assert.equal(copy.identity.player, '');
  assert.equal(copy.notes, '');
  assert.equal(copy.combatAttacks[0].multiplier, 20);
  assert.equal(state.campaigns.length, 0);
  await receiver.reload();
  assert.equal((await saved()).characters.length, 2);
  await receiver.goto(site + '#ficha=2g.incompleto');
  await receiver.getByText(/O link da ficha está inválido/).waitFor();
  assert.equal((await saved()).characters.length, 2);
  assert.deepEqual(errors, []);
});

test('permite alternar a ficha em uma tela estreita', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(site);
    await page.getByRole('tab', { name: 'Ficha', exact: true }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Identidade' }).isVisible(), true);
    assert.equal(await page.getByRole('heading', { name: 'Perícias' }).isVisible(), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    if (process.env.LIMIAR_MOBILE_PREVIEW) await page.screenshot({ path:visualPath(process.env.LIMIAR_MOBILE_PREVIEW)});
    await page.getByRole('tab', { name: 'Perícias', exact: true }).click();
    await page.getByRole('heading', { name: 'Perícias' }).waitFor();
    await page.getByRole('tab', { name: 'Ações', exact: true }).click();
    await page.getByLabel('Rolador de dados').waitFor();
  } finally { await browser.close(); }
});

test('atualiza a barra ao subir Vigor com Vida ferida e mantém o histórico ao reabrir', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    await savedLevelFour(page);
    await page.goto(site);
    await page.getByRole('button', { name: 'Editar Vida, 26 de 26' }).click();
    await page.getByLabel('Valor atual').fill('10');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByRole('button', { name: 'Editar atributos' }).click();
    await page.getByLabel('Vigor', { exact: true }).fill('3');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByRole('button', { name: 'Editar Vida, 14 de 30' }).waitFor();
    await page.getByText(/Vigor 2→3 · Vida máx. 26→30/).waitFor();
    await page.getByText('Salvo neste dispositivo').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Editar Vida, 14 de 30' }).waitFor();
    await page.getByRole('button', { name: 'Histórico de recursos' }).click();
    await page.getByRole('dialog').getByText(/Vigor 2→3/).waitFor();
    await page.getByRole('button', { name: 'Desfazer alteração' }).click();
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.getByRole('button', { name: 'Editar Vida, 10 de 26' }).waitFor();
  } finally { await browser.close(); }
});

test('sincroniza a barra do jogador com o painel de leitura do mestre', async () => {
  const app = createLimiarServer();
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const url = `http://127.0.0.1:${app.server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch(launchOptions);
    const player = await browser.newPage();
    await savedLevelFour(player);
    await player.goto(url);
    await player.getByRole('button', { name: 'Mesa ao vivo', exact: true }).click();
    await player.getByLabel('Nome da mesa', { exact: true }).fill('Mesa de ensaio');
    await player.getByRole('button', { name: 'Criar mesa', exact: true }).click();
    const link = player.getByLabel('Link do mestre · acesso de leitura');
    await link.waitFor();
    const master = await browser.newPage();
    await master.goto(await link.inputValue());
    const masterPanel = master.getByRole('dialog', { name: 'Painel do mestre' });
    await masterPanel.getByText(/Vida 26\/26/).waitFor();
    await player.getByRole('button', { name: 'Fechar', exact: true }).click();
    await player.getByRole('button', { name: 'Editar atributos' }).click();
    await player.getByLabel('Vigor', { exact: true }).fill('3');
    await player.getByRole('button', { name: 'Salvar', exact: true }).click();
    await player.getByRole('button', { name: 'Editar Vida, 30 de 30' }).waitFor();
    await masterPanel.getByText(/Vida 30\/30/).waitFor();
    await masterPanel.getByRole('button', { name: 'Ver histórico de Ficha de exemplo' }).click();
    await master.getByRole('dialog').getByText(/Vigor 2→3 · Vida máx. 26→30/).waitFor();
  } finally {
    await browser?.close();
    await app.close();
  }
});

test('controla o encontro no navegador e renova o turno do agente conectado', async () => {
  const app = createLimiarServer();
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const url = `http://127.0.0.1:${app.server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch(launchOptions);
    const player = await browser.newPage();
    await savedLevelFour(player);
    await player.goto(url);
    await player.getByRole('button', { name: 'Mesa ao vivo', exact: true }).click();
    await player.getByLabel('Nome da mesa', { exact: true }).fill('Mesa de encontro');
    await player.getByRole('button', { name: 'Criar mesa', exact: true }).click();
    await player.getByRole('button', { name: 'Ativar controle do encontro' }).click();
    const link = player.getByLabel('Link de controle do encontro');
    await link.waitFor();
    const control = await browser.newPage();
    await control.goto(await link.inputValue());
    await control.getByRole('button', { name: 'Adicionar ao encontro' }).click();
    await control.getByRole('button', { name: 'Iniciar encontro' }).click();
    await player.getByRole('button', { name: 'Fechar', exact: true }).click();
    await player.getByText('Rodada 1 · Seu turno').waitFor();
    await player.getByRole('button', { name: 'Gastar PD', exact: true }).click();
    await player.getByLabel('PD a gastar').fill('2');
    await player.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await player.getByText('2 / 4 PD', { exact: true }).waitFor();
    await player.getByText('Salvo neste dispositivo').waitFor();
    await control.getByRole('button', { name: 'Próximo turno' }).click();
    await player.getByText('Rodada 2 · Seu turno').waitFor();
    await player.getByText('4 / 4 PD', { exact: true }).waitFor();
    await control.getByRole('button', { name: 'Dano em Ficha de exemplo' }).click();
    await control.getByLabel('Dano', { exact: true }).fill('7');
    await control.getByLabel('Redução', { exact: true }).fill('2');
    await control.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await player.getByRole('button', { name: 'Editar Vida, 21 de 26' }).waitFor();

    await player.getByRole('tab', { name: 'Inventário' }).click();
    await player.getByRole('button', { name: 'Nova arma' }).click();
    await player.getByLabel('Nome', { exact: true }).fill('Ataque de integração');
    await player.getByLabel('Perícia do teste').selectOption('luta');
    await player.getByLabel('Fórmula do dano', { exact: true }).fill('5');
    await player.getByRole('button', { name: 'Salvar', exact: true }).click();
    await player.locator('.inventory-card summary').filter({ hasText: 'Ataque de integração' }).click();
    await player.getByRole('button', { name: 'Resolver ataque' }).click();
    await player.getByRole('button', { name: 'Resolver', exact: true }).click();
    await player.getByRole('button', { name: 'Concluir', exact: true }).click();
    await control.getByRole('button', { name: 'Aplicar dano rolado (5)' }).click();
    await control.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await player.getByRole('button', { name: 'Editar Vida, 16 de 26' }).waitFor();

    await player.getByRole('tab', { name: 'Combate' }).click();
    await player.getByRole('button', { name: 'Importar arma do inventário' }).click();
    await player.getByLabel('Modalidade').selectOption('copy');
    await player.getByRole('button', { name: 'Importar', exact: true }).click();
    const card = player.locator('.strike-card');
    await card.getByRole('button', { name: 'Editar' }).click();
    await player.getByLabel('Dano', { exact: true }).fill('7');
    await player.getByLabel('Custo em PD', { exact: true }).fill('1');
    await player.getByRole('button', { name: 'Salvar', exact: true }).click();
    await card.getByRole('button', { name: 'Ataque completo' }).click();
    await player.getByRole('button', { name: 'Rolar ataque' }).click();
    await player.getByRole('dialog').getByRole('button', { name: /^Aplicar dano/ }).click();
    await player.getByRole('button', { name: 'Concluir', exact: true }).click();
    await player.getByText('3 / 4 PD', { exact: true }).waitFor();
    await control.getByRole('button', { name: 'Aplicar dano rolado (7)' }).click();
    await player.getByRole('button', { name: 'Editar Vida, 16 de 26' }).waitFor();
    await control.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await player.getByRole('button', { name: 'Editar Vida, 9 de 26' }).waitFor();
  } finally {
    await browser?.close();
    await app.close();
  }
});

test('consome um item e atualiza estoque, carga e Vida no modo local', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    await page.goto(site);
    await page.getByRole('button', { name: 'Receber dano' }).click();
    await page.getByLabel('Dano recebido').fill('7');
    await page.getByLabel('Redução de dano').fill('2');
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await page.getByRole('button', { name: 'Editar Vida, 8 de 13' }).waitFor();
    await page.getByRole('tab', { name: 'Inventário' }).click();
    await page.getByRole('button', { name: 'Novo item' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Kit médico');
    await page.getByLabel('Carga por unidade').fill('2');
    await page.getByLabel('Uso do item').selectOption('sim');
    await page.getByLabel('Vida que recupera').fill('3');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await page.getByText('Carga 2 / 5').waitFor();
    await page.locator('.inventory-card summary').filter({ hasText: 'Kit médico' }).click();
    await page.getByRole('button', { name: 'Usar', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await page.getByText('Carga 0 / 5').waitFor();
    await page.getByRole('button', { name: 'Editar Vida, 11 de 13' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Usar', exact: true }).count(), 0);
  } finally { await browser.close(); }
});

test('retoma rascunho, cria as três classes e remove os módulos antigos da navegação', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    await page.goto(site);
    const nav = page.getByRole('navigation', { name: 'Menu principal' });
    assert.deepEqual(await nav.getByRole('button').allTextContents(), ['Agentes', 'Campanhas', 'Ameaças', 'Perfil']);
    for (const [index, name] of ['Combatente', 'Especialista', 'Ocultista'].entries()) {
      await nav.getByRole('button', { name: 'Agentes' }).click();
      await page.getByRole('button', { name: 'Novo agente', exact: true }).click();
      assert.equal(await page.getByLabel('Nome do jogador').inputValue(), '');
      await page.getByLabel('Nome do personagem').fill(`Agente ${name}`);
      await page.getByRole('button', { name: 'Continuar' }).click();
      if (index === 0) {
        await page.reload();
        await nav.getByRole('button', { name: 'Agentes' }).click();
        await page.getByRole('button', { name: 'Novo agente', exact: true }).click();
        await page.getByRole('heading', { name: 'Classe', exact: true }).waitFor();
        await page.getByRole('heading', { name: 'Agente Combatente' }).waitFor();
      }
      await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Sugestão da classe' }).click();
      if (index === 0) {
        for (let step = 0; step < 2; step++) await page.locator('[data-option="VIG:-1"]').click();
        for (let step = 0; step < 2; step++) await page.locator('[data-option="INT:1"]').click();
      }
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.locator('#training-count').getByText(`0/${[4, 10, 6][index]} escolhas`, { exact: false }).waitFor();
      if (index === 2) await page.locator('#training-count').getByText('Classe: Ocultismo, Vontade').waitFor();
      if (index === 0) for (const key of ['luta', 'medicina', 'investigacao', 'percepcao']) await page.locator(`input[name="trained"][value="${key}"]`).check();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Criar agente', exact: true }).click();
      await page.getByRole('heading', { name: `Agente ${name}`, exact: true }).waitFor();
      await page.locator('#progress-content').getByText('5%', { exact: true }).waitFor();
      if (index === 0) {
        const training = page.getByLabel('Treino de Luta', { exact: true });
        await training.selectOption('10'); await training.press('Tab');
        await page.getByRole('button', { name: 'Editar atributos' }).click();
        await page.getByRole('spinbutton', { name: 'Intelecto', exact: true }).fill('2');
        await page.getByRole('button', { name: 'Salvar', exact: true }).click();
        const review = page.getByRole('dialog', { name: 'Revisar perícias de livre escolha' });
        await review.getByRole('checkbox', { name: 'Luta', exact: true }).uncheck();
        await review.getByRole('button', { name: 'Aplicar distribuição' }).click();
        assert.equal(await training.inputValue(), '10');
        assert.equal(await page.getByLabel('Treino de Medicina', { exact: true }).inputValue(), '5');
      }
      await page.getByRole('button', { name: 'Configurar fórmulas e bônus' }).click();
      await page.getByLabel('Vida máxima personalizada').fill('999');
      await page.getByRole('button', { name: 'Salvar', exact: true }).click();
      await page.getByRole('button', { name: 'Editar Vida, 999 de 999' }).waitFor();
    }
  } finally { await browser.close(); }
});

test('sem mesa, cadastro verificado, campanha e convites em duas contas pelo navegador', async () => {
  const deliveries = [];
  const app = createLimiarServer({ multiplayer: false, mailer: async (mail) => { deliveries.push(mail); } });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const url = `http://127.0.0.1:${app.server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch(launchOptions);
    const traffic = [], errors = [];
    const observe = (page) => {
      page.on('request', (request) => { if (isRealtime(request.url())) traffic.push(new URL(request.url()).pathname); });
      page.on('websocket', (socket) => traffic.push(socket.url()));
      page.on('pageerror', (error) => errors.push(error.message));
    };
    const register = async (page, name, email) => {
      observe(page);
      await page.goto(url);
      await page.getByRole('button', { name: 'Perfil', exact: true }).click();
      await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
      await page.getByLabel('Nome de usuário').fill(name);
      await page.getByLabel('E-mail', { exact: true }).fill(email);
      await page.getByLabel('Senha', { exact: true }).fill('passphrase longa para teste');
      await page.getByLabel('Confirmar senha').fill('passphrase longa para teste');
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Cadastrar', exact: true }).click();
      await page.getByText(/enviaremos um link/).waitFor();
      await page.goto(`${url}/#confirmar=${deliveries.find((entry) => entry.to === email).token}`);
      await page.getByRole('heading', { name: 'Ativar conta' }).waitFor();
      await page.getByLabel('Senha', { exact: true }).fill('passphrase longa para teste');
      await page.getByLabel('Confirmar senha').fill('passphrase longa para teste');
      await page.getByRole('button', { name: 'Confirmar e-mail e ativar' }).click();
      await page.getByText(/Você já pode entrar/).waitFor();
      await page.getByLabel('E-mail', { exact: true }).fill(email);
      await page.getByLabel('Senha', { exact: true }).fill('passphrase longa para teste');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.getByRole('heading', { name, exact: true }).waitFor();
    };
    const gm = await browser.newPage();
    const player = await browser.newPage();
    gm.setDefaultTimeout(6500);
    player.setDefaultTimeout(6500);
    await register(gm, 'Mestre de navegador', 'mestre@browser.test');
    await register(player, 'Jogadora de navegador', 'player@browser.test');
    await gm.getByRole('button', { name: 'Campanhas', exact: true }).click();
    await gm.getByRole('button', { name: 'Nova campanha', exact: true }).click();
    await gm.getByLabel('Nome da campanha').fill('Arquivo paranormal');
    await gm.getByRole('button', { name: 'Criar campanha', exact: true }).click();
    await gm.getByRole('heading', { name: 'Arquivo paranormal', exact: true }).waitFor();
    await gm.getByRole('button', { name: 'Convidar jogador', exact: true }).click();
    await gm.getByRole('button', { name: 'Gerar convite', exact: true }).click();
    await gm.getByRole('button', { name: 'Gerar link', exact: true }).click();
    await gm.getByAltText('Código QR do convite').waitFor();
    await player.goto(await gm.getByLabel('Link de entrada').inputValue());
    await player.getByRole('button', { name: 'Confirmar participação', exact: true }).click();
    await player.getByRole('heading', { name: 'Arquivo paranormal', exact: true }).waitFor();
    await player.getByRole('button', { name: 'Jogadores', exact: true }).click();
    await player.getByRole('heading', { name: 'Jogadora de navegador · Jogador' }).waitFor();
    await gm.getByRole('button', { name: 'Fechar', exact: true }).click();
    await gm.getByRole('button', { name: 'Convidar agente', exact: true }).click();
    await gm.getByRole('button', { name: 'Enviar solicitação', exact: true }).click();
    await player.getByRole('button', { name: 'Perfil', exact: true }).click();
    await player.getByRole('button', { name: 'Escolher agente', exact: true }).waitFor();

    const assigned = await player.request.post(`${url}/api/platform/characters`, { data: { data: { identity: { name: 'Agente da campanha', class: 'Combatente', origin: 'Investigação' }, notes: 'Nota da ficha' } } });
    assert.equal(assigned.status(), 201);
    await player.getByRole('button', { name: 'Escolher agente', exact: true }).click();
    await player.getByRole('searchbox', { name: 'Pesquisar personagens' }).fill('Agente da campanha');
    await player.getByRole('button', { name: 'Selecionar Agente da campanha' }).click();
    await player.getByRole('button', { name: 'Confirmar vinculação' }).click();
    await player.getByRole('button', { name: 'Acessar minha ficha' }).waitFor();
    await player.getByRole('button', { name: 'Acessar minha ficha' }).click();
    await player.locator('#dice-expression').fill('1d20');
    await player.locator('#dice-form button[type=submit]').click();
    await player.locator('#history-content .roll-result').first().waitFor();
    const beforeDamage = (await assigned.json()).data.resources.hp.current;
    const [savedAgent] = await Promise.all([
      player.waitForResponse((r) => r.url().includes('/platform/characters/') && r.request().method() === 'PATCH'),
      player.locator('[data-value="hp:-1"]').click(),
    ]);
    assert.equal(savedAgent.status(), 200);
    const updated = await savedAgent.json();
    assert.equal(updated.data.resources.hp.current, beforeDamage - 1);
    assert.match(updated.campaignId, /^[a-f0-9-]{36}$/);
    await player.reload();
    await player.getByRole('button', { name: 'Perfil de Jogadora de navegador' }).waitFor();
    const anotherDevice = await browser.newPage();
    observe(anotherDevice);
    const login = async () => {
      const response = await anotherDevice.request.post(url + '/api/platform/auth/login', { data: { email: 'player@browser.test', password: 'passphrase longa para teste' } });
      assert.equal(response.status(), 200);
      const restored = await (await anotherDevice.request.get(url + '/api/platform/characters/' + updated.id)).json();
      assert.deepEqual(restored.data.resources, updated.data.resources);
      assert.equal(restored.campaignId, updated.campaignId);
    };
    await login();
    assert.equal((await anotherDevice.request.post(url + '/api/platform/auth/logout', { data: {} })).status(), 200);
    assert.equal((await anotherDevice.request.get(url + '/api/platform/characters')).status(), 401);
    await login();
    await gm.getByRole('button', { name: 'Voltar às campanhas' }).click();
    await gm.locator('.campaign-card').filter({ hasText: 'Arquivo paranormal' }).getByRole('button', { name: 'Acessar', exact: true }).click();
    await gm.waitForURL(/\/campanhas\/[a-f0-9-]{36}\/agentes$/);
    await gm.reload();
    await gm.getByRole('button', { name: 'Acessar ficha', exact: true }).click();
    await gm.getByRole('dialog', { name: 'Agente da campanha' }).getByText('Inventário · 0').waitFor();
    await gm.getByRole('dialog', { name: 'Agente da campanha' }).getByRole('button', { name: 'Fechar' }).click();

    await Promise.all([gm.waitForResponse((response) => response.url().endsWith('/platform/appearance')), gm.goto(url)]);
    await gm.getByRole('button', { name: 'Personalização', exact: true }).click();
    await gm.getByRole('button', { name: 'Esmeralda', exact: true }).click();
    const [saved] = await Promise.all([
      gm.waitForResponse((response) => response.url().endsWith('/platform/appearance') && response.request().method() === 'PUT'),
      gm.getByRole('button', { name: 'Salvar personalização', exact: true }).click(),
    ]);
    assert.equal(saved.status(), 200);
    assert.equal(await player.locator('html').getAttribute('data-limiar-theme'), null);

    const secondDevice = await browser.newPage();
    observe(secondDevice);
    await secondDevice.goto(url);
    await secondDevice.getByRole('button', { name: 'Perfil', exact: true }).click();
    await secondDevice.getByLabel('E-mail', { exact: true }).fill('mestre@browser.test');
    await secondDevice.getByLabel('Senha', { exact: true }).fill('passphrase longa para teste');
    await secondDevice.getByRole('button', { name: 'Entrar', exact: true }).click();
    await secondDevice.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === '#52E5AB');
    assert.deepEqual(traffic, []);
    assert.equal(await player.evaluate(() => window.LimiarMesa === undefined), true);
    await gm.getByRole('button', { name: 'Campanhas', exact: true }).click();
    await gm.getByRole('button', { name: 'Acessar', exact: true }).click();
    await gm.getByRole('button', { name: 'Iniciar mesa' }).click();
    const notice = gm.getByRole('heading', { name: 'Mesa virtual temporariamente indisponível' });
    await notice.waitFor();
    await gm.getByRole('button', { name: 'Tentar novamente' }).click();
    await notice.waitFor();
    await gm.getByRole('button', { name: 'Voltar à campanha' }).click();
    await gm.getByRole('button', { name: 'Acessar ficha', exact: true }).waitFor();
    assert.equal(await notice.count(), 0);
    assert.equal(traffic.filter((path) => path.endsWith('/mesa')).length, 2);
    assert.equal(traffic.filter((path) => !path.endsWith('/mesa') && !path.endsWith('/mesa.js')).length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
});

test('biblioteca de rituais filtra, aprende sem duplicação, persiste e conjura na ficha', async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({viewport:{width:1366,height:920}});
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await savedLevelFour(page);
    await page.goto(site);
    const rituals = () => page.getByRole('tab', { name: 'Rituais', exact: true }).click();
    const library = () => page.getByRole('button', { name: 'Biblioteca de rituais' }).click();
    const dialog = page.getByRole('dialog');
    const add = dialog.locator('[data-learn]');
    const search = dialog.getByLabel('Buscar ritual');
    const results = dialog.locator('[data-entry]');
    await rituals();
    assert.equal(await page.evaluate(() => !!window.LimiarAcervo), false);
    await library();
    await results.first().waitFor();
    assert.equal(await results.count(), 85);
    if (process.env.LIMIAR_CAPTURE) await page.screenshot({path:visualPath('rituais.png')});
    await search.fill('amaldicoar arma');
    assert.equal(await results.count(), 4);
    await dialog.locator('select[name=element]').selectOption('morte');
    await dialog.locator('select[name=circle]').selectOption('4');
    assert.equal(await results.count(), 0);
    await search.fill('');
    assert.equal(await results.count(), 3);
    await dialog.locator('select[name=circle]').selectOption('1');
    await search.fill('cicatrizacao');
    await add.click();
    assert.equal(await add.isDisabled(), true);
    await search.fill('');
    await dialog.locator('select[name=element]').selectOption('');
    await dialog.locator('select[name=circle]').selectOption('');
    await search.fill('invadir mente');
    await dialog.getByLabel('Modalidade').selectOption('other');
    assert.match(await dialog.innerText(), /Duas pessoas voluntárias/);
    await add.click();
    await search.fill('cineraria');
    assert.match(await dialog.innerText(), /SAN permanente/);
    await page.setViewportSize({width:360,height:800});
    assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth), true);
    if (process.env.LIMIAR_CAPTURE) await page.screenshot({path:visualPath('rituais-mobile.png')});
    await add.click();
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1366,height:920});
    await page.locator('#save-status').getByText('Salvo neste dispositivo').waitFor();
    await page.reload(); await rituals();
    assert.equal(await page.locator('.ritual-card').count(), 3);
    await library(); await results.first().waitFor();
    await search.fill('cicatrização');
    assert.equal(await add.isDisabled(), true);
    await dialog.getByRole('button',{name:'Fechar', exact:true}).click();
    await page.locator('.ritual-card').filter({hasText:'Cicatrização'}).getByText('Discente', {exact:true}).click();
    assert.match(await dialog.innerText(), /5d8\+5/);
    await dialog.getByRole('checkbox').check();
    await dialog.getByText('Confirmar conjuração').click();
    await dialog.getByText('3 PD gastos neste turno.').waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
