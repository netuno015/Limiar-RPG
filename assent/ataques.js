(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const rules = node ? require('./regras.js') : window.LimiarRules;
  const { mechanics, motor, rituals } = rules;
  const limit = 200;
  const modes = ['test', 'full', 'damage', 'critical'];
  const validId = (id) => motor.safeId(id) && !Object.hasOwn(Object.prototype, id);

  function source(weapons, id) {
    const matches = weapons.filter((weapon) => weapon.id === id);
    if (!validId(id) || matches.length !== 1) throw new Error('Selecione uma arma válida desta ficha.');
    return matches[0];
  }

  // As armas anteriores ao cadastro por componentes continuam utilizáveis.
  function fromWeapon(weapon) {
    const components = weapon.components || (weapon.damage ? [{ type: 'generic', formula: weapon.damage, critical: true }] : []);
    return { ...weapon, components, description: rituals.fromPlain(weapon.description),
      range: weapon.range || (weapon.weaponType === 'melee' ? 'melee' : ''), weaponId: '', favorite: false };
  }

  function materialize(entry, weapons) {
    if (!entry.weaponId) return entry;
    return { ...fromWeapon(source(weapons, entry.weaponId)), id: entry.id, favorite: entry.favorite, weaponId: entry.weaponId };
  }

  function validate(data) {
    if (typeof data?.name !== 'string' || !data.name.trim() || data.name.length > 120) throw new Error('Informe um nome com até 120 caracteres.');
    if (!motor.keys.includes(data.attribute) || data.check && !mechanics.skillIndex.has(data.check)) throw new Error('Confira o atributo e a perícia.');
    for (const [field, min, max] of [['criticalAt', 2, 20], ['multiplier', 1, mechanics.criticalLimits.attack], ['attackBonus', -999, 999], ['criticalBonus', -999, 999], ['pdCost', 0, 999]]) {
      if (data[field] !== undefined && (!Number.isSafeInteger(data[field]) || data[field] < min || data[field] > max)) throw new Error('Confira os bônus, o custo e os limites do crítico.');
    }
    if (!Array.isArray(data.components) || !data.components.length || data.components.length > 12 || (data.components[0]?.condition || 'always') !== 'always') {
      throw new Error('Informe um dano primário permanente e até 11 componentes adicionais.');
    }
    for (const part of data.components) {
      if (!part || part.attribute && !motor.keys.includes(part.attribute) || part.condition && !['always', 'critical', 'manual'].includes(part.condition)) throw new Error('Confira o atributo e a condição de dano.');
    }
  }

  function normalize(entry, weapons, image) {
    if (!validId(entry?.id)) throw new Error('Identificador de ataque inválido.');
    if (entry.weaponId) {
      const linked = { id: entry.id, weaponId: entry.weaponId, favorite: entry.favorite === true };
      const weapon = materialize(linked, weapons);
      validate(weapon);
      mechanics.damageComponents(weapon.components, rules.parseDice);
      return linked;
    }
    validate(entry);
    const data = mechanics.weapon({ ...entry, description: '', photo: image(entry.photo) }, rules.parseDice, { attack: true });
    data.description = rituals.rich(entry.description);
    return data;
  }

  function normalizeList(list, weapons, image, strict = false) {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > limit && strict) {
      if (strict) throw new Error('A lista de ataques aceita até 200 registros.');
      return [];
    }
    const unique = new Map();
    for (const entry of list.slice(0, limit)) {
      try {
        if (unique.has(entry?.id)) throw new Error('Há ataques com o mesmo identificador.');
        const clean = normalize(entry, weapons, image);
        unique.set(clean.id, clean);
      } catch (error) {
        if (strict) throw error;
      }
    }
    return [...unique.values()];
  }

  function command(sheet, id, mode, difficulty = null, includeConditional = false) {
    if (!modes.includes(mode) || !validId(id)) throw new Error('Ação inválida.');
    const entry = sheet.combatAttacks?.find((item) => item.id === id);
    if (!entry) throw new Error('Ataque indisponível nesta ficha.');
    const attack = materialize(entry, sheet.attacks);
    if (mode === 'full' && difficulty !== null && (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 999)) throw new Error('Dificuldade inválida.');
    return rules.weaponAction(sheet, attack, mode === 'full' ? difficulty : null, includeConditional === true, mode);
  }

  // Só há necessidade de convolução se um piso ou teto cortar a distribuição.
  // Cada dado uniforme subtraído tem a mesma distribuição transladada desde o mínimo.
  function stats({ plan, apply, part, formula }) {
    const raw = rituals.diceStats(plan.text, () => plan);
    const min = apply(raw.min);
    const max = apply(raw.max);
    let mean = apply(raw.mean);
    let estimated = false;
    if (min !== max && mean !== (min + max) / 2) {
      const span = raw.max - raw.min;
      const dice = plan.terms.reduce((total, term) => total + (term.count || 0), 0);
      if (span * dice > 120000 || span > 8000) estimated = true;
      else {
        let dist = [1];
        for (const { count, sides } of plan.terms) {
          for (let i = 0; i < count; i++) {
            const next = new Float64Array(dist.length + sides - 1);
            let sum = 0;
            for (let k = 0; k < next.length; k++) {
              sum += (dist[k] || 0) - (dist[k - sides] || 0);
              next[k] = Math.max(0, sum / sides);
            }
            dist = next;
          }
        }
        mean = dist.reduce((total, weight, i) => total + weight * apply(raw.min + i), 0);
      }
    }
    return { min, max, mean, estimated, type: part.type, formula };
  }

  function preview(sheet, attack, conditional = false) {
    const action = rules.weaponAction(sheet, attack, null, conditional, 'preview');
    const pool = motor.attribute(sheet, action.attribute).total;
    const damage = (critical) => {
      const parts = rules.weaponDamagePlan(sheet, action, critical).map(stats);
      const sum = (key) => parts.reduce((total, part) => total + part[key], 0);
      return { parts, min: sum('min'), max: sum('max'), mean: sum('mean'), estimated: parts.some((part) => part.estimated) };
    };
    return { pool, action, normal: damage(false), critical: damage(true) };
  }

  const api = { limit, modes, fromWeapon, materialize, normalize, normalizeList, command, preview };
  if (node) module.exports = api;
  else window.LimiarAtaques = api;
})();
