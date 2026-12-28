import { Hono, type Context } from "hono";
import { ctxOf, requireCustomer } from "./lib";
import { displayCurrency, fxToMzn, getRates, priceInDisplay } from "./fx";
import { notifyOrderCreated } from "./notify";
import { gatewayUrls } from "./gateway";
import { PayError, getProvider, reconcileOne, settlePayment, type Method } from "./payments";
import { mobileError, normalizeMobile, type MobileMethod } from "../src/data/phone";
import type { Env } from "./types";

export const shop = new Hono<Env>();
const lang = (q?: string) => (q === "en" ? "en" : "pt");
const media = (k: unknown) => (k ? (String(k).startsWith("/") ? String(k) : `/api/media/${k}`) : "");
const METHODS: Method[] = ["mpesa", "emola", "mkesh", "card"];

type CartRow = { id: string; slug: string; title_pt: string; title_en: string; payment_model: "full" | "deposit"; deposit_percent: number | null; cover_key: string | null; kind: string; price_minor: number | null; price_currency: string };
const CART_SQL = `SELECT p.id, p.slug, p.title_pt, p.title_en, p.payment_model, p.deposit_percent, p.cover_key, cat.kind, p.price_minor, p.price_currency
  FROM cart_items ci JOIN products p ON p.id = ci.product_id LEFT JOIN categories cat ON cat.id = p.category_id
  WHERE ci.customer_id = ? AND p.status = 'active' AND p.visibility IN ('store','both') ORDER BY ci.added_at`;

shop.get("/cart", requireCustomer, async (c) => {
  const l = lang(c.req.query("lang"));
  const [display, { rates }] = [await displayCurrency(c.env.DB), await getRates(c.env)];
  const { results } = await c.env.DB.prepare(CART_SQL).bind(c.get("customer").id).all<CartRow>();
  return c.json(results.map((r) => {
    const price = priceInDisplay(r, display, rates);
    return { slug: r.slug, title: l === "en" ? r.title_en : r.title_pt, kind: r.kind, cover: media(r.cover_key), prices: price == null ? {} : { [display]: price }, paymentModel: r.payment_model, depositPercent: r.deposit_percent };
  }));
});
shop.put("/cart/:slug", requireCustomer, async (c) => {
  const p = await c.env.DB.prepare(`SELECT id FROM products WHERE slug = ? AND status = 'active' AND visibility IN ('store','both')`).bind(c.req.param("slug")).first<{ id: string }>();
  if (!p) return c.json({ error: "Projecto indisponível." }, 404);
  await c.env.DB.prepare(`INSERT OR IGNORE INTO cart_items (customer_id, product_id) VALUES (?, ?)`).bind(c.get("customer").id, p.id).run();
  return c.json({ ok: true });
});
shop.delete("/cart/:slug", requireCustomer, async (c) => {
  await c.env.DB.prepare(`DELETE FROM cart_items WHERE customer_id = ? AND product_id = (SELECT id FROM products WHERE slug = ?)`).bind(c.get("customer").id, c.req.param("slug")).run();
  return c.json({ ok: true });
});

// Valor a pagar agora (na moeda da encomenda): sinal (se o 1.º pagamento falta) ou o restante
async function amountDue(db: D1Database, orderId: string) {
  const o = await db.prepare(
    `SELECT o.total_minor AS total, o.paid_minor AS paid, o.currency, o.number, o.status, o.fx_to_mzn AS fx,
            COALESCE((SELECT SUM(due_now_minor) FROM order_items WHERE order_id = o.id),0) AS dueNow FROM orders o WHERE o.id = ?`
  ).bind(orderId).first<{ total: number; paid: number; currency: string; number: string; status: string; fx: number; dueNow: number }>();
  if (!o) return null;
  return { ...o, due: o.paid < o.dueNow ? o.dueNow - o.paid : o.total - o.paid };
}

