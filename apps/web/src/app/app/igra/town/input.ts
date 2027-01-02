// Fingers on the map -> what they mean. A finger that has hardly moved is a tap; one that rests 350 ms is a hold; two move and
// stretch the map whatever is going on.

export interface Gestures {
  /** A finger came down. */
  down(x: number, y: number): void;
  tap(x: number, y: number): void;
  /** It rested here; true = something was lifted and the rest of this touch carries it. */
  hold(x: number, y: number): boolean;
  /** How far the ring of a hold has closed, 0..1; -1 = no hold any more. */
  holding(x: number, y: number, q: number): void;
  /** It starts to move from (x, y): what will this touch do? */
  start(x: number, y: number): "pan" | "carry" | "paint";
  move(what: "pan" | "carry" | "paint", x: number, y: number, dx: number, dy: number): void;
  end(what: "pan" | "carry" | "paint", x: number, y: number, vx: number, vy: number, cut: boolean): void;
  pinch(x: number, y: number, scale: number, dx: number, dy: number): void;
  pinched(): void;
}
const SLOP = 10, HOLD = 350;
interface P { x: number; y: number }

export class Input {
  private ps = new Map<number, P>();
  private x0 = 0; private y0 = 0; private rested = 0;
  private what: "none" | "wait" | "pan" | "carry" | "paint" | "pinch" = "none";
  private trail: { x: number; y: number; t: number }[] = [];
  /** This touch has already been a hold. */
  private spent = false;
  private off: (() => void)[] = [];
  constructor(private el: HTMLElement, private g: Gestures) {
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { el.addEventListener(k, f as EventListener, o); this.off.push(() => el.removeEventListener(k, f as EventListener, o)); };
    on("pointerdown", (e) => this.down(e));
    on("pointermove", (e) => this.move(e));
    on("pointerup", (e) => this.up(e, false));
    on("pointercancel", (e) => this.up(e, true));
    on("lostpointercapture", (e) => { if (this.ps.has(e.pointerId)) this.up(e, true); });
    on("wheel", (e) => { e.preventDefault(); const p = this.at(e); this.g.pinch(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), 0, 0); this.g.pinched(); }, { passive: false });
    on("contextmenu", (e) => e.preventDefault());
    // Safari scrolls or zooms the page from under a canvas unless the touch itself is refused
    on("touchstart", (e) => e.preventDefault(), { passive: false });
    on("touchmove", (e) => e.preventDefault(), { passive: false });
  }
  get held() { return this.ps.size > 0; }
  /** The finger that carries or paints, for gliding at the edges. */
  get finger(): P | null { return this.what === "carry" || this.what === "paint" ? (this.ps.values().next().value as P | undefined) ?? null : null; }
  private at(e: MouseEvent): P { const r = this.el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private down(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = this.at(e);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* a finger already gone */ }
    this.ps.set(e.pointerId, p);
    if (this.ps.size === 1) {
      this.what = "wait"; this.spent = false; this.x0 = p.x; this.y0 = p.y; this.rested = 0; this.trail = [{ ...p, t: e.timeStamp }];
      this.g.down(p.x, p.y);
    } else if (this.ps.size === 2) {
      if (this.what === "pan" || this.what === "carry" || this.what === "paint") this.g.end(this.what, p.x, p.y, 0, 0, true);
      else this.g.holding(0, 0, -1);
      this.what = "pinch";
    }
  }
  private move(e: PointerEvent) {
    const p = this.ps.get(e.pointerId);
    if (!p) return;
    const q = this.at(e), dx = q.x - p.x, dy = q.y - p.y;
    if (this.what === "pinch") {
      const two = Array.from(this.ps.values()), o = two[0] === p ? two[1] : two[0];
      if (o && this.ps.size === 2) {
        const was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(q.x - o.x, q.y - o.y);
        p.x = q.x; p.y = q.y;
        this.g.pinch((q.x + o.x) / 2, (q.y + o.y) / 2, was > 8 ? now / was : 1, dx / 2, dy / 2);
        return;
      }
    }
    p.x = q.x; p.y = q.y;
    if (this.what === "wait") {
      if (Math.hypot(q.x - this.x0, q.y - this.y0) < SLOP) return;
      this.g.holding(0, 0, -1);
      this.what = this.g.start(this.x0, this.y0);
      this.trail = [{ ...q, t: e.timeStamp }];
      this.g.move(this.what, q.x, q.y, q.x - this.x0, q.y - this.y0);
      return;
    }
    if (this.what === "pan" || this.what === "carry" || this.what === "paint") {
      const t = e.timeStamp;
      this.trail.push({ ...q, t });
      while (this.trail.length > 2 && t - this.trail[0].t > 90) this.trail.shift();
      this.g.move(this.what, q.x, q.y, dx, dy);
    }
  }
  private up(e: PointerEvent, cut: boolean) {
    const p = this.ps.get(e.pointerId);
    if (!p) return;
    this.ps.delete(e.pointerId);
    const w = this.what, now = e.timeStamp;
    if (w === "pinch") {
      if (this.ps.size === 1) {
        // the finger that stays goes on moving the map
        this.what = "pan"; const r = this.ps.values().next().value as P; this.trail = [{ ...r, t: now }];
      } else if (!this.ps.size) { this.what = "none"; this.g.pinched(); }
      return;
    }
    if (this.ps.size) return;
    this.what = "none";
    if (w === "wait") {
      this.g.holding(0, 0, -1);
      if (!cut && !this.spent) this.g.tap(p.x, p.y);
    } else if (w === "pan" || w === "carry" || w === "paint") {
      const a = this.trail[0], dt = now - a.t, still = now - this.trail[this.trail.length - 1].t > 80;
      this.g.end(w, p.x, p.y, still || dt < 8 ? 0 : (p.x - a.x) / dt, still || dt < 8 ? 0 : (p.y - a.y) / dt, cut);
    }
  }
  /** Called every frame: the hold is counted here, in frames, so a slow moment never turns a tap into a hold. */
  step(dt: number) {
    if (this.what !== "wait" || this.spent) return;
    const t = (this.rested += Math.min(dt, 60)), p = this.ps.values().next().value as P | undefined;
    if (!p) return;
    if (t > 110) this.g.holding(p.x, p.y, Math.min(1, (t - 110) / (HOLD - 110)));
    if (t >= HOLD) { this.spent = true; if (this.g.hold(p.x, p.y)) this.what = "carry"; this.g.holding(0, 0, -1); }
  }
  free() { this.off.forEach((f) => f()); this.ps.clear(); }
}
