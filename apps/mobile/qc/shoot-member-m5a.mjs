// ถ่ายภาพจอสมาชิก native (M5a) บน Expo web — แบบเดียวกับ shoot-kanban-k4.mjs · mock คำขอ shark.in.th ทั้งหมดในเบราว์เซอร์ (ไม่มีข้อมูลจำลองในโค้ดจริง)
// ใช้ (จากรากรีโป):
//   bash scripts/iso.sh env QC_PREPARE=1 node apps/mobile/qc/shoot-member-m5a.mjs                      (export --dev + ถ่ายทุกภาพ)
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=home-phone-light-th node apps/mobile/qc/shoot-member-m5a.mjs
// ภาพแท็บเล็ตไปที่ ledger/native-plan/member/m5-tablet-shots (QC_TAB_OUT)
// ตัวแปร: QC_COPY (ปริยาย /root/qc-shark-mobile-m5a) · QC_OUT (ปริยาย <repo>/ledger/native-plan/member/m5a-shots) · QC_PORT (4742) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_MOBILE = resolve(HERE, "..");
const OUT = resolve(process.env.QC_OUT ?? join(REPO_MOBILE, "../../ledger/native-plan/member/m5a-shots"));
const COPY = process.env.QC_COPY ?? "/root/qc-shark-mobile-m5a";
const BASE_MODULES = process.env.QC_NODE_MODULES ?? "/root/projects/shark-in-th/apps/mobile/node_modules";
const PORT = Number(process.env.QC_PORT ?? 4742);
const NOW = "2026-12-24T09:00:00+07:00";
/** ภาพแท็บเล็ตของทั้งสองชุดอยู่ที่เดียว */
const TAB_OUT = resolve(process.env.QC_TAB_OUT ?? join(REPO_MOBILE, "../../ledger/native-plan/member/m5-tablet-shots"));
for (const d of [OUT, TAB_OUT]) mkdirSync(d, { recursive: true });

// ───────── ข้อมูล mock ─────────
const SYS = "ms1";
const TIER = (n) => ({ id: "t" + n, key: n, name: n, color: "AMBER" });
const M = {
  m1: { id: "m1", memberCode: "M-00124", name: "สมหญิง ใจดี", phoneMasked: "081-xxx-4412", tier: TIER("ทอง"), points: 1240, status: "ACTIVE" },
  m2: { id: "m2", memberCode: "M-00131", name: "ธนา วงศ์ทอง", phoneMasked: "089-xxx-0901", tier: TIER("ทั่วไป"), points: 80, status: "ACTIVE" },
  m3: { id: "m3", memberCode: "M-00140", name: "มาลี ศรีสุข", phoneMasked: "086-xxx-7731", tier: TIER("เงิน"), points: 410, status: "ACTIVE" },
};
const CARDS = [
  { id: "c1", name: "บัตรกาแฟ ครบ 10 ฟรี 1", slots: 10, pinRequired: false, rewardKind: "REWARD", rewardConfig: {}, active: true, ruleConfig: { allowStaffScan: true } },
  { id: "c2", name: "บัตรขนมปัง ครบ 8 รับ 50 แต้ม", slots: 8, pinRequired: true, rewardKind: "POINTS", rewardConfig: { points: 50 }, active: true, ruleConfig: { allowStaffScan: true }, unitIds: ["u2"] },
];
const PROG = [{ cardId: "c1", name: "บัตรกาแฟ ครบ 10 ฟรี 1", slots: 10, stamps: 7, cycle: 1 }, { cardId: "c2", name: "บัตรขนมปัง", slots: 8, stamps: 3, cycle: 1 }];
const REDS = () => [
  { id: "r1", code: "RC-1001", qrCode: "QR-1001", rewardName: "กาแฟฟรี 1 แก้ว", memberName: "สมหญิง ใจดี", status: "PENDING", createdAt: "2026-12-23T10:00:00+07:00", expiresAt: "2027-01-23T10:00:00+07:00" },
  { id: "r2", code: "RC-1002", qrCode: "QR-1002", rewardName: "แก้วน้ำร้าน", memberName: "ธนา วงศ์ทอง", status: "PENDING", createdAt: "2026-12-20T10:00:00+07:00", expiresAt: "2027-01-20T10:00:00+07:00" },
  { id: "r3", code: "RC-1003", qrCode: "QR-1003", rewardName: "เค้ก 1 ชิ้น", memberName: "มาลี ศรีสุข", status: "PENDING", createdAt: "2026-12-19T10:00:00+07:00", expiresAt: "2026-12-25T18:00:00+07:00" },
];
const REDS8 = () => [...REDS(), ...[4, 5, 6, 7, 8].map((n) => ({ id: "r" + n, code: "RC-100" + n, qrCode: "QR-100" + n, rewardName: ["กาแฟฟรี 1 แก้ว", "แก้วน้ำร้าน", "เค้ก 1 ชิ้น", "คุกกี้ 2 ชิ้น", "ส่วนลด 20 บาท"][n - 4], memberName: ["วิชัย สองสาขา", "มาลี พนักงานเต็ม", "นภา เชียงใหม่", "อรทัย เชียงใหม่สาม", "สมหญิง เจ้าของ"][n - 4], status: "PENDING", createdAt: "2026-12-24T07:00:00+07:00", expiresAt: "2027-01-23T10:00:00+07:00" }))];
const WALLET = { points: { balance: 1240, expiringSoon: [] }, vouchers: [], coupons: [], giftCards: [{ id: "g1", numberMasked: "GC-xxxx", balanceSatang: 50000, expiresAt: null, status: "ACTIVE" }], rewardsPending: [{ redemptionId: "r1", rewardName: "กาแฟฟรี 1 แก้ว", qrCode: "QR-1001", expiresAt: null }, { redemptionId: "r4", rewardName: "ส่วนลดเครื่องดื่ม 20 บาท", qrCode: "QR-1004", expiresAt: "2026-12-31T18:00:00+07:00" }], stamps: [], tierBenefits: {}, paidPlan: null };
const LAYOUT = { sections: [
  { id: "s0", key: "system", label: "ข้อมูลส่วนตัว", sensitive: false, fields: [
    { id: "f1", key: "firstName", label: "ชื่อ", type: "TEXT", required: false, isSystem: true, systemKey: "firstName", sensitive: false, options: {} },
    { id: "f2", key: "email", label: "อีเมล", type: "TEXT", required: false, isSystem: true, systemKey: "email", sensitive: false, options: {} },
    { id: "f3", key: "birthDate", label: "วันเกิด", type: "DATE", required: false, isSystem: true, systemKey: "birthDate", sensitive: false, options: {} } ] },
  { id: "s1", key: "shop", label: "ข้อมูลร้าน", sensitive: false, fields: [
    { id: "f4", key: "size", label: "ไซซ์เสื้อ", type: "SELECT", required: false, isSystem: false, systemKey: null, sensitive: false, options: { choices: [{ value: "S", label: "S" }, { value: "M", label: "M" }, { value: "L", label: "L" }] } },
    { id: "f5", key: "note", label: "หมายเหตุพิเศษ", type: "LONG_TEXT", required: false, isSystem: false, systemKey: null, sensitive: false, options: {} },
    { id: "f6", key: "files", label: "ไฟล์แนบ", type: "FILE", required: false, isSystem: false, systemKey: null, sensitive: false, options: {} } ] } ] };
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };
const UNITS_ONE = { items: [{ id: "u1", name: "สาขาสยาม" }], total: 1, scoped: false };
const UNITS_MANY = { items: [{ id: "u1", name: "สาขาสยาม" }, { id: "u2", name: "สาขาเชียงใหม่" }], total: 2, scoped: true };
const PIN = "123456";
const SYSTEMS = { items: [{ key: "s-ms1", kind: "system", code: "MEMBER", href: `/app/sys/${SYS}`, label: "สมาชิก", badge: 0 }] };

