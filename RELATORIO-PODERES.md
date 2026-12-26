# LIMIAR RPG — Poderes e agentes locais

## Usar um agente local em uma campanha

1. Abra o LIMIAR no navegador e no perfil onde criou a ficha. Entre na conta.
2. Selecione **Campanhas → Acessar → Adicionar agente → Usar agente local**.
3. Escolha o personagem. Confira os dados e selecione **Copiar para a conta e vincular**.
4. Revise as anotações antes de confirmar em **Copiar e vincular**. O mestre pode ler a ficha completa quando o vínculo é aprovado. Os demais jogadores veem os dados públicos.

A leitura é local e só começa quando solicitada. A ficha de exemplo e agentes de outras sessões online ficam fora da seleção. A cópia preserva a ficha jogável e descarta o vínculo anterior, o histórico e as credenciais de mesa. O original permanece no navegador. As duas versões são independentes.

O portal confere se já existe uma cópia associada a essa conta e a esse navegador. Se o vínculo falhar depois de salvar, selecione a cópia online para tentar de novo. A identificação depende do armazenamento do navegador. Dados apagados, outro perfil ou outra origem podem impedir o reconhecimento da cópia. As restrições de NEX, quantidade de agentes e aprovação pelo mestre continuam valendo.

## Biblioteca de habilidades

Abra **Habilidades → Biblioteca de habilidades**. No celular, comece em **Ações**. Pesquise por nome, trilha ou efeito, filtre por categoria e escolha o elemento, a classe ou a trilha. Confira os requisitos e clique em **Adicionar à ficha**. A criação manual continua disponível.

| Partes | Categoria | Entradas |
|---|---|---:|
| 21 e 22 | Sangue e Morte | 10 |
| 23 a 25 | Energia, Conhecimento e poderes gerais | 12 |
| 26 a 28 | Habilidades e poderes de classe | 54 |
| 29 a 31 | 15 trilhas com quatro marcos cada | 60 |
| **Total** | **Catálogo v1.3 enviado** | **136** |

Artista Marcial aparece em duas classes, com uma única aquisição por agente. A biblioteca verifica os requisitos estruturados de NEX, classe, atributo, treino, poderes anteriores e trilha. Para aprimorar um poder, abra a entrada novamente e confirme a afinidade e a nova aquisição. Alcançar NEX 50% sozinho não concede o aprimoramento.

A ficha usa a reserva configurada para PE ou PD. As fórmulas de progressão personalizadas continuam valendo. Os textos de classe descrevem o livro básico. Registrar uma habilidade não substitui a fórmula de recursos configurada nem desconta SAN.

## Durante o jogo

- **Sangue de Ferro** e **Potencial Aprimorado** recalculam o bônus pelos marcos de NEX. Clique no recurso para ver a origem. A Vida máxima preenchida manualmente tem prioridade.
- **Sangue Fervente** usa o atributo escolhido enquanto o agente está machucado. Em **Combate**, o jogador pode mudar a escolha. **Sangue Vivo** recupera Vida no início do turno, até a metade do máximo.
- **Arma de Sangue** oferece manifestação, teste de Luta, dano e ataque adicional. **Surto Temporal** registra a ação extra. O grupo controla as ações efetivamente realizadas.
- **Anatomia Insana** usa a parcela adicional informada em **Receber dano**. Na mesa Node, o sistema separa os dados extras de críticos por componentes durante a rolagem. Fórmulas que substituem o dano inteiro precisam de conferência manual.
- **Escapar da Morte** verifica o dano recebido. Marque dano massivo quando aplicável. A edição direta da Vida é um ajuste manual.
- **Potencial Reaproveitado** depende da confirmação de sucesso em resistência. Os pontos temporários são gastos primeiro. **Novo turno** e **Nova cena** atualizam os limites. Na mesa coordenada, o mestre controla os turnos.
- **Golpe de Sorte** e **Técnica Letal** alteram a prévia e a resolução do crítico. **Especialista em Elemento**, **Mestre em Elemento** e **Ritual Predileto** afetam DT ou custo. **Encarar a Morte** aumenta o limite de gasto sem alterar a DT.
- Ao alcançar NEX 99%, um Ocultista com trilha principal identificada recebe uma vez o ritual final, sem conjurá-lo. Também é possível adquirir a habilidade de 99% diretamente pela biblioteca.

Os textos incluem orientações de uso. Efeitos narrativos, escolha de alvos, custos variáveis, conversões de ações, trocas de rituais, imunidades situacionais e efeitos sobre outros personagens precisam de conferência do grupo. O editor manual continua permitindo personalizações.

## Verificação

Os testes estão em [tests/poderes.test.cjs](tests/poderes.test.cjs) e [portal/tests/browser.test.mjs](portal/tests/browser.test.mjs). A simulação do portal usa uma conta de teste e respostas controladas. A cópia e o vínculo usam as operações existentes de personagens e campanhas, sem migração ou mudança nas permissões do banco.
