// QC ภาพจอจริงของใบ H3 (ซ่อน AI ของเราเอง · เมนูใหม่) — เรนเดอร์แอปเป็นเว็บ (dist ของสำเนา QC · ดู qc/README.md) แล้วถ่ายด้วย chromium
// API ถูก mock ทั้งหมด (ไม่แตะ prod · ไม่มี token จริง) · สวิตช์ = features.ownAi ใน GET /api/mobile/me (on = true · off = ไม่ใส่ช่อง/false)
// ชื่อไฟล์: <จอ>-<phone|tabP|tabL>-<light|dark>-<th|en>-<on|off>.png  (phone 390×844 · tabP 820×1180 · tabL 1180×820)
// รัน: QC_BASE=http://127.0.0.1:4731 QC_OUT=<โฟลเดอร์> [SET=core|min|all] [ONLY=a,b] node apps/mobile/qc/shoot-hideai.mjs
//   (เสิร์ฟ dist ของสำเนา QC เองด้วย QC_DIST=/root/qc-hideai/dist QC_PORT=4731)
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, openPage, goto, serveDist } from "./sec-harness.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FX = (f) => JSON.parse(readFileSync(join(HERE, "fixtures", f), "utf8")).endpoints ?? {};
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "shots-hideai"));
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.QC_PORT ?? 4731);
let server = null;
if (process.env.QC_DIST) server = await serveDist(process.env.QC_DIST, PORT);
const BASE = process.env.QC_BASE ?? `http://127.0.0.1:${PORT}`;

const T = "2026-12-23T03:00:00.000Z";
const EXT_KEY = { kind: "external_key", label: "ผู้ช่วยภายนอก · คีย์ Claude Desktop", name: "Claude Desktop" };
const EXT_APP = { kind: "external_app", label: "ผู้ช่วยภายนอก · ChatGPT", name: "ChatGPT" };
const row = (id, tenant, kind, risk, summary, origin, extra = {}) => ({ tenantId: tenant === "t1" ? "t1" : "t2", tenantName: tenant === "t1" ? "The Bean Café" : "บลูเฮาส์ หอพัก", type: "proposal", id, roomId: null, conversationId: `k~${id}`, summary, kind, risk, canApprove: true, why: "ต้องให้คนยืนยัน", createdAt: T, expiresAt: "2026-12-24T03:00:00.000Z", origin, ...extra });
const ITEMS = [
  row("p-quote", "t1", "account.documents.create", "WRITE", "ใบเสนอราคา Q-0012 ฿12,500 · คุณลูกค้า QC · เครื่องชง 2 ชุด ลด 5%", EXT_KEY),
  row("p-refund", "t2", "booking_refund_deposit", "WRITE", "คืนเงินมัดจำห้อง 204 ฿2,400 · ยกเลิกก่อน 7 วันตามนโยบาย", EXT_APP),
  row("p-send", "t1", "chat.send", "WRITE", "ตอบลูกค้า คุณสมชาย (LINE): \"ขอบคุณที่ติดต่อมาค่ะ ใบเสนอราคา Q-0012 ให้เครดิต 30 วัน หากต้องการ 45 วันขออนุมัติเจ้าของร้านก่อน จะแจ้งกลับภายในวันนี้ค่ะ\"", EXT_KEY),
  row("p-del", "t1", "kanban.cards.delete", "DESTRUCTIVE", "ลบการ์ดงานซ้ำ 3 ใบ ในบอร์ดหน้าร้าน", EXT_APP),
];
const SYSTEMS = [
  { key: "s-chat", code: "CHAT", label: "แชทลูกค้า", href: "/app/sys/cs1/chat", badge: 3 },
  { key: "s-pos", code: "POS", label: "POS", href: "/app/sys/pos1", badge: 0 },
  { key: "s-acc", code: "ACCOUNT", label: "บัญชี", href: "/app/sys/acc1", badge: 0 },
  { key: "s-crm", code: "CRM", label: "CRM", href: "/app/sys/crm1", badge: 1 },
  { key: "s-hr", code: "HR", label: "พนักงาน", href: "/app/sys/hr1", badge: 0 },
];
const BIZ = {
  profile: { name: "The Bean Café", businessType: "restaurant", logoUrl: null, docs: { address: "99 ถ.นิมมาน เชียงใหม่", phone: "0812345678", taxId: "0105551234567", branchCode: "00000", branchName: null }, hours: { available: true, days: [{ d: 1, open: "08:00", close: "18:00" }, { d: 2, open: "08:00", close: "18:00" }] } },
  can: { editTax: true, editCalendarPolicy: true },
  calendar: { allowBookingExport: false },
};
const CRM_TASKS = { items: [{ id: "tk1", title: "โทรติดตามใบเสนอราคา Q-0012", type: "call", dueAt: "2026-12-23T03:00:00.000Z", done: false, contactId: "c1", dealId: "d1", context: "เครื่องชง 2 ชุด" }, { id: "tk2", title: "ส่งใบแจ้งหนี้", type: "task", dueAt: null, done: true, contactId: null, dealId: null }], counts: { today: 1, overdue: 0, done: 1 } };

