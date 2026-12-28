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
}
export type CertificateForm = "card" | "phone" | "slip";

const SIZE: Record<CertificateForm, [number, number]> = { card: [2480, 1160], phone: [1080, 1420], slip: [1080, 1420] };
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

let logo: Promise<HTMLImageElement | null> | null = null;
const loadLogo = () =>
  (logo ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/site/promo/logo-wordmark.png";
  }));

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

export async function renderCertificate(cert: CertificateFace, form: CertificateForm): Promise<HTMLCanvasElement> {
  const [, img] = await Promise.all([loadFaces(), loadLogo()]);
  const [w, h] = SIZE[form];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const c = form === "slip" ? BLACK : COLOR;
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, w, h);
  if (form === "card") drawCard(ctx, c, cert, img);
  else drawPortrait(ctx, c, cert, img);
  return canvas;
}

export async function certificatePng(cert: CertificateFace, form: CertificateForm): Promise<Blob> {
  const canvas = await renderCertificate(cert, form);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/png"));
}

export const certificateFileName = (cert: CertificateFace) => `Сертификат ${cert.number} — ${cert.amount} тенге.png`;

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
