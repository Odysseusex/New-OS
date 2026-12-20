"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MiniFlame } from "@/components/game/parts";
import { useFx } from "../fx";
import "./maskot.css";

// Mascot animation DEMO (18.12.2026): the owner's own mascot (drawn in ChatGPT) brought to life by code only —
// no video, no paid generation. The greeting pose is split into layers (body, two wings, tail) so the wings flap
// and the tail swishes on their own; a hand-made frame closes the eyes for a blink. The other poses are whole
// pictures that pop in, jump and get sparkles / confetti / hearts / steam drawn by code. Nothing is saved.

const SRC = "/site/app/igra/maskot";

type Scene = "hi" | "card" | "gift" | "fire" | "miss" | "tea";

const SCENES: { id: Scene; label: string; pose: string; line: string }[] = [
  { id: "hi", label: "Привет", pose: "hi", line: "Сәлем! Я тебя ждал" },
  { id: "card", label: "Новая карточка", pose: "cake", line: "Новая карточка!" },
  { id: "gift", label: "Подарок", pose: "gift", line: "Это тебе!" },
  { id: "fire", label: "Огонёк горит", pose: "whisk", line: "Огонёк горит!" },
  { id: "miss", label: "Скучает", pose: "dream", line: "Заглянешь сегодня?" },
  { id: "tea", label: "Перерыв", pose: "tea", line: "Чай с тобой — лучше" },
];

type Bit = { id: number; kind: "spark" | "conf" | "heart" | "steam" | "flame"; x: number; y: number; dx: number; dy: number; r: number; d: number; c: string; s: number };

const CONF = ["#ff9600", "#ffc800", "#ff4b2b", "#58cc02", "#1cb0f6", "#a560f0", "#ff7aa8"];

