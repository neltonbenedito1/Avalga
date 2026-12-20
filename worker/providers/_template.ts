// MODELO de adaptador de gateway (não é importado). Copie para worker/providers/<id>.ts e preencha com a documentação do gateway.
import type { PaymentProvider } from "../payment-types";

export const exemplo: PaymentProvider = {
  id: "exemplo",                       // = PAYMENTS_PROVIDER e id na página Pagamentos
  methods: ["mpesa", "emola", "card"],  // métodos suportados
  cardCurrencies: ["MZN"],              // moedas aceites para cartão (M-Pesa/e-Mola cobram em MZN)

  // Cria o pagamento no gateway. input.webhookUrl = callback configurado na administração; input.returnUrl = página de retorno.
  // input.amountMinor/currency = valor realmente cobrado (unidades menores; MZN 100 = 1,00).
  async init(input, env) {
    // const r = await fetch("https://API-DO-GATEWAY/…", { method: "POST", headers: { Authorization: `Bearer ${env.GATEWAY_API_KEY}` }, body: JSON.stringify({ … callback: input.webhookUrl, return: input.returnUrl }) });
    // if (!r.ok) throw new Error(`gateway ${r.status}`);
    // const d = await r.json();
    // return { providerRef: d.id, action: { type: "redirect", url: d.checkoutUrl } };   // cartão (redirecção)
    // return { providerRef: d.id, action: { type: "ussd_push" } };                       // M-Pesa/e-Mola (pedido no telemóvel)
    void input; void env;
    throw new Error("adaptador não implementado");
  },

  // Chamado pelo callback. OBRIGATÓRIO: verificar a autenticidade (assinatura HMAC do gateway, segredo partilhado,
  // ou — mais seguro — confirmar o estado na API do gateway com o providerRef). Devolver null se inválido.
  async parseWebhook(req, env) {
    // const body = await req.text(); /* verificar assinatura com env.GATEWAY_WEBHOOK_SECRET */
    // const d = JSON.parse(body);
    // return { providerRef: d.id, status: d.status === "COMPLETED" ? "succeeded" : "failed" };
    void req; void env;
    return null;
  },
};
