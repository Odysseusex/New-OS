"""The homes, their roofs in three colours, front gardens, fences that knit, the swing, the signpost, the unlit lamp.
Everything is made again from art/raw by:  python3 homes.py [homes gardens deco fences swing monument]   (see art/HOMES.md)"""
import sys
import pack
from kit import *
from fit import fit
from PIL import ImageDraw, ImageFont

LOOKS, STOREYS, CELLS = (1, 2, 3, 4, 5), (0, 1, 2), 2
HUE = {1: [345, 50], 2: [158, 192], 3: [158, 192], 4: [158, 192], 5: [158, 192]}
# brick red, turquoise, honey: where the three glazes are learnt from: picture, hue, polygon
GLAZE = [("h-1-0", [345, 50]), ("h-2-0", [158, 192]), ("d-gazebo", [30, 52])]
RED, TEAL, HONEY, BLUE = range(4)
PAINTED = {1: RED, 2: TEAL, 3: TEAL, 4: TEAL, 5: TEAL}
ROOFS = {1: [RED, TEAL, HONEY], 2: [TEAL, RED, BLUE], 3: [HONEY, TEAL, RED], 4: [BLUE, RED, TEAL], 5: [TEAL, HONEY, BLUE]}
# the roof of the first home is red beside honey wood, so it is given by hand (raw px of h-1-0)
ROOF1 = [(300, 6), (345, 30), (690, 243), (784, 286), (888, 360), (922, 386), (905, 412), (862, 404), (505, 573), (94, 377), (99, 360), (284, 28)]
CHIMNEY1 = [(670, 130), (792, 130), (792, 190), (781, 303), (763, 297), (690, 252), (680, 240)]
CANOPY1 = [(564, 600), (600, 558), (612, 550), (705, 506), (762, 543), (788, 563), (780, 577), (740, 563), (722, 564), (618, 630)]
DORMER1 = [(296, 455), (373, 388), (452, 483), (508, 461), (470, 520), (452, 565), (441, 614), (425, 614), (420, 640), (410, 638), (398, 618), (340, 598), (334, 613), (318, 602), (298, 587), (296, 505), (318, 500), (320, 455)]
def small(p): return [(x * .735 + 135.7, y * .735 + 267) for x, y in p]
def up(p): return [(x, 45 + (y - 282) * .9755) for x, y in p]

def have(name): return os.path.exists(os.path.join(RAW, name + ".png"))
def keep(name, a): image(a).save(os.path.join(RAW, name + ".png"))

def clean(a, r=3.5):
    """The model's faint clouds round a picture go; its soft edge stays."""
    al = a[..., 3]; far = nd.distance_transform_edt(~blobs(al > 215, 200)) > r; al[far] = 0; return a

def source(look, st):
    """Small repairs of the raw picture, kept apart from it."""
    n = f"h-{look}-{st}"
    if n == "h-1-1":      # the leaf of the vane looked like a crescent
        a = load(n); a[212:247, 330:364, 3] = 0; keep("x-" + n, a); return "x-" + n
    a = load(n); c = clean(a.copy())
    if (a[..., 3] - c[..., 3]).sum() > 255 * 400: keep("x-" + n, c); return "x-" + n
    return n

def covered(a, look, st):
    """Where the coloured tiles are, 0…1."""
    h0, h1 = HUE[look]; h, s, v = hsv(a); al = a[..., 3] > 60
    hit = al & (((h >= h0) & (h <= h1)) if h0 < h1 else ((h >= h0) | (h <= h1))) & (s > (.35 if look == 1 else .4))
    if look == 1:
        t = (lambda p: p) if st == 0 else small if st == 1 else (lambda p: up(small(p)))
        yes = [t(ROOF1), CANOPY1 if st == 0 else [(x, y - 25 * (st == 2)) for x, y in small(CANOPY1)]]; no = [t(CHIMNEY1)] + ([DORMER1 if st == 1 else up(DORMER1)] if st else [])
        hit = nd.binary_closing(hit & inside(hit.shape, yes), iterations=5) & inside(hit.shape, yes) & ~inside(hit.shape, no) & al
    else: hit = nd.binary_closing(blobs(nd.binary_opening(hit), 120), iterations=3) & al
    return nd.gaussian_filter(hit.astype(np.float32), .8)

