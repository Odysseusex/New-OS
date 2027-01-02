# The sounds of the games: public/site/app/igra/sfx/all.mp3. A recipe, not to be run as it stands: it reads the takes from raw/ and writes out/.
# The takes are Higgsfield jobs (effects: mirelo_text_to_sfx_2, several variants in one job = name-0, name-1 …; music: elevenlabs_music_v2_5):
#   cake  4e9eff6f-eb63-4be0-8064-ff3d36cf58c4
#   dough  63272e80-f821-44b3-9ab1-9069f1acf8e0
#   cream  c3087c73-7de9-453d-8e14-daf8a31b001c
#   cork  0b58e518-bbd3-4ee7-bc46-00b7fcbc10e9
#   crumb  262a56bf-35b6-452b-8814-882eb4dbf312
#   flop  f0c29da6-6e16-4576-a730-566d9b171248
#   whoosh  44c1fd37-08f1-4095-81b6-5cf10123b095
#   boom  fbc52c52-47e9-447c-bd0f-a1d6aa971b97
#   crate  b0122db3-8ef2-4f63-b791-f9402a7c124e
#   ice  c6c57c1d-4e29-48fd-a0f7-bac2954457b2
#   swap  b2426bce-ec8f-4392-8c56-bc5c1d35b655
#   rocket  4607edf3-f4c8-4682-bcd7-3f65db3da6d2
#   plane  16812a75-fa62-48cb-a7fa-fecb39d33307
#   choc  1ad58b23-9f54-404f-95fb-83e36109bcd4
#   jam  70825558-38a8-4140-9100-1c609015fd2a
#   knock  d485aa6c-b6a4-4e21-9ac0-cab56fd1278a
#   card  0cd7eb88-aacc-4018-9acd-d490e69d2d4f
#   dollop  3836a9bd-fca0-4b21-8ae2-8f5bb70805b6
#   puff  d077221f-e888-4f47-bbf4-e716052ba228
#   clap  0a56d61d-f9c7-4135-85d1-7f335f33c3a9
#   mar-0..3  e1ee42e8-4909-4d57-bbc7-8425da091d50 7070b084-94bc-4bf3-a721-8751ac7df432 499f25c3-9aed-421f-b4ab-90259fa9df82 757dce40-7355-448f-a330-ab643ae319fe
#   win-0..3  5358a4e3-0eff-4f6d-9c9d-2e4f31d6d8fd b0d9e6e5-21b2-4eb4-8f3d-41542716f22a 88983e8f-ae8a-4b80-9983-efd1e28631cd 9f58bc19-86e4-4d9c-a2cb-701697566cf7
#   pizz-0..2  010c6399-0e7d-441f-bc0a-6ba07994f0b2 d1147e2a-c323-4a09-8ce6-7fc390e61f77 fc1253cb-32d4-4c44-a739-97e80a033e4a
#   brass-0..2  1b0b4bb2-d650-46a7-997e-45ff1ebafc19 0a0bdef9-b419-469a-88ba-a096231294df eabd21a8-d7f3-4f8d-b3ef-fabcf20cef9c
#   harp-0..2  26bb9a0b-18dc-4d9e-8ffc-1543aa71bee9 f8be4218-588f-4ac7-ba8b-4154273645a9 0e39b96c-5dc3-4784-b941-df333f8e651b
#   vic-0..3  96a6b841-5e41-4635-b17f-e4eb0bc73d8d 21635332-b5c4-4e2f-bfa3-58fd7fb6a43f b10ef25d-0584-4512-b575-e95f690d608a 5391dd33-7551-441a-99cc-71c0c8feaf40
#   hit-0..3  ba4e864c-c263-4c6a-8699-ac7f336d7b86 82e13d87-fa8f-4098-8bf1-98cfb1a0876e 9a313bea-39a6-4dc3-8b04-e00e09734057 133b5749-0ead-43ac-bd70-adfb18f0112e
import numpy as np,soundfile as sf,librosa,os,glob
from scipy.signal import butter,sosfilt,sosfiltfilt
R=44100; os.makedirs("out",exist_ok=True)
for f in glob.glob("out/*"): os.remove(f)
def raw(f,a=0,b=None,snap=True,pre=2):
    """ms a..b of a take; snap = start at the first real sound inside"""
    x,r=sf.read(f"raw/{f}.wav"); x=x.mean(1) if x.ndim>1 else x
    x=x[int(a/1000*r):int(b/1000*r) if b else None]
    x=librosa.resample(x,orig_sr=r,target_sr=R)
    if snap:
        on=np.argmax(abs(x)>.06*abs(x).max()); x=x[max(0,on-int(pre/1000*R)):]
    return x/(abs(x).max()+1e-9)
