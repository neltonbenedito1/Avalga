// Permissões da administração (partilhadas entre o servidor e a interface)
export const PERMISSIONS = [
  { key: "products.manage", label: "Produtos (loja)" },
  { key: "catalog.manage", label: "Categorias e catálogos" },
  { key: "portfolio.manage", label: "Nossos Projectos (portfólio)" },
  { key: "articles.manage", label: "Artigos" },
  { key: "orders.view", label: "Ver encomendas" },
  { key: "orders.manage", label: "Gerir encomendas (confirmar, cancelar, reembolsar)" },
  { key: "customers.view", label: "Ver clientes" },
  { key: "analytics.view", label: "Análises" },
  { key: "finance.view", label: "Finanças" },
  { key: "site.manage", label: "Site (hero, textos, redes sociais, políticas)" },
  { key: "settings.manage", label: "Definições (moedas, IVA)" },
  { key: "team.manage", label: "Utilizadores e permissões" },
] as const;
export const PERMISSION_KEYS: string[] = PERMISSIONS.map((p) => p.key);
