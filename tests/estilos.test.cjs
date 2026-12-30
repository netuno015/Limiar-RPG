const visualPath = require('./visual-temp.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { existsSync } = require('node:fs');
const themes = require('../assent/temas.js');
const motor = require('../assent/motor.js');
const { skills } = require('../assent/mecanicas.js');
const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const widths = [[360,800],[390,844],[430,932],[768,1024],[1366,768],[1920,1080],[2560,1440],[3840,2160]];

test('graduações, cores individuais e híbridas usam o bônus final sem modificar valores', () => {
  const theme = themes.validate({ colors: { trained: '#123' }, skills: { mode: 'auto', byKey: { luta: { bonus: '#def', name: '#abc' } } } });
  for (const value of [-5,0,4,5,9,10,14,15,16,20]) {
    const [grade,, color] = motor.modifierGrade(value);
    assert.equal(themes.skillStyle(theme, 'luta', grade).bonus, color);
  }
  for (const [mode, luta, outra] of [['grade','#112233','#112233'], ['individual','#DDEEFF','#22C55E'], ['hybrid','#DDEEFF','#112233']]) {
    theme.skills.mode = mode;
    assert.equal(themes.skillStyle(theme,'luta','5').bonus, luta);
    assert.equal(themes.skillStyle(theme,'medicina','5').bonus, outra);
  }
  assert.equal(themes.validate({colors:{ trained:'#ffffff' }}).skills.mode,'grade');
  assert.equal(themes.validate({skills:{byKey:Object.fromEntries(skills.map(s=>[s.key,{attr:'#abc'}]))}}).skills.byKey.ocultismo.attr, '#AABBCC');
});

test('rejeita propriedades inesperadas, CSS, fontes remotas e valores fora dos limites', () => {
  for (const skills of [{byKey: JSON.parse('{"__proto__":{}}')},{byKey:{inexistente:{}}},{byKey:{luta:{bonus:'url(x)'}}},{mode:'bad'},{favorites:Array(26).fill('#fa0')},{pulse:101}])
    assert.throws(() => themes.validate({skills}));
  for (const name of [{family:'url(https://example.invalid)'},{size:500},{tracking:NaN},{bold:1},{color:'red;display:none'}])
    assert.throws(() => themes.validate({typography:{regions:{name}}}));
  assert.equal(Object.keys(themes.regions).length,13);
  const list = themes.categories.flatMap(([,names])=>names);
  assert.equal(list.length,58);
  for (const family of list.filter(f=>f!=='Chiller')) assert.ok(existsSync(path.resolve(__dirname,'../assent/fontes',family.toLowerCase().replaceAll(' ','-')+'.woff2')),family);
});

async function setup(t) {
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'});
  const errors = [], fonts = new Set();
  page.setDefaultTimeout(5000);
  page.on('pageerror',error => errors.push(error.message));
  page.on('request',request => { if (request.resourceType() === 'font') fonts.add(request.url().split('/').at(-1)); });
  t.after(async () => { await browser.close(); assert.deepEqual(errors,[]); });
  await page.goto(url);
  const el = q => page.locator(q);
  const tab = name => el('#appearance-tab-'+name).click();
  const action = name => el('.appearance-footer [data-theme-action="'+name+'"]').click();
  const capture = async name => {
    if (!process.env.LIMIAR_CAPTURE) return;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path:visualPath(name+'.png'), animations:'disabled' });
  };
  return {page,el,fonts,tab,action,capture};
}

