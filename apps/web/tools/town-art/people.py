"""People, animals and vehicles of the map: sheets of the model -> one file an actor, art.json (<name>:<frame>, and <name> = its first frame) and clips.json.
Anchor as everywhere: the bottom corner of the cell in whose middle it stands, so the feet are at ay - size * TH * density / 2.
  python3 people.py            all
  python3 people.py w-girl …   only these
  python3 people.py --strip out.jpg w-girl …   the frames in a row, on the ground line, nothing written"""
import sys, json, math
from kit import *

CLIPS = os.path.join(WEB, "src/app/app/igra/town/clips.json")
MAN = 46                                     # css px at zoom 1 of a grown-up, 380 px high in the sheets
DEN = 2.6                                    # packed px to a css px: people are small, a phone has three pixels to one

def cut(src, cols, rows=2):
    """The pictures of a sheet in reading order, each WITH its whole sheet's coordinates: [(rgba of the sheet cell, x0, y0)]. Pieces belong to the cell their middle lies in."""
    a = load(src); H, W = a.shape[:2]; al = a[..., 3] > 0
    lab, n = nd.label(nd.binary_dilation(al, iterations=2)); sl = nd.find_objects(lab); own = {}
    for i in range(1, n + 1):
        cy, cx = nd.center_of_mass(lab[sl[i - 1]] == i); cy += sl[i - 1][0].start; cx += sl[i - 1][1].start
        own.setdefault(int(cy * rows / H) * cols + int(cx * cols / W), []).append(i)
    out = []
    for k in range(rows * cols):
        b = a.copy(); b[~np.isin(lab, own.get(k, []))] = 0; ys, xs = np.where(b[..., 3] > 0)
        if not len(ys): raise SystemExit(f"{src}: nothing in cell {k}")
        big = max((lab == i).sum() for i in own[k])
        if big > H * W / cols / rows * .95: raise SystemExit(f"{src}: cell {k} has grown together with a neighbour")
        y0, x0 = ys.min(), xs.min(); out.append((b[y0:ys.max() + 1, x0:xs.max() + 1], int(x0), int(y0)))
    return out

def head(f):
    b = f[0]; n = int(len(b) * .26); w = b[:n, :, 3].sum(0); return float((w * np.arange(b.shape[1])).sum() / w.sum())

