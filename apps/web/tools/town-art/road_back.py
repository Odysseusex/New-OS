"""The country road from the side: far hills, and the ground with the road. Both join left to right.
The far strip with the white hill is taken from the view from the porch (c-square), so the counter and the road look at the same country;
the rest is painted here from the seamless ground (ground.webp) and our own trees and flowers.
  python3 road_back.py <folder with the raw pictures> <public/site/app/igra/town>   -> road/far.webp, road/ground.webp"""
import sys
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFilter

raw, pub = sys.argv[1], sys.argv[2]
out = pub + "/road"
rng = np.random.default_rng(7)
TEX = np.array(Image.open(f"{pub}/ground.webp").convert("RGB")).astype(np.float32)
tex = lambda i: TEX[i * 512:(i + 1) * 512]
GRASS, MEADOW, WHEAT, EARTH, STONE = tex(0), tex(1), tex(2), tex(3), tex(4)
W = 2048                        # 2 px to a unit


def wave(seed, lo, hi, w=W):
    r = np.random.default_rng(seed)
    x = np.arange(w) / w * 2 * np.pi
    y = sum(r.normal() / k ** 0.9 * np.sin(k * x + r.uniform(0, 7)) for k in range(lo, hi))
    return (y - y.min()) / (y.max() - y.min())


def mix(a, b, t):
    return a * (1 - t) + b * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def over(dst, src):
    a = src[..., 3:] / 255
    da = dst[..., 3:] / 255
    oa = a + da * (1 - a)
    dst[..., :3] = np.where(oa > 0, (src[..., :3] * a + dst[..., :3] * da * (1 - a)) / np.maximum(oa, 1e-4), 0)
    dst[..., 3:] = oa * 255


def cut(sheet, n, m, i, j):
    im = Image.open(f"{raw}/{sheet}.png").convert("RGBA")
    w, h = im.width / n, im.height / m
    im = im.crop((round(i * w), round(j * h), round((i + 1) * w), round((j + 1) * h)))
    a = np.array(im)
    a[a[..., 3] < 41] = 0
    lab, k = cv2.connectedComponents((a[..., 3] > 60).astype(np.uint8))[::-1]
    big = np.argmax(np.bincount(lab[lab > 0])) if k > 1 else 0
    im = Image.fromarray(a)
    return im.crop(Image.fromarray(((lab == big) * 255).astype(np.uint8)).getbbox())


def rooted(im):
    """Without the tuft of grass it stands on: on a far hill a tree grows out of the meadow."""
    a = np.array(im)
    n = round(im.height * 0.1)
    a[-n:, :, 3] = a[-n:, :, 3] * np.linspace(1, 0, n)[:, None] ** 0.6 * (np.abs(np.arange(im.width) - im.width / 2) < im.width * 0.16)
    return Image.fromarray(a)


def put(dst, im, x, y, h, haze=0.0, tint=(206, 226, 214), flip=False):
    """Stands at (x, y) by its foot, h high; round the seam it goes on at the other side."""
    k = h / im.height
    im = im.convert("RGBa").resize((max(1, round(im.width * k)), max(1, round(h))), Image.LANCZOS).convert("RGBA")
    a = np.array(im).astype(np.float32)
    if flip:
        a = a[:, ::-1]
    a[..., :3] = mix(a[..., :3], np.array(tint, np.float32), haze)
    x0, y0 = round(x - a.shape[1] / 2), round(y - a.shape[0])
    for s in (-W, 0, W):
        l, r = max(0, x0 + s), min(W, x0 + s + a.shape[1])
        t, b = max(0, y0), min(dst.shape[0], y0 + a.shape[0])
        if r > l and b > t:
            part = dst[t:b, l:r]
            over(part, a[t - y0:b - y0, l - x0 - s:r - x0 - s])


birch, cherry = cut("deco", 3, 3, 1, 0), cut("deco", 3, 3, 2, 0)
spruce, oak = cut("deco-a", 3, 3, 1, 0), cut("deco-a", 3, 3, 2, 0)
hydr = cut("deco", 3, 3, 0, 1)

far_trees = [rooted(t) for t in (oak, birch, spruce)]

