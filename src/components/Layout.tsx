import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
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
import { useTheme, type ThemePref } from "../lib/theme";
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

// Menu flutuante do botão de perfil: tema, encomendas, configurações e terminar sessão
function AccountMenu() {
  const { user, openAuth, logout } = useAuth(); const x = useX(); const nav = useNavigate(); const { pathname } = useLocation();
  const { pref, setTheme } = useTheme();
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [open]);
  if (!user) return <button className="icon-btn" onClick={openAuth} aria-label={x.signIn}><I.User size={20} /></button>;
  const themes: [ThemePref, (p: { size?: number }) => JSX.Element, string][] = [["light", I.Sun, x.themeLight], ["dark", I.Moon, x.themeDark], ["system", I.Monitor, x.themeSystem]];
  const initials = (user.name || user.email).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div className="acct" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={x.userMenu} aria-haspopup="menu" aria-expanded={open}><I.User size={20} /></button>
      {open && (
        <div className="acct-menu" role="menu" aria-label={x.userMenu}>
          <div className="acct-id"><span className="av" aria-hidden="true">{initials}</span><div><b>{user.name || user.email}</b>{user.name && <small>{user.email}</small>}</div></div>
          <div className="acct-theme" role="radiogroup" aria-label={x.theme}>
            {themes.map(([v, Ic, label]) => <button key={v} role="radio" aria-checked={pref === v} aria-label={label} title={label} onClick={() => setTheme(v)}><Ic size={18} /></button>)}
          </div>
          <Link to="/conta/encomendas" className="acct-item" role="menuitem"><I.Bag size={18} />{x.orders}</Link>
          <Link to="/conta/configuracoes" className="acct-item" role="menuitem"><I.Gear size={18} />{x.settings}</Link>
          <button className="acct-item" role="menuitem" onClick={async () => { setOpen(false); await logout(); nav("/"); }}><I.Logout size={18} />{x.logout}</button>
        </div>
      )}
    </div>
  );
}

function Header() {
  const { t } = useLang();
  const { pathname, hash } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { user } = useAuth(); const { items } = useCart(); const x = useX();
  const home = pathname === "/";
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [pathname, hash]);
  // sobre a hero (topo da página inicial): mede a luminosidade da faixa do cabeçalho na imagem activa
  const overHero = home && !scrolled && !open;
  const [tone, setTone] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    if (!overHero) { setTone(null); return; }
    const measure = () => {
      try {
        const img = document.querySelector<HTMLImageElement>(".hero img.on") ?? document.querySelector<HTMLImageElement>(".hero img");
        if (!img || !img.complete || !img.naturalWidth) return;
        const W = 64, H = 8, c = document.createElement("canvas"); c.width = W; c.height = H;
        const g = c.getContext("2d"); if (!g) return;
        const box = img.getBoundingClientRect(); const scale = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight) || 1;
        const vw = box.width / scale, vh = Math.min(80, box.height) / scale; // faixa do topo visível (object-fit: cover, alinhada à esquerda)
        g.drawImage(img, 0, (img.naturalHeight - box.height / scale) / 2, vw, vh, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data; let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        setTone(sum / (d.length / 4) > 150 ? "light" : "dark");
      } catch { /* imagem sem acesso a píxeis: mantém as cores do tema */ }
    };
    measure(); const t = window.setInterval(measure, 700); window.addEventListener("resize", measure);
    return () => { clearInterval(t); window.removeEventListener("resize", measure); };
  }, [overHero]);
  const active = (to: string) => (to === "/" ? home && !hash : to.startsWith("/#") ? home && hash === to.slice(1) : pathname.startsWith(to));
  return (
    <header className={`header ${scrolled || open || !home ? "scrolled" : ""} ${tone ? `on-${tone}` : ""}`}>
      <Link to="/" className="brand"><Logo variant={tone === "light" ? "light" : tone === "dark" ? "dark" : "auto"} /></Link>
      <nav className={`nav ${open ? "open" : ""}`} aria-label="Principal">
        {NAV.map(([to], i) => <Link key={to} to={to} className={active(to) ? "active" : ""}>{t.nav[i]}</Link>)}
      </nav>
      <div className="tools">
        {user && <NotificationBell />}
        <Link to="/carrinho" className="icon-btn cart" aria-label={x.cart}><I.Cart size={20} />{items.length > 0 && <span className="badge">{items.length}</span>}</Link>
        <AccountMenu />
        <button className="icon-btn burger" aria-label={t.menu} aria-expanded={open} onClick={() => setOpen(!open)}><I.Menu size={22} /></button>
      </div>
    </header>
  );
}

function Footer() {
  const { t, lang, setLang } = useLang();
  const u = useUi(); const site = useSite();
  const links = ["/#sobre", "/projectos", "/#servicos", "/loja", "/contacto"];
  const pol = ["/privacidade", "/termos", "/cookies"];
  return (
    <footer className="footer">
      <div className="wrap foot-grid">
        <Logo className="foot-logo" variant="footer" />
        <div><h4>{t.footLinks}</h4>{t.footNav.map((l, i) => <Link key={l} to={links[i]}>{l}</Link>)}</div>
        <div><h4>{t.footPolicies}</h4>{t.footPol.map((l, i) => <Link key={l} to={pol[i]}>{l}</Link>)}
          <button className="linklike" onClick={() => window.dispatchEvent(new Event("open-consent"))}>{u.cookiePrefs}</button>
          <button className="linklike" onClick={() => setLang(lang === "pt" ? "en" : "pt")}>{lang === "pt" ? "English" : "Português"}</button></div>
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
