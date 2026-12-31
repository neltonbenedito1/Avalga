import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { aapi, money, Page, useLoad } from "./ui";
import type { StaffMe } from "./AdminApp";

type Summary = { orders?: { active: number; completed30: number }; revenue30?: { currency: string; minor: number }; newCustomers30?: number };
type Fin = { currency: string; revenue: number; payments: number; byDay: { day: string; minor: number }[]; byMethod: { method: string; minor: number; n: number }[]; byProduct: { title: string; minor: number; n: number }[]; orders: { status: string; n: number }[] };
type An = { visitors: number; activeNow: number; days: { day: string; views: number; visitors: number }[]; ordersByDay: { day: string; created: number; completed: number }[] };

const COLORS = ["#b87762", "#3fae78", "#d4a24c", "#5b8fd6", "#9a6ad6", "#d6685b"];
const METHOD: Record<string, string> = { mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", card: "Cartão" };
const STATUS: Record<string, string> = { pending: "Pendentes", in_progress: "Em andamento", paid: "Pagas", completed: "Finalizadas", cancelled: "Canceladas", refunded: "Reembolsadas" };
const ds = (d: Date) => d.toISOString().slice(0, 10);

/** Preenche os dias sem dados com zero para o gráfico ficar contínuo */
function fill(from: string, to: string, get: (d: string) => number) {
  const out: { day: string; v: number }[] = []; const end = new Date(to + "T00:00:00Z");
  for (let t = new Date(from + "T00:00:00Z"); t <= end; t = new Date(t.getTime() + 86400000)) out.push({ day: ds(t), v: get(ds(t)) });
  return out;
}

function Area({ pts, fmt, color = COLORS[0] }: { pts: { day: string; v: number }[]; fmt: (v: number) => string; color?: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const W = 520, H = 170, P = 6, max = Math.max(1, ...pts.map((p) => p.v));
  const x = (i: number) => P + (pts.length <= 1 ? 0 : (i / (pts.length - 1)) * (W - 2 * P)), y = (v: number) => H - P - (v / max) * (H - 2 * P - 8);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const cur = hi != null ? pts[hi] : null;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" onMouseLeave={() => setHi(null)} onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHi(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width * W - P) / (W - 2 * P) * (pts.length - 1))))); }} onTouchStart={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHi(Math.max(0, Math.min(pts.length - 1, Math.round(((e.touches[0].clientX - r.left) / r.width * W - P) / (W - 2 * P) * (pts.length - 1))))); }}>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={P} x2={W - P} y1={y(max * g)} y2={y(max * g)} stroke="currentColor" opacity=".08" />)}
        {pts.length > 1 && <path d={`${line} L${x(pts.length - 1)},${H - P} L${x(0)},${H - P} Z`} fill={color} opacity=".16" />}
        <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" className="dash-draw" />
        {hi != null && <><line x1={x(hi)} x2={x(hi)} y1={P} y2={H - P} stroke={color} opacity=".4" /><circle cx={x(hi)} cy={y(pts[hi].v)} r="4.5" fill={color} /></>}
      </svg>
      <div className="dash-tip">{cur ? `${cur.day.split("-").reverse().join("/")}: ${fmt(cur.v)}` : `Máx.: ${fmt(max)} · passe o rato / toque no gráfico`}</div>
    </>
  );
}

function Donut({ rows, fmt }: { rows: { label: string; v: number }[]; fmt: (v: number) => string }) {
  const [hi, setHi] = useState<number | null>(null);
  const total = rows.reduce((t, r) => t + r.v, 0);
  if (!total) return <p className="a-muted">Sem dados no período.</p>;
  const R = 52, C = 2 * Math.PI * R; let acc = 0;
  return (
    <>
      <svg viewBox="0 0 140 140" style={{ maxWidth: 200, margin: "0 auto" }} role="img" onMouseLeave={() => setHi(null)}>
        <g transform="rotate(-90 70 70)">
          {rows.map((r, i) => { const len = (r.v / total) * C, off = -acc; acc += len; return <circle key={r.label} cx="70" cy="70" r={R} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={hi === i ? 22 : 18} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={off} onMouseEnter={() => setHi(i)} onClick={() => setHi(i)} style={{ transition: "stroke-width .15s", cursor: "pointer" }} />; })}
        </g>
        <text x="70" y="68" textAnchor="middle" fontSize="11" fill="currentColor" opacity=".7">{hi != null ? rows[hi].label : "Total"}</text>
        <text x="70" y="84" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{fmt(hi != null ? rows[hi].v : total)}</text>
      </svg>
      <div className="dash-legend">{rows.map((r, i) => <span key={r.label} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}><i style={{ background: COLORS[i % COLORS.length] }} />{r.label} · {Math.round((r.v / total) * 100)}%</span>)}</div>
    </>
  );
}

