# Relatório técnico do Limiar RPG

## Auditoria e correções

| Prioridade | Problema e causa | Correção |
| --- | --- | --- |
| P0 | A plataforma anterior reconhecia acesso à mesa por chaves compartilhadas. Não havia identidade persistente, vínculo de jogador sem ficha ou isolamento de campanhas por conta. | Contas com e-mail verificado, sessões em cookie `HttpOnly`, papéis em banco e verificação de acesso na API. URLs antigas permanecem disponíveis no fluxo legado. |
| P0 | O conteúdo da ficha e o cadastro de campanhas viviam no navegador, sem cópia associada a uma conta. A importação de um mesmo registro podia duplicar dados. | API com persistência e versão por ficha, importação por identificador de origem e migração dos vínculos. A base existente recebeu tabelas adicionais. O backup do SQLite foi criado e passou em `integrity_check`. |
| P0 | Edições concorrentes e alterações na mesa podiam divergir dos dados da ficha, com pouca visibilidade da origem. | Comandos versionados, replay idempotente, atualização da projeção da ficha na mesma transação e trilha com autor, origem, valores e horário. O avanço reversível do turno recusa a restauração se o agente já foi alterado. |
| P1 | NEX e limite de PD eram editados separadamente. O máximo automático de Vida não atendia a um ajuste independente do nível. | Módulo compartilhado de progressão com marcos, modificadores separados e benefícios acumulados sem duplicação. Vida manual de 1 a 999, com limite também no servidor. |
| P1 | Convites antigos ingressavam como vínculo de ficha e só tinham chaves reutilizáveis da mesa. | Convites de jogador com token aleatório, prazo, usos e revogação, além de solicitação de agente independente com confirmação do proprietário. Há registro de participações antes da vinculação. |
| P2 | A criação era um formulário sem rascunho. A lista de campanhas era vertical. A navegação incluía dois módulos descontinuados. | Assistente de cinco etapas, avatares recortáveis, classes selecionáveis, prévia e rascunho. Grade responsiva de campanhas e navegação Agentes, Campanhas, Ameaças e Perfil. Os dados antigos dos módulos são conservados em `legacyArchive` no backup local. |
| P2 | Variantes de rolagem duplicavam validação. Arquivos estáticos eram relidos sem compactação e a montagem dos novos componentes deslocava o conteúdo antes do primeiro quadro estável. | Serviço de rolagem compartilhado, Brotli, ETag, cache em memória dos arquivos, imagens sob demanda nas listas, indicador inicial e eventos de atualização com agrupamento de requisições. |
| P3 | A ficha tinha poucas opções visuais além do zoom e da cor. | Tokens de cor no CSS, filtros e favoritos, seções recolhíveis, ajustes de largura e densidade, busca por Alt+K e efeitos visuais e sonoros opcionais. |

O anexo disponível continha somente o documento de texto. A interface existente e o material visual do projeto foram usados como referência. As fórmulas das classes e os marcos além do exemplo nível 4, NEX 13% e 4 PD foram tratados como regras iniciais editáveis. Nenhuma fonte oficial de regras da campanha foi fornecida.

## Implementação e persistência

- A **conta** oferece cadastro, confirmação e recuperação por links únicos com expiração, reenvio com intervalo, sessão persistente opcional, encerramento de sessões, perfil e avatar. A confirmação pede a senha que será ativada, de forma que apenas quem recebeu o link conclua a definição da credencial. Google e Discord ficam disponíveis quando configurados.
- A **criação de ficha** tem cinco etapas, recorte e posicionamento de imagem, distribuição com orçamento, sugestões por classe, filtros de perícia, habilidade inicial opcional e rascunho. A ficha existente tem tabela de progressão, modificadores legítimos, máximo manual de Vida, indicadores críticos e recuperação completa.
- As **campanhas** têm grade, pesquisa, ordem por atividade, favoritos, arquivo, descoberta de campanhas públicas, capa, papéis, permissões, participantes e agentes separados. O mestre gerencia convites, anotações, ameaças privadas, sessão e avisos. A solicitação de agente vai à central de notificações, e o proprietário escolhe a ficha e confirma o vínculo.
- A **mesa** tem rolagens feitas no servidor, histórico, rolagens privadas, iniciativa, próxima rodada, retorno compatível de turno, condições, estados de presença, descanso, gasto de PD e consumíveis. Equipamentos e condições alteram testes e defesa temporariamente. Os eventos de campanha usam SSE com reconexão. As mesas anteriores continuam em WebSocket. A fila de comandos de uma ficha conectada é preservada no armazenamento do navegador até a confirmação.
- As **permissões** determinam quais dados cada participante recebe. Notas privadas e rolagens do mestre ficam restritas a ele. Um agente pode ficar vinculado a uma campanha por vez. Uma cópia da ficha permite usar o mesmo conceito em outra mesa.

