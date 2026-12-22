import { useState } from "react";
import { aapi, Bars, money, Page, useLoad } from "./ui";

const iso = (d: Date) => d.toISOString().slice(0, 10);
function Range({ from, to, set }: { from: string; to: string; set: (f: string, t: string) => void }) {
  const preset = (days: number) => set(iso(new Date(Date.now() - (days - 1) * 86400000)), iso(new Date()));
  return <div className="a-filters"><input type="date" value={from} max={to} onChange={(e) => set(e.target.value, to)} aria-label="De" /><input type="date" value={to} min={from} onChange={(e) => set(from, e.target.value)} aria-label="Até" />
    {[7, 30, 90].map((d) => <button key={d} className="a-btn ghost" onClick={() => preset(d)}>{d} dias</button>)}</div>;
}
const useRange = () => { const [r, setR] = useState({ from: iso(new Date(Date.now() - 29 * 86400000)), to: iso(new Date()) }); return [r, (from: string, to: string) => setR({ from, to })] as const; };

type An = { visitors: number; newVisitors: number; returningVisitors: number; newCustomers: number; totalCustomers: number; activeNow: number; note: string;
  orders: { made: number; completed: number; inProgress: number }; days: { day: string; views: number; visitors: number }[]; ordersByDay: { day: string; created: number; completed: number }[]; topPages: { path: string; views: number }[] };
export function AnalyticsPage() {
  const [r, setR] = useRange(); const { data: d, error } = useLoad(() => aapi<An>(`/reports/analytics?from=${r.from}&to=${r.to}`), [r.from, r.to]);
  return (
    <Page title="Análises"><Range {...r} set={setR} />{error && <p className="a-err">{error}</p>}
      {d && <>
        <div className="a-cards">
          <div className="a-stat"><b>{d.visitors}</b><span>Visitantes</span></div><div className="a-stat"><b>{d.newVisitors}</b><span>Novos visitantes</span></div><div className="a-stat"><b>{d.returningVisitors}</b><span>Visitantes recorrentes</span></div>
          <div className="a-stat"><b>{d.newCustomers}</b><span>Novos clientes</span><small>{d.totalCustomers} no total</small></div>
          <div className="a-stat"><b>{d.orders?.made ?? 0}</b><span>Encomendas realizadas</span></div><div className="a-stat"><b>{d.orders?.completed ?? 0}</b><span>Encomendas finalizadas</span></div><div className="a-stat"><b>{d.orders?.inProgress ?? 0}</b><span>Em andamento</span></div>
          <div className="a-stat"><b>{d.activeNow}</b><span>Activos agora (30 min)</span></div>
        </div>
        <p className="a-muted">{d.note}</p>
        <h2>Visitas por dia</h2><Bars label="Visitas por dia" rows={d.days.map((x) => ({ label: x.day, value: x.views }))} />
        <h2>Encomendas por dia</h2><Bars label="Encomendas por dia" rows={d.ordersByDay.map((x) => ({ label: x.day, value: x.created }))} />
        <h2>Páginas mais vistas</h2><div className="a-scroll"><table className="a-table"><tbody>{d.topPages.map((p) => <tr key={p.path}><td>{p.path}</td><td>{p.views}</td></tr>)}</tbody></table></div>
      </>}
    </Page>
  );
}

type Fin = { currency: string; vatRate: number; revenue: number; refunded: number; payments: number; vatIncluded: number; rateDate: string | null; byDay: { day: string; minor: number }[];
  byMethod: { method: string; minor: number; n: number }[]; byProduct: { title: string; minor: number; n: number }[]; orders: { status: string; n: number }[] };
const METHOD: Record<string, string> = { mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", card: "Cartão", other: "Manual / outro" };
export function FinancePage() {
  const [r, setR] = useRange(); const { data: d, error } = useLoad(() => aapi<Fin>(`/reports/finance?from=${r.from}&to=${r.to}`), [r.from, r.to]);
  return (
    <Page title="Finanças" actions={<a className="a-btn ghost" href={`/api/admin/reports/finance.csv?from=${r.from}&to=${r.to}`}>Exportar CSV</a>}>
      <Range {...r} set={setR} />{error && <p className="a-err">{error}</p>}
      {d && <>
        <div className="a-cards">
          <div className="a-stat"><b>{money(d.revenue, d.currency)}</b><span>Vendas · {d.payments} pagamentos</span><small>IVA incluído ({d.vatRate}%): {money(d.vatIncluded, d.currency)}</small></div>
          {d.refunded > 0 && <div className="a-stat"><b>{money(d.refunded, d.currency)}</b><span>Reembolsos</span></div>}
        </div>
        <p className="a-muted">Todos os valores estão em {d.currency}, a moeda de exibição do site. Pagamentos noutras moedas são convertidos com o câmbio gravado na compra{d.rateDate ? `; taxas actualizadas em ${d.rateDate.slice(0, 10)}` : ""}.</p>
        <h2>Vendas por dia</h2><Bars label="Vendas por dia" rows={d.byDay.map((x) => ({ label: x.day, value: Math.round(x.minor / 100) }))} />
        <h2>Por método de pagamento</h2><div className="a-scroll"><table className="a-table"><tbody>{d.byMethod.map((m) => <tr key={m.method}><td>{METHOD[m.method] ?? m.method}</td><td>{m.n}</td><td>{money(m.minor, d.currency)}</td></tr>)}</tbody></table></div>
        <h2>Projectos mais vendidos (encomendas finalizadas)</h2><div className="a-scroll"><table className="a-table"><tbody>{d.byProduct.map((p) => <tr key={p.title}><td>{p.title}</td><td>{p.n}</td><td>{money(p.minor, d.currency)}</td></tr>)}</tbody></table></div>
      </>}
    </Page>
  );
}
