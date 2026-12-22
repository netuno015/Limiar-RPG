const assert = require('node:assert/strict');
const { test } = require('node:test');
const { skillBonus, defenseFor, boundedResource, parseDice, rollFormula, rollCheck, normalizeResourceSheet,
  resourceValues, applyResourceCommand, reconcileResource, combatBudget, resolveAction, rollWeaponDamage, mechanics, motor, rituals, progression, effectiveNex, trainingIntellect } = require('../assent/regras.js');
const themes = require('../assent/temas.js');
const creatures = require('../assent/ameacas.js');

test('calcula estados de Vida, absorção temporária, cura e limites do modelo de ameaça', () => {
  const hp = { max: 5000, current: 5000, temporary: 40 };
  const damaged = creatures.healthChange(hp, { op: 'damage', amount: 100 });
  assert.deepEqual(damaged, { max: 5000, current: 4940, temporary: 0 });
  assert.deepEqual([5000, 3750, 2500, 1250, 0].map((current) => creatures.health({ max: 5000, current }).id), ['healthy', 'wounded', 'severe', 'critical', 'defeated']);
  assert.equal(creatures.healthChange(damaged, { op: 'damage', amount: 10000 }).current, 0);
  assert.equal(creatures.healthChange(damaged, { op: 'heal', amount: 10000 }).current, 5000);
  assert.throws(() => creatures.normalize({ name: 'Inválida', hp: { max: 5000, current: 5001 } }), /Vida atual/);
  const model = creatures.normalize({ name: 'Ameaça', vd: 500, size: 6, attrs: { FOR: { base: 8, bonus: 2, penalty: 1, temporary: 1 } }, skills: [{ key: 'luta', training: 30 }], phases: [{ name: 'Segunda', threshold: 75 }, { name: 'Terceira', threshold: 25 }] });
  assert.equal(creatures.attribute(model, 'FOR'), 10);
  assert.equal(motor.modifierGrade(creatures.skillTotal(model.skills.find((item) => item.key === 'luta')))[0], 'superior');
  assert.equal(creatures.phaseFor(model, { max: 5000, current: 1000 }), 1);
  assert.equal(creatures.phaseFor(model, hp, 1), 1);
});

test('agrupa dano por tipo, condiciona resistência e arredonda a vulnerabilidade ao fim', () => {
  const { protection } = creatures.normalize({ name: 'Alvo', protection: { immunity: [{ type: 'fogo' }], resistance: [{ type: 'energia', value: 20, when: 'sob a lua' }], vulnerability: [{ type: 'energia', multiplier: 1.5 }] } });
  const parts = [{ type: 'energia', total: 12 }, { type: 'energia', total: 13 }, { type: 'fogo', total: 100 }];
  assert.equal(creatures.adjustDamage(parts, protection, { rounding: 'floor' }, true).total, 7);
  assert.equal(creatures.adjustDamage(parts, protection, { rounding: 'ceil' }, true).total, 8);
  assert.equal(creatures.adjustDamage(parts, protection, { rounding: 'floor' }, false).total, 37);
  assert.equal(creatures.adjustDamage(parts, protection, { order: 'vulnerability-first' }, true).total, 17);
});

test('aplica a progressão padrão, migra o nível zero e mantém o limite máximo dos atributos', () => {
  assert.deepEqual([1, 4, 20].map((level) => progression.derive(level).nex), [5, 20, 99]);
  assert.equal(normalizeResourceSheet({ progress: { level: 0, nex: 0, pd: 0 } }).progress.nex, 5);
  const initial = normalizeResourceSheet({ identity: { class: 'Ocultista' }, attributes: { FOR: 99, PRE: 99 }, progress: { level: 1 } });
  assert.equal(motor.attribute(initial, 'FOR').total, 99);
  assert.equal(mechanics.loadOf(initial).capacity, 495);
  assert.throws(() => applyResourceCommand(initial, { kind: 'progression', patch: { level: 0 } }), /nível/);
  assert.throws(() => applyResourceCommand(initial, { kind: 'progression', patch: { level: 21 } }), /nível/);
  const top = applyResourceCommand(initial, { kind: 'progression', patch: { level: 20 } }).sheet;
  assert.equal(effectiveNex(top), 99);
  assert.equal(motor.difficulty(top).total, 129);
  assert.equal(combatBudget(top), 20);
});

