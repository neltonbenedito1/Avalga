import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useUi } from "../ui";
import { useX } from "../uiX";
import { useCurrency } from "../lib/currency";
import { useCart } from "../lib/cart";
import { useSite, whatsappNumber } from "../lib/site";
import { formatMoney, useApi, useTaxonomy, useTitle, type Product } from "../lib/api";
import { SectionTitle } from "./Home";
import { TaxonomyFilters } from "../components/TaxonomyFilters";
import { WhatsApp } from "../components/Icons";
import { Lightbox } from "../components/Lightbox";
import NotFound from "./NotFound";

const priceOf = (p: Product, cur: string) => p.prices[cur] ?? Object.values(p.prices)[0] ?? 0;

export function ShopList() {
  const { lang } = useLang(); const u = useUi(); const { currency } = useCurrency();
  const { data, loading } = useApi("products", lang);
  const tax = useTaxonomy("shop", lang);
  const [cat, setCat] = useState(""); const [catalog, setCatalog] = useState("");
  const [q, setQ] = useState(""); const [beds, setBeds] = useState(0); const [sort, setSort] = useState("new");
  useTitle(u.shopTitle);
  const list = useMemo(() => {
    let r = (data ?? []).filter((p) => (!cat || p.category === cat) && (!catalog || p.catalogs?.includes(catalog)) && (!beds || p.bedrooms === beds) && p.title.toLowerCase().includes(q.trim().toLowerCase()));
    if (sort === "asc") r = [...r].sort((a, b) => priceOf(a, currency) - priceOf(b, currency));
    if (sort === "desc") r = [...r].sort((a, b) => priceOf(b, currency) - priceOf(a, currency));
    return r;
  }, [data, cat, catalog, q, beds, sort, currency]);
  const bedOptions = [...new Set((data ?? []).map((p) => p.bedrooms).filter((n): n is number => !!n))].sort();
  return (
    <section className="wrap">
      <SectionTitle>{u.shopTitle}</SectionTitle>
      <p className="body lead">{u.shopIntro}</p>
      <TaxonomyFilters {...tax} cat={cat} setCat={setCat} catalog={catalog} setCatalog={setCatalog} />
      <div className="filters">
        <input type="search" placeholder={u.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={u.search} />
        <label className="select"><span className="sr">{u.bedrooms}</span>
          <select value={beds} onChange={(e) => setBeds(Number(e.target.value))}><option value={0}>{u.anyBeds}</option>{bedOptions.map((n) => <option key={n} value={n}>{u.bedrooms}: {n}</option>)}</select></label>
        <label className="select"><span className="sr">{u.sort}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">{u.newest}</option><option value="asc">{u.priceAsc}</option><option value="desc">{u.priceDesc}</option></select></label>
      </div>
      {loading ? <p className="muted">{u.loading}</p> : !list.length ? <p className="muted">{data?.length ? u.noResults : u.empty}</p> : (
        <div className="grid">
          {list.map((p) => (
            <Link key={p.slug} to={`/loja/${p.slug}`} className="product">
              <img src={p.cover} alt="" loading="lazy" />
              <div className="product-body">
                <h3>{p.title}</h3>
                <p className="specs">{[p.areaM2 && `${p.areaM2} m²`, p.bedrooms && `${p.bedrooms} ${u.bedrooms.toLowerCase()}`].filter(Boolean).join(" · ")}</p>
                <p className="price">{formatMoney(priceOf(p, currency), currency, lang)} <small>{u.vatIncl}</small></p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function ShopDetail() {
  const { slug } = useParams(); const { lang } = useLang(); const u = useUi(); const { currency } = useCurrency();
  const { data, loading } = useApi("products", lang);
  const p = data?.find((x) => x.slug === slug);
  const [active, setActive] = useState(0); const [zoom, setZoom] = useState(false);
  const cart = useCart(); const x = useX(); const site = useSite();
  useTitle(p?.title ?? "");
  if (loading) return <section className="wrap"><p className="muted">{u.loading}</p></section>;
  if (!p) return <NotFound />;
  const imgs = p.images.length ? p.images : [p.cover];
  const fileLabel = { pdf: u.pdf, dwg: u.dwg, render3d: u.render3d } as const;
  return (
    <section className="wrap detail">
      <Link to="/loja" className="back">← {u.back}</Link>
      <div className="detail-grid">
        <div>
          <img className="detail-main zoomable" src={imgs[Math.min(active, imgs.length - 1)]} alt={p.title} onClick={() => setZoom(true)} />
          {zoom && <Lightbox images={imgs} index={Math.min(active, imgs.length - 1)} alt={p.title} onIndex={setActive} onClose={() => setZoom(false)} />}
          {imgs.length > 1 && <div className="thumbs">{imgs.map((s, i) => <button key={s} onClick={() => setActive(i)} aria-label={`${p.title} ${i + 1}`} className={i === active ? "on" : ""}><img src={s} alt="" /></button>)}</div>}
        </div>
        <div>
          <h1 className="detail-title">{p.title}</h1>
          <p className="price big">{formatMoney(priceOf(p, currency), currency, lang)} <small>{u.vatIncl}</small></p>
          {p.desc && <p className="body">{p.desc}</p>}
          <dl className="facts">
            {p.areaM2 && <><dt>{u.area}</dt><dd>{p.areaM2} m²</dd></>}
            {p.bedrooms && <><dt>{u.bedrooms}</dt><dd>{p.bedrooms}</dd></>}
            {p.floors && <><dt>{u.floors}</dt><dd>{p.floors}</dd></>}
          </dl>
          <h3 className="sub">{u.included}</h3>
          <ul className="check">{p.files.map((f) => <li key={f}>{fileLabel[f]}</li>)}</ul>
          <p className="note">{p.paymentModel === "deposit" && p.depositPercent ? u.depositPay(p.depositPercent) : u.fullPay}</p>
          <button className="btn wide" onClick={() => cart.add(p.slug)} disabled={cart.has(p.slug)}>{cart.has(p.slug) ? x.inCart : x.addToCart}</button>
          <a className="btn ghost wide" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${whatsappNumber(site)}?text=${encodeURIComponent(u.enquireMsg(p.title))}`}><WhatsApp size={18} /> {u.enquire}</a>
        </div>
      </div>
    </section>
  );
}
