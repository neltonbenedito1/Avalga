import type { Hono } from "hono";
import { clearAttempts, clientKey, EMAIL_RE, hashPassword, isProd, recordAttempt, sha256hex, tooManyAttempts, verifyPassword } from "../lib";
import { adminAuth, audit, createAdminSession, destroyAdminSession, getStaff } from "./lib";
import type { Env } from "../types";

const meJson = (s: { email: string; name: string; isOwner: boolean; mustChange: boolean; permissions: string[] }) => ({ staff: { email: s.email, name: s.name, isOwner: s.isOwner, mustChange: s.mustChange, permissions: s.permissions } });

// Rotas públicas da administração (as restantes exigem sessão)
export function publicAdminRoutes(a: Hono<Env>) {
  a.get("/setup", async (c) => {
    const owner = await c.env.DB.prepare(`SELECT 1 AS x FROM staff WHERE is_owner = 1`).first();
    return c.json({ needed: !owner, tokenRequired: isProd(c) || !!c.env.ADMIN_SETUP_TOKEN });
  });

  // Primeiro acesso: cria o único administrador (proprietário)
  a.post("/setup", async (c) => {
    const key = await clientKey(c, "admin-setup");
    if (await tooManyAttempts(c, key)) return c.json({ error: "Demasiadas tentativas." }, 429);
    if (await c.env.DB.prepare(`SELECT 1 AS x FROM staff WHERE is_owner = 1`).first()) return c.json({ error: "A administração já foi configurada." }, 409);
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const token = c.env.ADMIN_SETUP_TOKEN;
    if (token) {
      if ((await sha256hex(String(b?.setupToken ?? ""))) !== (await sha256hex(token))) { await recordAttempt(c, key); return c.json({ error: "Código de configuração inválido." }, 403); }
    } else if (isProd(c)) return c.json({ error: "Defina o segredo ADMIN_SETUP_TOKEN para activar o primeiro acesso." }, 503);
    const name = String(b?.name ?? "").trim().slice(0, 120), email = String(b?.email ?? "").trim().toLowerCase(), password = String(b?.password ?? "");
    if (name.length < 2 || !EMAIL_RE.test(email) || password.length < 10 || password.length > 128) return c.json({ error: "Verifique os dados. A palavra-passe deve ter pelo menos 10 caracteres." }, 422);
    const id = crypto.randomUUID();
    try { await c.env.DB.prepare(`INSERT INTO staff (id, email, name, password_hash, is_owner) VALUES (?,?,?,?,1)`).bind(id, email, name, await hashPassword(password)).run(); }
    catch { return c.json({ error: "A administração já foi configurada." }, 409); } // índice único: só um proprietário
    await createAdminSession(c, id);
    c.set("staff", { id, email, name, isOwner: true, mustChange: false, permissions: [] });
    await audit(c, "setup", "staff", id);
    return c.json({ ok: true });
  });

  a.post("/login", async (c) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const email = String(b?.email ?? "").trim().toLowerCase(), password = String(b?.password ?? "");
    const key = await clientKey(c, `admin|${email}`);
    if (await tooManyAttempts(c, key)) return c.json({ error: "Demasiadas tentativas. Tente novamente dentro de alguns minutos." }, 429);
    const u = await c.env.DB.prepare(`SELECT id, password_hash, active FROM staff WHERE email = ?`).bind(email).first<{ id: string; password_hash: string; active: number }>();
    const ok = u ? await verifyPassword(password, u.password_hash) : (await hashPassword(password), false);
    if (!u || !ok || !u.active) { await recordAttempt(c, key); return c.json({ error: "Email ou palavra-passe incorrectos." }, 401); }
    await clearAttempts(c, key);
    await c.env.DB.prepare(`UPDATE staff SET last_login_at = datetime('now') WHERE id = ?`).bind(u.id).run();
    await createAdminSession(c, u.id);
    c.set("staff", { id: u.id, email, name: "", isOwner: false, mustChange: false, permissions: [] });
    await audit(c, "login", "staff", u.id);
    return c.json({ ok: true });
  });

  a.post("/logout", async (c) => { await destroyAdminSession(c); return c.json({ ok: true }); });
  a.get("/me", async (c) => { const s = await getStaff(c); return c.json(s ? meJson(s) : { staff: null }); });
}

export function adminAccountRoutes(a: Hono<Env>) {
  // Cada utilizador altera a sua palavra-passe
  a.post("/me/password", adminAuth, async (c) => {
    const me = c.get("staff");
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const next = String(b?.next ?? "");
    if (next.length < 10 || next.length > 128) return c.json({ error: "A nova palavra-passe deve ter pelo menos 10 caracteres." }, 422);
    const row = await c.env.DB.prepare(`SELECT password_hash FROM staff WHERE id = ?`).bind(me.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(String(b?.current ?? ""), row.password_hash))) return c.json({ error: "A palavra-passe actual está incorrecta." }, 403);
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE staff SET password_hash = ?, must_change_password = 0 WHERE id = ?`).bind(await hashPassword(next), me.id),
      c.env.DB.prepare(`DELETE FROM staff_sessions WHERE staff_id = ?`).bind(me.id),
    ]);
    await createAdminSession(c, me.id);
    await audit(c, "password.change", "staff", me.id);
    return c.json({ ok: true });
  });
}
