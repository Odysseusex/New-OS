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
