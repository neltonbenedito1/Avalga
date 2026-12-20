import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useLang } from "../i18n";
import { useUi } from "../ui";
import { Logo } from "./Logo";
import { CookieBanner, hasConsent } from "./CookieBanner";
import { AuthModal } from "./AuthModal";
import { NotificationBell } from "./NotificationBell";
import { useSite } from "../lib/site";
import { useAuth } from "../lib/auth";
import { useCart } from "../lib/cart";
import { useX } from "../uiX";
import * as I from "./Icons";

const NAV: [string, string][] = [["/", "home"], ["/#sobre", "sobre"], ["/#servicos", "servicos"], ["/projectos", "projectos"], ["/loja", "loja"], ["/artigos", "artigos"], ["/contacto", "contacto"]];

const SOCIAL_ICONS: Record<string, (p: { size?: number }) => JSX.Element> = { instagram: I.Instagram, facebook: I.Facebook, youtube: I.Youtube, linkedin: I.Linkedin, tiktok: I.TikTok, x: I.XIcon };
const SOCIAL_NAMES: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", tiktok: "TikTok", x: "X" };

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const send = () => { if (hasConsent("analytics")) fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ visitorId: localStorage.getItem("vid"), path: pathname }), keepalive: true }).catch(() => {}); };
    send(); window.addEventListener("consent-changed", send, { once: true });
    return () => window.removeEventListener("consent-changed", send);
  }, [pathname]);
  useEffect(() => {
    if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 30);
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function Header() {
  const { lang, setLang, t } = useLang();
  const { pathname, hash } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { user, openAuth } = useAuth(); const { items } = useCart(); const x = useX();
  const home = pathname === "/";
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [pathname, hash]);
  const active = (to: string) => (to === "/" ? home && !hash : to.startsWith("/#") ? home && hash === to.slice(1) : pathname.startsWith(to));
  return (
    <header className={`header ${scrolled || open || !home ? "scrolled" : ""}`}>
      <Link to="/" className="brand"><Logo /></Link>
      <nav className={`nav ${open ? "open" : ""}`} aria-label="Principal">
        {NAV.map(([to], i) => <Link key={to} to={to} className={active(to) ? "active" : ""}>{t.nav[i]}</Link>)}
      </nav>
      <div className="tools">
        <button className="lang" onClick={() => setLang(lang === "pt" ? "en" : "pt")} aria-label="Idioma / Language">{lang === "pt" ? "EN" : "PT"}</button>
        {user && <NotificationBell />}
        <Link to="/carrinho" className="icon-btn cart" aria-label={x.cart}><I.Cart size={20} />{items.length > 0 && <span className="badge">{items.length}</span>}</Link>
        {user ? <Link to="/conta" className="icon-btn" aria-label={x.account}><I.User size={20} /></Link> : <button className="icon-btn" onClick={openAuth} aria-label={x.signIn}><I.User size={20} /></button>}
        <button className="icon-btn burger" aria-label={t.menu} aria-expanded={open} onClick={() => setOpen(!open)}><I.Menu size={22} /></button>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useLang();
  const u = useUi(); const site = useSite();
  const links = ["/#sobre", "/projectos", "/#servicos", "/loja", "/contacto"];
  const pol = ["/privacidade", "/termos", "/cookies"];
  return (
    <footer className="footer">
      <div className="wrap foot-grid">
        <Logo className="foot-logo" variant="footer" />
        <div><h4>{t.footLinks}</h4>{t.footNav.map((l, i) => <Link key={l} to={links[i]}>{l}</Link>)}</div>
        <div><h4>{t.footPolicies}</h4>{t.footPol.map((l, i) => <Link key={l} to={pol[i]}>{l}</Link>)}
          <button className="linklike" onClick={() => window.dispatchEvent(new Event("open-consent"))}>{u.cookiePrefs}</button></div>
        {site.social.length > 0 && (
          <div><h4>{t.footFollow}</h4>
            <div className="social">
              {site.social.map((sl) => { const Ic = SOCIAL_ICONS[sl.platform]; return Ic ? <a key={sl.platform} href={sl.url} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_NAMES[sl.platform]}><Ic size={18} /></a> : null; })}
            </div>
          </div>
        )}
      </div>
      <div className="wrap foot-bottom"><span>{t.rights}</span><span>{t.madeWith} <I.Heart size={13} /> {t.madeBy}</span></div>
    </footer>
  );
}

function CartToast() {
  const { toast } = useCart(); const x = useX();
  if (!toast) return null;
  return <div className="toast" role="status">{x.added} · <Link to="/carrinho">{x.viewCart}</Link></div>;
}

export default function Layout() {
  const { pathname } = useLocation();
  return (
    <>
      <ScrollManager />
      <Header />
      <main className={pathname === "/" ? "" : "page"}><Outlet /></main>
      <Footer />
      <CartToast />
      <AuthModal />
      <CookieBanner />
    </>
  );
}