// ───────── จอที่ถ่าย ─────────
// steps: {wait} {tap} {type:[testID,text]} {sleep}
const P = { w: 390, h: 844 }, T = { w: 1180, h: 820 }, PT = { w: 820, h: 1180 };
const mk = (screen, route, steps, o = {}) => ["light", "dark"].filter((m) => !o.only || o.only.includes(m)).flatMap((mode) => [["th"], ...(o.en ? [["en"]] : [])].map(([lang]) => ({ name: `${screen}-${o.tab ? "tablet" : "phone"}-${mode}-${lang}`, route, dark: mode === "dark", lang, tab: !!o.tab, flags: o.flags ?? {}, steps })));
const D = `?sys=${SYS}`;
const M1 = `/member/m1${D}`;
const EOPEN = [{ wait: "member.detail.earn" }, { sleep: 500 }, { tap: "member.detail.earn" }];
const EARN = [...EOPEN, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }];
const SCAN3 = [{ type: ["member.home.search", "SHARK-MC:m3"] }, { press: "Enter" }];
const FUL = [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver" }];
/** แท็บเล็ต: แนวนอน/แนวตั้ง × สว่าง/มืด */
const HOME = { wait: "member.home.recent.m1" };
const OPEN = [HOME, { tap: "member.home.recent.m1" }, { wait: "member.detail.earn" }, { sleep: 500 }, { absent: ["member.home.new"] }];
const tab = (screen, steps, only = ["land-light", "land-dark", "port-light", "port-dark"]) => only.map((k) => ({ name: `${screen}-tablet-${k}-th`, route: `/member${D}`, tab: true, size: k.startsWith("port") ? PT : T, dark: k.endsWith("dark"), flags: {}, steps }));
const tab1 = (screen, steps, o = {}) => ({ ...tab(screen, steps, ["land-light"])[0], ...o });
const SHOTS = [
  ...mk("home", `/member${D}`, [{ wait: "member.home.scan" }, { wait: "member.home.recent.m1" }], { en: true }),
  ...mk("detail", `/member/m1${D}`, [{ wait: "member.detail.earn" }, { wait: "member.detail.stat.points" }, { sleep: 600 }], { en: true }),
  ...mk("earn", `/member/m1${D}`, [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { wait: "member.earn.submit" }, { sleep: 1500 }], { en: true }),
  ...mk("stamp", `/member/m1${D}`, [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { sleep: 700 }]),
  ...mk("fulfil", `/member/fulfil${D}`, [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { wait: "member.fulfil.detail" }, { sleep: 500 }]),
  // ยังไม่เลือกรายการ: ปุ่มหลัก "เลือกรายการก่อน" (ปิดใช้)
  ...mk("fulfil-noselect", `/member/fulfil${D}`, [{ wait: "member.fulfil.item.r1" }, { sleep: 500 }]),
  ...mk("new", `/member/new${D}`, [{ wait: "member.new.name" }, { type: ["member.new.name", "มาลี ศรีสุข"] }, { type: ["member.new.phone", "0812345678"] }, { tap: "member.new.more" }, { wait: "member.new.field.size.M" }, { sleep: 600 }]),
  // สถานะ
  { name: "home-empty-phone-light-th", route: `/member${D}`, flags: { emptyHome: 1 }, steps: [{ wait: "member.home.empty" }] },
  { name: "home-error-phone-light-th", route: `/member${D}`, flags: { errHome: 1 }, steps: [{ wait: "member.home.load-error" }] },
  { name: "home-nopending-phone-light-th", route: `/member${D}`, flags: { noRedPerm: 1 }, steps: [{ wait: "member.home.recent.m1" }, { sleep: 600 }] },
  { name: "home-noresult-phone-light-th", route: `/member${D}`, steps: [{ wait: "member.home.search" }, { type: ["member.home.search", "ไม่มีคนนี้"] }, { wait: "member.home.no-result" }] },
  { name: "detail-denied-phone-light-th", route: `/member/m1${D}`, flags: { denied: 1 }, steps: [{ wait: "member.detail.load-error" }] },
  { name: "detail-norights-phone-light-th", route: `/member/m2${D}`, steps: [{ wait: "member.detail.rights-empty" }, { sleep: 400 }] },
  { name: "new-dup-phone-light-th", route: `/member/new${D}`, steps: [{ wait: "member.new.name" }, { type: ["member.new.name", "สมหญิง"] }, { type: ["member.new.phone", "0814444412"] }, { tap: "member.new.submit" }, { wait: "member.new.dup" }, { sleep: 400 }] },
  { name: "new-units-unset-phone-light-th", route: `/member/new${D}`, flags: { units: 1 }, steps: [{ wait: "member.new.unit.u1" }, { type: ["member.new.name", "มาลี ศรีสุข"] }, { type: ["member.new.phone", "0812345678"] }, { sleep: 500 }] },
  { name: "new-unsure-phone-light-th", route: `/member/new${D}`, flags: { unsureCreate: 1 }, steps: [{ wait: "member.new.name" }, { type: ["member.new.name", "มาลี ศรีสุข"] }, { type: ["member.new.phone", "0812345678"] }, { tap: "member.new.submit" }, { wait: "member.new.unsure" }, { sleep: 600 }] },
  { name: "new-units-phone-light-th", route: `/member/new${D}`, flags: { units: 1 }, steps: [{ wait: "member.new.unit.u1" }, { tap: "member.new.unit.u2" }, { type: ["member.new.name", "มาลี ศรีสุข"] }, { type: ["member.new.phone", "0812345678"] }, { tap: "member.new.consent-row" }, { sleep: 500 }] },
  { name: "new-created-units-phone-light-th", route: `/member/new${D}`, flags: { units: 1 }, steps: [{ wait: "member.new.unit.u1" }, { tap: "member.new.unit.u2" }, { type: ["member.new.name", "มาลี ศรีสุข"] }, { type: ["member.new.phone", "0812345678"] }, { tap: "member.new.consent-row" }, { tap: "member.new.submit" }, { wait: "member.detail.earn" }, { sleep: 500 }] },
  { name: "fulfil-units-phone-light-th", route: `/member/fulfil${D}`, flags: { units: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { wait: "member.fulfil.unit.u1" }, { tap: "member.fulfil.unit.u2" }, { tap: "member.fulfil.item.r1" }, { sleep: 500 }] },
  { name: "fulfil-units-unset-phone-light-th", route: `/member/fulfil${D}`, flags: { units: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { wait: "member.fulfil.unit.u1" }, { tap: "member.fulfil.item.r1" }, { sleep: 500 }] },
  { name: "fulfil-units-unset-nudge-phone-light-th", route: `/member/fulfil${D}`, flags: { units: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { wait: "member.fulfil.unit.u1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver-guard" }, { sleep: 400 }] },
  { name: "fulfil-scrolled-unit-unset-phone-light-th", route: `/member/fulfil${D}`, flags: { manyReds: 1, units: 1 }, steps: [{ wait: "member.fulfil.item.r8" }, { wait: "member.fulfil.unit.u1" }, { tap: "member.fulfil.item.r8" }, { sleep: 500 }] },
  { name: "fulfil-scrolled-unit-unset-nudge-phone-light-th", route: `/member/fulfil${D}`, flags: { manyReds: 1, units: 1 }, steps: [{ wait: "member.fulfil.item.r8" }, { wait: "member.fulfil.unit.u1" }, { tap: "member.fulfil.item.r8" }, { tap: "member.fulfil.deliver-guard" }, { sleep: 400 }] },
  { name: "fulfil-already-other-phone-light-th", route: `/member/fulfil${D}`, flags: { alreadyOther: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver" }, { wait: "member.fulfil.toast" }, { sleep: 3500 }] },
  { name: "fulfil-already-phone-light-th", route: `/member/fulfil${D}`, flags: { already: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver" }, { wait: "member.fulfil.toast" }, { sleep: 3500 }] },
  { name: "fulfil-cancelled-phone-light-th", route: `/member/fulfil${D}`, flags: { cancelledRace: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver" }, { wait: "member.fulfil.msg" }, { sleep: 400 }] },
  { name: "fulfil-unsure-phone-light-th", route: `/member/fulfil${D}`, flags: { unsureFulfil: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver" }, { wait: "member.fulfil.unsure" }, { sleep: 400 }] },
  { name: "fulfil-unsure-stuck-phone-light-th", route: `/member/fulfil${D}`, flags: { unsureFulfil: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.deliver" }, { wait: "member.fulfil.unsure" }, { tap: "member.fulfil.recheck" }, { wait: "member.fulfil.unsure.done" }, { sleep: 400 }] },
  { name: "fulfil-cancel-phone-light-th", route: `/member/fulfil${D}`, flags: { manyReds: 1, units: 1 }, steps: [{ wait: "member.fulfil.item.r8" }, { wait: "member.fulfil.unit.u1" }, { tap: "member.fulfil.unit.u2" }, { tap: "member.fulfil.item.r8" }, { tap: "member.fulfil.cancel" }, { wait: "member.fulfil.cancel-box" }, { sleep: 400 }] },
  { name: "fulfil-cancel-done-phone-light-th", route: `/member/fulfil${D}`, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.cancel" }, { tap: "member.fulfil.cancel-confirm" }, { wait: "member.fulfil.toast" }, { sleep: 400 }] },
  { name: "earn-unsure-phone-light-th", route: `/member/m1${D}`, flags: { unsureEarn: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 600 }] },
  { name: "earn-recheck-phone-light-th", route: `/member/m1${D}`, flags: { unsureEarnOnce: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { tap: "member.earn.recheck" }, { wait: "member.detail.toast" }, { sleep: 500 }] },
  { name: "earn-approval-phone-light-th", route: `/member/m1${D}`, flags: { approval: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "9000"] }, { sleep: 1500 }, { tap: "member.earn.submit" }, { wait: "member.detail.toast" }, { sleep: 500 }] },
  { name: "earn-unsure-refresh-phone-light-th", route: `/member/m1${D}`, flags: { unsureApplied: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 1500 }] },
  { name: "earn-unsure-stuck-phone-light-th", route: `/member/m1${D}`, flags: { unsureStuck: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 800 }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { sleep: 1200 }] },
  // รอบ 4: (ก) ตอบ 200 เนื้อว่าง ⇒ ยังไม่แน่ใจ · (ข) ตรวจอีกครั้งได้ 429 ⇒ รายการค้าง · (ค) ตรวจแล้วโหลดยอดไม่ได้ ⇒ ปุ่ม "ยังไม่เข้า" ปิด · (ง) สลับผู้ใช้ ⇒ ไม่มีรายการค้างของคนก่อน + รหัสใหม่
  { name: "r4-earn-empty200-phone-light-th", route: `/member/m1${D}`, flags: { emptyBody: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 800 }] },
  { name: "r4-earn-recheck-429-phone-light-th", route: `/member/m1${D}`, flags: { unsureThen429: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 800 }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { sleep: 1200 }, { probe: "member.earn.unsure.retry" }] },
  { name: "r4-earn-recheck-stale-phone-light-th", route: `/member/m1${D}`, flags: { unsureTwice: 1, loadFailAfter: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 800 }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { sleep: 1200 }, { probe: "member.earn.unsure.retry" }] },
  { name: "r4-earn-ok-numbers-phone-light-th", route: `/member/m1${D}`, flags: { unsureTwice: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 800 }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { sleep: 1200 }, { probe: "member.earn.unsure.retry" }] },
  { name: "r4-earn-switch-user-phone-light-th", route: `/member/m1${D}`, flags: { unsureEarn: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 600 }, { switchUser: "u2" }, { gone: "member.earn.unsure" }, { sleep: 1500 }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1500 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { sleep: 600 }] },
  { name: "earn-units-unset-phone-light-th", route: `/member/m1${D}`, flags: { units: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.unit.u1" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }] },
  { name: "earn-units-fail-phone-light-th", route: `/member/m1${D}`, flags: { unitsFail: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.unit-fail" }, { type: ["member.earn.amount", "1200"] }, { sleep: 800 }] },
  { name: "earn-capfull-phone-light-th", route: `/member/m1${D}`, flags: { capFull: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { wait: "member.earn.capped" }, { sleep: 600 }] },
  { name: "earn-denied-phone-light-th", route: `/member/m1${D}`, flags: { noEarn: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { wait: "member.earn.denied" }, { sleep: 500 }] },
  { name: "detail-noearn-phone-light-th", route: `/member/m1${D}`, flags: { noEarn: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { wait: "member.earn.denied" }, { tap: "member.earn.denied-close" }, { wait: "member.detail.stamp" }, { sleep: 600 }] },
  { name: "earn-capped-phone-light-th", route: `/member/m1${D}`, flags: { capped: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "5000"] }, { wait: "member.earn.capped" }, { sleep: 600 }] },
  { name: "earn-capped-done-phone-light-th", route: `/member/m1${D}`, flags: { capped: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "5000"] }, { wait: "member.earn.capped" }, { tap: "member.earn.submit" }, { wait: "member.detail.toast" }, { sleep: 500 }] },
  { name: "earn-units-phone-light-th", route: `/member/m1${D}`, flags: { units: 1 }, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.unit.u1" }, { tap: "member.earn.unit.u2" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1500 }] },
  { name: "stamp-done-phone-light-th", route: `/member/m1${D}`, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { tap: "member.stamp.submit" }, { wait: "member.detail.toast" }, { sleep: 2500 }] },
  { name: "stamp-pin6-phone-light-th", route: `/member/m1${D}`, flags: { units: 1 }, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.unit.u2" }, { tap: "member.stamp.unit.u2" }, { wait: "member.stamp.pick.1" }, { tap: "member.stamp.pick.1" }, { wait: "member.stamp.pin" }, { type: ["member.stamp.pin", "123456"] }, { sleep: 500 }] },
  { name: "stamp-pin-wrong-phone-light-th", route: `/member/m1${D}`, flags: { units: 1 }, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.unit.u2" }, { tap: "member.stamp.unit.u2" }, { wait: "member.stamp.pick.1" }, { tap: "member.stamp.pick.1" }, { wait: "member.stamp.pin" }, { type: ["member.stamp.pin", "999999"] }, { tap: "member.stamp.submit" }, { wait: "member.stamp.error" }, { sleep: 400 }] },
  { name: "stamp-worst-phone-light-th", route: `/member/m1${D}`, flags: { units: 1, longNames: 1 }, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.unit.u2" }, { tap: "member.stamp.unit.u2" }, { wait: "member.stamp.pick.1" }, { tap: "member.stamp.pick.1" }, { wait: "member.stamp.pin" }, { type: ["member.stamp.pin", "999999"] }, { tap: "member.stamp.submit" }, { wait: "member.stamp.error" }, { sleep: 500 }] },
  { name: "stamp-units-unset-phone-light-th", route: `/member/m1${D}`, flags: { units: 1 }, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.unit.u1" }, { sleep: 600 }] },
  { name: "stamp-unsure-pin-recheck-phone-light-th", route: `/member/m1${D}`, flags: { units: 1, unsureStampApplied: 1 }, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.unit.u2" }, { tap: "member.stamp.unit.u2" }, { wait: "member.stamp.pick.1" }, { tap: "member.stamp.pick.1" }, { wait: "member.stamp.pin" }, { type: ["member.stamp.pin", "123456"] }, { tap: "member.stamp.submit" }, { wait: "member.stamp.unsure" }, { sleep: 800 }, { tap: "member.stamp.recheck" }, { wait: "member.detail.toast" }, { sleep: 500 }] },
  { name: "stamp-unsure-phone-light-th", route: `/member/m1${D}`, flags: { unsureStamp: 1 }, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { tap: "member.stamp.submit" }, { wait: "member.stamp.unsure" }, { sleep: 400 }] },
  // รอบ 5: รายการค้างแยกตามคน+ร้าน (ออก-เข้าใหม่จริง) · fulfil ใช้กลไกเดียวกัน · ผลโหลดเก่าไม่เปิดปุ่ม "ยังไม่เข้า" · ปุ่ม + อย่างเดียว
  { name: "r5-earn-relogin-same-phone-light-th", route: `/member/m1${D}`, flags: { unsureApplied: 1 }, steps: [...EARN, { wait: "member.earn.unsure" }, { relogin: "u1" }, { go: M1 }, ...EOPEN, { wait: "member.earn.unsure" }, { sleep: 1200 }] },
  { name: "r5-earn-relogin-same-recheck-phone-light-th", route: `/member/m1${D}`, flags: { unsureApplied: 1 }, steps: [...EARN, { wait: "member.earn.unsure" }, { relogin: "u1" }, { go: M1 }, ...EOPEN, { wait: "member.earn.unsure" }, { sleep: 800 }, { tap: "member.earn.recheck" }, { wait: "member.detail.toast" }, { keys: ["/points/earn-purchase", "AA"] }, { sleep: 400 }] },
  { name: "r5-earn-relogin-other-phone-light-th", route: `/member/m1${D}`, flags: { unsureEarn: 1 }, steps: [...EARN, { wait: "member.earn.unsure" }, { relogin: "u2" }, { go: M1 }, ...EOPEN, { wait: "member.earn.amount" }, { gone: "member.earn.unsure" }, { sleep: 800 }] },
  { name: "r5-earn-relogin-abA-phone-light-th", route: `/member/m1${D}`, flags: { unsureEarn: 1 }, steps: [...EARN, { wait: "member.earn.unsure" }, { relogin: "u2" }, { go: M1 }, ...EARN, { wait: "member.earn.unsure" }, { keys: ["/points/earn-purchase", "AB"] }, { relogin: "u1" }, { go: M1 }, ...EOPEN, { wait: "member.earn.unsure" }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { keys: ["/points/earn-purchase", "ABA"] }, { sleep: 800 }] },
  { name: "r5-earn-shop-aba-phone-light-th", route: `/member/m1${D}`, flags: { unsureEarn: 1, twoShops: 1 }, steps: [...EARN, { wait: "member.earn.unsure" }, { shop: "t2" }, { go: M1 }, ...EOPEN, { wait: "member.earn.amount" }, { gone: "member.earn.unsure" }, { shop: "t1" }, { go: M1 }, ...EOPEN, { wait: "member.earn.unsure" }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { keys: ["/points/earn-purchase", "AA"] }, { sleep: 800 }] },
  { name: "r5-earn-slow-load-phone-light-th", route: `/member/m1${D}`, flags: { unsureTwice: 1, slowAfter: 1 }, steps: [...EARN, { wait: "member.earn.unsure" }, { tap: "member.earn.recheck" }, { wait: "member.earn.unsure.done" }, { sleep: 4500 }, { disabled: ["member.earn.unsure.retry", true] }, { sleep: 6500 }, { disabled: ["member.earn.unsure.retry", false] }] },
  { name: "r5-fulfil-relogin-same-phone-light-th", route: `/member/fulfil${D}`, flags: { fulfilLost: 1 }, steps: [...FUL, { wait: "member.fulfil.unsure" }, { relogin: "u1" }, { go: `/member/fulfil${D}` }, { wait: "member.fulfil.unsure" }, { sleep: 800 }] },
  { name: "r5-fulfil-relogin-same-recheck-phone-light-th", route: `/member/fulfil${D}`, flags: { fulfilLost: 1 }, steps: [...FUL, { wait: "member.fulfil.unsure" }, { relogin: "u1" }, { go: `/member/fulfil${D}` }, { wait: "member.fulfil.unsure" }, { tap: "member.fulfil.recheck" }, { wait: "member.fulfil.toast" }, { gone: "member.fulfil.unsure" }, { keys: ["/fulfil", "AA"] }, { sleep: 400 }] },
  { name: "r5-fulfil-relogin-other-phone-light-th", route: `/member/fulfil${D}`, flags: { unsureFulfil: 1 }, steps: [...FUL, { wait: "member.fulfil.unsure" }, { relogin: "u2" }, { go: `/member/fulfil${D}` }, { wait: "member.fulfil.item.r1" }, { gone: "member.fulfil.unsure" }, { sleep: 500 }, ...FUL, { wait: "member.fulfil.unsure" }, { keys: ["/fulfil", "AB"] }, { sleep: 400 }] },
  { name: "r5-fulfil-switch-inplace-phone-light-th", route: `/member/fulfil${D}`, flags: { unsureFulfil: 1 }, steps: [...FUL, { wait: "member.fulfil.unsure" }, { switchUser: "u2" }, { gone: "member.fulfil.unsure" }, { wait: "member.fulfil.item.r1" }, { sleep: 500 }] },
  { name: "r5-fulfil-stale-phone-light-th", route: `/member/fulfil${D}`, flags: { unsureFulfil: 1, redsFailAfter: 1 }, steps: [...FUL, { wait: "member.fulfil.unsure" }, { tap: "member.fulfil.recheck" }, { wait: "member.fulfil.unsure.done" }, { sleep: 800 }, { disabled: ["member.fulfil.unsure.retry", true] }, { gone: "member.fulfil.msg" }] },
  // แท็บเล็ต: รายการเต็มจอ · แตะ = แผงเลื่อนจากขวา · แผ่นอยู่เหนือทั้งจอ (แนวเดียวกับบอร์ดงาน)
  ...tab("home", [{ wait: "member.home.new" }, { wait: "member.home.recent.m1" }, { absent: ["member.panel", "member.split", "member.split.pick"] }, { sleep: 400 }]),
  ...tab("panel", OPEN),
  tab1("panel-slide", [HOME, { frames: ["member.home.recent.m1", "in"] }, { wait: "member.detail.earn" }, { frames: ["member.home.recent.m2", "still"] }, { wait: "member.detail.rights-empty" }, { sleep: 400 }]),
  // รอบ 11: รายชื่ออยู่ที่เดิมขนาดเดิมทั้งก่อน/ระหว่าง/หลังแผงเลื่อน
  ...tab("r11-before", [HOME, { wait: "member.home.new" }, { sleep: 600 }]),
  ...tab("r11-sliding", [HOME, { sleep: 500 }, { mark: "member.home.recent.m2" }, { tapFast: "member.home.recent.m1", ms: 120 }, { same: "member.home.recent.m2" }, { sleep: 100 }]),
  ...tab("r11-open", [HOME, { sleep: 500 }, { mark: "member.home.recent.m2" }, { tap: "member.home.recent.m1" }, { wait: "member.detail.earn" }, { sleep: 600 }, { same: "member.home.recent.m2" }]),
  ...tab("r11-earn", [HOME, { sleep: 500 }, { mark: "member.home.recent.m2" }, ...OPEN.slice(1), { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { same: "member.home.recent.m2" }, { sleep: 600 }]),
  ...tab("r11-closed", [HOME, { sleep: 500 }, { mark: "member.home.recent.m2" }, ...OPEN.slice(1), { tap: "member.detail.close" }, { gone: "member.panel" }, { same: "member.home.recent.m2" }, { sleep: 400 }]),
  tab1("panel-closed", [...OPEN, { frames: ["member.detail.close", "out"] }, { wait: "member.home.new" }, { absent: ["member.panel"] }, { sleep: 400 }]),
  tab1("panel-closed-new", [...OPEN, { tap: "member.detail.close" }, { gone: "member.panel" }, { tap: "member.home.new" }, { wait: "member.new.name" }, { sleep: 500 }]),
  tab1("panel-turn", [...OPEN, { view: PT }, { apart: ["member.home.recent.m1", "member.panel"] }], { note: "เปิดแนวนอนแล้วหมุนเป็นแนวตั้ง" }),
  tab1("panel-pick", [{ wait: "member.detail.earn" }, { wait: "member.home.recent.m1" }, { sleep: 800 }], { route: `/member${D}&pick=m1` }),
  tab1("home-menu", [HOME, { tap: "member.home.menu" }, { wait: "member.home.gift" }, { sleep: 300 }]),
  tab1("panel-menu", [...OPEN, { tap: "member.detail.menu" }, { sleep: 400 }]),
  ...tab("earn", [...OPEN, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { overAll: "member.earn.sheet" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1500 }]),
  ...tab("stamp", [...OPEN, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { overAll: "member.stamp.sheet" }, { sleep: 800 }], ["land-light"]),
  // ยอดที่พิมพ์ให้คนหนึ่งต้องไม่ติดไปอีกคน
  tab1("earn-other", [...OPEN, { tap: "member.detail.earn" }, { type: ["member.earn.amount", "1200"] }, { tapXY: [30, 30] }, { gone: "member.earn.sheet" }, { tap: "member.home.recent.m2" }, { wait: "member.detail.rights-empty" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { value: ["member.earn.amount", ""] }, { sleep: 500 }]),
  tab1("earn-unsure", [...OPEN, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { wait: "member.earn.unsure" }, { tap: "member.earn.recheck" }, { wait: "member.detail.toast" }, { keys: ["/points/earn-purchase", "AA"] }, { sleep: 1000 }], { flags: { unsureEarnOnce: 1 } }),
  ...tab("earn-done", [HOME, { type: ["member.home.search", "สมหญิง"] }, { tap: "member.home.result.m1" }, { wait: "member.detail.earn" }, { sleep: 400 }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1500 }, { tap: "member.earn.submit" }, { wait: "member.detail.toast" }, { sleep: 2500 }], ["land-light", "port-light"]),
  // ลิงก์ตรง (หลังสมัคร · จากแชทลูกค้า) = คอลัมน์กลางจอ
  tab1("detail-direct", [{ wait: "member.detail.earn" }, { sleep: 600 }], { route: M1 }),
  tab1("detail-direct-earn", [{ wait: "member.detail.earn" }, { sleep: 600 }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { overAll: "member.earn.sheet" }, { sleep: 500 }], { route: M1 }),
  { name: "fulfil-tablet-light-th", route: `/member/fulfil${D}`, tab: true, flags: { units: 1 }, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { sleep: 600 }] },
  { name: "new-tablet-light-th", route: `/member/new${D}`, tab: true, flags: { units: 1 }, steps: [{ wait: "member.new.name" }, { sleep: 500 }] },
  // แตะม่านระหว่างรอผล = แผ่นไม่ปิด · ข้ามเส้น 700 ระหว่างรอ = ผลยังขึ้นจอ
  tab1("x-earn-dim", [...OPEN, ...EARN, { tapXY: [5, 5] }, { still: "member.earn.sheet" }, { absent: ["member.detail.toast"] }, { wait: "member.detail.toast" }, { gone: "member.earn.sheet" }, { sleep: 300 }], { flags: { slow: 4000 } }),
  tab1("x-stamp-dim", [...OPEN, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { tap: "member.stamp.submit" }, { tapXY: [5, 5] }, { still: "member.stamp.sheet" }, { absent: ["member.detail.toast"] }, { sleep: 200 }], { flags: { slow: 6000 } }),
  { name: "x-earn-dim-phone-light-th", route: M1, flags: { slow: 4000 }, steps: [...EARN, { tapXY: [190, 60] }, { still: "member.earn.sheet" }, { absent: ["member.detail.toast"] }, { wait: "member.detail.toast" }] },
  tab1("x-earn", [...OPEN, ...EARN, { view: P }, { still: "member.earn.sheet" }, { wait: "member.detail.toast" }, { sleep: 300 }], { flags: { slow: 4000 } }),
  tab1("x-stamp", [...OPEN, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { tap: "member.stamp.submit" }, { view: P }, { wait: "member.detail.toast" }, { gone: "member.stamp.sheet" }, { sleep: 300 }], { flags: { slow: 4000 } }),
  tab1("x-direct", [{ wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1200 }, { tap: "member.earn.submit" }, { view: P }, { still: "member.earn.sheet" }, { wait: "member.detail.toast" }, { sleep: 8500 }, { wait: "member.detail.earn" }, { absent: ["member.earn.sheet", "member.detail.toast"] }], { route: `${M1}&open=earn`, flags: { slow: 4000 } }),
  tab1("x-new", [{ wait: "member.new.name" }, { type: ["member.new.name", "มานี"] }, { type: ["member.new.phone", "0899999999"] }, { tap: "member.new.submit" }, { view: P }, { wait: "member.new.unsure" }, { value: ["member.new.name", "มานี"] }, { sleep: 400 }], { route: `/member/new${D}`, flags: { slow: 3000, unsureCreate: 1 } }),
  tab1("x-fulfil", [...FUL, { view: P }, { wait: "member.fulfil.toast" }, { sleep: 300 }], { route: `/member/fulfil${D}`, flags: { slow: 3000 } }),
  // ผลสแกนที่มาช้า: ไม่มีอะไรแทรก = เปิดแผง · เปิดคนอื่น/เปิดแผ่นแล้ว = ทิ้ง
  tab1("scan-late", [...OPEN, ...SCAN3, { waitText: ["member.detail.head", "มาลี"] }, { sleep: 400 }], { flags: { slow: 3000 } }),
  tab1("scan-late-other", [HOME, ...SCAN3, { tap: "member.home.search-clear" }, { tap: "member.home.recent.m2" }, { waitText: ["member.detail.head", "ธนา"] }, { sleep: 5000 }, { waitText: ["member.detail.head", "ธนา"] }], { flags: { slow: 4000 } }),
  tab1("scan-late-sheet", [...OPEN, ...SCAN3, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { sleep: 5000 }, { still: "member.earn.sheet" }, { waitText: ["member.detail.head", "สมหญิง"] }], { flags: { slow: 4000 } }),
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
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(BASE_MODULES, join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const acPath = join(COPY, "src/lib/auth-context.tsx");
  const ac = readFileSync(acPath, "utf8");
  if (!ac.includes("__qcRefreshMe")) writeFileSync(acPath, 'import { router as __qcRouter } from "expo-router"; // QC ONLY PATCH\n' + ac.replace("  const value = useMemo(", '  if (typeof window !== "undefined") Object.assign(window as any, { __qcRefreshMe: refreshMe, __qcAuth: { signIn, signOut, switchTenant }, __qcRouter }); // QC ONLY PATCH\n  const value = useMemo('));
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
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
const UDD = `/tmp/chr-m5a-${process.pid}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (ONLY && !ONLY.has(spec.name)) continue;
    const size = spec.size ?? (spec.tab ? T : P);
    const flags = spec.flags ?? {};
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 2 });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: spec.dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const unmocked = [], consoleErr = [], calls = [], probes = [], keys = [];
    let reds = flags.manyReds ? REDS8() : REDS();
    const state = { add: {}, seen: {}, n: 0 };
    let curUser = "u1";
    const mem = (id) => (M[id] ? { ...M[id], points: M[id].points + (state.add[id] ?? 0) } : null);
    const longNames = !!flags.longNames;
    const cards = longNames ? CARDS.map((c2) => ({ ...c2, name: c2.id === "c1" ? "LIVE-บัตรกาแฟ ครบ 10 รับ 50 แต้ม" : "LIVE-บัตรขนมปัง (ใส่รหัสพนักงาน)" })) : CARDS;
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const send = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) }).catch(() => undefined);
      // slow = งานเขียน/สแกนตอบช้า (มิลลิวินาที) — ไว้ลองย่อจอ/แตะม่านระหว่างรอผล
      const j = (status, body) => (flags.slow && req.method() === "POST" && !u.pathname.endsWith("/quote-earn") ? void setTimeout(() => send(status, body), flags.slow) : send(status, body));
      const m = req.method(), p = u.pathname;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      if (p === "/api/mobile/me") return j(200, { ...ME, user: { ...ME.user, id: curUser }, memberships: flags.twoShops ? [...ME.memberships, { ...ME.memberships[0], tenantId: "t2", name: "SHARK 2" }] : ME.memberships });
      if (p === "/api/mobile/auth/logout") return j(200, { ok: true });
      if (p === "/api/mobile/secretary/systems") return j(200, SYSTEMS);
      if (p === "/api/mobile/member/scan") return j(200, { member: { id: JSON.parse(req.postData()).token.replace("SHARK-MC:", "") } });
      const K = "/api/mobile/v1/member";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: "not_found" }); }
      const r = p.slice(K.length), q = u.searchParams;
      const body = m === "POST" ? JSON.parse(req.postData() ?? "{}") : null;
      const hd = req.headers();
      const key = hd["idempotency-key"] ?? null;
      calls.push(`${m} ${r}${body ? " " + JSON.stringify(body).slice(0, 110) : ""}${key ? " key=" + key : ""}`);
      if (key) keys.push([r, key]);
      // โหลดสมาชิกช้าขึ้นเรื่อย ๆ: ครั้งแรกหลังกดให้แต้ม 5 วิ · ครั้งหลังตรวจอีกครั้ง 9 วิ (ครั้งเก่าตอบขณะครั้งใหม่ยังไม่มา)
      const wait = flags.slowAfter && m === "GET" && r === "/members/m1" && state.n >= 1 ? (state.n === 1 ? 5000 : 9000) : 0;
      const ok = (data) => (wait ? void setTimeout(() => j(200, { data, requestId: "q" }), wait) : j(200, { data, requestId: "q" }));
      const err = (status, code, th, en, extra = {}) => j(status, { error: { code, message_th: th, message_en: en, ...extra }, requestId: "q" });
      const bad = (paths, th = "ข้อมูลไม่ถูกต้อง") => err(422, "validation", th, "Invalid request", { details: paths.map((p) => ({ path: p })) });
      // ตรวจรูปคำขอเข้มเหมือนเซิร์ฟเวอร์: header ระบบ · ช่องเกิน = 422 · งานเขียนต้องมีรหัสกันกดซ้ำ (บทเรียนรอบก่อน: mock หลวมทำให้ภาพผ่านทั้งที่คำสั่งจริง 422)
      if (hd["x-shark-system"] !== SYS) return err(404, "not_found", "ไม่พบระบบ", "Not found");
      const extra = (allowed) => Object.keys(body ?? {}).filter((k) => !allowed.includes(k));
      const WRITE = m === "POST" && r !== "/points/quote-earn";
      if (WRITE && !key) return err(400, "validation", "ต้องมีรหัสกันกดซ้ำ", "Missing idempotency key");
      const many = !!flags.units;
      let x;
      if (flags.loadFailAfter && state.n >= 1 && m === "GET" && /^\/members\//.test(r)) return err(500, "internal", "เซิร์ฟเวอร์ขัดข้อง", "Server error");
      if (r === "/units/mine") return flags.unitsFail ? err(500, "internal", "เซิร์ฟเวอร์ขัดข้อง", "Server error") : ok(many ? (longNames ? { ...UNITS_MANY, items: [{ id: "u1", name: "LIVE-สาขาสยาม b88a4b" }, { id: "u2", name: "LIVE-สาขาเชียงใหม่ b88a4b" }] } : UNITS_MANY) : UNITS_ONE);
      if (flags.denied && /^\/members\/[^/]+$/.test(r)) return err(404, "not_found", "ไม่พบ", "Not found");
      if (flags.errHome && (r === "/members/brief" || r === "/rewards/redemptions")) return err(500, "internal", "เซิร์ฟเวอร์ขัดข้อง ลองใหม่อีกครั้ง", "Server error");
      if (flags.noRedPerm && r === "/rewards/redemptions") return err(403, "scope_missing", "บัญชีนี้ยังไม่มีสิทธิ์", "No permission");
      if (m === "GET" && r === "/members/brief") return ok({ items: (q.get("ids") ?? "").split(",").map((i) => mem(i)).filter(Boolean), total: 0 });
      if (m === "GET" && r === "/members/search") {
        const s = q.get("q") ?? "";
        return ok({ items: Object.keys(M).map(mem).filter((v) => v.name.includes(s) || v.memberCode.includes(s)), total: 0 });
      }
      if (m === "GET" && (x = /^\/members\/([^/]+)$/.exec(r))) return M[x[1]] ? ok({ profile: mem(x[1]), stats: { points: mem(x[1]).points }, sections: [] }) : err(404, "not_found", "ไม่พบ", "Not found");
      if (m === "GET" && (x = /^\/members\/([^/]+)\/wallet$/.exec(r))) return ok({ ...(x[1] === "m2" ? { ...WALLET, rewardsPending: [], giftCards: [] } : WALLET), points: { balance: mem(x[1]).points, expiringSoon: [] } });
      if (m === "GET" && /\/stamps$/.test(r)) return ok({ items: PROG, total: 2 });
      if (m === "GET" && r === "/stamps/cards") return ok({ items: cards, total: 2 });
      if (m === "POST" && r === "/points/quote-earn") {
        const bad2 = extra(["customerId", "cart"]);
        if (bad2.length) return bad(bad2);
        if (flags.noEarn) return err(403, "scope_missing", "บัญชีนี้ยังไม่มีสิทธิ์", "No permission");
        const sat = body.cart?.netSatang ?? 0;
        const raw = Math.floor(sat / 2500); // 25 บาท = 1 แต้ม
        const tier = Math.floor(raw / 4); // ตัวคูณระดับทอง ×1.25
        const capped = !!flags.capped;
        const full = !!flags.capFull;
        const pts = full ? 0 : capped ? Math.min(raw + tier, 12) : raw + tier;
        const breakdown = [{ kind: "BASE", ruleId: "r", points: raw, note: `${sat} สตางค์ ÷ 2500 สตางค์/แต้ม` }];
        if (tier) breakdown.push({ kind: "TIER_MULTIPLIER", ruleId: "t", points: tier, note: "ตัวคูณระดับ ×1.25" });
        if (capped || full) breakdown.push({ kind: "DAILY_CAP", ruleId: null, points: pts - raw - tier, note: "เพดานวันละ 100 แต้ม" });
        const daily = full ? { cap: 100, earned: 100, remaining: 0 } : capped ? { cap: 100, earned: 88, remaining: 12 } : { cap: 100, earned: 40, remaining: 60 };
        return ok({ points: pts, base: { satang: sat, points: raw }, breakdown, ...(capped || full ? { cappedBy: "dailyCap" } : {}), satangPerPoint: 2500, daily });
      }
      if (m === "POST" && (x = /^\/members\/([^/]+)\/points\/earn-purchase$/.exec(r))) {
        const bad2 = extra(["amountSatang", "unitId", "note"]);
        if (bad2.length || !Number.isInteger(body.amountSatang) || body.amountSatang < 1) return bad(bad2.length ? bad2 : ["amountSatang"]);
        if (flags.noEarn) return err(403, "scope_missing", "บัญชีนี้ยังไม่มีสิทธิ์", "No permission");
        if (many && !body.unitId) return bad(["unitId"], "ต้องเลือกสาขาก่อน");
        if (flags.unsureEarn) return req.abort("failed"); // ไม่เคยถึงเซิร์ฟเวอร์
        state.n++;
        if (flags.emptyBody) return req.respond({ status: 200, headers: cors, contentType: "application/json", body: "" }); // 200 แต่ไม่มีเนื้อ
        if (flags.unsureThen429) { if (state.n === 1) return req.abort("failed"); if (state.n === 2) return err(429, "rate_limited", "คำขอถี่เกินไป", "Too many requests"); }
        if (flags.unsureTwice && state.n <= 2) return req.abort("failed");
        if (flags.unsureEarnOnce && !state.earnTried) { state.earnTried = 1; return req.abort("failed"); }
        const bj = JSON.stringify(body);
        const prev = state.seen[key];
        if (prev && prev.body !== bj) return err(409, "idempotency_conflict", "รหัสนี้ใช้กับรายการอื่นแล้ว", "Idempotency conflict");
        let res = prev?.res;
        if (!res) {
          const raw = Math.floor(body.amountSatang / 2500);
          const pts = raw + Math.floor(raw / 4);
          if (flags.approval) res = { pending: true, approvalRequestId: "ap1", points: pts };
          else if (flags.capped) { res = { points: 12, balanceAfter: mem("m1").points + 12, capped: true, expiresAt: null, ledgerId: "l1" }; state.add.m1 = (state.add.m1 ?? 0) + 12; }
          else { res = { points: pts, balanceAfter: mem("m1").points + pts, capped: false, expiresAt: null, ledgerId: "l1" }; state.add.m1 = (state.add.m1 ?? 0) + pts; }
          state.seen[key] = { body: bj, res };
        }
        // ถึงเซิร์ฟเวอร์และบันทึกแล้ว แต่คำตอบหายระหว่างทาง
        if (flags.unsureApplied && !state.lost) { state.lost = 1; return req.abort("failed"); }
        if (flags.unsureStuck) return req.abort("failed");
        return ok(res);
      }
      if (m === "POST" && /\/points\/credit$/.test(r)) return err(404, "not_found", "ไม่พบ", "Not found");
      if (m === "POST" && (x = /^\/members\/([^/]+)\/stamps$/.exec(r))) {
        const bad2 = extra(["cardId", "byPin", "unitId"]);
        if (bad2.length) return bad(bad2);
        if (flags.unsureStamp) return req.abort("failed");
        const card = CARDS.find((c) => c.id === body.cardId);
        const bj = JSON.stringify(body);
        const prev = state.seen[key];
        if (prev && prev.body !== bj) return err(409, "idempotency_conflict", "รหัสนี้ใช้กับรายการอื่นแล้ว", "Idempotency conflict");
        if (card?.pinRequired && !body.byPin) return err(409, "state_conflict", "บัตรนี้ต้องใส่รหัสพนักงาน", "PIN required", { hint: "pin_required" });
        if (card?.pinRequired && body.byPin !== PIN) return err(409, "state_conflict", "PIN ไม่ถูกต้อง — ตรวจ PIN กับผู้จัดการร้านแล้วลองอีกครั้ง", "Wrong PIN", { hint: "pin_incorrect" });
        const res = prev?.res ?? { progressId: "p1", stamps: 8, cycle: 1, completed: false, rewardKind: null, rewardVoucherId: null, eventId: "ev1", undoUntil: new Date(Date.parse(NOW) + 120_000).toISOString() };
        state.seen[key] = { body: bj, res };
        if (flags.unsureStampApplied && !state.lost) { state.lost = 1; return req.abort("failed"); }
        return ok(res);
      }
      if (m === "POST" && /^\/stamps\/events\/[^/]+\/void$/.test(r)) return ok({ voided: 1 });
      if (flags.redsFailAfter && state.f >= 2 && r === "/rewards/redemptions") return err(500, "internal", "เซิร์ฟเวอร์ขัดข้อง", "Server error");
      if (m === "GET" && r === "/rewards/redemptions") return ok({ items: flags.emptyHome ? [] : reds, total: reds.length });
      if (m === "GET" && r === "/rewards/redemptions/lookup") return ok(null);
      if (m === "POST" && (x = /^\/rewards\/redemptions\/([^/]+)\/fulfil$/.exec(r))) {
        const bad2 = extra(["unitId"]);
        if (bad2.length) return bad(bad2);
        if (many && !body.unitId) return bad(["unitId"], "ต้องเลือกสาขาก่อน");
        state.f = (state.f ?? 0) + 1;
        if (flags.unsureFulfil) return req.abort("failed");
        if (flags.fulfilLost && state.f === 1) { reds = reds.filter((v) => v.id !== x[1]); state.fk = key; return req.abort("failed"); } // ส่งมอบเข้าแล้ว คำตอบหาย
        if (flags.fulfilLost && key !== state.fk) return err(409, "state_conflict", "รหัสใหม่ = ส่งมอบซ้ำ", "Wrong key");
        if (flags.cancelledRace) return err(409, "state_conflict", "รายการนี้ถูกยกเลิกแล้ว", "Cancelled", { hint: "redemption_cancelled" });
        reds = reds.filter((v) => v.id !== x[1]);
        return ok(flags.alreadyOther ? { ok: true, already: true, fulfilledBy: { name: null }, fulfilledAt: "2026-12-24T08:40:00+07:00" } : flags.already ? { ok: true, already: true, fulfilledBy: { name: "สมศรี" }, fulfilledAt: "2026-12-24T08:40:00+07:00" } : { ok: true });
      }
      if (m === "POST" && (x = /^\/rewards\/redemptions\/([^/]+)\/cancel$/.exec(r))) {
        const bad2 = extra(["reason"]);
        if (bad2.length) return bad(bad2);
        reds = reds.filter((v) => v.id !== x[1]);
        return ok({ ok: true, refundedPoints: 50, refundedStamps: 0 });
      }
      if (m === "GET" && r === "/fields/layout") return ok(LAYOUT);
      if (m === "POST" && r === "/members") {
        const bad2 = extra(["firstName", "lastName", "name", "nickname", "birthDate", "gender", "email", "phone", "source", "homeUnitId", "marketingConsent", "tags", "referralCode", "fields"]);
        if (bad2.length) return bad(bad2);
        if (many && !body.homeUnitId) return bad(["homeUnitId"], "ต้องเลือกสาขาหลักของสมาชิก");
        if (flags.unsureCreate) return err(500, "internal", "เซิร์ฟเวอร์ขัดข้อง", "Server error");
        return body.phone === "0814444412" ? ok({ created: false, customerId: "m1", memberCode: "M-00124", duplicate: M.m1 }) : ok({ created: true, customerId: "m1", memberCode: "M-9" });
      }
      unmocked.push(`${m} ${p}`);
      return err(404, "not_found", "ไม่พบ", "Not found");
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso, recents) => {
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        localStorage.setItem("lekha_member_recent_u1_t1_ms1", JSON.stringify(recents));
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
      },
      spec.dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
      flags.emptyHome ? [] : ["m1", "m2", "m3"],
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); });
    await page.goto(BASE + spec.route, { waitUntil: "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(4000);
    for (const st of spec.steps ?? []) {
      try {
        if (st.wait) await page.waitForSelector(`[data-testid="${st.wait}"]`, { timeout: 25000 });
        if (st.tap) { await page.waitForSelector(`[data-testid="${st.tap}"]`, { timeout: 20000 }); await page.click(`[data-testid="${st.tap}"]`); await sleep(700); }
        if (st.press) { await page.keyboard.press(st.press); await sleep(300); }
        if (st.type) { const el = await page.waitForSelector(`[data-testid="${st.type[0]}"]`, { timeout: 20000 }); await el.click(); await page.keyboard.type(st.type[1], { delay: 30 }); await sleep(400); }
        if (st.sleep) await sleep(st.sleep);
        // รายชื่อต้องอยู่ที่เดิมขนาดเดิม: mark = จำตำแหน่ง · same = ต้องเท่าเดิม · tapFast = กดแล้วถ่ายระหว่างแผงเลื่อน · url = ต้องอยู่หน้านี้
        if (st.mark) globalThis.__marks = { ...(globalThis.__marks ?? {}), [st.mark]: await page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }, st.mark) };
        if (st.same) { const now = await page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }, st.same); probes.push(`same ${st.same}: ${now} เดิม ${globalThis.__marks?.[st.same]}`); if (JSON.stringify(now) !== JSON.stringify(globalThis.__marks?.[st.same])) throw new Error(`รายชื่อขยับ ${now}`); }
        if (st.tapFast) { await page.click(`[data-testid="${st.tapFast}"]`); await sleep(st.ms ?? 130); }
        if (st.url) { const p = await page.evaluate(() => location.pathname); probes.push(`url ${p}`); if (p !== st.url) throw new Error(`url=${p}`); }
        if (st.probe) probes.push(`${st.probe}: ` + (await page.evaluate((id) => { const e = document.querySelector(`[data-testid="${id}"]`); return e ? `exists disabled=${e.getAttribute("aria-disabled") ?? e.disabled ?? "none"}` : "absent"; }, st.probe)));
        if (st.still && !(await page.$(`[data-testid="${st.still}"]`))) throw new Error("หายไปแล้ว");
        if (st.waitText) await page.waitForFunction(([id, w]) => document.querySelector(`[data-testid="${id}"]`)?.textContent.includes(w), { timeout: 12000 }, st.waitText);
        if (st.absent) { const l = await page.evaluate((ids) => ids.filter((id) => document.querySelector(`[data-testid="${id}"]`)), st.absent); if (l.length) throw new Error(`ยังอยู่: ${l}`); }
        if (st.apart) { const hit = await page.evaluate(([a, b]) => { const [x, y] = [a, b].map((id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect()); return x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; }, st.apart); if (hit) throw new Error("ทับกัน"); }
        // แผ่นอยู่เหนือทั้งจอ: ม่านเต็มจอ (รวมรางซ้าย+แผง) และเป็นของบนสุดที่มุมทุกมุม
        if (st.overAll) { const ok = await page.evaluate((id) => { const d = document.querySelector(`[data-testid="${id}-dim"]`), r = d.getBoundingClientRect(); return r.x === 0 && r.y === 0 && r.width === innerWidth && r.height === innerHeight && [[5, 5], [innerWidth - 5, 5], [5, innerHeight - 5], [innerWidth - 5, innerHeight - 5]].every(([x, y]) => document.elementFromPoint(x, y) === d); }, st.overAll); if (!ok) throw new Error("ม่านไม่คลุมเต็มจอ"); }
        if (st.value) { const v = await page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`).value, st.value[0]); if (v !== st.value[1]) throw new Error(`value=${v}`); }
        if (st.view) { await page.setViewport({ width: st.view.w, height: st.view.h, deviceScaleFactor: 2 }); await sleep(900); }
        if (st.frames) {
          // ตำแหน่งซ้ายของแผงทุกเฟรม 900 ms หลังแตะ: in = เลื่อนเข้าทางเดียวจากขวา · out = เลื่อนออกแล้วหายจากจอ · still = เปลี่ยนคนโดยไม่เลื่อนซ้ำ
          const [id, want] = st.frames;
          const xs = await page.evaluate(async (id2) => { document.querySelector(`[data-testid="${id2}"]`).click(); const out = [], t0 = performance.now(); while (performance.now() - t0 < 900) { await new Promise(requestAnimationFrame); const p2 = document.querySelector('[data-testid="member.panel"]'); out.push(p2 ? Math.round(p2.getBoundingClientRect().x) : null); } return out; }, id);
          const seen = xs.filter((v) => v !== null), n = new Set(seen).size;
          const mono = seen.every((v, i) => !i || (want === "out" ? v >= seen[i - 1] : v <= seen[i - 1]));
          const good = want === "in" ? n >= 6 && mono && seen[0] > seen.at(-1) + 200 : want === "out" ? n >= 5 && mono && xs.at(-1) === null : n === 1;
          probes.push(`panel ${want}: ${n} ตำแหน่ง ${seen[0]}→${seen.at(-1)}`);
          if (!good) throw new Error(`เลื่อนแผงผิด ${JSON.stringify([...new Set(xs)])}`);
        }
        if (st.tapXY) { await page.mouse.click(...st.tapXY); await sleep(500); }
        if (st.gone) await page.waitForFunction((id) => !document.querySelector(`[data-testid="${id}"]`), { timeout: 15000 }, st.gone);
        if (st.disabled) { const d = await page.evaluate((id) => { const e = document.querySelector(`[data-testid="${id}"]`); return e ? e.getAttribute("aria-disabled") === "true" || !!e.disabled : null; }, st.disabled[0]); probes.push(`${st.disabled[0]}: disabled=${d}`); if (d !== st.disabled[1]) throw new Error(`disabled=${d}`); }
        // ลำดับรหัสกันกดซ้ำของงานเขียน เช่น "ABA" = คำขอที่ 3 ใช้รหัสเดียวกับคำขอแรก
        if (st.keys) { const seen = []; const got = keys.filter(([p2]) => p2.endsWith(st.keys[0])).map(([, k]) => { if (!seen.includes(k)) seen.push(k); return "ABCDEF"[seen.indexOf(k)]; }).join(""); probes.push(`keys ${st.keys[0]}: ${got}`); if (got !== st.keys[1]) throw new Error(`keys=${got}`); }
        // ออกจากระบบ → จอเข้าสู่ระบบ → เข้าใหม่ (หน่วยความจำของแอปยังอยู่ ไม่โหลดหน้าใหม่)
        if (st.relogin) { await page.evaluate(() => window.__qcAuth.signOut()); await page.waitForFunction(() => location.pathname === "/login", { timeout: 15000 }); await sleep(600); curUser = st.relogin; await page.evaluate((u2) => window.__qcAuth.signIn("qc-" + u2), curUser); await page.waitForFunction(() => location.pathname !== "/login", { timeout: 15000 }); await sleep(1200); }
        if (st.shop) { await page.evaluate((id) => window.__qcAuth.switchTenant(id), st.shop); await sleep(500); await page.evaluate(() => window.__qcRouter.replace("/member")); await sleep(1500); }
        if (st.go) { await page.evaluate((u2) => window.__qcRouter.push(u2), st.go); await sleep(1500); }
        if (st.switchUser) { curUser = st.switchUser; await page.evaluate(() => window.__qcRefreshMe()); await sleep(800); }
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(800);
    await page.screenshot({ path: join(spec.tab ? TAB_OUT : OUT, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 700).replace(/\n+/g, " | ");
    await page.close();
    results.push({ name: spec.name, probes, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], calls, texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
  rmSync(UDD, { recursive: true, force: true });
}
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results }, null, 1));
