"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],Q=new URLSearchParams(location.search);
/* ?still=1 freezes a screen for a picture, ?s= opens it, ?l= = the step one stands on. 16 = two wins before the gift */
const still=Q.has("still"),START=16;let vw,vh,mode,u,L=+(Q.get("l")||START),cur;
const OUT="cubic-bezier(.2,.8,.2,1)",POP="cubic-bezier(.3,1.5,.5,1)",FALL="cubic-bezier(.45,0,.9,.6)",IN="cubic-bezier(.5,0,.9,.4)";
const px=(e,o)=>{for(const k in o)e.style[k]=typeof o[k]=="number"?o[k]+"px":o[k]},wait=ms=>new Promise(r=>setTimeout(r,ms));
/* the end of an animation, and never a hang: a phone that loses one must not leave the game waiting for it */
const fin=a=>{const t=a.effect.getComputedTiming().endTime;return Promise.race([a.finished.catch(()=>{}),wait((isFinite(t)?+t:400)+250)])};
const stop=e=>e.getAnimations().forEach(a=>a.cancel());
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};

/* press: on pointerdown, at least 80 ms seen; the sound comes with the click, when a phone lets it out */
addEventListener("pointerdown",e=>{const b=e.target.closest("button");if(!b)return;b.classList.add("dn");const t=performance.now();
 const up=()=>{setTimeout(()=>b.classList.remove("dn"),Math.max(0,80-(performance.now()-t)));removeEventListener("pointerup",up);removeEventListener("pointercancel",up)};addEventListener("pointerup",up);addEventListener("pointercancel",up)});
addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(!b.dataset.quiet){SFX.play("tap");buzz(8)}
 if(b.dataset.go)go(b.dataset.go);else if(b.dataset.sheet)openSheet(b.dataset.sheet)});
/* no zoom by two fingers or two taps, no long-press menu */
["gesturestart","gesturechange","contextmenu","dblclick"].forEach(n=>document.addEventListener(n,e=>e.preventDefault(),{passive:false}));
document.addEventListener("touchmove",e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});

function size(){const a=$("#app");vw=a.clientWidth;vh=a.clientHeight;mode=vw<600&&vh>=vw?"ph":vw>vh?"ipl":"ipp";u={ph:Math.min(1,vw/390,vh/760),ipl:1.08*Math.min(1.2,Math.max(.5,vh/690)),ipp:1.32*Math.min(1.15,vw/820,vh/1000)}[mode];document.body.className=mode;document.documentElement.style.setProperty("--u",u)}

/* ================= one quiet stage for both games, the win and the gift; the home screen lies over it */
const SC={ph:[.34,.235],ipp:[.56,.27],ipl:[.45,.5]};
function stage(y,cam=0,anim=true){const[s,f]=SC[mode],b=$("#stagebg"),k=Math.max(s,vw/3200,vh/1900),x=Math.min(0,Math.max(vw-3200*k,vw/2-f*3200*k));px(b,{width:3200*k,height:3600*k});b.classList.toggle("mv",anim&&!still);b.style.transform=`translate(${x}px,${y+cam-2277*k}px)`}
/* screens never melt into one another: from and to the road a plain sky closes and opens; between the others the stage stays and only things move */
let going=false;const show=s=>{$$(".scr").forEach(e=>e.classList.toggle("on",e.id==s));$("#rc").classList.toggle("on",s=="win"||s=="gift")};
async function go(s,arg){if(going)return;const o=cur;closeSheet();$$(".fly").forEach(e=>e.remove());if(!o||still){cur=s;show(s);SCR[s](arg);return}
 going=true;cur=s;const V=$("#veil");if(s!="win"&&s!="gift")SFX.whoosh();
 try{
 if(o=="home"||s=="home"){if(o=="home"){const m=$("#home .mk")?.getBoundingClientRect(),H=$("#home");H.style.transformOrigin=m?`${m.left+m.width/2}px ${m.top+m.height*.7}px`:"50% 50%";H.animate([{transform:"none"},{transform:"scale(1.5)"}],{duration:220,easing:IN})}
  await fin(V.animate([{opacity:0},{opacity:1}],{duration:o=="home"?200:150,fill:"forwards",easing:"ease-in"}));show(s);SCR[s](arg);if(s=="home")$("#home").animate([{transform:"scale(1.07)"},{transform:"none"}],{duration:300,easing:OUT});else enter(s);
  await new Promise(r=>{requestAnimationFrame(()=>requestAnimationFrame(r));setTimeout(r,120)});stop(V);V.animate([{opacity:1},{opacity:0}],{duration:200,easing:"ease-out"})}
 else{const q=leave(o);await wait(130);$("#"+s).classList.add("on");$("#rc").classList.toggle("on",s=="win"||s=="gift");SCR[s](arg);await q;show(s)}
 }finally{going=false}}
function enter(s){const D=(e,y,d)=>e.animate([{transform:`translateY(${y}px)`},{transform:"none"}],{duration:340,delay:d,easing:"cubic-bezier(.2,1.2,.4,1)",fill:"backwards"});if(s=="match"){D($("#board"),-vh,0);D($("#m-hud"),-170,90);D($("#helps"),200,120)}else if(s=="tower"){D($("#stage"),vh*.7,0);D($("#t-chip"),-120,90);D($("#t-gear"),-120,120)}}
function leave(o){const D=(e,y,d=0)=>e.animate([{transform:"none"},{transform:`translateY(${y}px)`}],{duration:240,delay:d,easing:IN,fill:"forwards"}),F=e=>e.animate([{opacity:1},{opacity:0}],{duration:180,fill:"forwards"});
 const A=o=="match"?[D($("#board"),vh,40),D($("#m-hud"),-190),D($("#helps"),mode=="ipl"?vh:230)]:o=="tower"?[F($("#stage")),D($("#t-chip"),-140),D($("#t-gear"),-140)]:$$("#"+o+" .col>*:not(.prize)").map(e=>e.animate([{opacity:1,transform:"none"},{opacity:0,transform:"scale(.85)"}],{duration:150,fill:"forwards"}));
 return Promise.all(A.map(fin)).then(()=>setTimeout(()=>A.forEach(a=>a.cancel()),0))}

/* ================= SHEETS: pause, settings, tasks */
const LEFT={pin:3,bag:3,bomb:2};
const TASKS=[{id:"match",pic:"em-match",t:"Три в ряд",n:0,m:1,give:"bomb"},{id:"tower",pic:"em-tower",t:"Башня",n:0,m:1,give:"bag"},{id:"berry",pic:"p0",t:"Клубника",n:0,m:20,give:"pin"}];
const done=(id,k=1)=>{const t=TASKS.find(x=>x.id==id);t.n=Math.min(t.m,t.n+k);badges()};
function badges(){const n=TASKS.filter(t=>!t.taken).length,d=$("#h-tasks .dot");d.textContent=n;d.style.display=n?"":"none";$$(".help[data-h]").forEach(b=>{const k=LEFT[b.dataset.h];b.querySelector(".dot").textContent=k;b.classList.toggle("none",!k)})}
let sheetOn=null;
const soundRow=()=>`<button class="row sw ${SFX.on?"on":""}" id="p-snd"><b>Звук</b><i><u></u></i></button>`,big=(id,c,t)=>`<button class="btn ${c}" id="${id}"><span class="pl"><b>${t}</b></span></button>`;
function openSheet(k){if(going||sheetOn)return;sheetOn=k;disarm();$("#p-h").textContent={pause:"Пауза",set:"Настройки",tasks:"Задания"}[k];
 $("#p-b").innerHTML=k=="tasks"?TASKS.map((t,i)=>`<div class="row task"><img src="img/${t.pic}.webp" alt=""><div><b>${t.t}</b><span class="pb"><i style="transform:scaleX(${t.n/t.m})"></i><em>${t.n}/${t.m}</em></span></div><div class="rt">${t.taken?`<img class="ok" src="img/n-done.webp" alt=""><s>✓</s>`:t.n<t.m?`<span class="gv"><img src="img/${t.give}.webp" alt=""><em>+1</em></span>`:`<button class="btn sm green" data-take="${i}" data-quiet="1"><span class="pl"><b>Взять</b></span></button>`}</div></div>`).join("")+big("p-x","blue","Готово"):k=="pause"?soundRow()+big("p-x","pink","Играть")+big("p-home","blue","На дорогу"):soundRow()+big("p-x","pink","Готово");
 const S=$("#sheet");S.style.pointerEvents="";S.classList.add("on");S.classList.toggle("tk",k=="tasks");stop($("#dim"));stop($("#panel"));$("#dim").animate([{opacity:0},{opacity:1}],{duration:160});$("#panel").animate([{opacity:0,transform:"translateY(40px) scale(.9)"},{opacity:1,offset:.5},{opacity:1,transform:"none"}],{duration:280,easing:"cubic-bezier(.25,1.3,.5,1)"})}
