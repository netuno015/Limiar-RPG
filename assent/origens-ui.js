(() => {
  'use strict';
  const rules = window.LimiarRules;
  const { origins, mechanics, motor } = rules;
  const integration = window.LimiarOrigemFicha;
  const fold = value => value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  const range = item => item.min === item.max ? String(item.min) : item.min + '–' + item.max;
  const trained = key => mechanics.skillIndex.get(key)?.name || 'Pendente';
  const label = item => item ? item.name + ' · ' + item.power : 'Sem origem de catálogo';
  const options = [['','A definir'], ...mechanics.skills.map(s => [s.key,s.name])];

  function classChoices(host, job, attrs, raw) {
    if (!raw?.originId || raw.manualOnly) return '';
    const plan = mechanics.skillAllowance(job,attrs.INT,raw);
    const pairs = job.trim().toLowerCase() === 'combatente' ? origins.classOptions.map((keys,i) =>
      host.select('classPick'+i, i ? 'Resistência da classe' : 'Combate da classe',keys.map(key=>[key,trained(key)]),plan.mandatory[i])).join('') : '';
    return pairs + plan.collisions.map((key,i) => host.select('swap'+i, 'Substituir ' + trained(key) + ' da classe',
      options.filter(([k])=> !k || (!plan.mandatory.includes(k) && !plan.origin.includes(k) && !plan.selected.includes(k) &&
        (!plan.swaps.includes(k) || plan.swaps[i]===k))),plan.swaps[i] || '')).join('');
  }

  function changeClassPick(plan,name,value) {
    if (name.startsWith('classPick')) {
      plan.classPicks = origins.planOptions(plan).classPicks;
      plan.classPicks[Number(name.slice(-1))] = value;
    } else if (name.startsWith('swap')) {
      plan.swaps = [...(plan.swaps || [])];
      plan.swaps[Number(name.slice(-1))] = value;
    } else return false;
    return true;
  }

  function open(host,sheet,save,creating=false) {
    const {dialog,esc,openDialog,field,select} = host;
    const before = origins.current(sheet);
    const prior = sheet.trainingPlan || {};
    const { gift, ritual } = integration.linked(sheet);
    const previous = before ? label(before) : sheet.identity.origin || 'Sem origem';
    const library = window.LimiarFichaEditor;
    let selected = before || origins.entries[0], compare = '', state, catalog, pending, roll;
    openDialog('Biblioteca de origens',`<section class="origin-book">
      <header class="origin-search"><label class="field"><span>Buscar origem</span>
        <input autofocus type="search" class="text-input" maxlength="100" placeholder="Nome, perícia ou poder"></label>
        ${select('compare','Comparar com',[['','Sem comparação'],...origins.entries.map(e=>[e.id,e.name])],'')}
        <button type="button" data-draw class="button outline-accent">Sortear 2d20</button>
      </header>
      <p role="status"></p>
      <div class="origin-layout"><div class="origin-list" role="group" aria-label="26 origens"></div>
      <form><div class="origin-page"></div><p class="form-error" role="alert"></p>
      <div class="form-actions">${before ? '<button type="button" class="button" data-remove>Retirar origem</button>' : ''}
        <button class="button primary" type="submit">Confirmar origem</button></div></form></div>
    </section>`,() => {
      if (pending) throw new Error('Aguarde o carregamento.');
      const invalid = errorText();
      if (invalid) throw new Error(invalid);
      save({...state,origin:[...state.origin]},catalog);
      dialog.close();
    });
    const root = dialog.querySelector('.origin-book');
    const list = root.querySelector('.origin-list'), page = root.querySelector('.origin-page');
    const search = root.querySelector('input'), status = root.querySelector('[role=status]');
    const warn = root.querySelector('.form-error');
    const apply = root.querySelector('[type=submit]');
    const remove = root.querySelector('[data-remove]');
    const selectedSkills = prior.selected || [];
    const job = sheet.identity.class;
    const attrs = {...sheet.attributes,INT:rules.trainingIntellect(sheet)};
    function errorText() {
      if (state.originId === 'cultista-arrependido' && !gift && !state.giftKey) return 'Escolha um poder paranormal elegível.';
      if (state.originId === 'operario' && state.gear && (!state.approved || !state.profession)) return 'Informe o ofício e o aval do mestre.';
      if (state.originId === 'amnesico' && new Set(state.origin).size !== state.origin.length) return 'Escolha perícias diferentes.';
      return '';
    }
    function details(entry) {
      return `<article class="origin-detail"><div class="origin-range">2d20 · ${range(entry)}</div>
        <h3>${esc(entry.name)}</h3><p class="origin-skills-text">${esc(entry.training)}</p>
        <h4>${esc(entry.power)}</h4><small>${esc(entry.usage)}</small><p>${esc(entry.description)}</p>
        <details><summary>Exemplo na ficha</summary><p>${esc(entry.example)}</p></details></article>`;
    }
    function powerChoice() {
      if (gift) return `<p>Poder escolhido · ${esc(gift.name)}</p>`;
      if (!catalog) return '<p>Carregando poderes elegíveis…</p>';
      const { model,book } = catalog;
      const powers = model.entries.filter(p=>p.category==='paranormal').filter(p=>{
        const check = model.inspect(p,sheet,book);
        if (!check.errors.length && !check.existing) return true;
        return check.options?.some(([value])=>{
          const option = model.inspect(p,sheet,book,value);
          return !option.errors.length && !option.existing;
        });
      });
      const power = powers.find(p=>p.key===state.giftKey);
      if (!power) state.giftKey = '';
      const picker = select('giftKey','Poder paranormal',[['','Escolha um poder'],...powers.map(p=>[p.key,p.name])],state.giftKey);
      if (!power) return picker;
      const choices = model.inspect(power,sheet,book).options?.filter(([value])=>{
        const plan = model.inspect(power,sheet,book,value);
        return !plan.existing && !plan.errors.length;
      });
      if (choices && !choices.some(([k])=>k===state.giftChoice)) state.giftChoice = choices[0]?.[0] || '';
      return picker + (choices ? select('giftChoice',power.key==='aprender-ritual'?'Ritual':'Elemento',choices,state.giftChoice):'') +
        `<small>${esc(power.description)}</small>`;
    }
    function configure() {
      const id = state.originId;
      let body = '';
      if (id === 'amnesico') body += '<p>O mestre escolhe duas perícias distintas. Pode deixar as escolhas pendentes.</p>' +
        [0,1].map(i=>select('amnesia'+i,`Perícia ${i+1} do mestre`,options,state.origin[i] || '')).join('');
      const plan = {...state,selected:selectedSkills};
      const dist = mechanics.skillAllowance(job,attrs.INT,plan);
      state.swaps = dist.swaps;
      body += classChoices(host,job,attrs,plan);
      if (dist.collisions.length) body += '<small>O treino repetido vale +5. A substituição é separada das escolhas livres.</small>';
      if (id === 'cultista-arrependido') body += powerChoice();
      if (['engenheiro','operario','criminoso'].includes(id)) {
        const worker = id==='operario', crime = id==='criminoso';
        const records = worker ? sheet.attacks : crime ? [...sheet.inventory,...sheet.attacks] : sheet.inventory;
        body += field('profession',crime?'Procedência do item':'Profissão',state.profession) +
          select('gear',worker?'Arma de trabalho':crime?'Reservar para a próxima missão':'Item favorito',
            [['','Escolher depois'],...records.map(e=>[e.id,e.name])],state.gear);
        if (worker) body += `<label class="checkline"><input type="checkbox" name="approved" ${state.approved?'checked':''}>O mestre aprovou esta arma simples ou tática para o ofício.</label>`;
        if (!records.length) body += '<small>Após cadastrar o equipamento, volte à origem para fazer a escolha.</small>';
      }
      const san = origins.sanity({...sheet,trainingPlan:plan});
      if (san && ['cultista-arrependido','vitima'].includes(id)) body += `<p>SAN inicial ${san.initial} · máxima ${san.max}${san.bonus?' · +'+san.bonus+' da origem':''}</p>`;
      const leaving = before && before.id !== id ? [before.power,gift?.name,ritual?.name].filter(Boolean).join(' · ') : '';
      const note = leaving ? `<b>Saem</b> ${esc(before.name)} · ${esc(leaving)} · ${esc((prior.origin||[]).map(trained).join(', '))}<br>` :
        `<b>Atual</b> ${esc(previous)}<br>`;
      const unit = sheet.pointsLabel === 'PE' ? 'PE' : 'PD';
      const local = sheet.combat?.originUse?.conversion;
      return `<div class="origin-config">${body}
        <p class="origin-change">${note}<b>Após confirmar</b> ${esc(label(selected))} · ${esc(state.origin.map(trained).join(', ') || 'Treinos pendentes')}</p>
        <small>Custos em PE usam a reserva de ${unit} da ficha. SAN é separada. ${esc(local || 'Sem conversão automática de SAN.')} NEX 99% conta como a etapa 20.</small></div>`;
    }
    function show() {
      warn.textContent = '';
      apply.disabled = !!pending;
      for (const button of list.children) button.setAttribute('aria-pressed',String(button.dataset.origin === selected.id));
      const other = origins.get(compare);
      const both = other && other !== selected;
      const scroll = page.scrollTop;
      page.innerHTML = `<div class="origin-compare ${both?'pair':''}">${details(selected)}${both?details(other):''}</div>${configure()}`;
      page.scrollTop = scroll;
    }
    function choose(entry) {
      selected = entry;
      const same = entry===before;
      state = { ...origins.planOptions({ ...(same ? prior : {}), originId:entry.id, classPicks:prior.classPicks, manualOnly:!prior.selected || prior.manualOnly }),
        origin:entry.skills.length ? [...entry.skills] : same ? [...prior.origin] : [], swaps:same ? prior.swaps || [] : [],
        giftKey:same ? prior.giftKey || '' : '', giftChoice:same ? prior.giftChoice || '' : '' };
      if (entry.id === 'cultista-arrependido' && !catalog && !gift && !pending) {
        pending = library.powerLibrary().then(result=>{catalog=result;}).catch(error=>{warn.textContent=error.message;}).finally(()=>{
          pending=null;
          if (root.isConnected && catalog) show();
          else if (root.isConnected) apply.disabled=false;
        });
      }
      show();
      page.scrollTop=0;
    }
    function listEntries() {
      const query = fold(search.value);
      const found = origins.entries.filter(e=>fold([e.name,e.power,e.training,e.description,e.usage].join(' ')).includes(query));
      status.textContent = roll || (found.length ? `${found.length} de 26 origens · Livro básico 1.3` : 'Nenhuma origem encontrada.');
      list.innerHTML = found.map(e=>`<button type="button" data-origin="${e.id}" aria-pressed="${e===selected}">
        <span><b>${esc(e.name)}</b><small>${esc(e.power)}</small></span><span>${range(e)}</span></button>`).join('');
      if (found.length && !found.includes(selected)) choose(found[0]);
      if (!found.length) { page.hidden=true; apply.disabled=true; }
      else { page.hidden=false; apply.disabled=!!pending; }
    }
    search.addEventListener('input',()=>{roll='';listEntries();});
    list.addEventListener('click',event=>{
      const target = event.target.closest('[data-origin]');
      if (target && target.dataset.origin !== selected.id) { roll=''; choose(origins.get(target.dataset.origin)); listEntries(); }
    });
    root.querySelector('[data-draw]').onclick=()=>{
      const {dice,total,entry}=origins.draw();
      roll=`${dice[0]} + ${dice[1]} = ${total} · ${entry.name}`;
      search.value='';choose(entry);listEntries();
      list.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
    };
    root.querySelector('[name=compare]').onchange=e=>{ compare=e.target.value; show(); page.scrollTop=0; };
    page.addEventListener('input',e=>{ if(e.target.name==='profession') state.profession=e.target.value.trim(); });
    page.addEventListener('change',e=>{
      const {name,value,checked}=e.target;
      if (name==='approved') {state.approved=checked;return;}
      if (name==='profession') return;
      if (name.startsWith('amnesia')) state.origin=[...page.querySelectorAll('[name^=amnesia]')].map(n=>n.value).filter(Boolean);
      else if (['giftKey','giftChoice','gear'].includes(name)) {
        if (name==='gear') state.approved=false;
        state[name]=value;
      }
      else if (!changeClassPick(state,name,value)) return;
      show();page.querySelector(`[name="${name}"]`)?.focus({preventScroll:true});
    });
    if (remove) remove.onclick=()=>{
      if (remove.dataset.confirm !== 'yes') {
        remove.textContent='Confirmar retirada'; remove.dataset.confirm='yes';
        warn.textContent='Serão retirados os treinos da origem e ' + [before.power,gift?.name,ritual?.name].filter(Boolean).join(', ') + '.';
        return;
      }
      try { save(null);dialog.close(); } catch(error) {warn.textContent=error.message;}
    };
    choose(selected);listEntries();
    list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }

  function actions(host) {
    const { agent, dialog, esc, field, select, openForm, openDialog, button, recordRoll, change, roll, pointsLabel } = host;
    const use = (sheet, action, data = {}) => {
      if (sheet !== agent()) throw new Error('Abra a ficha atual.');
      const entry = origins.current(sheet);
      change({ kind:'combat',op:'origin',originId:entry.id,name:entry.power,action,...data },true);
    };
    const testOrigins = new Set(['academico','atleta','executivo','investigador','religioso','servidor-publico','ti','trabalhador-rural','trambiqueiro','artista']);
    function ask(key, attribute, label, normal) {
      const s = agent();
      const option = origins.offer(s,key,attribute);
      if (!option) return normal();
      const skill = mechanics.skillIndex.get(option.replace || key);
      const attr = option.replace ? skill.attr : attribute;
      const unit = pointsLabel();
      const locked = skill && host.locked(skill);
      const unavailable = locked || option.cost > rules.combatBudget(s);
      const original = mechanics.skillIndex.get(key);
      const action = option.replace ? label + ' → ' + skill.name : label;
      const context = option.context;
      const cost = option.cost ? `${option.cost} ${unit} · ${rules.combatBudget(s)} disponíveis neste turno` : 'Sem custo';
      const assist = option.key === 'servidor-publico';
      let consumed = false;
      openDialog(option.name,`<form><p><strong>${esc(action)} · ${esc(attr)}</strong>${option.bonus ? ' · +5' : ''}</p>
        <p>${esc(cost)}${s.combat.originUse.conversion ? ' · '+esc(s.combat.originUse.conversion) : ''}</p>
        ${assist ? field('aid','Bônus de ajuda antes do poder',2,'number',{min:0,max:999,required:true}) : ''}
        <label class="checkline"><input type="checkbox" required name="confirmed">${esc(context)}</label>
        <p class="form-error" role="alert">${locked ? 'A perícia exige treino.' : unavailable ? 'Saldo ou limite insuficiente.' : ''}</p>
        <div class="form-actions">${!original || !host.locked(original) ? '<button type="button" class="button" data-ordinary>Rolar sem o poder</button>' : ''}
        <button class="button primary" type="submit" ${unavailable?'disabled':''}>Usar e rolar</button></div></form>`,values=>{
        if (consumed) return;
        if (s !== agent() || !values.confirmed || (skill && host.locked(skill))) throw new Error('Confirme os requisitos do teste.');
        const calc = skill && motor.skill(s,skill.key,attr);
        use(s,'test',{ skill:key,attribute,confirmed:true });
        consumed=true; dialog.close();
        const extra = assist ? ` · ajuda +${Number(values.aid)+2}` : '';
        roll(action + ' · ' + option.name + extra,{attribute:attr,bonus:(calc?.total || 0) + option.bonus,finalBonus:!!skill,training:calc?.training});
      });
      const ordinary=dialog.querySelector('[data-ordinary]');
      if (ordinary) ordinary.onclick=()=>{dialog.close();normal();};
    }

    function panel() {
      const s=agent(), entry=origins.current(s);
      if (!entry) return host.edit();
      const {originUse:state,scene,turn} = s.combat;
      const id=entry.id, plan=s.trainingPlan;
      const san=origins.sanity(s);
      const currentItem=[...s.inventory,...s.attacks].find(i=>i.id===plan.gear);
      const reserve=[...s.inventory,...s.attacks].find(i=>i.id===state.reserved);
      const controls=[], lines=[];
      const control=(name,action)=>controls.push(button(name,'origin-special',action));
      if (testOrigins.has(id)) control('Teste de perícia','skill');
      if (id==='amnesico') {
        lines.push(`${plan.origin.length}/2 perícias escolhidas pelo mestre · ${state.temporary} ${pointsLabel()} temporários`);
        if (state.attempted) lines.push('Tentativa realizada nesta sessão.');
        else control('Reconhecer · INT contra DT 10','memory');
        control('Nova sessão','session');
      }
      if (id==='artista') {
        if (state.person) lines.push(state.work+' · '+state.person);
        else control('Registrar reconhecimento','art');
        control('Nova missão','mission');
      }
      if (id==='investigador' && scene.clue || id==='trambiqueiro' && scene.impostor) lines.push('Poder já usado nesta cena.');
      if (id==='mercenario') {
        if (turn===1 && !scene.moved && host.myTurn()) control('Movimento adicional · 2 '+pointsLabel(),'movement');
        else lines.push(scene.moved?'Movimento adicional concedido.':'Disponível apenas no seu primeiro turno.');
      }
      if (id==='agente-de-saude') control('Calcular cura','heal');
      if (id==='religioso') control('Recuperar SAN após sucesso','calm');
      if (id==='chef') {
        if (state.meal) lines.push('Última refeição · '+state.meal);
        control('Preparar refeição','meal');
      }
      if (plan.profession) lines.push(plan.profession);
      if (currentItem) lines.push(currentItem.name + (plan.approved?' · Proficiência aprovada':''));
      if (id==='criminoso') {
        if (reserve) lines.push('Fora da cota nesta missão · '+reserve.name);
        control('Nova missão','mission');
      }
      if (id==='desgarrado') lines.push(`Calejado · +${origins.steps(s.progress.nex)} PV máximos`);
      if (id==='universitario') lines.push(`Dedicação · +${Math.ceil(origins.steps(s.progress.nex)/2)} ${pointsLabel()} máximos · +1 por turno · DT preservada`);
      if (id==='policial') lines.push('Patrulha · +2 na Defesa');
      if (id==='teorico-da-conspiracao') lines.push(`Resistência mental · ${motor.attribute(s,'INT').total}`);
      const note=s.pointsLabel==='PE' ? 'Custos pagos em PE.' : 'Custos de PE usam a reserva de PD desta ficha. SAN não é convertida automaticamente.';
      openDialog(entry.power,`<form><div class="origin-detail"><small>${esc(entry.name)} · ${esc(entry.usage)}</small>
        <p>${esc(entry.description)}</p>${lines.map(line=>`<p><b>${esc(line)}</b></p>`).join('')}
        <small>${esc(note)} ${esc(state.conversion)}</small></div>
        <div class="origin-tools">${controls.join('')}${button('Configurar origem','origin-library','','book')}</div>
        <details class="origin-brief"><summary>Sanidade e regras da mesa${san ? ' · '+san.current+'/'+san.max+' SAN':''}</summary>
          ${san ? `<p>SAN inicial ${san.initial} · máxima ${san.max}${san.bonus ? ' · Cicatrizes Psicológicas +'+san.bonus : ''}. NEX 99% equivale à etapa 20.</p>`+
            field('sanity','SAN atual',san.current,'number',{min:0,max:san.max,required:true}) : ''}
          ${field('conversion','Regra de conversão informada pelo mestre',state.conversion)}
          ${field('adaptation','Adaptação da mesa',state.adaptation)}
          <button type="submit" class="button primary">Salvar ajustes</button>
        </details><p role="alert" class="form-error"></p></form>`,values=>{
          use(s,'notes',{conversion:values.conversion,adaptation:values.adaptation,...(san ? {sanity:Number(values.sanity)} : {})});
          dialog.close();
        });
    }

    function special(action) {
      const s=agent(), entry=origins.current(s);
      if (!entry) return;
      const id=entry.id;
      if (action==='skill') {
        openDialog('Teste de perícia',`<form>${select('skill','Perícia',mechanics.skills.map(k=>[k.key,k.name]),'investigacao')}
          ${select('attribute','Atributo efetivo',[['','Padrão da perícia'],...Object.entries(mechanics.attributes)],'')}
          <p class="form-error" role="alert"></p><button type="submit" class="button primary">Conferir teste</button></form>`,values=>{
            const skill=mechanics.skillIndex.get(values.skill);
            const attr=values.attribute || skill.attr;
            if (!origins.offer(s,skill.key,attr)) throw new Error('Este teste não se qualifica ou o poder já foi usado.');
            ask(skill.key,attr,skill.name,()=>roll(skill.name,{attribute:attr,bonus:motor.skill(s,skill.key,attr).total,finalBonus:true}));
          });
        return;
      }
      if (action==='art') return openForm(entry.power,field('work','Obra','','text',{required:true})+field('person','Quem reconheceu a obra','','text',{required:true}),
        values=>use(s,'art',values),'Confirmar reconhecimento');
      if (action==='meal') return openForm(entry.power,field('participants','Participantes que escolheram Alimentar-se','','text',{required:true})+
        field('first','Primeiro benefício','','text',{required:true})+field('second','Segundo benefício (pode repetir)','','text',{required:true}),
        values=>use(s,'meal',{meal:[values.participants,values.first,values.second].join(' · ')}),'Registrar refeição');
      if (action==='session' || action==='mission') return host.confirm(action==='session'?'Iniciar nova sessão?':'Iniciar nova missão?',
        action==='session'?'Renova Vislumbres do Passado e encerra seus pontos temporários.':
          id==='criminoso'?'O item reservado fica fora da cota nesta missão. O peso não muda.':'Encerra o reconhecimento anterior e renova Magnum Opus.',()=>use(s,action));
      if (action==='movement') return host.confirm(entry.power,'Gastar 2 '+pointsLabel()+' para receber uma ação de movimento neste turno?',()=>{
        if (!host.myTurn()) throw new Error('Aguarde seu turno.');
        use(s,'movement');
      });
      if (action==='memory' && id==='amnesico') return host.confirm(entry.power,'Usar a tentativa da sessão? O teste de INT tem DT 10. A tentativa conta mesmo em caso de falha.',()=>{
        const test=rules.rollSheetCheck(s,'INT');
        const reward=test.total>=10 ? rules.rollFormula('1d4') : null;
        use(s,'memory',{reward:reward?.total || 0});
        recordRoll(entry.power + (reward?' · sucesso':' · falha'),{...test,dt:10});
        if (reward) recordRoll('Pontos temporários',reward);
      });
      if (action==='heal' || action==='calm') {
        const calm=action==='calm', resource=calm?'SAN':'PV';
        const attr=motor.attribute(s,calm?'PRE':'INT').total;
        openForm(entry.power,field('target','Destinatário','','text',{required:true})+
          (calm ? '<label class="checkline"><input type="checkbox" required>Confirmei o sucesso ao acalmar</label>' : field('base','Cura total antes do bônus',1,'number',{min:0,max:999,required:true}))+
          field('current',resource+' atuais',0,'number',{min:0,max:999,required:true})+field('maximum',resource+' máximos',1,'number',{min:1,max:999,required:true}),
          values=>{
            const current=Number(values.current), max=Number(values.maximum);
            if (current>max) throw new Error('O valor atual supera o máximo.');
            const result=calm?rules.rollFormula('1d6+'+attr):{total:Number(values.base)+attr,formula:values.base+' + '+attr,detail:'Cura + INT'};
            const recovered=Math.min(max-current,result.total);
            recordRoll(`${entry.power} · ${values.target} · ${current} → ${current+recovered} ${resource}`,
              {...result,total:recovered,detail:result.detail + (recovered<result.total?' · limitado pelo máximo':'')});
          },'Calcular recuperação');
      }
    }
    return {ask,panel,special};
  }
  window.LimiarOrigensUI = {open,classChoices,changeClassPick,actions};
})();
