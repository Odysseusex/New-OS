"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { onServerWait } from "@/lib/server-wait";

// Shown over any screen while its data waits for the server to answer again.
export function ServerWaitNotice() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => onServerWait(setWaiting), []);
  if (!waiting) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex justify-center px-4 print:hidden">
      <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 shadow-card">
        <Loader2 className="h-5 w-5 shrink-0 animate-spin" strokeWidth={2} />
        Сервер запускается, это занимает около минуты. Данные появятся сами.
      </div>
    </div>
  );
}
