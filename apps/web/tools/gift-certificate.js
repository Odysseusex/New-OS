// A gift certificate as files, outside the program: the same drawing the till uses.
//   node tools/gift-certificate.js <outDir> < certificate.json
// The JSON is the answer of POST /gift-certificates (or GET /gift-certificates/:id): writes «… (А4).pdf» to
// print and «….png» for a messenger. A list (POST /gift-certificates/prepare) makes one PDF per sum, three
// papers to a sheet, and the papers as separate pictures in «Картинки/». Run from apps/web with
// NODE_PATH=/opt/node22/lib/node_modules (Playwright lives there).
const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const js = (file) =>
  ts.transpileModule(fs.readFileSync(path.join(ROOT, "src/lib", file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
const wrap = (name, code) => `modules[${JSON.stringify(name)}]=(module,exports,require)=>{${code}\n};`;

(async () => {
  const out = process.argv[2];
  const cert = JSON.parse(fs.readFileSync(0, "utf8"));
  const batch = Array.isArray(cert) ? cert : null;
  if (!out || (batch ?? [cert]).some((c) => !c.code) || batch?.length === 0) throw new Error("нужны папка и сертификат с кодом");
  fs.mkdirSync(out, { recursive: true });
  const barcode = fs.readFileSync(path.join(ROOT, "node_modules/jsbarcode/dist/JsBarcode.all.min.js"), "utf8");
  const bundle = `const modules={},made={};const require=(n)=>{if(n==="jsbarcode")return window.JsBarcode;if(made[n])return made[n].exports;const m=made[n]={exports:{}};if(modules[n])modules[n](m,m.exports,require);return m.exports;};
${wrap("@/lib/waybill", js("waybill.ts"))}
${wrap("image", js("gift-certificate-image.ts"))}
window.certificate=require("image");`;

  const browser = await chromium.launch();
  const page = await browser.newPage();
  // Nothing goes over the network: the page's own files come from public/.
  await page.route("**/*", (route) => {
    const file = path.join(ROOT, "public", decodeURIComponent(new URL(route.request().url()).pathname));
    if (file.startsWith(path.join(ROOT, "public") + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
    return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>.</title>" });
  });
  await page.goto("http://certificate.local/");
  await page.addScriptTag({ content: barcode });
  await page.addScriptTag({ content: bundle });
  const face = (c) => ({ ...c, madeAt: c.preparedAt ?? c.issuedAt });
  const draw = (c, form, type = "image/png") => page.evaluate(async ([v, f, t]) => (await window.certificate.renderCertificate(v, f)).toDataURL(t, 0.95), [face(c), form, type]);
  const picture = (form) => draw(cert, form);
  if (batch) {
    fs.mkdirSync(path.join(out, "Картинки"), { recursive: true });
    const sheets = await browser.newPage();
    for (const amount of [...new Set(batch.map((c) => c.amount))].sort((a, b) => a - b)) {
      const sources = [];
      for (const c of batch.filter((v) => v.amount === amount)) {
        const src = await draw(c, "card", "image/jpeg");
        sources.push(src);
        fs.writeFileSync(path.join(out, "Картинки", `${amount} тенге № ${c.number}.jpg`), Buffer.from(src.split(",")[1], "base64"));
      }
      await sheets.setContent(await page.evaluate((list) => window.certificate.certificateSheetsHtml(list), sources));
      await sheets.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
      const file = path.join(out, `Сертификаты ${amount} тенге — ${sources.length} шт.pdf`);
      await sheets.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
      console.log(file);
    }
    await browser.close();
    return;
  }
  const phone = await picture("phone");
  const card = await picture("card");
  const name = `Сертификат ${cert.number} — ${cert.amount} тенге`;
  fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(phone.split(",")[1], "base64"));
  const html = await page.evaluate((src) => window.certificate.certificatePrintHtml(src, "card"), card);
  await page.setContent(html.replace(/ onload="[^"]*"/, ""));
  await page.locator("img").evaluate((img) => img.decode());
  await page.pdf({ path: path.join(out, `${name} (А4).pdf`), preferCSSPageSize: true, printBackground: true });
  await browser.close();
  console.log(fs.readdirSync(out).filter((f) => f.startsWith(name)).map((f) => path.join(out, f)).join("\n"));
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
