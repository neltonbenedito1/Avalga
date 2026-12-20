import { useEffect, useState, type ChangeEvent } from "react";
import { LEGAL } from "../data/legal";
import { aapi, errMsg, Field, Notice, Page, upload, useLoad } from "./ui";

type SiteAdmin = {
  heroes: { id: string; url: string }[]; heroMode: "rotate" | "single"; heroMain: string | null; aboutImage: string | null;
  about_pt: string; about_en: string; vision_pt: string; vision_en: string; whatsapp: string;
  social: Record<string, string>; platforms: string[]; legal: Record<string, string | null>;
};
const NAMES: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", tiktok: "TikTok", x: "X (Twitter)" };
const LK = ["privacy_pt", "privacy_en", "terms_pt", "terms_en"] as const;
const defaultLegal = (k: string) => { const [doc, l] = k.split("_") as ["privacy" | "terms", "pt" | "en"]; return LEGAL[doc][l].sections.map((s) => `## ${s.h}\n${s.p.join("\n\n")}`).join("\n\n"); };
const TABS = [["imagens", "Imagens"], ["textos", "Textos"], ["social", "Redes sociais"], ["legal", "Políticas e termos"], ["whatsapp", "WhatsApp"]] as const;

export default function SitePage() {
  const { data, reload } = useLoad(() => aapi<SiteAdmin>("/site"), []);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("imagens");
  const [c, setC] = useState({ about_pt: "", about_en: "", vision_pt: "", vision_en: "", whatsapp: "" });
  const [social, setSocial] = useState<Record<string, string>>({});
  const [legal, setLegal] = useState<Record<string, string>>({});
  const [doc, setDoc] = useState<"privacy" | "terms">("privacy");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    setC({ about_pt: data.about_pt, about_en: data.about_en, vision_pt: data.vision_pt, vision_en: data.vision_en, whatsapp: data.whatsapp });
    setSocial(data.social); setLegal(Object.fromEntries(LK.map((k) => [k, data.legal[k] ?? defaultLegal(k)])));
  }, [data]);
  const run = async (fn: () => Promise<unknown>, ok = "Guardado.") => { setMsg(""); setErr(""); setBusy(true); try { await fn(); setMsg(ok); reload(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  if (!data) return <Page title="Site"><p className="a-muted">A carregar…</p></Page>;

  const rotate = data.heroMode === "rotate";
  const main = data.heroMain ?? data.heroes[0]?.id ?? null;
  const saveHero = (mode: "rotate" | "single", mainId: string | null) => run(() => aapi("/site/hero-settings", { method: "PUT", body: { mode, main: mainId } }));
  const onHeroes = (e: ChangeEvent<HTMLInputElement>) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; run(async () => { for (const f of files) await upload("/site/heroes", f); }, "Imagens carregadas."); };
  const onAbout = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(() => upload("/site/about-image", f), "Imagem actualizada."); };
  const saveContent = () => run(() => aapi("/site/content", { method: "PUT", body: c }));
  const saveSocial = () => run(() => aapi("/site/social", { method: "PUT", body: { links: social } }), "Redes sociais guardadas. As plataformas sem link não aparecem no site.");
  const saveLegal = () => run(() => aapi("/site/legal", { method: "PUT", body: Object.fromEntries(LK.map((k) => [k, legal[k] === defaultLegal(k) ? "" : legal[k]])) }), "Texto guardado.");

  return (
    <Page title="Site">
      <div className="a-tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setMsg(""); setErr(""); }}>{l}</button>)}</div>
      <Notice ok={msg} err={err} />

      {tab === "imagens" && <>
        <h2>Hero (imagem principal do site)</h2>
        <label className="chk"><input type="checkbox" checked={rotate} disabled={busy || data.heroes.length < 2} onChange={(e) => saveHero(e.target.checked ? "rotate" : "single", main)} /> Hero rotativa: alternar entre as imagens carregadas</label>
        <p className="a-muted">{data.heroes.length < 2 ? "Carregue pelo menos 2 imagens para activar a rotação." : rotate ? "As imagens alternam automaticamente no site." : "O site mostra apenas a hero principal seleccionada."} Recomendado: 1920×1080 px, até 10 MB (máx. 10 imagens).</p>
        <div className="a-gallery">{data.heroes.map((h) => (
          <figure key={h.id}><img src={h.url} alt="" />
            <figcaption><label className="chk"><input type="radio" name="main" checked={main === h.id} disabled={busy} onChange={() => saveHero(data.heroMode, h.id)} /> Principal</label> · <button className="a-link" disabled={busy} onClick={() => confirm("Apagar esta imagem?") && run(() => aapi(`/site/heroes/${h.id}`, { method: "DELETE" }), "Imagem apagada.")}>Apagar</button></figcaption></figure>
        ))}</div>
        {!data.heroes.length && <p className="a-muted">Sem imagens carregadas: o site usa a hero original.</p>}
        <label className="a-btn ghost">{busy ? "A enviar…" : "Carregar imagens"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onHeroes} /></label>

        <h2>Imagem «Sobre Nós»</h2>
        <img className="thumb big" src={data.aboutImage ?? "/img/about.jpg"} alt="" />
        <div className="a-actions"><label className="a-btn ghost">Carregar nova imagem<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onAbout} /></label>
          {data.aboutImage && <button className="a-btn ghost" onClick={() => run(() => aapi("/site/about-image", { method: "DELETE" }), "Imagem original reposta.")}>Repor original</button>}</div>
      </>}

      {tab === "textos" && <>
        <p className="a-muted">Deixe um campo vazio para usar o texto original do site. As quebras de linha são mantidas.</p>
        <div className="a-form">
          <Field label="Sobre Nós (PT)" wide><textarea rows={5} value={c.about_pt} onChange={(e) => setC({ ...c, about_pt: e.target.value })} /></Field>
          <Field label="Sobre Nós (EN)" wide><textarea rows={5} value={c.about_en} onChange={(e) => setC({ ...c, about_en: e.target.value })} /></Field>
          <Field label="Visão (PT)" wide><textarea rows={5} value={c.vision_pt} onChange={(e) => setC({ ...c, vision_pt: e.target.value })} /></Field>
          <Field label="Visão (EN)" wide><textarea rows={5} value={c.vision_en} onChange={(e) => setC({ ...c, vision_en: e.target.value })} /></Field>
        </div>
        <button className="a-btn" disabled={busy} onClick={saveContent}>Guardar textos</button>
      </>}

      {tab === "social" && <>
        <p className="a-muted">Cole o endereço completo do perfil (https://…). As plataformas sem link não aparecem no site.</p>
        <div className="a-form">{data.platforms.map((p) => <Field key={p} label={NAMES[p] ?? p}><input type="url" placeholder="https://" value={social[p] ?? ""} onChange={(e) => setSocial({ ...social, [p]: e.target.value })} /></Field>)}</div>
        <button className="a-btn" disabled={busy} onClick={saveSocial}>Guardar redes sociais</button>
      </>}

      {tab === "legal" && <>
        <div className="a-tabs"><button className={doc === "privacy" ? "on" : ""} onClick={() => setDoc("privacy")}>Política de Privacidade</button><button className={doc === "terms" ? "on" : ""} onClick={() => setDoc("terms")}>Termos de Uso</button></div>
        <p className="a-muted">Use «## Título» para secções; parágrafos separados por linha em branco. O texto inicial é um modelo: reveja-o com um jurista antes de publicar.</p>
        <div className="a-form">
          <Field label="Português" wide><textarea rows={16} value={legal[`${doc}_pt`] ?? ""} onChange={(e) => setLegal({ ...legal, [`${doc}_pt`]: e.target.value })} /></Field>
          <Field label="English" wide><textarea rows={16} value={legal[`${doc}_en`] ?? ""} onChange={(e) => setLegal({ ...legal, [`${doc}_en`]: e.target.value })} /></Field>
        </div>
        <div className="a-actions"><button className="a-btn" disabled={busy} onClick={saveLegal}>Guardar</button>
          <button className="a-btn ghost" onClick={() => setLegal({ ...legal, [`${doc}_pt`]: defaultLegal(`${doc}_pt`), [`${doc}_en`]: defaultLegal(`${doc}_en`) })}>Repor texto original</button></div>
      </>}

      {tab === "whatsapp" && <>
        <div className="a-form"><Field label="Número de WhatsApp" hint="Formato internacional, só números, ex.: 258841234567. Usado no botão «Entrar em Contacto» e nos pedidos de informação dos projectos. Vazio = valor por defeito."><input type="tel" value={c.whatsapp} onChange={(e) => setC({ ...c, whatsapp: e.target.value })} placeholder="258841234567" /></Field></div>
        <button className="a-btn" disabled={busy} onClick={saveContent}>Guardar contacto</button>
      </>}
    </Page>
  );
}
