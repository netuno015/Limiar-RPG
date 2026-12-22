# LIMIAR RPG · Perícias, inventário e rolagens

A atualização atende ao editor de fichas do [Limiar](https://netuno015.github.io/Limiar-RPG/?local=1). As alterações são de apresentação e estado do navegador. O servidor Node passou a servir o novo módulo estático. As fórmulas do RPG, o banco de dados e os endpoints da mesa foram preservados.

## Como usar

| Área | Controle | Comportamento |
| --- | --- | --- |
| Perícias | Setas de ordenação no cabeçalho | Escolha automática, alfabética, maior ou menor bônus, atributo, somente modificadas ou a opção anterior de maior treino. |
| Inventário | Nome ou seta do cartão | Abra e feche cada registro com clique, Enter ou Espaço. Os botões coletivos atuam sobre os itens que passam pelos filtros atuais. |
| Rolagens recentes | Engrenagem | Selecione limpeza desativada, 30 segundos ou 1 minuto. Começa desativada. |
| Rolagens recentes | Lixeira | Oculte as rolagens não fixadas do contexto atual. A seta de histórico continua abrindo o arquivo. |
| Resultado individual | Alfinete, seta, cópia e X | Fixe, repita, copie o resultado ou remova o cartão. O X também permite remover um cartão fixado. |

## Implementação

### Perícias

[O módulo de painéis](assent/ficha-paineis.js) recebe o cálculo existente de `motor.skill` uma vez por perícia exibida. O total já reúne treino, outros bônus, efeitos e penalidades. O critério de atividade usa as contribuições individuais. Assim, +5 e −5 na mesma perícia resultam em zero e ainda a identificam como modificada.

A ordem automática coloca as modificadas primeiro, ordenadas pelo total decrescente, inclusive valores negativos. Empates e perícias sem alterações seguem a ordem alfabética em português. A edição é confirmada ao sair do campo ou pressionar Enter. Ao avançar com Tab, o campo que recebeu foco é preservado. A graduação continua seguindo o treino.

### Inventário

Os cartões usam `details` e `summary` nativos, com os estilos de habilidades e transição de 180 ms. A apresentação respeita os temas e a preferência por menos movimento. O resumo de um consumível usa a quantidade restante. O detalhe mostra também a quantidade cadastrada e a carga unitária.

O estado aberto ou fechado é independente de `combat.equipment`. A expansão fica em `sessionStorage` por conta e ficha, inclusive após recarregar a mesma aba. Os itens novos começam recolhidos. Equipar uma arma registra o estado no mecanismo de equipamento já existente, sem criar bônus ou exigir que a arma esteja equipada para rolar.

### Rolagens

Cada resultado tem um identificador visual, o horário de criação e o perfil de origem. O prazo é calculado com o horário original. Só existe um temporizador para a próxima expiração. A página cancela o agendamento ao sair ou ficar oculta e recalcula os prazos ao voltar. As barras e o desaparecimento usam CSS. Ao desafixar um resultado vencido, ele sai imediatamente do painel.

Repetir uma perícia recalcula seus modificadores atuais. Repetir um ataque resolvido ou ritual reabre a confirmação, evitando gastos automáticos. Resultados antigos sem fórmula ou identificação da ação continuam consultáveis, mas não oferecem repetição automática.

A limpeza marca a exibição local como oculta e não chama a API da mesa. O histórico local mantém até 120 registros já ocultados por perfil, além dos visíveis e fixados, sujeito à capacidade do navegador. A lista recente mostra inicialmente 30 registros e inclui os fixados mesmo fora desse lote. Os demais podem ser carregados sob demanda.

### Persistência e limites

A ordenação e o temporizador são gravados em `localStorage` por identificador da conta reconhecida pelo editor. Sem autenticação no editor, inclusive no modo local do GitHub Pages, usa-se o perfil local daquele navegador. As preferências não são sincronizadas entre dispositivos. A limpeza não altera as rolagens dos outros perfis nem o histórico permanente da campanha no servidor.

## Verificação

**86 testes passaram, sem falhas.** Os [oito testes dos painéis](tests/paineis.test.cjs) complementam os testes de [ficha](tests/ficha.test.cjs), regras, infraestrutura, mesa, plataforma e portal.

| Verificação | Resultado |
| --- | --- |
| Digitar +5 em Outros, confirmar e retirar o bônus | Foco preservado durante a digitação, subida ao topo e retorno à ordem original |
| Treino, empates, valores negativos, fontes simultâneas e condição temporária | Totais sem duplicação e ordem atualizada ao remover o efeito |
| Todos os modos de organização, troca de usuário e recarga | Preferências independentes e persistentes |
| Abrir, recolher, filtrar e recarregar equipamentos no celular simulado | Detalhes acessíveis por teclado, carga e bônus preservados |
| Arma com dois danos e crítico | Dados e estado equipado preservados, repetição com confirmação |
| Relógio controlado em 29.999, 30.000, 59.999 e 60.000 ms | Expiração individual nos limites exatos, inclusive após recarga |
| Temporizador desativado, aba oculta e retorno | Resultados mantidos quando desativado e prazos atualizados ao voltar |
| Fixar, copiar, repetir, desafixar e limpar | Fixados protegidos, histórico consultável e outra conta intacta |

O ensaio local usou Node 24.22.3 e Chromium 149, com três amostras em cada largura. Não houve falhas HTTP nem transbordamento horizontal. A mediana de LCP foi de 224 ms em 1440 px e 208 ms em 390 px. O CLS máximo foi de 0,0005. São medições locais em navegador automatizado, sem simulação da latência da internet. O teste de cópia verificou o texto enviado à interface de área de transferência simulada.

Para reproduzir, use as dependências da raiz e do portal, com Chromium do Playwright instalado e a distribuição de `conta/` atualizada.

```sh
node --test tests/regras.test.cjs tests/mesa.test.cjs tests/plataforma.test.cjs tests/infraestrutura.test.cjs tests/ficha.test.cjs tests/paineis.test.cjs portal/tests/*.test.mjs
node tests/desempenho.cjs
```
