# isometric guide: a 2:1 diamond of n x n tiles with a faint box over it, on magenta-free light ground
from PIL import Image,ImageDraw
import sys
def guide(n,h,out,S=1024):
    im=Image.new("RGB",(S,S),(255,255,255));d=ImageDraw.Draw(im)
    w=S*.86;T=w/n;cx=S/2;by=S*.965   # bottom corner
    P=lambda i,j,z=0:(cx+(i-j)*T/2,by-(2*n-i-j)*T/4-z)
    # i to the right-down, j to the left-down; (n,n)=bottom corner
    for k in range(n+1):
        d.line([P(k,0),P(k,n)],fill=(90,170,90),width=4);d.line([P(0,k),P(n,k)],fill=(90,170,90),width=4)
    d.polygon([P(0,0),P(n,0),P(n,n),P(0,n)],outline=(30,110,30),width=8)
    for a in ((0,0),(n,0),(n,n),(0,n)): d.line([P(*a),P(*a,h*S)],fill=(200,90,90),width=3)
    d.polygon([P(0,0,h*S),P(n,0,h*S),P(n,n,h*S),P(0,n,h*S)],outline=(200,90,90),width=3)
    im.save(out)
guide(3,.38,"g3.png");guide(4,.34,"g4.png");guide(2,.45,"g2.png")
o=Image.new("RGB",(1536,512));[o.paste(Image.open(f).resize((512,512)),(i*512,0)) for i,f in enumerate(("g2.png","g3.png","g4.png"))];o.save("g.jpg")