def hp(x,f,n=2): return sosfilt(butter(n,f,"hp",fs=R,output="sos"),x)
def lp(x,f,n=2): return sosfilt(butter(n,f,"lp",fs=R,output="sos"),x)
def pitch(x,st):  # like a tape: shorter when higher
    return librosa.resample(x,orig_sr=R*2**(st/12),target_sr=R,res_type="soxr_hq") if st else x
def env(x,dur,fade=.6,a=1.5):
    """cut at dur ms, fading over the last part; a = ms of fade in"""
    n=min(len(x),int(dur/1000*R)); x=x[:n].copy(); k=int(n*fade); x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))**2
    q=max(2,int(a/1000*R)); x[:q]*=np.linspace(0,1,q); return x
def decay(x,t): return x*np.exp(-np.arange(len(x))/R/(t/1000))
def sat(x,g): y=np.tanh(x*g); return y/abs(y).max()
def mix(*parts):
    """(ms, level dB, sound)"""
    n=max(int(t/1000*R)+len(x) for t,_,x in parts); o=np.zeros(n)
    for t,d,x in parts: i=int(t/1000*R); o[i:i+len(x)]+=x*10**(d/20)
    return o
S={}
# ── instruments, all in C major ──
M0=pitch(raw("mar-2",0,1500),0); M3=pitch(raw("mar-3",0,1500),-.1); PZ=raw("pizz-0",350,1500); BR=pitch(raw("brass-2",20,1400),-.12); BR1=pitch(raw("brass-1",15,1400),-.14)
HA=raw("harp-2",40,1800); HB=raw("harp-0",60,1800)
click=env(lp(raw("knock-0",20,120),2600),40)
def mar(n,t=200,d=420): return env(lp(decay(pitch(M0,n),t),1700),d)       # C4 + n, a dark soft bar, never let to ring
P1=raw("pizz-0",26,340); V5=raw("vic-3",20,520); CAD=[raw("vic-2",a,b) for a,b in [(2976,3196),(3194,3420),(3418,3658)]]; END=raw("vic-2",3657,5600); HIT=raw("hit-1",18,1500); HIT3=raw("win-3",3698,5400)
def plk(n,t=110,d=240): return env(lp(mix((0,0,decay(pitch(P1,n),t)),(0,-16,mar(n,t*.6,d))),2200),d)   # one plucked string, C4 + n
def duo(n,t=300,d=520): return env(mix((0,0,decay(pitch(M3,n),t)),(0,-13,click)),d)       # a major third on C4 + n
def piz(n,t=260,d=480): return env(decay(pitch(PZ,n),t),d)                                # C major chord + n
def bra(n,t=260,d=460,x=BR): return env(lp(decay(pitch(x,n),t),3400),d)
clap=env(hp(lp(mix((0,0,raw("clap-0",268,420)),(9,-3,raw("clap-1",198,300)),(16,-6,raw("clap-1",905,1000))),6000),300),150)
thump=env(sat(pitch(raw("dough-0",15,220),5),2.2),150)
# ── the tower ──
# a cake laid: its weight, and cream that gives under it (the mix was searched for with CLAP: cream and a soft thump, no wood, no click, no clap)
def even(x,k=.45):
    """evens out the spikes of a squish, so that nothing in it ticks"""
    w=int(.006*R); e=np.sqrt(np.convolve(x*x,np.hanning(w)/np.hanning(w).sum(),"same"))+.02*abs(x).max(); y=x/e**k; return np.tanh(1.6*y/abs(y).max())
