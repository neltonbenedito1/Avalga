import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import { friendly } from "../lib/http";
import { useLang } from "../i18n";
import { useX } from "../uiX";

declare global { interface Window { google?: any } } // eslint-disable-line @typescript-eslint/no-explicit-any

function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (c: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onCredential); cb.current = onCredential;
  useEffect(() => {
    const init = () => {
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r: { credential: string }) => cb.current(r.credential) });
      window.google.accounts.id.renderButton(ref.current, { theme: "outline", size: "large", width: 300, text: "continue_with" });
    };
    if (window.google?.accounts) { init(); return; }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = init;
    document.head.appendChild(s);
  }, [clientId]);
  return <div ref={ref} className="g-btn" />;
}

export function AuthModal() {
  const { authOpen, closeAuth, login, register, google, googleClientId } = useAuth();
  const { lang } = useLang(); const x = useX();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!authOpen) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeAuth();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [authOpen, closeAuth]);
  if (!authOpen) return null;

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(friendly(e, lang)); } finally { setBusy(false); } };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const email = String(f.get("email")), pw = String(f.get("password"));
    run(() => (mode === "in" ? login(email, pw) : register(String(f.get("name")), email, pw, lang, f.get("news") === "on")));
  };
  return (
    <div className="modal-back" onMouseDown={closeAuth}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-t" onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={closeAuth} aria-label={x.close}>×</button>
        <h2 id="auth-t">{mode === "in" ? x.signIn : x.signUp}</h2>
        <p className="muted">{x.signInPrompt}</p>
        {googleClientId && <><GoogleButton clientId={googleClientId} onCredential={(c) => run(() => google(c, lang))} /><p className="or">{x.orWith}</p></>}
        <form className="form" onSubmit={submit}>
          {mode === "up" && <label>{x.name}<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>}
          <label>{x.email}<input name="email" type="email" required autoComplete="email" /></label>
          <label>{x.password}<input name="password" type="password" required minLength={mode === "up" ? 8 : 1} autoComplete={mode === "in" ? "current-password" : "new-password"} />{mode === "up" && <small className="muted">{x.passwordHint}</small>}</label>
          {mode === "up" && <label className="chk news"><input name="news" type="checkbox" /> {x.newsOptIn}</label>}
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn wide" disabled={busy}>{mode === "in" ? x.signIn : x.signUp}</button>
        </form>
        <p className="switch">{mode === "in" ? x.noAccount : x.haveAccount} <button className="linklike u" onClick={() => { setErr(""); setMode(mode === "in" ? "up" : "in"); }}>{mode === "in" ? x.signUp : x.signIn}</button></p>
      </div>
    </div>
  );
}
