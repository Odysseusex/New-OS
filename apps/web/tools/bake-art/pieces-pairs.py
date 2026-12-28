# How far apart two pieces of «Три в ряд» look on the board at phone size (Lab, 7×7 cells). Reads the atlas itself.
import numpy as np, random, itertools
from PIL import Image
from skimage.color import rgb2lab
C=200;A=Image.open('/home/user/New-OS/apps/web/public/site/app/igra/m3/atlas.webp').convert('RGBA')
S=dict(strawberry=0,vatrushka=1,cloud=2,norwegian=3,croissant=4,pistachio=5,oreshek=18,tiramisu=19,banana=20,roll=21,honey=22,cinnabon=23,mango=24)
P={k:A.crop((i%6*C,i//6*C,i%6*C+C,i//6*C+C)) for k,i in S.items()}
def v(p,n=7):
    b=Image.new('RGBA',(C,C),(103,60,80,255));b.alpha_composite(p);return rgb2lab(np.asarray(b.convert('RGB').resize((n,n),Image.BOX))/255)
V={k:v(p) for k,p in P.items()};N=list(S)
d=lambda a,b:np.sqrt(((V[a]-V[b])**2).sum(-1)).mean()
if __name__=='__main__':
    print(' '*11+' '.join(k[:5].rjust(5) for k in N))
    for a in N: print(a.ljust(11)+' '.join(f'{d(a,b):5.0f}' for b in N))
    r=[(min(d(a,b) for a,b in itertools.combinations(s,2)),s) for s in itertools.combinations(N,5)]
    r.sort(reverse=True)
    for m,s in r[:14]: print(round(m,1),s)
