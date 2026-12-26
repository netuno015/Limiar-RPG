'use strict';

const { randomUUID } = require('node:crypto');
const { crc32, inflateSync } = require('node:zlib');
const { newToken, digest, TOKEN, profileView } = require('./contas.cjs');
const rules = require('./assent/regras.js');
const classes = require('./assent/classes.js');
const attackRules = require('./assent/ataques.js');
const mechanics = rules.mechanics;
const { motor, rituals } = rules;
const themes = require('./assent/temas.js');
const { createBestiary } = require('./bestiario.cjs');
const { inviteOrigin } = require('./infraestrutura.cjs');

const ident = /^[a-f0-9-]{36}$/;
const string = (value, max = 4000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const settingsDefaults = { visibleSheets: false, playerInvites: false, playerTurns: false, playerLink: true, progression: null, tableNotes: '', damageRules: null, pointsLabel: 'PD', metersPerSquare: 1.5 };

function image(value) {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 650000) throw new Error('A imagem precisa ter até 480 KB.');
  const format = value.match(/^data:image\/(jpeg|png|webp);base64,([\w+/]+=*)$/);
  if (!format) throw new Error('Use uma imagem JPEG, PNG ou WebP.');
  const bytes = Buffer.from(format[2], 'base64');
  const valid = { jpeg: bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255, png: bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')), webp: bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' };
  if (!valid[format[1]]) throw new Error('A imagem informada não é válida.');
  return value;
}

function wallpaper(value) {
  image(value);
  const bytes = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
  let width;
  let height;
  if (value.startsWith('data:image/png') && bytes.length >= 33 && bytes.toString('ascii', 12, 16) === 'IHDR') {
    width = bytes.readUInt32BE(16); height = bytes.readUInt32BE(20);
  } else if (value.startsWith('data:image/webp') && bytes.length >= 30) {
    const format = bytes.toString('ascii', 12, 16);
    if (format === 'VP8X') { width = 1 + bytes.readUIntLE(24, 3); height = 1 + bytes.readUIntLE(27, 3); }
    if (format === 'VP8 ' && bytes.readUIntLE(23, 3) === 0x2a019d) { width = bytes.readUInt16LE(26) & 0x3fff; height = bytes.readUInt16LE(28) & 0x3fff; }
    if (format === 'VP8L' && bytes[20] === 0x2f) { const size = bytes.readUInt32LE(21); width = 1 + (size & 0x3fff); height = 1 + (size >>> 14 & 0x3fff); }
  } else if (value.startsWith('data:image/jpeg')) {
    const frames = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf];
    let offset = 2;
    while (offset + 8 < bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1];
      if (marker === 0xff) { offset++; continue; }
      const size = bytes.readUInt16BE(offset + 2);
      if (size < 2 || offset + 2 + size > bytes.length || marker === 0xda) break;
      if (frames.includes(marker) && size >= 8) { height = bytes.readUInt16BE(offset + 5); width = bytes.readUInt16BE(offset + 7); break; }
      offset += 2 + size;
    }
  }
  if (!width || !height || width > 1920 || height > 1080) throw new Error('O wallpaper precisa ter dimensões válidas de até 1920 × 1080.');
  return value;
}

function creatureImage(value) {
  if (!value) return '';
  wallpaper(value);
  const bytes = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
  const invalid = () => { throw new Error('A imagem da ameaça está incompleta ou corrompida.'); };
  if (value.startsWith('data:image/jpeg')) {
    if (bytes.at(-2) !== 255 || bytes.at(-1) !== 217 || !bytes.includes(Buffer.from([255, 218]))) invalid();
  } else if (value.startsWith('data:image/webp')) {
    if (bytes.readUInt32LE(4) + 8 !== bytes.length) invalid();
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const size = bytes.readUInt32LE(offset + 4);
      offset += 8 + size + (size % 2);
    }
    if (offset !== bytes.length) invalid();
  } else {
    let offset = 8;
    let ended = false;
    const chunks = [];
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset);
      const end = offset + 8 + length;
      if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end)) invalid();
      const type = bytes.toString('ascii', offset + 4, offset + 8);
      if (offset === 8 && (type !== 'IHDR' || length !== 13)) invalid();
      if (type === 'IDAT') chunks.push(bytes.subarray(offset + 8, end));
      if (type === 'IEND') { ended = length === 0 && end + 4 === bytes.length; break; }
      offset = end + 4;
    }
    if (!ended || !chunks.length) invalid();
    try { if (!inflateSync(Buffer.concat(chunks), { maxOutputLength: 17000000 }).length) invalid(); }
    catch { invalid(); }
  }
  return value;
}

function equipmentValues(item) {
  const { name, modifier, attribute, defense, carryBonus } = item;
  return { name, modifier, attribute, defense, carryBonus };
}