def lay(b,bp,w1,p1,w2,p2,t2=26,lpf=2600,bl=-1.5,l1=-1,l2=-6,t1=7,att=4):
    o=mix((0,bl,env(hp(sat(pitch(raw(*b),bp),1.3),80),210,.75,att)),(t1,l1,env(hp(even(pitch(raw(*w1),p1)),200),190,.75,10)),(t2,l2,env(hp(even(pitch(raw(*w2),p2)),220),180,.7,12)))
    return env(lp(o,lpf),245,.55,att)
J=("jam-2",45,105); F=("flop-1",25,260)
for i,(b,bp,wp) in enumerate([(("dough-2",80,300),4,-8),(("puff-3",280,400),0,-6),(("cake-0",585,800),4,-9),(("dough-1",205,420),0,-8),(("cream-2",65,300),0,-7)]):
    S[f"land{i+1}"]=lay(b,bp,J,wp,F,-8,att=7,bl=-3)
PENTA=[2,4,7,9,12,14,16,19]  # D4 … G5
for i,n in enumerate(PENTA):
    up=5 if n%12==7 else 7 if n%12 in(0,2) else 3 if n%12 in(4,9) else 5
    S[f"yum{i+1}"]=lp(mix((0,-7,env(hp(raw("cream-0",190,300),200),90)),(0,0,plk(n,110,240)),(85,-4,plk(n+up,95,230))),4200)
cr=hp(raw("crumb-2",400,720),500)
S["crumb"]=mix((0,0,env(cr,300,.8,12)),(0,-5,env(hp(raw("whoosh-0",180,480),250),300,.6,40)))
fl=raw("flop-2",10,300)
S["flop"]=mix((0,-4,env(pitch(PZ,-5)[:],150)),(95,-5,env(pitch(PZ,-10),170)),(190,0,env(sat(pitch(raw("flop-0",20,260),-3),1.8),260)),(195,-2,env(sat(pitch(fl,2),2),260)))
# ── winning, one family ──
# the end of a level is one real phrase of plucked strings, V → I, cut at its notes: a note for every star, then the chord
for i,x in enumerate(CAD): S[f"star{i+1}"]=mix((0,0,env(pitch(x,5),200,.5)),(0,-5,plk([7,11,14][i],100,230)),(0,-11,thump))
S["win"]=mix((0,0,env(pitch(END,5),900,.7)),(0,-3,env(HIT,700,.7)),(0,-7,clap),(0,-9,env(BR,420,.7)),
    (215,-6,plk(7)),(215,-16,clap),(410,-1,env(PZ,900,.7)),(410,-3,env(HIT3,800,.7)),(410,-5,clap))
S["gain"]=mix((0,-3,plk(0)),(90,-3,plk(4)),(180,0,env(PZ,620,.7)),(180,-7,env(HIT,420,.7)),(180,-12,clap))
run=lambda i,n: mix((0,0,env(pitch(CAD[i],5),170,.5)),(0,-4,plk(n,140,220)))
S["big"]=mix((0,-16,env(hp(raw("whoosh-1",80,420),200),330,.4,60)),(40,-5,run(0,7)),(150,-5,run(1,11)),(260,-4,run(2,14)),
    (375,-1,env(pitch(END,5),420,.6)),(375,-2,env(HIT,380,.6)),(375,-8,clap),
    (700,-2,env(pitch(PZ,5),300,.6)),(700,-5,env(pitch(HIT,5),260,.6)),(700,-12,clap),(900,-2,env(pitch(PZ,7),300,.6)),(900,-5,env(pitch(HIT,-5),260,.6)),(900,-12,clap),
    (1110,0,env(pitch(END,5),900,.7)),(1110,-1,env(HIT3,900,.7)),(1110,-2,env(PZ,800,.7)),(1110,-5,env(BR,600,.7)),(1110,-6,clap))
