import type { Lang } from "../i18n";
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const hasBody = opts.body !== undefined;
  const r = await fetch(`/api${path}`, {
    method: opts.method ?? (hasBody ? "POST" : "GET"),
    headers: hasBody ? { "Content-Type": "application/json" } : undefined,
    body: hasBody ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError((data as { error?: string }).error ?? "Erro", r.status);
  return data as T;
}

// Mensagens do servidor estão em português; em inglês mostramos texto genérico por tipo de erro
export function friendly(e: unknown, lang: Lang): string {
  const s = e instanceof ApiError ? e.status : 0;
  if (lang === "pt") return e instanceof ApiError ? e.message : "Ocorreu um erro. Tente novamente.";
  if (s === 401) return "Incorrect email or password, or you are signed out.";
  if (s === 403) return "Incorrect password or not allowed.";
  if (s === 409) return "This action is not possible right now.";
  if (s === 422) return "Please check the data you entered.";
  if (s === 429) return "Too many attempts. Please try again in a few minutes.";
  if (s === 503) return "This service is unavailable at the moment.";
  return "Something went wrong. Please try again.";
}
