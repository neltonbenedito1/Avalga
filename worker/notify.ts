import { Hono } from "hono";
import { requireCustomer } from "./lib";
import { displayCurrency, getRates, toDisplay } from "./fx";
import type { Bindings, Ctx, Env } from "./types";

type L = "pt" | "en";
export type Msg = Record<L, { title: string; body: string }>;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
export const money = (minor: number, cur: string, l: L = "pt") =>
  `${new Intl.NumberFormat(l === "pt" ? "pt-PT" : "en-GB", { maximumFractionDigits: 0 }).format(minor / 100)} ${cur === "MZN" ? "MT" : cur}`;
const safe = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { console.error("notify failed", e); } };

// ---------- Email ----------
export const emailReady = (env: Bindings) => env.EMAIL_PROVIDER === "console" || (env.EMAIL_PROVIDER === "resend" && !!env.RESEND_API_KEY && !!env.EMAIL_FROM);

function render(l: L, m: { title: string; body: string }, link: string | null, ctx: Ctx, cta: string) {
  const url = link ? new URL(link, ctx.env.SITE_URL || ctx.origin).toString() : null;
  const foot = l === "pt" ? "Recebeu este email porque tem uma conta na AVALGA. Pode gerir as suas preferências em «A minha conta»." : "You received this email because you have an account at AVALGA. You can manage your preferences in “My account”.";
  const html = `<div style="font-family:Arial,sans-serif;background:#f6f1ee;padding:24px"><div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;overflow:hidden"><div style="background:#B8755F;color:#fff;padding:16px 24px;font-size:20px;font-weight:bold">AVALGA <span style="font-size:12px;font-weight:normal">Plano &amp; Construção</span></div><div style="padding:24px;color:#3a3330;line-height:1.6"><h2 style="margin:0 0 12px;color:#9a5a45;font-size:18px">${esc(m.title)}</h2><p style="margin:0 0 20px">${esc(m.body)}</p>${url ? `<a href="${esc(url)}" style="display:inline-block;background:#B8755F;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">${esc(cta)}</a>` : ""}</div><div style="padding:14px 24px;font-size:12px;color:#8a7f7a;border-top:1px solid #eee">${esc(foot)}</div></div></div>`;
  return { html, text: `${m.title}\n\n${m.body}\n\n${url ?? ""}\n\n${foot}` };
}
const enqueue = (db: D1Database, to: string, subject: string, html: string, text: string, kind: string) =>
  db.prepare(`INSERT INTO email_outbox (id, to_email, subject, html, text, kind) VALUES (?,?,?,?,?,?)`).bind(crypto.randomUUID(), to, oneLine(subject).slice(0, 200), html, text, kind).run();