function cleanCharacter(raw, previous = {}) {
  if (!raw?.identity || !string(raw.identity.name, 120)) throw new Error('Informe o nome do agente.');
  if (raw.hpMax != null && (!Number.isInteger(raw.hpMax) || raw.hpMax < 1 || raw.hpMax > 999)) throw new Error('A Vida máxima precisa estar entre 1 e 999.');
  const simple = (keys, input) => Object.fromEntries(keys.map((key) => [key, string(input?.[key])]));
  for (const [key, value] of Object.entries(raw.attributes || {})) if (motor.keys.includes(key)) motor.integer(value, 0, 99, key);
  if (raw.progress?.level === 0 && previous.progress?.level !== 0) throw new Error('O nível inicial é 1.');
  const records = (key, clean) => Array.isArray(raw[key]) ? raw[key].slice(0, 200).filter((item) => string(item?.name, 120)).map((item) => clean({ ...item, id: motor.safeId(item.id) ? item.id : randomUUID() })) : [];
  const sets = {
    abilities: records('abilities', (item) => motor.ability(item, rituals.rich, rituals.fromPlain)),
    rituals: records('rituals', (item) => rituals.normalize(item, rules.parseDice, image)),
    inventory: records('inventory', (item) => motor.inventoryItem(item, previous.inventory?.some((record) => record.id === item.id && record.weight === item.weight))),
  };
  if (new Set(sets.inventory.map((item) => item.id)).size !== sets.inventory.length) throw new Error('Há equipamentos com o mesmo identificador.');
  const core = rules.normalizeResourceSheet({ ...raw, ...sets });
  for (const item of sets.inventory) {
    if (Object.hasOwn(core.combat.equipment, item.id) && item.effects.some((effect) => effect.target === 'skill')) {
      Object.assign(core.combat.equipment[item.id], equipmentValues(item));
    }
  }
  const attacks = Array.isArray(raw.attacks) ? raw.attacks.slice(0, 200).filter((item) => string(item?.name, 120)).map((item) => {
    const data = mechanics.weapon({ ...item, photo: image(item.photo) }, rules.parseDice, { strict: Boolean(item.components) });
    if (!data.id) data.id = randomUUID();
    return data;
  }) : [];
  const combatAttacks = attackRules.normalizeList(Object.hasOwn(raw, 'combatAttacks') ? raw.combatAttacks : previous.combatAttacks, attacks, image, true);
  const skills = Object.fromEntries(Object.entries(raw.skills || {}).filter(([key]) => /^[a-z]{1,30}$/.test(key)).slice(0, 40).map(([key, skill]) => [key, {
    training: Number.isInteger(skill?.training) ? Math.max(0, Math.min(99, skill.training)) : 0,
    others: Number.isInteger(skill?.others) ? Math.max(-99, Math.min(99, skill.others)) : 0,
    ...(Number.isInteger(skill?.manualTraining) ? { manualTraining: Math.max(0, Math.min(99, skill.manualTraining)), manualSource: string(skill.manualSource, 80) } : {}),
  }]));
  return { ...core, ...simple(['description', 'appearance', 'notes', 'personality'], raw), ...sets, attacks, skills: mechanics.skillTraining(skills, core.identity.class, rules.trainingIntellect(core), core.trainingPlan),
    identity: { ...core.identity, ...simple(['origin', 'player', 'age'], raw.identity), avatar: image(raw.identity.avatar) },
    progress: { ...core.progress, m: Number(raw.progress?.m) || 9, q: Number(raw.progress?.q) || 6 },
    classChoices: classes.normalizeChoices(Object.hasOwn(raw, 'classChoices') ? raw.classChoices : previous.classChoices, true),
    ...(['sangue','morte','energia','conhecimento'].includes(raw.affinity) ? { affinity: raw.affinity } : {}),
    combatAttacks,
    defense: { equipment: Number(raw.defense?.equipment) || 0, others: Number(raw.defense?.others) || 0 },
    text: simple(['protection', 'resistances', 'proficiencies'], raw.text), accent: string(raw.accent, 20),
    skillFavorites: Array.isArray(raw.skillFavorites) ? raw.skillFavorites.filter((key) => /^[a-z]{1,30}$/.test(key)).slice(0, 40) : [],
    loadAdjustment: mechanics.loadAdjustment(raw), loadPenalty: Number.isInteger(raw.loadPenalty) ? Math.max(0, Math.min(99, raw.loadPenalty)) : 2 };
}

