# The ground of the town's map, painted by code: seamless squares of 512 px, one below the other in one webp.
# python3 tools/town-art/ground.py   (from apps/web)   ->  public/site/app/igra/town/ground.webp
# The drawn squares g-grass, g-earth, g-stone, g-tile, g-water, g-sand of art.json (grounds.py) win over the ones painted here.
import sys, os, math, random, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates

N, S = 512, 3
M = N * S
OUT = "public/site/app/igra/town/ground.webp"
ART = json.load(open("src/app/app/igra/town/art.json"))
ORDER = ["grass", "meadow", "wheat", "earth", "stone", "tile", "water", "noise", "sand"]
rnd = random.Random(7)
rng = np.random.default_rng(7)


def soft(sig, n=N, seed=None):
    "seamless noise, mean 0, about -1..1"
    g = np.random.default_rng(seed) if seed is not None else rng
    a = gaussian_filter(g.standard_normal((n, n)), sig, mode="wrap")
    return a / (2.2 * a.std())


def hexc(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def mix(a, b, t):
    return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))


def flat(stops, t):
    "colour ramp over an array t in 0..1"
    c = np.array([hexc(s) for s in stops])
    x = np.clip(t, 0, 1) * (len(c) - 1)
    i = np.minimum(x.astype(int), len(c) - 2)
    f = (x - i)[..., None]
    return c[i] * (1 - f) + c[i + 1] * f


class Wrap:
    "draws on a torus: a shape near an edge is drawn on the other side too"

    def __init__(self, im):
        self.im, self.d = im, ImageDraw.Draw(im)

    def poly(self, pts, fill):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        for dx in (-M, 0, M):
            if max(xs) + dx < 0 or min(xs) + dx > M:
                continue
            for dy in (-M, 0, M):
                if max(ys) + dy < 0 or min(ys) + dy > M:
                    continue
                self.d.polygon([(x + dx, y + dy) for x, y in pts], fill=fill)

    def dot(self, x, y, rx, ry, fill):
        for dx in (-M, 0, M):
            for dy in (-M, 0, M):
                if -rx < x + dx < M + rx and -ry < y + dy < M + ry:
                    self.d.ellipse((x + dx - rx, y + dy - ry, x + dx + rx, y + dy + ry), fill=fill)


def blade(w, x, y, h, lean, wide, dark, light):
    "one blade: a bent sliver, the lit half lighter"
    pts_l, pts_r = [], []
    for k in range(5):
        t = k / 4
        cx, cy = x + lean * t * t, y - h * t
        r = wide * (1 - t) ** 0.8 / 2
        pts_l.append((cx - r, cy))
        pts_r.append((cx + r, cy))
    w.poly(pts_l + pts_r[::-1], dark)
    mid = [((a[0] + b[0]) / 2, a[1]) for a, b in zip(pts_l, pts_r)]
    w.poly(pts_l + mid[::-1], light)


def tufts(base, count, hmin, hmax, wide, shades, patch, strength):
    "a carpet of tufts over a soft ground; patch = seamless 0..1 map that picks the shade"
    im = Image.fromarray(base.astype("uint8")).resize((M, M), Image.BICUBIC)
    w = Wrap(im)
    ys = sorted(rnd.random() * M for _ in range(count))
    for y in ys:
        x = rnd.random() * M
        p = patch[int(y / S) % N, int(x / S) % N]
        k = min(len(shades) - 1, max(0, int(p * len(shades) + rnd.uniform(-0.7, 0.7))))
        dark, light = shades[k]
        under = tuple(int(v) for v in base[int(y / S) % N, int(x / S) % N])
        dark, light = mix(under, dark, strength), mix(under, light, strength)
        n = rnd.choice((2, 3, 3, 4))
        for b in range(n):
            s = (b - (n - 1) / 2) / max(1, n - 1)
            h = rnd.uniform(hmin, hmax) * (1 - 0.35 * abs(s)) * S
            blade(w, x + s * 5 * S, y, h, s * h * 0.75 + rnd.uniform(-2, 2) * S, wide * S, dark, light)
    return im


