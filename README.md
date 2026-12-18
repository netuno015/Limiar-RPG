# Limiar RPG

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

Abra [Limiar no servidor local](http://127.0.0.1:4173/). Em **Perfil**, entre ou crie uma conta. Em **Campanhas**, crie uma campanha, convide jogadores e abra a mesa. Abrir o convite permite participar e vincular um agente depois. Em **Perfil → Importar fichas e campanhas locais**, a migração copia os registros deste navegador e seus vínculos. Se as fichas foram abertas pelo endereço `file:`, exporte primeiro o JSON na ficha de origem e importe no endereço do servidor, pois o navegador separa o armazenamento por endereço.

Para habilitar cadastro por e-mail e recuperação de senha, copie `.env.example` para `.env`, informe `LIMIAR_RESEND_KEY`, `LIMIAR_MAIL_FROM` e `LIMIAR_PUBLIC_URL`, e reinicie. O remetente precisa estar autorizado na conta do Resend. [Envio de e-mail pelo Resend](https://resend.com/docs/api-reference/emails/send-email)

Para habilitar Google ou Discord, preencha o par `LIMIAR_GOOGLE_CLIENT_ID`/`LIMIAR_GOOGLE_CLIENT_SECRET` ou `LIMIAR_DISCORD_CLIENT_ID`/`LIMIAR_DISCORD_CLIENT_SECRET`. Registre o callback exato `LIMIAR_PUBLIC_URL/api/platform/auth/oauth/google/callback` ou `LIMIAR_PUBLIC_URL/api/platform/auth/oauth/discord/callback`, trocando `LIMIAR_PUBLIC_URL` pelo endereço real. Vincule o provedor pelo perfil quando já existir uma conta verificada com aquele e-mail. [OAuth do Google](https://developers.google.com/identity/protocols/oauth2/web-server) · [OAuth do Discord](https://docs.discord.com/developers/topics/oauth2)

Na aba **Mesa ao vivo**, abra o encontro e adicione agentes, NPCs ou ameaças cadastradas. O servidor ordena a iniciativa, desempata pela Agilidade e registra o participante ativo. O mestre pode avançar os turnos ou retornar logo após um avanço compatível, aplicar condições e selecionar um alvo para o último dano rolado. Cada rolagem pode ser aplicada uma vez a cada alvo. Configure resistências, vulnerabilidades e imunidades em **Defesa** para agentes ou em **Adicionar NPC**. Em **Campanhas → Configurações → Regras de dano**, o mestre define o multiplicador de vulnerabilidade e a ordem de aplicação. Os links das mesas anteriores permanecem disponíveis em seu fluxo original.

Em **Campanhas → Acessar**, a aba **Agentes** mostra as fichas vinculadas conforme a permissão de cada participante. Use **Adicionar agente** para escolher um personagem da sua conta. A aba **Ameaças** da campanha permite ao mestre vincular modelos da biblioteca, enviar instâncias ao encontro e abrir a ficha da criatura. Pelo encontro, o mestre pode revelar campos escolhidos e solicitar **Presença perturbadora**. Os pedidos e as revelações aparecem em **Mesa ao vivo**.

Ataques, rituais e testes executados na mesa vinculada usam os dados rolados pelo servidor. O gasto de PD e o resultado da ação são persistidos na mesma transação. Notas, ameaças e rolagens privadas ficam restritas ao mestre.

## Publicação e backup

O servidor usa SQLite em `.limiar/mesa.sqlite` e escuta apenas no próprio computador por padrão. Para uma publicação, configure `LIMIAR_BIND`, `LIMIAR_PORT`, `LIMIAR_DATA` persistente e `LIMIAR_PUBLIC_URL` com HTTPS. O proxy precisa encaminhar o upgrade WebSocket em `/live` e desativar o buffering de `/api/platform/events`. Mantenha uma instância Node por banco nesta arquitetura. Guarde `.env` e a pasta de dados fora da raiz pública.

`npm run backup` cria uma cópia SQLite consistente e verifica sua integridade. Para restaurar sem sobrescrever a base atual, copie a cópia para `mesa.sqlite` em outro diretório e inicie o Limiar com `LIMIAR_DATA` apontando para ele. O backup do banco deve receber o mesmo controle de acesso da base principal.

## Testes

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run perf
```

Para repetir a auditoria Lighthouse, disponibilize essa dependência em `.limiar/lighthouse-tools` ou instale-a no projeto e rode `npm run perf:lighthouse`. O script usa o Chromium Headless da pasta local de testes quando disponível. Para outro executável, configure `LIMIAR_CHROME_PATH`.
