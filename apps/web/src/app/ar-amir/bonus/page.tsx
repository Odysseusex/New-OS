import type { Metadata } from "next";
import { BonusLanding } from "../_components/bonus-landing";

export const metadata: Metadata = {
  title: "5 000 ₸ бонус — Ар Амир",
  description: "Ашылуымызға орай әрбір сатып алушыға 5 000 ₸ бонус. Бонусты қалай алуға болады.",
  openGraph: { title: "5 000 ₸ бонус — Ар Амир", images: ["/site/promo/ar-amir-sign.jpg"] },
};

export default function BonusPage() {
  return <BonusLanding code={null} />;
}
