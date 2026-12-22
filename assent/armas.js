(() => {
  'use strict';
  const mechanics = window.LimiarMecanicas;
  const types = { generic: mechanics.genericDamage, ...mechanics.damageTypes };

  function badge(type, esc) {
    const [name, category, color, glyph, description] = Object.hasOwn(types, type) ? types[type] : types.generic;
    return `<span class="damage-type" style="--damage-color:${color}" title="${esc(`${category} — ${description}`)}"><span aria-hidden="true">${glyph}</span>${esc(name)}<small>${esc(category)}</small></span>`;
  }

  function summary(damage, esc) {
    if (!Array.isArray(damage?.components) || !damage.components.length || damage.components.length > 12 || damage.components.some((part) => !part)) return '';
    return `<div class="damage-summary"><ul>${damage.components.map((part) => `<li>${badge(part.type, esc)}<span><b>${esc(part.label)}</b><small>${esc(part.formula)} · ${esc(part.detail)}</small></span><strong>${esc(part.total)}</strong></li>`).join('')}</ul><div class="section-row"><b>Dano total</b><strong>${esc(damage.total)}</strong></div></div>`;
  }

  function open(item, host, save) {
    const { dialog, field, select, openDialog, esc, makeId, attack } = host;
    const id = attack?.id || item?.id || makeId();
    const editor = window.LimiarFichaEditor;
    let photo = item?.photo || '';
    const existing = item?.components || (item?.damage ? [{ type: 'generic', formula: item.damage, label: 'Dano principal', critical: true }] : []);
    const row = (part = {}, index = 0) => `<fieldset class="weapon-component"><legend>${['Dano primário', 'Dano secundário'][index] || 'Componente adicional'}</legend><div class="form-grid">${select('type', index === 0 ? 'Tipo de dano' : 'Tipo do componente', Object.entries(types).map(([id, data]) => [id, `${data[0]} · ${data[1]}`]), part.type || 'corte')}${field('formula', index === 0 ? 'Fórmula do dano' : 'Dados do componente', part.formula, 'text', { placeholder: '2d8+3', required: true })}${field('fixed', 'Bônus fixo do componente', part.fixed ?? 0, 'number', { min: -999, max: 999 })}${select('partAttribute', 'Somar atributo ao dano', [['', 'Nenhum'], ...Object.entries(mechanics.attributes)], part.attribute || '')}${index ? field('label', 'Nome do componente', part.label, 'text', { placeholder: 'Dano especial' }) + select('condition', 'Condição de aplicação', [['always', 'Sempre'], ['critical', 'Apenas no crítico'], ['manual', 'Confirmar no ataque']], part.condition || 'always') : ''}<label class="checkline"><input name="criticalPart" type="checkbox" ${part.critical !== false ? 'checked' : ''}>Repetir dados no crítico</label></div><div class="section-row weapon-type-info"><span class="weapon-type-description"></span>${index ? '<button class="button" type="button" data-weapon="remove">Remover componente</button>' : ''}</div></fieldset>`;
    const cat = mechanics.category(item?.category);
    const typeList = [['', 'Escolha'], ...Object.entries(mechanics.weaponTypes).map(([key, [name]]) => [key, name])];
    if (item?.weaponType && !Object.hasOwn(mechanics.weaponTypes, item.weaponType)) typeList.push([item.weaponType, item.weaponType]);
    const rangeList = [['', 'Não se aplica'], ...Object.entries(window.LimiarRituais.weaponRanges)];
    if (item?.range && !rangeList.some(([key]) => key === item.range)) rangeList.push([item.range, item.range]);
    const info = `<div class="form-grid">${field('name', attack ? 'Nome do ataque' : 'Nome', item?.name, 'text', { required: true, wide: true })}${attack ? '' : select('category', 'Categoria', [['0', 'Sem categoria'], ...[1, 2, 3, 4].map((number) => [String(number), mechanics.roman[number]])], String(cat))}${select('weaponType', 'Tipo de arma', typeList, item?.weaponType || 'melee')}${attack ? '' : field('description', 'Descrição', item?.description, 'textarea')}
    <div class="wide weapon-media"><label class="field"><span>Imagem da arma</span><input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label><div data-weapon-photo>${photo ? `<img src="${esc(photo)}" alt="Imagem da arma" width="78" height="78">` : ''}</div><button class="button" type="button" data-weapon="clear-photo" ${photo ? '' : 'hidden'}>Remover imagem</button></div>
    ${select('check', 'Perícia do teste', [['', 'Somente atributo'], ...mechanics.skills.map(({ key, name }) => [key, name])], item?.check ?? (attack ? 'luta' : ''))}${select('attribute', 'Atributo utilizado', [['', 'Usar o atributo da perícia'], ...Object.entries(mechanics.attributes)], item?.attribute ?? (attack ? 'FOR' : ''))}
    ${field('attackBonus', 'Bônus de ataque', item?.attackBonus ?? 0, 'number', { min: -999, max: 999 })}
    ${field('criticalAt', 'Margem de ameaça', item?.criticalAt ?? 20, 'number', { min: 2, max: 20, required: true })}${field('multiplier', 'Multiplicador de crítico', item?.multiplier ?? 2, 'number', { min: 1, max: 5, required: true })}${field('criticalBonus', 'Bônus fixo no crítico', item?.criticalBonus ?? 0, 'number', { min: -999, max: 999 })}<output data-threat-chance class="dice-preview wide"></output>${select('range', 'Alcance', rangeList, item?.range ?? (attack ? 'melee' : ''))}${attack ? '' : field('ammo', 'Quantidade de munição', item?.ammo ?? '', 'number', { min: 0, placeholder: 'Sem munição aplicável' })}${attack ? '' : field('spaces', 'Espaços ocupados', item?.spaces ?? 0, 'number', { min: 0, step: item && !Number.isInteger(item.spaces) ? .01 : 1 })}${field('pdCost', 'Custo em ' + (host.pointsLabel?.() || 'PD'), item?.pdCost ?? 0, 'number')}</div>`;
    const damage = `<div class="weapon-parts">${row(existing[0])}${existing.slice(1).map((part, index) => row(part, index + 1)).join('')}</div><div class="action-row"><button class="button outline-accent" type="button" data-weapon="add">+ Adicionar dano</button></div>`;
    const advanced = `<details class="weapon-extras"><summary>Modificações, efeitos e anotações</summary>${field('modifications', 'Modificações', item?.modifications, 'textarea')}${field('effects', 'Efeitos especiais', item?.effects, 'textarea')}${field('notes', 'Anotações', item?.notes, 'textarea')}${item?.criticalDamage ? field('criticalDamage', 'Fórmula de crítico legada', item.criticalDamage, 'text') : ''}${item?.critical ? field('critical', 'Anotação de crítico', item.critical, 'text') : ''}</details>`;
    const title = attack ? attack.editing ? 'Editar ataque' : 'Novo ataque' : item ? 'Editar arma' : 'Nova arma';
    const binding = attack ? `<div class="attack-source form-grid">
      ${select('weaponId', 'Arma vinculada', [['', 'Nenhuma · ataque personalizado'], ...attack.weapons.map((weapon) => [weapon.id, weapon.name])], attack.weaponId || '')}
      ${select('binding', 'Modalidade', [['linked', 'Vinculado'], ['copy', 'Independente']], attack.linked ? 'linked' : 'copy')}
      <small class="wide" data-link-note></small></div>` : '';
    const description = attack ? editor.richField('description', 'Descrição', item?.description || '', esc) : '';
    openDialog(title, `<form class="weapon-form${attack ? ' attack-form' : ''}">${binding}
      <fieldset class="weapon-data">${info}${damage}${description}${advanced}</fieldset>
      ${attack ? '<div class="attack-preview" aria-live="polite"></div>' : ''}
      <p class="form-error dice-error" role="alert"></p><div class="form-actions">${host.button('Cancelar', 'close-dialog')}<button type="submit" class="button primary">Salvar</button></div></form>`, (values) => {
      if (attack && values.weaponId && values.binding === 'linked') save({ id, weaponId: values.weaponId });
      else save(read(values));
      dialog.close();
    });
    const form = dialog.querySelector('.weapon-form');
    function read(values) {
      if (form.dataset.uploading === 'true') throw new Error('Aguarde o processamento da imagem.');
      const components = [...form.querySelectorAll('.weapon-component')].map((node) => {
        const get = (name) => node.querySelector(`[name="${name}"]`);
        return { type: get('type').value, formula: get('formula').value, label: get('label')?.value, critical: get('criticalPart').checked, fixed: Number(get('fixed').value), attribute: get('partAttribute').value, condition: get('condition')?.value || 'always' };
      });
      const numeric = ['criticalAt', 'criticalBonus', 'multiplier', 'attackBonus', 'pdCost', ...(attack ? [] : ['spaces', 'category'])];
      const data = mechanics.weapon({ ...item, ...values, photo, id, components, damage: '',
        ...Object.fromEntries(numeric.map((key) => [key, Number(values[key])])), ammo: attack ? item?.ammo : values.ammo === '' ? null : Number(values.ammo) }, window.LimiarRules.parseDice);
      if (!data.attribute && !data.check) throw new Error('Selecione o atributo ou a perícia do teste.');
      if (attack) data.description = window.LimiarRituais.rich(form.querySelector('.rich-input').innerHTML);
      return data;
    }
    if (attack) {
      editor.wireRich(form);
      const source = form.elements.weaponId;
      const mode = form.elements.binding;
      source.addEventListener('change', () => {
        if (!source.value) { mode.value = 'copy'; updateConfiguration(); return; }
        const found = attack.weapons.find((weapon) => weapon.id === source.value);
        if (!found) return;
        open(window.LimiarAtaques.fromWeapon(found), { ...host, attack: { ...attack, weaponId: found.id, linked: true } }, save);
      });
      mode.addEventListener('change', updateConfiguration);
    }
    function updateConfiguration() {
      form.querySelector('[data-weapon="add"]').disabled = form.querySelectorAll('.weapon-component').length >= 12;
      const selected = form.elements.weaponType.value;
      const ammo = form.elements.ammo;
      if (ammo) ammo.closest('label').hidden = ['melee', 'thrown'].includes(selected) && !item?.ammo;
      if (attack) {
        const mode = form.elements.binding;
        const source = form.elements.weaponId.value;
        const linked = source && mode.value === 'linked';
        mode.disabled = !source;
        form.querySelector('.weapon-data').disabled = Boolean(linked);
        form.querySelector('.rich-input').contentEditable = linked ? 'false' : 'true';
        form.querySelector('[data-link-note]').textContent = linked ?
          'Acompanha as alterações da arma. Selecione Independente para editar uma cópia.' : 'Configuração independente. Nenhum peso extra será adicionado ao inventário.';
        const preview = form.querySelector('.attack-preview');
        try {
          const values = Object.fromEntries(new FormData(form));
          preview.innerHTML = attack.preview(linked ? item : read({ ...values, name: values.name || 'Prévia' }));
        } catch (error) { preview.textContent = error.message; }
      }
      const margin = Number(form.elements.criticalAt.value);
      const multiplier = Number(form.elements.multiplier.value);
      const attr = form.elements.attribute.value || mechanics.skillIndex.get(form.elements.check.value)?.attr;
      const score = attr ? host.attributeValue?.(attr) ?? 1 : 1;
      form.querySelector('[data-threat-chance]').textContent = margin >= 2 && margin <= 20 ? `${margin}/x${multiplier} · Chance de atingir a margem: ${mechanics.threatChance(margin, score).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% (${score || 2}d20). O crítico também exige acerto.` : '';
    }
    function updateType(component) {
      const id = component.querySelector('[name="type"]').value;
      component.querySelector('.weapon-type-description').innerHTML = `${badge(id, esc)}<small>${esc(types[id][4])}</small>`;
    }
    const photoBox = form.querySelector('[data-weapon-photo]');
    const clear = form.querySelector('[data-weapon="clear-photo"]');
    const renderPhoto = () => { photoBox.innerHTML = photo ? `<img src="${esc(photo)}" alt="Imagem da arma" width="78" height="78">` : ''; clear.hidden = !photo; };
    for (const component of form.querySelectorAll('.weapon-component')) updateType(component);
    form.addEventListener('click', (event) => {
      const action = event.target.closest('[data-weapon]')?.dataset.weapon;
      if (action === 'clear-photo') { photo = ''; form.elements.photo.value = ''; renderPhoto(); }
      if (action === 'remove') event.target.closest('.weapon-component').remove();
      if (action === 'add' && form.querySelectorAll('.weapon-component').length < 12) {
        const parts = form.querySelector('.weapon-parts');
        parts.insertAdjacentHTML('beforeend', row({ critical: false }, parts.children.length));
        updateType(parts.lastElementChild);
        parts.lastElementChild.querySelector('select').focus();
      }
      if (action) updateConfiguration();
    });
    form.addEventListener('input', updateConfiguration);
    updateConfiguration();
    form.addEventListener('change', async (event) => {
      if (event.target.name === 'type') updateType(event.target.closest('.weapon-component'));
      if (event.target.name !== 'photo' || !event.target.files[0]) return;
      form.dataset.uploading = 'true';
      try {
        const source = await window.LimiarCriacao.loadImage(event.target.files[0]);
        photo = await window.LimiarCriacao.cutImage(source, {}, 400);
        renderPhoto();
      } catch (error) { form.querySelector('.form-error').textContent = error.message; }
      finally { form.dataset.uploading = 'false'; updateConfiguration(); }
    });
  }

  window.LimiarArmas = { open, badge, summary };
})();
