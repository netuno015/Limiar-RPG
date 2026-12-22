'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../assent/regras.js');
const attacks = require('../assent/ataques.js');
const { motor, mechanics } = rules;
const image = () => '';
const base = {
  id: 'golpe', name: 'Golpe', check: 'luta', attribute: 'FOR', attackBonus: 5, criticalAt: 19, multiplier: 3,
  components: [{ type: 'corte', formula: '2d8+5', critical: true }, { type: 'sangue', formula: '1d6', critical: false }],
};
const sheet = (changes = {}, attack = base) => {
  const data = { attributes: { FOR: 4 }, progress: { level: 5 }, ...changes };
  return { ...data, ...rules.normalizeResourceSheet(data), skills: changes.skills || { luta: { training: 10 } },
    attacks: [], combatAttacks: [attacks.normalize(attack, [], image)] };
};
const sequence = (...numbers) => {
  let i = 0;
  return () => { assert.ok(i < numbers.length, 'rolagem inesperada'); return (numbers[i++] - .5) / 20; };
};
function run(agent, mode, random, difficulty = null, include = false) {
  return rules.resolveAction(agent, attacks.command(agent, 'golpe', mode, difficulty, include), random);
}

test('4d20 escolhe 17 e soma Luta 10 + ataque 5 sem antecipar o dano', () => {
  const result = run(sheet(), 'full', sequence(8, 12, 17, 6), 32);
  assert.deepEqual(result.test.dice, [8, 12, 17, 6]);
  assert.equal(result.test.total, 32);
  assert.equal(result.test.skillBonus, 10);
  assert.equal(result.test.attackBonus, 5);
  assert.equal(result.test.natural, 17);
  assert.equal(result.hit, true);
  assert.equal(result.critical, false);
  assert.equal(result.damage, undefined);
});

test('atributo 0 usa o menor de dois e valores positivos rolam de 1 a 99 dados', () => {
  const zero = run(sheet({ attributes: { FOR: 0 } }), 'test', sequence(20, 5));
  assert.equal(zero.test.natural, 5);
  assert.equal(zero.critical, false);
  for (const n of [1, 2, 3, 4, 5, 10, 99]) {
    const result = run(sheet({ attributes: { FOR: n } }), 'test', () => .98);
    assert.equal(result.test.dice.length, n);
    assert.equal(result.test.total, 35);
  }
});

test('crítico depende do natural e do acerto, inclusive com margem alcançada e CD inalcançável', () => {
  const agent = sheet({ attributes: { FOR: 1 } }, { ...base, attackBonus: 10 });
  for (const [natural, difficulty, critical] of [[15, 30, false], [18, 15, false], [19, 39, true], [20, 30, true], [20, 41, false]]) {
    const result = run(agent, 'full', sequence(natural), difficulty);
    assert.equal(result.critical, critical);
    assert.equal(result.test.threat, natural >= 19);
    assert.equal(result.hit, natural + 20 >= difficulty);
  }
});

test('prévia e execução concordam com a auditoria de 6d8+5 e 1d6, sem multiplicar bônus', () => {
  const agent = sheet();
  const view = attacks.preview(agent, agent.combatAttacks[0]);
  assert.deepEqual([view.normal.min, view.normal.mean, view.normal.max], [8, 17.5, 27]);
  assert.deepEqual([view.critical.min, view.critical.mean, view.critical.max], [12, 35.5, 59]);
  for (const [mode, expected] of [['damage', view.normal], ['critical', view.critical]]) {
    assert.equal(run(agent, mode, () => 0).damage.total, expected.min);
    assert.equal(run(agent, mode, () => .99999).damage.total, expected.max);
  }
  const critical = run(agent, 'critical', () => 0);
  assert.deepEqual(critical.damage.components.map((c) => [c.type, c.formula, c.total]), [['corte', '6d8+5', 11], ['sangue', '1d6', 1]]);
  assert.equal(critical.test, undefined);
  for (const multiplier of [2, 3, 4, 5, 6, 19, 20]) {
    for (const [n, sides] of [[1, 6], [1, 8], [2, 6], [2, 8], [3, 10], [100, 1000]]) {
      const part = { type: 'impacto', formula: `${n}d${sides}` };
      const damage = rules.rollWeaponDamage([part], () => 0, multiplier);
      assert.equal(damage.total, n * multiplier);
      assert.equal(damage.formula, `${n * multiplier}d${sides}`);
    }
  }
});

