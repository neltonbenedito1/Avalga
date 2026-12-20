import type { Hono } from "hono";
import { getRates } from "../fx";
import { emailReady } from "../notify";
import { audit, can } from "./lib";
import type { Env } from "../types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const codes = (rates: Record<string, number>) => Object.keys(rates).filter((k) => /^[A-Z]{3}$/.test(k)).sort();
const setSetting = (db: D1Database, key: string, value: string) => db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(key, value).run();

export function settingsRoutes(a: Hono<Env>) {
  // Moeda de exibição e moedas disponíveis para o preço dos produtos
  a.get("/currencies", async (c) => {
    const { rates } = await getRates(c.env);
    const display = (await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'display_currency'`).first<{ value: string }>())?.value ?? "MZN";
    return c.json({ display, available: codes(rates) });
  });

  a.get("/settings", can("settings.manage"), async (c) => {
    const fx = await getRates(c.env);
    const s = Object.fromEntries((await c.env.DB.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>()).results.map((r) => [r.key, r.value]));
    return c.json({ displayCurrency: s.display_currency ?? "MZN", vatRate: Number(s.vat_rate ?? 16), adminNotifyEmails: s.admin_notify_emails ?? "", available: codes(fx.rates), fx: { fetchedAt: fx.fetchedAt, live: fx.live }, email: { configured: emailReady(c.env), provider: c.env.EMAIL_PROVIDER || null } });
  });

  a.put("/settings", can("settings.manage"), async (c) => {
    const b = (await c.req.json().catch(() => null)) as { displayCurrency?: string; vatRate?: unknown; adminNotifyEmails?: string } | null;
    const { rates } = await getRates(c.env), vat = Number(b?.vatRate);
    if (!b?.displayCurrency || !rates[b.displayCurrency]) return c.json({ error: "Moeda de exibição inválida." }, 422);
    if (!Number.isFinite(vat) || vat < 0 || vat > 50) return c.json({ error: "IVA inválido (0 a 50 %)." }, 422);
    const emails = String(b.adminNotifyEmails ?? "").split(/[,;\s]+/).filter(Boolean);
    if (emails.length > 10 || emails.some((e) => !EMAIL_RE.test(e))) return c.json({ error: "Emails de alerta inválidos (máximo 10)." }, 422);
    await Promise.all([setSetting(c.env.DB, "display_currency", b.displayCurrency), setSetting(c.env.DB, "vat_rate", String(vat)), setSetting(c.env.DB, "admin_notify_emails", emails.join(","))]);
    await audit(c, "settings.update", "settings", undefined, `moeda ${b.displayCurrency}`);
    return c.json({ ok: true });
  });

  a.post("/settings/fx-refresh", can("settings.manage"), async (c) => {
    const fx = await getRates(c.env, true);
    return c.json({ fetchedAt: fx.fetchedAt, live: fx.live });
  });
}
