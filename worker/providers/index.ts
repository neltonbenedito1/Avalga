import type { PaymentProvider } from "../payment-types";
import { netshop } from "./netshop";

// Adaptadores de gateways. O id usado em PAYMENTS_PROVIDER (wrangler.toml) tem de existir aqui.
export const providers: Record<string, PaymentProvider> = { netshop };