def done(im):
    return np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float)


G = lambda *h: [tuple(int(v) for v in hexc(x)) for x in h]


def drawn(name):
    "the picture from the model, its tone brought to the town's"
    e = ART.get(f"g-{name}")
    if not e:
        return None
    a = np.asarray(Image.open("public/site/app/igra/town/" + e["file"]).convert("RGB").resize((N, N), Image.LANCZOS)).astype(float)
    if name == "stone":  # the greys warmer, so the street belongs to the bakery's yard
        g = a.mean(-1, keepdims=True)
        a = (g + (a - g) * 0.75) * np.array([0.985, 0.94, 0.88])
    if name == "grass":
        # a few thicker tufts in loose groups, so the lawn has something for the eye when one comes close
        t = np.clip(0.5 + soft(24, seed=71) * 0.8, 0, 1)
        im = Image.fromarray(np.clip(a * np.array([1.03, 1.0, 1.06]), 0, 255).astype("uint8")).resize((M, M), Image.BICUBIC)
        w = Wrap(im)
        for _ in range(2400):
            x, y = rnd.random() * M, rnd.random() * M
            if t[int(y / S) % N, int(x / S) % N] < rnd.uniform(0.35, 0.95):
                continue
            dark, light = rnd.choice([((92, 166, 30), (142, 208, 58)), ((104, 178, 34), (160, 220, 72)), ((84, 156, 30), (128, 198, 52))])
            for b in (-1, 0, 1):
                h = rnd.uniform(6, 12) * (1 if b == 0 else 0.72) * S
                blade(w, x + b * 1.6 * S, y, h, b * h * 0.42 + rnd.uniform(-1, 1) * S, 2.5 * S, dark, light)
        for _ in range(16):
            x, y = rnd.random() * M, rnd.random() * M
            for _ in range(rnd.choice((1, 2, 3))):
                flower(w, x + rnd.gauss(0, 7) * S, y + rnd.gauss(0, 5) * S, rnd.uniform(1.7, 2.3) * S, (255, 253, 240), (255, 205, 70))
        a = done(im)
    if name == "water":
        a = a * np.array([0.98, 0.97, 0.97])
    return a


def sand():
    return earth() * np.array([1.1, 1.08, 1.0])


def grass():
    p = soft(46, seed=1) * 0.5 + soft(16, seed=2) * 0.28
    t = np.clip(0.5 + p * 0.5, 0, 1)
    base = flat(["#6bab2b", "#7cbd33", "#8ac93b"], t)
    sh = [G("#5f9f27", "#7dbb35"), G("#69ab2b", "#8ac83d"), G("#74b72f", "#98d247"), G("#7dbf34", "#a5da52")]
    im = tufts(base, 5200, 5, 10, 2.6, sh, t, 0.62)
    w = Wrap(im)
    for _ in range(26):  # a few leaves of clover
        x, y = rnd.random() * M, rnd.random() * M
        for a in (90, 210, 330):
            r = math.radians(a + rnd.uniform(-12, 12))
            w.dot(x + math.cos(r) * 2.1 * S, y + math.sin(r) * 1.5 * S, 1.9 * S, 1.4 * S, (92, 170, 52))
    a = done(im)
    return a * 0.8 + gaussian_filter(a, (5, 5, 0), mode="wrap") * 0.2


def flower(w, x, y, r, petals, heart, n=5):
    for k in range(n):
        a = 2 * math.pi * k / n + 0.3
        w.dot(x + math.cos(a) * r * 0.95, y + math.sin(a) * r * 0.66, r * 0.72, r * 0.52, petals)
    w.dot(x - r * 0.1, y - r * 0.12, r * 0.5, r * 0.38, heart)