def shade(a, hue, to, sat=None, keep=.22, part=1, gain=1):
    """Turns one colour into another and leaves the light alone."""
    h, s, v = hsv(a); m = (h > hue[0]) & (h < hue[1]) & (s > keep) & (a[..., 3] > 0); m[int(len(a) * part):] = False; m = nd.gaussian_filter(m.astype(np.float32), .7)[..., None]; v = np.clip(v * gain, 0, 1)
    h2 = np.full_like(h, to) / 60; s2 = np.clip(s * (sat or 1), 0, 1); c = v * s2; x = c * (1 - np.abs(h2 % 2 - 1)); z = np.zeros_like(c); k = int(to // 60) % 6
    rgb = np.stack([[c, x, z], [x, c, z], [z, c, x], [z, x, c], [x, z, c], [c, z, x]][k], -1) + (v - c)[..., None]
    b = a.copy(); b[..., :3] = a[..., :3] * (1 - m) + rgb * 255 * m; return b

def arms(legs, body, waist, left, right, low_l=.66, low_r=.66):
    """The second step from behind: the legs of one picture under the body and arms of another (the model swings the arms the same way twice). All in shares of the height; x counted from the head."""
    A, B = legs[0], body[0]; ha, hb = head(legs), head(body); H = max(len(A), len(B)); L = int(max(ha, hb)) + 2; R = int(max(A.shape[1] - ha, B.shape[1] - hb)) + 2
    def lay(p, hx):
        c = np.zeros((H, L + R, 4), np.float32); x = int(round(L - hx)); c[:len(p), x:x + p.shape[1]] = p; return c
    a, b = lay(A, ha), lay(B, hb); yy, xx = np.mgrid[:H, :L + R]; x = (xx - L) / H; y = yy / H
    up = (y < waist) | ((x < left) & (y < low_l)) | ((x > right) & (y < low_r)); w = nd.gaussian_filter(up.astype(np.float32), 1.1)[..., None]
    p = premul(a) * (1 - w) + premul(b) * w; r = unmul(p); r[~blobs(r[..., 3] > 60, 2500) & (nd.maximum_filter(blobs(r[..., 3] > 60, 2500), 3) == 0)] = 0; ys, xs = np.where(r[..., 3] > 0); return (r[ys.min():ys.max() + 1, xs.min():xs.max() + 1], legs[1], legs[2])

# -- walkers: key poses (contact, passing, contact, passing) and the four between them; `fix` = body of the second step from behind
BOB = [3, 5, -6, -2] * 2                     # raw px down: lowest just after the step, highest over the standing leg
WALK = {
    "p-walk-1": dict(key="p-girl2-walk", mid="p-girl2-mid", h=.84, fix=(.545, -.115, .17), step=86),
    "p-walk-2": dict(key="p-grandpa-walk", mid="p-grandpa-mid", h=.97, fix=(.55, -.17, .17, .6, .605), step=84, tint=[((70, 200), 222, 1.3, .08, .22, 1.5)]),
    "p-walk-3": dict(key="p-mum-walk", mid="p-mum-mid2", h=1.0, step=74, bob=.35),
    "p-walk-4": dict(key="p-postman-walk", mid="p-postman-mid2", h=1.03, fix=(.60, -.16, .30), step=88),
    "p-walk-5": dict(key="p-student2-walk", mid="p-student2-mid", h=1.05, fix=(.565, -.15, .15, .6, .565), step=88),
    "p-walk-6": dict(key="p-granny-walk", mid="p-granny-mid2", h=.94, fix=(.58, -.17, .30, .58, .62), step=72, tint=[((140, 190), 284, .8, .3)], swap=1),
    "p-walk-7": dict(key="p-girl-walk", mid="p-girl-mid", h=.86, fix=(.545, -.115, .17), step=86),
    "p-walk-8": dict(key="p-student-walk", mid="p-student-mid", h=1.05, fix=(.565, -.15, .15, .6, .565), step=88),
    "c-carry": dict(key="p-builder-walk", mid="p-builder-mid", h=1.0, fix=(.50, -.13, .30, .62, .56), both=1, step=88),
    "g-walk": dict(key="p-griffin-walk", mid="p-griffin-mid", h=.86, step=70),
}
def walker(name):
    o = WALK[name]; K, M = cut(o["key"], 4), cut(o["mid"], 4); rows = []
    for r in range(2):
        k, m = K[r * 4:r * 4 + 4], M[r * 4:r * 4 + 4]
        if o.get("swap") and r == 0: m = [m[2], m[1], m[0], m[3]]
        if o.get("both"): k[3] = arms(k[3], k[0], *((.585,) + o["fix"][1:] if r == 0 else o["fix"]))
        if (r == 1 or o.get("both")) and o.get("fix"): k[2], m[2] = arms(k[2], k[1], *o["fix"]), arms(m[2], m[1], *o["fix"])
        rows.append([x for p in zip(k, m) for x in p])
    size = np.median([len(f[0]) for r in rows for f in r]); s = MAN * o["h"] * DEN / size; seq = {}; bob = [b * o.get("bob", 1) for b in BOB]
    for r, key in enumerate("du"):
        g = np.mean([len(rows[r][i][0]) + bob[i] for i in (2, 6)]) - 9      # the ground under the standing foot
        seq[key] = [dict(pic=f[0], x=head(f) + (-4 if r == 0 else -2) - (6 if i in (2, 6) else 0), y=g - bob[i], s=s, tint=o.get("tint")) for i, f in enumerate(rows[r])]
    # two steps of `step` raw px across the screen make one cycle; a cell is 32 css px across
    return seq, dict(stride=round(float(2.5 * o["step"] * s / DEN / 32), 3))

def dog(_):
    K = cut("a-dog-walk", 4); s = 25 * DEN / 262; seq = {}
    for r, key in enumerate("du"):
        row = K[r * 4:r * 4 + 4]; top = min(f[2] for f in row); base = max(f[2] + len(f[0]) for f in row)
        seq[key] = [dict(pic=f[0], x=f[0].shape[1] * .52, y=(base - f[2]) - 34 - [0, 0, 0, 0][i], s=s) for i, f in enumerate(row)]
    return seq, dict(stride=round(150 * s / DEN / 32, 3))

def feet(f, lift=0):
    """Middle of what touches the ground."""
    x, y = foot_of(f[0]); return x, y - lift
def foot_of(a):
    ys, xs = np.where(a[..., 3] > 140); y = ys.max(); low = ys > y - max(4, np.ptp(ys) * .1); return (xs[low].min() + xs[low].max()) / 2, float(y)

def place(src, col, h, seq, ms, raw=430, lift=8, tint=None, keep=True, x=None, s=None, cols=4):
    """Two drawn states standing on the same spot; `seq` = order of the states, `ms` = how long each."""
    K = cut(src, cols); A, B = K[col], K[col + cols]; s = s or MAN * h * DEN / raw; cw = 1024 / cols; ax = x if x is not None else foot_of(A[0])[0] + A[1]
    base = [f[2] + len(f[0]) for f in (A, B)]; fr = []
    # the sheet keeps a figure at the same place of its cell: one anchor for both, put right by what stands on the ground
    for i, f in enumerate((A, B)): fr.append(dict(pic=f[0], x=ax - f[1] if keep else foot_of(f[0])[0], y=len(f[0]) - lift, s=s, tint=tint))
    return {"d": [fr[i] for i in range(2)]}, dict(seq=seq, ms=ms)

def sit(col, h=1.0):
    """Sits on a bench: the anchor is the ground under the shoes; `at.seat` = where the seat is."""
    return lambda _: place("p-place-1", col, h, [0, 1], SIT[col], raw=480, lift=10)
SIT = {0: [3200, 900], 1: [420, 420], 2: [700, 2600], 3: [3400, 1300]}

def turn(pic, x, y, deg, cut_x, cut_y):
    """Turns what lies right of cut_x and above cut_y (a hand) about the elbow x, y."""
    im = image(pic); H, W = pic.shape[:2]; m = np.zeros((H, W), np.float32); m[:cut_y, cut_x:] = 1; part = pic.copy(); part[..., 3] *= m; rest = pic.copy(); rest[..., 3] *= 1 - m
    pad = 40; big = np.zeros((H + 2 * pad, W + 2 * pad, 4), np.float32); big[pad:-pad, pad:-pad] = part
    t = math.radians(deg); R = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]); c = np.array([x + pad, y + pad]); M = np.hstack([R, (c - R @ c)[:, None]])
    p = premul(warp(big, M, (W + 2 * pad, H + 2 * pad))); r = np.zeros_like(p); r[pad:-pad, pad:-pad] = premul(rest); q = p + r * (1 - p[..., 3:] / 255); return unmul(q), pad

