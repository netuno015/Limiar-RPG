(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const rules = node ? require('./regras.js') : window.LimiarRules;
  const { mechanics, motor, rituals } = rules;
  const sizes = ['Minúsculo', 'Pequeno', 'Médio', 'Grande', 'Enorme', 'Colossal'];
  const elements = { conhecimento: 'Conhecimento', sangue: 'Sangue', morte: 'Morte', energia: 'Energia', medo: 'Medo' };
  const movementTypes = { ground: 'Terrestre', air: 'Voo', water: 'Aquático', climb: 'Escalada', burrow: 'Escavação', custom: 'Personalizado' };
  const outcomes = { none: 'Nenhum dano', half: 'Metade do dano', full: 'Dano completo', custom: 'Dano personalizado', condition: 'Aplicar condição', narrative: 'Efeito narrativo' };
  const abilityTypes = { passive: 'Passiva', active: 'Ativa', reaction: 'Reação', special: 'Especial', phase: 'Fase de combate', permanent: 'Efeito permanente' };
  const max = 999999999;
  const own = (target, key) => Object.hasOwn(target || {}, key);
  const txt = motor.text;
  const integer = (value, low, high, label, fallback = low) => motor.integer(value, low, high, label, fallback);
  const enumValue = (input, values, fallback) => own(values, input) ? input : fallback;
  const rows = (value, limit, label) => {
    if (value == null) return [];
    if (!Array.isArray(value) || value.length > limit || value.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) throw new Error(`Use até ${limit} registros em ${label}.`);
    return value;
  };
  const expression = (value) => txt(value, 100) ? rules.parseDice(value).text : '';
  const number = (value, high, label, fallback) => {
    if (value === undefined || value === '') return fallback;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > high) throw new Error(`${label} deve estar entre 0 e ${high}.`);
    return value;
  };
  const attr = (value, fallback = 'AGI') => own(mechanics.attributes, value) ? value : fallback;
  const fold = (value) => txt(value, 100).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const damageType = (value) => {
    const type = fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!type) return 'generic';
    return own(mechanics.damageTypes, type) || type === 'generic' || type.startsWith('custom-') ? type : `custom-${type}`;
  };
  const damageLabel = (type) => mechanics.damageTypes[type]?.[0] || (type === 'generic' ? 'Sem tipo' : type.replace(/^custom-/, '').replaceAll('-', ' '));

  function components(value) {
    const parts = rows(value, 12, 'componentes de dano').filter((part) => txt(part.formula));
    if (parts.reduce((count, part) => count + rules.parseDice(part.formula).terms.reduce((n, term) => n + (term.count || 0), 0), 0) > 100) throw new Error('A ação pode rolar até 100 dados de dano.');
    return parts.map((part) => ({ formula: expression(part.formula), type: damageType(part.type) }));
  }
  function rollDamage(parts, random = Math.random) {
    const values = components(parts).map((part) => ({ ...rules.rollFormula(part.formula, random), type: part.type, label: damageLabel(part.type) }));
    return { total: values.reduce((sum, part) => sum + Math.max(0, part.total), 0), components: values.map((part) => ({ ...part, total: Math.max(0, part.total) })), formula: values.map(({ formula }) => formula).join(' + '), detail: `${values.length} componente(s) de dano` };
  }

  function protections(data = {}) {
    const immunity = rows(data.immunity, 40, 'imunidades').filter((entry) => txt(entry.type)).map((entry) => ({ type: entry.condition === true ? fold(entry.type) : damageType(entry.type), condition: entry.condition === true }));
    const resistance = rows(data.resistance, 40, 'resistências').filter((entry) => txt(entry.type)).map((entry) => ({ type: damageType(entry.type), value: integer(entry.value, 0, 999999, 'Resistência', 0), when: txt(entry.when, 240), description: txt(entry.description, 400) }));
    const vulnerability = rows(data.vulnerability, 40, 'vulnerabilidades').filter((entry) => txt(entry.type)).map((entry) => ({ type: damageType(entry.type), multiplier: Math.max(1, number(entry.multiplier, 10, 'Multiplicador', 1)) }));
    if (new Set(vulnerability.map(({ type }) => type)).size !== vulnerability.length) throw new Error('Use um multiplicador por tipo de dano.');
    return { immunity, resistance, vulnerability };
  }

  function defenseParts(data = {}, label) {
    return { base: integer(data.base, 0, label === 'Defesa' ? 9999 : 100, label, 0), bonus: integer(data.bonus, -9999, 9999, 'Bônus', 0), penalty: integer(data.penalty, 0, 9999, 'Penalidade', 0), temporary: integer(data.temporary, -9999, 9999, 'Modificador temporário', 0) };
  }
  function skillRow(data, fallback) {
    return { key: fallback.key, name: txt(data.name, 80) || fallback.name, attr: attr(data.attr, fallback.attr), pool: data.pool == null || data.pool === '' ? null : integer(data.pool, 0, 100, 'Dados'),
      training: integer(data.training, -9999, 9999, 'Treinamento', 0), bonus: integer(data.bonus, -9999, 9999, 'Bônus', 0), penalty: integer(data.penalty, 0, 9999, 'Penalidade', 0), formula: expression(data.formula) };
  }

  function presenceResult(value = {}, fallback) {
    const kind = enumValue(value.kind, outcomes, fallback);
    return { kind, amount: integer(value.amount, 0, 999999, 'Dano personalizado', 0), note: txt(value.note, 300), turns: integer(value.turns, 1, 999, 'Turnos de condição', 1) };
  }
  function presence(value = {}) {
    const enabled = value.enabled === true;
    const nex = value.nex == null || value.nex === '' ? null : integer(value.nex, 0, 100, 'NEX imune');
    const skill = mechanics.skillIndex.has(value.skill) ? value.skill : 'vontade';
    return { enabled, dt: integer(value.dt, 0, 999999, 'DT', 15), formula: expression(value.formula), nex, skill, type: damageType(value.type || 'mental'), description: txt(value.description, 4000), resource: value.resource === 'determination' ? 'determination' : 'hp', success: presenceResult(value.success, 'none'), fail: presenceResult(value.fail, 'full') };
  }
  function normalize(raw, imageCheck = (value) => value || '') {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Informe os dados da ameaça.');
    const name = txt(raw.name, 120);
    if (!name) throw new Error('Informe o nome da ameaça.');
    const hpMax = integer(raw.hp?.max, 1, max, 'Vida máxima', 10);
    const attrs = Object.fromEntries(motor.keys.map((key) => [key, defenseParts(raw.attrs?.[key], key)]));
    const knownSkills = new Map(rows(raw.skills, 60, 'perícias').map((entry) => [entry.key, entry]));
    const skills = mechanics.skills.map((entry) => skillRow(knownSkills.get(entry.key) || {}, entry));
    for (const entry of knownSkills.values()) if (!mechanics.skillIndex.has(entry.key) && txt(entry.name)) {
      const key = fold(entry.key || entry.name).replace(/[^a-z0-9_-]/g, '');
      if (key && !skills.some((other) => other.key === key)) skills.push(skillRow(entry, { key, name: '', attr: 'AGI' }));
    }
    const abilities = rows(raw.abilities, 25, 'habilidades').filter((entry) => txt(entry.name)).map((entry, index) => ({ key: `a${index}`, name: txt(entry.name, 120), description: rituals.rich(entry.description), category: enumValue(entry.category, abilityTypes, 'active'),
      condition: txt(entry.condition, 240), duration: integer(entry.duration, 0, 999, 'Duração', 0), cost: integer(entry.cost, 0, 99999, 'Custo', 0), recharge: integer(entry.recharge, 0, 999, 'Recarga', 0), limit: integer(entry.limit, 0, 999, 'Utilizações', 0), temporaryHp: integer(entry.temporaryHp, 0, max, 'Vida temporária', 0), defense: integer(entry.defense, -9999, 9999, 'Defesa temporária', 0), phase: integer(entry.phase, 0, 12, 'Fase exigida', 0) }));
    const actions = rows(raw.actions, 25, 'ações').filter((entry) => txt(entry.name)).map((entry, index) => ({ key: `x${index}`, name: txt(entry.name, 120), execution: txt(entry.execution, 80), attr: attr(entry.attr), pool: entry.pool == null || entry.pool === '' ? null : integer(entry.pool, 0, 100, 'Dados'), bonus: integer(entry.bonus, -9999, 9999, 'Bônus', 0), test: expression(entry.test),
      range: txt(entry.range, 120), area: txt(entry.area, 120), target: txt(entry.target, 120), resistance: txt(entry.resistance, 120), effect: rituals.rich(entry.effect), damage: components(entry.damage), phase: integer(entry.phase, 0, 12, 'Fase exigida', 0) }));
    const phases = rows(raw.phases, 12, 'fases').filter((entry) => txt(entry.name)).map((entry) => ({ name: txt(entry.name, 120), title: txt(entry.title, 120), threshold: integer(entry.threshold, 0, 100, 'Limiar da fase', 100),
      defense: integer(entry.defense, -9999, 9999, 'Defesa de fase', 0), movement: integer(entry.movement, -9999, 9999, 'Deslocamento de fase', 0), damage: integer(entry.damage, -9999, 9999, 'Dano de fase', 0), notes: txt(entry.notes, 2000), attrs: Object.fromEntries(motor.keys.map((key) => [key, integer(entry.attrs?.[key], -100, 100, 'Atributo de fase', 0)])), protection: protections(entry.protection), presence: entry.presence?.enabled ? presence(entry.presence) : null, image: imageCheck(entry.image) }))
      .sort((a, b) => b.threshold - a.threshold);
    if (new Set(phases.map(({ threshold }) => threshold)).size !== phases.length) throw new Error('Use um limiar de vida diferente em cada fase.');
    return { name, image: imageCheck(raw.image), imageMode: ['contain', 'cover', 'center', 'full', 'banner', 'token'].includes(raw.imageMode) ? raw.imageMode : 'contain', type: txt(raw.type, 80), element: enumValue(raw.element, elements, ''),
      secondary: Array.isArray(raw.secondary) ? [...new Set(raw.secondary)].filter((item) => own(elements, item) && item !== raw.element) : [], size: integer(raw.size, 1, 6, 'Tamanho', 3), vd: integer(raw.vd, 0, Number.MAX_SAFE_INTEGER, 'VD', 0),
      folder: txt(raw.folder, 100), favorite: raw.favorite === true, description: rituals.rich(raw.description), appearance: rituals.rich(raw.appearance), behavior: rituals.rich(raw.behavior), story: rituals.rich(raw.story), notes: txt(raw.notes, 12000),
      hp: { max: hpMax, current: integer(raw.hp?.current, 0, hpMax, 'Vida atual', hpMax), temporary: integer(raw.hp?.temporary, 0, max, 'Vida temporária', 0) }, attrs, defense: defenseParts(raw.defense, 'Defesa'),
      movement: rows(raw.movement, 12, 'deslocamentos').map((row) => ({ kind: enumValue(row.kind, movementTypes, 'custom'), label: txt(row.label, 100), meters: number(row.meters, 999999, 'Metros', 0) })),
      senses: rows(raw.senses, 25, 'sentidos').filter((row) => txt(row.name)).map((row) => ({ name: txt(row.name, 100), range: txt(row.range, 100), description: txt(row.description, 1500) })),
      skills, protection: protections(raw.protection), presence: presence(raw.presence), abilities, actions, phases, autoPhase: raw.autoPhase !== false, energy: integer(raw.energy, 0, 99999, 'Recurso de habilidades', 0) };
  }

  function health(hp) {
    const percent = 100 * hp.current / hp.max;
    const id = percent > 75 ? 'healthy' : percent > 50 ? 'wounded' : percent > 25 ? 'severe' : percent > 0 ? 'critical' : 'defeated';
    return { percent, id, label: { healthy: 'Saudável', wounded: 'Ferido', severe: 'Gravemente ferido', critical: 'Crítico', defeated: 'Derrotado' }[id] };
  }
  function healthChange(hp, command) {
    const next = { temporary: 0, ...hp };
    const { op } = command;
    if (op === 'edit') {
      next.max = integer(command.max, 1, max, 'Vida máxima');
      next.current = integer(command.current, 0, next.max, 'Vida atual');
    } else if (op === 'full') next.current = next.max;
    else if (['damage', 'heal', 'temporary'].includes(op)) {
      const amount = integer(command.amount, 0, max, 'Quantidade');
      if (op === 'damage') {
        const absorbed = Math.min(next.temporary, amount);
        next.temporary -= absorbed;
        next.current = Math.max(0, next.current - (amount - absorbed));
      }
      if (op === 'heal') next.current = Math.min(next.max, next.current + amount);
      if (op === 'temporary') next.temporary = Math.min(max, next.temporary + amount);
    } else throw new Error('Ação de Vida indisponível.');
    return next;
  }

  function adjustDamage(parts, protection, config = {}, confirmed = false) {
    const totals = new Map();
    for (const { type, total } of parts) {
      integer(total, 0, max, 'Dano');
      const key = damageType(type);
      totals.set(key, Math.min(max, (totals.get(key) || 0) + total));
    }
    const rounding = { ceil: Math.ceil, round: Math.round, floor: Math.floor }[config?.rounding] || Math.floor;
    const breakdown = [...totals].map(([type, raw]) => {
      const immune = protection.immunity.some((row) => !row.condition && row.type === type);
      const applicable = protection.resistance.filter((row) => row.type === type);
      const resistance = applicable.filter((row) => !row.when || confirmed).reduce((sum, row) => sum + row.value, 0);
      const conditions = applicable.map((row) => row.when).filter(Boolean);
      const multiplier = protection.vulnerability.find((row) => row.type === type)?.multiplier || 1;
      const adjusted = immune ? 0 : Math.min(max, rounding(Math.max(0, config?.order === 'vulnerability-first' ? raw * multiplier - resistance : (raw - resistance) * multiplier)));
      return { type, raw, immune, resistance, multiplier, conditions, adjusted };
    });
    return { breakdown, total: Math.min(max, breakdown.reduce((total, row) => total + row.adjusted, 0)) };
  }

  const partValue = (value) => value.base + value.bonus - value.penalty + value.temporary;
  const attribute = (model, key, phase) => Math.max(0, Math.min(100, partValue(model.attrs[key]) + (phase?.attrs[key] || 0)));
  const defense = (model, phase, effect = 0) => Math.max(0, partValue(model.defense) + (phase?.defense || 0) + effect);
  const skillTotal = (skill) => skill.training + skill.bonus - skill.penalty;
  const rollSkill = (model, skill, phase, random = Math.random) => skill.formula ? rules.rollFormula(skill.formula, random) : rules.rollCheck(skill.pool ?? attribute(model, skill.attr, phase), skillTotal(skill), 0, random);
  const phaseFor = (model, hp, previous = -1) => Math.max(previous, model.phases.findLastIndex((phase) => health(hp).percent <= phase.threshold));
  const phaseProtection = (model, phase) => !phase ? model.protection : { immunity: [...model.protection.immunity, ...phase.protection.immunity], resistance: [...model.protection.resistance, ...phase.protection.resistance], vulnerability: [...phase.protection.vulnerability, ...model.protection.vulnerability] };
  const api = { sizes, elements, movementTypes, outcomes, abilityTypes, max, normalize, damageType, damageLabel, components, rollDamage, health, healthChange, adjustDamage, attribute, defense, skillTotal, rollSkill, phaseFor, phaseProtection, presence, fold };
  if (node) module.exports = api;
  else window.LimiarAmeacas = api;
})();
