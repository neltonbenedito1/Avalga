import { useCallback, useEffect, useRef } from "react";

/** Visualizador de imagens em ecrã inteiro: setas, teclado (← → Esc) e deslize no telemóvel */
export function Lightbox({ images, index, alt, onIndex, onClose }: { images: string[]; index: number; alt: string; onIndex: (i: number) => void; onClose: () => void }) {
  const n = images.length;
  const go = useCallback((d: number) => onIndex((index + d + n) % n), [index, n, onIndex]);
  const x0 = useRef<number | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [go, onClose]);
  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (x0.current == null || n < 2) return; const dx = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
      <button className="lb-btn lb-close" onClick={onClose} aria-label="Fechar">✕</button>
      {n > 1 && <span className="lb-count">{index + 1} / {n}</span>}
      {n > 1 && <button className="lb-btn lb-prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Anterior">‹</button>}
      <img className="lb-img" src={images[index]} alt={alt} onClick={(e) => e.stopPropagation()} />
      {n > 1 && <button className="lb-btn lb-next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Seguinte">›</button>}
      {n > 1 && <div className="lb-thumbs" onClick={(e) => e.stopPropagation()}>{images.map((s, i) => <button key={s} className={i === index ? "on" : ""} onClick={() => onIndex(i)} aria-label={`${alt} ${i + 1}`}><img src={s} alt="" /></button>)}</div>}
    </div>
  );
}
