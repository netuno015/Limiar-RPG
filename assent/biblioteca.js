(() => {
  'use strict';
  const rules = window.LimiarRules;
  const { motor, mechanics, rituals } = rules;
  // Os desenhos e as sugestões são dados de apresentação. As regras vêm da ficha.
  const paths = {
    sangue:'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0C19 10 14 6 12 2ZM8 15q0 3 3 3M12 8v4',
    morte:'M21 12a9 9 0 1 1-9-9c11 0 11 16 1 16-9 0-10-13-1-13 7 0 7 10 1 10-5 0-6-7-1-7 3 0 4 4 1 4',
    energia:'M14 2 4 14h7l-1 8 10-13h-7zM4 5l2 1m12 12 2 1',
    conhecimento:'m12 1 10 11-10 11L2 12ZM3 12Q12 3 21 12 12 21 3 12ZM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    medo:'M5 7a9 9 0 0 1 15 1m1 4a9 9 0 0 1-16 6m-2-4v-3M14 1 9 13h6l-5 10',
    paranormal:'m12 2 8 5v10l-8 5-8-5V7Zm0 0v20M4 7l16 10m0-10L4 17',
    class:'m12 2 9 4v6q-1 6-9 10-8-4-9-10V6Zm-4 9 4-4 4 4m-8 4 4-4 4 4',
    path:'M6 17v-3q0-3 3-3h6q3 0 3-3V3m-4 3 4-4 4 4M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    other:'m10 5 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm8-3v6m-3-3h6',
    origin:'m12 2 10 10-10 10L2 12ZM12 6v12M6 12h12',
    heart:'M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5Z',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    compact:'M3 5h2M9 5h12M3 12h2M9 12h12M3 19h2M9 19h12',
    more:'M5 12h.1m6.9 0h.1m6.9 0h.1',
    star:'m12 2 3 6.4 7 1-5 5 .9 7-5.9-3.3L6 21.4l1-7-5-5 7-1z',
    check:'m4 12 5 5L20 6', back:'M20 12H4m7-7-7 7 7 7', next:'M4 12h16m-7-7 7 7-7 7',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    dice:'m12 2 10 6v9l-10 5-10-5V8Zm0 0L6 15h12ZM2 8l4 7-4 2m20-9-4 7 4 2M6 15l6 7 6-7',
    sort:'M6 3v18m-4-4 4 4 4-4M14 5h7m-7 6h5m-5 6h3',
    plus:'M12 4v16M4 12h16', down:'m6 9 6 6 6-6',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6'
  };
  // Desenho, história, efeito resumido e classe sugerida.
  const origins = {
    academico:['M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9l4 1m6 0 4-1','Anos entre livros ensinaram você a ligar fatos distantes.','+5 em um teste de INT','Ocultista'],
    'agente-de-saude':['M4 3H2v4a5 5 0 0 0 10 0V3h-2M7 12v3a6 6 0 0 0 12 0v-3m3-3a3 3 0 1 1-6 0 3 3 0 1 1 6 0','Você aprendeu a salvar vidas sob pressão.','+INT na cura de PV','Especialista'],
    amnesico:['m3 9 6-6 3 5-5 6ZM15 3l6 4-4 5-3-3Zm-5 12 5-2 3 6-7 3Z','Visões de uma vida esquecida voltam em fragmentos.','1d4 PE temporários com sucesso','Ocultista'],
    artista:['M3 3q9 4 18 0v6q0 10-9 13Q3 19 3 9ZM6 9l3 1m6 0 3-1m-9 5q3 4 6 0','O público se lembra de sua obra e reconhece seu rosto.','+5 em testes de PRE com um admirador','Especialista'],
    atleta:['M9 10 3 2h6l3 5 3-5h6l-6 8m3 6a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-7-1 1-1v4','Você conhece a diferença que um segundo faz.','+5 em FOR ou AGI, exceto Luta e Pontaria','Combatente'],
    chef:['M5 15C-2 13 2 4 7 6c2-6 8-6 10 0 5-2 9 7 2 9v6H5ZM5 17h14M9 14l-1-4m7 4 1-4','Sua cozinha reúne o grupo mesmo nos dias mais difíceis.','Dois benefícios de prato','Especialista'],
    criminoso:['M21 8a5 5 0 1 0-10 0 5 5 0 0 0 10 0M17 7h.1M11 8 2 17v5h5v-3h4v-3l4-3','Você sabe onde guardar o que ninguém deve encontrar.','Um item fora da cota na próxima missão','Especialista'],
    'cultista-arrependido':['M9 3a9 9 0 0 0-5 13m4 4a9 9 0 0 0 11-14M15 2l-5 9h4l-5 11M4 8l5 7m7-7 4 8','Você rompeu com o culto. As marcas do pacto ficaram.','Poder paranormal e metade da SAN inicial','Ocultista'],
    desgarrado:['M2 19 9 5l4 7 3-5 6 12ZM6 11l3 2 3-2m1 1 2 4','Você aprendeu a sobreviver sem um lugar para voltar.','+1 PV por 5% de NEX','Combatente'],
    engenheiro:['m10 2-1 3-3 1-2-1-2 4 2 2v3l-2 2 3 4 3-1 2 1 1 2h4l1-3 3-2 2 1 1-5-2-1-1-4 1-2-4-3-2 2-1-3ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0','Você desmonta, entende e aperfeiçoa suas ferramentas.','−1 categoria em um item que não seja arma','Especialista'],
    executivo:['M3 7h18v13H3zM8 7V4h8v3M3 11q9 4 18 0m-9 1v3','Você encontra a falha até no relatório mais extenso.','+5 em testes estendidos ou revisões','Especialista'],
    investigador:[paths.search+'M7 10q0-3 3-3','Todo vestígio é uma pista para quem sabe procurar.','+5 em buscas por pistas','Especialista'],
    lutador:['M5 10V6a2 2 0 0 1 4 0v4-6a2 2 0 0 1 4 0v6-5a2 2 0 0 1 4 0v6-3a2 2 0 0 1 4 0v6l-4 5v3H7v-3l-4-6q-2-5 4-3l5 2-4 3','Você mede distâncias em passos e golpes.','+2 de dano corpo a corpo','Combatente'],
    magnata:['m2 9 5-6h10l5 6-10 12ZM2 9h20M7 3l5 18 5-18','Você abre portas financiando as operações da Ordem.','+1 patamar de crédito','Especialista'],
    mercenario:['M12 2 20 6v7l-8 9-8-9V6ZM8 7l8 8m0-8-8 8','Você chega a cada confronto com uma rota de fuga.','Ação de movimento extra','Combatente'],
    militar:['M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6m-11 0h.1','A disciplina do treino se reflete em cada disparo.','+2 de dano com armas de fogo','Combatente'],
    operario:['M14 10a6 6 0 0 1-5-7L6 6l-3-1v5l5 3-5 5q-2 4 3 3l8-8 5 2 3-4-5 1-3-2','Seu ofício ensinou a transformar ferramentas em armas.','Proficiência e +1 em ataque, dano e ameaça','Combatente'],
    policial:['M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6','Você reconhece o perigo e protege quem está por perto.','+2 de Defesa','Combatente'],
    religioso:['M6 3h13v18H6q-4-2 0-4h13M4 19V5l2-2m6 4v7m-3-5h6','Você encontra na fé as palavras para acalmar os outros.','+5 em Religião ao acalmar e cura de SAN','Ocultista'],
    'servidor-publico':['M2 8l10-6 10 6ZM5 11v7m5-7v7m4-7v7m5-7v7M3 21h18','Você sabe unir pessoas em torno de uma causa.','+2 no bônus ao ajudar um aliado','Especialista'],
    'teorico-da-conspiracao':['M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M12 1v2m0 18v2','Você já suspeitava do que se esconde por trás dos fatos.','Resistência mental igual a INT','Ocultista'],
    ti:['M2 4h20v16H2ZM6 9l4 3-4 3m7 0h5','Você usa a rede para responder perguntas improváveis.','Tecnologia no lugar de outra perícia','Especialista'],
    'trabalhador-rural':['M12 22V9M12 13Q3 14 2 5q10 0 10 8ZM12 9q1-7 10-7-1 8-10 7ZM5 21q7-5 14 0','Você lê o terreno e os sinais dos animais.','Mobilidade e +5 em Adestramento ou Sobrevivência','Combatente'],
    trambiqueiro:['M4 6l12-3 4 15-12 3ZM4 6 2 7l3 14 3-1m1-9 2-3 4 4-2 4Z','Você troca de identidade com a naturalidade de um ator.','Enganação no lugar de outra perícia','Especialista'],
    universitario:['M1 9 12 3l11 6-11 6ZM5 12v5q7 6 14 0v-5m3-2v7','Noites de estudo ensinaram você a insistir.','Mais PE máximos e +1 no limite por turno','Ocultista'],
    vitima:[paths.heart+'M13 6l-3 5h4l-3 7','Você carrega a memória de um encontro com o impossível.','+1 SAN por 5% de NEX','Ocultista']
  };

  function glyph(key) {
    const path = Object.hasOwn(paths,key) ? paths[key] : Object.hasOwn(origins,key) ? origins[key][0] : paths.other;
    return `<svg class="lib-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key==='more'?3.5:1.65}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  }

  function effectText(effect, unit) {
    const {target,key,op,value,count} = effect;
    const label = (target === 'skill' && mechanics.skillIndex.get(key)?.name) || (target === 'attribute' && key) ||
      ({hp:'PV máximos',determination:unit+' máximos'})[target] || motor.targets[target];
    const sign = ({add:'+',subtract:'−',multiply:'×'})[op] || motor.operationLabel(op)+' ';
    return `${sign==='+' && value<0?'':sign}${value} ${label}${count>1?' ×'+count:''}`;
  }

  // A simulação não passa pelo salvamento nem consome os IDs da ficha.
  function preview(entry, plan, model, sheet, book, unit) {
    if (plan.errors.length) return plan.errors;
    let n=0;
    const result = model.learn(entry,sheet,book,plan.choice,true,()=> 'preview-'+(++n));
    const abilities = result.replace ? sheet.abilities.map(a=>a===result.replace ? result.item : a) : [...sheet.abilities,result.item];
    const draft = {...sheet,abilities,affinity:result.affinity};
    const next = {...draft,...rules.normalizeResourceSheet(draft)};
    const metrics = agent => {
      const values = rules.resourceValues(agent), defense=rules.defenseFor(agent);
      return {
        'PV máximos': values.hp.max, [unit+' máximos']:values.determination.max,
        [unit+' por turno']:rules.powers.limit(agent), Defesa:defense.defense, Esquiva:defense.dodge,
        Bloqueio:defense.block, 'Capacidade de carga':motor.load(agent).capacity,
        'DT de rituais':motor.difficulty(agent).total, ...motor.attributes(agent)
      };
    };
    const before=metrics(sheet), after=metrics(next);
    const lines = Object.keys(before).filter(k=>before[k]!==after[k]).map(k=>k+' · '+before[k]+' → '+after[k]);
    const skills = new Set([...motor.activeEffects(sheet),...motor.activeEffects(next)]
      .filter(e=>e.target==='skill' && e.group==='Habilidade' && e.source===result.item.name).map(e=>e.key));
    for (const key of skills) {
      const old=motor.skill(sheet,key).total, value=motor.skill(next,key).total;
      if (old!==value) lines.push(mechanics.skillIndex.get(key).name+' · '+old+' → '+value);
    }
    if (result.ritual) lines.push('Aprende o ritual '+result.ritual.name+'.');
    if (plan.enhanced) lines.push('Aprimora o poder existente por afinidade de '+rituals.elements[plan.element]+'.');
    if (!lines.length) lines.push(result.item.cost ? 'Custa '+result.item.cost+' '+unit+' ao ativar.' :
      'Registra a habilidade sem alterar os valores atuais. Consulte as condições de uso.');
    return lines;
  }

  function timeline(path,rows,nex,selected,esc) {
    const steps = rows.filter(r=>r.entry.path===path).sort((a,b)=>a.entry.nex-b.entry.nex);
    const current = steps.filter(r=>r.entry.nex<=nex).at(-1);
    const next = steps.find(r=>r.entry.nex>nex);
    return `<section class="lib-trail"><header><strong>${esc(path)}</strong><span>NEX ${nex}%</span></header>
      <progress value="${Math.min(99,nex)}" max="99" aria-label="Progresso de NEX na trilha"></progress>
      ${steps.map(step=>{
        const {id,entry,plan}=step;
        const label = [step===current?'Atual':step===next?'Próximo':'', plan.existing?'Adquirida':plan.errors.length?'Bloqueada':'Desbloqueada'].filter(Boolean);
        return `<button type="button" data-milestone="${id}" aria-pressed="${id===selected}" data-unlocked="${!!plan.existing || !plan.errors.length}">
          <small>NEX ${entry.nex}% · ${label.join(' · ')}</small>
          <strong>${esc(entry.name)}</strong><span>${esc(entry.description)}</span>
          ${!plan.existing && plan.errors.length?`<em>${esc(plan.errors.join(' '))}</em>`:''}</button>`;
      }).join('')}</section>`;
  }

  function inspectChoices(entry,model,sheet,book) {
    const plan=model.inspect(entry,sheet,book);
    if (!plan.errors.length || !plan.options) return plan;
    for (const [value] of plan.options) {
      if (value===plan.choice) continue;
      const another=model.inspect(entry,sheet,book,value);
      if (!another.errors.length) return another;
    }
    return plan;
  }

  function stateOf(plan,sheet) {
    const active = plan.existing && sheet.combat.activations?.[plan.existing.id]?.length;
    if (plan.enhanced && !plan.errors.length) return ['origin','Afinidade disponível','enhance'];
    if (active) return ['energia','Ativa','active'];
    if (plan.existing) return ['check','Adquirida','owned'];
    if (!plan.errors.length) return ['check','Disponível','ready'];
    return plan.errors.some(message=>message.startsWith('Classe necessária') || message.startsWith('Trilha atual')) ?
      ['lock','Indisponível','off'] : ['lock','Bloqueada','locked'];
  }

  async function openPowers(host,sheet,save,load,initial) {
    const { esc,dialog,select,openDialog }=host;
    openDialog('Biblioteca de habilidades','<section class="power-book lib-book"><p role="status" class="lib-loading">Carregando habilidades…</p></section>');
    const root = dialog.querySelector('.power-book');
    let book, model;
    try { ({book, model} = await load()); }
    catch (error) { root.textContent=error.message; return; }
    if (!root.isConnected || !dialog.open) return;
    const { entries, classes, fold }=model;
    const unit = host.pointsLabel();
    const titles = e=>[e.element,e.job,e.path,e.nex && 'NEX '+e.nex+'%'].filter(Boolean).join(' · ') || 'Poder geral';
    const textOf = e=>fold([e.name,titles(e),e.description,e.condition,e.affinity,e.hint].join(' '));
    const favoriteKey = e=>[e.category,e.job,e.path,e.key].join(':');
    const rows = entries.map((entry,id)=>({id,entry,text:textOf(entry),tone:entry.element?fold(entry.element):''}));
    const collator=new Intl.Collator('pt-BR',{sensitivity:'base'});
    const sorted = values=>[...new Set(values)].sort(collator.compare).map(v=>[v,v]);
    const categories=[['','Todas'],['paranormal','Paranormal'],['class','Classe'],['path','Trilha']];
    const scopes = e=>e.path || e.element || e.job || 'Gerais';
    const storageKey='limiar:biblioteca:v1:'+JSON.stringify([host.owner(),sheet.id]);
    let stars=new Set(), compact=false;
    try {
      const prefs=JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(prefs?.stars)) stars=new Set(entries.map(favoriteKey).filter(key=>prefs.stars.includes(key)));
      compact=prefs?.compact===true;
    } catch { /* Biblioteca também funciona sem armazenamento local. */ }
    root.innerHTML=`<header class="lib-head">
      <label class="lib-search">${glyph('search')}<input autofocus type="search" class="text-input" aria-label="Buscar habilidade" maxlength="100" placeholder="Buscar por nome, trilha ou efeito"></label>
      <button type="button" class="button" data-filters aria-expanded="${initial==='path'}"><span>Filtros</span>${glyph('down')}</button>
      ${select('group','Categoria',categories,initial)}
      ${select('job','Classe',[['','Todas'],...sorted(Object.keys(classes))],'')}
      ${select('scope','Elemento ou trilha',[['','Todos']],'')}
      ${select('nex','NEX máximo',[['','Todos'],['mine','Meu NEX'],...Array.from({length:20},(_,i)=>i===19?99:(i+1)*5).map(v=>[String(v),v+'%'])],'')}
    </header>
    <div class="lib-actions">
      <button type="button" data-eligible aria-pressed="false">${glyph('check')}Requisitos atendidos</button>
      <button type="button" data-liked aria-pressed="false">${glyph('star')}Favoritos</button>
      <button type="button" data-sort aria-label="Inverter ordem alfabética">${glyph('sort')}<span>A–Z</span></button>
      <span class="lib-count"></span>
      <button type="button" data-mode="grid" aria-label="Grade" title="Grade">${glyph('grid')}</button>
      <button type="button" data-mode="compact" aria-label="Lista compacta" title="Lista compacta">${glyph('compact')}</button>
    </div>
    <p class="lib-feedback" role="status"></p>
    <div class="lib-split">
      <div class="lib-grid" role="group" aria-label="Habilidades da biblioteca"></div>
      <aside class="lib-panel" hidden>
        <button class="lib-back" type="button" data-back>${glyph('back')}Voltar à lista</button>
        <div class="lib-detail"></div>
      </aside>
    </div>`;
    const $=s=>root.querySelector(s);
    const search=$('[type=search]'), group=$('[name=group]'), job=$('[name=job]'), scope=$('[name=scope]'), nex=$('[name=nex]');
    const list=$('.lib-grid'), panel=$('.lib-panel'), page=$('.lib-detail'), status=$('[role=status]');
    let reverse=false, selected=null, eligible=false, liked=false;
    function refresh() {
      for (const r of rows) {
        r.plan=inspectChoices(r.entry,model,sheet,book);
        r.state=stateOf(r.plan,sheet);
      }
    }
    function remember() {
      try { localStorage.setItem(storageKey,JSON.stringify({stars:[...stars],compact})); }
      catch { status.textContent='Preferências disponíveis apenas nesta janela.'; }
    }
    function scopeOptions() {
      const type=group.value;
      job.closest('label').hidden=type==='paranormal';
      if (type==='paranormal') job.value='';
      scope.closest('label').hidden=type==='class';
      scope.previousElementSibling.textContent=type==='paranormal'?'Elemento':type==='path'?'Trilha':'Elemento ou trilha';
      const options=entries.filter(e=>e.category!=='class' && (!type || e.category===type) && (!job.value || job.value===e.job));
      scope.replaceChildren(new Option('Todos',''),...sorted(options.map(scopes)).map(([v])=>new Option(v,v)));
    }
    function render(reset=false) {
      const query=fold(search.value.trim());
      const limit=nex.value==='mine'?rules.effectiveNex(sheet):Number(nex.value || 100);
      const results=rows.filter(({entry:e,text,plan})=>(!query || text.includes(query)) && (!group.value || e.category===group.value)
        && (!scope.value || scopes(e)===scope.value) && (!job.value || e.job===job.value) && (e.nex||0)<=limit
        && (!eligible || !plan.errors.length) && (!liked || stars.has(favoriteKey(e))));
      results.sort((a,b)=>collator.compare(a.entry.name,b.entry.name)*(reverse?-1:1));
      $('.lib-count').textContent=results.length+' de '+rows.length;
      const applied=[group.value,job.value,scope.value,nex.value,eligible,liked].filter(Boolean).length;
      $('[data-filters] span').textContent=applied?'Filtros ('+applied+')':'Filtros';
      for (const b of root.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(compact===(b.dataset.mode==='compact')));
      list.classList.toggle('lib-compact',compact);
      list.innerHTML=results.map(({entry:e,id,plan,tone,state:[symbol,label,state]})=>`
        <article class="lib-tile" data-tone="${esc(tone)}" data-state="${state}">
          <button type="button" data-power="${id}" aria-pressed="${id===selected}">
            <span class="lib-lead"><span class="lib-medal">${glyph(tone || e.category)}</span>
              <span><small>${esc(titles(e))}</small><strong>${esc(e.name)}</strong></span></span>
            <span class="lib-summary">${esc(e.description)}</span>
            <span class="lib-state">${glyph(symbol)}${label}${!plan.existing && plan.errors.length?`<span>${esc(plan.errors[0])}</span>`:''}</span>
          </button>
          <button type="button" data-star="${id}" aria-label="Favoritar ${esc(e.name)}" aria-pressed="${stars.has(favoriteKey(e))}">${glyph('star')}</button>
        </article>`).join('') || '<div class="deck-empty">Nenhuma habilidade com estes filtros.<button type="button" class="button" data-reset>Limpar filtros</button></div>';
      if (!reset) return;
      list.scrollTop=0;
      status.textContent='';
      const exact=query ? results.filter(r=>fold(r.entry.name)===query) : [];
      const path=scope.value && results.some(r=>r.entry.path===scope.value);
      if (exact.length===1) show(exact[0].id);
      else if (path) {
        const ordered=results.slice().sort((a,b)=>a.entry.nex-b.entry.nex);
        show((ordered.filter(r=>r.entry.nex<=rules.effectiveNex(sheet)).at(-1)||ordered[0]).id);
      } else back(false);
    }

    function back(focus=true) {
      const target=selected;
      selected=null;
      panel.hidden=true;
      page.replaceChildren();
      root.classList.remove('inspecting');
      const button=list.querySelector('[data-power="'+target+'"]');
      button?.setAttribute('aria-pressed','false');
      if (focus) (button || search).focus();
    }
    function show(id,choice,focus=false) {
      const {entry,plan:initial,tone}=rows[id];
      const plan=choice===undefined?initial:model.inspect(entry,sheet,book,choice);
      const affinity=plan.enhanced && !plan.errors.length;
      const choiceLabel=entry.key==='sangue-fervente'?'Atributo ao ficar machucado':
        ['aprender-ritual','ritual-predileto','lamina-maldita'].includes(entry.key)?'Ritual':'Elemento';
      const cost=entry.cost?entry.cost+' '+unit+' por ativação':model.automatic.has(entry.key)?'Aplicação automática':'Consulte o efeito';
      const label=plan.existing?.power.enhanced?'Afinidade aplicada':plan.existing && !plan.enhanced && plan.errors.length?'Já está na ficha':
        plan.enhanced?'Aprimorar por afinidade':'Adicionar à ficha';
      let lines, invalid=!!plan.errors.length;
      try { lines=preview(entry,plan,model,sheet,book,unit); }
      catch (error) { lines=[error.message]; invalid=true; }
      selected=id;
      root.classList.add('inspecting');
      panel.hidden=false;
      panel.dataset.tone=tone;
      for (const b of list.querySelectorAll('[data-power]')) b.setAttribute('aria-pressed',String(b.dataset.power===String(id)));
      page.innerHTML=`<header class="lib-lead"><span class="lib-medal">${glyph(tone || entry.category)}</span>
          <div><small>${esc(titles(entry))}</small><h3 tabindex="-1">${esc(entry.name)}</h3></div></header>
        ${entry.path?timeline(entry.path,rows,rules.effectiveNex(sheet),id,esc):''}
        <dl class="catalog-facts">${[['Requisito ou uso',entry.condition],['Na ficha',cost],['Ativação',entry.execution],['Duração',entry.duration]].filter(([,v])=>v)
          .map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${plan.options?select('choice',choiceLabel,plan.options,plan.choice):''}
        <div><h4>Benefício</h4>${rituals.fromPlain(entry.description)}</div>
        ${entry.affinity || entry.hint?`<div><h4>${entry.affinity?'Afinidade':'Uso na mesa'}</h4>${rituals.fromPlain(entry.affinity || entry.hint)}</div>`:''}
        <div class="origin-diff"><strong>${invalid?'Situação na ficha':'Prévia na ficha'}</strong>
          <ul>${lines.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>
        ${affinity?`<label class="checkline"><input type="checkbox" name="affinity">Já transcendi com afinidade de ${esc(rituals.elements[plan.element])} e escolhi novamente este poder.</label>`:''}
        <button type="button" class="button primary" data-learn-power ${invalid || affinity?'disabled':''}>${label}</button>
        ${entry.job?`<details><summary>Regras de ${esc(entry.job)}</summary>${esc(classes[entry.job])}</details>`:''}
        <small>Custos em PE usam a reserva de ${esc(unit)}. Confirme escolhas de progressão, SAN e efeitos situacionais com o mestre.</small>`;
      const option=page.querySelector('select'), check=$('[name=affinity]'), add=$('[data-learn-power]');
      option?.addEventListener('change',()=>{ show(id,option.value); page.querySelector('select')?.focus(); });
      check?.addEventListener('change',()=>{add.disabled=invalid || !check.checked;});
      add.onclick=()=>{
        if (add.disabled || !add.isConnected) return;
        add.disabled=true;
        try {
          const result=model.learn(entry,sheet,book,plan.choice,check?.checked,host.makeId);
          save(result);
          status.textContent=result.item.name+' · '+(result.replace?'Afinidade aplicada':'Adicionada à ficha')+(result.ritual?' e ritual aprendido':'')+'.';
        } catch (error) { status.textContent=error.message; add.disabled=false; return; }
        refresh();
        render();
        show(id,plan.choice,true);
        page.querySelector('.origin-diff').classList.add('lib-changed');
      };
      if (choice===undefined || focus) panel.scrollTop=0;
      if (focus) page.querySelector('h3').focus({preventScroll:true});
    }

    $('[data-filters]').onclick=e=>{
      const toggle=e.currentTarget;
      toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
    };
    search.oninput=()=>render(true);
    group.onchange=job.onchange=()=>{ scopeOptions(); render(true); };
    scope.onchange=nex.onchange=()=>render(true);
    $('[data-back]').onclick=()=>back();
    $('[data-eligible]').onclick=e=>{ e.currentTarget.setAttribute('aria-pressed',String(eligible=!eligible)); render(true); };
    $('[data-liked]').onclick=e=>{ e.currentTarget.setAttribute('aria-pressed',String(liked=!liked)); render(true); };
    $('[data-sort]').onclick=()=>{ reverse=!reverse; $('[data-sort] span').textContent=reverse?'Z–A':'A–Z'; render(); };
    for (const b of root.querySelectorAll('[data-mode]')) b.onclick=()=>{ compact=b.dataset.mode==='compact'; remember(); render(); };
    page.onclick=e=>{
      const b=e.target.closest('[data-milestone]');
      if (b) { status.textContent=''; show(Number(b.dataset.milestone),undefined,true); }
    };
    list.onclick=e=>{
      const b=e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-reset')) {
        group.value=job.value=nex.value=search.value='';
        eligible=liked=false;
        for (const el of root.querySelectorAll('[data-eligible],[data-liked]')) el.setAttribute('aria-pressed','false');
        scopeOptions();render(true);search.focus();
      } else if (b.dataset.star) {
        const key=favoriteKey(entries[Number(b.dataset.star)]);
        if (stars.has(key)) stars.delete(key); else stars.add(key);
        remember();
        if (liked) { render(true); $('[data-liked]').focus(); }
        else b.setAttribute('aria-pressed',String(stars.has(key)));
      } else if (b.dataset.power) { status.textContent=''; show(Number(b.dataset.power),undefined,true); }
    };
    scopeOptions();
    refresh();
    render(true);
    if (matchMedia('(pointer:fine)').matches) search.focus();
  }

  window.LimiarBiblioteca = { glyph, origins, effectText, openPowers };
})();