def wave(_):
    f = cut("p-place-2", 4)[3]; pic = f[0]; H, W = pic.shape[:2]; s = MAN * 1.05 * DEN / 410; fr = []; fx, fy = foot_of(pic); fx = W * .42
    for d in (-9, 4, 15):
        q, pad = turn(pic, W * .80, H * .36, d, int(W * .735), int(H * .36)); fr.append(dict(pic=q, x=fx + pad, y=fy + pad - 8, s=s))
    return {"d": fr}, dict(seq=[0, 1, 2, 1], ms=130)

def ball(_):
    """The ball flies from the foot over the head and back."""
    K = cut("p-place-2", 4); A, B = K[1], K[5]; s = MAN * .8 * DEN / 400; out = []
    def parts(f):
        lab, n = nd.label(f[0][..., 3] > 40); z = sorted(range(1, n + 1), key=lambda i: -(lab == i).sum()); boy = f[0].copy(); boy[lab != z[0]] = 0; b = f[0].copy(); b[lab != z[1]] = 0; ys, xs = np.where(b[..., 3] > 0)
        return boy, b[ys.min():ys.max() + 1, xs.min():xs.max() + 1], xs.min() + f[1], ys.min() + f[2]
    (ba, oa, xa, ya), (bb, _o, xb, yb) = parts(A), parts(B); base_a, base_b = A[2] + len(A[0]), B[2] + len(B[0]); fx = foot_of(ba)[0] + A[1] + 14
    # heights of the ball over the ground, raw px
    ha, hb = base_a - ya, base_b - yb; P = 130; n = 8
    for i in range(n):
        t = i / (n - 1); y = ha + (hb - ha) * t + 4 * 70 * t * (1 - t) if i < n - 1 else hb; x = xa + (xb - xa) * t; boy, f, base = (ba, A, base_a) if i < 2 else (bb, B, base_b)
        W = boy.shape[1] + 2 * P; H = len(boy) + P; c = np.zeros((H, W, 4), np.float32); c[P:, P:-P] = boy; bx = int(x - f[1] + P); by = int(H - y); p = premul(c); o = premul(oa); z = p[by:by + len(oa), bx:bx + oa.shape[1]]; z[:] = o[:z.shape[0], :z.shape[1]] + z * (1 - o[:z.shape[0], :z.shape[1], 3:] / 255)
        out.append(dict(pic=unmul(p), x=fx - f[1] + P, y=H - 10, s=s))
    return {"d": out}, dict(seq=[0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1], ms=[120] + [75] * 6 + [170] + [75] * 6)

