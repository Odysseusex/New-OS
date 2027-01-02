"""Icons of the frame (home, «Строить»): two sheets of nine from art/jobs.tsv (f-icons-1, f-icons-2), one size each, into town/frame/.
   python3 frame_icons.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from sheet import cut
NAMES = {"f-icons-1": "mallet book house lamp-off lamp-on cases tulips road crate", "f-icons-2": "site land feast parcel brush door tile earth grass"}
D = os.path.join(OUT, "frame"); os.makedirs(D, exist_ok=True)
N = 168
for s, names in NAMES.items():
    got = cut(s, 3, 3)
    boxes = {n: image(got[k]).getbbox() for k, n in enumerate(names.split())}
    for k, n in enumerate(names.split()):
        im = image(got[k]); b = boxes[n]
        if n.startswith("lamp"):  # both lanterns lie in the same box, or the lamp would hop when it is lit
            o = boxes["lamp-off"]; cx, h = (b[0] + b[2]) / 2, o[3] - o[1]; b = (cx - h * .62, b[3] - h * 1.12, cx + h * .62, b[3] + h * .12)
        c = im.crop(tuple(map(int, b))); w, h = c.size; k2 = N * .96 / max(w, h)
        a = premul(np.asarray(c).astype(np.float32)); c2 = Image.fromarray(a.round().astype(np.uint8)).resize((round(w * k2), round(h * k2)), Image.LANCZOS)
        c2 = image(unmul(np.asarray(c2).astype(np.float32))); q = Image.new("RGBA", (N, N)); q.paste(c2, ((N - c2.width) // 2, (N - c2.height) // 2)); q.save(f"{D}/{n}.webp", quality=90, method=6)
        print(n, os.path.getsize(f"{D}/{n}.webp"))
