import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { aapi, errMsg, Field, mediaUrl, money, Notice, Page, Pill, upload, useLoad } from "./ui";

type Row = { id: string; slug: string; title: string; status: string; featured: boolean; visibility: string; cover: string | null; category: string | null; price: number | null };
type Detail = Record<string, any> & { images: { id: string; url: string; isCover: boolean }[]; files: { id: string; kind: string; name: string; size: number }[]; prices: Record<string, number>; catalogIds: string[] }; // eslint-disable-line @typescript-eslint/no-explicit-any

export function ProductList() {
  const [q, setQ] = useState(""); const [st, setSt] = useState(""); const [err, setErr] = useState("");
  const { data, reload, loading } = useLoad(() => aapi<{ currency: string; items: Row[] }>(`/products?q=${encodeURIComponent(q)}${st ? `&status=${st}` : ""}`), [q, st]);
  const toggle = async (id: string, patch: Record<string, unknown>) => {
    try { const d = await aapi<Detail>(`/products/${id}`); await aapi(`/products/${id}`, { method: "PUT", body: { ...d, ...patch } }); reload(); } catch (e) { setErr(errMsg(e)); }
  };
  return (
    <Page title="Produtos" actions={<Link className="a-btn" to="/admin/produtos/novo">Novo produto</Link>}>
      <div className="a-filters"><input placeholder="Pesquisar" value={q} onChange={(e) => setQ(e.target.value)} /><select value={st} onChange={(e) => setSt(e.target.value)}><option value="">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></div>
      <Notice err={err} />
      <div className="a-scroll"><table className="a-table"><thead><tr><th></th><th>Produto</th><th>Categoria</th><th>Preço</th><th>Estado</th><th>Destaque</th></tr></thead>
        <tbody>{data?.items.map((p) => (
          <tr key={p.id}><td>{p.cover && <img className="thumb" src={mediaUrl(p.cover)} alt="" />}</td>
            <td><Link to={`/admin/produtos/${p.id}`}><b>{p.title}</b></Link><br /><small className="a-muted">{p.slug} · {p.visibility === "both" ? "loja e portfólio" : p.visibility === "store" ? "loja" : "portfólio"}</small></td>
            <td>{p.category}</td><td>{p.price != null ? money(p.price, data.currency) : "—"}</td>
            <td><button className="a-link" onClick={() => toggle(p.id, { status: p.status === "active" ? "inactive" : "active" })}><Pill s={p.status} /></button></td>
            <td><input type="checkbox" checked={p.featured} onChange={(e) => toggle(p.id, { featured: e.target.checked })} aria-label="Em destaque" /></td></tr>
        ))}</tbody></table></div>
      {!loading && !data?.items.length && <p className="a-muted">Sem produtos.</p>}
    </Page>
  );
}

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const EMPTY = { slug: "", title_pt: "", title_en: "", desc_pt: "", desc_en: "", category_id: "", area_m2: "", bedrooms: "", floors: "", status: "inactive", featured: false, visibility: "store", payment_model: "full", deposit_percent: "", price: "" as number | string, price_currency: "", catalogIds: [] as string[] };

