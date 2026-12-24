// ถ่ายภาพร่างจอทุกไฟล์ใน screens.json → png/<ชื่อ>.png (ใช้ puppeteer-core ของ /root/dive3d)
const puppeteer = require("/root/dive3d/node_modules/puppeteer-core");
const path = require("path");
(async () => {
  const only = process.argv.slice(2);
  const screens = require("./screens.json").filter((s) => !only.length || only.includes(s.name));
  const b = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox"] });
  const p = await b.newPage();
  for (const s of screens) {
    await p.setViewport({ width: s.w, height: s.h, deviceScaleFactor: s.w > 500 ? 1.5 : 2 });
    await p.goto("file://" + path.join(__dirname, s.name + ".html"));
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(__dirname, "png", s.name + ".png") });
  }
  await b.close();
  console.log(screens.length, "shots");
})();
