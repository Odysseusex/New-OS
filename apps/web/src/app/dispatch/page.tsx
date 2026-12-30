"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Printer } from "lucide-react";
import { BAKER_PRINT_ROLES } from "@bakery-os/shared";
import { useAuth } from "@/lib/auth-context";
import { homeFor } from "@/lib/nav";
import { BakerDayTab } from "@/components/baker-day-tab";
import { PriceListPanel } from "@/components/price-list-panel";

// «Выдача накладных» (owner, 25.11.2026): the laptop by the door where drivers collect goods, with a
// printer. The day's bakers' notes (print, WhatsApp) and «Прайс-лист» (a point's prices on paper, 08.12.2026);
// nothing on it changes anything.
export default function DispatchPage() {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"notes" | "prices" | "forms">("notes");

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login?next=/dispatch");
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return <p className="p-8 text-center text-sm text-muted">Загрузка…</p>;
  }
  if (!BAKER_PRINT_ROLES.includes(user.role)) {
    return (
      <div className="p-8 text-center">
        <p className="mb-4 text-sm text-foreground">Этот экран — для выдачи накладных.</p>
        <Link href={homeFor(user.role)} className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-foreground">
          Вернуться в программу
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-surface-muted p-1">
          {(
            [
              ["notes", "Накладные пекарей"],
              ["prices", "Ценники"],
              ["forms", "Бланки"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={tab === key ? "rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-foreground shadow-sm" : "rounded-lg px-4 py-2 text-sm text-muted hover:text-foreground"}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted">{user.fullName}</span>
          <button type="button" onClick={logout} className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm text-foreground hover:bg-surface-muted">
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Выйти
          </button>
        </div>
      </div>
      {tab === "notes" ? <BakerDayTab printOnly /> : tab === "prices" ? <PriceListPanel /> : <PrintForms />}
    </div>
  );
}

// Ready-made paper forms kept as static pages in public/print (owner, 09.12.2026: the grease-trap rules and the
// month's cleaning log for the confectionery workshop, printed from this screen on the monoblock).
const PRINT_FORMS = [
  {
    href: "/print/grease-trap.html",
    title: "Регламент очистки жироуловителя",
    pages: "3 листа: регламент, график на 30 дней, журнал на 30 дней",
  },
  {
    href: "/print/egg-tag.html",
    title: "Ценник: Домашние яйца",
    pages: "3 ценника на листе: 1 шт — 100 ₸, 10 шт за 1 000 ₸",
  },
  {
    href: "/print/gift-certificate.html",
    title: "Табличка на кассу: подарочный сертификат",
    pages: "2 таблички на листе, на казахском и русском",
  },
];

function printForm(href: string) {
  const win = window.open(href, "_blank");
  if (!win) {
    window.alert("Браузер заблокировал окно печати — разрешите всплывающие окна для этого сайта");
    return;
  }
  win.addEventListener("load", () => setTimeout(() => win.print(), 300));
}

function PrintForms() {
  return (
    <div className="space-y-3">
      {PRINT_FORMS.map((f) => (
        <div key={f.href} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-foreground">{f.title}</p>
            <p className="text-sm text-muted">{f.pages}</p>
          </div>
          <a href={f.href} target="_blank" rel="noreferrer" className="rounded-xl border border-border px-4 py-2 text-sm text-foreground hover:bg-surface-muted">
            Открыть
          </a>
          <button type="button" onClick={() => printForm(f.href)} className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-foreground">
            <Printer className="h-4 w-4" strokeWidth={1.75} />
            Печать
          </button>
        </div>
      ))}
    </div>
  );
}
