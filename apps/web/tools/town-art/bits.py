# Small pictures of the map's engine, drawn by code: puffs, shadows, arrows, plates, petals, sparks, sails, birds.
# python3 tools/town-art/bits.py  (from apps/web)  ->  public/site/app/igra/town/bits.webp + src/app/app/igra/town/bits.json
import json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 4
OUT, IDX = "public/site/app/igra/town/bits.webp", "src/app/app/igra/town/bits.json"
pics = {}


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(float)
    return (x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1


def pack(rgb, a):
    o = np.zeros(a.shape + (4,))
    o[..., :3] = rgb
    o[..., 3] = np.clip(a, 0, 1) * 255
    return Image.fromarray(np.clip(o, 0, 255).astype("uint8"), "RGBA")


def gaussian(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def add(name, im):
    pics[name] = im


def draw(w, h, f):
    im = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    f(ImageDraw.Draw(im), S)
    return im.resize((w, h), Image.LANCZOS)


# a round soft spot (shadow, halo) and a soft plot
x, y = grid(96, 96)
r = np.hypot(x, y)
add("soft", pack(255, (1 - smooth(0.0, 1.0, r)) ** 1.25))
add("disc", pack(255, 1 - smooth(0.86, 0.97, r)))
x, y = grid(192, 112)
d = np.abs(x) + np.abs(y)
m = (1 - smooth(0.985, 1.0, d)) * 0
k = np.zeros((112, 192))
im = Image.new("L", (192 * 2, 112 * 2), 0)
q = ImageDraw.Draw(im)
q.polygon([(192, 34), (384 - 52, 112), (192, 224 - 34), (52, 112)], fill=255)
k = np.asarray(im.filter(ImageFilter.GaussianBlur(13)).resize((192, 112), Image.LANCZOS)).astype(float) / 255
add("plot", pack(255, k))


# a cell plate: a rounded diamond with a brighter rim
def plate():
    w, h = 128, 74
    im = Image.new("L", (w * S, h * S), 0)
    sq = Image.new("L", (400, 400), 0)
    dd = ImageDraw.Draw(sq)
    dd.rounded_rectangle((14, 14, 386, 386), 44, fill=196)
    dd.rounded_rectangle((14, 14, 386, 386), 44, outline=255, width=26)
    a = np.asarray(sq.filter(ImageFilter.GaussianBlur(2))).astype(float) / 255
    X, Y = grid(w * 2, h * 2)
    u, v = (X + Y) / 2, (Y - X) / 2  # -0.5..0.5 inside the diamond
    U, V = ((u + 0.5) * 400).clip(0, 399).astype(int), ((v + 0.5) * 400).clip(0, 399).astype(int)
    o = a[V, U] * ((np.abs(u) < 0.5) & (np.abs(v) < 0.5))
    o = np.asarray(Image.fromarray((o * 255).astype("uint8")).resize((w, h), Image.LANCZOS)).astype(float) / 255
    return pack(255, o)


add("plate", plate())


# an arrow lying on the ground, seen from above, pointing right; the map turns it along the four axes
def arrow(fill, inner):
    def f(d, s):
        p = [(14, 38), (52, 38), (52, 16), (90, 50), (52, 84), (52, 62), (14, 62)]
        d.line([(a * s, b * s) for a, b in p + p[:2]], fill=fill, width=22 * s, joint="curve")
        d.polygon([(a * s, b * s) for a, b in p], fill=fill)
        for a, b in p:
            d.ellipse(((a - 11) * s, (b - 11) * s, (a + 11) * s, (b + 11) * s), fill=fill)
        if inner:
            e = [(18, 42), (57, 42), (57, 27), (83, 50), (57, 73), (57, 58), (18, 58)]
            d.line([(a * s, b * s) for a, b in e + e[:2]], fill=inner, width=8 * s, joint="curve")
            d.polygon([(a * s, b * s) for a, b in e], fill=inner)
            for a, b in e:
                d.ellipse(((a - 4) * s, (b - 4) * s, (a + 4) * s, (b + 4) * s), fill=inner)
            d.line([(20 * s, 43 * s), (58 * s, 43 * s), (58 * s, 31 * s), (74 * s, 44 * s)], fill=(255, 205, 120, 255), width=3 * s, joint="curve")
    return draw(104, 100, f)


add("arrow", arrow((255, 251, 240, 255), (255, 146, 32, 255)))
add("arrow-under", arrow((196, 120, 52, 255), None))

# smoke: a puff of a few balls, lit from the upper left
x, y = grid(96, 96)
a = np.zeros((96, 96))
lit = np.zeros((96, 96))
for cx, cy, rr in [(-0.28, 0.12, 0.5), (0.26, 0.2, 0.46), (0.0, -0.22, 0.5), (-0.06, 0.3, 0.44)]:
    dd = np.hypot(x - cx, y - cy) / rr
    v = (1 - smooth(0.35, 1.15, dd))
    a = 1 - (1 - a) * (1 - v)
    lit = np.maximum(lit, v * (1 - 0.35 * np.clip((x - cx + y - cy) / rr * 0.5 + 0.5, 0, 1)))
sh = np.clip(lit / np.maximum(a, 0.01), 0, 1)
add("puff", pack(np.stack([205 + 50 * sh, 203 + 50 * sh, 208 + 46 * sh], -1), a ** 1.3))

# dust: softer and flatter
add("dust", pack(np.stack([235 + 20 * sh, 214 + 24 * sh, 176 + 30 * sh], -1), gaussian(a ** 1.5, 5) * 0.95))


def star(d, s):
    c, p = 32, []
    for k in range(8):
        r = 30 if k % 2 == 0 else 7
        t = k * math.pi / 4 - math.pi / 2
        p.append(((c + math.cos(t) * r) * s, (c + math.sin(t) * r) * s))
    d.polygon(p, fill=(255, 255, 255, 255))


im = draw(64, 64, star)
g = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)).getchannel("A")).astype(float) / 255
x, y = grid(64, 64)
g = np.clip(g + (1 - smooth(0, 0.5, np.hypot(x, y))) * 0.7, 0, 1)
add("spark", pack(255, g))
x, y = grid(128, 128)
r = np.hypot(x, y)
add("ring", pack(255, np.exp(-((r - 0.84) / 0.06) ** 2) + np.exp(-((r - 0.80) / 0.16) ** 2) * 0.35 * (r < 0.98)))
add("paper", draw(24, 16, lambda d, s: d.rounded_rectangle((1 * s, 1 * s, 23 * s, 15 * s), 3 * s, fill=(255, 255, 255, 255))))
add("drop", draw(16, 20, lambda d, s: (d.ellipse((2 * s, 6 * s, 14 * s, 19 * s), fill=(214, 243, 255, 255)), d.polygon([(8 * s, 0), (3 * s, 10 * s), (13 * s, 10 * s)], fill=(214, 243, 255, 255)), d.ellipse((4 * s, 9 * s, 8 * s, 14 * s), fill=(255, 255, 255, 255)))))


