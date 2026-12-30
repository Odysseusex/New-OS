import JsBarcode from "jsbarcode";
import { WAYBILL_DISPLAY_FACES, WAYBILL_DISPLAY_FAMILY } from "@/lib/waybill";

// The gift certificate as a picture, drawn on a canvas by hand (like the накладная). Three forms of one thing:
//   card   — landscape, to print on A4 and cut out (three times as wide as an ordinary ticket);
//   phone  — portrait, for a messenger: the barcode is large enough to be scanned off a phone's screen;
//   slip   — portrait and black only, for the till's receipt printer.

export interface CertificateFace {
  number: number;
  code: string;
  amount: number;
  recipient: string | null;
  expiresAt: string;
  // When the paper was made: one made in December wears the New Year dress for good.
  madeAt: string;
}
export type CertificateForm = "card" | "phone" | "slip";

const SIZE: Record<CertificateForm, [number, number]> = { card: [2480, 1160], phone: [1080, 1420], slip: [1080, 1420] };
const NEW_YEAR_PHONE: [number, number] = [1080, 1500];
// Millimetres the card takes on paper.
export const CARD_MM: [number, number] = [190, 88.9];

const SANS = `-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
const COLOR = { paper: "#fffaf3", ink: "#4a2a19", soft: "#8a6a55", gold: "#c39a5f", hot: "#c9552b", bars: "#1c1917" };
const BLACK = { paper: "#ffffff", ink: "#000000", soft: "#000000", gold: "#000000", hot: "#000000", bars: "#000000" };
type Palette = typeof COLOR;

let faces: Promise<void> | null = null;
function loadFaces(): Promise<void> {
  if (typeof FontFace === "undefined" || !document.fonts) return Promise.resolve();
  faces ??= Promise.all(
    WAYBILL_DISPLAY_FACES.map((f) => {
      const face = new FontFace(WAYBILL_DISPLAY_FAMILY, `url(${f.file}) format("woff2")`, { weight: "400", unicodeRange: f.range });
      document.fonts.add(face);
      return face.load();
    }),
  )
    .then(() => undefined)
    .catch(() => undefined);
  return faces;
}

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
function loadPicture(name: string): Promise<HTMLImageElement | null> {
  const known = pictures.get(name);
  if (known) return known;
  const loading = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/site/promo/${name}`;
  });
  pictures.set(name, loading);
  return loading;
}

// December and the first half of January (Almaty).
export function isNewYearPaper(madeAt: string): boolean {
  const [day, month] = new Date(madeAt).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit" }).split(".").map(Number);
  return month === 12 || (month === 1 && day <= 14);
}

const display = (px: number) => `400 ${px}px "${WAYBILL_DISPLAY_FAMILY}", Georgia, serif`;
const sans = (px: number, weight = 400) => `${weight} ${px}px ${SANS}`;
const sumText = (n: number) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(n).replace(/\s/g, " ");
export const certificateDay = (iso: string) =>
  new Date(iso).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric" });

// A frame with hollowed corners, the way a ticket is cut.
function frame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w, y, r, Math.PI, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x, y + h, r, 0, -Math.PI / 2, true);
  ctx.lineTo(x, y + r);
  ctx.arc(x, y, r, Math.PI / 2, 0, true);
  ctx.closePath();
  ctx.stroke();
}

// «— ◆ —»
function ornament(ctx: CanvasRenderingContext2D, c: Palette, x: number, y: number, half: number, k: number) {
  ctx.strokeStyle = c.gold;
  ctx.fillStyle = c.gold;
  ctx.lineWidth = 2 * k;
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x - 22 * k, y);
  ctx.moveTo(x + 22 * k, y);
  ctx.lineTo(x + half, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 9 * k);
  ctx.lineTo(x + 9 * k, y);
  ctx.lineTo(x, y + 9 * k);
  ctx.lineTo(x - 9 * k, y);
  ctx.fill();
}

