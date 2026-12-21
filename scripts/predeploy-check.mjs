// Verificações antes de publicar. Falha (exit 1) se faltar algo essencial.
import { log, run, tomlVar } from "./lib.mjs";
let bad = 0, warn = 0;
const must = (c, m) => { if (c) log.ok(m); else { log.err(m); bad++; } };
const should = (c, m) => { if (c) log.ok(m); else { log.warn(m); warn++; } };

must(!tomlVar("database_id").startsWith("SUBSTITUIR"), "D1: database_id definido (npm run cf:setup)");
must(tomlVar("ENVIRONMENT") === "production", "ENVIRONMENT = production");
const provider = tomlVar("PAYMENTS_PROVIDER");
must(provider !== "mock", "Gateway de pagamentos não é o simulado");
should(!!tomlVar("SITE_URL").startsWith("https://"), "SITE_URL definido com https:// (defina-o após o 1.º deploy, com o endereço do site)");
if (provider === "pay") should(!!tomlVar("PAY_MERCHANT_ID"), "PAY_MERCHANT_ID definido (ou defina-o como variável no painel da Cloudflare)");
if (provider === "netshop") should(!!tomlVar("NETSHOP_WALLET_ID"), "NETSHOP_WALLET_ID definido");
if (tomlVar("EMAIL_PROVIDER") === "resend") must(!!tomlVar("EMAIL_FROM"), "EMAIL_FROM definido");
else should(false, "Emails desactivados (EMAIL_PROVIDER vazio): os avisos aos clientes ficam em fila");

const sec = run(["secret", "list", "--format", "json"]);
let names = null;
try { names = JSON.parse(sec.stdout).map((s) => s.name); } catch { /* sem acesso à lista */ }
if (names) {
  must(names.includes("ADMIN_SETUP_TOKEN"), "Segredo ADMIN_SETUP_TOKEN definido");
  if (provider === "pay") { must(names.includes("PAY_API_KEY"), "Segredo PAY_API_KEY definido"); should(names.includes("PAY_WEBHOOK_SECRET"), "Segredo PAY_WEBHOOK_SECRET definido (assinatura dos callbacks)"); }
  if (provider === "netshop") { must(names.includes("NETSHOP_API_KEY"), "Segredo NETSHOP_API_KEY definido"); should(names.includes("NETSHOP_WEBHOOK_SECRET"), "Segredo NETSHOP_WEBHOOK_SECRET definido (assinatura dos callbacks)"); }
  if (tomlVar("EMAIL_PROVIDER") === "resend") must(names.includes("RESEND_API_KEY"), "Segredo RESEND_API_KEY definido");
} else log.warn("Não foi possível verificar os segredos (o Worker ainda não existe?). Defina-os depois do 1.º deploy: ver docs/DEPLOY.md");

if (bad) { log.err(`${bad} problema(s) a corrigir antes de publicar.`); process.exit(1); }
log.ok(warn ? `Pronto para publicar (${warn} aviso(s)).` : "Tudo pronto para publicar.");
