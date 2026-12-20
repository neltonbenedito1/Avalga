import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useUi } from "../ui";
import { useTitle } from "../lib/api";
import { SectionTitle, ContactBar } from "./Home";

export default function Contact() {
  const u = useUi();
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  useTitle(u.contactTitle);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setStatus("sending");
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(f)) });
      if (!r.ok) throw new Error();
      setStatus("ok"); form.reset();
    } catch { setStatus("error"); }
  };
  return (
    <>
      <section className="wrap narrow">
        <SectionTitle>{u.contactTitle}</SectionTitle>
        <p className="body lead">{u.contactIntro}</p>
        <form className="form" onSubmit={submit} noValidate>
          <label>{u.name}<input name="name" required maxLength={120} autoComplete="name" /></label>
          <label>{u.email}<input name="email" type="email" required maxLength={160} autoComplete="email" /></label>
          <label>{u.phone}<input name="phone" type="tel" maxLength={40} autoComplete="tel" /></label>
          <label>{u.message}<textarea name="message" required rows={6} maxLength={4000} /></label>
          <input name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <button className="btn wide" disabled={status === "sending"}>{status === "sending" ? u.sending : u.send}</button>
          <p className="note" role="status">{status === "ok" ? u.sent : status === "error" ? u.sendError : <>{u.consentNote} <Link to="/privacidade">{u.privacy}</Link></>}</p>
        </form>
      </section>
      <p className="center muted">{u.orWhats}</p>
      <ContactBar />
    </>
  );
}
