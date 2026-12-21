import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { useLang } from "../i18n";
import { useUi } from "../ui";
import { useApi, useTaxonomy, useTitle } from "../lib/api";
import { TaxonomyFilters } from "../components/TaxonomyFilters";
import { SectionTitle } from "./Home";
import { ArrowRight } from "../components/Icons";
import NotFound from "./NotFound";

export function PortfolioList() {
  const { lang } = useLang(); const u = useUi();
  const { data, loading } = useApi("portfolio", lang);
  const tax = useTaxonomy("portfolio", lang);
  const [cat, setCat] = useState(""); const [catalog, setCatalog] = useState("");
  const shown = (data ?? []).filter((w) => (!cat || w.category === cat) && (!catalog || w.catalog === catalog || !!w.catalogs?.includes(catalog)));
  useTitle(u.portfolioTitle);
  return (
    <section className="wrap">
      <SectionTitle>{u.portfolioTitle}</SectionTitle>
      <p className="body lead">{u.portfolioIntro}</p>
      <TaxonomyFilters {...tax} cat={cat} setCat={setCat} catalog={catalog} setCatalog={setCatalog} />
      {loading ? <p className="muted">{u.loading}</p> : !shown.length ? <p className="muted">{data?.length ? u.noResults : u.empty}</p> : (
        <div className="grid">
          {shown.map((w) => (
            <Link key={w.slug} to={`/projectos/${w.slug}`} className="card">
              <img src={w.cover} alt="" loading="lazy" />
              <span className="card-label">{w.title}<span className="ring sm"><ArrowRight size={13} /></span></span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function PortfolioDetail() {
  const { slug } = useParams(); const { lang } = useLang(); const u = useUi();
  const { data, loading } = useApi("portfolio", lang);
  const w = data?.find((x) => x.slug === slug);
  useTitle(w?.title ?? "");
  if (loading) return <section className="wrap"><p className="muted">{u.loading}</p></section>;
  if (!w) return <NotFound />;
  return (
    <section className="wrap">
      <Link to="/projectos" className="back">← {u.back}</Link>
      <SectionTitle>{w.title}</SectionTitle>
      <p className="meta">{[w.location && `${u.location}: ${w.location}`, w.year && `${u.year}: ${w.year}`].filter(Boolean).join("  ·  ")}</p>
      {w.desc && <p className="body lead">{w.desc}</p>}
      <div className="gallery">{(w.images.length ? w.images : [w.cover]).map((src) => <img key={src} src={src} alt={w.title} loading="lazy" />)}</div>
    </section>
  );
}
