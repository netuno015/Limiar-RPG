(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const motor = node ? require('./motor.js') : window.LimiarMotor;
  const { power } = motor;
  const rounds = ['resisted', 'extra', 'surged'];
  const flags = [...rounds, 'escaped', 'regenerating', 'regenerated', 'surgeUsed', 'clue', 'impostor', 'moved'];
  const normalize = raw => ({
    ...Object.fromEntries(flags.filter(key => raw?.[key] === true).map(key => [key, true])),
    temporary: Number.isInteger(raw?.temporary) ? Math.max(0, Math.min(999, raw.temporary)) : 0,
  });

  function limit(sheet, ritual = false) {
    const death = power(sheet, 'encarar-a-morte');
    const extra = death ? (death.enhanced ? 3 : 1) : 0;
    const presence = ritual && power(sheet, 'presenca-poderosa') ? motor.attribute(sheet, 'PRE').total : 0;
    return Math.min(999, sheet.progress.pd + extra + presence + (sheet.trainingPlan?.originId === 'universitario' ? 1 : 0));
  }
  function remaining(sheet) {
    return (power(sheet, 'potencial-reaproveitado') ? sheet.combat.scene?.temporary || 0 : 0) +
      (sheet.trainingPlan?.originId === 'amnesico' ? sheet.combat.originUse?.temporary || 0 : 0);
  }
  const injured = sheet => sheet.resources.hp.current > 0 && sheet.resources.hp.current * 2 <= sheet.combat.woundReference;

  function reconcile(sheet) {
    const state = sheet.combat, scene = state.scene;
    if (!power(sheet, 'potencial-reaproveitado')) scene.temporary = 0;
    if (!injured(sheet) || !power(sheet, 'sangue-fervente')) delete state.ferver;
    if (!injured(sheet) || !power(sheet, 'sangue-vivo')) delete scene.regenerating;
    else if (!scene.regenerated) {
      scene.regenerating = true;
      scene.regenerated = true;
    }
  }
  function start(sheet) {
    sheet.combat.scene = normalize();
    for (const item of sheet.effectSources.abilities) {
      if (item.power) delete sheet.combat.activations[item.id];
    }
    reconcile(sheet);
  }
  function advance(sheet) {
    const scene = sheet.combat.scene;
    for (const key of rounds) delete scene[key];
    const blood = power(sheet, 'sangue-vivo');
    if (!blood || !scene.regenerating || !injured(sheet)) return false;
    const amount = Math.min(blood.enhanced ? 5 : 2, Math.floor(sheet.combat.woundReference / 2) - sheet.resources.hp.current);
    if (amount <= 0) return false;
    sheet.resources.hp.current += amount;
    return true;
  }
  function fatalDamage(sheet, amount, massive) {
    const escape = power(sheet, 'escapar-da-morte');
    const scene = sheet.combat.scene;
    const hp = sheet.resources.hp.current;
    if (!escape || scene.escaped || hp <= 0 || amount < hp || (massive && !escape.enhanced)) return amount;
    scene.escaped = true;
    return escape.enhanced && !massive ? 0 : hp - 1;
  }
  function activate(sheet, source) {
    const scene = sheet.combat.scene;
    if (source.power?.key === 'surto-temporal') {
      if (scene.surged || (!source.power.enhanced && scene.surgeUsed)) throw new Error('Surto Temporal já usado neste turno ou cena.');
      scene.surged = scene.surgeUsed = true;
    }
  }
  function additional(sheet, command, spend) {
    const scene = sheet.combat.scene;
    if (command.op === 'blood-attribute') {
      if (!power(sheet, 'sangue-fervente') || !injured(sheet) || !['AGI','FOR'].includes(command.attribute)) throw new Error('Sangue Fervente indisponível.');
      sheet.combat.ferver = command.attribute;
      return ['combat'];
    }
    if (command.op === 'resistance-success') {
      const reuse = power(sheet, 'potencial-reaproveitado');
      if (!reuse || scene.resisted || !['fortitude','reflexos','vontade'].includes(command.skill)) throw new Error('Benefício indisponível ou já aplicado nesta rodada.');
      scene.temporary = Math.min(999, scene.temporary + (reuse.enhanced ? 3 : 2));
      scene.resisted = true;
      return ['combat'];
    }
    if (command.op === 'blood-extra') {
      const source = sheet.effectSources.abilities.find(a => a.power?.key === 'arma-de-sangue');
      if (!source || scene.extra || (!source.power.enhanced && !sheet.combat.activations[source.id]?.length))
        throw new Error('Arma de Sangue indisponível ou ataque adicional já utilizado neste turno.');
      spend(1);
      scene.extra = true;
      return ['combat','determination'];
    }
  }

  function protection(sheet) {
    const profile = structuredClone(sheet.damageProfile || {});
    for (const type of ['sangue','morte','energia','conhecimento','mental','medo']) {
      const resistance = power(sheet, 'resistir-a-elemento', type);
      const value = resistance?.enhanced ? 20 : resistance || power(sheet,'inabalavel') ? 10 : 0;
      if (value) profile[type] = { ...profile[type], resistance: Math.max(value, profile[type]?.resistance || 0) };
    }
    if (sheet.trainingPlan?.originId === 'teorico-da-conspiracao')
      profile.mental = { ...profile.mental, resistance: Math.max(profile.mental?.resistance || 0, motor.attribute(sheet,'INT').total) };
    return profile;
  }
  function anatomy(sheet, die) {
    const anatomy = power(sheet, 'anatomia-insana');
    return !!anatomy && (anatomy.enhanced || die === 2 || die === 4);
  }
  const api = { normalize, limit, remaining, injured, reconcile, start, advance, fatalDamage, activate, additional, protection, anatomy };
  if (node) module.exports = api;
  else window.LimiarPoderCombate = api;
})();