function centred(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, fontOf: (px: number) => string, px: number, color: string) {
  let size = px;
  ctx.font = fontOf(size);
  while (ctx.measureText(text).width > max && size > px * 0.45) ctx.font = fontOf((size -= 2));
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

// The sum in the display face with a smaller ₸ (that face has no such sign).
function drawSum(ctx: CanvasRenderingContext2D, c: Palette, amount: number, x: number, y: number, px: number) {
  const text = sumText(amount);
  ctx.font = display(px);
  const w = ctx.measureText(text).width;
  ctx.font = sans(px * 0.62, 400);
  const sign = ctx.measureText("₸").width;
  const gap = px * 0.16;
  const left = x - (w + gap + sign) / 2;
  ctx.fillStyle = c.hot;
  ctx.textAlign = "left";
  ctx.fillText("₸", left + w + gap, y);
  ctx.font = display(px);
  ctx.fillText(text, left, y);
}

// EAN-13 drawn in whole pixels, so no bar is blurred: `m` pixels a module, digits under it.
function drawBarcode(ctx: CanvasRenderingContext2D, c: Palette, code: string, x: number, y: number, m: number, h: number, digits: number) {
  const made: { encodings?: { data: string }[] } = {};
  JsBarcode(made, code, { format: "EAN13", flat: true });
  const bits = (made.encodings ?? []).map((e) => e.data).join("");
  const w = bits.length * m;
  const left = Math.round(x - w / 2);
  // The quiet zone a scanner needs on both sides.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(left - 11 * m, y - 4 * m, w + 22 * m, h + 8 * m + digits);
  ctx.fillStyle = c.bars;
  for (let i = 0; i < bits.length; i += 1) if (bits[i] === "1") ctx.fillRect(left + i * m, y, m, h);
  ctx.font = sans(digits, 500);
  ctx.textAlign = "center";
  ctx.fillText(`${code[0]} ${code.slice(1, 7)} ${code.slice(7)}`, x, y + h + digits * 1.15);
}

function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, c: Palette, x: number, y: number, h: number) {
  if (!img) {
    centred(ctx, "Ar Amir", x, y + h * 0.7, 600, display, h * 0.6, c.ink);
    return;
  }
  const w = (img.width / img.height) * h;
  ctx.drawImage(img, x - w / 2, y, w, h);
}

