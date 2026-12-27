(() => {
  'use strict';
  const origins = typeof module !== 'undefined' && module.exports ? require('./origens.js') : window.LimiarOrigens;

  const attributes = { AGI: 'Agilidade', FOR: 'Força', INT: 'Intelecto', PRE: 'Presença', VIG: 'Vigor' };
  const skills = [
    ['acrobacia', 'Acrobacia', 'AGI', '+'], ['adestramento', 'Adestramento', 'PRE', '*'], ['artes', 'Artes', 'PRE', '*'],
    ['atletismo', 'Atletismo', 'FOR'], ['atualidades', 'Atualidades', 'INT', '', 5], ['ciencias', 'Ciências', 'INT', '*'],
    ['crime', 'Crime', 'AGI', '*+'], ['diplomacia', 'Diplomacia', 'PRE', '', 5], ['enganacao', 'Enganação', 'PRE'],
    ['fortitude', 'Fortitude', 'VIG', '', 5], ['furtividade', 'Furtividade', 'AGI', '+'], ['iniciativa', 'Iniciativa', 'AGI', '', 5],
    ['intimidacao', 'Intimidação', 'PRE'], ['intuicao', 'Intuição', 'PRE'], ['investigacao', 'Investigação', 'INT'],
    ['luta', 'Luta', 'FOR', '', 5], ['medicina', 'Medicina', 'INT'], ['ocultismo', 'Ocultismo', 'INT', '*', 5, 2],
    ['percepcao', 'Percepção', 'PRE', '', 5], ['pilotagem', 'Pilotagem', 'AGI', '*'], ['pontaria', 'Pontaria', 'AGI'],
    ['profissao', 'Profissão', 'INT', '*', 5], ['reflexos', 'Reflexos', 'AGI', '', 5], ['religiao', 'Religião', 'PRE', '*'],
    ['sobrevivencia', 'Sobrevivência', 'INT'], ['tatica', 'Tática', 'INT', '*'], ['tecnologia', 'Tecnologia', 'INT', '*', 5, 2], ['vontade', 'Vontade', 'PRE'],
  ].map(([key, name, attr, marks = '', training = 0, others = 0]) => ({ key, name, attr, marks, training, others }));
  const skillIndex = new Map(skills.map((item) => [item.key, item]));
  const classes = { combatente: [1, []], especialista: [7, []], ocultista: [3, ['ocultismo', 'vontade']] };
  const ranks = [[0, 'Destreinado', '#A1A1AA'], [5, 'Treinado', '#22C55E'], [10, 'Veterano', '#3B82F6'], [15, 'Expert', '#F97316']];
  const damageTypes = {
    balistico: ['Balístico', 'Físico', '#CBD5E1', '◈', 'Dano provocado por um projétil balístico.'],
    corte: ['Corte', 'Físico', '#E5E7EB', '╱', 'Lesão produzida por lâminas e arestas.'],
    impacto: ['Impacto', 'Físico', '#D4A373', '✹', 'Lesão de golpes, choques e colisões.'],
    perfuracao: ['Perfuração', 'Físico', '#94A3B8', '➶', 'Lesão provocada por uma ponta ou projétil.'],
    eletricidade: ['Eletricidade', 'Especial', '#38BDF8', 'ϟ', 'Dano de uma descarga elétrica.'],
    fogo: ['Fogo', 'Especial', '#F97316', '♨', 'Dano causado por chamas ou calor intenso.'],
    frio: ['Frio', 'Especial', '#67E8F9', '❄', 'Dano causado por baixas temperaturas.'],
    mental: ['Mental', 'Especial', '#C084FC', '◌', 'Dano que afeta a mente.'],
    quimico: ['Químico', 'Especial', '#84CC16', '◆', 'Dano por compostos corrosivos, tóxicos ou reativos.'],
    sangue: ['Sangue', 'Paranormal', '#DC2626', '♥', 'Dano paranormal associado a Sangue.'],
    medo: ['Medo', 'Paranormal', '#FFFFFF', '◉', 'Dano paranormal associado a Medo.'],
    morte: ['Morte', 'Paranormal', '#737373', '☠', 'Dano paranormal associado a Morte.'],
    conhecimento: ['Conhecimento', 'Paranormal', '#FACC15', '⌘', 'Dano paranormal associado a Conhecimento.'],
    energia: ['Energia', 'Paranormal', '#A855F7', '✦', 'Dano paranormal associado a Energia.'],
  };
  const genericDamage = ['Sem tipo', 'Geral', '#A1A1AA', '◇', 'Dano genérico, sem ajuste por tipo.'];
  const weaponTypes = { melee: ['Corpo a corpo', 'swords'], thrown: ['Arma de arremesso', 'bolt'], ranged: ['Arma de disparo', 'target'], firearm: ['Arma de fogo', 'crosshair'] };
  const roman = ['', 'I', 'II', 'III', 'IV'];
  const category = (value) => (Number.isInteger(value) && value >= 1 && value <= 4 ? value : Math.max(0, roman.indexOf(String(value).toUpperCase())) || (/^[1-4]$/.test(String(value)) ? Number(value) : 0));
  const attackId = (value) => typeof value === 'string' && /^[\w-]{1,100}$/.test(value);
  const bounded = (value, low, high, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
  const roundLoad = (value) => Math.round(value * 100) / 100;
  const formatName = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : '';

  function trainingRank(training) { return ranks.findLast(([minimum]) => training >= minimum) || ranks[0]; }

  function skillAllowance(className, intellect, plan = {}) {
    const job = String(className).toLowerCase().trim();
    const [base, fixed] = Object.hasOwn(classes, job) ? classes[job] : [0, []];
    const list = (values) => [...new Set(Array.isArray(values) ? values.filter((key) => skillIndex.has(key)) : [])];
    const meta = origins?.planOptions(plan) || {};
    const entry = origins?.get(meta.originId);
    const mandatory = meta.manualOnly ? [] : meta.classPicks && job === 'combatente' ? meta.classPicks : fixed;
    const origin = entry?.skills.length ? [...entry.skills] : list(plan.origin);
    const selected = list(plan.selected);
    const collisions = entry ? mandatory.filter(key => origin.includes(key)) : [];
    // Manter o índice da vaga mesmo quando a segunda é preenchida primeiro.
    const reserved = new Set([...mandatory,...origin,...selected]);
    const slots = collisions.map((_,index) => {
      const key = Array.isArray(plan.swaps) && plan.swaps[index];
      if (!skillIndex.has(key) || reserved.has(key)) return '';
      reserved.add(key);
      return key;
    });
    const swaps = slots.filter(Boolean);
    const automatic = [...new Set([...mandatory, ...origin, ...swaps])];
    const selectable = Math.max(0, base + Math.trunc(bounded(intellect, 0, 999)));
    const chosen = selected.filter((key) => !automatic.includes(key));
    return { selectable, mandatory: [...mandatory], origin, selected, automatic, collisions, slots, swaps, chosen, remaining: selectable - chosen.length };
  }

  function retainSwaps(job, intellect, previous, next) {
    const before = skillAllowance(job,intellect,previous || {});
    const after = skillAllowance(job,intellect,next);
    const swaps = after.collisions.map(key => before.slots[before.collisions.indexOf(key)] || '');
    return skillAllowance(job,intellect,{...next,swaps}).slots;
  }

  function validateTrainingPlan(plan, className, intellect) {
    if (plan == null) return null;
    const meta = origins?.planOptions(plan) || {};
    if (!Object.hasOwn(classes, String(className).toLowerCase().trim()) && !meta.manualOnly) throw new Error('Escolha uma das classes com distribuição de perícias.');
    if (plan.originId && !meta.originId) throw new Error('Origem inválida.');
    for (const group of ['selected', 'origin']) {
      const list = plan[group];
      if (!Array.isArray(list) || list.length > skills.length || list.some((key) => !skillIndex.has(key)) || new Set(list).size !== list.length) throw new Error('A distribuição contém perícias inválidas ou repetidas.');
    }
    const result = skillAllowance(className, intellect, plan);
    if (result.remaining < 0) throw new Error(`Remova ${-result.remaining} perícia(s) de livre escolha para respeitar o limite.`);
    if (result.origin.length > 12) throw new Error('Informe até 12 treinamentos concedidos pela origem.');
    if (meta.originId === 'amnesico' && result.origin.length > 2) throw new Error('O mestre escolhe até duas perícias distintas.');
    return { selected: result.selected, origin: result.origin, ...meta, ...(meta.originId ? {swaps:result.slots} : {}) };
  }

  function skillTraining(records, className, intellect, plan) {
    if (!plan) return records;
    const allocation = skillAllowance(className, intellect, plan);
    return Object.fromEntries(skills.map(({ key }) => {
      const old = records?.[key] || {};
      const manualTraining = bounded(old.manualTraining ?? old.training, 0, 99);
      const sources = [allocation.mandatory.includes(key) && 'Classe', allocation.origin.includes(key) && 'Origem', allocation.selected.includes(key) && !allocation.mandatory.includes(key) && 'Livre escolha'].filter(Boolean);
      if (allocation.swaps.includes(key)) sources.push('Classe · substituição');
      const training = Math.max(manualTraining, sources.length ? 5 : 0);
      if (manualTraining > 0) sources.push(old.manualSource || 'Treinamento adicional');
      return [key, { ...old, manualTraining, training, sources }];
    }));
  }

  function loadAdjustment(sheet) {
    if (Number.isFinite(sheet.loadAdjustment)) return roundLoad(bounded(sheet.loadAdjustment, -999, 99999));
    const old = sheet.capacity;
    // O valor antigo de 5 também era gravado como padrão em fichas nunca ajustadas.
    return Number.isFinite(old) && old !== 5 ? roundLoad(bounded(old - 5 * bounded(sheet.attributes?.FOR, 0, 999), -999, 99999)) : 0;
  }

  function itemStock(sheet, item) {
    const used = Object.hasOwn(sheet.combat?.used || {}, item.id) ? Number(sheet.combat.used[item.id]) : 0;
    return Math.max(0, bounded(item.quantity, 0, 999, 1) - (Number.isFinite(used) ? used : 0));
  }

  function distinct(items) {
    const identified = new Set();
    return (Array.isArray(items) ? items : []).filter((item) => {
      if (!item || typeof item !== 'object') return false;
      if (!item.id) return true;
      if (identified.has(item.id)) return false;
      identified.add(item.id); return true;
    });
  }

  function loadOf(sheet) {
    const equipped = Object.entries(sheet.combat?.equipment || {}).map(([id, effect]) => ({ ...effect, id }));
    const capacityBonus = roundLoad(loadAdjustment(sheet) + distinct([...equipped, ...(sheet.abilities || [])]).reduce((sum, item) => sum + bounded(item.carryBonus, -99, 999), 0));
    const strength = Math.max(0, Number.isFinite(sheet.attributes?.FOR) ? sheet.attributes.FOR : 0);
    const base = strength * 5;
    const capacity = roundLoad(Math.max(0, base + capacityBonus));
    const used = roundLoad(distinct(sheet.inventory).reduce((sum, item) => sum + itemStock(sheet, item) * bounded(item.weight, 0, 99999), 0) +
      distinct(sheet.attacks).reduce((sum, item) => sum + bounded(item.spaces, 0, 99999), 0));
    const excess = roundLoad(Math.max(0, used - capacity));
    const ratio = capacity ? used / capacity : 0;
    const occupancy = Math.floor(ratio * 10000 + 1e-8) / 100;
    const percent = capacity > 0 ? Math.max(excess > 0 ? 100.01 : 0, occupancy) : used > 0 ? null : 0;
    const status = excess > 0 ? 'over' : ratio >= .8 ? 'high' : ratio >= .6 ? 'medium' : 'normal';
    return { base, capacityBonus, capacity, used, excess, percent, status, overloaded: excess > 0 };
  }

  function damageComponents(input, parse) {
    if (!Array.isArray(input) || !input.length || input.length > 12) throw new Error('Cadastre de 1 a 12 componentes de dano.');
    let diceCount = 0;
    const result = input.map((part, index) => {
      if (typeof part?.type !== 'string' || !Object.hasOwn(damageTypes, part.type) && part.type !== 'generic') throw new Error('Escolha um tipo de dano válido.');
      if (part.critical != null && typeof part.critical !== 'boolean') throw new Error('Confira a multiplicação no crítico.');
      if (typeof part.formula !== 'string') throw new Error('Informe os dados do componente.');
      const { text, terms } = parse(part.formula);
      diceCount += terms.reduce((sum, term) => sum + (term.count || 0), 0);
      const fixed = part.fixed ?? 0;
      if (!Number.isInteger(fixed) || Math.abs(fixed) > 999) throw new Error('O bônus fixo precisa ser inteiro, entre −999 e 999.');
      return { type: part.type, label: formatName(part.label, 55) || (index === 0 ? 'Dano primário' : index === 1 ? 'Dano secundário' : `Dano ${index + 1}`), formula: text, critical: part.critical !== false,
        fixed, attribute: Object.keys(attributes).includes(part.attribute) ? part.attribute : '', condition: ['critical', 'manual'].includes(part.condition) ? part.condition : 'always' };
    });
    if (diceCount > 100) throw new Error('O ataque pode usar até 100 dados antes do crítico.');
    return result;
  }

  const criticalLimits = Object.freeze({ attack: 20, weapon: 5 });

  function weapon(input, parse, { strict = true, attack = false } = {}) {
    const maxMultiplier = attack ? criticalLimits.attack : criticalLimits.weapon;
    if (attack && input?.multiplier !== undefined && (!Number.isSafeInteger(input.multiplier) || input.multiplier < 1 || input.multiplier > maxMultiplier)) {
      throw new Error(`O multiplicador deve ser um inteiro de 1 a ${maxMultiplier}.`);
    }
    const name = formatName(input?.name);
    if (!name) throw new Error('Informe o nome da arma.');
    const existing = !Object.hasOwn(input, 'components');
    const formula = (value) => {
      if (typeof value !== 'string' || !value.trim()) return '';
      try { return parse(value).text; } catch (error) { if (strict) throw error; return formatName(value, 100); }
    };
    const check = skillIndex.has(input.check) ? input.check : '';
    const attribute = Object.keys(attributes).includes(input.attribute) ? input.attribute : skillIndex.get(check)?.attr || '';
    const numbers = (key, min, max, fallback) => Math.trunc(bounded(input[key], min, max, fallback));
    const base = { id: attackId(input.id) ? input.id : '', name, check, attribute, damage: formula(input.damage), criticalDamage: formula(input.criticalDamage),
      critical: formatName(input.critical), category: formatName(input.category), weaponType: formatName(input.weaponType), range: formatName(input.range),
      description: formatName(input.description, 2000), modifications: formatName(input.modifications, 2000), effects: formatName(input.effects, 2000),
      notes: formatName(input.notes, 4000), pdCost: numbers('pdCost', 0, 999, 0), criticalAt: numbers('criticalAt', 2, 20, 20),
      multiplier: numbers('multiplier', 1, maxMultiplier, 2), ammo: input.ammo == null ? null : numbers('ammo', 0, 999, 0), spaces: roundLoad(bounded(input.spaces, 0, 999, 0)), photo: typeof input.photo === 'string' ? input.photo : '' };
    base.category = category(input.category) || base.category;
    base.favorite = input.favorite === true;
    base.criticalBonus = numbers('criticalBonus', -999, 999, 0);
    if (strict && input.attackBonus !== undefined && (!Number.isSafeInteger(input.attackBonus) || Math.abs(input.attackBonus) > 999)) throw new Error('Bônus de ataque inválido.');
    base.attackBonus = numbers('attackBonus', -999, 999, 0);
    if (!existing) base.components = damageComponents(input.components, parse);
    return base;
  }

  function threatChance(margin, attribute) {
    const below = (margin - 1) / 20;
    return attribute ? 100 * (1 - below ** attribute) : 100 * (1 - below) ** 2;
  }

  function damageProfile(input) {
    if (input == null) return {};
    if (typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some((key) => !Object.hasOwn(damageTypes, key))) throw new Error('Tipos de proteção inválidos.');
    const result = {};
    for (const [kind, value] of Object.entries(input)) {
      if (!value || typeof value !== 'object' || Object.keys(value).some((key) => !['resistance', 'vulnerable', 'immune'].includes(key))) throw new Error('Proteção de dano inválida.');
      const { resistance = 0, vulnerable = false, immune = false } = value;
      if (!Number.isInteger(resistance) || resistance < 0 || resistance > 999 || typeof vulnerable !== 'boolean' || typeof immune !== 'boolean') throw new Error('Use uma resistência inteira de 0 a 999.');
      if (resistance || vulnerable || immune) result[kind] = { resistance, vulnerable, immune };
    }
    return result;
  }

  function damageRules(input) {
    const { multiplier = 2, order = 'resist-first', rounding = 'floor' } = input || {};
    if (!Number.isFinite(multiplier) || multiplier < 1 || multiplier > 5 || !['resist-first', 'vulnerability-first'].includes(order) || !['floor', 'round', 'ceil'].includes(rounding)) throw new Error('Configuração de dano inválida.');
    return { multiplier, order, rounding };
  }

  function adjustDamage(components, defense, config) {
    const profile = damageProfile(defense);
    const { multiplier, order, rounding } = damageRules(config);
    const grouped = new Map();
    for (const { type, total } of components) grouped.set(type, (grouped.get(type) || 0) + total);
    const breakdown = [...grouped].map(([type, raw]) => {
      const { resistance = 0, vulnerable = false, immune = false } = profile[type] || {};
      const factor = vulnerable ? multiplier : 1;
      const adjusted = immune ? 0 : Math.max(0, Math[rounding](order === 'resist-first' ? (raw - resistance) * factor : raw * factor - resistance));
      return { type, raw, adjusted, resistance, vulnerable, immune };
    });
    return { total: breakdown.reduce((sum, part) => sum + part.adjusted, 0), breakdown };
  }

  const api = { attributes, skills, skillIndex, ranks, trainingRank, skillAllowance, retainSwaps, validateTrainingPlan, skillTraining, loadAdjustment,
    itemStock, loadOf, damageTypes, genericDamage, damageComponents, damageProfile, damageRules, adjustDamage, weapon, weaponTypes, criticalLimits, roman, category, threatChance };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarMecanicas = api;
})();
