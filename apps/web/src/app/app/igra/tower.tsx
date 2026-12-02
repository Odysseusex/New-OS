"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Fx } from "./fx";

// «Башня торта»: a moving layer is dropped on the tower; what hangs over is cut off, so the
// tower gets narrower, and a layer that misses ends the game. Drawn on one canvas with a
// time-based loop (no React work per frame). Part of the design demo: nothing is saved
// except the best score in this browser.

const LAYER = 34;
const COLORS: [string, string][] = [["#fff0cf", "#ecd3a0"], ["#8a5236", "#673a25"], ["#ff9ec4", "#ea7aa8"], ["#f2b25c", "#d68f38"]];
type Layer = { x: number; w: number; c: number };
type Piece = Layer & { y: number; vx: number; vy: number; r: number; vr: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; c: string };
type Pop = { x: number; y: number; text: string; life: number };
type Game = {
  phase: "idle" | "play" | "over";
  w: number; h: number; stack: Layer[]; cur: (Layer & { dir: number }) | null;
  pieces: Piece[]; sparks: Spark[]; pops: Pop[]; cam: number; combo: number; t: number; bump: number; shake: number;
};

/** Invented names: a picture of how the week's rating would look. */
const RIVALS = [["Алихан", 31], ["Дана", 27], ["Мирас", 24], ["Аружан", 21], ["Тимур", 18], ["Айша", 15], ["Санжар", 12]] as const;
const PRIZES = ["Торт", "Круассан", "Круассан"];

function lerpColor(a: number[], b: number[], t: number) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}
function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k);
  g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); g.closePath();
}
function drawLayer(g: CanvasRenderingContext2D, x: number, y: number, w: number, c: number) {
  const [main, shade] = COLORS[c % COLORS.length];
  rounded(g, x, y, w, LAYER - 3, 9); g.fillStyle = shade; g.fill();
  rounded(g, x, y, w, LAYER - 10, 9); g.fillStyle = main; g.fill();
  if (w > 26) { g.fillStyle = "rgba(255,255,255,0.4)"; rounded(g, x + 9, y + 5, w - 18, 4, 2); g.fill(); }
}

