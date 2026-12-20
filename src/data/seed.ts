import type { Lang } from "../i18n";
import type { Product, Work, Article, FileKind } from "../lib/api";

type L = { pt: string; en: string };
const img = (n: string) => `/img/${n}.jpg`;
const P = (slug: string, title: L, desc: L, kind: Product["kind"], o: { area?: number; bed?: number; fl?: number; cover: string; imgs: string[]; files: FileKind[]; mzn: number; usd: number; pay?: "full" | "deposit"; dep?: number; featured?: boolean }) =>
  ({ slug, title, desc, kind, o });

const products = [
  P("villa-premium", { pt: "Villa Premium", en: "Premium Villa" }, { pt: "Moradia de linhas contemporâneas com grandes envidraçados e espaços de estar abertos.", en: "Contemporary villa with large glazing and open living areas." }, "model", { area: 245, bed: 4, fl: 2, cover: "sale1", imgs: ["sale1", "about"], files: ["pdf", "dwg", "render3d"], mzn: 6500000, usd: 102000, featured: true }),
  P("casa-contemporanea", { pt: "Casa Contemporânea", en: "Contemporary House" }, { pt: "Casa de dois pisos com volumes marcados e interiores luminosos.", en: "Two-storey house with bold volumes and bright interiors." }, "model", { area: 180, bed: 3, fl: 2, cover: "sale2", imgs: ["sale2", "about"], files: ["pdf", "dwg", "render3d"], mzn: 4500000, usd: 70600, pay: "deposit", dep: 50, featured: true }),
  P("moradia-t3", { pt: "Moradia T3", en: "3-Bedroom House" }, { pt: "Moradia térrea compacta, pensada para lotes de média dimensão.", en: "Compact single-storey house designed for mid-size plots." }, "model", { area: 150, bed: 3, fl: 1, cover: "proj1", imgs: ["proj1"], files: ["pdf", "dwg"], mzn: 3800000, usd: 59600 }),
  P("anteprojecto-moradia", { pt: "Anteprojecto de Moradia", en: "Preliminary House Design" }, { pt: "Estudo prévio para avaliar implantação, volumetria e áreas antes do projecto final.", en: "Preliminary study to assess siting, massing and areas before the final design." }, "preproject", { cover: "hero", imgs: ["hero"], files: ["pdf"], mzn: 1200000, usd: 18800 }),
];
const works = [
  { slug: "habitacao-moderna", title: { pt: "Habitação Moderna", en: "Modern Living" }, cover: "proj1", imgs: ["proj1"] },
  { slug: "casa-contemporanea", title: { pt: "Casa Contemporânea", en: "Contemporary House" }, cover: "proj2", imgs: ["proj2", "about"] },
];
const articles = [
  { slug: "erros-a-evitar-ao-projectar-a-casa", date: "2025-03-10", cover: "about",
    title: { pt: "Erros que não pode cometer ao projectar a sua casa", en: "Mistakes to avoid when designing your home" },
    body: {
      pt: "Projectar uma casa é uma decisão de longo prazo. Estes são os erros mais comuns e como evitá-los.\n\n## 1. Ignorar o terreno\nA orientação solar, os ventos dominantes e a drenagem condicionam o desenho. Projectar sem os conhecer leva a casas quentes, húmidas e caras de manter.\n\n## 2. Definir o orçamento só no fim\nO orçamento deve orientar o projecto desde o início, incluindo licenças, fiscalização e uma reserva para imprevistos.\n\n## 3. Copiar um modelo sem o adaptar\nUm modelo de projecto é um ponto de partida. Confirme sempre a implantação, as cotas e a regulamentação local antes de construir.\n\n## 4. Esquecer o futuro\n- Prever possibilidade de ampliação\n- Deixar infra-estruturas acessíveis\n- Pensar na eficiência energética e na ventilação natural",
      en: "Designing a home is a long-term decision. Here are the most common mistakes and how to avoid them.\n\n## 1. Ignoring the plot\nSun orientation, prevailing winds and drainage shape the design. Designing without them leads to hot, damp houses that are costly to maintain.\n\n## 2. Setting the budget at the end\nThe budget should guide the design from the start, including permits, supervision and a contingency reserve.\n\n## 3. Copying a model without adapting it\nA project model is a starting point. Always confirm siting, levels and local regulations before building.\n\n## 4. Forgetting the future\n- Allow for future extensions\n- Keep services accessible\n- Plan for energy efficiency and natural ventilation" } },
  { slug: "o-que-preparar-antes-de-contratar-um-arquitecto", date: "2025-04-02", cover: "hero",
    title: { pt: "O que preparar antes de contratar um arquitecto", en: "What to prepare before hiring an architect" },
    body: {
      pt: "Chegar preparado poupa tempo e dinheiro. Antes da primeira reunião, reúna o seguinte.\n\n## Documentos do terreno\nTítulo de uso e aproveitamento da terra (DUAT), levantamento topográfico e planta de localização.\n\n## Necessidades da família\n- Número de quartos e casas de banho\n- Espaços de trabalho ou comércio\n- Hábitos do dia-a-dia\n\n## Orçamento e prazos\nIndique um intervalo realista de investimento e a data em que pretende iniciar a obra.",
      en: "Arriving prepared saves time and money. Before the first meeting, gather the following.\n\n## Plot documents\nLand use title (DUAT), topographic survey and location plan.\n\n## Your household's needs\n- Number of bedrooms and bathrooms\n- Workspaces or retail areas\n- Daily habits\n\n## Budget and timing\nGive a realistic investment range and the date you plan to start building." } },
];

export const SEED = { products, works, articles };

export function localize(s: typeof SEED, lang: Lang) {
  return {
    products: s.products.map(({ slug, title, desc, kind, o }): Product => ({
      slug, title: title[lang], desc: desc[lang], kind, category: kind === "model" ? "modelos" : "pre-projectos", catalogs: [], areaM2: o.area, bedrooms: o.bed, floors: o.fl,
      cover: img(o.cover), images: o.imgs.map(img), files: o.files, prices: { MZN: o.mzn, USD: o.usd },
      paymentModel: o.pay ?? "full", depositPercent: o.dep, featured: !!o.featured,
    })),
    portfolio: s.works.map((w): Work => ({ slug: w.slug, title: w.title[lang], cover: img(w.cover), images: w.imgs.map(img) })),
    articles: s.articles.map((a): Article => ({ slug: a.slug, title: a.title[lang], body: a.body[lang], excerpt: a.body[lang].split("\n")[0], cover: img(a.cover), publishedAt: a.date })),
  };
}
