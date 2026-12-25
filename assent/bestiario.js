(() => {
  'use strict';
  const host = window.LimiarHost;
  const rules = window.LimiarRules;
  const domain = window.LimiarAmeacas;
  const { esc, icon, toast } = host;
  const $ = (query, root = document) => root.querySelector(query);
  const request = (path, options) => window.LimiarApi.api(`platform/${path}`, options);
  const createId = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(20)), (value) => value.toString(16).padStart(2, '0')).join('');
  const storePrefix = 'limiar-bestiario-draft-v1';
  const elements = { conhecimento: 'eye', sangue: 'heart', morte: 'activity', energia: 'bolt', medo: 'pentagon' };
  const damageOptions = [['generic', 'Sem tipo'], ...Object.entries(rules.mechanics.damageTypes).map(([key, entry]) => [key, entry[0]])];
  const sections = { identity: 'Identidade', classification: 'Classificação', resources: 'Recursos', attrs: 'Atributos', defense: 'Defesa e sentidos', skills: 'Perícias', protection: 'Proteções', presence: 'Presença perturbadora', abilities: 'Habilidades', actions: 'Ações', phases: 'Fases', review: 'Revisão' };
  const mediaModes = { contain: 'Ajustar à imagem', cover: 'Preencher espaço', center: 'Centralizar', full: 'Imagem completa', banner: 'Capa', token: 'Token' };
  const filters = { search: '', element: '', size: '', type: '', from: '', to: '', folder: '', sort: 'name', favorite: false };
  const sheetDialog = document.createElement('dialog');
  sheetDialog.className = 'bestiary-dialog';
  sheetDialog.setAttribute('aria-labelledby', 'bestiary-dialog-title');
  document.body.append(sheetDialog);
  let library = [];
  let libraryRoot;
  let libraryRevision = 0;
  let user;
  let session;
  let sheet;
  let context;
  let formAction;
  let draftTimer;
  let showSkills = false;

  const button = (name, action, value = '', style = '') => `<button type="button" class="button ${style}" data-bestiary="${action}" data-value="${esc(value)}">${esc(name)}</button>`;
  const safeImage = (value) => typeof value === 'string' && (/^data:image\/(?:png|jpeg|webp);base64,[\w+/]+=*$/i.test(value) || /^\/api\/platform\/(?:threats\/[a-f0-9-]{36}\/image|campaigns\/[a-f0-9-]{36}\/(?:reveal-image|creature-image)\/[a-f0-9-]{36}(?:\?phase=\d{1,2})?)$/.test(value)) ? value : '';
  const number = (value) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const signed = (value) => `${value > 0 ? '+' : ''}${number(value)}`;
  const amount = (value) => value === '' ? undefined : Number(value);
  const currentCampaign = () => window.LimiarPlatform?.campaign();

  function localRecords() {
    return host.localThreats().map((item) => {
      const data = item.attrs && item.hp ? item : domain.normalize({ name: item.name || 'Ameaça local', notes: item.notes || '', type: item.danger || '' });
      return { id: item.id, version: item.version || 1, data, history: item.history || [] };
    });
  }
  function updateLocal(record) {
    const items = localRecords().filter((item) => item.id !== record.id);
    if (!record.archived) items.unshift(record);
    host.saveLocalThreats(items.map((item) => ({ ...item.data, id: item.id, version: item.version, history: item.history })));
  }
  const localSummary = ({ id, version, data }) => ({ ...data, id, version, defense: domain.defense(data) });
  const getRecord = (id) => user ? request(`threats/${id}`) : Promise.resolve(localRecords().find((item) => item.id === id));
  const scopeKey = (id = 'new') => `${storePrefix}:${user?.id || 'local'}:${id}`;

  function tag(element) {
    return element && Object.hasOwn(domain.elements, element) ? `<span class="creature-element" style="--creature-color:${themed(element)}" title="Elemento ${domain.elements[element]}">${icon(elements[element])}${domain.elements[element]}</span>` : '';
  }
  function themed(element) { return rules.mechanics.damageTypes[element]?.[2] || '#A78BFA'; }
  function visual(record) {
    const picture = safeImage(record.image);
    return picture ? `<img class="creature-image" src="${esc(picture)}" alt="Imagem de ${esc(record.name || 'ameaça')}" loading="lazy" decoding="async">` : `<div class="creature-mark" aria-hidden="true">${icon(elements[record.element] || 'pentagon')}</div>`;
  }
  function cards(items, campaignId) {
    return items.map((item) => `<article class="creature-card panel" style="--creature-color:${themed(item.element)}"><div class="creature-art">${visual(item)}</div><div class="creature-card-body">${tag(item.element)}<h2>${esc(item.name)}</h2><p>${esc(item.type || 'Sem tipo')} · ${domain.sizes[item.size - 1] || 'Médio'}</p><dl class="creature-facts"><div><dt>VD</dt><dd>${number(item.vd)}</dd></div><div><dt>Vida máx.</dt><dd>${number(item.hp.max)}</dd></div><div><dt>Defesa</dt><dd>${number(item.defense)}</dd></div></dl>${item.folder ? `<small>${esc(item.folder)}</small>` : ''}<div class="action-row">${button('Acessar', 'view', item.id, 'primary')}${button('Editar', 'edit', item.id)}${campaignId ? button('Enviar ao encontro', 'add-encounter', item.id) : button('Duplicar', 'duplicate', item.id)}<details class="creature-menu"><summary>Opções</summary>${button(item.favorite ? 'Tirar dos favoritos' : 'Favoritar', 'favorite', item.id)}${button('Exportar JSON', 'export', item.id)}${campaignId ? button('Desvincular', 'unlink', item.id) : button('Arquivar', 'archive', item.id, 'danger')}${!campaignId && user ? button('Vincular à campanha', 'link', item.id) : ''}</details></div></div></article>`).join('');
  }
  function filtered(entries) {
    const query = domain.fold(filters.search);
    return entries.filter((entry) => (!query || domain.fold(entry.name).includes(query)) && (!filters.element || entry.element === filters.element || entry.secondary?.includes(filters.element)) && (!filters.size || String(entry.size) === filters.size) && (!filters.type || entry.type === filters.type) && (!filters.folder || entry.folder === filters.folder) && (!filters.favorite || entry.favorite) && (filters.from === '' || entry.vd >= Number(filters.from)) && (filters.to === '' || entry.vd <= Number(filters.to)))
      .sort((a, b) => (filters.sort === 'asc' ? a.vd - b.vd : filters.sort === 'desc' ? b.vd - a.vd : 0) || a.name.localeCompare(b.name, 'pt-BR'));
  }
  function updateCards() {
    const target = libraryRoot && $('[data-creature-grid]', libraryRoot);
    if (!target) return;
    target.innerHTML = cards(filtered(library)) || '<p class="platform-empty">Nenhuma ameaça encontrada.</p>';
  }
  function libraryOptions(values, selected, fallback) {
    return `<option value="">${fallback}</option>${values.map(([value, label]) => `<option value="${esc(value)}" ${String(value) === selected ? 'selected' : ''}>${esc(label)}</option>`).join('')}`;
  }
  async function renderLibrary(root, account) {
    user = account;
    libraryRoot = root;
    const revision = ++libraryRevision;
    root.innerHTML = '<p role="status">Carregando bestiário…</p>';
    try {
      const items = account ? (await request('threats')).items : localRecords().map(localSummary);
      if (revision !== libraryRevision || !$('[role="status"]', root) || root.hidden) return;
      library = items;
      const values = (key) => [...new Set(library.map((item) => item[key]).filter(Boolean))].sort().map((value) => [value, value]);
      root.innerHTML = `<header class="section-row platform-heading"><div><h1>Ameaças</h1><p>${account ? 'Biblioteca da conta' : 'Biblioteca deste navegador'}</p></div><div class="action-row">${button('+ Criar ameaça', 'new', '', 'primary')}${button('Importar JSON', 'import')}</div></header><div class="filter-bar creature-filters"><input class="text-input" type="search" data-creature-filter="search" aria-label="Pesquisar ameaças" placeholder="Pesquisar por nome" value="${esc(filters.search)}"><select class="text-input" data-creature-filter="element" aria-label="Filtrar elemento">${libraryOptions(Object.entries(domain.elements), filters.element, 'Todos os elementos')}</select><select class="text-input" data-creature-filter="size" aria-label="Filtrar tamanho">${libraryOptions(domain.sizes.map((label, i) => [i + 1, label]), filters.size, 'Todos os tamanhos')}</select><select class="text-input" data-creature-filter="type" aria-label="Filtrar tipo">${libraryOptions(values('type'), filters.type, 'Todos os tipos')}</select><select class="text-input" data-creature-filter="folder" aria-label="Filtrar pasta">${libraryOptions(values('folder'), filters.folder, 'Todas as pastas')}</select><input class="text-input" type="number" min="0" data-creature-filter="from" value="${filters.from}" placeholder="VD mínimo" aria-label="VD mínimo"><input class="text-input" type="number" min="0" data-creature-filter="to" value="${filters.to}" placeholder="VD máximo" aria-label="VD máximo"><select class="text-input" data-creature-filter="sort" aria-label="Ordenar ameaças"><option value="name">Nome</option><option value="asc" ${filters.sort === 'asc' ? 'selected' : ''}>VD crescente</option><option value="desc" ${filters.sort === 'desc' ? 'selected' : ''}>VD decrescente</option></select>${button(filters.favorite ? '★ Favoritas' : '☆ Favoritas', 'only-favorites')}</div><div class="creature-grid" data-creature-grid></div>`;
      updateCards();
    } catch (error) { if (revision === libraryRevision) root.innerHTML = `<p role="alert">${esc(error.message)}</p>${button('Tentar novamente', 'reload')}`; }
  }
  function refresh() {
    if (libraryRoot && $('[data-creature-grid]', libraryRoot)) renderLibrary(libraryRoot, window.LimiarPlatform?.user);
    if (context?.campaignId) window.LimiarPlatform?.refresh();
  }

  function campaignMarkup(campaign) {
    return `<div data-bestiary-campaign="${campaign.id}"><div class="section-row"><h2>Ameaças da campanha</h2><div class="action-row">${button('+ Criar ameaça', 'new', '', 'primary')}${button('Vincular da biblioteca', 'link-existing')}</div></div><div class="creature-grid">${cards(campaign.threats || [], campaign.id) || '<p class="platform-empty">Nenhuma ameaça vinculada.</p>'}</div></div>`;
  }

  function tableMarkup(campaign, extras = {}) {
    return `<div class="creature-table" data-bestiary-campaign="${campaign.id}"><section><h3>Presença perturbadora</h3>${(extras.presence || []).map((entry) => `<article class="entry-card"><b>${esc(entry.agent)} · ${esc(entry.source || 'Presença perturbadora')}</b><p>DT ${entry.dt} · ${esc(rules.mechanics.skillIndex.get(entry.skill)?.name || entry.skill)} · ${esc({ immune: 'Imune', pending: 'Aguardando teste', resolved: 'Resolvido', declined: 'Recusado', expired: 'Encerrado' }[entry.state])}</p>${entry.result ? `<p>${entry.result.passed ? 'Sucesso' : 'Falha'} · ${entry.result.test.total}${entry.result.damage ? ` · Dano ${entry.result.damage}` : ''}</p>${entry.result.note ? `<p>${esc(entry.result.note)}</p>` : ''}` : ''}${entry.state === 'pending' && campaign.role !== 'master' || entry.state === 'pending' && campaign.agents.some((agent) => agent.id === entry.character_id && agent.own) ? button('Responder ao teste', 'answer', entry.id, 'primary') : ''}</article>`).join('') || '<p class="platform-empty">Nenhum teste solicitado.</p>'}</section><section><h3>Criaturas reveladas</h3><div class="creature-grid revelations">${(extras.reveal || []).map((entry) => `<article class="panel creature-reveal">${entry.image ? visual(entry) : ''}${entry.name ? `<h4>${esc(entry.name)}</h4>` : ''}${tag(entry.element)}${entry.type || entry.size ? `<p>${esc(entry.type || '')} ${domain.sizes[entry.size - 1] || ''}</p>` : ''}${rules.rituals.rich(entry.description)}${rules.rituals.rich(entry.appearance)}${campaign.role === 'master' ? button('Recolher revelação', 'hide-reveal', entry.id) : ''}</article>`).join('') || '<p class="platform-empty">Nenhuma criatura revelada.</p>'}</div></section></div>`;
  }

  function shell(title, markup, className = '') {
    sheetDialog.className = `bestiary-dialog ${className}`;
    sheetDialog.innerHTML = `<header class="dialog-header"><h2 id="bestiary-dialog-title">${esc(title)}</h2>${button('Fechar', 'close')}</header><div class="dialog-body">${markup}</div>`;
    formAction = undefined;
    if (!sheetDialog.open) sheetDialog.showModal();
  }
  function form(title, content, submit, label = 'Salvar') {
    shell(title, `<form class="creature-confirm">${content}<p class="form-error" role="alert"></p><div class="action-row">${button('Cancelar', 'cancel-form')}<button type="submit" class="button primary">${esc(label)}</button></div></form>`);
    formAction = submit;
    return sheetDialog.querySelector('form');
  }

  const accessor = (obj, path) => path.split('.').reduce((value, key) => value?.[key], obj);
  function write(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((item, key, i) => item[key] ??= /^\d+$/.test(keys[i + 1] || last) ? [] : {}, obj);
    target[last] = value;
  }
  function valueField(path, label, options = {}) {
    const { type = 'text', min, max, step, choices, list, nullable = false, wide = false } = options;
    const value = accessor(session.draft, path) ?? '';
    const name = `data-model-field="${path}"${nullable ? ' data-nullable' : ''}`;
    let input;
    if (choices) input = `<select class="text-input" ${name}>${choices.map(([key, label]) => `<option value="${esc(key)}" ${String(key) === String(value) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
    else if (type === 'checkbox') return `<label class="checkline"><input ${name} type="checkbox" ${value ? 'checked' : ''}>${esc(label)}</label>`;
    else if (type === 'textarea') input = `<textarea ${name} class="text-input">${esc(value)}</textarea>`;
    else input = `<input ${name} class="text-input" type="${type}" value="${esc(value)}"${min !== undefined ? ` min="${min}"` : ''}${max !== undefined ? ` max="${max}"` : ''}${step !== undefined ? ` step="${step}"` : ''}${list ? ` list="${list}"` : ''}>`;
    return `<label class="field${wide ? ' wide' : ''}"><span>${esc(label)}</span>${input}</label>`;
  }
  const nfield = (path, label, min = 0, max = domain.max, extra = {}) => valueField(path, label, { type: 'number', min, max, ...extra });
  const select = (path, label, options) => valueField(path, label, { choices: Array.isArray(options) ? options : Object.entries(options) });
  const textarea = (path, label) => valueField(path, label, { type: 'textarea', wide: true });
  const rich = (path, label) => window.LimiarFichaEditor.richField(path, label, accessor(session.draft, path), esc);
  const check = (path, label) => valueField(path, label, { type: 'checkbox' });
  const group = (content) => `<div class="form-grid creature-fields">${content}</div>`;
  const arrayEditor = (path, label, body, limit = 40) => {
    const items = accessor(session.draft, path) || [];
    return `<div class="creature-array">${items.map((item, index) => `<details class="config-details" open><summary>${esc(item.name || item.label || `${label} ${index + 1}`)}</summary>${group(body(`${path}.${index}`, item))}${button('Remover', 'row-remove', `${path}:${index}`)}</details>`).join('')}${items.length < limit ? button(`+ Adicionar ${label.toLocaleLowerCase('pt-BR')}`, 'row-add', path, 'outline-accent') : ''}</div>`;
  };
  const statFields = (path, baseMax) => nfield(`${path}.base`, 'Base', 0, baseMax) + nfield(`${path}.bonus`, 'Bônus', -9999, 9999) + nfield(`${path}.penalty`, 'Penalidade', 0, 9999) + nfield(`${path}.temporary`, 'Temporário', -9999, 9999);
  const damageType = (path, label = 'Tipo de dano') => valueField(path, label, { list: 'creature-damage-types' });
  const damageList = () => `<datalist id="creature-damage-types">${damageOptions.map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('')}</datalist>`;

  function protectionEditor(path) {
    return `<h3>Imunidades</h3>${arrayEditor(`${path}.immunity`, 'Imunidade', (p) => damageType(`${p}.type`, 'Tipo de dano ou nome da condição') + check(`${p}.condition`, 'Imunidade a condição'))}<h3>Resistências</h3>${arrayEditor(`${path}.resistance`, 'Resistência', (p) => damageType(`${p}.type`) + nfield(`${p}.value`, 'Valor da resistência', 0, 999999) + valueField(`${p}.when`, 'Condição de aplicação') + textarea(`${p}.description`, 'Descrição'))}<h3>Vulnerabilidades</h3>${arrayEditor(`${path}.vulnerability`, 'Vulnerabilidade', (p) => damageType(`${p}.type`) + nfield(`${p}.multiplier`, 'Multiplicador', 1, 10, { step: .1 }))}`;
  }
  function presenceEditor(path) {
    const effects = [['success', 'Em caso de sucesso'], ['fail', 'Em caso de falha']].map(([key, label]) => `<h3>${label}</h3>${group(select(`${path}.${key}.kind`, 'Efeito', domain.outcomes) + nfield(`${path}.${key}.amount`, 'Quantidade personalizada', 0, 999999) + valueField(`${path}.${key}.note`, 'Condição ou efeito narrativo') + nfield(`${path}.${key}.turns`, 'Turnos da condição', 1, 999))}`).join('');
    return group(check(`${path}.enabled`, 'Presença perturbadora ativa') + nfield(`${path}.dt`, 'DT', 0, 999999) + valueField(`${path}.formula`, 'Expressão de dano') + nfield(`${path}.nex`, 'NEX imune (%)', 0, 100, { nullable: true }) + select(`${path}.skill`, 'Perícia de resistência', rules.mechanics.skills.map(({ key, name }) => [key, name])) + damageType(`${path}.type`) + select(`${path}.resource`, 'Recurso afetado', [['hp', 'Vida'], ['determination', 'Determinação']]) + textarea(`${path}.description`, 'Descrição da presença')) + effects;
  }
  function skillFields(path, item, editableName) {
    return (editableName ? valueField(`${path}.name`, 'Nome da perícia') : '') + select(`${path}.attr`, 'Atributo utilizado', rules.mechanics.attributes) + nfield(`${path}.pool`, 'Dados (vazio = atributo)', 0, 100, { nullable: true }) + nfield(`${path}.training`, 'Treinamento', -9999, 9999) + nfield(`${path}.bonus`, 'Bônus adicional', -9999, 9999) + nfield(`${path}.penalty`, 'Penalidade', 0, 9999) + valueField(`${path}.formula`, 'Expressão de rolagem personalizada') + `<output data-skill-total="${path}">${signed(domain.skillTotal(item))}</output>`;
  }

  function renderEditorSection() {
    const area = $('[data-editor-panel]', sheetDialog);
    const draft = session.draft;
    const skills = draft.skills || [];
    const paths = Object.keys(rules.mechanics.attributes);
    const printers = {
      identity: () => group(valueField('name', 'Nome da ameaça', { wide: true }) + valueField('type', 'Tipo da ameaça', { list: 'creature-type-list' }) + `<datalist id="creature-type-list">${['Criatura', 'Pessoa', 'Animal', 'Entidade', 'Objeto', 'Fenômeno', 'Outro', 'Personalizado'].map((label) => `<option>${label}</option>`).join('')}</datalist>` + valueField('folder', 'Pasta') + check('favorite', 'Favorita') + select('imageMode', 'Modo de exibição', mediaModes)) + imageEditor('image') + group(rich('description', 'Descrição') + rich('appearance', 'Aparência') + rich('behavior', 'Comportamento') + rich('story', 'História') + textarea('notes', 'Observações do mestre')),
      classification: () => group(select('element', 'Elemento', [['', 'Sem elemento'], ...Object.entries(domain.elements)]) + select('size', 'Tamanho', domain.sizes.map((label, i) => [i + 1, label])) + nfield('vd', 'Valor de Desafio (VD)', 0, Number.MAX_SAFE_INTEGER)) + `<div class="creature-class-sample" data-class-preview></div><fieldset class="config-details"><legend>Elementos secundários</legend>${Object.entries(domain.elements).map(([key, label]) => `<label class="checkline"><input data-secondary="${key}" type="checkbox" ${draft.secondary.includes(key) ? 'checked' : ''}>${esc(label)}</label>`).join('')}</fieldset>`,
      resources: () => group(nfield('hp.max', 'Vida máxima', 1) + nfield('hp.current', 'Vida atual') + nfield('hp.temporary', 'Vida temporária') + nfield('energy', 'Recurso para habilidades', 0, 99999)) + '<div data-hp-preview></div>',
      attrs: () => `<div data-radar-preview></div>${paths.map((key) => `<fieldset class="config-details"><legend>${rules.mechanics.attributes[key]}</legend><div class="action-row">${button('−', 'attribute-step', `${key}:-1`)}${button('+', 'attribute-step', `${key}:1`)}</div>${group(statFields(`attrs.${key}`, 100))}</fieldset>`).join('')}`,
      defense: () => `<h3>Defesa</h3>${group(statFields('defense', 9999))}<output data-defense-preview></output><h3>Deslocamentos</h3>${arrayEditor('movement', 'Deslocamento', (p) => select(`${p}.kind`, 'Tipo', domain.movementTypes) + valueField(`${p}.label`, 'Nome personalizado') + nfield(`${p}.meters`, 'Metros', 0, 999999, { step: 'any' }), 12)}<h3>Sentidos</h3>${arrayEditor('senses', 'Sentido', (p) => valueField(`${p}.name`, 'Nome', { list: 'creature-senses' }) + valueField(`${p}.range`, 'Alcance sensorial') + textarea(`${p}.description`, 'Descrição'), 25)}<datalist id="creature-senses">${['Visão no escuro', 'Percepção às cegas', 'Faro', 'Audição aguçada', 'Vibrações', 'Sentido paranormal', 'Outro'].map((sense) => `<option>${sense}</option>`).join('')}</datalist>`,
      skills: () => `${skills.map((item, i) => `<details class="config-details"><summary>${esc(item.name)} · ${signed(domain.skillTotal(item))}</summary>${group(skillFields(`skills.${i}`, item, !rules.mechanics.skillIndex.has(item.key)))}${!rules.mechanics.skillIndex.has(item.key) ? button('Remover', 'row-remove', `skills:${i}`) : ''}</details>`).join('')}${button('+ Adicionar perícia', 'row-add', 'skills')}`,
      protection: () => protectionEditor('protection'),
      presence: () => presenceEditor('presence'),
      abilities: () => arrayEditor('abilities', 'Habilidade', (p) => valueField(`${p}.name`, 'Nome') + select(`${p}.category`, 'Tipo', domain.abilityTypes) + valueField(`${p}.condition`, 'Condição de ativação') + nfield(`${p}.duration`, 'Duração em turnos', 0, 999) + nfield(`${p}.cost`, 'Custo', 0, 99999) + nfield(`${p}.recharge`, 'Recarga em rodadas', 0, 999) + nfield(`${p}.limit`, 'Limite de usos', 0, 999) + nfield(`${p}.temporaryHp`, 'Vida temporária concedida') + nfield(`${p}.defense`, 'Efeito de Defesa', -9999, 9999) + nfield(`${p}.phase`, 'Fase exigida (0 = qualquer)', 0, 12) + rich(`${p}.description`, 'Descrição da habilidade'), 25),
      actions: () => arrayEditor('actions', 'Ação', (p) => valueField(`${p}.name`, 'Nome') + valueField(`${p}.execution`, 'Execução') + select(`${p}.attr`, 'Atributo de ataque', rules.mechanics.attributes) + nfield(`${p}.pool`, 'Dados de ataque', 0, 100, { nullable: true }) + nfield(`${p}.bonus`, 'Modificador', -9999, 9999) + valueField(`${p}.test`, 'Fórmula de teste (opcional)') + valueField(`${p}.range`, 'Alcance') + valueField(`${p}.area`, 'Área') + valueField(`${p}.target`, 'Alvo') + valueField(`${p}.resistance`, 'Resistência') + nfield(`${p}.phase`, 'Fase exigida (0 = qualquer)', 0, 12) + rich(`${p}.effect`, 'Efeito adicional') + `<div class="wide"><h4>Danos primário e secundário</h4>${arrayEditor(`${p}.damage`, 'Componente de dano', (d) => valueField(`${d}.formula`, 'Dados de dano') + damageType(`${d}.type`), 12)}</div>`, 25),
      phases: () => check('autoPhase', 'Ativar fases automaticamente') + arrayEditor('phases', 'Fase', (p) => valueField(`${p}.name`, 'Nome da fase') + valueField(`${p}.title`, 'Nome da criatura na fase') + nfield(`${p}.threshold`, 'Vida restante até (%)', 0, 100) + nfield(`${p}.defense`, 'Mudança de Defesa', -9999, 9999) + nfield(`${p}.movement`, 'Mudança em metros', -9999, 9999) + nfield(`${p}.damage`, 'Bônus fixo de dano', -9999, 9999) + paths.map((key) => nfield(`${p}.attrs.${key}`, `Ajuste ${key}`, -100, 100)).join('') + textarea(`${p}.notes`, 'Transformação e efeitos') + imageEditor(`${p}.image`) + `<div class="wide"><details class="config-details"><summary>Proteções e presença da fase</summary>${protectionEditor(`${p}.protection`)}${presenceEditor(`${p}.presence`)}</details></div>`, 12),
      review: () => { try { return creatureSheet(domain.normalize(draft), { preview: true }); } catch (error) { return `<p class="form-error">${esc(error.message)}</p>`; } },
    };
    session.imageWork?.bitmap.close();
    area.innerHTML = damageList() + printers[session.section]();
    window.LimiarFichaEditor.wireRich(area);
    session.imageWork = null;
    for (const tab of sheetDialog.querySelectorAll('[data-editor-selection]')) tab.setAttribute('aria-pressed', String(tab.dataset.value === session.section));
    updatePreviews();
  }

  function imageEditor(path) {
    const picture = safeImage(accessor(session.draft, path));
    return `<section class="creature-image-tools wide" data-image-tools="${path}"><label class="field"><span>${path === 'image' ? 'Imagem da criatura' : 'Imagem da fase'}</span><input type="file" accept="image/png,image/jpeg,image/webp" data-creature-file="${path}"></label><div data-image-current>${picture ? `<img src="${esc(picture)}" alt="Imagem atual">` : ''}</div><div data-crop-controls hidden><canvas aria-label="Prévia do recorte"></canvas><label>Zoom <input type="range" data-crop-param="zoom" min="100" max="300" value="100"></label><label>Posição horizontal <input type="range" data-crop-param="x" min="0" max="100" value="50"></label><label>Posição vertical <input type="range" data-crop-param="y" min="0" max="100" value="50"></label><label class="checkline"><input type="checkbox" data-crop-param="square">Recorte quadrado</label>${button('Usar imagem', 'crop-accept', path, 'primary')}</div>${picture ? button('Remover imagem', 'image-remove', path) : ''}<p class="form-error" data-image-error role="alert"></p></section>`;
  }
  function drawCrop() {
    const work = session?.imageWork;
    if (!work) return;
    const { bitmap, panel } = work;
    const canvas = $('canvas', panel);
    const options = Object.fromEntries(Array.from(panel.querySelectorAll('[data-crop-param]'), (item) => [item.dataset.cropParam, item.type === 'checkbox' ? item.checked : Number(item.value)]));
    const w0 = options.square ? Math.min(bitmap.width, bitmap.height) : bitmap.width;
    const h0 = options.square ? w0 : bitmap.height;
    const ratio = Math.min(1, 900 / w0, 900 / h0);
    canvas.width = Math.max(1, Math.round(w0 * ratio)); canvas.height = Math.max(1, Math.round(h0 * ratio));
    const w = w0 * 100 / options.zoom;
    const h = h0 * 100 / options.zoom;
    const x = (bitmap.width - w) * options.x / 100;
    const y = (bitmap.height - h) * options.y / 100;
    canvas.getContext('2d').drawImage(bitmap, x, y, w, h, 0, 0, canvas.width, canvas.height);
  }
  async function loadPhoto(input) {
    const file = input.files?.[0];
    if (!file || !session) return;
    const edit = session;
    const panel = input.closest('[data-image-tools]');
    const error = $('[data-image-error]', panel);
    error.textContent = '';
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Use PNG, JPEG ou WebP de até 10 MB.');
      const bitmap = await createImageBitmap(file);
      if (edit !== session || !panel.isConnected) { bitmap.close(); return; }
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 50000000) { bitmap.close(); throw new Error('Use uma imagem com até 50 megapixels.'); }
      session.imageWork?.bitmap.close();
      session.imageWork = { bitmap, panel, path: input.dataset.creatureFile };
      $('[data-crop-controls]', panel).hidden = false;
      drawCrop();
    } catch (problem) { error.textContent = problem.message || 'Imagem inválida.'; }
  }
  function encodePhoto(canvas, path) {
    const threshold = path === 'image' ? 570000 : 115000;
    const smaller = document.createElement('canvas');
    const render = (side) => {
      const ratio = Math.min(1, side / Math.max(canvas.width, canvas.height));
      smaller.width = Math.max(1, Math.round(canvas.width * ratio)); smaller.height = Math.max(1, Math.round(canvas.height * ratio));
      smaller.getContext('2d').drawImage(canvas, 0, 0, smaller.width, smaller.height);
      return smaller.toDataURL('image/webp', .82);
    };
    let side = path === 'image' ? 900 : 550;
    let image = render(side);
    while (image.length > threshold && side > 80) { side = Math.round(side * .72); image = render(side); }
    if (image.length > threshold) throw new Error('O arquivo ainda excede o limite após compressão.');
    return { image, thumb: render(260) };
  }
  function radar(model, canRoll = false) {
    const grid = host.radarPoints;
    const values = grid.map(([key]) => domain.attribute(model, key));
    const scale = Math.max(5, ...values);
    const center = [50, 55];
    const polygon = (factor) => grid.map(([, x, y], i) => `${center[0] + (x * 100 - center[0]) * factor(i)},${center[1] + (y * 100 - center[1]) * factor(i)}`).join(' ');
    return `<div class="creature-radar"><svg viewBox="0 0 100 100" aria-hidden="true">${[.25, .5, .75, 1].map((n) => `<polygon points="${polygon(() => n)}"></polygon>`).join('')}<polygon class="creature-radar-value" points="${polygon((i) => values[i] / scale)}"></polygon></svg>${grid.map(([key, x, y], i) => canRoll ? `<button type="button" aria-label="Rolar ${rules.mechanics.attributes[key]}" data-bestiary="roll" data-value="attribute:${key}" style="--x:${100 * x}%;--y:${100 * y}%"><b>${values[i]}</b><span>${key}</span></button>` : `<span class="radar-label" style="--x:${100 * x}%;--y:${100 * y}%"><b>${values[i]}</b><span>${key}</span></span>`).join('')}</div><small>Escala dinâmica · ${scale}</small>`;
  }
  function healthPanel(hp) {
    const { percent, id, label } = domain.health(hp);
    return `<div class="creature-hp" data-hp-state="${id}"><div class="section-row"><strong>${label}</strong><b>${number(hp.current)} / ${number(hp.max)}</b></div><progress aria-label="Vida da criatura" value="${hp.current}" max="${hp.max}"></progress><small>${number(percent)}%${hp.temporary ? ` · ${number(hp.temporary)} temporários` : ''}</small></div>`;
  }
  function updatePreviews() {
    if (!session) return;
    const data = session.draft;
    const hp = $('[data-hp-preview]', sheetDialog);
    if (hp) {
      const valid = Number.isSafeInteger(data.hp.max) && data.hp.max >= 1 && Number.isSafeInteger(data.hp.current) && data.hp.current >= 0 && data.hp.current <= data.hp.max;
      hp.innerHTML = valid ? healthPanel(data.hp) : '<p class="form-error">A Vida atual precisa estar entre zero e a Vida máxima.</p>';
    }
    const attributes = $('[data-radar-preview]', sheetDialog);
    if (attributes) attributes.innerHTML = radar(data);
    const defense = $('[data-defense-preview]', sheetDialog);
    if (defense) defense.textContent = `Defesa final ${domain.defense(data)}`;
    const classification = $('[data-class-preview]', sheetDialog);
    if (classification) classification.innerHTML = `<div class="creature-size-silhouette" style="--size:${Math.max(1, Math.min(6, Number(data.size) || 3))};--creature-color:${themed(data.element)}">${icon(elements[data.element] || 'contact')}</div><div>${domain.sizes[data.size - 1] || 'Médio'} · VD ${number(data.vd || 0)} ${tag(data.element)}</div>`;
    sheetDialog.querySelectorAll('[data-skill-total]').forEach((item) => { item.textContent = signed(domain.skillTotal(accessor(data, item.dataset.skillTotal))); });
  }

  function collectionSection(name, content, open = true) { return `<details class="panel creature-section" ${open ? 'open' : ''}><summary>${esc(name)}</summary><div>${content}</div></details>`; }
  function creatureSheet(model, { preview = false, instance, scale = 1.5 } = {}) {
    const phase = instance?.model.phases[instance.phase];
    const hp = instance?.hp || model.hp;
    const attributes = phase ? { ...model, attrs: Object.fromEntries(Object.entries(model.attrs).map(([key, data]) => [key, { ...data, bonus: data.bonus + phase.attrs[key] }])) } : model;
    const visible = model.skills.filter((item) => showSkills || item.formula || item.pool !== null || domain.skillTotal(item));
    const defense = domain.defense(model, phase, (instance?.effects || []).reduce((sum, item) => sum + item.defense, 0));
    const movement = model.movement.map((item) => [item.label || domain.movementTypes[item.kind], Math.max(0, item.meters + (phase?.movement || 0))]);
    const protection = domain.phaseProtection(model, phase);
    const p = phase?.presence || model.presence;
    const details = (items) => items.length ? `<ul class="creature-lines">${items.map((entry) => `<li>${entry}</li>`).join('')}</ul>` : '<p class="platform-empty">Sem registros.</p>';
    const roll = (label, value) => preview ? '' : button(label, 'roll', value);
    const left = `<div class="panel creature-hero" data-media-mode="${model.imageMode}" style="--creature-color:${themed(model.element)}">${visual({ ...model, image: phase?.image || model.image })}<div>${tag(model.element)}${model.secondary.map(tag).join('')}<h3>${esc(phase?.title || instance?.name || model.name)}</h3><p>${esc(model.type || 'Ameaça')} · ${domain.sizes[model.size - 1]} · VD ${number(model.vd)}</p>${phase ? `<p>Fase ${esc(phase.name)}</p>` : ''}</div></div>` +
      collectionSection('Vida', `${healthPanel(hp)}${preview ? '' : `<div class="action-row">${button('Receber dano', 'health', 'damage')}${button('Recuperar vida', 'health', 'heal')}${button('Recuperação completa', 'health', 'full')}${button('Editar vida', 'health', 'edit')}${button('Vida temporária', 'health', 'temporary')}${(instance?.history || sheet?.history || []).length ? button('Desfazer alteração', 'health', 'undo') : ''}</div>`}`) +
      collectionSection('Atributos', radar(attributes, !preview)) + collectionSection('Defesa', `<strong class="creature-number">${number(defense)}</strong><p>Base ${model.defense.base} · bônus ${signed(model.defense.bonus)} · penalidade ${model.defense.penalty} · temporário ${signed(model.defense.temporary)}</p>`);
    const middle = collectionSection('Perícias', `${preview ? '' : button(showSkills ? 'Ocultar perícias sem ajustes' : 'Mostrar todas as perícias', 'all-skills')}${details(visible.map((entry) => {
      const grade = rules.motor.modifierGrade(domain.skillTotal(entry))[0];
      return `<span>${esc(entry.name)} · ${entry.pool ?? domain.attribute(model, entry.attr, phase)}d20 <b data-modifier="${grade}" class="creature-modifier">${signed(domain.skillTotal(entry))}</b></span>${roll('Rolar', `skill:${entry.key}`)}`;
    }))}`) + collectionSection('Sentidos', `<p>Iniciativa ${signed(domain.skillTotal(model.skills.find(({ key }) => key === 'iniciativa')))} · Percepção ${signed(domain.skillTotal(model.skills.find(({ key }) => key === 'percepcao')))}</p>${details(model.senses.map((item) => `<span><b>${esc(item.name)}</b> ${esc(item.range)} ${esc(item.description)}</span>`))}`) +
      collectionSection('Imunidades, resistências e vulnerabilidades', details([...protection.immunity.map((row) => `Imunidade · ${esc(row.condition ? row.type : domain.damageLabel(row.type))}`), ...protection.resistance.map((row) => `Resistência ${row.value} · ${esc(domain.damageLabel(row.type))}${row.when ? ` · ${esc(row.when)}` : ''}`), ...protection.vulnerability.map((row) => `Vulnerabilidade ×${number(row.multiplier)} · ${esc(domain.damageLabel(row.type))}`)])) + collectionSection('Deslocamento', details(movement.map(([label, m]) => `${esc(label)} · ${number(m)} m · ${number(m / scale)} q`)));
    const presence = p.enabled ? `<p><strong>DT ${number(p.dt)}</strong> · ${esc(p.formula || 'Sem dano rolado')} · ${p.nex === null ? 'Sem limiar de imunidade' : `NEX imune ${p.nex}%`}</p><p>${esc(rules.mechanics.skillIndex.get(p.skill)?.name)} · ${esc(domain.damageLabel(p.type))}</p><p>${esc(p.description)}</p><div class="action-row">${p.formula ? roll('Rolar dano de presença', 'presence:') : ''}${instance && !preview ? button('Solicitar teste', 'presence-start', 'request') + button('Aplicar presença perturbadora', 'presence-start', 'apply', 'primary') : ''}</div>` : '<p>Presença inativa.</p>';
    const right = collectionSection('Presença perturbadora', presence) + collectionSection('Habilidades', `${instance ? `<p>Recursos disponíveis ${instance.energy}</p>` : ''}${model.abilities.map((ability) => `<details class="config-details"><summary>${esc(ability.name)} · ${domain.abilityTypes[ability.category]}</summary>${rules.rituals.rich(ability.description)}<p>Custo ${ability.cost} · Recarga ${ability.recharge} · ${ability.limit ? `${ability.limit} usos` : 'Uso livre'}</p>${ability.condition ? `<p>${esc(ability.condition)}</p>` : ''}${instance && !preview ? button('Ativar habilidade', 'instance-ability', ability.key) : ''}</details>`).join('') || '<p>Sem habilidades.</p>'}`) +
      collectionSection('Ações', model.actions.map((item) => `<details class="config-details"><summary>${esc(item.name)}</summary><p>${esc([item.execution, item.range, item.area, item.target, item.resistance].filter(Boolean).join(' · '))}</p>${rules.rituals.rich(item.effect)}${details(item.damage.map((d) => `${esc(d.formula)} · ${esc(domain.damageLabel(d.type))}`))}${roll('Rolar ação', `action:${item.key}`)}</details>`).join('') || '<p>Sem ações.</p>') +
      collectionSection('Fases', details(model.phases.map((item, i) => `<span>${esc(item.name)} · até ${item.threshold}%${item.notes ? ` · ${esc(item.notes)}` : ''}</span>${instance && !preview && i > instance.phase && domain.health(hp).percent <= item.threshold ? button('Ativar fase', 'instance-phase', String(i)) : ''}`)), false) +
      collectionSection('Histórico de Vida', details((instance?.history ? [...instance.history].reverse() : preview ? [] : sheet?.history || []).map((event) => `${esc({ damage: 'Dano', heal: 'Cura', full: 'Recuperação completa', edit: 'Ajuste', temporary: 'Vida temporária', undo: 'Desfeito' }[event.op] || event.op)} · ${number(event.before.current)} → ${number(event.after.current)}${event.actor ? ` · ${esc(event.actor)}` : ''}${event.at ? ` · ${esc(new Date(event.at).toLocaleString('pt-BR'))}` : ''}`)), false) +
      collectionSection('Descrição e notas privadas', `<div class="catalog-rich">${[model.description, model.appearance, model.behavior, model.story].map(rules.rituals.rich).join('')}</div><p>${esc(model.notes)}</p>`, false);
    return `<div class="creature-sheet"><div>${left}</div><div>${middle}</div><div>${right}</div></div>`;
  }

  function saveDraft() {
    if (!session) return;
    try {
      localStorage.setItem(scopeKey(session.record?.id), JSON.stringify({ data: session.draft, section: session.section, version: session.record?.version }));
      $('[data-draft-status]', sheetDialog).textContent = 'Rascunho salvo neste navegador';
    } catch { $('[data-draft-status]', sheetDialog).textContent = 'O rascunho excedeu o espaço do navegador.'; }
  }
  function pending() {
    clearTimeout(draftTimer);
    $('[data-draft-status]', sheetDialog).textContent = 'Com alterações pendentes';
    draftTimer = setTimeout(saveDraft, 250);
  }
  function begin(record, prefill) {
    const empty = domain.normalize({ name: 'Nova ameaça', hp: { max: 10 } });
    empty.name = '';
    let recovered;
    try { recovered = JSON.parse(localStorage.getItem(scopeKey(record?.id))); } catch { recovered = null; }
    if (recovered?.version !== record?.version) recovered = null;
    const draft = structuredClone(prefill || recovered?.data || record?.data || empty);
    session = { draft, record, section: recovered && Object.hasOwn(sections, recovered.section) ? recovered.section : 'identity' };
    shell(record ? 'Editar ameaça' : 'Criar ameaça', `<form class="creature-editor"><nav class="creature-editor-tabs" aria-label="Seções da ameaça">${Object.entries(sections).map(([id, label]) => `<button type="button" class="button" data-bestiary="editor-section" data-editor-selection data-value="${id}">${label}</button>`).join('')}</nav><div data-editor-panel></div><footer class="creature-editor-footer"><span role="status" data-draft-status>${recovered ? 'Rascunho recuperado' : 'Rascunho automático'}</span><p class="form-error" role="alert"></p><div class="action-row">${button('Cancelar', 'close')}<button type="submit" class="button primary">Salvar ameaça</button></div></footer></form>`, 'editor');
    renderEditorSection();
    formAction = async () => {
      if (session.imageWork) throw new Error('Confirme o recorte em Usar imagem antes de salvar.');
      const edit = session;
      const data = { ...domain.normalize(edit.draft), thumb: edit.draft.thumb || '' };
      let result;
      if (user) result = await request(edit.record ? `threats/${edit.record.id}` : 'threats', { method: edit.record ? 'PATCH' : 'POST', data: { version: edit.record?.version, data } });
      else {
        result = { id: edit.record?.id || createId(), version: (edit.record?.version || 0) + 1, data, history: edit.record?.history || [] };
        updateLocal(result);
      }
      if (session !== edit) return;
      if (context?.campaignId && !edit.record && user) await request(`campaigns/${context.campaignId}/creatures`, { method: 'POST', data: { threatId: result.id } });
      clearTimeout(draftTimer);
      localStorage.removeItem(scopeKey(edit.record?.id));
      session = undefined;
      refresh();
      show(result);
      toast('Ameaça salva.');
    };
  }

  function show(record) {
    if (!record?.data) throw new Error('Ameaça indisponível.');
    session = undefined;
    sheet = record;
    const instance = record.instance;
    const tools = `${button('Apresentar criatura', 'present')}${button('Modo compacto', 'compact')}${button('Tela cheia', 'fullscreen')}${instance ? button('Revelar criatura', 'reveal', instance.id, 'primary') : `${button('Editar', 'edit', record.id, 'primary')}${button('Exportar JSON', 'export', record.id)}`}`;
    shell(instance?.name || record.data.name, `<div class="action-row creature-sheet-tools">${tools}</div>${creatureSheet(record.data, { instance, scale: currentCampaign()?.settings?.metersPerSquare || 1.5 })}`, 'inspector');
  }
  async function openInstance(campaignId, id) {
    user = window.LimiarPlatform?.user;
    const board = await request(`campaigns/${campaignId}/mesa`);
    const entry = board.encounter.state.participants.find((item) => item.id === id && item.model);
    if (!board.master || !entry) throw new Error('Criatura indisponível neste encontro.');
    context = { campaignId, version: board.encounter.version };
    show({ id, data: entry.model, instance: entry });
  }
  const encounterCommand = (command) => request(`campaigns/${context.campaignId}/mesa`, { method: 'PATCH', key: createId(), data: { expectedVersion: context.version, command } });

  function reOpen() {
    if (!sheet) { sheetDialog.close(); return; }
    return sheet.instance ? openInstance(context.campaignId, sheet.instance.id) : show(sheet);
  }
  async function healthUpdate(command) {
    if (sheet.instance) {
      await encounterCommand(command.op === 'undo' ? { op: 'creature-undo', id: sheet.instance.id } : { op: 'creature-health', id: sheet.instance.id, health: command });
      await openInstance(context.campaignId, sheet.instance.id);
    } else if (user) show(await request(`threats/${sheet.id}/health`, { method: 'POST', data: { version: sheet.version, command } }));
    else {
      const before = sheet.data.hp;
      const last = sheet.history[0];
      if (command.op === 'undo' && (!last || last.op === 'undo' || last.version !== sheet.version)) throw new Error('A última alteração de Vida não pode ser desfeita.');
      const adjusted = command.op === 'damage' ? domain.adjustDamage([{ type: command.type, total: command.amount }], sheet.data.protection, null, command.confirmed) : null;
      const current = command.op === 'undo' ? last.before : domain.healthChange(before, adjusted ? { ...command, amount: adjusted.total } : command);
      const version = sheet.version + 1;
      const history = [{ op: command.op, before, after: current, at: Date.now(), version }, ...sheet.history].slice(0, 30);
      const record = { ...sheet, version, history, data: { ...sheet.data, hp: current } };
      updateLocal(record); show(record);
    }
    refresh();
  }
  function chooseHealth(op) {
    const hp = sheet.instance?.hp || sheet.data.hp;
    if (op === 'undo' || op === 'full') return form(op === 'undo' ? 'Desfazer última alteração' : 'Recuperação completa', `<p>Vida atual ${number(hp.current)} / ${number(hp.max)}.</p>`, () => healthUpdate({ op }), 'Confirmar');
    const fields = op === 'edit' ? host.field('max', 'Vida máxima', hp.max, 'number', { min: 1, max: domain.max, required: true }) + host.field('current', 'Vida atual', hp.current, 'number', { max: domain.max, required: true }) : host.field('amount', 'Quantidade', 1, 'number', { max: domain.max, required: true });
    const damage = op === 'damage' ? `<label class="field"><span>Tipo de dano</span><input class="text-input" name="type" list="creature-damage-types" value="generic"></label>${damageList()}<label class="checkline"><input type="checkbox" name="conditional">As condições de resistência se aplicam</label>` : '';
    form(op === 'damage' ? 'Receber dano' : op === 'heal' ? 'Recuperar vida' : op === 'edit' ? 'Editar vida' : 'Adicionar vida temporária', fields + damage, async (values) => {
      const command = { op, amount: amount(values.amount), max: amount(values.max), current: amount(values.current), type: values.type, confirmed: values.conditional === 'on' };
      if (op !== 'damage') return healthUpdate(command);
      const phase = sheet.data.phases[sheet.instance?.phase];
      const calculation = domain.adjustDamage([{ type: command.type, total: command.amount }], domain.phaseProtection(sheet.data, phase), currentCampaign()?.settings?.damageRules, command.confirmed);
      const part = calculation.breakdown[0];
      const after = domain.healthChange(hp, { op, amount: calculation.total });
      form('Confirmar aplicação de dano', `<dl class="calculation-lines"><div><dt>Dano bruto</dt><dd>${part.raw}</dd></div><div><dt>Imunidade</dt><dd>${part.immune ? 'Sim' : 'Ausente'}</dd></div><div><dt>Resistência aplicada</dt><dd>${part.resistance}</dd></div><div><dt>Multiplicador</dt><dd>×${number(part.multiplier)}</dd></div><div><dt>Dano final</dt><dd>${calculation.total}</dd></div><div><dt>Vida após dano</dt><dd>${after.current} / ${after.max}</dd></div></dl>${part.conditions.length ? `<p>Condições cadastradas: ${esc(part.conditions.join(' · '))}</p>` : ''}`, () => healthUpdate(command), 'Aplicar dano');
    }, op === 'damage' ? 'Conferir cálculo' : 'Aplicar');
  }

  async function rollRecord(value) {
    const [kind, key] = value.split(':');
    if (sheet.instance && kind === 'action') {
      form('Resolver ação da criatura', host.field('difficulty', 'Defesa ou dificuldade do alvo', '', 'number', { max: 999999, placeholder: 'Opcional' }), async (values) => {
        const updated = await encounterCommand({ op: 'creature-action', id: sheet.instance.id, key, difficulty: amount(values.difficulty) });
        context.version = updated.version;
        presentRoll(updated.result);
      }, 'Rolar ação');
      return;
    }
    let result;
    if (sheet.instance) result = await request(`campaigns/${context.campaignId}/threat-roll/${sheet.instance.id}`, { method: 'POST', data: { kind, key } });
    else if (user) result = await request(`threats/${sheet.id}/roll`, { method: 'POST', data: { kind, key } });
    else {
      const model = sheet.data;
      if (kind === 'attribute') result = rules.rollCheck(domain.attribute(model, key));
      if (kind === 'skill') result = domain.rollSkill(model, model.skills.find((entry) => entry.key === key));
      if (kind === 'presence') result = domain.rollDamage([{ type: model.presence.type, formula: model.presence.formula }]);
      if (kind === 'action') {
        const action = model.actions.find((item) => item.key === key);
        result = { action: action.name, test: action.test ? rules.rollFormula(action.test) : rules.rollCheck(action.pool ?? domain.attribute(model, action.attr), action.bonus), damage: domain.rollDamage(action.damage) };
      }
    }
    presentRoll(result);
  }
  function presentRoll(result) {
    if (!result) return;
    const rolls = result.test ? [result.test, result.damage].filter(Boolean) : [result];
    shell(result.action || 'Resultado da rolagem', rolls.map((roll) => `<p><b>${esc(roll.formula)}</b> · ${esc(roll.detail)} → <strong>${roll.total}</strong></p>${roll.components?.length ? `<ul>${roll.components.map((part) => `<li>${esc(domain.damageLabel(part.type))} · ${esc(part.detail)} → ${part.total}</li>`).join('')}</ul>` : ''}`).join('') + button('Voltar à ficha da ameaça', 'resume'));
  }

  function defaultRow(path) {
    if (path === 'skills') return { key: createId(), name: '', attr: 'AGI', training: 0, bonus: 0, penalty: 0 };
    if (path === 'movement') return { kind: 'ground', meters: 9 };
    if (path === 'phases') return { threshold: 50, attrs: {}, protection: {}, presence: domain.presence() };
    if (path === 'abilities') return { category: 'active', limit: 0 };
    if (path === 'actions') return { attr: 'AGI', damage: [{ type: 'corte', formula: '' }, { type: 'impacto', formula: '' }] };
    if (path.endsWith('.vulnerability')) return { multiplier: 2 };
    return {};
  }

  const handlers = {
    reload: () => refresh(),
    close: () => { if (session) saveDraft(); sheetDialog.close(); },
    'cancel-form': () => reOpen(),
    resume: () => reOpen(),
    view: async (id) => { const record = await getRecord(id); show(record); },
    edit: async (id) => begin(await getRecord(id)),
    new: () => begin(),
    'only-favorites': () => { filters.favorite = !filters.favorite; refresh(); },
    'editor-section': (key) => { if (Object.hasOwn(sections, key)) { session.section = key; renderEditorSection(); pending(); $('.dialog-body', sheetDialog).scrollTop = 0; } },
    'row-add': (path) => { const items = accessor(session.draft, path) || []; write(session.draft, path, [...items, defaultRow(path)]); renderEditorSection(); pending(); },
    'row-remove': (value) => { const [path, index] = value.split(':'); accessor(session.draft, path).splice(Number(index), 1); renderEditorSection(); pending(); },
    'attribute-step': (value) => { const [key, change] = value.split(':'); const record = session.draft.attrs[key]; record.base = Math.min(100, Math.max(0, record.base + Number(change))); const field = $(`[data-model-field="attrs.${key}.base"]`, sheetDialog); field.value = record.base; pending(); updatePreviews(); },
    'crop-accept': (path) => {
      const work = session.imageWork;
      if (work?.path !== path) return;
      const { image, thumb } = encodePhoto($('canvas', work.panel), path);
      write(session.draft, path, image);
      if (path === 'image') session.draft.thumb = thumb;
      renderEditorSection(); pending();
    },
    'image-remove': (path) => { write(session.draft, path, ''); if (path === 'image') session.draft.thumb = ''; renderEditorSection(); pending(); },
    'all-skills': () => { showSkills = !showSkills; show(sheet); },
    present: () => {
      const hero = $('.creature-hero', sheetDialog);
      if (!hero) return;
      const scene = document.createElement('dialog');
      scene.className = 'creature-stage';
      const image = $('.creature-image, .creature-mark', hero)?.cloneNode(true);
      const name = document.createElement('h2');
      name.textContent = $('h3', hero).textContent;
      const exit = document.createElement('button');
      exit.className = 'button'; exit.textContent = 'Fechar apresentação';
      exit.addEventListener('click', () => scene.close());
      if (image) scene.append(image);
      scene.append(name, exit);
      document.body.append(scene);
      scene.addEventListener('close', () => scene.remove(), { once: true });
      scene.showModal();
    },
    compact: () => sheetDialog.classList.toggle('compact'),
    fullscreen: () => document.fullscreenElement ? document.exitFullscreen() : sheetDialog.requestFullscreen(),
    health: chooseHealth,
    roll: rollRecord,
    duplicate: async (id) => {
      let record;
      if (user) record = await request(`threats/${id}/duplicate`, { method: 'POST', data: {} });
      else { record = structuredClone(await getRecord(id)); record.id = createId(); record.version = 1; record.data.name = `${record.data.name.slice(0, 110)} (cópia)`; record.history = []; updateLocal(record); }
      refresh(); show(record);
    },
    favorite: async (id) => {
      let record = await getRecord(id);
      record.data.favorite = !record.data.favorite;
      if (user) record = await request(`threats/${id}`, { method: 'PATCH', data: { version: record.version, data: record.data } });
      else { record.version++; updateLocal(record); }
      refresh();
    },
    archive: async (id) => {
      const record = await getRecord(id);
      form('Arquivar ameaça', `<p>Arquivar ${esc(record.data.name)} e remover seus vínculos da biblioteca?</p>`, async () => {
        if (user) await request(`threats/${id}`, { method: 'DELETE', data: { version: record.version } }); else updateLocal({ id, archived: true });
        sheetDialog.close(); refresh();
      }, 'Arquivar');
    },
    export: async (id) => {
      const record = await getRecord(id);
      const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, threat: record.data }, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `${domain.fold(record.data.name).replace(/[^a-z0-9]+/g, '-') || 'ameaca'}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    },
    import: () => form('Importar ameaça', '<label class="field"><span>Arquivo JSON</span><input name="importFile" type="file" accept="application/json,.json" required></label>', async (values) => {
      const file = values.importFile;
      if (!file?.size || file.size > 1600000) throw new Error('Use um JSON de até 1,6 MB.');
      const parsed = JSON.parse(await file.text());
      if (parsed.version !== 1 || !parsed.threat) throw new Error('Arquivo de ameaça não reconhecido.');
      begin(undefined, domain.normalize(parsed.threat, (value) => {
        if (value && (!safeImage(value).startsWith('data:') || value.length > 650000)) throw new Error('Imagem inválida no arquivo de ameaça.');
        return value || '';
      }));
    }, 'Revisar ameaça'),
    link: async (id) => {
      const { entries } = await request('campaigns');
      const options = entries.filter((item) => item.role === 'master' && !item.archived).map(({ id, name }) => [id, name]);
      if (!options.length) throw new Error('Crie uma campanha como mestre para vincular a ameaça.');
      form('Vincular ameaça à campanha', host.selectField('campaign', 'Campanha', options, options[0][0]), async ({ campaign }) => {
        await request(`campaigns/${campaign}/creatures`, { method: 'POST', data: { threatId: id } }); sheetDialog.close(); toast('Ameaça vinculada.');
      }, 'Vincular ameaça');
    },
    'link-existing': async () => {
      const { items } = await request('threats');
      const linked = new Set(currentCampaign().threats.map((item) => item.id));
      const options = items.filter((item) => !linked.has(item.id)).map((item) => [item.id, `${item.name} · VD ${item.vd}`]);
      if (!options.length) { shell('Vincular da biblioteca', '<p>Crie uma ameaça ou importe um modelo na biblioteca.</p>'); return; }
      form('Vincular da biblioteca', host.selectField('id', 'Ameaça', options, options[0][0]), async (values) => {
        await request(`campaigns/${context.campaignId}/creatures`, { method: 'POST', data: { threatId: values.id } }); sheetDialog.close(); refresh();
      }, 'Vincular ameaça');
    },
    unlink: (id) => form('Desvincular ameaça', '<p>O modelo permanece na biblioteca e as instâncias da sessão preservam sua ficha.</p>', async () => {
      await request(`campaigns/${context.campaignId}/creatures/${id}`, { method: 'DELETE', data: {} }); sheetDialog.close(); refresh();
    }, 'Desvincular'),
    'add-encounter': (id) => form('Adicionar criaturas ao encontro', host.field('quantity', 'Quantidade de instâncias', 1, 'number', { min: 1, max: 10, required: true }), async (values) => {
      const board = await request(`campaigns/${context.campaignId}/mesa`);
      context.version = board.encounter.version;
      await encounterCommand({ op: 'add-threat', id, quantity: Number(values.quantity) });
      sheetDialog.close(); toast('Instâncias adicionadas.'); refresh();
    }, 'Adicionar ao encontro'),
    'instance-phase': async (value) => { await encounterCommand({ op: 'creature-phase', id: sheet.instance.id, phase: Number(value) }); await reOpen(); },
    'instance-ability': (key) => {
      const ability = sheet.data.abilities.find((item) => item.key === key);
      form(ability.name, `<p>Custo ${ability.cost} · Recarga ${ability.recharge}</p>${ability.condition ? `<label class="checkline"><input type="checkbox" name="confirmed" required>${esc(ability.condition)}</label>` : ''}`, async (values) => {
        await encounterCommand({ op: 'creature-ability', id: sheet.instance.id, key, confirmed: values.confirmed === 'on' }); await reOpen();
      }, 'Ativar habilidade');
    },
    reveal: (id) => form('Revelar criatura', ['image', 'name', 'description', 'type', 'size', 'element', 'appearance'].map((key, index) => `<label class="checkline"><input type="checkbox" name="field-${key}" ${index === 0 ? 'checked' : ''}>${['Imagem', 'Nome', 'Descrição', 'Tipo', 'Tamanho', 'Elemento', 'Aparência'][index]}</label>`).join(''), async (values) => {
      const fields = Object.keys(values).filter((key) => key.startsWith('field-')).map((key) => key.slice(6));
      await request(`campaigns/${context.campaignId}/revelations`, { method: 'POST', data: { id, fields } });
      toast('Revelação enviada à mesa.'); refresh(); reOpen();
    }, 'Revelar criatura'),
    'hide-reveal': async (id) => { await request(`campaigns/${context.campaignId}/revelations/${id}`, { method: 'DELETE', data: {} }); refresh(); },
    'presence-start': (mode) => form(mode === 'apply' ? 'Aplicar presença perturbadora' : 'Solicitar teste de presença', `<p>${mode === 'apply' ? 'Cada jogador recebe sua solicitação privada e pode autorizar o teste e seus efeitos.' : 'Os agentes elegíveis recebem somente o teste, sem aplicação de efeitos.'}</p>`, async () => {
      const result = await request(`campaigns/${context.campaignId}/presence-threat`, { method: 'POST', data: { instanceId: sheet.instance.id, requestOnly: mode === 'request' } });
      const pending = result.items.filter((item) => item.state === 'pending').length;
      const immune = result.items.filter((item) => item.state === 'immune').length;
      toast(`${pending} aguardando · ${immune} imunes`); refresh(); reOpen();
    }, 'Enviar solicitações'),
    answer: (id) => form('Responder à presença perturbadora', '<p>Ao aceitar, a mesa rola seu teste e registra os efeitos configurados para sucesso ou falha. Você também pode recusar.</p><label class="field"><span>Resposta</span><select name="answer"><option value="accept">Aceitar o teste e seus efeitos</option><option value="decline">Recusar</option></select></label>', async (values) => {
      const response = await request(`campaigns/${context.campaignId}/presence-answer/${id}`, { method: 'POST', data: { accept: values.answer === 'accept', decline: values.answer === 'decline' } });
      const result = response.result;
      shell('Resultado do teste', result ? `<p>${esc(result.skill)} · ${result.test.total} contra DT ${result.dt} · ${result.passed ? 'Sucesso' : 'Falha'}</p><p>${result.damage ? `Dano ${result.damage}` : 'Sem dano'}</p>${result.note ? `<p>${esc(result.note)}</p>` : ''}` : '<p>Resposta registrada.</p>'); refresh();
    }, 'Confirmar resposta'),
  };

  document.addEventListener('click', async (event) => {
    const item = event.target.closest('[data-bestiary]');
    if (!item || !Object.hasOwn(handlers, item.dataset.bestiary) || item.disabled) return;
    event.preventDefault();
    if (!sheetDialog.contains(item)) {
      context = { campaignId: item.closest('[data-bestiary-campaign]')?.dataset.bestiaryCampaign };
      sheet = undefined;
      user = window.LimiarPlatform?.user;
    }
    const action = item.dataset.bestiary;
    try {
      const operation = handlers[action](item.dataset.value);
      if (operation?.then) { item.disabled = true; await operation; }
    } catch (error) { toast(error.message, true); }
    finally { if (item.isConnected) item.disabled = false; }
  });
  sheetDialog.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!formAction || event.target.dataset.busy) return;
    const current = event.target;
    const submit = $('button[type="submit"]', current);
    current.dataset.busy = 'true'; if (submit) submit.disabled = true;
    try { await formAction(Object.fromEntries(new FormData(current))); }
    catch (error) {
      const target = $('.creature-editor-footer .form-error', current) || $('.form-error:last-of-type', current);
      if (target && submit && error.data?.code === 'TABLE_UNAVAILABLE') window.LimiarApi.tableFailure(target, submit, () => sheetDialog.close());
      else if (target) target.textContent = error.message;
      else toast(error.message, true);
    }
    finally { delete current.dataset.busy; if (submit) submit.disabled = false; }
  });
  document.addEventListener('input', (event) => {
    const node = event.target;
    if (node.dataset.creatureFilter) { filters[node.dataset.creatureFilter] = node.value; updateCards(); return; }
    if (!session || !sheetDialog.contains(node)) return;
    if (node.dataset.cropParam) { drawCrop(); return; }
    const path = node.dataset.modelField;
    const richField = node.closest('.rich-input')?.closest('[data-rich]');
    if (path) {
      const value = node.type === 'checkbox' ? node.checked : node.type === 'number' || path === 'size' ? node.value === '' && node.hasAttribute('data-nullable') ? null : Number(node.value) : node.value;
      write(session.draft, path, value);
    } else if (richField) write(session.draft, richField.dataset.rich, rules.rituals.rich(node.innerHTML));
    else if (node.dataset.secondary) session.draft.secondary = node.checked ? [...session.draft.secondary, node.dataset.secondary] : session.draft.secondary.filter((key) => key !== node.dataset.secondary);
    else return;
    pending(); updatePreviews();
  });
  sheetDialog.addEventListener('change', ({ target }) => { if (target.dataset.creatureFile) loadPhoto(target); });
  sheetDialog.addEventListener('cancel', () => { if (session) saveDraft(); });
  sheetDialog.addEventListener('close', () => {
    if (sheetDialog.open) return;
    clearTimeout(draftTimer);
    session?.imageWork?.bitmap.close(); session = undefined; sheet = undefined; formAction = undefined; sheetDialog.replaceChildren();
  });
  window.addEventListener('pagehide', () => { if (session && sheetDialog.open) saveDraft(); });
  function revoke(id) {
    if (context?.campaignId === id) { if (sheetDialog.open) sheetDialog.close(); sheetDialog.replaceChildren(); sheet = session = undefined; }
  }
  window.addEventListener('limiar-account', () => {
    libraryRevision++;
    library = []; sheet = session = undefined;
    if (sheetDialog.open) sheetDialog.close();
    sheetDialog.replaceChildren();
    if (libraryRoot && $('[data-creature-grid]', libraryRoot)) renderLibrary(libraryRoot, window.LimiarPlatform?.user);
  });
  window.LimiarBestiario = { renderLibrary, campaignMarkup, tableMarkup, revoke, openInstance };
})();