test('os cinco atributos combinam com todas as 28 perícias e o treino obrigatório é respeitado', () => {
  assert.equal(mechanics.skills.length, 28);
  const trained = Object.fromEntries(mechanics.skills.map(({ key }) => [key, { training: 5, others: 1 }]));
  for (const attribute of motor.keys) for (const { key } of mechanics.skills) {
    const agent = sheet({ attributes: { [attribute]: 3 }, skills: trained }, { ...base, attribute, check: key });
    const { test: result } = run(agent, 'test', () => 0);
    assert.equal(result.total, 12);
    assert.equal(result.dice.length, 3);
  }
  const locked = sheet({}, { ...base, check: 'ocultismo' });
  assert.throws(() => run(locked, 'test', () => 0), /requer treino/);
  assert.equal(run(locked, 'damage', () => 0).damage.total, 8);
});

test('efeitos, sobrecarga, modificadores de equipamento e condições entram uma só vez', () => {
  const agent = sheet({
    attributes: { FOR: 1, PRE: 2 }, skills: { furtividade: { training: 5, others: 2 } }, loadPenalty: 3,
    abilities: [{ id: 'treino', name: 'Treino', effects: [
      { id: 'a', target: 'attribute', key: 'PRE', value: 2 }, { id: 'b', target: 'skill', key: 'furtividade', value: 2 },
      { id: 'c', target: 'damage', value: 2 },
    ] }],
    inventory: [{ id: 'capa', name: 'Capa', weight: 9, quantity: 1, effects: [{ id: 'd', target: 'skill', key: 'furtividade', value: 4 }] }],
    combat: { conditions: [{ id: 'c', name: 'Cansaço', skillKey: 'furtividade', skillDelta: -1, modifier: -2, attribute: 'PRE' }],
      equipment: { capa: { name: 'Capa', modifier: 1 } } },
  }, { ...base, check: 'furtividade', attribute: 'PRE' });
  const { test: roll } = run(agent, 'test', () => 0);
  assert.equal(roll.dice.length, 4);
  assert.equal(roll.skillBonus, 5 + 2 + 2 + 4 - 1 - 2 + 1 - 3);
  assert.equal(roll.total, roll.skillBonus + 6);
  assert.equal(run(agent, 'damage', () => 0).damage.total, 10);
});

test('bônus fixo, atributo de dano, condição manual, só crítico e piso de zero', () => {
  const agent = sheet({}, { ...base, criticalBonus: 2, components: [
    { type: 'corte', formula: 'd6-4', fixed: 1, critical: false },
    { type: 'fogo', formula: '1d4', condition: 'critical', critical: false, attribute: 'FOR' },
    { type: 'frio', formula: '7', condition: 'manual', critical: false },
  ] });
  const view = attacks.preview(agent, agent.combatAttacks[0]);
  assert.deepEqual([view.normal.min, view.normal.mean, view.normal.max], [0, 1, 3]);
  assert.equal(run(agent, 'damage', () => 0).damage.total, 0);
  assert.equal(run(agent, 'critical', () => 0).damage.total, 5);
  assert.equal(run(agent, 'critical', () => 0, null, true).damage.total, 12);
  assert.equal(view.critical.min, 5);
});

test('normalização isola vínculo e cópia, protege texto formatado e recusa dados não autorizados', () => {
  const weapon = { ...base, id: 'espada', spaces: 2, modifications: 'Afiada' };
  const weapons = [weapon];
  const link = attacks.normalize({ id: 'ligado', weaponId: 'espada', attackBonus: 999 }, weapons, image);
  assert.deepEqual(link, { id: 'ligado', weaponId: 'espada', favorite: false });
  const copy = attacks.normalize({ ...attacks.materialize(link, weapons), weaponId: '', id: 'copia' }, weapons, image);
  weapon.attackBonus = 2;
  assert.equal(attacks.materialize(link, weapons).attackBonus, 2);
  assert.equal(copy.attackBonus, 5);
  assert.equal(copy.modifications, 'Afiada');
  assert.equal(mechanics.loadOf({ attacks: weapons, combatAttacks: [link, copy] }).used, 2);
  for (const patch of [{ attackBonus: 1000 }, { attackBonus: 1.5 }, { attribute: 'constructor' }, { id: '__proto__' },
    { criticalAt: 21 }, { multiplier: 21 }, { multiplier: 19.5 }, { multiplier: 0 }, { weaponId: 'ausente' }, { components: [{ type: 'corte', formula: '101d6' }] },
    { components: [{ type: 'corte', formula: '1d8+nome' }] }, { components: [{ type: 'outro', formula: 'd6' }] },
    { components: Array(13).fill(base.components[0]) }]) {
    assert.throws(() => attacks.normalizeList([{ ...base, ...patch }], [], image, true));
  }
  assert.throws(() => attacks.normalizeList([base, base], [], image, true), /identificador/);
  const imported = attacks.normalizeList([{ ...base, description: '<b data-x="1">Texto</b><iframe></iframe>' }, { id: 'ruim' }], [], image);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].description, '<b>Texto</b>');
});
