"use client";
// Shapes and materials of the cake: everything is made in code (no model files), so it opens fast on a phone.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FL, type Bit, type Top } from "./sweets";

export type P2 = [number, number];
export const SPONGE = 0.25, CREAM = 0.085, H = SPONGE + CREAM;
const TAU = Math.PI * 2;
export function rng(seed: number) { let s = seed | 0 || 7; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- outlines (seen from above, counter-clockwise) ---------- */
export const circle = (r = 1, n = 56): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);
export const shift = (p: P2[], x: number, z: number): P2[] => p.map(([a, b]) => [a + x, b + z]);
export const area = (p: P2[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const [a, b] = p[i], [c, d] = p[(i + 1) % p.length]; s += a * d - c * b; } return s / 2; };
export const centre = (p: P2[]): P2 => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
/** The part of `a` that lies on `b` (both convex). */
export function clip(a: P2[], b: P2[]): P2[] {
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const [x1, y1] = b[i], [x2, y2] = b[(i + 1) % b.length], side = (p: P2) => (x2 - x1) * (p[1] - y1) - (y2 - y1) * (p[0] - x1), next: P2[] = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k], q = out[(k + 1) % out.length], sp = side(p), sq = side(q);
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) { const t = sp / (sp - sq); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    out = next;
  }
  return out;
}
/** Points spread evenly along an outline, with the way out at each. */
export function even(p: P2[], n: number) {
  const len: number[] = [0];
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = len[p.length], at: P2[] = []; let k = 0;
  for (let i = 0; i < n; i++) { const s = (i / n) * total; while (k < p.length - 1 && len[k + 1] < s) k++; const a = p[k], b = p[(k + 1) % p.length], t = (s - len[k]) / (len[k + 1] - len[k] || 1); at.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  const out: P2[] = at.map((_, i) => { const a = at[(i + n - 2) % n], b = at[(i + 2) % n], x = b[1] - a[1], z = a[0] - b[0], l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  return { at, out, total };
}
/** How far the outline is from a point inside it, in a direction. */
export function reach(p: P2[], c: P2, dx: number, dz: number) {
  let best = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue;
    const t = ((a[0] - c[0]) * ez - (a[1] - c[1]) * ex) / d, u = ((a[0] - c[0]) * dz - (a[1] - c[1]) * dx) / d;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t);
  }
  return best;
}

/** A slab with rounded edges over an outline. `swell(i)` pushes the side out at a point; group 0 = side, 1 = top and bottom. */
export function slab(poly: P2[], y0: number, y1: number, round: number, swell: (u: number) => number = () => 0, n = 72) {
  const { at, out, total } = even(poly, n), prof: [number, number][] = [];
  const S = 4; for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 0.5; prof.push([y0 + round * (1 - Math.sin(a)), -round * (1 - Math.cos(a))]); }
  prof.reverse(); // bottom edge first
  prof.sort((a, b) => a[0] - b[0]);
  const low = prof.map(([y, o]) => [y, o] as [number, number]), high = low.map(([y, o]) => [y0 + y1 - y, o] as [number, number]).reverse(), rings = [...low, ...high];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], w = rings.length;
  for (let i = 0; i <= n; i++) { const k = i % n, s = swell(k / n); for (const [y, o] of rings) { const f = Math.sin(((y - y0) / (y1 - y0)) * Math.PI); pos.push(at[k][0] + out[k][0] * (o + s * f), y, at[k][1] + out[k][1] * (o + s * f)); uv.push((Math.round(total / 1.05) * i) / n, (y - y0) / (y1 - y0)); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + w; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const side = idx.length, g = new THREE.BufferGeometry();
  const cap = (ring: number, up: boolean) => { const y = rings[ring][0], base = pos.length / 3, c = centre(at); pos.push(c[0], y, c[1]); uv.push(c[0] * 0.5, c[1] * 0.5); for (let i = 0; i < n; i++) { const v = (i * w + ring) * 3; pos.push(pos[v], y, pos[v + 2]); uv.push(pos[v] * 0.5, pos[v + 2] * 0.5); } for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % n); if (up) idx.push(base, b, a); else idx.push(base, a, b); } };
  cap(w - 1, true); cap(0, false);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the seam is one line, not two
  const nr = g.attributes.normal as THREE.BufferAttribute; for (let j = 0; j < w; j++) { const a = j, b = n * w + j, v = new THREE.Vector3(nr.getX(a) + nr.getX(b), nr.getY(a) + nr.getY(b), nr.getZ(a) + nr.getZ(b)).normalize(); nr.setXYZ(a, v.x, v.y, v.z); nr.setXYZ(b, v.x, v.y, v.z); }
  g.addGroup(0, side, 0); g.addGroup(side, idx.length - side, 1);
  return g;
}
/** What is cut off: the crescent of `a` outside `b`. */
export function crescent(a: P2[], b: P2[]): P2[] | null {
  const inside = (p: P2, q: P2[]) => { for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; if ((x2 - x1) * (p[1] - y1) - (y2 - y1) * (p[0] - x1) < -1e-6) return false; } return true; };
  const n = a.length, off = a.map((p) => !inside(p, b)), s = off.findIndex((v, i) => v && !off[(i + n - 1) % n]); if (s < 0) return null;
  const outer: P2[] = []; for (let i = 0; i < n && off[(s + i) % n]; i++) outer.push(a[(s + i) % n]); if (outer.length < 3) return null;
  const inner = b.filter((p) => inside(p, a)), e = outer[outer.length - 1]; if (inner.length < 2) return outer;
  let k = 0, best = 1e9; inner.forEach((p, i) => { const d = Math.hypot(p[0] - e[0], p[1] - e[1]); if (d < best) { best = d; k = i; } });
  const m = inner.length, f = outer[0], fwd = inner[(k + 1) % m], back = inner[(k + m - 1) % m], dir = Math.hypot(fwd[0] - f[0], fwd[1] - f[1]) < Math.hypot(back[0] - f[0], back[1] - f[1]) ? 1 : -1;
  const line: P2[] = Array.from({ length: m }, (_, i) => inner[(k + dir * i + m * 2) % m]);
  return [...outer, ...line];
}
export function prism(p: P2[], y0: number, y1: number) {
  const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g;
}

