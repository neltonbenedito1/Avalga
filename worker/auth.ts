import { Hono } from "hono";
import { EMAIL_RE, ctxOf, clearAttempts, clientKey, createSession, destroySession, getCustomer, hashPassword, recordAttempt, requireCustomer, tooManyAttempts, unb64url, verifyPassword } from "./lib";
import { notifyAdmins } from "./notify";
import type { Env } from "./types";

export const auth = new Hono<Env>();
const publicUser = (u: { email: string; name: string | null; phone: string | null; locale: string; hasPassword: boolean; notifyPublications: boolean }) =>
  ({ email: u.email, name: u.name, phone: u.phone, locale: u.locale, hasPassword: u.hasPassword, notifyPublications: u.notifyPublications });
const newCustomerAlert = (c: Parameters<typeof ctxOf>[0], name: string | null, email: string) => notifyAdmins(ctxOf(c), "customers.view", "customer.new", "Novo cliente registado", `${name ?? "—"} · ${email}`, "/admin/clientes");
const GENERIC = "Email ou palavra-passe incorrectos.";

auth.get("/me", async (c) => {
  const u = await getCustomer(c);
  return c.json({ user: u ? publicUser(u) : null, googleClientId: c.env.GOOGLE_CLIENT_ID || null });
});

auth.post("/auth/register", async (c) => {
  const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const email = String(b?.email ?? "").trim().toLowerCase(), password = String(b?.password ?? ""), name = String(b?.name ?? "").trim().slice(0, 120);
  const locale = b?.locale === "en" ? "en" : "pt";
  if (!EMAIL_RE.test(email) || email.length > 160 || name.length < 2 || password.length < 8 || password.length > 128) return c.json({ error: "Verifique os dados. A palavra-passe deve ter pelo menos 8 caracteres." }, 422);
  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(`INSERT INTO customers (id, email, name, password_hash, locale, notify_publications) VALUES (?,?,?,?,?,?)`).bind(id, email, name, await hashPassword(password), locale, b?.notifyPublications ? 1 : 0).run();
  } catch { return c.json({ error: "Não foi possível criar a conta. Se já tem conta, inicie sessão." }, 409); }
  await createSession(c, id);
  await newCustomerAlert(c, name, email);
  return c.json({ ok: true });
});

auth.post("/auth/login", async (c) => {
  const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const email = String(b?.email ?? "").trim().toLowerCase(), password = String(b?.password ?? "");
  const key = await clientKey(c, email);
  if (await tooManyAttempts(c, key)) return c.json({ error: "Demasiadas tentativas. Tente novamente dentro de alguns minutos." }, 429);
  const u = await c.env.DB.prepare(`SELECT id, password_hash FROM customers WHERE email = ? AND deleted_at IS NULL`).bind(email).first<{ id: string; password_hash: string | null }>();
  const ok = u?.password_hash ? await verifyPassword(password, u.password_hash) : (await hashPassword(password), false); // custo constante
  if (!u || !ok) { await recordAttempt(c, key); return c.json({ error: GENERIC }, 401); }
  await clearAttempts(c, key);
  await c.env.DB.prepare(`UPDATE customers SET last_seen_at = datetime('now') WHERE id = ?`).bind(u.id).run();
  await createSession(c, u.id);
  return c.json({ ok: true });
});

// Google Sign-In (Google Identity Services): valida o ID token com as chaves públicas da Google
async function verifyGoogle(idToken: string, clientId: string) {
  const [h, p, s] = idToken.split(".");
  if (!h || !p || !s) throw new Error("token");
  const header = JSON.parse(new TextDecoder().decode(unb64url(h))), payload = JSON.parse(new TextDecoder().decode(unb64url(p)));
  const jwks = (await (await fetch("https://www.googleapis.com/oauth2/v3/certs", { cf: { cacheTtl: 3600 } })).json()) as { keys: (JsonWebKey & { kid: string })[] };
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== "RS256") throw new Error("key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64url(s), new TextEncoder().encode(`${h}.${p}`));
  const now = Date.now() / 1000;
  if (!valid || payload.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(payload.iss) || payload.exp < now || !payload.email_verified) throw new Error("claims");
  return payload as { sub: string; email: string; name?: string };
}