def light(a): return a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114
Q = np.linspace(0, 1, 65)
def glaze(k, memo={}):
    """How a glaze goes from its darkest to its brightest: 65 mean colours."""
    if k == BLUE:
        g = glaze(TEAL) / 255; l = g @ np.array([.299, .587, .114]); o = np.stack([g[:, 1] * .36 + l * .1, g[:, 1] * .62 + l * .02, g[:, 1] * 1.04 + .06], -1); t = np.clip((l - .62) / .38, 0, 1)[:, None]
        return np.clip(o * (1 - t) + g.max(1)[:, None] * t, 0, 1) * 255
    if k not in memo:
        n, (h0, h1) = GLAZE[k]; a = load(n)
        if k == 0: hit = covered(a, 1, 0) > .9
        else: h, s, v = hsv(a); hit = blobs(nd.binary_opening((h >= h0) & (h <= h1) & (s > .45) & (a[..., 3] > 200)), 400)
        if k == 2: hit &= inside(hit.shape, [[(0, 0), (1024, 0), (1024, 505), (0, 505)]])
        c = a[hit][:, :3]; c = c[np.argsort(light(c))]; i = (Q * (len(c) - 1)).astype(int); w = len(c) // 90
        memo[k] = np.stack([c[max(0, j - w):j + w + 1].mean(0) for j in i])
    return memo[k]

def coloured(a, w, k):
    """The tiles in another glaze, light for light: the darkest groove gets its darkest, the gloss its gloss."""
    l = light(a); q = np.quantile(l[w > .8], Q); q = np.maximum.accumulate(q + Q * 1e-3); t = np.interp(l, q, Q); g = glaze(k)
    c = np.stack([np.interp(t, Q, g[:, j]) for j in range(3)], -1); o = a.copy(); o[..., :3] = a[..., :3] * (1 - w[..., None]) + c * w[..., None]; return o

def homes():
    for look in LOOKS:
        for st in STOREYS:
            n = f"h-{look}-{st}"
            if not have(n): print("no raw", n); continue
            src = source(look, st); a = load(src); w = covered(a, look, st); pic, an, M, rep = fit(src, CELLS, limit=.07, quiet=True); size = (pic.shape[1], pic.shape[0])
            gl = pack.white(np.clip(warp(pack.white(pack.glow(a, n)[0]), M, size)[..., 3] / 255, 0, 1))
            for k, g in enumerate(ROOFS[look]):
                p = pic if g == PAINTED[look] else sharpen(warp(coloured(a, w, g), M, size))
                pack.save(n + (f"-{k}" if k else ""), p, an, CELLS, pack.points(n, M), [("glow", gl)] if not k else ())
            with lock():
                d = index(); merge({f"{n}-{k}": {**d[f"{n}-{k}"], "glow": d[n]["glow"]} for k in (1, 2)})

