// Fetches every Google typeface the layouts name into fonts/google (CSS + woff2). Run after changing a next/font call.
const { execSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, ".."), out = path.join(root, "fonts/google");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36";
const SUBSETS = ["cyrillic-ext", "cyrillic", "latin-ext", "latin"];
const get = (url, ...more) => execSync(["curl", "-sSf", "--retry", "3", "-A", JSON.stringify(UA), ...more, JSON.stringify(url)].join(" "), { maxBuffer: 1 << 26 });

const record = path.join(os.tmpdir(), `fonts-${process.pid}.txt`);
fs.writeFileSync(record, "");
execSync("./node_modules/.bin/next build --no-lint", { cwd: root, stdio: "ignore", env: { ...process.env, FONTS_RECORD: record } });
const urls = [...new Set(fs.readFileSync(record, "utf8").split("\n").filter(Boolean))].sort();
fs.unlinkSync(record);

for (const f of fs.readdirSync(out)) if (f.endsWith(".woff2")) fs.unlinkSync(path.join(out, f));
const files = new Map(), list = {};
for (const url of urls) {
  let css;
  // Google answers with a different kind of address now and then; only the plain files are wanted
  for (let i = 0; i < 40; i++) {
    css = get(url).toString();
    if (!/url\((?![^)]*\.woff2\))/.test(css)) break;
    if (i === 39) throw new Error("No plain font files for " + url);
  }
  list[url] = css.split("/* ").filter((x) => SUBSETS.includes(x.split(" */")[0])).map((x) => "/* " + x).join("").replace(/url\((https:[^)]+)\)/g, (_, u) => {
    if (!files.has(u)) {
      const name = `${u.split("/s/")[1].split("/")[0]}-${files.size}.woff2`;
      fs.writeFileSync(path.join(out, name), get(u));
      files.set(u, name);
    }
    return `url(./${files.get(u)})`;
  });
  console.log(url);
}
fs.writeFileSync(path.join(out, "fonts.json"), JSON.stringify(list, null, 1) + "\n");
