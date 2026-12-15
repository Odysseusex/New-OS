import type { Metadata } from "next";
import { promoSans, promoSerif } from "@/lib/promo-fonts";
import "./opening.css";

export const metadata: Metadata = { title: "Плакат к открытию — Ar Amir", robots: { index: false } };

export default function OpeningPosterLayout({ children }: { children: React.ReactNode }) {
  return <div className={`op ${promoSans.variable} ${promoSerif.variable}`}>{children}</div>;
}
