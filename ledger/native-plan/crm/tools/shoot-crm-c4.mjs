// ถ่ายภาพจอ CRM native (C4: วันนี้ · ลูกค้า · ลูกค้ารายคน · บริษัท · บันทึกสาย) บน Expo web — โครงเดียวกับ shoot-crm-c3.mjs
// ใช้ (จากรากรีโป worktree):
//   ISO_MEM=8G bash scripts/iso.sh env QC_PREPARE=1 node ledger/native-plan/crm/tools/shoot-crm-c4.mjs
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=Today,Contact node ledger/native-plan/crm/tools/shoot-crm-c4.mjs
// ตัวแปร: QC_COPY (/tmp/crm-c4-shoot/app) · QC_OUT (<repo>/ledger/native-plan/crm/c4-shots) · QC_PORT (4783) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readlinkSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../../..");
const REPO_MOBILE = join(REPO, "apps/mobile");
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "../c4-shots"));
const MOCK = join(HERE, "../mockups/png");
const COPY = process.env.QC_COPY ?? "/tmp/crm-c4-shoot/app";
const PORT = Number(process.env.QC_PORT ?? 4783);
const NOW = "2024-12-25T09:00:00+07:00"; // ปฏิทิน 2024 ตามแบบ
mkdirSync(OUT, { recursive: true });

