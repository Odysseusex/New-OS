"""Two stages of one good lie over one another exactly.
    python3 match.py <first> <second> …      (names in art/raw or paths; the first is the measure)
says how well the outlines fit as they came (fit, shift in px) and after laying them over one another. Refused: fit < .96 after laying.
Used by goods.py: lay(), warp(), seam()."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd, optimize

RAW = os.environ.get("RAW", "/tmp/claude-0/s/114896773204/scratchpad/town/art/raw")
LEAST = .96

def load(n):
    im = Image.open(n if os.path.exists(n) else f"{RAW}/{n}.png").convert("RGBA"); a = np.asarray(im).copy(); a[a[..., 3] < 26] = 0
    lab, k = nd.label(a[..., 3] > 0)  # specks and haze lost in the background
    if k > 1:
        s = nd.sum_labels(np.ones(lab.shape), lab, range(1, k + 1)); a[lab != 1 + int(np.argmax(s))] = 0
    return Image.fromarray(a)
def solid(im): return np.asarray(im.getchannel("A")) > 128
def box(im, t=128): return im.getchannel("A").point(lambda v: 255 * (v > t)).getbbox()
def fit(a, b, where=None):
    a, b = solid(a), solid(b)
    if where is not None: a, b = a & where, b & where
    return float((a & b).sum() / (a | b).sum())
def shift(a, b):
    """How far the middle of the outline has wandered, px."""
    p, q = box(a), box(b); return ((q[0] + q[2] - p[0] - p[2]) / 2, (q[1] + q[3] - p[1] - p[3]) / 2)

def lay(im, to, where=None):
    """Scale in both directions and a shift, so that the outlines cover each other best. `where` = the part of the picture that must agree (the
    cake without the berries that stick out above it)."""
    S = 4; n = to.width // S; W = np.ones((n, n)) if where is None else np.asarray(Image.fromarray(where.astype("uint8") * 255).resize((n, n), Image.BOX)) / 255.
    # colour edges count a little beside the outline: what is drawn inside must lie right too
    def small(i): a = np.asarray(i.resize((n, n), Image.BOX)).astype(float) / 255; return a[..., 3], a[..., :3].mean(-1) * a[..., 3]
    (A, _), (B, _) = small(to), small(im)
    b0, b1 = box(to), box(im); x0 = [1, 1, 0, 0]
    if where is None:
        sx, sy = (b0[2] - b0[0]) / (b1[2] - b1[0]), (b0[3] - b0[1]) / (b1[3] - b1[1]); x0 = [sx, sy, b0[0] - b1[0] * sx, b0[1] - b1[1] * sy]
    put = lambda p, arr: nd.affine_transform(arr, [1 / p[1], 1 / p[0]], [-p[3] / S / p[1], -p[2] / S / p[0]], order=1)
    cost = lambda p: (np.abs(put(p, B) - A) * W).sum()
    best = None
    for d in ((.02, .02, 6, 6), (-.03, -.03, -12, 12)):
        r = optimize.minimize(cost, x0, method="Nelder-Mead", options={"initial_simplex": [x0] + [[x0[j] + (d[i] if j == i else 0) for j in range(4)] for i in range(4)], "xatol": 1e-4, "maxiter": 600})
        if best is None or r.fun < best.fun: best = r
    return move(im, best.x), best.x
def move(im, p): return im.transform(im.size, Image.AFFINE, (1 / p[0], 0, -p[2] / p[0], 0, 1 / p[1], -p[3] / p[1]), Image.BICUBIC)

def warp(im, to, most=14, soft=4):
    """The last pixels: every row stretched between the two outlines, so the edges meet. `soft` large = plain dough under a lumpy outline:
    it takes the shape, not the lumps."""
    a = np.asarray(im).astype(np.float32); m, t = a[..., 3] > 128, solid(to); H, W = m.shape
    def edges(k):
        L = np.full(H, np.nan); R = L.copy()
        for y in np.where(k.sum(1) > 24)[0]: x = np.where(k[y])[0]; L[y], R[y] = x[0], x[-1]
        ok = ~np.isnan(L); ys = np.arange(H); return [nd.gaussian_filter1d(np.interp(ys, ys[ok], v[ok]), soft)[:, None] for v in (L, R)]
    (L0, R0), (L1, R1) = edges(m), edges(t); xs = np.arange(W)[None]
    k = np.clip((xs - L1) / np.maximum(R1 - L1, 1), -.2, 1.2); sx = xs + np.clip(L0 + k * (R0 - L0) - xs, -most, most)
    sy = np.repeat(np.arange(H)[:, None], W, 1)
    return Image.fromarray(np.stack([nd.map_coordinates(a[..., c], [sy, sx], order=1) for c in range(4)], -1).clip(0, 255).astype("uint8"))

if __name__ == "__main__":
    first = load(sys.argv[1]); bad = 0
    for n in sys.argv[2:]:
        im = load(n); r, p = lay(im, first); f = fit(r, first); bad |= f < LEAST; x, y = shift(first, im)
        print(f"{n}: as it came {fit(im, first):.4f}, shift {x:+.1f} {y:+.1f} px -> laid {f:.4f} (scale {p[0]:.3f} {p[1]:.3f})" + ("" if f >= LEAST else "  REFUSED"))
    sys.exit(bad)
