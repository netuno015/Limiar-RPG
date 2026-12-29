const assert = require('node:assert/strict');
const { test } = require('node:test');
const { once } = require('node:events');
const { mkdtempSync, rmSync, rmdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { createLimiarServer } = require('../server.cjs');
const { resourceValues } = require('../assent/regras.js');

const character = { identity: { name: 'Player', class: 'Ocultista' }, attributes: { VIG: 2, PRE: 2 }, progress: { level: 4 } };

async function start(t, filename) {
  const app = createLimiarServer({ filename });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.close());
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  const request = async (route, { method = 'GET', body, token, key } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    const response = await fetch(`${origin}/api/${route}`, { method, headers, body: body && JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  return { request, origin, close: app.close };
}

function watch(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { socket.removeEventListener('message', read); reject(new Error('Evento WebSocket não recebido.')); }, 3500);
    function read({ data }) {
      const event = JSON.parse(data);
      if (!predicate(event)) return;
      clearTimeout(timeout); socket.removeEventListener('message', read); resolve(event);
    }
    socket.addEventListener('message', read);
  });
}

test('a mesa valida permissão, resolve concorrência e emite a alteração confirmada', async (t) => {
  const { request, origin } = await start(t);
  const opening = { method: 'POST', key: 'mesa-inicial-teste-00000001', body: { name: 'Mensagem Do Abismo', sheet: character } };
  const created = await request('tables', opening);
  assert.equal(created.status, 201);
  assert.deepEqual((await request('tables', opening)).body, created.body);
  const { id, tableId, ownerToken, masterToken, inviteToken } = created.body;
  assert.equal(created.body.sheet.resources.hp.max, undefined);
  const route = `sheets/${id}/attributes`;
  const change = (token, key, patch, expectedVersion = 1) => request(route, { token, key, method: 'PATCH', body: { patch, expectedVersion } });
  assert.equal((await change(masterToken, 'master-001', { VIG: 3 })).status, 403);
  assert.equal((await change(ownerToken, 'invalid-001', { VIG: 100 })).status, 422);
  assert.equal((await request(`tables/${tableId}`, { token: inviteToken })).status, 403);

  const socket = new WebSocket(`${origin.replace('http:', 'ws:')}/live`);
  t.after(() => socket.close());
  await once(socket, 'open');
  const ready = watch(socket, (event) => event.type === 'ready');
  socket.send(JSON.stringify({ tableId, token: masterToken }));
  await ready;
  const update = watch(socket, (event) => event.type === 'sheet.updated' && event.version === 2);
  const commands = [['owner-vig', { VIG: 3 }], ['owner-pre', { PRE: 3 }]];
  const responses = await Promise.all(commands.map(([key, patch]) => change(ownerToken, key, patch)));
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  assert.equal((await update).sheetId, id);
  const failed = responses.findIndex(({ status }) => status === 409);
  const successful = 1 - failed;
  assert.equal(responses[failed].body.code, 'STALE_VERSION');
  assert.equal(responses[failed].body.version, 2);

  const replay = await change(ownerToken, ...commands[successful]);
  assert.deepEqual(replay.body, responses[successful].body);
  const rebased = await change(ownerToken, ...commands[failed], 2);
  assert.equal(rebased.body.version, 3);
  assert.equal(rebased.body.events.length, 2);
  assert.deepEqual(resourceValues(rebased.body.sheet), { hp: { current: 30, max: 30 }, determination: { current: 37, max: 37 } });
  const undo = await request(`sheets/${id}/history`, { method: 'PATCH', token: ownerToken, key: 'owner-undo', body: { kind: 'undo', expectedVersion: 3 } });
  assert.equal(undo.body.events.at(-1).kind, 'undo');

  const joined = await request(`tables/${tableId}/sheets`, { method: 'POST', token: inviteToken, body: { sheet: { ...character, identity: { name: 'Outro', class: 'Ocultista' } } } });
  assert.equal(joined.status, 201);
  assert.equal((await change(joined.body.ownerToken, 'other-001', { VIG: 4 }, 4)).status, 403);
  assert.equal((await request(`tables/${tableId}`, { token: masterToken })).body.sheets.length, 2);
  const rollOptions = { method: 'POST', token: ownerToken, key: 'rolagem-livre-teste-00000001', body: { expression: '1d6+3' } };
  const rolled = await request(`sheets/${id}/rolls`, rollOptions);
  assert.ok(rolled.body.total >= 4 && rolled.body.total <= 9);
  assert.deepEqual((await request(`sheets/${id}/rolls`, rollOptions)).body, rolled.body);
  socket.close();
});

