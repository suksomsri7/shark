// QC ใบ H3 — ตัวกดทุกปุ่ม (โหมด AI ของเราปิด): กดทีละปุ่มที่มี testID ในจอที่คงไว้ แล้วดูว่ามีการนำทางไปจอที่ซ่อนหรือไม่
// ดัก history.pushState/replaceState ตั้งแต่โหลดหน้า (จับแม้ Gate พากลับ "/" ทันที) · ผล = <QC_OUT>/clicks-hideai.json
// H3-R1 positive control: OWNAI=1 = เปิดสวิตช์ (จอที่ซ่อนกลับมา) ⇒ ตัวนับต้องจับได้ > 0 · ผล = clicks-hideai-on.json · exit 1 เมื่อผิดคาด (ปิดแล้วเจอ / เปิดแล้วไม่เจอ)
// รัน: bash scripts/iso.sh env QC_DIST=/root/qc-hideai/dist QC_PORT=4735 QC_OUT=<โฟลเดอร์> node apps/mobile/qc/click-hideai.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, openPage, goto, serveDist } from "./sec-harness.mjs";
import { readFileSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "shots-hideai"));
mkdirSync(OUT, { recursive: true });
const ON = process.env.OWNAI === "1";
const PORT = Number(process.env.QC_PORT ?? 4735);
const server = await serveDist(process.env.QC_DIST ?? "/root/qc-hideai/dist", PORT);
const BASE = `http://127.0.0.1:${PORT}`;
// ใช้ชุด endpoint เดียวกับ shoot-hideai (ดึงด้วยการ import ไม่ได้ เพราะสคริปต์นั้นรันเลย — อ่านผ่านตัวแปรสภาพแวดล้อม QC_EP_FROM ไม่จำเป็น: ประกอบซ้ำแบบย่อ)
const FX = (f) => JSON.parse(readFileSync(join(HERE, "fixtures", f), "utf8")).endpoints ?? {};
const base = { ...FX("secretary/s2.20.json"), ...FX("team/team.json"), ...FX("calendar/cal.json"), ...FX("help/help.json"), ...FX("secretary/s2.5.json") };
const BIZ = { profile: { name: "The Bean Café", businessType: "restaurant", logoUrl: null, docs: { address: "99", phone: "0812345678", taxId: "0105551234567", branchCode: "00000", branchName: null }, hours: { available: true, days: [] } }, can: { editTax: true, editCalendarPolicy: true }, calendar: { allowBookingExport: false } };
const ep = {
  ...base,
  "GET /api/mobile/me": { features: { ownAi: ON }, user: { id: "u-qc-owner", email: "owner@qc.invalid", name: "QC", phone: "0812345678" }, memberships: [{ tenantId: "t1", name: "The Bean Café", role: "OWNER", branding: null }] },
  "GET /api/mobile/secretary/inbox": { items: [{ tenantId: "t1", tenantName: "The Bean Café", type: "proposal", id: "p1", roomId: null, conversationId: "k~p1", summary: "ใบเสนอราคา Q-0012 ฿12,500", kind: "account.documents.create", risk: "WRITE", canApprove: true, why: "ต้องให้คนยืนยัน", createdAt: "2026-12-23T03:00:00.000Z", expiresAt: "2026-12-24T03:00:00.000Z", origin: { kind: "external_key", label: "x", name: "Claude Desktop" } }] },
  "GET /api/mobile/secretary/systems": { items: [{ key: "s-chat", code: "CHAT", label: "แชทลูกค้า", href: "/app/sys/cs1/chat", badge: 0 }], order: ["team", "calendar", "s-chat", "home"] },
  "GET /api/mobile/inbox/ai-settings": ON ? { aiSuggestEnabled: true, translateEnabled: true, staffLang: "th", langs: ["th", "en"], canEdit: true } : { __status: 403, __body: { error: "ai_disabled" } },
  "GET /api/mobile/secretary/theme": { theme: null },
  "GET /api/mobile/secretary/proposals/p1": { proposal: { id: "p1", status: "PENDING", summary: "ใบเสนอราคา Q-0012 ฿12,500\n\nรายละเอียดทั้งใบ", summaryLength: 40, kindLabel: "account.documents.create", origin: { kind: "external_key", label: "x", name: "Claude Desktop" } } },
  "GET /api/mobile/secretary/business": BIZ,
  "GET /api/mobile/secretary/business/t1": BIZ,
  "GET /api/mobile/business/t1": BIZ,
  "GET /api/mobile/crm/tasks": { items: [{ id: "tk1", title: "โทรติดตามใบเสนอราคา Q-0012", type: "call", dueAt: "2026-12-23T03:00:00.000Z", done: false, contactId: "c1", dealId: "d1", context: "เครื่องชง 2 ชุด" }, { id: "tk2", title: "ส่งใบแจ้งหนี้", type: "task", dueAt: null, done: true, contactId: null, dealId: null }], counts: { today: 1, overdue: 0, done: 1 } },
  "GET /api/mobile/crm/deals": { items: [], stages: [] },
  "POST /api/mobile/webview-session": { code: "qc-code" }, // H3-R2: จอแรก "/" (WebView) — กดได้เฉพาะปุ่ม native
};
const SCREENS = ["/", "/secretary/inbox", "/secretary/calendar", "/customers", "/customers/x1?s=cs1", "/customers/x1/info?s=cs1", "/secretary/staff", "/secretary/settings", "/secretary/settings/account", "/secretary/settings/access", "/secretary/settings/customers", "/secretary/settings/log", "/secretary/help", "/secretary/settings/theme", "/business/t1/settings", "/business/new", "/crm", "/crm/tasks", "/secretary/staff/m1", "/secretary/staff/m3"];
// ชั้นที่ 2: เปิดแผ่น/ใบก่อน แล้วกดทุกปุ่มที่เพิ่มขึ้นมา
const OPENERS = [
  { route: "/secretary/inbox", open: "sec-top-biz" },
  { route: "/secretary/inbox", open: "sec-inbox-item" },
  { route: "/secretary/inbox", open: "sec-inbox-reject" },
  { route: "/secretary/calendar", open: "sec-top-new" },
  { route: "/secretary/settings/account", open: "acct-notify" },
  { route: "/secretary/settings/account", open: "acct-delete" },
  { route: "/customers/x1/info?s=cs1", open: "cust-info-ask" },
];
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
  const idsOf = (pg) => pg.evaluate(() => [...new Set([...document.querySelectorAll('[data-testid]')].filter((e) => e.matches('[role="button"],button,[tabindex="0"],a') || e.querySelector('[role="button"]') === null && getComputedStyle(e).cursor === "pointer").map((e) => e.getAttribute("data-testid")))]);
  for (const o of OPENERS) {
    const p0 = await load(o.route);
    const before = new Set(await idsOf(p0));
    await p0.evaluate((i) => document.querySelector(`[data-testid="${i}"]`)?.click(), o.open).catch(() => {});
    await new Promise((r) => setTimeout(r, 900));
    const added = (await idsOf(p0)).filter((i) => !before.has(i));
    await p0.close();
    let hit = 0;
    for (const id of added.slice(0, 40)) {
      const pg = await load(o.route);
      await pg.evaluate((i) => document.querySelector(`[data-testid="${i}"]`)?.click(), o.open).catch(() => {});
      await new Promise((r) => setTimeout(r, 900));
      await pg.evaluate((i) => document.querySelector(`[data-testid="${i}"]`)?.click(), id).catch(() => {});
      await new Promise((r) => setTimeout(r, 900));
      const nav = await pg.evaluate(() => window.__nav).catch(() => []);
      const now = new URL(pg.url()).pathname;
      const bad = [...nav, now].filter((u) => hidden(u.replace(BASE, "")));
      if (bad.length) hit++;
      rep.push({ route: o.route + " > " + o.open, id, nav, now, hiddenHit: bad });
      await pg.close();
    }
    console.log(o.route, ">", o.open, added.length, "new buttons ·", hit, "hit hidden");
  }
} finally {
  await close();
  server.close();
  const hits = rep.filter((r) => r.hiddenHit.length);
  writeFileSync(join(OUT, ON ? "clicks-hideai-on.json" : "clicks-hideai.json"), JSON.stringify({ ownAi: ON, total: rep.length, hiddenHits: hits, all: rep }, null, 1));
  process.exitCode = ON === hits.length > 0 ? 0 : 1;
  console.log("OWNAI", ON, "TOTAL", rep.length, "HIDDEN_HITS", hits.length, JSON.stringify(hits.slice(0, 10)));
}
