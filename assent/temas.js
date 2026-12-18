(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LimiarTemas = factory();
})(globalThis, () => {
  'use strict';

  const colors = {
    primary: '#A78BFA', secondary: '#8B5CF6', background: '#0C0C12', card: '#1A1924', border: '#4E4A65', button: '#32264B', icon: '#C4B5FD', text: '#F5F5FA', link: '#C4B5FD',
    health: '#EF4444', determination: '#22D3EE', graphLine: '#A78BFA', graphFill: '#A78BFA', graphIndicator: '#C4B5FD', untrained: '#A1A1AA', trained: '#22C55E', veteran: '#3B82F6', expert: '#F97316', inventory: '#22C55E',
    header: '#11101A', shadow: '#00000080', highlight: '#D3BEFF', glow: '#A78BFA', penalty: '#F87171', superior: '#EF4444',
  };
  const defaults = {
    colors, opacity: { card: 85, header: 90, nav: 90, button: 90, icon: 100, border: 60, form: 85, sidebar: 85, modal: 95, overlay: 40 },
    wallpaper: { image: '', mode: 'cover', x: 50, y: 50, zoom: 100, brightness: 100, contrast: 100, saturation: 100, blur: 0, opacity: 100, darkness: 25, overlay: '#000000', fixed: true },
    effects: { glass: false, blur: 12, glow: 0, animations: true, performance: false },
    typography: { family: 'system', size: 100 }, layout: { spacing: 100, columns: 'balanced', compact: false },
    graph: { opacity: 24, width: 1.5, pointSize: 34, showValues: true, animate: true, glow: 0 },
  };
  const fonts = { system: 'Inter, Segoe UI, sans-serif', serif: 'Georgia, serif', mono: 'Consolas, monospace', humanist: 'Trebuchet MS, sans-serif' };
  const choices = { mode: ['cover', 'contain', 'center', 'repeat', 'original'], family: Object.keys(fonts), columns: ['balanced', 'skills', 'play'] };
  const ranges = { x: [0, 100], y: [0, 100], zoom: [100, 220], brightness: [30, 180], contrast: [30, 180], saturation: [0, 200], blur: [0, 30], glow: [0, 30], size: [85, 130], spacing: [65, 150], width: [.5, 6], pointSize: [20, 56] };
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
        if (group === 'colors' || key === 'overlay' && group === 'wallpaper') clean = color(option);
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

  return { defaults, colors, fonts, presets, ranges, color, rgba, validate, validateLibrary, empty, libraryLimit };
});
