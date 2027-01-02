#!/usr/bin/env node
// «Вопросы» to the bakers, for a session working as «Помощник» (docs/ASSISTANT.md, «Вопросы пекарям»).
//
//   node tools/baker-questions.js people                      who can be asked (id, name)
//   node tools/baker-questions.js ask questions.json [--dry]  put the questions (see the shape below)
//   node tools/baker-questions.js answers                     answers waiting to be read
//   node tools/baker-questions.js open                        what still waits for an answer
//   node tools/baker-questions.js close <№> ["Занесли: …"]    read and dealt with
//   node tools/baker-questions.js reask <№> "что уточнить" [имя]
//   node tools/baker-questions.js cancel <№>
//
// questions.json — a list; photos are files on this machine, `crop` and `box` are PIXELS of that file:
//   [{ "key": "nuts-2026-12-22",            // own unique key: a repeated run never asks twice
//      "title": "Накладная от 22 декабря",
//      "to": ["Салтанат"],                  // part of a name; leave out = everybody
//      "photos": [{ "file": "/abs/a.jpg", "caption": "22 декабря", "crop": [0,200,900,700],
//                   "marks": [{ "label": "А", "box": [150,500,660,370] }] }],
//      "parts": [{ "text": "Орех 15 кг, изюм 10 кг. Верно?", "options": ["Да, верно"] },
//                { "text": "У кого купили?", "hint": "Имя или магазин" }] }]
// «Не знаю» and «Свой ответ» are on every part by themselves: do not add them as options.
//
// Run with NODE_PATH=/opt/node22/lib/node_modules (photos are cropped and shrunk in Chromium).
const fs = require("fs");

// Node's fetch goes past the session's proxy (and so without the key) unless it is told at start.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const { status } = require("child_process").spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } });
  process.exit(status ?? 1);
}