/* ---------- textures ---------- */
const cache = new Map<string, unknown>();
const once = <T,>(k: string, make: () => T): T => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k) as T; };
export function forget() { cache.forEach((v) => (v as { dispose?: () => void })?.dispose?.()); cache.clear(); }
const mix = (a: string, b: string, t: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };
/** The baked part, drawn twice: its colours and its height (pores are holes). */
function crumb(id: string, w: number, h: number) {
  const f = FL[id], r = rng(id.length * 97 + id.charCodeAt(0)), [c, x] = sheet(w, h), [b, y] = sheet(w, h), dark = mix(f.sponge, "#2a0f00", 0.42), pale = mix(f.sponge, "#fff2d0", 0.34);
  x.fillStyle = f.sponge; x.fillRect(0, 0, w, h); y.fillStyle = "#a0a0a0"; y.fillRect(0, 0, w, h);
  const spot = (px: number, py: number, rx: number, ry: number, col: string, deep: string, a: number) => { for (const dx of [0, px < 40 ? w : -w]) { x.globalAlpha = a; x.fillStyle = col; x.beginPath(); x.ellipse(px + dx, py, rx, ry, r() * 3, 0, TAU); x.fill(); y.globalAlpha = a; y.fillStyle = deep; y.beginPath(); y.ellipse(px + dx, py, rx, ry, r() * 3, 0, TAU); y.fill(); } };
  if (f.look === "crumb") { for (let i = 0; i < w * 2.4; i++) { const big = r() < 0.12; spot(r() * w, r() * h, big ? 3 + r() * 5 : 1 + r() * 2.2, big ? 2 + r() * 3 : 1 + r() * 1.6, r() < 0.55 ? dark : pale, r() < 0.6 ? "#303030" : "#d8d8d8", big ? 0.42 : 0.34); } }
  else if (f.look === "smooth") { for (let i = 0; i < w * 0.8; i++) spot(r() * w, r() * h, 1 + r() * 2, 1 + r() * 1.4, r() < 0.5 ? dark : pale, "#707070", 0.13); }
  else {
    const honey = f.look === "honey", rows = honey ? 4 : 11;
    if (!honey) { x.fillStyle = mix(f.sponge, "#fff0c8", 0.5); x.fillRect(0, 0, w, h); y.fillStyle = "#555"; y.fillRect(0, 0, w, h); }
    for (let k = 0; k < rows; k++) {
      const top = (k / rows) * h, th = (h / rows) * (honey ? 0.7 : 0.62), p1 = r() * 6, p2 = r() * 6;
      for (let i = 0; i < w; i++) { const u = (i / w) * TAU, o = Math.sin(u * 3 + p1) * (honey ? 1.2 : 2.6) + Math.sin(u * 8 + p2) * (honey ? 0.7 : 2.2); x.globalAlpha = 1; x.fillStyle = honey ? mix(f.sponge, r() < 0.5 ? "#7d4310" : "#e9ac55", r() * 0.3) : mix(f.sponge, r() < 0.5 ? "#a9641c" : "#ffe0a0", r() * 0.5); x.fillRect(i, top + o + 1, 1.4, th); y.globalAlpha = 1; y.fillStyle = honey ? "#a8a8a8" : r() < 0.5 ? "#c8c8c8" : "#9a9a9a"; y.fillRect(i, top + o + 1, 1.4, th); if (honey) { x.fillStyle = f.cream; x.fillRect(i, top + o + th, 1.4, h / rows - th + 1); y.fillStyle = "#d8d8d8"; y.fillRect(i, top + o + th, 1.4, h / rows - th + 1); } }
    }
  }
  // the baked crust: a thin darker line at the bottom and the top
  if (f.look === "crumb") { x.globalAlpha = 0.3; x.fillStyle = dark; x.fillRect(0, h - 5, w, 5); x.fillRect(0, 0, w, 3); }
  x.globalAlpha = y.globalAlpha = 1;
  return [c, b] as const;
}
const tex = (c: HTMLCanvasElement, color: boolean) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const spongeMats = (id: string) => once("s" + id, () => { const [c, b] = crumb(id, 512, 128), map = tex(c, true), bump = tex(b, false), flat = FL[id].look === "smooth"; const m = (tint: number) => new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: flat ? 1 : 3.2, roughness: flat ? 0.62 : 0.92, color: tint, envMapIntensity: 0.7 }); return [m(0xffffff), m(0xf6ece0)]; });
export const creamMat = (color: string) => once("c" + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color("#fff"), envMapIntensity: 0.95 }));
export const glazeMat = (color: string) => once("g" + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.25, side: THREE.DoubleSide }));
/** One layer's face inside the cake. */
export const cutTex = (id: string) => once("x" + id, () => {
  const f = FL[id], W = 384, S = Math.round((SPONGE / H) * 128), [c, x] = sheet(W, 128), [s] = crumb(id, 512, S), r = rng(31 + id.length);
  x.drawImage(s, 0, 128 - S, 512, S); x.fillStyle = f.cream; x.fillRect(0, 0, W, 128 - S + 1);
  if (f.bit) { const col = BIT_COLOR[f.bit]; for (let i = 0; i < 13; i++) { const px = 14 + (i / 13) * W + r() * 10, py = (128 - S) * (0.35 + r() * 0.5), a = 7 + r() * 8; x.fillStyle = mix(col, "#300", r() * 0.25); x.beginPath(); x.ellipse(px, py, a, a * 0.62, r(), 0, TAU); x.fill(); x.globalAlpha = 0.3; x.fillStyle = "#fff"; x.beginPath(); x.ellipse(px - a * 0.25, py - a * 0.2, a * 0.4, a * 0.16, 0, 0, TAU); x.fill(); x.globalAlpha = 1; } }
  return tex(c, true);
});