test('bônus manuais e equipados usam o estoque, respeitam o limite e não compartilham ativações com habilidades', () => {
  const item = { id: 'lente', name: 'Lente', quantity: 4, effects: [
    { id: 'luta', target: 'skill', key: 'luta', value: 5 },
    { id: 'percepcao', target: 'skill', key: 'percepcao', value: 3, manual: true, limit: 2, stack: true },
    { id: 'ocultismo', target: 'skill', key: 'ocultismo', value: -2, manual: true, limit: 8, stack: true },
  ] };
  const ability = { id: 'lente', name: 'Treino', mode: 'active', effects: [{ id: 'luta', target: 'skill', key: 'luta', value: 4 }] };
  const skills = { luta: { training: 5, others: 2 }, percepcao: { training: 10, others: 0 }, ocultismo: { training: 10, others: 1 } };
  const snapshot = structuredClone(skills);
  let core = normalizeResourceSheet({ inventory: [item], abilities: [ability], combat: {
    used: { lente: 1 }, conditions: [{ id: 'c', name: 'Dor', skillKey: 'luta', skillDelta: -1 }] } });
  const totals = () => Object.keys(skills).map((key) => motor.skill({ ...core, skills }, key).total);
  const execute = (op) => {
    const result = applyResourceCommand(core, { kind: 'combat', op, id: item.id, name: item.name });
    core = result.sheet;
    return result.event;
  };
  assert.deepEqual(totals(), [6, 10, 11]);
  execute('ability-on');
  assert.deepEqual(totals(), [10, 10, 11]);
  execute('item-on');
  assert.equal(execute('item-on'), null);
  assert.deepEqual(totals(), [10, 16, 5]);
  execute('equip');
  assert.equal(execute('equip'), null);
  assert.deepEqual(totals(), [15, 16, 5]);
  core = normalizeResourceSheet(JSON.parse(JSON.stringify(core)));
  assert.deepEqual(totals(), [15, 16, 5]);
  execute('item-off');
  assert.deepEqual(totals(), [15, 10, 11]);
  execute('item-on');
  execute('unequip');
  assert.deepEqual(core.combat.activeItems, []);
  assert.deepEqual(totals(), [10, 10, 11]);
  execute('ability-off');
  assert.deepEqual(totals(), [6, 10, 11]);
  assert.deepEqual(skills, snapshot);
  execute('item-on');
  core = normalizeResourceSheet({ ...core, inventory: [], abilities: [ability] });
  assert.deepEqual(core.combat.activeItems, []);
  assert.deepEqual(totals(), [6, 10, 11]);
  assert.throws(() => execute('item-on'), /bônus manuais/);
});

test('valida perícias, valores, sinalizadores, estoque e identificadores de efeitos de itens', () => {
  const bonus = { id: 'b', target: 'skill', key: 'luta', value: 5, manual: true };
  const item = { id: 'a', name: 'Luva', quantity: 1, effects: [bonus] };
  for (const patch of [{ key: 'constructor' }, { key: [] }, { value: '5' }, { value: 1.5 }, { value: -1000 },
    { stack: 1 }, { equipped: 'não' }, { manual: [] }, { op: ['add'] }, { limit: 0 }, { limit: 1000 }, { condition: 'outra' }]) {
    assert.throws(() => motor.inventoryItem({ ...item, effects: [{ ...bonus, ...patch }] }));
  }
  assert.throws(() => motor.inventoryItem({ ...item, effects: [bonus, bonus] }));
  const core = normalizeResourceSheet({ inventory: [item], combat: { used: { a: 1 }, activeItems: ['a', 'b', 'a'] } });
  assert.deepEqual(core.combat.activeItems, []);
  assert.throws(() => applyResourceCommand(core, { kind: 'combat', op: 'item-on', id: 'a' }), /estoque/);
  assert.throws(() => applyResourceCommand(core, { kind: 'combat', op: 'item-on', id: '__proto__' }));
});

