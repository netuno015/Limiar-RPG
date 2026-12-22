'use strict';

const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const { chromium } = require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
const panels = require('../assent/ficha-paineis.js');
const rules = require('../assent/regras.js');
const { motor, mechanics } = rules;
const url = pathToFileURL(join(__dirname, '..', 'index.html')).href;
let browser;

before(async () => { browser = await chromium.launch(process.env.LIMIAR_BROWSER ? { executablePath: process.env.LIMIAR_BROWSER } : {}); });
after(async () => { await browser?.close(); });

async function open(t, options = {}) {
  const page = await browser.newPage(options);
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.goto(url);
  await page.locator('#skill-rows tr').first().waitFor({ state: 'attached' });
  return page;
}

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const keys = page => page.locator('#skill-rows [data-skill-row]').evaluateAll(rows => rows.map(row => row.dataset.skillRow));
async function choose(page, menu, label) {
  await button(page, menu).click();
  await button(page.getByRole('dialog'), label).click();
}
const order = (page, name) => choose(page, 'Organizar perícias', name);
const expiry = (page, name) => choose(page, 'Configurar rolagens', name);
const roll = page => button(page, 'Rolar Atletismo').click();
const recent = page => page.locator('#history-content .history-list > li');

test('ordem automática usa um total por perícia e mantém efeitos de soma zero ativos', () => {
  const effect = { id: 'efeito', target: 'skill', key: 'medicina', value: 3 };
  const ability = { id: 'poder', name: 'Precisão', effects: [effect] };
  const sheet = rules.normalizeResourceSheet({
    abilities: [ability, ability],
    inventory: [{ id: 'kit', name: 'Kit', quantity: 2, effects: [{ ...effect, value: 4 }] }],
    combat: { equipment: { kit: { name: 'Kit' } }, conditions: [{ id: 'cond', name: 'Foco', skillKey: 'medicina', skillDelta: -2 }] },
  });
  sheet.skills = { medicina: { training: 5, others: 1 }, acrobacia: { training: 5, others: -5 }, reflexos: { others: -3 } };
  let n = 0;
  const rows = panels.orderedSkills(mechanics.skills, key => { n++; return motor.skill(sheet, key); }, 'auto');
  assert.equal(n, 28);
  assert.deepEqual(rows.slice(0, 3).map(row => [row.skill.key, row.result.total]), [['medicina', 11], ['acrobacia', 0], ['reflexos', -3]]);
  assert.ok(rows.slice(3).every(row => !row.modified));
  const pinned = { owner: 'a', pinned: true };
  const active = Array(130).fill({ owner: 'a' });
  assert.equal(panels.retain([...active, pinned]).length, 131);
  const archived = panels.retain([...Array(130).fill({ owner: 'a', hidden: true }), pinned]);
  assert.equal(archived.length, 121);
  assert.ok(archived.includes(pinned));
});

test('editar não desloca a linha até confirmar, modos e preferências são individuais', async t => {
  const page = await open(t);
  const field = page.getByLabel('Outros bônus de Medicina', { exact: true });
  const original = await keys(page);
  await field.fill('5');
  assert.ok(await field.evaluate(node => node === document.activeElement));
  assert.deepEqual(await keys(page), original);
  await field.press('Tab');
  await page.locator('#skill-rows tr:first-child[data-skill-row=medicina]').waitFor();
  await field.fill('0');
  await field.press('Enter');
  await page.locator('#skill-rows tr:first-child[data-skill-row=acrobacia]').waitFor();
  assert.deepEqual(await keys(page), original);
  async function set(label, value) {
    const input = page.getByLabel(label, { exact: true });
    await input.fill(value);
    await input.press('Enter');
  }
  await set('Treino de Reflexos', '10');
  await set('Outros bônus de Luta', '10');
  await set('Outros bônus de Medicina', '-5');
  await order(page, 'Somente perícias modificadas');
  assert.deepEqual(await keys(page), ['luta', 'reflexos', 'medicina']);
  await order(page, 'Ordem alfabética');
  assert.deepEqual(await keys(page), original);
  await order(page, 'Maior bônus primeiro');
  assert.equal((await keys(page)).at(-1), 'medicina');
  await order(page, 'Por atributo');
  const attrs = await page.locator('#skill-rows tr td:nth-child(3)').allTextContents();
  assert.deepEqual(attrs, [...attrs].sort());
  await order(page, 'Menor bônus primeiro');
  await expiry(page, '1 minuto');
  await page.reload();
  await page.locator('#skill-rows tr:first-child[data-skill-row=medicina]').waitFor();
  await page.getByText('Limpeza automática em 1 minuto').waitFor();
  const account = id => page.evaluate(detail => window.dispatchEvent(new CustomEvent('limiar-account', { detail })), id);
  await account('usuario-2');
  assert.equal((await keys(page))[0], 'luta');
  await page.getByText('Limpeza automática desativada').waitFor();
  await account('');
  assert.equal((await keys(page))[0], 'medicina');
});