/* ---------- berries, nuts and the rest ---------- */
export const BIT_COLOR: Record<Bit, string> = { raspberry: "#c4122f", cherry: "#7d0a1c", strawberry: "#e02a24", currant: "#2d1230", banana: "#f7dc8a", nut: "#b0743a", pistachio: "#86a63a", chocolate: "#3b1a0d", crumb: "#b9702a", poppy: "#2a2a35", grain: "#eec04c", bean: "#3f2113", apricot: "#f08a1f", meringue: "#fffaf0" };
const dent = (g: THREE.BufferGeometry, f: (v: THREE.Vector3) => number) => { const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(f(v.clone().normalize())); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
const ball = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
function lathe(p: [number, number][], seg = 28) { return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
/** Piped cream: a star that twists as it rises. */
function piped(rad: (t: number) => number, y: (t: number) => number, ribs: number, twist: number, depth: number) {
  const S = 60, R = 16, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const t = j / R, a = (i / S) * TAU, r = rad(t) * (1 - depth + depth * Math.pow(Math.abs(Math.cos((a * ribs) / 2 + twist * t)), 0.7)); pos.push(Math.cos(a) * r, y(t), Math.sin(a) * r); }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const paint = (g: THREE.BufferGeometry, color: string) => { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; };
const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list)!;
function berry(color: string, detail = 26) {
  const parts: THREE.BufferGeometry[] = [paint(ball(0.078, 10, 8).scale(1, 1.05, 1), mix(color, "#200", 0.35))], G = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < detail; i++) { const y = 1 - (i / (detail - 1)) * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * G; parts.push(paint(ball(0.032, 8, 6).translate(Math.cos(a) * r * 0.074, y * 0.082, Math.sin(a) * r * 0.074), mix(color, "#ff5570", (i % 5) * 0.03))); }
  return join(parts);
}
export const topGeo = (t: Top) => once("tg" + t, (): THREE.BufferGeometry => {
  switch (t) {
    case "rosette": return paint(piped((k) => 0.135 * (1 - k * k * 0.98) * (0.86 + 0.24 * Math.sin(k * 9)), (k) => k * 0.17, 7, 3.2, 0.3), "#fff8ea");
    case "meringue": return paint(piped((k) => 0.12 * Math.pow(1 - k, 0.62) * (1.04 - 0.1 * Math.sin(k * 12)), (k) => k * 0.21, 9, 5, 0.13), "#fffdf6");
    case "raspberry": return berry("#c8102f").translate(0, 0.085, 0);
    case "currant": { const p: THREE.BufferGeometry[] = []; [[0, 0.06, 0], [0.085, 0.055, 0.03], [-0.03, 0.055, 0.09]].forEach(([x, y, z]) => { p.push(paint(ball(0.058).translate(x, y, z), "#25102b"), paint(new THREE.ConeGeometry(0.018, 0.022, 5, 1, true).translate(x, y + 0.062, z), "#5a3b2e")); }); return join(p); }
    case "strawberry": {
      // broad at the bottom, a blunt tip up; the seeds sit in dimples
      const w = (y: number) => Math.sqrt(Math.max(0, 1 - y * y)) * (1.06 - 0.42 * Math.pow((y + 1) / 2, 1.3)), seeds: [number, number][] = [], p: THREE.BufferGeometry[] = [];
      for (let j = 0; j < 7; j++) for (let i = 0; i < 11 - Math.floor(j * 0.9); i++) seeds.push([-0.72 + j * 0.24, ((i + (j % 2) / 2) / (11 - Math.floor(j * 0.9))) * TAU]);
      const g = ball(1, 44, 30), q = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const y = v.y, a = Math.atan2(v.z, v.x); let k = w(y); for (const [sy, sa] of seeds) { const da = Math.atan2(Math.sin(a - sa), Math.cos(a - sa)) * k; k -= 0.05 * Math.exp(-(da * da + (y - sy) * (y - sy)) * 130); } q.setXYZ(i, Math.cos(a) * k * 0.125, y * 0.142, Math.sin(a) * k * 0.125); } g.computeVertexNormals(); p.push(paint(g, "#d5161c"));
      for (const [y, a] of seeds) p.push(paint(ball(0.0062, 6, 5).scale(0.75, 1.35, 0.75).translate(Math.cos(a) * (w(y) - 0.03) * 0.125, y * 0.142, Math.sin(a) * (w(y) - 0.03) * 0.125), "#f3c75c"));
      return join(p).translate(0, 0.135, 0);
    }
    case "cherry": { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.15, 0), new THREE.Vector3(0.015, 0.25, 0.01), new THREE.Vector3(0.07, 0.36, 0.02)]); return join([paint(dent(ball(0.092, 24, 18), (v) => 1 - 0.32 * Math.exp(-Math.pow((1 - v.y) * 9, 1))).translate(0, 0.085, 0), "#8d0b20"), paint(new THREE.TubeGeometry(c, 10, 0.0065, 6), "#5d7a2c"), paint(ball(0.012, 6, 5).translate(0.07, 0.362, 0.02), "#6b4a24")]); }
    case "shard": { const s = new THREE.Shape(); s.moveTo(-0.09, 0); s.lineTo(0.1, 0); s.quadraticCurveTo(0.12, 0.2, 0.03, 0.42); s.quadraticCurveTo(-0.06, 0.22, -0.09, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 14 }); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.pow(p.getX(i) * 4, 2) * 0.1 + p.getY(i) * p.getY(i) * 0.3); g.rotateX(-0.16); g.computeVertexNormals(); return paint(g, "#3a180b"); }
    case "walnut": return paint(dent(ball(0.1, 56, 36).scale(1.25, 0.7, 1), (v) => { const x = v.x * 6.5, z = Math.abs(v.z) * 7.5, r = Math.sin(x + 1.6 * Math.sin(z * 1.1)) * Math.cos(z * 0.9 + Math.sin(x * 1.3)); return 1 + 0.12 * Math.sign(r) * Math.pow(Math.abs(r), 0.6) - 0.3 * Math.exp(-Math.pow(v.z * 8, 2)) * (v.y > -0.3 ? 1 : 0); }).translate(0, 0.07, 0), "#a5682f");
    case "banana": return join([paint(lathe([[0, 0.052], [0.088, 0.052], [0.102, 0.042], [0.105, 0.026], [0.102, 0.008], [0.09, 0], [0, 0]], 30), "#f3d98a"), paint(lathe([[0, 0.0535], [0.062, 0.0535], [0.066, 0.052]], 30), "#fdf0c4"), ...[0, 1, 2].map((i) => paint(ball(0.011, 6, 4).scale(1.6, 0.4, 0.8).translate(0.026, 0.053, 0).rotateY((i / 3) * TAU), "#a88443"))]);
    case "bean": { const p: THREE.BufferGeometry[] = []; [[0, 0], [0.09, 0.05], [0.02, 0.1]].forEach(([x, z], i) => p.push(paint(dent(ball(0.052, 18, 12).scale(1.3, 0.72, 0.92), (v) => 1 - 0.22 * Math.exp(-Math.pow(v.z * 11 + Math.sin(v.x * 3) * 1.2, 2)) * (v.y > 0 ? 1 : 0)).rotateY(i * 1.9).translate(x, 0.036, z), "#4a2513"))); return join(p); }
    case "pistachio": { const r = rng(5), p: THREE.BufferGeometry[] = []; for (let i = 0; i < 15; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.14; p.push(paint(dent(ball(0.013 + r() * 0.017, 6, 5), (v) => 1 + 0.3 * Math.sin(v.x * 5 + v.y * 7 + i)).translate(Math.cos(a) * d, 0.012 + r() * 0.01, Math.sin(a) * d), r() < 0.35 ? "#6f8f2a" : r() < 0.6 ? "#b6c95c" : "#97b03f")); } return join(p); }
    default: { const r = rng(9), p: THREE.BufferGeometry[] = []; for (let i = 0; i < 6; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.15, g = new THREE.PlaneGeometry(0.035 + r() * 0.05, 0.03 + r() * 0.04, 3, 3), q = g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < q.count; k++) q.setZ(k, (r() - 0.5) * 0.022); g.rotateX(-Math.PI / 2 + (r() - 0.5) * 0.9); g.rotateY(r() * 6); g.translate(Math.cos(a) * d, 0.02 + r() * 0.02, Math.sin(a) * d); g.computeVertexNormals(); p.push(paint(g, "#ffcf5a")); } return join(p); }
  }
});
export const topMat = (t: Top) => once("tm" + (t === "gold" ? "gold" : ["rosette", "meringue", "banana", "pistachio", "walnut"].includes(t) ? "matt" : "wet"), () => t === "gold" ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.26, side: THREE.DoubleSide, envMapIntensity: 1.7 }) : ["rosette", "meringue", "banana", "pistachio", "walnut"].includes(t) ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5 }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12, side: THREE.DoubleSide }));
/** The spacing a decoration needs. */
export const TOP_SIZE: Record<Top, number> = { rosette: 0.27, meringue: 0.25, raspberry: 0.2, currant: 0.24, strawberry: 0.26, cherry: 0.22, shard: 0.24, walnut: 0.25, banana: 0.22, pistachio: 0.26, bean: 0.24, gold: 0.3 };

