(() => {
  'use strict';
  const rules = window.LimiarRules;
  const { motor, rituals, mechanics } = rules;
  const names = Object.entries;
  const glyphs = { attribute: 'activity', skill: 'target', hp: 'heart', determination: 'bolt', defense: 'shield', nex: 'eye', dt: 'spark', damage: 'swords', movement: 'trend' };
  const options = (list) => Object.entries(list);
  const sign = (value) => `${value > 0 ? '+' : ''}${value}`;
  const detailsOpen = new Map();
  const filters = { abilities: { search: '', category: '', order: 'name' }, rituals: { search: '', element: '', circle: '', favorite: false, order: 'name' } };
  const fold = (value) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const labels = { class: 'Habilidades de classe', origin: 'Habilidades de origem', path: 'Habilidades de trilha', paranormal: 'Poderes paranormais' };

  function richField(key, label, value, esc) {
    return `<section class="rich-field wide" data-rich="${key}"><b id="rich-${key}">${esc(label)}</b><div class="rich-toolbar" role="toolbar" aria-label="Formatação de ${esc(label)}">${[['bold', 'Negrito', 'B'], ['italic', 'Itálico', 'I'], ['underline', 'Sublinhado', 'U'], ['strikeThrough', 'Tachado', 'S̶'], ['insertUnorderedList', 'Lista', '•'], ['insertOrderedList', 'Lista numerada', '1.'], ['formatBlock:blockquote', 'Citação', '❞'], ['removeFormat', 'Limpar formatação', 'Limpar']].map(([cmd, title, icon]) => `<button class="button" type="button" data-rich-command="${cmd}" title="${title}" aria-label="${title}">${icon}</button>`).join('')}<select data-rich-block aria-label="Estilo do parágrafo"><option value="p">Parágrafo</option><option value="h2">Título</option><option value="h3">Subtítulo</option></select><label title="Cor do texto"><span class="sr-only">Cor do texto</span><input type="color" data-rich-color="foreColor" value="#a78bfa"></label><label title="Marca-texto"><span class="sr-only">Marca-texto</span><input type="color" data-rich-color="hiliteColor" value="#72542b"></label></div><div class="rich-input" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="rich-${key}" spellcheck="true">${rituals.rich(value)}</div></section>`;
  }

  function wireRich(form) {
    for (const container of form.querySelectorAll('[data-rich]')) {
      const editor = container.querySelector('.rich-input');
      let selection;
      const saveSelection = () => {
        const current = getSelection();
        if (current.rangeCount && editor.contains(current.anchorNode)) selection = current.getRangeAt(0).cloneRange();
      };
      const format = (command, value = null) => {
        editor.focus();
        if (selection && editor.contains(selection.commonAncestorContainer)) { getSelection().removeAllRanges(); getSelection().addRange(selection); }
        document.execCommand('styleWithCSS', false, true);
        document.execCommand(command, false, value);
        saveSelection();
      };
      for (const event of ['pointerup', 'keyup', 'blur', 'input']) editor.addEventListener(event, saveSelection);
      editor.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'x') { event.preventDefault(); format('strikeThrough'); }
      });
      editor.addEventListener('paste', (event) => { event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain').slice(0, 18000)); });
      editor.addEventListener('drop', (event) => event.preventDefault());
      container.querySelector('.rich-toolbar').addEventListener('pointerdown', saveSelection);
      container.addEventListener('click', (event) => {
        const item = event.target.closest('[data-rich-command]');
        if (item) { const [command, value] = item.dataset.richCommand.split(':'); format(command, value); }
      });
      container.addEventListener('change', ({ target }) => {
        if (target.dataset.richColor) format(target.dataset.richColor, target.value);
        if (target.hasAttribute('data-rich-block')) format('formatBlock', target.value);
      });
    }
  }
  const richValues = (form) => Object.fromEntries(Array.from(form.querySelectorAll('[data-rich]'), (node) => [node.dataset.rich, rituals.rich(node.querySelector('.rich-input').innerHTML)]));

  function requirementFields(host, prefix, req = {}) {
    const { field, select } = host;
    return `<details class="wide config-details"><summary>Requisitos</summary><div class="form-grid">${field(`${prefix}level`, 'Nível mínimo', req.level || '', 'number')}${field(`${prefix}nex`, 'NEX mínimo (%)', req.nex || '', 'number', { max: 100 })}${select(`${prefix}attribute`, 'Atributo exigido', [['', 'Nenhum'], ...options(mechanics.attributes)], req.attribute || '')}${field(`${prefix}value`, 'Valor mínimo do atributo', req.value || '', 'number', { max: 99 })}${field(`${prefix}notes`, 'Requisitos narrativos', req.notes, 'textarea')}</div></details>`;
  }
  function readRequirements(input, prefix) {
    return motor.requirements({ level: Number(input[`${prefix}level`]), nex: Number(input[`${prefix}nex`]), attribute: input[`${prefix}attribute`], value: Number(input[`${prefix}value`]), notes: input[`${prefix}notes`] });
  }

  const effectInput = (row, name) => row.querySelector(`[name="effect-${name}"]`);
  const skillOptions = mechanics.skills.map(({ key, name }) => [key, name]);
  const operators = { add: '+', subtract: '−', multiply: '×' };

  function effectRow(host, effect = {}, kind) {
    const { field, select, esc, makeId } = host;
    const ability = kind === 'ability';
    const skill = kind === 'skill';
    const id = esc(effect.id || makeId());
    const remove = '<button type="button" class="button" data-effect-remove>Remover efeito</button>';
    // Não converta limites antigos em adições ao abrir e salvar o editor.
    const legacy = effect.id && (ability ? !Object.hasOwn(motor.operations, effect.op) :
      effect.op !== 'add' || effect.duration || (skill ? effect.ceiling || effect.condition !== 'always' || effect.equipped === effect.manual :
        effect.target !== 'attribute' || effect.manual || effect.condition === 'equipped'));
    if (legacy) {
      const target = mechanics.skillIndex.get(effect.key)?.name || mechanics.attributes[effect.key] || motor.targets[effect.target];
      return `<fieldset class="effect-row" data-effect-id="${id}" data-legacy-effect><legend>Efeito antigo preservado</legend>
        <b>${esc(target)} · ${esc(motor.operationLabel(effect.op))} ${esc(effect.value)}</b>
        <p>Este efeito continua valendo com as regras originais. É possível mantê-lo ou removê-lo.</p>${remove}</fieldset>`;
    }
    const legend = ability ? 'Efeito' : skill ? 'Bônus de perícia' : 'Bônus de atributo';
    const key = `<label class="field"><span>${skill ? 'Perícia' : 'Alvo do efeito'}</span><select name="effect-key" class="text-input"></select></label>`;
    const operation = ability ? select('effect-op', 'Operação', options(motor.operations).map(([value, label]) => [value, `${label} (${operators[value]})`]), effect.op || 'add') : '';
    const condition = skill ?
      select('effect-condition', 'Condição de ativação', [['equipped', 'Equipado'], ['manual', 'Ativado manualmente']], effect.manual ? 'manual' : 'equipped') :
      select('effect-condition', 'Condição de ativação', [['always', 'Sempre'], ['wounded', 'Quando ferido'], ...(ability ? [['equipped', 'Se a origem também estiver equipada']] : [])], effect.condition || 'always');
    const extra = ability ? field('effect-duration', 'Duração em turnos (0 = contínua)', effect.duration ?? 0, 'number') :
      skill ? '' : field('effect-ceiling', 'Limite do bônus (0 = sem limite)', effect.ceiling ?? 0, 'number');
    const activation = ability ? `<label class="checkline"><input type="checkbox" name="effect-manual" ${effect.manual ? 'checked' : ''}>Ativação manual</label>` :
      skill ? '' : `<label class="checkline"><input type="checkbox" name="effect-equipped" ${effect.equipped !== false ? 'checked' : ''}>Exigir que o item esteja equipado</label>`;
    return `<fieldset class="effect-row" data-effect-id="${id}"><legend>${legend}</legend><div class="form-grid">
      ${ability ? select('effect-target', 'Tipo de efeito', options(motor.targets), effect.target || 'attribute') : ''}
      ${key}${operation}
      ${field('effect-value', ability ? 'Valor da modificação' : skill ? 'Valor do bônus' : 'Bônus por aplicação', effect.value ?? 1, 'number', { min: -999, max: 999, required: true })}
      ${field('effect-limit', 'Limite de aplicações', effect.limit ?? 1, 'number', { min: 1, max: 999, required: true })}
      ${extra}${condition}
      <label class="checkline"><input type="checkbox" name="effect-stack" ${effect.stack ? 'checked' : ''}>${skill ? 'Permitir acumulação' : 'Permitir acúmulo'}</label>${activation}
    </div>${remove}</fieldset>`;
  }

  function effectEditor(host, collection = [], kind = 'ability') {
    const skill = kind === 'skill';
    const items = collection.filter((effect) => kind === 'ability' || (effect.target === 'skill') === skill);
    const help = skill ? '<p>Ao equipar, os bônus automáticos entram em vigor. Para os manuais, use Ativar bônus no item. A acumulação considera a quantidade disponível até o limite de cada bônus.</p>' : '';
    return `<section class="wide" data-effects-editor="${kind}">${help}
      <div data-effect-rows>${items.map((item) => effectRow(host, item, kind)).join('')}</div>
      <button type="button" class="button outline-accent" data-effect-add>${skill ? '+ Adicionar bônus de perícia' : '+ Adicionar efeito'}</button>
      <small hidden data-effects-limit>Limite de ${motor.effectLimit} efeitos por registro atingido.</small></section>`;
  }

  function wireEffects(form, host, initial = []) {
    const stored = new Map(initial.map((effect) => [effect.id, effect]));
    const updateLimit = () => {
      const full = form.querySelectorAll('.effect-row').length >= motor.effectLimit;
      for (const button of form.querySelectorAll('[data-effect-add]')) button.disabled = full;
      for (const warning of form.querySelectorAll('[data-effects-limit]')) warning.hidden = !full;
    };
    for (const editor of form.querySelectorAll('[data-effects-editor]')) {
      const kind = editor.dataset.effectsEditor;
      function sync(row, value) {
        if (row.hasAttribute('data-legacy-effect')) return;
        const type = effectInput(row, 'target')?.value || (kind === 'skill' ? 'skill' : 'attribute');
        const select = effectInput(row, 'key');
        const needsKey = ['attribute', 'skill'].includes(type);
        select.parentElement.hidden = !needsKey;
        select.disabled = !needsKey;
        select.required = needsKey;
        const values = type === 'skill' ? skillOptions : options(mechanics.attributes);
        select.replaceChildren(...[['', 'Escolha'], ...values].map(([id, label]) => new Option(label, id)));
        select.value = value || '';
      }
      function syncOperation(row) {
        const input = effectInput(row, 'value');
        if (!input) return;
        const multiply = effectInput(row, 'op')?.value === 'multiply';
        input.min = multiply ? '0' : '-999';
        input.max = multiply ? '10' : '999';
      }
      const rows = editor.querySelector('[data-effect-rows]');
      for (const row of rows.children) {
        sync(row, stored.get(row.dataset.effectId)?.key);
        syncOperation(row);
      }
      editor.addEventListener('change', ({ target }) => {
        if (target.name === 'effect-target') sync(target.closest('.effect-row'));
        if (target.name === 'effect-op') syncOperation(target.closest('.effect-row'));
      });
      editor.addEventListener('click', (event) => {
        if (event.target.closest('[data-effect-remove]')) event.target.closest('.effect-row').remove();
        else if (event.target.closest('[data-effect-add]') && form.querySelectorAll('.effect-row').length < motor.effectLimit) {
          rows.insertAdjacentHTML('beforeend', effectRow(host, {}, kind));
          sync(rows.lastElementChild);
          rows.lastElementChild.querySelector('select').focus();
        } else return;
        updateLimit();
      });
    }
    updateLimit();
  }

  function readEffects(form, initial = []) {
    const stored = new Map(initial.map((effect) => [effect.id, effect]));
    return motor.effects(Array.from(form.querySelectorAll('.effect-row'), (node) => {
      const id = node.dataset.effectId;
      const previous = stored.get(id);
      if (node.hasAttribute('data-legacy-effect')) {
        if (!previous) throw new Error('Efeito antigo indisponível. Reabra o editor.');
        return previous;
      }
      const get = (key) => effectInput(node, key);
      const kind = node.closest('[data-effects-editor]').dataset.effectsEditor;
      const skill = kind === 'skill';
      const condition = get('condition').value;
      const op = kind === 'ability' ? get('op').value : 'add';
      if (!Object.hasOwn(motor.operations, op)) throw new Error('Selecione uma operação válida.');
      if (skill && !['manual', 'equipped'].includes(condition)) throw new Error('Escolha como ativar o bônus de perícia.');
      return { id, target: get('target')?.value || (skill ? 'skill' : 'attribute'), key: get('key').value, op,
        value: Number(get('value').value), limit: Number(get('limit').value), duration: Number(get('duration')?.value || 0),
        ceiling: Number(get('ceiling')?.value ?? previous?.ceiling ?? 0), condition: skill ? 'always' : condition,
        stack: get('stack').checked, equipped: skill ? condition === 'equipped' : get('equipped')?.checked ?? previous?.equipped ?? false,
        manual: skill ? condition === 'manual' : get('manual')?.checked ?? false };
    }));
  }
  function tabFields(sections) {
    return `<div class="editor-section-tabs" role="group" aria-label="Seções do editor">${sections.map(([key, title], index) => `<button class="button${index ? '' : ' primary'}" type="button" data-editor-tab="${key}" aria-pressed="${!index}">${title}</button>`).join('')}</div>${sections.map(([key, title, content], index) => `<section data-editor-section="${key}" ${index ? 'hidden' : ''} aria-label="${title}">${content}</section>`).join('')}`;
  }
  function wireTabs(form) {
    form.addEventListener('click', (event) => {
      const button = event.target.closest('[data-editor-tab]');
      if (!button) return;
      for (const control of form.querySelectorAll('[data-editor-tab]')) { control.classList.toggle('primary', control === button); control.setAttribute('aria-pressed', String(control === button)); }
      for (const section of form.querySelectorAll('[data-editor-section]')) section.hidden = section.dataset.editorSection !== button.dataset.editorTab;
    });
    form.addEventListener('invalid', (event) => {
      const section = event.target.closest('[data-editor-section]');
      if (section?.hidden) form.querySelector(`[data-editor-tab="${section.dataset.editorSection}"]`)?.click();
    }, true);
  }
  const formShell = (host, content) => `<form class="catalog-form">${content}<p class="form-error" role="alert"></p><div class="form-actions">${host.button('Cancelar', 'close-dialog')}<button type="submit" class="button primary">Salvar</button></div></form>`;

  function editAbility(host, item, category, save) {
    const { field, select, esc, openDialog, dialog, makeId } = host;
    const old = item || {};
    const main = `<div class="form-grid">${field('name', 'Nome da habilidade', old.name, 'text', { required: true, wide: true })}${select('category', 'Categoria', options(motor.abilityTypes), old.category || category || 'other')}${select('mode', 'Utilização', [['passive', 'Passiva'], ['active', 'Ativa']], old.mode || 'passive')}${field('cost', 'Custo em PD', old.cost ?? 0, 'number')}${field('execution', 'Execução', old.execution)}${field('duration', 'Duração', old.duration)}${requirementFields(host, 'req_', old.requirements)}${richField('description', 'Descrição', old.description, esc)}${richField('notes', 'Observações', old.notes, esc)}</div>`;
    openDialog(item ? 'Editar habilidade' : 'Nova habilidade', formShell(host, tabFields([['main', 'Habilidade', main], ['effects', 'Efeitos na ficha', effectEditor(host, old.effects)]])), (values) => {
      const form = dialog.querySelector('form');
      save(motor.ability({ ...old, ...values, ...richValues(form), id: old.id || makeId(), cost: Number(values.cost), requirements: readRequirements(values, 'req_'), effects: readEffects(form, old.effects) }, rituals.rich, rituals.fromPlain));
      dialog.close();
    });
    const form = dialog.querySelector('form');
    wireTabs(form); wireRich(form); wireEffects(form, host, old.effects);
  }

  function editRitual(host, item, save) {
    const { field, select, esc, openDialog, dialog, makeId } = host;
    const old = item || {};
    let photo = old.photo || '';
    const main = `<div class="form-grid">${field('name', 'Nome do ritual', old.name, 'text', { required: true, wide: true })}${select('element', 'Elemento', options(rituals.elements), old.element || 'varia')}${field('variable', 'Natureza variável do elemento', old.variable)}<label class="field"><span>Primeira cor do gradiente</span><input type="color" name="colorA" value="${old.colorA || '#A855F7'}"></label><label class="field"><span>Segunda cor do gradiente</span><input type="color" name="colorB" value="${old.colorB || '#38BDF8'}"></label>${select('circle', 'Círculo', [1, 2, 3, 4].map((value) => [String(value), `${value}º Círculo`]), String(old.circle || 1))}${select('execution', 'Forma de execução', options(rituals.executions), old.execution || 'padrao')}${select('range', 'Alcance', options(rituals.ranges), old.range || 'pessoal')}${field('symbol', 'Símbolo personalizado', old.symbol)}<label class="field wide"><span>Imagem do ritual</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"><output data-ritual-photo>${photo ? 'Imagem configurada' : ''}</output></label>${field('area', 'Área', old.area, 'textarea')}${field('target', 'Alvo', old.target, 'textarea')}${field('duration', 'Duração', old.duration, 'textarea')}${field('resistance', 'Resistência', old.resistance, 'textarea')}${richField('description', 'Descrição geral', old.description, esc)}${richField('effectText', 'Efeito', old.effectText, esc)}${richField('notes', 'Observações', old.notes, esc)}</div>`;
    const variants = names(rituals.versions).map(([key, label]) => {
      const prefix = `v_${key}_`;
      const row = old.versions?.[key] || {};
      return [key, label, `<div class="form-grid">${key !== 'normal' ? `<label class="checkline wide"><input type="checkbox" name="${prefix}enabled" ${old.versions?.[key] ? 'checked' : ''}>Disponibilizar versão ${label}</label>` : ''}${field(`${prefix}formula`, 'Dados de dano', row.formula, 'text', { placeholder: '2d6' })}${field(`${prefix}extra`, 'Dados adicionais', row.extra, 'text', { placeholder: '1d4' })}${field(`${prefix}modifier`, 'Modificador fixo', row.modifier ?? 0, 'number', { min: -9999, max: 9999 })}${field(`${prefix}cost`, 'Custo em PD', row.cost ?? 0, 'number')}${select(`${prefix}type`, 'Tipo de dano', [['generic', 'Sem tipo'], ...names(mechanics.damageTypes).map(([id, item]) => [id, item[0]])], row.type || 'generic')}${select(`${prefix}range`, 'Alteração de alcance', [['', 'Usar alcance geral'], ...options(rituals.ranges)], row.range || '')}${field(`${prefix}duration`, 'Alteração de duração', row.duration, 'textarea')}${field(`${prefix}area`, 'Alteração de área', row.area, 'textarea')}${field(`${prefix}resistance`, 'Alteração de resistência', row.resistance, 'textarea')}${richField(`${prefix}description`, 'Descrição da versão', row.description, esc)}${requirementFields(host, `${prefix}req_`, row.requirements)}<output class="dice-preview wide" aria-live="polite" data-dice-preview="${key}"></output></div>`];
    });
    openDialog(item ? 'Editar ritual' : 'Novo ritual', formShell(host, tabFields([['main', 'Ritual', main], ...variants])), (values) => {
      const form = dialog.querySelector('form');
      if (form.dataset.imagePending) throw new Error('Aguarde o processamento da imagem.');
      const rich = richValues(form);
      const versions = Object.fromEntries(Object.keys(rituals.versions).filter((key) => key === 'normal' || values[`v_${key}_enabled`]).map((key) => {
        const prefix = `v_${key}_`;
        const data = Object.fromEntries(['formula', 'extra', 'type', 'range', 'duration', 'area', 'resistance'].map((field) => [field, values[prefix + field]]));
        return [key, { ...data, cost: Number(values[prefix + 'cost']), modifier: Number(values[prefix + 'modifier']), description: rich[prefix + 'description'], requirements: readRequirements(values, `${prefix}req_`) }];
      }));
      save(rituals.normalize({ ...old, ...values, ...rich, id: old.id || makeId(), circle: Number(values.circle), photo, versions }, rules.parseDice));
      dialog.close();
    });
    const form = dialog.querySelector('form');
    wireTabs(form); wireRich(form);
    form.querySelector('[name="photo"]').addEventListener('change', async ({ target }) => {
      if (!target.files[0]) return;
      form.dataset.imagePending = 'true';
      const output = form.querySelector('[data-ritual-photo]');
      try { photo = await window.LimiarCriacao.cutImage(await window.LimiarCriacao.loadImage(target.files[0]), {}, 430); output.textContent = 'Imagem preparada'; }
      catch (error) { output.textContent = error.message; }
      finally { delete form.dataset.imagePending; }
    });
    function preview() {
      const values = new FormData(form);
      for (const node of form.querySelectorAll('[data-dice-preview]')) {
        const prefix = `v_${node.dataset.dicePreview}_`;
        const formula = rituals.combinedDice(values.get(prefix + 'formula')?.trim(), values.get(prefix + 'extra')?.trim(), Number(values.get(prefix + 'modifier')));
        try { const stats = rituals.diceStats(formula, rules.parseDice); node.textContent = stats ? statText(stats) : ''; }
        catch { node.textContent = 'Confira a expressão dos dados.'; }
      }
    }
    form.addEventListener('input', preview); preview();
  }

  const statText = ({ min, max, mean, variance }) => `Mínimo ${min} · Média ${mean.toLocaleString('pt-BR')} · Máximo ${max} · Variância ${variance.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`;

  function resultFormula(host, title, calculation) {
    const { esc } = host;
    return `<dl class="calculation-lines">${calculation.lines.map((item) => `<div><dt>${esc(item.label)}${item.group ? `<small>${esc(item.group)}${item.temporary ? ' · Temporário' : ''}</small>` : ''}</dt><dd data-negative="${item.value < 0}">${sign(item.value)}</dd></div>`).join('')}<div class="total"><dt>${esc(title)}</dt><dd>${sign(calculation.total)}</dd></div></dl>`;
  }

  function effectsSummary(host, item) {
    const { icon, esc } = host;
    return `<div class="effect-badges">${[...new Set(item.effects.map(({ target }) => target))].map((type) => `<span title="${motor.targets[type]}">${icon(glyphs[type] || 'spark')}${motor.targets[type]}</span>`).join('')}</div>`;
  }

  function renderAbilities(host, sheet) {
    const { esc, icon, button } = host;
    const filter = filters.abilities;
    const list = sheet.abilities.filter((item) => (!filter.search || fold(`${item.name} ${item.description}`).includes(fold(filter.search))) && (!filter.category || (filter.category === 'favorite' ? item.favorite : item.category === filter.category)));
    if (filter.order === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const category = Object.hasOwn(labels, filter.category) ? filter.category : '';
    const add = category === 'path' ? '+ Habilidade de trilha' : category === 'paranormal' ? '+ Poder paranormal' : '+ Nova habilidade';
    const tabs = [['', 'Todas'], ...options(labels), ['favorite', 'Favoritos']];
    return `<div class="play-body catalog"><div class="section-row"><h3 class="play-section-title">${icon('spark')}Habilidades</h3>${button(add, 'catalog-edit', `abilities:new:${category}`, '', 'outline-accent')}</div><div class="power-tools">${button('Biblioteca de habilidades', 'power-library', '', 'book', 'primary')}<div class="origin-tools">${button('Biblioteca de origens','origin-library','','book')}${rules.origins.current(sheet) ? button(rules.origins.current(sheet).power,'origin-panel','','spark') : ''}</div></div><div class="catalog-tabs" role="group" aria-label="Categorias de habilidades">${tabs.map(([key, label]) => `<button class="button${filter.category === key ? ' primary' : ''}" type="button" aria-pressed="${filter.category === key}" data-action="catalog-category" data-value="${key}">${label}</button>`).join('')}</div>${toolbar(host, 'abilities')}<div class="catalog-items">${list.map((item) => {
      const id = `abilities:${item.id}`;
      const active = (sheet.combat.activations?.[item.id] || []).length;
      const manual = item.mode === 'active' || item.effects.some((effect) => effect.manual || effect.duration);
      const requirements = [item.requirements.level && `Nível ${item.requirements.level}`, item.requirements.nex && `NEX ${item.requirements.nex}%`, item.requirements.attribute && `${item.requirements.attribute} ${item.requirements.value}`, item.requirements.notes].filter(Boolean);
      return `<details class="catalog-card" data-active-effect="${!!active}" data-catalog-details="${esc(id)}"${detailsOpen.get(id) ? ' open' : ''}><summary><span class="catalog-glyph">${icon(item.category === 'paranormal' ? 'eye' : 'spark')}</span><span class="catalog-title"><b>${esc(item.name)}</b><small>${motor.abilityTypes[item.category]}${item.power?.enhanced ? ' · Afinidade' : ''}${item.power && !item.cost ? '' : ` · ${item.cost} ${esc(host.pointsLabel())}`} · ${item.mode === 'active' ? 'Ativa' : item.power ? 'Aprendida' : 'Passiva'}${item.effects.length ? ' · Efeitos na ficha' : ''}${active ? ` · Ativa ×${active}` : ''}${item.favorite ? ' · ★' : ''}</small></span>${icon('chevron-right', 'catalog-arrow')}</summary><div class="catalog-card-body">${effectsSummary(host, item)}${item.description ? `<div class="catalog-rich">${rituals.rich(item.description)}</div>` : ''}<dl class="catalog-facts">${[['Requisitos', requirements.join(' · ')], ['Execução', item.execution], ['Duração', item.duration]].filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${item.effects.length ? `<ul class="effect-list">${item.effects.map((effect) => `<li>${icon(glyphs[effect.target] || 'spark')} ${motor.targets[effect.target]} ${esc(mechanics.skillIndex.get(effect.key)?.name || effect.key)} · ${motor.operationLabel(effect.op)} ${esc(effect.value)}${effect.duration ? ` · ${effect.duration} turnos` : ''}${effect.manual ? ' · Manual' : ''}</li>`).join('')}</ul>` : ''}${item.notes ? `<div class="catalog-rich"><b>Observações</b>${rituals.rich(item.notes)}</div>` : ''}<div class="action-row">${manual ? button('Ativar habilidade', 'ability-activate', item.id, 'bolt', 'outline-accent') : ''}${active ? button('Desativar', 'ability-deactivate', item.id) : ''}${button(item.favorite ? 'Remover favorito' : 'Favoritar', 'catalog-favorite', id)}${button('Editar', 'catalog-edit', id, 'pencil')}${button('Excluir', 'entry-delete', id, 'trash')}</div></div></details>`;
    }).join('') || '<p class="play-note">Nenhuma habilidade nesta seleção.</p>'}</div></div>`;
  }

  function toolbar(host, group) {
    const { esc, button } = host;
    const filter = filters[group];
    const ritual = group === 'rituals';
    return `<div class="filter-bar catalog-filters"><input type="search" class="text-input" data-catalog-filter="search" data-list="${group}" aria-label="Pesquisar ${ritual ? 'rituais' : 'habilidades'}" placeholder="Pesquisar ${ritual ? 'rituais' : 'habilidades'}" value="${esc(filter.search)}">${ritual ? `<select class="text-input" data-catalog-filter="element" data-list="${group}" aria-label="Filtrar elemento"><option value="">Todos os elementos</option>${names(rituals.elements).map(([key, label]) => `<option value="${key}"${filter.element === key ? ' selected' : ''}>${label}</option>`).join('')}</select><select class="text-input" data-catalog-filter="circle" data-list="${group}" aria-label="Filtrar círculo"><option value="">Todos os círculos</option>${[1, 2, 3, 4].map((circle) => `<option value="${circle}"${filter.circle === String(circle) ? ' selected' : ''}>${circle}º Círculo</option>`).join('')}</select>${button(filter.favorite ? '★ Favoritos' : '☆ Favoritos', 'ritual-filter-favorite')}` : ''}<select class="text-input" data-catalog-filter="order" data-list="${group}" aria-label="Ordenar lista"><option value="name">De A a Z</option><option value="record"${filter.order === 'record' ? ' selected' : ''}>Ordem de cadastro</option></select></div><div class="catalog-expand action-row">${button('Expandir todas', 'catalog-expand', 'true')}${button('Recolher todas', 'catalog-expand', 'false')}</div>`;
  }

  function ritualBadge(host, ritual) {
    const { esc } = host;
    if (ritual.element !== 'varia') return window.LimiarArmas.badge(ritual.element, esc);
    return `<span class="ritual-variable" style="--a:${ritual.colorA};--b:${ritual.colorB}" title="${esc(ritual.variable || 'Elemento variável')}"><i aria-hidden="true"></i>Varia</span>`;
  }

  const scriptBase = document.currentScript.src;
  const requests = new Map();
  function loadCatalog(file, read) {
    if (!requests.has(file)) requests.set(file, new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => {
        requests.delete(file);
        script.remove();
        reject(new Error('Não foi possível carregar a biblioteca. Feche e tente novamente.'));
      };
      script.src = new URL(file, scriptBase).href;
      script.onerror = fail;
      script.onload = () => read() ? resolve(read()) : fail();
      document.head.append(script);
    }));
    return requests.get(file);
  }
  const loadLibrary = () => loadCatalog('acervo.js?v=1', () => window.LimiarAcervo);

  async function powerLibrary() {
    const [book] = await Promise.all([loadLibrary(), loadCatalog('poderes.js?v=1', () => window.LimiarPoderes)]);
    const model = await loadCatalog('aprendizado.js?v=1', () => window.LimiarAprendizado);
    return { book, model };
  }

  async function finalRitual(sheet, makeId) {
    const { book, model } = await powerLibrary();
    return model.finalRitual(sheet, book, makeId);
  }

  async function openPowers(host, sheet, save) {
    const { esc, openDialog, dialog, select } = host;
    openDialog('Biblioteca de habilidades', '<section class="grimoire power-book"><p role="status">Carregando habilidades…</p></section>');
    const root = dialog.querySelector('.power-book');
    let model, book;
    try {
      ({ book, model } = await powerLibrary());
    } catch (error) { root.textContent = error.message; return; }
    if (!root.isConnected || !dialog.open) return;
    const { entries, classes } = model;
    const types = [['','Todas'],['paranormal','Poder paranormal'],['class','Classe'],['path','Trilha']];
    const scope = e => e.path || e.job || e.element || 'Gerais';
    const titles = e => [e.element, e.job, e.path, e.nex && `NEX ${e.nex}%`].filter(Boolean).join(' · ') || 'Poder geral';
    const index = entries.map((entry, id) => ({ entry, id, title: fold(entry.name), text: fold([entry.name, titles(entry),
      entry.description, entry.condition, entry.affinity, entry.hint].join(' ')) }));
    root.innerHTML = `<div class="grimoire-search">
      <label class="field"><span>Buscar habilidade</span><input type="search" class="text-input" maxlength="100" placeholder="Nome, trilha ou efeito"></label>
      ${select('group','Categoria',types,'')}
      ${select('scope','Elemento, classe ou trilha',[['','Todos']],'')}
      </div>
      <p role="status"></p>
      <div class="grimoire-columns">
        <div class="grimoire-list" role="group" aria-label="Habilidades disponíveis para consulta"></div>
        <div class="grimoire-page"></div>
      </div>`;
    const search = root.querySelector('input');
    const [category, target] = root.querySelectorAll('select');
    const status = root.querySelector('[role=status]');
    const list = root.querySelector('.grimoire-list'), page = root.querySelector('.grimoire-page');
    const unit = esc(host.pointsLabel());
    function show(id, selected) {
      const entry = entries[id];
      for (const button of list.children) button.setAttribute('aria-pressed', String(button.dataset.power === String(id)));
      const plan = model.inspect(entry, sheet, book, selected);
      const detail = value => rituals.fromPlain(value);
      const choice = plan.options ? select('choice', entry.key === 'sangue-fervente' ? 'Atributo ao ficar machucado' :
        ['aprender-ritual','ritual-predileto','lamina-maldita'].includes(entry.key) ? 'Ritual' : 'Elemento', plan.options, plan.choice) : '';
      const cost = entry.cost ? `${entry.cost} ${unit} por ativação` : model.automatic.has(entry.key) ? 'Aplicação automática' : 'Consulte o efeito';
      const group = entry.element ? fold(entry.element) : '';
      const affinity = plan.enhanced && !plan.errors.length;
      page.innerHTML = `<div class="grimoire-text" tabindex="0">
        <div class="grimoire-category" data-element="${esc(group)}">${esc(titles(entry))}</div>
        <h3>${esc(entry.name)}</h3>
        <dl class="catalog-facts"><div><dt>Requisito ou uso</dt><dd>${esc(entry.condition)}</dd></div>
          <div><dt>Na ficha</dt><dd>${cost}</dd></div>
          ${entry.execution ? `<div><dt>Ativação</dt><dd>${esc(entry.execution)}</dd></div>` : ''}
          ${entry.duration ? `<div><dt>Duração</dt><dd>${esc(entry.duration)}</dd></div>` : ''}</dl>
        ${choice}
        <section class="grimoire-version"><h4>Benefício</h4><div class="catalog-rich">${detail(entry.description)}</div></section>
        <section class="grimoire-version"><h4>${entry.affinity ? 'Afinidade' : 'Uso na mesa'}</h4>
          <div class="catalog-rich">${detail(entry.affinity || entry.hint)}</div></section>
        ${plan.granted ? `<p>Inclui ${esc(plan.granted.name)} na aba Rituais sem custo de conjuração.</p>` : ''}
        ${entry.job ? `<details><summary>Regras de ${esc(entry.job)}</summary><p>${esc(classes[entry.job])}</p></details>` : ''}
        <p>Os custos em PE usam a reserva de ${unit} da ficha. Confirme escolhas de progressão, SAN e efeitos situacionais com o mestre.</p>
      </div>
      <div class="power-footer">
        ${plan.errors.length ? `<p>${esc(plan.errors.join(' '))}</p>` : ''}
        ${affinity ? `<label class="checkline"><input type="checkbox" name="affinity">Já transcendi com afinidade de ${esc(rituals.elements[plan.element])} e escolhi novamente este poder.</label>` : ''}
        <button type="button" class="button primary" data-learn-power ${plan.errors.length || affinity ? 'disabled' : ''}>
        ${plan.existing && !plan.enhanced && plan.errors.length ? 'Já está na ficha' :
          plan.enhanced && plan.existing.power.enhanced ? 'Afinidade aplicada' :
          plan.enhanced ? 'Aprimorar por afinidade' : 'Adicionar à ficha'}</button>
      </div>`;
      const option = page.querySelector('select');
      option?.addEventListener('change', () => { show(id, option.value); page.querySelector('select').focus(); });
      const add = page.querySelector('[data-learn-power]');
      const check = page.querySelector('[name=affinity]');
      check?.addEventListener('change', () => { add.disabled = !check.checked; });
      add.addEventListener('click', () => {
        if (!add.isConnected || add.disabled) return;
        try {
          const result = model.learn(entry, sheet, book, plan.choice, check?.checked, host.makeId);
          save(result);
          status.textContent = `${result.item.name} · ${result.replace ? 'Afinidade aplicada' : 'Adicionado à ficha'}${result.ritual ? ' e ritual aprendido' : ''}.`;
          show(id, plan.choice);
        } catch (error) { status.textContent = error.message; }
      });
    }
    function filter() {
      const term = fold(search.value);
      const results = index.filter(({ entry, text }) => (!category.value || entry.category === category.value) &&
        (!target.value || scope(entry) === target.value || entry.job === target.value) && text.includes(term));
      if (term) results.sort((a, b) => Number(b.title.includes(term)) - Number(a.title.includes(term)));
      status.textContent = results.length ? `${results.length} de ${entries.length} habilidades · NEX ${rules.effectiveNex(sheet)}%` : 'Nenhuma habilidade encontrada. Altere a busca ou os filtros.';
      list.innerHTML = results.map(({entry, id}) => `<button type="button" data-power="${id}" data-element="${esc(fold(entry.element || ''))}">
        <b>${esc(entry.name)}</b><small>${esc(titles(entry))}</small></button>`).join('');
      list.scrollTop = 0;
      if (results.length) show(results[0].id);
      else page.replaceChildren();
    }
    function setScopes() {
      const choices = new Set(entries.filter(e => !category.value || e.category === category.value).flatMap(e => [e.job, scope(e)]).filter(Boolean));
      target.replaceChildren(new Option('Todos',''), ...Array.from(choices, c => new Option(c,c)));
      filter();
    }
    list.addEventListener('click', event => {
      const item = event.target.closest('[data-power]');
      if (item) show(Number(item.dataset.power));
    });
    category.addEventListener('change', setScopes);
    search.addEventListener('input', filter);
    target.addEventListener('change', filter);
    if (types.some(([key]) => key === filters.abilities.category)) category.value = filters.abilities.category;
    setScopes();
    search.focus();
  }

  async function openLibrary(host, sheet, save) {
    const { esc, openDialog, dialog, select, icon } = host;
    const elements = names(rituals.elements).filter(([key]) => key !== 'varia');
    const circles = [1, 2, 3, 4].map(value => [String(value), `${value}º círculo`]);
    openDialog('Biblioteca de rituais', `<section class="grimoire">
      <div class="grimoire-search">
        <label class="field"><span>Buscar ritual</span><input class="text-input" type="search" placeholder="Nome ou efeito" maxlength="100" autofocus></label>
        ${select('element', 'Elemento', [['', 'Todos'], ...elements], '')}
        ${select('circle', 'Círculo', [['', 'Todos'], ...circles], '')}
      </div>
      <p role="status">Carregando rituais…</p>
      <div class="grimoire-columns">
        <div class="grimoire-list" role="group" aria-label="Resultados"></div>
        <div class="grimoire-page"></div>
      </div>
    </section>`);
    const root = dialog.querySelector('.grimoire');
    const status = root.querySelector('[role="status"]');
    let entries;
    try { entries = await loadLibrary(); }
    catch (error) { status.textContent = error.message; return; }
    if (!root.isConnected || !dialog.open) return;
    const list = root.querySelector('.grimoire-list');
    const page = root.querySelector('.grimoire-page');
    const search = root.querySelector('input');
    const [element, circle] = root.querySelectorAll('select');
    const index = entries.map((entry, id) => ({ entry, id, title: fold(entry.name), text: fold([entry.name, rituals.elements[entry.element],
      entry.description, entry.mode, entry.alternative?.mode, ...Object.values(entry.versions).map(v => v.description),
      ...Object.values(entry.alternative?.versions || {}).map(v => v.description)].join(' ')) }));
    const unit = esc(host.pointsLabel());
    function show(id, alternative = false) {
      const entry = entries[id];
      for (const item of list.children) item.setAttribute('aria-pressed', String(item.dataset.entry === String(id)));
      const spell = rituals.learn(entry, alternative, '', rules.parseDice);
      const known = () => sheet.rituals.some(item => item.element === spell.element && fold(item.name.trim()) === fold(spell.name));
      const facts = [['Execução', rituals.executions[spell.execution]], ['Alcance', rituals.ranges[spell.range]],
        ['Alvo', spell.target], ['Área', spell.area], ['Duração', spell.duration], ['Resistência', spell.resistance]];
      const mode = entry.alternative ? select('mode', 'Modalidade', [['main', entry.mode], ['other', entry.alternative.mode]], alternative ? 'other' : 'main') : '';
      page.innerHTML = `<div class="grimoire-text" tabindex="0">
        <div class="grimoire-category" data-element="${esc(spell.element)}">${rituals.elements[spell.element]} · ${spell.circle}º círculo</div>
        <h3>${esc(entry.name)}</h3><p>${spell.description}</p>${mode}
        <dl class="catalog-facts">${facts.filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
        ${names(spell.versions).map(([key, v]) => `<section class="grimoire-version">
          <h4>${rituals.versions[key]}<span>${v.cost} ${unit}</span></h4>
          <div class="catalog-rich">${v.description}</div>
          ${v.requirements.notes ? `<p>${esc(v.requirements.notes)}</p>` : ''}
        </section>`).join('')}
        ${spell.notes ? `<p class="catalog-rich">${spell.notes}</p>` : ''}
        <p>O custo em PE usa a reserva de ${unit} da ficha. Aplique efeitos condicionais e ajustes nos alvos com o mestre.</p>
      </div><button type="button" class="button primary" data-learn>${icon('spark')} Adicionar à ficha</button>`;
      const picker = page.querySelector('select');
      picker?.addEventListener('change', () => {
        show(id, picker.value === 'other');
        page.querySelector('select').focus();
      });
      const add = page.querySelector('[data-learn]');
      const markKnown = () => {
        add.disabled = true;
        add.textContent = 'Já está na ficha';
      };
      if (known()) markKnown();
      add.addEventListener('click', () => {
        if (known()) return markKnown();
        try {
          save({ ...spell, id: host.makeId() });
          markKnown();
          status.textContent = `${spell.name} · ${rituals.elements[spell.element]} adicionado à ficha.`;
        } catch (error) { status.textContent = error.message; }
      });
    }
    function filter() {
      const term = fold(search.value.trim());
      const results = index.filter(({ entry, text }) => (!element.value || entry.element === element.value) &&
        (!circle.value || String(entry.circle) === circle.value) && text.includes(term));
      if (term) results.sort((a, b) => Number(b.title.includes(term)) - Number(a.title.includes(term)));
      status.textContent = results.length ? `${results.length} de ${entries.length} rituais` : 'Nenhum ritual encontrado. Tente outra busca ou altere os filtros.';
      list.innerHTML = results.map(({ entry, id }) => `<button type="button" data-entry="${id}" data-element="${esc(entry.element)}">
        <b>${esc(entry.name)}</b><small>${rituals.elements[entry.element]} · ${entry.circle}º círculo · ${entry.versions.normal.cost} ${unit}</small>
      </button>`).join('');
      list.scrollTop = 0;
      if (results.length) show(results[0].id);
      else page.replaceChildren();
    }
    list.addEventListener('click', event => {
      const item = event.target.closest('[data-entry]');
      if (item) show(Number(item.dataset.entry));
    });
    search.addEventListener('input', filter);
    element.addEventListener('change', filter);
    circle.addEventListener('change', filter);
    filter();
  }

  function renderRituals(host, sheet) {
    const { esc, icon, button } = host;
    const filter = filters.rituals;
    const list = sheet.rituals.filter((item) => (!filter.search || fold(`${item.name} ${item.description}`).includes(fold(filter.search))) && (!filter.element || item.element === filter.element) && (!filter.circle || String(item.circle) === filter.circle) && (!filter.favorite || item.favorite));
    if (filter.order === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const dt = motor.difficulty(sheet);
    return `<div class="play-body catalog"><div class="section-row"><h3 class="play-section-title">${icon('eye')}Rituais</h3><div class="action-row ritual-tools">${button('Biblioteca de rituais', 'ritual-library', '', 'eye', 'primary')}${button('+ Novo ritual', 'catalog-edit', 'rituals:new', '', 'outline-accent')}</div></div><div class="ritual-dt"><div><span>Dificuldade de teste</span><strong>DT ${dt.total}</strong></div><small>10 + limite por turno + PRE</small>${button('Detalhar cálculo', 'dt-inspect', '', 'info')}${button('Ajustar DT', 'dt-edit', '', 'pencil')}</div>${toolbar(host, 'rituals')}<div class="catalog-items">${list.map((item) => {
      const id = `rituals:${item.id}`;
      const facts = [['Execução', rituals.executions[item.execution]], ['Alcance', rituals.ranges[item.range]], ['Área', item.area], ['Alvo', item.target], ['Duração', item.duration], ['Resistência', item.resistance], ['Natureza', item.variable]];
      return `<article class="ritual-card" data-element="${esc(item.element)}"><details class="catalog-card" data-catalog-details="${esc(id)}"${detailsOpen.get(id) ? ' open' : ''}><summary>${item.photo ? `<img class="ritual-icon" src="${esc(item.photo)}" alt="">` : `<span class="catalog-glyph">${item.symbol ? esc(item.symbol) : icon('eye')}</span>`}<span class="catalog-title"><b>${esc(item.name)}</b><small>${item.circle}º Círculo · ${item.versions.normal.cost} ${esc(host.pointsLabel())}${item.favorite ? ' · ★' : ''}</small></span>${ritualBadge(host, item)}${icon('chevron-right', 'catalog-arrow')}</summary><div class="catalog-card-body">${item.description ? `<div class="catalog-rich">${rituals.rich(item.description)}</div>` : ''}<dl class="catalog-facts">${facts.filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${[['Efeito', item.effectText], ['Observações', item.notes]].filter(([, value]) => value).map(([label, value]) => `<div class="catalog-rich"><b>${label}</b>${rituals.rich(value)}</div>`).join('')}<div class="action-row">${button(item.favorite ? 'Remover favorito' : 'Favoritar', 'catalog-favorite', id)}${button('Editar', 'catalog-edit', id, 'pencil')}${button('Excluir', 'entry-delete', id, 'trash')}</div></div></details><div class="ritual-actions action-row">${names(rituals.versions).filter(([key]) => item.versions[key]).map(([key, label]) => button(key === 'normal' ? 'Conjurar' : label, 'ritual-cast', `${item.id}:${key}`, key === 'normal' ? 'spark' : '', key === 'normal' ? 'outline-accent' : '')).join('')}</div></article>`;
    }).join('') || '<p class="play-note">Nenhum ritual nesta seleção.</p>'}</div></div>`;
  }

  function castPreview(host, sheet, ritual, version, submit) {
    const { esc, openDialog, button } = host;
    const data = rituals.cast(sheet, ritual, version, rules, true);
    const { variant, failures, stats } = data;
    const { current } = rules.resourceValues(sheet).determination;
    const costLabel = host.pointsLabel?.() || 'PD';
    const enough = data.cost <= rules.combatBudget(sheet, true);
    const facts = [['DT atual', data.dt], ['Custo', `${data.cost} ${costLabel}`], ['Reserva disponível', current + rules.powers.remaining(sheet)], ['Limite para conjurar', rules.powers.limit(sheet, true)], ['Disponível neste turno', rules.combatBudget(sheet, true)], ['Dados', data.effect || 'Sem rolagem'], ['Alcance', rituals.ranges[variant.range || ritual.range]], ['Área', variant.area || ritual.area], ['Duração', variant.duration || ritual.duration], ['Resistência', variant.resistance || ritual.resistance]];
    openDialog(data.name, `<form><div class="cast-card"><dl class="catalog-facts">${facts.filter(([, value]) => value !== '' && value !== undefined).map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${window.LimiarArmas.badge(data.type, esc)}${stats ? `<p class="dice-preview">${statText(stats)}</p>` : ''}${ritual.effectText || variant.description ? `<div class="catalog-rich">${rituals.rich(ritual.effectText)}${rituals.rich(variant.description)}</div>` : ''}${variant.requirements.notes ? `<label class="checkline"><input type="checkbox" name="confirmed" required>Confirmo os requisitos narrativos: ${esc(variant.requirements.notes)}</label>` : ''}${failures.length || !enough ? `<p class="form-error">${esc([...failures, ...(!enough ? [`${costLabel} disponíveis insuficientes.`] : [])].join(' · '))}</p>` : ''}</div><p class="form-error" role="alert"></p><div class="form-actions">${button('Cancelar', 'close-dialog')}<button type="submit" class="button primary" ${failures.length || !enough ? 'disabled' : ''}>Confirmar conjuração</button></div></form>`, (values) => submit(values.confirmed === 'on'));
  }

  window.LimiarFichaEditor = { filters, detailsOpen, openLibrary, openPowers, powerLibrary, finalRitual, renderAbilities, renderRituals, editAbility, editRitual, castPreview, resultFormula, effectEditor, wireEffects, readEffects, tabFields, wireTabs, richField, wireRich };
})();
