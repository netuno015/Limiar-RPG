(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const motor = node ? require('./motor.js') : window.LimiarMotor;
  const mechanics = node ? require('./mecanicas.js') : window.LimiarMecanicas;
  const { text, integer, requirements } = motor;
  const versions = { normal: 'Normal', discente: 'Discente', verdadeiro: 'Verdadeiro' };
  const elements = { medo: 'Medo', energia: 'Energia', conhecimento: 'Conhecimento', morte: 'Morte', sangue: 'Sangue', varia: 'Varia' };
  const executions = { padrao: 'Padrão', movimento: 'Movimento', reacao: 'Reação', completa: 'Completa', livre: 'Livre', flexivel: 'Padrão ou reação' };
  const distances = { curto: 'Curto', medio: 'Médio', longo: 'Longo', extremo: 'Extremo', ilimitado: 'Ilimitado' };
  const ranges = { pessoal: 'Pessoal', toque: 'Toque', adjacente: '1,5 metro', ...distances };
  const weaponRanges = { melee: 'Corpo a corpo', ...distances };
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (symbol) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[symbol]);
  const tags = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'div', 'p', 'br', 'ul', 'ol', 'li', 'blockquote', 'h2', 'h3', 'span']);
  const allowedStyle = /^(?:(?:color|background-color):\s*(?:#[a-f\d]{3,8}|rgba?\(\s*[\d.,% /]+\s*\))|font-weight:\s*(?:bold|[1-9]00)|font-style:\s*italic|text-decoration(?:-line)?:\s*(?:underline|line-through)(?:\s+(?:underline|line-through))?)$/i;
  function rich(value) {
    return text(value, 24000).replace(/<[^>]*>|</g, (token) => {
      const match = token.match(/^<\s*(\/?)\s*([a-z0-9]+)\b([^<>]*)>$/i);
      if (!match) return token === '<' ? '&lt;' : '';
      const [, closing, rawName, attrs] = match;
      const name = rawName.toLowerCase() === 'font' ? 'span' : rawName.toLowerCase();
      if (!tags.has(name)) return '';
      if (closing) return name === 'br' ? '' : `</${name}>`;
      const styles = (attrs.match(/(?:^|\s)style\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean) || '').split(';').map((part) => part.trim()).filter((part) => allowedStyle.test(part));
      const color = attrs.match(/(?:^|\s)color\s*=\s*["'](#[\da-f]{6})["']/i)?.[1];
      if (color && rawName.toLowerCase() === 'font') styles.push(`color:${color}`);
      return `<${name}${styles.length ? ` style="${styles.join(';')}"` : ''}>`;
    });
  }
  const fromPlain = (value) => escape(text(value, 18000)).replace(/\r?\n/g, '<br>');
  const enumValue = (raw, catalog, fallback = '') => {
    const value = text(raw, 100).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return Object.hasOwn(catalog, value) ? value : fallback;
  };
  const optionalDice = (raw, parse) => {
    const expression = text(raw, 100);
    return expression ? parse(expression).text : '';
  };
  const combinedDice = (formula, extra, modifier) => [formula, extra, modifier ? String(modifier) : ''].filter(Boolean).reduce((acc, value) => acc ? `${acc}${/^[+-]/.test(value) ? '' : '+'}${value}` : value, '');
  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

  function normalize(input, parse, checkImage = (value) => typeof value === 'string' && value.length <= 650000 && /^data:image\/(?:jpeg|png|webp);base64,[\w+/]+=*$/i.test(value) ? value : '') {
    const legacy = input.versions == null;
    const source = legacy ? { normal: { formula: input.effectDice, cost: Number(input.pdCost) || 0, type: 'generic' } } : input.versions;
    const variants = {};
    for (const key of Object.keys(versions)) {
      if (key !== 'normal' && !source?.[key]) continue;
      const row = source?.[key] || {};
      let formula = '';
      let extra = '';
      try { formula = optionalDice(row.formula, parse); extra = optionalDice(row.extra, parse); }
      catch (error) { if (!legacy) throw error; }
      const type = Object.hasOwn(mechanics.damageTypes, row.type) ? row.type : 'generic';
      variants[key] = { formula, extra, type, modifier: integer(row.modifier, -9999, 9999, 'Modificador fixo'), cost: integer(row.cost, 0, 999, 'Custo'),
        description: rich(row.description), range: enumValue(row.range, ranges), duration: text(row.duration), area: text(row.area), resistance: text(row.resistance), requirements: requirements(row.requirements) };
      const expression = combinedDice(formula, extra, variants[key].modifier);
      if (expression) parse(expression);
    }
    const legacyElement = text(input.element, 120);
    const element = enumValue(input.element, elements, 'varia');
    const oldCircle = Number.parseInt(input.circle, 10);
    const legacyDetail = legacy ? [input.circle && !(oldCircle >= 1 && oldCircle <= 4) ? `Círculo anterior: ${text(input.circle, 120)}` : '', input.effectDice && !variants.normal.formula ? `Fórmula anterior: ${text(input.effectDice, 120)}` : ''].filter(Boolean).join('\n') : '';
    return { id: input.id, name: text(input.name, 120), element, symbol: text(input.symbol, 12), photo: checkImage(input.photo),
      variable: text(input.variable ?? (element === 'varia' ? legacyElement : ''), 200), colorA: color(input.colorA, '#A855F7'), colorB: color(input.colorB, '#38BDF8'),
      circle: integer(legacy ? oldCircle >= 1 && oldCircle <= 4 ? oldCircle : 1 : input.circle, 1, 4, 'Círculo', 1), execution: enumValue(input.execution, executions, 'padrao'), range: enumValue(input.range, ranges, 'pessoal'),
      area: text(input.area), target: text(input.target), duration: text(input.duration), resistance: text(input.resistance), favorite: input.favorite === true,
      description: legacy ? fromPlain(input.description) : rich(input.description), effectText: legacy ? fromPlain(input.notes) : rich(input.effectText), notes: legacy ? fromPlain(legacyDetail) : rich(input.notes), versions: variants };
  }

  function diceStats(formula, parse) {
    if (!formula) return null;
    return parse(formula).terms.reduce((stats, { sign, value, count, sides }) => {
      stats.min += value === undefined ? (sign < 0 ? -count * sides : count) : sign * value;
      stats.max += value === undefined ? (sign < 0 ? -count : count * sides) : sign * value;
      stats.mean += sign * (value ?? count * (sides + 1) / 2);
      if (count) stats.variance += count * (sides ** 2 - 1) / 12;
      return stats;
    }, { min: 0, max: 0, mean: 0, variance: 0 });
  }
  function difficulty(sheet, element) {
    return motor.difficulty(sheet).total + (element && motor.power(sheet,'especialista-em-elemento',element) ? 2 : 0);
  }
  function cast(sheet, ritual, version, rules, confirmed = false) {
    const variant = Object.hasOwn(versions, version) && ritual.versions?.[version];
    if (!variant) throw new Error('Esta versão do ritual ainda não foi configurada.');
    const { formula, extra, modifier, requirements: req, type } = variant;
    const preferred = motor.power(sheet, 'ritual-predileto', ritual.id);
    const ordinary = motor.power(sheet, 'mestre-em-elemento', ritual.element) ||
      (motor.power(sheet, 'tatuagem-ritualistica') && (variant.range || ritual.range) === 'pessoal' &&
       /^(próprio )?conjurador$|^você$/i.test(ritual.target));
    const cost = variant.cost ? Math.max(1, variant.cost - Number(!!preferred) - Number(!!ordinary)) : 0;
    const failures = motor.requirementFailures(sheet, req, motor.attributes(sheet), { ...sheet.progress, nex: rules.effectiveNex(sheet) });
    if (req.notes && !confirmed) failures.push('Confirme os requisitos narrativos.');
    const expression = combinedDice(formula, extra, modifier);
    const stats = diceStats(expression, rules.parseDice);
    return { name: version === 'normal' ? ritual.name : `${ritual.name} · ${versions[version]}`, kind: 'ritual', element: ritual.element, cost, effect: expression, type, dt: difficulty(sheet, ritual.element), stats, failures, variant };
  }

  // O acervo contém texto puro. Cada aprendizado cria uma cópia editável e independente.
  function learn(entry, alternative, id, parse) {
    if (alternative && !entry.alternative) throw new Error('Modalidade indisponível.');
    const data = alternative ? { ...entry, ...entry.alternative } : entry;
    const name = data.mode ? `${data.name} · ${data.mode}` : data.name;
    const variants = Object.fromEntries(Object.entries(data.versions).map(([key, value]) =>
      [key, { ...value, description: fromPlain(value.description) }]));
    return normalize({ ...data, id, name, versions: variants, description: fromPlain(data.description),
      notes: fromPlain(data.notes) }, parse);
  }

  const api = { versions, elements, executions, ranges, weaponRanges, rich, fromPlain, normalize, learn, combinedDice, diceStats, difficulty, cast };
  if (node) module.exports = api;
  else window.LimiarRituais = api;
})();
