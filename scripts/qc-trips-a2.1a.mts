// QC — TRIPS A2.1a · พอร์ทัลมือถือของเอเจนซี่ รอบ a (บริการ/VM/สิทธิ์ · ระดับเต็ม): ตัวห่อผูกร้านใน URL · 3 ตัวเลข · ที่ว่าง+ราคาของฉัน · จองแทนลูกค้า · สรุปหน้าแรก · ผลลิงก์ของฉัน
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A2.1.md §1–§9 + "มติผู้คุม รอบ 1" (D1–D6 · m1–m12 ของ reviews/A2.1-brief-review.md · มติชนะเนื้อใบ)
//   ไม่รวม: จอ/route ของรอบ b · ล็อกอิน/คุกกี้ (A1.2b) · การจอง/รายชื่อ/วอเชอร์ (A2.2) · NET/MARKUP/ราคาขายขั้นต่ำ (A1.5x ตาม D1 — ข้อนี้ตรวจแค่ "ปิดที่ตัวห่อ")
// กลุ่ม: PC ตัวควบคุม · O ของเดิมไม่เปลี่ยน · F โครง/ส่งออก · G ประตู/แยกร้าน/บทบาท · P 3 ตัวเลข/ราคา/VM · B จองแทนลูกค้า · S สรุปหน้าแรก · L ผลลิงก์ของฉัน · R rate limit · Q ภาระ/แบ่งหน้า
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" · ข้อที่ใบไม่ระบุรูป = [ชั่วคราว] · ข้อขอบเขต/ชุดเพื่อนบ้าน = ข้อมูล (TRIPS-PROCESS-LEAN §2)
// 🔴 ร้านชั่วคราว slug `trips-a21a-*` · ตัวตน/ผู้ใช้เอเจนซี่ `a21aqc*` · ถัง rate · trigger ควบคุม — ลบใน finally (และกวาดค้างตอนเริ่ม)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.1a.mts
//
// ═══════════════ สัญญาชื่อ (ผู้สร้างต้องทำตาม · ใบกำหนดชื่อ = ตามใบ · ที่ใบไม่กำหนด = ข้อสอบตั้ง [ชั่วคราว]) ═══════════════
// ตัวห่อ (platform/agent-auth.ts · ส่งออก): ทุกตัว fn(token: string, input: { shopSlug: string; … }, meta?: { now?: Date }) → { ok: true; … } | AgencyFail { ok:false; code; message; reason? }
//   ประตูไม่ผ่านทุกแบบ (token เสีย/หมดอายุ · ร้านไม่มี · ไม่ใช่สมาชิก · บัญชี SUSPENDED/CLOSED/PENDING · สมาชิกปิด) ⇒ ผลเดียวกันทุกไบต์ = { ok:false, code:"NOT_FOUND", message } (§3 · G1)
//   portalHome          { shopSlug, period?: "MONTH" | "YEAR" (ไม่ส่ง = MONTH) }
//                         → { ok, sales: { bookings, pax, saleSatang }, commission: { nettedSatang, linkSatang, travelledSatang }, money: { creditLeftSatang, … }, todo: [{ holdId, requestId?, … }] | null, upcoming: [{ code, travelDate, pax, status }] | null }
//                         SALES: money ไม่มีช่อง outstandingSatang/balanceSatang/dueDate (m12) · ACCOUNTING: todo/upcoming = null|[] (ตาราง §3)
//                         OWNER/ADMIN/ACCOUNTING + CREDIT: money.statementComplete: boolean | null (m4 · false = ใบเปิดเกินที่อ่าน ยอดอาจไม่ครบ) · money.dueDate = วันครบกำหนดตามเขตเวลาหน่วยอ้างอิง (m3) · SALES ไม่มี statementComplete [มติรอบ 3]
//   portalCatalog       { shopSlug, cursor?: string } → { ok, items: [{ productId, … }], nextCursor: string | null } (หน้าละ ≤ 20 · TOUR สกุล THB ACTIVE ในหน่วยที่บัญชีรับ)
//   portalAvailability  { shopSlug, productId, from, to, date } → { ok, items: [{ slotId, localDate, agentLeft, allotLeft, releaseAt, requestFirst, saleBlock, perAdult: Numbers | null }] } (perAdult เฉพาะ localDate = date)
//   portalQuote         { shopSlug, departureId, pax: [{ paxTypeId, qty }] } → { ok, numbers: Numbers, expectedRemitSatang, bookable: boolean, blockReason: string | null, canSell: boolean } — ไม่ถือ/ไม่เขียนฐาน (D4) · canSell = บทบาทถือ/จองได้ (ACCOUNTING false · m7)
//   portalHold          { shopSlug, departureId, qty, formKey } → { ok, holdId, status: "HELD" | "REQUESTED", expiresAt, requestId? }
//   portalBook          { shopSlug, departureId, pax, booker: { name, phone?, email? }, agentRef?, expectedRemitSatang, formKey }
//                         → { ok, status: "CONFIRMED" | "HOLD" | "REQUESTED", holdId, bookingId?, code?, remitSatang?, creditLeftSatang?, warning?, duplicated }
//                         ยืนยันล้มหลังถือสำเร็จ ⇒ AgencyFail + holdId (hold คงอยู่ · OQ-A21-3 · D4)
//   portalConfirm       { shopSlug, holdId, pax, booker, agentRef?, expectedRemitSatang, formKey } → ผลชนิดเดียวกับ confirmAgentBooking
//   portalRelease       { shopSlug, holdId } · portalCancelRequest { shopSlug, requestId } [ชื่อ portalCancelRequest = ข้อสอบตั้ง: D2 ครอบ cancelAgentRequest]
//   portalLinkResults   { shopSlug, from, to, linkId? } → { ok, links: LinkResultLink ไม่มี agentAccountId, rows: LinkResultRow } — ไม่มีช่อง linkIds (D6)
//   formKey = /^[A-Za-z0-9_-]{22}$/ · คีย์ถือ = `pbh_<formKey>` · คีย์ยืนยัน = `pbc_<formKey>` (m1 · D4) · ช่องทาง = AGENT_PORTAL เสมอ (G3)
// Numbers (VM · agency/portal-core.ts `threeNumbersOf(quote: PricedQuote, money: MyMoneyResult | null)` บริสุทธิ์):
//   { collectFromCustomerSatang, remitToShopSatang, agentEarnsSatang, commissionSatang, commissionVatSatang, whtSatang, passThroughSatang, creditLeftSatang, creditLeftAfterSatang, … }
//   PAY_NOW ⇒ creditLeftSatang = creditLeftAfterSatang = null · NET/MARKUP/มีขั้นต่ำ ⇒ collectFromCustomerSatang = null + bookable false + blockReason "NET_NOT_YET" (D1 · m4)
//   agentEarnsSatang / commissionSatang: number | null · ช่องเงินหลักของใบเสนอไม่ใช่จำนวนเต็ม ⇒ ช่องนั้น null + bookable false + blockReason "PRICE_INVALID" (m5) · warnings ไม่มี W05/W22 [มติรอบ 3]
// ข้อห้ามคีย์ใน VM/ผลตัวห่อทุกชั้น (P3 · D3 · D6): priceTrace refId rateSource publicLeft priceSource policySnapshot cost costSatang tenantId identityId agentUserId agentAccountId · คำเตือน W22
// ฟังก์ชันฝั่งเอเจนซี่ (agency/agent-side.ts · D2): agentAvailabilityInScope placeAgentHoldInScope releaseAgentHoldInScope cancelAgentRequestInScope listMyHoldsInScope confirmAgentBookingInScope myMoneyInScope
// ตัวอ่าน: trips/agency-portal-read.ts `agentSalesOf` (+ ส่งออก facade trips) · agency/agent-money-statement.ts `myOpenStatementDue` · agency/agent-portal.ts
// รหัสผิดพลาด: NOT_FOUND · FORBIDDEN (ACCOUNTING · SHOP_COLLECTS ตามทางเดิม) · VALIDATION (NET_NOT_YET · รูป formKey/อินพุต) · CREDIT_LIMIT · AGENT_SUSPENDED · PRICE_CHANGED · IDEMPOTENCY_CONFLICT · RATE_LIMITED (retryAfterSec) · BUSY
// ถัง rate อ่าน (m2) [ชั่วคราว]: บัญชี `agency:portal:read:<tenantId>:<agentAccountId>` 2,000/ชม. · สมาชิก `agency:portal:read:<tenantId>:<agentAccountId>:<memberId>` 600/ชม.
// ถังเขียน (มติรอบ 3 ข้อ 1): สมาชิก `agency:portal:write:<tenantId>:<agentAccountId>:<memberId>` 200/ชม. แล้วบัญชี `agency:portal:write:<tenantId>:<agentAccountId>` 600/ชม. · หลังตรวจบทบาท ก่อนแตะ id/คิดราคา · ถังแกนเดิม agency:hold/agency:confirm ยังนับ
//   portalBook ลองซ้ำคำขอเดิมทุกช่องหลังสำเร็จ ⇒ ผลเดิม (duplicated) แม้ราคา/บัตร/หน่วย/รอบเปลี่ยน · ทางผลเดิมหลังระงับเฉพาะ SUSPENDED/CLOSED (m10) [มติรอบ 3]
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { scopeInfo } from "./trips-scope-info.mjs";
import { AGENCY_BALANCE_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { PRODUCT_RACHA } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a2.1a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness (แบบ qc-trips-a1.5a3b) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
let INV_TIDS: string[] = [];
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (/\[ชั่วคราว/.test(name)) PROVISIONAL.push(id);
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  try {
    await fn();
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a21aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a21a-";
const EMAIL_PREFIX = "trips-a21a-";
const IDN_MARK = "a21aqc";
const CTL_PREFIX = "_qc_a21a_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA21a${p}${hex(6)}`;
/** คีย์ฟอร์มรูปสัญญา (22 ตัว [A-Za-z0-9_-]) — ข้อสอบสร้างเอง (รอบ b เซิร์ฟเวอร์สร้างตอนเปิดฟอร์ม) */
const formKey = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);

// ═══════════════ สเปก ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const AUTH_FILE = "src/lib/platform/agent-auth.ts", SIDE_FILE = AM + "agent-side.ts", CORE_FILE = AM + "portal-core.ts", PORTAL_FILE = AM + "agent-portal.ts", READ_FILE = TM + "agency-portal-read.ts", STMT_FILE = AM + "agent-money-statement.ts";
const PORTAL_FNS = ["portalHome", "portalCatalog", "portalAvailability", "portalQuote", "portalHold", "portalBook", "portalConfirm", "portalRelease", "portalCancelRequest", "portalLinkResults"] as const;
type PortalFn = (typeof PORTAL_FNS)[number];
const OLD7 = ["agentAvailability", "placeAgentHold", "releaseAgentHold", "cancelAgentRequest", "listMyHolds", "confirmAgentBooking", "myMoney"] as const;
const INSCOPE7 = OLD7.map((n) => `${n}InScope`);
const FORBIDDEN_KEYS = ["priceTrace", "refId", "rateSource", "publicLeft", "priceSource", "policySnapshot", "cost", "costSatang", "tenantId", "identityId", "agentUserId", "agentAccountId"];
const NUMKEYS = ["collectFromCustomerSatang", "remitToShopSatang", "agentEarnsSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "passThroughSatang"] as const;
/** §8 ห้ามแตะ (ข้อมูลสำหรับผู้คุม · ไม่ใช่ด่าน) */
const FORBIDDEN_FILES = ["src/proxy.ts",
  ...["pricing", "pricing-core", "booking", "booking-core", "agency-booking", "agency-cancel", "agent-ledger", "agent-ledger-core", "agent-statement", "agent-statement-core", "capacity", "capacity-core", "capacity-service", "quota", "money", "money-core", "money-math", "money-actions", "refund", "snapshot", "state"].map((f) => `${TM}${f}.ts`),
  ...["rates", "rates-core", "links", "links-core", "accounts", "accounts-core", "entry", "tokens", "allotment", "allotment-core", "requests"].map((f) => `${AM}${f}.ts`),
  "prisma", "src/lib/core/permissions.ts"];
const NEIGHBOR_SUITES = ["qc-trips-a1.2", "qc-trips-a1.4a2", "qc-trips-a1.5a3", "qc-trips-a1.5a3b", "qc-trips-a1.8a"];

// ═══════════════ เลขคิดมือ (สตางค์ · ห้ามคำนวณจากโค้ดของระบบ) ═══════════════
// ฟิกซ์เจอร์ = PTD (trips-fixture.mts AGENCY_PTD · AGENCY_CASE_2ADULTS): ราชา ผู้ใหญ่ 350,000 + ค่าอุทยาน 60,000/คน (เก็บแทน · ไม่คิดคอมฯ) ·
//   ระดับ B คอมฯ 15% ของยอดที่นั่ง · เอเจนซี่นิติบุคคลไม่จด VAT ⇒ VAT คอมฯ 0 · หัก ณ ที่จ่าย 3% ของคอมฯ แบบ gross-up (บวกกลับในยอดส่งร้าน) · CREDIT วงเงิน 15,000,000
const ADULT = PRODUCT_RACHA.adultSatang, PARK = PRODUCT_RACHA.parkAdultSatang;
type Hand = { collect: number | null; C: number; W: number; R: number; earn: number; pt: number; left: number | null; after: number | null };
const HAND: Record<string, Hand> = {
  // ก PCT 15% · 2 ผู้ใหญ่: เก็บ 2×350,000 + 2×60,000 = 820,000 · C = 15% × 700,000 = 105,000 · W = 3% × 105,000 = 3,150 · R = 820,000 − 105,000 + 3,150 = 718,150
  //   วงเงิน: 15,000,000 − 8,630,000 = 6,370,000 · หลังจอง 6,370,000 − 718,150 = 5,651,850
  KA: { collect: 820_000, C: 105_000, W: 3_150, R: 718_150, earn: 105_000, pt: 120_000, left: 6_370_000, after: 5_651_850 },
  // ข ราคาต่อหัว 1 ผู้ใหญ่: 350,000 + 60,000 = 410,000 · C = 52,500 · W = 1,575 · R = 410,000 − 52,500 + 1,575 = 359,075 (ใบ §7 + ตารางผู้ตรวจเขียน 358,075 = บวกผิด) · หลังจอง 6,370,000 − 359,075 = 6,010,925
  KA1: { collect: 410_000, C: 52_500, W: 1_575, R: 359_075, earn: 52_500, pt: 60_000, left: 6_370_000, after: 6_010_925 },
  // ค FIXED 50,000/ที่นั่ง · 2 ผู้ใหญ่: C = 100,000 · W = 3,000 · R = 820,000 − 100,000 + 3,000 = 723,000 · หลังจอง 6,370,000 − 723,000 = 5,647,000
  KF: { collect: 820_000, C: 100_000, W: 3_000, R: 723_000, earn: 100_000, pt: 120_000, left: 6_370_000, after: 5_647_000 },
  // จ BLOCK_NEW ใช้ไป 14,500,000: เหลือ 500,000 · หลังจอง 500,000 − 718,150 = −218,150 (< 0 ⇒ CREDIT_LIMIT)
  KE: { collect: 820_000, C: 105_000, W: 3_150, R: 718_150, earn: 105_000, pt: 120_000, left: 500_000, after: -218_150 },
  // จ′ WARN_ONLY ตัวเลขเดียวกับ จ (สำเร็จ + คำเตือน CREDIT_LIMIT_EXCEEDED)
  KW: { collect: 820_000, C: 105_000, W: 3_150, R: 718_150, earn: 105_000, pt: 120_000, left: 500_000, after: -218_150 },
  // ฉ PAY_NOW: ตัวเลขเดียวกับ ก · ไม่มีวงเงิน
  KP: { collect: 820_000, C: 105_000, W: 3_150, R: 718_150, earn: 105_000, pt: 120_000, left: null, after: null },
  // ราคาเฉพาะรอบ 385,000/ผู้ใหญ่ (m7 · quote = snapshot นอกราคาปกติ): เก็บ 2×385,000 + 120,000 = 890,000 · C = 15% × 770,000 = 115,500 · W = 3,465 · R = 890,000 − 115,500 + 3,465 = 777,965
  DEP: { collect: 890_000, C: 115_500, W: 3_465, R: 777_965, earn: 115_500, pt: 120_000, left: null, after: null },
};
// ราคาเปลี่ยน (B4): ผู้ใหญ่ 360,000 ⇒ R = 2×360,000 + 120,000 − 108,000 + 3,240 = 735,240 ≠ 718,150
const R_PRICE_CHANGED = 735_240;
// NET 300,000/ผู้ใหญ่ (ตัวควบคุมเท่านั้น · D1): C 0 · W 0 · ส่งร้าน = 2×300,000 + 120,000 = 720,000
const R_NET = 720_000;
// ชุดแถวสมุดของ ก (A1.5 §4.4): CHARGE 700,000 · CHARGE_PASS_THROUGH 120,000 · COMMISSION_NETTED −105,000 · WHT_GROSSUP 3,150 ⇒ Σ 718,150
const CHARGE_KA: [string, number][] = [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]];
const CHARGE_KF: [string, number][] = [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -100_000], ["WHT_GROSSUP", 3_000]];
// สรุปหน้าแรก (S1 · บัญชี KH CREDIT 15,000,000 ยอดยกมา 0) — การจองเอเจนซี่เก็บ 5 ใบ + ลิงก์ 1 ใบ:
//   h1 OWNER 2 ผู้ใหญ่ → TRAVELLED · h2 SALES 1 ผู้ใหญ่ CONFIRMED · h3 OWNER 2 → CANCELLED (คอมฯ VOID) · h4 OWNER 2 รอบ "วันนี้+3" CONFIRMED · h5 ADMIN 2 → NO_SHOW
//   L ลิงก์ของ KH (ไม่มี salesUserId) 2 ผู้ใหญ่ หน้าจองสาธารณะ จ่ายครบ 820,000 · รอบ 2027-03-10
//   OWNER/ACCOUNTING เดือนนี้: การจอง h1 h2 h4 h5 + L = 5 · คน 2+1+2+2+2 = 9 · ยอดขาย 4×… = 820,000×3 + 410,000 + 820,000(L) = 3,690,000
//     คอมฯ หักแล้ว (settleMode NETTED · status ไม่ VOID) = 105,000×3 + 52,500 = 367,500 · ลิงก์ = 105,000 · เดินทางแล้ว (TRAVELLED/NO_SHOW) = 105,000 + 105,000 = 210,000
//   SALES (h2 เท่านั้น): 1 · 1 · 410,000 · 52,500 · 0 · 0
//   วงเงินเหลือ: ยอดส่งร้านรวม 718,150×4 (h1 h3 h4 h5 · ยกเลิกด้วยสถานะไม่คืนสมุด) + 359,075 = 3,231,675 ⇒ 15,000,000 − 3,231,675 = 11,768,325
const HOME_OWNER = { bookings: 5, pax: 9, saleSatang: 3_690_000, nettedSatang: 367_500, linkSatang: 105_000, travelledSatang: 210_000, creditLeftSatang: 11_768_325 };
const HOME_SALES = { bookings: 1, pax: 1, saleSatang: 410_000, nettedSatang: 52_500, linkSatang: 0, travelledSatang: 0 };
const LIMIT = 15_000_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ymdBkk = (ms: number) => new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
const DEP_DATE = "2027-03-10";

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
// พูลของแอปที่ข้อสอบวัดคิวรีได้ (แบบ qc-trips-a1.5a3 · ไม่แตะ src/ ไม่แตะ .env)
const QLOG: string[] = [];
let QLOGGING = false, APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push(typeof x === "string" ? x : String(R(x).text ?? "")); } return orig(...a); };
});
appPool.on("error", () => undefined);
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    if (adapter.externalPool !== appPool) { APP_POOL_ERR = "adapter ไม่รับพูลของข้อสอบ"; return; }
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%' AND key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]); } catch { /* */ }
  try {
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); await c.query("COMMIT"); }
    catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); } finally { c.release(); }
  } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
