import { useUi } from "../ui";
import { useX } from "../uiX";
import type { Tax } from "../lib/api";

// Categorias (botões) e catálogos (lista) criados na administração
export function TaxonomyFilters({ categories, catalogs, cat, setCat, catalog, setCatalog }: { categories: Tax[]; catalogs: Tax[]; cat: string; setCat: (v: string) => void; catalog: string; setCatalog: (v: string) => void }) {
  const u = useUi(); const x = useX();
  if (!categories.length && !catalogs.length) return null;
  return (
    <>
      {categories.length > 0 && (
        <div className="chips" role="group" aria-label={x.category}>
          <button className={`chip ${cat === "" ? "on" : ""}`} aria-pressed={cat === ""} onClick={() => setCat("")}>{u.all}</button>
          {categories.map((c) => <button key={c.slug} className={`chip ${cat === c.slug ? "on" : ""}`} aria-pressed={cat === c.slug} onClick={() => setCat(c.slug)}>{c.name}</button>)}
        </div>
      )}
      {catalogs.length > 0 && (
        <label className="select cat-select"><span className="sr">{x.catalog}</span>
          <select value={catalog} onChange={(e) => setCatalog(e.target.value)}><option value="">{x.allCatalogs}</option>{catalogs.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}</select>
        </label>
      )}
    </>
  );
}
