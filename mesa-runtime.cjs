'use strict';

const { createHash, createHmac, randomBytes, randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const WebSocket = require(process.env.LIMIAR_WEBSOCKET || 'faye-websocket');
const rules = require('./assent/regras.js');
const creatures = require('./assent/ameacas.js');
const { emptyEncounter, encounterStep } = require('./encontros.cjs');
const { clientIp } = require('./infraestrutura.cjs');
const createToken = () => randomBytes(32).toString('base64url');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const isToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

function createMultiplayer({ db, transaction, ApiError, json, bodyOf, rateLimit, log, platform, proxyHops, health }) {
  db.exec(readFileSync(path.join(__dirname, 'mesa.sql'), 'utf8'));
  db.prepare('INSERT OR IGNORE INTO server_secrets (name, secret) VALUES (?, ?)').run('idempotency', createToken());
  const secret = db.prepare('SELECT secret FROM server_secrets WHERE name = ?').get('idempotency').secret;
  const listeners = new Set();
  const upgraded = new Set();
  const findTable = db.prepare('SELECT * FROM tables WHERE id = ?');
  const accountTable = db.prepare('SELECT 1 FROM campaign_bridge WHERE table_id=?');
  const findSheet = db.prepare('SELECT * FROM sheets WHERE id = ?');
  const findEncounter = db.prepare('SELECT * FROM encounters WHERE table_id = ?');
  const findControl = db.prepare('SELECT key_hash FROM table_controls WHERE table_id = ?');
  const findEvents = db.prepare('SELECT id, actor_id, payload, created_at FROM sheet_events WHERE sheet_id = ? ORDER BY sequence DESC LIMIT 120');

  function readEvents(id) {
    return findEvents.all(id).reverse().map((row) => ({ ...JSON.parse(row.payload), id: row.id, actor: row.actor_id, at: row.created_at }));
  }

  function sheetView(row, events = false) {
    return { id: row.id, tableId: row.table_id, version: row.version, sheet: rules.normalizeResourceSheet(JSON.parse(row.data)), ...(events ? { events: readEvents(row.id) } : {}) };
  }

  function encounterView(tableId) {
    const row = findEncounter.get(tableId);
    const events = db.prepare('SELECT version, message, created_at AS at FROM encounter_events WHERE table_id = ? ORDER BY version DESC LIMIT 12').all(tableId);
    return { version: row?.version || 0, state: row ? JSON.parse(row.data) : emptyEncounter(), events };
  }

  function publicEncounter(encounter) {
    const { version, state } = encounter;
    return { version, state: { status: state.status, round: state.round, activeId: state.activeId, participants: state.participants.map(({ id, kind, name, initiative }, index) => ({ id, kind, name: kind === 'npc' ? `Criatura ${index + 1}` : name, initiative })) }, events: [] };
  }

  function tableRolls(tableId, includePrivate = false, ownerSheets) {
    return db.prepare(`SELECT sequence AS id, sheet_id, agent, label, payload, created_at AS at FROM table_rolls WHERE table_id = ?
      AND (?=1 OR COALESCE(json_extract(payload,'$.private'),0)=0) ORDER BY sequence DESC LIMIT 30`).all(tableId, Number(includePrivate))
      .map(({ payload, sheet_id, ...entry }) => {
        const roll = JSON.parse(payload);
        return !ownerSheets || ownerSheets.has(sheet_id) ? { ...roll, ...entry } : { ...entry, formula: 'Rolagem compartilhada', detail: 'Resultado da mesa', total: roll.total };
      });
  }

  function recordTableRoll(row, label, roll, category = 'roll', privateRoll = false) {
    const agent = JSON.parse(row.data).identity.name;
    db.prepare('INSERT INTO table_rolls (table_id, sheet_id, agent, label, payload) VALUES (?, ?, ?, ?, ?)')
      .run(row.table_id, row.id, agent, label, JSON.stringify({ ...roll, category, private: privateRoll }));
    if (!privateRoll) addOutbox(row.table_id, row.id, row.version, 'roll.created', { agent, label, roll });
  }

  function findAccess(tableId, sheetId, token, mode) {
    if (!isToken(token)) throw new ApiError(401, 'Informe uma chave de acesso à mesa.');
    const key = hash(token);
    const table = findTable.get(tableId);
    if (!table) throw new ApiError(404, 'Mesa não encontrada.');
    if (accountTable.get(tableId)) throw new ApiError(403, 'Acesse esta mesa pela sua conta e pela campanha.');
    const control = findControl.get(tableId)?.key_hash === key;
    if (!sheetId && control && ['read', 'control'].includes(mode)) return { table, role: 'controller' };
    if (mode === 'join' && key === table.invite_hash) return { table };
    if (!sheetId && mode === 'read' && key === table.master_hash) return { table, role: 'master' };
    if (sheetId) {
      const sheet = findSheet.get(sheetId);
      if (!sheet || sheet.table_id !== tableId) throw new ApiError(404, 'Ficha não encontrada.');
      if (key === sheet.owner_hash) return { table, sheet, role: 'owner' };
      if (mode === 'read' && (key === table.master_hash || control)) return { table, sheet, role: control ? 'controller' : 'master' };
    }
    throw new ApiError(403, 'Esta chave não tem permissão para a operação.');
  }

  function insertSheet(tableId, payload, ownerToken) {
    const id = randomUUID();
    if (!payload?.identity?.name) throw new ApiError(400, 'Informe o nome do agente.');
    const sheet = rules.normalizeResourceSheet(payload);
    db.prepare('INSERT INTO sheets (id, table_id, owner_hash, data) VALUES (?, ?, ?, ?)').run(id, tableId, hash(ownerToken), JSON.stringify(sheet));
    addOutbox(tableId, id, 1, 'sheet.updated');
    return id;
  }

  function postOperation(scope, key, body, execute, resolve = (result) => result) {
    if (key !== undefined && (typeof key !== 'string' || !/^[A-Za-z0-9_-]{24,100}$/.test(key))) throw new ApiError(400, 'Idempotency-Key de criação inválida.');
    const keyHash = key ? hash(key) : null;
    const fingerprint = hash(JSON.stringify(body));
    const material = key || createToken();
    const token = (part) => createHmac('sha256', secret).update(JSON.stringify([scope, material, part])).digest('base64url');
    return transaction(() => {
      if (keyHash) {
        const replay = db.prepare('SELECT fingerprint, result FROM post_keys WHERE scope = ? AND key_hash = ?').get(scope, keyHash);
        if (replay && replay.fingerprint !== fingerprint) throw new ApiError(409, 'A chave já foi usada em outra operação.', 'IDEMPOTENCY_KEY_REUSED');
        if (replay) return resolve(JSON.parse(replay.result), token);
      }
      const result = execute(token);
      if (keyHash) db.prepare('INSERT INTO post_keys (scope, key_hash, fingerprint, result) VALUES (?, ?, ?, ?)').run(scope, keyHash, fingerprint, JSON.stringify(result));
      return resolve(result, token);
    });
  }

  function addOutbox(tableId, sheetId, version, event, payload = {}) {
    db.prepare('INSERT INTO outbox (table_id, sheet_id, event, version, payload) VALUES (?, ?, ?, ?, ?)')
      .run(tableId, sheetId, event, version, JSON.stringify(payload));
  }

  function deliverOutbox() {
    const pending = db.prepare('SELECT * FROM outbox WHERE published_at IS NULL ORDER BY sequence LIMIT 200').all();
    const mark = db.prepare('UPDATE outbox SET published_at = CURRENT_TIMESTAMP WHERE sequence = ?');
    for (const event of pending) {
      const message = JSON.stringify({ type: event.event, sheetId: event.sheet_id, version: event.version, ...JSON.parse(event.payload) });
      for (const listener of listeners) {
        if (listener.tableId !== event.table_id || (listener.sheetId && listener.sheetId !== event.sheet_id)) continue;
        try { listener.socket.send(message); } catch { listener.socket.close(); }
      }
      mark.run(event.sequence);
    }
    const encounters = db.prepare('SELECT table_id, version, sequence FROM encounter_events WHERE published_at IS NULL ORDER BY sequence LIMIT 200').all();
    const markEncounter = db.prepare('UPDATE encounter_events SET published_at = CURRENT_TIMESTAMP WHERE sequence = ?');
    for (const event of encounters) {
      const message = JSON.stringify({ type: 'encounter.updated', version: event.version });
      for (const listener of listeners) {
        if (listener.tableId !== event.table_id) continue;
        try { listener.socket.send(message); } catch { listener.socket.close(); }
      }
      markEncounter.run(event.sequence);
    }
  }

  function persistSheetChange(row, command, eventId, actor = row.id, events = readEvents(row.id), auditActor) {
    let change;
    try { change = rules.applyResourceCommand(JSON.parse(row.data), command, events); }
    catch (error) { throw new ApiError(422, error.message); }
    if (!change.event) return;
    const { changes } = db.prepare('UPDATE sheets SET data = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND version = ?')
      .run(JSON.stringify(change.sheet), row.id, row.version);
    if (changes !== 1) throw new ApiError(409, 'A ficha mudou desde a última leitura.', 'STALE_VERSION');
    db.prepare('INSERT INTO sheet_events (id, sheet_id, actor_id, type, payload) VALUES (?, ?, ?, ?, ?)')
      .run(eventId, row.id, actor, command.kind, JSON.stringify(change.event));
    addOutbox(row.table_id, row.id, row.version + 1, 'sheet.updated');
    platform.onSheet(row.id, change.sheet, change.event, auditActor);
  }

  function updateSheet(sheetId, token, body, command, key, auditActor) {
    if (!Number.isInteger(body.expectedVersion) || body.expectedVersion < 1) throw new ApiError(400, 'Informe a versão esperada.');
    if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{8,100}$/.test(key)) throw new ApiError(400, 'Informe uma Idempotency-Key válida.');
    const fingerprint = hash(JSON.stringify({ version: body.expectedVersion, command }));
    return transaction(() => {
      const row = findSheet.get(sheetId);
      if (!row) throw new ApiError(404, 'Ficha não encontrada.');
      if (!auditActor) findAccess(row.table_id, sheetId, token, 'write');
      const replay = db.prepare('SELECT fingerprint FROM request_keys WHERE sheet_id = ? AND key = ?').get(sheetId, key);
      if (replay && replay.fingerprint !== fingerprint) throw new ApiError(409, 'A chave já foi usada em outra operação.', 'IDEMPOTENCY_KEY_REUSED');
      if (replay) return sheetView(row, true);
      if (row.version !== body.expectedVersion) throw new ApiError(409, 'A ficha mudou desde a última leitura.', 'STALE_VERSION', sheetView(row, true));
      const events = readEvents(sheetId);
      const encounter = findEncounter.get(row.table_id);
      const turn = encounter && JSON.parse(encounter.data);
      if (command.kind === 'combat' && ['start-turn','restart-turns'].includes(command.op)) throw new ApiError(422, 'A primeira rodada é preparada pelo encontro.');
      if (command.kind === 'combat' && command.op === 'spend' && command.ritual) throw new ApiError(422, 'Use a ação de conjuração para gastar o limite exclusivo de rituais.');
      if (command.kind === 'combat' && ['next-turn', 'new-scene'].includes(command.op) && turn?.status === 'active' && turn.participants.some(({ id }) => id === sheetId)) throw new ApiError(422, 'O mestre controla os turnos neste encontro.');
      if (command.kind === 'combat' && turn?.status === 'active' && turn.activeId !== sheetId && turn.participants.some(p => p.id === sheetId)) {
        const surge = command.op === 'ability-on' && rules.normalizeResourceSheet(JSON.parse(row.data)).effectSources.abilities
          .some(item => item.id === command.id && item.power?.key === 'surto-temporal');
        if (surge || command.op === 'blood-extra' || command.op === 'origin' && command.action === 'movement') throw new ApiError(422, 'Aguarde o seu turno para usar este poder.');
      }
      const target = ['undo', 'redo'].includes(command.kind) && rules.historyTarget(events, command.kind, command.key);
      if (target?.actor?.startsWith('encounter:')) throw new ApiError(422, 'Este ajuste foi registrado pelo controle do encontro.');
      persistSheetChange(row, command, `${sheetId}:${key}`, auditActor || sheetId, events, auditActor);
      const result = sheetView(findSheet.get(sheetId), true);
      db.prepare('INSERT INTO request_keys (sheet_id, key, fingerprint) VALUES (?, ?, ?)').run(sheetId, key, fingerprint);
      return result;
    });
  }

  function updateEncounter(tableId, body, actor, damageRules) {
    const view = encounterView(tableId);
    if (!Number.isInteger(body.expectedVersion) || body.expectedVersion < 0) throw new ApiError(400, 'Informe a versão do encontro.');
    if (view.version !== body.expectedVersion) throw new ApiError(409, 'O encontro foi atualizado. Confira o turno atual.', 'STALE_ENCOUNTER', { encounter: view });
    if (!body.command || typeof body.command.op !== 'string') throw new ApiError(400, 'Informe a ação do encontro.');
    const version = view.version + 1;
    if (body.command.op === 'previous') {
      const undo = db.prepare('SELECT * FROM encounter_undo WHERE table_id=? AND version=?').get(tableId, view.version);
      if (!undo) throw new ApiError(409, 'Só é possível voltar logo após avançar o turno.');
      if (undo.sheet_id) {
        const row = findSheet.get(undo.sheet_id);
        if (row.version !== undo.sheet_version) throw new ApiError(409, 'O agente já foi alterado no novo turno. Voltar sobrescreveria essa alteração.');
        if (undo.event_id) persistSheetChange(row, { kind: 'undo', targetId: undo.event_id }, randomUUID(), `encounter:${tableId}`, readEvents(row.id), actor);
      }
      db.prepare('UPDATE encounters SET version=?,data=? WHERE table_id=?').run(version, undo.data, tableId);
      db.prepare('INSERT INTO encounter_events(table_id,version,message) VALUES(?,?,?)').run(tableId, version, 'Turno anterior restaurado');
      return encounterView(tableId);
    }
    const fromTable = (id) => {
      if (typeof id !== 'string') throw new Error('Agente inválido.');
      const row = findSheet.get(id);
      if (!row || row.table_id !== tableId) throw new Error('O agente não pertence à mesa.');
      return row;
    };
    let command = body.command;
    let damageRoll;
    let adjustedDamage;
    let anatomyMessage;
    if (command.op === 'roll-damage') {
      if (!Number.isSafeInteger(command.rollId) || typeof command.id !== 'string') throw new ApiError(422, 'Selecione a rolagem e o alvo.');
      damageRoll = db.prepare('SELECT sequence, payload FROM table_rolls WHERE table_id = ? AND sequence = ?').get(tableId, command.rollId);
      const roll = damageRoll && JSON.parse(damageRoll.payload);
      if (roll?.category !== 'damage' || roll.total <= 0) throw new ApiError(422, 'Esta rolagem não tem dano aplicável.');
      if (db.prepare('SELECT 1 FROM applied_damage WHERE roll_id = ? AND participant_id = ?').get(damageRoll.sequence, command.id)) throw new ApiError(409, 'Esta rolagem já foi aplicada a esse participante.');
      const target = view.state.participants.find((entry) => entry.id === command.id);
      if (roll.components) {
        const defender = target?.kind === 'agent' && rules.normalizeResourceSheet(JSON.parse(fromTable(target.id).data));
        const profile = defender ? rules.powers.protection(defender) : target?.damageProfile;
        const anatomy = defender && rules.motor.power(defender,'anatomia-insana');
        let parts = roll.components;
        if (anatomy && parts.some(p => p.baseTotal !== undefined)) {
          const die = anatomy.enhanced ? null : rules.rollFormula('1d4').total;
          const ignore = rules.powers.anatomy(defender,die);
          if (ignore) parts = parts.map(p => ({ ...p, total: p.baseTotal ?? p.total }));
          anatomyMessage = `Anatomia Insana · ${die || 'Afinidade'} · adicional ${ignore ? 'ignorado' : 'aplicado'}`;
        }
        adjustedDamage = target?.model ? creatures.adjustDamage(parts, creatures.phaseProtection(target.model, target.model.phases[target.phase]), damageRules, command.confirmed === true) : rules.mechanics.adjustDamage(parts, profile, damageRules);
      }
      const total = adjustedDamage?.total ?? roll.total;
      const limit = target?.model ? creatures.max : 999999;
      const requestedReduction = command.reduction ?? 0;
      if (!Number.isInteger(requestedReduction) || requestedReduction < 0 || requestedReduction > limit) throw new ApiError(422, 'A redução de dano não é válida.');
      command = { op: 'damage', id: command.id, amount: Math.min(limit, Math.max(1, total)), reduction: total ? requestedReduction : 1, massive: command.massive === true };
    }
    let change;
    try { change = encounterStep(view.state, command, { getSheet: (id) => rules.normalizeResourceSheet(JSON.parse(fromTable(id).data)), newId: randomUUID, damageRules }); }
    catch (error) { throw new ApiError(422, error.message); }
    let eventId;
    let changedSheet;
    for (const id of change.restart || []) {
      persistSheetChange(fromTable(id), {kind:'combat',op:'restart-turns'}, randomUUID(), `encounter:${tableId}`, readEvents(id), actor);
    }
    if (change.sheetAction) {
      const { id, command: sheetCommand } = change.sheetAction;
      const row = fromTable(id);
      eventId = randomUUID();
      persistSheetChange(row, sheetCommand, eventId, `encounter:${tableId}`, readEvents(id), actor);
      changedSheet = findSheet.get(id);
      if (row.version === changedSheet.version) eventId = null;
    }
    if (damageRoll) db.prepare('INSERT INTO applied_damage (roll_id, participant_id) VALUES (?, ?)').run(damageRoll.sequence, command.id);
    db.prepare('INSERT INTO encounters (table_id, version, data) VALUES (?, ?, ?) ON CONFLICT(table_id) DO UPDATE SET version = excluded.version, data = excluded.data')
      .run(tableId, version, JSON.stringify(change.state));
    const adjustment = adjustedDamage?.breakdown.filter((part) => part.adjusted !== part.raw).map((part) => `${creatures.damageLabel(part.type)} ${part.raw}→${part.adjusted}`).join(' · ');
    db.prepare('INSERT INTO encounter_events (table_id, version, message) VALUES (?, ?, ?)').run(tableId, version, [change.message, adjustment, anatomyMessage].filter(Boolean).join(' · '));
    if (command.op === 'advance') db.prepare('INSERT INTO encounter_undo(table_id,version,data,sheet_id,sheet_version,event_id) VALUES(?,?,?,?,?,?)')
      .run(tableId, version, JSON.stringify(view.state), changedSheet?.id || null, changedSheet?.version ?? null, eventId || null);
    return { ...encounterView(tableId), ...(change.result ? { result: change.result } : {}) };
  }

  function gameplay(sheetId, kind, action, key, actor, savedAction) {
    const fresh = findSheet.get(sheetId);
    if (!fresh) throw new ApiError(404, 'Ficha indisponível na mesa.');
    if (kind === 'actions') {
      if (!key) throw new ApiError(400, 'Informe uma Idempotency-Key.');
      return postOperation(`action:${sheetId}`, key, action, () => {
        let outcome;
        try {
          const sheet = rules.normalizeResourceSheet(JSON.parse(fresh.data));
          outcome = rules.resolveAction(sheet, savedAction ? savedAction(sheet) : action);
        }
        catch (error) { throw new ApiError(422, error.message); }
        if (outcome.cost) persistSheetChange(fresh, { kind: 'combat', op: 'spend', ritual: !!outcome.ritual, amount: outcome.cost, name: outcome.label }, randomUUID(), actor || sheetId, readEvents(sheetId), actor);
        if (outcome.test) recordTableRoll(fresh, `${outcome.label} · ${outcome.test.critical ? 'ataque crítico' : 'teste'}`, outcome.test);
        if (outcome.damage) recordTableRoll(fresh, `${outcome.label} · ${outcome.critical ? 'dano crítico' : outcome.test || !outcome.ritual ? 'dano' : 'efeito'}`, outcome.damage, outcome.test || outcome.damage.components ? 'damage' : 'effect');
        else if (outcome.ritual) recordTableRoll(fresh, outcome.label, { total: 0, formula: 'Sem dados', detail: `DT ${outcome.dt} · ${outcome.cost} PD`, dt: outcome.dt }, 'effect');
        return outcome;
      }, (outcome) => ({ outcome, ...sheetView(findSheet.get(sheetId), true) }));
    }
    if (action.components !== undefined) {
      const label = typeof action.label === 'string' && action.label.trim() ? action.label.trim().slice(0, 120) : 'Dano';
      return postOperation(`roll:${sheetId}`, key, { components: action.components, label }, () => {
        let roll;
        try { roll = rules.rollWeaponDamage(action.components, Math.random, 1, '', { sheet: rules.normalizeResourceSheet(JSON.parse(fresh.data)), weapon: true }); } catch (error) { throw new ApiError(422, error.message); }
        recordTableRoll(fresh, label, roll, 'damage');
        return roll;
      });
    }
    const { expression, attribute, bonus = 0, penalty = 0, label } = action;
    const title = typeof label === 'string' && label.trim() ? label.trim().slice(0, 120) : 'Rolagem livre';
    const test = attribute !== undefined;
    if (test && (!['AGI', 'FOR', 'INT', 'PRE', 'VIG'].includes(attribute) || !Number.isInteger(bonus) || Math.abs(bonus) > 9999999 || !Number.isInteger(penalty) || penalty < 0 || penalty > 99)) throw new ApiError(422, 'Teste de atributo inválido.');
    if (!test && (typeof expression !== 'string' || expression.length > 100)) throw new ApiError(422, 'Fórmula inválida.');
    const training = Number.isInteger(action.training) && action.training >= 0 && action.training <= 99 ? action.training : undefined;
    const finalBonus = action.finalBonus === true;
    const payload = test ? { attribute, bonus, penalty, label: title, training, finalBonus } : { expression, label: title };
    return postOperation(`roll:${sheetId}`, key, payload, () => {
      let result;
      const sheet = rules.normalizeResourceSheet(JSON.parse(fresh.data));
      try { result = test ? rules.rollSheetCheck(sheet, attribute, bonus, penalty, Math.random, finalBonus) : rules.rollFormula(expression); }
      catch (error) { throw new ApiError(422, error.message); }
      if (test && training !== undefined) result.training = training;
      if (test && finalBonus) result.modifier = bonus;
      recordTableRoll(fresh, title, result);
      return result;
    });
  }

  // Uma campanha pode existir por tempo indeterminado sem uma sessão de jogo.
  // A ficha da conta é a fonte dos dados entre sessões.
  function prepare(id) {
    transaction(() => {
      if (!accountTable.get(id)) {
        const { name } = db.prepare('SELECT name FROM campaigns WHERE id=?').get(id);
        bridge.create(id, name);
        db.prepare('INSERT INTO campaign_bridge(campaign_id,table_id) VALUES(?,?)').run(id, id);
      }
      const agents = db.prepare(`SELECT a.sheet_id,c.id,c.version,
          CASE WHEN p.character_version IS NOT c.version THEN c.data END AS data
        FROM campaign_agents a JOIN characters c ON c.id=a.character_id
        LEFT JOIN sheet_projections p ON p.sheet_id=a.sheet_id WHERE a.campaign_id=?`).all(id);
      const linked = new Set();
      for (const agent of agents) {
        if (agent.data == null) { linked.add(agent.sheet_id); continue; }
        const data = JSON.parse(agent.data);
        let sheetId = agent.sheet_id;
        if (sheetId) bridge.sync(sheetId, data);
        else {
          sheetId = bridge.add(id, data);
          db.prepare('UPDATE campaign_agents SET sheet_id=? WHERE campaign_id=? AND character_id=?').run(sheetId, id, agent.id);
        }
        db.prepare('INSERT OR REPLACE INTO sheet_projections(sheet_id,character_version) VALUES(?,?)').run(sheetId, agent.version);
        linked.add(sheetId);
      }
      const removed = encounterView(id).state.participants.filter((p) => p.kind === 'agent' && !linked.has(p.id));
      if (removed.length) bridge.detach(id, removed.map((p) => p.id));
    });
  }

  const bridge = {
    prepare,
    create(id, name) { db.prepare('INSERT INTO tables(id,name,master_hash,invite_hash) VALUES (?,?,?,?)').run(id, name, hash(createToken()), hash(createToken())); },
    add(id, data) { return insertSheet(id, data, createToken()); },
    view(id) { return sheetView(findSheet.get(id), true); },
    sync(id, raw) {
      const row = findSheet.get(id);
      const data = JSON.stringify(rules.normalizeResourceSheet(raw));
      if (data === row.data) return;
      db.prepare('UPDATE sheets SET data=?,version=version+1 WHERE id=?').run(data, id);
      addOutbox(row.table_id, id, row.version + 1, 'sheet.updated');
    },
    play(id, actor, mode, body, key, savedAction) {
      if (mode === 'combat') return updateSheet(id, null, body, body.command || {}, key, actor);
      rateLimit(`roll:${id}`, 40);
      return gameplay(id, mode, body, key, actor, savedAction);
    },
    board(id, name, access) {
      const entries = db.prepare('SELECT s.*,c.owner_id FROM campaign_agents a JOIN sheets s ON a.sheet_id=s.id JOIN characters c ON a.character_id=c.id WHERE a.campaign_id=?').all(id);
      const accessible = entries.filter((row) => access.master || row.owner_id === access.owner);
      const encounter = encounterView(id);
      return { tableName: name, encounter: access.master ? encounter : publicEncounter(encounter), rolls: tableRolls(id, access.master, access.master ? undefined : new Set(accessible.map(({ id }) => id))), sheets: accessible.map((row) => sheetView(row)), canManageEncounter: access.master, canAdvance: access.control, master: access.master };
    },
    publicEncounter,
    encounterState(id) { return encounterView(id).state; },
    resolvePresence(id, raw, presence, requestOnly, actor, damageRules) {
      const row = findSheet.get(id);
      if (!row) throw new Error('A ficha saiu do encontro.');
      const sheet = { ...raw, ...sheetView(row).sheet, skills: raw.skills };
      const { attr, name } = rules.mechanics.skillIndex.get(presence.skill);
      const calculation = rules.motor.skill(sheet, presence.skill);
      const test = rules.rollSheetCheck(sheet, attr, calculation.total, 0, Math.random, true);
      const passed = test.total >= presence.dt;
      const effect = passed ? presence.success : presence.fail;
      let damage = 0;
      let command;
      if (!requestOnly && ['full', 'half', 'custom'].includes(effect.kind)) {
        const rolled = presence.formula && effect.kind !== 'custom' ? Math.max(0, rules.rollFormula(presence.formula).total) : 0;
        const base = effect.kind === 'custom' ? effect.amount : effect.kind === 'half' ? Math.floor(rolled / 2) : rolled;
        const type = presence.type;
        damage = rules.mechanics.adjustDamage([{ type, total: base }], rules.powers.protection(sheet), damageRules).total;
        if (damage) command = { kind: 'resource', key: presence.resource, mode: 'delta', value: -damage, name: 'Presença perturbadora' };
      }
      if (!requestOnly && effect.kind === 'condition') command = { kind: 'combat', op: 'add-condition', id: randomUUID(), name: effect.note || 'Presença perturbadora', source: 'Presença perturbadora', turns: effect.turns };
      if (command) persistSheetChange(row, command, randomUUID(), actor, readEvents(id), actor);
      return { test, skill: name, passed, dt: presence.dt, damage, resource: presence.resource, effect: requestOnly ? 'none' : effect.kind, note: requestOnly ? '' : effect.note };
    },
    encounter(id, body, key, actor, damageRules, master = true, materialize) {
      if (!master && body.command?.op !== 'advance') throw new ApiError(403, 'Apenas o mestre controla o encontro.');
      if (!key) throw new ApiError(400, 'Informe uma Idempotency-Key.');
      return postOperation(`encounter:${id}:${actor}`, key, body, () => {
        const result = updateEncounter(id, materialize ? { ...body, command: materialize(body.command) } : body, actor, damageRules);
        return master ? result : publicEncounter(result);
      });
    },
    detach(id, ids) {
      const view = encounterView(id);
      const remaining = view.state.participants.filter((entry) => !ids.includes(entry.id));
      if (remaining.length === view.state.participants.length) return;
      const state = remaining.length ? { ...view.state, participants: remaining, activeId: ids.includes(view.state.activeId) ? remaining[0].id : view.state.activeId } : emptyEncounter();
      db.prepare('UPDATE encounters SET version=?,data=? WHERE table_id=?').run(view.version + 1, JSON.stringify(state), id);
      db.prepare('INSERT INTO encounter_events(table_id,version,message) VALUES(?,?,?)').run(id, view.version + 1, 'Participantes desvinculados');
      db.prepare('DELETE FROM encounter_undo WHERE table_id=?').run(id);
    },
    privateRoll(id, expression, key) {
      if (!key || typeof expression !== 'string' || expression.length > 100) throw new ApiError(422, 'Informe uma fórmula válida.');
      return postOperation(`private-roll:${id}`, key, { expression }, () => {
        const entry = db.prepare('SELECT s.* FROM sheets s JOIN campaign_agents a ON a.sheet_id=s.id WHERE s.table_id=? ORDER BY s.rowid LIMIT 1').get(id);
        if (!entry) throw new ApiError(409, 'Vincule um agente antes de rolar na mesa.');
        let roll;
        try { roll = rules.rollFormula(expression); } catch (error) { throw new ApiError(422, error.message); }
        recordTableRoll(entry, 'Rolagem privada do mestre', roll, 'roll', true);
        return roll;
      });
    },
    inEncounter(tableId, id) { const state = encounterView(tableId).state; return state.status === 'active' && state.participants.some((entry) => entry.id === id); },
  };

  async function route(request, response, url) {
    const { pathname } = url;
    const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const requestKey = request.headers['idempotency-key'];
    const method = request.method;

    if (method === 'POST' && pathname === '/api/tables') {
      const body = await bodyOf(request);
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120) throw new ApiError(400, 'Informe o nome da mesa.');
      const result = postOperation('create-table', requestKey, body, (credential) => {
        const tableId = randomUUID();
        db.prepare('INSERT INTO tables (id, name, master_hash, invite_hash) VALUES (?, ?, ?, ?)')
          .run(tableId, body.name.trim(), hash(credential('master')), hash(credential('invite')));
        return insertSheet(tableId, body.sheet, credential('owner'));
      }, (id, credential) => ({ ...sheetView(findSheet.get(id), true), tableName: body.name.trim(), ownerToken: credential('owner'), masterToken: credential('master'), inviteToken: credential('invite') }));
      return json(response, 201, result);
    }

    const tableRoute = pathname.match(/^\/api\/tables\/([\da-f-]{36})(?:\/(sheets|control|encounter))?$/);
    if (tableRoute) {
      const [, tableId, suffix] = tableRoute;
      if (method === 'GET' && !suffix) {
        const { table, role } = findAccess(tableId, null, token, 'read');
        const sheets = db.prepare('SELECT * FROM sheets WHERE table_id = ? ORDER BY rowid').all(tableId).map((row) => sheetView(row));
        return json(response, 200, { tableName: table.name, sheets, rolls: tableRolls(tableId), encounter: encounterView(tableId), canManageEncounter: role === 'controller' });
      }
      if (method === 'POST' && suffix === 'sheets') {
        const { table } = findAccess(tableId, null, token, 'join');
        const body = await bodyOf(request);
        const result = postOperation(`join:${tableId}`, requestKey, body, (credential) => insertSheet(tableId, body.sheet, credential('owner')),
          (id, credential) => ({ ...sheetView(findSheet.get(id), true), ownerToken: credential('owner'), tableName: table.name }));
        return json(response, 201, result);
      }
      if (method === 'POST' && suffix === 'control') {
        const first = db.prepare('SELECT id FROM sheets WHERE table_id = ? ORDER BY rowid LIMIT 1').get(tableId);
        if (!first) throw new ApiError(404, 'Mesa não encontrada.');
        findAccess(tableId, first.id, token, 'write');
        if (!requestKey) throw new ApiError(400, 'Informe uma Idempotency-Key.');
        const result = postOperation(`controller:${tableId}`, requestKey, {}, (credential) => {
          db.prepare('INSERT INTO table_controls (table_id, key_hash) VALUES (?, ?) ON CONFLICT(table_id) DO UPDATE SET key_hash = excluded.key_hash').run(tableId, hash(credential('control')));
          return { tableId };
        }, (data, credential) => ({ ...data, controlToken: credential('control') }));
        return json(response, 201, result);
      }
      if (suffix === 'encounter' && method === 'GET') {
        findAccess(tableId, url.searchParams.get('sheetId'), token, 'read');
        return json(response, 200, encounterView(tableId));
      }
      if (suffix === 'encounter' && method === 'PATCH') {
        findAccess(tableId, null, token, 'control');
        if (!requestKey) throw new ApiError(400, 'Informe uma Idempotency-Key.');
        const body = await bodyOf(request);
        return json(response, 200, postOperation(`encounter:${tableId}`, requestKey, body, () => updateEncounter(tableId, body)));
      }
    }

    const sheetRoute = pathname.match(/^\/api\/sheets\/([\da-f-]{36})(?:\/(attributes|progression|resources|history|combat|actions|rolls))?$/);
    if (sheetRoute) {
      const [, sheetId, suffix] = sheetRoute;
      const row = findSheet.get(sheetId);
      if (!row) throw new ApiError(404, 'Ficha não encontrada.');
      if (method === 'GET' && !suffix) {
        findAccess(row.table_id, sheetId, token, 'read');
        return json(response, 200, sheetView(row, true));
      }
      if (method === 'PATCH' && ['attributes', 'progression', 'resources', 'history', 'combat'].includes(suffix)) {
        findAccess(row.table_id, sheetId, token, 'write');
        rateLimit(`edit:${sheetId}`, 120);
        const body = await bodyOf(request);
        const command = suffix === 'attributes' ? { kind: 'progression', patch: { attributes: body.patch } } : suffix === 'progression' ? { kind: 'progression', patch: body.patch } :
          suffix === 'resources' ? { kind: 'resource', key: body.key, mode: body.mode, value: body.value } : suffix === 'combat' ? { ...body.command, kind: 'combat' } : { kind: body.kind, key: body.key, targetId: body.targetId };
        if (suffix === 'history' && !['undo', 'redo'].includes(command.kind)) throw new ApiError(400, 'Operação de histórico inválida.');
        return json(response, 200, updateSheet(sheetId, token, body, command, requestKey));
      }
      if (method === 'POST' && ['actions', 'rolls'].includes(suffix)) {
        findAccess(row.table_id, sheetId, token, 'write');
        rateLimit(`roll:${sheetId}`, 40);
        return json(response, 201, gameplay(sheetId, suffix, await bodyOf(request), requestKey));
      }
    }
    throw new ApiError(404, 'Rota não encontrada.');
  }

  function upgrade(request, socket, head) {
    if (!WebSocket.isWebSocket(request) || upgraded.size >= 250) return socket.destroy();
    try { rateLimit(`ws:${clientIp(request, proxyHops)}`, 40); } catch { return socket.destroy(); }
    upgraded.add(socket);
    socket.once('close', () => upgraded.delete(socket));
    const client = new WebSocket(request, socket, head, [], { maxLength: 1024, ping: 25 });
    const listener = { socket: client };
    const authenticate = setTimeout(() => client.close(4001, 'Identificação necessária'), 5000);
    client.on('error', () => { log({ level: 'warn', service: 'websocket', event: 'connection_error' }); client.close(); });
    client.on('close', () => { clearTimeout(authenticate); listeners.delete(listener); });
    client.once('message', ({ data }) => {
      try {
        const { tableId, sheetId, token } = JSON.parse(data);
        const { role } = findAccess(tableId, sheetId, token, 'read');
        Object.assign(listener, { tableId, sheetId: role === 'owner' ? sheetId : null });
        clearTimeout(authenticate);
        listeners.add(listener);
        client.send(JSON.stringify({ type: 'ready' }));
      } catch { client.close(4003, 'Sem acesso à mesa'); }
    });
  }

  function publish() {
    try { deliverOutbox(); health.report('outbox', true); } catch { health.report('outbox', false); }
  }
  publish();
  const poll = setInterval(publish, 150);
  poll.unref();
  const heartbeat = setInterval(() => {
    for (const { socket } of listeners) {
      try { socket.send('{"type":"heartbeat"}'); } catch { socket.close(); }
    }
  }, 15000);
  heartbeat.unref();
  function close() {
    clearInterval(poll);
    clearInterval(heartbeat);
    for (const socket of upgraded) socket.destroy();
  }
  return { bridge, route, upgrade, close, get sockets() { return upgraded.size; } };
}

module.exports = { createMultiplayer };
