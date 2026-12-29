import numpy as np, cv2, sys
from PIL import Image
D='/tmp/claude-0/s/114896773204/scratchpad/'
import os
def P(n):
    for q in (f'gen/j_{n}.png',f'gen/{n}.png',f'gen2/{n}.png'):
        if os.path.exists(D+q):return D+q
from concurrent.futures import ThreadPoolExecutor
def one(n):
    im=Image.open(P(n)).convert('RGB');im.thumbnail((900,900));a=np.asarray(im);h,w=a.shape[:2]
    hsv=cv2.cvtColor(a,cv2.COLOR_RGB2HSV)
    m=np.full((h,w),cv2.GC_PR_BGD,'uint8');yy,xx=np.mgrid[0:h,0:w]
    sat=(hsv[...,1]>105);m[sat]=cv2.GC_PR_FGD
    m[(xx<w*.06)|(xx>w*.94)|(yy<h*.06)|(yy>h*.94)]=cv2.GC_BGD
    cv2.grabCut(a[...,::-1].copy(),m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
    f=((m==1)|(m==3)).astype('uint8');k,l,s,_=cv2.connectedComponentsWithStats(f);f=(l==1+np.argmax(s[1:,4])).astype('uint8')
    inv=1-f;k,l,s,_=cv2.connectedComponentsWithStats(inv);
    for i in range(1,k):
        if s[i,4]<h*w*.02:f[l==i]=1
    f=cv2.GaussianBlur(cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((5,5)))*255,(5,5),0)
    o=Image.fromarray(np.dstack([a,f]));o.save(D+f'cut/{n}.png');return n
ns=sys.argv[1:]
with ThreadPoolExecutor(4) as p:list(p.map(one,ns))
s=Image.new('RGB',(300*len(ns),600),(88,52,98))
for i,n in enumerate(ns):
    a=Image.open(P(n)).convert('RGB').resize((300,300));s.paste(a,(i*300,0));b=Image.open(D+f'cut/{n}.png').resize((300,300));s.paste(b,(i*300,300),b)
s.save(D+'cut/v.png')
