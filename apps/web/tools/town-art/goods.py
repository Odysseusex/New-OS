"""Our goods beside the three full shows: untouched pictures of the model (art/raw/g-*.png) ->
    python3 goods.py [stages|pics] [good …]
stages: town/kitchen/<good>[-<stage>].webp + kitchen.json — every stage laid exactly over the finished one (match.py), one frame for the whole set,
        in the same units as kitchen.py's own, with the points the finger needs (`marks`).
pics:   town/goods/<good>-s|m|l.webp — the finished good alone on a square, equally large to the eye: GoodPic. Also igra/goods/<id>.webp for the breads.
Needs kitchen.py's raw pictures for patyr, croissant and frambini."""
import sys, os, json, fcntl
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from match import load, lay, move, warp, fit, shift, box, solid, LEAST

HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(HERE, "../.."); IGRA = os.path.join(WEB, "public/site/app/igra")
KIT = f"{IGRA}/town/kitchen"; PICS = f"{IGRA}/town/goods"; META = os.path.join(WEB, "src/app/app/igra/town/kitchen.json")
args = sys.argv[1:]; what = args.pop(0) if args and args[0] in ("stages", "pics") else None; ONLY = set(args)
W = 840

# ---------- colour: what the model painted too yellow, too orange, too cold
def hsv(a): return np.asarray(Image.fromarray(a[..., :3].astype("uint8")).convert("HSV")).astype(float)
def soft(v, lo, hi): return np.clip((v - lo) / (hi - lo), 0, 1)
def grade(f):
    def run(im):
        a = np.asarray(im).astype(float).copy(); a[..., :3] = np.clip(f(a[..., :3], hsv(a)), 0, 255); return Image.fromarray(a.astype("uint8"))
    return run
def ivory(rgb, h):
    """White chocolate: ivory instead of custard; milk chocolate: brown instead of orange."""
    y = rgb.mean(-1, keepdims=True); light = (soft(h[..., 2], 205, 232) * soft(150 - h[..., 1], 0, 45))[..., None]
    white = y + (rgb - y) * .55 + np.array([10, 9, 10]); mid = (soft(h[..., 1], 92, 130) * soft(h[..., 2], 70, 130))[..., None] * (1 - light)
    brown = (y + (rgb - y) * .74) * np.array([.96, .9, .87])
    return rgb * (1 - light - mid) + white * light + brown * mid
def honey(rgb, h):
    """The baked top of the cheesecake: honey, never near burnt."""
    w = (soft(h[..., 1], 150, 200) * soft(h[..., 2], 90, 150) * soft(h[..., 0], 8, 14) * soft(27 - h[..., 0], 0, 5))[..., None]
    return rgb * (1 - w) + (rgb * np.array([1.05, 1.13, 1.2]) + np.array([6, 8, 8])) * w
def sebastian(rgb, h):
    """…and its sides: pale cream."""
    w = (soft(h[..., 0], 21, 26) * soft(44 - h[..., 0], 0, 6) * soft(h[..., 2], 205, 228) * soft(165 - h[..., 1], 0, 40))[..., None]; y = rgb.mean(-1, keepdims=True)
    return honey(rgb * (1 - w) + (y + (rgb - y) * .74 + np.array([4, 6, 8])) * w, h)
def pale(rgb, h):
    """The meringue roll: pale as ours, not orange."""
    w = (soft(h[..., 0], 9, 14) * soft(33 - h[..., 0], 0, 5) * soft(h[..., 2], 120, 190) * soft(190 - h[..., 1], 0, 30))[..., None]; y = rgb.mean(-1, keepdims=True)
    return rgb * (1 - w) + (255 * (np.clip(y + (rgb - y) * .57, 0, 255) / 255) ** .8 + np.array([2, 3, 2])) * w
def warm(rgb, h):
    """Whipped cream: white with a breath of warmth."""
    w = (soft(64 - h[..., 1], 0, 24) * soft(h[..., 2], 120, 170))[..., None]
    return rgb * (1 - w) + (rgb * np.array([1.02, 1.0, .962]) + np.array([3, 1, 0])) * w

def snow(rgb, h):
    """The cloud: bright white cream, its shadows light and warm."""
    w = (soft(56 - h[..., 1], 0, 22) * soft(h[..., 2], 105, 150))[..., None]; v = 255 * (rgb / 255) ** .72
    d = (soft(150 - h[..., 2], 0, 40) * soft(h[..., 1], 90, 130))[..., None]; y = rgb.mean(-1, keepdims=True); rgb = rgb * (1 - d) + (y + (rgb - y) * .8) * np.array([.96, .95, .97]) * d
    return rgb * (1 - w) + (v * np.array([1.0, .992, .972]) + np.array([4, 2, 0])) * w

