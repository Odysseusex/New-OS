# The guests of the bakery: drawn sheets of four (2 x 2, Higgsfield) → one webp per guest and mood, trimmed, 360 px tall.
#   python3 -I guests.py <folder with ga gb gc ha hb hc .png> <out folder>
# Jobs: ga 62178a10-…, gb 40d785f1-…, gc df91002e-…, ha 69201d69-…, hb 56f55c87-…, hc 6c7f1f18-…
import sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
SHEETS = {
    "ga": ["hedgehog", "hare", "camel", "irbis"], "ha": ["hedgehog-joy", "hare-joy", "camel-joy", "irbis-joy"],
    "gb": ["lamb", "foal", "bear", None], "hb": ["lamb-joy", "foal-joy", "bear-joy", "fawn"],
    "gc": ["kitten", "panda", "tortoise", "eaglet"], "hc": ["kitten-joy", "panda-joy", "tortoise-joy", "eaglet-joy"],
}
for sheet, names in SHEETS.items():
    im = Image.open(f"{src}/{sheet}.png").convert("RGBA")
    a = np.asarray(im)[:, :, 3] > 60
    for i, name in enumerate(names):
        if not name:
            continue
        # the empty gaps between the four are found, not assumed: some reach over the middle
        cols, rows = a.sum(0), a.sum(1)
        cut_y = 400 + int(np.argmin(rows[400:624]))
        half = a[:cut_y] if i < 2 else a[cut_y:]
        c = half.sum(0)
        cut_x = 380 + int(np.argmin(c[380:644]))
        x0, x1 = (0, cut_x) if i % 2 == 0 else (cut_x, 1024)
        y0, y1 = (0, cut_y) if i < 2 else (cut_y, 1024)
        part = a[y0:y1, x0:x1]
        ys, xs = np.flatnonzero(part.any(1)), np.flatnonzero(part.any(0))
        box = (x0 + xs[0] - 2, y0 + ys[0] - 2, x0 + xs[-1] + 3, y0 + ys[-1] + 3)
        g = im.crop(box)
        k = 360 / g.height
        g = g.resize((round(g.width * k), 360), Image.LANCZOS)
        g.save(f"{out}/{name}.webp", quality=88, method=6)
        print(name, g.size, "gap", int(rows[cut_y]), int(c[cut_x]))
