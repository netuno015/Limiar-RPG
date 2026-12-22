'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const { chromium } = require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
const url = pathToFileURL(join(__dirname, '..', 'index.html')).href;
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const dlg = (page) => page.locator('#dialog');
const cards = (page) => page.locator('.strike-card');
const recent = (page) => page.locator('#history-content li:has(> output.roll-result)').first();
const character = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters[0]);
const save = (page) => btn(dlg(page), 'Salvar').click();
let browser;
before(async () => { browser = await chromium.launch(process.env.LIMIAR_BROWSER ? { executablePath: process.env.LIMIAR_BROWSER } : {}); });
after(async () => { await browser?.close(); });

const weapon = { id: 'espada', name: 'Espada', check: 'luta', attribute: 'FOR', weaponType: 'melee', range: 'melee', spaces: 2,
  attackBonus: 5, criticalAt: 19, multiplier: 3, description: 'Arma do inventário', modifications: 'Afiada',
  components: [{ type: 'corte', formula: '2d8+5' }, { type: 'sangue', formula: '1d6', critical: false }] };

async function open(t, extra = {}, width = 1300) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, offline: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.addInitScript((data) => {
    if (localStorage.getItem('limiar-rpg-v1')) return;
    const agent = { id: 'combate-testes', identity: { name: 'Agente', class: 'Combatente' }, attributes: { FOR: 4 }, progress: { level: 5 }, skills: { luta: { training: 10 } }, ...data };
    localStorage.setItem('limiar-rpg-v1', JSON.stringify({ active: agent.id, characters: [agent] }));
  }, extra);
  await page.goto(url);
  if (width < 630) await page.locator('#mobile-play').click();
  await page.locator('#attack-section').waitFor();
  return page;
}

test('ataque personalizado offline tem prévia, crítico, dano separado, edição de perícia e persistência', async (t) => {
  const page = await open(t);
  const form = dlg(page);
  await btn(page, '+ Novo ataque').click();
  assert.equal(await form.locator('[name=check] option').count(), 29);
  assert.equal(await form.locator('[name=attribute] option').count(), 6);
  assert.equal(await form.locator('[name=range] option').count(), 7);
  assert.equal(await form.locator('[name=type] option').count(), 15);
  await form.getByLabel('Nome do ataque').fill('Golpe <b>único</b>');
  await form.getByLabel('Bônus de ataque', { exact: true }).fill('5');
  await form.getByLabel('Margem de ameaça').fill('19');
  await form.getByLabel('Multiplicador de crítico').fill('3');
  await form.getByLabel('Fórmula do dano').fill('2d8+5');
  await btn(form, '+ Adicionar dano').click();
  await form.getByLabel('Tipo do componente').selectOption('sangue');
  await form.getByLabel('Dados do componente').fill('1d6');
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Teste de formatação');
  await form.locator('.rich-input').press('Control+a');
  await btn(form, 'Negrito').click();
  assert.match(await form.locator('.attack-preview').innerText(), /6d8\+5 \+ 1d6/);
  await save(page);
  const card = cards(page).first();
  assert.equal(await card.locator('summary b').count(), 0);
  assert.match(await card.innerText(), /4d20 \+15/);
  assert.match(await card.locator('.strike-description').innerHTML(), /font-weight|<b>/);
  assert.match(await card.innerText(), /Média 35,5/);
  await page.getByLabel('Outros bônus de Luta').fill('3');
  await page.getByLabel('Outros bônus de Luta').blur();
  assert.match(await card.innerText(), /4d20 \+18/);
  await page.evaluate(() => { Math.random = () => .91; });
  await btn(card, 'Atacar').click();
  assert.match(await recent(page).innerText(), /Ataque crítico/);
  assert.match(await recent(page).innerText(), /Luta \+13 · Bônus de ataque \+5/);
  assert.equal(await recent(page).locator('output').innerText(), '37');
  await page.evaluate(() => { Math.random = () => 0; });
  await btn(card, 'Rolar dano').click();
  assert.equal(await recent(page).locator('output').innerText(), '8');
  await btn(card, 'Crítico').click();
  assert.equal(await recent(page).locator('output').innerText(), '12');
  assert.equal(await recent(page).locator('.damage-summary li').count(), 2);
  await btn(recent(page), 'Repetir rolagem').click();
  assert.match(await recent(page).innerText(), /6d8\+5/);
  await btn(page, 'Recolher todos').click();
  assert.equal(await card.getAttribute('open'), null);
  await btn(page, 'Expandir todos').click();
  await btn(card, '☆ Favoritar').click();
  await page.reload();
  assert.match(await cards(page).first().innerText(), /4d20 \+18/);
  assert.equal((await character(page)).combatAttacks[0].favorite, true);
  assert.equal((await character(page)).attacks.length, 0);
});