test('recalcula atributos e perícias de efeitos ativos e equipamentos sem acumular duplicatas', () => {
  const ability = { id: 'forca', name: 'Força ritual', mode: 'active', cost: 1, effects: [{ id: 'for', target: 'attribute', key: 'FOR', op: 'add', value: 2, duration: 1 }, { id: 'int', target: 'attribute', key: 'INT', value: 10, duration: 1 }, { id: 'luta', target: 'skill', key: 'luta', value: 5, duration: 1 }] };
  const belt = { id: 'cinto', name: 'Cinto', quantity: 3, effects: [{ id: 'forca', target: 'attribute', key: 'FOR', op: 'add', value: 2, stack: true, limit: 3, ceiling: 5 }] };
  const base = normalizeResourceSheet({ identity: { class: 'Ocultista' }, attributes: { FOR: 3, INT: 1, PRE: 5 }, progress: { level: 10 }, abilities: [ability], inventory: [belt] });
  const on = applyResourceCommand(base, { kind: 'combat', op: 'ability-on', id: ability.id }).sheet;
  const reopened = normalizeResourceSheet(JSON.parse(JSON.stringify(on)));
  assert.equal(motor.attribute(reopened, 'FOR').total, 5);
  assert.equal(motor.attribute(reopened, 'INT').total, 11);
  assert.equal(trainingIntellect(reopened), 1);
  assert.equal(motor.skill({ ...reopened, skills: { luta: { training: 10, others: 1 } } }, 'luta').total, 16);
  assert.throws(() => applyResourceCommand(reopened, { kind: 'combat', op: 'ability-on', id: ability.id }), /limite/i);
  const equipped = applyResourceCommand(reopened, { kind: 'combat', op: 'equip', id: belt.id, name: belt.name }).sheet;
  assert.equal(motor.attribute(equipped, 'FOR').total, 10);
  const unequipped = applyResourceCommand(equipped, { kind: 'combat', op: 'unequip', id: belt.id }).sheet;
  assert.equal(motor.attribute(unequipped, 'FOR').total, 5);
  const expired = applyResourceCommand(unequipped, { kind: 'combat', op: 'next-turn' }).sheet;
  assert.equal(motor.attribute(expired, 'FOR').total, 3);
  assert.equal(motor.attribute(applyResourceCommand(on, { kind: 'combat', op: 'ability-off', id: ability.id }).sheet, 'FOR').total, 3);
  assert.deepEqual([-1, 0, 5, 10, 15, 16, 30].map((value) => motor.modifierGrade(value)[2]), ['#F87171', '#A1A1AA', '#22C55E', '#3B82F6', '#F97316', '#EF4444', '#EF4444']);
});

test('calcula DT pelo limite, dados por versão e requisitos de conjuração', () => {
  const sheet = normalizeResourceSheet({ identity: { class: 'Ocultista' }, attributes: { PRE: 5 }, progress: { level: 10 } });
  assert.equal(motor.difficulty(sheet).total, 25);
  const spent = applyResourceCommand(sheet, { kind: 'combat', op: 'spend', amount: 3 }).sheet;
  assert.equal(motor.difficulty(spent).total, 25);
  const changed = applyResourceCommand(spent, { kind: 'combat', op: 'add-condition', id: 'dt', name: 'Foco', turns: 1, dtDelta: 2, attribute: 'PRE', attributeDelta: 1 }).sheet;
  assert.equal(motor.difficulty(changed).total, 28);
  const ritual = rituals.normalize({ id: 'lampejo', name: 'Lampejo', element: 'energia', circle: 3, effectText: '<b>Energia</b><span onclick="invalido" style="color:#FF0000">texto</span>',
    versions: { normal: { formula: '2d6', modifier: 2, cost: 1 }, discente: { formula: '4d6', modifier: 4, type: 'energia', cost: 3 }, verdadeiro: { formula: '6d6', modifier: 6, cost: 6, requirements: { level: 15 } } } }, parseDice);
  assert.equal(ritual.effectText, '<b>Energia</b><span style="color:#FF0000">texto</span>');
  assert.deepEqual(rituals.diceStats('2d6+2', parseDice), { min: 4, max: 14, mean: 9, variance: 70 / 12 });
  const cast = rituals.cast(sheet, ritual, 'discente', { parseDice, effectiveNex });
  assert.equal(resolveAction(sheet, cast, () => 0).damage.components[0].total, 8);
  assert.throws(() => resolveAction(sheet, rituals.cast(sheet, ritual, 'verdadeiro', { parseDice, effectiveNex })), /Nível mínimo 15/);
  assert.throws(() => motor.inventoryItem({ weight: 1.5 }), /inteiro/);
  assert.equal(motor.inventoryItem({ weight: 1.5 }, true).weight, 1.5);
  assert.equal(motor.inventoryItem({ category: 'IV', weight: 0 }).category, 4);
});

