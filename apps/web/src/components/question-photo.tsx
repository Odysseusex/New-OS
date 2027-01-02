"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";
import type { BakerQuestionPhotoDto } from "@bakery-os/shared";
import { AuthedImage } from "@/components/authed-image";

// The photo with its frames. The frames are drawn over the picture in shares of its size, so they stand on the
// same lines at any width and stay sharp when enlarged.
function Framed({ photo, alt }: { photo: BakerQuestionPhotoDto; alt: string }) {
  return (
    <div className="relative w-full overflow-hidden bg-surface-muted" style={{ aspectRatio: String(photo.ratio) }}>
      <AuthedImage path={photo.path} alt={alt} className="absolute inset-0 h-full w-full object-fill text-muted" />
      {photo.marks.map((m, i) => (
        <span
          key={i}
          className="pointer-events-none absolute rounded-lg border-[3px] border-red-600"
          style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%`, boxShadow: "0 0 0 2px rgba(255,255,255,.75)" }}
        >
          {m.label && (
            <span className="absolute -left-2.5 -top-4 flex h-7 min-w-[1.75rem] items-center justify-center rounded-full bg-red-600 px-1.5 text-sm font-bold text-white shadow">{m.label}</span>
          )}
        </span>
      ))}
    </div>
  );
}

const SCALES = [1, 1.8, 3];

// Full screen: fitted first, then larger and dragged about by the finger (handwriting on a phone needs it).
function Viewer({ photo, alt, onClose }: { photo: BakerQuestionPhotoDto; alt: string; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  useEffect(() => {
    const measure = () => {
      const el = box.current;
      if (el) setFit(Math.min(el.clientWidth, el.clientHeight * photo.ratio));
    };
    measure();
    window.addEventListener("resize", measure);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [photo.ratio, onClose]);
  // Enlarging keeps the same place of the picture in the middle.
  const zoom = (next: number) => {
    const el = box.current;
    if (!el) return;
    const cx = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    const cy = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    setStep(next);
    requestAnimationFrame(() => {
      el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2;
      el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2;
    });
  };
  const round = "flex h-12 w-12 items-center justify-center rounded-full bg-white text-black disabled:opacity-30";
  // On <body>: inside the page a parent's spacing would push it down.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black" role="dialog" aria-label={alt}>
      <div className="flex items-center justify-between gap-3 px-3 py-3" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <span className="min-w-0 truncate text-base text-white">{photo.caption ?? ""}</span>
        <div className="flex shrink-0 gap-2">
          <button type="button" aria-label="Уменьшить" disabled={step === 0} onClick={() => zoom(step - 1)} className={round}>
            <ZoomOut className="h-6 w-6" strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="Увеличить" disabled={step === SCALES.length - 1} onClick={() => zoom(step + 1)} className={round}>
            <ZoomIn className="h-6 w-6" strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="Закрыть" onClick={onClose} className={round}>
            <X className="h-6 w-6" strokeWidth={2} />
          </button>
        </div>
      </div>
      <div ref={box} className="flex min-h-0 flex-1 overflow-auto">
        <div className="m-auto shrink-0" style={{ width: fit * SCALES[step] || "100%" }}>
          <Framed photo={photo} alt={alt} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function QuestionPhoto({ photo, alt, className }: { photo: BakerQuestionPhotoDto; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${alt}: открыть крупно`} className={`relative block w-full overflow-hidden rounded-2xl border border-border bg-surface text-left ${className ?? ""}`}>
        <Framed photo={photo} alt={alt} />
        <span className="flex items-center justify-between gap-3 px-3 py-2 text-base">
          <span className="min-w-0 truncate font-medium text-foreground">{photo.caption ?? ""}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted">
            <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
            Крупно
          </span>
        </span>
      </button>
      {open && <Viewer photo={photo} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}
