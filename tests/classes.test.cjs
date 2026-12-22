'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classes, keyFor, normalizeChoices, evaluate, crossed } = require('../assent/classes.js');
const keys = ['combatente', 'especialista', 'ocultista'];

test('as três tabelas têm 20 níveis e os mesmos 17 marcos de escolha, inclusive os dois de NEX 50%', () => {
  const shared = { trail: [10, 40, 65, 99], power: [15, 30, 45, 60, 75, 90], attribute: [20, 50, 80, 95], training: [35, 70], versatility: [50] };
  assert.deepEqual(Object.keys(classes), keys);
  for (const key of keys) {
    const info = evaluate(key, 99);
    assert.equal(info.rows.length, 20);
    assert.equal(info.available, 17);
    assert.equal(info.pending, 17);
    assert.equal(info.selected, 0);
    assert.equal(info.current.nex, 99);
    assert.equal(info.next, undefined);
    const ids = new Set();
    info.rows.forEach(({ level, nex, benefits }, i) => {
      assert.equal(level, i + 1);
      assert.equal(nex, Math.min(level * 5, 99));
      assert.ok(benefits.length > 0);
      assert.deepEqual(benefits.filter((b) => b.id).map((b) => b.kind), Object.keys(shared).filter((kind) => shared[kind].includes(nex)));
      for (const item of benefits) if (item.id) ids.add(item.id);
    });
    assert.equal(ids.size, 17);
    assert.deepEqual(Object.values(info.counts).map(({ available }) => available), [4, 6, 4, 2, 1]);
    assert.deepEqual(info.rows.at(-1).benefits.map((item) => item.kind), ['trail']);
  }
});

test('custos e melhorias de cada classe usam apenas a maior graduação desbloqueada', () => {
  for (const [i, nex] of [5, 25, 55, 85].entries()) {
    for (const [key, values] of Object.entries({
      combatente: ['+5', '+10', '+15', '+20'], especialista: ['+1d6', '+1d8', '+1d10', '+1d12'],
      ocultista: ['1º círculo', '2º círculo', '3º círculo', '4º círculo'],
    })) {
      const info = evaluate(key, nex);
      const items = info.active.filter((item) => !['eclectic', 'ingenuity'].includes(item.kind));
      assert.equal(items.length, 1);
      assert.equal(items[0].value, values[i]);
      assert.equal(items[0].cost, key === 'ocultista' ? undefined : 2 + i);
      assert.equal(info.upgrades[0].tiers.filter((tier) => tier.active).length, 1);
      assert.equal(info.upgrades[0].tiers[i].active, true);
    }
  }
  const ingenuity = (nex) => evaluate('especialista', nex).active.find((item) => item.kind === 'ingenuity')?.value;
  assert.equal(ingenuity(39), undefined);
  assert.equal(ingenuity(40), 'Veterano');
  assert.equal(ingenuity(74), 'Veterano');
  assert.equal(ingenuity(75), 'Expert');
  assert.deepEqual(evaluate('especialista', 99).active.map((item) => item.kind), ['eclectic', 'expertise', 'ingenuity']);
});

test('NEX customizado, marcos cruzados e estados antes e depois dos limites', () => {
  assert.equal(keyFor(' Especialista '), 'especialista');
  assert.equal(keyFor('Personalizada'), null);
  assert.equal(keyFor('constructor'), null);
  assert.equal(evaluate('constructor', 25), null);
  assert.equal(evaluate('combatente', 0).current, undefined);
  assert.equal(evaluate('ocultista', 0).next.nex, 5);
  assert.equal(evaluate('ocultista', 100).current.nex, 99);
  const info = evaluate('combatente', 27);
  assert.deepEqual(info.rows.slice(3, 7).map((row) => row.status), ['unlocked', 'current', 'next', 'future']);
  assert.deepEqual(crossed('especialista', 27, 50).map(({ nex }) => nex), [30, 35, 40, 45, 50]);
  assert.deepEqual(crossed('especialista', 38, 50).flatMap((row) => row.benefits.map((item) => item.kind)),
    ['ingenuity', 'trail', 'power', 'attribute', 'versatility']);
  assert.deepEqual(crossed('ocultista', 55, 45), []);
  assert.deepEqual(crossed('ocultista', 55, 55), []);
});

test('escolhas ficam isoladas por classe e marco, sem ser apagadas por uma redução de NEX', () => {
  const saved = Object.freeze({ 'ocultista:50:versatility': 'Trilha alternativa', 'ocultista:50:attribute': 'Vigor' });
  assert.equal(evaluate('ocultista', 49, saved).selected, 0);
  assert.equal(evaluate('especialista', 50, saved).selected, 0);
  const info = evaluate('ocultista', 50, saved);
  assert.equal(info.selected, 2);
  assert.equal(info.available, 9);
  assert.equal(info.pending, 7);
  assert.equal(info.current.pending, false);
  assert.equal(info.counts.attribute.selected, 1);
  assert.equal(info.counts.attribute.available, 2);
  assert.equal(info.counts.versatility.selected, 1);
});

test('importação descarta entradas fora do catálogo e servidor recusa conteúdo inválido', () => {
  const id = 'combatente:10:trail';
  for (const raw of [null, [], 4, { constructor: 'a' }, JSON.parse('{"__proto__":"a"}'), { 'combatente:5:attack': 'a' },
    { [id]: 'a'.repeat(161) }, { [id]: {} }, { [id]: ' ' }, { [id]: 'a\nb' }]) {
    assert.deepEqual(normalizeChoices(raw), {});
    assert.throws(() => normalizeChoices(raw, true), /inválida/);
  }
  assert.deepEqual(normalizeChoices({ [id]: '  Minha habilidade  ', other: 'x' }), { [id]: 'Minha habilidade' });
});
