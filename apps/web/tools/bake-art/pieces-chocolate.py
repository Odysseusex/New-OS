import numpy as np, cv2
from PIL import Image, ImageFilter
D='/tmp/claude-0/s/114896773204/scratchpad/'
im=Image.open(D+'m3/own2.png').convert('RGBA');W,H=im.size;a=np.asarray(im.crop((0,0,W//3,H*4//9))).astype(float).copy()
al=np.clip((a[...,3]-26)*255/229,0,255);rgb=a[...,:3];h,w=al.shape
hsv=cv2.cvtColor(rgb.astype('uint8'),cv2.COLOR_RGB2HSV);Hh,Ss,Vv=[hsv[...,i].astype(int) for i in range(3)]
yy,xx=np.mgrid[0:h,0:w]
# outline of the cake without berry and leaves: from the sheet's geometry
top=np.array([[107,345],[118,322],[285,132],[330,118],[575,172],[597,186],[605,212],[605,470],[590,486],[130,601],[108,596]],np.int32)
poly=np.zeros((h,w),'uint8');cv2.fillPoly(poly,[top],255);poly=cv2.GaussianBlur(poly,(0,0),5);poly=np.where(poly>127,255,0).astype('uint8');poly=cv2.GaussianBlur(poly,(5,5),0)
red=((Hh>165)|(Hh<4))&(Ss>120);green=(Hh>28)&(Hh<60)&(Ss>90)
ell=(((xx-385)/112)**2+((yy-130)/106)**2)<1
bad=(ell|green|((yy<235)&(xx>270)&red))
bad=cv2.dilate(bad.astype('uint8'),np.ones((13,13)))
base=cv2.inpaint(rgb.astype('uint8'),bad*255,9,cv2.INPAINT_TELEA).astype(float)
l=base@[.3,.59,.11]
hs=cv2.cvtColor(base.astype('uint8'),cv2.COLOR_RGB2HSV);bh,bs,bv=[hs[...,i].astype(int) for i in range(3)]
pink=((bh>165)|(bh<3))&(bs>150);white=(bs<95)&(bv>170);dark=(bv<125)&(yy>420)
def ramp(l,lo,hi,cols):
    t=np.clip((l-lo)/(hi-lo),0,1);x=np.linspace(0,1,len(cols));return np.stack([np.interp(t,x,[c[i] for c in cols]) for i in range(3)],-1)
glaze=~(pink|white|dark)
out=base.copy()
G=ramp(l,60,215,[(206,150,92),(250,218,166),(255,238,204),(255,250,236)])
P=ramp(l,40,130,[(112,52,22),(172,92,42),(204,124,64),(240,180,124)])
Wt=ramp(l,150,250,[(196,150,100),(246,220,178),(255,240,212)])
Dk=ramp(l,20,130,[(46,22,12),(84,44,24),(130,76,44)])
def soft(m):return cv2.GaussianBlur(m.astype('float32'),(0,0),1.2)[...,None]
for m,c in((glaze,G),(pink,P),(white,Wt),(dark,Dk)):out=out*(1-soft(m))+c*soft(m)
flat=cv2.GaussianBlur((bad>0).astype('float32'),(0,0),5)[...,None]*(yy<330)[...,None]
out=out*(1-flat)+np.array([252,230,190.])*flat
pk=np.clip((out[...,0]-out[...,1]-22)/40,0,1)*np.clip((out[...,2]-out[...,1]+34)/30,0,1)
out=out*(1-pk[...,None])+(np.stack([out[...,0]*.93,out[...,1]*.9+10,out[...,1]*.62],-1))*pk[...,None]
al2=np.maximum(np.where(bad>0,0,al),0);al2=np.where(bad>0,poly,al)
cake=Image.fromarray(np.dstack([out,al2]).clip(0,255).astype('uint8'))
cake.save(D+'cut/tri_base.png')
# cocoa waves on top + a chocolate-tipped swirl of cream where the berry was
p=Image.open(D+'m3/pieces.png').convert('RGBA');PW,PH=p.size;sw=p.crop((PW*2//3,PH//2,PW,PH));b=np.asarray(sw).astype(float).copy();b[...,3]=np.clip((b[...,3]-26)*255/229,0,255)
L=b[...,:3]@[.3,.59,.11];b[...,:3]=ramp(L,130,250,[(74,34,16),(118,60,30),(164,92,50),(236,176,126)]);sw=Image.fromarray(b.astype('uint8'));sw=sw.crop(sw.getchannel('A').point(lambda v:255*(v>60)).getbbox());sw=sw.resize((236,round(236*sw.height/sw.width)),Image.LANCZOS)
cv=Image.new('RGBA',(w,h+60));cv.paste(cake,(0,60));x,y=272,60+232-sw.height
sh=Image.new('RGBA',cv.size);sh.paste((110,60,24,120),(x+6,y+16),sw.getchannel('A'));sh=sh.filter(ImageFilter.GaussianBlur(9));ca=np.asarray(cv.getchannel('A')).astype(float)/255;s=np.asarray(sh).copy();s[...,3]=(s[...,3]*ca).astype('uint8');cv.alpha_composite(Image.fromarray(s));cv.alpha_composite(sw,(x,y))
cv.save(D+'cut/trid.png')
v=Image.new('RGBA',(w*2,h+60),(94,53,72,255));v.alpha_composite(cake,(0,60));v.alpha_composite(cv,(w,0));v.convert('RGB').save(D+'cut/t.png')
