# The merry-go-round: one painted picture (raw/b-carousel.png: platform, column, plain cream canopy) + 96 views of one horse (spin.py, Blender) -> a base and FRAMES of everything that turns.
# One turn of 45 degrees is the loop (8 horses, 16 stripes). python3 carousel.py art/raw/horse-views   -> b-carousel (whole, standing), b-carousel-base, b-carousel-top:0..11
import sys
from kit import *
from fit import fit
from PIL import ImageDraw

F, Q = 12, 2                       # frames of the loop, size of the working picture (times packed)
RED, CREAM = np.array([214, 48, 62.]), np.array([255, 243, 220.])
CX, PY = 193.6, 282.               # middle of the platform's top
RX, RY = 101., 47.                 # the horses' circle
CAP = dict(cx=193.3, cy=143., a=135.5, b=52.5, apex=(193.3, 24.)); LIFT, FLAT = 21, .80   # the canopy in the painted picture; lifted and made lower

def over(dst, src, x=0, y=0):
    h, w = src.shape[:2]; X, Y = int(round(x)), int(round(y)); x0, y0 = max(0, X), max(0, Y); x1, y1 = min(dst.shape[1], X + w), min(dst.shape[0], Y + h)
    if x1 <= x0 or y1 <= y0: return
    s = src[y0 - Y:y1 - Y, x0 - X:x1 - X]; d = dst[y0:y1, x0:x1]; a = s[..., 3:] / 255; b = d[..., 3:] / 255; o = a + b * (1 - a)
    d[..., :3] = (s[..., :3] * a + d[..., :3] * b * (1 - a)) / np.maximum(o, 1e-4); d[..., 3:] = o * 255

