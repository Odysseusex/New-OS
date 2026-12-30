// The New Year ornament of the gift certificates, drawn by code in the language of the logo (golden ears
// of wheat, thin golden swooshes) and saved as pictures the certificate is drawn on top of.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/certificate-art.js      (from apps/web)
// Writes public/site/promo/certificate-newyear-card.webp and …-phone.webp.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const OUT = path.join(__dirname, "../public/site/promo");
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const between = (a, b) => a + (b - a) * rnd();
const f = (n) => n.toFixed(1);

// A point and direction on a quadratic curve from (0,0).
const bend = (len, sag, t) => ({ x: len * t, y: sag * 4 * t * (1 - t) * 0.5 + sag * t * t * 0.4, a: Math.atan2(sag * 2 * (1 - 2 * t) + sag * 0.8 * t, len) });

// A fir twig growing to the right from (0,0): two layers of tapered needles on a brown stem.
function fir(len, sag, needle, tones) {
  let out = "";
  for (const layer of [0, 1]) {
    const step = needle * (layer ? 0.115 : 0.1);
    for (let d = needle * 0.1; d < len; d += step) {
      const t = d / len;
      const p = bend(len, sag, t);
      const size = needle * (1 - 0.62 * t ** 2.2) * between(0.86, 1.08) * (layer ? 0.86 : 1);
      for (const side of [-1, 1]) {
        const a = p.a + side * (between(0.62, 0.82) - 0.25 * t);
        const c = Math.cos(a), s = Math.sin(a), w = needle * 0.026;
        const x2 = p.x + c * size, y2 = p.y + s * size;
        const mx = p.x + c * size * 0.5 + Math.cos(p.a) * size * 0.05, my = p.y + s * size * 0.5 + Math.sin(p.a) * size * 0.05;
        const tone = tones[layer * 2 + (rnd() < 0.5 ? 0 : 1)];
        out += `<path d="M${f(p.x - s * w)} ${f(p.y + c * w)}Q${f(mx - s * w)} ${f(my + c * w)} ${f(x2)} ${f(y2)}Q${f(mx + s * w)} ${f(my - c * w)} ${f(p.x + s * w)} ${f(p.y - c * w)}Z" fill="${tone}"/>`;
      }
    }
    const tip = bend(len, sag, 1);
    if (layer) for (const da of [-0.32, 0, 0.32]) out += `<path d="M${f(tip.x)} ${f(tip.y)}l${f(Math.cos(tip.a + da) * needle * 0.42)} ${f(Math.sin(tip.a + da) * needle * 0.42)}" stroke="${tones[3]}" stroke-width="${f(needle * 0.05)}" stroke-linecap="round"/>`;
  }
  let stem = "";
  for (let i = 0; i <= 24; i += 1) {
    const p = bend(len, sag, i / 24);
    stem += `${i ? "L" : "M"}${f(p.x)} ${f(p.y)}`;
  }
  return `${out}<path d="${stem}" fill="none" stroke="#6b4220" stroke-width="${f(needle * 0.055)}" stroke-linecap="round"/>`;
}
const GREEN = ["#1f3d2c", "#274934", "#3d6a49", "#557f5a"];
const SAGE = ["#48694f", "#557659", "#7d9a78", "#91ab88"];

// The logo's own ear: pointed leaves in pairs with a light vein, on a curved stem.
function wheat(len, sag, leaf) {
  let out = "";
  const stemFrom = 0.42;
  const n = 6;
  const one = (x, y, a, l) => {
    const w = l * 0.27;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI)})"><path d="M0 0C${f(l * 0.22)} ${f(-w * 1.25)} ${f(l * 0.68)} ${f(-w * 1.1)} ${f(l)} 0C${f(l * 0.7)} ${f(w * 0.85)} ${f(l * 0.25)} ${f(w)} 0 0Z" fill="url(#gold)"/><path d="M${f(l * 0.14)} 0Q${f(l * 0.45)} ${f(-w * 0.2)} ${f(l * 0.72)} ${f(-w * 0.04)}" stroke="#fdf3e4" stroke-width="${f(l * 0.022)}" fill="none" stroke-linecap="round"/></g>`;
  };
  for (let i = 0; i < n; i += 1) {
    const p = bend(len, sag, stemFrom + ((1 - stemFrom) * i) / n);
    const l = leaf * (1 - 0.045 * i);
    out += one(p.x, p.y, p.a - 0.62, l) + one(p.x + leaf * 0.09, p.y, p.a + 0.5, l * 0.96);
  }
  const tip = bend(len, sag, 1);
  out += one(tip.x, tip.y, tip.a, leaf * 0.95);
  let stem = "";
  for (let i = 0; i <= 24; i += 1) {
    const p = bend(len, sag, i / 24);
    stem += `${i ? "L" : "M"}${f(p.x)} ${f(p.y)}`;
  }
  return `<path d="${stem}" fill="none" stroke="#9a5c1c" stroke-width="${f(leaf * 0.06)}" stroke-linecap="round"/>${out}`;
}

