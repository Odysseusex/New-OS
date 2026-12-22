// Opens every screen at phone and monoblock width and reports what a person would call «криво»:
// things past the right edge, controls lying on one another, cut text, garbage values, page errors.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/kaizen/sweep.js [group] [outDir]
// Needs the local API (:PORT from apps/api/.env) and `next dev` on :3000. Groups: crm, erp, public, till, all.
const { chromium } = require("playwright");
const fs = require("fs");
const WEB = process.env.WEB || "http://localhost:3000";
const API = process.env.API || "http://localhost:3001/api";
const group = process.argv[2] || "all";
const out = process.argv[3] || "/tmp/kaizen-sweep";
const G = {
  crm: ["/crm", "/crm/clients", "/crm/groups", "/crm/orders", "/crm/chats", "/customers", "/customers?tab=retail"],
  erp: ["/dashboard", "/sales", "/sales/reconciliation", "/sales/shifts", "/inventory", "/production", "/procurement", "/finance", "/planning", "/quality", "/reports", "/network", "/hr", "/logistics", "/notifications", "/settings"],
  public: ["/app", "/app/igra", "/app/demo", "/ar-amir", "/ar-amir/bonus", "/ar-amir/privacy", "/login"],
  till: ["/pos", "/baker", "/count", "/dispatch", "/customer"],
};
const routes = group === "all" ? Object.values(G).flat() : group.startsWith("/") ? group.split(",") : G[group];
const SIZES = [[360, 740], [390, 844], [1366, 768]];

function inspect() {
  const vw = document.documentElement.clientWidth, found = [];
  const say = (kind, el, extra) => found.push(`${kind}: <${el.tagName.toLowerCase()} class="${String(el.className.baseVal ?? el.className).slice(0, 60)}"> «${(el.innerText || el.value || "").trim().replace(/\s+/g, " ").slice(0, 50)}»${extra ? " " + extra : ""}`);
  const visible = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05; };
  const boxed = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX)) return true; } return false; };
  if (document.documentElement.scrollWidth > vw + 1) found.push(`PAGE SCROLLS SIDEWAYS: ${document.documentElement.scrollWidth} > ${vw}`);
  const all = [...document.querySelectorAll("body *")].filter((e) => !e.closest("svg") || e.tagName === "svg");
  for (const el of all) {
    if (!visible(el) || getComputedStyle(el).position === "fixed") continue;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 2 && r.left < vw && !boxed(el)) say("PAST THE EDGE", el, `right=${Math.round(r.right)}`);
  }
  // text cut inside a button / tag without an ellipsis
  for (const el of document.querySelectorAll("button, a, label, h1, h2, h3, th")) {
    if (!visible(el)) continue; const s = getComputedStyle(el);
    if (!/hidden|clip/.test(s.overflowX) || s.textOverflow === "ellipsis") continue;
    // the letters themselves, not a decoration drawn past the edge on purpose
    const edge = el.getBoundingClientRect().right, walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { range.selectNodeContents(n); if (n.data.trim() && range.getBoundingClientRect().right > edge + 2) { say("CUT TEXT", el); break; } }
  }
  // two controls lying on one another
  const c = [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea")].filter((e) => visible(e) && !boxedOff(e));
  function boxedOff(e) { const r = e.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > vw; }
  // what of a control really shows: cut by every scrolling box around it
  const shown = (e) => { let { left, top, right, bottom } = e.getBoundingClientRect(); for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX + s.overflowY)) { const q = p.getBoundingClientRect(); left = Math.max(left, q.left); top = Math.max(top, q.top); right = Math.min(right, q.right); bottom = Math.min(bottom, q.bottom); } } return { left, top, right, bottom, width: right - left, height: bottom - top }; };
  const layer = (e) => { for (let p = e; p; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return p; return null; };
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
    if (c[i].contains(c[j]) || c[j].contains(c[i]) || layer(c[i]) !== layer(c[j])) continue;
    const a = shown(c[i]), b = shown(c[j]);
    if (a.width < 2 || a.height < 2 || b.width < 2 || b.height < 2) continue;
    // an icon button inside its own field is a design, not a clash
    const [f, k] = c[i].tagName === "INPUT" ? [a, b] : c[j].tagName === "INPUT" ? [b, a] : [null, null];
    if (f && k.left >= f.left && k.right <= f.right + 1 && k.width < 0.4 * f.width) continue;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 6 && h > 6 && w * h > 0.25 * Math.min(a.width * a.height, b.width * b.height)) say("OVERLAP", c[i], `with «${(c[j].innerText || c[j].placeholder || c[j].tagName).trim().slice(0, 30)}»`);
  }
  const bad = document.body.innerText.match(/.{0,20}(NaN|undefined|Invalid Date|\[object|Infinity).{0,20}/g);
  if (bad) found.push("GARBAGE: " + [...new Set(bad)].slice(0, 3).join(" | "));
  return [...new Set(found)].slice(0, 12);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const login = await fetch(API + "/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@bakery.demo", password: "password123" }) }).then((r) => r.json());
  if (!login.accessToken) throw new Error("no login: " + JSON.stringify(login));
  const browser = await chromium.launch();
  let bad = 0;
  await Promise.all(SIZES.map(async ([width, height]) => {
    const ctx = await browser.newContext({ viewport: { width, height }, locale: "ru-RU", timezoneId: "Asia/Almaty", hasTouch: width < 800 });
    await ctx.addInitScript((t) => localStorage.setItem("bakery_token", t), login.accessToken);
    for (const route of routes) {
      const p = await ctx.newPage(); const errors = [];
      p.on("pageerror", (e) => errors.push("PAGE ERROR: " + String(e).slice(0, 160)));
      p.on("response", (r) => { if (r.status() >= 500) errors.push(`SERVER ${r.status()}: ${r.url().slice(0, 100)}`); });
      try { await p.goto(WEB + route, { waitUntil: "networkidle", timeout: 30000 }); } catch { /* pages that poll never go idle */ }
      await p.waitForTimeout(400);
      const list = [...errors, ...(await p.evaluate(inspect).catch((e) => ["INSPECT: " + e.message]))];
      await p.screenshot({ path: `${out}/${route.replace(/\W+/g, "_")}-${width}.png`, fullPage: false });
      if (list.length) { bad += list.length; console.log(`\n${route} @${width}\n  ` + list.join("\n  ")); }
      await p.close();
    }
  }));
  await browser.close();
  console.log(`\n${routes.length} screens × ${SIZES.length} sizes, findings: ${bad}, pictures: ${out}`);
})();
