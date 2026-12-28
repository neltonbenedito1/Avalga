import type { Hono } from "hono";
import { GATEWAYS, GATEWAY_IDS, allSettings, gatewayUrls } from "../gateway";
import { isProd, randomToken } from "../lib";
import { providers } from "../providers";
import { audit, can } from "./lib";
import type { Env } from "../types";

const setSetting = (db: D1Database, key: string, value: string) =>
  value ? db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(key, value).run() : db.prepare(`DELETE FROM settings WHERE key = ?`).bind(key).run();

// Administração → Pagamentos: URLs de callback e de retorno dos gateways, segredo e registo das chamadas recebidas
export function gatewayRoutes(a: Hono<Env>) {
  const S = can("settings.manage");

  a.get("/payments/config", S, async (c) => {
    const origin = new URL(c.req.url).origin, prod = isProd(c), s = await allSettings(c.env.DB);
    const gateways = await Promise.all(GATEWAYS.filter((g) => g.id !== "mock" || !prod).map(async (g) => {
      const u = await gatewayUrls(c.env, origin, g.id);
      return { id: g.id, label: g.label, implemented: g.id === "mock" || !!providers[g.id], active: c.env.PAYMENTS_PROVIDER === g.id, callback: u.callback, ping: `${u.base}/api/webhooks/${g.id}/ping`, custom: u.custom, secretSet: u.hasSecret };
    }));
    const base = await gatewayUrls(c.env, origin, "x");
    const { results: logs } = await c.env.DB.prepare(`SELECT id, provider, ok, status, detail, created_at AS createdAt FROM webhook_log ORDER BY id DESC LIMIT 30`).all<{ ok: number }>();
    return c.json({ activeProvider: c.env.PAYMENTS_PROVIDER || null, publicUrl: s.public_url ?? "", resolvedBase: base.base, returnUrl: s.pay_return_url ?? "", returnDefault: `${base.base}/conta/encomendas/{order}?retorno=1`, gateways, logs: logs.map((l) => ({ ...l, ok: !!l.ok })) });
  });

  a.put("/payments/config", S, async (c) => {
    const b = (await c.req.json().catch(() => null)) as { publicUrl?: string; returnUrl?: string; callbacks?: Record<string, string> } | null;
    const prod = isProd(c);
    const okUrl = (u: string) => { try { const x = new URL(u); return u.length <= 300 && (x.protocol === "https:" || (!prod && x.protocol === "http:")); } catch { return false; } };
    const pub = String(b?.publicUrl ?? "").trim(), ret = String(b?.returnUrl ?? "").trim();
    if (pub && !okUrl(pub)) return c.json({ error: "URL público inválido. Use o endereço do site com https://" }, 422);
    if (ret && !okUrl(ret)) return c.json({ error: "URL de retorno inválido. Use https://… (pode incluir {order})." }, 422);
    const tasks = [setSetting(c.env.DB, "public_url", pub ? new URL(pub).origin : ""), setSetting(c.env.DB, "pay_return_url", ret)];
    for (const id of GATEWAY_IDS) {
      const u = String(b?.callbacks?.[id] ?? "").trim();
      if (u && !okUrl(u)) return c.json({ error: `URL de callback inválido para ${id}.` }, 422);
      if (b?.callbacks && id in b.callbacks) tasks.push(setSetting(c.env.DB, `pay_callback_${id}`, u));
    }
    await Promise.all(tasks);
    await audit(c, "payments.config", "settings");
    return c.json({ ok: true });
  });

  // Segredo no URL do callback (recomendado): gera/regenera ou remove
  a.post("/payments/secret", S, async (c) => {
    const b = (await c.req.json().catch(() => null)) as { gateway?: string; action?: string } | null;
    if (!b?.gateway || !GATEWAY_IDS.includes(b.gateway)) return c.json({ error: "Gateway inválido." }, 422);
    await setSetting(c.env.DB, `pay_secret_${b.gateway}`, b.action === "remove" ? "" : randomToken(24));
    await audit(c, "payments.secret", "settings", b.gateway, b.action ?? "generate");
    return c.json({ ok: true });
  });
}
