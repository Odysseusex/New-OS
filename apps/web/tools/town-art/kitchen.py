"""The kitchen of the town: untouched pictures of the model -> public/site/app/igra/town/kitchen/*.webp and town/kitchen.json.
    python3 kitchen.py <folder of raw pictures> [name …]      (no names = everything)
Stages of one good are laid over one another exactly (the outline of the first picture of its set is the measure), so that code can open one
over another and nothing jumps. Sheets become atlases. kitchen.json: every picture's size in design units (a big good is ~280 wide)."""
import sys, os, json, fcntl
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage, optimize

RAW = sys.argv[1]; ONLY = set(sys.argv[2:])
HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(HERE, "../..")
OUT = os.path.join(WEB, "public/site/app/igra/town/kitchen"); META = os.path.join(WEB, "src/app/app/igra/town/kitchen.json")
meta = json.load(open(META)) if os.path.exists(META) else {}; new = {}
os.makedirs(OUT, exist_ok=True)
want = lambda *n: not ONLY or any(x in ONLY for x in n)
def load(n):
    im = Image.open(f"{RAW}/{n}.png").convert("RGBA"); a = np.asarray(im).copy(); a[a[..., 3] < 20] = 0
    lab, k = ndimage.label(a[..., 3] > 0)  # crumbs of alpha lost in the background
    if k > 1:
        s = ndimage.sum_labels(np.ones(lab.shape), lab, range(1, k + 1)); a[np.isin(lab, [i + 1 for i, v in enumerate(s) if v < 60])] = 0
    return Image.fromarray(a)
