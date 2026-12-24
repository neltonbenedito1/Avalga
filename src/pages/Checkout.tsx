import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { useX } from "../uiX";
import { useAuth } from "../lib/auth";
import { useCart } from "../lib/cart";
import { useCurrency } from "../lib/currency";
import { api, friendly } from "../lib/http";
import { MOBILE_RULES, mobileError, normalizeMobile, type MobileMethod } from "../data/phone";
import { formatMoney, useTitle } from "../lib/api";
import { SectionTitle } from "./Home";
import { dueNowOf } from "./Cart";

export type Methods = { available: boolean; sandbox: boolean; methods: string[] };
export function useMethods() {
  const [m, setM] = useState<Methods | null>(null);
  useEffect(() => { api<Methods>("/payments/methods").then(setM).catch(() => setM({ available: false, sandbox: false, methods: [] })); }, []);
  return m;
}

export function MethodPicker({ methods, method, setMethod, phone, setPhone }: { methods: string[]; method: string; setMethod: (m: string) => void; phone: string; setPhone: (p: string) => void }) {
  const x = useX(); const { lang } = useLang();
  const mm = method as MobileMethod, bad = method !== "card" && phone.trim() !== "" && !normalizeMobile(mm, phone);
  const label: Record<string, string> = { mpesa: x.mpesa, emola: x.emola, mkesh: x.mkesh, card: x.card };
  return (
    <fieldset className="methods"><legend>{x.payment}</legend>
      {methods.map((m) => <label key={m} className={`method ${method === m ? "on" : ""}`}><input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />{label[m]}</label>)}
      {method === "card" ? <p className="note">{x.cardHint}</p> : (
        <label>{x.mobileNumber}<input type="tel" inputMode="tel" placeholder={`${MOBILE_RULES[mm]?.prefixes[0] ?? "84"} 123 4567`} value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" aria-invalid={bad} /><small className="muted">{MOBILE_RULES[mm]?.name}: {MOBILE_RULES[mm]?.prefixes.map((p) => `+258${p}`).join(", ")}. {x.mobileHint}</small>{bad && <small className="error" role="alert">{mobileError(mm, lang)}</small>}</label>
      )}
    </fieldset>
  );
}

export default function Checkout() {
  const { lang } = useLang(); const x = useX(); const nav = useNavigate();
  const { user, loading, openAuth } = useAuth(); const { items, reload } = useCart(); const { currency } = useCurrency();
  const methods = useMethods();
  const [method, setMethod] = useState("mpesa"); const [phone, setPhone] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useTitle(x.checkoutTitle);
  useEffect(() => { if (user?.phone && !phone) setPhone(user.phone); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!loading && !user) return <section className="wrap narrow center"><SectionTitle>{x.checkoutTitle}</SectionTitle><p className="body">{x.signInFirst}</p><button className="btn" onClick={openAuth}>{x.signIn}</button></section>;
  if (!items.length) return <section className="wrap narrow center"><SectionTitle>{x.checkoutTitle}</SectionTitle><p className="muted">{x.cartEmpty}</p><Link className="btn" to="/loja">{x.goShop}</Link></section>;
  const total = items.reduce((s, i) => s + (i.prices[currency] ?? 0), 0);
  const due = items.reduce((s, i) => s + (i.prices[currency] != null ? dueNowOf(i, currency) : 0), 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    if (method !== "card" && !normalizeMobile(method as MobileMethod, phone)) { setErr(mobileError(method as MobileMethod, lang)); return; }
    setBusy(true);
    try {
      const r = await api<{ orderNumber: string; action: { type: string; url?: string } }>("/checkout", { body: { currency, method, phone } });
      await reload();
      if (r.action.type === "redirect" && r.action.url) { window.location.href = r.action.url; return; }
      nav(`/conta/encomendas/${r.orderNumber}`, { state: { action: r.action.type } });
    } catch (e2) { setErr(friendly(e2, lang)); } finally { setBusy(false); }
  };
  return (
    <section className="wrap narrow">
      <SectionTitle>{x.checkoutTitle}</SectionTitle>
      <dl className="sum"><dt>{x.total} <small>({x.vatIncluded})</small></dt><dd>{formatMoney(total, currency, lang)}</dd><dt>{x.dueNow}</dt><dd><b>{formatMoney(due, currency, lang)}</b></dd></dl>
      {methods && !methods.available ? <p className="note">{x.payUnavailable}</p> : methods && (
        <form className="form" onSubmit={submit}>
          {methods.sandbox && <p className="note sandbox">{x.sandbox}</p>}
          <MethodPicker methods={methods.methods} method={method} setMethod={setMethod} phone={phone} setPhone={setPhone} />
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn wide" disabled={busy}>{method === "card" ? `${x.payCard} · ${formatMoney(due, currency, lang)}` : x.payAmount(formatMoney(due, currency, lang))}</button>
        </form>
      )}
    </section>
  );
}