# ───────────────────────── far: 2048 x 520, its lower edge goes behind the meadow
FH = 520
far = np.zeros((FH, W, 4), np.float32)
yy = np.arange(FH)[:, None].astype(np.float32)
porch = np.array(Image.open(f"{raw}/c-square.png").convert("RGB"))[386:436, 236:802].astype(np.float32)
strip = cv2.resize(porch, (W + 160, 200), interpolation=cv2.INTER_CUBIC)
f = np.linspace(0, 1, 160)[None, :, None]
strip[:, :160] = mix(strip[:, W:], strip[:, :160], f)
strip = np.clip(strip[:, :W], 0, 255)
# its sky goes: what is bluer than green and light is air
sky = smooth(8, 26, cv2.GaussianBlur(strip, (0, 0), 1.2)[..., 2] - strip[..., 1] * 0.94)
row = np.arange(200)[:, None]
a = 1 - sky
a = np.maximum.accumulate(a, 0) * smooth(0, 14, row)
far[60:260, :, :3] = strip
far[60:260, :, 3] = a * 255


def hills(base, amp, seed, top, low, lo=1, hi=5, fields=0.0, rough=5.0):
    h = base - amp * wave(seed, lo, hi)
    d = yy - h[None, :]
    alpha = np.clip(d + 0.5, 0, 1)
    col = mix(np.array(top, np.float32), np.array(low, np.float32), smooth(0, 150, d)[..., None])
    # a light rim where the morning touches the crest, and long soft folds
    col += (np.exp(-np.clip(d, 0, 999) / 9) * 20)[..., None] * np.array([1, 1, 0.5], np.float32)
    fold = np.sin(d / 23 + wave(seed + 50, 1, 7)[None, :] * 9) * smooth(6, 40, d)
    col += fold[..., None] * rough
    if fields:
        r = np.random.default_rng(seed + 9)
        x = 0.0
        while x < W - 260:                   # long lens-shaped fields of wheat lying on the slope
            x += r.uniform(60, 300)
            n = r.uniform(230, 420)
            if x + n > W:
                break
            t = np.clip((np.arange(W) - x) / n, 0, 1)
            th = r.uniform(26, 40) * np.sqrt(np.sin(np.pi * t)) * (1 + 0.15 * np.sin(t * 9 + x))
            mid = r.uniform(40, 62) + 16 * (t - 0.5) * r.choice([-1, 1])
            q = (d - mid[None, :]) / np.maximum(th[None, :], 1e-3) * 2
            e = np.clip((1 - np.abs(q)) * th[None, :] / 2 / 2.2, 0, 1) * (t > 0) * (t < 1)
            furrow = np.sin((d - mid[None, :]) * 1.15 + t[None, :] * 3) * 7
            gold = np.array([238, 196, 92], np.float32) + furrow[..., None] + (np.clip(-q, -1, 1) * 15)[..., None]
            col = mix(col, gold, (e * fields)[..., None])
            x += n
    return np.dstack([np.clip(col, 0, 255), alpha * 255]), h


l1, h1 = hills(262, 54, 3, (196, 207, 108), (150, 190, 84), fields=0.9)
over(far, l1)
r = np.random.default_rng(4)
for _ in range(15):                          # groves on the crest
    cx = r.uniform(0, W)
    for _ in range(r.integers(3, 7)):
        x = cx + r.normal() * 46
        t = far_trees[[0, 0, 1, 2][r.integers(0, 4)]]
        put(far, t, x, h1[int(x) % W] + r.uniform(4, 16), r.uniform(34, 56), 0.34, (188, 212, 176), r.random() < 0.5)
l2, h2 = hills(352, 66, 11, (176, 206, 84), (132, 186, 62), fields=0.95)
over(far, l2)
for _ in range(9):
    cx = r.uniform(0, W)
    for _ in range(r.integers(2, 5)):
        x = cx + r.normal() * 60
        t = far_trees[[0, 1, 1, 2][r.integers(0, 4)]]
        put(far, t, x, h2[int(x) % W] + r.uniform(6, 26), r.uniform(62, 96), 0.2, (176, 206, 140), r.random() < 0.5)
# haze rises from the foot of the far hills
far[..., :3] = mix(far[..., :3], np.array([226, 240, 222], np.float32), (0.3 * (1 - smooth(60, 330, yy)))[..., None])
Image.fromarray(np.clip(far, 0, 255).astype(np.uint8)).save(f"{out}/far.webp", quality=86, method=6)

# ───────────────────────── the ground: y down, 2 px to a unit
GH = 760
EDGE = 24                                    # the meadow's far edge
R0, R1 = 496, 660                            # the road
g = np.zeros((GH, W, 4), np.float32)
yy = np.arange(GH).astype(np.float32)
xx = np.arange(W)


def plane(t, v, shift=0, k=1.0):
    u = ((xx * k + shift).astype(int) % 512)
    return t[(v.astype(int) % 512)[:, None], u[None, :]]


