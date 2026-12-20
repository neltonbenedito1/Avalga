import type { Hono } from "hono";
import { PERMISSIONS, PERMISSION_KEYS } from "../../src/data/permissions";
import { EMAIL_RE, hashPassword, verifyPassword } from "../lib";
import { audit, can, ownerOnly } from "./lib";
import type { Env } from "../types";

const cleanPerms = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((p): p is string => typeof p === "string" && PERMISSION_KEYS.includes(p)))] : []);

export function teamRoutes(a: Hono<Env>) {
  a.get("/team/permissions", can("team.manage"), (c) => c.json(PERMISSIONS));

  // ----- Utilizadores -----
  a.get("/team/staff", can("team.manage"), async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT st.id, st.email, st.name, st.is_owner AS isOwner, st.active, st.role_id AS roleId, r.name AS roleName, st.last_login_at AS lastLoginAt, st.must_change_password AS mustChange
       FROM staff st LEFT JOIN roles r ON r.id = st.role_id ORDER BY st.is_owner DESC, st.name`
    ).all();
    return c.json(results.map((r) => ({ ...r, isOwner: !!r.isOwner, active: !!r.active, mustChange: !!r.mustChange })));
  });

  a.post("/team/staff", can("team.manage"), async (c) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const name = String(b?.name ?? "").trim().slice(0, 120), email = String(b?.email ?? "").trim().toLowerCase(), password = String(b?.password ?? ""), roleId = String(b?.roleId ?? "");
    if (name.length < 2 || !EMAIL_RE.test(email) || password.length < 10) return c.json({ error: "Verifique os dados (palavra-passe inicial com pelo menos 10 caracteres)." }, 422);
    if (!(await c.env.DB.prepare(`SELECT 1 AS x FROM roles WHERE id = ?`).bind(roleId).first())) return c.json({ error: "Escolha uma categoria de utilizador." }, 422);
    const id = crypto.randomUUID();
    try { await c.env.DB.prepare(`INSERT INTO staff (id, email, name, password_hash, role_id, must_change_password) VALUES (?,?,?,?,?,1)`).bind(id, email, name, await hashPassword(password), roleId).run(); }
    catch { return c.json({ error: "Já existe um utilizador com este email." }, 409); }
    await audit(c, "staff.create", "staff", id, email);
    return c.json({ id });
  });

  a.patch("/team/staff/:id", can("team.manage"), async (c) => {
    const id = c.req.param("id"), me = c.get("staff");
    const t = await c.env.DB.prepare(`SELECT is_owner AS isOwner FROM staff WHERE id = ?`).bind(id).first<{ isOwner: number }>();
    if (!t) return c.json({ error: "Utilizador não encontrado." }, 404);
    if (t.isOwner) return c.json({ error: "O proprietário não pode ser alterado aqui." }, 403);
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const sets: string[] = [], vals: unknown[] = [];
    if (typeof b?.name === "string" && b.name.trim().length >= 2) { sets.push("name = ?"); vals.push(b.name.trim().slice(0, 120)); }
    if (typeof b?.roleId === "string") {
      if (!(await c.env.DB.prepare(`SELECT 1 AS x FROM roles WHERE id = ?`).bind(b.roleId).first())) return c.json({ error: "Categoria inválida." }, 422);
      sets.push("role_id = ?"); vals.push(b.roleId);
    }
    if (typeof b?.active === "boolean") { if (id === me.id && !b.active) return c.json({ error: "Não pode desactivar a sua própria conta." }, 409); sets.push("active = ?"); vals.push(b.active ? 1 : 0); }
    if (typeof b?.password === "string" && b.password) {
      if (b.password.length < 10) return c.json({ error: "Palavra-passe com pelo menos 10 caracteres." }, 422);
      sets.push("password_hash = ?", "must_change_password = 1"); vals.push(await hashPassword(b.password));
    }
    if (!sets.length) return c.json({ error: "Nada para alterar." }, 400);
    const stmts = [c.env.DB.prepare(`UPDATE staff SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id)];
    if (b?.active === false || b?.password || b?.roleId) stmts.push(c.env.DB.prepare(`DELETE FROM staff_sessions WHERE staff_id = ?`).bind(id)); // aplica de imediato
    await c.env.DB.batch(stmts);
    await audit(c, "staff.update", "staff", id, Object.keys(b ?? {}).filter((k) => k !== "password").join(","));
    return c.json({ ok: true });
  });

  a.delete("/team/staff/:id", can("team.manage"), async (c) => {
    const id = c.req.param("id");
    const t = await c.env.DB.prepare(`SELECT is_owner AS isOwner FROM staff WHERE id = ?`).bind(id).first<{ isOwner: number }>();
    if (!t) return c.json({ error: "Utilizador não encontrado." }, 404);
    if (t.isOwner || id === c.get("staff").id) return c.json({ error: "Não é possível eliminar este utilizador." }, 409);
    await c.env.DB.batch([c.env.DB.prepare(`UPDATE articles SET author_id = NULL WHERE author_id = ?`).bind(id), c.env.DB.prepare(`DELETE FROM staff WHERE id = ?`).bind(id)]);
    await audit(c, "staff.delete", "staff", id);
    return c.json({ ok: true });
  });

  // Passar a administração a outro utilizador (só o proprietário; o antigo fica com a categoria indicada)
  a.post("/team/transfer", ownerOnly, async (c) => {
    const me = c.get("staff");
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const targetId = String(b?.staffId ?? ""), roleId = String(b?.roleId ?? "");
    const row = await c.env.DB.prepare(`SELECT password_hash FROM staff WHERE id = ?`).bind(me.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(String(b?.password ?? ""), row.password_hash))) return c.json({ error: "Palavra-passe incorrecta." }, 403);
    const target = await c.env.DB.prepare(`SELECT id FROM staff WHERE id = ? AND active = 1 AND is_owner = 0`).bind(targetId).first();
    const role = await c.env.DB.prepare(`SELECT 1 AS x FROM roles WHERE id = ?`).bind(roleId).first();
    if (!target || !role) return c.json({ error: "Escolha um utilizador activo e uma categoria para o antigo proprietário." }, 422);
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE staff SET is_owner = 0, role_id = ? WHERE id = ?`).bind(roleId, me.id),
      c.env.DB.prepare(`UPDATE staff SET is_owner = 1, role_id = NULL WHERE id = ?`).bind(targetId),
      c.env.DB.prepare(`DELETE FROM staff_sessions WHERE staff_id IN (?, ?)`).bind(me.id, targetId),
    ]);
    await audit(c, "owner.transfer", "staff", targetId, `de ${me.id}`);
    return c.json({ ok: true });
  });

  // ----- Categorias de utilizadores (papéis) -----
  a.get("/team/roles", can("team.manage"), async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT r.id, r.name, r.permissions, (SELECT COUNT(*) FROM staff WHERE role_id = r.id) AS members FROM roles r ORDER BY r.name`).all<{ permissions: string }>();
    return c.json(results.map((r) => ({ ...r, permissions: cleanPerms(JSON.parse(r.permissions || "[]")) })));
  });
  const roleBody = async (c: { req: { json: () => Promise<unknown> } }) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const name = String(b?.name ?? "").trim().slice(0, 60);
    return name.length < 2 ? null : { name, permissions: JSON.stringify(cleanPerms(b?.permissions)) };
  };
  a.post("/team/roles", can("team.manage"), async (c) => {
    const r = await roleBody(c); if (!r) return c.json({ error: "Indique o nome da categoria." }, 422);
    const id = crypto.randomUUID();
    try { await c.env.DB.prepare(`INSERT INTO roles (id, name, permissions) VALUES (?,?,?)`).bind(id, r.name, r.permissions).run(); } catch { return c.json({ error: "Já existe uma categoria com este nome." }, 409); }
    await audit(c, "role.create", "role", id, r.name);
    return c.json({ id });
  });
  a.put("/team/roles/:id", can("team.manage"), async (c) => {
    const r = await roleBody(c); if (!r) return c.json({ error: "Indique o nome da categoria." }, 422);
    try { await c.env.DB.prepare(`UPDATE roles SET name = ?, permissions = ? WHERE id = ?`).bind(r.name, r.permissions, c.req.param("id")).run(); } catch { return c.json({ error: "Já existe uma categoria com este nome." }, 409); }
    await c.env.DB.prepare(`DELETE FROM staff_sessions WHERE staff_id IN (SELECT id FROM staff WHERE role_id = ?)`).bind(c.req.param("id")).run(); // novas permissões aplicam-se de imediato
    await audit(c, "role.update", "role", c.req.param("id"), r.name);
    return c.json({ ok: true });
  });
  a.delete("/team/roles/:id", can("team.manage"), async (c) => {
    const n = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM staff WHERE role_id = ?`).bind(c.req.param("id")).first<{ n: number }>();
    if ((n?.n ?? 0) > 0) return c.json({ error: "Há utilizadores nesta categoria. Mude-os primeiro." }, 409);
    await c.env.DB.prepare(`DELETE FROM roles WHERE id = ?`).bind(c.req.param("id")).run();
    await audit(c, "role.delete", "role", c.req.param("id"));
    return c.json({ ok: true });
  });
}
