"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Palette } from "lucide-react";
import { Modal } from "@/components/modal";
import { applyUiPalette, readUiPalette, UI_PALETTES, type UiPalette } from "@/lib/ui-palette";

// The screen's colours on this device: a small button beside «− 100% +», a choice of palettes.
export function UiPaletteControl() {
  const [palette, setPalette] = useState<UiPalette>("terracotta");
  const [open, setOpen] = useState(false);
  useEffect(() => setPalette(readUiPalette()), []);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Цвета экрана на этом устройстве"
        aria-label="Цвета экрана"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition hover:bg-surface-muted max-md:hidden"
      >
        <Palette className="h-4 w-4" strokeWidth={1.75} />
      </button>
      {open && (
        <Modal title="Цвета экрана" onClose={() => setOpen(false)}>
          <div className="grid grid-cols-2 gap-3">
            {UI_PALETTES.map((p) => (
              <button
                key={p.key}
                onClick={() => {
                  setPalette(p.key);
                  applyUiPalette(p.key);
                }}
                className={clsx(
                  "flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition",
                  palette === p.key ? "border-foreground bg-surface-muted" : "border-border bg-surface hover:bg-surface-muted",
                )}
              >
                <span className="h-7 w-7 shrink-0 rounded-full" style={{ background: p.swatch }} />
                {p.label}
                {palette === p.key && <span className="ml-auto">✓</span>}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Только на этом устройстве.</p>
        </Modal>
      )}
    </>
  );
}
