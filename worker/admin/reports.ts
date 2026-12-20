import type { Hono } from "hono";
import { displayCurrency, getRates, toDisplay } from "../fx";
import { can } from "./lib";
import type { Env } from "../types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const range = (c: { req: { query: (k: string) => string | undefined } }) => {
  const to = DATE.test(c.req.query("to") ?? "") ? c.req.query("to")! : new Date().toISOString().slice(0, 10);
  const from = DATE.test(c.req.query("from") ?? "") ? c.req.query("from")! : new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  return { from, to };
};
const csv = (rows: (string | number)[][]) => rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
type PayRow = { at: string; number: string; method: string; status: string; amount: number; currency: string; fx: number };
const PAYSQL = `SELECT p.created_at AS at, o.number, p.method, p.status, p.amount_minor AS amount, o.currency, o.fx_to_mzn AS fx FROM payments p JOIN orders o ON o.id = p.order_id
  WHERE p.created_at >= ?1 AND p.created_at < date(?2, '+1 day') AND p.status IN ('succeeded','refunded') ORDER BY p.created_at LIMIT 20000`;

// Todos os relatórios usam uma única moeda (a de exibição), convertida com o câmbio gravado em cada encomenda
export function reportRoutes(a: Hono<Env>) {
  a.get("/reports/summary", async (c) => {
    const s = c.get("staff"), db = c.env.DB, out: Record<string, unknown> = {};
    const has = (p: string) => s.isOwner || s.permissions.includes(p);
    if (has("orders.view")) out.orders = await db.prepare(`SELECT SUM(status IN ('pending','in_progress','paid')) AS active, SUM(status = 'completed' AND completed_at >= datetime('now','-30 days')) AS completed30 FROM orders`).first();
    if (has("finance.view")) {
      const [display, { rates }] = [await displayCurrency(db), await getRates(c.env)];
      const { results } = await db.prepare(`SELECT p.amount_minor AS amount, o.currency, o.fx_to_mzn AS fx FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.status = 'succeeded' AND p.created_at >= datetime('now','-30 days')`).all<{ amount: number; currency: string; fx: number }>();
      out.revenue30 = { currency: display, minor: results.reduce((t, r) => t + toDisplay(r.amount, r.currency, r.fx, display, rates), 0) };
    }
    if (has("customers.view")) out.newCustomers30 = (await db.prepare(`SELECT COUNT(*) AS n FROM customers WHERE deleted_at IS NULL AND created_at >= datetime('now','-30 days')`).first<{ n: number }>())?.n ?? 0;
    return c.json(out);
  });

  a.get("/reports/analytics", can("analytics.view"), async (c) => {
    const { from, to } = range(c), db = c.env.DB;
    const end = `date(?2, '+1 day')`;
    const [days, visitors, newVisitors, newCustomers, totalCustomers, ordersDay, ordersTotals, pages, activeNow] = await Promise.all([
      db.prepare(`SELECT date(created_at) AS day, COUNT(*) AS views, COUNT(DISTINCT visitor_id) AS visitors, SUM(is_returning = 1) AS returningViews FROM page_views WHERE created_at >= ?1 AND created_at < ${end} GROUP BY day ORDER BY day`).bind(from, to).all(),
      db.prepare(`SELECT COUNT(DISTINCT visitor_id) AS n FROM page_views WHERE created_at >= ?1 AND created_at < ${end}`).bind(from, to).first<{ n: number }>(),
      db.prepare(`SELECT COUNT(*) AS n FROM (SELECT visitor_id, MIN(created_at) AS f FROM page_views GROUP BY visitor_id) WHERE f >= ?1 AND f < ${end}`).bind(from, to).first<{ n: number }>(),
      db.prepare(`SELECT COUNT(*) AS n FROM customers WHERE deleted_at IS NULL AND created_at >= ?1 AND created_at < ${end}`).bind(from, to).first<{ n: number }>(),
      db.prepare(`SELECT COUNT(*) AS n FROM customers WHERE deleted_at IS NULL`).first<{ n: number }>(),
      db.prepare(`SELECT date(created_at) AS day, COUNT(*) AS created, SUM(status = 'completed') AS completed FROM orders WHERE created_at >= ?1 AND created_at < ${end} GROUP BY day ORDER BY day`).bind(from, to).all(),
      db.prepare(`SELECT COUNT(*) AS made, SUM(status = 'completed') AS completed, SUM(status IN ('pending','in_progress','paid')) AS inProgress FROM orders WHERE created_at >= ?1 AND created_at < ${end}`).bind(from, to).first(),
      db.prepare(`SELECT path, COUNT(*) AS views FROM page_views WHERE created_at >= ?1 AND created_at < ${end} GROUP BY path ORDER BY views DESC LIMIT 10`).bind(from, to).all(),
      db.prepare(`SELECT COUNT(DISTINCT visitor_id) AS n FROM page_views WHERE created_at >= datetime('now','-30 minutes')`).first<{ n: number }>(),
    ]);
    const v = visitors?.n ?? 0, nv = newVisitors?.n ?? 0;
    return c.json({ from, to, visitors: v, newVisitors: nv, returningVisitors: Math.max(0, v - nv), newCustomers: newCustomers?.n ?? 0, totalCustomers: totalCustomers?.n ?? 0, activeNow: activeNow?.n ?? 0, orders: ordersTotals, days: days.results, ordersByDay: ordersDay.results, topPages: pages.results,
      note: "Visitas medidas apenas de quem aceitou cookies de análise." });
  });

  a.get("/reports/finance", can("finance.view"), async (c) => {
    const { from, to } = range(c), db = c.env.DB;
    const [display, { rates, fetchedAt }] = [await displayCurrency(db), await getRates(c.env)];
    const vat = Number((await db.prepare(`SELECT value FROM settings WHERE key = 'vat_rate'`).first<{ value: string }>())?.value ?? 16);
    const pays = (await db.prepare(PAYSQL).bind(from, to).all<PayRow>()).results;
    let revenue = 0, refunded = 0, count = 0;
    const byDay = new Map<string, number>(), byMethod = new Map<string, { minor: number; n: number }>();
    for (const p of pays) {
      const v = toDisplay(p.amount, p.currency, p.fx, display, rates);
      if (p.status === "refunded") { refunded += v; continue; }
      revenue += v; count++;
      byDay.set(p.at.slice(0, 10), (byDay.get(p.at.slice(0, 10)) ?? 0) + v);
      const m = byMethod.get(p.method) ?? { minor: 0, n: 0 }; m.minor += v; m.n++; byMethod.set(p.method, m);
    }
    const items = (await db.prepare(`SELECT oi.title, oi.price_minor AS price, o.currency, o.fx_to_mzn AS fx FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status = 'completed' AND o.completed_at >= ?1 AND o.completed_at < date(?2, '+1 day') LIMIT 20000`).bind(from, to).all<{ title: string; price: number; currency: string; fx: number }>()).results;
    const byProduct = new Map<string, { minor: number; n: number }>();
    for (const i of items) { const x = byProduct.get(i.title) ?? { minor: 0, n: 0 }; x.minor += toDisplay(i.price, i.currency, i.fx, display, rates); x.n++; byProduct.set(i.title, x); }
    const orders = (await db.prepare(`SELECT status, COUNT(*) AS n FROM orders WHERE created_at >= ?1 AND created_at < date(?2, '+1 day') GROUP BY status`).bind(from, to).all()).results;
    return c.json({ from, to, currency: display, vatRate: vat, revenue, refunded, payments: count, vatIncluded: Math.round((revenue * vat) / (100 + vat)), rateDate: fetchedAt,
      byDay: [...byDay].map(([day, minor]) => ({ day, minor })), byMethod: [...byMethod].map(([method, v]) => ({ method, ...v })),
      byProduct: [...byProduct].map(([title, v]) => ({ title, ...v })).sort((x, y) => y.minor - x.minor).slice(0, 20), orders });
  });

  a.get("/reports/finance.csv", can("finance.view"), async (c) => {
    const { from, to } = range(c);
    const [display, { rates }] = [await displayCurrency(c.env.DB), await getRates(c.env)];
    const rows = (await c.env.DB.prepare(PAYSQL).bind(from, to).all<PayRow>()).results;
    const body = csv([["data", "encomenda", "metodo", "estado", "valor_original", "moeda_original", `valor_${display}`], ...rows.map((r) => [r.at, r.number, r.method, r.status, (r.amount / 100).toFixed(2), r.currency, (toDisplay(r.amount, r.currency, r.fx, display, rates) / 100).toFixed(2)])]);
    return new Response("\uFEFF" + body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="vendas-${from}_${to}.csv"`, "Cache-Control": "no-store" } });
  });
}
