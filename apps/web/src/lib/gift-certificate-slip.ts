import { GIFT_CERTIFICATE_PAYMENT_LABELS_RU, type GiftCertificateDto } from "@bakery-os/shared";
import { formatMoney } from "@/lib/format";
import { certificateDay } from "@/lib/gift-certificate-image";

// The buyer's check for a gift certificate: proof that the till has sold it. Without it the buyer cannot
// know that the paper in their hands is worth anything. It never carries the barcode's digits.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function certificateSlipHtml(c: GiftCertificateDto): string {
  const rows: [string, string][] = [
    ["Продан", new Date(c.issuedAt).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", dateStyle: "short", timeStyle: "short" })],
    ["Оплата", c.payment ? GIFT_CERTIFICATE_PAYMENT_LABELS_RU[c.payment] : "—"],
    ["Кассир", c.issuedByName],
    ["Действует до", certificateDay(c.expiresAt)],
  ];
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Чек: сертификат № ${c.number}</title><style>
@page{margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{width:100%;max-width:76mm;margin:0 auto;padding:4mm 4mm 8mm;font:12px/1.4 "Helvetica Neue",Arial,sans-serif;color:#000}
h1{font-size:15px;text-align:center}p{text-align:center}hr{border:0;border-top:1px dashed #000;margin:3mm 0}
.sum{font-size:24px;font-weight:700;margin:1mm 0}div{display:flex;justify-content:space-between;gap:4mm}b{text-align:right}
</style></head><body><h1>Ar-Amir</h1>${c.locationName ? `<p>${esc(c.locationName)}</p>` : ""}<hr>
<p>Подарочный сертификат № ${c.number}</p><p class="sum">${esc(formatMoney(c.amount))}</p><p>Активирован</p><hr>
${rows.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join("")}<hr>
<p>Используется один раз</p></body></html>`;
}

// In a hidden frame: it is printed when the sale is recorded, not inside a press, so a new window would be blocked.
export function printCertificateSlip(c: GiftCertificateDto): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:80mm;height:200mm;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const win = frame.contentWindow;
  if (!win) return frame.remove();
  win.document.open();
  win.document.write(certificateSlipHtml(c));
  win.document.close();
  window.setTimeout(() => {
    win.focus();
    win.print();
    window.setTimeout(() => frame.remove(), 60_000);
  }, 100);
}
