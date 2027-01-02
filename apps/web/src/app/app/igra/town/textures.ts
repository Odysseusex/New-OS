import type { Art, Sprite } from "./types";
import ART from "./art.json";
import BITS from "./bits.json";
import { get } from "./early";

// Pictures of the map: what is asked for is loaded one by one, the nearest first, and handed to the painter one a frame.
// The packed files are kept, so a lost context is filled again without the net.

export const ROOT = "/site/app/igra/town/";
export const art = ART as unknown as Art;
export const BITS_FILE = "bits.webp?v=5";
type Bit = [number, number, number, number];
export const bit = BITS.at as unknown as Record<string, Bit>;

/** Where a file lies for the painter: layer, left, top (texels), and how much smaller than the file. */
export interface Region { layer: number; x: number; y: number; w: number; h: number; k: number; /** When it came, performance.now(). */ born: number; bmp?: ImageBitmap | HTMLImageElement | HTMLCanvasElement }
export interface Sink { /** False = no room. */ put(file: string, pic: ImageBitmap | HTMLImageElement, small: boolean, into: Region): boolean; /** Forgets every picture it was given. */ wipe?(): void }

export class Textures {
  private blobs = new Map<string, Blob>();
  private waiting: { file: string; small: boolean; order: number }[] = [];
  private ready = new Map<string, Region>();
  private asked = new Set<string>();
  private bad = new Set<string>();
  /** A picture found no room. */
  full = false;
  /** There was no room once: what is not near is kept at half its size from now on. */
  tight = false;
  private decoded: { file: string; small: boolean; pic: ImageBitmap | HTMLImageElement }[] = [];
  private flying = 0;
  private dead = false;
  private watchers: { files: string[]; go: () => void }[] = [];
  constructor(private sink: Sink) {}

  region(file: string): Region | undefined { return this.ready.get(file); }
  /** Asks for a file; `order` small = sooner. `small` = half size is enough (glows). */
  need(file: string, order = 0, small = false) {
    if (this.tight && order > 30) small = true;
    if (this.asked.has(file)) return;
    this.asked.add(file);
    this.waiting.push({ file, small, order });
    // the whole list first, then the nearest of it
    if (!this.soon) { this.soon = true; queueMicrotask(() => { this.soon = false; if (!this.dead) this.pump(); }); }
  }
  private soon = false;
  /** Resolves when all of them are on the painter (or cannot be had). */
  whenReady(files: string[]): Promise<void> {
    return new Promise((go) => { this.watchers.push({ files, go }); this.look(); });
  }
  private has(f: string) { return this.ready.has(f) || this.bad.has(f); }
  private look() { this.watchers = this.watchers.filter((w) => { if (!w.files.every((f) => this.has(f))) return true; w.go(); return false; }); }
  private pump() {
    this.waiting.sort((a, b) => a.order - b.order);
    while (this.flying < 6 && this.waiting.length) {
      const n = this.waiting.shift()!;
      this.flying++;
      void this.load(n.file, n.order > 200).then(
        (pic) => { if (this.dead) return; this.decoded.push({ ...n, pic }); },
        () => { this.bad.add(n.file); this.look(); },
      ).finally(() => { this.flying--; if (!this.dead) this.pump(); });
    }
  }
  private async load(file: string, far = false) {
    let b = this.blobs.get(file);
    if (!b) {
      const r = await get(ROOT + file, far);
      if (!r.ok) throw new Error(file);
      this.blobs.set(file, (b = await r.blob()));
    }
    if (typeof createImageBitmap === "function") try { return await createImageBitmap(b); } catch { /* an old phone: the slow way */ }
    const img = new Image(), url = URL.createObjectURL(b);
    try { img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
  }
  /** At least one picture a frame, more while `ms` last. Returns true while something is still coming. */
  step(ms: number): boolean {
    for (const t0 = performance.now(); this.decoded.length; ) {
      const d = this.decoded.shift()!, r: Region = { layer: 0, x: 0, y: 0, w: d.pic.width, h: d.pic.height, k: 1, born: performance.now() };
      if (this.sink.put(d.file, d.pic, d.small, r)) this.ready.set(d.file, r); else { this.bad.add(d.file); this.full = true; }
      if (!r.bmp && "close" in d.pic) d.pic.close();
      this.look();
      if (performance.now() - t0 > ms) break;
    }
    return this.decoded.length > 0 || this.flying > 0 || this.waiting.length > 0;
  }
  /** Lets go of everything; whoever still needs a picture asks again (the files are kept). */
  clear() {
    this.again(this.sink, false);
    this.bad.clear();
    this.full = false; this.tight = true;
    this.sink.wipe?.();
  }
  /** The painter has lost everything: ask for it all again from the kept files. */
  again(sink = this.sink, ask = true) {
    this.sink = sink;
    this.ready.forEach((r) => { if (r.bmp && "close" in r.bmp) r.bmp.close(); });
    this.decoded = this.decoded.filter((d) => { if ("close" in d.pic) d.pic.close(); return false; });
    const all = Array.from(this.asked).filter((f) => !this.bad.has(f));
    this.ready.clear();
    this.asked.clear();
    this.waiting = [];
    if (ask) all.forEach((f, n) => this.need(f, n, f.includes("-glow") || f.startsWith("../")));
  }
  free() {
    this.dead = true;
    this.ready.forEach((r) => { if (r.bmp && "close" in r.bmp) r.bmp.close(); });
    for (const d of this.decoded) if ("close" in d.pic) d.pic.close();
    this.ready.clear(); this.blobs.clear(); this.decoded = []; this.waiting = []; this.watchers = [];
  }
}

/** One bit a pixel at a quarter of the size: is this point of the picture solid? */
const masks = new Map<string, Uint8Array>();
export function solid(name: string, s: Sprite, px: number, py: number): boolean {
  if (px < 0 || py < 0 || px >= s.w || py >= s.h) return false;
  if (!s.mask) return true;
  let m = masks.get(name);
  if (!m) { const t = atob(s.mask); m = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) m[k] = t.charCodeAt(k); masks.set(name, m); }
  const w = Math.ceil(s.w / 4), n = (py >> 2) * w + (px >> 2);
  return ((m[n >> 3] >> (7 - (n & 7))) & 1) === 1;
}