def swing(_):
    """A child on a plank, both ropes; the anchor is the middle of the beam it hangs from, so code turns it about the anchor. The beam falls to the right: the left rope is longer."""
    K = cut("p-place-2", 4); fr = []; s = MAN * .8 * DEN / 365
    for f in (K[2], K[6]):
        a = f[0][:, ::-1].copy(); H, W = a.shape[:2]; al = a[..., 3] > 120; top = al[4:26].mean(0); xs = np.where(top > .5)[0]; g = np.where(np.diff(xs) > 20)[0][0]; l, r = (xs[0] + xs[g]) / 2, (xs[g + 1] + xs[-1]) / 2
        need = {}; span = r - l; mid = 96; need[l] = int(mid + span * K_ / 2); need[r] = int(mid - span * K_ / 2); up = need[l]; c = np.zeros((H + up, W, 4), np.float32); c[up:] = a
        for x in (l, r):
            x0, x1 = int(x - 9), int(x + 10); per = PERIOD; strip = a[4:4 + per, x0:x1]; n = need[x]
            for y in range(up - n, up + 5): c[y, x0:x1] = strip[(y - up - 4) % per]
        fr.append(dict(pic=c, x=(l + r) / 2, y=up - mid, s=s))
    return {"d": fr}, dict(seq=[0, 1], ms=900, hang=1)
K_ = K; PERIOD = 22

def crate(src, col, h, seq, ms, raw, **k): return lambda _: place(src, col, h, seq, ms, raw=raw, **k)

def cow(n):
    def go(_):
        A, B = cut("a-big", 4), cut("a-cow-2", 4); s = 46 * DEN / 265; fr = []; rear = []
        sb = None
        for f in (A[n], B[n], A[4 + n], B[4 + n]):        # up, half way, down, chewing
            fr.append(f)
        out = []
        for f in fr:
            a = f[0]; H, W = a.shape[:2]; body = a[:, :int(W * .42), 3] > 140; ys = np.where(body.any(1))[0]; xs = np.where((a[int(H * .3):int(H * .62), :, 3] > 140).any(0))[0]
            out.append((xs[0], ys.max()))                  # the tail's side and the hind hoof: the same in all four
        k = []
        for f, (x, y) in zip(fr, out): k.append(dict(pic=f[0], x=x + 128, y=y + 24, s=s))
        return {"d": k}, dict(seq=[0, 1, 2, 2, 2, 1, 0, 3, 0, 3, 0], ms=[1500, 170, 900, 260, 900, 170, 300, 260, 260, 260, 260], up=0, down=2, chew=3)
    return go

def one(src, k, css, raw, lift=8, fx=None, cols=4):
    def go(_):
        f = cut(src, cols)[k]; x = foot_of(f[0])[0] if fx is None else f[0].shape[1] * fx; return {"d": [dict(pic=f[0], x=x, y=len(f[0]) - lift, s=css * DEN / raw)]}, dict(seq=[0], ms=1000)
    return go

def two(src, a, b, css, raw, seq, ms, lift=8, fx=.5, cols=4, leg=0):
    def go(_):
        K = cut(src, cols); A, B = K[a], K[b]
        if leg: return {"d": [dict(pic=f[0], x=foot_of(f[0])[0], y=len(f[0]) - lift, s=css * DEN / raw) for f in (A, B)]}, dict(seq=seq, ms=ms)
        x = A[1] + A[0].shape[1] * fx; return {"d": [dict(pic=f[0], x=x - f[1] + o, y=len(f[0]) - lift, s=css * DEN / raw) for f, o in ((A, 0), (B, (b % cols - a % cols) * 1024 / cols))]}, dict(seq=seq, ms=ms)
    return go

def stand(a, b, seq, ms):
    def go(_):
        K = cut("p-griffin-stand", 2); A, B = K[a], K[b]; s = MAN * .86 * DEN / 455; x = A[1] + foot_of(A[0])[0]; return {"d": [dict(pic=f[0], x=x - f[1] + o, y=len(f[0]) - 12, s=s) for f, o in ((A, 0), (B, (b - a) * 512))]}, dict(seq=seq, ms=ms)
    return go

