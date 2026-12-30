"use client";

import { Monitor } from "lucide-react";
import { Modal } from "@/components/modal";
import { openCustomerDisplayOnScreen, type ScreenPlacement } from "@/lib/customer-display";

// Shown on every press of «Экран покупателя» when the till has two screens. The
// choice is asked each time on purpose: Windows can swap which monitor is the
// main one on its own, and a remembered choice then opened the window in the
// wrong place without a word.
export function CustomerScreenPickerModal({
  screens,
  hostIndex,
  onClose,
  onBlocked,
}: {
  screens: ScreenPlacement[];
  // Which entry the till's own window currently sits on, so the picker can
  // warn against tapping that one by mistake — the customer window belongs
  // on the OTHER screen from the one showing this dialog.
  hostIndex: number | null;
  onClose: () => void;
  onBlocked: () => void;
}) {
  return (
    <Modal title="Какой экран — для покупателя?" onClose={onClose} width="max-w-sm">
      <p className="mb-4 text-sm text-muted">
        Если окно откроется не на том мониторе, нажмите «Экран покупателя» ещё раз и выберите другой.
      </p>
      <div className="space-y-2">
        {screens.map((screen, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              const result = openCustomerDisplayOnScreen(screen);
              onClose();
              if (result.kind === "blocked") onBlocked();
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left transition hover:border-accent hover:bg-surface-muted"
          >
            <Monitor className="h-5 w-5 shrink-0 text-muted" strokeWidth={1.75} />
            <span className="flex-1">
              <span className="block text-base font-medium text-foreground">Экран {i + 1}</span>
              {i === hostIndex && (
                <span className="block text-xs text-muted">Здесь сейчас касса — скорее всего не этот</span>
              )}
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
