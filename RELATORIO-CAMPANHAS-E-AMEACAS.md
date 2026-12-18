# LIMIAR RPG · Campanhas e ameaças

## Auditoria e correções

| Problema | Causa | Correção |
| --- | --- | --- |
| Acesso à campanha dependia do estado da página | O botão carregava o painel sem gravar a rota | Rotas de campanha e de abas aceitam abertura direta, recarga e navegação pelo histórico do navegador. |
| A ficha de terceiros podia ser liberada para jogadores | A opção antiga de compartilhamento servia como autorização ampla | Projeção pública explícita para terceiros. A ficha completa exige o proprietário ou o mestre de uma campanha ativa com vínculo válido. |
| Respostas da mesa e do histórico podiam carregar estatísticas privadas | Rotas de leitura, escrita e conflito usavam projeções diferentes | Recursos, fórmulas detalhadas, condições, anotações e dados de criaturas saem apenas nas projeções autorizadas. Links antigos continuam em mesas legadas e as mesas de conta usam a sessão autenticada. |
| O navegador podia reter dados de um vínculo encerrado | O cache permanecia ativo após desvinculação ou remoção | A API revoga primeiro o vínculo e as autorizações dependentes. A notificação ao vivo aciona a limpeza dos painéis e da conexão local. |
| Ameaças tinham campos reduzidos e limites herdados de agentes | O cadastro antigo guardava somente o NPC básico | Biblioteca privada com campos editáveis, validação própria, imagens e modelos reutilizáveis. |

## Campanhas e permissões

- A seleção de agentes lista os personagens da conta com avatar, classe, origem, nível, NEX e vínculo. Pesquisa, filtro e ordenação funcionam antes da confirmação. Criar um agente por esse fluxo retorna à seleção da campanha.
- Cards do mestre e do proprietário incluem recursos e condições. Outros jogadores visualizam a identificação pública e o aviso de ficha privada. O acesso numérico por URL segue as mesmas verificações.
- O proprietário pode conceder e revogar a edição do mestre por vínculo. Desvincular remove a autorização e preserva o personagem. Remover o participante também o retira do encontro. Cada personagem mantém um vínculo ativo por vez, com uma única fonte de atualização para seus recursos.
- Os eventos ao vivo carregam avisos de atualização. As consultas seguintes aplicam as permissões atuais do usuário. Imagens privadas e reveladas têm URLs distintas e respostas sem cache HTTP.

## Biblioteca, combate e cálculos

- O bestiário permite criar, pesquisar, filtrar, duplicar, favoritar, organizar por pasta, importar e exportar. O editor guarda rascunhos no navegador, permite recortar imagens e organiza a ficha em seções com prévia. O formulário aceita as seis categorias de tamanho, os cinco elementos e combinações híbridas.
- Vida, atributos, perícias, Defesa, deslocamento e sentidos são independentes do VD. A barra usa `100 × Vida atual / Vida máxima`. Dano consome Vida temporária antes de reduzir a Vida atual, com piso zero. Cura respeita o máximo. O deslocamento em quadrados divide os metros pela escala da campanha.
- O cálculo padrão soma os componentes de cada tipo, zera imunidades, desconta resistências aplicáveis e multiplica vulnerabilidades. A campanha escolhe a ordem e o arredondamento. Resistências descritivas com uma condição exigem confirmação. O mestre pode conferir o cálculo antes de confirmar o dano manual pelo painel da criatura.
- Os modelos ficam separados das instâncias no encontro. Cada instância tem Vida, iniciativa, condições, recursos, recargas, histórico e fase próprios. Efeitos de fase são derivados da fase atual. Curar a criatura mantém a fase já atingida. É possível configurar a ativação automática ou confirmar manualmente.
- A Presença perturbadora usa `NEX do agente ≥ limiar` para imunidade. O mestre recebe os resultados individuais. Cada jogador recebe somente o próprio pedido e pode aceitá-lo com seus efeitos ou recusá-lo. Resolução, atualização de recurso e registro acontecem juntos. Repetir a resposta devolve o resultado gravado.
- A revelação aceita apenas os campos públicos escolhidos pelo mestre. Estatísticas, notas, defesa, habilidades e proteções permanecem na ficha privada. A imagem revelada pode ser recolhida na mesa.

## Banco de dados e migração

