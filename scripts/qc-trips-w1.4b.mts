// QC — TRIPS W1.4b1 · ร้านรับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา: ฟื้นการจองเดิม (REVIVED) หรือบันทึกเงิน + คำขอคืนเต็ม 100% ป้าย LATE_PAYMENT (REFUND) · ทางเงินครบวง · รายงาน (ไม่มีจอ)
// oracle ของผู้เขียนข้อสอบอิสระ (30 พ.ย. 2569 · แปลงจากร่าง scripts/qc-trips-w1.4b.draft.txt ที่ผู้ร่างใบเขียน) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ใบสั่ง: ledger/trips-briefs/W1.4b.md §1–§14 + มติ P1–P12 + Q-R1-1..5 · ขึ้นกับ T1.6a1 ฉบับรับ (session/trips · มติ F1–F6 H1–H8 J1–J7) · b2 (จอ/หน้าลูกค้า) มีข้อสอบแยกหลัง b1 รับ
//
// ป้ายระดับในชื่อข้อ: [pure] ตัวช่วยบริสุทธิ์ · [service] บริการ modules/trips · [action] server action + FormData จริง · [job] งานจริง · [code] อ่านโค้ด · [db] แถวดิบ
// กลุ่ม: PC ตัวควบคุม · S ขอบเขต/โค้ด · P บริสุทธิ์ · RV ฟื้น · RF ทางคืน · OV โอนเกิน · EX โอนคืนครบวง · DP รอบ/สินค้า · PR โค้ดส่วนลด · GR งวด/X11 · PM สิทธิ์
//        BP เงินปลอม · ID กันซ้ำ · RC แข่งกัน · JB งาน · RP เงินของรอบ/รายงาน · EV อีเวนต์/audit · PG หน้าลูกค้า (ส่วน b1 · ระดับบริการ) · X ข้ามร้าน/อินพุต · PU ผู้จอง · PF ต้นทุน · H ค่าคงที่
//
// 🔴 สัญญาที่ข้อสอบตรึง (ใบ §4 §5 §6 §10 — ผู้เขียนข้อสอบเติมชื่อที่ใบไม่ได้ระบุ · แย้งได้ทาง wo-notes ก่อนเขียน):
//   · acceptLatePayment(ctx: TripCtx { tenantId, actorUserId }, { unitId, bookingId, expectedVersion, amountSatang, tender, reference, slipId?, confirmSibling?, idempotencyKey }, { now })
//       ⇒ { ok:true, value: { bookingId, outcome: "REVIVED"|"REFUND", reason, status, version, paidSatang, outstandingSatang, refundRequestId, refundSatang, replayed } } (ยอมรับฟิลด์ที่ value หรือที่ผลตรง)
//       ⇒ ผิด { ok:false, code, details?: { reason } } — "CODE REASON" ในใบ = code ตรง + details.reason ตรง
//   · quoteLatePayment(ctx: TripCtx, { unitId, bookingId }, { now }) ⇒ { ok:true, value: { dueNowSatang, sibling, … } } (sibling = null หรือ { code } หรือรหัสสตริง)
//   · ไฟล์ late-payment.ts / late-payment-actions.ts (acceptLatePaymentAction(unitSlug, FormData|object) · quoteLatePaymentAction) · facade ส่งออก acceptLatePayment quoteLatePayment
//   · late-payment-core.ts: LATE_OUTCOMES = ["REVIVED","REFUND"] · LATE_REASONS (ลำดับ §5.6) · LATE_PAYMENT_PATH = "LATE_PAYMENT" · dueNowOf(dues, now, graceHours) ⇒ number | null
//       (dues = { status, amountSatang, paidSatang, dueAt }[]) · lateDecisionOf(facts) ⇒ { outcome, reason } (facts ตามตัวสร้าง factsOf ข้างล่าง — ผู้เขียนข้อสอบตั้งชื่อ)
//   · money-core.ts: lateSplitOf(drafts: DueDraft[], priorNet, amount, vatCtx: ReceiptVatCtx) ⇒ { amountSatang, vatableSatang, passThroughSatang, vatSatang }
//       remainingReceiptsOf(received: { id, amountSatang, passThroughSatang, vatSatang }[], refunded: { idempotencyKey, amountSatang, passThroughSatang, vatSatang }[]) ⇒ แถวคงเหลือต่อใบ (ลำดับเดิม · id เดิม) · ผิด ⇒ throw/{ok:false}
//       fullRefundQuoteFromReceipts(receipts, path?) — path ค่าเริ่ม DEPARTURE_CANCEL
// 🔴 นาฬิกา: [service]/[job] ส่ง now จำลองเสมอ (รอบทดสอบทั้งหมดปี 2027) · [action] ใช้นาฬิกาจริง (ข้อ action เลือกกรณีที่ผลไม่ขึ้นกับวันนี้) · ไม่มีข้อใดเทียบนาฬิกาฐาน (now()) กับนาฬิกาเครื่อง
//    NOW0 = 2027-03-01T03:00Z (10:00 เวลาร้าน · จอง) · NOWX = NOW0 + 20 นาที (runExpireHolds จริง ⇒ EXPIRED) · NOWL = 2027-03-01T07:00Z (14:00 · รับเงินหลังหมดเวลา)
// 🔴 ร้านชั่วคราว slug `trips-w14b-*` · ผู้ใช้ `trips-w14b-*@shark.local` · ลบใน finally (ทุกตารางที่มี tenantId · ถังอัตรา) + กวาดค้างตอนเริ่ม · ไม่พึ่งร้าน seed · ห้ามรันพร้อมข้อสอบ TRIPS อื่น (with-gate-lock)
//    ร้าน tA (หน่วย uA หลัก · uR รายงาน · uA2 ข้ามหน่วย) · tB (ข้ามร้าน · เลขอ้างอิงร้านอื่น) · tC (งานล้างข้อมูล pdpa + งวด X11 24 ชม. — แยกเพราะงาน runPaymentDue/runPdpaPurge ทำทั้งร้าน)
// 🔴 ฟิกซ์เจอร์ผ่านเส้นจริง: quoteTrips → bookTripsNow (STAFF · PAY_NOW ⇒ HOLD · hold PAYMENT) → runExpireHolds จริง ⇒ EXPIRED · ที่นั่งเต็มด้วยการจองจริงที่จ่ายครบ (recordTripPayment) · "แถวตรง" ระบุทุกครั้ง
// 🔴 ค่าคาดหวังคิดมือ (ใบ §5.7) — ไม่เรียกโค้ดที่ถูกทดสอบเพื่อหาคำตอบ (ยกเว้น P-4 ที่ป้อน snapshot จริงให้ตัวช่วยบริสุทธิ์ · ผลยังเทียบตัวเลขคิดมือ)
// 🔴 ความพร้อมกัน: ยิงพร้อมกันจริง (Promise.all) RC_ROUNDS รอบต่อคู่ (ร่างเขียน 50 — ลดเพราะแต่ละรอบต้องมีการจองหมดเวลาใหม่ · ผู้คุมปรับได้)
// ผลรันของผู้เขียนข้อสอบ (30 พ.ย. · 3 รอบ · ผู้สร้างเขียน src/ พร้อมกัน ⇒ ไม่ใช่ "ก่อนมีงาน" แท้): รอบ 1 ข้อสอบ parse ไม่ผ่าน · รอบ 2 ตั้งร้านล้ม (คีย์สินค้า PA2 ชน) ·
//   รอบ 3 = 106/118 · แดง PC-3 S-4 S-8 S-9 S-10 P-3 P-5 EX-6 EX-7 RP-4 RP-5 RP-6 — หลังรอบ 3 แก้ตัวข้อสอบ (ยังไม่ได้รันซ้ำ): PC-3 (ไม่นับ booking.created) · EX-7 (requote ก่อน INTEGRITY) ·
//   RP-4/RP-5 (วันเดินทางแทนวันจอง — createdAt ของการจองมาจากนาฬิกาฐาน) · S-8 S-9 S-10 RP-6 (ผ่อนการอ่านโค้ดที่เปราะ) · P-3 P-5 = สัญญาที่ข้อสอบตรึงไม่ตรงกับที่ผู้สร้างเขียน (รอผู้คุม Q-O4)
// ORACLE รอบ 2 (มติผู้คุมรอบ 3 R3-1..R3-11): +S-13 (R3-8 โค้ด) · +DP-7 (R3-3 cutoffAt) · +PR-7 (R3-7 Party + โค้ด) · +BP-7 (R3-8 พฤติกรรม) · +ID-6 ID-7 (R3-10 สามทิศ) · +EV-6 (R3-2 after.by)
//   แดงที่คาด รอผู้สร้าง r2: EV-6 · ID-7 · S-13 (R3-8 ต้องแก้ตัวคาดผลให้แคบ — BP-7 ตรวจพฤติกรรม) · PR-7 ฟิกซ์เจอร์ = booker { name, partyId, phone } (ไม่มีเบอร์ ⇒ CONTACT_REQUIRED ตอนจองพร้อมโค้ด)
// ORACLE รอบ 3 (มติ R4 R5): ORACLE-EDIT fnBody (R5-2 · ข้ามชนิดผลคืน) + ตัวควบคุมใน S-13 · +PC-6 RF-9 EX-8 RC-9 RC-10 RP-7 X-4 · ID-7 ตรึงรหัส SLIP_ALREADY_USED / REFERENCE_ALREADY_USED + paid ไม่เปลี่ยน · knownRed ว่าง
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w1.4b.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
// ผลที่ถูกต้องก่อนมีงาน: PC · S-1 S-2 S-3 · PM-4 · JB-1 · RP-0 · PU-2 เขียว · ที่เหลือแดง "ยังไม่มี acceptLatePayment / late-payment-core / …" (ข้อที่ต้องมีงานของใบก่อนจึงจะตรวจได้)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";
import { fromMainMerge } from "./trips-main-merge.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ข้อขอบเขต → ข้อมูล (ledger/TRIPS-PROCESS-LEAN.md §2 · ledger/wo-notes/trips-scope-cleanup.md)
import { fromT18Lane, t18ControlOk } from "./trips-lane-t18.mjs"; // ORACLE-EDIT (T1.8a รอบ 6 · รวมเลน): ไฟล์ของใบ T1.8 บนเลน (ในงบของ T1.8) + ไฟล์ข้อสอบ ORACLE-EDIT ของใบ T1.8 ไม่ใช่ของใบนี้
import { fromW14b2Lane } from "./trips-lane-w14b2.mjs"; import { fromW15Lane } from "./trips-lane-w15.mjs"; /* ORACLE-EDIT W1.5a รอบ 0 (ผู้เขียนข้อสอบ · คู่ fromW14b2Lane): ไฟล์ของใบ W1.5a บนเลน l2 ในงบ §2.1 */ // ORACLE-EDIT W1.4b2 รอบ 6 (ถดถอยเลน · ผู้เขียนข้อสอบ): ไฟล์ของใบ W1.4b2 บนเลน (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ §2 ของ W1.4b2 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromT16a2Lane } from "./trips-lane-t16a2.mjs"; // ORACLE-EDIT T1.6a2 (ผู้เขียนข้อสอบ · มติ a2-1 A5): ไฟล์ของใบ T1.6a2 บนเลน (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ [a2] ของ T1.6 §1 + A5 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromT16bLane } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b1 รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 2 ข.4): ไฟล์ของใบ T1.6b1 บนเลน (ในงบ §8.1 + มติรอบ 3–4 · ไฟล์ข้อสอบของใบ) ไม่ใช่ของใบนี้ — ตัวควบคุมในตัวช่วย
import { fromT19Lane } from "./trips-lane-t19.mjs"; // ORACLE-EDIT T1.9a รอบ 1 (ถดถอยเลน · ผู้เขียนข้อสอบ): ไฟล์ของใบ T1.9a บนเลน l3 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ §2 ของ T1.9 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromA14Lane } from "./trips-lane-a14.mjs"; // ORACLE-EDIT A1.4a1 รอบ 1 (ผู้เขียนข้อสอบ · มติ §11): ไฟล์ของใบ A1.4a1 บนเลน l4 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในตาราง/งบ §5.2 ของ A1.4 เท่านั้น (ตัวควบคุมในตัวช่วย)