def box(im, t=128): return im.getchannel("A").point(lambda v: 255 * (v > t)).getbbox()
def save(im, name, w, q=79, **m):
    h = round(im.height * w / im.width); r = im.resize((w, h), Image.LANCZOS) if w != im.width else im
    a = np.asarray(r).copy()
    if a.shape[2] == 4:
        a[a[..., 3] < 6] = 0
        # colour carried on under the edge: no dark hem when the phone scales it
        idx = ndimage.distance_transform_edt(a[..., 3] < 200, return_distances=False, return_indices=True); e = (a[..., 3] > 0) & (a[..., 3] < 200)
        a[e, :3] = a[..., :3][idx[0][e], idx[1][e]]
    Image.fromarray(a).save(f"{OUT}/{name}.webp", quality=q, method=6, alpha_quality=86)
    meta[name] = new[name] = {"px": [w, h], **m}; print(name, (w, h), os.path.getsize(f"{OUT}/{name}.webp") // 1024, "KB", m, flush=True)

# ---------- laying one outline over another
def lay(im, to, free=True):
    S = 4; A = np.asarray(to.getchannel("A").resize((to.width // S,) * 2, Image.BOX)).astype(float) / 255; B = im.getchannel("A").resize((im.width // S,) * 2, Image.BOX)
    B = np.asarray(B).astype(float) / 255
    b0, b1 = box(to), box(im)
    sx0, sy0 = (b0[2] - b0[0]) / (b1[2] - b1[0]), (b0[3] - b0[1]) / (b1[3] - b1[1]); x0 = [sx0, sy0, b0[0] - b1[0] * sx0, b0[1] - b1[1] * sy0]
    def put(p, arr): return ndimage.affine_transform(arr, [1 / p[1], 1 / p[0]], [-p[3] / S / p[1], -p[2] / S / p[0]], order=1)
    cost = lambda p: np.abs(put(p, B) - A).sum()
    r = optimize.minimize(cost, x0, method="Nelder-Mead", options={"initial_simplex": [x0] + [[x0[j] + (d if j == i else 0) for j in range(4)] for i, d in enumerate((.02, .02, 6, 6))], "xatol": 1e-4, "maxiter": 500})
    p = r.x; res = im.transform(to.size, Image.AFFINE, (1 / p[0], 0, -p[2] / p[0], 0, 1 / p[1], -p[3] / p[1]), Image.BICUBIC)
    a, b = np.asarray(res.getchannel("A")) > 128, np.asarray(to.getchannel("A")) > 128
    return res, (a & b).sum() / (a | b).sum(), p
def warp(im, to):
    """What is left of the difference: every row stretched between the two outlines, so the edges meet to the pixel."""
    a = np.asarray(im).astype(np.float32); m, t = a[..., 3] > 128, np.asarray(to.getchannel("A")) > 128; H, W = m.shape
    def edges(k):
        L = np.full(H, np.nan); R = L.copy()
        for y in np.where(k.sum(1) > 24)[0]: x = np.where(k[y])[0]; L[y], R[y] = x[0], x[-1]
        ok = ~np.isnan(L); ys = np.arange(H); return ndimage.gaussian_filter1d(np.interp(ys, ys[ok], L[ok]), 5), ndimage.gaussian_filter1d(np.interp(ys, ys[ok], R[ok]), 5)
    (l0, r0), (l1, r1) = edges(m), edges(t); xs = np.arange(W)[None]; L0, R0, L1, R1 = (v[:, None] for v in (l0, r0, l1, r1))
    k = np.clip((xs - L1) / np.maximum(R1 - L1, 1), -.2, 1.2); sx = L0 + k * (R0 - L0); sx = xs + np.clip(sx - xs, -14, 14)
    sy = np.repeat(np.arange(H)[:, None], W, 1)
    return Image.fromarray(np.stack([ndimage.map_coordinates(a[..., c], [sy, sx], order=1) for c in range(4)], -1).clip(0, 255).astype("uint8"))
def frame(im, b): return im.crop(b)

W = 800
def goods(name, first, rest, units, fix={}):
    if not want(name): return
    base = load(first); b = box(base, 40); pad = round((b[2] - b[0]) * .03); b = (max(0, b[0] - pad), max(0, b[1] - pad), min(1024, b[2] + pad), min(1024, b[3] + pad))
    u = [round(units * (b[2] - b[0]) / (b[2] - b[0] - 2 * pad), 1)]; u.append(round(u[0] * (b[3] - b[1]) / (b[2] - b[0]), 1))
    for n, key in [(first, "")] + list(rest.items()):
        im = load(n); iou = 1; p = [1, 1, 0, 0]
        if n in fix: im = fix[n](im)
        if n != first:
            if key and key.startswith("~"): key = key[1:]
            else: im, iou, p = lay(im, base)
            if iou < .995 and iou > .9: im = warp(im, base); a, c = np.asarray(im.getchannel("A")) > 128, np.asarray(base.getchannel("A")) > 128; print("  warped", n, round(iou, 4), "->", round((a & c).sum() / (a | c).sum(), 4))
        save(frame(im, b), key or name, W, unit=u, fit=round(float(iou), 4))
    meta[name + "@"] = new[name + "@"] = {"from": [b[0], b[1]], "k": round(u[0] / (b[2] - b[0]), 5)}  # raw pixels -> units
def nosmoke(im):
    a = np.asarray(im).copy(); y, x = np.mgrid[:1024, :1024]
    grey = a[..., :3].max(-1).astype(int) - a[..., :3].min(-1) < 26
    a[(x > 770) & (y < 480) & ((a[..., 3] < 232) | ((x > 850) & grey & (y < 330) & (a[..., 3] < 250)))] = 0
    lab, k = ndimage.label(a[..., 3] > 0); s = ndimage.sum_labels(np.ones(lab.shape), lab, range(1, k + 1)); a[lab != 1 + int(np.argmax(s))] = 0
    return Image.fromarray(a)

goods("patyr", "g-patyr-baked", {"g-patyr-raw": "patyr-seeds", "g-patyr-cut": "patyr-cut", "g-patyr-pressed": "patyr-pressed", "g-patyr-disc": "patyr-disc", "g-patyr-torn": "~patyr-torn"}, 272, {"g-patyr-torn": nosmoke})
goods("croissant", "g-cr-baked", {"g-cr-raw2": "croissant-raw", "g-cr-choc": "croissant-choc", "g-cr-nuts": "croissant-nuts", "g-cr-pist": "croissant-pist"}, 268)
goods("frambini", "g-fr-comb", {"g-fr-smooth": "frambini-smooth", "g-fr-white": "frambini-white"}, 252)

# the finished cake and the one without its wedge stick out above the plain one: laid over it by the cylinder alone
if want("frambini"):
    base = load("g-fr-comb"); b = box(base, 40); pad = round((b[2] - b[0]) * .03); b2 = (b[0] - pad, b[1] - pad - 26, b[2] + pad, b[3] + pad)
    k = meta["frambini@"]["k"]; low = lambda im: Image.fromarray(np.where((np.mgrid[:1024, :1024][0] > 430)[..., None], np.asarray(im), 0).astype("uint8"))
    done, iou, p = lay(low(load("g-fr-done")), low(base)); print("done", iou, p)
    done = load("g-fr-done").transform((1024, 1024), Image.AFFINE, (1 / p[0], 0, -p[2] / p[0], 0, 1 / p[1], -p[3] / p[1]), Image.BICUBIC)
    left = lambda im: Image.fromarray(np.where((np.mgrid[:1024, :1024][1] < 290)[..., None] | (np.mgrid[:1024, :1024][1] > 765)[..., None], np.asarray(im), 0).astype("uint8"))
    w, iou, p = lay(left(load("g-fr-wedge")), left(done)); print("wedge", iou, p)
    w = load("g-fr-wedge").transform((1024, 1024), Image.AFFINE, (1 / p[0], 0, -p[2] / p[0], 0, 1 / p[1], -p[3] / p[1]), Image.BICUBIC)
    U = [round((b2[2] - b2[0]) * k, 1), round((b2[3] - b2[1]) * k, 1)]
    save(done.crop(b2), "frambini-done", W, unit=U, up=round(26 * k, 2)); save(w.crop(b2), "frambini-open", W, unit=U, up=round(26 * k, 2))
    # the very piece that is missing: the finished cake where the opened one shows its inside
    P = lambda x, y: (x * p[0] + p[2], y * p[1] + p[3]); m = Image.new("L", (4096, 4096), 0)
    ImageDraw.Draw(m).polygon([tuple(4 * v for v in P(*q)) for q in ((527, 417), (768, 612), (764, 1000), (272, 1000), (277, 622))], fill=255); m = m.resize((1024, 1024), Image.LANCZOS)
    a = np.asarray(done).copy(); a[..., 3] = (a[..., 3].astype(int) * np.asarray(m) // 255).astype("uint8"); piece = Image.fromarray(a); q = box(piece, 20)
    save(piece.crop(q), "frambini-piece", 480, unit=[round((q[2] - q[0]) * k, 1), round((q[3] - q[1]) * k, 1)], at=[round(((q[0] + q[2]) / 2 - (b[0] + b[2]) / 2) * k, 1), round(((q[1] + q[3]) / 2 - (b[1] + b[3]) / 2) * k, 1)])
    # the first layers: same width, standing on the same ground
    for n, key in (("g-fr-sponge", "frambini-sponge"), ("g-fr-cream", "frambini-cream")):
        im = load(n); c = box(im); s = (b[2] - b[0]) * (1.0 if "sponge" in n else 1.035) / (c[2] - c[0]); c = (c[0] - 12, c[1] - 12, c[2] + 12, c[3] + 12); c = (max(c[0], 0), max(c[1], 0), min(c[2], 1024), min(c[3], 1024))
        save(im.crop(c), key, W, unit=[round((c[2] - c[0]) * s * k, 1), round((c[3] - c[1]) * s * k, 1)])

def one(name, raw, units, w, crop=None, q=79, poly=None, **m):
    if not want(name): return
    im = load(raw)
    if poly:
        k = Image.new("L", (4096, 4096), 0); ImageDraw.Draw(k).polygon([(4 * x, 4 * y) for x, y in poly], fill=255); k = k.resize((1024, 1024), Image.LANCZOS)
        a = np.asarray(im).copy(); a[..., 3] = (a[..., 3].astype(int) * np.asarray(k) // 255).astype("uint8"); im = Image.fromarray(a)
    if crop: im = im.crop(crop)
    im = im.crop(box(im, 16)); save(im, name, w, q, unit=[units, round(units * im.height / im.width, 1)], **m)
one("patyr-piece", "g-patyr-piece", 168, 480)
one("ball", "k-ball", 190, 560)
for i in (1, 2): one(f"tin-{i}", f"k-tin-{i}", 262, 780)
one("bowl", "k-bowl", 292, 880)
one("envelope", "k-envelope", 276, 760)
one("triangle", "k-triangle", 250, 720)
for i, (y0, y1) in enumerate(((20, 345), (360, 680), (690, 1010))): one(f"layers-{i + 1}", "k-layers", 270, 760, (0, y0, 1024, y1))
one("roll-1", "k-rolls", 262, 700, poly=[(40, 236), (985, 236), (985, 320), (40, 320)])
one("roll-2", "k-rolls", 236, 660, poly=[(100, 505), (205, 501), (300, 500), (395, 496), (402, 480), (500, 474), (600, 482), (690, 494), (770, 496), (930, 515), (930, 660), (100, 660)])
one("roll-3", "k-rolls", 212, 640, (0, 670, 1024, 1024))
one("open-1", "g-cr-open", 268 * 645 / 890, 560, poly=[(0, 0), (700, 0), (700, 290), (165, 640), (0, 640)])
one("open-2", "g-cr-open", 268 * 655 / 890, 580, poly=[(340, 660), (560, 400), (700, 395), (1024, 395), (1024, 1024), (340, 1024)])
for i in range(1, 5): one(f"stand-{i}", f"k-stand-{i}", [0, 330, 338, 334, 338][i], 840, q=78)
one("tray", "k-tray", 330, 780, q=76)
one("hand", "k-hand", 74, 300)

if want("oven"):
    o, s = load("k-oven-open"), load("k-oven-shut"); a, b = np.asarray(o).copy(), np.asarray(s).copy(); base = b.copy(); base[245:800, 60:964] = a[245:800, 60:964]
    base[800:836, 60:964] = b[842:843, 60:964]  # the panel under the door
    full = (10, 34, 1014, 1004); u = 430 / 1004
    save(Image.fromarray(base).crop(full), "oven", 1000, 78, unit=[430, round(970 * u, 1)])
    R = lambda r, rad: np.asarray((lambda m: (ImageDraw.Draw(m).rounded_rectangle([v * 4 for v in r], rad * 4, fill=255), m.resize((1024, 1024), Image.LANCZOS))[1])(Image.new("L", (4096, 4096), 0))).astype(float) / 255
    door = b.astype(float); door[..., 3] *= R((67, 254, 957, 836), 46); glass = R((122, 338, 904, 762), 22)
    st = Image.new("L", (1024, 1024), 0); d = ImageDraw.Draw(st); d.polygon([(262, 330), (315, 330), (120, 700), (120, 590)], fill=255); d.polygon([(838, 330), (880, 330), (690, 770), (648, 770)], fill=255); st = np.asarray(st.filter(ImageFilter.GaussianBlur(1))).astype(float) / 255
    ga = .16 + .12 * st; gc = np.stack([(70 * .16 + 255 * .12 * st) / ga, (24 * .16 + 246 * .12 * st) / ga, (8 * .16 + 225 * .12 * st) / ga], -1)
    door[..., :3] = door[..., :3] * (1 - glass[..., None]) + gc * glass[..., None]; door[..., 3] = door[..., 3] * (1 - glass) + 255 * ga * glass
    c = (64, 250, 960, 840); save(Image.fromarray(door.clip(0, 255).astype("uint8")).crop(c), "oven-door", 900, 84, unit=[round(896 * u, 1), round(590 * u, 1)], at=[round((c[0] - full[0]) * u, 1), round((c[1] - full[1]) * u, 1)])
    flap = a.copy(); flap[:757] = 0; flap[757:800, :76] = 0; flap[757:800, 946:] = 0; yy, xx = np.mgrid[:1024, :1024]; body = (yy < 800) & (xx > 156) & (xx < 870) & (yy < 772); flap[body] = 0
    side = (yy >= 757) & (yy < 870) & (((xx < 66 - (yy - 795) * .62)) | (xx > 958 + (yy - 795) * .62)); flap[side] = 0
    c = (0, 752, 1024, 1000); save(Image.fromarray(flap).crop(c), "oven-flap", 1000, 84, unit=[round(1024 * u, 1), round(248 * u, 1)], at=[round((c[0] - full[0]) * u, 1), round((c[1] - full[1]) * u, 1)])

def sheet(name, raws, grid, cell, names, q=76):
    if not want(name): return
    n = len(names); cols = min(6, n) if n > 9 else 3 if n == 9 else 4; cols = 4 if n == 16 else cols; rows = -(-n // cols); A = Image.new("RGBA", (cols * cell, rows * cell)); at = {}; i = 0
    for raw in raws:
        im = load(raw); a = np.asarray(im); lab, k = ndimage.label(ndimage.binary_dilation(a[..., 3] > 30, iterations=3)); g = 1024 / grid
        cen = ndimage.center_of_mass(a[..., 3] > 30, lab, range(1, k + 1)); own = np.zeros(k + 1, int) - 1
        for j, (y, x) in enumerate(cen): own[j + 1] = int(y // g) * grid + int(x // g)
        for c in range(grid * grid):
            m = np.where((own[lab] == c)[..., None], a, 0).astype("uint8"); p = Image.fromarray(m); p = p.crop(box(p, 16)); s = (cell - 6) / max(p.size); p = p.resize((max(1, round(p.width * s)), max(1, round(p.height * s))), Image.LANCZOS)
            x, y = (i % cols) * cell, (i // cols) * cell; A.paste(p, (x + (cell - p.width) // 2, y + (cell - p.height) // 2)); at[names[i]] = [x + (cell - p.width) // 2, y + (cell - p.height) // 2, p.width, p.height]; i += 1
    save(A, name, A.width, q, at=at)
sheet("heaps", ["k-heaps-1", "k-heaps-2"], 3, 228, ["flour", "milk", "butter", "egg", "sugar", "choc", "berries", "cream", "curd", "nuts", "rye", "sesame", "banana", "starter", "cocoa", "pistachio", "jar", "crumble"])
sheet("bits", ["k-bits"], 4, 100, ["raspberry", "cherry", "dark", "milkchoc", "nut", "nut2", "pist", "pist2", "crumb", "crumb2", "curd", "butter", "banana", "half", "white", "black"])
sheet("tools", ["k-tools"], 3, 310, ["pin", "knife", "sieve", "pan", "bag", "comb", "whisk", "spoon", "press"])
if want("table"):
    im = Image.open(f"{RAW}/k-table.png").convert("RGB").crop((324, 250, 1024, 950)); a = np.asarray(im).astype(float); g = a.mean(-1, keepdims=True)
    a = g + (a - g) * .84; a = a * .86 + np.array([255, 232, 196]) * .17; save(Image.fromarray(a.clip(0, 255).astype("uint8")), "table", 1024, 72)
# goods.py writes into the same file, perhaps at the same time
with open(META + ".lock", "w") as f:
    fcntl.flock(f, fcntl.LOCK_EX); d = json.load(open(META)) if os.path.exists(META) else {}; d.update(new); json.dump(d, open(META + ".tmp", "w"), separators=(",", ":"), sort_keys=True); os.replace(META + ".tmp", META)
