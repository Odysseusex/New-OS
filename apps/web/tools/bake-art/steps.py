"""A place being furnished, level by level: thing after thing of the finished picture is put into the one without them, its outline found by a
minimum cut through the spots where the two agree — so a table or a counter is there whole or not at all.
    python3 steps.py <public/site/app/igra> <folder with m<n>.webp> [part/parts] [n …] → world/p<n>-<1…4>.webp
m = the finished place with only its counter missing (2 3 7 8 10 12 15; jobs in world.py, enlarged by it too), so the thing beside the counter is
not cut out of it; m9 = the counter still without its cakes.
"""
import sys
import numpy as np, cv2
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import maximum_flow, breadth_first_order
from PIL import Image

root, mid = sys.argv[1:3]
part, parts = map(int, (sys.argv[3] if len(sys.argv) > 3 else "0/1").split("/"))
only = [int(x) for x in sys.argv[4:]] or list(range(1, 21))[part::parts]
# What every level brings, in % of the picture: boxes around the things (x0, y0, x1, y1). The fifth level brings the rest. Found by eye on a grid.
# The empty picture is the finished one without these things, in the same light — so outside the boxes the two are (nearly) the same.
TABLE, BOARD, FLOWERS = [(0, 52, 42, 80)], [(37, 37, 66, 58)], [(60, 35, 98, 45)]
THINGS = {
    1: [[(26, 8, 41, 21), (60, 8, 100, 25)], FLOWERS, TABLE, BOARD], 2: [[(24, 7, 78, 18)], [(0, 32, 14, 61)], [(0, 58, 40, 70), (60, 58, 100, 70)], [(31, 19, 74, 58)]],
    3: [[(26, 7, 43, 17), (67, 7, 84, 18)], [(0, 0, 26, 30), (23, 17, 43, 37)], [(85, 18, 100, 66), (0, 41, 12, 63)], [(30, 30, 48, 42), (74, 28, 92, 42)]],
    4: [[(0, 0, 100, 20)], [(0, 20, 12, 36), (13, 27, 40, 45)], [(0, 49, 17, 65)], [(31, 48, 56, 64)]], 5: [[(22, 17, 46, 35)], [(63, 30, 79, 40)], [(0, 50, 36, 58), (0, 58, 41, 74)], [(31, 34, 54, 54)]],
    6: [[(26, 5, 94, 22)], [(0, 9, 41, 31)], [(0, 44, 41, 68)], [(40, 48, 100, 64)]], 7: [[(19, 15, 31, 29), (55, 16, 67, 31), (83, 17, 95, 32)], [(0, 44, 12, 62), (82, 42, 100, 64)], [(7, 46, 33, 63)], [(82, 27, 100, 46)]],
    8: [[(33, 5, 81, 25)], [(0, 4, 36, 35)], [(0, 47, 37, 73)], [(85, 5, 100, 64)]], 9: [[(31, 17, 58, 39)], [(0, 52, 43, 79)], "m", [(26, 37, 64, 51)]],
    10: [[(34, 4, 69, 21)], [(0, 0, 35, 25), (72, 0, 100, 16)], [(56, 38, 100, 54)], [(0, 45, 28, 66)]], 11: [[(31, 19, 63, 39)], [(59, 13, 100, 43)], [(60, 36, 98, 46)], [(33, 37, 60, 59)]],
    12: [[(24, 11, 87, 23)], [(0, 0, 100, 11), (70, 8, 100, 20)], [(81, 15, 100, 44)], [(0, 43, 15, 64), (83, 42, 100, 64)]], 13: [[(67, 4, 78, 20)], [(0, 5, 15, 27)], [(23, 15, 50, 27)], [(49, 32, 70, 45)]],
    14: [[(33, 17, 67, 27), (1, 36, 11, 47)], [(74, 29, 100, 44)], [(0, 50, 38, 61), (0, 61, 49, 77)], [(37, 36, 65, 53)]], 15: [[(19, 7, 85, 24)], [(0, 4, 26, 34)], [(79, 4, 100, 30)], [(0, 41, 24, 64), (74, 40, 100, 64)]],
    16: [[(21, 14, 35, 27), (66, 14, 81, 29)], [(62, 35, 97, 46)], TABLE, [(41, 38, 64, 59)]], 17: [[(21, 4, 33, 17), (71, 4, 83, 17), (0, 11, 14, 33), (59, 19, 72, 41)], [(58, 27, 100, 43)], [(0, 52, 37, 59), (0, 59, 42, 80)], [(36, 36, 63, 59), (0, 43, 9, 56)]],
    18: [[(0, 15, 11, 33), (27, 17, 43, 31), (57, 17, 73, 31), (89, 15, 100, 32)], [(21, 29, 39, 43), (63, 29, 80, 43)], [(0, 33, 36, 62)], [(64, 33, 100, 62)]],
    19: [[(65, 11, 97, 25)], FLOWERS, TABLE, [(40, 37, 66, 58)]], 20: [[(41, 7, 100, 23), (26, 7, 42, 14), (66, 27, 87, 50)], [(0, 11, 41, 33)], [(41, 39, 80, 59)], [(0, 27, 42, 65)]],
}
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

read = lambda f: cv2.imread(f).astype(np.float32)
small = lambda x: cv2.resize(x, (w, h), interpolation=cv2.INTER_AREA)
inside = lambda boxes, by=0.0: np.any([(xx / w * 100 > x0 - by) & (xx / w * 100 < x1 + by) & (yy / h * 100 > y0 - by) & (yy / h * 100 < y1 + by) for x0, y0, x1, y1 in boxes], axis=0)
for n in only:
    a, b = read(f"{root}/world/o{n}.webp"), read(f"{root}/{ {19: 'm3/room8', 20: 'm3/room17'}.get(n, f'world/d{n}') }.webp")
    have = a
    if n in (2, 3, 7, 8, 10, 12, 15): b = read(f"{mid}/m{n}.webp")
    for step, boxes in enumerate(THINGS[n], 1):
        to = b
        if boxes == "m": to, boxes = read(f"{mid}/m9.webp"), [(26, 36, 100, 65)]
        sa, sb = small(have), small(to)
        diff = cv2.GaussianBlur(np.abs(sa - sb).sum(2), (0, 0), 0.7)
        cost = cv2.GaussianBlur(np.maximum(diff - 16, 0) ** 1.35, (0, 0), 0.7).clip(0, 4000)
        box = inside(boxes)
        # the thing itself: what differs in the box and does not reach far out of it
        core = (diff > 60) & inside(boxes, -1)
        count, part_no = cv2.connectedComponents(core.astype(np.uint8))
        size = np.bincount(part_no.ravel(), minlength=count); size[0] = 0
        core = size[part_no] > 25
        m = cut(cost, core, ~inside(boxes, 2.5))
        m = cv2.GaussianBlur(cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC).clip(0, 1), (0, 0), 2)
        have = blend(have, to, (m > 0.5).astype(np.float32), 3)
        Image.fromarray(have.round().astype(np.uint8)[..., ::-1]).save(f"{root}/world/p{n}-{step}.webp", quality=76, method=6)
    print(n, flush=True)
