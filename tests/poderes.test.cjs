const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const rules = require('../assent/regras.js');
const model = require('../assent/aprendizado.js');
const book = require('../assent/acervo.js');
const { motor, powers, rituals, resourceValues } = rules;

const entry = key => model.entries.find(e => e.key === key);
function source(key, enhanced = false, choice = '') {
  const e = entry(key);
  return { id: key, name: e.name, mode: e.cost ? 'active' : 'passive', cost: e.cost || 0,
    category: e.category, power: { key, enhanced, choice, job: e.job, path: e.path, element: e.element?.toLowerCase() } };
}
function sheet(abilities = [], level = 10, job = 'Ocultista', extra = {}) {
  const data = { identity: { class: job }, attributes: { INT: 3, PRE: 2 }, progress: { level }, abilities, ...extra };
  return { ...rules.normalizeResourceSheet(data), abilities, rituals: [], skills: {} };
}
function use(s, op, fields) {
  return rules.applyResourceCommand(s, { kind: 'combat', op, ...fields }).sheet;
}
function learn(s, key, choice, confirm = false) {
  return model.learn(entry(key), s, book, choice, confirm, randomUUID);
}

test('biblioteca reúne 22 poderes, 54 habilidades de classe e 15 trilhas completas', () => {
  const group = type => model.entries.filter(e => e.category === type);
  assert.deepEqual(['paranormal','class','path'].map(k => group(k).length), [22,54,60]);
  const paths = new Set(group('path').map(e => e.path));
  assert.equal(paths.size, 15);
  for (const path of paths) assert.deepEqual(group('path').filter(e => e.path === path).map(e => e.nex), [10,40,65,99]);
  for (const e of model.entries) {
    assert.ok(e.description && e.condition && e.name && motor.safeId(e.key), e.name);
    assert.doesNotThrow(() => model.inspect(e, sheet(), book));
  }
});

test('afinidade exige NEX, elemento e confirmação, preserva edição e não cria uma segunda habilidade', () => {
  const s = sheet();
  assert.throws(() => learn(s,'anatomia-insana'), /0 de 2/);
  const iron = learn(s,'sangue-de-ferro').item;
  iron.notes = 'Anotação da mesa';
  const saved = sheet([iron]);
  assert.equal(iron.power.enhanced, false);
  assert.throws(() => learn(sheet([iron],9),'sangue-de-ferro'), /50%/);
  assert.throws(() => learn(saved,'sangue-de-ferro'), /Confirme/);
  assert.throws(() => learn({ ...saved, affinity:'morte' },'sangue-de-ferro','',true), /Morte/);
  const upgrade = learn(saved,'sangue-de-ferro','',true);
  assert.equal(upgrade.replace, iron);
  assert.equal(upgrade.item.notes, iron.notes);
  assert.equal(upgrade.item.id, iron.id);
  assert.equal(upgrade.affinity, 'sangue');
  assert.throws(() => learn(sheet([upgrade.item]),'sangue-de-ferro','',true), /Já está/);
  const resist = learn(saved,'resistir-a-elemento','sangue').item;
  const ready = sheet([upgrade.item, resist]);
  assert.equal(motor.skill(ready,'fortitude').total,5);
  assert.ok(learn(ready,'anatomia-insana').item);
  assert.equal(powers.protection(ready).sangue.resistance,10);
  assert.equal(use(ready,'damage',{amount:27, damageType:'sangue'}).resources.hp.current,ready.resources.hp.current-17);
  assert.throws(()=>use(ready,'damage',{amount:27, damageType:'inexistente'}),/inválido/);
  assert.equal(powers.anatomy(sheet([source('anatomia-insana')]), 2),true);
  assert.equal(powers.anatomy(sheet([source('anatomia-insana')]), 3),false);
});

test('PV e reserva retroativos respeitam marcos, recarga, duplicatas e exclusão', () => {
  for (const [level, steps] of [[1,1],[10,10],[20,20]]) {
    const iron = source('sangue-de-ferro');
    const base = resourceValues(sheet([],level));
    const active = sheet([iron, { ...iron, id:'repetido' }, source('potencial-aprimorado',level === 20)],level);
    const current = resourceValues(active);
    assert.equal(current.hp.max - base.hp.max,steps*2);
    assert.equal(current.determination.max - base.determination.max,steps*(level===20?2:1));
    assert.deepEqual(resourceValues(rules.normalizeResourceSheet(JSON.parse(JSON.stringify(active)))),current);
    assert.deepEqual(resourceValues(rules.normalizeResourceSheet({...active,abilities:[]})),base);
  }
});

