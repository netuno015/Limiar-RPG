# LIMIAR RPG · Portal de contas e campanhas

O [portal React](https://netuno015.github.io/Limiar-RPG/conta/) usa Supabase Auth, PostgREST e PostgreSQL com RLS. O [editor local](https://netuno015.github.io/Limiar-RPG/?local=1) e a versão Node com SQLite mantêm seus próprios registros. A conta usa o mesmo criador de cinco etapas e o mesmo motor do editor, com gravação no Supabase e verificação da versão ao salvar.

## Importar e excluir fichas

Entre na conta pelo mesmo navegador, perfil e endereço do site onde criou as fichas locais. O portal oferece a transferência ao detectar fichas novas. Marque as desejadas ou escolha **Transferir todas**. Também é possível usar **Agentes → Importar fichas locais** a qualquer momento. A ficha de exemplo, credenciais, sessões e vínculos locais com mesas ficam fora da importação.

Cada transferência lê novamente a ficha gravada e compara os dados. Um identificador estável por conta e ficha impede duplicação, inclusive ao usar o seletor de campanha. Se as versões divergirem, o portal conserva ambas. Para remover o original, escolha **Remover cópia local** e confirme. A remoção exige versões idênticas e uma ficha local sem sessão de mesa. Se o limite de 1.600.000 bytes do banco for excedido, o original permanece no aparelho. Faça um backup antes de reduzir imagens.

Em **Agentes → ••• → Excluir agente**, confira o nome e escolha **Excluir permanentemente**. Essa ação afeta apenas a versão que estiver usando. A exclusão na conta desfaz os vínculos da ficha com as campanhas e mantém a participação do jogador. O banco exige a identidade do dono e o portal confere se a versão continua atual.

## Agentes e campanhas

Em **Campanhas → Agentes**, o mestre pode exibir PV, PE, SAN e DT no modelo **Tradicional** ou PV, PD e DT no **Alternativo**. PE e PD representam a mesma reserva de esforço ou determinação da ficha. A DT considera a Presença final, o limite por turno e os efeitos ativos. A SAN inclui a classe, a origem, o NEX e as perdas registradas. Um traço indica um valor indisponível.

**Modelo da campanha** grava a preferência no banco e aplica a escolha a todos. Para abrir exceções, altere **Modelo deste agente** no cartão. **Usar modelo da campanha** remove a exceção. A troca não modifica a ficha.

**Abrir ficha** permite ao mestre consultar a ficha aprovada e suas anotações públicas. Na aba **Descrição** da ficha online, use **Anotações públicas** para informações que todos os mestres das campanhas vinculadas possam ler. As anotações pessoais continuam privadas por padrão. O dono pode compartilhar essas anotações e autorizar ou revogar a edição de forma independente no cartão da campanha. Com permissão, o mestre entra em **Editar ficha** e as alterações afetam a ficha original. Se outra janela tiver salvo primeiro, o portal avisa do conflito.

Em **Campanhas → Combate**, o mestre marca os agentes, informa as iniciativas e inicia a luta. Empates seguem a ordem da lista. **Resetar turnos** exige confirmação e retorna à rodada 1, na primeira posição. Zera o gasto por turno e reinicia os controles de resistência, ataque extra e surto. Preserva saldos, iniciativa, condições e usos por cena. Se um participante sair, encerre o combate e inicie outro com a lista atual.

O [painel do mestre](../supabase/migrations/20261228185609_painel_agentes_mestre.sql) consulta somente a campanha selecionada e valida o mestre no banco. A tabela de avisos do Realtime contém apenas identificadores e uma revisão. Se a conexão ao canal cair, a aba visível tenta atualizar os cartões a cada 12 segundos. Ao recuperar a conexão, o portal confere os valores novamente.

Após entrar, abra **Agentes → Novo agente** ou use **Campanhas → Adicionar agente → Criar novo agente**. A criação pela campanha volta à etapa de confirmação. A ficha só fica visível para o mestre depois de aprovado o vínculo. Desvincular ou excluir a campanha mantém a ficha do dono. Para retomar uma criação, abra novamente **Novo agente** ou **Nova campanha**. Cada conta tem um rascunho de cada tipo. Espere a confirmação de salvamento antes de fechar o navegador.

O assistente de campanha aceita PNG, JPG e WebP de até 8 MB por entrada. O navegador reduz as imagens para até 1920 × 1080, converte para WebP e armazena as versões otimizadas junto às configurações privadas do Supabase. Não há URLs públicas de imagens da campanha. A descrição usa marcação limitada e renderização React. No seletor, a quantidade de vagas inclui pedidos pendentes. Nível e NEX iniciais são orientações. O NEX máximo é validado ao solicitar e aprovar. Regras livres são avaliadas pelo mestre. O rótulo PE ou PD acompanha a campanha, preservando o rótulo próprio da ficha já existente.

**Minhas campanhas** mostra as mesas em que você é mestre ou tem uma ficha aprovada. **Favoritas** e **Arquivadas** são preferências individuais. A aba **Jogadores** recebe pedidos de entrada. **Agentes** permite aprovar ou remover vínculos. As ameaças são registros privados do mestre com nome, descrição e estatísticas em texto livre. Diário e anotações são publicados pelo mestre para o grupo.

## Fluxo

```mermaid
flowchart TD
    N["Login sem convite"] --> O["/agentes"]
    O --> P["Criador e ficha completa"]
    O --> Q["Campanhas e criação guiada"]
    Q --> R["Escolher ou criar agente"]
    R --> S["Confirmar vínculo"]
    S --> T{"Aprovação manual?"}
    T -->|Sim| U["Mestre avalia o pedido"]
    U -->|Aprovado| V["Vínculo ativo"]
    T -->|Não| V
    A["/convite/:codigo"] --> B{"Sessão verificada?"}
    B -->|Não| C["/login?redirect=/convite/:codigo"]
    C --> D["Supabase Auth · senha ou confirmação de e-mail"]
    D --> E["getUser e retorno ao destino interno"]
    E --> B
    B -->|Sim| F["preview_invite · nome, descrição e mestre"]
    F --> G["Aceitar Convite"]
    G --> H["accept_invite · bloqueio da linha e nova validação"]
    H --> I{"Código vigente?"}
    I -->|Não| J["Aviso de link indisponível"]
    I -->|Sim| K["Manter membro atual ou validar limite e aprovação de entrada"]
    K -->|Aprovação manual| W["Pedido sem acesso à campanha"]
    W -->|Mestre aprova| L
    K --> L["/campanhas/:id"]
    L --> M["Mestre pode regenerar convite ou remover jogador"]
```

## Arquivos

| Responsabilidade | Implementação |
| --- | --- |
| Tabelas, políticas e funções em ordem de aplicação | [Todas as migrações em ordem pelo nome do arquivo](../supabase/migrations/), incluindo [transferências e exclusão](../supabase/migrations/20261228183342_transferir_excluir_agentes.sql) |
| Tipos, cliente e operações | [database.ts](src/database.ts), [supabase.ts](src/supabase.ts), [api.ts](src/api.ts) |
| Rotas, autenticação e retorno seguro | [main.tsx](src/main.tsx), [auth.tsx](src/auth.tsx), [paths.ts](src/paths.ts), [urls.ts](src/urls.ts), [return.ts](src/return.ts) |
| Convites e gestão de participantes | [Invitation.tsx](src/Invitation.tsx), [Campaigns.tsx](src/Campaigns.tsx) |
| Fichas, campanhas e carregamento | [Sheets.tsx](src/Sheets.tsx), [Editor.tsx](src/Editor.tsx), [CampaignWizard.tsx](src/CampaignWizard.tsx), [useResource.tsx](src/useResource.tsx) |
| Publicação | [pages.config.mjs](pages.config.mjs), [404.html](../404.html), [distribuição](../conta/index.html) |
| Testes | [PostgreSQL](tests/security.test.mjs), [Chromium](tests/browser.test.mjs) |

## Segurança e modelo de dados

- `auth.users` guarda as identidades. Uma função de gatilho copia apenas o identificador e o nome de exibição para `public.users`. O usuário nunca define a função de mestre nos metadados.
- `campaigns` guarda o mestre, nome, descrição pública, um UUID aleatório único como convite e seu vencimento em sete dias. A API não concede leitura direta das colunas do convite ao cliente. O mestre usa `get_invite` e `regenerate_invite`.
- `campaign_members` tem chave primária composta, papel `gm` ou `player`, ficha opcional e data de entrada. A criação da campanha e a vinculação do mestre são atômicas. Só pode haver um mestre por campanha.
- `campaign_agents` guarda os vínculos, com chaves estrangeiras compostas para o membro e o dono. A chave primária impede duplicação por campanha. `campaign_members.character_id` segue o primeiro vínculo aprovado para compatibilidade. `campaign_overview` entrega resumos e `campaign_action` confere o papel, os limites e a propriedade sob bloqueio da campanha.
- O acesso direto a `characters` é do dono. A [migração de fichas e turnos](../supabase/migrations/20261229005910_campanha_fichas_turnos.sql) usa `campaign_play` para validar a conta, a campanha, o vínculo aprovado e a autorização do proprietário a cada operação. Excluir a ficha permanece exclusivo do proprietário. Desvincular a ficha revoga as permissões daquele vínculo. O Realtime envia avisos individuais de atualização sem o conteúdo da ficha.
- Os rascunhos têm RLS por proprietário. Convites pendentes, preferências e ameaças no schema privado são acessados por funções. Essas três tabelas usam RLS sem políticas de acesso direto por intenção. O [aviso informativo do analisador](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) corresponde a esse bloqueio.
- `preview_invite` e `accept_invite` exigem autenticação. O aceite usa `FOR UPDATE` e `ON CONFLICT DO NOTHING`. A rotação invalida o código anterior, e `remove_member` também troca o código para impedir reentrada pelo mesmo link. Uma sessão já autenticada continua sujeita às políticas de acesso.
- O schema `limiar_private` contém as funções privilegiadas com `search_path` fixo e validação do autor. Mantenha-o fora de **Exposed schemas**. As funções públicas usam os privilégios do chamador. Consulte [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e [funções do banco](https://supabase.com/docs/guides/database/functions).
- O SDK persiste e renova a sessão no navegador. O guard confirma a identidade com `getUser()` e restringe o retorno a rotas internas reconhecidas. O cadastro preserva o destino no mesmo navegador por uma hora. Não compartilhe links em canais públicos. A rota de convite contém um código que qualquer destinatário autenticado pode aceitar enquanto válido.
- A aplicação web usa apenas [chave publicável](https://supabase.com/docs/guides/api/api-keys). O portal e a ficha local no Pages compartilham a origem `netuno015.github.io`. Para produção, prefira uma origem exclusiva para o portal e restrinja scripts de terceiros.

## Configuração de produção

Para uma instalação nova, aplique os arquivos de [migração](../supabase/migrations) em ordem de versão. No projeto hospedado, confira o histórico antes de atualizar. Instale as funções de banco antes de publicar o portal correspondente.

### Supabase Auth

No projeto LIMIAR RPG em São Paulo, a atualização inicial dos vínculos está registrada como `20261222223728_portal_agentes_campanhas`. Evite reaplicar o SQL. O [Supabase usa uma URL de retorno padrão](https://supabase.com/docs/guides/auth/redirect-urls) quando o endereço solicitado não está autorizado. Publicar o React não altera esses campos.

1. Em [Authentication → URL Configuration](https://supabase.com/dashboard/project/yhiacxkmkpzrvqrwxufl/auth/url-configuration), salve os valores abaixo. Adicione os três retornos em entradas separadas. Remova entradas de desenvolvimento e curingas amplos do projeto de produção.

| Campo | Valor |
| --- | --- |
| Site URL | `https://netuno015.github.io/Limiar-RPG/` |
| Redirect URLs · cadastro comum | `https://netuno015.github.io/Limiar-RPG/conta/auth/callback` |
| Redirect URLs · cadastro pelo convite | `https://netuno015.github.io/Limiar-RPG/conta/auth/callback/convite/*` |
| Redirect URLs · recuperação de senha | `https://netuno015.github.io/Limiar-RPG/conta/auth/recovery` |

2. Em [Providers](https://supabase.com/dashboard/project/yhiacxkmkpzrvqrwxufl/auth/providers), mantenha **Email** e **Confirm email** habilitados. O `*` acima permite um único segmento. O portal aceita apenas um UUID de convite nesse segmento. O aceite exige outra ação do jogador e validação no banco.
3. Em [Email Templates](https://supabase.com/dashboard/project/yhiacxkmkpzrvqrwxufl/auth/templates), atualize **Confirm signup** com [confirmation.html](../supabase/templates/confirmation.html) e **Reset password** com [recovery.html](../supabase/templates/recovery.html). Os [modelos](https://supabase.com/docs/guides/auth/auth-email-templates) usam `RedirectTo` e recorrem a `SiteURL` quando necessário. O portal pede a confirmação ou a nova senha antes de consumir o link. O fragmento com `TokenHash` fica fora da requisição ao Pages e é removido do endereço antes da verificação. Desative a reescrita de links pelo serviço de e-mail.
4. Se mantiver o modelo padrão com `ConfirmationURL`, o [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) precisa do navegador que iniciou o cadastro para abrir a sessão automaticamente. Em outro navegador, entre com a senha após a confirmação. O portal mantém o destino do convite nos dois casos.
5. Para envio a jogadores externos, configure [SMTP](https://supabase.com/dashboard/project/yhiacxkmkpzrvqrwxufl/auth/smtp) com um remetente autorizado. [O serviço padrão do Supabase limita o envio à equipe do projeto](https://supabase.com/docs/guides/auth/auth-smtp). Guarde credenciais apenas no provedor.

### Hospedagem

- Em [GitHub Pages](https://github.com/netuno015/Limiar-RPG/settings/pages), mantenha a publicação da branch `main`, pasta `/(root)`, com HTTPS. Mantenha `404.html` na raiz do repositório e a base do Vite em `/Limiar-RPG/conta/`. A raiz do jogo hospeda o editor local.
- Deixe `VITE_APP_URL` vazia no Pages. O portal combina `window.location.origin` com a base do Vite. A raiz reconhece os retornos de autenticação e os encaminha ao portal. Para outra hospedagem, defina `VITE_APP_URL` com a URL HTTPS completa do portal antes do build. Se informar só a origem, o portal usa a base do Vite. Ajuste o endereço principal e os três retornos do Supabase.
- Na raiz do repositório, execute `pnpm --dir portal run pages` e publique `conta/` junto com os fontes e `404.html`. Variáveis Vite são incorporadas na compilação. O Pages não exige variáveis em tempo de execução nem servidor Render.
- Em outra hospedagem, preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` antes de `pnpm --dir portal run build`. Publique `portal/dist` e encaminhe rotas internas para seu `index.html`. Na instalação Node opcional, use `LIMIAR_PUBLIC_URL` com a origem HTTPS do Node ou deixe o Render fornecer `RENDER_EXTERNAL_URL`.
- Para desenvolvimento, copie `portal/.env.example` para `portal/.env.local` com a URL e a chave publicável de um projeto separado. Somente nele use `http://localhost:5173/` e os retornos `/auth/callback`, `/auth/callback/convite/*` e `/auth/recovery` nessa origem. Na pasta `portal`, rode `pnpm install --frozen-lockfile` e `pnpm dev`.

### Verificação após salvar

Abra um convite, crie a conta e abra o e-mail mais recente no celular. Confirme o cadastro e confira se o portal exibe a campanha correta antes do aceite. Para uma conta já cadastrada, tente entrar com a senha. Se a confirmação estiver pendente, use **Reenviar confirmação**. Alterar as URLs não corrige mensagens já enviadas.

O aviso **E-mail confirmado com sucesso!** exige a validação do link e da identidade pelo Auth. Para testar a [recuperação de senha](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), use **Esqueci minha senha**, abra o link novo e informe a nova senha nos dois campos. Entre com ela e confirme que o mesmo link já utilizado não permite outra troca. Uma sessão de recuperação é isolada da sessão do portal. O modelo padrão do provedor com PKCE precisa do navegador original. O modelo com hash permite completar a recuperação em outro aparelho.

## Verificações

Com dependências instaladas na raiz e em `portal`, instale o Chromium do Playwright. Na pasta `portal` execute `pnpm run pages` e `pnpm test`. Os testes do navegador usam a distribuição compilada com respostas do Auth e do PostgREST controladas localmente. Os testes de RLS executam a migração real em PostgreSQL via PGlite, simulando somente os papéis e a identidade fornecidos pelo Supabase.

Também foi executada uma transação temporária no Supabase hospedado para verificar a criação da campanha, a prévia, o aceite repetido, a rotação e a remoção. O teste terminou com `ROLLBACK`. As leituras anônimas de campanhas e fichas retornaram HTTP 401. O teste de entrega de e-mail e de login com contas reais depende do remetente e da configuração de retorno.
