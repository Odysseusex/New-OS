"use client";
// The stage: one canvas that builds, glazes, decorates, cuts and shows a cake. React only tells it what to do.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { area, BIT_COUNT, bitGeo, bitMat, centre, circle, clip, creamMat, crescent, CREAM, cutTex, even, forget, glazeMat, H, prism, reach, rng, shift, slab, SPONGE, spongeMats, topGeo, topMat, TOP_SIZE, type P2 } from "./bake3d";
import { FL, GLAZE, type Top } from "./sweets";
import { buzz, snd } from "./sound";

export interface TopPiece { t: Top; x: number; z: number; a: number; s: number }
export interface CakeSpec { layers: { f: string; p?: number[] }[]; glaze?: string; tops: TopPiece[]; name?: string }
interface Layer { f: string; poly: P2[]; y: number; g: THREE.Group; ty: number }
interface Loose { m: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; life: number }
export interface Drop { count: number; perfect: boolean; streak: number; end: boolean }
const TAU = Math.PI * 2, ease = (t: number) => 1 - Math.pow(1 - t, 3);
export const packPoly = (p: P2[]) => p.flatMap(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);
const unpack = (a?: number[]): P2[] => { if (!a) return circle(1); const o: P2[] = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };

export class Stage {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(26, 1, 0.1, 120);
  private root = new THREE.Group(); private cake = new THREE.Group(); private deco = new THREE.Group(); private stand = new THREE.Group(); private ghosts = new THREE.Group();
  private sun: THREE.DirectionalLight; private env: THREE.Texture; private raf = 0; private last = 0; private dead = false;
  layers: Layer[] = []; tops: { piece: TopPiece; m: THREE.Mesh; born: number; from: number }[] = []; glaze: string | null = null; name = "";
  private loose: Loose[] = []; private rings: { m: THREE.Mesh; t: number }[] = [];
  private move: { l: Layer; axis: 0 | 1; at: number; dir: number; fall: number | null; off: number; speed: number; tol: number; real: boolean } | null = null;
  private flavours: string[] = []; private lesson = 0; private streak = 0; private onDrop: ((d: Drop) => void) | null = null;
  private camY = 0; private camX = 0; private camZ = 0; private dist = 14; private pitch = 0.5; private want = { y: 0.4, x: 0, z: 0, dist: 14, pitch: 0.5 }; private shake = 0;
  private spin = 0; private spinV = 0; auto = 0; private drag: { x: number; moved: number } | null = null; mode: "view" | "tower" | "tops" = "view";
  private gz: { mesh: THREE.Mesh; p: number; on: boolean; len: Float32Array; done: () => void; ended: boolean } | null = null; private stream: THREE.Mesh;
  private topper: THREE.Group | null = null; private flames: { s: THREE.Sprite; l: THREE.PointLight; out: number }[] = []; private candles = new THREE.Group();
  private cutting: { t: number; ang: number; slice: THREE.Group; planes: THREE.Plane[]; mainPlanes: THREE.Plane[]; mats: THREE.Material[]; c: P2 } | null = null;
  private pad = { top: 0, bottom: 0 }; haptic: HTMLElement | null = null; /** Something covers the canvas: do not draw. */ paused = false; private dim = 0; private dimTo = 0; quality = 2;