// ───────── ข้อมูลจำลอง (ชุดเดียวกับ mockups/gen.py) ─────────
const SYS = "crm1";
const T = (s) => new Date(s).toISOString();
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };
const sysList = (label) => ({ items: [{ key: "s-crm1", kind: "system", code: "CRM", href: `/app/sys/${SYS}`, label, badge: 0 }] });
const OWNERS = [{ id: "u1", name: "ธนา", me: true }, { id: "u3", name: "ปุ๊ก", me: false }];
const act = (id, type, title, due, o = {}) => ({ id, type, title, dueAt: due ? T(due) : null, startAt: null, doneAt: null, contactId: o.cid ?? null, contactName: o.cn ?? null, companyName: o.co ?? null, dealId: o.did ?? null, dealTitle: o.dt ?? null });
const OVER = [act("a1", "CALL", "โทรตามใบเสนอราคา", "2024-12-23T10:00:00+07:00", { cid: "c3", cn: "คุณศิริพร ใจดี", dt: "คอร์ส Open Water", did: "d2" })];
const TODAYS = [
  act("a2", "CALL", "โทรยืนยันจำนวนคน", "2024-12-25T14:00:00+07:00", { cid: "c1", cn: "คุณมานพ ศรีสุข", dt: "ทริปดำน้ำกรุ๊ป", did: "d1" }),
  act("a3", "TASK", "ส่งใบเสนอราคาเรือเหมาลำ", "2024-12-25T16:00:00+07:00", { co: "บลูโอเชียน จำกัด" }),
  act("a4", "MEETING", "นัดพบที่ร้าน ดูอุปกรณ์", "2024-12-25T17:30:00+07:00", { cid: "c5", cn: "คุณวิทยา" }),
];
const person = (id, name, o = {}) => ({ id, name, firstName: name.replace(/^คุณ/, "").split(" ")[0], lastName: name.split(" ")[1] ?? null, phone: o.phone === undefined ? "0812345678" : o.phone, email: o.email ?? null, jobTitle: o.job ?? null, companyId: o.coId ?? null, companyName: o.co ?? null, leadStatus: o.lead ?? "NEW", ownerUserId: o.owner ?? "u1", ownerName: o.owner === "u3" ? "ปุ๊ก" : "ธนา", tags: o.tags ?? [], sourceKind: o.src ?? null, archivedAt: null, createdAt: T(o.created ?? "2024-12-24T09:00:00+07:00"), marketingOptOut: false, trackingOptOut: false });
const PEOPLE = [
  person("c2", "คุณเจน", { src: "WEB_FORM", lead: "NEW", created: "2024-12-24T09:00:00+07:00" }),
  person("c1", "คุณมานพ ศรีสุข", { co: "อันดามัน ทัวร์", coId: "f1", lead: "QUALIFIED", job: "ผู้จัดการ", email: "manop@andaman.co", tags: ["สนใจมาก"], created: "2024-12-01T09:00:00+07:00" }),
  person("c3", "คุณศิริพร ใจดี", { lead: "CONTACTED", created: "2024-12-02T09:00:00+07:00" }),
  person("c4", "คุณเค็น ทานากะ", { co: "บลูโอเชียน จำกัด", coId: "f2", lead: "CONTACTED", created: "2024-12-03T09:00:00+07:00" }),
  person("c5", "คุณวิทยา", { lead: "CONTACTED", created: "2024-12-04T09:00:00+07:00" }),
  person("c6", "คุณอาทิตย์", { src: "CHAT", lead: "NEW", created: "2024-12-25T07:00:00+07:00" }),
];
const OTHER = person("c8", "คุณสมศรี (ของปุ๊ก)", { owner: "u3", lead: "CONTACTED" });
const HIDDEN = person("c9", "คุณลับ ปิดสิทธิ์", { phone: "xxxxxxx678", email: "k***@mail.com", lead: "CONTACTED" });
const FIRMS = [
  { id: "f1", name: "อันดามัน ทัวร์", industry: "บริษัททัวร์", openDealCount: 2, archivedAt: null, ownerUserId: "u1" },
  { id: "f2", name: "บลูโอเชียน จำกัด", industry: null, openDealCount: 1, archivedAt: null, ownerUserId: "u1" },
  { id: "f3", name: "โรงแรมกะตะ ซีวิว", industry: "โรงแรม", openDealCount: 0, archivedAt: null, ownerUserId: "u1" },
  { id: "f4", name: "ภูเก็ต อินเตอร์ สคูล", industry: "โรงเรียน", openDealCount: 0, archivedAt: null, ownerUserId: "u1" },
];
const DEALS_C1 = [{ id: "d1", title: "ทริปดำน้ำกรุ๊ป 12 คน", stageName: "เสนอราคา", kind: "OPEN", valueSatang: 9600000 }, { id: "n1", title: "ทริปบริษัทประจำปี", stageName: "ลูกค้าใหม่", kind: "OPEN", valueSatang: 6000000 }];
const c360 = (p, o = {}) => ({ contact: p, owner: { id: p.ownerUserId, name: p.ownerName }, company: p.companyId ? { id: p.companyId, name: p.companyName } : null, deals: p.id === "c1" ? DEALS_C1 : [], timeline: Array.from({ length: p.id === "c1" ? 12 : 3 }, (_, i) => ({ i })), consent: { memberLinked: !!o.member, optOut: false, trackingOptOut: false, channels: [{ channel: "EMAIL", label: "อีเมล", granted: true }, { channel: "LINE", label: "LINE", granted: null }] } });
const f360 = (f) => ({ company: { ...f, phone: "076 123 456", email: "info@andaman.co", ownerUserId: "u1" }, owner: { id: "u1", name: "ธนา" }, kpis: { openDealCount: 2, wonDealCount: 3, wonValueSatang: 15600000, outstandingSatang: 3850000 }, contacts: [{ contactId: "c1", name: "คุณมานพ ศรีสุข", roleLabel: "ผู้ติดต่อหลัก", jobTitle: "ผู้จัดการ", isPrimary: true, channel: "PHONE" }, { contactId: "c7", name: "คุณนิดา", roleLabel: "ผู้ติดต่อ", jobTitle: "บัญชี", isPrimary: false, channel: "PHONE" }, { contactId: "c10", name: "คุณปรีชา", roleLabel: "ผู้ติดต่อ", jobTitle: null, isPrimary: false, channel: "EMAIL" }], deals: DEALS_C1, documents: [1, 2, 3, 4], timeline: Array.from({ length: 21 }, (_, i) => ({ i })), accountLinked: true });