/** Pieces that peep out of the cream at the side of a layer. */
export const bitGeo = (b: Bit) => once("bg" + b, (): THREE.BufferGeometry => {
  switch (b) {
    case "raspberry": return dent(ball(0.06, 16, 12), (v) => 1 + 0.16 * Math.sin(v.x * 13) * Math.sin(v.y * 13) * Math.sin(v.z * 13 + 1));
    case "cherry": return ball(0.052, 14, 10);
    case "currant": return ball(0.036, 12, 9);
    case "strawberry": return ball(0.07, 16, 12).scale(1.05, 0.72, 0.6);
    case "banana": return new THREE.CylinderGeometry(0.07, 0.07, 0.036, 18).scale(1, 1, 0.8);
    case "apricot": return ball(0.05, 12, 9).scale(1.2, 0.62, 0.9);
    case "nut": return dent(ball(0.045, 12, 9), (v) => 1 + 0.2 * Math.sin(v.x * 9 + v.z * 7));
    case "pistachio": return dent(ball(0.028, 8, 6), (v) => 1 + 0.25 * Math.sin(v.x * 7 + v.y * 5));
    case "chocolate": return new THREE.BoxGeometry(0.06, 0.03, 0.045);
    case "bean": return ball(0.038, 12, 8).scale(1.3, 0.75, 0.9);
    case "meringue": return ball(0.05, 12, 9);
    case "poppy": return ball(0.011, 6, 5);
    case "grain": return ball(0.017, 7, 6);
    default: return dent(ball(0.024, 7, 5), (v) => 1 + 0.3 * Math.sin(v.x * 8 + v.z * 6));
  }
});
export const BIT_COUNT: Record<Bit, number> = { raspberry: 17, cherry: 17, strawberry: 15, currant: 24, banana: 14, nut: 20, pistachio: 46, chocolate: 24, crumb: 60, poppy: 110, grain: 80, bean: 18, apricot: 18, meringue: 16 };
export const bitMat = (b: Bit) => once("bm" + b, () => new THREE.MeshPhysicalMaterial({ color: BIT_COLOR[b], roughness: ["raspberry", "cherry", "strawberry", "currant", "apricot"].includes(b) ? 0.24 : 0.6, clearcoat: ["raspberry", "cherry", "strawberry", "currant"].includes(b) ? 1 : 0.1, clearcoatRoughness: 0.15 }));