test('inventário no celular mantém a carga e os efeitos ao recolher e ao filtrar', async t => {
  const page = await open(t, { viewport: { width: 390, height: 844 } });
  const tab = name => page.getByRole('tab', { name, exact: true }).click();
  await tab('Ações');
  await tab('Inventário');
  for (const name of ['Luvas', 'Corda']) {
    await button(page, 'Novo item').click();
    await page.getByLabel('Nome', { exact: true }).fill(name);
    await page.getByLabel('Carga por unidade').fill('2');
    await page.getByLabel('Bônus de testes quando equipado').fill('4');
    await page.getByLabel('Atributo do bônus').selectOption('FOR');
    await page.getByLabel('Anotações', { exact: true }).fill('Descrição de ' + name);
    await button(page, 'Salvar').click();
  }
  const cards = page.locator('.inventory-card');
  const expanded = page.locator('.inventory-card[open]');
  assert.equal(await expanded.count(), 0);
  await cards.first().locator('summary').press('Enter');
  await page.getByText('Descrição de Luvas').waitFor();
  await button(page, 'Equipar').click();
  await cards.first().locator('summary').getByText('Equipado').waitFor();
  await cards.first().locator('summary').press('Space');
  assert.equal(await page.getByText('Descrição de Luvas').isVisible(), false);
  await page.getByText('Carga 4 / 5 · 80%').waitFor();
  const bonus = page.locator('[data-skill-row=atletismo] [data-bonus]');
  assert.equal(await bonus.textContent(), '+4');
  assert.equal((await keys(page))[0], 'atletismo');
  await button(page, 'Expandir todos').click();
  assert.equal(await expanded.count(), 2);
  await page.getByLabel('Pesquisar inventário').fill('Corda');
  await page.getByLabel('Pesquisar inventário').fill('');
  assert.equal(await expanded.count(), 2);
  await tab('Combate');
  await tab('Inventário');
  assert.equal(await expanded.count(), 2);
  await page.reload();
  await tab('Ações');
  await tab('Inventário');
  assert.equal(await expanded.count(), 2);
  await button(page, 'Desequipar').click();
  assert.equal(await bonus.textContent(), '0');
  await button(page, 'Recolher todos').click();
  assert.equal(await expanded.count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

async function manualClock(page) {
  const time = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
}

test('cada resultado expira pelo próprio horário, inclusive após recarga e salto do relógio', async t => {
  const page = await open(t);
  await manualClock(page);
  await expiry(page, '30 segundos');
  await roll(page);
  await page.clock.fastForward(10000);
  await button(page, 'Rolar Acrobacia').click();
  await page.clock.fastForward(19999);
  assert.equal(await recent(page).count(), 2);
  await page.clock.fastForward(1);
  assert.equal(await recent(page).count(), 1);
  assert.match(await recent(page).innerText(), /Acrobacia/);
  await page.reload();
  await page.getByText('Limpeza automática em 30 segundos').waitFor();
  assert.equal(await recent(page).count(), 1);
  await page.clock.fastForward(10000);
  assert.equal(await recent(page).count(), 0);
  await expiry(page, '1 minuto');
  await roll(page);
  await page.clock.fastForward(59999);
  assert.equal(await recent(page).count(), 1);
  await page.clock.fastForward(1);
  assert.equal(await recent(page).count(), 0);
  await expiry(page, 'Desativado');
  await roll(page);
  await page.clock.fastForward(180000);
  assert.equal(await recent(page).count(), 1);
  await button(page, 'Ver histórico de rolagens').click();
  assert.equal(await page.getByRole('dialog').locator('.history-list > li').count(), 4);
});

test('fixar, repetir, copiar e limpar preservam o arquivo local e a visão de outra conta', async t => {
  const page = await open(t);
  await manualClock(page);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } }));
  const account = id => page.evaluate(detail => window.dispatchEvent(new CustomEvent('limiar-account', { detail })), id);
  await account('outra-conta');
  await roll(page);
  await account('');
  assert.equal(await recent(page).count(), 0);
  await expiry(page, '30 segundos');
  await roll(page);
  await button(page, 'Copiar resultado').click();
  assert.match(await page.evaluate(() => window.copied), /Atletismo.*1d20.*= \d+/);
  await button(page, 'Fixar rolagem').click();
  await button(page, 'Repetir rolagem').click();
  assert.equal(await recent(page).count(), 2);
  await button(page, 'Limpar rolagens').click();
  assert.equal(await recent(page).count(), 1);
  await page.clock.fastForward(61000);
  await page.reload();
  await button(page, 'Desafixar rolagem').waitFor();
  assert.equal(await recent(page).count(), 1);
  await button(page, 'Desafixar rolagem').click();
  assert.equal(await recent(page).count(), 0);
  await roll(page);
  await button(page, 'Fixar rolagem').click();
  await button(page, 'Remover rolagem').click();
  assert.equal(await recent(page).count(), 0);
  await button(page, 'Ver histórico de rolagens').click();
  assert.equal(await page.getByRole('dialog').locator('.history-list > li').count(), 3);
  await button(page, 'Fechar').click();
  await account('outra-conta');
  assert.equal(await recent(page).count(), 1);
});