function closeSheet(){if(!sheetOn)return;sheetOn=null;const S=$("#sheet");S.style.pointerEvents="none";$("#panel").animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(20px) scale(.94)"}],{duration:130,fill:"forwards"});fin($("#dim").animate([{opacity:1},{opacity:0}],{duration:150,fill:"forwards"})).then(()=>{if(!sheetOn)S.classList.remove("on")})}
$("#sheet").addEventListener("click",e=>{if(!sheetOn)return;const b=e.target.closest("button");if(e.target.id=="dim"||b?.id=="p-x")return closeSheet();if(!b)return;
 if(b.id=="p-snd"){SFX.on=!SFX.on;b.classList.toggle("on",SFX.on);if(SFX.on)SFX.play("tap");return}
 if(b.id=="p-home"){go("home");return}
 if(b.dataset.take){const t=TASKS[b.dataset.take];if(t.taken)return;t.taken=true;LEFT[t.give]++;badges();SFX.tune("gain");buzz([20,40,30]);const r=b.parentNode;b.remove();r.insertAdjacentHTML("beforeend",`<span class="gv"><img src="img/${t.give}.webp" alt=""><em>+1</em></span>`);r.lastChild.animate([{scale:.4},{scale:1.25},{scale:1}],{duration:380,easing:OUT});setTimeout(()=>{if(sheetOn!="tasks")return;r.lastChild.remove();r.insertAdjacentHTML("beforeend",`<img class="ok" src="img/n-done.webp" alt=""><s>✓</s>`);r.querySelector(".ok").animate([{scale:.5},{scale:1}],{duration:220,easing:POP})},900)}});

/* ================= HOME: one picture = one place = five steps and the gift at the end of the road */
const ROAD={p:{pic:[1860,2484],n:[[31,72.7,12.8],[56.2,59.8,13.4],[30.6,52.4,10.4],[46.4,46.6,9.3],[67.4,41,8.3]],g:[49.7,32.1],gw:25.5,q:35.1},
 l:{pic:[2880,1620],n:[[14.5,66,7.1],[31,62.4,7.5],[45.2,55.4,6.6],[59,62.6,6.7],[72.2,63.8,6.8]],g:[78.9,48.2],gw:16.2,q:52.4}};
const FIRST=13,STEP=4,GIFT=[420,20],have=i=>i?Math.max(0,L-18)*STEP:Math.min(420,404+(L-14)*STEP);
const spot=(i,k)=>{const P=ROAD[mode=="ipl"?"l":"p"],[W,H]=P.pic,s=Math.max(vw/W,vh/H),w=W*s,h=H*s,ox=(vw-w)/2,oy=mode=="ipl"?(vh-h)*(vh<500?.75:.35):(vh-h)/2,q=k=="g"?[...P.g,P.gw]:k=="q"?[P.g[0],P.q,0]:P.n[k];return{x:(i?100-q[0]:q[0])*w/100+ox,y:q[1]*h/100+oy,w:q[2]*w/100,W:w,H:h,ox,oy}};
function place(i){const g=spot(i,"g"),q=spot(i,"q"),src=`img/world${i?2:""}-${mode=="ipl"?"l":"p"}.webp`,im=$(`#pl${i} .pic img`);if(im.getAttribute("src")!=src)im.src=src;px(im,{width:g.W,height:g.H,left:g.ox,top:g.oy});
 let H=`<button class="gst" aria-label="Подарок" style="left:${g.x}px;top:${g.y}px;width:${g.w}px"><img src="img/${i?"giftbox":"prize-s"}.webp" alt=""></button><div class="chip plq" style="left:${q.x+(mode=="ipl"?(i?-1:1)*42*u+6*u:(i?1:-1)*12*u+4*u)}px;top:${q.y-(mode=="ipl"?0:5*u)}px"><img src="img/ear.webp" alt=""><b>${have(i)}/${GIFT[i]}</b></div>`;
 for(let k=0;k<5;k++){const n=FIRST+i*5+k,p=spot(i,k),st=n<L?"done":n==L?"now":"next",z=p.w;H+=`<button class="node ${n==L?"cur":n>L?"nx":""}" aria-label="Шаг ${n}" data-n="${n}" style="left:${p.x}px;top:${p.y}px;width:${z*(n==L?1.1:1)}px">${n==L?'<i class="ring"></i>':""}<img src="img/n-${st}.webp" alt=""><b style="font-size:${z>=62?27*u*Math.min(1,z/u/86):z>54?19*u:15*u}px">${n==L?"":n}</b></button>`}
 if(L>=FIRST+i*5&&L<FIRST+5+i*5){const p=spot(i,L-FIRST-i*5);H+=`<div class="mk" style="left:${p.x}px;top:${p.y-p.w*.05}px;width:${Math.max((mode=="ph"?70:84)*u,p.w*1.02)}px"><div><img src="img/star.webp" alt=""><b>${L}</b></div></div>`}
 if(i){/* a bank of the picture's own painted clouds over the line between two places; x = middle in %, y = flat bottom in px under the line */
  const w=CW(),z=w/980,c=(x,y,k,m)=>`<img src="img/cloud1.webp?v=2" style="left:${vw*x/100-w*k/2}px;top:${y*z-237*z*k}px;width:${w*k}px${m?";transform:scaleX(-1)":""}" alt="">`;H+=`<div class="seam"><i style="top:${-120*z}px;height:${200*z}px"></i>${c(20,-44,1)}${c(84,-30,1.05,1)}${c(52,10,1.15)}${c(2,40,.9,1)}${c(100,44,.95)}${c(50,66,.8,1)}</div>`}
 $(`#pl${i} .objs`).innerHTML=H}
/* between two places the clouds come and the two buttons step back; q = how far from the nearer place, 0 … .5 */
const CW=()=>Math.max(440,Math.min(vw*.9,vh*.95));
const scr=$("#scroll"),seam=()=>{if(scr.classList.contains("air"))return;const p=scr.scrollTop/vh,q=.5-Math.abs(Math.min(1,Math.max(0,p))-.5),e=$(".seam"),P=$("#play"),o=Math.max(0,1-Math.max(0,q-.02)*9);if(e){e.style.opacity=Math.min(1,p>.5?q*12:p*4.5);e.style.transform=`translateY(${Math.max(0,.3-p)*.45*CW()}px)`}P.style.opacity=o;P.classList.toggle("off",o<.6)};scr.onscroll=seam;
/* "air" = the picture stands on the lower place by a transform while the scroll itself is already at the upper one: the flight then moves one layer only and nothing is exchanged at its end */
const page=(i,air)=>{scr.classList.toggle("air",!!air);scr.style.scrollSnapType="none";scr.scrollTop=i||air?0:vh;if(air){$("#play").style.opacity=1;$("#play").classList.remove("off")}else seam();setTimeout(()=>{scr.style.scrollSnapType=""},60)};
let hopping=false;
function homeFit(pg,air){place(1);place(0);const P=$("#play");page(pg,air);
 if(mode=="ph"){px($("#h-gear"),{left:14,top:16});px($("#h-tasks"),{right:16,top:16});px(P,{left:16,right:16,width:"auto",bottom:30*Math.max(.8,u),gap:20})}
 else{const m=24*Math.min(1,u);px($("#h-gear"),{left:m,top:20*Math.min(1,u)});px($("#h-tasks"),{right:m+2,top:20*Math.min(1,u)});const wd=Math.min(vw-60,mode=="ipl"?580*u/1.08:600*u/1.32);px(P,{left:(vw-wd)/2,right:"auto",width:wd,bottom:mode=="ipl"?26*Math.min(1,u):44,gap:mode=="ipl"?36*Math.min(1,u):32})}}
function home(hop){const pg=L>=FIRST+5?1:0;badges();if(hop)L--;homeFit(pg,hop&&L==FIRST+4);if(hop){L++;const q=L;setTimeout(()=>{if(cur=="home"&&L==q)step()},260)}}
/* after a win: the step turns to gold, the star jumps to the next one */
async function step(){const k=L-FIRST,old=$(`.node[data-n="${L-1}"]`),mk=$("#home .mk");if(!old||!mk||hopping)return;hopping=true;
 try{
 const a=mk.getBoundingClientRect();old.querySelector("img").src="img/n-done.webp";old.querySelector(".ring")?.remove();old.classList.remove("cur");old.lastChild.textContent=L-1;SFX.play("pop",.8);
 /* the step one stands on is a tenth larger than the others: both sizes are passed through, never jumped */
 if(k==5){old.animate([{scale:1},{scale:1.12},{scale:1/1.1}],{duration:260,easing:OUT,fill:"forwards"});await fin(mk.animate([{transform:"translate(-50%,-100%)"},{transform:"translate(-50%,-240%) scale(.3)"}],{duration:260,easing:IN,fill:"forwards"}));place(0);place(1);const n=$("#pl1 .mk");n.style.opacity=0;SFX.whoosh();
  const o={duration:1250,easing:"cubic-bezier(.45,0,.4,1)",fill:"both"},fl=$("#track").animate([{transform:"translateY(-50%)"},{transform:"translateY(0)"}],o),cl=$(".seam").animate([{opacity:0,transform:"none"},{opacity:1,offset:.08},{opacity:1,transform:"none",offset:.7},{opacity:.95,offset:.8},{opacity:0,transform:`translateY(${.135*CW()}px)`}],o),pb=$("#play").animate([{opacity:1},{opacity:0,offset:.12},{opacity:0,offset:.88},{opacity:1}],o);$("#play").classList.add("off");
  await fin(fl);scr.classList.remove("air");fl.cancel();cl.cancel();pb.cancel();seam();
  const m=$("#pl1 .mk");if(m){m.style.opacity=1;m.animate([{transform:"translate(-50%,-420%)"},{transform:"translate(-50%,-100%)"}],{duration:340,easing:"cubic-bezier(.3,1.3,.5,1)"});if(cur=="home")SFX.tune("gain",.12)}return}
 const i=k>4?1:0;place(i);$(`.node[data-n="${L-1}"]`)?.animate([{scale:1.1},{scale:1.22},{scale:1}],{duration:300,easing:OUT});const n=$("#pl"+i+" .mk"),b=n.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top,nd=$(`.node[data-n="${L}"]`),im=nd.querySelector("img"),rg=nd.querySelector(".ring");const nb=nd.lastChild;im.src="img/n-next.webp";rg.style.display="none";nb.textContent=L;nd.classList.replace("cur","nx");nd.style.transition="none";nd.style.scale=1/1.1;
 await fin(n.animate([{transform:`translate(-50%,-100%) translate(${dx}px,${dy}px)`,easing:"ease-out"},{transform:`translate(-50%,-100%) translate(${dx/2}px,${dy/2-62*u}px) scale(1.08)`,offset:.5,easing:"ease-in"},{transform:"translate(-50%,-100%)"}],{duration:440}));
 im.src="img/n-now.webp";rg.style.display="";nb.textContent="";nd.classList.replace("nx","cur");if(cur=="home"){SFX.play("land3",.55);SFX.play("star1",.5);buzz(12)}nd.style.scale="";nd.animate([{scale:`${1/1.1} ${1/1.1}`},{scale:"1.1 .86"},{scale:"1 1"}],{duration:240,easing:OUT});requestAnimationFrame(()=>nd.style.transition="")
 }finally{hopping=false;if(scr.classList.contains("air")){scr.classList.remove("air");seam()}}}
/* the star and the steps ask: which game? the cake shows the way to itself */
scr.addEventListener("click",e=>{if(e.target.closest(".node"))$$("#play .btn").forEach((b,i)=>b.animate([{translate:"0 0"},{translate:`0 ${-14*u}px`},{translate:"0 0"},{translate:`0 ${-5*u}px`},{translate:"0 0"}],{duration:520,delay:i*90,easing:OUT}));
 const c=e.target.closest(".gst,.plq");if(c){const P=c.parentNode,N=[...P.querySelectorAll(".node")].filter(n=>+n.dataset.n>=L),G=P.querySelector(".gst");N.forEach((n,i)=>{n.animate([{translate:"0 0"},{translate:`0 ${-9*u}px`},{translate:"0 0"}],{duration:260,delay:i*85,easing:OUT});setTimeout(()=>cur=="home"&&SFX.play("pop"+(i+1),.5),i*85+60)});G.animate([{scale:"1 1"},{scale:"1.05 .94"},{scale:".97 1.06"},{scale:"1 1"}],{duration:380,delay:N.length*85,easing:OUT})}});

/* ================= MATCH */
const C=7,R=8,hole=(r,c)=>(r==0||r==R-1)&&(c==0||c==C-1),MOVES=18,GOAL={0:18,1:15};let cell,G,goal,shown,moves,busy,arm,sel,seed=+(Q.get("seed")||20270107),gen=0,chain=0,pend=null,idle;
const COL=["#ff3a3a","#7ed321","#7a3a1e","#ffd21f","#2277ff"],rnd=()=>((seed=(seed*16807)%2147483647)-1)/2147483646;
const disarm=()=>{arm=null;$$(".help").forEach(e=>e.classList.remove("arm"))};
function matchFit(){const hud=$("#m-hud"),B=$("#board"),H=$("#helps");let tb;
 if(mode=="ph"){const top=Math.round(16*Math.max(.7,u)),hh=Math.round(84*Math.max(.86,u)),bot=32*u+86*u;cell=Math.floor(Math.min((vw-28)/C,(vh-top-hh-bot-26)/R)*2)/2;const bh=cell*R;px(hud,{left:14,top,width:vw-28,height:hh});hud.style.flexDirection="row";const y=top+hh+(vh-top-hh-bot-bh)*.5;px(B,{left:(vw-cell*C)/2,top:y});px(H,{left:0,right:0,width:vw,bottom:30*u,gap:26*u});H.style.flexDirection="row";H.style.top="auto";tb=vh-158*u}
 else if(mode=="ipp"){const k=u/1.32;cell=Math.floor(Math.min((vw-110)/C,(vh-340*k)/R));px(hud,{left:(vw-cell*C)/2,top:26*k,width:cell*C,height:106*k});hud.style.flexDirection="row";const y=132*k+(vh-274*k-cell*R)/2;px(B,{left:(vw-cell*C)/2,top:y});px(H,{left:0,right:0,width:vw,bottom:38*k,gap:46*k});H.style.flexDirection="row";H.style.top="auto";tb=vh-190*k}
 else{const k=u/1.08;cell=Math.floor((vh-Math.max(34,64*k))/R);const bw=cell*C,x=(vw-bw)/2,w=176*k;px(hud,{left:x/2-w/2-4,top:(vh-330*k)/2,width:w,height:330*k});hud.style.flexDirection="column-reverse";px(B,{left:x,top:(vh-cell*R)/2-2});px(H,{width:90*k,left:x+bw+x/2-45*k,top:(vh-4*76*k-3*30*k)/2-4,gap:30*k});H.style.right="auto";H.style.bottom="auto";H.style.flexDirection="column";tb=vh-96*k}
 stage(tb,0,false);
 const v=mode=="ipl";px($("#goals"),{flexDirection:v?"column":"row",gap:v?8*u:20*u});px($(".moves"),{width:v?"auto":104*u,height:v?96*u:"auto",flex:"none"});
 px(B,{width:cell*C,height:cell*R});field();$("#tiles").style.clipPath=`path("M${outline().map(p=>(p[0]*cell).toFixed(1)+" "+(p[1]*cell).toFixed(1)).join("L")}Z")`;
 if(G)for(const t of G.flat())if(t?.e){t.e.getAnimations().forEach(a=>a.finish());px(t.e,{width:cell,height:cell});put(t)}}
function match(){gen++;busy=false;sel=null;pend=null;chain=0;disarm();moves=MOVES;goal={...GOAL};shown={...GOAL};G=null;$("#tiles").innerHTML="";matchFit();G=[];
 do{for(let r=0;r<R;r++){G[r]=[];for(let c=0;c<C;c++)G[r][c]=hole(r,c)?null:{k:(r==5&&c==4)||(r==2&&c==5)?-1:Math.floor(rnd()*5)}}}while(runs().size||count()<7||!even());
 for(let r=0;r<R;r++)for(let c=0;c<C;c++)if(G[r][c])G[r][c]=mk(r,c,Math.max(0,G[r][c].k));
 sp(G[5][4],"bag");sp(G[2][5],"bomb");$("#moves").textContent=moves;$("#goals").innerHTML=Object.entries(goal).map(([k,n])=>`<div class="goal" data-k="${k}"><img src="img/p${k}.webp" alt=""><b>${n}</b></div>`).join("");badges();rest()}
const even=()=>{const n=[0,0,0,0,0];G.flat().forEach(t=>t&&t.k>=0&&n[t.k]++);return Math.max(...n)-Math.min(...n)<3};
/* every ordinary swap that makes a row, with how many wanted pieces it takes */
function swaps(){const o=[];for(let r=0;r<R;r++)for(let c=0;c<C;c++)for(const[dr,dc]of[[0,1],[1,0]]){const a=G[r][c],b=G[r+dr]?.[c+dc];if(!a||!b||a.k<0||b.k<0||a.k==b.k)continue;G[r][c]=b;G[r+dr][c+dc]=a;const h=runs();if(h.size)o.push([a,b,[...h.keys()].reduce((n,t)=>n+(goal[t.k]>0?3:1),0)]);G[r][c]=a;G[r+dr][c+dc]=b}return o}
const count=()=>swaps().length;
/* nobody has touched the board for a while: a good pair leans towards each other */
function rest(){clearTimeout(idle);const g=gen;idle=setTimeout(()=>{if(cur!="match"||g!=gen)return;if(!busy&&!sheetOn&&!arm&&!sel){const s=swaps().sort((x,y)=>y[2]-x[2])[0];if(s){const[a,b]=s,dx=(b.c-a.c)*cell*.12,dy=(b.r-a.r)*cell*.12;[[a,1],[b,-1]].forEach(([t,k])=>t.e.firstChild.animate([{translate:"0 0"},{translate:`${dx*k}px ${dy*k}px`},{translate:"0 0"}],{duration:420,iterations:2,easing:"ease-in-out"}))}}rest()},4200)}
/* fewer than three moves left: the board is gathered and dealt again */
async function deal(g){if(goal[0]+goal[1]==0||count()>=3)return;const T=G.flat().filter(t=>t&&!t.s);let K=T.map(t=>t.k),q=0;do{for(let i=K.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[K[i],K[j]]=[K[j],K[i]]}T.forEach((t,i)=>t.k=K[i])}while((runs().size||count()<5)&&++q<400);const m=`translate(${(C-1)/2*cell}px,${(R-1)/2*cell}px) scale(.5)`;SFX.play("whoosh",.8);await Promise.all(T.map(t=>fin(t.e.animate([{transform:at(t.r,t.c)},{transform:m}],{duration:220,easing:IN,fill:"forwards"}))));if(g!=gen)return;T.forEach(t=>{t.e.firstChild.src=`img/t${t.k}.webp`;stop(t.e);mv(t,300,OUT,m)});await wait(300)}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.fill()}
function field(){const k=Math.min(3,devicePixelRatio||2),f=$("#field"),pad=34,w=cell*C+pad*2,h=cell*R+pad*2;f.width=w*k;f.height=h*k;px(f,{width:w,height:h,left:-pad,top:-pad});const g=f.getContext("2d");g.scale(k,k);g.translate(pad,pad);
 const P=outline(),path=(e,rad,fill)=>{g.beginPath();const N=P.length,q=P.map((p,i)=>{const a=P[(i-1+N)%N],b=P[(i+1)%N],d1=[Math.sign(p[0]-a[0]),Math.sign(p[1]-a[1])],d2=[Math.sign(b[0]-p[0]),Math.sign(b[1]-p[1])];return[p[0]*cell+(d1[1]+d2[1])*e,p[1]*cell-(d1[0]+d2[0])*e]});g.moveTo((q[0][0]+q[N-1][0])/2,(q[0][1]+q[N-1][1])/2);q.forEach((p,i)=>g.arcTo(p[0],p[1],q[(i+1)%N][0],q[(i+1)%N][1],rad));g.closePath();g.fillStyle=fill;g.fill()};
 g.save();g.shadowColor="rgba(8,48,80,.42)";g.shadowBlur=9*k;g.shadowOffsetY=6*k;path(8,15,"#24407c");g.restore();
 const gr=g.createLinearGradient(0,-6,0,h);gr.addColorStop(0,"#ffffff");gr.addColorStop(.6,"#e8f1fb");gr.addColorStop(1,"#b9cfea");path(6.5,14,gr);path(1.8,10,"#24407c");path(.4,9,"#3a568a");
 for(let r=0;r<R;r++)for(let c=0;c<C;c++)if(!hole(r,c)){g.fillStyle=(r+c)%2?"#4f6ea0":"#577aae";rr(g,c*cell+.8,r*cell+.8,cell-1.6,cell-1.6,7)}}
