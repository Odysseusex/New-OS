# «Три в ряд» without «Облако» (owner, 02.01.2027: «смотрится уродливо»): a puff pastry with cream takes its cell of the atlas (2), a chocolate
# muffin gets a new one (25). Cut from one drawn sheet, job 290561ea-630f-4730-a6d8-203f7e6b9687 (top left, bottom left).
# Run from apps/web: python3 tools/bake-art/pieces-puff.py <sheet.png>
import sys
import numpy as np
from PIL import Image
C, F = 200, 'public/site/app/igra/m3/atlas.webp'
sheet, atlas = Image.open(sys.argv[1]).convert('RGBA'), Image.open(F).convert('RGBA')
def piece(x, y, warm=0.0, lift=1.0):
    p = sheet.crop((x, y, x + 512, y + 512))
    a = np.asarray(p).astype(float)
    if warm:  # pure white stands out of the warm set: vanilla, only where the picture is white
        hi, lo = a[..., :3].max(-1), a[..., :3].min(-1)
        m = np.clip(1 - (hi - lo) / 60, 0, 1)[..., None] * np.clip((hi - 120) / 60, 0, 1)[..., None]
        a[..., :3] = a[..., :3] * (1 - m) + 255 * (a[..., :3] / 255) ** 0.5 * m  # its shade was grey at 44 px
        a[..., :3] *= 1 - m * warm * np.array([0, 0.03, 0.14])
    a[..., :3] *= lift
    p = Image.fromarray(a.clip(0, 255).round().astype('uint8')); p = p.crop(p.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox())
    p.thumbnail((192, 190), Image.LANCZOS)
    o = Image.new('RGBA', (C, C)); o.paste(p, ((C - p.width) // 2, (C - p.height) // 2)); return o
for cell, p in {2: piece(0, 0, warm=1), 25: piece(0, 512, lift=1.08)}.items():
    atlas.paste(p, (cell % 6 * C, cell // 6 * C))
atlas.save(F, quality=90, method=6)
