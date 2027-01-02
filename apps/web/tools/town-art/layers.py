"""Cakes that are put together before one's eyes, made out of the pictures that are there already (nothing is ordered):
    python3 layers.py [norwegian|tiramisu|cloud|vatrushka|tins …]
<good>-low = the one layer that comes out of the oven, <good>-fill = the cream on it, <good>-lid = what is laid on top of that. Together they ARE
<good>-whole / -cream / -base. vatrushka-curd = the well full of curd, before the cherries. tin-3, tin-4 = the square tins of the square cakes."""
import sys, os, json, fcntl
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."); KIT = f"{WEB}/public/site/app/igra/town/kitchen"; META = f"{WEB}/src/app/app/igra/town/kitchen.json"
ONLY = set(sys.argv[1:]); meta = json.load(open(META)); new = {}
def load(n): return Image.open(f"{KIT}/{n}.webp").convert("RGBA")
def arr(im): return np.asarray(im).astype(np.float32).copy()
def img(a): return Image.fromarray(np.clip(a + .5, 0, 255).astype("uint8"))
def save(im, name, like=None, **extra):
    im.save(f"{KIT}/{name}.webp", quality=74 if name.endswith("-low") else 82, method=6, alpha_quality=92); new[name] = {"px": list(im.size), "unit": meta[like]["unit"] if like else extra.pop("unit"), **extra}; print(name, im.size, os.path.getsize(f"{KIT}/{name}.webp") // 1024, "KB")
def above(size, pts, soft=1.2):
    """1 above a smooth line through the points, 0 below."""
    from scipy.interpolate import PchipInterpolator
    x, y = zip(*pts); X = np.arange(size[0]); Y = PchipInterpolator(x, y)(np.clip(X, x[0], x[-1])); return np.clip((Y[None] - np.arange(size[1])[:, None]) / soft + .5, 0, 1)
def cut(im, m): a = arr(im); a[..., 3] *= m; return img(a)
def homography(src, dst):
    A = []; B = []
    for (x, y), (u, v) in zip(dst, src): A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(B, float))
def warp(im, src, dst, size): return im.transform(size, Image.PERSPECTIVE, tuple(homography(src, dst)), Image.BICUBIC)
def shape(size, poly, soft=1.0):
    m = Image.new("L", (size[0] * 3, size[1] * 3)); ImageDraw.Draw(m).polygon([(x * 3, y * 3) for x, y in poly], fill=255); return m.resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(soft))
def round_poly(pts, r, n=8):
    out = []
    for i, p in enumerate(pts):
        p = np.array(p, float); a = np.array(pts[i - 1], float) - p; b = np.array(pts[(i + 1) % len(pts)], float) - p; a = p + a / np.hypot(*a) * r; b = p + b / np.hypot(*b) * r
        for t in np.linspace(0, 1, n): out.append(tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * p + t * t * b))
    return out