export default function MascotDemo() {
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef);
  const [scene, setScene] = useState<Scene>("hi");
  const [pose, setPose] = useState("hi");
  const [swap, setSwap] = useState<"in" | "out" | "">("in");
  const [blink, setBlink] = useState(false);
  const [jump, setJump] = useState(0);
  const [bubble, setBubble] = useState(0);
  const [bits, setBits] = useState<Bit[]>([]);
  const seq = useRef(0);
  const loop = useRef<number | null>(null);

  // Preload every picture, so a pose never flashes empty on its first show.
  useEffect(() => {
    ["body", "body-blink", "wing-l", "wing-r", "tail", ...SCENES.map((s) => s.pose)].forEach((n) => {
      const img = new Image();
      img.src = `${SRC}/${n === "hi" ? "body" : n}.webp`;
    });
  }, []);

  // Blinks: every 2.5–5 s, now and then twice.
  useEffect(() => {
    let t: number;
    const next = () => {
      t = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => setBlink(false), 130);
        if (Math.random() < 0.3) {
          window.setTimeout(() => setBlink(true), 300);
          window.setTimeout(() => setBlink(false), 430);
        }
        next();
      }, 2500 + Math.random() * 2500);
    };
    next();
    return () => window.clearTimeout(t);
  }, []);

  const burst = useCallback((kind: Bit["kind"], n: number, opts: { x?: number; y?: number; spread?: number; up?: number } = {}) => {
    const made: Bit[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.spread ?? 140) * (0.45 + Math.random() * 0.55);
      made.push({
        id: ++seq.current,
        kind,
        x: (opts.x ?? 50) + (Math.random() - 0.5) * 18,
        y: opts.y ?? 45,
        dx: Math.cos(a) * sp,
        dy: kind === "conf" || kind === "spark" ? Math.sin(a) * sp - (opts.up ?? 60) : -(opts.up ?? 120) - Math.random() * 60,
        r: (Math.random() - 0.5) * 720,
        d: 0.9 + Math.random() * 0.9,
        c: CONF[i % CONF.length],
        s: 0.7 + Math.random() * 0.7,
      });
    }
    setBits((b) => [...b, ...made]);
    const ids = new Set(made.map((m) => m.id));
    window.setTimeout(() => setBits((b) => b.filter((x) => !ids.has(x.id))), 2000);
  }, []);

  // A scene's own little show, repeated while it is on screen.
  const play = useCallback(
    (s: Scene, first: boolean) => {
      if (s === "card") {
        setJump((j) => j + 1);
        burst("spark", 18, { y: 40, spread: 170 });
        if (first) fx.win();
      } else if (s === "gift") {
        setJump((j) => j + 1);
        burst("conf", 34, { y: 35, spread: 200, up: 90 });
        if (first) fx.big();
      } else if (s === "fire") {
        burst("flame", 3, { x: 14 + Math.random() * 14, y: 84, up: 200 });
        burst("flame", 3, { x: 72 + Math.random() * 14, y: 84, up: 200 });
        if (first) fx.pop();
      } else if (s === "miss") {
        burst("heart", 3, { x: 70, y: 52, up: 120 });
      } else if (s === "tea") {
        burst("steam", 2, { x: 80, y: 58, up: 110 });
      } else if (first) {
        fx.tap();
      }
    },
    [burst, fx],
  );

  const show = useCallback(
    (s: Scene) => {
      const def = SCENES.find((x) => x.id === s)!;
      if (loop.current) window.clearInterval(loop.current);
      setScene(s);
      setBubble((b) => b + 1);
      // squash out → change the picture → pop back in
      setSwap("out");
      window.setTimeout(() => {
        setPose(def.pose);
        setSwap("in");
        play(s, true);
      }, 160);
      const every = s === "card" || s === "gift" ? 2600 : s === "fire" ? 1100 : s === "hi" ? 0 : 1500;
      if (every) loop.current = window.setInterval(() => play(s, false), every);
    },
    [play],
  );

  useEffect(() => () => { if (loop.current) window.clearInterval(loop.current); }, []);

  const poke = () => {
    setJump((j) => j + 1);
    burst("spark", 8, { y: 30, spread: 110 });
    fx.tap();
  };

  const line = SCENES.find((x) => x.id === scene)!.line;
  const rigged = pose === "hi";

  return (
    <div className="gd-app mk">
      <span className="gd-demo">демо · анимация маскота</span>
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>

      <div className="gd-scroll">
        <div className={`mk-stage mk-${scene}`}>
          <div className="mk-glow" />
          <div key={bubble} className="mk-bubble">{line}</div>

          <button type="button" className={`mk-hero swap-${swap}`} onClick={poke} aria-label="Маскот">
            <div key={jump} className={`mk-jump ${jump ? "go" : ""}`}>
              <div className={`mk-idle idle-${scene}`}>
                {rigged ? (
                  <div className="mk-rig">
                    <img className="mk-l mk-tail" src={`${SRC}/tail.webp`} alt="" draggable={false} />
                    <img className="mk-l mk-wing-l" src={`${SRC}/wing-l.webp`} alt="" draggable={false} />
                    <img className="mk-l mk-wing-r" src={`${SRC}/wing-r.webp`} alt="" draggable={false} />
                    <img className="mk-l mk-body" src={`${SRC}/body.webp`} alt="" draggable={false} />
                    <img className={`mk-l mk-body ${blink ? "" : "mk-off"}`} src={`${SRC}/body-blink.webp`} alt="" draggable={false} />
                  </div>
                ) : (
                  <img className="mk-l mk-pose" src={`${SRC}/${pose}.webp`} alt="" draggable={false} />
                )}
              </div>
            </div>
          </button>

          <div className="mk-counter" aria-hidden />

          <div className="mk-bits" aria-hidden>
            {bits.map((b) => (
              <span
                key={b.id}
                className={`mk-bit ${b.kind}`}
                style={{
                  left: `${b.x}%`,
                  top: `${b.y}%`,
                  ["--dx" as string]: `${b.dx}px`,
                  ["--dy" as string]: `${b.dy}px`,
                  ["--r" as string]: `${b.r}deg`,
                  ["--s" as string]: b.s,
                  ["--c" as string]: b.c,
                  animationDuration: `${b.d}s`,
                }}
              >
                {b.kind === "heart" ? "♥" : b.kind === "flame" ? <MiniFlame size={34} /> : null}
              </span>
            ))}
          </div>
        </div>

        <div className="mk-buttons">
          {SCENES.map((s) => (
            <button key={s.id} type="button" className={`mk-btn ${scene === s.id ? "on" : ""}`} onClick={() => show(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
