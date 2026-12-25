(() => {
  'use strict';

  const themes = window.LimiarTemas;
  const host = window.LimiarHost;
  const styles = window.LimiarEstilos;
  let cloud;
  const request = options => cloud ? cloud(options?.data) : window.LimiarApi.api('platform/appearance', options);
  const esc = host.esc;
  const copy = (value) => structuredClone(value);
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const $ = (selector, root = document) => root.querySelector(selector);
  const keys = ['appearance', 'colors', 'skills', 'wallpaper', 'opacity', 'effects', 'typography', 'interface', 'library', 'advanced'];
  const tabs = ['Aparência', 'Cores', 'Cores das perícias', 'Wallpaper', 'Transparência', 'Efeitos', 'Tipografia', 'Interface', 'Meus temas', 'Avançado'];
  const colorLabels = ['Principal', 'Secundária', 'Fundo do site', 'Fundo dos cards', 'Bordas', 'Botões', 'Ícones', 'Textos', 'Links', 'Vida', 'Determinação', 'Linhas do gráfico', 'Preenchimento do gráfico', 'Indicadores do gráfico', 'Destreinado', 'Treinado', 'Veterano', 'Expert', 'Barra de inventário', 'Cabeçalho', 'Sombras', 'Destaques', 'Brilho', 'Penalidade', 'Superior', 'Combatente', 'Especialista', 'Ocultista'];
  const opacityLabels = ['Fundo dos cards', 'Cabeçalho', 'Menu de navegação', 'Botões', 'Ícones decorativos', 'Bordas', 'Fundo dos formulários', 'Painéis laterais', 'Janelas modais', 'Sobreposição do wallpaper'];
  const root = document.documentElement;
  const wallpaper = document.createElement('div');
  wallpaper.className = 'theme-wallpaper';
  wallpaper.setAttribute('aria-hidden', 'true');
  document.body.prepend(wallpaper);
  const dialog = document.createElement('dialog');
  dialog.className = 'appearance-dialog';
  dialog.setAttribute('aria-labelledby', 'appearance-heading');
  document.body.append(dialog);
  let account = '';
  let version = 0;
  let library = themes.empty();
  let pending = false;
  let session;
  let applied;
  let busy = false;
  let loading = false;
  let reloading;
  let wallpaperSample = [];

  const scope = () => `limiar-aparencia-v1:${account || 'local'}`;
  const context = () => host.appearanceContext();
  const button = (label, action, primary = false) => `<button type="button" class="button${primary ? ' primary' : ''}" data-theme-action="${action}">${esc(label)}</button>`;

  function cache() {
    try { localStorage.setItem(scope(), JSON.stringify({ version, library, pending })); return true; }
    catch { return false; }
  }

  function readCache() {
    version = 0; pending = false; library = themes.empty();
    try {
      const saved = JSON.parse(localStorage.getItem(scope()));
      if (!saved) return;
      library = themes.validateLibrary(saved.library);
      version = Number.isInteger(saved.version) ? saved.version : 0;
      pending = saved.pending === true;
    } catch { /* Uma preferência inválida volta para o padrão. */ }
  }

  function selected() {
    const theme = library.characters[context().id];
    return (typeof theme === 'string' ? library.saved.find((entry) => entry.id === theme)?.theme : theme) || library.default;
  }

  const kebab = (key) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  function palette(node, theme) {
    for (const key of Object.keys(themes.colors)) {
      const name = `--theme-${kebab(key)}`;
      if (theme) {
        const original = ['auto','individual'].includes(theme.skills.mode) && Object.values(themes.grades).includes(key);
        node.style.setProperty(name, original ? themes.colors[key] : theme.colors[key]);
      } else node.style.removeProperty(name);
    }
    for (const key of Object.keys(themes.defaults.opacity)) {
      const name = `--alpha-${key}`;
      if (theme) node.style.setProperty(name, `${theme.opacity[key]}%`); else node.style.removeProperty(name);
    }
  }

  function paintWallpaper(layer, value, overlay, performance) {
    layer.hidden = !value?.image;
    if (layer.hidden) { layer.style.removeProperty('--wall-image'); return; }
    layer.dataset.fixed = String(value.fixed);
    layer.dataset.mode = value.mode;
    layer.style.setProperty('--wall-image', `url("${value.image}")`);
    layer.style.setProperty('--wall-position', `${value.x}% ${value.y}%`);
    layer.style.setProperty('--wall-zoom', value.zoom / 100);
    layer.style.setProperty('--wall-filter', `brightness(${value.brightness}%) contrast(${value.contrast}%) saturate(${value.saturation}%) blur(${performance ? 0 : value.blur}px)`);
    layer.style.setProperty('--wall-alpha', value.opacity / 100);
    layer.style.setProperty('--wall-dark', value.darkness / 100);
    layer.style.setProperty('--wall-overlay', value.overlay);
    layer.style.setProperty('--wall-overlay-alpha', `${overlay}%`);
  }

  function apply(theme) {
    if (equal(theme, applied)) return;
    applied = theme && copy(theme);
    palette(root, theme);
    const tokens = ['--theme-font', '--theme-font-scale', '--theme-gap', '--glass-blur', '--theme-glow-size', '--graph-point-size', '--theme-accent-rgb', '--action-ink'];
    if (theme) {
      root.dataset.limiarTheme = 'true';
      root.dataset.themeLayout = theme.layout.columns;
      root.dataset.themeCompact = String(theme.layout.compact || theme.layout.density === 'compact');
      root.dataset.themeMotion = String(theme.effects.animations && !theme.effects.performance);
      root.dataset.themePerformance = String(theme.effects.performance);
      root.dataset.graphValues = String(theme.graph.showValues);
      const rgb = themes.rgba(theme.colors.primary).slice(0, 3);
      const ink = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2] > 135 ? '#101015' : '#FFFFFF';
      const values = [themes.fonts[theme.typography.family], theme.typography.size / 100, `${15 * theme.layout.spacing / 100}px`, `${theme.effects.glass && !theme.effects.performance ? theme.effects.blur : 0}px`, `${theme.effects.performance ? 0 : theme.effects.glow}px`, `${theme.graph.pointSize}px`, rgb.join(', '), ink];
      tokens.forEach((token, index) => root.style.setProperty(token, values[index]));
    } else {
      for (const key of ['limiarTheme', 'themeLayout', 'themeCompact', 'themeMotion', 'themePerformance', 'graphValues']) delete root.dataset[key];
      for (const token of tokens) root.style.removeProperty(token);
    }
    paintWallpaper(wallpaper, theme?.wallpaper, theme?.opacity.overlay, theme?.effects.performance);
    if (theme?.wallpaper.cover && theme.wallpaper.image) root.style.setProperty('--cover', `url("${theme.wallpaper.image}")`);
    else root.style.removeProperty('--cover');
    styles.apply(theme || themes.defaults);
    host.redrawAppearance();
  }

  function refresh() { apply(session?.draft || selected()); }

  async function sync() {
    const owner = account;
    if (!owner || busy || loading) return;
    loading = true;
    updateControls();
    try {
      const data = pending ? await request({ method: 'PUT', data: { version, library } }) : await request();
      if (account !== owner) return;
      const untouched = session && !session.undo.length && !session.fieldEdit;
      const safe = themes.validateLibrary(data.library);
      if (session && session.cloudVersion === version && equal(session.base, library)) { session.base = copy(safe); session.cloudVersion = data.version; if (session.tab === 'library') showTab(); }
      version = data.version; library = safe; pending = false;
      if (untouched && selected()) {
        session.draft = copy(selected());
        session.target = Object.hasOwn(library.characters, session.id) ? 'character' : 'default';
        $('#theme-target', dialog).value = session.target;
        showTab(); preview();
      }
      cache(); refresh();
    } catch (error) {
      if (account !== owner || busy) return;
      if (!error.data?.current) {
        if (cloud) host.toast('Sem sincronização de temas. Usando as preferências disponíveis neste dispositivo.', true);
        return;
      }
      version = error.data.current.version;
      library = themes.validateLibrary(error.data.current.library); pending = false;
      cache(); refresh();
      host.toast('A conta já tinha alterações mais recentes. O tema da conta foi recuperado.', true);
    } finally { if (account === owner) { loading = false; updateControls(); } }
  }

  async function commit(next) {
    const checked = themes.validateLibrary(next);
    const owner = account;
    busy = true;
    updateControls();
    try {
      if (owner) {
        await reloading;
        if (owner !== account) return false;
        try {
          const data = await request({ method: 'PUT', data: { version: session?.cloudVersion ?? version, library: checked } });
          if (owner !== account) return false;
          version = data.version;
          pending = false;
        } catch (error) {
          if (owner !== account) return false;
          if (error.data?.current) {
            version = error.data.current.version; library = themes.validateLibrary(error.data.current.library); pending = false; cache();
            session.base = copy(library); session.cloudVersion = version;
            throw new Error('Os temas mudaram em outro dispositivo. Sua prévia continua aberta. Revise a biblioteca e confirme de novo para aplicar.');
          }
          if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error;
          pending = true;
        }
      }
      const previous = library;
      library = checked;
      const stored = cache();
      if (!stored && (!owner || pending)) {
        library = previous; pending = false;
        throw new Error('O navegador está sem espaço para salvar. Remova uma imagem para liberar espaço.');
      }
      host.toast(pending ? 'Tema salvo neste dispositivo. A conta será atualizada ao reconectar.' : 'Personalização salva.');
      return true;
    } finally { busy = false; updateControls(); }
  }

  function colorField(group, key, label) {
    const value = session.draft[group][key];
    const path = `${group}.${key}`;
    return `<label class="theme-color"><span>${label}</span><span><input type="color" value="${value.slice(0, 7)}" data-color-swatch="${path}" aria-label="Abrir seletor de ${label.toLowerCase()}"><input type="text" value="${value}" data-theme-field="${path}" spellcheck="false" maxlength="80" aria-label="Cor — ${label}"></span></label>`;
  }
  function range(group, key, label, unit = '%', options = {}) {
    const value = session.draft[group][key];
    const [min, max] = group === 'opacity' ? [0, 100] : themes.ranges[key] || [0, 100];
    return `<label class="theme-range"><span>${label}<output>${value}${unit}</output></span><input type="range" aria-label="${label}" data-theme-field="${group}.${key}" min="${min}" max="${max}" step="${options.step || 1}" value="${value}" data-unit="${unit}"></label>`;
  }
  function check(group, key, label) {
    return `<label class="checkline theme-check"><input type="checkbox" data-theme-field="${group}.${key}"${session.draft[group][key] ? ' checked' : ''}>${label}</label>`;
  }
  function select(group, key, label, options) {
    return `<label class="theme-select"><span>${label}</span><select data-theme-field="${group}.${key}">${options.map(([value, name]) => `<option value="${value}"${value === session.draft[group][key] ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
  }
  function thumbnail(theme) {
    const c = theme.colors;
    return `<span class="theme-thumbnail" style="--thumb-bg:${c.background};--thumb-card:${c.card};--thumb-primary:${c.primary};--thumb-secondary:${c.secondary};--thumb-text:${c.text}" aria-hidden="true"><i></i><i></i><i></i></span>`;
  }
  function showTab() {
    const tab = session.tab;
    dialog.querySelectorAll('[role="tab"]').forEach((node) => {
      const active = node.dataset.tab === tab;
      node.setAttribute('aria-selected', String(active)); node.tabIndex = active ? 0 : -1;
    });
    const pane = $('#appearance-pane', dialog);
    pane.setAttribute('aria-labelledby', `appearance-tab-${tab}`);
    const draft = session.draft;
    const rows = (group, labels) => Object.keys(draft[group]).map((key, index) => range(group, key, labels[index])).join('');
    const graph = `${range('graph', 'opacity', 'Opacidade do preenchimento')}${range('graph', 'width', 'Espessura das linhas', ' px', { step: .5 })}${range('graph', 'pointSize', 'Tamanho dos pontos', ' px')}${range('graph', 'glow', 'Brilho do gráfico', ' px')}${check('graph', 'showValues', 'Mostrar valores dos atributos')}${check('graph', 'animate', 'Animar transições do gráfico')}`;
    const panels = {
      appearance: () => `<h3>Temas predefinidos</h3><div class="theme-presets">${themes.presets.map(({ name, theme }, index) => `<button type="button" data-preset="${index}">${thumbnail(index === 11 ? draft : theme)}<span>${name}</span></button>`).join('')}</div>`,
      colors: () => `<h3>Paleta</h3><p>Digite HEX, RGB ou HSL. Use HEX de 8 dígitos, RGBA ou HSLA para incluir transparência.</p><div class="theme-fields">${Object.keys(draft.colors).map((key, index) => colorField('colors', key, colorLabels[index])).join('')}</div>`,
      skills: () => styles.skillPanel(session, range, check),
      wallpaper: () => wallpaperFields(),
      opacity: () => `<h3>Transparência</h3><div class="theme-fields">${rows('opacity', opacityLabels)}</div>`,
      effects: () => `<h3>Efeitos da interface</h3><div class="theme-fields">${check('effects', 'glass', 'Efeito de vidro')}${check('effects', 'animations', 'Animações decorativas')}${range('effects', 'blur', 'Desfoque do vidro', ' px')}${range('effects', 'glow', 'Brilho dos destaques', ' px')}${range('effects', 'speed', 'Velocidade das animações')}${check('effects','ambient','Iluminação ambiente')}${check('effects', 'performance', 'Modo de desempenho')}</div><h3>Gráfico de atributos</h3><div class="theme-fields">${graph}</div>`,
      typography: () => styles.typography(session, range, select('typography', 'family', 'Família tipográfica', [['system', 'Interface'], ['humanist', 'Humanista'], ['serif', 'Serifada'], ['mono', 'Monoespaçada']]).replace('</select>', styles.fontOptions(draft.typography.family) + '</select>')),
      interface: () => `<h3>Disposição da ficha</h3><div class="theme-fields">${select('layout', 'columns', 'Largura dos painéis', [['balanced', 'Equilibrada'], ['skills', 'Mais espaço para perícias'], ['play', 'Mais espaço para ações']])}${range('layout', 'spacing', 'Espaçamento dos painéis')}${select('layout','density','Densidade',[['comfortable','Confortável'],['compact','Compacto'],['immersive','Imersivo']])}${range('layout','radius','Arredondamento',' px')}${range('layout','thickness','Espessura das bordas',' px',{ step: .5 })}</div>`,
      library: () => libraryFields(),
      advanced: () => `<h3>Importação e exportação</h3><p>Importar um JSON abre o tema na prévia. Confirme para guardar as alterações.</p><label class="theme-select"><span>Importar configurações (JSON)</span><input type="file" id="theme-json" accept="application/json,.json"></label><div class="theme-actions">${button('Exportar configurações', 'export')}${button('Restaurar padrão', 'reset')}</div>`,
    };
    pane.innerHTML = panels[tab]();
    dialog.dataset.section = tab;
    styles.renderSample(session, dialog);
  }

  function wallpaperFields() {
    return `<h3>Imagem de fundo</h3><label class="theme-select"><span>Escolher wallpaper (PNG, JPG ou WebP)</span><input type="file" id="theme-image" accept="image/jpeg,image/png,image/webp"></label><p>Até 10 MB. A imagem é compactada para no máximo 1920 × 1080.</p>${session.draft.wallpaper.image ? button('Remover wallpaper', 'remove-image') : ''}<div id="theme-crop"></div><div class="theme-fields">
      ${select('wallpaper', 'mode', 'Modo de exibição', [['cover', 'Preencher tela'], ['contain', 'Ajustar à tela'], ['center', 'Centralizar'], ['repeat', 'Repetir imagem'], ['original', 'Tamanho e proporção originais']])}
      ${check('wallpaper','cover','Usar também como capa da identidade')}${check('wallpaper', 'fixed', 'Fixar ao fundo da tela')}${range('wallpaper', 'x', 'Posição horizontal')}${range('wallpaper', 'y', 'Posição vertical')}${range('wallpaper', 'zoom', 'Zoom do wallpaper')}${range('wallpaper', 'brightness', 'Brilho da imagem')}${range('wallpaper', 'contrast', 'Contraste da imagem')}${range('wallpaper', 'saturation', 'Saturação')}${range('wallpaper', 'blur', 'Desfoque da imagem', ' px')}${range('wallpaper', 'opacity', 'Opacidade da imagem')}${range('wallpaper', 'darkness', 'Escurecimento')}${colorField('wallpaper', 'overlay', 'Sobreposição do wallpaper')}</div>`;
  }

  function libraryFields() {
    return `<h3>Meus temas</h3><div class="theme-actions">${button('Aplicar somente neste personagem','apply-one')}${button('Aplicar em todos os personagens','apply-all')}</div><p>Carregue um tema para editar ou vincule-o à ficha atual. Confirme em Salvar personalização para guardar a biblioteca.</p><div class="theme-saved">${session.base.saved.map(({ id, name, theme }) => `<article data-theme-id="${id}">${thumbnail(theme)}<div><input type="text" class="theme-rename" value="${esc(name)}" maxlength="72" aria-label="Novo nome para ${esc(name)}"><div class="theme-actions">${button('Carregar', 'load')}${button('Usar nesta ficha', 'assign')}${button('Renomear', 'rename')}${button('Duplicar tema', 'duplicate')}${button('Excluir', 'delete')}</div></div></article>`).join('') || '<p>Você ainda não salvou temas.</p>'}</div>`;
  }

  function drawImage(source, canvas, crop) {
    const originalW = source.naturalWidth || source.width;
    const originalH = source.naturalHeight || source.height;
    let w = originalW; let h = originalH; let x = 0; let y = 0;
    if (crop) {
      w = Math.min(w, h * 16 / 9) / crop.zoom;
      h = w * 9 / 16;
      x = (originalW - w) * crop.x;
      y = (originalH - h) * crop.y;
    }
    const scale = Math.min(1, 1920 / w, 1080 / h, (canvas.dataset.preview ? 400 : 1920) / w);
    canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#0C0C12'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  }

  function compress(source, crop) {
    const canvas = document.createElement('canvas');
    drawImage(source, canvas, crop);
    const dimensions = `${canvas.width} × ${canvas.height}`;
    for (let scale = 1; scale > .32; scale *= .78) {
      for (const quality of [.88, .75, .62, .48]) {
        const image = canvas.toDataURL('image/jpeg', quality);
        if (image.length <= 610000) return { image, dimensions: `${canvas.width} × ${canvas.height}` };
      }
      const smaller = document.createElement('canvas');
      smaller.width = Math.max(1, Math.round(canvas.width * .78)); smaller.height = Math.max(1, Math.round(canvas.height * .78));
      smaller.getContext('2d').drawImage(canvas, 0, 0, smaller.width, smaller.height);
      canvas.width = smaller.width; canvas.height = smaller.height; canvas.getContext('2d').drawImage(smaller, 0, 0);
    }
    throw new Error(`Não foi possível compactar a imagem de ${dimensions}.`);
  }

  function cropParams() {
    const values = Object.fromEntries(Array.from(dialog.querySelectorAll('[data-crop]'), (node) => [node.dataset.crop, Number(node.value)]));
    return { x: values.x / 100, y: values.y / 100, zoom: values.zoom / 100 };
  }

  function cropFields(message) {
    const target = $('#theme-crop', dialog);
    if (!target || !session.source) return;
    const { width, height } = session.source;
    target.innerHTML = `<div class="theme-crop"><p>${esc(message || `${width} × ${height} na imagem original. Ajuste o recorte 16:9 ou mantenha a proporção.`)}</p><canvas data-preview="true" aria-label="Prévia do recorte 16:9"></canvas>${[['x', 'Recorte horizontal', 50, 0, 100], ['y', 'Recorte vertical', 50, 0, 100], ['zoom', 'Aproximar recorte', 100, 100, 250]].map(([key, label, value, min, max]) => `<label class="theme-range"><span>${label}</span><input type="range" aria-label="${label}" data-crop="${key}" value="${value}" min="${min}" max="${max}"></label>`).join('')}<div class="theme-actions">${button('Usar recorte 16:9', 'crop')}${button('Manter proporção', 'fit-image')}</div></div>`;
    drawImage(session.source, $('canvas', target), cropParams());
  }

  async function loadImage(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10485760) throw new Error('Escolha PNG, JPG ou WebP com até 10 MB.');
    const editing = session;
    const source = await createImageBitmap(file);
    if (session !== editing) { source.close(); return; }
    if (source.width * source.height > 60000000) { source.close(); throw new Error('A imagem tem mais de 60 milhões de pixels. Reduza a resolução antes de importar.'); }
    session.source?.close(); session.source = source;
    const { image, dimensions } = compress(source);
    changeDraft((next) => { next.wallpaper.image = image; });
    showTab(); cropFields(`${source.width} × ${source.height} → ${dimensions}. Você também pode recortar a imagem acima.`);
  }

  async function importTheme(file) {
    if (!file) return;
    if (file.size > 700000) throw new Error('O JSON de um tema pode ter até 700 KB.');
    const editing = session;
    const data = JSON.parse(await file.text());
    if (data?.version !== 1 || Object.keys(data).some((key) => !['version', 'theme'].includes(key))) throw new Error('Escolha um JSON de tema exportado pelo Limiar.');
    const theme = themes.validate(data.theme);
    if (theme.wallpaper.image) {
      const photo = new Image(); photo.src = theme.wallpaper.image; await photo.decode();
      if (photo.naturalWidth > 1920 || photo.naturalHeight > 1080) throw new Error('O wallpaper do tema precisa ter até 1920 × 1080.');
    }
    if (session !== editing) return;
    changeDraft(() => theme); showTab(); message('Tema importado para a prévia.');
  }

  function contrast(theme, ink, rowColor, alpha = 1) {
    const merge = (front, back, opacity = 1) => back.slice(0, 3).map((base, i) => front[i] * opacity * (front[3] ?? 1) + base * (1 - opacity * (front[3] ?? 1)));
    const lum = (rgb) => rgb.slice(0, 3).map((component) => component / 255).reduce((total, value, i) => total + [.2126, .7152, .0722][i] * (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4), 0);
    const ratio = (front, back) => { const [a, b] = [lum(merge(front, back)), lum(back)].sort((left, right) => right - left); return (a + .05) / (b + .05); };
    const decode = themes.rgba;
    const { colors, opacity, wallpaper: wall } = theme;
    const base = merge(decode(colors.background), [12, 12, 18]);
    const scene = wallpaperSample.length && wall.image ? wallpaperSample.map((pixel) => {
      const grey = lum(pixel) ** (1 / 2.2) * 255;
      const rgb = pixel.map((value) => Math.max(0, Math.min(255, ((grey + (value - grey) * wall.saturation / 100) * wall.brightness / 100 - 128) * wall.contrast / 100 + 128)));
      return merge(decode(wall.overlay), merge([0, 0, 0], merge(rgb, base, wall.opacity / 100), wall.darkness / 100), opacity.overlay / 100);
    }) : [base];
    if (ink) {
      const text = decode(ink); text[3] *= alpha;
      return Math.min(...scene.map(background => {
        const surface = merge(decode(colors.card), background, opacity.card / 100);
        return ratio(text, rowColor ? merge(decode(rowColor), surface) : surface);
      }));
    }
    const surfaces = scene.flatMap((background) => [['card', 'card'], ['header', 'header'], ['header', 'nav'], ['button', 'button'], ['card', 'form'], ['card', 'sidebar'], ['card', 'modal']].map(([token, key]) => merge(decode(colors[token]), background, opacity[key] / 100)));
    return Math.min(...surfaces.map((surface) => ratio(decode(colors.text), surface)));
  }

  function correctContrast() {
    changeDraft((next) => {
      const current = copy(next);
      for (const opacity of ['card', 'header', 'nav', 'button', 'form', 'sidebar', 'modal']) next.opacity[opacity] = Math.max(94, next.opacity[opacity]);
      for (const key of ['card', 'header', 'button']) next.colors[key] = next.colors[key].slice(0, 7);
      next.colors.text = '#FFFFFF';
      const white = contrast(next);
      next.colors.text = '#09090B';
      const dark = contrast(next);
      if (white >= dark) next.colors.text = '#FFFFFF';
      if (Math.max(white, dark) < 4.5) {
        for (const key of ['card', 'header', 'button']) next.colors[key] = current.colors[key] === themes.colors[key] ? current.colors[key] : themes.colors[key];
        next.colors.text = '#FFFFFF';
      }
    });
    showTab(); message('Texto e fundos essenciais ajustados para melhorar a leitura.');
  }

  function preview() {
    if (!session) return;
    const theme = session.draft;
    const target = $('.theme-preview', dialog);
    const quick = $('[data-theme-field="skills.quick"]',dialog);
    if (quick) quick.checked = theme.skills.quick;
    palette(target, theme);
    target.style.fontFamily = themes.fonts[theme.typography.family];
    target.style.fontSize = `${13 * theme.typography.size / 100}px`;
    target.style.setProperty('--preview-point-size', `${theme.graph.pointSize}px`);
    target.style.setProperty('--preview-graph-glow', `${theme.effects.performance ? 0 : theme.graph.glow}px`);
    target.dataset.values = String(theme.graph.showValues);
    paintWallpaper($('.theme-wallpaper', target), theme.wallpaper, theme.opacity.overlay, theme.effects.performance);
    const [fill, outline] = $('.theme-preview-graph', target).querySelectorAll('polygon');
    fill.style.fillOpacity = theme.graph.opacity / 100;
    outline.style.strokeWidth = theme.graph.width;
    styles.renderSample(session, target);
    let score = contrast(theme);
    if (['skills', 'typography'].includes(session.tab)) {
      const color = styles.currentColor(session);
      const row = themes.skillStyle(theme, session.skill, host.appearanceSample(session.skill).grade);
      const bg = session.tab === 'skills' ? row.background : null;
      const alpha = session.tab === 'typography' ? (theme.typography.regions[session.region]?.opacity ?? 100) / 100 : 1;
      score = contrast(theme, color, bg, alpha);
    }
    const notice = $('#theme-contrast', dialog);
    notice.dataset.warning = String(score < 4.5);
    notice.textContent = score < 4.5 ? `Contraste estimado baixo (${score.toFixed(1)}:1).` : `Contraste estimado ${score.toFixed(1)}:1.`;
    if (theme.wallpaper.image !== session.sampled) {
      session.sampled = theme.wallpaper.image;
      wallpaperSample = [];
      if (theme.wallpaper.image) {
        const editing = session;
        const sample = new Image();
        sample.onload = () => {
          if (session !== editing || session.sampled !== sample.src) return;
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 10;
          const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(sample, 0, 0, 10, 10);
          const pixels = ctx.getImageData(0, 0, 10, 10).data;
          wallpaperSample = Array.from({ length: 100 }, (_, i) => Array.from(pixels.slice(i * 4, i * 4 + 3)));
          preview();
        };
        sample.src = theme.wallpaper.image;
      }
    }
  }

  function message(value = '', error = false) {
    if (!session) return;
    const node = $('#theme-message', dialog);
    node.textContent = value; node.dataset.error = String(error);
  }

  function updateControls() {
    if (!session) return;
    for (const key of ['undo', 'redo', 'apply', 'save']) {
      const control = $(`[data-theme-action="${key}"]`, dialog);
      control.disabled = busy || loading && ['apply', 'save'].includes(key) || key === 'undo' && !session.undo.length || key === 'redo' && !session.redo.length;
    }
    dialog.setAttribute('aria-busy', String(busy));
  }

  function snapshot() { return { draft: copy(session.draft), base: copy(session.base), target: session.target, association: session.association }; }

  function remember(from) {
    session.undo = [...session.undo.slice(-29), from]; session.redo = [];
    updateControls();
  }

  function changeDraft(update) {
    const before = snapshot();
    const next = copy(session.draft);
    session.draft = update(next) || next;
    if (!equal(before.draft, session.draft)) remember(before);
    preview(); refresh();
  }

  function restore(direction) {
    const from = session[direction].pop();
    if (!from) return;
    session[direction === 'undo' ? 'redo' : 'undo'].push(snapshot());
    Object.assign(session, from);
    $('#theme-target', dialog).value = session.target;
    showTab(); preview(); refresh(); updateControls();
  }

  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, theme: session.draft }, null, 2)], { type: 'application/json' }));
    link.download = 'tema-limiar.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  function open(skill) {
    if (dialog.open) return;
    const { id, name, accent } = context();
    const initial = selected() || themes.validate({ colors: { primary: accent, graphLine: accent, graphFill: accent, graphIndicator: accent } });
    wallpaperSample = [];
    session = { id, skill: skill || 'luta', region: 'name', rank: 'trained', part: 'bonus', layer: skill || initial.skills.mode === 'individual' ? 'individual' : 'grade', undo: [], redo: [], draft: copy(initial), base: copy(library), cloudVersion: version, tab: skill ? 'skills' : 'appearance', target: Object.hasOwn(library.characters, id) ? 'character' : 'default', association: null };
    dialog.innerHTML = `<header class="appearance-head"><div><h2 id="appearance-heading">Personalização</h2><p>${esc(name)}</p></div>${button('Fechar', 'cancel')}</header>
      <div class="appearance-tabs" role="tablist" aria-label="Seções de personalização">${keys.map((key, i) => `<button type="button" role="tab" data-tab="${key}" id="appearance-tab-${key}" aria-controls="appearance-pane">${tabs[i]}</button>`).join('')}</div>
      <div class="appearance-body"><div role="tabpanel" id="appearance-pane"></div><aside class="appearance-aside" aria-label="Prévia em tempo real"><h3>Prévia da ficha</h3><div class="theme-preview"><div class="theme-wallpaper" hidden></div><div class="theme-preview-head">${host.icon('pentagon')}<strong>${esc(name)}</strong></div><div class="style-sample"></div><div class="theme-preview-card"><strong>Atributos</strong><svg class="theme-preview-graph" viewBox="0 0 180 110" aria-label="Gráfico de atributos"><path d="M90 10L147 43 125 99 55 99 33 43Z M90 24L130 47 115 85 65 85 50 47Z M90 38L112 50 103 72 77 72 68 50Z M90 10V59L147 43M90 59L125 99M90 59L55 99M90 59L33 43"/><polygon points="90,18 125,49 109,81 57,95 52,46"/><polygon points="90,18 125,49 109,81 57,95 52,46"/><circle cx="90" cy="18" r="9"/><text x="90" y="21">3</text></svg><div class="theme-preview-meters"><span>Vida<i></i></span><span>Determinação<i></i></span><span>Carga<i></i></span></div><div class="theme-preview-ranks"><span>+0</span><span>+5</span><span>+10</span><span>+15</span></div><span class="theme-preview-button">Rolar perícia</span></div></div><div class="theme-contrast"><span id="theme-contrast" role="status"></span>${button('Corrigir contraste', 'contrast')}</div></aside></div>
      <footer class="appearance-footer"><p id="theme-message" role="status"></p><div class="theme-actions"><label class="theme-target">Aplicar como <select id="theme-target"><option value="default">Tema padrão</option><option value="character">Aplicar somente neste personagem</option><option value="all">Aplicar em todos os personagens</option></select></label><label class="theme-name" hidden><span>Nome do novo tema</span><input type="text" id="theme-new-name" maxlength="72"></label></div><div class="theme-actions">${button('Desfazer alterações', 'undo')}${button('Refazer', 'redo')}${button('Restaurar padrão', 'reset')}${button('Cancelar', 'cancel')}${button('Salvar como tema', 'save')}${button('Salvar personalização', 'apply', true)}</div></footer>`;
    $('#theme-target', dialog).value = session.target;
    showTab(); preview(); refresh(); updateControls(); dialog.showModal();
    if (skill) $('#appearance-tab-skills', dialog).scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function close() {
    if (!session) return;
    const editing = session;
    session = undefined;
    editing.source?.close(); wallpaperSample = [];
    if (dialog.open) dialog.close();
    refresh();
  }

  async function handle(action, target) {
    if (busy || !session) return;
    message();
    if (action === 'apply-one' || action === 'apply-all') {
      if (loading) return;
      session.target = action === 'apply-one' ? 'character' : 'all';
      $('#theme-target', dialog).value = session.target;
      action = 'apply';
    }
    if (action === 'cancel') { close(); return; }
    if (action === 'delete' && !confirm('Excluir este tema da biblioteca? As fichas que já usam o tema manterão a aparência.')) return;
    if (action === 'undo' || action === 'redo') { restore(action); return; }
    if (action === 'export') { download(); return; }
    if (action === 'contrast') {
      if (['skills','typography'].includes(session.tab)) {
        const row = themes.skillStyle(session.draft, session.skill, host.appearanceSample(session.skill).grade);
        const bg = session.tab === 'skills' ? row.background : null;
        const ink = contrast(session.draft,'#FFFFFF',bg) >= contrast(session.draft,'#08080D',bg) ? '#FFFFFF' : '#08080D';
        changeDraft(d => {
          if (session.tab === 'typography') (d.typography.regions[session.region] ??= {}).opacity = 100;
          styles.setColor(session,d,ink);
        });
        showTab(); return;
      }
      correctContrast(); return;
    }
    if (action === 'reset') { changeDraft(() => copy(themes.defaults)); session.association = null; showTab(); return; }
    if (action === 'remove-image') {
      session.source?.close(); session.source = undefined;
      changeDraft((next) => { next.wallpaper.image = ''; }); showTab(); return;
    }
    if (action === 'crop' || action === 'fit-image') {
      const { image, dimensions } = compress(session.source, action === 'crop' ? cropParams() : null);
      changeDraft((next) => { next.wallpaper.image = image; });
      message(`Wallpaper preparado em ${dimensions}.`); return;
    }
    if (action === 'apply' || action === 'save') {
      if (dialog.querySelector('[aria-invalid="true"]')) throw new Error('Corrija as cores inválidas antes de aplicar.');
      if (action === 'save') {
        const input = $('#theme-new-name', dialog);
        if (input.parentElement.hidden) { input.parentElement.hidden = false; input.focus(); return; }
        if (!input.value.trim()) { input.focus(); throw new Error('Informe um nome para o novo tema.'); }
        const next = copy(session.base);
        next.saved.push({ id: themeId(), name: input.value.trim(), theme: session.draft });
        if (await commit(next)) close();
        return;
      }
      const next = copy(session.base);
      if (session.target === 'character') {
        const theme = next.saved.find(({ id }) => id === session.association);
        next.characters[session.id] = theme && equal(theme.theme, session.draft) ? theme.id : session.draft;
      } else {
        next.default = session.draft;
        if (session.target === 'all') {
          if (Object.keys(next.characters).length && !confirm('Substituir também os temas individuais de todas as fichas? Os temas salvos continuarão na biblioteca.')) return;
          next.characters = {};
        } else delete next.characters[session.id];
      }
      if (await commit(next)) close();
      return;
    }
    const row = target.closest('[data-theme-id]');
    const entry = session.base.saved.find(({ id }) => id === row?.dataset.themeId);
    if (!entry) return;
    const from = snapshot();
    if (action === 'load' || action === 'assign') {
      session.draft = copy(entry.theme);
      if (action === 'assign') { session.target = 'character'; session.association = entry.id; $('#theme-target', dialog).value = 'character'; }
      else session.association = null;
    } else if (action === 'rename') {
      const name = $('.theme-rename', row).value.trim();
      if (!name) throw new Error('Informe o novo nome.');
      entry.name = name;
    } else if (action === 'duplicate') {
      if (session.base.saved.length >= 32) throw new Error('A biblioteca já contém 32 temas.');
      session.base.saved.push({ ...copy(entry), id: themeId(), name: `${entry.name.slice(0, 64)} (cópia)` });
    } else if (action === 'delete') {
      session.base.saved = session.base.saved.filter(({ id }) => id !== entry.id);
      for (const [id, association] of Object.entries(session.base.characters)) if (association === entry.id) session.base.characters[id] = copy(entry.theme);
      message('Tema removido da biblioteca. As fichas associadas mantêm a aparência.');
    }
    remember(from); showTab(); preview(); refresh();
  }

  function themeId() {
    return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(18)), (part) => part.toString(16).padStart(2, '0')).join('');
  }

  function editField(input) {
    const path = input.dataset.colorSwatch || input.dataset.themeField;
    if (!path || !session || busy) return;
    const [group, key] = path.split('.');
    let value = input.type === 'range' ? Number(input.value) : input.type === 'checkbox' ? input.checked : input.value;
    if (group === 'colors' || group === 'wallpaper' && key === 'overlay') {
      if (input.dataset.colorSwatch) value += session.draft[group][key].slice(7);
      value = themes.color(value);
      const field = $(`[data-theme-field="${path}"]`, dialog);
      if (!value) { field.setAttribute('aria-invalid', 'true'); message('Informe uma cor em HEX, RGB ou HSL.', true); return; }
      field.removeAttribute('aria-invalid'); message();
      if (input.dataset.colorSwatch) field.value = value;
      else $(`[data-color-swatch="${path}"]`, dialog).value = value.slice(0, 7);
    }
    if (input.type === 'range') $('output', input.closest('label')).textContent = `${value}${input.dataset.unit}`;
    if (!session.fieldEdit || session.fieldEdit.input !== input) session.fieldEdit = { input, from: snapshot() };
    session.draft[group][key] = value;
    if (group === 'layout' && key === 'density') session.draft.layout.compact = false;
    if (group === 'colors' && Object.values(themes.grades).includes(key)) styles.promote(session.draft, 'grade');
    preview(); refresh();
  }

  styles.connect(dialog, {
    get: () => busy ? null : session, change: changeDraft, draw: showTab, message,
    preview: () => { preview(); refresh(); },
    start(input) { if (session.fieldEdit?.input !== input) session.fieldEdit = { input, from: snapshot() }; },
  });

  dialog.addEventListener('input', ({ target }) => {
    if (!session || busy) return;
    if (target.dataset.crop) { drawImage(session.source, $('#theme-crop canvas', dialog), cropParams()); return; }
    editField(target);
  });
  dialog.addEventListener('change', async ({ target }) => {
    if (!session || busy) return;
    if (target.id === 'theme-target') { const from = snapshot(); session.target = target.value; remember(from); return; }
    if (session.fieldEdit?.input === target) {
      if (!equal(session.fieldEdit.from.draft, session.draft)) remember(session.fieldEdit.from);
      session.fieldEdit = undefined;
    }
    try {
      if (target.id === 'theme-image') await loadImage(target.files[0]);
      if (target.id === 'theme-json') { await importTheme(target.files[0]); target.value = ''; }
    } catch (error) { message(error.message || 'Não foi possível abrir esse arquivo.', true); }
  });
  dialog.addEventListener('click', async (event) => {
    if (!session || busy) return;
    const control = event.target.closest('button');
    if (!control) return;
    if (control.dataset.tab) { session.tab = control.dataset.tab; showTab(); $('.appearance-body', dialog).scrollTop = 0; preview(); if (session.tab === 'wallpaper') cropFields(); return; }
    if (control.dataset.preset !== undefined) {
      const preset = themes.presets[Number(control.dataset.preset)];
      if (preset?.name !== 'Personalizado') { changeDraft(() => copy(preset.theme)); showTab(); }
      else { session.tab = 'colors'; showTab(); $('#appearance-tab-colors', dialog).focus(); }
      return;
    }
    try { if (control.dataset.themeAction) await handle(control.dataset.themeAction, control); }
    catch (error) { message(error.message, true); if (session?.tab === 'library') showTab(); }
  });
  dialog.addEventListener('keydown', (event) => {
    const index = keys.indexOf(event.target.dataset.tab);
    if (index < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? keys.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length;
    const tab = $(`#appearance-tab-${keys[next]}`, dialog); tab.click(); tab.focus();
  });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); if (!busy) close(); });
  function connect(detail, adapter) {
    cloud = adapter;
    if (detail === account) return;
    close(); account = detail; loading = false; readCache(); refresh(); reloading = sync();
  }
  window.addEventListener('limiar-account', ({ detail }) => { if (!cloud) connect(detail); });
  window.addEventListener('online', () => { reloading = sync(); });
  readCache(); refresh();
  window.LimiarPersonalizacao = { open, refresh, connect: (owner, adapter) => connect('portal-' + owner, adapter), rows: () => styles.rows(applied || themes.defaults), graph: () => applied ? { ...applied.graph, colors: applied.colors, motion: applied.effects.animations && !applied.effects.performance, performance: applied.effects.performance, speed: applied.effects.speed } : null };
})();
