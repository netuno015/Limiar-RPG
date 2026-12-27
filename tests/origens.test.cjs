const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const rules = require('../assent/regras.js');
const { origins, mechanics, motor, powers, resourceValues } = rules;
const integration = require('../assent/origem-ficha.js');
const library = {book:require('../assent/acervo.js'),model:require('../assent/aprendizado.js')};
function agent(job='Ocultista',level=10) {
  const core = rules.normalizeResourceSheet({identity:{name:'Eva',class:job},attributes:{INT:3,PRE:3},progress:{level},trainingPlan:{selected:[],origin:[]}});
  return {...core,skills:mechanics.skillTraining({},job,3,core.trainingPlan),abilities:[],inventory:[],attacks:[],rituals:[]};
}
const choose = (s,id,options) => ({...s,...integration.apply(s,id ? {originId:id,...options} : null,randomUUID,library)});
const combat = (s,op,fields) => rules.applyResourceCommand(s,{kind:'combat',op,...fields}).sheet;
const use = (s,action,fields) => combat(s,'origin',{originId:s.trainingPlan.originId,action,...fields});
const check = (s,skill) => use(s,'test',{skill,attribute:mechanics.skillIndex.get(skill).attr,confirmed:true});

test('as 400 combinações de 2d20 resolvem exatamente uma das 26 origens',()=>{
  const frequency = new Map();
  assert.equal(origins.entries.length,26);
  for (let a=1;a<=20;a++) for(let b=1;b<=20;b++) {
    const both=[a,b];
    const {total,entry,dice}=origins.draw(()=>(both.shift()-.5)/20);
    assert.deepEqual(dice,[a,b]);
    assert.equal(total,a+b);
    assert.deepEqual(origins.entries.filter(e=>e.min<=total && e.max>=total),[entry]);
    frequency.set(entry.id,(frequency.get(entry.id)||0)+1);
    if(a===8 && b===14) assert.equal(entry.name,'Investigador');
  }
  assert.equal(frequency.size,26);
  assert.equal(frequency.get('vitima'),3);
  assert.equal(frequency.get('executivo'),20);
  for (const e of origins.entries) {
    assert.equal(origins.chance(e),frequency.get(e.id)/400);
    assert.ok(e.description && e.usage && e.example && e.power);
    for (const k of e.skills) assert.ok(mechanics.skillIndex.has(k));
    const s=choose(agent(),e.id,{giftKey:'sensitivo'});
    assert.equal(s.identity.origin,e.name);
    assert.deepEqual(s.trainingPlan.origin,e.skills);
    assert.equal(integration.linked(s).grant.name,e.power);
    assert.equal(choose(s,e.id).abilities.length,s.abilities.length);
  }
});

test('Cultista Ocultista substitui Ocultismo sem consumir os seis treinos da classe nem somar +10',()=>{
  const s=agent('Ocultista',1);
  s.trainingPlan.selected=['ciencias','fortitude','investigacao','crime','iniciativa','intuicao'];
  const result=choose(s,'cultista-arrependido',{swaps:['artes'],giftKey:'sangue-de-ferro'});
  const dist=mechanics.skillAllowance('Ocultista',3,result.trainingPlan);
  assert.equal(dist.remaining,0);
  assert.equal(Object.values(result.skills).filter(skill=>skill.training===5).length,10);
  assert.deepEqual(result.skills.ocultismo.sources,['Classe','Origem']);
  assert.equal(result.skills.ocultismo.training,5);
  assert.equal(result.skills.artes.training,5);
  assert.equal(result.skills.vontade.training,5);
  assert.equal(result.abilities.length,2);
  assert.throws(()=>choose(s,'cultista-arrependido',{giftKey:'surto-temporal'}),/Morte/);
  const after=choose(result,'policial');
  assert.equal(after.abilities.length,1);
  assert.deepEqual(after.trainingPlan.selected,s.trainingPlan.selected);
  assert.equal(after.skills.artes.training,0);
  assert.equal(after.skills.vontade.training,5);
  assert.equal(after.skills.ocultismo.training,5);
  for (const [job,san] of [['Combatente',6],['Especialista',8],['Ocultista',10]]) {
    const c=choose(agent(job,1),'cultista-arrependido',{giftKey:'sensitivo'});
    assert.equal(origins.sanity(c).initial,san);
    assert.equal(origins.sanity({...c,progress:{nex:10}}).max,san+san/2);
  }
});