test('deriva a carga de FOR, estoque consumido, armas e efeitos sem duplicar espaços', () => {
  const bag = { id: 'bag', weight: 4, quantity: 3 };
  const sheet = { attributes: { FOR: 2 }, inventory: [bag, bag], attacks: [{ id: 'axe', spaces: 2 }], combat: { used: { bag: 1 } } };
  assert.deepEqual(mechanics.loadOf(sheet), { base: 10, capacityBonus: 0, capacity: 10, used: 10, excess: 0, percent: 100, status: 'high', overloaded: false });
  sheet.attributes.FOR = 4;
  assert.equal(mechanics.loadOf(sheet).capacity, 20);
  assert.equal(mechanics.loadOf(sheet).status, 'normal');
  sheet.attributes.FOR = 0;
  assert.equal(mechanics.loadOf(sheet).percent, null);
  assert.equal(mechanics.loadOf(sheet).excess, 10);
  assert.equal(sheet.inventory[0].quantity, 3);
  sheet.attributes.FOR = 11;
  sheet.loadAdjustment = -2;
  sheet.abilities = [{ id: 'carry', carryBonus: 5 }, { id: 'carry', carryBonus: 5 }, { id: 'vest', carryBonus: 2 }];
  sheet.combat.equipment = { vest: { carryBonus: 2 }, belt: { carryBonus: 4 } };
  assert.equal(mechanics.loadOf(sheet).capacity, 64);
  assert.equal(mechanics.loadOf({ attributes: { FOR: 2 }, inventory: [{ weight: 6 }] }).status, 'medium');
});

test('distribui perícias de INT 3 por classe e preserva treinos adicionais e suas fontes', () => {
  assert.equal(mechanics.skillAllowance('Combatente', 3).selectable, 4);
  assert.equal(mechanics.skillAllowance('Especialista', 3).selectable, 10);
  const plan = { selected: ['luta', 'ocultismo', 'investigacao'], origin: ['ocultismo', 'investigacao'] };
  const occult = mechanics.skillAllowance('Ocultista', 3, plan);
  assert.equal(occult.selectable, 6);
  assert.deepEqual(occult.mandatory, ['ocultismo', 'vontade']);
  assert.deepEqual(occult.chosen, ['luta']);
  assert.throws(() => mechanics.validateTrainingPlan({ selected: ['luta', 'luta'], origin: [] }, 'Combatente', 1), /repetidas/);
  assert.throws(() => mechanics.validateTrainingPlan({ selected: ['luta', 'artes'], origin: [] }, 'Combatente', 0), /Remova 1/);
  const skills = mechanics.skillTraining({ luta: { training: 10, others: 2, manualSource: 'Progressão' } }, 'Ocultista', 3, plan);
  assert.deepEqual(skills.ocultismo.sources, ['Classe', 'Origem']);
  assert.deepEqual(skills.investigacao.sources, ['Origem', 'Livre escolha']);
  assert.equal(skills.vontade.training, 5);
  const lowered = mechanics.skillTraining(skills, 'Combatente', 0, { selected: [], origin: [] });
  assert.equal(skillBonus(lowered.luta), 12);
  assert.deepEqual(lowered.luta.sources, ['Progressão']);
  for (const [rank, color] of [[0, '#A1A1AA'], [5, '#22C55E'], [10, '#3B82F6'], [15, '#F97316']]) assert.equal(mechanics.trainingRank(rank)[2], color);
});

