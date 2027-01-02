# Looks at packed pictures on our grass: python3 board.py <out.jpg> <name>[:flip] ... [--zoom 1] [--night] [--cols 4] [--roof 2fa39a]
# Left to right, back to front. --zoom 1 = the packed pixels; the opening view of a phone is about .53. --night lights the glow masks.
import sys, argparse
from kit import *
from PIL import ImageDraw

def ground(W, H, k):
    f = index().get("g-grass"); p = os.path.join(OUT, f["file"]) if f else None
    if p and os.path.exists(p):
        t = Image.open(p).convert("RGB"); t = t.resize((max(1, int(t.width * k)),) * 2, Image.LANCZOS); im = Image.new("RGBA", (W, H)); [im.paste(t, (x, y)) for x in range(0, W, t.width) for y in range(0, H, t.height)]; return im
    return Image.new("RGBA", (W, H), (126, 191, 66, 255))

def sprite(name, e=None, key="file"):
    e = e or index()[name]; im = Image.open(os.path.join(OUT, e[key])).convert("RGBA"); x, y = e.get("x", 0), e.get("y", 0); return im.crop((x, y, x + e["w"], y + e["h"]))

def tint(im, hexa):
    a = np.asarray(im).astype(np.float32).copy(); c = [int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)]; a[..., :3] = np.clip(a[..., :3] * np.array(c) * 1.3, 0, 255); return image(a)

PARTS = {"b-mill": ("b-mill-sails", "hub", 24), **{f"s-cloth{k}": (f"s-bow{k}", "bow", 0) for k in ("", "-2", "-3", "-4")}}

def whole(name):
    """The picture with the parts that code puts on it: sails at the hub, the bow on the present. -> picture, shift of the anchor"""
    d = index(); e = d[name]; im = sprite(name, e)
    if name not in PARTS or PARTS[name][0] not in d: return im, (0, 0)
    part, at, turn = PARTS[name]; p = d[part]; t = np.radians(turn); R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]); a, b, c, f = p.get("skew", [1, 0, 0, 1]); A = np.array([[a, c], [b, f]]) @ R * e["density"] / p["density"]
    m = 90; big = Image.new("RGBA", (im.width + 2 * m, im.height + 2 * m)); big.paste(im, (m, m)); q = np.array(e["at"][at]) + m; N = np.column_stack([A, q - A @ np.array([p["ax"], p["ay"]])])
    big.alpha_composite(image(warp(np.asarray(sprite(part, p)).astype(np.float32), N, big.size))); return big, (m, m)

def board(out, names, zoom=1., night=False, cols=4, roofs=None, gap=1):
    d = index(); row = [names[i:i + cols] for i in range(0, len(names), cols)]; items = []; y = 0; W = 0
    for r in row:
        x = 60; es = [d[n.split(":flip")[0]] for n in r]; up = max(e["ay"] / (e["density"] / 2) for e in es); y += up + 40
        for n, e in zip(r, es):
            s = e["size"] * PX; wide = max(s, e["w"] / (e["density"] / 2)); items.append((x + wide / 2, y, n, e)); x += wide + 44 * gap
        W = max(W, x); y += 10
    H = int(y + 50); W = int(W + 20); im = ground(W, H, 1)
    for cx, by, n, e in items:
        f = n.endswith(":flip"); n = n.split(":flip")[0]; k = 2 / e["density"]; pic, (mx, my) = whole(n); L = [pic]
        if roofs and e.get("roof"): L.append(tint(sprite(n, e, "roof"), roofs))
        for q, s in enumerate(L):
            s = s.resize((round(s.width * k), round(s.height * k)), Image.LANCZOS) if k != 1 else s; own = q == 0; ax = (e["ax"] + (mx if own else 0)) * k; ay = (e["ay"] + (my if own else 0)) * k
            if f: s = s.transpose(Image.FLIP_LEFT_RIGHT); ax = s.width - ax
            im.alpha_composite(s, (max(0, int(round(cx - ax))), max(0, int(round(by - ay)))))
    if night:
        a = np.asarray(im).astype(np.float32); a[..., :3] *= np.array([.62, .55, .78]); im = image(a)
        for cx, by, n, e in items:
            n0 = n.split(":flip")[0]
            if e.get("glow"):
                g = np.asarray(sprite(n0, e, "glow")).astype(np.float32).copy(); g[..., :3] = np.array([255, 196, 92]); s = image(g); ax = e["ax"]
                if n.endswith(":flip"): s = s.transpose(Image.FLIP_LEFT_RIGHT); ax = s.width - ax
                im.alpha_composite(s, (max(0, int(round(cx - ax))), max(0, int(round(by - e["ay"])))))
    if zoom != 1: im = im.resize((round(W * zoom), round(H * zoom)), Image.LANCZOS)
    im.convert("RGB").save(out, quality=92); print(out, im.size)

if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("out"); p.add_argument("names", nargs="+"); p.add_argument("--zoom", type=float, default=1); p.add_argument("--night", action="store_true"); p.add_argument("--cols", type=int, default=4); p.add_argument("--roof")
    o = p.parse_args(); board(o.out, o.names, o.zoom, o.night, o.cols, o.roof)