t = np.clip((yy - EDGE) / (GH - EDGE), 0, 1)
v = 900 * (1 - (1 - t) ** 1.0) * (1.9 - 0.9 * t)
lawn = plane(GRASS, v)
flowers = plane(MEADOW, v * 1.0, 130)
m = (wave(21, 1, 6)[None, :] * 0.6 + wave(23, 2, 9)[None, :] * 0.4 + 0.22 * np.sin(yy / 47)[:, None])
lawn = mix(lawn, flowers, smooth(0.5, 0.75, m)[..., None] * smooth(0.02, 0.2, t)[:, None, None])
light = mix(np.array([1.12, 1.1, 1.05]), np.array([0.98, 1.0, 0.96]), smooth(0, 0.45, t)[:, None])
lawn = lawn * light[:, None, :] + (1 - smooth(0, 0.22, t))[:, None, None] * np.array([34, 24, 22])
g[..., :3] = lawn
crest = EDGE - 9 * wave(31, 2, 9)
g[..., 3] = np.clip(yy[:, None] - crest[None, :] + 0.5, 0, 1) * 255

# the road: rolled honey earth between soft shoulders
up, dn = R0 + 7 * (wave(41, 3, 22) - 0.5), R1 + 8 * (wave(43, 3, 22) - 0.5)
d0, d1 = yy[:, None] - up[None, :], dn[None, :] - yy[:, None]
earth = plane(EARTH, yy * 2.1, 40) * np.array([1.05, 1.0, 0.92]) + np.array([12, 6, -6])
s = (yy - R0) / (R1 - R0)
ruts = np.exp(-((s - 0.34) / 0.075) ** 2) + np.exp(-((s - 0.72) / 0.085) ** 2)
earth = earth * (1 - 0.1 * ruts[:, None, None]) + 15 * (np.exp(-((s - 0.44) / 0.04) ** 2) + np.exp(-((s - 0.84) / 0.04) ** 2))[:, None, None]
edge = np.exp(-np.clip(d0, 0, 999) / 13) * 0.42 + np.exp(-np.clip(d1, 0, 999) / 10) * 0.25
earth = earth * (1 - edge[..., None]) + np.array([120, 74, 30]) * edge[..., None] * 0.55
g[..., :3] = mix(g[..., :3], earth, (np.clip(d0 + 0.5, 0, 1) * np.clip(d1 + 0.5, 0, 1))[..., None])

