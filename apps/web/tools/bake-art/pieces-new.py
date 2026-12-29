# The six pieces of 28.12.2026 cut from two drawn 2×2 sheets into the atlas rows 4–5 (reads scratch files: a recipe, not to run as is).
import numpy as np
from PIL import Image
D='/tmp/claude-0/s/114896773204/scratchpad/';C=200
def fit(g,fill=.88):
    a=np.asarray(g).copy()
    # soft glow round a piece is dropped: only what is nearly opaque stays
    al=a[...,3].astype(float);a[...,3]=np.clip((al-110)/(235-110)*255,0,255).astype('uint8');g=Image.fromarray(a)
    from scipy.ndimage import label
    m=np.asarray(g)[...,3]>90;l,n=label(m);k=np.bincount(l.ravel());k[0]=0;keep=l==k.argmax()
    from scipy.ndimage import binary_dilation
    a=np.asarray(g).copy();a[...,3]=np.where(binary_dilation(keep,iterations=2),a[...,3],0);g=Image.fromarray(a)
    g=g.crop(g.getchannel('A').point(lambda v:255*(v>60)).getbbox());m=C*.96-2;ar=(np.asarray(g)[...,3]>128).sum();t=min(m/max(g.size),m*fill/ar**.5);g=g.resize((round(g.width*t),round(g.height*t)),Image.LANCZOS)
    o=Image.new('RGBA',(C,C));o.alpha_composite(g,((C-g.width)//2,(C-g.height)//2));return o
def q(f):
    p=Image.open(f).convert('RGBA');h=p.width//2;return [fit(p.crop((x*h,y*h,x*h+h,y*h+h))) for y in(0,1) for x in(0,1)]
roll,honey,cinn,mango=q(D+'h/pieces5.png');_,tira,ban,_=q(D+'gen3/pieces4.png')
def lift(g):
    # the pistachio glaze: greener and lighter, or it goes olive on the board
    import cv2
    a=np.asarray(g).copy();h=cv2.cvtColor(a[...,:3],cv2.COLOR_RGB2HSV).astype(float)
    w=np.clip((h[...,0]-27)/6,0,1)*np.clip((h[...,1]-90)/50,0,1)
    h[...,0]+=w*4;h[...,1]=np.clip(h[...,1]*(1+.04*w),0,255);h[...,2]=np.clip(h[...,2]*(1+w*.2)+w*6,0,255)
    a[...,:3]=cv2.cvtColor(h.astype('uint8'),cv2.COLOR_HSV2RGB);return Image.fromarray(a)
cinn=lift(cinn)
NEW={19:tira,20:ban,21:roll,22:honey,23:cinn,24:mango}
if __name__=='__main__':
    P='/home/user/New-OS/apps/web/public/site/app/igra/m3/atlas.webp'
    import subprocess,io
    old=Image.open(io.BytesIO(subprocess.check_output(['git','-C','/home/user/New-OS','show','HEAD:apps/web/public/site/app/igra/m3/atlas.webp']))).convert('RGBA')
    n=Image.new('RGBA',(C*6,C*5));n.paste(old,(0,0))
    for i,p in NEW.items(): n.paste(p,(i%6*C,i//6*C))
    n.save(P,quality=90,method=6);n.save(D+'h/atlas.png')
    b=Image.new('RGBA',(C*6,C*2),(94,53,72,255));b.alpha_composite(n.crop((0,600,1200,1000)));b.convert('RGB').save(D+'h/new.png')
