// Textos em formato simples. O editor converte e valida cada cópia antes de adicioná-la à ficha.
(() => {
  'use strict';
  const catalog = [
    {
      "name": "Amaldiçoar Arma",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Uma arma corpo a corpo ou pacote de munição",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Imbui uma arma ou um pacote de munição com Sangue, acrescentando dano desse elemento aos ataques.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Acrescenta +1d6 de dano paranormal."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer acesso ao 2º círculo."
          },
          "description": "• Aumenta o dano adicional para +2d6."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo e afinidade com o elemento."
          },
          "description": "• Aumenta o dano adicional para +4d6."
        }
      }
    },
    {
      "name": "Arma Atroz",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Uma arma corpo a corpo",
      "duration": "Sustentada",
      "resistance": "Nenhuma",
      "description": "Aumenta a capacidade ofensiva de uma arma corpo a corpo, melhorando a precisão e a possibilidade de acertos críticos.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• +2 nos testes de ataque.\n• +1 na margem de ameaça.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer acesso ao 2º círculo."
          },
          "description": "• +5 nos testes de ataque.\n• +1 na margem de ameaça.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo e afinidade com Sangue."
          },
          "description": "• +5 nos testes de ataque.\n• +2 na margem de ameaça.\n• +2 no multiplicador de crítico.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Armadura de Sangue",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Produz uma proteção paranormal utilizando o próprio sangue do conjurador, aumentando sua defesa e, nas versões avançadas, sua resistência física.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• +5 em Defesa."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "description": "• +10 em Defesa.\n• Resistência 5 contra dano balístico, corte, impacto e perfuração."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo e afinidade com Sangue."
          },
          "description": "• +15 em Defesa.\n• Resistência 10 contra dano balístico, corte, impacto e perfuração."
        }
      },
      "notes": "O bônus de Defesa pode acumular com outros rituais, mas não com o bônus concedido por equipamentos."
    },
    {
      "name": "Corpo Adaptado",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Uma pessoa ou animal",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Modifica temporariamente o organismo do alvo, permitindo sua sobrevivência em ambientes naturalmente perigosos.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Concede proteção contra:\n• Calor extremo ambiental.\n• Frio extremo ambiental.\n• Asfixia causada por fumaça densa.\nTambém permite que criaturas que respiram ar respirem debaixo da água e vice-versa."
        },
        "discente": {
          "cost": 3,
          "duration": "1 dia",
          "description": "• Preserva os benefícios básicos.\n• Aumenta a duração para um dia."
        },
        "verdadeiro": {
          "cost": 6,
          "range": "curto",
          "description": "• Altera o alcance para curto.\n• Permite afetar múltiplas pessoas ou animais escolhidos."
        }
      }
    },
    {
      "name": "Distorcer Aparência",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Cena",
      "resistance": "Vontade para desacreditar",
      "description": "Permite assumir outra aparência e alterar altura, peso, cabelo, voz, pele, impressões digitais e características oculares.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• +10 em testes de Enganação relacionados a disfarces.\n• Preserva os atributos e habilidades originais."
        },
        "discente": {
          "cost": 3,
          "range": "curto",
          "description": "• Altera o alcance para curto.\n• Permite transformar outro ser.\n• Um alvo involuntário pode resistir utilizando Vontade."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "description": "• Permite transformar vários seres escolhidos."
        }
      }
    },
    {
      "name": "Fortalecimento Sensorial",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Amplifica os sentidos e a capacidade de reação do personagem, melhorando sua percepção e eficiência em combate.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Concede um dado adicional nos testes das seguintes perícias:\n• Investigação.\n• Luta.\n• Percepção.\n• Pontaria."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer acesso ao 2º círculo."
          },
          "description": "• Mantém os benefícios básicos.\n• Inimigos recebem uma penalidade de um dado nos ataques contra o conjurador."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo e afinidade com Sangue."
          },
          "description": "• Mantém os benefícios básicos.\n• Imunidade à condição Surpreendido.\n• Imunidade à condição Desprevenido.\n• +10 em Defesa.\n• +10 em Reflexos."
        }
      }
    },
    {
      "name": "Ódio Incontrolável",
      "element": "sangue",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Uma pessoa",
      "duration": "Cena",
      "resistance": "Nenhuma indicada",
      "description": "Induz um estado de agressividade extrema, aumentando a capacidade ofensiva e a resistência física do alvo.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• +2 nos testes de ataque corpo a corpo.\n• +2 nas rolagens de dano corpo a corpo.\n• Resistência 5 contra dano balístico.\n• Resistência 5 contra corte.\n• Resistência 5 contra impacto.\n• Resistência 5 contra perfuração.\nPenalidades\nEnquanto estiver sob efeito do ritual, o personagem:\n• Não consegue conjurar rituais.\n• Não consegue realizar ações que exijam calma e concentração.\n• Não consegue utilizar Furtividade.\n• Deve atacar um alvo durante sua rodada, inclusive um aliado caso seja o único disponível ao alcance."
        },
        "discente": {
          "cost": 3,
          "description": "• Mantém os benefícios e restrições básicos.\n• Permite realizar um ataque corpo a corpo adicional contra o mesmo alvo ao utilizar a ação Agredir."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo e afinidade com Sangue."
          },
          "description": "• +5 nos testes de ataque corpo a corpo.\n• +5 nas rolagens de dano corpo a corpo.\n• Reduz pela metade os danos balísticos, de corte, impacto e perfuração."
        }
      }
    },
    {
      "name": "Aprimorar Físico",
      "element": "sangue",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Aprimora temporariamente a capacidade física do alvo, fortalecendo sua musculatura e aumentando seu desempenho em atividades físicas. O alvo escolhe entre receber benefícios em Força ou Agilidade.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "• +1 em Força ou Agilidade."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "description": "• +2 em Força ou Agilidade."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo. Requer afinidade com Sangue."
          },
          "description": "• +3 em Força ou Agilidade."
        }
      }
    },
    {
      "name": "Descarnar",
      "element": "sangue",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Fortitude parcial",
      "description": "Provoca ferimentos paranormais no alvo, causando dano imediato e podendo desencadear uma hemorragia que continua causando dano durante os turnos seguintes.",
      "versions": {
        "normal": {
          "cost": 3,
          "formula": "6d8",
          "type": "generic",
          "description": "• Dano imediato de 6d8.\n• Metade do dano é Corte.\n• Metade do dano é Sangue.\n• Pode aplicar hemorragia severa.\nCaso o alvo falhe na resistência inicial, receberá o dano integral e sofrerá hemorragia.\nCaso tenha sucesso, receberá metade do dano e evitará a hemorragia.\nHemorragia\nNo início de cada turno, o alvo deverá realizar um teste de Fortitude.\n• Falha: sofre 2d8 de dano de Sangue.\n• Sucesso: evita o dano daquela rodada.\n• Dois sucessos consecutivos: encerra a hemorragia."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "formula": "10d8",
          "type": "generic",
          "description": "• Aumenta o dano imediato para 10d8.\n• Aumenta o dano da hemorragia para 4d8."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo. Requer afinidade com Sangue."
          },
          "range": "pessoal",
          "duration": "Sustentada",
          "resistance": "Fortitude nos turnos seguintes",
          "description": "• Altera o alvo para o próprio conjurador.\n• Altera a duração para sustentada.\n• Ataques corpo a corpo recebem +4d8 de dano de Sangue.\n• Os ataques aplicam automaticamente a hemorragia do efeito básico.\n• O atingido poderá realizar os testes de Fortitude nos turnos seguintes.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Flagelo de Sangue",
      "element": "sangue",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 pessoa",
      "duration": "Cena",
      "resistance": "Fortitude parcial",
      "description": "Cria uma marca paranormal no alvo vinculada a uma ordem determinada pelo conjurador. A desobediência provoca uma punição física sobrenatural.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "Sempre que o alvo desobedecer à ordem durante uma rodada, estará sujeito a:\n• 10d6 de dano de Sangue.\n• Condição Enjoado durante a rodada.\nCaso obtenha sucesso em Fortitude:\n• Recebe metade do dano.\n• Evita a condição Enjoado.\nDois sucessos consecutivos nos testes encerram a marca."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "description": "• Permite afetar um ser, exceto criaturas de Sangue.\n• Mantém os efeitos de punição."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo. Requer afinidade com Sangue."
          },
          "duration": "1 dia",
          "description": "• Mantém a ampliação de alvo da versão Discente.\n• Aumenta a duração para um dia."
        }
      }
    },
    {
      "name": "Hemofagia",
      "element": "sangue",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Fortitude reduz à metade",
      "description": "Permite ao conjurador absorver a energia vital de outro ser, causando dano de Sangue e recuperando seus próprios pontos de vida.",
      "versions": {
        "normal": {
          "cost": 3,
          "formula": "6d6",
          "type": "sangue",
          "description": "• Causa 6d6 de dano de Sangue.\n• Recupera uma quantidade de PV equivalente à metade do dano causado.\n• Um sucesso em Fortitude reduz o dano à metade."
        },
        "discente": {
          "cost": 6,
          "formula": "6d6",
          "type": "sangue",
          "resistance": "Nenhuma",
          "description": "• Remove o teste de resistência do ritual.\n• Permite realizar um ataque corpo a corpo como parte da conjuração.\n• Caso o ataque acerte, aplica o dano da arma juntamente com os 6d6 do ritual.\n• Recupera metade do dano total causado."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "range": "pessoal",
          "duration": "Cena",
          "description": "• Altera o alcance para pessoal.\n• Altera o alvo para o conjurador.\n• Aumenta a duração para uma cena.\n• Permite utilizar uma ação padrão por rodada para tocar um ser.\n• Causa 4d6 de dano de Sangue por utilização.\n• Recupera metade do dano causado."
        }
      }
    },
    {
      "name": "Transfusão Vital",
      "element": "sangue",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Nenhuma",
      "description": "Permite transferir parte dos próprios pontos de vida para outro ser, auxiliando na recuperação de aliados feridos. O conjurador deverá permanecer com pelo menos 1 PV após a transferência.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "• Permite transferir até 30 PV."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "description": "• Permite transferir até 50 PV."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "description": "• Permite transferir até 100 PV."
        }
      }
    },
    {
      "name": "Ferver Sangue",
      "element": "sangue",
      "circle": 3,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Sustentada",
      "resistance": "Fortitude parcial",
      "description": "Provoca um aquecimento paranormal no sangue do alvo, causando danos recorrentes e comprometendo suas capacidades físicas.",
      "versions": {
        "normal": {
          "cost": 6,
          "formula": "4d8",
          "type": "sangue",
          "description": "O alvo realiza um teste de Fortitude na conjuração e no início de seus turnos.\nResultado  ·  Consequência\nFalha  ·  4d8 de Sangue e condição Fraco\nSucesso  ·  Metade do dano e evita Fraco naquela rodada\nDois sucessos consecutivos  ·  Encerra o efeito sobre o alvo\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo. Requer afinidade com Sangue."
          },
          "formula": "4d8",
          "type": "sangue",
          "description": "• Permite selecionar múltiplos seres.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Forma Monstruosa",
      "element": "sangue",
      "circle": 3,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Transforma temporariamente o personagem em uma manifestação monstruosa de Sangue, proporcionando benefícios ofensivos e pontos de vida temporários, acompanhados de restrições comportamentais.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Tamanho Grande, +5 em ataques e dano corpo a corpo e 30 PV temporários."
        },
        "discente": {
          "cost": 9,
          "description": "Acrescenta imunidade a:\n• Atordoamento.\n• Fadiga.\n• Sangramento.\n• Sono.\n• Veneno."
        },
        "verdadeiro": {
          "cost": 15,
          "requirements": {
            "notes": "Requer 4º círculo e afinidade com Sangue."
          },
          "description": "Tamanho Grande, +10 em ataques e dano corpo a corpo e 50 PV temporários. Não inclui as imunidades da versão Discente."
        }
      },
      "notes": "Durante a transformação, o personagem perde acesso direto aos equipamentos, preservando seus bônus. Também fica impedido de falar e conjurar rituais.\nSua agressividade obriga a priorizar o ser mais próximo. Quando esse ser for um aliado, um teste de Vontade contra a DT do ritual pode permitir a escolha de outro alvo naquele turno."
    },
    {
      "name": "Purgatório",
      "element": "sangue",
      "circle": 3,
      "execution": "padrao",
      "range": "curto",
      "area": "6 metros de raio",
      "duration": "Sustentada",
      "resistance": "Fortitude parcial",
      "description": "Cria uma área paranormal que dificulta a movimentação dos inimigos e aumenta sua vulnerabilidade a determinados danos físicos.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Inimigos dentro da área recebem vulnerabilidade aos seguintes danos:\n• Balístico.\n• Corte.\n• Impacto.\n• Perfuração.\nQuando um alvo tenta sair da área, sofre 6d6 de dano de Sangue e realiza um teste de Fortitude.\nResultado  ·  Consequência\nSucesso  ·  Consegue sair\nFalha  ·  Permanece na área e perde a ação de movimento\nO sucesso permite sair da área, sem eliminar o dano provocado pela tentativa.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Vomitar Pestes",
      "element": "sangue",
      "circle": 3,
      "execution": "padrao",
      "range": "medio",
      "target": "Enxame Grande",
      "duration": "Sustentada",
      "resistance": "Reflexos reduz à metade",
      "description": "Cria um enxame paranormal formado por pequenas criaturas de Sangue. O conjurador consegue movimentá-lo pelo ambiente para causar dano aos seres que ocupam sua área.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "• Cria um enxame Grande em posição adjacente.\n• Ocupa uma área quadrada de 3 metros de lado.\n• Possui deslocamento de 12 metros.\n• Pode ser movimentado utilizando uma ação de movimento.\n• Causa 5d12 de dano de Sangue no final dos turnos do conjurador aos seres em sua área.\n• Reflexos reduz o dano pela metade.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 8,
          "description": "Acrescenta a condição Agarrado aos alvos que falharem na resistência.\nPara escapar, o alvo pode utilizar uma ação padrão e realizar um teste de:\n• Acrobacia.\n• Atletismo.\nMover o enxame também libera o alvo agarrado.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 11,
          "description": "• O enxame passa para tamanho Enorme.\n• Ocupa um cubo de 6 metros de lado.\n• Recebe deslocamento de voo de 18 metros.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Capturar o Coração",
      "element": "sangue",
      "circle": 4,
      "execution": "padrao",
      "range": "curto",
      "target": "1 pessoa",
      "duration": "Cena",
      "resistance": "Vontade parcial",
      "description": "Manipula paranormalmente os sentimentos de uma pessoa, provocando uma obsessão extrema pelo conjurador e levando o alvo a agir em benefício dele, inclusive contra seus próprios aliados.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "No início de cada turno, o alvo deverá realizar um teste de Vontade contra a DT do ritual.\nResultado  ·  Consequência\nFalha  ·  O alvo utiliza suas capacidades para ajudar o conjurador naquele turno\nSucesso  ·  Evita a obrigação de ajudá-lo naquele turno\nDois sucessos consecutivos  ·  Encerra o ritual\nA influência permanece durante a cena ou até que a condição de encerramento seja atingida."
        }
      }
    },
    {
      "name": "Invólucro de Carne",
      "element": "sangue",
      "circle": 4,
      "execution": "padrao",
      "range": "curto",
      "target": "Uma cópia do conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Permite criar uma duplicata física paranormal do conjurador, utilizando-a para realizar tarefas, enfrentar inimigos ou explorar ambientes.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "A duplicata reproduz a aparência e as estatísticas do personagem, com algumas exceções importantes.\nPossui cópias dos equipamentos mundanos carregados.\nNão possui consciência própria.\nIntelecto e Presença são nulos.\nDepende de instruções para agir.\nPode executar ordens perigosas.\nPode ser controlada diretamente pelo conjurador.\nControle da duplicata\nModalidade  ·  Funcionamento\nOrdem  ·  O conjurador utiliza uma ação de movimento para transmitir uma instrução\nExecução da ordem  ·  A duplicata age ao final do turno do conjurador\nControle direto  ·  O conjurador assume o controle da duplicata no início do turno\nTranse  ·  Durante o controle direto, utiliza os sentidos da cópia\nUma pessoa que interaja com a duplicata poderá realizar um teste de Percepção contra a DT do ritual para identificar sua verdadeira natureza.\nCondições de encerramento\nA cópia desaparece quando:\nSeus pontos de vida chegam a zero.\nEla ultrapassa o alcance permitido.\nA cena termina."
        }
      }
    },
    {
      "name": "Vínculo de Sangue",
      "element": "sangue",
      "circle": 4,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Fortitude anula",
      "description": "Estabelece uma conexão paranormal entre dois seres, permitindo dividir o dano sofrido por um deles.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "O ritual permite escolher entre duas modalidades.\nModalidade 1 — Compartilhar o dano recebido\nSempre que o conjurador sofrer dano, o alvo vinculado poderá realizar um teste de Fortitude.\nCaso falhe, o dano será dividido entre ambos.\nCaso tenha sucesso, o conjurador receberá o dano integral daquele evento.\nModalidade 2 — Vínculo inverso\nO conjurador assume metade do dano que seria recebido pelo alvo vinculado.\nAlvos voluntários dispensam o teste de resistência."
        }
      }
    },
    {
      "name": "Amaldiçoar Arma",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Arma corpo a corpo ou pacote de munição",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Infunde uma arma ou munição com energia paranormal de Morte, acrescentando dano elemental aos ataques realizados. O elemento é escolhido durante o aprendizado do ritual.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Acrescenta 1d6 de dano de Morte."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Aumenta o dano adicional para 2d6 de Morte."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade com Morte."
          },
          "description": "• Aumenta o dano adicional para 4d6 de Morte."
        }
      }
    },
    {
      "name": "Cicatrização",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Nenhuma",
      "description": "Acelera o processo temporal de recuperação do organismo, permitindo que ferimentos sejam tratados instantaneamente. Entretanto, essa recuperação possui uma consequência permanente de envelhecimento.",
      "versions": {
        "normal": {
          "cost": 1,
          "requirements": {
            "notes": "O alvo envelhece um ano."
          },
          "formula": "3d8+3",
          "type": "generic",
          "description": "• Recupera 3d8+3 PV.\n• Envelhece o alvo em um ano."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo. O alvo envelhece um ano."
          },
          "formula": "5d8+5",
          "type": "generic",
          "description": "• Recupera 5d8+5 PV.\n• Mantém o envelhecimento."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo e afinidade com Morte. O alvo envelhece um ano."
          },
          "formula": "7d8+7",
          "type": "generic",
          "range": "curto",
          "description": "• Recupera 7d8+7 PV.\n• Alcance alterado para curto.\n• Permite selecionar vários seres.\n• Mantém o envelhecimento dos alvos afetados."
        }
      }
    },
    {
      "name": "Consumir Manancial",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Instantânea",
      "resistance": "Nenhuma na versão básica",
      "description": "Absorve energia vital do ambiente para produzir uma reserva de pontos de vida temporários.",
      "versions": {
        "normal": {
          "cost": 1,
          "formula": "3d6",
          "type": "generic",
          "description": "• Concede 3d6 PV temporários.\n• Os pontos desaparecem ao final da cena."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "formula": "6d6",
          "type": "generic",
          "description": "• Concede 6d6 PV temporários."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade com Morte."
          },
          "formula": "3d6",
          "type": "morte",
          "area": "Esfera de 6 metros de raio",
          "resistance": "Fortitude reduz à metade",
          "description": "• Afeta uma esfera de 6 metros de raio centrada no conjurador.\n• Causa 3d6 de dano de Morte aos seres vivos afetados.\n• Fortitude reduz o dano pela metade.\n• Converte o dano total causado em PV temporários para o conjurador."
        }
      }
    },
    {
      "name": "Decadência",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Fortitude reduz à metade",
      "description": "Utiliza energia de Morte para provocar deterioração acelerada no organismo do alvo.",
      "versions": {
        "normal": {
          "cost": 1,
          "formula": "2d8+2",
          "type": "morte",
          "description": "• Causa 2d8+2 de dano de Morte.\n• Fortitude reduz o dano pela metade."
        },
        "discente": {
          "cost": 3,
          "formula": "3d8+3",
          "type": "morte",
          "resistance": "Nenhuma",
          "description": "• Aumenta o dano paranormal para 3d8+3.\n• Permite realizar um ataque corpo a corpo com uma arma durante a conjuração.\n• Caso acerte, aplica o dano da arma e do ritual.\n• Remove o teste de resistência do ritual."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "formula": "8d8+8",
          "type": "morte",
          "area": "Explosão de 6 metros de raio",
          "range": "pessoal",
          "description": "• Causa 8d8+8 de dano de Morte.\n• Produz uma explosão de 6 metros de raio centrada no conjurador.\n• Afeta todos os seres na área conforme as regras de área.\n• Fortitude reduz o dano pela metade."
        }
      }
    },
    {
      "name": "Definhar",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Fortitude parcial",
      "description": "Enfraquece fisicamente o alvo, reduzindo sua capacidade de realizar ações e prejudicando suas defesas.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Resultado de Fortitude  ·  Condição\nFalha  ·  Fatigado\nSucesso  ·  Vulnerável"
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "Resultado de Fortitude  ·  Condição\nFalha  ·  Exausto\nSucesso  ·  Fatigado"
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade com Morte."
          },
          "description": "• Mantém os efeitos da versão Discente.\n• Permite selecionar até cinco seres."
        }
      },
      "notes": "Vulnerável  ·  -2 em Defesa\nFraco  ·  Penalidade de um dado nos testes de AGI, FOR e VIG\nFatigado  ·  Fraco e Vulnerável\nExausto  ·  Debilitado, Lento e Vulnerável"
    },
    {
      "name": "Espirais da Perdição",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Nenhuma indicada",
      "description": "Prejudica a capacidade ofensiva do alvo, dificultando a precisão de seus ataques.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Penalidade de 1 dado nos testes de ataque."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Penalidade de 2 dados nos testes de ataque."
        },
        "verdadeiro": {
          "cost": 9,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "• Penalidade de 2 dados nos testes de ataque.\n• Permite selecionar múltiplos seres."
        }
      },
      "notes": "Confirme com o mestre as penalidades em dados de ataque. Os símbolos da referência original estavam parcialmente ilegíveis."
    },
    {
      "name": "Nuvem de Cinzas",
      "element": "morte",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "area": "6 metros de raio · 6 metros de altura",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Produz uma concentração de cinzas paranormais que prejudica a visibilidade e dificulta a identificação dos seres presentes na área.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Distância de observação  ·  Efeito\nAté 1,5 m  ·  Camuflagem leve\nA partir de 3 m  ·  Camuflagem total\nInterações ambientais\n• Vento forte dispersa a nuvem em quatro rodadas.\n• Vendaval dispersa a nuvem em uma rodada.\n• O ritual não funciona debaixo da água."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Permite selecionar seres que consigam enxergar através da nuvem."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "• Torna a nuvem extremamente densa.\n• Fixa o deslocamento dos seres em seu interior em 3 metros.\n• Aplica -2 nos testes de ataque."
        }
      },
      "notes": "Camuflagem leve causa falha em 1 ou 2 no d10 (20%). Camuflagem total causa falha de 1 a 5 (50%)."
    },
    {
      "name": "Desacelerar Impacto",
      "element": "morte",
      "circle": 2,
      "execution": "reacao",
      "range": "curto",
      "target": "1 ser ou objetos de até 10 espaços somados",
      "duration": "Até atingir o solo ou encerrar a cena",
      "resistance": "Nenhuma",
      "description": "Manipula a velocidade de queda de seres e objetos, permitindo evitar danos de quedas e reduzir o impacto de determinados projéteis.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "• Reduz a velocidade de queda para 18 metros por rodada.\n• Evita o dano causado pela queda afetada.\n• Permite proteger o próprio conjurador ou um aliado.\n• Reduz pela metade o dano de projéteis afetados.\nLimitações\nO ritual não funciona contra golpes convencionais de armas corpo a corpo ou movimentos controlados de criaturas voadoras."
        },
        "verdadeiro": {
          "cost": 6,
          "description": "• Permite afetar múltiplos seres ou objetos.\n• Aumenta o limite conjunto para 100 espaços."
        }
      }
    },
    {
      "name": "Eco Espiral",
      "element": "morte",
      "circle": 2,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "2 rodadas",
      "resistance": "Fortitude reduz à metade",
      "description": "Permite registrar o dano recebido por um alvo durante determinado intervalo e posteriormente provocar dano paranormal equivalente. É especialmente eficiente quando utilizado em conjunto com aliados capazes de causar grandes quantidades de dano.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "O ritual funciona em três etapas.\nEtapa  ·  Funcionamento\nConjuração  ·  Seleciona o alvo e inicia o ritual\nPróximo turno  ·  Consome uma ação padrão para concentrar e registrar o dano da rodada\nSegundo turno  ·  Consome uma ação padrão para descarregar o dano armazenado\nO dano descarregado será do elemento Morte.\nCaso o conjurador não execute uma das ações obrigatórias, o ritual termina sem produzir seu resultado."
        },
        "discente": {
          "cost": 6,
          "description": "• Permite selecionar até cinco seres.\n• Cada alvo possui seu próprio registro de dano."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo e afinidade com Morte."
          },
          "description": "• Permite prolongar o ritual por até três rodadas.\n• Possibilita duas rodadas de concentração.\n• A descarga poderá ocorrer na terceira rodada."
        }
      }
    },
    {
      "name": "Paradoxo",
      "element": "morte",
      "circle": 2,
      "execution": "padrao",
      "range": "medio",
      "area": "Esfera de 6 metros de raio",
      "duration": "Instantânea",
      "resistance": "Fortitude reduz à metade",
      "description": "Provoca uma distorção temporal destrutiva em determinada região, atingindo os seres presentes.",
      "versions": {
        "normal": {
          "cost": 3,
          "formula": "6d6",
          "type": "morte",
          "description": "• Causa 6d6 de dano de Morte.\n• Afeta todos os seres na área.\n• Fortitude reduz o dano pela metade."
        },
        "discente": {
          "cost": 6,
          "formula": "4d6",
          "type": "morte",
          "duration": "Cena",
          "area": "Esfera de 1,5 metro de diâmetro",
          "description": "Substitui a explosão por uma esfera móvel de energia paranormal.\n• Diâmetro de 1,5 metro.\n• Duração de uma cena.\n• Causa 4d6 de dano de Morte aos seres que ocuparem seu espaço.\n• Pode ser movimentada em até 9 metros utilizando uma ação de movimento.\n• Cada ser poderá sofrer dano da esfera somente uma vez por rodada."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "formula": "13d6",
          "type": "morte",
          "description": "• Aumenta o dano para 13d6 de Morte.\n• Seres reduzidos a zero PV pelo ritual realizam um teste adicional de Fortitude.\n• Uma falha nesse teste provoca morte imediata por desintegração."
        }
      }
    },
    {
      "name": "Miasma Entrópico",
      "element": "morte",
      "circle": 2,
      "execution": "padrao",
      "range": "medio",
      "area": "Nuvem de 6 metros de raio",
      "duration": "Instantânea",
      "resistance": "Fortitude parcial",
      "description": "Cria uma manifestação tóxica paranormal capaz de causar danos e comprometer temporariamente a capacidade de ação dos seres afetados.",
      "versions": {
        "normal": {
          "cost": 3,
          "formula": "4d8",
          "type": "quimico",
          "description": "• Causa 4d8 de dano químico.\n• Aplica a condição Enjoado durante uma rodada.\nFortitude  ·  Consequência\nFalha  ·  Dano integral e Enjoado\nSucesso  ·  Metade do dano e evita Enjoado"
        },
        "discente": {
          "cost": 6,
          "formula": "6d8",
          "type": "morte",
          "description": "• Aumenta o dano para 6d8.\n• Altera o tipo de dano para Morte.\n• Preserva a aplicação da condição."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo."
          },
          "formula": "6d8",
          "type": "morte",
          "duration": "3 rodadas",
          "description": "• Mantém o dano de 6d8 de Morte.\n• Aumenta a duração para três rodadas.\n• Seres que iniciarem seus turnos dentro da área sofrerão novamente o dano."
        }
      }
    },
    {
      "name": "Velocidade Mortal",
      "element": "morte",
      "circle": 2,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Sustentada",
      "resistance": "Nenhuma",
      "description": "Manipula temporariamente a velocidade do alvo, permitindo que ele execute mais ações durante seu turno.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "• Concede uma ação de movimento adicional por turno.\n• A ação adicional não pode ser utilizada para conjurar rituais.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 6,
          "description": "• Substitui a ação de movimento adicional por uma ação padrão adicional.\n• Mantém a restrição relacionada à conjuração.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo e afinidade com Morte."
          },
          "description": "• Permite selecionar múltiplos alvos.\n• Concede o benefício básico aos seres escolhidos.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Âncora Temporal",
      "element": "morte",
      "circle": 3,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Vontade parcial",
      "description": "Cria uma interferência temporal ao redor do alvo, dificultando sua movimentação e permitindo controlar seu posicionamento durante o combate.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "No início de cada turno, o alvo deverá realizar um teste de Vontade contra a DT do ritual.\nResultado  ·  Consequência\nFalha  ·  Impede o deslocamento naquele turno\nSucesso  ·  Permite o deslocamento naquele turno\nDois sucessos consecutivos  ·  Encerra o ritual para o alvo\nO alvo continua podendo realizar outras ações, como atacar ou utilizar habilidades compatíveis com sua posição."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "description": "• Permite selecionar múltiplos seres.\n• Mantém os efeitos da versão básica."
        }
      }
    },
    {
      "name": "Poeira da Podridão",
      "element": "morte",
      "circle": 3,
      "execution": "padrao",
      "range": "medio",
      "area": "Nuvem com 6 metros de raio",
      "duration": "Sustentada",
      "resistance": "Fortitude",
      "description": "Cria uma área de deterioração paranormal capaz de danificar seres e objetos, prejudicando também a recuperação de vida dos atingidos.",
      "versions": {
        "normal": {
          "cost": 6,
          "formula": "4d8",
          "type": "morte",
          "description": "• Causa 4d8 de dano de Morte.\n• Afeta seres e objetos presentes na área.\n• Aplica o dano durante a conjuração.\n• Repete o efeito no início de cada turno do conjurador.\nResistência\nResultado de Fortitude  ·  Consequência\nFalha  ·  Dano integral e recuperação de PV bloqueada por uma rodada\nSucesso  ·  Metade do dano e recuperação de PV permitida\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 10,
          "formula": "4d8+16",
          "type": "morte",
          "description": "• Aumenta o dano para 4d8+16 de Morte.\n• Preserva o bloqueio de recuperação.\n• Mantém a duração sustentada.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Tentáculos de Lodo",
      "element": "morte",
      "circle": 3,
      "execution": "padrao",
      "range": "medio",
      "area": "Círculo de 6 metros de raio",
      "duration": "Cena",
      "resistance": "Manobra de agarrar",
      "description": "Cria uma manifestação de tentáculos paranormais que tenta imobilizar e esmagar os seres presentes em determinada região.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Durante a conjuração e no início de cada turno do conjurador, realize uma manobra de agarrar contra cada alvo presente.\nO conjurador utiliza Ocultismo no lugar de Luta para realizar essa manobra.\nSituação  ·  Resultado ao vencer a manobra\nAlvo livre  ·  Recebe a condição Agarrado\nAlvo já agarrado  ·  Sofre 4d6 de dano\nO dano é dividido entre Impacto e Morte.\nEfeitos adicionais\n• A região torna-se terreno difícil.\n• Os tentáculos são imunes a dano."
        },
        "verdadeiro": {
          "cost": 11,
          "area": "9 metros de raio",
          "description": "• Aumenta o raio para 9 metros.\n• Aumenta o dano para 6d6.\n• Mantém a divisão entre Impacto e Morte."
        }
      }
    },
    {
      "name": "Zerar Entropia",
      "element": "morte",
      "circle": 3,
      "execution": "padrao",
      "range": "curto",
      "target": "1 pessoa",
      "duration": "Cena",
      "resistance": "Vontade parcial",
      "description": "Interrompe ou reduz os movimentos do alvo através de uma alteração paranormal de sua relação com o tempo e o ambiente.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Resultado de Vontade  ·  Condição aplicada\nFalha  ·  Paralisado\nSucesso  ·  Lento\nNo início de seus turnos, o alvo poderá gastar uma ação completa para realizar um novo teste de Vontade.\nCaso obtenha sucesso nessa nova tentativa, o ritual será encerrado sobre ele."
        },
        "discente": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "description": "• Amplia a categoria de alvo de uma pessoa para um ser."
        },
        "verdadeiro": {
          "cost": 17,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo. Requer afinidade com Morte."
          },
          "description": "• Permite selecionar múltiplos seres."
        }
      },
      "notes": "Lento reduz o deslocamento à metade, arredondado para baixo em incrementos de 1,5 m, e impede correr e fazer investidas. Paralisado deixa o alvo imóvel e indefeso."
    },
    {
      "name": "Convocar o Algoz",
      "element": "morte",
      "circle": 4,
      "execution": "padrao",
      "range": "adjacente",
      "target": "1 pessoa",
      "duration": "Sustentada",
      "resistance": "Vontade parcial e Fortitude parcial",
      "description": "Materializa uma manifestação paranormal baseada nos maiores medos da vítima. A entidade passa a persegui-la continuamente, podendo provocar um colapso quando consegue alcançá-la.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "O Algoz apresenta as seguintes características:\n• Surge adjacente ao conjurador.\n• Desloca-se 12 metros ao final de cada turno do conjurador em direção à vítima.\n• Possui natureza incorpórea.\n• É imune a dano.\n• Continua perseguindo a vítima mesmo além do alcance inicial.\n• Apenas a vítima consegue distinguir completamente sua aparência.\nTeste de Vontade\nQuando o Algoz estiver em alcance curto da vítima ao finalizar seu movimento, será necessário realizar um teste de Vontade.\nResultado  ·  Consequência\nSucesso  ·  Evita a condição naquela verificação\nFalha  ·  Recebe a condição Abalado\nTeste de Fortitude\nQuando o Algoz terminar seu movimento adjacente à vítima, será necessário realizar um teste de Fortitude.\nResultado  ·  Consequência\nSucesso  ·  Sofre 6d6 de dano de Morte, preservando pelo menos 1 PV\nFalha  ·  Vida reduzida diretamente para 0 PV\nA entidade desaparece quando deixa a vítima morrendo ou quando o efeito é dissipado. A manutenção também segue as regras de sustentação.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Distorção Temporal",
      "element": "morte",
      "circle": 4,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "3 rodadas no bolsão temporal",
      "resistance": "Nenhuma",
      "description": "Cria uma região temporal isolada para o conjurador, permitindo que ele realize ações durante três rodadas sob restrições específicas de interação com a realidade exterior.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "Durante a manifestação do ritual:\n• O conjurador pode realizar ações compatíveis.\n• Não pode abandonar sua posição.\n• Não pode interagir com outros seres.\n• Não pode interagir com objetos.\n• Efeitos contínuos deixam de afetá-lo durante o isolamento.\n• Efeitos iniciados dentro do bolsão não atingem imediatamente o ambiente exterior.\nEfeitos de área cuja duração ultrapasse o período de isolamento poderão produzir seus efeitos normalmente após o encerramento do bolsão temporal."
        }
      }
    },
    {
      "name": "Fim Inevitável",
      "element": "morte",
      "circle": 4,
      "execution": "completa",
      "range": "extremo",
      "target": "Buraco negro de 1,5 metro de diâmetro",
      "duration": "4 rodadas",
      "resistance": "Fortitude parcial",
      "description": "Cria uma ruptura paranormal capaz de atrair seres e objetos em direção ao seu centro, causando uma quantidade extremamente elevada de dano aos que permanecerem em contato com ela.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "O conjurador seleciona um espaço desocupado para criar a manifestação.\nDurante os quatro turnos seguintes do conjurador, no início de cada um deles:\n• Seres em um raio de até 90 metros realizam Fortitude.\n• O próprio conjurador também é afetado.\n• Em caso de falha, o alvo fica caído e é puxado 30 metros em direção ao centro.\n• Objetos soltos também são atraídos.\nResistência adicional\nUm personagem pode utilizar uma ação de movimento para se segurar em uma estrutura fixa, recebendo +5 nos testes de resistência contra o efeito.\nDano\nSeres e objetos que iniciarem seus turnos em contato com a manifestação sofrem:\n100 pontos de dano de Morte.\nO dano é fixo, sem rolagem de dados."
        },
        "discente": {
          "cost": 15,
          "requirements": {
            "notes": "Requer afinidade com Morte."
          },
          "duration": "5 rodadas",
          "description": "• Aumenta a duração para cinco rodadas.\n• O conjurador deixa de ser afetado."
        },
        "verdadeiro": {
          "cost": 20,
          "requirements": {
            "notes": "Requer afinidade com Morte."
          },
          "duration": "6 rodadas",
          "description": "• Aumenta a duração para seis rodadas.\n• Permite selecionar seres dentro do alcance que ficarão protegidos do efeito."
        }
      }
    },
    {
      "name": "Amaldiçoar Arma",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Arma corpo a corpo ou pacote de munição",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Infunde uma arma ou munição com energia paranormal, acrescentando dano elemental aos ataques realizados. O elemento é escolhido durante o aprendizado do ritual.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Acrescenta 1d6 de dano de Energia."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Aumenta o dano adicional para 2d6 de Energia."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo. Requer afinidade com Energia."
          },
          "description": "• Aumenta o dano adicional para 4d6 de Energia."
        }
      }
    },
    {
      "name": "Amaldiçoar Tecnologia",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "1 acessório ou arma de fogo",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Aprimora temporariamente o funcionamento de um equipamento, permitindo adicionar modificações que normalmente dependeriam da preparação ou personalização do item.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Concede uma modificação escolhida pelo jogador."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Permite selecionar duas modificações."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade com Energia."
          },
          "description": "• Permite selecionar três modificações."
        }
      }
    },
    {
      "name": "Coincidência Forçada",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Manipula as probabilidades ao redor do alvo, favorecendo o sucesso de suas ações e melhorando seus testes de perícia.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Concede +2 nos testes de todas as perícias do alvo."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Permite selecionar múltiplos aliados.\n• Concede +2 nos testes de perícias."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade com Energia."
          },
          "description": "• Permite selecionar múltiplos aliados.\n• Aumenta o benefício para +5 nos testes de perícias."
        }
      }
    },
    {
      "name": "Eletrocussão",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "1 ser ou objeto",
      "duration": "Instantânea",
      "resistance": "Fortitude parcial",
      "description": "Produz uma descarga elétrica paranormal capaz de causar dano e comprometer temporariamente as defesas do alvo.",
      "versions": {
        "normal": {
          "cost": 1,
          "formula": "3d6",
          "type": "eletricidade",
          "description": "• Causa 3d6 de dano de Eletricidade.\n• Aplica a condição Vulnerável durante uma rodada.\nResultado de Fortitude  ·  Consequência\nFalha  ·  Dano integral e Vulnerável\nSucesso  ·  Metade do dano e evita Vulnerável\nContra objetos eletrônicos, a versão básica causa dano dobrado e ignora resistência."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "formula": "6d6",
          "type": "energia",
          "area": "Linha de 30 metros",
          "description": "• Transforma o ataque em uma linha de 30 metros.\n• Causa 6d6 de dano de Energia.\n• Atinge os seres e objetos livres na trajetória."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "formula": "8d6",
          "type": "energia",
          "description": "• Permite selecionar múltiplos alvos.\n• Causa 8d6 de dano de Energia em cada alvo escolhido."
        }
      }
    },
    {
      "name": "Embaralhar",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Produz duplicatas ilusórias do conjurador para dificultar a identificação de sua posição verdadeira durante o combate.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Cria três duplicatas.\n• Concede +6 em Defesa.\n• Cada ataque que errar o conjurador elimina uma duplicata.\n• Cada duplicata eliminada reduz o benefício em 2 pontos."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Cria cinco duplicatas.\n• Concede +10 em Defesa."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "• Cria oito duplicatas.\n• Concede +16 em Defesa.\n• A destruição de uma duplicata produz um clarão que deixa seu destruidor Ofuscado durante uma rodada."
        }
      },
      "notes": "O adversário precisa visualizar as duplicatas para que o benefício defensivo funcione."
    },
    {
      "name": "Luz",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "1 objeto",
      "duration": "Cena",
      "resistance": "Vontade anula, quando aplicável",
      "description": "Transforma um objeto em uma fonte de iluminação paranormal, permitindo explorar áreas escuras e, nas versões avançadas, interferir na visibilidade dos adversários.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "• Ilumina uma região de 9 metros de raio.\n• Produz iluminação sem gerar calor.\n• A iluminação pode ser interrompida ao esconder o objeto.\n• Caso o objeto pertença a uma pessoa involuntária, ela poderá realizar um teste de Vontade."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "range": "longo",
          "description": "• Altera o alcance para longo.\n• Cria quatro esferas luminosas.\n• Cada esfera possui 10 centímetros de diâmetro.\n• Cada esfera ilumina um raio de 6 metros.\n• Permite movimentá-las uma vez por rodada utilizando uma ação livre.\n• Uma esfera sobreposta a um ser pode deixá-lo Ofuscado e revelar sua silhueta, neutralizando a camuflagem por escuridão ou invisibilidade."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "• Produz iluminação semelhante à luz solar.\n• Concede aos aliados na área um dado adicional nos testes de Vontade.\n• Deixa inimigos na área Ofuscados."
        }
      }
    },
    {
      "name": "Polarização Caótica",
      "element": "energia",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "Conjurador",
      "duration": "Sustentada",
      "resistance": "Vontade anula, quando aplicável",
      "description": "Produz uma manifestação magnética paranormal que permite atrair, repelir, arremessar ou movimentar determinados objetos e seres.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "O conjurador deverá escolher uma das duas modalidades.\nModalidade A — Atrair\n• Permite puxar um objeto metálico de até dois espaços.\n• Exige uma ação de movimento.\n• Objetos livres podem ser direcionados às mãos disponíveis ou aos pés do conjurador.\nModalidade B — Repelir\nPermite repelir objetos de até dois espaços, concedendo resistência aos seguintes tipos de dano nas situações aplicáveis:\nTipo de dano  ·  Resistência\nBalístico  ·  5\nCorte  ·  5\nImpacto  ·  5\nPerfuração  ·  5\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 3,
          "description": "Transforma o ritual em uma manifestação instantânea de arremesso.\n• Permite arremessar até dez objetos.\n• Limite conjunto de dez espaços.\n• Os objetos precisam estar a até três metros uns dos outros.\n• O dano depende das características e do tamanho dos objetos.\n• Reflexos pode reduzir o dano recebido pela metade.\nSeres dentro da capacidade permitida também podem ser arremessados, podendo utilizar Vontade para resistir ao deslocamento.\nA colisão de um ser arremessado contra uma superfície sólida provoca 1d6 de Impacto por três metros percorridos. Caso ocorra colisão com outro ser, ambos recebem o dano correspondente.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 6,
          "range": "medio",
          "duration": "Instantânea",
          "description": "• Altera o alcance para médio.\n• Altera a duração para instantânea.\n• Permite movimentar um ser ou objeto de até dez espaços.\n• Movimento de até nove metros em qualquer direção mediante uma ação de movimento.\n• Vontade pode impedir o deslocamento involuntário.\n• O alvo cai quando o efeito terminar ou ultrapassar o alcance permitido."
        }
      }
    },
    {
      "name": "Chamas do Caos",
      "element": "energia",
      "circle": 2,
      "execution": "padrao",
      "range": "curto",
      "target": "Variável",
      "duration": "Cena",
      "resistance": "Conforme a versão",
      "description": "Permite controlar o fogo e o calor de diferentes maneiras, oferecendo possibilidades ofensivas, defensivas e estratégicas.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "O conjurador deverá escolher uma das quatro modalidades disponíveis.\n🔥 Chamejar\n• Afeta uma arma corpo a corpo.\n• Acrescenta 1d6 de dano de Fogo.\n🌡️ Esquentar\n• Aquece um objeto.\n• Provoca 1d6 de Fogo por rodada no objeto e em quem estiver utilizando-o.\n• Pode provocar incêndio, conforme decisão do mestre.\n• O efeito pode ser interrompido mediante resfriamento adequado com uma ação completa.\n💨 Extinguir\n• Apaga uma chama de tamanho Grande ou inferior.\n• Produz fumaça em um raio de 3 metros.\n• Concede camuflagem leve aos seres dentro da fumaça.\n🔥 Modelar\n• Permite movimentar uma chama Grande ou menor.\n• Deslocamento de até 9 metros por rodada.\n• Utiliza uma ação livre para movimentação.\n• Provoca 3d6 de Fogo ao atravessar um ser.\n• Cada alvo pode ser atingido dessa maneira uma vez por rodada."
        },
        "discente": {
          "cost": 6,
          "duration": "Sustentada",
          "description": "• Duração alterada para sustentada.\n• Permite lançar uma labareda por rodada utilizando uma ação de movimento.\n• Causa 4d6 de Energia.\n• Reflexos reduz o dano pela metade.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "duration": "Sustentada",
          "description": "• Mantém o funcionamento da versão Discente.\n• Aumenta o dano para 8d6 de Energia.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Contenção Fantasmagórica",
      "element": "energia",
      "circle": 2,
      "execution": "padrao",
      "range": "medio",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Reflexos anula",
      "description": "Cria laços paranormais capazes de prender adversários, inclusive criaturas incorpóreas, dificultando sua movimentação e suas ações.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "• Cria três laços de Energia.\n• Aplica a condição Agarrado caso o alvo falhe em Reflexos.\n• Os laços podem ser destruídos individualmente.\n• A destruição de todos os laços encerra o aprisionamento.\nEstatísticas individuais dos laços\nPropriedade  ·  Valor\nDefesa  ·  10\nVida  ·  10 PV\nResistência a dano  ·  5\nImunidade  ·  Energia\nTentativa de libertação\nO alvo poderá utilizar uma ação padrão para realizar um teste de Atletismo contra a DT do ritual.\nUm sucesso destrói um laço, acrescentando outro para cada cinco pontos completos acima da DT."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "• Aumenta a quantidade para seis laços.\n• Permite distribuir os laços entre diferentes alvos.\n• Exige pelo menos dois laços por alvo."
        },
        "verdadeiro": {
          "cost": 8,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade com Energia."
          },
          "description": "• Mantém as características da versão Discente.\n• Cada laço destruído provoca 2d6+2 de dano de Energia no alvo agarrado."
        }
      }
    },
    {
      "name": "Dissonância Acústica",
      "element": "energia",
      "circle": 2,
      "execution": "padrao",
      "range": "medio",
      "area": "Esfera de 6 metros de raio",
      "duration": "Sustentada",
      "resistance": "Conforme a versão",
      "description": "Manipula as vibrações sonoras do ambiente, permitindo impedir a comunicação verbal, prejudicar a audição e interferir na conjuração de rituais.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "• Cria uma região de dissonância sonora.\n• Aplica a condição Surdo aos seres presentes.\n• Impede a conjuração de rituais dentro da região.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 4,
          "area": "3 metros de raio",
          "description": "• Transforma um objeto em uma fonte de silêncio.\n• Produz uma área de 3 metros de raio ao redor dele.\n• Caso o objeto esteja sob posse de uma pessoa involuntária, ela poderá realizar um teste de Vontade para anular o efeito.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "duration": "Cena",
          "description": "• Duração alterada para uma cena.\n• Impede que os sons internos sejam ouvidos fora da região.\n• Os ocupantes podem conversar, ouvir e conjurar normalmente."
        }
      }
    },
    {
      "name": "Sopro do Caos",
      "element": "energia",
      "circle": 2,
      "execution": "padrao",
      "range": "medio",
      "area": "Variável",
      "duration": "Sustentada",
      "resistance": "Conforme a modalidade",
      "description": "Permite controlar correntes de ar, levantar seres e objetos, empurrar adversários e modificar as condições ambientais.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "Disponibilize três modalidades.\n🌪️ Ascender\nCria uma corrente ascendente capaz de suspender um ser ou objeto Médio.\nPropriedade  ·  Valor\nMovimento vertical  ·  Até 6 m por rodada\nAltura máxima  ·  30 m\nAção necessária  ·  Movimento\nResistência  ·  Fortitude\nCondição durante levitação  ·  Vulnerável\nO conjurador controla a altura, sem realizar deslocamento horizontal direto.\nAlvos involuntários podem tentar encerrar o efeito no início de seus turnos.\nTambém é possível utilizar essa modalidade contra alvos voadores através de uma manobra de derrubar utilizando Ocultismo.\n💨 Sopro\n• Produz uma rajada em cone de 4,5 metros.\n• Permite empurrar alvos Médios ou menores.\n• Utiliza Ocultismo para realizar a manobra.\n• Uma única rolagem do conjurador é utilizada contra todos os alvos.\n• Pode dispersar vapores, apagar chamas e movimentar objetos.\n• Exige uma ação padrão por turno para manter a rajada.\n🌬️ Vento\n• Cria uma região de vento forte.\n• Permite intensificar ou reduzir ventos existentes.\n• Exige uma ação de movimento para manter essa modalidade.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 6,
          "description": "• Permite afetar alvos Grandes.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 12,
          "description": "• Permite afetar alvos Enormes.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Tela de Ruído",
      "element": "energia",
      "circle": 2,
      "execution": "flexivel",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Cena na aplicação básica",
      "description": "Produz uma barreira paranormal. Escolha entre proteção antecipada e reação defensiva.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "Modalidade A — Ação padrão\nConcede 30 PV temporários, utilizáveis exclusivamente contra:\n• Balístico.\n• Corte.\n• Impacto.\n• Perfuração.\nModalidade B — Reação\nAo sofrer dano, o conjurador pode utilizar o ritual como reação para receber resistência 15 contra aquele evento de dano.\nA resistência não permanece ativa contra ataques posteriores."
        },
        "discente": {
          "cost": 6,
          "description": "• Aumenta a proteção para 60 PV temporários.\n• Aumenta a resistência da reação para 30."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo."
          },
          "range": "curto",
          "description": "Substitui o funcionamento original por uma barreira de contenção.\n• Alcance curto.\n• Afeta um ser ou objeto Enorme ou menor.\n• Cria uma esfera imóvel ao redor do alvo.\n• Impede a passagem de seres, objetos e efeitos de dano.\n• Permite respirar normalmente dentro da esfera.\n• Reflexos permite evitar o aprisionamento."
        }
      }
    },
    {
      "name": "Convocação Instantânea",
      "element": "energia",
      "circle": 3,
      "execution": "padrao",
      "range": "ilimitado",
      "target": "1 objeto de até 2 espaços",
      "duration": "Instantânea",
      "resistance": "Vontade anula",
      "description": "Permite recuperar objetos previamente preparados com o símbolo do ritual, independentemente da distância em que estejam.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "• Permite convocar um objeto que ocupe até dois espaços.\n• O objeto aparece na mão do conjurador.\n• Exige preparação prévia do objeto.\n• Caso outra pessoa esteja empunhando o item, poderá realizar um teste de Vontade para impedir sua convocação.\n• Mesmo que a convocação seja impedida, o ritual fornece informações sobre a localização e o portador do objeto.\nDurante uma hora após a convocação, o conjurador pode utilizar uma ação de movimento para devolver o objeto ao local de origem."
        },
        "discente": {
          "cost": 10,
          "description": "• Aumenta a capacidade máxima do objeto convocado para dez espaços.\n• Preserva o funcionamento básico."
        },
        "verdadeiro": {
          "cost": 15,
          "requirements": {
            "notes": "Exige uma miniatura correspondente ao recipiente, classificada como utensílio de categoria II. Perda permanente de 1 PE, com ajuste manual."
          },
          "duration": "Permanente",
          "description": "Transforma o ritual em um sistema permanente de armazenamento paranormal.\n• Permite encantar um recipiente de tamanho Médio.\n• Capacidade de armazenamento de dez espaços.\n• O recipiente permanece escondido no Outro Lado.\n• Pode ser convocado para um espaço adjacente disponível.\n• Pode ser enviado novamente ao esconderijo paranormal.\n• Cada movimentação do recipiente exige uma ação padrão.\n• Exige uma miniatura correspondente ao recipiente, classificada como utensílio de categoria II.\n• A conjuração dessa versão provoca a perda permanente de 1 PE."
        }
      }
    },
    {
      "name": "Salto Fantasma",
      "element": "energia",
      "circle": 3,
      "execution": "padrao",
      "range": "medio",
      "target": "Conjurador",
      "duration": "Instantânea",
      "resistance": "Nenhuma",
      "description": "Permite ao conjurador transformar temporariamente seu corpo em Energia paranormal e reaparecer em outra posição.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "• Permite teletransporte em alcance médio.\n• Não exige visão direta do destino.\n• O destino precisa ter sido observado anteriormente, inclusive por imagens ou vídeos.\n• Permite atravessar obstáculos físicos através do teletransporte.\n• Caso o destino esteja ocupado por matéria sólida, o conjurador reaparece no espaço livre mais próximo.\n• Após o transporte, o conjurador não poderá realizar outras ações naquele turno."
        },
        "discente": {
          "cost": 8,
          "description": "Transforma o ritual em uma reação defensiva.\n• Teletransporta o conjurador para uma posição adjacente de 1,5 metro.\n• Concede +10 em Defesa.\n• Concede +10 nos testes de Reflexos.\nOs benefícios defensivos são aplicáveis ao ataque ou efeito que provocou a reação."
        },
        "verdadeiro": {
          "cost": 10,
          "range": "longo",
          "description": "• Aumenta o alcance para longo.\n• Permite transportar o conjurador e até dois outros seres voluntários.\n• Os passageiros precisam estar em contato físico com o conjurador."
        }
      }
    },
    {
      "name": "Transfigurar Água",
      "element": "energia",
      "circle": 3,
      "execution": "padrao",
      "range": "longo",
      "area": "Esfera de 30 metros de raio",
      "duration": "Cena",
      "resistance": "Conforme a modalidade",
      "description": "Permite manipular água e gelo de origem mundana, modificando seu estado físico, volume aparente e comportamento dentro da área afetada.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "O conjurador deverá escolher uma das cinco modalidades disponíveis.\n❄️ Congelar\n• Congela a água mundana presente na região.\n• Seres que estiverem nadando ficam imóveis.\n• Para escapar, o alvo precisa utilizar uma ação padrão e obter sucesso em Atletismo contra a DT do ritual.\n💧 Derreter\n• Converte o gelo mundano em água.\n• Encerra imediatamente o efeito após a transformação.\n• Pode produzir terreno difícil, conforme avaliação do mestre.\n🌊 Enchente\n• Aumenta o nível da água em até 4,5 metros.\n• Alternativamente, permite afetar uma embarcação.\n• Nessa utilização, concede +6 metros de deslocamento à embarcação.\n♨️ Evaporar\n• Evapora a água e o gelo mundanos presentes na área.\n• Causa 5d8 de dano de Energia aos seres vivos afetados.\n• Fortitude reduz o dano pela metade.\n• O efeito termina após sua aplicação.\n🌀 Partir\n• Reduz o nível da água em até 4,5 metros.\n• Pode criar caminhos secos em regiões rasas.\n• Em regiões profundas, pode gerar um redemoinho capaz de prender embarcações.\n• O piloto pode utilizar Pilotagem contra a DT do ritual para libertar a embarcação."
        },
        "verdadeiro": {
          "cost": 11,
          "description": "Aprimora duas modalidades específicas.\n• Enchente: aumenta o bônus de deslocamento da embarcação para +12 metros.\n• Evaporar: aumenta o dano para 10d8 de Energia."
        }
      }
    },
    {
      "name": "Transfigurar Terra",
      "element": "energia",
      "circle": 3,
      "execution": "padrao",
      "range": "longo",
      "area": "9 cubos de 1,5 metro de lado",
      "duration": "Instantânea",
      "resistance": "Conforme a modalidade",
      "description": "Permite modificar materiais como terra, pedra, lama, argila e areia, oferecendo possibilidades ofensivas, defensivas e de exploração.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "O jogador poderá escolher entre três modalidades.\n🪨 Amolecer\nQuando utilizado em estruturas de sustentação:\n• Pode provocar desabamentos.\n• Causa 10d6 de dano de Impacto aos seres atingidos.\n• Reflexos reduz o dano pela metade.\nQuando utilizado sobre pisos:\n• Pode transformar a superfície em terreno difícil.\n• Modifica o comportamento do solo conforme seu material.\n🧱 Modelar\nPermite manipular pedra ou argila para criar estruturas e objetos simples de tamanho Enorme ou inferior.\nExemplos de utilização:\n• Criar uma passagem.\n• Construir paredes.\n• Produzir ferramentas simples.\n• Criar obstáculos.\n• Proteger aliados.\n• Fechar corredores.\nNão permite criar mecanismos complexos ou objetos com partes móveis.\nEstatísticas das paredes\nPropriedade  ·  Valor\nResistência a dano  ·  8\nVida por trecho de 3 metros  ·  50 PV\nCobertura  ·  Total\n⛰️ Solidificar\n• Transforma lama ou areia em superfícies sólidas.\n• Seres com os pés na superfície afetada ficam agarrados.\n• A libertação exige uma ação padrão e um teste de Atletismo contra a DT do ritual."
        },
        "discente": {
          "cost": 9,
          "area": "15 cubos de 1,5 metro de lado",
          "description": "• Aumenta a área disponível para 15 cubos de 1,5 metro de lado."
        },
        "verdadeiro": {
          "cost": 13,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "description": "• Permite afetar também minerais e metais de qualquer tipo.\nA área permanece a da versão normal."
        }
      }
    },
    {
      "name": "Alterar Destino",
      "element": "energia",
      "circle": 4,
      "execution": "reacao",
      "range": "pessoal",
      "target": "Conjurador",
      "duration": "Instantânea",
      "resistance": "Nenhuma",
      "description": "Permite ao conjurador analisar diferentes possibilidades de seu futuro imediato e favorecer aquela que oferece melhores condições de sobrevivência.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "O jogador deverá escolher entre dois benefícios:\n• +15 em um teste de resistência.\n• +15 na Defesa contra um ataque.\nO benefício é aplicado exclusivamente ao evento que provocou a reação.\nResistências compatíveis\n• Fortitude.\n• Reflexos.\n• Vontade."
        },
        "verdadeiro": {
          "cost": 15,
          "range": "curto",
          "description": "• Altera o alcance para curto.\n• Permite conceder o benefício a um aliado escolhido.\n• Preserva o modificador de +15."
        }
      }
    },
    {
      "name": "Deflagração de Energia",
      "element": "energia",
      "circle": 4,
      "execution": "completa",
      "range": "pessoal",
      "area": "Explosão de 15 metros de raio",
      "resistance": "Fortitude parcial",
      "description": "Libera uma grande quantidade de Energia paranormal ao redor do conjurador, provocando uma explosão capaz de causar danos elevados e comprometer o funcionamento de equipamentos tecnológicos.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "• Causa 3d10 × 10 de dano de Energia.\n• Afeta os seres presentes na área.\n• O conjurador permanece protegido da própria explosão.\n• Equipamentos tecnológicos atingidos ficam quebrados.\nEntre os equipamentos afetados estão armas de fogo, acessórios e utensílios tecnológicos.\nTeste de Fortitude\nResultado  ·  Dano  ·  Equipamentos\nFalha  ·  Integral  ·  Permanecem quebrados até serem recuperados pelas regras aplicáveis\nSucesso  ·  Metade  ·  Voltam a funcionar após 1d4 rodadas"
        },
        "verdadeiro": {
          "cost": 15,
          "description": "• Permite selecionar quais alvos serão afetados.\n• Preserva o dano da versão básica.\n• Permite evitar que aliados sejam atingidos."
        }
      },
      "duration": "Instantânea"
    },
    {
      "name": "Teletransporte",
      "element": "energia",
      "circle": 4,
      "execution": "padrao",
      "range": "toque",
      "target": "Até 5 seres voluntários",
      "duration": "Instantânea",
      "description": "Permite transportar seres voluntários e seus equipamentos para uma localização distante através da manipulação de Energia paranormal.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "• Permite transportar até cinco seres voluntários.\n• Distância máxima de 1.000 quilômetros.\n• Transporta os equipamentos dos participantes.\n• Exige um teste de Ocultismo.\n• A dificuldade depende do conhecimento do conjurador sobre o destino.\nTabela de dificuldade\nFamiliaridade com o destino  ·  DT\nLocal frequentado regularmente  ·  25\nLocal visitado pelo menos uma vez  ·  30\nLocal conhecido pela descrição de alguém que esteve lá  ·  35\nLocal desconhecido sem descrição válida  ·  Indisponível\nResultado do teste\nResultado  ·  Consequência\nSucesso  ·  Transporte para o destino desejado\nFalha por 1 a 4 pontos  ·  Chegada em localização incorreta ou distante\nFalha por 5 pontos ou mais  ·  Ritual falha e o conjurador fica Atordoado por 1d4 rodadas\nNa falha comum, o desvio pode chegar a uma distância determinada por 1d10 × 10 quilômetros.\nNa falha por cinco pontos ou mais, os PE são consumidos normalmente."
        },
        "verdadeiro": {
          "cost": 15,
          "description": "• Permite alcançar qualquer localização na Terra.\n• Preserva o limite de passageiros.\n• Mantém os requisitos de conhecimento do destino e o teste de Ocultismo."
        }
      }
    },
    {
      "name": "Amaldiçoar Arma",
      "element": "conhecimento",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Uma arma corpo a corpo ou pacote de munição",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Aprimoramento ofensivo.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Imbui o equipamento com Conhecimento, acrescentando 1d6 de dano de Conhecimento aos ataques."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer acesso ao 2º círculo."
          },
          "description": "• Dano adicional de 2d6."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo e afinidade com Conhecimento."
          },
          "description": "• Dano adicional de 4d6."
        }
      }
    },
    {
      "name": "Compreensão Paranormal",
      "element": "conhecimento",
      "circle": 1,
      "execution": "padrao",
      "range": "toque",
      "target": "Um ser ou objeto",
      "duration": "Cena",
      "resistance": "Vontade anula para alvos involuntários",
      "description": "Investigação e comunicação.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Permite compreender informações em idiomas humanos desconhecidos, comunicar-se com pessoas de outros idiomas e perceber emoções básicas de animais.\nNão permite interpretar automaticamente sigilos paranormais."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "range": "curto",
          "description": "• Alcance curto.\n• Permite compreender múltiplos alvos escolhidos."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "range": "pessoal",
          "description": "Permite falar, compreender e escrever em qualquer idioma humano.\n• Alcance pessoal."
        }
      }
    },
    {
      "name": "Enfeitiçar",
      "element": "conhecimento",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "Uma pessoa",
      "duration": "Cena",
      "resistance": "Vontade anula",
      "description": "Influência social e manipulação mental.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Torna o alvo prestativo e concede ao conjurador +10 em Diplomacia nas interações com ele.\n• Alvos hostis ou envolvidos em combate recebem +5 na resistência.\n• Ações hostis do conjurador ou de seus aliados encerram o efeito."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "Permite apresentar uma sugestão que o alvo deverá executar, desde que seja considerada aceitável pelo mestre.\n• Permite estabelecer uma condição para ativar a sugestão.\n• Encerra após sua execução."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "Amplia o efeito para todos os alvos dentro do alcance."
        }
      }
    },
    {
      "name": "Ouvir os Sussurros",
      "element": "conhecimento",
      "circle": 1,
      "execution": "completa",
      "range": "pessoal",
      "target": "Próprio conjurador",
      "duration": "Instantânea",
      "resistance": "Nenhuma",
      "description": "Investigação e obtenção de informações.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Permite consultar o Outro Lado sobre uma ação que será realizada naquela cena.\nO mestre realiza uma rolagem secreta.\nResultado  ·  Consequência\n1  ·  Falha e resposta negativa\n2 a 6  ·  O ritual funciona\nA resposta pode ser afirmativa, negativa ou ambígua. Repetir a consulta sobre o mesmo assunto preserva o resultado inicial."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "description": "• Execução de um minuto.\n• Permite investigar acontecimentos de até um dia no futuro.\n• Pode fornecer pistas, enigmas ou previsões.\n• Uma falha não fornece resposta."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "duration": "5 rodadas",
          "description": "• Execução de dez minutos.\n• Duração de cinco rodadas.\n• Permite uma pergunta por rodada.\n• Cada pergunta possui sua própria chance de falha."
        }
      }
    },
    {
      "name": "Perturbação",
      "element": "conhecimento",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "target": "Uma pessoa",
      "duration": "Uma rodada",
      "resistance": "Vontade anula",
      "description": "Controle mental e incapacitação.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Permite emitir uma ordem que o alvo precisa ouvir. Caso falhe na resistência, deverá obedecer durante seu turno.\nComando  ·  Efeito\nFuja  ·  Utiliza o turno para se afastar.\nLargue  ·  Solta os objetos segurados e fica impedido de recuperá-los até o próximo turno.\nPare  ·  Fica pasmo, podendo realizar apenas reações.\nSente-se  ·  Senta-se e não pode levantar até o próximo turno.\nVenha  ·  Utiliza o turno para se aproximar."
        },
        "discente": {
          "cost": 3,
          "description": "Permite afetar um ser e desbloqueia o comando Sofra.\n• Dano de 3d8 de Conhecimento.\n• Aplica a condição abalado durante uma rodada."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo e afinidade."
          },
          "description": "Permite escolher uma das seguintes melhorias.\n• Afetar até cinco seres.\n• Desbloquear o comando Ataque, obrigando o alvo a agredir outro alvo escolhido em alcance médio."
        }
      }
    },
    {
      "name": "Tecer Ilusão",
      "element": "conhecimento",
      "circle": 1,
      "execution": "padrao",
      "range": "medio",
      "area": "Até quatro cubos de 1,5 metro",
      "duration": "Cena",
      "resistance": "Vontade para desacreditar",
      "description": "Enganação, distração e controle de ambiente.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Cria uma manifestação visual ou sonora simples, ocupando até quatro cubos de 1,5 metro.\nPode ser utilizada para esconder passagens, distrair inimigos ou disfarçar armadilhas.\nA ilusão básica não provoca dano e desaparece caso o conjurador saia do alcance."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Requer 2º círculo."
          },
          "area": "8 cubos de 1,5 metro",
          "duration": "Sustentada",
          "description": "• Área ampliada para oito cubos de 1,5 metro.\n• Duração sustentada.\n• Combina imagens, sons, odores, temperatura e sensações táteis.\n• Permite movimentar a ilusão com uma ação livre.\n• Exige Vontade para que seres consigam atravessá-la.\n• Persiste por mais uma rodada após o fim da sustentação.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "formula": "6d6",
          "type": "conhecimento",
          "description": "Cria uma ameaça ilusória capaz de provocar dano paranormal.\n• Dano: 6d6 de Conhecimento.\n• Testes de Vontade na conjuração e no início de cada turno do conjurador para alvos que interagem com a ilusão.\n• Dois sucessos consecutivos anulam o efeito para aquele alvo."
        }
      }
    },
    {
      "name": "Terceiro Olho",
      "element": "conhecimento",
      "circle": 1,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Próprio conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Percepção e investigação paranormal.",
      "versions": {
        "normal": {
          "cost": 1,
          "description": "Permite visualizar auras paranormais em alcance longo, identificando seu elemento e intensidade aproximada.\nIntensidade  ·  Criaturas  ·  Rituais\nFraca  ·  VD até 80  ·  1º círculo\nModerada  ·  VD entre 81 e 280  ·  2º e 3º círculos\nPoderosa  ·  VD a partir de 281  ·  4º círculo\nTambém permite gastar uma ação de movimento para investigar capacidades paranormais de um ser visível em alcance médio."
        },
        "discente": {
          "cost": 3,
          "duration": "1 dia",
          "description": "Amplia a duração para um dia."
        },
        "verdadeiro": {
          "cost": 6,
          "description": "Permite visualizar seres e objetos invisíveis como formas translúcidas."
        }
      }
    },
    {
      "name": "Aprimorar Mente",
      "element": "conhecimento",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Fortalecimento de atributos mentais.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "Permite que o alvo escolha um dos seguintes benefícios temporários.\n• +1 em Intelecto (INT).\n• +1 em Presença (PRE)."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "• Aumenta o bônus para +2."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo e afinidade com Conhecimento."
          },
          "description": "• Aumenta o bônus para +3."
        }
      }
    },
    {
      "name": "Detecção de Ameaças",
      "element": "conhecimento",
      "circle": 2,
      "execution": "padrao",
      "range": "pessoal",
      "area": "Esfera de 18 metros de raio",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Prevenção de emboscadas e identificação de perigos.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "O conjurador desenvolve uma percepção sobrenatural capaz de alertá-lo sobre ameaças hostis e armadilhas que entram na área.\nAo perceber um perigo, poderá gastar uma ação de movimento para realizar o seguinte teste.\nPercepção — DT 20\nEm caso de sucesso, identifica a direção e a distância da ameaça."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "description": "Mantém os benefícios anteriores e acrescenta:\n• Imunidade à condição desprevenido contra perigos detectados.\n• +5 em testes de resistência contra armadilhas."
        },
        "verdadeiro": {
          "cost": 8,
          "requirements": {
            "notes": "Requer 4º círculo."
          },
          "duration": "1 dia",
          "description": "• Mantém os benefícios da versão Discente.\n• Aumenta a duração para um dia."
        }
      }
    },
    {
      "name": "Esconder dos Olhos",
      "element": "conhecimento",
      "circle": 2,
      "execution": "livre",
      "range": "pessoal",
      "target": "Próprio conjurador",
      "duration": "1 rodada",
      "resistance": "Nenhuma",
      "description": "Invisibilidade, infiltração e furtividade.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "O conjurador e seus equipamentos tornam-se invisíveis.\nBenefícios\n• +15 em Furtividade.\n• Camuflagem total.\n• Adversários incapazes de enxergá-lo ficam desprevenidos contra seus ataques.\nLimitações\n• Atacar encerra a invisibilidade.\n• Utilizar habilidades hostis encerra o efeito.\n• Equipamentos abandonados recuperam a visibilidade.\n• Fontes luminosas continuam emitindo luz.\n• Manipular objetos livres é permitido."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "area": "Raio de 3 metros",
          "duration": "Sustentada",
          "description": "Cria uma área móvel de invisibilidade ao redor do conjurador.\n• Raio de 3 metros.\n• Afeta o conjurador e seus aliados próximos.\n• Duração sustentada.\n• Aliados que deixam a área recuperam a visibilidade.\n• Ações hostis revelam quem as executou.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo e afinidade com Conhecimento."
          },
          "duration": "Sustentada",
          "range": "toque",
          "description": "• Execução padrão.\n• Alcance de toque.\n• Afeta um ser.\n• Duração sustentada.\n• Permite atacar e utilizar habilidades hostis mantendo a invisibilidade.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Invadir Mente",
      "element": "conhecimento",
      "circle": 2,
      "execution": "padrao",
      "range": "medio",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Vontade parcial",
      "description": "Dano paranormal, incapacitação, comunicação e espionagem.",
      "versions": {
        "normal": {
          "cost": 3,
          "formula": "6d6",
          "type": "conhecimento",
          "description": "Ataca diretamente a mente do adversário.\n• Dano de 6d6 de Conhecimento.\n• Aplica atordoamento durante uma rodada.\nCaso o alvo passe no teste de Vontade, recebe metade do dano e evita o atordoamento.\nUm mesmo alvo somente pode ser atordoado por esse ritual uma vez por cena."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer 3º círculo."
          },
          "formula": "10d6",
          "type": "conhecimento",
          "description": "• Aumenta o dano para 10d6 de Conhecimento."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo."
          },
          "formula": "10d6",
          "type": "conhecimento",
          "description": "• Dano de 10d6 de Conhecimento.\n• Permite atingir múltiplos seres escolhidos."
        }
      },
      "alternative": {
        "mode": "Ligação Telepática",
        "range": "toque",
        "target": "Duas pessoas voluntárias",
        "duration": "1 dia",
        "resistance": "Nenhuma na versão normal",
        "versions": {
          "normal": {
            "cost": 3,
            "description": "Estabelece uma conexão mental entre duas pessoas, permitindo comunicação independentemente da distância.\nO conjurador pode participar dessa conexão."
          },
          "discente": {
            "cost": 6,
            "requirements": {
              "notes": "Requer 3º círculo."
            },
            "description": "Permite utilizar uma ação de movimento para acessar a visão e a audição do alvo.\nUm alvo involuntário pode realizar um teste de Vontade para suspender a conexão durante uma hora."
          },
          "verdadeiro": {
            "cost": 10,
            "requirements": {
              "notes": "Requer 4º círculo."
            },
            "description": "• Permite conectar mentalmente até cinco pessoas."
          }
        }
      },
      "mode": "Rajada Mental"
    },
    {
      "name": "Localização",
      "element": "conhecimento",
      "circle": 2,
      "execution": "padrao",
      "range": "pessoal",
      "area": "Círculo de 90 metros de raio",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Rastreamento, investigação e orientação.",
      "versions": {
        "normal": {
          "cost": 3,
          "description": "Permite procurar uma pessoa ou objeto dentro da área de alcance.\nO conjurador recebe informações sobre a direção e a distância do resultado mais próximo.\nPode realizar buscas genéricas ou específicas.\nExemplos de utilização\n• Encontrar uma arma escondida.\n• Localizar um agente desaparecido.\n• Procurar uma chave específica.\n• Identificar o objeto metálico mais próximo.\nLimitações\n• Buscas específicas exigem uma imagem mental suficientemente precisa.\n• Uma descrição mental incorreta pode provocar falha e consumir os PE.\n• Uma camada de chumbo pode bloquear o ritual."
        },
        "discente": {
          "cost": 6,
          "range": "toque",
          "duration": "1 hora",
          "description": "Transforma o ritual em uma ferramenta de orientação.\n• Alcance de toque.\n• Alvo de uma pessoa.\n• Duração de uma hora.\n• Revela o caminho mais direto para entrar ou sair de determinado lugar.\n• Essa modalidade funciona exclusivamente para lugares."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo."
          },
          "area": "Raio de 1 quilômetro",
          "description": "• Amplia o raio de busca para 1 quilômetro."
        }
      }
    },
    {
      "name": "Alterar Memória",
      "element": "conhecimento",
      "circle": 3,
      "execution": "padrao",
      "range": "toque",
      "target": "1 pessoa",
      "duration": "Instantânea",
      "resistance": "Vontade anula",
      "description": "Manipulação mental, infiltração e ocultação de informações.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Permite acessar e modificar as lembranças recentes de uma pessoa.\nO conjurador pode escolher entre duas possibilidades.\n• Apagar memória: remover lembranças de acontecimentos recentes.\n• Modificar memória: alterar detalhes específicos de acontecimentos vivenciados.\nLimitações\n• Afeta acontecimentos da última hora.\n• Não permite reconstruir completamente um acontecimento.\n• As lembranças originais retornam após 1d4 dias."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "description": "• Amplia o período de memórias afetadas para 24 horas.\n• Mantém as demais características."
        }
      }
    },
    {
      "name": "Contato Paranormal",
      "element": "conhecimento",
      "circle": 3,
      "execution": "completa",
      "range": "pessoal",
      "target": "Próprio conjurador",
      "duration": "1 dia",
      "resistance": "Nenhuma",
      "description": "Fortalecimento de perícias mediante sacrifício de Sanidade.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "O conjurador estabelece uma conexão com a entidade de Conhecimento e recebe uma reserva de seis dados de auxílio.\n• Reserva inicial de 6 dados de d6.\n• Pode consumir um dado para acrescentar seu resultado a um teste de perícia.\n• Ao obter 6 no dado adicional, perde 2 pontos de Sanidade.\nO ritual termina quando a reserva acaba, a duração expira ou a Sanidade chega a zero."
        },
        "discente": {
          "cost": 10,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo."
          },
          "description": "• Reserva de seis dados de d8.\n• Ao obter 8, perde 3 pontos de Sanidade."
        },
        "verdadeiro": {
          "cost": 15,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo e afinidade com Conhecimento."
          },
          "description": "• Reserva de seis dados de d12.\n• Ao obter 12, perde 5 pontos de Sanidade."
        }
      }
    },
    {
      "name": "Mergulho Mental",
      "element": "conhecimento",
      "circle": 3,
      "execution": "padrao",
      "range": "toque",
      "target": "1 pessoa",
      "duration": "Sustentada",
      "resistance": "Vontade parcial",
      "description": "Interrogatório paranormal e obtenção de informações.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Permite explorar os pensamentos de outra pessoa para descobrir informações.\nEnquanto estiver realizando o mergulho, o conjurador permanece desprevenido.\nNo início de cada turno do conjurador, enquanto mantiver o contato e a sustentação, o alvo realiza um teste de Vontade.\nResultado  ·  Consequência\nSucesso  ·  Impede a obtenção da resposta naquele turno.\nFalha  ·  Deve responder sinceramente a uma pergunta de sim ou não.\nA quantidade e a utilidade das informações dependem das perguntas realizadas e do conhecimento do alvo.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 10,
          "requirements": {
            "notes": "Requer 4º círculo"
          },
          "range": "ilimitado",
          "description": "Permite realizar o mergulho mental à distância.\nPropriedade  ·  Alteração\nExecução  ·  1 dia\nAlcance  ·  Ilimitado\nDuração  ·  Sustentada\nComponentes e requisitos adicionais\n• Recipiente de ouro preenchido com água.\n• Máscara de categoria II.\n• Informações que permitam identificar o alvo.\n• Uma fotografia ou pertence pessoal dele.\nO conjurador utiliza a máscara e submerge o rosto enquanto se concentra na pessoa escolhida.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Vidência",
      "element": "conhecimento",
      "circle": 3,
      "execution": "completa",
      "range": "ilimitado",
      "target": "1 ser",
      "duration": "5 rodadas",
      "resistance": "Vontade anula",
      "description": "Espionagem paranormal, reconhecimento e observação remota.",
      "versions": {
        "normal": {
          "cost": 6,
          "description": "Permite observar e ouvir um alvo distante utilizando uma superfície reflexiva como intermediária.\nO conjurador também consegue perceber o ambiente em aproximadamente seis metros ao redor do alvo.\nPodem ser utilizadas superfícies como:\n• Espelhos.\n• Água.\n• Vidros reflexivos.\n• Telas desligadas.\nO conjurador precisa possuir alguma informação que permita identificar o alvo.\nSistema de resistência\nNo início de cada turno do alvo, ele realiza um teste de Vontade.\n• Um sucesso bloqueia a observação naquele turno.\n• Dois sucessos consecutivos encerram o ritual.\n• Após esses dois sucessos, o alvo recebe imunidade ao ritual durante uma semana.\nModificadores de familiaridade\nConhecimento sobre o alvo  ·  Modificador na Vontade do alvo\nInformações mínimas  ·  +10\nInformações básicas ou contato visual anterior  ·  +5\nConhecimento aprofundado  ·  +0\nPosse de roupa ou pertence pessoal  ·  −5\nPosse de cabelo, unha ou parte corporal  ·  −10"
        }
      }
    },
    {
      "name": "Controle Mental",
      "element": "conhecimento",
      "circle": 4,
      "execution": "padrao",
      "range": "medio",
      "target": "1 pessoa ou animal",
      "duration": "Sustentada",
      "resistance": "Vontade parcial",
      "description": "Dominação mental e controle de adversários.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "Permite dominar a mente de uma pessoa ou animal, fazendo com que obedeça às ordens do conjurador.\nBenefícios\n• Controlar as ações do alvo.\n• Determinar sua movimentação.\n• Ordenar que ataque adversários.\n• Obrigar o alvo a abandonar equipamentos.\n• Interferir diretamente na estratégia inimiga.\nLimitações\n• Ordens suicidas não são obedecidas.\n• O ritual precisa permanecer sustentado.\n• O alvo pode realizar um teste de Vontade ao final de cada um de seus turnos para escapar.\nQuando o alvo consegue se libertar, fica pasmo durante uma rodada. Essa condição somente pode ser aplicada dessa maneira uma vez por cena.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "discente": {
          "cost": 15,
          "description": "• Permite controlar até cinco pessoas ou animais simultaneamente.\n• Mantém as demais características.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        },
        "verdadeiro": {
          "cost": 20,
          "requirements": {
            "notes": "Requer afinidade com Conhecimento."
          },
          "description": "• Permite controlar até dez pessoas ou animais simultaneamente.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      }
    },
    {
      "name": "Inexistir",
      "element": "conhecimento",
      "circle": 4,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Vontade parcial",
      "description": "Dano paranormal extremo e eliminação de alvos.",
      "versions": {
        "normal": {
          "cost": 10,
          "formula": "10d12+10",
          "type": "conhecimento",
          "description": "O conjurador utiliza o Conhecimento para desintegrar a existência física e mental do alvo.\nCaso falhe na resistência\n• Sofre 10d12 + 10 de dano de Conhecimento.\nCaso passe na resistência\n• Sofre 2d12 de dano de Conhecimento.\n• Fica debilitado durante uma rodada.\nEfeito especial — Apagamento da existência\nCaso o dano do ritual reduza os pontos de vida do alvo a zero ou menos, ele é apagado da existência, independentemente do resultado da resistência."
        },
        "discente": {
          "cost": 15,
          "formula": "15d12+15",
          "type": "conhecimento",
          "description": "• Dano principal de 15d12 + 15.\n• Dano resistido de 3d12."
        },
        "verdadeiro": {
          "cost": 20,
          "requirements": {
            "notes": "Requer afinidade com Conhecimento."
          },
          "formula": "20d12+20",
          "type": "conhecimento",
          "description": "• Dano principal de 20d12 + 20.\n• Dano resistido de 4d12."
        }
      }
    },
    {
      "name": "Possessão",
      "element": "conhecimento",
      "circle": 4,
      "execution": "padrao",
      "range": "longo",
      "target": "1 pessoa viva ou morta",
      "duration": "1 dia",
      "resistance": "Vontade anula",
      "description": "Transferência de consciência e controle corporal.",
      "versions": {
        "normal": {
          "cost": 10,
          "description": "Permite transferir a consciência do conjurador para o corpo de outra pessoa, assumindo o controle daquele corpo.\nQuando o alvo está vivo, sua consciência passa para o corpo original do conjurador e permanece inerte.\nDurante a possessão, o conjurador utiliza sua própria ficha com determinadas características físicas substituídas pelas do hospedeiro.\nAtributos transferidos\nCaracterística  ·  Utilizada durante a possessão\nAgilidade — AGI  ·  Hospedeiro\nForça — FOR  ·  Hospedeiro\nVigor — VIG  ·  Hospedeiro\nDeslocamento  ·  Hospedeiro\nIntelecto — INT  ·  Conjurador\nPresença — PRE  ·  Conjurador\nPerícias treinadas  ·  Conjurador\nHabilidades  ·  Conjurador\nRituais  ·  Conjurador\nClasse  ·  Conjurador\nNEX  ·  Conjurador\nResistência bem-sucedida\nCaso o alvo resista:\n• A possessão falha.\n• O alvo percebe a tentativa.\n• Recebe imunidade ao ritual durante um dia.\nEncerramento voluntário\nO conjurador pode retornar voluntariamente ao próprio corpo utilizando uma ação livre.\nMorte durante a possessão\nCaso um dos envolvidos morra, a consciência sobrevivente permanece presa ao novo corpo. Uma nova utilização do ritual pode permitir o retorno ao corpo anterior."
        }
      }
    },
    {
      "name": "Cinerária",
      "element": "medo",
      "circle": 1,
      "execution": "padrao",
      "range": "curto",
      "area": "Nuvem de 6 metros de raio",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Fortalecimento de rituais, amplificação paranormal e controle de área.",
      "versions": {
        "normal": {
          "cost": 1,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 1 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "O conjurador manifesta uma névoa paranormal que fortalece os rituais realizados dentro de sua área de influência.\nBenefício principal\n+5 na DT dos rituais conjurados dentro da névoa.\nEsse benefício dificulta os testes de resistência realizados pelos adversários.\nO benefício alcança os rituais conjurados dentro da área, inclusive aqueles utilizados por adversários. A posição relevante é a do conjurador no momento da conjuração."
        },
        "discente": {
          "cost": 3,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 3 SAN e 2 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Mantém o benefício da versão normal e acrescenta uma redução no consumo de Pontos de Esforço.\nBenefícios\n• +5 na DT dos rituais.\n• Redução de 2 PE no custo dos rituais conjurados dentro da névoa.\nO custo mínimo é 1 PE."
        },
        "verdadeiro": {
          "cost": 6,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 6 SAN e 3 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Mantém os benefícios da versão normal e maximiza o dano dos rituais conjurados dentro da área.\nBenefícios\n• +5 na DT dos rituais.\n• Maximização dos dados de dano paranormal dos rituais.\nA redução de 2 PE pertence à versão Discente. A descrição da versão Verdadeira acrescenta a maximização ao efeito normal."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Proteção contra Rituais",
      "element": "medo",
      "circle": 2,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Defesa paranormal, redução de dano e fortalecimento de resistências.",
      "versions": {
        "normal": {
          "cost": 3,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 3 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "O conjurador envolve o alvo com uma manifestação protetora de Medo, aumentando sua capacidade de resistir aos efeitos paranormais.\nBenefícios\n• Resistência a dano paranormal 5.\n• +5 em testes de resistência contra rituais.\n• +5 em testes de resistência contra habilidades de criaturas paranormais.\nPerícias beneficiadas\nPerícia  ·  Bônus\nFortitude  ·  +5\nReflexos  ·  +5\nVontade  ·  +5\nEsses bônus são condicionais. Devem ser aplicados somente quando o teste estiver relacionado aos efeitos abrangidos pelo ritual."
        },
        "discente": {
          "cost": 6,
          "requirements": {
            "notes": "Requer acesso ao 3º círculo. Apenas Marcados. Perda de 6 SAN e 2 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Amplia a quantidade de personagens que podem receber a proteção.\n• Até cinco seres tocados.\n• Resistência a dano paranormal 5.\n• +5 nos testes de resistência aplicáveis."
        },
        "verdadeiro": {
          "cost": 9,
          "requirements": {
            "notes": "Requer acesso ao 4º círculo. Apenas Marcados. Perda de 9 SAN e 3 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Amplifica significativamente a proteção concedida.\n• Até cinco seres tocados.\n• Resistência a dano paranormal 10.\n• +10 nos testes de resistência aplicáveis."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Rejeitar Névoa",
      "element": "medo",
      "circle": 2,
      "execution": "padrao",
      "range": "curto",
      "area": "Nuvem de 6 metros de raio",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Enfraquecimento paranormal, controle de área e neutralização de conjuradores.",
      "versions": {
        "normal": {
          "cost": 3,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 3 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "O conjurador manifesta uma região de interferência paranormal que dificulta a utilização de rituais dentro de sua área.\nEfeitos principais\n• Aumenta o custo dos rituais em 2 PE por círculo.\n• Aumenta a execução em um passo.\n• Interfere diretamente nos efeitos de Cinerária.\n• Afeta os conjuradores presentes na área, incluindo aliados.\nRejeitar Névoa anula os benefícios de Cinerária. Se o responsável por Cinerária dedicar uma ação completa por rodada, ambos os efeitos são neutralizados."
        },
        "discente": {
          "cost": 5,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 5 SAN e 2 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Mantém os efeitos da versão normal e acrescenta:\n• −5 na DT dos testes de resistência contra os rituais conjurados dentro da área.\nIsso facilita que os personagens resistam aos efeitos paranormais."
        },
        "verdadeiro": {
          "cost": 8,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 8 SAN e 3 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Mantém os benefícios da versão Discente e acrescenta:\n• Minimização do dano causado por rituais dentro da névoa.\nOs dados de dano assumem seus menores resultados possíveis."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Dissipar Ritual",
      "element": "medo",
      "circle": 3,
      "execution": "padrao",
      "range": "medio",
      "target": "1 ser ou objeto",
      "area": "Alternativa · esfera de 3 metros de raio",
      "duration": "Instantânea",
      "resistance": "Vontade anula a neutralização de item",
      "description": "Neutralização paranormal, remoção de efeitos e suporte defensivo.",
      "versions": {
        "normal": {
          "cost": 6,
          "requirements": {
            "notes": "Apenas Marcados. Perda de 6 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente."
          },
          "description": "Faça um teste de Ocultismo. Encerre os rituais ativos com DT igual ou inferior ao resultado no alvo ou na área. Aplique o mesmo resultado a cada efeito, benéfico ou prejudicial. Não reverte consequências instantâneas, perdas de vida ou recursos já consumidos.\nUm item amaldiçoado pode ter seus poderes suspensos por um dia. Seu portador pode anular a neutralização com Vontade. O equipamento permanece intacto e funciona como mundano durante a supressão."
        }
      },
      "notes": "Na área, faça um único teste e compare com cada DT. A neutralização de item amaldiçoado dura um dia.\nMedo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Canalizar o Medo",
      "element": "medo",
      "circle": 4,
      "execution": "padrao",
      "range": "toque",
      "target": "1 pessoa",
      "duration": "Permanente até ser descarregado",
      "resistance": "Nenhuma",
      "description": "Transferência de capacidades paranormais e suporte estratégico.",
      "versions": {
        "normal": {
          "cost": 10,
          "requirements": {
            "notes": "Ocultista com a habilidade de Conduíte (NEX 99%). Apenas Marcados. Perda de 10 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente.",
            "nex": 99
          },
          "description": "O conjurador pode compartilhar temporariamente um ritual conhecido com outra pessoa.\nO beneficiário recebe a capacidade de utilizar aquele ritual uma única vez, mesmo que normalmente não seja capaz de conjurá-lo.\nBenefícios\n• Transferir um ritual conhecido de até 3º círculo.\n• Permitir uma utilização gratuita da versão básica.\n• Permitir aprimoramentos mediante pagamento dos PE adicionais pelo beneficiário.\n• Manter a transferência disponível até sua utilização.\nPenalidade\nEnquanto o ritual transferido permanecer disponível, o conjurador sofre uma redução temporária em seus PE máximos correspondente ao custo do ritual compartilhado."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Conhecendo o Medo",
      "element": "medo",
      "circle": 4,
      "execution": "padrao",
      "range": "toque",
      "target": "1 pessoa",
      "duration": "Instantânea",
      "resistance": "Vontade parcial",
      "description": "Destruição psicológica e incapacitação mental.",
      "versions": {
        "normal": {
          "cost": 10,
          "requirements": {
            "notes": "Ocultista com a habilidade de Graduado (NEX 99%). Apenas Marcados. Perda de 10 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente.",
            "nex": 99
          },
          "description": "O conjurador expõe a mente do alvo a uma manifestação extrema do Medo, colocando sua integridade psicológica em risco.\nCaso o alvo falhe na resistência\n• Sua Sanidade é reduzida diretamente a zero.\n• Recebe a condição Enlouquecendo.\nCaso o alvo passe na resistência\n• Sofre 10d6 de dano mental.\n• Recebe a condição Apavorado durante uma rodada.\nConsequência especial\nUma pessoa que se torne insana em decorrência desse ritual poderá se transformar em uma criatura paranormal, conforme determinação do mestre."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Lâmina do Medo",
      "element": "medo",
      "circle": 4,
      "execution": "padrao",
      "range": "toque",
      "target": "1 ser",
      "duration": "Instantânea",
      "resistance": "Fortitude parcial",
      "description": "Ataque paranormal extremo e incapacitação física.",
      "versions": {
        "normal": {
          "cost": 10,
          "requirements": {
            "notes": "Ocultista com a habilidade de Lâmina Paranormal (NEX 99%). Apenas Marcados. Perda de 10 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente.",
            "nex": 99
          },
          "description": "O ocultista manifesta uma lâmina paranormal capaz de provocar ferimentos que ultrapassam as limitações físicas convencionais.\nCaso o alvo falhe na resistência\n• Seus pontos de vida são reduzidos diretamente a zero.\n• Recebe a condição Morrendo.\nCaso o alvo passe na resistência\n• Sofre 10d8 de dano de Medo.\n• O dano ignora todas as resistências.\n• Recebe a condição Apavorado durante uma rodada.\nConsequência especial\nCaso uma pessoa sobreviva após ficar morrendo devido ao ritual, permanece com um ferimento sobrenatural que não cicatriza e provoca dor constante."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Medo Tangível",
      "element": "medo",
      "circle": 4,
      "execution": "padrao",
      "range": "pessoal",
      "target": "Próprio conjurador",
      "duration": "Cena",
      "resistance": "Nenhuma",
      "description": "Transformação defensiva, imunidades e sobrevivência extrema.",
      "versions": {
        "normal": {
          "cost": 10,
          "requirements": {
            "notes": "Ocultista com a habilidade de Flagelador (NEX 99%). Apenas Marcados. Perda de 10 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente.",
            "nex": 99
          },
          "description": "O corpo do conjurador assume propriedades sobrenaturais que o tornam extremamente resistente a determinadas consequências mundanas.\nImunidades concedidas\nCondição  ·  Estado\nAtordoado  ·  🛡️ Imune\nCego  ·  🛡️ Imune\nDebilitado  ·  🛡️ Imune\nEnjoado  ·  🛡️ Imune\nEnvenenado  ·  🛡️ Imune\nExausto  ·  🛡️ Imune\nFatigado  ·  🛡️ Imune\nFraco  ·  🛡️ Imune\nLento  ·  🛡️ Imune\nOfuscado  ·  🛡️ Imune\nParalisado  ·  🛡️ Imune\nDoenças  ·  🛡️ Imune\nVenenos  ·  🛡️ Imune\nBenefícios adicionais\n• Imunidade ao dano adicional de acertos críticos.\n• Imunidade ao dano adicional de ataques furtivos.\n• Proteção especial contra determinados danos físicos.\nLimite mínimo de vida\nDurante o efeito, os seguintes tipos de dano não podem reduzir a vida do conjurador para menos de 1 PV.\n• Balístico.\n• Corte.\n• Impacto.\n• Perfuração."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    },
    {
      "name": "Presença do Medo",
      "element": "medo",
      "circle": 4,
      "execution": "padrao",
      "range": "pessoal",
      "area": "Emanação de 9 metros de raio",
      "duration": "Sustentada",
      "resistance": "Vontade reduz à metade",
      "description": "Dano em área, incapacitação coletiva e pressão psicológica.",
      "versions": {
        "normal": {
          "cost": 10,
          "requirements": {
            "notes": "Ocultista com a habilidade de Intuitivo (NEX 99%). Apenas Marcados. Perda de 10 SAN e 1 SAN permanente. Ajuste a Sanidade manualmente.",
            "nex": 99
          },
          "formula": "5d8+5d8",
          "type": "generic",
          "description": "O conjurador transforma-se em uma manifestação de Medo que emite ondas de sofrimento físico e psicológico ao redor do próprio corpo.\nOs efeitos são processados no momento da conjuração e no início dos turnos aplicáveis do ritual.\nDano causado\n• 5d8 de dano mental.\n• 5d8 de dano de Medo.\nCaso o alvo falhe na resistência\n• Recebe integralmente os dois danos.\n• Fica atordoado durante uma rodada.\nCaso o alvo passe na resistência\n• Recebe metade do dano mental.\n• Recebe metade do dano de Medo.\n• Evita o atordoamento.\nO atordoamento provocado por esse ritual somente pode afetar cada alvo uma vez por cena.\nSustentação manual · 1 PE como ação livre no início de cada turno seguinte. Mantenha apenas um ritual sustentado, salvo habilidade em contrário."
        }
      },
      "notes": "Medo dispensa componentes ritualísticos. Personagens de jogadores são considerados Marcados. Não há afinidade com Medo."
    }
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = catalog;
  else window.LimiarAcervo = catalog;
})();
