import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "../app/igra/igra.css";

// The bakery's own preview of «Игра»: the real screen on real checks, behind a staff login.
// Customers cannot reach it — their app has no such section until the game is launched.

const round = Nunito({ subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["600", "700", "800", "900"], variable: "--font-gd", display: "swap" });

export const metadata: Metadata = { title: "Игра — предпросмотр", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#fff7ea", width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover" };

export default function GamePreviewLayout({ children }: { children: React.ReactNode }) {
  return <div className={`gd ${round.variable}`}>{children}</div>;
}