`plataforma.sql` cria relacionamentos para modelos, vínculos, autorizações, históricos de Vida, imagens de instâncias, revelações e solicitações de Presença. A migração copia os cadastros anteriores para a biblioteca do proprietário da campanha e conserva o ID, o vínculo e as proteções conhecidas. Uma tabela de controle evita reimportação. O histórico anterior de encontros permanece registrado.

A biblioteca devolve resumos, consulta apenas a existência de uma imagem para montar as listagens e carrega as imagens por URLs autorizadas. O navegador prepara miniaturas e mantém a transparência no WebP exportado pela edição de imagens. Cada revisão do modelo guarda uma única cópia das imagens que suas criaturas usam no encontro. Atualizações de modelos e encontros verificam a versão para impedir sobrescrita silenciosa.

| Arquivos | Alterações |
| --- | --- |
| `assent/ameacas.js`, `bestiario.cjs` | Motor de ameaças, biblioteca, proteção de imagens, migração, revelações e testes de Presença. |
| `assent/bestiario.js`, `assent/bestiario.css` | Catálogos, editor por seções, ficha responsiva e ferramentas de encontro. |
| `plataforma.cjs`, `plataforma.sql`, `server.cjs`, `encontros.cjs` | Autorização por registro, acesso às rotas, relacionamentos, transações e instâncias. |
| `assent/plataforma.js`, `assent/function.js`, `assent/ficha-editor.js`, `assent/mecanicas.js`, `index.html` | Navegação, cards, integração com ficha e mesa, componentes compartilhados e catálogo de dano. |
| `tests/regras.test.cjs`, `tests/plataforma.test.cjs`, `tests/ficha.test.cjs` | Casos matemáticos, de privacidade, de campanha e de navegação móvel. |

## Validação

- Os testes de permissões confirmaram a leitura pelo proprietário e pelo mestre de um vínculo válido. Contas de terceiros, inclusive mestres de outra campanha, receberam acesso negado às fichas privadas. A revogação do vínculo interrompeu o acesso existente. A revelação compartilhou a imagem e a descrição explicitamente selecionadas, e o endereço da imagem privada permaneceu restrito ao mestre.
- Os testes de regras e integração cobriram Vida de 5.000, dano e cura fora da faixa atual, imunidade, resistência, vulnerabilidade, mudança de fase, três instâncias simultâneas e imunidade de Presença quando o NEX é igual ao limiar. A repetição de uma resposta de Presença devolveu o resultado registrado sem aplicar dano outra vez.
- O fluxo no Chromium confirmou abertura e recarga da rota da campanha, escolha de agente e edição de ameaça em tela estreita. O caso móvel incluiu imagem, tamanho Colossal, VD 500, perícia +30, persistência, duplicação e desfazer.
- A cópia anterior à migração passou em `PRAGMA integrity_check` e ficou em `.limiar/backups/limiar-2026-12-18T05-50-51-745Z.sqlite`. O banco local abriu com integridade `ok` e zero violações de chaves estrangeiras. Como ele ainda estava vazio, um banco de ensaio com ameaças antigas validou a preservação de identificadores, vínculo, Vida, iniciativa, proteções e estado arquivado em duas aberturas sucessivas.
- A verificação após reiniciar o processo local confirmou respostas HTTP 200 para a saúde do serviço, a lista de campanhas, a rota interna de ameaças e seu código de interface.
- A medição local da ficha inicial em Chromium, com três amostras por largura, registrou LCP de 212 a 232 ms em 1440 px e de 192 a 204 ms em 390 px. As amostras ficaram sem rolagem horizontal e sem falhas HTTP de recursos. A medição caracteriza a abertura local da ficha inicial.

## Decisões e limitações

- O painel de edição autorizada do mestre oferece descrição e anotações. A API aplica a mesma autorização de edição por registro, e o proprietário tem o editor completo da ficha, incluindo o inventário.
- Condições textuais e efeitos narrativos requerem decisão da mesa. Tipos personalizados funcionam no bestiário e no cálculo de dano das criaturas. Armas e rituais dos agentes continuam usando o catálogo compartilhado já existente.
- O modo local guarda os modelos no navegador. Campanhas sincronizadas, revelações, imagens com acesso restrito e Presença por jogador usam contas no servidor. Imagens são aceitas até 10 MB no seletor, com compressão e limite de tamanho do documento no servidor.
