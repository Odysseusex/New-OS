import { UNIT_LABELS_RU, Unit } from "@bakery-os/shared";
import { displayFaceCss, esc, printWhenReady, WAYBILL_BRAND, WAYBILL_DISPLAY_FAMILY, waybillMoney } from "@/lib/waybill";

// «Прайс-лист» on paper (owner, 08.12.2026): the same quiet look as the накладные — hairlines, small grey
// captions, the category names in Forum. A name, a dotted leader and the price; the unit only when it is not
// a piece («за кг»). Long lists go in two columns.
export interface PriceSheetGroup {
  label: string;
  products: { name: string; unit: Unit; price: number }[];
}

const shortLabel = (label: string) => label.split(" › ").pop() ?? label;

export function priceListHtml(groups: PriceSheetGroup[], point: string | null, date: string, origin = window.location.origin): string {
  const rows = groups.reduce((n, g) => n + g.products.length + 2, 0);
  const columns = rows > 34;
  const body = groups
    .map(
      (g) => `<section><h2>${esc(shortLabel(g.label))}</h2>${g.products
        .map(
          (p) =>
            `<p class="row"><span class="name">${esc(p.name)}</span><span class="dots"></span><span class="price">${waybillMoney(p.price)} ₸${
              p.unit === Unit.PCS ? "" : `<small> за ${esc(UNIT_LABELS_RU[p.unit])}</small>`
            }</span></p>`,
        )
        .join("")}</section>`,
    )
    .join("");
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Прайс-лист</title>
<style>
${displayFaceCss(origin)}
@page{size:A4 portrait;margin:14mm 15mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:-apple-system,"Segoe UI",Roboto,Arial,Helvetica,sans-serif;font-size:12pt;color:#1c1917;-webkit-print-color-adjust:exact;print-color-adjust:exact}
p{margin:0}
header{display:flex;justify-content:space-between;align-items:flex-end;gap:8mm;padding-bottom:4mm;margin-bottom:6mm;border-bottom:0.2mm solid #a8a29e}
h1{font-family:"${WAYBILL_DISPLAY_FAMILY}",Georgia,serif;font-weight:400;font-size:30pt;line-height:1;margin:0}
.meta{text-align:right}
.brand{font-size:14pt;font-weight:600;line-height:1.1}
.when{font-size:9pt;color:#78716c;margin-top:1mm}
main.cols{column-count:2;column-gap:12mm}
section{margin-bottom:6mm}
h2{font-family:"${WAYBILL_DISPLAY_FAMILY}",Georgia,serif;font-weight:400;font-size:17pt;line-height:1.15;margin:0 0 1.5mm;padding:1.6mm 0 1.4mm;border-bottom:0.2mm solid #d6d0c8;break-after:avoid;page-break-after:avoid;break-inside:avoid}
.row{display:flex;align-items:baseline;gap:2mm;padding:1.5mm 0;break-inside:avoid;page-break-inside:avoid}
.name{flex:0 1 auto;overflow-wrap:anywhere}
.dots{flex:1 1 4mm;min-width:4mm;border-bottom:0.3mm dotted #a8a29e;transform:translateY(-1mm)}
.price{flex:none;white-space:nowrap;font-weight:600}
.price small{font-weight:400;color:#78716c;font-size:9pt}
@media screen{body{padding:14mm 15mm;width:210mm;margin:0 auto}}
</style></head><body>
<header><h1>Прайс-лист</h1><div class="meta"><p class="brand">${esc(WAYBILL_BRAND)}</p><p class="when">${esc([point, date].filter(Boolean).join(" · "))}</p></div></header>
<main${columns ? ' class="cols"' : ""}>${body}</main>
</body></html>`;
}

export function printPriceList(groups: PriceSheetGroup[], point: string | null): void {
  const win = window.open("", "_blank");
  if (!win) {
    window.alert("Браузер заблокировал окно печати — разрешите всплывающие окна для этого сайта");
    return;
  }
  const date = new Date().toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric" });
  win.document.write(priceListHtml(groups, point, `цены на ${date}`));
  win.document.close();
  printWhenReady(win);
}

// «Ценники» for the shop window (owner, 08.12.2026: «на витрину… Coca-Cola 410 тенге… 6 или 9 на А4, порежем
// ножницами»). A grid of equal cards on A4 with dashed cut lines; a card = the brand, the name, a big price.
export type TagsPerSheet = 18 | 32;
// Every card is 3:2 on A4 portrait (owner, 08.12.2026: «книжным… в три раза уменьшай» after 14 × 9.4 cm cards):
// 32 = 4 × 8 of 4.85 × 3.2 cm, 18 = 3 × 6 of 6.4 × 4.3 cm.
const TAG_LAYOUT: Record<TagsPerSheet, { cols: number; rows: number; name: number; price: number; brand: number; unit: number; pad: number }> = {
  32: { cols: 4, rows: 8, name: 9, price: 24, brand: 6, unit: 7, pad: 2 },
  18: { cols: 3, rows: 6, name: 11, price: 30, brand: 7, unit: 8, pad: 3 },
};
// Sheet area inside the 8 mm page margin of A4 portrait: 194 × 281 mm.
const SHEET_W = 194;
const SHEET_H = 281;
const TAG_RATIO = 3 / 2;

export function priceTagsHtml(products: PriceSheetGroup["products"], perSheet: TagsPerSheet, origin = window.location.origin): string {
  const l = TAG_LAYOUT[perSheet];
  const w = Math.floor(Math.min(SHEET_W / l.cols, (SHEET_H / l.rows) * TAG_RATIO) * 10) / 10;
  const h = Math.floor((w / TAG_RATIO) * 10) / 10;
  const sheets: string[] = [];
  for (let i = 0; i < products.length; i += perSheet) {
    const cards = products
      .slice(i, i + perSheet)
      .map((p) => {
        // A long name gets smaller type so it still fits in three lines.
        const size = p.name.length > 34 ? l.name * 0.72 : p.name.length > 22 ? l.name * 0.86 : l.name;
        const unit = p.unit === Unit.PCS ? "" : `<span class="unit">за ${esc(UNIT_LABELS_RU[p.unit])}</span>`;
        return `<div class="tag"><p class="brand">${esc(WAYBILL_BRAND)}</p><p class="name" style="font-size:${size.toFixed(1)}pt">${esc(p.name)}</p><p class="price">${waybillMoney(p.price)}<span class="cur"> ₸</span></p>${unit}</div>`;
      })
      .join("");
    sheets.push(`<div class="sheet">${cards}</div>`);
  }
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Ценники</title>
<style>
${displayFaceCss(origin)}
@page{size:A4 portrait;margin:8mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:-apple-system,"Segoe UI",Roboto,Arial,Helvetica,sans-serif;color:#1c1917;-webkit-print-color-adjust:exact;print-color-adjust:exact}
p{margin:0}
.sheet{display:grid;grid-template-columns:repeat(${l.cols},${w}mm);grid-auto-rows:${h}mm;width:${w * l.cols}mm;margin:0 auto;border-top:0.3mm dashed #a8a29e;border-left:0.3mm dashed #a8a29e}
.sheet+.sheet{break-before:page;page-break-before:always}
.tag{border-right:0.3mm dashed #a8a29e;border-bottom:0.3mm dashed #a8a29e;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:${l.pad}mm ${l.pad}mm;overflow:hidden;break-inside:avoid}
.brand{font-family:"${WAYBILL_DISPLAY_FAMILY}",Georgia,serif;font-size:${l.brand}pt;color:#a8a29e;letter-spacing:0.08em;margin-bottom:auto}
.name{font-weight:500;line-height:1.2;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.price{font-weight:700;font-size:${l.price}pt;line-height:1;margin-top:${l.pad / 2}mm;white-space:nowrap;letter-spacing:-0.01em}
.cur{font-weight:600;font-size:0.6em}
.unit{font-size:${l.unit}pt;color:#78716c;margin-top:0.5mm}
.tag::after{content:"";margin-top:auto}
@media screen{body{padding:8mm;width:210mm;margin:0 auto}.sheet+.sheet{margin-top:8mm}}
</style></head><body>
${sheets.join("\n")}
</body></html>`;
}

export function printPriceTags(products: PriceSheetGroup["products"], perSheet: TagsPerSheet): void {
  const win = window.open("", "_blank");
  if (!win) {
    window.alert("Браузер заблокировал окно печати — разрешите всплывающие окна для этого сайта");
    return;
  }
  win.document.write(priceTagsHtml(products, perSheet));
  win.document.close();
  printWhenReady(win);
}