def main(views):
    big, an, M, _ = fit("b-carousel", 3, px=PX * Q, quiet=True); H, W = big.shape[:2]; yy, xx = np.mgrid[:H, :W].astype(float); X, Y = xx / Q, yy / Q; al = big[..., 3] > 30
    # --- parts of the painting
    low = np.where(np.abs(X - CAP["cx"]) < CAP["a"] + 4, CAP["cy"] + 9 + (CAP["b"] + 1.5) * np.sqrt(np.clip(1 - ((X - CAP["cx"]) / (CAP["a"] + 4)) ** 2, 0, 1)), 0)
    isCap = al & (Y <= low)
    body = ((np.abs(X - 195.5) < 40.5) & (Y > 196) & (Y < 282)) | ((np.abs(X - 195.5) < 45) & (Y > 268) & (Y < 284 + 14.5 * np.sqrt(np.clip(1 - ((X - 195.5) / 45) ** 2, 0, 1))))
    isCol = al & body & ~isCap
    base = big.copy(); base[isCap | (Y < 213), 3] = 0
    k = nd.gaussian_filter(isCap.astype(np.float32), .7); cap = big.copy(); cap[..., 3] *= k
    col = big.copy(); col[..., 3] *= nd.gaussian_filter(isCol.astype(np.float32), .6)
    # the column reaches up to the lifted canopy
    c0, c1 = 200 * Q, 300 * Q; up = LIFT * Q + 12 * Q; c = image(col[c0:c1]).resize((W, c1 - c0 + up), Image.LANCZOS); column = np.zeros_like(big); column[c0 - up:c1] = np.asarray(c).astype(np.float32)
    # --- the cone: which stripe is under which pixel
    ax, ay = CAP["apex"]; qx, qy = X - ax, Y - ay; h = CAP["cy"] - ay
    # the ray from the tip through p meets the rim where a cos t / (b sin t + h) = qx / qy, the nearer of the two
    A, B, C = CAP["a"] * qy, -CAP["b"] * qx, h * qx; R = np.hypot(A, B); t = np.arctan2(B, A) + np.arccos(np.clip(C / np.maximum(R, 1e-6), -1, 1)); t2 = np.arctan2(B, A) - np.arccos(np.clip(C / np.maximum(R, 1e-6), -1, 1))
    t = np.where(np.sin(t) >= np.sin(t2), t, t2)
    sat = (big[..., :3].max(-1) - big[..., :3].min(-1)) / np.maximum(big[..., :3].max(-1), 1); inner = ((X - CAP["cx"]) / (CAP["a"] - 1.)) ** 2 + ((Y - CAP["cy"]) / (CAP["b"] - .8)) ** 2 <= 1
    cloth = isCap & (inner | (Y < CAP["cy"])) & (Y > 31.5) & (sat < .42); cloth = nd.gaussian_filter(nd.binary_opening(nd.binary_closing(cloth, iterations=3), iterations=2).astype(np.float32), .8)
    ref = np.array([248, 232, 212.]); shade = np.clip(big[..., :3] / ref, .5, 1.12); shade = .5 * shade + .5 * shade.mean(-1, keepdims=True)
    horses = [np.asarray(Image.open(f"{views}/{i:03d}.png").convert("RGBA")).astype(np.float32) for i in range(96)]; hs = 92 * Q / 288 * 1.3; horses = [np.asarray(Image.fromarray(a.astype(np.uint8), "RGBA").resize((round(288 * hs),) * 2, Image.LANCZOS)).astype(np.float32) for a in horses]; n = horses[0].shape[0]
    def brass(x, y0, y1, turn):
        p = np.zeros((int(y1 - y0), 7, 4), np.float32); u = np.arange(7) / 6; v = np.arange(p.shape[0])[:, None]; band = .5 + .5 * np.sin(v / 5.2 + u * 2.4 + turn); s = .62 + .5 * np.sin(np.pi * np.clip(u * 1.15 - .05, 0, 1)); g = (s + .12 * band)[..., None] * np.array([255, 205, 104.]); p[..., :3] = np.clip(g + (band[..., None] > .86) * 24, 0, 255); p[..., 3] = 255 * np.clip(np.minimum(u, 1 - u) * 6 + .45, 0, 1); return p
    frames = []
    for f in range(F):
        o = np.zeros((H, W, 4), np.float32); turn = f / F * np.pi / 4; th = [turn + i * np.pi / 4 + .2 for i in range(8)]
        for a in th:    # soft shadows on the boards
            e = np.exp(-(((X - CX - RX * np.cos(a)) / (17 + 9 * abs(np.sin(a)))) ** 2 + ((Y - PY - RY * np.sin(a)) / 8.5) ** 2) * 1.4) * 95; s = np.zeros_like(o); s[..., 0], s[..., 1], s[..., 2] = 70, 28, 8; s[..., 3] = e; over(o, s)
        def horse(i, a):
            x, y = (CX + RX * np.cos(a)) * Q, (PY + RY * np.sin(a)) * Q; bob = np.sin(4 * a) * 5 * Q; top = (CAP["cy"] - LIFT + CAP["b"] * .78 * np.sin(a) * RX / CAP["a"] + 12) * Q; p = brass(x, top, y + 2 * Q, a * 3); pose = horses[int(round(-a / (2 * np.pi) * 96)) % 96]; py = y - 50 * Q + bob
            over(o, p, x - 3, top); over(o, pose, x - n / 2, py - n / 2); q = int(py - 20 * Q - top); over(o, p[:max(0, q)], x - 3, top) if q > 0 else None
        for i, a in sorted(enumerate(th), key=lambda z: np.sin(z[1])):
            if np.sin(a) <= 0: horse(i, a)
        over(o, column)
        for i, a in sorted(enumerate(th), key=lambda z: np.sin(z[1])):
            if np.sin(a) > 0: horse(i, a)
        # valance: 32 tongues hanging from the rim, turning with the stripes
        S = 3; v = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(v); ry = CAP["b"] + 1; yb = CAP["cy"] + 5 - LIFT; un = Q * S
        for j in range(32):
            a0, a1 = (turn - np.pi / 32) + j * np.pi / 16, (turn - np.pi / 32) + (j + 1) * np.pi / 16; am = (a0 + a1) / 2
            if np.sin(am) < -.06: continue
            pts = [(CAP["cx"] + (CAP["a"] + .5) * np.cos(q), yb + ry * np.sin(q)) for q in np.linspace(a0, a1, 7)]; low_ = [(CAP["cx"] + (CAP["a"] + .5) * np.cos(q), yb + ry * np.sin(q) + 7 + 7.5 * np.sin(np.pi * (q - a0) / (a1 - a0)) ** .6) for q in np.linspace(a1, a0, 15)]
            light = .80 + .2 * np.cos(am - 2.25); c = np.clip((RED if j % 2 else CREAM) * light, 0, 255).astype(int); d.polygon([(x * un, y * un) for x, y in pts + low_], fill=(*c, 255)); d.line([(x * un, y * un) for x, y in low_], fill=(226, 158, 44, 255), width=int(1.5 * un), joint="curve")
        over(o, np.asarray(v.resize((W, H), Image.LANCZOS)).astype(np.float32))
        # canopy with its stripes
        st = np.sin((t - turn) * 8); st = np.clip(st * 9 * np.maximum(np.hypot(qx, qy) / 60, .25) + .5, 0, 1)[..., None]; paint = (RED * (1 - st) + CREAM * st) * shade + np.clip(shade - 1, 0, 1) * 160; cp = cap.copy(); cp[..., :3] = cp[..., :3] * (1 - cloth[..., None]) + np.clip(paint, 0, 255) * cloth[..., None]
        line = CAP["cy"] * Q; a0 = premul(cp); lowpart = np.zeros_like(a0); s = LIFT * Q; lowpart[:-s] = a0[s:]
        # above the rim line the cone is pressed to FLAT of its height
        src = np.zeros_like(a0); rows = np.arange(H); want = line + (rows - line) / FLAT; keep = rows <= line; want = np.where(keep, want, rows)
        for z in range(4): src[..., z] = nd.map_coordinates(a0[..., z], [np.repeat(want[:, None], W, 1), xx], order=1, mode="constant")
        can = np.zeros_like(src); can[:-s] = src[s:]; can = unmul(can)
        over(o, can)
        g = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(g)    # lamps on the rim
        for j in range(24):
            a = turn + j * np.pi / 12 + .1; s_ = np.sin(a)
            if s_ < -.02: continue
            x, y = (CAP["cx"] + (CAP["a"] + 1.5) * np.cos(a)) * un, (CAP["cy"] + 4.5 - LIFT + (CAP["b"] + 1.5) * s_) * un; r = 2.7 * un
            d.ellipse((x - r, y - r, x + r, y + r), fill=(196, 120, 24, 255)); r *= .78; d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 244, 214, 255)); d.ellipse((x - r * .5, y - r * .6, x + r * .15, y), fill=(255, 255, 255, 255))
        over(o, np.asarray(g.resize((W, H), Image.LANCZOS)).astype(np.float32)); frames.append(o)
    half = np.array([[1 / Q, 0, 0], [0, 1 / Q, 0]]); w, h = -(-W // Q), -(-H // Q)
    down = lambda a: sharpen(warp(a, half, (w, h)), .3)
    # the boards behind the painted column stay hidden under the frames' own column
    whole = base.copy(); over(whole, frames[0]); al = np.maximum.reduce([f[..., 3] for f in frames]) > 6; ys, xs = np.where(al); x0, x1, y0, y1 = xs.min() // Q // 2 * 2, -(-xs.max() // Q) // 2 * 2 + 2, ys.min() // Q // 2 * 2, -(-ys.max() // Q) // 2 * 2 + 2
    # evening: a ring of light along the rim, warm boards and mirrors under the canopy (the same for every frame)
    e = np.hypot((X - CAP["cx"]) / CAP["a"], (Y - (CAP["cy"] + 4.5 - LIFT)) / CAP["b"]); ring = np.exp(-((e - 1) / .045) ** 2) * np.clip((Y - CAP["cy"] + LIFT - 2) / 12, 0, 1) * .95 + np.exp(-((e - 1) / .16) ** 2) * np.clip((Y - CAP["cy"] + LIFT + 2) / 22, 0, 1) * .4
    pool = np.exp(-(((X - CX) / 92) ** 2 + ((Y - 250) / 58) ** 2) * 1.5) * .42 * (Y > 185); g = np.maximum(ring, pool); light = np.full_like(big, 255.); light[..., 3] = 255 * np.clip(g, 0, 1)
    return dict(glow=warp(light, half, (w, h)), whole=down(whole), base=down(base), frames=[down(f)[y0:y1, x0:x1] for f in frames], anchor=(an[0] / Q, an[1] / Q), box=(x0, y0))

def store(r):
    ax, ay = r["anchor"]; x0, y0 = r["box"]; fh, fw = r["frames"][0].shape[:2]; cols = 4; page = np.zeros((-(-F // cols) * fh, cols * fw, 4), np.float32); ent = {}
    def crop(p):
        ys, xs = np.where(p[..., 3] > 3); return p[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (ax - xs.min(), ay - ys.min())
    with lock():
        for name, p in (("b-carousel", r["whole"]), ("b-carousel-base", r["base"])):
            p, a = crop(p); g = r["glow"][int(ay - a[1]):, int(ax - a[0]):][:p.shape[0], :p.shape[1]]; f2, _ = write(name + "-glow", image(g), 80); f, n = write(name, image(bleed(p))); ent[name] = dict(**({"glow": f2} if name == "b-carousel" else {}), file=f, w=p.shape[1], h=p.shape[0], ax=round(float(a[0]), 1), ay=round(float(a[1]), 1), size=3, density=DENSITY, mask=bits(p)); print(name, p.shape, n // 1024, "KB")
        for i, p in enumerate(r["frames"]): page[i // cols * fh:i // cols * fh + fh, i % cols * fw:i % cols * fw + fw] = p
        f, n = write("b-carousel-top", image(bleed(page)), 84); print("top", page.shape, n // 1024, "KB")
        for i in range(F): ent[f"b-carousel-top:{i}"] = dict(file=f, w=fw, h=fh, x=i % cols * fw, y=i // cols * fh, ax=round(float(ax - x0), 1), ay=round(float(ay - y0), 1), size=3, density=DENSITY)
        merge(ent)

if __name__ == "__main__":
    r = main(sys.argv[1]); store(r)
