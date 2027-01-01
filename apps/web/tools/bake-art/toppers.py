# What stands on a finished tower: doves, a star, cherries (one Higgsfield sheet, job 218c1518-2d12-4b9b-ad77-04188f73f7c7) → m3/toppers.webp.
#   python3 toppers.py <folder with 20.png> <public/site/app/igra>
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out = sys.argv[1:3]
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
