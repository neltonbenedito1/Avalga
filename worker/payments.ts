import { Hono } from "hono";
import { ctxOf, isProd, requireCustomer } from "./lib";
import { getSetting, logWebhook, safeEqual } from "./gateway";
import { providers } from "./providers";
import { notifyPayment, notifyPaymentFailed } from "./notify";
import type { PaymentProvider } from "./payment-types";
import type { Bindings, Ctx, Env } from "./types";

export { PayError } from "./payment-types";
export type { Method, InitInput, InitResult, PaymentProvider, WebhookEvent } from "./payment-types";

// Fornecedor simulado, apenas para desenvolvimento/testes (nunca activo em produção)
const mock: PaymentProvider = {
  id: "mock", methods: ["mpesa", "emola", "card"], cardCurrencies: ["MZN", "USD", "EUR", "ZAR", "GBP"],
  init: async () => ({ providerRef: `mock_${crypto.randomUUID()}`, action: { type: "mock" } }),
  // Em desenvolvimento aceita {"providerRef": "...", "status": "succeeded|failed"} para testar o callback
  parseWebhook: async (req) => {
    const b = (await req.json().catch(() => null)) as { providerRef?: string; status?: string } | null;
    return b?.providerRef && (b.status === "succeeded" || b.status === "failed") ? { providerRef: b.providerRef, status: b.status } : null;
  },
};

// Para activar um fornecedor real: implementar PaymentProvider (ver docs/PAGAMENTOS.md) e devolvê-lo aqui.
export function getProvider(env: Bindings): PaymentProvider | null {
  const id = env.PAYMENTS_PROVIDER;
  if (!id) return null;
  if (id === "mock") return (env.ENVIRONMENT ?? "production") !== "production" ? mock : null;
  return providers[id] ?? null;
}

// Regista o resultado de um pagamento (idempotente), liberta ficheiros e notifica
export async function settlePayment(ctx: Ctx, providerRef: string, status: "succeeded" | "failed") {
  const db = ctx.env.DB;
  const p = await db.prepare(
    `SELECT p.id, p.order_id AS orderId, p.amount_minor AS amount, p.status, p.provider, o.number, o.customer_id AS customerId, o.currency, o.fx_to_mzn AS fx
     FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.provider_ref = ?`
  ).bind(providerRef).first<{ id: string; orderId: string; amount: number; status: string; provider: string; number: string; customerId: string; currency: string; fx: number }>();
  if (!p || p.status === "succeeded") return;
  if (status === "failed") {
    if (p.status !== "failed") { await db.prepare(`UPDATE payments SET status = 'failed' WHERE id = ?`).bind(p.id).run(); await notifyPaymentFailed(ctx, p); }
    return;
  }
  await db.prepare(`UPDATE payments SET status = 'succeeded' WHERE id = ?`).bind(p.id).run();
  await db.prepare(`UPDATE orders SET paid_minor = paid_minor + ? WHERE id = ?`).bind(p.amount, p.orderId).run();
  const o = await db.prepare(
    `SELECT o.total_minor AS total, o.paid_minor AS paid, COALESCE((SELECT SUM(due_now_minor) FROM order_items WHERE order_id = o.id),0) AS dueNow FROM orders o WHERE o.id = ?`
  ).bind(p.orderId).first<{ total: number; paid: number; dueNow: number }>();
  if (!o) return;
  const full = o.paid >= o.total ? 1 : 0;
  if (o.paid >= o.dueNow) {
    await db.batch([
      db.prepare(`UPDATE orders SET status = ?, completed_at = CASE WHEN ? = 1 THEN datetime('now') ELSE completed_at END WHERE id = ?`).bind(full ? "completed" : "in_progress", full, p.orderId),
      // Itens de pagamento integral: ficheiros após o 1.º pagamento. Itens com sinal: só após pagamento total.
      db.prepare(
        `INSERT INTO download_grants (id, order_id, file_id, max_downloads, expires_at)
         SELECT lower(hex(randomblob(16))), oi.order_id, pf.id, 5, datetime('now','+365 days')
         FROM order_items oi JOIN product_files pf ON pf.product_id = oi.product_id
         WHERE oi.order_id = ?1 AND (oi.payment_model = 'full' OR ?2 = 1)
           AND NOT EXISTS (SELECT 1 FROM download_grants g WHERE g.order_id = oi.order_id AND g.file_id = pf.id)`
      ).bind(p.orderId, full),
    ]);
  }
  const files = (await db.prepare(`SELECT COUNT(*) AS n FROM download_grants WHERE order_id = ?`).bind(p.orderId).first<{ n: number }>())?.n ?? 0;
  await notifyPayment(ctx, { number: p.number, customerId: p.customerId, cur: p.currency, fx: p.fx, amount: p.amount, manual: p.provider === "manual", full: !!full, remaining: Math.max(0, o.total - o.paid), files: files > 0 });
}