/** endpoints ของรอบ: ownAi · ภาษา · ว่างรายการหรือไม่ */
function endpoints({ ownAi, lang, emptyInbox = false }) {
  const base = { ...FX("secretary/s2.20.json"), ...FX("team/team.json"), ...FX("calendar/cal.json"), ...FX("help/help.json"), ...FX("secretary/s2.5.json") };
  const me = { user: { id: "u-qc-owner", email: "owner@qc.invalid", name: "คุณสุข (QC)", phone: "0812345678" }, memberships: [{ tenantId: "t1", name: "The Bean Café", role: "OWNER", branding: null }, { tenantId: "t2", name: "บลูเฮาส์ หอพัก", role: "MANAGER", branding: null }], ...(ownAi ? { features: { ownAi: true } } : { features: { ownAi: false } }) };
  const items = emptyInbox ? [] : ITEMS;
  const o = {
    ...base,
    "GET /api/mobile/me": me,
    "GET /api/mobile/secretary/theme": { theme: null },
    ...Object.fromEntries(ITEMS.map((i) => [`GET /api/mobile/secretary/proposals/${i.id}`, { proposal: { id: i.id, status: "PENDING", summary: i.summary + "\n\nรายละเอียดทั้งใบ: ตรวจรายการ จำนวน และยอดรวมก่อนอนุมัติ", summaryLength: i.summary.length + 60, kindLabel: i.kind, origin: i.origin } }])),
    "PUT /api/mobile/secretary/theme": { ok: true },
    "GET /api/mobile/secretary/me": { name: "เลขา", suffix: "ครับ", tone: "polite", languages: [lang], stats: { jobs: 0, approvedClean: 0, edited: 0, rejected: 0 } },
    "GET /api/mobile/secretary/badges": { approvals: items.length, customers: 3, team: { invites: 0, help: 0, support: 0 }, calendar: 2, total: items.length },
    "GET /api/mobile/secretary/inbox/count": { total: items.length, canApprove: items.length },
    "GET /api/mobile/secretary/inbox": { items },
    "GET /api/mobile/secretary/systems": { items: SYSTEMS, order: ["team", "calendar", ...SYSTEMS.map((s) => s.key), "home"] },
    "GET /api/mobile/secretary/access": { items: [{ module: "pos", level: "READ" }, { module: "account", level: "DRAFT" }, { module: "crm", level: "DRAFT" }, { module: "chat", level: "OFF" }, { module: "ai", level: "READ", alwaysOn: true }] },
    "GET /api/mobile/secretary/rooms": { items: [] },
    "GET /api/mobile/secretary/after-hours": { reply: false, handoff: true, disclosure: "ตอบโดยผู้ช่วย AI" },
    "GET /api/mobile/secretary/rules": { rules: {} },
    "GET /api/mobile/secretary/staff/invites": { items: [] },
    "GET /api/mobile/secretary/invites/pending": { items: [] },
    "GET /api/mobile/secretary/notify": { prefs: { approval: "ALL", room: "ALL", inbox: "ALL", help: "ALL" } },
    "GET /api/mobile/inbox/shift": { can: true, on: false, at: null },
    "GET /api/mobile/crm/tasks": CRM_TASKS,
    "GET /api/mobile/crm/deals": { items: [], stages: [] },
  };
  // ธุรกิจ
  o["GET /api/mobile/secretary/business"] = BIZ;
  o["GET /api/mobile/secretary/business/t1"] = BIZ;
  o["GET /api/mobile/business/t1"] = BIZ;
  // ai-settings: ปิด = 403 ai_disabled (ตามเซิร์ฟเวอร์ H1) · เปิด = ค่าเดิม
  o["GET /api/mobile/inbox/ai-settings"] = ownAi ? { aiSuggestEnabled: true, translateEnabled: true, staffLang: "th", langs: ["th", "en"], canEdit: true } : { __status: 403, __body: { error: "ai_disabled" } };
  // ห้องแชทลูกค้า: ปิด = เซิร์ฟเวอร์ไม่ให้ aiSuggest/translate/aiDraft
  const conv = base["GET /api/mobile/inbox/conversations/x1"];
  if (conv && !ownAi) {
    const c = JSON.parse(JSON.stringify(conv));
    if (c.conversation) {
      c.conversation.aiDraft = false;
      c.conversation.can = { ...(c.conversation.can ?? {}), aiSuggest: false, translate: false };
    }
    o["GET /api/mobile/inbox/conversations/x1"] = c;
  }
  if (!ownAi && base["GET /api/mobile/inbox/conversations"]?.items) {
    o["GET /api/mobile/inbox/conversations"] = { ...base["GET /api/mobile/inbox/conversations"], items: base["GET /api/mobile/inbox/conversations"].items.map((x) => ({ ...x, aiDraft: false })) };
  }
  return o;
}