def hammer(_):
    K = cut("p-hammer-basket", 4)[:4]; s = MAN * 1.02 * DEN / 370; return {"d": [dict(pic=f[0], x=82 + 24 - f[1] + i * 256 - 0, y=len(f[0]) - 14, s=s) for i, f in enumerate(K)]}, dict(seq=[0, 1, 2, 3], ms=[520, 60, 240, 160], hit=2)
def basket(_):
    """The griffin brings bread: towards down-right only; the fourth picture has no standing foot and is left out."""
    K = cut("p-hammer-basket", 4)[4:7]; s = MAN * .86 * DEN / 375; y = np.median([f[2] + len(f[0]) for f in K]) - 16; up = [3, -4, 3]
    return {"d": [dict(pic=f[0], x=head(f) + 2, y=y - f[2] - b, s=s) for f, b in zip(K, up)]}, dict(seq=[0, 1, 2, 1], stride=round(2 * 62 * s / DEN / 32, 3))
def bird(_):
    """The swallow in flight: one picture, the wings beat by pressing it flat about the body."""
    f = cut("a-small", 4)[7]; H, W = f[0].shape[:2]; s = 15 * DEN / 200; out = []
    for q in (1, .74, .48, .74):
        a = warp(f[0], np.array([[1, 0, 0], [0, q, H * .66 * (1 - q)]]), (W, H)); out.append(dict(pic=a, x=W * .55, y=H * .66, s=s))
    return {"d": out}, dict(seq=[0, 1, 2, 3], ms=60, flies=1)

def van(n, src):
    def go(_):
        K = cut(src, 4); E = cut("v-map", 4); s = .262 * DEN * 960 / 1024; seq = {}
        for r, key in enumerate("du"):
            f, e = K[r * 4 + n], E[r * 4 + n]; W = e[0].shape[1]; bottom = e[2] + len(e[0])      # anchored by the empty van, so an edit never jumps
            # the middle of its four wheels: half its width, and up by half the depth of its shadow diamond
            seq[key] = [dict(pic=f[0], x=e[1] + W / 2 - f[1], y=bottom - f[2] - W * K_ / 2 * .78, s=s)]
        return seq, dict(seq=[0], ms=1000)
    return go

GAP = 1.78                                   # cells between the middles of two neighbours of the train
def rail(n):
    def go(_):
        K = cut("v-train", 3); s = .34 * DEN * 960 / 1024; seq = {}
        for r, key in enumerate("du"):
            f = K[r * 3 + n]; W = f[0].shape[1]; seq[key] = [dict(pic=f[0], x=W / 2, y=len(f[0]) - W * K_ / 2 * .8, s=s)]
        return seq, dict(seq=[0], ms=1000, gap=GAP)
    return go

ACTORS = {**{n: walker for n in WALK}, "a-dog-walk": dog,
    "p-read": sit(0), "p-dombra": sit(1), "p-eat": sit(2), "p-sit": sit(3, .97),
    "p-water": crate("p-place-2", 0, 1.0, [0, 1], [2600, 900], 405), "p-ball": ball, "s-swing-child": swing, "p-wave": wave,
    "p-table": lambda _: two("p-crew", 3, 7, 46 * .92, 330, [0, 1], [2400, 1500], lift=26, leg=1)(_),
    "c-hammer": hammer,
    "c-eat": lambda _: two("p-crew", 2, 6, MAN * .9, 350, [0, 1], [700, 2300], lift=22)(_),
    "g-stand": stand(0, 1, [0, 1, 0, 1, 0], [3600, 420, 200, 420, 200]), "g-hold": one("p-griffin-stand", 2, MAN * .86, 455, lift=12, cols=2), "g-basket": basket,
    "a-cow-0": cow(0), "a-cow-1": cow(1), "a-cow-2": cow(2), "a-cow-lie": one("a-cow-2", 3, 46, 265, lift=30, fx=.5), "a-calf": one("a-cow-2", 7, 46, 265, lift=22, fx=.55),
    "a-hen": two("a-small", 0, 4, 19, 260, [0, 1, 0, 1, 0], [1100, 190, 150, 190, 300], lift=12, fx=.5),
    "a-cat-sleep": two("a-small", 1, 5, 12.5, 190, [0, 1], [1700, 1300], lift=22), "a-cat-sit": two("a-small", 2, 6, 21, 270, [0, 1, 0, 1, 0], [2600, 260, 200, 260, 200], lift=20, fx=.42),
    "a-dog": two("a-big", 3, 7, 25, 250, [0, 1], [2600, 3200], lift=20), "a-bird": one("a-small", 3, 11, 180, lift=4, fx=.6), "a-bird-fly": bird,
    **{f"v-map-{n + 1}": van(n, "v-map-drive") for n in range(4)}, **{f"v-map-{n + 1}-full": van(n, "v-map-full") for n in range(4)},
    **{f"v-train-{k}": rail(n) for n, k in enumerate(("engine", "car", "goods"))},
}

