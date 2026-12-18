(() => {
  'use strict';
  const previousNex = [0, 5, 10, 13, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95];
  const milestones = Array.from({ length: 20 }, (_, index) => ({ level: index + 1, nex: Math.min(99, 5 * (index + 1)), pd: index + 1, benefits: [] }));
  const validInt = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
  const clamp = (value, bound) => Math.max(0, Math.min(bound, value));

  function validateRules(raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > 100) throw new Error('Use de 1 a 100 linhas de progressão.');
    const seen = new Set();
    const rows = raw.map((item) => {
      if (!validInt(item?.level, 1, 999) || !validInt(item?.nex, 0, 100) || !validInt(item?.pd, 0, 999) || seen.has(item.level)) throw new Error('Confira os níveis, NEX e PD da tabela. Os níveis precisam ser únicos.');
      seen.add(item.level);
      const benefits = Array.isArray(item.benefits) ? item.benefits.filter((value) => typeof value === 'string').map((value) => value.trim().slice(0, 120)).filter(Boolean).slice(0, 12) : [];
      return { level: item.level, nex: item.nex, pd: item.pd, benefits };
    }).sort((a, b) => a.level - b.level);
    if (rows[0].level !== 1) throw new Error('A tabela de progressão precisa começar no nível 1.');
    return rows;
  }

  function derive(level, tracking = {}) {
    const rows = (tracking.rules || milestones).filter((row) => row.level <= level);
    const current = rows.at(-1) || milestones[0];
    return { nex: clamp(current.nex + (tracking.nexBonus || 0), 100), pd: clamp(current.pd + (tracking.pdBonus || 0), 999),
      benefits: [...new Set(rows.flatMap((row) => row.benefits))] };
  }

  function normalize(raw, level, known) {
    let rules = null;
    if (raw?.rules) {
      try { rules = validateRules(raw.rules); } catch { rules = null; }
    }
    const base = derive(level, { rules });
    return { rules,
      nexBonus: validInt(raw?.nexBonus, -100, 100) ? raw.nexBonus : validInt(known?.nex, 0, 100) && (rules || known.nex !== previousNex[Math.min(level, 20) - 1]) ? known.nex - base.nex : 0,
      pdBonus: validInt(raw?.pdBonus, -999, 999) ? raw.pdBonus : validInt(known?.pd, 0, 999) && known.pd > 0 ? known.pd - base.pd : 0 };
  }

  const api = { derive, normalize, validateRules, defaultRules: () => structuredClone(milestones) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarProgressao = api;
})();
