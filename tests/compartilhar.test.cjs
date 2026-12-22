const { test } = require('node:test');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { snapshot, makeLink, parseLink } = require('../assent/compartilhar.js');
const agent = {
  id: 'original', identity: { name: 'Íris da Névoa 🎲', player: 'Jogadora', avatar: '' },
  notes: 'Segredo', campaignId: 'mesa', cloud: true, cloudVersion: 12, resourceEvents: [{ data: 'Privado' }],
  liveSessions: { original: { ownerToken: 'privado' } }, effectSources: { items: [] },
  inventory: [{ id: 'anel', name: 'Anel', notes: 'Particular' }],
  combatAttacks: [{ id: 'golpe', name: 'Golpe', multiplier: 20, photo: 'data:image/png;base64,' + 'A'.repeat(110000) }],
};

test('a cópia usa endereço público sem caminho local, consulta, sessão, campanha, anotações ou imagens grandes', async () => {
  const data = snapshot(agent);
  for (const href of ['file:///C:/arquivo/index.html', 'http://localhost:4173/', 'https://127.0.0.1/',
    'https://netuno015.github.io/Limiar-RPG/index.html?token=privado#convite=segredo']) {
    const { link, omitted } = await makeLink(data, { href });
    assert.match(link, /^https:\/\/netuno015\.github\.io\/Limiar-RPG\/\?local=1#ficha=2g\.[\w-]+$/);
    assert.equal(omitted, true);
    const copy = await parseLink(new URL(link).hash);
    assert.deepEqual(copy, { identity: { name: agent.identity.name }, inventory: [{ id: 'anel', name: 'Anel' }],
      combatAttacks: [{ id: 'golpe', name: 'Golpe', multiplier: 20 }] });
  }
  assert.equal(data.character.combatAttacks[0].photo, agent.combatAttacks[0].photo);
  assert.equal(agent.inventory[0].notes, 'Particular');
  const { link } = await makeLink(snapshot(agent, true), { href: 'https://exemplo.test/pasta/?origem=teste' });
  assert.equal(link.split('#')[0], 'https://exemplo.test/pasta/');
  const copy = await parseLink(new URL(link).hash);
  assert.equal(copy.notes, agent.notes);
  assert.equal(copy.identity.player, agent.identity.player);
  assert.equal(copy.inventory[0].notes, agent.inventory[0].notes);
  assert.equal(copy.cloud, undefined);
});

test('links antigos e sem compactação mantêm os dados da ficha, sem importar a campanha', async () => {
  const character = { id: 'antigo', identity: { name: 'Agente 👁' }, campaignId: 'antiga' };
  const raw = Buffer.from(JSON.stringify({ version: 1, character, campaign: { notes: 'privado' } }));
  for (const value of [raw.toString('base64'), encodeURIComponent(raw.toString('base64')), '2j.' + raw.toString('base64url')]) {
    assert.deepEqual(await parseLink('#ficha=' + value), { identity: character.identity });
  }
});

test('recusa dados inválidos, identificadores inseguros e descompactação acima do limite', async () => {
  const base = { version: 1, character: { identity: { name: 'Teste' }, inventory: [{ id: 'a:b' }] } };
  for (const value of ['', '2g.AB', 'inválido!', 'A'.repeat(100000), Buffer.from(JSON.stringify(base)).toString('base64'),
    '2g.' + gzipSync('A'.repeat(600000)).toString('base64url')]) {
    await assert.rejects(parseLink('#ficha=' + value));
  }
});
