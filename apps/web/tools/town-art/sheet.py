# Cuts a sheet of separate things: python3 sheet.py <raw sheet> <columns>x<rows> <name> <name> ... ("-" skips a cell)
# Every thing is taken WHOLE, also where it reaches over its cell. Writes raw/<name>.png, each on the cell's own square, so frames stay aligned.
import sys
from kit import *

def cut(sheet, cols, rows, join=14):
    a = load(sheet); h, w = a.shape[:2]; on = a[..., 3] > 0
    lab, n = nd.label(nd.binary_dilation(on, iterations=join // 2)); lab = lab * on
    cells = {}
    for i, c in enumerate(nd.center_of_mass(on, lab, range(1, n + 1)), 1):
        cells.setdefault((min(rows - 1, int(c[0] / h * rows)), min(cols - 1, int(c[1] / w * cols))), []).append(i)
    out = {}
    for (r, c), ids in cells.items():
        m = np.isin(lab, ids); b = a * m[..., None]; ch, cw = h // rows, w // cols; pad = 60
        big = np.zeros((h + 2 * pad, w + 2 * pad, 4), np.float32); big[pad:-pad, pad:-pad] = b
        out[r * cols + c] = big[r * ch:r * ch + ch + 2 * pad, c * cw:c * cw + cw + 2 * pad]
    return out

if __name__ == "__main__":
    s, grid, names = sys.argv[1], sys.argv[2], sys.argv[3:]; cols, rows = map(int, grid.split("x")); got = cut(s, cols, rows)
    if len(got) != cols * rows: print("LOOK: things found in", len(got), "of", cols * rows, "cells")
    for k, n in enumerate(names):
        if n == "-": continue
        if k not in got: print("nothing in the cell of", n); continue
        image(got[k]).save(os.path.join(RAW, n + ".png")); print(n, image(got[k]).getbbox())