test('Combatente escolhe as duas perícias de classe e resolve repetições separadamente',()=>{
  const s=choose(agent('Combatente'),'lutador',{classPicks:['luta','reflexos'],swaps:['crime','intuicao']});
  const plan=mechanics.skillAllowance('Combatente',3,s.trainingPlan);
  assert.equal(plan.selectable,4);
  assert.deepEqual(plan.collisions,['luta','reflexos']);
  assert.deepEqual(plan.swaps,['crime','intuicao']);
  assert.equal(s.skills.luta.training,5);
  assert.equal(s.skills.intuicao.training,5);
});

test('Combatente mantém as perícias de classe e as substituições ainda válidas ao trocar ou retirar a origem',()=>{
  const initial=agent('Combatente');
  const classPicks=['luta','reflexos'];
  const partial=choose(initial,'lutador',{classPicks,swaps:['','artes']});
  assert.deepEqual(partial.trainingPlan.swaps,['','artes']);
  const full=choose(partial,'lutador',{swaps:['crime','artes']});
  const next=choose(full,'vitima');
  assert.deepEqual(next.trainingPlan.classPicks,classPicks);
  assert.deepEqual(next.trainingPlan.swaps,['artes']);
  assert.equal(next.skills.artes.training,5);
  assert.equal(next.skills.crime.training,0);
  assert.equal(next.skills.reflexos.training,5);
  const removed=choose(next,null);
  assert.deepEqual(removed.trainingPlan.classPicks,classPicks);
  assert.equal(removed.skills.luta.training,5);
  assert.equal(removed.skills.reflexos.training,5);
  assert.equal(removed.skills.artes.training,0);
  assert.equal(removed.skills.vontade.training,0);
  const reloaded=rules.normalizeResourceSheet(JSON.parse(JSON.stringify(removed)));
  assert.deepEqual(reloaded.trainingPlan,removed.trainingPlan);
  assert.deepEqual(choose(removed,'academico').trainingPlan.classPicks,classPicks);
});

test('escolha livre em comum pode ser transferida sem mudar os treinos manuais ou somar dois +5',()=>{
  const s=agent('Especialista');
  s.trainingPlan.selected=['investigacao','luta'];
  s.skills.investigacao={training:10,manualTraining:10,others:-2};
  const keep=choose(s,'universitario');
  assert.deepEqual(keep.trainingPlan.selected,s.trainingPlan.selected);
  const moved=choose(keep,'universitario',{replacements:{investigacao:'artes'}});
  assert.deepEqual(moved.trainingPlan.selected,['artes','luta']);
  assert.equal(moved.skills.artes.training,5);
  assert.equal(moved.skills.investigacao.training,10);
  assert.equal(moved.skills.investigacao.others,-2);
  assert.throws(()=>choose(keep,'universitario',{replacements:{luta:'crime'}}),/substituição/);
  assert.throws(()=>choose(keep,'universitario',{replacements:{investigacao:'atualidades'}}),/substituição/);
  assert.throws(()=>choose(keep,'universitario',{replacements:{investigacao:'luta'}}),/repetidas/);
  const manual=choose({...s,trainingPlan:null},'universitario');
  const removed=choose(manual,null);
  removed.skills.artes.training=15;
  const back=choose(removed,'artista');
  assert.equal(back.skills.artes.training,15);
  assert.equal(choose(back,null).skills.artes.training,15);
});

