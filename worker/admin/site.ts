import type { Hono } from "hono";
import { audit, can, deleteObject, IMAGE_TYPES, storeUpload } from "./lib";
import type { Env } from "../types";

export const SOCIAL_PLATFORMS = ["instagram", "facebook", "youtube", "linkedin", "tiktok", "x"] as const;
const media = (k: string | null | undefined) => (k ? (k.startsWith("/") ? k : `/api/media/${k}`) : null);
const LEGAL_KEYS = ["privacy_pt", "privacy_en", "terms_pt", "terms_en"] as const;

async function setSetting(db: D1Database, key: string, value: string) {
  if (!value) await db.prepare(`DELETE FROM settings WHERE key = ?`).bind(key).run();
  else await db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(key, value).run();
}

// Aba «Site»: hero(s), imagem «Sobre Nós», textos, redes sociais, políticas e WhatsApp
export function siteRoutes(a: Hono<Env>) {
  const S = can("site.manage");

  a.get("/site", S, async (c) => {
    const db = c.env.DB;
    const s = Object.fromEntries((await db.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>()).results.map((r) => [r.key, r.value]));
    const heroes = (await db.prepare(`SELECT id, r2_key AS k FROM site_heroes ORDER BY sort, created_at`).all<{ id: string; k: string }>()).results;
    const social = (await db.prepare(`SELECT platform, url FROM social_links`).all<{ platform: string; url: string }>()).results;
    return c.json({
      heroes: heroes.map((h) => ({ id: h.id, url: media(h.k) })), heroMode: s.hero_mode ?? "rotate", heroMain: s.hero_main ?? null, aboutImage: media(s.about_image),
      about_pt: s.about_pt ?? "", about_en: s.about_en ?? "", vision_pt: s.vision_pt ?? "", vision_en: s.vision_en ?? "", whatsapp: s.whatsapp ?? "",
      social: Object.fromEntries(social.map((x) => [x.platform, x.url])), platforms: SOCIAL_PLATFORMS,
      legal: Object.fromEntries(LEGAL_KEYS.map((k) => [k, s[`legal_${k}`] ?? null])),
    });
  });

  // Textos «Sobre Nós» e «Visão» e contacto de WhatsApp (campo vazio = volta ao texto original)
  a.put("/site/content", S, async (c) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const t = (k: string) => (typeof b?.[k] === "string" ? (b[k] as string).trim() : "");
    const texts = ["about_pt", "about_en", "vision_pt", "vision_en"] as const;
    if (texts.some((k) => t(k).length > 4000)) return c.json({ error: "Texto demasiado longo (máximo 4000 caracteres)." }, 422);
    const wa = t("whatsapp").replace(/[\s()+-]/g, "");
    if (wa && !/^\d{8,15}$/.test(wa)) return c.json({ error: "Número de WhatsApp inválido. Use o formato internacional, ex.: 258841234567." }, 422);
    for (const k of texts) await setSetting(c.env.DB, k, t(k));
    await setSetting(c.env.DB, "whatsapp", wa);
    await audit(c, "site.content", "site");
    return c.json({ ok: true });
  });

  // Redes sociais: plataformas sem link não aparecem no site
  a.put("/site/social", S, async (c) => {
    const b = (await c.req.json().catch(() => null)) as { links?: Record<string, string> } | null;
    const stmts: D1PreparedStatement[] = [];
    for (const p of SOCIAL_PLATFORMS) {
      const url = String(b?.links?.[p] ?? "").trim();
      if (!url) { stmts.push(c.env.DB.prepare(`DELETE FROM social_links WHERE platform = ?`).bind(p)); continue; }
      if (url.length > 300 || !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(url)) return c.json({ error: `Link inválido para ${p}. Use o endereço completo, começando por https://` }, 422);
      stmts.push(c.env.DB.prepare(`INSERT INTO social_links (platform, url) VALUES (?, ?) ON CONFLICT(platform) DO UPDATE SET url = excluded.url`).bind(p, url));
    }
    await c.env.DB.batch(stmts);
    await audit(c, "site.social", "site");
    return c.json({ ok: true });
  });

  // Políticas de privacidade e termos de uso (vazio = texto original do site)
  a.put("/site/legal", S, async (c) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    for (const k of LEGAL_KEYS) {
      const v = typeof b?.[k] === "string" ? (b[k] as string).trim() : "";
      if (v.length > 60000) return c.json({ error: "Texto demasiado longo." }, 422);
      await setSetting(c.env.DB, `legal_${k}`, v);
    }
    await audit(c, "site.legal", "site");
    return c.json({ ok: true });
  });

  // Heros (várias imagens) e modo: rotativa ou hero principal
  a.put("/site/heroes", S, async (c) => {
    const n = (await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM site_heroes`).first<{ n: number }>())?.n ?? 0;
    if (n >= 10) return c.json({ error: "Máximo de 10 imagens de hero." }, 409);
    const up = await storeUpload(c, "site/heroes", IMAGE_TYPES, 10 * 1048576);
    if ("error" in up) return c.json({ error: up.error }, up.status);
    const id = crypto.randomUUID();
    await c.env.DB.prepare(`INSERT INTO site_heroes (id, r2_key, sort) VALUES (?,?, COALESCE((SELECT MAX(sort)+1 FROM site_heroes), 0))`).bind(id, up.key).run();
    await audit(c, "site.hero.add", "site", id);
    return c.json({ id });
  });
  a.delete("/site/heroes/:id", S, async (c) => {
    const id = c.req.param("id");
    const h = await c.env.DB.prepare(`SELECT r2_key FROM site_heroes WHERE id = ?`).bind(id).first<{ r2_key: string }>();
    if (!h) return c.json({ error: "Imagem não encontrada." }, 404);
    await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM site_heroes WHERE id = ?`).bind(id), c.env.DB.prepare(`DELETE FROM settings WHERE key = 'hero_main' AND value = ?`).bind(id)]);
    await deleteObject(c, h.r2_key);
    await audit(c, "site.hero.delete", "site", id);
    return c.json({ ok: true });
  });
  a.put("/site/hero-settings", S, async (c) => {
    const b = (await c.req.json().catch(() => null)) as { mode?: string; main?: string | null } | null;
    if (b?.mode !== "rotate" && b?.mode !== "single") return c.json({ error: "Modo inválido." }, 422);
    if (b.main && !(await c.env.DB.prepare(`SELECT 1 AS x FROM site_heroes WHERE id = ?`).bind(b.main).first())) return c.json({ error: "Hero principal inválida." }, 422);
    await setSetting(c.env.DB, "hero_mode", b.mode);
    await setSetting(c.env.DB, "hero_main", b.main ?? "");
    await audit(c, "site.hero.settings", "site", undefined, b.mode);
    return c.json({ ok: true });
  });

  // Imagem da secção «Sobre Nós»
  a.put("/site/about-image", S, async (c) => {
    const old = (await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'about_image'`).first<{ value: string }>())?.value;
    const up = await storeUpload(c, "site/about", IMAGE_TYPES, 10 * 1048576);
    if ("error" in up) return c.json({ error: up.error }, up.status);
    await setSetting(c.env.DB, "about_image", up.key);
    await deleteObject(c, old);
    await audit(c, "site.about-image", "site");
    return c.json({ ok: true, url: media(up.key) });
  });
  a.delete("/site/about-image", S, async (c) => {
    const old = (await c.env.DB.prepare(`SELECT value FROM settings WHERE key = 'about_image'`).first<{ value: string }>())?.value;
    await setSetting(c.env.DB, "about_image", "");
    await deleteObject(c, old);
    return c.json({ ok: true });
  });
}
