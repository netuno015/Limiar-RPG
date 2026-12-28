const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
const site = pathToFileURL(resolve(__dirname,'../index.html')).href;

async function fixture(t) {
  const browser = await chromium.launch(process.env.LIMIAR_BROWSER ? { executablePath:process.env.LIMIAR_BROWSER } : {});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await page.addInitScript(()=>{
    const key='limiar-rpg-v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({active:'atlas',characters:[
      {id:'atlas',identity:{name:'Agente da biblioteca',class:'Ocultista'},progress:{level:10}}
    ]}));
  });
  await page.goto(site);
  const q=s=>page.locator(s);
  const open=async()=>{
    await q('#tab-habilidades').click();
    await q('[data-action=power-library]').click();
    await q('[data-power]').first().waitFor();
  };
  const shape=async(width,height,expected)=>{
    await page.setViewportSize({width,height});
    const dimensions=await q('.lib-grid').evaluate(grid=>{
      const dialog=grid.closest('dialog');
      return [getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        grid.scrollWidth<=grid.clientWidth+1,dialog.scrollWidth<=dialog.clientWidth+1,dialog.scrollHeight<=dialog.clientHeight+1];
    });
    assert.deepEqual(dimensions,[expected,true,true,true],String(width));
  };
  return {page,q,open,shape};
}

test('biblioteca combina filtros, mantém favoritos locais e isola a simulação do aprendizado',async t=>{
  const {page,q,open,shape}=await fixture(t);
  await open();
  for (const args of [[1440,900,4],[1190,820,3],[810,960,2],[360,740,1]]) await shape(...args);
  assert.equal(await q('[name=group]').isVisible(),false);
  await q('[data-filters]').click();
  assert.equal(await q('[name=group]').isVisible(),true);
  await page.evaluate(()=>document.documentElement.style.setProperty('font-size','20px','important'));
  assert.ok(await q('.lib-count').evaluate(el=>el.offsetHeight<40));
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await shape(1440,900,4);
  assert.equal(await q('#dialog').evaluate(el=>getComputedStyle(el).animationName),'none');
  await q('[name=group]').selectOption('class');
  await q('[name=job]').selectOption('Ocultista');
  await q('[name=nex]').selectOption('15');
  await q('[data-eligible]').click();
  assert.ok(await q('[data-power]').count()>0);
  assert.equal(await q('.lib-tile:not([data-state=ready])').count(),0);
  assert.ok((await q('[data-power] .lib-lead small').allTextContents()).every(label=>label.includes('Ocultista') && !/NEX (?:[2-9]\d)%/.test(label)));
  await q('[name=group]').selectOption('paranormal');
  await q('[name=scope]').selectOption('Sangue');
  const names=await q('[data-power] strong').allTextContents();
  assert.ok(names.includes('Sangue de Ferro'));
  await q('[data-sort]').click();
  assert.deepEqual(await q('[data-power] strong').allTextContents(),names.reverse());
  await page.getByRole('button',{name:'Favoritar Sangue de Ferro'}).click();
  await q('[data-liked]').click();
  assert.equal(await q('[data-power]').count(),1);
  await q('[data-mode=compact]').click();
  await page.reload();
  await open();
  assert.equal(await q('.lib-compact').count(),1);
  await q('[data-liked]').click();
  const hp=q('.resource.hp .resource-value');
  const old=await hp.innerText();
  await q('[data-power]').press('Enter');
  assert.match(await q('.lib-detail .origin-diff').innerText(),/PV máximos.+→/);
  assert.equal(await hp.innerText(),old);
  await q('[data-back]').press('Enter');
  assert.ok(await q('[data-power]').evaluate(b=>b===document.activeElement));
  await page.keyboard.press('Escape');
  assert.equal(await q('.ability-wrap').count(),0);
  await open();
  await page.getByLabel('Buscar habilidade').fill('sangue de ferro');
  await q('[data-learn-power]').click();
  assert.notEqual(await hp.innerText(),old);
  await page.keyboard.press('Escape');
  assert.equal(await q('.ability-wrap details[open]').count(),0);
  assert.match(await q('.deck-live').innerText(),/\+20 PV máximos/);
  await q('.ability-wrap summary').click();
  await q('.deck-affinity').waitFor();
  assert.match(await q('.deck-affinity').innerText(),/Fortitude/);
  await q('.deck-more').click();
  await q('.deck-menu [data-action=catalog-favorite]').click();
  assert.equal(await q('.deck-tabs [data-value=favorite] span').innerText(),'1');
});