export function ProductEditor() {
  const { id } = useParams(); const isNew = id === "novo"; const nav = useNavigate();
  const lookups = useLoad(async () => ({
    cats: await aapi<{ id: string; name_pt: string }[]>("/categories"), cats2: await aapi<{ id: string; name_pt: string }[]>("/catalogs"), cur: await aapi<{ display: string; available: string[] }>("/currencies"),
  }), []);
  const { data: loaded, reload } = useLoad(() => (isNew ? Promise.resolve(null) : aapi<Detail>(`/products/${id}`)), [id]);
  const [f, setF] = useState<typeof EMPTY | null>(isNew ? EMPTY : null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState("");
  if (loaded && !f) setF({ ...EMPTY, ...Object.fromEntries(Object.entries(loaded).filter(([k]) => k in EMPTY).map(([k, v]) => [k, v ?? ""])) } as typeof EMPTY);
  if (!f || !lookups.data) return <Page title="Produto"><p className="a-muted">A carregar…</p></Page>;
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });
  const { cats, cats2, cur } = lookups.data;

  const save = async (e: FormEvent) => {
    e.preventDefault(); setMsg(""); setErr("");
    try { const r = await aapi<{ id: string }>(isNew ? "/products" : `/products/${id}`, { method: isNew ? "POST" : "PUT", body: { ...f, price_currency: f.price_currency || cur.display } }); setMsg("Guardado."); if (isNew) nav(`/admin/produtos/${r.id}`, { replace: true }); else reload(); }
    catch (e2) { setErr(errMsg(e2)); }
  };
  const run = async (label: string, fn: () => Promise<unknown>) => { setBusy(label); setErr(""); try { await fn(); reload(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(""); } };
  const onImages = (e: ChangeEvent<HTMLInputElement>) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; run("Imagens", async () => { for (const x of files) await upload(`/products/${id}/images`, x); }); };
  const onFile = (kind: string) => (e: ChangeEvent<HTMLInputElement>) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) run(kind, () => upload(`/products/${id}/files?kind=${kind}`, x)); };
  const remove = async () => { if (!confirm("Apagar este produto? Esta acção é definitiva.")) return; try { await aapi(`/products/${id}`, { method: "DELETE" }); nav("/admin/produtos"); } catch (e) { setErr(errMsg(e)); } };
  const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

  return (
    <Page title={isNew ? "Novo produto" : f.title_pt || "Produto"} actions={<Link className="a-link" to="/admin/produtos">← Produtos</Link>}>
      <form onSubmit={save} className="a-form">
        <Field label="Título (PT)"><input value={f.title_pt} required maxLength={160} onChange={(e) => setF({ ...f, title_pt: e.target.value, slug: isNew && !f.slug ? slugify(e.target.value) : f.slug })} /></Field>
        <Field label="Título (EN)"><input value={f.title_en} required maxLength={160} onChange={(e) => set("title_en", e.target.value)} /></Field>
        <Field label="Identificador (slug)" hint="Aparece no endereço: /loja/slug"><input value={f.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={(e) => set("slug", e.target.value)} /></Field>
        <Field label="Categoria"><select value={f.category_id} required onChange={(e) => set("category_id", e.target.value)}><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name_pt}</option>)}</select></Field>
        <Field label="Descrição (PT)" wide><textarea rows={3} value={f.desc_pt} onChange={(e) => set("desc_pt", e.target.value)} /></Field>
        <Field label="Descrição (EN)" wide><textarea rows={3} value={f.desc_en} onChange={(e) => set("desc_en", e.target.value)} /></Field>
        <Field label="Área (m²)"><input type="number" min={0} step="0.1" value={f.area_m2} onChange={(e) => set("area_m2", e.target.value)} /></Field>
        <Field label="Quartos"><input type="number" min={0} value={f.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} /></Field>
        <Field label="Pisos"><input type="number" min={0} value={f.floors} onChange={(e) => set("floors", e.target.value)} /></Field>
        <Field label="Estado"><select value={f.status} onChange={(e) => set("status", e.target.value)}><option value="inactive">Inactivo</option><option value="active">Activo</option></select></Field>
        <Field label="Onde aparece"><select value={f.visibility} onChange={(e) => set("visibility", e.target.value)}><option value="store">Loja</option><option value="portfolio">Portfólio</option><option value="both">Loja e portfólio</option></select></Field>
        <Field label="Modelo de pagamento"><select value={f.payment_model} onChange={(e) => set("payment_model", e.target.value)}><option value="full">Pagamento integral</option><option value="deposit">Sinal + restante</option></select></Field>
        {f.payment_model === "deposit" && <Field label="Sinal (%)"><input type="number" min={1} max={99} required value={f.deposit_percent} onChange={(e) => set("deposit_percent", e.target.value)} /></Field>}
        <Field label="Produto em destaque"><label className="chk"><input type="checkbox" checked={f.featured} onChange={(e) => set("featured", e.target.checked)} /> Mostrar em destaque</label></Field>
        <fieldset className="wide"><legend>Preço final (IVA incluído)</legend>
          <div className="a-row">
            <Field label="Valor"><input type="number" min={0} step="0.01" value={f.price} onChange={(e) => set("price", e.target.value)} /></Field>
            <Field label="Moeda em que o preço foi definido"><select value={f.price_currency || cur.display} onChange={(e) => set("price_currency", e.target.value)}>{cur.available.map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          <p className="a-muted">O site mostra o preço convertido para a moeda de exibição ({cur.display}) com o câmbio real, actualizado diariamente.</p>
        </fieldset>
        {cats2.length > 0 && <fieldset className="wide"><legend>Catálogos</legend><div className="a-row">{cats2.map((c) => <label key={c.id} className="chk"><input type="checkbox" checked={f.catalogIds.includes(c.id)} onChange={(e) => set("catalogIds", e.target.checked ? [...f.catalogIds, c.id] : f.catalogIds.filter((x) => x !== c.id))} /> {c.name_pt}</label>)}</div></fieldset>}
        <div className="wide a-actions"><button className="a-btn">Guardar</button>{!isNew && <button type="button" className="a-btn ghost" onClick={remove}>Apagar produto</button>}</div>
        <div className="wide"><Notice ok={msg} err={err} /></div>
      </form>

      {isNew ? <p className="a-muted">Guarde o produto para poder enviar imagens e ficheiros.</p> : loaded && (
        <>
          <h2>Imagens (públicas)</h2>
          <div className="a-gallery">{loaded.images.map((i) => (
            <figure key={i.id}><img src={i.url} alt="" />
              <figcaption>{i.isCover ? <b>Capa</b> : <button className="a-link" onClick={() => run("capa", () => aapi(`/products/${id}/cover`, { body: { imageId: i.id } }))}>Definir capa</button>} · <button className="a-link" onClick={() => run("del", () => aapi(`/products/${id}/images/${i.id}`, { method: "DELETE" }))}>Apagar</button></figcaption></figure>
          ))}</div>
          <label className="a-btn ghost">{busy === "Imagens" ? "A enviar…" : "Enviar imagens"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onImages} /></label>

          <h2>Ficheiros vendáveis (privados)</h2>
          <p className="a-muted">Só ficam acessíveis a quem comprou. PDF, DWG/DXF/ZIP e imagens 3D/ZIP, até 90 MB cada.</p>
          {([["pdf", "PDF (plantas e peças desenhadas)", ".pdf"], ["dwg", "DWG (ficheiros editáveis)", ".dwg,.dxf,.zip"], ["render3d", "Imagens 3D", ".jpg,.jpeg,.png,.webp,.zip"]] as const).map(([k, label, acc]) => (
            <div key={k} className="a-filebox"><h3>{label}</h3>
              <ul>{loaded.files.filter((x) => x.kind === k).map((x) => <li key={x.id}>{x.name} <small className="a-muted">{mb(x.size)}</small> <button className="a-link" onClick={() => confirm("Apagar este ficheiro?") && run("del", () => aapi(`/products/${id}/files/${x.id}`, { method: "DELETE" }))}>Apagar</button></li>)}</ul>
              <label className="a-btn ghost">{busy === k ? "A enviar…" : "Enviar ficheiro"}<input type="file" accept={acc} hidden onChange={onFile(k)} /></label></div>
          ))}
        </>
      )}
    </Page>
  );
}