# ── putting pieces together on a plot ──
SS = 2                                      # drawn twice as large, then halved
class Plot:
    """A square of n cells; i runs down-right, j down-left, the front corner is (n, n). Layers are laid one over another."""
    def __init__(s, n, up=260, side=24):
        s.n = n; s.W = int(n * PX + 2 * side); s.H = int(n * PX * K + up + 12); s.up = up; s.side = side
        s.a = np.zeros((s.H * SS, s.W * SS, 4), np.float32); s.lamps = []
    def at(s, i, j, z=0): return np.array([s.W / 2 + (i - j) * PX / 2, s.up + (i + j) * PX / 2 * K - z])
    def over(s, b):
        q = b[..., 3:] / 255; p = s.a; oa = q + p[..., 3:] / 255 * (1 - q); s.a = np.concatenate([np.where(oa > 0, (b[..., :3] * q + p[..., :3] * p[..., 3:] / 255 * (1 - q)) / np.maximum(oa, 1e-4), 0), oa * 255], -1)
    def lay(s, a, M):
        N = np.array(M, float) * SS; s.over(warp(a, N, (s.W * SS, s.H * SS)))
    def put(s, name, i, j, k, foot, flip=False, shear=0.):
        """A raw piece stands with the raw point `foot` on (i, j), k packed px to a raw px; shear leans it onto an axis."""
        a = clean(load(name)); x, y = s.at(i, j); f = -1 if flip else 1; M = np.array([[k * f, 0, x - k * f * foot[0]], [shear * k, k, y - k * foot[1] - shear * k * foot[0]]]); s.lay(a, M)
        return lambda q: M @ np.array([*q, 1])
    def run(s, name, p, q, a, b, tall=1., flip=False):
        """A raw piece from raw point p to q is stretched along the ground from cell a to cell b; upright stays upright."""
        A, B = s.at(*a), s.at(*b); r = load(name)
        if flip: W = r.shape[1] - 1; r = r[:, ::-1].copy(); p, q = (W - q[0], q[1]), (W - p[0], p[1])
        k = (B[0] - A[0]) / (q[0] - p[0]); ky = abs(k) * tall; sh = (B[1] - A[1] - ky * (q[1] - p[1])) / (q[0] - p[0])
        s.lay(clean(r), [[k, 0, A[0] - k * p[0]], [sh, ky, A[1] - ky * p[1] - sh * p[0]]])
    def done(s):
        h, w = s.a.shape[:2]; p = premul(s.a).reshape(h // SS, SS, w // SS, SS, 4).mean((1, 3)); return sharpen(unmul(p), .3)
    def cropped(s, pad=2):
        p = s.done(); ys, xs = np.where(p[..., 3] > 8); x0, y0, x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad), xs.max() + pad + 1, ys.max() + pad + 1
        c = s.at(s.n, s.n); return p[y0:y1, x0:x1], (c[0] - x0, c[1] - y0), (x0, y0)
    def glow(s, org, shape):
        if not s.lamps: return ()
        yy, xx = np.mgrid[:shape[0], :shape[1]]; w = np.zeros(shape[:2], np.float32)
        for x, y, r in s.lamps: d = np.hypot(xx - x + org[0], yy - y + org[1]) / r; w = np.maximum(w, np.maximum(np.clip(1.5 - d * 1.5, 0, 1), np.exp(-(d / 2.4) ** 2) * .6))
        e = np.minimum.reduce([xx, yy, shape[1] - 1 - xx, shape[0] - 1 - yy]) / 9; return [("glow", pack.white(w * np.clip(e, 0, 1)))]

# ── front gardens ──
# where the way in lies: edge (r = the right front edge, l = the left one), from … to, 0 = the front corner, 1 = the far end
WAY = {1: ("r", .24, .70), 2: ("r", .0, .24), 3: ("r", .05, .34), 4: ("r", .40, .68), 5: ("l", .0, .28)}
FLOWERS = {1: "y-flowers-1", 2: "y-flowers-1", 3: "y-flowers-2", 4: "y-flowers-1", 5: "y-flowers-2"}
def edge(e, t, inset=.07):
    u = 2 - inset - t * (2 - 2 * inset); return (2 - inset, u) if e == "r" else (u, 2 - inset)
def spans(look, e, pad=0.):
    w, a, b = WAY[look]
    return [(0., 1.)] if w != e else [q for q in ((0., a - pad), (b + pad, 1.)) if q[1] - q[0] > .06]
def edge_run(p, name, a, b, e, t0, t1, inset, tall):
    """A piece drawn along i; on the right edge it is mirrored, so its uprights stay straight."""
    A, B = edge(e, t1, inset), edge(e, t0, inset)
    p.run(name, a, b, B, A, tall, True) if e == "r" else p.run(name, a, b, A, B, tall)
def border(p, look, inset, tall=.92, step=.95):
    for e in "lr":
        for a, b in spans(look, e, .01):
            n = max(1, round((b - a) * 2 / step)); ts = np.linspace(a, b, n + 1)
            for t0, t1 in reversed(list(zip(ts, ts[1:]))): edge_run(p, FLOWERS[look], (104, 168), (352, 306), e, t0, t1, inset, tall)
def post(p, e, t, inset): p.put("y-post", *edge(e, t, inset), .2, (231, 312))
def fence(p, look, e, a, b, inset):
    n = max(1, round((b - a) * 2 / .98)); ts = np.linspace(a, b, n + 1)
    for k in range(n, 0, -1):
        post(p, e, ts[k], inset); edge_run(p, "y-picket", (116, 222), (380, 352), e, ts[k - 1], ts[k], inset, .86)
    post(p, e, ts[0], inset)
def lamp(p, e, t, inset):
    m = p.put("y-lamp", *edge(e, t, inset), .185, (231, 322)); x, y = m((231, 190)); p.lamps.append((x, y, 10))
