# The cake layers of «Башня торта»: two drawn sheets (Higgsfield jobs 1c90d562-…, 90394eca-…, four bars each) → one
# webp, a bar per row, all of one size with a flat bottom.   python3 -I tower-layers.py <sheet1.png> <sheet2.png> <out.webp>
import sys
import numpy as np
from PIL import Image

W, H = 660, 144
bars = []
for name in sys.argv[1:3]:
    im = Image.open(name).convert("RGBA")
    a = np.asarray(im)[:, :, 3]
    rows = (a > 128).sum(1) > 300
    edges = np.flatnonzero(np.diff(np.concatenate([[0], rows.astype(int), [0]])))
    for top, bottom in zip(edges[::2], edges[1::2]):
        if bottom - top < 80:
            continue
        band = a[max(0, top - 30):bottom + 4]
        ys = np.flatnonzero((band > 128).any(1))
        xs = np.flatnonzero((a[top:bottom] > 128).sum(0) > (bottom - top) * 0.5)
        t = max(0, top - 30) + ys[0]
        bars.append(im.crop((xs[0], t, xs[-1] + 1, bottom)).resize((W, H), Image.LANCZOS))
print(len(bars), "layers")
out = Image.new("RGBA", (W, H * len(bars)))
for i, bar in enumerate(bars):
    out.paste(bar, (0, i * H))
out.save(sys.argv[3], quality=90, method=6)
