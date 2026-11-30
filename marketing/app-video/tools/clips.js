// The living characters of the «Игра» film: assets/igra/src/<name>.mp4 (1920 × 1080, 24 fps, 5 s,
// first frame = last frame) → assets/igra/clips/<name>/001.jpg … 120.jpg, read by src/igra/igra.js.
//   node tools/clips.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const src = path.join(__dirname, "..", "assets", "igra", "src");
for (const file of fs.readdirSync(src).filter((f) => f.endsWith(".mp4"))) {
  const dir = path.join(src, "..", "clips", path.basename(file, ".mp4"));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(src, file), "-frames:v", "120", "-q:v", "2", path.join(dir, "%03d.jpg")]);
  console.log(file, "→", fs.readdirSync(dir).length, "frames");
}
