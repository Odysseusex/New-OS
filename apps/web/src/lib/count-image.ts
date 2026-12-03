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

// A sent count as phone-shaped pages (owner, 03.12.2026: one tall picture of ~250 rows was unreadable once a
// messenger shrank it). What is on the shelf: one row per product by category; «Нет на полке»: the names run on
// as a paragraph — a row each made two thirds of the old picture.
const PAGE_H = 1920;
const HEAD_FIRST = 300;
const HEAD_NEXT = 220;
const GROUP_H = 64;
const LINE_H = 58;
const PARA_H = 46;
const FOOT_H = 120;

type Item =
  | { kind: "group"; text: string; absent: boolean }
  | { kind: "line"; name: string; qty: string }
  | { kind: "para"; text: string };

const heightOf = (i: Item) => (i.kind === "group" ? GROUP_H : i.kind === "line" ? LINE_H : PARA_H);

function wrap(ctx: CanvasRenderingContext2D, words: string[], width: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} · ${w}` : w;
    if (cur && ctx.measureText(next).width > width) {
      out.push(`${cur} ·`);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

function itemsOf(ctx: CanvasRenderingContext2D, point: ShelfCountReportPointDto): Item[] {
  const items: Item[] = [];
  for (const r of inStockFirst(point.lines)) {
    if (r.kind === "group") {
      if (!r.absent) items.push({ kind: "group", text: r.text, absent: false });
      continue;
    }
    if (r.line.quantity > 0) items.push({ kind: "line", name: r.line.productName, qty: `${formatQuantity(r.line.quantity)} ${UNIT_LABELS_RU[r.line.unit]}` });
  }
  const absent = point.lines.filter((l) => l.quantity <= 0).map((l) => fitWord(l.productName));
  if (absent.length > 0) {
    items.push({ kind: "group", text: `Нет на полке · ${absent.length}`, absent: true });
    ctx.font = font(28);
    for (const text of wrap(ctx, absent, W - PAD * 2)) items.push({ kind: "para", text });
  }
  return items;
}

// A product name never breaks inside the paragraph; an absurdly long one is cut.
const fitWord = (name: string) => (name.length > 48 ? `${name.slice(0, 47)}…` : name);

function paginate(items: Item[]): Item[][] {
  const pages: Item[][] = [];
  let page: Item[] = [];
  let room = PAGE_H - HEAD_FIRST - PAD;
  let group: Extract<Item, { kind: "group" }> | null = null;
  items.forEach((item, i) => {
    const h = heightOf(item);
    // A heading never ends a page alone; the last page keeps room for the total.
    const need = h + (item.kind === "group" ? heightOf(items[i + 1] ?? item) : 0) + (i === items.length - 1 ? FOOT_H : 0);
    if (page.length > 0 && need > room) {
      pages.push(page);
      page = [];
      room = PAGE_H - HEAD_NEXT - PAD;
      // A section that runs on says so at the top of the next page.
      if (item.kind !== "group" && group) {
        page.push({ ...group, text: `${group.text} (продолжение)` });
        room -= GROUP_H;
      }
    }
    if (item.kind === "group") group = item;
    page.push(item);
    room -= h;
  });
  pages.push(page);
  return pages;
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}

function hairline(ctx: CanvasRenderingContext2D, y: number, width = 1) {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
}

function drawPage(point: ShelfCountReportPointDto, date: string, items: Item[], index: number, total: number): Promise<Blob> {
  const last = index === total - 1;
  const head = index === 0 ? HEAD_FIRST : HEAD_NEXT;
  // Every page is the same phone shape except a short last one.
  const height = last ? Math.min(PAGE_H, head + items.reduce((h, i) => h + heightOf(i), 0) + FOOT_H + PAD / 2) : PAGE_H;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = "alphabetic";

  const pageLabel = total > 1 ? ` · ${index + 1} из ${total}` : "";
  ctx.fillStyle = MUTED;
  ctx.font = font(30, 500);
  ctx.fillText(`Пересчёт остатков${pageLabel}`, PAD, PAD + 30);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.font = font(32, 600);
  ctx.fillText("Ar-Amir", W - PAD, PAD + 30);
  ctx.textAlign = "left";
  if (index === 0) {
    ctx.fillStyle = INK;
    ctx.font = font(56, 600);
    ctx.fillText(fit(ctx, point.locationName, W - PAD * 2), PAD, PAD + 120);
    ctx.fillStyle = MUTED;
    ctx.font = font(30);
    ctx.fillText(`${dayLabel(date)}${point.sentAt ? ` · отправлен в ${timeLabel(point.sentAt)}` : ""}`, PAD, PAD + 172);
  } else {
    ctx.fillStyle = INK;
    ctx.font = font(40, 600);
    ctx.fillText(fit(ctx, `${point.locationName} · ${dayLabel(date)}`, W - PAD * 2), PAD, PAD + 92);
  }
  hairline(ctx, head - 40, 2);

  let y = head;
  for (const r of items) {
    if (r.kind === "group") {
      ctx.fillStyle = r.absent ? "#b91c1c" : MUTED;
      ctx.font = font(26, 600);
      ctx.fillText(r.text.toUpperCase(), PAD, y + 40);
    } else if (r.kind === "para") {
      ctx.fillStyle = INK;
      ctx.font = font(28);
      ctx.fillText(r.text, PAD, y + 32);
    } else {
      ctx.font = font(32, 600);
      const qtyWidth = ctx.measureText(r.qty).width;
      ctx.fillStyle = INK;
      ctx.textAlign = "right";
      ctx.fillText(r.qty, W - PAD, y + 38);
      ctx.textAlign = "left";
      ctx.font = font(32);
      ctx.fillText(fit(ctx, r.name, W - PAD * 2 - qtyWidth - 40), PAD, y + 38);
      hairline(ctx, y + LINE_H - 1);
    }
    y += heightOf(r);
  }
  if (last) {
    ctx.fillStyle = INK;
    ctx.font = font(32, 600);
    ctx.fillText(`Есть на полке: ${point.lines.filter((l) => l.quantity > 0).length} из ${point.lines.length}`, PAD, y + 76);
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Не удалось нарисовать картинку"))), "image/png"));
}

export type CountPicture = { key: string; alt: string; blob: Blob; name: string };

// One point's count as pictures, one per page, in order.
export async function renderCountPages(point: ShelfCountReportPointDto, date: string): Promise<CountPicture[]> {
  const measure = document.createElement("canvas").getContext("2d")!;
  const pages = paginate(itemsOf(measure, point));
  const out: CountPicture[] = [];
  for (let i = 0; i < pages.length; i++) {
    const suffix = pages.length > 1 ? ` (${i + 1} из ${pages.length})` : "";
    out.push({
      key: `${point.locationId}:${i}`,
      alt: `Пересчёт: ${point.locationName}${suffix}`,
      blob: await drawPage(point, date, pages[i], i, pages.length),
      name: countFileName(point, date).replace(/\.png$/, `${suffix}.png`),
    });
  }
  return out;
}

export const countFileName = (point: ShelfCountReportPointDto, date: string) =>
  `Пересчёт ${point.locationName.replace(/[\\/:*?"<>|«»]/g, "").trim()} ${dayLabel(date)}.png`;
