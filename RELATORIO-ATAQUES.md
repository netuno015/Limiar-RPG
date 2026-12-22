# Ataques em combate

Na [ficha de exemplo](https://netuno015.github.io/Limiar-RPG/?local=1), abra **Combate → Ataques** abaixo do turno. No celular, abra **Ações** primeiro. A ficha individual permite criar, salvar e rolar ataques sem conexão com uma mesa.

## Como jogar

- **+ Novo ataque** abre o editor com dano de `1d4`, crítico `20/x2`, bônus zero, tipo Balístico, alcance sem definição e perícia Luta. **Atributo Dano** começa em Força e soma o valor uma vez. Escolha **Nenhum** para usar só a fórmula e os demais modificadores. **Atributo do teste** fica abaixo de Imagem e determina quantos d20 rolar.
- A prévia mostra o teste, o dano normal, o crítico e a chance de alcançar a margem. Escolha um dos cinco atributos e uma das 28 perícias ou use somente o atributo. As perícias que exigem treino continuam exigindo treino para o teste.
- **Importar arma do inventário** permite acompanhar a arma ou criar uma cópia independente. Para alterar um ataque vinculado, edite a arma ou troque a modalidade para **Independente**. Excluir o ataque preserva a arma. Se excluir a arma no inventário, a ficha conserva as configurações atuais dos ataques como cópias.
- Em **Dano extra**, clique em **Adicionar** para criar outro componente. Marque **Repetir dados no crítico** em cada componente que deve multiplicar seus dados. A prévia padrão mostra os componentes automáticos. A inclusão dos condicionais depende de confirmação.
- **Atacar**, **Rolar dano** e **Crítico** fazem rolagens avulsas sem gastar pontos. O botão **Crítico** permite rolar o dano manualmente quando o acerto já foi decidido na mesa.
- **Ataque completo** cobra o custo configurado uma vez ao executar o teste, mesmo em caso de erro. Com CD informada, o total precisa alcançá-la para liberar a rolagem de dano. Sem CD, confirme o acerto manualmente. Fechar a janela depois do teste preserva o gasto. A confirmação do dano registra os componentes e o total. Na mesa, o mestre ainda escolhe o alvo e confirma a alteração de Vida.
- Para ordenar, arraste o cabeçalho ou use as setas. As estrelas, a ordem e as configurações ficam salvas por ficha. Recolher os cartões preserva os dados. A limpeza de 30 segundos ou 1 minuto controla a exibição recente. O histórico mantém a política de retenção existente.

## Auditoria matemática

O motor calcula o atributo final com seus ajustes e efeitos ativos. Com zero, usa o menor de dois d20. De 1 a 99, usa o maior dentre tantos d20 quanto o valor final. O teste soma ao dado escolhido o total da perícia e o bônus exclusivo de ataque. A perícia incorpora treino, Outros, efeitos, equipamento, condições e penalidade de carga quando aplicável.

| Caso verificado | Resultado |
| --- | --- |
| FOR 4, dados 8, 12, 17 e 6, Luta +10, ataque +5 | 17 + 10 + 5 = **32** |
| Atributo 0, dados 20 e 5 | Natural **5** |
| Natural 15, bônus +20, margem 19 | Total 35, sem crítico |
| Natural 19, bônus +15, margem 19, CD 34 | Total 34, crítico |
| Mesmo resultado contra CD 35 | Erro, sem rolagem de dano |
| Margem 19, quatro d20 e escolha do maior | 1 − (18/20)⁴ = **34,39%** de atingir a margem |
| Margem 19, dois d20 e escolha do menor | (2/20)² = **1%** de atingir a margem |

A probabilidade de atingir a margem independe dos bônus do teste. O crítico contra uma CD exige também o acerto. Na simulação abaixo, **Atributo Dano** está em **Nenhum** e somente os dados de Corte se multiplicam por três. O bônus fixo entra uma vez.

| Rolagem | Corte | Sangue | Mínimo | Média | Máximo |
| --- | --- | --- | ---: | ---: | ---: |
| Normal | `2d8+5` | `1d6` | 8 | 17,5 | 27 |
| Crítico | `6d8+5` | `1d6` | 12 | 35,5 | 59 |

A prévia e a execução usam as mesmas fórmulas por componente. A média de um dado de `s` faces é `(s + 1) / 2`. Se um piso ou teto altera a média, a prévia combina as probabilidades dos dados. Quando a amplitude passa de 8.000 ou seu produto pelo número de dados passa de 120.000, o cartão sinaliza **Média estimada** e aplica os ajustes à média original. Esse limite vale para a prévia de distribuições afetadas por cortes. A rolagem efetiva continua usando todos os dados válidos. Armas antigas com fórmula especial de crítico conservam essa substituição no componente principal.

## Persistência e controles

- `combatAttacks` guarda até 200 ataques por ficha. `attacks` continua armazenando as armas para o cálculo de carga. Cada vínculo guarda somente o identificador do ataque, o da arma da própria ficha e o favorito.
- O interpretador aceita expressões de dados, inteiros, adição e subtração. Os ataques personalizados aceitam multiplicadores inteiros de 1 a 20, até 12 componentes, 100 dados antes do crítico e até 1.000 faces por dado. Armas vinculadas seguem o limite de 5 do inventário. Para configurar um valor maior a partir de uma arma, escolha **Independente**. Os campos de texto simples são escapados e a descrição usa a lista de formatação permitida da ficha.
- A ficha local pertence ao dispositivo. No servidor de campanhas Node, a rota de ataque salvo verifica o dono e reconstrói a ação pela ficha armazenada. A repetição com a mesma chave devolve o resultado anterior e mantém um único gasto. Rolagens manuais são permitidas e continuam sujeitas à decisão do mestre para aplicar dano.
- O GitHub Pages serve a ficha estática. A integração com a mesa exige a versão correspondente do servidor Node. A atualização usa os dados existentes da ficha e dispensa migração do Supabase.

## Verificação

No Node 24.22.3 e Chromium 149, a suíte passou nos 122 testes. Foram verificados os bônus de equipamento, o formulário compacto em 320, 390 e 1.300 pixels e o crítico ×20 após recarregar. Com `2d8+5` e `1d6` extra sem multiplicação, o crítico ×20 resulta em `40d8+5 + 1d6`. O menor resultado é 46. Para repetir com as dependências instaladas e o Chromium do Playwright disponível, execute na raiz do repositório.

```sh
node --test tests/*.test.cjs portal/tests/*.test.mjs
node tests/desempenho.cjs
```

Os testes cobriram 140 combinações de perícia e atributo, seleção de dados, modificadores, críticos, dano condicional, vínculo e cópia, edição, exclusão, reordenação, recarga, histórico e funcionamento offline. Na campanha de teste, outra conta teve acesso recusado e o servidor ignorou o bônus e o custo enviados no lugar dos valores salvos. No encontro de teste, o jogador gastou 1 PD e rolou 7 de dano. A Vida passou de 16 a 9 somente após a confirmação do mestre.

No servidor local em memória, três aberturas de exemplo por largura, 390 e 1.440 pixels, terminaram sem erros de carregamento e sem transbordamento horizontal. O cartão de ataque completo também foi testado em 360 pixels. Esses resultados cobrem os cenários exercitados em ambiente de teste.