def garden(look, stage):
    p = Plot(2); was = WAY[look]; w, a, b = was; o = "l" if w == "r" else "r"; c, half = (a + b) / 2, max(.19, (b - a) / 2 + .01); c = max(c, half + .02)
    if stage == 3: WAY[look] = (w, round(c - half - .02, 3), c + half + .03)      # the arch is wider than some of the ways
    if stage == 1: border(p, look, .15)
    else:
        for e in "lr":
            for q in spans(look, e): fence(p, look, e, *q, .13)
        border(p, look, .035, .8, .7)
    if stage == 2: [lamp(p, w, t, .1) for t in ([b + .05] if a < .06 else [b + .05, a - .05])]
    if stage == 3:
        p.put("d-birdhouse", *edge(o, .9, .1), .27, (241, 372)); lamp(p, w, .93, .1); lamp(p, o, .45, .08)
        # the arch stands with its two feet on the edge, one at each side of the way
        if w == "r": p.run("d-arch", (163, 384), (331, 356), edge(w, c - half, .05), edge(w, c + half, .05), 1.12)
        else: p.run("d-arch", (163, 384), (331, 356), edge(w, c + half, .05), edge(w, c - half, .05), 1.12, True)
    WAY[look] = was; pic, an, org = p.cropped(); pack.save(f"y-{look}-{stage}", pic, an, 2, None, p.glow(org, pic.shape))
def gardens():
    for look in LOOKS:
        for st in (1, 2, 3): garden(look, st)

# ── decorations: name, packed width, raw middle of what it stands on (None = of a square bed: found), lean, lamp ──
def unlit():
    """The lamp was drawn burning: its glass becomes the clear pale blue of our windows."""
    a = clean(load("d-lamp-lit"), 2.5); h, s, v = hsv(a); g = nd.binary_dilation(blobs((h > 20) & (h < 62) & (s > .25) & (v > .62) & inside(h.shape, [[(196, 120), (268, 120), (262, 180), (204, 180)]]), 40), iterations=1) & inside(h.shape, [[(196, 120), (268, 120), (262, 180), (204, 180)]])
    w = nd.gaussian_filter(g.astype(np.float32), 1)[..., None]; l = np.clip(light(a) / 255, 0, 1)[..., None]; a[..., :3] = a[..., :3] * (1 - w) + (np.array([104, 150, 186]) + l * np.array([96, 84, 66])) * w; keep("d-lamp", a)
def word():
    """«Ақтөбе» on the empty board, pressed into the wood."""
    a = load("d-sign-empty"); im = image(a); S = 4; t = Image.new("L", (im.width * S, im.height * S), 0); d = ImageDraw.Draw(t); F = [ImageFont.truetype(os.path.join(TOWN, f"nunito-{k}.ttf"), 47 * S) for k in (24, 25)]
    for f in F: f.set_variation_by_axes([900])
    W = [(c, F[c not in "қө"]) for c in "Ақтөбе"]; x = 231 * S - sum(f.getlength(c) for c, f in W) / 2
    for c, f in W: d.text((x, 216 * S), c, font=f, fill=255, anchor="ls"); x += f.getlength(c)
    m = np.asarray(t.resize(im.size, Image.LANCZOS)).astype(np.float32) / 255
    low = np.roll(m, 2, 0) * (1 - m); a[..., :3] = a[..., :3] * (1 - low[..., None] * .75) + 255 * low[..., None] * .75; a[..., :3] = a[..., :3] * (1 - m[..., None]) + np.array([112, 52, 18]) * m[..., None]; keep("d-sign", a)
BED = {"d-tulips": 118, "d-daisies": 118, "d-bed": 118, "d-sandbox": 118, "d-hedge": 126}          # fill their square: the middle lies half a diamond above the lowest point
FREE = {  # width, raw foot point, shear
    "d-birch": (118, (228, 368), 0), "d-spruce": (124, (231, 366), 0), "d-tree": (126, (229, 366), 0), "d-cherry": (128, (229, 366), 0), "d-lilac": (110, (231, 322), 0),
    "d-lamp": (37, (231, 358), 0), "d-bench": (104, (236, 318), -.2), "d-stone": (112, (233, 318), 0), "d-barrel": (82, (225, 322), 0), "d-sign": (116, (231, 362), 0),
    "d-parasol": (124, (229, 346), 0), "d-breadcart": (112, (225, 318), 0), "d-flags": (126, (231, 350), 0), "d-arch": (112, (247, 368), -.38), "d-clock": (57, (231, 384), 0), "d-wheat": (84, (230, 362), 0),
    "d-birdhouse": (58, (241, 368), 0), "d-birdbath": (80, (216, 326), 0), "s-peg": (54, (236, 334), 0)}
