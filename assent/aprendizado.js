(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const rules = node ? require('./regras.js') : window.LimiarRules;
  const { entries, classes } = node ? require('./poderes.js') : window.LimiarPoderes;
  const { motor, rituals } = rules;
  const fold = value => value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  const elements = ['sangue','morte','energia','conhecimento'];
  const byElement = new Set(['resistir-a-elemento','especialista-em-elemento','mestre-em-elemento']);
  const repeat = new Set(['transcender','treinamento-em-pericia']);
  const uniqueChoice = new Set([...byElement, 'aprender-ritual','ritual-predileto']);
  const automatic = new Set(('sangue-de-ferro sangue-vivo sangue-fervente encarar-a-morte escapar-da-morte potencial-aprimorado ' +
    'golpe-de-sorte precognicao sensitivo visao-do-oculto resistir-a-elemento reflexos-defensivos especialista-em-elemento mestre-em-elemento ' +
    'ritual-predileto tatuagem-ritualistica tecnica-letal iniciativa-aprimorada casca-grossa inquebravel gatuno inventario-otimizado ' +
    'rituais-eficientes presenca-poderosa inabalavel').split(' '));
  const trained = {
    'saque-rapido': ['iniciativa'], 'golpe-demolidor': ['luta'], 'sentido-tatico': ['percepcao','tatica'],
    'tiro-certeiro': ['pontaria'], hacker: ['tecnologia'], 'maos-rapidas': ['crime'], 'movimento-tatico': ['atletismo'],
  };
  function choices(entry, sheet, book) {
    if (byElement.has(entry.key)) return elements.map(key => [key, rituals.elements[key]]);
    if (entry.key === 'sangue-fervente') return [['FOR','Força'],['AGI','Agilidade']];
    if (entry.key === 'ritual-predileto') return sheet.rituals.map(r => [r.id, r.name + ' · ' + rituals.elements[r.element]]);
    if (entry.key === 'aprender-ritual' || entry.key === 'lamina-maldita') {
      const nex = rules.effectiveNex(sheet);
      return book.flatMap((r,i) => {
        if (entry.key === 'lamina-maldita' ? r.name !== 'Amaldiçoar Arma' : r.circle > (nex >= 75 ? 3 : nex >= 45 ? 2 : 1)) return [];
        return [[String(i), `${r.name} · ${rituals.elements[r.element]} · ${r.circle}º`]];
      });
    }
    return null;
  }

  function mainPath(sheet, job) {
    const original = sheet.classChoices?.[fold(job) + ':10:trail'];
    if (typeof original === 'string') {
      const name = fold(original.split(' · ')[0]);
      const saved = entries.find(e => e.job === job && e.nex === 10 && e.path && [e.path, e.name].map(fold).includes(name));
      if (saved) return saved.path;
    }
    return sheet.abilities.find(a => a.power?.path && a.power.job === job)?.power.path;
  }

  function finalRitual(sheet, book, makeId) {
    if (sheet.progress.nex < 99 || fold(sheet.identity.class) !== 'ocultista') return;
    const path = mainPath(sheet, 'Ocultista');
    const ability = path && entries.find(e => e.path === path && e.nex === 99);
    const entry = ability && book.find(r => r.name === ability.name && r.element === 'medo');
    if (!entry || sheet.rituals.some(r => r.element === entry.element && fold(r.name) === fold(entry.name))) return;
    if (sheet.rituals.length >= 200) throw new Error('Libere espaço para o ritual da trilha.');
    return rituals.learn(entry, false, makeId(), rules.parseDice);
  }

  function inspect(entry, sheet, book, selected) {
    const { key, job, path } = entry;
    const options = choices(entry, sheet, book);
    const [choice, label] = options?.find(([value]) => value === selected) || options?.[0] || ['', ''];
    const granted = key === 'aprender-ritual' || key === 'lamina-maldita' ? book[choice] :
      path && job === 'Ocultista' && entry.nex === 99 ? book.find(r => r.element === 'medo' && r.name === entry.name) : null;
    const element = entry.element ? fold(entry.element) : key === 'resistir-a-elemento' ? choice : granted && key === 'aprender-ritual' ? granted.element : '';
    const existing = sheet.abilities.find(item => item.power?.key === key && (!uniqueChoice.has(key) || item.power.choice === choice));
    const enhanced = !!existing && !!entry.affinity;
    const count = name => sheet.abilities.filter(item => item.power?.key === name).length;
    const has = (k, c) => sheet.abilities.some(item => item.power?.key === k && (!c || item.power.choice === c));
    const nex = rules.effectiveNex(sheet);
    const errors = [];
    const check = (ok, message) => { if (!ok) errors.push(message); };
    const attribute = entry.condition.match(/\b(AGI|FOR|INT|VIG|PRE) (\d+)/);
    if (attribute) check(motor.attribute(sheet, attribute[1]).total >= Number(attribute[2]), 'Requer ' + attribute[0] + '.');
    if (entry.nex) check(nex >= entry.nex, 'Requer NEX ' + entry.nex + '%.');
    if (job && fold(sheet.identity.class) !== fold(job)) {
      const expansion = motor.power(sheet,'expansao-de-conhecimento');
      const used = sheet.abilities.filter(a => a.category === 'class' && a.power?.job && a.power.job !== sheet.identity.class).length;
      check(entry.category === 'class' && expansion && used < (expansion.enhanced ? 2 : 1) && entry.nex >= 15 &&
        !['perito','engenhosidade','ecletico','escolhido-pelo-outro-lado','ataque-especial'].includes(key), 'Classe necessária · ' + job);
    }
    if (path) {
      const main = mainPath(sheet, job);
      if (main && main !== path) check(entry.nex === 10 && has('versatilidade') &&
        !sheet.abilities.some(a => a.power?.job === job && a.power.path && a.power.path !== main), 'Trilha atual · ' + main);
    }
    if (trained[key] || key === 'combater-com-duas-armas') {
      const skill = name => sheet.skills?.[name]?.training >= 5;
      check(trained[key] ? trained[key].every(skill) : skill('luta') || skill('pontaria'), 'Confira o treino exigido.');
    }
    if (key === 'tanque-de-guerra') check(has('protecao-pesada'), 'Adquira Proteção Pesada.');
    if (key === 'mestre-em-elemento') check(has('especialista-em-elemento',choice), 'Adquira Especialista em Elemento para o mesmo elemento.');
    if (options) check(!!choice, 'Escolha um ritual disponível.');
    if (key === 'aprender-ritual') check(count(key) < motor.attribute(sheet,'INT').total, 'Limite de rituais por INT atingido.');
    const known = granted && sheet.rituals.some(r => r.element === granted.element && fold(r.name) === fold(granted.name));
    if (key === 'aprender-ritual' && known) errors.push('Ritual já aprendido.');
    const needed = Number(entry.condition.match(/^(Sangue|Morte|Energia|Conhecimento) ([12])$/)?.[2] || 0);
    if (needed) {
      const others = new Set(sheet.abilities.filter(a => a.category === 'paranormal' && a.power?.element === element && a.power.key !== key)
        .map(a => a.power.key + ':' + a.power.choice));
      check(others.size >= needed, `${entry.element} · ${others.size} de ${needed} outros poderes.`);
    }
    if (existing && !repeat.has(key)) {
      if (!enhanced || existing.power.enhanced) errors.push('Já está na ficha.');
      else {
        check(nex >= 50, 'Afinidade exige NEX 50%.');
        check(!sheet.affinity || sheet.affinity === element, 'Sua afinidade é com ' + rituals.elements[sheet.affinity] + '.');
      }
    } else if (!uniqueChoice.has(key) && !repeat.has(key) && sheet.abilities.some(a => fold(a.name) === fold(entry.name))) {
      errors.push('Já existe uma habilidade com esse nome na ficha.');
    }
    check(enhanced || sheet.abilities.length < 200, 'Limite de habilidades atingido.');
    if (granted && !known) check(sheet.rituals.length < 200, 'Limite de rituais atingido.');
    return { options, choice, label, element, granted: known ? null : granted, existing, enhanced, errors, attribute };
  }

  function learn(entry, sheet, book, selected, confirmed, makeId) {
    const plan = inspect(entry, sheet, book, selected);
    if (plan.errors.length) throw new Error(plan.errors.join(' '));
    const { choice, element, enhanced, existing, label, granted, attribute } = plan;
    if (enhanced && !confirmed) throw new Error('Confirme a afinidade e a nova aquisição.');
    const key = entry.key;
    const details = [entry.job, entry.path, entry.element, entry.condition].filter(value => value && value !== 'Nenhum');
    const title = entry.name + (label && key !== 'sangue-fervente' ? ' · ' + label : '');
    const power = { key, element, choice, enhanced, path: entry.path, job: entry.job };
    const requirements = { nex: entry.nex || 0, notes: details.join(' · '),
      ...(attribute ? { attribute: attribute[1], value: Number(attribute[2]) } : {}) };
    const original = enhanced ? existing : {
      id: makeId(), name: title, category: entry.category, requirements, mode: entry.cost ? 'active' : 'passive',
      cost: entry.cost || 0, execution: entry.execution, duration: entry.duration, effects: [],
      description: rituals.fromPlain(entry.description), notes: rituals.fromPlain(entry.hint),
    };
    const item = motor.ability({ ...original, power, ...(enhanced ? {
      description: original.description + '<br><b>Afinidade</b><br>' + rituals.fromPlain(entry.affinity),
      ...(key === 'arma-de-sangue' ? { cost: 0, mode: 'passive', duration: 'Permanente' } : {}),
      ...(key === 'surto-temporal' ? { duration: 'Uma vez por turno' } : {}),
    } : {}) }, rituals.rich, rituals.fromPlain);
    const ritual = granted && rituals.learn(granted, false, makeId(), rules.parseDice);
    return { item, ritual, affinity: enhanced ? element : sheet.affinity, replace: enhanced ? existing : null };
  }

  const api = { inspect, learn, finalRitual, entries, classes, automatic, fold };
  if (node) module.exports = api;
  else window.LimiarAprendizado = api;
})();
