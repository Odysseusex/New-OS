"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// Small scroll-motion kit for the site's design trials (/proba). No library: each
// piece writes a CSS variable on its own element and the stylesheet does the rest,
// so React never re-renders while the page scrolls.

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Calls `update` on every scroll / resize, once per frame.
function useFrameScroll(update: () => void) {
  const fn = useRef(update);
  fn.current = update;
  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      fn.current();
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    ask();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, []);
}

// A section that knows how far it has been scrolled:
// --p = 0…1 while its sticky inside travels (top at the screen's top → bottom at the screen's bottom),
// --e = 0…1 as it enters (top at the screen's bottom → top at the screen's top).
export function Scene({ className, style, children, id }: { className?: string; style?: CSSProperties; children: ReactNode; id?: string }) {
  const ref = useRef<HTMLElement>(null);
  useFrameScroll(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.bottom < -vh || r.top > 2 * vh) return;
    el.style.setProperty("--p", clamp(-r.top / Math.max(1, r.height - vh)).toFixed(4));
    el.style.setProperty("--e", clamp((vh - r.top) / vh).toFixed(4));
  });
  return (
    <section ref={ref} id={id} className={className} style={style}>
      {children}
    </section>
  );
}

// A sticky scene in steps: data-step = 0…count-1 by how far it is scrolled.
export function Steps({ count, className, children }: { count: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useFrameScroll(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
    const step = String(Math.min(count - 1, Math.floor(p * count)));
    if (el.dataset.step !== step) el.dataset.step = step;
    el.style.setProperty("--p", p.toFixed(4));
  });
  return (
    <section ref={ref} data-step="0" className={className} style={{ height: `${count * 100 + 40}svh` }}>
      {children}
    </section>
  );
}

// A horizontal strip moved sideways while its tall section scrolls by.
export function HTrack({ className, trackClassName, children }: { className?: string; trackClassName?: string; children: ReactNode }) {
  const outer = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<string>("300svh");
  useEffect(() => {
    const measure = () => {
      const t = track.current;
      if (!t) return;
      const extra = Math.max(0, t.scrollWidth - window.innerWidth);
      setHeight(`calc(100svh + ${Math.round(extra)}px)`);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  useFrameScroll(() => {
    const o = outer.current;
    const t = track.current;
    if (!o || !t) return;
    const r = o.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
    const extra = Math.max(0, t.scrollWidth - window.innerWidth);
    t.style.transform = `translate3d(${(-p * extra).toFixed(1)}px,0,0)`;
    o.style.setProperty("--p", p.toFixed(4));
  });
  return (
    <section ref={outer} className={className} style={{ height }}>
      <div className="pr-sticky">
        <div ref={track} className={trackClassName}>
          {children}
        </div>
      </div>
    </section>
  );
}

// Words that light up one by one as the reader scrolls past them.
export function Words({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(" ");
  useFrameScroll(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    el.style.setProperty("--w", clamp((vh * 0.85 - r.top) / (r.height + vh * 0.45)).toFixed(4));
  });
  return (
    <p ref={ref} className={className} style={{ "--n": words.length } as CSSProperties}>
      {words.map((w, i) => (
        <span key={i} style={{ "--i": i } as CSSProperties}>
          {w}{" "}
        </span>
      ))}
    </p>
  );
}

// Letters that rise into place one after another (the first screen's name).
// Letters are grouped by word, so a line never breaks inside a word.
export function Rise({ text, className, delay = 0, step = 0.06 }: { text: string; className?: string; delay?: number; step?: number }) {
  let k = 0;
  const words = text.split(" ");
  return (
    <span className={className} aria-label={text}>
      {words.map((word, wi) => [
        wi > 0 ? " " : null,
        <span key={wi} className="pr-word" aria-hidden>
          {Array.from(word).map((ch, i) => {
            const d = delay + k++ * step;
            return (
              <span key={i} className="pr-rise">
                <span style={{ animationDelay: `${d}s` }}>{ch}</span>
              </span>
            );
          })}
        </span>,
      ])}
    </span>
  );
}

// A number that counts up the first time it comes into view.
export function Counter({ to, className, suffix = "" }: { to: number; className?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) {
      setValue(to);
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = clamp((now - start) / 1600);
          setValue(Math.round(to * (1 - Math.pow(1 - t, 4))));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to]);
  return (
    <span ref={ref} className={className}>
      {value.toLocaleString("ru-RU").replace(/\u00a0/g, " ")}
      {suffix}
    </span>
  );
}

// Warm sparks rising out of the dark (the oven variant). Paused off screen.
export function Embers({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reducedMotion()) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const count = w < 700 ? 34 : 70;
    const sparks = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.8,
      v: 0.00025 + Math.random() * 0.0009,
      sway: Math.random() * Math.PI * 2,
      life: Math.random(),
    }));
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(48, now - last);
      last = now;
      if (!visible) return;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const s of sparks) {
        s.y -= s.v * dt;
        s.sway += 0.0016 * dt;
        s.life += 0.00022 * dt;
        if (s.y < -0.05) {
          s.y = 1.05;
          s.x = Math.random();
          s.life = 0;
        }
        const x = (s.x + Math.sin(s.sway) * 0.012) * w;
        const y = s.y * h;
        const a = Math.max(0, Math.sin(Math.min(1, s.life) * Math.PI)) * (0.35 + 0.65 * (1 - s.y));
        const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 6);
        g.addColorStop(0, `rgba(255,196,120,${a})`);
        g.addColorStop(0.35, `rgba(240,120,50,${a * 0.45})`);
        g.addColorStop(1, "rgba(200,60,20,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, s.r * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} className={className} aria-hidden />;
}

// A spot of light that follows the finger / mouse; on a phone that is not touched
// it drifts by itself. Writes --mx / --my (0…100 %) on the element.
export function Spotlight({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let target = { x: 50, y: 45 };
    const cur = { x: 50, y: 45 };
    let lastMove = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target = { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
      lastMove = performance.now();
    };
    el.addEventListener("pointermove", onMove);
    const still = reducedMotion();
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!still && now - lastMove > 2500) {
        const t = now / 1000;
        target = { x: 50 + Math.sin(t * 0.35) * 22, y: 45 + Math.sin(t * 0.52) * 14 };
      }
      cur.x += (target.x - cur.x) * 0.06;
      cur.y += (target.y - cur.y) * 0.06;
      el.style.setProperty("--mx", `${cur.x.toFixed(2)}%`);
      el.style.setProperty("--my", `${cur.y.toFixed(2)}%`);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

// Fades its children in once, when they first scroll into view.
export function Appear({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-in");
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`pr-appear ${className ?? ""}`} style={{ transitionDelay: `${delay}s` }}>
      {children}
    </div>
  );
}
