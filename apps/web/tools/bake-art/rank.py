# The emblems of the player's titles (Higgsfield gpt_image_2_6, 01.01.2027, style reference = the yurt 9c1f62e9-…) → rank/<n>.webp, all
# trimmed and standing in one square; prints where the plain enamel of each lies (centre and height in % of the square: the number goes there).
# Jobs: 1 cd05a9a0-… wood, 2 f866aff7-… silver, 3 d8569739-… gold, 4 f9f2464d-… ruby, 5 e13fe4d9-… sapphire, 6 12c4a417-… amethyst,
# 7 9b76217d-… emerald, 8 051d57a2-… legend, 9 4660ecb5-… diamond; 20 218c1518-… the three toppers → m3/toppers.webp.
#   python3 rank.py <folder with 1.png … 9.png, 20.png> <public/site/app/igra>
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

src, out = sys.argv[1:3]
SIDE = 300
def solid(im, lo=60, hi=240):
    a = np.asarray(im).copy()
    k = a[:, :, 3].astype(float)
    a[:, :, 3] = np.clip((k - lo) * 255 / (hi - lo), 0, 255)
    lab, n = nd.label(a[:, :, 3] > 40)
    if n > 1:
        size = nd.sum(np.ones_like(lab), lab, range(1, n + 1))
        for i, s in enumerate(size):
            if s < 900: a[lab == i + 1, 3] = 0
    return Image.fromarray(a)
for i in range(1, 10):
    im = solid(Image.open(f"{src}/{i}.png").convert("RGBA"))
    im = im.crop(im.getchannel("A").getbbox())
    k = max(im.size)
    sq = Image.new("RGBA", (k, k))
    sq.paste(im, ((k - im.width) // 2, (k - im.height) // 2))
    a = np.asarray(sq.convert("RGB")).astype(int)
    c = a[int(k * .55), k // 2]
    near = np.abs(a - c).sum(2) < 130
    lab, _ = nd.label(nd.binary_opening(near, iterations=4))
    f = lab == lab[int(k * .55), k // 2]
    ys, xs = np.flatnonzero(f.sum(1) > k * .25), np.flatnonzero(f.sum(0) > k * .2)
    print(i, sq.size, "x %.1f y %.1f h %.1f w %.1f" % ((xs[0] + xs[-1]) / 2 / k * 100, (ys[0] + ys[-1]) / 2 / k * 100, (ys[-1] - ys[0]) / k * 100, (xs[-1] - xs[0]) / k * 100))
    sq.resize((SIDE, SIDE), Image.LANCZOS).save(f"{out}/rank/{i}.webp", quality=90, method=6)
# the diamond in other colours: only what is blue turns, the gold frame stays
a = np.asarray(Image.open(f"{src}/9.png").convert("RGBA").convert("RGB").convert("HSV")).astype(int)
top = solid(Image.open(f"{src}/9.png").convert("RGBA"))
blue = nd.gaussian_filter(((a[:, :, 0] > 118) & (a[:, :, 0] < 200)).astype(float), 1)[:, :, None]
for i, (turn, sat) in enumerate([(38, 1), (82, 1), (-45, 1)], 10):
    h = a.copy(); h[:, :, 0] = (h[:, :, 0] + turn) % 256; h[:, :, 1] = np.clip(h[:, :, 1] * sat, 0, 255)
    rgb = np.asarray(Image.fromarray(h.astype(np.uint8), "HSV").convert("RGB")) * blue + np.asarray(top)[:, :, :3] * (1 - blue)
    im = Image.fromarray(np.dstack([rgb.astype(np.uint8), np.asarray(top)[:, :, 3]]))
    im = im.crop(im.getchannel("A").getbbox()); k = max(im.size); sq = Image.new("RGBA", (k, k)); sq.paste(im, ((k - im.width) // 2, (k - im.height) // 2))
    sq.resize((SIDE, SIDE), Image.LANCZOS).save(f"{out}/rank/{i}.webp", quality=90, method=6)
t = solid(Image.open(f"{src}/20.png").convert("RGBA"), 205, 250)  # a faint haze was drawn round them
a = np.asarray(t)[:, :, 3] > 100
cols = nd.binary_dilation(a.any(0), iterations=14)
lab, n = nd.label(cols)
print(n, "toppers")
sheet = Image.new("RGBA", (3 * 220, 260))
for j in range(3):
    xs = np.flatnonzero(lab == j + 1)
    one = t.crop((xs[0], 0, xs[-1] + 1, t.height))
    one = one.crop(one.getchannel("A").getbbox())
    one.thumbnail((212, 256), Image.LANCZOS)
    sheet.paste(one, (j * 220 + (220 - one.width) // 2, 260 - one.height))
sheet.save(f"{out}/m3/toppers.webp", quality=92, method=6)