function createPlatform({ db, transaction, ApiError, json, bodyOf, rateLimit, accounts, publicUrl, requireTable, report, now = Date.now }) {
  const clients = new Set();
  const presence = new Map();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?');
  const membership = db.prepare('SELECT * FROM campaign_members WHERE campaign_id = ? AND profile_id = ?');
  const character = db.prepare('SELECT * FROM characters WHERE id = ?');
  const linked = db.prepare('SELECT * FROM campaign_agents WHERE character_id = ?');
  const actor = db.prepare('SELECT name FROM profiles WHERE id = ?');
  const sql = (source) => db.prepare(source);
  const fail = (status, message, code, data) => { throw new ApiError(status, message, code, data); };
  const integer = (value, min, max, label) => {
    if (!Number.isInteger(value) || value < min || value > max) fail(422, `${label} precisa estar entre ${min} e ${max}.`);
    return value;
  };
  const checked = (operation) => {
    try { return operation(); } catch (error) { if (error instanceof ApiError) throw error; fail(422, error.message); }
  };
  const config = (row) => ({ ...settingsDefaults, ...JSON.parse(row.settings) });
  const isMaster = (member) => member.role === 'master';
  const status = (id, session) => {
    const current = presence.get(id);
    if (!current || now() - current.at > 80000) return 'offline';
    return current.away ? 'away' : session === 'active' ? 'session' : 'online';
  };

  function requireMember(id, user, restricted) {
    const member = membership.get(id, user.id);
    const row = member && campaign.get(id);
    if (!row || (restricted && !isMaster(member))) fail(403, 'Você não tem acesso a esta operação da campanha.');
    return { member, row };
  }
  function owned(id, user) {
    const row = character.get(id);
    if (!row || row.owner_id !== user.id) fail(404, 'Ficha indisponível.');
    return row;
  }
  function emit(campaignId, userId, revoked = false) {
    if (!clients.size) return;
    const data = JSON.stringify({ campaignId });
    for (const client of clients) {
      try {
        if (client.campaignId && campaignId && client.campaignId !== campaignId) continue;
        if (!accounts.get(client.req, false)) { client.res.end(); continue; }
        if (userId && client.id === userId && revoked) client.res.write(`event: change\ndata: ${JSON.stringify({ campaignId, revoked: true })}\n\n`);
        else if ((userId && client.id === userId) || (campaignId && membership.get(campaignId, client.id))) client.res.write(`event: change\ndata: ${data}\n\n`);
        if (client.res.writableNeedDrain) client.res.destroy();
      } catch {
        report('events', false);
        client.res.destroy();
      }
    }
  }
  function audit(userId, campaignId, kind, detail, characterId = null, privateLog = false) {
    sql('INSERT INTO platform_audit(campaign_id,actor_id,character_id,kind,detail,private,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(campaignId, userId, characterId, kind, JSON.stringify(detail), Number(privateLog), now());
  }
  function notice(id, campaignId, kind, message) {
    sql('INSERT INTO notifications(id,profile_id,campaign_id,kind,message,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(), id, campaignId, kind, message, now());
  }
  const bestiary = createBestiary({ db, transaction, fail, checked, json, image: creatureImage, requireTable, emit, audit, now });
  function summary(row, member) {
    const count = sql('SELECT count(*) AS n FROM campaign_members WHERE campaign_id = ?').get(row.id).n;
    return { id: row.id, name: row.name, description: row.description, cover: row.cover, capacity: row.capacity, privacy: row.privacy,
      master: actor.get(row.owner_id)?.name, role: member.role, favorite: Boolean(member.favorite), archived: Boolean(row.archived),
      membersCount: count, since: row.created_at, updated: row.updated_at, session: row.session_state, startedAt: row.started_at, elapsed: row.elapsed, version: row.version };
  }
  function agentView(row, full = false) {
    const data = JSON.parse(row.data);
    return { id: row.id, sourceId: row.source_id, version: row.version, name: data.identity.name, className: data.identity.class, avatar: data.identity.avatar,
      player: actor.get(row.owner_id)?.name || data.identity.player, owner: row.owner_id, level: data.progress.level, nex: data.progress.nex, origin: data.identity.origin || '',
      ...(row.binding_id ? { campaignId: row.binding_id, campaignName: row.binding_name } : {}),
      linkedAt: row.linked_at, ...(full ? { data: { ...data, id: row.id, identity: { ...data.identity, player: actor.get(row.owner_id)?.name || data.identity.player } } } : {}) };
  }
  function campaignView(row, member) {
    const cfg = config(row);
    const master = isMaster(member);
    const agents = sql('SELECT c.*,l.linked_at,g.granted_at FROM campaign_agents l JOIN characters c ON c.id=l.character_id LEFT JOIN campaign_agent_edit_grants g USING(campaign_id,character_id) WHERE l.campaign_id = ? ORDER BY l.linked_at').all(row.id)
      .map((agent) => {
        const own = agent.owner_id === member.profile_id;
        const canRead = own || master && !row.archived;
        const { id, name, avatar, owner, className, player, level, nex, origin } = agentView(agent);
        const common = { id, name, avatar, owner, className, player, own, status: status(owner, row.session_state), canRead };
        if (!canRead) return common;
        const data = JSON.parse(agent.data);
        return { ...common, level, nex: rules.effectiveNex(data), origin, resources: rules.resourceValues(data), conditions: (data.combat?.conditions || []).map(({ name, turns }) => ({ name, turns })), canEdit: own || Boolean(agent.granted_at), grantsMaster: Boolean(agent.granted_at) };
      });
    const members = sql(`SELECT p.id,p.name,p.avatar,m.role,m.joined_at FROM campaign_members m JOIN profiles p ON p.id=m.profile_id
      WHERE m.campaign_id=? ORDER BY m.joined_at,p.name`).all(row.id).map((item) => ({ ...item, status: status(item.id, row.session_state), agents: agents.filter((a) => a.owner === item.id).map(({ name }) => name) }));
    const events = sql(`SELECT a.id,p.name AS actor,a.kind,a.detail,a.created_at AS at FROM platform_audit a JOIN profiles p ON p.id=a.actor_id
      WHERE a.campaign_id=? AND (a.private=0 OR ?=1) ORDER BY a.id DESC LIMIT 50`).all(row.id, Number(master && !row.archived)).map((entry) => {
        const detail = JSON.parse(entry.detail);
        return { ...entry, detail: master && !row.archived ? detail : { ...(typeof detail.agent === 'string' ? { agent: detail.agent } : {}), ...(entry.kind === 'Aviso publicado' ? { message: detail.message } : {}) } };
      });
    return { ...summary(row, member), members, agents, events, notes: row.shared_notes, settings: master ? { ...cfg, visibleSheets: false } : { tableNotes: cfg.tableNotes, playerLink: cfg.playerLink, pointsLabel: cfg.pointsLabel },
      ...(master ? { secretNotes: row.secret_notes, threats: row.archived ? [] : bestiary.campaignList(row.id) } : {}), canInvite: master || cfg.playerInvites, canControl: master || cfg.playerTurns };
  }
  function saveConfig(input, previous = settingsDefaults) {
    const next = { ...previous };
    for (const key of ['playerInvites', 'playerTurns', 'playerLink']) if (typeof input?.[key] === 'boolean') next[key] = input[key];
    next.visibleSheets = false;
    if (Object.hasOwn(input || {}, 'progression')) next.progression = input.progression == null ? null : checked(() => rules.progression.validateRules(input.progression));
    if (Object.hasOwn(input || {}, 'damageRules')) next.damageRules = checked(() => mechanics.damageRules(input.damageRules));
    if (typeof input?.tableNotes === 'string') next.tableNotes = string(input.tableNotes);
    if (['PD', 'PE'].includes(input?.pointsLabel)) next.pointsLabel = input.pointsLabel;
    if (Object.hasOwn(input || {}, 'metersPerSquare')) {
      if (typeof input.metersPerSquare !== 'number' || !Number.isFinite(input.metersPerSquare) || input.metersPerSquare < .01 || input.metersPerSquare > 1000) fail(422, 'Informe uma escala de 0,01 a 1.000 metros por quadrado.');
      next.metersPerSquare = input.metersPerSquare;
    }
    return next;
  }
  function makeCampaign(user, body) {
    const name = string(body.name, 120);
    if (!name) fail(422, 'Informe um nome para a campanha.');
    const id = randomUUID();
    sql(`INSERT INTO campaigns(id,owner_id,name,description,cover,capacity,privacy,settings,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)`)
      .run(id, user.id, name, string(body.description), checked(() => image(body.cover)), integer(body.capacity ?? 6, 1, 100, 'Limite de participantes'), body.privacy === 'public' ? 'public' : 'private', JSON.stringify(saveConfig(body.settings)), now(), now());
    sql('INSERT INTO campaign_members(campaign_id,profile_id,role,joined_at) VALUES(?,?,?,?)').run(id, user.id, 'master', now());
    audit(user.id, id, 'Campanha criada', {});
    return id;
  }

  function updateCharacter(row, raw, auditUser = row.owner_id) {
    const before = JSON.parse(row.data);
    const data = checked(() => cleanCharacter(raw, before));
    if (JSON.stringify(data) === row.data) return character.get(row.id);
    sql('UPDATE characters SET data=?,version=version+1,updated_at=? WHERE id=?').run(JSON.stringify(data), now(), row.id);
    const link = linked.get(row.id);
    if (link) {
      audit(auditUser, link.campaign_id, 'Ficha atualizada', { agent: data.identity.name, before: rules.resourceValues(before), after: rules.resourceValues(data) }, row.id);
    }
    return character.get(row.id);
  }

  function onSheet(sheetId, core, event, actorId) {
    const link = sql('SELECT * FROM campaign_agents WHERE sheet_id = ?').get(sheetId);
    if (!link) return;
    const row = character.get(link.character_id);
    const old = JSON.parse(row.data);
    const data = { ...old, ...core, identity: { ...old.identity, ...core.identity }, progress: { ...old.progress, ...core.progress },
      skills: mechanics.skillTraining(old.skills, core.identity.class, rules.trainingIntellect(core), core.trainingPlan) };
    sql('UPDATE characters SET data=?,version=version+1,updated_at=? WHERE id=?').run(JSON.stringify(data), now(), row.id);
    const detail = { agent: data.identity.name, source: event?.operation || event?.scope, before: rules.resourceValues(old), after: rules.resourceValues(data) };
    audit(actorId || row.owner_id, link.campaign_id, 'Recursos atualizados', detail, row.id);
    queueMicrotask(() => emit(link.campaign_id));
  }

  function connectCharacter(row, member, data, user) {
    const agent = owned(data.characterId, user);
    const existing = linked.get(agent.id);
    if (existing) fail(409, existing.campaign_id === row.id ? 'A ficha já está nesta campanha.' : 'A ficha já está vinculada a outra campanha. Duplique a ficha para usá-la em outra mesa.');
    const request = data.notification && sql('SELECT * FROM notifications WHERE id=? AND profile_id=? AND campaign_id=? AND kind=? AND state=?').get(data.notification, user.id, row.id, 'agent', 'open');
    if (!isMaster(member) && !config(row).playerLink && !request) fail(403, 'Aguarde uma solicitação do mestre para vincular a ficha.');
    const original = JSON.parse(agent.data);
    const { progression: tableRules, pointsLabel } = config(row);
    const projection = tableRules ? rules.applyResourceCommand(original, { kind: 'progression', patch: { progressionRules: tableRules } }).sheet : original;
    if (tableRules || original.pointsLabel !== pointsLabel) updateCharacter(agent, { ...original, ...projection, pointsLabel, identity: original.identity, progress: { ...original.progress, ...projection.progress } });
    sql('INSERT INTO campaign_agents(campaign_id,character_id,linked_at) VALUES(?,?,?)').run(row.id, agent.id, now());
    if (request) {
      sql("UPDATE notifications SET state='read' WHERE id=?").run(request.id);
      notice(row.owner_id, row.id, 'notice', `${user.name} vinculou ${original.identity.name}.`);
    }
    audit(user.id, row.id, 'Agente vinculado', { agent: original.identity.name }, agent.id);
  }

  function setPresence(user, away) {
    const previous = presence.get(user.id);
    presence.set(user.id, { at: now(), away });
    if (previous?.away !== away || now() - previous.at > 80000) {
      for (const { campaign_id } of sql('SELECT campaign_id FROM campaign_members WHERE profile_id=?').all(user.id)) emit(campaign_id);
    }
  }
  function keepAlive() {
    for (const client of clients) {
      if (!accounts.get(client.req, false)) client.res.end();
      else client.res.write('event: heartbeat\ndata: {}\n\n');
    }
    for (const [id, entry] of presence) if (now() - entry.at > 80000) {
      presence.delete(id);
      for (const { campaign_id } of sql('SELECT campaign_id FROM campaign_members WHERE profile_id=?').all(id)) emit(campaign_id);
    }
  }
  let heartbeat;
  function subscribe(client) {
    clients.add(client);
    if (!heartbeat) {
      heartbeat = setInterval(() => {
        try { keepAlive(); report('events', true); }
        catch { report('events', false); for (const { res } of clients) res.end(); }
      }, 15000);
      heartbeat.unref();
    }
    report('events', true);
    client.res.once('close', () => {
      clients.delete(client);
      if (!clients.size) {
        clearInterval(heartbeat);
        heartbeat = null;
        presence.clear();
      }
    });
  }

  async function route(req, res, url) {
    const path = url.pathname.slice('/api/platform/'.length);
    const method = req.method;
    if (method === 'GET' && path.startsWith('invites/') && !accounts.get(req, false)) {
      rateLimit(`invite-preview:${req.clientIp}`, 25);
      const token = path.slice(8);
      const live = TOKEN.test(token) && sql(`SELECT 1 FROM campaign_invites i JOIN campaigns c ON c.id=i.campaign_id WHERE i.key_hash=?
        AND i.revoked=0 AND c.archived=0 AND i.uses<i.capacity AND i.expires_at>?`).get(digest(token), now());
      if (!live) fail(410, 'O convite expirou, foi revogado ou atingiu o limite de usos.');
      return json(res, 200, { valid: true });
    }
    if (method !== 'GET') accounts.sameOrigin(req);
    const user = accounts.get(req);
    rateLimit(`platform:${user.id}`, 160);
    if (method === 'GET' && path === 'events') {
      const campaignId = url.searchParams.get('campaign');
      if (campaignId) requireMember(campaignId, user);
      requireTable();
      if (clients.size >= 150 || [...clients].filter((client) => client.id === user.id).length >= 4) fail(429, 'Limite de conexões atingido.');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
      subscribe({ req, res, id: user.id, campaignId });
      res.on('error', () => res.destroy());
      res.write('event: ready\ndata: {}\n\n');
      return;
    }
    const body = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) ? await bodyOf(req, path === 'appearance' ? themes.libraryLimit + 55000 : 1600000) : {};
    if (/^threats(?:\/|$)/.test(path)) {
      if (bestiary.route(req, res, path, user, body) === false) fail(404, 'Rota do bestiário indisponível.');
      return;
    }
    if (path === 'appearance' && ['GET', 'PUT'].includes(method)) {
      const current = () => {
        const entry = sql('SELECT version,data FROM account_appearance WHERE profile_id=?').get(user.id);
        return entry ? { version: entry.version, library: JSON.parse(entry.data) } : { version: 0, library: themes.empty() };
      };
      if (method === 'GET') return json(res, 200, current());
      const library = checked(() => themes.validateLibrary(body.library, wallpaper));
      return json(res, 200, transaction(() => {
        const existing = current();
        if (body.version !== existing.version) fail(409, 'Seus temas mudaram em outro dispositivo.', 'STALE_APPEARANCE', { current: existing });
        const version = existing.version + 1;
        sql('INSERT INTO account_appearance(profile_id,version,data) VALUES(?,?,?) ON CONFLICT(profile_id) DO UPDATE SET version=excluded.version,data=excluded.data').run(user.id, version, JSON.stringify(library));
        return { version, library };
      }));
    }
    if (path === 'presence' && method === 'POST') {
      requireTable();
      setPresence(user, body.away === true);
      return json(res, 200, {});
    }
    if (path === 'profile' && method === 'PATCH') {
      const name = string(body.name, 80);
      if (name.length < 2) fail(422, 'Informe seu nome de exibição.');
      sql('UPDATE profiles SET name=?,avatar=? WHERE id=?').run(name, checked(() => image(body.avatar)), user.id);
      for (const { campaign_id } of sql('SELECT campaign_id FROM campaign_members WHERE profile_id=?').all(user.id)) emit(campaign_id);
      return json(res, 200, { user: profileView(accounts.get(req)) });
    }
    if (path === 'notifications' && method === 'GET') return json(res, 200, { items: sql('SELECT n.* FROM notifications n JOIN campaign_members m ON m.campaign_id=n.campaign_id AND m.profile_id=n.profile_id WHERE n.profile_id=? ORDER BY n.created_at DESC LIMIT 50').all(user.id) });
    if (path === 'notifications' && method === 'PATCH') {
      sql("UPDATE notifications SET state='read' WHERE id=? AND profile_id=?").run(string(body.id, 36), user.id);
      return json(res, 200, {});
    }
    if (path === 'characters' && method === 'GET') {
      return json(res, 200, { agents: sql('SELECT c.*,a.campaign_id AS binding_id,p.name AS binding_name FROM characters c LEFT JOIN campaign_agents a ON a.character_id=c.id LEFT JOIN campaigns p ON p.id=a.campaign_id WHERE c.owner_id=? ORDER BY c.updated_at DESC LIMIT 200').all(user.id).map((row) => agentView(row)) });
    }
    if (path === 'characters' && method === 'POST') {
      const data = checked(() => cleanCharacter(body.data));
      const source = string(body.sourceId, 100) || randomUUID();
      sql('INSERT OR IGNORE INTO characters(id,owner_id,source_id,data,updated_at) VALUES(?,?,?,?,?)').run(randomUUID(), user.id, source, JSON.stringify(data), now());
      return json(res, 201, agentView(sql('SELECT * FROM characters WHERE owner_id=? AND source_id=?').get(user.id, source), true));
    }
    const agentRoute = path.match(/^characters\/([\da-f-]{36})(?:\/(combat|rolls|actions|connection))?$/);
    if (agentRoute) {
      const [, id, action] = agentRoute;
      const row = owned(id, user);
      if (!action && method === 'GET') return json(res, 200, agentView({ ...row, binding_id: linked.get(id)?.campaign_id }, true));
      if (!action && method === 'PATCH') {
        const result = transaction(() => {
          const current = owned(id, user);
          if (current.version !== body.version) fail(409, 'A ficha foi alterada em outro lugar.', 'STALE_CHARACTER', { current: agentView(current, true) });
          return updateCharacter(current, body.data, user.id);
        });
        emit(linked.get(id)?.campaign_id, user.id);
        return json(res, 200, agentView({ ...result, binding_id: linked.get(id)?.campaign_id }, true));
      }
      let link = linked.get(id);
      if (!action && method === 'DELETE') {
        transaction(() => {
          if (row.version !== body.version) fail(409, 'A ficha mudou. Abra novamente antes de excluir.');
          if (link) { audit(user.id, link.campaign_id, 'Ficha própria excluída', { agent: JSON.parse(row.data).identity.name }, id, true); }
          sql('DELETE FROM characters WHERE id=? AND owner_id=?').run(id, user.id);
        });
        emit(link?.campaign_id, user.id);
        return json(res, 200, { deleted: true });
      }
      let bridge;
      if (link && ['connection', 'combat', 'rolls', 'actions'].includes(action)) {
        const { row: campaign } = requireMember(link.campaign_id, user);
        if (campaign.archived) fail(403, 'Campanha arquivada.');
        bridge = requireTable();
        bridge.prepare(link.campaign_id);
        link = linked.get(id);
      }
      if (action === 'connection' && method === 'GET') {
        return json(res, 200, { connection: link ? { id: link.sheet_id, tableId: link.campaign_id, platform: id, ...bridge.view(link.sheet_id) } : null });
      }
      if (link && (action === 'combat' && method === 'PATCH' || ['rolls', 'actions'].includes(action) && method === 'POST')) {
        // Em campanhas as fontes vêm do inventário e das habilidades salvas pelo dono.
        if (action === 'combat' && body.command?.patch?.catalogEffects !== undefined) fail(422, 'Atualize os efeitos no cadastro da ficha.');
        if (action === 'combat' && body.command?.kind === 'combat' && ['item-on', 'item-off', 'equip'].includes(body.command.op)) {
          const { op, id: itemId } = body.command;
          const item = JSON.parse(row.data).inventory?.find((entry) => entry.id === itemId);
          if (op !== 'equip' || Array.isArray(item?.effects) && item.effects.some((effect) => effect.target === 'skill')) {
            if (!item || item.consumable === 'sim') fail(422, 'Escolha um equipamento da própria ficha.');
            body.command = { kind: 'combat', op, id: itemId, ...equipmentValues(item) };
          }
        }
        if (action === 'actions' && body.attackMode !== undefined && !body.combatAttackId) fail(422, 'Identifique o ataque salvo na ficha.');
        const savedAction = action === 'actions' && (body.weaponId || body.ritualId || body.combatAttackId) ? (core) => {
          const data = JSON.parse(owned(id, user).data);
          const sheet = { ...data, ...core, skills: data.skills };
          if (body.combatAttackId) {
            return attackRules.command(sheet, body.combatAttackId, body.attackMode, body.difficulty, body.includeConditional);
          }
          if (body.ritualId) {
            const ritual = data.rituals?.find((item) => item.id === body.ritualId);
            if (!ritual) throw new Error('Salve o ritual na ficha antes de conjurar.');
            return rituals.cast(sheet, rituals.normalize(ritual, rules.parseDice, image), body.version || 'normal', rules, body.confirmed === true);
          }
          const found = data.attacks?.find((item) => item.id === body.weaponId);
          if (!found) throw new Error('Salve a arma na ficha antes de rolar o ataque.');
          return rules.weaponAction(sheet, found, body.difficulty ?? null, body.includeConditional === true);
        } : undefined;
        const result = bridge.play(link.sheet_id, user.id, action, body, req.headers['idempotency-key'], savedAction);
        emit(link.campaign_id);
        return json(res, 200, result);
      }
      fail(404, 'Agente indisponível nesta mesa.');
    }
    if (path === 'campaigns' && method === 'GET') {
      const entries = sql(`SELECT c.*,m.favorite,m.role FROM campaigns c JOIN campaign_members m ON c.id=m.campaign_id
        WHERE m.profile_id=? ORDER BY m.favorite DESC,c.updated_at DESC LIMIT 200`).all(user.id);
      return json(res, 200, { entries: entries.map((row) => summary(row, row)), total: sql('SELECT count(*) AS n FROM campaign_members WHERE profile_id=?').get(user.id).n });
    }
    if (path === 'campaigns/public' && method === 'GET') {
      const entries = sql(`SELECT c.* FROM campaigns c WHERE c.privacy='public' AND c.archived=0 AND NOT EXISTS
        (SELECT 1 FROM campaign_members m WHERE m.campaign_id=c.id AND m.profile_id=?) ORDER BY c.updated_at DESC LIMIT 60`).all(user.id);
      return json(res, 200, { entries: entries.map((row) => ({ ...summary(row, { role: 'public' }), description: '' })), total: entries.length });
    }
    if (path === 'campaigns' && method === 'POST') {
      const id = transaction(() => {
        const source = string(body.sourceId, 100);
        const legacy = source && sql('SELECT campaign_id FROM legacy_campaign_imports WHERE owner_id=? AND source_id=?').get(user.id, source);
        if (legacy) return legacy.campaign_id;
        const created = makeCampaign(user, body);
        if (source) sql('INSERT INTO legacy_campaign_imports(owner_id,source_id,campaign_id) VALUES(?,?,?)').run(user.id, source, created);
        return created;
      });
      emit(id, user.id);
      return json(res, 201, campaignView(campaign.get(id), membership.get(id, user.id)));
    }
    if (path.startsWith('invites/')) {
      const token = path.slice(8);
      const lookup = () => TOKEN.test(token) && sql(`SELECT i.*,c.name,c.capacity AS member_capacity,c.archived FROM campaign_invites i JOIN campaigns c ON c.id=i.campaign_id WHERE i.key_hash=?`).get(digest(token));
      const validate = (invite) => {
        if (!invite || invite.revoked || invite.archived || invite.expires_at <= now() || invite.uses >= invite.capacity) fail(410, 'O convite expirou, foi revogado ou atingiu o limite de usos.');
      };
      if (method === 'GET') {
        const invite = lookup();
        if (!(invite && membership.get(invite.campaign_id, user.id))) validate(invite);
        return json(res, 200, { id: invite.campaign_id, name: invite.name });
      }
      if (method === 'POST') {
        const id = transaction(() => {
          const invite = lookup();
          if (invite && membership.get(invite.campaign_id, user.id)) return invite.campaign_id;
          validate(invite);
          if (sql('SELECT count(*) AS n FROM campaign_members WHERE campaign_id=?').get(invite.campaign_id).n >= invite.member_capacity) fail(409, 'A campanha está lotada.');
          sql('INSERT INTO campaign_members(campaign_id,profile_id,role,joined_at) VALUES(?,?,?,?)').run(invite.campaign_id, user.id, 'player', now());
          sql('UPDATE campaign_invites SET uses=uses+1 WHERE id=?').run(invite.id);
          audit(user.id, invite.campaign_id, 'Jogador entrou', {});
          return invite.campaign_id;
        });
        emit(id, user.id);
        return json(res, 200, { id });
      }
    }
    const match = path.match(/^campaigns\/([\da-f-]{36})(?:\/(\w[\w-]*)(?:\/([\da-f-]{36}))?)?$/);
    if (!match) fail(404, 'Rota indisponível.');
    const [, id, action, target] = match;
    if (action === 'public-join' && method === 'POST') {
      transaction(() => {
        const publicCampaign = campaign.get(id);
        if (!publicCampaign || publicCampaign.archived || publicCampaign.privacy !== 'public') fail(404, 'Campanha pública indisponível.');
        if (membership.get(id, user.id)) return;
        if (sql('SELECT count(*) AS n FROM campaign_members WHERE campaign_id=?').get(id).n >= publicCampaign.capacity) fail(409, 'A campanha está lotada.');
        sql('INSERT INTO campaign_members(campaign_id,profile_id,role,joined_at) VALUES(?,?,?,?)').run(id, user.id, 'player', now());
        audit(user.id, id, 'Jogador entrou', {});
      });
      emit(id, user.id);
      return json(res, 200, { id });
    }
    const { member, row } = requireMember(id, user);
    const master = isMaster(member);
    const cfg = config(row);
    const canInvite = master || cfg.playerInvites;
    let bridge;
    if (['mesa', 'private-roll', 'presence-threat', 'presence-answer', 'threat-roll', 'revelations', 'reveal-image', 'creature-image'].includes(action)
        || (action === 'session' && method === 'PATCH' && body.mode === 'active')) {
      if (row.archived || (!master && ['private-roll', 'session', 'threat-roll'].includes(action))) fail(403, 'Acesso à mesa negado.');
      bridge = requireTable();
      bridge.prepare(id);
    }
    if (bestiary.campaignRoute(req, res, { id, action, target, user, master, row, cfg, searchParams: url.searchParams }, body) !== false) return;
    if (method === 'GET' && !action) return json(res, 200, campaignView(row, member));
    if (action === 'agent' && target && method === 'GET') {
      const agent = character.get(target);
      if (!agent || linked.get(target)?.campaign_id !== id || (agent.owner_id !== user.id && (!master || row.archived))) fail(404, 'Ficha indisponível.');
      const canEdit = agent.owner_id === user.id || Boolean(sql('SELECT 1 FROM campaign_agent_edit_grants WHERE campaign_id=? AND character_id=?').get(id, target));
      return json(res, 200, { ...agentView(agent, true), canEdit });
    }
    if (action === 'agent-permission' && target && method === 'PATCH') {
      owned(target, user);
      if (linked.get(target)?.campaign_id !== id || row.archived) fail(404, 'Vínculo indisponível.');
      transaction(() => {
        if (body.allow === true) sql('INSERT OR REPLACE INTO campaign_agent_edit_grants VALUES(?,?,?)').run(id, target, now());
        else sql('DELETE FROM campaign_agent_edit_grants WHERE campaign_id=? AND character_id=?').run(id, target);
        audit(user.id, id, body.allow === true ? 'Edição autorizada pelo proprietário' : 'Autorização de edição revogada', {}, target, true);
      });
      emit(id);
      return json(res, 200, { allow: body.allow === true });
    }
    if (action === 'agent' && target && method === 'PATCH') {
      const agent = character.get(target);
      if (!master || row.archived || !agent || linked.get(target)?.campaign_id !== id || !sql('SELECT 1 FROM campaign_agent_edit_grants WHERE campaign_id=? AND character_id=?').get(id, target)) fail(404, 'Edição da ficha indisponível.');
      const saved = transaction(() => {
        if (agent.version !== body.version) fail(409, 'A ficha foi atualizada. Abra novamente.');
        return updateCharacter(agent, body.data, user.id);
      });
      emit(id, agent.owner_id);
      return json(res, 200, { ...agentView(saved, true), canEdit: true });
    }
    if (action === 'agent' && target && method === 'DELETE') {
      const agent = character.get(target);
      const binding = linked.get(target);
      if (!agent || binding?.campaign_id !== id || (!master && agent.owner_id !== user.id)) fail(404, 'Ficha indisponível.');
      transaction(() => {
        sql('DELETE FROM campaign_agents WHERE campaign_id=? AND character_id=?').run(id, target);
        audit(user.id, id, 'Agente desvinculado', { agent: JSON.parse(agent.data).identity.name }, target);
      });
      emit(id, agent.owner_id);
      return json(res, 200, campaignView(campaign.get(id), member));
    }
    if (action === 'mesa') {
      if (row.archived) fail(403, 'A mesa desta campanha está arquivada.');
      if (method === 'GET') return json(res, 200, bridge.board(id, row.name, { master, control: master || cfg.playerTurns, owner: user.id }));
      if (method === 'PATCH' && (master || cfg.playerTurns)) {
        if (!master && !['advance'].includes(body.command?.op)) fail(403, 'A permissão do jogador cobre o avanço do turno.');
        if (body.command?.op === 'add-creature') fail(422, 'Escolha um modelo vinculado à campanha.');
        const materialize = master && body.command?.op === 'add-threat' ? (command) => ({ model: bestiary.snapshot(id, command.id, true), quantity: integer(command.quantity ?? 1, 1, 10, 'Quantidade'), op: 'add-creature' }) : undefined;
        let result;
        try { result = bridge.encounter(id, body, req.headers['idempotency-key'], user.id, cfg.damageRules, master, materialize); }
        catch (error) { if (!master && error.data?.encounter) error.data = { encounter: bridge.publicEncounter(error.data.encounter) }; throw error; }
        emit(id);
        return json(res, 200, master ? result : bridge.publicEncounter(result));
      }
    }
    if (action === 'private-roll' && method === 'POST' && master) {
      return json(res, 201, bridge.privateRoll(id, body.expression, req.headers['idempotency-key']));
    }
    if (action === 'qr' && method === 'POST' && canInvite) {
      const token = body.token;
      if (!TOKEN.test(token || '') || !sql('SELECT 1 FROM campaign_invites WHERE campaign_id=? AND key_hash=? AND revoked=0').get(id, digest(token))) fail(404, 'Convite indisponível.');
      const base = inviteOrigin(req, publicUrl);
      const link = new URL(`/convite/${token}`, base).href;
      const qr = await require('qrcode').toDataURL(link, { width: 220, margin: 2 });
      return json(res, 200, { qr, link });
    }
    if (action === 'invites' && method === 'GET' && canInvite) {
      return json(res, 200, { items: sql('SELECT id,expires_at,capacity,uses,revoked,created_at FROM campaign_invites WHERE campaign_id=? ORDER BY created_at DESC LIMIT 30').all(id) });
    }
    if (action === 'invites' && method === 'POST' && canInvite) {
      const base = inviteOrigin(req, publicUrl);
      const token = newToken();
      const inviteId = randomUUID();
      const expires = now() + integer(body.hours, 1, 720, 'Validade em horas') * 3600000;
      transaction(() => {
        sql('INSERT INTO campaign_invites(id,campaign_id,profile_id,key_hash,created_at,expires_at,capacity) VALUES(?,?,?,?,?,?,?)').run(inviteId, id, user.id, digest(token), now(), expires, integer(body.uses, 1, 100, 'Número de usos'));
        audit(user.id, id, 'Convite criado', {}, null, true);
      });
      return json(res, 201, { id: inviteId, token, expires, link: new URL(`/convite/${token}`, base).href });
    }
    if (action === 'favorite' && method === 'PATCH') {
      sql('UPDATE campaign_members SET favorite=? WHERE campaign_id=? AND profile_id=?').run(Number(body.value === true), id, user.id);
      return json(res, 200, {});
    }
    if (action === 'link' && method === 'POST') {
      transaction(() => connectCharacter(row, member, body, user));
      emit(id, row.owner_id);
      return json(res, 200, campaignView(campaign.get(id), member));
    }
    if (!master) fail(403, 'O mestre precisa autorizar esta operação.');
    let notifyUser;
    transaction(() => {
      if (!action && method === 'PATCH') {
        if (campaign.get(id).version !== body.version) fail(409, 'A campanha mudou. Reabra as configurações.');
        const next = saveConfig(body.settings, cfg);
        const name = string(body.name, 120) || row.name;
        const seat = integer(body.capacity ?? row.capacity, 1, 100, 'Limite de participantes');
        if (seat < sql('SELECT count(*) AS n FROM campaign_members WHERE campaign_id=?').get(id).n) fail(422, 'O limite não pode ser inferior ao número atual de participantes.');
        sql('UPDATE campaigns SET name=?,description=?,cover=?,capacity=?,privacy=?,settings=?,archived=?,version=version+1,updated_at=? WHERE id=?')
          .run(name, typeof body.description === 'string' ? string(body.description) : row.description, Object.hasOwn(body, 'cover') ? checked(() => image(body.cover)) : row.cover,
            seat, ['private', 'public'].includes(body.privacy) ? body.privacy : row.privacy, JSON.stringify(next), typeof body.archived === 'boolean' ? Number(body.archived) : row.archived, now(), id);
        if (next.pointsLabel !== cfg.pointsLabel || JSON.stringify(next.progression) !== JSON.stringify(cfg.progression)) {
          for (const item of sql('SELECT c.* FROM characters c JOIN campaign_agents a ON a.character_id=c.id WHERE a.campaign_id=?').all(id)) {
            const previous = JSON.parse(item.data);
            const { sheet } = rules.applyResourceCommand(previous, { kind: 'progression', patch: { progressionRules: next.progression } });
            updateCharacter(item, { ...previous, ...sheet, pointsLabel: next.pointsLabel, identity: previous.identity, progress: { ...previous.progress, ...sheet.progress } }, user.id);
          }
        }
        audit(user.id, id, 'Configurações atualizadas', {});
      } else if (action === 'invites' && target && method === 'DELETE') {
        sql('UPDATE campaign_invites SET revoked=1 WHERE id=? AND campaign_id=?').run(target, id);
        audit(user.id, id, 'Convite revogado', {}, null, true);
      } else if (action === 'agent-request' && method === 'POST') {
        if (!ident.test(body.profileId || '') || !membership.get(id, body.profileId)) fail(404, 'Jogador indisponível.');
        if (sql("SELECT 1 FROM notifications WHERE campaign_id=? AND profile_id=? AND kind='agent' AND state='open'").get(id, body.profileId)) fail(409, 'Este jogador já tem uma solicitação pendente.');
        notifyUser = body.profileId;
        notice(notifyUser, id, 'agent', `O mestre de ${row.name} solicitou um agente.`);
        audit(user.id, id, 'Vínculo solicitado', {}, null, true);
      } else if (action === 'notes' && method === 'PATCH') {
        if (campaign.get(id).version !== body.version) fail(409, 'As anotações mudaram. Reabra a aba antes de salvar.');
        if (body.private === true) sql('UPDATE campaigns SET secret_notes=?,version=version+1 WHERE id=?').run(string(body.text, 20000), id);
        else sql('UPDATE campaigns SET shared_notes=?,version=version+1 WHERE id=?').run(string(body.text, 20000), id);
        audit(user.id, id, 'Anotações atualizadas', {}, null, body.private === true);
      } else if (action === 'notice' && method === 'POST') {
        const message = string(body.message, 1000);
        if (!message) fail(422, 'Informe o aviso.');
        for (const entry of sql('SELECT profile_id FROM campaign_members WHERE campaign_id=?').all(id)) if (entry.profile_id !== user.id) notice(entry.profile_id, id, 'notice', message);
        audit(user.id, id, 'Aviso publicado', { message });
      } else if (action === 'threat' && ['POST', 'PATCH'].includes(method)) {
        const name = string(body.name, 120);
        if (!name) fail(422, 'Informe o nome da ameaça.');
        const threatId = target || randomUUID();
        if (target) fail(422, 'Edite a ameaça na biblioteca da campanha.');
        const profile = checked(() => mechanics.damageProfile(body.damageProfile));
        const protection = { immunity: [], resistance: [], vulnerability: [] };
        for (const [type, part] of Object.entries(profile)) {
          if (part.immune) protection.immunity.push({ type });
          if (part.resistance) protection.resistance.push({ type, value: part.resistance });
          if (part.vulnerable) protection.vulnerability.push({ type, multiplier: cfg.damageRules?.multiplier || 2 });
        }
        const data = checked(() => bestiary.normalize({ name, notes: body.notes, hp: { max: body.hp }, attrs: { AGI: { base: body.agility } }, skills: [{ key: 'iniciativa', bonus: body.bonus }], protection }));
        bestiary.insert(user.id, data, threatId);
        sql('INSERT INTO campaign_creatures VALUES(?,?)').run(id, threatId);
        audit(user.id, id, 'Ameaça atualizada', {}, null, true);
      } else if (action === 'threat' && method === 'DELETE' && target) {
        sql('DELETE FROM campaign_creatures WHERE campaign_id=? AND threat_id=?').run(id, target);
        audit(user.id, id, 'Ameaça arquivada', {}, null, true);
      } else if (action === 'session' && method === 'PATCH') {
        const mode = body.mode;
        const allowed = { idle: ['active'], active: ['paused', 'finished'], paused: ['active', 'finished'], finished: ['active'] };
        if (!allowed[row.session_state].includes(mode)) fail(409, 'A sessão já foi alterada.');
        const elapsed = row.session_state === 'finished' ? 0 : row.elapsed + (row.started_at ? now() - row.started_at : 0);
        sql('UPDATE campaigns SET session_state=?,started_at=?,elapsed=?,updated_at=?,version=version+1 WHERE id=?').run(mode, mode === 'active' ? now() : null, elapsed, now(), id);
        audit(user.id, id, { active: 'Sessão em andamento', paused: 'Sessão pausada', finished: 'Sessão encerrada' }[mode], {});
      } else if (action === 'member' && target && method === 'DELETE') {
        if (target === row.owner_id) fail(422, 'O mestre principal precisa permanecer na campanha.');
        sql('DELETE FROM campaign_agents WHERE campaign_id=? AND character_id IN (SELECT id FROM characters WHERE owner_id=?)').run(id, target);
        sql('DELETE FROM campaign_members WHERE campaign_id=? AND profile_id=?').run(id, target);
        notifyUser = target;
        audit(user.id, id, 'Jogador removido', {});
      } else fail(404, 'Rota de campanha indisponível.');
    });
    emit(id, notifyUser, action === 'member' && method === 'DELETE');
    return json(res, 200, campaignView(campaign.get(id), member));
  }

  return { route, onSheet, emit, get connections() { return clients.size; }, close() { clearInterval(heartbeat); for (const client of clients) client.res.end(); } };
}

module.exports = { createPlatform };
