// Parte 32 · Catálogo e tabela de 2d20 da versão 1.3 fornecida para o LIMIAR.
(() => {
  'use strict';
  const entries = [
    {
      "id": "academico",
      "name": "Acadêmico",
      "power": "Saber é Poder",
      "training": "Ciências / Investigação",
      "skills": [
        "ciencias",
        "investigacao"
      ],
      "min": 2,
      "max": 8,
      "usage": "2 PE",
      "description": "Em um teste que use INT, você pode pagar 2 PE para somar 5 ao resultado.",
      "example": "Confira o atributo usado na rolagem, inclusive quando outra habilidade o substitui. Um resultado 17 passa a 22."
    },
    {
      "id": "agente-de-saude",
      "name": "Agente de Saúde",
      "power": "Técnica Medicinal",
      "training": "Intuição / Medicina",
      "skills": [
        "intuicao",
        "medicina"
      ],
      "min": 9,
      "max": 10,
      "usage": "Passivo",
      "description": "Ao curar alguém, acrescente seu INT ao total de PV recuperados.",
      "example": "Com INT 3 e cura de 12, ofereça 15 PV, respeitando o máximo do alvo. Aplique o bônus uma vez ao total."
    },
    {
      "id": "amnesico",
      "name": "Amnésico",
      "power": "Vislumbres do Passado",
      "training": "Duas escolhidas pelo mestre",
      "skills": [],
      "min": 11,
      "max": 11,
      "usage": "1 por sessão",
      "description": "Tente reconhecer uma pessoa ou lugar do passado com INT contra DT 10. Sucesso concede 1d4 PE temporários. O mestre decide se também há uma pista.",
      "example": "Guarde dois campos de perícia pendentes se o mestre estiver ausente. Registre a tentativa mesmo em caso de falha. Uma cena nova não renova o uso."
    },
    {
      "id": "artista",
      "name": "Artista",
      "power": "Magnum Opus",
      "training": "Artes / Enganação",
      "skills": [
        "artes",
        "enganacao"
      ],
      "min": 12,
      "max": 13,
      "usage": "1 por missão",
      "description": "Em uma interação, escolha quem reconhece sua obra. Contra essa pessoa, ganhe +5 nos testes de PRE e de perícias que usem PRE. O mestre pode autorizar outros casos de reconhecimento.",
      "example": "Registre a obra e a pessoa que reconheceu o artista. Não acrescente +5 a todas as rolagens sociais da ficha."
    },
    {
      "id": "atleta",
      "name": "Atleta",
      "power": "110%",
      "training": "Acrobacia / Atletismo",
      "skills": [
        "acrobacia",
        "atletismo"
      ],
      "min": 14,
      "max": 15,
      "usage": "2 PE",
      "description": "Em uma perícia baseada em FOR ou AGI, gaste 2 PE por +5. Luta e Pontaria ficam de fora.",
      "example": "Ofereça a opção em Atletismo com FOR. Oculte-a em Pontaria mesmo que o teste use AGI."
    },
    {
      "id": "chef",
      "name": "Chef",
      "power": "Ingrediente Secreto",
      "training": "Fortitude / Profissão (cozinheiro)",
      "skills": [
        "fortitude",
        "profissao"
      ],
      "min": 16,
      "max": 16,
      "usage": "Interlúdio",
      "description": "Use Alimentar-se para preparar uma refeição especial. Você e quem também escolheu essa ação recebem dois benefícios de prato. É permitido repetir um benefício e acumular seus efeitos.",
      "example": "Permita duas escolhas iguais. Selecione apenas os participantes da refeição antes de aplicar os efeitos."
    },
    {
      "id": "criminoso",
      "name": "Criminoso",
      "power": "O Crime Compensa",
      "training": "Crime / Furtividade",
      "skills": [
        "crime",
        "furtividade"
      ],
      "min": 17,
      "max": 17,
      "usage": "Fim de missão",
      "description": "Reserve um item encontrado na missão. Na missão seguinte, ele fica fora da cota de itens da patente.",
      "example": "No LIMIAR sem patentes, registre a procedência e reserve o item para a próxima missão. Preserve o peso. Se não houver cota, não invente outro bônus."
    },
    {
      "id": "cultista-arrependido",
      "name": "Cultista Arrependido",
      "power": "Traços do Outro Lado",
      "training": "Ocultismo / Religião",
      "skills": [
        "ocultismo",
        "religiao"
      ],
      "min": 18,
      "max": 18,
      "usage": "Criação",
      "description": "Escolha um poder paranormal elegível. A SAN inicial corresponde à metade do valor inicial da classe.",
      "example": "Na criação, Combatente começa com 6 SAN, Especialista com 8 e Ocultista com 10. Não divida os ganhos posteriores. Em uma ficha com PD, mostre a conversão configurada pelo mestre."
    },
    {
      "id": "desgarrado",
      "name": "Desgarrado",
      "power": "Calejado",
      "training": "Fortitude / Sobrevivência",
      "skills": [
        "fortitude",
        "sobrevivencia"
      ],
      "min": 19,
      "max": 19,
      "usage": "Passivo",
      "description": "Cada 5% de NEX concede 1 PV adicional.",
      "example": "Em 50%, exiba +10 PV máximos. Recalcule o total a partir da progressão, sem adicionar o bônus novamente a cada acesso."
    },
    {
      "id": "engenheiro",
      "name": "Engenheiro",
      "power": "Ferramenta Favorita",
      "training": "Profissão / Tecnologia",
      "skills": [
        "profissao",
        "tecnologia"
      ],
      "min": 20,
      "max": 20,
      "usage": "Escolha de item",
      "description": "Escolha um item que não seja arma. Para você, a categoria dele cai um grau.",
      "example": "Registre a profissão e o item. Mostre a categoria efetiva, por exemplo, III → II. O espaço ocupado permanece igual."
    },
    {
      "id": "executivo",
      "name": "Executivo",
      "power": "Processo Otimizado",
      "training": "Diplomacia / Profissão",
      "skills": [
        "diplomacia",
        "profissao"
      ],
      "min": 21,
      "max": 21,
      "usage": "2 PE",
      "description": "Some 5 por 2 PE em um teste de perícia de um teste estendido ou na revisão de documentos físicos ou digitais.",
      "example": "Pergunte pelo contexto do teste. Uma revisão digital também é elegível, mesmo quando a perícia usada não é Profissão."
    },
    {
      "id": "investigador",
      "name": "Investigador",
      "power": "Faro para Pistas",
      "training": "Investigação / Percepção",
      "skills": [
        "investigacao",
        "percepcao"
      ],
      "min": 22,
      "max": 23,
      "usage": "1 PE · 1 por cena",
      "description": "Gaste 1 PE para acrescentar 5 a uma busca por pistas, uma vez na cena.",
      "example": "Mostre a ação ao procurar uma pista, inclusive com Percepção. Usar Investigação para outra finalidade não basta."
    },
    {
      "id": "lutador",
      "name": "Lutador",
      "power": "Mão Pesada",
      "training": "Luta / Reflexos",
      "skills": [
        "luta",
        "reflexos"
      ],
      "min": 24,
      "max": 24,
      "usage": "Passivo",
      "description": "Acrescente 2 ao dano dos ataques corpo a corpo.",
      "example": "Um golpe de 1d8+3 passa a 1d8+5. Preserve a rolagem de acerto e o multiplicador de crítico."
    },
    {
      "id": "magnata",
      "name": "Magnata",
      "power": "Patrocinador da Ordem",
      "training": "Diplomacia / Pilotagem",
      "skills": [
        "diplomacia",
        "pilotagem"
      ],
      "min": 25,
      "max": 25,
      "usage": "Passivo",
      "description": "Considere seu limite de crédito um patamar acima do habitual.",
      "example": "Se a campanha não usa crédito, mantenha o benefício como anotação. Não altere dinheiro, espaços, categoria ou dados de ataque."
    },
    {
      "id": "mercenario",
      "name": "Mercenário",
      "power": "Posição de Combate",
      "training": "Iniciativa / Intimidação",
      "skills": [
        "iniciativa",
        "intimidacao"
      ],
      "min": 26,
      "max": 26,
      "usage": "2 PE · 1º turno",
      "description": "No seu primeiro turno de uma cena de ação, 2 PE concedem uma ação de movimento adicional.",
      "example": "Ofereça o movimento extra no primeiro turno do agente. Não converta em ação padrão nem repita ao reconectar."
    },
    {
      "id": "militar",
      "name": "Militar",
      "power": "Para Bellum",
      "training": "Pontaria / Tática",
      "skills": [
        "pontaria",
        "tatica"
      ],
      "min": 27,
      "max": 27,
      "usage": "Passivo",
      "description": "Some 2 ao dano causado com armas de fogo.",
      "example": "Confira o tipo de arma. Um arco não recebe o bônus só porque usa Pontaria. Um disparo de 2d6 passa a 2d6+2."
    },
    {
      "id": "operario",
      "name": "Operário",
      "power": "Ferramenta de Trabalho",
      "training": "Fortitude / Profissão",
      "skills": [
        "fortitude",
        "profissao"
      ],
      "min": 28,
      "max": 28,
      "usage": "Escolha do mestre e jogador",
      "description": "Com aval do mestre, escolha uma arma simples ou tática compatível com o ofício. Ganhe proficiência nela, +1 no ataque, +1 no dano e +1 na margem de ameaça.",
      "example": "Peça a profissão e a arma. Se a ameaça original era 20, passa a 19. Não aumente o multiplicador. Aplique os efeitos apenas à escolha aprovada."
    },
    {
      "id": "policial",
      "name": "Policial",
      "power": "Patrulha",
      "training": "Percepção / Pontaria",
      "skills": [
        "percepcao",
        "pontaria"
      ],
      "min": 29,
      "max": 30,
      "usage": "Passivo",
      "description": "Acrescente 2 à Defesa.",
      "example": "Defesa 14 passa a 16. Identifique Patrulha na composição da Defesa e preserve o valor do equipamento."
    },
    {
      "id": "religioso",
      "name": "Religioso",
      "power": "Acalentar",
      "training": "Religião / Vontade",
      "skills": [
        "religiao",
        "vontade"
      ],
      "min": 31,
      "max": 31,
      "usage": "Ao acalmar",
      "description": "Ganhe +5 em Religião ao tentar acalmar. Quando conseguir, a pessoa recupera 1d6 + sua PRE em SAN.",
      "example": "Com PRE 3 e resultado 4, a recuperação é de 7 SAN. Mostre o destinatário antes de aplicar e respeite a SAN máxima."
    },
    {
      "id": "servidor-publico",
      "name": "Servidor Público",
      "power": "Espírito Cívico",
      "training": "Intuição / Vontade",
      "skills": [
        "intuicao",
        "vontade"
      ],
      "min": 32,
      "max": 32,
      "usage": "1 PE",
      "description": "Ao testar para ajudar, você pode gastar 1 PE para aumentar em 2 o bônus concedido ao aliado.",
      "example": "Se a ajuda concederia +2, o aliado recebe +4. Preserve o resultado do teste de quem ajudou."
    },
    {
      "id": "teorico-da-conspiracao",
      "name": "Teórico da Conspiração",
      "power": "Eu Já Sabia",
      "training": "Investigação / Ocultismo",
      "skills": [
        "investigacao",
        "ocultismo"
      ],
      "min": 33,
      "max": 33,
      "usage": "Passivo",
      "description": "Sua resistência a dano mental é igual a INT.",
      "example": "Com INT 4 e 9 de dano mental, restam 5. Não reduza automaticamente custos de SAN ou perdas permanentes."
    },
    {
      "id": "ti",
      "name": "T.I.",
      "power": "Motor de Busca",
      "training": "Investigação / Tecnologia",
      "skills": [
        "investigacao",
        "tecnologia"
      ],
      "min": 34,
      "max": 34,
      "usage": "2 PE · aval do mestre",
      "description": "Se o agente tiver internet na ficção e o mestre aceitar, 2 PE permitem resolver um teste de perícia usando Tecnologia.",
      "example": "Mostre a perícia original e a substituta. A conexão real do navegador não determina o acesso do personagem."
    },
    {
      "id": "trabalhador-rural",
      "name": "Trabalhador Rural",
      "power": "Desbravador",
      "training": "Adestramento / Sobrevivência",
      "skills": [
        "adestramento",
        "sobrevivencia"
      ],
      "min": 35,
      "max": 35,
      "usage": "Passivo e 2 PE",
      "description": "Terreno difícil não reduz seu deslocamento. Em Adestramento ou Sobrevivência, você pode pagar 2 PE para ganhar +5 no teste.",
      "example": "Separe a mobilidade gratuita do botão de bônus. Andar por terreno difícil não consome PE."
    },
    {
      "id": "trambiqueiro",
      "name": "Trambiqueiro",
      "power": "Impostor",
      "training": "Crime / Enganação",
      "skills": [
        "crime",
        "enganacao"
      ],
      "min": 36,
      "max": 36,
      "usage": "2 PE · 1 por cena",
      "description": "Uma vez na cena, gaste 2 PE para realizar um teste de Enganação no lugar de outro teste de perícia.",
      "example": "Substitua a rolagem inteira. Preserve o cadastro da perícia original e só renove o uso ao mudar de cena."
    },
    {
      "id": "universitario",
      "name": "Universitário",
      "power": "Dedicação",
      "training": "Atualidades / Investigação",
      "skills": [
        "atualidades",
        "investigacao"
      ],
      "min": 37,
      "max": 38,
      "usage": "Passivo",
      "description": "Ganhe 1 PE máximo inicial e mais 1 nos avanços ímpares seguintes, como 15% e 25%. O limite de PE por turno sobe em 1, sem alterar a DT.",
      "example": "Em NEX 25%, mostre +3 PE máximos e limite de 6 PE em vez de 5. Com PRE 3, a DT básica continua 18. Mantenha três campos separados."
    },
    {
      "id": "vitima",
      "name": "Vítima",
      "power": "Cicatrizes Psicológicas",
      "training": "Reflexos / Vontade",
      "skills": [
        "reflexos",
        "vontade"
      ],
      "min": 39,
      "max": 40,
      "usage": "Passivo",
      "description": "Cada 5% de NEX concede 1 ponto adicional de Sanidade.",
      "example": "Em 50%, o bônus é +10 SAN máximos. Registre a origem do aumento e preserve a Sanidade já perdida."
    }
  ];

  const byId = new Map(entries.map(row => [row.id,row]));
  const get = id => byId.get(id);
  const current = sheet => get(sheet?.trainingPlan?.originId);
  const steps = nex => nex >= 99 ? 20 : Math.max(0, Math.floor(nex / 5));
  const text = value => typeof value === 'string' ? value.trim().slice(0,120) : '';
  const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : '';
  const oneOf = (value,values) => values.includes(value) ? value : values[0];
  const classOptions = [['luta','pontaria'],['fortitude','reflexos']];
  function classPicks(plan) {
    const picks = plan?.classPicks;
    if (!get(plan?.originId) && !(Array.isArray(picks) && classOptions.every((valid,i) => valid.includes(picks[i])))) return {};
    return { classPicks: classOptions.map((options,i) => oneOf(picks?.[i],options)) };
  }
  function draw(random = Math.random) {
    const dice = [1,2].map(() => Math.floor(random() * 20) + 1);
    const total = dice[0] + dice[1];
    return { dice, total, entry: entries.find(item => item.min <= total && item.max >= total) };
  }
  function chance(entry) {
    let pairs = 0;
    for (let sum = entry.min; sum <= entry.max; sum++) pairs += 20 - Math.abs(21 - sum);
    return pairs / 400;
  }

  // O texto livre em identity.origin nunca ativa regras. A troca é sempre explícita.
  function planOptions(plan) {
    const entry = get(plan?.originId);
    if (!entry) return classPicks(plan);
    const worker = entry.id === 'operario';
    const inventory = worker || entry.id === 'engenheiro' || entry.id === 'criminoso';
    const cultist = entry.id === 'cultista-arrependido';
    return {
      originId: entry.id, grantId:id(plan.grantId),
      ...classPicks(plan),
      profession: entry.id === 'chef' ? 'Cozinheiro' : inventory ? text(plan.profession) : '',
      gear: inventory ? id(plan.gear) : '', approved: worker && plan.approved === true,
      giftId: cultist ? id(plan.giftId) : '', ritualId: cultist ? id(plan.ritualId) : '',
      manualOnly: plan.manualOnly === true,
    };
  }

  function sanity(sheet) {
    const job = String(sheet.identity?.class || '').toLowerCase().trim();
    const base = new Map([['combatente',12],['especialista',16],['ocultista',20]]).get(job);
    if (!base) return null;
    const entry = current(sheet)?.id;
    const n = steps(sheet.progress.nex);
    const initial = entry === 'cultista-arrependido' ? base/2 : base;
    const bonus = entry === 'vitima' ? n : 0;
    const max = initial + Math.max(0,n-1)*(base/4) + bonus;
    return { initial, bonus, max, current:Math.max(0,max-(sheet.combat?.originUse?.loss || 0)) };
  }
  function category(sheet,item) {
    return current(sheet)?.id === 'engenheiro' && Number.isInteger(item.category) && sheet.trainingPlan.gear && sheet.trainingPlan.gear === item.id &&
      !item.weaponType ? Math.max(0,item.category-1) : item.category;
  }
  function weapon(sheet,item) {
    const origin = current(sheet)?.id;
    const melee = item.weaponType === 'melee' || (!item.weaponType && item.range === 'melee');
    const work = origin === 'operario' && sheet.trainingPlan.approved && sheet.trainingPlan.gear &&
      sheet.trainingPlan.gear === (item.weaponId || item.id) && !!sheet.trainingPlan.profession;
    const damage = (origin === 'lutador' && melee) || (origin === 'militar' && item.weaponType === 'firearm') ? 2 : work ? 1 : 0;
    return { damage, attack:work ? 1 : 0, margin:work ? 1 : 0 };
  }
  function normalizeUse(raw = {}) {
    const points = (n,max) => Number.isInteger(n) ? Math.min(max,Math.max(0,n)) : 0;
    return {
      loss:points(raw?.loss,999), conversion:text(raw?.conversion),
      attempted:raw?.attempted === true, temporary:points(raw?.temporary,4),
      work:text(raw?.work), person:text(raw?.person), meal:typeof raw?.meal==='string' ? raw.meal.slice(0,380) : '',
      adaptation:text(raw?.adaptation), reserved:id(raw?.reserved), lastReservation:id(raw?.lastReservation),
    };
  }
  // O contexto é confirmado por teste. Bônus pontuais nunca entram em Treino ou Outros.
  function offer(sheet,skill,attribute) {
    const key = current(sheet)?.id;
    const test = !!skill;
    const opts = {
      academico:[attribute === 'INT',2,5,'Teste com Intelecto'],
      atleta:[test && ['FOR','AGI'].includes(attribute) && !['luta','pontaria'].includes(skill),2,5,'Teste físico'],
      executivo:[test,2,5,'Teste estendido ou revisão de documentos'],
      investigador:[test && !sheet.combat.scene.clue,1,5,'Busca por pistas'],
      religioso:[skill === 'religiao',0,5,'Acalmar uma pessoa'],
      'servidor-publico':[test,1,0,'Ajudar um aliado · +2 para o aliado'],
      ti:[test && skill !== 'tecnologia',2,0,'Internet na ficção e autorização do mestre','tecnologia'],
      'trabalhador-rural':[['adestramento','sobrevivencia'].includes(skill),2,5,'Adestramento ou Sobrevivência'],
      trambiqueiro:[test && skill !== 'enganacao' && !sheet.combat.scene.impostor,2,0,'Substituir o teste por Enganação','enganacao'],
      artista:[attribute === 'PRE' && sheet.combat.originUse.person,0,5,'Interação com ' + sheet.combat.originUse.person],
    }[key];
    if (!opts?.[0]) return null;
    const [,cost,bonus,context,replace] = opts;
    return { key, cost, bonus, context, replace, name: get(key).power };
  }

  function action(sheet,command,spend) {
    const entry = current(sheet);
    const use = sheet.combat.originUse, scene = sheet.combat.scene;
    const check = ok => { if (!ok) throw new Error('Poder de origem indisponível. Confira o turno, o contexto e as escolhas.'); };
    const kind = command.action;
    check(entry && entry.id === command.originId);
    if (kind === 'test') {
      const option = offer(sheet, command.skill, command.attribute);
      check(option && command.confirmed === true);
      if (option.cost) spend(option.cost);
      if (entry.id === 'investigador') scene.clue = true;
      if (entry.id === 'trambiqueiro') scene.impostor = true;
    } else if (kind === 'movement') {
      check(entry.id === 'mercenario' && sheet.combat.turn === 1 && !scene.moved);
      spend(2);
      scene.moved = true;
    } else if (kind === 'memory') {
      check(entry.id === 'amnesico' && !use.attempted && Number.isInteger(command.reward) && command.reward >= 0 && command.reward <= 4);
      use.attempted = true;
      use.temporary = command.reward;
    } else if (kind === 'art') {
      check(entry.id === 'artista' && !use.person && text(command.work) && text(command.person));
      use.work = text(command.work); use.person = text(command.person);
    } else if (kind === 'meal') {
      check(entry.id === 'chef' && text(command.meal));
      use.meal = command.meal.trim().slice(0,380);
    } else if (kind === 'session') {
      check(entry.id === 'amnesico');
      use.attempted = false; use.temporary = 0;
    } else if (kind === 'mission') {
      check(['artista','criminoso'].includes(entry.id));
      use.person = ''; use.work = '';
      if (entry.id === 'criminoso') {
        use.reserved = sheet.trainingPlan.gear !== use.lastReservation ? sheet.trainingPlan.gear : '';
        use.lastReservation = sheet.trainingPlan.gear;
      }
    } else if (kind === 'notes') {
      use.conversion = text(command.conversion);
      use.adaptation = text(command.adaptation);
      if (command.sanity !== undefined) {
        const san = sanity(sheet);
        check(san && Number.isInteger(command.sanity) && command.sanity >= 0 && command.sanity <= san.max);
        if (command.sanity !== san.current) use.loss = san.max - command.sanity;
      }
    } else check(false);
    return ['combat', ...(kind === 'movement' || kind === 'test' ? ['determination'] : [])];
  }

  const api = { entries, get, current, steps, draw, chance, classOptions, classPicks, planOptions, sanity, weapon, category, normalizeUse, offer, action };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.LimiarOrigens = api;
})();
