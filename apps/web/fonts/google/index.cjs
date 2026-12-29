// The typefaces of the project, kept here instead of being fetched from Google during every build: on 27.12.2026 Google
// began answering with addresses Next.js 14 cannot read, and no build went through. next/font asks this file (see
// next.config.mjs). After adding a font or a weight in a layout run: node tools/fonts.js
const fs = require("fs");
const path = require("path");
const list = JSON.parse(fs.readFileSync(path.join(__dirname, "fonts.json"), "utf8"));
module.exports = new Proxy({}, {
  get(_, url) {
    if (typeof url !== "string" || !url.startsWith("https:")) return undefined;
    if (process.env.FONTS_RECORD) {
      fs.appendFileSync(process.env.FONTS_RECORD, url + "\n");
      return "@font-face { font-family: 'x'; src: url(https://x/x.woff2) format('woff2'); }";
    }
    return list[url]?.replaceAll("url(./", `url(${__dirname.replaceAll("\\", "/")}/`);
  },
});
