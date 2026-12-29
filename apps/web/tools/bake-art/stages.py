import numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage as nd
rng=np.random.default_rng(3)
def load(n):
    a=np.array(Image.open(n+'.png').convert('RGBA')).astype(float)
    lab,k=nd.label(a[...,3]>10); 
    if k>1:
        s=nd.sum(np.ones(lab.shape),lab,range(1,k+1)); a[lab!=1+int(np.argmax(s)),3]=0
    return a
def poly(shape,pts,blur=0):
    h,w=shape; S=4; im=Image.new('L',(w*S,h*S)); ImageDraw.Draw(im).polygon([(x*S,y*S) for x,y in pts],fill=255)
    m=np.array(im.resize((w,h),Image.LANCZOS)).astype(float)/255
    return cv2.GaussianBlur(m,(0,0),blur) if blur else m
def over(b,rgb,m):
    a=b[...,3]/255; o=m+a*(1-m); out=b.copy()
    for c in range(3): out[...,c]=np.where(o>0,(rgb[...,c]*m+b[...,c]*a*(1-m))/np.maximum(o,1e-6),0)
    out[...,3]=o*255; return out
def noise(shape,s,amp): n=cv2.GaussianBlur(rng.normal(size=shape),(0,0),s); return n/n.std()*amp
def nconv(rgb,ok,s):
    w=cv2.GaussianBlur(ok.astype(float),(0,0),s); return np.dstack([cv2.GaussianBlur(rgb[...,i]*ok,(0,0),s) for i in range(3)])/np.maximum(w,1e-9)[...,None]
