/* eslint-disable @next/next/no-img-element */
import type { ReactNode, Ref } from "react";
import type { Crate } from "./types";
import { CratePic } from "./pics";
import data from "./van.json";
import "./van.css";

// The little van from the side, the same one at the counter and on the road (pictures: tools/town-art/van.py). Everything is
// measured in pixels of its packed picture and multiplied by `scale`.
type Box = { w: number; h: number; wheels: number[][]; slots: number[][]; crate: number; sacks?: number[][]; sack?: number };
const VANS = data.van as unknown as Record<string, Box>, TRAILERS = data.trailer as unknown as Record<string, Box>;
const ROOT = "/site/app/igra/town/road", V = "?v=1";
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(n)));
export const vanBox = (places: number) => VANS[clamp(places, 3, 7)];
export const trailerBox = (n: number) => TRAILERS[clamp(n, 2, 4)];
/** How far the trailer reaches to the left of the van's own box. Its bar goes under the brass bumper. */
export const trailerLeft = (n: number) => trailerBox(n).w - 14;
/** The scale at which the van (with a trailer) is `width` wide. */
export const vanScale = (places: number, width: number, trailer = 0) => width / (vanBox(places).w + (trailer ? trailerLeft(trailer) : 0));
/** Where place `i` is inside the van's box: middle of the crate's bottom edge and the size of its picture. Places after the van's own are the trailer's. */
export function placeAt(places: number, i: number, scale: number, trailer = 0) {
  const v = vanBox(places), inVan = i < v.slots.length, b = inVan || !trailer ? v : trailerBox(trailer);
  const s = b.slots[Math.min(inVan || !trailer ? i : i - v.slots.length, b.slots.length - 1)];
  return { x: (s[0] - (b === v ? 0 : trailerLeft(trailer))) * scale, y: s[1] * scale, size: b.crate * scale };
}
/** A sack on the roof: 0 = flour, 1 = bran. */
export function sackAt(places: number, i: 0 | 1, scale: number) {
  const v = vanBox(places);
  return { x: v.sacks![i][0] * scale, y: v.sacks![i][1] * scale, size: v.sack! * scale };
}
/** Every picture of it, to be loaded before it comes into sight. */
export const vanPictures = (places: number, trailer = 0) => {
  const n = clamp(places, 3, 7), out = [`${ROOT}/van-${n}.webp${V}`, `${ROOT}/van-${n}-front.webp${V}`, `${ROOT}/wheel.webp${V}`];
  if (trailer) out.push(`${ROOT}/trailer-${clamp(trailer, 2, 4)}.webp${V}`, `${ROOT}/trailer-${clamp(trailer, 2, 4)}-front.webp${V}`);
  return out;
};

function Half({ name, box, scale, crates, from, sacks, children }: { name: string; box: Box; scale: number; crates: (Crate | null | undefined)[]; from: number; sacks?: ("flour" | "bran" | null)[]; children?: ReactNode }) {
  const size = box.crate * scale, big = (box.sack ?? 0) * scale;
  return (
    <>
      <span className="tn-van__body">
        <img src={`${ROOT}/${name}.webp${V}`} width={box.w * scale} height={box.h * scale} alt="" draggable={false} />
        {box.slots.map(([x, y], i) => (
          <span key={i} className="tn-van__place" data-place={from + i} style={{ left: x * scale - size / 2, top: y * scale - (size * 187) / 192, width: size, height: size }}>
            {crates[from + i] && <CratePic crate={crates[from + i] as Crate} size={size} />}
          </span>
        ))}
        {box.sacks?.map(([x, y], i) => (
          <span key={`s${i}`} className="tn-van__sack" data-sack={i} style={{ left: x * scale - big / 2, top: y * scale - (big * 187) / 192, width: big, height: big }}>
            {sacks?.[i] && <CratePic crate={sacks[i] as "flour"} size={big} />}
          </span>
        ))}
        {children}
        <img src={`${ROOT}/${name}-front.webp${V}`} width={box.w * scale} height={box.h * scale} alt="" draggable={false} />
      </span>
      {box.wheels.map(([x, y], i) => (
        <img
          key={i} className="tn-van__wheel" src={`${ROOT}/wheel.webp${V}`} alt="" draggable={false}
          width={data.wheel * scale} height={data.wheel * scale}
          style={{ left: (x - data.wheel / 2) * scale, top: (y - data.wheel / 2) * scale }}
        />
      ))}
    </>
  );
}

/** `crates[i]` stands on place i (null = an empty warm dent); with `trailer` the places after the van's own are in the trailer, which
 * hangs to the LEFT of this box. Who animates it: `.tn-van__body` may bob, `.tn-van__wheel` turns, `[data-place]` / `[data-sack]` are where crates land. */
export function Van({ places, scale, crates = [], sacks, trailer = 0, innerRef, className = "", children }: {
  places: number;
  scale: number;
  crates?: (Crate | null | undefined)[];
  /** What lies on the roof: flour and bran never take a place. */
  sacks?: ("flour" | "bran" | null)[];
  /** Places of the trailer: 0 = none, else 2, 3 or 4. */
  trailer?: number;
  innerRef?: Ref<HTMLDivElement>;
  className?: string;
  /** More to stand in the bed, behind its front board: the milk can, the cat. */
  children?: ReactNode;
}) {
  const n = clamp(places, 3, 7), v = vanBox(n), t = trailer ? clamp(trailer, 2, 4) : 0;
  return (
    <div className={`tn-van ${className}`} ref={innerRef} style={{ width: v.w * scale, height: v.h * scale }}>
      {t > 0 && (
        <span className="tn-van__trailer" style={{ left: -trailerLeft(t) * scale, width: trailerBox(t).w * scale, height: v.h * scale }}>
          <Half name={`trailer-${t}`} box={trailerBox(t)} scale={scale} crates={crates} from={v.slots.length} />
        </span>
      )}
      <Half name={`van-${n}`} box={v} scale={scale} crates={crates} from={0} sacks={sacks}>{children}</Half>
    </div>
  );
}