// ───────── จอที่ถ่าย ─────────
// name = ชื่อไฟล์ · mock = ชื่อภาพแบบ · mode: dark · lang · tab · mockApi: ค่าพิเศษของตัวจำลอง
const P = { w: 390, h: 844, dsf: 2 }, TB = { w: 1180, h: 820, dsf: 1.5 };
const TD = "/crm/n?sys=crm1", CU = "/crm/n/customers?sys=crm1", CT = "/crm/n/c/c1?sys=crm1", CO = "/crm/n/co/f1?sys=crm1";
const W = { wait: "crm.today.task.a2" }, SL = { sleep: 700 };
const SHOTS = [
  { name: "Today", mock: "Today", route: TD, steps: [W, { wait: "crm.today.lead.c2" }, { sleep: 1200 }] },
  { name: "TodayEmpty", route: TD, mockApi: "empty", steps: [{ wait: "crm.today.empty" }, SL] },
  { name: "TodayTicked", route: TD, steps: [W, { tap: "crm.today.tick.a3" }, { wait: "crm.today.undo" }, { sleep: 500 }] },
  { name: "NewTask", mock: "NewTask", route: TD, steps: [W, { tap: "crm.today.add" }, { wait: "crm.task.sheet" }, { sleep: 800 }] },
  { name: "TodayLoading", route: TD, mockApi: "hang", steps: [{ wait: "crm.today.loading" }, { sleep: 1500 }], noReady: true },
  { name: "TodayError", route: TD, mockApi: "e500", steps: [{ wait: "crm.today.load-error" }, SL] },
  { name: "Today403", route: TD, mockApi: "e403", steps: [{ wait: "crm.today.load-error" }, SL] },
  { name: "Contacts", mock: "Contacts", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "ContactsSearch", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { type: ["crm.customers.search", "มานพ"] }, { sleep: 1500 }] },
  { name: "ContactsSearchNone", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { type: ["crm.customers.search", "ไม่มีชื่อนี้"] }, { wait: "crm.customers.empty" }, { sleep: 600 }] },
  { name: "Companies", mock: "Companies", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { tap: "crm.customers.kind.firms" }, { wait: "crm.customers.firm.f1" }, { sleep: 800 }] },
  { name: "QuickLead", mock: "QuickLead", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { tap: "crm.customers.add" }, { wait: "crm.lead.sheet" }, { type: ["crm.lead.name", "คุณมานพ ศรีสุข"] }, { type: ["crm.lead.contact", "0812345678"] }, { sleep: 600 }] },
  { name: "QuickLeadDup", mock: "QuickLeadDup", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { tap: "crm.customers.add" }, { wait: "crm.lead.sheet" }, { type: ["crm.lead.name", "คุณมานพ ศรีสุข"] }, { type: ["crm.lead.contact", "0812345678"] }, { tap: "crm.lead.save" }, { wait: "crm.lead.dup" }, { sleep: 700 }] },
  { name: "CompanyNew", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { tap: "crm.customers.kind.firms" }, { wait: "crm.customers.firm.f1" }, { tap: "crm.customers.add" }, { wait: "crm.company-new.sheet" }, { type: ["crm.company-new.name", "ร้านใหม่ ทัวร์"] }, { sleep: 600 }] },
  { name: "CustomersLoading", route: CU, mockApi: "hang", steps: [{ wait: "crm.customers.loading" }, { sleep: 1500 }], noReady: true },
  { name: "CustomersError", route: CU, mockApi: "e500", steps: [{ wait: "crm.customers.load-error" }, SL] },
  { name: "Customers403", route: CU, mockApi: "e403", steps: [{ wait: "crm.customers.load-error" }, SL] },
  { name: "Contact", mock: "Contact", route: CT, steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "ContactHidden", route: "/crm/n/c/c9?sys=crm1", steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "ContactMenu", mock: "ContactMenu", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { wait: "crm.contact.menu-sheet" }, { sleep: 700 }] },
  { name: "ContactEdit", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.edit" }, { wait: "crm.contact.edit-sheet" }, { sleep: 700 }] },
  { name: "ContactConsent", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.consent" }, { wait: "crm.contact.consent-sheet" }, { sleep: 700 }] },
  { name: "ContactConsent403", route: CT, mockApi: "consent403", steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.consent" }, { wait: "crm.contact.consent-sheet" }, { tap: "crm.contact.consent.EMAIL" }, { wait: "crm.contact.consent.error" }, { sleep: 600 }] },
  { name: "ContactArchive", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.archive" }, { wait: "crm.contact.archive-sheet" }, { type: ["crm.contact.archive.reason", "ซ้ำกับรายเดิม"] }, { sleep: 600 }] },
  { name: "ContactNotFound", route: "/crm/n/c/zz?sys=crm1", steps: [{ wait: "crm.contact.load-error" }, SL] },
  { name: "Company", mock: "Company", route: CO, steps: [{ wait: "crm.company.name" }, { sleep: 900 }] },
  { name: "CompanyMenu", route: CO, steps: [{ wait: "crm.company.name" }, { tap: "crm.company.menu" }, { wait: "crm.company.menu-sheet" }, { sleep: 700 }] },
  { name: "CallLog", mock: "CallLog", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.call" }, { sleep: 2500 }, { hide: true }, { sleep: 800 }, { show: true }, { wait: "crm.call.sheet" }, { sleep: 1200 }] },
  { name: "DealsTeamAuto", route: "/crm/n/deals?sys=crm1&col=1", mockApi: "mineEmpty", steps: [{ sleep: 3500 }] },
  { name: "TodayDark", mock: "TodayDark", mode: "dark", route: TD, steps: [W, { sleep: 1200 }] },
  { name: "ContactsDark", mode: "dark", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "ContactDark", mode: "dark", route: CT, steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "Today-en", lang: "en", route: TD, steps: [W, { sleep: 1200 }] },
  { name: "Contacts-en", lang: "en", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "Contact-en", lang: "en", route: CT, steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "Company-en", lang: "en", route: CO, steps: [{ wait: "crm.company.name" }, { sleep: 900 }] },
  { name: "TabToday", mock: "TabToday", tab: true, route: TD, steps: [W, { sleep: 1200 }] },
  { name: "TabContacts", tab: true, route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 1000 }] },
  { name: "TabContactOpen", mock: "TabContactOpen", tab: true, route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 800 }, { tap: "crm.customers.person.c1" }, { wait: "crm.contact.name" }, { sleep: 1300 }] },
  { name: "TabCompanyOpen", tab: true, route: CU, steps: [{ wait: "crm.customers.person.c1" }, { tap: "crm.customers.kind.firms" }, { wait: "crm.customers.firm.f1" }, { sleep: 600 }, { tap: "crm.customers.firm.f1" }, { wait: "crm.company.name" }, { sleep: 1300 }] },
];
const ONLY = process.env.SHOTS ? new Set(process.env.SHOTS.split(",").map((s) => s.trim())) : null;