test('condição temporária muda a ordem, e repetir a perícia recalcula sem somar bônus vencidos', async t => {
  const page = await open(t);
  await button(page, 'Condição').click();
  await page.getByLabel('Nome da condição').fill('Atenção');
  await page.getByLabel('Perícia afetada').selectOption('medicina');
  await page.getByLabel('Ajuste de perícia', { exact: true }).fill('7');
  await button(page, 'Aplicar').click();
  assert.equal((await keys(page))[0], 'medicina');
  await button(page, 'Rolar Medicina').click();
  assert.match(await recent(page).first().innerText(), /1d20 \+ 7/);
  await button(page, 'Remover Atenção').click();
  assert.equal((await keys(page))[0], 'acrobacia');
  await button(page, 'Repetir rolagem').click();
  assert.equal(await recent(page).count(), 2);
  assert.doesNotMatch(await recent(page).first().innerText(), /1d20 \+ 7/);
});

test('arma recolhida preserva danos, crítico, marca de equipada e confirmação antes de resolver', async t => {
  const page = await open(t);
  await page.getByRole('tab', { name: 'Inventário', exact: true }).click();
  await button(page, 'Nova arma').click();
  await page.getByLabel('Nome', { exact: true }).fill('Katana');
  await page.getByLabel('Perícia do teste').selectOption('luta');
  await page.getByLabel('Margem de ameaça', { exact: true }).fill('19');
  await page.getByLabel('Multiplicador de crítico', { exact: true }).fill('3');
  await page.getByLabel('Fórmula do dano', { exact: true }).fill('2d8');
  await button(page, '+ Adicionar dano').click();
  await page.getByRole('combobox', { name: 'Tipo do componente', exact: true }).selectOption('sangue');
  await page.getByLabel('Dados do componente', { exact: true }).fill('1d6');
  await button(page, 'Salvar').click();
  const card = page.locator('.inventory-card');
  assert.equal(await card.locator('.catalog-card-body').isVisible(), false);
  await card.locator('summary').click();
  assert.match(await card.innerText(), /19\/x3/);
  assert.match(await card.innerText(), /2d8/);
  assert.match(await card.innerText(), /1d6/);
  await button(page, 'Equipar').click();
  await card.locator('summary').click();
  await card.locator('summary').getByText('Equipado').waitFor();
  await card.locator('summary').click();
  await button(page, 'Resolver ataque').click();
  await button(page, 'Resolver').click();
  await button(page, 'Concluir').click();
  const count = await recent(page).count();
  await button(recent(page).first(), 'Repetir rolagem').click();
  await button(page, 'Resolver').waitFor();
  assert.equal(await recent(page).count(), count);
});

test('ao voltar de aba oculta, expira sem reiniciar a contagem nem apagar o arquivo', async t => {
  const page = await open(t);
  await manualClock(page);
  await expiry(page, '30 segundos');
  await roll(page);
  const hide = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await page.clock.fastForward(45000);
  await hide(false);
  assert.equal(await recent(page).count(), 0);
  await button(page, 'Ver histórico de rolagens').click();
  await page.getByRole('dialog').getByText('Atletismo', { exact: true }).waitFor();
});
