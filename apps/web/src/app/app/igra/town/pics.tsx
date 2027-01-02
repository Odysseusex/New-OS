/* eslint-disable @next/next/no-img-element */
import type { Crate, Id } from "./types";

const ROOT = "/site/app/igra";

/** Our goods stand on a square, all equally large to the eye; three files: small ones are drawn crisper and have a warm edge, so that cream stays clear on white. */
const GOOD_PX = { s: 96, m: 256, l: 840 } as const;
const GOOD_V = 1;
/** The address of a finished good. `px` = how many real pixels it will take (css px × DPR). */
export const goodSrc = (id: Id, px: number = GOOD_PX.m) => `${ROOT}/town/goods/${id}-${px <= GOOD_PX.s ? "s" : px <= GOOD_PX.m * 1.15 ? "m" : "l"}.webp?v=${GOOD_V}`;
/** A finished product, drawn: 24 … 280 css px, the browser takes the file that fits its screen. */
export function GoodPic({ id, size }: { id: Id; size: number }) {
  return (
    <img
      src={goodSrc(id, size * 2)} srcSet={(Object.keys(GOOD_PX) as (keyof typeof GOOD_PX)[]).map((k) => `${goodSrc(id, GOOD_PX[k])} ${GOOD_PX[k]}w`).join(", ")}
      sizes={`${size}px`} width={size} height={size} alt="" draggable={false}
    />
  );
}
/** A crate or a sack of a supplier. All crates are equally wide (158 of 192) and stand on one line (187 of 192). `jar` = the sourdough. */
export type CrateName = Crate | "flour" | "bran" | "jar" | "basket";
export const crateSrc = (crate: CrateName) => `${ROOT}/town/crates/${crate}.webp?v=1`;
export function CratePic({ crate, size }: { crate: CrateName; size: number }) {
  return <img src={crateSrc(crate)} width={size} height={size} alt="" draggable={false} />;
}
/** One of the twelve townspeople, from the front. */
export function FacePic({ who, joy, glad, size }: { who: number; /** Chewing, eyes closed. */ joy?: boolean; /** A wide smile. */ glad?: boolean; size: number }) {
  return <img src={`${ROOT}/town/faces/${who}${joy ? "-joy" : glad ? "-glad" : ""}.webp?v=1`} width={size} height={size} alt="" draggable={false} />;
}
