import type { PaymentProvider } from "../payment-types";
import { netshop } from "./netshop";
import { pay } from "./pay";

// Adaptadores de gateways. O id usado em PAYMENTS_PROVIDER (wrangler.toml) tem de existir aqui.
export const providers: Record<string, PaymentProvider> = { pay, netshop };
