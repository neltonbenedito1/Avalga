import type { Context, Hono } from "hono";
import { ctxOf } from "../lib";
import { notifyPublication } from "../notify";
import { audit, can, deleteObject, IMAGE_TYPES, storeUpload } from "./lib";
import type { Env, Staff } from "../types";

type Col = { name: string; kind: "text" | "int" | "enum" | "bool"; required?: boolean; max?: number; values?: string[]; def?: unknown };
type Opts = {
  path: string; table: string; perm: string; cols: Col[]; order: string; cover?: boolean;
  after?: (c: Context<Env>, id: string, row: Record<string, unknown>, existing: Record<string, unknown> | null) => Promise<void>;
  guardSql?: string; guardMsg?: string; hook?: (row: Record<string, unknown>, existing: Record<string, unknown> | null, staff: Staff) => void;
};
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// CRUD genérico para tabelas simples (categorias, catálogos, portfólio, artigos). Nomes de tabela/colunas são constantes do código.
export function crud(a: Hono<Env>, o: Opts) {
  const parse = (b: Record<string, unknown> | null): { row: Record<string, unknown> } | { error: string } => {
    const row: Record<string, unknown> = {};
    for (const col of o.cols) {
      const v = b?.[col.name];
      if (col.kind === "text") {
        const s = typeof v === "string" ? v.trim() : "";
        if (!s) { if (col.required) return { error: `Campo obrigatório: ${col.name}` }; row[col.name] = null; continue; }
        if (s.length > (col.max ?? 300)) return { error: `Texto demasiado longo: ${col.name}` };
        if (col.name === "slug" && !SLUG.test(s)) return { error: "O identificador (slug) só pode ter minúsculas, números e hífens." };
        row[col.name] = s;
      } else if (col.kind === "int") {
        if (v === "" || v == null) { if (col.required) return { error: `Campo obrigatório: ${col.name}` }; row[col.name] = (col.def as number | null) ?? null; continue; }
        const n = Number(v); if (!Number.isInteger(n)) return { error: `Número inválido: ${col.name}` }; row[col.name] = n;
      } else if (col.kind === "enum") {
        if (typeof v !== "string" || !col.values!.includes(v)) return { error: `Valor inválido: ${col.name}` }; row[col.name] = v;
      } else row[col.name] = v ? 1 : 0;
    }
    return { row };
  };
  const uniq = (e: unknown) => (String(e).includes("UNIQUE") ? "Já existe um registo com este identificador (slug)." : null);

  a.get(o.path, can(o.perm), async (c) => c.json((await c.env.DB.prepare(`SELECT * FROM ${o.table} ORDER BY ${o.order}`).all()).results));
  a.get(`${o.path}/:id`, can(o.perm), async (c) => {
    const r = await c.env.DB.prepare(`SELECT * FROM ${o.table} WHERE id = ?`).bind(c.req.param("id")).first();
    return r ? c.json(r) : c.json({ error: "Não encontrado." }, 404);
  });
  a.post(o.path, can(o.perm), async (c) => {
    const p = parse((await c.req.json().catch(() => null)) as Record<string, unknown> | null);
    if ("error" in p) return c.json({ error: p.error }, 422);
    o.hook?.(p.row, null, c.get("staff"));
    const id = crypto.randomUUID(), keys = Object.keys(p.row);
    try { await c.env.DB.prepare(`INSERT INTO ${o.table} (id, ${keys.join(", ")}) VALUES (?${", ?".repeat(keys.length)})`).bind(id, ...keys.map((k) => p.row[k])).run(); }
    catch (e) { return c.json({ error: uniq(e) ?? "Não foi possível guardar." }, uniq(e) ? 409 : 500); }
    await o.after?.(c, id, p.row, null);
    await audit(c, `${o.table}.create`, o.table, id);
    return c.json({ id });
  });
  a.put(`${o.path}/:id`, can(o.perm), async (c) => {
    const id = c.req.param("id");
    const existing = await c.env.DB.prepare(`SELECT * FROM ${o.table} WHERE id = ?`).bind(id).first<Record<string, unknown>>();
    if (!existing) return c.json({ error: "Não encontrado." }, 404);
    const p = parse((await c.req.json().catch(() => null)) as Record<string, unknown> | null);
    if ("error" in p) return c.json({ error: p.error }, 422);
    o.hook?.(p.row, existing, c.get("staff"));
    const keys = Object.keys(p.row);
    try { await c.env.DB.prepare(`UPDATE ${o.table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...keys.map((k) => p.row[k]), id).run(); }
    catch (e) { return c.json({ error: uniq(e) ?? "Não foi possível guardar." }, uniq(e) ? 409 : 500); }
    await o.after?.(c, id, p.row, existing);
    await audit(c, `${o.table}.update`, o.table, id);
    return c.json({ ok: true });
  });
  a.delete(`${o.path}/:id`, can(o.perm), async (c) => {
    const id = c.req.param("id");
    if (o.guardSql) { const n = await c.env.DB.prepare(o.guardSql).bind(id).first<{ n: number }>(); if ((n?.n ?? 0) > 0) return c.json({ error: o.guardMsg ?? "Em uso." }, 409); }
    const old = o.cover ? await c.env.DB.prepare(`SELECT cover_key FROM ${o.table} WHERE id = ?`).bind(id).first<{ cover_key: string | null }>() : null;
    await c.env.DB.prepare(`DELETE FROM ${o.table} WHERE id = ?`).bind(id).run();
    await deleteObject(c, old?.cover_key);
    await audit(c, `${o.table}.delete`, o.table, id);
    return c.json({ ok: true });
  });
  if (o.cover) {
    a.put(`${o.path}/:id/cover`, can(o.perm), async (c) => {
      const id = c.req.param("id");
      const old = await c.env.DB.prepare(`SELECT cover_key FROM ${o.table} WHERE id = ?`).bind(id).first<{ cover_key: string | null }>();
      if (!old) return c.json({ error: "Não encontrado." }, 404);
      const up = await storeUpload(c, `${o.table}/${id}`, IMAGE_TYPES, 10 * 1048576);
      if ("error" in up) return c.json({ error: up.error }, up.status);
      await c.env.DB.prepare(`UPDATE ${o.table} SET cover_key = ? WHERE id = ?`).bind(up.key, id).run();
      await deleteObject(c, old.cover_key);
      return c.json({ ok: true, cover: `/api/media/${up.key}` });
    });
  }
}

export function catalogRoutes(a: Hono<Env>) {
  crud(a, { path: "/categories", table: "categories", perm: "catalog.manage", order: "sort, name_pt", guardSql: `SELECT (SELECT COUNT(*) FROM products WHERE category_id = ?1) + (SELECT COUNT(*) FROM portfolio WHERE category_id = ?1) AS n`, guardMsg: "Há produtos ou projectos nesta categoria.",
    cols: [{ name: "slug", kind: "text", required: true, max: 80 }, { name: "name_pt", kind: "text", required: true, max: 120 }, { name: "name_en", kind: "text", required: true, max: 120 }, { name: "kind", kind: "enum", values: ["model", "preproject"] }, { name: "sort", kind: "int", def: 0 }] });
  crud(a, { path: "/catalogs", table: "catalogs", perm: "catalog.manage", order: "sort, name_pt", guardSql: `SELECT COUNT(*) AS n FROM portfolio WHERE catalog_id = ?`, guardMsg: "Há projectos do portfólio neste catálogo.",
    cols: [{ name: "slug", kind: "text", required: true, max: 80 }, { name: "name_pt", kind: "text", required: true, max: 120 }, { name: "name_en", kind: "text", required: true, max: 120 }, { name: "active", kind: "bool" }, { name: "sort", kind: "int", def: 0 }] });
  crud(a, { path: "/portfolio", table: "portfolio", perm: "portfolio.manage", order: "sort, title_pt", cover: true,
    cols: [{ name: "slug", kind: "text", required: true, max: 80 }, { name: "title_pt", kind: "text", required: true, max: 160 }, { name: "title_en", kind: "text", required: true, max: 160 }, { name: "desc_pt", kind: "text", max: 4000 }, { name: "desc_en", kind: "text", max: 4000 },
      { name: "category_id", kind: "text", max: 60 }, { name: "catalog_id", kind: "text", max: 60 }, { name: "location", kind: "text", max: 160 }, { name: "year", kind: "int" }, { name: "status", kind: "enum", values: ["active", "inactive"] }, { name: "sort", kind: "int", def: 0 }],
    after: async (c, id, row, existing) => { if (row.status === "active" && existing?.status !== "active") await notifyPublication(ctxOf(c), "project", id, { pt: String(row.title_pt), en: String(row.title_en) }, `/projectos/${row.slug}`); } });
  crud(a, { path: "/articles", table: "articles", perm: "articles.manage", order: "created_at DESC", cover: true,
    cols: [{ name: "slug", kind: "text", required: true, max: 120 }, { name: "title_pt", kind: "text", required: true, max: 200 }, { name: "title_en", kind: "text", max: 200 }, { name: "body_pt", kind: "text", required: true, max: 60000 }, { name: "body_en", kind: "text", max: 60000 }, { name: "status", kind: "enum", values: ["draft", "active"] }],
    after: async (c, id, row, existing) => { if (row.status === "active" && !existing?.published_at) await notifyPublication(ctxOf(c), "article", id, { pt: String(row.title_pt), en: String(row.title_en ?? row.title_pt) }, `/artigos/${row.slug}`); },
    hook: (row, existing, staff) => {
      if (!existing) row.author_id = staff.id;
      if (row.status === "active" && !existing?.published_at) row.published_at = new Date().toISOString().slice(0, 19).replace("T", " ");
    } });
}
