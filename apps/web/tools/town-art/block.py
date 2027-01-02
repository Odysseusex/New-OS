# Grey block models for the image model («dress this block, keep every edge»): true isometric, K = tan 30. One file per footprint: block2|3|4.png.
# The door stands on the wall that looks DOWN-RIGHT (the i side); light from the upper left. Usage: python3 block.py   (writes beside itself)
from PIL import Image,ImageDraw
K=.57735
def block(n,wall,roof,inset,out,S=1024):
    im=Image.new("RGB",(S,S),(255,255,255));d=ImageDraw.Draw(im);T=S*.9/n;cx,by=S/2,S*.975
    P=lambda i,j,z=0:(cx+(i-j)*T/2,by-(2*n-i-j)*T/2*K-z*T)
    d.polygon([P(0,0),P(n,0),P(n,n),P(0,n)],fill=(206,224,178),outline=(120,150,90))
    for k in range(1,n): d.line([P(k,0),P(k,n)],fill=(180,202,150),width=2);d.line([P(0,k),P(n,k)],fill=(180,202,150),width=2)
    a,b=inset,n-inset-.15*(n>2)
    c=[(a,a),(b,a),(b,b),(a,b)]
    d.polygon([P(a,b),P(b,b),P(b,b,wall),P(a,b,wall)],fill=(226,226,226),outline=(90,90,90))   # wall that looks down-left
    d.polygon([P(b,b),P(b,a),P(b,a,wall),P(b,b,wall)],fill=(200,200,200),outline=(90,90,90))   # wall that looks down-right: the front
    o=.12;lo,hi=a-o,b+o;m=(a+b)/2
    d.polygon([P(lo,hi,wall),P(hi,hi,wall),P(hi,m,wall+roof),P(lo,m,wall+roof)],fill=(214,160,140),outline=(90,60,50))
    d.polygon([P(hi,hi,wall),P(hi,lo,wall),P(hi,m,wall+roof)],fill=(190,190,190),outline=(90,60,50))
    w=.34*(b-a)/2
    d.polygon([P(b,m+w),P(b,m-w),P(b,m-w,wall*.62),P(b,m+w,wall*.62)],fill=(150,110,80),outline=(70,50,40))  # the door
    for s in(-1,1):
        y=m+s*(b-a)*.33;d.polygon([P(b,y+w*.6),P(b,y-w*.6),P(b,y-w*.6,wall*.66),P(b,y+w*.6,wall*.66)][0:0] or [P(b,y+w*.6,wall*.3),P(b,y-w*.6,wall*.3),P(b,y-w*.6,wall*.68),P(b,y+w*.6,wall*.68)],fill=(190,214,228),outline=(70,70,70))
    for x in(.3,.7):
        q=a+(b-a)*x;d.polygon([P(q-w*.6,b,wall*.3),P(q+w*.6,b,wall*.3),P(q+w*.6,b,wall*.68),P(q-w*.6,b,wall*.68)],fill=(200,224,238),outline=(70,70,70))
    im.save(out)
block(2,.75,.55,.22,"block2.png");block(3,.95,.7,.42,"block3.png");block(4,1.15,.9,.55,"block4.png")
o=Image.new("RGB",(1536,512));[o.paste(Image.open(f"block{k}.png").resize((512,512)),(i*512,0)) for i,k in enumerate((2,3,4))];o.save("block.jpg")
