import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Ctx, Customer, Env } from "./types";

const enc = new TextEncoder();
export const SESSION_COOKIE = "avalga_sid";
const ITER = 100_000; // máximo suportado pelo WebCrypto dos Workers

export const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
export const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
export const unb64url = (s: string) => unb64(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));

export async function sha256hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const randomToken = (bytes = 32) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");

async function pbkdf2(pw: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}
export async function hashPassword(pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(pw, salt, ITER))}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [kind, it, s, h] = stored.split("$");
  if (kind !== "pbkdf2") return false;
  const got = await pbkdf2(pw, unb64(s), Number(it)); const want = unb64(h);
  if (got.length !== want.length) return false;
  let r = 0; for (let i = 0; i < got.length; i++) r |= got[i] ^ want[i];
  return r === 0;
}

export const isProd = (c: Context<Env>) => (c.env.ENVIRONMENT ?? "production") === "production";
const isHttps = (c: Context<Env>) => new URL(c.req.url).protocol === "https:";

// Pedidos de escrita só da mesma origem (em desenvolvimento aceita localhost por causa do proxy do Vite)
export function sameOrigin(c: Context<Env>) {
  const origin = c.req.header("Origin");
  if (!origin) return true;
  const o = new URL(origin);
  if (o.host === new URL(c.req.url).host || o.host === c.req.header("Host")) return true;
  return !isProd(c) && ["localhost", "127.0.0.1"].includes(o.hostname);
}

export async function createSession(c: Context<Env>, customerId: string) {
  const token = randomToken();
  await c.env.DB.prepare(`INSERT INTO customer_sessions (id, customer_id, expires_at) VALUES (?, ?, datetime('now','+30 days'))`).bind(await sha256hex(token), customerId).run();
  setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: isHttps(c), sameSite: "Lax", path: "/", maxAge: 30 * 86400 });
}
export async function destroySession(c: Context<Env>) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare(`DELETE FROM customer_sessions WHERE id = ?`).bind(await sha256hex(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}
export async function getCustomer(c: Context<Env>): Promise<Customer | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  return c.env.DB.prepare(
    `SELECT cu.id, cu.email, cu.name, cu.phone, cu.locale, (cu.password_hash IS NOT NULL) AS hasPassword, cu.notify_publications AS notifyPublications
     FROM customer_sessions s JOIN customers cu ON cu.id = s.customer_id
     WHERE s.id = ? AND s.expires_at > datetime('now') AND cu.deleted_at IS NULL`
  ).bind(await sha256hex(token)).first<Customer>().then((r) => (r ? { ...r, hasPassword: !!r.hasPassword, notifyPublications: !!r.notifyPublications } : null));
}
export const requireCustomer: MiddlewareHandler<Env> = async (c, next) => {
  const cu = await getCustomer(c);
  if (!cu) return c.json({ error: "Inicie sessão para continuar." }, 401);
  c.set("customer", cu);
  await next();
};

export async function clientKey(c: Context<Env>, extra = "") {
  return sha256hex(`${c.req.header("CF-Connecting-IP") ?? "local"}|${extra}`);
}
export async function tooManyAttempts(c: Context<Env>, key: string) {
  const r = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM auth_attempts WHERE key = ? AND created_at > datetime('now','-15 minutes')`).bind(key).first<{ n: number }>();
  return (r?.n ?? 0) >= 10;
}
export const recordAttempt = (c: Context<Env>, key: string) => c.env.DB.prepare(`INSERT INTO auth_attempts (key) VALUES (?)`).bind(key).run();
export const clearAttempts = (c: Context<Env>, key: string) => c.env.DB.prepare(`DELETE FROM auth_attempts WHERE key = ?`).bind(key).run();
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ctxOf = (c: Context<Env>): Ctx => ({ env: c.env, origin: new URL(c.req.url).origin });
