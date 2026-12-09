// QC — TRIPS A1.8a · ลิงก์ขายของเอเจนซี่ (ส่วนเงิน/สิทธิ์ · ไม่มีจอ): migration AgentLink + CHECK linkId · บริการลิงก์ · resolver + ตรึง attribution
//   ลงตะกร้า + ตรวจซ้ำตอนยืนยัน · ราคาทางลิงก์ (ร้านเก็บ · ส่วนลดจากคอมฯ มีเพดาน) · แถว AgentCommission PAYOUT PENDING · คอมฯ ที่มีผล · ผลของลิงก์ (ถึงกำหนด/รอเดินทาง + CSV)
//   · ด่าน changeTripBooking · ?s
// oracle ของผู้เขียนข้อสอบรอบ 0 (เขียนก่อนมีโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.8.md (§3 §5 §7) + "มติผู้คุม รอบ 1" (L1–L6 + MINOR · ชนะตัวใบ) + scratchpad/a1.8/review-brief-money.md (B-1 M-1…M-5 m-1…m-7 · ข้อตรวจเพิ่ม 10 ข้อ)
// จุดที่ใบ/มติไม่ระบุรูป ⇒ ตรึงค่าที่สมเหตุผลที่สุด = "คำแนะนำของผู้เขียนข้อสอบ OE-n" (บล็อกคอมเมนต์ท้ายไฟล์) · ข้อที่ใช้ OE ติดป้าย [OE-n] ในชื่อข้อ
// กลุ่ม: PC ตัวควบคุม · P0 การจองตรงเดิมทุกสตางค์ (ค่าคงที่ตรึงบนโค้ดฐาน 8fbdd3b89) · MG migration · LK บริการลิงก์ · RS resolver × 3 จุด
//        LB การจองผ่านลิงก์ + ราคา/ส่วนลด/เพดาน · AT attribution ฝั่งเซิร์ฟเวอร์ (L2) · CH ด่านเลื่อน/ย้ายรอบ (L3) · MN ทางเงินของร้าน + สมุดเอเจนซี่
//        EF คอมฯ ที่มีผล (L4) · RR ผลของลิงก์ (L5) · SS ?s · CC ยิงพร้อมกัน · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" · ผลรอบ 0 ที่ถูก: PC + P0 เขียว · ที่เหลือ "ยังไม่สร้าง" · พัง 0
// 🔴 ร้านชั่วคราว slug `trips-a18a-*` ลบใน finally ระดับชุดเสมอ + กวาดค้างตอนเริ่ม · นาฬิกา = ค่าที่ส่งเข้า (NOW = TRIPS_AS_OF) · รอบทดสอบปี 2027
// 🔴 ฟิกซ์เจอร์ที่ใช้ SQL ตรง (ประกาศ): สถานะ TRAVELLED/NO_SHOW/EXPIRED/CANCELLED + แถว TripMoneyEvent ของข้อ EF/RR (ตัวอ่านอ่านอย่างเดียว) · การ์ดราคา NET/MARKUP/100%
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.8a.mts
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { AGENCY_BALANCE_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { PRODUCT_RACHA, TRIPS_AS_OF } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a1.8a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage; // facade trips ดึง next/server ตอน import (แบบ qc-trips-w1.4)
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness (แบบ qc-trips-a1.5a3 + ตัวดัก unhandledRejection) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const INFO: string[] = [];
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const tick = () => new Promise((r) => setImmediate(r));
let INV_TIDS: string[] = [];
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await tick(); await tick();
    if (UNHANDLED.length > u0) throw new AssertFail(`มี promise ล้มที่ไม่มีใครจับระหว่างข้อนี้: ${UNHANDLED.slice(u0, u0 + 2).join(" | ")}`);
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a18aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a18a-";
const EMAIL_PREFIX = "trips-a18a-";
const IDN_MARK = "a18aqc";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA18a${p}${hex(6)}`;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);
const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v);
/** ปัดครึ่งขึ้น a×b/c (สตางค์ · ตัวช่วยของข้อสอบ — ตรวจใน PC-2) */
const mulDivHalfUp = (a: number, b: number, c: number) => { const n = BigInt(a) * BigInt(b); const d = BigInt(c); const q0 = n / d, r0 = n % d; return Number(r0 * BigInt(2) >= d ? q0 + BigInt(1) : q0); }; // ORACLE-EDIT รอบตรวจซ้ำ: ไม่ใช้ BigInt literal (TS2737 · target ES2017 ของโปรเจกต์)
const vatIn = (gross: number) => mulDivHalfUp(gross, 7, 107);

// ═══════════════ สเปก (ใบ A1.8 §3 §5 + มติรอบ 1) ═══════════════
const ADULT = PRODUCT_RACHA.adultSatang, CHILD = PRODUCT_RACHA.childSatang, PARK_ADULT = PRODUCT_RACHA.parkAdultSatang, PARK_CHILD = PRODUCT_RACHA.parkChildSatang;
const CAMERA = 100_000; // รายการเสริม EQUIPMENT (commissionPct 50 ตามค่าเริ่ม trips.line.defaults) — ฟิกซ์เจอร์ของ P5
const CODE_RE = /^[A-Za-z0-9]{22}$/;
/** เลขคิดมือ §5 (สตางค์) + P4/P5/clip ของข้อสอบ */
const HAND = {
  K: { payable: 820_000, vat: 45_794, agentDisc: 0, C: 105_000, wht: 3_150, base: 700_000, payTo: 101_850 }, // ก
  D: { payable: 785_000, vat: 43_505, agentDisc: 35_000, C: 70_000, wht: 2_100, base: 700_000, payTo: 67_900 }, // ข
  Dp: { payable: 814_750, vat: 45_451, agentDisc: 5_250, C: 99_750, wht: 2_993, remit: 717_993 }, // ข′ (พอร์ทัล · % ของคอมฯ — ผ่านทั้งก่อน/หลัง L6)
  C3: { remit: 718_150, set: [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]] as [string, number][] }, // ค
  RS: { payable: 750_000, vat: 41_215, agentDisc: 70_000, C: 35_000 }, // ลิงก์ RS (เพดาน 10% · ลด 10%)
  B3: { payable: 799_000, vat: 44_421, agentDisc: 21_000, C: 84_000, wht: 2_520 }, // ขีด bp (3% · เพดาน 5%)
  H20: { payable: 715_000, vat: 38_925, agentDisc: 105_000, C: 0, wht: 0 }, // ขีดคอมฯ (20% · เพดาน 50% · คอมฯ 105,000)
  P4: { payable: 718_500, vat: 39_154, disc: 70_000, agentDisc: 31_500, C: 63_000, wht: 1_890, base: 630_000 }, // ลิงก์ + โค้ด SEA10 (10%)
  P5: { payable: 882_500, vat: 49_883, agentDisc: 37_500, C: 75_000, wht: 2_250, base: 750_000 }, // + กล้อง 100,000 commissionPct 50
  L6: { payable: 785_000, C: 70_000, wht: 2_100, remit: 717_100 }, // พอร์ทัล ส่วนลด 35,000 = 5% ของ base
  Dpp: 52_500, NS30: 31_500, // ง′ · NO_SHOW รับ 210,000
};
const STALE_CODES = ["STATE_CONFLICT"]; // OE-9 + มติผู้คุมรอบ 2: STATE_CONFLICT + details.reason LINK_INVALID (ORACLE-EDIT รอบ 2 · เดิมรับ STALE|STATE_CONFLICT|PRICE_CHANGED)
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const NOW = new Date(TRIPS_AS_OF);
const at = (ms: number) => ({ now: new Date(NOW.getTime() + ms) });
const N0 = at(0);
const P0_DUMP = join(ROOT, "scratchpad/a1.8/p0-dump.json");

// ═══════════════ P0: ค่าคงที่ที่ตรึงบนโค้ดฐาน 8fbdd3b89 (รอบ 0 · คำนวณจากโค้ดจริงแล้วฝัง — ห้ามแก้นอก ORACLE-EDIT) ═══════════════
// แต่ละกรณี = ใบไม้ตัวเลข/บูลีน/สตริงสำคัญของผล (ตัด id/เวลา/แฮช/ป้าย) · หลังสร้าง: ทุกเส้นทางในค่าคงที่ต้องเท่าเดิม (ช่องใหม่ที่เพิ่มไม่นับ)
const P0_EXPECTED: Record<string, Record<string, unknown>> | null = {
  "Q1 PUBLIC 2A": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":2,"items[0].unitMinor":350000,"items[0].grossMinor":700000,"items[0].discountSatang":0,"items[0].agentDiscountSatang":0,"items[0].amountMinor":700000,"items[0].amountSatang":700000,"items[0].vatSatang":45794,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"RETAIL","items[0].usesCapacity":true,"items[0].commissionSeatQty":2,"items[1].kind":"EXTRA","items[1].paxTypeCode":"ADULT","items[1].qty":2,"items[1].unitMinor":60000,"items[1].grossMinor":120000,"items[1].discountSatang":0,"items[1].agentDiscountSatang":0,"items[1].amountMinor":120000,"items[1].amountSatang":120000,"items[1].vatSatang":0,"items[1].commissionBp":0,"items[1].commissionable":false,"items[1].discountable":false,"items[1].passThrough":true,"items[1].taxKind":"NONE","items[1].priceSource":"RETAIL","items[1].usesCapacity":false,"items[1].commissionSeatQty":0,"totals.grossSatang":820000,"totals.discountSatang":0,"totals.agentDiscountSatang":0,"totals.passThroughSatang":120000,"totals.vatableSatang":700000,"totals.vatBaseSatang":654206,"totals.vatSatang":45794,"totals.payableSatang":820000,"paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":820000,"paymentSchedule[0].vatableSatang":700000,"paymentSchedule[0].passThroughSatang":120000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000},
  "Q2 PUBLIC 1A1C": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":1,"items[0].unitMinor":350000,"items[0].grossMinor":350000,"items[0].discountSatang":0,"items[0].agentDiscountSatang":0,"items[0].amountMinor":350000,"items[0].amountSatang":350000,"items[0].vatSatang":22897,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"RETAIL","items[0].usesCapacity":true,"items[0].commissionSeatQty":1,"items[1].kind":"SEAT","items[1].paxTypeCode":"CHILD","items[1].qty":1,"items[1].unitMinor":245000,"items[1].grossMinor":245000,"items[1].discountSatang":0,"items[1].agentDiscountSatang":0,"items[1].amountMinor":245000,"items[1].amountSatang":245000,"items[1].vatSatang":16028,"items[1].commissionBp":10000,"items[1].commissionable":true,"items[1].discountable":true,"items[1].passThrough":false,"items[1].taxKind":"VAT7","items[1].priceSource":"RETAIL","items[1].usesCapacity":true,"items[1].commissionSeatQty":1,"items[2].kind":"EXTRA","items[2].paxTypeCode":"ADULT","items[2].qty":1,"items[2].unitMinor":60000,"items[2].grossMinor":60000,"items[2].discountSatang":0,"items[2].agentDiscountSatang":0,"items[2].amountMinor":60000,"items[2].amountSatang":60000,"items[2].vatSatang":0,"items[2].commissionBp":0,"items[2].commissionable":false,"items[2].discountable":false,"items[2].passThrough":true,"items[2].taxKind":"NONE","items[2].priceSource":"RETAIL","items[2].usesCapacity":false,"items[2].commissionSeatQty":0,"items[3].kind":"EXTRA","items[3].paxTypeCode":"CHILD","items[3].qty":1,"items[3].unitMinor":30000,"items[3].grossMinor":30000,"items[3].discountSatang":0,"items[3].agentDiscountSatang":0,"items[3].amountMinor":30000,"items[3].amountSatang":30000,"items[3].vatSatang":0,"items[3].commissionBp":0,"items[3].commissionable":false,"items[3].discountable":false,"items[3].passThrough":true,"items[3].taxKind":"NONE","items[3].priceSource":"RETAIL","items[3].usesCapacity":false,"items[3].commissionSeatQty":0,"totals.grossSatang":685000,"totals.discountSatang":0,"totals.agentDiscountSatang":0,"totals.passThroughSatang":90000,"totals.vatableSatang":595000,"totals.vatBaseSatang":556075,"totals.vatSatang":38925,"totals.payableSatang":685000,"paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":685000,"paymentSchedule[0].vatableSatang":595000,"paymentSchedule[0].passThroughSatang":90000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000},
  "Q3 PUBLIC 2A+กล้อง": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":2,"items[0].unitMinor":350000,"items[0].grossMinor":700000,"items[0].discountSatang":0,"items[0].agentDiscountSatang":0,"items[0].amountMinor":700000,"items[0].amountSatang":700000,"items[0].vatSatang":45794,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"RETAIL","items[0].usesCapacity":true,"items[0].commissionSeatQty":2,"items[1].kind":"EXTRA","items[1].qty":1,"items[1].unitMinor":100000,"items[1].grossMinor":100000,"items[1].discountSatang":0,"items[1].agentDiscountSatang":0,"items[1].amountMinor":100000,"items[1].amountSatang":100000,"items[1].vatSatang":6542,"items[1].commissionBp":5000,"items[1].commissionable":true,"items[1].discountable":true,"items[1].passThrough":false,"items[1].taxKind":"VAT7","items[1].priceSource":"RETAIL","items[1].usesCapacity":false,"items[1].commissionSeatQty":0,"items[2].kind":"EXTRA","items[2].paxTypeCode":"ADULT","items[2].qty":2,"items[2].unitMinor":60000,"items[2].grossMinor":120000,"items[2].discountSatang":0,"items[2].agentDiscountSatang":0,"items[2].amountMinor":120000,"items[2].amountSatang":120000,"items[2].vatSatang":0,"items[2].commissionBp":0,"items[2].commissionable":false,"items[2].discountable":false,"items[2].passThrough":true,"items[2].taxKind":"NONE","items[2].priceSource":"RETAIL","items[2].usesCapacity":false,"items[2].commissionSeatQty":0,"totals.grossSatang":920000,"totals.discountSatang":0,"totals.agentDiscountSatang":0,"totals.passThroughSatang":120000,"totals.vatableSatang":800000,"totals.vatBaseSatang":747664,"totals.vatSatang":52336,"totals.payableSatang":920000,"paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":920000,"paymentSchedule[0].vatableSatang":800000,"paymentSchedule[0].passThroughSatang":120000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000},
  "Q4 STAFF 3A SEA10": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":3,"items[0].unitMinor":350000,"items[0].grossMinor":1050000,"items[0].discountSatang":105000,"items[0].agentDiscountSatang":0,"items[0].amountMinor":945000,"items[0].amountSatang":945000,"items[0].vatSatang":61822,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"PROMO","items[0].usesCapacity":true,"items[0].commissionSeatQty":3,"items[1].kind":"EXTRA","items[1].paxTypeCode":"ADULT","items[1].qty":3,"items[1].unitMinor":60000,"items[1].grossMinor":180000,"items[1].discountSatang":0,"items[1].agentDiscountSatang":0,"items[1].amountMinor":180000,"items[1].amountSatang":180000,"items[1].vatSatang":0,"items[1].commissionBp":0,"items[1].commissionable":false,"items[1].discountable":false,"items[1].passThrough":true,"items[1].taxKind":"NONE","items[1].priceSource":"RETAIL","items[1].usesCapacity":false,"items[1].commissionSeatQty":0,"totals.grossSatang":1230000,"totals.discountSatang":105000,"totals.agentDiscountSatang":0,"totals.passThroughSatang":180000,"totals.vatableSatang":945000,"totals.vatBaseSatang":883178,"totals.vatSatang":61822,"totals.payableSatang":1125000,"paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":1125000,"paymentSchedule[0].vatableSatang":945000,"paymentSchedule[0].passThroughSatang":180000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000,"promo.discountSatang":105000},
  "Q5 STAFF 2A1C+กล้อง SEA10": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":2,"items[0].unitMinor":350000,"items[0].grossMinor":700000,"items[0].discountSatang":70000,"items[0].agentDiscountSatang":0,"items[0].amountMinor":630000,"items[0].amountSatang":630000,"items[0].vatSatang":41215,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"PROMO","items[0].usesCapacity":true,"items[0].commissionSeatQty":2,"items[1].kind":"SEAT","items[1].paxTypeCode":"CHILD","items[1].qty":1,"items[1].unitMinor":245000,"items[1].grossMinor":245000,"items[1].discountSatang":24500,"items[1].agentDiscountSatang":0,"items[1].amountMinor":220500,"items[1].amountSatang":220500,"items[1].vatSatang":14425,"items[1].commissionBp":10000,"items[1].commissionable":true,"items[1].discountable":true,"items[1].passThrough":false,"items[1].taxKind":"VAT7","items[1].priceSource":"PROMO","items[1].usesCapacity":true,"items[1].commissionSeatQty":1,"items[2].kind":"EXTRA","items[2].qty":1,"items[2].unitMinor":100000,"items[2].grossMinor":100000,"items[2].discountSatang":10000,"items[2].agentDiscountSatang":0,"items[2].amountMinor":90000,"items[2].amountSatang":90000,"items[2].vatSatang":5888,"items[2].commissionBp":5000,"items[2].commissionable":true,"items[2].discountable":true,"items[2].passThrough":false,"items[2].taxKind":"VAT7","items[2].priceSource":"PROMO","items[2].usesCapacity":false,"items[2].commissionSeatQty":0,"items[3].kind":"EXTRA","items[3].paxTypeCode":"ADULT","items[3].qty":2,"items[3].unitMinor":60000,"items[3].grossMinor":120000,"items[3].discountSatang":0,"items[3].agentDiscountSatang":0,"items[3].amountMinor":120000,"items[3].amountSatang":120000,"items[3].vatSatang":0,"items[3].commissionBp":0,"items[3].commissionable":false,"items[3].discountable":false,"items[3].passThrough":true,"items[3].taxKind":"NONE","items[3].priceSource":"RETAIL","items[3].usesCapacity":false,"items[3].commissionSeatQty":0,"items[4].kind":"EXTRA","items[4].paxTypeCode":"CHILD","items[4].qty":1,"items[4].unitMinor":30000,"items[4].grossMinor":30000,"items[4].discountSatang":0,"items[4].agentDiscountSatang":0,"items[4].amountMinor":30000,"items[4].amountSatang":30000,"items[4].vatSatang":0,"items[4].commissionBp":0,"items[4].commissionable":false,"items[4].discountable":false,"items[4].passThrough":true,"items[4].taxKind":"NONE","items[4].priceSource":"RETAIL","items[4].usesCapacity":false,"items[4].commissionSeatQty":0,"totals.grossSatang":1195000,"totals.discountSatang":104500,"totals.agentDiscountSatang":0,"totals.passThroughSatang":150000,"totals.vatableSatang":940500,"totals.vatBaseSatang":878972,"totals.vatSatang":61528,"totals.payableSatang":1090500,"paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":1090500,"paymentSchedule[0].vatableSatang":940500,"paymentSchedule[0].passThroughSatang":150000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000,"promo.discountSatang":104500},
  "Q6 AGENT AMIX 2A": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":2,"items[0].unitMinor":350000,"items[0].grossMinor":700000,"items[0].discountSatang":0,"items[0].agentDiscountSatang":0,"items[0].amountMinor":700000,"items[0].amountSatang":700000,"items[0].vatSatang":45794,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"RETAIL","items[0].usesCapacity":true,"items[0].commissionSeatQty":2,"items[1].kind":"EXTRA","items[1].paxTypeCode":"ADULT","items[1].qty":2,"items[1].unitMinor":60000,"items[1].grossMinor":120000,"items[1].discountSatang":0,"items[1].agentDiscountSatang":0,"items[1].amountMinor":120000,"items[1].amountSatang":120000,"items[1].vatSatang":0,"items[1].commissionBp":0,"items[1].commissionable":false,"items[1].discountable":false,"items[1].passThrough":true,"items[1].taxKind":"NONE","items[1].priceSource":"RETAIL","items[1].usesCapacity":false,"items[1].commissionSeatQty":0,"totals.grossSatang":820000,"totals.discountSatang":0,"totals.agentDiscountSatang":0,"totals.passThroughSatang":120000,"totals.vatableSatang":700000,"totals.vatBaseSatang":654206,"totals.vatSatang":45794,"totals.payableSatang":820000,"commission.mode":"COMMISSION_PCT","commission.rateSource":"TIER","commission.baseSatang":700000,"commission.rateBp":1500,"commission.fixedSatang":null,"commission.commissionSatang":105000,"commission.commissionInclVatSatang":105000,"commission.collectMode":"AGENT_COLLECTS","commission.sellerOfRecord":"SHOP_PRINCIPAL","commission.vatMode":"NONE","commission.vatRateBp":700,"commission.agencyVatRegistered":false,"commission.commissionVatSatang":0,"commission.clawbackRule":"CLAWBACK_PRO_RATA","commission.wht.applies":true,"commission.wht.payerType":"JURISTIC","commission.wht.payeeType":"TH_JURISTIC","commission.wht.mode":"RATE","commission.wht.rateBp":300,"commission.wht.eWht":false,"commission.wht.whtSatang":3150,"commission.wht.grossUp":true,"commission.wht.remitter":"SHOP","commission.wht.minPerContractSatang":100000,"commission.wht.continuous":"EVERY_PAYMENT","commission.agentDiscountSatang":0,"commission.agentActualSaleSatang":null,"commission.paidSeats":2,"commission.collectFromCustomerSatang":820000,"commission.shopCollectsSatang":0,"commission.remitToShopSatang":718150,"commission.payToAgentSatang":0,"commission.agentEarnsSatang":105000,"commission.currency":"THB","paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":820000,"paymentSchedule[0].vatableSatang":700000,"paymentSchedule[0].passThroughSatang":120000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000},
  "Q7 AGENT PD 2A ลด 5,250": {"currency":"THB","items[0].kind":"SEAT","items[0].paxTypeCode":"ADULT","items[0].qty":2,"items[0].unitMinor":350000,"items[0].grossMinor":700000,"items[0].discountSatang":0,"items[0].agentDiscountSatang":5250,"items[0].amountMinor":694750,"items[0].amountSatang":694750,"items[0].vatSatang":45451,"items[0].commissionBp":10000,"items[0].commissionable":true,"items[0].discountable":true,"items[0].passThrough":false,"items[0].taxKind":"VAT7","items[0].priceSource":"RETAIL","items[0].usesCapacity":true,"items[0].commissionSeatQty":2,"items[1].kind":"EXTRA","items[1].paxTypeCode":"ADULT","items[1].qty":2,"items[1].unitMinor":60000,"items[1].grossMinor":120000,"items[1].discountSatang":0,"items[1].agentDiscountSatang":0,"items[1].amountMinor":120000,"items[1].amountSatang":120000,"items[1].vatSatang":0,"items[1].commissionBp":0,"items[1].commissionable":false,"items[1].discountable":false,"items[1].passThrough":true,"items[1].taxKind":"NONE","items[1].priceSource":"RETAIL","items[1].usesCapacity":false,"items[1].commissionSeatQty":0,"totals.grossSatang":820000,"totals.discountSatang":0,"totals.agentDiscountSatang":5250,"totals.passThroughSatang":120000,"totals.vatableSatang":694750,"totals.vatBaseSatang":649299,"totals.vatSatang":45451,"totals.payableSatang":814750,"commission.mode":"COMMISSION_PCT","commission.rateSource":"TIER","commission.baseSatang":700000,"commission.rateBp":1500,"commission.fixedSatang":null,"commission.commissionSatang":99750,"commission.commissionInclVatSatang":99750,"commission.collectMode":"AGENT_COLLECTS","commission.sellerOfRecord":"SHOP_PRINCIPAL","commission.vatMode":"NONE","commission.vatRateBp":700,"commission.agencyVatRegistered":false,"commission.commissionVatSatang":0,"commission.clawbackRule":"CLAWBACK_PRO_RATA","commission.wht.applies":true,"commission.wht.payerType":"JURISTIC","commission.wht.payeeType":"TH_JURISTIC","commission.wht.mode":"RATE","commission.wht.rateBp":300,"commission.wht.eWht":false,"commission.wht.whtSatang":2993,"commission.wht.grossUp":true,"commission.wht.remitter":"SHOP","commission.wht.minPerContractSatang":100000,"commission.wht.continuous":"EVERY_PAYMENT","commission.agentDiscountSatang":5250,"commission.agentActualSaleSatang":null,"commission.paidSeats":2,"commission.collectFromCustomerSatang":814750,"commission.shopCollectsSatang":0,"commission.remitToShopSatang":717993,"commission.payToAgentSatang":0,"commission.agentEarnsSatang":99750,"commission.currency":"THB","paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amountSatang":814750,"paymentSchedule[0].vatableSatang":694750,"paymentSchedule[0].passThroughSatang":120000,"paymentSchedule[0].dueAtBooking":true,"cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"cancelMinimumLadder[0].daysBefore":30,"cancelMinimumLadder[0].refundBp":10000,"cancelMinimumLadder[1].daysBefore":15,"cancelMinimumLadder[1].refundBp":5000,"cancelMinimumLadder[2].daysBefore":0,"cancelMinimumLadder[2].refundBp":0,"shopCancelRefundBpByReason.EXTERNAL":10000,"shopCancelRefundBpByReason.MIN_NOT_MET":10000,"shopCancelRefundBpByReason.SHOP_FAULT":10000},
  "Q8 quoteTrips PUBLIC 2A": {"lines[0].items[0].kind":"SEAT","lines[0].items[0].qty":2,"lines[0].items[0].unit.satang":350000,"lines[0].items[0].unit.currency":"THB","lines[0].items[0].amount.satang":700000,"lines[0].items[0].amount.currency":"THB","lines[0].items[0].commissionable":true,"lines[0].items[0].discountable":true,"lines[0].items[0].passThrough":false,"lines[0].items[0].taxKind":"VAT7","lines[0].items[0].priceSource":"RETAIL","lines[0].items[1].kind":"EXTRA","lines[0].items[1].qty":2,"lines[0].items[1].unit.satang":60000,"lines[0].items[1].unit.currency":"THB","lines[0].items[1].amount.satang":120000,"lines[0].items[1].amount.currency":"THB","lines[0].items[1].commissionable":false,"lines[0].items[1].discountable":false,"lines[0].items[1].passThrough":true,"lines[0].items[1].taxKind":"NONE","lines[0].items[1].priceSource":"RETAIL","lines[0].available.publicLeft":40,"lines[0].cancelLadder[0].daysBefore":30,"lines[0].cancelLadder[0].refundBp":10000,"lines[0].cancelLadder[1].daysBefore":15,"lines[0].cancelLadder[1].refundBp":5000,"lines[0].cancelLadder[2].daysBefore":0,"lines[0].cancelLadder[2].refundBp":0,"lines[0].paymentSchedule[0].seq":1,"lines[0].paymentSchedule[0].kind":"BALANCE","lines[0].paymentSchedule[0].amount.satang":820000,"lines[0].paymentSchedule[0].amount.currency":"THB","totals.gross.satang":820000,"totals.gross.currency":"THB","totals.discount.satang":0,"totals.discount.currency":"THB","totals.passThrough.satang":120000,"totals.passThrough.currency":"THB","totals.payable.satang":820000,"totals.payable.currency":"THB","cancelLadder[0].daysBefore":30,"cancelLadder[0].refundBp":10000,"cancelLadder[1].daysBefore":15,"cancelLadder[1].refundBp":5000,"cancelLadder[2].daysBefore":0,"cancelLadder[2].refundBp":0,"paymentSchedule[0].seq":1,"paymentSchedule[0].kind":"BALANCE","paymentSchedule[0].amount.satang":820000,"paymentSchedule[0].amount.currency":"THB","holdMinutes":15},
  "B1 สาธารณะ 2A": {"status":"HOLD","channel":"WEB","collectMode":"SHOP","payMethod":"PAY_NOW","contactRoute":"DIRECT","marketingEligible":true,"currency":"THB","accountingState":"NONE","m[0]":820000,"m[1]":0,"m[2]":0,"m[3]":120000,"m[4]":45794,"m[5]":0,"m[6]":0,"m[7]":0,"m[8]":820000,"paidSatang":0,"agentNull":true,"linkNull":true,"staffIsOwner":false,"staffNull":true,"agentUserNull":true,"items[0][1]":2,"items[0][2]":120000,"items[0][3]":0,"items[1][1]":2,"items[1][2]":700000,"items[1][3]":45794,"comm":0,"snap.v":1,"snap.tax.vatRateBp":700,"snap.tax.cancelFeeVat":false,"snap.tax.vatRegistered":true,"snap.tax.pricesIncludeVat":true,"snap.tax.invoiceOnEachPayment":true,"snap.flags.contactRoute":"SHOP","snap.flags.marketingEligible":false,"snap.flags.hidePriceOnVoucher":false,"snap.lines[0].qty":2,"snap.lines[0].kind":"SEAT","snap.lines[0].taxKind":"VAT7","snap.lines[0].unitMinor":350000,"snap.lines[0].vatSatang":45794,"snap.lines[0].grossMinor":700000,"snap.lines[0].amountMinor":700000,"snap.lines[0].passThrough":false,"snap.lines[0].paxTypeCode":"ADULT","snap.lines[0].priceSource":"RETAIL","snap.lines[0].amountSatang":700000,"snap.lines[0].commissionBp":10000,"snap.lines[0].discountable":true,"snap.lines[0].usesCapacity":true,"snap.lines[0].commissionable":true,"snap.lines[0].discountSatang":0,"snap.lines[0].commissionSeatQty":2,"snap.lines[0].agentDiscountSatang":0,"snap.lines[1].qty":2,"snap.lines[1].kind":"EXTRA","snap.lines[1].taxKind":"NONE","snap.lines[1].unitMinor":60000,"snap.lines[1].vatSatang":0,"snap.lines[1].grossMinor":120000,"snap.lines[1].amountMinor":120000,"snap.lines[1].passThrough":true,"snap.lines[1].paxTypeCode":"ADULT","snap.lines[1].priceSource":"RETAIL","snap.lines[1].amountSatang":120000,"snap.lines[1].commissionBp":0,"snap.lines[1].discountable":false,"snap.lines[1].usesCapacity":false,"snap.lines[1].commissionable":false,"snap.lines[1].discountSatang":0,"snap.lines[1].commissionSeatQty":0,"snap.lines[1].agentDiscountSatang":0,"snap.totals.vatSatang":45794,"snap.totals.grossSatang":820000,"snap.totals.payableSatang":820000,"snap.totals.vatBaseSatang":654206,"snap.totals.vatableSatang":700000,"snap.totals.discountSatang":0,"snap.totals.passThroughSatang":120000,"snap.totals.agentDiscountSatang":0,"snap.currency":"THB","snap.cancelLadder[0].refundBp":10000,"snap.cancelLadder[0].daysBefore":30,"snap.cancelLadder[1].refundBp":5000,"snap.cancelLadder[1].daysBefore":15,"snap.cancelLadder[2].refundBp":0,"snap.cancelLadder[2].daysBefore":0,"snap.nameChangeFree":true,"snap.paymentSchedule[0].seq":1,"snap.paymentSchedule[0].kind":"BALANCE","snap.paymentSchedule[0].amountSatang":820000,"snap.paymentSchedule[0].dueAtBooking":true,"snap.paymentSchedule[0].vatableSatang":700000,"snap.paymentSchedule[0].passThroughSatang":120000,"snap.cancelMinimumLadder[0].refundBp":10000,"snap.cancelMinimumLadder[0].daysBefore":30,"snap.cancelMinimumLadder[1].refundBp":5000,"snap.cancelMinimumLadder[1].daysBefore":15,"snap.cancelMinimumLadder[2].refundBp":0,"snap.cancelMinimumLadder[2].daysBefore":0,"snap.shopCancelRefundBpByReason.EXTERNAL":10000,"snap.shopCancelRefundBpByReason.SHOP_FAULT":10000,"snap.shopCancelRefundBpByReason.MIN_NOT_MET":10000},
  "B3 สาธารณะ 2A+กล้อง": {"status":"HOLD","channel":"WEB","collectMode":"SHOP","payMethod":"PAY_NOW","contactRoute":"DIRECT","marketingEligible":true,"currency":"THB","accountingState":"NONE","m[0]":920000,"m[1]":0,"m[2]":0,"m[3]":120000,"m[4]":52336,"m[5]":0,"m[6]":0,"m[7]":0,"m[8]":920000,"paidSatang":0,"agentNull":true,"linkNull":true,"staffIsOwner":false,"staffNull":true,"agentUserNull":true,"items[0][1]":1,"items[0][2]":100000,"items[0][3]":6542,"items[1][1]":2,"items[1][2]":120000,"items[1][3]":0,"items[2][1]":2,"items[2][2]":700000,"items[2][3]":45794,"comm":0,"snap.v":1,"snap.tax.vatRateBp":700,"snap.tax.cancelFeeVat":false,"snap.tax.vatRegistered":true,"snap.tax.pricesIncludeVat":true,"snap.tax.invoiceOnEachPayment":true,"snap.flags.contactRoute":"SHOP","snap.flags.marketingEligible":false,"snap.flags.hidePriceOnVoucher":false,"snap.lines[0].qty":2,"snap.lines[0].kind":"SEAT","snap.lines[0].taxKind":"VAT7","snap.lines[0].unitMinor":350000,"snap.lines[0].vatSatang":45794,"snap.lines[0].grossMinor":700000,"snap.lines[0].amountMinor":700000,"snap.lines[0].passThrough":false,"snap.lines[0].paxTypeCode":"ADULT","snap.lines[0].priceSource":"RETAIL","snap.lines[0].amountSatang":700000,"snap.lines[0].commissionBp":10000,"snap.lines[0].discountable":true,"snap.lines[0].usesCapacity":true,"snap.lines[0].commissionable":true,"snap.lines[0].discountSatang":0,"snap.lines[0].commissionSeatQty":2,"snap.lines[0].agentDiscountSatang":0,"snap.lines[1].qty":1,"snap.lines[1].kind":"EXTRA","snap.lines[1].taxKind":"VAT7","snap.lines[1].unitMinor":100000,"snap.lines[1].vatSatang":6542,"snap.lines[1].grossMinor":100000,"snap.lines[1].amountMinor":100000,"snap.lines[1].passThrough":false,"snap.lines[1].priceSource":"RETAIL","snap.lines[1].amountSatang":100000,"snap.lines[1].commissionBp":5000,"snap.lines[1].discountable":true,"snap.lines[1].usesCapacity":false,"snap.lines[1].commissionable":true,"snap.lines[1].discountSatang":0,"snap.lines[1].commissionSeatQty":0,"snap.lines[1].agentDiscountSatang":0,"snap.lines[2].qty":2,"snap.lines[2].kind":"EXTRA","snap.lines[2].taxKind":"NONE","snap.lines[2].unitMinor":60000,"snap.lines[2].vatSatang":0,"snap.lines[2].grossMinor":120000,"snap.lines[2].amountMinor":120000,"snap.lines[2].passThrough":true,"snap.lines[2].paxTypeCode":"ADULT","snap.lines[2].priceSource":"RETAIL","snap.lines[2].amountSatang":120000,"snap.lines[2].commissionBp":0,"snap.lines[2].discountable":false,"snap.lines[2].usesCapacity":false,"snap.lines[2].commissionable":false,"snap.lines[2].discountSatang":0,"snap.lines[2].commissionSeatQty":0,"snap.lines[2].agentDiscountSatang":0,"snap.totals.vatSatang":52336,"snap.totals.grossSatang":920000,"snap.totals.payableSatang":920000,"snap.totals.vatBaseSatang":747664,"snap.totals.vatableSatang":800000,"snap.totals.discountSatang":0,"snap.totals.passThroughSatang":120000,"snap.totals.agentDiscountSatang":0,"snap.currency":"THB","snap.cancelLadder[0].refundBp":10000,"snap.cancelLadder[0].daysBefore":30,"snap.cancelLadder[1].refundBp":5000,"snap.cancelLadder[1].daysBefore":15,"snap.cancelLadder[2].refundBp":0,"snap.cancelLadder[2].daysBefore":0,"snap.nameChangeFree":true,"snap.paymentSchedule[0].seq":1,"snap.paymentSchedule[0].kind":"BALANCE","snap.paymentSchedule[0].amountSatang":920000,"snap.paymentSchedule[0].dueAtBooking":true,"snap.paymentSchedule[0].vatableSatang":800000,"snap.paymentSchedule[0].passThroughSatang":120000,"snap.cancelMinimumLadder[0].refundBp":10000,"snap.cancelMinimumLadder[0].daysBefore":30,"snap.cancelMinimumLadder[1].refundBp":5000,"snap.cancelMinimumLadder[1].daysBefore":15,"snap.cancelMinimumLadder[2].refundBp":0,"snap.cancelMinimumLadder[2].daysBefore":0,"snap.shopCancelRefundBpByReason.EXTERNAL":10000,"snap.shopCancelRefundBpByReason.SHOP_FAULT":10000,"snap.shopCancelRefundBpByReason.MIN_NOT_MET":10000},
  "B2 หน้าร้าน 2A PAY_LATER": {"status":"CONFIRMED","channel":"COUNTER","collectMode":"SHOP","payMethod":"PAY_LATER","contactRoute":"DIRECT","marketingEligible":true,"currency":"THB","accountingState":"NONE","m[0]":820000,"m[1]":0,"m[2]":0,"m[3]":120000,"m[4]":45794,"m[5]":0,"m[6]":0,"m[7]":0,"m[8]":820000,"paidSatang":0,"agentNull":true,"linkNull":true,"staffIsOwner":true,"staffNull":false,"agentUserNull":true,"items[0][1]":2,"items[0][2]":120000,"items[0][3]":0,"items[1][1]":2,"items[1][2]":700000,"items[1][3]":45794,"comm":0,"snap.v":1,"snap.tax.vatRateBp":700,"snap.tax.cancelFeeVat":false,"snap.tax.vatRegistered":true,"snap.tax.pricesIncludeVat":true,"snap.tax.invoiceOnEachPayment":true,"snap.flags.contactRoute":"SHOP","snap.flags.marketingEligible":false,"snap.flags.hidePriceOnVoucher":false,"snap.lines[0].qty":2,"snap.lines[0].kind":"SEAT","snap.lines[0].taxKind":"VAT7","snap.lines[0].unitMinor":350000,"snap.lines[0].vatSatang":45794,"snap.lines[0].grossMinor":700000,"snap.lines[0].amountMinor":700000,"snap.lines[0].passThrough":false,"snap.lines[0].paxTypeCode":"ADULT","snap.lines[0].priceSource":"RETAIL","snap.lines[0].amountSatang":700000,"snap.lines[0].commissionBp":10000,"snap.lines[0].discountable":true,"snap.lines[0].usesCapacity":true,"snap.lines[0].commissionable":true,"snap.lines[0].discountSatang":0,"snap.lines[0].commissionSeatQty":2,"snap.lines[0].agentDiscountSatang":0,"snap.lines[1].qty":2,"snap.lines[1].kind":"EXTRA","snap.lines[1].taxKind":"NONE","snap.lines[1].unitMinor":60000,"snap.lines[1].vatSatang":0,"snap.lines[1].grossMinor":120000,"snap.lines[1].amountMinor":120000,"snap.lines[1].passThrough":true,"snap.lines[1].paxTypeCode":"ADULT","snap.lines[1].priceSource":"RETAIL","snap.lines[1].amountSatang":120000,"snap.lines[1].commissionBp":0,"snap.lines[1].discountable":false,"snap.lines[1].usesCapacity":false,"snap.lines[1].commissionable":false,"snap.lines[1].discountSatang":0,"snap.lines[1].commissionSeatQty":0,"snap.lines[1].agentDiscountSatang":0,"snap.totals.vatSatang":45794,"snap.totals.grossSatang":820000,"snap.totals.payableSatang":820000,"snap.totals.vatBaseSatang":654206,"snap.totals.vatableSatang":700000,"snap.totals.discountSatang":0,"snap.totals.passThroughSatang":120000,"snap.totals.agentDiscountSatang":0,"snap.currency":"THB","snap.cancelLadder[0].refundBp":10000,"snap.cancelLadder[0].daysBefore":30,"snap.cancelLadder[1].refundBp":5000,"snap.cancelLadder[1].daysBefore":15,"snap.cancelLadder[2].refundBp":0,"snap.cancelLadder[2].daysBefore":0,"snap.nameChangeFree":true,"snap.paymentSchedule[0].seq":1,"snap.paymentSchedule[0].kind":"BALANCE","snap.paymentSchedule[0].amountSatang":820000,"snap.paymentSchedule[0].dueAtBooking":true,"snap.paymentSchedule[0].vatableSatang":700000,"snap.paymentSchedule[0].passThroughSatang":120000,"snap.cancelMinimumLadder[0].refundBp":10000,"snap.cancelMinimumLadder[0].daysBefore":30,"snap.cancelMinimumLadder[1].refundBp":5000,"snap.cancelMinimumLadder[1].daysBefore":15,"snap.cancelMinimumLadder[2].refundBp":0,"snap.cancelMinimumLadder[2].daysBefore":0,"snap.shopCancelRefundBpByReason.EXTERNAL":10000,"snap.shopCancelRefundBpByReason.SHOP_FAULT":10000,"snap.shopCancelRefundBpByReason.MIN_NOT_MET":10000},
};

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string, fresh = false) => (await cols(t, fresh)).some((x) => x.column_name === c);
const pgCode = (e: unknown) => String((e as { code?: unknown }).code ?? "");
async function insertSql(table: string, vals: Rec, strict = false): Promise<{ sql: string; params: unknown[]; id: string }> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  if (!strict) for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  return { sql: `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, params: keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }), id: String(v.id ?? "") };
}
async function insertRow(table: string, vals: Rec, client: pg.Pool | pg.PoolClient = pool, strict = false): Promise<string> { const s = await insertSql(table, vals, strict); await client.query(s.sql, s.params); return s.id; }
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>, commit = false): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await f(c); await c.query(commit ? "COMMIT" : "ROLLBACK"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
/** คำสั่งทีละตัวใน tx เดียว (savepoint) → "<code>:<constraint>" ("" = ผ่าน) · ROLLBACK ทั้งหมด */
async function codesC(steps: (string | [string, Rec] | [string, unknown[]])[]): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try {
        if (typeof s === "string") await c.query(s);
        else if (Array.isArray(s[1])) await c.query(s[0], s[1]);
        else await insertRow(s[0], s[1] as Rec, c, true);
        out.push(""); await c.query("RELEASE SAVEPOINT s");
      } catch (e) { if (e instanceof AssertFail) throw e; out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  });
}
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  try { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); }, true); } catch (e) { console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  try { for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]); } catch { /* ถัง */ }
  try { const us = (await q<{ id: string }>(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])`, [tids])).map((r) => r.id); for (const u of us) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:view:${u}:%`]); } catch { /* ถัง */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } try { await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบผู้ใช้: ${errMsg(e)}`); } }
  try { await pool.query(`DELETE FROM "AgentUser" WHERE "identityId" IN (SELECT id FROM "AgentIdentity" WHERE "displayName" LIKE $1)`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบผู้ใช้เอเจนซี่: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};

// ═══════════════ ค่าคงที่ของใบ (ตรวจก่อน/หลังทุกข้อ) ═══════════════
// LK0: การจองที่มีส่วนลดจากคอมฯ แต่ไม่มีเอเจนซี่และไม่มีแถวคอมฯ (L4 ของมติ — ราคาส่วนลดหลุดถึงการจอง) · LK1: linkId ⇒ agentAccountId null ∧ collectMode SHOP
// LK2: linkId ⇒ มีแถว AgentCommission PAYOUT ของเอเจนซี่ของลิงก์ (ตัวเดียว) · LK3: แถว PAYOUT ต้องเป็นของการจองที่มี linkId · LK4: การจองผ่านลิงก์ไม่มีแถวสมุดเอเจนซี่
const INV_SQL = `
WITH b AS (SELECT * FROM "TripBooking" WHERE "tenantId" = ANY($1::text[]))
SELECT 'LK0 '||b.id AS v FROM b WHERE b."agentAccountId" IS NULL AND b."agentDiscountSatang" > 0 AND NOT EXISTS (SELECT 1 FROM "AgentCommission" c WHERE c."bookingKind" = 'TRIP' AND c."bookingId" = b.id AND c."settleMode" = 'PAYOUT')
UNION ALL SELECT 'LK1 '||b.id FROM b WHERE b."linkId" IS NOT NULL AND (b."agentAccountId" IS NOT NULL OR b."collectMode" <> 'SHOP')
UNION ALL SELECT 'LK2 '||b.id FROM b WHERE b."linkId" IS NOT NULL AND (SELECT count(*) FROM "AgentCommission" c JOIN "AgentLink" l ON l.id = b."linkId" WHERE c."bookingKind" = 'TRIP' AND c."bookingId" = b.id AND c."settleMode" = 'PAYOUT' AND c."agentAccountId" = l."agentAccountId") <> 1
UNION ALL SELECT 'LK3 '||c.id FROM "AgentCommission" c LEFT JOIN b ON b.id = c."bookingId" WHERE c."tenantId" = ANY($1::text[]) AND c."settleMode" = 'PAYOUT' AND (b.id IS NULL OR b."linkId" IS NULL)
UNION ALL SELECT 'LK4 '||e.id FROM "AgentLedgerEntry" e JOIN b ON b.id = e."bookingId" WHERE b."linkId" IS NOT NULL
UNION ALL SELECT 'S1 '||d.id FROM "TripDeparture" d WHERE d."tenantId" = ANY($1::text[]) AND (d.sold < 0 OR d.held < 0 OR d.sold + d.held + d.reserved > d.capacity)
UNION ALL SELECT 'S3 '||d.id FROM "TripDeparture" d LEFT JOIN (SELECT "departureId", sum("qtyPublic" + "qtyAllot")::int AS s FROM "TripHold" WHERE status = 'ACTIVE' GROUP BY 1) x ON x."departureId" = d.id WHERE d."tenantId" = ANY($1::text[]) AND d.held <> COALESCE(x.s, 0)
LIMIT 200`;
async function invA18(tids: string[]): Promise<string[]> {
  const out = (await q<{ v: string }>(INV_SQL, [tids])).map((r) => r.v);
  try { for (const r of (await pool.query(AGENCY_BALANCE_DRIFT_SQL, [tids])).rows as Rec[]) out.push(`L ${String(r.rule)} ${String(r.agentAccountId)}`); } catch (e) { out.push(`L? ${errMsg(e).slice(0, 60)}`); }
  return out;
}
invGuard = invA18;

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  // ── ตัวควบคุมตัวดัก (ก่อนทุกข้อ · positive control ของ "ข้อแดงแทนโพรเซสตาย") ──
  const probe = `qc-a18a-probe-${hex(3)}`;
  void Promise.reject(new Error(probe)); await tick(); await tick(); await sleep(5);
  const trapOk = UNHANDLED.some((x) => x.includes(probe));
  for (let i = UNHANDLED.length - 1; i >= 0; i--) if ((UNHANDLED[i] ?? "").includes(probe)) UNHANDLED.splice(i, 1);

  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const BSI = await tryImport("@/lib/platform/trips-book");
  const LKM = await tryImport("@/lib/modules/agency/links");
  const LKC = await tryImport("@/lib/modules/agency/links-core");
  const ALM = await tryImport("@/lib/modules/trips/agency-link");
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f; };
  const AG = (n: string): AnyFn => { const f = AGI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`facade agency ไม่มี ${n} (${AGI.err.slice(0, 80)})`); return f as AnyFn; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  const P = (mod: { mod: Rec | null; err: string }, n: string): AnyFn => { const f = mod.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} (${mod.err.slice(0, 80)})`); return f as AnyFn; };
  /** บริการลิงก์ (agency/links.ts · หรือ facade agency) — ไม่มี ⇒ ยังไม่สร้าง */
  const lk = (n: string): AnyFn => { const f = LKM.mod?.[n] ?? AGI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: agency/links ไม่มี ${n}`); return f as AnyFn; };
  /** ตัวอ่านฝั่ง trips (trips/agency-link.ts · หรือ facade trips) */
  const al = (n: string): AnyFn => { const f = ALM.mod?.[n] ?? TRI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: trips/agency-link ไม่มี ${n}`); return f as AnyFn; };
  const A18_FNS: [typeof lk, string][] = [[lk, "createAgentLink"], [lk, "revokeAgentLink"], [lk, "listAgentLinks"], [lk, "resolveAgentLinkForBook"], [al, "attributedAgentOf"], [al, "linkResults"]];
  let migOk: boolean | null = null;
  /** ประตูของข้อพฤติกรรมใหม่ (ทั้งไฟล์ใหม่และ hunk ในไฟล์เดิม): บริการ/ตัวอ่านของใบ + คอลัมน์ migration มีครบ — ไม่ครบ ⇒ ยังไม่สร้าง */
  const needA18 = async () => {
    for (const [g, n] of A18_FNS) g(n);
    if (migOk !== true) migOk = (await hasCol("AgentLink", "expiresAt", true)) && (await hasCol("AgentLink", "revokedAt")) && (await hasCol("AgentLink", "unitId"));
    if (!migOk) throw new AssertFail(`${NB}: migration ของ A1.8 (AgentLink.expiresAt/revokedAt/unitId) ยังไม่ลง`);
  };
  const needMig = async () => { if (!(await hasCol("AgentLink", "expiresAt", true))) throw new AssertFail(`${NB}: migration ของ A1.8 ยังไม่ลง (AgentLink.expiresAt)`); };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; } catch (e) { const x = R(e); return /Abort$/.test(String(x.name ?? "")) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 90_000, maxWait: 90_000 }); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return /Abort$/.test(String(x.name ?? "")) || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => R(r.details).reason ?? r.reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string | string[]) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) { const rs = Array.isArray(reason) ? reason : [reason]; ok(rs.includes(String(reasonOf(r))), `${what}: reason ต้อง ${rs.join("|")} ได้ ${fmt(reasonOf(r))}`); }
  };

  // ═══════════════ ฟิกซ์เจอร์ (แบบ qc-trips-a1.5a3 + w1.4: ร้านจด VAT · ราชา + ค่าอุทยานส่งผ่าน · ระดับ B 15% · หน้าจองสาธารณะเปิด) ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ua2"), uB = rid("ub");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB };
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {}; const IDN: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; slug: string; pt: Record<string, string>; cam: string | null };
  const PRD: Record<string, Prod> = {};
  const TIER: Record<string, string> = {};
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}, unitAccess: string[] = ["*"]) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (k: string, tenantId: string, unitId: string, o: { park?: boolean; camera?: boolean } = {}) => {
    const id = rid(`p${k}`), opt = rid(`o${k}`), slug = `a18aqc-${k}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, "");
    await insertRow("TripProduct", { id, tenantId, unitId, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${k}`, en: `Test ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), ageMin: code === "CHILD" ? 4 : code === "ADULT" ? 12 : null, ageMax: code === "CHILD" ? 11 : code === "INFANT" ? 3 : null, countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    if (o.park !== false) await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK_ADULT, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK_ADULT, CHILD: PARK_CHILD }), active: true, sortOrder: 0, updatedAt: new Date() });
    const cam = o.camera ? await insertRow("TripExtra", { id: rid("xcam"), tenantId, unitId, productId: id, kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: CAMERA, currency: "THB", commissionable: true, discountable: true, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "กล้องใต้น้ำ", en: "Camera" }), active: true, sortOrder: 1, updatedAt: new Date() }) : null;
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", CHILD], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, unit: unitId, tenant: tenantId, slug, pt, cam };
  };
  const setV = async (tenant: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", tenant === tA ? USR.oa : USR.ob), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  const agentSet = (acc: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: acc, value });
  const capOf = (acc: string, enabled: boolean, capPct: number) => agentSet(acc, "agency.comm.discountFromCommission", { enabled, capPct });
  const mkAcc = async (k: string, tenant: string, o: { status?: string; unitIds?: string[]; balance?: number; vatRegistered?: boolean } = {}) => {
    const status = o.status ?? "ACTIVE"; const identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: o.unitIds ?? [tenant === tA ? uA : uB], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: o.vatRegistered ?? false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    if (o.balance) {
      await insertRow("AgentLedgerEntry", { tenantId: tenant, agentAccountId: id, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: o.balance, approvalId: "apfx", reasonCode: "OTHER", reason: "ยอดยกมา (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [id, o.balance]);
    }
    ACC[k] = id; IDN[k] = identityId; return id;
  };
  /** การ์ดราคาเฉพาะบัญชี (ฟิกซ์เจอร์ SQL · รูปเดียวกับ qc-trips-a1.3 PC-? ) */
  const mkCard = async (acc: string, prod: string, rate: Rec) => {
    const card = await insertRow("AgentRateCard", { id: rid("card"), tenantId: tA, ownerKind: "AGENT", tierId: null, agentAccountId: acc, name: `qc ${hex(2)}`, status: "ACTIVE", validFrom: "2026-01-01", validTo: null, version: 1, priority: 0, updatedAt: new Date() });
    await insertRow("AgentRate", { id: rid("rate"), tenantId: tA, rateCardId: card, productKind: "TRIP", productId: PRD[prod]?.id, optionId: null, paxTypeId: null, cabinTypeId: null, currency: "THB", priority: 0, active: true, updatedAt: new Date(), ...rate });
  };
  const PARK_TABLE_RATES = [{ label: "เกาะราชา", adultSatang: PARK_ADULT, childSatang: PARK_CHILD, diverSatang: null, effectiveFrom: "2026-11-01" }];
  try {
    await loadTenantTables();
    for (const [t, k, slug] of [[tA, "a", SA], [tB, "b", SB]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.8a ${k}`, slug, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    await mkUser(tA, "s0", "STAFF", {}); await mkUser(tA, "sv", "STAFF", { "agency.account.view": true }); await mkUser(tA, "s1", "STAFF", { "agency.link.manage": true, "agency.account.view": true });
    await mkUser(tA, "sell", "STAFF", { "trips.booking.create": true }); await mkUser(tA, "gone", "STAFF", { "trips.booking.create": true });
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A18 ${STAMP}`, updatedAt: new Date() });
    for (const [t, u] of [[tA, uA], [tA, uA2], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: PARK_TABLE_RATES } },
        { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: u, value: true }]);
    }
    await mkProd("A", tA, uA, { camera: true }); await mkProd("X", tA, uA); await mkProd("A2", tA, uA2); await mkProd("NP", tA, uA, { park: false }); await mkProd("B", tB, uB);
    await insertRow("TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: PRD.A?.id, kind: "PROMO_CODE", params: JSON.stringify({ kind: "PROMO_CODE", code: "SEA10", discountBp: 1_000 }), code: "SEA10", priority: 0, active: true, updatedAt: new Date() });
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    // บัญชี (ร้าน A · ระดับ B 15% · TH_JURISTIC FLAT 3% · A27 1,000 บาท ทุกรายการ)
    for (const k of ["AK", "AD", "AB3", "AH", "AOFF", "ANET", "AMK", "RS", "RSS", "RSC1", "RSC2", "RSC3", "RSC4", "AM9", "ANC", "RA", "AMIX", "PD", "ACC", "LS", "LS2", "LSN", "LSX", "SS", "AT"]) await mkAcc(k, tA);
    await mkAcc("RSU", tA, { unitIds: [uA2] }); await mkAcc("AEX", tA, { vatRegistered: true }); await mkAcc("BB", tB);
    await mkCard(ACC.ANET, "A", { mode: "NET", valueBp: null, valueMinor: 280_000 });
    await mkCard(ACC.AMK, "A", { mode: "MARKUP", valueBp: null, valueMinor: 300_000, markupCapBp: 2_000 });
    await mkCard(ACC.AEX, "NP", { mode: "COMMISSION_PCT", valueBp: 10_000, valueMinor: null });
    await setV(tA, [capOf(ACC.AD, true, 10), capOf(ACC.AB3, true, 5), capOf(ACC.AH, true, 50), capOf(ACC.AOFF, true, 5), ...["RS", "RSS", "RSC1", "RSC2", "RSC3", "RSC4", "RSU", "AT", "ACC"].map((k) => capOf(ACC[k] ?? "", true, 10)),
      capOf(ACC.RA, true, 5), capOf(ACC.PD, true, 5), capOf(ACC.LS, true, 5), capOf(ACC.LSN, false, 5),
      agentSet(ACC.ANC, "agency.comm.clawbackOnCancel", false), agentSet(ACC.AEX, "agency.comm.vatMode", "EXCLUSIVE"),
      agentSet(ACC.AMIX, "agency.money.paymentMethod", "CREDIT"), agentSet(ACC.AMIX, "agency.money.creditLimit", 15_000_000), agentSet(ACC.AMIX, "agency.money.overLimitAction", "BLOCK_NEW")]);
    await setV(tB, [capOf(ACC.BB, true, 10)]);
    // ผู้ขายของเอเจนซี่ AK (salesUserId ของลิงก์ ⇒ TripBooking.agentUserId)
    await insertRow("AgentUser", { id: rid("agu"), identityId: IDN.AK, displayName: `${IDN_MARK} ผู้ขาย AK`, role: "SALES", status: "ACTIVE", updatedAt: new Date() });
    await AG("installAgencyPricingPort")();
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB];
  const AKU = String((await q<{ id: string }>(`SELECT id FROM "AgentUser" WHERE "identityId" = $1`, [IDN.AK ?? ""]).catch(() => []))[0]?.id ?? "");
  const needFx = () => ok(!setupErr && PRD.A && ACC.AK, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);

  // ── รอบ · บริบท · เส้นจองสาธารณะ (ถือ → หน้ายืนยัน → ยืนยัน ผ่าน trips-book จริง) ──
  const depDate = (i: number) => { const d = new Date(Date.UTC(2027, 2, 1 + (i % 28))); return d.toISOString().slice(0, 10); };
  const mkDep = async (k = "A", o: { capacity?: number; date?: string } = {}): Promise<string> => {
    const p = PRD[k] as Prod; const n = seq++; const date = o.date ?? depDate(n); const startsAt = new Date(BKK(date, "07:00").getTime() + (n % 300) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.capacity ?? 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const countOf = async (sql: string, p: unknown[]) => Number((await q<{ n: number }>(sql, p))[0]?.n ?? -1);
  const commRows = async (bookingId: string) => q<Rec>(`SELECT "agentAccountId", "bookingKind", "bookingUnitId", "baseSatang", "rateBp", "commissionSatang", "vatSatang", "whtMode", "whtRateBp", "whtSatang", "clawbackSatang", currency, status, "earnedAt", "settleMode" FROM "AgentCommission" WHERE "bookingId" = $1`, [bookingId]);
  const money = (b: Rec) => [b.grossSatang, b.discountSatang, b.agentDiscountSatang, b.passThroughSatang, b.vatSatang, b.commissionSatang, b.commissionVatSatang, b.whtSatang, b.netToShopSatang].map(num);
  const ledgerOfBooking = async (id: string) => countOf(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "bookingId" = $1`, [id]);
  const headOf = async (acc: string) => (await q<Rec>(`SELECT "balanceSatang"::text AS b, "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1`, [acc]))[0] ?? null;
  const shopCtx = (u = "oa", tenant = tA) => ({ tenantId: tenant, actorUserId: USR[u] });
  const staffCtx = (u = "oa", o: { unit?: string; now?: Date } = {}): Rec => ({ tenantId: tA, unitId: o.unit ?? uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: o.now ?? NOW, locale: "th" });
  const agentCtx = (acc: string, o: { unit?: string; now?: Date } = {}): Rec => ({ tenantId: tA, unitId: o.unit ?? uA, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_a18a" }, now: o.now ?? NOW, locale: "th" });
  let ipN = 0;
  const ck = (): string => { ipN++; const k = P(PUBI, "bookClientKey")(`100.71.${(ipN >> 8) & 255}.${ipN & 255}`); if (typeof k !== "string") throw new AssertFail(`bookClientKey: ${fmt(k)}`); return k; };
  const pubCtx = (ckey: string, o: { unit?: string; now?: Date; tenant?: string } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now: o.now ?? NOW, locale: "th" });
  let phoneN = 0;
  const freshPhone = () => { phoneN++; return `06${String(Number.parseInt(hex(2), 16) % 10_000).padStart(4, "0")}${String(phoneN).padStart(4, "0")}`; };
  const nonceOf = (purpose: "hold" | "confirm") => { const r = P(BSI, "issueBookFormNonce")({ now: new Date(NOW.getTime() - 60_000), scope: { tenantId: tA, purpose } }); if (typeof r !== "string") throw new AssertFail(`nonce: ${fmt(r)}`); return r; };
  const secret = () => String(process.env.SESSION_SECRET ?? ""); // ไม่พิมพ์ · ใช้เฉพาะคิด ref สาธารณะแบบเดียวกับหน้าจอง
  const extraRef = (prod: string) => String(P(PUBI, "bookPublicRef")(secret(), tA, "extra", PRD[prod]?.cam ?? ""));
  const staffCode = (userId: string) => String(P(PUBI, "bookPublicRef")(secret(), tA, "staff", userId));
  const lineA = (dep: string, adults = 2, o: { prod?: string; child?: number; camera?: boolean; promo?: string } = {}): Rec => {
    const p = PRD[o.prod ?? "A"] as Prod;
    return { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: adults }, ...(o.child ? [{ paxTypeId: p.pt.CHILD, qty: o.child }] : [])], extras: o.camera && p.cam ? [{ extraId: p.cam, qty: 1 }] : [], ...(o.promo ? { promoCode: o.promo } : {}) };
  };
  type Flow = { ckey: string; dep: string; summary: Rec | null; q0: Rec; hold: Rec | null; checkout: Rec | null; confirm: Rec | null; bookingId: string; basketToken: string; sel: string; total: number };
  /** เส้นจองสาธารณะจริง: quoteBookSelection → startBookHold → (between) → loadBookCheckout → confirmBookHold · ไม่ assert หลังถือ (ผู้เรียกตัดสิน) */
  const pubFlow = async (o: { dep?: string; prod?: string; adults?: number; camera?: boolean; a?: string | null; s?: string | null; stop?: "summary" | "hold" | "checkout"; between?: () => Promise<void>; holdExtra?: Rec; confirmExtra?: Rec; nonce?: string; skipCheckout?: boolean; name?: string } = {}): Promise<Flow> => {
    const prod = o.prod ?? "A"; const p = PRD[prod] as Prod; const dep = o.dep ?? (await mkDep(prod)); const ckey = ck();
    const d = String((await q<{ d: string }>(`SELECT "localDate"::text AS d FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.d ?? "");
    const t = String(P(PUBI, "bookSlotToken")(tA, dep));
    const sq: Rec = { "n.ADULT": String(o.adults ?? 2), ...(o.camera ? { [`x.${extraRef(prod)}`]: "1" } : {}), ...(o.a ? { a: o.a } : {}), ...(o.s ? { s: o.s } : {}) };
    const q0 = await call(P(BSI, "quoteBookSelection"), { shop: SA, productSlug: p.slug, query: { d, t, ...sq }, acceptLanguage: "th", clientKey: ckey }, N0);
    const summary = asRec(q0.summary); const f: Flow = { ckey, dep, summary, q0, hold: null, checkout: null, confirm: null, bookingId: "", basketToken: "", sel: "", total: Number(summary?.totalSatang ?? -1) };
    ok(q0.ok === true && summary, `quoteBookSelection: ${fmt(q0)}`);
    if (o.stop === "summary") return f;
    const h = await call(P(BSI, "startBookHold"), { shop: SA, productSlug: p.slug, form: { d, t: String(summary?.slotToken ?? t), ...sq, nonce: o.nonce ?? nonceOf("hold"), seen: String(f.total), ...(o.holdExtra ?? {}) }, acceptLanguage: "th", clientKey: ckey }, N0);
    f.hold = h; ok(h.ok === true, `startBookHold: ${fmt(h)}`); f.basketToken = String(h.basketToken); f.sel = String(h.sel);
    if (o.stop === "hold") return f;
    if (o.between) await o.between();
    if (!o.skipCheckout) f.checkout = await call(P(BSI, "loadBookCheckout"), { shop: SA, basketToken: f.basketToken, sel: f.sel, lang: "th", acceptLanguage: "th", clientKey: ckey }, at(5_000));
    if (o.stop === "checkout") return f;
    f.confirm = await call(P(BSI, "confirmBookHold"), { shop: SA, basketToken: f.basketToken, sel: f.sel, form: { name: o.name ?? `ผู้จอง ${hex(2)}`, phone: freshPhone(), email: "", accept: "on", nonce: nonceOf("confirm"), seen: String(f.total), ...(o.confirmExtra ?? {}) }, clientKey: ckey }, at(10_000));
    if (f.confirm.ok === true) f.bookingId = String((await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "publicTokenHash" = $1`, [sha256hex(String(f.confirm.token))]))[0]?.id ?? "");
    return f;
  };
  const pubBook = async (o: Parameters<typeof pubFlow>[0] = {}) => { const f = await pubFlow(o); ok(f.confirm?.ok === true && f.bookingId, `ยืนยัน: ${fmt(f.confirm)} · หน้ายืนยัน ${fmt(f.checkout).slice(0, 120)}`); return f; };
  const basketOf = async (basketToken: string) => (await q<Rec>(`SELECT id, status, attribution FROM "SellBasket" WHERE "publicTokenHash" = $1`, [sha256hex(basketToken)]))[0] ?? {};
  // ── ทางบริการตรง (PUBLIC) ──
  type SvcHold = { ckey: string; lines: Rec[]; quote: Rec; quoteId: string; quoteExpiresAt: string; payable: number; holdIds: string[]; basketId: string; basketToken: string };
  const svcHold = async (dep: string, linkId: string | null, o: { adults?: number } = {}): Promise<SvcHold> => {
    const ckey = ck(); const lines = [lineA(dep, o.adults ?? 2)]; const quote: Rec = { lines, ...(linkId ? { attribution: { linkId } } : {}) };
    const qt = V(await call(T("quoteTrips"), pubCtx(ckey), quote), "quoteTrips PUBLIC"); const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pubCtx(ckey), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips PUBLIC");
    return { ckey, lines, quote, quoteId: String(qt.quoteId), quoteExpiresAt: String(qt.expiresAt), payable: Number(R(R(qt.totals).payable).satang), holdIds: (h.holdIds as string[]) ?? [], basketId: String(h.basketId), basketToken };
  };
  const svcConfirm = (h: SvcHold, o: { key?: string; quote?: Rec; booker?: Rec; now?: Date } = {}) => call(T("confirmTrips"), pubCtx(h.ckey, { now: o.now ?? at(10_000).now }), { holdIds: h.holdIds, basketId: h.basketId, basketToken: h.basketToken, quote: o.quote ?? { lines: h.lines }, quoteId: h.quoteId, idempotencyKey: o.key ?? key("bc"), booker: o.booker ?? { name: "ผู้จอง บริการ", phone: freshPhone() }, pay: { method: "PAY_NOW" } });
  const bookingOfConfirm = (r: Rec) => String(asArr(r.value)[0]?.bookingId ?? "");
  const holdStatus = async (holdId: string) => String((await q<Rec>(`SELECT status FROM "TripHold" WHERE id = $1`, [holdId]))[0]?.status ?? "");
  // ── ลิงก์ (ผ่านบริการ · รูปผล OE-1) ──
  const LINK: Record<string, { id: string; code: string; acc: string }> = {};
  const linkOf = (v: Rec): Rec => R(v.link ?? v);
  const mkLink = async (tag: string, accKey: string, o: Rec = {}, ctx: Rec = shopCtx()): Promise<{ id: string; code: string; acc: string }> => {
    const r = await call(lk("createAgentLink"), ctx, { agentAccountId: ACC[accKey], showBrand: true, idempotencyKey: key("lk"), ...o }, N0);
    const l = linkOf(V(r, `createAgentLink ${tag}`)); ok(typeof l.id === "string" && typeof l.code === "string", `createAgentLink ${tag}: ผลไม่มี link.id/link.code (OE-1) ${fmt(r)}`);
    LINK[tag] = { id: String(l.id), code: String(l.code), acc: ACC[accKey] ?? "" }; return LINK[tag];
  };
  const revoke = async (tag: string, u = "oa") => call(lk("revokeAgentLink"), shopCtx(u), { linkId: LINK[tag]?.id }, N0);
  const linkRow = async (id: string) => (await q<Rec>(`SELECT * FROM "AgentLink" WHERE id = $1`, [id]))[0] ?? {};
  const qLine = async (ctx: Rec, line: Rec, opts: Rec = {}) => V(await call(T("quoteTripLine"), ctx, line, opts), "quoteTripLine");
  const sumQ = (v: Rec) => { const t = R(v.totals), c = asRec(v.commission); return { payable: t.payableSatang, vat: t.vatSatang, disc: t.discountSatang, agentDisc: t.agentDiscountSatang, base: c?.baseSatang ?? null, C: c?.commissionSatang ?? null, wht: c ? R(c.wht).whtSatang : null, payTo: c?.payToAgentSatang ?? null, remit: c?.remitToShopSatang ?? null, collect: c?.collectMode ?? null, agent: c?.agentAccountId ?? null }; };
  const linkResults = async (q0: Rec, ctx: Rec = shopCtx()) => V(await call(al("linkResults"), ctx, q0, N0), "linkResults");
  const rowsOfResult = (v: Rec) => asArr(v.rows ?? v.bookings);
  const linksOfResult = (v: Rec) => asArr(v.links ?? v.perLink);
  const effOf = (r: Rec) => Number(num(r.effectiveCommissionSatang ?? r.commissionSatang ?? NaN));
  const setStatus = async (id: string, status: string) => q(`UPDATE "TripBooking" SET status = $2, version = version + 1 WHERE id = $1`, [id, status]);
  const moneyEvent = async (b: Rec, kind: string, amount: number, pt: number) => insertRow("TripMoneyEvent", { id: rid("me"), tenantId: tA, unitId: b.unitId, bookingId: b.id, kind, amountSatang: amount, vatSatang: 0, passThroughSatang: pt, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `qc:${hex(8)}`, updatedAt: new Date() });

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม (เขียวก่อนมีงาน · ตัวช่วยของข้อสอบถูก · เส้นเดิมทำงาน)");
  await st("PC-1", "[db] ตารางที่ข้อสอบใช้มีครบ: AgentLink (code agentAccountId discountBp showBrand active) · AgentCommission (settleMode status) · TripBooking.linkId/salesStaffId/agentUserId/agentDiscountSatang · SellBasket.attribution · TripLinkStat.linkId · AuditLog", async () => {
    for (const [t, cs] of [["AgentLink", ["code", "agentAccountId", "discountBp", "showBrand", "active", "productId"]], ["AgentCommission", ["settleMode", "status", "earnedAt", "whtSatang"]], ["TripBooking", ["linkId", "salesStaffId", "agentUserId", "agentDiscountSatang", "netToShopSatang"]], ["SellBasket", ["attribution"]], ["TripLinkStat", ["linkId", "views"]], ["AuditLog", ["action", "targetId"]]] as const)
      for (const c of cs) ok(await hasCol(t, c), `ไม่มี ${t}.${c}`);
  });
  await st("PC-2", "[pure] ตัวช่วยของข้อสอบ + เลขคิดมือ §5: VAT ก 45,794 · ข 43,505 · ข′ 45,451 · RS 41,215 · B3 44,421 · H20 38,925 · P4 39,154 · P5 49,883 · WHT ข′ round½↑(2,992.5)=2,993 · ค Σ 718,150 · ง′ 105,000 − round(105,000×350,000/700,000) = 52,500 · NO_SHOW 105,000×210,000/700,000 = 31,500 · ร้านสุทธิก่อน VAT ข = ก (715,000) · ข หลัง VAT +2,289 (m-1)", () => {
    eq([vatIn(700_000), vatIn(665_000), vatIn(694_750), vatIn(630_000), vatIn(679_000), vatIn(595_000), vatIn(598_500), vatIn(762_500)], [HAND.K.vat, HAND.D.vat, HAND.Dp.vat, HAND.RS.vat, HAND.B3.vat, HAND.H20.vat, HAND.P4.vat, HAND.P5.vat], "VAT");
    eq([mulDivHalfUp(99_750, 300, 10_000), mulDivHalfUp(105_000, 300, 10_000), mulDivHalfUp(70_000, 300, 10_000)], [HAND.Dp.wht, HAND.K.wht, HAND.D.wht], "WHT");
    eq(HAND.C3.set.reduce((a, [, v]) => a + v, 0), HAND.C3.remit, "Σ ค");
    eq([105_000 - mulDivHalfUp(105_000, 350_000, 700_000), mulDivHalfUp(105_000, 210_000, 700_000)], [HAND.Dpp, HAND.NS30], "ง′ · NO_SHOW");
    eq([HAND.D.payable - HAND.D.C, HAND.K.payable - HAND.K.C, (HAND.D.payable - HAND.D.vat - HAND.D.C) - (HAND.K.payable - HAND.K.vat - HAND.K.C), HAND.K.vat - HAND.D.vat], [715_000, 715_000, 2_289, 2_289], "m-1");
    eq([HAND.K.C - HAND.K.wht, HAND.D.C - HAND.D.wht, Math.min(mulDivHalfUp(700_000, 1_000, 10_000), mulDivHalfUp(700_000, 500, 10_000), 105_000)], [HAND.K.payTo, HAND.D.payTo, 35_000], "จ่ายเอเจนซี่ · d ข");
    eq([Math.min(mulDivHalfUp(750_000, 1_000, 10_000), mulDivHalfUp(750_000, 500, 10_000), mulDivHalfUp(750_000, 1_500, 10_000)), 700_000 + 100_000 + 120_000 - 37_500, Math.min(63_000, 31_500, 94_500), 630_000 + 120_000 - 31_500], [37_500, HAND.P5.payable, 31_500, HAND.P4.payable], "P4 P5");
  });
  await st("PC-3", "[db] ฟิกซ์เจอร์: ร้าน A/B · สินค้าราชา (ผู้ใหญ่ 3,500 · อุทยาน 600 ส่งผ่าน · กล้อง 1,000 EQUIPMENT) · X · A2 (หน่วยอื่น) · NP (ไม่มีอุทยาน) · โค้ด SEA10 · ระดับ B · 29 บัญชี · การ์ด NET/MARKUP/100% · หน้าจองเปิด · port ราคาเอเจนซี่ติดตั้ง", () => { needFx(); ok(AKU, "ไม่มีผู้ขายเอเจนซี่"); });
  await st("PC-4", "[db] ตัวดัก unhandledRejection ทำงาน (positive control: promise ที่ไม่มีใครจับถูกจด ไม่ทำโพรเซสตาย)", () => ok(trapOk, "ตัวดักไม่เห็น promise ทดสอบ"));
  let PC5: Flow | null = null;
  await st("PC-5", "[service] ตัวควบคุมเส้นจองสาธารณะเดิม (ไม่มีลิงก์): หน้าสินค้า 820,000 → ถือ → หน้ายืนยัน 820,000 → ยืนยัน ⇒ การจอง HOLD · agentAccountId/linkId null · collectMode SHOP · VAT 45,794 · ไม่มีแถว AgentCommission", async () => {
    needFx(); const f = await pubBook(); PC5 = f; const b = await bk(f.bookingId);
    eq([f.total, num(R(R(f.checkout?.vm).summary).totalSatang), b.status, b.agentAccountId, b.linkId, b.collectMode, num(b.vatSatang), (await commRows(f.bookingId)).length], [820_000, 820_000, "HOLD", null, null, "SHOP", HAND.K.vat, 0], "การจองตรง");
  });
  await st("PC-6", "[service] ตัวควบคุม A1.5 (กรณี ค): เอเจนซี่ AMIX (CREDIT) ยืนยันผ่าน prepareAgencyConfirm/confirmAgencyHoldInTx ⇒ CONFIRMED · สมุด 4 แถว Σ +718,150 (เดบิตทั้งชุด) · AgentCommission NETTED PENDING 105,000", async () => {
    needFx(); const d = await mkDep(); const h = rid("h");
    await insertRow("TripHold", { id: h, tenantId: tA, unitId: uA, departureId: d, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: ACC.AMIX, allotmentId: null, qtyPublic: 2, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${ACC.AMIX}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(NOW.getTime() + 2 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + 2 WHERE id = $1`, [d]);
    const p = V(await call(T("prepareAgencyConfirm"), agentCtx(ACC.AMIX), { holdId: h, pax: [{ paxTypeId: PRD.A?.pt.ADULT, qty: 2 }], booker: { name: "Jonas Weber", phone: "+66812345678" }, agentRef: "PTD-2291", expectedRemitSatang: HAND.C3.remit, idempotencyKey: key("cf") }), "prepare");
    const v = V(await inTx(tA, uA, (tx) => T("confirmAgencyHoldInTx")(tx, p) as Promise<unknown>), "confirm");
    const rows = await q<Rec>(`SELECT kind, "amountSatang" FROM "AgentLedgerEntry" WHERE "bookingId" = $1 ORDER BY seq`, [v.bookingId]);
    eq([v.status, rows.map((r) => [r.kind, num(r.amountSatang)]), (await headOf(ACC.AMIX ?? ""))?.b], ["CONFIRMED", HAND.C3.set, String(HAND.C3.remit)], "ค");
    eq((await commRows(String(v.bookingId))).map((c) => [c.settleMode, c.status, num(c.commissionSatang)]), [["NETTED", "PENDING", 105_000]], "คอมฯ NETTED");
  });
  await st("PC-7", "[service] ตัวควบคุมพอร์ทัล ข′ (โค้ดวันนี้ · ผ่านทั้งก่อน/หลัง L6): บัญชี PD เพดาน 5% · agentDiscountSatang 5,250 ⇒ 814,750 · VAT 45,451 · คอมฯ 99,750 · WHT 2,993 · ส่งร้าน 717,993", async () => {
    needFx(); const v = sumQ(await qLine(agentCtx(ACC.PD ?? ""), lineA(await mkDep()), { agentDiscountSatang: 5_250 }));
    eq([v.payable, v.vat, v.agentDisc, v.C, v.wht, v.remit], [HAND.Dp.payable, HAND.Dp.vat, HAND.Dp.agentDisc, HAND.Dp.C, HAND.Dp.wht, HAND.Dp.remit], "ข′");
  });
  await st("PC-8", "[db] ตัวตรวจค่าคงที่ของใบจับได้ (positive control): การจองดิบ agentDiscountSatang 1 ไม่มีเอเจนซี่/แถวคอมฯ ⇒ LK0 · ลบแล้วหาย · บนฟิกซ์เจอร์สะอาด", async () => {
    needFx(); eq(await invA18([tA, tB]), [], "ฟิกซ์เจอร์"); const id = rid("bkraw");
    await insertRow("TripBooking", { id, tenantId: tA, unitId: uA, code: `TR-QC-${hex(3)}`, publicTokenHash: hex(32), status: "CONFIRMED", productId: PRD.A?.id, departureId: rid("d"), travelDate: "2027-03-10", channel: "WEB", agentAccountId: null, collectMode: "SHOP", payMethod: "PAY_NOW", contactRoute: "DIRECT", currency: "THB", grossSatang: 820_000, discountSatang: 0, agentDiscountSatang: 1, passThroughSatang: 120_000, vatSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, netToShopSatang: 819_999, accountingState: "NONE", policySnapshot: "{}", updatedAt: new Date() });
    try { ok((await invA18([tA])).includes(`LK0 ${id}`), "ไม่จับ LK0"); } finally { await q(`DELETE FROM "TripBooking" WHERE id = $1`, [id]); }
    eq(await invA18([tA]), [], "หลังลบ");
  });

  // ═══════════════ P0 การจองตรงได้ผลเดิมทุกสตางค์ ═══════════════
  section("P0", "การจองตรง (ไม่มีลิงก์) ได้ผลเดิมทุกสตางค์ — ค่าคงที่ตรึงบนโค้ดฐาน 8fbdd3b89 (ราคา/ยอด/VAT/คอมฯ พอร์ทัล/snapshot)");
  const KEEP_STR = new Set(["kind", "paxTypeCode", "priceSource", "collectMode", "clawbackRule", "vatMode", "mode", "currency", "status", "earnedAt", "rateSource", "sellerOfRecord", "basis", "channel", "contactRoute", "payMethod", "extraKind", "taxKind", "payerType", "payeeType", "remitter", "continuous", "accountingState"]);
  const DROP_KEY = (k: string) => /(^id$|Id$|Ids$|Hash$|At$|^quoteId$|fingerprint|^token$|^ref$|^refId$|itemRef|^policy$|policySnapshot|^sources$|^warnings$|^version$|^code$|^label$|^name$|^title$|^fx$|^at$|Ymd$|^priceTrace$|^note$|Th$|^booker$|^passengers$)/.test(k);
  const flat = (v: unknown, p = "", out: Record<string, unknown> = {}): Record<string, unknown> => {
    if (Array.isArray(v)) v.forEach((x, i) => flat(x, `${p}[${i}]`, out));
    else if (v !== null && typeof v === "object" && !(v instanceof Date)) { for (const [k, x] of Object.entries(v as Rec)) { if (DROP_KEY(k)) continue; flat(x, p ? `${p}.${k}` : k, out); } }
    else if (typeof v === "number" || typeof v === "boolean") out[p] = v;
    else if (typeof v === "string" && KEEP_STR.has((p.split(".").pop() ?? "").replace(/\[\d+\]$/, ""))) out[p] = v;
    else if (v === null && /Satang$|Bp$|Minor$/.test(p.split(".").pop() ?? "")) out[p] = null;
    return out;
  };
  const P0_ACT: Record<string, Record<string, unknown>> = {};
  const bookingMap = async (id: string): Promise<Record<string, unknown>> => {
    const b = await bk(id);
    return flat({ status: b.status, channel: b.channel, collectMode: b.collectMode, payMethod: b.payMethod, contactRoute: b.contactRoute, marketingEligible: b.marketingEligible, currency: b.currency, accountingState: b.accountingState,
      m: money(b), paidSatang: num(b.paidSatang), agentNull: b.agentAccountId === null, linkNull: b.linkId === null, staffIsOwner: b.salesStaffId === USR.oa, staffNull: b.salesStaffId === null, agentUserNull: b.agentUserId === null,
      items: (await q<Rec>(`SELECT kind, qty, "amountSatang", "vatSatang" FROM "TripBookingItem" WHERE "bookingId" = $1 ORDER BY kind, "amountSatang", qty`, [id])).map((x) => [x.kind, num(x.qty), num(x.amountSatang), num(x.vatSatang)]),
      comm: (await commRows(id)).length, snap: b.policySnapshot });
  };
  let p0Err = "";
  try {
    needFx(); const d0 = await mkDep(); const dS = await mkDep();
    const pq = async (tag: string, ctx: Rec, line: Rec, opts: Rec = {}) => { P0_ACT[tag] = flat(await qLine(ctx, line, opts)); };
    await pq("Q1 PUBLIC 2A", pubCtx(ck()), lineA(d0)); await pq("Q2 PUBLIC 1A1C", pubCtx(ck()), lineA(d0, 1, { child: 1 })); await pq("Q3 PUBLIC 2A+กล้อง", pubCtx(ck()), lineA(d0, 2, { camera: true }));
    await pq("Q4 STAFF 3A SEA10", staffCtx(), lineA(d0, 3, { promo: "SEA10" })); await pq("Q5 STAFF 2A1C+กล้อง SEA10", staffCtx(), lineA(d0, 2, { child: 1, camera: true, promo: "SEA10" }));
    await pq("Q6 AGENT AMIX 2A", agentCtx(ACC.AMIX ?? ""), lineA(d0)); await pq("Q7 AGENT PD 2A ลด 5,250", agentCtx(ACC.PD ?? ""), lineA(d0), { agentDiscountSatang: 5_250 });
    P0_ACT["Q8 quoteTrips PUBLIC 2A"] = flat(V(await call(T("quoteTrips"), pubCtx(ck()), { lines: [lineA(d0)] }), "quoteTrips"));
    const f1 = await pubBook({ dep: d0 }); P0_ACT["B1 สาธารณะ 2A"] = await bookingMap(f1.bookingId);
    const f3 = await pubBook({ dep: d0, camera: true }); P0_ACT["B3 สาธารณะ 2A+กล้อง"] = await bookingMap(f3.bookingId);
    const lines = [lineA(dS)]; const qt = V(await call(T("quoteTrips"), staffCtx(), { lines }), "quoteTrips STAFF");
    const r2 = await call(T("bookTripsNow"), staffCtx(), { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("dir"), booker: { name: "ลูกค้าตรง ทดสอบ", phone: freshPhone() }, pay: { method: "PAY_LATER" } });
    ok(r2.ok === true, `bookTripsNow: ${fmt(r2)}`); P0_ACT["B2 หน้าร้าน 2A PAY_LATER"] = await bookingMap(bookingOfConfirm(r2));
  } catch (e) { p0Err = e instanceof AssertFail ? e.message : errMsg(e); }
  if (!P0_EXPECTED && !p0Err) { try { mkdirSync(dirname(P0_DUMP), { recursive: true }); writeFileSync(P0_DUMP, JSON.stringify(P0_ACT, null, 1)); INFO.push(`P0: เขียนค่าจริงของรอบนี้ที่ ${P0_DUMP} (${Object.keys(P0_ACT).length} กรณี · ${Object.values(P0_ACT).reduce((a, m) => a + Object.keys(m).length, 0)} ช่อง)`); } catch (e) { INFO.push(`P0 dump: ${errMsg(e)}`); } }
  const p0Cases = P0_EXPECTED ? Object.keys(P0_EXPECTED) : ["Q1 PUBLIC 2A", "Q2 PUBLIC 1A1C", "Q3 PUBLIC 2A+กล้อง", "Q4 STAFF 3A SEA10", "Q5 STAFF 2A1C+กล้อง SEA10", "Q6 AGENT AMIX 2A", "Q7 AGENT PD 2A ลด 5,250", "Q8 quoteTrips PUBLIC 2A", "B1 สาธารณะ 2A", "B2 หน้าร้าน 2A PAY_LATER", "B3 สาธารณะ 2A+กล้อง"];
  for (const [i, c] of p0Cases.entries()) {
    await st(`P0-${i + 1}`, `[service] ${c}: ทุกช่องที่ตรึงบนโค้ดฐาน (ยอด · VAT · บรรทัด · คอมฯ พอร์ทัล · คอลัมน์การจอง · snapshot) เท่าเดิม — ช่องใหม่ไม่นับ`, () => {
      ok(!p0Err, `สร้างกรณี P0 ไม่สำเร็จ: ${p0Err}`);
      ok(P0_EXPECTED, `ค่าคงที่ P0 ยังไม่ตรึง (รอบเก็บค่า · ดู ${P0_DUMP})`);
      const exp = R(P0_EXPECTED?.[c]), act = P0_ACT[c] ?? {}; ok(Object.keys(exp).length > 10, `ค่าคงที่ ${c} ว่าง`);
      const diff = Object.entries(exp).filter(([k, v]) => !isDeepStrictEqual(act[k], v)).map(([k, v]) => `${k}: ${fmt(act[k])}≠${fmt(v)}`);
      eq(diff.slice(0, 6), [], `${c} (${diff.length} ช่องต่าง)`);
    });
  }

  // ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 3ก): กรณี P0 เพิ่มที่ hunk ของผู้สร้างแตะ — ค่าคาดคิดมือ/จากสูตรโค้ดฐาน (โค้ดฐานไม่มีการจอง SHOP_COLLECTS ทางพอร์ทัล · บรรทัด VAT ของการจองตรงไม่มีส่วนลดจากคอมฯ)
  await st("P0-12", "[service] P0 (เพิ่ม): หน้าสินค้าการจองตรง 2 ผู้ใหญ่ + กล้อง (ร้านคิดราคารวม VAT) ⇒ สรุป 920,000 · vatNote INCLUDED · บรรทัด [SEAT 2×350,000=700,000] [EXTRA กล้อง 1×100,000] [EXTRA อุทยาน 2×60,000=120,000 ส่งผ่าน] · ไม่มีบรรทัด VAT แยก (lineVMs ที่ผู้สร้างแก้ :500)", async () => {
    needFx(); const f = await pubFlow({ camera: true, stop: "summary" }); const s0 = R(f.summary);
    eq([f.total, s0.vatNote, asArr(s0.lines).map((l) => [l.kind, num(l.qty), num(l.unitSatang), num(l.amountSatang), l.passThrough]).sort((a, b) => String(a).localeCompare(String(b)))],
      [920_000, "INCLUDED", [["EXTRA", 1, CAMERA, CAMERA, false], ["EXTRA", 2, PARK_ADULT, 2 * PARK_ADULT, true], ["SEAT", 2, ADULT, 2 * ADULT, false]].sort((a, b) => String(a).localeCompare(String(b)))], "สรุป");
  });
  await st("P0-13", "[service] P0 (เพิ่ม · booking-core :279): เอเจนซี่ SHOP_COLLECTS (A10 ชั้น AGENT) ทางพอร์ทัล — ใบเสนอราคา 820,000 · VAT 45,794 · คอมฯ 105,000 · WHT 3,150 · shopCollects 820,000 · payToAgent 101,850 (สูตรโค้ดฐาน) · ยืนยันทางพอร์ทัลยัง FORBIDDEN SHOP_COLLECTS_A18 (ไม่มีการจอง SHOP_COLLECTS ทางพอร์ทัล ⇒ netToShop ใหม่ไม่กระทบการจองเอเจนซี่เดิม) · ไม่เขียน", async () => {
    needFx(); const acc = ACC.SCX ?? (await mkAcc("SCX", tA)); await setV(tA, [agentSet(acc, "agency.money.collector", "SHOP_COLLECTS")]);
    const d = await mkDep(); const v = await qLine(agentCtx(acc), lineA(d)); const s0 = sumQ(v); const c = R(v.commission);
    eq([s0.payable, s0.vat, s0.C, s0.wht, s0.collect, num(c.shopCollectsSatang), s0.payTo], [820_000, HAND.K.vat, HAND.K.C, HAND.K.wht, "SHOP_COLLECTS", 820_000, HAND.K.payTo], "ใบเสนอราคา");
    const h = rid("h");
    await insertRow("TripHold", { id: h, tenantId: tA, unitId: uA, departureId: d, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: 2, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(NOW.getTime() + 2 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + 2 WHERE id = $1`, [d]);
    const r = await call(T("prepareAgencyConfirm"), agentCtx(acc), { holdId: h, pax: [{ paxTypeId: PRD.A?.pt.ADULT, qty: 2 }], booker: { name: "Jonas Weber", phone: "+66812345678" }, agentRef: "PTD-2291", expectedRemitSatang: 0, idempotencyKey: key("cf") });
    codeR(r, "FORBIDDEN", "พอร์ทัล SHOP_COLLECTS", "SHOP_COLLECTS_A18"); eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d]), 0, "ไม่เขียน");
  });

  // ═══════════════ MG migration ═══════════════
  section("MG", "migration agency_a18: AgentLink (รหัสสุ่ม 22 · หมดอายุ · เพิกถอน · หน่วย) + CHECK linkId (m-2/M10) + ดัชนี");
  await st("MG-1", "[db] AgentLink มีคอลัมน์ใหม่ unitId expiresAt revokedAt revokedById createdById version (int ค่าเริ่ม 0) · _prisma_migrations มีแถว agency_a18 ที่ลงสำเร็จ", async () => {
    await needMig(); for (const c of ["unitId", "expiresAt", "revokedAt", "revokedById", "createdById", "version"]) ok(await hasCol("AgentLink", c), `ไม่มี AgentLink.${c}`);
    const v = (await cols("AgentLink")).find((c) => c.column_name === "version"); ok(v?.data_type === "integer" && /0/.test(String(v.column_default)), `version: ${fmt(v)}`);
    ok(await countOf(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name LIKE '%agency_a18%' AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, []) === 1, "ไม่มีแถว migration agency_a18");
  });
  const rawLink = (o: Rec = {}): Rec => ({ id: rid("lnk"), tenantId: tA, agentAccountId: ACC.LSX, code: randomBytes(32).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 22), showBrand: true, active: true, updatedAt: new Date(), ...o });
  await st("MG-2", "[db] CHECK รหัส ^[A-Za-z0-9]{22}$: 22 ตัวผ่าน · 21/23 ตัว · มี '-' '_' · รหัสอ่านง่าย 'PTD' ⇒ 23514 · (tenantId, code) ซ้ำ ⇒ 23505", async () => {
    await needMig(); const good = rawLink(); const c22 = String(good.code);
    const r = await codesC([["AgentLink", good], ["AgentLink", rawLink({ code: c22.slice(0, 21) })], ["AgentLink", rawLink({ code: `${c22}A` })], ["AgentLink", rawLink({ code: `${c22.slice(0, 21)}-` })], ["AgentLink", rawLink({ code: `${c22.slice(0, 21)}_` })], ["AgentLink", rawLink({ code: "PTD" })], ["AgentLink", rawLink({ code: c22 })]]);
    eq(r.map((x) => x.split(":")[0]), ["", "23514", "23514", "23514", "23514", "23514", "23505"], "รหัส");
  });
  await st("MG-3", "[db] CHECK revokedAt IS NULL OR active = false: เพิกถอนแล้วเปิดกลับ (active true + revokedAt) ⇒ 23514 · active false ไม่มี revokedAt ผ่าน", async () => {
    await needMig(); const r = await codesC([["AgentLink", rawLink({ active: true, revokedAt: new Date() })], ["AgentLink", rawLink({ active: false, revokedAt: new Date() })], ["AgentLink", rawLink({ active: false })]]);
    eq(r.map((x) => x.split(":")[0]), ["23514", "", ""], "เพิกถอน");
  });
  await st("MG-4", "[db] M10 CHECK linkId ⇒ agentAccountId IS NULL AND collectMode = 'SHOP': linkId+agentAccountId ⇒ 23514 · linkId+AGENT ⇒ 23514 · linkId+SHOP+null ผ่าน · ตัวควบคุม: ไม่มี linkId + agentAccountId + SHOP (แถวผสมของ a1.5a3 :722) ผ่าน", async () => {
    await needMig();
    const row = (o: Rec): Rec => ({ id: rid("bk"), tenantId: tA, unitId: uA, code: `TR-QC-${hex(3)}`, publicTokenHash: hex(32), status: "CONFIRMED", productId: PRD.A?.id ?? "x", departureId: rid("d"), travelDate: "2027-03-10", channel: "WEB", agentAccountId: null, linkId: null, collectMode: "SHOP", payMethod: "PAY_NOW", contactRoute: "DIRECT", currency: "THB", grossSatang: 0, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: 0, vatSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, netToShopSatang: 0, accountingState: "NONE", policySnapshot: "{}", updatedAt: new Date(), ...o });
    const r = await codesC([["TripBooking", row({ linkId: "lnk_qc", agentAccountId: ACC.AK })], ["TripBooking", row({ linkId: "lnk_qc", collectMode: "AGENT" })], ["TripBooking", row({ linkId: "lnk_qc" })], ["TripBooking", row({ agentAccountId: ACC.AK, channel: "AGENT_PORTAL", contactRoute: "VIA_AGENT" })]]);
    eq(r.map((x) => x.split(":")[0]), ["23514", "23514", "", ""], "CHECK linkId");
  });
  await st("MG-5", "[db] ดัชนี: AgentLink (tenantId, agentAccountId) · TripBooking (tenantId, linkId) WHERE linkId IS NOT NULL (บางส่วน)", async () => {
    await needMig(); const ix = (await q<{ def: string }>(`SELECT indexdef AS def FROM pg_indexes WHERE schemaname = current_schema() AND tablename IN ('AgentLink', 'TripBooking')`)).map((r) => r.def.replace(/\s+/g, " "));
    ok(ix.some((d) => /ON \S*"AgentLink".*\("tenantId", "agentAccountId"\)/.test(d)), "ไม่มีดัชนี AgentLink (tenantId, agentAccountId)");
    ok(ix.some((d) => /ON \S*"TripBooking".*\("tenantId", "linkId"\).*WHERE.*"linkId" IS NOT NULL/.test(d)), "ไม่มีดัชนีบางส่วน TripBooking (tenantId, linkId)");
  });

  // ═══════════════ LK บริการลิงก์ ═══════════════
  section("LK", "บริการลิงก์: สร้าง/เพิกถอน/รายการ · สิทธิ์ · แยกร้าน · รหัสสุ่ม · อายุ A38 · เพดานส่วนลดตอนสร้าง");
  await st("LK-1", "[service] [OE-1] createAgentLink (OWNER · สินค้า A · ลด 5%) ⇒ link.code 22 ตัว [A-Za-z0-9] · แถว: tenantId · agentAccountId · productKind TRIP + productId · discountBp 500 · showBrand · active · revokedAt null · createdById = ผู้กระทำ · expiresAt = now + 365 วัน (A38 ค่าเริ่ม) · version 0 · มี AuditLog ของการสร้าง (targetId = link.id)", async () => {
    await needA18(); const l = await mkLink("LS1", "LS", { productId: PRD.A?.id, discountBp: 500 }); const r = await linkRow(l.id);
    ok(CODE_RE.test(l.code), `รหัส ${l.code}`);
    eq([r.tenantId, r.agentAccountId, r.productKind, r.productId, r.discountBp, r.showBrand, r.active, r.revokedAt, r.createdById, new Date(String(r.expiresAt)).toISOString(), num(r.version), r.code], [tA, ACC.LS, "TRIP", PRD.A?.id, 500, true, true, null, USR.oa, new Date(NOW.getTime() + 365 * DAY).toISOString(), 0, l.code], "แถว");
    ok(await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2`, [tA, l.id]) >= 1, "ไม่มี audit ของการสร้าง");
  });
  await st("LK-2", "[pure+service] [OE-2] รหัสสุ่ม: ตัวสร้างของ links-core 1,000 ครั้ง ⇒ 22 ตัว [A-Za-z0-9] ไม่ซ้ำ · สร้างผ่านบริการ 25 ลิงก์ ⇒ รหัสไม่ซ้ำ · ไม่มีรหัสตั้งเอง (ช่อง code ในคำขอถูกปฏิเสธหรือไม่ถูกใช้)", async () => {
    await needA18(); const gen = (["newLinkCode", "generateLinkCode", "newAgentLinkCode", "linkCode"].map((n) => LKC.mod?.[n] ?? LKM.mod?.[n]).find((f) => typeof f === "function")) as AnyFn | undefined;
    ok(gen, `${NB}: links-core ไม่ส่งออกตัวสร้างรหัส (newLinkCode)`); const codes = new Set<string>(); for (let i = 0; i < 1_000; i++) { const c = String((gen as AnyFn)()); ok(CODE_RE.test(c), `รหัส ${c}`); codes.add(c); } eq(codes.size, 1_000, "ไม่ซ้ำ");
    const made = new Set<string>(); for (let i = 0; i < 25; i++) made.add((await mkLink(`LSU${i}`, "LS2")).code); eq(made.size, 25, "ผ่านบริการไม่ซ้ำ");
    const r = await call(lk("createAgentLink"), shopCtx(), { agentAccountId: ACC.LS2, showBrand: true, code: "PTDCUSTOMCODE000000001", idempotencyKey: key("lk") }, N0);
    ok(r.ok !== true || linkOf(R(r.value ?? r)).code !== "PTDCUSTOMCODE000000001", `รหัสตั้งเองถูกใช้: ${fmt(r)}`);
  });
  await st("LK-3", "[service] กันซ้ำ: คีย์เดิม + เนื้อเดิม ⇒ ลิงก์เดิม (id/code เดิม) · แถวเดียว", async () => {
    await needA18(); const k = key("idem"); const a = await mkLink("LSI1", "LS2", { idempotencyKey: k }); const b = await mkLink("LSI2", "LS2", { idempotencyKey: k });
    eq([b.id, b.code], [a.id, a.code], "ผลเดิม"); eq(await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE id = $1`, [a.id]), 1, "แถวเดียว");
  });
  await st("LK-4", "[service] [OE-3] A38 «agency.link.defaultExpiryDays» ชั้น AGENT: 30 ⇒ expiresAt = now + 30 วัน · 0 ⇒ ไม่หมดอายุ (null)", async () => {
    await needA18(); await setV(tA, [agentSet(ACC.LSX ?? "", "agency.link.defaultExpiryDays", 30)]); const a = await mkLink("LSE30", "LSX");
    eq(new Date(String((await linkRow(a.id)).expiresAt)).toISOString(), new Date(NOW.getTime() + 30 * DAY).toISOString(), "30 วัน");
    await setV(tA, [agentSet(ACC.LSX ?? "", "agency.link.defaultExpiryDays", 0)]); const b = await mkLink("LSE0", "LSX"); eq((await linkRow(b.id)).expiresAt, null, "0 = ไม่หมด");
  });
  await st("LK-5", "[service] สิทธิ์: STAFF ไม่มีสิทธิ์ ⇒ สร้าง/เพิกถอน/รายการ FORBIDDEN · มีแค่ agency.account.view ⇒ รายการได้ สร้าง FORBIDDEN · มี agency.link.manage ⇒ สร้างได้ · ไม่เขียนแถวเมื่อถูกปฏิเสธ", async () => {
    await needA18(); const n0 = await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "tenantId" = $1`, [tA]);
    const mk = (u: string) => call(lk("createAgentLink"), shopCtx(u), { agentAccountId: ACC.LS, showBrand: true, idempotencyKey: key("lk") }, N0);
    codeR(await mk("s0"), "FORBIDDEN", "s0 สร้าง"); codeR(await mk("sv"), "FORBIDDEN", "sv สร้าง"); codeR(await call(lk("listAgentLinks"), shopCtx("s0"), {}, N0), "FORBIDDEN", "s0 รายการ");
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "tenantId" = $1`, [tA]), n0, "ไม่เขียน");
    V(await call(lk("listAgentLinks"), shopCtx("sv"), {}, N0), "sv รายการ"); const l = await mkLink("LSP", "LS", {}, shopCtx("s1"));
    codeR(await revoke("LSP", "s0"), "FORBIDDEN", "s0 เพิกถอน"); eq((await linkRow(l.id)).active, true, "ยังใช้ได้");
  });
  await st("LK-6", "[service] [OE-4] เพดานตอนสร้าง (A24 ชั้น AGENT · % ของราคา): เปิด 5% ⇒ discountBp 501 VALIDATION LINK_DISCOUNT_OVER_CAP · 500 ผ่าน · ปิด ⇒ discountBp 1 LINK_DISCOUNT_OVER_CAP · 0 ผ่าน · ไม่เขียนแถวเมื่อปฏิเสธ", async () => {
    await needA18(); const n0 = await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "tenantId" = $1`, [tA]);
    const mk = (acc: string, bp: number) => call(lk("createAgentLink"), shopCtx(), { agentAccountId: ACC[acc], discountBp: bp, showBrand: true, idempotencyKey: key("lk") }, N0);
    codeR(await mk("LS", 501), "VALIDATION", "501 > 500", "LINK_DISCOUNT_OVER_CAP"); codeR(await mk("LSN", 1), "VALIDATION", "A24 ปิด", "LINK_DISCOUNT_OVER_CAP");
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "tenantId" = $1`, [tA]), n0, "ไม่เขียน");
    V(await mk("LS", 500), "500 = เพดาน"); V(await mk("LSN", 0), "0 ตอนปิด");
  });
  await st("LK-7", "[service] แยกร้าน: บัญชีของร้าน B / หน่วยของร้าน B / สินค้าของร้าน B ⇒ ok:false ไม่มีแถว · listAgentLinks ของร้าน B ไม่เห็นลิงก์ร้าน A · ของร้าน A ไม่เห็นลิงก์ร้าน B", async () => {
    await needA18(); const n0 = await countOf(`SELECT count(*)::int AS n FROM "AgentLink"`, []);
    for (const [what, inp] of [["บัญชี B", { agentAccountId: ACC.BB }], ["หน่วย B", { agentAccountId: ACC.LS, unitId: uB }], ["สินค้า B", { agentAccountId: ACC.LS, productId: PRD.B?.id }]] as const) {
      const r = await call(lk("createAgentLink"), shopCtx(), { showBrand: true, idempotencyKey: key("lk"), ...inp }, N0); ok(r.ok === false, `${what}: ${fmt(r)}`);
    }
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentLink"`, []), n0, "ไม่เขียน");
    const lb = await mkLink("BBL0", "BB", {}, shopCtx("ob", tB)); const la = await mkLink("LST", "LS");
    const idsOf = (v: Rec) => new Set((Array.isArray(v) ? asArr(v) : asArr(v.links ?? v.value)).map((x) => String(x.id)));
    const sa = idsOf(R(await call(lk("listAgentLinks"), shopCtx(), {}, N0))), sb = idsOf(R(await call(lk("listAgentLinks"), shopCtx("ob", tB), {}, N0)));
    eq([sa.has(la.id), sa.has(lb.id), sb.has(lb.id), sb.has(la.id)], [true, false, true, false], "รายการแยกร้าน");
  });
  await st("LK-8", "[service] เพิกถอน (ทางเดียว): active false · revokedAt = now · revokedById = ผู้กระทำ · version +1 · เพิกถอนซ้ำไม่เปลี่ยน revokedAt · expectedVersion เก่า ⇒ STATE_CONFLICT · เปิดกลับด้วย SQL ⇒ 23514 · มี audit", async () => {
    await needA18(); const l = await mkLink("LSR", "LS"); const l2 = await mkLink("LSR2", "LS");
    V(await revoke("LSR"), "เพิกถอน"); const r = await linkRow(l.id);
    eq([r.active, new Date(String(r.revokedAt)).toISOString(), r.revokedById, num(r.version)], [false, NOW.toISOString(), USR.oa, 1], "แถว");
    await revoke("LSR"); eq(new Date(String((await linkRow(l.id)).revokedAt)).toISOString(), NOW.toISOString(), "ซ้ำไม่เปลี่ยน");
    codeR(await call(lk("revokeAgentLink"), shopCtx(), { linkId: l2.id, expectedVersion: 7 }, N0), "STATE_CONFLICT", "รุ่นเก่า"); eq((await linkRow(l2.id)).active, true, "ไม่เขียน");
    eq((await codesC([[`UPDATE "AgentLink" SET active = true WHERE id = $1`, [l.id]]]))[0]?.split(":")[0], "23514", "เปิดกลับ");
    ok(await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2`, [tA, l.id]) >= 2, "audit สร้าง+เพิกถอน");
  });
  await st("LK-9", "[service] [OE-5] บัญชีโหมด NET (B-1): createAgentLink ⇒ สำเร็จพร้อม warnings ไม่ว่าง (เตือน ไม่ปฏิเสธ)", async () => {
    await needA18(); const r = await call(lk("createAgentLink"), shopCtx(), { agentAccountId: ACC.ANET, showBrand: true, idempotencyKey: key("lk") }, N0); const v = V(r, "สร้าง NET");
    ok(asArr(v.warnings ?? R(v.link).warnings).length > 0 || (Array.isArray(v.warnings) && (v.warnings as unknown[]).length > 0), `ไม่มีคำเตือน: ${fmt(v)}`); LINK.N0 = { id: String(linkOf(v).id), code: String(linkOf(v).code), acc: ACC.ANET ?? "" };
  });

  // ═══════════════ RS resolver × 3 จุด ═══════════════
  section("RS", "\"ใช้ได้\" 8 แถว × 3 จุด (เปิดหน้า · ถือที่ · ยืนยัน) · ใช้ไม่ได้ = เหมือนไม่มีรหัส");
  // แถว: ปกติ · เพิกถอน · หมดอายุ · บัญชี SUSPENDED · หน่วยไม่รับ · สินค้าไม่ตรง · ร้านอื่น · รหัสไม่มี (ลำดับเดียวกับ rsCodes)
  const RSC: Record<string, string> = {};
  const rsSetup = async () => {
    if (RSC.ok) return;
    RSC.ok = (await mkLink("RS_OK", "RS", { discountBp: 1_000 })).code;
    RSC.rev = (await mkLink("RS_REV", "RS", { discountBp: 1_000 })).code; V(await revoke("RS_REV"), "เพิกถอน");
    RSC.exp = (await mkLink("RS_EXP", "RS", { discountBp: 1_000 })).code; await q(`UPDATE "AgentLink" SET "expiresAt" = $2 WHERE id = $1`, [LINK.RS_EXP?.id, new Date(NOW.getTime() - 60_000)]);
    RSC.sus = (await mkLink("RS_SUS", "RSS", { discountBp: 1_000 })).code; await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC.RSS]);
    RSC.unit = (await mkLink("RS_UNIT", "RSU", { discountBp: 1_000 })).code;
    RSC.prod = (await mkLink("RS_PROD", "RS", { discountBp: 1_000, productId: PRD.X?.id })).code;
    RSC.other = (await mkLink("RS_B", "BB", { discountBp: 1_000 }, shopCtx("ob", tB))).code;
    RSC.none = randomBytes(32).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 22);
  };
  const rsCodes = () => [RSC.ok, RSC.rev, RSC.exp, RSC.sus, RSC.unit, RSC.prod, RSC.other, RSC.none].map(String);
  await st("RS-1", "[service] จุดที่ 1 เปิดหน้า (openBookProduct ?a): carry.a = รหัส เฉพาะแถว 'ปกติ' · ทุกแถว ok ไม่มี error · ตัวนับ TripLinkStat ของลิงก์ปกติ views 1 · แถวอื่นนับเป็น linkId null", async () => {
    await needA18(); await rsSetup(); const got: unknown[] = [];
    for (const c of rsCodes()) { const r = await call(P(PUBI, "openBookProduct"), { shop: SA, productSlug: PRD.A?.slug, query: { a: c }, acceptLanguage: "th", clientKey: ck(), countView: true }, N0); ok(r.ok === true, `เปิดหน้า: ${fmt(r)}`); got.push(R(r.carry).a ?? null); }
    eq(got, [RSC.ok, null, null, null, null, null, null, null], "carry.a");
    eq(await countOf(`SELECT COALESCE(sum(views), 0)::int AS n FROM "TripLinkStat" WHERE "tenantId" = $1 AND "linkId" = $2`, [tA, LINK.RS_OK?.id]), 1, "views ลิงก์ปกติ");
    for (const t of ["RS_REV", "RS_EXP", "RS_SUS", "RS_UNIT", "RS_PROD"]) eq(await countOf(`SELECT count(*)::int AS n FROM "TripLinkStat" WHERE "linkId" = $1`, [LINK[t]?.id]), 0, `ไม่นับ ${t}`);
  });
  await st("RS-2", `[service] จุดที่ 2 หน้าสินค้า+ถือที่ (?a / ฟอร์มถือ a): สรุปยอด 'ปกติ' ${HAND.RS.payable} (ลด 10%) · แถวอื่น 820,000 · ตะกร้า 'ปกติ' attribution {v 1 · linkId · agentAccountId · boundAt} · แถวอื่น attribution null · ไม่มี error`, async () => {
    await needA18(); await rsSetup(); const tot: number[] = [], attr: unknown[] = [];
    for (const c of rsCodes()) { const f = await pubFlow({ a: c, stop: "hold" }); tot.push(f.total); const a = asRec((await basketOf(f.basketToken)).attribution); attr.push(a ? [a.v, a.linkId, a.agentAccountId, typeof a.boundAt] : null); }
    eq(tot, [HAND.RS.payable, 820_000, 820_000, 820_000, 820_000, 820_000, 820_000, 820_000], "ยอดที่ลูกค้าเห็น");
    eq(attr, [[1, LINK.RS_OK?.id, ACC.RS, "string"], null, null, null, null, null, null, null], "attribution ของตะกร้า");
  });
  await st("RS-3", "[service] จุดที่ 3 ยืนยัน: ลิงก์ใช้ได้ตอนถือ แล้ว (เพิกถอน · หมดอายุ · ระงับบัญชี · บัญชีเลิกรับหน่วย) ก่อนยืนยัน ⇒ ไม่มีการจอง · ที่ถือยัง ACTIVE · ไม่มีแถวคอมฯ · หน้ายืนยันหลังจากนั้น PRICE_CHANGED ยอดใหม่ 820,000 (ยอดเดิม 750,000) · ตัวควบคุม: ไม่เปลี่ยนอะไร ⇒ ยืนยันได้", async () => {
    await needA18(); const muts: [string, string, (tag: string) => Promise<void>][] = [
      ["เพิกถอน", "RSC1", async (t) => { V(await revoke(t), "เพิกถอน"); }],
      ["หมดอายุ", "RSC1", async (t) => { await q(`UPDATE "AgentLink" SET "expiresAt" = $2 WHERE id = $1`, [LINK[t]?.id, new Date(NOW.getTime() + 1_000)]); }],
      ["ระงับบัญชี", "RSC2", async () => { await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC.RSC2]); }],
      ["เลิกรับหน่วย", "RSC3", async () => { await q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [ACC.RSC3, [uA2]]); }]];
    const bad: string[] = [];
    for (const [what, acc, mut] of muts) {
      const tag = `RSC_${what}`; const l = await mkLink(tag, acc, { discountBp: 1_000 });
      const f = await pubFlow({ a: l.code, between: () => mut(tag), skipCheckout: true });
      const holdId = String((await q<Rec>(`SELECT h.id FROM "TripHold" h JOIN "SellBasket" s ON s.id = h."basketId" WHERE s."publicTokenHash" = $1`, [sha256hex(f.basketToken)]))[0]?.id ?? "");
      if (f.confirm?.ok === true || f.confirm?.code === "DONE") bad.push(`${what}: ยืนยันสำเร็จ`);
      // ORACLE-EDIT มติรอบ 3 G2: ผลของ confirmBookHold = "ราคาเปลี่ยน" (ยอดใหม่ไม่มีลิงก์ 820,000 · ยอดตอนถือ 750,000 · มีทางถือใหม่) ไม่ใช่ BUSY
      if (!(f.confirm?.code === "PRICE_CHANGED" && num(f.confirm?.totalSatang) === 820_000 && num(f.confirm?.heldTotalSatang) === HAND.RS.payable && f.confirm?.rehold)) bad.push(`${what}: ยืนยัน ${fmt(f.confirm).slice(0, 120)}`);
      if (await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [f.dep]) !== 0) bad.push(`${what}: มีการจอง`);
      if ((await holdStatus(holdId)) !== "ACTIVE") bad.push(`${what}: ที่ถือ ${await holdStatus(holdId)}`);
      const co = await call(P(BSI, "loadBookCheckout"), { shop: SA, basketToken: f.basketToken, sel: f.sel, lang: "th", acceptLanguage: "th", clientKey: f.ckey }, at(20_000));
      if (!(co.code === "PRICE_CHANGED" && num(co.totalSatang) === 820_000 && num(co.heldTotalSatang) === HAND.RS.payable)) bad.push(`${what}: หน้ายืนยัน ${fmt(co).slice(0, 100)}`);
    }
    eq(bad, [], "ทุกกรณี");
    const lc = await mkLink("RSC_CTL", "RSC4", { discountBp: 1_000 }); const fc = await pubBook({ a: lc.code }); eq([num((await bk(fc.bookingId)).agentDiscountSatang), (await bk(fc.bookingId)).linkId], [HAND.RS.agentDisc, lc.id], "ตัวควบคุม");
  });
  await st("RS-4", "[service] [OE-9] จุดที่ 3 ทางบริการ: ถือด้วยลิงก์ → เพิกถอน → confirmTrips ⇒ ok:false STATE_CONFLICT reason LINK_INVALID (มติรอบ 2) · ไม่มีการจอง · ที่ถือ ACTIVE", async () => {
    await needA18(); const l = await mkLink("RSV", "RSC4", { discountBp: 1_000 }); const d = await mkDep(); const h = await svcHold(d, l.id); eq(h.payable, HAND.RS.payable, "ราคาตอนถือ");
    V(await revoke("RSV"), "เพิกถอน"); const r = await svcConfirm(h); codeR(r, STALE_CODES, "หลังเพิกถอน", "LINK_INVALID");
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d]), await holdStatus(h.holdIds[0] ?? "")], [0, "ACTIVE"], "ไม่เขียน");
  });
  await st("RS-5", "[service] รหัสผิดรูป/เดา (สั้น · มี '-' · 33 ตัว · <script> · ยูนิโค้ด · ตัวพิมพ์ต่างจากรหัสจริง 1 ตัว) ⇒ หน้าเปิดปกติ carry.a null · สรุปยอด 820,000 · ไม่มี error (ไม่มี oracle)", async () => {
    await needA18(); await rsSetup(); const c = String(RSC.ok); const flip = (c[0] === c[0]?.toUpperCase() ? c[0]?.toLowerCase() : c[0]?.toUpperCase()) + c.slice(1);
    for (const a of ["x", `${c.slice(0, 21)}-`, `${c}AAAAAAAAAAA`, "<script>alert(1)</script>", "รหัสลับ", flip === c ? `${c.slice(0, 21)}Z` : flip]) {
      const r = await call(P(PUBI, "openBookProduct"), { shop: SA, productSlug: PRD.A?.slug, query: { a }, acceptLanguage: "th", clientKey: ck(), countView: false }, N0); ok(r.ok === true && R(r.carry).a === null, `เปิดหน้า ${a.slice(0, 12)}: ${fmt(r).slice(0, 120)}`);
      const f = await pubFlow({ a, stop: "summary" }); eq(f.total, 820_000, `สรุป ${a.slice(0, 12)}`);
    }
  });

  // ═══════════════ LB การจองผ่านลิงก์ + ราคา ═══════════════
  section("LB", "การจองผ่านลิงก์ (ร้านเก็บ · ไม่มีสมุด) · ราคา/ส่วนลด/เพดาน L6 · P2 P3 P4 P5 · m-5 · ผู้กระทำ STAFF");
  let LB1: Flow | null = null, LB2: Flow | null = null;
  await st("LB-1", "[service] ก (ลิงก์ไม่มีส่วนลด · มีผู้ขายเอเจนซี่): หน้าสินค้า 820,000 → ยืนยัน ⇒ การจอง: agentAccountId null · linkId · agentUserId = ผู้ขายของลิงก์ · collectMode SHOP · contactRoute DIRECT · channel WEB · payMethod PAY_NOW · ยอด [820,000 0 0 120,000 45,794 105,000 0 3,150 820,000] (netToShop = payable · P2) · marketingEligible false (A31) · AgentCommission PAYOUT PENDING earnedAt null base 700,000 rate 1500 C 105,000 vat 0 FLAT 300 3,150 · ไม่มีแถวสมุด", async () => {
    await needA18(); const l = await mkLink("K0", "AK", { salesUserId: AKU }); const f = await pubBook({ a: l.code }); LB1 = f; const b = await bk(f.bookingId);
    eq([f.total, b.agentAccountId, b.linkId, b.agentUserId, b.collectMode, b.contactRoute, b.channel, b.payMethod, b.marketingEligible], [820_000, null, l.id, AKU, "SHOP", "DIRECT", "WEB", "PAY_NOW", false], "คอลัมน์");
    eq(money(b), [820_000, 0, 0, 120_000, HAND.K.vat, HAND.K.C, 0, HAND.K.wht, 820_000], "ยอด");
    eq((await commRows(f.bookingId)).map((c) => [c.agentAccountId, c.bookingKind, c.bookingUnitId, num(c.baseSatang), num(c.rateBp), num(c.commissionSatang), num(c.vatSatang), c.whtMode, num(c.whtRateBp), num(c.whtSatang), num(c.clawbackSatang), c.currency, c.status, c.earnedAt, c.settleMode]),
      [[ACC.AK, "TRIP", uA, 700_000, 1_500, HAND.K.C, 0, "FLAT", 300, HAND.K.wht, 0, "THB", "PENDING", null, "PAYOUT"]], "AgentCommission");
    eq(await ledgerOfBooking(f.bookingId), 0, "ไม่มีแถวสมุด");
  });
  await st("LB-2", "[service] ข + L5 (เพดานตอนสร้าง 10% → ร้านลดเพดานเป็น 5% ⇒ ตัด ไม่ปฏิเสธ): หน้าสินค้า 785,000 = ถือ (seen 785,000 ไม่ PRICE_CHANGED) = หน้ายืนยัน 785,000 (quoteId เดิม) = การจอง · ยอด [820,000 0 35,000 120,000 43,505 70,000 0 2,100 785,000] · AgentCommission base 700,000 C 70,000 wht 2,100 PAYOUT PENDING", async () => {
    await needA18(); const l = await mkLink("D10", "AD", { discountBp: 1_000 }); await setV(tA, [capOf(ACC.AD ?? "", true, 5)]);
    const f = await pubBook({ a: l.code }); LB2 = f; const b = await bk(f.bookingId);
    eq([f.total, f.hold?.ok, num(R(R(f.checkout?.vm).summary).totalSatang), b.linkId], [HAND.D.payable, true, HAND.D.payable, l.id], "ยอดทุกขั้น");
    eq(money(b), [820_000, 0, HAND.D.agentDisc, 120_000, HAND.D.vat, HAND.D.C, 0, HAND.D.wht, HAND.D.payable], "ยอด");
    eq((await commRows(f.bookingId)).map((c) => [num(c.baseSatang), num(c.commissionSatang), num(c.whtSatang), c.settleMode, c.status]), [[700_000, HAND.D.C, HAND.D.wht, "PAYOUT", "PENDING"]], "AgentCommission");
  });
  await st("LB-3", "[service] M-1 (4): ผลของหน้าสินค้า/ถือ/หน้ายืนยัน/ยืนยันไม่มี linkId (cuid) · agentAccountId · อัตราคอมฯ ของเอเจนซี่", async () => {
    await needA18(); ok(LB2, `${NB}: LB-2 ยังไม่ผ่าน`); const f = LB2 as unknown as Flow; const s = JSON.stringify([f.q0, f.hold, f.checkout, f.confirm]);
    eq([s.includes(LINK.D10?.id ?? "@@"), s.includes(ACC.AD ?? "@@"), /commission/i.test(s)], [false, false, false], "รั่ว");
  });
  await st("LB-4", "[service] OQ157 ไม่ย้อนหลัง: การจองที่ยืนยันแล้ว (ก) → เพิกถอนลิงก์ ⇒ การจองยังมี linkId · แถวคอมฯ ยัง PENDING ยอดเดิม · เปิดหน้าด้วยรหัสเดิมหลังเพิกถอน ⇒ ไม่ผูก", async () => {
    await needA18(); ok(LB1, `${NB}: LB-1 ยังไม่ผ่าน`); const f = LB1 as unknown as Flow; const c0 = await commRows(f.bookingId);
    V(await revoke("K0"), "เพิกถอน"); eq([(await bk(f.bookingId)).linkId, await commRows(f.bookingId)], [LINK.K0?.id, c0], "ไม่ย้อนหลัง");
    const r = await call(P(PUBI, "openBookProduct"), { shop: SA, productSlug: PRD.A?.slug, query: { a: LINK.K0?.code }, acceptLanguage: "th", clientKey: ck(), countView: false }, N0); eq(R(r.carry).a ?? null, null, "หลังเพิกถอนไม่ผูก");
  });
  await st("LB-5", "[service] L6 ตัด 3 ขีด (quoteTripLine PUBLIC {linkId}): bp 3% ⇒ 799,000 / C 84,000 / WHT 2,520 · คอมฯ (20% เพดาน 50%) ⇒ 715,000 / C 0 / WHT 0 · A24 ปิดหลังสร้าง ⇒ 820,000 / ส่วนลด 0 / C 105,000 · ทุกกรณี collectMode SHOP_COLLECTS + payToAgent = C − WHT · ขีด room ผูกไม่ได้บน THB (gross ≤ base ≤ room)", async () => {
    await needA18(); const d = await mkDep(); const b3 = await mkLink("B3", "AB3", { discountBp: 300 }); const h20 = await mkLink("H20", "AH", { discountBp: 2_000 }); const of = await mkLink("OF", "AOFF", { discountBp: 500 });
    await setV(tA, [capOf(ACC.AOFF ?? "", false, 5)]);
    const got = []; for (const l of [b3, h20, of]) { const v = sumQ(await qLine(pubCtx(ck()), lineA(d), { linkId: l.id })); got.push([v.payable, v.vat, v.agentDisc, v.C, v.wht, v.collect, v.payTo]); }
    eq(got, [[HAND.B3.payable, HAND.B3.vat, HAND.B3.agentDisc, HAND.B3.C, HAND.B3.wht, "SHOP_COLLECTS", HAND.B3.C - HAND.B3.wht], [HAND.H20.payable, HAND.H20.vat, HAND.H20.agentDisc, 0, 0, "SHOP_COLLECTS", 0], [820_000, HAND.K.vat, 0, HAND.K.C, HAND.K.wht, "SHOP_COLLECTS", HAND.K.payTo]], "ขีด");
    INFO.push("LB-5: ขีด room ของ d = min(bp, cap, คอมฯ, room) ผูกไม่ได้บนฟิกซ์เจอร์ THB (gross ≤ base ≤ room · Z4) — ครอบไม่ได้ผ่านบริการ");
  });
  await st("LB-6", "[service] L4 (มติ): ลิงก์ H20 ลดเต็มคอมฯ (C 0) ⇒ การจองยังมีแถว AgentCommission (C 0 · wht 0) — ไม่มีการจองที่มีส่วนลดแต่ไม่มีแถวคอมฯ", async () => {
    await needA18(); ok(LINK.H20, `${NB}: LB-5 ยังไม่ผ่าน`); const f = await pubBook({ a: LINK.H20?.code }); const b = await bk(f.bookingId);
    eq([f.total, num(b.agentDiscountSatang), num(b.commissionSatang), (await commRows(f.bookingId)).map((c) => [num(c.commissionSatang), num(c.whtSatang), c.settleMode])], [HAND.H20.payable, HAND.H20.agentDisc, 0, [[0, 0, "PAYOUT"]]], "แถวคอมฯ C 0");
  });
  await st("LB-7", "[service] P4 ลิงก์ ข + โค้ดโปร SEA10 (10% ที่นั่ง): โปรก่อน ⇒ base 630,000 · ส่วนลดโปร 70,000 · d = min(63,000, 31,500, 94,500) = 31,500 · ยอด 718,500 · VAT 39,154 · C 63,000 · WHT 1,890 · ค่าอุทยานไม่ถูกลด (passThrough 120,000)", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`); const v = await qLine(pubCtx(ck()), lineA(await mkDep(), 2, { promo: "SEA10" }), { linkId: LINK.D10?.id }); const s = sumQ(v);
    eq([s.payable, s.vat, s.disc, s.agentDisc, s.base, s.C, s.wht, R(v.totals).passThroughSatang], [HAND.P4.payable, HAND.P4.vat, HAND.P4.disc, HAND.P4.agentDisc, HAND.P4.base, HAND.P4.C, HAND.P4.wht, 120_000], "P4");
    eq(asArr(v.items).filter((i) => i.passThrough === true).map((i) => num(i.agentDiscountSatang ?? 0)), [0], "อุทยานไม่ถูกลด");
  });
  await st("LB-8", "[service] P5 ลิงก์ ข + กล้อง 1,000 บาท (EQUIPMENT · commissionPct 50): base = 700,000 + 50,000 = 750,000 ⇒ เพดาน 37,500 (ไม่ใช่ 40,000) · ยอด 882,500 · VAT 49,883 · C 75,000 · WHT 2,250", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`); const s = sumQ(await qLine(pubCtx(ck()), lineA(await mkDep(), 2, { camera: true }), { linkId: LINK.D10?.id }));
    eq([s.payable, s.vat, s.agentDisc, s.base, s.C, s.wht], [HAND.P5.payable, HAND.P5.vat, HAND.P5.agentDisc, HAND.P5.base, HAND.P5.C, HAND.P5.wht], "P5");
  });
  await st("LB-9", "[service] L1/P3 เอเจนซี่โหมด NET (เน็ต 2,800) / MARKUP: quoteTripLine PUBLIC {linkId} ⇒ ราคาปลีก 820,000 (ที่นั่ง 700,000 ไม่ใช่ 560,000) · ไม่มีคอมฯ · ไม่มีบรรทัด priceSource CONTRACT/TIER · การจองผ่านลิงก์ NET ⇒ การจองตรง (linkId null · ไม่มีแถวคอมฯ · ตะกร้าไม่มี attribution) · เปิดหน้ายังนับ views ของลิงก์", async () => {
    await needA18(); ok(LINK.N0, `${NB}: LK-9 ยังไม่ผ่าน`); const d = await mkDep(); const mk = await mkLink("MK0", "AMK");
    for (const l of [LINK.N0, mk]) { const v = await qLine(pubCtx(ck()), lineA(d), { linkId: l?.id }); const s = sumQ(v);
      eq([s.payable, R(v.totals).agentDiscountSatang, s.C, asArr(v.items).filter((i) => i.priceSource === "CONTRACT" || i.priceSource === "TIER").length, asArr(v.items).filter((i) => i.kind === "SEAT").reduce((a, i) => a + Number(i.amountSatang), 0)], [820_000, 0, null, 0, 700_000], `ราคา ${l?.id === mk.id ? "MARKUP" : "NET"}`); }
    const f = await pubBook({ a: LINK.N0?.code }); const b = await bk(f.bookingId);
    eq([f.total, b.linkId, b.agentAccountId, num(b.agentDiscountSatang), (await commRows(f.bookingId)).length, (await basketOf(f.basketToken)).attribution ?? null], [820_000, null, null, 0, 0, null], "การจองตรง");
    await call(P(PUBI, "openBookProduct"), { shop: SA, productSlug: PRD.A?.slug, query: { a: LINK.N0?.code }, acceptLanguage: "th", clientKey: ck(), countView: true }, N0);
    eq(await countOf(`SELECT COALESCE(sum(views), 0)::int AS n FROM "TripLinkStat" WHERE "linkId" = $1`, [LINK.N0?.id]), 1, "views ของลิงก์ NET");
  });
  await st("LB-10", "[service] P2 ปิดหนี้ A1.3 (1): คอมฯ 100% + VAT คอมฯ EXCLUSIVE (สินค้าไม่มีค่าอุทยาน) ⇒ payToAgent 728,000 > ยอด 700,000 ⇒ VALIDATION COMMISSION_EXCEEDS_PAYABLE", async () => {
    await needA18(); const l = await mkLink("EX0", "AEX"); const r = await call(T("quoteTripLine"), pubCtx(ck()), lineA(await mkDep("NP"), 2, { prod: "NP" }), { linkId: l.id });
    codeR(r, "VALIDATION", "คอมฯ เกินยอด", "COMMISSION_EXCEEDS_PAYABLE");
  });
  await st("LB-11", "[service] m-5: ผู้กระทำ AGENT (AMIX) ส่ง linkId ของ AD ⇒ port ไม่อ่าน linkId: คอมฯ ของ AMIX · AGENT_COLLECTS · ส่วนลด 0 · ยอด 820,000 · ส่งร้าน 718,150", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`); const s = sumQ(await qLine(agentCtx(ACC.AMIX ?? ""), lineA(await mkDep()), { linkId: LINK.D10?.id }));
    eq([s.agent, s.collect, s.agentDisc, s.payable, s.remit], [ACC.AMIX, "AGENT_COLLECTS", 0, 820_000, HAND.C3.remit], "AGENT");
  });
  await st("LB-12", "[service] OQ155: ผู้กระทำ STAFF — quoteTripLine {linkId} ⇒ ราคาปลีกไม่มีคอมฯ · holdTrips / bookTripsNow ที่มี quote.attribution ⇒ VALIDATION ATTRIBUTION_PUBLIC_ONLY ไม่มีที่ถือ/การจองใหม่", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`); const d = await mkDep(); const s = sumQ(await qLine(staffCtx(), lineA(d), { linkId: LINK.D10?.id })); eq([s.payable, s.C], [820_000, null], "STAFF ราคาปลีก");
    const lines = [lineA(d)]; const quote = { lines, attribution: { linkId: LINK.D10?.id } }; const qt = V(await call(T("quoteTrips"), staffCtx(), { lines }), "quote");
    codeR(await call(T("holdTrips"), staffCtx(), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("sh") }), "VALIDATION", "holdTrips STAFF", "ATTRIBUTION_PUBLIC_ONLY");
    codeR(await call(T("bookTripsNow"), staffCtx(), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("sb"), booker: { name: "หน้าร้าน", phone: freshPhone() }, pay: { method: "PAY_LATER" } }), "VALIDATION", "bookTripsNow STAFF", "ATTRIBUTION_PUBLIC_ONLY");
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d]), num((await depRow(d)).held)], [0, 0], "ไม่เขียน");
  });
  await st("LB-13", "[service] L6 พอร์ทัล (เพดานใหม่ = 5% ของ base ไม่ใช่ของคอมฯ): บัญชี PD agentDiscountSatang 35,000 ⇒ ผ่าน 785,000 / C 70,000 / WHT 2,100 / ส่งร้าน 717,100 · 35,001 ⇒ DISCOUNT_OVER_CAP", async () => {
    await needA18(); const d = await mkDep(); const s = sumQ(await qLine(agentCtx(ACC.PD ?? ""), lineA(d), { agentDiscountSatang: 35_000 }));
    eq([s.payable, s.C, s.wht, s.remit], [HAND.L6.payable, HAND.L6.C, HAND.L6.wht, HAND.L6.remit], "35,000");
    const over = await call(T("quoteTripLine"), agentCtx(ACC.PD ?? ""), lineA(d), { agentDiscountSatang: 35_001 }); codeR(over, "DISCOUNT_OVER_CAP", "35,001"); eq(num(R(over.details).capSatang), 35_000, "capSatang ใน error");
    // ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 2): เพดานไม่เกินคอมฯ ก่อนลด — บัญชี AH เพดาน 50% (350,000) แต่คอมฯ 105,000 ⇒ ขอบ = 105,000 ผ่าน (C 0) · 105,001 ⇒ DISCOUNT_OVER_CAP capSatang 105,000 · เพดานแบบเดิม (% ของคอมฯ) = 52,500 ⇒ 52,501 ต้องผ่านแล้ว
    const e = sumQ(await qLine(agentCtx(ACC.AH ?? ""), lineA(d), { agentDiscountSatang: 105_000 })); eq([e.payable, e.C, e.wht], [715_000, 0, 0], "ขอบ = คอมฯ");
    V(await call(T("quoteTripLine"), agentCtx(ACC.AH ?? ""), lineA(d), { agentDiscountSatang: 52_501 }), "52,501 (เกินเพดานแบบเดิม)");
    const o2 = await call(T("quoteTripLine"), agentCtx(ACC.AH ?? ""), lineA(d), { agentDiscountSatang: 105_001 }); codeR(o2, "DISCOUNT_OVER_CAP", "105,001"); eq(num(R(o2.details).capSatang), 105_000, "capSatang = คอมฯ");
  });
  await st("LB-14", "[service] ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 3ง): ลิงก์ไม่ผูกหน่วย ของบัญชีที่รับ 2 หน่วยซึ่งตั้งเพดาน A24 ต่างกัน (หน่วย C1 10% · C2 2% · ชั้น UNIT) ⇒ ราคาใช้เพดานของหน่วยที่ขายจริง: C1 ลด 70,000 → 750,000 · C2 ลด 14,000 → 806,000 / VAT 44,879 / C 91,000", async () => {
    await needA18(); const uC1 = rid("uc1"), uC2 = rid("uc2");
    for (const u of [uC1, uC2]) { await insertRow("BusinessUnit", { id: u, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      const park = R(R(await S("resolveSetting")({ tenantId: tA }, "trips.parkFee.table", { unitId: u })).value);
      await setV(tA, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: PARK_TABLE_RATES } }]); }
    await mkProd("C1", tA, uC1); await mkProd("C2", tA, uC2);
    await setV(tA, [{ key: "agency.comm.discountFromCommission", scope: "UNIT", scopeId: uC1, value: { enabled: true, capPct: 10 } }, { key: "agency.comm.discountFromCommission", scope: "UNIT", scopeId: uC2, value: { enabled: true, capPct: 2 } }]);
    await mkAcc("MU", tA, { unitIds: [uC1, uC2] }); const l = await mkLink("MU0", "MU", { discountBp: 1_000 });
    const s1 = sumQ(await qLine(pubCtx(ck(), { unit: uC1 }), lineA(await mkDep("C1"), 2, { prod: "C1" }), { linkId: l.id })), s2 = sumQ(await qLine(pubCtx(ck(), { unit: uC2 }), lineA(await mkDep("C2"), 2, { prod: "C2" }), { linkId: l.id }));
    eq([[s1.payable, s1.agentDisc, s1.C], [s2.payable, s2.agentDisc, s2.vat, s2.C]], [[750_000, 70_000, 35_000], [806_000, 14_000, vatIn(686_000), 91_000]], "เพดานของหน่วยที่ขาย");
  });
  await st("LB-15", "[service] ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 3จ): ทางเข้าอื่นพารหัส — หน้าสินค้าในเฟรมฝัง (channel EMBED · data-agent ⇒ ?a) ⇒ carry.a = รหัส + TripLinkStat ช่อง EMBED ของลิงก์ · bookHref พา a และ s · หน้าร้าน /book/<ร้าน>?a=<ลิงก์ทั้งร้าน> ⇒ carry.a = รหัส (ใบ §1: ลิงก์ = /book/<ร้าน>[/t/<สินค้า>]?a=)", async () => {
    await needA18(); const l = await mkLink("EMB", "RA");
    const e = await call(P(PUBI, "openBookProduct"), { shop: SA, productSlug: PRD.A?.slug, query: { a: l.code }, acceptLanguage: "th", clientKey: ck(), countView: true, channel: "EMBED" }, N0);
    eq([e.ok, R(e.carry).a, await countOf(`SELECT COALESCE(sum(views), 0)::int AS n FROM "TripLinkStat" WHERE "linkId" = $1 AND channel = 'EMBED'`, [l.id])], [true, l.code, 1], "ฝังเว็บ");
    const href = String((await tryImport("@/lib/platform/trips-public-core")).mod?.bookHref instanceof Function ? ((await tryImport("@/lib/platform/trips-public-core")).mod?.bookHref as AnyFn)(SA, PRD.A?.slug ?? "", { a: l.code, s: "abcdefghijkl" }) : "");
    ok(href.includes(`a=${l.code}`) && href.includes("s=abcdefghijkl"), `bookHref: ${href}`);
    const sh = await call(P(PUBI, "openBookShop"), { shop: SA, query: { a: l.code }, acceptLanguage: "th", clientKey: ck() }, N0);
    eq([sh.ok, R(sh.carry).a ?? null], [true, l.code], "หน้าร้าน ?a ต้องพารหัสไปหน้าสินค้า");
  });

  // ═══════════════ AT attribution ฝั่งเซิร์ฟเวอร์ (L2) ═══════════════
  section("AT", "L2: attribution มาจากเซิร์ฟเวอร์ทั้งเส้น · PUBLIC ส่งส่วนลด/attribution ตรงเข้าบริการ");
  await st("AT-1", "[service] PUBLIC ส่ง agentDiscountSatang ⇒ VALIDATION AGENT_DISCOUNT_NOT_ALLOWED ที่ quoteTrips · holdTrips · confirmTrips (ตะกร้าจริง) · ไม่มีตะกร้า/การจองใหม่", async () => {
    await needA18(); const d = await mkDep(); const c0 = ck(); const lines = [lineA(d)];
    codeR(await call(T("quoteTrips"), pubCtx(c0), { lines, agentDiscountSatang: 1_000 }), "VALIDATION", "quoteTrips", "AGENT_DISCOUNT_NOT_ALLOWED");
    const qt = V(await call(T("quoteTrips"), pubCtx(c0), { lines }), "quote");
    codeR(await call(T("holdTrips"), pubCtx(c0), { quote: { lines, agentDiscountSatang: 1_000 }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken: randomBytes(24).toString("base64url") }), "VALIDATION", "holdTrips", "AGENT_DISCOUNT_NOT_ALLOWED");
    const h = await svcHold(d, null); codeR(await svcConfirm(h, { quote: { lines: h.lines, agentDiscountSatang: 1_000 } }), "VALIDATION", "confirmTrips", "AGENT_DISCOUNT_NOT_ALLOWED");
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d]), 0, "ไม่มีการจอง");
  });
  await st("AT-2", "[service] [OE-7] ตะกร้าไม่มีลิงก์ + confirmTrips ที่ quote.attribution.linkId ⇒ VALIDATION ATTRIBUTION_MISMATCH (ไม่มีการจอง · ที่ถือ ACTIVE) · ตะกร้ามีลิงก์ L + ส่ง linkId อื่น ⇒ ATTRIBUTION_MISMATCH · ตะกร้ามีลิงก์ + ไม่ส่ง attribution ⇒ ใช้ค่าของตะกร้า (การจอง linkId = L · ส่วนลดตาม L)", async () => {
    await needA18(); const lA = await mkLink("AT_A", "AT", { discountBp: 1_000 }); const lB = await mkLink("AT_B", "AT", { discountBp: 500 }); const d = await mkDep();
    const h0 = await svcHold(d, null); codeR(await svcConfirm(h0, { quote: { lines: h0.lines, attribution: { linkId: lA.id } } }), "VALIDATION", "ตะกร้าไม่มีลิงก์", "ATTRIBUTION_MISMATCH");
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d]), await holdStatus(h0.holdIds[0] ?? "")], [0, "ACTIVE"], "ไม่เขียน");
    const h1 = await svcHold(d, lA.id); codeR(await svcConfirm(h1, { quote: { lines: h1.lines, attribution: { linkId: lB.id } } }), "VALIDATION", "คนละลิงก์", "ATTRIBUTION_MISMATCH");
    const r = await svcConfirm(h1); const id = bookingOfConfirm(V(r, "ไม่ส่ง attribution") as Rec) || bookingOfConfirm(r); const b = await bk(id);
    eq([b.linkId, num(b.agentDiscountSatang), (await commRows(id)).length], [lA.id, HAND.RS.agentDisc, 1], "ใช้ค่าของตะกร้า");
  });
  await st("AT-3", "[service] ฟอร์มยืนยันไม่มีผลกับ attribution/ส่วนลด: ตะกร้าไม่มีลิงก์ + ฟอร์มยืนยันใส่ a=รหัสลิงก์ s agentDiscountSatang ⇒ การจองตรง 820,000 · ตะกร้ามีลิงก์ L + ฟอร์มใส่ a=รหัสอื่น ⇒ การจองของ L", async () => {
    await needA18(); ok(LINK.AT_A && LINK.AT_B, `${NB}: AT-2 ยังไม่ผ่าน`);
    const f0 = await pubBook({ confirmExtra: { a: LINK.AT_A?.code, s: "AAAAAAAAAAAA", agentDiscountSatang: "999999" } }); const b0 = await bk(f0.bookingId);
    eq([b0.linkId, num(b0.agentDiscountSatang), money(b0)[8]], [null, 0, 820_000], "ตะกร้าไม่มีลิงก์");
    const f1 = await pubBook({ a: LINK.AT_A?.code, confirmExtra: { a: LINK.AT_B?.code } }); eq([(await bk(f1.bookingId)).linkId, f1.total], [LINK.AT_A?.id, HAND.RS.payable], "ลิงก์ของตะกร้า");
  });
  await st("AT-4", "[service] requestHash ของถือรวม attribution: ฟอร์มถือ nonce เดิมด้วยรหัสลิงก์ต่าง ⇒ STALE_FORM (ไม่ได้ตะกร้าที่สองหรือ attribution ใหม่)", async () => {
    await needA18(); ok(LINK.AT_A && LINK.AT_B, `${NB}: AT-2 ยังไม่ผ่าน`); const d = await mkDep(); const n = nonceOf("hold");
    const f1 = await pubFlow({ dep: d, a: LINK.AT_A?.code, nonce: n, stop: "hold" }); const a0 = (await basketOf(f1.basketToken)).attribution;
    const p = PRD.A as Prod; const t = String(P(PUBI, "bookSlotToken")(tA, d)); const dd = String((await q<{ d: string }>(`SELECT "localDate"::text AS d FROM "TripDeparture" WHERE id = $1`, [d]))[0]?.d ?? "");
    const h2 = await call(P(BSI, "startBookHold"), { shop: SA, productSlug: p.slug, form: { d: dd, t, "n.ADULT": "2", a: LINK.AT_B?.code, nonce: n, seen: "750000" }, acceptLanguage: "th", clientKey: f1.ckey }, N0);
    eq([h2.ok, h2.code], [false, "STALE_FORM"], "nonce เดิม ลิงก์ต่าง"); eq((await basketOf(f1.basketToken)).attribution, a0, "attribution เดิม");
  });

  // ═══════════════ CH ด่านเลื่อน/ย้ายรอบ ═══════════════
  section("CH", "L3: changeTripBooking ของการจองผ่านลิงก์ถูกกัน · M8 ย้ายรอบหลังร้านยกเลิกรอบผ่าน (เงิน/คอมฯ เท่าเดิม)");
  const pay = async (id: string, amount: number) => V(await call(T("recordTripPayment"), staffCtx(), { bookingId: id, amountSatang: amount, tender: "PROMPTPAY", reference: `QCA18${hex(3)}`, idempotencyKey: key("pay") }), "recordTripPayment");
  await st("CH-1", "[service] changeTripBooking (ย้ายรอบ · ราคาใหม่จริง) บนการจองผ่านลิงก์ที่จ่ายครบ ⇒ FORBIDDEN LINK_BOOKING_CHANGE ไม่เขียน · ตัวควบคุม: การจองตรงหน้าร้าน (bookTripsNow) คำขอรูปเดียวกัน ⇒ ok ย้ายจริง", async () => {
    await needA18(); const l = await mkLink("CH0", "AK"); const d1 = await mkDep(), d2 = await mkDep(); const f = await pubBook({ dep: d1, a: l.code }); await pay(f.bookingId, 820_000);
    const ch = async (id: string) => { const ln = lineA(d2); const qt = V(await call(T("quoteTrips"), staffCtx(), { lines: [ln] }), "quote"); return call(T("changeTripBooking"), staffCtx(), { bookingId: id, expectedVersion: Number((await bk(id)).version), line: ln, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("ch") }); };
    const b0 = await bk(f.bookingId); codeR(await ch(f.bookingId), "FORBIDDEN", "ลิงก์", "LINK_BOOKING_CHANGE"); const b1 = await bk(f.bookingId); eq([b1.departureId, b1.version, await commRows(f.bookingId)], [b0.departureId, b0.version, await commRows(f.bookingId)], "ไม่เขียน");
    const lines = [lineA(d1)]; const qt = V(await call(T("quoteTrips"), staffCtx(), { lines }), "quote"); const r = await call(T("bookTripsNow"), staffCtx(), { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("dir"), booker: { name: "ลูกค้าตรง", phone: freshPhone() }, pay: { method: "PAY_LATER" } });
    const dir = bookingOfConfirm(V(r, "bookTripsNow") as Rec) || bookingOfConfirm(r); const c = await ch(dir); ok(c.ok === true, `ตัวควบคุม: ${fmt(c)}`); eq((await bk(dir)).departureId, d2, "การจองตรงย้ายแล้ว");
  });
  await st("CH-2", "[service] M8 (มติ L3 · ไม่กันทางนี้): ร้านยกเลิกรอบ → ลูกค้าการจองผ่านลิงก์ (ข · จ่ายครบ) เลือก MOVE ⇒ ok · ย้ายไปรอบใหม่ · agentDiscountSatang/commissionSatang/whtSatang และแถว AgentCommission เท่าเดิมทุกสตางค์ · linkId คงเดิม", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`); const d1 = await mkDep(), d2 = await mkDep(); const f = await pubBook({ dep: d1, a: LINK.D10?.code }); await pay(f.bookingId, HAND.D.payable);
    const b0 = await bk(f.bookingId), c0 = await commRows(f.bookingId);
    V(await call(T("cancelDepartureWithBookings"), shopCtx(), { unitId: uA, departureId: d1, expectedVersion: Number((await depRow(d1)).version), kind: "EXTERNAL", reason: "คลื่นลมแรง", confirmBookings: 1, idempotencyKey: key("cd") }, N0), "ยกเลิกรอบ");
    const mvNow = new Date(NOW.getTime() + 30 * 60_000);
    V(await call(T("resolveCancelledBooking"), shopCtx(), { unitId: uA, bookingId: f.bookingId, expectedVersion: Number((await bk(f.bookingId)).version), choice: "MOVE", targetDepartureId: d2, consent: { channel: "PHONE", at: new Date(mvNow.getTime() - 10 * 60_000).toISOString(), note: "ลูกค้ายินยอมย้ายวันทางโทรศัพท์ ทดสอบ A18" }, idempotencyKey: key("mv") }, { now: mvNow }), "MOVE");
    const b1 = await bk(f.bookingId); eq([b1.departureId, b1.linkId, money(b1), await commRows(f.bookingId)], [d2, b0.linkId, money(b0), c0], "เงิน/คอมฯ เท่าเดิม");
  });

  // ═══════════════ MN ทางเงินของร้าน + สมุดเอเจนซี่ ═══════════════
  section("MN", "M1/M2: ทางเงินของร้านทำงานแบบการจองตรง · ไม่มีแถวสมุดเอเจนซี่ · หัวสมุด/ใบแจ้งยอดไม่ขยับ");
  await st("MN-1", "[service] การจองผ่านลิงก์ (ข · HOLD): tripPaymentIntent ⇒ ok · recordTripPayment 785,000 ⇒ ok สถานะ PAID · TripMoneyEvent RECEIVED 1 แถว · ไม่มีเหตุ AGENCY_* · ไม่มีแถวสมุด", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`); const f = await pubBook({ a: LINK.D10?.code });
    V(await call(T("tripPaymentIntent"), staffCtx(), { bookingId: f.bookingId }), "QR"); await pay(f.bookingId, HAND.D.payable);
    eq([(await bk(f.bookingId)).status, await countOf(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [f.bookingId]), await ledgerOfBooking(f.bookingId)], ["PAID", 1, 0], "รับเงิน");
  });
  await st("MN-2", "[service] ยกเลิก/คืนเงินทางตรง: การจองลิงก์ที่จ่ายครบ cancelTripBooking EXECUTE (MONEY) ⇒ ok (คำขอคืนเงิน) · การจองลิงก์ HOLD ยังไม่จ่าย ⇒ CANCELLED · ไม่มีเหตุ AGENCY_* · แถวคอมฯ ยัง PENDING (ไม่เขียน VOID) · ไม่มีแถวสมุด", async () => {
    await needA18(); const l = await mkLink("MN2", "AK"); const fp = await pubBook({ a: l.code }); await pay(fp.bookingId, 820_000); const fh = await pubBook({ a: l.code });
    const cx = (id: string) => call(T("cancelTripBooking"), staffCtx(), { bookingId: id, mode: "EXECUTE", reason: "ลูกค้ายกเลิก", reasonKind: "CUSTOMER", choice: "MONEY", idempotencyKey: key("cx") });
    const rp = await cx(fp.bookingId), rh = await cx(fh.bookingId); ok(rp.ok === true, `จ่ายแล้ว: ${fmt(rp)}`); ok(rh.ok === true, `HOLD: ${fmt(rh)}`);
    eq([(await bk(fh.bookingId)).status, (await commRows(fh.bookingId)).map((c) => c.status), (await commRows(fp.bookingId)).map((c) => c.status), await ledgerOfBooking(fp.bookingId) + await ledgerOfBooking(fh.bookingId)], ["CANCELLED", ["PENDING"], ["PENDING"], 0], "ผล");
  });
  await st("MN-3", "[service] M2/M3: เอเจนซี่ AMIX มีชุด CHARGE (ค · PC-6) แล้วมีการจองผ่านลิงก์ของตัวเอง 2 ใบ (ยืนยัน + จ่าย) ⇒ แถวสมุดของ AMIX ไม่เพิ่ม · หัวสมุด 718,150 เดิม · ไม่มีแถวสมุดของการจองลิงก์", async () => {
    await needA18(); const n0 = await countOf(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [ACC.AMIX]); const h0 = await headOf(ACC.AMIX ?? "");
    const l = await mkLink("MXL", "AMIX"); const f1 = await pubBook({ a: l.code }); const f2 = await pubBook({ a: l.code }); await pay(f1.bookingId, 820_000);
    eq([await countOf(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [ACC.AMIX]), await headOf(ACC.AMIX ?? ""), await ledgerOfBooking(f1.bookingId) + await ledgerOfBooking(f2.bookingId)], [n0, h0, 0], "สมุดไม่ขยับ");
    eq(h0?.b, String(HAND.C3.remit), "หัวสมุด = ค");
  });

  // ═══════════════ EF คอมฯ ที่มีผล ═══════════════
  section("EF", "L4/M9: คอมฯ ที่มีผล = ตัวอ่าน (cancellationOf เดิม) ไม่เขียน VOID — อ่านผ่าน linkResults.rows [OE-6]");
  const EFB: Record<string, string> = {};
  const efSetup = async () => {
    if (EFB.e1) return;
    const l9 = await mkLink("M9L", "AM9"); const lnc = await mkLink("NCL", "ANC");
    for (const k of ["e1", "e2", "e3", "e4", "e5", "e6"]) EFB[k] = (await pubBook({ a: l9.code })).bookingId;
    EFB.n1 = (await pubBook({ a: lnc.code })).bookingId;
    const B = async (k: string) => bk(EFB[k] ?? "");
    await setStatus(EFB.e1 ?? "", "CONFIRMED"); await setStatus(EFB.e3 ?? "", "EXPIRED");
    await moneyEvent(await B("e4"), "RECEIVED", 820_000, 120_000); await moneyEvent(await B("e4"), "REFUNDED", 820_000, 120_000); await setStatus(EFB.e4 ?? "", "CANCELLED");
    await moneyEvent(await B("e5"), "RECEIVED", 210_000, 0); await setStatus(EFB.e5 ?? "", "NO_SHOW");
    await moneyEvent(await B("e6"), "RECEIVED", 820_000, 120_000); await setStatus(EFB.e6 ?? "", "NO_SHOW");
    await moneyEvent(await B("n1"), "RECEIVED", 820_000, 120_000); await moneyEvent(await B("n1"), "REFUNDED", 470_000, 120_000); await setStatus(EFB.n1 ?? "", "CANCELLED");
  };
  const effMap = async (acc: string) => { const v = await linkResults({ agentAccountId: acc, from: "2027-03-01", to: "2027-03-31" }); const m: Record<string, number> = {}; const codes = await q<Rec>(`SELECT id, code FROM "TripBooking" WHERE "tenantId" = $1`, [tA]); for (const r of rowsOfResult(v)) { const id = String(codes.find((c) => c.code === (r.code ?? r.bookingCode))?.id ?? r.bookingId ?? ""); m[id] = effOf(r); } return m; };
  await st("EF-1", "[service] CONFIRMED ⇒ 105,000 · HOLD (ยังไม่จ่าย) ⇒ 0 · EXPIRED ⇒ 0 [ฟิกซ์เจอร์สถานะ SQL]", async () => {
    await needA18(); await efSetup(); const m = await effMap(ACC.AM9 ?? ""); eq([m[EFB.e1 ?? ""], m[EFB.e2 ?? ""], m[EFB.e3 ?? ""]], [HAND.K.C, 0, 0], "มีผล");
  });
  await st("EF-2", "[service] ง (A23 เปิด · ค่าเริ่ม): CANCELLED หลังคืนเต็ม ⇒ 0 · แถว AgentCommission ยัง PENDING ยอดเดิม (ไม่เขียน VOID)", async () => {
    await needA18(); await efSetup(); const m = await effMap(ACC.AM9 ?? ""); eq([m[EFB.e4 ?? ""], (await commRows(EFB.e4 ?? "")).map((c) => [c.status, num(c.commissionSatang)])], [0, [["PENDING", HAND.K.C]]], "ง");
  });
  await st("EF-3", `[service] ง′ (A23 ปิด · คืน 470,000 รวมอุทยาน 120,000) ⇒ cancellationOf เดิม: 105,000 − round(105,000×350,000/700,000) = ${HAND.Dpp} (ไม่ใช่ 0)`, async () => {
    await needA18(); await efSetup(); eq((await effMap(ACC.ANC ?? ""))[EFB.n1 ?? ""], HAND.Dpp, "ง′");
  });
  await st("EF-4", `[service] [OE-6] NO_SHOW ตามยอดที่ร้านเก็บได้ (m-3): รับ 210,000 (ไม่ใช่ส่งผ่าน) ⇒ ${HAND.NS30} · รับครบ 820,000 ⇒ 105,000`, async () => {
    await needA18(); await efSetup(); const m = await effMap(ACC.AM9 ?? ""); eq([m[EFB.e5 ?? ""], m[EFB.e6 ?? ""]], [HAND.NS30, HAND.K.C], "NO_SHOW");
  });

  await st("EF-5", "[service] มติรอบ 3 G1 (MJ-1 · A23 ปิด · บัญชี ANC): ยกเลิกตอนยังไม่จ่าย (HOLD → CANCELLED ทางจริง) ⇒ คอมฯ ที่มีผล 0 · ลิงก์นั้นถึงกำหนด 0 · แถว CSV (ถ้ามี) 0 · รับมัดจำ 235,500 (ส่วนเก็บแทน 36,000) แล้วยกเลิกโดยร้านเก็บไว้ (ลิงก์ ข · payable 785,000) ⇒ round(70,000 × 199,500 / 665,000) = 21,000 และนับถึงกำหนด · จ่ายครบเดิม ง′ 52,500 · ง 0 ไม่เปลี่ยน [ฟิกซ์เจอร์มัดจำ SQL]", async () => {
    await needA18(); await efSetup(); await setV(tA, [capOf(ACC.ANC ?? "", true, 5)]);
    const l0 = await mkLink("NC0", "ANC"); const l5 = await mkLink("NC5", "ANC", { discountBp: 500 });
    const fa = await pubBook({ a: l0.code }); V(await call(T("cancelTripBooking"), staffCtx(), { bookingId: fa.bookingId, mode: "EXECUTE", reason: "ลูกค้ายกเลิก ไม่จ่าย", reasonKind: "CUSTOMER", idempotencyKey: key("cx") }), "ยกเลิก HOLD");
    const fb = await pubBook({ a: l5.code }); eq(fb.total, HAND.D.payable, "ราคา ข"); const bb = await bk(fb.bookingId); await moneyEvent(bb, "RECEIVED", 235_500, 36_000); await setStatus(fb.bookingId, "CANCELLED");
    const m = await effMap(ACC.ANC ?? ""); eq([(await bk(fa.bookingId)).status, m[fa.bookingId], m[fb.bookingId], m[EFB.n1 ?? ""], (await effMap(ACC.AM9 ?? ""))[EFB.e4 ?? ""]], ["CANCELLED", 0, mulDivHalfUp(70_000, 199_500, 665_000), HAND.Dpp, 0], "คอมฯ ที่มีผล");
    eq(mulDivHalfUp(70_000, 199_500, 665_000), 21_000, "เลขคิดมือ");
    const v = await linkResults({ agentAccountId: ACC.ANC, from: "2027-03-01", to: "2027-03-31" }); const per = (id: string) => linksOfResult(v).find((r) => r.linkId === id || r.id === id) ?? {};
    eq([num(per(l0.id).dueSatang ?? 0), num(per(l5.id).dueSatang)], [0, 21_000], "ถึงกำหนด");
    const r = await call(al("exportLinkResultsCsv"), shopCtx(), { agentAccountId: ACC.ANC, from: "2027-03-01", to: "2027-03-31" }, N0); const cv = V(r, "CSV"); const csv = String(cv.csv ?? "");
    const code = String((await bk(fa.bookingId)).code); const line = csv.split(/\r?\n/).find((x) => x.replace(/"/g, "").startsWith(`${code},`)); ok(!line || ["0", "0.00"].includes(String(line.replace(/"/g, "").split(",")[4] ?? "").trim()), `CSV ยกเลิกไม่จ่าย: ${line}`);
  });

  // ═══════════════ RR ผลของลิงก์ ═══════════════
  section("RR", "L5/R2: ผลของลิงก์ — ถึงกำหนด (TRAVELLED/NO_SHOW ตาม travelDate) แยกจากรอเดินทาง · CSV ต่อการจอง · views · ไม่มี PII · attributedAgentOf");
  const RRB: Record<string, string> = {};
  const rrSetup = async () => {
    if (RRB.b1) return;
    const r1 = await mkLink("R1", "RA"); const r2 = await mkLink("R2", "RA", { discountBp: 500 });
    const dm = async (date: string) => mkDep("A", { date });
    const f1 = await pubBook({ dep: await dm("2027-03-10"), a: r1.code, name: "สมหญิง ลิงก์ทดสอบ" }); await pay(f1.bookingId, 820_000); await setStatus(f1.bookingId, "TRAVELLED"); RRB.b1 = f1.bookingId;
    const f2 = await pubBook({ dep: await dm("2027-03-12"), a: r2.code, name: "สมชาย ลิงก์ทดสอบ" }); await pay(f2.bookingId, HAND.D.payable); RRB.b2 = f2.bookingId;
    RRB.b3 = (await pubBook({ dep: await dm("2027-03-14"), a: r1.code })).bookingId;
    const f4 = await pubBook({ dep: await dm("2027-03-16"), a: r2.code }); V(await call(T("cancelTripBooking"), staffCtx(), { bookingId: f4.bookingId, mode: "EXECUTE", reason: "ลูกค้ายกเลิก", reasonKind: "CUSTOMER", idempotencyKey: key("cx") }), "ยกเลิก b4"); RRB.b4 = f4.bookingId;
    const f5 = await pubBook({ dep: await dm("2027-04-10"), a: r1.code }); await pay(f5.bookingId, 820_000); await setStatus(f5.bookingId, "TRAVELLED"); RRB.b5 = f5.bookingId;
    for (const [c, n] of [[r1.code, 2], [r2.code, 1]] as const) for (let i = 0; i < n; i++) await call(P(PUBI, "openBookProduct"), { shop: SA, productSlug: PRD.A?.slug, query: { a: c }, acceptLanguage: "th", clientKey: ck(), countView: true }, N0);
  };
  const perLink = (v: Rec, tag: string) => { const x = linksOfResult(v).find((r) => r.linkId === LINK[tag]?.id || r.id === LINK[tag]?.id) ?? {}; return [num(x.views ?? 0), num(x.bookings), num(x.pax), num(x.dueSatang), num(x.awaitingSatang), num(x.discountGivenSatang)]; };
  await st("RR-1", "[service] [OE-6] มี.ค. 2570 (travelDate): R1 [views 0 · จอง 1 · คน 2 · ถึงกำหนด 105,000 · รอเดินทาง 0 · ส่วนลด 0] · R2 [0 · 1 · 2 · 0 · 70,000 · 35,000] — HOLD/CANCELLED ไม่นับ · การจองเม.ย. ไม่อยู่", async () => {
    await needA18(); await rrSetup(); const v = await linkResults({ agentAccountId: ACC.RA, from: "2027-03-01", to: "2027-03-31" });
    eq([perLink(v, "R1"), perLink(v, "R2")], [[0, 1, 2, HAND.K.C, 0, 0], [0, 1, 2, 0, HAND.D.C, HAND.D.agentDisc]], "มี.ค.");
  });
  await st("R2-1", "[service] R2 ถึงกำหนดนับตาม travelDate: เม.ย. ⇒ R1 ถึงกำหนด 105,000 (b5 เท่านั้น) · b1 (มี.ค.) ไม่อยู่ในเม.ย. · การจองเดียวไม่อยู่ในสองเดือน · ช่วง พ.ย. 2569–เม.ย. 2570 ⇒ R1 views 2 · จอง 2 · ถึงกำหนด 210,000 · R2 views 1", async () => {
    await needA18(); await rrSetup(); const a = await linkResults({ agentAccountId: ACC.RA, from: "2027-04-01", to: "2027-04-30" });
    eq([perLink(a, "R1")[1], perLink(a, "R1")[3], perLink(a, "R2")[3]], [1, HAND.K.C, 0], "เม.ย.");
    const w = await linkResults({ agentAccountId: ACC.RA, from: "2026-11-01", to: "2027-04-30" }); eq([perLink(w, "R1").slice(0, 4), perLink(w, "R2")[0]], [[2, 2, 4, 2 * HAND.K.C], 1], "ทั้งช่วง");
  });
  await st("R2-2", `[service] มติผู้คุมรอบ 2 (ORACLE-EDIT): การจองที่ยกเลิกแล้วแต่คอมฯ ที่มีผล > 0 (ง′ ${HAND.Dpp}) นับเป็น "ถึงกำหนด" ตาม travelDate เดิม: บัญชี ANC มี.ค. ⇒ ลิงก์ NCL dueSatang ${HAND.Dpp} · awaitingSatang 0 · แถว CSV ของการจองนั้นมีคอมฯ ที่มีผล ${HAND.Dpp} · ง (A23 เปิด · มีผล 0) ไม่เพิ่ม dueSatang ของ M9L`, async () => {
    await needA18(); await efSetup(); const v = await linkResults({ agentAccountId: ACC.ANC, from: "2027-03-01", to: "2027-03-31" }); const x = linksOfResult(v).find((r) => r.linkId === LINK.NCL?.id || r.id === LINK.NCL?.id) ?? {};
    eq([num(x.dueSatang), num(x.awaitingSatang ?? 0)], [HAND.Dpp, 0], "ง′ ถึงกำหนด");
    const r = await call(al("exportLinkResultsCsv"), shopCtx(), { agentAccountId: ACC.ANC, from: "2027-03-01", to: "2027-03-31" }, N0); const cv = V(r, "CSV"); const csv = String(cv.csv ?? cv.body ?? (typeof r.value === "string" ? r.value : ""));
    const code = String((await bk(EFB.n1 ?? "")).code); const line = csv.split(/\r?\n/).find((l) => l.replace(/"/g, "").startsWith(`${code},`)) ?? ""; const cells = line.replace(/"/g, "").split(",");
    ok(line && [String(HAND.Dpp), (HAND.Dpp / 100).toFixed(2)].includes(String(cells[4] ?? "").replace(/[\s฿]/g, "")), `แถว CSV ง′: ${line}`);
    const m9 = await linkResults({ agentAccountId: ACC.AM9, from: "2027-03-01", to: "2027-03-31" }); const y = linksOfResult(m9).find((r) => r.linkId === LINK.M9L?.id || r.id === LINK.M9L?.id) ?? {};
    eq(num(y.dueSatang), HAND.NS30 + HAND.K.C, "M9L ถึงกำหนด = NO_SHOW 31,500 + 105,000 (ง = 0 ไม่เพิ่ม)");
  });
  await st("RR-2", "[service] [OE-8] CSV ต่อการจอง (exportLinkResultsCsv · มี.ค.): แถวของ b1/b2 = [เลขการจอง · วันเดินทาง · ยอดขาย · ส่วนลด · คอมฯ ที่มีผล · สถานะ] ตามลำดับ (สตางค์หรือบาท 2 ตำแหน่ง) · ไม่มีชื่อ/เบอร์ผู้จอง · ไม่มีช่องขึ้นต้น = + @ (กัน CSV injection) · '-' เฉพาะตัวเลข", async () => {
    await needA18(); await rrSetup(); const r = await call(al("exportLinkResultsCsv"), shopCtx(), { agentAccountId: ACC.RA, from: "2027-03-01", to: "2027-03-31" }, N0); const v = V(r, "CSV");
    const csv = String(v.csv ?? v.body ?? (typeof r.value === "string" ? r.value : "")); ok(csv.length > 0, `ไม่มี csv: ${fmt(r)}`);
    const parse = (line: string) => { const out: string[] = []; let cur = "", inq = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (inq) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') inq = false; else cur += ch; } else if (ch === '"') inq = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
    const rows = csv.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean).map(parse);
    const amt = (cell: string | undefined, satang: number) => { const s = String(cell ?? "").replace(/[,\s฿]/g, ""); return s === String(satang) || s === (satang / 100).toFixed(2); };
    for (const [k, sale, disc, eff, status] of [["b1", 820_000, 0, HAND.K.C, "TRAVELLED"], ["b2", HAND.D.payable, HAND.D.agentDisc, HAND.D.C, "PAID"]] as const) {
      const b = await bk(RRB[k] ?? ""); const row = rows.find((x) => x[0] === b.code); ok(row, `ไม่มีแถว ${String(b.code)}`);
      ok(row?.[1]?.startsWith(k === "b1" ? "2027-03-10" : "2027-03-12") && amt(row?.[2], sale) && amt(row?.[3], disc) && amt(row?.[4], eff) && row?.[5]?.includes(status), `แถว ${k}: ${fmt(row)}`);
    }
    ok(!/สมหญิง|สมชาย|06\d{8}/.test(csv), "มีข้อมูลผู้จอง"); const bad = rows.flat().filter((c) => /^[=+@\t\r]/.test(c) || (/^-/.test(c) && !/^-[\d.,]+$/.test(c))); eq(bad, [], "ช่องอันตราย");
  });
  await st("RR-3", "[service] ไม่มี PII ในผลของลิงก์ (ชื่อ/เบอร์ผู้จอง) · สิทธิ์: STAFF ไม่มีสิทธิ์ ⇒ FORBIDDEN · ร้าน B ขอบัญชีของร้าน A ⇒ ไม่เห็นอะไร (ok:false หรือว่าง) · linkIds ของร้านอื่นไม่ถูกนับ", async () => {
    await needA18(); await rrSetup(); const v = await linkResults({ agentAccountId: ACC.RA, from: "2027-03-01", to: "2027-03-31" }); ok(!/สมหญิง|สมชาย|06\d{8}/.test(JSON.stringify(v)), "มี PII");
    codeR(await call(al("linkResults"), shopCtx("s0"), { agentAccountId: ACC.RA, from: "2027-03-01", to: "2027-03-31" }, N0), "FORBIDDEN", "s0");
    const rb = await call(al("linkResults"), shopCtx("ob", tB), { agentAccountId: ACC.RA, from: "2027-03-01", to: "2027-03-31" }, N0); ok(rb.ok !== true || (rowsOfResult(R(rb.value ?? rb)).length === 0 && linksOfResult(R(rb.value ?? rb)).every((x) => !num(x.bookings))), `ร้าน B เห็น: ${fmt(rb)}`);
    const rl = await call(al("linkResults"), shopCtx("ob", tB), { linkIds: [LINK.R1?.id], from: "2027-03-01", to: "2027-03-31" }, N0); ok(rl.ok !== true || rowsOfResult(R(rl.value ?? rl)).length === 0, `linkIds ข้ามร้าน: ${fmt(rl)}`);
  });
  await st("RR-4", "[service] [OE-10] m-6 attributedAgentOf(แถวการจอง): ผ่านลิงก์ ⇒ เอเจนซี่ของลิงก์ · พอร์ทัล (agentAccountId) ⇒ บัญชีนั้น · การจองตรง ⇒ null", async () => {
    await needA18(); await rrSetup(); ok(PC5, "ไม่มีการจองตรงของ PC-5"); const portal = (await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "agentAccountId" = $1 LIMIT 1`, [ACC.AMIX]))[0]?.id ?? "";
    const f = al("attributedAgentOf"); const got = []; for (const id of [RRB.b1 ?? "", portal, (PC5 as unknown as Flow).bookingId]) got.push(await f(await bk(id)));
    eq(got, [ACC.RA, ACC.AMIX, null], "attributedAgentOf");
  });

  // ═══════════════ SS ?s ═══════════════
  section("SS", "?s = พนักงานขายของร้าน (บันทึกอย่างเดียว · ไม่มีเงิน)");
  await st("SS-1", "[service] [OE-11] ?s ถูก (bookPublicRef ชนิด staff ของสมาชิก ACTIVE) ⇒ TripBooking.salesStaffId = ผู้ใช้นั้น · ยอด 820,000 ไม่เปลี่ยน · ไม่มีแถวคอมฯ · ตะกร้า attribution.staffUserId · ?a + ?s พร้อมกัน ⇒ ได้ทั้งคู่", async () => {
    await needA18(); const s = staffCode(USR.sell ?? ""); const f = await pubBook({ s }); const b = await bk(f.bookingId);
    eq([f.total, b.salesStaffId, b.linkId, (await commRows(f.bookingId)).length, R((await basketOf(f.basketToken)).attribution).staffUserId], [820_000, USR.sell, null, 0, USR.sell], "?s");
    const l = await mkLink("SS0", "SS"); const f2 = await pubBook({ s, a: l.code }); const b2 = await bk(f2.bookingId); eq([b2.salesStaffId, b2.linkId], [USR.sell, l.id], "?a + ?s");
  });
  await st("SS-2", "[service] ?s ผิด (สุ่ม 12 ตัว) / สมาชิกที่ออกแล้ว ⇒ salesStaffId null · ยอดไม่เปลี่ยน · ไม่มี error", async () => {
    await needA18(); await q(`DELETE FROM "Membership" WHERE "userId" = $1`, [USR.gone]);
    for (const s of ["abcdefghijkl", staffCode(USR.gone ?? "")]) { const f = await pubBook({ s }); eq([f.total, (await bk(f.bookingId)).salesStaffId], [820_000, null], `?s ${s.slice(0, 4)}`); }
  });

  await st("SS-3", "[service] ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 3ข): ผู้เรียกบริการตรง PUBLIC ใส่ quote.attribution.staffCode = userId ของสมาชิกร้าน ⇒ บันทึก salesStaffId ได้ แต่ไม่มีเงิน/สิทธิ์: ยอด 820,000 · ไม่มีแถวคอมฯ · ส่วนลด 0 · userId ของร้านอื่น ⇒ null · หน้าเว็บ ?s = userId ดิบ (ไม่ใช่รหัสที่เซ็น) ⇒ null", async () => {
    await needA18(); const d = await mkDep(); const ckey = ck(); const lines = [lineA(d)];
    const one = async (staffCode: string) => { const quote = { lines, attribution: { staffCode } }; const qt = V(await call(T("quoteTrips"), pubCtx(ckey), quote), "quote"); const bt = randomBytes(24).toString("base64url");
      const h = V(await call(T("holdTrips"), pubCtx(ckey), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken: bt }), "hold");
      const r = await call(T("confirmTrips"), pubCtx(ckey, { now: at(10_000).now }), { holdIds: h.holdIds, basketId: h.basketId, basketToken: bt, quote: { lines }, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: "ผู้จอง s", phone: freshPhone() }, pay: { method: "PAY_NOW" } });
      const b = await bk(bookingOfConfirm(r)); return [num(R(R(qt.totals).payable).satang), b.salesStaffId ?? null, num(b.agentDiscountSatang), (await commRows(String(b.id))).length]; };
    eq(await one(USR.oa ?? ""), [820_000, USR.oa, 0, 0], "สมาชิกร้าน"); eq(await one(USR.ob ?? ""), [820_000, null, 0, 0], "ผู้ใช้ร้านอื่น");
    const f = await pubBook({ s: USR.sell }); eq([f.total, (await bk(f.bookingId)).salesStaffId], [820_000, null], "?s ดิบทางหน้าเว็บ");
  });

  // ═══════════════ CC ยิงพร้อมกัน ═══════════════
  section("CC", "M4/M5: ยืนยันซ้ำ/พร้อมกัน · เพิกถอนพร้อมยืนยัน · สองการจองลิงก์เดียวกัน");
  await st("CC-1", "[service] M4 คีย์เดียว ×20 พร้อมกัน (ตะกร้าลิงก์ ข) ⇒ การจอง 1 · AgentCommission 1 · ไม่มี 40P01/throw · คีย์ต่างกัน 2 ตัวบนตะกร้าเดียว ⇒ การจอง 1 · แถวคอมฯ 1", async () => {
    await needA18(); const l = await mkLink("CC0", "ACC", { discountBp: 1_000 }); const d = await mkDep(); const h = await svcHold(d, l.id); const k = key("cc"); const booker = { name: "ผู้จอง พร้อมกัน", phone: freshPhone() };
    const rs = await withTimer(Promise.all(Array.from({ length: 20 }, () => svcConfirm(h, { key: k, booker }))), 180_000, "CC-1"); ok(!rs.some(isDeadlock) && !rs.some((r) => r.ok === "THROW"), `40P01/throw: ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    const ids = new Set(rs.filter((r) => r.ok === true).map(bookingOfConfirm)); eq([ids.size, await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d])], [1, 1], "การจองเดียว");
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "bookingId" = $1`, [[...ids][0]]), 1, "คอมฯ แถวเดียว");
    const d2 = await mkDep(); const h2 = await svcHold(d2, l.id); await withTimer(Promise.all([svcConfirm(h2, { booker }), svcConfirm(h2, { booker })]), 120_000, "CC-1b");
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d2]), await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" c JOIN "TripBooking" b ON b.id = c."bookingId" WHERE b."departureId" = $1`, [d2])], [1, 1], "คีย์ต่าง ตะกร้าเดียว");
  });
  await st("CC-2", "[service] M5 เพิกถอน ∥ ยืนยัน (4 รอบ · คนละลิงก์): ทุกรอบผลเป็นหนึ่งในสองแบบ — (การจองมี linkId + แถวคอมฯ ครบ C 35,000) หรือ (STALE LINK_INVALID · ไม่มีการจอง · ที่ถือ ACTIVE) · ไม่มีครึ่ง · ไม่มี 40P01", async () => {
    await needA18(); const out: string[] = [];
    for (let i = 0; i < 4; i++) {
      const l = await mkLink(`CCR${i}`, "ACC", { discountBp: 1_000 }); const d = await mkDep(); const h = await svcHold(d, l.id);
      const [rc, rv] = await withTimer(Promise.all([svcConfirm(h), (async () => { if (i % 2) await sleep(5); return revoke(`CCR${i}`); })()]), 120_000, "CC-2"); ok(!isDeadlock(rc) && rc.ok !== "THROW", `ยืนยัน: ${fmt(rc)}`); V(rv, "เพิกถอน");
      const bs = await q<Rec>(`SELECT id, "linkId" FROM "TripBooking" WHERE "departureId" = $1`, [d]);
      if (rc.ok === true) { const c = await commRows(String(bs[0]?.id)); ok(bs.length === 1 && bs[0]?.linkId === l.id && c.length === 1 && num(c[0]?.commissionSatang) === HAND.RS.C, `รอบ ${i}: ครึ่ง ${fmt([bs, c])}`); out.push("ได้คอมฯ"); }
      else { codeR(rc, STALE_CODES, `รอบ ${i}`, "LINK_INVALID"); eq([bs.length, await holdStatus(h.holdIds[0] ?? "")], [0, "ACTIVE"], `รอบ ${i} STALE`); out.push("STALE"); }
    }
    INFO.push(`CC-2: ${out.join(" · ")}`);
  });
  await st("CC-3", "[service] สองตะกร้าลิงก์เดียวกันยืนยันพร้อมกัน ⇒ 2 การจอง · 2 แถวคอมฯ (คนละการจอง) · ไม่มี 40P01", async () => {
    await needA18(); const l = await mkLink("CC2", "ACC", { discountBp: 1_000 }); const d = await mkDep(); const [h1, h2] = [await svcHold(d, l.id), await svcHold(d, l.id)];
    const rs = await withTimer(Promise.all([svcConfirm(h1), svcConfirm(h2)]), 120_000, "CC-3"); ok(rs.every((r) => r.ok === true), `ผล: ${fmt(rs)}`);
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "linkId" = $1`, [l.id]), await countOf(`SELECT count(DISTINCT c."bookingId")::int AS n FROM "AgentCommission" c JOIN "TripBooking" b ON b.id = c."bookingId" WHERE b."linkId" = $1`, [l.id])], [2, 2], "สองการจอง");
  });

  // ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 3ค): แข่งยืนยัน ∥ เพิกถอน แบบคุมลำดับด้วยล็อกแถว AgentLink (ไม่สุ่ม)
  const lockWaiters = async (re: RegExp) => (await q<{ query: string }>(`SELECT query FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`)).filter((r) => re.test(r.query)).length;
  const waitFor = async (re: RegExp, ms = 20_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await lockWaiters(re)) > 0) return true; await sleep(100); } return false; };
  await st("CC-4", "[service] คุมลำดับ (ก) เพิกถอนชนะ: ข้อสอบถือ AgentLink FOR UPDATE → ยืนยันวิ่งจนรอล็อก FOR SHARE ของตัวเอง → เพิกถอน (UPDATE) แล้วปล่อย ⇒ STATE_CONFLICT LINK_INVALID · ไม่มีการจอง · ที่ถือ ACTIVE · (ข) ยืนยันชนะ: ข้อสอบถือ FOR SHARE → revokeAgentLink รอล็อก → ยืนยันผ่านได้ (FOR SHARE เข้ากันได้) ⇒ การจอง + แถวคอมฯ ครบ C 35,000 → ปล่อย ⇒ เพิกถอนสำเร็จ · การจองยังมีแถวคอมฯ", async () => {
    await needA18();
    { const l = await mkLink("CCA", "ACC", { discountBp: 1_000 }); const d = await mkDep(); const h = await svcHold(d, l.id); const c = await pool.connect(); let rc: Rec = {};
      try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "AgentLink" WHERE id = $1 FOR UPDATE`, [l.id]);
        const pc = svcConfirm(h); const waited = await waitFor(/AgentLink/i);
        await c.query(`UPDATE "AgentLink" SET active = false, "revokedAt" = $2, version = version + 1 WHERE id = $1`, [l.id, NOW]); await c.query("COMMIT");
        rc = await withTimer(pc, 60_000, "CC-4a"); ok(waited, "ยืนยันไม่ได้รอล็อก AgentLink (ลำดับไม่ถูกคุม)");
      } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
      codeR(rc, "STATE_CONFLICT", "เพิกถอนชนะ", "LINK_INVALID"); eq([await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d]), await holdStatus(h.holdIds[0] ?? "")], [0, "ACTIVE"], "ไม่มีการจอง"); }
    { const l = await mkLink("CCB", "ACC", { discountBp: 1_000 }); const d = await mkDep(); const h = await svcHold(d, l.id); const c = await pool.connect(); let rc: Rec = {}, rv: Rec = {};
      try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "AgentLink" WHERE id = $1 FOR SHARE`, [l.id]);
        const pv = revoke("CCB"); const waited = await waitFor(/AgentLink/i); ok(waited, "เพิกถอนไม่ได้รอล็อก (ลำดับไม่ถูกคุม)");
        rc = await withTimer(svcConfirm(h), 60_000, "CC-4b ยืนยันระหว่างเพิกถอนรอ"); await c.query("COMMIT"); rv = await withTimer(pv, 60_000, "CC-4b เพิกถอน");
      } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
      const id = bookingOfConfirm(rc); ok(rc.ok === true && id, `ยืนยันชนะ: ${fmt(rc)}`); V(rv, "เพิกถอนหลังปล่อย");
      eq([(await bk(id)).linkId, (await commRows(id)).map((x) => num(x.commissionSatang)), (await linkRow(l.id)).active], [l.id, [HAND.RS.C], false], "ครบ"); }
  });
  await st("MN-4", "[service] ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 3ฉ): การจองผ่านลิงก์ (บัญชี ANC · A23 ปิด) จ่ายครบ → ลูกค้ายกเลิก (คำขอคืนเงิน) → อนุมัติ → คืนจริง ⇒ CANCELLED · คอมฯ ที่มีผล = 105,000 − round½↑(105,000 × คืนส่วนไม่ใช่เก็บแทน / 700,000) ตามแถว REFUNDED จริง · ไม่มีแถวสมุด · ร้านรับมัดจำบางส่วนแล้ว NO_SHOW ⇒ ตามยอดรับ", async () => {
    await needA18(); ok(LINK.NCL, `${NB}: EF ยังไม่ผ่าน`); const f = await pubBook({ a: LINK.NCL?.code }); await pay(f.bookingId, 820_000);
    const rq = V(await call(T("cancelTripBooking"), staffCtx(), { bookingId: f.bookingId, mode: "EXECUTE", reason: "ลูกค้ายกเลิก ทดสอบ", reasonKind: "CUSTOMER", choice: "MONEY", idempotencyKey: key("cx") }), "ยกเลิก");
    const reqId = String(rq.requestId ?? R(rq.refund).requestId ?? (await q<{ id: string }>(`SELECT id FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [f.bookingId]))[0]?.id ?? "");
    const mid = (await effMap(ACC.ANC ?? ""))[f.bookingId]; INFO.push(`MN-4: ระหว่างรอคืนเงิน สถานะ ${String((await bk(f.bookingId)).status)} · คอมฯ ที่มีผล ${String(mid)}`);
    V(await call(T("decideTripRefund"), staffCtx(), { requestId: reqId, decision: "APPROVE", idempotencyKey: key("dc") }), "อนุมัติ");
    V(await call(T("executeTripRefund"), staffCtx(), { requestId: reqId, idempotencyKey: key("ex"), bankTender: "TRANSFER" }), "คืนจริง");
    const ev = (await q<Rec>(`SELECT COALESCE(sum("amountSatang"), 0)::int AS a, COALESCE(sum("passThroughSatang"), 0)::int AS p FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND kind = 'REFUNDED'`, [f.bookingId]))[0] ?? {};
    const exp = HAND.K.C - mulDivHalfUp(HAND.K.C, Number(ev.a) - Number(ev.p), 700_000);
    eq([(await bk(f.bookingId)).status, (await effMap(ACC.ANC ?? ""))[f.bookingId], await ledgerOfBooking(f.bookingId)], ["CANCELLED", exp, 0], `หลังคืน (คืน ${String(ev.a)} · ส่งผ่าน ${String(ev.p)})`);
    const g = await pubBook({ a: LINK.NCL?.code }); await pay(g.bookingId, 300_000); await setStatus(g.bookingId, "NO_SHOW");
    const rec = (await q<Rec>(`SELECT COALESCE(sum("amountSatang"), 0)::int AS a, COALESCE(sum("passThroughSatang"), 0)::int AS p FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [g.bookingId]))[0] ?? {};
    eq((await effMap(ACC.ANC ?? ""))[g.bookingId], mulDivHalfUp(HAND.K.C, Math.min(Number(rec.a) - Number(rec.p), 700_000), 700_000), `NO_SHOW มัดจำ (รับ ${String(rec.a)} · ส่งผ่าน ${String(rec.p)})`);
  });

  section("G", "มติรอบ 3: G3 จำกัดหน่วยตอนสร้าง · G4 การมองเห็นของผลลิงก์ · G5 ผู้ขายตามสัญญา · m-8 สองสำเนาของสูตรแถวคอมฯ");
  await st("G-3", "[service] G3 (m-2): ผู้ใช้ถูกจำกัดหน่วย [A] + agency.link.manage · บัญชีรับทุกหน่วย (unitIds []) — สร้างลิงก์ไม่ระบุหน่วย ⇒ ok:false ไม่มีแถว · ระบุหน่วย A2 (เข้าไม่ได้) ⇒ ok:false · ระบุหน่วย A ⇒ สร้างได้ unitId = A", async () => {
    await needA18(); await mkAcc("ALL", tA, { unitIds: [] }); await mkUser(tA, "ru", "STAFF", { "agency.link.manage": true, "agency.account.view": true }, [uA]);
    const n0 = await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "agentAccountId" = $1`, [ACC.ALL]);
    const mk = (o: Rec) => call(lk("createAgentLink"), shopCtx("ru"), { agentAccountId: ACC.ALL, showBrand: true, idempotencyKey: key("lk"), ...o }, N0);
    const r0 = await mk({}), r2 = await mk({ unitId: uA2 }); ok(r0.ok === false, `ทุกหน่วย: ${fmt(r0)}`); ok(r2.ok === false, `หน่วย A2: ${fmt(r2)}`);
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "agentAccountId" = $1`, [ACC.ALL]), n0, "ไม่เขียน");
    const l = linkOf(V(await mk({ unitId: uA }), "หน่วย A")); eq((await linkRow(String(l.id))).unitId, uA, "ผูกหน่วย A");
    // ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมรับ G3 แบบผูกหน่วยของสินค้าอัตโนมัติ): ส่ง productId ไม่ส่ง unitId ⇒ ผูกหน่วยของสินค้า (ผู้ใช้เข้าหน่วยนั้นได้) · สินค้าของหน่วยที่ผู้ใช้เข้าไม่ได้ ⇒ ปฏิเสธ ไม่มีแถว
    const lp = linkOf(V(await mk({ productId: PRD.A?.id }), "สินค้าหน่วย A")); eq([(await linkRow(String(lp.id))).unitId, (await linkRow(String(lp.id))).productId], [uA, PRD.A?.id], "ผูกหน่วยของสินค้า");
    const n1 = await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "agentAccountId" = $1`, [ACC.ALL]);
    const rx = await mk({ productId: PRD.A2?.id }); ok(rx.ok === false, `สินค้าหน่วย A2: ${fmt(rx)}`); eq(await countOf(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "agentAccountId" = $1`, [ACC.ALL]), n1, "ไม่เขียน");
  });
  await st("G-4", "[service] G4 (m-3): ผู้อ่านถูกจำกัดหน่วย [A2] (agency.account.view) ขอผลของลิงก์ของบัญชี RA (รับหน่วย A) ⇒ ok:false หรือว่าง · ไม่มีรหัสลิงก์/รหัสการจองของ RA ใน JSON/CSV (ทั้งแบบ agentAccountId และ linkIds)", async () => {
    await needA18(); await rrSetup(); await mkUser(tA, "rv", "STAFF", { "agency.account.view": true }, [uA2]);
    const secrets = [LINK.R1?.code, LINK.R2?.code, String((await bk(RRB.b1 ?? "")).code)].filter(Boolean) as string[];
    for (const qq of [{ agentAccountId: ACC.RA }, { linkIds: [LINK.R1?.id, LINK.R2?.id] }]) {
      const a = await call(al("linkResults"), shopCtx("rv"), { ...qq, from: "2026-11-01", to: "2027-04-30" }, N0); const c = await call(al("exportLinkResultsCsv"), shopCtx("rv"), { ...qq, from: "2026-11-01", to: "2027-04-30" }, N0);
      const txt = JSON.stringify([a, c]); eq(secrets.filter((x) => txt.includes(x)), [], `รั่ว ${Object.keys(qq)[0]}`);
      ok(a.ok !== true || (linksOfResult(R(a.value ?? a)).length === 0 && rowsOfResult(R(a.value ?? a)).length === 0), `ผล: ${fmt(a)}`);
    }
  });
  await st("G-5", "[service] G5 (m-4): ใบเสนอราคาทางลิงก์และ snapshot ของการจองผ่านลิงก์ จด commission.sellerOfRecord = SHOP_PRINCIPAL · collectMode SHOP_COLLECTS (ค่าตั้งวันนี้มีแค่ SHOP_PRINCIPAL — ทาง AGENT_RESELLS ตั้งผ่านบริการไม่ได้ จึงตรวจได้เท่านี้)", async () => {
    await needA18(); ok(LB2, `${NB}: LB-2 ยังไม่ผ่าน`); const v = await qLine(pubCtx(ck()), lineA(await mkDep()), { linkId: LINK.D10?.id }); const snap = R((await bk((LB2 as unknown as Flow).bookingId)).policySnapshot);
    eq([R(v.commission).sellerOfRecord, R(v.commission).collectMode, R(snap.commission).sellerOfRecord, R(snap.commission).collectMode], ["SHOP_PRINCIPAL", "SHOP_COLLECTS", "SHOP_PRINCIPAL", "SHOP_COLLECTS"], "ผู้ขาย");
  });
  await st("G-6", "[pure+db] m-8 สองสำเนาของสูตร snapshot → แถวคอมฯ: linkCommissionRowOf (agency-link-core) เทียบสูตรของ agency-booking.ts:146–147 (ถอดตรงในข้อสอบ) บน 4 แบบภาษี (RATE · PROGRESSIVE_50_1 W null · NONE · RATE W null) ทุกช่องเท่ากัน · แถวจริง: พอร์ทัล ค (AMIX) กับลิงก์ ก (K0) ยอดเดียวกัน ⇒ base/rate/C/vat/whtMode/whtRateBp/wht เท่ากัน", async () => {
    await needA18(); const f = (await tryImport("@/lib/modules/trips/agency-link-core")).mod?.linkCommissionRowOf as AnyFn | undefined; ok(f, "ไม่มี linkCommissionRowOf");
    const portal = (cm: Rec) => { const w = R(cm.wht); const W = (w.whtSatang as number | null) ?? 0; return { baseSatang: cm.baseSatang, rateBp: cm.rateBp, commissionSatang: cm.commissionSatang, vatSatang: cm.commissionVatSatang, whtMode: w.mode === "RATE" ? "FLAT" : w.mode === "PROGRESSIVE_50_1" ? "M50_1" : "NONE", whtRateBp: (w.rateBp as number | null) ?? 0, whtSatang: w.mode === "PROGRESSIVE_50_1" ? w.whtSatang : W }; };
    const cases: Rec[] = [{ mode: "RATE", rateBp: 300, whtSatang: 3_150 }, { mode: "PROGRESSIVE_50_1", rateBp: null, whtSatang: null }, { mode: "NONE", rateBp: null, whtSatang: 0 }, { mode: "RATE", rateBp: 300, whtSatang: null }].map((wht) => ({ baseSatang: 700_000, rateBp: 1_500, commissionSatang: 105_000, commissionVatSatang: 7_350, collectMode: "SHOP_COLLECTS", wht }));
    eq(cases.map((c) => f?.(c)), cases.map(portal), "สูตรสองสำเนา");
    ok(LB1, `${NB}: LB-1 ยังไม่ผ่าน`); const pick = (r: Rec) => [num(r.baseSatang), num(r.rateBp), num(r.commissionSatang), num(r.vatSatang), r.whtMode, num(r.whtRateBp), num(r.whtSatang)];
    const pb = (await q<{ id: string }>(`SELECT b.id FROM "TripBooking" b JOIN "AgentCommission" c ON c."bookingId" = b.id WHERE b."agentAccountId" = $1 AND c."settleMode" = 'NETTED' AND c."commissionSatang" = 105000 LIMIT 1`, [ACC.AMIX]))[0]?.id ?? "";
    eq(pick((await commRows(pb))[0] ?? {}), pick((await commRows((LB1 as unknown as Flow).bookingId))[0] ?? {}), "แถวจริง พอร์ทัล = ลิงก์");
  });

  // ═══════════════ WEB หน้าเว็บจริง (เรนเดอร์หน้า + server action แบบ qc-trips-w1.4 · ไม่เปิดเซิร์ฟเวอร์ · นาฬิกาจริง) ═══════════════
  section("WEB", "ORACLE-EDIT รอบตรวจซ้ำ (ผู้คุมข้อ 2): หน้าร้าน ?a → หน้าสินค้า → ฟอร์มถือ (ค่าจาก HTML) → หน้ายืนยัน → ยืนยัน");
  await st("WEB-1", "[page+action] หน้าร้าน /book/<ร้าน>?a=<ลิงก์ ข> ⇒ ลิงก์ไปสินค้าพา a · หน้าสินค้า: ทุกลิงก์/ฟอร์ม GET ของสินค้านี้พา a · ฟอร์มถือ (ช่องจาก HTML) มี a · startBookHoldAction ⇒ หน้ายืนยัน 785,000 · ฟอร์มยืนยันจาก HTML ⇒ confirmBookHoldAction ⇒ หน้าการจอง · การจอง linkId · ส่วนลด 35,000 · VAT 43,505 · แถวคอมฯ PAYOUT C 70,000", async () => {
    await needA18(); ok(LINK.D10, `${NB}: LB-2 ยังไม่ผ่าน`);
    const nWork = asRec(await import("next/dist/server/app-render/work-async-storage.external.js" as string).catch(() => null));
    const nUnit = asRec(await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string).catch(() => null));
    const nCookies = asRec(await import("next/dist/server/web/spec-extension/cookies.js" as string).catch(() => null));
    const ws = asRec(nWork?.workAsyncStorage), us = asRec(nUnit?.workUnitAsyncStorage), RC = nCookies?.RequestCookies; ok(ws && us && typeof RC === "function", "หาขอบเขตคำขอของ Next ไม่ได้");
    const ip = `100.72.${Number.parseInt(hex(1), 16)}.${Number.parseInt(hex(1), 16)}`;
    const inReq = async <X,>(route: string, pathname: string, search: string, phase: "render" | "action", fn: () => X | Promise<X>): Promise<X> => {
      const req = new Request(`http://qc.local${pathname}${search}`, { method: phase === "action" ? "POST" : "GET", headers: { "x-real-ip": ip, "accept-language": "th", "user-agent": "qc-a18a", ...(phase === "action" ? { "content-type": "multipart/form-data; boundary=x", "next-action": "qc" } : {}) } });
      const jar = new (RC as new (h: Headers) => unknown)(req.headers);
      const workStore = { route, page: `${route}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
      const unit = { type: "request", phase, implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname, search } };
      return (ws?.run as AnyFn).call(ws, workStore, () => (us?.run as AnyFn).call(us, unit, fn)) as Promise<X>;
    };
    const unent = (h: string) => h.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    const render = async (mod: string, route: string, params: Rec, pathname: string, sp: Record<string, string>) => {
      const M = await tryImport(mod); const Page = M.mod?.default; ok(typeof Page === "function", `โหลดหน้า ${route} ไม่ได้ (${M.err.slice(0, 100)})`);
      const el = await inReq(route, pathname, `?${new URLSearchParams(sp)}`, "render", () => (Page as AnyFn)({ params: Promise.resolve(params), searchParams: Promise.resolve(sp) }));
      return renderToStaticMarkup(el as never);
    };
    const ACT = await tryImport("@/app/book/[shop]/actions");
    const act = async (name: string, args: unknown[]): Promise<string> => {
      const fn = ACT.mod?.[name]; ok(typeof fn === "function", `โหลด ${name} ไม่ได้ (${ACT.err.slice(0, 100)})`);
      try { await inReq("/book/[shop]", "/book/x", "", "action", () => (fn as AnyFn)(...args)); return "RETURN"; } catch (e) { const dg = String(asRec(e)?.digest ?? ""); if (dg.startsWith("NEXT_REDIRECT")) return dg.split(";")[2] ?? ""; return `THROW ${errMsg(e)}`; }
    };
    const formOf = (h: string, pick: (f: string) => boolean, typed: Record<string, string>): FormData => {
      const fd = new FormData(); const form = (h.match(/<form\b[\s\S]*?<\/form>/g) ?? []).find(pick) ?? ""; ok(form, "ไม่พบฟอร์ม");
      for (const tag of form.match(/<(input|select|textarea)\b[^>]*>/g) ?? []) { const name = /\bname="([^"]*)"/.exec(tag)?.[1]; if (!name) continue; const type = /\btype="([^"]*)"/.exec(tag)?.[1] ?? "text"; if (name in typed) continue; if (type === "hidden") fd.append(name, unent(/\bvalue="([^"]*)"/.exec(tag)?.[1] ?? "")); }
      for (const [k, v] of Object.entries(typed)) fd.append(k, v); return fd;
    };
    const code = String(LINK.D10?.code); const slug = String(PRD.A?.slug); const dep = await mkDep(); const d = String((await q<{ d: string }>(`SELECT "localDate"::text AS d FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.d ?? ""); const t = String(P(PUBI, "bookSlotToken")(tA, dep));
    // 1) หน้าร้าน
    const hs = await render("@/app/book/[shop]/page", "/book/[shop]", { shop: SA }, `/book/${SA}`, { a: code });
    const toProd = [...hs.matchAll(/href="([^"]*)"/g)].map((m) => unent(m[1] ?? "")).find((x) => x.startsWith(`/book/${SA}/t/${slug}`)) ?? ""; ok(toProd, "หน้าร้านไม่มีลิงก์ไปสินค้า A");
    const pq = new URL(toProd, "http://x").searchParams; eq(pq.get("a"), code, `ลิงก์ไปสินค้าต้องพา a: ${toProd}`);
    // 2) หน้าสินค้า (ลิงก์จากหน้าร้าน + วัน/รอบ/จำนวนคนที่ลูกค้าเลือก)
    const sp: Record<string, string> = { ...Object.fromEntries(pq.entries()), m: d.slice(0, 7), d, t, "n.ADULT": "2" };
    const hp = await render("@/app/book/[shop]/t/[productSlug]/page", "/book/[shop]/t/[productSlug]", { shop: SA, productSlug: slug }, `/book/${SA}/t/${slug}`, sp);
    const own = [...hp.matchAll(/href="([^"]*)"/g)].map((m) => unent(m[1] ?? "")).filter((x) => x.startsWith(`/book/${SA}/t/${slug}?`));
    ok(own.length > 0, "หน้าสินค้าไม่มีลิงก์ของสินค้าเอง"); eq(own.filter((x) => new URL(x, "http://x").searchParams.get("a") !== code).slice(0, 3), [], "ลิงก์ของสินค้าที่ทิ้ง a");
    const getForms = (hp.match(/<form\b[\s\S]*?<\/form>/g) ?? []).filter((f) => !/name="nonce"/.test(f) && /method="get"/i.test(f));
    eq(getForms.filter((f) => !new RegExp(`name="a"[^>]*value="${code}"|value="${code}"[^>]*name="a"`).test(f)).length, 0, `ฟอร์ม GET ที่ทิ้ง a (${getForms.length} ฟอร์ม)`);
    const fd = formOf(hp, (f) => /name="nonce"/.test(f), {}); eq([fd.get("a"), fd.get("seen")], [code, String(HAND.D.payable)], "ฟอร์มถือจาก HTML");
    // 3) ถือ → หน้ายืนยัน
    await sleep(1_200); // ฟอร์มส่งเร็วกว่า BOOK_FORM_MIN_SEC (1 วิ) ⇒ TOO_FAST
    const loc = await act("startBookHoldAction", [SA, slug, fd]); ok(loc.startsWith(`/book/${SA}/c/`), `ถือ: ${loc}`);
    const cu = new URL(loc, "http://x"); const basket = decodeURIComponent(cu.pathname.split("/").pop() ?? ""); const csp = Object.fromEntries(cu.searchParams.entries());
    const hc = await render("@/app/book/[shop]/c/[basket]/page", "/book/[shop]/c/[basket]", { shop: SA, basket }, cu.pathname, csp);
    ok(hc.includes("785,000") || hc.includes("7,850") || hc.includes("7850"), "หน้ายืนยันไม่แสดงยอด 7,850 บาท");
    // 4) ยืนยัน (ฟอร์มจาก HTML ของหน้ายืนยัน + ค่าที่ลูกค้ากรอก)
    const fc = formOf(hc, (f) => /name="nonce"/.test(f) && /name="phone"/.test(f), { name: "ลูกค้า หน้าเว็บ", phone: freshPhone(), email: "", accept: "on" });
    await sleep(1_200);
    const done = await act("confirmBookHoldAction", [SA, basket, csp.sel ?? "", fc]); ok(done.includes("/my/"), `ยืนยัน: ${done}`);
    const token = decodeURIComponent(new URL(done, "http://x").pathname.split("/").pop() ?? ""); const id = String((await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "publicTokenHash" = $1`, [sha256hex(token)]))[0]?.id ?? "");
    const b = await bk(id); eq([b.linkId, money(b), (await commRows(id)).map((c) => [c.settleMode, num(c.commissionSatang), num(c.whtSatang)])], [LINK.D10?.id, [820_000, 0, HAND.D.agentDisc, 120_000, HAND.D.vat, HAND.D.C, 0, HAND.D.wht, HAND.D.payable], [["PAYOUT", HAND.D.C, HAND.D.wht]]], "การจองจากหน้าเว็บ");
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย: ค่าคงที่ทั้งร้าน · ไม่มี promise หลุด");
  await st("Z-1", "[db] ค่าคงที่ LK0–LK4 + สมุด L + ที่นั่ง S1/S3 ร้าน A B หลังทั้งชุด · มีการจองผ่านลิงก์อย่างน้อย 1 (ไม่ใช่ผ่านเพราะว่าง)", async () => {
    eq(await invA18([tA, tB]), [], "ค่าคงที่"); ok(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1 AND "linkId" IS NOT NULL`, [tA]) > 0, `${NB}: ยังไม่มีการจองผ่านลิงก์`);
  });
  await st("Z-2", "[db] ไม่มี unhandledRejection/uncaughtException ตลอดชุด", () => eq(UNHANDLED, [], "promise หลุด"));
  await st("Z-3", "[db] มติรอบ 3: ค่าคงที่ระดับฐานทั้งฐานของชุด (ทุกร้าน): การจองที่มีส่วนลดจากคอมฯ ไม่มีเอเจนซี่ แต่ไม่มีแถวคอมฯ PAYOUT = 0 · การจองที่มี linkId ทุกใบมีแถว PAYOUT ของเอเจนซี่ของลิงก์", async () => {
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" b WHERE b."agentDiscountSatang" > 0 AND b."agentAccountId" IS NULL AND NOT EXISTS (SELECT 1 FROM "AgentCommission" c WHERE c."bookingId" = b.id AND c."settleMode" = 'PAYOUT')`, []), 0, "ส่วนลดไม่มีแถวคอมฯ");
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" b JOIN "AgentLink" l ON l.id = b."linkId" WHERE NOT EXISTS (SELECT 1 FROM "AgentCommission" c WHERE c."bookingId" = b.id AND c."settleMode" = 'PAYOUT' AND c."agentAccountId" = l."agentAccountId")`, []), 0, "ลิงก์ไม่มีแถวคอมฯ");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^(PC|P0)-/.test(c.id) || c.id === "FATAL" || c.id === "Z-2")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS A1.8a · ลิงก์ขายของเอเจนซี่ (เงิน/สิทธิ์) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ตัวควบคุม/P0/ข้อสอบ): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);

/* ═══════════════ คำแนะนำของผู้เขียนข้อสอบ (OE) — จุดที่ใบ/มติไม่ระบุรูป · ผู้สร้างทำตามนี้ · แย้ง = wo-notes ถึงผู้คุม ═══════════════
OE-1  บริการลิงก์ (agency/links.ts · ส่งออกทั้งไฟล์และ facade agency ก็ได้):
      createAgentLink(ctx: { tenantId, actorUserId }, input: { agentAccountId, unitId?, productId?, salesUserId?, discountBp?, showBrand, idempotencyKey }, opts?: { now })
        ⇒ { ok: true, link: { id, code, ... }, warnings?: string[] } (หรือ { ok: true, value: { link } }) · ล้ม ⇒ { ok: false, code, reason? | details.reason }
      revokeAgentLink(ctx, { linkId, expectedVersion? }, opts?) ⇒ { ok: true, ... } · expectedVersion ไม่ตรง ⇒ STATE_CONFLICT · เพิกถอนซ้ำ = ok ไม่เปลี่ยน revokedAt
      listAgentLinks(ctx, { agentAccountId? }, opts?) ⇒ { ok: true, links: [{ id, code, ... }] } · ctx รูปเดียวกับ recordAgentReceipt ของ agency
      resolveAgentLinkForBook({ tenantId, code, productId }) ⇒ { linkId, agentAccountId, productId, active } | null (ลงทะเบียนใน installAgencyPricingPort)
      สิทธิ์: สร้าง/เพิกถอน = agency.link.manage · รายการ = agency.account.view (ขาด ⇒ FORBIDDEN) · audit: AuditLog.tenantId + targetId = link.id ทุกการเขียน
OE-2  ตัวสร้างรหัสบริสุทธิ์ใน agency/links-core.ts ชื่อ newLinkCode(): string (ไม่รับอาร์กิวเมนต์ · randomBytes · 22 ตัว [A-Za-z0-9]) — ข้อสอบรับชื่อ generateLinkCode/newAgentLinkCode/linkCode ด้วย
      คำขอที่มีช่อง code ⇒ ปฏิเสธ (strict) หรือไม่ใช้ค่านั้น
OE-3  A38 «agency.link.defaultExpiryDays» อ่านที่ขอบเขต AGENT ของบัญชี (chain SHOP·AGENT) ณ now ที่ส่งเข้า · expiresAt = now + n วัน (มิลลิวินาทีตรง) · 0 ⇒ null
OE-4  "เพดานปัจจุบันตอนสร้าง" = A24 ของบัญชีที่ขอบเขต AGENT (+หน่วยของลิงก์ถ้ามี) ณ now: enabled ⇒ discountBp ≤ capPct×100 · ปิด ⇒ discountBp ต้อง 0/null — เกิน ⇒ VALIDATION reason LINK_DISCOUNT_OVER_CAP
      ข้อขัดในใบ: §5 ข ("ลด 10% เพดาน 5%") สร้างตรง ๆ ไม่ได้ตาม §3.1 ⇒ ข้อสอบสร้างตอนเพดาน 10% แล้วร้านลดเพดานเป็น 5% (ตัด clip ตอนคิดราคา · ไม่ปฏิเสธ)
OE-5  createAgentLink ของบัญชีที่มีการ์ดโหมด NET/MARKUP (ระดับที่มีผล ณ now) ⇒ ok + warnings ไม่ว่าง (เช่น "LINK_NET_RATE_NOT_USED") · ไม่ปฏิเสธ
OE-6  ตัวอ่านผลของลิงก์ (trips/agency-link.ts · หรือ facade trips):
      linkResults(ctx: { tenantId, actorUserId }, q: { agentAccountId? | linkIds?, from: "YYYY-MM-DD", to: "YYYY-MM-DD" }, opts?: { now })
        ⇒ { ok: true, links: [{ linkId, views, bookings, pax, dueSatang, awaitingSatang, discountGivenSatang }], rows: [{ code, travelDate, status, saleSatang, discountSatang, effectiveCommissionSatang }] }
      · rows = ทุกการจองของลิงก์ที่เลือกซึ่ง travelDate อยู่ใน [from, to] (ทุกสถานะ · ค่า effectiveCommissionSatang ตามตัวอ่าน "คอมฯ ที่มีผล")
      · bookings/pax/discountGiven = เฉพาะสถานะมีผล (CONFIRMED PART_PAID PAID TRAVELLED NO_SHOW) ใน rows · views = Σ TripLinkStat.views ที่ day อยู่ใน [from, to]
      · dueSatang = Σ effective ของ TRAVELLED/NO_SHOW ใน rows + การจอง CANCELLED ที่ effective > 0 (มติผู้คุมรอบ 2 · ข้อ R2-2) · awaitingSatang = Σ effective ของ CONFIRMED/PART_PAID/PAID ใน rows (ข้อสอบไม่ตรึงว่า "รอเดินทาง" ใช้ช่วงหรือไม่ — ฟิกซ์เจอร์ให้ผลเท่ากันทั้งสองแบบ)
      · คอมฯ ที่มีผล (ตัวเดียว · A1.7 ใช้): HOLD/PENDING/EXPIRED = 0 · CONFIRMED/PART_PAID/PAID/TRAVELLED = C ของแถว · CANCELLED = cancellationOf เดิม (A23 จาก snapshot.commission.clawbackRule:
        CLAWBACK_PRO_RATA ⇒ 0 · NO_CLAWBACK ⇒ C − Cr · refundNonPt = Σ REFUNDED − Σ REFUNDED.passThrough) · NO_SHOW = mulDivHalfUp(C, min(Σ RECEIVED − Σ RECEIVED.passThrough − refundNonPt, payable − P), payable − P)
      · มติผู้คุมรอบ 2: ง′ (CANCELLED · คอมฯ คงอยู่ 52,500) นับ "ถึงกำหนด" ทันทีที่ยกเลิกเสร็จ · จัดช่วงตาม travelDate เดิม · แถว CSV แสดงคอมฯ ที่มีผลนั้น
OE-7  prepareTripConfirm ของ PUBLIC: req.quote.attribution ไม่ส่ง ⇒ แทนด้วยค่าของตะกร้า (ไม่ใช่ error) · ส่ง linkId ไม่ตรงตะกร้า (รวมตะกร้าไม่มีลิงก์) ⇒ VALIDATION reason ATTRIBUTION_MISMATCH
      PUBLIC ส่ง agentDiscountSatang (quoteTrips/holdTrips/confirmTrips) ⇒ VALIDATION reason AGENT_DISCOUNT_NOT_ALLOWED · STAFF ส่ง attribution (holdTrips/bookTripsNow) ⇒ VALIDATION reason ATTRIBUTION_PUBLIC_ONLY
      · quoteTripLine(ctx, line, { linkId }) ของ PUBLIC = ราคาทางลิงก์ (ทางเดียวกับที่ quoteTrips/summaryOf ใช้) · STAFF/AGENT ⇒ ไม่อ่าน linkId
OE-8  exportLinkResultsCsv(ctx, q เดียวกับ linkResults, opts?) ⇒ { ok: true, csv: string, filename? } · คอลัมน์ 6 ตัวแรกตามลำดับ: เลขการจอง · วันเดินทาง (YYYY-MM-DD) · ยอดขาย (payable) · ส่วนลดจากคอมฯ · คอมฯ ที่มีผล · สถานะ
      · ยอดเป็นสตางค์จำนวนเต็มหรือบาท 2 ตำแหน่ง (ไม่มีสัญลักษณ์อื่น) · ทุกช่องข้อความกัน = + - @ นำหน้า · ไม่มีชื่อ/เบอร์/อีเมลผู้จอง
OE-9  "STALE เหตุ LINK_INVALID" (§3.3): SELL_ERROR_CODES ไม่มี STALE ⇒ มติผู้คุมรอบ 2: STATE_CONFLICT + details.reason LINK_INVALID (ข้อสอบรับรหัสนี้เท่านั้น)
      · ผลทาง trips-book: confirmBookHold ไม่สำเร็จ (ไม่ใช่ DONE) · หน้ายืนยัน (loadBookCheckout) หลังจากนั้น = PRICE_CHANGED { totalSatang: ราคาตรง, heldTotalSatang: ราคาตอนถือ } ด้วยจอเดิม
OE-10 attributedAgentOf(booking: แถว TripBooking ที่มี tenantId/agentAccountId/linkId) ⇒ string | null (sync หรือ async) — agentAccountId ?? AgentLink(linkId).agentAccountId ของร้านเดียวกัน
OE-11 ?s: ตะกร้า attribution = { v: 1, linkId?, agentAccountId?, staffUserId?, boundAt (ISO string) } · มีแค่ ?s ก็เขียน attribution (linkId ไม่มี) · ?s ไม่มีผลกับราคา/แถวคอมฯ
OE-12 แถว AgentCommission ของการจองลิงก์เขียนในธุรกรรมยืนยันแม้การจองเป็น HOLD (PAY_NOW ยังไม่จ่าย) — มีผล 0 จนสถานะมีผล · การจองที่มี linkId ทุกใบมีแถว PAYOUT ของเอเจนซี่ของลิงก์ 1 แถว (ค่าคงที่ LK2)
      · ยอดในแถว: baseSatang = base ก่อนส่วนลดจากคอมฯ · rateBp · commissionSatang = C หลังลด · vatSatang = Vc · whtMode/whtRateBp/whtSatang ประมาณจาก snapshot · status PENDING · earnedAt null
OE-13 ลิงก์ของบัญชี NET/MARKUP (L1) = "ใช้ไม่ได้" ตั้งแต่ถือที่ (ตะกร้าไม่มี attribution · การจองตรง) แต่ยังนับ views ตอนเปิดหน้า (ตัวแก้ของหน้าเปิดผูกได้ · ตัวแก้ของถือ/ยืนยันไม่ผูก)
มติผู้คุมรอบ 3 (ORACLE-EDIT รอบตรวจซ้ำ): G1 ⇒ EF-5 · G2 ⇒ RS-3 (confirmBookHold = PRICE_CHANGED {totalSatang ราคาตรง, heldTotalSatang, rehold}) · G3 ⇒ G-3 · G4 ⇒ G-4 · G5 ⇒ G-5 · m-8 ⇒ G-6 · ค่าคงที่ทั้งฐาน ⇒ Z-3
สิ่งที่ครอบไม่ได้ (ไม่มีข้อ): INSERT แถวคอมฯ ล้มกลางธุรกรรม (ต้องแก้ schema/port override ในฐาน) · ขีด room ของ d (ผูกไม่ได้บน THB) · Liveaboard USD ⇒ d 0 (ฐานห้าม TOUR สกุลอื่น · LIVEABOARD ต้องเคบิน/ผังเรือ) · ใบแจ้งยอด A1.6 รายใบ (ครอบผ่านสมุด/หัวสมุดไม่ขยับ) ·
  marketingEligible = A31 ชั้น AGENT แบบเปิด (ครอบเฉพาะค่าเริ่ม false) · LIFF/ฝังเว็บ data-agent · ข้อ A1.1/A1.3/t0.5 ที่ต้อง ORACLE-EDIT (รอบตรวจซ้ำ)
*/