def low(y): return lambda: np.mgrid[:1024, :1024][0] > y
# id: width of the finished good in units; stages (raw picture -> key); `where` = the part that must agree when something stands on top; grade; marks in raw px
SETS = {
    "baguette": dict(u=276, stages=["raw", "cut"]),
    "village": dict(u=268, stages=["raw", "cut"]),
    "borodinsky": dict(u=264, stages=["raw"]),
    "bun-crumb": dict(u=264, stages=["raw", "strewn"]),
    "vatrushka": dict(u=268, stages=["raw", "pressed", "filled"]),
    "norwegian": dict(u=252, stages=["whole"]),
    "cloud": dict(u=232, stages=["base"], where={"base": low(640)}, grade=snow),
    "tiramisu": dict(u=254, stages=["cream", "cocoa"], where={"cream": low(400), "cocoa": low(400)}),
    "meringue-roll": dict(u=258, stages=["plain", "cream"], grade=pale),
    "san-sebastian": dict(u=258, stages=["bare"], where={"bare": low(430)}, grade=sebastian),
    "three-choc": dict(u=254, stages=["milk", "white"], grade=ivory),
    "banana": dict(u=252, stages=["cream", "choc"]),
    "pistachio-dessert": dict(u=258, stages=["bare", "cream"], where={"bare": low(470), "cream": low(470)}, grade=warm),
}
PLAIN = {("vatrushka", "raw"), ("vatrushka", "pressed"), ("norwegian", "whole"), ("meringue-roll", "plain"), ("village", "raw")}
FINISHED = {"patyr": "g-patyr-baked", "cr-nutella": "g-cr-nuts", "cr-pistachio": "g-cr-pist", "frambini": "g-fr-done", "cr-banoffee": "g-cr-banoffee", **{k: f"g-{k}" for k in SETS}}
MARKS = json.load(open(f"{HERE}/goods-marks.json")) if os.path.exists(f"{HERE}/goods-marks.json") else {}

def edge(im):
    """The colour runs on under the soft edge: no dark or light hem when the phone scales it."""
    a = np.asarray(im).copy(); a[a[..., 3] < 6] = 0
    i = nd.distance_transform_edt(a[..., 3] < 200, return_distances=False, return_indices=True); e = (a[..., 3] > 0) & (a[..., 3] < 200); a[e, :3] = a[..., :3][i[0][e], i[1][e]]
    return Image.fromarray(a)
def shrink(im, size):
    """Smaller without a dark hem: the colour is weighed with its alpha."""
    a = np.asarray(im).astype(np.float32); a[..., :3] *= a[..., 3:] / 255
    c = [np.asarray(Image.fromarray(a[..., k]).resize(size, Image.LANCZOS, reducing_gap=3.0)) for k in range(4)]; b = np.stack(c, -1); al = np.maximum(b[..., 3:], 1e-3); b[..., :3] = b[..., :3] * 255 / al
    return Image.fromarray(np.clip(b + .5, 0, 255).astype("uint8"))
def merge(new, drop=()):
    with open(META + ".lock", "w") as f:
        fcntl.flock(f, fcntl.LOCK_EX); d = json.load(open(META)); d.update(new); tmp = META + ".tmp"; json.dump(d, open(tmp, "w"), separators=(",", ":"), sort_keys=True); os.replace(tmp, META)
    os.remove(META + ".lock")
def save(im, path, q, aq=92): im.save(path, quality=q, method=6, alpha_quality=aq); return os.path.getsize(path)

