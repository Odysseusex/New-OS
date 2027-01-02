"use client";

import { frame, maskOf, spotOf, STEPS, type Place } from "./m3/places";
import "./bits.css";

/** A place of the world built up to `step` (0…STEPS); `opening` = the step being added now, before one's eyes. Everything lies in one box
 * of the picture's own proportions that covers the screen from its top, so a region is the same spot on every phone. */
export function PlaceView({ place, step, opening }: { place: Place; step: number; opening?: number }) {
  const own = frame(place, step), img = (src: string, style?: React.CSSProperties, className?: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={src + (className ?? "")} className={className} src={src} alt="" draggable={false} style={style} />
  );
  const masked = (n: number) => (n >= STEPS ? undefined : { WebkitMaskImage: maskOf(n), maskImage: maskOf(n) });
  const spot = opening ? spotOf(place, opening) : null, at = spot && { ["--at" as string]: `${spot[0]}% ${spot[1]}%` };
  return (
    <div className={`pl${spot ? " going" : ""}`} style={spot ? { ["--see" as string]: spot[1] / 100 } : undefined}>
      {img(own ?? (step >= STEPS ? place.to : place.from))}
      {!own && step > 0 && step < STEPS && img(place.to, masked(step), "over")}
      {opening && at && img(frame(place, opening) ?? place.to, { ...(own ? {} : masked(opening)), ...at }, "opening")}
      {spot && <span className="mx-sparks" style={{ left: `${spot[0]}%`, top: `${spot[1]}%` }}>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 30}deg`, animationDelay: `${(i % 4) * 0.12}s` }} />)}</span>}
    </div>
  );
}