test('trocar e retirar a origem mantém dano, treinos independentes e habilidades manuais',()=>{
  const s=agent('Especialista');
  s.trainingPlan=null;
  s.identity.origin='História escrita pelo jogador';
  s.abilities=[{id:'privado',name:'Calejado',category:'origin'}];
  s.skills.fortitude={training:10,others:3};
  s.resources.hp.current-=9;
  const base=resourceValues(s);
  const t=choose(s,'desgarrado');
  assert.equal(s.identity.origin,'História escrita pelo jogador');
  assert.equal(resourceValues(t).hp.max,base.hp.max+10);
  assert.equal(resourceValues(t).hp.current,base.hp.current+10);
  assert.equal(resourceValues(rules.normalizeResourceSheet(JSON.parse(JSON.stringify(t)))).hp.max,base.hp.max+10);
  assert.equal(t.skills.sobrevivencia.training,5);
  const p=choose(t,'policial');
  assert.deepEqual(resourceValues(p),base);
  assert.equal(p.skills.sobrevivencia.training,0);
  assert.equal(p.skills.fortitude.training,10);
  assert.equal(p.skills.fortitude.others,3);
  assert.equal(rules.defenseFor(p).defense,rules.defenseFor(s).defense+2);
  const removed=choose(p,null);
  assert.equal(removed.trainingPlan,null);
  assert.deepEqual(removed.abilities,s.abilities);
  assert.equal(removed.skills.pontaria.training,0);
  assert.equal(removed.skills.fortitude.training,10);
});

test('Dedicação separa reserva, limite e DT. Vítima preserva a perda de SAN até a etapa 20',()=>{
  const s=agent('Ocultista',5);
  const u=choose(s,'universitario');
  assert.equal(resourceValues(u).determination.max-resourceValues(s).determination.max,3);
  assert.equal(powers.limit(u),6);
  assert.equal(motor.difficulty(u).total,18);
  const v=choose(agent(),'vitima');
  const san=origins.sanity(v);
  assert.equal(san.bonus,10);
  const loss=use(v,'notes',{sanity:san.max-8});
  const next=rules.applyResourceCommand(loss,{kind:'progression',patch:{level:20}}).sheet;
  assert.equal(origins.sanity(next).bonus,20);
  assert.equal(origins.sanity(next).current,origins.sanity(next).max-8);
  assert.equal(resourceValues(choose(agent('Combatente',20),'desgarrado')).hp.max,resourceValues(agent('Combatente',20)).hp.max+20);
});

test('poderes de perícia verificam o atributo efetivo, a substituição e o contexto',()=>{
  const forId=id=>choose(agent(),id);
  const athlete=forId('atleta');
  assert.equal(origins.offer(athlete,'atletismo','FOR').bonus,5);
  assert.equal(origins.offer(athlete,'atletismo','INT'),null);
  assert.equal(origins.offer(athlete,'pontaria','AGI'),null);
  assert.equal(origins.offer(athlete,'luta','FOR'),null);
  assert.equal(origins.offer(forId('academico'),'atletismo','INT').bonus,5);
  assert.equal(origins.offer(forId('ti'),'religiao','PRE').replace,'tecnologia');
  assert.equal(origins.offer(forId('executivo'),'atualidades','INT').cost,2);
  assert.equal(origins.offer(forId('servidor-publico'),'ciencias','INT').bonus,0);
  assert.equal(origins.offer(forId('trabalhador-rural'),'adestramento','PRE').bonus,5);
  assert.equal(origins.offer(forId('religioso'),'religiao','PRE').bonus,5);
  const theorist=forId('teorico-da-conspiracao');
  theorist.attributes.INT=4;
  assert.equal(combat(theorist,'damage',{damageType:'mental',amount:9}).resources.hp.current,theorist.resources.hp.current-5);
});

