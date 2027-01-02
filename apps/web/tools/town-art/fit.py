# Finds the plot of a building and maps it onto the exact isometric diamond. Look only: python3 fit.py <name> <cells> [...]
import sys
from kit import *

def plot(a):
    """Left, right and bottom corner of the plot in raw px: two lines through the lowest opaque pixels."""
    s = a[..., 3] > 140; h, w = s.shape
    cols = np.where(s[int(h * .4):].sum(0) > 3)[0]; x0, x1 = cols[0], cols[-1]
    low = np.array([np.where(s[:, x])[0][-1] if s[:, x].any() else -1 for x in range(w)], float)
    mid = (x0 + x1) / 2; W = x1 - x0
    def line(lo, hi, want):
        xs = np.arange(int(lo), int(hi)); ys = low[xs]; best = None
        rng = np.random.default_rng(1)
        for _ in range(900):
            i, j = rng.choice(len(xs), 2, replace=False)
            if abs(xs[i] - xs[j]) < W * .12: continue
            k = (ys[j] - ys[i]) / (xs[j] - xs[i])
            if abs(k - want) > .14: continue
            e = np.abs(ys - (ys[i] + k * (xs - xs[i]))); n = (e < 2.2).sum()
            if best is None or n > best[0]: best = (n, e < 2.6)
        if best is None: return None
        k, b = np.polyfit(xs[best[1]], ys[best[1]], 1); return k, b, best[0] / len(xs)
    l = line(x0 + W * .03, mid - W * .05, K); r = line(mid + W * .05, x1 - W * .03, -K)
    if not l or not r: raise SystemExit("no plot edges found: give the corners by hand in marks.json (corners: [[lx,ly],[rx,ry],[bx,by]])")
    bx = (r[1] - l[1]) / (l[0] - r[0]); by = l[0] * bx + l[1]
    return (x0, l[0] * x0 + l[1]), (x1, r[0] * x1 + r[1]), (bx, by), (l, r)

def fit(name, cells, px=PX, least=None, quiet=False, limit=.06):
    """-> picture (float RGBA), (ax, ay), the matrix raw px -> packed px, the report"""
    a = lawn(load(name)); m = marks(os.path.basename(str(name)).replace(".png", ""))
    if "corners" in m: L, R, B = m["corners"]; edges = None
    else: L, R, B, edges = plot(a)
    half = cells * px / 2
    src = np.array([[*L, 1], [*R, 1], [*B, 1]], float).T
    dst = np.array([[-half, -half * K], [half, -half * K], [0, 0]], float).T
    M = dst @ np.linalg.inv(src)
    u, s, v = np.linalg.svd(M[:, :2]); squash = s[0] / s[1] - 1
    al = a[..., 3] > 0; ys, xs = np.where(al); q = M @ np.array([xs, ys, np.ones(len(xs))])
    x0, y0 = np.floor(q.min(1)) - 2; x1, y1 = np.ceil(q.max(1)) + 3
    N = M.copy(); N[0, 2] -= x0; N[1, 2] -= y0
    out = sharpen(warp(a, N, (int(x1 - x0), int(y1 - y0))))
    solid = q[0][a[..., 3][al] > 140]; side = max(-half - solid.min(), solid.max() - half)
    report = dict(squash=round(float(squash), 3), side=round(float(side), 1), size=[int(x1 - x0), int(y1 - y0)], corners=[[round(float(c), 1) for c in p] for p in (L, R, B)])
    if edges: report["edges"] = [round(float(np.degrees(np.arctan(e[0]))), 1) for e in edges]; report["clean"] = [round(float(e[2]), 2) for e in edges]
    if not quiet: print(name, report)
    if limit and squash > limit: raise SystemExit(f"{name}: REFUSED, squashed by {squash:.1%} (limit {limit:.0%}). Order it again or give the corners by hand in marks.json")
    return out, (-x0, -y0), N, report

if __name__ == "__main__":
    for n, c in zip(sys.argv[1::2], sys.argv[2::2]): fit(n, int(c), limit=None)
