import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./igra.css";
import { SkyScreen } from "./town/sky-screen";

// «Своя пекарня» — a tappable DESIGN DEMO of the game idea (28.11.2026). Nothing here reads or
// writes real data: no login, no API call. It exists so the owner can feel the look on a phone
// before anything is built for real.

const round = Nunito({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["600", "700", "800", "900"],
  variable: "--font-gd",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Своя пекарня — демо",
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#fff7ea",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function IgraLayout({ children }: { children: React.ReactNode }) {
  return <div className={`gd ${round.variable}`}>{children}<SkyScreen /></div>;
}
