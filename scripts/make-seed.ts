// Gera seed/demo.sql (dados de demonstração) a partir de src/data/seed.ts
import { SEED } from "../src/data/seed.ts";
const q = (v: unknown) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const out: string[] = ["-- Dados de demonstração (gerado por scripts/make-seed.ts). NÃO usar em produção."];
SEED.products.forEach(({ slug, title, desc, kind, o }, n) => {
  const id = `p${n + 1}`;
  out.push(`INSERT INTO products (id,slug,category_id,title_pt,title_en,desc_pt,desc_en,area_m2,bedrooms,floors,status,featured,visibility,payment_model,deposit_percent,cover_key,price_minor,price_currency) VALUES (${[id, slug, kind === "model" ? "c1" : "c2", title.pt, title.en, desc.pt, desc.en, o.area ?? null, o.bed ?? null, o.fl ?? null].map(q).join(",")},'active',${o.featured ? 1 : 0},'both',${q(o.pay ?? "full")},${q(o.dep ?? null)},${q(`/img/${o.cover}.jpg`)},${o.mzn},'MZN');`);
  o.imgs.forEach((im, i) => out.push(`INSERT INTO product_images VALUES (${q(`${id}i${i}`)},${q(id)},${q(`/img/${im}.jpg`)},${i});`));
  o.files.forEach((k, i) => out.push(`INSERT INTO product_files (id,product_id,kind,r2_key) VALUES (${q(`${id}f${i}`)},${q(id)},${q(k)},${q({ pdf: "private/demo/sample.pdf", dwg: "private/demo/sample.dwg", render3d: "private/demo/sample-3d.jpg" }[k])});`));
});
SEED.works.forEach((w, i) => out.push(`INSERT INTO portfolio (id,slug,title_pt,title_en,cover_key,sort) VALUES (${[`w${i + 1}`, w.slug, w.title.pt, w.title.en, `/img/${w.cover}.jpg`].map(q).join(",")},${i});`));
SEED.articles.forEach((a, i) => out.push(`INSERT INTO articles (id,slug,title_pt,title_en,body_pt,body_en,cover_key,status,published_at) VALUES (${[`a${i + 1}`, a.slug, a.title.pt, a.title.en, a.body.pt, a.body.en, `/img/${a.cover}.jpg`].map(q).join(",")},'active',${q(a.date)});`));
console.log(out.join("\n"));
