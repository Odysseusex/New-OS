import type { Metadata, Viewport } from "next";
import { Nunito, Onest } from "next/font/google";
import "../igra/igra.css";
import "./tort.css";

// «Свой торт» — the whole customer app built around one thing: a cake of your own (31.12.2026). A tappable demo: no login, no
// API call, nothing real is read or written. The idea, the numbers and what is not built: docs/GAME.md.
const sans = Onest({ subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["500", "700", "900"], variable: "--font-tt", display: "swap" });
const round = Nunito({ subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["600", "700", "800", "900"], variable: "--font-gd", display: "swap" });

export const metadata: Metadata = { title: "Ar Amir — свой торт", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#ffcf7a", width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover" };
export default function TortLayout({ children }: { children: React.ReactNode }) {
  return <div className={`tt ${sans.variable} ${round.variable}`}>{children}</div>;
}