def leaf(c, hi):
    def f(d, s):
        p = []
        for k in range(21):
            t = k / 20
            p.append(((2 + 28 * t) * s, (10 - 8 * math.sin(math.pi * t ** 0.8)) * s))
        for k in range(20, -1, -1):
            t = k / 20
            p.append(((2 + 28 * t) * s, (10 + 8 * math.sin(math.pi * t ** 0.8)) * s))
        d.polygon(p, fill=c)
        d.polygon(p[:21] + [(30 * s, 10 * s)], fill=hi)
        d.line((3 * s, 10 * s, 28 * s, 10 * s), fill=tuple(int(v * 0.8) for v in c[:3]) + (255,), width=s)
    return draw(32, 20, f)


add("leaf", leaf((104, 168, 44, 255), (150, 208, 74, 255)))
add("petal", leaf((244, 150, 188, 255), (255, 196, 218, 255)))


# butterflies: one wing, the map mirrors and folds it
def wing(c1, c2, edge):
    def f(d, s):
        d.ellipse((2 * s, 1 * s, 30 * s, 23 * s), fill=edge)
        d.ellipse((1 * s, 18 * s, 22 * s, 37 * s), fill=edge)
        d.ellipse((4 * s, 3 * s, 27 * s, 21 * s), fill=c1)
        d.ellipse((3 * s, 20 * s, 19 * s, 34 * s), fill=c2)
        d.ellipse((17 * s, 7 * s, 23 * s, 13 * s), fill=(255, 255, 255, 230))
    return draw(32, 40, f)


