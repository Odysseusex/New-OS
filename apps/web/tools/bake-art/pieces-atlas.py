import numpy as np, cv2, random, sys
from PIL import Image, ImageFilter, ImageDraw
D='/tmp/claude-0/s/114896773204/scratchpad/';C=200
at=Image.open(D+'atlas5.webp').convert('RGBA');dr=dict(zip(['straw','vat','cloud','fram','cro'],[at.crop((i*C,0,i*C+C,C)) for i in range(5)]))
def fit(g,fill=.88):
    g=g.crop(g.getchannel('A').point(lambda v:255*(v>60)).getbbox());m=C*.96-2;ar=(np.asarray(g)[...,3]>128).sum();t=min(m/max(g.size),m*fill/ar**.5);g=g.resize((round(g.width*t),round(g.height*t)),Image.LANCZOS)
    o=Image.new('RGBA',(C,C));o.alpha_composite(g,((C-g.width)//2,(C-g.height)//2));return o
def paint(n,sat=1.18,lift=1.1,fill=.9):
    # a photograph made to sit beside drawn pieces: fine grain smoothed away, colour and light raised, a soft lit edge
    a=np.asarray(Image.open(D+f'cut/{n}.png').convert('RGBA')).copy();rgb=a[...,:3]
    for _ in range(3): rgb=cv2.bilateralFilter(rgb,9,38,7)
    h=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV).astype(float);h[...,1]=np.clip(h[...,1]*sat,0,255);h[...,2]=np.clip(255*(h[...,2]/255)**(1/lift)*1.06,0,255)
    a[...,:3]=cv2.cvtColor(h.astype('uint8'),cv2.COLOR_HSV2RGB);return fit(Image.fromarray(a),fill)
def warm(g):
    a=np.asarray(g).astype(float);mx=a[...,:3].max(-1);mn=a[...,:3].min(-1);w=np.clip((mx-120)/60,0,1)*np.clip(1-(mx-mn)/90,0,1)
    l=a[...,:3].mean(-1);x=[90,170,215,240,255];cr=np.stack([np.interp(l,x,c) for c in ([190,232,250,255,255],[140,196,228,243,252],[104,150,190,218,240])],-1)
    a[...,:3]=a[...,:3]*(1-w[...,None])+cr*w[...,None];return Image.fromarray(a.clip(0,255).astype('uint8'))
def nut():
    # the heart: only its big shapes are kept, light pushed up — grain is noise at 44 px
    a=np.asarray(Image.open(D+'cut/oreh.png').convert('RGBA')).copy();rgb=cv2.pyrMeanShiftFiltering(a[...,:3].copy(),9,26)
    rgb=cv2.bilateralFilter(rgb,11,45,9).astype(float);l=rgb@[.3,.59,.11];L=(l-np.percentile(l[a[...,3]>200],3))/(np.percentile(l[a[...,3]>200],98)-np.percentile(l[a[...,3]>200],3));L=L.clip(0,1)
    x=[0,.3,.6,.85,1];r=np.stack([np.interp(L,x,c) for c in ([110,190,240,255,255],[44,96,154,214,244],[14,28,60,136,206])],-1)
    a[...,:3]=(rgb*.45*np.array([1.12,1.06,.9])+r*.6).clip(0,255);return fit(Image.fromarray(a),.9)
_p=Image.open(D+'gen3/pieces.png').convert('RGBA');NOR=fit(_p.crop((0,0,_p.width//2,_p.height)));CRO=fit(_p.crop((_p.width//2,0,_p.width,_p.height)))
sets={'A':[dr['straw'],dr['vat'],warm(dr['cloud']),NOR,nut()],'B':[dr['straw'],dr['vat'],warm(dr['cloud']),NOR,paint('mak')],'C':[dr['straw'],dr['vat'],warm(dr['cloud']),NOR,CRO]}
if __name__=='__main__':
    s=62;O=Image.new('RGB',(3*(8*s+12),8*s),'white')
    for j,(k,ps) in enumerate(sets.items()):
        random.seed(5);b=Image.new('RGBA',(8*s,8*s),(94,53,72,255));d=ImageDraw.Draw(b)
        for r in range(8):
            for c in range(8):
                d.rounded_rectangle((c*s+1,r*s+1,c*s+s-1,r*s+s-1),9,fill=(103,60,80,255));b.alpha_composite(random.choice(ps).resize((58,58),Image.LANCZOS),(c*s+2,r*s+2))
        O.paste(b.convert('RGB'),(j*(8*s+12),0))
    O.save(D+'cut/boards.png')
    n=Image.new('RGBA',(C*6,C*4));old=Image.open(D+'atlas5.webp').convert('RGBA');n.paste(old,(0,0))
    for i,p in {0:dr['straw'],1:dr['vat'],2:warm(dr['cloud']),3:NOR,4:CRO,5:nut(),18:paint('mak')}.items():n.paste(p,((i%6)*C,i//6*C))
    n.save('/home/user/New-OS/apps/web/public/site/app/igra/m3/atlas.webp',quality=90,method=6)
