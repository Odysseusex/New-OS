# Rebuilds the first row of the match-3 atlas from drawn sheets (27.12.2026): strawberry, vatrushka, cloud, frambini, croissant.
# usage: python3 atlas5.py <folder with own2.png and pieces.png> <atlas.webp in> <atlas.webp out>
import sys
import numpy as np
from PIL import Image
S, SRC, OUT = sys.argv[1:4]
C = 200
def baked(g):
    # a croissant out of the oven: gold on the ridges, brown in the folds (it was lemon yellow, like a banana)
    a = np.asarray(g).astype(float); l = (a[..., :3]@[.3, .59, .11])/255
    lo, hi = np.percentile(l[a[..., 3] > 200], [2, 98]); t = np.clip((l-lo)/(hi-lo), 0, 1)
    x = [0, .35, .7, .9, 1]; ramp = np.stack([np.interp(t, x, c) for c in ([150, 232, 255, 255, 255], [58, 124, 178, 216, 242], [4, 8, 28, 92, 190])], -1)
    a[..., :3] = ramp*.8+a[..., :3]*.2; return Image.fromarray(a.clip(0, 255).astype('uint8'))
def cell(sheet, col, row, fill=.88, pad=0):
    a = np.asarray(Image.open(f'{S}/{sheet}').convert('RGBA')); H, W = a.shape[:2]
    s = a[H*row//2:H*(row+1)//2, max(0, W*col//3-pad):W*(col+1)//3].copy()
    s[..., 3] = np.clip((s[..., 3].astype(int)-26)*255//229, 0, 255); ys, xs = np.where(s[..., 3] > 70)
    g = Image.fromarray(s).crop((max(xs.min()-3, 0), max(ys.min()-3, 0), xs.max()+4, ys.max()+4))
    m = C*.96-2; ar = (np.asarray(g)[..., 3] > 128).sum(); t = min(m/max(g.size), m*fill/ar**.5)
    g = g.resize((round(g.width*t), round(g.height*t)), Image.LANCZOS)
    o = Image.new('RGBA', (C, C)); o.alpha_composite(g, ((C-g.width)//2, (C-g.height)//2)); return o
at = Image.open(SRC).convert('RGBA'); old = [at.crop((i*C, 0, i*C+C, C)) for i in range(6)]
row = [old[0], cell('own2.png', 2, 1, .92, 80), old[5], old[4], baked(cell('pieces.png', 1, 0)), Image.new('RGBA', (C, C))]
for i, c in enumerate(row): at.paste(c, (i*C, 0))
at.save(OUT, quality=90, method=6)