### Arquivos, dependências e migração

| Arquivos | Alteração |
| --- | --- |
| `contas.cjs`, `mail.cjs` | Identidade, sessão, verificação, recuperação, OAuth e envio de e-mails. |
| `plataforma.cjs`, `plataforma.sql`, `server.cjs` | API, permissões, campanhas, convites, notificações, ameaças, presença, ponte com a mesa e persistência. |
| `assent/progressao.js`, `assent/regras.js`, `encontros.cjs`, `assent/mesa.js` | Marcos de progressão, limites, modificadores temporários, encontros e transporte. |
| `index.html`, `assent/function.js`, `assent/criacao.js`, `assent/plataforma.js`, `assent/style.css`, `assent/plataforma.css` | Ficha, assistente, conta, campanha e interface responsiva. A imagem local do agente foi restaurada a partir do retrato já gerado para o projeto. |
| `backup.cjs`, `.env.example`, `.gitignore`, `README.md` | Operação, backup validado, configuração local, publicação e instruções. |
| `package.json`, `pnpm-lock.yaml`, `tests/` | QR Code com `qrcode` 1.5.4. Node 24, SQLite, `faye-websocket` e Playwright foram mantidos. Não houve remoção de dependências. |

O servidor aplica `plataforma.sql` ao abrir o SQLite. A migração adiciona entidades e índices para perfis, sessão, provedores, fichas, campanhas, vínculo, convites, notificações, auditoria, ameaças e retorno de turno. Não exige conversão da base para outro banco. A migração do navegador é acionada em **Perfil → Importar fichas e campanhas locais** depois de entrar. Mesas antigas e seu histórico continuam no armazenamento original. O backup local contém o arquivo histórico dos módulos retirados.

## Validação

Foram executados **28 testes automatizados**, incluindo **8 testes em Chromium**. Os testes de conta capturaram os e-mails num transporte de teste para validar o conteúdo, a entrega do token ao fluxo autenticado, a confirmação única e a recuperação. O envio pelo Resend e os redirecionamentos em provedores OAuth não foram exercitados com credenciais de produção.

| Critérios do documento | Cobertura registrada |
| --- | --- |
| 01 a 05 | Subida e regressão de nível, ajustes e benefícios configuráveis, Vida 999 no nível 1, rejeição de 1000 e preservação do máximo manual. |
| 06 a 09 | Três classes, distribuição sugerida, criação definitiva e retomada do rascunho após recarregar o navegador. |
| 10 a 14 | Mestre criado com a campanha, participantes sem ficha, convite com QR, expiração, reutilização sem duplicar vínculo e solicitação de agente. |
| 15 a 17 | E-mail inválido, conta pendente, confirmação única, redefinição e invalidação da sessão anterior. |
| 18 a 23 | Sincronização da mesa no navegador, eventos entre contas, recuperação de conteúdo após reconexão, ficha privada, novo turno, avanço reversível, viewport de celular e conflito de versão. |
| 24 e 25 | Navegação nova sem os dois módulos, leitura de fichas legadas, migração sem duplicação, preservação de recursos e reinicialização com histórico. |

## Desempenho

Windows, Node 24.22.3, Chromium Headless 149.0.7827.55, servidor em loopback, sem limitação de CPU ou rede. Três navegações com contextos novos para cada largura. A coluna de transferência soma os tamanhos codificados dos subrecursos. LCP e CLS foram observados pela API de Performance do navegador em laboratório.

| Métrica | Antes | Depois | Meta do documento |
| --- | ---: | ---: | --- |
| LCP mediano, 1440 × 900 | 164 ms | 200 ms | Até 2,5 s nesta amostra |
| LCP mediano, 390 × 844 | 68 ms | 176 ms | Até 2,5 s nesta amostra |
| CLS mediano, 1440 × 900 | 0 | 0,0005 | Até 0,1 nesta amostra |
| CLS mediano, 390 × 844 | 0 | 0 | Até 0,1 nesta amostra |
| Transferência de subrecursos | 180.237 B | 118.726 B | Cerca de 34% a menos |