function outline(){const E=new Map,k=(x,y)=>x+","+y,f=(r,c)=>r>=0&&c>=0&&r<R&&c<C&&!hole(r,c);for(let r=0;r<R;r++)for(let c=0;c<C;c++)if(f(r,c)){if(!f(r-1,c))E.set(k(c,r),[c+1,r]);if(!f(r,c+1))E.set(k(c+1,r),[c+1,r+1]);if(!f(r+1,c))E.set(k(c+1,r+1),[c,r+1]);if(!f(r,c-1))E.set(k(c,r+1),[c,r])}
 const s=[...E.keys()][0].split(",").map(Number),o=[];let p=s;do{o.push(p);p=E.get(k(...p))}while(p[0]!=s[0]||p[1]!=s[1]);const N=o.length;return o.filter((p,i)=>{const a=o[(i-1+N)%N],b=o[(i+1)%N];return(a[0]!=b[0])&&(a[1]!=b[1])})}
const at=(r,c)=>`translate(${c*cell}px,${r*cell}px)`;
function mk(r,c,k){const e=document.createElement("div");e.className="t";px(e,{width:cell,height:cell,transform:at(r,c)});e.innerHTML=`<img src="img/t${k}.webp" alt="">`;$("#tiles").append(e);return{k,e,r,c}}
function sp(t,s){t.s=s;t.k=-1;t.e.firstChild.src=`img/t-${s}.webp`}
const put=t=>t.e.style.transform=at(t.r,t.c);
const mv=(t,ms,ease,from)=>{const a=t.e.animate([{transform:from??at(t.r,t.c)},{transform:at(t.r,t.c)}],{duration:ms,easing:ease});put(t);return fin(a)};
function runs(){const hit=new Map;const scan=(a)=>{let i=0;while(i<a.length){let j=i+1;while(j<a.length&&a[i]&&a[j]&&a[i].k>=0&&a[j].k==a[i].k)j++;if(a[i]&&a[i].k>=0&&j-i>=3)for(let q=i;q<j;q++)hit.set(a[q],Math.max(hit.get(a[q])??0,j-i));i=j}};for(let r=0;r<R;r++)scan(G[r]);for(let c=0;c<C;c++)scan(G.map(x=>x[c]));return hit}
function swap(a,b){const[r,c]=[a.r,a.c],A=at(a.r,a.c),B=at(b.r,b.c);[a.r,a.c,b.r,b.c]=[b.r,b.c,r,c];G[a.r][a.c]=a;G[b.r][b.c]=b;a.e.style.zIndex=2;b.e.style.zIndex=1;return Promise.all([mv(a,140,OUT,A),mv(b,140,OUT,B)])}
function area(t,s){const o=[];for(let r=0;r<R;r++)for(let c=0;c<C;c++){const g=G[r][c];if(g&&(s=="bag"?r==t.r:s=="bomb"?Math.abs(r-t.r)<2&&Math.abs(c-t.c)<2:g==t))o.push(g)}return o}
/* blast: a white flash, a ring, and the neighbours are pushed for a moment */
function blast(t,s){const B=$("#tiles"),X=(t.c+.5)*cell,Y=(t.r+.5)*cell,mkf=(w,h,st)=>{const e=document.createElement("i");e.className="fl";px(e,{width:w,height:h,left:X-w/2,top:Y-h/2,...st});B.append(e);return e},gone=(a,e)=>fin(a).then(()=>e.remove());SFX.play(s=="bomb"?"bomb":s=="bag"?"rocket":"crate",s=="bag"?.8:.9);buzz(s=="bomb"?[18,20,26]:14);
 if(s=="bag"){const e=mkf(cell*C*2,cell*.9,{borderRadius:"99px",background:"linear-gradient(rgba(255,255,255,0),#fff 35%,#fff 65%,rgba(255,255,255,0))"});gone(e.animate([{transform:"scale(.01,.5)",opacity:1},{transform:"scale(1,1)",opacity:1,offset:.4},{transform:"scale(1,.1)",opacity:0}],{duration:300,easing:OUT}),e)}
 else{const z=cell*(s=="bomb"?3.5:1.8),e=mkf(z,z,{background:"radial-gradient(closest-side,#fff 30%,rgba(255,240,190,.9) 60%,rgba(255,210,90,0))"}),q=mkf(z,z,{border:cell*.16+"px solid #fff"});gone(e.animate([{transform:"scale(.3)",opacity:1},{transform:"scale(1)",opacity:1,offset:.25},{transform:"scale(1.05)",opacity:0}],{duration:280,easing:OUT}),e);gone(q.animate([{transform:"scale(.2)",opacity:1},{transform:"scale(1.35)",opacity:0}],{duration:380,easing:OUT}),q)}
 for(const g of G.flat())if(g&&g!=t){const dx=g.c-t.c,dy=g.r-t.r,d=Math.hypot(dx,dy);if(d<3)g.e.firstChild.animate([{translate:"0 0"},{translate:`${dx/d*7*u}px ${dy/d*7*u}px`,offset:.3},{translate:"0 0"}],{duration:240,easing:OUT})}}
