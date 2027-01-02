# Shared by fit.py, sheet.py, pack.py, board.py.
import os, json, base64, hashlib, fcntl, glob, contextlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

K = .57735                       # tan 30: a cell is twice as wide as K * width is high
PX = 128                         # packed pixels across one cell
DENSITY = PX / 64                # packed pixels to a css px at zoom 1
HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.abspath(os.path.join(HERE, "../.."))
OUT = os.path.join(WEB, "public/site/app/igra/town")
INDEX = os.path.join(WEB, "src/app/app/igra/town/art.json")
TOWN = "/tmp/claude-0/s/114896773204/scratchpad/town/art"
RAW = os.path.join(TOWN, "raw")
MARKS = os.path.join(TOWN, "marks.json")

def raw(name):
    return name if os.path.exists(name) else os.path.join(RAW, name + ".png")

def load(path):
    """The raw picture without the model's haze: everything fainter than 41 goes, specks go."""
    a = np.asarray(Image.open(raw(path)).convert("RGBA")).astype(np.float32).copy()
    al = a[..., 3]; al[al < 41] = 0
    lab, n = nd.label(al > 0)
    if n > 1:
        size = nd.sum(al > 0, lab, range(1, n + 1))
        drop = np.isin(lab, [i + 1 for i, s in enumerate(size) if s < 60])
        al[drop] = 0
    a[..., 3] = al
    return a

def premul(a):
    b = a.copy(); b[..., :3] *= b[..., 3:] / 255; return b
def unmul(b):
    a = b.copy(); al = np.maximum(a[..., 3:], 1e-3); a[..., :3] = np.clip(a[..., :3] * 255 / al, 0, 255); a[..., 3] = np.clip(a[..., 3], 0, 255); return a

def warp(a, M, size):
    """a through the affine M (raw px -> new px), supersampled, alpha premultiplied. size = (w, h)."""
    S = 3; w, h = size
    inv = np.linalg.inv(np.vstack([M, [0, 0, 1]]))
    c = (inv @ np.diag([1 / S, 1 / S, 1]))
    # centre of a small pixel maps to the centre of a raw pixel
    c[:2, 2] += c[:2, :2] @ np.array([.5, .5]) - .5
    p = premul(a); out = []
    for k in range(4):
        # raw rows are y: coordinates are swapped for scipy
        m = np.array([[c[1, 1], c[1, 0]], [c[0, 1], c[0, 0]]]); off = [c[1, 2], c[0, 2]]
        big = nd.affine_transform(p[..., k], m, off, output_shape=(h * S, w * S), order=1, mode="constant")
        out.append(big.reshape(h, S, w, S).mean((1, 3)))
    return unmul(np.stack(out, -1))

def sharpen(a, amount=.45, radius=.8):
    rgb = a[..., :3]; w = a[..., 3] / 255
    soft = np.stack([nd.gaussian_filter(rgb[..., k] * w, radius) for k in range(3)], -1) / np.maximum(nd.gaussian_filter(w, radius), 1e-3)[..., None]
    a = a.copy(); a[..., :3] = np.clip(rgb + (rgb - soft) * amount, 0, 255); return a

def bleed(a, px=6):
    """Colour runs on under the transparent edge, so the packing leaves no dark fringe."""
    solid = a[..., 3] > 200
    if not solid.any(): return a
    d, (iy, ix) = nd.distance_transform_edt(~solid, return_indices=True)
    a = a.copy(); m = (a[..., 3] < 12) & (d <= px)
    a[m, :3] = a[iy[m], ix[m], :3]; return a

def image(a):
    return Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8), "RGBA")

def hsv(a):
    r, g, b = [a[..., k] / 255 for k in range(3)]; mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx

def lawn(a, k=.62):
    """Every lawn and leaf of the town leans towards the one green of the ground (yellow-green turns fresh), the rest stays."""
    h, s, v = hsv(a); w = np.clip((h - 54) / 7, 0, 1) * np.clip((96 - h) / 12, 0, 1) * np.clip((s - .3) / .2, 0, 1)
    nh = h + (88 - h) * k * w * (h < 88); ns = s * (1 - .06 * w); nv = np.clip(v * (1 + .07 * w), 0, 1)
    i = nh / 60; c = nv * ns; x = c * (1 - np.abs(i % 2 - 1)); m = nv - c; z = np.zeros_like(c); q = np.floor(i).astype(int) % 6
    rgb = np.stack([np.choose(q, [c, x, z, z, x, c]), np.choose(q, [x, c, c, x, z, z]), np.choose(q, [z, z, x, c, c, x])], -1) + m[..., None]
    o = a.copy(); w = (w > 0)[..., None]; o[..., :3] = np.where(w, rgb * 255, a[..., :3]); return o

def blobs(m, least):
    lab, n = nd.label(m)
    if not n: return m
    size = nd.sum(m, lab, range(1, n + 1)); keep = [i + 1 for i, s in enumerate(size) if s >= least]
    return np.isin(lab, keep)

def inside(shape, polys):
    from PIL import ImageDraw
    im = Image.new("L", (shape[1], shape[0]), 0); d = ImageDraw.Draw(im)
    for p in polys: d.polygon([tuple(q) for q in p], fill=255)
    return np.asarray(im) > 0

def marks(name):
    try: return json.load(open(MARKS)).get(name, {})
    except FileNotFoundError: return {}

@contextlib.contextmanager
def lock():
    os.makedirs(TOWN, exist_ok=True)
    with open(os.path.join(TOWN, ".pack.lock"), "w") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        try: yield
        finally: fcntl.flock(f, fcntl.LOCK_UN)

def mark(name, **what):
    """Writes hand-made marks of a picture (raw px) under the lock."""
    with lock():
        d = json.load(open(MARKS)) if os.path.exists(MARKS) else {}
        d.setdefault(name, {}).update(what); tmp = MARKS + ".tmp"; json.dump(d, open(tmp, "w"), indent=1); os.replace(tmp, MARKS)

def write(name, im, quality=88):
    """Saves the webp under a name that carries its content, removes the former one of the same name."""
    import io
    b = io.BytesIO(); im.save(b, "WEBP", quality=quality, method=6, alpha_quality=92); b = b.getvalue()
    f = f"{name}.{hashlib.sha1(b).hexdigest()[:8]}.webp"; os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, glob.escape(name) + ".????????.webp")):
        if os.path.basename(old) != f: os.remove(old)
    open(os.path.join(OUT, f), "wb").write(b)
    return f, len(b)

def index():
    try: return json.load(open(INDEX))
    except (FileNotFoundError, ValueError): return {}

def merge(entries, gone=()):
    """Only inside `with lock()`. `gone`: names that leave."""
    d = index(); [d.pop(k, None) for k in gone]; d.update(entries); tmp = INDEX + ".tmp"
    with open(tmp, "w") as f: f.write("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(d[k], separators=(',', ':'))}" for k in sorted(d)) + "\n}\n")
    os.replace(tmp, INDEX)

def bits(a):
    """Picking mask: quarter size, rows one after another with no padding, first pixel = highest bit, base64."""
    h, w = a.shape[:2]; mw, mh = -(-w // 4), -(-h // 4)
    al = np.zeros((mh * 4, mw * 4), np.float32); al[:h, :w] = a[..., 3]
    return base64.b64encode(np.packbits((al.reshape(mh, 4, mw, 4).mean((1, 3)) > 90).ravel()).tobytes()).decode()