A primeira medição após o redesenho encontrou CLS de 0,188 no desktop. O indicador de carregamento e a montagem da ficha antes de exibi-la reduziram essa regressão. O LCP aumentou nas amostras locais com os fluxos novos. A verificação a 70% e a 100% manteve três colunas no desktop e não encontrou rolagem horizontal. O celular usou as abas de conteúdo sem rolagem horizontal. `npm run perf` reproduz a medição local.

O Lighthouse 13.8.0 auditou a tela inicial com simulação de rede e CPU. Cada perfil usou a configuração de throttling do dispositivo correspondente. [Lighthouse 13.8.0](https://github.com/GoogleChrome/lighthouse/releases/tag/v13.8.0)

| Perfil Lighthouse | Performance | Acessibilidade | LCP simulado | CLS | Bloqueio total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Celular | 98 | 100 | 1,97 s | 0,0039 | 130 ms |
| Desktop | 100 | 100 | 0,44 s | 0,0007 | 0 ms |

Uma rodada adicional aplicou a rede móvel à tela desktop e marcou 84 de performance, com LCP aproximado de 1,95 s. Os relatórios gerados estão em `.limiar/lighthouse-mobile.json` e `.limiar/lighthouse-desktop.json`. O tempo de bloqueio do Lighthouse não substitui o **INP de campo**, que permanece sem medição validada. Os escores de acessibilidade representam as auditorias automáticas na tela inicial.

## Execução, publicação e configurações pendentes

1. Use Node.js 24, rode `npm install` e `npm start`. O padrão local é `http://127.0.0.1:4173/`.
2. Copie `.env.example` para `.env` e configure o domínio e as credenciais necessárias. Para e-mail, informe a chave `LIMIAR_RESEND_KEY`, remetente autorizado `LIMIAR_MAIL_FROM` e `LIMIAR_PUBLIC_URL`. Os pares de credenciais e URLs de retorno de Google e Discord constam no README. [Documentação do Resend](https://resend.com/docs/api-reference/emails/send-email) · [OAuth do Google](https://developers.google.com/identity/protocols/oauth2/web-server) · [OAuth do Discord](https://docs.discord.com/developers/topics/oauth2)
3. Use HTTPS, armazenamento persistente fora da pasta pública, uma instância Node por base e proxy compatível com WebSocket e SSE. Rode `npm run backup` para criar e validar a cópia SQLite. O README descreve a restauração isolada.

O ambiente de execução não tinha credenciais de e-mail ou OAuth. Cadastro por e-mail e recuperação dependem dessa configuração para enviar mensagens fora da suíte de testes. O modo local, as fichas e as mesas legadas seguem utilizáveis independentemente do provedor.

O histórico de versões oferece auditoria e reversão de eventos compatíveis. Uma restauração integral da ficha por versão e uma autorização geral para edição de fichas de terceiros ainda não foram implementadas. A visualização usa modos de largura, compactação e recolhimento. Redimensionamento livre por arraste e modo exclusivo de tela cheia ficaram pendentes. A distribuição e os treinamentos iniciais usam regras propostas por classe. Regras específicas por origem sem parâmetros informados continuam como personalização futura. Para condições de rodada, o contador acompanha a passagem do turno do próprio agente no encontro. Faltam o INP em campo, os testes com provedores reais e um ensaio de carga com várias instâncias, se a publicação exigir escalonamento horizontal.

## Atualização de mecânicas e aparência · 17 de dezembro de 2026

| Área | Alteração |
| --- | --- |
| Inventário | Carga derivada de `FOR × 5`, estoque após consumo, espaço das armas, modificadores sem duplicação e ajuste manual. A barra sinaliza quatro faixas de ocupação e informa o excesso sem remover itens. |
| Armas e combate | Editor de armas com imagem, categoria, alcance, munição, espaço, dados e efeitos. A rolagem detalha cada componente. No encontro, o servidor agrupa os componentes por tipo, aplica as proteções e registra o ajuste no histórico. |
| Perícias | Cotas e treinos obrigatórios compartilhados entre navegador e servidor. Se a cota reduzir, o jogador revisa a distribuição. Treinos de outras fontes e bônus externos são preservados. |
| Personalização | Prévia ao vivo, desfazer e refazer, paleta HEX/RGB/HSL, wallpaper com recorte, opacidades, contraste estimado, efeito de vidro, controles do gráfico, fontes, layout e modo de desempenho. |
| Biblioteca | Doze opções predefinidas, temas salvos com importação e exportação em JSON, escolha padrão e associação por ficha. Alterações são confirmadas explicitamente. A configuração da conta usa a tabela SQLite `account_appearance`, com versão para detectar edição concorrente e cache separado por usuário. |

### Compatibilidade e decisões de implementação

- Fichas antigas mantêm seus treinos e ataques. As armas antigas sem classificação continuam usando dano genérico. O editor conserva uma fórmula de crítico legada quando ela já existia. Para os novos componentes, o crítico multiplica os dados marcados e mantém os valores fixos.
- Na migração da carga, `5` é tratado como o padrão histórico. Outros valores gravados viram a diferença em relação à capacidade por Força, preservando o limite inicial de quem usava ajuste manual.
- Cada tipo de dano recebe uma aplicação de resistência após somar seus componentes. Imunidade zera o tipo. A campanha controla a ordem entre resistência e vulnerabilidade. A redução manual continua disponível ao aplicar a rolagem.
- A origem concede as perícias informadas no assistente conforme a mesa. Munição é um campo de estoque editável. Os efeitos especiais de arma são campos descritivos.
- As imagens são compactadas em JPEG, limitadas a 1920 × 1080 e aproximadamente 446 KiB dentro do arquivo de tema. A biblioteca da conta comporta até 32 temas e 200 associações, com limite total de 3,4 MB. As associações acompanham a conta quando a ficha correspondente também está nela.

### Validação desta atualização

**36 testes passaram**, sendo 26 de regras e API e 10 no Chromium. A suíte cobriu a carga de FOR 2 para FOR 4 e a redução com excesso, FOR 0, FOR acima de 10, graduação com bônus externo, as três cotas com INT 3, a revisão de perícias quando INT cai, a preservação de treinos adicionais, dano em múltiplos tipos, proteções na campanha e persistência das fichas anteriores.

O navegador também verificou atualização instantânea de cor, desfazer e refazer, transparência sem diminuir a opacidade do texto, uploads 1080p e 4K, recorte, cancelamento, recarga, restauração e uma tela de 390 px. Duas sessões autenticadas da mesma conta recuperaram o mesmo tema. Outra conta da campanha manteve sua própria aparência. A integração de e-mail dos testes usou um provedor simulado. As métricas Lighthouse da seção anterior pertencem à auditoria anterior.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.limiar\browser'
node --test --test-timeout=36000 tests/regras.test.cjs tests/mesa.test.cjs tests/plataforma.test.cjs tests/ficha.test.cjs
```

## Motor da ficha, rituais e equipamentos · especificação avançada

### Auditoria e correções

- O exemplo inicial e o perfil local continham dados pessoais fixos. A aplicação passou a usar um exemplo anônimo e o nome da conta quando disponível. A migração no navegador só reconhece a combinação identificadora do exemplo de fábrica. Registros criados pelos usuários permanecem com seus nomes.
- As perícias agora exibem a graduação do treino e a cor do modificador final separadamente. O inspetor mostra a contribuição de cada origem, incluindo condições e sobrecarga.
- Os atributos tinham limites diferentes entre interface e servidor. A edição agora usa 0 a 99 e preserva base, ajuste manual, penalidade e fontes dos efeitos. A cota permanente de perícias usa o Intelecto base com ajuste manual e penalidade permanente. Vida máxima personalizada continua independente.
- A progressão padrão agora começa no nível 1 e calcula `NEX = min(99, 5 × nível)` e `limite = nível` até o nível 20. Tabelas personalizadas permanecem configuráveis e a campanha pode usar a sigla PD ou PE.
- A aba Combate foi reorganizada. As armas existentes aparecem no inventário e conservam seus componentes, fórmulas antigas e históricos. O crítico multiplica somente dados elegíveis. A margem apresenta a probabilidade com a quantidade de d20 do atributo final.

### Mecânicas e dados

| Cálculo | Implementação |
| --- | --- |
| Atributo final | Base, ajustes e operações de efeitos, com piso 0 e teto 99. A escala dinâmica usa o maior atributo ou 5, o que for maior. |
| Perícia | Treinamento, bônus manual, habilidades, origem, equipamentos e condições. Penalidade de carga entra quando a perícia a utiliza. |
| Capacidade | `5 × FOR final` mais ajustes explícitos e legados. O estoque restante multiplica a carga unitária. Capacidade zero tem tratamento próprio. |
| Bônus de equipamento | Quantidade disponível limitada pelo número de aplicações e pelo teto configurado. Desequipar retira efeitos que exigem equipamento ativo. |
| Rituais | Versões independentes, editor formatado, requisitos, dados adicionais e consumos registrados por versão. O gasto da ação e seu registro usam a mesma transação na mesa, protegida por chave de repetição. |
| DT | `10 + limite por turno + PRE final` mais modificadores. Pontos consumidos durante o turno não alteram a DT. |

| Arquivos | Mudança |
| --- | --- |
| `assent/motor.js`, `assent/rituais.js` | Novos módulos compartilhados de efeitos, atributos, perícias, dados, requisitos, formatação e DT. |
| `assent/ficha-editor.js`, `assent/ficha-editor.css` | Novos componentes para catálogos, formulários, inspetores e formatação. |
| `assent/function.js`, `assent/criacao.js`, `assent/armas.js`, `index.html` | Ficha, dados iniciais, fluxo de criação, combate e inventário. |
| `assent/regras.js`, `assent/mecanicas.js`, `assent/progressao.js` | Projeção compartilhada, tipos de dano, crítico e progressão. |
| `assent/personalizacao.js`, `assent/temas.js`, `assent/plataforma.js` | Cores personalizáveis dos modificadores e integração com a campanha. |
| `server.cjs`, `plataforma.cjs`, `plataforma.sql`, `encontros.cjs` | API, transações, migração SQLite, alvos e iniciativa em campanha. |
| Arquivos removidos | 0 |

No SQLite, gatilhos validam novas cargas unitárias e preservam cargas fracionárias que já estavam gravadas. O site pede um inteiro quando o jogador edita aquele item. A migração altera fichas de nível zero para nível 1 de forma transacional. As proteções das ameaças passaram para uma tabela vinculada ao cadastro da campanha. Habilidades, efeitos e versões de ritual permanecem no documento JSON da ficha, com validação própria. As credenciais e a publicação continuam seguindo a configuração do ambiente.

### Testes e verificação

**42 testes passaram** no Node.js 24. Foram 30 testes matemáticos e de API e 12 testes no Chromium. A suíte verificou progressão de nível 1, 4 e 20, atributo 99, rejeição de 100, carga zero, categoria IV, peso fracionário, bônus com teto e remoção ao desequipar. Também verificou fórmulas de dano, crítico parcial, formatação sanitizada, consultas ao histórico, recuperação de temas e integração com o encontro.

As versões Discente e Verdadeiro foram salvas, recuperadas após recarga e conferidas separadamente. A DT permaneceu igual após o gasto. Na API, a repetição da mesma requisição devolveu o resultado anterior e manteve uma única cobrança e um único registro de dano. O servidor local foi reiniciado após gerar e verificar um backup SQLite. A última verificação confirmou a resposta HTTP na porta 4173.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.limiar\browser'
node --test --test-timeout=30000 tests/regras.test.cjs tests/mesa.test.cjs tests/plataforma.test.cjs tests/ficha.test.cjs
```

### Limitações e próximos aprimoramentos

- A confirmação dos requisitos narrativos e dos danos condicionais depende do jogador. Requisitos numéricos são validados pelo motor. O estoque da arma é editável e a munição segue o controle manual da mesa.
- Efeitos temporários com duração são iniciados na ativação e expiram com o avanço do turno do agente. A disponibilidade de círculos e habilidades narrativas pode ser refinada por tabelas específicas de cada campanha.
- O editor rico trabalha com uma lista restrita de formatação. O teste documentado usa Chromium. A cobertura pode ser ampliada para Firefox, Safari e leitores de tela. O ambiente local continua dependendo de um provedor configurado para enviar mensagens reais de confirmação de conta.
