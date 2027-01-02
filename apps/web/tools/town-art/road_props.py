"""What stands along the road, cut from the town's own pictures: the four suppliers and the bakery, cows, barrel, trough, stall, train, trees.
  python3 road_props.py <folder with the raw pictures> <public/site/app/igra/town> <src/app/app/igra/town/road.json>   -> road/*.webp and their sizes"""
import json
import sys
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFilter

raw, pub = sys.argv[1], sys.argv[2]
out = pub + "/road"
info = {}


def load(n):
    a = np.array(Image.open(f"{raw}/{n}.png").convert("RGBA"))
    a[a[..., 3] < 41] = 0
    return a


def save(a, name, h=None, w=None, q=86):
    im = a if isinstance(a, Image.Image) else Image.fromarray(a)
    k = h / im.height if h else w / im.width if w else 1
    if k != 1:
        im = im.convert("RGBa").resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).convert("RGBA")
    im.save(f"{out}/{name}.webp", quality=q, method=6)
    info[name] = im.size
    return k


def pieces(a, least=1500):
    """Every separate thing of a sheet: (x, y, w, h, picture) by rows."""
    n, lab, st, _ = cv2.connectedComponentsWithStats((a[..., 3] > 60).astype(np.uint8))
    r = []
    for i in range(1, n):
        x, y, w, h, s = st[i]
        if s < least:
            continue
        m = cv2.dilate((lab[y:y + h, x:x + w] == i).astype(np.uint8), np.ones((3, 3)))
        p = a[y:y + h, x:x + w].copy()
        p[m == 0] = 0
        r.append((x, y, w, h, p))
    return r


def trim(a):
    ys, xs = np.nonzero(a[..., 3] > 60)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], int(xs.min()), int(ys.min())


def rooted(a, wide=34):
    """On the map a plot ends with a sharp rim; here it lies on a meadow: the green of its two front edges melts away."""
    h, w = a.shape[:2]
    solid = a[..., 3] > 60
    low = h - 1 - np.argmax(solid[::-1], 0)                     # the lowest pixel of every column
    low[~solid.any(0)] = 0
    d = low[None, :] - np.arange(h)[:, None]                    # how far above the rim
    hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_RGB2HSV)
    green = ((hsv[..., 0] > 26) & (hsv[..., 0] < 64) & (hsv[..., 1] > 70)).astype(np.float32)
    green = cv2.GaussianBlur(cv2.morphologyEx(green, cv2.MORPH_CLOSE, np.ones((9, 9))), (0, 0), 2)
    f = np.clip((d - 9) / wide, 0, 1)
    f = f * f * (3 - 2 * f)
    hard = np.clip((d - 7) / 3, 0, 1)
    k = np.where(d < 9, hard * f, f * green + (1 - green))
    b = a.copy()
    b[..., 3] = (a[..., 3] * np.clip(k, 0, 1)).astype(np.uint8)
    return b


# the yards
for n in ("mill", "farm", "garden", "station", "bakery"):
    a, x0, y0 = trim(rooted(load(f"b-{n}")))
    k = save(a, n, w=880, q=84)
    info[n] = (*info[n], "from", x0, y0, round(k, 4))
save(trim(load("mill-sails"))[0], "sails", w=440)

# three cows: head up, head down
cows = [p for p in pieces(load("a-big"))]
cows.sort(key=lambda p: (p[1] > 500, p[0]))
up, dn = cows[:4], cows[4:8]
for i in range(3):
    save(up[i][4], f"cow-{i + 1}", w=round(up[i][2] * 1.0), q=88)
    save(dn[i][4], f"cow-{i + 1}-eats", w=round(dn[i][2] * 1.0), q=88)
save(dn[3][4], "dog-sits", w=round(dn[3][2] * 0.8))
more = sorted(pieces(load("a-cow-2")), key=lambda p: (p[1] > 500, p[0]))
for i in range(3):
    save(more[i][4], f"cow-{i + 1}-half", q=88)
    save(more[4 + i][4], f"cow-{i + 1}-glad", q=88)
save(more[7][4], "calf", q=88)
save(more[3][4], "cow-lies", q=88)
small = sorted(pieces(load("a-small")), key=lambda p: (p[1] > 500, p[0]))
save(small[0][4], "hen")

# the barrel of the garden, filled with milk: the churn
g = load("b-garden")
bx, by = 0, 300
# its left side is clean; on the right stand a bush and a basket: there the left side is turned over
left = [(358, 345), (300, 349), (262, 361), (246, 378), (240, 400), (231, 425), (223, 470), (222, 520), (227, 570), (241, 620), (257, 648), (282, 662), (320, 671), (358, 673)]
AX = 358
outline = left + [(2 * AX - x, y) for x, y in reversed(left[1:-1])]
S = 4
m = Image.new("L", (300 * S, 420 * S))
ImageDraw.Draw(m).polygon([(x / 2 * S, y / 2 * S) for x, y in outline], fill=255)
m = np.array(m.resize((300, 420), Image.LANCZOS))
b = g[by:by + 420, bx:bx + 300].copy()
turned = b[:, np.clip(AX - np.arange(300), 0, 299)]
yy, xx = np.mgrid[0:420, 0:300] * 2.0
yy += 0
bad = ((xx > 432) & (yy < 440)) | ((xx > AX) & (yy > 590) & ~((xx > 384) & (xx < 452) & (yy < 639))) | (xx > 478)
t = cv2.GaussianBlur(bad.astype(np.float32), (0, 0), 1.5)[..., None]
b = (b * (1 - t) + turned * t).astype(np.uint8)
b[..., 3] = m
hsv = cv2.cvtColor(b[..., :3], cv2.COLOR_RGB2HSV)
water = ((hsv[..., 0] > 92) & (hsv[..., 0] < 118) & (hsv[..., 1] > 90)).astype(np.float32)
water[230:] = 0
water = cv2.GaussianBlur(cv2.morphologyEx(water, cv2.MORPH_CLOSE, np.ones((5, 5))), (0, 0), 0.8)[..., None]
v = b[..., :3].astype(np.float32).mean(2, keepdims=True)
milk = np.clip(np.array([255, 250, 238]) - (200 - np.clip(v, 90, 200)) * np.array([0.16, 0.2, 0.28]), 0, 255)
b[..., :3] = b[..., :3] * (1 - water) + milk * water
b, x0, y0 = trim(b)
save(b, "churn", w=round(b.shape[1] * 1.5), q=90)

