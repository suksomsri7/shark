// QC H3-R2 (มติเจ้าของ 25 ธ.ค.) — ก. จอแรกเมื่อ AI ของเราปิด = หน้าหลักของร้าน "/" ไม่ใช่กล่องรออนุมัติ · ข. ⚙ ปักขวาสุดของแถบบนโทรศัพท์ เห็นโดยไม่ต้องเลื่อนแถบ
//   ก = ข้อ A* (ตรวจจากพาธจริงของแอปในเบราว์เซอร์) · ข = ข้อ B* (ตรวจจากกรอบจริงบนจอ + ตัวที่รับการแตะตรงจุดนั้น) · C* = สวิตช์เปิดต้องไม่มี ⚙ บนแถบ
//   หน้าหลักของร้านเป็น WebView ⇒ ตรวจได้เฉพาะแถบบน native + พาธ + การขอรหัสเปิดหน้าเว็บ (ไม่ได้ตรวจเนื้อหาเว็บข้างใน)
// รัน: bash scripts/iso.sh env QC_DIST=/root/qc-hideai/dist QC_PORT=4739 node apps/mobile/qc/flow-hideai-r2.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { goto, launch, openPage, serveDist } from "./sec-harness.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FX = (f) => JSON.parse(readFileSync(join(HERE, "fixtures", f), "utf8")).endpoints ?? {};
const PORT = Number(process.env.QC_PORT ?? 4739);
const server = await serveDist(process.env.QC_DIST ?? "/root/qc-hideai/dist", PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const CODES = ["CHAT", "POS", "ACCOUNT", "CRM", "HR", "KANBAN", "MEMBER", "INVENTORY", "HOTEL", "QUEUE", "COUPON", "POINT", "REWARD", "KB", "BOOKING", "SHOP"];
const ep = (on, nSys) => {
  const items = CODES.slice(0, nSys).map((c) => ({ key: `s-${c.toLowerCase()}`, code: c, label: c, href: `/app/sys/${c.toLowerCase()}1`, badge: 0 }));
  return {
    ...FX("secretary/s2.20.json"), ...FX("team/team.json"), ...FX("calendar/cal.json"), ...FX("secretary/s2.5.json"),
    "GET /api/mobile/me": { features: { ownAi: on }, user: { id: "u-qc-owner", email: "o@qc.invalid", name: "QC", phone: "0812345678" }, memberships: [{ tenantId: "t1", name: "The Bean Café", role: "OWNER", branding: null }, { tenantId: "t2", name: "บลูเฮาส์ หอพัก", role: "MANAGER", branding: null }] },
    "GET /api/mobile/secretary/theme": { theme: null },
    "GET /api/mobile/secretary/inbox": { items: [] },
    "GET /api/mobile/secretary/badges": { approvals: 4, customers: 3, team: { invites: 0, help: 0, support: 0 }, calendar: 2, total: 4 },
    "GET /api/mobile/secretary/systems": { items, order: ["team", "calendar", ...items.map((x) => x.key), "home"] },
    "POST /api/mobile/webview-session": { code: "qc-code" },
  };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { browser, close } = await launch("flowr2");
const cks = [];
const chk = (id, name, ok, detail) => {
  cks.push({ id, ok });
  console.log(`${ok ? "PASS" : "FAIL"} [${id}] ${name} — ${detail}`);
};
const open = async (route, { on = false, w = 390, h = 844, n = 9 } = {}) => {
  const r = await openPage(browser, { base: BASE, route, fx: { endpoints: ep(on, n), noAuth: [] }, w, h });
  await r.page.evaluateOnNewDocument(() => {
    window.__nav = [];
    for (const k of ["pushState", "replaceState"]) {
      const o = history[k].bind(history);
      history[k] = (s, t, u) => { try { window.__nav.push(String(u)); } catch {} return o(s, t, u); };
    }
  });
  await goto(r.page, BASE, route, { waitMs: 800 });
  // จอเปิดแอป (โลโก้) ทับทั้งจออยู่ช่วงแรก — รอจนไอคอนกิจการรับการแตะได้จริงก่อนตรวจ/แตะ
  for (let i = 0; i < 60 && !(await boxOf(r.page, "sec-top-biz")); i++) await wait(200);
  await wait(400);
  return r;
};
const at = (page) => new URL(page.url()).pathname;
const nav = (page) => page.evaluate(() => window.__nav);
// แตะด้วยเมาส์จริงตรงกลางปุ่มที่มองเห็น (จอเดิมที่ถูกซ่อนอยู่ข้างหลังมีปุ่ม testID เดียวกันได้)
const boxOf = (page, id) =>
  page.evaluate((i) => {
    for (const e of document.querySelectorAll(`[data-testid="${i}"]`)) {
      const r = e.getBoundingClientRect();
      if (!r.width) continue;
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (top && (e === top || e.contains(top))) return { x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom), cx: r.x + r.width / 2, cy: r.y + r.height / 2, inStrip: !!e.closest('[data-testid="sec-top-strip"]'), bg: getComputedStyle(e).backgroundColor };
    }
    return null;
  }, id);
const tap = async (page, id) => {
  const b = await boxOf(page, id);
  if (b) await page.mouse.click(b.cx, b.cy);
  await wait(900);
  return !!b;
};
const firstTiles = (page) =>
  page.evaluate(() => {
    const s = [...document.querySelectorAll('[data-testid="sec-top-strip"]')].find((e) => e.getBoundingClientRect().width);
    return s ? [...s.querySelectorAll('[role="button"]')].map((e) => [e.getAttribute("data-testid"), e.getBoundingClientRect().x + e.getBoundingClientRect().y]).sort((a, b) => a[1] - b[1]).map((x) => x[0]) : [];
  });
const PINS = ["sec-top-sys-approvals", "sec-top-calendar", "sec-top-sys-s-chat", "sec-top-team"];
const SET = "sec-top-sys-settings";
const inboxHit = (list) => list.filter((u) => /secretary\/inbox/.test(u));
try {
  // ───── ก. จอแรก ─────
  for (const [id, from] of [["A1", "/"], ["A2", "/login"]]) {
    const { page, log } = await open(from);
    const n = await nav(page);
    const code = log.reqs.some((q) => q.path === "/api/mobile/webview-session");
    const tiles = await firstTiles(page);
    const badge = await page.evaluate(() => document.querySelector('[data-testid="sec-top-sys-approvals-badge"]')?.textContent ?? null);
    chk(id, `ปิด: เปิดแอปจาก ${from} ⇒ หน้าหลักของร้าน "/" (ขอรหัสเปิดหน้าเว็บของร้าน) ไม่ผ่านกล่องรออนุมัติ · รออนุมัติ = ช่องแรกพร้อมตัวเลข`, at(page) === "/" && code && !inboxHit(n).length && tiles[0] === PINS[0] && badge === "4", JSON.stringify({ at: at(page), n, code, first: tiles[0], badge }));
    await page.close();
  }
  {
    const { page } = await open("/");
    await tap(page, PINS[0]);
    const mid = at(page);
    await page.goBack().catch(() => {});
    await wait(900);
    chk("A3", "ปิด: หน้าหลัก → แตะรออนุมัติ → ย้อนกลับ = หน้าหลัก", mid === "/secretary/inbox" && at(page) === "/", JSON.stringify({ mid, end: at(page) }));
    await page.close();
  }
  for (const [i, r] of ["/secretary", "/secretary/room/r1", "/chat/c1", "/secretary/scheduled", "/secretary/settings/quota"].entries()) {
    const { page } = await open(r);
    const n = await nav(page);
    chk(`A4.${i + 1}`, `ปิด: เข้าตรง ${r} (จอที่ซ่อน) ⇒ หน้าหลัก`, at(page) === "/" && !inboxHit(n).length, JSON.stringify({ at: at(page), n }));
    await page.close();
  }
  {
    const { page } = await open("/secretary/inbox");
    await tap(page, "sec-top-biz");
    const ok = await tap(page, "sec-switch-tenant-t2");
    await wait(600);
    chk("A5", "ปิด: สลับกิจการ ⇒ หน้าหลักของกิจการนั้น", ok && at(page) === "/", JSON.stringify({ ok, at: at(page) }));
    await page.close();
  }
  {
    const { page } = await open("/secretary/inbox");
    chk("A6", "ปิด: ลิงก์ /secretary/inbox (แตะแจ้งเตือน) ยังเปิดกล่องรออนุมัติ ไม่ถูกพาไปหน้าหลัก", at(page) === "/secretary/inbox", at(page));
    await page.close();
  }
  // ───── ข. ⚙ ปักขวา ─────
  const shape = (b, w) => b && !b.inStrip && b.x >= 0 && b.r <= w && b.r >= w - 24;
  for (const [i, [route, w, n]] of [["/", 390, 9], ["/secretary/inbox", 390, 9], ["/secretary/inbox", 390, 0], ["/secretary/calendar", 390, 9], ["/customers", 390, 9], ["/secretary/staff", 390, 9], ["/secretary/settings", 390, 9], ["/secretary/inbox", 320, 16], ["/secretary/calendar", 320, 16]].entries()) {
    const { page } = await open(route, { w, n });
    const b0 = await boxOf(page, SET);
    const tiles = await firstTiles(page);
    const max = await page.evaluate(() => { const s = [...document.querySelectorAll('[data-testid="sec-top-strip"]')].find((e) => e.getBoundingClientRect().width); if (!s) return -1; s.scrollLeft = 99999; return s.scrollLeft; });
    await wait(500);
    const b1 = await boxOf(page, SET);
    const plus = await boxOf(page, "sec-top-new");
    const want = n ? PINS : PINS.filter((x) => !x.includes("chat"));
    chk(`B1.${i + 1}`, `ปิด ${w}: ${route} · ${n} ระบบ — ⚙ ขวาสุดนอกแถบเลื่อน แตะได้ ที่เดิมทั้งก่อน/หลังเลื่อน · ช่องปักหน้าคงเดิม`, shape(b0, w) && shape(b1, w) && b0.x === b1.x && (!plus || plus.r <= b0.x) && JSON.stringify(tiles.slice(0, want.length)) === JSON.stringify(want) && !tiles.includes(SET) && (n < 9 || max > 0), JSON.stringify({ b0, b1, plus: plus && [plus.x, plus.r], scrolled: max, tiles: tiles.slice(0, 4) }));
    await page.close();
  }
  {
    const { page } = await open("/");
    const idle = await boxOf(page, SET);
    await tap(page, SET);
    const b = await boxOf(page, SET);
    // react-native-web ไม่แปลง accessibilityState เป็น aria-selected ⇒ ดูสีพื้นปุ่มจริง: พัก = ขาว · อยู่หน้าตั้งค่า = ทึบเข้ม
    const lum = (x) => (x?.bg.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((q, v) => q + Number(v) / 3, 0);
    chk("B2", "ปิด: แตะ ⚙ จากหน้าหลัก (ไม่เลื่อนแถบ) ⇒ หน้าตั้งค่า และ ⚙ ทึบ", at(page) === "/secretary/settings" && !!idle && !!b && lum(idle) > 200 && lum(b) < 80, JSON.stringify({ at: at(page), idle: idle?.bg, on: b?.bg }));
    await page.close();
  }
  {
    // แท็บเล็ต: วัดอย่างเดียวว่า ⚙ ท้ายรางเห็นโดยไม่เลื่อนถึงกี่ระบบ (จอ 1180×820)
    const seen = {};
    for (const n of [5, 9, 12, 16]) {
      const { page } = await open("/secretary/inbox", { w: 1180, h: 820, n });
      seen[n] = !!(await boxOf(page, "sec-rail-settings"));
      await page.close();
    }
    chk("B3", "ปิด 1180×820: ⚙ ท้ายรางเห็นโดยไม่เลื่อนเมื่อร้านเปิด 5 ระบบ (จำนวนอื่น = วัดไว้รายงาน)", seen[5], JSON.stringify(seen));
  }
  // ───── สวิตช์เปิด = ของเดิม ─────
  {
    const { page } = await open("/", { on: true });
    const b = await boxOf(page, SET);
    const any = await page.evaluate((i) => document.querySelectorAll(`[data-testid="${i}"]`).length, SET);
    const tiles = await firstTiles(page);
    chk("C1", "เปิด: จอแรก \"/\" · แถบบนไม่มี ⚙ และไม่มีช่องรออนุมัติ (ของเดิม)", at(page) === "/" && !b && any === 0 && tiles.length > 0 && !tiles.includes(PINS[0]), JSON.stringify({ at: at(page), any, tiles: tiles.slice(0, 4) }));
    await page.close();
  }
} finally {
  await close();
  server.close();
  const bad = cks.filter((c) => !c.ok);
  console.log("JSON_SUMMARY", JSON.stringify({ total: cks.length, passed: cks.length - bad.length, failed: bad.map((c) => c.id) }));
  process.exitCode = bad.length ? 1 : 0;
}
