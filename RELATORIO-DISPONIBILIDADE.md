# LIMIAR RPG — Disponibilidade em 18/12/2026

**Incidente aberto.** A interface pública carrega. O login e a mesa precisam de uma instância Node pública, com dados persistentes e e-mail configurado. A configuração de implantação está no repositório. Sua presença na branch principal, por si só, não inicia o serviço.

## Diagnóstico confirmado

O deployment do repositório apontou para [netuno015.github.io/Limiar-RPG](https://netuno015.github.io/Limiar-RPG/). O navegador negociou TLS 1.3 e recebeu HTTP 200 para a página inicial. O [GitHub Pages serve arquivos estáticos](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Ele não executa `server.cjs` nem mantém o SQLite, o canal de eventos ou o WebSocket deste projeto.

Antes da correção, o Chromium registrou HTTP 404 com HTML em `GET /api/platform/auth/me`, HTTP 405 no envio de `POST /api/platform/auth/login` com dados fictícios e nenhum cookie de sessão. O mesmo GET sob `/Limiar-RPG/api/` retornou 404. A requisição para `/assent/retrato.jpg` também falhou. As sondas HTTP de `/health/ready`, `/api/platform/events` e `/live` receberam 404. A última sonda HTTP não comprova um handshake WebSocket.

O cliente convertia respostas sem JSON em “Servidor de mesa indisponível” e podia aceitar HTML com status 200 como sucesso. A página e a API eram solicitadas no mesmo domínio, sem indício de bloqueio por CORS ou falha de DNS e certificado no Pages. As chamadas de produção já eram relativas à origem. Mover o prefixo ou trocar uma porta no navegador não iniciaria o backend.

Os registros locais mostraram execução apenas em loopback e ausência do arquivo de ambiente. Havia links de dependências quebrados após a mudança de diretório. A reinstalação pelo lockfile corrigiu o ambiente de testes. Não havia logs de processo Node no Pages para auditar.

## Alterações

| Arquivos | O que mudou |
| --- | --- |
| `infraestrutura.cjs`, `server.cjs`, `render.yaml`, `.env.example` | Origem única, porta da hospedagem, validação, IP atrás de proxy, inicialização, volume, WSS e saúde. |
| `monitor.cjs`, `plataforma.cjs` | Métricas, logs sem URLs, e-mails ou credenciais, eventos autenticados, controle de conexões e sinal periódico de atividade. |
| `contas.cjs`, `plataforma.sql` | Migração aditiva, origem de confiança, expiração, renovação, códigos de sessão e detecção de erros no envio de e-mail. |
| `assent/mesa.js`, `assent/function.js`, `assent/plataforma.js`, `assent/plataforma.css` | Cliente HTTP, tratamento de falhas, indicadores, sincronização entre abas, nova tentativa com espera progressiva e variação aleatória, recuperação de estado e prevenção de duplicidade por chave. |
| `index.html`, `assent/publicacao.js` | Entrada no Pages com indicação de modo local e encaminhamento ativável após verificação da origem pública. |
| `package.json`, `.gitignore`, `README.md`, `tests/infraestrutura.test.cjs`, `tests/ficha.test.cjs`, `tests/publico.cjs` | Backup com o ambiente do servidor, proteção de arquivos, instalação, testes e verificação externa. |

## Operação e limites

- **Banco**. SQLite em modo WAL, uma instância, fotos e demais imagens na base. A verificação do banco local e o backup passaram. A migração foi exercitada em cópia isolada, sem erros de integridade ou de chaves estrangeiras. Não foi identificada uma base pública acessível.
- **Autenticação**. O cookie é HttpOnly, SameSite=Lax e Secure na origem pública. A presença com página ativa renova a sessão comum de um dia até o limite de sete dias. Com “Lembrar de mim”, são 30 dias renováveis até 90. Sessões pré-existentes preservam o vencimento. Na expiração, os dados abertos da conta são retirados da interface. As respostas de envio preservam a privacidade de contas cadastradas. O indicador de e-mail distingue configuração e último resultado da chamada ao provedor. Entrega na caixa de entrada requer teste real.
- **Mesa**. Campanhas usam HTTP e SSE em `/api/platform/events`. Mesas por link usam HTTP e WebSocket autenticado em `/live`. A interface só anuncia conexão após o evento de prontidão. A espera começa em cerca de 1 segundo, dobra até 16 segundos e depois fica limitada a 30 segundos. O tempo de cada requisição é adicional. As operações de recursos mantêm a fila do navegador. Edições comuns da ficha aguardam em memória enquanto a página estiver aberta. Diante de conflito, exporte a ficha antes de reabri-la.
- **Saúde**. `/health/live` informa se o processo responde. `/health/ready` retorna 503 se banco ou autenticação falham. `/health` detalha as dependências, a latência, os erros 5xx e as conexões. Um estado degradado da mesa ou do e-mail preserva o login de contas existentes. A saúde interna não mede o caminho de rede até os jogadores.

## Verificação dos 20 cenários

Os resultados públicos abaixo documentam o diagnóstico inicial. Ensaios locais usaram Node 24, SQLite, Chromium, conexões reais ao servidor de teste e captura local dos tokens de e-mail. Não houve envio a caixas de terceiros.

| ID | Ambiente publicado no Pages | Ensaio em ambiente isolado |
| --- | --- | --- |
| 01 | Página inicial 200 | Página e assets abriram |
| 02–03 | Sem API de contas | Cadastro e ativação por token único passaram. A entrega externa continua pendente |
| 04 | Login 405, sem cookie | Login, recuperação e invalidação passaram |
| 05–07 | Sem sessão pública para validar | Recarga e contextos independentes passaram. Faltam dispositivo físico e segunda rede |
| 08–11 | Bloqueados pela ausência do backend | Ficha, criação, convite, QR e segunda conta passaram |
| 12–15 | Eventos e rota de mesa indisponíveis | Sessão, dois clientes, combate, rolagem, Vida e PD passaram |
| 16–17 | Sem processo público para reconectar | Queda, repetição após perda de resposta, reinício e persistência passaram |
| 18 | Sem sessão pública | Logout, revogação e atualização em outra aba passaram |
| 19 | Origem estática sem rotas de API | Validação de HTTPS, porta, origem e rejeição de loopback em produção passaram |
| 20 | Sem contas públicas | Privacidade de fichas, edição, notas e rolagens passaram |

## Publicação e prevenção

Siga o [procedimento de publicação](README.md#publicação-e-backup). O Blueprint proposto usa Node 24, um serviço Starter e disco persistente de 1 GB em `/var/data`. O [disco do Render exige serviço pago](https://render.com/docs/disks). Confirme a despesa antes da ativação. Variáveis necessárias são `NODE_ENV`, `LIMIAR_DATA`, `PORT` ou `LIMIAR_PORT`, `LIMIAR_PUBLIC_URL` ou `RENDER_EXTERNAL_URL`. Ajuste `LIMIAR_BIND` e `LIMIAR_PROXY_HOPS` conforme a rede. Cadastro e recuperação exigem `LIMIAR_RESEND_KEY` e `LIMIAR_MAIL_FROM` com domínio autorizado. Os pares de OAuth são opcionais.

Antes de encaminhar o Pages, confirme o domínio, rode `node tests/publico.cjs` e valide as 20 etapas no endereço efetivo com duas contas e duas redes. A sonda verifica HTTPS, saúde, resposta de autenticação anônima, proteção de eventos e rejeição de WSS sem credenciais. Ela não cria contas. Mantenha alertas externos para latência, saúde degradada, erros 5xx, espaço em disco e envio de e-mail. Agende backups protegidos fora do volume, ensaie restauração e execute as duas suítes antes de cada publicação.
