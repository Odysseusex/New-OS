"""The world's islands (Higgsfield gpt_image_2_6, transparent, 1 credit each; style reference = the yurt, job 9c1f62e9): <kind><n>.png -> webp.
    python3 -I isles.py <folder with the pngs> <out folder>
kind and n as in world.py: d = day, s = Nauryz, n = night, w = winter (the last three are EDITS of the day picture).
Clouds: one picture with three of them (clouds.png), card back: back.png -> ../goods/card-back.webp."""
import sys, os, glob
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
for f in sorted(glob.glob(f"{src}/[dsnw][0-9]*.png")):
    to = f"{out}/{os.path.basename(f)[:-4]}.webp"
    if os.path.exists(to): continue
    a = np.array(Image.open(f).convert("RGBA")).astype(float)
    al = a[..., 3] / 255
    a[..., 3] = np.clip((al - 0.12) / 0.8, 0, 1) * 255  # a breath of glow round the edge goes, the edge itself stays soft
    im = Image.fromarray(a.astype("uint8"))
    im.resize((640, 640), Image.LANCZOS).save(to, quality=80, method=6)
if os.path.exists(f"{src}/clouds.png"):
    a = Image.open(f"{src}/clouds.png").convert("RGBA"); al = np.array(a)[..., 3] > 30; rows = np.where(al.any(1))[0]; cut = np.split(rows, np.where(np.diff(rows) > 12)[0] + 1)
    for i, r in enumerate([cut[2], cut[1]]):
        x = np.where(al[r[0]:r[-1]].any(0))[0]; c = a.crop((x[0], r[0], x[-1] + 1, r[-1] + 1)); c.thumbnail((640, 640)); c.save(f"{out}/cloud{i + 1}.webp", quality=80, method=6)
if os.path.exists(f"{src}/back.png"): Image.open(f"{src}/back.png").convert("RGB").resize((720, 720), Image.LANCZOS).save(f"{out}/../goods/card-back.webp", quality=82, method=6)
