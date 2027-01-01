# Limiar OS 2.0

## Onde encontrar os recursos

- **Mestre → Gerenciamento de Dispositivos → Economia** reúne contas, saldos, permissões, recorrências, pedidos, estornos e catálogo. Selecione uma ou mais linhas para movimentar o saldo. A primeira linha selecionada mostra o extrato.
- **Jogador → Loja** mostra o catálogo definido pelo mestre e os aplicativos disponíveis. O botão Conferir e pagar solicita uma cotação ao servidor antes da confirmação. O comprovante aparece em Pedidos e no extrato.
- **Limiar OS → Limiar Bank** oferece Pix fictício pelo número do aparelho, transferências, pagamentos, cofre, cartão, extrato, gráfico e histórico. Em Serviços ficam cartões, cobranças e contas compartilhadas. O mestre pode cadastrar um estabelecimento usando o cartão de uma linha de NPC e habilitando Conta empresarial.
- **Limiar OS → DeepWeb** inclui os sites de investigação e o mercado fictício, com vendedores identificados por codinome, reputação, ofertas temporárias, negociação, leilões e efeitos ocultos. Os produtos e vendedores são definidos nos anúncios da campanha. O mestre responde às propostas. Ganha o maior lance no encerramento e o vencedor confirma a compra. O lance não bloqueia o saldo. O servidor confere os fundos novamente ao pagar. Um golpe narrativo é uma opção explícita do mestre, registrada no pedido, com possibilidade de estorno.
- **Limiar OS → Terminal** substitui a entrada do Decodificador e mantém os enigmas antigos. Use `help` para listar os 16 comandos, `decode` para enumerar os enigmas e `decode 1` para abrir o primeiro. Há quatro sessões, diretórios virtuais, paleta, histórico, autocompletar e teclas extras. Cada sessão salva até 12 comandos recentes. A saída de documentos não é gravada nesse histórico. Testes, prazos, limites de tentativas, automações e acesso às descobertas passam pelas regras narrativas da campanha. O interpretador só aceita comandos do jogo.
- **Navegador → Campanha ou Internet real** separa os dois ambientes. Na internet real, a busca usa DuckDuckGo. Até seis abas, controles de endereço, favoritos, início, histórico, cópia e compartilhamento. O modo privado mantém as abas em memória e não grava seus endereços no histórico da conta. Compartilhar ou copiar continua sendo uma ação explícita.
- **Mensagens** inclui seleção em lote, ocultação pessoal, remoção autorizada para todos, limpeza, temporização e lixeira por participante. A restauração da conversa não desfaz uma limpeza permanente. Edição, fixação de conversas, arquivo, bloqueio, silêncio, papel de parede e envio ao mural continuam disponíveis.
- **Ajustes → Aparência e Personalização** reúne papéis de parede separados, posição, escala, desfoque, luminosidade, temas por elemento, relógio, atalhos, páginas, pastas, grade e barra inferior. Para recorte, use Galeria e salve uma cópia. Na tela inicial, arraste os aplicativos ou use Alt e as setas horizontais. A central de controle também abre ao deslizar a barra superior. O papel de parede da tela bloqueada fica visível antes do PIN e requer confirmação.
- **Aparelho conceitual exclusivo** vinculado ao identificador do personagem, com acabamento escuro, ilha interativa, atividade de chamadas, gravações, pagamentos, transferências, arquivos, alarmes, notificações, carga e manifestações, botões laterais, gestos, recentes e repouso. A identificação é configurada no banco e não depende do nome exibido.

## Estrutura e persistência

A revisão inicial identificou a entrada única `public.handset`, o módulo de permissões do aparelho, as permissões da campanha, o leitor narrativo, os arquivos, o banco de créditos e as notificações de atualização já existentes. A expansão reutiliza esses pontos e preserva os aplicativos, enigmas, históricos, fichas e saldos anteriores.

- A migração `supabase/migrations/20270101025310_limiar_os_2.sql` acrescenta colunas com valores padrão e sete tabelas privadas para personalização exclusiva, recorrências, produtos, interesses, pedidos, temporizadores e repetição segura de operações. Todas usam RLS. Os papéis anônimo e autenticado não recebem acesso direto. O acesso passa pelo aparelho da conta e pelas permissões da campanha. A administração é validada no servidor.
- Um crédito anterior equivale a R$ 1,00 fictício. O saldo conserva a coluna de créditos inteiros para compatibilidade e armazena à parte o restante de 0 a 99 centavos. O banco usa aritmética inteira, com valor exato e autor no extrato. O Market entre jogadores, cobranças e recompensas anteriores continuam em unidades inteiras.
- Cada compra recebe uma chave de repetição segura. O servidor bloqueia a campanha nas operações de escrita, valida a versão, disponibilidade, quantidade, valor, negociação, cupom e espaço no inventário e faz débito, baixa e entrega na mesma transação. Uma compra imediata com erro reverte por inteiro. A entrega adiada reserva a capacidade e gera estorno se não puder ser concluída. O mestre não pode retirar automaticamente um objeto já consumido ou alterado em nome ou quantidade.
- O banco valida a carga na ficha salva. Considera armas, estoque consumido, bônus de carga, equipamento, ajustes, condições, efeitos e Inventário Otimizado. Os testes comparam o cálculo ao motor da ficha. Convém repetir essa comparação ao alterar as regras do motor.
- Atualizações usam o mecanismo de eventos por participante, com releitura após reconexão e ao voltar à aba. O conteúdo de um aplicativo à venda e seu arquivo passam por validação de acesso. As propriedades ocultas não aparecem na consulta pública dos produtos. A ocultação de mensagens afeta leitura, anexos, busca, citações e exportação.

