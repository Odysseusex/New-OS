"""Raw pictures -> webp + art.json. Safe for several people at once. See art/TOOLS.md.
  pack.py plot  <name> <cells> [--glow] [--roof 350-22] [--limit .06] [--from raw] [--flat .5]
  pack.py thing <name> (--wide PX | --tall PX) [--cells 1] [--base X,Y] [--glow] [--from raw]
  pack.py frames <name> (--wide PX | --tall PX) --from raw1 raw2 ... [--cells 1] [--each]
  pack.py alias <name> <like> <cells> <density>      the same file for another square
  pack.py drop  <name> ...
PX = packed pixels; 128 = one cell = 64 css px at zoom 1."""
import sys, argparse
from kit import *
from fit import fit

def glow(a, name, M=None):
    """White where glass is (alpha), with a soft halo. Glass = the clear pale blue of the style; marks.json: glass {hue, sat, val, no: [polygons], add: [polygons]}, lamps [[x, y, r], ...] in raw px."""
    m = marks(name); g = m.get("glass", {}); h, s, v = hsv(a); al = a[..., 3] > 200
    h0, h1 = g.get("hue", [190, 226]); s0, s1 = g.get("sat", [.13, .62]); hit = al & (h > h0) & (h < h1) & (s > s0) & (s < s1) & (v > g.get("val", .62))
    if g.get("no"): hit &= ~inside(hit.shape, g["no"])
    hit = nd.binary_closing(nd.binary_opening(hit, iterations=1), iterations=2) & al; hit = blobs(hit, g.get("least", 260)) if hit.any() else hit
    if g.get("add"): hit |= inside(hit.shape, g["add"]) & al
    w = nd.gaussian_filter(hit.astype(np.float32), 1.2)
    if g.get("haze"): w = np.maximum(w, nd.gaussian_filter(inside(hit.shape, g["haze"]).astype(np.float32), 5) * .42)
    halo = nd.gaussian_filter(hit.astype(np.float32), 16) * .9
    yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
    for x, y, r in m.get("lamps", []):
        d = np.hypot(xx - x, yy - y) / r; w = np.maximum(w, np.clip(1.5 - d * 1.5, 0, 1)); halo = np.maximum(halo, np.exp(-(d / 2.2) ** 2) * .55)
    return np.clip(np.maximum(w, halo), 0, 1) * (a[..., 3] / 255), hit

def roof(a, name, hue):
    """The roof in grey over the roof itself: multiplied by a colour it becomes a roof of that colour. marks.json: roof {hue, sat, no, add}."""
    m = marks(name).get("roof", {}); h0, h1 = m.get("hue", hue); h, s, v = hsv(a); al = a[..., 3] > 120
    band = (h >= h0) & (h <= h1) if h0 <= h1 else (h >= h0) | (h <= h1)
    hit = al & band & (s > m.get("sat", .5))
    if m.get("no"): hit &= ~inside(hit.shape, m["no"])
    hit = nd.binary_closing(blobs(nd.binary_opening(hit, iterations=1), m.get("least", 5000)), iterations=7)
    if m.get("no"): hit &= ~inside(hit.shape, m["no"])
    if m.get("add"): hit |= inside(hit.shape, m["add"])
    hit = nd.binary_fill_holes(hit) & al if not m.get("no") else hit & al
    lum = (a[..., 0] * .3 + a[..., 1] * .5 + a[..., 2] * .2); mean = lum[hit].mean(); g = np.clip(255 * .74 * (lum / mean) ** .85, 0, 255)
    return g, nd.gaussian_filter(hit.astype(np.float32), .9) * (a[..., 3] / 255)

def white(al, rgb=255.):
    o = np.empty(al.shape + (4,), np.float32); o[..., :3] = rgb if np.isscalar(rgb) else rgb[..., None]; o[..., 3] = al * 255; return o

