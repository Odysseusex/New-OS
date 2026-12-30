"use client";

import { Panel } from "./panels";
import { Pic } from "./m3/level";
import { GUESTS, guestOf, guestPic, HEARTS, type Guest } from "./m3/guests";
import type { Progress } from "./m3/progress";

// The guest of the day in the room, and the album of everybody who has been here.

export const Heart = ({ on, size = 18 }: { on: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S2.500 15.300 2.500 8.800A5.300 5.300 0 0 1 12 5.700a5.300 5.300 0 0 1 9.500 3.100C21.500 15.300 12 21 12 21z" fill={on ? "#ee3b4b" : "#ecd9b7"} />{on && <path d="M6 9.500c0-2 1.200-3.300 2.700-3.500" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".7" />}</svg>
);

/** Beside the stand: today's guest with their wish, or the shadow of tomorrow's. */
export function GuestSpot({ progress, onOpen }: { progress: Progress; onOpen: () => void }) {
  const now = guestOf(progress);
  if (now.done) {
    const next = guestOf(progress, 1).guest;
    return (
      <button className="hx-guest later" onClick={onOpen} aria-label="Гости">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={guestPic(next)} alt="" draggable={false} />
        <b>Завтра</b>
      </button>
    );
  }
  return (
    <button className="hx-guest" key={now.day} onClick={onOpen} aria-label={now.guest.name}>
      <span className="hx-wish"><Pic name={now.guest.good} size={42} /></span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={guestPic(now.guest)} alt="" draggable={false} />
    </button>
  );
}

export function Album({ progress, fresh, onClose }: { progress: Progress; /** Just served: their card is turned over. */ fresh: Guest | null; onClose: () => void }) {
  const n = GUESTS.filter((g) => progress.friends?.[g.id]).length;
  return (
    <Panel title="Гости" mark={<span className="hx-count">{n} из {GUESTS.length}</span>} onClose={onClose}>
      <div className="hx-album">
        {GUESTS.map((g) => {
          const seen = progress.friends?.[g.id] ?? 0;
          return (
            <div key={g.id} className={`${seen ? "" : "off"}${fresh === g ? " fresh" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={guestPic(g, seen > 0)} alt="" draggable={false} />
              <b>{seen ? g.name : "?"}</b>
              <span>{Array.from({ length: HEARTS }, (_, i) => <Heart key={i} on={i < seen} size={15} />)}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