export function Tower({ fx, tries, best, onStart, onScore, onBuy }: {
  fx: Fx; tries: number; best: number; onStart: () => void; onScore: (score: number) => void; onBuy: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>({ phase: "idle", w: 0, h: 0, stack: [], cur: null, pieces: [], sparks: [], pops: [], cam: 0, combo: 0, t: 0, bump: 0, shake: 0 });
  const [phase, setPhase] = useState<"idle" | "play" | "over">("idle");
  const [score, setScore] = useState(0);
  const [record, setRecord] = useState(false);
  const live = useRef({ fx, best, onScore });
  live.current = { fx, best, onScore };

  const spawn = (G: Game) => {
    const top = G.stack[G.stack.length - 1];
    const dir = G.stack.length % 2 ? 1 : -1;
    G.cur = { w: top.w, c: G.stack.length, dir, x: dir > 0 ? -top.w * 0.35 : G.w - top.w * 0.65 };
  };
  const start = useCallback(() => {
    const G = game.current;
    const w0 = Math.round(G.w * 0.46);
    Object.assign(G, { phase: "play", stack: [{ x: (G.w - w0) / 2, w: w0, c: 0 }], pieces: [], sparks: [], pops: [], cam: 0, combo: 0, bump: 0, shake: 0 });
    spawn(G);
    setScore(0); setRecord(false); setPhase("play");
    live.current.fx.tap();
    onStart();
  }, [onStart]);

  const drop = useCallback(() => {
    const G = game.current, c = G.cur;
    if (G.phase !== "play" || !c) return;
    const top = G.stack[G.stack.length - 1];
    const y = G.h - 70 - G.stack.length * LAYER;
    const left = Math.max(c.x, top.x), right = Math.min(c.x + c.w, top.x + top.w), over = right - left;
    const n = G.stack.length;
    if (over <= 4) {
      G.pieces.push({ x: c.x, w: c.w, c: c.c, y, vx: c.dir * 90, vy: 0, r: 0, vr: c.dir * 2.4 });
      G.cur = null; G.phase = "over"; G.shake = 0.35;
      live.current.fx.fail();
      const isRecord = n - 1 > live.current.best;
      live.current.onScore(n - 1);
      setTimeout(() => { setRecord(isRecord); setPhase("over"); if (isRecord && n - 1 > 0) live.current.fx.big(); }, 750);
      return;
    }
    if (Math.abs(c.x - top.x) <= Math.max(4, G.w * 0.012)) {
      G.combo++;
      const w = G.combo >= 3 ? Math.min(Math.round(G.w * 0.46), top.w + 8) : top.w;
      G.stack.push({ x: top.x - (w - top.w) / 2, w, c: c.c });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, v = 90 + Math.random() * 130;
        G.sparks.push({ x: top.x + top.w / 2 + Math.cos(a) * top.w * 0.4, y: y + LAYER / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7, c: i % 2 ? "#ffe14d" : "#ffffff" });
      }
      G.pops.push({ x: G.w / 2, y: y - 14, text: G.combo > 1 ? `Идеально ×${G.combo}` : "Идеально!", life: 1 });
      live.current.fx.hit(G.combo);
    } else {
      G.combo = 0;
      G.stack.push({ x: left, w: over, c: c.c });
      const cutLeft = c.x < top.x;
      G.pieces.push({ x: cutLeft ? c.x : right, w: c.w - over, c: c.c, y, vx: cutLeft ? -70 : 70, vy: 0, r: 0, vr: cutLeft ? -3 : 3 });
      live.current.fx.hit(0);
    }
    G.bump = 1;
    setScore(n);
    spawn(G);
  }, []);

  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    const G = game.current;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      G.w = cv.clientWidth; G.h = cv.clientHeight;
      cv.width = Math.round(G.w * dpr); cv.height = Math.round(G.h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (G.phase === "idle") { const w0 = Math.round(G.w * 0.46); G.stack = [{ x: (G.w - w0) / 2, w: w0, c: 0 }]; }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    const font = getComputedStyle(cv).fontFamily;
    const stars = Array.from({ length: 26 }, (_, i) => [((i * 97) % 100) / 100, ((i * 53) % 100) / 100, 1 + (i % 3) * 0.6]);
    let raf = 0, last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.034);
      last = now;
      G.t += dt;
      const n = G.stack.length;
      // The layer speeds up with every floor; from the 12th it also changes pace, so timing cannot be learned by heart.
      if (G.phase === "play" && G.cur) {
        const c = G.cur;
        const speed = Math.min(170 + n * 13, 560) * (G.w / 360) * (n >= 12 ? 1 + 0.22 * Math.sin(G.t * 2.7) : 1);
        c.x += c.dir * speed * dt;
        const lo = -c.w * 0.35, hi = G.w - c.w * 0.65;
        if (c.x < lo) { c.x = lo; c.dir = 1; } else if (c.x > hi) { c.x = hi; c.dir = -1; }
      }
      for (const p of G.pieces) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; }
      G.pieces = G.pieces.filter((p) => p.y < G.h + 400);
      for (const s of G.sparks) { s.vy += 500 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
      G.sparks = G.sparks.filter((s) => s.life > 0);
      for (const p of G.pops) { p.y -= 40 * dt; p.life -= dt; }
      G.pops = G.pops.filter((p) => p.life > 0);
      G.cam += (Math.max(0, (n - 5) * LAYER) - G.cam) * Math.min(1, dt * 6);
      G.bump = Math.max(0, G.bump - dt * 6);
      G.shake = Math.max(0, G.shake - dt);

      // sky: day → evening → night as the tower grows
      const k = Math.min(1, (n - 1) / 30);
      const sky = g.createLinearGradient(0, 0, 0, G.h);
      sky.addColorStop(0, lerpColor([150, 220, 255], [38, 30, 96], k));
      sky.addColorStop(1, lerpColor([255, 247, 234], [255, 170, 120], k));
      g.fillStyle = sky; g.fillRect(0, 0, G.w, G.h);
      if (k > 0.35) {
        g.fillStyle = `rgba(255,255,255,${(k - 0.35) * 1.3})`;
        for (const [sx, sy, r] of stars) { g.beginPath(); g.arc(sx * G.w, ((sy * G.h * 0.8 + G.cam * 0.15) % (G.h * 0.8)), r, 0, 7); g.fill(); }
      }

      if (k < 0.7) {
        g.fillStyle = `rgba(255,255,255,${0.75 * (1 - k / 0.7)})`;
        for (let i = 0; i < 3; i++) {
          const cx = ((G.t * (9 + i * 5) + i * 170) % (G.w + 160)) - 80, cy = ((60 + i * 95 + G.cam * 0.3) % (G.h * 0.7));
          g.beginPath(); g.arc(cx, cy, 20, 0, 7); g.arc(cx + 24, cy - 9, 25, 0, 7); g.arc(cx + 52, cy, 19, 0, 7); g.fill();
        }
      }

      g.save();
      if (G.shake > 0) g.translate(Math.sin(G.t * 70) * G.shake * 14, 0);
      const base = G.h - 70 + G.cam;
      // plate
      const b0 = G.stack[0];
      if (base < G.h + 40 && b0) {
        g.fillStyle = "#d9913a"; rounded(g, b0.x - 26, base + LAYER - 3, b0.w + 52, 10, 5); g.fill();
        g.fillStyle = "#b9742c"; rounded(g, b0.x + b0.w / 2 - 34, base + LAYER + 7, 68, 12, 5); g.fill();
      }
      for (let i = 0; i < n; i++) {
        const y = base - i * LAYER;
        if (y > G.h + LAYER || y < -LAYER) continue;
        const L = G.stack[i];
        drawLayer(g, L.x, y + (i === n - 1 ? G.bump * 5 : 0), L.w, L.c);
      }
      if (G.cur) drawLayer(g, G.cur.x, base - n * LAYER - 12, G.cur.w, G.cur.c);
      for (const p of G.pieces) {
        g.save(); g.translate(p.x + p.w / 2, p.y + G.cam + LAYER / 2); g.rotate(p.r); drawLayer(g, -p.w / 2, -LAYER / 2, p.w, p.c); g.restore();
      }
      for (const s of G.sparks) { g.globalAlpha = Math.min(1, s.life * 2); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y + G.cam, 3.5, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      g.font = `900 24px ${font}`; g.textAlign = "center";
      for (const p of G.pops) {
        g.globalAlpha = Math.min(1, p.life * 2);
        g.lineWidth = 5; g.strokeStyle = "rgba(120,60,0,0.55)"; g.strokeText(p.text, p.x, p.y + G.cam);
        g.fillStyle = "#fff"; g.fillText(p.text, p.x, p.y + G.cam);
      }
      g.globalAlpha = 1;
      g.restore();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  const shown = Math.max(best, phase === "over" ? score : 0);
  const board = [...RIVALS.map(([name, pts]) => ({ name: name as string, pts: pts as number, me: false })), { name: "Ты", pts: shown, me: true }]
    .sort((a, b) => b.pts - a.pts || (a.me ? 1 : -1));
  const place = board.findIndex((r) => r.me) + 1;

  return (
    <>
      <div className="gd-game-hud">
        <span className="gd-hearts">
          {Array.from({ length: Math.max(3, tries) }, (_, i) => (
            <svg key={i} width="22" height="22" viewBox="0 0 24 24" className={i < tries ? "" : "off"}><path d="M12 21s-7.500-4.600-9.700-9.300C.700 8.200 2.700 4.500 6.300 4.500c2.100 0 3.700 1.100 4.700 2.700h2c1-1.600 2.600-2.700 4.700-2.700 3.600 0 5.600 3.700 4 7.200C19.500 16.400 12 21 12 21z" /></svg>
          ))}
        </span>
        <b className="gd-game-score" key={score}>{score}</b>
        <span className="gd-game-best">Рекорд: {best}</span>
      </div>

      <div className="gd-game">
        <canvas ref={ref} onPointerDown={(e) => { e.preventDefault(); drop(); }} />
        {phase !== "play" && (
          <div className="gd-game-panel">
            {phase === "over" ? (
              <>
                <span className="gd-game-cap">{record ? "Новый рекорд!" : "Башня упала"}</span>
                <b className="gd-game-final">{score}</b>
                <span className="gd-game-cap">{place <= 3 ? `Ты на ${place} месте недели` : `Место в рейтинге недели: ${place}`}</span>
              </>
            ) : (
              <>
                <b className="gd-game-title">Башня торта</b>
                <span className="gd-game-cap">Нажимай, когда корж над башней. Чем выше — тем быстрее.</span>
              </>
            )}
            {tries > 0 ? (
              <button className="gd-btn" onClick={start}>{phase === "over" ? "Ещё раз" : "Играть"}<small>осталось попыток: {tries}</small></button>
            ) : (
              <>
                <span className="gd-game-cap">Попытки закончились. Новые даёт покупка, и одна в день — бесплатно.</span>
                <button className="gd-btn orange" onClick={onBuy}>Покупка в магазине<small>демо: +2 попытки</small></button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="gd-card" style={{ marginTop: 14 }}>
        <div className="gd-row"><h3>Рейтинг недели</h3><span className="gd-sub">пример</span></div>
        {board.slice(0, Math.max(5, place)).map((r, i) => (
          <div key={r.name} className={`gd-rank${r.me ? " me" : ""}`}>
            <i className={i < 3 ? `p${i + 1}` : ""}>{i + 1}</i>
            <span>{r.name}</span>
            {i < 3 && <em>{PRIZES[i]}</em>}
            <b>{r.pts}</b>
          </div>
        ))}
        <p className="gd-sub" style={{ margin: "10px 0 0" }}>Подарки получают три первых места недели — сколько бы очков ни набрали.</p>
      </div>
    </>
  );
}