// Valida método e número (M-Pesa: 84/85 · e-Mola: 86/87/88 · mKesh: 82/83)
function checkPayInput(env: Env["Bindings"], method: string, phoneRaw: string): { error: string; status: 400 | 422 | 503 } | { phone?: string } {
  const provider = getProvider(env);
  if (!provider) return { error: "Pagamentos indisponíveis de momento. Tente mais tarde.", status: 503 };
  if (!METHODS.includes(method as Method) || !provider.methods.includes(method as Method)) return { error: "Método de pagamento indisponível.", status: 400 };
  if (method === "card") return {};
  const phone = normalizeMobile(method as MobileMethod, phoneRaw);
  return phone ? { phone } : { error: mobileError(method as MobileMethod, "pt"), status: 422 };
}

async function startPayment(c: Context<Env>, orderId: string, method: string, phoneRaw: string) {
  const chk = checkPayInput(c.env, method, phoneRaw);
  if ("error" in chk) return c.json({ error: chk.error }, chk.status);
  const provider = getProvider(c.env)!;
  const phone = chk.phone;
  const o = await amountDue(c.env.DB, orderId);
  if (!o || o.due <= 0 || !["pending", "in_progress"].includes(o.status)) return c.json({ error: "Esta encomenda não tem pagamentos em falta." }, 409);
  const recent = await c.env.DB.prepare(`SELECT 1 AS x FROM payments WHERE order_id = ? AND status = 'pending' AND created_at > datetime('now','-60 seconds')`).bind(orderId).first();
  if (recent) return c.json({ error: "Já existe um pagamento em curso. Aguarde um minuto." }, 409);

  // M-Pesa e e-Mola cobram em MZN; cartões na moeda da encomenda se o fornecedor a aceitar, senão em MZN
  const needsMzn = method !== "card" || !(provider.cardCurrencies ?? ["MZN"]).includes(o.currency);
  const chargedCur = needsMzn ? "MZN" : o.currency;
  const charged = needsMzn && o.currency !== "MZN" ? Math.round((o.due * o.fx) / 100) * 100 : o.due;

  const payId = crypto.randomUUID();
  await c.env.DB.prepare(`INSERT INTO payments (id, order_id, provider, method, amount_minor, currency, charged_minor, charged_currency) VALUES (?,?,?,?,?,?,?,?)`).bind(payId, orderId, provider.id, method, o.due, o.currency, charged, chargedCur).run();
  const urls = await gatewayUrls(c.env, new URL(c.req.url).origin, provider.id, o.number); // callback e retorno configurados na administração
  try {
    const r = await provider.init({ orderNumber: o.number, paymentId: payId, email: c.get("customer").email, customerName: (c.get("customer") as { name?: string | null }).name ?? undefined, amountMinor: charged, currency: chargedCur, method: method as Method, phone, returnUrl: urls.ret, webhookUrl: urls.callback }, c.env);
    await c.env.DB.prepare(`UPDATE payments SET provider_ref = ? WHERE id = ?`).bind(r.providerRef, payId).run();
    if (r.status) { // o gateway já respondeu com o resultado final
      await settlePayment(ctxOf(c), r.providerRef, r.status);
      if (r.status === "failed") return c.json({ error: r.failedReason ?? "O pagamento foi recusado." }, 422);
    }
    return c.json({ ok: true, orderNumber: o.number, action: r.action });
  } catch (e) {
    console.error(`payment init failed [${method}]: ${e instanceof Error ? e.message : String(e)}`);
    await c.env.DB.prepare(`UPDATE payments SET status = 'failed' WHERE id = ?`).bind(payId).run();
    if (e instanceof PayError) return c.json({ error: e.message }, e.status);
    return c.json({ error: "Não foi possível iniciar o pagamento. Tente novamente." }, 502);
  }
}

