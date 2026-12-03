import { Unit } from "./catalog";

// Goods sold by weight (sausage, smoked meat — every piece weighs differently).
//
// A piece carries a «weight label»: an EAN-13 that starts with 2 (the range shops
// keep for their own in-store codes) and holds the product and the weight, the same
// layout every label-printing scale uses:
//
//   21 PPPPP WWWWW C     21 = our prefix, P = product code, W = grams, C = check digit
//
// The product code is the number at the end of the product's SKU (PRD-000470 → 00470),
// so no new field is needed. A SKU without such a number, or with one above 99999,
// cannot have weight labels; the till still takes a typed weight for it.

export const WEIGHT_BARCODE_PREFIX = "21";
const MAX_GRAMS = 99999;

// A product the till sells by weight: one typed or scanned weight per piece.
export function isWeighedUnit(unit: Unit | string): boolean {
  return unit === Unit.KG;
}

// «PRD-000470» → «00470»; null when the SKU ends in no number or one too long.
export function weightProductCode(sku: string | null | undefined): string | null {
  const match = /(\d+)\s*$/.exec(sku ?? "");
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isInteger(n) || n < 0 || n > 99999) return null;
  return String(n).padStart(5, "0");
}

export function ean13CheckDigit(first12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10);
}

// The 13 digits for one piece, or null when the SKU has no usable number or the weight is
// outside 0.001…99.999 kg.
export function buildWeightBarcode(sku: string, weightKg: number): string | null {
  const code = weightProductCode(sku);
  const grams = Math.round(weightKg * 1000);
  if (!code || !Number.isFinite(grams) || grams <= 0 || grams > MAX_GRAMS) return null;
  const first12 = `${WEIGHT_BARCODE_PREFIX}${code}${String(grams).padStart(5, "0")}`;
  return first12 + ean13CheckDigit(first12);
}

// A scanned code → product code + weight; null for anything that is not one of our weight
// labels (wrong length, prefix or check digit), so ordinary barcodes are never misread.
export function parseWeightBarcode(raw: string): { productCode: string; weightKg: number } | null {
  const code = raw.trim();
  if (!/^\d{13}$/.test(code) || !code.startsWith(WEIGHT_BARCODE_PREFIX)) return null;
  if (ean13CheckDigit(code.slice(0, 12)) !== code[12]) return null;
  const grams = Number(code.slice(7, 12));
  if (grams <= 0) return null;
  return { productCode: code.slice(2, 7), weightKg: grams / 1000 };
}

// Price of one weighed piece, rounded to the тиын the way the sale line is.
export function weighedPrice(weightKg: number, pricePerKg: number): number {
  return Math.round(weightKg * pricePerKg * 100) / 100;
}

// A USB scanner is a keyboard: it presses the keys for «PRD-000121», and with the Russian layout
// switched on the till receives «ЗКВ-000121». This turns such text back into what the keys meant
// (the standard ЙЦУКЕН ↔ QWERTY positions), so a label with letters in its code still rings up.
const RU_KEYS = "йцукенгшщзхъфывапролджэячсмитьбюё";
const EN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
export function fromRussianLayout(text: string): string {
  let out = "";
  for (const ch of text) {
    const lower = ch.toLowerCase();
    const i = RU_KEYS.indexOf(lower);
    if (i < 0) {
      out += ch;
      continue;
    }
    const en = EN_KEYS[i];
    out += ch === lower ? en : en.toUpperCase();
  }
  return out;
}

// A piece label (a cake, anything counted in pieces) carries only digits too: EAN-13
// `22 PPPPP 00000 C`, P = the number at the end of the SKU. Letters in a barcode («PRD-000121») are
// typed wrong by a scanner under the Russian layout; digits are the same on every layout.
export const PIECE_BARCODE_PREFIX = "22";

export function buildPieceBarcode(sku: string): string | null {
  const code = weightProductCode(sku);
  if (!code) return null;
  const first12 = `${PIECE_BARCODE_PREFIX}${code}00000`;
  return first12 + ean13CheckDigit(first12);
}

// The product code of one of our piece labels; null for anything else.
export function parsePieceBarcode(raw: string): string | null {
  const code = raw.trim();
  if (!/^\d{13}$/.test(code) || !code.startsWith(PIECE_BARCODE_PREFIX)) return null;
  if (ean13CheckDigit(code.slice(0, 12)) !== code[12]) return null;
  return code.slice(2, 7);
}
