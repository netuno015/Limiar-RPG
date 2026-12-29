'use strict';

const rules = require('./assent/regras.js');
const creatures = require('./assent/ameacas.js');

const emptyEncounter = () => ({ status: 'setup', round: 0, activeId: null, participants: [] });

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label} precisa estar entre ${min} e ${max}.`);
  return value;
}

function encounterStep(current, command, { getSheet, newId, random = Math.random, damageRules }) {
  const state = structuredClone(current);
  const { op, id } = command;
  const selected = state.participants.find((entry) => entry.id === id);
  let message;
  let startTurn;
  let sheetAction;
  let result;

  const setup = () => { if (state.status !== 'setup') throw new Error('Esta operação precisa ser feita antes de iniciar o encontro.'); };
  const roll = (entry) => {
    if (entry.model) {
      const phase = entry.model.phases[entry.phase];
      const skill = entry.model.skills.find((item) => item.key === 'iniciativa');
      entry.agility = creatures.attribute(entry.model, 'AGI', phase);
      entry.initiative = creatures.rollSkill(entry.model, skill, phase, random).total;
      return;
    }
    const sheet = entry.kind === 'agent' ? getSheet(entry.id) : null;
    entry.agility = sheet ? rules.motor.attribute(sheet, 'AGI').total : entry.agility;
    entry.bonus = sheet ? rules.motor.calculate(sheet.combat.initiativeBonus, rules.motor.activeEffects(sheet), 'skill', 'iniciativa').total : entry.bonus;
    entry.initiative = (sheet ? rules.rollSheetCheck(sheet, 'AGI', entry.bonus, 0, random) : rules.rollCheck(entry.agility, entry.bonus, 0, random)).total;
  };
  const append = (entry) => {
    if (state.participants.length >= 40) throw new Error('O encontro comporta até 40 participantes.');
    state.participants.push(entry);
  };

  const requireCreature = () => {
    if (!selected?.model || state.status === 'finished') throw new Error('Selecione uma criatura deste encontro.');
    return selected;
  };
  function creatureHealth(entry, instruction, detail) {
    const before = { ...entry.hp };
    const phase = entry.phase;
    entry.hp = creatures.healthChange(entry.hp, instruction);
    if (entry.model.autoPhase) entry.phase = creatures.phaseFor(entry.model, entry.hp, entry.phase);
    entry.history = [...entry.history, { op: instruction.op, before, phase, after: { ...entry.hp }, round: state.round, ...(detail ? { detail } : {}) }].slice(-30);
    message = `${entry.name} · Vida ${before.current} → ${entry.hp.current}`;
    if (phase !== entry.phase) message += ` · ${entry.model.phases[entry.phase].name}`;
    if (detail) result = detail;
  }

  switch (op) {
    case 'add-creature': {
      if (state.status === 'finished') throw new Error('Prepare um novo encontro antes de adicionar criaturas.');
      const model = { ...creatures.normalize(command.model), id: command.model.id, mediaId: command.model.mediaId };
      const quantity = integer(command.quantity, 1, 10, 'Quantidade');
      for (let i = 0; i < quantity; i++) {
        const similar = state.participants.filter((entry) => entry.model?.id === model.id).length;
        const entry = { id: newId(), kind: 'npc', name: similar || quantity > 1 ? `${model.name} ${String(similar + 1).padStart(2, '0')}` : model.name,
          model, hp: { ...model.hp }, energy: model.energy, initiative: null, agility: creatures.attribute(model, 'AGI'), bonus: 0, conditions: [], effects: [], history: [], uses: {}, phase: model.autoPhase ? creatures.phaseFor(model, model.hp) : -1 };
        if (state.status === 'active') roll(entry);
        append(entry);
      }
      message = `${quantity} × ${model.name} entrou no encontro`;
      break;
    }
    case 'creature-health': {
      const entry = requireCreature();
      const instruction = command.health || {};
      const detail = instruction.op === 'damage' ? creatures.adjustDamage(instruction.components || [{ type: instruction.type, total: instruction.amount }], creatures.phaseProtection(entry.model, entry.model.phases[entry.phase]), damageRules, instruction.confirmed === true) : null;
      creatureHealth(entry, detail ? { ...instruction, amount: detail.total } : instruction, detail);
      break;
    }
    case 'creature-undo': {
      const entry = requireCreature();
      const last = entry.history.at(-1);
      if (!last || last.op === 'undo' || JSON.stringify(last.after) !== JSON.stringify(entry.hp)) throw new Error('A última alteração de Vida não pode ser desfeita.');
      const previous = { ...entry.hp };
      entry.hp = last.before;
      entry.phase = last.phase;
      entry.history = [...entry.history, { op: 'undo', before: previous, after: entry.hp, phase: entry.phase, round: state.round }].slice(-30);
      message = `${entry.name} · alteração de Vida desfeita`;
      break;
    }
    case 'creature-phase': {
      const entry = requireCreature();
      const phase = integer(command.phase, 0, entry.model.phases.length - 1, 'Fase');
      if (phase <= entry.phase || creatures.health(entry.hp).percent > entry.model.phases[phase].threshold) throw new Error('Esta fase já está ativa ou seu limiar ainda não foi atingido.');
      entry.phase = phase;
      message = `${entry.name} · ${entry.model.phases[phase].name}`;
      break;
    }
    case 'creature-ability': {
      const entry = requireCreature();
      const ability = entry.model.abilities.find((item) => item.key === command.key);
      if (!ability || ability.phase > entry.phase + 1 || entry.hp.current <= 0) throw new Error('Habilidade indisponível.');
      if (ability.condition && command.confirmed !== true) throw new Error('Confirme a condição de ativação.');
      const use = entry.uses[ability.key];
      if (ability.cost > entry.energy || (ability.limit && use?.count >= ability.limit) || (ability.recharge && use && state.round - use.round < ability.recharge)) throw new Error('A habilidade está em recarga ou atingiu seu limite.');
      entry.energy -= ability.cost;
      entry.uses[ability.key] = { count: (use?.count || 0) + 1, round: state.round };
      if (ability.temporaryHp) creatureHealth(entry, { op: 'temporary', amount: ability.temporaryHp });
      if (ability.defense) entry.effects = [...entry.effects.filter((item) => item.key !== ability.key), { key: ability.key, defense: ability.defense, remaining: ability.duration || null }];
      message = `${entry.name} · ${ability.name}`;
      break;
    }
    case 'creature-action': {
      const entry = requireCreature();
      const action = entry.model.actions.find((item) => item.key === command.key);
      if (!action || action.phase > entry.phase + 1 || entry.hp.current <= 0) throw new Error('Ação indisponível.');
      const phase = entry.model.phases[entry.phase];
      const test = action.test ? rules.rollFormula(action.test, random) : rules.rollCheck(action.pool ?? creatures.attribute(entry.model, action.attr, phase), action.bonus, 0, random);
      const hit = command.difficulty == null || test.total >= integer(command.difficulty, 0, 999999, 'Defesa do alvo');
      const damage = hit ? creatures.rollDamage(action.damage, random) : null;
      if (damage?.components.length && phase?.damage) {
        const first = damage.components[0];
        const newTotal = Math.max(0, first.total + phase.damage);
        damage.total += newTotal - first.total;
        first.total = newTotal;
      }
      result = { test, damage, hit, action: action.name };
      message = `${entry.name} · ${action.name} · teste ${test.total}${damage ? ` · dano ${damage.total}` : ''}`;
      break;
    }
    case 'add-agent': {
      setup();
      if (selected) throw new Error('Este agente já está no encontro.');
      const sheet = getSheet(id);
      append({ id, kind: 'agent', name: sheet.identity.name, agility: rules.motor.attribute(sheet, 'AGI').total, bonus: sheet.combat.initiativeBonus, initiative: null });
      message = `${sheet.identity.name} entrou no encontro`;
      break;
    }
    case 'add-npc': {
      setup();
      const name = typeof command.name === 'string' ? command.name.trim() : '';
      if (!name || name.length > 120) throw new Error('Informe o nome do participante.');
      const max = integer(command.hp, 1, 999999, 'Vida máxima');
      append({ id: newId(), kind: 'npc', name, agility: integer(command.agility, 0, 99, 'Agilidade'),
        bonus: integer(command.bonus, -198, 198, 'Bônus de iniciativa'), initiative: null, hp: { current: max, max }, damageProfile: rules.mechanics.damageProfile(command.damageProfile) });
      message = `${name} entrou no encontro`;
      break;
    }
    case 'remove':
      setup();
      if (!selected) throw new Error('Participante não encontrado.');
      state.participants = state.participants.filter((entry) => entry.id !== id);
      message = `${selected.name} saiu do encontro`;
      break;
    case 'initiative':
      setup();
      if (!selected) throw new Error('Participante não encontrado.');
      selected.initiative = integer(command.value, -200, 999, 'Iniciativa');
      message = `${selected.name} · iniciativa ${selected.initiative}`;
      break;
    case 'roll':
      setup();
      if (!state.participants.length) throw new Error('Adicione pelo menos um participante.');
      state.participants.forEach(roll);
      message = 'Iniciativas roladas';
      break;
    case 'start':
      setup();
      if (!state.participants.length) throw new Error('Adicione pelo menos um participante.');
      state.participants.filter((entry) => entry.initiative === null).forEach(roll);
      state.participants.sort((a, b) => b.initiative - a.initiative || b.agility - a.agility);
      state.status = 'active';
      state.round = 1;
      state.activeId = state.participants[0].id;
      startTurn = state.participants[0];
      message = `Rodada 1 · ${startTurn.name}`;
      break;
    case 'restart-turns': {
      if (state.status !== 'active' || !state.participants.length || command.confirmed !== true)
        throw new Error('Confirme o reinício dos turnos do encontro ativo.');
      state.round = 1;
      state.activeId = state.participants[0].id;
      const restart = state.participants.filter(p => p.kind === 'agent').map(p => p.id);
      return { state, restart, message: 'Turnos reiniciados · rodada 1' };
    }
    case 'advance': {
      if (state.status !== 'active') throw new Error('Inicie o encontro primeiro.');
      const nextIndex = (state.participants.findIndex((entry) => entry.id === state.activeId) + 1) % state.participants.length;
      if (!nextIndex) state.round++;
      startTurn = state.participants[nextIndex];
      state.activeId = startTurn.id;
      message = `Rodada ${state.round} · ${startTurn.name}`;
      break;
    }
    case 'damage':
    case 'heal': {
      if (state.status !== 'active' || !selected) throw new Error('Escolha um participante do encontro ativo.');
      const limit = selected.model ? creatures.max : 999999;
      const amount = integer(command.amount, 1, limit, 'Quantidade');
      const reduction = op === 'damage' ? integer(command.reduction ?? 0, 0, limit, 'Redução') : 0;
      if (selected.model) {
        creatureHealth(selected, { op, amount: op === 'damage' ? Math.max(0, amount - reduction) : amount });
        break;
      }
      const delta = op === 'damage' ? -Math.max(0, amount - reduction) : amount;
      const agent = selected.kind === 'agent' && getSheet(id);
      const hp = agent ? rules.resourceValues(agent).hp : selected.hp;
      let next = rules.boundedResource(hp.current + delta, hp.max);
      if (selected.kind === 'npc') selected.hp.current = next;
      else {
        sheetAction = { id, command: { kind: 'combat', op, amount, reduction, ...(command.massive === true ? { massive:true } : {}) } };
        next = rules.applyResourceCommand(agent, sheetAction.command).sheet.resources.hp.current;
      }
      message = `${selected.name} · Vida ${hp.current} → ${next}`;
      break;
    }
    case 'condition-add':
    case 'condition-remove': {
      if (selected?.model) {
        const entry = requireCreature();
        const effect = command.effect || {};
        const name = rules.motor.text(effect.name, 120);
        if (op === 'condition-add') {
          if (!name || entry.conditions.length >= 30) throw new Error('Informe uma condição válida.');
          if (creatures.phaseProtection(entry.model, entry.model.phases[entry.phase]).immunity.some((item) => item.condition && item.type === creatures.fold(name))) throw new Error('A criatura é imune a essa condição.');
          entry.conditions.push({ id: newId(), name, turns: effect.turns == null ? null : integer(effect.turns, 1, 999, 'Duração') });
        } else entry.conditions = entry.conditions.filter((item) => item.id !== effect.id);
        message = `${entry.name} · condição atualizada`;
        break;
      }
      if (state.status !== 'active' || selected?.kind !== 'agent') throw new Error('Selecione um agente do encontro ativo.');
      sheetAction = { id, command: { ...command.effect, kind: 'combat', op: op === 'condition-add' ? 'add-condition' : 'remove-condition' } };
      message = `${selected.name} · ${op === 'condition-add' ? 'condição aplicada' : 'condição removida'}`;
      break;
    }
    case 'finish':
      if (state.status !== 'active') throw new Error('O encontro não está ativo.');
      state.status = 'finished';
      state.activeId = null;
      message = `Encontro encerrado na rodada ${state.round}`;
      break;
    case 'reset':
      if (state.status !== 'finished') throw new Error('Encerre o encontro antes de iniciar outro.');
      return { state: emptyEncounter(), message: 'Novo encontro preparado' };
    default: throw new Error('Comando de encontro inválido.');
  }
  if (startTurn?.kind === 'agent') sheetAction = { id: startTurn.id, command: { kind: 'combat', op: state.round === 1 ? 'start-turn' : 'next-turn' } };
  if (startTurn?.model && op === 'advance') {
    startTurn.conditions = startTurn.conditions.filter((item) => item.turns !== 1).map((item) => ({ ...item, turns: item.turns === null ? null : item.turns - 1 }));
    startTurn.effects = startTurn.effects.filter((item) => item.remaining !== 1).map((item) => ({ ...item, remaining: item.remaining === null ? null : item.remaining - 1 }));
  }
  return { state, message, sheetAction, result };
}

module.exports = { emptyEncounter, encounterStep };
