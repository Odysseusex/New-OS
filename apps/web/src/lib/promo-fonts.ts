import { Literata, Onest } from "next/font/google";

// Type for the opening promo (the A4 poster for neighbours and the page its QR
// opens). The text is Kazakh: Manrope, Tenor Sans and Forum-only headings fell back
// or read too thin. Both faces below carry every Kazakh letter (ә ғ қ ң ө ұ ү һ і):
// Literata (a book serif, set at 500–600 — weighty without being heavy) for the
// figures and headings, Onest (a crisp grotesque) for the text.
export const promoSans = Onest({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-promo",
  display: "swap",
});

export const promoSerif = Literata({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["500", "600"],
  variable: "--font-promo-serif",
  display: "swap",
});
