"""The world of the game: pictures of every place (Higgsfield gpt_image_2_6, 1 credit each, style reference = room8 / room17),
enlarged by Real-ESRGAN (gen4.pth = realesr-general-x4v3, as in terrace.py) and saved as webp.
    python3 -I world.py <folder with <kind><n>.png and gen4.pth> <out folder> [part/parts]
kind: d = the finished place by day, o = the same just opened, n = night, w = winter, s = Nauryz. All are EDITS of the d picture, so
they lie over one another exactly and the game opens one over the other region by region (m3/places.ts) — a new place is two
pictures and one line there. n: 1 Aqtobe (the owner's own city), 2 yurt, 3 Astana, 4 Almaty, 5 Burabay, 6 Aqtau, 7 Silk Road, 8 Istanbul,
9 Paris, 10 Venice, 11 Alps, 12 Japan, 13 New York, 14 the North, 15 island, 16 airship, 17 Moon, 18 palace, 19 first bakery, 20 terrace.
Jobs of the d pictures: 1 bd8057bd 2 f709ff89 3 edc4dae5 4 1c068468 5 c4314359 6 3a1f1f45 7 c35b1f21 8 9ac6d3f7 9 79dee4cd 10 9b37d3c3
11 405a3319 12 28471f39 13 19b1caab 14 54e4f75a 15 021780d3 16 d99a778f 17 5e2cb1c7 18 d4a13548 (01.01.2027), 19 e1b9dc60 20 6b67c03a (= m3/room8, room17).
Jobs of the o pictures (the third version: the finished place without its counter, tables, flowers, in the SAME light, the oven burning — the first was a
grey ruin, the second bright and bare, and the owner liked neither): 1 b1660b4f 2 a07e5526 3 212eed2e 4 5c8dda78 5 9e8b1ac2 6 5501f4ff 7 16b9f422 8 a51afd75
9 494a90c7 10 bb1f834f 11 190acbec 12 4467fb16 13 65a1d751 14 c319f75d 15 191dc2f6 16 a6c00da1 17 2b533a3c 18 7fb51969 19 30311475 20 a8185f86.
Jobs of the m pictures for steps.py (everything but the counter): 2 fb9d2e70 3 da0a713a 7 2ef74356 8 5a197fab 10 06d12dcc 12 ed2da901 15 5772f2b2;
9 e50059bf (the counter without its cakes).
"""
import sys, os, glob
import numpy as np, cv2, torch
from torch import nn
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
part, parts = map(int, (sys.argv[3] if len(sys.argv) > 3 else "0/1").split("/"))
torch.set_num_threads(1)
W, H = 1000, 1506

class Net(nn.Module):
    def __init__(s):
        super().__init__()
        s.body = nn.ModuleList([nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)])
        for _ in range(32): s.body += [nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64)]
        s.body.append(nn.Conv2d(64, 48, 3, 1, 1)); s.up = nn.PixelShuffle(4)
    def forward(s, x):
        y = x
        for m in s.body: y = m(y)
        return s.up(y) + nn.functional.interpolate(x, scale_factor=4, mode="nearest")
net = Net(); net.load_state_dict(torch.load(f"{src}/gen4.pth", map_location="cpu", weights_only=True)["params"]); net.eval()
os.makedirs(out, exist_ok=True)
files = sorted(f for f in glob.glob(f"{src}/[donws][0-9]*.png"))
for f in files[part::parts]:
    name = os.path.basename(f)[:-4]; to = f"{out}/{name}.webp"
    if os.path.exists(to): continue
    a = cv2.imread(f)[..., :3]
    t = torch.from_numpy(a[..., ::-1].copy()).permute(2, 0, 1)[None].float() / 255
    with torch.no_grad(): y = torch.cat([net(t[:, :, max(0, i - 16):i + 144])[:, :, (16 if i else 0) * 4:][:, :, :512] for i in range(0, 1024, 128)], 2)
    y = (y[0].clamp(0, 1).permute(1, 2, 0).numpy() * 255).round().astype("uint8")
    w = round(a.shape[1] * H / a.shape[0]); y = cv2.resize(y, (w, H), interpolation=cv2.INTER_AREA)[:, (w - W) // 2:(w - W) // 2 + W]
    im = Image.fromarray(y); im.save(to, quality=76, method=6)
    if name[0] != "o": im.crop((0, 60, W, 1000)).resize((420, 395), Image.LANCZOS).save(f"{out}/{name}-s.webp", quality=74, method=6)
    print(name, flush=True)
