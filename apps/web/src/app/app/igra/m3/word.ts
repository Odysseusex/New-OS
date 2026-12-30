// The game's praise («Вкусно!», «Идеально!»): golden letters, a white rim, a red one under it. Drawn once, then moved about.
export function wordWidth(lines: string[], px: number, face: string) {
  const g = document.createElement("canvas").getContext("2d")!;
  g.font = `900 ${px}px ${face}`;
  return Math.max(...lines.map((l) => g.measureText(l).width)) + px;
}
export function wordPic(lines: string[], px: number, face: string): HTMLCanvasElement {
  const w = wordWidth(lines, px, face), step = px * 1.08;
  const pic = document.createElement("canvas");
  pic.width = Math.max(1, Math.round(w));
  pic.height = Math.max(1, Math.round(px * 1.7 + step * (lines.length - 1)));
  const g = pic.getContext("2d")!;
  g.font = `900 ${px}px ${face}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = px * 0.3;
  g.strokeStyle = "#b3261a";
  lines.forEach((l, i) => g.strokeText(l, w / 2, px * 0.92 + i * step));
  g.lineWidth = px * 0.14;
  g.strokeStyle = "#ffffff";
  lines.forEach((l, i) => g.strokeText(l, w / 2, px * 0.85 + i * step));
  lines.forEach((l, i) => {
    const f = g.createLinearGradient(0, px * 0.4 + i * step, 0, px * 1.3 + i * step);
    f.addColorStop(0, "#ffe14d");
    f.addColorStop(1, "#ff8a00");
    g.fillStyle = f;
    g.fillText(l, w / 2, px * 0.85 + i * step);
  });
  return pic;
}
