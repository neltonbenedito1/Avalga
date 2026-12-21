import { useEffect, useState, type FormEvent } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { aapi, errMsg, Notice, Page, Field } from "./ui";
import "./admin.css";
import { Logo } from "../components/Logo";
import Dashboard from "./Dashboard";
import { ProductList, ProductEditor } from "./Products";
import { CatalogPage, PortfolioPage, ArticlesPage } from "./Resources";
import { OrdersPage, OrderDetail, CustomersPage, CustomerDetail } from "./Orders";
import { AnalyticsPage, FinancePage } from "./Reports";
import TeamPage from "./Team";
import SettingsPage from "./Settings";
import SitePage from "./Site";
import GatewaysPage from "./Gateways";
import { NotificationsPage, MessagesPage } from "./Notifications";

export type StaffMe = { email: string; name: string; isOwner: boolean; mustChange: boolean; permissions: string[] };
const NAV: [string, string, string | null][] = [
  ["", "Painel", null], ["notificacoes", "Notificações", null], ["produtos", "Produtos", "products.manage"], ["catalogo", "Categorias e catálogos", "catalog.manage"], ["portfolio", "Nossos Projectos", "portfolio.manage"],
  ["artigos", "Artigos", "articles.manage"], ["site", "Site", "site.manage"], ["encomendas", "Encomendas", "orders.view"], ["clientes", "Clientes", "customers.view"], ["mensagens", "Mensagens", "customers.view"], ["analises", "Análises", "analytics.view"],
  ["financas", "Finanças", "finance.view"], ["equipa", "Utilizadores", "team.manage"], ["definicoes", "Definições", "settings.manage"], ["pagamentos", "Pagamentos", "settings.manage"], ["conta", "A minha conta", null],
];

function AuthScreen({ onDone }: { onDone: () => void }) {
  const [setup, setSetup] = useState<{ needed: boolean; tokenRequired: boolean } | null>(null);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { aapi<{ needed: boolean; tokenRequired: boolean }>("/setup").then(setSetup).catch((e) => { setErr(`${errMsg(e)} (a administração não conseguiu contactar a base de dados: abra /api/health?diag=1 para ver o que falta configurar)`); setSetup({ needed: false, tokenRequired: false }); }); }, []);
  if (!setup) return null;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); setBusy(true); setErr("");
    try { await aapi(setup.needed ? "/setup" : "/login", { body: f }); onDone(); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <div className="a-auth">
      <form onSubmit={submit} className="a-card">
        <Logo /><h1>Administração</h1>
        <p className="a-muted">{setup.needed ? "Primeiro acesso: crie a conta do administrador. Só pode existir um administrador principal." : "Inicie sessão para continuar."}</p>
        {setup.needed && <Field label="Nome"><input name="name" required minLength={2} autoComplete="name" /></Field>}
        <Field label="Email"><input name="email" type="email" required autoComplete="username" /></Field>
        <Field label="Palavra-passe" hint={setup.needed ? "Mínimo de 10 caracteres." : undefined}><input name="password" type="password" required minLength={setup.needed ? 10 : 1} autoComplete={setup.needed ? "new-password" : "current-password"} /></Field>
        {setup.needed && setup.tokenRequired && <Field label="Código de configuração" hint="O valor definido no segredo ADMIN_SETUP_TOKEN."><input name="setupToken" type="password" required autoComplete="off" /></Field>}
        <Notice err={err} />
        <button className="a-btn" disabled={busy}>{setup.needed ? "Criar administrador" : "Entrar"}</button>
      </form>
    </div>
  );
}

export function PasswordForm({ forced, onDone }: { forced?: boolean; onDone?: () => void }) {
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = Object.fromEntries(new FormData(form)); setMsg(""); setErr("");
    try { await aapi("/me/password", { body: f }); form.reset(); setMsg("Palavra-passe alterada."); onDone?.(); } catch (e2) { setErr(errMsg(e2)); }
  };
  return (
    <form onSubmit={submit} className="a-card">
      {forced && <p className="a-muted">Por segurança, defina uma nova palavra-passe para continuar.</p>}
      <Field label="Palavra-passe actual"><input name="current" type="password" required autoComplete="current-password" /></Field>
      <Field label="Nova palavra-passe" hint="Mínimo de 10 caracteres."><input name="next" type="password" required minLength={10} autoComplete="new-password" /></Field>
      <Notice ok={msg} err={err} /><button className="a-btn">Alterar palavra-passe</button>
    </form>
  );
}