S["yay"]=mix((0,-3,run(0,7)),(110,-3,run(1,11)),(220,-2,run(2,14)),(400,-1,env(hp(raw("cream-0",190,300),200),100)),(405,0,env(PZ,620,.7)),(405,-5,env(HIT,420,.7)),(405,-9,clap),(590,-12,clap))
S["lose"]=mix((0,-3,plk(7,220,360)),(180,-3,plk(4,220,360)),(380,-1,env(V5,520,.7)),(380,-7,env(pitch(PZ,-12),600,.7)))
# ── menus ──
S["tap"]=env(lp(pitch(raw("cork-2",70,170),-1),1800),75)
S["tick"]=env(lp(raw("cork-0",10,90),2600),60)
S["pop"]=mix((0,0,env(hp(raw("cream-3",25,140),130),110)),(28,-5,env(pitch(raw("cork-2",70,170),3),80)))
S["whoosh"]=env(hp(raw("whoosh-2",120,460,False),160),330,.5,70)
S["build"]=mix(*[(t,d,env(pitch(raw("knock-0",25,200),p),150)) for t,d,p in [(0,-2,0),(165,-3,2),(330,0,-1),(760,-3,1),(925,-3,3),(1090,0,0)]],(560,-12,env(hp(raw("whoosh-0",150,480,False),250),300,.5,80)),(1420,-2,env(PZ,520,.7)),(1420,-8,env(HIT,360,.7)))
# ── three in a row ──
S["swap"]=env(hp(raw("swap-2",150,320,False),350),150,.5,25)
S["nope"]=mix((0,0,env(lp(raw("knock-0",25,140),900),90)),(95,-1,env(lp(pitch(raw("knock-0",25,140),-3),900),110)))
S["land"]=env(lp(pitch(raw("dough-3",138,260),7),1600),70)
for i,n in enumerate(PENTA): S[f"pop{i+1}"]=mix((0,-3,env(hp(pitch(raw("cork-3" if i%2 else "cork-2",*((125,210) if i%2 else (70,170))),0),180),70)),(0,0,mar(n,130,260)))
S["goal"]=mix((0,-3,env(pitch(raw("cork-3",125,200),2),50)),(6,0,mar(12,90,180)))
S["made"]=mix((0,0,env(lp(pitch(HA,5),3600),380,.7)),(0,-3,env(hp(raw("cream-0",190,300),200),90)))
wh=raw("whoosh-1",90,480,False)
S["rocket"]=mix((0,-1,env(sat(pitch(raw("dough-1",205,380),5),2),120)),(0,0,env(hp(pitch(wh,5),220),400,.55,8)),(40,-9,env(hp(raw("rocket-2",400,640,False),300),220,.7,20)))
S["bomb"]=mix((0,0,env(sat(pitch(raw("boom-1",5,600),7),3.2),430,.8)),(0,-5,env(hp(raw("flop-0",25,260),300),200)),(15,-9,env(hp(raw("whoosh-0",220,560,False),400),340,.8,10)))
S["plane"]=mix((0,0,env(hp(raw("plane-1",330,800,False),350),460,.5,40)),(0,-8,env(hp(pitch(wh,7),300),420,.5,60)))
S["zap"]=lp(mix((0,0,env(HB,700,.6)),(170,-2,env(pitch(HA,0),700,.7)),(330,-5,env(pitch(HA,7),420,.7)),(560,-3,env(PZ,400,.7))),3600)
S["crate"]=mix((0,0,env(hp(raw("crate-1",715,800),160),80,.5)),(6,-3,env(pitch(raw("knock-0",25,160),4),110)),(38,-5,env(hp(raw("crate-2",705,800),200),80)))
S["choco"]=mix((0,0,env(hp(raw("choc-1",165,300),200),110)),(0,-5,env(pitch(raw("knock-0",25,140),7),70)))
S["ice"]=env(hp(raw("ice-2",350,560),450),200,.6)
S["jam"]=mix((0,0,env(hp(raw("jam-2",35,130),300),110,.5)),(10,-2,env(hp(raw("cream-3",25,140),150),110)))
# ── one loudness: the loudest 60 ms as a phone's speaker gives it (below 300 Hz it gives little) ──
GROUP={"land":-14.5,"yum":-18.5,"crumb":-24,"flop":-17,"star":-15,"win":-12.8,"gain":-15.5,"big":-12.8,"yay":-15.5,"lose":-18,"tap":-26,"tick":-26,"pop":-21,"whoosh":-25,"build":-17.5,"swap":-22,"nope":-20,"goal":-20,"made":-18.5,"rocket":-18,"bomb":-18.5,"plane":-20,"zap":-19,"crate":-20,"choco":-21,"ice":-22,"jam":-19}
EXTRA={"land":-20}
def loud(x):
    y=hp(x,250,2); w=int(.06*R); c=np.convolve(np.pad(y*y,(0,w)),np.ones(w)/w,"valid"); return 10*np.log10(c.max()+1e-12)