  constructor(private canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.localClippingEnabled = true;
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.035).texture; pm.dispose();
    this.scene.environment = this.env; this.scene.environmentIntensity = 0.62;
    this.sun = new THREE.DirectionalLight("#fff1dc", 2.5); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.radius = 5; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.02;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -2.9; sc.right = sc.top = 2.9; sc.near = 1; sc.far = 18;
    const fill = new THREE.DirectionalLight("#ffd9c2", 0.55); fill.position.set(-4, 2, 3);
    this.scene.add(this.sun, this.sun.target, fill, this.root); this.root.add(this.stand, this.cake, this.deco, this.ghosts, this.candles);
    this.makeStand();
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 1, 14), glazeMat("#3a1a0e")); this.stream.visible = false; this.root.add(this.stream);
    this.resize(); this.raf = requestAnimationFrame(this.tick);
  }
  private makeStand() {
    const white = new THREE.MeshPhysicalMaterial({ color: "#fffaf2", roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }), gold = new THREE.MeshStandardMaterial({ color: "#e9b862", metalness: 1, roughness: 0.24 });
    const v = (l: [number, number][]) => new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(x, y)), 72);
    const plate = new THREE.Mesh(v([[0.0001, 0], [0.3, 0], [0.8, 0], [1.24, 0], [1.3, -0.012], [1.31, -0.04], [1.26, -0.065], [0.5, -0.085], [0.2, -0.12], [0, -0.12]]), white), foot = new THREE.Mesh(v([[0.14, -0.1], [0.11, -0.2], [0.13, -0.32], [0.11, -0.44], [0.17, -0.56], [0.42, -0.66], [0.6, -0.7], [0.62, -0.74], [0, -0.74]]), white), rim = new THREE.Mesh(new THREE.TorusGeometry(1.302, 0.014, 10, 90), gold);
    rim.rotation.x = Math.PI / 2; rim.position.y = -0.018; plate.receiveShadow = foot.receiveShadow = true; plate.castShadow = foot.castShadow = true;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.ShadowMaterial({ opacity: 0.2, color: "#3a1200" })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.745; floor.receiveShadow = true;
    const pn = plate.geometry.attributes.normal as THREE.BufferAttribute, pp = plate.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pn.count; i++) if (pp.getY(i) > -0.001) pn.setXYZ(i, 0, 1, 0);
    this.stand.add(plate, foot, rim, floor);
  }
  resize() {
    const w = this.canvas.clientWidth || 390, h = this.canvas.clientHeight || 700; this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.frame();
  }
  /** Room taken by the interface above and below, in pixels: the cake stands in what is left. */
  room(top: number, bottom: number) { this.pad = { top, bottom }; this.frame(); }

  /* ---------- building ---------- */
  private build(f: string, poly: P2[], y: number, seed: number): Layer {
    const fl = FL[f], g = new THREE.Group(), r = rng(seed * 131 + f.length * 7), a = r() * 6, b = r() * 6;
    const sponge = new THREE.Mesh(slab(poly, 0, SPONGE + 0.004, 0.032, (u) => 0.006 * Math.sin(u * TAU * 5 + a)), spongeMats(f));
    const cream = new THREE.Mesh(slab(poly, SPONGE - 0.014, H + 0.012, 0.045, (u) => 0.026 + 0.013 * Math.sin(u * TAU * 7 + a) + 0.009 * Math.sin(u * TAU * 17 + b)), creamMat(fl.cream));
    sponge.castShadow = cream.castShadow = true; sponge.receiveShadow = cream.receiveShadow = true; g.add(sponge, cream);
    if (fl.bit) {
      const total = area(poly) / Math.PI, n = Math.max(5, Math.round(BIT_COUNT[fl.bit] * Math.sqrt(total))), { at, out } = even(poly, n), m = new THREE.InstancedMesh(bitGeo(fl.bit), bitMat(fl.bit), n), o = new THREE.Object3D(), small = n > 40;
      for (let i = 0; i < n; i++) { const k = small ? -0.002 + r() * 0.03 : -0.012; o.position.set(at[i][0] + out[i][0] * k, SPONGE + CREAM * (0.38 + (r() - 0.5) * (small ? 0.8 : 0.3)), at[i][1] + out[i][1] * k); o.rotation.set((r() - 0.5) * 0.8, -Math.atan2(out[i][1], out[i][0]) + (r() - 0.5) * 0.5, (r() - 0.5) * 0.8); if (fl.bit === "banana") o.rotation.set(0.12, r() * 6, (r() - 0.5) * 0.2); const s = 0.82 + r() * 0.36; o.scale.set(s, s, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; g.add(m);
    }
    g.position.y = y; this.cake.add(g);
    return { f, poly, y, g, ty: y };
  }
  private drop(l: Layer) { this.cake.remove(l.g); l.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) m.geometry.dispose(); (m as unknown as THREE.InstancedMesh).dispose?.(); }); }
  get top() { return this.layers.length * H; }
  get poly(): P2[] { return this.layers.length ? this.layers[this.layers.length - 1].poly : circle(1); }
  clear() {
    this.layers.forEach((l) => this.drop(l)); this.layers = []; this.cake.clear(); if (this.move) { this.drop(this.move.l); this.move = null; }
    this.tops.forEach((t) => this.deco.remove(t.m)); this.tops = []; if (this.gz) { this.root.remove(this.gz.mesh); this.gz.mesh.geometry.dispose(); this.gz = null; } this.glaze = null; this.setName("");
    this.loose.forEach((l) => this.root.remove(l.m)); this.loose = []; this.rings.forEach((x) => this.root.remove(x.m)); this.rings = []; this.ghosts.clear(); this.candles.clear(); this.flames = []; this.dimTo = 0; snd.pour(false); this.stream.visible = false;
    if (this.cutting) { this.root.remove(this.cutting.slice); this.cutting.mats.forEach((m) => m.dispose()); this.cutting = null; }
    this.streak = 0; this.turn = null;
  }
  /** Put a finished cake (or one on its way) on the stand. */
  show(c: CakeSpec, missing = 0) {
    this.clear(); this.mode = "view"; c.layers.forEach((l, i) => this.layers.push(this.build(l.f, unpack(l.p), i * H, i + 1)));
    if (c.glaze) this.pourAll(c.glaze);
    c.tops.forEach((t) => this.put(t, 0, false)); if (c.name) this.setName(c.name);
    this.setGhosts(missing); this.auto = 0.28; this.frame(true);
  }
  setGhosts(n: number) {
    this.ghosts.clear();
    for (let i = 0; i < n; i++) {
      const y = this.top + i * H, m = new THREE.Mesh(slab(circle(1), 0.02, H - 0.02, 0.05), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.17, depthWrite: false })), e = new THREE.Mesh(new THREE.TorusGeometry(1, 0.009, 6, 80), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.85 }));
      m.position.y = y; e.rotation.x = Math.PI / 2; e.position.y = y + H - 0.02; this.ghosts.add(m, e);
    }
  }
  spec(): CakeSpec { return { layers: this.layers.map((l) => ({ f: l.f, p: Math.abs(area(l.poly) - area(circle(1))) < 0.002 && Math.hypot(...centre(l.poly)) < 0.004 ? undefined : packPoly(l.poly) })), glaze: this.glaze ?? undefined, tops: this.tops.map((t) => t.piece), name: this.name || undefined }; }

  /* ---------- the tower: one tap drops the layer ---------- */
  tower(flavours: string[], lesson: number, cb: (d: Drop) => void) { this.clear(); this.mode = "tower"; this.flavours = flavours; this.lesson = lesson; this.onDrop = cb; this.auto = 0; this.spin = this.spinV = 0; this.root.rotation.y = 0; this.layers.push(this.build(flavours[0], circle(1), 0, 1)); this.next(); this.frame(true); }
  /** One bought layer comes over the cake on the stand. */
  add(f: string, cb: (d: Drop) => void) { this.mode = "tower"; this.onDrop = cb; this.auto = 0; this.spinV = 0; this.spin = 0; this.ghosts.children.slice(0, 2).forEach((x) => (x.visible = false)); this.flavours = []; this.start(f, 0.85, 0.2, true); this.frame(); }
  private next() { const n = this.layers.length, f = this.flavours[n % this.flavours.length], easy = n < this.lesson; this.start(f, easy ? 0.95 : Math.min(1.35 + n * 0.055, 2.9), easy ? 0.17 : 0.075, false); }
  private start(f: string, speed: number, tol: number, real: boolean) { const n = this.layers.length, l = this.build(f, this.poly, this.top + 0.32, n + 1), axis = (n % 2) as 0 | 1; this.move = { l, axis, at: n % 4 < 2 ? -1.36 : 1.36, dir: n % 4 < 2 ? 1 : -1, fall: null, off: 0, speed, tol, real }; l.g.scale.set(0.001, 0.001, 0.001); }
  tap() { const m = this.move; if (!m || m.fall !== null || m.l.g.scale.x < 0.6) return; m.fall = 0; m.off = m.at; }
  private land() {
    const m = this.move!; this.move = null; const base = this.poly, y = this.top, dx = m.axis === 0 ? m.off : 0, dz = m.axis === 1 ? m.off : 0, n = this.layers.length;
    if (m.real || Math.abs(m.off) <= m.tol) {
      const o = m.real ? Math.max(-0.05, Math.min(0.05, m.off * 0.12)) : 0, clean = Math.abs(m.off) <= m.tol; let poly = base; this.drop(m.l); this.streak = clean ? this.streak + 1 : 0;
      if (!m.real && this.streak >= 3 && area(poly) < 3.05) { const c = centre(poly); poly = clip(poly.map(([a, b]) => [c[0] + (a - c[0]) * 1.09, c[1] + (b - c[1]) * 1.09] as P2), circle(1)); }
      if (m.real) poly = shift(circle(1), m.axis === 0 ? o : 0, m.axis === 1 ? o : 0);
      const l = this.build(m.l.f, poly, y, n + 1); this.layers.push(l); this.squash(l);
      if (clean) { this.wave(poly, y + 0.02, FL[l.f].cream); this.burst(poly, y + 0.04, l.f, 10); snd.perfect(m.real ? 4 : this.streak); buzz(this.streak > 2 ? [10, 26, 16] : 12, this.haptic); } else { snd.slice(); buzz(10, this.haptic); }
      this.shake = 0.035; this.after({ count: this.layers.length, perfect: clean, streak: this.streak, end: false }); return;
    }
    const at = shift(base, dx, dz), keep = clip(at, base);
    // less than half of it on the cake: it slides off, as a real one would
    if (keep.length < 3 || area(keep) < Math.max(0.12, area(base) * 0.5)) { this.streak = 0; m.l.g.position.y = y + 0.05; this.loose.push({ m: m.l.g, v: new THREE.Vector3(Math.sign(dx) * 1.1, 0.3, Math.sign(dz) * 1.1), w: new THREE.Vector3(Math.sign(dz) * 1.4, 0, -Math.sign(dx) * 1.4), life: 2.4 }); this.cake.remove(m.l.g); this.root.add(m.l.g); snd.lose(); buzz([50, 40, 70], this.haptic); this.onDrop?.({ count: n, perfect: false, streak: 0, end: true }); return; }
    this.drop(m.l); this.streak = 0; const l = this.build(m.l.f, keep, y, n + 1); this.layers.push(l); this.squash(l);
    const c = crescent(at, base);
    if (c) { const ce = centre(c), g = new THREE.Group(), a = new THREE.Mesh(prism(shift(c, -ce[0], -ce[1]), 0, SPONGE), spongeMats(m.l.f)[1]), b = new THREE.Mesh(prism(shift(c, -ce[0], -ce[1]), SPONGE, H), creamMat(FL[m.l.f].cream)); a.castShadow = b.castShadow = true; g.add(a, b); g.position.set(ce[0], y, ce[1]); this.root.add(g); this.loose.push({ m: g, v: new THREE.Vector3(Math.sign(dx) * 1.3, 0.6, Math.sign(dz) * 1.3), w: new THREE.Vector3(Math.sign(dz) * 2.6, 0.6, -Math.sign(dx) * 2.6), life: 2 }); }
    this.burst(keep, y + 0.05, m.l.f, 16); this.shake = 0.05; snd.slice(); buzz(10, this.haptic); this.after({ count: this.layers.length, perfect: false, streak: 0, end: false });
  }
  private after(d: Drop) { this.onDrop?.(d); if (this.flavours.length && this.mode === "tower") this.next(); this.frame(); }
  stop() { if (this.move) { this.drop(this.move.l); this.move = null; } }
  private squash(l: Layer) { l.g.userData.sq = 0; }
  private wave(poly: P2[], y: number, color: string) { const e = even(poly, 90), s = new THREE.Shape(e.at.map((p, i) => new THREE.Vector2(p[0] + e.out[i][0] * 0.06, -(p[1] + e.out[i][1] * 0.06)))); s.holes.push(new THREE.Path(e.at.map(([x, z]) => new THREE.Vector2(x, -z)))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#fff"), 0.7), transparent: true, depthWrite: false })); m.position.y = y; this.root.add(m); this.rings.push({ m, t: 0 }); }
  private burst(poly: P2[], y: number, f: string, n: number) { const e = even(poly, n), fl = FL[f]; for (let i = 0; i < n; i++) { const s = 0.02 + Math.random() * 0.035, m = new THREE.Mesh(CRUMB, i % 3 ? spongeMats(f)[1] : fl.bit ? bitMat(fl.bit) : creamMat(fl.cream)); m.scale.setScalar(s); m.position.set(e.at[i][0], y, e.at[i][1]); this.root.add(m); this.loose.push({ m, v: new THREE.Vector3(e.out[i][0] * (0.7 + Math.random()), 1 + Math.random() * 1.3, e.out[i][1] * (0.7 + Math.random())), w: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0), life: 1 }); } }

  /* ---------- glaze ---------- */
  private glazeMesh(color: string) {
    const A = 240, R = 27, g = new THREE.BufferGeometry(), idx: number[] = []; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((A + 1) * R * 3), 3));
    for (let i = 0; i < A; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; idx.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(idx);
    const m = new THREE.Mesh(g, glazeMat(color)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m);
    const r = rng(this.layers.length * 17 + 3), len = new Float32Array(A + 1), k = 15, room = Math.min(1, this.top / (H * 2)); const drips = Array.from({ length: k }, (_, i) => ({ a: ((i + (r() - 0.5) * 0.6) / k) * TAU, w: 0.052 + r() * 0.035, l: (0.12 + Math.pow(r(), 1.4) * 0.42) * room }));
    for (let i = 0; i < A; i++) { const t = (i / A) * TAU; let v = 0.06 * room + 0.012 * Math.sin(t * 9); for (const d of drips) { let x = Math.abs(t - d.a) % TAU; if (x > Math.PI) x = TAU - x; v += d.l * Math.exp(-Math.pow(x / d.w, 4)); } len[i] = v; } len[A] = len[0];
    return { mesh: m, len };
  }
  private flow(z: { mesh: THREE.Mesh; len: Float32Array }, p: number) {
    const A = 240, R = 27, pos = z.mesh.geometry.attributes.position as THREE.BufferAttribute, poly = this.poly, c = centre(poly), y0 = this.top + 0.006, spread = ease(Math.min(1, p / 0.55)), down = Math.max(0, (p - 0.5) / 0.5), T = 0.05;
    for (let i = 0; i <= A; i++) {
      const t = (i / A) * TAU, dx = Math.cos(t), dz = Math.sin(t), D = (reach(poly, c, dx, dz) + 0.012) * (spread < 1 ? spread * (1 + 0.05 * Math.sin(t * 5 + 1) * (1 - spread)) : 1), L = z.len[i] * down * (2 - down), over = down > 0;
      for (let j = 0; j < R; j++) {
        let r: number, y: number;
        if (j < 10) { r = (j / 10) * Math.max(0, D - T); y = y0 + T * (over ? 1 : 0.92); }
        else if (j < 15) { const a = ((j - 10) / 5) * Math.PI * 0.5; r = Math.max(0, D - T) + Math.sin(a) * T * 1.5; y = y0 + Math.cos(a) * T; if (!over) y = Math.max(y, y0); }
        else { const v = (j - 14) / 12, tip = v > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.8) / 0.2, 2))) : 1, fat = 0.034 + 0.02 * Math.exp(-Math.pow((v - 0.8) / 0.2, 2)) * Math.min(1, L * 4); r = D - T + T * 0.98 + fat * tip * (over ? 1 : 0.2) - (1 - tip) * 0.02; y = y0 - v * L; }
        pos.setXYZ(i * R + j, c[0] + dx * r, y, c[1] + dz * r);
      }
    }
    pos.needsUpdate = true; z.mesh.geometry.computeVertexNormals();
    const n = z.mesh.geometry.attributes.normal as THREE.BufferAttribute; for (let i = 0; i <= A; i++) for (let j = 0; j < 9; j++) n.setXYZ(i * R + j, 0.012 * Math.sin(i * 0.08 + j), 1, 0.012 * Math.cos(i * 0.05 + j)); for (let j = 0; j < R; j++) { const b = A * R + j; const v = new THREE.Vector3(n.getX(j) + n.getX(b), n.getY(j) + n.getY(b), n.getZ(j) + n.getZ(b)).normalize(); n.setXYZ(j, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  }
  private pourAll(id: string) { this.glaze = id; const z = this.glazeMesh(GLAZE[id]); this.flow(z, 1); this.gz = { ...z, p: 1, on: false, done: () => {}, ended: true }; }
  glazeStart(id: string, done: () => void) { if (this.gz) { this.root.remove(this.gz.mesh); this.gz.mesh.geometry.dispose(); } this.glaze = id; const z = this.glazeMesh(GLAZE[id]); this.flow(z, 0.001); this.gz = { ...z, p: 0, on: false, done, ended: false }; this.stream.material = glazeMat(GLAZE[id]); this.auto = 0; this.mode = "view"; this.frame(); }
  pour(on: boolean) { if (this.gz && !this.gz.ended) { this.gz.on = on; snd.pour(on); } }
  private get deckY() { return this.top + (this.glaze ? 0.052 : 0.012); }

  /* ---------- decorations: one touch makes a whole ring, so every cake comes out beautiful ---------- */
  private put(piece: TopPiece, wait: number, play = true) { const m = new THREE.Mesh(topGeo(piece.t), topMat(piece.t)); m.position.set(piece.x, this.deckY - 0.008, piece.z); m.rotation.y = piece.a; m.scale.setScalar(piece.s); m.castShadow = m.receiveShadow = true; this.deco.add(m); const now = performance.now() / 1000; this.tops.push({ piece, m, born: play ? now + wait : -1, from: this.deckY - 0.008 }); if (play) m.visible = false; }
  touch(px: number, py: number, t: Top): number {
    const b = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((px - b.left) / b.width) * 2 - 1, -((py - b.top) / b.height) * 2 + 1), this.cam);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.deckY), new THREE.Vector3()); if (!hit) return 0;
    this.root.worldToLocal(hit); const c = centre(this.poly); let x = hit.x - c[0], z = hit.z - c[1], d = Math.hypot(x, z); const size = TOP_SIZE[t], lim = reach(this.poly, c, x / (d || 1), z / (d || 1)); if (d > lim + 0.35) return 0;
    if (d > lim - size * 0.52) { const k = Math.max(0, lim - size * 0.52) / d; x *= k; z *= k; d *= k; }
    const n = d < size * 0.62 ? 1 : Math.max(3, Math.min(14, Math.floor((TAU * d) / (size * 1.12)))), a0 = Math.atan2(z, x); if (this.tops.length + n > 90) return 0;
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU, q = n === 1 ? 0 : d, l = Math.min(1, (reach(this.poly, c, Math.cos(a), Math.sin(a)) - size * 0.5) / (q || 1)), s = 0.94 + Math.random() * 0.14; this.put({ t, x: r3(c[0] + Math.cos(a) * q * Math.max(0, l)), z: r3(c[1] + Math.sin(a) * q * Math.max(0, l)), a: r3(t === "shard" ? -a + Math.PI / 2 : t === "rosette" ? 0 : Math.random() * TAU), s: r3(s) }, i * 0.045); setTimeout(() => !this.dead && snd.plop(i), 190 + i * 45); }
    buzz(8, this.haptic); return n;
  }
  undo(n: number) { this.tops.splice(-n).forEach((t) => this.deco.remove(t.m)); }

  setName(s: string) {
    this.name = s; if (this.topper) { this.root.remove(this.topper); this.topper = null; } if (!s) return;
    const c = document.createElement("canvas"); c.width = 1024; c.height = 256; const x = c.getContext("2d")!; let size = 190; x.textAlign = "center"; x.textBaseline = "middle"; const font = () => (x.font = `400 ${size}px Forum, "Times New Roman", serif`); font(); while (x.measureText(s).width > 960 && size > 60) { size -= 6; font(); }
    x.fillStyle = "#000"; x.fillRect(0, 0, 1024, 256); x.fillStyle = x.strokeStyle = "#fff"; x.lineWidth = 9; x.lineJoin = "round"; x.fillText(s, 512, 126); x.strokeText(s, 512, 126); const wide = Math.min(1000, x.measureText(s).width + 10); x.fillRect(512 - wide / 2, 126 + size * 0.36, wide, 9);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const mat = new THREE.MeshStandardMaterial({ color: "#ffd27a", metalness: 0.85, roughness: 0.3, emissive: "#a8680c", emissiveIntensity: 0.45, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.9 }), g = new THREE.Group(), k = Math.min(1.75, 1.05 / (wide / 1024));
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(k, k / 4), mat); m.position.set(0, 0.3 + (k / 4) * 0.36, i * 0.006); m.castShadow = i === 0; g.add(m); }
    const stick = new THREE.MeshStandardMaterial({ color: "#f3bd5b", metalness: 1, roughness: 0.25 }), half = (k * wide) / 1024 / 2; for (const s2 of [-0.6, 0.6]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), stick); m.position.set(half * s2, 0.1, 0.012); g.add(m); }
    const p = centre(this.poly); g.position.set(p[0], this.deckY + 0.02, p[1]); this.topper = g; this.root.add(g); this.frame();
  }

  /* ---------- a wish ---------- */
  light(n = 3) {
    this.candles.clear(); this.flames = []; const c = centre(this.poly), col = ["#ff6f61", "#ffd166", "#7ec8a9"];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.5, d = n === 1 ? 0 : 0.3, m = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 14), new THREE.MeshPhysicalMaterial({ color: col[i % 3], roughness: 0.4, clearcoat: 0.5 })), x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d; m.position.set(x, this.deckY + 0.2, z); m.castShadow = true; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), transparent: true, depthWrite: false, toneMapped: false })); s.position.set(x, this.deckY + 0.52, z); s.scale.set(0.17, 0.3, 1); const l = new THREE.PointLight("#ffa64a", 0.9, 3, 1.6); l.position.copy(s.position); this.candles.add(m, s, l); this.flames.push({ s, l, out: -1 }); }
    this.dimTo = 1; this.frame();
  }
  blow() { if (!this.flames.length || this.flames[0].out >= 0) return; this.flames.forEach((f, i) => (f.out = i * 0.09 + 0.001)); snd.blow(); this.dimTo = 0; }

  /* ---------- the slice ---------- */
  cut() {
    if (this.cutting) return; this.stop(); const c = centre(this.poly), ang = Math.PI / 2 - this.spin - 0.1, half = 0.42, slice = new THREE.Group(), mats: THREE.Material[] = [];
    // two walls of the wedge; what is on the inner side of both is the slice
    const planes = [new THREE.Plane(), new THREE.Plane()], mainPlanes = [new THREE.Plane(), new THREE.Plane()];
    const dress = (m: THREE.Material, own: boolean) => { const k = m.clone(); k.clippingPlanes = own ? planes : mainPlanes; k.clipIntersection = !own; k.clipShadows = true; mats.push(k); return k; };
    const bodies: THREE.Mesh[] = []; this.cake.traverse((o) => { if ((o as THREE.Mesh).isMesh) bodies.push(o as THREE.Mesh); }); if (this.gz) bodies.push(this.gz.mesh);
    this.cake.updateMatrixWorld(true);
    for (const b of bodies) { const list = Array.isArray(b.material) ? b.material : [b.material], twin = b.clone(); twin.material = Array.isArray(b.material) ? list.map((m) => dress(m, true)) : dress(b.material, true); if (b.parent !== this.root) twin.position.y += b.parent!.position.y; b.material = Array.isArray(b.material) ? list.map((m) => dress(m, false)) : dress(b.material, false); slice.add(twin); }
    for (const t of this.tops) { let a = Math.atan2(t.piece.z - c[1], t.piece.x - c[0]) - ang; a = Math.atan2(Math.sin(a), Math.cos(a)); const d = Math.hypot(t.piece.x - c[0], t.piece.z - c[1]); if (d > 0.2 && Math.abs(a) < half) slice.add(t.m); }
    if (this.gz) mats.push(glazeMat(GLAZE[this.glaze!]).clone());
    for (const s of [-1, 1]) for (let i = 0; i < this.layers.length; i++) {
      const l = this.layers[i], a = ang + s * half, D = reach(l.poly, c, Math.cos(a), Math.sin(a)); if (D < 0.05) continue;
      const g = new THREE.PlaneGeometry(D, H); g.translate(D / 2, H / 2, 0); const uv = g.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * D * 0.86);
      for (const own of [true, false]) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: cutTex(l.f), roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.8 })); mats.push(m.material as THREE.Material); m.position.set(c[0], l.y, c[1]); m.rotation.y = -a; m.receiveShadow = true; (own ? slice : this.cake).add(m); }
      if (i === this.layers.length - 1 && this.glaze) { const gg = new THREE.PlaneGeometry(D, 0.05); gg.translate(D / 2, this.top + 0.03, 0); for (const own of [true, false]) { const m = new THREE.Mesh(gg, glazeMat(GLAZE[this.glaze])); m.position.set(c[0], 0, c[1]); m.rotation.y = -a; (own ? slice : this.cake).add(m); } }
    }
    this.root.add(slice); this.cutting = { t: 0, ang, slice, planes, mainPlanes, mats, c }; this.auto = 0; this.turn = this.spin + 1.02; snd.knife(); buzz([14, 60, 20], this.haptic); this.frame();
  }
  private carve(dt: number) {
    const k = this.cutting!; k.t = Math.min(1, k.t + dt / 1.1); const e = ease(Math.max(0, (k.t - 0.25) / 0.75)), d = e * 0.72, sx = Math.cos(k.ang), sz = Math.sin(k.ang), half = 0.42; k.slice.position.set(sx * d, 0, sz * d);
    this.root.updateMatrixWorld(); const q = new THREE.Matrix3().getNormalMatrix(this.root.matrixWorld);
    [-1, 1].forEach((s, i) => { const a = k.ang + s * half, n = new THREE.Vector3(-Math.sin(a) * -s, 0, Math.cos(a) * -s).applyMatrix3(q).normalize(), p = this.root.localToWorld(new THREE.Vector3(k.c[0] + sx * d, 0, k.c[1] + sz * d)), o = this.root.localToWorld(new THREE.Vector3(k.c[0], 0, k.c[1])); k.planes[i].setFromNormalAndCoplanarPoint(n, p); k.mainPlanes[i].setFromNormalAndCoplanarPoint(n.clone().negate(), o); });
  }

  /* ---------- camera, touch, time ---------- */
  frame(now = false) {
    const w = this.canvas.clientWidth || 390, h = this.canvas.clientHeight || 700, tan = Math.tan((this.cam.fov * Math.PI) / 360), free = Math.max(0.3, (h - this.pad.top - this.pad.bottom) / h), W = this.want;
    if (this.mode === "tower") { const c = centre(this.poly), n = this.layers.length; W.pitch = 0.56; W.dist = Math.max(3.5 / (2 * tan * (w / h)), 5.2 / (2 * tan)); W.y = Math.max(0.15, this.top - (n > 4 ? 0.75 : 0.35)); W.x = n > 4 ? c[0] * 0.5 : 0; W.z = n > 4 ? c[1] * 0.5 : 0; }
    else {
      const up = this.top + (this.ghosts.children.length / 2) * H + (this.topper ? 0.62 : this.tops.length ? 0.2 : 0.05), low = -0.78, tall = up - low, tops = this.mode === "tops"; W.pitch = tops ? 0.86 : tall > 5 ? 0.24 : this.cutting ? 0.4 : 0.34;
      const wide = (this.cutting ? 3.5 : 2.95) / (2 * tan * (w / h)), high = (tall * Math.cos(W.pitch) + 2.3 * Math.sin(W.pitch)) / (2 * tan * free); W.dist = tops ? Math.max(2.7 / (2 * tan * (w / h)), 7) : Math.max(wide, high); W.x = W.z = 0; W.y = tops ? this.top : (up + low) / 2 + (this.cutting ? 0.02 : 0);
    }
    const shiftPx = (this.pad.bottom - this.pad.top) / 2; this.cam.setViewOffset(w, h, 0, shiftPx, w, h);
    if (now) { this.camY = W.y; this.camX = W.x; this.camZ = W.z; this.dist = W.dist; this.pitch = W.pitch; }
  }
  down(x: number) { this.drag = { x, moved: 0 }; }
  dragTo(x: number) { if (!this.drag || this.mode === "tower") return; const d = x - this.drag.x; this.drag.x = x; this.drag.moved += Math.abs(d); this.spin += d * 0.009; this.spinV = d * 0.5; }
  /** True when it was a tap, not a turn. */
  up() { const t = !!this.drag && this.drag.moved < 8; this.drag = null; return t; }
  private tick = (ms: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.tick); const now = ms / 1000, dt = Math.min(0.034, this.last ? now - this.last : 0.016); this.last = now; if (document.hidden || this.paused) { this.slow = 0; return; } this.pace(dt); this.step(dt, performance.now() / 1000); this.draw();
  };
  private step(dt: number, now: number) {
    const m = this.move;
    if (m) {
      const s = Math.min(1, m.l.g.scale.x + dt * 6); m.l.g.scale.set(s, s, s);
      if (m.fall === null) { m.at += m.dir * m.speed * dt; if (m.at > 1.36) { m.at = 1.36; m.dir = -1; } else if (m.at < -1.36) { m.at = -1.36; m.dir = 1; } m.l.g.position.set(m.axis === 0 ? m.at : 0, this.top + 0.3, m.axis === 1 ? m.at : 0); }
      else { m.fall += dt / 0.11; m.l.g.position.y = this.top + 0.3 * (1 - Math.min(1, m.fall * m.fall)); if (m.fall >= 1) this.land(); }
    }
    for (const l of this.layers) { const u = l.g.userData; if (u.sq !== undefined) { u.sq += dt / 0.34; const t = Math.min(1, u.sq), k = Math.sin(t * Math.PI * 2.2) * Math.pow(1 - t, 1.6); l.g.scale.set(1 + k * 0.035, 1 - k * 0.2, 1 + k * 0.035); if (t >= 1) { l.g.scale.set(1, 1, 1); delete u.sq; } } }
    for (let i = this.loose.length - 1; i >= 0; i--) { const o = this.loose[i]; o.life -= dt; o.v.y -= 9.5 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += o.w.x * dt; o.m.rotation.y += o.w.y * dt; o.m.rotation.z += o.w.z * dt; if (o.life <= 0) { this.root.remove(o.m); this.loose.splice(i, 1); } }
    for (let i = this.rings.length - 1; i >= 0; i--) { const o = this.rings[i]; o.t += dt / 0.5; const s = 1 + ease(Math.min(1, o.t)) * 0.24; o.m.scale.set(s, 1, s); (o.m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - o.t); if (o.t >= 1) { this.root.remove(o.m); o.m.geometry.dispose(); this.rings.splice(i, 1); } }
    const z = this.gz; if (z && !z.ended) { this.stream.visible = z.on && z.p < 0.86; if (z.on || z.p > 0.8) { z.p = Math.min(1, z.p + dt / 2.1); this.flow(z, z.p); if (z.p >= 0.86) snd.pour(false); if (z.p >= 1) { z.ended = true; this.stream.visible = false; z.done(); } } const c = centre(this.poly); this.stream.scale.set(1 + 0.12 * Math.sin(now * 21), 2.6, 1 + 0.12 * Math.cos(now * 17)); this.stream.position.set(c[0], this.top + 1.33, c[1]); }
    for (const t of this.tops) if (t.born >= 0) { const k = (now - t.born) / 0.2; if (k < 0) continue; t.m.visible = true; if (k < 1) t.m.position.y = t.from + 1.1 * (1 - k * k); else { const b = Math.min(1, (k - 1) / 1.6), q = Math.sin(b * Math.PI * 2) * (1 - b) * 0.22; t.m.position.y = t.from; t.m.scale.set(t.piece.s * (1 + q * 0.6), t.piece.s * (1 - q), t.piece.s * (1 + q * 0.6)); if (b >= 1) { t.m.scale.setScalar(t.piece.s); t.born = -1; } } }
    for (const f of this.flames) { if (f.out < 0) { const k = 1 + 0.12 * Math.sin(now * 13 + f.s.position.x * 9) + 0.07 * Math.sin(now * 31); f.s.scale.set(0.16 / k, 0.29 * k, 1); f.l.intensity = 0.8 * k; } else { f.out += dt; const k = Math.max(0, 1 - (f.out - 0.1) * 4); f.s.scale.set(0.16 * k, 0.29 * k, 1); f.l.intensity = 0.8 * k; } }
    this.dim += (this.dimTo - this.dim) * Math.min(1, dt * 3.2); this.r.toneMappingExposure = 1 - this.dim * 0.6;
    if (this.drag) this.turn = null; if (this.turn !== null) { this.spin += (this.turn - this.spin) * Math.min(1, dt * 2.2); } else if (!this.drag) { this.spin += (this.auto + this.spinV) * dt; this.spinV *= Math.pow(0.05, dt); } if (this.mode === "tower") this.spin += (Math.round(this.spin / TAU) * TAU - this.spin) * Math.min(1, dt * 5);
    this.root.rotation.y = this.spin; if (this.topper) this.topper.rotation.y = -this.spin; if (this.cutting) this.carve(dt);
    const k = Math.min(1, dt * 4.2), W = this.want; this.camY += (W.y - this.camY) * k; this.camX += (W.x - this.camX) * k; this.camZ += (W.z - this.camZ) * k; this.dist += (W.dist - this.dist) * k; this.pitch += (W.pitch - this.pitch) * k; this.shake *= Math.pow(0.0008, dt);
    const yaw = this.mode === "tower" ? Math.PI / 4 : Math.PI / 2, yw = (this.yaw += (yaw - this.yaw) * k), q = Math.cos(this.pitch) * this.dist; this.cam.position.set(this.camX + Math.cos(yw) * q, this.camY + Math.sin(this.pitch) * this.dist - this.shake, this.camZ + Math.sin(yw) * q); this.cam.lookAt(this.camX, this.camY - this.shake, this.camZ);
    const sy = this.mode === "tower" ? this.top : Math.min(this.top, 1.2); this.sun.target.position.set(0, sy - 0.4, 0); this.sun.position.set(-2.6, sy + 6.2, 3.4 + (this.mode === "tower" ? -5 : 0)); const deep = this.mode === "tower" ? 11 : 99; this.layers.forEach((l, i) => (l.g.visible = this.layers.length - i <= deep));
  }
  /** A weak phone gets a lighter picture instead of a jerky one. */
  private slow = 0; private seen = 0;
  private pace(dt: number) { if (this.quality <= 1 || ++this.seen < 30) return; this.slow = dt > 0.026 ? this.slow + 1 : Math.max(0, this.slow - 0.5); if (this.slow < 40) return; this.slow = 0; this.quality = this.quality > 1.5 ? 1.4 : 1; if (this.quality === 1) { this.sun.shadow.mapSize.set(512, 512); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.resize(); }
  get cost() { return { calls: this.r.info.render.calls, tris: this.r.info.render.triangles, quality: this.quality }; }
  private yaw = Math.PI / 2; private turn: number | null = null;
  private draw() { this.r.render(this.scene, this.cam); }
  /** For tests and still pictures: run the clock by hand. */
  run(sec: number) { for (let t = 0; t < sec; t += 1 / 60) this.step(1 / 60, performance.now() / 1000 + 9); this.draw(); }
  /** A picture to send: the cake on its colours, with words. */
  async photo(bg: [string, string], title: string, sub: string): Promise<Blob | null> {
    const W = 1080, Hh = 1350, was = this.pad; this.pad = { top: 0, bottom: 0 }; this.r.setPixelRatio(1); this.r.setSize(W, Hh, false); this.cam.aspect = W / Hh; this.cam.updateProjectionMatrix(); this.cam.clearViewOffset(); const pos = this.cam.position.clone(), tan = Math.tan((this.cam.fov * Math.PI) / 360), up = this.top + (this.topper ? 0.62 : 0.2), tall = up + 0.78, d = Math.max((this.cutting ? 4.5 : 2.9) / (2 * tan * this.cam.aspect), (tall * 0.94 + 0.8) / (2 * tan * 0.76)), y = (up - 0.78) / 2;
    this.cam.position.set(0, y + Math.sin(0.34) * d, Math.cos(0.34) * d); this.cam.lookAt(0, y, 0); this.cam.updateMatrixWorld(); this.r.render(this.scene, this.cam);
    const c = document.createElement("canvas"); c.width = W; c.height = Hh; const x = c.getContext("2d")!, g = x.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, Hh); x.drawImage(this.canvas, 0, 40, W, Hh);
    const face = getComputedStyle(this.canvas).fontFamily; x.fillStyle = "#fff"; x.textAlign = "center"; x.font = `900 78px ${face}`; let s = 78; while (x.measureText(title).width > 980 && s > 40) { s -= 4; x.font = `900 ${s}px ${face}`; } x.fillText(title, W / 2, 118); x.font = `700 36px ${face}`; x.fillText(sub, W / 2, Hh - 60);
    this.cam.position.copy(pos); this.pad = was; this.resize(); this.draw(); return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92));
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); snd.pour(false); this.clear(); this.env.dispose(); forget(); this.r.dispose(); flame = null; }
}
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const CRUMB = new THREE.DodecahedronGeometry(1, 0);
let flame: THREE.CanvasTexture | null = null;
function flameTex() { if (flame) return flame; const c = document.createElement("canvas"); c.width = 64; c.height = 128; const x = c.getContext("2d")!; const g = x.createRadialGradient(32, 86, 2, 32, 74, 56); g.addColorStop(0, "#fffbe0"); g.addColorStop(0.25, "#ffd768"); g.addColorStop(0.55, "rgba(255,140,40,.55)"); g.addColorStop(1, "rgba(255,90,10,0)"); x.fillStyle = g; x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(60, 56, 62, 88, 32, 122); x.bezierCurveTo(2, 88, 4, 56, 32, 2); x.fill(); flame = new THREE.CanvasTexture(c); return flame; }