def meadow():
    p = soft(34, seed=5) * 0.45 + soft(12, seed=6) * 0.35
    t = np.clip(0.5 + p * 0.55, 0, 1)
    g = drawn("grass")
    base = (grass() if g is None else g) * (0.90 + 0.12 * t)[..., None] * np.array([0.99, 0.985, 0.95])
    sh = [G("#4f9a26", "#76bb34"), G("#59a82a", "#86c83b"), G("#6db52f", "#9fd546"), G("#86bf37", "#bfe05c")]
    im = tufts(np.clip(base, 0, 255), 2100, 9, 20, 3.2, sh, t, 0.72)
    w = Wrap(im)
    kinds = [(G("#fffdf4", "#ffc22e"), 44, 4.5), (G("#ffdc3d", "#f2a01e"), 34, 3.6), (G("#ff6a58", "#6e2620"), 15, 4.6), (G("#8aa0ff", "#4b5ed0"), 22, 3.6), (G("#f7a3d2", "#d85c9c"), 26, 3.9)]
    spots = []
    for (pet, heart), n, r in kinds:
        cx, cy = 0, 0
        for k in range(n):
            if k % 6 == 0:
                cx, cy = rnd.random() * M, rnd.random() * M
            spots.append((cy + rnd.gauss(0, 24) * S, cx + rnd.gauss(0, 34) * S, r * rnd.uniform(0.75, 1.2) * S, pet, heart))
    for y, x, r, pet, heart in sorted(spots):
        x, y = x % M, y % M
        blade(w, x, y + r * 2.6, r * 2.8, 0, 1.6 * S, (70, 140, 40), (116, 184, 58))
        w.dot(x + r * 0.35, y + r * 0.7, r * 1.5, r * 0.9, (78, 150, 40))
        flower(w, x, y, r, pet, heart)
    return done(im)


def wheat():
    p = soft(40, seed=9)
    t = np.clip(0.5 + p * 0.5, 0, 1)
    base = flat(["#c98a22", "#dca02c", "#e9b53c"], t)
    im = Image.fromarray(base.astype("uint8")).resize((M, M), Image.BICUBIC)
    w = Wrap(im)
    rows = 26
    for r in range(rows):
        y0 = (r + 0.5) * M / rows
        xs = np.linspace(0, M, 46, endpoint=False)
        for x in xs:
            x, y = x + rnd.uniform(-4, 4) * S + (r % 2) * 5 * S, y0 + rnd.uniform(-4, 4) * S
            sway = rnd.uniform(-3, 4) * S
            blade(w, x, y + 15 * S, 17 * S, sway, 1.8 * S, (176, 116, 28), (214, 158, 52))
            b = rnd.random()
            dark, light = mix((206, 138, 32), (226, 164, 48), b), mix((246, 196, 84), (255, 226, 132), b)
            tx, ty = x + sway, y - 2 * S
            for k in range(5):  # grains, two a storey
                yy, s = ty - k * 2.5 * S, 1 - k * 0.13
                for side in (-1, 1):
                    w.dot(tx + side * 1.6 * S * s + k * sway * 0.05, yy, 2.0 * S * s, 2.2 * S * s, dark)
                    w.dot(tx + side * 1.6 * S * s - 0.5 * S + k * sway * 0.05, yy - 0.5 * S, 1.3 * S * s, 1.5 * S * s, light)
            w.dot(tx + sway * 0.25, ty - 12.5 * S, 1.2 * S, 2.0 * S, light)
    return done(im)


def relief(height, k):
    "light from the upper left on a seamless height map"
    gx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
    gy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    return (gx + gy) * k


def earth():
    n = soft(30, seed=11) * 0.5 + soft(9, seed=12) * 0.3 + soft(2.0, seed=13) * 0.16
    a = flat(["#c9a06a", "#dab57e", "#e7c792"], 0.5 + n * 0.5)
    a += relief(soft(3.2, seed=14), 26)[..., None] * np.array([1, 0.95, 0.8])
    im = Image.fromarray(np.clip(a, 0, 255).astype("uint8")).resize((M, M), Image.BICUBIC)
    w = Wrap(im)
    for _ in range(120):  # small smooth stones
        x, y, r = rnd.random() * M, rnd.random() * M, rnd.choice((2.2, 2.8, 3.4, 5.0, 6.4)) * S
        q = rnd.uniform(0.7, 0.9)
        c = mix((196, 158, 112), (226, 206, 170), rnd.random())
        w.dot(x + 0.16 * r, y + 0.22 * r, r * 1.06, r * q * 1.06, (168, 124, 78))
        w.dot(x, y, r, r * q, c)
        w.dot(x - 0.22 * r, y - 0.25 * r, r * 0.6, r * q * 0.5, mix(c, (255, 246, 222), 0.55))
    return done(im)


