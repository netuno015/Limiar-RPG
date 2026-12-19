# LIMIAR RPG — Contas e campanhas com mesa opcional

> Este relatório descreve a implementação Node com SQLite. A etapa posterior disponibiliza o [portal de autenticação e convites em React e Supabase](portal/README.md), com dados separados e novas instruções de publicação.

## Resultado e causa do incidente

A plataforma Node passou nos testes com o multiplayer desligado. O [endereço público atual](https://netuno015.github.io/Limiar-RPG/) pertence ao GitHub Pages. Ele carrega a interface local e ainda precisa de uma origem pública que execute a API. O cadastro, o login e a persistência entre dispositivos continuam pendentes nesse endereço.

O [diagnóstico inicial](RELATORIO-DISPONIBILIDADE.md) registrou HTTP 404 em `GET /api/platform/auth/me` e 405 em `POST /api/platform/auth/login`. O cliente antigo tratava respostas sem JSON como falha da mesa, inclusive no login. A versão anterior já corrigiu essa mensagem e distinguiu a página estática do servidor. A auditoria atual identificou quatro dependências adicionais.

- A entrada na conta abria eventos e enviava presença. A renovação do cookie dependia dessa presença.
- Abrir uma ficha consultava a conexão da mesa. Vincular a ficha passava a direcionar alterações e rolagens ao multiplayer.
- Criar uma campanha criava uma mesa. Vincular um agente gravava uma cópia para combate e editar a ficha sincronizava essa cópia.
- O processo principal carregava WebSocket, encontros, fila de eventos e temporizadores ao iniciar.

## Funcionamento após a correção

A autenticação recebe as rotas de conta diretamente. Cadastro, confirmação, recuperação, login, renovação e saída usam a base persistente. O navegador valida a sessão em `auth/me` e solicita renovação por `POST /api/platform/auth/renew` enquanto a página está visível. Continuam valendo a verificação de origem, a expiração absoluta, a revogação e os cookies HttpOnly, SameSite=Lax e Secure em produção. Nenhuma senha ou sessão de conta foi transferida para o armazenamento local.

A ficha da conta é a referência para leitura, edição e jogo individual. O vínculo com a campanha guarda o personagem e a campanha sem exigir ficha de combate. O servidor confere propriedade, participação, consentimento para edição e versão. As listas são atualizadas pela API ao navegar. As rolagens individuais da ficha ficam fora do histórico coletivo.

**Iniciar mesa** e **Entrar na mesa** carregam o cliente de tempo real e solicitam a mesa. O servidor prepara as cópias necessárias em transação, preservando as identificações e os históricos antigos. A versão do personagem evita ler anexos novamente a cada turno. A preparação também remove do encontro os participantes desvinculados durante o período sem multiplayer. As tabelas de referência antigas permanecem para preservar as chaves estrangeiras. Em uma base nova, o esquema de combate e a fila de eventos só são instalados ao solicitar o serviço.

O mestre inicia a sessão depois que a conexão responde. **Jogar com** abre a ficha para rolagens compartilhadas. Navegar para fora encerra o canal e cancela os temporizadores de reconexão do navegador. Voltar a uma ficha, restaurar uma sessão ou recarregar a aba da mesa não conecta automaticamente. O painel de falha permite tentar novamente ou voltar à campanha. A API devolve `503 TABLE_UNAVAILABLE` para solicitações multiplayer quando desativado. A prontidão continua dependendo do banco e da autenticação.

## Arquivos

| Área | Arquivos |
| --- | --- |
| API, contas e monitoramento | `server.cjs`, `contas.cjs`, `infraestrutura.cjs`, `monitor.cjs` |
| Campanhas, ameaças e persistência | `plataforma.cjs`, `bestiario.cjs`, `plataforma.sql` |
| Serviço opcional | `mesa-runtime.cjs`, `mesa.sql`, `package.json`, `pnpm-lock.yaml` |
| Interface e comunicação | `index.html`, `assent/api.js`, `assent/mesa.js`, `assent/function.js`, `assent/plataforma.js`, `assent/bestiario.js`, `assent/personalizacao.js` |
| Operação | `.env.example`, `render.yaml`, `README.md`, este relatório |
| Validação | `tests/infraestrutura.test.cjs`, `tests/plataforma.test.cjs`, `tests/ficha.test.cjs`, `tests/publico.cjs` |

## Validação

Foram aprovados **43 testes de servidor e regras e 15 testes de navegador**. A suíte inclui regressões com o multiplayer ligado. O roteiro abaixo usa a API Node com `multiplayer: false`, SQLite isolado e Chromium. A captura do link de e-mail foi local. O servidor criou e validou os tokens reais. O segundo dispositivo foi simulado por um contexto independente do Chromium.

| ID | Verificação | Resultado |
| --- | --- | --- |
| 01 | Abrir o site | A interface pública carrega em modo local. O teste completo de contas foi feito na origem Node de teste. |
| 02 | Criar conta | Cadastro e confirmação no navegador aprovados. |
| 03 | Entrar | Login com senha e cookie aprovado. |
| 04 | Recarregar | A sessão foi reconhecida após a recarga. |
| 05 | Criar personagem | A API salvou a ficha na conta. |
| 06 | Editar ficha vinculada | Atributo e Vida persistiram em leituras posteriores. |
| 07 | Criar campanha | Campanha criada sem mesa nem ficha de combate. |
| 08 | Participar da campanha | Segunda conta ingressou pelo convite. |
| 09 | Adicionar agente | Vínculo criado com identificador de ficha de mesa vazio. |
| 10 | Gerar convite | Link e QR gerados. A navegação pelo link funcionou. |
| 11 | Consultar como mestre | Ficha e anotações autorizadas acessíveis. |
| 12 | Consultar como outro jogador | HTTP 404 nas duas rotas privadas. Resumo público sem anotações privadas. |
| 13 | Gerenciar ameaça | Criação, edição e vínculo à campanha aprovados. |
| 14 | Rolar individualmente | Resultado exibido sem chamada de rolagem compartilhada. |
| 15 | Personalizar | Tema salvo e recuperado em outra sessão. |
| 16 | Iniciar mesa desligada | Aviso localizado. A nova tentativa repetiu a solicitação. A sessão de jogo permaneceu em preparação. |
| 17 | Voltar à campanha | Ficha acessível e aviso removido. |
| 18 | Acessar em outro dispositivo | Segundo contexto recuperou recursos, vínculo e personalização. |
| 19 | Sair | Requisição protegida devolveu HTTP 401. |
| 20 | Entrar novamente | Novo login recuperou os dados. |

O navegador não carregou `mesa.js`, abriu WebSocket ou solicitou presença, eventos, conexão ou combate antes de uma ação multiplayer. A inspeção do SQLite encontrou zero mesas e cópias das fichas, nenhuma fila instalada e nenhuma violação de chave estrangeira. Também passaram a recuperação de senha com revogação, a renovação de sessão sem presença, a partida sem a dependência WebSocket, a reabertura de uma campanha após alternar o multiplayer e a repetição segura de comandos após falha de rede.

Para reproduzir os testes, consulte o [README](README.md#testes).

## Publicação e pendências

1. Hospedar o site e `/api` na mesma origem HTTPS com Node 24 e uma única instância. Definir `NODE_ENV=production`, `LIMIAR_DATA` em armazenamento persistente e `LIMIAR_PUBLIC_URL` com a origem pública, ou usar a URL fornecida pelo Render. Manter cópias de segurança de `mesa.sqlite`, que também contém as contas.
2. Usar `LIMIAR_MULTIPLAYER=off` para iniciar sem mesa. O modelo do Render está configurado assim. O valor `on` habilita a mesa sob demanda e requer as dependências opcionais, WSS e eventos sem buffering. A saúde pode indicar `disabled`, `idle`, `ok` ou `degraded` para o multiplayer.
3. O [serviço gratuito do Render](https://render.com/docs/free) perde os arquivos locais em reinícios e implantações. O modelo com disco é pago e não foi ativado. Para manter custo zero, é necessário um ambiente com persistência adequada ou adaptar a camada de dados a um banco externo gratuito. A configuração atual usa o SQLite local.
4. A conta consultada no Resend não tinha domínio cadastrado. Para enviar confirmações e recuperação a jogadores, [verificar um domínio remetente](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain), configurar `LIMIAR_RESEND_KEY` e `LIMIAR_MAIL_FROM` como segredos da hospedagem e testar a entrega real.
5. Após validar a origem pública, executar `node tests/publico.cjs` e conferir o fluxo com duas contas. O parâmetro `--mesa` verifica também WSS. Só depois ativar o encaminhamento do Pages. O destino permanece vazio para evitar encaminhar jogadores a um servidor indisponível.