test('linha de trilha permite consultar os quatro marcos sem adquirir poderes futuros',async t=>{
  const {page,q}=await fixture(t);
  await q('#tab-habilidades').click();
  await q('[data-action=browse-paths]').click();
  await q('[name=scope]').selectOption('Graduado');
  assert.equal(await q('[data-milestone]').count(),4);
  const texts=await q('[data-milestone] small').allTextContents();
  assert.deepEqual(texts.map(s=>s.split('%')[0]),['NEX 10','NEX 40','NEX 65','NEX 99']);
  assert.match(texts[1],/Atual/);
  assert.match(texts[2],/Próximo/);
  await q('[data-milestone]').last().press('Enter');
  assert.ok(await q('[data-learn-power]').isDisabled());
  assert.match(await q('.lib-detail .origin-diff').innerText(),/99%/);
  await page.setViewportSize({width:360,height:740});
  await q('[data-milestone]').first().click();
  assert.equal(await q('[data-learn-power]').isDisabled(),false);
  assert.ok(await q('.lib-panel').evaluate(el=>el.clientWidth+1>=el.scrollWidth));
  await page.keyboard.press('Escape');
  assert.equal(await q('.ability-wrap').count(),0);
});

test('origens têm 26 ícones distintos, sugestão opcional, comparação tripla e revisão no celular',async t=>{
  const {page,q,shape}=await fixture(t);
  await q('.origin-link').click();
  assert.equal(await q('[data-origin]').count(),26);
  assert.equal(await q('.lib-skills>span').count(),52);
  assert.equal(await q('[data-origin] .lib-medal path').evaluateAll(paths=>new Set(paths.map(p=>p.getAttribute('d'))).size),26);
  for (const args of [[1440,900,4],[1100,820,3],[768,960,2],[360,740,1]]) await shape(...args);
  await q('[data-recommended]').click();
  assert.equal(await q('[data-origin=militar]').count(),0);
  assert.ok(await q('[data-origin]').count()>0);
  await q('[data-recommended]').click();
  await q('[data-origin=investigador]').click();
  await q('[name=compare]').selectOption('militar');
  await q('[name=compare2]').selectOption('policial');
  assert.equal(await q('.origin-table .origin-detail').count(),3);
  assert.deepEqual(await q('.origin-table tbody tr:first-child td').allTextContents(),['Investigação','Pontaria','Percepção']);
  assert.ok(await q('[name=compare2] option[value=militar]').evaluate(option=>option.disabled && option.matches(':disabled')));
  assert.ok(await q('.origin-page').evaluate(el=>el.clientWidth+1>=el.scrollWidth));
  await q('[data-origin=policial]').click();
  assert.equal(await q('.origin-table .origin-detail').count(),2);
  await q('[data-review]').click();
  assert.match(await q('.origin-diff').innerText(),/Defesa.+→/);
  await q('[data-return]').click();
  await page.getByLabel('Buscar origem').fill('academico');
  assert.equal(await q('[data-origin]').count(),1);
  await q('[data-draw]').click();
  assert.match(await q('.origin-status [role=status]').innerText(),/\d+ \+ \d+ = \d+/);
  await page.keyboard.press('Escape');
  assert.equal(await q('.origin-link').count(),1);
});
