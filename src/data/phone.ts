// Números móveis de Moçambique por operadora (partilhado entre o site e o servidor)
export type MobileMethod = "mpesa" | "emola" | "mkesh";
export const MOBILE_RULES: Record<MobileMethod, { re: RegExp; prefixes: string[]; name: string }> = {
  mpesa: { re: /^(?:\+?258)?(8[45]\d{7})$/, prefixes: ["84", "85"], name: "M-Pesa (Vodacom)" },
  emola: { re: /^(?:\+?258)?(8[678]\d{7})$/, prefixes: ["86", "87", "88"], name: "e-Mola (Movitel)" },
  mkesh: { re: /^(?:\+?258)?(8[23]\d{7})$/, prefixes: ["82", "83"], name: "mKesh (Tmcel)" },
};
/** Devolve o número no formato 258XXXXXXXXX ou null se não pertencer à operadora. */
export function normalizeMobile(method: MobileMethod, raw: string): string | null {
  const m = MOBILE_RULES[method].re.exec(raw.replace(/[\s().-]/g, ""));
  return m ? `258${m[1]}` : null;
}
export function mobileError(method: MobileMethod, lang: "pt" | "en" = "pt") {
  const r = MOBILE_RULES[method], p = r.prefixes.map((x) => `+258${x}`).join(lang === "pt" ? " ou " : " or ");
  return lang === "pt" ? `Número inválido para ${r.name}: deve começar por ${p}, seguido de 7 dígitos.` : `Invalid number for ${r.name}: it must start with ${p}, followed by 7 digits.`;
}