def stones(cols, rows, gap, joint, tones, seed):
    "rows of rounded stones, aligned with the edges, seamless"
    r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:N, 0:N].astype(float)
    wob = soft(7, seed=seed + 1) * 1.6
    yy2, xx2 = yy + wob, xx + np.roll(wob, 77, 1)
    ch = N / rows
    row = np.floor(yy2 / ch).astype(int) % rows
    out = np.zeros((N, N, 3)) + hexc(joint)
    h = np.zeros((N, N))
    tone = np.zeros((N, N, 3))
    for k in range(rows):
        cuts = (np.arange(cols) + r.uniform(-0.2, 0.2, cols) + (k % 2) * 0.5) * N / cols
        m = row == k
        x = xx2[m]
        y = (yy2[m] % N) - k * ch
        y = np.where(y > ch * 1.5, y - N, y)
        d = ((x[:, None] - cuts[None]) % N)
        i = d.argmin(1)
        left = d[np.arange(len(x)), i]
        width = (np.roll(cuts, -1) - cuts) % N
        ww = width[i]
        u, v = np.minimum(left, ww - left), np.minimum(y, ch - y)
        rad = 9.0
        qx, qy = np.maximum(rad - (u - gap), 0), np.maximum(rad - (v - gap), 0)
        sd = rad - np.hypot(qx, qy)
        h[m] = np.clip(sd / 7.0, 0, 1)
        tt = np.array([hexc(c) for c in tones])[r.integers(0, len(tones), cols)] * r.uniform(0.95, 1.05, (cols, 1))
        tone[m] = tt[i]
    dome = np.sqrt(np.clip(h, 0, 1))
    lit = relief(gaussian_filter(dome, 1.2, mode="wrap"), 92)
    k = np.clip(h * 3.0, 0, 1)[..., None]
    col = tone * (0.90 + 0.12 * dome[..., None]) + np.clip(lit, -40, 48)[..., None] + soft(3, seed=seed + 2)[..., None] * 5
    return out * (1 - k) + col * k


def stone():
    return stones(7, 7, 2.2, "#8f7560", ["#cdb9a6", "#d8c5b0", "#c3afa0", "#dccdbb", "#c9b3a4", "#d3bba6"], 21)