const LABEL = "qc-trips-w1.4b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db) ═══════════════
let sqlLog: string[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }], transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((s) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(s));

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown): number => Number(v);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `w14bqc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const SLUG = "trips-w14b-";
const EMAIL_PREFIX = "trips-w14b-";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const addMs = (d: Date | string, ms: number) => new Date(new Date(d).getTime() + ms);
const isoOf = (v: unknown): string => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : String(v));
const halfUp = (a: number, b: number, c: number): number => { const n = BigInt(a) * BigInt(b), d = BigInt(c); return Number((BigInt(2) * n + d) / (BigInt(2) * d)); };
const vatIn = (x: number) => halfUp(x, 700, 10_700);
const INT4 = 2_147_483_647;
const RC_ROUNDS = 4;

// ═══════════════ สเปก (ใบ §1 · §5.7) ═══════════════
const MOD = "src/lib/modules/trips/";
const F_CORE = MOD + "late-payment-core.ts", F_SVC = MOD + "late-payment.ts", F_ACT = MOD + "late-payment-actions.ts";
const NEW_FILES: [string, number][] = [[F_CORE, 130], [F_SVC, 430], [F_ACT, 50]];
/** ไฟล์เดิมที่แก้ได้ (§1): [ไฟล์, ลบสูงสุด, เพิ่มสูงสุด] */
const LIMITED: [string, number, number][] = [
  [MOD + "money.ts", 12, 72] /* ORACLE-EDIT R5-1 (เดิม +64) */, [MOD + "money-core.ts", 2, 34], [MOD + "refund.ts", 10, 100] /* ORACLE-EDIT R5-1 (เดิม +84) */, [MOD + "cancel-departure.ts", 2, 6], [MOD + "booking.ts", 2, 8], [MOD + "state.ts", 0, 1],
  [MOD + "costs.ts", 1, 4], [MOD + "report-core.ts", 2, 4], [MOD + "index.ts", 0, 8], ["src/lib/platform/trips-book.ts", 1, 6], ["src/lib/outbox-consumers.ts", 0, 2], ["src/lib/automation/labels.ts", 0, 1],
];
/** ไฟล์ของผู้เขียนข้อสอบ/ผู้คุม (ไม่นับเป็นการแตะของ builder): ข้อสอบนี้ · ร่างเดิม · ORACLE-EDIT ที่คาด (§14 ข้อ 2) */
const ORACLE_FILES = ["scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b.draft.txt", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-t1.7.mts"];
const LATE_REASONS = ["LATE_HISTORY", "OVERPAID", "NOT_SELLABLE", "DEPARTURE_CLOSED", "STARTED", "CUTOFF", "SOLD_OUT", "SHORT", "PROMO_UNAVAILABLE"];
const R = FX.PRODUCT_RACHA;
const ADULT = R.adultSatang, PARK = R.parkAdultSatang; // 350,000 · 60,000
const PAYABLE = 2 * (ADULT + PARK); // 820,000
const DEP1 = halfUp(2 * ADULT, 30, 100); // 210,000 (TRIP_ONLY)
const BAL = PAYABLE - DEP1; // 610,000 (pt 120,000)
const NOW0 = new Date("2027-03-01T03:00:00.000Z");
const NOWX = addMs(NOW0, 20 * MIN);
const NOWL = new Date("2027-03-01T07:00:00.000Z");
const BAL_DUE_PREFIX = "2027-03-31T16:59"; // 23:59 เวลาร้าน 20 วันก่อน 2027-04-20
/** ตารางคิดมือ §5.7: [ยอด, pt, VAT] */
const T = {
  r210: [210_000, 0, 13_738], r610: [610_000, 120_000, 32_056], r290: [290_000, 57_049, 15_240], r100: [100_000, 0, 6_542], r900: [900_000, 120_000, 51_028], r50b: [50_000, 9_836, 2_628],
  r410q: [410_000, 60_000, 22_897], r189: [189_000, 0, 12_364], r700b: [700_000, 120_000, 37_944],
} as const;
const SOLD_ST = ["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const q = async <TT extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<TT>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table)) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const needTable = async (t: string) => { if ((await cols(t)).length === 0) throw new AssertFail(`ยังไม่มีตาราง ${t}`); };
const checkLits = async (table: string, col: string): Promise<string[]> => {
  const rows = await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1`, [table]);
  for (const r of rows) if (r.def.includes(`"${col}"`) || new RegExp(`\\b${col}\\b`).test(r.def)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1] ?? ""); if (l.length) return l; }
  return [];
};
async function insertRow(table: string, vals: Rec): Promise<string> {
  await needTable(table);
  const v: Rec = { ...vals };
  const names = new Set((await cols(table)).map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of await cols(table)) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { const l = await checkLits(table, c.column_name); v[c.column_name] = l[0] ?? `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}"
      : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
async function tablesWithTenant(): Promise<string[]> {
  const rows = await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`);
  return rows.map((r) => r.t).filter((t) => t !== "Tenant");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = await tablesWithTenant();
  for (let pass = 0; pass < 16 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* ไม่มีคอลัมน์ */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];
const usedClientKeys: string[] = [];
const COOKIE: Record<string, string> = {}; // คุกกี้ session ต่อผู้ใช้ของตัวเรียก action

// ═══════════════ main ═══════════════
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const TR = TRI.mod;
  const SETI = await tryImport("@/lib/core/settings");
  const LEVELS = await tryImport("@/lib/staff/levels");
  const STATE = await tryImport("@/lib/modules/trips/state");
  const MC = await tryImport("@/lib/modules/trips/money-core");
  const LSV = await tryImport("@/lib/modules/trips/late-payment");
  const LCO = await tryImport("@/lib/modules/trips/late-payment-core");
  const LAC = await tryImport("@/lib/modules/trips/late-payment-actions");
  const MACT = await tryImport("@/lib/modules/trips/money-actions");
  const BSI = await tryImport("@/lib/platform/trips-book");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const needTrips = (): Rec => { if (!TR) throw new AssertFail(`ยังไม่มีโมดูล trips (${TRI.err.slice(0, 120)})`); return TR; };
  const fn = (name: string): AnyFn => { const f = needTrips()[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name}`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = fn(name); try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const callF = async (f: unknown, what: string, ...a: unknown[]): Promise<Rec> => { ok(typeof f === "function", `ไม่มี ${what}`); try { return asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? asRec(r.vm) ?? r; };
  const tags = (r: Rec): string[] => [String(r.code ?? ""), String(asRec(r.details)?.reason ?? ""), String(r.reason ?? "")];
  const codeR = (r: Rec, code: string, what: string, reason?: string) => {
    const t = tags(r);
    ok(r.ok === false && (reason ? t[0] === code && (t[1] === reason || t[2] === reason) : t.includes(code)), `${what}: ต้อง ${code}${reason ? ` ${reason}` : ""} ได้ ${fmt(r)}`);
  };
  const replayedOf = (r: Rec) => r.replayed === true || asRec(r.value)?.replayed === true;
  const S = (name: string): AnyFn => { const f = SETI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${name} (${SETI.err.slice(0, 80)})`); return f as AnyFn; };
  /** บริการของใบ (late-payment.ts) — ยังไม่มี ⇒ แดง "ยังไม่มี …" */
  const lateFn = (name: string): AnyFn => {
    const f = LSV.mod?.[name] ?? TR?.[name];
    if (typeof f !== "function") throw new AssertFail(`ยังไม่มี ${name} (late-payment.ts · ${LSV.err.slice(0, 90) || "ไม่ส่งออก"})`);
    return f as AnyFn;
  };
  const coreFn = (name: string): AnyFn => { const f = LCO.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`ยังไม่มี ${name} ใน late-payment-core.ts (${LCO.err.slice(0, 90) || "ไม่ส่งออก"})`); return f as AnyFn; };
  const mcFn = (name: string): AnyFn => { const f = MC.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`money-core ยังไม่มี ${name}`); return f as AnyFn; };

  // ═══════════════ PC-0 ตัวคิดมือ ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-0", "[pure] ตารางคิดมือ §5.7 สอดคล้องกันเอง: payable 820,000 = 210,000 + 610,000 · VAT ต่อใบ round(vatable×7/107) · L3 pt 57,049 · L6′ pt 9,836 · r2 260,000/250,164/9,836/16,366 · OV-4 r2 910,000/790,000/120,000/51,682 · L7 งวดเดียว pt 60,000", () => {
    eq([PAYABLE, DEP1, BAL], [820_000, 210_000, 610_000], "ยอด");
    const chk = ([a, pt, v]: readonly number[]) => vatIn(a - pt) === v;
    const bad = Object.entries(T).filter(([, x]) => !chk(x)).map(([k]) => k); ok(bad.length === 0, `VAT ไม่ตรง ${bad.join(",")}`);
    eq([halfUp(120_000, 290_000, 610_000), halfUp(120_000, 50_000, 610_000), halfUp(120_000, 410_000, 820_000)], [57_049, 9_836, 60_000], "pt สัดส่วน");
    eq([210_000 + 50_000, 260_000 - 9_836, 13_738 + 2_628], [260_000, 250_164, 16_366], "r2 (L6′)");
    eq([210_000 + 700_000, 910_000 - 120_000, 13_738 + 37_944], [910_000, 790_000, 51_682], "r2 (OV-4)");
  });

  // ═══════════════ ตั้งร้านชั่วคราว ═══════════════
  const tA = rid("tA"), tB = rid("tB"), tC = rid("tC");
  const uA = rid("uA"), uR = rid("uR"), uA2 = rid("uA2"), uB = rid("uB"), uC = rid("uC");
  const UNIT_SLUG: Record<string, string> = { [uA]: `${SLUG}a-${STAMP}`, [uR]: `${SLUG}r-${STAMP}`, [uA2]: `${SLUG}a2-${STAMP}`, [uB]: `${SLUG}b-${STAMP}`, [uC]: `${SLUG}c-${STAMP}` };
  const SHOP_A = `${SLUG}${STAMP}-a`;
  const tenantOfUnit = (u: string) => (u === uB ? tB : u === uC ? tC : tA);
  const ownerOfUnit = (u: string) => (u === uB ? "ob" : u === uC ? "oc" : "oa");
  let setupErr = "", settingsErr = "";
  const U: Record<string, { userId: string; tenantId: string; membershipId: string }> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  const DEP: Record<string, string> = {};
  type Bk = { key: string; id: string; code: string; dep: string; unit: string; tenant: string; token: string; phone: string; name: string };
  const BK: Record<string, Bk> = {};
  const PROMO: Record<string, string> = {};
  let seq = 0, bkN = 0;
  const tc = (tag: string): Rec => { const a = U[tag]; if (!a) throw new AssertFail(`ไม่มีผู้ใช้ชั่วคราว ${tag} (${setupErr || "ยังไม่ตั้ง"})`); return { tenantId: a.tenantId, actorUserId: a.userId }; };
  const staff = (o: { unit?: string; now?: Date; who?: string } = {}): Rec => {
    const unit = o.unit ?? uA;
    return { tenantId: tenantOfUnit(unit), unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: String(U[o.who ?? ownerOfUnit(unit)]?.userId ?? "x") }, now: o.now ?? NOWL, locale: "th" };
  };
  const mkUser = async (tag: string, tenantId: string, role: string, unitAccess: string[], perms: Rec) => {
    const id = rid(`u${tag}`), mb = rid(`mb${tag}`);
    await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
    await insertRow("Membership", { id: mb, userId: id, tenantId, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = { userId: id, tenantId, membershipId: mb };
  };
  const mkProd = async (key: string, unitId: string, o: { status?: string } = {}) => {
    const tenantId = tenantOfUnit(unitId); const id = rid(`p${key}`), opt = rid(`o${key}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `w14bqc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: o.status ?? "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key}`, en: `Test ${key}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: R.parkChildSatang }), active: true, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", ADULT], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt, unit: unitId, tenant: tenantId, pt };
  };
  const mkDep = async (key: string, o: { prod?: string; date?: string; cap?: number; hm?: string } = {}): Promise<string> => {
    const p = PRD[o.prod ?? "PR"]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${o.prod ?? "PR"}`);
    const date = o.date ?? "2027-04-20";
    const startsAt = new Date(BKK(date, o.hm ?? "08:00").getTime() + (seq++ % 500) * MIN); const id = rid(`d${key}`);
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.cap ?? 10, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[key] = id; return id;
  };
  const lineOf = (dep: string, prod: string, a: number, promo?: string): Rec => {
    const p = PRD[prod] as Prod;
    return { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: a }], extras: [], ...(promo ? { promoCode: promo } : {}) };
  };
  /** จองผ่านบริการจริง (STAFF bookTripsNow) — PAY_NOW ⇒ HOLD (hold PAYMENT) · PAY_LATER ⇒ CONFIRMED */
  const mkBk = async (key: string, depKey: string, o: { prod?: string; a?: number; pay?: "PAY_LATER" | "PAY_NOW"; promo?: string; now?: Date; phone?: string; name?: string; partyId?: string } = {}): Promise<Bk> => {
    const prod = o.prod ?? "PR"; const p = PRD[prod]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${prod}`);
    const dep = DEP[depKey]; if (!dep) throw new AssertFail(`ไม่มีรอบ ${depKey}`);
    const ctx = staff({ unit: p.unit, now: o.now ?? NOW0 }); const lines = [lineOf(dep, prod, o.a ?? 2, o.promo)];
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), `quoteTrips ${key}`);
    bkN++; const phone = o.phone ?? `08${String(20_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}`; const name = o.name ?? `ลูกค้าทดสอบ ${key} ${STAMP}`;
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: o.partyId ? { name, partyId: o.partyId, phone } : { name, phone }, pay: { method: o.pay ?? "PAY_NOW" } }, {});
    ok(r.ok === true, `bookTripsNow ${key}: ${fmt(r)}`); const ref = asArr(r.value)[0] ?? {};
    const row = (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [String(ref.bookingId)]))[0] ?? {};
    const b: Bk = { key, id: String(ref.bookingId), code: String(row.code ?? ref.code), dep, unit: p.unit, tenant: p.tenant, token: String(ref.publicToken ?? ""), phone, name };
    BK[key] = b; return b;
  };
  const bk = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const dues = async (bid: string) => q<Rec>(`SELECT * FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [bid]);
  const evs = async (bid: string, kind?: string) => q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "bookingId" = $1 ${kind ? `AND kind = '${kind}'` : ""} ORDER BY "createdAt", id`, [bid]);
  const reqs = async (bid: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const reqRow = async (id: unknown): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE id = $1`, [String(id)]))[0] ?? {};
  const depRow = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const holdsOf = async (bid: string) => q<Rec>(`SELECT * FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const outboxOf = async (tenantId: string, type?: string) => q<Rec>(`SELECT type, payload, "idempotencyKey" FROM "OutboxEvent" WHERE "tenantId" = $1 ${type ? "AND type = $2" : ""} ORDER BY "createdAt", id`, type ? [tenantId, type] : [tenantId]).catch(() => [] as Rec[]);
  const auditsOf = async (tenantId: string, action: string, targetId?: string) => q<Rec>(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 ${targetId ? `AND "targetId" = $3` : ""} ORDER BY "createdAt", id`, targetId ? [tenantId, action, targetId] : [tenantId, action]);
  const lateRcv = async (bid: string) => (await evs(bid, "RECEIVED")).filter((e) => String(e.idempotencyKey ?? "").startsWith("rcv:late:"));
  const sig = (e: Rec | undefined) => [num(e?.amountSatang), num(e?.passThroughSatang), num(e?.vatSatang)];
  const lateReqs = async (bid: string) => (await reqs(bid)).filter((r) => asRec(r.computed)?.path === "LATE_PAYMENT");
  const reqSig = (r: Rec | undefined) => { const c = asRec(r?.computed) ?? {}; return [String(r?.status), num(r?.amountSatang), num(c.refundNonPtSatang), num(c.refundPassThroughSatang), num(c.refundVatSatang)]; };
  /** จำนวนแถวที่การรับเงินอาจเขียน (ข้อ "ไม่มีการเขียน") */
  const writeCount = async (b: Bk) => {
    const n = async (sql: string, p: unknown[]) => num((await q<{ n: number }>(sql, p))[0]?.n);
    return [
      await n(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [b.id]), await n(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "bookingId" = $1`, [b.id]),
      await n(`SELECT count(*)::int AS n FROM "TripHold" WHERE "bookingId" = $1`, [b.id]), await n(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "targetId" = $1`, [b.id]),
      num((await bk(b.id)).version), String((await bk(b.id)).status),
    ];
  };
  const setV = async (tenantId: string, who: string, changes: Rec[]) => {
    const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who]?.userId }, { tenantId }, changes, { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings: ${fmt(r)}`);
  };
  const unitSet = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const baseSettings = (u: string, grace: number): Rec[] => [
    unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"), unitSet(u, "trips.pay.balanceDueDaysBefore", 20),
    unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", grace), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", 100_000_000), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }),
    unitSet(u, "trips.public.bookingEnabled", true), unitSet(u, "trips.public.shopContact", { phone: "076-000-415", line: "@w14bqc", address: "415 ถนนทดสอบ ภูเก็ต" }),
  ];
  const USE_PERMS = (): Rec => asRec((LEVELS.mod?.permissionsForLevel as AnyFn | undefined)?.("trips", "USE", {})) ?? {};
  const VIEW_PERMS = (): Rec => asRec((LEVELS.mod?.permissionsForLevel as AnyFn | undefined)?.("trips", "VIEW", {})) ?? {};
  try {
    for (const t of ["TripProduct", "TripPaxType", "TripExtra", "TripDeparture", "TripPrice", "TripPriceRule", "TripBooking", "TripBookingItem", "TripPaymentDue", "TripMoneyEvent", "TripRefundRequest", "TripHold", "TripPassThroughEvidence", "TripPromoRedemption", "PaymentSlip"]) await needTable(t);
    for (const [id, tag] of [[tA, "a"], [tB, "b"], [tC, "c"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ W1.4b ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const u of [uA, uR, uA2, uB, uC]) await insertRow("BusinessUnit", { id: u, tenantId: tenantOfUnit(u), type: "TRIPS", name: `หน่วย ${UNIT_SLUG[u]}`, slug: UNIT_SLUG[u], settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser("oa", tA, "OWNER", ["*"], {}); await mkUser("ob", tB, "OWNER", ["*"], {}); await mkUser("oc", tC, "OWNER", ["*"], {});
    // สิทธิ์ §9: รับเงินหลังหมดเวลา = trips.payment.record ∧ trips.booking.create · trips.payment.record เป็นคีย์อ่อนไหว (levels.ts SENSITIVE_PARTS ".payment.record") ⇒ ระดับ "ใช้งาน" ไม่แจก — ผู้ใช้ "use" = ระดับใช้งาน + payment.record รายคีย์ (คำถามถึงผู้คุม Q-O1)
    const use = USE_PERMS(), view = VIEW_PERMS();
    await mkUser("use", tA, "STAFF", [uA, uR], { ...use, "trips.payment.record": true });
    await mkUser("lvl", tA, "STAFF", [uA, uR], { ...use }); // ระดับใช้งานล้วน (ไม่มี payment.record)
    await mkUser("view", tA, "STAFF", [uA, uR], { ...view });
    await mkUser("pay", tA, "STAFF", [uA, uR], { "trips.booking.view": true, "trips.payment.record": true }); // มีแต่รับเงิน (ไม่มี booking.create)
    await mkUser("appr", tA, "STAFF", [uA, uR], { ...use, "trips.payment.record": true, "trips.refund.approve": true, "trips.refund.execute": true });
    await mkUser("mgx", tA, "MANAGER", [uA2], {});
    for (const [k, u] of [["PR", uA], ["PX", uA], ["PO", uA], ["PD", uA], ["PRR", uR], ["PB", uB], ["PC", uC], ["PA2", uA2]] as const) await mkProd(k, u);
    for (let i = 0; i < RC_ROUNDS; i++) await mkProd(`RCA${i}`, uA); // RC-8 (archive ต่อรอบ)
    for (const [k, maxUses] of [["P1", 1], ["P2", 2], ["P3", 5], ["P4", 5], ["P5", 5], ["P6", 50], ["P7", 50]] as const) {
      PROMO[k] = `W14B${k}${hex(2)}`.toUpperCase();
      await insertRow("TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: null, kind: "PROMO_CODE", code: PROMO[k], params: JSON.stringify({ kind: "PROMO_CODE", code: PROMO[k], discountBp: 1_000, maxUses }), priority: 0, active: true, usedCount: 0, updatedAt: new Date() });
    }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  try {
    if (!setupErr) {
      await setV(tA, "oa", [...baseSettings(uA, 0), ...baseSettings(uR, 0), unitSet(uA2, "trips.tax.vatRegistered", VATREG)]);
      await setV(tB, "ob", baseSettings(uB, 0));
      await setV(tC, "oc", baseSettings(uC, 24)); // tC: X11 = 24 (บล็อก GR) · ค่าอื่นเหมือน uA
    }
  } catch (e) { settingsErr = errMsg(e); console.log(`  ⚠️ ตั้งค่าตั้งไม่สำเร็จ: ${settingsErr}`); }
  const needSetup = () => { needTrips(); ok(!setupErr, `ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); ok(!settingsErr, `ตั้งค่าตั้งไม่สำเร็จ: ${settingsErr}`); };

  // ═══════════════ ฟิกซ์เจอร์ (ผ่านเส้นจริง · ล้มรายตัวแล้วจดเหตุ) ═══════════════
  const BKERR: Record<string, string> = {};
  const tryFx = async (tag: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { BKERR[tag] = e instanceof AssertFail ? e.message : errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ ${tag}: ${BKERR[tag]}`); } };
  /** การจองที่จะหมดเวลา: รอบของตัวเอง (หรือรอบที่ให้) + HOLD ณ NOW0 */
  const exp = (key: string, o: { dep?: string; date?: string; cap?: number; prod?: string; promo?: string; now?: Date; hm?: string; phone?: string; name?: string; partyId?: () => Promise<string> } = {}) => tryFx(key, async () => {
    const dk = o.dep ?? `d_${key}`; if (!DEP[dk]) await mkDep(dk, { prod: o.prod, date: o.date, cap: o.cap, hm: o.hm });
    await mkBk(key, dk, { prod: o.prod, promo: o.promo, now: o.now, phone: o.phone, name: o.name, partyId: o.partyId ? await o.partyId() : undefined });
  });
  /** เติมที่นั่งด้วยการจองจริงที่จ่ายครบ (CONFIRMED → PAID · ไม่มีงวดค้างให้งาน runPaymentDue แตะ) */
  const fill = async (tag: string, depKey: string, a: number, o: { prod?: string; now?: Date; phone?: string; name?: string; payFull?: boolean } = {}) => {
    const b = await mkBk(tag, depKey, { prod: o.prod, a, pay: "PAY_LATER", now: o.now ?? addMs(NOWX, MIN), phone: o.phone, name: o.name });
    if (o.payFull !== false) {
      const pay = num(asRec(asRec((await bk(b.id)).policySnapshot)?.totals)?.payableSatang);
      V(await call("recordTripPayment", staff({ unit: b.unit, now: o.now ?? addMs(NOWX, 2 * MIN) }), { bookingId: b.id, amountSatang: pay, tender: "TRANSFER", reference: `FILL${hex(4)}`, idempotencyKey: `f${hex(6)}` }), `จ่ายครบ ${tag}`);
    }
    return b;
  };
  const SUM: Record<string, Rec> = {};
  let fixErr = "";
  if (!setupErr && !settingsErr) {
    try {
      // tA/uA — การจองที่จะหมดเวลา (รอบของตัวเอง ความจุ 10 วันที่ 2027-04-20 เว้นระบุ)
      for (const k of ["L1", "L1i", "L2", "L3", "L4", "L5", "LCTL", "RV5", "RV6", "RV7", "PU3", "PMa", "PA2", "BP5", "ID4", "ID5", "SS", "FUL", "ST", "CU", "CU2", "PGc", "X2"]) await exp(k);
      for (const k of ["F6", "E1", "OV3", "OV4", "PMb", "PA1", "BP1", "SIB"]) await exp(k, { cap: 2 }); // รอบที่จะเต็มหลังหมดเวลา
      await exp("Q7", { date: "2027-03-10" }); // งวดเดียว
      await exp("NS", { prod: "PX" }); await exp("NO", { prod: "PO" });
      await exp("DC"); await exp("DC2"); // ร้านยกเลิกรอบหลังหมดเวลา (DC) · ฟื้นแล้วร้านยกเลิก (DC2)
      await exp("P9", { promo: PROMO.P1 }); await exp("P9b", { promo: PROMO.P2 }); await exp("P9c", { promo: PROMO.P3 }); await exp("PR3", { promo: PROMO.P4 }); await exp("PR5", { promo: PROMO.P5 });
      // รอบ 2 (มติ R3): R3-7 ร้านเลือก Party + โค้ด · R3-3 cutoffAt เลยแล้ว · R3-10 สลิป/เลขอ้างอิงใช้ซ้ำ
      await exp("PRP", { promo: PROMO.P7, partyId: async () => String((await bk((BK.L1 as Bk).id)).bookerPartyId ?? "") });
      for (const k of ["CA", "RT", "RT2", "X4a", "X4b"]) await exp(k);
      await exp("RF9", { cap: 2 }); for (let i = 0; i < RC_ROUNDS; i++) { await exp(`RC9_${i}`, { cap: 2 }); await exp(`RC10_${i}`); } // รอบ 3 (มติ R4)
      for (let i = 0; i < RC_ROUNDS; i++) { await exp(`PR4_${i}`, { promo: PROMO.P6 }); await exp(`RC1_${i}`); await exp(`RC2_${i}`, { cap: 2 }); await exp(`RC4_${i}`); await exp(`RC6_${i}`); await exp(`RC7_${i}`); await exp(`RC8_${i}`, { prod: `RCA${i}` }); }
      for (const k of ["BA", "BB"]) await exp(k);
      await exp("XB", { prod: "PB" }); await exp("XA2", { prod: "PA2" });
      // tA/uR — รายงาน
      await mkDep("dRP", { prod: "PRR" }); for (const k of ["RPa", "RPb", "RPc"]) await exp(k, { dep: "dRP", prod: "PRR" });
      // tC — pdpa (PU) · งาน (JB-1) · X11 24 (GR)
      await exp("PU1", { prod: "PC" }); await exp("PU2", { prod: "PC" });
      for (let i = 0; i < RC_ROUNDS; i++) await exp(`RC5_${i}`, { prod: "PC" });
      await exp("LG1", { prod: "PC", hm: "10:00", now: BKK("2027-03-30", "10:00") }); await exp("LG2", { prod: "PC", hm: "10:00", now: BKK("2027-03-30", "23:00") });
      // ตัวกวาดจริง (หมดเวลา) — สามเวลา
      for (const at of [NOWX, BKK("2027-03-30", "10:20"), BKK("2027-03-30", "23:20")]) {
        const ex = await call("runExpireHolds", at, { tenantIds: [tA, tB, tC] }); ok(ex.ok !== "THROW", `runExpireHolds ${isoOf(at)}: ${fmt(ex)}`);
      }
      // หลังหมดเวลา: เต็ม (การจองจริงจ่ายครบ)
      for (const k of ["F6", "E1", "OV3", "OV4", "PMb", "PA1", "BP1", "RF9", ...Array.from({ length: RC_ROUNDS }, (_, i) => `RC9_${i}`)]) await tryFx(k, () => fill(`fill_${k}`, `d_${k}`, 2));
      for (let i = 0; i < RC_ROUNDS; i++) await tryFx(`RC2_${i}`, () => fill(`fill_RC2_${i}`, `d_RC2_${i}`, 1)); // เหลือ 1 ที่ (ต้องการ 2 ⇒ แข่งกันที่ที่นั่งสุดท้าย — ปรับขึ้นในข้อ)
      for (let i = 0; i < RC_ROUNDS; i++) await tryFx(`RC6_${i}`, () => fill(`fill_RC6_${i}`, `d_RC6_${i}`, 1)); // รอบมีคน (ยกเลิกรอบมีคนต้องมีการจองที่ยังมีชีวิต)
      // พี่น้อง (§10): ผู้จองเดียวกัน (เบอร์/ชื่อเดิม) จองรอบเดียวกันหลังหมดเวลา แล้วเต็ม
      await tryFx("SIB", async () => { const s = BK.SIB as Bk; await fill("sib_SIB", "d_SIB", 2, { phone: s.phone, name: s.name }); const a = await bk(s.id), b2 = await bk((BK.sib_SIB as Bk).id); if (a.bookerPartyId !== b2.bookerPartyId) await pool.query(`UPDATE "TripBooking" SET "bookerPartyId" = $2 WHERE id = $1`, [b2.id, a.bookerPartyId]); /* แถวตรงถ้าเบอร์เดิมไม่รวม Party */ });
      // รอบที่ร้านยกเลิก (T1.6a1 จริง) — มีการจองขายแล้วจ่ายมัดจำปกติ (ตัวควบคุม PC-4)
      await tryFx("DC", async () => {
        const cx = await mkBk("cX", "d_DC", { a: 2, pay: "PAY_LATER", now: addMs(NOWX, MIN) });
        V(await call("recordTripPayment", staff({ now: addMs(NOWX, 2 * MIN) }), { bookingId: cx.id, amountSatang: DEP1, tender: "TRANSFER", reference: `CX${hex(4)}`, idempotencyKey: `c${hex(6)}` }), "จ่ายมัดจำ cX");
        const d = await depRow(DEP.d_DC as string);
        V(await call("cancelDepartureWithBookings", tc("oa"), { unitId: uA, departureId: DEP.d_DC, expectedVersion: num(d.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: addMs(NOWL, -2 * HOUR) }), "ยกเลิกรอบ dC");
      });
      // แถวตรง: ออกแล้ว (ST) · ปิดรับหน้าร้าน (CU) · ปิดรับเฉพาะเว็บ (CU2 ตัวควบคุม) · สินค้า ARCHIVED (NS ผ่าน archiveProduct จริง) · ตัวเลือกปิด (NO) · หยุดขายหน้าร้าน (SS) · สถานะ FULL ทั้งที่ยังมีที่ (FUL) · สินค้า DRAFT (RV7)
      await tryFx("ST", () => pool.query(`UPDATE "TripDeparture" SET "startsAt" = $2, "endsAt" = $3 WHERE id = $1`, [DEP.d_ST, addMs(NOWL, -HOUR), addMs(NOWL, 7 * HOUR)]));
      await tryFx("CU", () => setV(tA, "oa", [{ key: "trips.sell.cutoff", scope: "DEPARTURE", scopeId: DEP.d_CU, value: { daysBefore: 60, atMin: 0 } }]));
      await tryFx("CU2", () => setV(tA, "oa", [{ key: "trips.sell.cutoff", scope: "DEPARTURE", scopeId: DEP.d_CU2, value: { daysBefore: 1, atMin: 1080, perChannel: { WEB: { daysBefore: 60, atMin: 0 } } } }]));
      await tryFx("NS", async () => V(await call("archiveProduct", tc("oa"), { unitId: uA, productId: PRD.PX?.id, confirm: true, reason: "เลิกขายทดสอบ" }), "archiveProduct PX"));
      await tryFx("NO", () => pool.query(`UPDATE "TripOption" SET active = false WHERE id = $1`, [PRD.PO?.opt]));
      await tryFx("SS", () => pool.query(`UPDATE "TripDeparture" SET "stopSell" = $2::jsonb WHERE id = $1`, [DEP.d_SS, JSON.stringify({ channels: ["COUNTER"], reason: "หยุดขายทดสอบ" })]));
      await tryFx("CA", () => pool.query(`UPDATE "TripDeparture" SET "cutoffAt" = $2 WHERE id = $1`, [DEP.d_CA, addMs(NOWL, -HOUR)])); // แถวตรง: คอลัมน์ cutoffAt เลยแล้ว (ค่าตั้งไม่ปิดรับ)
      await tryFx("FUL", () => pool.query(`UPDATE "TripDeparture" SET status = 'FULL' WHERE id = $1`, [DEP.d_FUL]));
      // แถวตรง: กรณีปฏิเสธ (RF-7) — เอเจนซี่ · USD · PENDING หมดเวลา (hold SHOP_CONFIRM) · CONFIRMED
      for (const k of ["AG", "USD"]) await exp(k, { now: addMs(NOWX, 5 * MIN) });
      await tryFx("CONF", async () => { await mkDep("d_CONF"); await mkBk("CONF", "d_CONF", { pay: "PAY_LATER", now: addMs(NOWX, 5 * MIN) }); }); // CONFIRMED จริง (PAY_LATER)
      await tryFx("AG", () => pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT', "agentAccountId" = $2, status = 'EXPIRED' WHERE id = $1`, [BK.AG?.id, `w14b-agent-${STAMP}`]));
      await tryFx("USD", () => pool.query(`UPDATE "TripBooking" SET currency = 'USD', status = 'EXPIRED' WHERE id = $1`, [BK.USD?.id]));
      for (const k of ["AG", "USD"]) await tryFx(k, async () => { await pool.query(`UPDATE "TripHold" SET status = 'RELEASED' WHERE "bookingId" = $1 AND status = 'ACTIVE'`, [BK[k]?.id]); await pool.query(`UPDATE "TripDeparture" SET held = 0 WHERE id = $1`, [BK[k]?.dep]); });
      await exp("PEN", { now: addMs(NOWL, -30 * MIN) });
      await tryFx("PEN", async () => { await pool.query(`UPDATE "TripBooking" SET status = 'PENDING' WHERE id = $1`, [BK.PEN?.id]); await pool.query(`UPDATE "TripHold" SET purpose = 'SHOP_CONFIRM' WHERE "bookingId" = $1`, [BK.PEN?.id]); });
      await tryFx("PEN", async () => { const ex = await call("runExpireHolds", addMs(NOWL, -MIN), { tenantIds: [tA] }); ok(ex.ok !== "THROW", fmt(ex)); }); // PENDING → EXPIRED จริง (hold SHOP_CONFIRM)
      // แถวตรง: PU2 = การจองหมดเวลาที่มีเงิน (ตัวควบคุม pdpa ไม่ลบ · ไม่พึ่งงานของใบ)
      await tryFx("PU2", async () => {
        await insertRow("TripMoneyEvent", { id: rid("tme"), tenantId: tC, unitId: uC, bookingId: BK.PU2?.id, kind: "RECEIVED", amountSatang: DEP1, vatSatang: 13_738, passThroughSatang: 0, dueId: null, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `rcv:qcrow:${hex(8)}:1`, createdAt: NOWL, updatedAt: NOWL });
        await pool.query(`UPDATE "TripBooking" SET "paidSatang" = $2 WHERE id = $1`, [BK.PU2?.id, DEP1]);
      });
      // สรุปเงินของรอบก่อนรับเงิน (RP-1 RP-3 เทียบส่วนต่าง)
      for (const k of ["F6", "E1"]) await tryFx(k, async () => { SUM[k] = V(await call("departureMoneySummary", tc("oa"), { unitId: uA, departureId: DEP[`d_${k}`] }, { now: NOWL }), `สรุปเงิน ${k}`); });
    } catch (e) { fixErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ล้ม: ${fixErr}`); }
  }
  const needFix = () => { needSetup(); ok(!fixErr, `ฟิกซ์เจอร์ล้ม: ${fixErr}`); };
  const B = (k: string): Bk => { needFix(); ok(!BKERR[k], `ฟิกซ์เจอร์ ${k} ไม่สำเร็จ: ${BKERR[k]}`); const b = BK[k]; ok(b, `ไม่มีการจองฟิกซ์เจอร์ ${k}`); return b as Bk; };
  const D = (k: string): string => { const d = DEP[k]; ok(d, `ไม่มีรอบ ${k}`); return d as string; };

  // ── ตัวเรียกบริการของใบ ──
  const lateIn = async (b: Bk, amount: unknown, o: { key?: string; ref?: string | null; tender?: string; confirmSibling?: boolean; version?: number; slipId?: string; unit?: string; extra?: Rec } = {}): Promise<Rec> => ({
    unitId: o.unit ?? b.unit, bookingId: b.id, expectedVersion: o.version ?? num((await bk(b.id)).version), amountSatang: amount, tender: o.tender ?? "TRANSFER",
    ...(o.ref === null ? {} : { reference: o.ref ?? `W14B ${hex(4)}` }), idempotencyKey: o.key ?? `lt${hex(8)}`, ...(o.confirmSibling ? { confirmSibling: true } : {}), ...(o.slipId ? { slipId: o.slipId } : {}), ...(o.extra ?? {}),
  });
  type LateOpt = Parameters<typeof lateIn>[2] & { who?: string; now?: Date; ctx?: Rec };
  const late = async (b: Bk, amount: unknown, o: LateOpt = {}): Promise<Rec> => callF(lateFn("acceptLatePayment"), "acceptLatePayment", o.ctx ?? tc(o.who ?? ownerOfUnit(b.unit)), await lateIn(b, amount, o), { now: o.now ?? NOWL });
  const lateOk = async (b: Bk, amount: number, o: LateOpt = {}): Promise<Rec> => V(await late(b, amount, o), `acceptLatePayment ${b.key}`);
  const quoteLate = async (b: Bk, o: { who?: string; now?: Date } = {}) => callF(lateFn("quoteLatePayment"), "quoteLatePayment", tc(o.who ?? ownerOfUnit(b.unit)), { unitId: b.unit, bookingId: b.id }, { now: o.now ?? NOWL });
  const outcome = (v: Rec) => [String(v.outcome), v.reason ?? null];
  const approve = async (reqId: unknown, b: Bk, o: { who?: string; now?: Date; delta?: number } = {}) =>
    call("decideTripRefund", staff({ unit: b.unit, now: o.now ?? addMs(NOWL, HOUR), who: o.who ?? "appr" }), { requestId: reqId, decision: "APPROVE", ...(o.delta !== undefined ? { manualDeltaSatang: o.delta, manualReason: "ปรับยอดทดสอบ" } : {}), idempotencyKey: `d${hex(6)}` });
  const execute = async (reqId: unknown, b: Bk, o: { who?: string; now?: Date; key?: string } = {}) =>
    call("executeTripRefund", staff({ unit: b.unit, now: o.now ?? addMs(NOWL, 2 * HOUR), who: o.who ?? "appr" }), { requestId: reqId, idempotencyKey: o.key ?? `x${hex(6)}` });
  const pay = async (b: Bk, amount: number, o: { now?: Date; ref?: string; key?: string } = {}) =>
    call("recordTripPayment", staff({ unit: b.unit, now: o.now ?? NOWL }), { bookingId: b.id, amountSatang: amount, tender: "TRANSFER", reference: o.ref ?? `QCREF${hex(4)}`, idempotencyKey: o.key ?? `p${hex(6)}` });
  const moneyInv = async (bid: string): Promise<string[]> => {
    const b = await bk(bid); const bad: string[] = []; const e = await evs(bid);
    const sum = (k: string) => e.filter((x) => x.kind === k).reduce((s, x) => s + num(x.amountSatang), 0);
    if (num(b.paidSatang) !== sum("RECEIVED")) bad.push(`paid ${b.paidSatang} ≠ ΣRECEIVED ${sum("RECEIVED")}`);
    if (num(b.refundedSatang) !== sum("REFUNDED")) bad.push(`refunded ${b.refundedSatang} ≠ ΣREFUNDED ${sum("REFUNDED")}`);
    return bad;
  };
  const seatInv = async (d: string): Promise<string | null> => {
    const c = await depRow(d);
    const s = num((await q<{ n: number }>(`SELECT COALESCE(sum(i.qty),0)::int AS n FROM "TripBookingItem" i JOIN "TripBooking" b ON b.id = i."bookingId" LEFT JOIN "TripPaxType" p ON p.id = i."paxTypeId"
      WHERE i."departureId" = $1 AND i.active AND i.kind IN ('SEAT','BERTH') AND COALESCE(p."countsCapacity", true) AND b.status = ANY($2::text[])`, [d, SOLD_ST]))[0]?.n);
    const h = num((await q<{ n: number }>(`SELECT COALESCE(sum("qtyPublic" + "qtyAllot"),0)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d]))[0]?.n);
    if (num(c.sold) !== s || num(c.held) !== h) return `sold ${c.sold}/${s} held ${c.held}/${h}`;
    if (num(c.sold) + num(c.held) + num(c.reserved) > num(c.capacity)) return `เกินความจุ ${c.sold}+${c.held}+${c.reserved} > ${c.capacity}`;
    return null;
  };
  const noDeadlock = (rs: Rec[]) => { for (const r of rs) ok(!/40P01|deadlock/i.test(fmt(r)) && !(r.code === "BUSY" && asRec(r.details)?.reason === "UNEXPECTED") && r.ok !== "THROW", `ผลแข่งกัน: ${fmt(r)}`); };
  const CH: Record<string, string> = {}; // สถานะของห่วงโซ่ข้อ (คำขอ · ใบรับ)
  const need = (k: string, why: string) => { const v = CH[k]; ok(v, `ต้องผ่าน ${why} ก่อน`); return v as string; };

  // ═══════════════ PC (ต่อ) ═══════════════
  await st("PC-1", "[service+db] ฟิกซ์เจอร์ผ่านเส้นจริง: L1 จอง HOLD (hold PAYMENT) → runExpireHolds(NOWX) ⇒ EXPIRED · hold EXPIRED · held ของรอบ 0 · งวด 2 แถว OPEN ค้าง (capacity.ts ไม่แตะงวด): 210,000 (vatable 210,000 · pt 0 · dueAt = เวลาจอง) + 610,000 (vatable 490,000 · pt 120,000 · dueAt 2027-03-31 23:59 เวลาร้าน) · Q7 งวดเดียว 820,000 · LG1/LG2 (tC · X11 24) EXPIRED", async () => {
    const b = B("L1"); const row = await bk(b.id); const hs = await holdsOf(b.id); const d = await dues(b.id);
    eq([row.status, num(row.paidSatang), hs.map((h) => `${h.purpose}/${h.status}`), num((await depRow(b.dep)).held)], ["EXPIRED", 0, ["PAYMENT/EXPIRED"], 0], "การจอง/hold/รอบ");
    eq(d.map((x) => [x.status, num(x.amountSatang), num(x.vatableSatang), num(x.passThroughSatang), num(x.paidSatang)]), [["OPEN", 210_000, 210_000, 0, 0], ["OPEN", 610_000, 490_000, 120_000, 0]], "งวด");
    eq([isoOf(d[0]?.dueAt), isoOf(d[1]?.dueAt).slice(0, 16)], [NOW0.toISOString(), BAL_DUE_PREFIX], "dueAt");
    eq((await dues(B("Q7").id)).map((x) => [x.status, num(x.amountSatang), num(x.passThroughSatang)]), [["OPEN", 820_000, 120_000]], "Q7 งวดเดียว");
    eq([(await bk(B("LG1").id)).status, (await bk(B("LG2").id)).status, (await bk(B("PEN").id)).status], ["EXPIRED", "EXPIRED", "EXPIRED"], "LG1 LG2 PEN");
    eq((await holdsOf(B("PEN").id)).map((h) => `${h.purpose}/${h.status}`), ["SHOP_CONFIRM/EXPIRED"], "PEN hold");
  });
  await st("PC-2", "[service] ของเดิม: recordTripPayment (STAFF) บนการจอง EXPIRED ⇒ STATE_CONFLICT BOOKING_EXPIRED (money.ts payableStatusGate) · ไม่มีแถวเงิน/งวดไม่เปลี่ยน", async () => {
    const b = B("LCTL"); const w0 = await writeCount(b);
    codeR(await pay(b, DEP1), "STATE_CONFLICT", "รับเงินทางเดิม", "BOOKING_EXPIRED"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
  });
  await st("PC-3", "[service] ของเดิมที่ใบต้องไม่เปลี่ยน (ใบ §6.2 · แยก receiveInTx): recordTripPayment 210,000 บน HOLD ที่ยังไม่หมดเวลา ⇒ PART_PAID · ใบรับ 210,000/0/13,738 ผูกงวด 1 คีย์ rcv:<40hex>:1 (ไม่ใช่ rcv:late:) · งวด 1 PAID งวด 2 OPEN · อีเวนต์ payment.received + booking.confirmed + booking.part_paid · audit trips.payment.record slices \"<due1>:210000:13738:0\" ไม่มี after.late", async () => {
    needFix(); await mkDep("d_PC3"); const b = await mkBk("PC3", "d_PC3", { now: addMs(NOWL, -10 * MIN) });
    const v = V(await pay(b, DEP1, { now: addMs(NOWL, -5 * MIN) }), "recordTripPayment"); const d = await dues(b.id); const e = await evs(b.id, "RECEIVED");
    eq([v.status, num(v.paidSatang), d.map((x) => x.status), e.map(sig), e[0]?.dueId === d[0]?.id, /^rcv:[0-9a-f]{40}:1$/.test(String(e[0]?.idempotencyKey))], ["PART_PAID", DEP1, ["PAID", "OPEN"], [[...T.r210]], true, true], "ผล");
    const ob = (await outboxOf(tA)).filter((x) => asRec(x.payload)?.bookingId === b.id && /^trips\.(payment\.|booking\.(confirmed|part_paid|paid)$)/.test(String(x.type))).map((x) => String(x.type)).sort(); // ไม่นับ booking.created / hold.* ของตอนจอง
    eq(ob, ["trips.booking.confirmed", "trips.booking.part_paid", "trips.payment.received"], "อีเวนต์");
    const au = (await auditsOf(tA, "trips.payment.record", b.id))[0]; const af = asRec(au?.after) ?? {};
    eq([af.slices, af.late ?? null], [`${d[0]?.id}:210000:13738:0`, null], "audit");
  });
  await st("PC-4", "[service] ของเดิม T1.6a1 (ตัวควบคุมกฎกลาง P6): รอบ dC ร้านยกเลิกแล้ว · cX จ่ายมัดจำด้วย recordTripPayment ก่อนยกเลิก ⇒ resolveCancelledBooking REFUND ⇒ คำขอ DEPARTURE_CANCEL APPROVED 210,000 (ไม่มีใบรับ rcv:late: ⇒ อนุมัติให้เองยังทำงาน · F1 ไม่เกี่ยว)", async () => {
    const b = B("cX");
    const r = V(await call("resolveCancelledBooking", tc("oa"), { unitId: uA, bookingId: b.id, expectedVersion: num((await bk(b.id)).version), choice: "REFUND", idempotencyKey: `rs${hex(6)}` }, { now: NOWL }), "resolve REFUND");
    const rq = await reqRow(r.refundRequestId); eq([rq.status, num(rq.amountSatang), asRec(rq.computed)?.path], ["APPROVED", DEP1, "DEPARTURE_CANCEL"], "คำขอ");
  });
  await st("PC-5", "ℹ️ scope: [code] ตัวช่วยขอบเขต: BASE = merge-base(HEAD, session/trips) มีจริง · session/trips มีไฟล์ T1.6a1 (cancel-departure.ts) · fromMainMerge negative (ไฟล์ของใบ ⇒ false)", () => scopeInfo("PC-5", () => {
    const base = git(["merge-base", "HEAD", "session/trips"]).trim(); ok(/^[0-9a-f]{40}$/.test(base), `ไม่มี merge-base (${base})`);
    ok(git(["cat-file", "-t", `session/trips:${MOD}cancel-departure.ts`]).trim() === "blob", "session/trips ไม่มี cancel-departure.ts (T1.6a1 ยังไม่รวม?)");
    eq([fromMainMerge(ROOT, F_SVC), fromMainMerge(ROOT, MOD + "refund.ts"), fromMainMerge(ROOT, "ledger/trips-briefs/W1.4b.md")], [false, false, false], "negative");
  }));
  await st("PC-6", "[service] ตัวควบคุมพฤติกรรมเดิมของ recordTripPayment (มติ R4-1 ต้องไม่เปลี่ยนเมื่อไม่มีสลิป/เลขซ้ำ): การจองปกติ CONFIRMED · จ่าย 100,000 เลข A ⇒ ok · จ่าย 100,000 เลข B ⇒ ok · paid 200,000 · ส่งคำขอแรกซ้ำคีย์เดิมเนื้อเดิม ⇒ replayed แถวเงินเดิม ไม่มีแถวใหม่", async () => {
    needFix(); await mkDep("d_PC6"); const b = await mkBk("PC6", "d_PC6", { pay: "PAY_LATER", now: NOW0 }); const K = `p${hex(8)}`, A = `PC6 A ${hex(3)}`;
    const v1 = V(await pay(b, 100_000, { ref: A, key: K }), "จ่ายครั้งแรก"); V(await pay(b, 100_000, { ref: `PC6 B ${hex(3)}` }), "จ่ายครั้งที่สอง");
    const n0 = (await evs(b.id, "RECEIVED")).length; const r = await pay(b, 100_000, { ref: A, key: K }); ok(r.ok === true && replayedOf(r), `ซ้ำ: ${fmt(r)}`);
    eq([num((await bk(b.id)).paidSatang), (await evs(b.id, "RECEIVED")).length, asArr((asRec(r.value) ?? r).events).map((e) => e.id), n0], [200_000, n0, asArr(v1.events).map((e) => e.id), 2], "ผล");
  });
  groupLine("PC");

  // ═══════════════ S ขอบเขต · โค้ด ═══════════════
  console.log("\n── S: ขอบเขต · โค้ด ──");
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim();
  const lit = (p: string) => `:(literal)${p}`;
  const sameAsSession = (f: string) => git(["diff", "--name-only", "session/trips", "--", lit(f)]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim() === "";
  const changedVsBase = (): string[] => [...new Set([...git(["diff", "--name-only", BASE]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard"]).split("\n")].filter(Boolean))]
    .filter((f) => !f.startsWith("scratchpad/") && !f.startsWith("ledger/") && !ORACLE_FILES.includes(f) && !oracleEditOnly(f) && !sameAsSession(f) && !fromMainMerge(ROOT, f) && !fromT18Lane(ROOT, f) && !fromW14b2Lane(ROOT, f) && !fromW15Lane(ROOT, f) && !fromT16a2Lane(ROOT, f) && !fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b1 รอบ 1 (ข.4) */ && !fromT19Lane(ROOT, f) && !fromA14Lane(ROOT, f)); // ORACLE-EDIT (T1.8a รอบ 6): ตัวอนุญาตของ T1.8 (ตัวควบคุม t18ControlOk ใน S-1)
  /** ORACLE-EDIT ถดถอยเลน (30 พ.ย.): ข้อสอบเดิม scripts/qc-trips-*.mts ที่ต่างจาก BASE เฉพาะบรรทัดติดป้าย W1.4b (ORACLE-EDIT ของผู้เขียนข้อสอบ) ไม่นับเป็นการแตะของ builder */
  function oracleEditOnly(f: string): boolean {
    if (!/^scripts\/qc-trips-[\w.]+\.mts$/.test(f)) return false;
    const d = git(["diff", "-U0", BASE, "--", f]).split("\n"); const add = d.filter((l) => l.startsWith("+") && !l.startsWith("+++")), del = d.filter((l) => l.startsWith("-") && !l.startsWith("---"));
    return oracleEditLinesOnly(add, del); // ORACLE-EDIT W1.4b2 รอบ 6: แยกเป็นตัวตัดสินบริสุทธิ์ (ตัวควบคุมใน S-3 ไม่ขึ้นกับว่าไฟล์นี้ต่างจาก BASE อย่างไร)
  }
  function oracleEditLinesOnly(add: string[], del: string[]): boolean { return add.length > 0 && add.every((l) => /W1\.?4b|w14b/i.test(l)) && del.length <= add.length; } // ORACLE-EDIT W1.4b2 รอบ 6
  // ORACLE-EDIT รอบ 3 (มติ R5-2 · ผู้สร้างชี้ · ผู้เขียนข้อสอบยืนยันแล้ว): เดิมหยิบ "{" ตัวแรกหลัง ")" ตัวแรก ⇒ ได้ชนิดผลคืน Promise<{…}> แทนเนื้อฟังก์ชัน
  //   ใหม่: จับคู่วงเล็บพารามิเตอร์ด้วยความลึก แล้วเนื้อฟังก์ชัน = "{" ตัวแรกที่ท้ายบรรทัด (หลังชนิดผลคืน) — ตัวควบคุมใน S-13
  const fnBody = (src: string, name: string): string => {
    const i = src.search(new RegExp(`(async\\s+)?function\\s+${name}\\b`)); if (i < 0) return "";
    const p0 = src.indexOf("(", i); if (p0 < 0) return ""; let pd = 0, pe = -1;
    for (let j = p0; j < src.length; j++) { const ch = src[j]; if (ch === "(") pd++; else if (ch === ")") { pd--; if (pd === 0) { pe = j; break; } } }
    if (pe < 0) return ""; const mm = /\{[ \t]*\r?\n/.exec(src.slice(pe)); const open = mm ? pe + mm.index : -1; if (open < 0) return "";
    let depth = 0; for (let j = open; j < src.length; j++) { const ch = src[j]; if (ch === "{") depth++; else if (ch === "}") { depth--; if (depth === 0) return src.slice(i, j + 1); } }
    return src.slice(i);
  };
  await st("S-1", `ℹ️ scope: [code] ขอบเขต §1 เทียบ BASE (merge-base กับ session/trips · ไม่นับไฟล์ที่ตรงกับ session/trips · ที่มาจาก main · scratchpad/ ledger/ · ไฟล์ข้อสอบ/ORACLE-EDIT ที่คาด): แตะเฉพาะไฟล์ใหม่ 3 ไฟล์ (≤ 130/430/50 บรรทัด) + ไฟล์เดิม 12 ไฟล์ตามงบ −/+`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี BASE"); ok(t18ControlOk(ROOT), "ตัวควบคุม: ตัวช่วย T1.8 ต้องปฏิเสธไฟล์นอกรายการ/เกินงบ"); // ORACLE-EDIT (T1.8a รอบ 6)
    const allowed = new Set([...NEW_FILES.map(([f]) => f), ...LIMITED.map(([f]) => f)]);
    const ch = changedVsBase(); const out = ch.filter((f) => !allowed.has(f)); ok(out.length === 0, `แตะนอกขอบเขต: ${out.slice(0, 8).join(", ")}`);
    const bad: string[] = [];
    for (const [f, maxL] of NEW_FILES) { const s = read(f); if (s && s.split("\n").length > maxL + 1) bad.push(`${f} ${s.split("\n").length} บรรทัด (≤ ${maxL})`); }
    for (const [f, maxD, maxA] of LIMITED) {
      if (!ch.includes(f)) continue; const line = git(["diff", "--numstat", BASE, "--", lit(f)]).trim(); if (!line) continue;
      const [a, d] = line.split("\t").map(Number); if ((d ?? 0) > maxD || (a ?? 0) > maxA) bad.push(`${f} +${a}/−${d} (ได้ +${maxA}/−${maxD})`);
    }
    ok(bad.length === 0, `เกินงบ: ${bad.join(" · ")}`);
  }));
  await st("S-2", "ℹ️ scope: [code] ไม่มี migration · ไม่มีคีย์ค่าตั้ง/คีย์สิทธิ์ใหม่: prisma/** · src/lib/core/** ตรงกับ BASE (หรือ session/trips/main)", () => scopeInfo("S-2", () => {
    const ch = changedVsBase().filter((f) => f.startsWith("prisma/") || f.startsWith("src/lib/core/")); ok(ch.length === 0, `แตะ: ${ch.slice(0, 6).join(", ")}`);
  }));
  await st("S-3", "ℹ️ scope: [code] ห้ามแตะ (§1): capacity*.ts jobs.ts pdpa.ts promo.ts pricing*.ts snapshot.ts products.ts trips-self*.ts · src/lib/staff/** src/lib/payment/** src/app/api/** src/app/book/**/actions.ts · src/components/** src/messages/** · proxy.ts next.config.* · ข้อสอบ/seed/fixture เดิม", () => scopeInfo("S-3", () => {
    const re = [/^src\/lib\/modules\/trips\/(capacity[\w-]*|jobs|pdpa|promo|pricing[\w-]*|snapshot|products)\.ts$/, /^src\/lib\/platform\/trips-self[\w-]*\.ts$/, /^src\/lib\/(staff|payment)\//, /^src\/app\/api\//, /^src\/app\/book\/.*actions\.ts$/,
      /^src\/components\//, /^src\/messages\//, /^src\/proxy\.ts$/, /^next\.config\./, /^scripts\/(qc-trips-[\w.]+\.mts|seed-trips[\w.-]*|trips-fixture\.mts|probe-trips[\w.-]*)$/];
    const hit = changedVsBase().filter((f) => re.some((x) => x.test(f))); ok(hit.length === 0, `แตะไฟล์ต้องห้าม: ${hit.slice(0, 6).join(", ")}`);
    eq([oracleEditLinesOnly(["+  const x = 1;"], []), oracleEditLinesOnly(["+ // ORACLE-EDIT W1.4b", "+ y"], []), oracleEditLinesOnly(["+ // W1.4b"], ["-a", "-b"]), oracleEditLinesOnly(["+ // ORACLE-EDIT W1.4b"], []), oracleEditOnly(MOD + "refund.ts"), oracleEditOnly("scripts/trips-fixture.mts")], [false, false, false, true, false, false], "ตัวควบคุม: ตัวยกเว้นข้อสอบเดิมไม่ยกเว้นไฟล์อื่น"); // ORACLE-EDIT W1.4b2 รอบ 6: เดิมตรวจ oracleEditOnly(ไฟล์ข้อสอบนี้) = false — หลังรวม T1.8a BASE = session/trips ไฟล์นี้ต่างแค่บรรทัด ORACLE-EDIT W1.4b2 (ติดป้าย) จึงเป็น true โดยชอบ ⇒ ตรวจตัวตัดสินด้วยบรรทัดสังเคราะห์แทน
  }));
  await st("S-4", "[code] การแก้ไฟล์เดิมอยู่ในรั้ว `// TRIPS W1.4b ▸ … ◂` (ทุกไฟล์เดิมที่แก้มีรั้วเปิด/ปิด · ทุกบรรทัดที่เพิ่มอยู่ในหรือติดรั้ว) · late-payment-core.ts import ค่าได้เฉพาะ ./money-core (import type ได้) · ไม่มี I/O (prisma/db/fetch) (แยก scope-cleanup: รั้วเทียบ diff BASE = ℹ️ scope: · กฎ core คงเป็นด่าน)", async () => {
    await scopeInfo("S-4", () => { const bad: string[] = []; const ch = changedVsBase();
    for (const [f] of LIMITED) {
      if (!ch.includes(f)) continue; const src = read(f);
      if (!/TRIPS W1\.4b\b/.test(src)) { bad.push(`${f} ไม่มีรั้ว TRIPS W1.4b`); continue; }
      // รั้ว = บรรทัดที่มีป้าย W1.4b (แบบบรรทัดเดียว ▸ … ◂) หรือช่วงจากบรรทัดเปิด "TRIPS W1.4b ▸" ถึงบรรทัดปิด "◂ TRIPS W1.4b" · ทุกก้อนที่เพิ่ม (hunk) ต้องมีป้ายหรืออยู่ในช่วงรั้ว
      const lines = src.split("\n"); const fenced = new Array(lines.length).fill(false) as boolean[]; let open = -1;
      lines.forEach((l, i) => { if (/W1\.4b/.test(l)) fenced[i] = true; if (/TRIPS W1\.4b\b[^\n]*▸/.test(l) && !/◂/.test(l)) open = i; if (open >= 0 && i > open && /◂/.test(l) && !/▸/.test(l)) { for (let j = open; j <= i; j++) fenced[j] = true; open = -1; } });
      const hunks = [...git(["diff", "-U0", BASE, "--", lit(f)]).matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => [Number(m[1]), m[2] === undefined ? 1 : Number(m[2])] as const).filter(([, n]) => n > 0);
      const loose = hunks.filter(([st0, n]) => !Array.from({ length: n }, (_, k) => fenced[st0 - 1 + k]).some(Boolean) && Array.from({ length: n }, (_, k) => lines[st0 - 1 + k] ?? "").some((l) => l.trim()));
      if (loose.length) bad.push(`${f} ก้อนนอกรั้ว ${loose.length} (บรรทัด ${loose.map(([x]) => x).slice(0, 4).join(",")})`);
    }
    ok(bad.length === 0, bad.join(" · ")); });
    const bad: string[] = [];
    const core = read(F_CORE); if (!core) bad.push("ยังไม่มี late-payment-core.ts");
    else {
      const imps = [...stripComments(core).matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']/gm)].filter((m) => !m[1]).map((m) => m[2]); const other = imps.filter((p) => p !== "./money-core"); if (other.length) bad.push(`core import ค่า ${other.join(",")}`);
      if (/prisma|\$queryRaw|fetch\(|tenantDb|@\/lib\/core\/db/.test(stripComments(core))) bad.push("core มี I/O");
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-5", "[code] state.ts: แถว from EXPIRED มีแถวเดียว = EXPIRED → HOLD actors [STAFF] (BOOKING_TRANSITIONS จริง) · canTransitionBooking(EXPIRED, HOLD, SYSTEM/PUBLIC) เท็จ · ผู้เรียก transitionBookingInTx ด้วย from \"EXPIRED\" มีเฉพาะ late-payment.ts", () => {
    const tr = asArr(STATE.mod?.BOOKING_TRANSITIONS).filter((t) => t.from === "EXPIRED"); eq(tr.map((t) => [t.to, t.actors]), [["HOLD", ["STAFF"]]], "แถว EXPIRED");
    const can = STATE.mod?.canTransitionBooking as AnyFn; eq([can("EXPIRED", "HOLD", "STAFF"), can("EXPIRED", "HOLD", "SYSTEM"), can("EXPIRED", "HOLD", "PUBLIC"), can("EXPIRED", "CANCELLED", "STAFF")], [true, false, false, false], "canTransition");
    const files = git(["ls-files", MOD]).split("\n").concat(git(["ls-files", "--others", "--exclude-standard", MOD]).split("\n")).filter((f) => f.endsWith(".ts") && f !== MOD + "state.ts");
    const callers = files.filter((f) => /from:\s*"EXPIRED"/.test(stripComments(read(f)))); eq(callers, [F_SVC], "ผู้เรียก from EXPIRED");
  });
  await st("S-6", "[code] money.ts: payTx เรียก receiveInTx และยังมี hook T1.6a1 (shopCancelled/withdrawForPaymentInTx) · receiveInTx ไม่มี hook · writeLateReceiptInTx เขียน dueId null · late-payment.ts ไม่เรียก payTx/recordTripPayment/runPaymentDue", () => {
    const m = stripComments(read(MOD + "money.ts")); const pt = fnBody(m, "payTx"), rv = fnBody(m, "receiveInTx"), wl = fnBody(m, "writeLateReceiptInTx"); const bad: string[] = [];
    if (!rv) bad.push("ยังไม่มี receiveInTx"); if (!wl) bad.push("ยังไม่มี writeLateReceiptInTx");
    if (!/receiveInTx\(/.test(pt)) bad.push("payTx ไม่เรียก receiveInTx"); if (!/withdrawForPaymentInTx|shopCancelled/.test(pt)) bad.push("hook หายจาก payTx");
    if (/withdrawForPaymentInTx|shopCancelled|departureCancelKindOf/.test(rv)) bad.push("hook อยู่ใน receiveInTx");
    const s = stripComments(read(F_SVC)); if (!s) bad.push("ยังไม่มี late-payment.ts"); else if (/\bpayTx\(|recordTripPayment\(|runPaymentDue\(/.test(s)) bad.push("late-payment.ts เรียก payTx/recordTripPayment");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-7", "[code] กฎกลาง P6 (Q-R1-1): ทุกการเขียน status APPROVED ของคำขอคืนใน src/lib/modules/trips (SET \"status\" = 'APPROVED' · ? \"APPROVED\" :) นอก decideTripRefund อยู่หลังการเรียก autoApproveAllowedInTx ในฟังก์ชันเดียวกัน · autoApproveAllowedInTx อ่าน lateReceiptOf และป้าย LATE_PAYMENT · refund.ts ไม่มีสำเนาเงื่อนไข \"rcv:late:\"", () => {
    const bad: string[] = [];
    const files = git(["ls-files", MOD]).split("\n").concat(git(["ls-files", "--others", "--exclude-standard", MOD]).split("\n")).filter((f) => f.endsWith(".ts"));
    // ORACLE-EDIT A1.4a2 รอบ 2 (มติ §18): กฎ P6 ใช้กับคำขอคืนเงิน (TripRefundRequest) เท่านั้น — SET ⇒ UPDATE ที่ใกล้สุดก่อนหน้าต้องเป็น "TripRefundRequest" ·
    //   ternary ⇒ ฟังก์ชันที่ครอบต้องอ้าง "TripRefundRequest"/tripRefundRequest · คำสั่งของ "AgentRequest" (โควตาเอเจนซี่ A1.4a2) ไม่ถูกจับ · ตัวควบคุมข้างล่าง
    const p6Hits = (s: string): string[] => {
      const out: string[] = []; const re = /SET\s+"status"\s*=\s*'APPROVED'|\?\s*["']APPROVED["']\s*:/g;
      for (let m = re.exec(s); m; m = re.exec(s)) {
        const pre = s.slice(0, m.index); const fns = [...pre.matchAll(/function\s+(\w+)/g)]; const last = fns[fns.length - 1]; const name = last?.[1] ?? "?";
        const body = s.slice(last?.index ?? 0, m.index);
        const nextFn = s.indexOf("function ", m.index); const fnText = s.slice(last?.index ?? 0, nextFn > 0 ? nextFn : s.length);
        const isRefund = m[0].startsWith("SET") ? [...pre.matchAll(/UPDATE\s+"(\w+)"/g)].pop()?.[1] === "TripRefundRequest" : /"TripRefundRequest"|\btripRefundRequest\b/.test(fnText);
        if (!isRefund || name === "decideTripRefund") continue;
        if (!/autoApproveAllowedInTx\(/.test(body)) out.push(name);
      }
      return out;
    };
    const ctlAgent = 'async function decideAgentX(tx) { const s = ok ? "APPROVED" : "REJECTED"; await tx.$queryRaw`UPDATE "AgentRequest" SET "status" = \'APPROVED\' WHERE id = 1`; }';
    const ctlRefundSet = 'async function approveRefundX(tx) { await tx.$queryRaw`UPDATE "TripRefundRequest" SET "status" = \'APPROVED\' WHERE id = 1`; }';
    const ctlRefundTern = 'async function approveRefundY(tx) { const st = auto ? "APPROVED" : "PENDING"; await tx.$queryRaw`UPDATE "TripRefundRequest" SET "status" = ${st}`; }';
    const ctlRefundOk = 'async function approveRefundZ(tx) { if (!(await autoApproveAllowedInTx(tx))) return; await tx.$queryRaw`UPDATE "TripRefundRequest" SET "status" = \'APPROVED\'`; }';
    ok(isDeepStrictEqual([p6Hits(ctlAgent), p6Hits(ctlRefundSet), p6Hits(ctlRefundTern), p6Hits(ctlRefundOk)], [[], ["approveRefundX"], ["approveRefundY"], []]), `ตัวควบคุมกฎ P6 (AgentRequest ไม่จับ · คำขอคืนเงินรูปเดียวกันจับ): ${JSON.stringify([p6Hits(ctlAgent), p6Hits(ctlRefundSet), p6Hits(ctlRefundTern), p6Hits(ctlRefundOk)])}`);
    for (const f of files) for (const name of p6Hits(stripComments(read(f)))) bad.push(`${f.replace(MOD, "")}:${name}`);
    const r = stripComments(read(MOD + "refund.ts")); const aa = fnBody(r, "autoApproveAllowedInTx");
    if (!aa) bad.push("ยังไม่มี autoApproveAllowedInTx ใน refund.ts"); else if (!/lateReceiptOf/.test(aa) || !/LATE_PAYMENT|LATE_PAYMENT_PATH|latePathOf/.test(aa)) bad.push("autoApproveAllowedInTx ไม่อ่าน lateReceiptOf/ป้าย");
    if (/rcv:late:/.test(r)) bad.push("refund.ts มีสำเนา rcv:late:");
    ok(bad.length === 0, `ไม่ผ่านกฎกลาง: ${bad.join(" · ")}`);
  });
  await st("S-8", "[code] executeTripRefund ทาง LATE: เลือกจาก latePathOf(computed ของคำขอ) · ตรวจ \"EXPIRED\" หลัง lockMoneyBookingInTx · returnSeatsForRefundInTx และ UPDATE \"TripPaymentDue\" อยู่ใต้เงื่อนไข (ไม่ถูกเรียกทุกทาง) · ใช้ remainingReceiptsOf", () => {
    const r = stripComments(read(MOD + "refund.ts")); const ex = fnBody(r, "executeTripRefund") + "\n" + fnBody(r, "executeLateRefund"); const bad: string[] = []; // R3-11 รับ executeLateRefund แยกฟังก์ชัน
    if (!/latePathOf\(/.test(ex)) bad.push("ไม่เรียก latePathOf");
    if (!/remainingReceiptsOf\(/.test(r)) bad.push("refund.ts ไม่ใช้ remainingReceiptsOf");
    const il = ex.search(/lockMoneyBookingInTx\(/), ie = ex.indexOf('"EXPIRED"', il); if (il < 0 || ie < 0) bad.push("ไม่ตรวจ EXPIRED หลังล็อกการจอง");
    for (const pat of [/returnSeatsForRefundInTx\(/, /UPDATE\s+"TripPaymentDue"/]) {
      const lines = ex.split("\n"); const i = lines.findIndex((l) => pat.test(l)); if (i < 0) continue;
      const ctx2 = lines.slice(Math.max(0, i - 3), i + 1).join("\n"); if (!/\bif\s*\(|&&|\?\s*/.test(ctx2)) bad.push(`${pat.source} ไม่อยู่ใต้เงื่อนไข`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-9", "[code] P9: tripRefundQuote ทางป้าย (DEPARTURE_CANCEL และ LATE_PAYMENT) คิดจาก fullRefundQuoteFromReceipts(…, path) ก่อนและแยกจากการอ่าน T21 (shopCancelRefundBpByReason) / ตาราง (refundQuoteFromSnapshot) · fullRefundQuoteFromReceipts ไม่อ่าน T21/ตาราง", () => {
    const r = stripComments(read(MOD + "refund.ts")); const b = fnBody(r, "tripRefundQuote"); const bad: string[] = [];
    const iF = b.search(/fullRefundQuoteFromReceipts\(/), iT = b.search(/shopCancelRefundBpByReason|refundQuoteFromSnapshot\(/);
    if (iF < 0) bad.push("ไม่เรียก fullRefundQuoteFromReceipts"); else if (iT >= 0 && iT < iF) bad.push("อ่าน T21/ตารางก่อนกิ่งป้าย");
    if (!/path|LATE_PAYMENT/i.test(b)) bad.push("tripRefundQuote ไม่รับ path");
    const mc = stripComments(read(MOD + "money-core.ts")); const fq = fnBody(mc, "fullRefundQuoteFromReceipts"); if (/shopCancelRefundBpByReason|cancelLadder|refundQuoteFromSnapshot/.test(fq)) bad.push("fullRefundQuoteFromReceipts อ่านตาราง/T21");
    if (!/LATE_PAYMENT/.test(mc)) bad.push("money-core ไม่มีชนิด path LATE_PAYMENT");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-10", "[code] P8: late-payment.ts ตัดสินด้วยตัวเดียวกับตัวถือ — assertProductSellableInTx + blockOf(…, \"COUNTER\", …, false) + publicLeftOf (import) + reserveInTx · ไม่มีเพรดิเคตขายได้ของตัวเอง ('ARCHIVED' ตรง) · มี advisory lockMoneyKey(…, \"pay\", …) (ลำดับล็อกจริงตรวจด้วย RC-*) · ไม่ใช้นาฬิกาฐาน", () => {
    const s = stripComments(read(F_SVC)); ok(s, "ยังไม่มี late-payment.ts"); const bad: string[] = [];
    for (const n of ["assertProductSellableInTx", "publicLeftOf", "reserveInTx", "lockDeparture(?:WithPlan)?"]) if (!new RegExp(`${n}\\(`).test(s)) bad.push(`ไม่เรียก ${n}`); // ORACLE-EDIT S1.2 a2a (มติผู้คุม 23 ธ.ค.): ล็อกรอบเปลี่ยนเป็น lockDepartureWithPlan ตั้งแต่ L1.4 a1a
    if (!/blockOf\([^)]*["']COUNTER["'][^)]*false\s*\)/.test(s)) bad.push("ไม่เรียก blockOf(…, COUNTER, …, false)");
    if (/["']ARCHIVED["']/.test(s)) bad.push("มีเพรดิเคต ARCHIVED ของตัวเอง");
    if (!/lockMoneyKey\([^;]*["']pay["']/.test(s)) bad.push("ไม่มี advisory pay (ลำดับจริงตรวจด้วย RC-*)");
    if (/\bnow\(\)|CURRENT_TIMESTAMP|clock_timestamp/i.test(s)) bad.push("นาฬิกาฐาน");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-11", "[code] C-7: late-payment*.ts ยื่นคำขอด้วย reasonKind \"EXTERNAL\" · ไม่มีคำ DEPARTURE_CANCEL · ไม่มีการเขียนสถานะ APPROVED เอง (อ่านคำขอเปิด QUOTED/APPROVED ได้)", () => {
    const s = stripComments(read(F_SVC) + read(F_CORE)); ok(read(F_SVC), "ยังไม่มี late-payment.ts");
    ok(/["']EXTERNAL["']/.test(s), "ไม่มี EXTERNAL"); ok(!/DEPARTURE_CANCEL/.test(s), "มี DEPARTURE_CANCEL"); ok(!/SET\s+"status"\s*=\s*'APPROVED'|status:\s*["']APPROVED["']|\?\s*["']APPROVED["']\s*:/.test(s), "late-payment เขียน APPROVED เอง"); // อ่าน (IN ('QUOTED','APPROVED')) ได้
  });
  await st("S-12", "[code] late-payment-actions.ts: \"use server\" · ส่งออกเฉพาะ acceptLatePaymentAction + quoteLatePaymentAction (async function) · requireUnit · assertCan ทั้ง trips.payment.record และ trips.booking.create · unitId จากหน่วยของ slug · ไม่รับ/สร้างเวลา · facade ส่งออก acceptLatePayment quoteLatePayment", () => {
    const raw = read(F_ACT), s = stripComments(raw); ok(raw, "ยังไม่มี late-payment-actions.ts");
    ok(/^\s*["']use server["']/.test(raw), "ไม่มี \"use server\"");
    const exps = [...s.matchAll(/export\s+(async\s+function|function|const|let|class|type|interface|default)\s+(\w+)?/g)].map((m) => `${m[1]} ${m[2]}`).sort();
    eq(exps, ["async function acceptLatePaymentAction", "async function quoteLatePaymentAction"], "export");
    ok(/requireUnit\(/.test(s) && /trips\.payment\.record/.test(s) && /trips\.booking\.create/.test(s) && /assertCan\(/.test(s), "requireUnit/assertCan 2 คีย์");
    ok(/unitId:\s*unit\.id/.test(s), "unitId ไม่ได้มาจากหน่วยของ slug"); ok(!/\bnow\s*[:=]/.test(s) && !/new Date\(/.test(s), "action รับ/สร้างเวลา");
    const t = needTrips(); const miss = ["acceptLatePayment", "quoteLatePayment"].filter((n) => typeof t[n] !== "function"); ok(miss.length === 0, `facade ไม่มี ${miss.join(" ")}`);
  });
  const s13Bad = (b: string): string[] => {
    const bad: string[] = [];
    if (!/INTEGRITY/.test(b)) bad.push("ไม่มี INTEGRITY"); if (!/["']APPROVED["']/.test(b)) bad.push("ไม่มีสถานะ APPROVED ที่คาด");
    if (!/\blate\b|receivedAfterCancel|lateMoney/.test(b)) bad.push("ไม่อ่านเงินหลังยกเลิก"); if (!/autoApproveAllowedInTx|lateReceiptOf|LATE|rcv:late/.test(b)) bad.push("ไม่อ่านป้าย LATE");
    if (/\[\s*["']QUOTED["']\s*,\s*["']APPROVED["']\s*\]\s*\.includes|\[\s*["']APPROVED["']\s*,\s*["']QUOTED["']\s*\]\s*\.includes|!==\s*["']QUOTED["']\s*&&[^;\n]*!==\s*["']APPROVED["']|!==\s*["']APPROVED["']\s*&&[^;\n]*!==\s*["']QUOTED["']/.test(b)) bad.push("รับ QUOTED/APPROVED แบบไม่มีเงื่อนไข");
    return bad;
  };
  await st("S-13", "[code] มติ R3-8/R4-2: fileFullRefundInTx (cancel-departure.ts) ยังตรวจผลแล้ว abort INTEGRITY · สถานะที่คาดขึ้นกับทั้ง (ก) เงินเข้าหลังร้านยกเลิก และ (ข) ป้าย LATE (ใบรับ rcv:late:) · ไม่รับ QUOTED/APPROVED แบบไม่มีเงื่อนไข · ตัวควบคุม (ORACLE-EDIT R5-2): ตัวแยกเนื้อฟังก์ชันข้ามชนิดผลคืน Promise<{…}> · เนื้อจำลองที่ \"รับ QUOTED เสมอ\" / ไม่มี INTEGRITY ⇒ แดง · เนื้อจำลองแบบแคบ ⇒ เขียว", () => {
    const sig = "async function f(tx: Tx, o: { a: string }): Promise<{ requestId: string; status: string }> {\n";
    eq(fnBody(sig + "  return 1;\n}\n", "f").includes("return 1;"), true, "ตัวควบคุม: ตัวแยกต้องได้เนื้อฟังก์ชัน ไม่ใช่ชนิดผลคืน");
    const narrow = sig + "  const late = o.lateMoney === true || (await receivedAfterCancelOf(tx));\n  const want = late || (await lateReceiptOf(tx)) ? \"QUOTED\" : \"APPROVED\";\n  if (f.status !== want) abort(\"STATE_CONFLICT\", \"INTEGRITY\");\n}\n";
    const always = sig + "  const late = o.lateMoney === true;\n  if (f.status !== \"QUOTED\" && f.status !== \"APPROVED\") abort(\"STATE_CONFLICT\", \"INTEGRITY\");\n  const x = await lateReceiptOf(tx);\n}\n";
    const noInt = sig + "  const late = o.lateMoney === true || (await lateReceiptOf(tx));\n  const want = late ? \"QUOTED\" : \"APPROVED\";\n}\n";
    eq([s13Bad(fnBody(narrow, "f")).length, s13Bad(fnBody(always, "f")).length > 0, s13Bad(fnBody(noInt, "f")).length > 0], [0, true, true], "ตัวควบคุมเนื้อจำลอง (แคบ / รับเสมอ / ไม่มี INTEGRITY)");
    const b = fnBody(stripComments(read(MOD + "cancel-departure.ts")), "fileFullRefundInTx"); ok(b && !/^[^\n]*Promise<\{[^\n]*\}>\s*\{\s*$/.test(b.trim()), "ไม่มี fileFullRefundInTx หรือได้แค่ลายเซ็น");
    const bad = s13Bad(b); ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("S");

  // ═══════════════ P บริสุทธิ์ ═══════════════
  console.log("\n── P: ตัวช่วยบริสุทธิ์ ──");
  await st("P-1", "[pure] LATE_OUTCOMES = [REVIVED, REFUND] · LATE_REASONS ลำดับ §5.6 (= ตาราง §4) · LATE_PAYMENT_PATH = \"LATE_PAYMENT\"", () => {
    ok(LCO.mod, `ยังไม่มี late-payment-core.ts (${LCO.err.slice(0, 80)})`);
    eq([LCO.mod?.LATE_OUTCOMES, LCO.mod?.LATE_REASONS, LCO.mod?.LATE_PAYMENT_PATH], [["REVIVED", "REFUND"], LATE_REASONS, "LATE_PAYMENT"], "ค่าคงที่");
  });
  const dueRows = (a: [string, number, number, string][]) => a.map(([status, amountSatang, paidSatang, dueAt]) => ({ status, amountSatang, paidSatang, dueAt: new Date(dueAt) }));
  await st("P-2", "[pure] dueNowOf(dues, now, X11): ฟิกซ์เจอร์ ณ NOWL X11 0 ⇒ 210,000 · ณ 2027-03-31T01:00Z X11 24 ⇒ 820,000 · ณ 2027-03-30T07:00Z X11 24 ⇒ 210,000 (งวด 2 อีก 33:59 ชม.) · PAID ไม่นับ · PARTLY_PAID นับส่วนค้าง (290,000 ⇒ 320,000) · งวดอนาคตไม่นับ · ผิดรูป ⇒ null", () => {
    const f = coreFn("dueNowOf"); const d = dueRows([["OPEN", 210_000, 0, NOW0.toISOString()], ["OPEN", 610_000, 0, "2027-03-31T16:59:00.000Z"]]);
    eq([f(d, NOWL, 0), f(d, new Date("2027-03-31T01:00:00Z"), 24), f(d, new Date("2027-03-30T07:00:00Z"), 24), f(d, new Date("2027-02-01T00:00:00Z"), 0)], [210_000, 820_000, 210_000, 0], "ยอด");
    const d2 = dueRows([["PAID", 210_000, 210_000, NOW0.toISOString()], ["PARTLY_PAID", 610_000, 290_000, "2027-03-31T16:59:00.000Z"]]); eq(f(d2, new Date("2027-03-31T01:00:00Z"), 24), 320_000, "PARTLY_PAID");
    let thrown = ""; let r: unknown; try { r = f(null, NOWL, 0); } catch (e) { thrown = errMsg(e); } eq([r ?? null, thrown], [null, ""], "ผิดรูป");
  });
  /** ข้อเท็จจริงของ lateDecisionOf (ผู้เขียนข้อสอบตั้งชื่อ — ตรึง): สะอาด · ยอด · ยอดต้องชำระ · ขายได้ (D3) · cancelKind · เหตุบล็อก blockOf · สถานะรอบ · ที่ว่างสาธารณะ · ที่นั่ง · dueNow · โค้ดใช้ได้ */
  const factsOf = (o: Rec = {}): Rec => ({ clean: true, amountSatang: 210_000, payableSatang: PAYABLE, sellable: true, cancelKind: null, block: null, depStatus: "OPEN", publicLeft: 10, seats: 2, dueNowSatang: 210_000, promoOk: true, ...o });
  await st("P-3", "[pure] lateDecisionOf ลำดับ D1–D8 (ข้อแรกที่ตก · ไม่ throw): ไม่สะอาด+เต็ม ⇒ LATE_HISTORY · โอนเกิน+ARCHIVED ⇒ OVERPAID · ไม่ขายได้+cancelKind ⇒ NOT_SELLABLE · cancelKind+STARTED ⇒ DEPARTURE_CLOSED · STATUS(CANCELLED) ⇒ DEPARTURE_CLOSED · STATUS(FULL) ทั้งที่มีที่ ⇒ SOLD_OUT (P8 ตรงตัวถือ) · STARTED+เต็ม ⇒ STARTED · CUTOFF ⇒ CUTOFF · STOP_SELL ⇒ NOT_SELLABLE · ที่ไม่พอ+ขาด ⇒ SOLD_OUT · ขาด+โค้ด ⇒ SHORT · โค้ด ⇒ PROMO_UNAVAILABLE · ผ่าน ⇒ REVIVED (reason null) · NaN/null/ติดลบ ⇒ ไม่ REVIVED ไม่ throw", () => {
    const f = coreFn("lateDecisionOf"); const g = (o: Rec) => { const r = asRec(f(factsOf(o))) ?? {}; return [r.outcome ?? null, r.reason ?? null]; };
    const cases: [Rec, unknown[]][] = [
      [{ clean: false, publicLeft: 0 }, ["REFUND", "LATE_HISTORY"]], [{ amountSatang: 900_000, sellable: false }, ["REFUND", "OVERPAID"]], [{ sellable: false, cancelKind: "EXTERNAL" }, ["REFUND", "NOT_SELLABLE"]],
      [{ cancelKind: "EXTERNAL", block: "STARTED" }, ["REFUND", "DEPARTURE_CLOSED"]], [{ block: "STATUS", depStatus: "CANCELLED" }, ["REFUND", "DEPARTURE_CLOSED"]], [{ block: "STATUS", depStatus: "FULL", publicLeft: 10 }, ["REFUND", "SOLD_OUT"]],
      [{ block: "STARTED", publicLeft: 0 }, ["REFUND", "STARTED"]], [{ block: "CUTOFF" }, ["REFUND", "CUTOFF"]], [{ block: "STOP_SELL" }, ["REFUND", "NOT_SELLABLE"]],
      [{ publicLeft: 1, amountSatang: 100_000 }, ["REFUND", "SOLD_OUT"]], [{ amountSatang: 100_000, promoOk: false }, ["REFUND", "SHORT"]], [{ promoOk: false }, ["REFUND", "PROMO_UNAVAILABLE"]], [{}, ["REVIVED", null]],
      [{ amountSatang: PAYABLE }, ["REVIVED", null]],
    ];
    const bad = cases.filter(([o, w]) => !isDeepStrictEqual(g(o), w)).map(([o, w]) => `${fmt(o)} ⇒ ${fmt(g(o))} (ต้อง ${fmt(w)})`); ok(bad.length === 0, bad.slice(0, 4).join(" · "));
    for (const o of [{ amountSatang: Number.NaN }, { amountSatang: null }, { amountSatang: -1 }, { publicLeft: Number.NaN }]) {
      let r: unknown; try { r = f(factsOf(o)); } catch (e) { throw new AssertFail(`throw เมื่อ ${fmt(o)}: ${errMsg(e)}`); }
      ok(asRec(r)?.outcome !== "REVIVED", `${fmt(o)} ⇒ REVIVED`);
    }
  });
  await st("P-4", "[pure] lateSplitOf(drafts จาก snapshot จริง, priorNet, amount, vatCtx) ตาม §5.3 (จำลอง allocatePayment บนสำเนา · เพดาน payable · ส่วนเกิน = เงินปกติ): (0,100,000) 100,000/0/6,542 · (0,210,000) 210,000/0/13,738 · (210,000,50,000) 50,000/9,836/2,628 · (0,900,000) 900,000/120,000/51,028 · (210,000,700,000) 700,000/120,000/37,944 · Q7 งวดเดียว (0,410,000) 410,000/60,000/22,897 · หลังคืนครบ (0,210,000) 210,000/0/13,738", async () => {
    const f = mcFn("lateSplitOf"); ok(MC.mod?.lateSplitOf, "money-core ยังไม่มี lateSplitOf");
    const snapOf = async (k: string) => asRec((await bk(B(k).id)).policySnapshot);
    const s1 = await snapOf("L1"), sq = await snapOf("Q7");
    const dr = (s: unknown) => asRec(mcFn("dueDraftsFromSnapshot")(s))?.value; const vc = (s: unknown) => mcFn("receiptVatCtxOf")(s);
    const g = (s: unknown, prior: number, amt: number) => { const r = asRec(f(dr(s), prior, amt, vc(s))) ?? {}; return [num(r.amountSatang), num(r.passThroughSatang), num(r.vatSatang), num(r.vatableSatang)]; };
    const w = (x: readonly number[]) => [x[0], x[1], x[2], (x[0] ?? 0) - (x[1] ?? 0)];
    eq([g(s1, 0, 100_000), g(s1, 0, 210_000), g(s1, 210_000, 50_000), g(s1, 0, 900_000), g(s1, 210_000, 700_000), g(sq, 0, 410_000), g(s1, 0, 210_000)],
      [w(T.r100), w(T.r210), w(T.r50b), w(T.r900), w(T.r700b), w(T.r410q), w(T.r210)], "แบ่ง");
  });
  await st("P-5", "[pure] remainingReceiptsOf: ใบรับ [rcv1 210,000/0/13,738 · rcv2 50,000/9,836/2,628 · rcv3 210,000/0/13,738] + REFUNDED [trips-ref:r2:rcv1 · trips-ref:r2:rcv2 (เต็มใบ)] ⇒ คงเหลือ [0, 0, 210,000/0/13,738] · คืนบางส่วนของใบ ⇒ คงเหลือส่วนต่าง · REFUNDED ชี้ใบที่ไม่มี ⇒ INTEGRITY · คืนเกินใบ ⇒ INTEGRITY", () => {
    const f = mcFn("remainingReceiptsOf");
    const rc = (id: string, x: readonly number[]) => ({ id, amountSatang: x[0], passThroughSatang: x[1], vatSatang: x[2] });
    const rf = (req: string, id: string, x: readonly number[]) => ({ idempotencyKey: `trips-ref:${req}:${id}`, amountSatang: x[0], passThroughSatang: x[1], vatSatang: x[2] });
    const rows = (r: unknown) => { const a = Array.isArray(r) ? r : Array.isArray(asRec(r)?.value) ? (asRec(r)?.value as unknown[]) : null; ok(a, `ผลไม่ใช่รายการ: ${fmt(r)}`); return asArr(a).map((x) => [String(x.id ?? x.eventId), num(x.amountSatang), num(x.passThroughSatang), num(x.vatSatang)]); };
    const rec = [rc("rcv1", T.r210), rc("rcv2", T.r50b), rc("rcv3", T.r210)];
    eq(rows(f(rec, [rf("r2", "rcv1", T.r210), rf("r2", "rcv2", T.r50b)])), [["rcv1", 0, 0, 0], ["rcv2", 0, 0, 0], ["rcv3", ...T.r210]], "คงเหลือ");
    eq(rows(f([rc("rcv1", T.r210)], [rf("r9", "rcv1", [100_000, 0, 6_542])])), [["rcv1", 110_000, 0, 7_196]], "คืนบางส่วน");
    /** ผิด ⇒ throw (ข้อความใดก็ได้ · ผู้เรียกแปลงเป็น STATE_CONFLICT INTEGRITY) หรือคืน { ok:false } / null — ไม่ใช่รายการคงเหลือ */
    const integ = (r: () => unknown, what: string) => { let x: unknown; try { x = r(); } catch { return; } ok(!Array.isArray(x) && (asRec(x)?.ok === false || x === null), `${what}: ต้อง INTEGRITY ได้ ${fmt(x)}`); };
    integ(() => f(rec, [rf("r2", "rcvX", T.r210)]), "ชี้ใบที่ไม่มี"); integ(() => f([rc("rcv1", T.r210)], [rf("r2", "rcv1", [300_000, 0, 19_626])]), "คืนเกินใบ");
  });
  await st("P-6", "[pure] fullRefundQuoteFromReceipts(receipts, path): ค่าเริ่ม path DEPARTURE_CANCEL (T1.6 เดิม) · \"LATE_PAYMENT\" ⇒ path LATE_PAYMENT fullRefund true refundBp 10,000 · ตัวเลขเท่ากันทั้งสองป้าย (L6′: 260,000/250,164/9,836/16,366)", () => {
    const f = mcFn("fullRefundQuoteFromReceipts"); const rs = [{ kind: "RECEIVED", amountSatang: 210_000, passThroughSatang: 0, vatSatang: 13_738 }, { kind: "RECEIVED", amountSatang: 50_000, passThroughSatang: 9_836, vatSatang: 2_628 }];
    const a = asRec(f(rs)) ?? {}, b = asRec(f(rs, "LATE_PAYMENT")) ?? {};
    const nums = (x: Rec) => [num(x.refundSatang), num(x.refundNonPtSatang), num(x.refundPassThroughSatang), num(x.refundVatSatang)];
    eq([a.path, b.path, b.fullRefund, num(b.refundBp), nums(a), nums(b)], ["DEPARTURE_CANCEL", "LATE_PAYMENT", true, 10_000, [260_000, 250_164, 9_836, 16_366], [260_000, 250_164, 9_836, 16_366]], "ใบเสนอ");
  });
  groupLine("P");

  // ═══════════════ RV ฟื้น ═══════════════
  console.log("\n── RV: ฟื้นการจองเดิม ──");
  await st("RV-1", "[service] L1 (รอบว่าง · 210,000): REVIVED reason null · การจองเดิม EXPIRED → PART_PAID · code + publicTokenHash เดิม · policySnapshot deep-equal เดิม · version ที่คืน = ในฐาน > เดิม · paidSatang 210,000 · outstandingSatang 610,000 · refundRequestId null", async () => {
    const b = B("L1"); const r0 = await bk(b.id); const v = await lateOk(b, DEP1); const r1 = await bk(b.id);
    eq([outcome(v), v.status, num(v.paidSatang), num(v.outstandingSatang), v.refundRequestId ?? null], [["REVIVED", null], "PART_PAID", DEP1, BAL, null], "ผล");
    eq([r1.status, r1.code, r1.publicTokenHash, num(r1.version) === num(v.version), num(r1.version) > num(r0.version)], ["PART_PAID", r0.code, r0.publicTokenHash, true, true], "การจอง");
    ok(isDeepStrictEqual(r1.policySnapshot, r0.policySnapshot), "snapshot เปลี่ยน (OQ77 ราคาเดิม)"); CH.L1 = "1";
  });
  await st("RV-2", "[service] L1 ที่นั่ง: รอบ sold +2 · held 0 · TripHold ใหม่ 1 แถว purpose PAYMENT status CONVERTED bookingId นี้ · hold เดิมคง EXPIRED · ไม่มี hold ACTIVE · ค่าคงที่ที่นั่ง", async () => {
    need("L1", "RV-1"); const b = B("L1"); const d = await depRow(b.dep); const hs = await holdsOf(b.id);
    eq([num(d.sold), num(d.held), hs.map((h) => `${h.purpose}/${h.status}`)], [2, 0, ["PAYMENT/EXPIRED", "PAYMENT/CONVERTED"]], "ที่นั่ง/hold"); eq(await seatInv(b.dep), null, "ค่าคงที่");
  });
  await st("RV-3", "[service] L1 เงิน: RECEIVED 210,000/0/13,738 ผูกงวด 1 · tender TRANSFER · reference ตรงที่ส่ง · คีย์ขึ้นต้น rcv:late: · งวด 1 PAID · งวด 2 OPEN dueAt เดิม (ไม่ย้าย · OQ77)", async () => {
    need("L1", "RV-1"); const b = B("L1"); const e = await evs(b.id, "RECEIVED"); const d = await dues(b.id);
    eq([e.map(sig), e[0]?.dueId === d[0]?.id, e[0]?.tender, String(e[0]?.idempotencyKey).startsWith("rcv:late:"), /^W14B /.test(String(e[0]?.reference))], [[[...T.r210]], true, "TRANSFER", true, true], "ใบรับ");
    eq([d.map((x) => x.status), isoOf(d[1]?.dueAt).slice(0, 16)], [["PAID", "OPEN"], BAL_DUE_PREFIX], "งวด");
  });
  await st("RV-4", "[service] L2 820,000 ⇒ REVIVED PAID · ใบรับ 210,000/0/13,738 (งวด 1) + 610,000/120,000/32,056 (งวด 2) · VAT Σ 45,794 · L3 500,000 ⇒ PART_PAID · ใบ 2 = 290,000/57,049/15,240 · งวด 2 PARTLY_PAID paid 290,000 — ตัวเลขเท่าทาง recordTripPayment (§5.4)", async () => {
    const b2 = B("L2"), b3 = B("L3"); const v2 = await lateOk(b2, PAYABLE), v3 = await lateOk(b3, 500_000);
    eq([outcome(v2), v2.status, (await evs(b2.id, "RECEIVED")).map(sig), (await evs(b2.id, "RECEIVED")).reduce((s, x) => s + num(x.vatSatang), 0)], [["REVIVED", null], "PAID", [[...T.r210], [...T.r610]], 45_794], "L2");
    eq([outcome(v3), v3.status, (await evs(b3.id, "RECEIVED")).map(sig), (await dues(b3.id)).map((d) => [d.status, num(d.paidSatang)])], [["REVIVED", null], "PART_PAID", [[...T.r210], [...T.r290]], [["PAID", 210_000], ["PARTLY_PAID", 290_000]]], "L3");
  });
  await st("RV-5", "[service] ถือแบบพนักงาน (C-W14b · ไม่นับเพดานลูกค้า T0.4d): ตั้ง trips.public.unpaidHoldMaxPct ต่ำสุด + holdCapPerContact 1 ของหน่วยก่อนรับ ⇒ RV5 ยัง REVIVED · hold ใหม่ capKeyHash ไม่ใช่ของลูกค้า (ไม่ขึ้นต้น basket:/contact:) — คืนค่าตั้งใน finally", async () => {
    const b = B("RV5");
    try {
      await setV(tA, "oa", [unitSet(uA, "trips.public.unpaidHoldMaxPct", 1), unitSet(uA, "trips.public.holdCapPerContact", 1)]);
      const v = await lateOk(b, DEP1); eq(outcome(v), ["REVIVED", null], "ผล");
      const h = (await holdsOf(b.id)).find((x) => x.status === "CONVERTED"); ok(h, "ไม่มี hold ใหม่"); ok(!/^(basket|contact):/.test(String(h?.capKeyHash ?? "")), `capKeyHash ${h?.capKeyHash}`);
    } finally { await setV(tA, "oa", [unitSet(uA, "trips.public.unpaidHoldMaxPct", 100), unitSet(uA, "trips.public.holdCapPerContact", 3)]); }
  });
  await st("RV-6", "[service] การจองที่ฟื้นเป็นการจองปกติ (§3): recordTripPayment 610,000 ⇒ PAID (ตัวเลขงวด 2 = 610,000/120,000/32,056) · requestTripRefund CUSTOMER ⇒ refundBp เท่ากับการจองปกติแบบเดียวกัน (ตัวควบคุมจ่ายครบผ่าน recordTripPayment) · แต่ไม่อนุมัติเอง (P6) แม้ X12 สูงสุด — ตัวควบคุม APPROVED", async () => {
    const b = B("RV6"); await lateOk(b, DEP1);
    const v = V(await pay(b, BAL, { now: addMs(NOWL, HOUR) }), "รับงวด 2"); eq([v.status, (await evs(b.id, "RECEIVED")).map(sig)[1]], ["PAID", [...T.r610]], "PAID");
    await mkDep("d_RV6c"); const c = await mkBk("RV6c", "d_RV6c", { pay: "PAY_LATER", now: NOW0 }); V(await pay(c, PAYABLE, { now: addMs(NOWL, HOUR) }), "ตัวควบคุมจ่ายครบ");
    const rq = async (x: Bk) => V(await call("requestTripRefund", staff({ now: addMs(NOWL, 2 * HOUR) }), { bookingId: x.id, expectedVersion: num((await bk(x.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), `คำขอ ${x.key}`);
    const a = await reqRow((await rq(b)).requestId), z = await reqRow((await rq(c)).requestId);
    eq([asRec(a.computed)?.refundBp, num(a.amountSatang)], [asRec(z.computed)?.refundBp, num(z.amountSatang)], "สูตรเดิมของ snapshot"); eq([a.status, z.status], ["QUOTED", "APPROVED"], "อนุมัติเอง (P6)");
  });
  await st("RV-7", "[service] สินค้า DRAFT (พนักงานถือได้ · ตรงกับ productGateInTx) ⇒ REVIVED (ตัวควบคุมของ NS) — คืนสถานะสินค้าใน finally", async () => {
    const b = B("RV7");
    try { await pool.query(`UPDATE "TripProduct" SET status = 'DRAFT' WHERE id = $1`, [PRD.PR?.id]); eq(outcome(await lateOk(b, DEP1)), ["REVIVED", null], "ผล"); }
    finally { await pool.query(`UPDATE "TripProduct" SET status = 'ACTIVE' WHERE id = $1`, [PRD.PR?.id]); }
  });
  groupLine("RV");

  // ═══════════════ RF ทางคืน ═══════════════
  console.log("\n── RF: ทางคืน (ไม่แตะงวด · P3) ──");
  await st("RF-1", "[service] L6 (dF เต็ม · 210,000): REFUND SOLD_OUT · สถานะคง EXPIRED (version + 1) · sold dF คง 2 · ไม่มี hold ใหม่ · ใบรับ 210,000/0/13,738 dueId null คีย์ rcv:late: · งวดทุกแถวเท่าก่อนรับ (status/paidSatang/updatedAt)", async () => {
    const b = B("F6"); const d0 = await dues(b.id); const v0 = num((await bk(b.id)).version); const h0 = (await holdsOf(b.id)).length;
    const v = await lateOk(b, DEP1); const r = await bk(b.id);
    eq([outcome(v), r.status, num(r.version), num(r.paidSatang), num((await depRow(b.dep)).sold), (await holdsOf(b.id)).length], [["REFUND", "SOLD_OUT"], "EXPIRED", v0 + 1, DEP1, 2, h0], "ผล");
    const e = await lateRcv(b.id); eq([e.map(sig), e[0]?.dueId ?? null], [[[...T.r210]], null], "ใบรับ");
    eq((await dues(b.id)).map((x) => [x.status, num(x.paidSatang), isoOf(x.updatedAt)]), d0.map((x) => [x.status, num(x.paidSatang), isoOf(x.updatedAt)]), "งวดไม่แตะ");
    CH.F6r1 = String(v.refundRequestId ?? ""); CH.F6rcv1 = String(e[0]?.id ?? "");
  });
  await st("RF-2", "[service] L6 คำขอ: QUOTED (X12 = 100,000,000 ยังไม่อนุมัติ · P6) · by SYSTEM · reasonKind EXTERNAL · choice MONEY · computed.path LATE_PAYMENT · fullRefund true · computed.late.reason SOLD_OUT · 210,000/210,000/0/13,738 (T21 EXTERNAL 50% ไม่ถูกใช้) · ผลบริการ refundRequestId/refundSatang ตรง", async () => {
    const id = need("F6r1", "RF-1"); const r = await reqRow(id); const c = asRec(r.computed) ?? {};
    eq([r.by, r.reasonKind, r.choice, c.path, c.fullRefund, asRec(c.late)?.reason], ["SYSTEM", "EXTERNAL", "MONEY", "LATE_PAYMENT", true, "SOLD_OUT"], "ป้าย"); eq(reqSig(r), ["QUOTED", 210_000, 210_000, 0, 13_738], "ตัวเลข");
  });
  await st("RF-3", "[service] L4 100,000 ⇒ REFUND SHORT · ใบ 100,000/0/6,542 null · QUOTED 100,000/100,000/0/6,542 · L7 dQ งวดเดียว 410,000 ⇒ REFUND SHORT · ใบ 410,000/60,000/22,897 null · QUOTED 410,000/350,000/60,000/22,897 · งวดไม่แตะทั้งคู่ (OPEN paid 0)", async () => {
    const b4 = B("L4"), b7 = B("Q7"); const v4 = await lateOk(b4, 100_000), v7 = await lateOk(b7, 410_000);
    eq([outcome(v4), (await lateRcv(b4.id)).map((e) => [...sig(e), e.dueId ?? null]), reqSig((await lateReqs(b4.id))[0])], [["REFUND", "SHORT"], [[...T.r100, null]], ["QUOTED", 100_000, 100_000, 0, 6_542]], "L4");
    eq([outcome(v7), (await lateRcv(b7.id)).map((e) => [...sig(e), e.dueId ?? null]), reqSig((await lateReqs(b7.id))[0])], [["REFUND", "SHORT"], [[...T.r410q, null]], ["QUOTED", 410_000, 350_000, 60_000, 22_897]], "L7");
    eq([...(await dues(b4.id)), ...(await dues(b7.id))].map((d) => [d.status, num(d.paidSatang)]), [["OPEN", 0], ["OPEN", 0], ["OPEN", 0]], "งวด");
  });
  await st("RF-4", "[service] L6′ โอนครั้งที่สอง +50,000 บน F6: REFUND LATE_HISTORY (P2 · แม้ทำให้ dF ว่างก่อน — ความจุ +2 แถวตรง) · ใบ 50,000/9,836/2,628 null · r1 WITHDRAWN (audit trips.refund.withdraw actorType SYSTEM) · r2 QUOTED 260,000/250,164/9,836/16,366 · sold dF คง 2", async () => {
    const id1 = need("F6r1", "RF-1"); const b = B("F6");
    await pool.query(`UPDATE "TripDeparture" SET capacity = capacity + 2 WHERE id = $1`, [b.dep]); // แถวตรง: รอบว่างแล้ว (ยังห้ามฟื้น · P2)
    try {
      const v = await lateOk(b, 50_000);
      eq([outcome(v), (await lateRcv(b.id)).map(sig), (await reqRow(id1)).status, num((await depRow(b.dep)).sold)], [["REFUND", "LATE_HISTORY"], [[...T.r210], [...T.r50b]], "WITHDRAWN", 2], "ผล");
      const r2 = await reqRow(v.refundRequestId); eq(reqSig(r2), ["QUOTED", 260_000, 250_164, 9_836, 16_366], "r2");
      const w = await auditsOf(tA, "trips.refund.withdraw", id1); eq(w.map((a) => a.actorType), ["SYSTEM"], "audit ถอน");
      CH.F6r2 = String(v.refundRequestId); CH.F6rcv2 = String((await lateRcv(b.id))[1]?.id ?? "");
    } finally { await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 2 WHERE id = $1 AND capacity - 2 >= sold + held + reserved`, [b.dep]); }
  });
  await st("RF-5", "[service] รั้วป้าย LATE (§6.3): decideTripRefund REJECT ⇒ VALIDATION LATE_PAYMENT_REFUND_ONLY · APPROVE manualDelta ±1 ⇒ VALIDATION DEPARTURE_CANCEL_FULL_REFUND · withdrawTripRefund (canDecide true) ⇒ VALIDATION LATE_PAYMENT_REFUND_ONLY — คำขอคง QUOTED ไม่มี audit ใหม่", async () => {
    const id = need("F6r2", "RF-4"); const b = B("F6"); const a0 = (await q(`SELECT 1 FROM "AuditLog" WHERE "targetId" = $1`, [id])).length;
    codeR(await call("decideTripRefund", staff({ who: "appr" }), { requestId: id, decision: "REJECT", reason: "ทดสอบ", idempotencyKey: `d${hex(6)}` }), "VALIDATION", "REJECT", "LATE_PAYMENT_REFUND_ONLY");
    for (const d of [1, -1]) codeR(await approve(id, b, { delta: d }), "VALIDATION", `delta ${d}`, "DEPARTURE_CANCEL_FULL_REFUND");
    codeR(await call("withdrawTripRefund", staff({ who: "appr" }), { requestId: id, reason: "ทดสอบ", idempotencyKey: `w${hex(6)}` }, { canDecide: true }), "VALIDATION", "withdraw", "LATE_PAYMENT_REFUND_ONLY");
    eq([(await reqRow(id)).status, (await q(`SELECT 1 FROM "AuditLog" WHERE "targetId" = $1`, [id])).length], ["QUOTED", a0], "ไม่มีการเขียน");
  });
  await st("RF-6", "[service] requote ทาง LATE (§6.3): คำขอ L4 อนุมัติแล้ว → แถวตรงเพิ่ม TripPassThroughEvidence ของรอบ → executeTripRefund ⇒ STATE_CONFLICT QUOTE_REFRESHED · คำขอกลับ QUOTED (ไม่อนุมัติซ้ำ) · ยอดยังเต็ม 100,000/100,000/0/6,542 · ไม่มีแถว REFUNDED", async () => {
    const b = B("L4"); const r = (await lateReqs(b.id))[0]; ok(r, "ต้องผ่าน RF-3 ก่อน");
    V(await approve(r?.id, b), "อนุมัติ"); eq((await reqRow(r?.id)).status, "APPROVED", "APPROVED");
    await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: b.dep, bookingId: b.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน", amountSatang: PARK, paidAt: addMs(NOWL, HOUR), fileIds: [], updatedAt: new Date() });
    codeR(await execute(r?.id, b), "STATE_CONFLICT", "execute", "QUOTE_REFRESHED");
    eq([reqSig(await reqRow(r?.id)), (await evs(b.id, "REFUNDED")).length], [["QUOTED", 100_000, 100_000, 0, 6_542], 0], "กลับ QUOTED เต็ม");
  });
  await st("RF-7", "[service] ขั้น G ปฏิเสธไม่มีการเขียน: เอเจนซี่ (แถวตรง) FORBIDDEN AGENCY_NOT_ENABLED · USD (แถวตรง) CURRENCY_NOT_ALLOWED · PENDING หมดเวลา (hold SHOP_CONFIRM) VALIDATION NOT_LATE_PAYMENT_CASE · CONFIRMED STATE_CONFLICT NOT_EXPIRED · การจองที่ฟื้นแล้ว (L1) STATE_CONFLICT NOT_EXPIRED", async () => {
    const cases: [string, string, string | undefined][] = [["AG", "FORBIDDEN", "AGENCY_NOT_ENABLED"], ["USD", "CURRENCY_NOT_ALLOWED", undefined], ["PEN", "VALIDATION", "NOT_LATE_PAYMENT_CASE"], ["CONF", "STATE_CONFLICT", "NOT_EXPIRED"], ["L1", "STATE_CONFLICT", "NOT_EXPIRED"]];
    const bad: string[] = [];
    for (const [k, code, reason] of cases) { const b = B(k); const w0 = await writeCount(b); const r = await late(b, DEP1); try { codeR(r, code, k, reason); } catch (e) { bad.push(errMsg(e)); } if (!isDeepStrictEqual(await writeCount(b), w0)) bad.push(`${k} มีการเขียน`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RF-8", "[service] hold หมดเวลาแล้วแต่ตัวกวาดยังไม่มา (การจองยัง HOLD) ⇒ STATE_CONFLICT NOT_EXPIRED ไม่มีการเขียน (P9 ข้อความ \"ลองใหม่ในหนึ่งนาที\" เป็นของ b2) · รันตัวกวาดแล้วกดซ้ำ ⇒ ผ่าน (REVIVED)", async () => {
    needFix(); await mkDep("d_RF8"); const b = await mkBk("RF8", "d_RF8", { now: addMs(NOWL, -30 * MIN) }); const w0 = await writeCount(b);
    codeR(await late(b, DEP1), "STATE_CONFLICT", "ก่อนตัวกวาด", "NOT_EXPIRED"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
    const ex = await call("runExpireHolds", addMs(NOWL, -MIN), { tenantIds: [tA] }); ok(ex.ok !== "THROW", fmt(ex)); eq((await bk(b.id)).status, "EXPIRED", "ตัวกวาด");
    eq(outcome(await lateOk(b, DEP1)), ["REVIVED", null], "หลังตัวกวาด");
  });
  await st("RF-9", "[service] ถอนคำขอ LATE ที่ APPROVED แล้ว (มติ R4-7 ฝั่ง b1): RF9 รอบเต็ม 210,000 ⇒ r1 → appr อนุมัติ (APPROVED) → เงินก้อนที่สอง +50,000 ⇒ r1 WITHDRAWN · r2 QUOTED ยอดรวม 260,000/250,164/9,836/16,366 (ไม่อนุมัติเอง) · audit trips.booking.late_payment ของครั้งที่สอง after.withdrawnRequestId = r1", async () => {
    const b = B("RF9"); const v1 = await lateOk(b, DEP1); V(await approve(v1.refundRequestId, b), "อนุมัติ r1"); eq((await reqRow(v1.refundRequestId)).status, "APPROVED", "r1 APPROVED");
    const v2 = await lateOk(b, 50_000); eq([outcome(v2), (await reqRow(v1.refundRequestId)).status, reqSig(await reqRow(v2.refundRequestId))], [["REFUND", "LATE_HISTORY"], "WITHDRAWN", ["QUOTED", 260_000, 250_164, 9_836, 16_366]], "ผล");
    const au = (await auditsOf(tA, "trips.booking.late_payment", b.id)).map((a) => asRec(a.after) ?? {}).find((a) => a.refundRequestId === v2.refundRequestId); eq(au?.withdrawnRequestId, v1.refundRequestId, "audit withdrawnRequestId");
  });
  groupLine("RF");

  // ═══════════════ OV โอนเกิน ═══════════════
  console.log("\n── OV: โอนเกิน (P4) ──");
  await st("OV-1", "[service] L5 900,000 บนรอบว่าง: REFUND OVERPAID (ไม่ใช่ VALIDATION · ไม่ปฏิเสธเงิน) · ใบ 900,000/120,000/51,028 dueId null (pt ครบ 120,000 · ส่วนเกิน 80,000 = เงินปกติ) · sold ไม่แตะ · QUOTED 900,000/780,000/120,000/51,028", async () => {
    const b = B("L5"); const v = await lateOk(b, 900_000);
    eq([outcome(v), (await lateRcv(b.id)).map((e) => [...sig(e), e.dueId ?? null]), num((await depRow(b.dep)).sold), reqSig((await lateReqs(b.id))[0])], [["REFUND", "OVERPAID"], [[...T.r900, null]], 0, ["QUOTED", 900_000, 780_000, 120_000, 51_028]], "ผล");
  });
  await st("OV-2", "[service] L5 อนุมัติ + โอนคืน ⇒ DONE · REFUNDED 900,000/120,000/51,028 · paid = refunded = 900,000 · EXPIRED · ไม่มี RETAINED", async () => {
    const b = B("L5"); const r = (await lateReqs(b.id))[0]; ok(r, "ต้องผ่าน OV-1 ก่อน");
    V(await approve(r?.id, b), "อนุมัติ"); V(await execute(r?.id, b), "โอนคืน"); const x = await bk(b.id);
    eq([x.status, num(x.paidSatang), num(x.refundedSatang), (await evs(b.id, "REFUNDED")).map(sig), (await evs(b.id, "RETAINED")).length], ["EXPIRED", 900_000, 900_000, [[...T.r900]], 0], "ผล");
  });
  await st("OV-3", "[service] โอนเกินบนรอบเต็ม (900,000) ⇒ REFUND เหตุ OVERPAID (D2 มาก่อน D6) · QUOTED 900,000", async () => {
    const b = B("OV3"); eq([outcome(await lateOk(b, 900_000)), reqSig((await lateReqs(b.id))[0])], [["REFUND", "OVERPAID"], ["QUOTED", 900_000, 780_000, 120_000, 51_028]], "ผล");
  });
  await st("OV-4", "[service] โอนครั้งที่สองที่ทำให้สุทธิเกิน payable (210,000 แล้ว +700,000 ⇒ 910,000): ใบที่สอง 700,000/120,000/37,944 (pt หลัง 120,000 − ก่อน 0) · r1 WITHDRAWN · r2 QUOTED 910,000/790,000/120,000/51,682 · เหตุ LATE_HISTORY", async () => {
    const b = B("OV4"); await lateOk(b, DEP1); const v = await lateOk(b, 700_000);
    eq([outcome(v), (await lateRcv(b.id)).map(sig), (await lateReqs(b.id)).map((r) => r.status)], [["REFUND", "LATE_HISTORY"], [[...T.r210], [...T.r700b]], ["WITHDRAWN", "QUOTED"]], "ผล");
    eq(reqSig(await reqRow(v.refundRequestId)), ["QUOTED", 910_000, 790_000, 120_000, 51_682], "r2");
  });
  groupLine("OV");

  // ═══════════════ EX โอนคืนครบวง ═══════════════
  console.log("\n── EX: โอนคืนครบวง (P2 · ไม่มีเงินค้าง) ──");
  await st("EX-1", "[service] E1 (แบบ L6) → appr APPROVE → executeTripRefund ⇒ DONE · REFUNDED 210,000/0/13,738 คีย์ trips-ref:<r1>:<rcv1> · EXPIRED (version + 1) · refunded 210,000 · sold คง 2 (ไม่คืนที่นั่ง) · งวดไม่แตะ (OPEN paid 0) · ไม่มี RETAINED", async () => {
    const b = B("E1"); const v = await lateOk(b, DEP1); eq(outcome(v), ["REFUND", "SOLD_OUT"], "รับ"); const rcv = (await lateRcv(b.id))[0];
    V(await approve(v.refundRequestId, b), "อนุมัติ"); const v0 = num((await bk(b.id)).version);
    const x = V(await execute(v.refundRequestId, b, { now: new Date("2027-03-02T05:00:00Z") }), "โอนคืน"); const r = await bk(b.id); const rf = await evs(b.id, "REFUNDED");
    eq([x.status, r.status, num(r.version), num(r.refundedSatang), rf.map(sig), rf[0]?.idempotencyKey, num((await depRow(b.dep)).sold), (await evs(b.id, "RETAINED")).length], ["DONE", "EXPIRED", v0 + 1, DEP1, [[...T.r210]], `trips-ref:${v.refundRequestId}:${rcv?.id}`, 2, 0], "ผล");
    eq((await dues(b.id)).map((d) => [d.status, num(d.paidSatang)]), [["OPEN", 0], ["OPEN", 0]], "งวด"); CH.E1 = String(v.refundRequestId);
  });
  await st("EX-2", "[service] EX-1 อีเวนต์/audit: trips.refund.done 1 แถว · trips.booking.cancelled ไม่มี · audit trips.refund.execute after.bookingVersion = version จริงของการจอง", async () => {
    const id = need("E1", "EX-1"); const b = B("E1"); const ob = (await outboxOf(tA)).filter((x) => asRec(x.payload)?.bookingId === b.id || asRec(x.payload)?.id === id || String(x.idempotencyKey).includes(b.id) || String(x.idempotencyKey).includes(id));
    eq([ob.filter((x) => x.type === "trips.refund.done").length, ob.filter((x) => x.type === "trips.booking.cancelled").length], [1, 0], "อีเวนต์");
    eq(num(asRec((await auditsOf(tA, "trips.refund.execute", id))[0]?.after)?.bookingVersion), num((await bk(b.id)).version), "audit");
  });
  await st("EX-3", "[service] L8 (F6 หลัง L6′): r2 APPROVE → executeTripRefund ⇒ DONE · REFUNDED 2 แถว 210,000/0/13,738 (trips-ref:<r2>:<rcv1>) + 50,000/9,836/2,628 (trips-ref:<r2>:<rcv2>) · paid = refunded = 260,000 · EXPIRED · sold dF คง 2", async () => {
    const id = need("F6r2", "RF-4"); const b = B("F6"); V(await approve(id, b), "อนุมัติ"); V(await execute(id, b), "โอนคืน");
    const rf = await evs(b.id, "REFUNDED"); const x = await bk(b.id);
    eq([rf.map((e) => [...sig(e), e.idempotencyKey]).sort((a, c) => String(a[3]).localeCompare(String(c[3]))), x.status, num(x.paidSatang), num(x.refundedSatang), num((await depRow(b.dep)).sold)],
      [[[...T.r210, `trips-ref:${id}:${CH.F6rcv1}`], [...T.r50b, `trips-ref:${id}:${CH.F6rcv2}`]].sort((a, c) => String(a[3]).localeCompare(String(c[3]))), "EXPIRED", 260_000, 260_000, 2], "ผล");
    CH.L8 = "1";
  });
  await st("EX-4", "[service] L10 โอนครั้งที่สามหลัง DONE บนรอบที่ว่างแล้ว (ความจุ +2 แถวตรง) ⇒ REFUND LATE_HISTORY (ไม่ฟื้น · P2) · ใบ 210,000/0/13,738 null (priorNet 0) · r3 QUOTED 210,000/210,000/0/13,738 · sold คง · ไม่มี hold ใหม่ → APPROVE → execute ⇒ DONE (ไม่ INTEGRITY) · REFUNDED ใหม่ 1 แถว trips-ref:<r3>:<rcv3> · ใบ 1–2 ไม่ถูกแตะ · paid = refunded = 470,000", async () => {
    need("L8", "EX-3"); const b = B("F6"); const h0 = (await holdsOf(b.id)).length; const s0 = num((await depRow(b.dep)).sold);
    await pool.query(`UPDATE "TripDeparture" SET capacity = capacity + 2 WHERE id = $1`, [b.dep]);
    try {
      const v = await lateOk(b, DEP1); const rc = await lateRcv(b.id);
      eq([outcome(v), sig(rc[2]), rc[2]?.dueId ?? null, reqSig(await reqRow(v.refundRequestId)), num((await depRow(b.dep)).sold), (await holdsOf(b.id)).length], [["REFUND", "LATE_HISTORY"], [...T.r210], null, ["QUOTED", 210_000, 210_000, 0, 13_738], s0, h0], "รับ");
      V(await approve(v.refundRequestId, b), "อนุมัติ"); V(await execute(v.refundRequestId, b), "โอนคืน (ต้องไม่ INTEGRITY)");
      const rf = (await evs(b.id, "REFUNDED")).filter((e) => String(e.idempotencyKey).startsWith(`trips-ref:${v.refundRequestId}:`)); const x = await bk(b.id);
      eq([rf.map((e) => [...sig(e), e.idempotencyKey]), num(x.paidSatang), num(x.refundedSatang), x.status], [[[...T.r210, `trips-ref:${v.refundRequestId}:${rc[2]?.id}`]], 470_000, 470_000, "EXPIRED"], "ผล");
    } finally { await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 2 WHERE id = $1 AND capacity - 2 >= sold + held + reserved`, [b.dep]); }
  });
  await st("EX-5", "[service] execute ซ้ำ: คีย์เดิมหลัง DONE ⇒ replayed · คีย์ใหม่หลัง DONE ⇒ STATE_CONFLICT · ไม่มี REFUNDED ซ้ำ (OV3)", async () => {
    const b = B("OV3"); const r = (await lateReqs(b.id))[0]; ok(r, "ต้องผ่าน OV-3 ก่อน"); V(await approve(r?.id, b), "อนุมัติ");
    const K = `x${hex(6)}`; V(await execute(r?.id, b, { key: K }), "โอนคืน"); const n0 = (await evs(b.id, "REFUNDED")).length;
    const again = await execute(r?.id, b, { key: K }); ok(again.ok === true && replayedOf(again), `คีย์เดิม: ${fmt(again)}`); codeR(await execute(r?.id, b), "STATE_CONFLICT", "คีย์ใหม่");
    eq((await evs(b.id, "REFUNDED")).length, n0, "ไม่มีแถวซ้ำ");
  });
  await st("EX-6", "[service] P9 ตัดสินจากป้ายคำขอแล้วยืนยัน EXPIRED ใต้ล็อก: คำขอ LATE APPROVED + แถวตรงเปลี่ยนการจองเป็น CONFIRMED ⇒ execute STATE_CONFLICT INTEGRITY ไม่มีการเขียน · การจอง EXPIRED + คำขอไม่มีป้าย (แถวตรงลบ path) ⇒ INTEGRITY — คืนแถวใน finally", async () => {
    const b = B("L4"); const r = (await lateReqs(b.id))[0]; ok(r, "ต้องผ่าน RF-3/RF-6 ก่อน"); if ((await reqRow(r?.id)).status === "QUOTED") V(await approve(r?.id, b), "อนุมัติ");
    const w0 = await writeCount(b); const c0 = (await reqRow(r?.id)).computed;
    try {
      await pool.query(`UPDATE "TripBooking" SET status = 'CONFIRMED' WHERE id = $1`, [b.id]); codeR(await execute(r?.id, b), "STATE_CONFLICT", "ป้าย LATE + CONFIRMED", "INTEGRITY");
      await pool.query(`UPDATE "TripBooking" SET status = 'EXPIRED' WHERE id = $1`, [b.id]); await pool.query(`UPDATE "TripRefundRequest" SET computed = computed - 'path' WHERE id = $1`, [r?.id]);
      codeR(await execute(r?.id, b), "STATE_CONFLICT", "EXPIRED + ไม่มีป้าย", "INTEGRITY");
      eq((await writeCount(b)).slice(0, 3), w0.slice(0, 3), "ไม่มีแถวเงิน/คำขอ/hold ใหม่");
    } finally { await pool.query(`UPDATE "TripBooking" SET status = 'EXPIRED' WHERE id = $1`, [b.id]); await pool.query(`UPDATE "TripRefundRequest" SET computed = $2::jsonb WHERE id = $1`, [r?.id, JSON.stringify(c0)]); }
  });
  await st("EX-7", "[service] ตัวควบคุม T0.7 (refund.ts:754–756 คงไว้นอกทาง LATE): การจองปกติ PAID ที่มีแถว RETAINED ก่อนหน้า (แถวตรง) + คำขอ CUSTOMER APPROVED ⇒ execute ยัง STATE_CONFLICT INTEGRITY", async () => {
    needFix(); await mkDep("d_EX7"); const b = await mkBk("EX7", "d_EX7", { pay: "PAY_LATER", now: NOW0 }); V(await pay(b, PAYABLE), "จ่ายครบ");
    const r = V(await call("requestTripRefund", staff({ now: addMs(NOWL, HOUR) }), { bookingId: b.id, expectedVersion: num((await bk(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), "คำขอ");
    if ((await reqRow(r.requestId)).status === "QUOTED") V(await approve(r.requestId, b), "อนุมัติ");
    await insertRow("TripMoneyEvent", { id: rid("tme"), tenantId: tA, unitId: uA, bookingId: b.id, kind: "RETAINED", amountSatang: 1, vatSatang: 0, passThroughSatang: 0, dueId: null, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `qc-ret:${hex(8)}`, createdAt: NOWL, updatedAt: NOWL });
    // แถวใหม่เปลี่ยนข้อเท็จจริงเงิน ⇒ ครั้งแรก requote (QUOTE_REFRESHED · ของเดิม) → อนุมัติใหม่ → execute ⇒ INTEGRITY
    let x = await execute(r.requestId, b); if (x.ok === false && tags(x).includes("QUOTE_REFRESHED")) { V(await approve(r.requestId, b), "อนุมัติใหม่หลัง requote"); x = await execute(r.requestId, b); }
    codeR(x, "STATE_CONFLICT", "RETAINED ก่อนหน้า", "INTEGRITY");
  });
  await st("EX-8", "[code] มติ R4-6: executeLateRefund ตรวจยอดคืนต่อกลุ่มช่องทางเงิน (tenderGroupOf) ≤ ที่รับ ⇒ VALIDATION OVER_REFUND — ระดับโค้ด เพราะทางจริงสร้างไม่ได้ (ทาง LATE รับเฉพาะโอน/พร้อมเพย์ = กลุ่ม BANK เดียว · แผนคืนต่อใบ ≤ คงเหลือของใบ ⇒ ต่อกลุ่มเกินไม่ได้โดยไม่ปลอมแถว)", () => {
    const r = stripComments(read(MOD + "refund.ts")); const b = fnBody(r, "executeLateRefund"); ok(b, "ไม่มี executeLateRefund"); const bad: string[] = [];
    if (!/tenderGroupOf\(/.test(b)) bad.push("ไม่จัดกลุ่มช่องทาง (tenderGroupOf)"); if (!/OVER_REFUND/.test(b)) bad.push("ไม่มี OVER_REFUND"); if (!/<\s*0|>\s*\w*(received|got|rcv)/i.test(b)) bad.push("ไม่มีการเทียบยอดต่อกลุ่ม");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("EX");

  // ═══════════════ DP รอบ · สินค้า ═══════════════
  console.log("\n── DP: รอบ · สินค้า (P8 — ตัดสินตรงกับตัวถือ · ไม่มี abort) ──");
  const refundCase = async (k: string, reason: string) => {
    const b = B(k); const r = await late(b, DEP1); ok(r.ok === true, `${k}: ต้อง ok (ไม่ abort) ได้ ${fmt(r)}`); const v = asRec(r.value) ?? r;
    eq([outcome(v), (await bk(b.id)).status, (await lateRcv(b.id)).map((e) => [...sig(e), e.dueId ?? null]), reqSig((await lateReqs(b.id))[0]).slice(0, 2), (await holdsOf(b.id)).filter((h) => h.status !== "EXPIRED").length],
      [["REFUND", reason], "EXPIRED", [[...T.r210, null]], ["QUOTED", 210_000], 0], k);
  };
  await st("DP-1", "[service] DC: รอบ dC ร้านยกเลิก (cancelDepartureWithBookings จริง) ⇒ REFUND DEPARTURE_CLOSED · ใบรับ + QUOTED 210,000 · การจอง EXPIRED ไม่มีแถว TripDepartureCancelOutcome · คำขอ LATE ไม่ถูกถอนเมื่อ cX ถูก resolve (PC-4)", async () => {
    await refundCase("DC", "DEPARTURE_CLOSED"); const b = B("DC");
    eq((await q(`SELECT 1 FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [b.id])).length, 0, "ไม่มีแถวผล"); eq((await lateReqs(b.id)).map((r) => r.status), ["QUOTED"], "คำขอคงอยู่");
  });
  await st("DP-2", "[service] ST (ออกแล้ว · แถวตรง startsAt < NOWL) ⇒ REFUND STARTED · CU (ปิดรับหน้าร้าน cutoff DEPARTURE 60 วัน) ⇒ REFUND CUTOFF · ตัวควบคุม CU2 (ปิดรับเฉพาะ WEB) ⇒ REVIVED", async () => {
    await refundCase("ST", "STARTED"); await refundCase("CU", "CUTOFF"); eq(outcome(await lateOk(B("CU2"), DEP1)), ["REVIVED", null], "CU2");
  });
  await st("DP-3", "[service] NS: archiveProduct(PX) จริงหลังหมดเวลา ⇒ REFUND NOT_SELLABLE · ผล ok (ไม่ใช่ SLOT_CLOSED/BUSY/INTEGRITY) · ใบรับ + คำขอถูกเขียน · ไม่มี hold ใหม่", () => refundCase("NS", "NOT_SELLABLE"));
  await st("DP-4", "[service] NO: ตัวเลือกของรอบถูกปิด (TripOption.active false · แถวตรง) ⇒ REFUND NOT_SELLABLE · ok · ไม่มี abort", () => refundCase("NO", "NOT_SELLABLE"));
  await st("DP-5", "[service] SS: หยุดขายช่องทางหน้าร้าน (stopSell COUNTER · แถวตรง) ⇒ REFUND NOT_SELLABLE · FUL: รอบสถานะ FULL (แถวตรง · ยังมีที่ตามตัวนับ) ⇒ REFUND SOLD_OUT (ตัวถือ blockOf(…, false) ปฏิเสธ FULL ⇒ ห้ามตัดสินฟื้น · P8)", async () => {
    await refundCase("SS", "NOT_SELLABLE"); await refundCase("FUL", "SOLD_OUT");
  });
  await st("DP-6", "[db] ไม่มี \"ตัดสินแล้วถือล้ม\": หลังกลุ่ม RV/RF/OV/DP ไม่มี AuditLog/แถว ops ที่มี CHECK_23514 หรือ INTEGRITY ของร้านทดสอบ · ทุกรอบของร้านผ่านค่าคงที่ที่นั่ง", async () => {
    needFix(); const bad: string[] = [];
    for (const d of Object.values(DEP)) { const s = await seatInv(d); if (s) bad.push(`${d.slice(-8)} ${s}`); }
    const ops = await q<Rec>(`SELECT action, after FROM "AuditLog" WHERE "tenantId" = ANY($1::text[]) AND (after::text LIKE '%CHECK_23514%')`, [[tA, tB, tC]]); if (ops.length) bad.push(`ops CHECK_23514 ${ops.length}`);
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("DP-7", "[service] มติ R3-3: คอลัมน์ cutoffAt ของรอบเลยแล้ว (แถวตรง · ค่าตั้ง cutoff ยังเปิด) ⇒ REFUND CUTOFF · ok ไม่มี abort (ตัวถือ SQL ใช้คอลัมน์นี้ ⇒ ห้ามตัดสินฟื้นแล้วถือล้ม) · ตัวควบคุม CU2 (DP-2) ยัง REVIVED", () => refundCase("CA", "CUTOFF"));
  groupLine("DP");

  // ═══════════════ PR โค้ดส่วนลด ═══════════════
  console.log("\n── PR: โค้ดส่วนลด (§5.5) ──");
  const promoRule = async (code: string) => (await q<Rec>(`SELECT id, "usedCount", params FROM "TripPriceRule" WHERE "tenantId" = $1 AND code = $2`, [tA, code]))[0] ?? {};
  const redOf = async (bid: string) => q<Rec>(`SELECT * FROM "TripPromoRedemption" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const consume = async (b: Bk) => call("onTripBookingExpired", { tenantId: b.tenant, unitId: b.unit, bookingId: b.id });
  const otherUse = async (key: string, code: string) => { await mkDep(`d_${key}`); const o = await mkBk(key, `d_${key}`, { promo: code, pay: "PAY_LATER", now: addMs(NOWX, 3 * MIN) }); V(await pay(o, 750_000), `จ่าย ${key}`); return o; };
  await st("PR-1", "[service] L9: consumer trips.booking.expired จริง (onTripBookingExpired) คืนโค้ด maxUses 1 · อีกการจองใช้จน usedCount 1 = max ⇒ late 189,000 ⇒ REFUND PROMO_UNAVAILABLE (ไม่ throw) · redemption คง RELEASED · usedCount 1 · ใบ 189,000/0/12,364 null · QUOTED 189,000", async () => {
    const b = B("P9"); const c = V(await consume(b), "consumer"); eq(num(c.released), 1, "คืนโค้ด"); await otherUse("P9o", PROMO.P1 as string);
    eq(num((await promoRule(PROMO.P1 as string)).usedCount), 1, "usedCount ก่อน");
    const v = await lateOk(b, 189_000);
    eq([outcome(v), (await redOf(b.id)).map((r) => r.status), num((await promoRule(PROMO.P1 as string)).usedCount), (await lateRcv(b.id)).map((e) => [...sig(e), e.dueId ?? null]), reqSig((await lateReqs(b.id))[0]).slice(0, 2)],
      [["REFUND", "PROMO_UNAVAILABLE"], ["RELEASED"], 1, [[...T.r189, null]], ["QUOTED", 189_000]], "ผล");
  });
  await st("PR-2", "[service] L9′ maxUses 2 (consumer คืนแล้ว · อีกการจองใช้ 1) ⇒ REVIVED · redemption แถวเดิมกลับ ACTIVE (ไม่เพิ่มแถว) · usedCount 2 · ใบรับ 189,000/0/12,364 ผูกงวด 1 (ราคาลดเดิม)", async () => {
    const b = B("P9b"); V(await consume(b), "consumer"); await otherUse("P9bo", PROMO.P2 as string); const r0 = await redOf(b.id);
    const v = await lateOk(b, 189_000); const r1 = await redOf(b.id); const d = await dues(b.id);
    eq([outcome(v), r1.map((r) => [r.id, r.status]), num((await promoRule(PROMO.P2 as string)).usedCount), (await evs(b.id, "RECEIVED")).map((e) => [...sig(e), e.dueId === d[0]?.id])], [["REVIVED", null], r0.map((r) => [r.id, "ACTIVE"]), 2, [[...T.r189, true]]], "ผล");
  });
  await st("PR-3", "[service] ฟื้นก่อน consumer ทำงาน (redemption ยัง ACTIVE) ⇒ REVIVED · redemption คง ACTIVE · usedCount ไม่เปลี่ยน · รัน consumer หลังฟื้น ⇒ released 0 (ล็อกการจองก่อนคืน · C-W14b-10) · usedCount ไม่ลด", async () => {
    const b = B("PR3"); const u0 = num((await promoRule(PROMO.P4 as string)).usedCount); eq((await redOf(b.id)).map((r) => r.status), ["ACTIVE"], "ก่อน");
    eq(outcome(await lateOk(b, 189_000)), ["REVIVED", null], "ฟื้น"); const c = V(await consume(b), "consumer");
    eq([num(c.released), (await redOf(b.id)).map((r) => r.status), num((await promoRule(PROMO.P4 as string)).usedCount)], [0, ["ACTIVE"], u0], "หลัง consumer");
  });
  await st("PR-4", `[service] consumer ∥ late (ยิงพร้อมกันจริง ${RC_ROUNDS} รอบ · โค้ดเดียว maxUses 50) ⇒ (REVIVED ∧ ACTIVE ∧ usedCount นับ) หรือ (REFUND PROMO_UNAVAILABLE ∧ RELEASED) เท่านั้น · ไม่มี 40P01`, async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`PR4_${i}`); const inp = await lateIn(b, 189_000);
      const [c, l] = await Promise.all([consume(b), callF(lateFn("acceptLatePayment"), "acceptLatePayment", tc("oa"), inp, { now: NOWL })]); noDeadlock([c, l]);
      const v = asRec(l.value) ?? l; const rs = (await redOf(b.id)).map((r) => r.status);
      const okk = (v.outcome === "REVIVED" && isDeepStrictEqual(rs, ["ACTIVE"])) || (v.outcome === "REFUND" && v.reason === "PROMO_UNAVAILABLE" && isDeepStrictEqual(rs, ["RELEASED"]));
      if (!okk) bad.push(`รอบ ${i}: ${fmt(outcome(v))} ${rs.join(",")}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("PR-5", "[service] ช่วงวันของโค้ดหมด (params.validTo ก่อนวันรับเงิน · แถวตรง) + redemption RELEASED (consumer จริง) ⇒ REFUND PROMO_UNAVAILABLE ไม่ throw", async () => {
    const b = B("PR5"); V(await consume(b), "consumer"); const ru = await promoRule(PROMO.P5 as string);
    await pool.query(`UPDATE "TripPriceRule" SET params = params || '{"validTo":"2027-02-28"}'::jsonb WHERE id = $1`, [ru.id]);
    eq(outcome(await lateOk(b, 189_000)), ["REFUND", "PROMO_UNAVAILABLE"], "ผล");
  });
  await st("PR-6", "[service] PU-3/L9″ ป้ายลบผู้จอง (W1.2b · onBookerPartyErased จริง ⇒ booker {v:1, erased:true}) + redemption RELEASED ⇒ REFUND PROMO_UNAVAILABLE (ไม่มี contactKey · ไม่ throw · P9) · ไม่มีโค้ด (PU3) ⇒ REVIVED (ป้ายไม่ใช่ BOOKER_PURGED)", async () => {
    const b = B("P9c"), p = B("PU3"); V(await consume(b), "consumer");
    for (const x of [b, p]) { const pid = (await bk(x.id)).bookerPartyId; ok(pid, `${x.key} ไม่มี bookerPartyId`); await call("onBookerPartyErased", { tenantId: tA, payload: { partyId: pid } }); eq(asRec(asRec((await bk(x.id)).policySnapshot)?.booker), { v: 1, erased: true }, `ป้าย ${x.key}`); }
    eq(outcome(await lateOk(b, 189_000)), ["REFUND", "PROMO_UNAVAILABLE"], "มีโค้ด"); eq(outcome(await lateOk(p, DEP1)), ["REVIVED", null], "ไม่มีโค้ด");
  });
  await st("PR-7", "[service] มติ R3-7: การจองที่ร้านเลือกลูกค้าจากรายชื่อ (bookTripsNow booker.partyId) + โค้ดส่วนลด · consumer คืนโค้ดแล้ว (RELEASED) · กฎโค้ดยังใช้ได้ (maxUses 50) ⇒ ไม่ฟื้น · REFUND PROMO_UNAVAILABLE (คืนเต็ม · ไม่ throw) · ตัวควบคุม PR-2 (ผู้จองพิมพ์ชื่อ/เบอร์ + โค้ด) ⇒ REVIVED", async () => {
    const b = B("PRP"); ok((await bk(b.id)).bookerPartyId === (await bk(B("L1").id)).bookerPartyId, "ฟิกซ์เจอร์ไม่ได้ผูก Party ที่เลือก"); V(await consume(b), "consumer");
    const v = await lateOk(b, 189_000);
    eq([outcome(v), (await bk(b.id)).status, reqSig((await lateReqs(b.id))[0]).slice(0, 2), (await redOf(b.id)).map((r) => r.status)], [["REFUND", "PROMO_UNAVAILABLE"], "EXPIRED", ["QUOTED", 189_000], ["RELEASED"]], "ผล");
  });
  groupLine("PR");

  // ═══════════════ GR งวด / X11 ═══════════════
  console.log("\n── GR: งวด / X11 (P9 · ร้าน tC X11 = 24) ──");
  await st("GR-1", "[service] LG1 (จอง 2027-03-30 10:00 · รับ 14:00 · งวด 2 ครบ 03-31 23:59 = +33:59 > 24) 210,000 ⇒ REVIVED PART_PAID · งวด 2 dueAt คงเดิม (ไม่ย้าย)", async () => {
    const b = B("LG1"); const d0 = await dues(b.id); const v = await lateOk(b, DEP1, { now: BKK("2027-03-30", "14:00") });
    eq([outcome(v), v.status, (await dues(b.id)).map((d) => isoOf(d.dueAt))], [["REVIVED", null], "PART_PAID", d0.map((d) => isoOf(d.dueAt))], "ผล"); eq(isoOf(d0[1]?.dueAt).slice(0, 16), BAL_DUE_PREFIX, "dueAt งวด 2"); CH.LG1 = "1";
  });
  await st("GR-2", "[job] LG1 ต่อ: runPaymentDue(tC) ณ รับ + 24 ชม. (2027-03-31T07:00Z) ⇒ งวด 2 ไม่ OVERDUE · ไม่มีคำขอ · ณ 2027-04-01T17:00Z (dueAt + 24 ชม. + 1 นาที) ⇒ งวด 2 OVERDUE + AUTO_RELEASE ยื่นคำขอ QUOTED (กฎกลาง: มีใบรับ rcv:late: ⇒ ไม่อนุมัติเองแม้ X12 สูงสุด)", async () => {
    need("LG1", "GR-1"); const b = B("LG1");
    await call("runPaymentDue", new Date("2027-03-31T07:00:00Z"), { tenantIds: [tC] }); eq([(await dues(b.id))[1]?.status, (await reqs(b.id)).length], ["OPEN", 0], "+24 ชม.");
    await call("runPaymentDue", new Date("2027-04-01T17:00:00Z"), { tenantIds: [tC] }); const rq = await reqs(b.id);
    eq([(await dues(b.id))[1]?.status, rq.map((r) => r.status)], ["OVERDUE", ["QUOTED"]], "เลยกำหนด + AUTO_RELEASE");
  });
  await st("GR-3", "[service] LG2 (จอง 03-30 23:00 · รับ 03-31 08:00 · งวด 2 ครบใน 15:59 ≤ 24) 210,000 ⇒ REFUND SHORT (dueNow 820,000) · ใบ 210,000/0/13,738 null · QUOTED 210,000", async () => {
    const b = B("LG2"); const v = await lateOk(b, DEP1, { now: BKK("2027-03-31", "08:00") });
    eq([outcome(v), (await lateRcv(b.id)).map((e) => [...sig(e), e.dueId ?? null]), reqSig((await lateReqs(b.id))[0]).slice(0, 2)], [["REFUND", "SHORT"], [[...T.r210, null]], ["QUOTED", 210_000]], "ผล");
  });
  await st("GR-4", "[service] quoteLatePayment คืน dueNowSatang: LG1-แบบ ณ 03-30 14:00 = 210,000 · LG2-แบบ ณ 03-31 08:00 = 820,000 (การจองหมดเวลาสะอาดของ tC · ไม่เขียนอะไร)", async () => {
    const b = B("PU1"); const w0 = await writeCount(b); // PU1 จองที่ NOW0 ⇒ งวด 2 ครบ 03-31 23:59 เหมือนกัน
    const a = V(await quoteLate(b, { now: BKK("2027-03-30", "14:00") }), "quote"), c = V(await quoteLate(b, { now: BKK("2027-03-31", "08:00") }), "quote");
    eq([num(a.dueNowSatang), num(c.dueNowSatang)], [210_000, 820_000], "dueNow"); eq(await writeCount(b), w0, "ไม่เขียน");
  });
  groupLine("GR");

  // ═══════════════ PM สิทธิ์ ═══════════════
  console.log("\n── PM: สิทธิ์ (§9 · บริการอ่าน membership สด) ──");
  await st("PM-1", "[service] PMa: view (ระดับดู) FORBIDDEN · pay (มีแต่ payment.record) FORBIDDEN · lvl (ระดับใช้งานล้วน · ไม่มี payment.record อ่อนไหว) FORBIDDEN · MANAGER หน่วย uA2 NOT_FOUND · ผู้ใช้ร้าน B NOT_FOUND — ไม่มีการเขียน · เพิ่ม booking.create ให้ pay ในฐานแล้วเรียกซ้ำ ⇒ ผ่าน (membership สด)", async () => {
    const b = B("PMa"); const w0 = await writeCount(b); const bad: string[] = [];
    for (const [who, code] of [["view", "FORBIDDEN"], ["pay", "FORBIDDEN"], ["lvl", "FORBIDDEN"], ["mgx", "NOT_FOUND"], ["ob", "NOT_FOUND"]] as const) { const r = await late(b, DEP1, { who }); if (!(r.ok === false && r.code === code)) bad.push(`${who}: ${fmt(r).slice(0, 80)}`); }
    if (!isDeepStrictEqual(await writeCount(b), w0)) bad.push("มีการเขียน");
    await pool.query(`UPDATE "Membership" SET permissions = permissions || '{"trips.booking.create": true}'::jsonb WHERE id = $1`, [U.pay?.membershipId]);
    try { const r = await late(b, DEP1, { who: "pay" }); if (r.ok !== true) bad.push(`pay หลังเพิ่มสิทธิ์: ${fmt(r).slice(0, 80)}`); }
    finally { await pool.query(`UPDATE "Membership" SET permissions = permissions - 'trips.booking.create' WHERE id = $1`, [U.pay?.membershipId]); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("PM-2", "[service+action] use (ระดับใช้งาน + payment.record) รับได้ทั้งสองผล (PMb เต็ม ⇒ REFUND · PMa ฟื้นแล้วจาก PM-1) · use เรียก decideTripRefundAction / executeTripRefundAction ⇒ FORBIDDEN (ไม่มี refund.approve/execute อ่อนไหว) · appr ⇒ ได้", async () => {
    const b = B("PMb"); const v = await lateOk(b, DEP1, { who: "use" }); eq(outcome(v), ["REFUND", "SOLD_OUT"], "use REFUND");
    const path = `/app/u/${UNIT_SLUG[uA]}/trips/bookings`; const bad: string[] = [];
    for (const [f, inp] of [[MACT.mod?.decideTripRefundAction, { requestId: v.refundRequestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }], [MACT.mod?.executeTripRefundAction, { requestId: v.refundRequestId, idempotencyKey: `x${hex(6)}` }]] as const) {
      const r = await runAction(f, "use", path, [UNIT_SLUG[uA], inp]); if (!(r.ok !== true && (r.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(r.e ?? ""))))) bad.push(`use: ${fmt(r).slice(0, 80)}`);
    }
    const a = await runAction(MACT.mod?.decideTripRefundAction, "appr", path, [UNIT_SLUG[uA], { requestId: v.refundRequestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }]); if (a.ok !== true) bad.push(`appr อนุมัติ: ${fmt(a).slice(0, 80)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  const formOf = (o: Record<string, string | number | boolean>) => { const f = new FormData(); for (const [k, x] of Object.entries(o)) f.set(k, String(x)); return f; };
  await st("PM-3", "[action] acceptLatePaymentAction(slug, FormData) — ทุกช่องถึงบริการ: view ⇒ FORBIDDEN/ForbiddenError · use บน PA1 (เต็ม) ⇒ REFUND SOLD_OUT ยอด/ช่องทาง/เลขอ้างอิงตามฟอร์ม · idempotencyKey เดิม ⇒ replayed · expectedVersion เก่า ⇒ STATE_CONFLICT · amountSatang ต่าง ⇒ IDEMPOTENCY_CONFLICT · unitId ในฟอร์ม (หน่วยอื่น) ถูกทับด้วยหน่วยของ slug · confirmSibling ในฟอร์มถึงบริการ (SIB) · quoteLatePaymentAction ⇒ dueNowSatang", async () => {
    const b = B("PA1"); const path = `/app/u/${UNIT_SLUG[uA]}/trips/bookings`; const f = LAC.mod?.acceptLatePaymentAction; ok(typeof f === "function", `ยังไม่มี acceptLatePaymentAction (${LAC.err.slice(0, 80)})`);
    const v0 = num((await bk(b.id)).version); const K = `ac${hex(8)}`; const ref = `KBANK ${hex(3)}`;
    const fields = { bookingId: b.id, unitId: uA2, expectedVersion: v0, amountSatang: 250_000, tender: "PROMPTPAY", reference: ref, idempotencyKey: K };
    const no = await runAction(f, "view", path, [UNIT_SLUG[uA], formOf(fields)]); ok(no.ok !== true && (no.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(no.e ?? ""))), `view: ${fmt(no)}`);
    const r = await runAction(f, "use", path, [UNIT_SLUG[uA], formOf(fields)]); const v = V(r, "use"); const e = (await lateRcv(b.id))[0];
    eq([outcome(v), num(e?.amountSatang), e?.tender, e?.reference, e?.unitId], [["REFUND", "SOLD_OUT"], 250_000, "PROMPTPAY", ref, uA], "ฟอร์มถึงบริการ");
    ok(replayedOf(await runAction(f, "use", path, [UNIT_SLUG[uA], formOf(fields)])), "คีย์เดิมไม่ replayed");
    codeR(await runAction(f, "use", path, [UNIT_SLUG[uA], formOf({ ...fields, idempotencyKey: `ac${hex(8)}`, reference: `KBANK ${hex(3)}` })]), "STATE_CONFLICT", "expectedVersion เก่า");
    codeR(await runAction(f, "use", path, [UNIT_SLUG[uA], formOf({ ...fields, amountSatang: 250_001 })]), "IDEMPOTENCY_CONFLICT", "เนื้อหาต่าง");
    const s = B("SIB"); codeR(await runAction(f, "use", path, [UNIT_SLUG[uA], formOf({ bookingId: s.id, expectedVersion: num((await bk(s.id)).version), amountSatang: DEP1, tender: "TRANSFER", reference: `SCB ${hex(3)}`, idempotencyKey: `ac${hex(8)}` })]), "STATE_CONFLICT", "พี่น้องไม่ยืนยัน", "SIBLING_BOOKING");
    const qa = LAC.mod?.quoteLatePaymentAction; const qq = V(await runAction(qa, "use", path, [UNIT_SLUG[uA], formOf({ bookingId: B("PA2").id })]), "quoteLatePaymentAction"); ok(Number.isInteger(num(qq.dueNowSatang)), `dueNowSatang ${fmt(qq)}`);
  });
  await st("PM-4", "[code] isSensitiveKey (levels.ts จริง): trips.payment.record จริง (\".payment.record\" อ่อนไหว — ใบ §9 เขียนว่าระดับใช้งานมี · ดู Q-O1) · trips.booking.create เท็จ · trips.refund.approve จริง · trips.refund.execute จริง · permissionsForLevel(trips, USE) มี booking.create ไม่มี payment.record/refund.approve", () => {
    const f = LEVELS.mod?.isSensitiveKey as AnyFn; ok(typeof f === "function", "ไม่มี isSensitiveKey"); const use = USE_PERMS();
    eq([f("trips.payment.record"), f("trips.booking.create"), f("trips.refund.approve"), f("trips.refund.execute"), use["trips.booking.create"] === true, use["trips.payment.record"] === true, use["trips.refund.approve"] === true], [true, false, true, true, true, false, false], "คีย์");
  });
  groupLine("PM");

  // ═══════════════ BP เงินปลอม ═══════════════
  console.log("\n── BP: เงินปลอม (§9 · P6) ──");
  await st("BP-1", "[service] use \"เงินปลอม\" 210,000 บนรอบเต็ม (X12 สูงสุด) ⇒ REFUND · คำขอ QUOTED · ไม่มี audit trips.refund.approve ของคำขอ · ไม่มีอีเวนต์ trips.refund.approved", async () => {
    const b = B("BP1"); const v = await lateOk(b, DEP1, { who: "use" }); CH.BP1 = String(v.refundRequestId);
    eq([(await reqRow(v.refundRequestId)).status, (await auditsOf(tA, "trips.refund.approve", String(v.refundRequestId))).length, (await outboxOf(tA, "trips.refund.approved")).filter((x) => asRec(x.payload)?.bookingId === b.id).length], ["QUOTED", 0, 0], "ผล");
  });
  await st("BP-2", "[service+action] BP-1 ต่อ: executeTripRefund ก่อนอนุมัติ (OWNER) ⇒ STATE_CONFLICT · use เรียก executeTripRefundAction ⇒ FORBIDDEN · ไม่มี REFUNDED", async () => {
    const id = need("BP1", "BP-1"); const b = B("BP1"); codeR(await execute(id, b, { who: "oa" }), "STATE_CONFLICT", "execute ก่อนอนุมัติ");
    const r = await runAction(MACT.mod?.executeTripRefundAction, "use", `/app/u/${UNIT_SLUG[uA]}/trips/bookings`, [UNIT_SLUG[uA], { requestId: id, idempotencyKey: `x${hex(6)}` }]);
    ok(r.ok !== true && (r.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(r.e ?? ""))), `use execute: ${fmt(r)}`); eq((await evs(b.id, "REFUNDED")).length, 0, "ไม่มี REFUNDED");
  });
  await st("BP-3", "[service] ฟื้นด้วยเงินปลอมแล้วร้านยกเลิกรอบ (P6 · §6.4): use ฟื้น DC2 210,000 → OWNER cancelDepartureWithBookings (confirmBookings 1) → resolveCancelledBooking REFUND ⇒ ok · คำขอ DEPARTURE_CANCEL **QUOTED** (ไม่ APPROVED · ไม่ INTEGRITY) · ตัวควบคุม PC-4 ยัง APPROVED", async () => {
    const b = B("DC2"); eq(outcome(await lateOk(b, DEP1, { who: "use" })), ["REVIVED", null], "ฟื้น");
    V(await call("cancelDepartureWithBookings", tc("oa"), { unitId: uA, departureId: b.dep, expectedVersion: num((await depRow(b.dep)).version), kind: "EXTERNAL", reason: "คลื่นลมแรง", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: addMs(NOWL, HOUR) }), "ยกเลิกรอบ");
    const r = V(await call("resolveCancelledBooking", tc("oa"), { unitId: uA, bookingId: b.id, expectedVersion: num((await bk(b.id)).version), choice: "REFUND", idempotencyKey: `rs${hex(6)}` }, { now: addMs(NOWL, 2 * HOUR) }), "resolve REFUND (ต้องไม่ INTEGRITY)");
    const rq = await reqRow(r.refundRequestId); eq([rq.status, asRec(rq.computed)?.path, num(rq.amountSatang)], ["QUOTED", "DEPARTURE_CANCEL", DEP1], "คำขอ"); CH.BP3 = String(r.refundRequestId);
  });
  await st("BP-4", "[service] BP-3 ต่อ: OWNER อนุมัติ → แถวตรงเพิ่มหลักฐานเก็บแทน → executeTripRefund ⇒ QUOTE_REFRESHED · คำขอกลับ QUOTED (การอนุมัติซ้ำของ T1.6 ใน requoteApproved ถูกปิดด้วยกฎกลาง)", async () => {
    const id = need("BP3", "BP-3"); const b = B("DC2"); V(await approve(id, b, { who: "oa" }), "อนุมัติ");
    await insertRow("TripPassThroughEvidence", { id: rid("ev"), tenantId: tA, unitId: uA, departureId: b.dep, bookingId: b.id, extraKind: "PARK_FEE", paidToPayee: "กรมอุทยาน", amountSatang: PARK, paidAt: addMs(NOWL, HOUR), fileIds: [], updatedAt: new Date() });
    codeR(await execute(id, b, { who: "oa" }), "STATE_CONFLICT", "execute", "QUOTE_REFRESHED"); eq((await reqRow(id)).status, "QUOTED", "ไม่อนุมัติซ้ำ");
  });
  await st("BP-5", "[service] ฟื้นด้วยเงินปลอม → requestTripRefund CUSTOMER (requestCore · X12 สูงสุด) ⇒ QUOTED · ตัวควบคุม: การจองที่จ่ายด้วย recordTripPayment ปกติ ⇒ APPROVED ตาม X12", async () => {
    const b = B("BP5"); await lateOk(b, DEP1, { who: "use" }); await mkDep("d_BP5c"); const c = await mkBk("BP5c", "d_BP5c", { pay: "PAY_LATER", now: NOW0 }); V(await pay(c, DEP1), "ตัวควบคุมจ่ายมัดจำ");
    const rq = async (x: Bk) => (await reqRow(V(await call("requestTripRefund", staff({ now: addMs(NOWL, HOUR) }), { bookingId: x.id, expectedVersion: num((await bk(x.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), `คำขอ ${x.key}`).requestId)).status;
    eq([await rq(b), await rq(c)], ["QUOTED", "APPROVED"], "สถานะ");
  });
  await st("BP-6", "[service] เลขอ้างอิงไม่ซ้ำทั้งร้าน (P9 · lower(trim)): BA รับด้วย \"BBL 123/45\" → BB (คนละรอบ คนละผู้จอง) ด้วย \" bbl 123/45 \" ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED ไม่มีการเขียน · ร้าน tB ใช้เลขเดียวกันได้ · ใบรับปกติ (recordTripPayment) ที่มีเลข \"KTB 999/1\" ก็นับ", async () => {
    const a = B("BA"), b = B("BB"), x = B("XB"); await lateOk(a, DEP1, { ref: "BBL 123/45" }); const w0 = await writeCount(b);
    codeR(await late(b, DEP1, { ref: " bbl 123/45 " }), "IDEMPOTENCY_CONFLICT", "เลขซ้ำ", "REFERENCE_ALREADY_USED"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
    V(await late(x, DEP1, { ref: "BBL 123/45" }), "ร้าน tB เลขเดียวกัน");
    await mkDep("d_BPN"); const n = await mkBk("BPN", "d_BPN", { pay: "PAY_LATER", now: NOW0 }); V(await pay(n, DEP1, { ref: "KTB 999/1" }), "ใบรับปกติ");
    codeR(await late(b, DEP1, { ref: "ktb 999/1" }), "IDEMPOTENCY_CONFLICT", "เลขของใบรับปกติ", "REFERENCE_ALREADY_USED");
  });
  await st("BP-7", "[service] มติ R3-8 (ตัวคาดผลของ fileFullRefundInTx ต้องแคบ): รอบ dBP7 ร้านยกเลิก · n1 จ่ายมัดจำก่อนยกเลิก (ไม่มีป้าย LATE · ไม่มีเงินหลังยกเลิก) ⇒ resolve REFUND = APPROVED (positive control: ยังอนุมัติให้เอง) · n2 รับเงินหลังยกเลิก (recordTripPayment โอน+เลขอ้างอิง · F1/H7) ⇒ QUOTED · การจองที่มีใบรับ LATE (BP-3) ⇒ QUOTED — ทุกกรณี ok ไม่ INTEGRITY · ป้าย DEPARTURE_CANCEL", async () => {
    needFix(); await mkDep("d_BP7"); const n1 = await mkBk("BP7n1", "d_BP7", { pay: "PAY_LATER", now: NOW0 }), n2 = await mkBk("BP7n2", "d_BP7", { pay: "PAY_LATER", now: NOW0 });
    V(await pay(n1, DEP1, { now: addMs(NOWL, -3 * HOUR) }), "n1 มัดจำก่อนยกเลิก");
    V(await call("cancelDepartureWithBookings", tc("oa"), { unitId: uA, departureId: n1.dep, expectedVersion: num((await depRow(n1.dep)).version), kind: "EXTERNAL", reason: "คลื่นลมแรง", confirmBookings: 2, idempotencyKey: `cd${hex(6)}` }, { now: addMs(NOWL, -2 * HOUR) }), "ยกเลิกรอบ");
    V(await pay(n2, DEP1, { now: addMs(NOWL, -HOUR), ref: `BP7 ${hex(3)}` }), "n2 รับเงินหลังยกเลิก");
    const res = async (x: Bk) => { const r = V(await call("resolveCancelledBooking", tc("oa"), { unitId: uA, bookingId: x.id, expectedVersion: num((await bk(x.id)).version), choice: "REFUND", idempotencyKey: `rs${hex(6)}` }, { now: NOWL }), `resolve ${x.key} (ต้องไม่ INTEGRITY)`); const q0 = await reqRow(r.refundRequestId); return [q0.status, asRec(q0.computed)?.path]; };
    eq([await res(n1), await res(n2)], [["APPROVED", "DEPARTURE_CANCEL"], ["QUOTED", "DEPARTURE_CANCEL"]], "สถานะตามกฎ");
    const id3 = need("BP3", "BP-3"); eq((await reqRow(id3)).computed && asRec((await reqRow(id3)).computed)?.path, "DEPARTURE_CANCEL", "BP-3 ป้าย");
  });
  groupLine("BP");

  // ═══════════════ ID กันซ้ำ ═══════════════
  console.log("\n── ID: กันซ้ำ (§10) ──");
  const counts = async (b: Bk) => [...(await writeCount(b)).slice(0, 4), (await outboxOf(b.tenant)).length];
  await st("ID-1", "[service] คีย์เดิมเนื้อหาเดิม (L1i) ⇒ replayed · outcome/refundRequestId เดิม · ไม่มีแถวใหม่ (TripMoneyEvent/TripHold/TripRefundRequest/AuditLog/OutboxEvent)", async () => {
    const b = B("L1i"); const K = `id${hex(8)}`; const inp = await lateIn(b, DEP1, { key: K, ref: `ID1 ${hex(3)}` });
    const f = lateFn("acceptLatePayment"); const a = V(await callF(f, "accept", tc("oa"), inp, { now: NOWL }), "ครั้งแรก"); const c0 = await counts(b);
    const r = await callF(f, "accept", tc("oa"), inp, { now: addMs(NOWL, MIN) }); ok(r.ok === true && replayedOf(r), `ซ้ำ: ${fmt(r)}`);
    eq([outcome(asRec(r.value) ?? r), await counts(b)], [outcome(a), c0], "ไม่มีแถวใหม่"); CH.ID1 = JSON.stringify(inp);
  });
  await st("ID-2", "[service] คีย์เดิมเนื้อหาต่าง (amountSatang / reference / tender) ⇒ IDEMPOTENCY_CONFLICT ไม่มีการเขียน", async () => {
    const inp = JSON.parse(need("ID1", "ID-1")) as Rec; const b = B("L1i"); const c0 = await counts(b); const f = lateFn("acceptLatePayment");
    for (const ch of [{ amountSatang: DEP1 + 1 }, { reference: "OTHER 1" }, { tender: "PROMPTPAY" }]) codeR(await callF(f, "accept", tc("oa"), { ...inp, ...ch }, { now: NOWL }), "IDEMPOTENCY_CONFLICT", fmt(ch));
    eq(await counts(b), c0, "ไม่มีการเขียน");
  });
  await st("ID-3", "[service] คีย์ของ L6 (F6 ครั้งแรก) ส่งซ้ำหลัง r1 ถูกถอน ⇒ ok replayed refundRequestId = คำขอเปิดปัจจุบัน หรือ STATE_CONFLICT — ไม่คืน r1 ที่ถอนแล้ว (ใช้ OV4: r1 ถอนเมื่อโอนครั้งที่สอง)", async () => {
    needFix(); await mkDep("d_ID3", { cap: 2 }); const b = await mkBk("ID3", "d_ID3"); await call("runExpireHolds", addMs(NOW0, 25 * MIN), { tenantIds: [tA] }); await fill("fill_ID3", "d_ID3", 2);
    const K = `id3${hex(8)}`; const inp = await lateIn(b, DEP1, { key: K, ref: `ID3 ${hex(3)}` }); const f = lateFn("acceptLatePayment");
    const a = V(await callF(f, "accept", tc("oa"), inp, { now: NOWL }), "ครั้งแรก"); const r2 = V(await late(b, 50_000), "ครั้งที่สอง");
    const again = await callF(f, "accept", tc("oa"), inp, { now: addMs(NOWL, HOUR) });
    ok((again.ok === true && replayedOf(again) && (asRec(again.value) ?? again).refundRequestId === r2.refundRequestId) || (again.ok === false && again.code === "STATE_CONFLICT"), `ซ้ำหลังถอน: ${fmt(again)} (r1 ${a.refundRequestId} r2 ${r2.refundRequestId})`);
  });
  await st("ID-4", "[service] สลิป (§4 G10 · slipGate เดิม): สลิป APPROVED (แถวตรง PaymentSlip TRIPS/TRIP_DUE ชี้งวด 1 ของ ID4) ใช้ครั้งแรก ⇒ ok · ใช้ซ้ำ (คีย์ใหม่) ⇒ IDEMPOTENCY_CONFLICT SLIP_ALREADY_USED หรือ STATE_CONFLICT · สลิปที่ recordTripPayment ใช้แล้ว ⇒ ใช้กับ late ไม่ได้", async () => {
    const b = B("ID4"); const d1 = (await dues(b.id))[0]; ok(d1, "ไม่มีงวด");
    const slip = await insertRow("PaymentSlip", { id: rid("slip"), tenantId: tA, unitId: uA, domain: "TRIPS", refType: "TRIP_DUE", refId: d1?.id, fileId: rid("file"), imageHash: hex(16), expectedSatang: DEP1, amountSatang: DEP1, checks: "{}", status: "APPROVED", createdAt: new Date() });
    V(await late(b, DEP1, { slipId: slip }), "ครั้งแรก"); const r = await late(b, DEP1, { slipId: slip });
    ok(r.ok === false && (asRec(r.details)?.reason === "SLIP_ALREADY_USED" || r.code === "STATE_CONFLICT"), `สลิปซ้ำ: ${fmt(r)}`);
    await mkDep("d_ID4n"); const n = await mkBk("ID4n", "d_ID4n", { now: addMs(NOWL, -10 * MIN) }); const dn = (await dues(n.id))[0];
    const s2 = await insertRow("PaymentSlip", { id: rid("slip"), tenantId: tA, unitId: uA, domain: "TRIPS", refType: "TRIP_DUE", refId: dn?.id, fileId: rid("file"), imageHash: hex(16), expectedSatang: DEP1, amountSatang: DEP1, checks: "{}", status: "APPROVED", createdAt: new Date() });
    V(await call("recordTripPayment", staff({ now: addMs(NOWL, -5 * MIN) }), { bookingId: n.id, amountSatang: DEP1, tender: "TRANSFER", slipId: s2, idempotencyKey: `p${hex(6)}` }), "recordTripPayment ด้วยสลิป");
    ok((await late(b, DEP1, { slipId: s2 })).ok !== true, "สลิปที่ใช้แล้วยังรับได้");
  });
  await st("ID-5", "[service] expectedVersion เก่า (ID5 · version − 1) ⇒ STATE_CONFLICT ไม่มีการเขียน", async () => {
    const b = B("ID5"); const w0 = await writeCount(b); codeR(await late(b, DEP1, { version: num((await bk(b.id)).version) - 1 }), "STATE_CONFLICT", "รุ่นเก่า"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
  });
  await st("ID-6", "[service] มติ R3-10 ทิศ LATE→LATE และ recordTripPayment→LATE: RT ฟื้นด้วยสลิป S + เลขอ้างอิง \"RT REF n\" · RT2 ใช้เลขเดิม (ตัวพิมพ์/ช่องว่างต่าง) ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED · ใบรับปกติ (recordTripPayment) เลข \"RT2 KTB n\" แล้ว RT2 ใช้เลขนั้น ⇒ REFERENCE_ALREADY_USED · ตัวควบคุม: RT2 เลขใหม่ ⇒ ok · ไม่มีการเขียนในกรณีปฏิเสธ", async () => {
    const rt = B("RT"), rt2 = B("RT2"); const d1 = (await dues(rt.id))[0]; ok(d1, "ไม่มีงวดของ RT"); const ref = `RT REF ${hex(3)}`;
    const slip = await insertRow("PaymentSlip", { id: rid("slip"), tenantId: tA, unitId: uA, domain: "TRIPS", refType: "TRIP_DUE", refId: d1?.id, fileId: rid("file"), imageHash: hex(16), expectedSatang: DEP1, amountSatang: DEP1, checks: "{}", status: "APPROVED", createdAt: new Date() });
    eq(outcome(await lateOk(rt, DEP1, { slipId: slip, ref })), ["REVIVED", null], "RT ฟื้นด้วยสลิป"); CH.RTslip = slip; CH.RTref = ref;
    const w0 = await writeCount(rt2); codeR(await late(rt2, DEP1, { ref: `  ${ref.toLowerCase()} ` }), "IDEMPOTENCY_CONFLICT", "LATE→LATE", "REFERENCE_ALREADY_USED");
    await mkDep("d_RTn"); const n = await mkBk("RTn", "d_RTn", { pay: "PAY_LATER", now: NOW0 }); const kref = `RT2 KTB ${hex(3)}`; V(await pay(n, DEP1, { ref: kref }), "ใบรับปกติ");
    codeR(await late(rt2, DEP1, { ref: kref.toUpperCase() }), "IDEMPOTENCY_CONFLICT", "recordTripPayment→LATE", "REFERENCE_ALREADY_USED"); eq(await writeCount(rt2), w0, "ไม่มีการเขียน");
    V(await late(rt2, DEP1, { ref: `RT2 NEW ${hex(3)}` }), "ตัวควบคุมเลขใหม่");
  });
  await st("ID-7", "[service] มติ R3-10/R4-1 ทิศ LATE→recordTripPayment: RT (ฟื้นด้วยสลิป S + เลข R · PART_PAID) · recordTripPayment ด้วยสลิป S ⇒ IDEMPOTENCY_CONFLICT SLIP_ALREADY_USED · ด้วยเลข R (ตัวพิมพ์/ช่องว่างต่าง · ไม่มีสลิป) ⇒ REFERENCE_ALREADY_USED · paid ไม่เปลี่ยน · ไม่มีใบรับใหม่ · ตัวควบคุม: เลขใหม่ ⇒ รับได้", async () => {
    const slip = need("RTslip", "ID-6"), ref = need("RTref", "ID-6"); const rt = B("RT"); const n0 = (await evs(rt.id, "RECEIVED")).length; const bad: string[] = [];
    const p0 = num((await bk(rt.id)).paidSatang);
    const a = await call("recordTripPayment", staff(), { bookingId: rt.id, amountSatang: DEP1, tender: "TRANSFER", slipId: slip, idempotencyKey: `p${hex(6)}` }); if (!(a.ok === false && tags(a).includes("SLIP_ALREADY_USED"))) bad.push(`สลิปของทาง LATE: ${fmt(tags(a))} (ต้อง SLIP_ALREADY_USED)`);
    const b2 = await pay(rt, 100_000, { ref: ` ${ref.toLowerCase()}  ` }); if (!(b2.ok === false && tags(b2).includes("REFERENCE_ALREADY_USED"))) bad.push(`เลขอ้างอิงของทาง LATE (ไม่มีสลิป): ${fmt(tags(b2))} (ต้อง REFERENCE_ALREADY_USED)`);
    if (num((await bk(rt.id)).paidSatang) !== p0) bad.push("paid เปลี่ยน");
    const got = (await evs(rt.id, "RECEIVED")).length - n0 - (a.ok === true ? 1 : 0) - (b2.ok === true ? 1 : 0); if (got !== 0) bad.push(`ใบรับเกิน ${got}`);
    V(await pay(rt, 50_000, { ref: `RT OK ${hex(3)}` }), "ตัวควบคุมเลขใหม่");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("ID");

  // ═══════════════ RC แข่งกัน ═══════════════
  console.log(`\n── RC: แข่งกัน (ยิงพร้อมกันจริง · ${RC_ROUNDS} รอบต่อคู่ · ไม่มี 40P01 · ค่าคงที่ทุกรอบ) ──`);
  const accIn = async (b: Bk, o: LateOpt = {}) => ({ f: lateFn("acceptLatePayment"), inp: await lateIn(b, DEP1, o), ctx: tc(o.who ?? "oa") });
  const fire = (x: { f: AnyFn; inp: Rec; ctx: Rec }, now = NOWL) => callF(x.f, "accept", x.ctx, x.inp, { now });
  await st("RC-1", "[service] พนักงาน 2 คน คีย์ต่าง เลขอ้างอิงเดียวกัน บนการจองเดียว ⇒ สำเร็จ 1 · อีกตัว NOT_EXPIRED / REFERENCE_ALREADY_USED / STATE_CONFLICT · Σ RECEIVED = 210,000 · ค่าคงที่เงิน", async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC1_${i}`); const ref = `RC1 ${hex(4)}`; const a = await accIn(b, { ref, who: "oa" }), c = await accIn(b, { ref, who: "use" });
      const rs = await Promise.all([fire(a), fire(c)]); noDeadlock(rs); const okN = rs.filter((r) => r.ok === true).length;
      const sum = (await evs(b.id, "RECEIVED")).reduce((s, e) => s + num(e.amountSatang), 0); const mi = await moneyInv(b.id);
      if (okN !== 1 || sum !== DEP1 || mi.length) bad.push(`รอบ ${i}: ok ${okN} Σ ${sum} ${mi.join(",")} ${fmt(rs.map(tags))}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-2", "[service] รอบเหลือ 1 ที่ (ความจุ 2 ขาย 1) · ร้าน late (ต้องการ 2) ∥ ปรับความจุ +1 แล้วลูกค้าใหม่ถือ 2 ที่ (bookTripsNow PAY_NOW) — ได้ที่ฝ่ายเดียว · ร้านแพ้ ⇒ REFUND SOLD_OUT · sold + held ≤ ความจุ · ไม่มี 40P01", async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC2_${i}`); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity + 1 WHERE id = $1`, [b.dep]); // แถวตรง: เหลือ 2 พอดีสำหรับฝ่ายเดียว
      const a = await accIn(b); const ctx = staff({ now: NOWL }); const lines = [lineOf(b.dep, "PR", 2)]; const quote = V(await call("quoteTrips", ctx, { lines }, {}), "quote");
      const [l, h] = await Promise.all([fire(a), call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: `ลูกค้าใหม่ ${i}`, phone: `0899${String(i).padStart(2, "0")}${hex(2).slice(0, 4).replace(/[a-f]/g, "1")}` }, pay: { method: "PAY_NOW" } }, {})]);
      noDeadlock([l, h]); const v = asRec(l.value) ?? l; const won = v.outcome === "REVIVED", got = h.ok === true; const inv = await seatInv(b.dep);
      if (won === got || (!won && !(v.outcome === "REFUND" && v.reason === "SOLD_OUT")) || inv) bad.push(`รอบ ${i}: ร้าน ${fmt(outcome(v))} ลูกค้า ${h.ok} ${inv ?? ""}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-3", "[service] พี่น้อง (§10): SIB มีการจองใหม่ของผู้จองเดียวกันในรอบเดียวกัน (ยืนยันแล้ว · เต็ม) ⇒ quoteLatePayment.sibling = รหัสการจองใหม่ · ไม่ confirmSibling ⇒ STATE_CONFLICT SIBLING_BOOKING ไม่มีการเขียน · confirmSibling ⇒ REFUND SOLD_OUT · audit after.siblingCode", async () => {
    const b = B("SIB"), s = B("sib_SIB"); const q0 = V(await quoteLate(b), "quote"); const sib = q0.sibling; const code = typeof sib === "string" ? sib : asRec(sib)?.code;
    eq(code, s.code, "sibling"); const w0 = await writeCount(b);
    codeR(await late(b, DEP1), "STATE_CONFLICT", "ไม่ยืนยัน", "SIBLING_BOOKING"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
    eq(outcome(await lateOk(b, DEP1, { confirmSibling: true })), ["REFUND", "SOLD_OUT"], "ยืนยัน");
    eq(asRec((await auditsOf(tA, "trips.booking.late_payment", b.id))[0]?.after)?.siblingCode, s.code, "audit siblingCode");
  });
  await st("RC-4", "[service] late ∥ runExpireHolds (การจองอื่นของรอบเดียวกันถือค้างหมดเวลาพร้อมกัน) ⇒ held/sold ตรง (ค่าคงที่ที่นั่ง) · late REVIVED · ไม่มี 40P01", async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC4_${i}`); await mkBk(`RC4o_${i}`, `d_RC4_${i}`, { a: 1, now: addMs(NOWL, -20 * MIN) }); const a = await accIn(b);
      const [l, x] = await Promise.all([fire(a), call("runExpireHolds", NOWL, { tenantIds: [tA] })]); noDeadlock([l, x]); const inv = await seatInv(b.dep);
      if ((asRec(l.value) ?? l).outcome !== "REVIVED" || inv) bad.push(`รอบ ${i}: ${fmt(l).slice(0, 80)} ${inv ?? ""}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-5", "[service] late ∥ runPdpaPurge (tC · ณ NOWX + 31 วัน) ⇒ (BOOKER_PURGED ∧ ไม่มีเงิน) หรือ (มีเงิน ∧ piiPurgedAt null) — ไม่มีการจองที่มีเงินถูกลบผู้จอง · ไม่มี 40P01", async () => {
    const bad: string[] = []; const at = addMs(NOWX, 31 * DAY);
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC5_${i}`); const a = await accIn(b, { who: "oc" });
      const [l, p] = await Promise.all([fire(a, at), call("runPdpaPurge", at, { tenantIds: [tC] })]); noDeadlock([l, p]); const r = await bk(b.id);
      const okk = (l.ok === false && tags(l).includes("BOOKER_PURGED") && num(r.paidSatang) === 0) || (l.ok === true && num(r.paidSatang) > 0 && r.piiPurgedAt === null);
      if (!okk) bad.push(`รอบ ${i}: ${fmt(tags(l))} paid ${r.paidSatang} purged ${r.piiPurgedAt}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-6", "[service] late ∥ cancelDepartureWithBookings (confirmBookings 1 = การจองเติม) ⇒ (REVIVED ∧ ยกเลิก BOOKINGS_CHANGED) หรือ (ยกเลิกสำเร็จ ∧ late REFUND DEPARTURE_CLOSED) · ไม่มี 40P01", async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC6_${i}`); const a = await accIn(b);
      const [l, c] = await Promise.all([fire(a), call("cancelDepartureWithBookings", tc("oa"), { unitId: uA, departureId: b.dep, expectedVersion: num((await depRow(b.dep)).version), kind: "EXTERNAL", reason: "คลื่นลม", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: NOWL })]);
      noDeadlock([l, c]); const v = asRec(l.value) ?? l;
      const okk = (v.outcome === "REVIVED" && c.ok === false && tags(c).some((t) => /BOOKINGS_CHANGED/.test(t))) || (c.ok === true && v.outcome === "REFUND" && v.reason === "DEPARTURE_CLOSED");
      if (!okk) bad.push(`รอบ ${i}: late ${fmt(outcome(v))} ยกเลิก ${fmt(tags(c))}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-7", "[service] late ∥ recordTripPayment (advisory pay เดียวกัน) ⇒ recordTripPayment BOOKING_EXPIRED หรือรับหลังฟื้นตามงวด · Σ RECEIVED ≤ payable · ค่าคงที่เงิน · ไม่มี 40P01", async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC7_${i}`); const a = await accIn(b);
      const [l, p] = await Promise.all([fire(a), pay(b, 100_000)]); noDeadlock([l, p]); const sum = (await evs(b.id, "RECEIVED")).reduce((s, e) => s + num(e.amountSatang), 0); const mi = await moneyInv(b.id);
      const okk = l.ok === true && (p.ok === true || tags(p).includes("BOOKING_EXPIRED")) && sum <= PAYABLE && !mi.length;
      if (!okk) bad.push(`รอบ ${i}: late ${fmt(tags(l))} pay ${fmt(tags(p))} Σ ${sum} ${mi.join(",")}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-8", "[service] late ∥ archiveProduct (FOR UPDATE ของสินค้า ชนกับ SHARE ของเรา) ⇒ (REVIVED ∧ archive สำเร็จหลัง commit) หรือ (archive ก่อน ∧ late REFUND NOT_SELLABLE ok) · ไม่มี abort/INTEGRITY · ไม่มี 40P01", async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC8_${i}`); const a = await accIn(b);
      const [l, x] = await Promise.all([fire(a), call("archiveProduct", tc("oa"), { unitId: uA, productId: PRD[`RCA${i}`]?.id, confirm: true, reason: "เลิกขายทดสอบ" })]); noDeadlock([l, x]); const v = asRec(l.value) ?? l;
      const okk = l.ok === true && x.ok === true && (v.outcome === "REVIVED" || (v.outcome === "REFUND" && v.reason === "NOT_SELLABLE"));
      if (!okk) bad.push(`รอบ ${i}: late ${fmt(l).slice(0, 90)} archive ${fmt(x).slice(0, 60)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-9", `[service] มติ R4-3: ทาง LATE 2 คำขอพร้อมกัน การจองเดียว (รอบเต็ม ⇒ ทั้งคู่ผ่านขั้น G) สลิปเดียว เลขอ้างอิงต่าง คีย์ต่าง (${RC_ROUNDS} รอบ) ⇒ สำเร็จ 1 · อีกตัว SLIP_ALREADY_USED/STATE_CONFLICT · ใบรับที่มีสลิปนี้ 1 ใบ · ค่าคงที่เงิน · ไม่มี 40P01`, async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC9_${i}`); const d1 = (await dues(b.id))[0];
      const slip = await insertRow("PaymentSlip", { id: rid("slip"), tenantId: tA, unitId: uA, domain: "TRIPS", refType: "TRIP_DUE", refId: d1?.id, fileId: rid("file"), imageHash: hex(16), expectedSatang: DEP1, amountSatang: DEP1, checks: "{}", status: "APPROVED", createdAt: new Date() });
      const a = await accIn(b, { slipId: slip, ref: `RC9A ${hex(3)}` }), c = await accIn(b, { slipId: slip, ref: `RC9B ${hex(3)}`, who: "use" });
      const rs = await Promise.all([fire(a), fire(c)]); noDeadlock(rs); const okN = rs.filter((r) => r.ok === true).length;
      const n = num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "slipId" = $1`, [slip]))[0]?.n); const mi = await moneyInv(b.id);
      if (okN !== 1 || n !== 1 || mi.length) bad.push(`รอบ ${i}: ok ${okN} ใบรับสลิป ${n} ${mi.join(",")} ${fmt(rs.map(tags))}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-10", `[service] มติ R4-1: ทาง LATE ∥ recordTripPayment พร้อมกัน เลขอ้างอิงเดียวกัน (ตัวพิมพ์/ช่องว่างต่าง) คนละการจอง (${RC_ROUNDS} รอบ) ⇒ สำเร็จรายเดียว · อีกราย REFERENCE_ALREADY_USED · ใบรับที่มีเลขนั้น (lower(trim)) ทั้งร้าน 1 ใบ · ไม่มี 40P01`, async () => {
    const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const b = B(`RC10_${i}`); await mkDep(`d_RC10n_${i}`); const n = await mkBk(`RC10n_${i}`, `d_RC10n_${i}`, { pay: "PAY_LATER", now: NOW0 }); const ref = `RC10 ${hex(4)}`;
      const a = await accIn(b, { ref });
      const rs = await Promise.all([fire(a), pay(n, 100_000, { ref: ` ${ref.toLowerCase()} ` })]); noDeadlock(rs); const okN = rs.filter((r) => r.ok === true).length;
      const loser = rs.find((r) => r.ok !== true); const cnt = num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1 AND kind = 'RECEIVED' AND lower(trim(reference)) = lower($2)`, [tA, ref]))[0]?.n);
      if (okN !== 1 || cnt !== 1 || !(loser && tags(loser).includes("REFERENCE_ALREADY_USED"))) bad.push(`รอบ ${i}: ok ${okN} ใบรับ ${cnt} แพ้ ${fmt(loser ? tags(loser) : null)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("RC");

  // ═══════════════ JB งาน ═══════════════
  console.log("\n── JB: งาน ──");
  await st("JB-1", "[job] ของเดิม: runPaymentDue (tC) ณ NOWL + 1 ชม. ไม่เลือกการจอง EXPIRED (PU1 ไม่มีเงิน · PU2 มีเงินแถวตรง) — งวด OPEN ค้างคง OPEN · ไม่มีคำขอ", async () => {
    const a = B("PU1"), b = B("PU2"); const d0 = [...(await dues(a.id)), ...(await dues(b.id))].map((d) => d.status);
    const j = await call("runPaymentDue", addMs(NOWL, HOUR), { tenantIds: [tC] }); ok(j.ok !== "THROW", fmt(j));
    eq([[...(await dues(a.id)), ...(await dues(b.id))].map((d) => d.status), (await reqs(a.id)).length + (await reqs(b.id)).length], [d0, 0], "ไม่แตะ");
  });
  await st("JB-2", "[job] L1 หลังฟื้น: runPaymentDue (tA) ณ NOWL + 1 ชม. ⇒ ไม่มีงวดของ L1 เป็น OVERDUE (งวด 1 จ่ายแล้ว · งวด 2 ยังไม่ถึง) · ไม่มีคำขอ · การจองหมดเวลาที่มีใบรับ late (F6) งวดไม่ถูกแตะ", async () => {
    need("L1", "RV-1"); const b = B("L1"), f = B("F6"); const f0 = (await dues(f.id)).map((d) => [d.status, isoOf(d.updatedAt)]);
    await call("runPaymentDue", addMs(NOWL, HOUR), { tenantIds: [tA] });
    eq([(await dues(b.id)).map((d) => d.status), (await reqs(b.id)).length, (await dues(f.id)).map((d) => [d.status, isoOf(d.updatedAt)])], [["PAID", "OPEN"], 0, f0], "ผล");
  });
  await st("JB-3", "[job] runExpireHolds หลังฟื้น (ณ NOWL + 1 วัน) ⇒ ไม่แตะการจองที่ฟื้น (L1 คง PART_PAID · sold คง 2)", async () => {
    need("L1", "RV-1"); const b = B("L1"); await call("runExpireHolds", addMs(NOWL, DAY), { tenantIds: [tA] });
    eq([(await bk(b.id)).status, num((await depRow(b.dep)).sold)], ["PART_PAID", 2], "ผล");
  });
  await st("JB-4", "[service] tripCashDay (uA) 2027-03-01: ใบรับ late ของ L1 L4 L5 F6 อยู่ในรายการ (ยอดตามตาราง · RECEIVED) · 2027-03-02: REFUNDED ของ EX-1 (E1 · 210,000)", async () => {
    const c1 = V(await call("tripCashDay", staff(), { businessDate: "2027-03-01" }), "cashDay 03-01"); const ids1 = new Map(asArr(c1.events).map((e) => [String(e.id), e]));
    const bad: string[] = [];
    for (const k of ["L1", "L4", "L5", "F6"]) for (const e of await lateRcv(B(k).id)) { const x = ids1.get(String(e.id)); if (!x || x.kind !== "RECEIVED" || num(x.amountSatang) !== num(e.amountSatang)) bad.push(`${k} ${e.id}`); }
    const c2 = V(await call("tripCashDay", staff(), { businessDate: "2027-03-02" }), "cashDay 03-02"); const e1 = (await evs(B("E1").id, "REFUNDED"))[0];
    if (!e1 || !asArr(c2.events).some((x) => x.id === e1.id && x.kind === "REFUNDED" && num(x.amountSatang) === DEP1)) bad.push("REFUNDED ของ E1 ไม่อยู่ใน 03-02");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("JB");

  // ═══════════════ RP เงินของรอบ · รายงาน ═══════════════
  console.log("\n── RP: เงินของรอบ · รายงาน T1.7 (P5) ──");
  const moneyOf = async (unit: string, dep: string) => V(await call("departureMoneySummary", tc("oa"), { unitId: unit, departureId: dep }, { now: addMs(NOWL, 3 * HOUR) }), "departureMoneySummary");
  const pick = (m: Rec) => [num(m.bookings), num(m.pendingRefundBookings), num(m.seats), num(m.salesSatang), num(m.collectedSatang), num(m.outstandingSatang), num(m.heldSatang)];
  await st("RP-0", "[service] ตัวควบคุม: การจองหมดเวลาที่ไม่มีเงินไม่ถูกอ่านในเงินของรอบ (PGc · รอบของตัวเอง) — ทุกช่องศูนย์ (ก่อนและหลังงาน)", async () => {
    const b = B("PGc"); eq(pick(await moneyOf(uA, b.dep)), [0, 0, 0, 0, 0, 0, 0], "เงินรอบ");
  });
  await st("RP-1", "[service] แผงเงินรอบที่เต็ม (PMb: REFUND SOLD_OUT · อนุมัติแล้วยังไม่โอน · การจองเติมจ่ายครบ 820,000): pendingRefundBookings 1 · heldSatang 210,000 · seats 2 (เฉพาะการจองเติม · ที่นั่ง 0 ของ EXPIRED) · bookings 1 · collected 820,000 (ก่อนงาน: เงิน 210,000 หายจากรอบ) · dF (F6) หลังคืนครบทุกใบ = เท่าก่อนรับเงินทุกช่อง (EXCLUDED)", async () => {
    need("F6r1", "RF-1"); const s0 = SUM.F6; ok(s0, "ไม่มีสรุปก่อนรับ"); const now = await moneyOf(uA, B("F6").dep);
    const d = pick(now).map((x, i) => x - (pick(s0 as Rec)[i] ?? 0));
    eq(d, [0, 0, 0, 0, 0, 0, 0], "F6 หลังคืนครบ = เท่าก่อนรับ (EXCLUDED)");
    const b = B("PMb"); const m = await moneyOf(uA, b.dep); // PMb: REFUND SOLD_OUT ค้าง (อนุมัติใน PM-2 ยังไม่โอน) + การจองเติมจ่ายครบ
    eq([num(m.pendingRefundBookings), num(m.heldSatang), num(m.seats), num(m.bookings), num(m.collectedSatang)], [1, DEP1, 2, 1, PAYABLE], "PMb: รอคืน 1 · ถือ 210,000 · ที่นั่งเฉพาะการจองเติม");
  });
  await st("RP-2", "[service] รอบ dRP (uR) หลัง RPa ฟื้น 210,000 + RPb SHORT 100,000 + RPc OVERPAID 900,000: LIVE 1 (seats 2 · collected 210,000) + PENDING_REFUND 2 (seats 0 · held 1,000,000) · ที่นั่งของรอบ = 2 = sold", async () => {
    const a = B("RPa"), b = B("RPb"), c = B("RPc");
    eq([outcome(await lateOk(a, DEP1)), outcome(await lateOk(b, 100_000)), outcome(await lateOk(c, 900_000))], [["REVIVED", null], ["REFUND", "SHORT"], ["REFUND", "OVERPAID"]], "รับ");
    const m = await moneyOf(uR, a.dep); eq([num(m.bookings), num(m.pendingRefundBookings), num(m.seats), num(m.collectedSatang), num(m.heldSatang), num(m.sold)], [1, 2, 2, DEP1, 1_000_000, 2], "เงินรอบ"); CH.RP2 = "1";
  });
  await st("RP-3", "[service] หลัง EX-1 DONE: รอบของ E1 เท่าก่อนรับเงินทุกช่อง (การจอง EXPIRED net 0 ไม่มีคำขอเปิด ⇒ EXCLUDED · heldSatang กลับ)", async () => {
    need("E1", "EX-1"); const s0 = SUM.E1; ok(s0, "ไม่มีสรุปก่อนรับ"); eq(pick(await moneyOf(uA, B("E1").dep)), pick(s0 as Rec), "เท่าก่อนรับ");
  });
  await st("RP-4", "[service] รายงาน T1.7 ตามวันเดินทาง (basis travel · 2027-04-20 · หน่วย uR · วันจองใช้ไม่ได้เพราะ TripBooking.createdAt มาจากนาฬิกาฐาน — ห้ามผสมนาฬิกา): pendingRefundBookings 2 · heldSatang 1,000,000 · seats 2 · bookings 1 · collected 210,000 (ตรงกับ RP-2)", async () => {
    need("RP2", "RP-2"); const vm = V(await call("loadTripReportVM", tc("oa"), { unitId: uR, from: "2027-04-20", to: "2027-04-20", basis: "travel" }, { now: addMs(NOWL, 3 * HOUR) }), "loadTripReportVM"); const t = asRec(vm.totals) ?? {};
    eq([num(t.pendingRefundBookings), num(t.heldSatang), num(t.seats), num(t.bookings), num(t.collectedSatang)], [2, 1_000_000, 2, 1, DEP1], "totals");
  });
  await st("RP-5", "[service] กระทบ (§7): Σ collected(LIVE) + Σ held(PENDING_REFUND) + Σ retained(CANCELLED) ของรายงาน uR = tripCashDay(uR, 2027-03-01) รับ − คืน", async () => {
    need("RP2", "RP-2"); const vm = V(await call("loadTripReportVM", tc("oa"), { unitId: uR, from: "2027-04-20", to: "2027-04-20", basis: "travel" }, { now: addMs(NOWL, 3 * HOUR) }), "report"); const t = asRec(vm.totals) ?? {};
    const c = V(await call("tripCashDay", staff({ unit: uR }), { businessDate: "2027-03-01" }), "cashDay");
    eq(num(t.collectedSatang) + num(t.heldSatang) + num(t.retainedSatang), num(c.receivedSatang) - num(c.refundedSatang), "กระทบยอด");
  });
  await st("RP-6", "[code] costs.ts readMoneyBookings: สถานะ EXPIRED ถูกอ่านเฉพาะ paidSatang > 0 หรือมีคำขอ path LATE_PAYMENT (เงื่อนไขใน SQL) · report-core pendingRefund รวม EXPIRED ที่ paid − refunded > 0 · ที่นั่ง 0 เมื่อ EXPIRED", () => {
    const c = stripComments(read(MOD + "costs.ts")); const b = c; /* เงื่อนไขอาจเป็นชิ้น SQL ที่ประกาศนอกตัวฟังก์ชัน — ตรวจทั้งไฟล์ (พฤติกรรมตรวจด้วย RP-0..RP-5) */ const r = stripComments(read(MOD + "report-core.ts")); const bad: string[] = [];
    if (!/EXPIRED/.test(b) || !/paidSatang"?[^\n]{0,12}>\s*0/.test(b) || !/LATE_PAYMENT|LATE_PAYMENT_PATH|latePath/i.test(b)) bad.push("readMoneyBookings ไม่มีเงื่อนไข EXPIRED/paid/LATE ใน SQL");
    if (!/EXPIRED/.test(fnBody(r, "bookingMoneyOf")) && !/["']EXPIRED["'][^\n]*\?\s*0/.test(r)) bad.push("bookingMoneyOf ไม่ใส่ที่นั่ง 0 เมื่อ EXPIRED");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RP-7", "[service+db] การ์ดเงินของรอบหลังการจอง EXPIRED ที่คืนครบ (E1 · F6): collected(LIVE) + held(PENDING_REFUND) + retained(CANCELLED) ของ departureMoneySummary = Σ RECEIVED − Σ REFUNDED ของทุกการจองในรอบนั้น (แถวดิบ) · การจอง EXPIRED คืนครบไม่ถูกนับ (net 0)", async () => {
    const bad: string[] = [];
    for (const k of ["E1", "F6"]) {
      const d = B(k).dep; const m = await moneyOf(uA, d);
      const net = num((await q<{ n: number }>(`SELECT COALESCE(sum(CASE WHEN e.kind = 'RECEIVED' THEN e."amountSatang" WHEN e.kind = 'REFUNDED' THEN -e."amountSatang" ELSE 0 END),0)::bigint AS n FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE b."departureId" = $1`, [d]))[0]?.n);
      const card = num(m.collectedSatang) + num(m.heldSatang) + num(m.retainedSatang); if (card !== net) bad.push(`${k}: การ์ด ${card} ≠ แถวดิบ ${net}`);
      if (num((await bk(B(k).id)).paidSatang) !== num((await bk(B(k).id)).refundedSatang)) bad.push(`${k} ยังคืนไม่ครบ (ต้องผ่าน EX ก่อน)`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("RP");

  // ═══════════════ EV อีเวนต์ · audit ═══════════════
  console.log("\n── EV: อีเวนต์ · audit (§12 · ไม่มีข้อมูลบุคคล) ──");
  const pae = async (bid: string) => (await outboxOf(tA, "trips.booking.paid_after_expiry")).filter((x) => asRec(x.payload)?.bookingId === bid);
  await st("EV-1", "[service] trips.booking.paid_after_expiry 1 แถวต่อการรับ · payload คีย์ ⊆ J.1 (bookingId unitId departureId status channel amountSatang outcome reason refundRequestId) · outcome ถูก · คีย์ไม่ซ้ำ F6 ×3 (L6 · L6′ · L10)", async () => {
    const f = await pae(B("F6").id), l1 = await pae(B("L1").id); const J1 = new Set(["bookingId", "unitId", "departureId", "status", "channel", "amountSatang", "outcome", "reason", "refundRequestId"]);
    eq([f.length, new Set(f.map((x) => x.idempotencyKey)).size, l1.length], [3, 3, 1], "จำนวน/คีย์");
    const extra = [...f, ...l1].flatMap((x) => Object.keys(asRec(x.payload) ?? {})).filter((k) => !J1.has(k)); ok(extra.length === 0, `คีย์นอก J.1: ${[...new Set(extra)].join(",")}`);
    eq([asRec(l1[0]?.payload)?.outcome, f.map((x) => asRec(x.payload)?.outcome), f.map((x) => num(asRec(x.payload)?.amountSatang))], ["REVIVED", ["REFUND", "REFUND", "REFUND"], [210_000, 50_000, 210_000]], "เนื้อหา");
  });
  await st("EV-2", "[service] ฟื้น (L1): booking.confirmed + booking.part_paid + payment.received ต่อชิ้น · L2: + booking.paid · คืน (L4): payment.received payload dueId null + refund.requested · ไม่มีอีเวนต์สถานะ (confirmed/cancelled) ในทางคืน", async () => {
    const types = async (b: Bk) => (await outboxOf(tA)).filter((x) => asRec(x.payload)?.bookingId === b.id && x.type !== "trips.booking.paid_after_expiry").map((x) => String(x.type));
    const l1 = await types(B("L1")), l2 = await types(B("L2")), l4 = await types(B("L4"));
    ok(["trips.booking.confirmed", "trips.booking.part_paid", "trips.payment.received"].every((t) => l1.includes(t)), `L1 ${l1.join(",")}`); ok(l2.includes("trips.booking.paid") && l2.filter((t) => t === "trips.payment.received").length === 2, `L2 ${l2.join(",")}`);
    ok(l4.includes("trips.payment.received") && !l4.some((t) => /booking\.(confirmed|cancelled|part_paid|paid)$/.test(t)), `L4 ${l4.join(",")}`);
    const pr = (await outboxOf(tA, "trips.payment.received")).filter((x) => asRec(x.payload)?.bookingId === B("L4").id); eq(pr.map((x) => asRec(x.payload)?.dueId ?? null), [null], "dueId null");
    const r4 = String((await lateReqs(B("L4").id))[0]?.id ?? "-"); ok((await outboxOf(tA, "trips.refund.requested")).some((x) => asRec(x.payload)?.bookingId === B("L4").id || String(x.idempotencyKey).includes(r4)), "ไม่มี refund.requested ของ L4");
  });
  await st("EV-3", "[service] audit trips.booking.late_payment (TripBooking · actor USER = ผู้กด) ครบฟิลด์ §12: outcome reason amountSatang tender reference slipId receiptId(s) refundRequestId version idemKeyHash bodyHash before{status version paidSatang refundedSatang} · trips.refund.request ของคำขอ LATE actorType SYSTEM · trips.payment.record after.late true (ทางคืน)", async () => {
    const b = B("L4"); const a = (await auditsOf(tA, "trips.booking.late_payment", b.id))[0]; ok(a, "ไม่มี audit trips.booking.late_payment");
    const af = asRec(a?.after) ?? {}, bf = asRec(af.before) ?? asRec(a?.before) ?? {};
    eq([a?.actorType, a?.actorId], ["USER", U.oa?.userId], "ผู้กระทำ");
    const miss = ["outcome", "reason", "amountSatang", "tender", "reference", "refundRequestId", "version", "idemKeyHash", "bodyHash"].filter((k) => !(k in af)); if (!("receiptId" in af) && !("receiptIds" in af)) miss.push("receiptId(s)"); if (!("slipId" in af)) miss.push("slipId");
    ok(miss.length === 0, `ขาด ${miss.join(",")}`); eq([bf.status, num(bf.paidSatang), num(bf.refundedSatang), "version" in bf], ["EXPIRED", 0, 0, true], "before");
    const rq = (await lateReqs(b.id))[0]; eq((await auditsOf(tA, "trips.refund.request", String(rq?.id))).map((x) => x.actorType), ["SYSTEM"], "refund.request SYSTEM");
    ok((await auditsOf(tA, "trips.payment.record", b.id)).some((x) => asRec(x.after)?.late === true), "trips.payment.record ไม่มี after.late");
  });
  await st("EV-4", "[code] ป้าย trips.booking.paid_after_expiry ลงทะเบียนใน src/lib/outbox-consumers.ts และ src/lib/automation/labels.ts", () => {
    const bad = ["src/lib/outbox-consumers.ts", "src/lib/automation/labels.ts"].filter((f) => !read(f).includes("trips.booking.paid_after_expiry")); ok(bad.length === 0, `ไม่มีใน ${bad.join(", ")}`);
  });
  await st("EV-5", "[db] ไม่มีข้อมูลบุคคลใน outbox/audit ของใบ (§12): payload OutboxEvent ของการจองที่รับเงินหลังหมดเวลาไม่มีชื่อ/เบอร์ผู้จอง และไม่มีเลขอ้างอิง · audit ของใบ (late_payment · payment.record · refund.*) ไม่มีชื่อ/เบอร์ (เลขอ้างอิงอยู่ใน audit ได้)", async () => {
    needFix(); const keys = ["L1", "L4", "L5", "F6", "BA", "PA1", "SIB"].filter((k) => BK[k] && !BKERR[k]); const bad: string[] = [];
    for (const k of keys) {
      const b = BK[k] as Bk; const refs = (await evs(b.id, "RECEIVED")).map((e) => String(e.reference ?? "")).filter(Boolean);
      const ob = (await outboxOf(tA)).filter((x) => JSON.stringify(x.payload).includes(b.id)).map((x) => JSON.stringify(x.payload));
      for (const s of ob) { if (s.includes(b.phone) || s.includes(b.name)) bad.push(`${k} outbox มีชื่อ/เบอร์`); if (refs.some((r) => s.toLowerCase().includes(r.trim().toLowerCase()))) bad.push(`${k} outbox มีเลขอ้างอิง`); }
      const au = await q<Rec>(`SELECT action, after, before FROM "AuditLog" WHERE "tenantId" = $1 AND ("targetId" = $2 OR after::text LIKE $3) AND (action LIKE 'trips.booking.late%' OR action LIKE 'trips.payment.%' OR action LIKE 'trips.refund.%')`, [tA, b.id, `%${b.id}%`]);
      for (const a of au) { const s = JSON.stringify([a.after, a.before]); if (s.includes(b.phone) || s.includes(b.name)) bad.push(`${k} audit ${a.action} มีชื่อ/เบอร์`); }
    }
    ok(bad.length === 0, [...new Set(bad)].slice(0, 6).join(" · "));
  });
  await st("EV-6", "[db] มติ R3-2/R4-5: audit ของงานอัตโนมัติทางนี้จดชื่องานใน after.by = \"trips.latePayment\" — trips.refund.request ของคำขอ LATE ทุกใบของ F6 (actorType SYSTEM) และ trips.refund.withdraw ของ r1 · ไม่มีข้อมูลบุคคล", async () => {
    const b = B("F6"); const rq = await lateReqs(b.id); ok(rq.length >= 2, "ต้องผ่าน RF-1/RF-4 ก่อน"); const bad: string[] = [];
    for (const r of rq) for (const a of await auditsOf(tA, "trips.refund.request", String(r.id))) if (a.actorType !== "SYSTEM" || asRec(a.after)?.by !== "trips.latePayment") bad.push(`request ${String(r.id).slice(-6)} ${a.actorType}/${asRec(a.after)?.by}`);
    for (const a of await auditsOf(tA, "trips.refund.withdraw", need("F6r1", "RF-1"))) if (asRec(a.after)?.by !== "trips.latePayment") bad.push(`withdraw by ${asRec(a.after)?.by}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("EV");

  // ═══════════════ PG หน้าลูกค้า (ส่วน b1 · ระดับบริการ) ═══════════════
  console.log("\n── PG: หน้าลูกค้า (ส่วนความปลอดภัยของ b1 · openBookReservation) ──");
  let ipN = 0;
  const openRes = async (b: Bk, now = addMs(NOWL, 3 * HOUR)) => {
    const bck = PUBI.mod?.bookClientKey; ok(typeof bck === "function", `ไม่มี bookClientKey (${PUBI.err.slice(0, 60)})`); ipN++; const ck = String((bck as AnyFn)(`100.71.14.${ipN & 255}`)); usedClientKeys.push(ck);
    return callF(BSI.mod?.openBookReservation, "openBookReservation", { shop: SHOP_A, token: b.token, lang: "th", acceptLanguage: "th", clientKey: ck }, { now });
  };
  await st("PG-1", "[service] expiredVMOf (trips-book.ts §1): การจองหมดเวลาที่มีเงิน/คำขอ LATE (F6 · L4) ⇒ vm.expired.rehold null และ vm.expired.full null (ไม่ชวนถือใหม่ · ไม่จ่ายซ้ำ) · ตัวควบคุม: หมดเวลาไม่มีเงิน รอบว่าง (PGc) ยังมี rehold (W1.4a)", async () => {
    const c = await openRes(B("PGc")); ok(c.ok === true, `PGc: ${fmt(c)}`); ok(asRec(asRec(asRec(c.vm)?.expired)?.rehold), `ตัวควบคุม PGc ไม่มี rehold: ${fmt(asRec(c.vm)?.expired)}`);
    for (const k of ["F6", "L4"]) { ok((await lateRcv(B(k).id)).length, `ต้องผ่านข้อรับเงินของ ${k} ก่อน`); const r = await openRes(B(k)); const x = asRec(asRec(r.vm)?.expired); ok(x, `${k} ไม่มี vm.expired`); eq([x?.rehold ?? null, x?.full ?? null], [null, null], k); }
  });
  await st("PG-2", "[service] L1 ที่ฟื้นแล้ว: หน้าเดิมด้วย token เดิม ⇒ vm.state ไม่ใช่ EXPIRED (การจองปกติ · ยอดค้าง 610,000) · ไม่มีก้อนหมดเวลา", async () => {
    need("L1", "RV-1"); const r = await openRes(B("L1")); ok(r.ok === true, fmt(r)); const vm = asRec(r.vm) ?? {};
    eq([vm.state !== "EXPIRED", vm.expired ?? null, num(vm.outstandingSatang)], [true, null, BAL], "หน้า");
  });
  groupLine("PG");

  // ═══════════════ X ข้ามร้าน · อินพุต ═══════════════
  console.log("\n── X: ข้ามร้าน · อินพุต ──");
  await st("X-1", "[service] ข้ามร้าน: การจองของ tB ด้วยผู้ใช้ tA ⇒ NOT_FOUND · unitId ของ tB ⇒ NOT_FOUND · การจองหน่วย uA2 ผ่าน unitId uA ⇒ NOT_FOUND — ไม่มีการเขียน (ส่วนควบคุมของการจองเดิมเขียวก่อนงาน: แถวไม่เปลี่ยน)", async () => {
    const x = B("XB"), a2 = B("XA2"); const w0 = await writeCount(x), w2 = await writeCount(a2);
    const r1 = await late(x, DEP1, { who: "oa", unit: uA }), r2 = await late(x, DEP1, { who: "oa", unit: uB }), r3 = await late(a2, DEP1, { who: "oa", unit: uA });
    eq([await writeCount(x), await writeCount(a2)], [w0, w2], "ไม่มีการเขียน");
    for (const [r, w] of [[r1, "tB ด้วย uA"], [r2, "unitId tB"], [r3, "uA2 ผ่าน uA"]] as const) codeR(r, "NOT_FOUND", w);
  });
  await st("X-2", "[service] อินพุต (zod strict · G2): ฟิลด์เกิน / now ในอินพุต ⇒ VALIDATION · ctx ไม่ใช่ TripCtx ผู้ใช้ (SellCtx) ⇒ NOT_FOUND/FORBIDDEN/VALIDATION · tender CASH/CARD ⇒ VALIDATION TENDER_NOT_ALLOWED · ไม่มี reference ⇒ VALIDATION · amount 0 / 1.5 / INT4 + 1 / \"210000\" ⇒ VALIDATION — ไม่มีการเขียนทุกกรณี", async () => {
    const b = B("X2"); const w0 = await writeCount(b); const bad: string[] = []; const f = lateFn("acceptLatePayment");
    const tryIn = async (inp: Rec, ctx: Rec = tc("oa")) => callF(f, "accept", ctx, inp, { now: NOWL });
    const base = await lateIn(b, DEP1);
    const v = async (r: Rec, w: string, reason?: string) => { try { codeR(r, "VALIDATION", w, reason); } catch (e) { bad.push(errMsg(e)); } };
    await v(await tryIn({ ...base, extra: 1 }), "ฟิลด์เกิน"); await v(await tryIn({ ...base, now: NOWL.toISOString() }), "now ในอินพุต");
    const sc = await tryIn(base, staff()); if (!(sc.ok === false && ["NOT_FOUND", "FORBIDDEN", "VALIDATION"].includes(String(sc.code)))) bad.push(`SellCtx: ${fmt(sc)}`);
    for (const t of ["CASH", "CARD"]) await v(await tryIn({ ...base, tender: t }), t, "TENDER_NOT_ALLOWED");
    const { reference: _r, ...noRef } = base; await v(await tryIn(noRef), "ไม่มี reference");
    for (const a of [0, 1.5, INT4 + 1, "210000"]) await v(await tryIn({ ...base, amountSatang: a }), `amount ${a}`);
    if (!isDeepStrictEqual(await writeCount(b), w0)) bad.push("มีการเขียน");
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("X-3", "[action] acceptLatePaymentAction ด้วย unitSlug ของหน่วยที่ผู้ใช้ไม่มีสิทธิ์ (use → uA2) ⇒ ไม่ผ่าน requireUnit (notFound/ForbiddenError/ok:false) ไม่มีการเขียน", async () => {
    const f = LAC.mod?.acceptLatePaymentAction; ok(typeof f === "function", `ยังไม่มี acceptLatePaymentAction (${LAC.err.slice(0, 60)})`); const b = B("XA2"); const w0 = await writeCount(b);
    const r = await runAction(f, "use", `/app/u/${UNIT_SLUG[uA2]}/trips/bookings`, [UNIT_SLUG[uA2], formOf({ bookingId: b.id, expectedVersion: num((await bk(b.id)).version), amountSatang: DEP1, tender: "TRANSFER", reference: `X3 ${hex(3)}`, idempotencyKey: `x3${hex(8)}` })]);
    ok(r.ok !== true, `ผ่านได้: ${fmt(r)}`); eq(await writeCount(b), w0, "ไม่มีการเขียน");
  });
  await st("X-4", "[service] มติ R4-4: เลขอ้างอิง \"   \" (ช่องว่างล้วน) ⇒ VALIDATION ไม่มีการเขียน · \"  KBANK 77xx  \" เก็บเป็นค่าหลัง trim · อีกการจองใช้ \"kbank 77xx\" ⇒ REFERENCE_ALREADY_USED", async () => {
    const a = B("X4a"), b = B("X4b"); const w0 = await writeCount(a);
    codeR(await late(a, DEP1, { ref: "   " }), "VALIDATION", "ช่องว่างล้วน"); eq(await writeCount(a), w0, "ไม่มีการเขียน");
    const core = `KBANK 77${hex(2)}`; V(await late(a, DEP1, { ref: `  ${core}  ` }), "เลขมีช่องว่างหน้า/หลัง"); eq((await evs(a.id, "RECEIVED"))[0]?.reference, core, "เก็บค่าหลัง trim");
    codeR(await late(b, DEP1, { ref: core.toLowerCase() }), "IDEMPOTENCY_CONFLICT", "เทียบหลัง trim", "REFERENCE_ALREADY_USED");
  });
  groupLine("X");

  // ═══════════════ PU ผู้จอง (pdpa · tC) ═══════════════
  console.log("\n── PU: ผู้จอง (pdpa · ร้าน tC) ──");
  await st("PU-1", "[job+service] runPdpaPurge จริง (tC · NOWX + 31 วัน · X22 30) ⇒ PU1 piiPurgedAt ⇒ late ⇒ STATE_CONFLICT BOOKER_PURGED ไม่มีการเขียน (G7)", async () => {
    const b = B("PU1"); const p = await call("runPdpaPurge", addMs(NOWX, 31 * DAY), { tenantIds: [tC] }); ok(p.ok !== "THROW", fmt(p)); ok((await bk(b.id)).piiPurgedAt, `PU1 ยังไม่ถูกลบผู้จอง: ${fmt(p)}`);
    const w0 = await writeCount(b); codeR(await late(b, DEP1, { now: addMs(NOWX, 31 * DAY) }), "STATE_CONFLICT", "late", "BOOKER_PURGED"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
  });
  await st("PU-2", "[job] ตัวควบคุม (ของเดิม pdpa.ts): การจอง EXPIRED ที่มีใบรับ (PU2 แถวตรง) ไม่ถูกลบผู้จอง ณ NOWX + 31 วัน", async () => {
    const b = B("PU2"); await call("runPdpaPurge", addMs(NOWX, 31 * DAY), { tenantIds: [tC] }); eq((await bk(b.id)).piiPurgedAt ?? null, null, "piiPurgedAt");
  });
  groupLine("PU");

  // ═══════════════ PF ต้นทุน (บันทึก) ═══════════════
  console.log("\n── PF: ต้นทุน (บันทึกใน wo-notes · ไม่ใช่เกณฑ์แข็ง) ──");
  await st("PF-1", "[service] จำนวนคำสั่ง SQL ของ acceptLatePayment ทางฟื้น/ทางคืน (แคชอุ่นจากข้อก่อนหน้า) — พิมพ์ตัวเลข", async () => {
    needFix(); await mkDep("d_PF1"); await mkDep("d_PF2", { cap: 2 }); const a = await mkBk("PF1", "d_PF1", { now: addMs(NOWL, -40 * MIN) }), b = await mkBk("PF2", "d_PF2", { now: addMs(NOWL, -40 * MIN) });
    await call("runExpireHolds", addMs(NOWL, -MIN), { tenantIds: [tA] }); await fill("fill_PF2", "d_PF2", 2, { now: addMs(NOWL, -MIN) });
    const m = async (x: Bk, amt: number) => { const inp = await lateIn(x, amt); const f = lateFn("acceptLatePayment"); sqlLog = []; counting = true; try { const r = await callF(f, "accept", tc("oa"), inp, { now: NOWL }); return { n: realSql().length, r }; } finally { counting = false; } };
    const r1 = await m(a, DEP1), r2 = await m(b, DEP1); ok(r1.r.ok === true && r2.r.ok === true, `${fmt(r1.r)} ${fmt(r2.r)}`);
    console.log(`     · SQL ฟื้น ${r1.n} · คืน ${r2.n}`);
  });
  groupLine("PF");

  // ═══════════════ H ค่าคงที่ (ทุกการจองของร้านทดสอบ) ═══════════════
  console.log("\n── H: ค่าคงที่ ──");
  const allBk = async () => q<Rec>(`SELECT id, status, "paidSatang", "refundedSatang", "departureId" FROM "TripBooking" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB, tC]]);
  await st("H-1", "[db] ทุกการจอง: Σ RECEIVED − Σ REFUNDED = paid − refunded (และ paid = Σ RECEIVED · refunded = Σ REFUNDED)", async () => {
    needFix(); const bad: string[] = []; for (const b of await allBk()) { const m = await moneyInv(String(b.id)); if (m.length) bad.push(`${String(b.id).slice(-8)}: ${m.join(",")}`); } ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("H-2", "[db] H.8 (P7): ทุกการจอง EXPIRED ที่ paid − refunded > 0 มีคำขอป้าย LATE_PAYMENT สถานะ QUOTED/APPROVED หนึ่งใบ ยอด = ส่วนต่าง (ไฟล์นี้ไม่มีการย้อนใบรับ · ยกเว้นแถวตรง PU2)", async () => {
    needFix(); const bad: string[] = [];
    for (const b of (await allBk()).filter((x) => x.status === "EXPIRED" && num(x.paidSatang) - num(x.refundedSatang) > 0 && x.id !== BK.PU2?.id)) {
      const open = (await lateReqs(String(b.id))).filter((r) => ["QUOTED", "APPROVED"].includes(String(r.status)));
      if (open.length !== 1 || num(open[0]?.amountSatang) !== num(b.paidSatang) - num(b.refundedSatang)) bad.push(`${String(b.id).slice(-8)}: net ${num(b.paidSatang) - num(b.refundedSatang)} คำขอ ${fmt(open.map((r) => [r.status, r.amountSatang]))}`);
    }
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("H-3", "[db] ทุกรอบของร้านทดสอบ: sold = Σ ที่นั่งการจองขายแล้ว · held = Σ hold ACTIVE · sold + held + reserved ≤ ความจุ", async () => {
    needFix(); const bad: string[] = []; for (const d of (await q<{ id: string }>(`SELECT id FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB, tC]]))) { const s = await seatInv(d.id); if (s) bad.push(`${d.id.slice(-8)} ${s}`); } ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("H-4", "[db] การจองที่ฟื้น (มีใบรับ rcv:late: ผูกงวด): ไม่มีงวด OPEN/PARTLY_PAID/OVERDUE ที่ dueAt ≤ เวลาฟื้น + X11 (§5.2)", async () => {
    needFix(); const bad: string[] = [];
    const rows = await q<Rec>(`SELECT e."bookingId", min(e."createdAt") AS at FROM "TripMoneyEvent" e WHERE e."tenantId" = ANY($1::text[]) AND e.kind = 'RECEIVED' AND e."idempotencyKey" LIKE 'rcv:late:%' AND e."dueId" IS NOT NULL GROUP BY e."bookingId"`, [[tA, tB, tC]]);
    for (const r of rows) {
      const grace = (await bk(String(r.bookingId))).unitId === uC ? 24 : 0;
      const at = new Date(r.at as string | Date); const lim = addMs(at, grace * HOUR);
      // งวดที่ต้องจ่ายตอนฟื้น = dueAt ≤ เวลาฟื้น + X11 (เวลาฟื้น = createdAt ของใบรับ = นาฬิกาของบริการ · ไม่ใช่นาฬิกาฐาน)
      const open = (await dues(String(r.bookingId))).filter((d) => ["OPEN", "PARTLY_PAID", "OVERDUE"].includes(String(d.status)) && new Date(d.dueAt as Date).getTime() <= lim.getTime());
      if (open.length) bad.push(`${String(r.bookingId).slice(-8)} งวดค้าง ${open.map((d) => d.seq).join(",")}`);
    }
    ok(rows.length > 0, "ไม่มีการจองที่ฟื้น"); ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("H-5", "[db] ทุกใบรับ rcv:late: ทางคืน (การจอง EXPIRED) dueId null · Σ REFUNDED ต่อใบรับ (ท้ายคีย์ trips-ref:<req>:<rcv>) ≤ ยอด/pt/VAT ของใบรับ", async () => {
    needFix(); const bad: string[] = [];
    const rc = await q<Rec>(`SELECT e.* FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE e."tenantId" = ANY($1::text[]) AND e.kind = 'RECEIVED' AND e."idempotencyKey" LIKE 'rcv:late:%' AND b.status = 'EXPIRED'`, [[tA, tB, tC]]);
    ok(rc.length > 0, "ไม่มีใบรับทางคืน");
    for (const e of rc) {
      if (e.dueId !== null) bad.push(`${String(e.id).slice(-8)} dueId ${e.dueId}`);
      const rf = await q<Rec>(`SELECT "amountSatang", "passThroughSatang", "vatSatang" FROM "TripMoneyEvent" WHERE kind = 'REFUNDED' AND "bookingId" = $1 AND "idempotencyKey" LIKE $2`, [e.bookingId, `trips-ref:%:${e.id}`]);
      const s = (k: string) => rf.reduce((t, x) => t + num(x[k]), 0); if (s("amountSatang") > num(e.amountSatang) || s("passThroughSatang") > num(e.passThroughSatang) || s("vatSatang") > num(e.vatSatang)) bad.push(`${String(e.id).slice(-8)} คืนเกินใบ`);
    }
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  groupLine("H");

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;

  // ── ตัวเรียก action (ประกาศท้าย · ถูกเรียกในข้อ PM/BP/X ผ่าน hoisting ของ function) ──
  async function runAction(f: unknown, tag: string, path: string, args: unknown[]): Promise<Rec> {
    ok(typeof f === "function", "ไม่มี action");
    try { return asRec(await inRequest(tag, path, () => (f as AnyFn)(...args))) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
  }
  async function inRequest(tag: string, path: string, g: () => unknown): Promise<unknown> {
    const W = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod, WU = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod, CK = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod;
    const ENV = await tryImport("@/lib/env"), HASH = await tryImport("@/lib/core/hash");
    ok(asRec(W?.workAsyncStorage) && asRec(WU?.workUnitAsyncStorage) && typeof CK?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้");
    const cookieName = asRec(ENV.mod)?.secureCookies === false ? "shark_session" : "__Host-shark_session";
    if (!COOKIE[tag]) {
      const token = `w14bac${randomBytes(24).toString("hex")}`; const sha = HASH.mod?.sha256 as AnyFn | undefined; ok(typeof sha === "function", "ไม่มี sha256");
      await insertRow("Session", { id: rid("ss"), userId: U[tag]?.userId, tokenHash: String((sha as AnyFn)(token)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() });
      COOKIE[tag] = `${cookieName}=${token}; shark_tenant=${U[tag]?.tenantId}`;
    }
    const reqq = new Request(`http://qc.local${path}`, { headers: { cookie: COOKIE[tag] as string, "user-agent": "qc-w14b" } });
    const jar = new (CK?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search: "" } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    return run(asRec(W?.workAsyncStorage), workStore, () => run(asRec(WU?.workUnitAsyncStorage), unitStore, g));
  }
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { for (const t of tenantIds) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]); } catch (e) { console.log(`  ⚠️ cleanup ถัง: ${errMsg(e)}`); }
  try { if (usedClientKeys.length) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[...new Set(usedClientKeys)].flatMap((k) => [`trips:book:none:${k}`, `trips:token:none:${k}`])]); } catch { /* */ }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try {
    const left = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? -1;
    const leftU = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]))[0]?.n ?? -1;
    console.log(`  🧹 หลังลบ: ร้านชั่วคราวค้าง ${left} · ผู้ใช้ชั่วคราวค้าง ${leftU}`);
  } catch (e) { console.log(`  ⚠️ ตรวจของค้าง: ${errMsg(e)}`); }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  try { await qcPrisma.$disconnect(); } catch { /* ignore */ }
  await pool.end().catch(() => undefined);
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS W1.4b1 · รับเงินที่โอนหลังถือที่หมดเวลา (บริการ · เงิน · รายงาน) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
const PRE_WORK_GREEN = ["PC-0", "PC-1", "PC-2", "PC-3", "PC-4", "PC-5", "S-1", "S-2", "S-3", "PM-4", "JB-1", "RP-0", "PU-2"];
console.log(`ตัวควบคุมก่อนงานที่ไม่เขียว: ${PRE_WORK_GREEN.filter((id) => failed.some((c) => c.id === id)).join(" ") || "ไม่มี"}`);
const EXPECTED_RED_R2: string[] = []; // รอบ 3: ทุกมติถูกทำแล้ว (เดิม EV-6 ID-7 S-13) // มติ R3-2 · R3-10 (ทิศ LATE→recordTripPayment) · R3-8 (ตัวคาดผลแคบ) — ผู้สร้าง r2
const knownRed = failed.filter((c) => EXPECTED_RED_R2.includes(c.id)).map((c) => c.id), otherRed = failed.filter((c) => !EXPECTED_RED_R2.includes(c.id)).map((c) => c.id);
console.log(`แดงที่คาด รอ r2: ${knownRed.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), knownRed, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
