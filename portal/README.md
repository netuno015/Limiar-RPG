# LIMIAR RPG · Portal de contas e campanhas

O [portal React](https://netuno015.github.io/Limiar-RPG/conta/) usa Supabase Auth, a API do PostgREST e PostgreSQL com RLS. O editor local permanece no [endereço original](https://netuno015.github.io/Limiar-RPG/). As contas e os registros do portal são independentes dos dados locais e da versão Node com SQLite. O portal permite criar fichas básicas com nome e anotações e vinculá-las à campanha. Não há migração automática de senhas, fichas completas ou campanhas antigas.

## Fluxo

```mermaid
flowchart TD
    A["/convite/:codigo"] --> B{"Sessão verificada?"}
    B -->|Não| C["/login?redirect=/convite/:codigo"]
    C --> D["Supabase Auth · senha ou cadastro com confirmação PKCE"]
    D --> E["getUser e retorno ao destino interno"]
    E --> B
    B -->|Sim| F["preview_invite · nome, descrição e mestre"]
    F --> G["Aceitar Convite"]
    G --> H["accept_invite · bloqueio da linha e nova validação"]
    H --> I{"Código vigente?"}
    I -->|Não| J["Aviso de link indisponível"]
    I -->|Sim| K["Inserir jogador ou manter membro atual"]
    K --> L["/campanhas/:id"]
    L --> M["Mestre pode regenerar convite ou remover jogador"]
```

## Arquivos

| Responsabilidade | Implementação |
| --- | --- |
| Tabelas, políticas e funções | [Migração SQL](../supabase/migrations/202612180001_portal.sql) |
| Tipos, cliente e operações | [database.ts](src/database.ts), [supabase.ts](src/supabase.ts), [api.ts](src/api.ts) |
| Rotas, autenticação e retorno seguro | [main.tsx](src/main.tsx), [auth.tsx](src/auth.tsx), [paths.ts](src/paths.ts) |
| Convites e gestão de participantes | [Invitation.tsx](src/Invitation.tsx), [Campaigns.tsx](src/Campaigns.tsx) |
| Fichas protegidas e carregamento | [Sheets.tsx](src/Sheets.tsx), [useResource.tsx](src/useResource.tsx) |
| Publicação | [pages.config.mjs](pages.config.mjs), [404.html](../404.html), [distribuição](../conta/index.html) |
| Testes | [PostgreSQL](tests/security.test.mjs), [Chromium](tests/browser.test.mjs) |

## Segurança e modelo de dados

- `auth.users` guarda as identidades. Uma função de gatilho copia apenas o identificador e o nome de exibição para `public.users`. O usuário nunca define a função de mestre nos metadados.
- `campaigns` guarda o mestre, nome, descrição pública, um UUID aleatório único como convite e seu vencimento em sete dias. A API não concede leitura direta das colunas do convite ao cliente. O mestre usa `get_invite` e `regenerate_invite`.
- `campaign_members` tem chave primária composta, papel `gm` ou `player`, ficha opcional e data de entrada. A criação da campanha e a vinculação do mestre são atômicas. Só pode haver um mestre por campanha.
- `characters` permite leitura e edição pelo proprietário. O mestre pode consultar uma ficha vinculada, incluindo anotações. A chave estrangeira composta impede associar personagens de outra conta. `link_character` aceita um identificador ou `null` para desvincular.
- `preview_invite` e `accept_invite` exigem autenticação. O aceite usa `FOR UPDATE` e `ON CONFLICT DO NOTHING`. A rotação invalida o código anterior, e `remove_member` também troca o código para impedir reentrada pelo mesmo link. Uma sessão já autenticada continua sujeita às políticas de acesso.
- O schema `limiar_private` contém as funções privilegiadas com `search_path` fixo e validação do autor. Mantenha-o fora de **Exposed schemas**. As funções públicas usam os privilégios do chamador. Consulte [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e [funções do banco](https://supabase.com/docs/guides/database/functions).
- O SDK persiste e renova a sessão no navegador. O guard confirma a identidade com `getUser()` e restringe o retorno a rotas internas reconhecidas. O cadastro preserva o destino no mesmo navegador por uma hora. Não compartilhe links em canais públicos. A rota de convite contém um código que qualquer destinatário autenticado pode aceitar enquanto válido.
- A aplicação web usa apenas [chave publicável](https://supabase.com/docs/guides/api/api-keys). O portal e a ficha local no Pages compartilham a origem `netuno015.github.io`. Para produção, prefira uma origem exclusiva para o portal e restrinja scripts de terceiros.

## Configuração

1. O projeto LIMIAR RPG em São Paulo recebeu a migração. Em outro projeto vazio, execute o SQL uma vez com o proprietário da base. Preserve as tabelas do Auth e habilite o provedor de e-mail com confirmação obrigatória.
2. Em [URL Configuration](https://supabase.com/dashboard/project/yhiacxkmkpzrvqrwxufl/auth/url-configuration), configure a Site URL como `https://netuno015.github.io/Limiar-RPG/conta/` e autorize o retorno exato `https://netuno015.github.io/Limiar-RPG/conta/auth/callback`. O [fluxo PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) exige abrir o link no navegador que iniciou o cadastro.
3. Configure [SMTP](https://supabase.com/dashboard/project/yhiacxkmkpzrvqrwxufl/auth/smtp) com um remetente autorizado. [O serviço padrão do Supabase limita o envio à equipe do projeto](https://supabase.com/docs/guides/auth/auth-smtp). A conta do Resend consultada não tinha domínio verificado. Não coloque a senha SMTP, a chave do Resend ou a chave secreta do Supabase no frontend.
4. Para desenvolvimento local, copie `portal/.env.example` para `portal/.env.local`. Preencha a URL e a chave publicável de desenvolvimento. Autorize `http://localhost:5173/auth/callback` somente no projeto de desenvolvimento. Na pasta `portal`, rode `pnpm install --frozen-lockfile` e `pnpm dev`. Em hospedagem própria, use `pnpm run build` e encaminhe os caminhos da SPA para `dist/index.html`.
5. Para o Pages, rode `pnpm run pages` na pasta `portal`. O build usa o arquivo de configuração público e atualiza `conta/`. O documento `404.html` restaura rotas profundas na raiz do portal antes do React Router. Publique o código e o build juntos.

## Verificações

Com dependências instaladas na raiz e em `portal`, instale o Chromium do Playwright. Na pasta `portal` execute `pnpm run pages` e `pnpm test`. Os testes do navegador usam a distribuição compilada com respostas do Auth e do PostgREST controladas localmente. Os testes de RLS executam a migração real em PostgreSQL via PGlite, simulando somente os papéis e a identidade fornecidos pelo Supabase.

Também foi executada uma transação temporária no Supabase hospedado para verificar a criação da campanha, a prévia, o aceite repetido, a rotação e a remoção. O teste terminou com `ROLLBACK`. As leituras anônimas de campanhas e fichas retornaram HTTP 401. O teste de entrega de e-mail e de login com contas reais depende do remetente e da configuração de retorno.
