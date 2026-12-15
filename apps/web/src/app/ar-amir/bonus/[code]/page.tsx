import type { Metadata } from "next";
import { BonusLanding } from "../../_components/bonus-landing";

export const metadata: Metadata = {
  title: "5 000 ₸ бонус — Ар Амир",
  description: "Ашылуымызға орай әрбір сатып алушыға 5 000 ₸ бонус. Бонусты қалай алуға болады.",
  openGraph: { title: "5 000 ₸ бонус — Ар Амир", images: ["/site/promo/ar-amir-sign.jpg"] },
};

// ar-amir.com/bonus/<neighbour>: the page a neighbour's poster opens. An unknown
// code simply shows the page without the «you are here» part.
export default function NeighborBonusPage({ params }: { params: { code: string } }) {
  return <BonusLanding code={params.code} />;
}
