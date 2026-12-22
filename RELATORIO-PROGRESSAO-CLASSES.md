# LIMIAR RPG · Guia de progressão de classes

## Como usar

Na [ficha completa](https://netuno015.github.io/Limiar-RPG/?local=1), abra **Regras de Classe** acima de **Rolagens recentes**. No celular, o cartão fica na aba **Ações**. A janela abre na classe do personagem e posiciona a tabela no marco atual. As setas do teclado alternam as abas. Use Esc para fechar.

- **Comparar classes** exibe os três conjuntos de habilidades por NEX. A pesquisa aceita termos sem acento. Para voltar, use o mesmo botão ou selecione uma classe.
- **Pendentes** mostra os marcos que ainda exigem uma decisão. Abra a linha, descreva a escolha e use **Salvar escolha**. **Limpar** afeta apenas aquele registro.
- O resumo mostra o maior benefício de cada série, os marcos disponíveis sobre o total e a contagem das escolhas. Em telas pequenas, toque em **Resumo** para expandir.
- Ao subir vários níveis, a janela de evolução reúne todos os marcos cruzados. **Configurar benefícios** abre a primeira escolha nova pendente. **Fazer depois** mantém as pendências.

## Regras e decisões

[O módulo de classes](assent/classes.js) usa os 20 níveis da [progressão padrão](assent/progressao.js) e os benefícios do pedido. A [interface](assent/guia.js), os avisos e o servidor usam o mesmo catálogo. O nível da tabela é a referência padrão. Em campanhas personalizadas, a disponibilidade acompanha o NEX efetivo da ficha, com os ajustes existentes.

| Classe | Marcos exclusivos |
| --- | --- |
| Combatente | Ataque especial em 5%, 25%, 55% e 85%, de 2 PE com +5 até 5 PE com +20 |
| Especialista | Eclético em 5% e Perito nos quatro marcos, de +1d6 a +1d12. Engenhosidade em 40% e 75% |
| Ocultista | Acesso do 1º ao 4º círculo nos mesmos quatro marcos |

As três classes têm 17 escolhas até 99% de NEX. São quatro habilidades de trilha, seis poderes, quatro aumentos de atributo, dois graus de treinamento e uma versatilidade. As duas escolhas de 50% têm registros independentes.

Entre dois marcos, o guia destaca o último alcançado. Abaixo de 5% indica o primeiro como próximo. A partir de 99% indica o último marco. Efeitos temporários atualizam a consulta sem gerar outro aviso de evolução. Uma classe personalizada pode consultar as três tabelas, sem registrar decisões em uma classe diferente.

O texto registra a decisão do jogador. O jogador aplica mudanças de atributos, perícias e habilidades nos editores da ficha. Isso preserva os ajustes manuais existentes e evita repetir efeitos. A tabela mantém PE e a campanha mantém a unidade mecânica configurada, PE ou PD.

## Persistência e segurança

- A consulta funciona com os arquivos locais, mesmo sem a mesa. No GitHub Pages, a ficha completa usa o armazenamento do navegador. A implementação Node também guarda as escolhas no JSON da ficha. O portal React de contas e o banco Supabase não foram alterados.
- Cada escolha em `classChoices` é identificada por classe, NEX e tipo. Ao reduzir o nível, escolhas acima do NEX deixam de contar e reaparecem quando o marco volta a ser alcançado. Personagens antigos começam sem registros no guia. Benefícios personalizados permanecem separados. Uma atualização de cliente antigo que omita o campo mantém os registros já gravados no servidor.
- O catálogo permite até 51 chaves diferentes por ficha e 160 caracteres por decisão. A importação local descarta entradas inválidas. A [API Node](plataforma.cjs) rejeita chaves, tipos ou textos inválidos e mantém as verificações de propriedade, permissão de edição e versão da ficha. A disponibilidade e os custos são recalculados pelas regras.
- O guia exibe o conteúdo do jogador como texto. Registros não executam ações, não modificam recursos e não concedem privilégios. A troca de ficha ou de conta fecha o guia e descarta rascunhos. Se o navegador recusar a gravação, a interface avisa e permite tentar novamente.
- As escolhas fazem parte da ficha exportada ou compartilhada. Evite registrar dados sensíveis. No modo local, exporte um JSON para ter uma cópia antes de limpar o navegador ou trocar de dispositivo.

## Validação

**99 testes aprovados**, sem falhas ou testes ignorados, com Node 24.22.3 e Chromium 149. A suíte inclui ficha, servidor, mesa, portal e os seguintes cenários do guia.

| Verificação | Resultado observado |
| --- | --- |
| [Regras](tests/classes.test.cjs) | Três tabelas completas, custos corretos, melhoria máxima única, dois benefícios aos 50% e última trilha aos 99% |
| [Navegador sem rede](tests/guia.test.cjs) | Abertura na classe e no marco corretos, filtros, comparação, teclado, texto literal, redução, recarga, restauração e repetição de gravação após erro |
| Progressão personalizada | NEX 57% mostra o 3º círculo e próximo marco em 60%. Subida sem cruzar novo marco preserva PE |
| [Servidor local](tests/plataforma.test.cjs) | Arquivos acessíveis sem mesa, leitura após gravação, preservação com cliente antigo, rejeição de dados inválidos, versão desatualizada e edição por outra conta |
| Telas pequenas | Registro em 360 × 740 e resumo em 720 × 340. Inspeção visual adicional em 320 × 570 e 375 × 760 |

O ensaio de desempenho local fez três carregamentos em cada largura. A mediana de LCP foi de 288 ms em 1440 px e 232 ms em 390 px. O CLS máximo foi 0,0005. Não houve falhas HTTP nem excesso de largura. As medidas refletem o ambiente local. Os testes de tela usaram janelas de navegador automatizado. A validação de segurança abrange os casos descritos e não certifica ausência de vulnerabilidades.

Para reproduzir com as dependências da raiz e do portal e o Chromium do Playwright instalados, execute os comandos na raiz do projeto.

```sh
node --test tests/*.test.cjs portal/tests/*.test.mjs
node tests/desempenho.cjs
```
