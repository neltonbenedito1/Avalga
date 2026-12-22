export type Bindings = {
  DB: D1Database; FILES: R2Bucket; ASSETS: Fetcher;
  ENVIRONMENT?: string;          // "production" por defeito; "development" em .dev.vars
  GOOGLE_CLIENT_ID?: string;
  PAYMENTS_PROVIDER?: string;    // "mock" só funciona fora de produção
  ADMIN_SETUP_TOKEN?: string;
  PAY_API_KEY?: string;          // segredo (sk_live_…) da PAY (pay.co.mz)
  PAY_MERCHANT_ID?: string;      // Merchant ID de 10 dígitos
  PAY_WALLET_MPESA?: string;     // ID (5 dígitos) da carteira M-Pesa
  PAY_WALLET_EMOLA?: string;     // ID da carteira e-Mola
  PAY_WALLET_MKESH?: string;     // ID da carteira mKesh
  PAY_WALLET_CARD?: string;      // ID da carteira Visa/Mastercard
  PAY_WALLET_ID?: string;        // carteira por defeito, se um método não tiver a sua
  PAY_API_BASE?: string;         // só para testes (por defeito https://pay.co.mz/api/public/v1)
  PAY_WEBHOOK_SECRET?: string;   // segredo do webhook (assinatura X-Pay-Signature)
  NETSHOP_API_KEY?: string;      // segredo (ns_live_…)
  NETSHOP_WALLET_ID?: string;    // Wallet ID de 6 dígitos
  NETSHOP_API_BASE?: string;     // só para testes (por defeito https://www.netshop.co.mz/api/v1)
  NETSHOP_WEBHOOK_SECRET?: string; // segredo do webhook (assinatura X-NetShop-Signature)
  EMAIL_PROVIDER?: string;       // "resend" | "console" (desenvolvimento)
  EMAIL_FROM?: string;
  RESEND_API_KEY?: string;       // segredo
  SITE_URL?: string;    // segredo exigido no primeiro acesso ao /admin
};
export type Customer = { id: string; email: string; name: string | null; phone: string | null; locale: string; hasPassword: boolean; notifyPublications: boolean };
export type Ctx = { env: Bindings; origin: string };
export type Staff = { id: string; email: string; name: string; isOwner: boolean; mustChange: boolean; permissions: string[] };
export type Env = { Bindings: Bindings; Variables: { customer: Customer; staff: Staff } };
