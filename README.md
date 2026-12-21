# AVALGA · Plano & Construção
```
npm install
cp .env.example .env
npm run setup:local  # aplica as migrações no D1 local, dados de demonstração e ficheiros de exemplo no R2
                     # (se já tinha uma base local antiga: apague a pasta .wrangler/state antes)
npm run api:dev      # API em :8787 (outro terminal; usa .dev.vars: pagamentos simulados)
npm run dev          # site em :5173
```
Administração: `http://localhost:5173/admin` (ver `docs/ADMIN.md`; em produção defina `ADMIN_SETUP_TOKEN`).

Variáveis (`.env`): `VITE_WHATSAPP`, `VITE_CONTACT_EMAIL`.

Deploy: criar D1 (`wrangler d1 create avalga-db`) e R2 (`avalga-files`), colocar o `database_id` em `wrangler.toml`, `npm run deploy`.
Especificação: `docs/ESPECIFICACAO.md`.

## Publicar na Cloudflare
Guia completo em `docs/DEPLOY.md`. Resumo: `npm install` → `npx wrangler login` → `npm run cf:setup` → `npm run db:init:remote` → segredos (`wrangler secret put …`) → `npm run deploy`.
Pagamentos (PAY · pay.co.mz): `docs/PAGAMENTOS.md`. Verificações: `npm run typecheck`.
