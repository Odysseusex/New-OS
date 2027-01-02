"""The van from the side (job v-side-5) taken apart: body without wheels, the boards that stand before the crates, the wheel.
Its bed is a row of equal compartments, so a shorter or longer van and the trailer are put together from the same picture.
  python3 van.py <folder with the raw pictures> <public/site/app/igra/town> <src/app/app/igra/town/van.json>   -> road/van-<n>.webp, road/trailer-<n>.webp, road/wheel.webp, and the places of everything into van.json"""
import json
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from skimage import color

raw, out = sys.argv[1], sys.argv[2] + "/road"
SRC = Image.open(f"{raw}/v-side-5.png").convert("RGBA")
A = np.array(SRC).astype(np.float32)
A[A[..., 3] < 41] = 0
H, W = A.shape[:2]
STEP, WHEEL = 155, 90
REAR, FRONT = (231.5, 482), (1141, 481.5)
TOP = 349            # upper edge of the front board: crates stand behind it
K = 0.62             # the packed size
TOPROOM = 60         # air over the roof for the two sacks


def paste(dst, src, x, feather=8):
    """Lays src over dst with its left edge at x, the first pixels melting into what is there."""
    w = src.shape[1]
    f = np.ones(w, np.float32)
    if feather:
        f[:feather] = np.linspace(0, 1, feather)
    f = f[None, :, None]
    dst[:, x:x + w] = dst[:, x:x + w] * (1 - f) + src * f


# --- premultiplied from here on, so that soft edges mix rightly
P = A.copy()
P[..., :3] *= P[..., 3:] / 255
CUT = 352


def upper(n, tail):
    """Rows above the front board: n compartments; tail = what follows the last one (the cab, or only the end wall)."""
    left, mid = P[:CUT, :302], P[:CUT, 302:302 + round(STEP)]
    right = P[:CUT, round(302 + 3 * STEP):tail]
    w = round(302 + (n - 2) * STEP) + right.shape[1]
    d = np.zeros((CUT, w, 4), np.float32)
    d[:, :302] = left
    for k in range(n - 2):
        src = P[:CUT, round(302 + (k % 3) * STEP) - 8:round(302 + (k % 3 + 1) * STEP)]
        paste(d, src, round(302 + k * STEP) - 8)
    paste(d, P[:CUT, round(302 + 3 * STEP) - 8:tail], round(302 + (n - 2) * STEP) - 8)
    return d


CLEAN = P[CUT:, 626:740]


def lower(n, tail, ornament=True):
    """The front board, the arch, the chassis. The middle of the board is plain wood: as long as it has to be."""
    shift = round((n - 5) * STEP)
    w = tail + shift
    d = np.zeros((H - CUT, w, 4), np.float32)
    d[:, :345] = P[CUT:, :345]
    end = 742 if tail > 900 else 846
    x, flip = 345 - 10, False
    while x < end + shift:
        src = CLEAN[:, ::-1] if flip else CLEAN
        src = src[:, :max(0, end + shift + 10 - x)]
        paste(d, src, x, 10)
        x += CLEAN.shape[1] - 10
        flip = not flip
    paste(d, P[CUT:, end - 8:tail], end + shift - 8)
    a, b = 345, end + shift
    if ornament and b - a > 236:
        o = P[CUT:, 388:622].copy()
        f = np.ones(o.shape[1], np.float32)
        f[:10] = np.linspace(0, 1, 10)
        f[-10:] = np.linspace(1, 0, 10)
        f = f[None, :, None]
        x = round((a + b) / 2 - o.shape[1] / 2)
        d[:, x:x + o.shape[1]] = d[:, x:x + o.shape[1]] * (1 - f) + o * f
    return d


def unmul(p):
    q = p.copy()
    a = np.clip(q[..., 3:], 1e-3, 255)
    q[..., :3] = np.where(q[..., 3:] > 0, q[..., :3] * 255 / a, 0)
    return Image.fromarray(np.clip(q, 0, 255).astype(np.uint8), "RGBA")


def wells(im, centres):
    """Takes the wheels out: dark under the arch, air below the body."""
    S = 4
    for cx, cy in centres:
        box = (int(cx - 110), int(cy - 110), int(cx + 110), H)
        m = Image.new("L", ((box[2] - box[0]) * S, (box[3] - box[1]) * S))
        r = WHEEL + 3.5
        c = ((cx - box[0]) * S, (cy - box[1]) * S)
        ImageDraw.Draw(m).ellipse((c[0] - r * S, c[1] - r * S, c[0] + r * S, c[1] + r * S), fill=255)
        m = m.resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS)
        part = im.crop(box)
        dark = np.zeros((part.height, part.width, 4), np.uint8)
        dark[..., :3] = (46, 26, 20)
        dark[..., 3] = 255
        y = np.arange(box[1], box[3])
        dark[y > 474, :, 3] = 0
        im.paste(Image.composite(Image.fromarray(dark), part, m), box[:2])
    return im


def paint(im, to):
    """The turquoise of the cab becomes another enamel; wood, brass and the griffin stay."""
    if to is None:
        return im
    a = np.array(im)
    lab = color.rgb2lab(a[..., :3])
    hue = np.degrees(np.arctan2(lab[..., 2], lab[..., 1])) % 360
    chroma = np.hypot(lab[..., 1], lab[..., 2])
    k = np.clip((chroma - 5) / 8, 0, 1) * np.clip((np.minimum(hue - 150, 255 - hue)) / 15, 0, 1)
    light, h, c = to
    n = lab.copy()
    n[..., 0] = np.clip(lab[..., 0] * light[0] + light[1], 0, 100)
    cc = chroma * c
    n[..., 1], n[..., 2] = cc * np.cos(np.radians(h)), cc * np.sin(np.radians(h))
    lab = lab * (1 - k[..., None]) + n * k[..., None]
    a[..., :3] = np.clip(color.lab2rgb(lab) * 255, 0, 255)
    return Image.fromarray(a)


