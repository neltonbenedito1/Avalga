import type { ReactNode } from "react";
const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const mk = (d: ReactNode) => (p: { size?: number; className?: string }) => (
  <svg {...base} width={p.size ?? 24} height={p.size ?? 24} className={p.className}>{d}</svg>
);
export const Leaf = mk(<><path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15" /><path d="M5 19c3-5 6-8 10-10" /></>);
export const Bulb = mk(<><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" /><path d="M12 0v1M4 5l1 1M20 5l-1 1M2 12h1M21 12h1" /></>);
export const Handshake = mk(<><path d="m3 11 4-4 4 1 3-1 4 3" /><path d="m3 11 5 5a2 2 0 0 0 3 0l1-1 2 2a2 2 0 0 0 3 0l4-4-3-3" /><path d="m9 13 2 2M12 11l3 3" /></>);
export const Medal = mk(<><circle cx="12" cy="9" r="5" /><path d="m9.5 13.5-1.5 7 4-2 4 2-1.5-7" /><path d="m10 9 1.5 1.5L14 8" /></>);
export const People = mk(<><circle cx="12" cy="7" r="2.5" /><circle cx="5" cy="9" r="2" /><circle cx="19" cy="9" r="2" /><path d="M7.5 19v-2a4.5 4.5 0 0 1 9 0v2M2 17v-1a3 3 0 0 1 3.5-3M22 17v-1a3 3 0 0 0-3.5-3" /></>);
export const House = mk(<><path d="M3 11 12 3l9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>);
export const Buildings = mk(<><path d="M4 21V9h8v12M12 21V4h8v17M2 21h20" /><path d="M7 12h2M7 15h2M7 18h2M15 8h2M15 11h2M15 14h2M15 17h2" /></>);
export const Helmet = mk(<><path d="M4 17a8 8 0 0 1 16 0" /><path d="M2 17h20v2H2zM10 9V5h4v4" /><path d="M7 12" /></>);
export const Plus = mk(<path d="M12 5v14M5 12h14" />);
export const ArrowRight = mk(<path d="M5 12h14M13 6l6 6-6 6" />);
export const Search = mk(<><circle cx="11" cy="11" r="6" /><path d="m20 20-4-4" /></>);
export const Menu = mk(<path d="M4 7h16M4 12h16M4 17h16" />);
export const Heart = mk(<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11Z" />);
export const WhatsApp = mk(<><path d="M3 21l1.6-4.8A9 9 0 1 1 8 19.5L3 21Z" /><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2L9 8.5Z" /></>);
export const Instagram = mk(<><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.5" /><circle cx="16.8" cy="7.2" r=".6" fill="currentColor" /></>);
export const Facebook = mk(<path d="M14 21v-8h3l.5-3.5H14V7.7c0-1 .4-1.7 1.8-1.7H18V3a24 24 0 0 0-2.7-.1C12.7 2.9 11 4.4 11 7v2.5H8V13h3v8h3Z" />);
export const Youtube = mk(<><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" /></>);
export const Linkedin = mk(<><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 10.5V16M8 7.8v.1M11.5 16v-5.5M11.5 13c0-1.5 1-2.5 2.5-2.5s2 1 2 2.5v3" /></>);
export const Cart = mk(<><path d="M3 4h2.5l2 11h10l2-8H6.5" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></>);
export const User = mk(<><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>);
export const TikTok = mk(<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.3 2.6 2 4.3 4.5 4.5" />);
export const XIcon = mk(<path d="M4 4l16 16M20 4 4 20" />);
export const Bell = mk(<><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17Z" /><path d="M10 21h4" /></>);