test('armas vinculadas acompanham a edição, cópias e duplicatas são independentes, excluir preserva o inventário', async (t) => {
  const page = await open(t, { attacks: [weapon] });
  for (const mode of ['linked', 'copy']) {
    await btn(page, 'Importar arma do inventário').click();
    await dlg(page).getByLabel('Modalidade').selectOption(mode);
    assert.match(await dlg(page).locator('.attack-preview').innerText(), /19\/x3/);
    await btn(dlg(page), 'Importar').click();
  }
  await btn(cards(page).first(), 'Editar').click();
  assert.equal(await dlg(page).getByLabel('Bônus de ataque', { exact: true }).isDisabled(), true);
  await save(page);
  await tab(page, 'Inventário');
  await page.locator('.inventory-card summary').first().click();
  await btn(page, 'Editar Espada').click();
  await dlg(page).getByLabel('Nome', { exact: true }).fill('Lâmina nova');
  await dlg(page).getByLabel('Bônus de ataque', { exact: true }).fill('8');
  await save(page);
  await tab(page, 'Combate');
  assert.match(await cards(page).first().innerText(), /Lâmina nova/);
  assert.match(await cards(page).first().innerText(), /4d20 \+18/);
  assert.match(await cards(page).nth(1).innerText(), /4d20 \+15/);
  await btn(cards(page).first(), 'Duplicar').click();
  assert.equal(await cards(page).count(), 3);
  assert.equal((await character(page)).combatAttacks[1].weaponId, undefined);
  await btn(cards(page).first(), 'Excluir').click();
  await btn(dlg(page), 'Cancelar').click();
  assert.equal(await cards(page).count(), 3);
  await btn(cards(page).first(), 'Excluir').click();
  await btn(dlg(page), 'Confirmar').click();
  assert.equal((await character(page)).attacks[0].name, 'Lâmina nova');
  assert.equal(await cards(page).count(), 2);
  await btn(cards(page).first(), 'Mover para baixo').click();
  assert.equal((await character(page)).combatAttacks[0].name, 'Espada');
  await btn(page, 'Recolher todos').click();
  await cards(page).first().locator('summary').dragTo(cards(page).last().locator('summary'));
  assert.equal((await character(page)).combatAttacks[0].name, 'Lâmina nova · cópia');
  await page.reload();
  assert.match(await cards(page).first().locator('summary').innerText(), /Lâmina nova · cópia/);
});

test('escolha no formulário preenche os campos e remover a arma mantém o último ataque como cópia', async (t) => {
  const page = await open(t, { attacks: [weapon] });
  await btn(page, '+ Novo ataque').click();
  await dlg(page).getByLabel('Arma vinculada').selectOption('espada');
  assert.equal(await dlg(page).getByLabel('Nome do ataque').inputValue(), 'Espada');
  assert.equal(await dlg(page).getByLabel('Dados do componente').inputValue(), '1d6');
  await dlg(page).locator('.weapon-extras summary').click();
  assert.equal(await dlg(page).locator('textarea[name=modifications]').inputValue(), 'Afiada');
  await save(page);
  await tab(page, 'Inventário');
  await page.locator('.inventory-card summary').first().click();
  await btn(page, 'Excluir Espada').click();
  await btn(dlg(page), 'Confirmar').click();
  await tab(page, 'Combate');
  await btn(cards(page).first(), '☆ Favoritar').click();
  const sheet = await character(page);
  assert.equal(sheet.attacks.length, 0);
  assert.equal(sheet.combatAttacks[0].weaponId, undefined);
  assert.equal(sheet.combatAttacks[0].components.length, 2);
});

test('ataque completo no celular pede confirmação, respeita CD e só gasta uma vez por ação', async (t) => {
  const page = await open(t, { combatAttacks: [{ ...weapon, pdCost: 1 }] }, 360);
  const card = cards(page).first();
  assert.equal(await card.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
  await page.evaluate(() => { Math.random = () => .92; });
  await btn(card, 'Ataque completo').click();
  await dlg(page).getByLabel('Classe de dificuldade (CD)').fill('35');
  await btn(dlg(page), 'Rolar ataque').click();
  assert.equal(await btn(dlg(page), 'Aplicar dano crítico').count(), 0);
  assert.match(await dlg(page).innerText(), /Erro/);
  await btn(dlg(page), 'Concluir').click();
  await btn(card, 'Ataque completo').click();
  await dlg(page).getByLabel('Classe de dificuldade (CD)').fill('34');
  await btn(dlg(page), 'Rolar ataque').click();
  assert.equal(await page.locator('#history-content .damage-summary').count(), 0);
  await btn(dlg(page), 'Aplicar dano crítico').click();
  assert.match(await dlg(page).innerText(), /6d8\+5/);
  assert.equal(await dlg(page).evaluate((el) => el.scrollWidth <= el.clientWidth), true);
  await btn(dlg(page), 'Concluir').click();
  await btn(card, '☆ Favoritar').click();
  assert.equal((await character(page)).combat.spent, 2);
  assert.equal(await page.locator('#history-content .damage-summary').count(), 1);
});

test('limpeza automática de testes e danos respeita o intervalo escolhido e preserva o histórico', async (t) => {
  const page = await open(t, { combatAttacks: [weapon], attributes: { FOR: 0 } });
  const card = cards(page).first();
  const time = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  for (const [interval, mode, ms] of [['30 segundos', 'Atacar', 30000], ['1 minuto', 'Crítico', 60000], ['Desativado', 'Rolar dano', 120000]]) {
    await btn(page, 'Configurar rolagens').click();
    await btn(dlg(page), interval).click();
    await btn(card, mode).click();
    if (mode === 'Atacar') assert.match(await recent(page).innerText(), /Menor dado/);
    await page.clock.fastForward(ms - 1);
    assert.equal(await recent(page).count(), 1);
    await page.clock.fastForward(1);
    assert.equal(await recent(page).count(), interval === 'Desativado' ? 1 : 0);
  }
  await btn(page, 'Ver histórico de rolagens').click();
  assert.equal(await dlg(page).locator('.history-list > li').count(), 3);
});
