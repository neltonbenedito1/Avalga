import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLang } from "../i18n";

// Conteúdo editável na administração (aba «Site»). Campos nulos = usar o texto/imagem original do site.
export type SiteData = {
  heroes: string[]; rotate: boolean; aboutImage: string | null; about: string | null; vision: string | null; whatsapp: string | null;
  social: { platform: string; url: string }[]; legal: { privacy: string | null; terms: string | null };
};
const EMPTY: SiteData = { heroes: [], rotate: false, aboutImage: null, about: null, vision: null, whatsapp: null, social: [], legal: { privacy: null, terms: null } };
const Ctx = createContext<SiteData>(EMPTY);

export function SiteProvider({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  const [site, setSite] = useState<SiteData>(EMPTY);
  useEffect(() => { fetch(`/api/site?lang=${lang}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setSite).catch(() => {}); }, [lang]);
  return <Ctx.Provider value={site}>{children}</Ctx.Provider>;
}
export const useSite = () => useContext(Ctx);
export const whatsappNumber = (s: SiteData) => s.whatsapp ?? import.meta.env.VITE_WHATSAPP ?? "258000000000";
