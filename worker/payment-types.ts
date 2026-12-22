import type { Bindings } from "./types";

export type Method = "mpesa" | "emola" | "mkesh" | "card";
/** Erro com mensagem segura para mostrar ao cliente. */
export class PayError extends Error { constructor(message: string, public status: 400 | 409 | 422 | 429 = 422) { super(message); } }

// amountMinor/currency = valor efectivamente cobrado (M-Pesa e e-Mola cobram sempre em MZN)
export type InitInput = { orderNumber: string; paymentId: string; amountMinor: number; currency: string; method: Method; phone?: string; email?: string; customerName?: string; returnUrl: string; webhookUrl: string };
export type InitResult = {
  providerRef: string;
  action: { type: "redirect"; url: string } | { type: "ussd_push" } | { type: "mock" };
  /** Se o gateway já respondeu com o resultado final (pago/recusado), indicá-lo aqui. */
  status?: "succeeded" | "failed"; failedReason?: string;
};
export type WebhookEvent = { providerRef: string; status: "succeeded" | "failed" };

export interface PaymentProvider {
  id: string;
  methods: Method[];
  /** Moedas aceites para cartão; se omitido, só MZN (os valores são convertidos para MZN). */
  cardCurrencies?: string[];
  init(input: InitInput, env: Bindings): Promise<InitResult>;
  /** Verifica a autenticidade do callback. null = inválido (400); "ignore" = válido mas sem acção (200). */
  parseWebhook(req: Request, env: Bindings): Promise<WebhookEvent | "ignore" | null>;
  /** Consulta o estado no gateway (reconciliação de pagamentos pendentes). null = ainda pendente. */
  checkStatus?(providerRef: string, env: Bindings): Promise<"succeeded" | "failed" | null>;
  /** Reembolso total pelo gateway. Lança PayError se não for possível. */
  refund?(providerRef: string, note: string, env: Bindings): Promise<void>;
}
