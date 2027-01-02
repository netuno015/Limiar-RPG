# Smartphone de campanha · LIMIAR RPG

## Acesso

Abra uma campanha ou uma ficha online vinculada. O botão de celular fica no canto inferior direito. A seta ao lado da hora troca de linha quando a conta controla mais de um aparelho. O botão de minimizar mantém o aplicativo e permite acompanhar a sessão. Fechar encerra a ligação e bloqueia o aparelho se houver PIN. A câmera e o gravador liberam os dispositivos de captura ao sair do aplicativo.

Cada vínculo aprovado recebe uma linha fictícia no formato L-00000000 e um UUID. A mesma ficha recebe linhas independentes em campanhas diferentes. Uma desvinculação suspende o acesso e invalida o desbloqueio. Um novo vínculo aprovado do mesmo agente na mesma campanha recupera a linha. A exclusão definitiva da ficha ou campanha remove os dados associados pelas chaves estrangeiras. Cópias publicadas voluntariamente no mural passam a seguir as permissões e o ciclo de vida do mural.

Em **Ajustes** é possível definir um PIN fictício de quatro a oito dígitos. O banco mantém um verificador bcrypt e limita as tentativas. Cinco erros impõem um minuto de espera. O desbloqueio vale por uma hora e seu comprovante fica apenas na memória da aba. Guarde o PIN. Não há recuperação automática. O bloqueio narrativo do mestre é independente do PIN. O mestre não ganha acesso ao conteúdo privado ao restaurar o sinal ou desbloquear a linha.

## Relógio da campanha

Em **Campanha → Gerenciamento de Dispositivos → Visão geral**, o mestre controla o horário de todos os celulares. A primeira alteração ativa a hora comum, inclusive para linhas novas, com a tela bloqueada ou sem sinal no jogo. Até lá, o painel mostra uma referência em UTC e cada linha mantém seu horário anterior.

- Em **Nova hora**, informe a hora e os minutos e toque em **Definir horário**. Isso mantém o dia da campanha e zera os segundos.
- Em **Intervalo em minutos**, informe de 1 a 10.080 minutos e toque em **Retroceder** ou **Avançar**. O calendário acompanha a passagem pela meia-noite.
- **Pausar tempo** congela a hora da história. Ajustes manuais preservam a pausa. **Retomar tempo** continua daquele instante, mesmo se todos saírem.
- **Usar horários individuais** reativa os ajustes de cada linha, incluindo o deslocamento e a velocidade anteriores.

O servidor guarda a hora de referência por campanha e avisa os participantes a cada alteração. Quando a conexão volta, o celular consulta o estado atual. Se dois painéis do mestre enviarem comandos sobre a mesma versão, o segundo precisará conferir a nova hora antes de reenviar.

Alarmes e automações por horário usam a hora da história. Como antes, dependem da leitura do aparelho desbloqueado. Saltar um intervalo não dispara retroativamente todos os alarmes intermediários. As distorções paranormais temporárias continuam sendo efeitos locais. Cronômetros, temporizadores, validade de credenciais, chamadas e entregas agendadas seguem o tempo real.

## Operação do mestre

1. Abra **Campanha → Gerenciamento de Dispositivos**. Selecione uma ou mais linhas para alterar bateria, sinal, bloqueio, deslocamento individual em minutos ou instalar um aplicativo da campanha.
2. Crie uma identidade em **Identidades de NPC** usando **Criar linha**. Abra essa linha para iniciar conversas, formar grupos e usar o telefone. **Anexar ou agendar** permite definir o horário local de entrega e a validade da mensagem. O painel lista os envios futuros e permite cancelá-los.
3. Importe imagens, PDFs, áudios e vídeos em **Arquivos** de uma linha de NPC. Use a mídia em mensagens, mapas, páginas, aplicativos narrativos ou eventos. No painel, atualize a lista se outra sessão acabou de enviar um arquivo.
4. Em **Conteúdo da campanha**, publique mapas, páginas pesquisáveis ou aplicativos com título, texto e mídia. A loja instala esses aplicativos de conteúdo. O navegador pesquisa apenas o catálogo da campanha. A plataforma não executa código, HTML ou links incorporados pelo mestre.
5. Em **Interferência paranormal**, escolha o efeito, os participantes, o início, a duração, a intensidade e o intervalo do pulso. A transmissão pode ser encerrada antes do prazo. Os efeitos incluem distorção, estática, corrupção de texto, chamada fantasma, fundo temporário, aviso anônimo, aplicativo e arquivo desconhecidos, relógio irregular, reinício, falha de aplicativo e mensagem efêmera. Redução de movimento e silêncio ficam nos ajustes do aparelho.

## Aplicativos e investigação

Mensagens oferece conversas diretas, grupos, anexos, indicação de digitação, recibos e histórico em páginas de 40. As mensagens são deduplicadas por linha e identificador do envio. Um destinatário desconectado recebe mensagens válidas quando volta ao portal. Quando falta conexão antes de enviar, a aba conserva até 20 envios pendentes em memória e tenta reenviá-los. Não feche a aba, troque de rota ou saia da conta enquanto houver itens na fila.

