import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useUi } from "../ui";
import { useX } from "../uiX";
import { useAuth } from "../lib/auth";
import { useCart, type CartItem } from "../lib/cart";
import { useCurrency } from "../lib/currency";
import { formatMoney, useTitle } from "../lib/api";
import { SectionTitle } from "./Home";

export const dueNowOf = (i: CartItem, cur: string) => { const p = i.prices[cur]; return i.paymentModel === "deposit" && i.depositPercent ? Math.round((p * i.depositPercent) / 100) : p; };

export default function Cart() {
  const { lang } = useLang(); const u = useUi(); const x = useX();
  const { user, loading, openAuth } = useAuth(); const { items, remove } = useCart(); const { currency } = useCurrency();
  useTitle(x.cart);
  const missing = items.some((i) => i.prices[currency] == null);
  const total = items.reduce((s, i) => s + (i.prices[currency] ?? 0), 0);
  const due = items.reduce((s, i) => s + (i.prices[currency] != null ? dueNowOf(i, currency) : 0), 0);
  if (!loading && !user) return <section className="wrap narrow center"><SectionTitle>{x.cart}</SectionTitle><p className="body">{x.signInPrompt}</p><button className="btn" onClick={openAuth}>{x.signIn}</button></section>;
  return (
    <section className="wrap narrow">
      <SectionTitle>{x.cart}</SectionTitle>
      {!items.length ? <><p className="muted">{x.cartEmpty}</p><Link className="btn" to="/loja">{x.goShop}</Link></> : (
        <>
          <ul className="lines">
            {items.map((i) => (
              <li key={i.slug}>
                <img src={i.cover} alt="" />
                <div><Link to={`/loja/${i.slug}`}><b>{i.title}</b></Link>
                  {i.prices[currency] == null ? <p className="error">{x.missingPrice}</p> : <p className="price">{formatMoney(i.prices[currency], currency, lang)} <small>{u.vatIncl}</small></p>}
                  {i.paymentModel === "deposit" && i.depositPercent && <p className="note">{x.depositNote(i.depositPercent)}</p>}
                </div>
                <button className="linklike u" onClick={() => remove(i.slug)}>{x.remove}</button>
              </li>
            ))}
          </ul>
          <dl className="sum"><dt>{x.total} <small>({x.vatIncluded})</small></dt><dd>{formatMoney(total, currency, lang)}</dd><dt>{x.dueNow}</dt><dd><b>{formatMoney(due, currency, lang)}</b></dd></dl>
          {missing ? <button className="btn wide" disabled>{x.checkout}</button> : <Link className="btn wide" to="/checkout">{x.checkout}</Link>}
        </>
      )}
    </section>
  );
}