test('rola componentes, agrupa resistência e aplica a vulnerabilidade na ordem da mesa', () => {
  const components = [{ type: 'corte', formula: '1d6+2' }, { type: 'corte', formula: '1d4' }, { type: 'sangue', formula: '6', critical: false }, { type: 'energia', formula: '3' }];
  const hit = rollWeaponDamage(components, () => 0, 2);
  assert.deepEqual(hit.components.map(({ type, total }) => [type, total]), [['corte', 4], ['corte', 2], ['sangue', 6], ['energia', 3]]);
  assert.equal(hit.total, 15);
  const profile = { corte: { resistance: 2, vulnerable: true }, energia: { immune: true } };
  assert.equal(mechanics.adjustDamage(hit.components, profile, { multiplier: 1.5, order: 'resist-first' }).total, 12);
  assert.equal(mechanics.adjustDamage(hit.components, profile, { multiplier: 2, order: 'vulnerability-first' }).total, 16);
  const critical = rollWeaponDamage([{ type: 'corte', formula: '2d8' }, { type: 'sangue', formula: '1d6', critical: false }], () => 0, 3);
  assert.deepEqual(critical.components.map((part) => part.total), [6, 1]);
  assert.equal(mechanics.threatChance(19, 1).toFixed(2), '10.00');
  assert.equal(mechanics.threatChance(19, 2).toFixed(2), '19.00');
  const legacy = resolveAction(occultist(), { name: 'Ataque antigo', kind: 'attack', attribute: 'AGI', threshold: 2, criticalEffect: '30', components }, () => .99);
  assert.equal(legacy.critical, true);
  assert.equal(legacy.damage.components[0].total, 30);
});

test('normaliza HEX, RGB e HSL e rejeita propriedades desconhecidas de tema', () => {
  assert.equal(themes.color('#a84c'), '#AA8844CC');
  assert.equal(themes.color('rgb(0 255 127 / 50%)'), '#00FF7F80');
  assert.equal(themes.color('hsl(240, 100%, 50%)'), '#0000FF');
  assert.equal(themes.color('url(bad)'), null);
  assert.throws(() => themes.validate({ colors: { unknown: '#000' } }), /desconhecida/);
  assert.throws(() => themes.validate({ opacity: { card: 101 } }), /inválido/);
  assert.throws(() => themes.validateLibrary({ ...themes.empty(), characters: { any: 'excluded' } }), /excluído/);
});

function occultist(hp = 26) {
  return normalizeResourceSheet({ identity: { name: 'Player', class: 'Ocultista' }, attributes: { VIG: 2, PRE: 2 },
    progress: { level: 4 }, resources: { hp: { current: hp } } });
}

test('calcula bônus, defesa, bloqueio e esquiva', () => {
  assert.equal(skillBonus({ training: 5, others: 2 }), 7);
  const agent = {
    attributes: { AGI: 2 }, defense: { equipment: 0, others: 0 },
    skills: { reflexos: { training: 5, others: 0 }, fortitude: { training: 5, others: 0 } },
  };
  assert.deepEqual(defenseFor(agent), { defense: 12, dodge: 17, block: 5 });
  agent.defense.equipment = 3;
  agent.skills.reflexos.others = -2;
  assert.deepEqual(defenseFor(agent), { defense: 15, dodge: 18, block: 5 });
});

test('mantém os recursos no intervalo permitido', () => {
  assert.equal(boundedResource(-4, 26), 0);
  assert.equal(boundedResource(30, 26), 26);
  assert.equal(boundedResource(20, 26), 20);
});

test('valida as fórmulas e limita a quantidade de dados', () => {
  assert.equal(parseDice(' 2D20 + 5 ').text, '2d20+5');
  assert.equal(parseDice('d6+2d4−1').terms.length, 3);
  for (const formula of ['alert(1)', '(2d20)+5', '2d20++5', '0d6', '2d1', '100d6+d6', '1d1001']) {
    assert.throws(() => parseDice(formula), Error);
  }
  assert.equal(rollFormula('d6+2d4-1', () => .5).total, 9);
});

test('usa o maior dado no teste e o menor com atributo zero', () => {
  const sequence = (values) => () => values.shift();
  assert.equal(rollCheck(4, 7, 2, sequence([0, .2, .9, .4])).total, 24);
  assert.equal(rollCheck(0, 1, 0, sequence([0, .9])).total, 2);
});

test('VIG retroativo aumenta Vida cheia ou ferida, e a redução corta o excesso', () => {
  const increase = { kind: 'progression', patch: { attributes: { VIG: 3 } } };
  const { sheet } = applyResourceCommand(occultist(), increase);
  assert.deepEqual(resourceValues(sheet).hp, { current: 30, max: 30 });
  assert.deepEqual(resourceValues(applyResourceCommand(occultist(10), increase).sheet).hp, { current: 14, max: 30 });
  const decrease = applyResourceCommand(sheet, { kind: 'progression', patch: { attributes: { VIG: 2 } } });
  assert.deepEqual(resourceValues(decrease.sheet).hp, { current: 26, max: 26 });
  assert.deepEqual(resourceValues(decrease.sheet).determination, { current: 33, max: 33 });
  assert.equal(decrease.sheet.resources.hp.max, undefined);
});