LAMPS = {"d-lamp": [(231, 148, 26)], "d-clock": [(231, 153, 40)]}
def low_hedge():
    """The clipped block was drawn as high as it is wide: its crown comes down over its sides."""
    a = clean(load("d-hedge-high")); ys, xs = np.where(a[..., 3] > 140); W = np.ptp(xs); top, cx = ys.min(), (xs.min() + xs.max()) / 2; drop = int(W * .27)
    yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]; rim = top + W * K - np.abs(xx - cx) * K + W * .02 + 5 * np.sin(xx * .31) + 4 * np.sin(xx * .83)   # the front rim of the crown, leafy
    crown = a.copy(); crown[..., 3] *= np.clip((rim - yy) / 5, 0, 1); crown = np.roll(crown, drop, 0); side = a.copy(); side[..., 3] *= yy > top + W * K / 2 + drop
    q = crown[..., 3:] / 255; o = side.copy(); o[..., :3] = crown[..., :3] * q + side[..., :3] * (1 - q); o[..., 3] = np.maximum(crown[..., 3], side[..., 3]); keep("d-hedge", o)
def deco():
    unlit(); word(); low_hedge()
    for n, w in BED.items():
        p = Plot(1, 120); a = clean(load(n)); ys, xs = np.where(a[..., 3] > 140); k = w / np.ptp(xs); W = np.ptp(xs) * K / 2; p.put(n, .5, .5, k, ((xs.min() + xs.max()) / 2, ys.max() - W)); pic, an, org = p.cropped(); pack.save(n, pic, an, 1)
    for n, (w, foot, sh) in FREE.items():
        p = Plot(1, 240, 40); a = clean(load(n)); xs = np.where(a[..., 3] > 140)[1]; k = w / np.ptp(xs); m = p.put(n, .5, .5, k, foot, False, sh)
        for x, y, r in LAMPS.get(n, []): q = m((x, y)); p.lamps.append((*q, r * k))
        pic, an, org = p.cropped(20 if p.lamps else 2); pack.save(n, pic, an, 1, None, p.glow(org, pic.shape))
    for n, lim in (("d-pond", .08), ("d-yurt", .08), ("d-gazebo", .08), ("d-icecream", .09)):
        pic, an, M, rep = fit(n, 2, limit=lim, quiet=True); a = load(n); size = (pic.shape[1], pic.shape[0]); sheets = ()
        if n in ("d-icecream", "d-yurt", "d-gazebo"):
            marks_of = {"d-icecream": [(432, 640, 34), (708, 608, 34), (563, 700, 74)], "d-yurt": [(513, 398, 52)], "d-gazebo": [(512, 590, 84)]}[n]
            w = pack.glow(a, n)[0].astype(np.float32); yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
            for x, y, r in marks_of: d = np.hypot(xx - x, yy - y) / r; w = np.maximum(w, np.maximum(np.clip(1.4 - d * 1.2, 0, .9), np.exp(-(d / 1.9) ** 2) * .5))
            sheets = [("glow", warp(pack.white(w * a[..., 3] / 255), M, size))]
        pack.save(n, pic, an, 2, pack.points(n, M), sheets)
    # the balloon: 2 x 2, its meadow patch in the middle; it sways about its pegs
    p = Plot(2, 420); k = 226 / 560; m = p.put("d-balloon", 1, 1, k, (513, 918)); pic, an, org = p.cropped(); pack.save("d-balloon", pic, an, 2, {"at": {"basket": [round(float(c), 1) for c in np.array(m((513, 835))) - org]}})