async function sendEmail(env: Bindings, m: { to_email: string; subject: string; html: string; text: string }) {
  if (env.EMAIL_PROVIDER === "console") { console.log(`[email] para ${m.to_email}: ${m.subject}`); return; }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [m.to_email], subject: m.subject, html: m.html, text: m.text }),
  });
  if (!r.ok) throw new Error(`resend ${r.status} ${(await r.text()).slice(0, 200)}`);
}
type OutRow = { id: string; to_email: string; subject: string; html: string; text: string; attempts: number };
export async function flushOutbox(env: Bindings, limit = 10) {
  if (!emailReady(env)) return;
  const { results } = await env.DB.prepare(`SELECT id, to_email, subject, html, text, attempts FROM email_outbox WHERE status = 'pending' AND attempts < 5 ORDER BY created_at LIMIT ?`).bind(limit).all<OutRow>();
  for (const m of results) {
    const claim = await env.DB.prepare(`UPDATE email_outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ? AND status = 'pending'`).bind(m.id).run();
    if (!claim.meta.changes) continue; // outro processo já pegou neste email
    try { await sendEmail(env, m); await env.DB.prepare(`UPDATE email_outbox SET status = 'sent', sent_at = datetime('now'), error = NULL WHERE id = ?`).bind(m.id).run(); }
    catch (e) { await env.DB.prepare(`UPDATE email_outbox SET status = ?, error = ? WHERE id = ?`).bind(m.attempts + 1 >= 5 ? "failed" : "pending", String(e).slice(0, 300), m.id).run(); }
  }
}
export async function outboxMaintenance(env: Bindings) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE email_outbox SET status = 'pending' WHERE status = 'sending' AND created_at < datetime('now','-1 hour')`),
    env.DB.prepare(`UPDATE email_outbox SET status = 'expired' WHERE status = 'pending' AND created_at < datetime('now','-7 days')`),
    env.DB.prepare(`DELETE FROM webhook_log WHERE created_at < datetime('now','-30 days')`),
  ]);
}

// ---------- Mensagens ----------
const both = (f: (l: L) => { title: string; body: string }): Msg => ({ pt: f("pt"), en: f("en") });
export const M = {
  paymentConfirmed: (o: { number: string; amount: number; cur: string; remaining: number; manual: boolean; files: boolean }) => both((l) => l === "pt"
    ? { title: `Pagamento confirmado · ${o.number}`, body: `${o.manual ? "A nossa equipa confirmou o seu pagamento" : "Recebemos o seu pagamento"} de ${money(o.amount, o.cur, l)}.${o.remaining > 0 ? ` Falta pagar ${money(o.remaining, o.cur, l)} para concluir a compra.` : ""}${o.files ? " Os ficheiros já disponíveis estão na sua conta." : ""}` }
    : { title: `Payment confirmed · ${o.number}`, body: `${o.manual ? "Our team confirmed your payment" : "We received your payment"} of ${money(o.amount, o.cur, l)}.${o.remaining > 0 ? ` ${money(o.remaining, o.cur, l)} is still due to complete the purchase.` : ""}${o.files ? " The files already available are in your account." : ""}` }),
  completed: (number: string) => both((l) => l === "pt"
    ? { title: `Compra finalizada · ${number}`, body: "A sua compra foi concluída. Os ficheiros (PDF, DWG e imagens 3D) já estão disponíveis para download na sua conta." }
    : { title: `Purchase completed · ${number}`, body: "Your purchase is complete. The files (PDF, DWG and 3D images) are now available to download in your account." }),
  refunded: (number: string) => both((l) => l === "pt"
    ? { title: `Reembolso registado · ${number}`, body: "A sua encomenda foi reembolsada e o acesso aos ficheiros foi removido. A devolução do valor depende do método de pagamento utilizado." }
    : { title: `Refund recorded · ${number}`, body: "Your order has been refunded and access to the files was removed. The time to receive the money depends on your payment method." }),
  cancelled: (number: string) => both((l) => l === "pt"
    ? { title: `Encomenda cancelada · ${number}`, body: "A sua encomenda foi cancelada. Se não foi o seu pedido, contacte-nos." }
    : { title: `Order cancelled · ${number}`, body: "Your order has been cancelled. If this was not your request, please contact us." }),
  paymentFailed: (number: string) => both((l) => l === "pt"
    ? { title: `Pagamento não concluído · ${number}`, body: "O pagamento não foi concluído. Pode tentar novamente na página da encomenda." }
    : { title: `Payment not completed · ${number}`, body: "The payment was not completed. You can try again from the order page." }),
};

// ---------- Clientes ----------
export async function notifyCustomer(ctx: Ctx, customerId: string, kind: string, msg: Msg, link: string, email = true) {
  await safe(async () => {
    const db = ctx.env.DB;
    const cu = await db.prepare(`SELECT email, locale FROM customers WHERE id = ? AND deleted_at IS NULL`).bind(customerId).first<{ email: string; locale: string }>();
    if (!cu) return;
    await db.prepare(`INSERT INTO customer_notifications (id, customer_id, kind, title_pt, title_en, body_pt, body_en, link) VALUES (?,?,?,?,?,?,?,?)`)
      .bind(crypto.randomUUID(), customerId, kind, msg.pt.title, msg.en.title, msg.pt.body, msg.en.body, link).run();
    if (email) {
      const l: L = cu.locale === "en" ? "en" : "pt";
      const r = render(l, msg[l], link, ctx, l === "pt" ? "Ver na minha conta" : "View in my account");
      await enqueue(db, cu.email, msg[l].title, r.html, r.text, kind);
    }
  });
}

// Publicações (artigos, projectos, produtos): só para clientes que aceitaram receber novidades; uma vez por item
export async function notifyPublication(ctx: Ctx, kind: "article" | "project" | "product", refId: string, titles: { pt: string; en: string }, link: string) {
  await safe(async () => {
    const db = ctx.env.DB;
    const ins = await db.prepare(`INSERT OR IGNORE INTO publication_log (kind, ref_id) VALUES (?, ?)`).bind(kind, refId).run();
    if (!ins.meta.changes) return;
    const lab = { article: { pt: "Novo artigo", en: "New article" }, project: { pt: "Novo projecto", en: "New project" }, product: { pt: "Novo na loja", en: "New in the shop" } }[kind];
    const msg: Msg = {
      pt: { title: `${lab.pt}: ${oneLine(titles.pt)}`, body: `Já está disponível no site: «${oneLine(titles.pt)}».` },
      en: { title: `${lab.en}: ${oneLine(titles.en || titles.pt)}`, body: `Now available on the site: “${oneLine(titles.en || titles.pt)}”.` },
    };
    await db.prepare(`INSERT INTO customer_notifications (id, customer_id, kind, title_pt, title_en, body_pt, body_en, link) SELECT lower(hex(randomblob(16))), id, 'publication', ?, ?, ?, ?, ? FROM customers WHERE notify_publications = 1 AND deleted_at IS NULL`)
      .bind(msg.pt.title, msg.en.title, msg.pt.body, msg.en.body, link).run();
    for (const l of ["pt", "en"] as L[]) {
      const r = render(l, msg[l], link, ctx, l === "pt" ? "Ver agora" : "View now");
      await db.prepare(`INSERT INTO email_outbox (id, to_email, subject, html, text, kind) SELECT lower(hex(randomblob(16))), email, ?, ?, ?, 'publication' FROM customers WHERE notify_publications = 1 AND deleted_at IS NULL AND ${l === "en" ? "locale = 'en'" : "locale <> 'en'"}`)
        .bind(oneLine(msg[l].title).slice(0, 200), r.html, r.text).run();
    }
  });
}

export const notifications = new Hono<Env>();
notifications.get("/notifications", requireCustomer, async (c) => {
  const l: L = c.req.query("lang") === "en" ? "en" : "pt", id = c.get("customer").id;
  const { results } = await c.env.DB.prepare(`SELECT id, kind, title_${l} AS title, body_${l} AS body, link, (read_at IS NOT NULL) AS read, created_at AS createdAt FROM customer_notifications WHERE customer_id = ? ORDER BY created_at DESC LIMIT 30`).bind(id).all<{ read: number }>();
  const u = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM customer_notifications WHERE customer_id = ? AND read_at IS NULL`).bind(id).first<{ n: number }>();
  return c.json({ unread: u?.n ?? 0, items: results.map((r) => ({ ...r, read: !!r.read })) });
});
notifications.post("/notifications/read", requireCustomer, async (c) => {
  const b = (await c.req.json().catch(() => null)) as { id?: string } | null, cid = c.get("customer").id;
  if (b?.id) await c.env.DB.prepare(`UPDATE customer_notifications SET read_at = datetime('now') WHERE id = ? AND customer_id = ? AND read_at IS NULL`).bind(b.id, cid).run();
  else await c.env.DB.prepare(`UPDATE customer_notifications SET read_at = datetime('now') WHERE customer_id = ? AND read_at IS NULL`).bind(cid).run();
  return c.json({ ok: true });
});

