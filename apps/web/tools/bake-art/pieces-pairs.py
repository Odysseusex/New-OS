# «Три в ряд»: checks every set of goods in m3/levels.ts — never two of one colour or of one shape on a board, and the two most
# alike must differ by 23.5+ at phone size (mean Lab distance over 7×7 cells of the piece on the board's ground).
# Run from apps/web: python3 tools/bake-art/pieces-pairs.py
import itertools, os, re, sys
import numpy as np
from PIL import Image
from skimage.color import rgb2lab
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..');M=W+'/src/app/app/igra/m3/';C=200
A=Image.open(W+'/public/site/app/igra/m3/atlas.webp').convert('RGBA')
at=dict((k,int(i)) for k,i in re.findall(r'(\w+): (\d+)',re.search(r'SPRITE[^{]*\{(.*?)\}',open(M+'view.ts').read()).group(1)))
src=open(M+'levels.ts').read()
sets=[re.findall(r'"(\w+)"',l) for l in re.findall(r'^  (\["\w+".*\]),$',src,re.M)]
SAME={'red':'strawberry roll','green':'pistachio cinnabon','golden':'vatrushka croissant oreshek cheesecake napoleon','pale':'puff norwegian','chocolate':'tiramisu banana muffin','wedge':'norwegian banana cheesecake','cube':'pistachio tiramisu napoleon','round bun':'vatrushka oreshek cinnabon','spiral':'roll cinnabon'}
def v(k):
    i=at[k];b=Image.new('RGBA',(C,C),(103,60,80,255));b.alpha_composite(A.crop((i%6*C,i//6*C,i%6*C+C,i//6*C+C)));return rgb2lab(np.asarray(b.convert('RGB').resize((7,7),Image.BOX))/255)
bad=0
for s in sets:
    V={k:v(k) for k in s};m,p=min((float(np.sqrt(((V[a]-V[b])**2).sum(-1)).mean()),(a,b)) for a,b in itertools.combinations(s,2))
    twin=[n for n,g in SAME.items() if len(set(g.split())&set(s))>1];ok=m>=23.5 and not twin;bad+=not ok
    print('ok ' if ok else 'BAD',round(m,1),'-'.join(p),s,twin or '')
print(len(sets),'sets,',len({k for s in sets for k in s}),'goods');sys.exit(bad)
