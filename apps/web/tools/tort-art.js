// Draws the still pictures of «Свой торт» (flavours, decorations, contest cakes) with the app's own stage, so they always look
// like what the person builds. Run from apps/web: NODE_PATH=<playwright> node tools/tort-art.js <path to esbuild>
const { execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), { chromium } = require("playwright");
const T = fs.mkdtempSync(path.join(os.tmpdir(), "tort-")), OUT = path.join(__dirname, "../public/site/app/tort"), SRC = path.join(__dirname, "../src/app/app/tort");
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(SRC, "_art.ts"), `import { Stage } from "./stage"; import { FLAVOURS, TOPS, TOPS as T } from "./sweets"; import { CONTEST } from "./contest"; import { topGeo, topMat } from "./bake3d"; import * as THREE from "three"; Object.assign(window as object, { Stage, FLAVOURS, TOPS: T, CONTEST, topGeo, topMat, THREE });`);
try { execFileSync(process.argv[2], [path.join(SRC, "_art.ts"), "--bundle", "--format=iife", "--outfile=" + path.join(T, "a.js"), "--log-level=warning"]); } finally { fs.unlinkSync(path.join(SRC, "_art.ts")); }
fs.writeFileSync(path.join(T, "a.html"), '<body style="margin:0"><canvas id="c" style="width:440px;height:440px;display:block"></canvas><script src="a.js"></script></body>');
// one kind at a time when asked: node tools/tort-art.js <esbuild> t
const ONLY = process.argv[3];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 440, height: 440 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => console.log(e.message)); await p.goto("file://" + path.join(T, "a.html"));
  await p.evaluate(() => { const s = (window.s = new Stage(document.getElementById("c"))); cancelAnimationFrame(s.raf); s.tick = () => {}; s.resize(); s.stand.children[3].visible = false; });
  const shot = async (n) => fs.writeFileSync(path.join(T, n + ".png"), await p.locator("canvas").screenshot({ omitBackground: true }));
  await p.addStyleTag({ content: "html,body{background:transparent!important}" });
  for (const f of await p.evaluate(() => FLAVOURS.map((x) => x.id))) { if (ONLY && ONLY !== "f") break; await p.evaluate((f) => { s.show({ layers: [{ f }, { f }], tops: [] }); s.auto = 0; s.stand.visible = false; s.spin = 0; s.cut(); s.stand.visible = false; s.run(2.2); }, f); await shot("f-" + f); }
  for (const c of await p.evaluate(() => CONTEST.map((x) => x.id).concat("winner"))) { if (ONLY && ONLY !== "c") break; await p.evaluate((id) => { s.stand.visible = true; const c = CONTEST.find((x) => x.id === id) ?? CONTEST[2], r = s; r.show(id === "winner" ? { layers: ["raspberry", "cherry", "raspberry", "cherry", "raspberry"].map((f) => ({ f })), glaze: "berry", tops: [] } : c.cake); r.auto = 0; r.spin = 0; r.mode = "tops"; r.frame(true); r.run(0.02); const V = r.cam.position.clone(), pt = (d, a) => { V.set(Math.cos(a) * d, r.deckY, Math.sin(a) * d).project(r.cam); return [(V.x + 1) * 220, (1 - V.y) * 220]; }; for (const [d, t] of id === "winner" ? [[0.8, "rosette"], [0.5, "raspberry"], [0, "gold"]] : c.rings) r.touch(...pt(d, 1.57), t); r.tops.forEach((t) => { t.born = -1; t.m.visible = true; }); r.mode = "view"; r.frame(true); r.run(0.02); }, c); await shot("c-" + c); }
  await p.evaluate(() => { s.clear(); s.stand.visible = false; window.g = new THREE.Group(); s.root.add(g); });
  for (const t of await p.evaluate(() => TOPS.map((x) => x.id))) { if (ONLY && ONLY !== "t") break; await p.evaluate((t) => { g.clear(); const m = new THREE.Mesh(topGeo(t), topMat(t)), q = new THREE.Box3().setFromObject(m), c = q.getCenter(new THREE.Vector3()), z = q.getSize(new THREE.Vector3()), k = 1.75 / Math.max(z.x, z.y, z.z); m.position.set(-c.x * k, -c.y * k, -c.z * k); m.scale.setScalar(k); m.castShadow = m.receiveShadow = true; g.add(m); s.spin = t === "shard" ? 0.5 : 0.3; s.mode = "view"; s.want.y = 0; s.camY = 0; s.dist = s.want.dist = 5; s.pitch = s.want.pitch = t === "banana" || t === "gold" || t === "pistachio" ? 1 : 0.42; s.auto = 0; s.run(0.02); }, t); await shot("t-" + t); }
  await b.close();
  execFileSync("python3", ["-c", `import sys,glob,os
from PIL import Image
for f in glob.glob(sys.argv[1]+'/*.png'):
    m=Image.open(f).convert('RGBA'); n=os.path.basename(f)[:-4]; b=m.getbbox()
    if n[0]!='c':
        m=m.crop(b); k=max(m.size)+12; w=Image.new('RGBA',(k,k)); w.paste(m,((k-m.width)//2,(k-m.height)//2)); m=w
    else: m=m.crop((60,max(0,b[1]-20),820,b[3]+4))
    m.thumbnail((200,200) if n[0]=='t' else (420,520)); m.save(sys.argv[2]+'/'+n+'.webp',quality=84)`, T, OUT]);
})();
