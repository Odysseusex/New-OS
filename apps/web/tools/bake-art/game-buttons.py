"""The two games on the home screen: a little tower cut from layers.webp, a heap of goods from atlas.webp (6 x 5 cells).
    python3 -I game-buttons.py <public/site/app/igra/m3>"""
import sys
from PIL import Image
d = sys.argv[1]
S = 240
bars, atlas = Image.open(f'{d}/layers.webp').convert('RGBA'), Image.open(f'{d}/atlas.webp').convert('RGBA')
c = atlas.width // 6
cell = lambda i: atlas.crop(((i % 6) * c, (i // 6) * c, (i % 6 + 1) * c, (i // 6 + 1) * c))
names = sys.argv[2].split(',')
t = Image.new('RGBA', (S, S))
for i, (row, w, dx) in enumerate([(0, 190, 0), (6, 168, 5), (2, 146, -5), (1, 118, 3)]):
    h = 50
    bar = bars.crop((330 - round(w * 1.7), row * 144, 330 + round(w * 1.7), row * 144 + 144)).resize((w, h), Image.LANCZOS)
    t.alpha_composite(bar, ((S - w) // 2 + dx, S - 8 - (i + 1) * 45 - 5))
b = cell(int(names[0])).resize((64, 64), Image.LANCZOS)
t.alpha_composite(b, (S // 2 - 30, 0))
t.save(f'{d}/btn-tower.webp', quality=88)
m = Image.new('RGBA', (S, S))
for i, (n, x, y, z, r) in enumerate([(names[1], 0, 6, 128, 10), (names[2], 112, 0, 128, -10), (names[0], 52, 98, 140, 0)]):
    m.alpha_composite(cell(int(n)).resize((z, z), Image.LANCZOS).rotate(r, Image.BICUBIC), (x, y))
m.save(f'{d}/btn-match.webp', quality=88)
