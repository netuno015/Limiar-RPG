(() => {
  'use strict';

  const orders = {
    auto: 'Automática', name: 'Ordem alfabética', high: 'Maior bônus primeiro',
    low: 'Menor bônus primeiro', attribute: 'Por atributo', modified: 'Somente perícias modificadas',
    rank: 'Mais treinadas',
  };
  const intervals = { 0: 'Desativado', 30: '30 segundos', 60: '1 minuto' };
  const alphabet = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  const preferencesKey = (owner) => 'limiar-paineis-v1:' + owner;

  function preferences(owner) {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(preferencesKey(owner))); } catch { /* armazenamento indisponível */ }
    return {
      order: Object.hasOwn(orders, saved?.order) ? saved.order : 'auto',
      seconds: [30, 60].includes(saved?.seconds) ? saved.seconds : 0,
    };
  }

  // O detalhamento do motor inclui treinamento, outros, efeitos e sobrecarga.
  // Duas fontes podem se anular e ainda assim identificar uma perícia modificada.
  function orderedSkills(list, calculate, order) {
    const rows = list.map((skill) => {
      const result = calculate(skill.key);
      return { skill, result, modified: result.lines.some(line => line.value !== 0) };
    });
    const selected = order === 'modified' ? rows.filter(row => row.modified) : rows;
    return selected.sort((a, b) => {
      let delta = 0;
      const total = b.result.total - a.result.total;
      switch (order) {
        case 'name': break;
        case 'high': delta = total; break;
        case 'low': delta = -total; break;
        case 'rank': delta = b.result.training - a.result.training; break;
        case 'attribute': delta = alphabet.compare(a.skill.attr, b.skill.attr); break;
        default: delta = Number(b.modified) - Number(a.modified) || total;
      }
      return delta || alphabet.compare(a.skill.name, b.skill.name);
    });
  }

  function remaining(roll, seconds, now) {
    if (!seconds || roll.pinned) return Infinity;
    return Math.max(0, Math.min(seconds * 1000, roll.at + seconds * 1000 - now));
  }

  // O limite antigo só se aplica ao arquivo já oculto, nunca aos resultados em exibição.
  function retain(history) {
    const counts = new Map();
    return history.filter((roll) => {
      if (!roll.hidden || roll.pinned) return true;
      const n = (counts.get(roll.owner) || 0) + 1;
      counts.set(roll.owner, n);
      return n <= 120;
    });
  }

  function inventoryCard(host, type, item, quantity, equipped, expanded, label, active = false) {
    const { esc, icon, button, smallButton, pointsLabel } = host;
    const mechanics = window.LimiarMecanicas;
    const motor = window.LimiarMotor;
    const weapon = type === 'attacks';
    const tag = type + ':' + item.id;
    const kind = mechanics.weaponTypes[item.weaponType];
    const original = mechanics.roman[mechanics.category(item.category)] || item.legacyCategory || item.category || 'Sem categoria';
    const category = item.effectiveCategory === undefined || item.category === item.effectiveCategory ? original :
      `${original} → ${mechanics.roman[item.effectiveCategory] || '0'} · Ferramenta Favorita`;
    const load = weapon ? item.spaces || 0 : Math.round(quantity * item.weight * 100) / 100;
    const meta = `${category} · ${quantity} ${quantity === 1 ? 'unidade' : 'unidades'} · ${load} ${load === 1 ? 'espaço' : 'espaços'}`;
    const custom = host.thumbnail?.(tag);
    const photo = custom || (weapon && item.photo);
    const glyph = photo ? `<img class="catalog-glyph" src="${esc(photo)}" alt="" loading="lazy">` :
      `<span class="catalog-glyph">${icon(weapon ? kind?.[1] || 'swords' : 'bag')}</span>`;
    const signed = n => (n > 0 ? '+' : '') + n;
    const info = (name, value) => value == null || value === '' ? '' : `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`;
    const fields = [];
    const actions = [];
    if (!weapon && host.nativeDice?.()) actions.push(button('Rolar na campanha', 'campaign-die', tag, 'die'));
    if (weapon) {
      const check = mechanics.skillIndex.get(item.check);
      fields.push(['Tipo', kind?.[0] || item.weaponType], ['Perícia', check?.name], ['Atributo', item.attribute],
        ['Alcance', window.LimiarRules.rituals.weaponRanges[item.range] || item.range], ['Munição', item.ammo],
        ['Bônus de ataque', signed(item.attackBonus || 0)],
        ['Custo', `${item.pdCost} ${pointsLabel()}`], ['Crítico', `${item.criticalAt}/x${item.multiplier}`],
        ['Bônus de crítico', signed(item.criticalBonus || 0)], ['Dano crítico', item.criticalDamage], ['Crítico especial', item.critical],
        ['Dano', item.damage], ['Descrição', item.description], ['Modificações', item.modifications], ['Efeitos', item.effects]);
      if (check || item.attribute) actions.push(button('Teste', 'attack-test', tag, 'die'));
      if (item.damage || item.components?.length) actions.push(button('Dano', 'attack-damage', tag, 'bolt'));
      if (check || item.attribute) actions.push(button('Resolver ataque', 'resolve-action', tag, 'swords', 'outline-accent'));
    } else {
      fields.push(['Tipo', item.consumable === 'sim' ? 'Consumível' : 'Equipamento'], ['Quantidade cadastrada', item.quantity],
        ['Carga por unidade', item.weight], ['Ajuste de capacidade', signed(item.carryBonus)], ['Bônus de testes', signed(item.modifier)],
        ['Atributo do bônus', item.attribute || 'Todos'], ['Defesa', signed(item.defense)], ['Recupera Vida', item.restoreHp],
        [`Recupera ${pointsLabel()}`, item.restorePd]);
      for (const effect of item.effects || []) {
        const target = mechanics.skillIndex.get(effect.key)?.name || effect.key || motor.targets[effect.target];
        const detail = [effect.target === 'skill' && effect.op === 'add' ? signed(effect.value) : motor.operationLabel(effect.op) + ' ' + effect.value,
          effect.condition === 'wounded' && 'Ferido', effect.equipped && 'Ao equipar', effect.manual && 'Manual',
          effect.stack && `Acumula até ${effect.limit} vezes`, effect.duration && `${effect.duration} turnos`,
          effect.ceiling && `Teto ${effect.ceiling}`].filter(Boolean);
        fields.push([target, detail.join(' · ')]);
      }
    }
    fields.push(['Anotações', item.notes]);
    if (item.consumable === 'sim') {
      if (quantity) actions.push(button('Usar', 'use-item', item.id, 'heart'));
    } else if (quantity || equipped) {
      actions.unshift(button(equipped ? 'Desequipar' : 'Equipar', 'item-equip', tag, 'shield'));
      if (!weapon && motor.hasManualSkills(item)) {
        actions.push(button(active ? 'Desativar bônus' : 'Ativar bônus', 'item-toggle-skills', item.id, 'bolt', 'outline-accent'));
      }
    }
    actions.push(button(item.favorite ? '★ Favorito' : '☆ Favoritar', weapon ? 'catalog-favorite' : 'item-favorite', weapon ? tag : item.id),
      smallButton('Editar ' + item.name, 'entry', tag, 'pencil'), smallButton('Excluir ' + item.name, 'entry-delete', tag, 'trash'));
    const damage = (item.components || []).map((part) => {
      const condition = { critical: 'Somente no crítico', manual: 'Condicional', always: 'Sempre' }[part.condition];
      const text = [part.formula, part.fixed && signed(part.fixed), part.attribute, condition, part.critical ? 'Multiplica no crítico' : 'Sem multiplicador'].filter(Boolean).join(' · ');
      return `<div class="damage-line"><span>${esc(part.label)}</span>${window.LimiarArmas.badge(part.type, esc)}<small>${esc(text)}</small></div>`;
    }).join('');
    return `<details class="catalog-card inventory-card" draggable="true" data-inventory-tag="${esc(tag)}" ${expanded ? 'open' : ''}>
      <summary title="Arraste para ordenar ou use Alt + ↑ / ↓">${glyph}<span class="catalog-title"><strong role="heading" aria-level="3">${esc(item.name)}</strong><small>${esc(meta)}</small></span>
      ${equipped ? `<span class="equipped-flag">${icon('shield')}Equipado</span>` : ''}
      ${active ? `<span class="equipped-flag">${icon('bolt')}Ativado</span>` : ''}${icon('chevron-right', 'catalog-arrow')}</summary>
      <div class="catalog-card-body"><label class="field"><span>Miniatura neste dispositivo</span><input type="file" accept="image/png,image/jpeg,image/webp" data-new-thumb="${esc(tag)}"></label>${custom ? button('Remover miniatura','inventory-thumb-reset',tag) : ''}${damage}<dl class="inventory-facts">${fields.map(pair => info(...pair)).join('')}</dl>
      <div class="action-row" role="group" aria-label="${esc(label)}">${actions.join('')}</div></div></details>`;
  }

  const api = { orders, intervals, preferences, preferencesKey, orderedSkills, remaining, retain, inventoryCard };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarPaineis = api;
})();
