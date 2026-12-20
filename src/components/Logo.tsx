// Logótipo oficial AVALGA. Alterna sozinho com o tema do dispositivo:
// tema claro → logo-light.png (texto escuro) · tema escuro → logo-dark.png (texto branco)
type Variant = "auto" | "footer" | "white";
const ALT = "Avalga – Plano & Construção";

export function Logo({ className = "", variant = "auto" }: { className?: string; variant?: Variant }) {
  const cls = `logo ${className}`;
  // "white": fundo terracota nos dois temas · "footer": terracota no claro, escuro no tema escuro
  if (variant === "white") return <span className={cls}><img src="/img/logo-white.png" alt={ALT} width={1400} height={350} /></span>;
  return (
    <span className={cls}>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcSet="/img/logo-dark.png" />
        <img src={variant === "footer" ? "/img/logo-white.png" : "/img/logo-light.png"} alt={ALT} width={1400} height={350} />
      </picture>
    </span>
  );
}
