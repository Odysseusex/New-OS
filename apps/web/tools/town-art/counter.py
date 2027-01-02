"""Pictures of the counter, the morning and the evening: cut from the model's sheets and packed.
   python3 counter.py <folder with raw/>  (jobs in art/jobs.tsv, names c-*)"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
RAW = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "../../public/site/app/igra/town")
for d in ("faces", "counter"): os.makedirs(f"{OUT}/{d}", exist_ok=True)
load = lambda n: Image.open(f"{RAW}/{n}.png").convert("RGBA")
def clean(im, t=14):
    a = np.array(im); a[..., 3] = np.where(a[..., 3] < t, 0, a[..., 3]); return Image.fromarray(a)
def small(im, w, h):
    # premultiplied, or the edges get a dark line
    a = np.array(im).astype(np.float32); a[..., :3] *= a[..., 3:] / 255
    ch = [np.array(Image.fromarray(a[..., i]).resize((w, h), Image.LANCZOS)) for i in range(4)]
    A = np.clip(ch[3], 0, 255); k = np.where(A > 0, 255 / np.maximum(A, 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(c * k, 0, 255) for c in ch[:3]] + [A]).round().astype(np.uint8))
def save(im, name, q=88): im.save(f"{OUT}/{name}.webp", quality=q, method=6, alpha_quality=90); print(name, im.size, os.path.getsize(f"{OUT}/{name}.webp") // 1024, "KB")
# ── twelve townspeople, three faces each: one box for all three, standing on the line they are cut at
CUT = {1: (485, 1004), 2: (492, 1008), 3: (492, 1002)}
for s in (1, 2, 3):
    for suffix in ("", "-glad", "-joy"):
        im = load(f"c-bust-{s}{suffix}")
        for q in range(4):
            b = CUT[s][q // 2]; c = im.crop((q % 2 * 512, b - 512, q % 2 * 512 + 512, b))
            a = np.array(c); a[:8, :, 3] = 0; save(small(clean(Image.fromarray(a)), 360, 360), f"faces/{(s - 1) * 4 + q}{suffix}", 86)
# ── the view from the porch at three times of the day
for n, o in (("c-square", "noon"), ("c-square-gold", "gold"), ("c-square-dusk", "dusk")): save(load(n).convert("RGB"), f"counter/{o}", 84)
# ── rail and counter: one panel that repeats
def period(im, y0, y1):
    g = np.array(im.convert("L")).astype(np.float32)[y0:y1, 60:960]; g -= g.mean(1, keepdims=True)
    return min(range(170, 215), key=lambda p: np.abs(g[:, p:] - g[:, :-p]).mean())
r = clean(load("c-rail-2"))
for o, y0, y1, h in (("rail", 88, 203, 150), ("counter", 406, 663, 340)):
    p = period(r, y0 + 20, y1 - 8); g = np.array(r.convert("L")).astype(np.float32)[y0:y1]
    x = min(range(150, 360), key=lambda x: np.abs(g[:, x] - g[:, x + p]).mean()); c = r.crop((x, y0, x + p, y1)); a = np.array(c); a[2:, :, 3] = 255
    a = a.astype(np.float32); n = 10; side = np.array(r.crop((x + p, y0, x + p + n, y1))).astype(np.float32); k = np.linspace(1, 0, n)[None, :, None]; a[:, :n] = a[:, :n] * (1 - k) + side * k
    c = Image.fromarray(a.astype(np.uint8)); print(o, "period", p, "x", x); save(c.resize((round(p * h / (y1 - y0)), h), Image.LANCZOS), f"counter/{o}", 90)
# ── three suppliers with their carts
c = clean(load("c-carts"))
for o, (x0, x1) in {"farmer": (0, 342), "gardener": (360, 660), "driver": (696, 1018)}.items():
    b = c.crop((x0, 0, x1, 688)).getbbox(); p = c.crop((x0, 0, x1, 688)).crop(b); h = 620; save(small(p, round(p.width * h / p.height), h), f"counter/{o}", 88)
# ── small things
def cells(n, names, size):
    im = clean(load(n)); a = np.array(im)[..., 3]; l, k = nd.label(nd.binary_dilation(a > 30, iterations=3)); got = {}
    for i, s in enumerate(nd.find_objects(l)):
        if (l[s] == i + 1).sum() < 1500: continue
        y, x = (s[0].start + s[0].stop) // 2, (s[1].start + s[1].stop) // 2; got[y * 3 // im.height * 3 + x * 3 // im.width] = (s[1].start, s[0].start, s[1].stop, s[0].stop)
    for i, name in enumerate(names):
        if not name: continue
        p = im.crop(got[i]); p = p.crop(p.getbbox()); w = max(p.size); q = Image.new("RGBA", (w, w)); q.paste(p, ((w - p.width) // 2, (w - p.height) // 2)); z = size.get(name, 192); save(small(q, z, z), f"counter/{name}", 90)
cells("c-icons", ["sun", "cloud", "tile", "box", "hat", "cat", "can", None, "candle"], {"sun": 256, "box": 256, "cloud": 256, "cat": 224})
cells("c-icons-2", ["sesame", "starter", "basket", "stand", "glove", "mat", "mallet", "heart", "plaque"], {"stand": 320, "plaque": 256, "mat": 224, "basket": 256})
for n in ("stand", "mat"):  # wide things: no empty rows above and below
    p = Image.open(f"{OUT}/counter/{n}.webp").convert("RGBA"); save(p.crop(p.getbbox()), f"counter/{n}", 92)
# the place of a sun not yet earned: its outline, cream, half seen
s = Image.open(f"{OUT}/counter/sun.webp").convert("RGBA"); a = np.array(s)[..., 3] > 120; e = a & ~nd.binary_erosion(a, iterations=9)
f = np.zeros((*a.shape, 4), np.float32); f[..., :3] = (255, 246, 220); f[..., 3] = np.maximum(nd.gaussian_filter(e.astype(np.float32), 1.2) * 235, a * 70); save(Image.fromarray(f.clip(0, 255).astype(np.uint8)), "counter/sun-place", 90)
