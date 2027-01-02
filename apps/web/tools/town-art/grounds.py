# Grades the ordered ground textures (raw/g0-<name>.png, seamless as ordered) to one palette -> raw/g-<name>.png, 512 x 512, and packs them as town/g-<name>.<hash>.webp (art.json: g-*).
# ground.py takes raw/g-<name>.png when TOWN_RAW points at art/raw.
from kit import *

#        mean wanted        contrast, saturation of the grain
LOOK = {"grass": ((124, 190, 50), .62, .8), "earth": ((222, 184, 130), .62, .8), "sand": ((243, 217, 156), .7, .8), "water": ((45, 166, 222), .72, .9), "tile": (None, 1, 1), "stone": (None, 1, 1)}
WARM = [(222, 205, 180), (214, 192, 172), (226, 210, 186), (205, 190, 176), (219, 198, 170), (210, 186, 168), (230, 216, 196), (212, 198, 184)]

def sew(a, n=6):
    "the last trace of the joint: both edges meet halfway"
    for ax in (0, 1):
        b = np.moveaxis(a, ax, 0); d = b[0] - b[-1]
        for k in range(n): w = .5 * (1 - k / n); b[k] -= d * w; b[-1 - k] += d * w
    return a

def stone(a):
    """8 x 8 stones, odd rows shifted by half: every stone gets a tone of its own, no stripes of one colour."""
    r = np.random.default_rng(5); N = a.shape[0]; c = N / 8; o = a.copy(); yy, xx = np.mgrid[:N, :N]; row = np.minimum(7, (yy / c).astype(int)); col = (((xx + (row % 2) * c / 2) / c).astype(int)) % 8
    green = (a[..., 1] > a[..., 0] * .985) | (a.sum(-1) < 330); last = None
    for i in range(8):
        for j in range(8):
            m = (row == i) & (col == j); q = m & ~green; k = r.integers(len(WARM))
            while k == last: k = r.integers(len(WARM))
            last = k; mean = a[q].mean(0); o[m] = a[m] * (np.array(WARM[k]) / mean * (1 - green[m][:, None] * .35))
    return np.clip(o, 0, 255)

def chalk():
    "raw/o-hill.png -> raw/o-hill-white.png: the rock of the White Hill is really white"
    a = load("o-hill"); h, s, v = hsv(a); w = np.clip((.34 - s) / .16, 0, 1) * np.clip((v - .45) / .2, 0, 1); w = nd.gaussian_filter(w, 1.2)[..., None] * .85
    t = np.clip((a[..., :3].mean(-1, keepdims=True) - 95) / 110, 0, 1); a[..., :3] = a[..., :3] * (1 - w) + (np.array([196, 196, 222.]) * (1 - t) + np.array([255, 252, 244.]) * t) * w
    image(a).save(os.path.join(RAW, "o-hill-white.png"))

if __name__ == "__main__":
    chalk()
    for n, (want, con, sat) in LOOK.items():
        a = np.asarray(Image.open(raw("g0-" + n)).convert("RGB")).astype(np.float32).copy(); a = sew(a)
        if n == "stone": a = stone(a)
        if want:
            m = a.mean((0, 1)); d = (a - m) * con; g = d.mean(-1, keepdims=True); a = np.array(want) + g + (d - g) * sat
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS); im.save(os.path.join(RAW, f"g-{n}.png"))
        with lock():
            f, k = write("g-" + n, im, 84); merge({"g-" + n: dict(file=f, w=512, h=512, ax=0, ay=0, size=1, density=DENSITY)})
        print(n, np.asarray(im).mean((0, 1)).round(), f"{k // 1024} KB")