test('a ficha, a versão e a trilha são preservadas após reiniciar a API', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'limiar-test-'));
  const filename = path.join(folder, 'mesa.sqlite');
  let app;
  async function startApp() {
    app = createLimiarServer({ filename });
    app.server.listen(0, '127.0.0.1');
    await once(app.server, 'listening');
    return `http://127.0.0.1:${app.server.address().port}/api`;
  }
  try {
    const base = await startApp();
    const created = await fetch(`${base}/tables`, { method: 'POST', body: JSON.stringify({ name: 'Teste', sheet: character }) }).then((res) => res.json());
    const response = await fetch(`${base}/sheets/${created.id}/attributes`, { method: 'PATCH', headers: { Authorization: `Bearer ${created.ownerToken}`, 'Idempotency-Key': 'reiniciar-01' }, body: JSON.stringify({ expectedVersion: 1, patch: { VIG: 3 } }) });
    assert.equal(response.status, 200);
    await response.json();
    await app.close();
    const restarted = await startApp();
    const sheet = await fetch(`${restarted}/sheets/${created.id}`, { headers: { Authorization: `Bearer ${created.ownerToken}` } }).then((res) => res.json());
    assert.equal(sheet.version, 2);
    assert.equal(sheet.events.length, 1);
    assert.equal(resourceValues(sheet.sheet).hp.max, 30);
  } finally {
    if (app?.server.listening) await app.close();
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${filename}${suffix}`, { force: true });
    rmdirSync(folder);
  }
});

test('o controle do encontro ordena a iniciativa e atualiza os turnos, os recursos e a trilha da mesa', async (t) => {
  const { request } = await start(t);
  const { body: room } = await request('tables', { method: 'POST', body: { name: 'Mesa do encontro', sheet: character } });
  const { tableId, id, masterToken, ownerToken } = room;
  const table = `tables/${tableId}`;
  const encounter = `${table}/encounter`;
  const { body: control } = await request(`${table}/control`, { method: 'POST', token: ownerToken, key: 'criar-controle-do-encontro' });
  assert.equal((await request(table, { token: masterToken })).body.canManageEncounter, false);
  assert.equal((await request(table, { token: control.controlToken })).body.canManageEncounter, true);
  let revision = 0;
  async function step(command, token = control.controlToken, key = `encounter-integration-${revision}-abcd`) {
    const result = await request(encounter, { method: 'PATCH', token, key, body: { expectedVersion: revision, command } });
    if (result.status === 200) revision = result.body.version;
    return result;
  }
  assert.equal((await step({ op: 'add-agent', id }, masterToken)).status, 403);
  assert.equal((await step({ op: 'add-agent', id })).status, 200);
  const npc = (await step({ op: 'add-npc', name: 'Sombra', hp: 14, agility: 1, bonus: 0 })).body.state.participants[1];
  await step({ op: 'initiative', id, value: 20 });
  await step({ op: 'initiative', id: npc.id, value: 10 });
  const started = await step({ op: 'start' });
  assert.equal(started.body.state.activeId, id);

  const ritual = { kind: 'ritual', name: 'Ritual de teste', cost: 3, effect: '1d6+1' };
  const ritualOptions = { method: 'POST', token: ownerToken, key: 'conjuracao-teste-00000001', body: ritual };
  const action = await request(`sheets/${id}/actions`, ritualOptions);
  assert.equal(action.status, 201);
  assert.equal(action.body.sheet.resources.determination.current, 30);
  assert.equal((await request(`sheets/${id}/actions`, ritualOptions)).body.sheet.resources.determination.current, 30);
  assert.equal((await request(`sheets/${id}/actions`, { ...ritualOptions, key: 'conjuracao-teste-00000002' })).status, 422);
  const patch = (command, key, expectedVersion) => request(`sheets/${id}/combat`, { method: 'PATCH', token: ownerToken, key, body: { command, expectedVersion } });
  const condition = await patch({ op: 'add-condition', id: 'efeito-teste', name: 'Abalado', turns: 1 }, 'efeito-teste-01', action.body.version);
  assert.equal(condition.status, 200);
  assert.equal((await patch({ op: 'next-turn' }, 'turno-manual-01', condition.body.version)).status, 422);
  assert.equal((await patch({op:'restart-turns'},'reset-manual-01',condition.body.version)).status,422);
  assert.equal((await step({op:'restart-turns',confirmed:true},masterToken,'reset-leitura-01')).status,403);
  assert.equal((await step({op:'restart-turns'},control.controlToken,'reset-sem-confirmar-00001')).status,422);
  const restart=await step({op:'restart-turns',confirmed:true});
  assert.equal(restart.body.state.round,1);
  assert.equal(restart.body.state.activeId,id);
  assert.deepEqual(restart.body.state.participants,started.body.state.participants);
  const afterReset=(await request(`sheets/${id}`,{token:ownerToken})).body.sheet;
  assert.equal(afterReset.combat.spent,0);
  assert.equal(afterReset.resources.determination.current,30);
  assert.equal(afterReset.combat.conditions[0].turns,1);

  const npcTurn = await step({ op: 'advance' });
  assert.equal(npcTurn.body.state.activeId, npc.id);
  assert.equal((await step({ op: 'previous' })).body.state.activeId, id);
  assert.equal((await step({ op: 'advance' })).body.state.activeId, npc.id);
  const hit = await step({ op: 'damage', id, amount: 8, reduction: 3 });
  assert.equal(hit.body.events[0].message, 'Player · Vida 26 → 21');
  const secondRound = await step({ op: 'advance' });
  assert.equal(secondRound.body.state.round, 2);
  assert.equal(secondRound.body.state.activeId, id);
  const sheet = (await request(`sheets/${id}`, { token: ownerToken })).body;
  assert.equal(sheet.sheet.combat.spent, 0);
  assert.deepEqual(sheet.sheet.combat.conditions, []);
  assert.equal(sheet.sheet.resources.hp.current, 21);
  assert.ok(sheet.events.some(({ actor }) => actor === `encounter:${tableId}`));
  const history = (await request(table, { token: masterToken })).body.rolls;
  assert.equal(history.filter(({ label }) => label === 'Ritual de teste · efeito').length, 1);
  const strike = { kind: 'attack', name: 'Ataque de teste', attribute: 'AGI', cost: 0, effect: '1d2+3' };
  const attack = await request(`sheets/${id}/actions`, { method: 'POST', token: ownerToken, key: 'ataque-integracao-0000001', body: strike });
  assert.equal(attack.status, 201);
  const damageRoll = (await request(table, { token: control.controlToken })).body.rolls.find(({ category }) => category === 'damage');
  const actionDamage = { op: 'roll-damage', id: npc.id, rollId: damageRoll.id, reduction: 1 };
  const applied = await step(actionDamage);
  assert.equal(applied.body.state.participants.find((entry) => entry.id === npc.id).hp.current, 15 - damageRoll.total);
  assert.equal((await step(actionDamage)).status, 409);
  assert.equal((await request(`${encounter}?sheetId=${id}`, { token: ownerToken })).body.state.round, 2);
});
