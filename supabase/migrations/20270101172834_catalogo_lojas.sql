-- Os códigos do catálogo são estáveis. Os IDs das ofertas, saldos e compras pertencem à campanha.
alter table limiar_private.mobile_goods
 drop constraint mobile_goods_price_check,
 alter column price type bigint, add check(price between 1 and 100000000000),
 add column sku smallint,
 add column spec jsonb not null default '{}',
 add column audience uuid[] not null default '{}',
 add column removed boolean not null default false,
 add column replenish_at timestamptz,
 add unique(campaign,sku);
alter table limiar_private.mobile_interest
 drop constraint mobile_interest_bid_check,drop constraint mobile_interest_proposed_check,
 alter column bid type bigint,alter column proposed type bigint,alter column accepted type bigint,
 add check(bid between 1 and 100000000000),add check(proposed between 1 and 100000000000),
 add column permit text check(permit in ('pending','approved','denied')),
 add column messages jsonb not null default '[]';
alter table limiar_private.mobile_orders add column spec jsonb not null default '{}',add column sku smallint;
create index mobile_replenish on limiar_private.mobile_goods(campaign,replenish_at) where replenish_at is not null;
create index mobile_owned on limiar_private.mobile_orders(device,goods) where refunded is null;
create table limiar_private.shop_vendors(
 campaign uuid not null references public.campaigns on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 48),
 specialty text not null check(length(specialty)<=80), bio text not null check(length(bio)<=500),
 reputation numeric(2,1) not null check(reputation between 0 and 5), primary key(campaign,name));
create table limiar_private.shop_defaults(
 sku smallint primary key, title text not null, category text not null, price bigint not null, seller text not null,
 stock int not null, weight int not null, description text not null, spec jsonb not null);
alter table limiar_private.shop_defaults enable row level security;
alter table limiar_private.shop_vendors enable row level security;
create policy internal_only on limiar_private.shop_defaults for all to anon,authenticated using(false) with check(false);
create policy internal_only on limiar_private.shop_vendors for all to anon,authenticated using(false) with check(false);
revoke all on limiar_private.shop_defaults,limiar_private.shop_vendors from public,anon,authenticated;

