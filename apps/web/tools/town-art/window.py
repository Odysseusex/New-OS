"""The round window over the bakery: every good in three or four small pictures, from dough to ready (from the kitchen's own pictures), and the
   painted griffins of the frame (p-griffin-stand from art/raw).   python3 window.py"""
import os, sys
from PIL import Image
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/site/app/igra/town/")
STAGES = {
    "patyr": "patyr-disc patyr-pressed patyr-seeds patyr", "bun-crumb": "bun-crumb-raw bun-crumb-strewn bun-crumb", "baguette": "baguette-raw baguette-cut baguette", "borodinsky": "borodinsky-raw borodinsky",
    "village": "village-raw village-cut village", "vatrushka": "vatrushka-pressed vatrushka-curd vatrushka-filled vatrushka", "cr-nutella": "croissant-raw croissant croissant-nuts", "cr-pistachio": "croissant-raw croissant croissant-pist",
    "cr-banoffee": "croissant-raw croissant croissant-banoffee", "cloud": "cloud-base cloud", "norwegian": "norwegian-low norwegian-fill norwegian", "banana": "frambini-sponge banana-choc banana", "frambini": "frambini-sponge frambini-cream frambini-done",
    "meringue-roll": "meringue-roll-plain meringue-roll", "tiramisu": "tiramisu-cream tiramisu", "three-choc": "three-choc-white three-choc", "pistachio-dessert": "pistachio-dessert-bare pistachio-dessert", "san-sebastian": "san-sebastian-bare san-sebastian",
}
W, H = 180, 200
os.makedirs(K + "window", exist_ok=True)
for good, names in STAGES.items():
    for n, name in enumerate(names.split()):
        im = Image.open(f"{K}kitchen/{name}.webp").convert("RGBA"); h = round(im.height * W / im.width); im = im.resize((W, h), Image.LANCZOS)
        q = Image.new("RGBA", (W, H)); q.paste(im, (0, H - h)); q.save(f"{K}window/{good}-{n + 1}.webp", quality=86, method=6)
RAW = os.environ.get("ART_RAW")
if RAW:
    sheet = Image.open(os.path.join(RAW, "p-griffin-stand.png")).convert("RGBA")
    for a, b, name, h in [(0, 1, "griffin-basket", 230), (1, 0, "griffin-hi", 260), (0, 0, "griffin", 200)]:
        c = sheet.crop((a * 512, b * 512, a * 512 + 512, b * 512 + 512)); c = c.crop(c.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox())
        c.resize((round(c.width * h / c.height), h), Image.LANCZOS).save(f"{K}frame/{name}.webp", quality=86, method=6)