def no_cab(im, x0):
    """The trailer ends with its own wall: what is left of the cab behind it goes, and a round bar with an eye comes instead."""
    a = np.array(im)
    lab = color.rgb2lab(a[..., :3])
    hue = np.degrees(np.arctan2(lab[..., 2], lab[..., 1])) % 360
    teal = (hue > 140) & (hue < 265) & (np.hypot(lab[..., 1], lab[..., 2]) > 5)
    x = np.arange(a.shape[1])[None, :]
    y = np.arange(a.shape[0])[:, None]
    wall = x0 + 847 - 866 + np.clip((y - 262) / 84, 0, 1) * 21
    a[(x > wall) & (y < 440) | (teal & (x > x0 - 40) & (y < 440)) | (y < 255)] = 0
    im = Image.fromarray(a)
    c = Image.new("RGBA", (im.width + 46, im.height))
    bar = np.zeros((16, 92, 4), np.uint8)
    for i in range(16):
        t = 1 - abs(i - 5) / 11
        bar[i] = (int(70 + 120 * t), int(50 + 85 * t), int(30 + 40 * t), 255)
    c.paste(Image.fromarray(bar), (im.width - 46, 440))
    c.alpha_composite(im)
    return c


def small(im):
    return im.convert("RGBa").resize((round(im.width * K), round(im.height * K)), Image.LANCZOS).convert("RGBA")


def grown(im):
    c = Image.new("RGBA", (im.width, im.height + TOPROOM))
    c.paste(im, (0, TOPROOM))
    return c


def front(im, x1, rack):
    """What stands before the crates and the sacks: the board of the bed, the front rails of the roof rack."""
    a = np.array(im)
    keep = np.zeros(a.shape[:2], bool)
    keep[TOP:456, :x1] = True
    if rack is not None:
        keep[45:92, rack - 20:rack + 262] = True
        keep[14:45, rack - 20:rack + 34] |= False
    a[~keep] = 0
    return Image.fromarray(a)


COLOURS = {3: ((0.86, 1), 33, 2.3), 4: ((1.16, 8), 77, 2.15), 5: None, 6: None, 7: ((0.9, 0), 262, 1.25)}
info = {"k": K, "wheel": round(2 * WHEEL * K, 1), "van": {}, "trailer": {}}


def sizes(im, wheels, n, extra=None):
    """All in pixels of the packed picture; (x, y) of a crate = the middle of its bottom edge."""
    y = TOPROOM
    slot = [[round((147 + k * STEP) * K, 1), round((380 + y) * K, 1)] for k in range(n)]
    d = {"w": round(im.width * K), "h": round((H + y) * K), "wheels": [[round(a * K, 1), round((b + y) * K, 1)] for a, b in wheels],
         "slots": slot, "crate": round(160 * K, 1)}
    d.update(extra or {})
    return d


for n in range(3, 8):
    s = round((n - 5) * STEP)
    im = np.concatenate([upper(n, W), lower(n, W)], 0)
    im = unmul(im)
    wh = [REAR, (FRONT[0] + s, FRONT[1])]
    im = paint(wells(im, wh), COLOURS[n])
    small(grown(im)).save(f"{out}/van-{n}.webp", quality=90, method=6)
    small(grown(front(im, 866 + s, 890 + s))).save(f"{out}/van-{n}-front.webp", quality=90, method=6)
    info["van"][n] = sizes(im, wh, n, {
        "sacks": [[round((952 + s) * K, 1), round((88 + TOPROOM) * K, 1)], [round((1062 + s) * K, 1), round((88 + TOPROOM) * K, 1)]], "sack": round(128 * K, 1),
        "pipe": [round(30 * K, 1), round((470 + TOPROOM) * K, 1)]})
for n in (2, 3, 4):
    im = np.concatenate([upper(n, 866), lower(n, 866, False)], 0)
    im = unmul(im)
    im = no_cab(wells(im, [REAR]), im.width)
    small(grown(im)).save(f"{out}/trailer-{n}.webp", quality=90, method=6)
    small(grown(front(im, 866, None))).save(f"{out}/trailer-{n}-front.webp", quality=90, method=6)
    info["trailer"][n] = sizes(im, [REAR], n)
# the wheel: mean of the two would blur it, the front one is whole
cx, cy = FRONT
R = WHEEL + 2
w = SRC.crop((round(cx - R), round(cy - R), round(cx + R), round(cy + R))).convert("RGBA").resize((R * 4, R * 4), Image.LANCZOS)
m = Image.new("L", w.size)
ImageDraw.Draw(m).ellipse((6, 6, w.width - 7, w.height - 7), fill=255)
w.putalpha(m.filter(ImageFilter.GaussianBlur(1.2)))
side = round(2 * WHEEL * K)
w.convert("RGBa").resize((side, side), Image.LANCZOS).convert("RGBA").save(f"{out}/wheel.webp", quality=92, method=6)
json.dump(info, open(sys.argv[3], "w"))
print(json.dumps(info))