insert into limiar_private.shop_defaults values
 (1,'Smartphone básico','Eletrônicos',89990,'Limiar Store',20,1,'Tela compacta e capa de borracha. Mantém contatos e registra fotos rápidas em campo.','{"rarity":"Incomum","grams":160,"durability":100}'),
 (2,'Smartphone intermediário','Eletrônicos',189990,'Limiar Store',20,1,'Câmera dupla e bateria de longa duração para jornadas de vigilância.','{"rarity":"Incomum","grams":186,"durability":100}'),
 (3,'Smartphone premium','Eletrônicos',649990,'Limiar Store',9,1,'Tela de alto contraste e lente estabilizada para registrar movimentos à distância.','{"rarity":"Raro","grams":214,"durability":100}'),
 (4,'Notebook convencional','Eletrônicos',349990,'Limiar Store',9,1,'Computador dobrável com teclado silencioso para redigir relatórios de missão.','{"rarity":"Raro","grams":1700,"durability":100,"skill":"tecnologia","bonus":2,"manual":false}'),
 (5,'Notebook profissional','Eletrônicos',899990,'Limiar Store',9,2,'Estação portátil com tela calibrada para confrontar registros fotográficos.','{"rarity":"Raro","grams":2300,"durability":100,"skill":"tecnologia","bonus":2,"manual":false}'),
 (6,'Tablet','Eletrônicos',249990,'Limiar Store',9,1,'Tela tátil com caneta de precisão para marcar mapas e revisar diagramas.','{"rarity":"Raro","grams":490,"durability":100}'),
 (7,'Smartwatch','Eletrônicos',79990,'Limiar Store',20,0,'Relógio digital com alerta vibratório discreto e cronômetro de ronda.','{"rarity":"Incomum","grams":52,"durability":100}'),
 (8,'Fone Bluetooth','Eletrônicos',24990,'Limiar Store',50,0,'Par sem fio em estojo de recarga para escuta reservada de gravações.','{"rarity":"Comum","grams":40,"durability":100}'),
 (9,'Power Bank 20.000 mAh','Eletrônicos',19990,'Limiar Store',50,1,'Reserva de carga com duas saídas e indicador de autonomia.','{"rarity":"Comum","grams":340,"durability":100}'),
 (10,'Pendrive 128 GB','Eletrônicos',7990,'Limiar Store',50,0,'Memória de bolso com tampa metálica para transportar cópias de evidências.','{"rarity":"Comum","grams":12,"durability":100}'),
 (11,'HD externo 2 TB','Eletrônicos',54990,'Limiar Store',20,1,'Unidade de armazenamento com estojo reforçado para o arquivo da equipe.','{"rarity":"Incomum","grams":170,"durability":100}'),
 (12,'Carregador portátil solar','Eletrônicos',34990,'Limiar Store',20,1,'Painéis dobráveis que captam luz ao longo de uma expedição.','{"rarity":"Incomum","grams":430,"durability":100}'),
 (13,'Lanterna de mão','Equipamentos investigativos',8990,'Limiar Store',50,1,'Corpo em alumínio e foco regulável para inspeções em áreas escuras.','{"rarity":"Comum","grams":180,"durability":100,"skill":"percepcao","bonus":2,"manual":false,"featured":true}'),
 (14,'Lanterna UV','Equipamentos investigativos',15990,'Limiar Store',50,1,'Feixe violeta que ressalta inscrições fluorescentes em documentos e objetos.','{"rarity":"Comum","grams":130,"durability":100,"skill":"investigacao","bonus":2,"manual":false}'),
 (15,'Lanterna de cabeça','Equipamentos investigativos',12990,'Limiar Store',50,0,'Faixa elástica ajustável e facho frontal para trabalhar com as mãos livres.','{"rarity":"Comum","grams":95,"durability":100}'),
 (16,'Gravador digital','Equipamentos investigativos',34990,'Limiar Store',20,0,'Dois microfones direcionais e marcação de tempo para entrevistas.','{"rarity":"Incomum","grams":90,"durability":100,"featured":true}'),
 (17,'Câmera fotográfica','Equipamentos investigativos',249990,'Limiar Store',9,1,'Lente intercambiável e visor óptico para documentar a cena antes da coleta.','{"rarity":"Raro","grams":650,"durability":100,"skill":"investigacao","bonus":2,"manual":false}'),
 (18,'Câmera térmica','Equipamentos investigativos',499990,'Limiar Store',9,1,'Visor com escala de temperatura para localizar contrastes de calor no cenário.','{"rarity":"Raro","grams":710,"durability":100,"skill":"percepcao","bonus":2,"manual":false}'),
 (19,'Binóculos','Equipamentos investigativos',39990,'Limiar Store',20,1,'Óptica revestida e ajuste de foco central para observação a distância.','{"rarity":"Incomum","grams":540,"durability":100,"skill":"percepcao","bonus":2,"manual":false}'),
 (20,'Lupa profissional','Equipamentos investigativos',6990,'Limiar Store',50,1,'Lente de bancada com luz auxiliar para examinar impressões e pequenos vestígios.','{"rarity":"Comum","grams":110,"durability":100,"skill":"investigacao","bonus":2,"manual":false}'),
 (21,'Detector EMF','Equipamentos investigativos',59990,'Limiar Store',20,1,'Leitor de variações eletromagnéticas com escala luminosa de cinco níveis.','{"rarity":"Incomum","grams":250,"durability":100,"skill":"ocultismo","bonus":2,"manual":false}'),
 (22,'Rádio comunicador','Equipamentos investigativos',29990,'Limiar Store',20,1,'Transmissor de mão com presilha para manter a equipe em contato.','{"rarity":"Incomum","grams":260,"durability":100}'),
 (23,'Kit de investigação','Equipamentos investigativos',79990,'Limiar Store',20,1,'Maleta com pinça, marcadores e envelopes para catalogar vestígios.','{"rarity":"Incomum","grams":1900,"durability":100,"skill":"investigacao","bonus":2,"manual":false}'),
 (24,'Drone com câmera','Equipamentos investigativos',349990,'Limiar Store',9,1,'Quadricóptero leve com câmera estabilizada para reconhecimento aéreo.','{"rarity":"Raro","grams":890,"durability":100,"skill":"percepcao","bonus":2,"manual":false}'),
 (25,'Scanner portátil','Equipamentos investigativos',89990,'Limiar Store',20,1,'Digitalizador de mão que copia páginas sem remover a encadernação.','{"rarity":"Incomum","grams":380,"durability":100}'),
 (26,'Caderno de investigação','Equipamentos investigativos',3990,'Limiar Store',50,1,'Páginas numeradas e bolso interno para guardar bilhetes da investigação.','{"rarity":"Comum","grams":210,"durability":100,"featured":true}'),
 (27,'Bússola','Equipamentos investigativos',5990,'Limiar Store',50,0,'Agulha imantada com escala de orientação e tampa espelhada.','{"rarity":"Comum","grams":80,"durability":100,"skill":"sobrevivencia","bonus":2,"manual":false}'),
 (28,'Camiseta básica','Vestimentas e acessórios',5990,'Limiar Store',50,1,'Malha leve de algodão e corte reto para uso diário.','{"rarity":"Comum","grams":160,"durability":100}'),
 (29,'Camisa social preta','Vestimentas e acessórios',14990,'Limiar Store',50,1,'Tecido fosco, botões escuros e punhos ajustáveis para encontros formais.','{"rarity":"Comum","grams":240,"durability":100}'),
 (30,'Jaqueta de couro','Vestimentas e acessórios',59990,'Limiar Store',20,1,'Couro espesso e forro acolchoado com bolsos internos.','{"rarity":"Incomum","grams":1700,"durability":100}'),
 (31,'Sobretudo preto','Vestimentas e acessórios',79990,'Limiar Store',20,1,'Casaco longo de gola alta com espaço interno para documentos.','{"rarity":"Incomum","grams":1900,"durability":100}'),
 (32,'Moletom oversized','Vestimentas e acessórios',18990,'Limiar Store',50,1,'Capuz amplo e tecido macio para as noites de vigília.','{"rarity":"Comum","grams":710,"durability":100}'),
 (33,'Calça cargo','Vestimentas e acessórios',19990,'Limiar Store',50,1,'Calça reforçada com bolsos laterais de acesso rápido.','{"rarity":"Comum","grams":580,"durability":100}'),
 (34,'Terno completo','Vestimentas e acessórios',149990,'Limiar Store',20,1,'Conjunto de alfaiataria com colete para eventos de gala.','{"rarity":"Incomum","grams":1400,"durability":100}'),
 (35,'Coturno','Vestimentas e acessórios',34990,'Limiar Store',20,1,'Bota de cano alto com solado aderente para terreno irregular.','{"rarity":"Incomum","grams":1300,"durability":100,"skill":"atletismo","bonus":2,"manual":false}'),
 (36,'Luvas de couro','Vestimentas e acessórios',11990,'Limiar Store',50,1,'Par de luvas com palma texturizada e punho curto.','{"rarity":"Comum","grams":120,"durability":100}'),
 (37,'Óculos escuros','Vestimentas e acessórios',24990,'Limiar Store',50,0,'Armação fina com lentes polarizadas para luz intensa.','{"rarity":"Comum","grams":45,"durability":100}'),
 (38,'Relógio de luxo','Vestimentas e acessórios',1299990,'Limiar Store',5,1,'Mostrador escuro, pulseira de aço e movimento automático.','{"rarity":"Épico","grams":140,"durability":100}'),
 (39,'Corrente de prata','Vestimentas e acessórios',49990,'Limiar Store',20,0,'Elos finos de prata polida com fecho de pressão.','{"rarity":"Incomum","grams":22,"durability":100}'),
 (40,'Mochila convencional','Vestimentas e acessórios',14990,'Limiar Store',50,1,'Dois compartimentos e alças acolchoadas. Amplia a carga quando equipada.','{"rarity":"Comum","grams":640,"durability":100,"carry":2,"featured":true}'),
 (41,'Mochila de expedição','Vestimentas e acessórios',49990,'Limiar Store',20,1,'Armação leve e cintas de distribuição de peso para expedições longas.','{"rarity":"Incomum","grams":1800,"durability":100,"carry":5}'),
 (42,'Kit de primeiros socorros','Utilidades e sobrevivência',14990,'Limiar Store',50,1,'Estojo de curativos para atendimento de personagens durante a missão.','{"rarity":"Comum","grams":540,"durability":100,"skill":"medicina","bonus":2,"manual":false}'),
 (43,'Caixa de ferramentas','Utilidades e sobrevivência',29990,'Limiar Store',20,3,'Maleta reforçada com chaves, alicates e instrumentos de manutenção.','{"rarity":"Incomum","grams":4200,"durability":100,"skill":"profissao","bonus":2,"manual":false}'),
 (44,'Barraca para quatro pessoas','Utilidades e sobrevivência',59990,'Limiar Store',20,3,'Abrigo desmontável com cobertura impermeável e espaço para quatro agentes.','{"rarity":"Incomum","grams":4900,"durability":100}'),
 (45,'Saco de dormir','Utilidades e sobrevivência',19990,'Limiar Store',50,1,'Forro térmico compacto para descanso em ambientes frios.','{"rarity":"Comum","grams":1300,"durability":100}'),
 (46,'Corda de escalada','Utilidades e sobrevivência',24990,'Limiar Store',50,2,'Corda trançada com marcações de comprimento e bolsa de transporte.','{"rarity":"Comum","grams":2700,"durability":100,"skill":"atletismo","bonus":2,"manual":false}'),
 (47,'Cantil','Utilidades e sobrevivência',5990,'Limiar Store',50,1,'Recipiente metálico com tampa presa ao corpo por uma alça.','{"rarity":"Comum","grams":310,"durability":100}'),
 (48,'Máscara de proteção','Utilidades e sobrevivência',14990,'Limiar Store',50,1,'Máscara de campo com viseira e filtros substituíveis.','{"rarity":"Comum","grams":360,"durability":100}'),
 (49,'Pilhas AA','Utilidades e sobrevivência',2490,'Limiar Store',50,0,'Conjunto de quatro células para lanternas e gravadores.','{"rarity":"Comum","grams":95,"durability":1,"consumable":true}'),
 (50,'Fita adesiva','Utilidades e sobrevivência',1990,'Limiar Store',50,1,'Rolo reforçado para reparos de campo e fixação de etiquetas.','{"rarity":"Comum","grams":110,"durability":1,"consumable":true}'),
 (51,'Guarda-chuva','Utilidades e sobrevivência',4990,'Limiar Store',50,1,'Armação dobrável com cobertura impermeável e cabo curvo.','{"rarity":"Comum","grams":390,"durability":100}'),
 (52,'Cadeado','Utilidades e sobrevivência',3990,'Limiar Store',50,1,'Trava metálica acompanhada de duas chaves numeradas.','{"rarity":"Comum","grams":150,"durability":100}'),
 (53,'Kit de acampamento','Utilidades e sobrevivência',89990,'Limiar Store',20,3,'Conjunto de abrigo, utensílios e iluminação para uma noite ao relento.','{"rarity":"Incomum","grams":5700,"durability":100,"skill":"sobrevivencia","bonus":2,"manual":false}'),
 (54,'Água mineral','Alimentos e bebidas',490,'Limiar Store',50,1,'Garrafa lacrada de água sem gás para a pausa na missão.','{"rarity":"Comum","grams":510,"durability":1,"consumable":true,"featured":true}'),
 (55,'Energético','Alimentos e bebidas',1290,'Limiar Store',50,1,'Lata gelada de sabor cítrico para a equipe de vigília.','{"rarity":"Comum","grams":370,"durability":1,"consumable":true}'),
 (56,'Café','Alimentos e bebidas',890,'Limiar Store',50,1,'Café torrado servido em copo térmico com tampa.','{"rarity":"Comum","grams":160,"durability":1,"consumable":true}'),
 (57,'Chá verde','Alimentos e bebidas',990,'Limiar Store',50,1,'Infusão leve com notas vegetais, em embalagem individual.','{"rarity":"Comum","grams":180,"durability":1,"consumable":true}'),
 (58,'Chá preto','Alimentos e bebidas',990,'Limiar Store',50,1,'Infusão encorpada de folhas escuras com leve aroma de bergamota.','{"rarity":"Comum","grams":180,"durability":1,"consumable":true}'),
 (59,'Chocolate','Alimentos e bebidas',790,'Limiar Store',50,0,'Tablete de cacau dividido em quadrados para compartilhar.','{"rarity":"Comum","grams":90,"durability":1,"consumable":true}'),
 (60,'Barra de cereal','Alimentos e bebidas',590,'Limiar Store',50,0,'Porção individual de aveia, frutas secas e mel.','{"rarity":"Comum","grams":30,"durability":1,"consumable":true}'),
 (61,'Hambúrguer','Alimentos e bebidas',2990,'Limiar Store',50,1,'Sanduíche quente com queijo e pão tostado, embalado para viagem.','{"rarity":"Comum","grams":260,"durability":1,"consumable":true}'),
 (62,'Pizza','Alimentos e bebidas',5990,'Limiar Store',50,1,'Caixa com oito fatias para dividir no ponto de encontro.','{"rarity":"Comum","grams":900,"durability":1,"consumable":true}'),
 (63,'Refeição completa','Alimentos e bebidas',3490,'Limiar Store',50,1,'Prato do dia com acompanhamento, bebida e sobremesa.','{"rarity":"Comum","grams":720,"durability":1,"consumable":true}'),
 (64,'Ração de sobrevivência','Alimentos e bebidas',7990,'Limiar Store',50,1,'Pacote selado de alimentos de longa duração para uma jornada.','{"rarity":"Comum","grams":450,"durability":1,"consumable":true}'),
 (65,'Relógio suíço','Luxo',8500000,'Limiar Store',3,1,'Mecanismo suíço numerado à mão sob vidro de safira.','{"rarity":"Lendário","grams":130,"durability":100}'),
 (66,'Anel de diamante','Luxo',2500000,'Limiar Store',5,0,'Aro de ouro branco com pedra lapidada e certificado de procedência.','{"rarity":"Épico","grams":6,"durability":100}'),
 (67,'Caneta de luxo','Luxo',350000,'Limiar Store',9,0,'Caneta tinteiro de resina escura com detalhes banhados a ouro.','{"rarity":"Raro","grams":45,"durability":100}'),
 (68,'Notebook de edição limitada','Luxo',2500000,'Limiar Store',5,1,'Série numerada com acabamento em fibra de carbono e estojo de viagem.','{"rarity":"Épico","grams":1900,"durability":100}'),
 (69,'Smartphone de edição limitada','Luxo',1800000,'Limiar Store',5,1,'Edição de colecionador com traseira em cerâmica e número de série gravado.','{"rarity":"Épico","grams":202,"durability":100}'),
 (70,'Motocicleta esportiva','Veículos',8500000,'Limiar Store',3,0,'Dois lugares e carenagem aerodinâmica para deslocamentos por estrada.','{"rarity":"Lendário","grams":201000,"durability":100,"vehicle":true}'),
 (71,'Sedan executivo','Veículos',25000000,'Limiar Store',3,0,'Quatro portas, bancos em couro e amplo porta-malas para a equipe.','{"rarity":"Lendário","grams":1680000,"durability":100,"vehicle":true}'),
 (72,'SUV de luxo','Veículos',65000000,'Limiar Store',3,0,'Tração integral e cabine espaçosa para deslocamentos em terreno misto.','{"rarity":"Lendário","grams":2400000,"durability":100,"vehicle":true}'),
 (73,'Superesportivo','Veículos',350000000,'Limiar Store',1,0,'Motor central, bancos duplos e carroceria de baixo perfil.','{"rarity":"Mítico","grams":1500000,"durability":100,"vehicle":true}'),
 (74,'Helicóptero executivo','Veículos',1800000000,'Limiar Store',1,0,'Cabine executiva, comunicação interna e espaço para a equipe de voo.','{"rarity":"Mítico","grams":2100000,"durability":100,"vehicle":true}'),
 (75,'Coração Pulsante','Sangue',850000,'Carmesim',9,1,'Um coração de criatura que pulsa fora do ritmo do portador.','{"rarity":"Raro","grams":450,"durability":100,"element":"Sangue","active":"Reduz o dano pela metade.","skill":"Teste de Fortitude","bonus":0,"manual":true,"featured":true}'),
 (76,'Anel da Agonia','Sangue',1200000,'Carmesim',2,0,'O metal se aperta no dedo a cada ferimento do usuário.','{"rarity":"Amaldiçoado","grams":20,"durability":100,"element":"Sangue","active":"Concede resistência temporária à dor.","skill":"fortitude","bonus":5,"manual":true}'),
 (77,'Máscara do Predador','Sangue',2500000,'Carmesim',5,1,'Os dentes da máscara vibram quando uma presa se aproxima.','{"rarity":"Épico","grams":420,"durability":100,"element":"Sangue","active":"Amplifica os sentidos.","skill":"percepcao","bonus":5,"manual":true}'),
 (78,'Corrente da Carne','Sangue',1850000,'Carmesim',2,1,'Elos quentes que continuam a se mover mesmo sobre uma mesa vazia.','{"rarity":"Amaldiçoado","grams":1100,"durability":100,"element":"Sangue","active":"Estabelece uma conexão paranormal entre personagens.","skill":"intuicao","bonus":5,"manual":true}'),
 (79,'Olho Carmesim','Sangue',1500000,'Carmesim',9,0,'Uma íris vermelha flutua no interior de um orbe de cristal.','{"rarity":"Raro","grams":90,"durability":100,"element":"Sangue","active":"Revela rastros sobrenaturais.","skill":"investigacao","bonus":5,"manual":true}'),
 (80,'Medalhão da Fúria','Sangue',2200000,'Carmesim',5,0,'O relevo muda de expressão quando começa um combate.','{"rarity":"Épico","grams":50,"durability":100,"element":"Sangue","active":"Concede bônus temporário de ataque.","skill":"luta","bonus":5,"manual":true}'),
 (81,'Relicário da Dor','Sangue',3500000,'Carmesim',2,1,'A tampa se abre ao som de um lamento distante.','{"rarity":"Amaldiçoado","grams":160,"durability":100,"element":"Sangue","active":"Armazena sofrimento paranormal.","skill":"fortitude","bonus":5,"manual":true}'),
 (82,'Coroa do Instinto','Sangue',15000000,'Carmesim',3,1,'Espinhos que se curvam em direção à pele de quem a veste.','{"rarity":"Lendário","grams":510,"durability":100,"element":"Sangue","active":"Amplifica atributos físicos mediante consequências narrativas.","skill":"atletismo","bonus":5,"manual":true,"penaltySkill":"vontade","penalty":-2}'),
 (83,'Relógio sem Ponteiros','Morte',999900,'O_Coveiro',9,1,'O mostrador parado projeta sombras que giram sozinhas.','{"rarity":"Raro","grams":110,"durability":100,"element":"Morte","active":"Detecta distorções temporais.","skill":"ocultismo","bonus":5,"manual":true,"featured":true}'),
 (84,'Ampulheta Negra','Morte',4500000,'O_Coveiro',5,1,'A areia sobe pelo gargalo quando o observador pisca.','{"rarity":"Épico","grams":620,"durability":100,"element":"Morte","active":"Manipula a percepção do tempo.","skill":"iniciativa","bonus":5,"manual":true}'),
 (85,'Anel da Entropia','Morte',2800000,'O_Coveiro',2,0,'O metal apresenta séculos de desgaste a cada manhã.','{"rarity":"Amaldiçoado","grams":19,"durability":100,"element":"Morte","active":"Interfere na deterioração de objetos fictícios.","skill":"ciencias","bonus":5,"manual":true}'),
 (86,'Espiral de Obsidiana','Morte',3200000,'O_Coveiro',5,1,'Um sulco sem centro atravessa a superfície fria da pedra.','{"rarity":"Épico","grams":280,"durability":100,"element":"Morte","active":"Revela memórias de ambientes.","skill":"investigacao","bonus":5,"manual":true}'),
 (87,'Moeda dos Esquecidos','Morte',1750000,'O_Coveiro',9,0,'Dois rostos apagados aparecem em lados alternados da moeda.','{"rarity":"Raro","grams":14,"durability":100,"element":"Morte","active":"Permite acessar lembranças perdidas.","skill":"intuicao","bonus":5,"manual":true}'),
 (88,'Fotografia Póstuma','Morte',1200000,'O_Coveiro',9,0,'Uma fotografia desbotada de pessoas que jamais posaram juntas.','{"rarity":"Raro","grams":5,"durability":100,"element":"Morte","active":"Revela fragmentos de acontecimentos passados.","skill":"investigacao","bonus":5,"manual":true}'),
 (89,'Diário do Amanhã','Morte',8500000,'O_Coveiro',3,1,'As páginas amanhecem preenchidas com a caligrafia de seu dono.','{"rarity":"Lendário","grams":350,"durability":100,"element":"Morte","active":"Apresenta possíveis acontecimentos futuros.","skill":"iniciativa","bonus":5,"manual":true}'),
 (90,'Fragmento da Eternidade','Morte',25000000,'O_Colecionador',1,0,'Lascas de um segundo que nunca terminou, suspensas em resina.','{"rarity":"Mítico","grams":43,"durability":100,"element":"Morte","active":"Produz uma anomalia temporal.","skill":"reflexos","bonus":5,"manual":true,"penaltySkill":"vontade","penalty":-2}'),
 (91,'Pendrive Anômalo','Energia',750000,'NULL_404',9,0,'Os contatos emitem uma luz diferente a cada leitura.','{"rarity":"Raro","grams":40,"durability":100,"element":"Energia","active":"Contém arquivos que mudam constantemente.","skill":"tecnologia","bonus":5,"manual":true,"featured":true}'),
 (92,'Bateria Infinita','Energia',1900000,'NULL_404',9,1,'A carga sobe quando o aparelho é desligado.','{"rarity":"Raro","grams":315,"durability":100,"element":"Energia","active":"Mantém dispositivos virtuais carregados.","skill":"tecnologia","bonus":5,"manual":true}'),
 (93,'Rádio do Caos','Energia',1350000,'CHAOS.exe',9,1,'Um rádio sem frequência fixa sintoniza conversas de outra realidade.','{"rarity":"Raro","grams":900,"durability":100,"element":"Energia","active":"Capta transmissões sobrenaturais.","skill":"percepcao","bonus":5,"manual":true}'),
 (94,'Smartphone Corrompido','Energia',3500000,'NULL_404',2,1,'Uma tela rachada insiste em exibir conversas ainda não iniciadas.','{"rarity":"Amaldiçoado","grams":190,"durability":100,"element":"Energia","active":"Comunica-se com entidades digitais.","skill":"ocultismo","bonus":5,"manual":true,"manifest":"glitch"}'),
 (95,'Dado da Probabilidade','Energia',5000000,'CHAOS.exe',5,0,'As faces trocam de número enquanto o dado está no ar.','{"rarity":"Épico","grams":60,"durability":100,"element":"Energia","active":"Permite uma nova rolagem conforme regras do mestre."}'),
 (96,'Óculos de Interferência','Energia',2700000,'CHAOS.exe',5,0,'As lentes refletem contornos que não existem na sala.','{"rarity":"Épico","grams":32,"durability":100,"element":"Energia","active":"Revela anomalias invisíveis.","skill":"percepcao","bonus":5,"manual":true}'),
 (97,'Processador Impossível','Energia',4200000,'NULL_404',5,0,'Um circuito mais extenso que a placa que o sustenta.','{"rarity":"Épico","grams":25,"durability":100,"element":"Energia","active":"Concede bônus em testes narrativos de Tecnologia.","skill":"tecnologia","bonus":5,"manual":true}'),
 (98,'Núcleo do Caos','Energia',18000000,'UNKNOWN',1,1,'Arcos violetas percorrem uma esfera que nunca toca o chão.','{"rarity":"Desconhecido","grams":380,"durability":100,"element":"Energia","active":"Provoca acontecimentos paranormais aleatórios.","skill":"iniciativa","bonus":5,"manual":true,"penaltySkill":"vontade","penalty":-2,"manifest":"glitch"}'),
 (99,'Livro sem Autor','Conhecimento',1500000,'O_Escriba',9,1,'Não há título na lombada, apenas o nome do último leitor.','{"rarity":"Raro","grams":400,"durability":100,"element":"Conhecimento","active":"Revela informações ocultas.","skill":"investigacao","bonus":5,"manual":true,"featured":true}'),
 (100,'Máscara do Observador','Conhecimento',3800000,'O_Escriba',5,1,'Pequenas pupilas douradas seguem a fala de cada interlocutor.','{"rarity":"Épico","grams":340,"durability":100,"element":"Conhecimento","active":"Permite identificar inconsistências narrativas.","skill":"intuicao","bonus":5,"manual":true}'),
 (101,'Caneta da Verdade','Conhecimento',1250000,'O_Escriba',9,0,'A tinta continua a escrever depois de a mão parar.','{"rarity":"Raro","grams":22,"durability":100,"element":"Conhecimento","active":"Registra mensagens sobrenaturais.","skill":"diplomacia","bonus":5,"manual":true}'),
 (102,'Lente do Infinito','Conhecimento',2400000,'O_Escriba',5,0,'Os riscos no cristal formam letras contra a luz.','{"rarity":"Épico","grams":50,"durability":100,"element":"Conhecimento","active":"Revela inscrições ocultas.","skill":"investigacao","bonus":5,"manual":true}'),
 (103,'Chave Dourada','Conhecimento',3000000,'O_Escriba',5,0,'Os dentes se reorganizam diante de fechaduras marcadas.','{"rarity":"Épico","grams":38,"durability":100,"element":"Conhecimento","active":"Desbloqueia passagens paranormais específicas.","skill":"crime","bonus":5,"manual":true}'),
 (104,'Pergaminho Proibido','Conhecimento',5500000,'O_Escriba',5,1,'O lacre conserva a impressão de uma mão desconhecida.','{"rarity":"Épico","grams":100,"durability":100,"element":"Conhecimento","active":"Contém um ritual definido pelo mestre.","skill":"ocultismo","bonus":5,"manual":true}'),
 (105,'Espelho das Memórias','Conhecimento',7500000,'O_Escriba',3,1,'O reflexo reproduz gestos esquecidos de quem se aproxima.','{"rarity":"Lendário","grams":350,"durability":100,"element":"Conhecimento","active":"Revela lembranças esquecidas.","skill":"intuicao","bonus":5,"manual":true}'),
 (106,'Grimório da Onisciência','Conhecimento',35000000,'O_Colecionador',1,1,'As margens acumulam notas de pessoas que ainda não nasceram.','{"rarity":"Mítico","grams":930,"durability":100,"element":"Conhecimento","active":"Desbloqueia conhecimentos extraordinários.","skill":"ocultismo","bonus":5,"manual":true,"penaltySkill":"vontade","penalty":-2}'),
 (107,'Caixa sem Fundo','Medo',7500000,'V0ID',1,1,'O interior excede todas as dimensões externas da caixa.','{"rarity":"Desconhecido","grams":350,"durability":100,"element":"Medo","active":"Armazena objetos em um espaço anômalo.","carry":10}'),
 (108,'Fotografia Impossível','Medo',9000000,'03:33',3,0,'A cena muda sempre que alguém olha para outra direção.','{"rarity":"Lendário","grams":5,"durability":100,"element":"Medo","active":"Exibe acontecimentos que ainda não ocorreram.","skill":"iniciativa","bonus":5,"manual":true}'),
 (109,'Telefone dos Mortos','Medo',12000000,'03:33',3,1,'O telefone toca sem estar ligado a qualquer linha.','{"rarity":"Lendário","grams":940,"durability":100,"element":"Medo","active":"Permite receber chamadas de NPCs falecidos.","skill":"religiao","bonus":5,"manual":true,"manifest":"phantom"}'),
 (110,'Máscara sem Rosto','Medo',15000000,'03:33',2,1,'Uma superfície lisa que parece familiar a todos, exceto ao portador.','{"rarity":"Amaldiçoado","grams":330,"durability":100,"element":"Medo","active":"Oculta a identidade narrativa do usuário.","skill":"enganacao","bonus":5,"manual":true}'),
 (111,'Espelho do Outro Lado','Medo',20000000,'03:33',3,1,'O vidro embaça do lado oposto ao observador.','{"rarity":"Lendário","grams":680,"durability":100,"element":"Medo","active":"Revela manifestações ocultas.","skill":"percepcao","bonus":5,"manual":true,"featured":true}'),
 (112,'Relógio do Fim','Medo',33333300,'03:33',1,0,'Os dígitos diminuem mesmo quando o mecanismo está desmontado.','{"rarity":"Mítico","grams":82,"durability":100,"element":"Medo","active":"Apresenta uma contagem regressiva misteriosa.","skill":"vontade","bonus":5,"manual":true,"manifest":"clock"}'),
 (113,'Fragmento do Outro Lado','Medo',50000000,'V0ID',1,0,'Uma superfície branca sem bordas definidas e de temperatura variável.','{"rarity":"Desconhecido","grams":8,"durability":100,"element":"Medo","active":"Produz efeitos desconhecidos.","skill":"ocultismo","bonus":5,"manual":true,"penaltySkill":"vontade","penalty":-2}'),
 (114,'A Última Página','Medo',100000000,'UNKNOWN',1,0,'A folha traz um ponto final que muda de lugar ao ser observada.','{"rarity":"Desconhecido","grams":1,"durability":100,"element":"Medo","active":"Revela uma verdade fundamental da campanha.","skill":"investigacao","bonus":5,"manual":true,"penaltySkill":"vontade","penalty":-2}'),
 (115,'Dossiê de NPC','Informações',250000,'SemRosto',9,0,'Histórico de um NPC escolhido pelo mestre com vínculos e pistas de interesse.','{"rarity":"Raro","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (116,'Relatório paranormal confidencial','Informações',500000,'SemRosto',9,0,'Relato de ocorrência com trechos reservados para a investigação atual.','{"rarity":"Raro","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (117,'Localização de uma entidade','Informações',1500000,'SemRosto',9,0,'Coordenadas narrativas e uma janela de atividade estabelecida pelo mestre.','{"rarity":"Raro","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (118,'Documentos de uma organização secreta','Informações',2500000,'SemRosto',5,0,'Conjunto de atas e correspondências de uma organização da campanha.','{"rarity":"Épico","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (119,'Mapa de instalação abandonada','Informações',850000,'SemRosto',9,0,'Planta anotada com acessos antigos e setores interditados.','{"rarity":"Raro","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (120,'Gravação de um incidente paranormal','Informações',1200000,'SemRosto',9,0,'Registro sonoro fictício de um incidente escolhido pelo mestre.','{"rarity":"Raro","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (121,'Identificação de artefato amaldiçoado','Serviços',750000,'SemRosto',9,0,'Parecer de um especialista sobre a procedência de um artefato da mesa.','{"rarity":"Raro","grams":0,"durability":0,"skill":"ocultismo","bonus":5,"manual":true,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (122,'Tradução de manuscrito paranormal','Serviços',600000,'O_Escriba',9,0,'Transcrição comentada dos símbolos de um documento da investigação.','{"rarity":"Raro","grams":0,"durability":0,"skill":"artes","bonus":5,"manual":true,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (123,'Acesso a uma biblioteca oculta','Serviços',4500000,'O_Escriba',5,0,'Credencial narrativa para consultar o acervo reservado da campanha.','{"rarity":"Épico","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}'),
 (124,'Informação sobre uma relíquia','Informações',10000000,'O_Colecionador',3,0,'Nota de procedência com o último paradeiro conhecido de uma relíquia.','{"rarity":"Lendário","grams":0,"durability":0,"active":"O mestre define o conteúdo ou serviço entregue na cena."}')
on conflict(sku) do update set title=excluded.title,category=excluded.category,price=excluded.price,seller=excluded.seller,
 stock=excluded.stock,weight=excluded.weight,description=excluded.description,spec=excluded.spec;

create function limiar_private.shop_seed(c uuid,restore boolean default false) returns void language plpgsql set search_path='' as $$
begin
 insert into limiar_private.shop_vendors select c,x.* from (values
 ('Limiar Store','Equipamentos de campo','Fornecimento regular de equipamentos, vestuário e provisões.',4.8),
 ('NULL_404','Tecnologia paranormal','Conserta circuitos que ainda não foram inventados.',4.6),
 ('O_Coveiro','Artefatos de Morte','Recolhe objetos que resistiram ao próprio fim.',4.7),
 ('Carmesim','Artefatos de Sangue','Negocia peças vivas mantidas em redomas.',4.4),
 ('V0ID','Objetos desconhecidos','Não responde perguntas sobre a procedência dos lotes.',3.8),
 ('O_Escriba','Conhecimento e manuscritos','Cataloga línguas ausentes dos arquivos oficiais.',4.9),
 ('CHAOS.exe','Artefatos de Energia','Suas mensagens chegam em frequências instáveis.',4.2),
 ('O_Colecionador','Relíquias raras','Guarda uma ficha para cada peça de sua coleção.',4.9),
 ('SemRosto','Informações confidenciais','Entrega arquivos sob um nome diferente a cada dia.',4.5),
 ('03:33','Artefatos de Medo','O relógio para no instante da entrega.',4.1),
 ('UNKNOWN','Produtos misteriosos','Sela os pacotes com um símbolo sem tradução.',3.7)
 ) x on conflict do nothing;
 -- Uma restauração explícita conserva o histórico, os produtos personalizados e os leilões em curso.
 insert into limiar_private.mobile_goods as g(campaign,sku,deep,title,category,price,seller,stock,weight,description,spec,discount,coupon,delay,secret,scam)
 select c,sku,sku>74,title,category,price,seller,stock,weight,description,spec,
  case when spec ? 'featured' then 10 else 0 end,case when spec ? 'featured' then 'LIMIAR10' else '' end,0,'',false
 from limiar_private.shop_defaults
 on conflict(campaign,sku) do update set title=excluded.title,category=excluded.category,price=excluded.price,
 seller=excluded.seller,stock=excluded.stock,weight=excluded.weight,description=excluded.description,spec=excluded.spec,
 rev=g.rev+1,active=true,removed=false,audience='{}',discount=excluded.discount,coupon=excluded.coupon,auction=false,
 deadline=null,delay=0,secret='',scam=false,install=null,image=null,replenish_at=null
 where restore and not g.auction and g.install is null;
 if restore then
  update limiar_private.mobile_interest i set permit=null,accepted=null,proposed=null,reply=null from limiar_private.mobile_goods g
   where g.campaign=c and g.sku is not null and not g.auction and g.install is null and i.goods=g.id;
 end if;
end $$;
create function limiar_private.shop_start() returns trigger language plpgsql security definer set search_path='' as $$
begin perform limiar_private.shop_seed(new.id); return new; end $$;
create trigger shop_campaign_created after insert on public.campaigns for each row execute function limiar_private.shop_start();
select limiar_private.shop_seed(id) from public.campaigns;

create function limiar_private.shop_refresh(c uuid) returns void language sql set search_path='' as $$
 update limiar_private.mobile_goods set stock=greatest(stock,(spec->>'refill')::int),rev=rev+1,
  replenish_at=now()+make_interval(hours=>(spec->>'hours')::int)
 where campaign=c and active and not removed and not auction and replenish_at<=now()
$$;

create function limiar_private.shop_visible(d limiar_private.devices,g limiar_private.mobile_goods) returns boolean
language sql immutable set search_path='' as $$
 select g.active and not g.removed and g.campaign=d.campaign and (cardinality(g.audience)=0 or d.id=any(g.audience))
$$;

create function limiar_private.shop_effects(s jsonb) returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',k,'target','skill','key',s->>k,'op','add','value',(s->>n)::int,
   'manual',coalesce((s->>'manual')::boolean,false),'equipped',not coalesce((s->>'manual')::boolean,false),'stack',false)),'[]')
 from (values('skill','bonus'),('penaltySkill','penalty')) e(k,n)
 where coalesce(s->>k,'')<>'' and coalesce((s->>n)::int,0)<>0
$$;

create function limiar_private.shop_validate(s jsonb) returns void language plpgsql immutable set search_path='' as $$
declare k text;
begin
 if jsonb_typeof(s) is distinct from 'object' or octet_length(s::text)>5000 or
   s-array['grams','durability','rarity','active','passive','needs','element','skill','bonus','penalty','penaltySkill','manual','carry','vehicle','consumable',
    'special','mystery','nex','manifest','hours','refill','sale','featured']<>'{}' or
   coalesce(s->>'rarity','Comum') not in ('Comum','Incomum','Raro','Épico','Lendário','Mítico','Amaldiçoado','Desconhecido') or
   coalesce(s->>'manifest','') not in ('','glitch','noise','clock','phantom','fault','boot','notice') or
   (s->>'nex')::int not between 0 and 100 or (s->>'sale')::int not between 0 and 95 or (s->>'grams')::int not between 0 and 99999999 or
   (s->>'durability')::int not between 0 and 99999 or (s->>'carry')::int not between -99 and 999 or
   (s->>'bonus')::int not between 0 and 99 or (s->>'penalty')::int not between -99 and 0 or
   (s->>'hours')::int not between 0 and 8760 or ((s->>'hours')::int>0 and coalesce((s->>'refill')::int,0) not between 1 and 9999) or
   exists(select from jsonb_each(s) p where case when p.key in ('grams','durability','nex','sale','carry','bonus','penalty','hours','refill') then jsonb_typeof(p.value)<>'number'
    when p.key in ('manual','special','mystery','vehicle','consumable','featured') then jsonb_typeof(p.value)<>'boolean'
    else jsonb_typeof(p.value)<>'string' or length(p.value::text)>602 end)
 then raise exception 'phone_invalid';end if;
 foreach k in array array['skill','penaltySkill'] loop
   if coalesce(s->>k,'') not in ('','acrobacia','adestramento','artes','atletismo','atualidades','ciencias','crime','diplomacia','enganacao','fortitude',
    'furtividade','iniciativa','intimidacao','intuicao','investigacao','luta','medicina','ocultismo','percepcao','pilotagem','pontaria','profissao','reflexos',
    'religiao','sobrevivencia','tatica','tecnologia','vontade') then raise exception 'phone_invalid';end if;
 end loop;
end $$;

create or replace function limiar_private.mobile_capacity(d limiar_private.devices,extra int,extra_weight bigint) returns void language plpgsql set search_path='' as $$
declare ch jsonb; bag jsonb; used numeric; cap numeric; waiting int; pending bigint;
begin
 select data into ch from public.characters where id=d.agent and owner_id=auth.uid() for update;
 if not found or jsonb_typeof(ch)<>'object' then raise exception 'phone_denied';end if;
 bag:=coalesce(ch->'inventory','[]');
 if jsonb_typeof(bag)<>'array' then raise exception 'phone_invalid';end if;
 select count(*),coalesce(sum(weight*quantity),0) into waiting,pending from limiar_private.mobile_orders
  where device=d.id and delivered is null and refunded is null and install is null and not scam and spec->>'vehicle' is distinct from 'true';
 with stock as (
   select distinct on (coalesce(nullif(i->>'id',''),'#'||pos)) i from jsonb_array_elements(bag) with ordinality v(i,pos)
   order by coalesce(nullif(i->>'id',''),'#'||pos),pos
 ), weapons as (
   select distinct on (coalesce(nullif(i->>'id',''),'#'||pos)) i from jsonb_array_elements(ch->'attacks') with ordinality v(i,pos)
   order by coalesce(nullif(i->>'id',''),'#'||pos),pos
 )
 select round(coalesce((select sum(greatest(0,(i->>'weight')::numeric)*greatest(0,coalesce((i->>'quantity')::int,1)
     -coalesce((ch->'combat'->'used'->>(i->>'id'))::int,0))) from stock),0)
   +coalesce((select sum(greatest(0,(i->>'spaces')::numeric)) from weapons),0),2) into used;
 cap:=limiar_private.mobile_strength(ch,'FOR')*5;
 if exists(select from jsonb_array_elements(ch->'abilities') a where a#>>'{power,key}'='inventario-otimizado' and limiar_private.mobile_eligible(ch,a))
   then cap:=cap+limiar_private.mobile_strength(ch,'INT')*5;end if;
 cap:=cap+coalesce((ch->>'loadAdjustment')::numeric,nullif((ch->>'capacity')::numeric,5)-cap,0);
 with bonuses as (
   select key as item,value as data,0 as pos from jsonb_each(ch#>'{combat,equipment}')
   union all select coalesce(nullif(i->>'id',''),'#'||n),i,n from jsonb_array_elements(ch->'abilities') with ordinality a(i,n)
 )
 select greatest(0,round(cap+coalesce(sum(least(999,greatest(-99,coalesce((data->>'carryBonus')::numeric,0)))),0),2)) into cap
   from (select distinct on (item) data from bonuses order by item,pos) t;
 if jsonb_array_length(bag)+waiting+extra>300 or extra_weight+pending>0 and used+pending+extra_weight>cap then raise exception 'bag_full';end if;
end $$;

create or replace function limiar_private.mobile_deliver(d limiar_private.devices,o limiar_private.mobile_orders) returns void
language plpgsql set search_path='' as $$
begin
 if o.scam or o.spec->>'vehicle'='true' then null;
 elsif o.install is not null then
   if not exists(select from limiar_private.device_apps where campaign=d.campaign and id=o.install and kind='app') then raise exception 'phone_conflict';end if;
   update limiar_private.devices set installed=array_append(array_remove(installed,o.install),o.install) where id=d.id;
 else
   perform limiar_private.mobile_capacity(d,0,0);
   update public.characters set data=jsonb_set(data,'{inventory}',coalesce(data->'inventory','[]')||jsonb_build_array(
     jsonb_build_object('id',o.id,'name',o.title,'schema',2,'quantity',o.quantity,'weight',o.weight,'category','I',
     'effects',limiar_private.shop_effects(o.spec),'carryBonus',coalesce((o.spec->>'carry')::int,0),
     'consumable',case when o.spec->>'consumable'='true' then 'sim' else '' end,
     'notes',concat_ws(' · ',o.seller,o.spec->>'rarity',o.spec->>'element',o.spec->>'passive',o.spec->>'active',o.spec->>'needs',nullif(o.secret,''))))) where id=d.agent;
   if not found then raise exception 'phone_conflict';end if;
 end if;
 if nullif(o.spec->>'manifest','') is not null then
   insert into limiar_private.device_events(device,kind,body,intensity,frequency,starts,ends)
   values(d.id,o.spec->>'manifest','Sinal recebido · '||o.title,35,5,now(),now()+interval '25 seconds');
 end if;
 update limiar_private.mobile_orders set delivered=now() where id=o.id;
end $$;

create or replace function limiar_private.mobile_reverse(d limiar_private.devices,o limiar_private.mobile_orders,reason text)
returns void language plpgsql set search_path='' as $$
declare bag jsonb; item jsonb;
begin
 if o.refunded is not null or o.device<>d.id then raise exception 'phone_conflict';end if;
 if o.delivered is not null and not o.scam and o.spec->>'vehicle' is distinct from 'true' then
   if o.install is not null then update limiar_private.devices set installed=array_remove(installed,o.install) where id=d.id;
   else
     select data->'inventory' into bag from public.characters where id=d.agent for update;
     select i into item from jsonb_array_elements(bag) i where i->>'id'=o.id::text;
     if not found or (item->>'quantity')::int is distinct from o.quantity or item->>'name' is distinct from o.title or
       exists(select from public.characters ch where ch.id=d.agent and (ch.data#>'{combat,equipment}' ? o.id::text or ch.data#>'{combat,activeItems}' ? o.id::text
        or coalesce((ch.data#>'{combat,used}'->>o.id::text)::int,0)>0)) or
       (select count(*) from jsonb_array_elements(bag) i where i->>'id'=o.id::text)<>1 then raise exception 'refund_changed';end if;
     update public.characters set data=jsonb_set(data,'{inventory}',coalesce((select jsonb_agg(i order by pos) from jsonb_array_elements(bag)
       with ordinality a(i,pos) where (i->>'id') is distinct from o.id::text),'[]')) where id=d.agent;
   end if;
 end if;
 update limiar_private.mobile_orders set refunded=now() where id=o.id;
 update limiar_private.mobile_goods set stock=least(9999,stock+o.quantity),rev=rev+1 where id=o.goods;
 perform limiar_private.mobile_log(d.id,o.cents,reason||' · '||o.title,gen_random_uuid(),true);
end $$;

create or replace function limiar_private.mobile_wallet(d limiar_private.devices,op text,v jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare target limiar_private.devices; cents bigint:=(v->>'cents')::bigint; token uuid:=(v->>'nonce')::uuid;
 title text:=left(coalesce(nullif(v->>'title',''),'Transferência'),80); delta bigint;
begin
 if op='m2_wallet' then
   update limiar_private.devices set fin_seen=now() where id=d.id and exists(select from limiar_private.os_ledger l where l.device=d.id and l.at>d.fin_seen);
   return jsonb_build_object('balance',d.credits*100+d.coins,'reserve',d.reserve,'blocked',d.blocked_bank,'self',d.self_bank,
    'log',limiar_private.mobile_statement(d.id),'accounts',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'name',z.npc,'number',z.number))
       from limiar_private.devices z where z.campaign=d.campaign and z.npc is not null and
       exists(select from limiar_private.app_records a where a.device=z.id and a.category='card' and a.data->>'business'='true')),'[]'));
 end if;
 if cents is null or cents not between 0 and 100000000000 or d.blocked_bank then raise exception 'phone_denied';end if;
 if op='m2_self' and d.self_bank then
   perform limiar_private.mobile_log(d.id,cents-d.credits*100-d.coins,'Saldo ajustado pelo agente',token);
 elsif op='m2_reserve' and cents>0 then
   delta:=case when (v->>'withdraw')::boolean then -cents else cents end;
   if d.reserve+delta<0 then raise exception 'os_funds';end if;
   update limiar_private.devices set reserve=reserve+delta where id=d.id;
   perform limiar_private.mobile_log(d.id,-delta,'Cofre · '||title,token);
 elsif op='m2_pay' and cents>0 then
   select z.* into target from limiar_private.devices z join limiar_private.phone_users(d.campaign) u on u.id=z.id
    where z.campaign=d.campaign and z.id<>d.id and z.number=v->>'number'
    and (z.npc is null or exists(select from limiar_private.app_records a where a.device=z.id and a.category='card' and a.data->>'business'='true'));
   if not found or limiar_private.phone_blocked(target.id,d.id) then raise exception 'phone_denied';end if;
   perform limiar_private.mobile_log(d.id,-cents,title||' → '||target.number,token);
   perform limiar_private.mobile_log(target.id,cents,title||' ← '||d.number);
 else raise exception 'phone_denied';end if;
 perform limiar_private.phone_ping(d.campaign,array_remove(array[d.id,target.id],null));
 return jsonb_build_object('id',token);
end $$;

create function limiar_private.shop_message(old_messages jsonb,from_vendor boolean,body text,cents bigint)
returns jsonb language sql stable set search_path='' as $$
 select (case when jsonb_array_length(old_messages)>=20 then old_messages-0 else old_messages end)
 || jsonb_build_array(jsonb_build_object('seller',from_vendor,'text',body,'at',now(),'cents',cents))
$$;
create or replace function limiar_private.mobile_manager(c uuid,op text,v jsonb) returns jsonb language plpgsql set search_path='' as $$
declare d limiar_private.devices; o limiar_private.mobile_orders; g limiar_private.mobile_goods;ids uuid[];
 ref uuid:=(v->>'id')::uuid; target uuid; amount bigint:=(v->>'cents')::bigint; k text:=v->>'mode';
 note text:=left(coalesce(nullif(btrim(v->>'label'),''),'Ajuste do mestre'),100); delta bigint; x jsonb; features jsonb:=coalesce(v->'spec','{}'); permitted uuid[]; cmd text:=v->>'command';
begin
 if op='m2_admin' then
   perform limiar_private.shop_refresh(c);
   return jsonb_build_object('accounts',coalesce((select jsonb_agg(jsonb_build_object('id',z.id,'balance',z.credits*100+z.coins,'reserve',z.reserve,
     'blocked',z.blocked_bank,'self',z.self_bank,'log',case when z.id=ref then limiar_private.mobile_statement(z.id) end,
     'rules',coalesce((select jsonb_agg(to_jsonb(t)) from limiar_private.mobile_repeat t where t.device=z.id),'[]')))
     from limiar_private.devices z join limiar_private.phone_users(c) u on u.id=z.id where z.campaign=c and z.npc is null),'[]'),
     'sellers',coalesce((select jsonb_agg(to_jsonb(a)-'campaign' order by a.name) from limiar_private.shop_vendors a where a.campaign=c),'[]'),
     'requests',coalesce((select jsonb_agg(jsonb_build_object('goods',i.goods,'device',i.device,'title',p.title)) from limiar_private.mobile_interest i
       join limiar_private.mobile_goods p on p.id=i.goods where p.campaign=c and p.active and i.permit='pending'),'[]'),
     'products',coalesce((select jsonb_agg(to_jsonb(p) order by p.title) from limiar_private.mobile_goods p where campaign=c and not removed),'[]'),
     'apps',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title)) from limiar_private.device_apps where campaign=c and kind='app'),'[]'),
     'orders',coalesce((select jsonb_agg(to_jsonb(q)) from (select a.* from limiar_private.mobile_orders a join limiar_private.devices z on z.id=a.device
       where z.campaign=c order by a.cancellation and a.refunded is null desc,a.created desc limit 250) q),'[]'),
     'offers',coalesce((select jsonb_agg(to_jsonb(i)) from limiar_private.mobile_interest i join limiar_private.mobile_goods p on p.id=i.goods
       where p.campaign=c and i.proposed is not null),'[]'));
 elsif op='m2_adjust' then
   ids:=limiar_private.os_targets(c,v->'targets');
   if cardinality(ids)<1 then raise exception 'phone_invalid';end if;
   foreach target in array ids loop
    select * into strict d from limiar_private.devices where id=target and campaign=c and npc is null for update;
    if k='block' or k='self' then
      update limiar_private.devices set blocked_bank=case when k='block' then (v->>'on')::boolean else blocked_bank end,
         self_bank=case when k='self' then (v->>'on')::boolean else self_bank end where id=target;
    elsif k='stop' then delete from limiar_private.mobile_repeat where id=ref and device=target;
    elsif amount between 0 and 100000000000 then
     if k in ('income','expense') and amount>0 then
       if (select count(*) from limiar_private.mobile_repeat where device=target)>=12 then raise exception 'phone_limit';end if;
       insert into limiar_private.mobile_repeat(device,label,cents,days,due) values(target,note,case when k='income' then amount else -amount end,
          (v->>'days')::int,now()+make_interval(days=>(v->>'days')::int));
     elsif k in ('add','take','set') then
       delta:=case when k='set' then amount-d.credits*100-d.coins when k='take' then -amount else amount end;
       perform limiar_private.mobile_log(target,delta,note,gen_random_uuid(),true);
     else raise exception 'phone_invalid';end if;
    else raise exception 'phone_invalid';end if;
   end loop;
 elsif op='m2_product' then
   if cmd='seed' then
     perform limiar_private.shop_seed(c,coalesce((v->>'restore')::boolean,false));
   elsif cmd='seller' then
     if not exists(select from limiar_private.shop_vendors where campaign=c and name=btrim(v->>'name'))
        and (select count(*) from limiar_private.shop_vendors where campaign=c)>=100 then raise exception 'phone_limit';end if;
     insert into limiar_private.shop_vendors values(c,btrim(v->>'name'),v->>'specialty',v->>'bio',(v->>'reputation')::numeric)
     on conflict(campaign,name) do update set bio=excluded.bio,specialty=excluded.specialty,reputation=excluded.reputation;
   elsif cmd='permit' then
     update limiar_private.mobile_interest i set permit=case when (v->>'on')::boolean then 'approved' else 'denied' end
       where goods=ref and device=(v->>'device')::uuid and permit='pending'
       and exists(select from limiar_private.mobile_goods p where p.id=ref and campaign=c and p.active and not p.removed);
     if not found then raise exception 'phone_conflict';end if;
   elsif cmd='remove' then
     update limiar_private.mobile_goods set removed=true,active=false,rev=rev+1 where id=ref and campaign=c and rev=(v->>'rev')::int
       and not exists(select from limiar_private.mobile_orders where goods=ref and refunded is null and delivered is null);
     if not found then raise exception 'phone_conflict';end if;
   else
   perform limiar_private.shop_validate(features);
   permitted:=limiar_private.os_targets(c,coalesce(v->'audience','[]'));
   if features->>'vehicle'='true' and v->>'install' is not null or (v->>'auction')::boolean and coalesce((features->>'hours')::int,0)>0
     or amount is null or amount not between 1 and 100000000000 then raise exception 'phone_invalid';end if;
   if ref is not null then
     select * into g from limiar_private.mobile_goods where id=ref and campaign=c for update;
     if not found or g.removed or g.deep is distinct from (v->>'deep')::boolean or g.rev is distinct from (v->>'rev')::int or exists(select from limiar_private.mobile_interest where goods=ref and bid is not null)
       then raise exception 'phone_conflict';end if;
     if (v->>'stock')::int+(select coalesce(sum(quantity),0) from limiar_private.mobile_orders where goods=ref and refunded is null)
       >(case when (v->>'auction')::boolean then 1 else 9999 end) then raise exception 'phone_limit';end if;
   elsif (select count(*) from limiar_private.mobile_goods where campaign=c and sku is null and not removed)>=300 then raise exception 'phone_limit';end if;
   if v->>'image' is not null and not exists(select from limiar_private.device_files f join limiar_private.devices z on z.id=f.device
        where z.campaign=c and z.npc is not null and f.id=(v->>'image')::uuid and f.mime like 'image/%') then raise exception 'phone_denied';end if;
   if v->>'install' is not null and not exists(select from limiar_private.device_apps where campaign=c and id=(v->>'install')::uuid and kind='app') then raise exception 'phone_denied';end if;
   if (v->>'auction')::boolean and (v->>'deadline')::timestamptz<=now() then raise exception 'phone_invalid';end if;
   if not (v->>'active')::boolean and exists(select from limiar_private.mobile_orders where goods=ref and delivered is null and refunded is null) then raise exception 'phone_conflict';end if;
   insert into limiar_private.mobile_goods(id,campaign,title,category,description,seller,deep,active,image,install,price,stock,weight,discount,coupon,deadline,auction,delay,secret,scam)
    values(coalesce(ref,gen_random_uuid()),c,v->>'title',v->>'category',coalesce(v->>'description',''),v->>'seller',
      (v->>'deep')::boolean,coalesce((v->>'active')::boolean,true),(v->>'image')::uuid,(v->>'install')::uuid,amount,
      (v->>'stock')::int,coalesce((v->>'weight')::int,0),coalesce((v->>'discount')::int,0),upper(left(btrim(coalesce(v->>'coupon','')),32)),
      (v->>'deadline')::timestamptz,coalesce((v->>'auction')::boolean,false),coalesce((v->>'delay')::int,0),
      coalesce(v->>'secret',''),coalesce((v->>'scam')::boolean,false))
    on conflict(id) do update set rev=excluded.rev+g.rev,title=excluded.title,category=excluded.category,description=excluded.description,seller=excluded.seller,
     active=excluded.active,image=excluded.image,install=excluded.install,price=excluded.price,stock=excluded.stock,weight=excluded.weight,discount=excluded.discount,
     coupon=excluded.coupon,deadline=excluded.deadline,auction=excluded.auction,delay=excluded.delay,secret=excluded.secret,scam=excluded.scam
    returning id into ref;
   update limiar_private.mobile_goods set spec=features,audience=permitted,replenish_at=case when (features->>'hours')::int>0
      then now()+make_interval(hours=>(features->>'hours')::int) end where id=ref;
   update limiar_private.mobile_interest set accepted=null,proposed=null,reply=null,permit=null where goods=ref;
   end if;
 elsif op='m2_reply' then
   update limiar_private.mobile_interest i set answered_at=now(),messages=limiar_private.shop_message(i.messages,true,left(v->>'reply',300),amount),accepted=case when (v->>'on')::boolean then proposed end,reply=left(v->>'reply',300)
    where device=(v->>'device')::uuid and goods=ref and proposed=amount and exists(select from limiar_private.mobile_goods where id=ref and campaign=c and deep);
   if not found then raise exception 'phone_conflict';end if;
 elsif op='m2_refund' then
   select * into strict o from limiar_private.mobile_orders where id=ref for update;
   select * into strict d from limiar_private.devices where id=o.device and campaign=c for update;
   perform limiar_private.mobile_reverse(d,o,'Estorno autorizado');
 else raise exception 'phone_denied';end if;
 perform limiar_private.phone_ping(c,null);return jsonb_build_object('id',ref);
end $$;

create function limiar_private.shop_card(d limiar_private.devices,p limiar_private.mobile_goods) returns jsonb
language sql stable set search_path='' as $$
 select case when p.spec->>'mystery'='true' and not exists(select from limiar_private.mobile_orders h where h.device=d.id and h.goods=p.id
     and h.delivered is not null and not h.scam and h.refunded is null)
   then jsonb_build_object('title','Pacote lacrado','description','O conteúdo será identificado na entrega.','category','Desconhecido',
    'id',p.id,'seller',p.seller,'price',p.price,'weight',p.weight,'stock',p.stock,'rev',p.rev,'deep',p.deep,'delay',p.delay,
    'deadline',p.deadline,'auction',p.auction,'spec',jsonb_build_object('rarity','Desconhecido','mystery',true,'special',p.spec->'special',
      'nex',p.spec->'nex','sale',p.spec->'sale'))
   else to_jsonb(p)-array['secret','scam','discount','coupon','campaign','audience','removed'] end
$$;

create function limiar_private.shop_profiles(d limiar_private.devices,underground boolean) returns jsonb language sql stable set search_path='' as $$
 with names as (select distinct seller from limiar_private.mobile_goods p where p.campaign=d.campaign and p.deep=underground and limiar_private.shop_visible(d,p)
   union select name from limiar_private.shop_vendors where campaign=d.campaign and underground and name<>'Limiar Store'),
 history as (select h.seller,h.created,h.quantity,h.rating from limiar_private.mobile_orders h join limiar_private.devices a on h.device=a.id
   where a.campaign=d.campaign and h.deep=underground and h.delivered is not null and h.refunded is null)
 select coalesce(jsonb_agg(jsonb_build_object('name',n.seller,'specialty',coalesce(v.specialty,'Vendedor da campanha'),
   'bio',coalesce(v.bio,'Atendimento pelo catálogo.'),'reputation',coalesce((select round(avg(rating),1) from history where seller=n.seller),v.reputation),
   'sales',coalesce((select sum(quantity) from history where seller=n.seller),0),
   'months',(select jsonb_agg(t) from (select to_char(created,'MM/YYYY') as period,sum(quantity) as sold from history
      where seller=n.seller group by 1 order by max(created) desc limit 12) t)) order by n.seller),'[]')
 from names n left join limiar_private.shop_vendors v on v.campaign=d.campaign and v.name=n.seller
$$;
create or replace function limiar_private.mobile_shop(d limiar_private.devices,op text,v jsonb) returns jsonb language plpgsql set search_path='' as $$
<<shop>>
declare g limiar_private.mobile_goods; o limiar_private.mobile_orders; i limiar_private.mobile_interest;
 ref uuid:=(v->>'id')::uuid; deep boolean:=coalesce((v->>'deep')::boolean,false); qty int; price bigint; total bigint:=0;
 token uuid:=(v->>'nonce')::uuid; chosen uuid; top_bid bigint; amount bigint:=(v->>'cents')::bigint; cart jsonb:=v->'cart';
 line jsonb; pack jsonb:='[]'; matched boolean:=false; coupon text:=upper(btrim(coalesce(v->>'coupon',''))); slots int:=0; mass bigint:=0; nex int;
begin
 perform limiar_private.shop_refresh(d.campaign);
 select coalesce((data#>>'{progress,nex}')::int,0) into nex from public.characters where id=d.agent and owner_id=auth.uid();
 if not found then raise exception 'phone_denied';end if;
 if op='m2_shop' then
  if deep and exists(select from limiar_private.mobile_interest a where a.device=d.id and a.answered_at>d.deep_seen) then
    update limiar_private.devices set deep_seen=now() where id=d.id;
  end if;
  return jsonb_build_object('balance',case when d.os->'blocked' ? 'bank' then 0 else d.credits*100+d.coins end,'blocked',d.blocked_bank or d.os->'blocked' ? 'bank',
   'nex',nex,'sellers',limiar_private.shop_profiles(d,shop.deep),
   'garage',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'sku',t.sku,'quantity',t.quantity,'delivered',t.delivered,
      'cents',t.cents,'receipt',t.receipt,'seller',t.seller) order by t.delivered desc) from limiar_private.mobile_orders t
      where t.device=d.id and t.delivered is not null and not t.scam and t.refunded is null and t.spec->>'vehicle'='true' and t.deep=shop.deep),'[]'),
   'products',coalesce((select jsonb_agg(limiar_private.shop_card(d,p)||
     jsonb_build_object( 'promotion',case when p.coupon='LIMIAR10' and p.discount>0 and not p.auction and a.accepted is null then p.discount end,
      'mine',to_jsonb(a)-'device','top',b.bid,'winner',b.device=d.id,'rating',
      (select round(avg(h.rating),1) from limiar_private.mobile_orders h
        where h.goods=p.id and h.delivered is not null and h.refunded is null)) order by p.sku nulls first,p.title)
     from limiar_private.mobile_goods p left join limiar_private.mobile_interest a on a.goods=p.id and a.device=d.id
     left join lateral(select bid,device from limiar_private.mobile_interest where goods=p.id and bid is not null order by bid desc limit 1)b on true
     where p.campaign=d.campaign and p.deep=shop.deep and limiar_private.shop_visible(d,p)),'[]'),
    'orders',coalesce((select jsonb_agg((to_jsonb(q)-array['secret','scam','spec','sku','title'])||case when q.delivered is not null then jsonb_build_object('secret',q.secret,'scam',q.scam,'title',q.title,'spec',q.spec,'sku',q.sku) when q.spec->>'mystery'='true' then jsonb_build_object('title','Pacote lacrado') else jsonb_build_object('title',q.title) end) from (select * from limiar_private.mobile_orders where device=d.id and mobile_orders.deep=shop.deep order by created desc limit 150) q),'[]'));
 elsif op in ('m2_cancel','m2_rate') then
  update limiar_private.mobile_orders t set cancellation=case when op='m2_cancel' then true else cancellation end,
    rating=case when op='m2_rate' then (v->>'stars')::int else rating end
    where id=ref and device=d.id and t.deep=shop.deep and refunded is null and (op='m2_cancel' or delivered is not null);
  if not found then raise exception 'phone_denied';end if;
 elsif op in ('m2_image','m2_cart','m2_offer','m2_request') then
  select * into g from limiar_private.mobile_goods p where p.id=ref and campaign=d.campaign and p.deep=shop.deep and limiar_private.shop_visible(d,p);
  if not found then raise exception 'phone_denied';end if;
  if op='m2_image' then
   if not (limiar_private.shop_card(d,g) ? 'image') then raise exception 'phone_denied';end if;
   return (select jsonb_build_object('mime',mime,'content',encode(bytes,'base64')) from limiar_private.device_files where id=g.image);
  end if;
  insert into limiar_private.mobile_interest(device,goods) values(d.id,ref) on conflict do nothing;
  if op='m2_request' then
   if g.spec->>'special' is distinct from 'true' then raise exception 'phone_invalid';end if;
   update limiar_private.mobile_interest set permit='pending' where goods=ref and device=d.id and permit is distinct from 'approved';
  elsif op='m2_cart' then
   update limiar_private.mobile_interest set favorite=coalesce((v->>'favorite')::boolean,favorite),quantity=coalesce((v->>'quantity')::int,quantity) where goods=ref and device=d.id;
  elsif deep and amount between 1 and 100000000000 and g.stock>0 and (g.deadline is null or g.deadline>now()) and not d.blocked_bank then
    if g.auction then
     if amount<g.price or amount<=coalesce((select max(bid) from limiar_private.mobile_interest where goods=ref),0)
        or amount>d.credits*100+d.coins then raise exception 'phone_conflict';end if;
     update limiar_private.mobile_interest set bid=amount where goods=ref and device=d.id;
    else
     update limiar_private.mobile_interest set messages=limiar_private.shop_message(messages,false,left(v->>'note',300),amount),proposed=amount,accepted=null,note=left(v->>'note',300),reply=null where goods=ref and device=d.id;
    end if;
  else raise exception 'phone_denied';end if;
 elsif op in ('m2_quote','m2_buy') then
  if d.blocked_bank then raise exception 'bank_locked';end if;
  if jsonb_typeof(cart) is distinct from 'array' or jsonb_array_length(cart) not between 1 and 30
    or (select count(distinct (elem->>'id')::uuid) from jsonb_array_elements(cart) elem)<>jsonb_array_length(cart) then raise exception 'phone_invalid';end if;
  for line in select value from jsonb_array_elements(cart) order by value->>'id' loop
    select * into g from limiar_private.mobile_goods p where p.campaign=d.campaign and limiar_private.shop_visible(d,p) and p.deep=shop.deep and p.id=(line->>'id')::uuid for update;
    qty:=(line->>'quantity')::int;
    if not found or g.rev is distinct from (line->>'rev')::int or qty is null or qty not between 1 and 99 or g.stock<qty then raise exception 'phone_conflict';end if;
    select * into i from limiar_private.mobile_interest where device=d.id and goods=g.id;
    if nex<coalesce((g.spec->>'nex')::int,0) then raise exception 'shop_nex';end if;
    if g.spec->>'special'='true' and (i.permit is distinct from 'approved' or qty<>1) then raise exception 'shop_approval';end if;
    price:=coalesce(i.accepted,g.price);
    if not g.auction and i.accepted is null then price:=greatest(1,(price*(100-coalesce((g.spec->>'sale')::int,0))+50)/100);end if;
    if g.auction then
      select bid,device into top_bid,chosen from limiar_private.mobile_interest where goods=g.id and bid is not null order by bid desc limit 1;
      if chosen is distinct from d.id or g.deadline>now() then raise exception 'phone_denied';end if;
      price:=top_bid;
    elsif g.deadline<=now() then raise exception 'phone_conflict';
    elsif coupon<>'' and g.coupon=coupon and i.accepted is null then
      price:=greatest(1,(price*(100-g.discount)+50)/100);matched:=true;
    end if;
    if g.install is not null then
      if qty<>1 or g.install=any(d.installed) or exists(select from limiar_private.mobile_orders t where t.install=g.install and t.device=d.id and t.refunded is null)
         or exists(select from jsonb_array_elements(pack) j where j->>'install'=g.install::text) then raise exception 'phone_used';end if;
    elsif g.spec->>'vehicle'='true' then null;
    else slots:=slots+1;mass:=mass+g.weight*qty;end if;
    total:=total+price*qty;
    pack:=pack||jsonb_build_array(jsonb_build_object('id',g.id,'quantity',qty,'install',g.install,'cents',price*qty));
  end loop;
  if coupon<>'' and not matched then raise exception 'coupon_invalid';end if;
  if total>d.credits*100+d.coins then raise exception 'os_funds';end if;
  if slots>0 then perform limiar_private.mobile_capacity(d,slots,mass);end if;
  if op='m2_quote' then return jsonb_build_object('total',total,'lines',pack);end if;
  if amount is distinct from total then raise exception 'phone_conflict';end if;
  perform limiar_private.mobile_log(d.id,-total,case when deep then 'DeepWeb' else 'Limiar Store' end||' · '||jsonb_array_length(pack)||' produto(s)',token);
  for line in select value from jsonb_array_elements(pack) loop
    qty:=(line->>'quantity')::int;
    update limiar_private.mobile_goods set stock=stock-qty,rev=rev+1 where id=(line->>'id')::uuid returning * into strict g;
    insert into limiar_private.mobile_orders(device,goods,receipt,title,seller,quantity,cents,weight,install,secret,scam,deep,due,spec,sku)
     values(d.id,g.id,token,g.title,g.seller,qty,(line->>'cents')::bigint,g.weight,g.install,g.secret,g.scam,g.deep,now()+make_interval(mins=>g.delay),g.spec,g.sku) returning * into o;
    if g.delay=0 then perform limiar_private.mobile_deliver(d,o);end if;
    update limiar_private.mobile_interest set quantity=0,accepted=null,proposed=null,permit=null where device=d.id and goods=g.id;
  end loop;
 else raise exception 'phone_invalid';end if;
 perform limiar_private.phone_ping(d.campaign,case when op='m2_cart' then array[d.id] end);
 return jsonb_build_object('id',token,'total',total);
end $$;
do $$ declare fn regprocedure;
begin
 for fn in select p.oid::regprocedure from pg_catalog.pg_proc p
  where p.pronamespace='limiar_private'::regnamespace and left(p.proname,5)='shop_' loop
   execute format('revoke all on function %s from public,anon,authenticated',fn);
 end loop;
end $$;
