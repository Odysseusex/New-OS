"""Cuts the road's ground into the two halves that move apart on a tall screen, and adds what is nearest to the eye: tall grass with large flowers.
Also the balloon without its moorings, for the sky.
  python3 road_near.py <public/site/app/igra/town>   -> road/{meadow,lane,near,balloon}.webp   (after road_back.py)"""
import glob
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

pub = sys.argv[1]
out = pub + "/road"
g = Image.open(f"{out}/ground.webp").convert("RGBA")
W = g.width
# the lawn down to the stones, and the road with a soft upper edge that lies over it
lawn = np.array(g.crop((0, 0, W, 620))).astype(np.float32)
was, f = lawn.copy(), np.clip((np.arange(620) - 412) / 44, 0, 1)[:, None, None]
lawn[412:620] = was[412:620] * (1 - f[412:620]) + np.roll(was, -331, 1)[256:464] * f[412:620]
Image.fromarray(lawn.clip(0, 255).astype(np.uint8)).save(f"{out}/meadow.webp", quality=84, method=6)
lane = np.array(g.crop((0, 420, W, 760)))
lane[..., 3] = (lane[..., 3] * np.clip(np.arange(340) / 46, 0, 1)[:, None] ** 1.3).astype(np.uint8)
Image.fromarray(lane).save(f"{out}/lane.webp", quality=86, method=6)

# 2048 x 300, 2 px to a unit, drawn twice as large and made smaller
H, K = 300, 2
im = Image.new("RGBA", (W * K, H * K))
dr = ImageDraw.Draw(im)
r = np.random.default_rng(5)
dr.rectangle([0, 92 * K, W * K, H * K], fill=(74, 140, 30, 255))


def blade(x, y, h, w, lean, c):
    for o in (-W, 0, W):
        X = x + o
        if not -90 < X < W + 90:
            continue
        n, l, q = 7, [], []
        for i in range(n + 1):
            t = i / n
            cx, cy, half = X + lean * t * t, y - h * t, w / 2 * (1 - t ** 1.8)
            l.append(((cx - half) * K, cy * K)); q.append(((cx + half) * K, cy * K))
        dr.polygon(l + q[::-1], fill=c)
        mid = [((X + lean * (i / n) ** 2) * K, (y - h * i / n) * K) for i in range(n)]
        dr.line(mid, fill=tuple(min(255, int(v * 1.13) + 6) for v in c[:3]) + (255,), width=2)


G = np.array([(86, 156, 34), (108, 178, 42), (132, 198, 54), (156, 214, 70), (74, 142, 32)], np.float32)


def flower(x, y, s, c, mid, stem=0):
    for o in (-W, 0, W):
        X = x + o
        if not -60 < X < W + 60:
            continue
        if stem:
            dr.line([(X * K, y * K), ((X - 2) * K, (y + stem) * K)], fill=(84, 148, 36, 255), width=5)
        t = Image.new("RGBA", (256, 256))
        d = ImageDraw.Draw(t)
        n = 8 if c[2] > 230 and c[0] > 240 else 6
        for lay, (dark, grow) in enumerate([(0.78, 6), (1.0, 0)]):
            for k in range(n):
                a = k * 2 * np.pi / n + x
                px, py = 128 + np.cos(a) * 62, 128 + np.sin(a) * 50 + (6 if lay == 0 else 0)
                e = Image.new("RGBA", (256, 256))
                w = (34 if n == 8 else 44) + grow
                ImageDraw.Draw(e).ellipse([px - w, py - w * 0.82, px + w, py + w * 0.82], fill=tuple(int(v * dark) for v in c) + (255,))
                t.alpha_composite(e)
        for k in range(n):                                # a light on every petal
            a = k * 2 * np.pi / n + x
            px, py = 128 + np.cos(a) * 68, 120 + np.sin(a) * 54
            d = ImageDraw.Draw(t)
            d.ellipse([px - 15, py - 11, px + 15, py + 9], fill=tuple(min(255, int(v * 1.06) + 10) for v in c) + (255,))
        d.ellipse([98, 102, 158, 156], fill=tuple(int(v * 0.74) for v in mid) + (255,))
        d.ellipse([100, 98, 156, 146], fill=mid + (255,))
        d.ellipse([110, 102, 134, 120], fill=tuple(min(255, int(v * 1.2) + 20) for v in mid) + (255,))
        z = max(4, round(s * K))
        t = t.resize((z, z), Image.LANCZOS)
        px, py = round((X - s / 2) * K), round((y - s / 2) * K)
        if px < 0:
            if -px >= z:
                continue
            t, px = t.crop((-px, 0, z, z)), 0
        if px < im.width and py < im.height:
            im.alpha_composite(t, (px, max(0, py)))


KINDS = [((255, 255, 250), (255, 196, 40)), ((255, 255, 250), (255, 196, 40)), ((255, 140, 184), (255, 222, 110)), ((255, 206, 50), (226, 130, 20)), ((150, 128, 242), (255, 226, 120)), ((244, 86, 70), (90, 40, 30))]
rows = 9
for k in range(rows):
    t = k / (rows - 1)
    base, n, size = 96 + 212 * t, round(560 - 210 * t), 52 + 34 * t
    for _ in range(n):
        c = np.clip(G[r.integers(0, 5)] * (0.74 + 0.3 * r.uniform() + 0.05 * t), 0, 255).astype(int)
        blade(r.uniform(0, W), base + r.uniform(-10, 14), size * r.uniform(0.6, 1.25), r.uniform(5, 9) * (0.85 + 0.5 * t), r.normal() * size * 0.3, tuple(c) + (255,))
    for _ in range(round(7 - 2 * t)):
        cx, kind = r.uniform(0, W), KINDS[r.integers(0, len(KINDS))]
        for _ in range(r.integers(2, 5)):
            s = (17 + 15 * t) * r.uniform(0.85, 1.2)
            flower(cx + r.normal() * 46, base - size * r.uniform(0.55, 1.0), s, *kind, stem=size * 0.6)
im = im.resize((W, H), Image.LANCZOS)
im.save(f"{out}/near.webp", quality=84, method=6)

b = np.array(Image.open(glob.glob(f"{pub}/d-balloon.*.webp")[0]).convert("RGBA"))
y, x = np.mgrid[:b.shape[0], :b.shape[1]]
b[(y > 338) | ((y > 308) & ((x < 76) | (x > 151))) | ((y > 326) & (np.abs(x - 114) > 36 - (y - 326) * 2.4)), 3] = 0
m = Image.fromarray(b)
m.crop(m.getbbox()).save(f"{out}/balloon.webp", quality=88, method=6)