shop.post("/checkout", requireCustomer, async (c) => {
  const me = c.get("customer"), db = c.env.DB;
  const b = (await c.req.json().catch(() => null)) as { method?: string; phone?: string } | null;
  const pre = checkPayInput(c.env, String(b?.method ?? ""), String(b?.phone ?? "")); // valida antes de criar a encomenda
  if ("error" in pre) return c.json({ error: pre.error }, pre.status);
  const { results: items } = await db.prepare(CART_SQL).bind(me.id).all<CartRow>();
  if (!items.length) return c.json({ error: "O carrinho está vazio." }, 400);

  // A encomenda é feita na moeda de exibição do site, ao câmbio do momento (gravado na encomenda)
  const currency = await displayCurrency(db), { rates } = await getRates(c.env), fx = fxToMzn(currency, rates);
  const priced = items.map((i) => ({ i, price: priceInDisplay(i, currency, rates) }));
  if (priced.some((x) => x.price == null)) return c.json({ error: "Um dos projectos está sem preço de momento." }, 422);
  const vat = Number((await db.prepare(`SELECT value FROM settings WHERE key = 'vat_rate'`).first<{ value: string }>())?.value ?? 16);
  const lines = priced.map(({ i, price }) => ({ i, price: price!, dueNow: i.payment_model === "deposit" && i.deposit_percent ? Math.round((price! * i.deposit_percent) / 100) : price! }));
  const total = lines.reduce((s, l) => s + l.price, 0);
  // Tentativa anterior sem pagamento (ex.: o pagamento falhou ou o cliente mudou de método): reutiliza a mesma encomenda em vez de criar outra
  const prev = await db.prepare(`SELECT id, number FROM orders WHERE customer_id = ? AND status = 'pending' AND paid_minor = 0 AND currency = ? AND total_minor = ? AND created_at > datetime('now','-1 day') ORDER BY created_at DESC LIMIT 1`).bind(me.id, currency, total).first<{ id: string; number: string }>();
  let orderId = "";
  if (prev) {
    const { results: oi } = await db.prepare(`SELECT product_id AS pid FROM order_items WHERE order_id = ?`).bind(prev.id).all<{ pid: string }>();
    if (oi.map((r) => r.pid).sort().join() === items.map((i) => i.id).sort().join()) orderId = prev.id;
  }
  if (!orderId) {
    orderId = crypto.randomUUID();
    const d = new Date();
    const number = `AV-${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}-${randomSuffix()}`;
    await db.batch([
      db.prepare(`INSERT INTO orders (id, number, customer_id, currency, total_minor, vat_included_minor, fx_to_mzn) VALUES (?,?,?,?,?,?,?)`).bind(orderId, number, me.id, currency, total, Math.round((total * vat) / (100 + vat)), fx),
      ...lines.map((l) => db.prepare(`INSERT INTO order_items (id, order_id, product_id, title, price_minor, payment_model, due_now_minor) VALUES (?,?,?,?,?,?,?)`).bind(crypto.randomUUID(), orderId, l.i.id, l.i.title_pt, l.price, l.i.payment_model, l.dueNow)),
    ]);
    await notifyOrderCreated(ctxOf(c), { number, who: me.name ?? me.email, total, cur: currency, fx });
  }
  const res = await startPayment(c, orderId, String(b?.method ?? ""), String(b?.phone ?? ""));
  // O carrinho só é esvaziado quando o pagamento arrancou; se falhar, o cliente pode repetir (ou mudar de método) sem perder o carrinho
  if (res.status < 400) await db.prepare(`DELETE FROM cart_items WHERE customer_id = ?`).bind(me.id).run();
  return res;
});
function randomSuffix() { return [...crypto.getRandomValues(new Uint8Array(3))].map((x) => x.toString(36).toUpperCase().padStart(2, "0")).join("").slice(0, 5); }