# ── fences that knit ──
ARMS = [(1, 1, 0), (2, 0, 1), (4, -1, 0), (8, 0, -1)]
def knit(name, segment, p0, p1, tall, postpiece=None):
    """Posts stand in the middle of the cells, a segment reaches from middle to middle: every cell draws its halves."""
    def cell(bits, alone=False):
        p = Plot(1, 90, 34); c = .5
        half = lambda di, dj: p.run(segment, p0, p1, *(((c - 1, c), (c, c)) if di < 0 else ((c, c), (c + 1, c)) if di else ((c, c), (c, c - 1)) if dj < 0 else ((c, c + 1), (c, c))), tall, dj != 0)
        if alone: p.run(segment, p0, p1, (0, c), (1, c), tall) if not postpiece else (postpiece(p, 0.04, c), p.run(segment, p0, p1, (0.04, c), (.96, c), tall), postpiece(p, .96, c))
        else:
            for b, di, dj in (ARMS[2], ARMS[3], ARMS[0], ARMS[1]):
                if not bits & b: continue
                q = Plot(1, 90, 34); q.a *= 0; keep_a = p.a; p.a = q.a; half(di, dj)
                # only the half inside the cell: cut upright at the cell's border
                x = np.arange(p.a.shape[1]) / SS; mid = p.at(c, c)[0]; e = p.at(c + di / 2, c + dj / 2)[0]; lo, hi = min(mid, e), max(mid, e); p.a[:, (x < lo - 1.5) | (x >= hi), 3] = 0; part = p.a; p.a = keep_a; p.over(part)
                if postpiece and b in (8, 4) and not bits & 3: postpiece(p, c, c)
            if postpiece: postpiece(p, c, c)
        return p
    pages = [cell(b, b == 0).done() for b in range(16)]; h, w = pages[0].shape[:2]; page = np.zeros((h * 4, w * 4, 4), np.float32); ent = {}; an = Plot(1, 90, 34).at(1, 1)
    for b, a in enumerate(pages): x, y = b % 4 * w, b // 4 * h; page[y:y + h, x:x + w] = a; ent[f"{name}:{b}"] = dict(file="", w=w, h=h, x=x, y=y, ax=round(float(an[0]), 1), ay=round(float(an[1]), 1), size=1, density=DENSITY, mask=bits_of(a))
    with lock():
        f, n = write(name + "-knit", image(bleed(page)))
        for e in ent.values(): e["file"] = f
        merge(ent)
    pic, an, org = cell(0, True).cropped(); pack.save(name, pic, an, 1); print(name, "16 cells", w, h, f"{n / 1024:.0f} KB")
bits_of = bits
def fences():
    a = load("d-wattle"); a[~inside(a.shape[:2], [[(98, 105), (140, 105), (140, 252), (98, 252)]]), 3] = 0; keep("x-wattle-post", a)
    knit("d-wattle", "d-wattle", (122, 236), (342, 336), 1.0, lambda p, i, j: p.put("x-wattle-post", i, j, 64 / 220, (122, 236)))
    knit("d-fence", "y-picket", (116, 222), (380, 352), .95, lambda p, i, j: p.put("y-post", i, j, .225, (231, 312)))

# ── the swing: back, seat in nine positions, the near tripod in front ──
def capsule(shape, p, q, r, ball):
    yy, xx = np.mgrid[:shape[0], :shape[1]].astype(np.float32); d = np.subtract(q, p); t = np.clip(((xx - p[0]) * d[0] + (yy - p[1]) * d[1]) / (d @ d), 0, 1)
    return (np.hypot(xx - p[0] - t * d[0], yy - p[1] - t * d[1]) < r) | (np.hypot(xx - q[0], yy - q[1]) < ball)
