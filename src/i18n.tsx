import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "pt" | "en";

const dict = {
  pt: {
    nav: ["Início", "Sobre", "Serviços", "Projectos", "Loja", "Artigos", "Contacto"],
    heroA: "Conosco, cada projeto", heroB: "ganha ", heroHl: "vida", heroC: " e essência.",
    aboutTitle: "Sobre Nós",
    aboutText: "Somos AVALGA, empresa de arquitectura e desenvolvimento territorial fundada em 2024. Focada em transformar territórios com potencial inexplorado em pólos de desenvolvimento económico e social.",
    discover: "Descubra mais",
    vision: "Visão",
    visionText: "Visualizamos um País onde cada distrito alcança o seu potencial de desenvolvimento. Transformamos áreas subaproveitadas em territórios prósperos, criando empregos, riqueza e qualidade de vida.",
    values: "Valores",
    valueNames: ["Sustentabilidade", "Inovação", "Ética", "Qualidade", "Empoderamento social"],
    projects: "Nossos Projectos",
    services: "Nossos Serviços",
    serviceItems: [
      ["Arquitectura & Construção", "Projectos de arquitectura residencial e comercial."],
      ["Desenvolvimento Territorial", "Estudos, masterplans e ordenamento territorial."],
      ["Gestão de Projectos", "Parcerias público-privadas e consultoria."],
    ],
    forSale: "Projectos à Venda",
    more: "Ver mais",
    contact: "Entrar em Contacto",
    footLinks: "Links Úteis", footPolicies: "Políticas", footFollow: "Siga-nos",
    footNav: ["Sobre Nós", "Projectos", "Serviços", "Loja", "Contacto"],
    footPol: ["Privacidade", "Termos de Uso", "Cookies"],
    rights: "© 2025 Avalga. Todos os direitos reservados.", madeWith: "Feito com", madeBy: "por Avalga",
    menu: "Menu", search: "Pesquisar",
    cards: { proj: ["Habitação Moderna", "Casa Contemporânea"], sale: ["Villa Premium", "Casa Contemporânea"] },
  },
  en: {
    nav: ["Home", "About", "Services", "Projects", "Shop", "Articles", "Contact"],
    heroA: "With us, every project", heroB: "comes to ", heroHl: "life", heroC: " and essence.",
    aboutTitle: "About Us",
    aboutText: "We are AVALGA, an architecture and territorial development company founded in 2024. We turn territories with untapped potential into hubs of economic and social development.",
    discover: "Learn more",
    vision: "Vision",
    visionText: "We envision a country where every district reaches its development potential. We turn underused areas into thriving territories, creating jobs, wealth and quality of life.",
    values: "Values",
    valueNames: ["Sustainability", "Innovation", "Ethics", "Quality", "Social empowerment"],
    projects: "Our Projects",
    services: "Our Services",
    serviceItems: [
      ["Architecture & Construction", "Residential and commercial architecture projects."],
      ["Territorial Development", "Studies, masterplans and land-use planning."],
      ["Project Management", "Public-private partnerships and consulting."],
    ],
    forSale: "Projects for Sale",
    more: "See more",
    contact: "Get in Touch",
    footLinks: "Useful Links", footPolicies: "Policies", footFollow: "Follow us",
    footNav: ["About Us", "Projects", "Services", "Shop", "Contact"],
    footPol: ["Privacy", "Terms of Use", "Cookies"],
    rights: "© 2025 Avalga. All rights reserved.", madeWith: "Made with", madeBy: "by Avalga",
    menu: "Menu", search: "Search",
    cards: { proj: ["Modern Living", "Contemporary House"], sale: ["Premium Villa", "Contemporary House"] },
  },
} as const;

type Dict = (typeof dict)["pt"] | (typeof dict)["en"];
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: Dict }>(null!);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("lang") as Lang | null;
    return saved ?? (navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en");
  });
  useEffect(() => { document.documentElement.lang = lang; localStorage.setItem("lang", lang); }, [lang]);
  return <Ctx.Provider value={{ lang, setLang, t: dict[lang] }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
