import { Montserrat } from "next/font/google";

// Type for the opening promo (the A4 poster for neighbours and the page its QR
// opens). The text is Kazakh: Manrope and Tenor Sans have no ң ұ ү қ, Montserrat
// has every Kazakh letter and the tenge sign. Forum (headings) comes from our own
// /fonts, declared in the promo stylesheets.
export const promoSans = Montserrat({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-promo",
  display: "swap",
});
