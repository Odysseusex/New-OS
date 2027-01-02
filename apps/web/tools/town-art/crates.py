"""Cuts the two sheets of crates and sacks (jobs in town/art/jobs.tsv: r-crates, r-crates-2) into 192 x 192 pictures.
Every crate is the same width and stands on the same line, so they can be put side by side: crate 158 wide, bottom at y = 187.
  python3 crates.py <folder with the raw pictures> <public/site/app/igra/town>"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

raw, out = sys.argv[1], sys.argv[2]
S = 192
SHEETS = {
    "r-crates": [["flour", "rye", "bran"], ["milk", "butter", "cream"], ["curd", "egg", "berries"]],
    "r-crates-2": [["sugar", "nuts", "choc"], ["banana", "jar", "tile"], ["sun", "cloud", "basket"]],
}
# the crate itself inside its cell: left and right edge of the two planks, in pixels of the sheet
WIDTH = {"milk": 262, "butter": 262, "cream": 262, "curd": 250, "egg": 262, "berries": 262, "sugar": 238, "nuts": 244, "choc": 244, "banana": 240}


def parts(im):
    a = np.array(im.getchannel("A"))
    lab, n = nd.label(nd.binary_dilation(a > 90, iterations=3))
    for s in nd.find_objects(lab):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h > 90 and w > 90:
            yield s, lab == lab[s][h // 2, w // 2]


for sheet, names in SHEETS.items():
    im = Image.open(f"{raw}/{sheet}.png").convert("RGBA")
    px = np.array(im)
    px[px[..., 3] < 41] = 0
    found = {}
    for s, _ in parts(im):
        cy, cx = (s[0].start + s[0].stop) / 2, (s[1].start + s[1].stop) / 2
        name = names[int(cy // (im.height / 3))][int(cx // (im.width / 3))]
        found.setdefault(name, []).append(s)
    for name, ss in found.items():
        y0, y1 = min(s[0].start for s in ss), max(s[0].stop for s in ss)
        x0, x1 = min(s[1].start for s in ss), max(s[1].stop for s in ss)
        cut = px[y0:y1, x0:x1].copy()
        cut[..., :3] = np.where(cut[..., 3:] > 0, cut[..., :3], 0)
        ys, xs = np.nonzero(cut[..., 3] > 60)
        cut = cut[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        h, w = cut.shape[:2]
        if name in WIDTH:
            k = 158 / WIDTH[name]
            low = cut[int(h * 0.9):, :, 3] > 60
            cols = np.nonzero(low.any(0))[0]
            mid = (cols.min() + cols.max()) / 2
        else:
            k, mid = min(180 / w, 180 / h), w / 2
        pic = Image.fromarray(cut).convert("RGBa").resize((round(w * k), round(h * k)), Image.LANCZOS).convert("RGBA")
        c = Image.new("RGBA", (S, S))
        x = round(S / 2 - mid * k)
        x = max(0, min(S - pic.width, x))
        c.alpha_composite(pic, (x, max(0, 187 - pic.height)))
        c.save(f"{out}/crates/{name}.webp", quality=90, method=6, exact=False)
        print(name, pic.size, x, 187 - pic.height)