test('aplica PRE, nível, bônus e a fórmula configurada pela mesma regra', () => {
  const { sheet } = applyResourceCommand(occultist(), { kind: 'progression', patch: { level: 5, attributes: { PRE: 3 }, bonuses: { hp: 2, determination: -5 } } });
  assert.deepEqual(resourceValues(sheet), { hp: { current: 32, max: 32 }, determination: { current: 42, max: 42 } });
  const revised = applyResourceCommand(sheet, { kind: 'progression', patch: { formula: { hp: { base: 12, perLevel: 2 }, determination: { base: 0, perLevel: 0 } } } });
  assert.deepEqual(resourceValues(revised.sheet).determination, { current: 10, max: 10 });
  assert.throws(() => applyResourceCommand(sheet, { kind: 'progression', patch: { attributes: { PRE: 100 } } }), /entre 0 e 99/);
});

test('migra máximos manuais para bônus preservando o valor e as fichas sem fórmula', () => {
  const legacy = { ...occultist(), bonuses: undefined, resources: { hp: { current: 19, max: 29 }, determination: { current: 2, max: 30 } } };
  const migrated = normalizeResourceSheet(legacy);
  assert.deepEqual(migrated.bonuses, { hp: 3, determination: -3 });
  assert.deepEqual(resourceValues(migrated), legacy.resources);
  const other = normalizeResourceSheet({ identity: { name: 'A', class: 'Outra' }, resources: { hp: { current: 10, max: 12 } } });
  assert.deepEqual(resourceValues(other).hp, { current: 10, max: 12 });
});

test('reconciliação mantém o intervalo em todas as políticas', () => {
  for (const policy of ['follow-delta', 'clamp-only', 'full-heal']) {
    for (let current = -2; current < 32; current++) {
      for (let previousMax = 0; previousMax <= 30; previousMax++) {
        for (let nextMax = 0; nextMax <= 30; nextMax++) {
          const next = reconcileResource({ current, max: previousMax }, nextMax, policy);
          assert.ok(next.current >= 0 && next.current <= next.max);
        }
      }
    }
  }
});

test('desfaz e refaz mudanças persistidas sem sobrescrever recurso independente', () => {
  const entries = [];
  let sheet = occultist(10);
  function apply(command) {
    const result = applyResourceCommand(sheet, command, entries);
    sheet = result.sheet;
    if (result.event) entries.push({ ...result.event, id: String(entries.length + 1) });
  }
  apply({ kind: 'resource', key: 'hp', mode: 'delta', value: -5 });
  apply({ kind: 'resource', key: 'determination', mode: 'delta', value: -3 });
  apply({ kind: 'undo', key: 'hp', targetId: '1' });
  assert.deepEqual(resourceValues(sheet), { hp: { current: 10, max: 26 }, determination: { current: 30, max: 33 } });
  apply({ kind: 'redo', key: 'hp', targetId: '1' });
  assert.equal(resourceValues(sheet).hp.current, 5);
  apply({ kind: 'progression', patch: { attributes: { VIG: 3 } } });
  apply({ kind: 'undo' });
  assert.deepEqual(resourceValues(sheet).hp, { current: 5, max: 26 });
  apply({ kind: 'redo' });
  assert.deepEqual(resourceValues(sheet).hp, { current: 9, max: 30 });
});