def save(name, pic, anchor, cells, extra=None, sheets=(), density=DENSITY):
    h, w = pic.shape[:2]; entry = dict(file="", w=w, h=h, ax=round(float(anchor[0]), 1), ay=round(float(anchor[1]), 1), size=cells, density=density)
    entry["mask"] = bits(pic)
    if extra: entry.update(extra)
    with lock():
        f, n = write(name, image(bleed(pic))); entry["file"] = f; total = n
        for key, p in sheets:
            f, n = write(name + "-" + key, image(p), 80); entry[key] = f; total += n
        merge({name: entry})
    print(f"{name}: {w}x{h}, anchor {entry['ax']},{entry['ay']}, {total / 1024:.0f} KB", {k: v for k, v in entry.items() if k in ("at", "skew", "glow", "roof")})

def points(name, M):
    at = marks(name).get("at")
    return {"at": {k: [round(float(c), 1) for c in M @ np.array([*p, 1])] for k, p in at.items()}} if at else {}

def parts(a, name, src, M, size, o):
    s = []
    if (o.glow or "glass" in marks(src)) and glow(a, src)[0].max() > .1: s.append(("glow", white(np.clip(warp(white(glow(a, src)[0]), M, size)[..., 3] / 255, 0, 1))))
    if o.roof or "roof" in marks(src):
        g, al = roof(a, src, o.roof); q = warp(white(al, g), M, size); s.append(("roof", sharpen(q)))
    return s

def plot(o):
    src = o.src[0] if o.src else o.name; pic, an, M, rep = fit(src, o.cells, limit=o.limit); a = load(src)
    if o.density != DENSITY: raise SystemExit("plots are packed at 128 px a cell")
    save(o.name, pic, an, o.cells, points(src, M), parts(a, o.name, src, M, (pic.shape[1], pic.shape[0]), o))

def foot(a):
    """Where a free thing stands: the middle of its lowest part."""
    ys, xs = np.where(a[..., 3] > 140); y = ys.max(); H = y - ys.min(); low = ys > y - max(4, H * .06); return (xs[low].min() + xs[low].max()) / 2, float(y)

def scale(o, w, h): return o.wide / w if o.wide else o.tall / h

def thing(o):
    """Stands in the middle of its square; the anchor is the bottom corner of that square, often below the picture."""
    src = o.src[0] if o.src else o.name; a = lawn(load(src)); ys, xs = np.where(a[..., 3] > 0); k = scale(o, np.ptp(xs) + 1, np.ptp(ys) + 1); m = marks(src)
    bx, by = o.base or m.get("base") or foot(a); x0, y0 = xs.min() * k - 2, ys.min() * k - 2; M = np.array([[k, 0, -x0], [0, k, -y0]]); size = (int(np.ceil(np.ptp(xs) * k + 5)), int(np.ceil(np.ptp(ys) * k + 5)))
    pic = sharpen(warp(a, M, size))
    if o.feather:   # the foot melts into the lawn
        d = nd.distance_transform_edt(np.pad(pic[..., 3] > 30, 1))[1:-1, 1:-1]; low = np.clip((np.arange(size[1]) / size[1] - .5) / .15, 0, 1)[:, None]; pic[..., 3] *= 1 - low * (1 - np.clip(d / o.feather, 0, 1) ** 1.3)
    save(o.name, pic, (bx * k - x0, by * k - y0 + (0 if o.skew or o.pin else o.cells * 64 * o.density * K / 2) - o.sink), o.cells, {**points(src, M), **({"skew": o.skew} if o.skew else {})}, parts(a, o.name, src, M, size, o), o.density)