const VIEWS = { phone: [390, 844], tabP: [820, 1180], tabL: [1180, 820] };
const VLABEL = { phone: "390", tabP: "820", tabL: "1180" }; // ชื่อไฟล์ใช้ความกว้างจอ (inbox-390-light-th-off.png)
// จอ: name → { route, act?(page) }
const clickN = (testId, n = 0) => async (page) => {
  await page.evaluate((id, i) => document.querySelectorAll(`[data-testid="${id}"]`)[i]?.click(), testId, n);
  await new Promise((r) => setTimeout(r, 900));
};
const SCREENS = {
  inbox: { route: "/secretary/inbox", w: 2500 },
  "inbox-empty": { route: "/secretary/inbox", empty: true },
  "inbox-full": { route: "/secretary/inbox", act: clickN("sec-inbox-item", 0) },
  "inbox-chatsend": { route: "/secretary/inbox", act: clickN("sec-inbox-item", 1) },
  calendar: { route: "/secretary/calendar" },
  "calendar-add": { route: "/secretary/calendar", act: async (page) => { await page.evaluate(() => (document.querySelector('[data-testid="sec-top-new"]') ?? document.querySelector('[data-testid="cal-add"]'))?.click()); await new Promise((r) => setTimeout(r, 900)); } },
  customers: { route: "/customers" },
  room: { route: "/customers/x1?s=cs1" },
  info: { route: "/customers/x1/info?s=cs1" },
  "inbox-stripend": { route: "/secretary/inbox", act: async (page) => { await page.evaluate(() => { const e = document.querySelector('[data-testid="sec-top-strip"]'); if (e) e.scrollLeft = e.scrollWidth; }); await new Promise((r) => setTimeout(r, 600)); } },
  "inbox-reject": { route: "/secretary/inbox", act: clickN("sec-inbox-reject", 0) },
  team: { route: "/secretary/staff" },
  perm: { route: "/secretary/staff/m1" },
  bizset: { route: "/business/t1/settings" },
  theme: { route: "/secretary/settings/theme" },
  "account-notify": { route: "/secretary/settings/account", act: clickN("acct-notify", 0) },
  settings: { route: "/secretary/settings" },
  account: { route: "/secretary/settings/account" },
  access: { route: "/secretary/settings/access" },
  custset: { route: "/secretary/settings/customers" },
  log: { route: "/secretary/settings/log" },
  help: { route: "/secretary/help" },
  crm: { route: "/crm" },
  "crm-tasks": { route: "/crm/tasks" },
  drawer: { route: "/crm", act: async (page) => { await page.mouse.click(30, 25); await new Promise((r) => setTimeout(r, 900)); } },
  redirect: { route: "/secretary/room/r1" }, // ปิด = ต้องพาไป "/" (ไม่ใช่จอเลขา)
};
const FULL = ["inbox", "calendar", "settings", "bizset"]; // ครบทุกชุด: 2 ขนาด × สว่าง/มืด × ไทย/อังกฤษ × ปิด/เปิด
const BASIC = Object.keys(SCREENS).filter((k) => !FULL.includes(k) && k !== "redirect" && k !== "drawer");
const grid = (screens, full) =>
  screens.flatMap((s) =>
    (full ? ["phone", "tabL"] : ["phone", "tabL"]).flatMap((v) =>
      (full ? [false, true] : [false]).flatMap((dark) =>
        (full ? ["th", "en"] : ["th"]).flatMap((lang) => [false, true].map((on) => ({ s, v, dark, lang, on }))),
      ),
    ),
  );
