# LIMIAR RPG · Redesign das bibliotecas

## Como usar

Na ficha, abra **Habilidades → Adicionar habilidade**. A busca reconhece palavras sem acento. No celular, use **Filtros** para escolher categoria, classe, trilha ou elemento, NEX máximo e requisitos atendidos. A estrela guarda uma opção para consultar depois. A prévia aparece antes de qualquer aquisição.

- **Habilidades** reúne os cartões da ficha por categoria, com contagem, estado, custo, origem dos efeitos e atalho de configuração. Use **Criar manualmente** para manter o fluxo de habilidades personalizadas.
- **Trilhas** abre o catálogo de trilha. Escolha uma trilha ou abra uma das habilidades para ver os marcos de 10%, 40%, 65% e 99% de NEX. O marco atual depende do NEX efetivo. Os requisitos e a aquisição de cada habilidade são indicados separadamente.
- **Origens** mostra 26 opções, com ícones próprios, treinamento, poder, custo e resumo narrativo. Selecione uma origem e use os outros dois seletores para comparar até três. O botão **Confirmar origem** aplica somente a origem principal. Sortear 2d20, consultar e comparar preservam a ficha até a confirmação.
- A recomendação indica uma afinidade temática com a classe escolhida. É possível usar qualquer origem e revisar os treinos repetidos antes de salvar. Na criação guiada, a recomendação passa a estar disponível depois da escolha da classe.

## Decisões de interface e dados

A ficha usa a tipografia local do projeto, com Inter na interface, Space Grotesk nos títulos e JetBrains Mono nos números. Os ícones são SVG embutidos. Cores, transparências, tamanho de texto e movimento seguem as preferências da interface. A grade usa quatro colunas a partir de 1350 px, três a partir de 1024 px, duas a partir de 621 px e uma em telas menores. Ao abrir detalhes, a grade cede espaço ao painel de leitura.

A biblioteca usa os 136 registros existentes. A prévia simula o aprendizado em uma cópia e compara os valores usando o motor da ficha. Na confirmação, o fluxo existente revalida requisitos, escolhas, limites e afinidade. Benefícios narrativos ou condicionais continuam descritos no cartão e dependem das condições da regra. As telas mantêm o tratamento de texto da ficha e os limites de entrada.

Favoritos da biblioteca e modo de visualização ficam neste navegador, separados por responsável e ficha. Favoritos de habilidades já adquiridas continuam no registro da própria ficha. Não houve migração de banco, mudança de permissões, novas dependências, serviços pagos ou alteração das regras de autenticação.

## Arquivos

| Arquivos | Mudança |
| --- | --- |
| `assent/biblioteca.js`, `assent/biblioteca.css` | Ícones, grade, filtros, prévia, estados, favoritos, linha de progressão e estilos responsivos. |
| `assent/ficha-editor.js`, `assent/ficha-editor.css` | Cartões da ficha, navegação por categoria, afinidade e integração com a biblioteca. |
| `assent/origens-ui.js`, `assent/origens.css` | Seleção, recomendações, comparação, sorteio, revisão e criação guiada. |
| `assent/function.js` | Ações de menu, trilhas, favoritos e identificação das preferências locais. |
| `index.html`, `server.cjs` | Carregamento e disponibilização dos arquivos da interface. |
| `portal/src/paths.ts`, `conta/index.html`, `conta/assets/portal.js` | Versão do editor no portal e arquivos gerados para o GitHub Pages. |
| `tests/biblioteca.test.cjs` | Cobertura de navegação, filtros, prévias, estados e responsividade. |
| `RELATORIO-REDESIGN.md` | Registro da entrega e da validação. |

## Verificação

- A verificação de tipos do portal e a compilação para GitHub Pages passaram.
- A suíte completa de `tests/*.test.cjs` e `portal/tests/*.test.mjs` passou com **169 testes**, sem falhas, cancelamentos ou testes ignorados. Inclui rotinas de ficha, combate, inventário, rituais, criação, salvamento, campanhas e autenticação.
- Os testes da biblioteca conferem a grade em larguras de 360 a 1440 px, texto ampliado, redução de movimento, teclado, filtros combinados, favoritos após recarga, simulação e aquisição, afinidade, quatro marcos da trilha e comparação sem duplicatas.
- Em Chromium com o servidor local, os dois novos arquivos retornaram HTTP 200 com os tipos esperados. A biblioteca mostrou 136 habilidades, incluindo 22 poderes paranormais, e as 26 origens. Na ficha de teste, a prévia de Sangue de Ferro mostrou a passagem de 13 para 15 PV máximos. A comparação exibiu Investigador, Militar e Policial.
- As verificações usaram dados de teste e telas simuladas. O trabalho não incluiu uma sessão em aparelhos físicos, acesso a contas reais ou uma auditoria de segurança independente.

## Problemas identificados e corrigidos

A descrição de habilidades manuais precisava continuar acessível separadamente do título do benefício. O ajuste foi validado no fluxo de criar, ativar e desativar. Em telas estreitas, os filtros ocupavam muito espaço e o contador quebrava com texto ampliado. Os filtros agora podem ser recolhidos. O teste de comparação foi ajustado para conferir diretamente o estado desabilitado da opção repetida no seletor.