export const payments = new Hono<Env>();

payments.get("/payments/methods", (c) => {
  const p = getProvider(c.env);
  return c.json({ available: !!p, sandbox: p?.id === "mock", methods: p?.methods ?? [] });
});

// Teste de alcance do callback (para configurar o gateway): GET /api/webhooks/<gateway>/ping
payments.get("/webhooks/:provider/ping", (c) => c.json({ ok: true, provider: c.req.param("provider") }));

// Callback do gateway (sem sessão). Camadas: gateway activo → segredo do URL (se definido) → verificação do adaptador. Tudo fica registado.
payments.all("/webhooks/:provider/:token?", async (c) => {
  const id = c.req.param("provider"), ip = c.req.header("CF-Connecting-IP") ?? "local";
  const p = getProvider(c.env);
  if (!p || p.id !== id) { await logWebhook(c.env, id, false, 404, "gateway não activo", ip); return c.notFound(); }
  const secret = await getSetting(c.env.DB, `pay_secret_${id}`);
  const token = c.req.param("token") || c.req.query("token") || c.req.header("x-webhook-token") || "";
  if (secret && !(await safeEqual(token, secret))) { await logWebhook(c.env, id, false, 401, "segredo do URL inválido", ip); return c.json({ error: "unauthorized" }, 401); }
  let evt: Awaited<ReturnType<PaymentProvider["parseWebhook"]>> = null;
  try { evt = await p.parseWebhook(c.req.raw, c.env); } catch (e) { await logWebhook(c.env, id, false, 500, `erro no adaptador: ${String(e).slice(0, 120)}`, ip); return c.json({ error: "error" }, 500); }
  if (!evt) { await logWebhook(c.env, id, false, 400, "assinatura ou corpo inválido", ip); return c.json({ error: "invalid" }, 400); }
  if (evt === "ignore") { await logWebhook(c.env, id, true, 200, "evento sem acção (ignorado)", ip); return c.json({ ok: true }); }
  await settlePayment(ctxOf(c), evt.providerRef, evt.status);
  await logWebhook(c.env, id, true, 200, `${evt.status} ${evt.providerRef}`, ip);
  return c.json({ ok: true });
});

// Só em desenvolvimento: simula a confirmação do pagamento
payments.post("/dev/mock-pay/:ref", requireCustomer, async (c) => {
  if (getProvider(c.env)?.id !== "mock" || isProd(c)) return c.notFound();
  const ref = c.req.param("ref");
  const own = await c.env.DB.prepare(`SELECT 1 AS ok FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.provider_ref = ? AND o.customer_id = ?`).bind(ref, c.get("customer").id).first();
  if (!own) return c.notFound();
  await settlePayment(ctxOf(c), ref, "succeeded");
  return c.json({ ok: true });
});

// Reconciliação: confirma no gateway os pagamentos que ficaram pendentes (callback perdido ou atrasado)
const lastCheck = new Map<string, number>();
export async function reconcileOne(ctx: Ctx, ref: string) {
  const p = getProvider(ctx.env);
  if (!p?.checkStatus || Date.now() - (lastCheck.get(ref) ?? 0) < 20_000) return;
  lastCheck.set(ref, Date.now());
  try { const st = await p.checkStatus(ref, ctx.env); if (st) await settlePayment(ctx, ref, st); } catch (e) { console.error("reconcile", e); }
}
export async function reconcilePending(env: Bindings) {
  const p = getProvider(env);
  if (!p?.checkStatus) return;
  const origin = (await getSetting(env.DB, "public_url")) || env.SITE_URL || "https://localhost";
  const { results } = await env.DB.prepare(`SELECT provider_ref AS ref FROM payments WHERE status = 'pending' AND provider = ? AND provider_ref IS NOT NULL AND created_at < datetime('now','-2 minutes') AND created_at > datetime('now','-3 days') ORDER BY created_at LIMIT 20`).bind(p.id).all<{ ref: string }>();
  for (const r of results) await reconcileOne({ env, origin }, r.ref);
}
