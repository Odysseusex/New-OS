// The player's level star (the owner's pick of 01.01.2027, «Мягкая голубая»): drawn here without its number and saved as one picture.
// From apps/web: node tools/bake-art/level-star.js  ->  public/site/app/igra/level-star.webp (needs playwright and python3 with Pillow)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
// rounded star: every corner replaced by a quadratic curve; `ro` outer rounding, `ri` inner
function path(R,r,ro,ri,cx=100,cy=104){const P=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r:R;P.push([cx+q*Math.cos(a),cy+q*Math.sin(a)])}
let d="";for(let i=0;i<10;i++){const p=P[i],a=P[(i+9)%10],b=P[(i+1)%10],rad=i%2?ri:ro;const u=[a[0]-p[0],a[1]-p[1]],w=[b[0]-p[0],b[1]-p[1]],L=Math.hypot(...u),M=Math.hypot(...w);const half=Math.acos((u[0]*w[0]+u[1]*w[1])/(L*M))/2;const m=rad/Math.tan(half);const s=[p[0]+u[0]*m/L,p[1]+u[1]*m/L],e=[p[0]+w[0]*m/M,p[1]+w[1]*m/M];d+=(i?"L":"M")+s.map(v=>v.toFixed(2))+`A${rad} ${rad} 0 0 ${i%2?0:1} `+e.map(v=>v.toFixed(2))}return d+"Z"}

const body = path(121, 67, 19, 16), face = path(104, 57, 13, 15);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -10 228 228" width="384" height="384" style="display:block">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fe0ff"/><stop offset=".55" stop-color="#22aef8"/><stop offset="1" stop-color="#1283ee"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c7be6"/><stop offset="1" stop-color="#0d4fbe"/></linearGradient>
<clipPath id="c"><path d="${face}"/></clipPath><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<path d="${body}" transform="translate(0 9)" fill="#083a94"/><path d="${body}" fill="url(#r)"/><path d="${face}" fill="url(#f)"/>
<g clip-path="url(#c)"><path d="${face}" fill="none" stroke="#fff" stroke-width="13" opacity=".55" transform="translate(0 7)" filter="url(#b)"/>
<path d="${face}" fill="none" stroke="#0b5fd0" stroke-width="15" opacity=".6" transform="translate(0 -7)" filter="url(#b)"/>
<path d="${face}" fill="none" stroke="#fff" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round" opacity=".8" transform="translate(100 104) scale(.86) translate(-100 -104)" stroke-dasharray="36 9 7 999" stroke-dashoffset="-560" pathLength="640"/></g></svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 384, height: 384 } });
  await p.setContent(`<body style="margin:0">${svg}`);
  await p.screenshot({ path: "/tmp/level-star.png", omitBackground: true });
  await b.close();
  execFileSync("python3", ["-c", "from PIL import Image;Image.open('/tmp/level-star.png').save('public/site/app/igra/level-star.webp',quality=92,method=6)"]);
})();