export default function AdminApp() {
  const [me, setMe] = useState<StaffMe | null>(null); const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false); const nav = useNavigate();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!me || me.mustChange) return;
    const poll = () => aapi<{ unread: number }>("/notifications").then((r) => setUnread(r.unread)).catch(() => {});
    poll(); const t = setInterval(poll, 45000);
    return () => clearInterval(t);
  }, [me]);
  // Menu recolhe ao clicar fora (backdrop) ou com Esc, em ecrãs pequenos
  useEffect(() => {
    if (!menu) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [menu]);
  const load = () => aapi<{ staff: StaffMe | null }>("/me").then((r) => setMe(r.staff)).catch(() => setMe(null)).finally(() => setLoading(false));
  useEffect(() => {
    load();
    document.title = "Administração · AVALGA";
    const m = document.createElement("meta"); m.name = "robots"; m.content = "noindex,nofollow"; document.head.appendChild(m);
    const out = () => setMe(null); window.addEventListener("admin-401", out);
    return () => { m.remove(); window.removeEventListener("admin-401", out); };
  }, []);
  if (loading) return null;
  if (!me) return <AuthScreen onDone={load} />;
  if (me.mustChange) return <div className="a-auth"><div><Logo /><h1 className="a-h">Administração</h1><PasswordForm forced onDone={load} /></div></div>;
  const can = (p: string | null) => !p || me.permissions.includes(p);
  const logout = async () => { await aapi("/logout", { method: "POST", body: {} }); setMe(null); nav("/admin"); };
  return (
    <div className="adm">
      {menu && <div className="a-backdrop" onClick={() => setMenu(false)} aria-hidden="true" />}
      <aside className={`a-side ${menu ? "open" : ""}`}>
        <div className="a-brand"><Logo variant="white" /><small>Administração</small></div>
        <nav onClick={() => setMenu(false)}>{NAV.filter(([, , p]) => can(p)).map(([to, label]) => <NavLink key={to} to={`/admin/${to}`} end={to === ""}>{label}{to === "notificacoes" && unread > 0 && <span className="a-badge">{unread}</span>}</NavLink>)}</nav>
        <div className="a-user"><span>{me.name}{me.isOwner && " · proprietário"}</span><button className="a-link" onClick={logout}>Terminar sessão</button></div>
      </aside>
      <div className="a-main">
        <button className="a-burger" onClick={() => setMenu(!menu)} aria-label="Menu">☰</button>
        <Routes>
          <Route index element={<Dashboard me={me} />} />
          <Route path="produtos" element={<ProductList />} /><Route path="produtos/:id" element={<ProductEditor />} />
          <Route path="catalogo" element={<CatalogPage />} /><Route path="portfolio" element={<PortfolioPage />} /><Route path="artigos" element={<ArticlesPage />} /><Route path="site" element={<SitePage />} />
          <Route path="notificacoes" element={<NotificationsPage onRead={() => setUnread(0)} />} /><Route path="mensagens" element={<MessagesPage />} />
          <Route path="encomendas" element={<OrdersPage me={me} />} /><Route path="encomendas/:number" element={<OrderDetail me={me} />} />
          <Route path="clientes" element={<CustomersPage />} /><Route path="clientes/:id" element={<CustomerDetail />} />
          <Route path="analises" element={<AnalyticsPage />} /><Route path="financas" element={<FinancePage />} />
          <Route path="equipa" element={<TeamPage me={me} />} /><Route path="definicoes" element={<SettingsPage />} /><Route path="pagamentos" element={<GatewaysPage />} />
          <Route path="conta" element={<Page title="A minha conta"><PasswordForm /></Page>} />
          <Route path="*" element={<Page title="Não encontrado"><p>Esta página não existe.</p></Page>} />
        </Routes>
      </div>
    </div>
  );
}
