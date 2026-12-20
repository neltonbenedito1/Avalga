import type { Bindings } from "./types";

// Câmbio com dados reais: ExchangeRate-API (acesso aberto, atribuição obrigatória, actualização diária).
// Em caso de falha usa a última taxa guardada; sem nenhuma, usa as taxas manuais de reserva.
export type Rates = Record<string, number>;
export type FxInfo = { rates: Rates; fetchedAt: string | null; live: boolean };
let mem: (FxInfo & { at: number }) | null = null;
const TTL_MS = 12 * 3600_000;
const sqlTime = () => new Date().toISOString().slice(0, 19).replace("T", " ");
const parseTime = (s: string) => Date.parse(s.replace(" ", "T") + "Z");

export async function getRates(env: Bindings, force = false): Promise<FxInfo> {
  if (!force && mem && Date.now() - mem.at < 300_000) return mem;
  const row = await env.DB.prepare(`SELECT rates, fetched_at AS fetchedAt FROM fx_cache WHERE id = 1`).first<{ rates: string; fetchedAt: string }>();
  let rates: Rates | null = row ? (JSON.parse(row.rates) as Rates) : null;
  let fetchedAt = row?.fetchedAt ?? null;
  if (force || !row || Date.now() - parseTime(row.fetchedAt) > TTL_MS) {
    try {
      const r = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(4000) });
      const d = (await r.json()) as { result?: string; rates?: Rates };
      if (d.result === "success" && d.rates?.MZN) {
        rates = d.rates; fetchedAt = sqlTime();
        await env.DB.prepare(`INSERT INTO fx_cache (id, rates, fetched_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET rates = excluded.rates, fetched_at = excluded.fetched_at`).bind(JSON.stringify(rates), fetchedAt).run();
      }
    } catch { /* mantém a última taxa conhecida */ }
  }
  if (!rates) {
    const { results } = await env.DB.prepare(`SELECT code, rate_to_base AS r FROM currencies`).all<{ code: string; r: number }>();
    rates = Object.fromEntries(results.map((x) => [x.code, x.r])); if (!rates.MZN) rates.MZN = 1; fetchedAt = null;
  }
  mem = { rates, fetchedAt, live: !!fetchedAt && Date.now() - parseTime(fetchedAt) < 48 * 3600_000, at: Date.now() };
  return mem;
}

export const convert = (minor: number, from: string, to: string, rates: Rates): number | null => {
  if (from === to) return minor;
  const a = rates[from], b = rates[to];
  return a && b ? Math.round((minor / a) * b) : null;
};
export const roundWhole = (minor: number) => Math.round(minor / 100) * 100;
export const fxToMzn = (cur: string, rates: Rates) => (cur === "MZN" ? 1 : rates.MZN && rates[cur] ? rates.MZN / rates[cur] : 1);
export async function displayCurrency(db: D1Database) {
  return (await db.prepare(`SELECT value FROM settings WHERE key = 'display_currency'`).first<{ value: string }>())?.value || "MZN";
}
/** Preço de um produto na moeda de exibição (null se não houver taxa). */
export function priceInDisplay(p: { price_minor: number | null; price_currency: string }, display: string, rates: Rates): number | null {
  if (p.price_minor == null) return null;
  if (p.price_currency === display) return p.price_minor;
  const v = convert(p.price_minor, p.price_currency, display, rates);
  return v == null ? null : roundWhole(v);
}
/** Valor de uma encomenda/pagamento na moeda de exibição (usa a taxa gravada no momento da compra). */
export function toDisplay(minor: number, currency: string, fx: number, display: string, rates: Rates): number {
  if (currency === display) return minor;
  return convert(Math.round(minor * fx), "MZN", display, rates) ?? minor;
}
