'use strict';

const { createServer } = require('node:http');
const { createHash, createHmac, randomBytes, randomUUID } = require('node:crypto');
const { mkdirSync, readFileSync, statSync } = require('node:fs');
const { brotliCompressSync, constants } = require('node:zlib');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const WebSocket = require(process.env.LIMIAR_WEBSOCKET || 'faye-websocket');
const rules = require('./assent/regras.js');
const creatures = require('./assent/ameacas.js');
const { emptyEncounter, encounterStep } = require('./encontros.cjs');
const { createPlatform } = require('./plataforma.cjs');
const { createMailer } = require('./mail.cjs');
const { config, validOrigin, clientIp } = require('./infraestrutura.cjs');
const { monitor } = require('./monitor.cjs');

const staticFiles = new Map(Object.entries({
  '/assent/publicacao.js': ['assent/publicacao.js', 'text/javascript; charset=utf-8'],
  '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/assent/style.css': ['assent/style.css', 'text/css; charset=utf-8'], '/assent/regras.js': ['assent/regras.js', 'text/javascript; charset=utf-8'],
  '/assent/function.js': ['assent/function.js', 'text/javascript; charset=utf-8'], '/assent/mesa.js': ['assent/mesa.js', 'text/javascript; charset=utf-8'],
  '/assent/progressao.js': ['assent/progressao.js', 'text/javascript; charset=utf-8'], '/assent/plataforma.js': ['assent/plataforma.js', 'text/javascript; charset=utf-8'],
  '/assent/mecanicas.js': ['assent/mecanicas.js', 'text/javascript; charset=utf-8'],
  '/assent/motor.js': ['assent/motor.js', 'text/javascript; charset=utf-8'],
  '/assent/rituais.js': ['assent/rituais.js', 'text/javascript; charset=utf-8'],
  '/assent/ficha-editor.js': ['assent/ficha-editor.js', 'text/javascript; charset=utf-8'],
  '/assent/ficha-editor.css': ['assent/ficha-editor.css', 'text/css; charset=utf-8'],
  '/assent/armas.js': ['assent/armas.js', 'text/javascript; charset=utf-8'],
  '/assent/temas.js': ['assent/temas.js', 'text/javascript; charset=utf-8'],
  '/assent/personalizacao.js': ['assent/personalizacao.js', 'text/javascript; charset=utf-8'],
  '/assent/personalizacao.css': ['assent/personalizacao.css', 'text/css; charset=utf-8'],
  '/assent/criacao.js': ['assent/criacao.js', 'text/javascript; charset=utf-8'], '/assent/plataforma.css': ['assent/plataforma.css', 'text/css; charset=utf-8'],
  '/assent/retrato.jpg': ['assent/retrato.jpg', 'image/jpeg'], '/assent/horror.jpg': ['assent/horror.jpg', 'image/jpeg'],
  '/assent/ameacas.js': ['assent/ameacas.js', 'text/javascript; charset=utf-8'],
  '/assent/bestiario.js': ['assent/bestiario.js', 'text/javascript; charset=utf-8'],
  '/assent/bestiario.css': ['assent/bestiario.css', 'text/css; charset=utf-8'],
}));

const createToken = () => randomBytes(32).toString('base64url');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const isToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" };

class ApiError extends Error {
  constructor(status, message, code, data = {}) {
    super(message);
    Object.assign(this, { status, code, data });
  }
}

function json(response, status, data) {
  response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function bodyOf(request, limit = 180000) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > limit) throw new ApiError(413, 'O corpo da requisição é grande demais.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw new ApiError(400, 'Envie um objeto JSON válido.'); }
}

