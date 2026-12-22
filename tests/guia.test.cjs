'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const { chromium } = require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
const site = pathToFileURL(join(__dirname, '..', 'index.html')).href;
let browser;
before(async () => { browser = await chromium.launch(process.env.LIMIAR_BROWSER ? { executablePath: process.env.LIMIAR_BROWSER } : {}); });
after(async () => { await browser?.close(); });

async function sheet(t, name, level, extra = {}, viewport = { width: 1280, height: 800 }) {
  const page = await browser.newPage({ viewport, offline: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.addInitScript((agent) => {
    if (!localStorage.getItem('limiar-rpg-v1')) localStorage.setItem('limiar-rpg-v1', JSON.stringify({ active: agent.id, characters: [agent] }));
  }, { id: 'teste-de-classe', identity: { name: 'Teste', class: name }, progress: { level, m: 9, q: 6 }, ...extra });
  await page.goto(site);
  await page.locator('#class-guide-progress b').first().waitFor({ state: 'attached' });
  return page;
}

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters[0]);
const open = async (page) => {
  await button(page, 'Regras de Classe').click();
  const modal = page.locator('#class-guide[open]');
  await modal.waitFor();
  return modal;
};
async function progress(page, level, bonus) {
  await button(page, 'Editar progressão').click();
  const edit = page.locator('#dialog');
  await edit.locator('[name=level]').fill(String(level));
  if (bonus !== undefined) await edit.locator('[name=nexBonus]').fill(String(bonus));
  await button(edit, 'Salvar').click();
  await edit.waitFor({ state: 'hidden' });
}
const step = (modal, nex) => modal.locator(`[data-step="${nex}"]`);
const visibleStep = (el) => {
  const rect = el.getBoundingClientRect();
  const list = el.closest('.guide-list');
  const start = list.querySelector('.guide-columns-head').getBoundingClientRect().bottom;
  return rect.top >= start - 1 && rect.bottom <= list.getBoundingClientRect().bottom + 1;
};

test('offline, seleciona a classe e o NEX efetivo, permite comparar, filtrar e navegar sem mudar a ficha', async (t) => {
  const page = await sheet(t, 'Combatente', 5, { pointsLabel: 'PD' });
  const card = page.locator('#class-guide-card');
  assert.match(await card.innerText(), /NEX 25%/);
  assert.match(await card.innerText(), /30% — Poder de combatente/);
  const modal = await open(page);
  assert.equal(await modal.getByRole('tab', { selected: true }).innerText(), 'Combatente');
  assert.equal(await step(modal, 25).getAttribute('data-state'), 'current');
  assert.equal(await step(modal, 30).getAttribute('data-state'), 'next');
  assert.equal(await step(modal, 35).getAttribute('data-state'), 'future');
  assert.match(await modal.locator('.guide-active').innerText(), /3 PE\s*\+10/);
  await modal.getByRole('tab', { name: 'Combatente' }).press('ArrowRight');
  assert.equal(await modal.getByRole('tab', { selected: true }).innerText(), 'Especialista');
  assert.equal(await modal.locator('form').count(), 0);
  const search = modal.getByRole('searchbox');
  await search.fill('ecletico');
  assert.equal(await modal.locator('[data-step]').count(), 1);
  await search.fill('engenhosidade');
  assert.equal(await modal.locator('[data-step]').count(), 2);
  assert.match(await step(modal, 40).innerText(), /Veterano/);
  assert.match(await step(modal, 75).innerText(), /Expert/);
  await search.fill('');
  await modal.locator('[data-status]').selectOption('unlocked');
  assert.equal(await modal.locator('[data-step]').count(), 5);
  await modal.locator('[data-status]').selectOption('');
  await modal.locator('[data-nex]').selectOption('55');
  await button(modal, 'Comparar classes').click();
  assert.equal(await modal.locator('[data-step]').count(), 1);
  for (const value of ['+15', '+1d10', '3º círculo']) assert.ok((await step(modal, 55).innerText()).includes(value));
  await modal.getByRole('tab', { name: 'Ocultista' }).click();
  assert.match(await step(modal, 85).innerText(), /4º círculo/);
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  assert.equal((await saved(page)).identity.class, 'Combatente');
  assert.match(await page.locator('#progress-content').innerText(), /PD/);
  await open(page);
  assert.equal(await modal.getByRole('tab', { selected: true }).innerText(), 'Combatente');
});

test('salto de níveis, escolhas independentes, redução, recarga e retorno preservam registros e efeitos personalizados', async (t) => {
  const page = await sheet(t, 'Especialista', 7, {
    attributes: { INT: 3 }, abilities: [{ name: 'Talento autoral', id: 'autoral' }],
    progression: { rules: Array.from({ length: 20 }, (_, i) => ({
      level: i + 1, nex: Math.min(99, (i + 1) * 5), pd: i + 1, benefits: i === 0 ? ['Benefício da casa'] : [],
    })) },
  });
  await progress(page, 10);
  const notice = page.locator('#class-evolution[open]');
  assert.match(await notice.innerText(), /NEX 35% → NEX 50%/);
  assert.deepEqual(await notice.locator('li > b').allInnerTexts(), ['40%', '45%', '50%']);
  assert.equal(await notice.locator('.guide-benefit').count(), 5);
  await button(notice, 'Configurar benefícios').click();
  const modal = page.locator('#class-guide[open]');
  assert.ok(await step(modal, 40).getAttribute('open') !== null);
  assert.match(await modal.locator('.guide-overview').innerText(), /Benefício da casa/);
  await modal.locator('[data-status]').selectOption('pending');
  await step(modal, 50).locator('summary').click();
  const row = step(modal, 50);
  const forms = row.locator('form');
  assert.equal(await forms.count(), 2);
  const choice = '<b>Meu poder</b> & "Versatilidade"';
  await forms.nth(1).locator('input').fill(choice);
  await forms.first().locator('input').fill('Intelecto');
  await button(forms.first(), 'Salvar escolha').click();
  assert.equal(await forms.nth(1).locator('input').inputValue(), choice);
  await button(forms.nth(1), 'Salvar escolha').click();
  assert.equal(await row.count(), 0);
  await modal.locator('[data-status]').selectOption('');
  assert.equal(await row.locator('.guide-choice b').count(), 0);
  assert.ok((await row.innerText()).includes(choice));
  assert.match(await modal.locator('.guide-totals').innerText(), /9 disponíveis · 2 selecionadas · 7 pendentes/);
  const data = await saved(page);
  assert.equal(data.attributes.INT, 3);
  assert.deepEqual(data.abilities.map(({ name }) => name), ['Talento autoral']);
  assert.deepEqual(data.progress.benefits, ['Benefício da casa']);
  assert.deepEqual(data.classChoices, { 'especialista:50:attribute': 'Intelecto', 'especialista:50:versatility': choice });
  await page.keyboard.press('Escape');
  await progress(page, 9);
  assert.equal(await notice.count(), 0);
  await page.reload();
  await open(page);
  assert.equal(await row.locator('form').count(), 0);
  assert.match(await modal.locator('.guide-totals').innerText(), /0 selecionadas/);
  await page.keyboard.press('Escape');
  await progress(page, 10);
  assert.equal(await notice.locator('.guide-benefit').count(), 2);
  await button(notice, 'Fazer depois').click();
  await open(page);
  assert.equal(await row.locator('.guide-choice').count(), 2);
  await row.locator('summary').click();
  await row.locator('[data-clear]').first().click();
  assert.deepEqual((await saved(page)).classChoices, { 'especialista:50:versatility': choice });
});

test('no celular o guia abre no último marco, permite salvar e mantém cabeçalho e conteúdo dentro da tela', async (t) => {
  const page = await sheet(t, 'Ocultista', 20, {}, { width: 360, height: 740 });
  await page.locator('#mobile-play').click();
  const modal = await open(page);
  assert.equal(await step(modal, 99).evaluate(visibleStep), true);
  assert.match(await step(modal, 99).innerText(), /Habilidade de trilha/);
  assert.equal(await modal.locator('[data-state="next"]').count(), 0);
  const header = modal.locator('.guide-columns-head');
  const y = (await header.boundingBox()).y;
  await modal.locator('.guide-list').evaluate((el) => { el.scrollTop = 0; });
  assert.equal((await header.boundingBox()).y, y);
  await modal.locator('.guide-summary summary').click();
  assert.match(await modal.locator('.guide-active').innerText(), /4º círculo/);
  assert.equal(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
  await modal.locator('.guide-summary summary').click();
  await step(modal, 99).locator('summary').click();
  const form = step(modal, 99).locator('form');
  await form.locator('input').fill('Trilha final');
  await button(form, 'Salvar escolha').click();
  assert.equal((await saved(page)).classChoices['ocultista:99:trail'], 'Trilha final');
  assert.equal(await modal.locator('.guide-list').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
  await page.setViewportSize({ width: 720, height: 340 });
  await modal.locator('.guide-summary summary').click();
  assert.equal(await modal.locator('.guide-list').isVisible(), false);
  assert.equal(await modal.locator('.guide-overview').isVisible(), true);
  await modal.locator('.guide-summary summary').click();
  assert.equal(await modal.locator('.guide-list').isVisible(), true);
  await page.setViewportSize({ width: 360, height: 740 });
  await button(modal, 'Comparar classes').click();
  assert.equal(await modal.locator('.guide-list').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
});

test('ajuste manual de NEX entre marcos altera a disponibilidade sem modificar o nível', async (t) => {
  const page = await sheet(t, 'Ocultista', 9);
  await progress(page, 9, 12);
  const notice = page.locator('#class-evolution[open]');
  assert.deepEqual(await notice.locator('li > b').allInnerTexts(), ['50%', '55%']);
  await page.keyboard.press('Escape');
  const modal = await open(page);
  assert.match(await modal.locator('.guide-active').innerText(), /3º círculo/);
  assert.equal(await step(modal, 55).getAttribute('data-state'), 'current');
  assert.equal(await step(modal, 60).getAttribute('data-state'), 'next');
  assert.match(await modal.locator('.guide-overview').innerText(), /57%/);
});

test('avisa quando o armazenamento falha e permite repetir a gravação sem perder o texto', async (t) => {
  const page = await sheet(t, 'Combatente', 2);
  const modal = await open(page);
  const row = step(modal, 10);
  await row.locator('summary').click();
  await row.locator('input').fill('Minha trilha');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = original;
      throw new DOMException('Limite local', 'QuotaExceededError');
    };
  });
  await button(row, 'Salvar escolha').click();
  assert.match(await modal.locator('.guide-save-error').innerText(), /apenas na memória/);
  assert.equal(await row.locator('input').inputValue(), 'Minha trilha');
  await button(row, 'Salvar escolha').click();
  assert.equal(await modal.locator('.guide-save-error').count(), 0);
  assert.equal((await saved(page)).classChoices['combatente:10:trail'], 'Minha trilha');
});

test('subida de nível em tabela personalizada sem novo marco mantém PE e não inventa benefícios', async (t) => {
  const page = await sheet(t, 'Combatente', 1, { pointsLabel: 'PE', progression: { rules: [
    { level: 1, nex: 5, pd: 1 }, { level: 2, nex: 8, pd: 2 },
  ] } });
  await progress(page, 2);
  const notice = page.locator('#class-evolution[open]');
  assert.match(await notice.innerText(), /Nenhum novo marco/);
  assert.equal(await notice.locator('li').count(), 0);
  await button(notice, 'Ver progresso').click();
  assert.match(await page.locator('#class-guide .guide-active').innerText(), /2 PE/);
  await page.keyboard.press('Escape');
  assert.match(await page.locator('#progress-content').innerText(), /PE/);
});

test('classe personalizada preserva o nome como texto, sem conceder edição em outra classe', async (t) => {
  const page = await sheet(t, '<b>Autor</b>', 12);
  assert.ok((await page.locator('#class-guide-progress').innerText()).includes('<b>Autor</b>'));
  const modal = await open(page);
  assert.equal(await modal.locator('form').count(), 0);
  assert.match(await modal.locator('.guide-readonly').innerText(), /Somente consulta/);
  await modal.getByRole('tab', { name: 'Ocultista' }).click();
  assert.equal(await modal.locator('form').count(), 0);
});
