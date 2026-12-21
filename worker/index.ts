import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { admin } from "./admin";
import { auth } from "./auth";
import { displayCurrency, getRates, priceInDisplay } from "./fx";
import { ctxOf, getCustomer, sameOrigin } from "./lib";
import { flushOutbox, notifyAdmins, notifications, outboxMaintenance } from "./notify";
import { payments, reconcilePending } from "./payments";
import { shop } from "./shop";
import type { Bindings, Env } from "./types";

const app = new Hono<Env>();
app.use("*", secureHeaders());

// Protecção CSRF básica: pedidos de escrita só da mesma origem
app.use("/api/*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD" && !sameOrigin(c)) return c.json({ error: "Pedido inválido" }, 403);
  await next();
  // Depois de qualquer escrita, envia os emails pendentes sem atrasar a resposta
  if (c.req.method !== "GET" && c.req.method !== "HEAD") { try { c.executionCtx.waitUntil(flushOutbox(c.env, 10)); } catch { /* sem contexto de execução */ } }
});

// Nunca expõe erros internos ao utilizador
app.onError((err, c) => { console.error(err); return c.json({ error: "Ocorreu um erro. Tente novamente." }, 500); });

const lang = (c: { req: { query: (k: string) => string | undefined } }) => (c.req.query("lang") === "en" ? "en" : "pt");
const media = (k: unknown) => (k ? (String(k).startsWith("/") ? String(k) : `/api/media/${k}`) : "");
const parse = <T>(v: unknown, d: T): T => { try { return v ? (JSON.parse(v as string) as T) : d; } catch { return d; } };
const settings = async (db: D1Database) => Object.fromEntries((await db.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>()).results.map((r) => [r.key, r.value]));

// /api/health?diag=1 mostra (só sim/não, sem valores) o que falta configurar: base de dados, migrações, segredos e Google
app.get("/api/health", async (c) => {
  if (!c.req.query("diag")) return c.json({ ok: true });
  const probe = async (sql: string) => { try { await c.env.DB.prepare(sql).first(); return true; } catch { return false; } };
  const db = !!c.env.DB && (await probe("SELECT 1"));
  const tables = db && (await probe("SELECT 1 FROM customers LIMIT 1")) && (await probe("SELECT 1 FROM staff LIMIT 1")) && (await probe("SELECT 1 FROM customer_sessions LIMIT 1")) && (await probe("SELECT 1 FROM staff_sessions LIMIT 1")) && (await probe("SELECT 1 FROM auth_attempts LIMIT 1"));
  return c.json({
    ok: db && tables, database: db, migrationsApplied: tables, filesBucket: !!c.env.FILES,
    adminSetupToken: !!c.env.ADMIN_SETUP_TOKEN, googleLoginConfigured: !!c.env.GOOGLE_CLIENT_ID, environment: c.env.ENVIRONMENT ?? "production",
  });
});

// Moeda de exibição única (definida na administração)
app.get("/api/config", async (c) => c.json({ currency: await displayCurrency(c.env.DB) }));

// Filtros da loja e do portfólio: só categorias/catálogos que têm itens visíveis
app.get("/api/taxonomy", async (c) => {
  const l = lang(c), db = c.env.DB;
  const q = (sql: string) => db.prepare(sql).all<{ slug: string; name: string; n: number }>().then((r) => r.results);
  const shopWhere = `p.status = 'active' AND p.visibility IN ('store','both')`;
  const [sc, sg, pc, pg] = await Promise.all([
    q(`SELECT c.slug, c.name_${l} AS name, COUNT(*) AS n FROM categories c JOIN products p ON p.category_id = c.id WHERE ${shopWhere} GROUP BY c.id ORDER BY c.sort, name`),
    q(`SELECT g.slug, g.name_${l} AS name, COUNT(DISTINCT p.id) AS n FROM catalogs g JOIN product_catalogs pc ON pc.catalog_id = g.id JOIN products p ON p.id = pc.product_id WHERE g.active = 1 AND ${shopWhere} GROUP BY g.id ORDER BY g.sort, name`),
    // o portfólio mostra os itens do portfólio e também os produtos definidos como «portfólio» ou «loja e portfólio»
    q(`SELECT c.slug, c.name_${l} AS name, COUNT(*) AS n FROM categories c JOIN (SELECT category_id FROM portfolio WHERE status = 'active' UNION ALL SELECT category_id FROM products WHERE status = 'active' AND visibility IN ('portfolio','both')) w ON w.category_id = c.id GROUP BY c.id ORDER BY c.sort, name`),
    q(`SELECT g.slug, g.name_${l} AS name, COUNT(*) AS n FROM catalogs g JOIN (SELECT catalog_id FROM portfolio WHERE status = 'active' UNION ALL SELECT pc.catalog_id FROM product_catalogs pc JOIN products p ON p.id = pc.product_id WHERE p.status = 'active' AND p.visibility IN ('portfolio','both')) w ON w.catalog_id = g.id WHERE g.active = 1 GROUP BY g.id ORDER BY g.sort, name`),
  ]);
  return c.json({ shop: { categories: sc, catalogs: sg }, portfolio: { categories: pc, catalogs: pg } });
});

