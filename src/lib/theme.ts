import { useSyncExternalStore } from "react";

// Tema do site: claro, escuro ou «sistema» (segue o dispositivo). Guardado no navegador do utilizador.
export type ThemePref = "light" | "dark" | "system";
const KEY = "theme";
let mem: ThemePref | null = null;
const listeners = new Set<() => void>();
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

export function getPref(): ThemePref {
  if (mem) return mem;
  try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch { /* sem armazenamento */ }
  return "system";
}
const resolve = (p: ThemePref) => (p === "system" ? (media().matches ? "dark" : "light") : p);
function apply() {
  document.documentElement.setAttribute("data-theme", resolve(getPref()));
  listeners.forEach((f) => f());
}
export function setTheme(p: ThemePref) {
  mem = p;
  try { if (p === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch { /* sem armazenamento */ }
  apply();
}
if (typeof window !== "undefined") media().addEventListener?.("change", () => getPref() === "system" && apply());

const snapshot = () => `${getPref()}|${resolve(getPref())}`;
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function useTheme() {
  const [pref, resolved] = useSyncExternalStore(subscribe, snapshot, () => "system|light").split("|") as [ThemePref, "light" | "dark"];
  return { pref, resolved, setTheme };
}
