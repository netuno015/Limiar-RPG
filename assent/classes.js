(() => {
  'use strict';

  const progression = typeof module !== 'undefined' && module.exports ? require('./progressao.js') : window.LimiarProgressao;
  const levels = progression.defaultRules().map(({ level, nex }) => ({ level, nex }));
  const classes = {
    combatente: { name: 'Combatente', icon: 'swords', description: 'Combate, resistência física e domínio de armamentos.' },
    especialista: { name: 'Especialista', icon: 'target', description: 'Investigação, conhecimento, perícias e versatilidade.' },
    ocultista: { name: 'Ocultista', icon: 'sigil', description: 'Conhecimento paranormal, manipulação de elementos e rituais.' },
  };
  const choices = {
    trail: { name: 'Habilidade de trilha', plural: 'Habilidades de trilha', at: [10, 40, 65, 99], hint: 'Registre a habilidade da sua trilha para este marco.' },
    power: { name: 'Poder de classe', plural: 'Poderes de classe', at: [15, 30, 45, 60, 75, 90], hint: 'Registre o poder de classe que escolheu.' },
    attribute: { name: 'Aumento de atributo', plural: 'Aumentos de atributo', at: [20, 50, 80, 95], hint: 'Indique o atributo que decidiu aumentar.' },
    training: { name: 'Grau de treinamento', plural: 'Graus de treinamento', at: [35, 70], hint: 'Anote as perícias escolhidas e os novos graus de treinamento.' },
    versatility: { name: 'Versatilidade', plural: 'Versatilidade', at: [50], hint: 'Descreva sua escolha de versatilidade.' },
  };
  const tiers = [5, 25, 55, 85];
  const exclusives = {
    combatente: [
      { kind: 'attack', name: 'Ataque especial', column: 'Bônus máximo', at: tiers, cost: true,
        values: ['+5', '+10', '+15', '+20'], hint: 'Este é o bônus máximo de Ataque especial para o custo indicado.' },
    ],
    especialista: [
      { kind: 'eclectic', name: 'Eclético', at: [5], hint: 'Habilidade inicial do especialista, desbloqueada junto com Perito.' },
      { kind: 'expertise', name: 'Perito', column: 'Dados adicionais', at: tiers, cost: true,
        values: ['+1d6', '+1d8', '+1d10', '+1d12'], hint: 'O dado de Perito deste marco substitui o anterior.' },
      { kind: 'ingenuity', name: 'Engenhosidade', column: 'Graduação', at: [40, 75],
        values: ['Veterano', 'Expert'], hint: 'Esta é a graduação de Engenhosidade disponível a partir deste marco.' },
    ],
    ocultista: [
      { kind: 'circle', name: 'Escolhido pelo Outro Lado', column: 'Círculo desbloqueado', at: tiers,
        values: ['1º círculo', '2º círculo', '3º círculo', '4º círculo'], hint: 'Este é o círculo mais alto liberado para seus rituais.' },
    ],
  };

  const limit = 160;
  const validIds = new Set();
  const tables = {};
  for (const [key, info] of Object.entries(classes)) {
    tables[key] = levels.map(({ level, nex }) => {
      const benefits = [];
      for (const item of exclusives[key]) {
        const i = item.at.indexOf(nex);
        if (i >= 0) benefits.push({ kind: item.kind, name: item.name, hint: item.hint,
          value: item.values?.[i], cost: item.cost ? i + 2 : undefined, tier: i });
      }
      for (const [kind, item] of Object.entries(choices)) {
        if (!item.at.includes(nex)) continue;
        const id = `${key}:${nex}:${kind}`;
        validIds.add(id);
        benefits.push({ kind, id, name: kind === 'power' ? `Poder de ${info.name.toLowerCase()}` : item.name, hint: item.hint });
      }
      return { level, nex, benefits };
    });
  }

  function keyFor(name) {
    const key = typeof name === 'string' && name.trim().toLowerCase();
    return Object.hasOwn(classes, key) ? key : null;
  }

  // Somente registros textuais. NEX, custo, graduação e disponibilidade vêm sempre das tabelas.
  function normalizeChoices(raw, strict = false) {
    const result = {};
    const invalid = () => { if (strict) throw new Error('Escolha de classe inválida. Confira o marco e o texto informado.'); };
    if (raw === undefined) return result;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalid();
      return result;
    }
    for (const [id, value] of Object.entries(raw)) {
      if (!validIds.has(id) || typeof value !== 'string' || value.length > limit || !value.trim() || /[\u0000-\u001f\u007f]/u.test(value)) {
        invalid();
        continue;
      }
      result[id] = value.trim();
    }
    return result;
  }

  function evaluate(key, nex, saved) {
    if (!Object.hasOwn(tables, key) || !Number.isFinite(nex)) return null;
    const records = normalizeChoices(saved);
    const current = tables[key].findLastIndex((row) => row.nex <= nex);
    const active = new Map();
    const counts = Object.fromEntries(Object.entries(choices).map(([kind, item]) =>
      [kind, { name: item.plural, total: item.at.length, available: 0, selected: 0 }]));
    let available = 0;
    let selected = 0;
    const rows = tables[key].map((row, i) => {
      const unlocked = i <= current;
      const status = i === current ? 'current' : i === current + 1 ? 'next' : unlocked ? 'unlocked' : 'future';
      const benefits = row.benefits.map((item) => {
        const choice = item.id && unlocked ? records[item.id] : undefined;
        if (unlocked) {
          if (!item.id) active.set(item.kind, { ...item, nex: row.nex });
          else {
            available++;
            counts[item.kind].available++;
            if (choice) {
              selected++;
              counts[item.kind].selected++;
            }
          }
        }
        return { ...item, choice, pending: Boolean(item.id && unlocked && !choice) };
      });
      return { ...row, unlocked, status, benefits, pending: benefits.some((item) => item.pending) };
    });
    const upgrades = exclusives[key].filter((group) => group.column).map(({ kind, name, column, cost }) => ({
      kind, name, column, cost,
      tiers: rows.flatMap((row) => row.benefits.filter((item) => item.kind === kind)
        .map((item) => ({ ...item, nex: row.nex, level: row.level, active: active.get(kind)?.nex === row.nex }))),
    }));
    return { rows, upgrades, active: [...active.values()], counts, available, selected, pending: available - selected,
      current: rows[current], next: rows[current + 1] };
  }

  function crossed(key, from, to, saved) {
    if (!Number.isFinite(from) || to <= from) return [];
    return evaluate(key, to, saved)?.rows.filter((row) => row.unlocked && row.nex > from) || [];
  }

  const api = { classes, levels, limit, keyFor, normalizeChoices, evaluate, crossed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarClasses = api;
})();
