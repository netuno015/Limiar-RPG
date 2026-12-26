(() => {
  'use strict';
  const mechanics = typeof module !== 'undefined' && module.exports ? require('./mecanicas.js') : window.LimiarMecanicas;
  const keys = Object.keys(mechanics.attributes);
  const own = (obj, key) => Object.hasOwn(obj || {}, key);
  const text = (value, cap = 4000) => typeof value === 'string' ? value.trim().slice(0, cap) : '';
  const safeId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.trunc(value)));
  function integer(value, low, high, label, fallback = 0) {
    if (value == null || value === '') return fallback;
    if (!Number.isSafeInteger(value) || value < low || value > high) throw new Error(`${label} deve ser um número inteiro entre ${low} e ${high}.`);
    return value;
  }

  const targets = { attribute: 'Atributo', skill: 'Perícia', hp: 'Vida máxima', determination: 'Determinação máxima', defense: 'Defesa', nex: 'NEX', dt: 'DT de ritual', damage: 'Dano', movement: 'Deslocamento (m)' };
  const operations = { add: 'Adicionar', subtract: 'Subtrair', multiply: 'Multiplicar' };
  const legacyOperations = { min: 'Mínimo antigo', max: 'Máximo antigo' };
  const operationLabel = (op) => own(operations, op) ? operations[op] : legacyOperations[op];
  const effectLimit = 16;
  const manualSkill = (effect) => effect.target === 'skill' && effect.manual === true && !effect.duration;
  const hasManualSkills = (item) => item.consumable !== 'sim' && Array.isArray(item.effects) && item.effects.some(manualSkill);
  const abilityTypes = { class: 'Classe', origin: 'Origem', path: 'Trilha', paranormal: 'Poder paranormal', other: 'Geral' };
  const requirements = (input = {}) => ({ level: integer(input.level, 0, 999, 'Nível mínimo'), nex: integer(input.nex, 0, 100, 'NEX mínimo'), attribute: keys.includes(input.attribute) ? input.attribute : '', value: integer(input.value, 0, 99, 'Atributo mínimo'), notes: text(input.notes, 2000) });

  function effects(raw = []) {
    if (!Array.isArray(raw) || raw.length > effectLimit) throw new Error(`Use até ${effectLimit} efeitos em cada registro.`);
    const ids = new Set();
    return raw.map((effect) => {
      const { id, target, key = '', op = 'add', condition = 'always' } = effect || {};
      if (!safeId(id) || ids.has(id) || typeof target !== 'string' || !own(targets, target) || typeof op !== 'string' ||
          !own(operations, op) && !own(legacyOperations, op) || !['always', 'wounded', 'equipped'].includes(condition)) throw new Error('Confira o tipo, a operação e a condição de cada efeito.');
      ids.add(id);
      if (target === 'attribute' && !keys.includes(key) || target === 'skill' && !mechanics.skillIndex.has(key)) throw new Error('Selecione o atributo ou a perícia do efeito.');
      return { id, target, key: ['attribute', 'skill'].includes(target) ? key : '', op, condition, value: integer(effect.value, op === 'multiply' ? 0 : -999, op === 'multiply' ? 10 : 999, 'Valor do efeito'),
        duration: integer(effect.duration, 0, 999, 'Duração'), limit: integer(effect.limit, 1, 999, 'Limite de aplicações', 1), ceiling: integer(effect.ceiling, 0, 999, 'Teto de bônus', 0), stack: effect.stack === true, equipped: effect.equipped !== false, manual: effect.manual === true };
    });
  }

  function equipmentEffects(raw = []) {
    return effects(raw).map((effect, index) => {
      if (effect.target !== 'skill') return effect;
      const input = raw[index];
      if (!Number.isSafeInteger(input.value)) throw new Error('Informe um valor inteiro para o bônus de perícia.');
      for (const flag of ['manual', 'equipped', 'stack']) {
        if (own(input, flag) && typeof input[flag] !== 'boolean') throw new Error('Confira a ativação e a acumulação do bônus de perícia.');
      }
      if (!effect.manual) effect.equipped = true;
      else if (!own(input, 'equipped')) effect.equipped = false;
      return effect;
    });
  }

  // A origem é independente do nome editável e nunca contém código ou expressões.
  function powerSource(data) {
    if (!data || !safeId(data.key)) return {};
    const element = ['sangue','morte','energia','conhecimento','medo'].includes(data.element) ? data.element : '';
    return { power: { key: data.key, element, enhanced: data.enhanced === true,
      choice: text(data.choice, 160), path: text(data.path, 80), job: text(data.job, 40) } };
  }

  function power(sheet, key, choice) {
    const list = sheet.effectSources?.abilities || sheet.abilities || [];
    return list.find(item => item.power?.key === key && (choice === undefined || item.power.choice === choice)
      && !requirementFailures(sheet, item.requirements || {}, sheet.attributes, sheet.progress).length)?.power;
  }

  function ability(input, rich, plain) {
    const structured = Array.isArray(input.effects);
    return { id: input.id, name: text(input.name, 120), category: own(abilityTypes, input.category) ? input.category : 'other', mode: input.mode === 'active' ? 'active' : 'passive',
      cost: integer(input.cost, 0, 999, 'Custo'), requirements: requirements(input.requirements), execution: text(input.execution, 120), duration: text(input.duration, 120),
      description: structured ? rich(input.description) : plain(input.description ?? input.notes), notes: structured ? rich(input.notes) : '',
      favorite: input.favorite === true, effects: effects(structured ? input.effects : []), ...powerSource(input.power), ...(Number.isInteger(input.carryBonus) ? { carryBonus: input.carryBonus } : {}) };
  }

  function inventoryItem(input, legacy = false) {
    const weight = input.weight ?? 0;
    const legacyWeight = legacy && typeof weight === 'number' && Number.isFinite(weight) && weight >= 0 && weight <= 99999 && !Number.isInteger(weight);
    const category = mechanics.category(input.category);
    return { id: input.id, name: text(input.name, 120), schema: legacyWeight ? 1 : 2, category, ...(category ? {} : { legacyCategory: text(input.legacyCategory ?? input.category, 120) }),
      weight: legacyWeight ? weight : integer(weight, 0, 99999, 'Carga por unidade'), quantity: integer(input.quantity, 1, 999, 'Quantidade', 1), favorite: input.favorite === true,
      consumable: input.consumable === 'sim' ? 'sim' : '', carryBonus: integer(input.carryBonus, -99, 999, 'Ajuste de carga'), restoreHp: integer(input.restoreHp, 0, 999, 'Vida recuperada'), restorePd: integer(input.restorePd, 0, 999, 'Determinação recuperada'),
      modifier: integer(input.modifier, -30, 30, 'Modificador de teste'), defense: integer(input.defense, -30, 30, 'Defesa'), attribute: keys.includes(input.attribute) ? input.attribute : '', notes: text(input.notes), effects: equipmentEffects(input.effects ?? []) };
  }

  function requirementFailures(sheet, req, attributes, progress = sheet.progress) {
    return [req.level > progress.level && `Nível mínimo ${req.level}`, req.nex > progress.nex && `NEX mínimo ${req.nex}%`, req.attribute && req.value > attributes[req.attribute] && `${req.attribute} mínimo ${req.value}`].filter(Boolean);
  }

  function effectSources(raw) {
    if (!Array.isArray(raw.abilities) && !Array.isArray(raw.inventory)) {
      const saved = raw.effectSources || {};
      return effectSources({ abilities: saved.abilities || [], inventory: saved.items || [] });
    }
    const limited = (records) => Array.isArray(records) ? records.filter((item) => safeId(item?.id) && (item.mode === 'active' || safeId(item.power?.key) || Array.isArray(item.effects) && item.effects.length)).slice(0, 200) : [];
    return { abilities: limited(raw.abilities).map((item) => ({ id: item.id, name: text(item.name, 120), ...powerSource(item.power), category: own(abilityTypes, item.category) ? item.category : 'other', mode: item.mode === 'active' ? 'active' : 'passive', cost: integer(item.cost, 0, 999, 'Custo'), requirements: requirements(item.requirements), effects: effects(item.effects || []) })),
      items: limited(raw.inventory).map((item) => ({ id: item.id, name: text(item.name, 120), quantity: integer(item.quantity, 0, 999, 'Quantidade', 1),
        ...(item.consumable === 'sim' ? { consumable: 'sim' } : {}), effects: equipmentEffects(item.effects) })) };
  }

  function activeEffects(sheet, permanent = false) {
    const source = sheet.effectSources || effectSources(sheet);
    const combat = sheet.combat || {};
    const stats = sheet.attributes || {};
    const hp = sheet.resources?.hp?.current;
    const wounded = Number.isFinite(hp) && Number.isFinite(combat.woundReference) && hp < combat.woundReference;
    const items = [...source.abilities.map((item) => ({ ...item, group: item.category === 'origin' ? 'Origem' : 'Habilidade' })), ...source.items.map((item) => ({ ...item, group: 'Equipamento' }))];
    const seen = new Set();
    const activeItems = new Set(combat.activeItems || []);
    const modifications = items.flatMap((item) => {
      const isItem = item.group === 'Equipamento';
      const equipped = own(combat.equipment, item.id);
      const activated = own(combat.activations, item.id) ? combat.activations[item.id] : [];
      if (!isItem && requirementFailures(sheet, item.requirements, stats, sheet.progress).length) return [];
      return item.effects.flatMap((effect) => {
        const identity = `${item.group}:${item.id}:${effect.id}`;
        if (seen.has(identity)) return [];
        seen.add(identity);
        const automatic = !effect.manual && item.mode !== 'active' && !effect.duration;
        const temporary = !automatic || isItem || effect.condition === 'wounded';
        if (permanent && temporary || effect.condition === 'wounded' && !wounded || effect.condition === 'equipped' && !equipped || isItem && effect.equipped && !equipped) return [];
        if (isItem && !automatic && !(manualSkill(effect) && item.consumable !== 'sim' && activeItems.has(item.id))) return [];
        const count = isItem ? mechanics.itemStock(sheet, item) : automatic ? 1 :
          activated.filter((entry) => !effect.duration || entry.age < effect.duration).length;
        if (!count) return [];
        return [{ ...effect, source: item.name, group: item.group, identity, temporary, count: Math.min(effect.stack ? effect.limit : 1, count) }];
      });
    });
    // Recalcular por marco mantém o valor original de Vida, PE, Treino e Outros.
    const steps = Math.min(20, sheet.progress?.nex >= 99 ? 20 : Math.floor((sheet.progress?.nex || 0) / 5));
    const origin = sheet.trainingPlan?.originId;
    const grant = (target,value,source) => modifications.push({ target, value, source, group:'Origem', key:'', op:'add', count:1, temporary:false });
    if (origin === 'desgarrado') grant('hp',steps,'Calejado');
    if (origin === 'policial') grant('defense',2,'Patrulha');
    if (origin === 'universitario') grant('determination',Math.ceil(steps/2),'Dedicação');
    const injured = Number.isFinite(hp) && hp > 0 && hp * 2 <= combat.woundReference;
    const handled = new Set();
    for (const item of source.abilities) {
      const ref = item.power;
      if (!ref || handled.has(ref.key) || requirementFailures(sheet, item.requirements, stats, sheet.progress).length) continue;
      handled.add(ref.key);
      const add = (target, value, key = '', temporary = false) => {
        if (value && (!permanent || !temporary)) modifications.push({ target, key, value, op: 'add', count: 1,
          source: item.name, group: 'Habilidade', temporary });
      };
      switch (ref.key) {
        case 'sangue-de-ferro':
          add('hp', 2 * steps);
          if (ref.enhanced) add('skill', 5, 'fortitude');
          break;
        case 'sangue-fervente':
          if (injured) add('attribute', ref.enhanced ? 2 : 1, combat.ferver || (ref.choice === 'AGI' ? 'AGI' : 'FOR'), true);
          break;
        case 'potencial-aprimorado': add('determination', steps * (ref.enhanced ? 2 : 1)); break;
        case 'casca-grossa': add('hp', steps); break;
        case 'inquebravel': if (injured) add('defense', 5, '', true); break;
        case 'precognicao': case 'reflexos-defensivos':
          add('defense', 2);
          for (const skill of ['fortitude','reflexos','vontade']) add('skill', 2, skill);
          break;
        case 'sensitivo':
          for (const skill of ['diplomacia','intimidacao','intuicao']) add('skill', 5, skill);
          break;
        case 'campo-protetor':
          if (ref.enhanced) add('skill', 5, 'reflexos');
          if (combat.activations?.[item.id]?.length) add('defense', 5, '', true);
          break;
        case 'visao-do-oculto': add('skill', 5, 'percepcao'); break;
        case 'iniciativa-aprimorada': add('skill', 5, 'iniciativa'); break;
        case 'gatuno': add('skill', 5, 'atletismo'); add('skill', 5, 'crime'); break;
        case 'rituais-eficientes': add('dt', 5); break;
      }
    }
    if (!permanent) for (const condition of combat.conditions || []) {
      const options = [['attribute', condition.attribute, condition.attributeDelta], ['skill', condition.skillKey, condition.skillDelta], ['dt', '', condition.dtDelta]];
      for (const [target, key, value] of options) if (value && (target === 'dt' || key)) modifications.push({ target, key, op: 'add', value, source: condition.name, group: 'Condição', count: 1, temporary: true });
    }
    return modifications;
  }

  function calculate(base, list, target, key = '') {
    const lines = [];
    let running = base;
    const matching = list.filter((entry) => entry.target === target && entry.key === key);
    for (const operation of ['add', 'subtract', 'multiply', 'min', 'max']) {
      for (const item of matching.filter(({ op }) => op === operation)) {
        const before = running;
        const value = item.ceiling && ['add', 'subtract'].includes(operation) ? Math.sign(item.value) * Math.min(item.ceiling, Math.abs(item.value * item.count)) : item.value * item.count;
        if (operation === 'add') running += value;
        if (operation === 'subtract') running -= value;
        if (operation === 'multiply') running *= item.value ** Math.min(8, item.count);
        if (operation === 'min') running = Math.max(running, item.value);
        if (operation === 'max') running = Math.min(running, item.value);
        running = clamp(running, -9999999, 9999999);
        lines.push({ label: item.source, group: item.group, value: running - before, temporary: item.temporary });
      }
    }
    return { total: running, lines };
  }

  function attributeAdjustments(input = {}) {
    return Object.fromEntries(keys.map((key) => [key, { manual: integer(input[key]?.manual, -999, 999, 'Ajuste manual'), penalty: integer(input[key]?.penalty, 0, 999, 'Penalidade') }]));
  }
  function attribute(sheet, key, permanent = false) {
    const base = sheet.attributes?.[key] ?? 0;
    const { manual = 0, penalty = 0 } = sheet.attributeAdjustments?.[key] || {};
    const calc = calculate(base + manual - penalty, activeEffects(sheet, permanent), 'attribute', key);
    return { base, manual, penalty, ...calc, total: clamp(calc.total, 0, 99) };
  }
  const attributes = (sheet, permanent) => Object.fromEntries(keys.map((key) => [key, attribute(sheet, key, permanent).total]));
  const load = (sheet) => mechanics.loadOf({ ...sheet, attributes: {
    FOR: attribute(sheet, 'FOR').total + (power(sheet,'inventario-otimizado') ? attribute(sheet,'INT').total : 0),
  } });

  function skill(sheet, key, attribute) {
    const record = sheet.skills?.[key] || {};
    const training = record.training || 0;
    const manual = record.others || 0;
    const entry = mechanics.skillIndex.get(key);
    const bonus = calculate(training + manual, activeEffects(sheet), 'skill', key);
    const legacy = [...(sheet.combat?.conditions || []).map((item) => ({ ...item, group: 'Condição' })), ...Object.values(sheet.combat?.equipment || {}).map((item) => ({ ...item, group: 'Equipamento' }))]
      .filter((item) => item.modifier && (!item.attribute || item.attribute === (attribute || entry?.attr))).map((item) => ({ label: item.name, group: item.group, value: item.modifier }));
    const penalty = entry?.marks.includes('+') && load(sheet).overloaded ? -(sheet.loadPenalty ?? 2) : 0;
    const lines = [{ label: 'Treinamento', value: training }, { label: 'Bônus manual', value: manual }, ...bonus.lines, ...legacy, ...(penalty ? [{ label: 'Sobrecarga', value: penalty }] : [])];
    return { training, total: bonus.total + legacy.reduce((sum, item) => sum + item.value, 0) + penalty, lines };
  }

  function modifierGrade(value) {
    if (!Number.isFinite(value)) throw new Error('Modificador inválido.');
    if (value < 0) return ['negative', 'Penalidade', '#F87171'];
    if (value > 15) return ['superior', 'Superior', '#EF4444'];
    if (value === 15) return ['15', 'Expert', '#F97316'];
    if (value >= 10) return ['10', 'Veterano', '#3B82F6'];
    if (value >= 5) return ['5', 'Treinado', '#22C55E'];
    return ['0', 'Básico', '#A1A1AA'];
  }

  function difficulty(sheet) {
    const limit = sheet.progress.pd;
    const presence = attribute(sheet, 'PRE').total;
    const manual = sheet.dtBonus || 0;
    const result = calculate(10 + limit + presence + manual, activeEffects(sheet), 'dt');
    return { total: result.total, lines: [{ label: 'Base', value: 10 }, { label: 'Limite por turno', value: limit }, { label: 'Presença final', value: presence }, { label: 'Ajuste manual', value: manual }, ...result.lines] };
  }

  const api = { power, keys, targets, operations, operationLabel, effectLimit, hasManualSkills, abilityTypes, integer, text, safeId, requirements, effects, ability, inventoryItem, effectSources, requirementFailures, activeEffects, calculate, attributeAdjustments, attribute, attributes, load, skill, modifierGrade, difficulty };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarMotor = api;
})();
