'use strict';

const { randomUUID } = require('node:crypto');
const rules = require('./assent/regras.js');
const creatures = require('./assent/ameacas.js');
const idPattern = /^[a-f0-9-]{36}$/;
const text = rules.motor.text;

function createBestiary({ db, transaction, fail, checked, json, image, requireTable, emit, audit, now }) {
  const sql = (query) => db.prepare(query);
  const find = sql('SELECT * FROM threat_models WHERE id=? AND archived=0');
  const getBinding = sql('SELECT 1 FROM campaign_creatures WHERE campaign_id=? AND threat_id=?');
  const imageUrl = (id) => `/api/platform/threats/${id}/image`;
  const revealUrl = (id, entry) => `/api/platform/campaigns/${id}/reveal-image/${entry}`;
  const decode = (row) => JSON.parse(row.data);

  function normalize(raw) {
    const { image: photo, thumb, ...data } = raw || {};
    const original = image(photo);
    const miniature = image(thumb);
    const clean = creatures.normalize({ ...data, image: '' }, (value) => image(value));
    return { data: clean, photo: original, thumb: miniature };
  }

  function owned(id, user) {
    const row = find.get(id);
    if (!row || row.owner_id !== user.id) fail(404, 'Ameaça indisponível.');
    return row;
  }
  function summary(row) {
    const data = decode(row);
    return { id: row.id, version: row.version, updated: row.updated_at, name: row.name, type: data.type, element: data.element, secondary: data.secondary, size: data.size,
      vd: data.vd, hp: data.hp, defense: creatures.defense(data), favorite: data.favorite, folder: data.folder, image: row.image ? imageUrl(row.id) : '' };
  }
  function full(row) {
    const history = sql(`SELECT h.version,h.data,h.at,p.name AS actor FROM threat_health_log h JOIN profiles p ON h.actor_id=p.id WHERE threat_id=? ORDER BY version DESC LIMIT 30`).all(row.id)
      .map((entry) => ({ ...entry, ...JSON.parse(entry.data), data: undefined }));
    return { ...summary(row), data: { ...decode(row), image: row.image, thumb: row.thumb }, history,
      campaigns: sql('SELECT campaign_id AS id FROM campaign_creatures WHERE threat_id=?').all(row.id).map(({ id }) => id) };
  }

  function insert(userId, record, id = randomUUID(), archived = 0) {
    sql('INSERT INTO threat_models(id,owner_id,name,data,image,thumb,updated_at,archived) VALUES(?,?,?,?,?,?,?,?)').run(id, userId, record.data.name, JSON.stringify(record.data), record.photo, record.thumb, now(), archived);
    return id;
  }

  function migrate() {
    transaction(() => {
      const old = sql(`SELECT t.*,c.owner_id,p.data AS protections FROM campaign_threats t JOIN campaigns c ON c.id=t.campaign_id LEFT JOIN campaign_threat_protections p ON p.threat_id=t.id WHERE NOT EXISTS(SELECT 1 FROM legacy_threat_imports m WHERE m.id=t.id)`).all();
      for (const entry of old) {
        const previous = entry.protections ? JSON.parse(entry.protections) : {};
        const config = JSON.parse(sql('SELECT settings FROM campaigns WHERE id=?').get(entry.campaign_id).settings);
        const protection = { immunity: [], resistance: [], vulnerability: [] };
        for (const [type, part] of Object.entries(previous)) {
          if (part.immune) protection.immunity.push({ type });
          if (part.resistance) protection.resistance.push({ type, value: part.resistance });
          if (part.vulnerable) protection.vulnerability.push({ type, multiplier: config.damageRules?.multiplier || 2 });
        }
        const data = normalize({ name: entry.name, notes: entry.notes, hp: { max: entry.hp }, attrs: { AGI: { base: entry.agility } }, skills: [{ key: 'iniciativa', bonus: entry.bonus }], protection });
        insert(entry.owner_id, data, entry.id, entry.archived ? 1 : 0);
        if (!entry.archived) sql('INSERT INTO campaign_creatures VALUES(?,?)').run(entry.campaign_id, entry.id);
        sql('INSERT INTO legacy_threat_imports VALUES(?)').run(entry.id);
      }
    });
  }

  function sendImage(res, value) {
    if (!value) fail(404, 'Imagem indisponível.');
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(value);
    if (!match) fail(404, 'Imagem indisponível.');
    const data = Buffer.from(match[2], 'base64');
    res.writeHead(200, { 'Content-Type': `image/${match[1]}`, 'Content-Length': data.length, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  }

  function saveHealth(row, user, body) {
    const data = decode(row);
    const before = data.hp;
    const op = body.command?.op;
    let calculation;
    let next;
    if (op === 'undo') {
      const last = sql('SELECT data FROM threat_health_log WHERE threat_id=? AND version=?').get(row.id, row.version);
      if (!last || JSON.parse(last.data).undone) fail(409, 'A última alteração de Vida não pode ser desfeita.');
      next = JSON.parse(last.data).before;
    } else {
      let command = body.command || {};
      if (op === 'damage') {
        calculation = creatures.adjustDamage([{ type: command.type, total: command.amount }], data.protection, command.rules, command.confirmed === true);
        command = { ...command, amount: calculation.total };
      }
      if (body.preview === true) return { preview: calculation, before, after: checked(() => creatures.healthChange(before, command)) };
      next = creatures.healthChange(before, command);
    }
    const version = row.version + 1;
    sql('UPDATE threat_models SET data=?,version=?,updated_at=? WHERE id=?').run(JSON.stringify({ ...data, hp: next }), version, now(), row.id);
    sql('INSERT INTO threat_health_log(threat_id,actor_id,version,data,at) VALUES(?,?,?,?,?)').run(row.id, user.id, version, JSON.stringify({ op, before, after: next, calculation, undone: op === 'undo' }), now());
    return full(find.get(row.id));
  }

  function route(req, res, path, user, body) {
    const match = path.match(/^threats(?:\/([a-f0-9-]{36})(?:\/(image|duplicate|health|roll))?)?$/);
    if (!match) return false;
    const [, id, action] = match;
    const method = req.method;
    const ensureCapacity = () => {
      if (sql('SELECT count(*) AS n FROM threat_models WHERE owner_id=? AND archived=0').get(user.id).n >= 200) fail(409, 'A biblioteca comporta até 200 ameaças ativas.');
    };
    if (!id && method === 'GET') return json(res, 200, { items: sql('SELECT id,version,updated_at,name,data,length(image)>0 AS image FROM threat_models WHERE owner_id=? AND archived=0 ORDER BY updated_at DESC LIMIT 200').all(user.id).map(summary) });
    if (!id && method === 'POST') {
      const data = checked(() => normalize(body.data));
      const saved = transaction(() => {
        ensureCapacity();
        return full(find.get(insert(user.id, data)));
      });
      return json(res, 201, saved);
    }
    if (!id) fail(404, 'Rota do bestiário indisponível.');
    const row = owned(id, user);
    if (action === 'image' && method === 'GET') return sendImage(res, row.thumb || row.image);
    if (!action && method === 'GET') return json(res, 200, full(row));
    if (action === 'duplicate' && method === 'POST') {
      const data = decode(row);
      data.name = `${data.name.slice(0, 110)} (cópia)`;
      const created = transaction(() => { ensureCapacity(); return find.get(insert(user.id, { data, photo: row.image, thumb: row.thumb })); });
      return json(res, 201, full(created));
    }
    if (action === 'roll' && method === 'POST') return json(res, 200, checked(() => modelRoll(decode(row), body)));
    if ((action === 'health' && method === 'POST') || (!action && ['PATCH', 'DELETE'].includes(method))) {
      const result = transaction(() => {
        const current = owned(id, user);
        if (current.version !== body.version) fail(409, 'A ameaça mudou. Reabra o registro antes de confirmar.');
        if (action) return checked(() => saveHealth(current, user, body));
        if (method === 'DELETE') {
          sql('UPDATE threat_models SET archived=1,version=version+1,updated_at=? WHERE id=?').run(now(), id);
          sql('DELETE FROM campaign_creatures WHERE threat_id=?').run(id);
          return { archived: true };
        }
        const { data, photo, thumb } = checked(() => normalize(body.data));
        sql('UPDATE threat_models SET name=?,data=?,image=?,thumb=?,version=version+1,updated_at=? WHERE id=?').run(data.name, JSON.stringify(data), photo, thumb, now(), id);
        return full(find.get(id));
      });
      for (const { campaign_id } of sql('SELECT campaign_id FROM campaign_creatures WHERE threat_id=?').all(id)) emit(campaign_id);
      return json(res, 200, result);
    }
    fail(404, 'Rota do bestiário indisponível.');
  }

  function modelRoll(model, body, phase) {
    if (body.kind === 'attribute' && rules.motor.keys.includes(body.key)) return rules.rollCheck(creatures.attribute(model, body.key, phase));
    if (body.kind === 'skill') {
      const skill = model.skills.find((row) => row.key === body.key);
      if (skill) return creatures.rollSkill(model, skill, phase);
    }
    if (body.kind === 'presence') {
      const p = phase?.presence || model.presence;
      if (p.enabled && p.formula) return creatures.rollDamage([{ formula: p.formula, type: p.type }]);
    }
    if (body.kind === 'action') {
      const action = model.actions.find((row) => row.key === body.key);
      if (action) return { test: action.test ? rules.rollFormula(action.test) : rules.rollCheck(action.pool ?? creatures.attribute(model, action.attr, phase), action.bonus), damage: creatures.rollDamage(action.damage), action: action.name };
    }
    throw new Error('Rolagem indisponível.');
  }

  function campaignList(id) {
    return sql('SELECT t.id,t.version,t.updated_at,t.name,t.data,length(t.image)>0 AS image FROM campaign_creatures c JOIN threat_models t ON t.id=c.threat_id WHERE c.campaign_id=? AND t.archived=0 ORDER BY t.name COLLATE NOCASE').all(id).map(summary);
  }
  function snapshot(id, modelId, forEncounter = false) {
    const row = idPattern.test(modelId || '') && getBinding.get(id, modelId) && find.get(modelId);
    if (!row) fail(404, 'Esta ameaça não está vinculada à campanha.');
    const data = { id: row.id, ...decode(row), image: row.image };
    if (!forEncounter || !data.image && !data.phases.some((phase) => phase.image)) return data;
    sql('INSERT OR IGNORE INTO encounter_creature_media VALUES(?,?,?,?,?)').run(randomUUID(), id, row.id, row.version, JSON.stringify({ main: data.image, phases: data.phases.map(({ image }) => image) }));
    const mediaId = sql('SELECT id FROM encounter_creature_media WHERE campaign_id=? AND source_id=? AND model_version=?').get(id, row.id, row.version).id;
    const path = `/api/platform/campaigns/${id}/creature-image/${mediaId}`;
    return { ...data, mediaId, image: data.image ? path : '', phases: data.phases.map((phase, index) => ({ ...phase, image: phase.image ? `${path}?phase=${index}` : '' })) };
  }
  function modelImage(campaign, model, phase) {
    if (!model.mediaId) return model.phases[phase]?.image || model.image;
    const saved = sql('SELECT data FROM encounter_creature_media WHERE id=? AND campaign_id=?').get(model.mediaId, campaign);
    const value = saved ? JSON.parse(saved.data) : {};
    return value.phases?.[phase] || value.main || '';
  }
  function revelations(id) {
    return sql('SELECT id,data,length(image)>0 AS has_image,at FROM threat_revelations WHERE campaign_id=? ORDER BY at DESC LIMIT 25').all(id)
      .map((row) => ({ id: row.id, at: row.at, ...JSON.parse(row.data), ...(row.has_image ? { image: revealUrl(id, row.id) } : {}) }));
  }

  function presenceList(id, user, master) {
    const state = requireTable().encounterState(id);
    const active = state.status === 'active' ? new Set(state.participants.map((item) => item.id)) : new Set();
    const entries = sql(`SELECT c.id,c.state,c.result,c.data,c.at,c.character_id,c.instance_id,c.sheet_id FROM threat_presence_checks c
      JOIN campaign_agents a ON a.campaign_id=c.campaign_id AND a.character_id=c.character_id AND a.sheet_id=c.sheet_id
      WHERE c.campaign_id=? AND (?=1 OR c.owner_id=?) ORDER BY c.at DESC LIMIT 100`).all(id, Number(master), user.id);
    return entries.filter((row) => master || row.state !== 'immune').map(({ data, result, instance_id, sheet_id, ...row }) => {
      const saved = JSON.parse(data);
      if (row.state === 'pending' && (!active.has(instance_id) || !active.has(sheet_id))) row.state = 'expired';
      return { ...row, agent: saved.agent, dt: saved.presence.dt, skill: saved.presence.skill, ...(master ? { source: saved.source } : {}), result: result ? JSON.parse(result) : null };
    });
  }

  function startPresence(id, user, body) {
    return transaction(() => {
      const state = requireTable().encounterState(id);
      const entry = state.participants.find((item) => item.id === body.instanceId && item.model);
      if (state.status !== 'active' || !entry || entry.hp.current === 0) fail(409, 'Selecione uma criatura ativa no encontro.');
      const config = entry.model.phases[entry.phase]?.presence || entry.model.presence;
      if (!config.enabled) fail(422, 'A criatura não tem presença perturbadora ativa.');
      const targets = sql(`SELECT a.sheet_id,a.character_id,c.owner_id,c.data FROM campaign_agents a JOIN characters c ON c.id=a.character_id JOIN campaign_members m ON m.campaign_id=a.campaign_id AND m.profile_id=c.owner_id WHERE a.campaign_id=?`).all(id)
        .filter((target) => state.participants.some((item) => item.kind === 'agent' && item.id === target.sheet_id));
      if (!targets.length) fail(409, 'Adicione agentes vinculados ao encontro.');
      const save = sql('INSERT OR IGNORE INTO threat_presence_checks(id,campaign_id,instance_id,sheet_id,character_id,owner_id,data,state,at) VALUES(?,?,?,?,?,?,?,?,?)');
      const timestamp = now();
      for (const target of targets) {
        const data = JSON.parse(target.data);
        const immune = config.nex !== null && rules.effectiveNex(data) >= config.nex;
        const value = { agent: data.identity.name, source: entry.name, presence: config, requestOnly: body.requestOnly === true };
        save.run(randomUUID(), id, entry.id, target.sheet_id, target.character_id, target.owner_id, JSON.stringify(value), immune ? 'immune' : 'pending', timestamp);
      }
      audit(user.id, id, 'Presença perturbadora solicitada', { source: entry.name }, null, true);
      return presenceList(id, user, true);
    });
  }

  function answerPresence(id, checkId, user, body, damageRules) {
    return transaction(() => {
      const check = sql(`SELECT p.*,c.data AS character FROM threat_presence_checks p JOIN campaign_agents a ON a.campaign_id=p.campaign_id AND a.character_id=p.character_id AND a.sheet_id=p.sheet_id JOIN characters c ON c.id=p.character_id WHERE p.id=? AND p.campaign_id=? AND c.owner_id=?`).get(checkId, id, user.id);
      if (!check || check.state === 'immune') fail(404, 'Teste indisponível.');
      if (check.state !== 'pending') return { state: check.state, result: check.result && JSON.parse(check.result) };
      if (body.decline === true) {
        sql("UPDATE threat_presence_checks SET state='declined' WHERE id=?").run(checkId);
        return { state: 'declined', result: null };
      }
      if (body.accept !== true) fail(422, 'Confirme o teste e a aplicação dos efeitos.');
      const state = requireTable().encounterState(id);
      if (state.status !== 'active' || !state.participants.some((item) => item.id === check.instance_id) || !state.participants.some((item) => item.id === check.sheet_id)) fail(409, 'O encontro deste teste foi encerrado.');
      const saved = JSON.parse(check.data);
      const outcome = checked(() => requireTable().resolvePresence(check.sheet_id, JSON.parse(check.character), saved.presence, saved.requestOnly, user.id, damageRules));
      sql("UPDATE threat_presence_checks SET state='resolved',result=? WHERE id=?").run(JSON.stringify(outcome), checkId);
      return { state: 'resolved', result: outcome };
    });
  }

  function campaignRoute(req, res, context, body) {
    const { id, action, target, user, master, row, cfg } = context;
    if (!['creatures', 'revelations', 'reveal-image', 'creature-image', 'presence-threat', 'presence-answer', 'threat-roll'].includes(action)) return false;
    const method = req.method;
    if (row.archived) fail(404, 'Recurso indisponível nesta campanha.');
    if (action === 'reveal-image' && method === 'GET') return sendImage(res, sql('SELECT image FROM threat_revelations WHERE campaign_id=? AND id=?').get(id, target)?.image);
    if (action === 'revelations' && method === 'GET') return json(res, 200, { items: revelations(id) });
    if (action === 'presence-threat' && method === 'GET') return json(res, 200, { items: presenceList(id, user, master) });
    if (action === 'presence-answer' && target && method === 'POST') {
      const result = answerPresence(id, target, user, body, cfg.damageRules);
      emit(id, user.id);
      return json(res, 200, result);
    }
    if (!master) fail(403, 'A operação é exclusiva do mestre.');
    if (action === 'creature-image' && method === 'GET') {
      const media = sql('SELECT data FROM encounter_creature_media WHERE id=? AND campaign_id=?').get(target, id);
      const phase = new URL(req.url, 'http://localhost').searchParams.get('phase');
      const value = media ? JSON.parse(media.data) : {};
      return sendImage(res, phase === null ? value.main : value.phases?.[Number(phase)]);
    }
    if (action === 'creatures') {
      if (method === 'GET') return json(res, 200, target ? snapshot(id, target) : { items: campaignList(id) });
      if (method === 'POST') {
        const model = owned(text(body.threatId, 36), user);
        transaction(() => { sql('INSERT OR IGNORE INTO campaign_creatures VALUES(?,?)').run(id, model.id); audit(user.id, id, 'Ameaça vinculada', { name: model.name }, null, true); });
        emit(id);
        return json(res, 200, { items: campaignList(id) });
      }
      if (method === 'DELETE' && target) {
        transaction(() => { sql('DELETE FROM campaign_creatures WHERE campaign_id=? AND threat_id=?').run(id, target); audit(user.id, id, 'Ameaça desvinculada', {}, null, true); });
        emit(id);
        return json(res, 200, { items: campaignList(id) });
      }
    }
    if (action === 'threat-roll' && target && method === 'POST') {
      const entry = requireTable().encounterState(id).participants.find((item) => item.id === target && item.model);
      const model = entry?.model || snapshot(id, target);
      return json(res, 200, checked(() => modelRoll(model, body, entry?.model.phases[entry.phase])));
    }
    if (action === 'presence-threat' && method === 'POST') {
      const result = startPresence(id, user, body);
      emit(id);
      return json(res, 201, { items: result });
    }
    if (action === 'revelations' && method === 'POST') {
      const entry = requireTable().encounterState(id).participants.find((item) => item.id === body.id && item.model);
      const model = entry?.model || snapshot(id, body.id);
      const phase = entry?.model.phases[entry.phase];
      const selected = Array.isArray(body.fields) ? body.fields : [];
      const data = {};
      for (const field of ['name', 'description', 'type', 'size', 'element', 'appearance']) if (selected.includes(field)) data[field] = field === 'name' ? phase?.title || model.name : model[field];
      const photo = selected.includes('image') ? modelImage(id, model, entry?.phase) : '';
      if (!photo && !Object.values(data).some(Boolean)) fail(422, 'Escolha ao menos uma informação disponível para revelar.');
      const revealId = randomUUID();
      transaction(() => { sql('INSERT INTO threat_revelations VALUES(?,?,?,?,?)').run(revealId, id, JSON.stringify(data), photo, now()); audit(user.id, id, 'Criatura revelada', {}, null, true); });
      emit(id);
      return json(res, 201, { items: revelations(id) });
    }
    if (action === 'revelations' && target && method === 'DELETE') {
      sql('DELETE FROM threat_revelations WHERE campaign_id=? AND id=?').run(id, target);
      emit(id);
      return json(res, 200, { items: revelations(id) });
    }
    fail(404, 'Rota das ameaças indisponível.');
  }

  migrate();
  return { route, campaignRoute, campaignList, snapshot, normalize, insert };
}

module.exports = { createBestiary };
