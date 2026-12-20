import { useEffect, useState } from "react";
import { aapi, errMsg, fdate, Field, Notice, Page, useLoad } from "./ui";

type S = { displayCurrency: string; vatRate: number; adminNotifyEmails: string; available: string[]; fx: { fetchedAt: string | null; live: boolean }; email: { configured: boolean; provider: string | null } };
export default function SettingsPage() {
  const { data, reload } = useLoad(() => aapi<S>("/settings"), []);
  const [cur, setCur] = useState("MZN"); const [vat, setVat] = useState("16"); const [emails, setEmails] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { if (data) { setCur(data.displayCurrency); setVat(String(data.vatRate)); setEmails(data.adminNotifyEmails); } }, [data]);
  const save = async () => { setMsg(""); setErr(""); try { await aapi("/settings", { method: "PUT", body: { displayCurrency: cur, vatRate: Number(vat), adminNotifyEmails: emails } }); setMsg("Definições guardadas. A nova moeda é aplicada de imediato no site e na administração."); reload(); } catch (e) { setErr(errMsg(e)); } };
  const refresh = async () => { setMsg(""); setErr(""); try { await aapi("/settings/fx-refresh", { body: {} }); setMsg("Taxas de câmbio actualizadas."); reload(); } catch (e) { setErr(errMsg(e)); } };
  return (
    <Page title="Definições">
      <div className="a-form">
        <Field label="Moeda de exibição" hint="É a única moeda mostrada no site e na administração (preços, encomendas, finanças e análises). Os preços definidos noutras moedas são convertidos com o câmbio real."><select value={cur} onChange={(e) => setCur(e.target.value)}>{(data?.available ?? [cur]).map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="IVA (%)" hint="Os preços já incluem IVA; esta taxa serve para calcular o IVA incluído nas encomendas e relatórios."><input type="number" min={0} max={50} step="0.1" value={vat} onChange={(e) => setVat(e.target.value)} /></Field>
        <Field label="Emails para alertas da administração" hint="Separados por vírgula (máx. 10). Recebem aviso de novas encomendas, compras finalizadas, pagamentos falhados e mensagens de contacto." wide><textarea rows={2} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="admin@o-seu-dominio.com, vendas@o-seu-dominio.com" /></Field>
      </div>
      <div className="a-actions"><button className="a-btn" onClick={save}>Guardar</button></div>
      <Notice ok={msg} err={err} />
      <h2>Câmbio</h2>
      <p>{data?.fx.fetchedAt ? <>Taxas reais actualizadas em <b>{fdate(data.fx.fetchedAt)}</b>{data.fx.live ? "" : " (desactualizadas: a verificar novamente…)"}.</> : <span className="a-err">Sem taxas reais disponíveis de momento: estão a ser usadas taxas de reserva. Tente actualizar.</span>}</p>
      <p className="a-muted">Fonte: <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">ExchangeRate-API</a>, actualizada automaticamente. M-Pesa e e-Mola cobram sempre em MZN: se a moeda de exibição for outra, o valor é convertido para MZN no pagamento.</p>
      <button className="a-btn ghost" onClick={refresh}>Actualizar taxas agora</button>
      <h2>Emails</h2>
      <p>{data?.email.configured ? <>Envio de emails activo (<b>{data.email.provider}</b>).</> : <span className="a-err">O envio de emails ainda não está configurado: os avisos aos clientes ficam em fila até configurar o fornecedor (ver docs/NOTIFICACOES.md).</span>}</p>
    </Page>
  );
}