const SETS = {
  app: [...grid(FULL, true), ...grid(BASIC, false), { s: "redirect", v: "phone", dark: false, lang: "th", on: false }],
  more: ["crm-tasks", "drawer"].flatMap((s) => [{ s, v: "phone", dark: false, lang: "th", on: false }, { s, v: "tabP", dark: false, lang: "th", on: false }, { s, v: "phone", dark: false, lang: "th", on: true }]),
  min: Object.keys(SCREENS).flatMap((s) => ["phone", "tabP"].map((v) => ({ s, v, dark: false, lang: "th", on: false }))),
  extra: ["inbox", "customers", "settings", "calendar", "team", "access"].flatMap((s) => [
    { s, v: "tabL", dark: false, lang: "th", on: false },
    { s, v: "phone", dark: true, lang: "th", on: false },
    { s, v: "phone", dark: false, lang: "en", on: false },
    { s, v: "phone", dark: false, lang: "th", on: true },
    { s, v: "tabP", dark: false, lang: "th", on: true },
  ]),
};
const want = process.env.SET ?? "all";
let jobs = want === "app" ? SETS.app : want === "more" ? SETS.more : want === "min" ? SETS.min : want === "extra" ? SETS.extra : [...SETS.min, ...SETS.extra];
if (process.env.ONLYON) jobs = jobs.filter((j) => j.on);
if (process.env.ONLY) {
  const only = new Set(process.env.ONLY.split(","));
  jobs = jobs.filter((j) => only.has(j.s));
}

const { browser, close } = await launch("hideai");
const sum = [];
try {
  for (const j of jobs) {
    const sc = SCREENS[j.s];
    const [w, h] = VIEWS[j.v];
    const fx = { endpoints: endpoints({ ownAi: j.on, lang: j.lang, emptyInbox: !!sc.empty }), noAuth: [] };
    const name = `${j.s}-${VLABEL[j.v]}-${j.dark ? "dark" : "light"}-${j.lang}-${j.on ? "on" : "off"}`;
    const { page, log } = await openPage(browser, { base: BASE, route: sc.route, fx, dark: j.dark, w, h, scale: 1 });
    await page.evaluateOnNewDocument((l) => localStorage.setItem("shark_lang", l), j.lang);
    await goto(page, BASE, sc.route, { waitMs: 1800 });
    if (sc.act) await sc.act(page).catch((e) => log.errors.push("act " + String(e.message).slice(0, 100)));
    await new Promise((r) => setTimeout(r, 500));
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    const url = page.url().replace(BASE, "");
    const text = String(await page.evaluate(() => document.body.innerText + "\n" + [...document.querySelectorAll("[aria-label],[placeholder],[title]")].map((e) => ["aria-label", "placeholder", "title"].map((a) => e.getAttribute(a)).filter(Boolean).join(" ")).join("\n")).catch(() => "")).slice(0, 12000);
    const words = j.on ? [] : [...text.matchAll(/ผู้ช่วย ?AI|เลขา[ก-๙]*|Shark|Lekaa|Lekha|secretary|assistant|\bAI\b|ร่างคำตอบ|สั่งงาน/gi)].map((m) => m[0]);
    sum.push({ name, route: sc.route, finalUrl: url, errors: log.errors, unmocked: [...new Set(log.unmocked)], words: [...new Set(words)], text });
    console.log(name, "→", url, log.errors.length ? "ERR " + log.errors[0] : "", log.unmocked.length ? "UNMOCKED " + [...new Set(log.unmocked)].join(",") : "");
    await page.close();
  }
} finally {
  await close();
  if (server) server.close();
  writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, shots: sum }, null, 1));
}
