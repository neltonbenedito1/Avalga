import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./http";
import type { Lang } from "../i18n";

export type User = { email: string; name: string | null; phone: string | null; locale: string; hasPassword: boolean; notifyPublications: boolean };
type Ctx = {
  user: User | null; loading: boolean; googleClientId: string | null; authOpen: boolean;
  openAuth: () => void; closeAuth: () => void; refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, locale: Lang, notify?: boolean) => Promise<void>;
  google: (credential: string, locale: Lang) => Promise<void>;
  logout: () => Promise<void>;
};
const C = createContext<Ctx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleClientId, setGid] = useState<string | null>(null);
  const [authOpen, setOpen] = useState(false);

  const refresh = useCallback(async () => {
    try { const r = await api<{ user: User | null; googleClientId: string | null }>("/me"); setUser(r.user); setGid(r.googleClientId); }
    catch { setUser(null); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const done = async () => { await refresh(); setOpen(false); };
  const value: Ctx = {
    user, loading, googleClientId, authOpen, refresh,
    openAuth: () => setOpen(true), closeAuth: () => setOpen(false),
    login: async (email, password) => { await api("/auth/login", { body: { email, password } }); await done(); },
    register: async (name, email, password, locale, notify) => { await api("/auth/register", { body: { name, email, password, locale, notifyPublications: !!notify } }); await done(); },
    google: async (credential, locale) => { await api("/auth/google", { body: { credential, locale } }); await done(); },
    logout: async () => { await api("/auth/logout", { method: "POST", body: {} }); setUser(null); },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
export const useAuth = () => useContext(C);