test('o gasto e o limite de cena são atômicos, inclusive após recarregar',()=>{
  for (const [key,cost] of [['investigador',1],['trambiqueiro',2]]) {
    const s=choose(agent(),key);
    const first=check(s,'percepcao');
    assert.equal(first.resources.determination.current,s.resources.determination.current-cost);
    const saved=rules.normalizeResourceSheet(JSON.parse(JSON.stringify(first)));
    assert.throws(()=>check(combat(saved,'next-turn'),'percepcao'),/indisponível/);
    assert.doesNotThrow(()=>check(combat(saved,'new-scene'),'percepcao'));
    const poor=structuredClone(s);
    poor.resources.determination.current=0;
    assert.throws(()=>check(poor,'percepcao'),/insuficiente/);
    assert.ok(origins.offer(poor,'percepcao','PRE'));
    assert.throws(()=>use(s,'test',{skill:'percepcao',attribute:'PRE',confirmed:false}));
  }
  const m=choose(agent(),'mercenario');
  const move=use(m,'movement');
  assert.equal(move.resources.determination.current,m.resources.determination.current-2);
  assert.throws(()=>use(move,'movement'));
  assert.throws(()=>use(combat(m,'next-turn'),'movement'));
});

test('sessão, missão e cena são independentes',()=>{
  const s=choose(agent(),'amnesico');
  assert.deepEqual(s.trainingPlan.origin,[]);
  assert.throws(()=>choose(s,'amnesico',{origin:['crime','crime']}));
  assert.throws(()=>choose(s,'amnesico',{origin:['crime','luta','artes']}));
  const incomplete=choose(s,'amnesico',{origin:['artes']});
  assert.equal(incomplete.skills.artes.training,5);
  const failed=use(s,'memory',{reward:0});
  assert.throws(()=>use(combat(failed,'new-scene'),'memory',{reward:4}));
  const won=use(use(failed,'session'),'memory',{reward:4});
  assert.equal(powers.remaining(won),4);
  const spent=combat(won,'spend',{amount:3});
  assert.equal(powers.remaining(spent),1);
  assert.equal(spent.resources.determination.current,won.resources.determination.current);
  assert.equal(powers.remaining(use(spent,'session')),0);
  const artist=choose(agent(),'artista');
  const recognized=use(artist,'art',{person:'Visitante',work:'Quadro'});
  assert.throws(()=>use(combat(recognized,'new-scene'),'art',{person:'Outro',work:'Quadro'}));
  assert.equal(origins.offer(recognized,'diplomacia','PRE').bonus,5);
  assert.equal(origins.offer(use(recognized,'mission'),'diplomacia','PRE'),null);
});

test('equipamento escolhido, arma de fogo e corpo a corpo respeitam id e multiplicador',()=>{
  const s=agent('Especialista');
  const gun={id:'pistola',name:'Pistola',weaponType:'firearm',attribute:'AGI',check:'pontaria',criticalAt:20,multiplier:2,components:[{formula:'1d8+3',type:'balistico'}]};
  const bow={...gun,weaponType:'ranged',id:'arco'};
  const blade={...gun,weaponType:'melee',id:'faca',check:'luta',attribute:'FOR'};
  s.attacks=[gun,bow,blade];
  s.inventory=[{id:'kit',category:3,weight:2,quantity:1}];
  const engineer=choose(s,'engenheiro',{gear:'kit',profession:'Técnico'});
  assert.equal(origins.category(engineer,s.inventory[0]),2);
  assert.equal(s.inventory[0].category,3);
  assert.equal(motor.load(s).used,motor.load(engineer).used);
  const hit=(sheet,weapon,mode='damage')=>rules.resolveAction(sheet,rules.weaponAction(sheet,weapon,null,false,mode),()=>0).damage.total;
  assert.equal(hit(choose(s,'lutador'),blade),6);
  assert.equal(hit(choose(s,'lutador'),blade,'critical'),7);
  assert.equal(hit(choose(s,'militar'),gun),6);
  assert.equal(hit(choose(s,'militar'),bow),4);
  assert.throws(()=>choose(s,'operario',{gear:'faca',profession:'Cozinheiro'}));
  const worker=choose(s,'operario',{gear:'faca',profession:'Cozinheiro',approved:true});
  const action=rules.weaponAction(worker,{...blade,weaponId:'faca',id:'ataque'},null,false,'test');
  assert.deepEqual([action.threshold,action.multiplier,action.attackBonus],[19,2,1]);
  assert.equal(hit(worker,blade),5);
  assert.equal(hit(worker,bow),4);
});