test('cores e tipografia na ficha real, desfazer, favoritos, atalhos, recarga e restauração isolada', async t => {
  const {page,el,tab,action,fonts,capture} = await setup(t);
  const row = el('[data-skill-row=luta]');
  const training = row.locator('select');
  await training.selectOption('5');
  await training.blur();
  await el('[data-action=theme]').click();
  await tab('skills');
  const color = el('[data-style=color]');
  await color.fill('hsl(180 100% 50%)');
  await color.blur();
  assert.equal(await el('#skill-mode').inputValue(),'grade');
  await el('[data-layer=individual]').click();
  await color.fill('rgb(180 50 220 / 80%)');
  await color.blur();
  await el('[data-style-action=favorite]').click();
  assert.equal(await el('#skill-mode').inputValue(),'hybrid');
  await el('[data-color-key=name]').click();
  await color.fill('#FACC15'); await color.blur();
  await action('undo');
  assert.notEqual(await color.inputValue(),'#FACC15');
  await action('redo');
  assert.equal(await color.inputValue(),'#FACC15');
  await el('[data-theme-field="skills.quick"]').check();
  await capture('pericias');
  await tab('typography');
  await el('#type-region').selectOption('skills');
  await el('[data-style=family]').selectOption('Cinzel');
  await el('[data-style=bold]').check();
  await page.evaluate(() => document.fonts.ready);
  assert.ok(fonts.has('cinzel.woff2'));
  assert.ok(fonts.size <= 4, [...fonts].join(' '));
  await capture('tipografia');
  await el('#theme-target').selectOption('character');
  await action('apply');
  await page.reload();
  assert.equal(await training.inputValue(),'5');
  assert.equal(await row.locator('.skill-inspect').textContent(),'+5');
  assert.match(await row.locator('.skill-label').evaluate(n=>getComputedStyle(n).fontFamily),/Cinzel/);
  assert.equal(await row.evaluate(r => r.style.getPropertyValue('--skill-bonus')),'#B432DCCC');
  assert.equal(await el('.skill-color:visible').count(),28);
  await row.locator('.skill-color').click();
  assert.equal(await el('#skill-choice').inputValue(),'luta');
  assert.ok(await el('.color-sets button[title="#B432DCCC"]').count() >= 1);
  await el('[data-style-action=reset-skill]').click();
  assert.equal(await row.evaluate(r=>r.style.getPropertyValue('--skill-bonus')),'#00FFFF');
  await action('cancel');
  assert.equal(await row.evaluate(r=>r.style.getPropertyValue('--skill-bonus')),'#B432DCCC');
  await training.selectOption('15');
  await row.locator('[data-part=others]').fill('5');
  await row.locator('[data-part=others]').blur();
  assert.equal(await row.locator('.skill-inspect').textContent(),'+20');
});

test('oito resoluções, prévia com tipografia ampliada e seleção de todos os graus', async t => {
  const {page,el,tab,action,capture} = await setup(t);
  const check = async label => {
    await page.waitForFunction(() => document.querySelector('#sheet-grid').dataset.stacked === String(innerWidth <= 900));
    await page.evaluate(() => document.fonts.ready);
    const result = await page.evaluate(() => {
      const d=document.querySelector('.appearance-dialog[open] .appearance-body');
      return {page:document.documentElement.scrollWidth-innerWidth, dialog:d ? d.scrollWidth - d.clientWidth : 0};
    });
    assert.ok(result.page <= 1 && result.dialog <= 1, label + JSON.stringify(result));
  };
  await el('[data-action=theme]').click(); await tab('typography');
  await el('#type-region').selectOption('skills');
  await el('[data-style=family]').selectOption('Space Grotesk');
  await el('[data-style=size]').fill('160');
  await el('[data-style=tracking]').fill('5');
  for (const [width,height] of widths) {
    await page.setViewportSize({width,height});
    await check(String(width));
    await tab('skills');
    await check('cores '+width);
    if (width === 390) await capture('cores-mobile');
    await tab('typography');
  }
  await action('cancel');
  for (const [width,height] of widths) {
    await page.setViewportSize({width,height});
    if (width<901) await el('#mobile-skills').click();
    await check('ficha '+width);
    const training = el('[data-skill-row=luta] select');
    for (const rank of ['0','5','10','15']) await training.selectOption(rank);
    if (width===390) await capture('ficha-mobile');
    if (width===1920) await capture('ficha');
  }
});