test('automatiza dano reduzido, cura, gastos, duração e consumo sem ultrapassar limites', () => {
  let sheet = occultist();
  function combat(op, fields = {}) { sheet = applyResourceCommand(sheet, { kind: 'combat', op, ...fields }).sheet; }
  combat('damage', { amount: 9, reduction: 4 });
  assert.equal(resourceValues(sheet).hp.current, 21);
  combat('add-condition', { id: 'cond-01', name: 'Abalado', turns: 1 });
  combat('add-condition', { id: 'cond-02', name: 'Marcado', turns: null });
  combat('spend', { amount: 3 });
  assert.equal(combatBudget(sheet), 1);
  assert.throws(() => combat('spend', { amount: 2 }), /limite de PD/);
  combat('next-turn');
  assert.equal(combatBudget(sheet), 4);
  assert.deepEqual(sheet.combat.conditions.map(({ name }) => name), ['Marcado']);
  combat('use-item', { id: 'kit', name: 'Kit', stock: 1, hp: 99, determination: 2 });
  assert.deepEqual(resourceValues(sheet), { hp: { current: 26, max: 26 }, determination: { current: 32, max: 33 } });
  assert.throws(() => combat('use-item', { id: 'kit', name: 'Kit', stock: 1, hp: 2, determination: 0 }), /estoque/);
});

test('resolve acerto, erro, crítico configurável e custo sem mutar a ficha', () => {
  const sheet = occultist();
  const command = { kind: 'attack', name: 'Ataque de teste', attribute: 'AGI', bonus: 4, cost: 2, difficulty: 21, effect: '1d6+1', criticalEffect: '2d6+1', threshold: 19 };
  const critical = resolveAction(sheet, command, () => .99);
  assert.equal(critical.test.total, 24);
  assert.equal(critical.critical, true);
  assert.equal(critical.damage.total, 13);
  const miss = resolveAction(sheet, command, () => 0);
  assert.equal(miss.hit, false);
  assert.equal(miss.damage, null);
  assert.equal(sheet.resources.determination.current, 33);
  assert.throws(() => resolveAction(sheet, { ...command, cost: 5 }), /limite de PD/);
});

test('recalcula uma tabela de progressão e mantém ajustes legítimos nas duas direções', () => {
  const starter = occultist();
  const rules = [{ level: 1, nex: 0, pd: 1, benefits: [] }, { level: 4, nex: 13, pd: 4, benefits: ['Treinamento'] }, { level: 5, nex: 21, pd: 6, benefits: ['Treinamento', 'Recurso'] }];
  const veteran = applyResourceCommand(starter, { kind: 'progression', patch: { level: 5, progressionRules: rules, nexBonus: 2, pdBonus: 1 } }).sheet;
  assert.deepEqual(veteran.progress, { level: 5, nex: 23, pd: 7, benefits: ['Treinamento', 'Recurso'] });
  const lowered = applyResourceCommand(veteran, { kind: 'progression', patch: { level: 4 } }).sheet;
  assert.deepEqual(lowered.progress, { level: 4, nex: 15, pd: 5, benefits: ['Treinamento'] });
});

test('999 de Vida é permitido desde o nível 1 e permanece ao mudar o nível', () => {
  const base = applyResourceCommand(occultist(), { kind: 'progression', patch: { level: 1, hpMax: 999 } }).sheet;
  assert.deepEqual(resourceValues(base).hp, { current: 999, max: 999 });
  assert.equal(resourceValues(applyResourceCommand(base, { kind: 'progression', patch: { level: 8 } }).sheet).hp.max, 999);
  assert.throws(() => applyResourceCommand(base, { kind: 'progression', patch: { hpMax: 1000 } }), /entre 1 e 999/);
  assert.deepEqual(resourceValues(applyResourceCommand(base, { kind: 'progression', patch: { hpMax: 10 } }).sheet).hp, { current: 10, max: 10 });
});

test('aplica e expira modificadores de condições e equipamentos sem mudar os atributos', () => {
  const { rollSheetCheck } = require('../assent/regras.js');
  let sheet = occultist();
  const command = (op, data) => { sheet = applyResourceCommand(sheet, { kind: 'combat', op, ...data }).sheet; };
  command('add-condition', { id: 'distracao', name: 'Distraído', turns: 1, attribute: 'AGI', modifier: -2 });
  command('equip', { id: 'luvas', name: 'Luvas', attribute: 'AGI', modifier: 3 });
  assert.equal(rollSheetCheck(sheet, 'AGI', 0, 0, () => .45).total, 11);
  command('next-turn', {});
  assert.equal(rollSheetCheck(sheet, 'AGI', 0, 0, () => .45).total, 13);
  command('unequip', { id: 'luvas' });
  assert.equal(rollSheetCheck(sheet, 'AGI', 0, 0, () => .45).total, 10);
  assert.equal(sheet.attributes.AGI, 1);
});