test('no navegador, origens preservam texto livre, comparam, sorteiam e descontam uma só vez na cena',async t=>{
  const {chromium}=require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
  const browser=await chromium.launch(process.env.LIMIAR_BROWSER ? {executablePath:process.env.LIMIAR_BROWSER}:{});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:360,height:740}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(()=>{
    const key='limiar-rpg-v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({active:'eva',characters:[
      {id:'eva',identity:{name:'Eva',class:'Ocultista',origin:'Livre <arquivo>'},progress:{level:5},
        skills:{investigacao:{training:10,others:2},percepcao:{training:0,others:0}}}
    ]}));
  });
  const q=sel=>page.locator(sel);
  const open=()=>q('.origin-link').click();
  const confirm=()=>q('.origin-book [type=submit]').click();
  await page.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../index.html')).href);
  await open();
  assert.equal(await q('[data-origin]').count(),26);
  await q('[name=compare]').selectOption('vitima');
  assert.equal(await q('.origin-detail').count(),2);
  await q('[data-draw]').click();
  assert.match(await q('.origin-book [role=status]').innerText(),/\d+ \+ \d+ = \d+/);
  await page.getByLabel('Buscar origem').fill('teorico');
  assert.equal(await q('[data-origin]').count(),1);
  assert.ok(await q('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1));
  await q('#dialog [data-action=close-dialog]').first().click();
  assert.match(await q('.origin-link').innerText(),/Livre <arquivo>/);
  await open();await q('[data-origin=investigador]').click();await confirm();
  await page.setViewportSize({width:1366,height:840});
  const perceive=q('[data-action=roll-skill][data-value=percepcao]');
  await perceive.click();
  await q('#dialog [name=confirmed]').check();
  await q('#dialog [type=submit]').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters.find(s=>s.id==='eva').combat?.scene?.clue);
  await page.reload();
  await perceive.click();
  assert.equal(await q('#dialog[open]').count(),0);
  await q('[data-action=new-turn]').click();
  await perceive.click();
  assert.equal(await q('#dialog[open]').count(),0);
  await q('[data-action=new-scene]').click();
  await q('#dialog [type=submit]').click();
  await perceive.click();
  assert.match(await q('#dialog-title').innerText(),/Faro para Pistas/);
  await q('#dialog [data-action=close-dialog]').first().click();
  await open();await q('[data-origin=universitario]').click();
  assert.match(await q('.origin-change').innerText(),/Faro para Pistas/);
  await confirm();
  assert.equal(await q('[data-skill=investigacao][data-part=training]').inputValue(),'10');
  assert.equal(await q('[data-skill=percepcao][data-part=training]').inputValue(),'0');
  assert.deepEqual(errors,[]);
});

