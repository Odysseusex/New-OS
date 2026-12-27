import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
S='/tmp/claude-0/s/114896773204/scratchpad/'; OUT='/home/user/New-OS/apps/web/public/site/app/igra/bake/'
import os; os.makedirs(OUT,exist_ok=True)
def put(im,n,s=144):
    im=im.crop(im.getchannel('A').point(lambda v:255 if v>14 else 0).getbbox()); m=max(im.size); o=Image.new('RGBA',(m,m)); o.paste(im,((m-im.width)//2,(m-im.height)//2)); o=o.resize((s,s),Image.LANCZOS); o.save(OUT+n+'.webp',quality=90,method=6); return o
I={}
ic=Image.open('ic.png').convert('RGBA')
for i,n in enumerate(['flour','curd','cocoa','butter','crumb','pistachio']): I[n]=put(ic.crop((i*256,0,i*256+256,256)),n)
def cut(n,mask):
    a=np.array(Image.open(n).convert('RGBA')); m=cv2.GaussianBlur((mask).astype(float),(0,0),1); a[...,3]=(a[...,3]*np.clip(m*1.6-.3,0,1)).astype('uint8'); return Image.fromarray(a)
def big(m,k=1):
    l,q=nd.label(m); s=nd.sum(np.ones(m.shape),l,range(1,q+1)); return np.isin(l,1+np.argsort(s)[-k:])
a=np.array(Image.open('va.png').convert('RGBA')).astype(int); R,G,B,A=[a[...,i] for i in range(4)]; H,W=R.shape; yy,xx=np.mgrid[0:H,0:W]
ch=(R>70)&(G<80)&(R>G*1.9)&(np.hypot(xx-352,yy-230)<190); ch=nd.binary_fill_holes(big(nd.binary_closing(ch,iterations=4)))
I['cherry']=put(cut('va.png',ch),'cherry')
a=np.array(Image.open('fr.png').convert('RGBA')).astype(int); R,G,B,A=[a[...,i] for i in range(4)]; H,W=R.shape; yy,xx=np.mgrid[0:H,0:W]; k=502/370
be=(A>40)&(((G<105)&(B>G*.75)&(R>90)&(R>G*1.7)&(np.hypot(xx-207*k,yy-82*k)<80*k)&(yy<156*k))|((G>R*1.02)&(yy<125*k))); be=nd.binary_fill_holes(big(nd.binary_closing(be,iterations=5)))
I['berry']=put(cut('fr.png',be),'berry')
a=np.array(Image.open('ka.png').convert('RGBA')).astype(int); R,G,B,A=[a[...,i] for i in range(4)]
nu=(G>R*.86)&(G>B*1.45)&(A>60); nu=nd.binary_fill_holes(nd.binary_closing(nu,iterations=2)); l,q=nd.label(nu); s=nd.sum(np.ones(nu.shape),l,range(1,q+1)); nu=np.isin(l,1+np.where(np.array(s)>250)[0])
pass
c=Image.open('cl.png').convert('RGBA'); a=np.array(c); a[int(300*632/368):,:,3]=0; ar=a[...,:3].astype(int); a[(ar[...,0]<150),3]=0; I['cream']=put(Image.fromarray(a),'cream')
at=Image.open('/home/user/New-OS/apps/web/public/site/app/igra/m3/atlas.webp').convert('RGBA')
ob=Image.open(S+'m3/obst.png').convert('RGBA'); print(ob.size)
I['jam']=put(at.crop((1000,400,1200,600)),'jam'); ct=at.crop((400,400,600,600)); I['chocolate']=put(ct,'chocolate')
g=np.array(at.crop((400,400,600,600))); Y,X=np.mgrid[0:200,0:200]; m=np.clip(76-np.hypot(X-100,Y-101),0,1); g[...,3]=(g[...,3]*m).astype('uint8'); gg=g[...,:3].astype(float); g[...,:3]=np.clip(gg*np.array([1.45,1.45,1.35])+12,0,255).astype('uint8'); I['cookie']=put(Image.fromarray(g),'cookie')
# crumbs: a heap made of the vatrushka's own crumble
a=np.array(Image.open('va.png').convert('RGBA')).astype(int); R,G,B,A=[a[...,i] for i in range(4)]; H,W=R.shape
cr=(R>215)&(G>150)&(B>70)&(B<190)&(A>200); cr=nd.binary_closing(cr,iterations=2); reg=np.zeros((H,W),bool); reg[int(225*1.86):int(292*1.86),int(40*1.86):int(300*1.86)]=True
P=[]; l,q=nd.label(cr&reg)
for s_,i in zip(nd.find_objects(l),range(1,q+1)):
    if (l[s_]==i).sum()>420: P.append(cut('va.png',l==i).crop((s_[1].start-3,s_[0].start-3,s_[1].stop+3,s_[0].stop+3)))
rng=np.random.default_rng(5); o=Image.new('RGBA',(300,240))
for i in range(130):
    t=i/130; w=128*(1-t)**.75; x=150+rng.uniform(-w,w); y=205-t*150+rng.uniform(-8,8); p=P[rng.integers(len(P))].rotate(rng.uniform(0,360),expand=True,resample=Image.BICUBIC); z=62/max(p.size); p=p.resize((int(p.width*z),int(p.height*z)),Image.LANCZOS); o.alpha_composite(p,(int(np.clip(x-p.width/2,0,300-p.width)),int(np.clip(y-p.height/2,0,240-p.height))))
pass
# stages, on one canvas each so that they grow in place
T=Image.new('RGB',(1500,760),(190,140,100)); x=0
for n in I: T.paste(I[n],(x%1500,(x//1500)*150),I[n]); x+=150
for n,k_ in [('fr',5),('va',4),('ka',3),('cl',3)]:
    ims=[Image.open(f'{n}{i}.png') for i in range(1,k_+1)]; W,H=ims[0].size; H2=min(H,int(428*502/370)+4) if n=='fr' else H; sc=440/max(W,H2)
    for i,im in enumerate(ims):
        im=im.crop((0,0,W,H2)).resize((round(W*sc),round(H2*sc)),Image.LANCZOS); im.save(OUT+f'{n}{i+1}.webp',quality=88,method=6)
y=330;x=0
for n in ['va1','va2','va3','va4']: c=Image.open(OUT+n+'.webp').convert('RGBA').resize((370,337)); T.paste(c,(x,y),c); x+=372
T.save(S+'shot/icn.png'); print({f:os.path.getsize(OUT+f) for f in sorted(os.listdir(OUT))})
