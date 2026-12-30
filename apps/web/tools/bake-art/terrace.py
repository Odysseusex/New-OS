"""The summer terrace, step by step: three aligned pictures (Higgsfield gpt_image_2_6, style reference = room8:
neglected 676910e1-a32a-4c35-9293-e8efa5825c83, repaired and empty dc743d25-71d1-45ad-aa48-a32054713a9a, finished
6b67c03a-7d2b-4894-9f59-87fc5d30e47e) are enlarged by Real-ESRGAN and laid over one another region by region.
    python3 -I terrace.py <folder with ter-old|ter-mid|ter .png and gen4.pth> <out folder>
"""
import sys, os
import numpy as np, cv2, torch
from torch import nn
src, out = sys.argv[1], sys.argv[2]
W, H = 1000, 1506

class Net(nn.Module):  # SRVGGNetCompact, realesr-general-x4v3
    def __init__(s):
        super().__init__()
        s.body = nn.ModuleList([nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)])
        for _ in range(32): s.body += [nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64)]
        s.body.append(nn.Conv2d(64, 48, 3, 1, 1)); s.up = nn.PixelShuffle(4)
    def forward(s, x):
        y = x
        for m in s.body: y = m(y)
        return s.up(y) + nn.functional.interpolate(x, scale_factor=4, mode='nearest')

def big(name):
    p = f'{src}/{name}-big.png'
    if not os.path.exists(p):
        net = Net(); net.load_state_dict(torch.load(f'{src}/gen4.pth', map_location='cpu', weights_only=True)['params']); net.eval()
        a = cv2.imread(f'{src}/{name}.png')[..., :3]
        t = torch.from_numpy(a[..., ::-1].copy()).permute(2, 0, 1)[None].float() / 255
        with torch.no_grad(): y = torch.cat([net(t[:, :, max(0, i - 16):i + 272])[:, :, (16 if i else 0) * 4:][:, :, :1024] for i in range(0, 1024, 256)], 2)
        y = (y[0].clamp(0, 1).permute(1, 2, 0).numpy() * 255).round().astype('uint8')[..., ::-1]
        s = H / 1024; w = round(688 * s); y = cv2.resize(y, (w, H), interpolation=cv2.INTER_AREA)
        cv2.imwrite(p, y[:, (w - W) // 2:(w - W) // 2 + W])
    return cv2.imread(p).astype(np.float32)

K = H / 1024; X0 = (round(688 * K) - W) // 2
def mask(*polys, blur=2.5):
    m = np.zeros((H, W), np.uint8)
    for p in polys: cv2.fillPoly(m, [np.int32([[x * K - X0, y * K] for x, y in p])], 255)
    return cv2.GaussianBlur(m, (0, 0), blur).astype(np.float32)[..., None] / 255
old, mid, new = big('ter-old'), big('ter-mid'), big('ter')
floor = [(-9, 612), (48, 598), (128, 577), (190, 546), (640, 546), (700, 562), (700, 1040), (-9, 1040)]
wall = [(-9, 20), (186, 176), (190, 440), (188, 547), (128, 577), (48, 600), (-9, 614)]
awning = [(20, 100), (100, 150), (200, 235), (197, 268), (160, 262), (20, 215)]
sign = [(180, 190), (258, 196), (258, 226), (272, 250), (268, 280), (250, 296), (222, 296), (200, 276), (196, 240), (180, 232)]
rail = [(186, 432), (700, 432), (700, 566), (640, 549), (186, 549)]
table = [(20, 480), (60, 480), (108, 500), (108, 400), (40, 392), (60, 345), (150, 300), (170, 300), (275, 350), (276, 392), (264, 396), (264, 410), (172, 410), (172, 484), (190, 520), (224, 520), (228, 480), (292, 480), (292, 560), (276, 640), (200, 660), (90, 660), (18, 640)]
pot = [(172, 410), (264, 410), (264, 480), (228, 482), (224, 522), (188, 522), (172, 484)]
boxes = [(284, 452), (372, 452), (372, 478), (440, 462), (545, 462), (545, 566), (284, 566)]
fountain = [(540, 446), (584, 446), (598, 408), (690, 408), (690, 604), (540, 604)]
cart = [(455, 306), (590, 306), (590, 441), (455, 441)]
steps = [(None, None), (mid, mask(floor)), (mid, mask(rail)), (mid, mask(wall, awning, sign)), (mid, np.ones((H, W, 1), np.float32)),
         (new, mask(table, blur=4)), (new, mask(pot, boxes, blur=4)), (new, mask(fountain, blur=5)), (new, np.ones((H, W, 1), np.float32))]
pic = old
for i, (top, m) in enumerate(steps):
    if top is not None: pic = pic * (1 - m) + top * m
    cv2.imwrite(f'{out}/room{9 + i}.webp', pic.round().clip(0, 255).astype('uint8'), [cv2.IMWRITE_WEBP_QUALITY, 78])
