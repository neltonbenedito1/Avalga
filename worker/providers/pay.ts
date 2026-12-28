import { PayError, type PaymentProvider } from "../payment-types";
import type { Bindings } from "../types";

// PAY · pay.co.mz  (documentação: https://pay.co.mz/docs · base LIVE, sem sandbox)
// Cobre M-Pesa, e-Mola e cartões Visa/Mastercard (tudo em MZN). A API não documenta reembolsos nem consulta por ID:
// o estado confirma-se por referência (GET /charges?reference=PAY-…) e o callback assina-se com HMAC-SHA256.
const DEFAULT_BASE = "https://pay.co.mz/api/public/v1";
const base = (env: Bindings) => (env.PAY_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");
const MIN_MZN: Record<string, number> = { mpesa: 10, emola: 5, mkesh: 10, card: 50 }; // mínimos por método (MT)
const PAID = new Set(["succeeded", "successful", "paid"]);
const FAILED = new Set(["failed", "cancelled", "canceled", "expired", "reversed"]);
const enc = new TextEncoder();
type Charge = { reference?: string; state?: string; status?: string; checkout_url?: string | null; failed_reason?: string | null };

// A PAY tem uma carteira por método (M-Pesa, e-Mola, mKesh, cartão), cada uma com o seu ID de 5 dígitos
const walletFor = (env: Bindings, method: string) =>
  ({ mpesa: env.PAY_WALLET_MPESA, emola: env.PAY_WALLET_EMOLA, mkesh: env.PAY_WALLET_MKESH, card: env.PAY_WALLET_CARD } as Record<string, string | undefined>)[method]?.trim() || env.PAY_WALLET_ID?.trim() || "";
const headers = (env: Bindings, extra: Record<string, string> = {}, wallet = ""): Record<string, string> => ({
  Authorization: `Bearer ${env.PAY_API_KEY}`, "X-Merchant-Id": String(env.PAY_MERCHANT_ID),
  ...(wallet ? { "X-Wallet-Id": wallet } : {}),
  "Content-Type": "application/json", Accept: "application/json", ...extra,
});
const configured = (env: Bindings) => !!env.PAY_API_KEY && !!env.PAY_MERCHANT_ID;
const stateOf = (c: Charge | null | undefined): "paid" | "failed" | "pending" => {
  const s = String(c?.state ?? c?.status ?? "").toLowerCase();
  return PAID.has(s) ? "paid" : FAILED.has(s) ? "failed" : "pending";
};

function mapError(status: number, d: { error?: string }): Error {
  const code = String(d?.error ?? "");
  if (code === "invalid_amount") return new PayError("O valor não é válido para o método de pagamento escolhido.");
  if (code === "invalid_msisdn") return new PayError("Número de telemóvel inválido para o método escolhido.");
  if (code === "invalid_method" || code === "method_not_allowed") return new PayError("Este método de pagamento está indisponível de momento.");
  if (code === "invalid_wallet") return new Error(`pay ${status} invalid_wallet: confirme o ID da carteira deste método (PAY_WALLET_MPESA / _EMOLA / _MKESH / _CARD)`);
  if (code === "rate_limited" || status === 429) return new PayError("Demasiados pedidos. Tente novamente dentro de instantes.", 429);
  if (code === "provider_unavailable" || code === "service_unavailable") return new PayError("O serviço de pagamento está indisponível de momento. Tente novamente dentro de instantes.");
  if (code === "idempotency_conflict") return new PayError("Este pagamento já foi iniciado com outros dados. Volte à encomenda e tente de novo.", 409);
  return new Error(`pay ${status} ${code} ${String((d as { message?: string })?.message ?? "").slice(0, 200)}`.trim()); // credenciais, carteira, rede…: fica no registo; o cliente vê uma mensagem genérica
}

// Consulta uma cobrança pela referência (a API só documenta a pesquisa por referência)
async function getCharge(env: Bindings, ref: string): Promise<Charge | null> {
  const r = await fetch(`${base(env)}/charges?reference=${encodeURIComponent(ref)}`, { headers: headers(env), signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`pay GET charges ${r.status}`);
  const d = (await r.json().catch(() => null)) as Record<string, any> | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  const box = d?.data ?? d?.charges ?? d?.items ?? d;
  const list: Charge[] = Array.isArray(box) ? box : box && typeof box === "object" ? (Array.isArray(box.charges) ? box.charges : [box]) : [];
  return list.find((c) => c?.reference === ref) ?? null;
}

const eq = (a: string, b: string) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
// X-Pay-Signature: t=<segundos>,v1=<hex HMAC-SHA256 de «t.corpo»>; rejeita se o tempo diferir mais de 300 s
async function validSignature(secret: string, raw: string, header: string) {
  const parts = Object.fromEntries(header.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
  const t = Number(parts.t), v1 = String(parts.v1 ?? "").toLowerCase();
  if (!Number.isFinite(t) || !v1 || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${parts.t}.${raw}`)));
  return eq(v1, [...mac].map((b) => b.toString(16).padStart(2, "0")).join(""));
}

export const pay: PaymentProvider = {
  id: "pay",
  methods: ["mpesa", "emola", "mkesh", "card"],
  // sem cardCurrencies: cartão e móveis cobram em MZN (valores noutras moedas são convertidos no pagamento)

  async init(input, env) {
    if (!configured(env)) throw new Error("PAY sem credenciais (PAY_API_KEY / PAY_MERCHANT_ID)");
    const amount = Math.round(input.amountMinor) / 100;
    const min = MIN_MZN[input.method];
    if (amount < min) throw new PayError(`O valor mínimo para este método é ${min} MT.`);
    const body: Record<string, unknown> = { method: input.method, amount, customer_name: (input.customerName || "Cliente AVALGA").slice(0, 120) };
    if (input.email) body.customer_email = input.email;
    if (input.method === "card") { if (input.returnUrl.startsWith("https://")) body.return_url = input.returnUrl.replace("{order}", input.orderNumber); }
    else body.customer_contact = String(input.phone ?? "").replace(/\D/g, "");
    const send = async (b: Record<string, unknown>, key: string) => {
      const r = await fetch(`${base(env)}/charges`, { method: "POST", headers: headers(env, { "Idempotency-Key": key }, walletFor(env, input.method)), body: JSON.stringify(b), signal: AbortSignal.timeout(20000) });
      return { r, j: (await r.json().catch(() => ({}))) as { data?: Charge; error?: string } };
    };
    let { r, j } = await send(body, input.paymentId);
    if (!r.ok && j.error === "invalid_return_url" && body.return_url) {
      // a PAY recusou o URL de retorno (ex.: domínio *.workers.dev): cria a cobrança sem ele; o cliente conclui na página da PAY
      console.error(`pay rejected return_url ${String(body.return_url)}; retrying without it`);
      delete body.return_url;
      ({ r, j } = await send(body, `${input.paymentId}-nr`));
    }
    if (!r.ok) throw mapError(r.status, j);
    const d = j.data;
    if (!d?.reference) throw new Error("pay: resposta sem referência");
    if (input.method === "card") {
      if (!d.checkout_url) throw new Error("pay: cartão sem checkout_url");
      return { providerRef: d.reference, action: { type: "redirect", url: d.checkout_url } };
    }
    const st = stateOf(d);
    if (st === "paid") return { providerRef: d.reference, action: { type: "ussd_push" }, status: "succeeded" };
    if (st === "failed") return { providerRef: d.reference, action: { type: "ussd_push" }, status: "failed", failedReason: d.failed_reason ?? undefined };
    return { providerRef: d.reference, action: { type: "ussd_push" } }; // pendente: o cliente confirma o PIN no telemóvel
  },

  // Callback (webhook) da PAY. O estado real é SEMPRE confirmado na API; a assinatura é verificada se houver segredo.
  async parseWebhook(req, env) {
    if (req.method !== "POST") return null;
    const raw = await req.text();
    let verified = false;
    if (env.PAY_WEBHOOK_SECRET) {
      const sig = req.headers.get("x-pay-signature") ?? "";
      if (!sig || !(await validSignature(env.PAY_WEBHOOK_SECRET, raw, sig))) return null;
      verified = true;
    }
    let d: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    try { d = JSON.parse(raw); } catch { return null; }
    const event = String(d.event ?? req.headers.get("x-pay-event") ?? "");
    if (event && !event.startsWith("payment.")) return "ignore"; // payout.paid…
    const ref = String(d.data?.reference ?? d.reference ?? "");
    if (!ref) return null;
    let ch: Charge | null;
    try { ch = await getCharge(env, ref); }
    catch (e) { // API indisponível: com assinatura válida confia-se no evento; senão falha para a PAY repetir
      if (verified && event === "payment.succeeded") return { providerRef: ref, status: "succeeded" };
      if (verified && event === "payment.failed") return { providerRef: ref, status: "failed" };
      throw e;
    }
    if (!ch) return null;
    const st = stateOf(ch);
    if (st === "paid") return { providerRef: ref, status: "succeeded" };
    if (st === "failed") return { providerRef: ref, status: "failed" };
    return "ignore"; // ainda pendente
  },

  async checkStatus(ref, env) {
    const st = stateOf(await getCharge(env, ref));
    return st === "paid" ? "succeeded" : st === "failed" ? "failed" : null;
  },

  // A API da PAY não documenta reembolsos: não marcar como devolvido sem devolver o dinheiro
  async refund() {
    throw new PayError("A PAY não tem reembolso automático. Reembolse no painel da PAY (pay.co.mz) e use «Marcar como reembolsada (já devolvido)».", 409);
  },
};