const spend=()=>{moves--;$("#moves").textContent=moves;$("#moves").animate([{scale:1.18},{scale:1}],{duration:160})};
const unsel=()=>{sel?.e.classList.remove("sel");sel=null};
async function turn(a,b){if(busy)return;const g=gen;busy=true;chain=0;unsel();SFX.play("swap",.6);const go1=swap(a,b);let set=new Set;const h=runs();if(h.size||a.s||b.s)spend();await go1;if(g!=gen)return;for(const t of[a,b])if(t.s){blast(t,t.s);area(t,t.s).forEach(x=>set.add(x));t.used=true}if(!h.size&&!set.size){SFX.play("nope",.7);await swap(a,b);if(g==gen)free();return}await cascade(set,a,g);if(g!=gen)return;await deal(g);if(g==gen)free(true)}
async function fire(t,s,paid){const g=gen;busy=true;chain=0;unsel();if(paid)spend();blast(t,s);t.used=true;await cascade(new Set([t,...area(t,s)]),null,g);if(g!=gen)return;await deal(g);if(g==gen)free(true)}
/* the board rests: a swipe made while things were still falling is played now */
function free(check){busy=false;rest();if(check&&end())return;const p=pend;pend=null;if(!p||performance.now()-p.t>1100)return;const a=G[p.r]?.[p.c],b=G[p.r+p.dr]?.[p.c+p.dc];if(a&&b)turn(a,b)}
async function cascade(set,lead,g){for(;;){const h=runs();let born=null;for(const[t,n]of h){set.add(t);if(n>3&&!born)born=[(h.has(lead)?lead:t),n>4?"bomb":"bag"]}if(!set.size)break;
  for(const t of set)if(t.s&&!t.used){t.used=true;blast(t,t.s);area(t,t.s).forEach(x=>set.add(x))}
  if(h.size){SFX.pop(++chain);buzz(8);if(chain>=3)say(chain>4?"Шедевр!":chain>3?"Объедение!":"Вкусно!")}
  let i=0,home=0;for(const t of set){if(born&&born[0]==t){sp(t,born[1]);SFX.play("made",.8);t.e.animate([{transform:at(t.r,t.c)+" scale(.5)"},{transform:at(t.r,t.c)}],{duration:190,easing:POP});continue}G[t.r][t.c]=null;if(t.k==0)done("berry");if(goal[t.k]>0){goal[t.k]--;fly(t,i++,()=>++home==i)}if(set.size<16||i%2)burst(t,set.size>9?4:6);t.e.style.zIndex=3;t.e.style.transform=at(t.r,t.c)+" scale(0)";fin(t.e.animate([{transform:at(t.r,t.c)+" scale(1)"},{transform:at(t.r,t.c)+" scale(1.14)",offset:.35},{transform:at(t.r,t.c)+" scale(0)"}],{duration:150})).then(()=>t.e.remove())}
  set=new Set;lead=null;await wait(100);if(g!=gen)return;const fs=[],ts=new Map;
  const dr=(t,d,from,fade)=>{fs.push(drop(t,d,from,fade));ts.set(d,(ts.get(d)||0)+1)};
  for(let c=0;c<C;c++){let r=R-1;while(hole(r,c))r--;let w=r;const top=hole(0,c)?1:0;for(;r>=top;r--)if(G[r][c]){const t=G[r][c];if(w!=r){G[w][c]=t;G[r][c]=null;t.r=w;dr(t,w-r)}w--}for(let n=1,q=w-top+1;w>=top;w--,n++){const t=mk(w,c,Math.floor(rnd()*5));G[w][c]=t;t.e.style.transform=at(top-n,c);dr(t,q,at(w-q,c),true)}}
  ts.forEach((n,d)=>setTimeout(()=>{if(g==gen&&cur=="match")SFX.play("land",Math.min(.5,.12*n))},(fall(d)+110)*.72));
  await Promise.all(fs);if(g!=gen)return}}
