# Murais de investigação · LIMIAR RPG

## Como usar em uma sessão

1. Em [Campanhas](https://netuno015.github.io/Limiar-RPG/conta/campanhas), acesse uma campanha e abra **Murais → Criar mural**. O mural começa como rascunho do mestre.
2. Adicione uma anotação, fotografia, gravação ou documento em **Nova pista**. A visibilidade inicial é **Secreta**. Salve para concluir a criação.
3. Arraste as pistas. As setas do teclado movem a pista selecionada e Shift aumenta o passo. Selecione uma pista, escolha outra em **Conectar a**, defina a cor e clique em **Conectar**. Use os controles de zoom e enquadramento para navegar.
4. Confira **Visualizar como jogador**. A visão comum mostra as pistas reveladas a todos. Selecione um participante para incluir as pistas individuais dele. Essa prévia funciona mesmo em rascunho e não permite gravações.
5. Em **Salvar e apresentar**, confirme a publicação. O mural abre para os jogadores com a campanha ou uma ficha aberta a partir dela. Eles podem fechar o mural sem sair da ficha. Quem chega depois pode abri-lo em **Murais**. Uma apresentação anterior não interrompe a entrada de um novo participante.
6. Durante a sessão, abra a pista para revelar, ocultar, arquivar ou editar o público. Em **Configurações**, o mestre pode restringir as teorias e voltar o mural a rascunho.

## Investigar com a equipe

Em **Murais**, abra um mural publicado e escolha **Investigar**. O mestre libera a colaboração em **Configurações → Permitir teorias e anotações dos jogadores**. A opção **Permitir pistas e anexos dos jogadores** tem efeito imediato e independente. Começa desativada.

- Em **Deduções**, marque de 2 a 12 pistas reveladas a todos e escreva a conclusão. Em **Teorias**, publique hipóteses livres. Use **Apresentar** para abrir a conclusão nas telas conectadas à campanha. Há uma pausa de 15 segundos entre apresentações no mesmo mural.
- Em **Suspeitos**, registre um nome e um motivo. Cada participante pode concordar ou discordar de um suspeito, teoria ou dedução. Repetir a opção retira o voto. As contagens são coletivas. Cada conta vê apenas seu próprio voto e pode escrever complementos.
- **Objetivos** reúne tarefas compartilhadas. **Adicionar pista** publica um texto, foto ou documento para todos. Use **Conexões** para traçar um fio colorido com descrição entre duas pistas comuns.
- Abra uma pista para favoritar, comentar ou **Registrar descoberta**. **Descobertas** mostra quem enviou cada pista de jogador ou registrou a descoberta e quando. Comentários em pistas individuais ficam limitados ao público original que ainda tem acesso. Ocultar a pista restringe também as contribuições que dependem dela.
- Ao ampliar uma imagem, use o zoom, **Girar 90°** e **Destacar detalhe**. Toque nos pontos de interesse. As marcações são temporárias e não alteram a imagem original.
- **Desfazer** e **Refazer** guardam até 30 operações da investigação enquanto a janela estiver aberta. Apresentações, permissões e ações de administração do mestre ficam fora dessa pilha. Uma revisão incompatível bloqueia uma alteração antiga. Retirar uma pista própria a arquiva, preservando o arquivo.

### Caderno e segredos

O **Caderno pessoal** é separado por agente e mural. Exige vínculo aprovado. Para enviar uma cópia de uma anotação, escolha **Enviar em segredo**, confira o agente e a conta de destino e confirme. Também é possível abrir **Segredos** e enviar um texto ou arquivo exclusivo. O envio entre agentes exige dois jogadores diferentes, ambos com agentes aprovados e a lista de agentes visível. Somente pistas já públicas podem ser referenciadas. Anexos privados aceitam imagens ou PDF de até 1 MiB, com 4 MiB por remetente e campanha, incluindo itens retirados.

O banco confere o vínculo a cada leitura e download. O remetente e o destinatário acessam o segredo pelas contas proprietárias dos agentes. Nem o mestre nem sua prévia de jogador recebem as mensagens. A proteção é por permissão de conta, sem criptografia de ponta a ponta. Retirar um segredo impede novos downloads e não apaga cópias já baixadas. Use contas separadas se os participantes compartilharem o dispositivo.

## Visibilidade

| Estado | Acesso |
| --- | --- |
| Secreta | Mestre |
| Revelada | Mestre e membros da campanha, após a publicação |
| Individual | Mestre e jogadores selecionados, após a publicação |
| Arquivada | Arquivo do mestre, com restauração como secreta |

O nome do mural, a descrição e a discussão são comuns aos participantes quando o mural está publicado. Evite escrever segredos nesses campos. Para editar conteúdo revelado em sigilo, oculte primeiro a pista. Retirar a permissão impede novas leituras, mas não recolhe cópias que já foram vistas ou baixadas.

O banco verifica a associação à campanha, o papel e a visibilidade para cada leitura, inclusive dos anexos. Um fio só é retornado quando as duas pontas são visíveis. A saída da campanha elimina as permissões individuais vinculadas àquela participação. O histórico é exclusivo do mestre e a interface mostra as 100 últimas ações. Ele registra ações e resumos, sem cópias dos anexos.

## Salvamento, arquivos e limites

- Movimentos, conexões e ações confirmadas são gravados no banco. O texto existente é salvo após uma pausa na digitação. Novas pistas, mudanças de público, alterações de publicação e envio de anexos exigem confirmação. Para evitar sobreposição de alterações, o editor verifica a versão do mural e avisa quando outra sessão o modificou.
- São aceitos JPG, PNG, WebP, documentos em texto ou PDF e áudios MP3, WAV, OGG, M4A e WebM. A reprodução depende dos formatos aceitos pelo navegador. O PDF abre no leitor do dispositivo. O limite é de 4 MiB por arquivo e 24 MiB por campanha. Arquivar mantém o anexo e o espaço ocupado.
- Cada campanha comporta até 30 murais. Cada mural comporta 150 pistas, incluindo as arquivadas, 500 fios e 250 publicações na discussão. Há um limite de 12 publicações por participante por minuto no mesmo mural.
- Os anexos usam o banco do projeto atual. Não foi contratado armazenamento adicional. Os limites por campanha não substituem as cotas gerais do projeto.
- A atualização usa [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) com notificações por usuário, sem conteúdo de pistas. O portal relê a visão permitida e também confere o sinal ao recuperar a conexão, ao voltar à aba e a cada 12 segundos com a página visível.

## Validação

O esquema do mural e a [extensão de investigação](supabase/migrations/20261228223613_investigacao_jogadores.sql) mantêm as tabelas privadas bloqueadas para acesso direto pelos papéis do cliente. A tabela de notificações tem leitura individual e não aceita escrita direta dos jogadores.

Os testes usam PostgreSQL local em memória e sessões simuladas no Chromium. Cobrem permissões por campanha, audiência, arquivos, histórico, retirada de membro, fios, prévias, movimentação, alterações simultâneas, apresentação, zoom de fotos, áudio, link de PDF, publicação de teorias e atualização após perda de visibilidade. O teste de apresentação simula o canal de eventos e consulta as regras reais da migração no banco de teste. Nenhuma campanha de jogador foi usada.

O diagnóstico do Supabase não apontou alertas nas tabelas dos murais. Permanecem os avisos anteriores sobre [proteção contra senhas vazadas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) e [três tabelas privadas com RLS e sem políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) (`preferences`, `requests` e `threats`). O trabalho manteve as configurações desses recursos.
