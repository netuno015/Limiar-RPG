# LIMIAR RPG — Parte 32

## Escolher ou trocar a origem

Na criação do agente, clique em **Escolher origem** na etapa Identidade. Também é possível abrir a biblioteca na etapa Perícias. Para uma ficha existente, clique na origem em Identidade ou abra **Habilidades → Biblioteca de origens**.

A busca aceita nomes de origens, perícias e poderes, inclusive sem acentos. **Comparar com** exibe duas origens. **Sortear 2d20** mostra os dados, a soma e a entrada correspondente. Por exemplo, 8 + 14 resulta em Investigador. O sorteio e a comparação não alteram a ficha até a confirmação.

O campo livre das fichas antigas permanece disponível. Um nome digitado não concede bônus automaticamente. Ao confirmar a troca, o LIMIAR remove as concessões vinculadas à origem anterior e recalcula os valores. As habilidades manuais e os treinos independentes são preservados. O histórico anterior à troca fica arquivado na ficha local para evitar que a ação de desfazer recupere modificadores antigos.

Cada origem mostra sua probabilidade no sorteio. As 400 combinações de dois d20 dão pesos diferentes a cada soma. Investigador, por exemplo, corresponde a 37 combinações, ou 9,25%.

Em fichas existentes, clique em **Ver mudanças** para conferir os treinos e os recursos que mudariam antes de confirmar. **Retirar origem** também mostra uma prévia, com a opção de voltar sem alterar a ficha.

## Treinamento

A origem concede duas perícias com treino de +5. Um treino concedido por duas fontes continua em +5. O treino manual mais alto prevalece e o campo Outros continua separado. Na criação de um Combatente com origem do catálogo, escolha Luta ou Pontaria e Fortitude ou Reflexos. O assistente separa as substituições das escolhas livres.

Um Ocultista Cultista Arrependido com INT 3 pode concluir a criação com dez perícias distintas. A origem concede Ocultismo e Religião. A classe concede Vontade e uma substituta para Ocultismo, além das seis livres. A seleção do poder paranormal usa os requisitos da biblioteca de habilidades. Para Amnésico, as duas escolhas do mestre podem ficar pendentes.

As escolhas de classe do Combatente continuam na ficha se a origem for retirada. Ao trocar de origem, uma substituição continua vinculada à mesma perícia de classe enquanto a repetição persistir. Se a origem passar a conceder um treino de livre escolha, o jogador pode manter a escolha ou transferi-la para outra perícia disponível. A prévia do Cultista inclui o poder selecionado e seu efeito nos recursos, inclusive ao retomar o rascunho.

## Usar os poderes

Em **Combate** ou **Habilidades**, clique no nome do poder para ver o benefício e as ações disponíveis. Em testes elegíveis, escolha rolar normalmente ou confirme a condição e o custo. **Teste de perícia** permite indicar o atributo efetivamente usado. Gastos e limites do poder são atualizados juntos, mesmo se a rolagem falhar.

- **Cena** — Faro para Pistas e Impostor renovam com Nova cena. Posição de Combate concede movimento extra apenas no primeiro turno. Novo turno não renova esses usos.
- **Sessão** — Vislumbres do Passado registra inclusive uma falha. Nova sessão renova a tentativa e encerra os pontos temporários restantes da origem.
- **Missão** — Magnum Opus registra a obra e quem a reconheceu. O bônus exige confirmação do contexto. O Crime Compensa guarda a procedência e a reserva para a missão seguinte, sem alterar a carga.
- **Equipamentos** — Cadastre o item ou a arma e reabra a origem. Ferramenta Favorita mostra a categoria reduzida de um item. Ferramenta de Trabalho exige ofício e confirmação do aval do mestre para a arma escolhida. A aprovação é declarada pelo jogador.
- **Ataques e defesa** — Mão Pesada considera o tipo corpo a corpo. Para Bellum exige arma de fogo. Patrulha soma 2 à Defesa. Eu Já Sabia aplica resistência ao dano mental identificado.
- **Recursos** — Calejado, Dedicação e Cicatrizes Psicológicas seguem os marcos de NEX. A convenção usada em 99% é a etapa 20. O limite extra de Dedicação não aumenta a DT. Um máximo de Vida personalizado continua tendo prioridade.

## Regras que dependem da mesa

O catálogo usa o guia v1.3 enviado. O esforço é debitado na unidade de pontos da ficha, PE ou PD. No painel do poder, **Sanidade e regras da mesa** permite acompanhar SAN separadamente e registrar a orientação do mestre. A nota de conversão é informativa. Nenhuma conversão automática entre SAN e PD é aplicada. A redução de SAN do Cultista atinge somente o valor inicial.

As curas calculam quanto o destinatário pode recuperar até o máximo informado. Refeições registram participantes e dois benefícios, que podem ser iguais. O grupo aplica efeitos em outras fichas, interpreta pistas e decide questões de terreno, crédito, cotas, patente e permissões narrativas.

## Código e testes

- [Catálogo, sorteio e limites](assent/origens.js)
- [Integração com a ficha](assent/origem-ficha.js)
- [Biblioteca e ações](assent/origens-ui.js)
- [Testes de regras, criação e navegador](tests/origens.test.cjs)
- [Testes do portal com conta simulada](portal/tests/browser.test.mjs)
