import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useApi, useTitle } from "../lib/api";
import * as I from "../components/Icons";

import { useSite, whatsappNumber } from "../lib/site";

export function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return <h2 className="sec-title" id={id}>{children}<span className="rule" aria-hidden="true" /></h2>;
}

function Hero() {
  const { t } = useLang(); const site = useSite();
  const imgs = site.heroes.length ? site.heroes : ["/img/hero.jpg"];
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (!site.rotate || imgs.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % imgs.length), 6000);
    return () => clearInterval(id);
  }, [site.rotate, imgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="hero">
      {imgs.map((src, k) => <img key={src} className={k === i ? "on" : ""} src={src} alt="" fetchPriority={k === 0 ? "high" : "low"} aria-hidden={k !== i} />)}
      <div className="hero-copy">
        <h1>{t.heroA}<br />{t.heroB}<span className="hl">{t.heroHl}</span>{t.heroC}</h1>
        <span className="hero-rule" aria-hidden="true" />
      </div>
    </section>
  );
}

function About() {
  const { t } = useLang(); const site = useSite();
  const icons = [I.Leaf, I.Bulb, I.Handshake, I.Medal, I.People];
  return (
    <section className="wrap about" id="sobre">
      <div className="about-grid">
        <div>
          <SectionTitle>{t.aboutTitle}</SectionTitle>
          <p className={`body ${site.about ? "pre" : ""}`}>{site.about ?? t.aboutText}</p>
          <Link className="discover" to="/#servicos"><span className="ring"><I.ArrowRight size={16} /></span>{t.discover}</Link>
        </div>
        <img className="about-img" src={site.aboutImage ?? "/img/about.jpg"} alt="" loading="lazy" />
      </div>
      <div className="timeline">
        <div className="tl-item"><span className="dot" /><h3>{t.vision}</h3><p className={`body ${site.vision ? "pre" : ""}`}>{site.vision ?? t.visionText}</p></div>
        <div className="tl-item"><span className="dot" /><h3>{t.values}</h3>
          <ul className="values">{t.valueNames.map((v, i) => { const Ic = icons[i]; return <li key={v}><Ic size={30} /><span>{v}</span></li>; })}</ul>
        </div>
      </div>
    </section>
  );
}

export type RailCard = { title: string; img: string; to: string };
export function Rail({ cards, id, title, moreTo, dots }: { cards: RailCard[]; id?: string; title: string; moreTo: string; dots?: boolean }) {
  const { t } = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const onScroll = () => { const el = ref.current!; setPage(Math.round(el.scrollLeft / (el.clientWidth * 0.6))); };
  return (
    <section className="wrap" id={id}>
      <SectionTitle>{title}</SectionTitle>
      <div className="rail" ref={ref} onScroll={onScroll}>
        {cards.slice(0, 2).map((c) => (
          <Link className="card" to={c.to} key={c.to}>
            <img src={c.img} alt="" loading="lazy" />
            <span className="card-label">{c.title}<span className="ring sm"><I.ArrowRight size={13} /></span></span>
          </Link>
        ))}
        <Link className="card more" to={moreTo}><span className="ring lg"><I.Plus size={30} /></span><span>{t.more}</span></Link>
      </div>
      {dots && <div className="dots" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i === Math.min(page, 2) ? "on" : ""} />)}</div>}
    </section>
  );
}

function Services() {
  const { t } = useLang();
  const icons = [I.House, I.Buildings, I.Helmet];
  return (
    <section className="wrap" id="servicos">
      <SectionTitle>{t.services}</SectionTitle>
      <div className="services">
        {t.serviceItems.map(([name, text], i) => { const Ic = icons[i]; return <div key={name}><Ic size={40} /><h3>{name}</h3><p>{text}</p></div>; })}
      </div>
    </section>
  );
}

export function ContactBar() {
  const { t } = useLang(); const site = useSite();
  return (
    <section className="wrap">
      <a className="cta" href={`https://wa.me/${whatsappNumber(site)}`} target="_blank" rel="noopener noreferrer">
        <I.WhatsApp size={34} /><span className="cta-sep" /><span className="cta-text">{t.contact}</span>
        <span className="ring cta-ring"><I.ArrowRight size={18} /></span>
      </a>
    </section>
  );
}

export default function Home() {
  const { lang, t } = useLang();
  useTitle("");
  const works = useApi("portfolio", lang).data ?? [];
  const prods = useApi("products", lang).data ?? [];
  const sale = [...prods].sort((a, b) => Number(b.featured) - Number(a.featured));
  return (
    <>
      <Hero />
      <About />
      {works.length > 0 && <Rail id="projectos" dots title={t.projects} moreTo="/projectos" cards={works.map((w) => ({ title: w.title, img: w.cover, to: `/projectos/${w.slug}` }))} />}
      <Services />
      {sale.length > 0 && <Rail id="venda" title={t.forSale} moreTo="/loja" cards={sale.map((p) => ({ title: p.title, img: p.cover, to: `/loja/${p.slug}` }))} />}
      <ContactBar />
    </>
  );
}