auth.post("/auth/google", async (c) => {
  if (!c.env.GOOGLE_CLIENT_ID) return c.json({ error: "Início de sessão com Google indisponível." }, 503);
  const b = (await c.req.json().catch(() => null)) as { credential?: string; locale?: string } | null;
  let g; try { g = await verifyGoogle(String(b?.credential ?? ""), c.env.GOOGLE_CLIENT_ID); } catch { return c.json({ error: "Não foi possível validar a conta Google." }, 401); }
  const email = g.email.toLowerCase();
  let u = await c.env.DB.prepare(`SELECT id FROM customers WHERE (google_sub = ? OR email = ?) AND deleted_at IS NULL`).bind(g.sub, email).first<{ id: string }>();
  if (u) await c.env.DB.prepare(`UPDATE customers SET google_sub = COALESCE(google_sub, ?), name = COALESCE(name, ?), last_seen_at = datetime('now') WHERE id = ?`).bind(g.sub, g.name ?? null, u.id).run();
  else { const id = crypto.randomUUID(); await c.env.DB.prepare(`INSERT INTO customers (id, email, name, google_sub, locale) VALUES (?,?,?,?,?)`).bind(id, email, g.name ?? null, g.sub, b?.locale === "en" ? "en" : "pt").run(); u = { id }; await newCustomerAlert(c, g.name ?? null, email); }
  await createSession(c, u.id);
  return c.json({ ok: true });
});

auth.post("/auth/logout", async (c) => { await destroySession(c); return c.json({ ok: true }); });

auth.patch("/me", requireCustomer, async (c) => {
  const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(b?.name ?? "").trim().slice(0, 120), phone = String(b?.phone ?? "").trim().slice(0, 40);
  if (name.length < 2 || (phone && !/^[0-9+\s()-]{6,40}$/.test(phone))) return c.json({ error: "Dados inválidos." }, 422);
  await c.env.DB.prepare(`UPDATE customers SET name = ?, phone = ?, notify_publications = ? WHERE id = ?`).bind(name, phone || null, b?.notifyPublications ? 1 : 0, c.get("customer").id).run();
  return c.json({ ok: true });
});

auth.post("/me/password", requireCustomer, async (c) => {
  const me = c.get("customer");
  const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const next = String(b?.next ?? ""), current = String(b?.current ?? "");
  if (next.length < 8 || next.length > 128) return c.json({ error: "A nova palavra-passe deve ter pelo menos 8 caracteres." }, 422);
  if (me.hasPassword) {
    const row = await c.env.DB.prepare(`SELECT password_hash FROM customers WHERE id = ?`).bind(me.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(current, row.password_hash))) return c.json({ error: "A palavra-passe actual está incorrecta." }, 403);
  }
  await c.env.DB.prepare(`UPDATE customers SET password_hash = ? WHERE id = ?`).bind(await hashPassword(next), me.id).run();
  await c.env.DB.prepare(`DELETE FROM customer_sessions WHERE customer_id = ?`).bind(me.id).run(); // termina outras sessões
  await createSession(c, me.id);
  return c.json({ ok: true });
});

// Eliminar conta: anonimiza os dados pessoais; encomendas mantêm-se por obrigação fiscal
auth.post("/me/delete", requireCustomer, async (c) => {
  const me = c.get("customer");
  const b = (await c.req.json().catch(() => null)) as { password?: string } | null;
  if (me.hasPassword) {
    const row = await c.env.DB.prepare(`SELECT password_hash FROM customers WHERE id = ?`).bind(me.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(String(b?.password ?? ""), row.password_hash))) return c.json({ error: "Palavra-passe incorrecta." }, 403);
  }
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE customers SET email = ?, name = NULL, phone = NULL, password_hash = NULL, google_sub = NULL, deleted_at = datetime('now') WHERE id = ?`).bind(`deleted-${me.id}@deleted.invalid`, me.id),
    c.env.DB.prepare(`DELETE FROM customer_sessions WHERE customer_id = ?`).bind(me.id),
    c.env.DB.prepare(`DELETE FROM cart_items WHERE customer_id = ?`).bind(me.id),
  ]);
  await destroySession(c);
  return c.json({ ok: true });
});
