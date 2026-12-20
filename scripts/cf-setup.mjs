// Prepara a conta Cloudflare: cria a base de dados D1 e o bucket R2 e escreve o database_id no wrangler.toml.
// Uso: npm run cf:setup   (é seguro repetir: o que já existe é reutilizado)
import { readFileSync, writeFileSync } from "node:fs";
import { log, run } from "./lib.mjs";

const who = run(["whoami"]);
if (who.status !== 0 || /not authenticated/i.test(who.stdout + who.stderr)) { log.err("Sem sessão na Cloudflare. Corra primeiro:  npx wrangler login"); process.exit(1); }
log.ok("Sessão Cloudflare activa");

const findDb = () => { const r = run(["d1", "list", "--json"]); try { return JSON.parse(r.stdout).find((d) => d.name === "avalga-db"); } catch { return undefined; } };
let db = findDb();
if (!db) { log.info("A criar a base de dados avalga-db…"); const c = run(["d1", "create", "avalga-db"]); if (c.status !== 0) { log.err(c.stdout + c.stderr); process.exit(1); } db = findDb(); }
if (!db) { log.err("Não consegui obter o id da base de dados. Veja-o com: npx wrangler d1 list"); process.exit(1); }
const id = db.uuid ?? db.id;
const t = readFileSync("wrangler.toml", "utf8").replace(/database_id = "[^"]*"/, `database_id = "${id}"`);
writeFileSync("wrangler.toml", t);
log.ok(`D1 avalga-db pronta (id ${id}) e gravada no wrangler.toml`);

const b = run(["r2", "bucket", "create", "avalga-files"]);
if (b.status === 0) log.ok("Bucket R2 avalga-files criado");
else if (/already exists|10004/i.test(b.stdout + b.stderr)) log.ok("Bucket R2 avalga-files já existia");
else { log.err("Falha ao criar o bucket R2 (confirme que o R2 está activado na sua conta Cloudflare):\n" + b.stdout + b.stderr); process.exit(1); }

log.info("Próximo passo:  npm run db:init:remote   e depois   npm run deploy");