const fall=d=>90+105*Math.sqrt(d);
function drop(t,d,from,fade){const f=from??at(t.r-d,t.c),T=at(t.r,t.c);const a=t.e.animate([{transform:f,opacity:fade?0:1,easing:FALL},{opacity:1,offset:.3},{transform:T,offset:.72},{transform:T+` translateY(${cell*.05}px) scale(1.06,.91)`,offset:.84},{transform:T,opacity:1}],{duration:fall(d)+110});put(t);return fin(a)}
function burst(t,n){const B=$("#tiles");for(let i=0;i<n;i++){const s=document.createElement("i"),z=cell*(.1+Math.random()*.14);s.className="sh";px(s,{width:z,height:z,left:(t.c+.5)*cell-z/2,top:(t.r+.5)*cell-z/2,background:`radial-gradient(circle at 35% 30%,#fff,${COL[t.k]??"#fff"} 45%)`});B.append(s);const a=i/n*6.3+Math.random(),d=cell*(.5+Math.random()*.55);fin(s.animate([{transform:"scale(1)"},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px) scale(1)`,offset:.55},{transform:`translate(${Math.cos(a)*d*1.15}px,${Math.sin(a)*d+cell*.45}px) scale(0)`}],{duration:380,easing:OUT,fill:"forwards"})).then(()=>s.remove())}}
function say(w){const e=$("#say");e.textContent=w;stop(e);e.animate([{opacity:0,transform:"translate(-50%,-50%) scale(.5)"},{opacity:1,transform:"translate(-50%,-50%) scale(1.06)",offset:.18},{opacity:1,transform:"translate(-50%,-50%)",offset:.3},{opacity:1,transform:"translate(-50%,-54%)",offset:.75},{opacity:0,transform:"translate(-50%,-75%)"}],{duration:900,easing:"ease-out"})}
/* one smooth curve, sampled; the thing is small long before it arrives, and comes in from "via" (px beside the target) */
function flyImg(src,A,B,z0,z1,delay,end,via){const e=new Image;e.className="fly";e.src=src;e.width=z0;e.height=z0;e.style.objectFit="contain";document.body.append(e);const s=z1/z0,dx=B[0]-A[0],dy=B[1]-A[1],P=[A,[A[0]+dx*.12-(via?0:70*(dx>0?1:-1)),A[1]+dy*.3-(via?20:0)],via?[B[0]+via[0],B[1]+via[1]]:[B[0]-dx*.15,B[1]-Math.abs(dy)*.4],B],N=16,K=[];
 for(let i=0;i<=N;i++){const t=i/N,m=1-t,q=[0,1].map(a=>m*m*m*P[0][a]+3*m*m*t*P[1][a]+3*m*t*t*P[2][a]+t*t*t*P[3][a]),h=Math.min(1,t/.72),k=1+(s-1)*h*h*(3-2*h)+.1*Math.sin(Math.PI*Math.min(1,t/.3));K.push({transform:`translate(${q[0]-z0/2}px,${q[1]-z0/2}px) scale(${k})`})}
 e.style.transform=K[0].transform;fin(e.animate(K,{duration:540,delay,easing:"cubic-bezier(.35,0,.55,1)",fill:"forwards"})).then(()=>{const on=e.isConnected;e.remove();if(on)end?.()})}
const mid=e=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]};
function fly(t,i,end){const g=$(`.goal[data-k="${t.k}"]`),k=t.k,n0=gen;if(!g)return;const b=$("#board").getBoundingClientRect();flyImg(`img/t${k}.webp`,[b.left+(t.c+.5)*cell,b.top+(t.r+.5)*cell],mid(g.firstChild),cell,46*u,i*55,()=>{if(n0!=gen||cur!="match")return;const n=shown[k]=Math.max(goal[k],shown[k]-1),q=g.lastChild;if(!n)SFX.play("star1",.55);else if(end())SFX.play("pop",.4);q.textContent=n||"✓";g.classList.toggle("ok",!n);g.animate([{transform:"scale(1.15)"},{transform:"none"}],{duration:120})},mode=="ipl"?[40*u,(g.nextSibling?-104:104)*u]:[0,105*u])}
/* the goals are met: the whole board hops for joy, then the win; the moves are over: five more, nobody loses here */
function end(){if(cur!="match")return true;const g=gen;
 if(goal[0]+goal[1]==0){busy=true;clearTimeout(idle);done("match");setTimeout(()=>{if(g!=gen||cur!="match")return;SFX.tune("yay");buzz([30,50,30,50,60]);for(const t of G.flat())if(t)t.e.firstChild.animate([{translate:"0 0"},{translate:`0 ${-cell*.3}px`,easing:"ease-in"},{translate:"0 0"}],{duration:380,delay:(t.c+R-t.r)*38,easing:"ease-out"})},240);setTimeout(()=>{if(g==gen&&cur=="match")go("win")},1350);return true}
 if(moves<=0){moves+=5;$("#moves").textContent=moves;$("#moves").animate([{scale:1},{scale:1.5},{scale:1}],{duration:420,easing:OUT});SFX.play("made",.8);say("+5 ходов")}return false}
{let d=null;const B=$("#board"),cellAt=e=>{const r=B.getBoundingClientRect();return[Math.floor((e.clientY-r.top)/cell),Math.floor((e.clientX-r.left)/cell)]};
 B.addEventListener("pointerdown",e=>{if(!e.isPrimary||!G||going)return;rest();const[r,c]=cellAt(e),t=G[r]?.[c];pend=null;if(busy){d=hole(r,c)?null:[e.clientX,e.clientY,null,r,c];return}if(!t)return;
  if(arm){const s=arm;disarm();LEFT[s]--;badges();d=null;fire(t,s,false);return}
  if(sel&&Math.abs(sel.r-t.r)+Math.abs(sel.c-t.c)==1){d=null;turn(sel,t);return}unsel();sel=t;t.e.classList.add("sel");SFX.play("tap",.6);d=[e.clientX,e.clientY,t,r,c]});
 B.addEventListener("pointermove",e=>{if(!d||!e.isPrimary)return;const x=e.clientX-d[0],y=e.clientY-d[1];if(Math.max(Math.abs(x),Math.abs(y))<cell*.3)return;const h=Math.abs(x)>Math.abs(y),dr=h?0:Math.sign(y),dc=h?Math.sign(x):0,[,,t,r,c]=d;d=null;if(busy||!t){if(busy)pend={r,c,dr,dc,t:performance.now()};else{const a=G[r]?.[c],b=G[r+dr]?.[c+dc];if(a&&b)turn(a,b)}return}const n=G[t.r+dr]?.[t.c+dc];if(n)turn(t,n)});
 addEventListener("pointerup",()=>{if(d&&!busy&&d[2]?.s&&G?.[d[3]]?.[d[4]]==d[2])fire(d[2],d[2].s,true);d=null});addEventListener("pointercancel",()=>d=null);
 $$(".help[data-h]").forEach(b=>b.addEventListener("click",()=>{const h=b.dataset.h;if(!LEFT[h]){SFX.play("nope",.7);b.animate([{translate:"0 0"},{translate:"-5px 0"},{translate:"5px 0"},{translate:"0 0"}],{duration:220});return}const on=arm!=h;disarm();unsel();rest();if(on){arm=h;b.classList.add("arm")}}))}

/* ================= TOWER. Places and widths are kept in shares of a whole layer, so the screen may turn in the middle of a game */
let T,raf;const TOP=12,SEC=620;
function towerFit(){const k=mode=="ph"?.88*Math.min(1,vh/800):mode=="ipp"?1.24*u/1.32:.9*Math.min(1.15,vh/690),w=220*k,h=Math.round(w*178/660),foot=mode=="ph"?100*Math.min(1,vh/800):mode=="ipp"?140:62*Math.min(1,vh/690);
 Object.assign(T,{w,h,k,sy:vh-foot});const pw=w*1.24;px($("#plate"),{width:pw,bottom:foot-6*k,left:0});px($("#psh"),{width:pw*.95,height:pw*.13,bottom:foot-14*k,left:0});T.base=foot-6*k+pw*220/560-3*k;$("#layers").innerHTML="";T.L.forEach((l,i)=>l.e=strip(l.x,l.w,l.off,l.r,i));
 if(mode=="ph"){px($("#t-chip"),{left:34*u,top:24*u});px($("#t-gear"),{right:16,top:18*u})}else{const m=Math.min(1,u);px($("#t-chip"),{left:48*m,top:30*m});px($("#t-gear"),{right:28*m,top:26*m})}cam(false)}
function tower(){cancelAnimationFrame(raf);[$("#stage"),$("#layers"),$("#sw"),$("#cam")].forEach(stop);$("#cam").style.transformOrigin="";T={n:0,L:[],t:480,last:0,drop:false,row:0,slow:1,tn:0};
 for(const[x,r]of[[0,6],[.014,2],[-.009,0],[.009,1],[0,4],[-.014,3]])T.L.push({x,w:1,off:0,r});T.n=T.L.length;$("#t-n").textContent=T.n;towerFit();next(true);loop(performance.now())}
function loop(now){if(cur!="tower")return;raf=requestAnimationFrame(loop);const dt=Math.min(40,now-(T.last||now));T.last=now;if(!still&&!sheetOn)T.t+=dt/T.slow;if(T.drop||!T.lw)return;swing()}
function swing(){T.sx=Math.sin(T.t/SEC)*Math.min((vw-T.lw)/2-8,T.w*.72);$("#swing").style.transform=`translateX(${T.sx}px) rotate(${Math.cos(T.t/SEC)*1.1}deg)`}
const row=(e,r,w,off)=>px(e,{width:w*T.w,height:T.h,backgroundSize:`${T.w}px ${T.h*8}px`,backgroundPosition:`${-off*T.w}px ${-r*T.h}px`});
function strip(x,w,off,r,n){const e=document.createElement("div");e.className="ly";row(e,r,w,off);px(e,{left:(x-w/2)*T.w,bottom:T.base+n*(T.h-1)});$("#layers").append(e);return e}
const topY=()=>T.base+T.n*(T.h-1),last=()=>T.L[T.L.length-1];
function cam(anim=true){const lim=vh*(mode=="ipl"?.69:.6);T.cam=Math.max(0,topY()-lim);$("#cam").classList.toggle("mv",anim&&!still);$("#cam").style.transform=`translateY(${T.cam}px)`;stage(T.sy,T.cam,anim)}
/* miss = the side (-1, 1) a layer was lost on: the next tray comes down on the other one, already on its way to the tower */
function next(first,miss){stop($("#sw"));T.ready=performance.now()+(still?0:first?300:190);if(miss)T.t=SEC*(miss<0?Math.PI/2+.35:Math.PI*1.5+.35);T.r=[5,7,0,2,1,4,6,3][(T.n-6+16)%8];const H=$("#held"),w=last().w;H.innerHTML="";const e=document.createElement("div");e.className="ly";row(e,T.r,w,(1-w)/2);H.append(e);const lw=T.lw=T.w*1.22,lh=lw*420/643,tp=mode=="ph"?Math.min(104,vh*.1):mode=="ipp"?120:14*Math.min(1,vh/690);px($("#sw>img"),{width:lw,top:tp});T.hy=tp+lh*.83;px(e,{left:-w*T.w/2,top:T.hy-T.h});swing();T.drop=false;if(!still)$("#sw").animate([{transform:`translateY(${-vh*.5}px)`},{transform:"none"}],{duration:first?420:260,easing:"cubic-bezier(.2,1.15,.4,1)"})}
/* the whole layer falls as it is; only where it touches the tower is it cut, and only then the number changes */
$("#stage").addEventListener("pointerdown",async e=>{if(!T||T.drop||performance.now()<T.ready||!e.isPrimary||cur!="tower"||going||sheetOn||still)return;const t=T,tn=T.tn,ok4=()=>T==t&&T.tn==tn&&cur=="tower";T.drop=true;const top=last(),x=T.sx/T.w,w=top.w,off=(1-w)/2,d=x-top.x,ok=Math.abs(d)<.045,thin=w<=.6&&w-Math.abs(d)<.4&&Math.abs(d)<w*.45,touch=Math.abs(d)<w*.94,miss=!ok&&!thin&&w-Math.abs(d)<.4,S=$("#sw");
 const hang=new DOMMatrix(getComputedStyle(S).transform).m42;$("#held").innerHTML="";SFX.play("tick",.5);
 S.animate([{transform:`translateY(${hang}px)`,transformOrigin:"0 0"},{transform:`translateY(${hang+10*u}px) rotate(${d<0?4:-4}deg)`,offset:.22},{transform:`translateY(${-vh*.6}px)`}],{duration:380,easing:"ease-in",fill:"forwards"});
 const f=strip(x,w,off,T.r,T.n);f.style.zIndex=5;const fl=Math.max(20,vh-T.hy-topY()+T.cam-hang),ms=150+Math.sqrt(fl)*9;
 if(miss){const sd1=d<0?-1:1;T.row=0;T.slow=Math.min(1.7,T.slow*1.2);f.style.transformOrigin=d<0?"30% 100%":"70% 100%";const sd=d<0?-1:1;fin(f.animate(touch?[{transform:`translateY(${-fl}px)`,easing:"cubic-bezier(.5,0,1,.75)"},{transform:"none",offset:.4,easing:"ease-in"},{transform:`translate(${sd*(w-Math.abs(d))*T.w*.9}px,${T.h*.5}px) rotate(${sd*24}deg)`,offset:.6,easing:"ease-in"},{transform:`translate(${sd*(w-Math.abs(d)+.35)*T.w}px,${vh*.9}px) rotate(${sd*80}deg)`}]:[{transform:`translateY(${-fl}px)`},{transform:`translate(${sd*30}px,${vh*.8}px) rotate(${sd*40}deg)`}],{duration:touch?ms*2.5:700,easing:touch?"linear":IN,fill:"forwards"})).then(()=>f.remove());setTimeout(()=>{if(ok4()){SFX.play("flop");buzz([40,30,60])}},touch?ms:260);await wait(touch?ms+330:560);if(ok4())next(false,sd1);return}
 await fin(f.animate([{transform:`translateY(${-fl}px)`},{transform:"none"}],{duration:ms,easing:"cubic-bezier(.5,0,1,.75)"}));if(!ok4())return;f.remove();
 let nx=top.x,nw=w,no=off;
 if(thin&&!ok){nx=x;T.row=0;T.slow=1;SFX.lay(0);buzz(10)}
 else if(!ok){T.slow=1;nw=w-Math.abs(d);nx=top.x+d/2;no=off+(d<0?-d:0);const cw=Math.abs(d),c=strip(d<0?nx-nw/2-cw/2:nx+nw/2+cw/2,cw,d<0?off:off+nw,T.r,T.n);c.style.zIndex=4;c.style.transformOrigin=d<0?"100% 100%":"0 100%";/* down by one curve from the first frame, aside and over at an even pace */
  const o={duration:640,fill:"forwards"};c.animate([{transform:"none"},{transform:`translateX(${(d<0?-1:1)*78*u}px) rotate(${d<0?-125:125}deg)`}],o);fin(c.animate([{translate:"0 0"},{translate:`0 ${Math.max(vh*.75,420)}px`}],{...o,easing:"cubic-bezier(.4,0,.9,.55)"})).then(()=>c.remove());T.row=0;SFX.lay(0);SFX.play("crumb",1,1,.05);buzz(10)}
 else{T.row++;T.slow=1;if(nw<1){nw=Math.min(1,nw+.05);no=(1-nw)/2}SFX.lay(T.row);buzz([12,24,14])}
 const s=strip(nx,nw,no,T.r,T.n);T.L.push({x:nx,w:nw,off:no,r:T.r,e:s});T.n++;
 $("#t-n").textContent=T.n;$("#t-chip b").animate([{scale:1.2},{scale:1}],{duration:160});s.animate([{transform:"scale(1.05,.84)"},{transform:"scale(.985,1.05)",offset:.5},{transform:"none"}],{duration:220,easing:OUT});$("#layers").animate([{translate:"0 0"},{translate:`0 ${4*u}px`},{translate:"0 0"}],{duration:170});
 /* exact: a soft band of light along the joint */
 if(ok){const g=document.createElement("i"),gh=T.h*.62;px(g,{position:"absolute",zIndex:6,left:(nx-nw/2)*T.w,width:nw*T.w,height:gh,bottom:T.base+(T.n-1)*(T.h-1)-gh/2,borderRadius:"50%",background:"radial-gradient(closest-side,rgba(255,252,235,.95),rgba(255,246,205,.55) 45%,rgba(255,240,190,0))"});$("#layers").append(g);fin(g.animate([{opacity:.9,transform:"scaleX(.55)"},{opacity:.8,transform:"none",offset:.35},{opacity:0,transform:"scaleY(.6)"}],{duration:340,easing:"ease-out",fill:"forwards"})).then(()=>g.remove());for(let i=0;i<7;i++){const q=new Image;q.src="img/spark.webp";px(q,{position:"absolute",zIndex:7,width:30*u,left:(nx-nw/2+nw*i/6)*T.w-15*u,bottom:topY()-T.h*.4});$("#layers").append(q);fin(q.animate([{transform:"scale(.2)",opacity:1},{transform:`translateY(${-34-22*(i%3)}px) scale(1)`,opacity:0}],{duration:520,easing:OUT,fill:"forwards"})).then(()=>q.remove())}}
 if(T.n>=TOP){T.over=true;done("tower");crown();return}
 cam();await wait(120);if(ok4())next()});
/* the last layer: the camera steps back until the whole cake stands on the table, a strawberry comes down, one hop, then the win */
async function crown(){const t=T,live=()=>T==t&&cur=="tower",z=T.h*1.15,l=last(),e=new Image;far(true);
 e.src="img/p0.webp";px(e,{position:"absolute",zIndex:8,height:z,width:z*258/320,left:l.x*T.w-z*258/640,bottom:topY()-T.h*.1,transformOrigin:"50% 100%"});$("#layers").append(e);
 await fin(e.animate([{transform:`translateY(${-vh*.6/T.far}px)`,easing:"cubic-bezier(.5,0,1,.7)"},{transform:"none",offset:.62},{transform:"scale(1.1,.82)",offset:.8},{transform:"none"}],{duration:420,delay:130,fill:"backwards"}));if(!live())return;
 SFX.tune("yay");buzz([30,50,30,50,60]);for(let i=0;i<9;i++){const q=new Image,a=Math.PI*(1+i/8),d=(66+16*(i%2))*u/T.far,s=34*u/T.far;q.src="img/spark.webp";px(q,{position:"absolute",zIndex:9,width:s,left:l.x*T.w-s/2,bottom:topY()+z*.4-s/2});$("#layers").append(q);fin(q.animate([{transform:"scale(.3)",opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px) scale(1)`,opacity:1,offset:.55},{transform:`translate(${Math.cos(a)*d*1.15}px,${Math.sin(a)*d*1.1}px) scale(.3)`,opacity:0}],{duration:620,easing:OUT,fill:"forwards"})).then(()=>q.remove())}
 const Y=$("#layers");Y.style.transformOrigin=`0 ${-T.base}px`;Y.animate([{transform:"none"},{transform:"scale(1.03,.965)",offset:.16,easing:"ease-out"},{transform:`translateY(${-20*u/T.far}px) scale(.99,1.015)`,offset:.5,easing:"ease-in"},{transform:"scale(1.025,.97)",offset:.8},{transform:"none"}],{duration:520});
 await wait(520+460);if(live())go("win")}