const SESSION_WEB = `// QC ONLY PATCH: web export ไม่มี SecureStore → localStorage
const get = async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k));
const set = async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); };
const del = async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); };
export const getToken = () => get("shark_token");
export const setToken = (t: string) => set("shark_token", t);
export const getTenantId = () => get("shark_tenant");
export const setTenantId = (id: string) => set("shark_tenant", id);
export const getCachedBrand = () => get("shark_brand");
export const setCachedBrand = (json: string) => set("shark_brand", json);
export async function clearSession(): Promise<void> { await del("shark_token"); await del("shark_tenant"); await del("shark_brand"); }
`;

function prepare() {
  const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_PUBLIC_QC: "1" } });
  mkdirSync(COPY, { recursive: true });
  sh(`rsync -a --delete --exclude node_modules --exclude dist --exclude .expo --exclude 'credentials*' --exclude 'qc/shots*' "${REPO_MOBILE}/" "${COPY}/"`);
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(readlinkSync(join(REPO_MOBILE, "node_modules")), join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".map": "application/json" };
function serve(dir, port) {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      const u = new URL(req.url ?? "/", "http://x");
      let f = join(dir, decodeURIComponent(u.pathname));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, "index.html");
      res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
      res.end(readFileSync(f));
    });
    s.listen(port, "127.0.0.1", () => ok(s));
  });
}

