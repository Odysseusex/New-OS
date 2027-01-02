# Grey block models of the five homes and of the low 2 x 2 things, on a SMALLER plot than block2.png: there is room above for the taller states,
# and all states of one home are drawn on the same place. Usage: python3 block_homes.py <folder>
import sys
from PIL import Image,ImageDraw
K=.57735;S=1024;L=(226,226,226);R=(200,200,200);E=(90,90,90);ROOF=(120,190,190);ROOF2=(96,166,168);WIN=(200,224,238);DOOR=(150,110,80)
class M:
    def __init__(s,n=2,w=.7,by=.975):
        s.im=Image.new("RGB",(S,S),(255,255,255));s.d=ImageDraw.Draw(s.im);s.T=S*w/n;s.n=n;s.by=S*by
        s.poly([(0,0,0),(n,0,0),(n,n,0),(0,n,0)],(206,224,178),(120,150,90))
    def P(s,i,j,z=0): return (S/2+(i-j)*s.T/2,s.by-(2*s.n-i-j)*s.T/2*K-z*s.T)
    def poly(s,p,f,o=E): s.d.polygon([s.P(*q) for q in p],fill=f,outline=o)
    def left(s,a,b,j,z0,z1,c=L): s.poly([(a,j,z0),(b,j,z0),(b,j,z1),(a,j,z1)],c)      # wall looking down-left
    def right(s,i,a,b,z0,z1,c=R): s.poly([(i,b,z0),(i,a,z0),(i,a,z1),(i,b,z1)],c)     # wall looking down-right
    def box(s,a,b,c,e,z0,z1,top=(238,238,238)):
        s.left(a,c,e,z0,z1);s.right(c,b,e,z0,z1);s.poly([(a,b,z1),(c,b,z1),(c,e,z1),(a,e,z1)],top)
    def gable_i(s,a,b,c,e,z,h,o=.1):   # ridge runs along i: the slope looks down-left, the gable down-right
        a-=o;b-=o;c+=o;e+=o;m=(b+e)/2
        s.poly([(a,e,z),(c,e,z),(c,m,z+h),(a,m,z+h)],ROOF);s.poly([(c,e,z),(c,b,z),(c,m,z+h)],(190,190,190))
    def gable_j(s,a,b,c,e,z,h,o=.1):   # ridge along j: the slope looks down-right, the gable down-left
        a-=o;b-=o;c+=o;e+=o;m=(a+c)/2
        s.poly([(c,e,z),(c,b,z),(m,b,z+h),(m,e,z+h)],ROOF2);s.poly([(a,e,z),(c,e,z),(m,e,z+h)],(214,214,214))
    def hip(s,a,b,c,e,z,h,o=.1):
        a-=o;b-=o;c+=o;e+=o;t=((a+c)/2,(b+e)/2,z+h);s.poly([(a,e,z),(c,e,z),t],ROOF);s.poly([(c,e,z),(c,b,z),t],ROOF2)
    def cyl(s,i,j,r,z0,z1,c=(214,214,214),top=None):
        x,y=s.P(i,j,z0);rx=r*s.T*.7071;ry=rx*K;X,Y=s.P(i,j,z1)
        s.d.ellipse((x-rx,y-ry,x+rx,y+ry),fill=c,outline=E);s.d.rectangle((x-rx,Y,x+rx,y),fill=c);s.d.line((x-rx,Y,x-rx,y),fill=E);s.d.line((x+rx,Y,x+rx,y),fill=E)
        s.d.ellipse((X-rx,Y-ry,X+rx,Y+ry),fill=top or (238,238,238),outline=E)
    def cone(s,i,j,r,z,h,c=ROOF):
        x,y=s.P(i,j,z);rx=r*s.T*.7071;ry=rx*K;X,Y=s.P(i,j,z+h)
        s.d.ellipse((x-rx,y-ry,x+rx,y+ry),fill=c,outline=E);s.d.polygon([(x-rx,y),(x+rx,y),(X,Y)],fill=c);s.d.line((x-rx,y,X,Y),fill=E);s.d.line((x+rx,y,X,Y),fill=E)
if __name__=="__main__":
    out=sys.argv[1]
    # 2: log cottage, slope over the door, porch under it
    m=M();m.left(.2,1.5,1.8,0,.66);m.right(1.5,.2,1.8,0,.66);m.gable_j(.2,.2,1.5,1.8,.66,.62)
    m.left(.5,.8,1.8,.25,.5,WIN);m.left(1,1.3,1.8,.25,.5,WIN);m.right(1.5,.82,1.2,0,.5,DOOR);m.right(1.5,.35,.65,.22,.48,WIN);m.right(1.5,1.38,1.66,.22,.48,WIN)
    m.im.save(f"{out}/m-h2.png")
    # 3: two gables: the main one to the right, a cross one to the left
    m=M();m.left(.2,1.8,1.5,0,.7);m.right(1.8,.2,1.5,0,.7);m.gable_i(.2,.2,1.8,1.5,.7,.6)
    m.left(.3,1.1,1.82,0,.7);m.right(1.1,1.5,1.82,0,.7);m.gable_j(.3,1,1.1,1.82,.7,.5,.07)
    m.left(.55,.85,1.82,.25,.55,WIN);m.left(1.3,1.6,1.5,.25,.52,WIN);m.right(1.8,.7,1.05,0,.5,DOOR);m.right(1.8,.32,.56,.25,.5,WIN);m.right(1.8,1.16,1.4,.25,.5,WIN)
    m.im.save(f"{out}/m-h3.png")
    # 4: round corner tower with a cone, a wing with a hip roof, balcony
    m=M();m.left(.2,1.3,1.65,0,1.0);m.right(1.65,.2,1.3,0,1.0);m.poly([(.2,.2,1),(1.65,.2,1),(1.65,1.65,1),(.2,1.65,1)],(238,238,238))
    m.hip(.2,.2,1.65,1.65,1.0,.5,.08)
    m.cyl(1.32,1.32,.62,0,1.15);m.cone(1.32,1.32,.72,1.15,.72)
    m.left(.4,.65,1.65,.2,.5,WIN);m.left(.4,.65,1.65,.62,.88,WIN);m.right(1.65,.35,.7,0,.48,DOOR);m.right(1.65,.4,.65,.6,.88,WIN)
    m.im.save(f"{out}/m-h4.png")
    # 5: tall narrow town house with a steep gable and a little garden in front
    m=M();m.left(.3,1.45,1.45,0,1.1);m.right(1.45,.3,1.45,0,1.1);m.gable_i(.3,.3,1.45,1.45,1.1,.78,.08)
    for z in(.2,.64): m.left(.5,.75,1.45,z,z+.28,WIN);m.left(1,1.25,1.45,z,z+.28,WIN)
    m.right(1.45,.98,1.3,0,.46,DOOR);m.right(1.45,.45,.72,.2,.46,WIN)
    for z in(.64,): m.right(1.45,.45,.72,z,z+.28,WIN);m.right(1.45,1,1.28,z,z+.28,WIN)
    m.im.save(f"{out}/m-h5.png")
    # low or round things: only the plot and a pale drum in its middle
    m=M(2,.9);m.cyl(1,1,0.94,0,.26);m.im.save(f"{out}/m-plinth.png")
    m=M(2,.8);m.im.save(f"{out}/m-plot.png")
