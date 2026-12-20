import type { Context, Hono } from "hono";
import { ctxOf } from "../lib";
import { displayCurrency, getRates, priceInDisplay } from "../fx";
import { notifyPublication } from "../notify";
import { audit, can, deleteObject, IMAGE_TYPES, storeUpload } from "./lib";
import type { Env } from "../types";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE_TYPES: Record<string, Record<string, string>> = {
  pdf: { pdf: "application/pdf" },
  dwg: { dwg: "application/acad", dxf: "application/dxf", zip: "application/zip" },
  render3d: { ...IMAGE_TYPES, zip: "application/zip" },
};
const num = (v: unknown) => (v === "" || v == null ? null : Number(v));

export function productRoutes(a: Hono<Env>) {
  const P = can("products.manage");

  // Lista: preço sempre na moeda de exibição única
  a.get("/products", P, async (c) => {
    const q = `%${(c.req.query("q") ?? "").trim()}%`, st = c.req.query("status");
    const [display, { rates }] = [await displayCurrency(c.env.DB), await getRates(c.env)];
    const { results } = await c.env.DB.prepare(
      `SELECT p.id, p.slug, p.title_pt AS title, p.status, p.featured, p.visibility, p.cover_key AS cover, cat.name_pt AS category, p.price_minor, p.price_currency
       FROM products p LEFT JOIN categories cat ON cat.id = p.category_id
       WHERE (p.title_pt LIKE ?1 OR p.slug LIKE ?1) AND (?2 IS NULL OR p.status = ?2) ORDER BY p.created_at DESC LIMIT 300`
    ).bind(q, st === "active" || st === "inactive" ? st : null).all<{ price_minor: number | null; price_currency: string; featured: number }>();
    return c.json({ currency: display, items: results.map(({ price_minor, price_currency, ...r }) => ({ ...r, featured: !!r.featured, price: priceInDisplay({ price_minor, price_currency }, display, rates) })) });
  });

  a.get("/products/:id", P, async (c) => {
    const id = c.req.param("id");
    const p = await c.env.DB.prepare(`SELECT * FROM products WHERE id = ?`).bind(id).first<Record<string, unknown> & { price_minor: number | null }>();
    if (!p) return c.json({ error: "Produto não encontrado." }, 404);
    const [imgs, files, cats] = await Promise.all([
      c.env.DB.prepare(`SELECT id, r2_key AS key FROM product_images WHERE product_id = ? ORDER BY sort`).bind(id).all(),
      c.env.DB.prepare(`SELECT id, kind, name, size_bytes AS size FROM product_files WHERE product_id = ?`).bind(id).all(),
      c.env.DB.prepare(`SELECT catalog_id AS id FROM product_catalogs WHERE product_id = ?`).bind(id).all<{ id: string }>(),
    ]);
    const url = (k: unknown) => (String(k).startsWith("/") ? String(k) : `/api/media/${k}`);
    return c.json({ ...p, featured: !!p.featured, price: p.price_minor == null ? "" : p.price_minor / 100,
      images: imgs.results.map((i) => ({ id: i.id, url: url(i.key), isCover: i.key === p.cover_key })), files: files.results, catalogIds: cats.results.map((r) => r.id) });
  });

  const save = async (c: Context<Env>, id: string, isNew: boolean) => {
    const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b) return c.json({ error: "Pedido inválido." }, 400);
    const t = (k: string, max: number, req = false) => { const s = typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : ""; return s || (req ? null : ""); };
    const slug = t("slug", 100, true), tpt = t("title_pt", 160, true), ten = t("title_en", 160, true);
    if (!slug || !SLUG.test(slug)) return c.json({ error: "Identificador (slug) inválido: use minúsculas, números e hífens." }, 422);
    if (!tpt || !ten) return c.json({ error: "Indique o título em português e em inglês." }, 422);
    const status = b.status === "active" ? "active" : "inactive";
    const visibility = ["store", "portfolio", "both"].includes(String(b.visibility)) ? String(b.visibility) : "store";
    const payment = b.payment_model === "deposit" ? "deposit" : "full";
    const dep = payment === "deposit" ? num(b.deposit_percent) : null;
    if (payment === "deposit" && (!Number.isInteger(dep) || dep! < 1 || dep! > 99)) return c.json({ error: "Indique o sinal (1 a 99 %)." }, 422);
    if (!(await c.env.DB.prepare(`SELECT 1 AS x FROM categories WHERE id = ?`).bind(String(b.category_id ?? "")).first())) return c.json({ error: "Escolha uma categoria." }, 422);
    const area = num(b.area_m2), beds = num(b.bedrooms), floors = num(b.floors);
    if ([area, beds, floors].some((n) => n != null && (!Number.isFinite(n) || n < 0))) return c.json({ error: "Valores numéricos inválidos." }, 422);

    // Preço único, na moeda indicada; o site converte para a moeda de exibição com o câmbio real
    const { rates } = await getRates(c.env), price = num(b.price), cur = String(b.price_currency ?? "").toUpperCase();
    if (price != null && (!Number.isFinite(price) || price < 0)) return c.json({ error: "Preço inválido." }, 422);
    if (price != null && !rates[cur]) return c.json({ error: "Moeda do preço inválida." }, 422);
    if (status === "active" && price == null) return c.json({ error: "Defina o preço antes de activar o produto." }, 422);
    const priceMinor = price == null ? null : Math.round(price * 100);
    const catalogIds = Array.isArray(b.catalogIds) ? (b.catalogIds as unknown[]).filter((x): x is string => typeof x === "string") : [];

    const d = c.env.DB;
    const prev = isNew ? null : await d.prepare(`SELECT status FROM products WHERE id = ?`).bind(id).first<{ status: string }>();
    const base = [slug, String(b.category_id), tpt, ten, t("desc_pt", 4000) || null, t("desc_en", 4000) || null, area, beds, floors, status, b.featured ? 1 : 0, visibility, payment, dep, priceMinor, price == null ? "MZN" : cur] as const;
    const stmts = [
      isNew
        ? d.prepare(`INSERT INTO products (slug, category_id, title_pt, title_en, desc_pt, desc_en, area_m2, bedrooms, floors, status, featured, visibility, payment_model, deposit_percent, price_minor, price_currency, id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(...base, id)
        : d.prepare(`UPDATE products SET slug=?, category_id=?, title_pt=?, title_en=?, desc_pt=?, desc_en=?, area_m2=?, bedrooms=?, floors=?, status=?, featured=?, visibility=?, payment_model=?, deposit_percent=?, price_minor=?, price_currency=?, updated_at=datetime('now') WHERE id = ?`).bind(...base, id),
      d.prepare(`DELETE FROM product_catalogs WHERE product_id = ?`).bind(id),
      ...catalogIds.map((cid) => d.prepare(`INSERT OR IGNORE INTO product_catalogs (product_id, catalog_id) SELECT ?, id FROM catalogs WHERE id = ?`).bind(id, cid)),
    ];
    try { await d.batch(stmts); } catch (e) { return c.json({ error: String(e).includes("UNIQUE") ? "Já existe um produto com este identificador (slug)." : "Não foi possível guardar." }, String(e).includes("UNIQUE") ? 409 : 500); }
    if (status === "active" && visibility !== "portfolio" && prev?.status !== "active") await notifyPublication(ctxOf(c), "product", id, { pt: tpt, en: ten }, `/loja/${slug}`);
    await audit(c, isNew ? "product.create" : "product.update", "product", id, slug);
    return c.json({ id });
  };
  a.post("/products", P, (c) => save(c, crypto.randomUUID(), true));
  a.put("/products/:id", P, async (c) => (await c.env.DB.prepare(`SELECT 1 AS x FROM products WHERE id = ?`).bind(c.req.param("id")).first()) ? save(c, c.req.param("id"), false) : c.json({ error: "Produto não encontrado." }, 404));

  a.delete("/products/:id", P, async (c) => {
    const id = c.req.param("id");
    const used = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM order_items WHERE product_id = ?`).bind(id).first<{ n: number }>();
    if ((used?.n ?? 0) > 0) return c.json({ error: "Este produto já foi encomendado. Desactive-o em vez de o apagar." }, 409);
    const { results: objs } = await c.env.DB.prepare(`SELECT r2_key AS k FROM product_images WHERE product_id = ?1 UNION SELECT r2_key FROM product_files WHERE product_id = ?1`).bind(id).all<{ k: string }>();
    await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM cart_items WHERE product_id = ?`).bind(id), c.env.DB.prepare(`DELETE FROM products WHERE id = ?`).bind(id)]);
    for (const o of objs) await deleteObject(c, o.k);
    await audit(c, "product.delete", "product", id);
    return c.json({ ok: true });
  });

  // Imagens públicas
  a.put("/products/:id/images", P, async (c) => {
    const id = c.req.param("id");
    const p = await c.env.DB.prepare(`SELECT cover_key FROM products WHERE id = ?`).bind(id).first<{ cover_key: string | null }>();
    if (!p) return c.json({ error: "Produto não encontrado." }, 404);
    const up = await storeUpload(c, `products/${id}`, IMAGE_TYPES, 10 * 1048576);
    if ("error" in up) return c.json({ error: up.error }, up.status);
    const imgId = crypto.randomUUID();
    await c.env.DB.batch([
      c.env.DB.prepare(`INSERT INTO product_images (id, product_id, r2_key, sort) VALUES (?,?,?, COALESCE((SELECT MAX(sort)+1 FROM product_images WHERE product_id = ?), 0))`).bind(imgId, id, up.key, id),
      ...(p.cover_key ? [] : [c.env.DB.prepare(`UPDATE products SET cover_key = ? WHERE id = ?`).bind(up.key, id)]),
    ]);
    return c.json({ id: imgId });
  });
  a.post("/products/:id/cover", P, async (c) => {
    const b = (await c.req.json().catch(() => null)) as { imageId?: string } | null;
    const img = await c.env.DB.prepare(`SELECT r2_key FROM product_images WHERE id = ? AND product_id = ?`).bind(String(b?.imageId ?? ""), c.req.param("id")).first<{ r2_key: string }>();
    if (!img) return c.json({ error: "Imagem não encontrada." }, 404);
    await c.env.DB.prepare(`UPDATE products SET cover_key = ? WHERE id = ?`).bind(img.r2_key, c.req.param("id")).run();
    return c.json({ ok: true });
  });
  a.delete("/products/:id/images/:imgId", P, async (c) => {
    const id = c.req.param("id");
    const img = await c.env.DB.prepare(`SELECT r2_key FROM product_images WHERE id = ? AND product_id = ?`).bind(c.req.param("imgId"), id).first<{ r2_key: string }>();
    if (!img) return c.json({ error: "Imagem não encontrada." }, 404);
    await c.env.DB.batch([
      c.env.DB.prepare(`DELETE FROM product_images WHERE id = ?`).bind(c.req.param("imgId")),
      c.env.DB.prepare(`UPDATE products SET cover_key = (SELECT r2_key FROM product_images WHERE product_id = ?1 ORDER BY sort LIMIT 1) WHERE id = ?1 AND cover_key = ?2`).bind(id, img.r2_key),
    ]);
    await deleteObject(c, img.r2_key);
    return c.json({ ok: true });
  });

  // Ficheiros vendáveis (privados em private/): PDF, DWG, imagens 3D
  a.put("/products/:id/files", P, async (c) => {
    const id = c.req.param("id"), kind = c.req.query("kind") ?? "";
    if (!FILE_TYPES[kind]) return c.json({ error: "Tipo de ficheiro inválido." }, 422);
    if (!(await c.env.DB.prepare(`SELECT 1 AS x FROM products WHERE id = ?`).bind(id).first())) return c.json({ error: "Produto não encontrado." }, 404);
    const up = await storeUpload(c, `private/products/${id}`, FILE_TYPES[kind], 90 * 1048576);
    if ("error" in up) return c.json({ error: up.error }, up.status);
    const fid = crypto.randomUUID();
    await c.env.DB.prepare(`INSERT INTO product_files (id, product_id, kind, r2_key, size_bytes, name) VALUES (?,?,?,?,?,?)`).bind(fid, id, kind, up.key, up.size, up.name).run();
    await audit(c, "product.file.add", "product", id, `${kind}:${up.name}`);
    return c.json({ id: fid });
  });
  a.delete("/products/:id/files/:fileId", P, async (c) => {
    const f = await c.env.DB.prepare(`SELECT r2_key FROM product_files WHERE id = ? AND product_id = ?`).bind(c.req.param("fileId"), c.req.param("id")).first<{ r2_key: string }>();
    if (!f) return c.json({ error: "Ficheiro não encontrado." }, 404);
    const sold = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM download_grants WHERE file_id = ?`).bind(c.req.param("fileId")).first<{ n: number }>();
    if ((sold?.n ?? 0) > 0) return c.json({ error: "Este ficheiro já foi entregue a clientes e não pode ser apagado." }, 409);
    await c.env.DB.prepare(`DELETE FROM product_files WHERE id = ?`).bind(c.req.param("fileId")).run();
    await deleteObject(c, f.r2_key);
    await audit(c, "product.file.delete", "product", c.req.param("id"));
    return c.json({ ok: true });
  });
}