function flake(x, y, r, color, w, opacity = 1) {
  let arm = `M0 0V${f(-r)}`;
  for (const [at, len] of [[0.42, 0.26], [0.68, 0.2]]) arm += `M0 ${f(-r * at)}l${f(r * len * 0.8)} ${f(-r * len * 0.66)}M0 ${f(-r * at)}l${f(-r * len * 0.8)} ${f(-r * len * 0.66)}`;
  const arms = [0, 60, 120, 180, 240, 300].map((a) => `<path d="${arm}" transform="rotate(${a})"/>`).join("");
  return `<g transform="translate(${x} ${y}) rotate(${f(between(0, 30))})" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" opacity="${opacity}">${arms}<circle r="${f(r * 0.1)}" fill="${color}" stroke="none"/></g>`;
}
// A bauble on a thread; `y0` is where the thread hangs from.
function bauble(x, y0, y, r, fill, pattern) {
  const band = pattern
    ? `<g clip-path="circle(${r}px at 0 0)"><path d="M${-r} ${f(-r * 0.22)}Q0 ${f(r * 0.12)} ${r} ${f(-r * 0.22)}M${-r} ${f(r * 0.26)}Q0 ${f(r * 0.6)} ${r} ${f(r * 0.26)}" fill="none" stroke="#f6d79e" stroke-width="${f(r * 0.045)}"/>${flakePath(r * 0.2, r * 0.17)}</g>`
    : "";
  return `<path d="M${x} ${y0}V${f(y - r * 1.2)}" stroke="#c08a3e" stroke-width="${f(Math.max(2, r * 0.035))}"/><g transform="translate(${x} ${y})"><circle cy="${f(-r * 1.2)}" r="${f(r * 0.1)}" fill="none" stroke="#b77f34" stroke-width="${f(r * 0.05)}"/><rect x="${f(-r * 0.2)}" y="${f(-r * 1.12)}" width="${f(r * 0.4)}" height="${f(r * 0.2)}" rx="${f(r * 0.05)}" fill="url(#gold)"/><circle r="${r}" fill="url(#${fill})"/>${band}<ellipse cx="${f(-r * 0.36)}" cy="${f(-r * 0.42)}" rx="${f(r * 0.2)}" ry="${f(r * 0.12)}" transform="rotate(-38 ${f(-r * 0.36)} ${f(-r * 0.42)})" fill="#fff" opacity=".5"/></g>`;
}
const flakePath = (cy, r) => `<g transform="translate(0 ${f(cy)})" stroke="#f6d79e" stroke-width="${f(r * 0.16)}" stroke-linecap="round">${[0, 60, 120].map((a) => `<path d="M0 ${f(-r)}V${f(r)}" transform="rotate(${a})"/>`).join("")}</g>`;
const berry = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#berry)"/><circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.32)}" r="${f(r * 0.2)}" fill="#fff" opacity=".65"/>`;
const at = (x, y, deg, body, sx = 1, sy = 1) => `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${sx} ${sy})">${body}</g>`;
function dust(list, color) {
  return list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`).join("");
}
const DEFS = `<defs>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3bd6a"/><stop offset=".5" stop-color="#d59238"/><stop offset="1" stop-color="#a9661c"/></linearGradient>
<linearGradient id="line" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b87726"/><stop offset=".5" stop-color="#f3bd6a"/><stop offset="1" stop-color="#b87726"/></linearGradient>
<linearGradient id="choco" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6e2f07"/><stop offset="1" stop-color="#481c03"/></linearGradient>
<radialGradient id="ballGold" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#ffe3ad"/><stop offset=".45" stop-color="#dd9c43"/><stop offset="1" stop-color="#93550f"/></radialGradient>
<radialGradient id="ballRed" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#d2553c"/><stop offset=".5" stop-color="#9c2416"/><stop offset="1" stop-color="#5c0f08"/></radialGradient>
<radialGradient id="ballBrown" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#ad6a35"/><stop offset=".5" stop-color="#74340b"/><stop offset="1" stop-color="#3f1802"/></radialGradient>
<radialGradient id="berry" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#e0654a"/><stop offset=".6" stop-color="#a82a1a"/><stop offset="1" stop-color="#6e130a"/></radialGradient>
</defs>`;
const PAPER = "#fef9f4";

// One corner: twigs of fir and ears of wheat fanning out from a cluster of berries, drawn for the TOP-LEFT corner.
function corner(k) {
  const g = [];
  g.push(at(-20, 60, 24, fir(560, 60, 120, SAGE)));
  g.push(at(40, -20, 62, fir(420, -60, 115, SAGE)));
  g.push(at(-20, 30, 7, fir(720, 46, 128, GREEN)));
  g.push(at(20, -10, 80, fir(520, -40, 122, GREEN)));
  g.push(at(60, 60, 17, wheat(470, 50, 92)));
  g.push(at(60, 60, 58, wheat(400, -40, 86)));
  g.push(at(20, 20, 42, fir(400, 0, 118, GREEN)));
  g.push(berry(196, 112, 19), berry(160, 148, 17), berry(214, 158, 16), berry(300, 120, 14), berry(110, 250, 15));
  return `<g transform="scale(${k})">${g.join("")}${berry(70, 70, 26)}${berry(118, 62, 22)}${berry(84, 118, 21)}${berry(128, 108, 18)}</g>`;
}
// The opposite, bottom corner: lighter.
function foot(k) {
  return `<g transform="scale(${k})">${at(-10, -30, 8, fir(520, -40, 112, SAGE))}${at(-20, 0, -8, fir(600, 30, 118, GREEN))}${at(10, 10, -62, fir(330, 40, 108, GREEN))}${at(30, -10, -34, wheat(380, 40, 84))}${berry(120, -48, 17)}${berry(158, -26, 15)}${berry(150, -72, 14)}</g>`;
}

function card() {
  const [W, H, cut] = [2480, 1160, 1690];
  const gold = "#d9a24f";
  return { W, H, svg: `<rect width="${W}" height="${H}" fill="${PAPER}"/>
${flake(1330, 150, 58, gold, 4, 0.75)}${flake(1545, 330, 34, gold, 3, 0.6)}${flake(1490, 800, 46, gold, 3.4, 0.55)}${flake(205, 700, 40, gold, 3.2, 0.6)}${flake(1585, 90, 24, gold, 2.6, 0.6)}
${dust([[1420, 250, 6], [1240, 190, 5], [1590, 210, 6], [1570, 640, 6], [1610, 760, 5], [150, 830, 6], [290, 800, 5], [120, 610, 5], [1600, 480, 5], [330, 640, 6], [1470, 90, 5], [1390, 330, 5]], gold)}
<g>${corner(0.92)}</g>
<g transform="translate(0 ${H})">${foot(0.8)}</g>
<g transform="translate(${cut} ${H}) scale(-1 1)">${foot(0.74)}</g>
<rect x="${cut}" width="${W - cut}" height="${H}" fill="url(#choco)"/>
<g>${flake(cut + 130, 130, 50, gold, 3.6, 0.7)}${flake(W - 78, 1096, 58, gold, 4, 0.55)}${flake(cut + 78, 1090, 34, gold, 3, 0.6)}${flake(W - 420, 190, 28, gold, 2.6, 0.6)}</g>
${dust([[cut + 230, 80, 5], [cut + 60, 260, 5], [W - 60, 830, 5], [cut + 260, 1100, 5], [W - 220, 1100, 5], [cut + 330, 150, 4]], gold)}
${bauble(W - 120, 0, 235, 74, "ballGold", false)}${bauble(W - 268, 0, 118, 46, "ballRed", false)}
<path d="M${cut} 0V${H}" stroke="url(#gold)" stroke-width="7"/>
<path d="M${cut} 20V${H}" stroke="${PAPER}" stroke-width="7" stroke-dasharray="1 22" stroke-linecap="round"/>` };
}
function phone() {
  const [W, H] = [1080, 1500];
  const gold = "#d9a24f";
  return { W, H, svg: `<rect width="${W}" height="${H}" fill="${PAPER}"/>
${flake(700, 88, 34, gold, 3, 0.7)}${flake(92, 700, 34, gold, 3, 0.6)}${flake(992, 740, 42, gold, 3.2, 0.55)}${flake(66, 930, 24, gold, 2.6, 0.5)}
${dust([[620, 60, 5], [780, 150, 5], [1000, 470, 5], [120, 470, 5], [70, 820, 5], [1010, 880, 5]], gold)}
<g>${corner(0.6)}</g>
${bauble(W - 116, 0, 206, 62, "ballGold", false)}${bauble(W - 236, 0, 104, 40, "ballRed", false)}${bauble(W - 40, 0, 96, 34, "ballBrown", false)}
<g transform="translate(0 ${H})">${foot(0.52)}</g>
<g transform="translate(${W} ${H}) scale(-1 1)">${foot(0.52)}</g>` };
}

(async () => {
  const browser = await chromium.launch();
  for (const [name, art] of [["card", card()], ["phone", phone()]]) {
    const page = await browser.newPage({ viewport: { width: art.W, height: art.H } });
    await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${art.W}" height="${art.H}" viewBox="0 0 ${art.W} ${art.H}" style="display:block">${DEFS}${art.svg}</svg></body>`);
    const png = (await page.screenshot({ type: "png" })).toString("base64");
    const webp = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/webp", 0.92).split(",")[1];
    }, png);
    fs.writeFileSync(path.join(OUT, `certificate-newyear-${name}.webp`), Buffer.from(webp, "base64"));
    await page.close();
  }
  await browser.close();
})();