const API = process.env.BAKER_API || "https://bakery-os-api.onrender.com/api";
const TOKEN = process.env.BAKER_TOKEN || "x"; // the session's proxy puts the real key in
const MAX_CHARS = 880_000;

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${[].concat(data?.message ?? "").join("; ")}`);
  return data;
}

const letter = (i) => "АБВГДЕ"[i] ?? String(i + 1);
function print(q) {
  console.log(`\n№ ${q.number} · ${q.title} · ${q.status}${q.assignees.length ? ` · кому: ${q.assignees.map((a) => a.name).join(", ")}` : ""}`);
  q.parts.forEach((p, i) => console.log(`  ${letter(i)}. ${p.text}${q.answerTexts ? `\n     → ${q.answerTexts[i]}` : ""}`));
  if (q.answeredAt) console.log(`  ответ: ${q.answeredByName}, ${new Date(q.answeredAt).toLocaleString("ru-RU", { timeZone: "Asia/Almaty" })}`);
  for (const e of q.earlier) console.log(`  раньше (${e.answeredByName}): ${e.answerTexts.join(" · ")}`);
}
async function byNumber(n) {
  const q = (await call("GET", "/baker/questions")).find((r) => r.number === Number(n));
  if (!q) throw new Error(`Вопроса № ${n} нет`);
  return q;
}
function personId(people, name) {
  const found = people.filter((p) => p.name.toLowerCase().includes(name.toLowerCase()));
  if (found.length !== 1) throw new Error(`«${name}»: ${found.length ? `подходят ${found.map((p) => p.name).join(", ")}` : "такого сотрудника нет"}`);
  return found[0].id;
}

// Crop, shrink to ≤ 1600 px and turn the pixel boxes into shares of the cropped picture.
async function preparePhoto(page, photo) {
  const ext = /\.png$/i.test(photo.file) ? "png" : /\.webp$/i.test(photo.file) ? "webp" : "jpeg";
  const src = `data:image/${ext};base64,${fs.readFileSync(photo.file).toString("base64")}`;
  return page.evaluate(
    async ({ src, crop, marks, max }) => {
      const img = new Image();
      await new Promise((ok, no) => ((img.onload = ok), (img.onerror = () => no(new Error("Фото не открылось"))), (img.src = src)));
      const [x, y, w, h] = crop ?? [0, 0, img.naturalWidth, img.naturalHeight];
      if (x < 0 || y < 0 || x + w > img.naturalWidth || y + h > img.naturalHeight) throw new Error(`crop выходит за фото ${img.naturalWidth}×${img.naturalHeight}`);
      const clamp = (n) => Math.min(1, Math.max(0, n));
      const shares = (marks ?? []).map((m) => {
        const left = clamp((m.box[0] - x) / w), top = clamp((m.box[1] - y) / h);
        return { ...(m.label ? { label: m.label } : {}), x: left, y: top, w: clamp((m.box[0] + m.box[2] - x) / w) - left, h: clamp((m.box[1] + m.box[3] - y) / h) - top };
      });
      if (shares.some((m) => m.w <= 0 || m.h <= 0)) throw new Error("Рамка вне фото");
      for (const [side, quality] of [[1600, 0.8], [1600, 0.65], [1400, 0.6], [1200, 0.5]]) {
        const k = Math.min(1, side / Math.max(w, h));
        const c = document.createElement("canvas");
        c.width = Math.round(w * k);
        c.height = Math.round(h * k);
        const g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= max) return { dataUrl, width: c.width, height: c.height, marks: shares };
      }
      throw new Error("Фото слишком большое");
    },
    { src, crop: photo.crop, marks: photo.marks, max: MAX_CHARS },
  );
}

async function ask(file, dry) {
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const people = await call("GET", "/baker/questions/people");
  const keys = list.map((q) => q.key);
  if (keys.some((k) => !k || k.length < 6) || new Set(keys).size !== keys.length) throw new Error("У каждого вопроса свой key, не короче 6 знаков");
  // Everything is checked before the first question is written.
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const ready = [];
  try {
    const page = await browser.newPage();
    for (const q of list) {
      const photos = [];
      for (const p of q.photos ?? []) photos.push({ ...(p.caption ? { caption: p.caption } : {}), ...(await preparePhoto(page, p)) });
      ready.push({ q, photos, assigneeIds: (q.to ?? []).map((n) => personId(people, n)) });
    }
  } finally {
    await browser.close();
  }
  if (dry) return console.log(`Проверено, не отправлено: вопросов ${ready.length}, фото ${ready.reduce((n, r) => n + r.photos.length, 0)}`);
  const ids = [];
  for (const { q, photos, assigneeIds } of ready) {
    const made = await call("POST", "/baker/questions", { clientId: q.key, title: q.title, comment: q.comment, parts: q.parts, assigneeIds });
    if (made.status !== "DRAFT") {
      console.log(`№ ${made.number} уже задан раньше (${q.key}) — пропущен`);
      continue;
    }
    // A run cut short is continued where it stopped.
    for (const p of photos.slice(made.photos.length)) await call("POST", `/baker/questions/${made.id}/photos`, p);
    ids.push(made.id);
  }
  if (ids.length) (await call("POST", "/baker/questions/open", { ids })).forEach(print);
}

(async () => {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === "people") (await call("GET", "/baker/questions/people")).forEach((p) => console.log(`${p.id}  ${p.name}  (${p.role}, ${p.locationName ?? "—"})`));
  else if (cmd === "ask" && a) await ask(a, process.argv.includes("--dry"));
  else if (cmd === "answers" || cmd === "open") {
    const list = await call("GET", `/baker/questions?status=${cmd === "open" ? "OPEN" : "ANSWERED"}`);
    if (!list.length) console.log(cmd === "open" ? "Все вопросы отвечены" : "Новых ответов нет");
    list.forEach(print);
  } else if (cmd === "close" && a) {
    const q = await byNumber(a);
    print(await call("POST", `/baker/questions/${q.id}/close`, { answeredAt: q.answeredAt ?? undefined, note: b }));
  } else if (cmd === "reask" && a && b) {
    const q = await byNumber(a);
    const assigneeIds = c ? [personId(await call("GET", "/baker/questions/people"), c)] : undefined;
    print(await call("POST", `/baker/questions/${q.id}/reask`, { followUp: b, assigneeIds }));
  } else if (cmd === "cancel" && a) print(await call("POST", `/baker/questions/${(await byNumber(a)).id}/cancel`));
  else {
    console.log("people | ask <file.json> [--dry] | answers | open | close <№> [note] | reask <№> \"…\" [имя] | cancel <№>");
    process.exitCode = 1;
  }
})().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
