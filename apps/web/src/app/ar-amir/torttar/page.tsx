import type { Metadata } from "next";
import { MAILING_PICTURES } from "@bakery-os/shared";
import { SITE_INFO } from "../site-info";

// The address written under a WhatsApp message sent by hand: a wa.me link cannot carry
// a picture, but WhatsApp draws this page's own one above the text by itself.
const CARD = MAILING_PICTURES[0];

export const metadata: Metadata = {
  title: `${CARD.label} — Ar Amir`,
  description: "Мерекелік дастарқаныңызға",
  robots: { index: false },
  openGraph: {
    title: CARD.label,
    description: "Ar Amir",
    // The «www» host on purpose: the bare domain answers with a redirect.
    images: [{ url: "https://www.ar-amir.com/site/promo/torttar-link.jpg", width: 1200, height: 630 }],
    locale: "kk_KZ",
    type: "website",
  },
};

export default function CakesPage() {
  return (
    <main style={{ minHeight: "100dvh", background: "#480f16", color: "#fbeedb", display: "flex", flexDirection: "column", alignItems: "center", gap: 20, paddingBottom: 40 }}>
      <img src={CARD.path} alt={CARD.label} width={1280} height={1600} style={{ width: "100%", maxWidth: 560, height: "auto", display: "block" }} />
      {SITE_INFO.locations.map((l) => (
        <p key={l.address} style={{ margin: 0, padding: "0 20px", textAlign: "center", whiteSpace: "pre-line", fontSize: 17, lineHeight: 1.5 }}>
          {l.address}
        </p>
      ))}
    </main>
  );
}
