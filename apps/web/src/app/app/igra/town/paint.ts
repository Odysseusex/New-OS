import type { Camera } from "./camera";
import type { Land } from "./land";
import type { Region, Sink } from "./textures";

// What a painter must be able to do. Two exist: WebGL2 (gl.ts) and, for the rare phone without it, a plain canvas (canvas2d.ts).

export interface Grade { mul: [number, number, number]; add: [number, number, number] }
export interface Frame {
  cam: Camera;
  /** Seconds, for water and clouds. */
  time: number;
  awake: Grade;
  asleep: Grade;
  /** The morning circle in world px: centre and radius; radius < 0 = all awake. */
  wave: [number, number, number];
  /** 0 by day, 1 in the evening. */
  dusk: number;
  /** 0..1: something is being placed. The land that may be built on stays bright with its squares showing, the rest steps back. */
  own: number;
}
/** Column vectors of a picture's own pixels on the map: right edge (a, b), up edge (c, d), then the point its left bottom corner comes to. */
export interface Painter extends Sink {
  readonly kind: "gl" | "2d";
  readonly canvas: HTMLCanvasElement;
  lost: boolean;
  dpr: number;
  resize(w: number, h: number, dpr: number): void;
  ground(pic: ImageBitmap | HTMLImageElement): void;
  land(l: Land): void;
  begin(f: Frame): void;
  /**
   * A piece (sx, sy, sw, sh in the file's px) of a file, laid on the parallelogram from (x, y) with sides (ax, ay) along its
   * width and (bx, by) along its height, all in world px. `col` = 0xAABBGGRR with premultiplied colour; `own` 0..1 = how
   * much it keeps its own light; `white` 0..1 = a flash. (fx, fy) = the point of the ground it stands on.
   */
  quad(r: Region, sx: number, sy: number, sw: number, sh: number, x: number, y: number, ax: number, ay: number, bx: number, by: number, col: number, own: number, white: number, fx: number, fy: number): void;
  /** From here on everything lies above what was drawn before, whatever light it keeps. */
  top?(): void;
  end(): void;
  free(): void;
}
const u8 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);
/** A colour and how opaque it is, ready for `quad`. `glow` = added as light instead of laid over. */
export const rgba = (r: number, g: number, b: number, a: number, glow = false) => ((glow ? 0 : u8(a)) << 24 | u8(b * a) << 16 | u8(g * a) << 8 | u8(r * a)) >>> 0;
export const OPAQUE = 0xffffffff;
export const fade = (a: number) => { const v = u8(a); return (v << 24 | v << 16 | v << 8 | v) >>> 0; };
