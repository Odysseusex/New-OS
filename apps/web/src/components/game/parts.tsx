"use client";

import { useEffect, useRef, useState } from "react";

// The look of «Игра» shared by the design demo (/app/igra) and the real screens: the kawaii
// pictures, the flame, the mascot and the block of one set. Styles: app/app/igra/igra.css (.gd).

/* ── drawn pastry (100 × 100 grid) ─────────────────────────────────────── */
const C = "#f2b25c", D = "#b9742c", K = "#fff0cf", T = "#e0603a", B = "#7a4630", P = "#b0456a", G = "#8bbf3f";
const cut = (d: string) => `<path d="${d}" fill="none" stroke="${D}" stroke-width="4" stroke-linecap="round"/>`;
const ART: Record<string, string> = {
  croissant: `<path d="M10 64c3-27 21-45 40-45s37 18 40 45c-8-7-17-9-23-6 2-11-6-19-17-19s-19 8-17 19c-6-3-15-1-23 6z" fill="${C}"/>${cut("M34 29l5 14M50 23v14M66 29l-5 14M20 45l11 8M80 45l-11 8")}`,
  puffBerry: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/>${cut("M28 28l14 14M72 28L58 42M28 72l14-14M72 72L58 58")}<circle cx="50" cy="50" r="13" fill="${P}"/><circle cx="46" cy="46" r="3.5" fill="#d98aa6"/>`,
  puffCheese: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/><rect x="30" y="30" width="40" height="40" rx="7" fill="${K}"/>${cut("M38 42h24M38 50h24M38 58h24")}`,
  puffApple: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/>${cut("M28 28l14 14M72 28L58 42M28 72l14-14M72 72L58 58")}<circle cx="50" cy="52" r="13" fill="${G}"/><path d="M50 40c1-5 4-7 8-8" fill="none" stroke="${B}" stroke-width="3" stroke-linecap="round"/>`,
  baguette: `<g transform="rotate(-35 50 50)"><rect x="6" y="37" width="88" height="26" rx="13" fill="${C}"/>${cut("M24 42l8 16M40 42l8 16M56 42l8 16M72 42l8 16")}</g>`,
  bread: `<path d="M14 80V50c0-18 16-30 36-30s36 12 36 30v30z" fill="${C}"/>${cut("M33 40l6 13M50 35v15M67 40l-6 13")}`,
  bun: `<path d="M12 68c0-24 17-40 38-40s38 16 38 40z" fill="${C}"/><rect x="12" y="68" width="76" height="11" rx="5.5" fill="${D}"/><ellipse cx="38" cy="46" rx="4" ry="2.5" fill="${K}"/><ellipse cx="54" cy="40" rx="4" ry="2.5" fill="${K}"/><ellipse cx="64" cy="52" rx="4" ry="2.5" fill="${K}"/>`,
  pie: `<circle cx="50" cy="50" r="36" fill="${D}"/><circle cx="50" cy="50" r="29" fill="${C}"/>${cut("M30 38l40 24M30 62l40-24M50 24v52")}`,
  muffin: `<path d="M27 54h46l-7 30H34z" fill="${T}"/><path d="M20 55c0-19 13-31 30-31s30 12 30 31z" fill="${C}"/><circle cx="40" cy="42" r="3.5" fill="${B}"/><circle cx="56" cy="36" r="3.5" fill="${B}"/><circle cx="62" cy="47" r="3.5" fill="${B}"/>`,
  cookie: `<circle cx="50" cy="50" r="35" fill="${C}"/><circle cx="38" cy="38" r="5" fill="${B}"/><circle cx="60" cy="34" r="4" fill="${B}"/><circle cx="64" cy="56" r="5.5" fill="${B}"/><circle cx="42" cy="62" r="4.5" fill="${B}"/>`,
  donut: `<circle cx="50" cy="50" r="36" fill="${C}"/><circle cx="50" cy="50" r="29" fill="#ff9ec4"/><circle cx="50" cy="50" r="11" fill="#fff7ea"/><rect x="30" y="34" width="9" height="3.5" rx="1.7" fill="#fff" transform="rotate(-30 34 36)"/><rect x="60" y="32" width="9" height="3.5" rx="1.7" fill="#ffc800" transform="rotate(40 64 34)"/><rect x="66" y="56" width="9" height="3.5" rx="1.7" fill="#1cb0f6" transform="rotate(-50 70 58)"/><rect x="28" y="60" width="9" height="3.5" rx="1.7" fill="#fff" transform="rotate(20 32 62)"/>`,
  cake: `<rect x="14" y="82" width="72" height="5" rx="2.5" fill="${D}"/><rect x="20" y="48" width="60" height="34" rx="6" fill="${K}"/><rect x="20" y="62" width="60" height="6" fill="#ff9ec4"/><path d="M20 54c0-7 4-11 10-11h40c6 0 10 4 10 11v3c-5 6-10 6-15 0-5 6-10 6-15 0-5 6-10 6-15 0-5 6-10 6-15 0z" fill="${B}"/><circle cx="50" cy="33" r="8" fill="${T}"/>`,
  gift: `<rect x="16" y="42" width="68" height="42" rx="7" fill="#ff4b2b"/><rect x="11" y="28" width="78" height="18" rx="6" fill="#ff6a4d"/><rect x="44" y="28" width="12" height="56" fill="#ffc800"/><path d="M50 28c-14-2-22-9-18-15s14-1 18 15zM50 28c14-2 22-9 18-15s-14-1-18 15z" fill="none" stroke="#ffc800" stroke-width="5" stroke-linejoin="round"/>`,
};
/** Collectible pictures (one kawaii style, drawn for the demo); anything else falls back to the simple shapes above. */
export const GAME_PICTURES = ["patyr", "village", "keremet", "baguette", "borodinsky", "pirozhok", "samsa", "vatrushka", "nut-bun", "bun", "plushka", "frambini", "banana", "napoleon", "cheesecake", "norwegian", "medovik", "croissant"] as const;
/** Pieces of «Три в ряд» that are not collection cards. */
const PICTURES = new Set<string>([...GAME_PICTURES, "berry", "pistachio"]);
export function Art({ name, size = 56 }: { name: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (PICTURES.has(name)) return <img src={`/site/app/igra/${name}.webp?v=2`} alt="" width={size} height={size} draggable={false} style={{ display: "block", objectFit: "contain" }} />;
  return <svg width={size} height={size} viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: ART[name] ?? "" }} />;
}

export function Flame({ size = 96 }: { size?: number }) {
  return (
    <svg className="gd-flame" width={size} height={size * 1.15} viewBox="0 0 100 115">
      <path className="f-out" d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff4b2b" />
      <path className="f-out" d="M50 22c6 18 24 26 24 48a24 24 0 0 1-48 0c0-10 5-17 10-23 3 7 6 11 10 11-4-12-2-24 4-36z" fill="#ff9600" />
      <path className="f-in" d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d" />
    </svg>
  );
}
export function MiniFlame({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 115">
      <path d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff9600" />
      <path d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d" />
    </svg>
  );
}

/** The mascot: the owner's bakery griffin (18.12.2026), drawn whole. `size` is its width; the height follows the pose. */
export type MascotMood = "hi" | "joy" | "worry" | "gift" | "cake";
const MASCOT_POSE: Record<MascotMood, string> = { hi: "front", worry: "front", joy: "hug", gift: "gift", cake: "cake" };
export function Mascot({ size = 120, mood = "hi" }: { size?: number; mood?: MascotMood }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`gd-mascot${mood === "joy" ? " cheer" : ""}`}
      src={`/site/app/igra/sova/${MASCOT_POSE[mood]}.webp`}
      alt=""
      width={size}
      style={{ height: "auto" }}
      draggable={false}
    />
  );
}


export interface SetBlockCard { id: string; name: string; picture: string | null; opened: boolean }

/** One set: its gift as a picture, a step per card, the cards (a locked one is a silhouette). */
export function SetBlock({ name, gift, giftPicture, cards, tone = 0, fresh = null }: { name: string; gift: string | null; giftPicture: string | null; cards: SetBlockCard[]; tone?: number; fresh?: string | null }) {
  const total = cards.length;
  const got = cards.filter((c) => c.opened).length;
  const left = total - got;
  return (
    <div className={`gd-set gd-set-t${tone % 3}${left === 0 ? " done" : left === 1 ? " almost" : ""}`}>
      <div className="gd-set-top">
        <div className="gd-set-info">
          <b>{name}</b>
          <span>{left === 0 ? "Набор собран!" : left === 1 ? "Осталась 1 карточка!" : `Собрано ${got} из ${total}`}</span>
          <div className="gd-steps">{cards.map((c, n) => <i key={c.id} className={n < got ? "on" : ""} />)}</div>
        </div>
        {gift && (
          <div className="gd-prize-tile">
            <em>{left === 0 ? "Получен" : "Подарок"}</em>
            <Art name={giftPicture ?? "gift"} size={62} />
            <strong>{gift}</strong>
            {left === 0 && <svg className="ok" width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#58cc02" /><path d="M6.500 12.500l3.500 3.500 7.500-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          </div>
        )}
      </div>
      <div className="gd-grid">
        {cards.map((c) => c.opened
          ? <div key={c.id} className={`gd-item${fresh === c.id ? " fresh" : ""}`}><Art name={c.picture ?? "gift"} size={58} />{c.name}</div>
          : (
            <div key={c.id} className="gd-item locked"><div className="shade"><Art name={c.picture ?? "gift"} size={58} /></div>{c.name}
              <svg className="lock" width="22" height="22" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="3" fill="#b9a488" /><path d="M8 10V7.500a4 4 0 0 1 8 0V10" fill="none" stroke="#b9a488" strokeWidth="2.600" strokeLinecap="round" /></svg>
            </div>
          ))}
      </div>
    </div>
  );
}

/**
 * The griffin, alive (Higgsfield clips with the green background keyed out), drawn frame by frame on ONE canvas from
 * still sprite sheets, 6 frames a row. Animated webp was given up: Safari left light outlines of earlier frames.
 * «home» flies in once, then stands breathing and flapping: the arrival's last pose is the idle loop's frame 19 and
 * the loop goes on from frame 20, so no part of the bird appears or vanishes at the hand-over. «gift» and «cake» are
 * endless loops. The sheets are kept SMALL on purpose: a sheet takes width × height × 4 bytes of memory once unpacked,
 * and a phone short of it throws them out and unpacks them again in the middle of the animation — that is a stutter.
 */
const LIVE = "/site/app/igra/sova/live/sheets";
const SHEET_COLS = 6;
const IDLE_MS = 67;
interface Clip { w: number; h: number; per: number; sheets: string[]; /** Frames of the arrival (the first sheet), 90 ms each. */ arrive: number; loop: number }
const sheet = (n: string) => `${LIVE}/${n}-s.webp?v=1`;
const CLIPS: Record<"home" | "gift" | "cake", Clip> = {
  home: { w: 336, h: 311, per: 38, sheets: ["arrive", "idle-1", "idle-2"].map(sheet), arrive: 21, loop: 76 },
  gift: { w: 400, h: 427, per: 38, sheets: ["gift-1", "gift-2"].map(sheet), arrive: 0, loop: 76 },
  cake: { w: 384, h: 369, per: 38, sheets: ["cake-1", "cake-2"].map(sheet), arrive: 0, loop: 76 },
};
const ARRIVE_STEP = 90;

/** Plays a clip on the canvas; it rests while the bird is off the screen or covered by a level. */
function playClip(canvas: HTMLCanvasElement, clip: Clip, pics: HTMLImageElement[]) {
  const ctx = canvas.getContext("2d");
  const started = performance.now();
  const fly = clip.arrive * ARRIVE_STEP;
  let shown = -1, timer = 0, raf = 0, seen = true;
  const draw = () => {
    raf = 0;
    const t = performance.now() - started;
    let pic: number, at: number, wait: number;
    if (t < fly) {
      pic = 0;
      at = Math.floor(t / ARRIVE_STEP);
      wait = (at + 1) * ARRIVE_STEP - t;
    } else {
      const k = Math.floor((t - fly) / IDLE_MS);
      at = (k % clip.loop) % clip.per;
      pic = (clip.arrive ? 1 : 0) + Math.floor((k % clip.loop) / clip.per);
      wait = (k + 1) * IDLE_MS - (t - fly);
    }
    const key = pic * 1000 + at;
    if (ctx && key !== shown) {
      shown = key;
      ctx.clearRect(0, 0, clip.w, clip.h);
      ctx.drawImage(pics[pic], (at % SHEET_COLS) * clip.w, Math.floor(at / SHEET_COLS) * clip.h, clip.w, clip.h, 0, 0, clip.w, clip.h);
    }
    // 15 frames a second need 15 wake-ups, not 60
    if (seen) timer = window.setTimeout(() => (raf = requestAnimationFrame(draw)), Math.max(0, wait - 4));
  };
  const watch = new IntersectionObserver(([e]) => {
    const now = e.isIntersecting;
    if (now && !seen) {
      seen = true;
      draw();
    } else seen = now;
  });
  watch.observe(canvas);
  draw();
  return () => {
    seen = false;
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
    watch.disconnect();
  };
}

function useClip(kind: keyof typeof CLIPS, onReady: () => void, onFail: () => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onReady, onFail });
  cb.current = { onReady, onFail };
  useEffect(() => {
    const clip = CLIPS[kind];
    let gone = false;
    let stop: (() => void) | undefined;
    const pics = clip.sheets.map((src) => Object.assign(new Image(), { decoding: "async", src }));
    Promise.all(pics.map((img) => img.decode()))
      .then(() => {
        if (gone || !canvas.current) return;
        cb.current.onReady();
        stop = playClip(canvas.current, clip, pics);
      })
      .catch(() => !gone && cb.current.onFail());
    return () => {
      gone = true;
      stop?.();
    };
  }, [kind]);
  return canvas;
}

/** A looping pose; the still picture stands in until the sheets have loaded, and stays if they do not. */
function LoopMascot({ kind, size }: { kind: "gift" | "cake"; size: number }) {
  const [ready, setReady] = useState(false);
  const canvas = useClip(kind, () => setReady(true), () => undefined);
  const { w, h } = CLIPS[kind];
  return (
    <div className={`gd-live${kind === "gift" ? " gd-live-gift" : ""}`} style={{ width: size, height: Math.round((size * h) / w) }}>
      {!ready && <Mascot size={size} mood={kind} />}
      <canvas ref={canvas} width={w} height={h} style={ready ? undefined : { display: "none" }} />
    </div>
  );
}
export const CakeMascot = ({ size }: { size: number }) => <LoopMascot kind="cake" size={size} />;

export function LiveMascot({ kind, size }: { kind: "home" | "gift"; size: number }) {
  return kind === "gift" ? <LoopMascot kind="gift" size={size} /> : <HomeMascot size={size} />;
}
function HomeMascot({ size }: { size: number }) {
  const [state, setState] = useState<"loading" | "fly" | "live" | "failed">("loading");
  const canvas = useClip("home", () => {
    setState("fly");
    // the gift and cake screens come after a purchase: their sheets are fetched (not unpacked) while the bird stands
    for (const src of [...CLIPS.cake.sheets, ...CLIPS.gift.sheets]) void fetch(src).catch(() => undefined);
  }, () => setState("failed"));
  useEffect(() => {
    if (state !== "fly") return;
    const t = setTimeout(() => setState("live"), 1700); // the CSS swoop lasts 1.6 s
    return () => clearTimeout(t);
  }, [state]);
  if (state === "failed") return <Mascot size={size} />;
  const { w, h } = CLIPS.home;
  // The clip starts with the bird already inside its frame; the swoop in from the top of the screen is CSS.
  return (
    <div
      className={`gd-live gd-live-home${state === "fly" ? " gd-live-fly" : ""}`}
      style={{ width: size, height: Math.round((size * h) / w), visibility: state === "loading" ? "hidden" : undefined }}
    >
      <canvas ref={canvas} width={w} height={h} />
    </div>
  );
}
