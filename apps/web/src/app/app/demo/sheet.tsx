"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** A bottom sheet: closes by the cross, a tap beside it, Escape, or a pull down by its handle. The page behind stays still. */
export function Sheet({ label, title, flush, onClose, children }: { label: string; title?: string; flush?: boolean; onClose: () => void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener("keydown", key);
    };
  }, []);
  const move = (y: number) => {
    if (from.current == null || !el.current) return;
    el.current.style.transform = `translateY(${Math.max(0, y - from.current)}px)`;
  };
  const drop = (y: number) => {
    if (from.current == null || !el.current) return;
    const pulled = y - from.current;
    from.current = null;
    el.current.style.transition = "transform 0.25s cubic-bezier(0.2, 0.9, 0.2, 1)";
    if (pulled > 90) {
      el.current.style.transform = "translateY(100%)";
      window.setTimeout(() => close.current(), 200);
    } else el.current.style.transform = "";
  };
  return (
    <>
      <div className="nx-veil" onClick={onClose} />
      <div className="nx-sheet" role="dialog" aria-modal="true" aria-label={label} ref={el}>
        <div
          className={`nx-grip${flush ? " nx-grip--over" : ""}`}
          onPointerDown={(e) => {
            from.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (el.current) {
              el.current.style.animation = "none";
              el.current.style.transition = "none";
            }
          }}
          onPointerMove={(e) => move(e.clientY)}
          onPointerUp={(e) => drop(e.clientY)}
          onPointerCancel={(e) => drop(e.clientY)}
        >
          <i />
        </div>
        <button type="button" className="nx-x" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>
        <div className={flush ? "nx-sheet__in" : "nx-sheet__in nx-sheet__in--pad"}>
          {title && <h2 className="nx-h2 nx-sheet__title">{title}</h2>}
          {children}
        </div>
      </div>
    </>
  );
}