def frames(o):
    """One file, entries name:0, name:1 ...; all frames at one scale; --each puts every frame on its own feet, else they keep their place in the sheet's cells."""
    A = [load(s) for s in o.src]; box = [np.where(a[..., 3] > 0) for a in A]
    if o.each: F = [foot(a) for a in A]
    else: f = [foot(a) for a in A]; F = [(float(np.median([p[0] for p in f])), max(p[1] for p in f))] * len(A)
    L = max(f[0] - b[1].min() for f, b in zip(F, box)); R = max(b[1].max() - f[0] for f, b in zip(F, box)); T = max(f[1] - b[0].min() for f, b in zip(F, box)); D = max(0, max(b[0].max() - f[1] for f, b in zip(F, box)))
    k = scale(o, np.median([np.ptp(b[1]) for b in box]) + 1, np.median([np.ptp(b[0]) for b in box]) + 1); w = int(np.ceil((L + R) * k)) + 4; h = int(np.ceil((T + D) * k)) + 4; w += w % 2; h += h % 2
    cols = min(len(A), o.cols); rows = -(-len(A) // cols); page = np.zeros((rows * h, cols * w, 4), np.float32); ent = {}
    for i, (a, f) in enumerate(zip(A, F)):
        M = np.array([[k, 0, L * k + 2 - f[0] * k], [0, k, T * k + 2 - f[1] * k]]); p = sharpen(warp(a, M, (w, h))); x, y = i % cols * w, i // cols * h; page[y:y + h, x:x + w] = p
        ent[f"{o.name}:{i}"] = dict(file="", w=w, h=h, x=x, y=y, ax=round(float(L * k + 2), 1), ay=round(float(T * k + 2 + o.cells * PX * K / 2 - o.sink), 1), size=o.cells, density=DENSITY)
    with lock():
        f, n = write(o.name, image(bleed(page)))
        for e in ent.values(): e["file"] = f
        merge(ent, [q for q in index() if q.startswith(o.name + ":")])
    print(o.name, len(A), "frames", w, "x", h, f"{n / 1024:.0f} KB")

def alias(name, like, cells, density):
    """A second entry on the same file: the same picture for another square."""
    with lock():
        d = index(); merge({name: {**d[like], "size": cells, "density": density}})
    print(name, "=", like, cells)

def drop(names):
    with lock():
        d = index(); gone = []
        for n in names:
            for q in [q for q in d if q == n or q.startswith(n + ":")]:
                for key in ("file", "glow", "roof"):
                    f = d[q].get(key); p = f and os.path.join(OUT, f)
                    if p and os.path.exists(p): os.remove(p)
                gone.append(q); print("dropped", q)
        merge({}, gone)

if __name__ == "__main__":
    if sys.argv[1:2] == ["drop"]: drop(sys.argv[2:]); raise SystemExit
    if sys.argv[1:2] == ["alias"]: alias(sys.argv[2], sys.argv[3], int(sys.argv[4]), float(sys.argv[5])); raise SystemExit
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument("what", choices=["plot", "thing", "frames"]); p.add_argument("name"); p.add_argument("n", nargs="?", type=int)
    p.add_argument("--cells", type=int, default=None); p.add_argument("--from", dest="src", nargs="+"); p.add_argument("--wide", type=float); p.add_argument("--tall", type=float); p.add_argument("--glow", action="store_true")
    p.add_argument("--roof", type=lambda s: [float(x) for x in s.split("-")]); p.add_argument("--limit", type=float, default=.06); p.add_argument("--base", type=lambda s: [float(x) for x in s.split(",")]); p.add_argument("--each", action="store_true"); p.add_argument("--cols", type=int, default=8)
    p.add_argument("--sink", type=float, default=0, help="packed px the thing stands lower than the middle of its square"); p.add_argument("--density", type=float, default=DENSITY); p.add_argument("--feather", type=float, default=0, help="packed px over which the lower edge fades into the lawn"); p.add_argument("--pin", action="store_true", help="the anchor is --base itself: a part that sits on a named point of another picture"); p.add_argument("--skew", type=lambda s: [float(x) for x in s.split(",")], help="drawn flat, laid on a wall by code; the anchor is --base")
    o = p.parse_args(); o.cells = o.cells or o.n or 1; {"plot": plot, "thing": thing, "frames": frames}[o.what](o)
