import type { Metadata, Viewport } from "next";
import "./demo.css";

// «Новое приложение» — a tappable DESIGN DEMO (09.12.2026) of where the customer app is going after a
// competitor shipped a showcase app: «Сегодня привезли», a catalogue, a premium level card, a floating QR.
// Nothing here reads or writes real data: no login, no API call; times, balance and history are examples.
// It sits under /app, so it takes that layout's fonts (Cormorant + Manrope).

export const metadata: Metadata = {
  title: "Ar Amir — новое приложение (демо)",
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#fbf5ec",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <div className="nx">{children}</div>;
}