def tile():
    "one glazed slab to a cell: cream, a turquoise ram's-horn ornament, a honey rosette"
    q = M
    im = Image.new("RGB", (q, q), (238, 218, 184))
    d = ImageDraw.Draw(im)
    half = q // 2
    a = np.asarray(im).astype(float)
    teal, honey, cream = (38, 150, 158), (232, 164, 58), (250, 236, 208)
    base = Image.new("L", (q, q), 0)
    o = ImageDraw.Draw(base)
    c = q / 2

    def horn(ang, flip):
        pts = []
        for k in range(60):  # a stem that curls into a spiral
            t = k / 59
            if t < 0.45:
                x, y = 0.055 + 0.03 * (t / 0.45), 0.10 + 0.20 * (t / 0.45)
            else:
                u = (t - 0.45) / 0.55
                r = 0.105 * (1 - 0.72 * u)
                w = math.pi - u * 2 * math.pi * 1.12
                x, y = 0.19 + r * math.cos(w), 0.30 + r * math.sin(w)
            x *= flip
            X = x * math.cos(ang) - y * math.sin(ang)
            Y = x * math.sin(ang) + y * math.cos(ang)
            pts.append((c + X * q, c + Y * q, (0.030 - 0.012 * t) * q))
        for x, y, r in pts:
            o.ellipse((x - r, y - r, x + r, y + r), fill=255)
        for p, n in zip(pts, pts[1:]):
            o.line((p[0], p[1], n[0], n[1]), fill=255, width=int(p[2] * 2))

    for k in range(4):
        for f in (1, -1):
            horn(k * math.pi / 2, f)
    for k in range(4):  # a leaf between the horns
        ang = k * math.pi / 2 + math.pi / 4
        pts = []
        for s in range(40):
            t = s / 39 * 2 * math.pi
            x, y = 0.035 * math.sin(t), 0.22 + 0.10 * math.cos(t) * (1 if math.cos(t) > 0 else 1)
            pts.append((c + (x * math.cos(ang) - y * math.sin(ang)) * q, c + (x * math.sin(ang) + y * math.cos(ang)) * q))
        o.polygon(pts, fill=255)
    T = np.asarray(base.filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255
    gold = Image.new("L", (q, q), 0)
    o2 = ImageDraw.Draw(gold)
    for k in range(8):
        ang = k * math.pi / 4
        x, y = c + math.cos(ang) * 0.052 * q, c + math.sin(ang) * 0.052 * q
        o2.ellipse((x - 0.03 * q, y - 0.03 * q, x + 0.03 * q, y + 0.03 * q), fill=255)
    e = int(0.035 * q)
    o2.rectangle((e, e, q - e, q - e), outline=255, width=int(0.014 * q))
    G2 = np.asarray(gold.filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255
    a = a + (np.array(cream) - a) * 0.55
    a = a * (1 - T) + np.array(teal) * T
    a = a * (1 - G2) + np.array(honey) * G2
    yy, xx = np.mgrid[0:q, 0:q].astype(float)
    edge = np.minimum(np.minimum(xx, q - xx), np.minimum(yy, q - yy)) / q
    a *= (0.80 + 0.20 * np.clip(edge / 0.014, 0, 1))[..., None]
    lit = np.clip((0.03 - np.minimum(xx, yy) / q) / 0.03, 0, 1) * (edge > 0.012)
    a += (lit * 26)[..., None]
    im = Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
    a = done(im)
    return a + soft(5, seed=31)[..., None] * 4


def water():
    n = soft(26, seed=41)
    yy, xx = np.mgrid[0:N, 0:N].astype(float)
    wx, wy = soft(20, seed=42) * 15, soft(14, seed=43) * 9
    base = flat(["#1f86c6", "#2c9ad6", "#42b0e2"], 0.5 + n * 0.45)
    web = np.zeros((N, N))
    for k, (sx, sy) in enumerate(((15, 5.0), (26, 8.5))):  # long flat cells of light
        g = np.random.default_rng(50 + k).standard_normal((N, N))
        f = gaussian_filter(g, (sy, sx), mode="wrap")
        f /= f.std()
        f = map_coordinates(f, [(yy + wy) % N, (xx + wx) % N], order=1, mode="wrap")
        web += np.exp(-(f / 0.13) ** 2) * (0.75 if k else 0.5)
    web = gaussian_filter(web, 0.8, mode="wrap")
    return base + np.clip(web, 0, 1)[..., None] * (hexc("#a6e6f6") - base) * 0.5


def noise():
    "not a picture: R soft patches, G grain for ragged edges, B sparkles"
    a = np.zeros((N, N, 3))
    a[..., 0] = 127 + soft(44, seed=61) * 90 + soft(20, seed=65) * 30
    a[..., 1] = 127 + soft(7, seed=62) * 70 + soft(2.5, seed=63) * 42
    s = soft(1.9, seed=64)
    a[..., 2] = np.clip((s - 0.62) * 420, 0, 255)
    return a


if __name__ == "__main__":
    only = sys.argv[1:]
    sheet = Image.new("RGB", (N, N * len(ORDER)))
    if only and os.path.exists(OUT):
        sheet = Image.open(OUT).convert("RGB")
    for i, name in enumerate(ORDER):
        if only and name not in only:
            continue
        a = drawn(name)
        im = Image.fromarray(np.clip(globals()[name]() if a is None else a, 0, 255).astype("uint8"))
        sheet.paste(im, (0, i * N))
        print(name)
    sheet.save(OUT, quality=86, method=6)
    print(os.path.getsize(OUT) // 1024, "KB")