def dense(p, n=12): return [tuple(np.array(a) * (1 - t) + np.array(b) * t) for a, b in zip(p, p[1:] + p[:1]) for t in np.arange(n) / n]
def move(im, dy): o = Image.new("RGBA", im.size); o.paste(im, (0, dy)); return o
def rise(im, dy, at): return cut(move(im, -dy), 1 - above(im.size, [(0, at[3][1] + 12), (60, at[3][1] + 30), (at[2][0], at[2][1] - 30), (790, at[1][1] + 30), (839, at[1][1] + 12)], 3))
def on(*ims): o = Image.new("RGBA", ims[0].size); [o.alpha_composite(i) for i in ims]; return o
def golden(rgb, ref):
    """Dark sponge -> golden: the same pores, the colours of the golden one (ref = its pixels, n x 3)."""
    l = rgb @ np.array([.3, .59, .11]); L = ref @ np.array([.3, .59, .11]); o = np.argsort(L); L, R = L[o], ref[o]
    q = np.searchsorted(np.sort(l.ravel()[::7]), l.ravel()) / (l.size / 7); k = np.clip(q, .02, .985) * (len(L) - 1); R = nd.uniform_filter1d(R, max(3, len(R) // 200), axis=0)
    return R[k.astype(int)].reshape(rgb.shape)
GOLD = None
def gold_ref():
    a = arr(load("norwegian-whole")); r = a[745:815, 200:620].reshape(-1, 4); return r[r[:, 3] > 250][:, :3]
def gold_sponge():
    im = load("frambini-sponge"); a = arr(im); m = a[..., 3] > 8; a[m, :3] = golden(a[m, :3][None], gold_ref())[0]; return img(a)

def norwegian():
    w = load("norwegian-whole"); S = w.size
    edge = [(0, 392), (14, 400), (30, 448), (60, 510), (100, 558), (150, 592), (200, 612), (250, 625), (300, 632), (350, 636), (400, 638), (450, 636), (500, 632), (550, 622), (600, 606), (650, 582), (700, 550), (740, 515), (780, 470), (808, 420), (826, 392), (840, 380)]
    a = arr(w); bad = (a[..., 2] > 150) | (a[..., 1] < .3 * a[..., 0]); m = above(S, edge, 2); line = m.sum(0)
    for x in range(S[0]):  # where cream or a cherry begins
        y0 = int(line[x]) - 34; run = nd.uniform_filter1d(bad[y0:y0 + 50, x].astype(float), 7); h = np.where(run > .8)[0]
        if len(h): line[x] = min(line[x], y0 + h[0] - 3)
    line = nd.gaussian_filter1d(nd.median_filter(line, 41), 7); save(cut(w, np.clip((line[None] - np.arange(S[1])[:, None]) / 2 + .5, 0, 1)), "norwegian-lid", "norwegian-whole")
    low = gold_sponge(); bw = low.getbbox(); k = 786 / (bw[2] - bw[0]); low = low.resize((round(low.width * k), round(low.height * k)), Image.LANCZOS); bw = low.getbbox()
    c = Image.new("RGBA", S); c.alpha_composite(low, (round(420 - (bw[0] + bw[2]) / 2), 829 - bw[3])); save(c, "norwegian-low", "norwegian-whole")
    f = arr(load("frambini-cream")); al = f[..., 3] > 20; H, W = al.shape; white = nd.uniform_filter1d((f[..., :3].min(-1) > 105).astype(float), 11, axis=0) > .7; top = np.full(W, float(H))
    for x in range(W):  # from below up to the first cream
        y = np.where(white[:, x])[0]; top[x] = y[-1] + 5 if len(y) else 0
    top = nd.gaussian_filter1d(nd.percentile_filter(top, 45, 25), 2); d = np.arange(H)[:, None] - top[None]; lum = f[..., :3].mean(-1)
    k = np.clip((d + 14) / 14, 0, 1) * np.clip((170 - lum) / 50, 0, 1); k[d > 0] = 1; k = (k * al)[..., None]; m = k[..., 0] > .5
    g = golden(f[..., :3][al][None], gold_ref())[0]; t = f.copy(); t[al, :3] = g
    # the scale of light of the sponge alone
    b = al & (d > 0); t[b, :3] = golden(f[b, :3][None], gold_ref())[0]; f[..., :3] = f[..., :3] * (1 - k) + t[..., :3] * k
    red = np.clip((f[..., 0] - f[..., 1] * 1.55 - 30) / 40, 0, 1)[..., None] * ~m[..., None]; f[..., :3] = f[..., :3] * (1 - red) + f[..., :3] * np.array([.74, .55, .72]) * red
    f = img(f); bw = f.getbbox(); k = 806 / (bw[2] - bw[0]); f = f.resize((round(f.width * k), round(f.height * k)), Image.LANCZOS); bw = f.getbbox()
    c = Image.new("RGBA", S); c.alpha_composite(f, (round(420 - (bw[0] + bw[2]) / 2), 829 - bw[3])); save(c, "norwegian-fill", "norwegian-whole")

def tiramisu():
    w = load("tiramisu-cream"); S = w.size
    up = [(0, 452), (18, 458), (100, 498), (200, 556), (260, 588), (318, 608), (380, 596), (440, 572), (520, 540), (600, 508), (700, 466), (780, 440), (820, 424), (839, 418)]
    mv = lambda p, d: [(x, y + d) for x, y in p]
    save(cut(w, above(S, mv(up, -5), 2)), "tiramisu-lid", "tiramisu-cream")
    face = [(540, 31), (819, 234), (318, 466), (17, 276)]; faces = round_poly(face, 26)
    # the cream on the first layer: its own top, laid lower
    at = [(540, 228), (822, 438), (318, 630), (15, 470)]; m = above(S, [(x, y + (30 if 330 < x < 790 else 14)) for x, y in up], 2); body = cut(w, 1 - m)
    t = warp(w, face, at, S); t.putalpha(shape(S, round_poly(at, 24))); save(on(rise(body, 20, at), rise(body, 10, at), body, t), "tiramisu-fill", "tiramisu-cream")
    dn = [(0, 500), (17, 506), (60, 530), (100, 560), (160, 610), (200, 636), (260, 680), (318, 712), (360, 704), (420, 676), (470, 655), (540, 612), (620, 575), (700, 530), (760, 496), (820, 466), (839, 460)]
    body = cut(w, 1 - above(S, [(x, y + (20 if 330 < x < 790 else 9)) for x, y in dn], 2)); at = [(540, 286), (822, 480), (318, 728), (15, 516)]
    # golden fingers side by side
    g = gold_sponge(); q = g.crop((170, 120, 630, 420)).resize((900, 600), Image.LANCZOS); a = arr(q); y = np.arange(600)[:, None]; n = 5; p = (y % (600 / n)) / (600 / n) * 2 - 1
    x = np.arange(900)[None]; ends = np.minimum(x, 899 - x) / 60.; r = np.sqrt(np.clip(1 - np.abs(p) ** 3.2, 0, 1)) * np.sqrt(np.clip(1 - np.clip(1 - ends, 0, 1) ** 3, 0, 1)); f = .5 + .56 * r
    a[..., :3] = (a[..., :3] * .72 + np.array([232, 168, 84]) * .28) * np.stack([f ** .8, f ** 1.25, f ** 1.5], -1) + np.array([34, 30, 18]) * (np.exp(-((p + .2) / .34) ** 2) * (ends > .5))[..., None]
    t = warp(img(a), [(900, 0), (900, 600), (0, 600), (0, 0)], at, S); t.putalpha(shape(S, round_poly(at, 22))); save(on(rise(body, 14, at), body, t), "tiramisu-low", "tiramisu-cream")

def cloud():
    w = load("cloud-base"); S = w.size
    up = [(0, 478), (46, 492), (80, 510), (130, 536), (190, 556), (250, 572), (320, 592), (400, 606), (470, 616), (540, 620), (588, 620), (604, 604), (650, 575), (700, 545), (760, 510), (812, 476), (839, 462)]
    lid = cut(w, above(S, up, 2)); save(lid, "cloud-lid", "cloud-base")
    low0 = warp(lid, [(50, 498), (586, 618), (810, 478), (412, 217)], [(38, 764), (573, 880), (817, 652), (412, 392)], S)
    dn = [(0, 716), (36, 704), (66, 684), (130, 676), (200, 672), (290, 708), (370, 708), (480, 740), (590, 726), (640, 696), (720, 668), (760, 622), (818, 590), (839, 580)]; side = nd.gaussian_filter(1 - above(S, dn, 2), 5) * (1 - above(S, [(x, y - 4) for x, y in dn], 2)); a = arr(low0); a[700:, :, 3] = np.minimum(a[700:, :, 3], arr(w)[700:, :, 3]); low = on(img(a), cut(w, side)); save(low, "cloud-low", "cloud-base")
    o = low.copy(); L, N, R, F = [np.array(p, float) for p in ((22, 592), (574, 716), (834, 540), (418, 372))]; n = 4; balls = []
    for i in range(n):
        for j in range(n): u, v = (i + .5) / n, (j + .5) / n; balls.append(((1 - v) * ((1 - u) * L + u * F) + v * ((1 - u) * N + u * R)))
    # one of the cream's own balls, its hidden shoulder rounded off
    z = 176; q = arr(w.crop((134 - z // 2, 594 - z // 2, 134 + z // 2, 594 + z // 2)).resize((z * 2, z * 2), Image.LANCZOS)); y, x = np.mgrid[:z * 2, :z * 2] / 2. - z / 2; X, Y = x / 75, y / 67; d = np.hypot(X, Y); nz = np.sqrt(np.clip(1 - d * d, 0, 1)); l = np.clip(-.4 * X - .5 * Y + .72 * nz, 0, 1)[..., None]
    dark, mid, hi = np.array([88, 38, 16]), np.array([160, 80, 40]), np.array([206, 124, 74]); own = np.where(l < .6, dark + (mid - dark) * l / .6, mid + (hi - mid) * (l - .6) / .4)
    for (cx, cy, sx, sy, k) in ((-.3, -.5, .3, .13, .9), (.45, .34, .1, .26, .22)): s = np.exp(-(((X - cx) / sx) ** 2 + ((Y - cy) / sy) ** 2) ** 1.6) * k; own = own + (np.array([255, 240, 224]) - own) * s[..., None]
    hid = nd.gaussian_filter(((Y < -.34 + .36 * X + .0) | (d > .97)).astype(float), 9)[..., None]; b = np.zeros((z * 2, z * 2, 4)); b[..., :3] = q[..., :3] * (1 - hid) + own * hid; b[..., 3] = 255 * np.clip((1 - d) * 60, 0, 1); B = img(b)
    for p in sorted(balls, key=lambda p: p[1]):
        r = .98 + .2 * (p[1] - 430) / 250; g = B.resize((round(z * 1.14 * r), round(z * r)), Image.LANCZOS); sh = Image.new("RGBA", S); ImageDraw.Draw(sh).ellipse((p[0] - 84 * r, p[1] - 24 * r, p[0] + 84 * r, p[1] + 74 * r), fill=(40, 14, 6, 130)); sh = arr(sh.filter(ImageFilter.GaussianBlur(6))); sh[..., 3] *= arr(o)[..., 3] / 255; o = on(o, img(sh)); o.alpha_composite(g, (round(p[0] - g.width / 2), round(p[1] - g.height * .54)))
    save(o, "cloud-fill", "cloud-base")

def vatrushka():
    f, p = arr(load("vatrushka-filled")), arr(load("vatrushka-pressed")); H, W = f.shape[:2]; y, x = np.mgrid[:H, :W]
    d = np.hypot((x - 410) / 246, (y - 338) / 196); m = np.clip((1.0 - d) * 30, 0, 1)
    red = nd.binary_dilation((f[..., 0] - f[..., 1] > 42) & (f[..., 1] < 200) & (f[..., 1] < f[..., 2] + 46), iterations=5) & (d < 1); near = nd.gaussian_filter(red.astype(float), 3)
    # the clean curd laid over the cherries, clump by clump
    src = f[..., :3].copy(); R = 22; rng = np.random.default_rng(4); wide = nd.binary_dilation(red, iterations=4); free = nd.distance_transform_edt(~wide & (d < .97)) > R; cy, cx = np.where(free); ty, tx = np.where(wide); print("clean places", len(cy)); g = np.mgrid[-R:R + 1, -R:R + 1]; rough = nd.gaussian_filter(rng.normal(size=(2 * R + 1, 2 * R + 1)), 4); rough /= np.abs(rough).max()
    for i in range(1100):
        a = rng.integers(len(cy)); b = rng.integers(len(ty)); A, B = (cy[a], cx[a]), (ty[b], tx[b]); q = f[A[0] - R:A[0] + R + 1, A[1] - R:A[1] + R + 1, :3]; k = np.clip((.86 - np.hypot(*g) / R + .22 * np.rot90(rough, i % 4)) * 7, 0, 1)[..., None]; w = src[B[0] - R:B[0] + R + 1, B[1] - R:B[1] + R + 1]; w[:] = w * (1 - k) + q * k
    heap = (1 + .05 * (1 - d) * (d < 1))[..., None]; o = p.copy(); o[..., :3] = p[..., :3] * (1 - m[..., None]) + src * heap * m[..., None]; save(img(o), "vatrushka-curd", "vatrushka-filled"); del near

def tins():
    """The round tin drawn out into a square one, its corner towards us: every point of the rim moves along its own ray, the wall follows the rim."""
    for a, b in (("tin-1", "tin-3"), ("tin-2", "tin-4")):
        im = load(a); s = arr(im); H0, W0 = s.shape[:2]; al = s[..., 3] > 128; xs = np.where(al.any(0))[0]; cx = (xs[0] + xs[-1]) / 2; rx = (xs[-1] - xs[0]) / 2; ty = np.where(al.any(1))[0][0]; ry = rx * .735; cy = ty + ry; wall = np.where(al.any(1))[0][-1] - (cy + ry)
        W, H = 900, 760; C = np.array([440., 335.]); quad = np.array([(452, 62), (868, 300), (566, 590), (34, 372)], float); poly = np.array(dense(round_poly([tuple(q) for q in quad], 84, 8))) - C
        ang = np.arctan2(poly[:, 1], poly[:, 0]); rad = np.hypot(poly[:, 0], poly[:, 1]); o = np.argsort(ang); grid = np.linspace(-np.pi, np.pi, 1441); rt = np.interp(grid, np.r_[ang[o] - 2 * np.pi, ang[o], ang[o] + 2 * np.pi], np.tile(rad[o], 3))
        y, x = np.mgrid[:H, :W].astype(float); X, Y = x - C[0], y - C[1]
        # below the front of the rim: the same place of the rim, lower
        fx = np.cos(grid) * rt; fy = np.sin(grid) * rt; front = fy > np.interp(fx, [quad[3][0] - C[0], quad[1][0] - C[0]], [quad[3][1] - C[1], quad[1][1] - C[1]]) - 1; u = np.argsort(fx[front]); rimy = np.interp(np.arange(W) - C[0], fx[front][u], fy[front][u], left=-1e4, right=-1e4)
        over = np.clip(Y - rimy[None], 0, None); over[(rimy < -9e3)[None].repeat(H, 0)] = 0; Y2 = np.where(over > 0, rimy[None], Y); t = np.arctan2(Y2, X); r = np.hypot(X, Y2); k = r / np.interp(t, grid, rt); e = 1 / np.sqrt((np.cos(t) / rx) ** 2 + (np.sin(t) / ry) ** 2)
        wx = np.clip(X / rt.max(), -1, 1) * .8 * rx; wy = ry * np.sqrt(np.clip(1 - (wx / rx) ** 2, 0, 1))
        sx = np.where(over > 0, cx + wx, cx + np.cos(t) * e * k); sy = np.where(over > 0, cy + wy + over * (wall / 74), cy + np.sin(t) * e * k); sy[over > 76] = 1e5; sy[k > 1.012] = 1e5
        out = np.stack([nd.map_coordinates(s[..., c] * (s[..., 3] / 255 if c < 3 else 1), [sy, sx], order=1, cval=0) for c in range(4)], -1); q = np.maximum(out[..., 3:], 1) / 255; out[..., :3] /= q; im = img(out); bb = im.getbbox(); im = im.crop(bb); un = 262 / im.width
        inner = [(round(((px * .925 + C[0]) - bb[0] - im.width / 2) * un, 1), round(((py * .915 + C[1] + 4) - bb[1] - im.height / 2) * un, 1)) for px, py in poly[::6]]
        im = im.resize((780, round(im.height * 780 / im.width)), Image.LANCZOS); save(im, b, unit=[262, round(im.height * 262 / 780, 1)], marks={"inner": [list(v) for v in inner]})

for n, f in dict(norwegian=norwegian, tiramisu=tiramisu, cloud=cloud, vatrushka=vatrushka, tins=tins).items():
    if not ONLY or n in ONLY: f()
with open(META + ".lock", "w") as f:
    fcntl.flock(f, fcntl.LOCK_EX); d = json.load(open(META)); d.update(new); json.dump(d, open(META + ".tmp", "w"), separators=(",", ":"), sort_keys=True); os.replace(META + ".tmp", META)
