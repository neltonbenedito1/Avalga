# Administração (`/admin`)

## Primeiro acesso
1. Produção: defina o segredo `ADMIN_SETUP_TOKEN` (`wrangler secret put ADMIN_SETUP_TOKEN`) **antes** de publicar. Sem ele, o primeiro acesso fica bloqueado.
2. Abra `https://o-seu-site/admin`: aparece o formulário de criação do administrador (nome, email, palavra-passe de 10+ caracteres e o código de configuração). Em desenvolvimento (`.dev.vars`) o código não é exigido.
3. O site só pode ter **um proprietário** (garantido por índice único na base de dados). Depois do primeiro acesso, `/admin` só mostra o login.

## Segurança e isolamento
- Sessão própria: cookie `avalga_admin_sid`, `HttpOnly`, `SameSite=Strict`, restrito ao caminho `/api/admin`; tabelas de sessão separadas das dos clientes. Um cliente nunca acede a rotas de administração e vice-versa.
- Permissões verificadas no servidor em cada pedido (o menu escondido não é a protecção). Alterar a categoria, desactivar ou redefinir a palavra-passe de um utilizador termina as sessões dele de imediato.
- Utilizadores criados pelo administrador têm de definir nova palavra-passe no primeiro acesso. Cada utilizador altera a sua em «A minha conta».
- Limite de tentativas de login; registo de actividade na tabela `audit_log` (login, alterações de produtos, encomendas, equipa, definições, transferência).
- A passagem da administração exige a palavra-passe do proprietário; o antigo proprietário fica com a categoria escolhida.
- `/admin` não está ligado ao site público e tem `noindex`.

## Funcionalidades
Produtos (estado activo/inactivo, destaque, preços por moeda com IVA incluído, pagamento integral ou com sinal, imagens públicas, ficheiros privados PDF/DWG/3D), categorias, catálogos, Nossos Projectos, artigos (rascunho/publicado), encomendas (em andamento/finalizadas; confirmar pagamento manual, cancelar, reembolsar), clientes, análises, finanças (+CSV), utilizadores e categorias com permissões, definições (moedas e IVA).

## Novidades (Marco 5)
Aba **Site**, **Notificações** (com emblema de não lidas), **Mensagens** de contacto e definições de **moeda de exibição única**, câmbio e emails de alerta. Em ecrãs pequenos o menu recolhe ao clicar fora dele ou com Esc.

## Limites conhecidos
- Envio de ficheiros até 90 MB (limite do pedido nos Workers); para ficheiros maiores usar envio directo ao R2 (URL assinada) numa fase posterior.
- As visitas só contam quem aceitou cookies de análise. Finanças por moeda, sem conversão.
- O reembolso marca a encomenda e revoga downloads; a devolução do dinheiro faz-se no fornecedor de pagamentos.
- Catálogos já podem ser geridos e associados a produtos; o filtro por catálogo na loja pública fica para depois.
- Interface de administração apenas em português.
