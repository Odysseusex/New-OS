# The gift is a SLICE of «Фрамбини», the photograph shows a whole cake: until there is a photograph of a slice, the drawn one stands in its place.
# usage: python3 slice.py <own2.png> <folder of photos>
import sys
import numpy as np
from PIL import Image, ImageFilter
im = Image.open(sys.argv[1]).convert('RGBA'); W, H = im.size
a = np.asarray(im.crop((0, 0, W//3, H*4//9))).copy(); a[..., 3] = np.clip((a[..., 3].astype(int)-26)*255//229, 0, 255)
g = Image.fromarray(a); g = g.crop(g.getchannel('A').point(lambda v: 255*(v > 60)).getbbox())
N = 720; y, x = np.mgrid[0:N, 0:N]/N; d = np.clip(np.hypot(x-.38, y-.3)/.95, 0, 1)[..., None]
bg = Image.fromarray(((1-d)*np.array([255, 243, 225])+d*np.array([240, 210, 174])).astype('uint8')).convert('RGBA')
t = 500/max(g.size); g = g.resize((round(g.width*t), round(g.height*t)), Image.LANCZOS); px, py = (N-g.width)//2, (N-g.height)//2+6
sh = Image.new('RGBA', (N, N)); sh.paste((120, 62, 20, 170), (px+14, py+22), g.getchannel('A'))
bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(16))); bg.alpha_composite(g, (px, py)); bg = bg.convert('RGB')
bg.save(sys.argv[2]+'/frambini-slice.webp', quality=88, method=6); bg.resize((240, 240), Image.LANCZOS).save(sys.argv[2]+'/frambini-slice-s.webp', quality=86, method=6)
