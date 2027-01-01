"""A place being furnished, level by level: the finished picture is laid over the empty one region by region (REGIONS), the
border between them led by a minimum cut through the spots where the two agree — so a table or a shelf is there whole or not at all —
and blended in bands, so the light changes softly.   python3 steps.py <public/site/app/igra> [part/parts] [n …] → world/p<n>-<1…4>.webp
"""
import sys
import numpy as np, cv2
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import maximum_flow, breadth_first_order
from PIL import Image

root = sys.argv[1]
part, parts = map(int, (sys.argv[2] if len(sys.argv) > 2 else "0/1").split("/"))
only = [int(x) for x in sys.argv[3:]] or list(range(1, 21))[part::parts]
REGIONS = [(18, 38, 24, 28), (50, 2, 75, 14), (82, 22, 30, 17), (70, 52, 34, 28)]
# what waits for a later level, in % of the picture: (x0, y0, x1, y1, not before this step) — checked by eye on a sheet of all places
TABLE, SHELF = (0, 53, 43, 100, 5), (33, 19, 62, 47, 2)
LATER = {1: [TABLE, SHELF], 5: [TABLE], 6: [(0, 50, 100, 100, 5), (24, 44, 100, 100, 5)], 9: [TABLE], 11: [SHELF], 13: [SHELF], 14: [TABLE, SHELF], 16: [TABLE, SHELF], 17: [TABLE, SHELF], 19: [TABLE, SHELF],
         4: [(38, 26, 100, 70, 4)], 15: [(30, 35, 100, 72, 4)], 8: [(0, 53, 30, 100, 5)]}
for n in (9, 13, 14, 16, 17): LATER[n].append((26, 43, 100, 100, 4))  # what stands on a counter comes with it
OWN = {20: {1: (20, 36, 30, 30)}, 6: {4: (14, 22, 34, 22)}, **{n: {2: (47, 22, 30, 23)} for n in (1, 9, 11, 13, 14, 16, 17, 19)}}
W, H, K = 1000, 1506, 5
w, h = W // K, H // K
yy, xx = np.mgrid[0:h, 0:w]

def cut(cost, one, zero):
    """1 on the side of `one`, 0 on the side of `zero`, the border where `cost` is least."""
    n = w * h; S, T = n, n + 1; idx = np.arange(n).reshape(h, w); r, c, v = [], [], []
    for a, b, k in ((idx[:, :-1], idx[:, 1:], cost[:, :-1] + cost[:, 1:]), (idx[:-1], idx[1:], cost[:-1] + cost[1:])):
        k = k.ravel().astype(np.int32) + 1
        r += [a.ravel(), b.ravel()]; c += [b.ravel(), a.ravel()]; v += [k, k]
    big = 10 ** 8
    r += [np.full(one.sum(), S), idx[zero]]; c += [idx[one], np.full(zero.sum(), T)]; v += [np.full(one.sum(), big, np.int32), np.full(zero.sum(), big, np.int32)]
    g = coo_matrix((np.concatenate(v), (np.concatenate(r), np.concatenate(c))), shape=(n + 2, n + 2), dtype=np.int32).tocsr()
    f = maximum_flow(g, S, T, method="dinic").flow
    rest = g - f; rest.data[rest.data < 0] = 0; rest.eliminate_zeros()
    seen = np.zeros(n + 2, bool); seen[breadth_first_order(rest, S, return_predecessors=False)] = True
    return seen[:n].reshape(h, w)

def blend(a, b, m, levels=6):
    """b where m = 1, a elsewhere, each band of detail with a border of its own width."""
    ga, gb, gm = [a], [b], [m]
    for _ in range(levels): ga.append(cv2.pyrDown(ga[-1])); gb.append(cv2.pyrDown(gb[-1])); gm.append(cv2.pyrDown(gm[-1]))
    out = None
    for i in range(levels, -1, -1):
        size = (ga[i].shape[1], ga[i].shape[0])
        la, lb = (ga[i], gb[i]) if i == levels else (ga[i] - cv2.pyrUp(ga[i + 1], dstsize=size), gb[i] - cv2.pyrUp(gb[i + 1], dstsize=size))
        k = gm[i][..., None]; band = la * (1 - k) + lb * k
        out = band if out is None else cv2.pyrUp(out, dstsize=size) + band
    return out.clip(0, 255)

for n in only:
    done = {19: "m3/room8", 20: "m3/room17"}.get(n, f"world/d{n}")
    a, b = (cv2.imread(f"{root}/{f}.webp").astype(np.float32) for f in (f"world/o{n}", done))
    sa, sb = (cv2.resize(x, (w, h), interpolation=cv2.INTER_AREA) for x in (a, b))
    # the two are lit differently all over: what counts is detail and colour, not the overall tone
    hp = lambda x: x - cv2.GaussianBlur(x, (0, 0), 14)
    diff = np.abs(hp(sa) - hp(sb)).sum(2) * 1.2 + np.abs(sa - sb).sum(2) * 0.35
    cost = cv2.GaussianBlur(np.maximum(diff - 14, 0) ** 1.35, (0, 0), 0.8).clip(0, 4000)
    count, thing = cv2.connectedComponents((cv2.GaussianBlur(diff, (0, 0), 0.6) > 46).astype(np.uint8))
    whole = np.maximum(np.bincount(thing.ravel(), minlength=count), 1)
    have = np.zeros((h, w), bool)
    for step, (cx, cy, rx, ry) in enumerate(REGIONS, 1):
        cx, cy, rx, ry = OWN.get(n, {}).get(step, (cx, cy, rx, ry))
        late = np.zeros((h, w), bool)
        for x0, y0, x1, y1, first in LATER.get(n, []):
            if step < first: late[h * y0 // 100:h * y1 // 100, w * x0 // 100:w * x1 // 100] = True
        d = np.hypot((xx / w * 100 - cx) / rx, (yy / h * 100 - cy) / ry)
        before, far = have, ~cv2.dilate(have.astype(np.uint8), np.ones((5, 5))).astype(bool)
        for core in (0.42, 0.6, 0.78, 0.95):  # every level has to bring something one can see
            have = cut(cost, before | ((d < core) & ~late), ((d > max(1.5, core + 0.5)) | late) & far) | before
            if diff[have & ~before].sum() > diff.sum() * 0.07: break
        # a leg of a chair that will stand there later is not left behind
        part_of = np.bincount(thing.ravel(), have.ravel(), minlength=count) / whole
        k, bit = cv2.connectedComponents(((thing > 0) & have & ~before).astype(np.uint8))
        small = np.bincount(bit.ravel(), minlength=k) < 420
        have &= ~cv2.dilate((small[bit] & (bit > 0) & (part_of[thing] < 0.35)).astype(np.uint8), np.ones((5, 5))).astype(bool) | before
        m = cv2.GaussianBlur(cv2.resize(have.astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC).clip(0, 1), (0, 0), 2)
        Image.fromarray(blend(a, b, (m > 0.5).astype(np.float32)).round().astype(np.uint8)[..., ::-1]).save(f"{root}/world/p{n}-{step}.webp", quality=76, method=6)
    print(n, flush=True)