test('ferimento a 50%, cura limitada à metade, uma ativação de Sangue Vivo por cena', () => {
  let s = sheet([source('sangue-vivo',true),source('sangue-fervente')],10,'Combatente',{hpMax:100});
  s = use(s,'damage',{amount:49});
  assert.equal(motor.attribute(s,'FOR').total,1);
  s = use(s,'damage',{amount:1});
  assert.equal(motor.attribute(s,'FOR').total,2);
  s = use(s,'blood-attribute',{attribute:'AGI'});
  assert.equal(motor.attribute(s,'AGI').total,2);
  s = use(s,'damage',{amount:2});
  s = use(s,'next-turn');
  assert.equal(s.resources.hp.current,50);
  s = use(s,'heal',{amount:1});
  assert.equal(motor.attribute(s,'AGI').total,1);
  s = use(s,'damage',{amount:3});
  s = use(rules.normalizeResourceSheet(s),'next-turn');
  assert.equal(s.resources.hp.current,48);
  s = use(use(s,'new-scene'),'next-turn');
  assert.equal(s.resources.hp.current,50);
});

test('Arma de Sangue exige manifestação, desconta os custos e impede repetição no turno', () => {
  let s = sheet([source('arma-de-sangue')]);
  const points = s.resources.determination.current;
  assert.throws(() => use(s,'blood-extra'));
  const activate = () => use(s,'ability-on',{ id:'arma-de-sangue',confirmed:true });
  s = activate();
  assert.throws(activate);
  assert.equal(s.resources.determination.current,points-2);
  s = use(s,'blood-extra');
  assert.equal(s.resources.determination.current,points-3);
  assert.throws(() => use(s,'blood-extra'));
  s = use(use(s,'next-turn'),'blood-extra');
  assert.equal(s.resources.determination.current,points-4);
  assert.throws(() => use(use(s,'new-scene'),'blood-extra'));
});

test('Encarar a Morte preserva DT, temporários acumulam uma vez por rodada e expiram ao mudar de cena', () => {
  let s = sheet([source('encarar-a-morte',true),source('potencial-reaproveitado')]);
  const points = s.resources.determination.current;
  assert.equal(powers.limit(s),13);
  assert.equal(powers.limit(sheet([source('encarar-a-morte')])),11);
  assert.equal(rituals.difficulty(s),rituals.difficulty(sheet()));
  const passed = () => use(s,'resistance-success',{skill:'reflexos'});
  s = passed();
  assert.throws(passed);
  s = use(s,'next-turn');
  s = passed();
  s = rules.normalizeResourceSheet(JSON.parse(JSON.stringify(s)));
  assert.equal(powers.remaining(s),4);
  assert.throws(passed);
  s = use(s,'spend',{amount:3});
  assert.equal(powers.remaining(s),1);
  assert.equal(s.resources.determination.current,points);
  s = use(s,'new-scene');
  assert.equal(powers.remaining(s),0);
});

test('Escapar da Morte distingue dano fatal, massivo e segunda utilização', () => {
  for (const enhanced of [false,true]) {
    const s = sheet([source('escapar-da-morte',enhanced)]);
    const first = use(s,'damage',{amount:200});
    assert.equal(first.resources.hp.current,enhanced?s.resources.hp.current:1);
    assert.equal(use(first,'damage',{amount:200}).resources.hp.current,0);
    assert.equal(use(s,'damage',{amount:200,massive:true}).resources.hp.current,enhanced?1:0);
  }
});

test('Surto Temporal não cobra em dobro e respeita o limite do turno ou da cena', () => {
  for (const enhanced of [false,true]) {
    let s = sheet([source('surto-temporal',enhanced)]);
    const activate = () => use(s,'ability-on',{ id:'surto-temporal',confirmed:true });
    const points = s.resources.determination.current;
    s = activate();
    assert.throws(activate);
    assert.equal(s.resources.determination.current,points-3);
    s = use(s,'next-turn');
    if (enhanced) assert.doesNotThrow(activate);
    else assert.throws(activate);
    s = use(s,'new-scene');
    assert.doesNotThrow(activate);
    s.resources.determination.current = 0;
    assert.throws(activate,/insuficiente/);
  }
});

test('crítico, descontos e DT são derivados sem mudar as bases da arma ou ritual', () => {
  const s = sheet([source('golpe-de-sorte',true),source('tecnica-letal')],10,'Combatente');
  const weapon = { weaponType:'melee',attribute:'FOR',criticalAt:20,multiplier:2 };
  const action = rules.weaponAction(s,weapon,null,false,'test');
  assert.deepEqual([action.threshold,action.multiplier],[17,3]);
  assert.equal(rules.weaponCritical(s,{...weapon,weaponType:'ranged'}).threshold,19);
  assert.equal(rules.weaponCritical(s,{...weapon,multiplier:20}).multiplier,20);
  assert.deepEqual([weapon.criticalAt,weapon.multiplier],[20,2]);
  let dice = 0;
  const hit = rules.resolveAction(s, { ...action, name:'Lâmina',attackMode:'critical',criticalBonus:3,components:[
    {type:'corte',formula:'2d8+5',critical:true},{type:'sangue',formula:'1d6',condition:'critical',critical:false}
  ] }, () => { dice++; return 0; });
  assert.equal(dice,7);
  assert.deepEqual(hit.damage.components.map(p => [p.total,p.baseTotal]),[[14,7],[1,0]]);
  const ritual = rituals.learn(book.find(r=>r.circle===2 && r.element==='sangue'),false,randomUUID(),rules.parseDice);
  const caster = sheet([source('especialista-em-elemento',false,'sangue'),source('mestre-em-elemento',false,'sangue'),source('ritual-predileto',false,ritual.id)]);
  const cast = rituals.cast(caster,ritual,'normal',rules,true);
  assert.equal(cast.cost,Math.max(1,ritual.versions.normal.cost-2));
  assert.equal(cast.dt,rituals.difficulty(sheet())+2);
});