function HBars({ rows, fmt }: { rows: { label: string; v: number }[]; fmt: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  if (!rows.length) return <p className="a-muted">Sem dados no período.</p>;
  return <div style={{ display: "grid", gap: 8 }}>{rows.map((r, i) => <div key={r.label} style={{ fontSize: 12 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span><b>{fmt(r.v)}</b></div><div style={{ height: 7, borderRadius: 4, background: "rgba(128,128,128,.15)", marginTop: 3 }}><div style={{ height: "100%", width: `${(r.v / max) * 100}%`, borderRadius: 4, background: COLORS[i % COLORS.length], transition: "width .5s" }} /></div></div>)}</div>;
}

export default function Dashboard({ me }: { me: StaffMe }) {
  const [days, setDays] = useState(30);
  const [tick, setTick] = useState(0); const [at, setAt] = useState(new Date());
  const range = useMemo(() => ({ from: ds(new Date(Date.now() - (days - 1) * 86400000)), to: ds(new Date()) }), [days, tick]);
  const has = (p: string) => me.isOwner || me.permissions.includes(p);
  // actualiza sozinho a cada minuto
  useEffect(() => { const t = setInterval(() => { setTick((n) => n + 1); setAt(new Date()); }, 60000); return () => clearInterval(t); }, []);
  const sum = useLoad(() => aapi<Summary>("/reports/summary"), [tick]);
  const fin = useLoad(() => has("finance.view") ? aapi<Fin>(`/reports/finance?from=${range.from}&to=${range.to}`) : Promise.resolve(null), [range.from, range.to, tick]);
  const an = useLoad(() => has("analytics.view") ? aapi<An>(`/reports/analytics?from=${range.from}&to=${range.to}`) : Promise.resolve(null), [range.from, range.to, tick]);
  const data = sum.data, f = fin.data, a = an.data;
  const mf = (v: number) => f ? money(Math.round(v * 100), f.currency) : String(v);
  const sales = f ? (() => { const m = new Map(f.byDay.map((d) => [d.day, d.minor])); return fill(range.from, range.to, (d) => Math.round((m.get(d) ?? 0) / 100)); })() : [];
  const views = a ? (() => { const m = new Map(a.days.map((d) => [d.day, d.views])); return fill(range.from, range.to, (d) => m.get(d) ?? 0); })() : [];
  const ord = a ? (() => { const m = new Map(a.ordersByDay.map((d) => [d.day, d.created])); return fill(range.from, range.to, (d) => m.get(d) ?? 0); })() : [];
  return (
    <Page title={`Olá, ${me.name.split(" ")[0]}`}>
      {sum.error && <p className="a-err">{sum.error}</p>}
      <div className="a-cards">
        {data?.orders && <><div className="a-stat"><b>{data.orders.active ?? 0}</b><span>Encomendas em andamento</span><Link to="/admin/encomendas">Ver</Link></div><div className="a-stat"><b>{data.orders.completed30 ?? 0}</b><span>Finalizadas (30 dias)</span></div></>}
        {data?.revenue30 && <div className="a-stat"><b>{money(data.revenue30.minor, data.revenue30.currency)}</b><span>Vendas (30 dias)</span><Link to="/admin/financas">Relatório</Link></div>}
        {data?.newCustomers30 != null && <div className="a-stat"><b>{data.newCustomers30}</b><span>Novos clientes (30 dias)</span><Link to="/admin/clientes">Ver</Link></div>}
        {a && <div className="a-stat"><b>{a.activeNow}</b><span>Visitantes agora (30 min)</span><Link to="/admin/analises">Análises</Link></div>}
      </div>
      {(f || a) && (
        <>
          <div className="dash-bar">
            <div className="dash-seg" role="group" aria-label="Período">{[7, 30, 90].map((d) => <button key={d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>{d} dias</button>)}</div>
            <span className="dash-live">Actualiza sozinho · {at.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}</span>
          </div>
          <div className="dash-grid">
            {f && <div className="dash-card"><h3>Vendas por dia · {mf(f.revenue)}</h3><Area pts={sales} fmt={mf} /></div>}
            {a && <div className="dash-card"><h3>Visitas por dia · {a.days.reduce((t, d) => t + d.views, 0)}</h3><Area pts={views} fmt={(v) => `${v} visitas`} color={COLORS[3]} /></div>}
            {a && <div className="dash-card"><h3>Encomendas por dia · {ord.reduce((t, d) => t + d.v, 0)}</h3><Area pts={ord} fmt={(v) => `${v} encomendas`} color={COLORS[1]} /></div>}
            {f && <div className="dash-card"><h3>Vendas por método</h3><Donut rows={f.byMethod.map((m) => ({ label: METHOD[m.method] ?? m.method, v: m.minor / 100 }))} fmt={mf} /></div>}
            {f && <div className="dash-card"><h3>Estado das encomendas</h3><Donut rows={f.orders.map((o) => ({ label: STATUS[o.status] ?? o.status, v: o.n }))} fmt={(v) => String(v)} /></div>}
            {f && <div className="dash-card"><h3>Produtos mais vendidos</h3><HBars rows={f.byProduct.slice(0, 5).map((p) => ({ label: p.title, v: p.minor / 100 }))} fmt={mf} /></div>}
          </div>
        </>
      )}
      {!data?.orders && !data?.revenue30 && data?.newCustomers30 == null && <p className="a-muted">Use o menu para aceder às áreas disponíveis para o seu perfil.</p>}
    </Page>
  );
}
