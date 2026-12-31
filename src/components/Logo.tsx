import { useTheme } from "../lib/theme";
// Logótipo oficial AVALGA. Alterna sozinho com o tema do dispositivo:
// tema claro → logo-light.png (texto escuro) · tema escuro → logo-dark.png (texto branco)
type Variant = "auto" | "footer" | "white" | "light" | "dark";
const ALT = "Avalga – Plano & Construção";

export function Logo({ className = "", variant = "auto" }: { className?: string; variant?: Variant }) {
  const cls = `logo ${className}`;
  const { resolved } = useTheme();
  // "white": fundo terracota nos dois temas · "footer": terracota no claro, escuro no tema escuro
  if (variant === "white") return <span className={cls}><img src="/img/logo-white.png" alt={ALT} width={1400} height={350} /></span>;
  if (variant === "light" || variant === "dark") return <span className={cls}><img src={`/img/logo-${variant}.png`} alt={ALT} width={1400} height={350} /></span>;
  const src = resolved === "dark" ? "/img/logo-dark.png" : variant === "footer" ? "/img/logo-white.png" : "/img/logo-light.png";
  return <span className={cls}><img src={src} alt={ALT} width={1400} height={350} /></span>;
}
