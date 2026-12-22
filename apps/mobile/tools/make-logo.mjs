// สร้างไฟล์โลโก้ + สี่กลีบ (22 ธ.ค. 2026): ไอคอนแอป/splash ใน apps/mobile/assets + public/lekaa-loading.svg (เอฟเฟกต์ 1)
//   รันจากรากรีโป: node apps/mobile/tools/make-logo.mjs · ไอคอน/splash มีผลเมื่อ build ใหม่เท่านั้น (OTA ไม่เปลี่ยน)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { writeFileSync } from "node:fs";
const C = ["#4FCDEE", "#7C66EA", "#DA33E6", "#5E8DEA"], DARK = "#17171c", A = "apps/mobile/assets/";
const petals = (col) => C.map((c, i) => `<rect x="-22" y="-104" width="44" height="78" rx="22" transform="rotate(${i * 90})" fill="${col ?? c}"/>`).join("");
const logo = petals();
const N = 32;
const kf = Array.from({ length: N + 1 }, (_, n) => { const x = n / N; const k = n === N ? 0 : Math.pow(1 - x, 2.2) * (1 - Math.exp(-x * 40)); return `${((x * 100)).toFixed(2)}%{opacity:${(0.22 + 0.78 * k).toFixed(3)};transform:translateY(${(-7 * k).toFixed(2)}px)}`; }).join("");
writeFileSync("public/lekaa-loading.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-115 -115 230 230" width="240" height="240" role="img" aria-label="Loading"><style>rect{animation:c 1.6s linear infinite}@keyframes c{${kf}}@media (prefers-reduced-motion:reduce){rect{animation:none}}</style>${C.map((c, i) => `<g transform="rotate(${i * 90})"><rect x="-22" y="-104" width="44" height="78" rx="22" fill="${c}" style="animation-delay:${(i * 0.4 - 1.6).toFixed(1)}s"/></g>`).join("")}</svg>\n`);
writeFileSync(A + "brand/logo.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-115 -115 230 230">${logo}</svg>\n`);
const b = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox"] });
const p = await b.newPage();
/** frac = ความกว้างโลโก้ต่อความกว้างภาพ */
async function png(file, size, frac, bg, col) {
  const box = 208 / frac;
  await p.setViewport({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:${bg ?? "transparent"}"><svg style="display:block" width="${size}" height="${size}" viewBox="${-box / 2} ${-box / 2} ${box} ${box}">${petals(col)}</svg>`);
  await p.screenshot({ path: file, omitBackground: !bg });
}
await png(A + "icon.png", 1024, 0.62, DARK);
await png(A + "brand/app-icon-1024.png", 1024, 0.62, DARK);
await png(A + "adaptive-icon.png", 1024, 0.44); // Android ครอบเหลือวงใน 66%
await png(A + "android-icon-foreground.png", 512, 0.44);
await png(A + "android-icon-background.png", 512, 0.01, DARK, DARK);
await png(A + "android-icon-monochrome.png", 432, 0.44, null, "#ffffff");
await png(A + "favicon.png", 48, 0.7, DARK);
await png(A + "splash-icon.png", 1024, 208 / 230);
await png(A + "brand/logo-transparent-1024.png", 1024, 208 / 230); // กรอบเดียวกับ LekaaLogo ⇒ splash ต่อกับ LaunchOverlay พอดี
await b.close();