def stages(name, s):
    first = load(f"g-{name}"); tone = grade(s["grade"]) if s.get("grade") else lambda i: i; all = {"": first}; report = []
    for st in s["stages"]:
        im = load(f"g-{name}-{st}"); where = s.get("where", {}).get(st); where = where() if where else None
        came = fit(im, first, where); dx, dy = shift(first, im); im, p = lay(im, first, where); f = fit(im, first, where)
        if where is None and f < .997 and (name, st) != ("bun-crumb", "raw"): im = warp(im, first, soft=34 if (name, st) in PLAIN else 4); f = fit(im, first)
        if f < LEAST: sys.exit(f"{name}-{st}: refused, {f:.4f}")
        all[st] = im; report.append(f"{st} {came:.3f}->{f:.3f} scale {p[0]:.3f} {p[1]:.3f}")
    bs = [box(i, 30) for i in all.values()]; b = [min(v[0] for v in bs), min(v[1] for v in bs), max(v[2] for v in bs), max(v[3] for v in bs)]; fb = box(first, 30)
    k = s["u"] / (fb[2] - fb[0]); pad = 14; b = (b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad); U = [round((b[2] - b[0]) * k, 1), round((b[3] - b[1]) * k, 1)]; new = {}; kb = 0
    for st, im in all.items():
        h = round(W * (b[3] - b[1]) / (b[2] - b[0])); r = edge(shrink(tone(im).crop(b), (W, h))); key = f"{name}-{st}" if st else name; kb += save(r, f"{KIT}/{key}.webp", 86)
        new[key] = {"px": [W, h], "unit": U}
    new[f"{name}@"] = {"from": [b[0], b[1]], "k": round(k, 5)}
    if name in MARKS: new[name]["marks"] = {n: [[round((x - b[0]) * k - U[0] / 2, 1), round((y - b[1]) * k - U[1] / 2, 1)] for x, y in pts] if isinstance(pts[0], list) else [round((pts[0] - b[0]) * k - U[0] / 2, 1), round((pts[1] - b[1]) * k - U[1] / 2, 1), *(round(v * k, 1) for v in pts[2:])] for n, pts in MARKS[name].items()}
    merge(new); print(name, U, kb // 1024, "KB |", " · ".join(report), flush=True)
def banoffee():
    """Lies exactly where lane kitchen's baked croissant lies."""
    m = json.load(open(META)); u, at = m["croissant"], m["croissant@"]; im, p = lay(load("g-cr-banoffee"), load("g-cr-baked")); f = fit(im, load("g-cr-baked")); im = warp(im, load("g-cr-baked"))
    x, y = at["from"]; w, h = round(u["unit"][0] / at["k"]), round(u["unit"][1] / at["k"]); size = save(edge(shrink(im.crop((x, y, x + w, y + h)), (W, round(W * h / w)))), f"{KIT}/croissant-banoffee.webp", 86)
    merge({"croissant-banoffee": {"px": [W, round(W * h / w)], "unit": u["unit"]}}); print("croissant-banoffee", round(f, 3), size // 1024, "KB")

# ---------- GoodPic
def punch(im, sharp, sat, con):
    a = np.asarray(im).astype(float); rgb, al = a[..., :3], a[..., 3:] / 255
    blur = np.stack([nd.gaussian_filter(rgb[..., k] * al[..., 0], .9) for k in range(3)], -1) / np.maximum(nd.gaussian_filter(al[..., 0], .9), .02)[..., None]
    rgb = rgb + (rgb - blur) * sharp; y = rgb.mean(-1, keepdims=True); rgb = y + (rgb - y) * sat; rgb = (rgb - 140) * con + 140
    return Image.fromarray(np.clip(np.concatenate([rgb, a[..., 3:]], -1), 0, 255).astype("uint8"))
def rim(im, px, strength):
    """A thin warm edge outside the good: cream and meringue stay clear on a white bubble."""
    a = np.asarray(im).astype(float); al = a[..., 3] / 255; r = np.clip(nd.gaussian_filter(nd.grey_dilation(al, footprint=disk(px)), px * .55), 0, 1) * strength
    o = al + r * (1 - al); rgb = (a[..., :3] * al[..., None] + np.array([122, 62, 22]) * (r * (1 - al))[..., None]) / np.maximum(o, 1e-3)[..., None]
    return Image.fromarray(np.clip(np.concatenate([rgb, o[..., None] * 255], -1), 0, 255).astype("uint8"))
def disk(r): n = int(np.ceil(r)); y, x = np.mgrid[-n:n + 1, -n:n + 1]; return x * x + y * y <= r * r + .3
SIZES = {"s": (96, 1.0, .46, .55, 1.12, 1.06), "m": (256, 1.5, .34, .3, 1.05, 1.02), "l": (840, 0, 0, 0, 1, 1)}
def pic(id):
    im = load(FINISHED[id]); s = SETS.get(id, {}); im = grade(s["grade"])(im) if s.get("grade") else im
    im = im.crop(box(im, 24)); area = solid(im).sum(); long = max(im.size); k = min(.965 / long, (.66 / area) ** .5)  # of a square of 1: equal to the eye, never cut
    out = {}
    for n, (px, r, strength, sharp, sat, con) in SIZES.items():
        w, h = (max(1, round(v * k * px)) for v in im.size); p = shrink(im, (w, h)); p = punch(p, sharp, sat, con) if sharp else p
        c = Image.new("RGBA", (px, px)); c.paste(p, ((px - w) // 2, (px - h) // 2)); c = rim(c, r, strength) if r else edge(c); out[n] = save(c, f"{PICS}/{id}-{n}.webp", {"s": 90, "m": 88, "l": 86}[n])
    if id in ("patyr", "baguette", "village", "borodinsky"):  # the other games' shelf has no drawn bread
        z = 420 / long; save(edge(shrink(im, (round(im.width * z), round(im.height * z)))), f"{IGRA}/goods/{id}.webp", 88)
    print(id, {n: f"{v / 1024:.1f}" for n, v in out.items()}, flush=True)

os.makedirs(PICS, exist_ok=True)
if what != "pics":
    for n, s in SETS.items():
        if not ONLY or n in ONLY: stages(n, s)
    if not ONLY or "cr-banoffee" in ONLY: banoffee()
if what != "stages":
    for id in FINISHED:
        if not ONLY or id in ONLY: pic(id)
