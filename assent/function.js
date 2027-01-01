(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const rules = window.LimiarRules;
  const classes = window.LimiarClasses;
  const attackRules = window.LimiarAtaques;
  const { motor, rituals } = rules;
  const catalog = window.LimiarFichaEditor;
  const origins = rules.origins;
  const originUI = window.LimiarOrigensUI;
  const originSheet = window.LimiarOrigemFicha;
  const panels = window.LimiarPaineis;
  const apiClient = window.LimiarApi;
  const storageKey = 'limiar-rpg-v1';
  const exampleId = 'ficha-de-exemplo';
  const portrait = new URL('retrato.jpg', document.currentScript.src).href;
  const icons = {
    book: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14"/>',
    compare: '<path d="M3 7h17l-4-4m5 14H4l4 4"/>',
    sort: '<path d="M7 4v16m-4-4 4 4 4-4M17 20V4m-4 4 4-4 4 4"/>',
    pin: '<path d="m14 3 7 7-3 1-4 4-1 5-9-9 5-1 4-4zM8 16l-5 5"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
    sigil: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z"/><path d="M5.5 12s2.6-4 6.5-4 6.5 4 6.5 4-2.6 4-6.5 4-6.5-4-6.5-4Z"/><circle cx="12" cy="12" r="1.6"/>',
    die: '<path d="m12 2 8.7 5v10L12 22l-8.7-5V7z"/><path d="m12 2 5 15H7L12 2ZM3.3 7 17 17l3.7-10M3.3 17 7 17l5 5 5-5h3.7M20.7 7 7 17 3.3 7"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
    triangle: '<path d="M10.3 4 2.5 18a1.8 1.8 0 0 0 1.6 2.6h15.8a1.8 1.8 0 0 0 1.6-2.6L13.7 4a2 2 0 0 0-3.4 0ZM12 9v4m0 4h.01"/>',
    minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    'chevron-right': '<path d="m9 6 6 6-6 6"/>', 'chevron-left': '<path d="m15 6-6 6 6 6"/>',
    'chevrons-left': '<path d="m11 6-6 6 6 6m8-12-6 6 6 6"/>', 'chevrons-right': '<path d="m5 6 6 6-6 6m8-12 6 6-6 6"/>',
    'arrow-up-right': '<path d="M7 17 17 7M7 7h10v10"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18h1.4a1.8 1.8 0 0 0 1.3-3 1.7 1.7 0 0 1 1.3-2.9h1.8A3.2 3.2 0 0 0 21 12a9 9 0 0 0-9-9Z"/><path d="M7.5 12h.01m2-4h.01m4.5-1h.01m3.5 3h.01" stroke-width="2.5"/>',
    share: '<path d="M12 16V3m-4 4 4-4 4 4M5 11H4v9h16v-9h-1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m10 2-.6 2.4-2 .9-2.1-1.2-2 2 1.2 2.1-.9 2L1 11v2l2.6.8.9 2-1.2 2.1 2 2 2.1-1.2 2 .9.6 2.4h4l.6-2.4 2-.9 2.1 1.2 2-2-1.2-2.1.9-2L23 13v-2l-2.6-.8-.9-2 1.2-2.1-2-2-2.1 1.2-2-.9L14 2h-4Z"/>',
    contact: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M6 16a3 3 0 0 1 6 0m3-6h3m-3 4h3"/>',
    pencil: '<path d="m14 5 5 5M4 20l4.5-1 11-11A2.1 2.1 0 0 0 16.5 5l-11 11L4 20Z"/>',
    pentagon: '<path d="m12 3 9 6.5-3.5 10.5h-11L3 9.5 12 3Z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    crosshair: '<circle cx="12" cy="12" r="8"/><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/>',
    activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    trend: '<path d="m3 17 6-6 4 4 8-9m-6 0h6v6"/>',
    shield: '<path d="m12 2 8 4v6c0 4.5-4.5 8-8 10-3.5-2-8-5.5-8-10V6l8-4Z"/>',
    list: '<path d="m3 7 1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2M10 7h11m-11 6h11m-11 6h11"/>',
    filter: '<path d="M3 6h18M6 12h12m-9 6h6"/>',
    swords: '<path d="m3 3 6 2 9 9m-6 4 6-6m-3 4 5 5m-2-2-2 2m3-7 2-2M21 3l-6 2-4 4M9 12l-3 3m-1-2 6 6m-3-3-5 5"/>',
    spark: '<path d="M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
    eye: '<path d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
    bag: '<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V4h6v3M5 13h14m-9 0v3h4v-3"/>',
    document: '<path d="M6 3h8l4 4v14H6V3Zm8 0v5h4M9 12h6m-6 4h6"/>',
    history: '<path d="M3 12a9 9 0 1 1 2.4 6.1M3 5v7h7m2-5v5l3 2"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5-8 8-2-2-3 3"/>',
    heart: '<path d="M20.8 8.5c0 5.1-8.8 10.6-8.8 10.6S3.2 13.6 3.2 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.8 1.5Z"/>',
    bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>',
    undo: '<path d="m8 5-5 5 5 5M3 10h11a6 6 0 0 1 0 12"/>',
    redo: '<path d="m16 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12"/>',
  };

  const mechanics = window.LimiarMecanicas;
  const { attributes: abilities, skills } = mechanics;

  const tabs = {
    combate: ['Combate', 'swords'], habilidades: ['Habilidades', 'spark'], rituais: ['Rituais', 'eye'], inventario: ['Inventário', 'bag'], descricao: ['Descrição', 'document'],
  };
  const resourceTypes = { hp: ['Vida', 'heart'], determination: ['Determinação', 'bolt'] };
  const freeFields = { protection: 'Proteção', resistances: 'Resistências', proficiencies: 'Proficiências' };
  const accents = { violeta: ['Violeta', '#b091fa', '176, 145, 250'], ciano: ['Ciano', '#71cce3', '113, 204, 227'], rosa: ['Rosa', '#f192bc', '241, 146, 188'], verde: ['Verde', '#8cdab1', '140, 218, 177'] };
  const entries = {
    attacks: { one: 'arma', many: 'Armas e ataques', icon: 'swords' },
    abilities: { one: 'habilidade', many: 'Habilidades', icon: 'spark' },
    rituals: { one: 'ritual', many: 'Rituais', icon: 'eye' },
    inventory: { one: 'item', many: 'Inventário', icon: 'bag', fields: [['category', 'Categoria', 'roman'], ['weight', 'Carga por unidade', 'weight'], ['quantity', 'Quantidade cadastrada', 'quantity'], ['consumable', 'Uso do item', 'consumable'], ['carryBonus', 'Modificador de carga quando equipado', 'carry'], ['modifier', 'Bônus de testes quando equipado', 'signed'], ['attribute', 'Atributo do bônus', 'attribute'], ['defense', 'Bônus de Defesa quando equipado', 'signed'], ['restoreHp', 'Vida que recupera', 'number'], ['restorePd', 'Determinação que recupera', 'number'], ['notes', 'Anotações', 'textarea']] },
    threats: { one: 'ameaça', many: 'Ameaças', icon: 'triangle', fields: [['danger', 'Nível de perigo'], ['notes', 'Descrição', 'textarea']] },
  };

  const makeId = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const embedded = window.parent !== window && new URLSearchParams(location.search).get('editor') === 'conta';
  let portal;
  function portalData(agent) {
    return { ...agent, resources: rules.resourceValues(agent) };
  }
  if (embedded) document.documentElement.dataset.portal = 'true';
  let storageVersion;
  const storage = readStorage();
  const state = storage;
  // Preservar credenciais de mesas locais sem reabrir conexões na inicialização.
  const pausedSessions = state.liveSessions;
  state.liveSessions = {};
  let character = state.characters.find((agent) => agent.id === state.active) || state.characters[0];
  let page = 'sheet';
  let tab = 'combate';
  let mobileColumn = 'character';
  let showTrainedOnly = false;
  let showFavoriteSkills = false;
  let inventoryFilter = { search: '', category: '', favorite: false };
  // Manter a ordem de apresentação separada da ordem dos modificadores.
  const inventoryViewKey = () => 'limiar-vista:' + JSON.stringify([portal?.owner || panelOwner, character.id]);
  function inventoryView() {
    try {
      const data = JSON.parse(localStorage.getItem(inventoryViewKey()));
      if (data && Array.isArray(data.order) && Array.isArray(data.images)) return data;
    } catch { /* Preferências locais indisponíveis. */ }
    return { order: [], images: [], grid: false };
  }
  function saveView(data) {
    try { localStorage.setItem(inventoryViewKey(), JSON.stringify(data)); }
    catch { toast('Sem espaço para salvar a preferência neste navegador.', true); }
    renderInventory();
  }
  function moveCard(from, to) {
    if (!from || !to || from === to || from.parentElement !== to.parentElement) return;
    const items = Array.from(from.parentElement.querySelectorAll('[data-inventory-tag]'));
    const target = items.indexOf(to);
    if (target < 0) return;
    items.splice(items.indexOf(from), 1);
    items.splice(target, 0, from);
    const view = inventoryView();
    const tags = items.map(item => item.dataset.inventoryTag);
    view.order = [...tags, ...view.order.filter(tag => !tags.includes(tag))].slice(0, 400);
    saveView(view);
  }
  let inventoryOpen;
  let panelOwner = 'local';
  let panelPrefs = panels.preferences(panelOwner);
  let historyTimer;
  let recentLimit = 30;
  let recentContext;
  let skillRefreshPending = false;
  let closeWizard;
  let saveTimer;
  let dialogReturnFocus;
  let diceInput = '';
  const syncing = new Map();
  let stopPlayerSocket;
  let stopMasterSocket;
  let masterView;
  const dialog = $('#dialog');
  const editorHost = { dialog, esc: escapeHtml, icon, field, select: selectField, openDialog, button: makeButton, makeId,
    nativeDice: () => !!portal?.roll,
    owner: () => portal?.owner || panelOwner, pointsLabel: () => character.pointsLabel || 'PD' };
  const tabScroll = new Map();
  const originActions = originUI.actions({...editorHost,agent:()=>character,edit:editOrigin,openForm,confirm:confirmAction,
    change:resourceChange,recordRoll,roll:rollInTable,locked:skillLocked,myTurn:()=>{
      const session=state.liveSessions[character.id], turn=session?.encounter?.state;
      return turn?.status !== 'active' || !turn.participants.some(p=>p.id===session.id) || turn.activeId===session.id;
    }});
  const strikeSubmissions = new WeakMap();
  const guide = window.LimiarGuia.create({ agent: () => character, nex: rules.effectiveNex, esc: escapeHtml, icon,
    save: () => { grantFinalRitual(character); return saveNow(); } });
  const strikes = window.LimiarAtaquesUI.create({ ...editorHost, agent: () => character, save: saveNow, cleanImage: attackImage,
    confirm: confirmAction, execute: executeStrike, toast, results: strikeResults, showResult: showStrike });

  function icon(name, extra = '') {
    return `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name] || ''}</svg>`;
  }

  function escapeHtml(value = '') {
    return String(value).replace(/[&<>"']/g, (match) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[match]);
  }

  function asText(value, limit = 4000) { return typeof value === 'string' ? value.slice(0, limit) : ''; }

  function int(value, fallback, min, max) {
    const parsed = Number(value);
    return value != null && value !== '' && Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.trunc(parsed))) : fallback;
  }

  function imageSource(value) {
    return typeof value === 'string' && value.length < 3500000 && /^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/]+=*$/i.test(value) ? value : portrait;
  }

  function initialAgent() {
    return {
      id: exampleId,
      identity: { name: 'Ficha de exemplo', player: '', origin: '', class: 'Ocultista', avatar: '' },
      attributes: Object.fromEntries(Object.keys(abilities).map((key) => [key, 1])),
      progress: { level: 1, m: 9, q: 6 },
      classChoices: {},
      bonuses: { hp: 0, determination: 0 }, resourceRules: {}, resourceEvents: [], resourceArchive: [],
      defense: { equipment: 0, others: 0 },
      skills: Object.fromEntries(skills.map(({ key }) => [key, { training: 0, others: 0 }])),
      text: { protection: '', resistances: '', proficiencies: '' },
      campaignId: '', description: '', appearance: '', notes: '',
      attacks: [], combatAttacks: [], abilities: [], rituals: [], inventory: [], loadAdjustment: 0, loadPenalty: 2, accent: 'violeta',
    };
  }

  // Vida, Determinação, NEX e limite por turno seguem as regras da classe e do nível.
  function freshExample() {
    return normalizeAgent(initialAgent());
  }

  function normalizeEntries(raw, type) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 200).filter((item) => item && asText(item.name)).map((item) => {
      if (type === 'attacks') {
        const candidate = { ...item, id: asText(item.id, 100) || makeId(), photo: imageSource(item.photo) === portrait ? '' : item.photo };
        try { return mechanics.weapon(candidate, rules.parseDice, { strict: false }); }
        catch { delete candidate.components; return mechanics.weapon(candidate, rules.parseDice, { strict: false }); }
      }
      const normalized = { id: asText(item.id, 100) || makeId(), name: asText(item.name, 120) };
      if (type === 'threats' && item.hp && item.attrs) {
        try { return { ...window.LimiarAmeacas.normalize(item), ...normalized, version: int(item.version, 1, 1, Number.MAX_SAFE_INTEGER), history: Array.isArray(item.history) ? item.history.slice(0, 30) : [], thumb: item.thumb || '' }; }
        catch { return { ...item, ...normalized }; }
      }
      if (type === 'abilities') return motor.ability({ ...item, ...normalized }, rituals.rich, rituals.fromPlain);
      if (type === 'rituals') return rituals.normalize({ ...item, ...normalized }, rules.parseDice);
      if (type === 'inventory') return motor.inventoryItem({ ...item, ...normalized }, item.schema !== 2);
      for (const [key, , kind] of entries[type].fields) {
        normalized[key] = kind === 'quantity' ? int(item[key], 1, 1, 999) :
          kind === 'number' ? int(item[key], 0, 0, 999) : kind === 'signed' ? int(item[key], 0, -30, 30) : kind === 'carry' ? int(item[key], 0, -99, 999) : asText(item[key], kind === 'textarea' ? 4000 : 120);
      }
      if (type === 'inventory') normalized.favorite = item.favorite === true;
      return normalized;
    });
  }

  function attackImage(value) { return imageSource(value) === portrait ? '' : value; }

  function normalizeAgent(raw = {}) {
    const base = initialAgent();
    base.id = asText(raw.id, 100) || base.id;
    for (const key of ['name', 'player', 'origin', 'class']) {
      if (typeof raw.identity?.[key] === 'string') base.identity[key] = asText(raw.identity[key], 120);
    }
    base.identity.name ||= 'Agente sem nome';
    base.classChoices = classes.normalizeChoices(raw.classChoices);
    if (['sangue','morte','energia','conhecimento'].includes(raw.affinity)) base.affinity = raw.affinity;
    base.identity.age = asText(raw.identity?.age, 40);
    const normalizedImage = imageSource(raw.identity?.avatar);
    base.identity.avatar = normalizedImage === portrait ? '' : normalizedImage;
    for (const attr of Object.keys(abilities)) base.attributes[attr] = int(raw.attributes?.[attr], base.attributes[attr], 0, 99);
    for (const key of Object.keys(base.progress)) base.progress[key] = int(raw.progress?.[key], base.progress[key], 0, key === 'nex' ? 100 : 999);
    if (Number.isInteger(raw.progress?.nex)) base.progress.nex = raw.progress.nex;
    if (Number.isInteger(raw.progress?.pd)) base.progress.pd = raw.progress.pd;
    for (const key of Object.keys(base.defense)) base.defense[key] = int(raw.defense?.[key], 0, -99, 99);
    for (const skill of skills) {
      base.skills[skill.key] = {
        training: int(raw.skills?.[skill.key]?.training, skill.training, 0, 99),
        others: int(raw.skills?.[skill.key]?.others, skill.others, -99, 99),
        ...(Number.isInteger(raw.skills?.[skill.key]?.manualTraining) ? { manualTraining: int(raw.skills[skill.key].manualTraining, 0, 0, 99), manualSource: asText(raw.skills[skill.key].manualSource, 80) } : {}),
      };
    }
    for (const key of Object.keys(base.text)) if (typeof raw.text?.[key] === 'string') base.text[key] = asText(raw.text[key]);
    for (const key of ['attacks', 'abilities', 'rituals', 'inventory']) base[key] = normalizeEntries(raw[key], key);
    base.combatAttacks = attackRules.normalizeList(raw.combatAttacks, base.attacks, attackImage);
    mergeResourceSheet(base, rules.normalizeResourceSheet({ ...raw, identity: base.identity, skills: base.skills, attributes: base.attributes, progress: base.progress, abilities: base.abilities, inventory: base.inventory }));
    for (const key of ['description', 'appearance', 'notes', 'personality']) base[key] = asText(raw[key], embedded && key === 'notes' ? 20000 : 4000);
    if (embedded) {
      base.publicNotes = asText(raw.publicNotes, 4000);
      for (const key of ['resourceEvents', 'resourceArchive']) {
        base[key] = Array.isArray(raw[key]) ? raw[key].filter(validResourceEvent).slice(-120) : [];
      }
    }
    base.skillFavorites = Array.isArray(raw.skillFavorites) ? raw.skillFavorites.filter((key) => skills.some((skill) => skill.key === key)) : [];
    if (typeof raw.campaignId === 'string') base.campaignId = asText(raw.campaignId, 100);
    base.loadAdjustment = mechanics.loadAdjustment({ ...raw, attributes: base.attributes });
    base.loadPenalty = int(raw.loadPenalty, base.loadPenalty, 0, 99);
    if (Object.hasOwn(accents, raw.accent)) base.accent = raw.accent;
    return base;
  }

  function mergeResourceSheet(agent, sheet) {
    Object.assign(agent.identity, sheet.identity);
    agent.attributes = sheet.attributes;
    for (const key of ['attributeAdjustments', 'effectSources', 'dtBonus', 'graphScale', 'pointsLabel']) agent[key] = sheet[key];
    Object.assign(agent.progress, sheet.progress);
    agent.bonuses = sheet.bonuses;
    agent.resourceRules = sheet.resourceRules;
    agent.resources = sheet.resources;
    agent.combat = sheet.combat;
    agent.hpMax = sheet.hpMax;
    agent.progression = sheet.progression;
    agent.damageProfile = sheet.damageProfile;
    if (agent.trainingPlan && !sheet.trainingPlan) agent.skills = Object.fromEntries(Object.entries(agent.skills).map(([key, { training, others }]) => [key, { training, others }]));
    agent.trainingPlan = sheet.trainingPlan;
    agent.skills = mechanics.skillTraining(agent.skills, agent.identity.class, rules.trainingIntellect(agent), agent.trainingPlan);
  }

  function legacySignature(value) {
    let hash = 2166136261;
    for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return hash >>> 0;
  }

  function readStorage() {
    let saved;
    try {
      const raw = embedded ? null : localStorage.getItem(storageKey);
      saved = JSON.parse(raw);
      storageVersion = raw;
    } catch { saved = null; }
    let migratedExample = false;
    const characters = Array.isArray(saved?.characters) ? saved.characters.filter(Boolean).map((raw) => {
      const { name, player, origin } = raw.identity || {};
      if (legacySignature([raw.id, name, player, origin].join('|')) !== 463234142) return normalizeAgent(raw);
      migratedExample = true;
      return normalizeAgent({ ...raw, identity: { ...raw.identity, name: 'Ficha de exemplo', player: '', origin: '' } });
    }) : [];
    for (const agent of characters) {
      const old = saved.characters.find((item) => item?.id === agent.id);
      agent.resourceEvents = Array.isArray(old?.resourceEvents) ? old.resourceEvents.filter(validResourceEvent).slice(-120) : [];
      agent.resourceArchive = Array.isArray(old?.resourceArchive) ? old.resourceArchive.filter(validResourceEvent).slice(-120) : [];
    }
    return {
      characters: characters.length ? characters : [freshExample()], active: saved?.active || exampleId,
      campaigns: Array.isArray(saved?.campaigns) ? saved.campaigns.filter((item) => item && asText(item.name)).map((item) => ({ id: asText(item.id, 100) || makeId(), name: asText(item.name, 120), notes: asText(item.notes) })) : [],
      zoom: int(saved?.zoom, 100, 60, 120), threats: normalizeEntries(saved?.threats, 'threats'),
      history: panels.retain((Array.isArray(saved?.history) ? saved.history : []).filter(item => item && Number.isFinite(item.total)).map(item => ({
        ...item, owner: item.owner || 'local', visualId: item.visualId || makeId(), at: Number.isFinite(item.at) ? item.at : Date.now(),
      }))),
      profile: migratedExample && legacySignature(saved?.profile || '') === 2336314118 ? '' : asText(saved?.profile, 80),
      legacyArchive: saved?.legacyArchive || { homebrew: saved?.homebrew || [], rank: saved?.rank || '', rankNotes: saved?.rankNotes || '' },
      layout: saved?.layout || {},
      diceFavorites: Array.isArray(saved?.diceFavorites) ? saved.diceFavorites.filter((item) => typeof item === 'string').slice(0, 12) : [],
      preferences: { compact: false, animations: true, sound: false, columns: 'balanced', ...saved?.preferences },
      liveSessions: saved?.liveSessions && typeof saved.liveSessions === 'object' ? saved.liveSessions : {},
    };
  }

  function validResourceEvent(event) {
    return event && typeof event.id === 'string' && typeof event.at === 'string' && Array.isArray(event.affected) &&
      [event.before, event.after].every((snapshot) => snapshot?.identity && snapshot.attributes && snapshot.progress && snapshot.resources?.hp && snapshot.resources?.determination && snapshot.bonuses);
  }

  function scheduleSave() {
    if (embedded) { saveNow(); return; }
    clearTimeout(saveTimer);
    $('#save-status').innerHTML = `${icon('history')} Salvando alterações…`;
    saveTimer = setTimeout(saveNow, 500);
  }

  function writeLocal(value) {
    // Uma aba antiga não deve recriar uma ficha já removida nem sobrescrever outra versão.
    const serialized = JSON.stringify(value);
    if (storageVersion === undefined || localStorage.getItem(storageKey) !== storageVersion) {
      throw new Error('As fichas locais mudaram ou estão ilegíveis. Exporte suas edições e recarregue a página.');
    }
    localStorage.setItem(storageKey, serialized);
    storageVersion = serialized;
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (embedded) {
      if (portal && character.cloud) portal.change(portalData(character));
      return true;
    }
    try {
      const local = state.characters.filter((agent) => !agent.cloud);
      const sessions = Object.fromEntries(Object.entries(state.liveSessions).filter(([, item]) => !item.platform));
      writeLocal({ ...state, characters: local, liveSessions: { ...pausedSessions, ...sessions } });
      const pending = state.liveSessions[character.id]?.queue.length;
      if (pending) $('#save-status').textContent = `${pending} ${pending === 1 ? 'alteração' : 'alterações'} aguardando a mesa`;
      else if (character.cloud) window.LimiarPlatform?.saveAgent(character);
      else $('#save-status').innerHTML = `${icon('check-circle')} Salvo neste dispositivo`;
      return true;
    } catch (error) {
      $('#save-status').textContent = error.name === 'Error' ? error.message : 'O navegador não conseguiu salvar os dados locais.';
      return false;
    }
  }

  function syncZoom() {
    $('#sheet').style.setProperty('--sheet-zoom', state.zoom / 100);
    $('#zoom-label').textContent = `${state.zoom}%`;
    $('[data-action="zoom"][data-value="-10"]').disabled = state.zoom <= 60;
    $('[data-action="zoom"][data-value="10"]').disabled = state.zoom >= 120;
    updateMobile();
  }

  function syncAccent() {
    const [, color, rgb] = accents[character.accent];
    document.documentElement.style.setProperty('--accent', color);
    document.documentElement.style.setProperty('--accent-rgb', rgb);
    window.LimiarPersonalizacao?.refresh();
    drawGraph();
  }

  function toast(message, error = false) {
    const element = document.createElement('div');
    element.className = `toast${error ? ' error' : ''}`;
    element.innerHTML = `${icon(error ? 'triangle' : 'check-circle')}<span>${escapeHtml(message)}</span>`;
    $('#toasts').append(element);
    setTimeout(() => element.remove(), 3500);
  }

  function campaignFor(agent = character) {
    return state.campaigns.find((campaign) => campaign.id === agent.campaignId);
  }

  function renderIdentity() {
    const { identity } = character;
    const reset = $('#reset-example');
    if (reset) reset.hidden = character.cloud || character.id !== exampleId;
    $('#character-title').textContent = identity.name;
    $('#campaign-name').textContent = portal?.campaign || campaignFor()?.name || 'Vincular campanha';
    $('#account-avatar').textContent = Array.from((window.LimiarPlatform?.user?.name || state.profile).trim() || 'L')[0].toUpperCase();
    document.title = `${identity.name} — Limiar`;
    $('#sheet').dataset.job = identity.class?.toLowerCase() || '';
    $('#identity-content').innerHTML = `<div class="identity-body">
      <div class="identity-profile"><button type="button" class="portrait" data-action="gallery" aria-label="Alterar retrato"><img src="${imageSource(identity.avatar)}" alt="Retrato de ${escapeHtml(identity.name)}"><span>${icon('image')}</span></button>
      <div><strong class="identity-name">${escapeHtml(identity.name)}</strong><span class="identity-class">${icon('spark')}${escapeHtml(identity.class || 'Sem classe')}</span></div></div>
      <dl class="identity-meta"><div><dt>Origem</dt><dd><button type="button" class="origin-link" data-action="origin-library" aria-label="Biblioteca de origens">${escapeHtml(identity.origin || 'Escolher origem')} ${icon('book')}</button></dd></div><div><dt>Jogador</dt><dd>${escapeHtml(identity.player || '—')}</dd></div></dl>
      ${portal?.campaign || campaignFor()?.name ? `<small class="identity-campaign">${icon('map')} ${escapeHtml(portal?.campaign || campaignFor().name)}</small>` : ''}
    </div>`;
  }

  const chartPoints = [['AGI', .5, .193], ['FOR', .801, .456], ['INT', .688, .861], ['PRE', .312, .861], ['VIG', .199, .456]];
  let chartLast;
  let chartFrame;

  function renderAttributes() {
    function composition(key) {
      const { base, manual, penalty, lines, total } = motor.attribute(character, key);
      return escapeHtml([abilities[key], 'base ' + base, 'ajuste ' + manual, 'penalidade ' + penalty,
        ...lines.map(line => line.group + ' ' + line.value), 'final ' + total].join(' · '));
    }
    const values = motor.attributes(character);
    const highest = Math.max(...Object.values(values));
    $('#attributes-content').innerHTML = `<div class="attribute-chart"><canvas aria-hidden="true"></canvas>${chartPoints.map(([key, x, y]) => `<button type="button" class="attribute-button${values[key] === highest ? ' strong' : ''}" data-modified="${values[key] !== character.attributes[key]}" style="left:${x * 100}%;top:${y * 100}%" data-action="roll-attribute" data-value="${key}" aria-label="Rolar ${abilities[key]}, valor ${values[key]}" title="${composition(key)}"><b>${values[key]}</b><span class="attribute-label">${key}</span></button>`).join('')}</div><div class="attribute-scale"><small>Escala ${character.graphScale ? `fixa · ${character.graphScale}` : `dinâmica · ${Math.max(5, highest)}`}</small>${makeButton('Detalhar atributos', 'attributes-inspect', '', 'info')}</div>`;
    drawGraph();
  }

  function drawGraph() {
    cancelAnimationFrame(chartFrame);
    const canvas = $('.attribute-chart canvas');
    if (!canvas?.clientWidth) return;
    const appearance = window.LimiarPersonalizacao?.graph();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, appearance?.performance ? 1 : 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.scale(ratio, ratio);
    const center = [width * .5, height * .565];
    const points = chartPoints.map(([, x, y]) => [width * x, height * y]);
    const [, , rgb] = accents[character.accent];
    const projected = ([x, y], scale) => [center[0] + (x - center[0]) * scale, center[1] + (y - center[1]) * scale];
    const final = motor.attributes(character);
    const limit = character.graphScale || Math.max(5, ...Object.values(final));
    const values = chartPoints.map(([key]) => Math.min(1, final[key] / limit));
    const before = chartLast?.id === character.id ? chartLast.values : values;
    const animate = (!appearance || appearance.animate && appearance.motion) && !matchMedia('(prefers-reduced-motion: reduce)').matches && values.some((value, i) => value !== before[i]);
    const started = performance.now();
    function polygon(coords) {
      context.beginPath();
      context.moveTo(...coords[0]);
      for (const point of coords.slice(1)) context.lineTo(...point);
      context.closePath();
    }
    function frame(now) {
      const time = animate ? Math.min(1, (now - started) * (appearance?.speed ?? 100) / 35000) : 1;
      const eased = 1 - (1 - time) ** 3;
      const shown = values.map((value, i) => before[i] + (value - before[i]) * eased);
      chartLast = { id: character.id, values: shown };
      context.clearRect(0, 0, width, height);
      context.save();
      context.strokeStyle = appearance?.colors.graphLine || `rgb(${rgb})`;
      for (const scale of [.25, .5, .75, 1]) {
        context.globalAlpha = scale === 1 ? .37 : .17;
        polygon(points.map((point) => projected(point, scale))); context.stroke();
      }
      context.globalAlpha = .20;
      for (const point of points) {
        context.beginPath(); context.moveTo(...center); context.lineTo(...point); context.stroke();
      }
      polygon(points.map((point, index) => projected(point, shown[index])));
      const gradient = context.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, appearance?.colors.graphIndicator || '#E0D5FF');
      gradient.addColorStop(.74, appearance?.colors.graphFill || `rgb(${rgb})`);
      gradient.addColorStop(1, 'transparent');
      context.fillStyle = gradient;
      context.globalAlpha = appearance ? appearance.opacity / 100 : .21;
      context.fill();
      context.globalAlpha = appearance ? 1 : .79;
      context.lineWidth = appearance?.width || 1.5;
      if (appearance?.glow && !appearance.performance) { context.shadowColor = appearance.colors.glow; context.shadowBlur = appearance.glow; }
      context.stroke(); context.restore();
      if (time < 1) chartFrame = requestAnimationFrame(frame);
    }
    frame(started);
  }

  function renderResources() {
    const resources = rules.resourceValues(character);
    const old = Object.fromEntries($$('#resources-content .resource').map(node => [node.dataset.kind, Number(node.dataset.current)]));
    $('#resources-content').innerHTML = `<div class="resource-list">${Object.entries(resourceTypes).map(([key, [label, glyph]]) => {
      const { current, max } = resources[key];
      const canUndo = rules.historyTarget(character.resourceEvents, 'undo', key);
      const canRedo = rules.historyTarget(character.resourceEvents, 'redo', key);
      const step = (change, symbol) => `<button type="button" data-action="resource-step" data-value="${key}:${change}" aria-label="${change < 0 ? 'Diminuir' : 'Aumentar'} ${label} em ${Math.abs(change)}" title="${change > 0 ? '+' : ''}${change}">${icon(symbol)}</button>`;
      return `<div data-kind="${key}" data-current="${current}" data-delta="${current > old[key] ? 'up' : current < old[key] ? 'down' : ''}" class="resource ${key}${key === 'hp' && max && current / max <= .25 ? ' resource-critical' : ''}"><div class="resource-heading"><strong>${icon(glyph)}${label}${key === 'hp' && max && current / max <= .25 ? '<small>Crítico</small>' : ''}</strong><small class="resource-percent">${max ? Math.round(current * 100 / max) : 0}%${key === 'determination' ? ' · ' + rules.combatBudget(character) + '/turno' : ''}</small><span class="resource-history">
        <button type="button" data-action="resource-undo" data-value="${key}" title="Desfazer ajuste" aria-label="Desfazer ajuste de ${label}" ${canUndo ? '' : 'disabled'}>${icon('undo')}</button>
        <button type="button" data-action="resource-redo" data-value="${key}" title="Refazer ajuste" aria-label="Refazer ajuste de ${label}" ${canRedo ? '' : 'disabled'}>${icon('redo')}</button>
      </span></div><div class="resource-bar"><div class="resource-fill" style="width:${max ? 100 * current / max : 0}%"></div>${step(-5, 'chevrons-left')}${step(-1, 'chevron-left')}
      <button type="button" class="resource-value" data-action="resource-edit" data-value="${key}" aria-label="Editar ${label}, ${current} de ${max}">${current}<span>/ ${max}</span></button>${step(1, 'chevron-right')}${step(5, 'chevrons-right')}</div></div>`;
    }).join('')}</div>`;
  }

  async function grantFinalRitual(agent) {
    if (agent.progress.nex < 99 || classes.keyFor(agent.identity.class) !== 'ocultista') return;
    try {
      const ritual = await catalog.finalRitual(agent, makeId);
      if (!ritual || agent !== character || agent.rituals.some(r => r.element === ritual.element && r.name === ritual.name)) return;
      agent.rituals.push(ritual);
      renderPlay();
      scheduleSave();
      toast('Ritual de trilha aprendido · ' + ritual.name);
    } catch (error) { if (agent === character) toast(error.message, true); }
  }

  function resourceChange(command, announce = false) {
    const change = rules.applyResourceCommand(character, command, character.resourceEvents);
    if (!change.event) return;
    const id = makeId();
    const session = state.liveSessions[character.id];
    if (session) {
      if (session.queue.length >= 100) throw new Error('Há 100 alterações aguardando a conexão com a mesa.');
      session.queue.push({ id, command });
      persistCloudQueue(session);
      queueFlush(character.id, 350);
    }
    const event = { ...change.event, id: session ? `${session.id}:${id}` : id, at: new Date().toISOString(), actor: window.LimiarPlatform?.user?.name || state.profile || 'Jogador local' };
    const focused = document.activeElement;
    const details = { ...focused?.dataset };
    mergeResourceSheet(character, change.sheet);
    character.resourceEvents = [...character.resourceEvents, event].slice(-120);
    refreshResources(change.event.scope === 'progression');
    if (change.event.before.progress.nex < 99 && character.progress.nex >= 99) grantFinalRitual(character);
    if (details.action?.startsWith('resource-') && details.value) {
      const replacement = $$('button[data-action]', $('#resources-content')).find(({ dataset }) => dataset.action === details.action && dataset.value === details.value);
      if (replacement && !replacement.disabled) replacement.focus({ preventScroll: true });
    }
    if (announce) toast(eventLabel(event));
    scheduleSave();
  }

  function cloudQueueKey(session) {
    const owner = window.LimiarPlatform?.user?.id;
    return owner && session.platform ? `limiar-cmd:${owner}:${session.platform}` : '';
  }
  function persistCloudQueue(session) {
    const key = cloudQueueKey(session);
    if (!key) return;
    try {
      if (session.queue.length) localStorage.setItem(key, JSON.stringify(session.queue));
      else localStorage.removeItem(key);
    } catch { /* O salvamento principal informa o estado dos dados locais. */ }
  }

  function refreshResources(alsoProgress) {
    renderResources();
    renderCombatAutomation();
    if (tab === 'inventario' && $('#inventory-cards')) renderInventory();
    if (['rituais', 'habilidades'].includes(tab)) renderPlay();
    updateDefense();
    if (alsoProgress) renderIdentity();
    renderAttributes(); renderProgress(); renderSkills();
    if ($('#resource-log-list', dialog)) renderResourceLog();
  }

  function eventLabel(event) {
    const before = rules.resourceValues(event.before);
    const after = rules.resourceValues(event.after);
    const changes = [];
    for (const [key, label] of Object.entries(abilities)) {
      const old = event.before.attributes[key];
      const next = event.after.attributes[key];
      if (old !== next) changes.push(`${label} ${old}→${next}`);
    }
    if (event.before.progress.level !== event.after.progress.level) changes.push(`Nível ${event.before.progress.level}→${event.after.progress.level}`);
    if (event.before.progress.nex !== event.after.progress.nex && event.after.progress.nex !== undefined) changes.push(`NEX ${event.after.progress.nex}%`);
    if (event.before.identity.class !== event.after.identity.class) changes.push(`Classe ${event.after.identity.class || 'sem classe'}`);
    if (event.before.progress.pd !== event.after.progress.pd && event.after.progress.pd !== undefined) changes.push(`Limite de PD ${event.after.progress.pd}`);
    const operations = { 'next-turn': 'Início de turno', 'start-turn': 'Início de encontro', 'add-condition': 'Condição aplicada', 'remove-condition': 'Condição removida',
      'item-on': 'Bônus de perícias ativados', 'item-off': 'Bônus de perícias desativados',
      origin: 'Origem', 'new-scene': 'Nova cena', 'blood-extra': 'Ataque adicional', 'blood-attribute': 'Sangue Fervente', 'resistance-success': 'Resistência bem-sucedida',
      damage: 'Dano recebido', heal: 'Cura', spend: 'Gasto de pontos', recover: 'Recuperação', 'use-item': 'Consumo de item', 'initiative-bonus': 'Bônus de iniciativa', equip: 'Item equipado', unequip: 'Item retirado', 'ability-on': 'Habilidade ativada', 'ability-off': 'Habilidade desativada' };
    if (event.operation) changes.unshift([operations[event.operation], event.label].filter(Boolean).join(' · '));
    for (const [key, [label]] of Object.entries(resourceTypes)) {
      if (before[key].max !== after[key].max) changes.push(`${label} máx. ${before[key].max}→${after[key].max}`);
      if (before[key].current !== after[key].current) changes.push(`${label} atual ${before[key].current}→${after[key].current}`);
    }
    const lead = { undo: 'Desfeito · ', redo: 'Refeito · ' }[event.kind] || '';
    return lead + (changes.join(' · ') || 'Configuração da ficha atualizada');
  }

  function renderResourceLog() {
    const content = $('#resource-log-list', dialog);
    const entries = [...character.resourceEvents].reverse();
    const archive = [...(character.resourceArchive || [])].reverse();
    content.innerHTML = `${resourceLogList(entries)}${archive.length ? `<details><summary>Histórico anterior</summary>${resourceLogList(archive)}</details>` : ''}
      <div class="form-actions">${rules.historyTarget(character.resourceEvents, 'undo') ? makeButton('Desfazer alteração', 'resource-undo', '', 'undo') : ''}${rules.historyTarget(character.resourceEvents, 'redo') ? makeButton('Refazer alteração', 'resource-redo', '', 'redo') : ''}</div>`;
  }

  function resourceLogList(entries) {
    return entries.length ? `<ol class="history-list">${entries.slice(0, 30).map((entry) => {
      const date = new Date(entry.at.endsWith('Z') ? entry.at : entry.at.replace(' ', 'T') + 'Z');
      const actor = entry.actor?.startsWith('encounter:') ? 'Controle do encontro' : entry.actor === window.LimiarPlatform?.user?.id ? window.LimiarPlatform?.user?.name : entry.actor;
      return `<li><div><strong>${escapeHtml(eventLabel(entry))}</strong><small>${escapeHtml(date.toLocaleString('pt-BR'))}${actor ? ` · ${escapeHtml(actor)}` : ''}</small></div></li>`;
    }).join('')}</ol>` : '<p>Nenhuma alteração registrada.</p>';
  }

  function reverseResource(kind, key) {
    const target = rules.historyTarget(character.resourceEvents, kind, key);
    if (target?.actor?.startsWith('encounter:')) throw new Error('Este ajuste foi registrado pelo mestre no encontro.');
    if (target) resourceChange({ kind, key, targetId: target.id });
  }

  function renderProgress() {
    const { level, m, q } = character.progress;
    const pd = rules.powers.limit(character);
    const movement = Math.max(0, motor.calculate(m, motor.activeEffects(character), 'movement').total);
    const summary = { Nível: level, NEX: `${rules.effectiveNex(character)}%`, [`${character.pointsLabel || 'PD'} / Turno`]: pd, Deslocamento: `${movement} m / ${Math.max(0, Math.round(q + (movement - m) / 1.5))} q` };
    $('#progress-content').innerHTML = Object.entries(summary).map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
    const benefits = character.progress.benefits || [];
    if (benefits.length) $('#progress-content').insertAdjacentHTML('beforeend', `<div class="wide"><dt>Benefícios</dt><dd>${benefits.map(escapeHtml).join(' · ')}</dd></div>`);
    guide.update();
  }

  function renderDefense() {
    const { defense, dodge, block } = rules.defenseFor(character);
    $('#defense-content').innerHTML = `<dl class="defense-summary">
      <div><dt>Defesa</dt><dd id="defense-value">${icon('shield')}<span>${defense}</span></dd></div>
      <div><dt>Bloqueio</dt><dd id="block-value">${block}</dd></div>
      <div><dt>Esquiva</dt><dd id="dodge-value">${dodge}</dd></div>
    </dl><div class="defense-inputs"><label>Equip. <input type="number" min="-99" max="99" data-defense="equipment" value="${character.defense.equipment}"></label><label>Outros <input type="number" min="-99" max="99" data-defense="others" value="${character.defense.others}"></label></div>`;
    $('#free-fields').innerHTML = Object.entries(freeFields).map(([key, label]) => `<label><span class="field-label">${label}</span><input type="text" maxlength="4000" data-free="${key}" placeholder="${label}" value="${escapeHtml(character.text[key])}"></label>`).join('');
  }

  function updateDefense() {
    const { defense, dodge, block } = rules.defenseFor(character);
    $('#defense-value span').textContent = defense;
    $('#block-value').textContent = block;
    $('#dodge-value').textContent = dodge;
  }

  function skillLocked(skill) { return skill.marks.includes('*') && character.skills[skill.key].training === 0; }

  function choosePanelOption(title, key, choices) {
    const buttons = Object.entries(choices).map(([value, label]) => {
      const selected = String(panelPrefs[key]) === value;
      return `<button type="button" class="button" aria-pressed="${selected}" data-action="panel-option" data-value="${key}:${value}">${label}${selected ? icon('check-circle') : ''}</button>`;
    });
    openDialog(title, `<div class="action-list panel-options">${buttons.join('')}</div>`);
  }

  function setPanelOption(choice) {
    const [key, value] = choice.split(':');
    if (key === 'order' && Object.hasOwn(panels.orders, value)) panelPrefs.order = value;
    else if (key === 'seconds' && Object.hasOwn(panels.intervals, value)) panelPrefs.seconds = Number(value);
    else return;
    try { localStorage.setItem(panels.preferencesKey(panelOwner), JSON.stringify(panelPrefs)); }
    catch { toast('A preferência vale apenas nesta aba.', true); }
    dialog.close();
    if (key === 'order') renderSkills();
    else renderHistory();
  }

  function skillEquipment(skill, calculation) {
    const sources = calculation.lines.filter((line) => line.group === 'Equipamento' && line.value !== 0)
      .map(({ label, value }) => `${label} (${value > 0 ? '+' : ''}${value})`);
    if (!sources.length) return '';
    const title = escapeHtml(sources.join(' · '));
    return `<button type="button" class="skill-equipment" data-action="skill-inspect" data-value="${skill.key}"
      title="${title}" aria-label="Equipamentos de ${skill.name} · ${title}">${icon('bag')}</button>`;
  }

  const trainingText = value => value > 0 ? `+${value}` : '0';

  function trainingOptions(value) {
    const options = mechanics.ranks.map(([points, label]) =>
      `<option value="${points}"${value === points ? ' selected' : ''}>${trainingText(points)} · ${label}</option>`);
    if (!mechanics.ranks.some(([points]) => points === value)) {
      options.push(`<option value="${value}" selected>${trainingText(value)} · Personalizado</option>`);
    }
    return options.join('') + '<option value="custom">Outro valor…</option>';
  }

  const skillIcons = {
    acrobacia:'activity', adestramento:'heart', artes:'palette', atletismo:'trend', atualidades:'document',
    ciencias:'pentagon', crime:'lock', diplomacia:'users', enganacao:'compare', fortitude:'shield',
    furtividade:'eye', iniciativa:'bolt', intimidacao:'triangle', intuicao:'spark', investigacao:'list',
    luta:'swords', medicina:'plus', ocultismo:'sigil', percepcao:'target', pilotagem:'settings', pontaria:'crosshair',
    profissao:'bag', reflexos:'undo', religiao:'book', sobrevivencia:'map', tatica:'pin', tecnologia:'share', vontade:'check-circle',
  };
  function renderSkills(committed = false) {
    // Uma atualização da mesa não deve interromper a digitação de um bônus.
    const focused = document.activeElement?.closest('#skill-rows tr');
    if (focused && document.activeElement.matches('input,select') && !committed) {
      skillRefreshPending = true;
      return;
    }
    skillRefreshPending = false;
    $('#skill-sort').title = 'Organizar perícias · ' + panels.orders[panelPrefs.order];
    $('#skill-filter').setAttribute('aria-pressed', showTrainedOnly);
    const name = $('#sheet-skill-search').value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const attr = $('#sheet-skill-attr').value;
    const rank = $('#sheet-skill-rank').value;
    const visible = skills.filter((skill) => (!showTrainedOnly || character.skills[skill.key].training > 0) &&
      (!showFavoriteSkills || character.skillFavorites?.includes(skill.key)) && (!attr || skill.attr === attr) && (!rank || String(mechanics.trainingRank(character.skills[skill.key].training)[0]) === rank) && skill.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(name));
    const ordered = panels.orderedSkills(visible, key => motor.skill(character, key), panelPrefs.order);
    const rows = ordered.map(({ skill, result: calculation }) => {
      const { key, name, attr, marks } = skill;
      const { training, others } = character.skills[key];
      const locked = skillLocked(skill);
      const rollTitle = locked ? `${name} requer treino` : `Rolar ${name}`;
      const bonus = calculation.total;
      const [grade, visual] = motor.modifierGrade(bonus);
      const [rankValue, label] = mechanics.trainingRank(training);
      const sources = character.skills[key].sources?.join(' · ') || 'Sem origem registrada';
      return `<tr data-rank="${rankValue}" data-skill-row="${key}">
        <td class="roll-cell"><button class="roll-button" data-action="roll-skill" data-value="${key}" aria-label="${rollTitle}" title="${rollTitle}"${locked ? ' disabled' : ''}>${icon(skillIcons[key] || 'die')}</button></td>
        <td title="${escapeHtml(`${name} · ${sources}`)}"><span class="skill-label">${name}</span><span class="skill-mark">${marks}</span>${skillEquipment(mechanics.skillIndex.get(key), calculation)}<button type="button" class="skill-star" data-action="skill-star" data-value="${key}" aria-label="Favoritar ${name}" aria-pressed="${character.skillFavorites?.includes(key) || false}">★</button><button type="button" data-action="skill-color" data-value="${key}" class="skill-color" title="Personalizar ${name}" aria-label="Personalizar cores de ${name}">${icon('palette')}</button><small class="skill-grade" data-grade>${label}</small></td><td class="skill-attr">${attr}</td><td data-bonus data-modifier="${grade}"><button type="button" class="skill-inspect" data-action="skill-inspect" data-value="${key}" aria-label="Detalhar bônus de ${name}" title="${escapeHtml(`${visual} · ${calculation.lines.map(({ label, value }) => `${label}: ${value >= 0 ? '+' : ''}${value}`).join(' · ')}`)}">${bonus > 0 ? '+' : ''}${bonus}</button></td>
        <td><span class="training-picker">
          <select class="skill-number" title="${escapeHtml(sources)}" aria-label="Treino de ${name}" data-skill="${key}" data-part="training">${trainingOptions(training)}</select>
          <span aria-hidden="true">${trainingText(training)}</span></span></td>
        <td><input class="skill-number" type="number" min="-99" max="99" aria-label="Outros bônus de ${name}" data-skill="${key}" data-part="others" value="${others}"></td></tr>`;
    });
    // Ao avançar com Tab, preserve o nó que acabou de receber o foco.
    const anchor = focused ? ordered.findIndex(row => row.skill.key === focused.dataset.skillRow) : -1;
    if (anchor >= 0 && document.activeElement.matches('input,select')) {
      for (const row of $$('#skill-rows tr')) if (row !== focused) row.remove();
      focused.insertAdjacentHTML('beforebegin', rows.slice(0, anchor).join(''));
      focused.insertAdjacentHTML('afterend', rows.slice(anchor + 1).join(''));
    } else {
      $('#skill-rows').innerHTML = rows.join('') || '<tr><td colspan="6" class="skills-empty">Nenhuma perícia corresponde aos filtros.</td></tr>';
    }
    window.LimiarPersonalizacao?.rows();
  }

  function updateSkill(input, value = input.value) {
    const { skill: key, part } = input.dataset;
    const skill = skills.find((item) => item.key === key);
    if (!skill || !['training','others'].includes(part)) return;
    let current = character.skills[key];
    if (part === 'training' && value === 'custom') {
      input.value = String(current.training);
      openForm(`Treino de ${skill.name}`, field('points', 'Valor do treino', current.training, 'number',
        { min: 0, max: 99, required: true }), ({ points }) => {
        const picker = $(`#skill-rows select[data-skill="${key}"]`);
        if (picker) updateSkill(picker, points);
        renderSkills(true);
      });
      return;
    }
    current[part] = int(value, current[part], part === 'training' ? 0 : -99, 99);
    if (part === 'training' && character.trainingPlan) {
      current.manualTraining = current.training;
      character.skills = mechanics.skillTraining(character.skills, character.identity.class, rules.trainingIntellect(character), character.trainingPlan);
      current = character.skills[key];
      if (current.training > current.manualTraining) toast(`${skill.name} mantém +5 por ${current.sources.join(' e ')}.`);
    }
    if (part === 'training') {
      input.innerHTML = trainingOptions(current.training);
      input.nextElementSibling.textContent = trainingText(current.training);
      input.title = current.sources?.join(' · ') || 'Sem origem registrada';
    }
    input.value = current[part];
    const row = input.closest('tr');
    const lock = skillLocked(skill);
    const roll = $('.roll-button', row);
    const calculation = motor.skill(character, key);
    const bonus = calculation.total;
    const [rank, grade] = mechanics.trainingRank(current.training);
    row.dataset.rank = rank;
    $('[data-grade]', row).textContent = grade;
    $('[data-bonus]', row).dataset.modifier = motor.modifierGrade(bonus)[0];
    const inspect = $('.skill-inspect', row);
    inspect.textContent = `${bonus > 0 ? '+' : ''}${bonus}`;
    inspect.title = calculation.lines.map(({ label, value }) => `${label}: ${value}`).join(' · ');
    window.LimiarPersonalizacao?.rows();
    roll.disabled = lock;
    roll.title = lock ? `${skill.name} requer treino` : `Rolar ${skill.name}`;
    roll.setAttribute('aria-label', roll.title);
    roll.innerHTML = icon(skillIcons[key] || 'die');
    skillRefreshPending = true;
    updateDefense();
    strikes.render();
    if (key === 'iniciativa') resourceChange({ kind: 'combat', op: 'initiative-bonus', amount: rules.skillBonus(current) });
    scheduleSave();
  }

  function makeButton(label, action, value = '', glyph = '', type = '') {
    return `<button type="button" class="button ${type}" data-action="${action}" data-value="${escapeHtml(value)}">${glyph ? icon(glyph) : ''}${escapeHtml(label)}</button>`;
  }

  function smallButton(label, action, value, glyph) {
    return `<button type="button" class="small-icon" data-action="${action}" data-value="${escapeHtml(value)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon(glyph)}</button>`;
  }

  function emptyState(title, caption = '', glyph = 'die') {
    return `<div class="empty-state"><div class="empty-emblem">${icon(glyph)}<i></i><i></i></div><strong>${title}</strong>${caption ? `<p>${caption}</p>` : ''}</div>`;
  }

  function itemStock(item) {
    return mechanics.itemStock(character, item);
  }

  function records(type) { return type === 'threats' ? state[type] : character[type]; }

  function expandedInventory() {
    const key = 'limiar-inventario:' + JSON.stringify([panelOwner, character.id]);
    if (inventoryOpen?.key !== key) {
      let saved;
      try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* Só em memória. */ }
      const tags = Array.isArray(saved) ? saved.filter(tag => typeof tag === 'string').slice(0, 400) : [];
      inventoryOpen = { key, tags: new Set(tags) };
    }
    return inventoryOpen.tags;
  }

  function rememberInventory() {
    try { sessionStorage.setItem(inventoryOpen.key, JSON.stringify([...inventoryOpen.tags])); }
    catch { /* A expansão continua disponível enquanto a ficha estiver aberta. */ }
  }

  function setInventoryOpen(card, open, batch = false) {
    const tags = expandedInventory();
    const tag = card.dataset.inventoryTag;
    card.open = open;
    if (tags.has(tag) === open) return;
    if (open) tags.add(tag);
    else tags.delete(tag);
    if (!batch) rememberInventory();
  }

  function renderEntries(type, emptyLabel, items) {
    const list = items || records(type);
    if (!list.length) return emptyState(emptyLabel, '', entries[type].icon);
    if (type === 'inventory' || type === 'attacks') {
      const view = inventoryView();
      const position = new Map(view.order.map((tag, i) => [tag, i]));
      const order = item => position.get(type + ':' + item.id) ?? Infinity;
      const opened = expandedInventory();
      const host = { ...editorHost, smallButton, thumbnail: tag => {
        const image = view.images.find(row => Array.isArray(row) && row[0] === tag)?.[1];
        return attackImage(image);
      } };
      const cards = [...list].sort((a,b) => order(a) - order(b)).map(item => panels.inventoryCard(host, type, type==='inventory' ? {...item,effectiveCategory:origins.category(character,item)} : item, type === 'attacks' ? 1 : itemStock(item),
        Object.hasOwn(character.combat.equipment, item.id), !items || opened.has(type + ':' + item.id), 'Ações de ' + item.name,
        type === 'inventory' && character.combat.activeItems?.includes(item.id)));
      return `<div class="entry-list">${cards.join('')}</div>`;
    }
    return `<div class="entry-list">${list.map((item) => {
      const tag = `${type}:${item.id}`;
      const meta = type === 'rituals' ? [item.circle && `Círculo ${item.circle}`, item.element, `${item.pdCost || 0} PD`].filter(Boolean).join(' · ') : item.danger;
      return `<article class="entry-card"><div class="section-row"><div class="weapon-title"><h3>${escapeHtml(item.name)}</h3></div><div class="entry-actions">
        ${type === 'rituals' ? makeButton('Conjurar', 'resolve-action', tag, 'eye', 'outline-accent') : ''}
        ${smallButton('Editar ' + item.name, 'entry', tag, 'pencil')}${smallButton('Excluir ' + item.name, 'entry-delete', tag, 'trash')}</div></div>
        ${meta ? `<div class="entry-meta">${escapeHtml(meta)}</div>` : ''}${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}${item.notes ? `<p>${escapeHtml(item.notes)}</p>` : ''}</article>`;
    }).join('')}</div>`;
  }

  function renderTabs() {
    $('#play-tabs').innerHTML = Object.entries(tabs).map(([key, [label, glyph]]) => `<button type="button" id="tab-${key}" role="tab" aria-selected="${key === tab}" aria-controls="play-content" tabindex="${key === tab ? 0 : -1}" data-action="tab" data-value="${key}">${icon(glyph)}${label}</button>`).join('');
  }

  function renderPlay() {
    const panel = $('#play-content');
    panel.setAttribute('aria-labelledby', `tab-${tab}`);
    if (tab === 'combate') {
      panel.innerHTML = `<div class="play-body"><h3 class="play-section-title">${icon('die')}<label for="dice-expression">Rolador de dados</label></h3>
        <form class="dice-form" id="dice-form"><input type="text" id="dice-expression" name="expression" value="${escapeHtml(diceInput)}" placeholder="Ex.: 2d20+5" maxlength="100" required autocomplete="off" spellcheck="false" aria-describedby="dice-error" aria-keyshortcuts="Alt+D"><button type="submit" class="button primary">${icon('die')}Rolar</button></form>
        <div class="quick-dice" aria-label="Dados rápidos">${[4,6,8,10,12,20,100].map(n => makeButton('D' + n, 'dice-repeat', '1d' + n)).join('')}</div>
        <p id="dice-error" class="dice-error" role="alert" hidden></p><div class="action-row dice-favorites">${makeButton('Favoritar fórmula', 'dice-favorite', '', 'spark')}${state.diceFavorites.map((formula) => makeButton(formula, 'dice-repeat', formula)).join('')}</div>
        <section class="combat-automation" id="combat-automation" aria-label="Automação de combate"></section>
        <section id="attack-section" aria-label="Ataques de combate"></section></div>`;
      renderCombatAutomation();
      return;
    }
    if (tab === 'habilidades') { panel.innerHTML = catalog.renderAbilities(editorHost, character); return; }
    if (tab === 'rituais') { panel.innerHTML = catalog.renderRituals(editorHost, character); return; }
    if (tab === 'descricao') {
      const fields = [['description', 'História'], ['appearance', 'Aparência']];
      if (embedded) fields.push(['publicNotes', 'Anotações públicas · mestres das campanhas vinculadas']);
      if (!portal?.hideNotes) fields.push(['notes', 'Anotações']);
      panel.innerHTML = `<div class="play-body"><h3 class="play-section-title">${icon('document')}Descrição do agente</h3><div class="entry-list">
      ${fields.map(([key, label]) => `<label class="field"><span>${label}</span><textarea class="text-input" data-description="${key}" maxlength="${embedded && key === 'notes' ? 20000 : 4000}">${escapeHtml(character[key])}</textarea></label>`).join('')}</div></div>`;
      return;
    }
    panel.innerHTML = `<div class="play-body"><div class="section-row"><h3 class="play-section-title">${icon('bag')}Inventário</h3><div class="action-row">${makeButton('Novo item', 'entry', 'inventory:', 'plus', 'outline-accent')}${makeButton('Nova arma', 'entry', 'attacks:', 'swords', 'outline-accent')}</div></div><div class="filter-bar"><input id="inventory-search" class="text-input" type="search" aria-label="Pesquisar inventário" placeholder="Pesquisar itens e armas" value="${escapeHtml(inventoryFilter.search)}"><select id="inventory-category" class="text-input" aria-label="Categoria"><option value="">Categorias</option>${[1, 2, 3, 4].map((category) => `<option value="${category}" ${inventoryFilter.category === String(category) ? 'selected' : ''}>${mechanics.roman[category]}</option>`).join('')}</select>${makeButton(inventoryFilter.favorite ? '★ Favoritos' : '☆ Favoritos', 'inventory-favorites')}</div><div class="inventory-tools">${makeButton(inventoryView().grid ? 'Ver lista' : 'Ver grade','inventory-view')}${makeButton('Expandir todos', 'inventory-expand', 'open', 'plus')}${makeButton('Recolher todos', 'inventory-expand', 'close', 'minus')}</div><div id="inventory-cards"></div></div>`;
    renderInventory();
  }

  function loadFor() { return motor.load(character); }

  function renderInventory() {
    const view = inventoryView();
    $('#inventory-cards').classList.toggle('inventory-grid', !!view.grid);
    const matches = (item) => (!inventoryFilter.category || String(origins.category(character,item)) === inventoryFilter.category) && (!inventoryFilter.favorite || item.favorite) && item.name.toLowerCase().includes(inventoryFilter.search.toLowerCase());
    const items = character.inventory.filter(matches);
    const weapons = character.attacks.filter(matches);
    const load = loadFor();
    const status = { normal: 'Normal', medium: 'Moderada', high: 'Elevada', over: 'Sobrecarregado' }[load.status];
    const meter = load.percent === null ? 100 : Math.min(100, load.percent);
    const percentage = load.percent === null ? 'capacidade zero' : `${load.percent}%`;
    $('#inventory-cards').innerHTML = `<section class="load-panel" data-load="${load.status}" aria-label="Capacidade de inventário"><div class="section-row"><div><strong>Carga do inventário</strong><span class="load-amount">Carga ${load.used} / ${load.capacity} · ${percentage}</span></div><div class="action-row">${smallButton('Detalhar capacidade', 'load-inspect', '', 'info')}${makeButton('Ajustar carga', 'load')}</div></div><progress max="100" value="${meter}" aria-label="Ocupação do inventário" aria-valuetext="${percentage}"></progress><div class="section-row"><small>FOR final × 5 = ${load.base}${load.capacityBonus ? ` · Ajustes ${load.capacityBonus > 0 ? '+' : ''}${load.capacityBonus}` : ''}</small><b class="load-state">${status}</b></div>${load.overloaded ? `<p class="load-warning" role="status">Excede o limite em ${load.excess} ${load.excess === 1 ? 'espaço' : 'espaços'}. Penalidade de carga −${character.loadPenalty} nas perícias aplicáveis.</p>` : ''}</section><h4 class="inventory-heading">Equipamentos</h4>${renderEntries('inventory', 'Nenhum item encontrado', items)}<h4 class="inventory-heading">Armas</h4>${renderEntries('attacks', 'Nenhuma arma encontrada', weapons)}`;
  }

  let dragging;
  document.addEventListener('dragstart', event => {
    dragging = event.target.closest('#inventory-cards [data-inventory-tag]');
    if (dragging) event.dataTransfer.effectAllowed = 'move';
  });
  document.addEventListener('dragover', event => {
    if (dragging && event.target.closest('[data-inventory-tag]')?.parentElement === dragging.parentElement) event.preventDefault();
  });
  document.addEventListener('drop', event => {
    if (!dragging) return;
    event.preventDefault();
    moveCard(dragging, event.target.closest('[data-inventory-tag]'));
    dragging = null;
  });
  document.addEventListener('dragend', () => { dragging = null; });
  document.addEventListener('keydown', event => {
    const card = event.target.closest('#inventory-cards [data-inventory-tag]');
    if (!card || !event.altKey || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    moveCard(card, event.key === 'ArrowUp' ? card.previousElementSibling : card.nextElementSibling);
    $$('#inventory-cards [data-inventory-tag]').find(node => node.dataset.inventoryTag === card.dataset.inventoryTag)?.querySelector('summary').focus();
  });
  document.addEventListener('change', async ({ target }) => {
    if (!target.matches('[data-new-thumb]') || !target.files[0]) return;
    const key = inventoryViewKey(), tag = target.dataset.newThumb;
    try {
      const image = await window.LimiarCriacao.cutImage(await window.LimiarCriacao.loadImage(target.files[0]), {}, 128);
      if (key !== inventoryViewKey() || !target.isConnected) return;
      const view = inventoryView();
      view.images = [[tag, image], ...view.images.filter(row => row[0] !== tag)].slice(0, 200);
      saveView(view);
    } catch { toast('Não foi possível abrir essa miniatura.', true); }
  });

  function powerControls(coordinated, myTurn) {
    const has = key => motor.power(character, key);
    const scene = character.combat.scene;
    const actions = [], status = [];
    const unit = editorHost.pointsLabel();
    const origin = origins.current(character);
    if (origin) {
      actions.push(makeButton(origin.power,'origin-panel','','spark'));
      if (origin.id==='mercenario' && myTurn && character.combat.turn===1) {
        if (scene.moved) status.push('Posição de Combate · movimento extra concedido');
        else actions.push(makeButton('Movimento adicional · 2 '+unit,'origin-special','movement','bolt'));
      }
      if (origin.id==='amnesico' && !has('potencial-reaproveitado')) status.push(`${rules.powers.remaining(character)} ${unit} temporários`);
      if (origin.id==='policial') status.push('Patrulha · +2 na Defesa');
    }
    if (has('potencial-reaproveitado')) {
      status.push(`${rules.powers.remaining(character)} ${unit} temporários`);
      if (!scene.resisted) actions.push(makeButton('Resistência bem-sucedida', 'resistance-success', '', 'check-circle'));
    }
    if (has('sangue-fervente') && rules.powers.injured(character)) {
      const attribute = character.combat.ferver || has('sangue-fervente').choice;
      actions.push(makeButton('Sangue Fervente · ' + (attribute === 'AGI' ? 'AGI' : 'FOR'), 'blood-attribute', '', 'spark'));
    }
    if (has('anatomia-insana')) actions.push(makeButton('Anatomia Insana', 'anatomy', '', 'die'));
    if (has('arma-de-sangue')) {
      const arm = character.abilities.find(a => a.power?.key === 'arma-de-sangue');
      if (arm && (arm.power.enhanced || character.combat.activations[arm.id]?.length)) {
        actions.push(makeButton('Atacar com Arma de Sangue', 'blood-attack', '', 'swords'));
        if (myTurn && !scene.extra) actions.push(makeButton(`Ataque adicional · 1 ${unit}`, 'blood-extra', '', 'swords'));
        actions.push(makeButton('Dano da Arma de Sangue', 'blood-damage', '', 'die'));
      } else if (arm) actions.push(makeButton('Manifestar Arma de Sangue', 'ability-activate', arm.id, 'swords'));
    }
    const surge = has('surto-temporal');
    if (surge && scene.surged) status.push('Surto Temporal · ação extra concedida');
    else if (surge && myTurn && (surge.enhanced || !scene.surgeUsed)) {
      const item = character.abilities.find(a => a.power?.key === 'surto-temporal');
      if (item) actions.push(makeButton(`Surto Temporal · ${item.cost} ${unit}`, 'ability-activate', item.id, 'bolt'));
    }
    if (has('sangue-vivo') && scene.regenerating) status.push('Sangue Vivo · cura por turno');
    if (has('escapar-da-morte') && scene.escaped) status.push('Escapar da Morte já utilizado');
    if (!coordinated && (['investigador','trambiqueiro','mercenario'].includes(origin?.id) ||
        ['potencial-reaproveitado','sangue-vivo','escapar-da-morte','surto-temporal','arma-de-sangue'].some(has)))
      actions.push(makeButton('Nova cena', 'new-scene', '', 'history'));
    return (status.length ? `<p class="combat-turn-note">${escapeHtml(status.join(' · '))}</p>` : '') +
      (actions.length ? `<div class="combat-actions">${actions.join('')}</div>` : '');
  }

  function renderCombatAutomation() {
    const region = $('#combat-automation');
    if (!region) return;
    strikes.render();
    const session = state.liveSessions[character.id];
    const encounter = session?.encounter?.state;
    const coordinated = encounter?.status === 'active' && encounter.participants.some(({ id }) => id === session.id);
    const active = coordinated && encounter.participants.find(({ id }) => id === encounter.activeId);
    const conditions = character.combat.conditions.map(({ id, name, turns, unit, source, description, modifier, defense, icon: symbol }) => `<span class="condition-tag" title="${escapeHtml([source, description, modifier ? `Testes ${modifier}` : '', defense ? `Defesa ${defense}` : ''].filter(Boolean).join(' · '))}">${icon({ alert: 'triangle', focus: 'eye' }[symbol] || 'spark')}${escapeHtml(name)}${turns !== null ? ` · ${turns} ${unit === 'round' ? (turns === 1 ? 'rodada' : 'rodadas') : (turns === 1 ? 'turno' : 'turnos')}` : ''}${smallButton('Remover ' + name, 'condition-remove', id, 'close')}</span>`).join('');
    region.innerHTML = `<div class="section-row"><h3 class="play-section-title">${icon('activity')}Turno ${character.combat.turn}</h3><span class="combat-budget" title="Pontos disponíveis considerando o limite do turno e a reserva atual">${rules.combatBudget(character)} / ${rules.powers.limit(character)} ${editorHost.pointsLabel()}</span></div>
      ${coordinated ? `<p class="combat-turn-note">Rodada ${encounter.round} · ${active?.id === session.id ? 'Seu turno' : escapeHtml(active?.name || 'Aguardando próximo turno')}</p>` : ''}
      <div class="combat-actions">${makeButton('Iniciativa', 'roll-initiative', '', 'die')}${!coordinated ? makeButton('Novo turno', 'new-turn', '', 'history', 'outline-accent') : ''}${makeButton('Gastar PD', 'combat-adjust', 'spend', 'bolt')}${makeButton('Receber dano', 'combat-adjust', 'damage', 'swords')}${makeButton('Recuperar', 'combat-adjust', 'recover', 'heart')}</div>
      ${powerControls(coordinated, !coordinated || active?.id === session.id)}
      <div class="combat-conditions">${conditions}${makeButton('Condição', 'condition-add', '', 'plus')}</div>`;
  }

  function campaignRolls() {
    const key = character.campaignId || character.id;
    return state.history.filter((roll) => roll.owner === panelOwner && roll.context === key);
  }

  function rollList(rolls, repeat = false, now) {
    return `<ol class="history-list">${rolls.map((roll) => {
      const { label, formula, detail, total, at, expression, natural, training } = roll;
      const rank = Number.isInteger(training) ? mechanics.trainingRank(training) : null;
      const modifier = !roll.threshold && Number.isFinite(roll.modifier) ? motor.modifierGrade(roll.modifier) : null;
      return `<li${roll.critical === true ? ' class="critical-roll"' : ''}${now !== undefined ? rollTiming(roll, now) : ''}${rank ? ` data-rank="${rank[0]}"` : ''}${modifier ? ` data-modifier="${modifier[0]}"` : ''}><div><strong>${escapeHtml(label)}</strong><small>${escapeHtml(formula)} · ${roll.threshold && Array.isArray(roll.dice) ? (roll.takeLowest ? 'Menor dado' : 'Maior dado') : escapeHtml(detail)}${Number.isInteger(roll.dt) ? ` · DT ${roll.dt}` : ''}${typeof at === 'number' ? ` · ${new Date(at).toLocaleTimeString('pt-BR')}` : ''}</small>${window.LimiarAtaquesUI.rollDetails(roll, escapeHtml)}${rank ? `<span class="skill-grade">${rank[1]}</span>` : ''}${modifier ? `<small class="modifier-caption">Modificador ${roll.modifier >= 0 ? '+' : ''}${roll.modifier} · ${modifier[1]}</small>` : ''}${repeat && expression ? makeButton('Repetir', 'dice-repeat', expression) : ''}${roll.components ? window.LimiarArmas.summary(roll, escapeHtml) : ''}${now !== undefined ? rollControls(roll) : ''}</div><output class="roll-result${natural === 20 ? ' natural-high' : ''}" aria-label="Resultado">${escapeHtml(total)}</output></li>`;
    }).join('')}</ol>`;
  }

  function saveRollView() {
    if (embedded) return;
    // Limpar ou fixar no navegador não deve provocar uma gravação da ficha na mesa.
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
      saved.history = state.history;
      writeLocal(saved);
    } catch { toast('Não foi possível salvar as rolagens neste navegador.', true); }
  }

  function rollControls(roll) {
    const id = roll.visualId;
    return `<div class="roll-tools">
      ${smallButton(roll.pinned ? 'Desafixar rolagem' : 'Fixar rolagem', 'roll-pin', id, 'pin')}
      ${roll.replay || roll.expression ? smallButton('Repetir rolagem', 'roll-repeat', id, 'redo') : ''}
      ${smallButton('Copiar resultado', 'roll-copy', id, 'copy')}
      ${smallButton('Remover rolagem', 'roll-remove', id, 'close')}
    </div>`;
  }

  function rollTiming(roll, now) {
    const left = panels.remaining(roll, panelPrefs.seconds, now);
    if (!Number.isFinite(left)) return roll.pinned ? ' class="pinned-roll"' : '';
    const fraction = left / (panelPrefs.seconds * 1000);
    return ` class="timed-roll" style="--left:${left}ms;--fraction:${fraction};--fade:${Math.max(0, left - 180)}ms"`;
  }

  function renderHistory() {
    clearTimeout(historyTimer);
    const now = Date.now();
    let next = Infinity;
    let changed = false;
    const visible = campaignRolls().filter(roll => {
      if (roll.hidden) return false;
      const left = panels.remaining(roll, panelPrefs.seconds, now);
      if (left <= 0) {
        roll.hidden = true;
        changed = true;
        return false;
      }
      next = Math.min(next, left);
      return true;
    });
    if (changed) saveRollView();
    const context = JSON.stringify([panelOwner, character.campaignId || character.id]);
    if (recentContext !== context) { recentContext = context; recentLimit = 30; }
    const shown = visible.filter((roll, index) => index < recentLimit || roll.pinned);
    const more = shown.length < visible.length ? makeButton('Mostrar mais rolagens', 'roll-more') : '';
    const panel = $('#history-content');
    const focus = panel.contains(document.activeElement) ? document.activeElement.dataset : null;
    const scrollTop = panel.scrollTop;
    panel.innerHTML = shown.length ? rollList(shown, false, now) + more : '<p class="history-empty">Nenhuma rolagem recente.</p>';
    panel.scrollTop = scrollTop;
    if (focus) $$('button', panel).find(button => button.dataset.action === focus.action && button.dataset.value === focus.value)?.focus({ preventScroll: true });
    $('#roll-timer').textContent = panelPrefs.seconds ? `Limpeza automática em ${panels.intervals[panelPrefs.seconds]}` : 'Limpeza automática desativada';
    $('[data-action="roll-clear"]').disabled = !visible.some(roll => !roll.pinned);
    if (Number.isFinite(next) && !document.hidden) historyTimer = setTimeout(renderHistory, Math.max(1, next - (Date.now() - now)));
  }

  function changeRecent(id, action) {
    for (const roll of campaignRolls()) {
      if (roll.hidden) continue;
      if (action === 'clear') {
        if (!roll.pinned) roll.hidden = true;
      } else if (roll.visualId === id) {
        if (action === 'pin') roll.pinned = !roll.pinned;
        else { roll.pinned = false; roll.hidden = true; }
        break;
      }
    }
    saveRollView();
    renderHistory();
  }

  function recentRoll(id) {
    return campaignRolls().find(roll => roll.visualId === id && !roll.hidden);
  }

  async function copyRoll(id) {
    const roll = recentRoll(id);
    if (!roll) return;
    const lines = [`${roll.label} · ${roll.formula} · ${roll.detail} = ${roll.total}`];
    if (Array.isArray(roll.components)) for (const part of roll.components.slice(0, 12)) {
      if (part) lines.push(`${mechanics.damageTypes[part.type]?.[0] || 'Dano'} · ${part.formula} · ${part.detail} = ${part.total}`);
    }
    const text = lines.join('\n');
    try { await navigator.clipboard.writeText(text); toast('Resultado copiado.'); }
    catch {
      openDialog('Copiar resultado', `<textarea class="text-input" aria-label="Resultado da rolagem" readonly>${escapeHtml(text)}</textarea>`);
      $('textarea', dialog).select();
    }
  }

  function repeatRoll(id) {
    const roll = recentRoll(id);
    if (!roll) return;
    const { kind, value } = roll.replay || {};
    if (kind === 'strike' && typeof value === 'string' && attackRules.modes.includes(value.split(':')[0])) return strikes.act(value);
    if (kind === 'skill') return rollSkill(value);
    if (kind === 'attribute' && Object.hasOwn(abilities, value)) return handlers['roll-attribute'](value);
    if (kind === 'cast') {
      if (!character.rituals.some(item => item.id === value.split(':')[0])) return toast('Este ritual não está na ficha.', true);
      return castEntry(value);
    }
    if (['attack-test', 'attack-damage', 'resolve-action'].includes(kind)) {
      if (!character.attacks.some(item => 'attacks:' + item.id === value)) return toast('Esta arma não está na ficha.', true);
      return handlers[kind](value);
    }
    if (roll.expression) return handlers['dice-repeat'](roll.expression);
  }

  function recordRoll(label, roll, agent = character, replay) {
    state.history.unshift({ ...roll, label, replay, visualId: makeId(), owner: panelOwner, context: agent.campaignId || agent.id, at: Date.now() });
    state.history = panels.retain(state.history);
    renderHistory();
    $('#history-content').scrollTop = 0;
    scheduleSave();
    toast(`${label} · ${roll.total}`);
    applyRollFeedback();
  }

  function applyRollFeedback() {
    if (state.preferences.animations && !matchMedia('(prefers-reduced-motion: reduce)').matches) $('#history-content .roll-result')?.classList.add('roll-reveal');
    if (state.preferences.sound && window.AudioContext) {
      try {
        const audio = new AudioContext(); const tone = audio.createOscillator(); const volume = audio.createGain();
        tone.frequency.value = 240; volume.gain.value = .045;
        tone.connect(volume).connect(audio.destination);
        volume.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .11);
        tone.start(); tone.stop(audio.currentTime + .12); tone.onended = () => audio.close();
        setTimeout(() => { if (audio.state !== 'closed') audio.close(); }, 500);
      } catch { /* O feedback visual continua disponível. */ }
    }
  }

  function rollSkill(key, label) {
    const skill = skills.find((item) => item.key === key);
    if (!skill) return;
    if (skillLocked(skill)) return toast(`${skill.name} requer treino.`, true);
    const calculation = motor.skill(character, key);
    originActions.ask(key,skill.attr,label || skill.name,()=>rollInTable(label || skill.name,
      { attribute: skill.attr, bonus: calculation.total, finalBonus: true, training: calculation.training }, { kind: 'skill', value: key }));
  }

  function campaignRoll(preset, action, onSuccess) {
    const agent = character;
    if (action?.cost && action.cost > rules.combatBudget(agent, action.kind === 'ritual')) throw new Error('Saldo ou limite do turno insuficiente.');
    if (action?.failures?.length) throw new Error(action.failures.join(' · '));
    if (dialog.open) dialog.close();
    saveNow();
    let done = false;
    portal.roll({ ...preset, cost: action?.cost || 0, committed: (final) => {
      if (done || character !== agent) return;
      done = true;
      if (action?.cost) resourceChange({ kind:'combat', op:'spend', amount:action.cost, ritual:action.kind==='ritual', name:action.name });
      onSuccess?.(final);
      saveNow();
    }}).catch(error => toast(error.message, true));
  }

  async function rollInTable(label, payload, replay) {
    const agent = character;
    const owner = panelOwner;
    const session = state.liveSessions[agent.id];
    try {
      if (portal?.roll) {
        if (replay?.kind === 'skill' || payload.skill) return campaignRoll({kind:'skill',skill:payload.skill || replay.value,bonus:payload.extra || 0});
        if (replay?.kind?.startsWith('attack-')) return campaignRoll({kind:'attack',weapon:replay.value.split(':')[1],mode:replay.kind==='attack-test'?'test':'damage',title:label});
        if (payload.attribute) return campaignRoll({kind:'attribute',attr:payload.attribute,bonus:payload.bonus || 0,title:label});
        const part=payload.components?.[0];
        if (part) return campaignRoll({kind:'damage',type:part.type,formula:part.formula+(part.attribute?'+{'+part.attribute+'}':''),title:label});
        return campaignRoll({kind:'free',formula:payload.expression,title:label});
      }
      let roll;
      if (apiClient.available && session) {
        await ensureSynced(agent.id, session);
        roll = await apiClient.api(window.LimiarMesa.sheetPath(session, 'rolls'), { token: session.ownerToken, method: 'POST', key: makeId(), data: { ...payload, label } });
      } else {
        roll = payload.attribute ? rules.rollSheetCheck(agent, payload.attribute, payload.bonus || 0, payload.penalty || 0, Math.random, payload.finalBonus) : payload.components ? rules.rollWeaponDamage(payload.components, Math.random, 1, '', { sheet: agent, weapon: true }) : rules.rollFormula(payload.expression);
      }
      if (owner !== panelOwner) return;
      recordRoll(label, { ...roll, expression: payload.expression, training: payload.training, ...(payload.finalBonus ? { modifier: payload.bonus } : {}) }, agent, replay);
    } catch (error) { toast(error.message, true); }
  }

  function editCombat(op) {
    if (op === 'recover') {
      openForm('Recuperar recursos', field('hp', 'Vida a recuperar', 0, 'number', { max: 999999, required: true }) + field('determination', 'Determinação a recuperar', 0, 'number', { max: 999999, required: true }), (values) => {
        resourceChange({ kind: 'combat', op, hp: Number(values.hp), determination: Number(values.determination) }, true);
      }, 'Recuperar');
      return;
    }
    const damage = op === 'damage';
    const title = damage ? 'Receber dano' : 'Gastar PD';
    const massive = damage && motor.power(character, 'escapar-da-morte') ?
      '<label class="checkline"><input type="checkbox" name="massive">Dano massivo</label>' : '';
    const anatomy = damage && motor.power(character,'anatomia-insana');
    const damageType = damage && Object.keys(rules.powers.protection(character)).length ?
      selectField('damageType', 'Tipo para aplicar resistências', [['','Dano já ajustado'], ...Object.entries(mechanics.damageTypes).map(([key,[label]]) => [key,label])], '') : '';
    const bonus = anatomy ? field('additional', 'Adicional de crítico ou ataque furtivo', 0, 'number', { min:0, max:999999 }) +
      '<p class="wide">Informe o dano base e o adicional separadamente. Anatomia Insana será verificada ao aplicar.</p>' : '';
    const extra = damage ? bonus + damageType + field('reduction', 'Redução de dano', 0, 'number', { max: 999999, required: true }) + massive : `<p class="wide">${rules.combatBudget(character)} ${editorHost.pointsLabel()} disponíveis neste turno.</p>`;
    openForm(title, field('amount', damage ? (anatomy ? 'Dano base' : 'Dano recebido') : 'PD a gastar', 1, 'number', { min: 1, max: damage ? 999999 : 999, required: true }) + extra, (values) => {
      const additional = anatomy ? Number(values.additional || 0) : 0;
      const amount = Number(values.amount) + additional;
      if (!Number.isSafeInteger(additional) || additional < 0 || amount > 999999) throw new Error('Confira o total do dano.');
      if (portal?.roll && additional && !anatomy.enhanced) {
        return campaignRoll({kind:'free',formula:'1d4',title:'Anatomia Insana',locked:true},null,die=>{
          if (!Number.isInteger(die)) return toast('Resultado enviado ao mestre. Confirme o dano com ele antes de descontar os PV.',true);
          const ignored=rules.powers.anatomy(character,die)?additional:0;
          if (amount>ignored) resourceChange({kind:'combat',op,amount:amount-ignored,reduction:Number(values.reduction||0),massive:values.massive==='on',damageType:values.damageType||''},true);
          toast(ignored?'Anatomia Insana · adicional ignorado.':'Adicional aplicado.');
        });
      }
      const roll = additional && !anatomy.enhanced ? rules.rollFormula('1d4') : null;
      const ignored = additional && rules.powers.anatomy(character, roll?.total) ? additional : 0;
      resourceChange({ kind: 'combat', op, amount: amount - ignored, reduction: Number(values.reduction || 0), massive: values.massive === 'on', damageType: values.damageType || '' }, true);
      if (roll) recordRoll('Anatomia Insana · ' + (ignored ? 'adicional ignorado' : 'adicional aplicado'), roll);
      else if (ignored) toast(`Anatomia Insana · ${ignored} de dano adicional ignorado.`);
    }, 'Aplicar');
  }

  function editCondition() {
    openForm('Aplicar condição', conditionFields(), (values) => {
      resourceChange({ kind: 'combat', op: 'add-condition', ...conditionEffect(values) }, true);
    }, 'Aplicar');
  }

  function conditionFields() {
    return field('name', 'Nome da condição', '', 'text', { required: true }) + field('turns', 'Duração', '', 'number', { min: 1, placeholder: 'Indefinida' }) +
      selectField('unit', 'Contagem', [['turn', 'Turnos'], ['round', 'Rodadas']], 'turn') + field('source', 'Origem do efeito', '') +
      selectField('icon', 'Ícone', [['effect', 'Efeito'], ['alert', 'Alerta'], ['focus', 'Foco']], 'effect') + field('description', 'Descrição do efeito', '', 'textarea') +
      field('modifier', 'Modificador de testes', 0, 'number', { min: -30, max: 30 }) + field('defense', 'Modificador de Defesa', 0, 'number', { min: -30, max: 30 }) +
      selectField('attribute', 'Atributo vinculado à condição', [['', 'Todos os testes / sem valor de atributo'], ...Object.entries(abilities)], '') + field('attributeDelta', 'Ajuste no valor do atributo vinculado', 0, 'number', { min: -99, max: 99 }) +
      selectField('skillKey', 'Perícia afetada', [['', 'Nenhuma'], ...skills.map(({ key, name }) => [key, name])], '') + field('skillDelta', 'Ajuste de perícia', 0, 'number', { min: -99, max: 99 }) + field('dtDelta', 'Ajuste de DT', 0, 'number', { min: -99, max: 99 });
  }

  function conditionEffect(values) { return { ...values, id: makeId(), turns: values.turns ? Number(values.turns) : null, ...Object.fromEntries(['modifier', 'defense', 'attributeDelta', 'skillDelta', 'dtDelta'].map((key) => [key, Number(values[key] || 0)])) }; }

  async function ensureSynced(agentId, session) {
    if (!session.queue.length) return;
    queueFlush(agentId, 0);
    const start = Date.now();
    while (session.queue.length && Date.now() - start < 3500) await new Promise((resolve) => setTimeout(resolve, 80));
    if (session.queue.length) throw new Error('Aguarde a sincronização da ficha para executar a ação na mesa.');
  }

  function strikeResults(result) {
    const rows = [];
    if (result.test) rows.push({ ...result.test, label: strikeLabel(result) });
    if (result.damage) rows.push({ ...result.damage, label: result.critical ? 'Dano crítico' : 'Dano' });
    return rollList(rows);
  }

  function showStrike(result) {
    openDialog(result.label, `${strikeResults(result)}<div class="form-actions">${makeButton('Concluir', 'close-dialog', '', 'check-circle', 'primary')}</div>`);
  }

  function strikeLabel(result) {
    if (!result.test) return result.critical ? 'Dano crítico' : 'Dano';
    if (!result.hit) return 'Erro';
    return result.critical ? 'Ataque crítico' : result.difficulty == null ? 'Ataque' : 'Acerto';
  }

  function executeStrike(id, mode, difficulty, includeConditional, display) {
    const agent = character;
    const owner = panelOwner;
    const session = state.liveSessions[agent.id];
    const command = attackRules.command(agent, id, mode, difficulty, includeConditional);
    if (portal?.roll) return campaignRoll({kind:'attack',weapon:id,mode,dt:difficulty,include:includeConditional,title:command.name},command);
    const finish = (outcome, visible = true) => {
      if (owner !== panelOwner || agent !== character) return;
      recordRoll(`${outcome.label} · ${strikeLabel(outcome)}`, outcome.test || outcome.damage, agent, { kind: 'strike', value: `${mode}:${id}` });
      if (visible) display?.(outcome);
    };
    if (!apiClient.available || !session) {
      const outcome = rules.resolveAction(agent, command);
      if (outcome.cost) resourceChange({ kind: 'combat', op: 'spend', ritual: !!outcome.ritual, amount: outcome.cost, name: outcome.label });
      finish(outcome);
      return;
    }
    // Uma nova tentativa no mesmo formulário deve reutilizar a chave após perda da resposta.
    const form = display && $('form', dialog);
    const previous = form && strikeSubmissions.get(form);
    const send = previous?.session === session ? previous.send : liveSubmission(window.LimiarMesa.sheetPath(session, 'actions'), session.ownerToken);
    if (form) strikeSubmissions.set(form, { session, send });
    const request = async () => {
      await ensureSynced(agent.id, session);
      if (session.platform) await window.LimiarPlatform.saveAgent(agent, { required: true });
      if (owner !== panelOwner || character !== agent || session !== state.liveSessions[agent.id]) throw new Error('Reabra a ficha antes de rolar.');
      return send(session.platform ? { combatAttackId: id, attackMode: mode, difficulty, includeConditional } :
        attackRules.command(agent, id, mode, difficulty, includeConditional));
    };
    const done = (result, visible) => {
      if (owner !== panelOwner || session !== state.liveSessions[agent.id]) return;
      updatePlayer(agent.id, result);
      finish(result.outcome, visible);
    };
    if (display) submitLive(request, done);
    else request().then((result) => done(result, false)).catch((error) => toast(error.message, true));
  }

  function showActionResult(result, replay) {
    const test = result.test;
    const lines = [];
    if (test) {
      const situation = result.difficulty === null ? 'Teste de ataque' : result.hit ? 'Acerto' : 'Erro';
      lines.push({ ...test, label: `${situation}${result.difficulty !== null ? ` · CD ${result.difficulty}` : ''}${result.critical ? ' · Crítico' : ''}` });
    }
    if (result.damage) lines.push({ ...result.damage, label: test || result.damage.components ? 'Dano' : 'Efeito' });
    else if (result.ritual) lines.push({ label: 'Conjuração', total: 0, formula: 'Sem dados', detail: `DT ${result.dt}`, dt: result.dt });
    for (const line of lines) recordRoll(`${result.label} · ${line.label}`, line, character, replay);
    openDialog(result.label, `${result.ritual ? `<p>DT do ritual <strong>${result.dt}</strong></p>` : ''}${lines.length ? rollList(lines) : ''}<p>${result.cost ? `${result.cost} ${character.pointsLabel || 'PD'} gastos neste turno.` : 'Ação executada sem gasto de pontos.'}</p><div class="form-actions">${makeButton('Concluir', 'close-dialog', '', 'check-circle', 'primary')}</div>`);
  }

  function castEntry(value) {
    const [id, version] = value.split(':');
    const agent = character;
    const ritual = agent.rituals.find((item) => item.id === id);
    if (!ritual) return;
    const session = state.liveSessions[agent.id];
    const send = session && liveSubmission(window.LimiarMesa.sheetPath(session, 'actions'), session.ownerToken);
    catalog.castPreview(editorHost, agent, ritual, version, (confirmed) => {
      const spell = rituals.cast(agent, ritual, version, rules, confirmed);
      const emitCast = () => {
        const owner = window.frameElement?.dataset?.osAgent;
        if (owner) {
          window.parent.dispatchEvent(new CustomEvent('limiar-os-ritual', { detail: { agent: owner, id: ritual.id } }));
        }
      };
      if (portal?.roll && spell.effect) return campaignRoll({
        kind:/cura|cicatriza|regenera/i.test(spell.name)?'heal':'damage',type:spell.type||'generic',
        title:spell.name,formula:spell.effect,story:'DT do ritual '+spell.dt
      },spell,emitCast);
      if (!session || !apiClient.available) {
        const outcome = rules.resolveAction(agent, spell);
        if (outcome.cost) resourceChange({ kind: 'combat', op: 'spend', ritual: !!outcome.ritual, amount: outcome.cost, name: outcome.label });
        showActionResult(outcome, { kind: 'cast', value });
        emitCast();
        return;
      }
      submitLive(async () => {
        await ensureSynced(agent.id, session);
        if (session.platform) {
          await window.LimiarPlatform.saveAgent(agent, { required: true });
          return send({ ritualId: id, version, confirmed });
        }
        return send(spell);
      }, (result, stillOpen) => {
        updatePlayer(agent.id, result);
        if (stillOpen && character === agent) showActionResult(result.outcome, { kind: 'cast', value });
        emitCast();
      });
    });
  }

  function resolveEntry(tag) {
    const [type, id] = tag.split(':');
    if (type === 'rituals') { castEntry(`${id}:normal`); return; }
    const item = records(type).find((entry) => entry.id === id);
    if (!item) return;
    const attack = type === 'attacks';
    const skill = attack && skills.find(({ key }) => key === item.check);
    if (attack && ((!skill && !item.attribute) || skill && skillLocked(skill))) throw new Error('Selecione uma perícia disponível ou um atributo para este ataque.');
    const agent = character;
    const session = state.liveSessions[agent.id];
    const send = session && liveSubmission(window.LimiarMesa.sheetPath(session, 'actions'), session.ownerToken);
    const extra = field('difficulty', 'Classe de dificuldade (CD)', '', 'number', { max: 999, placeholder: 'Opcional', wide: true }) + (item.components?.some((part) => part.condition === 'manual') ? '<label class="checkline"><input type="checkbox" name="conditional">A condição para o dano adicional foi atendida</label>' : '');
    openDialog(`Ataque · ${item.name}`, `<form><p>Custo de ${item.pdCost} PD. Disponíveis neste turno: ${rules.combatBudget(agent)}.</p>${extra}<p class="form-error dice-error" role="alert"></p><div class="form-actions"><button class="button primary" type="submit">Resolver</button></div></form>`, ({ difficulty, conditional }) => {
      const includeConditional = conditional === 'on';
      const command = rules.weaponAction(agent, item, difficulty === '' ? null : Number(difficulty), includeConditional);
      if (portal?.roll) return campaignRoll({kind:'attack',weapon:id,mode:'full',dt:command.difficulty,include:includeConditional,title:item.name},command);
      if (!apiClient.available || !session) {
        const result = rules.resolveAction(agent, command);
        if (result.cost) resourceChange({ kind: 'combat', op: 'spend', amount: result.cost, name: result.label });
        showActionResult(result, { kind: 'resolve-action', value: tag });
        return;
      }
      submitLive(async () => {
        await ensureSynced(agent.id, session);
        if (attack && session.platform) {
          await window.LimiarPlatform.saveAgent(agent, { required: true });
          return send({ weaponId: item.id, difficulty: command.difficulty, includeConditional });
        }
        return send(command);
      }, (result, stillOpen) => {
        updatePlayer(agent.id, result);
        if (stillOpen && character === agent) showActionResult(result.outcome, { kind: 'resolve-action', value: tag });
      });
    });
  }

  function useInventoryItem(id) {
    const item = character.inventory.find((entry) => entry.id === id && entry.consumable === 'sim');
    if (!item || !itemStock(item)) return;
    confirmAction(`Usar ${item.name}`, `Consumir uma unidade. Recupera até ${item.restoreHp} de Vida e ${item.restorePd} de Determinação.`, () => {
      resourceChange({ kind: 'combat', op: 'use-item', id, name: item.name, stock: item.quantity, hp: item.restoreHp, determination: item.restorePd }, true);
    });
  }

  function openDialog(title, content, onSubmit) {
    if (!dialog.open) dialogReturnFocus = document.activeElement;
    dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title">${escapeHtml(title)}</h2>${smallButton('Fechar', 'close-dialog', '', 'close')}</div><div class="dialog-body">${content}</div>`;
    if (!dialog.open) dialog.showModal();
    const form = $('form', dialog);
    if (form && onSubmit) form.addEventListener('submit', (event) => {
      event.preventDefault();
      try { onSubmit(Object.fromEntries(new FormData(form))); }
      catch (error) { $('.form-error', dialog).textContent = error.message; }
    });
    ($('[autofocus]', dialog) || $('input, select, textarea', dialog) || $('.dialog-header button', dialog)).focus();
  }

  function field(key, label, value, kind = 'text', options = {}) {
    const safe = escapeHtml(value);
    const { min, max, step, placeholder, required, wide } = options;
    const attributes = `${required ? ' required' : ''}${placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : ''}`;
    const input = kind === 'textarea' ? `<textarea class="text-input" name="${key}" maxlength="4000"${attributes}>${safe}</textarea>` :
      `<input class="text-input" type="${kind}" name="${key}" value="${safe}"${attributes}${kind === 'number' ? ` min="${min ?? 0}" max="${max ?? 999}" step="${step ?? 1}"` : ' maxlength="120"'}>`;
    return `<label class="field${wide || kind === 'textarea' ? ' wide' : ''}"><span>${escapeHtml(label)}</span>${input}</label>`;
  }

  function selectField(key, label, choices, selected) {
    return `<label class="field wide"><span>${escapeHtml(label)}</span><select class="text-input" name="${key}">${choices.map(([value, name]) => `<option value="${escapeHtml(value)}"${value === selected ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></label>`;
  }

  function openForm(title, fields, onSave, label = 'Salvar') {
    openDialog(title, `<form><div class="form-grid">${fields}</div><p class="form-error dice-error" role="alert"></p><div class="form-actions">${makeButton('Cancelar', 'close-dialog')}<button type="submit" class="button primary">${label}</button></div></form>`, (values) => {
      if (onSave(values) === false) return;
      dialog.close();
      scheduleSave();
    });
  }

  const fieldsFrom = (data, keys, type = 'text', options = {}) => keys.map(([key, label]) => field(key, label, data[key], type, options)).join('');

  function refreshCatalogEffects() {
    const agent = character;
    const session = state.liveSessions[agent.id];
    const before = rules.resourceValues(agent);
    const core = rules.normalizeResourceSheet(agent);
    const after = rules.resourceValues(core);
    for (const key of Object.keys(before)) core.resources[key].current = rules.reconcileResource(before[key], after[key].max).current;
    if (session && !session.platform && JSON.stringify(core.effectSources) !== JSON.stringify(agent.effectSources)) {
      if (session.queue.length >= 100) throw new Error('Aguarde a sincronização antes de alterar os efeitos da ficha.');
      session.queue.push({ id: makeId(), command: { kind: 'progression', patch: { catalogEffects: core.effectSources } } });
      queueFlush(agent.id, 350);
    }
    mergeResourceSheet(agent, core);
    refreshResources(false);
    scheduleSave();
  }

  async function changeEquipment(item, command) {
    const agent = character;
    const session = state.liveSessions[agent.id];
    if (session?.platform && Array.isArray(item.effects) && item.effects.some((effect) => effect.target === 'skill')) {
      // Uma ficha recém-editada precisa chegar à campanha antes da ativação por id.
      await ensureSynced(agent.id, session);
      await window.LimiarPlatform.saveAgent(agent, { required: true });
      if (agent !== character || session !== state.liveSessions[agent.id] || !agent.inventory.includes(item)) {
        throw new Error('O equipamento mudou. Reabra a ficha.');
      }
    }
    resourceChange(command, true);
  }

  function editCatalog(tag) {
    const [type, id, category] = tag.split(':');
    const list = records(type);
    const old = list.find((item) => item.id === id);
    if (type === 'abilities' && old && id === character.trainingPlan?.grantId) return originActions.panel();
    if (!old && list.length >= 200) throw new Error('O limite de 200 registros foi atingido.');
    const save = (value) => {
      if (!value.name) throw new Error('Informe um nome.');
      if (old) list[list.indexOf(old)] = value; else list.push(value);
      catalog.detailsOpen.set(`${type}:${value.id}`, true);
      if (type === 'abilities') refreshCatalogEffects(); else { renderPlay(); scheduleSave(); }
    };
    if (type === 'abilities') catalog.editAbility(editorHost, old, category, save);
    else if (type === 'rituals') catalog.editRitual(editorHost, old, save);
  }

  function editWeapon(id) {
    const list = character.attacks;
    const old = list.find((item) => item.id === id);
    if (!old && list.length >= 200) throw new Error('O limite de 200 armas foi atingido.');
    window.LimiarArmas.open(old, { ...editorHost, attributeValue: (key) => motor.attribute(character, key).total }, (data) => {
      if (old) list[list.indexOf(old)] = data;
      else list.push(data);
      if (old && Object.hasOwn(character.combat.equipment, data.id) && old.name !== data.name) {
        resourceChange({ kind: 'combat', op: 'equip', id: data.id, name: data.name });
      }
      renderPlay(); renderSkills(); updateDefense(); scheduleSave();
    });
  }

  function editEntry(tag) {
    const [type, id] = tag.split(':');
    if (type === 'attacks') { editWeapon(id); return; }
    if (type === 'abilities' || type === 'rituals') { editCatalog(tag); return; }
    const config = entries[type];
    const list = records(type);
    const item = list.find((entry) => entry.id === id) || {};
    const fields = config.fields.map(([key, label, kind, hint]) => {
      if (kind === 'skill') return selectField(key, label, [['', 'Sem perícia'], ...skills.map((skill) => [skill.key, skill.name])], item[key] || '');
      if (kind === 'weight') return field(key, label, item[key] ?? 0, 'number', { max: 99999, step: 1, required: true });
      if (kind === 'roman') return selectField(key, label, [['0', 'Sem categoria'], ...[1, 2, 3, 4].map((value) => [String(value), mechanics.roman[value]])], String(item.category || 0));
      if (kind === 'quantity') return field(key, label, item[key] ?? 1, 'number', { min: 1 });
      if (kind === 'number') return field(key, label, item[key] ?? 0, 'number');
      if (kind === 'signed') return field(key, label, item[key] ?? 0, 'number', { min: -30, max: 30 });
      if (kind === 'carry') return field(key, label, item[key] ?? 0, 'number', { min: -99, max: 999 });
      if (kind === 'attribute') return selectField(key, label, [['', 'Todos'], ...Object.entries(abilities)], item[key] || '');
      if (kind === 'threshold') return field(key, label, item[key] ?? 20, 'number', { min: 2, max: 20 });
      if (kind === 'consumable') return selectField(key, label, [['', 'Equipamento'], ['sim', 'Consumível']], item[key] || '');
      return field(key, label, item[key], kind, { placeholder: hint });
    }).join('');
    if (type === 'inventory') {
      const general = `<div class="form-grid">${field('name', 'Nome', item.name, 'text', { wide: true, required: true })}${item.schema === 1 ? '<p class="wide">Este item tem carga legada fracionária. Para atualizar, informe uma carga inteira.</p>' : ''}${fields}</div>`;
      const detail = catalog.tabFields([
        ['item', 'Equipamento', general],
        ['bonus', 'Bônus de atributos', catalog.effectEditor(editorHost, item.effects, 'attribute')],
        ['skills', 'Bônus de perícias', catalog.effectEditor(editorHost, item.effects, 'skill')],
      ]);
      openDialog(id ? 'Editar equipamento' : 'Adicionar item', `<form class="catalog-form">${detail}<p class="form-error" role="alert"></p><div class="form-actions">${makeButton('Cancelar', 'close-dialog')}<button class="button primary" type="submit">Salvar</button></div></form>`, (values) => {
        const form = dialog.querySelector('form');
        const numbers = ['weight', 'quantity', 'category', 'carryBonus', 'modifier', 'defense', 'restoreHp', 'restorePd'];
        const updated = motor.inventoryItem({ ...item, ...values, ...Object.fromEntries(numbers.map((key) => [key, Number(values[key])])), id: id || makeId(), effects: catalog.readEffects(form, item.effects) });
        if (!updated.name) throw new Error('Informe o nome do item.');
        if (updated.consumable === 'sim' && updated.effects.some((effect) => effect.target === 'skill')) throw new Error('Escolha Equipamento para usar bônus de perícias.');
        if (id) list[list.indexOf(item)] = updated; else list.push(updated);
        if (id && Object.hasOwn(character.combat.equipment, id)) resourceChange(updated.consumable === 'sim' ? { kind: 'combat', op: 'unequip', id, name: updated.name } : { ...updated, kind: 'combat', op: 'equip' });
        refreshCatalogEffects(); dialog.close();
      });
      const form = dialog.querySelector('form');
      form.elements.weight.addEventListener('input', () => { const input = form.elements.weight; input.setCustomValidity(input.validity.stepMismatch ? 'A carga por unidade deve ser um número inteiro.' : ''); });
      catalog.wireTabs(form); catalog.wireEffects(form, editorHost, item.effects);
      return;
    }
    openForm(`${id ? 'Editar' : 'Adicionar'} ${config.one}`, field('name', 'Nome', item.name, 'text', { wide: true, required: true }) + fields, (values) => {
      if (!values.name.trim()) throw new Error('Digite um nome.');
      if (!id && list.length >= 200) throw new Error('Esta lista atingiu o limite de 200 registros.');
      const [normalized] = normalizeEntries([{ ...item, ...values, name: values.name.trim(), id: id || makeId() }], type);
      if (type === 'inventory' && id && Object.hasOwn(character.combat.equipment, id)) {
        resourceChange(normalized.consumable === 'sim' ? { kind: 'combat', op: 'unequip', id, name: normalized.name } : { kind: 'combat', op: 'equip', ...normalized });
      }
      if (id) list[list.indexOf(item)] = normalized;
      else list.push(normalized);
      if (page === 'sheet') renderPlay();
      else renderModule();
    });
  }

  function confirmAction(title, message, action) {
    openForm(title, `<p class="wide">${escapeHtml(message)}</p>`, action, 'Confirmar');
  }

  function editCampaign(id) {
    const existing = state.campaigns.find((item) => item.id === id);
    const campaign = existing || { name: '', notes: '' };
    openForm(existing ? 'Editar campanha' : 'Nova campanha', field('name', 'Nome', campaign.name, 'text', { wide: true, required: true }) + field('notes', 'Anotações', campaign.notes, 'textarea'), (values) => {
      if (!values.name.trim()) throw new Error('Digite o nome da campanha.');
      if (existing) Object.assign(existing, values, { name: values.name.trim() });
      else state.campaigns.push({ ...values, name: values.name.trim(), id: makeId() });
      renderModule();
      renderIdentity();
    });
  }

  function renderModule() {
    const area = $('#module');
    if (window.LimiarPlatform?.render(area, page)) return;
    const title = { agentes: 'Agentes', campanhas: 'Campanhas', ameacas: 'Ameaças', perfil: 'Perfil' }[page];
    let body = '';
    let action = '';
    if (page === 'agentes') {
      action = makeButton('Novo agente', 'agent-new', '', 'plus', 'primary');
      body = `<div class="entry-list">${state.characters.map((agent) => `<div class="local-agent-row">
        <button type="button" class="entry-card agent-card" data-action="agent" data-value="${escapeHtml(agent.id)}"><img src="${imageSource(agent.identity.avatar)}" alt=""><span><strong>${escapeHtml(agent.identity.name)}</strong><small class="entry-meta" style="display:block">${escapeHtml(agent.identity.class || 'Sem classe')} · Nível ${agent.progress.level}</small></span><span class="open-sheet">${icon('chevron-right')}</span></button>
        ${agent.cloud ? '' : `<button type="button" class="button agent-more" data-action="agent-more" data-value="${escapeHtml(agent.id)}" aria-haspopup="dialog" aria-label="Gerenciar ${escapeHtml(agent.identity.name)}">•••</button>`}
      </div>`).join('')}</div>`;
    } else if (page === 'campanhas') {
      action = makeButton('Nova campanha', 'campaign-edit', '', 'plus', 'primary');
      body = `<div class="campaign-grid">${state.campaigns.map((campaign) => {
        const linked = character.campaignId === campaign.id;
        const count = state.characters.filter((entry) => entry.campaignId === campaign.id).length;
        return `<article class="campaign-card panel"><div class="campaign-art"></div><div class="campaign-card-body"><h2>${escapeHtml(campaign.name)}</h2><p>${count} ${count === 1 ? 'agente' : 'agentes'} · Campanha local</p><div class="action-row">${makeButton('Acessar', 'local-campaign', campaign.id, 'map', 'primary')}${makeButton(linked ? 'Desvincular agente' : 'Vincular agente', 'campaign-link', campaign.id)}${smallButton('Editar campanha', 'campaign-edit', campaign.id, 'pencil')}</div></div></article>`;
      }).join('') || emptyState('Nenhuma campanha cadastrada', '', 'map')}</div>`;
    } else if (page === 'perfil') {
      action = makeButton('Editar perfil local', 'local-profile', '', 'pencil', 'primary');
      body = `<article class="panel entry-card"><h3>${escapeHtml(state.profile)}</h3><p>Preferências deste navegador</p>${makeButton('Baixar backup local', 'local-backup')}</article>`;
    } else {
      action = makeButton('Nova ameaça', 'entry', 'threats:', 'plus', 'primary');
      body = renderEntries('threats', 'Nenhuma ameaça cadastrada');
    }
    area.innerHTML = `<div class="breadcrumb"><button type="button" class="plain-button" data-action="page" data-value="sheet">${icon('chevron-left')} Voltar à ficha</button></div><div class="section-row module-heading"><h1>${title}</h1>${action}</div>${body}`;
  }

  function renderAll() {
    renderIdentity(); renderAttributes(); renderResources(); renderProgress(); renderDefense(); renderSkills(); renderTabs(); renderPlay(); renderHistory(); syncZoom(); syncAccent();
  }

  function pausePlayer() {
    const id = character.id;
    const session = state.liveSessions[id];
    if (!session) return;
    stopPlayerSocket?.();
    stopPlayerSocket = undefined;
    clearTimeout(syncing.get(id)?.timer);
    syncing.delete(id);
    if (session.platform) {
      persistCloudQueue(session);
      window.LimiarPlatform?.bindingClosed(id);
    } else pausedSessions[id] = session;
    delete state.liveSessions[id];
  }

  function openPage(next) {
    guide.reset();
    if (next !== 'sheet') {
      if (saveTimer !== undefined) saveNow();
      pausePlayer();
    }
    window.LimiarPlatform?.navigate(next, next === 'sheet' && state.liveSessions[character.id]?.platform);
    closeWizard?.(); closeWizard = null;
    page = next;
    $('#module').dataset.page = next;
    $('#sheet').hidden = page !== 'sheet';
    $('#module').hidden = page === 'sheet';
    $$('.nav-item').forEach((button) => {
      const active = button.dataset.value === (page === 'sheet' ? 'agentes' : page);
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (page === 'sheet') renderAll();
    else renderModule();
    window.scrollTo(0, 0);
  }

  function openAgent(id) {
    const selected = state.characters.find((agent) => agent.id === id);
    if (!selected) return;
    if (character !== selected) {
      if (saveTimer !== undefined) saveNow();
      if (character.id !== selected.id) pausePlayer();
    }
    character = selected;
    state.active = selected.id;
    if (location.hash.startsWith('#ficha=')) history.replaceState(null, '', location.href.split('#')[0]);
    tab = 'combate';
    diceInput = '';
    setColumn('character');
    openPage('sheet');
    connectPlayer();
    scheduleSave();
    if (location.hash.startsWith('#convite=')) readTableLink();
  }

  function deleteLocalAgent(id) {
    const agent = state.characters.find(item => item.id === id);
    if (embedded || !agent || agent.cloud || state.characters.filter(item => item.id === id).length !== 1) {
      return toast('Não foi possível identificar uma única ficha local.', true);
    }
    openDialog('Excluir agente', `<form>
      <p>Tem certeza de que deseja excluir o agente “${escapeHtml(agent.identity.name)}”? Todos os dados dessa ficha serão perdidos permanentemente.</p>
      <p class="form-error dice-error" role="alert"></p>
      <div class="form-actions">${makeButton('Cancelar', 'close-dialog')}<button type="submit" class="button danger">Excluir permanentemente</button></div>
    </form>`, () => {
      if (!state.characters.includes(agent)) throw new Error('A lista mudou. Abra a ficha novamente.');
      if (saveTimer !== undefined && !saveNow()) throw new Error('Não foi possível salvar as alterações. A ficha foi mantida.');
      const remaining = state.characters.filter(item => item !== agent);
      if (!remaining.some(item => !item.cloud)) remaining.push(freshExample());
      const active = agent === character ? remaining[0] : character;
      const history = state.history.filter(roll => roll.context !== id);
      // Primeiro persiste a remoção. Se o navegador recusar, a ficha continua aberta e intacta.
      const saved = JSON.parse(storageVersion || '{}');
      const sessions = { ...saved.liveSessions };
      delete sessions[id];
      try {
        writeLocal({ ...saved, active: active.id, history, liveSessions: sessions,
          characters: (saved.characters || []).filter(item => item?.id !== id) });
      } catch (error) {
        throw new Error(error.name === 'Error' ? error.message : 'Falha ao excluir. A ficha foi mantida neste dispositivo.');
      }
      if (agent === character) pausePlayer();
      delete state.liveSessions[id];
      delete pausedSessions[id];
      state.characters = remaining;
      state.history = history;
      state.active = active.id;
      character = active;
      dialog.close();
      openPage('agentes');
      toast('Agente excluído deste dispositivo.');
    });
  }

  function resetExample() {
    const example = character;
    if (example.cloud || example.id !== exampleId) return;
    const linked = () => state.liveSessions[exampleId] || pausedSessions[exampleId];
    if (linked()) return toast('Este exemplo está vinculado a uma mesa e não pode ser reiniciado.', true);
    confirmAction('Reiniciar ficha de exemplo?', `As alterações em “${example.identity.name}” e suas rolagens individuais serão apagadas. A ficha volta ao nível 1. As outras fichas e as campanhas serão preservadas.`, () => {
      const index = state.characters.indexOf(example);
      if (index < 0 || character !== example || linked()) throw new Error('A ficha mudou. Abra o exemplo novamente.');
      expandedInventory().clear();
      rememberInventory();
      state.characters[index] = freshExample();
      state.history = state.history.filter((roll) => roll.context !== exampleId || roll.owner !== panelOwner);
      showTrainedOnly = showFavoriteSkills = false;
      $('[data-action="skill-favorites"]').setAttribute('aria-pressed', 'false');
      $('#sheet-skill-search').value = '';
      for (const selector of ['#sheet-skill-attr', '#sheet-skill-rank']) $(selector).selectedIndex = 0;
      inventoryFilter = { search: '', category: '', favorite: false };
      for (const key of Object.keys(tabs)) tabScroll.delete(`${exampleId}:${key}`);
      openAgent(exampleId);
      saveNow();
      toast('Ficha de exemplo reiniciada.');
    });
  }

  function newAgent(onExit) {
    if (saveTimer !== undefined) saveNow();
    pausePlayer();
    window.LimiarPlatform?.navigate('criacao');
    page = 'criacao';
    $('#sheet').hidden = true;
    const root = $('#module');
    root.hidden = false;
    closeWizard?.();
    closeWizard = window.LimiarCriacao.open(root, { esc: escapeHtml, icon, fields: field, skills, toast, portal, editor:editorHost,
      draftOwner: portal?.owner || window.LimiarPlatform?.user?.id, player: () => portal?.name || window.LimiarPlatform?.user?.name || state.profile,
      exit: () => typeof onExit === 'function' ? onExit() : openPage('agentes') }, async (values) => {
      const fresh = initialAgent();
      fresh.id = makeId();
      fresh.identity = { name: values.name.trim(), player: values.player.trim(), age: values.age, origin: values.origin, class: values.className, avatar: values.avatar };
      fresh.attributes = values.attributes;
      fresh.trainingPlan = mechanics.validateTrainingPlan({ ...origins.classPicks(values), ...values.originPlan, selected:values.trained, origin:values.originSkills }, values.className,values.attributes.INT);
      fresh.skills = Object.fromEntries(skills.map(({ key }) => [key, { training: 0, manualTraining: 0, others: 0 }]));
      for (const key of ['appearance', 'personality', 'description', 'notes']) fresh[key] = values[key];
      if (values.chosenAbility) fresh.abilities = [motor.ability({ id: makeId(), ...values.chosenAbility }, rituals.rich, rituals.fromPlain)];
      mergeResourceSheet(fresh, rules.normalizeResourceSheet(fresh));
      if (values.originPlan) {
        const library = values.originPlan.originId === 'cultista-arrependido' ? await catalog.powerLibrary() : null;
        Object.assign(fresh,originSheet.apply(fresh,values.originPlan,makeId,library,true));
      }
      fresh.campaignId = '';
      if (portal) await portal.create(portalData(fresh));
      else if (window.LimiarPlatform?.user) await window.LimiarPlatform.createAgent(fresh);
      else { state.characters.push(fresh); openAgent(fresh.id); }
    });
  }

  function snapshot() {
    const data = structuredClone(character);
    delete data.resourceEvents;
    delete data.resourceArchive;
    return { version: 1, character: data, campaign: campaignFor() || null };
  }

  function importAgent(data) {
    if (!data?.character?.identity || !asText(data.character.identity.name)) throw new Error('O arquivo não contém uma ficha do Limiar.');
    const agent = normalizeAgent(data.character);
    agent.id = makeId();
    if (data.campaign && asText(data.campaign.name)) {
      let campaign = state.campaigns.find((item) => item.name === data.campaign.name);
      if (!campaign) {
        campaign = { id: makeId(), name: asText(data.campaign.name, 120), notes: asText(data.campaign.notes) };
        state.campaigns.push(campaign);
      }
      agent.campaignId = campaign.id;
    } else agent.campaignId = '';
    state.characters.push(agent);
    openAgent(agent.id);
  }

  let shareRead = 0;
  async function readSharedLink() {
    const sequence = ++shareRead;
    const hash = location.hash;
    if (!hash.startsWith('#ficha=')) return;
    history.replaceState(history.state, '', location.href.split('#')[0]);
    openDialog('Ficha compartilhada', '<p data-reading-sheet role="status">Conferindo a ficha…</p>');
    const pending = $('[data-reading-sheet]', dialog);
    const active = () => sequence === shareRead && pending.isConnected && dialog.open;
    try {
      const raw = await window.LimiarCompartilhar.parseLink(hash);
      if (!active()) return;
      const copy = normalizeAgent(raw);
      copy.id = makeId();
      copy.campaignId = '';
      const name = escapeHtml(copy.identity.name);
      const details = [copy.identity.class, `Nível ${copy.progress.level}`].filter(Boolean).map(escapeHtml).join(' · ');
      openDialog('Ficha compartilhada', `<form><h3>${name}</h3><p>${details}</p>
        <p>Ao abrir, você salva uma cópia independente neste navegador. Suas fichas atuais serão mantidas.</p>
        <p class="form-error" role="alert"></p><div class="form-actions">${makeButton('Cancelar', 'close-dialog')}
        <button type="submit" class="button primary">Abrir cópia</button></div></form>`, () => {
        if (state.characters.some((entry) => entry.id === copy.id)) return;
        state.characters.push(copy);
        if (!saveNow()) {
          state.characters.pop();
          throw new Error('Sem espaço para a cópia neste navegador. Faça um backup antes de liberar espaço.');
        }
        dialog.close();
        openAgent(copy.id);
        saveNow();
        toast('Cópia adicionada aos agentes deste navegador.');
      });
    } catch {
      if (!active()) return;
      const message = hash.startsWith('#ficha=2g.') && typeof DecompressionStream !== 'function'
        ? 'Abra este link em um navegador atualizado ou peça a ficha em JSON.'
        : 'O link da ficha está inválido ou incompleto. Peça um novo link ou o arquivo JSON.';
      openDialog('Não foi possível abrir a ficha', `<p role="alert">${message}</p><div class="form-actions">${makeButton('Entendi', 'close-dialog')}</div>`);
    }
  }

  function refreshPlayer(agentId) {
    const session = state.liveSessions[agentId];
    if (!session) return;
    const request = session.platform ? apiClient.api(`platform/characters/${session.platform}/connection`).then(({ connection }) => connection) : apiClient.api(`sheets/${session.id}`, { token: session.ownerToken });
    return request.then((result) => {
      if (result && state.liveSessions[agentId] === session) updatePlayer(agentId, result);
      else if (result === null && session.platform) disconnectCampaignSheet(agentId, session);
    }).catch(() => {});
  }

  function disconnectCampaignSheet(agentId, session) {
    if (state.liveSessions[agentId] !== session) return;
    const agent = state.characters.find((item) => item.id === agentId);
    const pending = session.queue.length;
    session.queue.length = 0;
    persistCloudQueue(session);
    delete state.liveSessions[agentId];
    if (agent && session.base?.sheet) mergeResourceSheet(agent, session.base.sheet);
    window.LimiarPlatform?.bindingClosed(agentId);
    if (character === agent) { stopPlayerSocket?.(); refreshResources(true); }
    if (pending) toast('As alterações pendentes da mesa foram canceladas após a desvinculação.', true);
  }

  function updatePlayer(agentId, result) {
    const session = state.liveSessions[agentId];
    const agent = state.characters.find(({ id }) => id === agentId);
    if (!session || !agent || !result.sheet || result.version < session.base.version) return;
    session.base = { version: result.version, sheet: result.sheet, events: result.events || [] };
    let { sheet, events } = session.base;
    for (const item of session.queue) {
      const id = `${session.id}:${item.id}`;
      if (events.some((event) => event.id === id)) continue;
      try {
        const change = rules.applyResourceCommand(sheet, item.command, events);
        sheet = change.sheet;
        if (change.event) events = [...events, { ...change.event, id, at: new Date().toISOString() }];
      } catch { /* Enviar a operação preserva a resposta de validação do servidor. */ }
    }
    mergeResourceSheet(agent, sheet);
    agent.resourceEvents = events.slice(-120);
    if (agent === character && page === 'sheet') refreshResources(true);
    scheduleSave();
  }

  function queueFlush(agentId, delay) {
    if (!apiClient.available) return;
    if (!syncing.has(agentId)) syncing.set(agentId, { busy: false, attempts: 0 });
    const job = syncing.get(agentId);
    if (job.busy) return;
    clearTimeout(job.timer);
    job.timer = setTimeout(() => flushPlayer(agentId, job), delay);
  }

  async function flushPlayer(agentId, job) {
    const session = state.liveSessions[agentId];
    if (!session || job.busy || !session.queue.length) return;
    job.busy = true;
    let delay = 0;
    try {
      let conflicts = 0;
      while (session.queue.length && state.liveSessions[agentId] === session) {
        const item = session.queue[0];
        item.version ??= session.base.version;
        persistCloudQueue(session);
        try {
          const result = await window.LimiarMesa.update(session, item);
          if (state.liveSessions[agentId] !== session) return;
          job.attempts = 0;
          session.queue.shift();
          persistCloudQueue(session);
          updatePlayer(agentId, result);
        } catch (error) {
          if (state.liveSessions[agentId] !== session) return;
          if (error.data?.code === 'STALE_VERSION') {
            updatePlayer(agentId, error.data);
            item.version = session.base.version;
            if (++conflicts < 4) continue;
          } else if ([400, 409, 422].includes(error.status)) {
            session.queue.shift();
            updatePlayer(agentId, session.base);
            toast(error.message, true);
            continue;
          }
          delay = [401, 403, 404].includes(error.status) || job.attempts >= 3 ? -1 : apiClient.retryDelay(job.attempts++);
          if (delay < 0) toast(error.message, true);
          break;
        }
      }
    } finally {
      job.busy = false;
      if (state.liveSessions[agentId] === session) {
        persistCloudQueue(session);
        if (session.queue.length && delay >= 0) queueFlush(agentId, delay);
        else if (!session.queue.length) {
          await refreshPlayer(agentId);
          const agent = state.characters.find((item) => item.id === agentId);
          if (agent?.cloud && agent !== character) window.LimiarPlatform?.saveAgent(agent);
        }
        scheduleSave();
      }
    }
  }

  function connectPlayer() {
    stopPlayerSocket?.();
    const agentId = character.id;
    const session = state.liveSessions[agentId];
    if (!apiClient.available || !session) return;
    if (session.platform) {
      stopPlayerSocket = platformEvents(session.tableId, async (detail) => {
        if (detail?.revoked) return disconnectCampaignSheet(agentId, session);
        await Promise.all([refreshPlayer(agentId), refreshEncounter(agentId)]);
        if (!detail?.campaignId && state.liveSessions[agentId] === session && session.queue.length) queueFlush(agentId, 0);
      });
      refreshPlayer(agentId); refreshEncounter(agentId);
      if (session.queue.length) queueFlush(agentId, 0);
      return;
    }
    stopPlayerSocket = window.LimiarMesa.subscribe({ tableId: session.tableId, sheetId: session.id, token: session.ownerToken }, (event) => {
      if (event.type === 'ready' || (event.type === 'sheet.updated' && event.version > session.base.version)) refreshPlayer(agentId);
      if (event.type === 'ready' || event.type === 'encounter.updated') refreshEncounter(agentId);
      if (event.type === 'ready' && session.queue.length) queueFlush(agentId, 0);
    });
    refreshPlayer(agentId);
    refreshEncounter(agentId);
    if (session.queue.length) queueFlush(agentId, 0);
  }

  async function refreshEncounter(agentId) {
    const session = state.liveSessions[agentId];
    if (!session) return;
    try {
      const encounter = session.platform ? (await apiClient.api(`platform/campaigns/${session.tableId}/mesa`)).encounter : await apiClient.api(`tables/${session.tableId}/encounter?sheetId=${session.id}`, { token: session.ownerToken });
      if (state.liveSessions[agentId] !== session || encounter.version < (session.encounter?.version ?? -1)) return;
      session.encounter = encounter;
      if (character.id === agentId) renderCombatAutomation();
    } catch { /* O estado será atualizado quando o WebSocket reconectar. */ }
  }

  function attachPlayer(agent, result) {
    if (!state.characters.includes(agent)) return;
    state.liveSessions[agent.id] = {
      id: result.id, tableId: result.tableId, tableName: result.tableName, ownerToken: result.ownerToken,
      masterToken: result.masterToken, inviteToken: result.inviteToken, queue: [],
      base: { version: result.version, sheet: result.sheet, events: result.events },
    };
    if (agent.resourceEvents.length) agent.resourceArchive = [...(agent.resourceArchive || []), ...agent.resourceEvents].slice(-120);
    updatePlayer(agent.id, result);
    if (agent === character) connectPlayer();
    saveNow();
  }

  function liveSubmission(path, token) {
    let payload;
    let key;
    return (data) => {
      const next = JSON.stringify(data);
      if (payload !== next) { payload = next; key = makeId(); }
      return apiClient.api(path, { token, method: 'POST', key, data });
    };
  }

  async function manageTable() {
    if (apiClient.staticHost) {
      openDialog('Mesa ao vivo', `<p>${escapeHtml(apiClient.staticMessage)}</p>`);
      return;
    }
    if (character.cloud) {
      if (state.liveSessions[character.id]?.platform) return window.LimiarPlatform.leavePlay();
      return window.LimiarPlatform.playCampaign(character.id);
    }
    const selected = character;
    if (apiClient.available) {
      try { await apiClient.loadTable(); } catch (error) { toast(error.message, true); return; }
    }
    if (selected !== character || page !== 'sheet') return;
    if (!state.liveSessions[character.id] && pausedSessions[character.id]) {
      state.liveSessions[character.id] = pausedSessions[character.id];
      delete pausedSessions[character.id];
      connectPlayer();
    }
    const session = state.liveSessions[character.id];
    if (session && apiClient.available) {
      const base = location.href.split('#')[0];
      const masterUrl = `${base}#mesa=${session.tableId}.${session.masterToken}`;
      const inviteUrl = `${base}#convite=${session.tableId}.${session.inviteToken}`;
      const controlUrl = `${base}#controle=${session.tableId}.${session.controlToken}`;
      const controlLink = session.controlToken ? `<label class="field"><span>Link de controle do encontro</span><input class="text-input" readonly value="${escapeHtml(controlUrl)}" data-select-link></label>` : '';
      const controlButton = session.controlToken ? `<a class="button primary" href="${escapeHtml(controlUrl)}" target="_blank" rel="noopener noreferrer">Abrir controle de encontro</a>` : makeButton('Ativar controle do encontro', 'create-control', '', 'swords', 'primary');
      const links = session.masterToken ? `<label class="field"><span>Link do mestre · acesso de leitura</span><input class="text-input" readonly value="${escapeHtml(masterUrl)}" data-select-link></label><label class="field"><span>Convite de jogador</span><input class="text-input" readonly value="${escapeHtml(inviteUrl)}" data-select-link></label>${controlLink}<div class="form-actions"><a class="button" href="${escapeHtml(masterUrl)}" target="_blank" rel="noopener noreferrer">Abrir painel do mestre</a>${controlButton}</div>` : '';
      openDialog(session.tableName || 'Mesa ao vivo', `<p>${session.queue.length ? `${session.queue.length} alterações aguardando sincronização.` : 'Vida, Determinação e os dados usados nas fórmulas estão vinculados a esta mesa.'}</p>${links}`);
      return;
    }
    if (!apiClient.available) {
      openDialog('Mesa ao vivo', '<p>Abra o site do servidor Limiar para compartilhar as barras em tempo real.</p>');
      return;
    }
    const name = campaignFor()?.name || '';
    const agent = character;
    const create = liveSubmission('tables');
    openDialog('Criar mesa ao vivo', `<p>O link do mestre dá acesso de leitura às fichas vinculadas. O convite permite que cada jogador vincule e edite a própria ficha.</p><form>${field('name', 'Nome da mesa', name, 'text', { required: true })}<p class="form-error dice-error" role="alert"></p><div class="form-actions"><button class="button primary" type="submit">Criar mesa</button></div></form>`, (values) => submitLive(() => create({ name: values.name, sheet: rules.normalizeResourceSheet(agent) }), (result, stillOpen) => {
      attachPlayer(agent, result);
      if (agent === character && stillOpen) manageTable();
    }));
  }

  async function submitLive(send, success) {
    const submit = $('button[type="submit"]', dialog);
    const errorField = $('.form-error', dialog);
    if (submit.disabled) return;
    submit.disabled = true;
    try { const result = await send(); success(result, dialog.open && submit.isConnected); }
    catch (error) {
      if (errorField?.isConnected && (error.transient || error.data?.code === 'TABLE_UNAVAILABLE')) {
        apiClient.tableFailure(errorField, submit, () => dialog.close());
      } else if (errorField?.isConnected) errorField.textContent = error.message;
      else toast(error.message, true);
    }
    finally { submit.disabled = false; }
  }

  async function createControl() {
    const session = state.liveSessions[character.id];
    const button = $('[data-action="create-control"]', dialog);
    if (!session || !button || button.disabled) return;
    button.disabled = true;
    session.controlRequest ??= makeId();
    try {
      const result = await apiClient.api(`tables/${session.tableId}/control`, { token: session.ownerToken, method: 'POST', data: {}, key: session.controlRequest });
      session.controlToken = result.controlToken;
      delete session.controlRequest;
      saveNow();
      if (button.isConnected && dialog.open) manageTable();
    } catch (error) { toast(error.message, true); }
    finally { button.disabled = false; }
  }

  function encounterPanel(view, rows) {
    const encounter = view.data?.encounter;
    if (!encounter) return '';
    const { state: combatState, events } = encounter;
    const { status, round, activeId, participants } = combatState;
    const manage = view.data.canManageEncounter;
    const modeLabel = { setup: 'Preparação', active: `Rodada ${round}`, finished: `Encerrado · rodada ${round}` }[status];
    const actions = manage ? {
      setup: makeButton('Adicionar NPC', 'encounter-form', 'npc', 'plus') + (participants.length ? makeButton('Rolar iniciativas', 'encounter-command', 'roll', 'die') + makeButton('Iniciar encontro', 'encounter-command', 'start', 'swords', 'primary') : ''),
      active: makeButton('Próximo turno', 'encounter-command', 'advance', 'arrow-up-right', 'primary') + makeButton('Turno anterior', 'encounter-command', 'previous', 'undo') + makeButton('Resetar turnos', 'encounter-command', 'restart-turns', 'undo') + makeButton('Encerrar encontro', 'encounter-command', 'finish'),
      finished: makeButton('Novo encontro', 'encounter-command', 'reset', 'plus', 'primary'),
    }[status] : status === 'active' && view.data.canAdvance ? makeButton('Próximo turno', 'encounter-command', 'advance', 'arrow-up-right', 'primary') : '';
    const roster = participants.map((entry) => {
      const agent = rows.find(({ id }) => id === entry.id)?.sheet;
      const hp = agent ? rules.resourceValues(agent).hp : entry.hp;
      const isActive = activeId === entry.id;
      const title = agent?.identity.name || entry.name;
      const detail = `<small>${entry.model ? `Ameaça · VD ${entry.model.vd}` : entry.kind === 'npc' ? 'NPC' : 'Agente'}${hp ? ` · Vida ${hp.current}/${hp.max}` : ''}</small>`;
      const controls = !manage ? '' : status === 'setup' ? smallButton(`Iniciativa de ${title}`, 'encounter-form', `initiative:${entry.id}`, 'pencil') + smallButton(`Remover ${title}`, 'encounter-command', `remove:${entry.id}`, 'close') :
        status === 'active' ? (entry.model ? '' : smallButton(`Dano em ${title}`, 'encounter-form', `damage:${entry.id}`, 'swords') + smallButton(`Cura em ${title}`, 'encounter-form', `heal:${entry.id}`, 'heart')) + (entry.model || entry.kind === 'agent' ? smallButton(`Condição em ${title}`, 'encounter-form', `condition-add:${entry.id}`, 'spark') : '') : '';
      const modelControls = manage && view.platform && entry.model ? makeButton('Ficha da criatura', 'encounter-creature', entry.id, 'eye', 'outline-accent') : '';
      return `<li class="${isActive ? 'active-turn' : ''}"><span class="initiative-score" aria-label="Iniciativa">${entry.initiative ?? '—'}</span><div><strong>${escapeHtml(title)}</strong>${detail}</div>${isActive ? '<span class="active-turn-label">Em turno</span>' : ''}<div class="entry-actions">${modelControls}${controls}</div></li>`;
    }).join('');
    return `<section class="encounter-board"><div class="section-row"><h3 class="play-section-title">${icon('swords')}Encontro</h3><span class="combat-budget">${modeLabel}</span></div>
      ${roster ? `<ol class="encounter-roster">${roster}</ol>` : '<p class="play-note">Nenhum participante no encontro.</p>'}<div class="combat-actions">${actions}</div>
      ${events.length ? `<details class="encounter-log"><summary>Registro do encontro</summary><ol>${events.map((event) => `<li>${escapeHtml(event.message)}</li>`).join('')}</ol></details>` : ''}</section>`;
  }

  function applyEncounterResponse(view, encounter) {
    if (view.data && encounter.version >= view.data.encounter.version) view.data.encounter = encounter;
    if (masterView === view) renderMasterView();
  }

  function sendEncounter(view, command, key) {
    return apiClient.api(view.platform ? `platform/campaigns/${view.tableId}/mesa` : `tables/${view.tableId}/encounter`, { method: 'PATCH', token: view.token, key,
      data: { expectedVersion: view.data.encounter.version, command } });
  }

  async function encounterCommand(value) {
    const [op, id] = value.split(':');
    const view = masterView;
    if ((!view?.data?.canManageEncounter && !(op === 'advance' && view?.data?.canAdvance)) || view.busy) return;
    view.busy = true;
    if (op==='restart-turns' && !window.confirm('Reiniciar a primeira rodada e restaurar os limites por turno? Os saldos, a iniciativa e as condições serão mantidos.')) {view.busy=false;return;}
    try { applyEncounterResponse(view, await sendEncounter(view, { op, id, ...(op==='restart-turns'?{confirmed:true}:{}) }, makeId())); }
    catch (error) {
      if (error.data?.encounter) applyEncounterResponse(view, error.data.encounter);
      toast(error.message, true);
    } finally { view.busy = false; }
  }

  function editEncounter(value) {
    const [kind, id] = value.split(':');
    const view = masterView;
    if (!view?.data?.canManageEncounter) return;
    const selected = view.data.encounter.state.participants.find((entry) => entry.id === id);
    const rolled = kind === 'roll-damage' && view.data.rolls.find((entry) => String(entry.id) === id && entry.category === 'damage');
    if (kind !== 'npc' && !selected && !rolled) return;
    const names = { npc: 'Adicionar NPC', initiative: 'Ajustar iniciativa', damage: 'Aplicar dano', heal: 'Aplicar cura', 'condition-add': 'Aplicar condição', 'roll-damage': `Aplicar dano rolado · ${rolled?.total ?? 0}` };
    const targets = view.data.encounter.state.participants.map((entry) => [entry.id, entry.name]);
    const fields = kind === 'condition-add' ? conditionFields() : rolled ? selectField('id', 'Alvo', targets, targets[0]?.[0]) + field('reduction', 'Redução', 0, 'number', { max: 999999, required: true }) :
      kind === 'npc' ? field('name', 'Nome do NPC', '', 'text', { required: true, wide: true }) +
      field('hp', 'Vida máxima', 10, 'number', { min: 1, max: 999999, required: true }) + field('agility', 'Agilidade', 1, 'number', { max: 20, required: true }) + field('bonus', 'Bônus de iniciativa', 0, 'number', { min: -198, max: 198, required: true }) + `<details class="wide"><summary>Proteções por tipo de dano</summary>${damageProfileFields({})}</details>` :
      kind === 'initiative' ? field('value', 'Iniciativa', selected.initiative ?? 0, 'number', { min: -200, required: true, wide: true }) :
        field('amount', kind === 'damage' ? 'Dano' : 'Cura', 1, 'number', { min: 1, max: 999999, required: true }) + (kind === 'damage' ? field('reduction', 'Redução', 0, 'number', { max: 999999, required: true }) : '');
    let last;
    let requestKey;
    openDialog(selected ? `${names[kind]} · ${selected.name}` : names[kind], `<form><div class="form-grid">${fields}</div><p class="form-error dice-error" role="alert"></p><div class="form-actions">${makeButton('Voltar à mesa', 'master-back')}<button class="button primary" type="submit">Aplicar</button></div></form>`, (input) => {
      const command = { op: kind === 'npc' ? 'add-npc' : kind, id };
      if (kind === 'condition-add') command.effect = conditionEffect(input);
      else {
        if (rolled) command.rollId = rolled.id;
        for (const [key, item] of Object.entries(input)) if (!key.includes('-')) command[key] = ['name', 'id'].includes(key) ? item : Number(item);
        if (kind === 'npc') command.damageProfile = readDamageProfile(input);
      }
      const fingerprint = JSON.stringify([view.data.encounter.version, command]);
      if (last !== fingerprint) { requestKey = makeId(); last = fingerprint; }
      submitLive(async () => {
        try { return await sendEncounter(view, command, requestKey); }
        catch (error) { if (error.data?.encounter) applyEncounterResponse(view, error.data.encounter); throw error; }
      }, (result, stillOpen) => {
        applyEncounterResponse(view, result);
        if (stillOpen) showMaster({ token: view.token, tableId: view.tableId, platform: view.platform });
      });
    });
  }

  function renderMasterView() {
    const body = $('#master-content', dialog);
    if (!body || !masterView) return;
    const rows = masterView.data?.sheets || [];
    const enc = masterView.data?.encounter?.state;
    const rolls = masterView.data?.rolls || [];
    const lastDamage = rolls.find((roll) => roll.category === 'damage' && roll.total > 0);
    const applyRoll = lastDamage && enc?.status === 'active' && masterView.data.canManageEncounter ?
      `<div class="combat-actions">${makeButton(`Aplicar dano rolado (${lastDamage.total})`, 'encounter-form', `roll-damage:${lastDamage.id}`, 'swords', 'outline-accent')}</div>` : '';
    const rollHistory = rolls.length ? `${applyRoll}<details class="encounter-log"><summary>Rolagens da mesa</summary>${rollList(rolls.slice(0, 12).map((roll) => ({ ...roll, label: `${roll.agent} · ${roll.label}` })))}</details>` : '';
    body.innerHTML = `<p>${escapeHtml(masterView.error || [masterView.data?.tableName, masterView.connected ? 'Conectado ao vivo' : window.LimiarMesa.labels[masterView.state || 'connecting']].filter(Boolean).join(' · '))}</p>
      ${encounterPanel(masterView, rows)}
      <div class="entry-list">${rows.map(({ id, sheet, version }) => {
        const values = rules.resourceValues(sheet);
        const add = masterView.data.canManageEncounter && enc?.status === 'setup' && !enc.participants.some((entry) => entry.id === id);
        return `<article class="entry-card"><div class="section-row"><h3>${escapeHtml(sheet.identity.name)}</h3><div class="entry-actions">${add ? makeButton('Adicionar ao encontro', 'encounter-command', `add-agent:${id}`, 'plus') : ''}${!masterView.platform ? smallButton('Ver histórico de ' + sheet.identity.name, 'master-history', id, 'history') : ''}</div></div><div class="entry-meta">${escapeHtml(sheet.identity.class || 'Sem classe')} · Nível ${sheet.progress.level} · v${version}</div><p>Vida ${values.hp.current}/${values.hp.max} · Determinação ${values.determination.current}/${values.determination.max}</p></article>`;
      }).join('')}</div>${rollHistory}${masterView.roll ? `<p class="play-note">${escapeHtml(masterView.roll)}</p>` : ''}`;
  }

  function showMaster(credentials) {
    stopMasterSocket?.();
    const view = { ...credentials, connected: false };
    masterView = view;
    openDialog('Painel do mestre', '<div id="master-content" aria-live="polite"><p>Conectando à mesa…</p></div>');
    const refresh = async () => {
      try {
        const next = await apiClient.api(view.platform ? `platform/campaigns/${view.tableId}/mesa` : `tables/${view.tableId}`, { token: view.token });
        if (view.data?.encounter.version > next.encounter.version) next.encounter = view.data.encounter;
        const prior = new Map((view.data?.sheets || []).map((item) => [item.id, item]));
        next.sheets = next.sheets.map((item) => prior.get(item.id)?.version > item.version ? prior.get(item.id) : item);
        view.data = next;
        view.error = '';
      }
      catch (error) {
        if (view.platform && [401, 403, 404].includes(error.status)) { view.data = undefined; view.roll = undefined; stopMasterSocket?.(); }
        view.error = error.message;
      }
      if (masterView === view) renderMasterView();
    };
    refresh();
    if (view.platform) {
      const status = () => {
        view.state = window.LimiarPlatform.connectionState;
        view.connected = view.state === 'connected';
        if (masterView === view) renderMasterView();
      };
      status();
      window.addEventListener('limiar-connection', status);
      const unsubscribe = platformEvents(view.tableId, (detail) => {
        if (detail?.revoked) { view.data = undefined; view.roll = undefined; if (masterView === view) { dialog.close(); dialog.replaceChildren(); masterView = undefined; } stopMasterSocket?.(); return; }
        refresh();
      });
      stopMasterSocket = () => { unsubscribe(); window.removeEventListener('limiar-connection', status); };
      return;
    }
    stopMasterSocket = window.LimiarMesa.subscribe(credentials, (event) => {
      if (['ready', 'sheet.updated', 'encounter.updated', 'roll.created'].includes(event.type)) refresh();
      if (event.type === 'roll.created') { view.roll = `${event.agent} · ${event.label || event.roll.formula} = ${event.roll.total}`; renderMasterView(); }
    }, (connected, state) => { view.connected = connected; view.state = state; renderMasterView(); });
  }

  function platformEvents(id, callback) {
    const handle = (event) => { if (!event.detail?.campaignId || event.detail.campaignId === id) callback(event.detail); };
    window.addEventListener('limiar-live', handle);
    return () => window.removeEventListener('limiar-live', handle);
  }

  async function readTableLink() {
    if (!apiClient.available) return;
    const link = location.hash.match(/^#(mesa|controle|convite)=([\da-f-]{36})\.([\w-]{43})$/);
    if (!link) return;
    try { await apiClient.loadTable(); } catch (error) { toast(error.message, true); return; }
    if (location.hash !== link[0]) return;
    const [, role, tableId, token] = link;
    if (role !== 'convite') { showMaster({ tableId, token }); return; }
    if (state.liveSessions[character.id] || pausedSessions[character.id]) { toast('A ficha atual já está vinculada a uma mesa. Selecione outro agente para aceitar o convite.', true); return; }
    const agent = character;
    const join = liveSubmission(`tables/${tableId}/sheets`, token);
    openDialog('Convite de jogador', `<form><p>Vincular ${escapeHtml(agent.identity.name)} à mesa e compartilhar seus recursos com o mestre?</p><p class="form-error dice-error" role="alert"></p><div class="form-actions"><button class="button primary" type="submit">Vincular ficha</button></div></form>`, () => submitLive(
      () => join({ sheet: rules.normalizeResourceSheet(agent) }),
      (result, stillOpen) => { attachPlayer(agent, result); if (location.hash === link[0]) history.replaceState(null, '', location.href.split('#')[0]); if (agent === character && stillOpen) manageTable(); },
    ));
  }

  function exportAgent() {
    downloadSheet(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }), character.identity.name);
  }

  function downloadSheet(file, name) {
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-').toLowerCase() || 'agente'}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function shareAgent() {
    const agent = character;
    const share = window.LimiarCompartilhar;
    openDialog('Compartilhar ficha', `<section class="sheet-sharing">
      <p><strong>${escapeHtml(agent.identity.name)}</strong></p>
      <p>Qualquer pessoa com o link ou o arquivo pode salvar uma cópia independente. A campanha e o histórico ficam de fora.</p>
      <label class="checkline"><input type="checkbox" data-personal> Incluir nome do jogador e anotações da ficha</label>
      <div data-link-area></div><p role="status" data-share-status></p><output aria-live="polite"></output>
      <div class="form-actions"><button type="button" class="button" data-download>Baixar JSON</button>
      <button type="button" class="button" data-send hidden>Compartilhar…</button>
      <button type="button" class="button primary" data-copy hidden>${icon('copy')}Copiar link</button></div>
    </section>`);
    const root = $('.sheet-sharing', dialog);
    const personal = $('[data-personal]', root);
    const area = $('[data-link-area]', root);
    const status = $('[data-share-status]', root);
    const feedback = $('output', root);
    const download = $('[data-download]', root);
    const send = $('[data-send]', root);
    const copy = $('[data-copy]', root);
    let revision = 0;
    let file;
    let payload;
    async function refresh() {
      const current = ++revision;
      copy.hidden = send.hidden = true;
      area.replaceChildren();
      feedback.textContent = '';
      status.textContent = 'Preparando a cópia…';
      const snapshot = share.snapshot(agent, personal.checked);
      file = new File([JSON.stringify(snapshot)], 'ficha-limiar.json', { type: 'application/json' });
      download.disabled = file.size > 6000000;
      let result;
      try { result = await share.makeLink(snapshot, location); }
      catch { result = { link: '' }; }
      if (revision !== current || !root.isConnected || !dialog.open) return;
      const notes = [];
      if (result.link) {
        area.innerHTML = '<label class="field"><span>Link da ficha</span><input id="share-link" class="text-input" readonly spellcheck="false"></label>';
        const input = $('#share-link', area);
        input.value = result.link;
        input.addEventListener('click', () => input.select());
        copy.hidden = false;
        if (result.omitted) notes.push(download.disabled ? 'O link não inclui imagens.' : 'As imagens estão apenas no arquivo JSON.');
        if (result.link.length > 2000 && !download.disabled) notes.push('Se o aplicativo cortar o link, envie o JSON.');
      } else notes.push('Não foi possível gerar um link para esta ficha.');
      if (download.disabled) notes.push('O arquivo excede 6 MB. Reduza as imagens para exportar.');
      else if (!result.link || result.omitted || result.link.length > 2000) notes.push('Para abrir o arquivo, use Configurações da ficha → Importar JSON.');
      status.textContent = notes.join(' ');
      if (typeof navigator.share === 'function') {
        const files = { files: [file] };
        const supported = (data) => {
          try { return typeof navigator.canShare === 'function' ? navigator.canShare(data) : Boolean(data.url); }
          catch { return false; }
        };
        const useFile = (!result.link || result.omitted || result.link.length > 2000) && !download.disabled && supported(files);
        payload = useFile ? files : { url: result.link };
        send.textContent = useFile ? 'Enviar JSON' : 'Enviar link';
        send.hidden = !useFile && (!result.link || !supported(payload));
      }
    }
    personal.addEventListener('change', refresh);
    download.addEventListener('click', () => downloadSheet(file, agent.identity.name));
    copy.addEventListener('click', async () => {
      const input = $('#share-link', area);
      const message = await copyLink(input);
      if (input?.isConnected) feedback.textContent = message;
    });
    send.addEventListener('click', async () => {
      try { await navigator.share(payload); }
      catch (error) { if (error.name !== 'AbortError') feedback.textContent = 'Não foi possível enviar. Use as outras opções de compartilhamento.'; }
    });
    refresh();
  }

  async function copyLink(input) {
    if (!input?.value) return;
    try { await navigator.clipboard.writeText(input.value); }
    catch {
      if (!input.isConnected) return;
      input.focus();
      input.select();
      input.setSelectionRange(0, input.value.length);
      try { if (document.execCommand('copy')) return 'Link copiado.'; } catch { /* Permite cópia manual. */ }
      return 'Link selecionado. Use Copiar no menu ou Ctrl+C.';
    }
    return 'Link copiado.';
  }

  async function updateAvatar(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024) {
      return toast('Escolha uma imagem JPG, PNG ou WebP de até 6 MB.', true);
    }
    let image;
    try {
      image = await createImageBitmap(file);
      const ratio = Math.min(1, 480 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      character.identity.avatar = canvas.toDataURL('image/webp', .85);
      renderIdentity();
      scheduleSave();
      if ($('#avatar-file', dialog)) showGallery();
    } catch { toast('Não foi possível abrir essa imagem.', true); }
    finally { image?.close(); }
  }

  function showGallery() {
    openDialog('Retrato do agente', `<img class="gallery-image" src="${imageSource(character.identity.avatar)}" alt="Retrato de ${escapeHtml(character.identity.name)}"><label class="field"><span>Enviar imagem JPG, PNG ou WebP</span><input type="file" id="avatar-file" accept="image/jpeg,image/png,image/webp"></label>${character.identity.avatar ? `<div class="form-actions">${makeButton('Restaurar retrato', 'avatar-reset')}</div>` : ''}`);
  }

  function editOrigin() {
    const agent = character;
    originUI.open(editorHost,agent,(plan,library)=>{
      if (agent !== character) throw new Error('Abra a biblioteca na ficha atual.');
      const changes = originSheet.apply(agent,plan,makeId,library);
      const session = state.liveSessions[agent.id];
      if (session && !session.platform) {
        if (session.queue.length >= 100) throw new Error('Aguarde a sincronização antes de trocar a origem.');
        session.queue.push({id:makeId(), command:{kind:'progression',patch:{trainingPlan:changes.trainingPlan,catalogEffects:changes.effectSources}}});
        queueFlush(agent.id,350);
      }
      // Um desfazer anterior à troca restauraria o máximo ou o treino da outra origem.
      if (!session && agent.resourceEvents.length && agent.trainingPlan?.originId !== changes.trainingPlan?.originId) {
        agent.resourceArchive=[...agent.resourceArchive,...agent.resourceEvents].slice(-120);
        agent.resourceEvents=[];
      }
      Object.assign(agent,changes);
      refreshResources(true);
      scheduleSave();
      toast(plan ? 'Origem confirmada · ' + agent.identity.origin : 'Origem retirada.');
    });
  }

  function editIdentity() {
    const identity = character.identity;
    const selected = origins.current(character);
    openForm('Editar identidade', field('name', 'Personagem', identity.name, 'text', { required: true }) +
      fieldsFrom(identity, [['player', 'Jogador'], ...(!selected ? [['origin','Origem']] : []), ['class', 'Classe']]) +
      makeButton(selected ? 'Trocar origem · ' + selected.name : 'Biblioteca de origens','origin-library','','book'), (values) => {
      if (portal && values.name.trim().length > 100) throw new Error('O nome na conta pode ter até 100 caracteres.');
      if (!values.name.trim()) throw new Error('Digite o nome do personagem.');
      return applyTrainingProgress({ name: values.name, className: values.class }, () => {
        Object.assign(identity, { player: values.player, origin: selected?.name || values.origin }); renderIdentity(); scheduleSave();
      });
    });
  }

  function editAttributes() {
    const fields = Object.entries(abilities).map(([key, label]) => {
      const value = motor.attribute(character, key);
      return `<fieldset class="attribute-edit wide"><legend>${label} · final ${value.total}</legend><div class="form-grid">${field(key, label, value.base, 'number', { max: 99, required: true })}${field(`${key}-manual`, `Ajuste manual de ${key}`, value.manual, 'number', { min: -999, max: 999 })}${field(`${key}-penalty`, `Penalidade de ${key}`, value.penalty, 'number')}</div>${value.lines.map(({ group, value }) => `<small>${escapeHtml(group)} ${value > 0 ? '+' : ''}${value}</small>`).join('')}</fieldset>`;
    }).join('') + selectField('graphScale', 'Escala do gráfico', [['0', 'Dinâmica'], ['5', 'Fixa · 5'], ['20', 'Fixa · 20'], ['50', 'Fixa · 50'], ['99', 'Fixa · 99']], String(character.graphScale || 0));
    openForm('Editar atributos', fields, (values) => {
      const attributes = Object.fromEntries(Object.keys(abilities).filter((key) => Number(values[key]) !== character.attributes[key]).map((key) => [key, Number(values[key])]));
      const attributeAdjustments = Object.fromEntries(Object.keys(abilities).map((key) => [key, { manual: Number(values[`${key}-manual`]), penalty: Number(values[`${key}-penalty`]) }]));
      return applyTrainingProgress({ attributes, attributeAdjustments, graphScale: Number(values.graphScale) });
    });
  }

  function applyTrainingProgress(patch, complete) {
    const intellect = rules.trainingIntellect({ ...character, attributes: { ...character.attributes, ...patch.attributes }, attributeAdjustments: patch.attributeAdjustments || character.attributeAdjustments });
    const className = patch.className ?? character.identity.class;
    const plan = character.trainingPlan && mechanics.skillAllowance(className, intellect, character.trainingPlan);
    if (!plan || plan.remaining >= 0) { resourceChange({ kind: 'progression', patch }, true); complete?.(); return true; }
    openDialog('Revisar perícias de livre escolha', `<form><p>O novo limite permite ${plan.selectable} escolhas. Desmarque ${-plan.remaining} perícia(s). Os treinos automáticos e adicionais serão preservados.</p><div class="wizard-skills">${plan.chosen.map((key) => `<label class="wizard-skill"><input name="keep" type="checkbox" value="${key}" checked>${escapeHtml(mechanics.skillIndex.get(key).name)}</label>`).join('')}</div><p class="form-error" role="alert"></p><div class="form-actions">${makeButton('Cancelar', 'close-dialog')}<button type="submit" class="button primary">Aplicar distribuição</button></div></form>`, () => {
      const kept = new FormData($('form', dialog)).getAll('keep');
      const trainingPlan = { ...character.trainingPlan, selected: [...plan.selected.filter((key) => !plan.chosen.includes(key)), ...kept], origin: plan.origin };
      resourceChange({ kind: 'progression', patch: { ...patch, trainingPlan } }, true);
      complete?.(); dialog.close();
    });
    return false;
  }

  function damageProfileFields(existing) {
    return `<div class="wide protections-grid">${Object.keys(mechanics.damageTypes).map((key) => `<fieldset><legend>${window.LimiarArmas.badge(key, escapeHtml)}</legend>${field(`${key}-resistance`, 'Resistência fixa', existing[key]?.resistance ?? 0, 'number', { max: 999 })}<label class="checkline"><input type="checkbox" name="${key}-vulnerable" ${existing[key]?.vulnerable ? 'checked' : ''}>Vulnerável</label><label class="checkline"><input type="checkbox" name="${key}-immune" ${existing[key]?.immune ? 'checked' : ''}>Imune</label></fieldset>`).join('')}</div>`;
  }

  function readDamageProfile(values) {
    return Object.fromEntries(Object.keys(mechanics.damageTypes).map((key) => [key, { resistance: Number(values[`${key}-resistance`]), vulnerable: values[`${key}-vulnerable`] === 'on', immune: values[`${key}-immune`] === 'on' }]));
  }

  function editDamageProfile() {
    openForm('Proteções por tipo de dano', damageProfileFields(character.damageProfile || {}), (values) => {
      resourceChange({ kind: 'progression', patch: { damageProfile: readDamageProfile(values) } }, true);
    });
  }

  function editProgress() {
    const { progress } = character;
    const tracking = character.progression || rules.progression.normalize(null, progress.level, progress);
    const names = [['level', 'Nível', progress.level, 1, tracking.rules?.at(-1)?.level || Math.max(20, progress.level)], ['nexBonus', 'Ajuste manual de NEX (%)', tracking.nexBonus, -100, 100], ['pdBonus', 'Ajuste manual de PD', tracking.pdBonus, -999, 999], ['m', 'Deslocamento (m)', progress.m, 0, 999], ['q', 'Deslocamento (quadrados)', progress.q, 0, 999]];
    openForm('Editar progressão', names.map(([key, name, value, min, max]) => field(key, name, value, 'number', { min, max, required: true })).join('') + '<p class="wide">O NEX e o limite de PD seguem a tabela da ficha ou da campanha.</p>', (values) => {
      resourceChange({ kind: 'progression', patch: { level: Number(values.level), nexBonus: Number(values.nexBonus), pdBonus: Number(values.pdBonus) } }, true);
      character.progress.m = Number(values.m); character.progress.q = Number(values.q); renderProgress();
    });
  }

  function editResource(key) {
    const resource = rules.resourceValues(character)[key];
    const sources = motor.activeEffects(character).filter(effect => effect.target === key && ['Habilidade','Origem'].includes(effect.group) && effect.op === 'add');
    const list = sources.map(effect => `${escapeHtml(effect.source)} · ${effect.value > 0 ? '+' : ''}${effect.value * effect.count}`);
    const note = key === 'hp' && character.hpMax ? 'A Vida máxima personalizada tem prioridade.' : '';
    const details = list.length ? `<p class="wide">${list.join('<br>')}${note && '<br>' + note}</p>` : '';
    openForm(`Editar ${resourceTypes[key][0]}`, details + field('current', 'Valor atual', resource.current, 'number', { max: resource.max, required: true, wide: true }), (values) => {
      resourceChange({ kind: 'resource', key, mode: 'set', value: Number(values.current) });
    });
  }

  function editResourceMax() {
    const formula = rules.classRule(character);
    const cls = character.identity.class;
    const sample = formula && !Object.hasOwn(character.resourceRules, cls.toLocaleLowerCase('pt-BR')) && cls.toLocaleLowerCase('pt-BR') === 'ocultista';
    const note = sample ? 'Os valores 4 e 7 de Determinação para Ocultista são provisórios.' : 'O Vigor entra no cálculo da Vida. A Presença entra no cálculo da Determinação.';
    const sections = Object.entries(resourceTypes).map(([key, [label]]) => `<h3 class="wide">${label}</h3>${cls ? field(`${key}_base`, 'Base no nível 1', formula?.[key].base, 'number', { max: 999 }) + field(`${key}_perLevel`, 'Por nível adicional', formula?.[key].perLevel, 'number', { max: 999 }) : ''}${field(key, `Bônus de ${label}`, character.bonuses[key], 'number', { min: -rules.BONUS_LIMIT, max: rules.BONUS_LIMIT, required: true, wide: true })}`).join('');
    const heading = cls ? `Recursos · ${cls}` : 'Recursos';
    openForm(heading, field('hpMax', 'Vida máxima personalizada', character.hpMax ?? '', 'number', { min: 1, max: 999, placeholder: 'Automática', wide: true }) + `<p class="wide">${escapeHtml(note)} Um valor manual de Vida permanece fixo ao mudar o nível.</p>${sections}`, (values) => {
      const bonuses = Object.fromEntries(Object.keys(resourceTypes).map((key) => [key, Number(values[key])]));
      const patch = { bonuses, hpMax: values.hpMax === '' ? null : Number(values.hpMax) };
      const pairs = Object.keys(resourceTypes).map((key) => [key, { base: values[`${key}_base`], perLevel: values[`${key}_perLevel`] }]);
      const inputs = pairs.flatMap(([, value]) => Object.values(value));
      if (cls && inputs.some((value) => value !== '')) {
        if (inputs.some((value) => value === '')) throw new Error('Preencha base e ganho por nível dos dois recursos.');
        const next = Object.fromEntries(pairs.map(([key, value]) => [key, { base: Number(value.base), perLevel: Number(value.perLevel) }]));
        if (JSON.stringify(next) !== JSON.stringify(formula)) patch.formula = next;
      } else if (formula) throw new Error('Preencha base e ganho por nível dos dois recursos.');
      resourceChange({ kind: 'progression', patch }, true);
    });
  }

  function setColumn(column) {
    mobileColumn = column;
    $('#sheet-grid').dataset.column = column;
    $$('.mobile-tabs [role="tab"]').forEach((button) => {
      const selected = button.dataset.value === column;
      button.setAttribute('aria-selected', selected);
      button.tabIndex = selected ? 0 : -1;
    });
  }

  function renderPrint() {
    const groups = ['attacks', 'abilities', 'rituals', 'inventory'].map((type) => {
      if (!character[type].length) return '';
      return `<section class="panel play-body"><h2>${entries[type].many}</h2>${renderEntries(type, '')}</section>`;
    });
    const description = [['description', 'História'], ['appearance', 'Aparência'], ['notes', 'Anotações']].map(([key, label]) => {
      if (!character[key]) return '';
      return `<h3>${label}</h3><p>${escapeHtml(character[key])}</p>`;
    }).join('');
    $('#print-content').innerHTML = groups.join('') + (description ? `<section class="panel play-body print-description">${description}</section>` : '');
  }

  function selectTab(next, focus = false) {
    if (next !== tab) tabScroll.set(`${character.id}:${tab}`, window.scrollY);
    tab = next;
    renderTabs(); renderPlay();
    if (focus) $(`#tab-${tab}`).focus({ preventScroll: true });
    const savedY = tabScroll.get(`${character.id}:${tab}`);
    if (savedY !== undefined) window.scrollTo({ top: savedY, behavior: 'instant' });
  }

  const handlers = {
    page: (next) => next === 'campanhas' && window.LimiarPlatform?.user ? window.LimiarPlatform.openCampaigns() : openPage(next),
    agent: openAgent,
    'agent-new': newAgent,
    'reset-example': resetExample,
    'live-table': manageTable,
    'create-control': createControl,
    'encounter-command': encounterCommand,
    'encounter-form': editEncounter,
    'master-history': async (id) => {
      const view = masterView;
      if (!view) return;
      try {
        const result = await apiClient.api(`sheets/${id}`, { token: view.token });
        if (masterView !== view || !dialog.open) return;
        openDialog(`Histórico · ${result.sheet.identity.name}`, `${resourceLogList(result.events.reverse())}<div class="form-actions">${makeButton('Voltar à mesa', 'master-back')}</div>`);
      } catch (error) { toast(error.message, true); }
    },
    'master-back': () => { if (masterView) showMaster({ token: masterView.token, tableId: masterView.tableId, platform: masterView.platform }); },
    'encounter-creature': (id) => {
      if (masterView?.platform && masterView.data?.canManageEncounter) window.LimiarBestiario.openInstance(masterView.tableId, id).catch((error) => toast(error.message, true));
    },
    zoom: (delta) => { state.zoom = int(state.zoom + Number(delta), 80, 60, 120); syncZoom(); scheduleSave(); },
    'zoom-reset': () => { state.zoom = 100; syncZoom(); scheduleSave(); },
    account: () => openPage('perfil'),
    'local-profile': () => openForm('Perfil local', field('name', 'Nome de exibição', state.profile, 'text', { required: true, wide: true }), ({ name }) => {
      state.profile = name.trim() || state.profile; renderIdentity();
    }),
    theme: () => window.LimiarPersonalizacao.open(),
    share: shareAgent,
    export: exportAgent,
    print: () => { dialog.close(); window.print(); },
    settings: () => openDialog('Configurações da ficha', `<div class="action-list">${makeButton('Exportar JSON', 'export')}${makeButton('Importar JSON', 'show-import')}${makeButton('Imprimir / PDF', 'print')}${makeButton('Duplicar ficha', 'duplicate')}${makeButton('Excluir ficha', 'delete-agent', '', 'trash', 'danger')}</div>`),
    'show-import': () => openDialog('Importar ficha', '<label class="field"><span>Arquivo JSON exportado pelo Limiar</span><input type="file" id="json-import" accept=".json,application/json"></label>'),
    duplicate: () => {
      const copy = structuredClone(character); copy.id = makeId(); copy.resourceEvents = []; copy.resourceArchive = []; copy.identity.name = `${copy.identity.name.slice(0, 111)} (cópia)`;
      state.characters.push(copy); dialog.close(); openAgent(copy.id);
    },
    'agent-more': (id) => {
      const agent = state.characters.find(item => item.id === id && !item.cloud);
      if (agent && !embedded) openDialog(agent.identity.name, `<div class="action-list">${makeButton('Excluir agente', 'delete-agent', id, 'trash', 'danger')}</div>`);
    },
    'delete-agent': (id) => deleteLocalAgent(id || character.id),
    identity: editIdentity,
    'origin-library': editOrigin,
    'origin-panel': originActions.panel,
    'origin-special': originActions.special,
    attributes: editAttributes,
    progress: editProgress,
    gallery: showGallery,
    'avatar-reset': () => { character.identity.avatar = ''; renderIdentity(); scheduleSave(); showGallery(); },
    'roll-attribute': (key) => originActions.ask('',key,abilities[key],()=>rollInTable(abilities[key], { attribute: key }, { kind: 'attribute', value: key })),
    'roll-skill': rollSkill,
    'skill-color': key => { if (mechanics.skillIndex.has(key)) window.LimiarPersonalizacao.open(key); },
    'skill-sort': () => choosePanelOption('Organizar perícias', 'order', panels.orders),
    'panel-option': setPanelOption,
    'skill-filter': () => { showTrainedOnly = !showTrainedOnly; renderSkills(); },
    'skill-favorites': () => { showFavoriteSkills = !showFavoriteSkills; $('[data-action="skill-favorites"]').setAttribute('aria-pressed', showFavoriteSkills); renderSkills(); },
    'skill-star': (key) => {
      const list = character.skillFavorites ||= [];
      character.skillFavorites = list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
      renderSkills(); scheduleSave();
    },
    'dice-favorite': () => {
      const formula = rules.parseDice($('#dice-expression')?.value || diceInput).text;
      if (state.diceFavorites.includes(formula)) { state.diceFavorites = state.diceFavorites.filter((item) => item !== formula); toast('Fórmula removida dos favoritos.'); }
      else { state.diceFavorites = [...state.diceFavorites, formula].slice(-12); toast('Fórmula salva.'); }
      renderPlay(); scheduleSave();
    },
    'dice-repeat': (formula) => rollInTable('Rolagem livre', { expression: formula }),
    'resource-settings': editResourceMax,
    'damage-profile': editDamageProfile,
    'catalog-edit': editCatalog,
    'ability-menu': (id) => {
      const item = character.abilities.find(a => a.id === id);
      if (!item) return;
      const tag = 'abilities:' + id;
      openDialog('Configurar habilidade', `<div class="deck-menu"><strong>${escapeHtml(item.name)}</strong>
        ${makeButton('Editar','catalog-edit',tag,'pencil')}
        ${makeButton(item.favorite?'Remover favorito':'Favoritar','catalog-favorite',tag)}
        ${makeButton('Excluir','entry-delete',tag,'trash')}</div>`);
    },
    'browse-paths': () => handlers['power-library']('path'),
    'power-library': (group) => {
      const agent = character;
      catalog.openPowers(editorHost, agent, ({ item, ritual, affinity, replace }) => {
        if (agent !== character) throw new Error('Abra a biblioteca na ficha atual.');
        const previous = { abilities: agent.abilities, rituals: agent.rituals, affinity: agent.affinity, classChoices: agent.classChoices };
        agent.abilities = replace ? agent.abilities.map(a => a === replace ? item : a) : [...agent.abilities, item];
        if (ritual) agent.rituals = [...agent.rituals, ritual];
        if (affinity) agent.affinity = affinity;
        if (item.power.path) {
          const id = `${classes.keyFor(agent.identity.class)}:${item.requirements.nex}:trail`;
          if (!agent.classChoices[id]) agent.classChoices = classes.normalizeChoices({ ...agent.classChoices, [id]: item.power.path + ' · ' + item.name });
        }
        Object.assign(catalog.filters.abilities, { search: '', category: '' });
        try { refreshCatalogEffects(); }
        catch (error) { Object.assign(agent, previous); throw error; }
        if (item.power.path && !ritual) grantFinalRitual(agent);
      }, group || undefined);
    },
    'ritual-library': () => {
      const agent = character;
      catalog.openLibrary(editorHost, agent, (ritual) => {
        if (agent !== character) throw new Error('Abra a biblioteca na ficha atual.');
        if (agent.rituals.length >= 200) throw new Error('O limite de 200 rituais foi atingido.');
        agent.rituals.push(ritual);
        Object.assign(catalog.filters.rituals, { search: '', element: '', circle: '', favorite: false });
        renderPlay();
        scheduleSave();
      });
    },
    'catalog-category': (category) => { catalog.filters.abilities.category = category; renderPlay(); },
    'ritual-filter-favorite': () => { catalog.filters.rituals.favorite = !catalog.filters.rituals.favorite; renderPlay(); },
    'catalog-expand': (value) => { $$('#play-content [data-catalog-details]').forEach((entry) => { entry.open = value === 'true'; catalog.detailsOpen.set(entry.dataset.catalogDetails, entry.open); }); },
    'catalog-favorite': (value) => {
      if (dialog.open && dialog.querySelector('.deck-menu')) dialog.close();
      const [type, id] = value.split(':');
      const item = records(type).find((entry) => entry.id === id);
      if (item) { item.favorite = !item.favorite; renderPlay(); scheduleSave(); }
    },
    'ritual-cast': castEntry,
    'campaign-die': (tag) => {
      const [group,id] = tag.split(':');
      const source = records(group).find(entry=>entry.id===id);
      if (!source || !portal?.roll) return;
      const text = [source.name,source.description,source.notes,source.effectText].join(' ');
      const formula = source.versions?.normal?.formula || text.match(/\b\d{1,2}d\d{1,3}(?:[+-]\d+)?\b/i)?.[0];
      const skill = source.effects?.find(effect=>effect.target==='skill')?.key;
      campaignRoll({title:source.name, kind:formula?(/cura|cicatriza/i.test(text)?'heal':'damage'):skill?'skill':'free',skill,formula:formula||'1d20'});
    },
    'dt-inspect': () => openDialog('Cálculo da DT de rituais', catalog.resultFormula(editorHost, 'DT final', motor.difficulty(character))),
    'load-inspect': () => {
      const load = loadFor();
      openDialog('Cálculo da capacidade', catalog.resultFormula(editorHost, 'Capacidade final', { total: load.capacity, lines: [{ label: 'FOR final × 5', value: load.base }, { label: 'Ajuste manual, equipamentos e bônus legados', value: load.capacityBonus }] }) + `<p>${load.used} espaços ocupados${load.overloaded ? ` · ${load.excess} excedentes` : ''}.</p>`);
    },
    'dt-edit': () => openForm('Ajustar DT dos rituais', field('bonus', 'Ajuste manual da DT', character.dtBonus || 0, 'number', { min: -999, max: 999, wide: true }), (values) => resourceChange({ kind: 'progression', patch: { dtBonus: Number(values.bonus) } }, true)),
    'attributes-inspect': () => openDialog('Cálculo dos atributos', Object.keys(abilities).map((key) => {
      const result = motor.attribute(character, key);
      return `<details class="config-details"><summary>${abilities[key]} · ${result.total}</summary>${catalog.resultFormula(editorHost, 'Valor final', { total: result.total, lines: [{ label: 'Valor base', value: result.base }, { label: 'Bônus manual', value: result.manual }, { label: 'Penalidade', value: -result.penalty }, ...result.lines] })}</details>`;
    }).join('')),
    'skill-inspect': (key) => {
      const name = mechanics.skillIndex.get(key)?.name;
      const calc = motor.skill(character, key);
      if (name) openDialog(name, `<p>Grau ${mechanics.trainingRank(calc.training)[1]} · Modificador ${motor.modifierGrade(calc.total)[1]}</p>${catalog.resultFormula(editorHost, 'Modificador final', calc)}`);
    },
    'ability-activate': (id) => {
      const authority = character;
      const item = authority.abilities.find((entry) => entry.id === id);
      if (!item) return;
      if (item.power?.key === 'surto-temporal') {
        const session = state.liveSessions[authority.id];
        const turn = session?.encounter?.state;
        if (turn?.status === 'active' && turn.participants.some(p => p.id === session.id) && turn.activeId !== session.id)
          throw new Error('Surto Temporal só pode ser usado no seu turno.');
      }
      openDialog(`Ativar ${item.name}`, `<form><p>Custo de ${item.cost} ${authority.pointsLabel || 'PD'}. ${rules.combatBudget(authority)} disponíveis.</p>${item.requirements.notes ? `<label class="checkline"><input type="checkbox" name="confirmed" required>${escapeHtml(item.requirements.notes)}</label>` : ''}<p class="form-error" role="alert"></p><div class="form-actions">${makeButton('Cancelar', 'close-dialog')}<button type="submit" class="button primary">Ativar</button></div></form>`, (input) => {
        const command = { kind: 'combat', op: 'ability-on', id, confirmed: input.confirmed === 'on' };
        const session = state.liveSessions[authority.id];
        if (!session?.platform) { resourceChange(command, true); dialog.close(); return; }
        submitLive(async () => { await ensureSynced(authority.id, session); await window.LimiarPlatform.saveAgent(authority, { required: true }); resourceChange(command, true); await ensureSynced(authority.id, session); }, (_, stillOpen) => { if (stillOpen) dialog.close(); });
      });
    },
    'ability-deactivate': (id) => resourceChange({ kind: 'combat', op: 'ability-off', id }, true),
    'full-recovery': () => confirmAction('Recuperar Vida totalmente', 'Preencher a barra até o máximo configurado?', () => {
      resourceChange({ kind: 'resource', key: 'hp', mode: 'set', value: rules.resourceValues(character).hp.max }, true);
    }),
    'resource-log': () => { openDialog('Histórico de Vida e Determinação', '<div id="resource-log-list"></div>'); renderResourceLog(); },
    'resource-edit': editResource,
    'resource-step': (value) => { const [key, delta] = value.split(':'); resourceChange({ kind: 'resource', key, mode: 'delta', value: Number(delta) }); },
    'resource-undo': (key) => reverseResource('undo', key),
    'resource-redo': (key) => reverseResource('redo', key),
    'combat-adjust': editCombat,
    'condition-add': editCondition,
    'condition-remove': (id) => resourceChange({ kind: 'combat', op: 'remove-condition', id, name: character.combat.conditions.find((entry) => entry.id === id)?.name }, true),
    'new-turn': () => resourceChange({ kind: 'combat', op: 'next-turn' }, true),
    'new-scene': () => confirmAction('Iniciar nova cena?', 'O turno volta a 1. Os pontos temporários e as ativações de poderes da cena anterior expiram.', () =>
      resourceChange({ kind: 'combat', op: 'new-scene' }, true)),
    'resistance-success': () => openForm('Confirmar sucesso em resistência', selectField('skill', 'Teste bem-sucedido',
      [['fortitude','Fortitude'],['reflexos','Reflexos'],['vontade','Vontade']], 'fortitude'),
      ({ skill }) => resourceChange({ kind: 'combat', op: 'resistance-success', skill }, true), 'Confirmar sucesso'),
    'blood-attribute': () => openForm('Sangue Fervente', selectField('attribute', 'Atributo enquanto machucado',
      [['FOR','Força'],['AGI','Agilidade']], character.combat.ferver || motor.power(character,'sangue-fervente')?.choice),
      ({ attribute }) => resourceChange({ kind: 'combat', op: 'blood-attribute', attribute }, true)),
    'blood-extra': () => confirmAction('Arma de Sangue', `Ao agredir, gaste 1 ${editorHost.pointsLabel()} para fazer um ataque adicional de Luta com Força.`, () => {
      resourceChange({ kind: 'combat', op: 'blood-extra' }, true);
      rollInTable('Arma de Sangue · ataque adicional', { attribute: 'FOR', bonus: motor.skill(character, 'luta').total, finalBonus: true });
    }),
    'blood-attack': () => rollInTable('Arma de Sangue · ataque', { attribute: 'FOR', bonus: motor.skill(character,'luta').total, finalBonus: true }),
    'blood-damage': () => {
      const weapon = motor.power(character, 'arma-de-sangue');
      if (weapon) rollInTable('Arma de Sangue · dano', { components: [{ type:'sangue', formula: weapon.enhanced ? '1d10' : '1d6', attribute:'FOR' }] });
    },
    'anatomy': () => {
      const anatomy = motor.power(character, 'anatomia-insana');
      if (!anatomy) return;
      if (anatomy.enhanced) return toast('Anatomia Insana · ignore o dano adicional de crítico ou ataque furtivo.');
      if (portal?.roll) return campaignRoll({kind:'free',formula:'1d4',title:'Anatomia Insana'});
      const roll = rules.rollFormula('1d4');
      recordRoll('Anatomia Insana · ' + (rules.powers.anatomy(character, roll.total) ? 'ignore o dano adicional' : 'receba o dano adicional'), roll);
    },
    'roll-initiative': () => rollSkill('iniciativa', 'Iniciativa'),
    tab: (next) => selectTab(next, true),
    column: setColumn,
    entry: editEntry,
    'resolve-action': resolveEntry,
    'use-item': useInventoryItem,
    'inventory-favorites': () => { inventoryFilter.favorite = !inventoryFilter.favorite; renderPlay(); },
    'inventory-view': () => { const view = inventoryView(); saveView({ ...view, grid: !view.grid }); renderPlay(); },
    'inventory-thumb-reset': tag => { const view = inventoryView(); saveView({ ...view, images: view.images.filter(row => row[0] !== tag) }); },
    'inventory-expand': (value) => {
      for (const card of $$('#inventory-cards [data-inventory-tag]')) setInventoryOpen(card, value === 'open', true);
      if (inventoryOpen) rememberInventory();
    },
    'item-favorite': (id) => { const item = character.inventory.find((value) => value.id === id); if (item) { item.favorite = !item.favorite; renderInventory(); scheduleSave(); } },
    'item-toggle-skills': (id) => {
      const item = character.inventory.find((entry) => entry.id === id);
      if (!item || !motor.hasManualSkills(item)) return;
      const op = character.combat.activeItems?.includes(id) ? 'item-off' : 'item-on';
      changeEquipment(item, { kind: 'combat', op, id, name: item.name }).catch((error) => toast(error.message, true));
    },
    'item-equip': (tag) => {
      const [type, id] = tag.split(':');
      const item = records(type).find(value => value.id === id);
      if (!item) return;
      const equipment = type === 'attacks' ? { id, name: item.name } : item;
      changeEquipment(item, { ...equipment, kind: 'combat', op: Object.hasOwn(character.combat.equipment, id) ? 'unequip' : 'equip' })
        .catch((error) => toast(error.message, true));
    },
    'entry-delete': (tag) => {
      const [type, id] = tag.split(':'); const list = records(type); const index = list.findIndex((item) => item.id === id);
      if (index < 0) return;
      if (type === 'abilities' && id === character.trainingPlan?.grantId) return editOrigin();
      confirmAction('Excluir registro', `Excluir ${list[index].name}?`, () => {
        if (['inventory', 'attacks'].includes(type)) {
          if (Object.hasOwn(character.combat.equipment, id)) resourceChange({ kind: 'combat', op: 'unequip', id, name: list[index].name });
          else if (type === 'inventory' && character.combat.activeItems?.includes(id)) resourceChange({ kind: 'combat', op: 'item-off', id, name: list[index].name });
          if (expandedInventory().delete(tag)) rememberInventory();
        }
        if (type === 'abilities' && character.combat.activations?.[id]?.length) resourceChange({ kind: 'combat', op: 'ability-off', id });
        if (type === 'abilities' && list[index].power?.path) {
          const item = list[index];
          const key = `${classes.keyFor(item.power.job)}:${item.requirements.nex}:trail`;
          if (character.classChoices[key] === item.power.path + ' · ' + item.name) delete character.classChoices[key];
        }
        if (type === 'attacks') strikes.detach(id);
        list.splice(index, 1); if (['abilities', 'inventory', 'attacks'].includes(type)) refreshCatalogEffects(); else if (page === 'sheet') renderPlay(); else renderModule();
      });
    },
    strike: (tag) => strikes.act(tag),
    'attack-test': (tag) => {
      const item = character.attacks.find(({ id }) => id === tag.split(':')[1]);
      if (!item) return;
      const { attribute, bonus, training, finalBonus } = rules.weaponAction(character, item, null);
      rollInTable(`${item.name} · teste`, { attribute, bonus, training, finalBonus }, { kind: 'attack-test', value: tag });
    },
    'attack-damage': (tag) => {
      const item = character.attacks.find(({ id }) => id === tag.split(':')[1]);
      if (item) {
        const normal = item.components?.filter((part) => part.condition === 'always');
        if (item.components && !normal.length) throw new Error('Resolva o ataque para aplicar seus componentes condicionais.');
        const {damage} = origins.weapon(character,item);
        const components = damage && normal ? normal.map((part,i)=>i ? part : {...part,fixed:(part.fixed || 0) + damage}) : normal;
        rollInTable(`${item.name} · dano`, components ? { components } : { expression: item.damage + (damage ? '+' + damage : '') }, { kind: 'attack-damage', value: tag });
      }
    },
    load: () => openForm('Ajustar carga', `<p class="wide">FOR final fornece ${loadFor().base} espaços. Equipamentos e benefícios legados podem acrescentar ajustes.</p>` + field('adjustment', 'Ajuste manual de capacidade', character.loadAdjustment, 'number', { min: -999, max: 99999, step: .01 }) + field('penalty', 'Penalidade de carga', character.loadPenalty, 'number', { max: 99 }), ({ adjustment, penalty }) => {
      character.loadAdjustment = Number(adjustment); character.loadPenalty = int(penalty, character.loadPenalty, 0, 99); renderPlay(); renderSkills(); updateDefense();
    }),
    'campaign-edit': editCampaign,
    'local-campaign': (id) => {
      const selected = state.campaigns.find((item) => item.id === id);
      if (selected) openDialog(selected.name, `<p>${escapeHtml(selected.notes || 'Campanha salva neste navegador.')}</p><div class="action-list">${state.characters.filter((item) => item.campaignId === id).map((item) => makeButton(item.identity.name, 'agent', item.id, 'contact')).join('')}</div>`);
    },
    'local-backup': () => {
      const blob = new Blob([localStorage.getItem(storageKey) || '{}'], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = 'limiar-backup-local.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
    'campaign-link': (id) => { character.campaignId = character.campaignId === id ? '' : id; renderIdentity(); renderHistory(); renderModule(); scheduleSave(); },
    'roll-options': () => choosePanelOption('Limpeza automática', 'seconds', panels.intervals),
    'roll-clear': () => changeRecent(null, 'clear'),
    'roll-more': () => { recentLimit += 30; renderHistory(); },
    'roll-pin': (id) => changeRecent(id, 'pin'),
    'roll-remove': (id) => changeRecent(id, 'remove'),
    'roll-copy': copyRoll,
    'roll-repeat': repeatRoll,
    history: () => openDialog('Histórico da campanha', campaignRolls().length ? rollList(campaignRolls(), true) : '<p>Nenhuma rolagem registrada.</p>'),
    rules: () => guide.open(),
    'close-dialog': () => dialog.close(),
  };

  document.addEventListener('click', (event) => {
    if (event.target.matches('[data-select-link]')) event.target.select();
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    const handler = handlers[button.dataset.action];
    if (handler) {
      event.preventDefault();
      try { handler(button.dataset.value ?? ''); } catch (error) { toast(error.message, true); }
    }
  });

  document.addEventListener('submit', async (event) => {
    if (event.target.id !== 'dice-form') return;
    event.preventDefault();
    const submit = $('button[type="submit"]', event.target);
    if (submit.disabled) return;
    submit.disabled = true;
    const error = $('#dice-error');
    const input = $('#dice-expression');
    const session = state.liveSessions[character.id];
    try {
      const expression = input.value;
      if (portal?.roll) return campaignRoll({kind:'free',formula:expression});
      rules.parseDice(expression);
      const result = apiClient.available && session ? await apiClient.api(window.LimiarMesa.sheetPath(session, 'rolls'), { token: session.ownerToken, method: 'POST', key: makeId(), data: { expression } }) : rules.rollFormula(expression);
      if (input.isConnected) { recordRoll('Rolagem livre', { ...result, expression }); error.hidden = true; }
    }
    catch (problem) { error.textContent = problem.message; error.hidden = false; }
    finally { submit.disabled = false; }
  });

  document.addEventListener('input', (event) => {
    if (event.target.id === 'sheet-skill-search') renderSkills();
    if (event.target.id === 'inventory-search') { inventoryFilter.search = event.target.value; renderInventory(); }
    const { target } = event;
    if (target.dataset.catalogFilter === 'search') {
      const list = target.dataset.list;
      const position = target.selectionStart;
      catalog.filters[list].search = target.value;
      renderPlay();
      const replacement = $(`[data-catalog-filter="search"][data-list="${list}"]`);
      replacement?.focus({ preventScroll: true }); replacement?.setSelectionRange(position, position);
    }
    if (target.id === 'dice-expression') diceInput = target.value;
    if (target.dataset.free) { character.text[target.dataset.free] = target.value; scheduleSave(); }
    if (target.dataset.description) { character[target.dataset.description] = target.value; scheduleSave(); }
  });

  document.addEventListener('change', async (event) => {
    if (['sheet-skill-attr', 'sheet-skill-rank'].includes(event.target.id)) renderSkills();
    if (event.target.id === 'inventory-category') { inventoryFilter.category = event.target.value; renderInventory(); }
    const { target } = event;
    if (target.dataset.catalogFilter && target.dataset.catalogFilter !== 'search') { catalog.filters[target.dataset.list][target.dataset.catalogFilter] = target.value; renderPlay(); }
    if (target.dataset.skill) updateSkill(target);
    if (target.dataset.defense) {
      const key = target.dataset.defense;
      character.defense[key] = int(target.value, character.defense[key], -99, 99);
      target.value = character.defense[key]; updateDefense(); scheduleSave();
    }
    if (target.id === 'avatar-file') await updateAvatar(target.files[0]);
    if (target.id === 'json-import' && target.files[0]) {
      try {
        if (target.files[0].size > 6000000) throw new Error('O arquivo JSON precisa ter até 6 MB.');
        importAgent(JSON.parse(await target.files[0].text())); dialog.close(); toast('Ficha importada.');
      } catch (error) { toast(error instanceof SyntaxError ? 'O arquivo não contém JSON válido.' : error.message, true); }
    }
  });

  $('#play-content').addEventListener('toggle', ({ target }) => {
    if (target.dataset.catalogDetails) catalog.detailsOpen.set(target.dataset.catalogDetails, target.open);
    if (target.open && target.dataset.catalogDetails?.startsWith('abilities:')) catalog.showAffinity(target);
    if (target.dataset.inventoryTag) setInventoryOpen(target, target.open);
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.matches('input[data-skill]')) {
      event.preventDefault();
      event.target.blur();
      return;
    }
    const currentTab = event.target.closest('[role="tab"]');
    if (currentTab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const buttons = $$('[role="tab"]', currentTab.closest('[role="tablist"]'));
      let index = buttons.indexOf(currentTab);
      index = { ArrowRight: (index + 1) % buttons.length, ArrowLeft: (index - 1 + buttons.length) % buttons.length, Home: 0, End: buttons.length - 1 }[event.key];
      buttons[index].click();
      if (buttons[index].isConnected) buttons[index].focus();
    }
    if (event.altKey && event.key.toLowerCase() === 'd' && !dialog.open && page === 'sheet') {
      event.preventDefault(); setColumn('play'); selectTab('combate'); $('#dice-expression').focus();
    }
    if (event.altKey && ['h', 'r', 'i'].includes(event.key.toLowerCase()) && !document.querySelector('dialog[open]') && page === 'sheet') {
      event.preventDefault(); setColumn('play'); selectTab({ h: 'habilidades', r: 'rituais', i: 'inventario' }[event.key.toLowerCase()], true);
    }
  });

  dialog.addEventListener('close', () => {
    stopMasterSocket?.(); masterView = null;
    if (dialogReturnFocus?.isConnected) dialogReturnFocus.focus({ preventScroll: true });
  });
  const phone = matchMedia('(max-width: 900px)');
  function updateMobile() {
    const availableWidth = $('#principal').clientWidth / (state.zoom / 100);
    const stacked = phone.matches || availableWidth < 840;
    $('.mobile-tabs').hidden = !stacked;
    $('#sheet-grid').dataset.stacked = stacked;
    for (const column of ['character', 'skills', 'play']) {
      const panel = $(`#${column}-column`);
      if (stacked) { panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', `mobile-${column}`); }
      else { panel.removeAttribute('role'); panel.removeAttribute('aria-labelledby'); }
    }
    setColumn(mobileColumn);
    requestAnimationFrame(drawGraph);
  }
  phone.addEventListener('change', updateMobile);
  window.addEventListener('resize', updateMobile);
  window.addEventListener('beforeprint', renderPrint);
  window.addEventListener('hashchange', readSharedLink);
  window.addEventListener('hashchange', readTableLink);
  $('#skill-rows').addEventListener('focusout', () => {
    if (skillRefreshPending) requestAnimationFrame(() => { if (skillRefreshPending) renderSkills(true); });
  });
  window.addEventListener('limiar-account', ({ detail }) => {
    if (panelOwner !== (detail || 'local')) guide.reset();
    panelOwner = detail || 'local';
    panelPrefs = panels.preferences(panelOwner);
    renderSkills();
    renderHistory();
    if (page === 'sheet' && tab === 'inventario') renderInventory();
  });
  window.addEventListener('pagehide', () => { clearTimeout(historyTimer); if (saveTimer !== undefined) saveNow(); });
  window.addEventListener('pageshow', renderHistory);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(historyTimer);
    else renderHistory();
  });
  window.addEventListener('beforeunload', (event) => {
    if (!window.LimiarPlatform?.unsaved()) return;
    event.preventDefault();
    event.returnValue = true;
  });
  window.LimiarHost = {
    localCopies() {
      if (!embedded || portal) throw new Error('Abra o seletor da campanha.');
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      const copies = [];
      let invalid = 0;
      if (saved?.characters != null && !Array.isArray(saved.characters)) throw new Error('Lista local inválida.');
      const sources = saved?.characters || [];
      const counts = new Map();
      for (const item of sources) counts.set(item?.id, (counts.get(item?.id) || 0) + 1);
      for (const source of sources) {
        if (!source || source.cloud || source.id === exampleId) continue;
        if (!motor.safeId(source.id) || counts.get(source.id) !== 1 || !asText(source.identity?.name)) { invalid++; continue; }
        try {
          // Somente campos reconhecidos da ficha. Nunca enviar a sessão, a campanha ou tokens.
          const agent = normalizeAgent({ ...source, effectSources: undefined });
          const { id, campaignId, effectSources, ...fields } = portalData(agent);
          if (agent.identity.name.length > 100 || (source.identity.avatar && source.identity.avatar !== agent.identity.avatar)) {
            throw new Error('Confira o nome e o retrato.');
          }
          for (const key of ['abilities', 'rituals', 'inventory', 'attacks', 'combatAttacks', 'resourceEvents', 'resourceArchive']) {
            if (source[key] != null && (!Array.isArray(source[key]) || source[key].length > fields[key].length)) {
              throw new Error('Lista incompleta.');
            }
            for (const item of source[key] || []) {
              if (item.photo && !fields[key].some(entry => entry.photo === item.photo)) throw new Error('Imagem inválida.');
            }
          }
          const data = JSON.parse(JSON.stringify(fields, (key, value) =>
            /token$|password|secret|^(liveSessions|campaignId|cloud|cloudVersion|localImport|__proto__|constructor|prototype)$/i.test(key) ? undefined : value));
          copies.push({ id, name: agent.identity.name, data, snapshot: JSON.stringify(source) });
        } catch { invalid++; }
      }
      return { copies, invalid };
    },
    mountPortal(adapter, entry) {
      if (!embedded || portal) throw new Error('Editor indisponível.');
      portal = adapter;
      window.LimiarPersonalizacao.connect(adapter.owner, adapter.appearance);
      if (!entry) return newAgent(adapter.exit);
      const agent = this.openCloud(entry);
      adapter.ready(portalData(agent));
    },
    esc: escapeHtml, icon, field, selectField, button: makeButton, toast, newAgent, openPage, showMaster,
    damageProfileFields, readDamageProfile,
    localThreats: () => state.threats,
    saveLocalThreats: (items) => { state.threats = items; saveNow(); },
    radarPoints: chartPoints,
    forgetCloud(id) {
      if (character.id === id) guide.reset();
      const session = state.liveSessions[id];
      if (session?.platform) { session.queue.length = 0; persistCloudQueue(session); delete state.liveSessions[id]; }
      state.characters = state.characters.filter((agent) => agent.id !== id || !agent.cloud);
      if (!state.characters.length) state.characters = [freshExample()];
      if (character.id === id) { stopPlayerSocket?.(); character = state.characters[0]; state.active = character.id; }
      scheduleSave();
    },
    appearanceContext: () => ({ id: character.id, name: character.identity.name, accent: accents[character.accent][1] }),
    appearanceSample(key) {
      const skill = mechanics.skillIndex.get(key) || skills[0];
      const total = motor.skill(character, skill.key).total;
      const attrs = motor.attributes(character);
      const resources = rules.resourceValues(character);
      const percent = ({ current, max }) => max ? Math.min(100, 100 * current / max) : 0;
      return { ...skill, total, grade: motor.modifierGrade(total)[0], favorite: character.skillFavorites?.includes(skill.key),
        character: character.identity.name, attrValue: attrs[skill.attr], glyph: skillIcons[skill.key],
        attrs: chartPoints.map(([key]) => attrs[key]), meters: [percent(resources.hp), percent(resources.determination), Math.min(100, loadFor().percent || 0)],
        abilities: character.abilities[0]?.name, rituals: character.rituals[0]?.name, inventory: character.inventory[0]?.name,
        attacks: character.combatAttacks?.[0]?.name || character.attacks[0]?.name, campaigns: portal?.campaign || campaignFor()?.name,
        threats: portal ? '' : state.threats[0]?.name, history: campaignRolls()[0]?.label };
    },
    redrawAppearance: drawGraph,
    campaigns: () => state.campaigns, localAgents: () => state.characters.filter((item) => !item.cloud),
    localProfile: () => handlers['local-profile'](), backup: () => handlers['local-backup'](), openLocal: openAgent, rerender: () => page === 'sheet' ? renderIdentity() : renderModule(),
    preferences: () => openForm('Preferências deste navegador', selectField('columns', 'Largura dos painéis no desktop', [['balanced', 'Equilibrada'], ['skills', 'Mais espaço para perícias'], ['play', 'Mais espaço para ações']], state.preferences.columns) + selectField('compact', 'Densidade da ficha', [['false', 'Confortável'], ['true', 'Compacta']], String(state.preferences.compact)) +
      selectField('animations', 'Animações de rolagem', [['true', 'Ativas'], ['false', 'Desativadas']], String(state.preferences.animations)) +
      selectField('sound', 'Som de rolagem', [['false', 'Desativado'], ['true', 'Ativo']], String(state.preferences.sound)), (values) => {
      state.preferences = { columns: values.columns, compact: values.compact === 'true', animations: values.animations === 'true', sound: values.sound === 'true' }; applyPreferences();
    }),
    openCloud(entry, connection) {
      const agent = normalizeAgent({ ...entry.data, id: entry.id });
      agent.cloud = true;
      agent.cloudVersion = entry.version;
      state.characters = [...state.characters.filter((item) => item.id !== agent.id), agent];
      if (connection) {
        const session = { ...connection, queue: [], base: { version: connection.version, sheet: connection.sheet, events: connection.events } };
        try {
          const key = cloudQueueKey(session);
          const saved = key && JSON.parse(localStorage.getItem(key));
          if (Array.isArray(saved)) session.queue = saved.filter((entry) => entry?.command && typeof entry.id === 'string').slice(0, 100);
        } catch { /* Os dados do servidor continuam disponíveis. */ }
        state.liveSessions[agent.id] = session;
      } else if (state.liveSessions[agent.id]?.platform) delete state.liveSessions[agent.id];
      if (dialog.open) dialog.close();
      openAgent(agent.id);
      return agent;
    },
    logout() {
      guide.reset();
      stopPlayerSocket?.();
      if (masterView?.platform) { stopMasterSocket?.(); masterView = null; }
      if (dialog.open) { dialog.close(); dialog.replaceChildren(); }
      state.characters = state.characters.filter((agent) => !agent.cloud);
      if (!state.characters.length) state.characters.push(freshExample());
      for (const [id, session] of Object.entries(state.liveSessions)) if (session.platform) delete state.liveSessions[id];
      if (character.cloud) { character = state.characters[0]; state.active = character.id; renderAll(); }
      scheduleSave();
    },
    cloudStatus(agent, message) {
      if (agent === character && !state.liveSessions[agent.id]?.queue.length) $('#save-status').textContent = message;
    },
    isOpen: (id) => page === 'sheet' && character.id === id,
    pending: (id) => state.liveSessions[id]?.queue.length || 0,
  };
  function applyPreferences() {
    document.documentElement.dataset.compact = state.preferences.compact;
    document.documentElement.dataset.effects = state.preferences.animations;
    $('#sheet-grid').dataset.layout = state.preferences.columns;
  }
  applyPreferences();
  for (const title of $$('.character-column .panel-title')) {
    const id = $('h2', title)?.id;
    if (!id) continue;
    const panel = title.closest('.panel');
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'small-icon panel-toggle';
    toggle.title = 'Recolher ou expandir';
    toggle.setAttribute('aria-label', `Recolher ou expandir ${$('h2', title).textContent}`);
    const sync = () => { toggle.setAttribute('aria-expanded', !state.layout[id]); panel.classList.toggle('panel-collapsed', Boolean(state.layout[id])); toggle.innerHTML = icon(state.layout[id] ? 'plus' : 'minus'); };
    toggle.addEventListener('click', () => { state.layout[id] = !state.layout[id]; sync(); scheduleSave(); });
    sync(); title.append(toggle);
  }
  $$('[data-icon]').forEach((node) => { node.innerHTML = icon(node.dataset.icon); });
  // O portal monta a ficha correta em mountPortal. Não apresente o exemplo nesse intervalo.
  if (!embedded) renderAll();
  else $('#sheet').hidden = true;
  updateMobile();
  $('#sheet').removeAttribute('data-loading');
  if (!embedded) {
    readSharedLink();
    readTableLink();
  }
})();
