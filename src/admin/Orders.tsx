import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { aapi, errMsg, fdate, money, Notice, Page, Pill, useLoad } from "./ui";
import type { StaffMe } from "./AdminApp";

type Row = { number: string; status: string; currency: string; totalMinor: number; paidMinor: number; createdAt: string; email: string; name: string | null };

export function OrdersPage({ me }: { me: StaffMe }) {
  const [tab, setTab] = useState("active"); const [q, setQ] = useState("");
  const { data, loading } = useLoad(() => aapi<Row[]>(`/orders?tab=${tab}&q=${encodeURIComponent(q)}`), [tab, q]);
  void me;
  return (
    <Page title="Encomendas">
      <div className="a-tabs">{[["active", "Em andamento"], ["completed", "Finalizadas"], ["all", "Todas"]].map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="a-filters"><input placeholder="Pesquisar por nº, nome ou email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="a-scroll"><table className="a-table"><thead><tr><th>Encomenda</th><th>Cliente</th><th>Data</th><th>Total</th><th>Pago</th><th>Estado</th></tr></thead>
        <tbody>{data?.map((o) => <tr key={o.number}><td><Link to={`/admin/encomendas/${o.number}`}><b>{o.number}</b></Link></td><td>{o.name ?? "—"}<br /><small className="a-muted">{o.email}</small></td><td>{fdate(o.createdAt)}</td><td>{money(o.totalMinor, o.currency)}</td><td>{money(o.paidMinor, o.currency)}</td><td><Pill s={o.status} /></td></tr>)}</tbody></table></div>
      {!loading && !data?.length && <p className="a-muted">Sem encomendas.</p>}
    </Page>
  );
}

type Detail = { orderCurrency: string; orderTotalMinor: number; number: string; status: string; currency: string; totalMinor: number; paidMinor: number; vatMinor: number; createdAt: string; completedAt: string | null; email: string; name: string | null; phone: string | null;
  items: { title: string; priceMinor: number; paymentModel: string; dueNowMinor: number }[]; payments: { provider: string; method: string; status: string; amountMinor: number; createdAt: string }[]; grants: { n: number; used: number } };

export function OrderDetail({ me }: { me: StaffMe }) {
  const { number } = useParams(); const { data: o, reload, error } = useLoad(() => aapi<Detail>(`/orders/${number}`), [number]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const canManage = me.permissions.includes("orders.manage");
  const act = async (action: string, text: string, extra: Record<string, unknown> = {}) => {
    if (!confirm(text)) return; setErr(""); setMsg("");
    try { await aapi(`/orders/${number}/action`, { body: { action, ...extra } }); setMsg("Feito."); reload(); } catch (e) { setErr(errMsg(e)); }
  };
  if (error) return <Page title="Encomenda"><p className="a-err">{error}</p></Page>;
  if (!o) return null;
  return (
    <Page title={`Encomenda ${o.number}`} actions={<Link className="a-link" to="/admin/encomendas">← Encomendas</Link>}>
      <p><Pill s={o.status} /> · {fdate(o.createdAt)}{o.completedAt && ` · finalizada ${fdate(o.completedAt)}`}</p>
      <p>Cliente: <b>{o.name ?? "—"}</b> · {o.email}{o.phone && ` · ${o.phone}`}</p>
      <div className="a-scroll"><table className="a-table"><thead><tr><th>Projecto</th><th>Pagamento</th><th>Preço</th></tr></thead>
        <tbody>{o.items.map((i, k) => <tr key={k}><td>{i.title}</td><td>{i.paymentModel === "deposit" ? `Sinal: ${money(i.dueNowMinor, o.currency)}` : "Integral"}</td><td>{money(i.priceMinor, o.currency)}</td></tr>)}</tbody></table></div>
      {o.orderCurrency !== o.currency && <p className="a-muted">Encomenda feita em {o.orderCurrency} ({money(o.orderTotalMinor, o.orderCurrency)}); valores abaixo convertidos para {o.currency}.</p>}
      <p>Total <b>{money(o.totalMinor, o.currency)}</b> (IVA incluído: {money(o.vatMinor, o.currency)}) · Pago <b>{money(o.paidMinor, o.currency)}</b> · Downloads: {o.grants.used} em {o.grants.n} ficheiros</p>
      <h2>Pagamentos</h2>
      <div className="a-scroll"><table className="a-table"><thead><tr><th>Data</th><th>Método</th><th>Origem</th><th>Valor</th><th>Estado</th></tr></thead>
        <tbody>{o.payments.map((p, k) => <tr key={k}><td>{fdate(p.createdAt)}</td><td>{p.method}</td><td>{p.provider}</td><td>{money(p.amountMinor, o.currency)}</td><td><Pill s={p.status} /></td></tr>)}</tbody></table></div>
      {!o.payments.length && <p className="a-muted">Sem pagamentos.</p>}
      {canManage && <div className="a-actions">
        {["pending", "in_progress"].includes(o.status) && <button className="a-btn" onClick={() => act("confirm-payment", "Confirmar o recebimento do valor em falta (ex.: transferência)? Os ficheiros serão libertados.")}>Confirmar pagamento manual</button>}
        {o.status === "pending" && o.paidMinor === 0 && <button className="a-btn ghost" onClick={() => act("cancel", "Cancelar esta encomenda?")}>Cancelar</button>}
        {o.paidMinor > 0 && !["refunded", "cancelled"].includes(o.status) && <button className="a-btn ghost" onClick={() => act("refund", "Reembolsar pelo gateway, marcar a encomenda como reembolsada e revogar os downloads?")}>Reembolsar</button>}
        {o.paidMinor > 0 && !["refunded", "cancelled"].includes(o.status) && <button className="a-btn ghost" onClick={() => act("refund", "Marcar como reembolsada e revogar os downloads SEM pedir a devolução ao gateway (use se já devolveu o dinheiro por outra via)?", { skipGateway: true })}>Marcar como reembolsada (já devolvido)</button>}
      </div>}
      <Notice ok={msg} err={err} />
    </Page>
  );
}

type Cu = { id: string; email: string; name: string | null; phone: string | null; createdAt: string; lastSeenAt: string | null; google: number; orders: number };
export function CustomersPage() {
  const [q, setQ] = useState(""); const { data } = useLoad(() => aapi<Cu[]>(`/customers?q=${encodeURIComponent(q)}`), [q]);
  return (
    <Page title="Clientes registados">
      <div className="a-filters"><input placeholder="Pesquisar por nome ou email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="a-scroll"><table className="a-table"><thead><tr><th>Cliente</th><th>Telemóvel</th><th>Registo</th><th>Encomendas</th></tr></thead>
        <tbody>{data?.map((c) => <tr key={c.id}><td><Link to={`/admin/clientes/${c.id}`}><b>{c.name ?? "—"}</b></Link><br /><small className="a-muted">{c.email}{c.google ? " · Google" : ""}</small></td><td>{c.phone ?? "—"}</td><td>{fdate(c.createdAt)}</td><td>{c.orders}</td></tr>)}</tbody></table></div>
      {data && <p className="a-muted">{data.length} cliente(s)</p>}
    </Page>
  );
}
export function CustomerDetail() {
  const { id } = useParams();
  const { data: c, error } = useLoad(() => aapi<Cu & { orders: { number: string; status: string; currency: string; totalMinor: number; createdAt: string }[] }>(`/customers/${id}`), [id]);
  if (error) return <Page title="Cliente"><p className="a-err">{error}</p></Page>;
  if (!c) return null;
  return (
    <Page title={c.name ?? c.email} actions={<Link className="a-link" to="/admin/clientes">← Clientes</Link>}>
      <p>{c.email}{c.phone && ` · ${c.phone}`}</p><p className="a-muted">Registo: {fdate(c.createdAt)} · Última actividade: {fdate(c.lastSeenAt)}</p>
      <h2>Encomendas</h2>
      <div className="a-scroll"><table className="a-table"><tbody>{c.orders.map((o) => <tr key={o.number}><td><Link to={`/admin/encomendas/${o.number}`}>{o.number}</Link></td><td>{fdate(o.createdAt)}</td><td>{money(o.totalMinor, o.currency)}</td><td><Pill s={o.status} /></td></tr>)}</tbody></table></div>
      {!c.orders.length && <p className="a-muted">Sem encomendas.</p>}
    </Page>
  );
}