let server = null;
if (process.env.QC_PREPARE === "1") {
  if (process.env.QC_SKIP_EXPORT !== "1") prepare();
  server = await serve(join(COPY, "dist"), PORT);
}
const BASE = process.env.QC_BASE ?? `http://127.0.0.1:${PORT}`;
const UDD = `/tmp/crm-c4-shoot/chr-${process.pid}`;
mkdirSync("/tmp/crm-c4-shoot", { recursive: true });
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (ONLY && !ONLY.has(spec.name)) continue;
    const size = spec.tab ? TB : P;
    const dark = spec.mode === "dark";
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: size.dsf });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const unmocked = [], consoleErr = [], reqs = [], errors = [];
    const mineOnly = (a, own) => (own ? a.filter((x) => x.ownerUserId === own) : a);
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const j = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
      const m = req.method(), p = u.pathname, q = u.searchParams;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      reqs.push(`${m} ${p}${u.search}`);
      if (p === "/api/mobile/me") return j(200, ME);
      if (p === "/api/mobile/secretary/systems") return j(200, sysList("CRM (ลูกค้า/ดีล)"));
      const K = "/api/mobile/v1/crm";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: { code: "not_found" } }); }
      const r = p.slice(K.length), ok = (data) => j(200, { data });
      const E = (st, code, th) => j(st, { error: { code, message_th: th, message_en: th } });
      let x;
      if (m === "GET" && r === "/deals/owners") { if (spec.mockApi === "hang") return; return ok({ items: OWNERS }); }
      if (m === "GET" && r === "/activities") {
        if (spec.mockApi === "hang") return;
        if (spec.mockApi === "e500") return E(500, "internal", "ขัดข้อง");
        if (spec.mockApi === "e403") return E(403, "scope_missing", "ไม่มีสิทธิ์");
        const st = q.get("status");
        if (q.get("contactId")) return ok({ items: [act("a2", "CALL", "โทรยืนยันจำนวนคน", "2024-12-25T14:00:00+07:00")], nextCursor: null });
        if (spec.mockApi === "empty") return ok({ items: [], nextCursor: null });
        return ok({ items: st === "overdue" ? OVER : st === "today" ? TODAYS : [], nextCursor: null });
      }
      if (m === "GET" && r === "/contacts") {
        if (spec.mockApi === "hang") return;
        if (spec.mockApi === "e500") return E(500, "internal", "ขัดข้อง");
        if (spec.mockApi === "e403") return E(403, "scope_missing", "ไม่มีสิทธิ์");
        if (q.get("leadStatus") === "NEW") return ok({ items: spec.mockApi === "empty" ? [] : PEOPLE.filter((c) => ["c2", "c6"].includes(c.id)), nextCursor: null });
        let items = mineOnly([...PEOPLE, OTHER], q.get("owner"));
        const s = q.get("q");
        if (s) items = items.filter((c) => c.name.includes(s) || (c.companyName ?? "").includes(s));
        return ok({ items, nextCursor: null });
      }
      if (m === "GET" && r === "/contacts/search") return ok({ items: PEOPLE.map((c) => ({ id: c.id, name: c.name, companyName: c.companyName })), nextCursor: null });
      if (m === "GET" && (x = /^\/contacts\/([^/]+)$/.exec(r))) {
        if (spec.mockApi === "hang") return;
        const c = [...PEOPLE, OTHER, HIDDEN, person("c7", "คุณนิดา")].find((k) => k.id === x[1]);
        return c ? ok(c360(c)) : E(404, "not_found", "ไม่พบลูกค้า");
      }
      if (m === "GET" && r === "/companies") {
        if (spec.mockApi === "hang") return;
        if (spec.mockApi === "e500") return E(500, "internal", "ขัดข้อง");
        if (spec.mockApi === "e403") return E(403, "scope_missing", "ไม่มีสิทธิ์");
        const s = q.get("q");
        const items = FIRMS.filter((f) => !s || f.name.includes(s));
        return ok({ items, total: items.length, nextCursor: null });
      }
      if (m === "GET" && (x = /^\/companies\/([^/]+)$/.exec(r))) { const f = FIRMS.find((k) => k.id === x[1]); return f ? ok(f360(f)) : E(404, "not_found", "ไม่พบบริษัท"); }
      if (m === "GET" && r === "/deals/board") {
        const own = q.get("owner");
        const cols = [{ stageId: "s1", name: "ลูกค้าใหม่", kind: "OPEN", count: 1, sumSatang: 6000000, cards: [{ id: "n1", title: "ทริปบริษัทประจำปี", companyName: "อันดามัน ทัวร์", contactName: null, valueSatang: 6000000, ownerName: "ปุ๊ก", stalledAt: null, nextActivityAt: null, kind: "OPEN" }] }];
        const emp = own && spec.mockApi === "mineEmpty" ? cols.map((c) => ({ ...c, cards: [], count: 0, sumSatang: 0 })) : cols;
        return ok({ pipeline: { id: "p1", name: "ขาย", isDefault: true, archivedAt: null, stages: [{ id: "s1", name: "ลูกค้าใหม่", kind: "OPEN" }] }, columns: emp });
      }
      if (m === "GET" && r === "/activities/calls/prompt") return ok({ contact: { id: "c1", name: "คุณมานพ ศรีสุข" }, deal: { id: "d1", title: "ทริปดำน้ำกรุ๊ป 12 คน" }, outcomes: ["ติดต่อได้ — คุยแล้ว", "ไม่รับสาย", "ฝากข้อความ", "เบอร์ผิด"], directions: ["OUT", "IN"] });
      if (m === "POST" && r === "/activities/calls") return ok({ activityId: "call1" });
      if (m === "POST" && r === "/contacts") {
        const body = JSON.parse(req.postData() ?? "{}");
        if (body.phone === "0812345678" && !body.force) return ok({ contactId: "c1", created: false, contact: PEOPLE[1], duplicates: [{ contactId: "c1", reason: "PHONE" }] });
        return ok({ contactId: "cNew", created: true, contact: person("cNew", body.firstName), duplicates: [] });
      }
      if (m === "POST" && r === "/companies") return ok({ companyId: "fNew", created: true, candidates: [] });
      if (m === "PUT" && /^\/contacts\/[^/]+\/consents$/.test(r) && spec.mockApi === "consent403") return E(403, "forbidden", "ลูกค้านี้ผูกกับสมาชิก แก้ความยินยอมจากจอนี้ไม่ได้");
      if (m === "PUT" || m === "PATCH" || m === "POST") return ok(/owner$/.test(r) && /companies/.test(r) ? { visible: true } : { ok: true });
      unmocked.push(`${m} ${r}`);
      return j(404, { error: { code: "not_found" } });
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso) => {
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
        // จำลองสถานะหน้าต่าง (CallLog): __vis('hidden'|'visible')
        let vis = "visible";
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => vis });
        Object.defineProperty(document, "hidden", { configurable: true, get: () => vis === "hidden" });
        window.__vis = (v) => { vis = v; document.dispatchEvent(new Event("visibilitychange")); };
        window.open = () => null; // tel: บนเว็บ = ไม่ทำอะไร
      },
      dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
    );
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); });
    await page.goto(BASE + spec.route, { waitUntil: spec.mockApi === "hang" ? "domcontentloaded" : "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(spec.mockApi === "hang" ? 1500 : 4000);
    for (const st of spec.steps ?? []) {
      try {
        const sel = (id) => `[data-testid="${id}"]`;
        if (st.wait) await page.waitForSelector(sel(st.wait), { timeout: 25000 });
        if (st.tap) { await page.waitForSelector(sel(st.tap), { timeout: 20000 }); await page.click(sel(st.tap)); await sleep(700); }
        if (st.type) { await page.waitForSelector(sel(st.type[0]), { timeout: 20000 }); await page.click(sel(st.type[0])); await page.type(sel(st.type[0]), st.type[1]); await sleep(600); }
        if (st.hide) await page.evaluate(() => window.__vis("hidden"));
        if (st.show) await page.evaluate(() => window.__vis("visible"));
        if (st.shotNow) await page.screenshot({ path: join(OUT, `${st.shotNow}.png`) });
        if (st.sleep) await sleep(st.sleep);
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(600);
    await page.screenshot({ path: join(OUT, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 900).replace(/\n+/g, " | ");
    await page.close();
    results.push({ name: spec.name, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
}
const prev = existsSync(join(OUT, "summary.json")) ? JSON.parse(readFileSync(join(OUT, "summary.json"), "utf8")).results ?? [] : [];
const merged = [...prev.filter((p) => !results.some((r) => r.name === p.name)), ...results];
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results: merged }, null, 1));

// ───────── ภาพคู่: ซ้าย = แบบ · ขวา = จอจริง ─────────
for (const s of SHOTS) {
  if (!s.mock || (ONLY && !ONLY.has(s.name))) continue;
  const a = join(MOCK, `${s.mock}.png`), b = join(OUT, `${s.name}.png`);
  if (!existsSync(a) || !existsSync(b)) continue;
  execSync(`convert "${a}" -background gray50 -gravity east -splice 8x0 "${b}" +append "${join(OUT, `pair-${s.name}.png`)}"`);
}
