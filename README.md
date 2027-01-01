# Limiar RPG

## Contas e convites com React e Supabase

O [portal de contas](https://netuno015.github.io/Limiar-RPG/conta/) abre em **Agentes** após o login. As fichas e campanhas da conta ficam no Supabase e funcionam sem o servidor de mesa. Em **Campanhas → Nova campanha**, personalize a capa, as regras e as aprovações. Em **Adicionar agente**, escolha uma ficha ou crie uma e confirme o vínculo. Consulte o [fluxo, a configuração e os testes](portal/README.md). O cadastro externo depende do remetente de e-mail e das URLs de retorno. A ficha local e a instalação Node descritas abaixo mantêm os próprios dados.

## Dados e chat da campanha

Abra o botão **D20** na campanha ou na ficha vinculada. No mural, use **D20 · Dados e chat**. O [guia de rolagens](DADOS.md) explica os comandos, as macros, os testes coletivos e as permissões.

## Murais de investigação

Na campanha, abra **Murais → Criar mural**. O mestre pode reunir evidências e fios, conferir a visão de cada jogador e apresentar a investigação durante a sessão. Consulte o [guia dos murais](MURAIS.md) para conhecer as permissões, o salvamento e os limites de arquivo.

## Editor local

Em **Perícias → Treino**, escolha **0**, **+5**, **+10** ou **+15**. Use **Outro valor** para uma graduação personalizada. Os treinos da classe, origem e distribuição de perícias garantem pelo menos +5 enquanto estiverem ativos. O campo **Outros** e os bônus de equipamentos e habilidades continuam separados.

Use **Compartilhar → Copiar link** para enviar uma cópia da ficha. Quem receber escolhe **Abrir cópia** para salvá-la no próprio navegador. O link contém os dados da cópia, pode ser repassado e não pode ser revogado. Alterações posteriores ficam em cada cópia. A campanha e o histórico ficam de fora. O nome do jogador e as anotações só entram se você marcar essa opção.

Se as imagens não couberem no link ou o aplicativo de mensagens cortar o endereço, use **Compartilhar → Baixar JSON**. Quem receber o arquivo pode abri-lo em **Configurações da ficha → Importar JSON**. O arquivo de compartilhamento segue a mesma escolha de privacidade e mantém as imagens. Para um backup pessoal com os dados da campanha, use **Configurações da ficha → Exportar JSON**.

Em **Inventário → Novo item → Bônus de perícias**, escolha a perícia, o valor com sinal e a condição. **Equipar** aplica os bônus automáticos. **Ativar bônus** e **Desativar bônus** controlam os manuais, mesmo com o item guardado. **Desequipar** encerra ambos. Com acumulação, cada unidade disponível conta até o limite configurado. Sem acumulação, o modificador vale uma vez. A ficha aceita até 16 efeitos por item, somando os de atributo e os de perícia.

Na tabela de perícias, passe o cursor sobre a mochila para ver os equipamentos ou toque nela para abrir o cálculo completo. Treino e Outros permanecem separados. Em **Habilidades → Efeitos na ficha**, as novas operações são **Adicionar**, **Subtrair** e **Multiplicar**. Os limites de habilidades antigas continuam em vigor e aparecem como efeitos preservados no editor.

Em **Combate → Ataques**, crie um ataque ou importe uma arma como vínculo ou cópia. **Ataque completo** permite testar contra uma CD e confirmar o dano. Consulte o [guia de uso e a auditoria matemática dos ataques](RELATORIO-ATAQUES.md).

Em **Regras de Classe**, acima de **Rolagens recentes**, consulte o NEX, compare as três classes e registre suas escolhas. No celular, abra **Ações**. Consulte o [relatório de progressão, persistência e testes](RELATORIO-PROGRESSAO-CLASSES.md).

Use as setas no cabeçalho de **Perícias** para escolher a ordem. Em **Inventário**, abra os cartões com clique, Enter ou Espaço. A engrenagem de **Rolagens recentes** ajusta o tempo de exibição e a lixeira mantém as fixadas. Consulte o [relatório de usabilidade e testes](RELATORIO-PAINEIS.md).

A [ficha de exemplo](https://netuno015.github.io/Limiar-RPG/?local=1) começa no nível 1, como Ocultista, com todos os atributos em 1, Vida e Determinação cheias, sem treinamentos, bônus ou itens. Para repetir o teste, use **Reiniciar teste** e confirme. Se quiser guardar a versão editada, use **Configurações da ficha → Duplicar ficha** antes de reiniciar o exemplo. Fichas vinculadas a uma mesa ficam protegidas contra reinício.

O [relatório técnico](RELATORIO-TECNICO.md) reúne auditoria, alterações no banco, testes e medições.

A atualização de campanhas e ameaças está descrita no [relatório de campanhas e bestiário](RELATORIO-CAMPANHAS-E-AMEACAS.md).

Abra `index.html` para usar a ficha local com salvamento no navegador. Em **Agentes → Novo agente**, o assistente recupera rascunhos e oferece Combatente, Especialista e Ocultista. Em **Recursos**, informe a Vida máxima personalizada de 1 a 999. O valor permanece fixo ao mudar de nível. O relógio abre o histórico com desfazer e refazer. A Vida fica sinalizada a partir de 25% do máximo.

No modo de Vida automática, Ocultista usa base 12 e ganho 2. Determinação usa base 4 e ganho 7. Cada nível inclui o Vigor ou a Presença final, conforme o recurso. Na progressão padrão, o agente começa no nível 1, com NEX 5% e 1 ponto por turno. O NEX segue `min(99, nível × 5)` até o nível 20. Ajuste a tabela e a sigla PD ou PE nas configurações da campanha. Em **Atributos**, edite os valores base de 0 a 99, os ajustes manuais, as penalidades e a escala do gráfico.

Em **Combate**, use **Receber dano** para informar o dano e a redução, **Recuperar** para repor recursos e **Gastar PD** para lançar um custo dentro do limite do turno. **Novo turno** renova o limite de gasto e reduz as durações. Uma condição sem duração precisa ser removida manualmente.

Em **Inventário → Nova arma**, configure o teste, a margem de ameaça e o dano primário, secundário ou adicional. **Resolver ataque** rola o dano quando o teste atinge a CD informada. O inventário calcula cinco espaços por ponto de Força final e aceita cargas unitárias inteiras. O formulário de equipamento aceita bônus por aplicação, limite e condição de uso.

Em **Rituais**, configure separadamente as versões Normal, Discente e Verdadeiro. A prévia matemática mostra mínimo, média, máximo e variância. O indicador de DT usa `10 + limite por turno + PRE final`, com ajustes adicionais da ficha. A confirmação informa custo, requisitos, dados e efeitos. Em **Habilidades**, categorize e formate as descrições, ou configure **Efeitos na ficha** para aplicar bônus ativos, passivos e temporários. Use `Alt+R`, `Alt+H` e `Alt+I` para navegar entre rituais, habilidades e inventário.

O assistente de criação calcula as perícias de livre escolha pela classe e pelo Intelecto. As perícias da origem são informadas no assistente. As graduações aparecem na ficha e no histórico, com filtros por treinamento. Quando uma mudança de classe ou Intelecto reduz a cota, a ficha pede quais escolhas manter.

Em **Personalização**, ajuste o tema da ficha ou da interface padrão. As alterações ficam na prévia até serem aplicadas ou salvas como novo tema. A biblioteca oferece temas predefinidos, importação e exportação em JSON e associação por ficha. Wallpapers aceitam PNG, JPG e WebP de até 10 MB e são compactados para no máximo 1920 × 1080. Preferências de uma conta acompanham o usuário neste mesmo servidor.

## Servidor, contas e campanhas

Com Node.js 24 ou superior, execute na pasta do projeto.

```sh
npm install
npm start
```

Abra [Limiar no servidor local](http://127.0.0.1:4173/). Em **Perfil**, entre ou crie uma conta. Em **Campanhas**, crie uma campanha e convide jogadores. A mesa é opcional. Abrir o convite permite participar e vincular um agente depois. Em **Perfil → Importar fichas e campanhas locais**, a migração copia os registros deste navegador e seus vínculos. Se as fichas foram abertas pelo endereço `file:`, exporte primeiro o JSON na ficha de origem e importe no endereço do servidor, pois o navegador separa o armazenamento por endereço.

Para habilitar cadastro por e-mail e recuperação de senha, copie `.env.example` para `.env`, informe `LIMIAR_RESEND_KEY`, `LIMIAR_MAIL_FROM` e `LIMIAR_PUBLIC_URL`, e reinicie. O remetente precisa estar autorizado na conta do Resend. [Envio de e-mail pelo Resend](https://resend.com/docs/api-reference/emails/send-email)

Para habilitar Google ou Discord, preencha o par `LIMIAR_GOOGLE_CLIENT_ID`/`LIMIAR_GOOGLE_CLIENT_SECRET` ou `LIMIAR_DISCORD_CLIENT_ID`/`LIMIAR_DISCORD_CLIENT_SECRET`. Registre o callback exato `LIMIAR_PUBLIC_URL/api/platform/auth/oauth/google/callback` ou `LIMIAR_PUBLIC_URL/api/platform/auth/oauth/discord/callback`, trocando `LIMIAR_PUBLIC_URL` pelo endereço real. Vincule o provedor pelo perfil quando já existir uma conta verificada com aquele e-mail. [OAuth do Google](https://developers.google.com/identity/protocols/oauth2/web-server) · [OAuth do Discord](https://docs.discord.com/developers/topics/oauth2)

### Jogo individual e mesa opcional

Abrir uma ficha pela lista de agentes ou pelo botão **Acessar minha ficha** permite jogar individualmente, mesmo quando o personagem está vinculado a uma campanha. A ficha da conta continua sincronizada pela API. Os resultados individuais ficam fora da mesa.

O serviço de contas renova as sessões em `/api/platform/auth/renew`. A presença e os eventos em tempo real só começam ao entrar na mesa. Para executar a plataforma com a mesa desligada, defina `LIMIAR_MULTIPLAYER=off` e reinicie o processo. O [modelo do Render](render.yaml) usa essa configuração. O valor `on`, padrão local, habilita o carregamento sob demanda. Instale as dependências opcionais para usar o multiplayer.

Na campanha, o mestre escolhe **Iniciar mesa** e os participantes escolhem **Entrar na mesa**. Use **Jogar com** para compartilhar rolagens da ficha escolhida. **Voltar à campanha** fecha a conexão deste navegador. Ao recarregar a página, entre novamente se quiser continuar jogando ao vivo. A campanha, seus convites e suas permissões continuam disponíveis durante uma indisponibilidade.

Na aba **Mesa ao vivo**, abra o encontro e adicione agentes, NPCs ou ameaças cadastradas. O servidor ordena a iniciativa, desempata pela Agilidade e registra o participante ativo. O mestre pode avançar os turnos ou retornar logo após um avanço compatível, aplicar condições e selecionar um alvo para o último dano rolado. Cada rolagem pode ser aplicada uma vez a cada alvo. Configure resistências, vulnerabilidades e imunidades em **Defesa** para agentes ou em **Adicionar NPC**. Em **Campanhas → Configurações → Regras de dano**, o mestre define o multiplicador de vulnerabilidade e a ordem de aplicação. Os links das mesas anteriores permanecem disponíveis em seu fluxo original.

Em **Campanhas → Acessar**, a aba **Agentes** mostra as fichas vinculadas conforme a permissão de cada participante. Use **Adicionar agente** para escolher um personagem da sua conta. A aba **Ameaças** da campanha permite ao mestre vincular modelos da biblioteca, enviar instâncias ao encontro e abrir a ficha da criatura. Pelo encontro, o mestre pode revelar campos escolhidos e solicitar **Presença perturbadora**. Os pedidos e as revelações aparecem em **Mesa ao vivo**.

Ataques, rituais e testes executados na mesa vinculada usam os dados rolados pelo servidor. O gasto de PD e o resultado da ação são persistidos na mesma transação. Notas, ameaças e rolagens privadas ficam restritas ao mestre.

## Publicação e backup

O [GitHub Pages](https://netuno015.github.io/Limiar-RPG/) serve a ficha local. Contas e campanhas precisam de um processo Node 24, com o site e `/api` na **mesma origem HTTPS**. O WebSocket em `/live` só é usado no multiplayer. Os arquivos de imagem das fichas ficam no SQLite. Mantenha uma única instância e um volume persistente. Consulte o [relatório da separação da mesa](RELATORIO-MESA-OPCIONAL.md) e o [diagnóstico inicial](RELATORIO-DISPONIBILIDADE.md).

1. Faça um backup antes de migrar. No Render, crie um [Blueprint](https://dashboard.render.com/blueprints) a partir de `netuno015/Limiar-RPG`, branch `main`, usando [render.yaml](render.yaml). Confira os valores do serviço Starter e do [disco persistente](https://render.com/docs/disks) antes de confirmar. O servidor usa `PORT` e [RENDER_EXTERNAL_URL](https://render.com/docs/environment-variables) da hospedagem. Para domínio próprio configure `LIMIAR_PUBLIC_URL` e fixe o acesso nessa origem.
2. Defina `LIMIAR_RESEND_KEY` e `LIMIAR_MAIL_FROM` nos segredos do serviço. Use um [domínio verificado](https://resend.com/docs/dashboard/domains/introduction). Se o envio ainda estiver pendente, omita ambas. Contas já verificadas continuarão podendo entrar. Nunca copie o `.env` de desenvolvimento para a hospedagem.
3. Em outra hospedagem, use `pnpm install --prod --frozen-lockfile` e `node server.cjs`. Defina `NODE_ENV=production`, `LIMIAR_DATA` com um caminho absoluto persistente e `LIMIAR_PUBLIC_URL` com a raiz HTTPS real. O servidor usa `0.0.0.0` em produção e prioriza `PORT` sobre `LIMIAR_PORT`. `LIMIAR_BIND` permite restringir a interface. O proxy deve forçar HTTPS. Apenas com multiplayer habilitado, configure o proxy para encaminhar o upgrade WSS em `/live` e enviar `/api/platform/events` sem buffering, com tempo ocioso acima de 45 segundos. Configure `LIMIAR_PROXY_HOPS` apenas quando o Node estiver isolado atrás dessa quantidade de proxies confiáveis que acrescentam o IP a `X-Forwarded-For`.
4. Monitore `/health/live` e `/health/ready`. Confira em `/health` a disponibilidade de cada serviço, os erros 5xx, as conexões e a latência média desde a partida. A prontidão exige banco e autenticação. E-mail ou mesa degradados devem acionar um alerta separado, preservando acesso às demais funções.
5. Em um terminal de verificação com `LIMIAR_PUBLIC_URL` apontando para o servidor real, rode `node tests/publico.cjs`. Confira em duas contas a confirmação de e-mail, login, convites, permissões e rolagens individuais. Se habilitar o multiplayer, use também `node tests/publico.cjs --mesa` e valide a desconexão e o retorno. Depois rode `node tests/publico.cjs --ativar-pages` e publique a alteração de `assent/publicacao.js`. O endereço antigo passará a encaminhar para o Node preservando o fragmento do link. Use [modo local](https://netuno015.github.io/Limiar-RPG/?local=1) para exportar as fichas salvas no navegador antigo e importá-las na nova origem. Para desfazer o encaminhamento, restaure o destino vazio e publique novamente.

`npm run backup` cria uma cópia SQLite consistente e verifica sua integridade. Para restaurar sem sobrescrever a base atual, copie a cópia para `mesa.sqlite` em outro diretório e inicie o Limiar com `LIMIAR_DATA` apontando para ele. O backup do banco deve receber o mesmo controle de acesso da base principal.

## Testes

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run perf
```

Para repetir só as verificações sem mesa, rode `node --test --test-name-pattern="sem mesa|multiplayer desligado|WebSocket ausente|cookie HTTPS" tests/infraestrutura.test.cjs tests/plataforma.test.cjs tests/ficha.test.cjs`. Os testes executam a API real, com bancos isolados e captura local dos links de e-mail.

Para repetir a auditoria Lighthouse, disponibilize essa dependência em `.limiar/lighthouse-tools` ou instale-a no projeto e rode `npm run perf:lighthouse`. O script usa o Chromium Headless da pasta local de testes quando disponível. Para outro executável, configure `LIMIAR_CHROME_PATH`.