// Conteúdo editável do site (aba «Site» da administração)
app.get("/api/site", async (c) => {
  const l = lang(c), db = c.env.DB, s = await settings(db);
  const { results: heroes } = await db.prepare(`SELECT id, r2_key AS k FROM site_heroes ORDER BY sort, created_at`).all<{ id: string; k: string }>();
  const rotate = (s.hero_mode ?? "rotate") === "rotate" && heroes.length > 1;
  const main = heroes.find((h) => h.id === s.hero_main) ?? heroes[0];
  const { results: social } = await db.prepare(`SELECT platform, url FROM social_links`).all<{ platform: string; url: string }>();
  return c.json({
    heroes: rotate ? heroes.map((h) => media(h.k)) : main ? [media(main.k)] : [], rotate,
    aboutImage: s.about_image ? media(s.about_image) : null,
    about: s[`about_${l}`] || null, vision: s[`vision_${l}`] || null, whatsapp: s.whatsapp || null,
    social, legal: { privacy: s[`legal_privacy_${l}`] || null, terms: s[`legal_terms_${l}`] || null },
  });
});

// Registo de visitas (o front-end só envia após consentimento de análise)
app.post("/api/track", async (c) => {
  const b = (await c.req.json().catch(() => null)) as { visitorId?: string; path?: string } | null;
  if (!b?.visitorId || b.visitorId.length > 64 || !b.path || !b.path.startsWith("/") || b.path.length > 200 || b.path.startsWith("/admin")) return c.json({ ok: true });
  const cu = await getCustomer(c);
  await c.env.DB.prepare(`INSERT INTO page_views (visitor_id, customer_id, path, is_returning) VALUES (?1, ?2, ?3, EXISTS (SELECT 1 FROM page_views WHERE visitor_id = ?1 AND date(created_at) < date('now')))`).bind(b.visitorId, cu?.id ?? null, b.path.split("?")[0]).run();
  return c.json({ ok: true });
});

// Loja: só produtos activos visíveis na loja; preço já convertido para a moeda de exibição
app.get("/api/products", async (c) => {
  const l = lang(c), display = await displayCurrency(c.env.DB), { rates } = await getRates(c.env);
  const { results } = await c.env.DB.prepare(
    `SELECT p.slug, p.title_${l} AS title, p.desc_${l} AS descr, cat.kind AS kind, cat.slug AS category, p.area_m2 AS areaM2, p.bedrooms, p.floors,
            p.cover_key AS cover, p.payment_model AS paymentModel, p.deposit_percent AS depositPercent, p.featured, p.price_minor, p.price_currency,
            (SELECT json_group_array(kind) FROM product_files WHERE product_id = p.id) AS files,
            (SELECT json_group_array(r2_key) FROM (SELECT r2_key FROM product_images WHERE product_id = p.id ORDER BY sort)) AS images,
            (SELECT json_group_array(g.slug) FROM product_catalogs pc JOIN catalogs g ON g.id = pc.catalog_id WHERE pc.product_id = p.id AND g.active = 1) AS catalogs
     FROM products p LEFT JOIN categories cat ON cat.id = p.category_id
     WHERE p.status = 'active' AND p.visibility IN ('store','both') ORDER BY p.featured DESC, p.created_at DESC LIMIT 200`
  ).all<Record<string, unknown> & { price_minor: number | null; price_currency: string; descr: string | null }>();
  return c.json(results.flatMap((r) => {
    const price = priceInDisplay(r, display, rates);
    if (price == null) return [];
    const { price_minor, price_currency, descr, ...rest } = r; void price_minor; void price_currency;
    return [{ ...rest, desc: descr ?? undefined, featured: !!r.featured, cover: media(r.cover), prices: { [display]: price }, files: parse<string[]>(r.files, []), images: parse<string[]>(r.images, []).map(media), catalogs: parse<string[]>(r.catalogs, []) }];
  }));
});

