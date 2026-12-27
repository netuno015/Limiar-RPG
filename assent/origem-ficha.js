(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const rules = node ? require('./regras.js') : window.LimiarRules;
  const { origins, mechanics, motor, rituals } = rules;

  function planFor(sheet, settings) {
    const entry = origins.get(settings?.originId);
    if (!entry) throw new Error('Escolha uma origem da biblioteca.');
    const previous = sheet.trainingPlan;
    const plan = { ...origins.planOptions({ ...origins.classPicks(previous), ...settings }),
      selected: [...(previous?.selected || [])],
      origin: entry.skills.length ? entry.skills : settings.origin || [],
      manualOnly: !previous || !!previous.manualOnly,
    };
    const job = sheet.identity.class, intellect = rules.trainingIntellect(sheet);
    plan.swaps = settings.swaps ?? mechanics.retainSwaps(job,intellect,previous,plan);
    // Só substitua escolhas livres cobertas pela nova origem e confirmadas pelo jogador.
    const { automatic } = mechanics.skillAllowance(job,intellect,plan);
    plan.selected = plan.selected.map(key => {
      const replacement = settings.replacements?.[key];
      if (!replacement) return key;
      if (!automatic.includes(key) || automatic.includes(replacement) || !mechanics.skillIndex.has(replacement))
        throw new Error('Confira a substituição da perícia de livre escolha.');
      return replacement;
    });
    return mechanics.validateTrainingPlan(plan,job,intellect);
  }

  function linked(sheet) {
    const plan = sheet.trainingPlan;
    const entry = origins.current(sheet);
    const grant = entry && sheet.abilities.find(a => a.id === plan.grantId && a.category === 'origin');
    const gift = entry?.id === 'cultista-arrependido' && sheet.abilities.find(a => a.id === plan.giftId && a.category === 'paranormal');
    const ritual = gift?.power?.key === 'aprender-ritual' && sheet.rituals.find(r => r.id === plan.ritualId);
    return { grant, gift, ritual };
  }

  function cultistPower(sheet, settings, library, makeId) {
    const {model,book} = library || {};
    const power = model?.entries.find(e => e.category === 'paranormal' && e.key === settings.giftKey);
    if (!power) throw new Error('Escolha o poder paranormal do Cultista Arrependido.');
    const result = model.learn(power,sheet,book,settings.giftChoice,false,makeId);
    if (result.replace) throw new Error('Selecione um poder paranormal novo.');
    return result;
  }

  function apply(sheet, settings, makeId, library, creating = false) {
    const old = origins.current(sheet);
    const copy = structuredClone(sheet);
    const before = rules.resourceValues(sheet);
    const { grant, gift, ritual } = linked(copy);
    const remove = !settings || settings.originId !== old?.id;
    const plan = settings ? planFor(sheet,settings) : null;
    const entry = origins.get(plan?.originId);
    if (remove && old) {
      copy.abilities = copy.abilities.filter(item => item !== grant && item !== gift);
      if (ritual) copy.rituals = copy.rituals.filter(item => item !== ritual);
      for (const item of [grant,gift]) if (item) delete copy.combat.activations[item.id];
    }
    if (entry) {
      const label = entry.usage;
      const ability = !remove && grant ? grant : motor.ability({ id:makeId(), name:entry.power, category:'origin',
        mode:'passive', execution:label, effects:[], description:rituals.fromPlain(entry.description),
        notes:rituals.fromPlain(entry.example) },rituals.rich,rituals.fromPlain);
      if (!copy.abilities.includes(ability)) copy.abilities.push(ability);
      plan.grantId = ability.id;
      plan.giftId = !remove && gift ? gift.id : '';
      plan.ritualId = !remove && ritual ? ritual.id : '';
      if (plan.gear) {
        const items = entry.id === 'operario' ? copy.attacks : entry.id === 'criminoso' ? [...copy.inventory,...copy.attacks] : copy.inventory;
        if (!items.some(i => i.id === plan.gear)) throw new Error('O equipamento selecionado não existe mais.');
        if (entry.id === 'operario' && (!plan.profession || !plan.approved)) throw new Error('Informe o ofício e confirme o aval do mestre para a arma.');
      }
      if (entry.id === 'criminoso' && plan.gear !== sheet.trainingPlan?.gear) copy.combat.originUse.lastReservation = '';
      copy.identity.origin = entry.name;
      copy.trainingPlan = plan;
      if (entry.id === 'cultista-arrependido' && !plan.giftId) {
        const result = cultistPower(copy,settings,library,makeId);
        copy.abilities.push(result.item);
        plan.giftId = result.item.id;
        if (result.ritual) {
          copy.rituals.push(result.ritual);
          plan.ritualId = result.ritual.id;
        }
      }
    } else {
      copy.identity.origin = '';
      copy.trainingPlan = sheet.trainingPlan?.manualOnly ? null :
        { ...origins.classPicks(sheet.trainingPlan), selected:sheet.trainingPlan?.selected || [], origin:[] };
    }
    if (copy.abilities.length > 200) throw new Error('Libere espaço na lista de habilidades.');
    // Refaça os valores com o treinamento independente, nunca a partir dos +5 já concedidos.
    const base = Object.fromEntries(Object.entries(sheet.skills).map(([key,skill]) => {
      const training = sheet.trainingPlan ? skill.manualTraining ?? skill.training : skill.training;
      const record = {...skill,training,manualTraining:training,sources:[]};
      if (!copy.trainingPlan) delete record.manualTraining;
      return [key,record];
    }));
    const core = rules.normalizeResourceSheet(copy);
    const next = rules.resourceValues(core);
    for (const key of ['hp','determination']) {
      const missing = before[key].max - before[key].current;
      core.resources[key].current = creating ? next[key].max :
        Math.max(0,Math.min(next[key].max,next[key].max - missing, before[key].current === 0 && key === 'hp' ? 0 : next[key].max));
    }
    // O ganho de máximo não deve disparar uma regeneração entre o cálculo e o ajuste dos PV.
    core.combat = { ...structuredClone(copy.combat), woundReference:core.combat.woundReference };
    rules.powers.reconcile(core);
    return { identity:copy.identity, abilities:copy.abilities, rituals:copy.rituals, trainingPlan:core.trainingPlan,
      skills:mechanics.skillTraining(base,core.identity.class,rules.trainingIntellect(core),core.trainingPlan),
      effectSources:core.effectSources, resources:core.resources, combat:core.combat };
  }

  const api = { planFor, linked, apply, cultistPower };
  if (node) module.exports = api;
  else window.LimiarOrigemFicha = api;
})();
