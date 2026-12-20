import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/http";
import { formatMoney } from "../lib/api";

// Cliente da API de administração (cookie próprio, restrito a /api/admin)
export async function aapi<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  try { return await api<T>(`/admin${path}`, opts); }
  catch (e) {
    if (e instanceof ApiError && e.status === 401) window.dispatchEvent(new Event("admin-401"));
    if (e instanceof ApiError && e.status === 403 && e.message.includes("nova palavra-passe")) window.dispatchEvent(new Event("admin-401"));
    throw e;
  }
}
export async function upload(path: string, file: File) {
  const r = await fetch(`/api/admin${path}${path.includes("?") ? "&" : "?"}name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file, headers: { "Content-Type": file.type || "application/octet-stream" }, credentials: "same-origin" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError((d as { error?: string }).error ?? "Erro no envio.", r.status);
  return d;
}
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Ocorreu um erro. Tente novamente.");

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  useEffect(() => { let on = true; setLoading(true); run().then((d) => on && (setData(d), setError(""))).catch((e) => on && setError(errMsg(e))).finally(() => on && setLoading(false)); return () => { on = false; }; }, [run, n]);
  return { data, error, loading, reload: () => setN((x) => x + 1) };
}

export const money = (minor: number, cur: string) => formatMoney(minor, cur, "pt");
export const fdate = (s?: string | null) => (s ? new Date(s.replace(" ", "T") + (s.includes("Z") ? "" : "Z")).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" }) : "—");
export const STATUS: Record<string, string> = { pending: "Pendente", paid: "Pago", in_progress: "Em andamento", completed: "Finalizada", cancelled: "Cancelada", refunded: "Reembolsada", succeeded: "Confirmado", failed: "Falhado", active: "Activo", inactive: "Inactivo", draft: "Rascunho" };
export const mediaUrl = (k?: string | null) => (k ? (k.startsWith("/") ? k : `/api/media/${k}`) : "");

export function Field({ label, children, hint, wide }: { label: string; children: ReactNode; hint?: string; wide?: boolean }) {
  return <label className={`f ${wide ? "wide" : ""}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Notice({ ok, err }: { ok?: string; err?: string }) {
  return <>{err && <p className="a-err" role="alert">{err}</p>}{ok && <p className="a-ok" role="status">{ok}</p>}</>;
}
export const Pill = ({ s }: { s: string }) => <span className={`a-pill ${s}`}>{STATUS[s] ?? s}</span>;
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return <section className="a-page"><header><h1>{title}</h1><div className="a-actions">{actions}</div></header>{children}</section>;
}
export function Bars({ rows, label }: { rows: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="a-muted">Sem dados no período.</p>;
  return (
    <figure className="bars" aria-label={label}>
      <div className="bars-in">{rows.map((r) => <div key={r.label} className="bar" title={`${r.label}: ${r.value}`}><i style={{ height: `${(r.value / max) * 100}%` }} /><span>{r.label.slice(5)}</span></div>)}</div>
    </figure>
  );
}