def fit(rgb,ok,q=True):
    h,w=ok.shape; Y,X=np.mgrid[0:h,0:w]; X=X/w-.5; Y=Y/h-.5
    F=[np.ones_like(X),X,Y]+([X*X,X*Y,Y*Y] if q else []); A=np.dstack(F); k=np.argwhere(ok); k=k[::max(1,len(k)//20000)]
    M=A[k[:,0],k[:,1]]; V=rgb[k[:,0],k[:,1]]; med=np.median(V,0); g=np.abs(V-med).sum(1)<90
    return A@np.linalg.lstsq(M[g],V[g],rcond=None)[0]
def save(a,n): Image.fromarray(np.clip(a,0,255).astype('uint8')).save(n+'.png')
def soft(a,m): b=a.copy(); b[...,3]*=m; return b

# ── Фрамбини
a=load('fr'); H,W=a.shape[:2]; k=502/370
P=lambda *p:[(x*k,y*k) for x,y in p]
yy,xx=np.mgrid[0:H,0:W]
def flat(c1,c2,tex,s=1.2):
    t=np.clip((xx/W)*.75+(yy/H)*.25,0,1)[...,None]; r=np.array(c1)*(1-t)+np.array(c2)*t
    return r+noise((H,W),s,tex)[...,None]
def top(dy,cut=357): # the triangle of the cut, seen from above
    return poly((H,W),P((4,240+dy),(9,228+dy),(134,90+dy),(146,84+dy),(cut,134+dy*.98),(cut,170+dy*.98),(4,258+dy)),.7)
def side(yl,yr): # everything below a layer's upper edge, without the glazed back
    return poly((H,W),P((-5,yl+.3),(357,yr),(357,460),(-5,460)),.6)
edge=lambda m:np.clip(cv2.GaussianBlur(m,(0,0),2.2)-cv2.GaussianBlur(np.roll(m,-3,0),(0,0),2.2),0,1)
def layer(yl,yr,dy,c1,c2,tex):
    b=soft(a,side(yl,yr)); t=over(np.zeros_like(a),flat(c1,c2,tex),top(dy)); return over(t,b[...,:3],b[...,3]/255)
save(layer(393,310,152,(112,64,42),(82,42,26),11),'fr1')
save(layer(328,240,86,(255,250,240),(236,224,206),4),'fr2')
save(layer(253,165,13,(232,26,102),(196,8,72),7),'fr3')
g=a.copy(); berry=(a[...,3]>10)&(yy<152*k)&(((a[...,0]>150)&(a[...,1]<95)&(a[...,2]<140)&(a[...,2]>a[...,1]*.9))|((a[...,1]>a[...,0]*1.05)))&(yy<165*k-0*xx)
berry&=~((yy>(253-88*xx/W-4)*k))
blob=poly((H,W),P((128,95),(132,40),(165,8),(215,2),(260,30),(330,0),(372,70),(340,110),(290,122),(262,142),(215,160),(165,150)),0)>.5
hole=cv2.dilate((berry|blob).astype('uint8'),np.ones((5,5)))>0
T=poly((H,W),P((4,240),(9,228),(126,91),(141,79),(152,78),(335,111),(356,119),(367,131),(367,190),(330,190),(4,250)),.7)
hole=hole&(yy<176*k)
gl=(a[...,3]>200)&(~cv2.dilate(hole.astype('uint8'),np.ones((9,9))).astype(bool))&(yy<(250-88*xx/W-26)*k)&(a[...,0]>a[...,2]*1.7)
near=cv2.dilate(hole.astype('uint8'),np.ones((45,45))).astype(bool)&gl
cl=np.median(a[near&(xx<150*k)][:,:3],0); cr_=np.median(a[near&(xx>285*k)][:,:3],0); print(cl,cr_)
t=np.clip((xx/k-130)/200,0,1)[...,None]; t=t*t*(3-2*t); c=cl*(1-t)+cr_*t
c=c*(1+.05*np.exp(-(((xx/k-190)*.2+(yy/k-108)*.98)/13)**2))[...,None]
hm=cv2.GaussianBlur(cv2.dilate(hole.astype('uint8'),np.ones((15,15))).astype(float),(0,0),7)
mix=a[...,:3]*(1-hm[...,None])+c*hm[...,None]
al4=np.where(yy<200*k,np.minimum(T,1),a[...,3]/255); al4=np.where((yy<200*k)&(hm<.02),a[...,3]/255,al4)
lim=(228-(xx/k-9)*149/132-2.5); al4=np.where((xx/k<136)&(xx/k>12),al4*np.clip((yy/k-lim)*1.2,0,1),al4)
g=np.dstack([mix,al4*255])
save(g,'fr4'); save(a,'fr5')

# ── Ватрушка
a=load('va'); H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W]; al=a[...,3]/255
R,G,B=[a[...,i] for i in range(3)]
E_=np.hypot((xx-344)/341,(yy-322)/303)<1; d=nd.distance_transform_edt(E_); h=np.sqrt(np.clip(1-(1-np.clip(d/170,0,1))**2,0,1))*150
cy,cx=250,352
dim=np.exp(-(((xx-cx)/215)**2+((yy-cy)/165)**2)**2.2)*46; h=cv2.GaussianBlur(h-dim,(0,0),7)
gy,gx=np.gradient(h); n=np.dstack([-gx,-gy,np.ones_like(h)*1.1]); n/=np.linalg.norm(n,axis=2,keepdims=True)
L=np.array([-.38,-.62,.69]); li=np.clip((n@L),0,1)
w=np.clip((yy-150)/420,0,1)[...,None]
lo=np.array([176,84,20])*(1-w)+np.array([206,112,26])*w; hi=np.array([255,206,120])*(1-w)+np.array([255,190,92])*w
t=np.clip(li,0,1)[...,None]**1.15; dough=lo*(1-t)+hi*t+(np.clip(li-.90,0,1)*620)[...,None]+noise((H,W),1.6,1.8)[...,None]
real=np.clip((np.hypot((xx-352)/318,(yy-262)/262)-1)*14,0,1)*np.clip((yy-300)/90,0,1)*(al>.9); real=cv2.GaussianBlur(real,(0,0),7)*np.clip((np.hypot((xx-352)/300,(yy-262)/247)-1)*30,0,1)
dough=dough*(1-real[...,None])+a[...,:3]*real[...,None]
ell=np.clip((1-np.hypot((xx-344)/341,(yy-322)/303))*260+.5,0,1); s1=np.dstack([dough,np.minimum(a[...,3],ell*255)]); save(s1,'va1')
curd=(R>205)&(G>195)&(B>165)&(al>.5)
cher=(R>70)&(G<75)&(R>G*1.9)&(al>.5)&(np.hypot((xx-cx)/190,(yy-cy)/170)<1)
reg=((np.hypot((xx-cx)/205,(yy-cy)/168)<1)&(curd|cher)).astype('uint8')
reg=cv2.morphologyEx(reg,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(41,41)))
lab,q=nd.label(reg); reg=(lab==lab[cy,cx]) if lab[cy,cx] else reg>0
reg=nd.binary_fill_holes(reg); regm=cv2.GaussianBlur(reg.astype(float),(0,0),1.4)
halo=cv2.dilate(cher.astype('uint8'),np.ones((13,13)))>0
rgb=a[...,:3].copy(); src=np.argwhere(reg&~halo)
# fill the place of the cherries with patches of the same curd
fill=rgb.copy(); wsum=np.zeros((H,W)); acc=np.zeros((H,W,3)); p=15
okm=(reg&~halo).astype(float); ok=nd.uniform_filter(okm,2*p+1)>.995; cand=np.argwhere(ok); win=np.outer(np.hanning(2*p+1),np.hanning(2*p+1))+1e-3
for y in range(0,H,11):
    for x in range(0,W,11):
        if y-p<0 or x-p<0 or y+p>=H or x+p>=W or not halo[y-p:y+p+1,x-p:x+p+1].any(): continue
        sy,sx=cand[rng.integers(len(cand))]; acc[y-p:y+p+1,x-p:x+p+1]+=rgb[sy-p:sy+p+1,sx-p:sx+p+1]*win[...,None]; wsum[y-p:y+p+1,x-p:x+p+1]+=win
