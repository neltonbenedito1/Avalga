import { sha256hex } from "./lib";
import type { Bindings } from "./types";

// Gateways conhecidos (o id tem de coincidir com o nome do adaptador em worker/providers e com PAYMENTS_PROVIDER)
export const GATEWAYS = [
  { id: "pay", label: "PAY (pay.co.mz)" },
  { id: "netshop", label: "NetShop (netshop.co.mz)" },
  { id: "mock", label: "Simulado (só desenvolvimento)" },
  { id: "custom", label: "Outro gateway" },
] as const;
export const GATEWAY_IDS: string[] = GATEWAYS.map((g) => g.id);

export const getSetting = async (db: D1Database, key: string) => (await db.prepare(`SELECT value FROM settings WHERE key = ?`).bind(key).first<{ value: string }>())?.value ?? "";
export const allSettings = async (db: D1Database) => Object.fromEntries((await db.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>()).results.map((r) => [r.key, r.value]));
export const safeEqual = async (a: string, b: string) => (await sha256hex(a)) === (await sha256hex(b));

/** URLs entregues ao gateway: callback (webhook) e página de retorno. Configuráveis em Administração → Pagamentos. */
export async function gatewayUrls(env: Bindings, origin: string, id: string, order?: string) {
  const s = await allSettings(env.DB);
  const base = (s.public_url || env.SITE_URL || origin).replace(/\/+$/, "");
  const secret = s[`pay_secret_${id}`] || "";
  const callback = s[`pay_callback_${id}`] || `${base}/api/webhooks/${id}${secret ? `/${secret}` : ""}`;
  const ret = (s.pay_return_url || `${base}/conta/encomendas/{order}?retorno=1`).replace("{order}", order ?? "{order}");
  return { base, callback, ret, hasSecret: !!secret, custom: s[`pay_callback_${id}`] || "" };
}

export async function logWebhook(env: Bindings, provider: string, ok: boolean, status: number, detail: string, ip: string) {
  try { await env.DB.prepare(`INSERT INTO webhook_log (provider, ok, status, detail, ip_hash) VALUES (?,?,?,?,?)`).bind(provider.slice(0, 40), ok ? 1 : 0, status, detail.slice(0, 200), (await sha256hex(ip)).slice(0, 16)).run(); } catch { /* o registo nunca bloqueia o callback */ }
}