test('criação guiada conclui um Ocultista Cultista com dez perícias, duas habilidades e um rascunho retomado',async t=>{
  const {chromium}=require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
  const browser=await chromium.launch(process.env.LIMIAR_BROWSER ? {executablePath:process.env.LIMIAR_BROWSER}:{});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:840}});
  page.setDefaultTimeout(12000);
  const q=sel=>page.locator(sel);
  const create=async()=>{
    await page.getByRole('navigation',{name:'Menu principal'}).getByRole('button',{name:'Agentes'}).click();
    await page.getByRole('button',{name:'Novo agente',exact:true}).click();
  };
  await page.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../index.html')).href);
  await create();
  await page.getByLabel('Nome do personagem').fill('Marina');
  await q('[data-wizard=origin]').click();
  await q('[data-origin=cultista-arrependido]').click();
  await q('[name=giftKey]').selectOption('sangue-de-ferro');
  await q('.origin-book [type=submit]').click();
  const next=()=>q('[data-wizard=next]').click();
  await next();await q('[data-wizard=class][data-option=Ocultista]').click();
  await next();await q('[data-wizard=suggest]').click();await next();
  await q('[name=swap0]').selectOption('artes');
  for (const k of ['ciencias','fortitude','investigacao','crime','iniciativa','intuicao']) await q(`input[name=trained][value=${k}]`).check();
  await page.reload();
  await create();
  assert.equal(await q('[name=swap0]').inputValue(),'artes');
  assert.equal(await q('[name=trained]:checked').count(),10);
  await q('[data-origin-gift]').filter({hasText:'Sangue de Ferro'}).waitFor();
  assert.equal(await q('.wizard-stats b').first().innerText(),'15');
  await next();await q('[data-wizard=create]').click();
  await page.getByRole('heading',{name:'Marina',exact:true}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('limiar-rpg-v1'))?.characters?.some(s=>s.identity.name==='Marina'));
  const sheet=await page.evaluate(()=>JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters.find(s=>s.identity.name==='Marina'));
  assert.equal(Object.values(sheet.skills).filter(s=>s.training===5).length,10);
  assert.deepEqual(sheet.abilities.map(a=>a.name),['Traços do Outro Lado','Sangue de Ferro']);
  assert.equal(resourceValues(rules.normalizeResourceSheet(sheet)).hp.max,15);
  assert.equal(sheet.trainingPlan.originId,'cultista-arrependido');
});

test('a prévia no celular mostra mudanças reais, permite cancelar e preserva as escolhas após recarregar',async t=>{
  const {chromium}=require(process.env.LIMIAR_PLAYWRIGHT || 'playwright');
  const browser=await chromium.launch(process.env.LIMIAR_BROWSER ? {executablePath:process.env.LIMIAR_BROWSER}:{});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:360,height:740}});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const s=agent('Combatente',5);
  s.id='agente-32';
  s.trainingPlan.selected=['crime','investigacao'];
  const local=choose(s,'lutador',{classPicks:['luta','reflexos'],swaps:['artes','intuicao']});
  await page.addInitScript(sheet=>{
    const key='limiar-rpg-v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({characters:[sheet],active:sheet.id}));
  },local);
  const q=sel=>page.locator(sel);
  await page.goto(require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../index.html')).href);
  await q('.origin-link').click();
  await q('[data-origin=vitima]').click();
  assert.equal(await q('[name=swap0]').inputValue(),'intuicao');
  await q('[data-origin=universitario]').click();
  await q('[name=free-investigacao]').selectOption('artes');
  await q('[data-review]').click();
  assert.match(await q('.origin-diff').innerText(),/PD por turno · 5 → 6/);
  assert.ok(await q('.origin-page').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await q('[data-remove]').click();
  await page.locator('.origin-book').getByRole('button',{name:'Voltar'}).click();
  assert.equal(await q('[name=free-investigacao]').inputValue(),'artes');
  await q('.origin-book [type=submit]').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters.find(a=>a.id==='agente-32').trainingPlan.originId==='universitario');
  await page.reload();
  await q('.origin-link').click();
  await q('[data-remove]').click();
  assert.doesNotMatch(await q('.origin-diff').innerText(),/Luta|Reflexos|Artes/);
  await q('[data-remove]').click();
  await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters.find(a=>a.id==='agente-32').trainingPlan.originId);
  await page.reload();
  await q('.origin-link').waitFor();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('limiar-rpg-v1')).characters.find(a=>a.id==='agente-32'));
  assert.deepEqual(saved.trainingPlan.classPicks,['luta','reflexos']);
  assert.deepEqual(saved.trainingPlan.selected,['crime','artes']);
  for (const key of ['luta','reflexos','crime','artes']) assert.equal(saved.skills[key].training,5);
  assert.equal(saved.skills.investigacao.training,0);
  assert.deepEqual(errors,[]);
});