# stones along the upper edge, a little sunk
S = 3
im = Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).resize((W * S // 2, GH * S // 2), Image.LANCZOS)
q = S / 2


def stone(x, y, w, h, c):
    for o in (-W, 0, W):
        if not -w < x + o < W:
            continue
        pad = 8
        t = Image.new("RGBA", (round((w + pad * 2) * 4), round((h + pad * 2) * 4)))
        dr = ImageDraw.Draw(t)
        b = [pad * 4, pad * 4, (pad + w) * 4, (pad + h) * 4]
        dr.rounded_rectangle([b[0], b[1] + 10, b[2], b[3] + 12], h * 2.1, fill=(70, 50, 30, 120))
        dr.rounded_rectangle(b, h * 2.1, fill=tuple(int(k * 0.74) for k in c) + (255,))
        dr.rounded_rectangle([b[0] + 2, b[1] + 1, b[2] - 2, b[3] - 11], h * 1.9, fill=c + (255,))
        dr.rounded_rectangle([b[0] + 14, b[1] + 6, b[2] - 22, b[1] + h * 1.5], h, fill=tuple(min(255, k + 22) for k in c) + (255,))
        t = t.resize((round(t.width / 4 * q), round(t.height / 4 * q)), Image.LANCZOS)
        im.alpha_composite(t, (max(0, round((x + o - pad) * q)), round((y - pad) * q))) if x + o - pad >= 0 else im.alpha_composite(t.crop((round(-(x + o - pad) * q), 0, t.width, t.height)), (0, round((y - pad) * q)))


r = np.random.default_rng(12)
x = 0.0
while x < W - 30:
    w = r.uniform(19, 36)
    if x + w > W - 24:
        w = W - x - 3
    b = r.uniform(-14, 12)
    stone(x, R0 - 9 + r.uniform(-1.5, 1.5), w - 2, r.uniform(15, 19), (int(214 + b), int(198 + b), int(176 + b)))
    x += w


# grass by the blade: dark ones first, light ones over them
def blades(y0, spread, n, size, seed, colours, lean=0.35):
    r = np.random.default_rng(seed)
    K = 2
    lay = Image.new("RGBA", (W * K, GH * K))
    dr = ImageDraw.Draw(lay)
    xs, ys = r.uniform(0, W, n), np.sort(r.uniform(0, 1, n))
    for x, t in zip(xs, ys):
        y = y0[int(x)] + t * spread
        h, w, l = size * r.uniform(0.55, 1.15), r.uniform(2.2, 3.8), r.normal() * lean * size
        c = np.array(colours[r.integers(0, len(colours))]) * (0.82 + 0.3 * t) + r.normal() * 7
        c = tuple(int(np.clip(k, 0, 255)) for k in c)
        for o in (-W, 0, W):
            X = x + o
            if -40 < X < W + 40:
                mx, my = X + l * 0.35, y - h * 0.55
                dr.polygon([(X * K - w * K / 2, y * K), (mx * K - w * K * 0.36, my * K), ((X + l) * K, (y - h) * K), (mx * K + w * K * 0.36, my * K), (X * K + w * K / 2, y * K)], fill=c + (255,))
    return lay.resize((im.width, im.height), Image.LANCZOS)


G = [(92, 158, 34), (112, 178, 40), (134, 196, 50), (158, 212, 66), (78, 142, 30)]
im.alpha_composite(blades(np.full(W, R0 - 15.0), 9, 1500, 15, 1, G))
im.alpha_composite(blades(np.full(W, R0 + 2.0) + 7 * wave(71, 5, 30), 6, 420, 11, 8, G))
im.alpha_composite(blades(dn + 2, 12, 2600, 20, 2, G))
for k, (y, n) in enumerate([(R1 + 20, 1300), (R1 + 42, 1300), (R1 + 66, 1200), (R1 + 92, 1100)]):
    im.alpha_composite(blades(np.full(W, float(y)), 26, n, 24 + k * 3, 5 + k, G))
im.alpha_composite(blades(np.maximum(crest + 6, 8), 10, 1500, 11, 3, [(150, 200, 70), (168, 212, 88), (134, 190, 58)]))


# daisies, buttercups, pink ones
def flower(x, y, s, c, mid):
    for o in (-W, 0, W):
        X = (x + o)
        if not -30 < X < W + 30:
            continue
        n = 128
        t = Image.new("RGBA", (n, n))
        dr = ImageDraw.Draw(t)
        for k in range(6):
            an = k * np.pi / 3 + x
            cx, cy = 64 + np.cos(an) * 27, 64 + np.sin(an) * 22
            dr.ellipse([cx - 19, cy - 15, cx + 19, cy + 17], fill=tuple(int(v * 0.8) for v in c) + (255,))
            dr.ellipse([cx - 18, cy - 16, cx + 18, cy + 12], fill=c + (255,))
        dr.ellipse([48, 50, 80, 78], fill=tuple(int(v * 0.8) for v in mid) + (255,))
        dr.ellipse([49, 48, 79, 74], fill=mid + (255,))
        t = t.resize((max(2, round(s * q)),) * 2, Image.LANCZOS)
        px, py = round((X - s / 2) * q), round((y - s / 2) * q)
        if px <= -t.width:
            continue
        if px < 0:
            t = t.crop((-px, 0, t.width, t.height))
            px = 0
        if t.width > 0 and px < im.width:
            im.alpha_composite(t, (px, py))


r = np.random.default_rng(33)
KINDS = [((255, 255, 250), (255, 200, 40)), ((255, 255, 250), (255, 200, 40)), ((255, 150, 190), (255, 226, 120)), ((255, 210, 60), (230, 140, 20)), ((150, 130, 240), (255, 226, 120))]
for _ in range(34):
    cx, kind = r.uniform(0, W), KINDS[r.integers(0, len(KINDS))]
    cy = r.choice([R1 + 24, R1 + 50, R1 + 76])
    for _ in range(r.integers(3, 8)):
        y = cy + r.normal() * 9
        flower(cx + r.normal() * 30, y, 11 + (y - R1) * 0.09 + r.uniform(0, 4), *kind)
for _ in range(26):
    cx, kind = r.uniform(0, W), KINDS[r.integers(0, len(KINDS))]
    for _ in range(r.integers(2, 5)):
        flower(cx + r.normal() * 20, R0 - 20 + r.normal() * 5, r.uniform(7, 10), *kind)
im = im.resize((W, GH), Image.LANCZOS)
im.save(f"{out}/ground.webp", quality=86, method=6)
print("far", FH, "ground", GH, "road", R0, R1, "edge", EDGE)
