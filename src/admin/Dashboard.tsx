import { Link } from "react-router-dom";
import { aapi, money, Page, useLoad } from "./ui";
import type { StaffMe } from "./AdminApp";

type Summary = { orders?: { active: number; completed30: number }; revenue30?: { currency: string; minor: number }; newCustomers30?: number };
export default function Dashboard({ me }: { me: StaffMe }) {
  const { data, error } = useLoad(() => aapi<Summary>("/reports/summary"), []);
  return (
    <Page title={`Olá, ${me.name.split(" ")[0]}`}>
      {error && <p className="a-err">{error}</p>}
      <div className="a-cards">
        {data?.orders && <><div className="a-stat"><b>{data.orders.active ?? 0}</b><span>Encomendas em andamento</span><Link to="/admin/encomendas">Ver</Link></div><div className="a-stat"><b>{data.orders.completed30 ?? 0}</b><span>Finalizadas (30 dias)</span></div></>}
        {data?.revenue30 && <div className="a-stat"><b>{money(data.revenue30.minor, data.revenue30.currency)}</b><span>Vendas (30 dias)</span><Link to="/admin/financas">Relatório</Link></div>}
        {data?.newCustomers30 != null && <div className="a-stat"><b>{data.newCustomers30}</b><span>Novos clientes (30 dias)</span><Link to="/admin/clientes">Ver</Link></div>}
      </div>
      {!data?.orders && !data?.revenue30 && data?.newCustomers30 == null && <p className="a-muted">Use o menu para aceder às áreas disponíveis para o seu perfil.</p>}
    </Page>
  );
}