function drawCard(ctx: CanvasRenderingContext2D, c: Palette, cert: CertificateFace, img: HTMLImageElement | null) {
  const [W, H] = SIZE.card;
  ctx.strokeStyle = c.gold;
  ctx.lineWidth = 4;
  frame(ctx, 50, 50, W - 100, H - 100, 46);
  ctx.lineWidth = 2;
  frame(ctx, 68, 68, W - 136, H - 136, 46);

  // The stub with the barcode, on the right behind a dotted line.
  const cut = 1640;
  ctx.fillStyle = c.gold;
  for (let y = 130; y < H - 120; y += 26) {
    ctx.beginPath();
    ctx.arc(cut, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const x = (68 + cut) / 2;
  const max = cut - 68 - 160;
  drawLogo(ctx, img, c, x, 112, 220);
  centred(ctx, "Сыйлық сертификаты", x, 412, max, display, 50, c.soft);
  centred(ctx, "Подарочный сертификат", x, 512, max, display, 104, c.ink);
  ornament(ctx, c, x, 574, 300, 1.6);
  drawSum(ctx, c, cert.amount, x, cert.recipient ? 812 : 860, 236);
  if (cert.recipient) centred(ctx, cert.recipient, x, 940, max, display, 78, c.ink);
  centred(ctx, `Действителен до ${certificateDay(cert.expiresAt)}`, x, 1036, max, (px) => sans(px), 36, c.soft);

  const s = (cut + W - 68) / 2;
  centred(ctx, `№ ${cert.number}`, s, 300, 600, display, 84, c.ink);
  drawBarcode(ctx, c, cert.code, s, 410, 6, 330, 44);
  centred(ctx, "Для одной покупки", s, 940, 640, display, 46, c.ink);
  centred(ctx, "на любой точке Ar Amir", s, 1000, 640, display, 46, c.ink);
}

function drawPortrait(ctx: CanvasRenderingContext2D, c: Palette, cert: CertificateFace, img: HTMLImageElement | null) {
  const [W, H] = SIZE.phone;
  ctx.strokeStyle = c.gold;
  ctx.lineWidth = 3;
  frame(ctx, 34, 34, W - 68, H - 68, 34);
  ctx.lineWidth = 1.5;
  frame(ctx, 46, 46, W - 92, H - 92, 34);
  const x = W / 2;
  const max = W - 200;
  drawLogo(ctx, img, c, x, 84, 190);
  centred(ctx, "Сыйлық сертификаты", x, 336, max, display, 40, c.soft);
  centred(ctx, "Подарочный сертификат", x, 418, max, display, 80, c.ink);
  ornament(ctx, c, x, 466, 220, 1.2);
  drawSum(ctx, c, cert.amount, x, cert.recipient ? 652 : 690, 190);
  if (cert.recipient) centred(ctx, cert.recipient, x, 756, max, display, 62, c.ink);
  drawBarcode(ctx, c, cert.code, x, 838, 7, 280, 46);
  centred(ctx, "Для одной покупки на любой точке Ar Amir", x, 1262, max, display, 38, c.ink);
  centred(ctx, `№ ${cert.number}  ·  действителен до ${certificateDay(cert.expiresAt)}`, x, 1318, max, (px) => sans(px), 30, c.soft);
}

// The New Year pair. The ornament is a ready picture (tools/certificate-art.js); the words go on top.
const FESTIVE = { ...COLOR, paper: "#fef9f4", ink: "#5f2908", soft: "#8a5a37", hot: "#5f2908" };
const CREAM = "#fdf0dc";

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

function drawNewYearCard(ctx: CanvasRenderingContext2D, cert: CertificateFace, img: HTMLImageElement | null) {
  const c = FESTIVE;
  const x = 930;
  const max = 1180;
  drawLogo(ctx, img, c, x, 64, 340);
  centred(ctx, "Подарочный сертификат", x, 512, max, display, 92, c.ink);
  ornament(ctx, { ...c, gold: "#d59238" }, x, 566, 280, 1.6);
  drawSum(ctx, c, cert.amount, x, cert.recipient ? 778 : 800, 232);
  if (cert.recipient) centred(ctx, cert.recipient, x, 876, 1000, display, 70, c.ink);
  centred(ctx, "Жаңа жылыңызбен!  ·  С Новым годом!", x, cert.recipient ? 962 : 922, 1000, display, 56, "#a9661c");
  centred(ctx, `Действителен до ${certificateDay(cert.expiresAt)}`, x, 1036, 700, (px) => sans(px), 34, c.soft);

  const s = 2085;
  centred(ctx, `№ ${cert.number}`, 1905, 372, 300, display, 78, CREAM);
  panel(ctx, s - 356, 424, 712, 440, 34);
  drawBarcode(ctx, c, cert.code, s, 464, 6, 300, 46);
  centred(ctx, "Для одной покупки", s, 958, 640, display, 50, CREAM);
  centred(ctx, "на любой точке Ар Амир", s, 1022, 640, display, 50, CREAM);
}

function drawNewYearPhone(ctx: CanvasRenderingContext2D, cert: CertificateFace, img: HTMLImageElement | null) {
  const c = FESTIVE;
  const [W] = NEW_YEAR_PHONE;
  const x = W / 2;
  drawLogo(ctx, img, c, x, 214, 280);
  centred(ctx, "Подарочный сертификат", x, 594, W - 200, display, 78, c.ink);
  ornament(ctx, { ...c, gold: "#d59238" }, x, 640, 210, 1.2);
  drawSum(ctx, c, cert.amount, x, cert.recipient ? 806 : 826, 186);
  if (cert.recipient) centred(ctx, cert.recipient, x, 884, W - 240, display, 58, c.ink);
  centred(ctx, "Жаңа жылыңызбен!  ·  С Новым годом!", x, cert.recipient ? 950 : 922, W - 240, display, 44, "#a9661c");
  panel(ctx, x - 414, 984, 828, 366, 30);
  drawBarcode(ctx, c, cert.code, x, 1016, 7, 240, 44);
  centred(ctx, "Для одной покупки на любой точке Ар Амир", x, 1400, 600, display, 32, c.ink);
  centred(ctx, `№ ${cert.number}  ·  до ${certificateDay(cert.expiresAt)}`, x, 1444, 440, (px) => sans(px), 28, c.soft);
}

export async function renderCertificate(cert: CertificateFace, form: CertificateForm): Promise<HTMLCanvasElement> {
  const festive = form !== "slip" && isNewYearPaper(cert.madeAt);
  const [, img, art] = await Promise.all([
    loadFaces(),
    loadPicture(form === "slip" ? "logo-wordmark.png" : "logo-dasturli.webp"),
    festive ? loadPicture(`certificate-newyear-${form}.webp`) : null,
  ]);
  const [w, h] = festive && form === "phone" ? NEW_YEAR_PHONE : SIZE[form];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const c = form === "slip" ? BLACK : COLOR;
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, w, h);
  if (art) {
    ctx.drawImage(art, 0, 0, w, h);
    if (form === "card") drawNewYearCard(ctx, cert, img);
    else drawNewYearPhone(ctx, cert, img);
    return canvas;
  }
  if (form === "card") drawCard(ctx, c, cert, img);
  else drawPortrait(ctx, c, cert, img);
  return canvas;
}

export async function certificatePng(cert: CertificateFace, form: CertificateForm): Promise<Blob> {
  const canvas = await renderCertificate(cert, form);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/png"));
}

export const certificateFileName = (cert: CertificateFace) => `Сертификат ${cert.number} — ${cert.amount} тенге.png`;

// Papers made ahead, three to an A4 sheet, to print and cut.
export function certificateSheetsHtml(sources: string[]): string {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Подарочные сертификаты</title><style>@page{size:A4 portrait;margin:0}body{margin:0}section{box-sizing:border-box;width:210mm;height:296.5mm;padding:9mm 10mm;break-after:page}section:last-child{break-after:auto}img{display:block;width:${CARD_MM[0]}mm;height:${CARD_MM[1]}mm;margin-bottom:5mm;outline:0.2mm dashed #a8a29e}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${Array.from({ length: Math.ceil(sources.length / 3) }, (_, i) => `<section>${sources.slice(i * 3, i * 3 + 3).map((src) => `<img src="${src}" alt="">`).join("")}</section>`).join("")}</body></html>`;
}

// The page to print. `card`: A4 with cut lines; `slip`: the receipt printer's own narrow roll.
export function certificatePrintHtml(src: string, form: "card" | "slip"): string {
  const style =
    form === "card"
      ? `@page{size:A4 portrait;margin:10mm}body{margin:0}img{display:block;width:${CARD_MM[0]}mm;height:${CARD_MM[1]}mm;outline:0.2mm dashed #a8a29e}`
      : `@page{margin:0}body{margin:0}img{display:block;width:100%;max-width:76mm;margin:0 auto}`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Подарочный сертификат</title><style>${style}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body><img src="${src}" alt="Подарочный сертификат" onload="setTimeout(function(){window.focus();window.print()},50)"></body></html>`;
}

// Must run inside the press itself (`src` is ready by then), or the browser blocks the window.
export function printCertificate(src: string, form: "card" | "slip"): boolean {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(certificatePrintHtml(src, form));
  win.document.close();
  return true;
}