/* plate, twelve layers and the strawberry in four fifths of the height */
function far(anim){const f=vh-T.sy,H=topY()+T.h*1.05-f,k=T.far=Math.min(1,(vh*(vh<500?.74:.8)-Math.max(0,f-60)*.3)/H),C=$("#cam"),from=C.style.transform;T.cam=0;C.classList.remove("mv");C.style.transformOrigin=`0 ${-f}px`;C.style.transform=`translateY(0px) scale(${k})`;if(anim&&!still)C.animate([{transform:from+" scale(1)"},{transform:C.style.transform}],{duration:460,easing:OUT});stage(T.sy,0,anim)}
function towerTurn(){stop($("#sw"));towerFit();if(T.over){$("#held").innerHTML="";$("#swing").style.transform="translateY(-200vh)";far(false);return}T.tn++;next()}

/* ================= WIN and GIFT */
const pop=(e,d,from="scale(.3)")=>e.animate([{opacity:0,transform:from},{opacity:1,offset:.5},{opacity:1,transform:"none"}],{duration:320,delay:d,easing:POP,fill:"backwards"});
function lay2(S,I){const c=$(S+" .col"),[f0,w0,cx,top]=I,ky=vh/{ph:844,ipl:690,ipp:1100}[mode],foot=f0*ky,w=w0*Math.min(1.15,ky,vw/{ph:360,ipl:1000,ipp:760}[mode]);stage(foot,0,!!cur&&cur!="home");c.style.setProperty("--cx",cx*vw+"px");const p=c.querySelector(".prize"),H=w*1100/1084;px(p,{left:top.px*vw,width:w,top:foot-H});const rz=Math.max(vw,vh)*1.9;px($("#rays"),{left:top.px*vw,top:foot-H*.55,width:rz,height:rz,margin:`${-rz/2}px 0 0 ${-rz/2}px`});$("#rc").style.height=foot-Math.max(SC[mode][0],vw/3200)*126+"px";[...c.children].filter(e=>e!=p).forEach((e,i)=>e.style.top=top.y[i]*ky+"px");return[top.px*vw,foot-H*.6]}
const winFit=()=>lay2("#win",{ph:[568,252,.5,{px:.5,y:[58,116,vh<720?619:636,706]}],ipp:[790,420,.5,{px:.5,y:[64,144,892,972]}],ipl:[600,412,.3,{px:.69,y:[118,178,366,452]}]}[mode]);
function win(){const S="#win";winFit();const c=[$(S+" h1"),$(S+" .stars"),$(S+" .prize"),$(S+" .bar"),$(S+" .btn")],i=L>17?1:0,m=GIFT[i],a=have(i),b=Math.min(m,a+STEP),F=$("#fill");$("#w-m").textContent=m;
 F.style.transform=`scaleX(${(still?b:a)/m})`;$("#w-n").textContent=still?b:a;if(still)return;$$(S+" .col>*,"+S+" .stars img").forEach(stop);SFX.end(3);buzz([20,200,20,200,30]);pop(c[0],0);$$("#win .stars img").forEach((e,i)=>pop(e,i*220,"scale(.2) rotate(-40deg)"));pop(c[2],60,"translateY(60px) scale(.7)");pop(c[3],480);pop(c[4],620);
 setTimeout(()=>{if(cur!="win")return;F.style.transform=`scaleX(${b/m})`;F.animate([{transform:`scaleX(${a/m})`},{transform:`scaleX(${b/m})`}],{duration:700,delay:420,fill:"backwards",easing:OUT});for(let i=0;i<b-a;i++)flyImg("img/ear.webp",mid($("#win .stars")),mid($("#win .bar img")),54*u,54*u,i*90,()=>{if(cur!="win")return;$("#w-n").textContent=a+i+1;$("#win .bar img").animate([{scale:1.15},{scale:1}],{duration:120});if(!i)SFX.play("pop",.5)})},1150)}
