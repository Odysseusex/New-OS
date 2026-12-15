// Neighbouring businesses that stand our opening poster. Each has its own QR
// (ar-amir.com/bonus/<code>), so the page can say «you are here» with their own
// storefront. A new neighbour = a photo in public/site/promo and one line here.
export interface Neighbor {
  /** The name as written on their sign. */
  name: string;
  photo: string;
  /** Walking distance to our door, metres. */
  meters: number;
}

export const NEIGHBORS: Record<string, Neighbor> = {
  zhaniya: { name: "Жания", photo: "/site/promo/zhaniya-front.jpg", meters: 20 },
};

export const OUR_FRONT_PHOTO = "/site/promo/ar-amir-front.jpg";

export function neighborOf(code: string | null | undefined): Neighbor | null {
  if (!code) return null;
  return NEIGHBORS[code.toLowerCase()] ?? null;
}

/** What the poster's QR holds; short on purpose — fewer squares, read from further away. */
export function promoUrl(code: string | null): string {
  return code ? `https://ar-amir.com/bonus/${code}` : "https://ar-amir.com/bonus";
}
