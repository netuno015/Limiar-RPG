# Dados e chat do Limiar RPG

Na [conta do Limiar](https://netuno015.github.io/Limiar-RPG/conta/), abra uma campanha e toque no D20 ao lado do smartphone. O mesmo botão acompanha a ficha aberta **pela campanha**. Dentro do mural, use **D20 · Dados e chat** na barra de ferramentas. O histórico da mesa online fica no Supabase. A ficha local continua com o histórico do navegador.

## Primeiro teste

1. Em **Chat**, confira o agente e os destinatários. Digite `3#d20+5` e envie.
2. Confira os três totais individuais. O cartão destaca o maior e identifica dados descartados com um risco.
3. Em **Rolar**, selecione **Perícia** e **Investigação**. Ajuste o bônus circunstancial, a penalidade e a DT se necessário. Os valores de treino e equipamentos vêm da ficha salva.
4. Abra **Detalhes** para conferir os modificadores. **Repetir** refaz o teste com novos dados e com a ficha atualizada. A repetição de uma resposta conta como uma rolagem independente.

## Comandos do chat

| Entrada | Resultado |
| --- | --- |
| `1d4`, `d20`, `1d100` | Um dado com o número de faces indicado. |
| `3#d20+5` | Três testes com +5 em cada um. |
| `3d8+5` | Soma os três dados e aplica +5 uma vez. |
| `2d10-2`, `2d6+1d8+5` | Combina modificadores e dados de diferentes tamanhos. |
| `2d20kh1`, `2d20kl1`, `4d6kh3` | Mantém o maior, o menor ou os três maiores do grupo. |
| `/r 2d6+4` ou `/roll 2d6+4` | Rola a expressão na visibilidade selecionada. |
| `/secret 4#d20+10` | Resultado para o autor e o mestre. |
| `/gm d20` | Resultado exclusivo do mestre. O jogador recebe confirmação do envio. |
| `/private 1d4` | Resultado exclusivo do autor, inclusive quando ele é jogador. |
| `/initiative` | Teste de Iniciativa da ficha. |
| `/attack`, `/attack Faca` | Usa a primeira arma disponível ou a arma indicada. Sem armas, usa Luta. |
| `/attack 3#d20+10` | Ataque por expressão manual. |
| `/damage 2d6+4 fogo` | Dano com tipo opcional. O formulário permite selecionar outros tipos ou informar um personalizado. |
| `/heal 2d8+2` | Rolagem de cura. |
| `/sanity` | Teste de sanidade. O padrão é Vontade. |
| `/repeat` | Repete sua última rolagem mantendo a visibilidade original. |
| `/help` | Abre a ajuda no próprio painel. |

Mensagens comuns são texto. O chat exibe os 40 registros recentes. A aba **Histórico** pagina as rolagens, com filtros de personagem, sessão, tipo e expressão. As estatísticas usam todos os resultados autorizados que correspondem ao filtro. A média natural inclui os dados descartados. O percentual de sucesso usa testes cuja DT é conhecida pelo leitor.

## Limpar o chat de dados

Na aba **Chat**, toque na lixeira no canto superior direito. **Limpar para mim** oculta as rolagens só na sua conta, inclusive em outros aparelhos. Para ocultar uma única rolagem, use **Ocultar** no cartão. O mestre vê **Remover** no mesmo lugar.

O mestre pode escolher todas as rolagens, a sessão atual ou até 40 rolagens por seleção. Use **Ver mais antigas** para incluir resultados anteriores. **Limpar para todos** aplica a escolha a toda a campanha, inclusive a quem estiver desconectado. A limpeza geral ou da sessão também oculta rolagens privadas no chat de seus destinatários, sem revelar o conteúdo ao mestre.

As rolagens que chegarem durante a confirmação, as mensagens e os pedidos de teste continuam no chat. A aba **Histórico**, as estatísticas e a função de repetir rolagens mantêm as permissões originais.

## Fichas e celular

- Nos testes da ficha, o servidor usa a versão salva, incluindo treino, outros modificadores, carga, condições, poderes e equipamentos. Por padrão, atributo zero usa o menor de dois D20. Uma perícia que exige treino não pode ser rolada como teste de ficha sem o treino necessário.
- Em uma ficha vinculada, use o ícone da perícia, do atributo ou as ações de ataque. Confira os ajustes antes de confirmar. **Rolar na campanha** em itens, habilidades, poderes e rituais abre o painel. Se o texto não indicar uma fórmula, revise e informe os dados adequados. Para gastar pontos em ações, use **Conjurar** ou o ataque completo na ficha. Uma rolagem livre ou uma repetição no chat não consome recursos.
- No terminal do smartphone da campanha, use `roll 2d6+3`. A confirmação ocorre no painel. Manifestações interativas permitem abrir um teste de sanidade.
- Em **Opções**, escolha entre Limiar (padrão), Sangue, Morte, Energia, Conhecimento e Medo. Ajuste a cor, o material, a superfície, as partículas, o movimento e o som. As preferências são locais. A animação representa até 12 dados simultaneamente. Todos os resultados continuam no cartão. O modo de movimento reduzido prevalece sobre a animação.

## Para o mestre

**Testes e efeitos.** Abra **Mestre**, escolha os agentes e a perícia, defina a DT e marque se é secreta. **Solicitar teste** envia uma notificação a cada dono. Cada agente responde uma vez em até 24 horas. A resposta começa visível ao autor e ao mestre. **Rolar pelos selecionados** executa todos os testes de uma vez. O controle de modificadores usa essa mesma seleção. Um novo ajuste para a mesma perícia substitui o anterior. Use zero para cancelá-lo. Um ajuste geral e um específico se somam.

**NPCs e cenas.** Selecione **Mestre ou NPC**, informe o nome da criatura e use uma expressão. Em **Rolar**, preencha o evento narrativo. Altere o nome da sessão em **Mestre** para separar os próximos registros. Nessa aba também ficam a margem de crítico, os resultados automáticos, o teste de sanidade, a ordem de aplicação das proteções e o arredondamento.

**Combate.** Use **Rolar iniciativas no chat** antes de iniciar. Os resultados preenchem os campos de iniciativa. Em um cartão de dano ou cura, selecione os alvos e confirme. O dono precisa ter autorizado a edição pelo mestre. O servidor verifica o vínculo, agrupa os danos por tipo, aplica as proteções e limita a cura aos PV máximos. O registro de alteração informa os PV anteriores e posteriores. O mesmo resultado só pode ser aplicado uma vez por alvo.

## Operação e testes

A função `campaign_dice` valida o usuário da sessão, a campanha e os vínculos. As tabelas de conteúdo são privadas. O canal `dice_events` usa políticas de acesso por usuário e entrega somente um aviso para consultar o servidor. Os destinatários são fixados no envio. Sair da campanha remove o acesso. Após falha de conexão, use **Reenviar com segurança** para reutilizar o identificador do envio.

Expressões livres aceitam até 200 caracteres, 16 termos, 100 dados no total, 2 a 1.000 faces e modificador de até 10.000 em módulo. Há um limite de 24 envios por conta a cada dez segundos em cada campanha, 20 agentes por rolagem em massa e 40 alvos por solicitação. A aleatoriedade vem de `pgcrypto` com descarte de amostras fora do intervalo uniforme.

Para validar sem usar contas reais, execute a partir da raiz, com as dependências e o Chromium do projeto instalados e o portal compilado.

```sh
node --test portal/tests/dice.test.mjs portal/tests/clearChat.test.mjs
node --test --test-name-pattern="Limpar chat de dados|Dados nativos|OS 2 · compra|jogadores investigam" portal/tests/browser.test.mjs
```