function createLimiarServer({ filename = ':memory:', log = () => {}, mailer = createMailer(), publicUrl = process.env.LIMIAR_PUBLIC_URL, proxyHops = 0, now = Date.now } = {}) {
  if (publicUrl) publicUrl = new URL(publicUrl).origin;
  const db = new DatabaseSync(filename);
  const health = monitor({ db, log, mailer });
  let shuttingDown = false;
  db.exec(readFileSync(path.join(__dirname, 'mesa.sql'), 'utf8'));
  db.exec(readFileSync(path.join(__dirname, 'plataforma.sql'), 'utf8'));
  db.exec(`BEGIN IMMEDIATE;
    UPDATE characters SET version=version+1, data=json_set(data,'$.progress.level',1,'$.progress.nex',5,'$.progress.pd',1) WHERE json_extract(data,'$.progress.level')=0;
    UPDATE sheets SET version=version+1, data=json_set(data,'$.progress.level',1,'$.progress.nex',5,'$.progress.pd',1) WHERE json_extract(data,'$.progress.level')=0;
    COMMIT;`);
  db.prepare('INSERT OR IGNORE INTO server_secrets (name, secret) VALUES (?, ?)').run('idempotency', createToken());
  const secret = db.prepare('SELECT secret FROM server_secrets WHERE name = ?').get('idempotency').secret;
  const listeners = new Set();
  const fileCache = new Map();
  const upgraded = new Set();
  const limits = new Map();
  const findTable = db.prepare('SELECT * FROM tables WHERE id = ?');
  const accountTable = db.prepare('SELECT 1 FROM campaign_bridge WHERE table_id=?');
  const findSheet = db.prepare('SELECT * FROM sheets WHERE id = ?');
  const findEncounter = db.prepare('SELECT * FROM encounters WHERE table_id = ?');
  const findControl = db.prepare('SELECT key_hash FROM table_controls WHERE table_id = ?');
  const findEvents = db.prepare('SELECT id, actor_id, payload, created_at FROM sheet_events WHERE sheet_id = ? ORDER BY sequence DESC LIMIT 120');

  function transaction(task) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = task(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }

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

  function rateLimit(key, max) {
    const minute = Math.floor(Date.now() / 60000);
    if (limits.size >= 10000) {
      for (const [address, entry] of limits) if (entry.minute !== minute) limits.delete(address);
      if (limits.size >= 10000 && !limits.has(key)) throw new ApiError(429, 'Tente novamente em um minuto.');
    }
    const previous = limits.get(key);
    const count = previous?.minute === minute ? previous.count + 1 : 1;
    limits.set(key, { minute, count });
    if (count > max) throw new ApiError(429, 'Muitas operações. Tente novamente em um minuto.');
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
      if (command.kind === 'combat' && command.op === 'start-turn') throw new ApiError(422, 'A primeira rodada é preparada pelo encontro.');
      if (command.kind === 'combat' && command.op === 'next-turn' && turn?.status === 'active' && turn.participants.some(({ id }) => id === sheetId)) throw new ApiError(422, 'O mestre controla os turnos neste encontro.');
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
    if (command.op === 'roll-damage') {
      if (!Number.isSafeInteger(command.rollId) || typeof command.id !== 'string') throw new ApiError(422, 'Selecione a rolagem e o alvo.');
      damageRoll = db.prepare('SELECT sequence, payload FROM table_rolls WHERE table_id = ? AND sequence = ?').get(tableId, command.rollId);
      const roll = damageRoll && JSON.parse(damageRoll.payload);
      if (roll?.category !== 'damage' || roll.total <= 0) throw new ApiError(422, 'Esta rolagem não tem dano aplicável.');
      if (db.prepare('SELECT 1 FROM applied_damage WHERE roll_id = ? AND participant_id = ?').get(damageRoll.sequence, command.id)) throw new ApiError(409, 'Esta rolagem já foi aplicada a esse participante.');
      const target = view.state.participants.find((entry) => entry.id === command.id);
      if (roll.components) {
        const profile = target?.kind === 'agent' ? JSON.parse(fromTable(target.id).data).damageProfile : target?.damageProfile;
        adjustedDamage = target?.model ? creatures.adjustDamage(roll.components, creatures.phaseProtection(target.model, target.model.phases[target.phase]), damageRules, command.confirmed === true) : rules.mechanics.adjustDamage(roll.components, profile, damageRules);
      }
      const total = adjustedDamage?.total ?? roll.total;
      const limit = target?.model ? creatures.max : 999999;
      const requestedReduction = command.reduction ?? 0;
      if (!Number.isInteger(requestedReduction) || requestedReduction < 0 || requestedReduction > limit) throw new ApiError(422, 'A redução de dano não é válida.');
      command = { op: 'damage', id: command.id, amount: Math.min(limit, Math.max(1, total)), reduction: total ? requestedReduction : 1 };
    }
    let change;
    try { change = encounterStep(view.state, command, { getSheet: (id) => rules.normalizeResourceSheet(JSON.parse(fromTable(id).data)), newId: randomUUID, damageRules }); }
    catch (error) { throw new ApiError(422, error.message); }
    let eventId;
    let changedSheet;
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
    db.prepare('INSERT INTO encounter_events (table_id, version, message) VALUES (?, ?, ?)').run(tableId, version, [change.message, adjustment].filter(Boolean).join(' · '));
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
        if (outcome.cost) persistSheetChange(fresh, { kind: 'combat', op: 'spend', amount: outcome.cost, name: outcome.label }, randomUUID(), actor || sheetId, readEvents(sheetId), actor);
        if (outcome.test) recordTableRoll(fresh, `${outcome.label} · teste`, outcome.test);
        if (outcome.damage) recordTableRoll(fresh, `${outcome.label} · ${outcome.test ? 'dano' : 'efeito'}`, outcome.damage, outcome.test || outcome.damage.components ? 'damage' : 'effect');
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

  const platform = createPlatform({ db, transaction, ApiError, json, bodyOf, rateLimit, mailer, publicUrl, now, report: health.report,
    bridge: {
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
          damage = rules.mechanics.adjustDamage([{ type, total: base }], sheet.damageProfile, damageRules).total;
          if (damage) command = { kind: 'resource', key: presence.resource, mode: 'delta', value: -damage, name: 'Presença perturbadora' };
        }
        if (!requestOnly && effect.kind === 'condition') command = { kind: 'combat', op: 'add-condition', id: randomUUID(), name: effect.note || 'Presença perturbadora', source: 'Presença perturbadora', turns: effect.turns };
        if (command) persistSheetChange(row, command, randomUUID(), actor, readEvents(id), actor);
        return { test, skill: name, passed, dt: presence.dt, damage, resource: presence.resource, effect: requestOnly ? 'none' : effect.kind, note: requestOnly ? '' : effect.note };
      },
      encounter(id, body, key, actor, damageRules, master = true, materialize) {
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
          const entry = db.prepare('SELECT * FROM sheets WHERE table_id=? ORDER BY rowid LIMIT 1').get(id);
          if (!entry) throw new ApiError(409, 'Vincule um agente antes de rolar na mesa.');
          let roll;
          try { roll = rules.rollFormula(expression); } catch (error) { throw new ApiError(422, error.message); }
          recordTableRoll(entry, 'Rolagem privada do mestre', roll, 'roll', true);
          return roll;
        });
      },
      inEncounter(tableId, id) { const state = encounterView(tableId).state; return state.status === 'active' && state.participants.some((entry) => entry.id === id); },
    },
  });

  async function route(request, response) {
    const url = new URL(request.url, 'http://localhost');
    const { pathname } = url;
    const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const requestKey = request.headers['idempotency-key'];
    const method = request.method;
    if (method === 'GET' && /^\/convite\/[\w-]{43}$/.test(pathname)) {
      response.writeHead(302, { ...headers, Location: `/#convite-conta=${pathname.slice(9)}` });
      return response.end();
    }
    const campaignPage = /^\/campanhas(?:\/[a-f0-9-]{36}(?:\/(?:agentes|jogadores|ameacas|mesa|notas|historico|configuracoes))?)?\/?$/.test(pathname);
    if ((method === 'GET' || method === 'HEAD') && (campaignPage || staticFiles.has(pathname) || pathname === '/favicon.ico')) {
      if (pathname === '/favicon.ico') { response.writeHead(204, headers); return response.end(); }
      const [file, type] = staticFiles.get(campaignPage ? '/' : pathname);
      const filePath = path.join(__dirname, file);
      const stat = statSync(filePath, { throwIfNoEntry: false });
      if (!stat) throw new ApiError(404, 'Arquivo indisponível.');
      const cacheKey = campaignPage ? 'campaign-shell' : file;
      let entry = fileCache.get(cacheKey);
      if (!entry || entry.stamp !== stat.mtimeMs) {
        const raw = readFileSync(filePath);
        const data = campaignPage ? Buffer.from(raw.toString('utf8').replace(/\b(src|href)="assent\//g, '$1="/assent/')) : raw;
        entry = { data, stamp: stat.mtimeMs, etag: `W/"${hash(data).slice(0, 24)}"`, br: type.includes('charset') ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }) : null };
        fileCache.set(cacheKey, entry);
      }
      const reusable = { ...headers, 'Cache-Control': 'no-cache', ETag: entry.etag, Vary: 'Accept-Encoding' };
      if (request.headers['if-none-match'] === entry.etag) { response.writeHead(304, reusable); return response.end(); }
      const compressed = entry.br && /(?:^|,)\s*br\s*(?:,|$)/.test(request.headers['accept-encoding'] || '');
      const bytes = compressed ? entry.br : entry.data;
      response.writeHead(200, { ...reusable, 'Content-Type': type, 'Content-Length': bytes.length, ...(compressed ? { 'Content-Encoding': 'br' } : {}) });
      return response.end(method === 'HEAD' ? undefined : bytes);
    }
    if (['GET', 'HEAD'].includes(method) && ['/health', '/health/live', '/health/ready', '/api/health'].includes(pathname)) {
      if (pathname === '/health/live') return json(response, 200, { service: 'limiar', live: true });
      const result = health.check({ sockets: upgraded.size, events: platform.connections, shuttingDown });
      return json(response, result.ready ? 200 : 503, result);
    }
    if (!pathname.startsWith('/api/')) throw new ApiError(404, 'Página não encontrada.');
    request.clientIp = clientIp(request, proxyHops);
    rateLimit(request.clientIp, 450);
    if (pathname.startsWith('/api/platform/')) return platform.route(request, response, url);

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

  const server = createServer((request, response) => {
    health.observe(request, response);
    route(request, response).catch((error) => {
      if (response.headersSent) return response.destroy();
      if (error instanceof ApiError) return json(response, error.status, { message: error.message, code: error.code, ...error.data });
      const database = error.code?.startsWith('ERR_SQLITE');
      log({ level: 'error', service: database ? 'database' : 'api', event: 'request_failed', code: database ? error.errcode : undefined });
      json(response, database ? 503 : 500, database ?
        { code: 'DATABASE_UNAVAILABLE', message: 'Não foi possível carregar suas informações.' } :
        { code: 'INTERNAL', message: 'Ocorreu um problema inesperado. Tente novamente.' });
    });
  });

  server.on('upgrade', (request, socket, head) => {
    if (shuttingDown || request.url !== '/live' || !validOrigin(request, publicUrl) || !WebSocket.isWebSocket(request) || upgraded.size >= 250) return socket.destroy();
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
  });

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
  server.on('close', () => { clearInterval(poll); clearInterval(heartbeat); db.close(); });
  function close() {
    shuttingDown = true;
    platform.close();
    for (const socket of upgraded) socket.destroy();
    return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  return { server, close };
}

if (require.main === module) {
  const log = (entry) => console.log(JSON.stringify({ time: new Date().toISOString(), ...entry }));
  let stage = 'configuration';
  const fatal = (error) => {
    log({ level: 'error', service: stage, event: 'startup_failed', code: error.code, message: stage === 'configuration' ? error.message : undefined });
    process.exitCode = 1;
  };
  try {
    const { data, host, port, publicUrl, production, proxyHops } = config();
    const mailer = createMailer({ ...process.env, LIMIAR_PUBLIC_URL: publicUrl });
    if (!mailer) log({ level: 'warn', service: 'mail', event: 'unconfigured' });
    stage = 'database';
    mkdirSync(data, { recursive: true });
    const app = createLimiarServer({ filename: path.join(data, 'mesa.sqlite'), log, mailer, publicUrl, proxyHops });
    stage = 'http';
    app.server.on('error', fatal);
    app.server.listen(port, host, () => log({ service: 'http', event: 'listening', production, host, port, publicUrl }));
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().catch(() => { process.exitCode = 1; }));
  } catch (error) { fatal(error); }
}

module.exports = { createLimiarServer };