## Arquivos

- Em `portal/src/phone/v2/`, foram criados `Appearance.tsx`, `Bank.tsx`, `Economy.tsx`, `Internet.tsx`, `Shop.tsx`, `Terminal.tsx`, `common.ts` e `mobile.css`.
- Em `portal/src/phone/`, foram modificados `PhoneHub.tsx`, `Home.tsx`, `Tools.tsx`, `Communicate.tsx`, `api.ts`, `media.tsx`, `useDevice.ts`, `apps/Control.tsx`, `apps/Network.tsx`, `apps/Services.tsx`, `os/Console.tsx`, `os/Explorer.tsx`, `os/Player.tsx` e `os/model.ts`.
- Hospedagem e versão compilada em `portal/index.html`, `conta/index.html`, `conta/assets/portal.js` e `conta/assets/index.css`. Testes em `portal/tests/mobile.test.mjs` e `portal/tests/browser.test.mjs`. A migração está identificada acima.

## Validação

| Verificação | Resultado |
| --- | --- |
| Compilação TypeScript e build de produção para Pages | Concluídos |
| Suíte geral em Node, navegador e PostgreSQL local via PGlite | 242 aprovados, nenhuma falha, 261 s |
| Suíte dirigida após os últimos ajustes de carga e de upload | 24 aprovados, nenhuma falha, 60 s. Há sobreposição com a suíte geral |
| Compra a partir do celular em Chromium com área de 390 × 810 | Produto entregue, débito de R$ 150,00 sobre R$ 5.000,00, novo saldo de R$ 4.850,00 e atualização para R$ 4.850,55 após crédito do mestre |
| Capacidade da ficha | Tanto o motor quanto o banco indicaram 20 espaços livres no cenário de teste. Compra de 20 aceita na cotação e de 21 recusada |
| Permissões e persistência | Perfis distintos de mestre, dois jogadores e homônimos. Cobertos acesso a outra campanha, saldo bloqueado, Pix repetido, app pago, preferência individual, cupom, estoque, estorno, leilão, negociação, entrega e recorrência |
| Interface e regressão | Upload de papel de parede PNG, Terminal e Tab, isolamento do navegador com uma página de teste, mensagens, lixeira, PIN, cenas, recuperação de conexão e chamada WebRTC |
| Supabase de produção | Migração aplicada. 7 de 7 tabelas novas com RLS. Nenhum acesso direto dos papéis anônimo e autenticado às tabelas e funções privadas novas. Perfil exclusivo associado a um único agente. Quantidade de aparelhos preservada |

A suíte usou perfis de teste, o banco local e eventos de atualização controlados entre duas sessões. A verificação do ambiente publicado conferiu o esquema, privilégios e vínculo do perfil. Não houve compra, transferência, envio de mensagem ou alteração de inventário com dados reais de jogadores.

## Limites conhecidos

- A entrega e a recorrência vencidas são processadas pelo servidor na próxima consulta do aparelho. O celular agenda a atualização quando está conectado. Com a campanha fechada, não há processo pago em segundo plano. O processamento alcança até 30 períodos por regra a cada consulta.
- A navegação externa exige HTTPS e roda em quadro isolado sem acesso à sessão da aplicação. Voltar e avançar acompanham os endereços abertos pelo Limiar. O conteúdo de outro domínio e os links internos dele não são lidos. Sites que recusam incorporação ou exigem outras permissões devem ser abertos pelo link de nova aba. O modo privado não oculta o IP nem controla o histórico do navegador principal.
- O telefone, o armazenamento de 2 TB, o Pix, o Wi-Fi e o Bluetooth são simulações de campanha. O upload mantém os limites de 4 MB e 24 megapixels por imagem. O layout foi conferido no Chromium, sem validação em aparelho físico ou sessão simultânea de dois usuários reais em produção.
- A revisão após a migração retornou o alerta já existente de [proteção contra senhas vazadas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). O plano da conta foi mantido.