f=np.where(wsum[...,None]>0,acc/np.maximum(wsum,1e-6)[...,None],rgb)
hm=cv2.GaussianBlur(halo.astype(float),(0,0),2)[...,None]; plain=rgb*(1-hm)+f*hm
sh=np.clip(cv2.GaussianBlur(cv2.dilate(reg.astype('uint8'),np.ones((9,9))).astype(float),(0,0),8),0,1)*.42
base=s1.copy(); base[...,:3]*=(1-sh*(1-regm))[...,None]
s2=over(base,plain,regm); save(s2,'va2')
s3=over(base,rgb,regm); save(s3,'va3'); save(a,'va4')

# ── Картошка
a=load('ka'); H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W]; R,G,B=[a[...,i] for i in range(3)]
nut=(G>R*.93)&(G>B*1.45)&(a[...,3]>30)|((R>150)&(G>110)&(B<70)&(yy<240))
nut=cv2.dilate(nut.astype('uint8'),np.ones((13,13)))
near=cv2.dilate(nut,np.ones((15,15)))>0
br=(R>G*1.35)&(R>B*1.6)&(a[...,3]>200)&~near
c=fit(a[...,:3],br); hm=cv2.GaussianBlur(near.astype(float),(0,0),5)[...,None]
ing=a[...,:3]*(1-hm)+c*hm
aa=a[...,3].copy(); up=(yy<34)&(xx>150)&(xx<480)
s2=np.dstack([ing,aa]); 
# nuts stick out over the top of the ball: trim to a smooth dome
dome=np.hypot((xx-302)/252,(yy-268)/250)<1; keep=dome|(yy>150)
s2[...,3]=aa*cv2.GaussianBlur(keep.astype(float),(0,0),1); save(s2,'ka2')
blue=(B>R*1.25)&(B>90); ball=(~blue)&(s2[...,3]>30); ball=cv2.morphologyEx(ball.astype('uint8'),cv2.MORPH_OPEN,np.ones((7,7)))
r2=np.hypot((xx-300)/255,(yy-260)/245); lg=np.clip(1.12-np.hypot((xx-215)/330,(yy-110)/330),0,1)
bis=np.array([112,66,38])*(1-lg[...,None])+np.array([214,150,92])*lg[...,None]+(noise((H,W),1.7,13)+noise((H,W),4,8))[...,None]
bm=cv2.GaussianBlur(ball.astype(float),(0,0),1.2); s1=s2.copy(); s1[...,:3]=s2[...,:3]*(1-bm[...,None])+bis*bm[...,None]
save(s1,'ka1'); save(a,'ka3')

# ── Облако
a=load('cl'); H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W]; k=632/368
R,G,B=[a[...,i] for i in range(3)]
cake=(R<150)&(yy>240*k)&(a[...,3]>40)
top=np.hypot((xx-316)/268,(yy-262*k)/(58))<1
bm=cv2.GaussianBlur((cv2.morphologyEx(cake.astype('uint8'),cv2.MORPH_CLOSE,np.ones((25,25)))>0).astype(float),(0,0),.9)
body=((yy>262*k)&(xx>48)&(xx<584)&(a[...,3]>40))
tex=np.array([88,50,34])+noise((H,W),1.3,12)[...,None]
s1=over(np.zeros_like(a),tex*.82,cv2.GaussianBlur((body).astype(float),(0,0),.9)); s1=over(s1,a[...,:3],bm*(a[...,3]/255)*(yy>268*k))
s1=over(s1,tex*1.16,cv2.GaussianBlur(top.astype(float),(0,0),1)); save(s1,'cl1')
cr=a.copy(); cr[...,3]*=1-bm; cr[(yy>300*k),3]=0
ch=int(300*k); small=cv2.resize(cr[:ch].astype('float32'),(int(W*.94),int(ch*.6)),interpolation=cv2.INTER_AREA)
lay=np.zeros_like(a); y0=ch-small.shape[0]; x0=(W-small.shape[1])//2; lay[y0:ch,x0:x0+small.shape[1]]=small
s2=over(s1,lay[...,:3],lay[...,3]/255); save(s2,'cl2'); save(a,'cl3')
O=Image.new('RGB',(1500,900),(190,140,100)); y=0
for r in [['fr1','fr2','fr3','fr4','fr5'],['va1','va2','va3','va4'],['ka1','ka2','ka3','cl1','cl2','cl3']]:
    x=0
    for n in r:
        c=Image.open(n+'.png'); c.thumbnail((240,290)); O.paste(c,(x,y),c); x+=250
    y+=300
O.crop((750,0,1000,300)).resize((750,900)).save('../shot/z1.png');O.save('../shot/st.png');O.crop((250,600,500,830)).resize((750,690)).save('../shot/z2.png')