add("wing0", wing((255, 190, 60, 255), (255, 220, 110, 255), (196, 92, 24, 255)))
add("wing1", wing((120, 196, 250, 255), (170, 222, 255, 255), (46, 96, 180, 255)))
add("wing2", wing((255, 250, 240, 255), (255, 238, 205, 255), (210, 180, 130, 255)))


# a swallow from the side-top: three positions of the wings
def bird(up):
    def f(d, s):
        ink, belly, red = (44, 62, 104, 255), (255, 246, 226, 255), (206, 88, 52, 255)
        P = lambda *q: [(a * s, b * s) for a, b in q]
        d.polygon(P((4, 40), (30, 30), (26, 36), (6, 47), (20, 37)), fill=ink)  # tail
        far = [(44, 33), (38, 33 - 20 * up), (26, 33 - 30 * up), (34, 33 - 12 * up), (34, 35)]
        d.polygon(P(*far), fill=(30, 44, 80, 255))
        d.ellipse((24 * s, 26 * s, 62 * s, 41 * s), fill=ink)
        d.chord((28 * s, 27 * s, 62 * s, 42 * s), 10, 170, fill=belly)
        d.ellipse((52 * s, 23 * s, 68 * s, 37 * s), fill=ink)
        d.chord((55 * s, 25 * s, 68 * s, 37 * s), 10, 150, fill=red)
        d.polygon(P((66, 29), (75, 32), (66, 33)), fill=(60, 52, 48, 255))
        d.ellipse((61 * s, 27 * s, 64 * s, 30 * s), fill=(255, 255, 255, 255))
        near = [(50, 32), (46, 32 - 24 * up), (32, 32 - 36 * up), (22, 32 - 36 * up), (34, 32 - 16 * up), (38, 36)]
        d.polygon(P(*near), fill=(58, 82, 136, 255))
        d.line(P((48, 32), (43, 32 - 22 * up), (30, 32 - 33 * up)), fill=(96, 126, 186, 255), width=2 * s)
    return draw(80, 72, f)


for n, u in enumerate((0.8, 0.1, -0.7)):
    add(f"bird{n}", bird(u))


