(() => {
  'use strict';

  const model = window.LimiarClasses;
  const keys = Object.keys(model.classes);
  const states = {
    unlocked: ['Desbloqueado', 'check-circle'], current: ['Atual', '◆'], next: ['Próximo', '↑'],
    future: ['Futuro', 'lock'], pending: ['Pendente', 'triangle'],
  };
  const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const pendingLabel = (n) => n === 1 ? '1 pendente' : `${n} pendentes`;

  function create({ agent, nex, esc, icon, save }) {
    const modal = document.querySelector('#class-guide');
    const notice = document.querySelector('#class-evolution');
    const card = document.querySelector('#class-guide-progress');
    const find = (selector) => modal.querySelector(selector);
    const drafts = new Map();
    let last;
    let owner;
    let tab;
    let comparing;
    let focusNex;
    const read = () => {
      const sheet = agent();
      return { sheet, key: model.keyFor(sheet.identity.class), level: sheet.progress.level, nex: nex(sheet), base: sheet.progress.nex };
    };
    const editable = () => owner === agent() && tab === model.keyFor(owner.identity.class) && !comparing;
    const view = () => model.evaluate(tab, nex(owner), editable() ? owner.classChoices : {});
    const tag = (item) => `${item.cost ? `<span class="guide-cost">${item.cost} PE</span>` : ''}${item.value ? `<b class="guide-value">${item.value}</b>` : ''}`;
    const benefit = (item) => `<span class="guide-benefit">${item.name} ${tag(item)}</span>`;
    const mark = (status) => {
      const [name, symbol] = states[status];
      return `<span class="guide-mark ${status}" title="${name}" role="img" aria-label="${name}">${symbol.length === 1 ? symbol : icon(symbol)}</span>`;
    };
    const closeButton = `<button type="button" class="small-icon" data-dismiss aria-label="Fechar">${icon('close')}</button>`;

    function reset() {
      last = owner = null;
      drafts.clear();
      for (const element of [modal, notice]) {
        if (element.open) element.close();
        element.replaceChildren();
      }
    }

    function update() {
      const now = read();
      const before = last;
      last = now;
      const same = before?.sheet === now.sheet && before.key === now.key;
      if (same && before.level === now.level && before.nex === now.nex && before.base === now.base && now.key) return;
      const info = model.evaluate(now.key, now.nex, now.sheet.classChoices);
      const title = model.classes[now.key]?.name || now.sheet.identity.class || 'Sem classe';
      const next = info?.next;
      const label = next ? `Próximo · ${next.nex}% — ${next.benefits.map((item) => [item.name, item.value].filter(Boolean).join(' ')).join(' e ')}`
        : info ? 'Último marco alcançado' : 'Consultar as três classes';
      card.innerHTML = `<span><b>${esc(title)}</b><b>NEX ${now.nex}%</b></span>
        <progress max="99" value="${Math.min(99, now.nex)}" aria-label="Progresso de NEX"></progress><span>${label}</span>`;
      if (modal.open) {
        if (!same) modal.close();
        else render();
      }
      if (notice.open) notice.close();
      // Um efeito temporário recalcula a consulta sem anunciar outra subida de nível.
      if (!same || !info || (now.level <= before.level && now.base <= before.base)) return;
      const rows = model.crossed(now.key, before.nex, now.nex, now.sheet.classChoices);
      if (!rows.length && now.level <= before.level) return;
      queueMicrotask(() => {
        if (last?.sheet !== now.sheet || last.key !== now.key || last.nex !== now.nex) return;
        focusNex = (rows.find((row) => row.pending) || rows[0])?.nex;
        notice.innerHTML = `<header class="guide-header"><div><small>${icon('spark')} ${title}</small><h2 id="evolution-title">Evolução de personagem</h2></div>${closeButton}</header>
          <div class="guide-evolution-body"><p>Nível ${before.level} → Nível ${now.level}</p><strong>NEX ${before.nex}% → NEX ${now.nex}%</strong>
          <h3>${rows.length ? 'Novos benefícios disponíveis' : 'Nenhum novo marco de classe neste NEX.'}</h3>
          <ul>${rows.map((row) => `<li><b>${row.nex}%</b><div>${row.benefits.map(benefit).join('')}</div></li>`).join('')}</ul></div>
          <footer><button class="button" data-dismiss>Fazer depois</button><button class="button primary" data-configure>${rows.length ? 'Configurar benefícios' : 'Ver progresso'}</button></footer>`;
        notice.showModal();
      });
    }

    function open(at) {
      owner = agent();
      tab = model.keyFor(owner.identity.class) || keys[0];
      comparing = false;
      if (!modal.open) drafts.clear();
      modal.innerHTML = `<header class="guide-header">
          <div><small>${icon('book')} GUIA DE PROGRESSÃO</small><h2 id="guide-title">Regras de Classe</h2></div>
          <button class="button" type="button" data-compare aria-pressed="false" aria-label="Comparar classes">${icon('compare')}<span>Comparar classes</span></button>${closeButton}
        </header>
        <div class="guide-tabs" role="tablist" aria-label="Classes">${keys.map((key) => {
          const info = model.classes[key];
          return `<button id="guide-${key}" role="tab" data-class="${key}" aria-controls="guide-content">${icon(info.icon)}${info.name}</button>`;
        }).join('')}</div>
        <div id="guide-content" role="tabpanel">
          <aside class="guide-side"></aside>
          <div class="guide-main">
            <div class="guide-filters">
              <input class="text-input" type="search" maxlength="100" placeholder="Pesquisar habilidade" aria-label="Pesquisar habilidade">
              <select class="text-input" aria-label="Filtrar por NEX" data-nex><option value="">Todo NEX</option>${model.levels.map(({ nex }) => `<option value="${nex}">${nex}%</option>`).join('')}</select>
              <select class="text-input" aria-label="Filtrar por estado" data-status><option value="">Todos</option><option value="unlocked">Desbloqueados</option><option value="pending">Pendentes</option></select>
            </div>
            <div class="guide-list" tabindex="0" role="region" aria-label="Marcos de progressão"></div>
            <div class="guide-legend">${Object.entries(states).map(([key, [name]]) => `<span>${mark(key)} ${name}</span>`).join('')}</div>
            <span class="sr-only" role="status"></span>
          </div>
        </div>`;
      if (!modal.open) modal.showModal();
      render(at);
      find('[aria-selected="true"]').focus({ preventScroll: true });
    }

    function upgradeTable(group) {
      const circle = group.kind === 'circle';
      return `<table class="guide-upgrades"><caption>${circle ? 'Círculos de rituais' : group.name}</caption>
        <thead><tr>${circle ? '<th>Nível</th>' : ''}<th>NEX mín.</th>${group.cost ? '<th>Custo</th>' : ''}<th>${group.column}</th></tr></thead>
        <tbody>${group.tiers.map((tier) => `<tr ${tier.active ? 'aria-current="step"' : ''}>
          ${circle ? `<td>${tier.level}</td>` : ''}<td>${tier.nex}%</td>${group.cost ? `<td class="guide-cost">${tier.cost} PE</td>` : ''}
          <td class="guide-tier tier-${tier.kind === 'ingenuity' ? tier.tier + 1 : tier.tier}">${tier.value}</td></tr>`).join('')}</tbody></table>`;
    }

    function summary(info) {
      const own = editable();
      const currentClass = model.classes[tab];
      const side = find('.guide-side');
      const expanded = side.querySelector('details')?.open;
      side.innerHTML = `<details class="guide-summary" ${expanded ? 'open' : ''}>
        <summary><span>Resumo · NEX ${nex(owner)}%</span>${own ? `<span>${pendingLabel(info.pending)}</span>` : '<span>Só consulta</span>'}${icon('chevron-right')}</summary>
        <div class="guide-overview"><h3>${currentClass.name} · NEX ${nex(owner)}%</h3><p>${currentClass.description}</p>
          ${own ? '' : '<p class="guide-readonly">Simulação no NEX da ficha. Somente consulta.</p>'}
          <div class="guide-active">${info.active.map(benefit).join('') || 'Primeiro benefício em NEX 5%.'}</div>
          <h4>Escolhas de classe</h4>
          <div class="guide-counts">${Object.values(info.counts).map((count) => `<div><span>${count.name}</span><b>${count.available}/${count.total}</b></div>`).join('')}</div>
          <p class="guide-totals">${info.available === 1 ? '1 disponível' : `${info.available} disponíveis`}${own ? ` · ${info.selected === 1 ? '1 selecionada' : `${info.selected} selecionadas`} · <strong>${pendingLabel(info.pending)}</strong>` : ''}</p>
          ${info.upgrades.map(upgradeTable).join('')}
          ${own && owner.progress.benefits?.length ? `<h4>Benefícios da campanha</h4><p>${owner.progress.benefits.map(esc).join(' · ')}</p>` : ''}
        </div></details>`;
      const details = side.querySelector('details');
      if (!compact.matches) details.open = true;
    }

    function editor(item, row) {
      if (!item.id || !row.unlocked || !editable()) return '';
      const text = drafts.get(item.id) ?? item.choice ?? '';
      const label = `${item.name} em ${row.nex}%`;
      return `<form data-choice="${item.id}">
        <input type="text" class="text-input" maxlength="${model.limit}" aria-label="${label}" placeholder="Sua escolha" value="${esc(text)}" required autocomplete="off">
        <button type="submit" class="button primary">Salvar escolha</button>
        ${item.choice ? `<button type="button" data-clear class="button" aria-label="Limpar escolha de ${label}">Limpar</button>` : ''}
        <span role="alert"></span></form>`;
    }

    function rowMarkup(row, expand) {
      const showPending = editable() && row.pending;
      return `<details data-step="${row.nex}" data-state="${row.status}" ${expand ? 'open' : ''}>
        <summary class="guide-columns">
          ${mark(row.status)}<span>${row.level}</span><b>${row.nex}%</b>
          <span>${row.benefits.map((item) => `<span class="guide-line">${benefit(item)}
            ${item.choice ? `<span class="guide-choice">${icon('check-circle')} ${esc(item.choice)}</span>` : ''}
            ${showPending && item.pending ? mark('pending') : ''}</span>`).join('')}</span>${icon('chevron-right')}
        </summary>
        <div class="guide-description">${row.benefits.map((item) => `<p><b>${item.name}</b> · ${item.hint}</p>${editor(item, row)}`).join('')}
          ${editable() && row.unlocked && row.benefits.some((item) => item.id) ? '<small>O registro guarda sua decisão. Ajuste os valores e habilidades na ficha.</small>' : ''}
        </div></details>`;
    }

    function renderRows(info, at, keep = false) {
      const list = find('.guide-list');
      const scroll = list.scrollTop;
      const query = fold(find('[type="search"]').value);
      const threshold = find('[data-nex]').value;
      const status = find('[data-status]').value;
      const compare = comparing && keys.map((key) => model.evaluate(key, nex(owner)).rows);
      const rows = info.rows.filter((row, i) => {
        if (threshold && row.nex !== Number(threshold)) return false;
        if (status === 'unlocked' && !row.unlocked || status === 'pending' && !row.pending) return false;
        const items = compare ? compare.flatMap((values) => values[i].benefits) : row.benefits;
        return !query || items.some((item) => fold([item.name, item.value, item.choice].join(' ')).includes(query));
      });
      const head = comparing ? `<div class="guide-comparison guide-columns-head"><span>NEX</span>${keys.map((key) =>
        `<span data-class="${key}">${model.classes[key].name}</span>`).join('')}</div>` :
        '<div class="guide-columns guide-columns-head"><span></span><span>Nível</span><span>NEX</span><span>Habilidades adquiridas</span></div>';
      const expanded = new Set(Array.from(list.querySelectorAll('details[open]'), (el) => Number(el.dataset.step)));
      list.innerHTML = head + (rows.map((row) => {
        if (!comparing) return rowMarkup(row, row.nex === at || keep && expanded.has(row.nex));
        return `<div class="guide-comparison" data-step="${row.nex}" data-state="${row.status}"><b>${row.nex}%</b>
          ${compare.map((table, idx) => `<div data-class="${keys[idx]}"><small>${model.classes[keys[idx]].name}</small>${table[row.level - 1].benefits.map(benefit).join('')}</div>`).join('')}</div>`;
      }).join('') || '<p class="guide-empty">Nenhum marco encontrado. Ajuste a busca ou os filtros.</p>');
      find('[role="status"]').textContent = `${rows.length} de ${info.rows.length} marcos`;
      const target = at ? list.querySelector(`[data-step="${at}"]`) : list.querySelector('[data-state="current"]');
      if (keep) list.scrollTop = scroll;
      else if (target && (at || !query && !status && !threshold)) {
        const offset = target.getBoundingClientRect().top - list.getBoundingClientRect().top;
        list.scrollTop += offset - (at ? 40 : list.clientHeight * 0.4);
      } else list.scrollTop = 0;
    }

    function render(at, keep = false) {
      const info = view();
      const content = find('#guide-content');
      content.classList.toggle('is-comparing', comparing);
      content.setAttribute('aria-labelledby', `guide-${tab}`);
      find('[data-compare]').setAttribute('aria-pressed', comparing);
      for (const button of modal.querySelectorAll('[role="tab"]')) {
        button.setAttribute('aria-selected', button.dataset.class === tab);
        button.tabIndex = button.dataset.class === tab ? 0 : -1;
      }
      const filter = find('[data-status]');
      filter.querySelector('[value="pending"]').disabled = !editable();
      if (!editable() && filter.value === 'pending') filter.value = '';
      summary(info);
      renderRows(info, at, keep);
    }

    function record(form, clear) {
      if (!modal.open || !editable()) return;
      const id = form.dataset.choice;
      const row = view().rows.find((entry) => entry.unlocked && entry.benefits.some((item) => item.id === id));
      if (!row) return;
      const saved = { ...owner.classChoices };
      if (clear) delete saved[id];
      else saved[id] = form.querySelector('input').value;
      try {
        owner.classChoices = model.normalizeChoices(saved, true);
      } catch (error) {
        form.querySelector('[role="alert"]').textContent = error.message;
        return;
      }
      drafts.delete(id);
      const persisted = save();
      render(row.nex, true);
      find('.guide-save-error')?.remove();
      if (!persisted) {
        const warning = document.createElement('p');
        warning.setAttribute('role', 'alert');
        warning.className = 'guide-save-error';
        warning.textContent = 'Não foi possível salvar. A alteração está apenas na memória. Exporte a ficha em JSON antes de sair.';
        find('.guide-main').prepend(warning);
      }
      const field = find(`[data-choice="${id}"] input`);
      (field || find('[data-status]')).focus({ preventScroll: true });
      if (persisted) find('[role="status"]').textContent = clear ? 'Escolha removida.' : 'Escolha registrada.';
    }

    modal.addEventListener('input', ({ target }) => {
      if (target.matches('.guide-filters input')) renderRows(view());
      else if (target.form?.dataset.choice) drafts.set(target.form.dataset.choice, target.value);
    });
    modal.addEventListener('change', ({ target }) => {
      if (target.matches('.guide-filters select')) renderRows(view());
    });
    modal.addEventListener('submit', (event) => {
      event.preventDefault();
      record(event.target, false);
    });
    modal.addEventListener('click', ({ target }) => {
      const button = target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-dismiss')) modal.close();
      if (button.hasAttribute('data-clear')) record(button.form, true);
      if (button.hasAttribute('data-compare')) {
        comparing = !comparing;
        render();
      }
      if (button.matches('[role="tab"]')) {
        tab = button.dataset.class;
        comparing = false;
        for (const control of modal.querySelectorAll('.guide-filters > *')) control.value = '';
        render();
      }
    });
    notice.addEventListener('click', ({ target }) => {
      if (target.closest('[data-dismiss]')) notice.close();
      if (target.closest('[data-configure]')) {
        notice.close();
        open(focusNex);
      }
    });
    for (const element of [modal, notice]) {
      element.addEventListener('keydown', (event) => {
        // Mantém a navegação por setas das abas da ficha, sem ativar atalhos globais.
        if (!event.target.matches('[role="tab"]') || event.altKey) event.stopPropagation();
      });
      element.addEventListener('close', () => {
        if (element.open) return;
        element.replaceChildren();
        if (element === modal) {
          owner = null;
          drafts.clear();
        }
      });
    }
    const compact = window.matchMedia('(max-width: 760px)');
    compact.addEventListener('change', () => {
      if (modal.open) find('.guide-summary').open = !compact.matches;
    });

    return { update, open, reset };
  }

  window.LimiarGuia = { create };
})();