const codeIds: string[] = []; const loginTargets: string[] = [];
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try {
    const au = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
    if (au.length) for (const t of ["AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE $1`, [`${EMAIL_PREFIX}%`]);
    await pool.query(`DELETE FROM "AgentLoginCode" WHERE id = ANY($1::text[]) OR target = ANY($2::text[])`, [codeIds, loginTargets]);
    if (au.length) await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
async function dropControls() {
  for (const r of await q<{ t: string; tb: string }>(`SELECT t.tgname AS t, c.relname AS tb FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE t.tgname LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP TRIGGER IF EXISTS "${r.t}" ON "${r.tb}"`);
  for (const r of await q<{ f: string }>(`SELECT proname AS f FROM pg_proc WHERE proname LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP FUNCTION IF EXISTS "${r.f}"()`);
  for (const r of await q<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP TABLE IF EXISTS "${r.t}"`);
}
const tenantIds: string[] = [];
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};
// ═══════════════ ค่าคงที่ (สมุด L1–L3 + ที่นั่ง I1/I3/I4) ═══════════════
async function invViol(tids: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const r of (await pool.query(AGENCY_BALANCE_DRIFT_SQL, [tids])).rows as Rec[]) out.push(`${String(r.rule)} ${String(r.agentAccountId)} b${String(r.balanceSatang)} Σ${String(r.ledgerSatang)}`);
  for (const r of await q<{ v: string }>(`
    WITH dep AS (SELECT * FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])), ho AS (SELECT * FROM "TripHold" WHERE "tenantId" = ANY($1::text[]))
    SELECT 'I1 '||d.id AS v FROM dep d WHERE d.sold < 0 OR d.held < 0 OR d.reserved < 0 OR d.sold + d.held + d.reserved > d.capacity
    UNION ALL SELECT 'I3 '||d.id||' h'||d.held||' Σ'||COALESCE(x.s,0) FROM dep d LEFT JOIN (SELECT "departureId", sum("qtyPublic" + "qtyAllot")::int AS s FROM ho WHERE status = 'ACTIVE' GROUP BY 1) x ON x."departureId" = d.id WHERE d.held <> COALESCE(x.s,0)
    LIMIT 200`, [tids])) out.push(r.v);
  return out;
}
invGuard = invViol;

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropControls();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  await presetAppPrisma();
  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const AGS = await tryImport("@/lib/modules/agency/agent-side");
  const AU = await tryImport("@/lib/platform/agent-auth");
  const SETI = await tryImport("@/lib/core/settings");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const LKM = await tryImport("@/lib/modules/agency/links");
  const ALM = await tryImport("@/lib/modules/trips/agency-link");
  const RLI = await tryImport("@/lib/core/rate-limit-db");
  const fnOf = (m: { mod: Rec | null; err: string }, n: string, where: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${where} ไม่มี ${n}${m.err ? ` (${m.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const T = (n: string) => fnOf(TRI, n, "facade trips");
  const AG = (n: string) => fnOf(AGI, n, "facade agency");
  const AS = (n: string) => fnOf(AGS, n, "agency/agent-side");
  const AUo = (n: string) => fnOf(AU, n, "platform/agent-auth");
  const S = (n: string) => fnOf(SETI, n, "settings");
  /** ตัวห่อของใบ (ยังไม่มี ⇒ ยังไม่สร้าง) */
  const PF = (n: PortalFn): AnyFn => { const f = AU.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: platform/agent-auth ไม่ส่งออก ${n}${AU.err ? ` (${AU.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const needP = (...ns: PortalFn[]) => { for (const n of ns) PF(n); };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; } catch (e) { const x = R(e); return /Abort$/.test(String(x.name ?? "")) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => r.reason ?? R(r.details).reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) ok(String(reasonOf(r)) === reason, `${what}: reason ต้อง ${reason} ได้ ${fmt(reasonOf(r))}`);
  };
  const deepKeys = (v: unknown, out: string[] = []): string[] => { if (Array.isArray(v)) v.forEach((x) => deepKeys(x, out)); else { const o = asRec(v); if (o) for (const [k0, x] of Object.entries(o)) { out.push(k0); deepKeys(x, out); } } return out; };
  const deepStrings = (v: unknown, out: string[] = []): string[] => { if (typeof v === "string") out.push(v); else if (Array.isArray(v)) v.forEach((x) => deepStrings(x, out)); else { const o = asRec(v); if (o) for (const x of Object.values(o)) deepStrings(x, out); } return out; };
  /** สแกนคีย์ต้องห้าม (ทุกชั้น) + คำเตือน W22 */
  const forbiddenIn = (v: unknown): string[] => [...new Set(deepKeys(v).filter((k0) => FORBIDDEN_KEYS.includes(k0)))].concat(deepStrings(v).some((s) => /^W22\b/.test(s)) ? ["W22"] : []);
  const PII = /Jonas|Weber|jonas@|812345678|\+66812/;
  /** ผลทุกครั้งที่เรียกตัวห่อ (P3 · B10 สแกนรวม) */
  const OUT: { fn: PortalFn; r: Rec }[] = [];

  // ═══════════════ PC-1 / PC-2 (ไม่ใช้ฟิกซ์เจอร์) ═══════════════
  section("PC", "ตัวควบคุมของเครื่องมือข้อสอบ (เขียวก่อนมีงาน)");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, n int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  await st("PC-1", "[db] ฐานต่อได้ · ตารางที่ข้อสอบใช้มีครบ (เอเจนซี่ · session · การจอง · hold · คำขอ · สมุด · คอมฯ · ลิงก์ · ถัง rate) · ตารางควบคุมสร้างได้ · พูลแอปของข้อสอบใช้ได้", async () => {
    for (const t of ["AgentIdentity", "AgentUser", "AgentLogin", "AgentSession", "AgentLoginCode", "AgentAccount", "AgentAccountMember", "AgentRateCard", "AgentRate", "AgentRequest", "AgentLedgerEntry", "AgentBalance", "AgentCommission", "AgentLink", "TripBooking", "TripHold", "TripDeparture", "ChatRateBucket"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(!ctlErr, ctlErr); ok(!APP_POOL_ERR, `พูลแอป: ${APP_POOL_ERR}`);
  });
  await st("PC-2", "[pure] เลขคิดมือ §7 ของข้อสอบ: ก 820,000−105,000+3,150 = 718,150 · เหลือ 5,651,850 · ข 359,075 · ค 723,000 / 5,647,000 · จ −218,150 · รอบเฉพาะ 777,965 · ราคาเปลี่ยน 735,240 · NET 720,000 · สรุป S1 (3,690,000 · 367,500 · 210,000 · 11,768,325)", () => {
    for (const [k0, h] of Object.entries(HAND)) { eq(h.R, (h.collect ?? 0) - h.C + h.W, `R ${k0}`); if (h.left !== null) eq(h.after, h.left - h.R, `หลังจอง ${k0}`); }
    eq([2 * ADULT + 2 * PARK, ADULT + PARK, 0.15 * 700_000, 0.03 * 105_000], [820_000, 410_000, 105_000, 3_150], "ฐานราชา");
    eq([2 * 360_000 + 2 * PARK - 108_000 + 3_240, 2 * 300_000 + 2 * PARK], [R_PRICE_CHANGED, R_NET], "ราคาเปลี่ยน/NET");
    eq([CHARGE_KA.reduce((a, [, v]) => a + v, 0), CHARGE_KF.reduce((a, [, v]) => a + v, 0)], [718_150, 723_000], "ชุดสมุด");
    eq([3 * 820_000 + 410_000 + 820_000, 3 * 105_000 + 52_500, 2 * 105_000, LIMIT - (4 * 718_150 + 359_075)], [HOME_OWNER.saleSatang, HOME_OWNER.nettedSatang, HOME_OWNER.travelledSatang, HOME_OWNER.creditLeftSatang], "S1");
  });

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ua2"), uB = rid("ub");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`, SNONE = `${SLUG}${STAMP}-none`;
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB };
  const USR: Record<string, string> = {}; const TIER: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  type AgUser = { userId: string; memberId: string; email: string; token: string };
  type Ag = { k: string; acc: string; idn: string; tenant: string; u: Record<string, AgUser> };
  const AGY: Record<string, Ag> = {};
  const ELIGIBLE_A: string[] = []; // สินค้าที่แค็ตตาล็อกของบัญชีหน่วย uA ต้องเห็น (TOUR · THB · ACTIVE · หน่วย uA)
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k0: string, role: string) => {
    const u = rid(`u${k0}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k0}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k0}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k0] = u; return u;
  };
  const mkProd = async (k0: string, tenantId: string, unitId: string, o: { currency?: string; type?: string; status?: string; price?: boolean } = {}) => {
    const id = rid(`p${k0}`), opt = rid(`o${k0}`), currency = o.currency ?? "THB";
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a21aqc-${k0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: o.type ?? "TOUR", sourceKind: "OWN", status: o.status ?? "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${k0}`, en: `Test ${k0}` }), body: "{}", currency, deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    if (o.price !== false) {
      await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency, commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: PRODUCT_RACHA.parkChildSatang }), active: true, sortOrder: 0, updatedAt: new Date() });
      for (const [code, amt] of [["ADULT", ADULT], ["CHILD", PRODUCT_RACHA.childSatang], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency, amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    }
    PRD[k0] = { id, opt, unit: unitId, tenant: tenantId, pt }; return PRD[k0];
  };
  const setV = async (tenant: string, changes: Rec[]) => {
    for (let i = 0; i < changes.length; i += 15) { const r = R(await S("setSettings")(actorOf("OWNER", tenant === tA ? USR.oa : USR.ob), { tenantId: tenant }, changes.slice(i, i + 15), { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); }
  };
  const agentSet = (acc: string, k0: string, value: unknown): Rec => ({ key: k0, scope: "AGENT", scopeId: acc, value });
  const credit = (acc: string, lim: number, action = "BLOCK_NEW") => [agentSet(acc, "agency.money.paymentMethod", "CREDIT"), agentSet(acc, "agency.money.creditLimit", lim), agentSet(acc, "agency.money.overLimitAction", action)];
  const mkCard = async (acc: string, prod: string, rate: Rec, tenant = tA) => {
    const card = await insertRow("AgentRateCard", { id: rid("card"), tenantId: tenant, ownerKind: "AGENT", tierId: null, agentAccountId: acc, name: `qc ${hex(2)}`, status: "ACTIVE", validFrom: "2026-01-01", validTo: null, version: 1, priority: 0, updatedAt: new Date() });
    await insertRow("AgentRate", { id: rid("rate"), tenantId: tenant, rateCardId: card, productKind: "TRIP", productId: PRD[prod].id, optionId: null, paxTypeId: null, cabinTypeId: null, currency: "THB", priority: 0, active: true, updatedAt: new Date(), ...rate });
  };
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  /** บัญชีเอเจนซี่ 1 บัญชี = ตัวตนของตัวเอง (agentScope เลือกบัญชีของตัวตนต่อร้าน) · idn = ใช้ตัวตนเดิมของอีกร้าน (ผู้ใช้คนเดียวกันสองร้าน) */
  const mkAgency = async (k0: string, tenant: string, o: { status?: string; unitIds?: string[]; balance?: number; idn?: string } = {}): Promise<Ag> => {
    const status = o.status ?? "ACTIVE"; let idn = o.idn ?? "";
    if (!idn) { idn = rid(`i${k0}`); await insertRow("AgentIdentity", { id: idn, displayName: `${IDN_MARK} ${k0} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const acc = rid(`acc${k0}`);
    await insertRow("AgentAccount", { id: acc, tenantId: tenant, identityId: idn, kind: "AGENT", code: `Q${k0}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: o.unitIds ?? [tenant === tA ? uA : uB], legalName: `${IDN_MARK} บจก. ${k0}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: acc, tenantId: tenant, updatedAt: new Date() });
    if (o.balance) {
      await insertRow("AgentLedgerEntry", { tenantId: tenant, agentAccountId: acc, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: o.balance, approvalId: "apfx", reasonCode: "OTHER", reason: "ยอดยกมา (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [acc, o.balance]);
    }
    AGY[k0] = { k: k0, acc, idn, tenant, u: {} }; return AGY[k0];
  };
  /** ผู้ใช้เอเจนซี่ + สมาชิก + วิธีล็อกอินอีเมล (token ออกภายหลังด้วย verifyAgentLoginCode จริง) */
  const mkAgUser = async (k0: string, tag: string, role: string, o: { active?: boolean } = {}) => {
    const a = AGY[k0]; const userId = rid("agu"); const email = `${EMAIL_PREFIX}${k0}-${tag}-${STAMP}@example.test`.toLowerCase();
    await insertRow("AgentUser", { id: userId, identityId: a.idn, displayName: `${IDN_MARK} ${k0} ${tag}`, role, status: "ACTIVE", updatedAt: new Date() });
    await insertRow("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    const memberId = rid("mem");
    await insertRow("AgentAccountMember", { id: memberId, tenantId: a.tenant, agentAccountId: a.acc, agentUserId: userId, role, active: o.active ?? true, addedByAgentUserId: userId, updatedAt: new Date() });
    a.u[tag] = { userId, memberId, email, token: "" }; return a.u[tag];
  };
  /** สมาชิกภาพเพิ่มของผู้ใช้เดิมในบัญชีอีกร้าน (ตัวตนเดียวกัน) */
  const addMember = async (k0: string, user: AgUser, role: string) => { const a = AGY[k0]; const memberId = rid("mem"); await insertRow("AgentAccountMember", { id: memberId, tenantId: a.tenant, agentAccountId: a.acc, agentUserId: user.userId, role, active: true, addedByAgentUserId: user.userId, updatedAt: new Date() }); a.u.own = { ...user, memberId }; };
  // ── ล็อกอินจริง (requestAgentLoginCode → verifyAgentLoginCode · จดหมายจับในหน่วยความจำ · ตัวจำกัดเปิด) ──
  const mails: { to: string; code: string }[] = [];
  const AUTH_DEPS: Rec = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const rip = () => `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;
  const loginMeta = (): Rec => ({ clientKey: `qc-${hex(6)}`, ip: rip(), userAgent: "qca21a-oracle", deps: AUTH_DEPS });
  const loginAs = async (u: AgUser): Promise<string> => {
    try { const h = AGS.mod?.agentAuthHash; if (typeof h === "function") loginTargets.push(String((h as AnyFn)("login-target", u.email))); } catch { /* ไม่มีกุญแจ */ }
    const r1 = R(await AUo("requestAgentLoginCode")({ email: u.email }, loginMeta())); ok(r1.ok === true, `ขอรหัส ${u.email}: ${fmt(r1)}`); codeIds.push(String(r1.codeId));
    const code = [...mails].reverse().find((m) => m.to === u.email)?.code; ok(code, `ไม่มีรหัสในจดหมาย ${u.email}`);
    const r2 = R(await AUo("verifyAgentLoginCode")({ email: u.email, codeId: r1.codeId, code }, loginMeta())); ok(r2.ok === true && typeof r2.token === "string", `ยืนยันรหัส ${u.email}: ${fmt(r2)}`);
    u.token = String(r2.token); return u.token;
  };
  const tok = (k0: string, tag = "own"): string => { const u = AGY[k0]?.u[tag]; ok(u?.token, `ไม่มี token ${k0}:${tag} (${setupErr || "ยังไม่ตั้ง"})`); return u.token; };
  const actor = (k0: string, tag = "own"): Rec => { const u = AGY[k0]?.u[tag]; ok(u, `ไม่มีผู้ใช้ ${k0}:${tag}`); return { agentUserId: u.userId }; };
  // ── รอบ · hold ดิบ ──
  const mkDep = async (prod: string, o: { date?: string; capacity?: number; status?: string } = {}): Promise<string> => {
    const p = PRD[prod]; const date = o.date ?? DEP_DATE; const startsAt = new Date(BKK(date, "08:00").getTime() + (seq++ % 500) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: o.status ?? "OPEN", capacity: o.capacity ?? 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const fxHold = async (depId: string, acc: string, qp: number): Promise<string> => {
    const d = await depRow(depId); const id = rid("h");
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: qp, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + 3 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [depId, qp]);
    return id;
  };
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const holdRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const countOf = async (sql: string, p: unknown[]) => num((await q<{ n: number }>(sql, p))[0]?.n ?? -1);
  const bookingsOf = (acc: string) => countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [acc]);
  const activeHoldsOf = (acc: string) => countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE'`, [acc]);
  const ledgerOf = async (bookingId: string) => (await q<Rec>(`SELECT kind, "amountSatang" FROM "AgentLedgerEntry" WHERE "bookingId" = $1 ORDER BY kind`, [bookingId])).map((r) => [String(r.kind), num(r.amountSatang)] as [string, number]);
  const sortSet = (xs: [string, number][]) => [...xs].sort((a, b) => a[0].localeCompare(b[0]));
  const adultPax = (prod: string, qty: number) => [{ paxTypeId: PRD[prod].pt.ADULT, qty }];
  const BOOKER = { name: "Jonas Weber", phone: "+66812345678", email: "jonas@example.invalid" };
  const agentCtx = (acc: string, unit = uA, tenant = tA): Rec => ({ tenantId: tenant, unitId: unit, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_a21a" }, now: new Date(), locale: "th" });
  const staffCtx = (u = "oa"): Rec => ({ tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: new Date(), locale: "th" });
  const shopCtx = (u = "oa", tenant = tA) => ({ tenantId: tenant, actorUserId: USR[u] });
  const lineOf = (prod: string, dep: string, qty: number): Rec => ({ productKind: "TRIP", unitId: PRD[prod].unit, productId: PRD[prod].id, slotId: dep, optionId: PRD[prod].opt, pax: adultPax(prod, qty), extras: [] });
  /** ทางเดิม (ไม่มี scope): ยืนยัน hold ดิบด้วยผู้ใช้เอเจนซี่ */
  const oldConfirm = (k0: string, tag: string, hold: string, prod: string, qty: number, remit: number) =>
    call(AS("confirmAgentBooking"), actor(k0, tag), { holdId: hold, pax: adultPax(prod, qty), booker: BOOKER, agentRef: "PTD-2291", expectedRemitSatang: remit, idempotencyKey: key("cf") }, { now: new Date() });
  const oldBook = async (k0: string, tag: string, dep: string, prod: string, qty: number, remit: number): Promise<string> => {
    const h = await fxHold(dep, AGY[k0].acc, qty); const r = await oldConfirm(k0, tag, h, prod, qty, remit);
    ok(r.ok === true && typeof r.bookingId === "string", `ยืนยันทางเดิม ${k0}:${tag}: ${fmt(r)}`); return String(r.bookingId);
  };
  // ── ตัวห่อ ──
  const pcall = async (fn: PortalFn, token: string, input: Rec, slug = SA): Promise<Rec> => { const r = await call(PF(fn), token, { shopSlug: slug, ...input }); OUT.push({ fn, r }); return r; };
  const pin = (fn: PortalFn, k0: string, input: Rec, tag = "own", slug = SA) => pcall(fn, tok(k0, tag), input, slug);
  const nums = (r: Rec): Rec => R(r.numbers);
  const handOf = (h: Hand) => [h.collect, h.R, h.earn, h.C, 0, h.W, h.pt];
  const numsOf = (n: Rec) => NUMKEYS.map((k0) => n[k0] ?? "ไม่มีช่อง");
  const bookIn = (prod: string, dep: string, qty: number, remit: number, fk = formKey()): Rec => ({ departureId: dep, pax: adultPax(prod, qty), booker: BOOKER, agentRef: "PTD-2291", expectedRemitSatang: remit, formKey: fk });
  /** snapshot ของการจองจริงในรูปเดียวกับ Numbers (เก็บลูกค้า = gross − ส่วนลด − ส่วนลดเอเจนซี่ · ฉันได้ = คอมฯ ในโหมดคอมฯ) */
  const snapNums = (b: Rec) => [num(b.grossSatang) - num(b.discountSatang) - num(b.agentDiscountSatang), num(b.netToShopSatang), num(b.commissionSatang), num(b.commissionSatang), num(b.commissionVatSatang), num(b.whtSatang), num(b.passThroughSatang)];
  const oldMoneyLeft = async (k0: string): Promise<unknown> => { const r = await call(AS("myMoney"), actor(k0), { agentAccountId: AGY[k0].acc }); ok(r.ok === true, `myMoney: ${fmt(r)}`); return r.creditLeftSatang; };
  // ── หน้าจองสาธารณะผ่านบริการ (การจองผ่านลิงก์ · แบบ qc-trips-a1.8a svcHold/svcConfirm) ──
  let ipN = 0, phoneN = 0;
  const ck = (): string => { ipN++; const k0 = fnOf(PUBI, "bookClientKey", "platform/trips-public")(`100.72.${(ipN >> 8) & 255}.${ipN & 255}`); ok(typeof k0 === "string", `bookClientKey: ${fmt(k0)}`); return String(k0); };
  const pubCtx = (ckey: string): Rec => ({ tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now: new Date(), locale: "th" });
  const linkBook = async (dep: string, linkId: string): Promise<string> => {
    const ckey = ck(); const lines = [lineOf("A", dep, 2)]; const quote: Rec = { lines, attribution: { linkId } };
    const qt = V(await call(T("quoteTrips"), pubCtx(ckey), quote), "quoteTrips PUBLIC"); const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pubCtx(ckey), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips PUBLIC");
    phoneN++; const phone = `06${String(Number.parseInt(hex(2), 16) % 10_000).padStart(4, "0")}${String(phoneN).padStart(4, "0")}`;
    const c = await call(T("confirmTrips"), pubCtx(ckey), { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: "ผู้จอง ลิงก์ ทดสอบ", phone }, pay: { method: "PAY_NOW" } });
    const id = String(asArr(c.value)[0]?.bookingId ?? ""); ok(c.ok === true && id, `confirmTrips: ${fmt(c)}`);
    V(await call(T("recordTripPayment"), staffCtx(), { bookingId: id, amountSatang: 820_000, tender: "PROMPTPAY", reference: `QCA21${hex(3)}`, idempotencyKey: key("pay") }), "recordTripPayment");
    return id;
  };
  const LINK: Record<string, string> = {};
  const mkLink = async (tag: string, k0: string, o: Rec = {}, ctx = shopCtx()): Promise<string> => {
    const f = (LKM.mod?.createAgentLink ?? AGI.mod?.createAgentLink) as AnyFn | undefined; ok(typeof f === "function", "ไม่มี createAgentLink");
    const v = V(await call(f as AnyFn, ctx, { agentAccountId: AGY[k0].acc, showBrand: true, idempotencyKey: key("lk"), ...o }, { now: new Date() }), `createAgentLink ${tag}`);
    const l = R(v.link ?? v); ok(typeof l.id === "string", `ลิงก์ ${tag}: ${fmt(v)}`); LINK[tag] = String(l.id); return LINK[tag];
  };
  const shopLinkResults = async (k0: string, from: string, to: string) => V(await call(fnOf(ALM, "linkResults", "trips/agency-link"), shopCtx(), { agentAccountId: AGY[k0].acc, from, to }, { now: new Date() }), "linkResults ของร้าน");
  // ── สรุปหน้าแรก (KH) ──
  const H: Record<string, string> = {}; let DSOON = "", D1 = "", hTodo = "", reqTodo = "";
  const TODAY3 = ymdBkk(Date.now() + 3 * DAY);
  try {
    await loadTenantTables();
    for (const [t, k0, slug] of [[tA, "a", SA], [tB, "b", SB]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A2.1a ${k0}`, slug, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A21 ${STAMP}`, updatedAt: new Date() });
    const PARK_TABLE_RATES = [{ label: "เกาะราชา", adultSatang: PARK, childSatang: PRODUCT_RACHA.parkChildSatang, diverSatang: null, effectiveFrom: "2026-11-01" }];
    for (const [t, u] of [[tA, uA], [tA, uA2], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: PARK_TABLE_RATES } },
        { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: u, value: true }]);
    }
    // สินค้า: A (ราชา) · R (ต้องขอก่อน) · PX (ราคาเปลี่ยน B4) · C1..C22 (เติมแค็ตตาล็อก) = 25 รายการที่ uA เห็น · A2 หน่วยอื่น · LV/DR ห้ามขึ้นแค็ตตาล็อก (ฐานห้ามทัวร์สกุลอื่นนอกจาก THB — TripProduct_thb_unless_liveaboard_check) · B/BR ร้าน B
    for (const k0 of ["A", "R", "PX"]) { await mkProd(k0, tA, uA); ELIGIBLE_A.push(PRD[k0].id); }
    for (let i = 1; i <= 22; i++) { await mkProd(`C${i}`, tA, uA, { price: false }); ELIGIBLE_A.push(PRD[`C${i}`].id); }
    await mkProd("A2", tA, uA2); await mkProd("LV", tA, uA, { type: "LIVEABOARD", currency: "USD", price: false }); await mkProd("DR", tA, uA, { status: "DRAFT", price: false });
    await mkProd("B", tB, uB); await mkProd("BR", tB, uB);
    await setV(tA, [{ key: "agency.quota.requestFirst", scope: "PRODUCT", scopeId: PRD.R.id, value: true }]);
    await setV(tB, [{ key: "agency.quota.requestFirst", scope: "PRODUCT", scopeId: PRD.BR.id, value: true }]);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    // บัญชี (ร้าน A · ระดับ B 15%)
    await mkAgency("KA", tA, { balance: 8_630_000 }); await mkAgency("KF", tA, { balance: 8_630_000 }); await mkAgency("KE", tA, { balance: 14_500_000 }); await mkAgency("KW", tA, { balance: 14_500_000 });
    await mkAgency("KP", tA); await mkAgency("KN", tA); await mkAgency("KM", tA); await mkAgency("KK", tA); await mkAgency("KS", tA); await mkAgency("KH", tA, { balance: 0 });
    for (const k0 of ["KB1", "KC1", "KC2", "KG", "KR", "KQ", "KS3a", "KS3b", "KS3c", "KT"]) await mkAgency(k0, tA, { balance: 0 });
    await mkAgency("KHB", tB, { idn: AGY.KH.idn, balance: 0 }); await mkAgency("KOB", tB, { balance: 0 });
    await mkCard(AGY.KF.acc, "A", { mode: "COMMISSION_FIXED", valueBp: null, valueMinor: 50_000 });
    await mkCard(AGY.KN.acc, "A", { mode: "NET", valueBp: null, valueMinor: 300_000 });
    await mkCard(AGY.KK.acc, "A", { mode: "MARKUP", valueBp: null, valueMinor: 300_000, markupCapBp: 2_000 });
    await mkCard(AGY.KM.acc, "A", { mode: "COMMISSION_PCT", valueBp: 1_500, valueMinor: null, minSellMinor: 430_000 });
    const big = 2_000_000_000;
    await setV(tA, [...credit(AGY.KA.acc, LIMIT), ...credit(AGY.KF.acc, LIMIT), ...credit(AGY.KE.acc, LIMIT), ...credit(AGY.KW.acc, LIMIT, "WARN_ONLY"), ...credit(AGY.KH.acc, LIMIT),
      agentSet(AGY.KP.acc, "agency.money.paymentMethod", "PAY_NOW"), agentSet(AGY.KS.acc, "agency.money.collector", "SHOP_COLLECTS"),
      ...["KN", "KM", "KK", "KB1", "KC1", "KC2", "KG", "KR", "KQ", "KS3a", "KS3b", "KS3c", "KT"].flatMap((k0) => credit(AGY[k0].acc, big))]);
    await setV(tB, [...credit(AGY.KHB.acc, big), ...credit(AGY.KOB.acc, big)]);
    // ผู้ใช้ (บทบาทของสมาชิก = บทบาทของผู้ใช้)
    for (const k0 of ["KA", "KF", "KE", "KW", "KP", "KN", "KM", "KK", "KS", "KB1", "KC1", "KC2", "KG", "KR", "KQ", "KS3a", "KS3b", "KS3c", "KT", "KOB"]) await mkAgUser(k0, "own", "OWNER");
    await mkAgUser("KH", "own", "OWNER"); await mkAgUser("KH", "adm", "ADMIN"); await mkAgUser("KH", "sal", "SALES"); await mkAgUser("KH", "acct", "ACCOUNTING");
    await mkAgUser("KR", "sal", "SALES");
    await addMember("KHB", AGY.KH.u.own, "OWNER"); // ผู้ใช้ KH:own เป็นสมาชิกสองร้าน (G2)
    for (const a of Object.values(AGY)) for (const [tag, u] of Object.entries(a.u)) if (!(a.k === "KHB" && tag === "own")) await loginAs(u);
    AGY.KHB.u.own.token = AGY.KH.u.own.token;
    await AG("installAgencyPricingPort")();
    // ── ฟิกซ์เจอร์สรุปหน้าแรก (ทางเดิม A1.5 · ไม่ผ่านตัวห่อ) ──
    D1 = await mkDep("A", { capacity: 80 }); DSOON = await mkDep("A", { date: TODAY3 });
    H.h1 = await oldBook("KH", "own", D1, "A", 2, 718_150); H.h2 = await oldBook("KH", "sal", D1, "A", 1, 359_075); H.h3 = await oldBook("KH", "own", D1, "A", 2, 718_150);
    H.h4 = await oldBook("KH", "own", DSOON, "A", 2, 718_150); H.h5 = await oldBook("KH", "adm", D1, "A", 2, 718_150);
    // สถานะหลังเดินทาง/ยกเลิก (ฟิกซ์เจอร์ของตัวอ่าน — ตั้งตรงแบบ qc-trips-a1.8a setStatus · ไม่แตะสมุด)
    await q(`UPDATE "TripBooking" SET status = 'TRAVELLED', version = version + 1 WHERE id = $1`, [H.h1]);
    await q(`UPDATE "TripBooking" SET status = 'CANCELLED', version = version + 1 WHERE id = $1`, [H.h3]); await q(`UPDATE "AgentCommission" SET status = 'VOID' WHERE "bookingId" = $1`, [H.h3]);
    await q(`UPDATE "TripBooking" SET status = 'NO_SHOW', version = version + 1 WHERE id = $1`, [H.h5]);
    await mkLink("LK1", "KH"); await mkLink("LK2", "KH", { salesUserId: AGY.KH.u.sal.userId }); await mkLink("LKA", "KA"); await mkLink("LKB", "KHB", {}, shopCtx("ob", tB));
    H.L = await linkBook(D1, LINK.LK1);
    hTodo = await fxHold(D1, AGY.KH.acc, 1);
    const rq = await call(AS("placeAgentHold"), actor("KH"), { departureId: await mkDep("R"), qty: 1, idempotencyKey: key("rq") }, { now: new Date() });
    ok(rq.ok === true && rq.status === "REQUESTED", `คำขอของ KH: ${fmt(rq)}`); reqTodo = String(rq.holdId);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB];
  const needFx = () => ok(!setupErr && AGY.KH?.u.own?.token, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);

  await st("PC-3", "[db] ฟิกซ์เจอร์: ร้าน A/B (ACTIVE + หน่วย TRIPS) · ราชา + สินค้าเติมแค็ตตาล็อก 25 · LIVEABOARD(USD)/DRAFT/หน่วยอื่น · ระดับ B · บัญชี 23 บัญชีแยกตัวตน · บัตรราคา FIXED/NET/MARKUP/ขั้นต่ำ · ผู้ใช้ทุกบทบาท · ล็อกอินจริงได้ token ทุกคน", () => {
    needFx(); eq(ELIGIBLE_A.length, 25, "สินค้าที่แค็ตตาล็อก uA ต้องเห็น");
    for (const a of Object.values(AGY)) for (const [tag, u] of Object.entries(a.u)) ok(u.token, `${a.k}:${tag} ไม่มี token`);
  });
  await st("PC-4", "[service] ประตูเดิม agentScope (ตัวควบคุมของ G1): token จริง + ร้าน A ⇒ {KH · tA · OWNER} · ร้าน B ⇒ KHB · token มั่ว/ร้านไม่มี/ไม่ใช่สมาชิก/บัญชี SUSPENDED/สมาชิกปิด ⇒ null (ตัวตรวจผลลบมีตัวบวก)", async () => {
    needFx(); const sc = (t: string, slug: string) => call(AUo("agentScope"), t, { shopSlug: slug });
    const a = await sc(tok("KH"), SA); eq([a.agentAccountId, a.tenantId, a.role], [AGY.KH.acc, tA, "OWNER"], "ร้าน A");
    eq((await sc(tok("KH"), SB)).agentAccountId, AGY.KHB.acc, "ร้าน B");
    eq((await sc(tok("KG"), SA)).agentAccountId, AGY.KG.acc, "KG ตัวบวก");
    eq([await AUo("agentScope")("garbage", { shopSlug: SA }), await AUo("agentScope")(tok("KG"), { shopSlug: SNONE }), await AUo("agentScope")(tok("KG"), { shopSlug: SB })], [null, null, null], "ลบ");
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KG.acc]);
    try { eq(await AUo("agentScope")(tok("KG"), { shopSlug: SA }), null, "SUSPENDED"); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KG.acc]); }
    eq((await sc(tok("KG"), SA)).agentAccountId, AGY.KG.acc, "คืนสถานะ");
  });
  const qline = async (k0: string, prod: string, dep: string, qty: number) => V(await call(T("quoteTripLine"), agentCtx(AGY[k0].acc), lineOf(prod, dep, qty)), `quoteTripLine ${k0}`);
  const engNums = (v: Rec) => { const tot = R(v.totals), c = R(v.commission); return [num(tot.payableSatang), num(c.remitToShopSatang), num(c.commissionSatang), num(R(c.wht).whtSatang), num(tot.passThroughSatang)]; };
  await st("PC-5", "[service] ตัวควบคุมราคา (ของเดิม A1.3 · ไม่ใช่โค้ดของใบ): quoteTripLine ระดับ B ⇒ ก 2 ผู้ใหญ่ 820,000/718,150/105,000/3,150/120,000 · ข 1 ผู้ใหญ่ 410,000/359,075/52,500/1,575/60,000", async () => {
    needFx(); const d = await mkDep("A");
    eq(engNums(await qline("KA", "A", d, 2)), [820_000, 718_150, 105_000, 3_150, 120_000], "ก"); eq(engNums(await qline("KA", "A", d, 1)), [410_000, 359_075, 52_500, 1_575, 60_000], "ข");
  });
  await st("PC-6", "[service] ตัวควบคุม FIXED 50,000/ที่นั่ง (บัตรของบัญชี KF): 2 ผู้ใหญ่ ⇒ 820,000/723,000/100,000/3,000", async () => { needFx(); eq(engNums(await qline("KF", "A", await mkDep("A"), 2)).slice(0, 4), [820_000, 723_000, 100_000, 3_000], "ค"); });
  await st("PC-7", "[service] ตัวควบคุม NET 300,000 (D1): คอมฯ 0 · ส่งร้าน 720,000 · บัตร KM (PCT + minSell แทรกตรง · สถานะที่บริการสร้างไม่ได้ ⇒ P-9b) ยังเป็นคอมฯ 15% [ORACLE-EDIT A2.1a: ถ้อยคำเท่านั้น]", async () => {
    needFx(); const d = await mkDep("A"); const n = engNums(await qline("KN", "A", d, 2)); eq([n[1], n[2]], [R_NET, 0], "NET");
    eq(engNums(await qline("KM", "A", d, 2)).slice(1, 3), [718_150, 105_000], "KM");
  });
  let DPRICE = "";
  await st("PC-8", "[service] ตัวควบคุมราคาเฉพาะรอบ (TripPrice.departureId · m7): 385,000/ผู้ใหญ่ ⇒ 890,000/777,965/115,500/3,465 · รอบอื่นยัง 820,000", async () => {
    needFx(); DPRICE = await mkDep("A", { date: "2027-03-12" });
    await insertRow("TripPrice", { id: rid("prd"), tenantId: tA, unitId: uA, productId: PRD.A.id, optionId: null, paxTypeId: PRD.A.pt.ADULT, cabinTypeId: null, seasonId: null, departureId: DPRICE, currency: "THB", amountMinor: 385_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
    eq(engNums(await qline("KQ", "A", DPRICE, 2)).slice(0, 4), [890_000, 777_965, 115_500, 3_465], "เฉพาะรอบ"); eq(engNums(await qline("KQ", "A", D1, 2))[0], 820_000, "รอบอื่น");
  });
  await st("PC-9", "[db] ฟิกซ์เจอร์สรุป (ทางเดิม): KH 5 การจอง ส่งร้าน 718,150/359,075/718,150/718,150/718,150 · สถานะ TRAVELLED/CONFIRMED/CANCELLED/CONFIRMED/NO_SHOW · คอมฯ settleMode NETTED สถานะ PENDING (h3 VOID) · วงเงินเหลือทางเดิม 11,768,325 · การจองผ่านลิงก์ 1", async () => {
    needFx(); const bs = await Promise.all(["h1", "h2", "h3", "h4", "h5"].map((h) => bk(H[h])));
    eq(bs.map((b) => [num(b.netToShopSatang), b.status, b.agentAccountId]), [[718_150, "TRAVELLED", AGY.KH.acc], [359_075, "CONFIRMED", AGY.KH.acc], [718_150, "CANCELLED", AGY.KH.acc], [718_150, "CONFIRMED", AGY.KH.acc], [718_150, "NO_SHOW", AGY.KH.acc]], "การจอง");
    eq((await q<Rec>(`SELECT "settleMode", status, "commissionSatang" FROM "AgentCommission" WHERE "bookingId" = ANY($1::text[]) ORDER BY "commissionSatang", status`, [["h1", "h2", "h3", "h4", "h5"].map((h) => H[h])])).map((r) => [r.settleMode, r.status, num(r.commissionSatang)]),
      [["NETTED", "PENDING", 52_500], ["NETTED", "PENDING", 105_000], ["NETTED", "PENDING", 105_000], ["NETTED", "PENDING", 105_000], ["NETTED", "VOID", 105_000]], "คอมฯ");
    eq(await oldMoneyLeft("KH"), HOME_OWNER.creditLeftSatang, "วงเงินเหลือ"); eq((await bk(H.L)).linkId, LINK.LK1, "ลิงก์");
  });
  await st("PC-10", "[service] ตัวควบคุมของ G2 (ผูกร้านผิดวันนี้ · ทางเดิมไม่มี scope): ผู้ใช้ KH (สมาชิกสองร้าน) ถือรอบของร้าน B ได้ · ที่ว่างสินค้าร้าน B ได้ · listMyHolds เห็นสองร้าน ⇒ ข้อสอบ G2 กัดจริงเมื่อตัวห่อผูกร้าน", async () => {
    needFx(); const dB = await mkDep("B");
    const h = await call(AS("placeAgentHold"), actor("KH"), { departureId: dB, qty: 1, idempotencyKey: key("g2c") }, { now: new Date() }); ok(h.ok === true && h.status === "HELD", `ถือข้ามร้าน: ${fmt(h)}`);
    ok((await call(AS("agentAvailability"), actor("KH"), { productId: PRD.B.id, from: "2027-03-08", to: "2027-03-14" }, { now: new Date() })).ok === true, "ที่ว่างข้ามร้าน");
    const mine = await call(AS("listMyHolds"), actor("KH")); const ids = asArr(mine.items).map((x) => x.holdId);
    ok(ids.includes(h.holdId) && ids.includes(hTodo), `listMyHolds ไม่เห็นสองร้าน: ${fmt(ids)}`);
    V(await call(AS("releaseAgentHold"), actor("KH"), { holdId: h.holdId }, { now: new Date() }), "ปล่อย");
  });
  await st("PC-11", "[pure] ตัวสแกน P3/PII กัดจริง: quoteTrips ของเอเจนซี่มี publicLeft/priceSource ⇒ จับ · วัตถุมี W22 ⇒ จับ · ข้อความ Jonas ⇒ จับ · วัตถุสะอาด ⇒ ไม่จับ", async () => {
    needFx(); const v = V(await call(T("quoteTrips"), agentCtx(AGY.KA.acc), { lines: [lineOf("A", D1, 2)] }), "quoteTrips");
    const f = forbiddenIn(v); ok(f.includes("publicLeft") && f.includes("priceSource"), `ไม่จับ: ${fmt(f)}`);
    ok(forbiddenIn({ warnings: [{ code: "W22" }] }).includes("W22") && PII.test(JSON.stringify({ a: { b: "Jonas Weber" } })), "W22/PII");
    eq([forbiddenIn({ numbers: { collectFromCustomerSatang: 1 } }), PII.test("ok")], [[], false], "สะอาด");
  });
  await st("PC-12", "[db] ตัวตรวจค่าคงที่ (สมุด + I1/I3) เขียวบนฟิกซ์เจอร์ · ตัวควบคุม: held เพี้ยน 1 ⇒ จับ I3", async () => {
    needFx(); eq(await invViol([tA, tB]), [], "ฟิกซ์เจอร์");
    await q(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [D1]);
    try { ok((await invViol([tA])).some((x) => x.startsWith("I3 ")), "ไม่จับ I3"); } finally { await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [D1]); }
  });
  await st("PC-13", "[service] ตัวควบคุมผลลิงก์ของร้าน (ของเดิม A1.8): linkResults(KH) มี LK1 LK2 · แถวการจองลิงก์ ยอดขาย 820,000 คอมฯ ที่มีผล 105,000 · ไม่มีลิงก์บัญชีอื่น", async () => {
    needFx(); const v = await shopLinkResults("KH", "2027-03-01", "2027-03-31");
    eq(asArr(v.links).map((l) => l.linkId).sort(), [LINK.LK1, LINK.LK2].sort(), "ลิงก์");
    eq(asArr(v.rows).map((r) => [r.bookingId, num(r.saleSatang), num(r.effectiveCommissionSatang)]), [[H.L, 820_000, 105_000]], "แถว");
  });
  const bucketAt = async (k0: string, n: number) => { await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, $1, $2, now(), now(), now()) ON CONFLICT (key) DO UPDATE SET count = $2, "windowStart" = now()`, [k0, n]); };
  await st("PC-14", "[service] ตัวควบคุมการเติมถัง rate ของข้อสอบ: ถังที่เติม count = limit ⇒ checkRateLimitDb ปฏิเสธ (retryAfterSec > 0) · ถังใหม่ ⇒ ผ่าน", async () => {
    needFx(); const k1 = `agency:qcctl:${tA}:${hex(3)}`, k2 = `agency:qcctl:${tA}:${hex(3)}`; await bucketAt(k1, 600);
    const f = fnOf(RLI, "checkRateLimitDb", "core/rate-limit-db");
    const a = R(await f(k1, { limit: 600, windowMs: HOUR }, Date.now())), b = R(await f(k2, { limit: 600, windowMs: HOUR }, Date.now()));
    ok(a.ok === false && num(a.retryAfterSec) > 0 && b.ok === true, `ถัง: ${fmt([a, b])}`);
  });
  const SUSP_FN = `${CTL_PREFIX}susp_${STAMP}`, SUSP_TRG = `${CTL_PREFIX}trg_${STAMP}`;
  /** trigger ควบคุม: แทรก TripHold ของบัญชี acc ⇒ บัญชีนั้น SUSPENDED ในธุรกรรมเดียวกัน (ระงับแทรก "หลังประตู ก่อนยืนยัน" ของ B3b · ไม่ใช้ hook ในโค้ด) */
  const armSuspendTrigger = async (acc: string) => {
    await pool.query(`CREATE OR REPLACE FUNCTION "${SUSP_FN}"() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = NEW."agentAccountId" AND id = '${acc.replace(/'/g, "")}'; RETURN NEW; END $f$`);
    await pool.query(`DROP TRIGGER IF EXISTS "${SUSP_TRG}" ON "TripHold"`);
    await pool.query(`CREATE TRIGGER "${SUSP_TRG}" AFTER INSERT ON "TripHold" FOR EACH ROW EXECUTE FUNCTION "${SUSP_FN}"()`);
  };
  const disarm = async () => { await pool.query(`DROP TRIGGER IF EXISTS "${SUSP_TRG}" ON "TripHold"`); await pool.query(`DROP FUNCTION IF EXISTS "${SUSP_FN}"()`); };
  await st("PC-15", "[db] ตัวควบคุม trigger ระงับแทรก (เทคนิคของ B3b): แทรก hold ของบัญชี KT ⇒ KT SUSPENDED · hold ของบัญชีอื่นไม่กระทบ · ถอด trigger แล้วไม่เหลือ", async () => {
    needFx(); await armSuspendTrigger(AGY.KT.acc);
    try { await fxHold(D1, AGY.KQ.acc, 1); await fxHold(D1, AGY.KT.acc, 1); } finally { await disarm(); }
    eq((await q<Rec>(`SELECT id, status FROM "AgentAccount" WHERE id = ANY($1::text[]) ORDER BY id`, [[AGY.KT.acc, AGY.KQ.acc]])).map((r) => [r.id, r.status]).sort(), [[AGY.KQ.acc, "ACTIVE"], [AGY.KT.acc, "SUSPENDED"]].sort(), "สถานะ");
    eq(await countOf(`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname LIKE $1`, [`${CTL_PREFIX}%`]), 0, "trigger ค้าง");
    await q(`UPDATE "TripHold" SET status = 'RELEASED' WHERE "agentAccountId" = ANY($1::text[]) AND status = 'ACTIVE'`, [[AGY.KT.acc, AGY.KQ.acc]]); await q(`UPDATE "TripDeparture" SET held = held - 2 WHERE id = $1`, [D1]);
  });
  await st("PC-16", "[service] ตัวควบคุมตัวนับคิวรี (Q): เรียก agentAvailability ทางเดิมแล้ว QLOG จับคำสั่ง > 0 · ปิดแล้วไม่จับ", async () => {
    needFx(); QLOG.length = 0; QLOGGING = true;
    try { V(await call(AS("agentAvailability"), actor("KA"), { productId: PRD.A.id, from: "2027-03-08", to: "2027-03-14" }, { now: new Date() }), "ที่ว่าง"); } finally { QLOGGING = false; }
    const n = QLOG.length; ok(n > 0, "ไม่จับคิวรี"); await call(AS("agentAvailability"), actor("KA"), { productId: PRD.A.id, from: "2027-03-08", to: "2027-03-14" }, { now: new Date() }); eq(QLOG.length, n, "ปิดแล้วยังจับ");
  });

  // ═══════════════ O ของเดิมไม่เปลี่ยน ═══════════════
  section("O", "ทางเดิมเมื่อไม่ส่ง scope = ทุกไบต์เดิม (§8) · ข้อมูลขอบเขต/ชุดเพื่อนบ้าน");
  await st("O-1", "[service] agentAvailability (ไม่มี scope) คีย์ผลเดิม: slotId localDate agentLeft allotLeft releaseAt requestFirst saleBlock · ไม่มี publicLeft", async () => {
    needFx(); const v = V(await call(AS("agentAvailability"), actor("KA"), { productId: PRD.A.id, from: "2027-03-08", to: "2027-03-14" }, { now: new Date() }), "ที่ว่าง");
    const it = asArr(v.items); ok(it.length > 0, "ไม่มีรอบ"); eq(Object.keys(it[0]).sort(), ["agentLeft", "allotLeft", "localDate", "releaseAt", "requestFirst", "saleBlock", "slotId"], "คีย์");
  });
  await st("O-2", "[service] placeAgentHold/releaseAgentHold (ไม่มี scope): คีย์ผลเดิม · คีย์ซ้ำ ⇒ holdId เดิม · ปล่อย ⇒ replayed false แล้ว true", async () => {
    needFx(); const ik = key("o2"); const inp = { departureId: D1, qty: 1, idempotencyKey: ik };
    const a = await call(AS("placeAgentHold"), actor("KQ"), inp, { now: new Date() }), b = await call(AS("placeAgentHold"), actor("KQ"), inp, { now: new Date() });
    ok(a.ok === true && a.holdId === b.holdId, `ถือซ้ำ: ${fmt([a, b])}`); eq(Object.keys(a).sort(), ["expiresAt", "holdId", "ok", "qtyAllot", "qtyPublic", "status"], "คีย์ถือ");
    const r1 = await call(AS("releaseAgentHold"), actor("KQ"), { holdId: a.holdId }, { now: new Date() }), r2 = await call(AS("releaseAgentHold"), actor("KQ"), { holdId: a.holdId }, { now: new Date() });
    eq([r1.ok, r1.replayed, r2.ok, r2.replayed], [true, false, true, true], "ปล่อย");
  });
  await st("O-3", "[service] confirmAgentBooking (ไม่มี scope): คีย์ผลเดิม · ส่งร้าน 718,150 · คีย์เดิม ⇒ duplicated true bookingId เดิม", async () => {
    needFx(); const h = await fxHold(D1, AGY.KQ.acc, 2); const ik = key("o3");
    const inp = { holdId: h, pax: adultPax("A", 2), booker: BOOKER, expectedRemitSatang: 718_150, idempotencyKey: ik };
    const a = await call(AS("confirmAgentBooking"), actor("KQ"), inp, { now: new Date() }), b = await call(AS("confirmAgentBooking"), actor("KQ"), inp, { now: new Date() });
    eq(Object.keys(a).sort(), ["bookingId", "code", "creditLeftSatang", "duplicated", "holdExpiresAt", "ok", "payMethod", "remitSatang", "status", "warning"], "คีย์");
    eq([a.remitSatang, a.duplicated, b.duplicated, b.bookingId], [718_150, false, true, a.bookingId], "ยืนยัน");
  });
  await st("O-4", "[service] myMoney (ไม่มี scope): คีย์ผลเดิม · KA วงเงินเหลือ 6,370,000 · ACCOUNTING ของ KH อ่านได้", async () => {
    needFx(); const r = await call(AS("myMoney"), actor("KA"), { agentAccountId: AGY.KA.acc });
    eq(Object.keys(r).sort(), ["balanceSatang", "creditLeftSatang", "creditLimitSatang", "method", "ok", "overdue"], "คีย์"); eq(r.creditLeftSatang, 6_370_000, "KA");
    ok((await call(AS("myMoney"), actor("KH", "acct"), { agentAccountId: AGY.KH.acc })).ok === true, "ACCOUNTING");
  });
  await st("O-5", "[service] listMyHolds (ไม่มี scope): ยังวนทุกร้านของผู้ใช้ (พฤติกรรมเดิมของทางที่ข้อสอบ A1.4/A1.5 ใช้) · คีย์ผลเดิม", async () => {
    needFx(); const v = await call(AS("listMyHolds"), actor("KH")); ok(v.ok === true, fmt(v));
    const it = asArr(v.items); ok(it.some((x) => x.holdId === hTodo), "ไม่เห็น hold ร้าน A");
    eq(Object.keys(it[0] ?? {}).sort(), ["departureId", "expiresAt", "holdId", "purpose", "qtyAllot", "qtyPublic", "requestId", "requestStatus"], "คีย์");
  });
  await st("O-6", "[service] linkResults ของร้าน (ทางเดิม): คีย์ links เดิม (มี agentAccountId — ฝั่งร้านไม่ตัด) · รับ linkIds ได้เหมือนเดิม", async () => {
    needFx(); const v = await shopLinkResults("KH", "2027-03-01", "2027-03-31");
    eq(Object.keys(asArr(v.links)[0] ?? {}).sort(), ["agentAccountId", "awaitingSatang", "bookings", "code", "discountGivenSatang", "dueSatang", "linkId", "pax", "views"], "คีย์");
    ok((await call(fnOf(ALM, "linkResults", "trips/agency-link"), shopCtx(), { linkIds: [LINK.LK1], from: "2027-03-01", to: "2027-03-31" }, { now: new Date() })).ok === true, "linkIds");
  });
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  await st("O-7", `ℹ️ scope: [code] ไฟล์ต้องห้าม §8 ไม่เปลี่ยนเทียบ merge-base ${BASE.slice(0, 9)} (proxy.ts · trips/{pricing* booking* agency-booking agency-cancel agent-ledger* agent-statement* capacity* quota money* refund snapshot state} · agency/{rates* links* accounts* entry tokens allotment* requests} · prisma/** · core/permissions.ts)`, () => scopeInfo("O-7", () => {
    ok(BASE, "ไม่มี merge-base");
    const ch = [...git(["diff", "--name-only", BASE, "--", ...FORBIDDEN_FILES]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...FORBIDDEN_FILES]).split("\n")].filter(Boolean);
    eq(ch, [], "ไฟล์ต้องห้ามถูกแก้");
  }));
  await st("O-8", `ℹ️ ชุดเพื่อนบ้านที่ต้องเขียวโดยไม่แก้ข้อสอบ (§8 · ผู้คุมรันที่ด่าน — ข้อนี้ไม่รันแทน): ${NEIGHBOR_SUITES.join(" · ")}`, () => {
    const miss = NEIGHBOR_SUITES.filter((s0) => !existsSync(join(ROOT, `scripts/${s0}.mts`))); INFO.push(`O-8: รันที่ด่าน: ${NEIGHBOR_SUITES.map((s0) => `scripts/${s0}.mts`).join(" ")}${miss.length ? ` · ไม่พบไฟล์ ${miss.join(" ")}` : ""}`);
  });

  // ═══════════════ F โครง/ส่งออก ═══════════════
  section("F", "โครงไฟล์ · ส่งออก · ชุด …InScope (D2) · ฟังก์ชันบริสุทธิ์ threeNumbersOf (D3)");
  const src = (f: string) => stripComments(read(f));
  await st("F-1", `[code] platform/agent-auth.ts ส่งออกตัวห่อ ${PORTAL_FNS.join(" ")} (ฟังก์ชัน)`, () => {
    const miss = PORTAL_FNS.filter((n) => typeof AU.mod?.[n] !== "function"); ok(!miss.length, `${NB}: ยังไม่มี ${miss.join(" ")}`);
  });
  await st("F-2", `[code] agency/agent-side.ts ส่งออก ${INSCOPE7.join(" ")} (D2 · scope บังคับในชนิด) · ชื่อเดิม 7 ตัวยังส่งออก (ข้อสอบ A1.4/A1.5)`, () => {
    const miss = INSCOPE7.filter((n) => typeof AGS.mod?.[n] !== "function"); ok(!miss.length, `${NB}: ยังไม่มี ${miss.join(" ")}`);
    const gone = OLD7.filter((n) => typeof AGS.mod?.[n] !== "function"); eq(gone, [], "ชื่อเดิมหาย");
  });
  await st("F-3", "[code] agent-auth.ts ไม่เรียกชื่อเดิม 7 ตัว (ไม่มี InScope) — fitness D2 · และ import ฝั่งเอเจนซี่ได้ทาง agent-side เท่านั้น (ไม่ import agency/agent-portal|agent-sell|agent-book ตรง)", () => {
    needP("portalHome"); const s0 = src(AUTH_FILE);
    const bad = OLD7.filter((n) => new RegExp(`\\b${n}\\s*\\(`).test(s0)); eq(bad, [], "เรียกชื่อเดิม");
    ok(!/from\s+["'][^"']*agency\/(agent-portal|agent-sell|agent-book)["']/.test(s0), "import บริการเอเจนซี่ตรง");
  });
  // ORACLE-EDIT A2.1a (ผู้เขียนข้อสอบ · มติผู้คุม รอบ 3 F-4): เดิมสแกนทุกฟังก์ชันส่งออกของ agent-auth.ts ⇒ จับ setAccountMember (agent-auth.ts:643 · ของ A1.2a ก่อนใบนี้ ·
  //   git blame ก่อน 5ee2af426) ซึ่งเปลี่ยนไม่ได้ในใบนี้ (§8) · แก้: จำกัดการสแกนเฉพาะตัวห่อพอร์ทัล 10 ตัวตามสัญญาชื่อ (ตรึงชื่อครบ — ขาดตัวใด = แดง) ·
  //   ไม่ยกเว้นด้วยชื่อ/รูปแบบกว้าง · ตามชนิดที่ตั้งชื่อ (type alias/interface ในไฟล์) ด้วย กันหลบด้วย alias · ตัวควบคุม F-4c (จำลองตัวห่อที่รับ agentAccountId ⇒ ต้องจับ) ·
  //   ตัวตรวจขณะรัน F-4b (ส่ง agentAccountId/tenantId ในอินพุต ⇒ ไม่มีผล)
  const portalSigScan = (s0: string, names: readonly string[]): { found: string[]; bad: string[]; badMeta: string[] } => {
    const sigs = [...s0.matchAll(/export\s+(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/g), ...s0.matchAll(/export\s+const\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/g)].filter((m) => names.includes(m[1] ?? ""));
    const aliasOf = (n: string): string => { const m = s0.match(new RegExp(`(?:type\\s+${n}\\b[^=]*=([\\s\\S]*?);\\s*\\n|interface\\s+${n}\\b[^{]*(\\{[\\s\\S]*?\\n\\}))`)); return m ? (m[1] ?? m[2] ?? "") : ""; };
    const expand = (txt: string, depth = 0): string => depth > 3 ? txt : txt + [...new Set([...txt.matchAll(/\b([A-Z]\w*)\b/g)].map((m) => m[1] ?? ""))].map((n) => expand(aliasOf(n), depth + 1)).join(" ");
    const full = sigs.map((m) => [m[1] ?? "", expand(m[2] ?? "")] as const);
    return { found: [...new Set(full.map(([n]) => n))].sort(), bad: full.filter(([, p]) => /\b(agentAccountId|tenantId)\b/.test(p)).map(([n]) => n), badMeta: full.filter(([, p]) => /\b(deps|channel)\b/.test(p)).map(([n]) => n) };
  };
  await st("F-4", "[code] agent-auth.ts: ตัวห่อพอร์ทัล 10 ตัวของใบ (ตรึงชื่อครบตามสัญญา) ไม่รับ agentAccountId/tenantId จากผู้เรียก (§3 fitness · ตามชนิดที่ตั้งชื่อด้วย) · ไม่รับ meta.deps/channel (สแกนชื่อพารามิเตอร์) [ORACLE-EDIT A2.1a: เดิมสแกนทุกฟังก์ชันส่งออก ⇒ จับ setAccountMember ของ A1.2a]", () => {
    needP("portalHome"); const s0 = src(AUTH_FILE); const r = portalSigScan(s0, PORTAL_FNS);
    eq(r.found, [...PORTAL_FNS].sort(), "ตัวห่อที่สแกนพบ (ลายเซ็นส่งออกแบบ function/const)"); eq(r.bad, [], "ตัวห่อรับ agentAccountId/tenantId"); eq(r.badMeta, [], "ตัวห่อรับ deps/channel");
    const legacy = [...s0.matchAll(/export\s+const\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/g), ...s0.matchAll(/export\s+(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/g)].filter((m) => !PORTAL_FNS.includes(m[1] as PortalFn) && /\b(agentAccountId|tenantId)\b/.test(m[2] ?? "")).map((m) => m[1]);
    if (legacy.length) INFO.push(`F-4: ฟังก์ชันส่งออกนอกใบที่รับ agentAccountId/tenantId (ของเดิม ไม่ใช่ด่านใบนี้): ${legacy.join(" ")}`);
  });
  await st("F-4c", "[pure] ตัวควบคุมของ F-4 (ORACLE-EDIT A2.1a): จำลองไฟล์ที่ portalHome รับ agentAccountId ตรง ⇒ จับ · รับผ่าน type alias ⇒ จับ · รับ tenantId ใน interface ⇒ จับ · ตัวห่อหายไป 1 ตัว ⇒ found ขาด · ไฟล์จริงไม่ถูกแตะ", () => {
    const s0 = src(AUTH_FILE); ok(/export\s+async\s+function\s+portalHome\s*\(/.test(s0), `${NB}: ไม่มี portalHome`);
    const sig = /export\s+async\s+function\s+portalHome\s*\([^)]*\)/;
    const direct = s0.replace(sig, `export async function portalHome(token: string, input: { shopSlug: string; agentAccountId: string })`);
    const alias = s0.replace(sig, `export async function portalHome(token: string, input: QcHomeIn)`) + `\ntype QcHomeIn = { shopSlug: string; agentAccountId?: string };\n`;
    const iface = s0.replace(sig, `export async function portalHome(token: string, input: QcHomeIf)`) + `\ninterface QcHomeIf {\n  shopSlug: string;\n  tenantId: string;\n}\n`;
    eq([portalSigScan(direct, PORTAL_FNS).bad, portalSigScan(alias, PORTAL_FNS).bad, portalSigScan(iface, PORTAL_FNS).bad], [["portalHome"], ["portalHome"], ["portalHome"]], "ตัวสแกนไม่จับ");
    const gone = s0.replace(/export\s+async\s+function\s+portalLinkResults\s*\(/, "async function portalLinkResultsX(");
    ok(!portalSigScan(gone, PORTAL_FNS).found.includes("portalLinkResults"), "ตัวห่อหายแต่ found ยังมี");
    ok(portalSigScan(`export const setAccountMember = (token: string, input: { agentAccountId: string }) => 1;`, PORTAL_FNS).bad.length === 0, "ตัวสแกนครอบนอกตัวห่อของใบ");
  });
  await st("F-5", "[code] agency/portal-core.ts มี · ส่งออก threeNumbersOf · บริสุทธิ์ (ไม่ import db/prisma/settings/trips บริการ) · agency/agent-portal.ts มี", () => {
    ok(existsSync(join(ROOT, CORE_FILE)) && existsSync(join(ROOT, PORTAL_FILE)), `${NB}: ยังไม่มี ${CORE_FILE} / ${PORTAL_FILE}`);
    const s0 = src(CORE_FILE); ok(/export\s+(?:function|const)\s+threeNumbersOf\b/.test(s0), `${NB}: ไม่ส่งออก threeNumbersOf`);
    ok(!/from\s+["'](@\/lib\/core\/(db|settings)|@prisma\/client|@\/lib\/modules\/trips(\/(?!pricing-core)[\w-]+)?)["']/.test(s0.replace(/import\s+type[^;]+;/g, "")), "portal-core import ของที่ไม่บริสุทธิ์");
  });
  await st("F-6", "[code] trips/agency-portal-read.ts ส่งออก agentSalesOf (+ facade trips) · agency/agent-money-statement.ts ส่งออก myOpenStatementDue", () => {
    ok(existsSync(join(ROOT, READ_FILE)), `${NB}: ยังไม่มี ${READ_FILE}`); ok(/export\s+(?:async\s+)?(?:function|const)\s+agentSalesOf\b/.test(src(READ_FILE)), `${NB}: ไม่มี agentSalesOf`);
    ok(typeof TRI.mod?.agentSalesOf === "function", "facade trips ไม่ส่งออก agentSalesOf");
    ok(/export\s+(?:async\s+)?(?:function|const)\s+myOpenStatementDue\b/.test(src(STMT_FILE)), `${NB}: ไม่มี myOpenStatementDue`);
  });
  await st("F-7", "[pure] threeNumbersOf(quote, money) บนใบเสนอจริงของ KA (2 ผู้ใหญ่) + myMoney ⇒ 3 ตัวเลข ก (820,000 · 718,150 · 105,000 · W 3,150 · วงเงิน 6,370,000 → 5,651,850) · ไม่แก้อินพุต · เรียกซ้ำได้ผลเดิม · ไม่มีคีย์ต้องห้าม", async () => {
    const m = await tryImport("@/lib/modules/agency/portal-core"); const f = m.mod?.threeNumbersOf; ok(typeof f === "function", `${NB}: portal-core ไม่มี threeNumbersOf`);
    needFx(); const qt = await qline("KA", "A", D1, 2); const mm = await call(AS("myMoney"), actor("KA"), { agentAccountId: AGY.KA.acc });
    const before = JSON.stringify([qt, mm]); const a = R((f as AnyFn)(qt, mm)), b = R((f as AnyFn)(qt, mm));
    eq(JSON.stringify([qt, mm]), before, "อินพุตถูกแก้"); eq(a, b, "ไม่คงที่");
    eq(numsOf(a), handOf(HAND.KA), "ก"); eq([a.creditLeftSatang, a.creditLeftAfterSatang], [HAND.KA.left, HAND.KA.after], "วงเงิน"); eq(forbiddenIn(a), [], "คีย์ต้องห้าม");
  });

  // ═══════════════ S สรุปหน้าแรก (ก่อน G/B ที่เพิ่ม hold ให้ KH) ═══════════════
  section("S", "สรุปหน้าแรก portalHome (§6 · D6 · m12 · OQ-A21-7/8/9)");
  const sumOf = (v: Rec) => { const s0 = R(v.sales), c = R(v.commission); return { bookings: s0.bookings, pax: s0.pax, saleSatang: s0.saleSatang, nettedSatang: c.nettedSatang, linkSatang: c.linkSatang, travelledSatang: c.travelledSatang }; };
  const { creditLeftSatang: _cl, ...OWN_SUM } = HOME_OWNER; void _cl;
  await st("S-1", "[service] OWNER เดือนนี้: การจอง 5 · คน 9 · ยอดขาย 3,690,000 (พอร์ทัล + ลิงก์ · ไม่นับยกเลิก) · คอมฯ หักแล้ว 367,500 · ลิงก์ 105,000 (แยกบรรทัด) · เดินทางแล้ว 210,000 · ปีนี้ = เท่ากัน (สร้างวันนี้ทั้งหมด) · ADMIN = OWNER", async () => {
    needP("portalHome"); needFx();
    const m = V(await pin("portalHome", "KH", {}), "home"), y = V(await pin("portalHome", "KH", { period: "YEAR" }), "home ปี"), ad = V(await pin("portalHome", "KH", {}, "adm"), "home ADMIN");
    eq(sumOf(m), OWN_SUM, "เดือน"); eq(sumOf(y), OWN_SUM, "ปี"); eq(sumOf(ad), OWN_SUM, "ADMIN");
  });
  await st("S-2", "[service] SALES เห็นเฉพาะของตัวเอง (h2 · 1 · 1 · 410,000 · 52,500 · ลิงก์ 0 · เดินทางแล้ว 0) · เงิน: จองต่อได้อีก 11,768,325 เท่านั้น ไม่มี outstandingSatang/balanceSatang/dueDate (m12)", async () => {
    needP("portalHome"); needFx(); const v = V(await pin("portalHome", "KH", {}, "sal"), "home SALES");
    eq(sumOf(v), HOME_SALES, "SALES"); const mo = R(v.money); eq(mo.creditLeftSatang, HOME_OWNER.creditLeftSatang, "วงเงิน");
    eq(["outstandingSatang", "balanceSatang", "dueDate"].filter((k0) => mo[k0] !== undefined && mo[k0] !== null), [], "SALES เห็นยอดหนี้");
  });
  await st("S-3", "[service] ACCOUNTING: ยอดทั้งบัญชี (= OWNER) · ต้องทำ/เดินทางเร็ว ๆ นี้ = null หรือว่าง (ตาราง §3)", async () => {
    needP("portalHome"); needFx(); const v = V(await pin("portalHome", "KH", {}, "acct"), "home ACCOUNTING");
    eq(sumOf(v), OWN_SUM, "ACCOUNTING"); for (const k0 of ["todo", "upcoming"]) ok(v[k0] === null || v[k0] === undefined || (Array.isArray(v[k0]) && (v[k0] as unknown[]).length === 0), `${k0} ต้องว่าง: ${fmt(v[k0])}`);
  });
  await st("S-4", `[service] เดินทางเร็ว ๆ นี้ (วันนี้..+7 · ≤ 10 แถว): OWNER = [h4 รอบ ${TODAY3}] · SALES = [] · ต้องทำมี hold ค้างของ KH + คำขอ PENDING · ไม่มี PII ในผล (ชื่อ/เบอร์/อีเมลผู้จอง)`, async () => {
    needP("portalHome"); needFx(); const v = V(await pin("portalHome", "KH", {}), "home"), s0 = V(await pin("portalHome", "KH", {}, "sal"), "home SALES");
    const code = String((await bk(H.h4)).code);
    eq(asArr(v.upcoming).map((u) => u.code), [code], "upcoming OWNER"); ok(asArr(v.upcoming).length <= 10, "เกิน 10"); eq(asArr(s0.upcoming).map((u) => u.code), [], "upcoming SALES");
    const hs = asArr(v.todo).map((t) => t.holdId); ok(hs.includes(hTodo) && hs.includes(reqTodo), `todo: ${fmt(hs)}`);
    ok(!PII.test(JSON.stringify([v, s0])), "มี PII");
  });
  await st("S-5", "[service] เงินของ OWNER: จองต่อได้อีก = myMoney ทางเดิม (11,768,325) · ไม่มีใบแจ้งยอด ⇒ dueDate null (OQ-A21-9)", async () => {
    needP("portalHome"); needFx(); const mo = R(V(await pin("portalHome", "KH", {}), "home").money);
    eq([mo.creditLeftSatang, await oldMoneyLeft("KH")], [HOME_OWNER.creditLeftSatang, HOME_OWNER.creditLeftSatang], "วงเงิน"); ok(mo.dueDate === null || mo.dueDate === undefined, `dueDate: ${fmt(mo.dueDate)}`);
  });

  // ═══════════════ L ผลลิงก์ของฉัน ═══════════════
  section("L", "ผลลิงก์ของฉัน portalLinkResults (§5 ง · D6)");
  const stripAcc = (ls: Rec[]) => ls.map((l) => { const { agentAccountId: _a, ...rest } = l; void _a; return rest; });
  await st("L-1", "[service] OWNER ของ KH: ผล = linkResults ของร้านสำหรับบัญชีเดียวกัน ช่วงเดียวกัน (links ตัด agentAccountId · rows เท่ากันทุกช่อง)", async () => {
    needP("portalLinkResults"); needFx(); const shop = await shopLinkResults("KH", "2027-03-01", "2027-03-31");
    const v = V(await pin("portalLinkResults", "KH", { from: "2027-03-01", to: "2027-03-31" }), "portalLinkResults");
    eq(asArr(v.links), stripAcc(asArr(shop.links)), "links"); eq(asArr(v.rows), asArr(shop.rows), "rows");
  });
  await st("L-2", "[service] ไม่เห็นลิงก์ของบัญชีอื่น: ลิงก์ของ KA (ร้านเดียวกัน) และของ KHB (ร้าน B ตัวตนเดียวกัน) ไม่อยู่ในผลของ KH ที่ร้าน A · ที่ร้าน B เห็นเฉพาะ LKB", async () => {
    needP("portalLinkResults"); needFx();
    const a = asArr(V(await pin("portalLinkResults", "KH", { from: "2027-03-01", to: "2027-03-31" }), "A").links).map((l) => l.linkId);
    const b = asArr(V(await pin("portalLinkResults", "KH", { from: "2027-03-01", to: "2027-03-31" }, "own", SB), "B").links).map((l) => l.linkId);
    eq([a.sort(), b], [[LINK.LK1, LINK.LK2].sort(), [LINK.LKB]], "ลิงก์");
  });
  await st("L-3", "[service] SALES เห็นเฉพาะลิงก์ที่ salesUserId = ตัวเอง (LK2) · ACCOUNTING เห็นทั้งบัญชี", async () => {
    needP("portalLinkResults"); needFx(); const ids = async (tag: string) => asArr(V(await pin("portalLinkResults", "KH", { from: "2027-03-01", to: "2027-03-31" }, tag), tag).links).map((l) => l.linkId).sort();
    eq([await ids("sal"), await ids("acct")], [[LINK.LK2], [LINK.LK1, LINK.LK2].sort()], "บทบาท");
  });
  await st("L-4", "[service] ไม่มีทาง linkIds จากคำขอ (D6): ส่ง linkIds ของ KA ⇒ VALIDATION หรือผลไม่มีลิงก์นั้น · ส่ง linkId ของ KA ⇒ ไม่มีลิงก์ของ KA ในผล", async () => {
    needP("portalLinkResults"); needFx();
    const a = await pin("portalLinkResults", "KH", { linkIds: [LINK.LKA], from: "2027-03-01", to: "2027-03-31" });
    ok((a.ok === false && a.code === "VALIDATION") || (a.ok === true && !asArr(a.links).some((l) => l.linkId === LINK.LKA)), `linkIds: ${fmt(a)}`);
    const b = await pin("portalLinkResults", "KH", { linkId: LINK.LKA, from: "2027-03-01", to: "2027-03-31" });
    ok(!JSON.stringify(b).includes(LINK.LKA), `linkId บัญชีอื่น: ${fmt(b)}`);
  });

  // ═══════════════ G ประตู · แยกร้าน · บทบาท ═══════════════
  section("G", "ตัวห่อผูกร้านใน URL · ประตูเดียว · ช่องทาง · บทบาท · หน่วย (§3 · D2 · D5)");
  const G1_INPUT = (fk: string): Record<PortalFn, Rec> => ({
    portalHome: {}, portalCatalog: {}, portalAvailability: { productId: PRD.A.id, from: "2027-03-08", to: "2027-03-14", date: DEP_DATE }, portalQuote: { departureId: D1, pax: adultPax("A", 2) },
    portalHold: { departureId: D1, qty: 1, formKey: fk }, portalBook: bookIn("A", D1, 2, 718_150, fk), portalConfirm: { holdId: hTodo, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: fk },
    portalRelease: { holdId: hTodo }, portalCancelRequest: { requestId: "a21aqcnorequest" }, portalLinkResults: { from: "2027-03-01", to: "2027-03-31" },
  });
  await st("G-1", "[service] G1 ทุกตัวห่อ × (token มั่ว · token รูปถูกแต่ไม่มีจริง · หมดอายุ · ร้านไม่มี · ไม่ใช่สมาชิกร้าน B · บัญชี SUSPENDED · CLOSED · PENDING · สมาชิกปิด) ⇒ ผลเดียวกันทุกไบต์ = NOT_FOUND · ไม่เขียนฐาน · ตัวบวก: token ปกติ ⇒ portalHome ok", async () => {
    needP(...PORTAL_FNS); needFx(); const fk = formKey(); const inp = G1_INPUT(fk); const t = tok("KG");
    const th = String((AGS.mod?.agentAuthHash as AnyFn)("session", t));
    const ref: Record<string, Rec> = {}; for (const fn of PORTAL_FNS) ref[fn] = await pcall(fn, t, inp[fn], SNONE);
    for (const fn of PORTAL_FNS) codeR(ref[fn], "NOT_FOUND", `อ้างอิง ${fn}`);
    const before = [await activeHoldsOf(AGY.KG.acc), await bookingsOf(AGY.KG.acc), await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tA])];
    const bad: string[] = [];
    const run = async (label: string, token: string, slug = SA) => { for (const fn of PORTAL_FNS) { const r = await pcall(fn, token, inp[fn], slug); if (!isDeepStrictEqual(r, ref[fn])) bad.push(`${label}/${fn}: ${fmt(r).slice(0, 90)}`); } };
    await run("token มั่ว", "garbage"); await run("token ไม่มีจริง", randomBytes(32).toString("base64url")); await run("ไม่ใช่สมาชิก", t, SB);
    await q(`UPDATE "AgentSession" SET "expiresAt" = now() - interval '1 second', "idleExpiresAt" = now() - interval '2 second' WHERE "tokenHash" = $1`, [th]);
    try { await run("หมดอายุ", t); } finally { await q(`UPDATE "AgentSession" SET "expiresAt" = now() + interval '1 day', "idleExpiresAt" = now() + interval '1 day' WHERE "tokenHash" = $1`, [th]); }
    for (const s0 of ["SUSPENDED", "CLOSED", "PENDING"]) { await q(`UPDATE "AgentAccount" SET status = $2 WHERE id = $1`, [AGY.KG.acc, s0]); try { await run(s0, t); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KG.acc]); } }
    await q(`UPDATE "AgentAccountMember" SET active = false WHERE id = $1`, [AGY.KG.u.own.memberId]); try { await run("สมาชิกปิด", t); } finally { await q(`UPDATE "AgentAccountMember" SET active = true WHERE id = $1`, [AGY.KG.u.own.memberId]); }
    eq(bad, [], "ผลไม่เท่ากัน");
    eq([await activeHoldsOf(AGY.KG.acc), await bookingsOf(AGY.KG.acc), await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tA])], before, "เขียนฐาน");
    ok((await pcall("portalHome", t, {})).ok === true, "ตัวบวก");
  });
  await st("G-2", "[service] G2 ข้ามร้าน (D2 ทุก id): ผู้ใช้ KH (สมาชิกสองร้าน) ส่ง productId/departureId/holdId/requestId ของร้าน B ผ่าน shopSlug A ⇒ NOT_FOUND เท่ากับร้านไม่มี · hold/คำขอ B ไม่เปลี่ยน · ไม่มีถือ/จองใหม่ในร้าน B · ตัวบวก: ผ่าน shopSlug B ⇒ ok", async () => {
    needP(...PORTAL_FNS); needFx(); const t = tok("KH");
    const dB = await mkDep("B"); const hB = V(await call(AS("placeAgentHold"), actor("KH"), { departureId: dB, qty: 1, idempotencyKey: key("g2h") }, { now: new Date() }), "hold B");
    const rB = V(await call(AS("placeAgentHold"), actor("KH"), { departureId: await mkDep("BR"), qty: 1, idempotencyKey: key("g2r") }, { now: new Date() }), "คำขอ B"); ok(rB.status === "REQUESTED", fmt(rB));
    const fk = formKey();
    const cases: [PortalFn, Rec][] = [["portalAvailability", { productId: PRD.B.id, from: "2027-03-08", to: "2027-03-14", date: DEP_DATE }], ["portalQuote", { departureId: dB, pax: adultPax("B", 1) }], ["portalHold", { departureId: dB, qty: 1, formKey: fk }],
      ["portalBook", bookIn("B", dB, 1, 359_075, fk)], ["portalConfirm", { holdId: hB.holdId, pax: adultPax("B", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: formKey() }], ["portalRelease", { holdId: hB.holdId }],
      ["portalCancelRequest", { requestId: rB.requestId }], ["portalRelease", { holdId: rB.holdId }]];
    const snapB = async () => [await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tB]), await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tB]), (await holdRow(String(hB.holdId))).status, (await q<Rec>(`SELECT status FROM "AgentRequest" WHERE id = $1`, [rB.requestId]))[0]?.status];
    const before = await snapB(); const bad: string[] = [];
    for (const [fn, inp] of cases) { const ref = await pcall(fn, t, inp, SNONE); const r = await pcall(fn, t, inp, SA); if (!(r.ok === false && r.code === "NOT_FOUND" && isDeepStrictEqual(r, ref))) bad.push(`${fn}: ${fmt(r).slice(0, 100)}`); }
    eq(bad, [], "ข้ามร้านไม่ถูกปฏิเสธ"); eq(await snapB(), before, "ร้าน B เปลี่ยน");
    eq((await pcall("portalQuote", t, { departureId: dB, pax: adultPax("B", 1) }, SB)).ok, true, "ตัวบวกร้าน B");
    V(await call(AS("releaseAgentHold"), actor("KH"), { holdId: hB.holdId }, { now: new Date() }), "ปล่อย"); V(await call(AS("cancelAgentRequest"), actor("KH"), { requestId: rB.requestId }, { now: new Date() }), "ถอน");
  });
  await st("G-3", "[service] G3 ช่องทาง = AGENT_PORTAL เสมอ: portalHold ส่ง channel AGENT_API ⇒ VALIDATION หรือ hold.channel = AGENT_PORTAL · การจองจาก portalBook channel = AGENT_PORTAL", async () => {
    needP("portalHold", "portalBook", "portalRelease"); needFx();
    const r = await pin("portalHold", "KQ", { departureId: D1, qty: 1, formKey: formKey(), channel: "AGENT_API" });
    if (r.ok === true) { eq((await holdRow(String(r.holdId))).channel, "AGENT_PORTAL", "hold.channel"); V(await pin("portalRelease", "KQ", { holdId: r.holdId }), "ปล่อย"); } else codeR(r, "VALIDATION", "channel จากคำขอ");
    const b = V(await pin("portalBook", "KQ", bookIn("A", D1, 1, 359_075)), "portalBook"); eq((await bk(String(b.bookingId))).channel, "AGENT_PORTAL", "booking.channel");
  });
  await st("G-4", "[service] G4 ACCOUNTING: ที่ว่าง/ราคา ok · ถือ/จอง/ยืนยัน/ปล่อย/ถอนคำขอ ⇒ FORBIDDEN · ไม่เขียนฐาน", async () => {
    needP(...PORTAL_FNS); needFx(); const before = [await activeHoldsOf(AGY.KH.acc), await bookingsOf(AGY.KH.acc)];
    ok((await pin("portalAvailability", "KH", { productId: PRD.A.id, from: "2027-03-08", to: "2027-03-14", date: DEP_DATE }, "acct")).ok === true, "ที่ว่าง"); ok((await pin("portalQuote", "KH", { departureId: D1, pax: adultPax("A", 1) }, "acct")).ok === true, "ราคา");
    const fk = formKey(); const bad: string[] = [];
    for (const [fn, inp] of [["portalHold", { departureId: D1, qty: 1, formKey: fk }], ["portalBook", bookIn("A", D1, 1, 359_075, fk)], ["portalConfirm", { holdId: hTodo, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: formKey() }], ["portalRelease", { holdId: hTodo }], ["portalCancelRequest", { requestId: String((await q<Rec>(`SELECT id FROM "AgentRequest" WHERE "holdId" = $1`, [reqTodo]))[0]?.id ?? "") }]] as [PortalFn, Rec][]) {
      const r = await pin(fn, "KH", inp, "acct"); if (!(r.ok === false && r.code === "FORBIDDEN")) bad.push(`${fn}: ${fmt(r).slice(0, 90)}`);
    }
    eq(bad, [], "ACCOUNTING"); eq([await activeHoldsOf(AGY.KH.acc), await bookingsOf(AGY.KH.acc)], before, "เขียนฐาน");
  });
  await st("G-5", "[service] G4 OWNER/ADMIN/SALES ถือ + ปล่อยผ่านพอร์ทัลได้ (ตาราง §3)", async () => {
    needP("portalHold", "portalRelease"); needFx();
    for (const tag of ["own", "adm", "sal"]) { const r = V(await pin("portalHold", "KH", { departureId: D1, qty: 1, formKey: formKey() }, tag), `ถือ ${tag}`); eq(r.status, "HELD", tag); V(await pin("portalRelease", "KH", { holdId: r.holdId }, tag), `ปล่อย ${tag}`); }
  });
  await st("G-6", "[service] G5 หน่วยนอก unitIds (KA รับ uA · สินค้า A2 อยู่ uA2) ⇒ ที่ว่าง/ราคา/ถือ = NOT_FOUND ทุกไบต์เท่ากับ id ที่ไม่มีจริง · แค็ตตาล็อกไม่มี A2", async () => {
    needP("portalAvailability", "portalQuote", "portalHold", "portalCatalog"); needFx(); const d2 = await mkDep("A2");
    const pair = async (fn: PortalFn, real: Rec, fake: Rec) => { const a = await pin(fn, "KA", real), b = await pin(fn, "KA", fake); codeR(a, "NOT_FOUND", fn); eq(a, b, `${fn} ไม่เท่ากับไม่มีจริง`); };
    await pair("portalAvailability", { productId: PRD.A2.id, from: "2027-03-08", to: "2027-03-14", date: DEP_DATE }, { productId: "a21aqcnoproduct", from: "2027-03-08", to: "2027-03-14", date: DEP_DATE });
    await pair("portalQuote", { departureId: d2, pax: adultPax("A2", 1) }, { departureId: "a21aqcnodeparture", pax: adultPax("A2", 1) });
    const fk = formKey(); await pair("portalHold", { departureId: d2, qty: 1, formKey: fk }, { departureId: "a21aqcnodeparture", qty: 1, formKey: fk });
    const c = V(await pin("portalCatalog", "KA", {}), "แค็ตตาล็อก"); ok(!asArr(c.items).some((x) => x.productId === PRD.A2.id), "มี A2");
  });
  await st("G-7", "[service] ประตูอ่านใหม่ทุกคำขอ (ไม่แคช): KG portalHome ok → ระงับ ⇒ NOT_FOUND → คืน ACTIVE ⇒ ok", async () => {
    needP("portalHome"); needFx(); ok((await pin("portalHome", "KG", {})).ok === true, "ก่อน");
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KG.acc]);
    try { codeR(await pin("portalHome", "KG", {}), "NOT_FOUND", "ระงับ"); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KG.acc]); }
    ok((await pin("portalHome", "KG", {})).ok === true, "หลังคืน");
  });

  // ═══════════════ P 3 ตัวเลข · ราคา · VM ═══════════════
  section("P", "3 ตัวเลข (§2 · §7 · D1 · D3 · D4 · m3 m4 m6 m7)");
  const qIn = (dep: string, qty: number, prod = "A") => ({ departureId: dep, pax: adultPax(prod, qty) });
  await st("P-1", "[service] ก PCT 15% 2 ผู้ใหญ่ (KA): numbers = เก็บ 820,000 · ส่งร้าน 718,150 · ฉันได้ 105,000 · คอมฯ 105,000 · VAT คอมฯ 0 · หัก 3,150 · เก็บแทน 120,000 · วงเงิน 6,370,000 → 5,651,850 · expectedRemit 718,150 · bookable", async () => {
    needP("portalQuote"); needFx(); const v = V(await pin("portalQuote", "KA", qIn(D1, 2)), "quote"); const n = nums(v);
    eq(numsOf(n), handOf(HAND.KA), "3 ตัวเลข"); eq([n.creditLeftSatang, n.creditLeftAfterSatang, v.expectedRemitSatang, v.bookable, v.blockReason ?? null], [6_370_000, 5_651_850, 718_150, true, null], "วงเงิน");
  });
  let DPA = "";
  await st("P-2", "[service] ข ราคาต่อหัวในรายการ (KA · วันเดียว 2027-03-11): perAdult = 410,000 · 359,075 · 52,500 · 52,500 · 0 · 1,575 · 60,000 · รอบนอกวันที่เลือกไม่มีราคา · ไม่มี publicLeft", async () => {
    needP("portalAvailability"); needFx(); DPA = DPA || (await mkDep("A", { date: "2027-03-11" })); const dOther = await mkDep("A", { date: "2027-03-13" });
    const v = V(await pin("portalAvailability", "KA", { productId: PRD.A.id, from: "2027-03-11", to: "2027-03-14", date: "2027-03-11" }), "availability");
    const it = asArr(v.items); const sel = it.find((x) => x.slotId === DPA), oth = it.find((x) => x.slotId === dOther);
    ok(sel && oth, `ไม่มีรอบ: ${fmt(it.map((x) => x.slotId))}`); eq(numsOf(R(sel?.perAdult)), handOf(HAND.KA1), "ต่อหัว"); ok(oth?.perAdult === null || oth?.perAdult === undefined, "รอบอื่นมีราคา");
    eq(forbiddenIn(v), [], "คีย์ต้องห้าม");
  });
  await st("P-3", "[service] ค FIXED 50,000/ที่นั่ง (KF): numbers = 820,000 · 723,000 · 100,000 · 100,000 · 0 · 3,000 · 120,000 · วงเงิน 6,370,000 → 5,647,000", async () => {
    needP("portalQuote"); needFx(); const n = nums(V(await pin("portalQuote", "KF", qIn(D1, 2)), "quote"));
    eq(numsOf(n), handOf(HAND.KF), "3 ตัวเลข"); eq([n.creditLeftSatang, n.creditLeftAfterSatang], [6_370_000, 5_647_000], "วงเงิน");
  });
  const bookCheck = async (k0: string, h: Hand, charge: [string, number][], what: string) => {
    const dq = await mkDep("A"); const qv = V(await pin("portalQuote", k0, qIn(dq, 2)), `${what} quote`);
    const r = V(await pin("portalBook", k0, bookIn("A", dq, 2, num(qv.expectedRemitSatang))), `${what} book`);
    const b = await bk(String(r.bookingId));
    eq(snapNums(b), numsOf(nums(qv)), `${what} quote = snapshot`); eq(snapNums(b), handOf(h), `${what} snapshot = มือ`);
    eq(sortSet(await ledgerOf(String(r.bookingId))), sortSet(charge), `${what} สมุด`);
    eq((await q<Rec>(`SELECT "settleMode", status, "commissionSatang" FROM "AgentCommission" WHERE "bookingId" = $1`, [r.bookingId])).map((x) => [x.settleMode, x.status, num(x.commissionSatang)]), [["NETTED", "PENDING", h.C]], `${what} คอมฯ`);
    eq([r.status, r.remitSatang, r.creditLeftSatang, await oldMoneyLeft(k0), b.channel, b.agentRef], ["CONFIRMED", h.R, h.after, h.after, "AGENT_PORTAL", "PTD-2291"], `${what} ผล`);
  };
  await st("P-4", "[service] P2 ก จองจริงผ่าน portalBook (KA): snapshot = portalQuote ทุกช่อง = มือ · สมุด CHARGE 700,000 / PT 120,000 / COMMISSION_NETTED −105,000 / WHT_GROSSUP 3,150 · คอมฯ settleMode NETTED (PENDING) 105,000 · วงเงินเหลือ 5,651,850 (ผล + myMoney) · agentRef", async () => { needP("portalQuote", "portalBook"); needFx(); await bookCheck("KA", HAND.KA, CHARGE_KA, "ก"); });
  await st("P-5", "[service] P2 ค จองจริง FIXED (KF): snapshot = quote = มือ (723,000) · สมุด −100,000 / 3,000 · วงเงินเหลือ 5,647,000", async () => { needP("portalQuote", "portalBook"); needFx(); await bookCheck("KF", HAND.KF, CHARGE_KF, "ค"); });
  await st("P-6", "[service] จ BLOCK_NEW ใช้ไป 14,500,000 (KE · m6): quote วงเงิน 500,000 → −218,150 · portalBook ⇒ CREDIT_LIMIT + holdId · ไม่มีการจอง · hold ACTIVE คงอยู่ (OQ-A21-3) · portalRelease ปล่อยได้ ⇒ RELEASED", async () => {
    needP("portalQuote", "portalBook", "portalRelease"); needFx(); const n = nums(V(await pin("portalQuote", "KE", qIn(D1, 2)), "quote"));
    eq([n.creditLeftSatang, n.creditLeftAfterSatang, n.remitToShopSatang], [500_000, -218_150, 718_150], "วงเงิน");
    const r = await pin("portalBook", "KE", bookIn("A", D1, 2, 718_150)); codeR(r, "CREDIT_LIMIT", "จ");
    eq([await bookingsOf(AGY.KE.acc), await activeHoldsOf(AGY.KE.acc)], [0, 1], "ฐาน"); ok(typeof r.holdId === "string", `ผลไม่มี holdId: ${fmt(r)}`);
    eq((await holdRow(String(r.holdId))).status, "ACTIVE", "hold"); V(await pin("portalRelease", "KE", { holdId: r.holdId }), "ปล่อย"); eq((await holdRow(String(r.holdId))).status, "RELEASED", "หลังปล่อย");
  });
  await st("P-7", "[service] จ′ WARN_ONLY (KW): portalBook สำเร็จ CONFIRMED · warning CREDIT_LIMIT_EXCEEDED · creditLeftSatang −218,150", async () => {
    needP("portalBook"); needFx(); const r = V(await pin("portalBook", "KW", bookIn("A", D1, 2, 718_150)), "จ′");
    eq([r.status, r.warning, r.creditLeftSatang], ["CONFIRMED", "CREDIT_LIMIT_EXCEEDED", -218_150], "ผล");
  });
  await st("P-8", "[service] ฉ PAY_NOW (KP): quote ตัวเลข ก แต่ creditLeft/creditLeftAfter = null · portalBook ⇒ status HOLD · remit 718,150 · ไม่มีแถวสมุดของการจอง (A1.5 §1.2)", async () => {
    needP("portalQuote", "portalBook"); needFx(); const n = nums(V(await pin("portalQuote", "KP", qIn(D1, 2)), "quote"));
    eq(numsOf(n), handOf(HAND.KP), "3 ตัวเลข"); eq([n.creditLeftSatang ?? null, n.creditLeftAfterSatang ?? null], [null, null], "ไม่มีวงเงิน");
    const r = V(await pin("portalBook", "KP", bookIn("A", D1, 2, 718_150)), "ฉ"); eq([r.status, r.remitSatang], ["HOLD", 718_150], "ผล"); eq(await ledgerOf(String(r.bookingId)), [], "สมุด");
  });
  // ORACLE-EDIT A2.1a (ผู้เขียนข้อสอบ · มติผู้คุม รอบ 3 P-9): ถอดกรณี KM (บัตร COMMISSION_PCT + minSellMinor ที่ฟิกซ์เจอร์แทรกตรง) — สถานะนี้สร้างผ่านบริการไม่ได้:
  //   rates-core.ts:277 ปฏิเสธ PCT/FIXED + minSell (MODE_VALUE_MISMATCH) · :436 ระดับ PCT ไม่ส่ง minSell · พิสูจน์ด้วยบริการจริงที่ P-9b (createAgentRateCard + upsertAgentRate)
  //   KN/KK คงเดิม
  await st("P-9", "[service] D1 สินค้า NET (KN) / MARKUP (KK): portalQuote bookable false · blockReason NET_NOT_YET · NET/MARKUP เก็บลูกค้า = null (m4) · portalBook ⇒ VALIDATION NET_NOT_YET · ไม่ถือ ไม่จอง [ORACLE-EDIT A2.1a: ถอดกรณี KM → P-9b]", async () => {
    needP("portalQuote", "portalBook"); needFx(); const bad: string[] = [];
    for (const k0 of ["KN", "KK"]) {
      const v = await pin("portalQuote", k0, qIn(D1, 2)); if (!(v.ok === true && v.bookable === false && v.blockReason === "NET_NOT_YET")) bad.push(`${k0} quote ${fmt(v).slice(0, 100)}`);
      if (k0 !== "KM" && v.ok === true && nums(v).collectFromCustomerSatang !== null) bad.push(`${k0} เก็บลูกค้า ${fmt(nums(v).collectFromCustomerSatang)}`);
      const r = await pin("portalBook", k0, bookIn("A", D1, 2, R_NET)); if (!(r.ok === false && r.code === "VALIDATION" && String(reasonOf(r)) === "NET_NOT_YET")) bad.push(`${k0} book ${fmt(r).slice(0, 100)}`);
      if ((await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [AGY[k0].acc])) !== 0 || (await bookingsOf(AGY[k0].acc)) !== 0) bad.push(`${k0} เขียนฐาน`);
    }
    eq(bad, [], "D1");
  });
  await st("P-9b", "[service] ตัวควบคุมแทนกรณี KM (ORACLE-EDIT A2.1a · มติรอบ 3): บริการไม่ยอมให้สร้างบัตร COMMISSION_PCT ที่มี minSell — upsertAgentRate PCT 15% + minSellMinor ⇒ VALIDATION MODE_VALUE_MISMATCH (สร้างใหม่ และแก้แถวเดิมด้วย id) · FIXED + minSell ⇒ ปฏิเสธเช่นกัน · ตัวบวก: PCT ไม่มี minSell ⇒ ok · NET + minSell ⇒ ok · ฐานไม่มีแถว PCT/FIXED ที่มี minSell จากบริการ", async () => {
    needFx(); const ctx = shopCtx();
    const mk = async (name: string) => { const c = V(await call(AG("createAgentRateCard"), ctx, { owner: { kind: "AGENT", agentAccountId: AGY.KM.acc }, name, validFrom: "2026-01-01" }), `createAgentRateCard ${name}`); const card = R(c.card); ok(typeof card.id === "string", fmt(c)); return { id: String(card.id), version: num(card.version) }; };
    const up = (card: { id: string; version: number }, rate: Rec) => call(AG("upsertAgentRate"), ctx, { cardId: card.id, expectedVersion: card.version, rate: { productKind: "TRIP", productId: PRD.A.id, ...rate } });
    const c1 = await mk(`qc-p9b-${hex(2)}`);
    const pctMin = await up(c1, { mode: "COMMISSION_PCT", valueBp: 1_500, minSellMinor: 430_000 }); codeR(pctMin, "VALIDATION", "PCT + minSell", "MODE_VALUE_MISMATCH");
    const fixMin = await up(c1, { mode: "COMMISSION_FIXED", valueMinor: 50_000, minSellMinor: 430_000 }); codeR(fixMin, "VALIDATION", "FIXED + minSell", "MODE_VALUE_MISMATCH");
    const pos = V(await up(c1, { mode: "COMMISSION_PCT", valueBp: 1_500 }), "ตัวบวก PCT ไม่มี minSell"); const rate = R(pos.rate); const c1v = { id: c1.id, version: num(R(pos.card).version) };
    const edit = await up(c1v, { id: rate.id, mode: "COMMISSION_PCT", valueBp: 1_500, minSellMinor: 430_000 }); codeR(edit, "VALIDATION", "แก้แถวเดิม + minSell", "MODE_VALUE_MISMATCH");
    const c2 = await mk(`qc-p9b-net-${hex(2)}`);
    V(await up(c2, { mode: "NET", valueMinor: 300_000, minSellMinor: 430_000 }), "ตัวบวก NET + minSell");
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentRate" WHERE "rateCardId" = ANY($1::text[]) AND mode IN ('COMMISSION_PCT','COMMISSION_FIXED') AND "minSellMinor" IS NOT NULL`, [[c1.id, c2.id]]), 0, "แถวคอมฯ ที่มี minSell จากบริการ");
  });
  await st("P-10", "[service] m7 ราคาเฉพาะรอบ 385,000 (KQ): quote 890,000/777,965/115,500/3,465 = snapshot ของการจองจริง ทุกช่อง", async () => {
    needP("portalQuote", "portalBook"); needFx(); ok(DPRICE, "ไม่มีรอบราคาเฉพาะ (PC-8)");
    const qv = V(await pin("portalQuote", "KQ", qIn(DPRICE, 2)), "quote"); eq(numsOf(nums(qv)), handOf(HAND.DEP), "quote = มือ");
    const r = V(await pin("portalBook", "KQ", bookIn("A", DPRICE, 2, num(qv.expectedRemitSatang))), "book"); eq(snapNums(await bk(String(r.bookingId))), numsOf(nums(qv)), "snapshot");
  });
  await st("P-12", "[service] P4 ร้านเก็บเงินเอง (KS · SHOP_COLLECTS): portalBook ⇒ รหัส+เหตุเดียวกับทางเดิม confirmAgentBooking (A1.5 · SHOP_COLLECTS_A18) · ไม่มีการจอง", async () => {
    needP("portalBook"); needFx(); const old = await oldConfirm("KS", "own", await fxHold(D1, AGY.KS.acc, 2), "A", 2, 718_150); ok(old.ok === false, `ทางเดิมไม่ปฏิเสธ: ${fmt(old)}`);
    const r = await pin("portalBook", "KS", bookIn("A", D1, 2, 718_150)); eq([r.ok, r.code, reasonOf(r) ?? null], [false, old.code, reasonOf(old) ?? null], "รหัส"); eq(await bookingsOf(AGY.KS.acc), 0, "การจอง");
  });
  const allCatalog = async (k0: string): Promise<{ pages: Rec[][]; cursors: unknown[] }> => {
    const pages: Rec[][] = [], cursors: unknown[] = []; let cur: unknown = undefined;
    for (let i = 0; i < 6; i++) { const v = V(await pin("portalCatalog", k0, cur ? { cursor: cur } : {}), "แค็ตตาล็อก"); pages.push(asArr(v.items)); cursors.push(v.nextCursor ?? null); cur = v.nextCursor; if (!cur) break; }
    return { pages, cursors };
  };
  await st("P-13", "[service] P4 แค็ตตาล็อก (KA): ไม่มี LIVEABOARD (USD) / DRAFT / หน่วยอื่น · มีราชา A · ไม่มีราคาในรายการ", async () => {
    needP("portalCatalog"); needFx(); const ids = (await allCatalog("KA")).pages.flat().map((x) => x.productId);
    ok(ids.includes(PRD.A.id), "ไม่มี A"); eq(["LV", "DR", "A2"].filter((k0) => ids.includes(PRD[k0].id)), [], "สินค้าที่ห้ามขึ้น");
  });
  await st("P-14", "[service] D4 portalQuote ไม่ถือ/ไม่เขียนฐาน (TripHold · TripBooking · AuditLog · สมุด · ตัวนับรอบ เท่าเดิม) · m9 รอบที่ปิดขาย (CLOSED) ⇒ ไม่ ok", async () => {
    needP("portalQuote"); needFx();
    const snap = async () => [await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tA]), await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]), await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [tA]), await countOf(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "tenantId" = $1`, [tA]), JSON.stringify(await q(`SELECT held, sold, reserved, version FROM "TripDeparture" WHERE id = $1`, [D1]))];
    const before = await snap(); for (let i = 0; i < 3; i++) V(await pin("portalQuote", "KA", qIn(D1, 2)), "quote"); eq(await snap(), before, "เขียนฐาน");
    const dc = await mkDep("A", { status: "CLOSED" }); ok((await pin("portalQuote", "KA", qIn(dc, 2))).ok !== true, "รอบปิดยังได้ราคา");
  });

  // ═══════════════ B จองแทนลูกค้า ═══════════════
  section("B", "จองแทนลูกค้า portalBook (§5 · D4 · D5 · m1 · m8 · OQ-A21-3)");
  await st("B-1", "[service] B1 ยืนยันคีย์ฟอร์มเดิม 20 ครั้งพร้อมกัน (KB1) ⇒ การจองเดียว · ผลสำเร็จทุกตัว bookingId เดียวกัน (ที่ล้มได้แค่ BUSY) · สมุดชุดเดียว Σ 718,150 · hold แปลงเป็นการจอง 1 · ค่าคงที่เขียว", async () => {
    needP("portalBook"); needFx(); const dq = await mkDep("A"); const inp = bookIn("A", dq, 2, 718_150);
    const rs = await withTimer(Promise.all(Array.from({ length: 20 }, () => pin("portalBook", "KB1", inp))), 120_000, "B1");
    const oks = rs.filter((r) => r.ok === true); const ids = [...new Set(oks.map((r) => r.bookingId))];
    ok(oks.length >= 1 && ids.length === 1, `bookingId: ${fmt(ids)}`); eq(rs.filter((r) => r.ok !== true && r.code !== "BUSY").map((r) => r.code), [], "ล้มนอก BUSY");
    eq(await bookingsOf(AGY.KB1.acc), 1, "การจอง"); eq(sortSet(await ledgerOf(String(ids[0]))), sortSet(CHARGE_KA), "สมุด");
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [AGY.KB1.acc]), 1, "hold");
  });
  await st("B-3a", "[service] B3 (ก) ระงับก่อนส่งคำขอ (KS3a) ⇒ NOT_FOUND ทุกไบต์เท่ากับร้านไม่มี · ไม่ถือ ไม่จอง", async () => {
    needP("portalBook"); needFx(); await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KS3a.acc]);
    const inp = bookIn("A", D1, 2, 718_150); const ref = await pcall("portalBook", tok("KS3a"), inp, SNONE), r = await pin("portalBook", "KS3a", inp);
    codeR(r, "NOT_FOUND", "ระงับก่อน"); eq(r, ref, "ไบต์"); eq([await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [AGY.KS3a.acc]), await bookingsOf(AGY.KS3a.acc)], [0, 0], "ฐาน");
  });
  await st("B-3b", "[service] B3 (ข) ระงับแทรกหลังประตูก่อนยืนยัน (trigger ควบคุมตอนแทรก hold · KS3b) ⇒ AGENT_SUSPENDED · ไม่มีการจอง · hold คงอยู่ ACTIVE", async () => {
    needP("portalBook"); needFx(); await armSuspendTrigger(AGY.KS3b.acc); let r: Rec = {};
    try { r = await pin("portalBook", "KS3b", bookIn("A", D1, 2, 718_150)); } finally { await disarm(); }
    codeR(r, "AGENT_SUSPENDED", "ระงับแทรก"); eq([await bookingsOf(AGY.KS3b.acc), await activeHoldsOf(AGY.KS3b.acc)], [0, 1], "ฐาน");
  });
  await st("B-3c", "[service] B3 (ค) D5 จองสำเร็จ → ร้านระงับบัญชี → ส่งคำขอเดิมซ้ำ (คีย์ฟอร์มเดิม) ⇒ ok duplicated true bookingId เดิม (ไม่ใช่ NOT_FOUND) · การจองยังมี 1 · คีย์ฟอร์มใหม่หลังระงับ ⇒ NOT_FOUND", async () => {
    needP("portalBook"); needFx(); const inp = bookIn("A", D1, 2, 718_150); const a = V(await pin("portalBook", "KS3c", inp), "ครั้งแรก");
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KS3c.acc]);
    const b = await pin("portalBook", "KS3c", inp); eq([b.ok, b.duplicated, b.bookingId], [true, true, a.bookingId], "ผลเดิม"); eq(await bookingsOf(AGY.KS3c.acc), 1, "การจอง");
    codeR(await pin("portalBook", "KS3c", { ...inp, formKey: formKey() }), "NOT_FOUND", "คีย์ใหม่");
  });
  await st("B-4", `[service] B4 ราคาเปลี่ยนระหว่างดู→ยืนยัน (KQ · สินค้า PX ผู้ใหญ่ 350,000 → 360,000): quote 718,150 · portalBook ด้วย 718,150 ⇒ PRICE_CHANGED · ไม่มีการจอง · hold คงอยู่ · quote ใหม่ = ${R_PRICE_CHANGED.toLocaleString("en-US")}`, async () => {
    needP("portalQuote", "portalBook", "portalRelease"); needFx(); const dx = await mkDep("PX");
    const qv = V(await pin("portalQuote", "KQ", qIn(dx, 2, "PX")), "quote"); eq(qv.expectedRemitSatang, 718_150, "ก่อน");
    const before = await bookingsOf(AGY.KQ.acc);
    await q(`UPDATE "TripPrice" SET "amountMinor" = 360000 WHERE "productId" = $1 AND "paxTypeId" = $2 AND "departureId" IS NULL`, [PRD.PX.id, PRD.PX.pt.ADULT]);
    try {
      const r = await pin("portalBook", "KQ", bookIn("PX", dx, 2, 718_150)); codeR(r, "PRICE_CHANGED", "ราคาเปลี่ยน"); eq(await bookingsOf(AGY.KQ.acc), before, "การจอง");
      ok(typeof r.holdId === "string" && (await holdRow(String(r.holdId))).status === "ACTIVE", `hold: ${fmt(r)}`);
      eq(nums(V(await pin("portalQuote", "KQ", qIn(dx, 2, "PX")), "quote ใหม่")).remitToShopSatang, R_PRICE_CHANGED, "ราคาใหม่");
      V(await pin("portalRelease", "KQ", { holdId: r.holdId }), "ปล่อย");
    } finally { await q(`UPDATE "TripPrice" SET "amountMinor" = $3 WHERE "productId" = $1 AND "paxTypeId" = $2 AND "departureId" IS NULL`, [PRD.PX.id, PRD.PX.pt.ADULT, ADULT]); }
  });
  await st("B-5", "[service] ต้องขอก่อน (สินค้า R): portalBook ⇒ ok status REQUESTED + requestId · ไม่มีการจอง · AgentRequest PENDING · portalCancelRequest ⇒ CANCELLED · hold RELEASED", async () => {
    needP("portalBook", "portalCancelRequest"); needFx(); const before = await bookingsOf(AGY.KQ.acc);
    const r = V(await pin("portalBook", "KQ", bookIn("R", await mkDep("R"), 1, 359_075)), "คำขอ"); eq(r.status, "REQUESTED", "สถานะ"); ok(typeof r.requestId === "string", `requestId: ${fmt(r)}`);
    eq(await bookingsOf(AGY.KQ.acc), before, "การจอง"); eq((await q<Rec>(`SELECT status FROM "AgentRequest" WHERE id = $1`, [r.requestId]))[0]?.status, "PENDING", "คำขอ");
    V(await pin("portalCancelRequest", "KQ", { requestId: r.requestId }), "ถอน"); eq((await q<Rec>(`SELECT status FROM "AgentRequest" WHERE id = $1`, [r.requestId]))[0]?.status, "CANCELLED", "หลังถอน");
  });
  await st("B-6", "[service] ถือที่อย่างเดียว (portalHold) ⇒ HELD ไม่มีการจอง · ยืนยันภายหลัง (portalConfirm) ⇒ CONFIRMED ส่งร้าน 718,150 · คีย์ hold ในฐานมี pbh_<คีย์ฟอร์ม> (m1)", async () => {
    needP("portalHold", "portalConfirm"); needFx(); const fk = formKey(); const before = await bookingsOf(AGY.KQ.acc);
    const h = V(await pin("portalHold", "KQ", { departureId: D1, qty: 2, formKey: fk }), "ถือ"); eq([h.status, await bookingsOf(AGY.KQ.acc)], ["HELD", before], "ถือ");
    ok(String((await holdRow(String(h.holdId))).idempotencyKey ?? "").includes(`pbh_${fk}`), `คีย์ hold: ${fmt((await holdRow(String(h.holdId))).idempotencyKey)}`);
    const c = V(await pin("portalConfirm", "KQ", { holdId: h.holdId, pax: adultPax("A", 2), booker: BOOKER, expectedRemitSatang: 718_150, formKey: formKey() }), "ยืนยัน"); eq([c.status, c.remitSatang], ["CONFIRMED", 718_150], "ยืนยัน");
  });
  await st("B-7", "[service] คีย์ฟอร์มผิดรูป (มี ':' · 21 ตัว · ว่าง) ⇒ VALIDATION · ไม่ถือ", async () => {
    needP("portalBook"); needFx(); const before = await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [AGY.KQ.acc]);
    for (const fk of ["abc:defghijklmnopqrstuv", formKey().slice(0, 21), ""]) codeR(await pin("portalBook", "KQ", bookIn("A", D1, 2, 718_150, fk)), "VALIDATION", `คีย์ ${JSON.stringify(fk)}`);
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [AGY.KQ.acc]), before, "ถือ");
  });
  await st("B-8", "[service] m8 คีย์ฟอร์มเดิมแต่คำขอต่าง (หลังสำเร็จ · 1 ผู้ใหญ่ 359,075) ⇒ IDEMPOTENCY_CONFLICT · ไม่มีการจองที่สอง", async () => {
    needP("portalBook"); needFx(); const fk = formKey(); V(await pin("portalBook", "KQ", bookIn("A", D1, 2, 718_150, fk)), "ครั้งแรก"); const n = await bookingsOf(AGY.KQ.acc);
    codeR(await pin("portalBook", "KQ", bookIn("A", D1, 1, 359_075, fk)), "IDEMPOTENCY_CONFLICT", "ต่างคำขอ"); eq(await bookingsOf(AGY.KQ.acc), n, "การจอง");
  });
  await st("B-9", "[service] แข่งกันถือที่สุดท้าย: รอบจุ 2 · KC1 และ KC2 portalBook 2 ผู้ใหญ่พร้อมกัน ⇒ สำเร็จ 1 ไม่สำเร็จ 1 · sold 2 held 0 · ค่าคงที่เขียว", async () => {
    needP("portalBook"); needFx(); const d = await mkDep("A", { capacity: 2 });
    const rs = await withTimer(Promise.all(["KC1", "KC2"].map((k0) => pin("portalBook", k0, bookIn("A", d, 2, 718_150)))), 90_000, "B9");
    eq(rs.map((r) => r.ok === true).sort(), [false, true], "ผล"); const dr = await depRow(d); eq([num(dr.sold), num(dr.held)], [2, 0], "ตัวนับ");
  });
  await st("B-10", "[service] ข้อความผิดพลาดของตัวห่อ (ทุกผลล้มที่เก็บได้): message ไทยไม่ว่าง · ไม่มี id ภายใน (บัญชี/ร้าน/ผู้ใช้) · เห็น ≥ 5 รหัสต่างกัน", () => {
    needP("portalBook"); needFx(); const fails = OUT.map((o) => o.r).filter((r) => r.ok === false); const ids = [tA, tB, ...Object.values(AGY).flatMap((a) => [a.acc, a.idn, ...Object.values(a.u).map((u) => u.userId)])];
    const bad = fails.filter((r) => typeof r.message !== "string" || !/[฀-๿]/.test(String(r.message)) || ids.some((x) => String(r.message).includes(x)));
    eq(bad.map((r) => fmt(r).slice(0, 80)), [], "ข้อความ"); ok(new Set(fails.map((r) => r.code)).size >= 5, `รหัสที่เห็น: ${fmt([...new Set(fails.map((r) => r.code))])}`);
  });
  await st("P-11", "[service] P3 สแกนคีย์ต้องห้ามทุกชั้นของผลตัวห่อทุกครั้งที่เรียก (priceTrace refId rateSource publicLeft priceSource policySnapshot cost* tenantId identityId agentUserId agentAccountId · W22) + ไม่มี PII ผู้จอง · ต้องเคยเรียก home/catalog/availability/quote/book/linkResults สำเร็จ", () => {
    needP(...PORTAL_FNS); const okFns = new Set(OUT.filter((o) => o.r.ok === true).map((o) => o.fn));
    const miss = (["portalHome", "portalCatalog", "portalAvailability", "portalQuote", "portalBook", "portalLinkResults"] as PortalFn[]).filter((f) => !okFns.has(f)); eq(miss, [], "ยังไม่เคยสำเร็จ");
    const bad = OUT.map((o) => [o.fn, forbiddenIn(o.r)] as const).filter(([, f]) => f.length).map(([fn, f]) => `${fn}:${f.join(",")}`); eq([...new Set(bad)], [], "คีย์ต้องห้าม");
    eq(OUT.filter((o) => PII.test(JSON.stringify(o.r))).map((o) => o.fn), [], "PII");
  });

  // ═══════════════ R rate limit อ่าน ═══════════════
  section("R", "ถัง rate อ่าน (§4 · m2) [ชั่วคราว: ชื่อคีย์ถัง]");
  const avIn = { productId: PRD.A?.id ?? "", from: "2027-03-08", to: "2027-03-14", date: DEP_DATE };
  await st("R-1", "[service] [ชั่วคราว] ถังสมาชิก `agency:portal:read:<tenant>:<acc>:<member>` เต็ม 600 ⇒ portalAvailability ของสมาชิกนั้น RATE_LIMITED (retryAfterSec > 0) · สมาชิกอื่นของบัญชีเดียวกันยังผ่าน", async () => {
    needP("portalAvailability"); needFx(); const a = AGY.KR; await bucketAt(`agency:portal:read:${tA}:${a.acc}:${a.u.sal.memberId}`, 600);
    const r = await pin("portalAvailability", "KR", avIn, "sal"); codeR(r, "RATE_LIMITED", "สมาชิก"); ok(num(r.retryAfterSec ?? R(r.details).retryAfterSec) > 0, `retryAfterSec: ${fmt(r)}`);
    ok((await pin("portalAvailability", "KR", avIn, "own")).ok === true, "สมาชิกอื่น");
  });
  await st("R-2", "[service] [ชั่วคราว] ถังบัญชี `agency:portal:read:<tenant>:<acc>` เต็ม 2,000 ⇒ ทุกสมาชิกของบัญชี RATE_LIMITED · บัญชีอื่นยังผ่าน", async () => {
    needP("portalAvailability"); needFx(); await bucketAt(`agency:portal:read:${tA}:${AGY.KR.acc}`, 2_000);
    codeR(await pin("portalAvailability", "KR", avIn, "own"), "RATE_LIMITED", "บัญชี"); ok((await pin("portalAvailability", "KA", avIn)).ok === true, "บัญชีอื่น");
  });

  // ═══════════════ Q ภาระ · แบ่งหน้า ═══════════════
  section("Q", "ภาระคิวรี/แบ่งหน้า (§4 · ใบให้เพดาน ≤ 20 ต่อหน้า · เวลา p95 = หนี้ ไม่ใช่ด่าน)");
  await st("Q-1", "[service] แค็ตตาล็อก KA 25 รายการ ⇒ หน้าแรก 20 + nextCursor · หน้าสอง 5 + nextCursor null · รวมสองหน้า = ชุดที่ต้องเห็นพอดี (ไม่ซ้ำ ไม่ขาด)", async () => {
    needP("portalCatalog"); needFx(); const { pages, cursors } = await allCatalog("KA");
    eq(pages.map((p) => p.length), [20, 5], "ขนาดหน้า"); ok(typeof cursors[0] === "string" && cursors[1] === null, `cursor: ${fmt(cursors)}`);
    eq(pages.flat().map((x) => String(x.productId)).sort(), [...ELIGIBLE_A].sort(), "ชุดสินค้า");
  });
  await st("Q-2", "ℹ️ [service] วัดภาระ (ข้อมูล · ไม่ใช่ด่าน): จำนวนคิวรี + เวลา p95 ของ portalHome / portalCatalog / portalAvailability (KA 5 รอบ) — เป้า ก ≤ 800 มิลลิวิ · ข ≤ 1.5 วิ (เกิน = หนี้)", async () => {
    needP("portalHome", "portalCatalog", "portalAvailability"); needFx(); const out: string[] = [];
    for (const [fn, k0, inp] of [["portalHome", "KH", {}], ["portalCatalog", "KA", {}], ["portalAvailability", "KA", avIn]] as [PortalFn, string, Rec][]) {
      const ms: number[] = []; let qs = 0;
      for (let i = 0; i < 5; i++) { QLOG.length = 0; QLOGGING = true; const t0 = Date.now(); try { await pin(fn, k0, inp); } finally { QLOGGING = false; } ms.push(Date.now() - t0); qs = Math.max(qs, QLOG.length); }
      ms.sort((a, b) => a - b); out.push(`${fn} p95≈${ms[ms.length - 1]}ms คิวรีสูงสุด ${qs}`);
    }
    INFO.push(`Q-2: ${out.join(" · ")}`);
  });

  // ═══════════════ X รอบตรวจซ้ำของผู้เขียนข้อสอบ (หลังโค้ด 48da856ba · มติรอบ 3) ═══════════════
  // ข้อตรึงการตัดสินใจนอกใบของผู้สร้าง (wo-notes ข้อ 1 · 3 — ผู้คุมรับทั้งหมด) + ช่องโหว่ที่ผู้เขียนข้อสอบลองเอง · ทุกข้อใช้รอบ/บัญชีของตัวเองเท่าที่ทำได้
  section("X", "ตรวจซ้ำ: ตรึงการตัดสินใจของผู้สร้าง · ช่องโหว่ข้ามร้าน/คีย์ฟอร์ม/ยอดปลอม/แข่งวงเงิน/ระงับกลางทาง/ถัง rate/3 ตัวเลขผู้ใหญ่+เด็ก+รายการเสริม");
  const holdsOfAcc = (acc: string) => countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [acc]);
  const reqRow = async (id: string) => (await q<Rec>(`SELECT * FROM "AgentRequest" WHERE id = $1`, [id]))[0] ?? {};
  const FAKE_DEP = "a21aqcnodeparture", FAKE_HOLD = "a21aqcnohold", FAKE_REQ = "a21aqcnorequest";
  /** บัญชีขณะรัน (ร้าน A) + ผู้ใช้ตามบทบาท + ล็อกอินจริง */
  const mkRunAgency = async (k0: string, roles: [string, string][], o: { unitIds?: string[]; limit?: number; action?: string } = {}) => {
    await mkAgency(k0, tA, { balance: 0, ...(o.unitIds ? { unitIds: o.unitIds } : {}) });
    await setV(tA, credit(AGY[k0].acc, o.limit ?? 2_000_000_000, o.action ?? "BLOCK_NEW"));
    for (const [tag, role] of roles) { await mkAgUser(k0, tag, role); await loginAs(AGY[k0].u[tag]); }
    return AGY[k0];
  };

  await st("F-4b", "[service] F-4 ขณะรัน (ORACLE-EDIT A2.1a): ส่ง agentAccountId (ของ KA) + tenantId (ร้าน B) ปนในอินพุตของตัวห่อทุกตัวด้วย token ของ KQ ⇒ VALIDATION (อินพุต strict) หรือไม่มีผล (ไม่มีข้อมูล/แถวของ KA · hold/การจองเป็นของ KQ)", async () => {
    needP(...PORTAL_FNS); needFx(); const t = tok("KQ"); const inp = G1_INPUT(formKey()); const bad: string[] = [];
    const before = [await holdsOfAcc(AGY.KA.acc), await bookingsOf(AGY.KA.acc)];
    for (const fn of PORTAL_FNS) {
      const r = await pcall(fn, t, { ...inp[fn], agentAccountId: AGY.KA.acc, tenantId: tB });
      if (r.ok === false && ["VALIDATION", "NOT_FOUND"].includes(String(r.code))) continue;
      if (JSON.stringify(r).includes(AGY.KA.acc) || r.ok !== true) { bad.push(`${fn}: ${fmt(r).slice(0, 100)}`); continue; }
      if (typeof r.holdId === "string" && (await holdRow(String(r.holdId))).agentAccountId !== AGY.KQ.acc) bad.push(`${fn}: hold ไม่ใช่ของ KQ`);
      if (typeof r.bookingId === "string" && (await bk(String(r.bookingId))).agentAccountId !== AGY.KQ.acc) bad.push(`${fn}: การจองไม่ใช่ของ KQ`);
    }
    eq(bad, [], "รับ agentAccountId/tenantId จากอินพุต"); eq([await holdsOfAcc(AGY.KA.acc), await bookingsOf(AGY.KA.acc)], before, "แถวของ KA เปลี่ยน");
  });

  await st("X-1", "[service] ตรึง wo-notes ข้อ 1 (ACCOUNTING · บทบาทก่อน id): ตัวห่อเขียนทั้ง 5 ตัว (hold/book/confirm/release/cancelRequest) ⇒ FORBIDDEN · id จริงกับ id ปลอม (และอินพุตเสีย) ได้ผลเท่ากันทุกไบต์ · ไม่เขียนฐาน · ตัวบวก: ACCOUNTING ดูที่ว่าง (portalAvailability) ok", async () => {
    needP(...PORTAL_FNS); needFx(); const fk = formKey();
    const reqId = String((await q<Rec>(`SELECT id FROM "AgentRequest" WHERE "holdId" = $1`, [reqTodo]))[0]?.id ?? "");
    const pairs: [PortalFn, Rec, Rec][] = [
      ["portalHold", { departureId: D1, qty: 1, formKey: fk }, { departureId: FAKE_DEP, qty: 1, formKey: fk }],
      ["portalBook", bookIn("A", D1, 1, 359_075, fk), { ...bookIn("A", D1, 1, 359_075, fk), departureId: FAKE_DEP }],
      ["portalConfirm", { holdId: hTodo, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: fk }, { holdId: FAKE_HOLD, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: fk }],
      ["portalRelease", { holdId: hTodo }, { holdId: FAKE_HOLD }],
      ["portalCancelRequest", { requestId: reqId }, { requestId: FAKE_REQ }]];
    const before = [await holdsOfAcc(AGY.KH.acc), await activeHoldsOf(AGY.KH.acc), await bookingsOf(AGY.KH.acc), (await reqRow(reqId)).status];
    const bad: string[] = [];
    for (const [fn, real, fake] of pairs) {
      const a = await pin(fn, "KH", real, "acct"), b = await pin(fn, "KH", fake, "acct"), c = await pin(fn, "KH", { junk: 1 }, "acct");
      if (!(a.ok === false && a.code === "FORBIDDEN")) bad.push(`${fn} จริง: ${fmt(a).slice(0, 90)}`);
      if (!isDeepStrictEqual(a, b) || !isDeepStrictEqual(a, c)) bad.push(`${fn} ไบต์ต่าง: ${fmt([a, b, c]).slice(0, 160)}`);
    }
    eq(bad, [], "ACCOUNTING"); eq([await holdsOfAcc(AGY.KH.acc), await activeHoldsOf(AGY.KH.acc), await bookingsOf(AGY.KH.acc), (await reqRow(reqId)).status], before, "เขียนฐาน");
    ok((await pin("portalAvailability", "KH", { productId: PRD.A.id, from: "2027-03-08", to: "2027-03-14", date: DEP_DATE }, "acct")).ok === true, "ตัวบวก ACCOUNTING ดูที่ว่าง");
  });

  /** รหัส+เหตุของทางเดิมสำหรับร้านเก็บเอง (KS) — ยืนยัน hold ดิบด้วย confirmAgentBooking แล้วปล่อยคืน */
  const shopCollectsOld = async (): Promise<[unknown, unknown]> => {
    const h = await fxHold(await mkDep("A"), AGY.KS.acc, 2); const old = await oldConfirm("KS", "own", h, "A", 2, 718_150); ok(old.ok === false, `ทางเดิมไม่ปฏิเสธ: ${fmt(old)}`);
    V(await call(AS("releaseAgentHold"), actor("KS"), { holdId: h }, { now: new Date() }), "ปล่อย hold ดิบของ KS");
    return [old.code, reasonOf(old) ?? null];
  };
  /** ถือผ่านทางเดิม (agent-sell · ไม่ผ่านพอร์ทัล) — ทางเดิมไม่ยอม ⇒ hold ดิบ (สถานะเดียวกับ hold ที่ทางเดิมสร้าง) */
  const oldHold = async (k0: string, dep: string, qty: number): Promise<{ holdId: string; via: string }> => {
    const r = await call(AS("placeAgentHold"), actor(k0), { departureId: dep, qty, idempotencyKey: key("oh") }, { now: new Date() });
    if (r.ok === true && r.status === "HELD") return { holdId: String(r.holdId), via: "placeAgentHold" };
    return { holdId: await fxHold(dep, AGY[k0].acc, qty), via: `hold ดิบ (ทางเดิมตอบ ${fmt(r).slice(0, 60)})` };
  };
  await st("X-2", "[service] ตรึง wo-notes ข้อ 3 (มติรอบ 2 ข้อ 6): portalHold ของบัญชีร้านเก็บเอง (KS · SHOP_COLLECTS) ⇒ รหัส+เหตุเดียวกับทางเดิม · ปฏิเสธก่อนถือ (ไม่มี hold ใหม่ · held ของรอบไม่ขยับ)", async () => {
    needP("portalHold"); needFx(); const [code, reason] = await shopCollectsOld(); const d = await mkDep("A");
    const n0 = await holdsOfAcc(AGY.KS.acc); const r = await pin("portalHold", "KS", { departureId: d, qty: 2, formKey: formKey() });
    eq([r.ok, r.code, reasonOf(r) ?? null], [false, code, reason], "รหัส"); eq([await holdsOfAcc(AGY.KS.acc), num((await depRow(d)).held)], [n0, 0], "hold ค้าง");
  });
  await st("X-3", "[service] ตรึง wo-notes ข้อ 3 ทางอ้อม: hold ที่ถือผ่านทางเดิม (agent-sell ไม่ผ่านพอร์ทัล) ของบัญชี NET (KN) / MARKUP (KK) ⇒ portalConfirm = VALIDATION NET_NOT_YET · ของร้านเก็บเอง (KS) ⇒ รหัส+เหตุเดียวกับทางเดิม · ไม่มีการจอง · hold เดิมไม่ถูกแปลง", async () => {
    needP("portalConfirm"); needFx(); const [code, reason] = await shopCollectsOld(); const bad: string[] = []; const via: string[] = [];
    for (const [k0, exp] of [["KN", ["VALIDATION", "NET_NOT_YET"]], ["KK", ["VALIDATION", "NET_NOT_YET"]], ["KS", [code, reason]]] as [string, unknown[]][]) {
      const d = await mkDep("A"); const h = await oldHold(k0, d, 2); via.push(`${k0}:${h.via}`); const b0 = await bookingsOf(AGY[k0].acc);
      const r = await pin("portalConfirm", k0, { holdId: h.holdId, pax: adultPax("A", 2), booker: BOOKER, expectedRemitSatang: k0 === "KS" ? 718_150 : R_NET, formKey: formKey() });
      if (!isDeepStrictEqual([r.ok, r.code, reasonOf(r) ?? null], [false, ...exp])) bad.push(`${k0}: ${fmt(r).slice(0, 110)}`);
      if ((await bookingsOf(AGY[k0].acc)) !== b0 || (await holdRow(h.holdId)).status !== "ACTIVE" || (await holdRow(h.holdId)).bookingId) bad.push(`${k0}: เขียนฐาน`);
      await call(AS("releaseAgentHold"), actor(k0), { holdId: h.holdId }, { now: new Date() });
    }
    INFO.push(`X-3: วิธีถือทางเดิม ${via.join(" · ")}`); eq(bad, [], "ยืนยันผ่านพอร์ทัล");
  });

  await st("X-4", "[service] ข้ามร้าน (ผู้ใช้ KH สมาชิกสองร้าน · token เดียว): hold ร้าน B ไม่อยู่ใน todo ของ shopSlug A (อยู่ใน B) · การจองของ KHB (ร้าน B · เดินทางวันนี้+3) ไม่อยู่ใน upcoming ของ A (อยู่ใน B) · linkId ร้าน B (LKB) ผ่าน shopSlug A ⇒ ไม่มีในผล", async () => {
    needP("portalHome", "portalLinkResults"); needFx(); const t = tok("KH");
    const hB = V(await call(AS("placeAgentHold"), actor("KH"), { departureId: await mkDep("B"), qty: 1, idempotencyKey: key("x4h") }, { now: new Date() }), "hold ร้าน B");
    const bB = await oldBook("KHB", "own", await mkDep("B", { date: TODAY3 }), "B", 2, 718_150); const codeB = String((await bk(bB)).code);
    try {
      const a = V(await pcall("portalHome", t, {}, SA), "home A"), b = V(await pcall("portalHome", t, {}, SB), "home B");
      const todo = (v: Rec) => asArr(v.todo).map((x) => x.holdId), up = (v: Rec) => asArr(v.upcoming).map((x) => x.code);
      // รหัสการจองนับต่อร้าน (รหัสเดียวกันมีได้ในร้าน A กับ B) ⇒ เทียบกับชุดการจองของบัญชีในร้านนั้นเอง ไม่เทียบรหัสข้ามร้าน
      const codesOf = async (tenant: string, acc: string) => new Set((await q<{ code: string }>(`SELECT b.code FROM "TripBooking" b LEFT JOIN "AgentLink" l ON l.id = b."linkId" WHERE b."tenantId" = $1 AND (b."agentAccountId" = $2 OR l."agentAccountId" = $2)`, [tenant, acc])).map((r) => r.code));
      const mineA = await codesOf(tA, AGY.KH.acc);
      eq([todo(a).includes(hB.holdId), todo(b).includes(hB.holdId), up(b).includes(codeB)], [false, true, true], "todo A|B · upcoming B");
      eq(up(a).filter((c) => !mineA.has(String(c))), [], "upcoming ของร้าน A มีรหัสที่ไม่ใช่การจองของ KH ร้าน A");
      const nA = await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND "travelDate" BETWEEN $3::date AND ($3::date + 7) AND status NOT IN ('CANCELLED','EXPIRED')`, [tA, AGY.KH.acc, ymdBkk(Date.now())]);
      eq(up(a).length, Math.min(nA, 10), "จำนวนแถว upcoming ร้าน A = การจองของ KH ร้าน A ในช่วง (ไม่มีแถวร้าน B ปน)");
      INFO.push(`X-4: รหัสการจองของ KHB ร้าน B (${codeB}) ${mineA.has(codeB) ? "ซ้ำกับรหัสการจองของ KH ในร้าน A (รหัสนับต่อร้าน)" : "ไม่ซ้ำกับร้าน A"}`);
      const l = await pcall("portalLinkResults", t, { from: "2027-03-01", to: "2027-03-31", linkId: LINK.LKB }, SA); ok(!JSON.stringify(l).includes(LINK.LKB), `linkId ร้าน B: ${fmt(l)}`);
    } finally { await call(AS("releaseAgentHold"), actor("KH"), { holdId: hB.holdId }, { now: new Date() }); }
  });
  await st("X-5", "[db] ตัวตนเดียว 2 บัญชีในร้านเดียวกัน: ฐานไม่ยอม (@@unique tenantId+identityId) ⇒ ประตูเลือกบัญชีผิดไม่ได้ · ตัวบวก: ตัวตนเดียวกันในร้านอื่น (KHB) แทรกได้อยู่แล้ว", async () => {
    needFx(); let err = "";
    try { await insertRow("AgentAccount", { id: rid("accdup"), tenantId: tA, identityId: AGY.KH.idn, kind: "AGENT", code: `QDUP${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: TIER[tA], partyId: rid("party"), unitIds: [uA], legalName: `${IDN_MARK} dup`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() }); }
    catch (e) { err = errMsg(e); }
    ok(/unique|duplicate|23505/i.test(err), `ฐานยอมบัญชีที่สองของตัวตนเดียวกันในร้านเดียว: ${err || "แทรกสำเร็จ"}`); eq(AGY.KHB.idn, AGY.KH.idn, "ตัวบวก");
  });
  await st("X-6", "[service] ข้ามบัญชีในร้านเดียวกัน: KQ ส่ง holdId ของ KA (ปล่อย/ยืนยัน) · requestId ของ KH (ถอน) ⇒ NOT_FOUND ทุกไบต์เท่ากับ id ปลอม · hold/คำขอเดิมไม่เปลี่ยน · REQUESTED hold ของตัวเอง ⇒ portalConfirm ไม่ ok ไม่มีการจอง", async () => {
    needP("portalRelease", "portalConfirm", "portalCancelRequest", "portalHold"); needFx();
    const hA = await fxHold(await mkDep("A"), AGY.KA.acc, 1); const reqId = String((await q<Rec>(`SELECT id FROM "AgentRequest" WHERE "holdId" = $1`, [reqTodo]))[0]?.id ?? "");
    const cf = (holdId: string) => ({ holdId, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: formKey() });
    const bad: string[] = [];
    for (const [fn, real, fake] of [["portalRelease", { holdId: hA }, { holdId: FAKE_HOLD }], ["portalConfirm", cf(hA), cf(FAKE_HOLD)], ["portalCancelRequest", { requestId: reqId }, { requestId: FAKE_REQ }]] as [PortalFn, Rec, Rec][]) {
      const a = await pin(fn, "KQ", real), b = await pin(fn, "KQ", fake); if (!(a.ok === false && a.code === "NOT_FOUND" && isDeepStrictEqual(a, b))) bad.push(`${fn}: ${fmt([a, b]).slice(0, 140)}`);
    }
    eq(bad, [], "ข้ามบัญชี"); eq([(await holdRow(hA)).status, (await reqRow(reqId)).status], ["ACTIVE", "PENDING"], "ของเดิม");
    await call(AS("releaseAgentHold"), actor("KA"), { holdId: hA }, { now: new Date() });
    const rq = V(await pin("portalHold", "KQ", { departureId: await mkDep("R"), qty: 1, formKey: formKey() }), "ถือสินค้าต้องขอก่อน"); eq(rq.status, "REQUESTED", "สถานะ");
    const b0 = await bookingsOf(AGY.KQ.acc); const c = await pin("portalConfirm", "KQ", { holdId: rq.holdId, pax: adultPax("R", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: formKey() });
    ok(c.ok !== true, `ยืนยัน hold ที่ยังรออนุมัติได้: ${fmt(c)}`); eq(await bookingsOf(AGY.KQ.acc), b0, "การจอง");
    if (typeof rq.requestId === "string") await pin("portalCancelRequest", "KQ", { requestId: rq.requestId });
  });

  await st("X-7", "[service] expectedRemitSatang ปลอม: ติดลบ · ทศนิยม · เกิน safe integer · เกิน int4 · สตริง · NaN · Infinity · null ⇒ VALIDATION ก่อนถือ (ไม่มี hold ใหม่) · ต่ำ/สูงกว่า 1 สตางค์ หรือ 0 ⇒ PRICE_CHANGED + holdId · ไม่มีการจอง · hold ค้าง ACTIVE ตามสัญญา (OQ-A21-3) ปล่อยได้", async () => {
    needP("portalBook", "portalRelease"); needFx(); const d = await mkDep("A"); const bad: string[] = [];
    const h0 = await holdsOfAcc(AGY.KQ.acc), b0 = await bookingsOf(AGY.KQ.acc);
    for (const v of [-1, 718_150.5, Number.MAX_SAFE_INTEGER + 2, 2 ** 31, "718150", Number.NaN, Number.POSITIVE_INFINITY, null]) {
      const r = await pin("portalBook", "KQ", { ...bookIn("A", d, 2, 0), expectedRemitSatang: v }); if (!(r.ok === false && r.code === "VALIDATION")) bad.push(`${String(v)}: ${fmt(r).slice(0, 90)}`);
    }
    eq(bad, [], "ค่าเสีย"); eq([await holdsOfAcc(AGY.KQ.acc), await bookingsOf(AGY.KQ.acc)], [h0, b0], "ค่าเสียเขียนฐาน");
    for (const v of [718_149, 718_151, 0]) {
      const r = await pin("portalBook", "KQ", bookIn("A", d, 2, v));
      if (!(r.ok === false && r.code === "PRICE_CHANGED" && typeof r.holdId === "string")) { bad.push(`${v}: ${fmt(r).slice(0, 110)}`); continue; }
      if ((await holdRow(String(r.holdId))).status !== "ACTIVE") bad.push(`${v}: hold ไม่ ACTIVE`);
      if (!(await pin("portalRelease", "KQ", { holdId: r.holdId })).ok) bad.push(`${v}: ปล่อยไม่ได้`);
    }
    eq(bad, [], "ยอดผิด"); eq(await bookingsOf(AGY.KQ.acc), b0, "การจอง");
    // ข้อมูล: ส่งยอดผิดแล้วแก้ยอดด้วยคีย์ฟอร์มเดิม
    const fk = formKey(); const r1 = await pin("portalBook", "KQ", bookIn("A", d, 2, 718_149, fk)); const r2 = await pin("portalBook", "KQ", bookIn("A", d, 2, 718_150, fk));
    INFO.push(`X-7: ยอดผิด→แก้ยอด คีย์ฟอร์มเดิม: ครั้งแรก ${String(r1.code ?? r1.status)} · ครั้งสอง ${r2.ok === true ? `ok ${String(r2.status)} hold เดิม ${String(r2.holdId === r1.holdId)}` : String(r2.code)}`);
    if (r2.ok !== true && typeof r1.holdId === "string") await pin("portalRelease", "KQ", { holdId: r1.holdId });
  });

  await st("X-8", "[service] คีย์ฟอร์มเดียวกันข้ามบัญชี (KA · KQ ร้านเดียวกัน) และข้ามร้าน (KH@A · KH@B) ⇒ การจองแยกกัน ของบัญชี/ร้านของตัวเอง (ไม่ได้ผลของอีกฝ่าย) · คีย์เดิมเนื้อใหม่ก่อนยืนยัน (ถือ 1 แล้วจอง 2) / ต่างรอบหลังสำเร็จ ⇒ ไม่ ok ไม่มีการจองเพิ่ม", async () => {
    needP("portalBook", "portalHold", "portalRelease"); needFx(); const fk = formKey(); const d = await mkDep("A");
    const a = V(await pin("portalBook", "KA", bookIn("A", d, 1, 359_075, fk)), "KA"), b = V(await pin("portalBook", "KQ", bookIn("A", d, 1, 359_075, fk)), "KQ");
    ok(a.bookingId !== b.bookingId && b.duplicated === false, `ข้ามบัญชีได้ผลเดิม: ${fmt([a, b])}`);
    eq([(await bk(String(a.bookingId))).agentAccountId, (await bk(String(b.bookingId))).agentAccountId], [AGY.KA.acc, AGY.KQ.acc], "เจ้าของการจอง");
    const fk2 = formKey(); const xa = V(await pin("portalBook", "KH", bookIn("A", await mkDep("A"), 1, 359_075, fk2)), "KH@A"), xb = V(await pin("portalBook", "KH", bookIn("B", await mkDep("B"), 1, 359_075, fk2), "own", SB), "KH@B");
    ok(xa.bookingId !== xb.bookingId && xb.duplicated === false, `ข้ามร้านได้ผลเดิม: ${fmt([xa, xb])}`);
    eq([(await bk(String(xa.bookingId))).tenantId, (await bk(String(xb.bookingId))).tenantId], [tA, tB], "ร้านของการจอง");
    const fk3 = formKey(); const d3 = await mkDep("A"); const h = V(await pin("portalHold", "KQ", { departureId: d3, qty: 1, formKey: fk3 }), "ถือ 1"); const n3 = await bookingsOf(AGY.KQ.acc);
    const c = await pin("portalBook", "KQ", bookIn("A", d3, 2, 718_150, fk3)); ok(c.ok !== true, `คีย์เดิมเนื้อใหม่ (ถือ 1 → จอง 2) สำเร็จ: ${fmt(c)}`); eq(await bookingsOf(AGY.KQ.acc), n3, "การจอง");
    eq(num((await depRow(d3)).held), 1, "held ของรอบ"); await pin("portalRelease", "KQ", { holdId: h.holdId });
    const e = await pin("portalBook", "KQ", bookIn("A", await mkDep("A"), 1, 359_075, fk)); ok(!(e.ok === true && e.bookingId === b.bookingId), `คีย์เดิมต่างรอบได้การจองเดิม: ${fmt(e)}`); ok(e.ok !== true, `คีย์เดิมต่างรอบสำเร็จ: ${fmt(e)}`);
  });
  await st("X-9", "[service] ℹ️ คีย์ฟอร์มเดียวกันจากสมาชิกสองคนของบัญชีเดียวกัน (KH OWNER แล้ว SALES · เนื้อเดียวกัน): ไม่มีการจองที่สอง (ผลซ้ำ duplicated ของการจองเดิม หรือ IDEMPOTENCY_CONFLICT — รายงานว่าเป็นแบบไหน)", async () => {
    needP("portalBook"); needFx(); const fk = formKey(); const inp = bookIn("A", await mkDep("A"), 1, 359_075, fk);
    const a = V(await pin("portalBook", "KH", inp), "OWNER"); const n = await bookingsOf(AGY.KH.acc); const b = await pin("portalBook", "KH", inp, "sal");
    eq(await bookingsOf(AGY.KH.acc), n, "การจองที่สอง");
    ok((b.ok === true && b.duplicated === true && b.bookingId === a.bookingId) || (b.ok === false && ["IDEMPOTENCY_CONFLICT", "NOT_FOUND"].includes(String(b.code))), `ผลของสมาชิกคนที่สอง: ${fmt(b)}`);
    INFO.push(`X-9: สมาชิก SALES ส่งคีย์ฟอร์มเดียวกับ OWNER ⇒ ${b.ok === true ? `ได้ผลเดิมของ OWNER (bookingId/code ของ OWNER · duplicated true)` : String(b.code)} — ผู้คุมตัดสินว่ารับได้ไหม (คีย์ = บัญชี ไม่ใช่ผู้ใช้ · idemKeyFor ag:<บัญชี>:)`);
  });

  await st("X-10", "[service] แข่งวงเงิน: บัญชี KY (CREDIT 1,500,000 · BLOCK_NEW) 3 สมาชิก (OWNER/ADMIN/SALES) ดูราคาแล้วแต่ละคน 'เหลือพอ' (หลังจอง 781,850 ≥ 0) · จอง 2 ผู้ใหญ่ (718,150) พร้อมกัน ⇒ สำเร็จ ≤ 2 · Σ ส่งร้าน ≤ วงเงิน · ที่ล้ม = CREDIT_LIMIT (หรือ BUSY) · วงเงินเหลือ = 1,500,000 − Σ · สมุดตรง (ตัวตรวจค่าคงที่)", async () => {
    needP("portalQuote", "portalBook"); needFx(); const ky = await mkRunAgency("KY", [["own", "OWNER"], ["adm", "ADMIN"], ["sal", "SALES"]], { limit: 1_500_000 });
    const d = await mkDep("A"); const tags = ["own", "adm", "sal"];
    for (const tag of tags) { const n = nums(V(await pin("portalQuote", "KY", qIn(d, 2), tag), `quote ${tag}`)); eq([n.creditLeftSatang, n.creditLeftAfterSatang], [1_500_000, 781_850], `ก่อนจอง ${tag}`); }
    const rs = await withTimer(Promise.all(tags.map((tag) => pin("portalBook", "KY", bookIn("A", d, 2, 718_150), tag))), 90_000, "X-10");
    const oks = rs.filter((r) => r.ok === true); const fails = rs.filter((r) => r.ok !== true);
    ok(oks.length >= 1 && oks.length <= 2, `สำเร็จ ${oks.length}: ${fmt(rs)}`); eq(fails.filter((r) => !["CREDIT_LIMIT", "BUSY"].includes(String(r.code))).map((r) => r.code), [], "ล้มนอก CREDIT_LIMIT/BUSY");
    const sum = num((await q<{ s: number }>(`SELECT COALESCE(sum("netToShopSatang"),0)::bigint AS s FROM "TripBooking" WHERE "agentAccountId" = $1`, [ky.acc]))[0]?.s);
    ok(sum <= 1_500_000, `Σ ส่งร้าน ${sum} เกินวงเงิน`); eq(sum, oks.length * 718_150, "Σ"); eq(await oldMoneyLeft("KY"), 1_500_000 - sum, "วงเงินเหลือ");
    INFO.push(`X-10: แข่ง 3 สมาชิก ⇒ สำเร็จ ${oks.length} · ล้ม ${fails.map((r) => r.code).join(",")}`);
    for (const r of fails) if (typeof r.holdId === "string") await pin("portalRelease", "KY", { holdId: r.holdId });
  });

  await st("X-11", "[service] ระงับกลางทาง: (ก) สมาชิก ADMIN ของ KH ถือแล้วถูกปิดสมาชิกก่อนยืนยัน ⇒ portalConfirm NOT_FOUND ทุกไบต์เท่ากับร้านไม่มี · ไม่มีการจอง · hold คงอยู่ (ข) บัญชี KG ดูราคาแล้วถูกระงับก่อนจอง ⇒ portalBook NOT_FOUND (ไม่มีผลเดิม) · ไม่ถือ · ตัวอ่านทุกตัว NOT_FOUND · คืนสถานะแล้ว ok", async () => {
    needP(...PORTAL_FNS); needFx();
    const h = V(await pin("portalHold", "KH", { departureId: await mkDep("A"), qty: 1, formKey: formKey() }, "adm"), "ถือ ADMIN"); const b0 = await bookingsOf(AGY.KH.acc);
    const cin = { holdId: h.holdId, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: formKey() };
    await q(`UPDATE "AgentAccountMember" SET active = false WHERE id = $1`, [AGY.KH.u.adm.memberId]);
    try { const ref = await pcall("portalConfirm", tok("KH", "adm"), cin, SNONE); const r = await pin("portalConfirm", "KH", cin, "adm"); codeR(r, "NOT_FOUND", "สมาชิกปิด"); eq(r, ref, "ไบต์"); }
    finally { await q(`UPDATE "AgentAccountMember" SET active = true WHERE id = $1`, [AGY.KH.u.adm.memberId]); }
    eq([await bookingsOf(AGY.KH.acc), (await holdRow(String(h.holdId))).status], [b0, "ACTIVE"], "หลังสมาชิกปิด"); await pin("portalRelease", "KH", { holdId: h.holdId }, "adm");
    const d = await mkDep("A"); V(await pin("portalQuote", "KG", qIn(d, 2)), "quote KG"); const hk0 = await holdsOfAcc(AGY.KG.acc);
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KG.acc]); const bad: string[] = [];
    try {
      codeR(await pin("portalBook", "KG", bookIn("A", d, 2, 718_150)), "NOT_FOUND", "จองหลังระงับ");
      for (const fn of ["portalHome", "portalCatalog", "portalAvailability", "portalQuote", "portalLinkResults"] as PortalFn[]) { const r = await pin(fn, "KG", G1_INPUT(formKey())[fn]); if (!(r.ok === false && r.code === "NOT_FOUND")) bad.push(fn); }
    } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KG.acc]); }
    eq(bad, [], "ตัวอ่านหลังระงับ"); eq(await holdsOfAcc(AGY.KG.acc), hk0, "ถือหลังระงับ"); ok((await pin("portalQuote", "KG", qIn(d, 2))).ok === true, "คืนสถานะ");
  });

  await st("X-12", `[service] upcoming/todo ไม่มีของคนอื่น: รอบวันนี้+3 มีการจองของ KQ (เอเจนซี่อื่น) + การจองหน้าเว็บสาธารณะไม่มีลิงก์ ⇒ upcoming ของ KH (OWNER) มี h4 ไม่มีสองใบนั้น · ทุกแถวเป็นการจองของบัญชี KH (agentAccountId หรือลิงก์ของ KH) · todo ทุก holdId เป็น hold ACTIVE ของ KH ร้าน A`, async () => {
    needP("portalHome"); needFx(); const dS = await mkDep("A", { date: TODAY3 });
    const bQ = await oldBook("KQ", "own", dS, "A", 2, 718_150);
    const ckey = ck(); const quote: Rec = { lines: [lineOf("A", dS, 2)] }; const qt = V(await call(T("quoteTrips"), pubCtx(ckey), quote), "quoteTrips PUBLIC"); const basketToken = randomBytes(24).toString("base64url");
    const hp = V(await call(T("holdTrips"), pubCtx(ckey), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("ph"), basketToken }), "holdTrips PUBLIC");
    const cp = await call(T("confirmTrips"), pubCtx(ckey), { holdIds: hp.holdIds, basketId: hp.basketId, basketToken, quote, quoteId: qt.quoteId, idempotencyKey: key("pc"), booker: { name: "ผู้จอง สาธารณะ ทดสอบ", phone: `06${String(Date.now() % 100_000_000).padStart(8, "0")}` }, pay: { method: "PAY_NOW" } });
    const bP = String(asArr(cp.value)[0]?.bookingId ?? ""); ok(cp.ok === true && bP, `confirmTrips: ${fmt(cp)}`);
    const bL = await linkBook(dS, LINK.LK1);
    const v = V(await pin("portalHome", "KH", {}), "home"); const codes = asArr(v.upcoming).map((u) => String(u.code));
    const [cQ, cP, cL, c4] = await Promise.all([bQ, bP, bL, H.h4].map(async (id) => String((await bk(id)).code)));
    eq([codes.includes(c4), codes.includes(cQ), codes.includes(cP)], [true, false, false], "upcoming");
    const mine = new Set((await q<{ code: string }>(`SELECT b.code FROM "TripBooking" b LEFT JOIN "AgentLink" l ON l.id = b."linkId" WHERE b."tenantId" = $1 AND (b."agentAccountId" = $2 OR l."agentAccountId" = $2)`, [tA, AGY.KH.acc])).map((r) => r.code));
    eq(codes.filter((c) => !mine.has(c)), [], "upcoming ที่ไม่ใช่ของ KH");
    const myHolds = new Set((await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND status = 'ACTIVE'`, [tA, AGY.KH.acc])).map((r) => r.id));
    eq(asArr(v.todo).map((x) => String(x.holdId)).filter((x) => !myHolds.has(x)), [], "todo ที่ไม่ใช่ hold ของ KH");
    INFO.push(`X-12: การจองผ่านลิงก์ของ KH รอบวันนี้+3 ${codes.includes(cL) ? "อยู่" : "ไม่อยู่"}ใน upcoming (ใบไม่ระบุ — ผู้คุมตัดสิน)`);
  });

  const HEAVY = /"(TripDeparture|TripPrice|TripBooking|TripProduct|TripHold|TripExtra|AgentLedgerEntry|AgentRate|AgentRateCard|AgentCommission|AgentLink|AgentBalance)"/;
  const qcount = async (f: () => Promise<Rec>): Promise<{ r: Rec; n: number; heavy: string[] }> => {
    QLOG.length = 0; QLOGGING = true; let r: Rec = {};
    try { r = await f(); } finally { QLOGGING = false; }
    return { r, n: QLOG.length, heavy: QLOG.filter((x) => HEAVY.test(x)).map((x) => x.replace(/\s+/g, " ").slice(0, 60)) };
  };
  const READS: [PortalFn, () => Rec][] = [["portalHome", () => ({})], ["portalCatalog", () => ({})], ["portalAvailability", () => avIn], ["portalQuote", () => ({ departureId: D1, pax: adultPax("A", 2) })], ["portalLinkResults", () => ({ from: "2027-03-01", to: "2027-03-31" })]];
  await st("X-13", "[service] [ชั่วคราว: เพดาน 8 คิวรี] ถัง rate ก่อนงานหนัก: ถังสมาชิกเต็ม (KF) และถังบัญชีเต็ม (KR · R-2) ⇒ ตัวอ่านทั้ง 5 ตัว RATE_LIMITED · คำขอที่ถูกปฏิเสธ ≤ 8 คิวรี ไม่แตะตารางสินค้า/รอบ/ราคา/การจอง/สมุด · ตัวบวก: บัญชีถังว่าง (KA) portalQuote แตะตารางเหล่านั้น", async () => {
    needP(...READS.map(([f]) => f)); needFx(); ok(!APP_POOL_ERR, APP_POOL_ERR);
    await bucketAt(`agency:portal:read:${tA}:${AGY.KF.acc}:${AGY.KF.u.own.memberId}`, 600); await bucketAt(`agency:portal:read:${tA}:${AGY.KR.acc}`, 2_000);
    const bad: string[] = []; const seen: string[] = [];
    for (const [k0, what] of [["KF", "สมาชิก"], ["KR", "บัญชี"]] as const) for (const [fn, inp] of READS) {
      const m = await qcount(() => pin(fn, k0, inp())); seen.push(`${what}/${fn}:${m.n}`);
      if (!(m.r.ok === false && m.r.code === "RATE_LIMITED")) bad.push(`${what}/${fn}: ${fmt(m.r).slice(0, 80)}`); else if (m.n > 8 || m.heavy.length) bad.push(`${what}/${fn}: ${m.n} คิวรี ${fmt(m.heavy.slice(0, 2))}`);
    }
    const pos = await qcount(() => pin("portalQuote", "KA", { departureId: D1, pax: adultPax("A", 2) }));
    INFO.push(`X-13: คิวรีของคำขอที่ถูกปฏิเสธ ${seen.join(" ")} · ตัวบวก portalQuote ${pos.n}`);
    ok(pos.r.ok === true && pos.heavy.length > 0, `ตัวบวก: ${fmt(pos.r).slice(0, 80)} heavy ${pos.heavy.length}`); eq(bad, [], "ถัง rate");
  });

  // 3 ตัวเลข ผู้ใหญ่ + เด็ก + รายการเสริมบังคับที่คิดคอมฯ (คิดมือ · สตางค์):
  //   สินค้า AX (หน่วย uA2 · ราชา) + EQUIPMENT บังคับ PER_BOOKING 50,000 (คิดคอมฯ ตามค่าตั้ง trips.line.defaults EQUIPMENT 50%) · 2 ผู้ใหญ่ + 1 เด็ก
  //   เก็บ = 2×350,000 + 245,000 + อุทยาน (2×60,000 + 30,000) + 50,000 = 1,145,000 · เก็บแทน 150,000
  //   ฐานคอมฯ = 700,000 + 245,000 + 50% × 50,000 = 970,000 · C = 15% = 145,500 · W = 3% × 145,500 = 4,365
  //   ส่งร้าน = 1,145,000 − 145,500 + 4,365 = 1,003,865 · สมุด CHARGE 995,000 / PT 150,000 / NETTED −145,500 / WHT_GROSSUP 4,365
  const HAND_X = { collect: 1_145_000, C: 145_500, W: 4_365, R: 1_003_865, earn: 145_500, pt: 150_000, left: null, after: null } as Hand;
  const CHARGE_X: [string, number][] = [["CHARGE", 995_000], ["CHARGE_PASS_THROUGH", 150_000], ["COMMISSION_NETTED", -145_500], ["WHT_GROSSUP", 4_365]];
  await st("X-14", "[service] 3 ตัวเลขของ portalQuote = ตัวเลขที่การจองจริงบันทึก สำหรับ 2 ผู้ใหญ่ + 1 เด็ก + รายการเสริมบังคับคิดคอมฯ (บัญชี KX หน่วย uA2): quote = มือ (1,145,000 · 1,003,865 · 145,500 · VAT 0 · หัก 4,365 · เก็บแทน 150,000) = snapshot ของการจอง · สมุด 4 แถว Σ 1,003,865 · แถวคอมฯ 145,500 · remit ในผล · วงเงินลดเท่ายอดส่งร้าน", async () => {
    needP("portalQuote", "portalBook"); needFx();
    eq([HAND_X.collect, HAND_X.R, CHARGE_X.reduce((a, [, v]) => a + v, 0), Math.round(0.15 * 970_000), Math.round(0.03 * 145_500)], [2 * ADULT + PRODUCT_RACHA.childSatang + 2 * PARK + PRODUCT_RACHA.parkChildSatang + 50_000, (HAND_X.collect ?? 0) - HAND_X.C + HAND_X.W, HAND_X.R, HAND_X.C, HAND_X.W], "เลขคิดมือ");
    if (!PRD.AX) {
      const ax = await mkProd("AX", tA, uA2);
      await insertRow("TripExtra", { id: rid("xeq"), tenantId: tA, unitId: uA2, productId: ax.id, kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: true, priceMinor: 50_000, currency: "THB", commissionable: true, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "อุปกรณ์", en: "Gear" }), paxPrices: null, active: true, sortOrder: 1, updatedAt: new Date() });
    }
    if (!AGY.KX) await mkRunAgency("KX", [["own", "OWNER"]], { unitIds: [uA2] });
    const d = await mkDep("AX"); const pax = [{ paxTypeId: PRD.AX.pt.ADULT, qty: 2 }, { paxTypeId: PRD.AX.pt.CHILD, qty: 1 }];
    const qv = V(await pin("portalQuote", "KX", { departureId: d, pax }), "quote"); eq(numsOf(nums(qv)), handOf(HAND_X), "quote = มือ"); eq(qv.expectedRemitSatang, HAND_X.R, "expectedRemit");
    const left0 = num(await oldMoneyLeft("KX"));
    const r = V(await pin("portalBook", "KX", { departureId: d, pax, booker: BOOKER, agentRef: "PTD-X", expectedRemitSatang: num(qv.expectedRemitSatang), formKey: formKey() }), "book");
    const b = await bk(String(r.bookingId));
    eq(snapNums(b), numsOf(nums(qv)), "snapshot = quote"); eq(sortSet(await ledgerOf(String(r.bookingId))), sortSet(CHARGE_X), "สมุด");
    eq((await q<Rec>(`SELECT "commissionSatang" FROM "AgentCommission" WHERE "bookingId" = $1`, [r.bookingId])).map((x) => num(x.commissionSatang)), [HAND_X.C], "แถวคอมฯ");
    eq([r.status, r.remitSatang, left0 - num(await oldMoneyLeft("KX"))], ["CONFIRMED", HAND_X.R, HAND_X.R], "ผล/วงเงิน");
  });

  // ═══════════════ M ด่านหลังรอบแก้เดียว (มติรอบ 3 · โค้ด 6054ba2da) — ผู้เขียนข้อสอบ ═══════════════
  // ข้อ 1 ถังเขียน (M1) · ข้อ 3 ลองซ้ำหลังจองสำเร็จ (m1) · ข้อ 4 m3 m4 m5 m6 m7 m10 W05 · ข้อ 5 X-7 เป็นด่าน · รูปผลใหม่ (canSell · statementComplete · Numbers number|null)
  //   ทุกผลลบมีตัวบวก · บัญชี/สินค้า/รอบของตัวเอง (สร้างขณะรัน · ลบพร้อมร้านชั่วคราว) · ถัง rate ที่เติมลบพร้อมร้าน (key มี tenantId)
  section("M", "มติรอบ 3: ถังเขียน · ลองซ้ำหลังจองสำเร็จ · m3 m4 m5 m6 m7 m10 W05 · X-7 เป็นด่าน · รูปผลใหม่");
  const PCI = await tryImport("@/lib/modules/agency/portal-core");
  const W_LIM = { member: 200, account: 600 };
  const W_FNS = ["portalHold", "portalBook", "portalConfirm", "portalRelease", "portalCancelRequest"] as const;
  const noRetry = (v: unknown): unknown => (Array.isArray(v) ? v.map(noRetry) : asRec(v) ? Object.fromEntries(Object.entries(v as Rec).filter(([k0]) => k0 !== "retryAfterSec").map(([k0, x]) => [k0, noRetry(x)])) : v);
  const wKeyM = (a: Ag, tag = "own") => `agency:portal:write:${a.tenant}:${a.acc}:${a.u[tag].memberId}`;
  const wKeyA = (a: Ag) => `agency:portal:write:${a.tenant}:${a.acc}`;
  const bucketCount = async (k0: string) => num((await q<Rec>(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [k0]))[0]?.count ?? 0);
  const retryOf = (r: Rec) => num(r.retryAfterSec ?? R(r.details).retryAfterSec);
  const ledgerRowsOf = (acc: string) => countOf(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [acc]);
  const snapAcc = async (acc: string) => [await bookingsOf(acc), await holdsOfAcc(acc), await activeHoldsOf(acc), await ledgerRowsOf(acc)];
  const W_Q: string[] = []; // คิวรีจริงของคำขอเขียนที่ถูก RATE_LIMITED (รายงาน)
  type WFx = { dep: string; hold: string; req: string };
  let WFX: WFx | null = null;
  const wFx = async (): Promise<WFx> => {
    if (WFX) return WFX;
    const a = AGY.KWR ?? (await mkRunAgency("KWR", [["own", "OWNER"], ["sal", "SALES"]]));
    const dep = await mkDep("A"); const hold = await fxHold(dep, a.acc, 1);
    const rq = await call(AS("placeAgentHold"), actor("KWR"), { departureId: await mkDep("R"), qty: 1, idempotencyKey: key("wrq") }, { now: new Date() });
    ok(rq.ok === true && rq.status === "REQUESTED", `คำขอของ KWR: ${fmt(rq)}`);
    const req = typeof rq.requestId === "string" ? rq.requestId : String((await q<Rec>(`SELECT id FROM "AgentRequest" WHERE "holdId" = $1`, [rq.holdId]))[0]?.id ?? "");
    ok(req, "ไม่มี requestId"); WFX = { dep, hold, req }; return WFX;
  };
  const wIn = (fn: (typeof W_FNS)[number], real: boolean, f: WFx, fk: string): Rec => {
    switch (fn) {
      case "portalHold": return { departureId: real ? f.dep : FAKE_DEP, qty: 1, formKey: fk };
      case "portalBook": return bookIn("A", real ? f.dep : FAKE_DEP, 1, 359_075, fk);
      case "portalConfirm": return { holdId: real ? f.hold : FAKE_HOLD, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: fk };
      case "portalRelease": return { holdId: real ? f.hold : FAKE_HOLD };
      default: return { requestId: real ? f.req : FAKE_REQ };
    }
  };
  /** คำขอที่ต้องถูกจำกัด: RATE_LIMITED + retryAfterSec > 0 · ≤ 8 คิวรี · ไม่แตะตารางหนัก (สินค้า/รอบ/ราคา/hold/การจอง/สมุด/บัตรราคา) */
  const limitedBad = (label: string, m: { r: Rec; n: number; heavy: string[] }): string[] => {
    if (!(m.r.ok === false && m.r.code === "RATE_LIMITED" && retryOf(m.r) > 0)) return [`${label}: ${fmt(m.r).slice(0, 90)}`];
    W_Q.push(`${label}:${m.n}`);
    return m.n > 8 || m.heavy.length ? [`${label}: ${m.n} คิวรี ${fmt(m.heavy.slice(0, 2))}`] : [];
  };

  await st("M-1", "[service] ถังเขียน (มติข้อ 1 · M1): ถังสมาชิก `agency:portal:write:<t>:<acc>:<member>` เต็ม 200 ⇒ ตัวห่อเขียนทั้ง 5 RATE_LIMITED (retryAfterSec > 0) · ≤ 8 คิวรี ไม่แตะตารางหนัก ไม่คิดราคา · id จริง/id ปลอม ผลเท่ากันทุกไบต์ (ยกเว้น retryAfterSec) · ไม่เขียนฐาน", async () => {
    needP(...W_FNS); needFx(); ok(!APP_POOL_ERR, APP_POOL_ERR); const f = await wFx(); const a = AGY.KWR;
    const state = async () => [...(await snapAcc(a.acc)), num((await depRow(f.dep)).held), String((await holdRow(f.hold)).status), String((await reqRow(f.req)).status)];
    const before = await state(); await bucketAt(wKeyM(a), W_LIM.member); const bad: string[] = [];
    for (const fn of W_FNS) {
      const fk = formKey();
      const mr = await qcount(() => pin(fn, "KWR", wIn(fn, true, f, fk))), mf = await qcount(() => pin(fn, "KWR", wIn(fn, false, f, fk)));
      bad.push(...limitedBad(`สมาชิก/${fn}/จริง`, mr), ...limitedBad(`สมาชิก/${fn}/ปลอม`, mf));
      if (!isDeepStrictEqual(noRetry(mr.r), noRetry(mf.r))) bad.push(`${fn}: id จริง ≠ id ปลอม ${fmt([mr.r, mf.r]).slice(0, 140)}`);
    }
    eq(bad, [], "ถังสมาชิก"); eq(await state(), before, "เขียนฐาน");
  });
  await st("M-2", "[service] ถังเขียนกับถังอ่านแยกกัน: ถังเขียนสมาชิกเต็ม (KWR) ⇒ portalQuote/portalAvailability ยัง ok · ถังอ่านเต็ม (KWQ สมาชิก 600 + บัญชี 2,000 · ตัวควบคุม: portalQuote RATE_LIMITED) ⇒ portalHold ยัง HELD และ portalRelease ok", async () => {
    needP("portalQuote", "portalAvailability", "portalHold", "portalRelease"); needFx(); const f = await wFx(); const a = AGY.KWR;
    await bucketAt(wKeyM(a), W_LIM.member);
    codeR(await pin("portalHold", "KWR", { departureId: f.dep, qty: 1, formKey: formKey() }), "RATE_LIMITED", "ตัวควบคุม: ถังเขียนเต็มจริง");
    V(await pin("portalQuote", "KWR", qIn(f.dep, 1)), "อ่านเมื่อถังเขียนเต็ม (quote)");
    V(await pin("portalAvailability", "KWR", { productId: PRD.A.id, from: DEP_DATE, to: DEP_DATE, date: DEP_DATE }), "อ่านเมื่อถังเขียนเต็ม (ที่ว่าง)");
    const b = AGY.KWQ ?? (await mkRunAgency("KWQ", [["own", "OWNER"]]));
    await bucketAt(`agency:portal:read:${tA}:${b.acc}:${b.u.own.memberId}`, 600); await bucketAt(`agency:portal:read:${tA}:${b.acc}`, 2_000);
    codeR(await pin("portalQuote", "KWQ", qIn(f.dep, 1)), "RATE_LIMITED", "ตัวควบคุม: ถังอ่านเต็มจริง");
    const h = V(await pin("portalHold", "KWQ", { departureId: f.dep, qty: 1, formKey: formKey() }), "ถือเมื่อถังอ่านเต็ม"); eq(h.status, "HELD", "สถานะ");
    V(await pin("portalRelease", "KWQ", { holdId: h.holdId }), "ปล่อยเมื่อถังอ่านเต็ม");
  });
  await st("M-3", "[service] สมาชิกคนหนึ่งเต็มไม่กระทบสมาชิกอื่นจนกว่าถังบัญชีเต็ม: KWR OWNER ถังเต็ม ⇒ RATE_LIMITED · SALES ถือ+ปล่อยได้ · เติมถังบัญชี `agency:portal:write:<t>:<acc>` 600 ⇒ SALES ตัวห่อเขียนทั้ง 5 RATE_LIMITED ≤ 8 คิวรี ไม่แตะตารางหนัก", async () => {
    needP(...W_FNS); needFx(); const f = await wFx(); const a = AGY.KWR;
    await bucketAt(wKeyM(a), W_LIM.member);
    codeR(await pin("portalHold", "KWR", { departureId: f.dep, qty: 1, formKey: formKey() }), "RATE_LIMITED", "OWNER ถังเต็ม");
    const h = V(await pin("portalHold", "KWR", { departureId: f.dep, qty: 1, formKey: formKey() }, "sal"), "SALES ยังถือได้"); V(await pin("portalRelease", "KWR", { holdId: h.holdId }, "sal"), "SALES ปล่อย");
    await bucketAt(wKeyA(a), W_LIM.account); const before = await snapAcc(a.acc); const bad: string[] = [];
    for (const fn of W_FNS) bad.push(...limitedBad(`บัญชี/${fn}`, await qcount(() => pin(fn, "KWR", wIn(fn, true, f, formKey()), "sal"))));
    eq(bad, [], "ถังบัญชี"); eq(await snapAcc(a.acc), before, "เขียนฐาน");
  });
  await st("M-4", "[service] ตัวควบคุม: ถังของแกนเดิมยังทำงาน (มติข้อ 1 'ไม่ตัดถังของแกนเดิม'): `agency:hold:<t>:<acc>` เต็ม 120 ⇒ portalHold RATE_LIMITED (ผ่านถังเขียนแล้ว · ไม่มี hold) · `agency:confirm:<t>:<acc>` เต็ม 120 ⇒ portalConfirm RATE_LIMITED (ไม่มีการจอง · hold ACTIVE) · ถอดถังยืนยัน ⇒ ยืนยันได้ (ตัวบวก)", async () => {
    needP("portalHold", "portalConfirm"); needFx(); const c = AGY.KWC ?? (await mkRunAgency("KWC", [["own", "OWNER"]])); const d = await mkDep("A");
    const hk = `agency:hold:${tA}:${c.acc}`, ck0 = `agency:confirm:${tA}:${c.acc}`;
    await bucketAt(hk, 120);
    codeR(await pin("portalHold", "KWC", { departureId: d, qty: 1, formKey: formKey() }), "RATE_LIMITED", "ถังถือของแกน");
    ok((await bucketCount(wKeyM(c))) >= 1, "คำขอไม่ผ่านถังเขียน (ไม่ใช่ถังแกนที่ปฏิเสธ)"); eq(await holdsOfAcc(c.acc), 0, "hold");
    await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [hk]);
    const hh = await fxHold(d, c.acc, 1); await bucketAt(ck0, 120);
    const cin = () => ({ holdId: hh, pax: adultPax("A", 1), booker: BOOKER, expectedRemitSatang: 359_075, formKey: formKey() });
    codeR(await pin("portalConfirm", "KWC", cin()), "RATE_LIMITED", "ถังยืนยันของแกน");
    eq([await bookingsOf(c.acc), (await holdRow(hh)).status], [0, "ACTIVE"], "ฐาน");
    await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [ck0]);
    eq(V(await pin("portalConfirm", "KWC", cin()), "ตัวบวก: ถอดถังแล้วยืนยันได้").status, "CONFIRMED", "สถานะ");
  });
  await st("M-5", "[service] ช่องโหว่เดิมของผู้ตรวจ (M1): portalHold ใส่สินค้า NET (KWN) ซ้ำ ๆ — ถังเขียนสมาชิกตั้ง 195 ⇒ 5 ครั้งแรก VALIDATION NET_NOT_YET (นับถังทุกครั้ง) · ครั้งที่ 6–8 RATE_LIMITED ≤ 8 คิวรี ไม่คิดราคา · ไม่มี hold", async () => {
    needP("portalHold"); needFx();
    const n = AGY.KWN ?? (await mkRunAgency("KWN", [["own", "OWNER"]])); if (!(await countOf(`SELECT count(*)::int AS n FROM "AgentRateCard" WHERE "agentAccountId" = $1`, [n.acc]))) await mkCard(n.acc, "A", { mode: "NET", valueBp: null, valueMinor: 300_000 });
    const d = await mkDep("A"); await bucketAt(wKeyM(n), W_LIM.member - 5); const seen: string[] = []; const bad: string[] = [];
    for (let i = 0; i < 8; i++) {
      const m = await qcount(() => pin("portalHold", "KWN", { departureId: d, qty: 1, formKey: formKey() }));
      seen.push(m.r.ok === false ? `${String(m.r.code)}${reasonOf(m.r) ? `:${String(reasonOf(m.r))}` : ""}` : "ok");
      if (i >= 5) bad.push(...limitedBad(`NET/ครั้ง${i + 1}`, m));
    }
    eq(seen, [...Array(5).fill("VALIDATION:NET_NOT_YET"), ...Array(3).fill("RATE_LIMITED")], "ลำดับผล"); eq(bad, [], "ถูกจำกัด"); eq(await holdsOfAcc(n.acc), 0, "hold");
  });
  INFO.push(`M (ถังเขียน): คิวรีของคำขอเขียนที่ถูก RATE_LIMITED ${W_Q.join(" ") || "-"}`);

  // ── ลองซ้ำหลังจองสำเร็จ (มติข้อ 3 · m1) · สินค้า RP ของตัวเอง (ราชา · หน่วย uA) ──
  const rpFx = async () => { if (!PRD.RP) await mkProd("RP", tA, uA); };
  const bookOnce = async (k0: string, tag = "own"): Promise<{ d: string; inp: Rec; a: Rec }> => {
    await rpFx(); const d = await mkDep("RP"); const inp = bookIn("RP", d, 2, 718_150);
    const a = V(await pin("portalBook", k0, inp, tag), `จองครั้งแรก ${k0}`); eq([a.status, a.duplicated], ["CONFIRMED", false], "ครั้งแรก"); return { d, inp, a };
  };
  const sameResult = (r: Rec, a: Rec, what: string) => eq([r.ok, r.duplicated, r.bookingId, r.holdId, r.status], [true, true, a.bookingId, a.holdId, "CONFIRMED"], what);
  const replayCase = async (k0: string, label: string, mutate: (x: { d: string; a: Rec }) => Promise<void>, control: (x: { d: string; inp: Rec }) => Promise<void>, restore: (x: { d: string }) => Promise<void> = async () => undefined) => {
    if (!AGY[k0]) await mkRunAgency(k0, [["own", "OWNER"]]);
    const x = await bookOnce(k0); const before = await snapAcc(AGY[k0].acc);
    await mutate(x);
    try {
      sameResult(await pin("portalBook", k0, x.inp), x.a, `${label}: ลองซ้ำคำขอเดิม`);
      eq(await snapAcc(AGY[k0].acc), before, `${label}: การจอง/hold/สมุดเพิ่ม`);
      await control(x);
    } finally { await restore(x); }
  };
  await st("M-6a", "[service] ลองซ้ำหลังจองสำเร็จ (ก) ร้านเปลี่ยนราคา 350,000 → 360,000 ⇒ portalBook คำขอเดิมทุกช่อง = ผลเดิม (duplicated · bookingId/holdId เดิม) · ไม่มีการจอง/hold/สมุดเพิ่ม · ตัวควบคุม: คีย์ฟอร์มใหม่ยอดเดิม ⇒ PRICE_CHANGED", async () => {
    needP("portalBook", "portalRelease"); needFx();
    await replayCase("KRP", "ราคาเปลี่ยน",
      async () => { await q(`UPDATE "TripPrice" SET "amountMinor" = 360000 WHERE "productId" = $1 AND "paxTypeId" = $2 AND "departureId" IS NULL`, [PRD.RP.id, PRD.RP.pt.ADULT]); },
      async (x) => { const c = await pin("portalBook", "KRP", { ...x.inp, formKey: formKey() }); codeR(c, "PRICE_CHANGED", "ตัวควบคุม"); if (typeof c.holdId === "string") await pin("portalRelease", "KRP", { holdId: c.holdId }); },
      async () => { await q(`UPDATE "TripPrice" SET "amountMinor" = $3 WHERE "productId" = $1 AND "paxTypeId" = $2 AND "departureId" IS NULL`, [PRD.RP.id, PRD.RP.pt.ADULT, ADULT]); });
  });
  await st("M-6b", "[service] ลองซ้ำหลังจองสำเร็จ (ข) ร้านสลับบัตรของบัญชีเป็น NET ⇒ ผลเดิม · ไม่มีเพิ่ม · ตัวควบคุม: คีย์ฟอร์มใหม่ ⇒ VALIDATION NET_NOT_YET", async () => {
    needP("portalBook"); needFx();
    await replayCase("KRN", "สลับ NET", async () => { await mkCard(AGY.KRN.acc, "RP", { mode: "NET", valueBp: null, valueMinor: 300_000 }); },
      async (x) => { codeR(await pin("portalBook", "KRN", { ...x.inp, formKey: formKey() }), "VALIDATION", "ตัวควบคุม", "NET_NOT_YET"); });
  });
  await st("M-6c", "[service] ลองซ้ำหลังจองสำเร็จ (ค1) ร้านเอาหน่วยออกจากบัญชี (unitIds uA → uA2) ⇒ ผลเดิม · ไม่มีเพิ่ม · ตัวควบคุม: คีย์ฟอร์มใหม่ ⇒ NOT_FOUND", async () => {
    needP("portalBook"); needFx();
    await replayCase("KRU", "เอาหน่วยออก", async () => { await q(`UPDATE "AgentAccount" SET "unitIds" = $2::text[] WHERE id = $1`, [AGY.KRU.acc, [uA2]]); },
      async (x) => { codeR(await pin("portalBook", "KRU", { ...x.inp, formKey: formKey() }), "NOT_FOUND", "ตัวควบคุม"); },
      async () => { await q(`UPDATE "AgentAccount" SET "unitIds" = $2::text[] WHERE id = $1`, [AGY.KRU.acc, [uA]]); });
  });
  await st("M-6d", "[service] ลองซ้ำหลังจองสำเร็จ (ค2) ร้านปิดขายรอบ (status CLOSED) ⇒ ผลเดิม · ไม่มีเพิ่ม · ตัวควบคุม: คีย์ฟอร์มใหม่ ⇒ ไม่ ok", async () => {
    needP("portalBook", "portalRelease"); needFx();
    await replayCase("KRP", "ปิดขายรอบ", async (x) => { await q(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [x.d]); },
      async (x) => { const c = await pin("portalBook", "KRP", { ...x.inp, formKey: formKey() }); if (typeof c.holdId === "string") await pin("portalRelease", "KRP", { holdId: c.holdId }); ok(c.ok !== true, `ตัวควบคุม: ${fmt(c)}`); },
      async (x) => { await q(`UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, [x.d]); });
  });
  await st("M-6e", "[service] ลองซ้ำหลังจองสำเร็จ (ค3) เลยเวลาขาย (cutoffAt ผ่านแล้ว) ⇒ ผลเดิม · ไม่มีเพิ่ม · ตัวควบคุม: คีย์ฟอร์มใหม่ ⇒ ไม่ ok", async () => {
    needP("portalBook", "portalRelease"); needFx();
    await replayCase("KRP", "เลยเวลาขาย", async (x) => { await q(`UPDATE "TripDeparture" SET "cutoffAt" = now() - interval '1 hour' WHERE id = $1`, [x.d]); },
      async (x) => { const c = await pin("portalBook", "KRP", { ...x.inp, formKey: formKey() }); if (typeof c.holdId === "string") await pin("portalRelease", "KRP", { holdId: c.holdId }); ok(c.ok !== true, `ตัวควบคุม: ${fmt(c)}`); });
  });
  await st("M-7", "[service] ห้ามคืนผลของคำขออื่น (มติข้อ 3): คีย์ฟอร์มเดิมแต่ pax / booker / agentRef / expectedRemit / departure ต่าง ⇒ ไม่ใช่ผลเดิม (ไม่ duplicated · ไม่ใช่ bookingId เดิม) · ไม่มีการจอง/hold/สมุดเพิ่ม · ตัวบวก: คำขอเดิมทุกช่อง ⇒ ผลเดิม", async () => {
    needP("portalBook", "portalRelease"); needFx(); if (!AGY.KRP) await mkRunAgency("KRP", [["own", "OWNER"]]);
    const x = await bookOnce("KRP"); const acc = AGY.KRP.acc; const before = await snapAcc(acc); const bad: string[] = []; const codes: string[] = [];
    const variants: [string, Rec][] = [
      ["pax", { ...x.inp, pax: adultPax("RP", 1), expectedRemitSatang: 359_075 }], ["booker", { ...x.inp, booker: { ...BOOKER, name: "Other Person" } }],
      ["agentRef", { ...x.inp, agentRef: "PTD-OTHER" }], ["expectedRemit", { ...x.inp, expectedRemitSatang: 718_151 }], ["departure", { ...x.inp, departureId: await mkDep("RP") }],
    ];
    for (const [lab, inp] of variants) {
      const r = await pin("portalBook", "KRP", inp); codes.push(`${lab}:${r.ok === true ? `ok dup=${String(r.duplicated)}` : String(r.code)}`);
      if (r.ok === true && (r.duplicated === true || r.bookingId === x.a.bookingId)) bad.push(`${lab}: ได้ผลเดิม ${fmt(r).slice(0, 90)}`);
      if (r.ok === true && r.duplicated !== true) bad.push(`${lab}: จองที่สองสำเร็จ ${fmt(r).slice(0, 90)}`);
      if (r.ok !== true && typeof r.holdId === "string" && r.holdId !== x.a.holdId && (await holdRow(String(r.holdId))).status === "ACTIVE") { bad.push(`${lab}: ถือ hold ใหม่`); await pin("portalRelease", "KRP", { holdId: r.holdId }); }
    }
    INFO.push(`M-7: คีย์ฟอร์มเดิมคำขอต่าง ⇒ ${codes.join(" · ")}`);
    eq(bad, [], "คืนผลของคำขออื่น"); eq(await snapAcc(acc), before, "การจอง/hold/สมุดเพิ่ม");
    sameResult(await pin("portalBook", "KRP", x.inp), x.a, "ตัวบวก");
  });
  await st("M-8", "[service] คีย์ฟอร์มเดิมจากบัญชีอื่น/ร้านอื่น ⇒ ไม่ได้ผลของอีกฝ่าย: KRO ส่งคำขอเดิมทุกไบต์ของ KRP ⇒ การจองใหม่ของ KRO (duplicated false) · KH จองที่ร้าน A แล้วส่งคำขอเดิมทาง shopSlug B ⇒ NOT_FOUND (ไม่ใช่ bookingId เดิม · ไม่มีการจองของ KHB)", async () => {
    needP("portalBook"); needFx(); if (!AGY.KRP) await mkRunAgency("KRP", [["own", "OWNER"]]); if (!AGY.KRO) await mkRunAgency("KRO", [["own", "OWNER"]]);
    const x = await bookOnce("KRP"); const o = V(await pin("portalBook", "KRO", x.inp), "KRO");
    ok(o.duplicated === false && o.bookingId !== x.a.bookingId, `ข้ามบัญชีได้ผลเดิม: ${fmt(o)}`); eq((await bk(String(o.bookingId))).agentAccountId, AGY.KRO.acc, "เจ้าของการจอง");
    const y = await bookOnce("KH"); const nB = await bookingsOf(AGY.KHB.acc);
    const r = await pin("portalBook", "KH", y.inp, "own", SB); codeR(r, "NOT_FOUND", "ข้ามร้าน"); ok(r.bookingId !== y.a.bookingId, "ได้ผลของร้าน A"); eq(await bookingsOf(AGY.KHB.acc), nB, "การจองของ KHB");
  });
  await st("M-9", "[service] m10 + D5: บัญชีที่จองสำเร็จแล้วถูก SUSPENDED / CLOSED ⇒ คำขอเดิม = ผลเดิม · คำขอต่าง (booker) ⇒ NOT_FOUND ทุกไบต์เท่ากับร้านไม่มี · สถานะ INVITED / PENDING ⇒ NOT_FOUND ทุกไบต์ (ไม่มีทางผลเดิม) · ไม่มีการจองเพิ่ม", async () => {
    needP("portalBook"); needFx(); if (!AGY.KRS) await mkRunAgency("KRS", [["own", "OWNER"]]); const acc = AGY.KRS.acc;
    const x = await bookOnce("KRS"); const ref = await pcall("portalBook", tok("KRS"), x.inp, SNONE); codeR(ref, "NOT_FOUND", "อ้างอิง");
    const before = await snapAcc(acc); const bad: string[] = [];
    try {
      for (const s0 of ["SUSPENDED", "CLOSED", "INVITED", "PENDING"]) {
        await q(`UPDATE "AgentAccount" SET status = $2 WHERE id = $1`, [acc, s0]);
        const r = await pin("portalBook", "KRS", x.inp);
        if (s0 === "SUSPENDED" || s0 === "CLOSED") {
          if (!(r.ok === true && r.duplicated === true && r.bookingId === x.a.bookingId)) bad.push(`${s0} คำขอเดิม: ${fmt(r).slice(0, 90)}`);
          const o = await pin("portalBook", "KRS", { ...x.inp, booker: { ...BOOKER, name: "Other Person" } }); if (!isDeepStrictEqual(o, ref)) bad.push(`${s0} คำขอต่าง: ${fmt(o).slice(0, 90)}`);
        } else if (!isDeepStrictEqual(r, ref)) bad.push(`${s0}: ${fmt(r).slice(0, 90)}`);
      }
    } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [acc]); }
    eq(bad, [], "m10/D5"); eq(await snapAcc(acc), before, "การจองเพิ่ม");
    sameResult(await pin("portalBook", "KRS", x.inp), x.a, "ตัวบวก: ACTIVE คำขอเดิม");
  });

  // ── มติข้อ 4 ──
  const MAIN4 = ["collectFromCustomerSatang", "remitToShopSatang", "agentEarnsSatang", "commissionSatang"] as const;
  const fakeQuote = (warn: string[] = []): Rec => ({
    commission: { mode: "COMMISSION_PCT", collectMode: "AGENT_COLLECTS", collectFromCustomerSatang: 820_000, remitToShopSatang: 718_150, agentEarnsSatang: 105_000, commissionSatang: 105_000, commissionVatSatang: 0, wht: { whtSatang: 3_150, grossUp: true, remitter: "SHOP" }, rateBp: 1_500, fixedSatang: null },
    totals: { passThroughSatang: 120_000, payableSatang: 820_000 }, warnings: warn.map((code) => ({ code })), items: [],
  });
  const MONEY_FX = { ok: true, method: "CREDIT", creditLeftSatang: 6_370_000, overdue: false };
  await st("M-10", "[pure] m5: threeNumbersOf — ช่องเงินหลัก (เก็บลูกค้า/ส่งร้าน/ฉันได้/คอมฯ) ไม่ใช่จำนวนเต็ม (0.5 · สตริง · NaN · Infinity · null · หาย) ⇒ bookable false · blockReason PRICE_INVALID · ช่องนั้น null (ไม่ใช่ 0) · ส่งร้านเสีย ⇒ วงเงินหลังจอง null · ตัวบวก: quote ครบ ⇒ bookable true ตัวเลข ก · W05: คำเตือนที่ส่งออกไม่มี W05/W22 (AGENT_ACTUAL_SALE_MISSING ยังผ่าน)", () => {
    const tn = PCI.mod?.threeNumbersOf; ok(typeof tn === "function", `${NB}: portal-core ไม่มี threeNumbersOf`); const f = tn as AnyFn;
    const p = R(f(fakeQuote(), MONEY_FX)); eq([p.bookable, p.blockReason, ...MAIN4.map((k0) => p[k0]), p.creditLeftAfterSatang], [true, null, 820_000, 718_150, 105_000, 105_000, 5_651_850], "ตัวบวก");
    const bad: string[] = []; const MISSING = Symbol("missing");
    for (const fld of MAIN4) for (const v of [0.5, "105000", Number.NaN, Number.POSITIVE_INFINITY, null, undefined, MISSING] as unknown[]) {
      const qq = fakeQuote(); const c = R(qq.commission); if (v === MISSING) delete c[fld]; else c[fld] = v;
      const n = R(f(qq, MONEY_FX)); const lab = `${fld}=${v === MISSING ? "หาย" : String(v)}`;
      if (!(n.bookable === false && n.blockReason === "PRICE_INVALID")) bad.push(`${lab}: bookable ${String(n.bookable)} ${String(n.blockReason)}`);
      if (n[fld] !== null) bad.push(`${lab}: ช่อง = ${fmt(n[fld])}`);
      if (MAIN4.some((k0) => n[k0] === 0)) bad.push(`${lab}: แสดง 0`);
      if (fld === "remitToShopSatang" && n.creditLeftAfterSatang !== null) bad.push(`${lab}: วงเงินหลังจอง ${fmt(n.creditLeftAfterSatang)}`);
    }
    eq(bad, [], "m5");
    const w = R(f(fakeQuote(["W05", "W22", "AGENT_ACTUAL_SALE_MISSING"]), MONEY_FX)); eq(w.warnings, ["AGENT_ACTUAL_SALE_MISSING"], "W05/W22 ไม่ส่งออก");
    const w5 = R(f(fakeQuote(["W05"]), MONEY_FX)); eq([w5.warnings, w5.bookable], [[], true], "W05 อย่างเดียว");
  });
  await st("M-11", "[service] m6: portalAvailability — ช่วง 15 วัน · from > to · date นอกช่วง · วันไม่จริง (from/to/date) ⇒ VALIDATION · ตัวบวก: 14 วันพอดี (ข้ามเดือน 2027-02-25..03-10) · 14 วัน 03-01..03-14 · วันเดียว ⇒ ok", async () => {
    needP("portalAvailability"); needFx(); const A = PRD.A.id; const bad: string[] = [];
    const av = (from: string, to: string, date: string) => pin("portalAvailability", "KA", { productId: A, from, to, date });
    for (const [f0, t0, d0] of [["2027-02-25", "2027-03-10", "2027-03-10"], ["2027-03-01", "2027-03-14", "2027-03-10"], ["2027-03-10", "2027-03-10", "2027-03-10"]]) { const r = await av(f0, t0, d0); if (r.ok !== true) bad.push(`ตัวบวก ${f0}..${t0}: ${fmt(r).slice(0, 80)}`); }
    for (const [lab, f0, t0, d0] of [["15 วัน", "2027-03-01", "2027-03-15", "2027-03-10"], ["15 วันข้ามเดือน", "2027-02-24", "2027-03-10", "2027-03-01"], ["from>to", "2027-03-14", "2027-03-01", "2027-03-10"], ["date ก่อนช่วง", "2027-03-05", "2027-03-10", "2027-03-04"],
      ["date หลังช่วง", "2027-03-01", "2027-03-07", "2027-03-10"], ["to ไม่จริง", "2027-02-25", "2027-02-30", "2027-02-27"], ["date ไม่จริง", "2027-02-25", "2027-03-05", "2027-02-30"], ["from ไม่จริง", "2027-02-29", "2027-03-05", "2027-03-01"], ["เดือน 13", "2027-13-01", "2027-13-02", "2027-13-01"]] as const) {
      const r = await av(f0, t0, d0); if (!(r.ok === false && r.code === "VALIDATION")) bad.push(`${lab}: ${fmt(r).slice(0, 80)}`);
    }
    eq(bad, [], "m6");
  });
  await st("M-12", "[service] m7: portalQuote.canSell — ACCOUNTING false · OWNER/ADMIN/SALES true (boolean) · bookable ไม่ขึ้นกับบทบาท (ทุกบทบาท true บนราชา)", async () => {
    needP("portalQuote"); needFx(); const out: unknown[] = [];
    for (const tag of ["acct", "own", "adm", "sal"]) { const v = V(await pin("portalQuote", "KH", qIn(D1, 1), tag), `quote ${tag}`); out.push([tag, v.canSell, v.bookable]); }
    eq(out, [["acct", false, true], ["own", true, true], ["adm", true, true], ["sal", true, true]], "canSell");
  });
  // ใบแจ้งยอดดิบ (ฟิกซ์เจอร์ m3/m4 · โซ่ prevStatementId): n ใบ ISSUED ยอด X ต่อใบ (แถวสมุด ADJUSTMENT +X ผูกใบ) · half ⇒ แถว −X/2 ไม่ผูกใบ ⇒ ใบเก่าสุดเหลือ X/2 (PARTIAL)
  //   วันครบกำหนดใบที่ i = DUE0 + i วัน · dueAt = 00:00 ท้องถิ่นของวันถัดไป (dueOf ของ A1.6) · ยอดค้างรวม = nX − X/2 · ครบกำหนดเร็วสุด = DUE0
  const DUE0 = "2027-01-10";
  const addYmd = (ymd: string, d: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10);
  const seedOpen = async (a: Ag, unit: string, n: number, X: number, dueAtOf: (nextDayYmd: string) => Date): Promise<number> => {
    let prev: string | null = null; // โซ่ใบเส้นเดียว (AgentStatement_prev_key · A1.6a1)
    for (let i = 0; i < n; i++) {
      const id = rid("st"); const per = addYmd("2026-06-01", i);
      await insertRow("AgentStatement", { id, tenantId: a.tenant, agentAccountId: a.acc, code: `ST-QC-${hex(4)}`, periodKey: `qc-${hex(4)}`, periodFrom: per, periodTo: per, status: "ISSUED", issuedAt: new Date(), openingSatang: 0, salesSatang: X, passThroughSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, cancelledSatang: 0, paidDuringPeriodSatang: 0, totalSatang: X, receiveUnitId: unit, dueAt: dueAtOf(addYmd(DUE0, i + 1)), prevStatementId: prev, updatedAt: new Date() });
      prev = id;
      await insertRow("AgentLedgerEntry", { tenantId: a.tenant, agentAccountId: a.acc, unitId: null, seq: i + 1, kind: "ADJUSTMENT", amountSatang: X, approvalId: "apfx", reasonCode: "OTHER", reason: "ใบแจ้งยอด (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc", statementId: id });
    }
    await insertRow("AgentLedgerEntry", { tenantId: a.tenant, agentAccountId: a.acc, unitId: null, seq: n + 1, kind: "ADJUSTMENT", amountSatang: -X / 2, approvalId: "apfx", reasonCode: "OTHER", reason: "รับบางส่วน (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
    const bal = n * X - X / 2; await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2, "lastSeq" = $3 WHERE "agentAccountId" = $1`, [a.acc, bal, n + 1]); return bal;
  };
  await st("M-13", "[service] m3 ร้านเขตเวลาไทย (KSB · 3 ใบ · ใบเก่าสุด PARTIAL): portalHome OWNER money.dueDate = 2027-01-10 · statementOutstandingSatang 25,000 (= 3×10,000 − 5,000) · statementComplete true", async () => {
    needP("portalHome"); needFx(); if (!AGY.KSB) { await mkRunAgency("KSB", [["own", "OWNER"]]); await seedOpen(AGY.KSB, uA, 3, 10_000, (y) => BKK(y, "00:00")); }
    const m = R(V(await pin("portalHome", "KSB", {}), "home").money); eq([m.dueDate, m.statementOutstandingSatang, m.statementComplete], [DUE0, 25_000, true], "ใบแจ้งยอด");
  });
  let uLA = "";
  await st("M-14", "[service] m3 + m4 หน่วยเขตเวลาติดลบ America/Los_Angeles (KSL · หน่วย uLA · 55 ใบเปิด > 50): OWNER money.dueDate = 2027-01-10 (ตัวควบคุม: วันที่ UTC ของ dueAt = 2027-01-11) · ยอดค้างรวมครบ 545,000 (statementComplete true) หรือ statementComplete false (ตัวควบคุม: หน้าเดียว 50 ใบ = 505,000) · SALES money ไม่มี statementComplete/dueDate/ยอดใบ", async () => {
    needP("portalHome"); needFx();
    if (!uLA) { uLA = rid("ula"); await insertRow("BusinessUnit", { id: uLA, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: `หน่วย LA ${STAMP}`, slug: `${SLUG}la-${STAMP}`, settings: JSON.stringify({ timezone: "America/Los_Angeles" }), updatedAt: new Date() }); }
    const LA = (y: string) => new Date(`${y}T08:00:00Z`); // PST (−08:00) ช่วง ม.ค.–มี.ค. 2027 ก่อน DST 14 มี.ค. · 00:00 ท้องถิ่น
    if (!AGY.KSL) { await mkRunAgency("KSL", [["own", "OWNER"], ["sal", "SALES"]], { unitIds: [uLA] }); await seedOpen(AGY.KSL, uLA, 55, 10_000, LA); }
    const early = (await q<Rec>(`SELECT min("dueAt") AS d FROM "AgentStatement" WHERE "agentAccountId" = $1`, [AGY.KSL.acc]))[0]?.d;
    eq((early instanceof Date ? early : new Date(String(early))).toISOString().slice(0, 10), "2027-01-11", "ตัวควบคุม: วันที่ UTC ของ dueAt ใบแรก");
    eq([55 * 10_000 - 5_000, 50 * 10_000 + 5_000], [545_000, 505_000], "เลขคิดมือ");
    const m = R(V(await pin("portalHome", "KSL", {}), "home OWNER").money);
    eq(m.dueDate, DUE0, "วันครบกำหนดตามเขตเวลาหน่วย");
    ok((m.statementComplete === true && m.statementOutstandingSatang === 545_000) || m.statementComplete === false, `m4: ยอด ${fmt(m.statementOutstandingSatang)} complete ${fmt(m.statementComplete)}`);
    eq(Object.keys(R(V(await pin("portalHome", "KSL", {}, "sal"), "home SALES").money)).sort(), ["creditLeftSatang", "method"], "SALES เห็นแค่จองต่อได้อีก");
  });
  await st("M-15", "[service] X-7 เป็นด่าน (มติข้อ 5): portalBook ยอดผิด (718,149) ⇒ PRICE_CHANGED + holdId · ส่งยอดถูก (718,150) ด้วยคีย์ฟอร์มเดิม ⇒ CONFIRMED ด้วย hold เดิม (ไม่มี hold ที่สอง) · รอบ sold 2 held 0 · การจอง 1 · สมุด 4 แถว Σ 718,150", async () => {
    needP("portalBook"); needFx(); if (!AGY.KX7) await mkRunAgency("KX7", [["own", "OWNER"]]); const acc = AGY.KX7.acc; const d = await mkDep("A"); const fk = formKey();
    const r1 = await pin("portalBook", "KX7", bookIn("A", d, 2, 718_149, fk)); codeR(r1, "PRICE_CHANGED", "ยอดผิด"); ok(typeof r1.holdId === "string", `holdId: ${fmt(r1)}`);
    const r2 = V(await pin("portalBook", "KX7", bookIn("A", d, 2, 718_150, fk)), "ยอดถูก คีย์เดิม");
    eq([r2.status, r2.holdId, r2.duplicated], ["CONFIRMED", r1.holdId, false], "ยืนยันด้วย hold เดิม");
    const dr = await depRow(d); eq([await holdsOfAcc(acc), num(dr.sold), num(dr.held), await bookingsOf(acc)], [1, 2, 0, 1], "hold/ที่นั่ง/การจอง");
    eq(sortSet(await ledgerOf(String(r2.bookingId))), sortSet(CHARGE_KA), "สมุด");
  });
  await st("M-16", "[service] รูปผลใหม่ (สัญญาชื่อ): portalQuote ok ทุกครั้งมี canSell boolean · Numbers ทุกชิ้น (numbers/perAdult) agentEarnsSatang/commissionSatang = จำนวนเต็มหรือ null · OWNER CREDIT money.statementComplete boolean · ไม่มี W05 ในผลตัวห่อใด ๆ", async () => {
    needP("portalQuote", "portalHome"); needFx(); const bad: string[] = [];
    const qs = OUT.filter((o) => o.fn === "portalQuote" && o.r.ok === true); ok(qs.length > 0, "ไม่มีผล quote");
    for (const o of qs) if (typeof o.r.canSell !== "boolean") bad.push(`canSell ${fmt(o.r.canSell)}`);
    const numsAll = [...qs.map((o) => R(o.r.numbers)), ...OUT.filter((o) => o.fn === "portalAvailability" && o.r.ok === true).flatMap((o) => asArr(o.r.items).map((x) => x.perAdult)).filter((x) => x !== null).map((x) => R(x))];
    for (const n of numsAll) for (const k0 of ["agentEarnsSatang", "commissionSatang"]) if (!(k0 in n) || !(n[k0] === null || Number.isSafeInteger(n[k0]))) bad.push(`${k0} ${fmt(n[k0])}`);
    const m = R(V(await pin("portalHome", "KH", {}), "home").money); if (typeof m.statementComplete !== "boolean") bad.push(`statementComplete ${fmt(m.statementComplete)}`);
    const w05 = OUT.filter((o) => deepStrings(o.r).some((s0) => /^W05\b/.test(s0))).map((o) => o.fn); if (w05.length) bad.push(`W05 ใน ${[...new Set(w05)].join(",")}`);
    eq([...new Set(bad)], [], "รูปผล"); INFO.push(`M-16: quote ${qs.length} · Numbers ${numsAll.length}`);
  });

  await st("X-15", "[service] สแกนลึกผลตัวห่อทุกครั้งที่เรียก (รวมผลผิดพลาด details/warning): คีย์ต้องห้ามในวัตถุ · ในอาร์เรย์ซ้อน · ในสตริง JSON ที่ฝังอยู่ (แตกแล้วสแกน) · ไม่มีค่า id ภายใน (tenantId ร้าน · agentAccountId · identityId · agentUserId) ในค่าใด ๆ · ตัวควบคุม: ตัวสแกนจับคีย์ในสตริง JSON ซ้อนและ id ในค่าได้", () => {
    needP(...PORTAL_FNS);
    const deep = (v: unknown, keys: string[] = [], strs: string[] = [], d = 0): [string[], string[]] => {
      if (d > 12) return [keys, strs];
      if (typeof v === "string") { strs.push(v); const t0 = v.trim(); if (/^[[{]/.test(t0)) { try { deep(JSON.parse(t0), keys, strs, d + 1); } catch { /* ไม่ใช่ JSON */ } } }
      else if (Array.isArray(v)) v.forEach((x) => deep(x, keys, strs, d + 1));
      else { const o = asRec(v); if (o) for (const [k0, x] of Object.entries(o)) { keys.push(k0); deep(x, keys, strs, d + 1); } }
      return [keys, strs];
    };
    const ids = [tA, tB, ...Object.values(AGY).flatMap((a) => [a.acc, a.idn, ...Object.values(a.u).map((u) => u.userId)])].filter(Boolean);
    const scan = (v: unknown): string[] => { const [ks, ss] = deep(v); return [...new Set([...ks.filter((k0) => FORBIDDEN_KEYS.includes(k0)), ...(ss.some((s0) => /^W22\b/.test(s0)) ? ["W22"] : []), ...ids.filter((x) => ss.some((s0) => s0.includes(x))).map(() => "id-ภายใน")])];
    };
    eq([scan({ a: [{ b: JSON.stringify({ c: [{ agentAccountId: 1 }] }) }] }), scan({ msg: `x ${AGY.KA?.acc ?? tA} y` }), scan({ ok: true, items: [[{ x: 1 }]] })], [["agentAccountId"], ["id-ภายใน"], []], "ตัวควบคุม");
    const bad = OUT.map((o) => [o.fn, o.r.ok, scan(o.r)] as const).filter(([, , f]) => f.length).map(([fn, okv, f]) => `${fn}(${String(okv)}):${f.join(",")}`);
    eq([...new Set(bad)], [], "คีย์/ค่าต้องห้ามแบบลึก"); INFO.push(`X-15: สแกนผลตัวห่อ ${OUT.length} ครั้ง (ผิดพลาด ${OUT.filter((o) => o.r.ok !== true).length})`);
  });

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await dropControls(); } catch (e) { console.log(`  ⚠️ ถอดตัวควบคุม: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); const li = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน · ${li[0]?.n ?? "?"} ตัวตน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined); await appPool.end().catch(() => undefined);
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\w+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^(PC|O)-/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS A2.1a · พอร์ทัลเอเจนซี่ (บริการ/VM/สิทธิ์) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ตัวควบคุม/ของเดิม/ข้อสอบ): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
if (PROVISIONAL.length) console.log(`[ชั่วคราว]: ${PROVISIONAL.join(" ")}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
