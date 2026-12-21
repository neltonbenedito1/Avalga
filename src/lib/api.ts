import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import { localize, SEED } from "../data/seed";

export type FileKind = "pdf" | "dwg" | "render3d";
export type Product = {
  slug: string; title: string; desc?: string; kind: "model" | "preproject";
  areaM2?: number; bedrooms?: number; floors?: number; cover: string; images: string[];
  category?: string; catalogs?: string[]; files: FileKind[]; prices: Record<string, number>; paymentModel: "full" | "deposit"; depositPercent?: number; featured: boolean;
};
export type Work = { slug: string; title: string; desc?: string; location?: string; year?: number; cover: string; images: string[]; category?: string | null; catalog?: string | null; catalogs?: string[] };
export type Article = { slug: string; title: string; body: string; excerpt: string; cover: string; publishedAt: string };

type Resource = { products: Product[]; portfolio: Work[]; articles: Article[] };

// Em desenvolvimento (ou com VITE_USE_SEED=1) usa dados de exemplo quando a API não responde ou está vazia.
const USE_SEED = import.meta.env.DEV || import.meta.env.VITE_USE_SEED === "1";

export function useApi<K extends keyof Resource>(kind: K, lang: Lang) {
  const [state, setState] = useState<{ data: Resource[K] | null; loading: boolean }>({ data: null, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    const fallback = () => (USE_SEED ? (localize(SEED, lang)[kind] as Resource[K]) : ([] as unknown as Resource[K]));
    fetch(`/api/${kind}?lang=${lang}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Resource[K]) => alive && setState({ data: Array.isArray(d) && d.length === 0 ? fallback() : d, loading: false }))
      .catch(() => alive && setState({ data: fallback(), loading: false }));
    return () => { alive = false; };
  }, [kind, lang]);
  return state;
}

const SYMBOL: Record<string, string> = { MZN: "MT", USD: "US$", EUR: "€", ZAR: "R" };
export function formatMoney(minor: number, code: string, lang: Lang) {
  const n = new Intl.NumberFormat(lang === "pt" ? "pt-PT" : "en-GB", { maximumFractionDigits: 0 }).format(minor / 100);
  return code === "MZN" ? `${n} MT` : `${SYMBOL[code] ?? code} ${n}`;
}

export function useTitle(title: string) {
  useEffect(() => { document.title = title ? `${title} · AVALGA` : "AVALGA – Plano & Construção"; }, [title]);
}

// Categorias e catálogos para os filtros da loja e do portfólio (só os que têm itens)
export type Tax = { slug: string; name: string; n: number };
export function useTaxonomy(scope: "shop" | "portfolio", lang: Lang) {
  const [t, setT] = useState<{ categories: Tax[]; catalogs: Tax[] }>({ categories: [], catalogs: [] });
  useEffect(() => {
    let on = true;
    fetch(`/api/taxonomy?lang=${lang}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => on && setT(d[scope]))
      .catch(() => { if (USE_SEED && scope === "shop" && on) setT({ categories: [{ slug: "modelos", name: lang === "pt" ? "Modelos de projectos" : "Project models", n: 1 }, { slug: "pre-projectos", name: lang === "pt" ? "Pré-projectos" : "Pre-projects", n: 1 }], catalogs: [] }); });
    return () => { on = false; };
  }, [scope, lang]);
  return t;
}