rng=np.random.default_rng(5); n=int(.16*R); room=lp(rng.standard_normal(n)*np.exp(-np.arange(n)/R/.035),2600); room[:int(.006*R)]=0; room/=np.sqrt((room**2).sum())
DRY={"tap","tick","pop","whoosh","swap","nope","land","goal","win","gain","big","lose"}
info={}
for k,x in S.items():
    base=k.rstrip("12345678"); want=EXTRA.get(k,GROUP[base]); x=hp(x,55)
    if k not in DRY: w=np.convolve(x,room)[:len(x)+int(.06*R)]; x=np.pad(x,(0,len(w)-len(x)))+.16*w; x[-int(.05*R):]*=np.linspace(1,0,int(.05*R))
    x=x*10**((want-loud(x))/20); p=abs(x).max(); lim=10**(-2/20)
    if p>lim*.8:  # soft knee, never above -2 dB
        t=lim*.6; y=abs(x); o=y>t; x=np.where(o,np.sign(x)*(t+(lim-t)*np.tanh((y-t)/(lim-t))),x)
    q=int(.004*R); x[-q:]*=np.linspace(1,0,q); x[0]=0
    S[k]=x; sf.write(f"out/{k}.wav",x,R); e=abs(x); pk=e.argmax()/R*1000; on=np.argmax(e>.1*e.max())/R*1000; a50=np.argmax(e>.5*e.max())/R*1000
    F=abs(np.fft.rfft(x))**2; fr=np.fft.rfftfreq(len(x),1/R); cen=(F*fr).sum()/F.sum()
    print(f"{k:8s} {len(x)/R*1000:5.0f}ms on {on:4.0f} half {a50:4.0f} peak {20*np.log10(e.max()):5.1f}dB phone {loud(x):5.1f} centre {cen:5.0f}Hz >300Hz {F[fr>300].sum()/F.sum()*100:3.0f}%")

# ── one file for the phone; the printed table goes into m3/sound.ts ──
R=44100; D="/home/user/New-OS/apps/web/public/site/app/igra/sfx"; os.makedirs(D,exist_ok=True)
order=["tap","tick","pop","whoosh"]+[f"land{i}" for i in range(1,6)]+[f"yum{i}" for i in range(1,9)]+["crumb","flop","yay","star1","star2","star3","win","gain","big","lose","build"]+["swap","nope","land"]+[f"pop{i}" for i in range(1,9)]+["goal","made","rocket","bomb","plane","zap","crate","choco","ice","jam"]
t=.1; buf=[np.zeros(int(.1*R))]; m={}
n=len(buf[0])
for k in order:
    x,_=sf.read(f"out/{k}.wav"); m[k]=(n/R,len(x)/R); buf+= [x,np.zeros(int(.07*R))]; n+=len(x)+int(.07*R)
sf.write("sprite.wav",np.concatenate(buf),R)
subprocess.run(["ffmpeg","-v","error","-y","-i","sprite.wav","-ac","1","-ar","44100","-c:a","libmp3lame","-b:a","96k","-map_metadata","-1",D+"/all.mp3"],check=True)
print("total %.1fs"%(n/R), os.path.getsize(D+"/all.mp3"))
print("  "+", ".join(f"{k}: [{a:.4f}, {b:.3f}]" for k,(a,b) in m.items()))
json.dump(m,open("map.json","w"))