def draw(f):
    """A raw frame at its packed size -> (picture cut to what is seen, anchor x, anchor y)."""
    a = f["pic"]
    for t in f.get("tint") or []: a = shade(a, *t)
    k = f["s"]; H, W = a.shape[:2]; w, h = int(W * k) + 5, int(H * k) + 5; ox = 2 - (f["x"] * k) % 1; oy = 2 - (f["y"] * k) % 1
    p = sharpen(warp(a, np.array([[k, 0, ox], [0, k, oy]]), (w, h)), .5); ax, ay = f["x"] * k + ox, f["y"] * k + oy
    ys, xs = np.where(p[..., 3] > 6); y0, x0 = max(0, ys.min() - 1), max(0, xs.min() - 1); p = p[y0:ys.max() + 2, x0:xs.max() + 2]; return p, round(ax - x0, 1), round(ay - y0, 1)

def pack(name):
    seq, clip = ACTORS[name](name); n0 = {"d": 0, "u": len(seq["d"])}; pics = [(f"{name}:{n0[k] + i}", *draw(f)) for k in seq for i, f in enumerate(seq[k])]
    # shelves: rows of at most 8
    cols = 8; rows = [pics[i:i + cols] for i in range(0, len(pics), cols)]; W = max(sum(p[1].shape[1] + 2 for p in r) for r in rows); H = sum(max(len(p[1]) for p in r) + 2 for r in rows); W += W % 2; H += H % 2
    page = np.zeros((H, W, 4), np.float32); y = 0; ent = {}
    for r in rows:
        x = 0
        for key, p, ax, ay in r: page[y:y + len(p), x:x + p.shape[1]] = p; ent[key] = dict(file="", w=p.shape[1], h=len(p), x=x, y=y, ax=ax, ay=round(ay + 64 * K * DEN / 2, 1), size=1, density=DEN); x += p.shape[1] + 2
        y += max(len(p[1]) for p in r) + 2
    order = clip.pop("seq", None); out = {k: [n0[k] + i for i in (order if order else range(len(seq[k])))] for k in seq}; out.update(clip)
    with lock():
        f, n = write(name, image(bleed(page)), 90)
        for e in ent.values(): e["file"] = f
        d = index(); [d.pop(q) for q in list(d) if q.startswith(name + ":")]; ent[name] = ent[f"{name}:0"]; json.dump(d, open(INDEX, "w")); merge(ent)
        c = json.load(open(CLIPS)) if os.path.exists(CLIPS) else {}; c[name] = out
        open(CLIPS, "w").write("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(c[k], separators=(',', ':'))}" for k in sorted(c)) + "\n}\n")
    print(f"{name}: {len(pics)} frames, {W}x{H}, {n / 1024:.0f} KB, {({k: v for k, v in out.items() if k not in 'du'})}")

def strip(out, names, k=3):
    """Everything three times larger than packed … on its ground line, to look at with the eye."""
    from PIL import ImageDraw
    rows = []
    for n in names:
        seq, _ = ACTORS[n](n)
        for d in seq: rows.append([draw({**f, "s": f["s"] * k / 2}) for f in seq[d]])
    up = [max(r[2] for r in R) + 6 for R in rows]; dn = [max(len(r[0]) - r[2] for r in R) + 8 for R in rows]; w = max(max(r[0].shape[1] for r in R) for R in rows) + 10
    c = Image.new("RGBA", (w * max(len(R) for R in rows), int(sum(up) + sum(dn))), (124, 188, 66, 255)); d = ImageDraw.Draw(c); y = 0
    for R, u, v in zip(rows, up, dn):
        g = int(y + u); d.line([(0, g), (c.width, g)], fill=(60, 120, 30, 255))
        for i, (p, ax, ay) in enumerate(R): X = w * i + w // 2; d.line([(X, g - 8), (X, g + 8)], fill=(60, 120, 30, 255)); c.alpha_composite(image(p), (max(0, int(X - ax)), max(0, int(g - ay))))
        y += u + v
    c.convert("RGB").save(out, quality=92); print(out, c.size)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["--strip"]: strip(a[1], a[2:] or list(ACTORS))
    else: [pack(n) for n in a or ACTORS]
