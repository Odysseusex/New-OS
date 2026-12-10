// The ERP's colours, chosen per device (owner, 10.12.2026: «попробовать более лаконичные цвета» on the till).
// Only the colour tokens of globals.css change (a `data-palette` on <html>); layout and design stay as they are.
// Kept in this device's browser only, applied before the first paint like the screen scale.
export const UI_PALETTES = [
  { key: "terracotta", label: "Терракота", swatch: "#a85333" },
  { key: "graphite", label: "Графит", swatch: "#27272a" },
  { key: "navy", label: "Тёмно-синий", swatch: "#1e3a5f" },
  { key: "green", label: "Зелёный", swatch: "#2f5d50" },
] as const;
export type UiPalette = (typeof UI_PALETTES)[number]["key"];
const KEY = "ui-palette";
const DEFAULT: UiPalette = "terracotta";

export function readUiPalette(): UiPalette {
  try {
    const value = localStorage.getItem(KEY);
    return UI_PALETTES.some((p) => p.key === value) ? (value as UiPalette) : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export function applyUiPalette(palette: UiPalette) {
  if (palette === DEFAULT) document.documentElement.removeAttribute("data-palette");
  else document.documentElement.setAttribute("data-palette", palette);
  try {
    if (palette === DEFAULT) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, palette);
  } catch {
    // storage unavailable: the colours hold until the page is reloaded
  }
}

// Runs before the first paint (root layout). The public site and the customer app keep their own colours.
export const UI_PALETTE_BOOT_SCRIPT = `try{var p=localStorage.getItem("${KEY}");if(p&&location.pathname.indexOf("/ar-amir")!==0&&location.pathname.indexOf("/app")!==0)document.documentElement.setAttribute("data-palette",p)}catch(e){}`;
