(() => {
  'use strict';
  const themes = window.LimiarTemas;
  const host = window.LimiarHost;
  const { skills } = window.LimiarMecanicas;
  const { esc, icon } = host;
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const root = document.documentElement;
  const sheet = document.createElement('style');
  document.head.append(sheet);
  const selectors = {
    body: '.workspace :is(p, dd, dt, .field > span, .play-note, .catalog-rich)',
    titles: '.workspace :is(h2, h3, h4, .play-section-title), .play-tabs button',
    name: '#character-title, .identity-name',
    skills: '.skill-label, [data-grade], .skill-attr',
    attributes: '.attribute-button b, .attribute-label, .attribute-scale small',
    numbers: '.skill-inspect, .roll-result, .resource-value, .progress-list dd, .defense-summary strong, .attribute-button b, .combat-budget, .training-picker > span, input.skill-number',
    abilities: '#play-content[aria-labelledby="tab-habilidades"] :is(h3, h4, strong, p, summary, small, span, .button, dd)',
    rituals: '#play-content[aria-labelledby="tab-rituais"] :is(h3, h4, strong, p, summary, small, span, .button, dd)',
    inventory: '#inventory-cards :is(strong, h3, h4, p, summary, small, span, dd, .button)',
    attacks: '#attack-section :is(strong, h3, h4, p, summary, small, span, dd, .button)',
    history: '#history-content :is(strong, small, span)',
    campaigns: '#module[data-page="campanhas"] :is(h1,h2,h3,strong,p,small,.button,dd), .campaign-chip',
    threats: '#module[data-page="ameacas"] :is(h1,h2,h3,strong,p,small,.button,dd), .bestiary-dialog.inspector :is(h2,h3,h4,p,summary,dd)',
  };
  function paintRow(row, theme) {
    const cell = $('[data-modifier]', row);
    if (!cell) return;
    const skill = row.dataset.skillRow || row.dataset.sample;
    const style = themes.skillStyle(theme, skill, cell.dataset.modifier);
    row.toggleAttribute('data-name-ink', !!style.name);
    row.toggleAttribute('data-attr-ink', !!style.attr);
    row.toggleAttribute('data-bonus-ink', !!theme.skills.byKey[skill]?.bonus && ['individual','hybrid'].includes(theme.skills.mode));
    for (const part of [...Object.keys(themes.parts), 'glow']) {
      const value = style[part];
      if (value != null) row.style.setProperty('--skill-' + part, value + (part === 'glow' ? 'px' : ''));
      else row.style.removeProperty('--skill-' + part);
    }
  }

  let previous = new Map();
  function rows(theme = themes.defaults) {
    const current = new Map(previous);
    const id = host.appearanceContext().id;
    for (const row of document.querySelectorAll('#skill-rows [data-skill-row]')) {
      paintRow(row, theme);
      const key = row.dataset.skillRow;
      const value = $('.skill-inspect', row).textContent;
      const before = previous.get(key);
      if (before?.id === id && before.value !== value && theme.skills.flash && theme.effects.animations &&
        !theme.effects.performance && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('[data-bonus]', row).animate([{ backgroundColor: `color-mix(in srgb, ${row.style.getPropertyValue('--skill-bonus')} ${theme.skills.flash}%, transparent)` }, { backgroundColor: 'transparent' }], { duration: 48000 / theme.effects.speed });
      }
      current.set(key, { value, id });
    }
    previous = current;
  }

  function apply(theme = themes.defaults) {
    const css = themes.typeCSS(theme, selectors);
    if (sheet.textContent !== css) sheet.textContent = css;
    root.dataset.skillEdit = String(theme.skills.quick);
    root.toggleAttribute('data-large-type', theme.typography.size > 115 || Object.values(theme.typography.regions).some(t =>
      t.size > 125 || t.tracking > 2 || t.leading > 1.7));
    root.dataset.density = theme.layout.compact ? 'compact' : theme.layout.density;
    root.dataset.ambient = String(theme.effects.ambient && !theme.effects.performance);
    root.dataset.gradient = String(theme.skills.gradient > 0);
    root.dataset.pulse = String(theme.skills.pulse > 0 && theme.effects.animations && !theme.effects.performance);
    for (const [name, value] of Object.entries({ radius: theme.layout.radius + 'px', thickness: theme.layout.thickness + 'px', pace: 100 / theme.effects.speed })) root.style.setProperty('--' + name, value);
    for (const name of Object.keys(themes.effects)) {
      const value = theme.effects.performance && ['edge', 'neon', 'shade'].includes(name) ? 0 : theme.skills[name];
      root.style.setProperty('--fx-' + name, value + '%');
    }
    rows(theme);
  }

  const modes = [['auto', 'Automático'], ['grade', 'Graduação personalizada'], ['individual', 'Individual'], ['hybrid', 'Híbrido']];
  const ranks = { penalty: 'Negativo', untrained: '+0 a +4', trained: '+5 a +9', veteran: '+10 a +14', expert: '+15', superior: 'Acima de +15' };
  const palette = ['#F5F5FA', '#94A3B8', '#EF4444', '#F97316', '#FACC15', '#22C55E', '#22D3EE', '#3B82F6', '#A855F7', '#F472B6'];
  const option = (key, label, selected) => `<option value="${key}"${selected === key ? ' selected' : ''}>${label}</option>`;
  const select = (id, label, list, current) => `<label class="theme-select">${label}<select id="${id}">${list.map(([value, name]) => option(value, name, current)).join('')}</select></label>`;
  const slider = (id, label, value, [min, max], unit = '%', step = 1) => `<label class="theme-range"><span>${label}<output>${value}${unit}</output></span><input type="range" aria-label="${label}" data-style="${id}" data-unit="${unit}" value="${value}" min="${min}" max="${max}" step="${step}"></label>`;
  const chip = (action, name, glyph) => `<button type="button" class="button" data-style-action="${action}">${glyph ? icon(glyph) : ''}${name}</button>`;
  const swatches = (title, colors) => colors.length ? `<div class="swatches"><span>${title}</span>${colors.map(color => `<button type="button" style="--swatch:${color}" title="${color}" aria-label="Usar ${color}" data-swatch="${color}"></button>`).join('')}</div>` : '';
  const currentColor = (s) => {
    const theme = s.draft;
    if (s.tab === 'typography') return theme.typography.regions[s.region]?.color || theme.colors.text;
    if (s.layer === 'grade') return theme.colors[s.rank];
    const sample = host.appearanceSample(s.skill);
    const individual = theme.skills.byKey[s.skill]?.[s.part];
    return individual || themes.skillStyle(theme, s.skill, sample.grade)[s.part] ||
      ({ background: theme.colors.card, border: theme.colors.border, icon: theme.colors.icon })[s.part] || theme.colors.text;
  };
  const opacity = color => Math.round(themes.rgba(color)[3] * 100);
  function picker(s, label) {
    const value = currentColor(s);
    return `<div class="advanced-picker"><div class="picker-row">
      <input type="color" aria-label="Selecionar cor de ${label}" value="${value.slice(0, 7)}" data-style="swatch">
      <label class="theme-select">Cor de ${label}<input type="text" aria-label="Cor de ${label}" spellcheck="false" maxlength="80" value="${value}" data-style="color" placeholder="HEX, RGB ou HSL"></label>
      ${chip('favorite', s.draft.skills.favorites.includes(value) ? '★ Remover' : '☆ Favoritar')}
      ${window.EyeDropper && window.isSecureContext ? chip('dropper', 'Conta-gotas') : ''}
    </div>${slider('alpha', 'Opacidade da cor', opacity(value), [0, 100])}
    <div class="color-sets">${sets(s)}</div></div>`;
  }
  const sets = s => swatches('Paleta', palette) + swatches('Favoritas', s.draft.skills.favorites) + swatches('Recentes', s.draft.skills.recent);
  function typography(s, range, base) {
    const t = s.draft.typography.regions[s.region] || {};
    return `<h3>Tipografia da ficha</h3><div class="theme-fields">${base}${range('typography', 'size', 'Tamanho do texto')}</div>
    <h3>Personalizar uma região</h3><div class="theme-fields">
      ${select('type-region', 'Região da ficha', Object.entries(themes.regions), s.region)}
      <label class="theme-select">Fonte da região<select data-style="family">${option('', 'Usar fonte da interface', t.family || '')}${fontOptions(t.family)}</select></label>
      ${Object.entries({size:'Tamanho', weight:'Espessura', tracking:'Entre letras', leading:'Entre linhas', shadow:'Sombra', glow:'Brilho', opacity:'Opacidade do texto'}).map(([key,label]) =>
        slider(key, label, t[key] ?? ({size:100, weight:400, leading:1.4, opacity:100})[key] ?? 0, themes.typeRanges[key], ({size:'%', opacity:'%', weight:'', leading:''})[key] ?? ' px', ({weight:100, tracking:.1, leading:.1})[key])).join('')}
      ${[['bold','Negrito'],['italic','Itálico'],['uppercase','Maiúsculas']].map(([key,label]) => `<label class="theme-check"><input type="checkbox" data-style="${key}"${t[key] ? ' checked' : ''}>${label}</label>`).join('')}
    </div>${picker(s, 'texto')}${chip('reset-region', 'Restaurar região')}`;
  }
  function fontOptions(current) {
    return themes.categories.map(([group, names]) => `<optgroup label="${group}">${names.map(name =>
      option(name, name === 'Chiller' ? 'Chiller (instalada no dispositivo)' : name, current)).join('')}</optgroup>`).join('');
  }
  function skillPanel(s, range, check) {
    const d = s.draft;
    const custom = d.skills.byKey[s.skill] || {};
    const individual = s.layer === 'individual';
    const tiles = individual ? themes.parts : ranks;
    const active = individual ? s.part : s.rank;
    return `<h3>Cores das perícias</h3><div class="theme-fields">${select('skill-mode','Modo de coloração',modes,d.skills.mode)}
      ${check('skills','quick','Mostrar paletas na ficha')}</div>
      <p>O híbrido prioriza cada detalhe individual. Editar uma cor ativa o modo correspondente. Use HEX, RGB ou HSL.</p>
      <div class="style-switch">${[['grade','Por graduação'],['individual','Por perícia']].map(([key,name])=>`<button type="button" data-layer="${key}" aria-pressed="${key === s.layer}">${name}</button>`).join('')}</div>
      ${individual ? select('skill-choice', 'Perícia', skills.map(({key,name})=>[key, name + (d.skills.byKey[key] ? ' •' : '')]), s.skill) : ''}
      <div class="color-tiles">${Object.entries(tiles).map(([key,label]) => `<button type="button" data-color-key="${key}" aria-pressed="${active === key}"><i style="--swatch:${individual ? custom[key] || 'transparent' : d.colors[key]}"></i>${label}</button>`).join('')}</div>
      ${picker(s, tiles[active])}
      ${individual ? slider('glow','Brilho da perícia',custom.glow ?? 0,[0,30],' px') : ''}
      <div class="theme-actions">${chip('reset-color','Restaurar cor')}${individual ? chip('reset-skill','Restaurar perícia') : ''}${chip('reset-skills','Restaurar todas as perícias')}</div>
      <h3>Efeitos das perícias</h3><p>Deixe a intensidade em zero para desligar o efeito.</p>
      <div class="theme-fields">${Object.entries(themes.effects).map(([key,label]) => range('skills',key,label)).join('')}</div>`;
  }

  function renderSample(s, target) {
    const sample = host.appearanceSample(s.skill);
    const limit = Math.max(5, ...sample.attrs);
    const points = [[90,10],[147,43],[125,99],[55,99],[33,43]].map(([x,y], i) => {
      const scale = sample.attrs[i] / limit;
      return [90 + (x-90) * scale, 59 + (y-59) * scale].join(',');
    }).join(' ');
    for (const polygon of target.querySelectorAll('.theme-preview-graph polygon')) polygon.setAttribute('points', points);
    const top = 59 - 49 * sample.attrs[0] / limit;
    $('.theme-preview-graph circle',target).setAttribute('cy', top);
    $('.theme-preview-graph text',target).setAttribute('y', top + 3);
    $('.theme-preview-graph text',target).textContent = sample.attrs[0];
    target.querySelectorAll('.theme-preview-meters i').forEach((bar,i) => { bar.style.width = sample.meters[i] + '%'; });
    const fmt = (sample.total >= 0 ? '+' : '') + sample.total;
    const examples = { name: sample.character, titles: 'Perícias', body: 'Agente • ' + sample.character,
      skills: sample.name, attributes: sample.attr + ' ' + sample.attrValue, numbers: fmt,
      abilities: sample.abilities || 'Habilidades', rituals: sample.rituals || 'Rituais',
      inventory: sample.inventory || 'Inventário', attacks: sample.attacks || 'Ataques',
      history: sample.history || 'Histórico de rolagens', campaigns: sample.campaigns || 'Campanhas', threats: sample.threats || 'Ameaças' };
    const name = $('.theme-preview-head strong', target);
    name.dataset.typePreview = 'name';
    const box = $('.style-sample', target);
    box.innerHTML = `${s.tab === 'typography' ? `<strong data-type-preview="${s.region}">${esc(examples[s.region])}</strong>` : ''}
      <div data-sample="${sample.key}" class="sample-row">${icon(sample.glyph || 'die')}<span class="skill-label">${esc(sample.name)}${sample.favorite ? ' ★' : ''}</span><span class="skill-attr">${sample.attr}</span><b data-modifier="${sample.grade}" class="skill-inspect">${fmt}</b></div>`;
    paintRow($('.sample-row', box), s.draft);
    $('.theme-preview-ranks', target).innerHTML = Object.entries(ranks).map(([key, label]) => {
      const color = ['grade','hybrid'].includes(s.draft.skills.mode) ? s.draft.colors[key] : themes.colors[key];
      return `<span style="color:${color}" title="${label}">${({penalty:'−1',untrained:'+0',trained:'+5',veteran:'+10',expert:'+15',superior:'+16'})[key]}</span>`;
    }).join('');
  }

  function promote(d, layer) {
    if (layer === 'individual' && ['auto','grade'].includes(d.skills.mode)) d.skills.quick = true;
    if (d.skills.mode === 'auto') d.skills.mode = layer;
    else if (d.skills.mode !== layer) d.skills.mode = 'hybrid';
  }
  function setColor(s, d, value) {
    if (s.tab === 'typography') (d.typography.regions[s.region] ??= {}).color = value;
    else {
      promote(d, s.layer);
      if (s.layer === 'grade') d.colors[s.rank] = value;
      else (d.skills.byKey[s.skill] ??= {})[s.part] = value;
    }
  }
  function recent(d, value) {
    d.skills.recent = [value, ...d.skills.recent.filter(x => x !== value)].slice(0, 10);
  }

  function connect(dialog, { get, start, change, draw, preview, message }) {
    const refresh = () => { draw(); preview(); };
    dialog.addEventListener('input', ({ target }) => {
      const key = target.dataset.style, s = get();
      if (!s || !key) return;
      const draft = s.draft;
      const value = target.type === 'range' ? Number(target.value) : target.type === 'checkbox' ? target.checked : target.value;
      if (target.type === 'range') $('output', target.closest('label')).textContent = value + target.dataset.unit;
      start(target);
      if (['swatch', 'color', 'alpha'].includes(key)) {
        const old = currentColor(s);
        const color = themes.color(key === 'alpha' ? old.slice(0, 7) + Math.round(value * 255 / 100).toString(16).padStart(2,'0') : key === 'swatch' ? value + old.slice(7) : value);
        const field = $('[data-style="color"]', dialog);
        if (!color) { field.setAttribute('aria-invalid', 'true'); message('Informe uma cor em HEX, RGB ou HSL.', true); return; }
        field.removeAttribute('aria-invalid'); message();
        setColor(s, draft, color);
        if (field !== target) field.value = color;
        $('[data-style="swatch"]', dialog).value = color.slice(0, 7);
        const alpha = $('[data-style="alpha"]', dialog);
        alpha.value = opacity(color);
        $('output', alpha.closest('label')).textContent = alpha.value + '%';
        $('[data-color-key][aria-pressed="true"] i', dialog)?.style.setProperty('--swatch', color);
        const mode = $('#skill-mode', dialog);
        if (mode) mode.value = draft.skills.mode;
      } else if (s.tab === 'typography') {
        const region = draft.typography.regions[s.region] ??= {};
        if (key === 'family' && !value) delete region.family;
        else region[key] = value;
      } else if (key === 'glow') {
        promote(draft, 'individual');
        (draft.skills.byKey[s.skill] ??= {}).glow = value;
        $('#skill-mode', dialog).value = draft.skills.mode;
      }
      preview();
    });
    dialog.addEventListener('change', ({ target }) => {
      const s = get();
      if (!s) return;
      if (['swatch','alpha','color'].includes(target.dataset.style) && !target.hasAttribute('aria-invalid')) {
        recent(s.draft, currentColor(s));
        $('.color-sets', dialog).innerHTML = sets(s);
        $('[data-style-action="favorite"]', dialog).textContent = s.draft.skills.favorites.includes(currentColor(s)) ? '★ Remover' : '☆ Favoritar';
      }
      if (target.id === 'skill-mode') {
        change(d => {
          d.skills.mode = target.value;
          if (['hybrid','individual'].includes(target.value)) d.skills.quick = true;
        });
        if (['grade', 'individual'].includes(target.value)) s.layer = target.value;
      } else if (target.id === 'skill-choice') s.skill = target.value;
      else if (target.id === 'type-region') s.region = target.value;
      else return;
      refresh();
    });
    dialog.addEventListener('click', async event => {
      const s = get();
      const button = event.target.closest('button');
      if (!s || !button) return;
      const { layer, colorKey, styleAction, swatch } = button.dataset;
      if (layer) s.layer = layer;
      else if (colorKey) s[s.layer === 'grade' ? 'rank' : 'part'] = colorKey;
      else if (styleAction === 'dropper' || swatch) {
        try {
          const value = themes.color(swatch || (await new EyeDropper().open()).sRGBHex);
          if (!value || get() !== s) return;
          change(d => { setColor(s, d, value); recent(d, value); });
        } catch (error) { if (error.name !== 'AbortError') message('Conta-gotas indisponível neste navegador.', true); return; }
      } else if (styleAction === 'favorite') {
        const value = currentColor(s);
        change(d => {
          const list = d.skills.favorites;
          if (list.includes(value)) d.skills.favorites = list.filter(x => x !== value);
          else if (list.length < 24) list.push(value);
          else message('Limite de 24 favoritas. Remova uma cor para incluir outra.', true);
        });
      } else if (styleAction === 'reset-region') change(d => { delete d.typography.regions[s.region]; });
      else if (styleAction === 'reset-color') change(d => {
        if (s.layer === 'grade') d.colors[s.rank] = themes.colors[s.rank];
        else if (d.skills.byKey[s.skill]) delete d.skills.byKey[s.skill][s.part];
      });
      else if (styleAction === 'reset-skill') change(d => { delete d.skills.byKey[s.skill]; });
      else if (styleAction === 'reset-skills') change(d => {
        for (const key of Object.keys(ranks)) d.colors[key] = themes.colors[key];
        const { favorites, recent, quick } = d.skills;
        d.skills = { ...structuredClone(themes.defaults.skills), favorites, recent, quick };
      });
      else return;
      message();
      refresh();
    });
  }
  window.LimiarEstilos = { apply, rows, typography, fontOptions, skillPanel, renderSample, connect, promote, setColor, currentColor };
})();
