import type { Hono } from "hono";
import { can } from "./lib";
import type { Env } from "../types";

// Notificações da administração (filtradas pelas permissões de cada utilizador) e mensagens de contacto
export function adminNotificationRoutes(a: Hono<Env>) {
  a.get("/notifications", async (c) => {
    const s = c.get("staff");
    const row = await c.env.DB.prepare(`SELECT COALESCE(notif_seen_at, created_at) AS seen FROM staff WHERE id = ?`).bind(s.id).first<{ seen: string }>();
    const seen = row?.seen ?? "1970-01-01 00:00:00";
    const perms = s.isOwner ? null : s.permissions;
    if (perms && !perms.length) return c.json({ unread: 0, items: [] });
    const where = perms ? `WHERE perm IN (${perms.map(() => "?").join(",")})` : "";
    const { results } = await c.env.DB.prepare(`SELECT id, kind, title, body, link, created_at AS createdAt, (created_at > ?) AS unread FROM admin_notifications ${where} ORDER BY id DESC LIMIT 50`).bind(seen, ...(perms ?? [])).all<{ unread: number }>();
    return c.json({ unread: results.filter((r) => r.unread).length, items: results.map((r) => ({ ...r, unread: !!r.unread })) });
  });
  a.post("/notifications/read", async (c) => {
    await c.env.DB.prepare(`UPDATE staff SET notif_seen_at = datetime('now') WHERE id = ?`).bind(c.get("staff").id).run();
    return c.json({ ok: true });
  });

  a.get("/messages", can("customers.view"), async (c) =>
    c.json((await c.env.DB.prepare(`SELECT id, name, email, phone, message, handled, created_at AS createdAt FROM contact_messages ORDER BY created_at DESC LIMIT 200`).all<{ handled: number }>()).results.map((m) => ({ ...m, handled: !!m.handled }))));
  a.patch("/messages/:id", can("customers.view"), async (c) => {
    const b = (await c.req.json().catch(() => null)) as { handled?: boolean } | null;
    await c.env.DB.prepare(`UPDATE contact_messages SET handled = ? WHERE id = ?`).bind(b?.handled ? 1 : 0, c.req.param("id")).run();
    return c.json({ ok: true });
  });
}
