import { useState, type FormEvent } from "react";
import { aapi, errMsg, fdate, Field, Notice, Page, useLoad } from "./ui";
import type { StaffMe } from "./AdminApp";

type Staff = { id: string; email: string; name: string; isOwner: boolean; active: boolean; roleId: string | null; roleName: string | null; lastLoginAt: string | null; mustChange: boolean };
type Role = { id: string; name: string; permissions: string[]; members: number };
type Perm = { key: string; label: string };

export default function TeamPage({ me }: { me: StaffMe }) {
  const staff = useLoad(() => aapi<Staff[]>("/team/staff"), []);
  const roles = useLoad(() => aapi<Role[]>("/team/roles"), []);
  const perms = useLoad(() => aapi<Perm[]>("/team/permissions"), []);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [role, setRole] = useState<{ id?: string; name: string; permissions: string[] } | null>(null);
  const run = async (fn: () => Promise<unknown>, ok = "Feito.") => { setErr(""); setMsg(""); try { await fn(); setMsg(ok); staff.reload(); roles.reload(); } catch (e) { setErr(errMsg(e)); } };

  const addStaff = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget, f = Object.fromEntries(new FormData(form)); run(async () => { await aapi("/team/staff", { body: f }); form.reset(); }, "Utilizador criado. Terá de definir uma nova palavra-passe no primeiro acesso."); };
  const transfer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget));
    if (!confirm("Passar a administração principal a este utilizador? Deixará de ser o proprietário e a sua sessão terminará.")) return;
    run(async () => { await aapi("/team/transfer", { body: f }); location.href = "/admin"; });
  };
  const saveRole = () => run(async () => { await aapi(role!.id ? `/team/roles/${role!.id}` : "/team/roles", { method: role!.id ? "PUT" : "POST", body: role }); setRole(null); }, "Categoria guardada.");

  return (
    <Page title="Utilizadores e permissões">
      <Notice ok={msg} err={err} />
      <h2>Utilizadores</h2>
      <div className="a-scroll"><table className="a-table"><thead><tr><th>Nome</th><th>Categoria</th><th>Último acesso</th><th>Estado</th><th></th></tr></thead>
        <tbody>{staff.data?.map((s) => (
          <tr key={s.id}><td><b>{s.name}</b>{s.isOwner && " · proprietário"}<br /><small className="a-muted">{s.email}</small></td>
            <td>{s.isOwner ? "—" : <select value={s.roleId ?? ""} onChange={(e) => run(() => aapi(`/team/staff/${s.id}`, { method: "PATCH", body: { roleId: e.target.value } }))}>{roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}</td>
            <td>{fdate(s.lastLoginAt)}</td>
            <td>{s.isOwner ? "Activo" : <label className="chk"><input type="checkbox" checked={s.active} disabled={s.id === undefined} onChange={(e) => run(() => aapi(`/team/staff/${s.id}`, { method: "PATCH", body: { active: e.target.checked } }))} /> {s.active ? "Activo" : "Inactivo"}</label>}</td>
            <td>{!s.isOwner && <><button className="a-link" onClick={() => { const p = prompt("Nova palavra-passe temporária (mín. 10 caracteres):"); if (p) run(() => aapi(`/team/staff/${s.id}`, { method: "PATCH", body: { password: p } }), "Palavra-passe redefinida."); }}>Redefinir senha</button> · <button className="a-link" onClick={() => confirm(`Eliminar ${s.name}?`) && run(() => aapi(`/team/staff/${s.id}`, { method: "DELETE" }))}>Eliminar</button></>}</td></tr>
        ))}</tbody></table></div>

      <h3>Novo utilizador</h3>
      <form className="a-form a-card" onSubmit={addStaff}>
        <Field label="Nome"><input name="name" required minLength={2} /></Field><Field label="Email"><input name="email" type="email" required /></Field>
        <Field label="Palavra-passe inicial" hint="Mínimo de 10 caracteres. Deve ser comunicada em segurança."><input name="password" type="password" required minLength={10} autoComplete="new-password" /></Field>
        <Field label="Categoria"><select name="roleId" required><option value="">—</option>{roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        <div className="wide"><button className="a-btn">Criar utilizador</button></div>
      </form>

      <h2>Categorias de utilizadores e permissões</h2>
      <div className="a-scroll"><table className="a-table"><tbody>{roles.data?.map((r) => (
        <tr key={r.id}><td><b>{r.name}</b><br /><small className="a-muted">{r.members} utilizador(es)</small></td><td>{r.permissions.map((p) => perms.data?.find((x) => x.key === p)?.label ?? p).join(", ") || "Sem permissões"}</td>
          <td><button className="a-link" onClick={() => setRole({ id: r.id, name: r.name, permissions: r.permissions })}>Editar</button> · <button className="a-link" onClick={() => confirm("Apagar categoria?") && run(() => aapi(`/team/roles/${r.id}`, { method: "DELETE" }))}>Apagar</button></td></tr>
      ))}</tbody></table></div>
      <button className="a-btn ghost" onClick={() => setRole({ name: "", permissions: [] })}>Nova categoria</button>
      {role && (
        <div className="a-card"><Field label="Nome da categoria"><input value={role.name} onChange={(e) => setRole({ ...role, name: e.target.value })} /></Field>
          <div className="a-perms">{perms.data?.map((p) => <label key={p.key} className="chk"><input type="checkbox" checked={role.permissions.includes(p.key)} onChange={(e) => setRole({ ...role, permissions: e.target.checked ? [...role.permissions, p.key] : role.permissions.filter((x) => x !== p.key) })} /> {p.label}</label>)}</div>
          <div className="a-actions"><button className="a-btn" onClick={saveRole}>Guardar categoria</button><button className="a-btn ghost" onClick={() => setRole(null)}>Cancelar</button></div></div>
      )}

      {me.isOwner && (
        <>
          <h2>Passar a administração</h2>
          <p className="a-muted">O site só tem um administrador principal. Ao passar a administração, o novo proprietário tem todas as permissões e o actual passa para a categoria escolhida.</p>
          <form className="a-form a-card" onSubmit={transfer}>
            <Field label="Novo proprietário"><select name="staffId" required><option value="">—</option>{staff.data?.filter((s) => !s.isOwner && s.active).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}</select></Field>
            <Field label="A sua nova categoria"><select name="roleId" required><option value="">—</option>{roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
            <Field label="A sua palavra-passe"><input name="password" type="password" required autoComplete="current-password" /></Field>
            <div className="wide"><button className="a-btn ghost">Passar a administração</button></div>
          </form>
        </>
      )}
    </Page>
  );
}