O aparelho também inclui telefone, contatos, galeria, câmera, notas com pastas, gravador, mapas, navegador, arquivos, calculadora, relógio com alarme diário, cronômetro e temporizador, loja, ajustes e central de notificações. O armazenamento aceita JPEG, PNG, WebP, PDF, MP3, WAV, Ogg, MP4 e WebM conforme suporte do navegador. O limite por arquivo é 4 MiB, com 24 MiB por campanha para os dispositivos. Os arquivos do mural têm cota própria.

Use **Enviar ao mural** em mensagens, contatos ou arquivos de uma linha de agente. O caderno privado recebe a referência com origem e data. A opção compartilhada cria uma pista ou um suspeito e pode associá-lo a uma pista pública. Publicar exige um mural publicado e as permissões correspondentes para pistas ou colaboração. O histórico do aparelho fica em **Arquivos**. Uma mensagem com prazo de expiração não oferece exportação direta. Arquivos já acessados ou copiados não podem ser recolhidos retroativamente.

## Arquitetura e arquivos

- [Migração do smartphone](supabase/migrations/20261230022115_smartphone_campanha.sql) adiciona a revisão individual a `public.mural_events`, provisiona os vínculos existentes e cria a função pública `handset`. As onze tabelas do esquema privado têm RLS e acesso direto revogado. As funções internas revalidam conta, campanha, vínculo, propriedade, PIN, papel e destinatários. Configurações e instalações ficam no aparelho. Eventos temporizados, notificações e manifestações usam os mesmos registros e horários do servidor. Os recibos ficam na participação da conversa.
- [Campanhas](portal/src/Campaigns.tsx), [Murais](portal/src/Murals.tsx), [tipos do banco](portal/src/database.ts), [API do mural](portal/src/muralApi.ts) e [tela do mural](portal/src/MuralCanvas.tsx) fazem a integração. As revisões do Supabase Realtime não contêm o texto das conversas. A sessão usa a inscrição da campanha e cria inscrição própria ao abrir uma ficha fora da campanha.
- [Módulos do celular](portal/src/phone/) incluem a janela e isolamento de falhas em `PhoneHub.tsx`, tela inicial e ícones em `Home.tsx`, painel em `Admin.tsx`, comunicação em `Communicate.tsx` e `Voice.tsx`, ferramentas e arquivos em `Tools.tsx` e `media.tsx`, vínculo com a investigação em `Evidence.tsx`, dados em `api.ts` e `useDevice.ts` e estilos em `phone.css`.
- [Testes do banco](portal/tests/phone.test.mjs), [cenários de navegador](portal/tests/phone.browser.mjs) e [integração com a suíte](portal/tests/browser.test.mjs) usam PostgreSQL local em memória, dois perfis no Chromium, notificações de teste e mídias geradas apenas na execução. O pacote do Pages usa `conta/index.html`, `conta/assets/portal.js` e `conta/assets/index.css`.

## Validação da entrega

A compilação TypeScript e a geração do pacote do Pages passaram. A suíte de integração e regressão passou com 220 testes. Dois cenários adicionais passaram separadamente, totalizando 222 testes distintos.

- Os testes de PostgreSQL cobriram vínculo e desvinculação, PIN e bloqueio por tentativas, dois personagens em campanhas distintas, a mesma ficha em duas campanhas, permissões do mestre, grupos, bloqueio de contatos, recibos, duplicações, paginação, agendamento, expiração, arquivos e exportação ao mural. A exclusão de uma campanha de teste confirmou a remoção dos aparelhos relacionados.
- O Chromium verificou a interface móvel em 390 × 844 e o painel do mestre em 1440 × 900. Os testes exercitaram PIN, minimização, troca de mensagens, alteração de bateria, calculadora, notas, captura de foto, gravação, aplicativo narrativo, pesquisa, efeitos e reenvio único após reconexão.
- A ligação anônima entre duas sessões transmitiu pacotes de áudio nos dois sentidos. O teste confirmou que o receptor só abriu o microfone após aceitar, que silenciar desativou a trilha e que desligar encerrou as conexões. A fonte foi sintética e os navegadores estavam na mesma máquina. Não houve teste com hardware de jogadores, redes externas diferentes ou TURN.

## Produção e limites

O portal HTTPS requer permissão do navegador para [câmera e microfone](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). Avisos, alarmes e toques dependem de uma aba ativa ou minimizada com o portal aberto. O navegador pode suspender áudio ou temporizadores. Não há notificações do sistema com o site fechado. O som exige uma interação prévia com a interface.

A voz usa WebRTC direto com [STUN da Cloudflare](https://developers.cloudflare.com/realtime/turn/). A identidade oculta é narrativa. A conexão direta pode revelar endereços de rede aos pares. Não há gravação de chamadas pelo sistema. A sinalização usa a mesma autorização do celular. Redes restritivas podem exigir um [servidor TURN](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/RTCPeerConnection). Para essa cobertura adicional, configure emissão autenticada de credenciais temporárias no servidor e forneça os servidores ICE ao cliente em `Voice.tsx`. Nunca publique uma chave de provedor no pacote do navegador. Nenhum plano de retransmissão foi contratado.

O conteúdo de conversas e mídias é protegido por autorização no banco. Não há criptografia de ponta a ponta das mensagens. O PIN não substitui a conta do Supabase. A instalação foi projetada para personagens online aprovados. Fichas exclusivamente locais continuam independentes até serem importadas e vinculadas.
