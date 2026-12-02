import type { ShelfCountReportPointDto } from "@bakery-os/shared";
import { UNIT_LABELS_RU } from "@bakery-os/shared";
import { formatQuantity } from "@/lib/format";
import { inStockFirst } from "@/components/shelf-count-report";

// A point's sent count as a picture for a messenger — drawn on a canvas by hand like the накладная
// (lib/waybill-image.ts): 1080 wide at double sharpness, white, quiet. Only counted quantities.

const W = 1080;
const PAD = 72;
const FONT = `-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
const INK = "#1c1917";
const MUTED = "#78716c";
const LINE = "#e7e1d9";
const font = (px: number, weight = 400) => `${weight} ${px}px ${FONT}`;

const dayLabel = (key: string) => key.split("-").reverse().join(".");
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" });

type Row = { kind: "group"; text: string } | { kind: "line"; name: string; qty: string; zero: boolean };

function rowsOf(point: ShelfCountReportPointDto): Row[] {
  // The same order as the screen: what is on the shelf by category, then «Нет на полке».
  return inStockFirst(point.lines).map((r) =>
    r.kind === "group"
      ? { kind: "group", text: r.text }
      : { kind: "line", name: r.line.productName, qty: r.line.quantity > 0 ? `${formatQuantity(r.line.quantity)} ${UNIT_LABELS_RU[r.line.unit]}` : "нет", zero: r.line.quantity <= 0 },
  );
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}

export async function renderCountPng(point: ShelfCountReportPointDto, date: string): Promise<Blob> {
  const rows = rowsOf(point);
  const HEAD = 300;
  const GROUP_H = 64;
  const LINE_H = 58;
  const FOOT = 130;
  const height = HEAD + rows.reduce((h, r) => h + (r.kind === "group" ? GROUP_H : LINE_H), 0) + FOOT;
  const scale = Math.min(2, Math.sqrt(16_000_000 / (W * height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = MUTED;
  ctx.font = font(30, 500);
  ctx.fillText("Пересчёт остатков", PAD, PAD + 30);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.font = font(32, 600);
  ctx.fillText("Ar-Amir", W - PAD, PAD + 30);
  ctx.textAlign = "left";

  ctx.fillStyle = INK;
  ctx.font = font(56, 600);
  ctx.fillText(fit(ctx, point.locationName, W - PAD * 2), PAD, PAD + 120);
  ctx.fillStyle = MUTED;
  ctx.font = font(30);
  ctx.fillText(`${dayLabel(date)}${point.sentAt ? ` · отправлен в ${timeLabel(point.sentAt)}` : ""}`, PAD, PAD + 172);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, HEAD - 40);
  ctx.lineTo(W - PAD, HEAD - 40);
  ctx.stroke();

  let y = HEAD;
  for (const r of rows) {
    if (r.kind === "group") {
      ctx.fillStyle = MUTED;
      ctx.font = font(26, 600);
      ctx.fillText(r.text.toUpperCase(), PAD, y + 40);
      y += GROUP_H;
      continue;
    }
    ctx.font = font(32, 600);
    const qtyWidth = ctx.measureText(r.qty).width;
    ctx.fillStyle = r.zero ? MUTED : INK;
    ctx.textAlign = "right";
    ctx.fillText(r.qty, W - PAD, y + 38);
    ctx.textAlign = "left";
    ctx.font = font(32);
    ctx.fillText(fit(ctx, r.name, W - PAD * 2 - qtyWidth - 40), PAD, y + 38);
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, y + LINE_H - 1);
    ctx.lineTo(W - PAD, y + LINE_H - 1);
    ctx.stroke();
    y += LINE_H;
  }
  ctx.fillStyle = INK;
  ctx.font = font(32, 600);
  ctx.fillText(`Есть на полке: ${point.lines.filter((l) => l.quantity > 0).length} из ${point.lines.length}`, PAD, y + 76);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Не удалось нарисовать картинку"))), "image/png"));
}

export const countFileName = (point: ShelfCountReportPointDto, date: string) =>
  `Пересчёт ${point.locationName.replace(/[\\/:*?"<>|«»]/g, "").trim()} ${dayLabel(date)}.png`;
