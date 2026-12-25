// (รอบสอง หลัง C4-R1: ตัวจำลองมีสถานะความยินยอม/ป้าย + บันทึกเนื้อคำขอ + ตัวหน่วง/ตัวล้ม + flow ต่อภาพ)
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
const CH = (e, l, sm) => [{ channel: "EMAIL", label: "อีเมล", granted: e }, { channel: "LINE", label: "LINE", granted: l }, { channel: "SMS", label: "SMS", granted: sm }];
const consent0 = () => ({ c1: { optOut: false, trackingOptOut: false, memberLinked: false, channels: CH(true, null, false) }, c3: { optOut: true, trackingOptOut: true, memberLinked: false, channels: CH(false, null, true) }, c10: { optOut: false, trackingOptOut: false, memberLinked: true, channels: CH(true, null, null) } });
const DEAL_D1 = { deal: { id: "d1", title: "ทริปดำน้ำกรุ๊ป 12 คน", valueSatang: 9600000, stageId: "s1", expectedCloseAt: null, nextStep: null }, stages: [{ id: "s1", name: "ลูกค้าใหม่", kind: "OPEN" }, { id: "s2", name: "เสนอราคา", kind: "OPEN" }, { id: "s3", name: "ปิดการขาย", kind: "WON" }], lines: [], timeline: [], company: { name: "อันดามัน ทัวร์" }, contact: { id: "c1", name: "คุณมานพ ศรีสุข" }, owner: { name: "ธนา" }, lostReason: null };
const c360 = (p, o = {}) => ({ contact: p, owner: { id: p.ownerUserId, name: p.ownerName }, company: p.companyId ? { id: p.companyId, name: p.companyName } : null, deals: p.id === "c1" ? DEALS_C1 : [], timeline: Array.from({ length: p.id === "c1" ? 12 : 3 }, (_, i) => ({ i })), consent: o.consent ?? { memberLinked: !!o.member, optOut: false, trackingOptOut: false, channels: [{ channel: "EMAIL", label: "อีเมล", granted: true }, { channel: "LINE", label: "LINE", granted: null }] } });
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
  { name: "NewTask", mock: "NewTask", route: TD, flow: "newTaskChips", steps: [W, { tap: "crm.today.add" }, { wait: "crm.task.sheet" }, { sleep: 800 }] },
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
  { name: "ContactHidden", route: "/crm/n/c/c9?sys=crm1", probe: true, steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "ContactMenu", mock: "ContactMenu", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { wait: "crm.contact.menu-sheet" }, { sleep: 700 }] },
  { name: "ContactEdit", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.edit" }, { wait: "crm.contact.edit-sheet" }, { sleep: 700 }] },
  { name: "ContactConsent", route: CT, early: true, flow: "consentOn", steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.consent" }, { wait: "crm.contact.consent-sheet" }, { sleep: 700 }] },
  { name: "ContactConsentOff", route: "/crm/n/c/c3?sys=crm1", early: true, flow: "consentOff", steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.consent" }, { wait: "crm.contact.consent-sheet" }, { sleep: 700 }] },
  { name: "ContactConsentFail", route: CT, early: true, flow: "consentFail", steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.consent" }, { wait: "crm.contact.consent-sheet" }, { sleep: 700 }] },
  { name: "ContactConsent403", route: "/crm/n/c/c10?sys=crm1", early: true, flow: "consentMember", steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.consent" }, { wait: "crm.contact.consent-sheet" }, { sleep: 700 }] },
  { name: "ContactArchive", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.menu" }, { tap: "crm.contact.menu.archive" }, { wait: "crm.contact.archive-sheet" }, { type: ["crm.contact.archive.reason", "ซ้ำกับรายเดิม"] }, { sleep: 600 }] },
  { name: "ContactNotFound", route: "/crm/n/c/zz?sys=crm1", flow: "notFound", steps: [{ wait: "crm.contact.load-error" }, SL] },
  { name: "Company", mock: "Company", route: CO, flow: "nested", steps: [{ wait: "crm.company.name" }, { sleep: 900 }] },
  { name: "CompanyMenu", route: CO, steps: [{ wait: "crm.company.name" }, { tap: "crm.company.menu" }, { wait: "crm.company.menu-sheet" }, { sleep: 700 }] },
  { name: "CallLog", mock: "CallLog", route: CT, steps: [{ wait: "crm.contact.name" }, { tap: "crm.contact.call" }, { sleep: 1500 }, { hide: true }, { sleep: 3600 }, { show: true }, { wait: "crm.call.sheet" }, { sleep: 1200 }] },
  { name: "CallLogShortAway", route: CT, early: true, flow: "shortAway", steps: [{ wait: "crm.contact.name" }, { sleep: 600 }] },
  { name: "DealsTeamAuto", route: "/crm/n/deals?sys=crm1&col=1", mockApi: "mineEmpty", steps: [{ sleep: 3500 }] },
  { name: "TodayDark", mock: "TodayDark", mode: "dark", route: TD, steps: [W, { sleep: 1200 }] },
  { name: "ContactsDark", mode: "dark", route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "ContactDark", mode: "dark", route: CT, steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "Today-en", lang: "en", route: TD, steps: [W, { sleep: 1200 }] },
  { name: "Contacts-en", lang: "en", route: CU, flow: "kindSwitch", steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "Contact-en", lang: "en", route: CT, steps: [{ wait: "crm.contact.name" }, { sleep: 900 }] },
  { name: "Company-en", lang: "en", route: CO, steps: [{ wait: "crm.company.name" }, { sleep: 900 }] },
  { name: "TabToday", mock: "TabToday", tab: true, route: TD, steps: [W, { sleep: 1200 }] },
  { name: "TabContacts", tab: true, route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 1000 }] },
  { name: "TabContactOpen", mock: "TabContactOpen", tab: true, route: CU, steps: [{ wait: "crm.customers.person.c1" }, { sleep: 800 }, { tap: "crm.customers.person.c1" }, { wait: "crm.contact.name" }, { sleep: 1300 }] },
  // ── รอบสอง R1 ──
  { name: "CompanyNotFound", route: "/crm/n/co/zz?sys=crm1", flow: "notFound", steps: [{ wait: "crm.company.load-error" }, SL] },
  { name: "DealNotFound", route: "/crm/n/d/zz?sys=crm1", flow: "notFound", steps: [{ wait: "crm.deal.load-error" }, SL] },
  { name: "CallLogDemo", route: "/crm/n/c/c1?sys=crm1&demoCall=1", steps: [{ wait: "crm.call.sheet" }, { sleep: 1200 }] },
  { name: "TodayCall", route: TD, mockApi: "todayHidden", early: true, flow: "todayCall", steps: [{ wait: "crm.today.task.a2" }, { sleep: 1000 }] },
  { name: "LateEdit", route: CT, early: true, flow: "lateEdit", steps: [{ wait: "crm.contact.name" }, { sleep: 800 }] },
  { name: "LateTick", route: TD, early: true, flow: "lateTick", steps: [{ wait: "crm.today.task.a3" }, { sleep: 800 }] },
  { name: "LateMove", route: "/crm/n/d/d1?sys=crm1", early: true, flow: "lateMove", steps: [{ wait: "crm.deal.title" }, { sleep: 800 }] },
  { name: "CustomersSearchFail", route: CU, early: true, flow: "searchFail", steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "TabsKeepWhose", route: CU, early: true, flow: "keepWhose", steps: [{ wait: "crm.customers.person.c1" }, { sleep: 900 }] },
  { name: "ContactTags", route: CT, early: true, flow: "tagsFlow", steps: [{ wait: "crm.contact.name" }, { sleep: 800 }] },
  { name: "TabTodayPanel", tab: true, route: TD, early: true, flow: "tabToday", steps: [W, { sleep: 1000 }] },
  { name: "NewTask-en", lang: "en", route: TD, flow: "newTaskChips", steps: [W, { tap: "crm.today.add" }, { wait: "crm.task.sheet" }, { sleep: 800 }] },
  { name: "CompanyNewSimilar", route: CU, mockApi: "firmSimilar", early: true, flow: "companySimilar", steps: [{ wait: "crm.customers.person.c1" }, { tap: "crm.customers.kind.firms" }, { wait: "crm.customers.firm.f1" }, { tap: "crm.customers.add" }, { wait: "crm.company-new.sheet" }, { type: ["crm.company-new.name", "อันดามัน ทัวร์ จำกัด"] }, { sleep: 500 }] },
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

// ───────── flow ต่อภาพ (รอบสอง หลัง R1) ─────────
const sel = (id) => `[data-testid="${id}"]`;
const sleepF = (ms) => new Promise((r) => setTimeout(r, ms));
const readConsent = (page) =>
  page.evaluate(() => {
    const g = (id) => document.querySelector(`[data-testid="${id}"]`);
    const bgOf = (e) => getComputedStyle(e).backgroundColor;
    // สวิตช์ในเว็บไม่มี aria-checked → อ่านจากภาพ: ปุ่มเลื่อนอยู่ขวา (เปิด) หรือซ้าย (ปิด) + สีราง
    const sw = (id) => { const e = g(id); if (!e) return null; const tr = e.lastElementChild, kn = tr?.firstElementChild; const t = tr.getBoundingClientRect(), k = kn.getBoundingClientRect(); return { text: e.innerText.replace(/\n+/g, " / "), pos: k.x + k.width / 2 > t.x + t.width / 2 ? "เปิด(ขวา)" : "ปิด(ซ้าย)", bg: bgOf(tr) }; };
    const out = { marketing: sw("crm.contact.optout"), tracking: sw("crm.contact.tracking"), channels: {}, error: g("crm.contact.consent.error")?.innerText ?? null };
    for (const ch of ["EMAIL", "LINE", "SMS"]) { const r = g(`crm.contact.consent.${ch}`); if (!r) continue; const y = g(`crm.contact.consent.${ch}.yes`), n = g(`crm.contact.consent.${ch}.no`); const on = (e) => bgOf(e) !== "rgba(0, 0, 0, 0)"; out.channels[ch] = { text: r.innerText.replace(/\n+/g, " / "), picked: on(y) ? "ยินยอม" : on(n) ? "ไม่ยินยอม" : "ไม่เลือกทั้งคู่" }; }
    return out;
  });
/** แตะทีละขั้น เก็บ: ก่อน · เนื้อคำขอที่ส่ง · หลัง · ค่าที่ตัวจำลองเก็บ */
async function consentRun(h, cid, steps) {
  for (const [what, id, shotName] of steps) {
    const before = await readConsent(h.page), n0 = h.st.bodies.length;
    if (!(await h.has(id))) { h.st.table.push({ what, id, missing: true }); continue; }
    await h.page.click(sel(id)).catch(() => {});
    await sleepF(1400);
    const after = await readConsent(h.page);
    h.st.table.push({ what, id, sent: h.st.bodies.slice(n0).map((b) => ({ r: b.r.replace(/^\/contacts\/[^/]+/, ""), body: b.body })), before, after, server: JSON.parse(JSON.stringify(h.st.consent[cid])) });
    if (shotName) await h.shot(shotName);
  }
}
const CK = (ch, v) => `crm.contact.consent.${ch}.${v}`;
const FLOWS = {
  async consentOn(h) {
    await consentRun(h, "c1", [
      ["EMAIL ยินยอมอยู่แล้ว แตะซ้ำ (ต้องไม่ส่ง)", CK("EMAIL", "yes")],
      ["รับข่าวสาร: แตะ (เปิด→ปิด)", "crm.contact.optout", "ContactConsent-optedout"],
      ["รับข่าวสาร: แตะ (ปิด→เปิด)", "crm.contact.optout"],
      ["ติดตามการเปิดอ่าน: แตะ (เปิด→ปิด)", "crm.contact.tracking"],
      ["ติดตามการเปิดอ่าน: แตะ (ปิด→เปิด)", "crm.contact.tracking"],
      ["EMAIL: ไม่ยินยอม", CK("EMAIL", "no")],
      ["EMAIL: ยินยอม", CK("EMAIL", "yes")],
      ["LINE (ยังไม่เคยถาม): ไม่ยินยอม ตรง ๆ", CK("LINE", "no"), "ContactConsent-linedeclined"],
      ["LINE: ยินยอม", CK("LINE", "yes")],
      ["SMS (ไม่ยินยอม): ยินยอม", CK("SMS", "yes")],
      ["SMS: ไม่ยินยอม", CK("SMS", "no")],
    ]);
    await h.shot("ContactConsent-after");
  },
  async consentOff(h) {
    await consentRun(h, "c3", [
      ["ขอไม่รับแล้ว: แตะรับข่าวสาร (ปิด→เปิด)", "crm.contact.optout", "ContactConsentOff-optedin"],
      ["ขอไม่ติดตามแล้ว: แตะ (ปิด→เปิด)", "crm.contact.tracking"],
      ["EMAIL (ไม่ยินยอม): ยินยอม", CK("EMAIL", "yes")],
      ["LINE (ยังไม่เคยถาม): ยินยอม", CK("LINE", "yes")],
      ["SMS (ยินยอม): ไม่ยินยอม", CK("SMS", "no")],
      ["รับข่าวสาร: แตะกลับ (เปิด→ปิด)", "crm.contact.optout"],
    ]);
    await h.shot("ContactConsentOff-after");
  },
  async consentFail(h) {
    h.st.rules.push({ re: /^PUT \/contacts\/c1\/(opt-out|tracking-opt-out|consents)/, status: 500 });
    await consentRun(h, "c1", [
      ["(คำตอบล้ม) รับข่าวสาร: แตะ", "crm.contact.optout"],
      ["(คำตอบล้ม) ติดตาม: แตะ", "crm.contact.tracking"],
      ["(คำตอบล้ม) EMAIL: ไม่ยินยอม", CK("EMAIL", "no")],
      ["(คำตอบล้ม) LINE: ไม่ยินยอม", CK("LINE", "no"), "ContactConsentFail-after"],
    ]);
  },
  async consentMember(h) {
    await h.shot("ContactConsent403-sheet");
    await consentRun(h, "c10", [
      ["(ผูกสมาชิก) รับข่าวสาร: แตะ", "crm.contact.optout", "ContactConsent403-tap"],
      ["(ผูกสมาชิก) EMAIL: ไม่ยินยอม", CK("EMAIL", "no")],
      ["(ผูกสมาชิก) ติดตาม: แตะ", "crm.contact.tracking"],
    ]);
  },
  async notFound(h) {
    const b = await h.body();
    h.st.notes.push("ข้อความ: " + b.slice(0, 200));
    h.st.notes.push("ids: " + (await h.ids("crm.")).filter((x) => /error|retry|back/.test(x)).join(" "));
    h.st.notes.push('มีคำว่า "ลองใหม่" ในจอ = ' + b.includes("ลองใหม่"));
  },
  async todayCall(h) {
    const cnt = () => h.reqs.filter((x) => /^GET \/api\/mobile\/v1\/crm\/contacts\/[^/?]+$/.test(x)).length;
    h.st.notes.push(`เปิดแท็บวันนี้แล้ว: คำขอ contacts/<id> = ${cnt()} (คาด 0)`);
    await h.jtap("crm.today.call.a2"); await sleepF(1500);
    h.st.notes.push(`กดโทรงาน a2 (1 ครั้ง): คำขอ contacts/<id> = ${cnt()} (คาด 1) · tel ที่เปิด=${await h.page.evaluate(() => (window.__opened ?? []).length)}`);
    await h.shot("TodayCall-after");
    await h.jtap("crm.today.call.a5"); await sleepF(1500);
    h.st.notes.push(`กดโทรงาน a5 (เบอร์ถูกปิด): คำขอ contacts/<id> = ${cnt()} (คาด 2) · ข้อความ: ${(await h.body()).slice(0, 260)}`);
    await h.shot("TodayCallHidden");
  },
  async lateEdit(h) {
    await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.edit"); await h.wait("crm.contact.edit-sheet");
    await h.type("crm.contact.edit.jobTitle", "ตำแหน่งค้างทดสอบ");
    h.st.rules.push({ re: /^PATCH \/contacts\/c1/, status: 500, hold: true });
    await h.tap("crm.contact.edit.save"); await sleepF(600);
    h.st.notes.push(`กดบันทึกแล้วคำขอ PATCH ถูกค้างไว้ = ${h.st.held.length}`);
    await h.shot("LateEdit-saving");
    await h.page.evaluate((s) => document.querySelector(s)?.click(), sel("crm.contact.edit-sheet-dim"));
    await sleepF(900);
    h.st.notes.push(`ปิดแผ่นแล้ว: แผ่นเปิดอยู่ = ${await h.has("crm.contact.edit-sheet")}`);
    h.release(); await sleepF(2500);
    h.st.notes.push("ข้อความหลังคำตอบล้ม (จอข้างหลัง): " + (await h.ids("crm.contact.")).filter((x) => /error|toast/.test(x)).join(",") + " · " + (await h.text("crm.contact.error")));
    await h.shot("LateEdit-after");
    await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.edit"); await h.wait("crm.contact.edit-sheet");
    const v = await h.page.$eval(sel("crm.contact.edit.jobTitle"), (e) => e.value);
    h.st.notes.push(`เปิดแผ่นแก้ไขใหม่: ช่องตำแหน่ง = "${v}"`);
    await h.shot("LateEdit-reopened");
  },
  async lateTick(h) {
    h.st.rules.push({ re: /^POST \/activities\/a3\/complete/, status: 500 });
    await h.tap("crm.today.tick.a3"); await h.wait("crm.today.undo");
    await h.tap("crm.today.task.a2"); await sleepF(1200);
    h.st.notes.push("แตะแถวอื่นทันที → URL " + h.page.url().replace(/^https?:\/\/[^/]+/, "").replace(/sys=[^&]+/, "sys=…") + " · จอลูกค้า=" + (await h.has("crm.contact.name")) + " · จอดีล=" + (await h.has("crm.deal.title")));
    await h.shot("LateTick-nav");
    await sleepF(6500);
    h.st.notes.push("คำขอ complete ถูกส่ง = " + h.reqs.some((x) => /POST .*a3\/complete/.test(x)));
    h.st.notes.push("ข้อความในจอที่เห็น: ids=" + (await h.ids("crm.")).filter((x) => /\.(error|toast)$/.test(x)).join(",") + " · " + (await h.body()).slice(0, 240));
    await h.shot("LateTick-after");
  },
  async lateMove(h) {
    h.st.rules.push({ re: /^PUT \/deals\/d1\/stage/, status: 500, hold: true });
    await h.tap("crm.deal.stage.1"); await sleepF(800);
    h.st.notes.push(`ย้ายขั้น: คำขอ PUT stage ถูกค้างไว้ = ${h.st.held.length}`);
    await h.tap("crm.deal.contact"); await sleepF(1500);
    h.st.notes.push("แตะแถวผู้ติดต่อ → จอลูกค้า=" + (await h.has("crm.contact.name")));
    await h.shot("LateMove-contact");
    h.release(); await sleepF(2500);
    h.st.notes.push("ข้อความในจอลูกค้า: ids=" + (await h.ids("crm.")).filter((x) => /\.(error|toast)$/.test(x)).join(",") + " · " + (await h.body()).slice(0, 240));
    await h.shot("LateMove-after");
  },
  async searchFail(h) {
    h.st.rules.push({ re: /^GET \/contacts\?.*\bq=/, status: 500 });
    await h.type("crm.customers.search", "มานพ"); await sleepF(2800);
    const rows = (await h.ids("crm.customers.person.")).length;
    h.st.notes.push(`ค้นล้ม: แถวรายชื่อ=${rows} · ids=${(await h.ids("crm.customers.")).filter((x) => /error|retry|empty|archived/.test(x)).join(",")} · ${(await h.body()).slice(0, 220)}`);
    await h.shot("CustomersSearchFail-after");
    h.st.rules.length = 0;
    if (await h.has("crm.customers.list-retry")) { await h.tap("crm.customers.list-retry"); await sleepF(2000); } else if (await h.has("crm.customers.load-error-retry")) { await h.tap("crm.customers.load-error-retry"); await sleepF(2500); }
    h.st.notes.push(`ลองใหม่แล้ว: แถว=${(await h.ids("crm.customers.person.")).length} · ids=${(await h.ids("crm.customers.")).filter((x) => /error|retry|empty/.test(x)).join(",")}`);
    await h.shot("CustomersSearchFail-retried");
  },
  async keepWhose(h) {
    await h.tap("crm.customers.whose"); await h.wait("crm.whose.team"); await sleepF(900); await h.jtap("crm.whose.team"); await sleepF(1800);
    const a = await h.text("crm.customers.whose");
    await h.shot("TabsKeepWhose-team");
    await h.jtap("crm.tab.deals"); await sleepF(2800);
    const d = await h.text("crm.deals.whose");
    await h.jtap("crm.tab.customers"); await sleepF(2800);
    const b = await h.text("crm.customers.whose");
    h.st.notes.push(`ลูกค้า ตัวเลือก ก่อน="${a}" · จอดีล="${d}" · กลับลูกค้า="${b}"`);
    await h.shot("TabsKeepWhose-back");
  },
  async tagsFlow(h) {
    await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.tags"); await h.wait("crm.contact.tags-sheet");
    const stuck = async (tag) => h.st.notes.push(`${tag}: "กำลังบันทึก" ในจอ=${(await h.body()).includes("กำลังบันทึก")} · tag-add aria-disabled=${await h.page.$eval(sel("crm.contact.tag-add"), (e) => e.getAttribute("aria-disabled"))}`);
    await h.type("crm.contact.tag-input", "ป้ายทดสอบ"); await h.tap("crm.contact.tag-add"); await sleepF(1800);
    await stuck("หลังเพิ่มป้าย");
    await h.shot("ContactTags-added");
    const tg = (await h.ids("crm.contact.tag.")).filter((x) => /^crm\.contact\.tag\.\d+$/.test(x));
    h.st.notes.push("ป้ายในแผ่น: " + tg.length + " · PUT tags ที่ส่ง " + JSON.stringify(h.st.bodies.filter((b) => /tags$/.test(b.r)).map((b) => b.body)));
    if (tg.length) { await h.tap(tg[tg.length - 1]); await sleepF(1800); await stuck("หลังลบป้าย"); await h.shot("ContactTags-removed"); }
    h.st.notes.push("PUT tags ทั้งหมด " + JSON.stringify(h.st.bodies.filter((b) => /tags$/.test(b.r)).map((b) => b.body)));
  },
  async tabToday(h) {
    await h.shot("TabToday-before");
    await h.tap("crm.today.task.a2"); await sleepF(1500);
    h.st.notes.push(`แตะงาน a2 (ผูกดีล+ลูกค้า): แผง=${await h.has("crm.panel")} · ปุ่ม +=${await h.has("crm.today.add")} (คาด false) · URL=${h.page.url().replace(/^https?:\/\/[^/]+/, "").replace(/sys=[^&]+/, "sys=…")}`);
    await h.shot("TabTodayPanel-a2");
    await h.page.evaluate((s) => document.querySelector(s)?.click(), sel("crm.panel.dim")); await sleepF(1200);
    h.st.notes.push(`แตะม่าน: แผง=${await h.has("crm.panel")} (คาด false)`);
    await h.tap("crm.today.task.a4"); await sleepF(1500);
    h.st.notes.push(`แตะงาน a4 (ผูกลูกค้า): แผง=${await h.has("crm.panel")} · ปุ่ม +=${await h.has("crm.today.add")}`);
    await h.shot("TabTodayPanel-a4");
    await h.page.evaluate((s) => document.querySelector(s)?.click(), sel("crm.panel.dim")); await sleepF(1200);
    h.st.notes.push(`ปิดแผงแล้วปุ่ม +=${await h.has("crm.today.add")} (คาด true)`);
  },
  async newTaskChips(h) {
    const r = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.task.kind."]')].map((e) => { const b = e.getBoundingClientRect(); return [e.getAttribute("data-testid").split(".").pop(), Math.round(b.x), Math.round(b.y), Math.round(b.width)]; }));
    h.st.notes.push("ชิปชนิดงาน [ชื่อ,x,y,กว้าง]: " + JSON.stringify(r) + " · บรรทัดเดียว = " + (new Set(r.map((x) => x[2])).size === 1));
  },
  async kindSwitch(h) {
    const r = await h.page.evaluate(() => { const root = document.querySelector('[data-testid="crm.customers.kind"]'); if (!root) return null; const bad = [...root.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.innerText).map((e) => `${e.innerText.slice(0, 20)}:${e.scrollWidth}>${e.clientWidth}`); return { text: root.innerText.replace(/\n+/g, " / "), width: Math.round(root.getBoundingClientRect().width), overflow: bad }; });
    h.st.notes.push("ปุ่มสลับ People/Companies: " + JSON.stringify(r));
  },
  async companySimilar(h) {
    await h.tap("crm.company-new.save"); await sleepF(2000);
    h.st.notes.push(`เพิ่มบริษัทชื่อคล้าย: ids=${(await h.ids("crm.company-new.")).join(",")} · ${(await h.body()).slice(0, 300)}`);
    await h.shot("CompanyNewSimilar-after");
  },
  async shortAway(h) {
    const away = async (label, pressWait, hideMs, tail = 1800) => {
      await h.page.evaluate(() => { window.__opened = []; });
      await h.jtap("crm.contact.call"); await sleepF(pressWait);
      await h.page.evaluate(() => window.__vis("hidden")); await sleepF(hideMs); await h.page.evaluate(() => window.__vis("visible")); await sleepF(tail);
      const sheet = await h.has("crm.call.sheet");
      const secs = sheet ? await h.text("crm.call.sheet") : null;
      h.st.notes.push(`(tel เปิด ${JSON.stringify(await h.page.evaluate(() => window.__opened))})`);
      h.st.notes.push(`${label}: กดโทร→รอ ${pressWait}ms→ลงพื้นหลัง ${hideMs}ms→กลับ: แผ่นบันทึกสายเด้ง=${sheet}${sheet ? " · หัวแผ่น: " + String(secs).split("\n").slice(0, 3).join(" / ") : ""}`);
      if (sheet) { await h.page.evaluate((s) => document.querySelector(s)?.click(), sel("crm.call.sheet-dim")); await sleepF(900); }
    };
    await away("ก) ไป 3.6 วิ ตามปกติ (ต้องเด้ง — กลุ่มควบคุม)", 1500, 3600);
    await sleepF(2000);
    await away("ก2) ไป 3.6 วิ อีกครั้งหลังปิดแผ่นแรก (ต้องเด้ง — กลุ่มควบคุมซ้ำ)", 1500, 3600);
    await sleepF(2000);
    await away("ข) ไปแค่ 1 วิ (ต้องไม่เด้ง)", 1500, 1000);
    await sleepF(4000);
    await away("ค) ไป 3.6 วิ หลังข้อ ข (ต้องเด้ง)", 1500, 3600);
    await h.shot("CallLogShortAway-after");
  },
  async nested(h) {
    const r = await h.page.evaluate(() => [...document.querySelectorAll("button button, button [role=button], [role=button] button, a button, button a")].map((e) => { const up = e.closest("button, [role=button]"); const par = e.parentElement?.closest("button, [role=button]"); return { tag: e.tagName, tid: e.getAttribute("data-testid"), outer: par?.getAttribute("data-testid") ?? par?.tagName }; }));
    h.st.notes.push("button ซ้อนใน button/[role=button]: " + JSON.stringify(r));
    h.st.notes.push("จำนวน <button> ทั้งหน้า " + (await h.page.evaluate(() => document.querySelectorAll("button").length)));
  },
  async probe(h) {
    h.st.notes.push("ids: " + (await h.ids("crm.")).filter((x) => /call|retry|back|error|note|menu|more/.test(x)).join(" "));
    h.st.notes.push("ข้อความ: " + (await h.body()).slice(0, 240));
  },
};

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
    // สถานะตัวจำลองต่อหน้า: ความยินยอม · ป้าย · เนื้อคำขอที่ส่งมา · กติกาล้ม/หน่วง (rules) · คำตอบที่ถูกค้างไว้ (held)
    const st = { consent: consent0(), tags: { c1: ["สนใจมาก"] }, bodies: [], rules: [], held: [], notes: [], table: [] };
    const send = (res) => { try { res(); } catch {} };
    const mineOnly = (a, own) => (own ? a.filter((x) => x.ownerUserId === own) : a);
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const j = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
      const m = req.method(), p = u.pathname, q = u.searchParams;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      reqs.push(`${m} ${p}${u.search}`);
      if (m !== "GET") { let b = null; try { b = JSON.parse(req.postData() ?? "null"); } catch {} st.bodies.push({ m, r: p.replace("/api/mobile/v1/crm", ""), body: b }); }
      if (p === "/api/mobile/me") return j(200, ME);
      if (p === "/api/mobile/secretary/systems") return j(200, sysList("CRM (ลูกค้า/ดีล)"));
      const K = "/api/mobile/v1/crm";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: { code: "not_found" } }); }
      const r = p.slice(K.length), ok = (data) => j(200, { data });
      const E = (st, code, th) => j(st, { error: { code, message_th: th, message_en: th } });
      let x;
      const rule = st.rules.find((z) => z.re.test(`${m} ${r}${u.search}`));
      if (rule) {
        const go = () => send(() => (rule.status === 200 ? ok(rule.data ?? { ok: true }) : E(rule.status, rule.code ?? "internal", rule.th ?? "ขัดข้อง")));
        if (rule.hold) { st.held.push(go); return; }
        if (rule.delay) return void setTimeout(go, rule.delay);
        return go();
      }
      // ── ความยินยอม (มีสถานะ): คำตอบรูปเดียวกับเซิร์ฟเวอร์จริง ──
      if (m === "PUT" && (x = /^\/contacts\/([^/]+)\/(opt-out|tracking-opt-out|consents)$/.exec(r))) {
        const cs = st.consent[x[1]], body = JSON.parse(req.postData() ?? "{}");
        if (!cs) return E(404, "not_found", "ไม่พบลูกค้า");
        if (cs.memberLinked) return E(403, "forbidden", "ลูกค้านี้ผูกกับสมาชิก ต้องมีสิทธิ์แก้ข้อมูลสมาชิก");
        if (x[2] === "opt-out") { cs.optOut = !!body.optOut; return ok({ contactId: x[1], marketingOptOut: cs.optOut }); }
        if (x[2] === "tracking-opt-out") { cs.trackingOptOut = !!body.optOut; return ok({ contactId: x[1], trackingOptOut: cs.trackingOptOut }); }
        const ch = cs.channels.find((k) => k.channel === body.channel); if (ch) ch.granted = !!body.granted;
        return ok({ contactId: x[1], channel: body.channel, granted: !!body.granted });
      }
      if (m === "PUT" && (x = /^\/contacts\/([^/]+)\/tags$/.exec(r))) {
        const body = JSON.parse(req.postData() ?? "{}"); const cur = new Set(st.tags[x[1]] ?? []);
        for (const t of body.add ?? []) cur.add(t); for (const t of body.remove ?? []) cur.delete(t);
        st.tags[x[1]] = [...cur]; return ok({ contactId: x[1], tags: [...cur] });
      }
      if (m === "GET" && (x = /^\/deals\/([^/]+)$/.exec(r)) && !["owners", "board", "lost-reasons", "stage-fields"].includes(x[1])) return x[1] === "d1" ? ok(DEAL_D1) : E(404, "not_found", "ไม่พบดีล");
      if (m === "GET" && r === "/deals/lost-reasons") return ok({ items: [] });
      if (m === "GET" && r === "/deals/stage-fields") return ok({ items: [] });
      if (m === "GET" && r === "/deals/owners") { if (spec.mockApi === "hang") return; return ok({ items: OWNERS }); }
      if (m === "GET" && r === "/activities") {
        if (spec.mockApi === "hang") return;
        if (spec.mockApi === "e500") return E(500, "internal", "ขัดข้อง");
        if (spec.mockApi === "e403") return E(403, "scope_missing", "ไม่มีสิทธิ์");
        const stat = q.get("status");
        if (q.get("contactId")) return ok({ items: [act("a2", "CALL", "โทรยืนยันจำนวนคน", "2024-12-25T14:00:00+07:00")], nextCursor: null });
        if (spec.mockApi === "empty") return ok({ items: [], nextCursor: null });
        const todays = spec.mockApi === "todayHidden" ? [...TODAYS, act("a5", "CALL", "โทรหาคุณลับ", "2024-12-25T18:00:00+07:00", { cid: "c9", cn: "คุณลับ ปิดสิทธิ์" })] : TODAYS;
        return ok({ items: stat === "overdue" ? OVER : stat === "today" ? todays : [], nextCursor: null });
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
        const c = [...PEOPLE, OTHER, HIDDEN, person("c7", "คุณนิดา"), person("c10", "คุณสมาชิก ผูกบัญชี", { lead: "CONTACTED" })].find((k) => k.id === x[1]);
        if (!c) return E(404, "not_found", "ไม่พบลูกค้า");
        const cs = st.consent[c.id];
        const o = cs ? { consent: { memberLinked: cs.memberLinked, optOut: cs.optOut, trackingOptOut: cs.trackingOptOut, channels: cs.channels } } : {};
        const d = c360(c, o); if (st.tags[c.id]) d.contact = { ...d.contact, tags: st.tags[c.id] };
        return ok(d);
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
      if (m === "POST" && r === "/companies") return ok(spec.mockApi === "firmSimilar" ? { companyId: "fNew", created: true, duplicateOf: null, candidates: [{ companyId: "fNew" }, { companyId: "f1", reason: "NAME" }] } : { companyId: "fNew", created: true, duplicateOf: null, candidates: [] });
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
        window.__opened = [];
        window.open = (u) => { window.__opened.push(String(u).replace(/\d/g, "#")); return null; }; // tel: บนเว็บ = ไม่ทำอะไร (จดไว้ว่าถูกเปิด)
      },
      dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
    );
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 2500)); });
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
    const fid = (id) => `[data-testid="${id}"]`;
    const h = {
      page, st, reqs, sleep,
      shot: async (n) => { await page.evaluate(() => document.fonts.ready).catch(() => {}); await sleep(400); await page.screenshot({ path: join(OUT, `${n}.png`) }); },
      tap: async (id) => { await page.waitForSelector(fid(id), { timeout: 20000 }); await page.click(fid(id)); await sleep(700); },
      // คลิกด้วย JS: tel: บนเว็บ = window.location="tel:…" ทำให้เมาส์ของ headless ค้าง (ข้อจำกัดของตัวทดสอบ) ⇒ ปุ่มโทรหลังกดครั้งแรกต้องคลิกด้วย JS
      jtap: async (id) => { await page.waitForSelector(fid(id), { timeout: 20000 }); await page.evaluate((s) => document.querySelector(s).click(), fid(id)); await sleep(700); },
      wait: (id) => page.waitForSelector(fid(id), { timeout: 25000 }),
      has: async (id) => !!(await page.$(fid(id))),
      text: (id) => page.evaluate((s) => document.querySelector(s)?.innerText ?? null, fid(id)),
      type: async (id, v) => { await page.waitForSelector(fid(id), { timeout: 20000 }); await page.click(fid(id)); await page.type(fid(id), v); await sleep(500); },
      body: async () => String(await page.evaluate(() => document.body.innerText).catch(() => "")).replace(/\n+/g, " | "),
      ids: (p) => page.evaluate((x) => [...new Set([...document.querySelectorAll(`[data-testid^="${x}"]`)].map((e) => e.getAttribute("data-testid")))], p),
      release: () => { const l = st.held.splice(0); l.forEach((f) => f()); },
    };
    if (spec.early) { await page.evaluate(() => document.fonts.ready).catch(() => {}); await sleep(500); await page.screenshot({ path: join(OUT, `${spec.name}.png`) }); }
    if (spec.flow || spec.probe) { try { await FLOWS[spec.flow ?? "probe"](h); } catch (e) { errors.push("flow " + String(e.message).slice(0, 160)); } }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(600);
    if (!spec.early) await page.screenshot({ path: join(OUT, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 900).replace(/\n+/g, " | ");
    await page.close();
    results.push({ name: spec.name, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], texts, notes: st.notes, table: st.table, bodies: st.bodies, reqCount: reqs.length });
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
