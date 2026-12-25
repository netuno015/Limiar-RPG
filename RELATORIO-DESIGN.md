# LIMIAR RPG — Interface, personalização e rituais

## Como usar

Abra uma ficha e selecione **Rituais → Biblioteca de rituais**. No celular, comece em **Ações**. O atalho **Alt + R** abre a aba. Pesquise pelo nome ou por palavras do efeito, com ou sem acentos, e filtre por elemento e círculo. Clique em **Adicionar à ficha** para criar uma cópia editável. O botão **Novo ritual** continua disponível para criações próprias.

A biblioteca contém os 20 grupos dos arquivos enviados. A Parte 16 estava no segundo anexo identificado como Parte 15. O trecho repetido foi descartado.

| Elemento | 1º círculo | 2º círculo | 3º círculo | 4º círculo | Total |
|---|---:|---:|---:|---:|---:|
| Sangue | 7 | 5 | 4 | 3 | 19 |
| Morte | 7 | 5 | 4 | 3 | 19 |
| Energia | 7 | 5 | 4 | 3 | 19 |
| Conhecimento | 7 | 5 | 4 | 3 | 19 |
| Medo | 1 | 2 | 1 | 5 | 9 |
| **Total** | **29** | **22** | **17** | **17** | **85** |

- **Amaldiçoar Arma** tem uma entrada por elemento aplicável. A ficha impede nova inclusão com o mesmo nome e elemento. Uma cópia renomeada pode coexistir com o original.
- **Invadir Mente** oferece Rajada Mental e Ligação Telepática. A modalidade escolhida leva seus próprios alvos, duração, requisitos, dados e versões para a ficha.
- Cada versão usa seu custo total. O motor existente verifica o saldo e o limite do turno, calcula a DT e rola as expressões diretas configuradas. A reserva de esforço usa a unidade configurada na ficha, PE ou PD.
- O catálogo fica em [assent/acervo.js](assent/acervo.js). Só é carregado ao abrir a biblioteca. Os textos passam pelo tratamento de texto simples e as cópias passam pelo mesmo validador dos rituais manuais. O catálogo não modifica fichas que já existem.

### O que permanece na mesa

A inclusão é livre para permitir fichas personalizadas. Os rituais de Medo do 4º círculo têm verificação de NEX 99% na conjuração. Requisitos narrativos, trilha, acesso a círculos e afinidade seguem a confirmação do jogador. O mestre deve acompanhar a sustentação, resistências, condições, efeitos sobre outros alvos, equipamentos, perdas de Sanidade e consequências permanentes. A ficha apresenta as regras e os custos. Esses efeitos não são aplicados automaticamente a terceiros. Em **Espirais da Perdição**, mantivemos as penalidades de 1, 2 e 2 dados dos anexos. O material avisa que os ícones originais estavam parcialmente ilegíveis.

## Interface e preferências

- **Portal** — Acesso a agentes, campanhas, ameaças e regras de classe. A busca por **Ctrl + K** encontra personagens, campanhas e ações. Os cartões destacam classe e recursos. As páginas de campanha têm avisos e próxima sessão. O modo de apresentação da ameaça omite estatísticas e notas privadas.
- **Ficha** — Painéis de identidade, atributos, recursos e perícias, com ações rápidas e navegação por abas em telas menores. O inventário aceita grade ou lista e organização por arraste ou teclado. A apresentação e a ordem do inventário ficam no dispositivo.
- **Personalização** — A prévia usa valores da ficha. Há ajustes de tipografia em 13 regiões, 57 famílias distribuídas com o projeto e Chiller quando instalada no dispositivo. Os [arquivos de licença](assent/fontes/LICENCAS.txt) acompanham as fontes. O navegador carrega os arquivos conforme o uso.
- **Perícias** — Os modos automático, por graduação, individual e híbrido usam o total calculado pelo motor. Há controles para nome, modificador, atributo, ícone, fundo, borda, intensidade de efeitos e favoritos. O painel aceita HEX, RGB e HSL, sinaliza contraste baixo e oferece correção. Fundos com imagem ou transparência pedem revisão visual.
- **Persistência** — A conta guarda a biblioteca de temas no Supabase, com versões para detectar edição concorrente. A [migração](supabase/migrations/20261224165529_preferencias_visuais.sql) adiciona uma tabela privada com RLS por proprietário. O modo local usa o navegador e independe do servidor de mesa. O modo de desempenho reduz efeitos gráficos.

## Verificações

- Compilação do portal com TypeScript e Vite. Suíte de 140 testes aprovada no Node e Chromium. O teste de navegador do portal usa respostas simuladas do Supabase. As políticas da tabela de preferências foram verificadas separadamente no banco com reversão dos registros de teste. Foram verificados leitura e atualização pelo dono, isolamento entre contas e ausência de leitura anônima.
- Cobertura do acervo com 85 entradas e 219 combinações de modalidade e versão. Testes de inclusão sem duplicar, recarga, conjuração, persistência no portal simulado e recuperação após falha de carregamento.
- Verificações de largura nas resoluções 360 × 800, 390 × 844, 430 × 932, 768 × 1024, 1366 × 768, 1920 × 1080, 2560 × 1440 e 3840 × 2160. Com tipografia extrema, rótulos e controles de largura fixa limitam a ampliação para permanecer utilizáveis.

### Lighthouse 13.8.0

Medição local da abertura da ficha independente em Chromium, com perfis simulados. Os tempos podem variar na hospedagem e conforme a conexão.

| Perfil | Desempenho | Acessibilidade | Boas práticas | LCP | CLS | Bloqueio total |
|---|---:|---:|---:|---:|---:|---:|
| Celular | 97 | 100 | 100 | 2,40 s | 0 | 115 ms |
| Desktop | 100 | 100 | 100 | 0,61 s | 0,0055 | 6 ms |

Em uma sequência local de interações na ficha, biblioteca e personalização, a maior duração de evento observada foi 112 ms a 390 px e 192 ms a 1366 px. A confirmação da meta de INP em produção depende de dados de uso real.

## Capturas

As imagens foram geradas nos testes com dados fictícios. Clique nos links para abrir as versões completas.

| Página | Desktop | Celular |
|---|---|---|
| Agentes | [Biblioteca](docs/redesign/portal-biblioteca-1366.png) | [Agentes](docs/redesign/portal-biblioteca-390.png) |
| Campanhas | [Lista](docs/redesign/portal-campanhas-1366.png) · [Painel](docs/redesign/portal-mesa-1366.png) · [Criação](docs/redesign/portal-wizard.png) | [Painel](docs/redesign/portal-mesa-390.png) |
| Mestre | [Ameaças](docs/redesign/portal-ameacas-1366.png) · [Regras de classe](docs/redesign/portal-regras-1366.png) | [Ameaças](docs/redesign/portal-ameacas-390.png) |
| Personagem | [Ficha](docs/redesign/ficha.png) | [Perícias](docs/redesign/ficha-mobile.png) |
| Personalização | [Cores](docs/redesign/pericias.png) · [Tipografia](docs/redesign/tipografia.png) | [Cores](docs/redesign/cores-mobile.png) |
| Rituais | [Acervo](docs/redesign/rituais.png) | [Cinerária](docs/redesign/rituais-mobile.png) |

![Biblioteca de rituais](docs/redesign/rituais.png)

![Agentes](docs/redesign/portal-biblioteca-1366.png)

![Cores individuais e prévia](docs/redesign/pericias.png)