# the stall: a counter of five panels; the trough is its low sister
r = load("c-rail-2")
ps = sorted(pieces(r, 8000), key=lambda p: p[1])
low, high = ps[0][4], ps[-1][4]


def shorter(a, n, keep=5):
    w = a.shape[1]
    step = (w - 2 * (w * 0.016)) / keep
    c = round(w * 0.016 + step * 2)
    d = round((keep - n) * step)
    if not d:
        return a
    # the joint runs through the post between two panels, where every panel is alike
    l, rr = a[:, :c].astype(np.float32), a[:, c + d - 10:].astype(np.float32)
    t = np.linspace(0, 1, 10)[None, :, None]
    o = np.concatenate([l[:, :-10], l[:, -10:] * (1 - t) + rr[:, :10] * t, rr[:, 10:]], 1)
    return o.astype(np.uint8)


# every supplier's stall has panels of its own colour
hsv = cv2.cvtColor(high[..., :3], cv2.COLOR_RGB2HSV).astype(np.float32)
pale = np.clip((115 - hsv[..., 1]) / 30, 0, 1) * np.clip((hsv[..., 2] - 150) / 40, 0, 1)
pale = cv2.GaussianBlur(cv2.morphologyEx(pale.astype(np.float32), cv2.MORPH_OPEN, np.ones((3, 3))), (0, 0), 0.7)[..., None]
for n, c in {"mill": (1, 1, 1), "farm": (0.62, 0.95, 0.93), "garden": (0.8, 0.97, 0.66), "station": (0.98, 0.66, 0.58)}.items():
    t = high.copy()
    t[..., :3] = np.clip(high[..., :3] * (1 - pale) + high[..., :3] * np.array(c) * pale, 0, 255)
    save(t, f"stall-{n}", w=round(high.shape[1] * 0.9), q=88)
save(shorter(low, 4), "trough", w=round(shorter(low, 4).shape[1] * 0.9), q=88)

# bran in the trough: the flakes of the sack laid out in a long low heap
c = load("r-crates")[84:150, 788:884, :3].astype(np.float32)
c = np.concatenate([c, c[:, ::-1]], 1)
W0 = 760
lay = np.tile(c, (1, 5, 1))[:, :W0]
x = np.arange(W0) / W0
top = 20 - 9 * np.sin(x * np.pi * 7 + 1) - 5 * np.sin(x * np.pi * 17) + 46 * np.maximum(0, np.abs(x - 0.5) * 2 - 0.9) / 0.1 * 0.8
a = np.clip(np.arange(66)[:, None] - top[None, :], 0, 1.5) / 1.5
lay = lay * (0.86 + 0.3 * np.clip(1 - (np.arange(66)[:, None] - top[None, :]) / 30, 0, 1))[..., None]
save(np.dstack([np.clip(lay, 0, 255), a * 255]).astype(np.uint8), "bran", q=86)

# the farmer stands behind his stall: from the shoulders up
a = load("c-carts")
f = a[:372, :330].copy()
f, _, _ = trim(f)
save(f, "farmer", h=300, q=88)

# the train on its way down to the right
t = sorted(pieces(load("v-train"), 6000), key=lambda p: (p[1] > 500, p[0]))
save(t[0][4], "engine", w=round(t[0][2] * 1.0), q=88)
save(t[2][4], "wagon", w=round(t[2][2] * 1.0), q=88)

# roadside


def cell(sheet, i, j):
    a = load(sheet)
    h, w = a.shape[:2]
    c = a[round(j * h / 3):round((j + 1) * h / 3), round(i * w / 3):round((i + 1) * w / 3)].copy()
    p = max(pieces(c, 400), key=lambda p: p[2] * p[3])
    return p[4]


for name, s, i, j, h in [("birch", "deco", 1, 0, 330), ("cherry", "deco", 2, 0, 320), ("lilac", "deco", 0, 1, 200), ("tulips", "deco", 1, 2, 170), ("oak", "deco-a", 2, 0, 320),
                         ("spruce", "deco-a", 1, 0, 330), ("stone", "deco-a", 2, 1, 200), ("hydrangea", "deco-a", 0, 2, 200), ("barrel", "deco-a", 1, 2, 240), ("wheat", "deco-b", 2, 1, 300)]:
    save(cell(s, i, j), name, h=h)
json.dump({k: list(v[:2]) for k, v in info.items()}, open(sys.argv[3], "w"))
