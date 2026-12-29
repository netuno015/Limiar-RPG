(() => {
  'use strict';

  const classes = {
    Combatente: { icon: 'swords', color: 'red', attributes: 'Força e Vigor', description: 'Confronto direto, resistência e proteção do grupo.', suggested: [1, 3, 1, 1, 3], benefit: 'Proteção de campo', benefitText: 'Combine com a mesa como proteger um aliado sob ameaça.' },
    Especialista: { icon: 'contact', color: 'blue', attributes: 'Intelecto e Agilidade', description: 'Investigação, tecnologia e soluções versáteis.', suggested: [3, 1, 3, 1, 1], benefit: 'Área de especialidade', benefitText: 'Escolha um campo de conhecimento para orientar suas investigações.' },
    Ocultista: { icon: 'eye', color: 'purple', attributes: 'Intelecto e Presença', description: 'Conhecimento paranormal e uso de rituais.', suggested: [1, 1, 3, 3, 1], benefit: 'Prática ritualística', benefitText: 'Registre seu ritual inicial e configure o custo acordado com a mesa.' },
  };
  const attributes = { AGI: ['Agilidade', 'Movimento, equilíbrio e reflexos.'], FOR: ['Força', 'Poder físico e esforço.'], INT: ['Intelecto', 'Raciocínio, conhecimento e investigação.'], PRE: ['Presença', 'Influência, percepção social e atuação.'], VIG: ['Vigor', 'Resistência física e Vida.'] };
  const steps = ['Identidade', 'Classe', 'Atributos', 'Perícias', 'Revisão'];
  const blankPoints = () => Object.fromEntries(Object.keys(attributes).map((key) => [key, 1]));
  const draftKey = 'limiar-rpg-draft-v1';

  async function loadImage(file) {
    if (!file || file.size > 6 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use JPEG, PNG ou WebP de até 6 MB.');
    const bitmap = await createImageBitmap(file);
    try {
      const ratio = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bitmap.width * ratio)), height: Math.max(1, Math.round(bitmap.height * ratio)) });
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', .82);
    } finally { bitmap.close(); }
  }

  function cutImage(source, settings = {}, width = 380, height = width) {
    if (!source) return Promise.resolve('');
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const base = Math.max(width / img.width, height / img.height) * ((Number(settings.zoom) || 100) / 100);
        const w = img.width * base;
        const h = img.height * base;
        const x = (width - w) * ((100 + (Number(settings.x) || 0)) / 200);
        const y = (height - h) * ((100 + (Number(settings.y) || 0)) / 200);
        canvas.getContext('2d').drawImage(img, x, y, w, h);
        resolve(canvas.toDataURL('image/jpeg', .86));
      };
      img.onerror = () => reject(new Error('A imagem não pôde ser aberta.'));
      img.src = source;
    });
  }

  function pentagon(points) {
    const coordinates = [0, 1, 2, 3, 4].map((i) => [Math.sin(i * Math.PI * 2 / 5), -Math.cos(i * Math.PI * 2 / 5)]);
    const marks = coordinates.map(([x, y], index) => `<span class="wizard-point" style="--x:${50 + x * 45}%;--y:${50 + y * 42}%">${Object.keys(attributes)[index]}<b>${points[Object.keys(attributes)[index]]}</b></span>`).join('');
    return `<div class="wizard-graph" aria-label="Gráfico de atributos"><canvas width="220" height="190" aria-hidden="true"></canvas>${marks}</div>`;
  }

  function drawGraph(root, points) {
    const canvas = root.querySelector('.wizard-graph canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const coordinates = [0, 1, 2, 3, 4].map((i) => [Math.sin(i * Math.PI * 2 / 5), -Math.cos(i * Math.PI * 2 / 5)]);
    const plot = (weights) => {
      ctx.beginPath();
      coordinates.forEach(([x, y], index) => ctx[index ? 'lineTo' : 'moveTo'](110 + x * 86 * weights[index], 94 + y * 73 * weights[index]));
      ctx.closePath();
    };
    ctx.clearRect(0, 0, 220, 190);
    ctx.strokeStyle = '#51406a';
    for (const scale of [.33, .66, 1]) { plot([scale, scale, scale, scale, scale]); ctx.stroke(); }
    plot(Object.values(points).map((value) => value / 3));
    ctx.fillStyle = '#9258f664'; ctx.fill();
    ctx.strokeStyle = '#c8a3ff'; ctx.stroke();
  }

  function open(root, host, complete) {
    const { esc, icon, fields, skills } = host;
    const wizardKey = host.draftOwner ? `${draftKey}:${host.draftOwner}` : draftKey;
    let saved;
    try { saved = host.portal ? host.portal.draft : JSON.parse(localStorage.getItem(wizardKey)); } catch { saved = null; }
    let draft = { step: 0, name: '', player: host.player(), age: '', origin: '', appearance: '', personality: '', description: '', notes: '',
      className: '', attributes: blankPoints(), trained: [], originSkills: [], ability: false, source: '', zoom: 100, x: 0, y: 0, ...(saved || {}) };
    if (saved) {
      for (const key of ['name','player','age','origin','appearance','personality','description','notes']) {
        if (typeof draft[key] !== 'string') draft[key] = '';
      }
      if (typeof draft.source !== 'string' || !/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(draft.source)) draft.source = '';
      if (!Number.isInteger(draft.step) || draft.step < 0 || draft.step > 4) draft.step = 0;
      if (typeof draft.className !== 'string' || !Object.hasOwn(classes, draft.className)) draft.className = '';
      const defaults = blankPoints();
      for (const key of Object.keys(defaults)) {
        const value = draft.attributes?.[key];
        if (Number.isInteger(value) && value >= 0 && value <= 3) defaults[key] = value;
      }
      draft.attributes = defaults;
      for (const key of ['trained','originSkills']) draft[key] = Array.isArray(draft[key]) ?
        draft[key].filter(value => skills.some(skill => skill.key === value)) : [];
      for (const key of ['zoom','x','y']) if (!Number.isInteger(draft[key])) draft[key] = key === 'zoom' ? 100 : 0;
    }
    draft.player = host.player() || draft.player;
    let error = '';
    let query = '';
    let filter = '';
    let training = '';
    let busy = false;
    let revision = 0;
    const points = () => 9 - Object.values(draft.attributes).reduce((n, value) => n + value, 0);
    const currentClass = () => classes[draft.className];
    const mechanics = window.LimiarMecanicas;
    const origins = window.LimiarOrigens, ui = window.LimiarOrigensUI;
    if (!origins.get(draft.originPlan?.originId)) draft.originPlan = null;
    else {
      const old = draft.originPlan;
      draft.originPlan = {...origins.planOptions(old),manualOnly:false,swaps:Array.isArray(old.swaps) ? old.swaps.slice(0,2).map(k=>mechanics.skillIndex.has(k) ? k : '') : [],
        giftKey:typeof old.giftKey === 'string' ? old.giftKey : '', giftChoice:typeof old.giftChoice === 'string' ? old.giftChoice : ''};
      const entry=origins.get(old.originId);
      draft.origin = entry.name;
      draft.originSkills = entry.skills.length ? entry.skills : [...new Set(draft.originSkills)].slice(0,2);
    }
    draft.classPicks = origins.classPicks(draft.originPlan || draft).classPicks;
    const distribution = () => ({ ...origins.classPicks(draft), ...draft.originPlan, selected: draft.trained, origin: draft.originSkills });
    const allocation = () => mechanics.skillAllowance(draft.className,draft.attributes.INT,distribution());
    const selection = () => origins.get(draft.originPlan?.originId);
    let library;
    function previewGift(sheet) {
      if (selection()?.id !== 'cultista-arrependido') return '';
      if (!library) return 'Carregando poder paranormal…';
      try {
        const {item} = window.LimiarOrigemFicha.cultistPower({...sheet,abilities:[],rituals:[],skills:{}},draft.originPlan,library,host.editor.makeId);
        sheet.effectSources = window.LimiarMotor.effectSources({abilities:[item]});
        return item.name;
      } catch (error) { return error.message; }
    }
    function chooseOrigin() {
      const sheet = previewSheet();
      Object.assign(sheet,{abilities:[],rituals:[],attacks:[],inventory:[],skills:{},trainingPlan:distribution()});
      sheet.identity.origin = draft.origin;
      ui.open(host.editor,sheet,(plan,catalog)=>{
        if (catalog) library=catalog;
        draft.classPicks=origins.classPicks(plan || draft.originPlan).classPicks;
        draft.originPlan=plan;
        draft.originSkills=plan?.origin || [];
        draft.origin=selection()?.name || '';
        save();render();
      },true);
    }
    function previewSheet() {
      const core = window.LimiarRules.normalizeResourceSheet({ identity:{ name:draft.name,class:draft.className },attributes:draft.attributes });
      core.trainingPlan = distribution();
      return core;
    }
    const listNames = (keys) => keys.map((key) => mechanics.skillIndex.get(key).name).join(', ') || 'Nenhuma';
    const button = (label, action, value = '', className = '') => `<button type="button" class="button ${className}" data-wizard="${action}" data-option="${esc(value)}">${esc(label)}</button>`;
    function save() {
      if (host.portal) { host.portal.saveDraft(draft); return true; }
      try { localStorage.setItem(wizardKey, JSON.stringify(draft)); return true; }
      catch { error = 'O navegador não conseguiu salvar o rascunho.'; return false; }
    }
    function summary() {
      const rule = currentClass();
      const sheet = previewSheet();
      const gift = previewGift(sheet);
      const resources = window.LimiarRules.resourceValues(sheet);
      const entry = selection(), san = origins.sanity(sheet);
      return `<aside class="wizard-preview"><div class="wizard-portrait" data-crop-preview>${icon('contact')}</div><div><h2>${esc(draft.name || 'Novo agente')}</h2><p>${esc(draft.className || 'Classe por escolher')}</p></div>${pentagon(draft.attributes)}<div class="wizard-stats"><span>Vida <b>${resources.hp.max}</b></span><span>Determinação <b>${resources.determination.max}</b></span></div>${rule ? `<p>${esc(rule.attributes)}</p>` : ''}${entry ? `<div class="origin-brief"><b>${esc(entry.name)} · ${esc(entry.power)}</b><p>${esc(entry.training)}</p>${gift ? `<p data-origin-gift>${esc(gift)}</p>` : ''}${san && ['cultista-arrependido','vitima'].includes(entry.id) ? `<small>SAN inicial com origem · ${san.max} · separada de PD</small>` : ''}</div>` : ''}</aside>`;
    }
    function choices() {
      const area = root.querySelector('#wizard-skills');
      if (!area) return;
      const plan = allocation();
      const all = [...plan.automatic, ...plan.chosen];
      const entries = skills.filter((skill) => (!filter || skill.attr === filter) && (!query || skill.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(query)) && (!training || all.includes(skill.key) === (training === 'trained')));
      area.innerHTML = entries.map(({ key, name, attr, marks }) => {
        const automatic = plan.automatic.includes(key);
        const sources = [plan.mandatory.includes(key) && 'Classe', plan.swaps.includes(key) && 'Substituição de classe', plan.origin.includes(key) && 'Origem', plan.selected.includes(key) && !plan.mandatory.includes(key) && 'Livre escolha'].filter(Boolean).join(' · ');
        return `<label class="wizard-skill" data-rank="${all.includes(key) ? 5 : 0}" title="${esc(attributes[attr][1])}${marks.includes('*') ? ' Requer treinamento para uso.' : ''}"><input type="checkbox" name="trained" value="${key}" ${all.includes(key) ? 'checked' : ''} ${automatic ? 'disabled' : ''}><span>${esc(name)}${esc(marks)}${sources ? `<small>${sources}</small>` : ''}</span><small>${attr}</small></label>`;
      }).join('') || '<p>Nenhuma perícia encontrada.</p>';
    }
    function refreshTraining() {
      const counters = root.querySelector('#training-count');
      if (!counters) return;
      const plan = allocation();
      counters.innerHTML = `<strong>${esc(draft.className)} · Intelecto ${draft.attributes.INT}</strong><div>${plan.chosen.length}/${plan.selectable} escolhas · ${plan.remaining < 0 ? `Remova ${-plan.remaining}` : `${plan.remaining} restantes`}</div><progress aria-label="Perícias de livre escolha" max="${Math.max(1, plan.selectable)}" value="${Math.min(plan.chosen.length, plan.selectable)}"></progress><small>Classe: ${esc(listNames(plan.mandatory))}</small><small>Origem: ${esc(listNames(plan.origin))}</small>${plan.collisions.length?`<small>Substituições da classe · ${plan.swaps.length}/${plan.collisions.length}</small>`:''}`;
    }
    async function previewImage() {
      const version = ++revision;
      const target = root.querySelector('[data-crop-preview]');
      if (!target || !draft.source) return;
      const source = await cutImage(draft.source, draft).catch(() => '');
      if (version === revision && target.isConnected && source) target.innerHTML = `<img src="${source}" alt="Recorte do avatar">`;
    }
    function render() {
      const rule = currentClass();
      let content;
      if (draft.step === 0) {
        const labels = [['name', 'Nome do personagem'], ['player', 'Nome do jogador'], ['age', 'Idade'], ['origin', 'Origem'], ['appearance', 'Aparência'], ['personality', 'Personalidade'], ['description', 'História'], ['notes', 'Observações']];
        content = `<div class="form-grid">${labels.map(([key, title], index) => key === 'origin' ? `<div class="origin-inline">${selection() ? `<strong>${esc(draft.origin)}</strong>` : fields(key,'Origem livre',draft.origin)}${button(selection() ? 'Trocar origem' : 'Escolher origem','origin','','outline-accent')}</div>` : fields(key, title, draft[key], index >= 4 ? 'textarea' : 'text', { required: index === 0, placeholder: key === 'player' ? 'Nome do jogador' : '' })).join('')}</div><label class="field wizard-upload"><span>Avatar</span><input type="file" name="avatar" accept="image/jpeg,image/png,image/webp"></label>${draft.source ? `<div class="wizard-crop">${[['zoom', 'Escala', 100, 240], ['x', 'Posição horizontal', -100, 100], ['y', 'Posição vertical', -100, 100]].map(([key, label, min, max]) => `<label>${label}<input name="${key}" type="range" min="${min}" max="${max}" value="${draft[key]}"></label>`).join('')}${button('Remover imagem', 'clear-avatar')}</div>` : ''}`;
      } else if (draft.step === 1) {
        content = `<div class="wizard-classes" role="group" aria-label="Escolha de classe">${Object.entries(classes).map(([key, item]) => {
          const plan = mechanics.skillAllowance(key, draft.attributes.INT, distribution());
          return `<button type="button" class="wizard-class ${item.color}" aria-pressed="${draft.className === key}" data-wizard="class" data-option="${key}">${icon(item.icon)}<strong>${key}</strong><span>${esc(item.description)}</span><small>${esc(item.attributes)} · ${plan.selectable} escolhas${plan.mandatory.length ? ` + ${plan.mandatory.length} de classe` : ''}</small><small>${esc(item.benefit)}</small></button>`;
        }).join('')}</div>`;
      } else if (draft.step === 2) {
        content = `<div class="section-row"><b>${points()} pontos disponíveis</b><div class="action-row">${button('Sugestão da classe', 'suggest')}${button('Redefinir', 'reset')}</div></div><div class="wizard-attrs">${Object.entries(attributes).map(([key, [name, help]]) => `<div class="wizard-attr"><span><b>${name}</b><small>${help}</small></span><div class="action-row">${button('−', 'attribute', `${key}:-1`)}<input name="attr-${key}" aria-label="${name}" class="text-input" inputmode="numeric" type="number" min="0" max="3" value="${draft.attributes[key]}">${button('+', 'attribute', `${key}:1`)}</div></div>`).join('')}</div>`;
      } else if (draft.step === 3) {
        content = `<div class="training-summary" id="training-count" aria-live="polite"></div><div class="origin-brief">${button('Biblioteca de origens','origin')}${selection() ? `<p>${esc(selection().name)} · ${esc(selection().power)} · ${esc(listNames(draft.originSkills))}</p>${selection().id==='amnesico' && draft.originSkills.length<2 ? '<small>Há escolhas pendentes do mestre.</small>' : ''}` : ''}${ui.classChoices(host.editor,draft.className,draft.attributes,distribution())}</div><details class="origin-skills" ${selection()?'hidden':''}><summary>Treinamentos concedidos pela origem</summary><p>Marque apenas as perícias que a origem conceder conforme a sua mesa.</p><div class="wizard-skills">${skills.map(({ key, name }) => `<label class="wizard-skill"><input type="checkbox" name="origin-trained" value="${key}" ${draft.originSkills.includes(key) ? 'checked' : ''}>${esc(name)}</label>`).join('')}</div></details><div class="filter-bar"><input class="text-input" type="search" name="search" value="${esc(query)}" placeholder="Pesquisar perícias" aria-label="Pesquisar perícias"><select name="filter" class="text-input" aria-label="Atributo da perícia"><option value="">Todos os atributos</option>${Object.entries(attributes).map(([key, [label]]) => `<option ${filter === key ? 'selected' : ''} value="${key}">${label}</option>`).join('')}</select><select name="training" class="text-input" aria-label="Treinamento"><option value="">Todas</option><option value="trained" ${training === 'trained' ? 'selected' : ''}>Selecionadas</option><option value="available" ${training === 'available' ? 'selected' : ''}>Disponíveis</option></select></div><div id="wizard-skills" class="wizard-skills"></div><label class="wizard-skill"><input name="ability" type="checkbox" ${draft.ability ? 'checked' : ''}><span>${esc(rule.benefit)}<small>${esc(rule.benefitText)} Requer ${esc(draft.className)}.</small></span></label>`;
      } else {
        const plan = allocation();
        content = `<dl class="wizard-review"><dt>Jogador</dt><dd>${esc(draft.player)}</dd><dt>Origem</dt><dd>${esc(draft.origin || '—')}</dd>${selection()?`<dt>Poder de origem</dt><dd>${esc(selection().power)} · ${esc(selection().usage)}<br>${esc(selection().description)}</dd>`:''}<dt>Perícias de livre escolha</dt><dd>${esc(listNames(plan.chosen))}</dd><dt>Perícias de classe</dt><dd>${esc(listNames([...plan.mandatory,...plan.swaps]))}</dd><dt>Perícias de origem</dt><dd>${esc(listNames(plan.origin))}</dd><dt>Habilidade inicial</dt><dd>${esc(draft.ability ? rule.benefit : '—')}</dd>${[['appearance', 'Aparência'], ['personality', 'Personalidade'], ['description', 'História'], ['notes', 'Observações']].filter(([key]) => draft[key]).map(([key, label]) => `<dt>${label}</dt><dd>${esc(draft[key])}</dd>`).join('')}</dl>`;
      }
      root.innerHTML = `<p class="eyebrow">Ficha de personagem</p><h1>Novo agente</h1><nav class="wizard-stepper" aria-label="Etapas da criação">${steps.map((step, index) => `<button type="button" class="button ${index === draft.step ? 'primary' : ''}" data-wizard="step" data-option="${index}" ${index === draft.step ? 'aria-current="step"' : ''}>${index + 1}. ${step}</button>`).join('')}</nav><div class="wizard-layout"><section class="panel wizard-panel"><h2>${steps[draft.step]}</h2>${content}<p class="form-error" role="alert">${esc(error)}</p><div class="form-actions">${draft.step ? button('Voltar', 'prev') : button('Sair', 'exit')}${draft.step === 4 ? button('Editar informações', 'step', '0') : ''}${button('Salvar rascunho', 'save')}${draft.step === 4 ? button('Criar agente', 'create', '', 'primary') : button('Continuar', 'next', '', 'primary')}</div></section>${summary()}</div>`;
      choices(); refreshTraining(); drawGraph(root, draft.attributes); previewImage();
    }
    function validate(step) {
      if (step === 0 && !draft.name.trim()) return 'Informe o nome do agente.';
      if (host.portal && draft.name.trim().length > 100) return 'O nome na conta pode ter até 100 caracteres.';
      if (step === 1 && !currentClass()) return 'Escolha uma das três classes.';
      if (step === 2 && points() !== 0) return 'Distribua todos os pontos disponíveis.';
      if (step === 3 && allocation().remaining < 0) return 'Escolha quais perícias de livre escolha remover para respeitar o limite.';
      if (step === 3 && allocation().swaps.length < allocation().collisions.length) return 'Escolha uma perícia substituta para cada treino repetido da classe.';
      return '';
    }
    function go(next) {
      if (!Number.isInteger(next) || next < 0 || next > 4) return;
      if (next > draft.step) for (let step = 0; step < next; step++) {
        const reason = validate(step);
        if (reason) { draft.step = step; error = reason; render(); return; }
      }
      draft.step = next; save(); render(); root.querySelector('h2')?.scrollIntoView({ block: 'nearest' });
    }
    function updateAttr(key, value) {
      if (!Object.hasOwn(attributes, key) || !Number.isInteger(value) || value < 0 || value > 3 || value - draft.attributes[key] > points()) return;
      draft.attributes[key] = value;
      save(); render(); root.querySelector(`input[name="attr-${key}"]`)?.focus({ preventScroll: true });
    }
    const onInput = (event) => {
      const { name, value, checked } = event.target;
      if (name === 'search') { query = value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, ''); choices(); return; }
      if (name === 'filter') { filter = value; choices(); return; }
      if (name === 'training') { training = value; choices(); return; }
      if (name === 'trained') {
        if (checked && allocation().remaining <= 0) { event.target.checked = false; host.toast('Todas as escolhas de perícia foram usadas.', true); return; }
        // Uma escolha livre reatribuída não deve reaparecer como excesso ao trocar a origem.
        const available = draft.originPlan && draft.trained.length >= allocation().selectable ? allocation().chosen : draft.trained;
        draft.trained = checked ? [...available, value] : draft.trained.filter((key) => key !== value);
        refreshTraining();
        if (training) choices();
        else {
          event.target.closest('.wizard-skill').dataset.rank = checked ? '5' : '0';
          const label = event.target.nextElementSibling;
          if (checked) { const source = document.createElement('small'); source.textContent = 'Livre escolha'; label.append(source); }
          else label.querySelector('small')?.remove();
        }
      } else if (name === 'origin-trained') {
        if (checked && draft.originSkills.length >= 12) { event.target.checked = false; return; }
        draft.originSkills = checked ? [...draft.originSkills, value] : draft.originSkills.filter((key) => key !== value);
        choices(); refreshTraining();
      } else if (name === 'ability') draft.ability = checked;
      else if (['zoom', 'x', 'y'].includes(name)) { draft[name] = Number(value); previewImage(); }
      else if (['name', 'player', 'age', 'origin', 'appearance', 'personality', 'description', 'notes'].includes(name)) {
        draft[name] = value;
        if (name === 'name') root.querySelector('.wizard-preview h2').textContent = value.trim() || 'Novo agente';
      } else return;
      save();
    };
    const onChange = async (event) => {
      const { name, value, files } = event.target;
      const previous = distribution();
      if ((draft.originPlan || draft.classPicks) && ui.changeClassPick(draft.originPlan || draft,name,value)) {
        if (draft.originPlan) {
          draft.classPicks = draft.originPlan.classPicks;
          draft.originPlan.swaps = name.startsWith('classPick')
            ? mechanics.retainSwaps(draft.className,draft.attributes.INT,previous,distribution()) : allocation().slots;
        }
        save(); render(); return;
      }
      if (name?.startsWith('attr-')) { updateAttr(name.slice(5), Number(value)); return; }
      if (name !== 'avatar' || !files?.[0]) return;
      try { draft.source = await loadImage(files[0]); Object.assign(draft, { zoom: 100, x: 0, y: 0 }); save(); render(); }
      catch (reason) { error = reason.message; render(); }
    };
    function close() { controller.abort(); }
    const onClick = async (event) => {
      const node = event.target.closest('[data-wizard]');
      if (!node) return;
      const { wizard: action, option } = node.dataset;
      error = '';
      if (action === 'origin') return chooseOrigin();
      if (action === 'prev' || action === 'next' || action === 'step') return go(action === 'step' ? Number(option) : draft.step + (action === 'prev' ? -1 : 1));
      // No portal a saída pode ser recusada se o rascunho não for salvo.
      if (action === 'exit') { if (!host.portal) close(); host.exit(); return; }
      if (action === 'save') {
        if (host.portal) host.portal.saveDraft(draft, true);
        else if (save()) host.toast('Rascunho salvo neste dispositivo.');
        return;
      }
      if (action === 'class' && Object.hasOwn(classes, option) && option !== draft.className) {
        draft.className = option; draft.ability = false;
        if (draft.originPlan) draft.originPlan.swaps=[];
      }
      if (action === 'clear-avatar') draft.source = '';
      if (action === 'reset') draft.attributes = blankPoints();
      if (action === 'suggest') draft.attributes = Object.fromEntries(Object.keys(attributes).map((key, index) => [key, currentClass().suggested[index]]));
      if (action === 'attribute') { const [key, step] = option.split(':'); return updateAttr(key, draft.attributes[key] + Number(step)); }
      if (action === 'create') {
        if (busy) return;
        for (let step = 0; step < 4; step++) if (validate(step)) return go(step + 1);
        busy = true; node.disabled = true;
        try {
          const result = { ...draft, avatar: await cutImage(draft.source, draft), chosenAbility: draft.ability ? { name: currentClass().benefit, notes: currentClass().benefitText, category: 'class' } : null };
          await complete(result);
          if (!host.portal) localStorage.removeItem(wizardKey);
          close();
        } catch (reason) { error = reason.message; render(); }
        finally { busy = false; }
        return;
      }
      save(); render();
    };
    const controller = new AbortController();
    const options = { signal: controller.signal };
    root.addEventListener('input', onInput, options);
    root.addEventListener('change', onChange, options);
    root.addEventListener('click', onClick, options);
    render();
    if (selection()?.id === 'cultista-arrependido') {
      window.LimiarFichaEditor.powerLibrary().then(result=>{
        if (controller.signal.aborted || selection()?.id!=='cultista-arrependido') return;
        library=result;
        root.querySelector('.wizard-preview').outerHTML=summary();
        drawGraph(root,draft.attributes);
        previewImage();
      }).catch(error=>{ if (!controller.signal.aborted) host.toast(error.message,true); });
    }
    return close;
  }

  window.LimiarCriacao = { open, loadImage, cutImage };
})();
