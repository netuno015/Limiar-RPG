(() => {
  'use strict';
  const model = window.LimiarAtaques;
  const { motor, mechanics, rituals } = window.LimiarRules;
  const weapons = window.LimiarArmas;
  const signed = (number) => number >= 0 ? `+${number}` : `−${Math.abs(number)}`;
  const number = (value) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const typeName = (name) => mechanics.damageTypes[name]?.[0] || 'Sem tipo';

  function rollDetails(roll, esc) {
    if (!Array.isArray(roll.dice) || !Number.isInteger(roll.threshold)) return '';
    const skill = mechanics.skillIndex.get(roll.check);
    const dice = roll.dice.slice(0, 99).map((die, index) => index === roll.dice.indexOf(roll.natural)
      ? `<b>${esc(die)}</b>` : esc(die)).join(', ');
    return `<div class="strike-roll${roll.critical ? ' is-critical' : ''}"><b>${esc(roll.attribute)}</b>
      ${Number.isInteger(roll.difficulty) ? ` · CD ${roll.difficulty}` : ''}<div>Dados · ${dice}</div>
      <div>${skill?.name || 'Modificadores'} ${signed(Number(roll.skillBonus))} · Bônus de ataque ${signed(Number(roll.attackBonus))}</div>
      <div>Natural ${esc(roll.natural)} · Margem ${roll.threshold}${!roll.hit && roll.threat ? ' atingida sem acerto' : ''}</div></div>`;
  }

  function create(host) {
    const { agent, esc, button, icon, makeId, openDialog, field, select, toast } = host;
    const control = (name, action, id = '', glyph = '', style = '') => button(name, 'strike', `${action}:${id}`, glyph, style);
    const region = () => document.getElementById('attack-section');
    const panels = new WeakMap();
    const collapsed = () => {
      const sheet = agent();
      if (!panels.has(sheet)) panels.set(sheet, new Set());
      return panels.get(sheet);
    };
    const find = (id) => agent().combatAttacks.find((entry) => entry.id === id);
    const media = (value) => host.cleanImage(value);

    function damagePreview(label, result) {
      const formula = result.parts.map((part) => esc(part.formula)).join(' + ');
      return `<div class="strike-damage"><div><span>${label}</span><b>${formula || 'Sem dano'}</b></div>
        <small>Mín. ${number(result.min)} · Média${result.estimated ? ' estimada' : ''} ${number(result.mean)} · Máx. ${number(result.max)}</small></div>`;
    }

    function preview(attack) {
      const { pool, action, normal, critical } = model.preview(agent(), attack);
      const skill = mechanics.skillIndex.get(attack.check);
      const check = `${pool || 2}d20 ${signed(action.bonus)}${!pool ? ' · menor' : ''}`;
      return `<div class="strike-check">
        <div><span>Ataque</span><b>${check}</b></div>
        <div><span>Crítico</span><b>${action.threshold}/x${action.multiplier}</b></div></div>
        <div class="strike-breakdown">${action.attribute} ${pool} · ${skill?.name || 'Modificadores'} ${signed(action.bonus - action.attackBonus)} · Ataque ${signed(action.attackBonus)}
        ${action.locked ? `<strong>${skill.name} requer treino.</strong>` : ''}</div>
        ${damagePreview('Dano', normal)}${damagePreview('Dano crítico', critical)}
        ${attack.components.some((part) => part.condition === 'manual') ? '<small>Danos condicionais dependem de confirmação.</small>' : ''}`;
    }

    function card(entry, index) {
      const item = model.materialize(entry, agent().attacks);
      const { multiplier } = window.LimiarRules.weaponCritical(agent(), item);
      const { id } = entry;
      const [kind, glyph] = Object.hasOwn(mechanics.weaponTypes, item.weaponType) ? mechanics.weaponTypes[item.weaponType] : ['Ataque', 'swords'];
      const range = Object.hasOwn(rituals.weaponRanges, item.range) ? rituals.weaponRanges[item.range] : item.range;
      const image = item.photo ? `<img class="catalog-glyph" src="${esc(item.photo)}" loading="lazy" draggable="false" alt="">` : `<span class="catalog-glyph">${icon(glyph)}</span>`;
      const info = [kind, range !== kind && range, entry.weaponId && 'Vinculado', item.pdCost && `${item.pdCost} ${host.pointsLabel()}`].filter(Boolean).map(esc).join(' · ');
      const badges = item.components.map((part) => `<span class="strike-part">${weapons.badge(part.type, esc)}
        <small>${esc(part.formula)}${part.fixed ? ' ' + signed(part.fixed) : ''}${part.attribute ? ' + ' + esc(part.attribute) : ''}
        ${part.critical ? ` · ×${multiplier}` : ''}${part.condition === 'manual' ? ' · Condicional' : part.condition === 'critical' ? ' · Só crítico' : ''}</small></span>`).join('');
      const more = [['Modificações', item.modifications], ['Efeitos', item.effects], ['Notas', item.notes], ['Crítico especial', item.critical]]
        .filter(([, value]) => value).map(([key, value]) => `<p><b>${key}</b> · ${esc(value)}</p>`).join('');
      const move = (key, label, disabled) => `<button class="small-icon" data-action="strike" data-value="${key}:${id}" type="button" aria-label="${label}" title="${label}" ${disabled ? 'disabled' : ''}>${key === 'up' ? '↑' : '↓'}</button>`;
      return `<details class="catalog-card strike-card" data-attack-id="${id}" ${collapsed().has(id) ? '' : 'open'}>
        <summary draggable="true">${icon('sort', 'strike-handle')}${image}<span class="catalog-title"><strong>${entry.favorite ? '★ ' : ''}${esc(item.name)}</strong>
        <small>${info} · ${esc(typeName(item.components[0].type))}</small></span>${icon('chevron-right', 'catalog-arrow')}</summary>
        <div class="catalog-card-body">${preview(item)}<div class="strike-parts">${badges}</div>
        <div class="strike-actions">${control('Atacar', 'test', id, 'die', 'primary')}${control('Rolar dano', 'damage', id, 'bolt')}${control('Crítico', 'critical', id, 'spark')}${control('Ataque completo', 'full', id, 'swords', 'outline-accent')}</div>
        ${item.description || more ? `<div class="strike-description">${rituals.rich(item.description)}${more}</div>` : ''}
        <div class="strike-tools">${control(entry.favorite ? '★ Favorito' : '☆ Favoritar', 'star', id)}${control('Editar', 'edit', id)}${control('Duplicar', 'copy', id)}
        ${control('Excluir', 'delete', id)}<span>${move('up', 'Mover para cima', index === 0)}${move('down', 'Mover para baixo', index === agent().combatAttacks.length - 1)}</span></div></div>
      </details>`;
    }

    function render() {
      const root = region();
      if (!root) return;
      const entries = agent().combatAttacks;
      const cards = entries.map((entry, index) => {
        try { return card(entry, index); }
        catch (error) {
          return `<article class="entry-card">${esc(error.message)} ${control('Editar', 'edit', entry.id)}${control('Excluir', 'delete', entry.id)}</article>`;
        }
      }).join('');
      root.innerHTML = `<div class="section-row"><h3 class="play-section-title">${icon('swords')}Ataques</h3><span>${entries.length}</span></div>
        <div class="strike-head">${control('+ Novo ataque', 'new', '', '', 'primary')}${control('Importar arma do inventário', 'import', '', 'bag')}</div>
        <div class="strike-expand">${control('Expandir todos', 'expand')}${control('Recolher todos', 'collapse')}</div>
        <div class="strike-list">${cards || '<p class="strike-empty">Crie um ataque ou escolha uma arma da ficha.</p>'}</div>`;
      if (!root.dataset.ready) bind(root);
    }

    function changed() {
      render();
      if (!host.save()) toast('O navegador não conseguiu salvar a alteração. Exporte a ficha antes de fechar.', true);
    }

    function move(id, destination) {
      const list = agent().combatAttacks;
      const index = list.findIndex((entry) => entry.id === id);
      if (index < 0 || destination < 0 || destination >= list.length || destination === index) return;
      list.splice(destination, 0, list.splice(index, 1)[0]);
      changed();
      region().querySelector(`[data-attack-id="${id}"] summary`)?.focus({ preventScroll: true });
    }

    function bind(root) {
      root.dataset.ready = 'true';
      let dragging;
      root.addEventListener('toggle', ({ target }) => {
        const id = target.dataset.attackId;
        if (id) target.open ? collapsed().delete(id) : collapsed().add(id);
      }, true);
      root.addEventListener('dragstart', (event) => {
        const source = event.target.closest('[data-attack-id]');
        if (!source) return;
        dragging = source.dataset.attackId;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', dragging);
      });
      root.addEventListener('dragover', (event) => {
        const target = event.target.closest('[data-attack-id]');
        if (!dragging || !target) return;
        event.preventDefault();
        root.querySelector('.drop-target')?.classList.remove('drop-target');
        target.classList.add('drop-target');
      });
      const end = () => { dragging = null; root.querySelector('.drop-target')?.classList.remove('drop-target'); };
      root.addEventListener('dragend', end);
      root.addEventListener('drop', (event) => {
        if (!dragging) return;
        event.preventDefault();
        const id = event.target.closest('[data-attack-id]')?.dataset.attackId;
        move(dragging, agent().combatAttacks.findIndex((entry) => entry.id === id));
        end();
      });
    }

    function ensureCapacity() {
      if (agent().combatAttacks.length >= model.limit) throw new Error('O limite de 200 ataques foi atingido.');
    }

    function edit(old) {
      const sheet = agent();
      if (!old) ensureCapacity();
      const id = old?.id || makeId();
      const attack = { id, editing: Boolean(old), weapons: sheet.attacks, linked: Boolean(old?.weaponId), weaponId: old?.weaponId, preview };
      weapons.open(old && model.materialize(old, sheet.attacks), { ...host, attack, attributeValue: (key) => motor.attribute(sheet, key).total }, (data) => {
        if (sheet !== agent() || old && find(id) !== old) throw new Error('Reabra a ficha para editar este ataque.');
        const clean = model.normalize({ ...data, id, favorite: old?.favorite || false }, sheet.attacks, media);
        if (old) sheet.combatAttacks[sheet.combatAttacks.indexOf(old)] = clean;
        else sheet.combatAttacks.push(clean);
        changed();
      });
    }

    function importWeapon() {
      ensureCapacity();
      const sheet = agent();
      if (!sheet.attacks.length) {
        openDialog('Importar arma do inventário', `<p>Cadastre uma arma no Inventário ou crie um ataque personalizado.</p><div class="form-actions">${control('+ Novo ataque', 'new')}</div>`);
        return;
      }
      const options = sheet.attacks.map((item) => [item.id, item.name]);
      openDialog('Importar arma do inventário', `<form><div class="form-grid">
        ${select('weaponId', 'Arma do inventário', options, options[0][0])}
        ${select('binding', 'Modalidade', [['linked', 'Vinculado'], ['copy', 'Independente']], 'linked')}
        <p class="wide">Um ataque vinculado acompanha a arma. Uma cópia independente pode ser editada livremente.</p>
        <div class="attack-preview wide"></div></div><p role="alert" class="form-error"></p><div class="form-actions">
        ${button('Cancelar', 'close-dialog')}<button type="submit" class="button primary">Importar</button></div></form>`, ({ weaponId, binding }) => {
        if (sheet !== agent()) throw new Error('Reabra a ficha.');
        const link = { id: makeId(), weaponId };
        const data = binding === 'linked' ? link : { ...model.materialize(link, sheet.attacks), weaponId: '' };
        sheet.combatAttacks.push(model.normalize(data, sheet.attacks, media));
        host.dialog.close();
        changed();
      });
      const form = host.dialog.querySelector('form');
      const update = () => {
        const out = form.querySelector('.attack-preview');
        try {
          const weapon = model.materialize({ weaponId: form.elements.weaponId.value }, sheet.attacks);
          out.innerHTML = preview(weapon);
        } catch (error) { out.textContent = error.message; }
      };
      form.addEventListener('change', update);
      update();
    }

    function run(entry, mode) {
      const sheet = agent();
      const item = model.materialize(entry, sheet.attacks);
      const conditional = item.components.some((part) => part.condition === 'manual');
      if (mode === 'test' || mode !== 'full' && !conditional) {
        host.execute(entry.id, mode, null, false);
        return;
      }
      const price = item.pdCost || 0;
      const points = host.pointsLabel();
      const formEnd = (label) => `<p class="form-error" role="alert"></p><div class="form-actions">${button('Fechar', 'close-dialog')}<button type="submit" class="button primary">${label}</button></div>`;
      openDialog(item.name, `<form>${mode === 'full' ? `<p>Custo do ataque completo · ${price} ${points}. Disponíveis no turno · ${window.LimiarRules.combatBudget(sheet)} ${points}.</p>
        ${field('difficulty', 'Classe de dificuldade (CD)', '', 'number', { placeholder: 'Opcional', min: 0, max: 999 })}` : ''}
        ${conditional ? '<label class="checkline"><input type="checkbox" name="conditional">Incluir dano condicional</label>' : ''}
        ${formEnd(mode === 'full' ? 'Rolar ataque' : 'Rolar dano')}</form>`, (values) => {
        if (sheet !== agent() || find(entry.id) !== entry) throw new Error('O ataque mudou. Abra-o novamente.');
        const difficulty = values.difficulty ? Number(values.difficulty) : null;
        const include = values.conditional === 'on';
        host.execute(entry.id, mode, difficulty, include, (result) => {
          if (!result.test) return host.showResult(result);
          const test = host.results(result);
          if (!result.hit) return host.showResult(result);
          const next = result.critical ? 'critical' : 'damage';
          openDialog(item.name, `${test}<form><p>${difficulty === null ? 'Confirme o acerto antes de rolar o dano.' : 'Acerto confirmado pela CD.'}
            A rolagem não altera a Vida de nenhum alvo.</p>${formEnd(result.critical ? 'Aplicar dano crítico' : 'Aplicar dano')}</form>`, () => {
            if (sheet !== agent() || find(entry.id) !== entry) throw new Error('O ataque mudou. Abra-o novamente.');
            host.execute(entry.id, next, null, include, (damage) => host.showResult({ ...result, damage: damage.damage }));
          });
        });
      });
    }

    function act(tag) {
      const [mode, id] = tag.split(':');
      if (mode === 'new') return edit();
      if (mode === 'import') return importWeapon();
      const list = agent().combatAttacks;
      if (mode === 'expand' || mode === 'collapse') {
        collapsed().clear();
        if (mode === 'collapse') for (const item of list) collapsed().add(item.id);
        render();
        return;
      }
      const entry = find(id);
      if (!entry) throw new Error('O ataque não está nesta ficha.');
      if (model.modes.includes(mode)) return run(entry, mode);
      if (mode === 'edit') return edit(entry);
      if (mode === 'up' || mode === 'down') return move(id, list.indexOf(entry) + (mode === 'up' ? -1 : 1));
      if (mode === 'delete') {
        host.confirm('Excluir ataque', 'Remover somente o ataque? A arma do inventário será preservada.', () => {
          if (find(id) !== entry) return;
          list.splice(list.indexOf(entry), 1);
          collapsed().delete(id);
          changed();
        });
      }
      if (mode === 'star') { entry.favorite = !entry.favorite; changed(); }
      if (mode === 'copy') {
        ensureCapacity();
        const item = model.materialize(entry, agent().attacks);
        const copy = model.normalize({ ...item, id: makeId(), weaponId: '', favorite: false, name: item.name.slice(0, 110) + ' · cópia' }, agent().attacks, media);
        list.splice(list.indexOf(entry) + 1, 0, copy);
        changed();
      }
    }

    function detach(weaponId) {
      const sheet = agent();
      sheet.combatAttacks = sheet.combatAttacks.map((entry) => entry.weaponId === weaponId ?
        model.normalize({ ...model.materialize(entry, sheet.attacks), weaponId: '' }, sheet.attacks, media) : entry);
    }
    return { render, act, detach };
  }
  window.LimiarAtaquesUI = { create, rollDetails };
})();
