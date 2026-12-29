(() => {
  'use strict';

  const progression = typeof module !== 'undefined' && module.exports ? require('./progressao.js') : window.LimiarProgressao;
  const mechanics = typeof module !== 'undefined' && module.exports ? require('./mecanicas.js') : window.LimiarMecanicas;
  const motor = typeof module !== 'undefined' && module.exports ? require('./motor.js') : window.LimiarMotor;
  const powers = typeof module !== 'undefined' && module.exports ? require('./poder-combate.js') : window.LimiarPoderCombate;
  const origins = typeof module !== 'undefined' && module.exports ? require('./origens.js') : window.LimiarOrigens;
  const rituals = typeof module !== 'undefined' && module.exports ? require('./rituais.js') : window.LimiarRituais;
  const MAX_DICE = 100;
  const MAX_SIDES = 1000;
  const RESOURCE_KEYS = ['hp', 'determination'];
  const ATTRIBUTES = ['AGI', 'FOR', 'INT', 'PRE', 'VIG'];
  const CLASS_RULES = {
    ocultista: { hp: { base: 12, perLevel: 2 }, determination: { base: 4, perLevel: 7 } },
    combatente: { hp: { base: 20, perLevel: 4 }, determination: { base: 2, perLevel: 2 } },
    especialista: { hp: { base: 16, perLevel: 3 }, determination: { base: 3, perLevel: 3 } },
  };
  const BONUS_LIMIT = 9999999;
  const own = (object, key) => Object.hasOwn(object ?? {}, key);
  const integer = (value, fallback, min, max) => Number.isInteger(value) && value >= min && value <= max ? value : fallback;
  const classKey = (name) => name.trim().toLocaleLowerCase('pt-BR');
  const mapResources = (callback) => Object.fromEntries(RESOURCE_KEYS.map((key) => [key, callback(key)]));
  const shortName = (value) => typeof value === 'string' ? value.trim().slice(0, 120) : '';
  const actionId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);

  function skillBonus(skill = {}) {
    return (skill.training || 0) + (skill.others || 0);
  }

  function defenseFor(character) {
    const base = 10 + motor.attribute(character, 'AGI').total + (character.defense?.equipment || 0) + (character.defense?.others || 0) + effects(character).reduce((sum, item) => sum + item.defense, 0);
    const defense = motor.calculate(base, motor.activeEffects(character), 'defense').total;
    return {
      defense,
      dodge: defense + motor.skill(character, 'reflexos').total,
      block: motor.skill(character, 'fortitude').total + (motor.power(character,'casca-grossa') ? motor.attribute(character,'VIG').total : 0),
    };
  }

  function boundedResource(value, max) {
    return Math.max(0, Math.min(max, value));
  }

  function classRule(sheet) {
    const key = classKey(sheet.identity.class);
    return own(sheet.resourceRules, key) ? sheet.resourceRules[key] : own(CLASS_RULES, key) ? CLASS_RULES[key] : null;
  }

  function resourceMaximum(sheet, key) {
    if (key === 'hp' && sheet.hpMax != null) return sheet.hpMax;
    const maximum = formulaMaximum(sheet, key);
    return key === 'hp' ? Math.min(999, Math.max(1, maximum)) : Math.max(0, maximum);
  }

  function formulaMaximum(sheet, key) {
    const formula = classRule(sheet)?.[key];
    const attr = motor.attribute(sheet, key === 'hp' ? 'VIG' : 'PRE').total;
    const base = formula ? formula.base + attr + (sheet.progress.level - 1) * (formula.perLevel + attr) : 0;
    return motor.calculate(base + sheet.bonuses[key], motor.activeEffects(sheet), key).total;
  }

  function effectiveNex(sheet) { return Math.max(0, Math.min(100, motor.calculate(sheet.progress.nex, motor.activeEffects(sheet), 'nex').total)); }
  function trainingIntellect(sheet) { const manual = sheet.attributeAdjustments?.INT || {}; return Math.min(99, Math.max(0, sheet.attributes.INT + (manual.manual || 0) - (manual.penalty || 0))); }
  function setWoundReference(sheet) {
    const formula = classRule(sheet)?.hp;
    const vig = motor.attribute(sheet, 'VIG', true).total;
    // O limiar de ferimento usa a Vida estável para evitar ativação circular do próprio efeito.
    const base = formula ? formula.base + vig + (sheet.progress.level - 1) * (formula.perLevel + vig) : 0;
    sheet.combat.woundReference = sheet.hpMax ?? Math.min(999, Math.max(1, motor.calculate(base + sheet.bonuses.hp, motor.activeEffects(sheet, true), 'hp').total));
  }

  function resourceValues(sheet) {
    return mapResources((key) => ({ current: sheet.resources[key].current, max: resourceMaximum(sheet, key) }));
  }

  function reconcileResource(previous, nextMax, policy = 'follow-delta') {
    const max = Math.max(0, nextMax);
    const increase = policy === 'follow-delta' ? Math.max(0, max - previous.max) : 0;
    const current = policy === 'full-heal' ? max : previous.current + increase;
    return { current: boundedResource(current, max), max };
  }

  function validFormula(formula) {
    return RESOURCE_KEYS.every((key) => ['base', 'perLevel'].every((part) => integer(formula?.[key]?.[part], -1, 0, 999) >= 0));
  }

  function pickFormula(formula) {
    return mapResources((key) => ({ base: formula[key].base, perLevel: formula[key].perLevel }));
  }

  function normalizeResourceSheet(raw) {
    const resourceRules = Object.fromEntries(Object.entries(raw.resourceRules || {}).slice(0, 100)
      .filter(([key, formula]) => key.length <= 120 && validFormula(formula)).map(([key, formula]) => [classKey(key), pickFormula(formula)]));
    const next = {
      identity: {
        name: typeof raw.identity?.name === 'string' ? raw.identity.name.trim().slice(0, 120) || 'Agente sem nome' : 'Agente sem nome',
        class: typeof raw.identity?.class === 'string' ? raw.identity.class.trim().slice(0, 120) : '',
      },
      attributes: Object.fromEntries(ATTRIBUTES.map((key) => [key, integer(raw.attributes?.[key], 1, 0, 99)])),
      attributeAdjustments: motor.attributeAdjustments(raw.attributeAdjustments),
      dtBonus: motor.integer(raw.dtBonus, -999, 999, 'Bônus de DT'),
      pointsLabel: raw.pointsLabel === 'PE' ? 'PE' : 'PD',
      effectSources: motor.effectSources(raw),
      graphScale: integer(raw.graphScale, 0, 0, 99),
      progress: { level: integer(raw.progress?.level, 1, 1, 999) },
      hpMax: integer(raw.hpMax, null, 1, 999),
      damageProfile: mechanics.damageProfile(raw.damageProfile),
      combat: normalizeCombat({ initiativeBonus: skillBonus(raw.skills?.iniciativa), ...raw.combat }),
      resourceRules,
      bonuses: mapResources(() => 0),
      resources: mapResources(() => ({ current: null })),
    };
    reconcileActiveItems(next);
    next.trainingPlan = mechanics.validateTrainingPlan(raw.trainingPlan, next.identity.class, trainingIntellect(next));
    next.progression = progression.normalize(raw.progression, next.progress.level, raw.progress?.level === 0 ? null : raw.progress);
    Object.assign(next.progress, progression.derive(next.progress.level, next.progression));
    for (const key of RESOURCE_KEYS) {
      const legacyMax = integer(raw.resources?.[key]?.max, null, 0, 9999);
      const bonus = legacyMax === null ? 0 : legacyMax - formulaMaximum(next, key);
      next.bonuses[key] = integer(raw.bonuses?.[key], bonus, -BONUS_LIMIT, BONUS_LIMIT);
      if (key === 'hp') setWoundReference(next);
      const max = resourceMaximum(next, key);
      next.resources[key].current = boundedResource(integer(raw.resources?.[key]?.current, max, 0, Number.MAX_SAFE_INTEGER), max);
    }
    if (Number.isSafeInteger(raw.resources?.hp?.current)) next.resources.hp.current = boundedResource(raw.resources.hp.current, resourceMaximum(next, 'hp'));
    powers.reconcile(next);
    return next;
  }

  // A ativação guarda apenas referências. Valores e limites vêm do item atual.
  function reconcileActiveItems(sheet) {
    if (!sheet.combat.activeItems.length) return;
    const available = new Set(sheet.effectSources.items.filter((item) =>
      motor.hasManualSkills(item) && mechanics.itemStock(sheet, item) > 0).map((item) => item.id));
    sheet.combat.activeItems = sheet.combat.activeItems.filter((id) => available.has(id));
  }

  function normalizeCombat(raw) {
    const conditions = Array.isArray(raw?.conditions) ? raw.conditions.filter((item) => actionId(item?.id) && shortName(item.name)).slice(0, 40) : [];
    return {
      turn: integer(raw?.turn, 1, 1, 1000000),
      scene: powers.normalize(raw?.scene),
      originUse: origins.normalizeUse(raw?.originUse),
      ...(['FOR','AGI'].includes(raw?.ferver) ? { ferver: raw.ferver } : {}),
      spent: integer(raw?.spent, 0, 0, 999),
      initiativeBonus: integer(raw?.initiativeBonus, 0, -198, 198),
      activeItems: Array.isArray(raw?.activeItems) ? [...new Set(raw.activeItems.slice(0, 200).filter(actionId))] : [],
      activations: Object.fromEntries(Object.entries(raw?.activations || {}).filter(([key, list]) => actionId(key) && Array.isArray(list)).slice(0, 200).map(([key, list]) => [key, list.slice(0, 20).filter((entry) => integer(entry?.age, -1, 0, 1000) >= 0).map(({ age }) => ({ age }))])),
      conditions: conditions.map(({ id, name, turns, ...details }) => ({ id, name: shortName(name), turns: integer(turns, null, 1, 999), ...effectDetails(details) })),
      used: Object.fromEntries(Object.entries(raw?.used || {}).filter(([key, value]) => actionId(key) && integer(value, 0, 1, 999)).slice(0, 200)),
      equipment: Object.fromEntries(Object.entries(raw?.equipment || {}).filter(([id, item]) => actionId(id) && shortName(item?.name)).slice(0, 50)
        .map(([id, item]) => [id, { name: shortName(item.name), ...effectDetails(item) }])),
    };
  }

  function effectDetails(value) {
    return { unit: value.unit === 'round' ? 'round' : 'turn', source: shortName(value.source), description: typeof value.description === 'string' ? value.description.slice(0, 1500) : '',
      icon: ['effect', 'alert', 'focus'].includes(value.icon) ? value.icon : 'effect', modifier: integer(value.modifier, 0, -30, 30),
      attribute: ATTRIBUTES.includes(value.attribute) ? value.attribute : '', defense: integer(value.defense, 0, -30, 30), carryBonus: integer(value.carryBonus, 0, -99, 999),
      attributeDelta: integer(value.attributeDelta, 0, -99, 99), skillKey: mechanics.skillIndex.has(value.skillKey) ? value.skillKey : '', skillDelta: integer(value.skillDelta, 0, -99, 99), dtDelta: integer(value.dtDelta, 0, -99, 99) };
  }

  function effects(sheet) { return [...(sheet.combat?.conditions || []), ...Object.values(sheet.combat?.equipment || {})].map(effectDetails); }

  function rollSheetCheck(sheet, attr, bonus = 0, penalty = 0, random = Math.random, finalBonus = false) {
    const extra = finalBonus ? 0 : effects(sheet).filter((effect) => !effect.attribute || effect.attribute === attr).reduce((sum, item) => sum + item.modifier, 0);
    return rollCheck(motor.attribute(sheet, attr).total, bonus + extra, penalty, random);
  }

  function combatBudget(sheet, ritual = false) {
    return Math.max(0, Math.min(powers.limit(sheet, ritual) - sheet.combat.spent, sheet.resources.determination.current + powers.remaining(sheet)));
  }

  function combatAmount(value, label, min = 0, max = 999999) {
    if (integer(value, null, min, max) === null) throw new Error(`${label} precisa estar entre ${min} e ${max}.`);
    return value;
  }

  function adjustCombatResource(sheet, key, amount) {
    sheet.resources[key].current = boundedResource(sheet.resources[key].current + amount, resourceMaximum(sheet, key));
  }

  function updateCombat(sheet, command) {
    const { op, amount, reduction = 0, id } = command;
    const state = sheet.combat;
    if (op === 'damage' || op === 'heal') {
      combatAmount(amount, 'Quantidade', 1);
      combatAmount(reduction, 'Redução');
      const typed = command.damageType;
      if (typed && !own(mechanics.damageTypes, typed)) throw new Error('Tipo de dano inválido.');
      const adjusted = typed ? mechanics.adjustDamage([{type:typed,total:amount}], powers.protection(sheet)).total : amount;
      const armor = motor.power(sheet,'inquebravel') && powers.injured(sheet) ? 5 : 0;
      const damage = Math.max(0, adjusted - reduction - armor);
      const escaped = state.scene.escaped;
      const taken = op === 'damage' ? powers.fatalDamage(sheet, damage, command.massive === true) : 0;
      adjustCombatResource(sheet, 'hp', op === 'damage' ? -taken : amount);
      if (escaped !== state.scene.escaped) return ['hp', 'combat'];
      return ['hp'];
    }
    if (op === 'spend') {
      combatAmount(amount, 'Custo', 1, 999);
      if (amount > combatBudget(sheet, command.ritual === true)) throw new Error('Determinação insuficiente ou limite de PD do turno atingido.');
      const use = Math.min(amount, powers.remaining(sheet));
      const sceneUse = Math.min(use,state.scene.temporary);
      state.scene.temporary -= sceneUse;
      state.originUse.temporary -= use - sceneUse;
      adjustCombatResource(sheet, 'determination', use - amount);
      state.spent += amount;
      return ['combat', 'determination'];
    }
    if (op === 'origin') {
      if (command.action === 'test' && (!ATTRIBUTES.includes(command.attribute) ||
        command.skill !== '' && !mechanics.skillIndex.has(command.skill))) throw new Error('Teste de origem inválido.');
      return origins.action(sheet, command, amount => updateCombat(sheet, { op:'spend', amount }));
    }
    const powerAction = powers.additional(sheet, command, amount => updateCombat(sheet, { op: 'spend', amount }));
    if (powerAction) return powerAction;
    if (op === 'restart-turns') {
      state.turn = 1;
      state.spent = 0;
      for (const key of ['resisted','extra','surged']) delete state.scene[key];
      return ['combat'];
    }
    if (op === 'start-turn' || op === 'new-scene') {
      powers.start(sheet);
      state.turn = 1;
      state.spent = 0;
      return ['combat'];
    }
    if (op === 'next-turn') {
      state.turn = Math.min(1000000, state.turn + 1);
      state.spent = 0;
      state.conditions = state.conditions.filter(({ turns }) => turns !== 1).map((item) => item.turns === null ? item : { ...item, turns: item.turns - 1 });
      for (const [key, list] of Object.entries(state.activations)) {
        const source = sheet.effectSources.abilities.find((item) => item.id === key);
        if (source?.power?.key === 'arma-de-sangue') continue;
        const triggered = source?.effects.filter((item) => item.manual || item.duration || source.mode === 'active') || [];
        const longest = triggered.some((item) => item.duration === 0) ? 1001 : Math.max(source?.mode === 'active' ? 1 : 0, ...triggered.map((item) => item.duration));
        state.activations[key] = list.map(({ age }) => ({ age: Math.min(1000, age + 1) })).filter(({ age }) => age < longest);
        if (!state.activations[key].length) delete state.activations[key];
      }
      return powers.advance(sheet) ? ['combat', 'hp'] : ['combat'];
    }
    if (op === 'ability-on' || op === 'ability-off') {
      const source = sheet.effectSources.abilities.find((item) => item.id === id);
      if (!source) throw new Error('Salve a habilidade antes de ativá-la.');
      if (op === 'ability-off') { delete state.activations[id]; return ['combat']; }
      const failures = motor.requirementFailures(sheet, source.requirements, motor.attributes(sheet), { ...sheet.progress, nex: effectiveNex(sheet) });
      if (source.requirements.notes && command.confirmed !== true) failures.push('Confirme os requisitos narrativos.');
      if (failures.length) throw new Error(failures.join(' · '));
      const trigger = source.effects.filter((item) => item.manual || item.duration || source.mode === 'active');
      if (!trigger.length && source.mode !== 'active') throw new Error('A habilidade já é aplicada automaticamente.');
      const current = own(state.activations, id) ? state.activations[id] : [];
      const limit = Math.min(20, Math.max(1, ...trigger.map((item) => item.stack ? item.limit : 1)));
      if (current.length >= limit) throw new Error('Limite de aplicações simultâneas atingido.');
      powers.activate(sheet, source);
      if (source.cost) updateCombat(sheet, { op: 'spend', amount: source.cost });
      state.activations[id] = [...current, { age: 0 }];
      return source.cost ? ['combat', 'determination'] : ['combat'];
    }
    if (op === 'item-on' || op === 'item-off') {
      const source = sheet.effectSources.items.find((item) => item.id === id);
      if (!actionId(id) || !source || !motor.hasManualSkills(source)) throw new Error('Este item não tem bônus manuais de perícia.');
      if (op === 'item-off') state.activeItems = state.activeItems.filter((key) => key !== id);
      else {
        if (!mechanics.itemStock(sheet, source)) throw new Error('O estoque deste item acabou.');
        if (!state.activeItems.includes(id)) state.activeItems.push(id);
      }
      return ['combat'];
    }
    if (op === 'equip' || op === 'unequip') {
      if (!actionId(id)) throw new Error('Equipamento inválido.');
      if (op === 'unequip') {
        delete state.equipment[id];
        state.activeItems = state.activeItems.filter((key) => key !== id);
      } else {
        const name = shortName(command.name);
        if (!name || !own(state.equipment, id) && Object.keys(state.equipment).length >= 50) throw new Error('Equipamento inválido ou limite de equipamentos atingido.');
        state.equipment = { ...state.equipment, [id]: { name, ...effectDetails(command) } };
      }
      return ['combat'];
    }
    if (op === 'recover') {
      adjustCombatResource(sheet, 'hp', combatAmount(command.hp, 'Vida a recuperar'));
      adjustCombatResource(sheet, 'determination', combatAmount(command.determination, 'Determinação a recuperar'));
      return ['hp', 'determination'];
    }
    if (op === 'initiative-bonus') {
      state.initiativeBonus = combatAmount(amount, 'Bônus de iniciativa', -198, 198);
      return ['combat'];
    }
    if (op === 'add-condition' || op === 'remove-condition') {
      if (!actionId(id)) throw new Error('Condição inválida.');
      if (op === 'remove-condition') state.conditions = state.conditions.filter((item) => item.id !== id);
      else {
        const name = shortName(command.name);
        if (!name || state.conditions.length >= 40 || state.conditions.some((item) => item.id === id)) throw new Error('Não foi possível incluir a condição.');
        const turns = command.turns === null ? null : combatAmount(command.turns, 'Duração', 1, 999);
        state.conditions.push({ id, name, turns, ...effectDetails(command) });
      }
      return ['combat'];
    }
    if (op === 'use-item') {
      const stock = combatAmount(command.stock, 'Estoque', 1, 999);
      if (!actionId(id) || !shortName(command.name)) throw new Error('Item inválido.');
      const used = own(state.used, id) ? state.used[id] : 0;
      if (used >= stock) throw new Error('O estoque deste item acabou.');
      if (!used && Object.keys(state.used).length >= 200) throw new Error('Limite de itens consumíveis atingido.');
      state.used = { ...state.used, [id]: used + 1 };
      const hp = combatAmount(command.hp, 'Vida a recuperar');
      const determination = combatAmount(command.determination, 'Determinação a recuperar');
      adjustCombatResource(sheet, 'hp', hp);
      adjustCombatResource(sheet, 'determination', determination);
      return ['combat', ...(hp ? ['hp'] : []), ...(determination ? ['determination'] : [])];
    }
    throw new Error('Ação de combate inválida.');
  }

  function validateKeys(value, keys) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).every((key) => keys.includes(key))) {
      throw new Error('Campos inválidos para esta alteração.');
    }
  }

  function updateProgression(next, patch) {
    validateKeys(patch, ['attributes', 'attributeAdjustments', 'dtBonus', 'graphScale', 'catalogEffects', 'level', 'pd', 'nexBonus', 'pdBonus', 'progressionRules', 'hpMax', 'className', 'name', 'bonuses', 'formula', 'damageProfile', 'trainingPlan']);
    if (own(patch, 'attributes')) {
      validateKeys(patch.attributes, ATTRIBUTES);
      for (const [key, value] of Object.entries(patch.attributes)) {
        if (integer(value, -1, 0, 99) < 0) throw new Error(`${key} precisa estar entre 0 e 99.`);
        next.attributes[key] = value;
      }
    }
    if (own(patch, 'attributeAdjustments')) next.attributeAdjustments = motor.attributeAdjustments(patch.attributeAdjustments);
    if (own(patch, 'dtBonus')) next.dtBonus = combatAmount(patch.dtBonus, 'Bônus de DT', -999, 999);
    if (own(patch, 'graphScale')) next.graphScale = combatAmount(patch.graphScale, 'Escala do gráfico', 0, 99);
    if (own(patch, 'catalogEffects')) next.effectSources = motor.effectSources({ effectSources: patch.catalogEffects });
    if (own(patch, 'level')) {
      const maximum = next.progression.rules?.at(-1)?.level || Math.max(20, next.progress.level);
      if (integer(patch.level, 0, 1, maximum) === 0) throw new Error(`O nível precisa estar entre 1 e ${maximum}.`);
      next.progress.level = patch.level;
    }
    if (own(patch, 'progressionRules')) next.progression.rules = patch.progressionRules === null ? null : progression.validateRules(patch.progressionRules);
    if (own(patch, 'nexBonus')) next.progression.nexBonus = combatAmount(patch.nexBonus, 'Modificador de NEX', -100, 100);
    if (own(patch, 'pdBonus')) next.progression.pdBonus = combatAmount(patch.pdBonus, 'Modificador de PD', -999, 999);
    if (own(patch, 'pd')) next.progression.pdBonus = combatAmount(patch.pd, 'PD por turno', 0, 999) - progression.derive(next.progress.level, { rules: next.progression.rules }).pd;
    if (own(patch, 'hpMax')) next.hpMax = patch.hpMax === null ? null : combatAmount(patch.hpMax, 'Vida máxima', 1, 999);
    Object.assign(next.progress, progression.derive(next.progress.level, next.progression));
    for (const [field, key] of [['className', 'class'], ['name', 'name']]) {
      if (!own(patch, field)) continue;
      const value = patch[field];
      if (typeof value !== 'string' || value.length > 120 || (key === 'name' && !value.trim())) throw new Error('Nome ou classe inválida.');
      next.identity[key] = value.trim();
    }
    if (own(patch, 'damageProfile')) next.damageProfile = mechanics.damageProfile(patch.damageProfile);
    const plan = own(patch, 'trainingPlan') ? patch.trainingPlan : next.trainingPlan;
    next.trainingPlan = mechanics.validateTrainingPlan(plan, next.identity.class, trainingIntellect(next));
    if (own(patch, 'bonuses')) {
      validateKeys(patch.bonuses, RESOURCE_KEYS);
      for (const [key, value] of Object.entries(patch.bonuses)) {
        if (integer(value, null, -BONUS_LIMIT, BONUS_LIMIT) === null) throw new Error('O bônus precisa ser um número inteiro no intervalo indicado.');
        next.bonuses[key] = value;
      }
    }
    if (own(patch, 'formula')) {
      const key = classKey(next.identity.class);
      if (!key || !validFormula(patch.formula)) throw new Error('Informe uma classe e valores de 0 a 999 para a fórmula.');
      if (!own(next.resourceRules, key) && Object.keys(next.resourceRules).length >= 100) throw new Error('Limite de fórmulas personalizadas atingido.');
      next.resourceRules = { ...next.resourceRules, [key]: pickFormula(patch.formula) };
    }
  }

  function historyStacks(events) {
    const undo = [];
    const redo = [];
    for (const event of events) {
      if (event.kind === 'change') {
        undo.push(event);
        redo.length = 0;
      } else if (event.kind === 'undo') {
        const index = undo.findIndex(({ id }) => id === event.target);
        if (index >= 0) redo.push(...undo.splice(index, 1));
      } else if (event.kind === 'redo') {
        const index = redo.findIndex(({ id }) => id === event.target);
        if (index >= 0) undo.push(...redo.splice(index, 1));
      }
    }
    return { undo, redo };
  }

  function historyTarget(events, direction, scope) {
    const { undo, redo } = historyStacks(events);
    const stack = direction === 'undo' ? undo : redo;
    const index = stack.findLastIndex((event) => !scope || event.scope === scope);
    const target = stack[index];
    if (!target) return null;
    const overlaps = (event) => event.affected.some((key) => target.affected.includes(key));
    if (stack.slice(index + 1).some(overlaps)) return null;
    return target;
  }

  function restoreChange(next, target, direction) {
    const snapshot = direction === 'undo' ? target.before : target.after;
    if (target.affected.includes('progression')) {
      next.attributes = snapshot.attributes;
      next.progress = { ...next.progress, ...snapshot.progress };
      next.progress.level = Math.max(1, next.progress.level);
      next.identity = snapshot.identity;
      next.bonuses = snapshot.bonuses;
      next.resourceRules = snapshot.resourceRules;
      if (own(snapshot, 'damageProfile')) next.damageProfile = snapshot.damageProfile;
      if (own(snapshot, 'trainingPlan')) next.trainingPlan = snapshot.trainingPlan;
      for (const key of ['attributeAdjustments', 'dtBonus', 'graphScale', 'effectSources']) if (own(snapshot, key)) next[key] = snapshot[key];
      if (own(snapshot, 'hpMax')) next.hpMax = snapshot.hpMax;
      next.progression = progression.normalize(snapshot.progression, next.progress.level, snapshot.progress);
      Object.assign(next.progress, progression.derive(next.progress.level, next.progression));
    }
    if (target.affected.includes('combat')) next.combat = normalizeCombat(snapshot.combat);
    for (const key of RESOURCE_KEYS) if (target.affected.includes(key)) next.resources[key] = snapshot.resources[key];
  }

  function applyResourceCommand(sheet, command, events = []) {
    const before = normalizeResourceSheet(sheet);
    const next = structuredClone(before);
    const { kind, key } = command;
    let scope = 'progression';
    let affected = [];
    let target = null;
    const previous = resourceValues(before);
    if (kind === 'progression') {
      updateProgression(next, command.patch);
      affected = ['progression'];
    } else if (kind === 'combat') {
      affected = updateCombat(next, command);
      scope = affected.length === 1 && RESOURCE_KEYS.includes(affected[0]) ? affected[0] : 'combat';
    } else if (kind === 'resource' && RESOURCE_KEYS.includes(key)) {
      if (!['set', 'delta'].includes(command.mode) || integer(command.value, null, -BONUS_LIMIT * 2, BONUS_LIMIT * 2) === null) throw new Error('Ajuste de recurso inválido.');
      scope = key;
      affected = [key];
      const value = command.mode === 'delta' ? before.resources[key].current + command.value : command.value;
      next.resources[key].current = boundedResource(value, resourceMaximum(next, key));
    } else if (['undo', 'redo'].includes(kind) && (!key || RESOURCE_KEYS.includes(key))) {
      target = historyTarget(events, kind, key);
      if (target && command.targetId && target.id !== command.targetId) throw new Error('O histórico mudou. Selecione novamente a alteração.');
      if (!target) return { sheet: before, event: null };
      ({ scope, affected } = target);
      restoreChange(next, target, kind);
    } else throw new Error('Alteração de ficha inválida.');
    reconcileActiveItems(next);
    setWoundReference(next);
    if (['progression', 'combat', 'resource'].includes(kind)) for (const resource of RESOURCE_KEYS) {
      const max = resourceMaximum(next, resource);
      if (max !== previous[resource].max && !affected.includes(resource)) affected.push(resource);
      next.resources[resource].current = reconcileResource({ ...previous[resource], current: next.resources[resource].current }, max, kind === 'progression' ? 'follow-delta' : 'preserve').current;
    }
    powers.reconcile(next);
    if (!target && !affected.includes('combat') && (JSON.stringify(before.combat.scene) !== JSON.stringify(next.combat.scene) ||
      before.combat.ferver !== next.combat.ferver)) affected.push('combat');
    if (JSON.stringify(before) === JSON.stringify(next)) return { sheet: before, event: null };
    return {
      sheet: next,
      event: { kind: target ? kind : 'change', scope, affected, before, after: next, target: target?.id ?? null,
        ...(kind === 'combat' ? { operation: command.op, label: shortName(command.name) } : target?.operation ? { operation: target.operation, label: target.label } : {}) },
    };
  }

  function parseDice(expression) {
    if (typeof expression !== 'string') throw new Error('Informe uma fórmula de dados.');
    const text = expression.toLowerCase().replace(/\s+/g, '').replace(/−/g, '-');
    if (!text || text.length > 100 || !/^[+-]?(?:\d{0,3}d\d{1,4}|\d{1,5})(?:[+-](?:\d{0,3}d\d{1,4}|\d{1,5}))*$/.test(text)) {
      throw new Error('Use uma fórmula como 2d20+5 ou d6+2d4−1.');
    }
    let diceTotal = 0;
    const terms = text.match(/[+-]?(?:\d*d\d+|\d+)/g).map((token) => {
      const sign = token.startsWith('-') ? -1 : 1;
      const term = token.replace(/^[+-]/, '');
      if (!term.includes('d')) return { sign, value: Number(term) };
      const [amount, faces] = term.split('d');
      const count = Number(amount || 1);
      const sides = Number(faces);
      diceTotal += count;
      if (count < 1 || sides < 2 || sides > MAX_SIDES || diceTotal > MAX_DICE) {
        throw new Error('Use até 100 dados, cada um com 2 a 1.000 faces.');
      }
      return { sign, count, sides };
    });
    return { text, terms };
  }

  function rollFormula(expression, random = Math.random, diceMultiplier = 1) {
    return rollTerms(dicePlan(expression, diceMultiplier), random);
  }

  // A expressão inicial é validada uma vez. Só a quantidade dos dados pode crescer.
  function dicePlan(expression, multiplier) {
    const { text, terms } = parseDice(expression);
    combatAmount(multiplier, 'Multiplicador', 1, mechanics.criticalLimits.attack);
    if (multiplier === 1) return { text, terms };
    for (const term of terms) if (term.count) term.count *= multiplier;
    const expanded = terms.map(({ sign, value, count, sides }, i) =>
      (sign < 0 ? '-' : i ? '+' : '') + (count ? `${count}d${sides}` : String(value))).join('');
    return { text: expanded, terms };
  }

  function rollTerms({ text, terms }, random, observe) {
    const groups = terms.map(({ sign, value, count, sides }) => {
      if (value !== undefined) return { sign, value };
      const dice = Array.from({ length: count }, () => Math.floor(random() * sides) + 1);
      return { sign, value: dice.reduce((sum, die) => sum + die, 0), dice };
    });
    observe?.(groups);
    return {
      total: groups.reduce((sum, group) => sum + group.value * group.sign, 0),
      formula: text,
      detail: groups.map(({ sign, value, dice }, index) => {
        const operator = sign < 0 ? '− ' : index ? '+ ' : '';
        return operator + (dice ? `[${dice.join(', ')}]` : value);
      }).join(' '),
    };
  }

  function rollCheck(attribute, bonus = 0, penalty = 0, random = Math.random) {
    const dice = Array.from({ length: attribute || 2 }, () => Math.floor(random() * 20) + 1);
    const best = attribute ? Math.max(...dice) : Math.min(...dice);
    const modifier = bonus - penalty;
    const formatted = modifier ? (modifier > 0 ? ` + ${modifier}` : ` − ${Math.abs(modifier)}`) : '';
    const selection = attribute === 0 ? 'menor' : 'maior';
    return { total: best + modifier, natural: best, dice, takeLowest: attribute === 0, formula: `${dice.length}d20${formatted}`, detail: `[${dice.join(', ')}] · ${selection} ${best}${formatted}` };
  }

  function resolveAction(sheet, action, random = Math.random) {
    const label = shortName(action.name);
    if (!label) throw new Error('Nome da ação obrigatório.');
    const cost = combatAmount(action.cost ?? 0, 'Custo', 0, 999);
    if (cost > combatBudget(sheet, action.kind === 'ritual')) throw new Error('Determinação insuficiente ou limite de PD do turno atingido.');
    const expression = (value) => {
      if (value == null || value === '') return '';
      if (typeof value !== 'string' || value.length > 100) throw new Error('Fórmula de dados inválida.');
      parseDice(value);
      return value;
    };
    const effect = expression(action.effect);
    if (action.kind === 'attack') {
      const mode = action.attackMode;
      if (mode !== undefined && !['test', 'full', 'damage', 'critical'].includes(mode)) throw new Error('Modo de ataque inválido.');
      const attr = action.attribute;
      if (!ATTRIBUTES.includes(attr)) throw new Error('Atributo de ataque inválido.');
      const bonus = combatAmount(action.bonus ?? 0, 'Bônus de ataque', -9999999, 9999999);
      const difficulty = action.difficulty ?? null;
      if (difficulty !== null) combatAmount(difficulty, 'Dificuldade', 0, 999);
      const critical = expression(action.criticalEffect);
      const threshold = combatAmount(action.threshold ?? 20, 'Margem de crítico', 2, 20);
      if (mode === 'damage' || mode === 'critical') {
        const isCritical = mode === 'critical';
        const damage = rollDamagePlan(weaponDamagePlan(sheet, action, isCritical), random);
        return { label, cost, damage: { ...damage, critical: isCritical }, critical: isCritical };
      }
      const training = Number.isInteger(action.training) && action.training >= 0 && action.training <= 99 ? action.training : undefined;
      const test = { ...rollSheetCheck(sheet, attr, bonus, 0, random, action.finalBonus === true), ...(training !== undefined ? { training } : {}), ...(Number.isInteger(action.totalModifier) ? { modifier: action.totalModifier } : {}) };
      const hit = difficulty === null || test.total >= difficulty;
      if (mode === 'test' || mode === 'full') {
        const attackBonus = combatAmount(action.attackBonus ?? 0, 'Bônus adicional', -999, 999);
        const skill = mechanics.skillIndex.get(action.check);
        const threat = test.natural >= threshold;
        const criticalHit = hit && threat;
        Object.assign(test, { attribute: attr, check: skill?.key || '', attackBonus, skillBonus: test.total - test.natural - attackBonus,
          threshold, threat, critical: criticalHit, difficulty, hit });
        return { label, cost, test, hit, critical: criticalHit, difficulty };
      }
      if (action.components !== undefined) {
        const components = mechanics.damageComponents(action.components, parseDice);
        const multiplier = combatAmount(action.multiplier ?? 2, 'Multiplicador de crítico', 1, mechanics.criticalLimits.weapon);
        const criticalBonus = combatAmount(action.criticalBonus ?? 0, 'Bônus de crítico', -999, 999);
        const isCritical = hit && test.natural >= threshold && (!!critical || criticalBonus !== 0 || components.some((part) => part.condition === 'critical' || multiplier > 1 && part.critical));
        const plan = weaponDamagePlan(sheet, action, isCritical, components);
        const damage = hit && plan.length ? rollDamagePlan(plan, random) : null;
        return { label, cost, test, damage, hit, critical: isCritical, difficulty };
      }
      const isCritical = hit && test.natural >= threshold && !!critical;
      const damage = hit && (isCritical ? critical : effect) ? rollFormula(isCritical ? critical : effect, random) : null;
      if (damage && action.originDamage) {
        damage.total += combatAmount(action.originDamage,'Bônus da origem',0,2);
        damage.formula += ' + ' + action.originDamage;
      }
      return { label, cost, test, damage, hit, critical: isCritical, difficulty };
    }
    if (action.kind === 'ritual') {
      if (action.failures?.length) throw new Error(action.failures.join(' · '));
      const dt = rituals.difficulty(sheet, action.element);
      const damage = effect ? action.type && action.type !== 'generic' ? rollWeaponDamage([{ type: action.type, formula: effect, critical: false }], random, 1, '', { sheet, weapon: true }) : rollFormula(effect, random) : null;
      return { label, cost, dt, damage: damage && { ...damage, dt }, ritual: true };
    }
    throw new Error('Tipo de ação inválido.');
  }

  function weaponDamagePlan(sheet, action, critical, parts = mechanics.damageComponents(action.components, parseDice)) {
    const eligible = parts.filter((part) => part.condition === 'always' || part.condition === 'critical' && critical ||
      part.condition === 'manual' && action.includeConditional === true);
    const bonus = critical ? combatAmount(action.criticalBonus ?? 0, 'Bônus de crítico', -999, 999) : 0;
    const origin = combatAmount(action.originDamage ?? 0,'Bônus da origem',0,2);
    return damagePlan(eligible, critical ? action.multiplier ?? 2 : 1, critical ? action.criticalEffect : '', { sheet, bonus, origin, weapon: true, critical });
  }

  function damagePlan(components, multiplier, criticalOverride, options) {
    const effects = options.weapon && options.sheet ? motor.activeEffects(options.sheet).filter((effect) => effect.target === 'damage') : [];
    return components.map((part, index) => {
      const override = index === 0 && criticalOverride;
      const plan = dicePlan(override || part.formula, part.critical && !override ? multiplier : 1);
      const fixed = part.fixed + (options.sheet && part.attribute ? motor.attribute(options.sheet, part.attribute).total : 0) +
        (index ? 0 : (options.bonus || 0) + (options.origin || 0));
      const apply = (value) => Math.max(0, !index && effects.length ? motor.calculate(value + fixed, effects, 'damage').total : value + fixed);
      const formula = fixed ? `${plan.text} ${fixed > 0 ? '+' : '−'} ${Math.abs(fixed)}` : plan.text;
      // A parcela normal usa os mesmos dados. Fórmulas substitutivas exigem conferência manual.
      const baseDamage = options.critical && !override ? groups => {
        if (part.condition === 'critical') return 0;
        const normal = groups.reduce((sum, { dice, sign, value }) => {
          const raw = dice && part.critical ? dice.slice(0, dice.length / multiplier).reduce((a,b) => a + b, 0) : value;
          return sum + sign * raw;
        }, 0);
        return apply(normal - (index ? 0 : options.bonus || 0));
      } : null;
      return { part, plan, apply, formula, baseDamage };
    });
  }

  function rollWeaponDamage(components, random = Math.random, multiplier = 1, criticalOverride = '', options = {}) {
    return rollDamagePlan(damagePlan(mechanics.damageComponents(components, parseDice), multiplier, criticalOverride, options), random);
  }

  function rollDamagePlan(parts, random) {
    if (!parts.length) throw new Error('Nenhum dano aplicável a esta rolagem.');
    const rolled = parts.map(({ part, plan, apply, formula, baseDamage }) => {
      let base;
      const result = rollTerms(plan, random, baseDamage ? groups => { base = baseDamage(groups); } : undefined);
      const adjusted = apply(result.total);
      return { type: part.type, label: part.label, ...result, formula, detail: adjusted !== result.total ? `${result.detail} · ajustes ${adjusted - result.total}` : result.detail, total: Math.max(0, adjusted),
        ...(base !== undefined && base < adjusted ? { baseTotal: base } : {}) };
    });
    return { total: rolled.reduce((sum, part) => sum + part.total, 0), formula: rolled.map((part) => part.formula).join(' + '),
      detail: `${rolled.length} componente(s) de dano`, components: rolled };
  }

  function weaponCritical(sheet, weapon, advanced = true) {
    const luck = motor.power(sheet, 'golpe-de-sorte');
    const melee = weapon.weaponType === 'melee' || (!weapon.weaponType && weapon.range === 'melee');
    const margin = (luck ? 1 : 0) + (melee && motor.power(sheet, 'tecnica-letal') ? 2 : 0) + origins.weapon(sheet,weapon).margin;
    const max = advanced ? mechanics.criticalLimits.attack : mechanics.criticalLimits.weapon;
    const threshold = combatAmount(weapon.criticalAt ?? 20, 'Margem de crítico', 2, 20);
    const multiplier = combatAmount(weapon.multiplier ?? 2, 'Multiplicador de crítico', 1, max);
    return { threshold: Math.max(2, threshold - margin), multiplier: Math.min(max, multiplier + (luck?.enhanced ? 1 : 0)) };
  }

  function weaponAction(sheet, weapon, difficulty, includeConditional = false, mode) {
    const entry = mechanics.skillIndex.get(weapon.check);
    const attribute = weapon.attribute || entry?.attr;
    if (!ATTRIBUTES.includes(attribute)) throw new Error('Selecione um atributo para o ataque.');
    const skill = entry && motor.skill(sheet, entry.key, attribute);
    const locked = entry?.marks.includes('*') && !skill.training;
    if (locked && !['preview', 'damage', 'critical'].includes(mode)) throw new Error(`${entry.name} requer treino.`);
    const origin = origins.weapon(sheet,weapon);
    const attackBonus = combatAmount((weapon.attackBonus ?? 0) + origin.attack, 'Bônus adicional', -999, 999);
    const other = skill ? skill.total : effects(sheet).filter((effect) => !effect.attribute || effect.attribute === attribute).reduce((sum, item) => sum + item.modifier, 0);
    const bonus = combatAmount(other + attackBonus, 'Modificador total', -BONUS_LIMIT, BONUS_LIMIT);
    return { kind: 'attack', name: weapon.name, attackMode: mode, cost: mode && mode !== 'full' ? 0 : weapon.pdCost,
      attribute, check: entry?.key || '', training: skill?.training, locked, finalBonus: true, attackBonus, bonus, totalModifier: bonus, difficulty,
      effect: weapon.damage, criticalEffect: weapon.criticalDamage, ...weaponCritical(sheet, weapon, !!mode),
      criticalBonus: weapon.criticalBonus, components: weapon.components, originDamage:origin.damage, includeConditional };
  }

  const rules = { origins, skillBonus, defenseFor, boundedResource, parseDice, rollFormula, rollCheck, rollSheetCheck, classRule, resourceValues,
    normalizeResourceSheet, applyResourceCommand, reconcileResource, historyTarget, combatBudget, resolveAction, rollWeaponDamage, weaponAction, weaponCritical, weaponDamagePlan, progression, mechanics, motor, rituals, powers, effectiveNex, trainingIntellect, BONUS_LIMIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  else window.LimiarRules = rules;
})();
