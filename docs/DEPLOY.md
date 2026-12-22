# Publicar o site na Cloudflare (passo a passo)

O site, a API e a administração correm num único **Cloudflare Worker**, com **D1** (base de dados) e **R2** (ficheiros). Comandos para o PowerShell, na pasta do projecto.

## 0. Antes de começar
- Conta Cloudflare (cloudflare.com) e **R2 activado** (Painel → R2 → «Get started»; a Cloudflare pode pedir um cartão, o uso baixo é gratuito).
- Node.js 20 ou superior.
- Recomendado: plano **Workers Paid** (≈ 5 USD/mês). O plano gratuito limita o tempo de CPU por pedido e o cálculo seguro de palavras-passe (login/registo) pode ultrapassá-lo (erro «1102»). Para testar, o gratuito serve.
- Da NetShop: **Wallet ID** e **API Key** (painel NetShop → Developers).

## 1. Instalar e entrar na Cloudflare
```
npm install
npx wrangler login
```

## 2. Criar a base de dados e o armazenamento (automático)
```
npm run cf:setup
```
Cria a D1 `avalga-db` e o bucket R2 `avalga-files` e escreve o `database_id` no `wrangler.toml`. É seguro repetir.

## 3. Criar as tabelas
```
npm run db:init:remote
```
(responda `y`). Aplica as migrações 0001 a 0006. **Não** carregue dados de demonstração em produção.

## 4. Definir as variáveis públicas
Edite `wrangler.toml`, secção `[vars]`:

| Variável | Valor |
|---|---|
| `SITE_URL` | endereço final do site, com https e sem barra final (ex.: `https://avalga.co.mz`; antes do domínio próprio, o endereço `…workers.dev` que a Cloudflare indicar) |
| `PAYMENTS_PROVIDER` | `pay` (PAY · pay.co.mz) |
| `PAY_MERCHANT_ID` | o seu Merchant ID da PAY (10 dígitos); `PAY_WALLET_MPESA`, `PAY_WALLET_EMOLA`, `PAY_WALLET_MKESH` e `PAY_WALLET_CARD` (IDs de 5 dígitos das carteiras) |
| `GOOGLE_CLIENT_ID` | (opcional) para entrar com Google; ver abaixo |
| `EMAIL_PROVIDER`, `EMAIL_FROM` | (opcional) `resend` e `AVALGA <no-reply@o-seu-dominio>`; ver `docs/NOTIFICACOES.md` |

## 5. Definir os segredos
Cada comando pede o valor (não fica gravado em nenhum ficheiro):
```
npx wrangler secret put ADMIN_SETUP_TOKEN     # código que escolhe, exigido no 1.º acesso a /admin
npx wrangler secret put PAY_API_KEY           # sk_live_…
npx wrangler secret put PAY_WEBHOOK_SECRET    # segredo do webhook (passo 8)
npx wrangler secret put RESEND_API_KEY        # só se activar emails
```
Se o Worker ainda não existir, o Wrangler propõe criá-lo: responda que sim.

## 6. Publicar
```
npm run deploy
```
Verifica a configuração (`predeploy`), compila e publica. No fim aparece o endereço `https://avalga.<conta>.workers.dev`. Ponha-o em `SITE_URL` se ainda não o fez e volte a correr `npm run deploy`.

## 7. Primeiro acesso à administração
Abra `https://o-seu-site/admin`, preencha nome, email, palavra-passe (10+ caracteres) e o **código de configuração** (`ADMIN_SETUP_TOKEN`). Só pode existir um administrador. Depois:
1. **Definições**: moeda de exibição, IVA, emails de alerta.
2. **Categorias e catálogos**, **Produtos** (preço, imagens, ficheiros PDF/DWG/3D), **Nossos Projectos**, **Artigos**.
3. **Site**: hero, textos, redes sociais, políticas e termos, WhatsApp.
4. **Utilizadores**: funcionários e permissões.

## 8. Ligar a PAY (pagamentos)
1. **Administração → Pagamentos**: confirme o «URL público do site» e, no cartão **PAY**, clique **Gerar segredo** e **Copiar** o URL de callback.
2. No painel da PAY (**Developer → Webhooks**), crie um webhook com esse URL (eventos `payment.succeeded` e `payment.failed`) e copie o **segredo do webhook** (Ver segredo → Copiar) para `PAY_WEBHOOK_SECRET` (passo 5). Volte a publicar se o definir depois.
3. A PAY não tem sandbox: faça um pagamento real do valor mínimo (10 MT em M-Pesa, 5 MT em e-Mola, 50 MT em cartão) com um produto de preço baixo, confirme que a encomenda fica «Finalizada» e que o download funciona; depois reembolse-o no painel da PAY e marque-o como reembolsado na administração (a PAY não tem reembolso automático). A tabela «Últimas chamadas recebidas» mostra cada callback.
Pormenores em `docs/PAGAMENTOS.md`.

## 9. Domínio próprio
1. Adicione o domínio à Cloudflare (Painel → Add a domain) e aponte os nameservers.
2. No `wrangler.toml`, descomente `routes` com o seu domínio e volte a publicar.
3. Actualize `SITE_URL`, o «URL público» em Administração → Pagamentos e o callback na NetShop.
4. Google (se usar): na Google Cloud, em «Origens JavaScript autorizadas», acrescente o domínio.

## 10. Depois de publicar
- Ver registos em directo: `npm run logs`
- Voltar à versão anterior: `npx wrangler rollback`
- Cópia de segurança da base de dados: `npx wrangler d1 export avalga-db --remote --output backup.sql`
- Actualizações: correr `npm run db:init:remote` (aplica só as migrações novas) e `npm run deploy`.
- Imagens de demonstração em `public/img` (hero e «Sobre Nós» por defeito): substitua-as na aba **Site** da administração.

## Lista de verificação
- [ ] `npm run predeploy` sem erros
- [ ] `/admin` pede o código de configuração no 1.º acesso
- [ ] Compra de teste de 10 MT concluída e reembolsada
- [ ] Email de aviso recebido (se activou emails)
- [ ] Textos legais revistos por um jurista
- [ ] Logótipo e imagens finais carregados

## Deploy automático pelo GitHub (Cloudflare Workers Builds)
Se o Worker está ligado ao repositório, a Cloudflare só compila e publica: **não** cria tabelas nem define segredos. Sem as tabelas, o login de clientes e de administração falha com «Ocorreu um erro».
1. Painel → Workers → avalga → Settings → Build → **Deploy command**: `npm run deploy:ci` (aplica as migrações na D1 e publica). **Build command**: `npm run build` (ou vazio).
2. Settings → Variables and Secrets: segredo `ADMIN_SETUP_TOKEN` (obrigatório para criar o administrador) e, para Google, a variável `GOOGLE_CLIENT_ID`.
3. Abra `https://o-seu-site/api/health?diag=1`: deve mostrar `"ok": true` e `"migrationsApplied": true`. Mostra também se `adminSetupToken` e `googleLoginConfigured` estão definidos.
4. **Google**: na Google Cloud (APIs e serviços → Credenciais → ID de cliente OAuth «Aplicação Web»), em «Origens JavaScript autorizadas» adicione `https://avalga.neltonbenedito1.workers.dev` (sem barra final) e o seu domínio próprio. Pode levar alguns minutos a aplicar.
5. Plano gratuito: se o login/registo der erro 1102 (CPU excedida), passe ao plano Workers Paid.
