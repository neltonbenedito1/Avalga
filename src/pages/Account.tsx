import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useX } from "../uiX";
import { useAuth } from "../lib/auth";
import { api, friendly } from "../lib/http";
import { formatMoney, useTitle } from "../lib/api";
import { SectionTitle } from "./Home";
import { MethodPicker, useMethods } from "./Checkout";
import { mobileError, normalizeMobile, type MobileMethod } from "../data/phone";

export function AccountLayout() {
  const x = useX(); const { user, loading, openAuth } = useAuth();
  useTitle(x.account);
  if (loading) return null;
  if (!user) return <section className="wrap narrow center"><SectionTitle>{x.account}</SectionTitle><p className="body">{x.signInFirst}</p><button className="btn" onClick={openAuth}>{x.signIn}</button></section>;
  return (
    <section className="wrap narrow">
      <SectionTitle>{x.account}</SectionTitle>
      <nav className="subnav" aria-label={x.account}>
        <NavLink to="/conta/encomendas">{x.orders}</NavLink><NavLink to="/conta/configuracoes">{x.settings}</NavLink>
      </nav>
      <Outlet />
    </section>
  );
}

// Configurações: conta (dados), segurança e idioma
export function SettingsLayout() {
  const x = useX();
  return (
    <>
      <nav className="subnav sub" aria-label={x.settings}>
        <NavLink to="/conta/configuracoes" end>{x.accountTab}</NavLink><NavLink to="/conta/configuracoes/seguranca">{x.security}</NavLink><NavLink to="/conta/configuracoes/idioma">{x.language}</NavLink>
      </nav>
      <Outlet />
    </>
  );
}

export function LanguageSettings() {
  const { lang, setLang } = useLang(); const x = useX();
  return (
    <div>
      <h3 className="sub">{x.language}</h3>
      <p className="note">{x.languageNote}</p>
      <div className="lang-opts">
        {(["pt", "en"] as const).map((l) => <button key={l} type="button" className={`chip ${lang === l ? "on" : ""}`} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "pt" ? "Português" : "English"}</button>)}
      </div>
    </div>
  );
}

export function Profile() {
  const { lang } = useLang(); const x = useX(); const { user, refresh } = useAuth();
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setMsg(""); setErr("");
    try { await api("/me", { method: "PATCH", body: { name: f.get("name"), phone: f.get("phone"), notifyPublications: f.get("notifyPublications") === "on" } }); await refresh(); setMsg(x.saved); } catch (e2) { setErr(friendly(e2, lang)); }
  };
  return (
    <form className="form" onSubmit={submit}>
      <label>{x.email}<input value={user?.email ?? ""} readOnly /></label>
      <label>{x.name}<input name="name" defaultValue={user?.name ?? ""} required minLength={2} maxLength={120} /></label>
      <label>{x.phone}<input name="phone" type="tel" defaultValue={user?.phone ?? ""} maxLength={40} /></label>
      <label className="chk"><input type="checkbox" name="notifyPublications" defaultChecked={user?.notifyPublications} /> {x.newsOptIn}</label>
      <p className="note">{x.newsNote}</p>
      {err && <p className="error" role="alert">{err}</p>}{msg && <p className="note" role="status">{msg}</p>}
      <button className="btn">{x.save}</button>
    </form>
  );
}

type OrderRow = { number: string; status: string; currency: string; totalMinor: number; createdAt: string; items: number };
export function Orders() {
  const { lang } = useLang(); const x = useX();
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  useEffect(() => { api<OrderRow[]>("/orders").then(setRows).catch(() => setRows([])); }, []);
  if (!rows) return null;
  if (!rows.length) return <><p className="muted">{x.noOrders}</p><Link className="btn" to="/loja">{x.goShop}</Link></>;
  return (
    <ul className="lines orders">
      {rows.map((o) => (
        <li key={o.number}>
          <div><Link to={`/conta/encomendas/${o.number}`}><b>{o.number}</b></Link><p className="note">{new Date(o.createdAt.replace(" ", "T") + "Z").toLocaleDateString(lang === "pt" ? "pt-PT" : "en-GB")} · {o.items} {x.items.toLowerCase()}</p></div>
          <span className={`pill ${o.status}`}>{x.st[o.status] ?? o.status}</span>
          <b>{formatMoney(o.totalMinor, o.currency, lang)}</b>
        </li>
      ))}
    </ul>
  );
}

