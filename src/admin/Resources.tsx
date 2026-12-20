import { useEffect, useState, type FormEvent } from "react";
import { aapi, errMsg, Field, mediaUrl, Notice, Page, Pill, upload, useLoad } from "./ui";

type F = { name: string; label: string; type: "text" | "textarea" | "number" | "select" | "bool" | "ref"; ref?: string; options?: [string, string][]; req?: boolean; hint?: string; wide?: boolean };
type Cfg = { title: string; path: string; cols: { key: string; label: string; status?: boolean }[]; fields: F[]; cover?: boolean; init: Record<string, unknown> };
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function Manager({ cfg }: { cfg: Cfg }) {
  const { data, reload } = useLoad(() => aapi<Row[]>(cfg.path), [cfg.path]);
  const [refs, setRefs] = useState<Record<string, Row[]>>({});
  useEffect(() => { cfg.fields.filter((f) => f.ref).forEach((f) => aapi<Row[]>(f.ref!).then((r) => setRefs((x) => ({ ...x, [f.ref!]: r }))).catch(() => {})); }, [cfg]);
  const [edit, setEdit] = useState<Row | null>(null); const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const set = (k: string, v: unknown) => setEdit({ ...edit!, [k]: v });
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setMsg("");
    try {
      const isNew = !edit!.id;
      const r = await aapi<{ id?: string }>(isNew ? cfg.path : `${cfg.path}/${edit!.id}`, { method: isNew ? "POST" : "PUT", body: edit });
      const id = edit!.id ?? r.id;
      if (cfg.cover && file && id) await upload(`${cfg.path}/${id}/cover`, file);
      setEdit(null); setFile(null); setMsg("Guardado."); reload();
    } catch (e2) { setErr(errMsg(e2)); }
  };
  const del = async () => { if (!confirm("Apagar este registo?")) return; try { await aapi(`${cfg.path}/${edit!.id}`, { method: "DELETE" }); setEdit(null); reload(); } catch (e) { setErr(errMsg(e)); } };
  return (
    <Page title={cfg.title} actions={<button className="a-btn" onClick={() => { setEdit({ ...cfg.init }); setErr(""); setMsg(""); }}>Novo</button>}>
      <Notice ok={msg} />
      {edit && (
        <form onSubmit={save} className="a-form a-card">
          {cfg.fields.map((f) => (
            <Field key={f.name} label={f.label} hint={f.hint} wide={f.wide || f.type === "textarea"}>
              {f.type === "textarea" ? <textarea rows={f.name.startsWith("body") ? 12 : 3} required={f.req} value={edit[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)} />
                : f.type === "ref" ? <select value={edit[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)}><option value="">—</option>{(refs[f.ref!] ?? []).map((r) => <option key={r.id} value={r.id}>{r.name_pt}</option>)}</select>
                : f.type === "select" ? <select value={edit[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)}>{f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                : f.type === "bool" ? <label className="chk"><input type="checkbox" checked={!!edit[f.name]} onChange={(e) => set(f.name, e.target.checked)} /> Sim</label>
                : <input type={f.type} required={f.req} value={edit[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)} />}
            </Field>
          ))}
          {cfg.cover && <Field label="Imagem de capa" wide>{edit.cover_key && <img className="thumb big" src={mediaUrl(edit.cover_key)} alt="" />}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>}
          <div className="wide a-actions"><button className="a-btn">Guardar</button><button type="button" className="a-btn ghost" onClick={() => setEdit(null)}>Cancelar</button>{edit.id && <button type="button" className="a-btn ghost" onClick={del}>Apagar</button>}</div>
          <div className="wide"><Notice err={err} /></div>
        </form>
      )}
      <div className="a-scroll"><table className="a-table"><thead><tr>{cfg.cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
        <tbody>{data?.map((r) => <tr key={r.id} className="click" onClick={() => { setEdit({ ...r }); setErr(""); setMsg(""); }}>{cfg.cols.map((c) => <td key={c.key}>{c.status ? <Pill s={String(r[c.key])} /> : String(r[c.key] ?? "—")}</td>)}</tr>)}</tbody></table></div>
      {data && !data.length && <p className="a-muted">Sem registos.</p>}
    </Page>
  );
}

const T = (name: string, label: string, extra: Partial<F> = {}): F => ({ name, label, type: "text", ...extra });
const STATUS_OPTS: [string, string][] = [["active", "Activo"], ["inactive", "Inactivo"]];

export function CatalogPage() {
  return (
    <>
      <Manager cfg={{ title: "Categorias", path: "/categories", init: { slug: "", name_pt: "", name_en: "", kind: "model", sort: 0 },
        cols: [{ key: "name_pt", label: "Nome" }, { key: "kind", label: "Tipo" }, { key: "slug", label: "Identificador" }],
        fields: [T("name_pt", "Nome (PT)", { req: true }), T("name_en", "Nome (EN)", { req: true }), T("slug", "Identificador (slug)", { req: true }), { name: "kind", label: "Tipo", type: "select", options: [["model", "Modelos de projectos"], ["preproject", "Pré-projectos / anteprojectos"]] }, { name: "sort", label: "Ordem", type: "number" }] }} />
      <Manager cfg={{ title: "Catálogos", path: "/catalogs", init: { slug: "", name_pt: "", name_en: "", active: true, sort: 0 },
        cols: [{ key: "name_pt", label: "Nome" }, { key: "slug", label: "Identificador" }],
        fields: [T("name_pt", "Nome (PT)", { req: true }), T("name_en", "Nome (EN)", { req: true }), T("slug", "Identificador (slug)", { req: true }), { name: "active", label: "Activo", type: "bool" }, { name: "sort", label: "Ordem", type: "number" }] }} />
    </>
  );
}
export function PortfolioPage() {
  return <Manager cfg={{ title: "Nossos Projectos (portfólio)", path: "/portfolio", cover: true, init: { slug: "", title_pt: "", title_en: "", desc_pt: "", desc_en: "", category_id: "", catalog_id: "", location: "", year: "", status: "active", sort: 0 },
    cols: [{ key: "title_pt", label: "Projecto" }, { key: "location", label: "Local" }, { key: "year", label: "Ano" }, { key: "status", label: "Estado", status: true }],
    fields: [T("title_pt", "Título (PT)", { req: true }), T("title_en", "Título (EN)", { req: true }), T("slug", "Identificador (slug)", { req: true }), { name: "category_id", label: "Categoria", type: "ref", ref: "/categories" }, { name: "catalog_id", label: "Catálogo", type: "ref", ref: "/catalogs" }, T("location", "Localização"), { name: "year", label: "Ano", type: "number" },
      { name: "status", label: "Estado", type: "select", options: STATUS_OPTS }, { name: "sort", label: "Ordem", type: "number" }, { name: "desc_pt", label: "Descrição (PT)", type: "textarea" }, { name: "desc_en", label: "Descrição (EN)", type: "textarea" }] }} />;
}
export function ArticlesPage() {
  return <Manager cfg={{ title: "Artigos", path: "/articles", cover: true, init: { slug: "", title_pt: "", title_en: "", body_pt: "", body_en: "", status: "draft" },
    cols: [{ key: "title_pt", label: "Título" }, { key: "status", label: "Estado", status: true }, { key: "published_at", label: "Publicado" }],
    fields: [T("title_pt", "Título (PT)", { req: true }), T("title_en", "Título (EN)"), T("slug", "Identificador (slug)", { req: true }), { name: "status", label: "Estado", type: "select", options: [["draft", "Rascunho"], ["active", "Publicado"]] },
      { name: "body_pt", label: "Texto (PT)", type: "textarea", req: true, hint: "Parágrafos separados por linha em branco; «## Título» para subtítulos; «- item» para listas." }, { name: "body_en", label: "Texto (EN)", type: "textarea", hint: "Se vazio, o site mostra o texto em português." }] }} />;
}
