import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./http";
import { useAuth } from "./auth";
import { useLang } from "../i18n";
import type { Product } from "./api";

export type CartItem = Pick<Product, "slug" | "title" | "kind" | "cover" | "prices" | "paymentModel" | "depositPercent">;
type Ctx = { items: CartItem[]; add: (slug: string) => Promise<void>; remove: (slug: string) => Promise<void>; reload: () => Promise<void>; toast: string | null; has: (slug: string) => boolean };
const C = createContext<Ctx>(null!);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, openAuth } = useAuth();
  const { lang } = useLang();
  const [items, setItems] = useState<CartItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const pending = useRef<string | null>(null);

  const reload = useCallback(async () => {
    if (!user) { setItems([]); return; }
    try { setItems(await api<CartItem[]>(`/cart?lang=${lang}`)); } catch { setItems([]); }
  }, [user, lang]);

  const put = useCallback(async (slug: string) => {
    await api(`/cart/${slug}`, { method: "PUT" });
    await reload();
    setToast(slug); setTimeout(() => setToast(null), 5000);
  }, [reload]);

  useEffect(() => {
    reload();
    if (user && pending.current) { const s = pending.current; pending.current = null; put(s).catch(() => {}); }
  }, [user, reload, put]);

  const add = async (slug: string) => {
    if (!user) { pending.current = slug; openAuth(); return; } // login só quando guarda no carrinho
    await put(slug);
  };
  const remove = async (slug: string) => { await api(`/cart/${slug}`, { method: "DELETE" }); await reload(); };
  return <C.Provider value={{ items, add, remove, reload, toast, has: (s) => items.some((i) => i.slug === s) }}>{children}</C.Provider>;
}
export const useCart = () => useContext(C);
