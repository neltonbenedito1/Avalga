import { Fragment } from "react";
// Renderiza texto simples (parágrafos, "## títulos", "- listas") sem HTML bruto (seguro contra XSS).
export function RichText({ text }: { text: string }) {
  return (
    <div className="prose">
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split("\n");
        const nodes: JSX.Element[] = [];
        let list: string[] = [];
        const flush = () => { if (list.length) { nodes.push(<ul key={`u${nodes.length}`}>{list.map((l, j) => <li key={j}>{l}</li>)}</ul>); list = []; } };
        lines.forEach((ln) => {
          if (ln.startsWith("## ")) { flush(); nodes.push(<h2 key={`h${nodes.length}`}>{ln.slice(3)}</h2>); }
          else if (ln.startsWith("- ")) list.push(ln.slice(2));
          else if (ln.trim()) { flush(); nodes.push(<p key={`p${nodes.length}`}>{ln}</p>); }
        });
        flush();
        return <Fragment key={i}>{nodes}</Fragment>;
      })}
    </div>
  );
}