type OrderFull = {
  number: string; status: string; currency: string; totalMinor: number; paidMinor: number;
  items: { title: string; slug: string; priceMinor: number; paymentModel: string; dueNowMinor: number }[];
  downloads: { id: string; kind: string; title: string; remaining: number }[];
  payments: { method: string; status: string; amountMinor: number; chargedMinor: number | null; chargedCurrency: string | null }[];
  amountDueMinor: number; hasPending: boolean; sandbox: boolean; mockRef: string | null;
};
export function OrderDetail() {
  const { number } = useParams(); const { lang } = useLang(); const x = useX(); const { state } = useLocation() as { state?: { action?: string } };
  const { user } = useAuth(); const { data: methods } = { data: useMethods() }; const [sp] = useSearchParams(); const returned = sp.get("retorno") === "1"; // regresso da página de pagamento (cartão)
  const [o, setO] = useState<OrderFull | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState("mpesa"); const [phone, setPhone] = useState(user?.phone ?? ""); const [paying, setPaying] = useState(false);
  useTitle(number ?? "");
  const load = useCallback(() => api<OrderFull>(`/orders/${number}?lang=${lang}`).then(setO).catch((e) => setErr(friendly(e, lang))), [number, lang]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!o?.hasPending) return; const t = setInterval(load, 5000); return () => clearInterval(t); }, [o?.hasPending, load]);
  if (err && !o) return <p className="error">{err}</p>;
  if (!o) return null;

  const pay = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    if (method !== "card" && !normalizeMobile(method as MobileMethod, phone)) { setErr(mobileError(method as MobileMethod, lang)); return; }
    setBusy(true);
    try { const r = await api<{ action: { type: string; url?: string } }>(`/orders/${o.number}/pay`, { body: { method, phone } }); if (r.action.type === "redirect" && r.action.url) { window.location.href = r.action.url; return; } setPaying(false); await load(); }
    catch (e2) { setErr(friendly(e2, lang)); } finally { setBusy(false); }
  };
  const simulate = async () => { if (o.mockRef) { await api(`/dev/mock-pay/${o.mockRef}`, { body: {} }); await load(); } };
  const wait = o.hasPending && (state?.action === "ussd_push" ? x.waitPhone : x.waitConfirm);
  return (
    <div>
      <Link to="/conta/encomendas" className="back">← {x.back}</Link>
      <h2 className="detail-title">{x.order} {o.number} <span className={`pill ${o.status}`}>{x.st[o.status] ?? o.status}</span></h2>
      <ul className="lines">{o.items.map((i) => <li key={i.slug}><div><Link to={`/loja/${i.slug}`}><b>{i.title}</b></Link>{i.paymentModel === "deposit" && <p className="note">{x.dueNow}: {formatMoney(i.dueNowMinor, o.currency, lang)}</p>}</div><b>{formatMoney(i.priceMinor, o.currency, lang)}</b></li>)}</ul>
      <dl className="sum"><dt>{x.total} <small>({x.vatIncluded})</small></dt><dd>{formatMoney(o.totalMinor, o.currency, lang)}</dd>{o.amountDueMinor > 0 && <><dt>{x.balance}</dt><dd><b>{formatMoney(o.amountDueMinor, o.currency, lang)}</b></dd></>}</dl>
      {returned && (o.hasPending ? <p className="note" role="status">{x.retWait}</p> : o.paidMinor > 0 ? <p className="note ok" role="status"><b>{x.retPaid}</b></p> : <p className="error" role="alert">{x.retFail}</p>)}
      {wait && !returned && <p className="note" role="status">{wait}</p>}
      {o.sandbox && o.mockRef && <button className="btn ghost" onClick={simulate}>{x.simulate}</button>}
      {o.amountDueMinor > 0 && !o.hasPending && methods?.available && (paying ? (
        <form className="form" onSubmit={pay}>
          <MethodPicker methods={methods.methods} method={method} setMethod={setMethod} phone={phone} setPhone={setPhone} />
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn wide" disabled={busy}>{method === "card" ? `${x.payCard} · ${formatMoney(o.amountDueMinor, o.currency, lang)}` : x.payAmount(formatMoney(o.amountDueMinor, o.currency, lang))}</button>
        </form>
      ) : <button className="btn" onClick={() => setPaying(true)}>{o.paidMinor > 0 ? x.payBalance : x.payNow}</button>)}
      <h3 className="sub">{x.downloads}</h3>
      {!o.downloads.length ? <p className="note">{x.noDownloads}</p> : (
        <ul className="lines">{o.downloads.map((d) => <li key={d.id}><div><b>{d.title}</b><p className="note">{x.kinds[d.kind] ?? d.kind} · {x.left(d.remaining)}</p></div><a className="btn" href={`/api/downloads/${d.id}`} download>{x.download}</a></li>)}</ul>
      )}
    </div>
  );
}

export function Security() {
  const { lang } = useLang(); const x = useX(); const { user, refresh, logout } = useAuth(); const nav = useNavigate();
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [del, setDel] = useState(false);
  const change = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setMsg(""); setErr("");
    try { await api("/me/password", { body: { current: f.get("current"), next: f.get("next") } }); await refresh(); setMsg(x.passwordChanged); e.currentTarget.reset(); } catch (e2) { setErr(friendly(e2, lang)); }
  };
  const remove = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setErr("");
    try { await api("/me/delete", { body: { password: f.get("password") } }); await logout(); nav("/"); } catch (e2) { setErr(friendly(e2, lang)); }
  };
  return (
    <>
      <form className="form" onSubmit={change}>
        {!user?.hasPassword && <p className="note">{x.googleOnly}</p>}
        {user?.hasPassword && <label>{x.currentPassword}<input name="current" type="password" required autoComplete="current-password" /></label>}
        <label>{x.newPassword}<input name="next" type="password" required minLength={8} autoComplete="new-password" /><small className="muted">{x.passwordHint}</small></label>
        {msg && <p className="note" role="status">{msg}</p>}
        <button className="btn">{x.changePassword}</button>
      </form>
      <h3 className="sub">{x.deleteAccount}</h3>
      <p className="note">{x.deleteWarn}</p>
      {!del ? <button className="btn ghost" onClick={() => setDel(true)}>{x.deleteAccount}</button> : (
        <form className="form" onSubmit={remove}>
          {user?.hasPassword && <label>{x.password}<input name="password" type="password" required autoComplete="current-password" /></label>}
          <button className="btn">{x.deleteConfirm}</button>
        </form>
      )}
      {err && <p className="error" role="alert">{err}</p>}
    </>
  );
}
