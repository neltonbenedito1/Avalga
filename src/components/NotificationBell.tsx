import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { useX } from "../uiX";
import { api } from "../lib/http";
import * as I from "./Icons";

type Item = { id: string; kind: string; title: string; body: string; link: string | null; read: boolean; createdAt: string };

// Sino de notificações do cliente (alterações em compras, pagamentos, reembolsos, ficheiros e novidades)
export function NotificationBell() {
  const { lang } = useLang(); const x = useX(); const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ unread: number; items: Item[] }>({ unread: 0, items: [] });
  const ref = useRef<HTMLDivElement>(null);
  const load = useCallback(() => api<{ unread: number; items: Item[] }>(`/notifications?lang=${lang}`).then(setData).catch(() => {}), [lang]);
  useEffect(() => {
    load(); const t = setInterval(load, 60000); window.addEventListener("focus", load);
    return () => { clearInterval(t); window.removeEventListener("focus", load); };
  }, [load]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [open]);
  const mark = async (id?: string) => { await api("/notifications/read", { body: id ? { id } : {} }).catch(() => {}); load(); };
  const go = (n: Item) => { setOpen(false); if (!n.read) mark(n.id); if (n.link) nav(n.link); };
  const when = (s: string) => new Date(s.replace(" ", "T") + "Z").toLocaleString(lang === "pt" ? "pt-PT" : "en-GB", { dateStyle: "short", timeStyle: "short" });
  return (
    <div className="bell" ref={ref}>
      <button className="icon-btn cart" aria-label={x.notifications} aria-expanded={open} onClick={() => setOpen(!open)}><I.Bell size={20} />{data.unread > 0 && <span className="badge">{data.unread}</span>}</button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label={x.notifications}>
          <div className="bell-head"><b>{x.notifications}</b>{data.unread > 0 && <button className="linklike u" onClick={() => mark()}>{x.markAllRead}</button>}</div>
          {!data.items.length ? <p className="muted bell-empty">{x.noNotifications}</p> : (
            <ul>{data.items.map((n) => <li key={n.id} className={n.read ? "" : "unread"}><button onClick={() => go(n)}><b>{n.title}</b><span>{n.body}</span><small>{when(n.createdAt)}</small></button></li>)}</ul>
          )}
        </div>
      )}
    </div>
  );
}
