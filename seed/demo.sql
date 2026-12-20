-- Dados de demonstração (gerado por scripts/make-seed.ts). NÃO usar em produção.
INSERT INTO products (id,slug,category_id,title_pt,title_en,desc_pt,desc_en,area_m2,bedrooms,floors,status,featured,visibility,payment_model,deposit_percent,cover_key,price_minor,price_currency) VALUES ('p1','villa-premium','c1','Villa Premium','Premium Villa','Moradia de linhas contemporâneas com grandes envidraçados e espaços de estar abertos.','Contemporary villa with large glazing and open living areas.',245,4,2,'active',1,'both','full',NULL,'/img/sale1.jpg',6500000,'MZN');
INSERT INTO product_images VALUES ('p1i0','p1','/img/sale1.jpg',0);
INSERT INTO product_images VALUES ('p1i1','p1','/img/about.jpg',1);
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p1f0','p1','pdf','private/demo/sample.pdf');
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p1f1','p1','dwg','private/demo/sample.dwg');
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p1f2','p1','render3d','private/demo/sample-3d.jpg');
INSERT INTO products (id,slug,category_id,title_pt,title_en,desc_pt,desc_en,area_m2,bedrooms,floors,status,featured,visibility,payment_model,deposit_percent,cover_key,price_minor,price_currency) VALUES ('p2','casa-contemporanea','c1','Casa Contemporânea','Contemporary House','Casa de dois pisos com volumes marcados e interiores luminosos.','Two-storey house with bold volumes and bright interiors.',180,3,2,'active',1,'both','deposit',50,'/img/sale2.jpg',4500000,'MZN');
INSERT INTO product_images VALUES ('p2i0','p2','/img/sale2.jpg',0);
INSERT INTO product_images VALUES ('p2i1','p2','/img/about.jpg',1);
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p2f0','p2','pdf','private/demo/sample.pdf');
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p2f1','p2','dwg','private/demo/sample.dwg');
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p2f2','p2','render3d','private/demo/sample-3d.jpg');
INSERT INTO products (id,slug,category_id,title_pt,title_en,desc_pt,desc_en,area_m2,bedrooms,floors,status,featured,visibility,payment_model,deposit_percent,cover_key,price_minor,price_currency) VALUES ('p3','moradia-t3','c1','Moradia T3','3-Bedroom House','Moradia térrea compacta, pensada para lotes de média dimensão.','Compact single-storey house designed for mid-size plots.',150,3,1,'active',0,'both','full',NULL,'/img/proj1.jpg',3800000,'MZN');
INSERT INTO product_images VALUES ('p3i0','p3','/img/proj1.jpg',0);
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p3f0','p3','pdf','private/demo/sample.pdf');
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p3f1','p3','dwg','private/demo/sample.dwg');
INSERT INTO products (id,slug,category_id,title_pt,title_en,desc_pt,desc_en,area_m2,bedrooms,floors,status,featured,visibility,payment_model,deposit_percent,cover_key,price_minor,price_currency) VALUES ('p4','anteprojecto-moradia','c2','Anteprojecto de Moradia','Preliminary House Design','Estudo prévio para avaliar implantação, volumetria e áreas antes do projecto final.','Preliminary study to assess siting, massing and areas before the final design.',NULL,NULL,NULL,'active',0,'both','full',NULL,'/img/hero.jpg',1200000,'MZN');
INSERT INTO product_images VALUES ('p4i0','p4','/img/hero.jpg',0);
INSERT INTO product_files (id,product_id,kind,r2_key) VALUES ('p4f0','p4','pdf','private/demo/sample.pdf');
INSERT INTO portfolio (id,slug,title_pt,title_en,cover_key,sort) VALUES ('w1','habitacao-moderna','Habitação Moderna','Modern Living','/img/proj1.jpg',0);
INSERT INTO portfolio (id,slug,title_pt,title_en,cover_key,sort) VALUES ('w2','casa-contemporanea','Casa Contemporânea','Contemporary House','/img/proj2.jpg',1);
INSERT INTO articles (id,slug,title_pt,title_en,body_pt,body_en,cover_key,status,published_at) VALUES ('a1','erros-a-evitar-ao-projectar-a-casa','Erros que não pode cometer ao projectar a sua casa','Mistakes to avoid when designing your home','Projectar uma casa é uma decisão de longo prazo. Estes são os erros mais comuns e como evitá-los.

## 1. Ignorar o terreno
A orientação solar, os ventos dominantes e a drenagem condicionam o desenho. Projectar sem os conhecer leva a casas quentes, húmidas e caras de manter.

## 2. Definir o orçamento só no fim
O orçamento deve orientar o projecto desde o início, incluindo licenças, fiscalização e uma reserva para imprevistos.

## 3. Copiar um modelo sem o adaptar
Um modelo de projecto é um ponto de partida. Confirme sempre a implantação, as cotas e a regulamentação local antes de construir.

## 4. Esquecer o futuro
- Prever possibilidade de ampliação
- Deixar infra-estruturas acessíveis
- Pensar na eficiência energética e na ventilação natural','Designing a home is a long-term decision. Here are the most common mistakes and how to avoid them.

## 1. Ignoring the plot
Sun orientation, prevailing winds and drainage shape the design. Designing without them leads to hot, damp houses that are costly to maintain.

## 2. Setting the budget at the end
The budget should guide the design from the start, including permits, supervision and a contingency reserve.

## 3. Copying a model without adapting it
A project model is a starting point. Always confirm siting, levels and local regulations before building.

## 4. Forgetting the future
- Allow for future extensions
- Keep services accessible
- Plan for energy efficiency and natural ventilation','/img/about.jpg','active','2025-03-10');
INSERT INTO articles (id,slug,title_pt,title_en,body_pt,body_en,cover_key,status,published_at) VALUES ('a2','o-que-preparar-antes-de-contratar-um-arquitecto','O que preparar antes de contratar um arquitecto','What to prepare before hiring an architect','Chegar preparado poupa tempo e dinheiro. Antes da primeira reunião, reúna o seguinte.

## Documentos do terreno
Título de uso e aproveitamento da terra (DUAT), levantamento topográfico e planta de localização.

## Necessidades da família
- Número de quartos e casas de banho
- Espaços de trabalho ou comércio
- Hábitos do dia-a-dia

## Orçamento e prazos
Indique um intervalo realista de investimento e a data em que pretende iniciar a obra.','Arriving prepared saves time and money. Before the first meeting, gather the following.

## Plot documents
Land use title (DUAT), topographic survey and location plan.

## Your household''s needs
- Number of bedrooms and bathrooms
- Workspaces or retail areas
- Daily habits

## Budget and timing
Give a realistic investment range and the date you plan to start building.','/img/hero.jpg','active','2025-04-02');
