"""Who goes along with the van, and the farmer's laugh.
  python3 road_friends.py <folder with the raw pictures> <public/site/app/igra/town/road> <src/app/app/igra/town/road.json>
Strips of four frames, laid on one another by the scarf / the bell's collar / the throat, so the head runs smoothly while the legs fly."""
import json
import sys
import numpy as np
import cv2
from PIL import Image

raw, out, js = sys.argv[1:4]
info = json.load(open(js))


def load(n):
    a = np.array(Image.open(f"{raw}/{n}.png").convert("RGBA"))
    a[a[..., 3] < 30] = 0
    return a


def strip(name, sheet, hue, w, lift=(0, 0, 0, 0), by_mark=False):
    a = load(sheet)
    H, W = a.shape[:2]
    fr = []
    for k in range(4):
        c = a[(k // 2) * H // 2:(k // 2 + 1) * H // 2, (k % 2) * W // 2:(k % 2 + 1) * W // 2]
        ys, xs = np.nonzero(c[..., 3] > 60)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        hsv = cv2.cvtColor(c[..., :3], cv2.COLOR_RGB2HSV)
        m = (c[..., 3] > 200) & (hsv[..., 1] > 110) & np.any([(hsv[..., 0] >= lo) & (hsv[..., 0] <= hi) for lo, hi in hue], 0)
        m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3)))
        my, mx = np.nonzero(m)
        fr.append((c[y0:y1, x0:x1], int(np.median(mx)) - x0, int(np.median(my)) - y0))
    left = max(f[1] for f in fr)
    right = max(f[0].shape[1] - f[1] for f in fr)
    if by_mark:
        up, down = max(f[2] for f in fr), max(f[0].shape[0] - f[2] for f in fr)
        h = up + down
    else:
        h = max(f[0].shape[0] + l for f, l in zip(fr, lift))
    S = np.zeros((h, (left + right) * 4, 4), np.uint8)
    for k, (p, mx, my) in enumerate(fr):
        x = k * (left + right) + left - mx
        y = up - my if by_mark else h - lift[k] - p.shape[0]
        S[y:y + p.shape[0], x:x + p.shape[1]] = p
    z = w / (left + right)
    im = Image.fromarray(S).convert("RGBa").resize((w * 4, round(h * z)), Image.LANCZOS).convert("RGBA")
    im.save(f"{out}/{name}.webp", quality=86, method=6)
    info[name] = [w, im.height]
    print(name, info[name])


strip("dog-runs", "a-dog-run", [(0, 4), (174, 180)], 220, (0, 0, 34, 0))
strip("calf-runs", "a-calf-run", [(30, 85)], 210, (0, 0, 34, 0))
strip("swallow-flies", "a-swallow-fly", [(5, 14)], 170, by_mark=True)


def bust(a):
    """From the hat's top to where the stall hides the rest, laid by the hat."""
    a = a[:, :350].copy()
    n, lab, st, _ = cv2.connectedComponentsWithStats((a[..., 3] > 60).astype(np.uint8))
    a[lab != 1 + np.argmax(st[1:, 4])] = 0
    ys, xs = np.nonzero(a[..., 3] > 60)
    top = ys.min()
    hat = [(xs[ys == y].min(), xs[ys == y].max()) for y in range(top, top + 130)]
    l, r = min(h[0] for h in hat), max(h[1] for h in hat)
    return a, top, (l + r) / 2, r - l


w0, h0 = info["farmer"]
old, t0, c0, s0 = bust(load("c-carts"))
new, t1, c1, s1 = bust(load("c-carts-glad"))
x0 = np.nonzero(old[:372, :330, 3].max(0) > 60)[0].min()
k = h0 / (372 - t0)                                                    # the scale of the saved farmer
z = k * s0 / s1
M = np.float32([[z, 0, (c0 - x0) * k - c1 * z], [0, z, -t1 * z]])
p = new.astype(np.float32)
p[..., :3] *= p[..., 3:] / 255
q = cv2.warpAffine(p, M, (w0, h0), flags=cv2.INTER_AREA)
q[..., :3] = np.where(q[..., 3:] > 0, q[..., :3] * 255 / np.maximum(q[..., 3:], 1), 0)
Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).save(f"{out}/farmer-glad.webp", quality=88, method=6)
info["farmer-glad"] = [w0, h0]
json.dump(info, open(js, "w"))