def swing():
    a = clean(load("s-swing")); pic, an, M, rep = fit("s-swing", 2, quiet=True); size = (pic.shape[1], pic.shape[0]); S = a.shape[:2]
    near = capsule(S, (679, 478), (496, 926), 27, 35) | capsule(S, (700, 487), (710, 738), 23, 30) | capsule(S, (729, 487), (891, 732), 27, 31) | inside(S, [[(654, 352), (690, 338), (746, 352), (748, 470), (738, 575), (662, 575), (652, 440)]])
    h, s, v = hsv(a); near &= ~((h > 62) & (h < 140) & (s > .35)); near = nd.binary_opening(near)
    front = a.copy(); front[..., 3] *= nd.gaussian_filter(near.astype(np.float32), .8)
    seat = clean(load("s-swing-seat")); L, R = np.array([280., 133]), np.array([697., 318]); P, Q = np.array([392., 269]), np.array([606., 385]); k = (Q - P)[0] / (R - L)[0]; ky = .6
    sh = ((Q - P)[1] - ky * (R - L)[1]) / (R - L)[0]; B = np.array([[k, 0, P[0] - k * L[0]], [sh, ky, P[1] - ky * L[1] - sh * L[0]], [0, 0, 1]])   # seat picture -> frame picture, at rest
    m = (Q - P)[1] / (Q - P)[0]; c = P[1] - m * P[0]
    def turned(deg):
        t = np.radians(deg); sn, cs = np.sin(t), np.cos(t)                    # r = y - (m x + c) = length below the beam; it swings along the j axis
        return np.array([[1 + m * sn * .866, -sn * .866, c * sn * .866], [m - m * (cs + sn * .5), cs + sn * .5, c - c * (cs + sn * .5)], [0, 0, 1]]) @ B
    N = np.vstack([M, [0, 0, 1]]); pad = 30; big = (size[0] + 2 * pad, size[1] + 2 * pad); T = np.array([[1, 0, pad], [0, 1, pad], [0, 0, 1]])
    F = [sharpen(warp(seat, (T @ N @ turned(d))[:2], big)) for d in np.linspace(-30, 30, 9)]
    al = np.max([f[..., 3] for f in F], 0); ys, xs = np.where(al > 6); x0, y0, x1, y1 = xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3; w, hh = x1 - x0, y1 - y0; page = np.zeros((hh * 3, w * 3, 4), np.float32); ent = {}
    for i, f in enumerate(F): x, y = i % 3 * w, i // 3 * hh; page[y:y + hh, x:x + w] = f[y0:y1, x0:x1]; ent[f"s-swing-seat:{i}"] = dict(file="", w=int(w), h=int(hh), x=int(x), y=int(y), ax=round(float(an[0] + pad - x0), 1), ay=round(float(an[1] + pad - y0), 1), size=2, density=DENSITY)
    fr = sharpen(warp(front, M, size)); q = Plot(2); q.a = pic; q.over(F[4][pad:-pad, pad:-pad]); q.over(fr)
    pack.save("s-swing", q.a, an, 2); pack.save("s-swing-back", pic, an, 2)
    ys, xs = np.where(fr[..., 3] > 8); u, t = xs.min() - 2, ys.min() - 2; pack.save("s-swing-front", fr[t:ys.max() + 3, u:xs.max() + 3], (an[0] - u, an[1] - t), 2)
    g = F[4]; ys, xs = np.where(g[..., 3] > 8); u, t = xs.min() - 2, ys.min() - 2; at = {k: [round(float(c), 1) for c in (T @ N @ np.array([*p, 1]))[:2] - [u, t]] for k, p in (("p", P), ("q", Q))}
    pack.save("s-swing-rest", g[t:ys.max() + 3, u:xs.max() + 3], (an[0] + pad - u, an[1] + pad - t), 2, {"at": at})
    with lock():
        f, n = write("s-swing-seat", image(bleed(page)))
        for e in ent.values(): e["file"] = f
        merge(ent)
    print("s-swing-seat 9 frames", w, hh, f"{n / 1024:.0f} KB")

# ── the plinth and its small cloth ──
def monument():
    pic, an, M, rep = fit("m-plinth", 2, quiet=True); at = {k: [round(float(c), 1) for c in M @ np.array([*p, 1])] for k, p in (("top", (503, 592)), ("plate", (508, 821)))}
    pack.save("m-plinth", pic, an, 2, {"at": at})
    a = clean(load("m-cloth")); k = 166 / 930; x, y = at["top"]; ys, xs = np.where(a[..., 3] > 8); N = np.array([[k, 0, x - k * 512], [0, k, y + 4 - k * 760]]); q = N @ np.array([[xs.min(), ys.min(), 1], [xs.max(), ys.max(), 1]], float).T
    x0, y0 = np.floor(q.min(1)) - 2; x1, y1 = np.ceil(q.max(1)) + 3; N[:, 2] -= (x0, y0); pack.save("m-cloth", sharpen(warp(a, N, (int(x1 - x0), int(y1 - y0)))), (an[0] - x0, an[1] - y0), 2)

if __name__ == "__main__":
    for job in sys.argv[1:] or ["homes", "gardens", "deco", "fences", "swing", "monument"]: globals()[job]()
