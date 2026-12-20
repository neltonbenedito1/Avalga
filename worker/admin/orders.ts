import type { Hono } from "hono";
import { displayCurrency, getRates, toDisplay } from "../fx";
import { ctxOf } from "../lib";
import { M, notifyCustomer } from "../notify";
import { PayError, getProvider, settlePayment } from "../payments";
import { audit, can } from "./lib";
import type { Env } from "../types";

// Todos os valores da administração são mostrados numa só moeda (a moeda de exibição do site)
export function orderRoutes(a: Hono<Env>) {
  a.get("/orders", can("orders.view"), async (c) => {
    const tab = c.req.query("tab") ?? "active", q = `%${(c.req.query("q") ?? "").trim()}%`;
    const where = tab === "active" ? `o.status IN ('pending','in_progress','paid')` : tab === "completed" ? `o.status = 'completed'` : `1 = 1`;
    const [display, { rates }] = [await displayCurrency(c.env.DB), await getRates(c.env)];
    const { results } = await c.env.DB.prepare(
      `SELECT o.number, o.status, o.currency, o.fx_to_mzn AS fx, o.total_minor AS totalMinor, o.paid_minor AS paidMinor, o.created_at AS createdAt, cu.email, cu.name
       FROM orders o JOIN customers cu ON cu.id = o.customer_id
       WHERE ${where} AND (o.number LIKE ?1 OR cu.email LIKE ?1 OR cu.name LIKE ?1) ORDER BY o.created_at DESC LIMIT 200`
    ).bind(q).all<{ currency: string; fx: number; totalMinor: number; paidMinor: number }>();
    return c.json(results.map(({ fx, ...o }) => ({ ...o, totalMinor: toDisplay(o.totalMinor, o.currency, fx, display, rates), paidMinor: toDisplay(o.paidMinor, o.currency, fx, display, rates), currency: display })));
  });

  a.get("/orders/:number", can("orders.view"), async (c) => {
    const o = await c.env.DB.prepare(
      `SELECT o.id, o.number, o.status, o.currency, o.fx_to_mzn AS fx, o.total_minor AS totalMinor, o.paid_minor AS paidMinor, o.vat_included_minor AS vatMinor, o.created_at AS createdAt, o.completed_at AS completedAt,
              cu.email, cu.name, cu.phone FROM orders o JOIN customers cu ON cu.id = o.customer_id WHERE o.number = ?`
    ).bind(c.req.param("number")).first<{ id: string; currency: string; fx: number; totalMinor: number; paidMinor: number; vatMinor: number }>();
    if (!o) return c.json({ error: "Encomenda não encontrada." }, 404);
    const [display, { rates }] = [await displayCurrency(c.env.DB), await getRates(c.env)];
    const D = (m: number) => toDisplay(m, o.currency, o.fx, display, rates);
    const [items, pays, grants] = await Promise.all([
      c.env.DB.prepare(`SELECT title, price_minor AS priceMinor, payment_model AS paymentModel, due_now_minor AS dueNowMinor FROM order_items WHERE order_id = ?`).bind(o.id).all<{ priceMinor: number; dueNowMinor: number }>(),
      c.env.DB.prepare(`SELECT provider, method, status, amount_minor AS amountMinor, charged_minor AS chargedMinor, charged_currency AS chargedCurrency, created_at AS createdAt FROM payments WHERE order_id = ? ORDER BY created_at DESC`).bind(o.id).all<{ amountMinor: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(downloads),0) AS used FROM download_grants WHERE order_id = ?`).bind(o.id).first(),
    ]);
    const { id, fx, ...rest } = o; void id; void fx;
    return c.json({ ...rest, currency: display, orderCurrency: o.currency, orderTotalMinor: o.totalMinor, totalMinor: D(o.totalMinor), paidMinor: D(o.paidMinor), vatMinor: D(o.vatMinor),
      items: items.results.map((i) => ({ ...i, priceMinor: D(i.priceMinor), dueNowMinor: D(i.dueNowMinor) })), payments: pays.results.map((p) => ({ ...p, amountMinor: D(p.amountMinor) })), grants });
  });

  // Acções manuais: confirmar pagamento (ex.: transferência), cancelar, reembolsar. O cliente é notificado.
  a.post("/orders/:number/action", can("orders.manage"), async (c) => {
    const b = (await c.req.json().catch(() => null)) as { action?: string; note?: string; skipGateway?: boolean } | null;
    const o = await c.env.DB.prepare(
      `SELECT o.id, o.number, o.customer_id AS customerId, o.status, o.total_minor AS total, o.paid_minor AS paid, o.currency, COALESCE((SELECT SUM(due_now_minor) FROM order_items WHERE order_id = o.id),0) AS dueNow FROM orders o WHERE o.number = ?`
    ).bind(c.req.param("number")).first<{ id: string; number: string; customerId: string; status: string; total: number; paid: number; currency: string; dueNow: number }>();
    if (!o) return c.json({ error: "Encomenda não encontrada." }, 404);
    const db = c.env.DB, link = `/conta/encomendas/${o.number}`;
    if (b?.action === "confirm-payment") {
      if (!["pending", "in_progress"].includes(o.status)) return c.json({ error: "Esta encomenda não aceita pagamentos." }, 409);
      const due = o.paid < o.dueNow ? o.dueNow - o.paid : o.total - o.paid;
      if (due <= 0) return c.json({ error: "Sem valor em falta." }, 409);
      const ref = `manual_${crypto.randomUUID()}`;
      await db.prepare(`INSERT INTO payments (id, order_id, provider, method, provider_ref, amount_minor, currency, charged_minor, charged_currency) VALUES (?,?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(), o.id, "manual", "other", ref, due, o.currency, due, o.currency).run();
      await settlePayment(ctxOf(c), ref, "succeeded"); // notifica o cliente (pagamento confirmado pela administração / ficheiros disponíveis)
    } else if (b?.action === "cancel") {
      if (o.status !== "pending" || o.paid > 0) return c.json({ error: "Só é possível cancelar encomendas pendentes sem pagamentos." }, 409);
      await db.prepare(`UPDATE orders SET status = 'cancelled' WHERE id = ?`).bind(o.id).run();
      await notifyCustomer(ctxOf(c), o.customerId, "order.cancelled", M.cancelled(o.number), link);
    } else if (b?.action === "refund") {
      if (o.paid <= 0 || ["refunded", "cancelled"].includes(o.status)) return c.json({ error: "Nada para reembolsar." }, 409);
      if (!b.skipGateway) { // devolve o dinheiro pelo gateway (pagamentos manuais não têm gateway)
        const provider = getProvider(c.env);
        const { results: pays } = await db.prepare(`SELECT provider, provider_ref AS ref FROM payments WHERE order_id = ? AND status = 'succeeded'`).bind(o.id).all<{ provider: string; ref: string | null }>();
        for (const p of pays) {
          if (p.provider === "manual" || !p.ref || provider?.id !== p.provider || !provider.refund) continue;
          try { await provider.refund(p.ref, `Encomenda ${o.number}`, c.env); }
          catch (e) { console.error("refund failed", e); return c.json({ error: e instanceof PayError ? e.message : "Não foi possível pedir o reembolso ao gateway." }, e instanceof PayError ? e.status : 502); }
        }
      }
      await db.batch([
        db.prepare(`UPDATE orders SET status = 'refunded' WHERE id = ?`).bind(o.id),
        db.prepare(`UPDATE payments SET status = 'refunded' WHERE order_id = ? AND status = 'succeeded'`).bind(o.id),
        db.prepare(`UPDATE download_grants SET expires_at = datetime('now','-1 second') WHERE order_id = ?`).bind(o.id), // revoga downloads
      ]);
      await notifyCustomer(ctxOf(c), o.customerId, "order.refunded", M.refunded(o.number), link);
    } else return c.json({ error: "Acção inválida." }, 422);
    await audit(c, `order.${b.action}`, "order", o.number, b.note);
    return c.json({ ok: true });
  });

  a.get("/customers", can("customers.view"), async (c) => {
    const q = `%${(c.req.query("q") ?? "").trim()}%`;
    const { results } = await c.env.DB.prepare(
      `SELECT cu.id, cu.email, cu.name, cu.phone, cu.created_at AS createdAt, cu.last_seen_at AS lastSeenAt, (cu.google_sub IS NOT NULL) AS google,
              (SELECT COUNT(*) FROM orders WHERE customer_id = cu.id) AS orders
       FROM customers cu WHERE cu.deleted_at IS NULL AND (cu.email LIKE ?1 OR cu.name LIKE ?1) ORDER BY cu.created_at DESC LIMIT 300`
    ).bind(q).all();
    return c.json(results);
  });
  a.get("/customers/:id", can("customers.view"), async (c) => {
    const cu = await c.env.DB.prepare(`SELECT id, email, name, phone, created_at AS createdAt, last_seen_at AS lastSeenAt FROM customers WHERE id = ? AND deleted_at IS NULL`).bind(c.req.param("id")).first();
    if (!cu) return c.json({ error: "Cliente não encontrado." }, 404);
    const [display, { rates }] = [await displayCurrency(c.env.DB), await getRates(c.env)];
    const o = await c.env.DB.prepare(`SELECT number, status, currency, fx_to_mzn AS fx, total_minor AS totalMinor, created_at AS createdAt FROM orders WHERE customer_id = ? ORDER BY created_at DESC`).bind(c.req.param("id")).all<{ currency: string; fx: number; totalMinor: number }>();
    return c.json({ ...cu, orders: o.results.map(({ fx, ...r }) => ({ ...r, totalMinor: toDisplay(r.totalMinor, r.currency, fx, display, rates), currency: display })) });
  });
}
