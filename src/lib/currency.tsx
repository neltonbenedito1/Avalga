import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
// Moeda única do site, escolhida na administração (Definições). Os preços já chegam convertidos pelo servidor.
const Ctx = createContext<{ currency: string }>({ currency: "MZN" });
export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, set] = useState("MZN");
  useEffect(() => { fetch("/api/config").then((r) => r.json()).then((d: { currency?: string }) => d.currency && set(d.currency)).catch(() => {}); }, []);
  return <Ctx.Provider value={{ currency }}>{children}</Ctx.Provider>;
}
export const useCurrency = () => useContext(Ctx);