test('trilhas validam classe, marco e Versatilidade, concedendo apenas o ritual final principal sem gasto', () => {
  const initial = model.entries.find(e=>e.path==='Graduado' && e.nex===10);
  assert.throws(()=>learn(sheet([],1),initial.key),/10%/);
  assert.throws(()=>learn(sheet([],10,'Combatente'),initial.key),/Classe/);
  const first = learn(sheet(),initial.key).item;
  const second = model.entries.find(e=>e.path==='Intuitivo' && e.nex===10);
  assert.throws(()=>learn(sheet([first]),second.key),/Trilha/);
  const s = sheet([first,source('versatilidade')],20);
  const other = learn(s,second.key).item;
  s.abilities.push(other);
  const before = resourceValues(s);
  const final = model.finalRitual(s,book,randomUUID);
  assert.equal(final.name,'Conhecendo o Medo');
  assert.equal(final.circle,4);
  s.rituals.push(final);
  assert.equal(model.finalRitual(s,book,randomUUID),undefined);
  assert.equal(model.finalRitual(sheet([first],19),book,randomUUID),undefined);
  assert.equal(learn(s,'conhecendo-o-medo').ritual,null);
  assert.deepEqual(resourceValues(s),before);
  for (const e of model.entries.filter(e=>e.job==='Ocultista' && e.nex===99)) {
    assert.equal(learn(sheet([],20),e.key).ritual.name,e.name);
  }
});

test('biblioteca no navegador filtra, salva, aprimora sem duplicar e mantém os controles no celular', async t => {
  const { chromium } = require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.LIMIAR_BROWSER ? { executablePath: process.env.LIMIAR_BROWSER } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1366,height:830}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    const key = 'limiar-rpg-v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({active:'teste',characters:[
      {id:'teste',identity:{name:'Agente de teste', class:'Ocultista'}, progress:{level:10,nex:50,pd:10}}
    ]}));
  });
  await page.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../index.html')).href);
  const open = async () => {
    await page.locator('#tab-habilidades').click();
    await page.locator('[data-action=power-library]').click();
    await page.locator('[data-power]').first().waitFor();
  };
  const hp = page.locator('.resource.hp .resource-value');
  const before = await hp.innerText();
  await open();
  const list = page.locator('[data-power]');
  assert.equal(await list.count(),136);
  await page.locator('.power-book [name=group]').selectOption('path');
  assert.equal(await list.count(),60);
  await page.locator('.power-book [name=scope]').selectOption('Graduado');
  assert.equal(await list.count(),4);
  await page.locator('.power-book [name=group]').selectOption('paranormal');
  assert.equal(await list.count(),22);
  const search = page.getByLabel('Buscar habilidade');
  await search.fill('sangue de ferro');
  const learn = page.locator('[data-learn-power]');
  await learn.click();
  assert.notEqual(await hp.innerText(),before);
  const maximum = await hp.innerText();
  assert.equal(await learn.isDisabled(),true);
  await page.locator('.power-book [name=affinity]').check();
  await learn.click();
  assert.equal(await hp.innerText(),maximum);
  await search.fill('potencial reaproveitado');
  await learn.click();
  await page.keyboard.press('Escape');
  await page.locator('#tab-combate').click();
  await page.locator('[data-action=resistance-success]').click();
  await page.getByRole('button',{name:'Confirmar sucesso'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters.find(a=>a.id==='teste')?.combat?.scene?.temporary===2);
  await page.reload();
  await page.locator('#tab-combate').waitFor();
  assert.equal(await hp.innerText(),maximum);
  assert.equal(await page.locator('[data-action=resistance-success]').count(),0);
  assert.match(await page.locator('#combat-automation').innerText(),/2 PD temporários/);
  await page.setViewportSize({width:360,height:740});
  await page.locator('#mobile-play').click();
  await open();
  await search.fill('Sangue de Ferro');
  assert.equal(await learn.isDisabled(),true);
  assert.match(await learn.innerText(),/Afinidade aplicada/i);
  assert.ok(await page.locator('dialog[open]').evaluate(el=>el.scrollWidth <= el.clientWidth+1));
  assert.deepEqual(errors,[]);
});
