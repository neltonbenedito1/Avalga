import { useLang } from "../i18n";
import { useUi } from "../ui";
import { LEGAL } from "../data/legal";
import { useTitle } from "../lib/api";
import { SectionTitle } from "./Home";
import { RichText } from "../components/RichText";
import { useSite } from "../lib/site";

export default function Legal({ doc }: { doc: "privacy" | "terms" | "cookies" }) {
  const { lang } = useLang(); const u = useUi();
  const site = useSite(); const custom = doc === "privacy" ? site.legal.privacy : doc === "terms" ? site.legal.terms : null;
  const d = LEGAL[doc][lang]; const title = u[doc];
  useTitle(title);
  return (
    <article className="wrap narrow">
      <SectionTitle>{title}</SectionTitle>
      <p className="meta">{u.legalUpdated}: {new Date(d.updated).toLocaleDateString(lang === "pt" ? "pt-PT" : "en-GB")}</p>
      {custom ? <RichText text={custom} /> : <div className="prose">{d.sections.map((s) => <section key={s.h}><h2>{s.h}</h2>{s.p.map((p) => <p key={p}>{p}</p>)}</section>)}</div>}
    </article>
  );
}