# the mill's sails: four lattice wings with cream cloth, seen from the front
def sails():
    w = 320
    im = Image.new("RGBA", (w * S, w * S), (0, 0, 0, 0))
    one = Image.new("RGBA", (w * S, w * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(one)
    c = w / 2
    R = lambda a, b, e, f, col, rad=0: d.rounded_rectangle((a * S, b * S, e * S, f * S), rad * S, fill=col)
    wood, lite, dark = (176, 106, 48, 255), (222, 154, 84, 255), (122, 68, 30, 255)
    R(c + 3, 12, c + 41, 118, dark, 3)
    for k in range(5):  # cloth between the laths, each panel a little rounded by the wind
        y = 15 + k * 20.5
        R(c + 6, y, c + 38, y + 17.5, (238, 214, 168, 255), 3)
        R(c + 7.5, y + 1, c + 31, y + 11, (255, 243, 214, 255), 3)
    R(c + 21, 12, c + 24, 118, wood)
    R(c + 38, 10, c + 42, 120, wood, 2)
    R(c - 5, 4, c + 6, c, dark, 4)
    R(c - 4, 4, c + 3, c, wood, 3)
    R(c - 3.5, 5, c - 0.5, c, lite, 2)
    for k in range(4):
        im.alpha_composite(one.rotate(90 * k, Image.BICUBIC))
    d = ImageDraw.Draw(im)
    for r, col in ((17, dark), (15, wood), (11, lite), (6, (246, 196, 84, 255)), (3, (255, 236, 168, 255))):
        o = 1.5 if r < 12 else 0
        d.ellipse(((c - r - o) * S, (c - r - o) * S, (c + r - o) * S, (c + r - o) * S), fill=col)
    return im.resize((w, w), Image.LANCZOS)


add("sails", sails())


# a honey tile (the town's money) until the drawn one arrives, and a cloud for the opening
def tile(d, s):
    d.rounded_rectangle((2 * s, 5 * s, 46 * s, 47 * s), 11 * s, fill=(190, 104, 20, 255))
    d.rounded_rectangle((2 * s, 2 * s, 46 * s, 43 * s), 11 * s, fill=(248, 170, 44, 255))
    d.rounded_rectangle((6 * s, 5 * s, 42 * s, 39 * s), 8 * s, fill=(255, 198, 82, 255))
    d.polygon([(24 * s, 11 * s), (38 * s, 23 * s), (10 * s, 23 * s)], fill=(255, 250, 236, 255))
    d.rectangle((14 * s, 22 * s, 34 * s, 34 * s), fill=(255, 250, 236, 255))
    d.rounded_rectangle((21 * s, 26 * s, 27 * s, 34 * s), 2 * s, fill=(232, 146, 32, 255))
    d.line((11 * s, 8 * s, 30 * s, 7 * s), fill=(255, 236, 180, 255), width=2 * s)


add("tile", draw(48, 48, tile))
W, H = 320, 190
x, y = np.mgrid[0:W, 0:H].astype(float)
a = np.zeros((H, W))
s_ = np.zeros((H, W))
yy, xx = np.mgrid[0:H, 0:W].astype(float)
for cx, cy, rr in [(80, 120, 54), (140, 92, 66), (210, 84, 62), (258, 122, 48), (170, 132, 54), (110, 136, 46), (222, 136, 46)]:
    dd = np.hypot(xx - cx, (yy - cy) * 1.15) / rr
    v = 1 - smooth(0.62, 1.1, dd)
    a = 1 - (1 - a) * (1 - v)
    s_ = s_ * (1 - v) + v * (1 - 0.5 * smooth(-0.4, 1, (yy - cy) / rr))
t = np.clip(s_ / np.maximum(a, 0.02), 0, 1)
add("cloud", pack(np.stack([222 + 33 * t, 230 + 25 * t, 244 + 11 * t], -1), a))

# shelves
names = sorted(pics, key=lambda n: -pics[n].height)
W, P = 512, 4
px = py = row = 0
at = {}
for n in names:
    w, h = pics[n].size
    if px + w + P > W:
        px, py, row = 0, py + row + P, 0
    at[n] = [px, py, w, h]
    px += w + P + (px + w) % 2
    row = max(row, h)
    row += row % 2
sheet = Image.new("RGBA", (W, (py + row + 7) // 8 * 8), (0, 0, 0, 0))
for n, (a, b, w, h) in at.items():
    sheet.paste(pics[n], (a, b))
sheet.save(OUT, quality=90, method=6, exact=True)
json.dump({"w": sheet.width, "h": sheet.height, "at": at}, open(IDX, "w"), separators=(",", ":"))
bg = Image.new("RGB", sheet.size, (110, 170, 60))
bg.paste(sheet, (0, 0), sheet)
bg.save("/tmp/claude-0/s/114896773204/scratchpad/town/w/map/bits.jpg")
print(sheet.size, len(at))
