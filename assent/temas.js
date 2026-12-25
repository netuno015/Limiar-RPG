(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mecanicas.js'));
  else root.LimiarTemas = factory(root.LimiarMecanicas);
})(globalThis, (mechanics) => {
  'use strict';

  const colors = {
    primary: '#A78BFA', secondary: '#8B5CF6', background: '#08080D', card: '#14141F', border: '#4E4A65', button: '#32264B', icon: '#C4B5FD', text: '#F5F5FA', link: '#C4B5FD',
    health: '#EF4444', determination: '#22D3EE', graphLine: '#A78BFA', graphFill: '#A78BFA', graphIndicator: '#C4B5FD', untrained: '#A1A1AA', trained: '#22C55E', veteran: '#3B82F6', expert: '#F97316', inventory: '#22C55E',
    header: '#11101A', shadow: '#00000080', highlight: '#D3BEFF', glow: '#A78BFA', penalty: '#F87171', superior: '#EF4444',
  };
  Object.assign(colors, { combatente: '#FB7185', especialista: '#60A5FA', ocultista: '#C4A5FF' });
  const categories = [
    ['Modernas e minimalistas', 'Inter|Poppins|Montserrat|Roboto|Outfit|Manrope|Urbanist|Nunito|DM Sans|Plus Jakarta Sans'.split('|')],
    ['Medievais e paranormais', 'Cinzel|Cinzel Decorative|MedievalSharp|UnifrakturMaguntia|UnifrakturCook|Pirata One|New Rocker|Metal Mania|Cormorant Garamond|Almendra'.split('|')],
    ['Terror e suspense', 'Creepster|Nosifer|Eater|Butcherman|Rubik Glitch|Special Elite|Chiller|Frijole|Lacquer|Freckle Face'.split('|')],
    ['Tecnológicas e futuristas', 'Orbitron|Rajdhani|Exo 2|Oxanium|Audiowide|Michroma|Space Grotesk|Chakra Petch|Share Tech Mono|Tomorrow'.split('|')],
    ['Manuscritas e elegantes', 'Great Vibes|Dancing Script|Parisienne|Allura|Sacramento|Caveat|Satisfy|Marck Script|Tangerine|Playfair Display'.split('|')],
    ['Números e estatísticas', 'JetBrains Mono|Fira Code|IBM Plex Mono|Roboto Mono|Space Mono|Source Code Pro|Inconsolata|VT323'.split('|')],
  ];
  const regions = {
    name: 'Nome do personagem', titles: 'Títulos das seções', body: 'Textos gerais', skills: 'Perícias',
    attributes: 'Atributos', numbers: 'Valores numéricos', abilities: 'Habilidades', rituals: 'Rituais',
    inventory: 'Inventário', attacks: 'Ataques', history: 'Histórico de rolagens', campaigns: 'Campanhas', threats: 'Ameaças',
  };
  const grades = { negative: 'penalty', 0: 'untrained', 5: 'trained', 10: 'veteran', 15: 'expert', superior: 'superior' };
  const parts = { name: 'Nome', bonus: 'Modificador', attr: 'Atributo associado', icon: 'Ícone', background: 'Fundo da linha', border: 'Borda' };
  const effects = { gradient: 'Gradiente do texto', neon: 'Brilho neon', shade: 'Sombra suave', edge: 'Bordas luminosas', tint: 'Fundo translúcido', hover: 'Destaque ao passar o cursor', flash: 'Mudança de bônus', star: 'Perícias favoritas', pulse: 'Pulso acima de +15' };
  const defaults = {
    colors, opacity: { card: 85, header: 90, nav: 90, button: 90, icon: 100, border: 60, form: 85, sidebar: 85, modal: 95, overlay: 40 },
    wallpaper: { image: '', cover: false, mode: 'cover', x: 50, y: 50, zoom: 100, brightness: 100, contrast: 100, saturation: 100, blur: 0, opacity: 100, darkness: 25, overlay: '#000000', fixed: true },
    effects: { glass: false, blur: 12, glow: 0, animations: true, performance: false, speed: 100, ambient: true },
    typography: { family: 'system', size: 100, regions: {} },
    skills: { mode: 'auto', quick: false, byKey: {}, favorites: [], recent: [],
      gradient: 0, neon: 0, shade: 0, edge: 0, tint: 0, hover: 12, flash: 35, star: 12, pulse: 0 },
    layout: { spacing: 100, columns: 'balanced', compact: false, density: 'comfortable', radius: 16, thickness: 1 },
    graph: { opacity: 24, width: 1.5, pointSize: 34, showValues: true, animate: true, glow: 0 },
  };
  const fonts = { system: 'Inter, Segoe UI, sans-serif', serif: 'Georgia, serif', mono: 'Consolas, monospace', humanist: 'Trebuchet MS, sans-serif' };
  for (const [, families] of categories) for (const family of families) fonts[family] = `"${family}", Inter, "Segoe UI", sans-serif`;
  const choices = { mode: ['cover', 'contain', 'center', 'repeat', 'original'], family: Object.keys(fonts), columns: ['balanced', 'skills', 'play'], density: ['comfortable', 'compact', 'immersive'] };
  const ranges = { x: [0, 100], y: [0, 100], zoom: [100, 220], brightness: [30, 180], contrast: [30, 180], saturation: [0, 200], blur: [0, 30], glow: [0, 30], size: [85, 130], spacing: [65, 150], width: [.5, 6], pointSize: [20, 56] };
  Object.assign(ranges, { speed: [50, 200], radius: [0, 28], thickness: [0, 4] });
  const typeRanges = { size: [80, 160], weight: [100, 900], tracking: [-1, 5], leading: [1, 2.2], shadow: [0, 20], glow: [0, 30], opacity: [0, 100] };
  const clone = (value) => structuredClone(value);
  const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
  const hex = (value) => Math.round(value).toString(16).padStart(2, '0').toUpperCase();
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function color(value) {
    if (typeof value !== 'string' || value.length > 80) return null;
    const input = value.trim();
    const match = input.match(/^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i);
    if (match) return `#${(match[1].length <= 4 ? Array.from(match[1], (part) => part.repeat(2)).join('') : match[1]).toUpperCase()}`;
    const fn = input.match(/^(rgba?|hsla?)\(\s*([+\-\d.%,/\s]+)\s*\)$/i);
    if (!fn) return null;
    const parts = fn[2].trim().split(/\s*[,/]\s*|\s+/);
    if (parts.length < 3 || parts.length > 4 || parts.some((part) => !/^[+-]?(?:\d+\.?\d*|\.\d+)%?$/.test(part))) return null;
    const amount = (part, max) => clamp(parseFloat(part) / (part.endsWith('%') ? 100 : max), 0, 1);
    let rgb;
    if (fn[1].toLowerCase().startsWith('rgb')) rgb = parts.slice(0, 3).map((part) => amount(part, 255) * 255);
    else {
      if (!parts[1].endsWith('%') || !parts[2].endsWith('%') || parts[0].endsWith('%')) return null;
      const h = ((parseFloat(parts[0]) % 360) + 360) % 360 / 30;
      const s = amount(parts[1], 1);
      const l = amount(parts[2], 1);
      if (!Number.isFinite(h)) return null;
      const a = s * Math.min(l, 1 - l);
      rgb = [0, 8, 4].map((offset) => { const k = (offset + h) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; });
    }
    if (parts[3] !== undefined) rgb.push(amount(parts[3], 1) * 255);
    return `#${rgb.map(hex).join('')}`;
  }

  function rgba(value) {
    const valid = color(value) || '#000000';
    return [1, 3, 5].map((index) => parseInt(valid.slice(index, index + 2), 16)).concat(valid.length === 9 ? parseInt(valid.slice(7, 9), 16) / 255 : 1);
  }

  function styles(input, type) {
    const fail = () => { throw new Error('Estilo de texto ou perícia inválido.'); };
    if (!record(input)) fail();
    const output = {};
    for (const [key, values] of Object.entries(input)) {
      if (!record(values) || !(type ? Object.hasOwn(regions, key) : mechanics.skillIndex.has(key))) fail();
      const row = {};
      for (const [name, value] of Object.entries(values)) {
        const limits = type ? Object.hasOwn(typeRanges, name) && typeRanges[name] : name === 'glow' && [0, 30];
        if (limits && Number.isFinite(value) && value >= limits[0] && value <= limits[1]) row[name] = value;
        else if (type && name === 'family' && choices.family.includes(value)) row.family = value;
        else if (type && ['italic', 'bold', 'uppercase'].includes(name) && typeof value === 'boolean') row[name] = value;
        else if ((type ? name === 'color' : Object.hasOwn(parts, name)) && color(value)) row[name] = color(value);
        else fail();
      }
      if (Object.keys(row).length) output[key] = row;
    }
    return output;
  }

  function skillStyle(theme, key, grade) {
    const { mode, byKey } = theme.skills;
    const palette = mode === 'grade' || mode === 'hybrid' ? theme.colors : colors;
    const custom = mode === 'individual' || mode === 'hybrid' ? byKey[key] : null;
    return { bonus: palette[grades[grade]] || colors.untrained, ...custom };
  }

  function validate(value, checkImage = (image) => image) {
    if (!record(value)) throw new Error('O arquivo precisa conter um tema válido.');
    for (const key of Object.keys(value)) if (!Object.hasOwn(defaults, key)) throw new Error(`Grupo de opções desconhecido: ${key}.`);
    const result = clone(defaults);
    for (const [group, data] of Object.entries(value)) {
      if (!record(data)) throw new Error(`Opções inválidas em ${group}.`);
      for (const [key, option] of Object.entries(data)) {
        if (!Object.hasOwn(defaults[group], key)) throw new Error(`Opção desconhecida: ${group}.${key}.`);
        let clean = option;
        const expected = defaults[group][key];
        if (group === 'skills' && key === 'mode') clean = ['auto', 'grade', 'individual', 'hybrid'].includes(option) ? option : null;
        else if (group === 'skills' && key === 'byKey') clean = styles(option, false);
        else if (group === 'typography' && key === 'regions') clean = styles(option, true);
        else if (group === 'skills' && ['favorites', 'recent'].includes(key)) {
          clean = Array.isArray(option) && option.length <= (key === 'favorites' ? 24 : 10) && option.every(color)
            ? [...new Set(option.map(color))] : null;
        } else if (group === 'colors' || key === 'overlay' && group === 'wallpaper') clean = color(option);
        else if (key === 'image') {
          if (typeof option !== 'string' || option.length > 610000 || option && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(option)) throw new Error('Wallpaper inválido ou acima do tamanho compactado.');
          clean = option && checkImage(option);
        } else if (Object.hasOwn(choices, key)) clean = choices[key].includes(option) ? option : null;
        else if (typeof expected === 'number') {
          const [min, max] = group === 'opacity' ? [0, 100] : ranges[key] || [0, 100];
          if (typeof option !== 'number' || !Number.isFinite(option) || option < min || option > max) clean = null;
        } else if (typeof option !== 'boolean') clean = null;
        if (clean === null) throw new Error(`Valor inválido em ${group}.${key}.`);
        result[group][key] = clean;
      }
    }
    // Os temas antigos guardavam as graduações na paleta geral.
    if (!value.skills && Object.values(grades).some((key) => colors[key] !== result.colors[key])) result.skills.mode = 'grade';
    if (result.layout.compact) result.layout.density = 'compact';
    return result;
  }

  const empty = () => ({ default: null, characters: {}, saved: [] });
  const idPattern = /^[\w-]{1,100}$/;
  const libraryLimit = 3400000;
  function validateLibrary(input, checkImage) {
    if (!record(input) || Object.keys(input).some((key) => !Object.hasOwn(empty(), key)) || !record(input.characters) || !Array.isArray(input.saved)) throw new Error('Biblioteca de temas inválida.');
    if (Object.keys(input.characters).length > 200 || input.saved.length > 32) throw new Error('A biblioteca comporta até 32 temas salvos e 200 associações.');
    const safeId = (id) => typeof id === 'string' && idPattern.test(id) && !Object.hasOwn(Object.prototype, id);
    const ids = new Set();
    const clean = {
      default: input.default === null ? null : validate(input.default, checkImage),
      characters: Object.fromEntries(Object.entries(input.characters).map(([id, theme]) => {
        if (!safeId(id)) throw new Error('Identificador de personagem inválido.');
        return [id, typeof theme === 'string' && safeId(theme) ? theme : validate(theme, checkImage)];
      })),
      saved: input.saved.map((entry) => {
        if (!record(entry) || Object.keys(entry).some((key) => !['id', 'name', 'theme'].includes(key)) || !safeId(entry.id) || ids.has(entry.id) || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 72) throw new Error('Nome ou identificador de tema inválido.');
        ids.add(entry.id);
        return { id: entry.id, name: entry.name.trim(), theme: validate(entry.theme, checkImage) };
      }),
    };
    if (Object.values(clean.characters).some((theme) => typeof theme === 'string' && !ids.has(theme))) throw new Error('Há uma ficha associada a um tema excluído.');
    if (JSON.stringify(clean).length > libraryLimit) throw new Error('A biblioteca ultrapassou 3,4 MB. Remova um wallpaper salvo para liberar espaço.');
    return clean;
  }

  const presets = [
    ['Limiar Original'], ['Sangue', '#FB7185', '#751426', '#120609', '#301219'], ['Morte', '#DBDEE2', '#64748B', '#090A0B', '#1D2127'],
    ['Conhecimento', '#FACC15', '#CA8A04', '#151006', '#30250F'], ['Energia', '#CF8BFF', '#326CD6', '#0C0C26', '#26153D'], ['Medo', '#FFFFFF', '#77778C', '#030305', '#101018'],
    ['Abismo', '#7DBDFF', '#245AC1', '#030819', '#101D36'], ['Esmeralda', '#52E5AB', '#0D8E68', '#071412', '#152B27'], ['Cyberpunk', '#67F8F6', '#EA4CA3', '#11081E', '#271735'],
    ['AMOLED', '#D5C5FF', '#8061C1', '#000000', '#080808'], ['Glass', '#AFE4F5', '#6575C0', '#171C33', '#42506C'], ['Personalizado'],
  ].map(([name, primary, secondary, background, card]) => {
    const theme = clone(defaults);
    if (primary) Object.assign(theme.colors, { primary, secondary, background, card, header: background, border: `${primary}A0`, button: card, icon: primary, link: primary, graphLine: primary, graphFill: secondary, graphIndicator: primary, glow: primary, highlight: primary });
    if (name === 'Glass') { theme.effects.glass = true; theme.opacity.card = 55; theme.opacity.header = 67; }
    return { name, theme };
  });

  const sizes = { name: 1.8, titles: 1.3, attributes: 1.15, skills: .92, numbers: 1.04 };
  function typeCSS(theme, selectors) {
    const rules = [];
    // Seletor fixo e valores provenientes apenas dos campos validados do tema.
    for (const [key, selector] of Object.entries(selectors)) {
      const t = theme.typography.regions[key];
      if (!t) continue;
      const values = {
        'font-family': fonts[t.family],
        'font-size': t.size && `${(sizes[key] || 1) * t.size / 100}rem`,
        'font-weight': t.bold ? Math.max(700, t.weight || 0) : t.weight,
        'font-style': t.italic ? 'italic' : undefined,
        'letter-spacing': t.tracking != null ? t.tracking + 'px' : undefined,
        'line-height': t.leading,
        'text-transform': t.uppercase ? 'uppercase' : undefined,
        color: t.color || t.opacity != null ? `color-mix(in srgb, ${t.color || 'var(--theme-text)'} ${t.opacity ?? 100}%, transparent)` : undefined,
        'text-shadow': !theme.effects.performance && (t.shadow || t.glow) ? `0 2px ${t.shadow || 0}px ${t.shadow ? '#000b' : 'transparent'},0 0 ${t.glow || 0}px ${t.glow ? 'currentColor' : 'transparent'}` : undefined,
      };
      const declarations = Object.entries(values).filter(([, v]) => v != null).map(([property, v]) => `${property}:${v} !important`).join(';');
      rules.push(`html :where(${selector}, [data-type-preview="${key}"]) { ${declarations} }`);
    }
    return rules.join('\n');
  }

  return { typeCSS, defaults, colors, fonts, categories, regions, grades, parts, effects, typeRanges, skillStyle, presets, ranges, color, rgba, validate, validateLibrary, empty, libraryLimit };
});
