// QC H3-R1 — พิสูจน์พฤติกรรม (สวิตช์ปิด/เปิด): body ที่แอปส่งจริงของ สิทธิ์ต่อคน · ภาษา · จัดลำดับแถบ และการอ่านสวิตช์ใหม่เมื่อกลับเข้าแอป
// รัน: bash scripts/iso.sh env QC_DIST=/root/qc-hideai/dist node apps/mobile/qc/flow-hideai-r1.mjs   (PRE=1 = dist ก่อน H3 · รันเฉพาะโหมดเปิดของสิทธิ์ เพื่อเทียบ body)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { goto, launch, openPage, serveDist } from "./sec-harness.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FX = (f) => JSON.parse(readFileSync(join(HERE, "fixtures", f), "utf8")).endpoints ?? {};
const PORT = Number(process.env.QC_PORT ?? 4737);
const PRE = process.env.PRE === "1";
const server = await serveDist(process.env.QC_DIST ?? "/root/qc-hideai/dist", PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const ORDER = ["s-pos", "team", "s-crm", "s-chat", "calendar", "s-acc", "home"];
const sysOf = (k, code) => ({ key: k, code, label: code, href: `/app/sys/${k}`, badge: 0 });
const ep = (on) => {
  const b = { ...FX("secretary/s2.20.json"), ...FX("team/team.json"), ...FX("calendar/cal.json"), ...FX("secretary/s2.5.json") };
  return {
    ...b,
    "GET /api/mobile/me": { features: { ownAi: on }, user: { id: "u-qc-owner", email: "o@qc.invalid", name: "QC", phone: "0812345678" }, memberships: [{ tenantId: "t1", name: "The Bean Café", role: "OWNER", branding: null }] },
    "GET /api/mobile/secretary/theme": { theme: null },
    "GET /api/mobile/secretary/inbox": { items: [] },
    "GET /api/mobile/secretary/access": { items: [{ module: "pos", level: "READ" }, { module: "crm", level: "DRAFT" }, { module: "ai", level: "READ", alwaysOn: true }] },
    "GET /api/mobile/secretary/me": { name: "เลขา", suffix: "ครับ", tone: "polite", languages: ["th", "en", "zh"], stats: {} },
    "GET /api/mobile/secretary/systems": { items: [sysOf("s-pos", "POS"), sysOf("s-crm", "CRM"), sysOf("s-chat", "CHAT"), sysOf("s-acc", "ACCOUNT")], order: ORDER },
    "PUT /api/mobile/secretary/systems/order": {},
    "PUT /api/mobile/secretary/secretary": { ok: true },
    "PUT /api/mobile/secretary/staff/m2": { ok: true },
    "PUT /api/mobile/secretary/staff/m3": { ok: true },
  };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { browser, close } = await launch("flowr1");
const cks = [];
const chk = (id, name, ok, detail) => {
  cks.push({ id, ok });
  console.log(`${ok ? "PASS" : "FAIL"} [${id}] ${name} — ${detail}`);
};
const open = async (route, on) => {
  const r = await openPage(browser, { base: BASE, route, fx: { endpoints: ep(on), noAuth: [] } });
  await goto(r.page, BASE, route, { waitMs: 1500 });
  return r;
};
const tap = async (page, id) => {
  await page.evaluate((i) => document.querySelector(`[data-testid="${i}"]`)?.click(), id);
  await wait(500);
};
const body = (log, path) => log.reqs.filter((q) => q.method === "PUT" && q.path.endsWith(path)).map((q) => JSON.parse(q.body ?? "null"));
try {
  for (const on of process.env.ONLY === "F4" ? [] : PRE ? [true] : [false, true]) {
    const tag = on ? "เปิด" : "ปิด";
    {
      const { page, log } = await open("/secretary/staff/m3", on);
      await tap(page, "perm-level-ai-USE");
      await tap(page, "perm-save");
      const b = body(log, "/staff/m3");
      chk(`F1-${on}`, `${tag}: พนักงาน กด ai → ใช้งาน แล้วบันทึก`, b.length === 1 && b[0].levels?.ai === "USE", JSON.stringify(b));
      await page.close();
    }
    {
      const { page, log } = await open("/secretary/staff/m2", on);
      await tap(page, "perm-role-STAFF");
      await tap(page, "perm-save");
      const b = body(log, "/staff/m2");
      chk(`F2-${on}`, `${tag}: ลดผู้จัดการ → พนักงาน ส่ง ai: OFF`, b.length === 1 && b[0].role === "STAFF" && b[0].levels?.ai === "OFF", JSON.stringify(b));
      await page.close();
    }
  }
  if (!PRE) {
    if (process.env.ONLY !== "F4") {
      const { page, log } = await open("/secretary/settings/account", false);
      await tap(page, "acct-lang-seg-en");
      const b = body(log, "/secretary/secretary");
      chk("F3", "ปิด: เปลี่ยนภาษาเป็นอังกฤษ คงภาษาอื่น", JSON.stringify(b[0]?.languages) === '["en","th","zh"]', JSON.stringify(b));
      await page.close();
    }
    for (let round = 1; round <= Number(process.env.F4_ROUNDS ?? 1); round++) {
      const { page, log } = await open("/secretary/inbox", false);
      let done = false;
      const box = await page.evaluate(() => { const s = document.querySelector('[data-testid="sec-top-strip"]'); if (s) s.scrollLeft = 9999; const f = (i) => { const r = document.querySelector(`[data-testid="${i}"]`)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }; return { a: f("sec-top-sys-s-pos"), b: f("sec-top-sys-s-crm") }; });
      if (box.a && box.b) {
        await wait(1200); // แถบเลื่อนแล้ววาดใหม่ (ขอบจาง) — กดก่อนนิ่ง = ท่ากดค้างถูกยกเลิก
        await page.mouse.move(box.a[0] - 3, box.a[1]);
        await page.mouse.move(...box.a);
        await wait(200);
        await page.mouse.down();
        // กดค้างจนแถบ "เสร็จ" ขึ้นจริง (เครื่องช้า = ตัวจับเวลากดค้างช้าตาม)
        for (let i = 0; i < 30 && !done; i++) {
          await wait(200);
          done = await page.evaluate(() => [...document.querySelectorAll("*")].some((x) => x.children.length === 0 && x.textContent.trim() === "เสร็จ"));
        }
        await page.mouse.move(box.a[0] + 10, box.a[1], { steps: 3 });
        await page.mouse.move(box.b[0] + 6, box.b[1], { steps: 10 });
        await wait(800);
        await page.mouse.up();
        await wait(400);
        await page.evaluate(() => { const e = [...document.querySelectorAll("*")].filter((x) => x.children.length === 0 && x.textContent.trim() === "เสร็จ").pop(); (e?.closest('[role="button"],[tabindex="0"]') ?? e)?.click(); });
        await wait(700);
      }
      const b = body(log, "/systems/order");
      // ลำดับเดิม pos,team,crm,chat,calendar,acc,home · ลาก POS ไปหลัง CRM ⇒ เฉพาะ POS/CRM สลับช่องกัน
      chk(`F4.${round}`, "ปิด: ลาก POS ไปหลัง CRM — ทีม/แชท/ปฏิทิน/home อยู่ช่องเดิม", JSON.stringify(b[0]?.keys) === JSON.stringify(["s-crm", "team", "s-pos", "s-chat", "calendar", "s-acc", "home"]), JSON.stringify({ b, box, editing: done }));
      await page.close();
    }
    if (process.env.ONLY !== "F4") {
      const { page, log } = await open("/secretary/inbox", false);
      const n = () => log.reqs.filter((q) => q.path === "/api/mobile/me").length;
      const back = (min) => page.evaluate((m) => { const o = window.__now ?? (window.__now = Date.now.bind(Date)); Date.now = () => o() + m * 60000; for (const v of ["hidden", "visible"]) { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); Object.defineProperty(document, "hidden", { configurable: true, get: () => v === "hidden" }); document.dispatchEvent(new Event("visibilitychange")); } }, min).then(() => wait(500));
      const a = n(); await back(1); const b1 = n(); await back(6); const c = n(); await back(7); const d = n(); await back(12); const e = n();
      chk("F5", "กลับเข้าแอป: 1 นาที = ไม่ยิง · 6 = ยิง · 7 = ไม่ยิง · 12 = ยิง", b1 === a && c === a + 1 && d === c && e === d + 1, JSON.stringify([a, b1, c, d, e]));
      await page.close();
    }
    if (process.env.ONLY !== "F4") {
      // เซิร์ฟเวอร์เปลี่ยนสวิตช์ ปิด → เปิด ระหว่างแอปอยู่เบื้องหลัง ⇒ เมนูกลับเป็นแบบเปิดโดยไม่ออกจากระบบ
      const eps = ep(false);
      const r = await openPage(browser, { base: BASE, route: "/secretary/inbox", fx: { endpoints: eps, noAuth: [] } });
      await goto(r.page, BASE, "/secretary/inbox", { waitMs: 1500 });
      const has = () => r.page.evaluate(() => !!document.querySelector('[data-testid="sec-top-sys-approvals"]'));
      const before = await has();
      eps["GET /api/mobile/me"] = { ...eps["GET /api/mobile/me"], features: { ownAi: true } };
      const back6 = (m) => r.page.evaluate((x) => { const o = window.__now ?? (window.__now = Date.now.bind(Date)); Date.now = () => o() + x * 60000; for (const v of ["hidden", "visible"]) { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); } }, m).then(() => wait(700));
      await back6(6);
      const after = await has();
      eps["GET /api/mobile/me"] = { __status: 401, __body: { error: "unauthorized" } };
      await back6(12);
      const path = new URL(r.page.url()).pathname;
      chk("F6", "สวิตช์เปลี่ยนตามเซิร์ฟเวอร์ · 401 ของการอ่านซ้ำไม่เตะออกจากระบบ", before && !after && path === "/secretary/inbox", JSON.stringify({ before, after, path }));
      await r.page.close();
    }
  }
} finally {
  await close();
  server.close();
  const bad = cks.filter((c) => !c.ok);
  console.log("JSON_SUMMARY", JSON.stringify({ total: cks.length, passed: cks.length - bad.length, failed: bad.map((c) => c.id) }));
  process.exitCode = bad.length ? 1 : 0;
}
