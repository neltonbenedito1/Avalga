import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { PERMISSION_KEYS } from "../../src/data/permissions";
import { randomToken, sha256hex } from "../lib";
import type { Env, Staff } from "../types";

// Cookie próprio, restrito a /api/admin e SameSite=Strict: nunca é enviado às rotas de clientes
export const ADMIN_COOKIE = "avalga_admin_sid";
const HOURS = 12;

export async function createAdminSession(c: Context<Env>, staffId: string) {
  const token = randomToken();
  await c.env.DB.prepare(`INSERT INTO staff_sessions (id, staff_id, expires_at) VALUES (?, ?, datetime('now','+${HOURS} hours'))`).bind(await sha256hex(token), staffId).run();
  setCookie(c, ADMIN_COOKIE, token, { httpOnly: true, secure: new URL(c.req.url).protocol === "https:", sameSite: "Strict", path: "/api/admin", maxAge: HOURS * 3600 });
}
export async function destroyAdminSession(c: Context<Env>) {
  const token = getCookie(c, ADMIN_COOKIE);
  if (token) await c.env.DB.prepare(`DELETE FROM staff_sessions WHERE id = ?`).bind(await sha256hex(token)).run();
  deleteCookie(c, ADMIN_COOKIE, { path: "/api/admin" });
}
export async function getStaff(c: Context<Env>): Promise<Staff | null> {
  const token = getCookie(c, ADMIN_COOKIE);
  if (!token) return null;
  const r = await c.env.DB.prepare(
    `SELECT st.id, st.email, st.name, st.is_owner AS isOwner, st.must_change_password AS mustChange, r.permissions AS perms
     FROM staff_sessions s JOIN staff st ON st.id = s.staff_id LEFT JOIN roles r ON r.id = st.role_id
     WHERE s.id = ? AND s.expires_at > datetime('now') AND st.active = 1`
  ).bind(await sha256hex(token)).first<{ id: string; email: string; name: string; isOwner: number; mustChange: number; perms: string | null }>();
  if (!r) return null;
  let perms: string[] = [];
  try { perms = (JSON.parse(r.perms ?? "[]") as string[]).filter((p) => PERMISSION_KEYS.includes(p)); } catch { /* sem permissões */ }
  return { id: r.id, email: r.email, name: r.name, isOwner: !!r.isOwner, mustChange: !!r.mustChange, permissions: r.isOwner ? PERMISSION_KEYS : perms };
}

const ALLOWED_WHEN_MUST_CHANGE = ["/api/admin/me", "/api/admin/me/password", "/api/admin/logout"];
export const adminAuth: MiddlewareHandler<Env> = async (c, next) => {
  const s = await getStaff(c);
  if (!s) return c.json({ error: "Sessão de administração necessária." }, 401);
  if (s.mustChange && !ALLOWED_WHEN_MUST_CHANGE.includes(c.req.path)) return c.json({ error: "Defina uma nova palavra-passe para continuar.", code: "must_change" }, 403);
  c.set("staff", s);
  await next();
};
export const can = (perm: string): MiddlewareHandler<Env> => async (c, next) => {
  const s = c.get("staff");
  if (!s.isOwner && !s.permissions.includes(perm)) return c.json({ error: "Sem permissão para esta acção." }, 403);
  await next();
};
export const ownerOnly: MiddlewareHandler<Env> = async (c, next) => (c.get("staff").isOwner ? next() : c.json({ error: "Só o proprietário pode fazer isto." }, 403));

export async function audit(c: Context<Env>, action: string, entity?: string, entityId?: string, detail?: string) {
  await c.env.DB.prepare(`INSERT INTO audit_log (staff_id, action, entity, entity_id, detail) VALUES (?,?,?,?,?)`).bind(c.get("staff")?.id ?? null, action, entity ?? null, entityId ?? null, detail?.slice(0, 500) ?? null).run();
}

// Envio de ficheiros em streaming para o R2 (sem carregar tudo em memória)
export async function storeUpload(c: Context<Env>, prefix: string, allowed: Record<string, string>, maxBytes: number) {
  const name = (c.req.query("name") ?? "").slice(0, 200);
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  const mime = allowed[ext];
  if (!mime) return { error: "Tipo de ficheiro não permitido.", status: 415 as const };
  const len = Number(c.req.header("Content-Length"));
  if (!len || len > maxBytes) return { error: `Ficheiro inválido ou acima do limite de ${Math.round(maxBytes / 1048576)} MB.`, status: 413 as const };
  const body = c.req.raw.body;
  if (!body) return { error: "Ficheiro em falta.", status: 400 as const };
  const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
  await c.env.FILES.put(key, body, { httpMetadata: { contentType: mime } });
  return { key, size: len, name };
}
export const IMAGE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
export const deleteObject = async (c: Context<Env>, key: string | null | undefined) => { if (key && !key.startsWith("/")) await c.env.FILES.delete(key); };