// ---------- Administração ----------
export async function notifyAdmins(ctx: Ctx, perm: string, kind: string, title: string, body: string, link: string, email = false) {
  await safe(async () => {
    const db = ctx.env.DB;
    await db.prepare(`INSERT INTO admin_notifications (kind, perm, title, body, link) VALUES (?,?,?,?,?)`).bind(kind, perm, title, body, link).run();
    if (!email) return;
    const to = (await db.prepare(`SELECT value FROM settings WHERE key = 'admin_notify_emails'`).first<{ value: string }>())?.value ?? "";
    const r = render("pt", { title, body }, link, ctx, "Abrir na administração");
    for (const addr of to.split(/[,;\s]+/).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)).slice(0, 10)) await enqueue(db, addr, title, r.html, r.text, kind);
  });
}
/** Valor numa mensagem para a administração, sempre na moeda de exibição. */
async function adminAmount(ctx: Ctx, minor: number, cur: string, fx: number) {
  const [display, { rates }] = [await displayCurrency(ctx.env.DB), await getRates(ctx.env)];
  return money(toDisplay(minor, cur, fx, display, rates), display, "pt");
}

export async function notifyOrderCreated(ctx: Ctx, o: { number: string; who: string; total: number; cur: string; fx: number }) {
  await safe(async () => notifyAdmins(ctx, "orders.view", "order.created", `Nova encomenda ${o.number}`, `${o.who} · ${await adminAmount(ctx, o.total, o.cur, o.fx)}`, `/admin/encomendas/${o.number}`, true));
}
export async function notifyPayment(ctx: Ctx, p: { number: string; customerId: string; cur: string; fx: number; amount: number; manual: boolean; full: boolean; remaining: number; files: boolean }) {
  const link = `/conta/encomendas/${p.number}`;
  await notifyCustomer(ctx, p.customerId, p.full ? "order.completed" : "payment.confirmed", p.full ? M.completed(p.number) : M.paymentConfirmed({ number: p.number, amount: p.amount, cur: p.cur, remaining: p.remaining, manual: p.manual, files: p.files }), link);
  await safe(async () => notifyAdmins(ctx, "orders.view", p.full ? "order.completed" : "payment.confirmed", p.full ? `Compra finalizada ${p.number}` : `Pagamento confirmado ${p.number}`, `${await adminAmount(ctx, p.amount, p.cur, p.fx)}${p.manual ? " · confirmado manualmente" : ""}`, `/admin/encomendas/${p.number}`, true));
}
export async function notifyPaymentFailed(ctx: Ctx, p: { number: string; customerId: string }) {
  await notifyCustomer(ctx, p.customerId, "payment.failed", M.paymentFailed(p.number), `/conta/encomendas/${p.number}`);
  await notifyAdmins(ctx, "orders.view", "payment.failed", `Pagamento falhado ${p.number}`, "O cliente pode tentar novamente.", `/admin/encomendas/${p.number}`, true);
}
