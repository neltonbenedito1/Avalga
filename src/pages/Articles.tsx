import { Link, useParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useUi } from "../ui";
import { useApi, useTitle } from "../lib/api";
import { SectionTitle } from "./Home";
import { RichText } from "../components/RichText";
import NotFound from "./NotFound";

const fmt = (d: string, lang: string) => new Date(d).toLocaleDateString(lang === "pt" ? "pt-PT" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

export function ArticleList() {
  const { lang } = useLang(); const u = useUi();
  const { data, loading } = useApi("articles", lang);
  useTitle(u.articlesTitle);
  return (
    <section className="wrap">
      <SectionTitle>{u.articlesTitle}</SectionTitle>
      <p className="body lead">{u.articlesIntro}</p>
      {loading ? <p className="muted">{u.loading}</p> : !data?.length ? <p className="muted">{u.empty}</p> : (
        <div className="grid">
          {data.map((a) => (
            <Link key={a.slug} to={`/artigos/${a.slug}`} className="product">
              <img src={a.cover} alt="" loading="lazy" />
              <div className="product-body"><p className="meta">{fmt(a.publishedAt, lang)}</p><h3>{a.title}</h3><p className="specs">{a.excerpt}</p></div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function ArticleDetail() {
  const { slug } = useParams(); const { lang } = useLang(); const u = useUi();
  const { data, loading } = useApi("articles", lang);
  const a = data?.find((x) => x.slug === slug);
  useTitle(a?.title ?? "");
  if (loading) return <section className="wrap"><p className="muted">{u.loading}</p></section>;
  if (!a) return <NotFound />;
  return (
    <article className="wrap narrow">
      <Link to="/artigos" className="back">← {u.back}</Link>
      <h1 className="detail-title">{a.title}</h1>
      <p className="meta">{u.published} {fmt(a.publishedAt, lang)}</p>
      <img className="detail-main" src={a.cover} alt="" />
      <RichText text={a.body} />
    </article>
  );
}
