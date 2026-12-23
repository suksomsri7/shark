// QC ใบ H3 — ตัวกดทุกปุ่ม (โหมด AI ของเราปิด): กดทีละปุ่มที่มี testID ในจอที่คงไว้ แล้วดูว่ามีการนำทางไปจอที่ซ่อนหรือไม่
// ดัก history.pushState/replaceState ตั้งแต่โหลดหน้า (จับแม้ Gate พากลับ "/" ทันที) · ผล = <QC_OUT>/clicks-hideai.json
// รัน: bash scripts/iso.sh env QC_DIST=/root/qc-hideai/dist QC_PORT=4735 QC_OUT=<โฟลเดอร์> node apps/mobile/qc/click-hideai.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, openPage, goto, serveDist } from "./sec-harness.mjs";
import { readFileSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "shots-hideai"));
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.QC_PORT ?? 4735);
const server = await serveDist(process.env.QC_DIST ?? "/root/qc-hideai/dist", PORT);
const BASE = `http://127.0.0.1:${PORT}`;
// ใช้ชุด endpoint เดียวกับ shoot-hideai (ดึงด้วยการ import ไม่ได้ เพราะสคริปต์นั้นรันเลย — อ่านผ่านตัวแปรสภาพแวดล้อม QC_EP_FROM ไม่จำเป็น: ประกอบซ้ำแบบย่อ)
const FX = (f) => JSON.parse(readFileSync(join(HERE, "fixtures", f), "utf8")).endpoints ?? {};
const base = { ...FX("secretary/s2.20.json"), ...FX("team/team.json"), ...FX("calendar/cal.json"), ...FX("help/help.json"), ...FX("secretary/s2.5.json") };
const ep = {
  ...base,
  "GET /api/mobile/me": { features: { ownAi: false }, user: { id: "u-qc-owner", email: "owner@qc.invalid", name: "QC", phone: "0812345678" }, memberships: [{ tenantId: "t1", name: "The Bean Café", role: "OWNER", branding: null }] },
  "GET /api/mobile/secretary/inbox": { items: [{ tenantId: "t1", tenantName: "The Bean Café", type: "proposal", id: "p1", roomId: null, conversationId: "k~p1", summary: "ใบเสนอราคา Q-0012 ฿12,500", kind: "account.documents.create", risk: "WRITE", canApprove: true, why: "ต้องให้คนยืนยัน", createdAt: "2026-12-23T03:00:00.000Z", expiresAt: "2026-12-24T03:00:00.000Z", origin: { kind: "external_key", label: "x", name: "Claude Desktop" } }] },
  "GET /api/mobile/secretary/systems": { items: [{ key: "s-chat", code: "CHAT", label: "แชทลูกค้า", href: "/app/sys/cs1/chat", badge: 0 }], order: ["team", "calendar", "s-chat", "home"] },
  "GET /api/mobile/inbox/ai-settings": { __status: 403, __body: { error: "ai_disabled" } },
};
const SCREENS = ["/secretary/inbox", "/secretary/calendar", "/customers", "/customers/x1?s=cs1", "/customers/x1/info?s=cs1", "/secretary/staff", "/secretary/settings", "/secretary/settings/account", "/secretary/settings/access", "/secretary/settings/customers", "/secretary/settings/log", "/secretary/help", "/secretary/settings/theme"];
const HIDDEN = [/^\/secretary$/, /^\/secretary\/new/, /^\/secretary\/scheduled/, /^\/secretary\/room\//, /^\/secretary\/onboarding/, /^\/sessions/, /^\/chat\//, /^\/secretary\/settings\/(rules|knowledge|quota|secretary)/, /scan-card/];
const hidden = (p) => HIDDEN.some((re) => re.test(p.split("?")[0]));

const { browser, close } = await launch("clickhide");
const rep = [];
async function load(route) {
  const { page } = await openPage(browser, { base: BASE, route, fx: { endpoints: ep, noAuth: [] }, w: 390, h: 844, scale: 1 });
  await page.evaluateOnNewDocument(() => {
    window.__nav = [];
    for (const k of ["pushState", "replaceState"]) {
      const o = history[k].bind(history);
      history[k] = (s, t, u) => { try { window.__nav.push(String(u)); } catch {} return o(s, t, u); };
    }
  });
  await goto(page, BASE, route, { waitMs: 1500 });
  return page;
}
try {
  for (const route of SCREENS) {
    const p0 = await load(route);
    const ids = await p0.evaluate(() => [...new Set([...document.querySelectorAll('[data-testid]')].filter((e) => e.matches('[role="button"],button,[tabindex="0"],a') || e.querySelector('[role="button"]') === null && getComputedStyle(e).cursor === "pointer").map((e) => e.getAttribute("data-testid")))]);
    await p0.close();
    for (const id of ids.slice(0, 60)) {
      const pg = await load(route);
      await pg.evaluate((i) => { const e = document.querySelector(`[data-testid="${i}"]`); e?.click(); }, id).catch(() => {});
      await new Promise((r) => setTimeout(r, 900));
      const nav = await pg.evaluate(() => window.__nav).catch(() => []);
      const now = new URL(pg.url()).pathname;
      const bad = [...nav, now].filter((u) => hidden(u.replace(BASE, "")));
      rep.push({ route, id, nav, now, hiddenHit: bad });
      await pg.close();
    }
    console.log(route, ids.length, "buttons ·", rep.filter((r) => r.route === route && r.hiddenHit.length).length, "hit hidden");
  }
} finally {
  await close();
  server.close();
  const hits = rep.filter((r) => r.hiddenHit.length);
  writeFileSync(join(OUT, "clicks-hideai.json"), JSON.stringify({ total: rep.length, hiddenHits: hits, all: rep }, null, 1));
  console.log("TOTAL", rep.length, "HIDDEN_HITS", hits.length, JSON.stringify(hits.slice(0, 10)));
}
