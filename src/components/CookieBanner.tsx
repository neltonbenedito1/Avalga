import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useUi } from "../ui";

type Consent = { v: 1; analytics: boolean; marketing: boolean; ts: number };
const KEY = "avalga_consent";
const read = (): Consent | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };

function visitorId() {
  let id = localStorage.getItem("vid");
  if (!id) { id = crypto.randomUUID(); localStorage.setItem("vid", id); }
  return id;
}
export const hasConsent = (k: "analytics" | "marketing") => !!read()?.[k];

export function CookieBanner() {
  const u = useUi();
  const [show, setShow] = useState(false);
  const [custom, setCustom] = useState(false);
  const [a, setA] = useState(false);
  const [m, setM] = useState(false);

  useEffect(() => {
    const c = read();
    if (!c) setShow(true);
    const open = () => { const cur = read(); setA(!!cur?.analytics); setM(!!cur?.marketing); setCustom(true); setShow(true); };
    window.addEventListener("open-consent", open);
    return () => window.removeEventListener("open-consent", open);
  }, []);

  const save = (analytics: boolean, marketing: boolean) => {
    const c: Consent = { v: 1, analytics, marketing, ts: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(c));
    document.cookie = `${KEY}=${analytics ? "a" : ""}${marketing ? "m" : ""}n; Max-Age=15552000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    fetch("/api/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ visitorId: visitorId(), analytics, marketing }) }).catch(() => {});
    setShow(false); setCustom(false);
    window.dispatchEvent(new Event("consent-changed"));
  };

  if (!show) return null;
  return (
    <div className="consent" role="dialog" aria-modal="false" aria-labelledby="ck-t">
      <h2 id="ck-t">{u.cookieTitle}</h2>
      <p>{u.cookieText} <Link to="/cookies">{u.cookies}</Link></p>
      {custom && (
        <div className="ck-opts">
          <label><input type="checkbox" checked disabled /> <b>{u.necessary}</b><small>{u.necessaryDesc}</small></label>
          <label><input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} /> <b>{u.analytics}</b><small>{u.analyticsDesc}</small></label>
          <label><input type="checkbox" checked={m} onChange={(e) => setM(e.target.checked)} /> <b>{u.marketing}</b><small>{u.marketingDesc}</small></label>
        </div>
      )}
      <div className="ck-actions">
        {custom ? <button className="btn" onClick={() => save(a, m)}>{u.save}</button> : <button className="btn" onClick={() => save(true, true)}>{u.acceptAll}</button>}
        <button className="btn ghost" onClick={() => save(false, false)}>{u.onlyNecessary}</button>
        {!custom && <button className="btn ghost" onClick={() => setCustom(true)}>{u.customize}</button>}
      </div>
    </div>
  );
}
