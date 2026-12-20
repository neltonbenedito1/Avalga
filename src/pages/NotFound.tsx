import { Link } from "react-router-dom";
import { useUi } from "../ui";
export default function NotFound() {
  const u = useUi();
  return <section className="wrap narrow center"><h1 className="detail-title">{u.notFound}</h1><p className="body">{u.notFoundText}</p><Link className="btn" to="/">{u.goHome}</Link></section>;
}
