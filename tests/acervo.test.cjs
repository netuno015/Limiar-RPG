const { test } = require('node:test');
const assert = require('node:assert/strict');
const entries = require('../assent/acervo.js');
const rules = require('../assent/regras.js');
const { rituals, parseDice } = rules;

test('acervo contém os vinte grupos sem repetir entradas e preserva as versões ao salvar', () => {
  const standard = [7, 5, 4, 3];
  const counts = { sangue: standard, morte: standard, energia: standard, conhecimento: standard, medo: [1, 2, 1, 5] };
  assert.equal(entries.length, 85);
  assert.equal(new Set(entries.map(e => e.element + e.name)).size, entries.length);
  for (const [element, expected] of Object.entries(counts)) {
    assert.deepEqual([1, 2, 3, 4].map(circle => entries.filter(e => e.element === element && e.circle === circle).length), expected);
  }
  let variants = 0;
  for (const entry of entries) {
    for (const other of entry.alternative ? [false, true] : [false]) {
      const original = other ? entry.alternative : entry;
      const copy = rituals.learn(entry, other, 'aprendido', parseDice);
      assert.equal(copy.range, original.range);
      assert.equal(copy.execution, entry.execution);
      assert.ok(copy.description && copy.duration && (copy.target || copy.area), copy.name);
      assert.equal(copy.versions.normal.cost, [1, 3, 6, 10][entry.circle - 1]);
      assert.deepEqual(rituals.normalize(JSON.parse(JSON.stringify(copy)), parseDice), copy);
      for (const [key, version] of Object.entries(copy.versions)) {
        variants++;
        assert.ok(version.description && !/FlipHTML|Automação|undefined|https?:|\\\[/.test(version.description), copy.name);
        assert.equal(version.cost, original.versions[key].cost);
        if (entry.element === 'medo') {
          assert.match(version.requirements.notes, /SAN permanente/);
          if (entry.circle === 4) assert.equal(version.requirements.nex, 99);
        }
      }
    }
  }
  assert.equal(variants, 219);
});

test('aprender não altera a fonte, soma custos ou expõe HTML das descrições', () => {
  const source = entries.find(e => e.name === 'Cicatrização');
  const copy = rituals.learn(source, false, 'a', parseDice);
  assert.equal(copy.versions.verdadeiro.cost, 10);
  assert.equal(copy.versions.discente.formula, '5d8+5');
  copy.versions.discente.requirements.notes = '';
  assert.ok(source.versions.discente.requirements.notes);
  assert.equal(rituals.learn({ ...source, description: '<img src=x onerror=alert(1)>' }, false, 'b', parseDice).description.includes('<img'), false);
  assert.throws(() => rituals.learn(source, true, 'a', parseDice), /Modalidade/);
  const mind = entries.find(e => e.name === 'Invadir Mente');
  assert.equal(rituals.learn(mind, false, 'c', parseDice).versions.normal.formula, '6d6');
  assert.equal(rituals.learn(mind, true, 'd', parseDice).versions.normal.formula, '');
  assert.equal(rituals.learn(mind, true, 'd', parseDice).range, 'toque');
});
