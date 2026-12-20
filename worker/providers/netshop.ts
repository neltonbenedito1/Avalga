import { PayError, type PaymentProvider } from "../payment-types";
import type { Bindings } from "../types";

// NetShop Gateway API · https://www.netshop.co.mz/docs  (base LIVE: não há ambiente de testes separado)
const DEFAULT_BASE = "https://www.netshop.co.mz/api/v1";
const base = (env: Bindings) => env.NETSHOP_API_BASE || DEFAULT_BASE;
const MIN_MZN: Record<string, number> = { mpesa: 10, emola: 10, card: 1 }; // mínimos por método (MT)
const enc = new TextEncoder();
type Charge = { id: string; status: "paid" | "pending" | "failed"; failed_reason?: string | null; checkout?: { hosted_url?: string } };

const headers = (env: Bindings, extra: Record<string, string> = {}) => ({
  Authorization: `Bearer ${env.NETSHOP_API_KEY}`, "X-Wallet-ID": String(env.NETSHOP_WALLET_ID), "Content-Type": "application/json", Accept: "application/json", ...extra,
});
const configured = (env: Bindings) => !!env.NETSHOP_API_KEY && !!env.NETSHOP_WALLET_ID;

function mapError(status: number, d: { error?: string; code?: string }): Error {
  const code = String(d?.error ?? d?.code ?? "");
  if (code === "amount_below_minimum") return new PayError("O valor está abaixo do mínimo do método de pagamento escolhido.");
  if (code === "amount_above_maximum") return new PayError("O valor está acima do máximo permitido para este método.");
  if (code === "method_disabled") return new PayError("Este método de pagamento está indisponível de momento.");
  if (code === "validation_error") return new PayError("Dados inválidos para o pagamento. Verifique o número de telemóvel.");
  if (status === 429) return new PayError("Demasiados pedidos. Tente novamente dentro de instantes.", 429);
  return new Error(`netshop ${status} ${code}`); // credenciais, rede, etc.: fica no registo; o cliente vê uma mensagem genérica
}

async function getCharge(env: Bindings, idOrRef: string): Promise<Charge | null> {
  const r = await fetch(`${base(env)}/charges/${encodeURIComponent(idOrRef)}`, { headers: headers(env), signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`netshop GET charge ${r.status}`);
  return (await r.json()) as Charge;
}

const eq = (a: string, b: string) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
// X-NetShop-Signature = HMAC-SHA256 do corpo com o segredo do webhook (aceita hex ou base64, com ou sem «sha256=»)
async function validSignature(secret: string, raw: string, header: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join(""), b64 = btoa(String.fromCharCode(...mac));
  const given = header.trim().replace(/^sha256=/i, "");
  return eq(given.toLowerCase(), hex) || eq(given, b64);
}

export const netshop: PaymentProvider = {
  id: "netshop",
  methods: ["mpesa", "emola", "card"],
  cardCurrencies: ["MZN", "ZAR"],

  async init(input, env) {
    if (!configured(env)) throw new Error("NetShop sem credenciais (NETSHOP_API_KEY / NETSHOP_WALLET_ID)");
    const amount = Math.round(input.amountMinor) / 100;
    const min = input.method === "card" && input.currency === "ZAR" ? 10 : MIN_MZN[input.method];
    if (amount < min) throw new PayError(`O valor mínimo para este método é ${min} ${input.currency === "ZAR" ? "ZAR" : "MT"}.`);
    const body: Record<string, unknown> = {
      amount, currency: input.currency, method: input.method,
      reference: `${input.orderNumber}-${input.paymentId.slice(0, 8)}`, metadata: { order: input.orderNumber, payment_id: input.paymentId },
    };
    if (input.method === "card") { if (input.email) body.customer_email = input.email; } else body.msisdn = `+${input.phone}`;
    if (input.returnUrl.startsWith("https://")) body.return_url = input.returnUrl.replace("{order}", input.orderNumber); // o cliente volta ao site (cartão)
    const r = await fetch(`${base(env)}/charges`, { method: "POST", headers: headers(env, { "Idempotency-Key": input.paymentId }), body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const d = (await r.json().catch(() => ({}))) as Charge & { error?: string };
    if (!r.ok) throw mapError(r.status, d);
    if (!d.id) throw new Error("netshop: resposta sem id");
    if (d.checkout?.hosted_url) return { providerRef: d.id, action: { type: "redirect", url: d.checkout.hosted_url } };
    if (input.method === "card") throw new Error("netshop: cartão sem hosted_url");
    if (d.status === "paid") return { providerRef: d.id, action: { type: "ussd_push" }, status: "succeeded" };
    if (d.status === "failed") return { providerRef: d.id, action: { type: "ussd_push" }, status: "failed", failedReason: d.failed_reason ?? undefined };
    return { providerRef: d.id, action: { type: "ussd_push" } }; // pendente: o cliente confirma o PIN no telemóvel
  },

  // Callback (webhook) da NetShop. O estado real é SEMPRE confirmado na API (fonte de verdade); a assinatura é verificada se houver segredo.
  async parseWebhook(req, env) {
    if (req.method !== "POST") return null;
    const raw = await req.text();
    let verified = false;
    if (env.NETSHOP_WEBHOOK_SECRET) {
      const sig = req.headers.get("x-netshop-signature") ?? "";
      if (!sig || !(await validSignature(env.NETSHOP_WEBHOOK_SECRET, raw, sig))) return null;
      verified = true;
    }
    let d: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    try { d = JSON.parse(raw); } catch { return null; }
    const event = String(d.event ?? d.type ?? "");
    if (event && !event.startsWith("charge.")) return "ignore"; // refund.*, payout.*, dispute.*…
    const o = d.data?.object ?? d.data ?? d;
    const key = String(o?.id ?? o?.charge_id ?? o?.reference ?? d.id ?? "");
    if (!key) return null;
    let ch: Charge | null;
    try { ch = await getCharge(env, key); }
    catch (e) { // API indisponível: com assinatura válida confia-se no evento; senão falha para a NetShop repetir
      if (verified && event === "charge.paid") return { providerRef: key, status: "succeeded" };
      if (verified && event === "charge.failed") return { providerRef: key, status: "failed" };
      throw e;
    }
    if (!ch) return null;
    if (ch.status === "paid") return { providerRef: ch.id, status: "succeeded" };
    if (ch.status === "failed") return { providerRef: ch.id, status: "failed" };
    return "ignore"; // ainda pendente
  },

  async checkStatus(ref, env) {
    const ch = await getCharge(env, ref);
    return ch?.status === "paid" ? "succeeded" : ch?.status === "failed" ? "failed" : null;
  },

  async refund(ref, note, env) {
    const r = await fetch(`${base(env)}/refunds`, { method: "POST", headers: headers(env, { "Idempotency-Key": `refund-${ref}` }), body: JSON.stringify({ charge_id: ref, reason: "requested_by_customer", note: note.slice(0, 200) }), signal: AbortSignal.timeout(20000) });
    if (r.ok) return;
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    if (d.error === "automatic_refunds_disabled") throw new PayError("Os reembolsos automáticos estão desactivados na NetShop. Reembolse no painel da NetShop e use «Marcar como reembolsada (já devolvido)».", 409);
    if (d.error === "charge_not_refundable" || d.error === "refund_exceeds_remaining" || d.error === "refund_exceeds_charge") throw new PayError("A NetShop indica que esta cobrança já não é reembolsável (já reembolsada ou não paga).");
    throw new Error(`netshop refund ${r.status} ${d.error ?? ""}`);
  },
};