$("#w-go").onclick=()=>{if(going||cur!="win")return;const full=L==17||L==22;L++;if(full)go("gift");else go("home",true)};
$("#g-go").onclick=()=>{if(going||cur!="gift")return;if(L>22){L=START;go("home")}else go("home",true)};
let org;const giftFit=()=>org=lay2("#gift",{ph:[608,318,.5,{px:.5,y:[78,136,706]}],ipp:[806,520,.5,{px:.5,y:[88,164,958]}],ipl:[616,486,.3,{px:.69,y:[196,262,352]}]}[mode]);
function gift(){const S="#gift";giftFit();const K=[$(S+" .prize"),$(S+" h1"),$(S+" h2"),$(S+" .btn")];if(!still){K.forEach(stop);pop(K[0],0,"scale(.8)");K.slice(1).forEach((e,i)=>pop(e,160+i*90));SFX.tune("big");buzz([30,50,30,50,60])}confetti()}
let confId=0;
function confetti(){const id=++confId,c=$("#conf"),k=Math.min(1.5,devicePixelRatio||1);c.width=vw*k;c.height=vh*k;const g=c.getContext("2d"),P=[],r=Math.random,col=["#ff4f86","#fff","#ffd23d","#45b6ff","#7ed957"];for(let i=0;i<70;i++){const a=-Math.PI/2+(r()-.5)*2.6,v=(.5+r()*.9)*vh*1.25;P.push({x:org[0],y:org[1],vx:Math.cos(a)*v*.75,vy:Math.sin(a)*v,c:col[i%5],r:r()*6,w:(6+r()*5)*u,s:(r()-.5)*9})}
 const t0=performance.now(),f=()=>{if(id!=confId)return;const t=still?.62:(performance.now()-t0)/1000;g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,vw,vh);if(t>=2.7||cur!="gift")return;for(const p of P){const q=(1-Math.exp(-2.2*t))/2.2,x=p.x+p.vx*q,y=p.y+p.vy*q+190*t*t;if(y>vh+20)continue;g.save();g.globalAlpha=Math.max(0,Math.min(1,2.6-t));g.translate(x,y);g.rotate(p.r+p.s*t);g.fillStyle=p.c;rr(g,-p.w*.9,-p.w*.28,p.w*1.8,p.w*.56,p.w*.28);g.restore()}if(!still)requestAnimationFrame(f)};f()}