// Portfólio ("Nossos Projectos"): apenas apreciação
// Inclui os produtos com visibilidade «portfólio» ou «loja e portfólio» (sem preço nem compra)
app.get("/api/portfolio", async (c) => {
  const l = lang(c), db = c.env.DB;
  type Row = { slug: string; descr: string | null; cover: string | null; images?: string | null; catalogs?: string | null; catalog?: string | null };
  const [works, prods] = await Promise.all([
    db.prepare(
      `SELECT w.slug, w.title_${l} AS title, w.desc_${l} AS descr, w.location, w.year, w.cover_key AS cover, cat.slug AS category, g.slug AS catalog
       FROM portfolio w LEFT JOIN categories cat ON cat.id = w.category_id LEFT JOIN catalogs g ON g.id = w.catalog_id AND g.active = 1
       WHERE w.status = 'active' ORDER BY w.sort LIMIT 200`
    ).all<Row>(),
    db.prepare(
      `SELECT p.slug, p.title_${l} AS title, p.desc_${l} AS descr, NULL AS location, NULL AS year, p.cover_key AS cover, cat.slug AS category,
              (SELECT json_group_array(r2_key) FROM (SELECT r2_key FROM product_images WHERE product_id = p.id ORDER BY sort)) AS images,
              (SELECT json_group_array(g.slug) FROM product_catalogs pc JOIN catalogs g ON g.id = pc.catalog_id WHERE pc.product_id = p.id AND g.active = 1) AS catalogs
       FROM products p LEFT JOIN categories cat ON cat.id = p.category_id
       WHERE p.status = 'active' AND p.visibility IN ('portfolio','both') ORDER BY p.featured DESC, p.created_at DESC LIMIT 200`
    ).all<Row>(),
  ]);
  const taken = new Set(works.results.map((w) => w.slug));
  const fromWorks = works.results.map(({ descr, ...r }) => ({ ...r, desc: descr ?? undefined, cover: media(r.cover), images: [media(r.cover)] }));
  const fromProducts = prods.results.filter((p) => !taken.has(p.slug)).map(({ descr, images, catalogs, ...r }) => {
    const cats = parse<string[]>(catalogs ?? null, []);
    const imgs = parse<string[]>(images ?? null, []).map(media);
    return { ...r, desc: descr ?? undefined, cover: media(r.cover), images: imgs.length ? imgs : [media(r.cover)], catalog: cats[0] ?? null, catalogs: cats };
  });
  return c.json([...fromWorks, ...fromProducts]);
});

// Artigos publicados (rascunhos nunca saem)
app.get("/api/articles", async (c) => {
  const l = lang(c);
  const { results } = await c.env.DB.prepare(
    `SELECT slug, COALESCE(NULLIF(title_en,''), title_pt) AS title_en_f, title_pt, COALESCE(NULLIF(body_en,''), body_pt) AS body_en_f, body_pt, cover_key AS cover, COALESCE(published_at, created_at) AS publishedAt
     FROM articles WHERE status = 'active' ORDER BY publishedAt DESC LIMIT 200`
  ).all();
  return c.json(results.map((r) => {
    const body = String(l === "en" ? r.body_en_f : r.body_pt);
    return { slug: r.slug, title: l === "en" ? r.title_en_f : r.title_pt, body, excerpt: body.split("\n")[0], cover: media(r.cover), publishedAt: r.publishedAt };
  }));
});

// Contacto (com honeypot, validação e limite de pedidos por IP)
app.post("/api/contact", async (c) => {
  const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return c.json({ error: "Pedido inválido" }, 400);
  if (typeof b.website === "string" && b.website.trim()) return c.json({ ok: true }); // robô
  const s = (k: string, max: number) => (typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "");
  const name = s("name", 120), email = s("email", 160), phone = s("phone", 40), message = s("message", 4000);
  if (name.length < 2 || message.length < 5 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: "Dados inválidos" }, 422);
  const ip = c.req.header("CF-Connecting-IP") ?? "local";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  const ipHash = [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const recent = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM contact_messages WHERE ip_hash = ? AND created_at > datetime('now','-10 minutes')`).bind(ipHash).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 5) return c.json({ error: "Demasiados pedidos" }, 429);
  await c.env.DB.prepare(`INSERT INTO contact_messages (id, name, email, phone, message, ip_hash) VALUES (?,?,?,?,?,?)`).bind(crypto.randomUUID(), name, email, phone || null, message, ipHash).run();
  await notifyAdmins(ctxOf(c), "customers.view", "contact", "Nova mensagem de contacto", `${name} · ${email}`, "/admin/mensagens", true);
  return c.json({ ok: true });
});

// Registo de consentimento de cookies
app.post("/api/consent", async (c) => {
  const b = (await c.req.json().catch(() => null)) as { visitorId?: string; analytics?: boolean; marketing?: boolean } | null;
  if (!b?.visitorId || b.visitorId.length > 64) return c.json({ error: "Pedido inválido" }, 400);
  await c.env.DB.prepare(`INSERT INTO consents (id, visitor_id, analytics, marketing) VALUES (?,?,?,?)`).bind(crypto.randomUUID(), b.visitorId, b.analytics ? 1 : 0, b.marketing ? 1 : 0).run();
  return c.json({ ok: true });
});

// Imagens públicas do R2. Ficheiros entregáveis (private/) NUNCA passam por aqui.
app.get("/api/media/:key{.+}", async (c) => {
  const key = c.req.param("key");
  if (key.startsWith("private/")) return c.notFound();
  const obj = await c.env.FILES.get(key);
  if (!obj) return c.notFound();
  return new Response(obj.body, { headers: { "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream", "Cache-Control": "public, max-age=86400" } });
});

app.route("/api", auth);
app.route("/api", shop);
app.route("/api", payments);
app.route("/api", notifications);
app.route("/api/admin", admin);
app.all("/api/*", (c) => c.json({ error: "Não encontrado" }, 404));
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch: app.fetch,
  // Tarefa agendada (a cada 10 min): taxas de câmbio, reenvio de emails e limpeza
  async scheduled(_e: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil((async () => { await getRates(env); await reconcilePending(env); await outboxMaintenance(env); await flushOutbox(env, 40); })());
  },
};