shop.get("/orders", requireCustomer, async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT number, status, currency, total_minor AS totalMinor, created_at AS createdAt, (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS items FROM orders o WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100`).bind(c.get("customer").id).all();
  return c.json(results);
});

shop.get("/orders/:number", requireCustomer, async (c) => {
  const l = lang(c.req.query("lang"));
  // Se há um pagamento pendente há mais de 30 s, confirma o estado no gateway (caso o callback se tenha atrasado)
  const pend = await c.env.DB.prepare(`SELECT p.provider_ref AS ref FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.number = ? AND o.customer_id = ? AND p.status = 'pending' AND p.provider_ref IS NOT NULL AND p.created_at < datetime('now','-30 seconds') ORDER BY p.created_at DESC LIMIT 1`).bind(c.req.param("number"), c.get("customer").id).first<{ ref: string }>();
  if (pend?.ref) await reconcileOne(ctxOf(c), pend.ref);
  const o = await c.env.DB.prepare(`SELECT id, number, status, currency, total_minor AS totalMinor, paid_minor AS paidMinor, vat_included_minor AS vatMinor, created_at AS createdAt FROM orders WHERE number = ? AND customer_id = ?`).bind(c.req.param("number"), c.get("customer").id).first<{ id: string; status: string; [k: string]: unknown }>();
  if (!o) return c.json({ error: "Encomenda não encontrada." }, 404);
  const [items, pays, grants, due] = await Promise.all([
    c.env.DB.prepare(`SELECT oi.title AS title, p.slug, oi.price_minor AS priceMinor, oi.payment_model AS paymentModel, oi.due_now_minor AS dueNowMinor FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`).bind(o.id).all(),
    c.env.DB.prepare(`SELECT method, status, amount_minor AS amountMinor, charged_minor AS chargedMinor, charged_currency AS chargedCurrency, provider, provider_ref AS ref, created_at AS createdAt FROM payments WHERE order_id = ? ORDER BY created_at DESC`).bind(o.id).all<{ provider: string; ref: string | null; status: string }>(),
    c.env.DB.prepare(`SELECT g.id, pf.kind, p.title_${l} AS title, (g.max_downloads - g.downloads) AS remaining FROM download_grants g JOIN product_files pf ON pf.id = g.file_id JOIN products p ON p.id = pf.product_id WHERE g.order_id = ? AND g.expires_at > datetime('now') AND g.downloads < g.max_downloads`).bind(o.id).all(),
    amountDue(c.env.DB, o.id),
  ]);
  const sandbox = getProvider(c.env)?.id === "mock";
  const pendingRef = pays.results.find((p) => p.status === "pending")?.ref ?? null;
  return c.json({
    ...o, id: undefined, items: items.results, downloads: grants.results,
    payments: pays.results.map((p) => ({ ...p, provider: undefined, ref: undefined })),
    amountDueMinor: ["pending", "in_progress"].includes(o.status) ? due?.due ?? 0 : 0,
    hasPending: !!pendingRef, sandbox, mockRef: sandbox ? pendingRef : null,
  });
});

shop.post("/orders/:number/pay", requireCustomer, async (c) => {
  const o = await c.env.DB.prepare(`SELECT id FROM orders WHERE number = ? AND customer_id = ?`).bind(c.req.param("number"), c.get("customer").id).first<{ id: string }>();
  if (!o) return c.json({ error: "Encomenda não encontrada." }, 404);
  const b = (await c.req.json().catch(() => null)) as { method?: string; phone?: string } | null;
  return startPayment(c, o.id, String(b?.method ?? ""), String(b?.phone ?? ""));
});

// Downloads: só o dono da encomenda, dentro do limite e prazo; ficheiros privados do R2
shop.get("/downloads/:id", requireCustomer, async (c) => {
  const g = await c.env.DB.prepare(
    `SELECT g.id, pf.r2_key AS key, pf.kind, p.slug FROM download_grants g JOIN orders o ON o.id = g.order_id JOIN product_files pf ON pf.id = g.file_id JOIN products p ON p.id = pf.product_id
     WHERE g.id = ? AND o.customer_id = ? AND g.expires_at > datetime('now') AND g.downloads < g.max_downloads`
  ).bind(c.req.param("id"), c.get("customer").id).first<{ id: string; key: string; kind: string; slug: string }>();
  if (!g) return c.json({ error: "Download indisponível ou limite atingido." }, 404);
  const obj = await c.env.FILES.get(g.key);
  if (!obj) return c.json({ error: "Ficheiro indisponível. Contacte-nos." }, 404);
  await c.env.DB.prepare(`UPDATE download_grants SET downloads = downloads + 1 WHERE id = ? AND downloads < max_downloads`).bind(g.id).run();
  const ext = g.key.includes(".") ? g.key.slice(g.key.lastIndexOf(".")) : "";
  return new Response(obj.body, { headers: { "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream", "Content-Disposition": `attachment; filename="${g.slug}-${g.kind}${ext}"`, "Cache-Control": "private, no-store" } });
});
