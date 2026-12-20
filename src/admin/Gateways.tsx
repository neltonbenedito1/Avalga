import { useEffect, useState } from "react";
import { aapi, errMsg, fdate, Field, Notice, Page, useLoad } from "./ui";

type G = { id: string; label: string; implemented: boolean; active: boolean; callback: string; ping: string; custom: string; secretSet: boolean };
type Cfg = { activeProvider: string | null; publicUrl: string; resolvedBase: string; returnUrl: string; returnDefault: string; gateways: G[]; logs: { id: number; provider: string; ok: boolean; status: number; detail: string; createdAt: string }[] };

export default function GatewaysPage() {
  const { data, reload, error } = useLoad(() => aapi<Cfg>("/payments/config"), []);
  const [pub, setPub] = useState(""); const [ret, setRet] = useState(""); const [custom, setCustom] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [copied, setCopied] = useState("");
  useEffect(() => { if (data) { setPub(data.publicUrl); setRet(data.returnUrl); setCustom(Object.fromEntries(data.gateways.map((g) => [g.id, g.custom]))); } }, [data]);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setMsg(""); setErr(""); try { await fn(); setMsg(ok); reload(); } catch (e) { setErr(errMsg(e)); } };
  const save = () => run(() => aapi("/payments/config", { method: "PUT", body: { publicUrl: pub, returnUrl: ret, callbacks: custom } }), "Guardado. Os novos pagamentos já usam estes URLs; copie o callback para o painel do gateway.");
  const secret = (gateway: string, action: string) => run(() => aapi("/payments/secret", { body: { gateway, action } }), action === "remove" ? "Segredo removido. Actualize o URL no painel do gateway." : "Segredo gerado. Actualize o URL de callback no painel do gateway.");
  const copy = async (id: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(""), 2000); } catch { setErr("Não foi possível copiar. Seleccione o texto e copie manualmente."); } };
  if (error) return <Page title="Pagamentos"><p className="a-err">{error}</p></Page>;
  if (!data) return null;
  return (
    <Page title="Pagamentos · gateways e callbacks">
      <Notice ok={msg} err={err} />
      <p>Gateway activo: <b>{data.activeProvider ?? "nenhum"}</b>{!data.activeProvider && <span className="a-muted"> — sem gateway activo, o checkout mostra «pagamentos indisponíveis» (ver docs/PAGAMENTOS.md).</span>}</p>

      <h2>URLs gerais</h2>
      <div className="a-form">
        <Field label="URL público do site" hint={`Usado para construir os callbacks. Em uso: ${data.resolvedBase}. Deve ser HTTPS e acessível pela internet.`}><input type="url" placeholder="https://www.o-seu-dominio.com" value={pub} onChange={(e) => setPub(e.target.value)} /></Field>
        <Field label="URL de retorno após o pagamento" hint={`Para onde o cliente volta depois de pagar (cartão). {order} = nº da encomenda. Por defeito: ${data.returnDefault}`}><input type="url" value={ret} onChange={(e) => setRet(e.target.value)} placeholder={data.returnDefault} /></Field>
      </div>

      <h2>Callback (webhook) de cada gateway</h2>
      <p className="a-muted">Copie o URL para o campo «callback / webhook / notification URL» do painel do gateway. Recomenda-se gerar um segredo: passa a fazer parte do URL e chamadas sem ele são recusadas.</p>
      {data.gateways.map((g) => (
        <div key={g.id} className="a-card">
          <h3 style={{ margin: 0 }}>{g.label} {g.active && <span className="a-pill active">activo</span>} {!g.implemented && <span className="a-pill">adaptador por implementar</span>}</h3>
          <Field label="URL de callback a configurar no gateway">
            <div className="a-copy"><input readOnly value={g.callback} onFocus={(e) => e.currentTarget.select()} /><button type="button" className="a-btn ghost" onClick={() => copy(g.id, g.callback)}>{copied === g.id ? "Copiado" : "Copiar"}</button></div>
          </Field>
          <div className="a-actions">
            <button className="a-btn ghost" onClick={() => secret(g.id, "generate")}>{g.secretSet ? "Regenerar segredo" : "Gerar segredo"}</button>
            {g.secretSet && <button className="a-btn ghost" onClick={() => confirm("Remover o segredo? O callback deixa de ser protegido por segredo.") && secret(g.id, "remove")}>Remover segredo</button>}
            <a className="a-link" href={g.ping} target="_blank" rel="noopener noreferrer">Testar alcance (ping)</a>
          </div>
          <Field label="URL de callback personalizado (opcional)" hint="Só se o gateway exigir outro endereço (ex.: atrás de um proxy). Se preenchido, substitui o URL acima nos novos pagamentos; o servidor continua a receber em /api/webhooks/…"><input type="url" value={custom[g.id] ?? ""} onChange={(e) => setCustom({ ...custom, [g.id]: e.target.value })} /></Field>
        </div>
      ))}
      <div className="a-actions"><button className="a-btn" onClick={save}>Guardar</button></div>

      <h2>Últimas chamadas recebidas</h2>
      <p className="a-muted">Registo dos últimos 30 callbacks (aceites e recusados), útil para validar a configuração. Guardado 30 dias.</p>
      <div className="a-scroll"><table className="a-table"><thead><tr><th>Data</th><th>Gateway</th><th>Resultado</th><th>Detalhe</th></tr></thead>
        <tbody>{data.logs.map((l) => <tr key={l.id}><td>{fdate(l.createdAt)}</td><td>{l.provider}</td><td><span className={`a-pill ${l.ok ? "succeeded" : "failed"}`}>{l.ok ? "Aceite" : "Recusado"} · {l.status}</span></td><td>{l.detail}</td></tr>)}</tbody></table></div>
      {!data.logs.length && <p className="a-muted">Ainda não foram recebidos callbacks.</p>}
    </Page>
  );
}
