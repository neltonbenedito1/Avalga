import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { aapi, errMsg, fdate, Page, useLoad } from "./ui";

type N = { id: number; kind: string; title: string; body: string; link: string | null; createdAt: string; unread: boolean };
export function NotificationsPage({ onRead }: { onRead: () => void }) {
  const { data, error } = useLoad(() => aapi<{ items: N[] }>("/notifications"), []);
  useEffect(() => { if (data) aapi("/notifications/read", { body: {} }).then(onRead).catch(() => {}); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page title="Notificações">
      {error && <p className="a-err">{error}</p>}
      <ul className="a-notifs">{data?.items.map((n) => (
        <li key={n.id} className={n.unread ? "unread" : ""}>
          <div><b>{n.link ? <Link to={n.link}>{n.title}</Link> : n.title}</b><p>{n.body}</p></div><small className="a-muted">{fdate(n.createdAt)}</small>
        </li>
      ))}</ul>
      {data && !data.items.length && <p className="a-muted">Sem notificações.</p>}
    </Page>
  );
}

type Msg = { id: string; name: string; email: string; phone: string | null; message: string; handled: boolean; createdAt: string };
export function MessagesPage() {
  const { data, reload, error } = useLoad(() => aapi<Msg[]>("/messages"), []);
  const [err, setErr] = useState("");
  const toggle = async (m: Msg) => { try { await aapi(`/messages/${m.id}`, { method: "PATCH", body: { handled: !m.handled } }); reload(); } catch (e) { setErr(errMsg(e)); } };
  return (
    <Page title="Mensagens de contacto">
      {(error || err) && <p className="a-err">{error || err}</p>}
      <ul className="a-notifs">{data?.map((m) => (
        <li key={m.id} className={m.handled ? "" : "unread"}>
          <div><b>{m.name}</b> · <a href={`mailto:${m.email}`}>{m.email}</a>{m.phone && ` · ${m.phone}`}<p style={{ whiteSpace: "pre-wrap" }}>{m.message}</p></div>
          <div><small className="a-muted">{fdate(m.createdAt)}</small><br /><button className="a-link" onClick={() => toggle(m)}>{m.handled ? "Marcar como pendente" : "Marcar como tratada"}</button></div>
        </li>
      ))}</ul>
      {data && !data.length && <p className="a-muted">Sem mensagens.</p>}
    </Page>
  );
}