/* the rays are drawn once, small, and only turned */
{const c=$("#rays"),g=c.getContext("2d"),z=320;g.translate(z,z);g.fillStyle="#fff";for(let i=0;i<15;i++){g.beginPath();g.moveTo(0,0);g.arc(0,0,z,i*Math.PI/7.5,i*Math.PI/7.5+.155);g.closePath();g.fill()}g.globalCompositeOperation="destination-in";let q=g.createRadialGradient(0,0,0,0,0,z);[[0,.3],[.1,.3],[.26,.15],[.52,0]].forEach(([p,a])=>q.addColorStop(p,`rgba(0,0,0,${a})`));g.fillStyle=q;g.fillRect(-z,-z,2*z,2*z);g.globalCompositeOperation="source-over";q=g.createRadialGradient(0,0,0,0,0,z*.27);q.addColorStop(0,"rgba(255,247,214,.75)");q.addColorStop(1,"rgba(255,247,214,0)");g.fillStyle=q;g.fillRect(-z,-z,2*z,2*z)}

/* ================= start and turning of the screen: a game goes on where it was */
const SCR={home,match,tower,win,gift},FIT={match:matchFit,tower:towerTurn,win:winFit,gift:()=>{confId++;const c=$("#conf");c.width=c.width;giftFit()}};
let turnId,was;const turn2=()=>{const h=vh,w=vw,pg=scr.scrollTop<h/2?1:0;size();if(w==vw&&h==vh||!cur)return;$$(".fly").forEach(e=>e.remove());if(cur=="home")homeFit(pg);else FIT[cur]()};
["resize","orientationchange"].forEach(n=>addEventListener(n,()=>{turn2();clearTimeout(turnId);turnId=setTimeout(turn2,350)}));
size();stage(vh*.8,0,false);badges();
const PRE=["t0","t1","t2","t3","t4","t-bag","t-bomb","layers","spark","p0","p1","n-done","n-next","n-now","prize-s","giftbox","gear-w","star"].map(n=>{const i=new Image;i.src=`img/${n}.webp`;return i});
(async()=>{go(Q.get("s")||"home");const V=$("#veil"),soft=i=>i.decode?i.decode().catch(()=>{}):0;
 if(still){V.style.opacity=0;return}
 await Promise.race([Promise.all([...$$("#home img"),...PRE].map(soft).concat(document.fonts.ready)),wait(6000)]);V.style.opacity=0;V.animate([{opacity:1},{opacity:0}],{duration:280,easing:"ease-out"});
 if(cur=="home")$("#home").animate([{transform:"scale(1.07)"},{transform:"none"}],{duration:420,easing:OUT});
 setTimeout(SFX.load,500);$$("#win img,#gift img,#tower img,#match img,#stagebg").forEach(soft)})();
