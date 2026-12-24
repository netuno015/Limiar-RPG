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

async function open(t, options = {}, agent) {
  const page = await browser.newPage(options);
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  if (agent) await page.addInitScript((data) => {
    if (!localStorage.getItem('limiar-rpg-v1')) localStorage.setItem('limiar-rpg-v1', JSON.stringify({ active: data.id, characters: [data] }));
  }, agent);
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

test('Treino no celular permite escolher 0, +5, +10 e +15, mantém valores personalizados e restaura após recarregar', async t => {
  const page = await open(t, { viewport:{ width:320, height:740 }, isMobile:true, hasTouch:true });
  const show = async () => {
    await page.locator('#mobile-skills').click();
    await page.locator('#sheet-skill-search').fill('Luta');
  };
  await show();
  const row = page.locator('[data-skill-row="luta"]');
  const select = row.getByRole('combobox', { name:'Treino de Luta' });
  assert.deepEqual(await select.locator('option').allTextContents(), [
    '0 · Destreinado', '+5 · Treinado', '+10 · Veterano', '+15 · Expert', 'Outro valor…',
  ]);
  const others = row.getByLabel('Outros bônus de Luta');
  await others.fill('2'); await others.press('Tab');
  for (const value of ['5','10','15','0']) {
    await select.selectOption(value);
    assert.equal(await row.locator('.training-picker span').textContent(), value === '0' ? '0' : '+' + value);
    assert.equal(await row.locator('[data-bonus]').textContent(), '+' + (Number(value) + 2));
    assert.equal(await others.inputValue(), '2');
  }
  await select.selectOption('custom');
  await page.getByLabel('Valor do treino').fill('7');
  await button(page.getByRole('dialog'), 'Salvar').click();
  assert.equal(await select.inputValue(),'7');
  await select.selectOption('custom');
  await button(page.getByRole('dialog'), 'Cancelar').click();
  assert.equal(await select.inputValue(),'7');
  await page.reload(); await show();
  assert.equal(await select.inputValue(),'7');
  await select.selectOption('15');
  await page.reload(); await show();
  assert.equal(await select.inputValue(),'15');
  assert.equal(await row.locator('[data-bonus]').textContent(),'+17');
  assert.ok(await row.locator('.training-picker').evaluate(el => el.getBoundingClientRect().right <= el.closest('td').getBoundingClientRect().right + 1));
});

test('equipamento misto altera o teste e o ataque, mantém Treino e Outros e remove apenas os bônus do item', async t => {
  const page = await open(t, { offline: true }, {
    id: 'lentes', identity: { name: 'Agente', class: 'Combatente' }, attributes: { FOR: 1 },
    skills: { luta: { training: 5, others: 1 }, ocultismo: { training: 10, others: 0 }, percepcao: { training: 5, others: 0 } },
    abilities: [{ id: 'passiva', name: 'Foco', effects: [{ id: 'b', target: 'skill', key: 'luta', value: 2 }] }],
    combatAttacks: [{ id: 'golpe', name: 'Espada', check: 'luta', attribute: 'FOR', attackBonus: 1, components: [{ type: 'corte', formula: '1d4' }] }],
  });
  const tab = name => page.getByRole('tab', { name, exact: true }).click();
  const dialog = page.locator('#dialog');
  const row = key => page.locator(`[data-skill-row="${key}"]`);
  const total = key => row(key).locator('.skill-inspect').innerText();
  const item = 'Lentes <i>de visão</i>';
  await order(page, 'Maior bônus primeiro');
  await tab('Inventário');
  await button(page, 'Novo item').click();
  await dialog.getByLabel('Nome', { exact: true }).fill(item);
  await button(dialog, 'Bônus de atributos').click();
  await button(dialog, '+ Adicionar efeito').click();
  await dialog.getByRole('combobox', { name: 'Alvo do efeito' }).selectOption('FOR');
  await button(dialog, 'Bônus de perícias').click();
  for (const [key, value, mode] of [['luta', 5, 'equipped'], ['ocultismo', 10, 'manual'], ['percepcao', -2, 'manual']]) {
    await button(dialog, '+ Adicionar bônus de perícia').click();
    const last = dialog.locator('[data-effects-editor="skill"] .effect-row').last();
    const select = last.getByRole('combobox', { name: 'Perícia' });
    assert.equal(await select.locator('option').count(), 29);
    await select.selectOption(key);
    await last.getByLabel('Valor do bônus').fill(String(value));
    await last.getByRole('combobox', { name: 'Condição de ativação' }).selectOption(mode);
  }
  await button(dialog, 'Salvar').click();
  const card = page.locator('.inventory-card');
  await card.locator('summary').click();
  assert.equal(await total('luta'), '+8');
  await button(card, 'Equipar').click();
  assert.equal(await total('luta'), '+13');
  assert.equal(await total('ocultismo'), '+10');
  assert.equal((await keys(page))[0], 'luta');
  await button(card, 'Ativar bônus').click();
  assert.equal((await keys(page))[0], 'ocultismo');
  assert.equal(await total('ocultismo'), '+20');
  assert.equal(await total('percepcao'), '+3');
  assert.equal(await row('ocultismo').locator('.skill-inspect').evaluate(el => getComputedStyle(el).color), 'rgb(239, 68, 68)');
  assert.equal(await row('luta').locator('.skill-equipment').getAttribute('title'), item + ' (+5)');
  await row('luta').locator('.skill-equipment').click();
  assert.match(await dialog.innerText(), /Lentes <i>de visão<[/]i>/);
  assert.equal(await dialog.locator('i').count(), 0);
  await button(dialog, 'Fechar').click();
  await button(card, 'Desativar bônus').click();
  assert.equal(await total('ocultismo'), '+10');
  assert.equal(await total('luta'), '+13');
  await button(card, 'Ativar bônus').click();
  await page.locator('#save-status').getByText('Salvo neste dispositivo').waitFor();
  await page.reload();
  assert.equal(await total('ocultismo'), '+20');
  assert.equal(await total('luta'), '+13');
  assert.equal(await page.getByLabel('Treino de Luta').inputValue(), '5');
  assert.equal(await page.getByLabel('Outros bônus de Luta').inputValue(), '1');
  await page.evaluate(() => { Math.random = () => 0; });
  await button(page, 'Rolar Luta').click();
  assert.equal(await recent(page).first().locator('output').innerText(), '14');
  await tab('Combate');
  assert.match(await page.locator('.strike-card').innerText(), /2d20 \+14/);
  await button(page, 'Atacar').click();
  assert.equal(await recent(page).first().locator('output').innerText(), '15');
  await tab('Inventário');
  if (await card.getAttribute('open') == null) await card.locator('summary').click();
  await button(card, 'Editar ' + item).click();
  await button(dialog, 'Bônus de perícias').click();
  assert.equal(await dialog.locator('[data-effects-editor="skill"] .effect-row').count(), 3);
  await button(dialog, 'Salvar').click();
  await button(card, 'Desequipar').click();
  assert.equal(await total('ocultismo'), '+10');
  assert.equal(await total('luta'), '+8');
  await button(card, 'Equipar').click();
  await button(card, 'Ativar bônus').click();
  await button(card, 'Excluir ' + item).click();
  await button(dialog, 'Confirmar').click();
  assert.equal(await total('luta'), '+8');
  assert.equal(await total('ocultismo'), '+10');
  assert.equal(await total('percepcao'), '+5');
  assert.equal(await page.locator('.skill-equipment').count(), 0);
});

test('editor simplificado preserva os limites de uma habilidade antiga sem oferecê-los como operações', async t => {
  const effects = [{ id: 'p', target: 'skill', key: 'luta', op: 'min', value: 10 },
    { id: 't', target: 'attribute', key: 'FOR', op: 'max', value: 2 },
    { id: 'a', target: 'skill', key: 'luta', op: 'add', value: 3 }];
  const page = await open(t, {}, { id: 'old', attributes: { FOR: 4 }, skills: { luta: { training: 0, others: 0 } },
    abilities: [{ id: 'velha', category: 'path', name: 'Disciplina', effects }] });
  const dialog = page.locator('#dialog');
  await page.getByRole('tab', { name: 'Habilidades', exact: true }).click();
  await page.locator('.catalog-card summary').click();
  await button(page.locator('.catalog-card'), 'Editar').click();
  await dialog.getByLabel('Nome da habilidade').fill('Disciplina antiga');
  await button(dialog, 'Efeitos na ficha').click();
  assert.equal(await dialog.locator('[data-legacy-effect]').count(), 2);
  const ops = dialog.locator('[name=effect-op] option');
  assert.deepEqual(await ops.allTextContents(), ['Adicionar (+)', 'Subtrair (−)', 'Multiplicar (×)']);
  assert.equal(await dialog.locator('[name=effect-key]').inputValue(), 'luta');
  await button(dialog, 'Salvar').click();
  await page.locator('#save-status').getByText('Salvo neste dispositivo').waitFor();
  const loaded = await page.evaluate(() => JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters[0].abilities[0]);
  assert.equal(loaded.name, 'Disciplina antiga');
  assert.deepEqual(loaded.effects, motor.effects(effects));
  await page.reload();
  assert.equal(await button(page, 'Detalhar bônus de Luta').innerText(), '+10');
  await button(page, 'Rolar Força, valor 2').waitFor();
  await page.getByRole('tab', { name: 'Habilidades', exact: true }).click();
  await button(page, '+ Nova habilidade').click();
  await button(dialog, 'Efeitos na ficha').click();
  await button(dialog, '+ Adicionar efeito').click();
  assert.equal(await ops.count(), 3);
  assert.doesNotMatch(await dialog.innerText(), /Definir piso|Definir teto/);
  await dialog.locator('[name=effect-op]').selectOption('multiply');
  assert.equal(await dialog.getByLabel('Valor da modificação').getAttribute('max'), '10');
});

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
  const training = page.getByLabel('Treino de Reflexos', { exact: true });
  await training.selectOption('10');
  await training.press('Tab');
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
