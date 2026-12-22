// QC — TRIPS W1.4b2 · จอร้าน + หน้าลูกค้า ของ "รับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา" (ภาพ 21–25 · นับ W1.4)
// oracle ของผู้เขียนข้อสอบอิสระ (1 ธ.ค. 2569 · เขียนจากใบ ledger/trips-briefs/W1.4b2.md + มติผู้คุมรอบ 1 + ภาพ 21–25 — ไม่ได้อ่านโค้ดใหม่ของผู้สร้าง) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ขึ้นกับ b1 ฉบับรับ (session/trips @422bea918: late-payment.ts · late-payment-core.ts · late-payment-actions.ts) · ร่าง (not yet run) — ยังไม่เคยรัน
//
// ป้ายระดับในชื่อข้อ: [pure] ตัวช่วยบริสุทธิ์ · [vm] ตัวโหลดจอ (booking-screens) · [service] บริการ b1 · [action] server action + FormData จริง · [render] เรนเดอร์คอมโพเนนต์จริงด้วย VM จริง
//                     [page] เรนเดอร์หน้า (server component) ในขอบเขตคำขอของ Next · [code] อ่านโค้ด/ข้อความ · [db] แถวดิบ
// กลุ่ม: PC ตัวควบคุม · S ขอบเขต/โค้ด · P บริสุทธิ์ · VM ตัวโหลด · PV ผลคาด = ผลจริง · AC action/FormData · UI จอ · TX ข้อความ · CU หน้าลูกค้า · PF ต้นทุน · H ค่าคงที่
//
// 🔴 สัญญาที่ข้อสอบตรึง (ใบไม่ได้ระบุ — ผู้เขียนข้อสอบเลือก · แย้งได้ทาง wo-notes ก่อนรัน · ดูคำถาม Q-O ในรายงาน):
//   · latePredictOf(base: { predicted: { outcome, reason }, dueNowSatang, payableSatang }, amountSatang) ⇒ { outcome, reason } | null (ส่วนเกินของ base ไม่สน) · LATE_LIST_DEP · lateAgeDaysOf(todayYmd, createdYmd) ⇒ number (≥ 0)
//     — import ตรงจาก @/lib/modules/trips/booking-view-core (facade index.ts ไม่อยู่ในรายการไฟล์ของใบ)
//   · bookLateOf(state: LateStateValue | null) ⇒ BookLateVM | null — @/lib/platform/trips-book-core
//   · LatePaymentDialog: ส่งออก default หรือชื่อ LatePaymentDialog · props ⊇ { unitSlug, vm: BookingDetailVM, onClose } (ข้อสอบส่ง late/code/bookingId เพิ่มด้วย) · ช่องซ่อน <input name> bookingId expectedVersion idempotencyKey อยู่ใน HTML ที่เรนเดอร์
//   · ORACLE รอบ 2 (มติ K6 + อินเทอร์เฟซจริงใน wo-notes): ตัวแปลงรหัสผิดพลาด = lateFailKeyOf(fail) ⇒ { key, vars, id, next } ใน booking-view-core · LatePaymentDialog / LateMoneyBox = named export
//   · ORACLE รอบ 5 (มติผู้คุม รอบ 5 Q1–Q7 · กลุ่ม R5): lateFailKeyOf(fail, openedAs?) — openedAs = vm.late.state ("READY" | "NOT_EXPIRED_YET") · ไม่ระบุ = แบบเดิม · คีย์ใหม่ bookings.late.revivedElsewhere · bookings.cash.lateTotalPast
//   · LateMoneyBox ตรวจผ่านลิ้นชัก (BookingDrawer) เท่านั้น — ไม่ตรึง props · ปุ่มอนุมัติ/โอน = <form data-testid> ของ RefundForm (T1.6) — ช่องตรง input ของ decide/executeTripRefundAction
//   · CashDialog({ cash, base, q, onClose }) · BookingsScreen(props เดิม) · BookingDrawer(props เดิม) · ส่วน P10 = vm.late ของ loadCashDayVM ตามใบ §3.4
// 🔴 นาฬิกา: นาฬิกาเดียว = นาฬิกาเครื่องที่จับครั้งเดียวตอนเริ่ม (RNOW ปัดลงนาที) — ทุกเวลาในฟิกซ์เจอร์/บริการ/ตัวโหลด = RNOW ± ค่าคงที่ (อดีตเสมอ ⇒ action ที่ใช้นาฬิกาจริงมาทีหลังเสมอ)
//    T0 = RNOW − 5 ชม. (จอง) · TX = T0 + 20 นาที (runExpireHolds จริง ⇒ EXPIRED) · TL = RNOW − 3 ชม. (รับเงินหลังหมดเวลา) · วันเดินทาง = วันของ RNOW + 60 วัน (เวลาร้าน)
//    ข้อที่ขึ้นกับ "วัน" (อายุคำขอ · เงินสดรายวัน · วันที่แสดง) คิดค่าคาดหวังจาก createdAt ของแถวจริง (ไม่ใช่วันของเครื่อง) · ไม่มีข้อใดเทียบนาฬิกาฐาน (now()) กับนาฬิกาเครื่อง
//    ⚠️ audit (createdAt = ค่าเริ่มของฐาน) ถูกอ่านโดยส่วน P10 ตามใบ §3.4 — ข้อสอบไม่เทียบเวลา audit เอง (คิดชื่อผู้กดจาก after.receiptIds)
// 🔴 ร้านชั่วคราว slug `trips-w14b2-*` · ผู้ใช้ `trips-w14b2-*@shark.local` · ลบใน finally + กวาดค้างตอนเริ่ม · ไม่พึ่งร้าน seed · ห้ามรันพร้อมข้อสอบ TRIPS อื่น (with-gate-lock)
// 🔴 ฟิกซ์เจอร์ผ่านเส้นจริง: quoteTrips → bookTripsNow (STAFF · PAY_NOW ⇒ HOLD hold PAYMENT) → runExpireHolds จริง ⇒ EXPIRED → acceptLatePayment (b1 จริง) / decide / execute · "แถวตรง" ระบุทุกครั้ง
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w1.4b2.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
// ผลที่ถูกต้องก่อนมีงาน: PC · S-1 S-2 S-3 เขียว · ที่เหลือแดง "ยังไม่มี …" (TX-4 ครึ่งแรก = คลังรหัสของ b1 ผ่านได้ก่อนงาน · ครึ่งหลังต้องมีข้อความของใบ)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";
import { fromMainMerge } from "./trips-main-merge.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ข้อขอบเขต → ข้อมูล (ledger/TRIPS-PROCESS-LEAN.md §2 · ledger/wo-notes/trips-scope-cleanup.md)
import { W14B2_FILES, W14B2_ORACLE, w14b2ControlOk } from "./trips-lane-w14b2.mjs"; import { fromW15Lane } from "./trips-lane-w15.mjs"; /* ORACLE-EDIT W1.5a รอบ 0 (ผู้เขียนข้อสอบ): ไฟล์ของใบ W1.5a บนเลน l2 ในงบ §2.1 — ไม่นับใน changedVsBase (W1.4b2 S-1 S-2 S-3) */ // ORACLE รอบ 6: ตัวช่วยเลนของใบนี้ (ใช้ในข้อขอบเขตของใบอื่น) — S-1 ตรวจว่าตารางเท่ากับของข้อสอบนี้
import { fromT16a2Lane } from "./trips-lane-t16a2.mjs"; // ORACLE-EDIT T1.6a2 (ผู้เขียนข้อสอบ · มติ a2-1 A5): ตัวช่วยเลนของ a2 (ตัวควบคุมในตัวช่วย)
import { fromT16bLane } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b1 รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 2 ข.4): ไฟล์ของใบ T1.6b1 บนเลน (ในงบ §8.1 + มติรอบ 3–4 · ไฟล์ข้อสอบของใบ) ไม่ใช่ของใบนี้ — ตัวควบคุมในตัวช่วย
import { fromT19Lane } from "./trips-lane-t19.mjs"; // ORACLE-EDIT T1.9a รอบ 1 (ถดถอยเลน · ผู้เขียนข้อสอบ): ไฟล์ของใบ T1.9a บนเลน l3 ไม่ใช่ของใบนี้
import { fromA14Lane } from "./trips-lane-a14.mjs"; // ORACLE-EDIT A1.4a1 รอบ 1 (ผู้เขียนข้อสอบ · มติ §11): ไฟล์ของใบ A1.4a1 บนเลน l4 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในตาราง/งบ §5.2 ของ A1.4 เท่านั้น (ตัวควบคุมในตัวช่วย)

const LABEL = "qc-trips-w1.4b2";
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
const rid = (p: string) => `w14b2qc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const SLUG = "trips-w14b2-";
const EMAIL_PREFIX = "trips-w14b2-";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const addMs = (d: Date | string, ms: number) => new Date(new Date(d).getTime() + ms);
const isoOf = (v: unknown): string => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : String(v));
/** เขตเวลาร้าน Asia/Bangkok (UTC+7 · ไม่มีเวลาออมแสง) */
const ymdBkk = (d: Date | string) => new Date(new Date(d).getTime() + 7 * HOUR).toISOString().slice(0, 10);
const hmBkk = (d: Date | string) => new Date(new Date(d).getTime() + 7 * HOUR).toISOString().slice(11, 16);
const daysBetweenYmd = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY);
const baht = (satang: number) => (satang / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const THAI = /[฀-๿]/;
const INT4 = 2_147_483_647;

// ═══════════════ สเปก (ใบ §2 · §3 · §4.7 · §9 · §12) ═══════════════
const MOD = "src/lib/modules/trips/";
const CMP = "src/components/trips/";
const F_DIALOG = CMP + "LatePaymentDialog.tsx", F_BOX = CMP + "LateMoneyBox.tsx";
const NEW_FILES: [string, number][] = [[F_DIALOG, 235], [F_BOX, 95]]; // ORACLE รอบ 5: กล่อง ≤ 235 (มติรอบ 5 · Q1–Q7) · รอบ 3: ≤ 215 (มติ L)
/** ไฟล์เดิมที่แก้ได้ (§2): [ไฟล์, ลบสูงสุด, เพิ่มสูงสุด] */
const LIMITED: [string, number, number][] = [
  [MOD + "booking-screens.ts", 19, 110], [MOD + "booking-view-core.ts", 0, 52] /* ORACLE รอบ 5: +52 */, [CMP + "BookingDrawer.tsx", 4, 24] /* ORACLE-EDIT ผู้คุม 1 ธ.ค.: งบลบ −4 (บรรทัดเดิมที่ต้องแก้จริง) */, [CMP + "BookingsScreen.tsx", 0, 14], [CMP + "BookingParts.tsx", 4, 27] /* ORACLE รอบ 6: มติผู้คุม −4/+27 (ตัวดัก Esc ของ R1 + การอ่านภาษาของ R2) · รอบ 5: −3/+16 */,
  [CMP + "BookingDialogs.tsx", 0, 38] /* ORACLE รอบ 5: +38 */, [CMP + "DepartureCancel.tsx", 2, 11], ["src/lib/platform/trips-book-core.ts", 0, 20], ["src/lib/platform/trips-book.ts", 2, 16], ["src/components/book/BookReservation.tsx", 6, 42],
  ["src/messages/th/trips.json", 6, 114], ["src/messages/en/trips.json", 6, 114] /* ORACLE รอบ 5: −6/+114 */, ["src/messages/th/book.json", 2, 10], ["src/messages/en/book.json", 2, 10], ["scripts/visual-trips.mts", 2, 90] /* ORACLE รอบ 5: −2/+90 */,
  ["src/app/book/[shop]/my/[token]/page.tsx", 2, 8], // ORACLE รอบ 2 · มติ K1 (งบใหม่ + หน้า my/[token] จาก K4)
  [MOD + "refund.ts", 6, 54], // ORACLE รอบ 5 · มติรอบ 5 (Q5) −6/+54 · รอบ 4 · มติ N (เดิม −6/+40) · รอบ 3 · มติ L1: ไฟล์ b1 ไฟล์เดียวที่แก้ได้ (ในรั้ว TRIPS W1.4b2 — S-3)
];
/** ไฟล์ของผู้เขียนข้อสอบ/ผู้คุม (ไม่นับเป็นการแตะของ builder) */
const ORACLE_FILES = ["scripts/qc-trips-w1.4b2.mts", ...W14B2_ORACLE]; // ORACLE รอบ 6: + ตัวช่วยเลน + ข้อสอบใบอื่นที่แก้ ORACLE-EDIT W1.4b2 (ถดถอยเลน)
const LATE_REASONS = ["LATE_HISTORY", "OVERPAID", "NOT_SELLABLE", "DEPARTURE_CLOSED", "STARTED", "CUTOFF", "SOLD_OUT", "SHORT", "PROMO_UNAVAILABLE"];
const R = FX.PRODUCT_RACHA;
const ADULT = R.adultSatang, PARK = R.parkAdultSatang; // 350,000 · 60,000
const PAYABLE = 2 * (ADULT + PARK); // 820,000
const DEP1 = Math.round((2 * ADULT * 30) / 100); // 210,000 (มัดจำ 30% ของค่าทริป · TRIP_ONLY)
const RNOW = new Date(Math.floor(Date.now() / MIN) * MIN);
const T0 = addMs(RNOW, -5 * HOUR), TX = addMs(T0, 20 * MIN), TL = addMs(RNOW, -3 * HOUR);
const DEP_DATE = ymdBkk(addMs(RNOW, 60 * DAY));
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);

/** ข้อความ §9.1 (ใต้ trips.) — [คีย์, th, en] คัดจากใบตรงตัว */
const P_ = "bookings.late.";
const TRIPS_KEYS: [string, string, string][] = [
  [P_ + "open", "รับเงินที่โอนหลังหมดเวลา", "Record transfer received after expiry"],
  [P_ + "title", "รับเงินที่โอนหลังหมดเวลา · {code}", "Transfer received after expiry · {code}"],
  [P_ + "summaryLead", "ถือที่หมดเวลาแล้ว · {seats} ที่ · ยอดการจอง", "Hold expired · {seats, plural, one {# seat} other {# seats}} · booking total"], // ORACLE รอบ 3 · L10 แทน summary
  [P_ + "dueNow", "ต้องได้อย่างน้อย ฿{amount} (รวมงวดที่ครบกำหนดภายใน {hours} ชั่วโมง) จึงยืนยันการจองเดิมได้", "At least ฿{amount} (including instalments due within {hours, plural, one {# hour} other {# hours}}) is needed to confirm the original booking"],
  [P_ + "dueNowNoGrace", "ต้องได้อย่างน้อย ฿{amount} (งวดที่ครบกำหนดแล้ว) จึงยืนยันการจองเดิมได้", "At least ฿{amount} (instalments already due) is needed to confirm the original booking"],
  [P_ + "amount", "ยอดที่ได้รับ (฿)", "Amount received (฿)"],
  [P_ + "amountHint", "พิมพ์ยอดที่เข้าบัญชีร้านจริง", "Type the amount that actually reached the shop's account"],
  [P_ + "tender", "วิธีรับ", "Received by"],
  [P_ + "reference", "เลขอ้างอิงการโอน (บังคับ · ใช้ได้ครั้งเดียวทั้งร้าน)", "Transfer reference (required · can be used once per shop)"],
  [P_ + "predictWait", "พิมพ์ยอดก่อน — ถ้าได้อย่างน้อย ฿{dueNow} และไม่เกิน ฿{payable} คาดว่า: {base}", "Type the amount first — with at least ฿{dueNow} and no more than ฿{payable}, the expected result is: {base}"],
  [P_ + "predictRevive", "ยังมีที่ — จะยืนยันการจองเดิม (รหัสเดิม ราคาเดิม)", "Seats available — the original booking will be confirmed (same code, same price)"],
  [P_ + "predictRefund", "ยืนยันการจองเดิมไม่ได้ ({reason}) — จะบันทึกเงินและเปิดคำขอคืนเงินเต็มจำนวน รอผู้อนุมัติ", "The original booking can't be confirmed ({reason}) — the money will be recorded and a full refund request opened for approval"],
  [P_ + "seatsNow", "ที่ว่างตอนนี้ {left} · การจองนี้ใช้ {seats}", "Seats free now {left} · this booking needs {seats}"],
  [P_ + "predictNote", "ผลจริงตัดสินตอนกดบันทึก จากที่ว่างและข้อมูล ณ เวลานั้น", "The actual result is decided when you record, from the seats and details at that moment"],
  [P_ + "reason.LATE_HISTORY", "เคยรับเงินหลังหมดเวลาแล้ว", "Money already received after expiry"],
  [P_ + "reason.OVERPAID", "โอนเกินยอด", "More than the amount due"],
  [P_ + "reason.NOT_SELLABLE", "ปิดขาย", "Not on sale"],
  [P_ + "reason.DEPARTURE_CLOSED", "รอบปิด", "Departure closed"],
  [P_ + "reason.STARTED", "ออกเดินทางแล้ว", "Already departed"],
  [P_ + "reason.CUTOFF", "เลยเวลาปิดรับ", "Past cut-off"],
  [P_ + "reason.SOLD_OUT", "เต็ม", "Full"],
  [P_ + "reason.SHORT", "ยอดไม่ถึงงวดที่ครบกำหนด", "Below the amount now due"],
  [P_ + "reason.PROMO_UNAVAILABLE", "โค้ดส่วนลดยืนยันไม่ได้", "The discount code can't be confirmed"],
  [P_ + "sibling", "ลูกค้ามีการจองใหม่ {code} ในรอบเดียวกัน — ตรวจก่อนว่าไม่ได้จ่ายซ้ำ", "The customer has a newer booking {code} on this departure — check it isn't a double payment"],
  [P_ + "siblingConfirm", "ตรวจแล้ว ยืนยันรับเงินของการจองนี้", "Checked — record this payment for this booking"],
  [P_ + "replacesQuoted", "คำขอคืน ฿{amount} ที่รออนุมัติ จะถูกแทนด้วยคำขอยอดรวมใหม่", "The refund request of ฿{amount} awaiting approval will be replaced by a new request for the combined amount"],
  [P_ + "replacesApproved", "คำขอคืน ฿{amount} ที่อนุมัติแล้ว จะถูกแทนด้วยคำขอยอดรวมใหม่ และต้องอนุมัติใหม่ — อย่าโอนคืนตามคำขอเดิม", "The approved refund request of ฿{amount} will be replaced by a new request for the combined amount and needs approval again — don't pay out the old request"],
  [P_ + "confirmRevive", "บันทึกเงินและยืนยันการจอง", "Record and confirm booking"],
  [P_ + "confirmRefund", "บันทึกเงินและเปิดคำขอคืน", "Record and open refund request"],
  [P_ + "confirm", "บันทึกเงิน", "Record money"],
  [P_ + "resultRevive", "ยืนยันการจองเดิมแล้ว — {status} · ค้าง ฿{outstanding}", "Original booking confirmed — {status} · ฿{outstanding} outstanding"],
  [P_ + "resultRefund", "บันทึกเงิน ฿{amount} แล้ว — เปิดคำขอคืนเงินเต็ม ฿{refund} รอผู้อนุมัติ ({reason})", "฿{amount} recorded — a full refund request of ฿{refund} is open for approval ({reason})"],
  [P_ + "replayed", "รายการนี้บันทึกไว้แล้วก่อนหน้า — ไม่ได้บันทึกซ้ำ", "This was already recorded earlier — nothing was recorded twice"],
  [P_ + "resultDiffers", "ผลต่างจากที่คาดไว้ เพราะข้อมูลเปลี่ยนระหว่างนั้น", "The result differs from the expected one because details changed in the meantime"],
  [P_ + "notYet", "การจองนี้ยังไม่ถูกปิดเป็นหมดเวลา ลองใหม่ในหนึ่งนาที", "This booking hasn't been closed as expired yet. Try again in a minute."],
  [P_ + "reload", "โหลดใหม่", "Reload"],
  [P_ + "reopen", "ปิดกล่องแล้วเปิดใหม่เพื่อดูข้อมูลล่าสุด", "Close this box and open it again to see the latest details"],
  [P_ + "purged", "ข้อมูลผู้จองถูกลบแล้ว — รับเงินที่โอนหลังหมดเวลาในระบบไม่ได้ ถ้าได้รับเงิน ให้คืนลูกค้านอกระบบ", "The booker's details were deleted — a transfer after expiry can't be recorded here. If money arrived, return it outside the system"],
  [P_ + "moneyTitle", "เงินที่รับหลังหมดเวลา", "Money received after expiry"],
  [P_ + "received", "รับหลังหมดเวลา", "Received after expiry"],
  [P_ + "refunded", "คืนแล้ว", "Refunded"],
  [P_ + "held", "รอคืน", "To refund"],
  [P_ + "request", "คำขอคืนเงินเต็ม ฿{amount} · {status} · ยื่น {date} · {days} วัน", "Full refund request ฿{amount} · {status} · filed {date} · {days, plural, one {# day} other {# days}}"],
  [P_ + "requestToday", "คำขอคืนเงินเต็ม ฿{amount} · {status} · ยื่นวันนี้", "Full refund request ฿{amount} · {status} · filed today"],
  [P_ + "requestReason", "เหตุ: โอนหลังหมดเวลา — {reason}", "Reason: transferred after expiry — {reason}"],
  [P_ + "replaced", "คำขอคืน ฿{amount} ที่อนุมัติแล้วเมื่อ {date} ถูกแทนด้วยคำขอนี้ (ยอดรวมใหม่) — ถ้าโอนคืนตามคำขอเดิมไปแล้ว อย่าโอนซ้ำ ให้ผู้อนุมัติตรวจก่อน", "The refund request of ฿{amount} approved on {date} was replaced by this one (new combined amount) — if you already paid out the old request, don't pay again; ask the approver to check first"],
  [P_ + "approve", "อนุมัติคืนเงินเต็ม ฿{amount}", "Approve full refund ฿{amount}"],
  [P_ + "transfer", "บันทึกว่าโอนคืนแล้ว ฿{amount}", "Record refund paid ฿{amount}"],
  [P_ + "done", "คืนแล้ว ฿{amount}", "Refunded ฿{amount}"],
  [P_ + "needApprover", "ต้องให้ผู้มีสิทธิ์อนุมัติคืนเงินเป็นผู้อนุมัติ", "Someone allowed to approve refunds must approve this"],
  // ORACLE รอบ 3 · คีย์ใหม่ของมติ L (ตรึงตามไฟล์ภาษา ณ ba4924eb4 · รายงานให้ผู้คุมอ่าน)
  [P_ + "overTotal", "จะบันทึก ฿{amount} มากกว่ายอดการจอง ฿{total} — ตรวจยอดอีกครั้ง", "This will record ฿{amount}, more than the booking total ฿{total} — check the amount again"],
  [P_ + "quoteChanged", "ยอดคืนถูกคำนวณใหม่จากเงินที่รับจริงเป็น ฿{amount} — ตรวจยอดบนปุ่มแล้วกดอนุมัติอีกครั้ง", "The refund was recalculated from the money actually received to ฿{amount} — check the amount on the button and approve again"],
  [P_ + "needExecutor", "อนุมัติแล้ว — ต้องให้ผู้มีสิทธิ์บันทึกการโอนคืน", "Approved — someone allowed to record refund payouts must record this one"],
  [P_ + "noAction", "สถานะนี้ยังไม่มีปุ่มให้ทำต่อบนจอนี้ — แจ้งผู้ดูแลระบบถ้าสถานะไม่เปลี่ยน", "There's no action for this status on this screen — tell your system admin if it doesn't change"],
  [P_ + "err.FORBIDDEN", "บัญชีนี้ไม่มีสิทธิ์รับเงินหลังหมดเวลา (ต้องมีสิทธิ์รับเงินและสร้างการจอง)", "This account can't record money after expiry (it needs payment and booking permissions)"],
  [P_ + "err.NOT_FOUND", "ไม่พบการจองนี้แล้ว — โหลดหน้าใหม่", "This booking can no longer be found — reload the page"],
  [P_ + "err.VALIDATION", "ข้อมูลในกล่องยังไม่ครบหรือรูปแบบไม่ตรง — ตรวจยอดและเลขอ้างอิง", "Some details are missing or in the wrong format — check the amount and reference"],
  [P_ + "err.TENDER_NOT_ALLOWED", "รับทางนี้ได้เฉพาะเงินโอนหรือพร้อมเพย์", "Only bank transfer or PromptPay can be recorded here"],
  [P_ + "err.AGENCY_NOT_ENABLED", "การจองผ่านเอเจนซี่รับเงินทางนี้ไม่ได้", "Agency bookings can't be paid this way"],
  [P_ + "err.CURRENCY_NOT_THB", "รับเงินทางนี้ได้เฉพาะการจองสกุลบาท", "Only bookings in Thai baht can be paid this way"],
  [P_ + "err.NOT_LATE_PAYMENT_CASE", "การจองนี้ไม่ได้หมดเวลาระหว่างรอโอน — รับเงินทางนี้ไม่ได้", "This booking didn't expire while waiting for a transfer — it can't be paid this way"],
  [P_ + "err.STATE_CONFLICT", "การจองนี้เพิ่งถูกเปลี่ยน (อาจมีคนบันทึกเงินไปแล้ว) — ข้อมูลในลิ้นชักโหลดใหม่แล้ว ตรวจก่อนทำต่อ", "This booking was just changed (someone may have recorded money already) — the drawer has reloaded; check before going on"],
  [P_ + "err.IDEMPOTENCY_CONFLICT", "กล่องนี้ส่งรายการไปแล้วด้วยข้อมูลอื่น — ปิดกล่องแล้วตรวจในลิ้นชักก่อน (อาจบันทึกไปแล้ว)", "This box already sent a record with different details — close it and check the drawer first (it may already be recorded)"],
  [P_ + "err.REFERENCE_ALREADY_USED", "เลขอ้างอิงนี้ถูกบันทึกในร้านแล้ว — ตรวจว่าเป็นเงินก้อนเดียวกันหรือไม่", "This reference is already recorded in the shop — check whether it's the same transfer"],
  [P_ + "err.SLIP_ALREADY_USED", "สลิปนี้ถูกบันทึกในร้านแล้ว", "This slip is already recorded in the shop"],
  [P_ + "err.SLIP_NOT_APPROVED", "สลิปนี้ยังไม่ผ่านการตรวจ", "This slip hasn't been checked yet"],
  [P_ + "err.SLIP_MISMATCH", "ยอดในสลิปไม่ตรงกับยอดที่บันทึก", "The slip amount doesn't match the amount recorded"],
  [P_ + "err.SNAPSHOT_INVALID", "ข้อมูลราคาที่จดกับการจองนี้อ่านไม่ได้ — รับเงินทางนี้ไม่ได้ แจ้งผู้ดูแลระบบ", "The price details saved with this booking can't be read — it can't be paid this way; tell your system admin"],
  [P_ + "err.POLICIES_REQUIRED", "อ่านค่าตั้งที่นั่งของรอบนี้ไม่ได้ — ลองอีกครั้ง", "The seat settings of this departure couldn't be read — try again"],
  [P_ + "err.REFUND_REQUEST_CLOSED", "รายการนี้บันทึกไว้แล้ว แต่คำขอคืนเงินของรายการนี้ปิดไปแล้ว — ดูสถานะในลิ้นชัก", "This was already recorded, but its refund request is closed — see the status in the drawer"],
  [P_ + "err.REFUND_IN_PROGRESS", "การจองนี้มีการคืนเงินที่กำลังดำเนินอยู่ — รอให้บันทึกโอนคืนเสร็จก่อน", "A refund is in progress on this booking — wait until the payout is recorded"],
  [P_ + "err.INTEGRITY", "ข้อมูลที่นั่งหรือเงินของรอบไม่ตรงกัน จึงไม่ได้บันทึกรายการนี้ — แจ้งผู้ดูแลระบบ", "The seat or money details of this departure don't match, so nothing was recorded — tell your system admin"],
  [P_ + "err.PROMO_CHANGED", "โค้ดส่วนลดของการจองนี้เพิ่งถูกใช้ไป จึงยังไม่ได้บันทึกเงิน — กดอีกครั้งเพื่อดูผลใหม่", "The discount code of this booking was just used, so nothing was recorded — record again to see the new result"],
  [P_ + "err.BUSY", "มีคนทำรายการกับการจองหรือรอบนี้พร้อมกัน — รอสักครู่แล้วกดอีกครั้ง", "Someone is working on this booking or departure at the same time — wait a moment and try again"],
  [P_ + "err.network", "ส่งไม่สำเร็จ ไม่ทราบว่าบันทึกแล้วหรือยัง — กดอีกครั้งได้ กล่องนี้ใช้รหัสเดิมจึงไม่บันทึกซ้ำ", "Sending failed and we can't tell whether it was recorded — you can press again; this box reuses the same code, so nothing is recorded twice"],
  [P_ + "err.other", "บันทึกไม่สำเร็จ — โหลดหน้าใหม่แล้วตรวจสถานะก่อนลองอีกครั้ง", "Couldn't record — reload and check the status before trying again"],
  ["bookings.attention.LATE_REFUND", "หมดเวลา · มีเงินรอคืน", "Expired · money to refund"],
  ["bookings.moneyText.lateHeld", "รอคืน {amount} · {status}", "To refund {amount} · {status}"],
  ["bookings.moneyText.lateAge", "ค้าง {days} วัน", "Waiting {days, plural, one {# day} other {# days}}"],
  ["bookings.moneyText.lateAgeToday", "ยื่นวันนี้", "Filed today"],
  ["bookings.filter.late", "มีเงินรอคืน (โอนหลังหมดเวลา) {n}", "Money to refund (paid after expiry) {n}"],
  ["bookings.refunds.reason.LATE_PAYMENT", "โอนหลังหมดเวลา", "Transferred after expiry"],
  ["bookings.detail.lateReceipt", "รับหลังหมดเวลา", "Received after expiry"],
  ["bookings.reason.REFERENCE_ALREADY_USED", "เลขอ้างอิงนี้ถูกบันทึกในร้านแล้ว (รวมเงินที่รับหลังหมดเวลา) — ตรวจว่าเป็นเงินก้อนเดียวกันหรือไม่", "This reference is already recorded in the shop (including money received after expiry) — check whether it's the same transfer"],
  ["bookings.reason.SLIP_ALREADY_USED", "สลิปนี้ถูกบันทึกในร้านแล้ว", "This slip is already recorded in the shop"],
  ["bookings.cash.lateTitle", "รับเงินที่โอนหลังหมดเวลา (ตรวจกับรายการธนาคาร)", "Transfers received after expiry (check against the bank statement)"],
  ["bookings.cash.lateMeta", "อ้างอิง {ref} · บันทึกโดย {name} · {result}", "Ref {ref} · recorded by {name} · {result}"],
  ["bookings.cash.lateRevived", "ยืนยันการจองเดิม", "Original booking confirmed"],
  ["bookings.cash.lateRefund", "เปิดคำขอคืน ({reason})", "Refund request opened ({reason})"],
  ["bookings.cash.lateTotal", "{n} รายการ · รวม {amount} (อยู่ในยอดรับของวันนี้แล้ว)", "{n, plural, one {# entry} other {# entries}} · total {amount} (already in today's received total)"],
  ["bookings.cash.lateNoActor", "—", "—"],
  ["bookings.cash.lateShown", "แสดง {shown} จาก {total} รายการ", "Showing {shown} of {total} entries"], // ORACLE รอบ 3 · L8
];
/** ข้อความ §9.2 (book.json) */
const BOOK_KEYS: [string, string, string][] = [
  ["res.lateTitle", "ร้านได้รับเงินที่คุณโอนหลังหมดเวลาถือที่แล้ว", "The shop has recorded the transfer you made after your hold expired"],
  ["res.lateRefund", "ได้รับเงิน {amount} แต่ยืนยันการจองนี้ไม่ได้แล้ว ร้านจะคืนเงินจำนวนนี้เต็มจำนวน", "We received {amount}, but this booking can no longer be confirmed. The shop will refund this amount in full."],
  ["res.lateReceived", "ร้านได้รับเงิน {amount}", "The shop received {amount}"],
  ["res.lateQuoted", "ร้านกำลังตรวจรายการคืนเงิน", "The shop is reviewing the refund"],
  ["res.lateApproved", "ร้านอนุมัติการคืนเงินแล้ว ร้านเป็นผู้โอนคืน", "The shop has approved the refund and will transfer it back"],
  ["res.lateDone", "ร้านบันทึกว่าโอนคืนแล้ว {amount}", "The shop has recorded the refund of {amount}"],
  ["res.lateAsk", "มีคำถามเรื่องเงินนี้ ติดต่อร้าน {contact} พร้อมรหัสการจอง {code}", "Questions about this money? Contact the shop {contact} with booking code {code}"],
  ["res.lateAskNoContact", "มีคำถามเรื่องเงินนี้ ติดต่อร้านพร้อมรหัสการจอง {code}", "Questions about this money? Contact the shop with booking code {code}"],
  ["res.expiredPaidHow", "ร้านจะตรวจรายการโอนของคุณ และยืนยันการจองถ้ายังมีที่ว่างและยอดโอนครบตามที่ครบกำหนด หรือคืนเงินเต็มจำนวน", "The shop will check your transfer and confirm the booking if seats are still available and the amount covers what is due, or refund you in full."],
];
/** ตาราง §4.7: [code, reason | null, คีย์ที่คาด (ใต้ trips.), กลุ่มทำต่อ] — reason ในชุดชนะ code */
const ERR_TABLE: [string, string | null, string, "L" | "R" | "T"][] = [
  ["FORBIDDEN", null, P_ + "err.FORBIDDEN", "L"], ["NOT_FOUND", null, P_ + "err.NOT_FOUND", "L"], ["VALIDATION", null, P_ + "err.VALIDATION", "R"],
  ["VALIDATION", "TENDER_NOT_ALLOWED", P_ + "err.TENDER_NOT_ALLOWED", "R"], ["FORBIDDEN", "AGENCY_NOT_ENABLED", P_ + "err.AGENCY_NOT_ENABLED", "L"],
  ["CURRENCY_NOT_ALLOWED", "CURRENCY_NOT_THB", P_ + "err.CURRENCY_NOT_THB", "L"], ["STATE_CONFLICT", "NOT_EXPIRED", P_ + "notYet", "T"],
  ["VALIDATION", "NOT_LATE_PAYMENT_CASE", P_ + "err.NOT_LATE_PAYMENT_CASE", "L"], ["STATE_CONFLICT", "BOOKER_PURGED", P_ + "purged", "L"] /* ORACLE รอบ 2: ใบเขียน err.BOOKER_PURGED "= bookings.late.purged" ⇒ คีย์เดียวกัน */,
  ["STATE_CONFLICT", null, P_ + "err.STATE_CONFLICT", "L"], ["IDEMPOTENCY_CONFLICT", null, P_ + "err.IDEMPOTENCY_CONFLICT", "L"],
  ["IDEMPOTENCY_CONFLICT", "REFERENCE_ALREADY_USED", P_ + "err.REFERENCE_ALREADY_USED", "R"], ["IDEMPOTENCY_CONFLICT", "SLIP_ALREADY_USED", P_ + "err.SLIP_ALREADY_USED", "R"],
  ["STATE_CONFLICT", "SLIP_NOT_APPROVED", P_ + "err.SLIP_NOT_APPROVED", "R"], ["VALIDATION", "SLIP_MISMATCH", P_ + "err.SLIP_MISMATCH", "R"],
  ["STATE_CONFLICT", "SIBLING_BOOKING", P_ + "sibling", "R"], ["VALIDATION", "SNAPSHOT_INVALID", P_ + "err.SNAPSHOT_INVALID", "L"],
  ["VALIDATION", "POLICIES_REQUIRED", P_ + "err.POLICIES_REQUIRED", "T"], ["STATE_CONFLICT", "REFUND_REQUEST_CLOSED", P_ + "err.REFUND_REQUEST_CLOSED", "L"],
  ["STATE_CONFLICT", "REFUND_IN_PROGRESS", P_ + "err.REFUND_IN_PROGRESS", "L"], ["STATE_CONFLICT", "INTEGRITY", P_ + "err.INTEGRITY", "L"],
  ["BUSY", "PROMO_CHANGED", P_ + "err.PROMO_CHANGED", "T"], ["BUSY", null, P_ + "err.BUSY", "T"], ["WHATEVER_ELSE", null, P_ + "err.other", "L"],
];
/** testid ของใบ §12 */
const TID = {
  drawer: ["trips-bk-late", "trips-bk-late-blocked", "trips-bk-late-money", "trips-bk-late-request", "trips-bk-late-replaced", "trips-bk-late-approve", "trips-bk-late-transfer"],
  dialog: ["trips-late-dialog", "trips-late-summary", "trips-late-amount", "trips-late-tender-TRANSFER", "trips-late-tender-PROMPTPAY", "trips-late-reference", "trips-late-sibling", "trips-late-sibling-confirm", "trips-late-replaces", "trips-late-predict", "trips-late-confirm", "trips-late-result", "trips-late-error", "trips-late-notyet", "trips-late-reload"],
};

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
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
  const RBAC = await tryImport("@/lib/core/rbac");
  const LCO = await tryImport("@/lib/modules/trips/late-payment-core");
  const LSV = await tryImport("@/lib/modules/trips/late-payment");
  const LAC = await tryImport("@/lib/modules/trips/late-payment-actions");
  const MACT = await tryImport("@/lib/modules/trips/money-actions");
  const BVC = await tryImport("@/lib/modules/trips/booking-view-core");
  const BSI = await tryImport("@/lib/platform/trips-book");
  const BCI = await tryImport("@/lib/platform/trips-book-core");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const needTrips = (): Rec => { if (!TR) throw new AssertFail(`ยังไม่มีโมดูล trips (${TRI.err.slice(0, 120)})`); return TR; };
  const fn = (name: string): AnyFn => { const f = needTrips()[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name}`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = fn(name); try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const callF = async (f: unknown, what: string, ...a: unknown[]): Promise<Rec> => { ok(typeof f === "function", `ไม่มี ${what}`); try { return asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? asRec(r.vm) ?? r; };
  const tags = (r: Rec): string[] => [String(r.code ?? ""), String(asRec(r.details)?.reason ?? ""), String(r.reason ?? "")];
  const codeR = (r: Rec, code: string, what: string, reason?: string) => {
    const t = tags(r);
    ok(r.ok === false && (reason ? t[0] === code && (t[1] === reason || t[2] === reason) : t[0] === code), `${what}: ต้อง ${code}${reason ? ` ${reason}` : ""} ได้ ${fmt(r)}`);
  };
  const S = (name: string): AnyFn => { const f = SETI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${name} (${SETI.err.slice(0, 80)})`); return f as AnyFn; };
  const bvc = (name: string): unknown => { const v = BVC.mod?.[name]; if (v === undefined) throw new AssertFail(`booking-view-core ยังไม่มี ${name} (${BVC.err.slice(0, 80) || "ไม่ส่งออก"})`); return v; };
  const lateDecisionOf = (): AnyFn => { const f = LCO.mod?.lateDecisionOf; if (typeof f !== "function") throw new AssertFail(`ไม่มี lateDecisionOf ของ b1 (${LCO.err.slice(0, 80)})`); return f as AnyFn; };

  // ═══════════════ ตั้งร้านชั่วคราว ═══════════════
  const tA = rid("tA");
  const uA = rid("uA"), uG = rid("uG"), uN = rid("uN"), uR = rid("uR");
  const UNIT_SLUG: Record<string, string> = { [uA]: `${SLUG}a-${STAMP}`, [uG]: `${SLUG}g-${STAMP}`, [uN]: `${SLUG}n-${STAMP}`, [uR]: `${SLUG}r-${STAMP}` };
  const SHOP_A = `${SLUG}${STAMP}-a`;
  const SHOP_PHONE = "076-000-452";
  let setupErr = "", settingsErr = "";
  type UserRec = { userId: string; tenantId: string; membershipId: string; name: string; role: string; unitAccess: string[]; perms: Rec };
  const U: Record<string, UserRec> = {};
  type Prod = { id: string; opt: string; unit: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  const DEP: Record<string, string> = {};
  type Bk = { key: string; id: string; code: string; dep: string; unit: string; token: string; phone: string; name: string };
  const BK: Record<string, Bk> = {};
  let promoRule = "", promoCode = "";
  let seq = 0, bkN = 0;
  const tc = (tag: string): Rec => { const a = U[tag]; if (!a) throw new AssertFail(`ไม่มีผู้ใช้ชั่วคราว ${tag} (${setupErr || "ยังไม่ตั้ง"})`); return { tenantId: a.tenantId, actorUserId: a.userId }; };
  const staff = (o: { unit?: string; now?: Date; who?: string } = {}): Rec => ({ tenantId: tA, unitId: o.unit ?? uA, channel: "COUNTER", actor: { kind: "STAFF", userId: String(U[o.who ?? "oa"]?.userId ?? "x") }, now: o.now ?? TL, locale: "th" });
  const mkUser = async (tag: string, role: string, unitAccess: string[], perms: Rec) => {
    const id = rid(`u${tag}`), mb = rid(`mb${tag}`); const name = `ผู้ทดสอบ ${tag}`;
    await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name, updatedAt: new Date() });
    await insertRow("Membership", { id: mb, userId: id, tenantId: tA, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = { userId: id, tenantId: tA, membershipId: mb, name, role, unitAccess, perms };
  };
  const mkProd = async (key: string, unitId: string) => {
    const id = rid(`p${key}`), opt = rid(`o${key}`);
    await insertRow("TripProduct", { id, tenantId: tA, unitId, slug: `w14b2qc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key}`, en: `Test ${key}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId: tA, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId: tA, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId: tA, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: R.parkChildSatang }), active: true, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", ADULT], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId: tA, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt, unit: unitId, pt };
  };
  const mkDep = async (key: string, o: { prod?: string; cap?: number } = {}): Promise<string> => {
    const p = PRD[o.prod ?? "PA"]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${o.prod ?? "PA"}`);
    const startsAt = new Date(BKK(DEP_DATE, "08:00").getTime() + (seq++ % 500) * MIN); const id = rid(`d${key}`);
    await insertRow("TripDeparture", { id, tenantId: tA, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: DEP_DATE, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.cap ?? 10, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[key] = id; return id;
  };
  /** จองผ่านบริการจริง (STAFF bookTripsNow) — PAY_NOW ⇒ HOLD (hold PAYMENT) · PAY_LATER ⇒ CONFIRMED */
  const mkBk = async (key: string, depKey: string, o: { prod?: string; a?: number; pay?: "PAY_LATER" | "PAY_NOW"; promo?: string; now?: Date; phone?: string; name?: string } = {}): Promise<Bk> => {
    const prod = o.prod ?? "PA"; const p = PRD[prod]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${prod}`);
    const dep = DEP[depKey]; if (!dep) throw new AssertFail(`ไม่มีรอบ ${depKey}`);
    const ctx = staff({ unit: p.unit, now: o.now ?? T0 });
    const lines = [{ productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: o.a ?? 2 }], extras: [], ...(o.promo ? { promoCode: o.promo } : {}) }];
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), `quoteTrips ${key}`);
    bkN++; const phone = o.phone ?? `08${String(30_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}`; const name = o.name ?? `ลูกค้าทดสอบ ${key} ${STAMP}`;
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name, phone }, pay: { method: o.pay ?? "PAY_NOW" } }, {});
    ok(r.ok === true, `bookTripsNow ${key}: ${fmt(r)}`); const ref = asArr(r.value)[0] ?? {};
    const row = (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [String(ref.bookingId)]))[0] ?? {};
    const b: Bk = { key, id: String(ref.bookingId), code: String(row.code ?? ref.code), dep, unit: p.unit, token: String(ref.publicToken ?? ""), phone, name };
    BK[key] = b; return b;
  };
  const bk = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const evs = async (bid: string, kind?: string) => q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "bookingId" = $1 ${kind ? `AND kind = '${kind}'` : ""} ORDER BY "createdAt", id`, [bid]);
  const reqs = async (bid: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const lateReqs = async (bid: string) => (await reqs(bid)).filter((r) => asRec(r.computed)?.path === "LATE_PAYMENT");
  const reqRowOf = async (id: unknown): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE id = $1`, [String(id)]))[0] ?? {};
  const curLate = async (bid: string): Promise<Rec | undefined> => [...(await lateReqs(bid))].reverse().find((r) => r.status !== "WITHDRAWN");
  const lateRcv = async (bid: string) => (await evs(bid, "RECEIVED")).filter((e) => String(e.idempotencyKey ?? "").startsWith("rcv:late:"));
  const writeCount = async (b: Bk) => {
    const n = async (sql: string, p: unknown[]) => num((await q<{ n: number }>(sql, p))[0]?.n);
    return [
      await n(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [b.id]), await n(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "bookingId" = $1`, [b.id]),
      await n(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "targetId" = $1`, [b.id]), num((await bk(b.id)).version), String((await bk(b.id)).status),
    ];
  };
  const tenantWrites = async () => {
    const out: number[] = [];
    for (const t of ["AuditLog", "OutboxEvent", "TripMoneyEvent", "TripRefundRequest", "TripHold"]) out.push(num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = $1`, [tA]).catch(() => [{ n: -1 }]))[0]?.n));
    return out;
  };
  const setV = async (changes: Rec[]) => {
    const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa?.userId }, { tenantId: tA }, changes, { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings: ${fmt(r)}`);
  };
  const unitSet = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const baseSettings = (u: string, grace: number, contact: boolean, autoApprove = 100_000_000): Rec[] => [
    unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"), unitSet(u, "trips.pay.balanceDueDaysBefore", 20),
    unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", grace), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", autoApprove), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet(u, "trips.public.bookingEnabled", true),
    ...(contact ? [unitSet(u, "trips.public.shopContact", { phone: SHOP_PHONE, line: null, address: "452 ถนนทดสอบ ภูเก็ต" })] : []), // ไม่มี LINE (คำต้องห้ามของข้อความ · ข้อสอบตรวจก้อนลูกค้าด้วย)
  ];
  const USE_PERMS = (): Rec => asRec((LEVELS.mod?.permissionsForLevel as AnyFn | undefined)?.("trips", "USE", {})) ?? {};
  const VIEW_PERMS = (): Rec => asRec((LEVELS.mod?.permissionsForLevel as AnyFn | undefined)?.("trips", "VIEW", {})) ?? {};
  try {
    for (const t of ["TripProduct", "TripPaxType", "TripExtra", "TripDeparture", "TripPrice", "TripPriceRule", "TripBooking", "TripPaymentDue", "TripMoneyEvent", "TripRefundRequest", "TripHold"]) await needTable(t);
    await insertRow("Tenant", { id: tA, name: `ทดสอบ W1.4b2 ${STAMP}`, slug: SHOP_A, updatedAt: new Date() }); tenantIds.push(tA);
    for (const u of [uA, uG, uN, uR]) await insertRow("BusinessUnit", { id: u, tenantId: tA, type: "TRIPS", name: `หน่วย ${UNIT_SLUG[u]}`, slug: UNIT_SLUG[u], settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    // สิทธิ์ 4 ระดับ (ใบ §11 · แบบ T1.6 §7) + ผู้อนุมัติ: trips.payment.record / refund.* เป็นคีย์อ่อนไหว — ระดับใช้งานล้วนไม่มี
    const use = USE_PERMS(), view = VIEW_PERMS(); const all = [uA, uG, uN, uR];
    await mkUser("oa", "OWNER", ["*"], {});
    await mkUser("mg", "MANAGER", ["*"], {});
    await mkUser("use", "STAFF", all, { ...use, "trips.payment.record": true }); // ใช้งาน + ติ๊ก payment.record
    await mkUser("lvl", "STAFF", all, { ...use }); // ระดับใช้งานล้วน
    await mkUser("view", "STAFF", all, { ...view });
    await mkUser("pay", "STAFF", all, { "trips.booking.view": true, "trips.payment.record": true }); // ไม่มี booking.create
    await mkUser("appr", "STAFF", all, { ...use, "trips.payment.record": true, "trips.refund.approve": true, "trips.refund.execute": true });
    // ORACLE รอบ 3 · L7: ผู้ใช้ไม่มีชื่อ (listStaffAccess เติมชื่อจากส่วนหน้าอีเมล) — แถวตรง name = NULL (ไม่ได้ ⇒ "")
    await mkUser("nn", "STAFF", all, { ...use, "trips.payment.record": true });
    try { await pool.query(`UPDATE "User" SET name = NULL WHERE id = $1`, [U.nn?.userId]); } catch { await pool.query(`UPDATE "User" SET name = '' WHERE id = $1`, [U.nn?.userId]); }
    (U.nn as UserRec).name = "";
    for (const [k, u] of [["PA", uA], ["PG", uG], ["PN", uN], ["PR", uR]] as const) await mkProd(k, u);
    promoCode = `W14B2P${hex(2)}`.toUpperCase(); promoRule = rid("ru");
    await insertRow("TripPriceRule", { id: promoRule, tenantId: tA, unitId: uA, productId: null, kind: "PROMO_CODE", code: promoCode, params: JSON.stringify({ kind: "PROMO_CODE", code: promoCode, discountBp: 1_000, maxUses: 50 }), priority: 0, active: true, usedCount: 0, updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  try {
    if (!setupErr) await setV([...baseSettings(uA, 0, true), ...baseSettings(uG, 24, true), ...baseSettings(uN, 0, false), ...baseSettings(uR, 0, true, 0)] /* ORACLE รอบ 3: uR ไม่อนุมัติเอง (คำขอตารางปกติ QS ต้อง QUOTED) */);
  } catch (e) { settingsErr = errMsg(e); console.log(`  ⚠️ ตั้งค่าตั้งไม่สำเร็จ: ${settingsErr}`); }
  const needSetup = () => { needTrips(); ok(!setupErr, `ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); ok(!settingsErr, `ตั้งค่าตั้งไม่สำเร็จ: ${settingsErr}`); };

  // ═══════════════ ฟิกซ์เจอร์ (ผ่านเส้นจริง · ล้มรายตัวแล้วจดเหตุ) ═══════════════
  const BKERR: Record<string, string> = {};
  const tryFx = async (tag: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { BKERR[tag] = e instanceof AssertFail ? e.message : errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ ${tag}: ${BKERR[tag]}`); } };
  /** การจองที่จะหมดเวลา: รอบของตัวเอง + HOLD ณ now (ค่าเริ่ม T0) */
  const exp = (key: string, o: { cap?: number; prod?: string; promo?: string; now?: Date } = {}) => tryFx(key, async () => {
    await mkDep(`d_${key}`, { prod: o.prod, cap: o.cap }); await mkBk(key, `d_${key}`, { prod: o.prod, promo: o.promo, now: o.now, phone: o.promo ? `08${String(40_000_000 + bkN * 13).slice(-8)}` : undefined });
  });
  /** เติมที่นั่งด้วยการจองจริงที่จ่ายครบ (CONFIRMED → PAID) */
  const fill = async (tag: string, depKey: string, a: number, o: { prod?: string; phone?: string; name?: string; payFull?: boolean } = {}) => {
    const b = await mkBk(tag, depKey, { prod: o.prod, a, pay: "PAY_LATER", now: addMs(TX, MIN), phone: o.phone, name: o.name });
    if (o.payFull !== false) {
      const payable = num(asRec(asRec((await bk(b.id)).policySnapshot)?.totals)?.payableSatang);
      V(await call("recordTripPayment", staff({ unit: b.unit, now: addMs(TX, 2 * MIN) }), { bookingId: b.id, amountSatang: payable, tender: "TRANSFER", reference: `FILL${hex(4)}`, idempotencyKey: `f${hex(6)}` }), `จ่ายครบ ${tag}`);
    }
    return b;
  };
  /** รับเงินหลังหมดเวลา (บริการ b1 จริง) */
  const REF: Record<string, string> = {};
  const lateSvc = async (b: Bk, amount: unknown, o: { who?: string; now?: Date; ref?: string | null; tender?: string; key?: string; confirmSibling?: boolean; version?: number } = {}): Promise<Rec> => {
    const f = LSV.mod?.acceptLatePayment ?? TR?.acceptLatePayment; ok(typeof f === "function", `ไม่มี acceptLatePayment ของ b1 (${LSV.err.slice(0, 80)})`);
    const reference = o.ref === undefined ? `W14B2 ${b.key} ${hex(3)}` : o.ref;
    const inp: Rec = { unitId: b.unit, bookingId: b.id, expectedVersion: o.version ?? num((await bk(b.id)).version), amountSatang: amount, tender: o.tender ?? "TRANSFER", ...(reference === null ? {} : { reference }), idempotencyKey: o.key ?? `lt${hex(8)}`, ...(o.confirmSibling ? { confirmSibling: true } : {}) };
    const r = await callF(f, "acceptLatePayment", tc(o.who ?? "oa"), inp, { now: o.now ?? TL });
    if (r.ok === true && typeof reference === "string") REF[b.key] = reference.trim();
    return r;
  };
  const lateOk = async (b: Bk, amount: number, o: Parameters<typeof lateSvc>[2] = {}): Promise<Rec> => V(await lateSvc(b, amount, o), `acceptLatePayment ${b.key}`);
  const approveSvc = async (b: Bk, reqId: unknown, now: Date) => V(await call("decideTripRefund", staff({ unit: b.unit, now, who: "appr" }), { requestId: reqId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), `อนุมัติ ${b.key}`);
  const executeSvc = async (b: Bk, reqId: unknown, now: Date) => V(await call("executeTripRefund", staff({ unit: b.unit, now, who: "appr" }), { requestId: reqId, idempotencyKey: `x${hex(6)}` }), `โอนคืน ${b.key}`);
  let fixErr = "";
  if (!setupErr && !settingsErr) {
    try {
      // ── ห่วงเมื่อวาน (P10 วันอื่น): จอง T0 − 1 วัน → หมดเวลา TX − 1 วัน → รับ TL − 1 วัน ──
      await exp("PRV", { now: addMs(T0, -DAY) });
      // ── วันนี้ uA (ความจุ 10 = รอบว่าง) ──
      for (const k of ["RV", "LV", "AV", "E0", "PG1", "AG", "USD", "PEN", "PNR", "D_RV", "D_SH", "D_OV", "D_LH", "D_ST", "D_CU", "D_DC", "D_NS", "VMRO", "Q1R", "Q3V"]) await exp(k); // ORACLE รอบ 5: Q1R (Q1 สองแท็บ · รอบว่าง) · Q3V (Q3 รอบว่าง + เงินหลังหมดเวลา)
      // ── รอบที่จะเต็มหลังหมดเวลา (ความจุ 2) · รอบ 3: QA QB (มติ L1) · NN (L7 ผู้ใช้ไม่มีชื่อ) ──
      for (const k of ["SIB", "RQ", "RA", "RD", "RR", "RR2", "RQQ", "LO", "D_SO", "AF", "AF2", "M6", "QA", "QB", "NN", "N1L", "N2L", "N2C", "N1R", "Q3E", "Q5L"]) await exp(k, { cap: 2 }); // ORACLE รอบ 5: Q3E (ตัวควบคุม Q3 รอบเต็มไม่มีเงิน) · Q5L (Q5 ทาง LATE ลบลูกค้าอย่างเดียว)
      await exp("SIB2", { cap: 6 });
      await exp("D_PU", { promo: promoCode }); await exp("PU2", { promo: promoCode });
      await exp("GR", { prod: "PG" }); // หน่วย X11 = 24 ชม.
      await exp("NC", { prod: "PN", cap: 2 }); // หน่วยไม่มีช่องทางติดต่อ (L8)
      // HOLD ที่ hold หมดแต่ตัวกวาดยังไม่มา (§4.1 NOT_EXPIRED_YET · ไม่มีการกวาดหลัง TX ในไฟล์นี้)
      await tryFx("NY", async () => { await mkDep("d_NY"); await mkBk("NY", "d_NY", { now: addMs(RNOW, -2 * HOUR) }); });
      // แถวตรง: PENDING + hold SHOP_CONFIRM ก่อนกวาด (⇒ EXPIRED ที่ไม่ใช่กรณีรอโอน · NOT_LATE_PAYMENT_CASE)
      await tryFx("PEN", async () => { await pool.query(`UPDATE "TripBooking" SET status = 'PENDING' WHERE id = $1`, [BK.PEN?.id]); await pool.query(`UPDATE "TripHold" SET purpose = 'SHOP_CONFIRM' WHERE "bookingId" = $1`, [BK.PEN?.id]); });
      // ตัวกวาดจริง: เมื่อวานก่อน แล้ววันนี้
      for (const at of [addMs(TX, -DAY), TX]) { const ex = await call("runExpireHolds", at, { tenantIds: [tA] }); ok(ex.ok !== "THROW", `runExpireHolds ${isoOf(at)}: ${fmt(ex)}`); }
      // เติมรอบให้เต็ม (การจองจริงที่จ่ายครบ)
      for (const k of ["RQ", "RA", "RD", "RR", "RR2", "RQQ", "LO", "D_SO", "AF", "AF2", "M6", "QA", "QB", "NN", "N1L", "N2L", "N2C", "N1R", "Q3E", "Q5L"]) await tryFx(k, () => fill(`fill_${k}`, `d_${k}`, 2));
      await tryFx("NC", () => fill("fill_NC", "d_NC", 2, { prod: "PN" }));
      // พี่น้อง (§4.2): ผู้จองเดิม (เบอร์/ชื่อเดิม) จองรอบเดิมหลังหมดเวลา — SIB เต็ม (จ่ายครบ) · SIB2 ยังมีที่ (CONFIRMED ไม่จ่าย)
      for (const [k, payFull] of [["SIB", true], ["SIB2", false]] as const) await tryFx(k, async () => {
        const s = BK[k] as Bk; const sib = await fill(`sib_${k}`, `d_${k}`, 2, { phone: s.phone, name: s.name, payFull });
        const a = await bk(s.id), b2 = await bk(sib.id); if (a.bookerPartyId !== b2.bookerPartyId) await pool.query(`UPDATE "TripBooking" SET "bookerPartyId" = $2 WHERE id = $1`, [b2.id, a.bookerPartyId]); // แถวตรงถ้าเบอร์เดิมไม่รวม Party
      });
      // แถวตรง: ผู้จองถูกลบ · เอเจนซี่ · USD · รอบเริ่มแล้ว · เลยปิดรับ · หยุดขายหน้าร้าน · โค้ดส่วนลดปิด · มีเงินแต่ไม่มีคำขอ
      await tryFx("PG1", () => pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = $2 WHERE id = $1`, [BK.PG1?.id, addMs(TX, 5 * MIN)]));
      await tryFx("AG", () => pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT', "agentAccountId" = $2 WHERE id = $1`, [BK.AG?.id, `w14b2-agent-${STAMP}`]));
      await tryFx("USD", () => pool.query(`UPDATE "TripBooking" SET currency = 'USD' WHERE id = $1`, [BK.USD?.id]));
      await tryFx("D_ST", () => pool.query(`UPDATE "TripDeparture" SET "startsAt" = $2, "endsAt" = $3 WHERE id = $1`, [DEP.d_D_ST, addMs(TL, -HOUR), addMs(TL, 7 * HOUR)]));
      await tryFx("D_CU", () => pool.query(`UPDATE "TripDeparture" SET "cutoffAt" = $2 WHERE id = $1`, [DEP.d_D_CU, addMs(TL, -HOUR)]));
      await tryFx("D_NS", () => pool.query(`UPDATE "TripDeparture" SET "stopSell" = $2::jsonb WHERE id = $1`, [DEP.d_D_NS, JSON.stringify({ channels: ["COUNTER"], reason: "หยุดขายทดสอบ" })]));
      await tryFx("D_DC", async () => { // รอบที่เหลือแต่การจองหมดเวลา ⇒ ยกเลิกรอบทางเดิม (T1.2) · ไม่ได้ ⇒ แถวตรง CANCELLED
        const r = await call("cancelDeparture", tc("oa"), { unitId: uA, departureId: DEP.d_D_DC, reason: "ทดสอบรอบปิด" }, { now: addMs(TL, -HOUR) });
        if (r.ok !== true) await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [DEP.d_D_DC]);
      });
      // ORACLE รอบ 2: ตัวกวาดไม่คืนโค้ด — consumer trips.booking.expired จริง (onTripBookingExpired) คืน redemption เป็น RELEASED ก่อน (แบบ qc-trips-w1.4b PR-1) แล้วจึงปิดกฎ
      for (const k of ["D_PU", "PU2"]) await tryFx(k, async () => { const c = await call("onTripBookingExpired", { tenantId: tA, unitId: uA, bookingId: BK[k]?.id }); ok(c.ok === true && num(asRec(c.value)?.released ?? c.released) >= 1, `consumer ${k}: ${fmt(c)}`); });
      await tryFx("D_PU", () => pool.query(`UPDATE "TripPriceRule" SET active = false WHERE id = $1`, [promoRule]));
      await tryFx("PNR", async () => {
        await insertRow("TripMoneyEvent", { id: rid("tme"), tenantId: tA, unitId: uA, bookingId: BK.PNR?.id, kind: "RECEIVED", amountSatang: DEP1, vatSatang: 13_738, passThroughSatang: 0, dueId: null, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `rcv:qcrow:${hex(8)}:1`, createdAt: TL, updatedAt: TL });
        await pool.query(`UPDATE "TripBooking" SET "paidSatang" = $2 WHERE id = $1`, [BK.PNR?.id, DEP1]);
      });
      // การจองปกติ (ตัวควบคุมเงินสด + R6): CONFIRMED (PAY_LATER) · NORM รับเงินสดวันเดียวกัน
      await tryFx("NORM", async () => { await mkDep("d_NORM"); const n = await mkBk("NORM", "d_NORM", { pay: "PAY_LATER", now: addMs(TX, MIN) }); await mkBk("NORM2", "d_NORM", { pay: "PAY_LATER", now: addMs(TX, MIN) });
        V(await call("recordTripPayment", staff({ now: addMs(TL, 9 * MIN) }), { bookingId: n.id, amountSatang: 100_000, tender: "CASH", idempotencyKey: `c${hex(6)}` }), "NORM เงินสด"); });
      // คำขอ DEPARTURE_CANCEL (ตัวควบคุมรายการอายุ: ไม่ใช่ป้าย LATE) — T1.6a1 จริง
      await tryFx("cX", async () => {
        await mkDep("d_DC"); const cx = await mkBk("cX", "d_DC", { pay: "PAY_LATER", now: addMs(TX, MIN) });
        V(await call("recordTripPayment", staff({ now: addMs(TX, 2 * MIN) }), { bookingId: cx.id, amountSatang: DEP1, tender: "TRANSFER", reference: `CX${hex(4)}`, idempotencyKey: `c${hex(6)}` }), "จ่ายมัดจำ cX");
        const d = (await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [DEP.d_DC]))[0] ?? {};
        V(await call("cancelDepartureWithBookings", tc("oa"), { unitId: uA, departureId: DEP.d_DC, expectedVersion: num(d.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: addMs(TL, -HOUR) }), "ยกเลิกรอบ d_DC");
        V(await call("resolveCancelledBooking", tc("oa"), { unitId: uA, bookingId: cx.id, expectedVersion: num((await bk(cx.id)).version), choice: "REFUND", idempotencyKey: `rs${hex(6)}` }, { now: addMs(TL, -50 * MIN) }), "resolve REFUND cX");
      });
      // ── รับเงินหลังหมดเวลาผ่าน b1 จริง ──
      await tryFx("PRV", () => lateOk(BK.PRV as Bk, 100_000, { now: addMs(TL, -DAY) })); // SHORT ⇒ คำขอ (วันก่อน)
      await tryFx("LO", () => lateOk(BK.LO as Bk, DEP1, { now: addMs(TL, -30 * MIN) })); // คำขอเก่าสุด (รายการอายุ)
      await tryFx("RQ", () => lateOk(BK.RQ as Bk, DEP1, { now: TL }));
      await tryFx("RA", async () => { const v = await lateOk(BK.RA as Bk, DEP1, { now: addMs(TL, MIN) }); await approveSvc(BK.RA as Bk, v.refundRequestId, addMs(TL, 10 * MIN)); });
      await tryFx("RD", async () => { const v = await lateOk(BK.RD as Bk, DEP1, { now: addMs(TL, 2 * MIN), tender: "PROMPTPAY" }); await approveSvc(BK.RD as Bk, v.refundRequestId, addMs(TL, 10 * MIN)); await executeSvc(BK.RD as Bk, v.refundRequestId, addMs(TL, 20 * MIN)); });
      for (const [k, approveNew] of [["RR", false], ["RR2", true]] as const) await tryFx(k, async () => { // R4-7: อนุมัติแล้ว → โอนเพิ่ม ⇒ ถอนคำขอเดิม + คำขอใหม่ยอดรวม
        const b = BK[k] as Bk; const v = await lateOk(b, DEP1, { now: addMs(TL, 3 * MIN) }); await approveSvc(b, v.refundRequestId, addMs(TL, 10 * MIN));
        const v2 = await lateOk(b, 50_000, { now: addMs(TL, 20 * MIN) }); if (approveNew) await approveSvc(b, v2.refundRequestId, addMs(TL, 30 * MIN));
      });
      await tryFx("RQQ", async () => { await lateOk(BK.RQQ as Bk, DEP1, { now: addMs(TL, 4 * MIN) }); await lateOk(BK.RQQ as Bk, 50_000, { now: addMs(TL, 20 * MIN) }); }); // แทนคำขอที่ยังไม่อนุมัติ (ตัวควบคุม R4-7)
      await tryFx("LV", () => lateOk(BK.LV as Bk, 300_000, { now: addMs(TL, 5 * MIN), who: "appr" })); // ฟื้น · สองใบรับ (งวด 1 + ส่วนของงวด 2) = หนึ่งรายการ P10
      await tryFx("PU2", () => lateOk(BK.PU2 as Bk, DEP1, { now: addMs(TL, 6 * MIN) })); // โค้ดส่วนลดยืนยันไม่ได้ (R3-7)
      await tryFx("NC", () => lateOk(BK.NC as Bk, DEP1, { now: addMs(TL, 7 * MIN) }));
      await tryFx("M6", () => lateOk(BK.M6 as Bk, DEP1, { now: addMs(TL, 8 * MIN) }));
      // ── ORACLE รอบ 3 · มติ L1 / L7 ──
      for (const [k, m] of [["QA", 10], ["QB", 11]] as const) await tryFx(k, () => lateOk(BK[k] as Bk, DEP1, { now: addMs(TL, m * MIN) })); // คำขอ LATE QUOTED
      await tryFx("NN", () => lateOk(BK.NN as Bk, DEP1, { now: addMs(TL, 9 * MIN), who: "nn" })); // ผู้กดไม่มีชื่อ
      const mkDepCancelQuoted = (k: string) => tryFx(k, async () => { // คำขอคืนเต็มของรอบที่ร้านยกเลิก ที่ QUOTED (เงินเข้าหลังยกเลิก · F1) — T1.6a1 จริง
        await mkDep(`d_${k}`); const dx = await mkBk(k, `d_${k}`, { pay: "PAY_LATER", now: addMs(TX, MIN) });
        V(await call("recordTripPayment", staff({ now: addMs(TX, 2 * MIN) }), { bookingId: dx.id, amountSatang: DEP1, tender: "TRANSFER", reference: `${k}1 ${hex(4)}`, idempotencyKey: `c${hex(6)}` }), `มัดจำ ${k}`);
        const d = (await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [DEP[`d_${k}`]]))[0] ?? {};
        V(await call("cancelDepartureWithBookings", tc("oa"), { unitId: uA, departureId: DEP[`d_${k}`], expectedVersion: num(d.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: addMs(TL, -HOUR) }), `ยกเลิกรอบ d_${k}`);
        V(await call("recordTripPayment", staff({ now: addMs(TL, -40 * MIN) }), { bookingId: dx.id, amountSatang: 50_000, tender: "TRANSFER", reference: `${k}2 ${hex(4)}`, idempotencyKey: `c${hex(6)}` }), `เงินเข้าหลังยกเลิก ${k}`);
        V(await call("resolveCancelledBooking", tc("oa"), { unitId: uA, bookingId: dx.id, expectedVersion: num((await bk(dx.id)).version), choice: "REFUND", idempotencyKey: `rs${hex(6)}` }, { now: addMs(TL, -30 * MIN) }), `resolve REFUND ${k}`);
      });
      const mkLadderQuoted = (k: string) => tryFx(k, async () => { // ตัวควบคุม: คำขอคืนตามตารางยกเลิกปกติ (ไม่ใช่ทางคืนเต็ม) QUOTED — หน่วย uR (ไม่อนุมัติเอง)
        await mkDep(`d_${k}`, { prod: "PR" }); const b = await mkBk(k, `d_${k}`, { prod: "PR", pay: "PAY_LATER", now: addMs(TX, MIN) });
        V(await call("recordTripPayment", staff({ unit: uR, now: addMs(TX, 2 * MIN) }), { bookingId: b.id, amountSatang: DEP1, tender: "TRANSFER", reference: `${k} ${hex(4)}`, idempotencyKey: `c${hex(6)}` }), `มัดจำ ${k}`);
        V(await call("requestTripRefund", staff({ unit: uR, now: TL }), { bookingId: b.id, expectedVersion: num((await bk(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), `ยื่นคืน ${k}`);
      });
      for (const k of ["DX", "N1D"]) await mkDepCancelQuoted(k);
      for (const k of ["QS", "N1S"]) await mkLadderQuoted(k);
      for (const [k, m] of [["N1L", 12], ["N2L", 13], ["N2C", 14], ["N1R", 15]] as const) await tryFx(k, () => lateOk(BK[k] as Bk, DEP1, { now: addMs(TL, m * MIN) })); // รอบ 4 · มติ N
      await tryFx("Q3V", () => lateOk(BK.Q3V as Bk, 100_000, { now: addMs(TL, 16 * MIN) })); // ORACLE รอบ 5 · Q3: รอบว่าง ยอดไม่ถึงงวด ⇒ SHORT คำขอ QUOTED
      await tryFx("Q5L", () => lateOk(BK.Q5L as Bk, DEP1, { now: addMs(TL, 17 * MIN) })); // ORACLE รอบ 5 · Q5: คำขอ LATE QUOTED (รอบเต็ม)
    } catch (e) { fixErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ล้ม: ${fixErr}`); }
  }
  const needFix = () => { needSetup(); ok(!fixErr, `ฟิกซ์เจอร์ล้ม: ${fixErr}`); };
  const B = (k: string): Bk => { needFix(); ok(!BKERR[k], `ฟิกซ์เจอร์ ${k} ไม่สำเร็จ: ${BKERR[k]}`); const b = BK[k]; ok(b, `ไม่มีการจองฟิกซ์เจอร์ ${k}`); return b as Bk; };

  // ── ตัวโหลด / ตัวเรนเดอร์ / ตัวเรียก action / หน้า ──
  const detail = async (tag: string, b: Bk, now: Date): Promise<Rec> => V(await call("loadBookingDetailVM", tc(tag), { unitId: b.unit, bookingId: b.id }, { now }), `loadBookingDetailVM ${b.key} (${tag})`);
  const req = createRequire(import.meta.url);
  let renderErr = "";
  const RX = (() => { try { return { intl: req("next-intl") as Rec, arc: req("next/dist/shared/lib/app-router-context.shared-runtime.js") as Rec, react: req("react") as Rec, rds: req("react-dom/server") as Rec }; } catch (e) { renderErr = errMsg(e); return null; } })();
  const flat = (o: unknown, pre = "", out: Record<string, string> = {}): Record<string, string> => { const r = asRec(o); if (!r) return out; for (const [k, v] of Object.entries(r)) { if (typeof v === "string") out[pre + k] = v; else flat(v, `${pre}${k}.`, out); } return out; };
  const json = (rel: string): Rec => asRec((() => { try { return JSON.parse(read(rel)); } catch { return null; } })()) ?? {};
  const baseJson = (rel: string): Rec => { const base = git(["merge-base", "HEAD", "session/trips"]).trim(); try { return asRec(JSON.parse(git(["show", `${base}:${rel}`]))) ?? {}; } catch { return {}; } };
  const th = json("src/messages/th/trips.json"), en = json("src/messages/en/trips.json");
  const fth = flat(th), fen = flat(en), bth = flat(json("src/messages/th/book.json")), ben = flat(json("src/messages/en/book.json"));
  const tpl = (lang: "th" | "en", k: string, vars: Rec = {}) => String((lang === "th" ? fth : fen)[k] ?? `∅${k}`).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m));
  const btpl = (lang: "th" | "en", k: string, vars: Rec = {}) => String((lang === "th" ? bth : ben)[k] ?? `∅${k}`).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m));
  const head = (s: string) => s.split("{")[0]?.trim() ?? "";
  const unent = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const wrap = (el: unknown, locale: "th" | "en"): string => {
    const ce = RX?.react.createElement as AnyFn; const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
    return String((RX?.rds.renderToStaticMarkup as AnyFn)(ce(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, ce(RX?.intl.NextIntlClientProvider, { locale, messages: { trips: locale === "th" ? th : en }, timeZone: "Asia/Bangkok" }, el))));
  };
  const render = (comp: unknown, props: Rec, locale: "th" | "en" = "th"): string => {
    ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`); ok(typeof comp === "function", "ไม่มีคอมโพเนนต์");
    return wrap((RX?.react.createElement as AnyFn)(comp, props), locale);
  };
  const byTestid = (html: string, id: string): string => {
    const i = html.indexOf(`data-testid="${id}"`); if (i < 0) return "";
    const st0 = html.lastIndexOf("<", i); const tag = /^<(\w+)/.exec(html.slice(st0))?.[1] ?? "div";
    if (/^(input|img|br|hr|meta|link)$/.test(tag)) return html.slice(st0, html.indexOf(">", i) + 1);
    let depth = 0; const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, "g"); re.lastIndex = st0;
    for (let m = re.exec(html); m; m = re.exec(html)) { if (m[2]) continue; depth += m[1] ? -1 : 1; if (depth === 0) return html.slice(st0, m.index + m[0].length); }
    return html.slice(st0);
  };
  /** ทุกก้อนที่ testid ขึ้นต้นด้วย prefix (เช่น trips-cash-late-row) */
  const allByTestid = (html: string, id: string): string[] => { const out: string[] = []; let from = 0; for (;;) { const i = html.indexOf(`data-testid="${id}"`, from); if (i < 0) break; out.push(byTestid(html.slice(html.lastIndexOf("<", i)), id)); from = i + 1; } return out; };
  const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
  const attrOf = (frag: string, name: string): string | null => { const m = new RegExp(`^<\\w+\\b[^>]*\\s${name}="([^"]*)"`).exec(frag); return m ? decode(m[1] ?? "") : null; };
  const hrefOf = (html: string, id: string): string | null => { const t = byTestid(html, id); const m = /^<a\b[^>]*\shref="([^"]*)"/.exec(t); return m ? decode(m[1] ?? "") : null; };
  const inputsOf = (frag: string): Record<string, string> => { const o: Record<string, string> = {}; for (const m of frag.matchAll(/<input\b[^>]*>/g)) { const n = /\sname="([^"]*)"/.exec(m[0])?.[1]; if (n) o[n] = decode(/\svalue="([^"]*)"/.exec(m[0])?.[1] ?? ""); }
    for (const m of frag.matchAll(/<select\b[^>]*\sname="([^"]*)"[^>]*>([\s\S]*?)<\/select>/g)) { const body = m[2] ?? ""; const sel = /<option\b[^>]*\sselected[^>]*\svalue="([^"]*)"/.exec(body) ?? /<option\b[^>]*\svalue="([^"]*)"[^>]*\sselected/.exec(body) ?? /<option\b[^>]*\svalue="([^"]*)"/.exec(body); o[m[1] ?? ""] = decode(sel?.[1] ?? ""); } return o; };
  const isDisabled = (frag: string) => /^<\w+\b[^>]*\sdisabled(=""|\s|>|\/)/.test(frag);
  const DRAWER = await tryImport("@/components/trips/BookingDrawer");
  const SCREEN = await tryImport("@/components/trips/BookingsScreen");
  const DIALOGS = await tryImport("@/components/trips/BookingDialogs");
  const PARTS = await tryImport("@/components/trips/BookingParts");
  const LPD = await tryImport("@/components/trips/LatePaymentDialog");
  const BASE_PATH = (u: string) => `/app/u/${UNIT_SLUG[u]}/trips/bookings`;
  const qy = (o: Rec = {}): Rec => ({ q: null, product: null, when: "upcoming", date: null, channel: "all", chip: "all", dep: null, b: null, view: "list", day: null, ...o });
  const channels = (): unknown => needTrips().DEPARTURE_SELL_CHANNELS ?? [];
  const drawerAt = async (tag: string, b: Bk, now: Date, locale: "th" | "en" = "th"): Promise<{ html: string; vm: Rec }> => {
    const vm = await detail(tag, b, now);
    return { vm, html: render(DRAWER.mod?.default, { unitSlug: UNIT_SLUG[b.unit], vm, base: BASE_PATH(b.unit), q: qy({ b: b.id }), channels: channels() }, locale) };
  };
  const dialogComp = () => { const c = LPD.mod?.default ?? LPD.mod?.LatePaymentDialog; ok(typeof c === "function", `ยังไม่มี LatePaymentDialog (${LPD.err.slice(0, 100) || "ไม่ส่งออก default/LatePaymentDialog"})`); return c; };
  const dialogAt = async (tag: string, b: Bk, now: Date, locale: "th" | "en" = "th"): Promise<{ html: string; vm: Rec }> => {
    const vm = await detail(tag, b, now); const row = asRec(vm.row) ?? {};
    return { vm, html: render(dialogComp(), { unitSlug: UNIT_SLUG[b.unit], vm, late: vm.late, code: row.code, bookingId: row.bookingId, onClose: () => undefined }, locale) };
  };
  const listVM = async (tag: string, input: Rec, now: Date): Promise<Rec> => V(await call("loadBookingListVM", tc(tag), { unitId: uA, ...input }, { now }), `loadBookingListVM ${fmt(input)}`);
  const screenOf = (u: string, list: Rec, locale: "th" | "en" = "th") => render(SCREEN.mod?.default, { unitSlug: UNIT_SLUG[u], list, detail: null, detailFailed: false, docs: null, cash: null, view: "list", day: null, channels: channels() }, locale);
  const cashVM = async (tag: string, day: string, now: Date): Promise<Rec> => V(await call("loadCashDayVM", tc(tag), { unitId: uA, businessDate: day }, { now }), `loadCashDayVM ${day}`);
  const cashOf = (cash: Rec, locale: "th" | "en" = "th") => { const c = DIALOGS.mod?.CashDialog; ok(typeof c === "function", "ไม่มี CashDialog"); return render(c, { cash, base: BASE_PATH(uA), q: qy({ day: cash.businessDate }), onClose: () => undefined }, locale); };
  const measure = async (f: () => Promise<unknown>): Promise<{ n: number; sql: string[]; r: unknown }> => { sqlLog = []; counting = true; try { const r = await f(); return { n: realSql().length, sql: realSql(), r }; } finally { counting = false; } };
  /** สิทธิ์จริงจาก rbac (oracle ของปุ่ม/ช่องตามระดับ) */
  const can = (tag: string, action: string, unit = uA): boolean => {
    const a = U[tag]; const f = RBAC.mod?.assertCan; ok(a && typeof f === "function", `ไม่มี assertCan/ผู้ใช้ ${tag}`);
    try { (f as AnyFn)({ role: a?.role, unitAccess: a?.unitAccess, permissions: a?.perms }, { module: "trips", action, unitId: unit }); return true; } catch { return false; }
  };
  const canLate = (tag: string) => can(tag, "trips.booking.view") && can(tag, "trips.payment.record") && can(tag, "trips.booking.create");
  // ขอบเขตคำขอของ Next (action / หน้า)
  const nWork = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod;
  const nUnit = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod;
  const nCookies = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod;
  const ENV = await tryImport("@/lib/env");
  const HASH = await tryImport("@/lib/core/hash");
  const SESSION_COOKIE = asRec(ENV.mod)?.secureCookies === false ? "shark_session" : "__Host-shark_session";
  const cookieOf: Record<string, string> = {};
  const sessionCookie = async (tag: string): Promise<string> => {
    needSetup();
    if (!cookieOf[tag]) {
      const token = `w14b2ac${randomBytes(24).toString("hex")}`; const sha = HASH.mod?.sha256 as AnyFn | undefined; ok(typeof sha === "function", "ไม่มี sha256");
      await insertRow("Session", { id: rid("ss"), userId: U[tag]?.userId, tokenHash: String((sha as AnyFn)(token)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() });
      cookieOf[tag] = `${SESSION_COOKIE}=${token}; shark_tenant=${U[tag]?.tenantId}`;
    }
    return cookieOf[tag] as string;
  };
  const inRequest = async (path: string, search: string, phase: "action" | "render", hdrs: Record<string, string>, g: () => unknown): Promise<unknown> => {
    ok(asRec(nWork?.workAsyncStorage) && asRec(nUnit?.workUnitAsyncStorage) && typeof nCookies?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้ (โมดูลภายในของ next หาย)");
    const reqq = new Request(`http://qc.local${path}${search}`, { headers: { "user-agent": "qc-w14b2", ...hdrs } });
    const jar = new (nCookies?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase, implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    return run(asRec(nWork?.workAsyncStorage), workStore, () => run(asRec(nUnit?.workUnitAsyncStorage), unitStore, g));
  };
  const runAction = async (f: unknown, tag: string, unit: string, args: unknown[]): Promise<Rec> => {
    ok(typeof f === "function", "ไม่มี action");
    const cookie = await sessionCookie(tag);
    try { return asRec(await inRequest(BASE_PATH(unit), "", "action", { cookie }, () => (f as AnyFn)(...args))) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
  };
  const formOf = (o: Record<string, string>) => { const f = new FormData(); for (const [k, x] of Object.entries(o)) f.set(k, x); return f; };
  const lateAction = (tag: string, b: Bk, fields: Record<string, string>) => runAction(LAC.mod?.acceptLatePaymentAction, tag, b.unit, [UNIT_SLUG[b.unit], formOf(fields)]);
  /** ORACLE-EDIT W1.4b2-harness (ผู้คุม 19 ธ.ค.): หน้า bookings ส่ง ImportEntry (async server component · T1.10d 4747f3466) ⇒ เครื่องเรนเดอร์ sync ต้อง resolve ก่อน — แบบเดียวกับ t1.9b */
  const resolveAsyncEls = async (node: unknown, depth = 0): Promise<unknown> => {
    const Rc = RX?.react; if (!Rc || depth > 60) return node;
    if (Array.isArray(node)) return Promise.all(node.map((n) => resolveAsyncEls(n, depth + 1)));
    if (!(Rc.isValidElement as AnyFn)(node)) return node;
    const e = node as { type: unknown; props: Rec };
    if (typeof e.type === "function" && (e.type as AnyFn).constructor?.name === "AsyncFunction") {
      try { return await resolveAsyncEls(await (e.type as AnyFn)(e.props ?? {}), depth + 1); }
      catch (x) { if (!/not supported in Client Components/.test(errMsg(x))) throw x; return (Rc.createElement as AnyFn)("span", { "data-qc-async-server": String((e.type as AnyFn).name || "anonymous") }); }
    }
    let changed = false; const np: Rec = {};
    for (const [k, v] of Object.entries(e.props ?? {})) if (Array.isArray(v) || (Rc.isValidElement as AnyFn)(v)) { np[k] = await resolveAsyncEls(v, depth + 1); changed = true; }
    return changed ? (Rc.cloneElement as AnyFn)(node, np) : node;
  };
  const bookingsPage = async (tag: string, sp: Record<string, string>, locale: "th" | "en" = "th"): Promise<string> => {
    const PG = await tryImport("@/app/app/u/[unitSlug]/trips/bookings/page"); ok(typeof PG.mod?.default === "function", `ไม่มีหน้าการจอง (${PG.err.slice(0, 100)})`); ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`);
    const cookie = await sessionCookie(tag); let el: unknown;
    try { el = await inRequest(BASE_PATH(uA), `?${new URLSearchParams(sp)}`, "render", { cookie }, async () => resolveAsyncEls(await (PG.mod?.default as AnyFn)({ params: Promise.resolve({ unitSlug: UNIT_SLUG[uA] }), searchParams: Promise.resolve(sp) }))); } // ORACLE-EDIT W1.4b2-harness
    catch (e) { throw new AssertFail(`หน้า throw: ${errMsg(e).slice(0, 80)} ${String(asRec(e)?.digest ?? "")}`); }
    return wrap(el, locale);
  };
  let ipN = 0;
  const nextIp = () => { ipN++; const ip = `100.72.14.${ipN & 255}`; const bck = PUBI.mod?.bookClientKey; if (typeof bck === "function") usedClientKeys.push(String((bck as AnyFn)(ip))); return ip; };
  const resHtml = async (b: Bk, lang: "th" | "en" = "th"): Promise<string> => {
    const PRES = await tryImport("@/app/book/[shop]/my/[token]/page"); const Page = PRES.mod?.default; ok(typeof Page === "function", `โหลดหน้า my/[token] ไม่ได้ (${PRES.err.slice(0, 100)})`); ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`);
    const sp: Record<string, string> = lang === "en" ? { lang: "en" } : {};
    let el: unknown;
    try { el = await inRequest(`/book/${SHOP_A}/my/${b.token}`, lang === "en" ? "?lang=en" : "", "render", { "x-real-ip": nextIp(), "accept-language": lang }, () => (Page as AnyFn)({ params: Promise.resolve({ shop: SHOP_A, token: b.token }), searchParams: Promise.resolve(sp) })); }
    catch (e) { throw new AssertFail(`หน้าลูกค้า throw: ${errMsg(e).slice(0, 80)} ${String(asRec(e)?.digest ?? "")}`); }
    return String((RX?.rds.renderToStaticMarkup as AnyFn)(el));
  };
  const openRes = async (b: Bk, lang: "th" | "en" = "th"): Promise<Rec> => {
    const bck = PUBI.mod?.bookClientKey; ok(typeof bck === "function", `ไม่มี bookClientKey (${PUBI.err.slice(0, 60)})`); const ck = String((bck as AnyFn)(nextIp()));
    return callF(BSI.mod?.openBookReservation, "openBookReservation", { shop: SHOP_A, token: b.token, lang, acceptLanguage: lang, clientKey: ck }, { now: addMs(RNOW, -30 * MIN) });
  };
  const bkFailText = (out: Rec, locale: "th" | "en"): string => {
    const hook = PARTS.mod?.useBkFailText; ok(typeof hook === "function", "ไม่มี useBkFailText");
    const Probe = () => (RX?.react.createElement as AnyFn)("p", { "data-testid": "qc-probe" }, String(((hook as AnyFn)() as AnyFn)(out)));
    return unent(render(Probe, {}, locale));
  };
  const REAL_OUT: Record<string, Rec> = {}; // ผลผิดพลาดจริงจาก action/บริการ (ป้อนตัวแปลงใน TX-5)

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-0", "[pure] ตัวเลขคิดมือ: payable 820,000 = 2×(350,000 + 60,000) · มัดจำ 210,000 (30% ของค่าทริป) · นาฬิกา T0 < TX < TL < RNOW · วันเดินทาง = RNOW + 60 วัน (เวลาร้าน)", () => {
    eq([PAYABLE, DEP1], [820_000, 210_000], "ยอด");
    ok(T0 < TX && TX < TL && TL < RNOW, "ลำดับนาฬิกา"); eq(daysBetweenYmd(DEP_DATE, ymdBkk(RNOW)), 60, "วันเดินทาง");
  });
  await st("PC-1", "[service+db] ฟิกซ์เจอร์ผ่านเส้นจริง: RV EXPIRED (hold PAYMENT/EXPIRED · paid 0) · NY ยัง HOLD (hold หมดแล้ว ไม่ถูกกวาด) · PEN EXPIRED (hold SHOP_CONFIRM) · RQ REFUND SOLD_OUT คำขอ LATE QUOTED 210,000 · RA APPROVED · RD DONE · RR คำขอใหม่ QUOTED 260,000 + คำขอเดิม WITHDRAWN ที่มี approvedAt · LV ฟื้น (PART_PAID · 2 ใบรับ rcv:late:) · cX คำขอ DEPARTURE_CANCEL", async () => {
    const rv = await bk(B("RV").id); eq([rv.status, num(rv.paidSatang)], ["EXPIRED", 0], "RV");
    eq((await q<Rec>(`SELECT purpose, status FROM "TripHold" WHERE "bookingId" = $1`, [B("RV").id])).map((h) => `${h.purpose}/${h.status}`), ["PAYMENT/EXPIRED"], "RV hold");
    eq((await bk(B("NY").id)).status, "HOLD", "NY"); eq((await bk(B("PEN").id)).status, "EXPIRED", "PEN");
    const st0 = async (k: string) => { const r = await curLate(B(k).id); return [r?.status ?? null, num(r?.amountSatang)]; };
    eq([await st0("RQ"), await st0("RA"), await st0("RD"), await st0("RR")], [["QUOTED", DEP1], ["APPROVED", DEP1], ["DONE", DEP1], ["QUOTED", DEP1 + 50_000]], "คำขอ LATE");
    const old = (await lateReqs(B("RR").id)).find((r) => r.status === "WITHDRAWN"); ok(typeof asRec(old?.computed)?.approvedAt === "string", `RR คำขอเดิมไม่มี approvedAt: ${fmt(old?.computed)}`);
    eq([(await bk(B("LV").id)).status, (await lateRcv(B("LV").id)).length], ["PART_PAID", 2], "LV");
    eq((await reqs(B("cX").id)).map((r) => asRec(r.computed)?.path), ["DEPARTURE_CANCEL"], "cX");
  });
  await st("PC-2", "ℹ️ scope: [code] ตัวช่วยขอบเขต: BASE = merge-base(HEAD, session/trips) มีจริง · session/trips มี b1 (late-payment.ts · late-payment-actions.ts) · fromMainMerge negative (ไฟล์ของใบ ⇒ false)", () => scopeInfo("PC-2", () => {
    const base = git(["merge-base", "HEAD", "session/trips"]).trim(); ok(/^[0-9a-f]{40}$/.test(base), `ไม่มี merge-base (${base})`);
    for (const f of ["late-payment.ts", "late-payment-actions.ts", "late-payment-core.ts"]) ok(git(["cat-file", "-t", `session/trips:${MOD}${f}`]).trim() === "blob", `session/trips ไม่มี ${f}`);
    eq([fromMainMerge(ROOT, F_DIALOG), fromMainMerge(ROOT, MOD + "booking-screens.ts"), fromMainMerge(ROOT, "ledger/trips-briefs/W1.4b2.md")], [false, false, false], "negative");
  }));
  await st("PC-3", "[render] เครื่องเรนเดอร์ (ตัวควบคุม): BookingBadge ของแถว EXPIRED ⇒ ป้าย \"หมดเวลา\" (th ของ bookings.status.EXPIRED) · ตัวแปลงเดิม useBkFailText(BOOKING_EXPIRED) ⇒ ข้อความ bookings.reason.BOOKING_EXPIRED ทั้ง th/en (en ไม่มีอักษรไทย)", () => {
    const Badge = PARTS.mod?.BookingBadge; const h = render(Badge, { row: { badge: { kind: "EXPIRED", shape: "muted" }, hold: null, status: "EXPIRED" }, today: ymdBkk(RNOW), "data-testid": "qc-badge" });
    ok(unent(h).includes(tpl("th", "bookings.status.EXPIRED")), `ป้าย "${unent(h)}"`);
    const out = { ok: false, code: "STATE_CONFLICT", details: { reason: "BOOKING_EXPIRED" } };
    eq([bkFailText(out, "th"), bkFailText(out, "en")], [tpl("th", "bookings.reason.BOOKING_EXPIRED"), tpl("en", "bookings.reason.BOOKING_EXPIRED")], "useBkFailText"); ok(!THAI.test(bkFailText(out, "en")), "en มีไทย");
  });
  await st("PC-4", "[action] เครื่องเรียก action (ตัวควบคุม · b1 เดิม): acceptLatePaymentAction โดยผู้ระดับ \"ดู\" ⇒ FORBIDDEN ไม่มีการเขียน · recordTripPaymentAction บนการจองปกติ NORM2 (เจ้าของ) ⇒ ok", async () => {
    const b = B("AV"); const w0 = await writeCount(b);
    const r = await lateAction("view", b, { bookingId: b.id, expectedVersion: String(num((await bk(b.id)).version)), amountSatang: String(DEP1), tender: "TRANSFER", reference: `PC4 ${hex(3)}`, idempotencyKey: `late_${hex(12)}` });
    codeR(r, "FORBIDDEN", "view"); eq(await writeCount(b), w0, "ไม่มีการเขียน");
    const n = B("NORM2"); V(await runAction(MACT.mod?.recordTripPaymentAction, "oa", uA, [UNIT_SLUG[uA], { bookingId: n.id, amountSatang: 10_000, tender: "CASH", idempotencyKey: `pc4${hex(6)}` }]), "recordTripPaymentAction");
  });
  await st("PC-5", "[page] เครื่องเรนเดอร์หน้า (ตัวควบคุม): หน้าการจองของร้าน (เจ้าของ) มี trips-bk · หน้าลูกค้าของ E0 (หมดเวลา ไม่มีเงิน) มี book-res-expired + book-res-expired-money + ตารางคืนเงิน book-cancel-until (ตัวควบคุมของ CU-1)", async () => {
    ok(has(await bookingsPage("oa", {}), "trips-bk"), "หน้าร้านไม่มี trips-bk");
    const h = await resHtml(B("E0")); for (const id of ["book-res-expired", "book-res-expired-money", "book-cancel", "book-cancel-until"]) ok(has(h, id), `E0 ไม่มี ${id}`);
  });
  groupLine("PC");

  // ═══════════════ S ขอบเขต · โค้ด ═══════════════
  console.log("\n── S: ขอบเขต · โค้ด ──");
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim();
  const lit = (p: string) => `:(literal)${p}`;
  const sameAsSession = (f: string) => git(["diff", "--name-only", "session/trips", "--", lit(f)]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim() === "";
  /** ORACLE-EDIT ถดถอยเลน: ข้อสอบเดิมที่ต่างจาก BASE เฉพาะบรรทัดติดป้าย W1.4b2 ไม่นับเป็นการแตะของ builder */
  const oracleEditOnly = (f: string): boolean => {
    if (!/^scripts\/qc-trips-[\w.]+\.mts$/.test(f)) return false;
    const d = git(["diff", "-U0", BASE, "--", f]).split("\n"); const add = d.filter((l) => l.startsWith("+") && !l.startsWith("+++")), del = d.filter((l) => l.startsWith("-") && !l.startsWith("---"));
    return add.length > 0 && add.every((l) => /W1\.?4b2|w14b2/i.test(l)) && del.length <= add.length;
  };
  const changedVsBase = (): string[] => [...new Set([...git(["diff", "--name-only", BASE]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard"]).split("\n")].filter(Boolean))]
    .filter((f) => !f.startsWith("scratchpad/") && !f.startsWith("ledger/") && !ORACLE_FILES.includes(f) && !oracleEditOnly(f) && !sameAsSession(f) && !fromMainMerge(ROOT, f) && !fromW15Lane(ROOT, f) && !fromT16a2Lane(ROOT, f) && !fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b1 รอบ 1 (ข.4) */ && !fromT19Lane(ROOT, f) && !fromA14Lane(ROOT, f)); // ORACLE-EDIT T1.6a2 (A5): ไฟล์ของ T1.6a2 บนเลนในงบ [a2] ไม่ใช่ของใบนี้ · ORACLE-EDIT T1.9a รอบ 1 (ถดถอยเลน): ไฟล์ของใบ T1.9a บนเลน l3 ในงบ §2 ของ T1.9
  const addedLines = (f: string): string[] => git(["diff", "-U0", BASE, "--", lit(f)]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
  const removedLines = (f: string): string[] => git(["diff", "-U0", BASE, "--", lit(f)]).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---")).map((l) => l.slice(1));
  await st("S-1", "ℹ️ scope: [code] ขอบเขต §2 เทียบ BASE (ไม่นับไฟล์ที่ตรงกับ session/trips · ที่มาจาก main · scratchpad/ ledger/ · ไฟล์ข้อสอบ/ORACLE-EDIT): แตะเฉพาะ LatePaymentDialog.tsx (≤ 235 · ORACLE รอบ 5) · LateMoneyBox.tsx (≤ 95) + ไฟล์เดิม 15 ไฟล์ตามงบ −/+ ของตาราง §2", () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี BASE"); const allowed = new Set([...NEW_FILES.map(([f]) => f), ...LIMITED.map(([f]) => f)]);
    const ch = changedVsBase(); const out = ch.filter((f) => !allowed.has(f)); ok(out.length === 0, `แตะนอกขอบเขต: ${out.slice(0, 8).join(", ")}`);
    const bad: string[] = [];
    for (const [f, maxL] of NEW_FILES) { const s = read(f); if (s && s.split("\n").length > maxL + 1) bad.push(`${f} ${s.split("\n").length} บรรทัด (≤ ${maxL})`); }
    for (const [f, maxD, maxA] of LIMITED) {
      if (!ch.includes(f)) continue; const line = git(["diff", "--numstat", BASE, "--", lit(f)]).trim(); if (!line) continue;
      const [a, d] = line.split("\t").map(Number); if ((d ?? 0) > maxD || (a ?? 0) > maxA) bad.push(`${f} +${a}/−${d} (ได้ +${maxA}/−${maxD})`);
    }
    ok(bad.length === 0, `เกินงบ: ${bad.join(" · ")}`);
    // ORACLE รอบ 6: ตารางของตัวช่วยเลน (trips-lane-w14b2 · ใช้ในข้อขอบเขตของใบอื่น) = NEW_FILES + LIMITED ของข้อนี้ · ตัวควบคุมของตัวช่วยผ่าน (ปฏิเสธไฟล์นอกตาราง/เกินงบ)
    const mine = [...NEW_FILES.map(([f, n]) => `${f}|0|${n}`), ...LIMITED.map(([f, d, a]) => `${f}|${d}|${a}`)].sort(), lane = W14B2_FILES.map(([f, d, a]) => `${f}|${d}|${a}`).sort();
    eq(lane, mine, "ตารางตัวช่วยเลน W1.4b2"); ok(w14b2ControlOk(ROOT), "ตัวควบคุมของตัวช่วยเลน W1.4b2 ไม่ผ่าน");
  }));
  await st("S-2", "ℹ️ scope: [code] ไม่มี migration · ไม่มีคีย์ค่าตั้ง/คีย์สิทธิ์ใหม่: prisma/** src/lib/core/** src/lib/staff/** src/lib/payment/** src/app/api/** proxy.ts next.config.* ไม่ถูกแตะ", () => scopeInfo("S-2", () => {
    const re = [/^prisma\//, /^src\/lib\/(core|staff|payment)\//, /^src\/app\/api\//, /^(src\/)?proxy\.ts$/, /^next\.config\./];
    const hit = changedVsBase().filter((f) => re.some((x) => x.test(f))); ok(hit.length === 0, `แตะ: ${hit.slice(0, 6).join(", ")}`);
  }));
  await st("S-3", "ℹ️ scope: [code] ไฟล์ b1/ตระกูลไม่ถูกแก้ (§2 ห้ามแตะ): late-payment*.ts money*.ts cancel-departure.ts capacity*.ts costs.ts report-core.ts state.ts promo.ts pricing*.ts · trips-self*.ts · src/app/book/**/actions.ts · public-booking.ts · BookingsTable.tsx · index.ts · ข้อสอบ/seed/fixture เดิม — ตรงกับ BASE ทุกไบต์ · ยกเว้น refund.ts (มติ L1) ที่ทุกก้อนเพิ่มต้องอยู่ในรั้ว TRIPS W1.4b2 · ตัวควบคุม: ตัวจับรู้จักไฟล์ b1", () => scopeInfo("S-3", () => {
    const re = [/^src\/lib\/modules\/trips\/(late-payment[\w-]*|money[\w-]*|cancel-departure|capacity[\w-]*|costs|report-core|state|promo|pricing[\w-]*|index)\.ts$/, /^src\/lib\/platform\/(trips-self[\w-]*|public-booking)\.ts$/,
      /^src\/app\/book\/.*actions\.ts$/, /^src\/components\/trips\/BookingsTable\.tsx$/, /^scripts\/(qc-trips-[\w.]+\.mts|seed-trips[\w.-]*|trips-fixture\.mts|probe-trips[\w.-]*)$/];
    const isB1 = (f: string) => re.some((x) => x.test(f));
    eq([isB1(MOD + "late-payment.ts"), isB1(MOD + "late-payment-actions.ts"), isB1(MOD + "booking-screens.ts"), isB1(MOD + "refund.ts")], [true, true, false, false], "ตัวควบคุมตัวจับ");
    const hit = changedVsBase().filter(isB1); ok(hit.length === 0, `แตะไฟล์ต้องห้าม: ${hit.slice(0, 6).join(", ")}`);
    const b1 = ["late-payment.ts", "late-payment-core.ts", "late-payment-actions.ts", "money.ts", "money-core.ts"].filter((f) => git(["diff", "--name-only", BASE, "--", lit(MOD + f)]).trim() !== "" && !fromT16a2Lane(ROOT, MOD + f)); ok(b1.length === 0, `b1 ต่างจาก BASE: ${b1.join(", ")}`); // ORACLE-EDIT T1.6a2 รอบ 3 (มติ a2-3 · C1): money.ts ของ a2 ในงบ C1 (ตัวช่วยเลน · มีตัวควบคุม) ไม่ใช่การแก้ b1
    // ORACLE รอบ 3 · มติ L1: refund.ts แก้ได้เฉพาะในรั้ว TRIPS W1.4b2 — ทุกก้อนที่เพิ่ม (hunk) ต้องมีบรรทัดติดป้าย W1.4b2 หรืออยู่ในช่วงรั้ว ▸ … ◂ (กติกาเดียวกับ qc-trips-w1.4b S-4)
    const rf = MOD + "refund.ts"; const src = read(rf); const lines = src.split("\n"); const fenced = new Array(lines.length).fill(false) as boolean[]; let open = -1;
    lines.forEach((l, i) => { if (/W1\.4b2/.test(l)) fenced[i] = true; if (/TRIPS W1\.4b2\b[^\n]*▸/.test(l) && !/◂/.test(l)) open = i; if (open >= 0 && i > open && /◂/.test(l) && !/▸/.test(l)) { for (let j = open; j <= i; j++) fenced[j] = true; open = -1; } });
    const hunks = [...git(["diff", "-U0", BASE, "--", lit(rf)]).matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => [Number(m[1]), m[2] === undefined ? 1 : Number(m[2])] as const).filter(([, n]) => n > 0);
    const loose = hunks.filter(([st0, n]) => !Array.from({ length: n }, (_, k) => fenced[st0 - 1 + k]).some(Boolean) && Array.from({ length: n }, (_, k) => lines[st0 - 1 + k] ?? "").some((l) => l.trim()));
    ok(loose.length === 0, `refund.ts ก้อนนอกรั้ว TRIPS W1.4b2: บรรทัด ${loose.map(([x]) => x).join(",")}`);
  }));
  await st("S-4", "[code] ไม่มี server action ใหม่: ไม่มีไฟล์ที่แตะมี \"use server\" · LatePaymentDialog.tsx เรียก acceptLatePaymentAction จาก late-payment-actions · DepartureCancel.tsx ส่งออก RefundForm + รับ QUOTE_CHANGED + ฟอร์มอนุมัติส่ง expectedAmountSatang (รอบ 3) · LateMoneyBox.tsx ใช้ RefundForm + decideTripRefundAction/executeTripRefundAction เดิม · ไม่มีปุ่มปฏิเสธ (decision REJECT) (แยก scope-cleanup: 'use server' ตรวจไฟล์ใหม่ของใบตามรายการตายตัว · ไฟล์ที่ต่างจาก BASE = ℹ️ scope:)", async () => {
    const bad: string[] = [];
    for (const [f] of NEW_FILES) if (/^\s*["']use server["']/m.test(read(f))) bad.push(`${f} มี "use server"`);
    await scopeInfo("S-4", () => { const sb: string[] = []; for (const f of changedVsBase()) if (/^\s*["']use server["']/m.test(read(f))) sb.push(`${f} มี "use server"`); ok(sb.length === 0, sb.join(" · ")); });
    const dlg = stripComments(read(F_DIALOG)); if (!dlg) bad.push("ยังไม่มี LatePaymentDialog.tsx"); else if (!/acceptLatePaymentAction/.test(dlg) || !/late-payment-actions/.test(dlg)) bad.push("กล่องไม่เรียก acceptLatePaymentAction");
    // ORACLE รอบ 3 (มติหลัง r3 · DepartureCancel −2/+11 ผู้คุมรับ): RefundForm ส่งออก + รับ QUOTE_CHANGED ร่วมสองทาง · งบตรวจที่ S-1
    const dc = stripComments(read(CMP + "DepartureCancel.tsx")); if (!/^export function RefundForm\(/m.test(dc)) bad.push("DepartureCancel ไม่ส่งออก RefundForm"); if (!/QUOTE_CHANGED/.test(dc) || !/expectedAmountSatang/.test(dc)) bad.push("RefundForm/ฟอร์มอนุมัติทางร้านยกเลิกไม่รับ QUOTE_CHANGED/ไม่ส่ง expectedAmountSatang");
    const box = stripComments(read(F_BOX)); if (!box) bad.push("ยังไม่มี LateMoneyBox.tsx");
    else { if (!/RefundForm/.test(box)) bad.push("กล่องลิ้นชักไม่ใช้ RefundForm"); if (!/decideTripRefundAction/.test(box) || !/executeTripRefundAction/.test(box)) bad.push("กล่องลิ้นชักไม่ใช้ decide/executeTripRefundAction"); if (/["']REJECT["']/.test(box)) bad.push("มีปุ่มปฏิเสธ"); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-5", "[code] ตัวช่วยบริสุทธิ์ (scope-cleanup: ตรวจสถานะปัจจุบันทั้งไฟล์หลังตัดคอมเมนต์ แทนบรรทัดที่เพิ่มเทียบ BASE): booking-view-core.ts / trips-book-core.ts ไม่มี I/O (prisma · tenantDb · @/lib/core/db · fetch · new Date() ไร้อาร์กิวเมนต์) · trips-book.ts เรียก lateStateOf( ครั้งเดียวในไฟล์ (ใช้ผลเดิม · M15) · BookReservation.tsx ที่เพิ่มไม่มี <form/<button/onClick/useState/useEffect/\"use client\"", () => {
    const bad: string[] = [];
    for (const f of [MOD + "booking-view-core.ts", "src/lib/platform/trips-book-core.ts"]) { const a = stripComments(read(f)); if (!a) bad.push(`ไม่มี ${f}`); if (/prisma|tenantDb|@\/lib\/core\/db|\bfetch\(|new Date\(\)/.test(a)) bad.push(`${f} มี I/O/นาฬิกา`); }
    const tb = stripComments(read("src/lib/platform/trips-book.ts")); const n = (tb.match(/\blateStateOf\(/g) ?? []).length; if (n !== 1) bad.push(`trips-book.ts เรียก lateStateOf( ${n} ครั้ง`);
    const br = stripComments(read("src/components/book/BookReservation.tsx")); if (!br) bad.push("ไม่มี BookReservation.tsx"); if (/<form\b|<button\b|onClick|useState|useEffect|["']use client["']/.test(br)) bad.push("BookReservation เพิ่มองค์ประกอบโต้ตอบ");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-6", "[code] BookingParts.tsx: REASON_CODES มี REFERENCE_ALREADY_USED และ SLIP_ALREADY_USED (R6) · ATTENTION_CODES มี LATE_REFUND · ตัวแปลงของกล่องไม่อ่านข้อความไทยของบริการ (ไม่มี .message / messageTh ใน LatePaymentDialog.tsx)", () => {
    const s = stripComments(read(CMP + "BookingParts.tsx")); const bad: string[] = [];
    const arr = (name: string) => /\[([^\]]*)\]/.exec(s.slice(Math.max(0, s.indexOf(`const ${name}`))))?.[1] ?? "";
    for (const c of ["REFERENCE_ALREADY_USED", "SLIP_ALREADY_USED"]) if (!arr("REASON_CODES").includes(`"${c}"`)) bad.push(`REASON_CODES ไม่มี ${c}`);
    if (!arr("ATTENTION_CODES").includes(`"LATE_REFUND"`)) bad.push("ATTENTION_CODES ไม่มี LATE_REFUND");
    const dlg = stripComments(read(F_DIALOG)); if (/\.message\b|messageTh/.test(dlg)) bad.push("LatePaymentDialog อ่าน message/messageTh ของบริการ");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("S");

  // ═══════════════ P บริสุทธิ์ ═══════════════
  console.log("\n── P: ตัวช่วยบริสุทธิ์ ──");
  await st("P-1", "[pure] LATE_LIST_DEP = \"late:refund\" · lateAgeDaysOf(วันนี้, วันยื่น): (2027-03-04, 2027-03-01) 3 · วันเดียวกัน 0 · ข้ามเดือน (2027-03-01, 2027-02-28) 1 · ปีอธิกสุรทิน (2028-03-01, 2028-02-28) 2 · ข้ามปี (2028-01-02, 2027-12-31) 2 · วันยื่นในอนาคต ⇒ 0 (≥ 0) · รูปผิด ⇒ ไม่ throw และไม่ใช่ตัวเลขบวก", () => {
    eq(bvc("LATE_LIST_DEP"), "late:refund", "LATE_LIST_DEP");
    const f = bvc("lateAgeDaysOf"); ok(typeof f === "function", "lateAgeDaysOf ไม่ใช่ฟังก์ชัน"); const g = f as AnyFn;
    eq([g("2027-03-04", "2027-03-01"), g("2027-03-01", "2027-03-01"), g("2027-03-01", "2027-02-28"), g("2028-03-01", "2028-02-28"), g("2028-01-02", "2027-12-31"), g("2027-03-01", "2027-03-05")], [3, 0, 1, 2, 2, 0], "อายุ");
    for (const a of [["x", "2027-03-01"], ["2027-03-01", null], ["2027-02-30", "2027-02-01"]] as const) { let r: unknown; try { r = g(...a); } catch (e) { throw new AssertFail(`throw ${fmt(a)}: ${errMsg(e)}`); } ok(!(typeof r === "number" && r > 0), `${fmt(a)} ⇒ ${fmt(r)}`); }
  });
  /** ข้อเท็จจริงของ lateDecisionOf ของ b1 (ชื่อช่องตาม LateFacts) */
  const factsOf = (o: Rec = {}): Rec => ({ clean: true, amountSatang: DEP1, payableSatang: PAYABLE, sellable: true, cancelKind: null, block: null, depStatus: "OPEN", publicLeft: 10, seats: 2, dueNowSatang: DEP1, promoOk: true, ...o });
  const decide = (f: Rec): unknown[] => { const r = asRec(lateDecisionOf()(f)) ?? {}; return [r.outcome ?? null, r.reason ?? null]; };
  const predict = (base: Rec, amount: unknown): unknown[] | null => { const f = bvc("latePredictOf"); ok(typeof f === "function", "latePredictOf ไม่ใช่ฟังก์ชัน"); const r = asRec((f as AnyFn)(base, amount)); return r ? [r.outcome ?? null, r.reason ?? null] : null; };
  await st("P-2", "[pure] latePredictOf(base, ยอด) = lateDecisionOf ของ b1 ทุกคู่ (ใบ §4.4 · 11 ชุดข้อเท็จจริง [LATE_HISTORY · NOT_SELLABLE · cancelKind · STATUS CANCELLED · STATUS FULL · STARTED · CUTOFF · STOP_SELL · ที่ไม่พอ · โค้ดใช้ไม่ได้ · สะอาด] × ยอด [ต่ำกว่า dueNow · เท่า · ระหว่าง · เกิน payable]) · base = ผลของ b1 ที่ยอด dueNow · + dueNow 0 (base ที่ยอด 1) · + dueNow = payable", () => {
    const sets: Rec[] = [{ clean: false }, { sellable: false }, { cancelKind: "EXTERNAL" }, { block: "STATUS", depStatus: "CANCELLED" }, { block: "STATUS", depStatus: "FULL" }, { block: "STARTED" }, { block: "CUTOFF" }, { block: "STOP_SELL" }, { publicLeft: 1 }, { promoOk: false }, {}];
    const bad: string[] = []; let n = 0;
    const run = (o: Rec, dueNow: number, amounts: number[]) => {
      const b = decide(factsOf({ ...o, dueNowSatang: dueNow, amountSatang: Math.max(1, dueNow) }));
      const base = { predicted: { outcome: b[0], reason: b[1] }, dueNowSatang: dueNow, payableSatang: PAYABLE };
      for (const a of amounts) { n++; const act = decide(factsOf({ ...o, dueNowSatang: dueNow, amountSatang: a })); const p = predict(base, a); if (!isDeepStrictEqual(p, act)) bad.push(`${fmt(o)} dueNow ${dueNow} ยอด ${a}: คาด ${fmt(p)} จริง ${fmt(act)}`); }
    };
    for (const o of sets) run(o, DEP1, [100_000, DEP1, 500_000, 900_000]);
    for (const o of [{}, { promoOk: false }, { publicLeft: 1 }, { clean: false }]) run(o, 0, [1, 500_000, 900_000]);
    for (const o of [{}, { promoOk: false }]) run(o, PAYABLE, [500_000, PAYABLE, PAYABLE + 1]);
    ok(n >= 44, `คู่ที่ตรวจ ${n}`); ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("P-3", "[pure] latePredictOf ข้อมูลผิดรูป ⇒ null ไม่ throw: ยอด 0 · −1 · 1.5 · INT4 + 1 · \"210000\" · NaN · null · เหตุใน base นอกชุด · base null · predicted หาย — ตัวควบคุม: base ถูกต้อง ยอด 210,000 ⇒ ไม่ null", () => {
    const base = { predicted: { outcome: "REVIVED", reason: null }, dueNowSatang: DEP1, payableSatang: PAYABLE };
    ok(predict(base, DEP1) !== null, "ตัวควบคุมได้ null"); const bad: string[] = [];
    const tryP = (b: unknown, a: unknown, w: string) => { let r: unknown[] | null = ["x"]; try { r = predict(asRec(b) ?? (b as Rec), a); } catch (e) { bad.push(`${w} throw ${errMsg(e)}`); return; } if (r !== null) bad.push(`${w} ⇒ ${fmt(r)}`); };
    for (const a of [0, -1, 1.5, INT4 + 1, "210000", Number.NaN, null]) tryP(base, a, `ยอด ${String(a)}`);
    tryP({ ...base, predicted: { outcome: "REFUND", reason: "FOO" } }, DEP1, "เหตุนอกชุด"); tryP(null, DEP1, "base null"); tryP({ dueNowSatang: DEP1, payableSatang: PAYABLE }, DEP1, "ไม่มี predicted");
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("P-4", "[pure] bookLateOf (§7.1): null ⇒ null · paid 0 ไม่มีคำขอ ⇒ null · QUOTED ⇒ QUOTED · APPROVED/EXECUTING/FAILED ⇒ APPROVED · DONE ⇒ DONE · มีเงินไม่มีคำขอ ⇒ status null · WITHDRAWN/REJECTED ⇒ status null · held = paid − refunded · received = paid · ค่าไม่ใช่จำนวนเต็ม ≥ 0 ⇒ null · ช่องของผลมีเพียง 4 ช่อง (ไม่มี id/เลขอ้างอิง/เหตุ)", () => {
    const f = BCI.mod?.bookLateOf; ok(typeof f === "function", `trips-book-core ยังไม่มี bookLateOf (${BCI.err.slice(0, 60)})`); const g = f as AnyFn;
    const s = (paid: number, refunded: number, had: boolean, status: string | null, amt = paid - refunded): Rec => ({ paidSatang: paid, refundedSatang: refunded, hadLateRequest: had, refund: status ? { status, amountSatang: amt } : null });
    const v = (x: unknown) => { const r = asRec(x); return r ? [r.receivedSatang, r.refundedSatang, r.heldSatang, r.status] : null; };
    eq([v(g(null)), v(g(s(0, 0, false, null)))], [null, null], "ว่าง");
    eq([v(g(s(DEP1, 0, true, "QUOTED"))), v(g(s(DEP1, 0, true, "APPROVED"))), v(g(s(DEP1, 0, true, "EXECUTING"))), v(g(s(DEP1, 0, true, "FAILED"))), v(g(s(DEP1, DEP1, true, "DONE", DEP1)))],
      [[DEP1, 0, DEP1, "QUOTED"], [DEP1, 0, DEP1, "APPROVED"], [DEP1, 0, DEP1, "APPROVED"], [DEP1, 0, DEP1, "APPROVED"], [DEP1, DEP1, 0, "DONE"]], "สถานะ");
    eq([v(g(s(DEP1, 0, false, null))), v(g(s(DEP1, 0, true, "WITHDRAWN"))), v(g(s(DEP1, 0, true, "REJECTED"))), v(g(s(0, 0, true, null)))], [[DEP1, 0, DEP1, null], [DEP1, 0, DEP1, null], [DEP1, 0, DEP1, null], [0, 0, 0, null]], "ไม่มีคำขอเปิด");
    eq([v(g(s(1.5, 0, true, "QUOTED"))), v(g(s(-1, 0, true, "QUOTED"))), v(g({ paidSatang: "210000", refundedSatang: 0, hadLateRequest: true, refund: null }))], [null, null, null], "ผิดรูป");
    eq(Object.keys(asRec(g(s(DEP1, 0, true, "QUOTED"))) ?? {}).sort(), ["heldSatang", "receivedSatang", "refundedSatang", "status"], "ช่อง");
  });
  groupLine("P");

  // ═══════════════ VM ตัวโหลดจอ ═══════════════
  console.log("\n── VM: ตัวโหลด (booking-screens) ──");
  const NV = addMs(TL, 60 * MIN); // เวลาดูลิ้นชักหลังฟิกซ์เจอร์ทั้งหมด (< RNOW)
  await st("VM-1", "[vm] แถว RQ (EXPIRED · คำขอ LATE QUOTED): row.refund.late true · row.late = { heldSatang 210,000 · requestStatus QUOTED · ageDays = วันเต็มตามเวลาร้านจาก createdAt ของคำขอ } · badge { LATE_REFUND · alert } · attention ยังมี REFUND_OPEN · ตัวควบคุม: แถว cX (DEPARTURE_CANCEL) refund.late false · row.late null · ป้ายไม่ใช่ LATE_REFUND", async () => {
    const vm = await detail("oa", B("RQ"), NV); const row = asRec(vm.row) ?? {}; const rq = await curLate(B("RQ").id);
    eq([asRec(row.refund)?.late, asRec(row.refund)?.requestId, asRec(row.late), asRec(row.badge), (row.attention as unknown[] | undefined)?.includes("REFUND_OPEN")],
      [true, rq?.id, { heldSatang: DEP1, requestStatus: "QUOTED", ageDays: daysBetweenYmd(ymdBkk(NV), ymdBkk(rq?.createdAt as Date)) }, { kind: "LATE_REFUND", shape: "alert" }, true], "RQ");
    const cx = asRec((await detail("oa", B("cX"), NV)).row) ?? {}; eq([asRec(cx.refund)?.late, cx.late ?? null, asRec(cx.badge)?.kind === "LATE_REFUND"], [false, null, false], "cX");
  });
  await st("VM-2", "[vm] ลิ้นชัก RQ (เจ้าของ): lateMoney = { received 210,000 · refunded 0 · held 210,000 · request { requestId · QUOTED · 210,000 · reason SOLD_OUT · createdLocal ขึ้นต้นวันที่ร้าน · ageDays } · replacedApproved null · canApprove true · canExecute false } · refunds[].path LATE_PAYMENT · events[].late ตรงกับคีย์ rcv:late: · actions.late true · late READY predicted REFUND LATE_HISTORY · openRequest { QUOTED · 210,000 · late true } ไม่มี id", async () => {
    const b = B("RQ"); const vm = await detail("oa", b, NV); const rq = await curLate(b.id); const lm = asRec(vm.lateMoney) ?? {}; const r = asRec(lm.request) ?? {};
    eq([lm.receivedSatang, lm.refundedSatang, lm.heldSatang, lm.replacedApproved ?? null, lm.canApprove, lm.canExecute], [DEP1, 0, DEP1, null, can("oa", "trips.refund.approve"), false], "lateMoney");
    eq([r.requestId, r.status, r.amountSatang, r.reason, String(r.createdLocal ?? "").startsWith(ymdBkk(rq?.createdAt as Date)), r.ageDays], [rq?.id, "QUOTED", DEP1, "SOLD_OUT", true, daysBetweenYmd(ymdBkk(NV), ymdBkk(rq?.createdAt as Date))], "request");
    const paths = new Map(asArr(vm.refunds).map((x) => [x.requestId, x.path])); for (const x of await reqs(b.id)) eq(paths.get(x.id) ?? "∅", asRec(x.computed)?.path ?? null, `refunds ${String(x.id).slice(-6)}`);
    const lateOf = new Map(asArr(vm.events).map((e) => [e.id, e.late])); for (const e of await evs(b.id)) eq(lateOf.get(e.id), String(e.idempotencyKey).startsWith("rcv:late:"), `events ${String(e.id).slice(-6)}`);
    const late = asRec(vm.late) ?? {}; const orq = asRec(late.openRequest) ?? {};
    eq([asRec(vm.actions)?.late, late.state, asRec(late.predicted), orq.status, orq.amountSatang, orq.late, "id" in orq], [true, "READY", { outcome: "REFUND", reason: "LATE_HISTORY" }, "QUOTED", DEP1, true, false], "late");
  });
  await st("VM-3", "[vm] ลิ้นชัก RV (EXPIRED · ยังไม่มีเงิน · รอบว่าง): late = { READY · version = การจอง · dueNow 210,000 · graceHours 0 · payable 820,000 · seats 2 · seatsLeftNow 10 · predicted REVIVED null · sibling null · openRequest null } · actions.late true · lateBlocked null · lateMoney null · actions.pay false (ของเดิม) · GR (X11 24) graceHours 24", async () => {
    const b = B("RV"); const vm = await detail("oa", b, NV); const l = asRec(vm.late) ?? {};
    eq([l.state, l.version, l.dueNowSatang, l.graceHours, l.payableSatang, l.seats, l.seatsLeftNow, asRec(l.predicted), l.sibling ?? null, l.openRequest ?? null], ["READY", num((await bk(b.id)).version), DEP1, 0, PAYABLE, 2, 10, { outcome: "REVIVED", reason: null }, null, null], "late");
    eq([asRec(vm.actions)?.late, vm.lateBlocked ?? null, vm.lateMoney ?? null, asRec(vm.actions)?.pay], [true, null, null, false], "ปุ่ม");
    eq(asRec((await detail("oa", B("GR"), NV)).late)?.graceHours, 24, "GR");
  });
  await st("VM-4", "[vm] พี่น้อง + รอบเต็ม: SIB ⇒ late.sibling = { code ของการจองใหม่ } · predicted REFUND SOLD_OUT · seatsLeftNow 0 · SIB2 (ยังมีที่) ⇒ sibling มี · predicted REVIVED", async () => {
    const a = asRec((await detail("oa", B("SIB"), NV)).late) ?? {}; eq([asRec(a.sibling), asRec(a.predicted), a.seatsLeftNow], [{ code: B("sib_SIB").code }, { outcome: "REFUND", reason: "SOLD_OUT" }, 0], "SIB");
    const c = asRec((await detail("oa", B("SIB2"), NV)).late) ?? {}; eq([asRec(c.sibling), asRec(c.predicted)?.outcome], [{ code: B("sib_SIB2").code }, "REVIVED"], "SIB2");
  });
  await st("VM-5", "[vm] NY (HOLD ที่ hold หมดแล้ว ตัวกวาดยังไม่มา · ดู ณ RNOW − 1 ชม.) ⇒ late.state NOT_EXPIRED_YET · ตัวเลข 0 · actions.late true · ตัวควบคุม: ณ RNOW − 1:55 (hold ยังไม่หมด) ⇒ late null · actions.late false", async () => {
    const b = B("NY"); const l = asRec((await detail("oa", b, addMs(RNOW, -HOUR))).late) ?? {}; const a = await detail("oa", b, addMs(RNOW, -HOUR));
    eq([l.state, l.dueNowSatang, l.payableSatang, l.seatsLeftNow, asRec(a.actions)?.late], ["NOT_EXPIRED_YET", 0, 0, 0, true], "หมดแต่ยังไม่กวาด");
    const c = await detail("oa", b, addMs(RNOW, -115 * MIN)); eq([c.late ?? null, asRec(c.actions)?.late], [null, false], "ยังไม่หมด");
  });
  await st("VM-6", "[vm] สิทธิ์ (§11): late ≠ null ⇔ booking.view ∧ payment.record ∧ booking.create (rbac จริง) — เจ้าของ · ผู้จัดการ · use · lvl · view · pay · ผู้ไม่มีสิทธิ์ไม่เรียก quote (ไม่มีคิวรี SELECT \"purpose\" FROM \"TripHold\" · ตัวควบคุม: เจ้าของมี) · lateMoney เห็นทุกระดับที่ดูการจองได้ · canApprove/canExecute ตาม refund.approve/execute", async () => {
    const b = B("RA"); const bad: string[] = [];
    for (const tag of ["oa", "mg", "use", "lvl", "view", "pay", "appr"]) {
      const m = await measure(() => detail(tag, b, NV)); const vm = asRec(m.r) ?? {}; const quoted = m.sql.some((s) => /SELECT\s+"purpose"\s+FROM\s+"TripHold"/.test(s)); const want = canLate(tag);
      if ((vm.late !== null && vm.late !== undefined) !== want || asRec(vm.actions)?.late !== want) bad.push(`${tag}: late ${fmt(vm.late !== null)} ต้อง ${want}`);
      if (quoted !== want) bad.push(`${tag}: เรียก quote ${quoted} ต้อง ${want}`);
      const lm = asRec(vm.lateMoney); if (!lm) bad.push(`${tag}: ไม่เห็น lateMoney`); else if (lm.canApprove !== false || lm.canExecute !== can(tag, "trips.refund.execute")) bad.push(`${tag}: canApprove/Execute ${fmt([lm.canApprove, lm.canExecute])}`);
    }
    ok(canLate("oa") && !canLate("lvl") && !canLate("pay"), "ตัวควบคุม rbac (เจ้าของได้ · lvl/pay ไม่ได้)"); ok(bad.length === 0, bad.join(" · "));
  });
  await st("VM-7", "[vm] ลบข้อมูลผู้จองแล้ว (PG1 แถวตรง piiPurgedAt) ⇒ late null · lateBlocked \"BOOKER_PURGED\" · actions.late false · ตัวควบคุม RV lateBlocked null", async () => {
    const vm = await detail("oa", B("PG1"), NV); eq([vm.late ?? null, vm.lateBlocked, asRec(vm.actions)?.late], [null, "BOOKER_PURGED", false], "PG1");
  });
  await st("VM-8", "[vm] ผลพลาดอื่นของ quote ⇒ late null ไม่มีข้อความ (lateBlocked null): เอเจนซี่ (AG) · USD · PENDING หมดเวลา (hold SHOP_CONFIRM ⇒ NOT_LATE_PAYMENT_CASE) · การจองปกติ CONFIRMED (ไม่เรียก) · การจองฟื้นแล้ว LV (PART_PAID ⇒ late null · lateMoney null · actions.pay true · events มี late true สองใบ · row.late null)", async () => {
    const bad: string[] = [];
    for (const k of ["AG", "USD", "PEN", "NORM2"]) { const vm = await detail("oa", B(k), NV); if ((vm.late ?? null) !== null || (vm.lateBlocked ?? null) !== null || asRec(vm.actions)?.late !== false) bad.push(`${k}: ${fmt([vm.late, vm.lateBlocked, asRec(vm.actions)?.late])}`); }
    const lv = await detail("oa", B("LV"), NV);
    eq([lv.late ?? null, lv.lateMoney ?? null, asRec(lv.actions)?.pay, asArr(lv.events).filter((e) => e.late === true).length, asRec(lv.row)?.late ?? null, asRec(asRec(lv.row)?.badge)?.kind === "LATE_REFUND"], [null, null, true, 2, null, false], "LV ฟื้นแล้ว");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("VM-9", "[vm] R4-7: RR (อนุมัติแล้ว → โอนเพิ่ม) ⇒ lateMoney.request QUOTED 260,000 เหตุ LATE_HISTORY · replacedApproved = { 210,000 · approvedLocal = \"YYYY-MM-DD HH:MM\" ของ computed.approvedAt ตามเวลาร้าน } · RR2 (คำขอใหม่อนุมัติแล้ว) ยังมี replacedApproved · request APPROVED · canExecute (appr) · ตัวควบคุม: RQQ (คำขอเดิมไม่เคยอนุมัติ) replacedApproved null · RD (DONE) replacedApproved null + request DONE", async () => {
    const old = (await lateReqs(B("RR").id)).find((r) => r.status === "WITHDRAWN"); const at = String(asRec(old?.computed)?.approvedAt ?? "");
    const a = asRec((await detail("oa", B("RR"), NV)).lateMoney) ?? {};
    eq([asRec(a.request)?.status, asRec(a.request)?.amountSatang, asRec(a.request)?.reason, asRec(a.replacedApproved)], ["QUOTED", DEP1 + 50_000, "LATE_HISTORY", { amountSatang: DEP1, approvedLocal: `${ymdBkk(at)} ${hmBkk(at)}` }], "RR");
    const c = asRec((await detail("appr", B("RR2"), NV)).lateMoney) ?? {}; eq([asRec(c.request)?.status, asRec(c.replacedApproved)?.amountSatang, c.canExecute, c.canApprove], ["APPROVED", DEP1, true, false], "RR2");
    eq((asRec((await detail("oa", B("RQQ"), NV)).lateMoney) ?? {}).replacedApproved ?? null, null, "RQQ");
    const d = asRec((await detail("oa", B("RD"), NV)).lateMoney) ?? {}; eq([d.replacedApproved ?? null, asRec(d.request)?.status, d.heldSatang, d.refundedSatang], [null, "DONE", 0, DEP1], "RD");
  });
  await st("VM-10", "[vm] R3-7: PU2 (โค้ดส่วนลดปิดหลังหมดเวลา) ⇒ lateMoney.request.reason PROMO_UNAVAILABLE · D_PU ก่อนรับ ⇒ late.predicted REFUND PROMO_UNAVAILABLE · เหตุนอก LATE_REASONS (แถวตรงบนคำขอของ PU2 · คืนใน finally) ⇒ request.reason null · PNR (มีเงิน ไม่มีคำขอ) ⇒ lateMoney.request null held 210,000", async () => {
    eq(asRec(asRec((await detail("oa", B("PU2"), NV)).lateMoney)?.request)?.reason, "PROMO_UNAVAILABLE", "PU2");
    eq(asRec(asRec((await detail("oa", B("D_PU"), NV)).late)?.predicted), { outcome: "REFUND", reason: "PROMO_UNAVAILABLE" }, "D_PU");
    const p = B("PNR"); const lm0 = asRec((await detail("oa", p, NV)).lateMoney) ?? {}; eq([lm0.request ?? null, lm0.heldSatang], [null, DEP1], "PNR");
    // ORACLE รอบ 2: แถวตรงบนคำขอจริงของ PU2 (เดิมแทรกสำเนาคำขอให้ PNR — listTripRefunds ไม่คืนสำเนา) · คืน computed เดิมใน finally
    const cur = await curLate(B("PU2").id); ok(cur, "PU2 ไม่มีคำขอ"); const c0 = JSON.stringify(cur?.computed ?? {});
    await pool.query(`UPDATE "TripRefundRequest" SET computed = jsonb_set(computed, '{late,reason}', '"WHATEVER"'::jsonb) WHERE id = $1`, [cur?.id]);
    try { const r = asRec(asRec((await detail("oa", B("PU2"), NV)).lateMoney)?.request); ok(r, "PU2 ไม่มี request หลังแก้แถว"); eq(r?.reason, null, "เหตุนอกชุด"); }
    finally { await pool.query(`UPDATE "TripRefundRequest" SET computed = $2::jsonb WHERE id = $1`, [cur?.id, c0]); }
  });
  await st("VM-11", "[vm] รายการอายุ (§3.3): dep=late:refund ⇒ แถว = การจองของหน่วยที่มีคำขอ LATE สถานะ QUOTED/APPROVED/EXECUTING/FAILED (คิดจากฐาน) · เรียง min(createdAt ของคำขอเปิดป้าย LATE) แล้ว code · ไม่มี cX (DEPARTURE_CANCEL) · ไม่มี RD (DONE) · chips.late = จำนวนนั้น (ไม่ขึ้นกับตัวกรองอื่น: when=today เท่ากัน) · query.dep คง \"late:refund\" · dep=late:foo ⇒ INVALID_INPUT · ล้างหน้าต่างวัน: ณ RNOW + 90 วัน RQ ยังอยู่ (ตัวควบคุม: when=upcoming ไม่มี RQ)", async () => {
    needFix(); const LD = "late:refund";
    const exp0 = await q<{ id: string; code: string; at: Date }>(`SELECT b.id, b.code, min(r."createdAt") AS at FROM "TripBooking" b JOIN "TripRefundRequest" r ON r."bookingId" = b.id
      WHERE b."tenantId" = $1 AND b."unitId" = $2 AND r.status = ANY($3::text[]) AND r.computed->>'path' = 'LATE_PAYMENT' GROUP BY b.id, b.code ORDER BY min(r."createdAt") ASC, b.code ASC`, [tA, uA, ["QUOTED", "APPROVED", "EXECUTING", "FAILED"]]);
    const vm = await listVM("oa", { dep: LD }, NV); const got = asArr(vm.rows).map((r) => r.bookingId);
    eq(got, exp0.map((r) => r.id), "แถว/ลำดับ"); ok(!got.includes(B("cX").id) && !got.includes(B("RD").id) && got.includes(B("RQ").id) && got.indexOf(B("LO").id) < got.indexOf(B("RQ").id), "cX/RD/RQ/LO");
    eq([asRec(vm.chips)?.late, asRec((await listVM("oa", { when: "today" }, NV)).chips)?.late, asRec(vm.query)?.dep], [exp0.length, exp0.length, LD], "ชิป");
    const bad = await call("loadBookingListVM", tc("oa"), { unitId: uA, dep: "late:foo" }, { now: NV }); codeR(bad, "INVALID_INPUT", "late:foo");
    const far = addMs(RNOW, 90 * DAY); ok(asArr((await listVM("oa", { dep: LD }, far)).rows).some((r) => r.bookingId === B("RQ").id), "late:refund ณ +90 วันไม่มี RQ");
    ok(!asArr((await listVM("oa", { when: "upcoming" }, far)).rows).some((r) => r.bookingId === B("RQ").id), "ตัวควบคุม: upcoming ณ +90 วันยังมี RQ");
  });
  await st("VM-12", "[vm] อายุในรายการ: ณ createdAt ของคำขอ RQ + 3 วัน ⇒ row.late.ageDays 3 · ณ createdAt เดียวกัน ⇒ 0 · RD (DONE · คืนครบ) ⇒ row.late null · ป้ายไม่ใช่ LATE_REFUND (ป้ายเดิม EXPIRED)", async () => {
    const at = (await curLate(B("RQ").id))?.createdAt as Date; const rowOf = async (now: Date, k: string) => asRec(asArr((await listVM("oa", { when: "all" }, now)).rows).find((r) => r.bookingId === B(k).id)) ?? {};
    eq([asRec((await rowOf(addMs(at, 3 * DAY), "RQ")).late)?.ageDays, asRec((await rowOf(at, "RQ")).late)?.ageDays], [3, 0], "อายุ");
    const rd = await rowOf(NV, "RD"); eq([rd.late ?? null, asRec(rd.badge)?.kind === "LATE_REFUND"], [null, false], "RD");
  });
  // ── P10 คาดหวังจากแถวเงินของวัน (ไม่เดา) ──
  const DAY_TL = ymdBkk(TL);
  const lateGroupsOf = async (day: string) => {
    const from = BKK(day, "00:00"), to = addMs(from, DAY);
    const rows = await q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "tenantId" = $1 AND "unitId" = $2 AND kind = 'RECEIVED' AND "idempotencyKey" LIKE 'rcv:late:%' AND "createdAt" >= $3 AND "createdAt" < $4 ORDER BY "createdAt", id`, [tA, uA, from, to]);
    const g = new Map<string, Rec[]>(); for (const r of rows) { const k = String(r.idempotencyKey).split(":")[2] ?? ""; g.set(k, [...(g.get(k) ?? []), r]); }
    const audits = await q<Rec>(`SELECT "actorId", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.late_payment'`, [tA]);
    const names = new Map(Object.values(U).map((u) => [u.userId, u.name.trim() || null])); // ORACLE รอบ 3 · L7: ไม่มีชื่อ ⇒ null (ไม่ใช่ส่วนหน้าอีเมล)
    return [...g.entries()].map(([k, rs]) => {
      const first = rs[0] ?? {}; const au = audits.find((a) => String(asRec(a.after)?.receiptIds ?? "").split(",").includes(String(first.id)));
      return { k, bookingId: String(first.bookingId), amountSatang: rs.reduce((s, r) => s + num(r.amountSatang), 0), tender: String(first.tender), reference: first.reference ?? null, outcome: rs.some((r) => r.dueId !== null) ? "REVIVED" : "REFUND",
        reason: rs.some((r) => r.dueId !== null) ? null : (asRec(au?.after)?.reason ?? null), actorName: au ? (names.get(String(au.actorId)) ?? null) : null, at: first.createdAt as Date, n: rs.length, hasAudit: !!au /* ORACLE-EDIT T1.9b รอบ 3 */ };
    });
  };
  // ═══ ORACLE-EDIT T1.9b รอบ 3 (ผู้เขียนข้อสอบ T1.9 · มติรอบ 11 — ฟิกซ์เจอร์ขึ้นกับนาฬิกา ไม่ใช่ข้อบกพร่องของสินค้า) ═══
  //   ใบรับถูกบันทึกที่นาฬิกาฉีด (TL ± นาที) แต่แถว audit trips.booking.late_payment ได้ createdAt = เวลาจริงของฐาน ⇒ รันช่วง 00:00–03:00 เวลาไทย
  //   audit ตกนอกหน้าต่างของตัวโหลด (createdAt < ต้นวันถัดจาก DAY_TL + 1 นาที · booking-screens.ts loadCashDayVM) ⇒ reason/actorName เป็น null
  //   ของจริง audit อยู่ในธุรกรรมเดียวกับใบรับ ⇒ เวลาเดียวกัน: ข้อสอบเลื่อน createdAt ของแถว audit ที่ข้อสอบสร้างเอง (ร้านชั่วคราว tA เท่านั้น) ให้ = เวลาใบรับแรกใน receiptIds
  //   (ทำซ้ำได้ · ไม่เปลี่ยนจำนวนแถว · ไม่แตะโค้ดสินค้า) — เรียกก่อนอ่านเงินสดรายวันใน VM-13 และ UI-12 (รวมแถวที่ข้อก่อนหน้าสร้างเพิ่ม)
  const alignLateAudits = async (): Promise<number> => (await pool.query(
    `UPDATE "AuditLog" a SET "createdAt" = r.at FROM (SELECT a2.id, min(e."createdAt") AS at FROM "AuditLog" a2 JOIN "TripMoneyEvent" e ON e."tenantId" = a2."tenantId" AND e.id = ANY(string_to_array(a2.after->>'receiptIds', ','))
       WHERE a2."tenantId" = $1 AND a2.action = 'trips.booking.late_payment' GROUP BY a2.id) r WHERE a.id = r.id AND a."createdAt" IS DISTINCT FROM r.at`, [tA])).rowCount ?? 0;
  /** ผลต่างระหว่างที่คาด (exp จากฐาน) กับรายการของตัวโหลด — รวมกติกาว่าทุกการกดต้องมี audit · REFUND ต้องมีเหตุ · ผู้กดต้องมีชื่อ (ยกเว้น NN ผู้ไม่มีชื่อ · L7) */
  const vm13Bad = (exp1: Awaited<ReturnType<typeof lateGroupsOf>>, items: Rec[]): string[] => {
    const bad: string[] = []; const codes = new Map(Object.values(BK).map((b) => [b.id, b.code]));
    for (const x of exp1) {
      if (!x.hasAudit) bad.push(`${codes.get(x.bookingId)}: ไม่มีแถว audit trips.booking.late_payment ของใบรับ`);
      if (x.outcome === "REFUND" && !x.reason) bad.push(`${codes.get(x.bookingId)}: REFUND แต่ audit ไม่มีเหตุ`);
      if (!x.actorName && x.bookingId !== BK.NN?.id) bad.push(`${codes.get(x.bookingId)}: ไม่มีผู้กด (actorName null)`);
      const it = items.find((i) => i.bookingId === x.bookingId && i.amountSatang === x.amountSatang && i.reference === x.reference); if (!it) { bad.push(`ไม่มีรายการของ ${codes.get(x.bookingId)} ${x.amountSatang}`); continue; }
      const want = [codes.get(x.bookingId), x.tender, x.outcome, x.reason];
      if (!isDeepStrictEqual([it.code, it.tender, it.outcome, it.reason ?? null], want)) bad.push(`${it.code}: ${fmt([it.code, it.tender, it.outcome, it.reason])} ต้อง ${fmt(want)}`);
      if ((it.actorName ?? null) !== x.actorName) bad.push(`${it.code}: actorName ${fmt(it.actorName)} ต้อง ${fmt(x.actorName)}`); // ORACLE รอบ 3: Q-B1 รับแล้ว (มีชื่อ) ⇒ ตรงตัว
      if (!String(it.atLocal ?? "").includes(hmBkk(x.at))) bad.push(`${it.code}: atLocal ${fmt(it.atLocal)}`);
    }
    if (items.some((i) => i.bookingId === BK.PRV?.id || i.bookingId === BK.NORM?.id)) bad.push("มี PRV/NORM");
    return bad;
  };
  await st("VM-13", "[vm] เงินสดรายวัน P10 (§3.4) วันของ TL: late.items = หนึ่งรายการต่อการกด (กลุ่มคีย์ rcv:late:<sha>) คิดจากฐาน · LV ฟื้นสองใบรับ = หนึ่งรายการ 300,000 REVIVED · ช่องต่อรายการ bookingId code amount(Σ) tender reference outcome reason(audit) · actorName = ชื่อผู้กดตรงตัว (ผู้ไม่มีชื่อ ⇒ null · L7) · atLocal มีเวลา HH:MM ของใบรับแรก · key ไม่ซ้ำ · count/sumSatang ตรง · truncated false · ไม่มีใบรับของเมื่อวาน (PRV) · ไม่มีเงินสดปกติ (NORM)", async () => {
    needFix(); console.log(`  ℹ VM-13 นาฬิกาจริง ${new Date().toISOString()} (ไทย ${hmBkk(new Date())}) · DAY_TL ${DAY_TL} · เลื่อน createdAt ของ audit ${await alignLateAudits()} แถว`); // ORACLE-EDIT T1.9b รอบ 3
    const exp1 = await lateGroupsOf(DAY_TL); const vm = await cashVM("oa", DAY_TL, NV); const l = asRec(vm.late) ?? {}; const items = asArr(l.items);
    ok(exp1.length >= 5, `ฟิกซ์เจอร์ของวันน้อยไป (${exp1.length})`);
    const lv = exp1.find((x) => x.bookingId === B("LV").id); eq([lv?.n, lv?.amountSatang, lv?.outcome], [2, 300_000, "REVIVED"], "LV ในฐาน");
    eq([items.length, l.count, l.sumSatang, l.truncated], [exp1.length, exp1.length, exp1.reduce((s, x) => s + x.amountSatang, 0), false], "จำนวน/รวม");
    eq(new Set(items.map((i) => i.key)).size, items.length, "key ไม่ซ้ำ");
    const bad = vm13Bad(exp1, items);
    // ORACLE-EDIT T1.9b รอบ 3 — ตัวควบคุม (ฐานจริง · คืนค่าทุกครั้ง): (ก) audit ของ RQ หายจากหน้าต่าง (createdAt + 2 วัน = อาการเดิมตอนตีหนึ่ง) ⇒ ตัวโหลดได้ reason/actorName null ⇒ แดง
    //   (ข) audit ของ RQ ไม่มีผู้กด (actorId NULL) ⇒ แดง · (ค) audit ของ RQ หายจริง (เปลี่ยน action ชั่วคราว) ⇒ แดง · หลังคืนค่า ⇒ ไม่มีผลต่าง
    const rqA = (await q<{ id: string; a: string | null }>(`SELECT a.id, a."actorId" AS a FROM "AuditLog" a WHERE a."tenantId" = $1 AND a.action = 'trips.booking.late_payment' AND a."targetId" = $2`, [tA, B("RQ").id]))[0];
    ok(rqA?.a, "ตัวควบคุม: ไม่มี audit ของ RQ ที่มีผู้กด");
    const ctlBad = async (mut: string, undo: string): Promise<string[]> => {
      await q(mut, [rqA!.id]);
      try { return vm13Bad(await lateGroupsOf(DAY_TL), asArr(asRec((await cashVM("oa", DAY_TL, NV)).late)?.items)).filter((x) => x.startsWith(String(B("RQ").code))); } finally { await q(undo, [rqA!.id, rqA!.a]); await alignLateAudits(); }
    };
    const cA = await ctlBad(`UPDATE "AuditLog" SET "createdAt" = "createdAt" + interval '2 days' WHERE id = $1`, `UPDATE "AuditLog" SET "actorId" = $2 WHERE id = $1`);
    const cB = await ctlBad(`UPDATE "AuditLog" SET "actorId" = NULL WHERE id = $1`, `UPDATE "AuditLog" SET "actorId" = $2 WHERE id = $1`);
    const cC = await ctlBad(`UPDATE "AuditLog" SET action = 'qc.hidden.late_payment' WHERE id = $1`, `UPDATE "AuditLog" SET action = 'trips.booking.late_payment', "actorId" = $2 WHERE id = $1`);
    const back = vm13Bad(await lateGroupsOf(DAY_TL), asArr(asRec((await cashVM("oa", DAY_TL, NV)).late)?.items)).filter((x) => x.startsWith(String(B("RQ").code)));
    console.log(`  ℹ VM-13 ตัวควบคุม: หน้าต่าง ${cA.length} · ไม่มีผู้กด ${cB.length} · audit หาย ${cC.length} · หลังคืน ${back.length} (${fmt(cA[0] ?? "")})`);
    ok(cA.length > 0 && cB.length > 0 && cC.length > 0 && back.length === 0, `ตัวควบคุม: ${fmt({ cA, cB, cC, back })}`);
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("VM-14", "[vm] กระทบยอด P10: Σ late.sumSatang ≤ receivedSatang ของวัน · ต่อวิธีจ่าย Σ รายการ late ≤ byTender[วิธี].receivedSatang (เป็นรายการย่อย ไม่ใช่ยอดเพิ่ม) · NORM เงินสด 100,000 อยู่ใน byTender.CASH · วันเมื่อวาน (PRV) มีรายการ late 1 รายการ 100,000 · วันที่ไม่มีอะไร (2020-01-01) ⇒ late.items ว่าง count 0 · ผู้ระดับใช้งานล้วน (lvl) ⇒ FORBIDDEN (ด่านเดิม)", async () => {
    const vm = await cashVM("oa", DAY_TL, NV); const l = asRec(vm.late) ?? {}; const items = asArr(l.items); const bt = asRec(vm.byTender) ?? {};
    ok(num(l.sumSatang) <= num(vm.receivedSatang), `late ${l.sumSatang} > received ${vm.receivedSatang}`);
    for (const t of ["TRANSFER", "PROMPTPAY"]) { const s = items.filter((i) => i.tender === t).reduce((x, i) => x + num(i.amountSatang), 0); ok(s <= num(asRec(bt[t])?.receivedSatang), `${t}: late ${s} > ${fmt(bt[t])}`); }
    ok(num(asRec(bt.CASH)?.receivedSatang) >= 100_000, `CASH ${fmt(bt.CASH)}`);
    const prv = asRec((await cashVM("oa", ymdBkk(addMs(TL, -DAY)), NV)).late) ?? {}; eq([asArr(prv.items).filter((i) => i.bookingId === B("PRV").id).map((i) => i.amountSatang)], [[100_000]], "เมื่อวาน");
    const empty = asRec((await cashVM("oa", "2020-01-01", NV)).late) ?? {}; eq([asArr(empty.items).length, empty.count, empty.sumSatang], [0, 0, 0], "วันว่าง");
    codeR(await call("loadCashDayVM", tc("lvl"), { unitId: uA, businessDate: DAY_TL }, { now: NV }), "FORBIDDEN", "lvl");
  });
  await st("VM-15", "[vm] ตัวโหลดอ่านอย่างเดียว: ลิ้นชัก (RQ · RV · SIB) + รายการ late:refund + เงินสดรายวัน ⇒ จำนวนแถว AuditLog/OutboxEvent/TripMoneyEvent/TripRefundRequest/TripHold ของร้านไม่เปลี่ยน", async () => {
    const w0 = await tenantWrites();
    for (const k of ["RQ", "RV", "SIB"]) await detail("oa", B(k), NV); await listVM("oa", { dep: "late:refund" }, NV); await cashVM("oa", DAY_TL, NV);
    eq(await tenantWrites(), w0, "จำนวนแถว");
  });
  await st("VM-16", "[vm+service] หน้าลูกค้า vm.expired.late (§7.1 · openBookReservation จริง): RQ { 210,000 · 0 · 210,000 · QUOTED } · RA APPROVED · RD { 210,000 · 210,000 · 0 · DONE } · PNR status null · E0 (ไม่มีเงิน/คำขอ) late null · LV ฟื้นแล้ว state ≠ EXPIRED · expired null · JSON ของ vm ไม่มีเลขอ้างอิง/id คำขอ/id ใบรับ/รหัสเหตุ", async () => {
    const late = async (k: string) => { const r = await openRes(B(k)); ok(r.ok === true, `${k}: ${fmt(r)}`); return asRec(asRec(r.vm)?.expired)?.late ?? null; };
    eq([await late("RQ"), await late("RA"), await late("RD"), await late("PNR"), await late("E0")], [
      { receivedSatang: DEP1, refundedSatang: 0, heldSatang: DEP1, status: "QUOTED" }, { receivedSatang: DEP1, refundedSatang: 0, heldSatang: DEP1, status: "APPROVED" },
      { receivedSatang: DEP1, refundedSatang: DEP1, heldSatang: 0, status: "DONE" }, { receivedSatang: DEP1, refundedSatang: 0, heldSatang: DEP1, status: null }, null], "late");
    const lv = asRec((await openRes(B("LV"))).vm) ?? {}; eq([lv.state === "EXPIRED", lv.expired ?? null], [false, null], "LV");
    const r = asRec((await openRes(B("RQ"))).vm) ?? {}; // ORACLE รอบ 3 · K4/L7: ก้อนจัดการไม่ถูกเรนเดอร์ — ตรวจที่ผลที่เรนเดอร์ (CU-1) ไม่ใช่ช่อง manage.refund
    const s = JSON.stringify(r); const rq = await curLate(B("RQ").id); const rc = (await lateRcv(B("RQ").id))[0];
    for (const [w, x] of [["เลขอ้างอิง", REF.RQ], ["id คำขอ", rq?.id], ["id ใบรับ", rc?.id], ["เหตุ", "SOLD_OUT"]] as const) ok(x && !s.includes(String(x)), `vm มี${w} ${String(x)}`);
  });
  groupLine("VM");

  // ═══════════════ PV ผลคาด = ผลจริง ═══════════════
  console.log("\n── PV: latePredictOf(vm.late, ยอด) = ผลการรับเงินจริงของ b1 ──");
  await st("PV-1", "[vm+service] ทุกแถวของตารางตัดสินบนฟิกซ์เจอร์จริง: ลิ้นชัก (ณ เวลาเดียวกับการรับ) ⇒ latePredictOf(vm.late, ยอด) แล้ว acceptLatePayment จริง ⇒ outcome/reason ตรงกันและตรงค่าที่คิดมือ — D_RV 210,000 REVIVED · D_SO SOLD_OUT · D_SH 100,000 SHORT · D_OV 900,000 OVERPAID · D_LH (รับ 100,000 แล้ว) 210,000 LATE_HISTORY · D_PU PROMO_UNAVAILABLE · D_ST STARTED · D_CU CUTOFF · D_DC DEPARTURE_CLOSED · D_NS NOT_SELLABLE", async () => {
    const rows: [string, number, unknown[]][] = [["D_RV", DEP1, ["REVIVED", null]], ["D_SO", DEP1, ["REFUND", "SOLD_OUT"]], ["D_SH", 100_000, ["REFUND", "SHORT"]], ["D_OV", 900_000, ["REFUND", "OVERPAID"]], ["D_LH", DEP1, ["REFUND", "LATE_HISTORY"]],
      ["D_PU", DEP1, ["REFUND", "PROMO_UNAVAILABLE"]], ["D_ST", DEP1, ["REFUND", "STARTED"]], ["D_CU", DEP1, ["REFUND", "CUTOFF"]], ["D_DC", DEP1, ["REFUND", "DEPARTURE_CLOSED"]], ["D_NS", DEP1, ["REFUND", "NOT_SELLABLE"]]];
    const bad: string[] = []; let i = 0;
    for (const [k, amt, want] of rows) {
      const b = B(k); const at = addMs(TL, (40 + 2 * i++) * MIN);
      if (k === "D_LH") await lateOk(b, 100_000, { now: addMs(at, -MIN) });
      const vm = await detail("oa", b, at); const p = predict(asRec(vm.late) ?? {}, amt); const r = await lateSvc(b, amt, { now: at }); const act = r.ok === true ? [asRec(r.value)?.outcome, asRec(r.value)?.reason ?? null] : [`ผิดพลาด ${String(r.code)}`];
      if (!isDeepStrictEqual(p, act) || !isDeepStrictEqual(act, want)) bad.push(`${k}: คาด ${fmt(p)} จริง ${fmt(act)} คิดมือ ${fmt(want)}`);
    }
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  groupLine("PV");

  // ═══════════════ AC action + FormData จริง ═══════════════
  console.log("\n── AC: action/FormData จริง (นาฬิกาจริง · กรณีที่ผลไม่ขึ้นกับวันนี้) ──");
  const dialogFields = (html: string): Record<string, string> => { const i = inputsOf(html); return { bookingId: i.bookingId ?? "", expectedVersion: i.expectedVersion ?? "", idempotencyKey: i.idempotencyKey ?? "" }; };
  await st("AC-1", "[render+action] กล่องรับเงิน AV (รอบว่าง): ช่องซ่อนของกล่องที่เรนเดอร์ (bookingId · expectedVersion = vm.late.version · idempotencyKey ^late_[0-9a-f]{24}$ · ไม่มี slipId) + ยอด 210,000 + PROMPTPAY + เลขอ้างอิง ⇒ acceptLatePaymentAction (ผู้ use) ⇒ REVIVED · การจอง PART_PAID · ใบรับ rcv:late: วิธี PROMPTPAY เลขอ้างอิงตามฟอร์ม (trim) · audit ผู้กด = use", async () => {
    const b = B("AV"); const { html, vm } = await dialogAt("use", b, new Date()); const f = dialogFields(html); const ref = `KBANK AC1 ${hex(3)}`;
    eq([f.bookingId, f.expectedVersion, /^late_[0-9a-f]{24}$/.test(f.idempotencyKey), "slipId" in inputsOf(html)], [b.id, String(asRec(vm.late)?.version), true, false], "ช่องซ่อน");
    const r = await lateAction("use", b, { ...f, amountSatang: String(DEP1), tender: "PROMPTPAY", reference: `  ${ref}  ` }); const v = V(r, "action");
    const e = (await lateRcv(b.id))[0]; const au = (await q<Rec>(`SELECT "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.late_payment' AND "targetId" = $2`, [tA, b.id]));
    eq([v.outcome, (await bk(b.id)).status, e?.tender, e?.reference, au.map((a) => a.actorId)], ["REVIVED", "PART_PAID", "PROMPTPAY", ref, [U.use?.userId]], "ผล");
  });
  await st("AC-2", "[render+action] กุญแจกันซ้ำ (§4.1): ส่งซ้ำกุญแจเดิมเนื้อเดิม (AV) ⇒ replayed true · ใบรับ/audit ไม่เพิ่ม (คำขอเดียว) · กุญแจเดิมยอดต่าง ⇒ IDEMPOTENCY_CONFLICT · สองการเรนเดอร์ของกล่อง ⇒ กุญแจต่างกัน (เปิดใหม่ = กุญแจใหม่)", async () => {
    const b = B("AV"); const au = await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.late_payment' AND "targetId" = $2`, [tA, b.id]); ok(au.length === 1, `ต้องผ่าน AC-1 ก่อน (audit ${au.length})`);
    const e0 = (await lateRcv(b.id)).length; const ref = String((await lateRcv(b.id))[0]?.reference);
    // คำขอเดิมของ AC-1: ถอดจาก audit ไม่ได้ (กุญแจถูกแฮช) ⇒ ทดสอบด้วยคู่ใหม่บน AF2 (เต็ม ⇒ REFUND) แทน · AV ใช้ตรวจว่าไม่เพิ่ม
    const a = B("AF2"); const { html } = await dialogAt("use", a, new Date()); const f = { ...dialogFields(html), amountSatang: String(DEP1), tender: "TRANSFER", reference: `AC2 ${hex(3)}` };
    const r1 = V(await lateAction("use", a, f), "ครั้งแรก"); const n1 = [(await lateRcv(a.id)).length, (await lateReqs(a.id)).length];
    const r2 = await lateAction("use", a, f); ok(r2.ok === true && asRec(r2.value)?.replayed === true, `ซ้ำ: ${fmt(r2)}`);
    eq([[(await lateRcv(a.id)).length, (await lateReqs(a.id)).length], asRec(r2.value)?.refundRequestId, (await lateRcv(b.id)).length], [n1, r1.refundRequestId, e0], "ไม่เพิ่ม");
    const r3 = await lateAction("use", a, { ...f, amountSatang: String(DEP1 + 1) }); codeR(r3, "IDEMPOTENCY_CONFLICT", "ยอดต่าง"); REAL_OUT.IDEMPOTENCY_CONFLICT = r3;
    const k1 = dialogFields((await dialogAt("use", B("RV"), new Date())).html).idempotencyKey, k2 = dialogFields((await dialogAt("use", B("RV"), new Date())).html).idempotencyKey;
    ok(k1 && k2 && k1 !== k2, `กุญแจสองการเรนเดอร์ ${k1} ${k2}`); ok(ref, "AV ไม่มีเลขอ้างอิง");
  });
  await st("AC-3", "[action] ช่องบังคับ/พี่น้อง บน SIB2 (มีการจองใหม่ของผู้จองเดิม): ไม่มีเลขอ้างอิง ⇒ VALIDATION (fields มี reference) · เลขอ้างอิงช่องว่างล้วน ⇒ VALIDATION · ไม่มียอด ⇒ VALIDATION · CASH ⇒ VALIDATION TENDER_NOT_ALLOWED · ไม่ติ๊กยืนยันพี่น้อง ⇒ STATE_CONFLICT SIBLING_BOOKING (details.siblingCode = รหัสการจองใหม่) — ไม่มีการเขียนทุกกรณี · ติ๊ก (confirmSibling=true) ⇒ สำเร็จ", async () => {
    const b = B("SIB2"); const { html } = await dialogAt("use", b, new Date()); const f = dialogFields(html); const w0 = await writeCount(b); const ref = `AC3 ${hex(3)}`;
    const full = { ...f, amountSatang: String(DEP1), tender: "TRANSFER", reference: ref };
    const r1 = await lateAction("use", b, { ...full, reference: "" }); codeR(r1, "VALIDATION", "ไม่มีเลขอ้างอิง"); ok(JSON.stringify(asRec(r1.details)?.fields ?? []).includes("reference"), `fields ${fmt(r1.details)}`); REAL_OUT.VALIDATION = r1;
    codeR(await lateAction("use", b, { ...full, reference: "   " }), "VALIDATION", "ช่องว่างล้วน");
    codeR(await lateAction("use", b, { ...full, amountSatang: "" }), "VALIDATION", "ไม่มียอด");
    const r4 = await lateAction("use", b, { ...full, tender: "CASH" }); codeR(r4, "VALIDATION", "CASH", "TENDER_NOT_ALLOWED"); REAL_OUT.TENDER_NOT_ALLOWED = r4;
    const r5 = await lateAction("use", b, full); codeR(r5, "STATE_CONFLICT", "พี่น้อง", "SIBLING_BOOKING"); eq(asRec(r5.details)?.siblingCode, B("sib_SIB2").code, "siblingCode"); REAL_OUT.SIBLING_BOOKING = r5;
    eq(await writeCount(b), w0, "ไม่มีการเขียน");
    V(await lateAction("use", b, { ...full, confirmSibling: "true" }), "ติ๊กแล้ว");
  });
  await st("AC-4", "[render+action] รอบเต็ม AF: เลขอ้างอิงที่ RQ ใช้แล้ว ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED ไม่มีการเขียน · สองแท็บ (สองการเรนเดอร์ expectedVersion เดียวกัน): แท็บ A ⇒ REFUND SOLD_OUT refundSatang 210,000 คำขอ QUOTED · แท็บ B (เลขใหม่) ⇒ STATE_CONFLICT (ไม่มีเหตุ) ไม่มีการเขียนเพิ่ม", async () => {
    const b = B("AF"); ok(REF.RQ, "ไม่มีเลขอ้างอิงของ RQ"); const tA1 = dialogFields((await dialogAt("use", b, new Date())).html), tB1 = dialogFields((await dialogAt("use", b, new Date())).html);
    const w0 = await writeCount(b); const r0 = await lateAction("use", b, { ...tA1, amountSatang: String(DEP1), tender: "TRANSFER", reference: REF.RQ as string }); codeR(r0, "IDEMPOTENCY_CONFLICT", "เลขซ้ำ", "REFERENCE_ALREADY_USED"); eq(await writeCount(b), w0, "ไม่มีการเขียน"); REAL_OUT.REFERENCE_ALREADY_USED = r0;
    const va = V(await lateAction("use", b, { ...tA1, amountSatang: String(DEP1), tender: "TRANSFER", reference: `AC4A ${hex(3)}` }), "แท็บ A");
    eq([va.outcome, va.reason, va.refundSatang, (await curLate(b.id))?.status], ["REFUND", "SOLD_OUT", DEP1, "QUOTED"], "แท็บ A");
    const w1 = await writeCount(b); const rb = await lateAction("use", b, { ...tB1, amountSatang: String(DEP1), tender: "TRANSFER", reference: `AC4B ${hex(3)}` });
    codeR(rb, "STATE_CONFLICT", "แท็บ B"); ok(!asRec(rb.details)?.reason, `แท็บ B มีเหตุ ${fmt(rb.details)}`); eq(await writeCount(b), w1, "แท็บ B ไม่มีการเขียน"); REAL_OUT.STATE_CONFLICT = rb;
  });
  await st("AC-5", "[render+action] M6 (ปุ่มอนุมัติ/บันทึกโอนคืนของคำขอ LATE ผ่านฟอร์มเดิม): ลิ้นชัก (appr) มี <form trips-bk-late-approve> ช่อง requestId = คำขอ LATE · decision APPROVE · กุญแจไม่ว่าง · ไม่มีช่องปรับยอด ⇒ ส่งช่องของฟอร์มให้ decideTripRefundAction ⇒ APPROVED 210,000 · เรนเดอร์ใหม่มี <form trips-bk-late-transfer> (ไม่มีปุ่มอนุมัติ) ⇒ executeTripRefundAction ⇒ DONE · refunded = paid · held 0 · ลิ้นชักไม่มีฟอร์ม (บรรทัดคืนแล้ว) · หน้าลูกค้า status DONE · ผู้ use (ไม่มีสิทธิ์อนุมัติ) ไม่เห็นฟอร์มก่อนอนุมัติ", async () => {
    const b = B("M6"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED", `M6 ${fmt(rq?.status)}`); const bad: string[] = [];
    if (has((await drawerAt("use", b, new Date())).html, "trips-bk-late-approve")) bad.push("use เห็นฟอร์มอนุมัติ");
    const h1 = (await drawerAt("appr", b, new Date())).html; const f1 = byTestid(h1, "trips-bk-late-approve"); const in1 = inputsOf(f1);
    if (!/^<form\b/.test(f1)) bad.push("ไม่มีฟอร์มอนุมัติ"); if (in1.requestId !== rq?.id || in1.decision !== "APPROVE" || !in1.idempotencyKey) bad.push(`ช่องอนุมัติ ${fmt(in1)}`);
    if ("manualDeltaSatang" in in1 || "deductions" in in1) bad.push("มีช่องปรับยอด");
    if (!bad.length) { const r = await runAction(MACT.mod?.decideTripRefundAction, "appr", b.unit, [UNIT_SLUG[b.unit], in1]); if (r.ok !== true) bad.push(`อนุมัติ: ${fmt(r).slice(0, 120)}`); }
    const a = await curLate(b.id); if (a?.status !== "APPROVED" || num(a?.amountSatang) !== DEP1) bad.push(`หลังอนุมัติ ${fmt([a?.status, a?.amountSatang])}`);
    const h2 = (await drawerAt("appr", b, new Date())).html; const f2 = byTestid(h2, "trips-bk-late-transfer");
    if (!/^<form\b/.test(f2) || has(h2, "trips-bk-late-approve")) bad.push("ฟอร์มโอนคืน/ยังมีฟอร์มอนุมัติ");
    if (!bad.length) { const r = await runAction(MACT.mod?.executeTripRefundAction, "appr", b.unit, [UNIT_SLUG[b.unit], inputsOf(f2)]); if (r.ok !== true) bad.push(`โอนคืน: ${fmt(r).slice(0, 120)}`); }
    const row = await bk(b.id); const d = await curLate(b.id);
    eq([bad, d?.status, num(row.refundedSatang), num(row.paidSatang) - num(row.refundedSatang)], [[], "DONE", DEP1, 0], "โอนคืน");
    const h3 = (await drawerAt("appr", b, new Date())).html; ok(!has(h3, "trips-bk-late-approve") && !has(h3, "trips-bk-late-transfer"), "DONE ยังมีฟอร์ม");
    ok(unent(byTestid(h3, "trips-bk-late-money")).includes(head(tpl("th", P_ + "done"))), `DONE ไม่มีบรรทัดคืนแล้ว "${unent(byTestid(h3, "trips-bk-late-money")).slice(0, 120)}"`);
    eq(asRec(asRec(asRec((await openRes(b)).vm)?.expired)?.late)?.status, "DONE", "หน้าลูกค้า");
  });
  await st("AC-6", "[action+render] R6 (กล่องรับเงินปกติ): recordTripPaymentAction บนการจองปกติ NORM2 ด้วยเลขอ้างอิงที่ทาง LATE (RQ) ใช้แล้ว ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED · paid ไม่เปลี่ยน · useBkFailText(ผลนั้น) = bookings.reason.REFERENCE_ALREADY_USED (th) / en ไม่มีอักษรไทย · ไม่ใช่ข้อความทั่วไป errors.IDEMPOTENCY_CONFLICT · SLIP_ALREADY_USED (ผลจำลอง) ⇒ bookings.reason.SLIP_ALREADY_USED", async () => {
    const n = B("NORM2"); ok(REF.RQ, "ไม่มีเลขอ้างอิงของ RQ"); const p0 = num((await bk(n.id)).paidSatang);
    const r = await runAction(MACT.mod?.recordTripPaymentAction, "oa", uA, [UNIT_SLUG[uA], { bookingId: n.id, amountSatang: 10_000, tender: "TRANSFER", reference: REF.RQ, idempotencyKey: `r6${hex(6)}` }]);
    codeR(r, "IDEMPOTENCY_CONFLICT", "recordTripPaymentAction", "REFERENCE_ALREADY_USED"); eq(num((await bk(n.id)).paidSatang), p0, "paid");
    const thT = bkFailText(r, "th"), enT = bkFailText(r, "en");
    eq([thT, enT], [tpl("th", "bookings.reason.REFERENCE_ALREADY_USED"), tpl("en", "bookings.reason.REFERENCE_ALREADY_USED")], "ข้อความ"); ok(!THAI.test(enT) && thT !== tpl("th", "errors.IDEMPOTENCY_CONFLICT"), "en ไทย/ข้อความทั่วไป");
    const s = { ok: false, code: "IDEMPOTENCY_CONFLICT", details: { reason: "SLIP_ALREADY_USED" } }; eq([bkFailText(s, "th"), bkFailText(s, "en")], [tpl("th", "bookings.reason.SLIP_ALREADY_USED"), tpl("en", "bookings.reason.SLIP_ALREADY_USED")], "สลิป");
  });
  await st("AC-7", "[action] ผู้ระดับ \"ใช้งาน\" ล้วน (lvl · ไม่มี payment.record) ยิง acceptLatePaymentAction ตรง ⇒ FORBIDDEN ไม่มีการเขียน · HOLD ที่ยังไม่ถูกกวาด (NY) ⇒ STATE_CONFLICT NOT_EXPIRED ไม่มีการเขียน · ตัวควบคุม: ผู้ use บนการจองเดียวกันชนิด EXPIRED (RV) ผ่านด่านสิทธิ์ (ผลไม่ใช่ FORBIDDEN)", async () => {
    const b = B("RV"), ny = B("NY"); const w0 = await writeCount(b), wn = await writeCount(ny); const fields = (x: Bk, v: number) => ({ bookingId: x.id, expectedVersion: String(v), amountSatang: String(DEP1), tender: "TRANSFER", reference: `AC7 ${hex(3)}`, idempotencyKey: `late_${hex(12)}` });
    const r1 = await lateAction("lvl", b, fields(b, num((await bk(b.id)).version))); codeR(r1, "FORBIDDEN", "lvl"); REAL_OUT.FORBIDDEN = r1;
    const r2 = await lateAction("use", ny, fields(ny, num((await bk(ny.id)).version))); codeR(r2, "STATE_CONFLICT", "NY", "NOT_EXPIRED"); REAL_OUT.NOT_EXPIRED = r2;
    eq([await writeCount(b), await writeCount(ny)], [w0, wn], "ไม่มีการเขียน");
    const r3 = await lateAction("use", b, { ...fields(b, num((await bk(b.id)).version) + 99) }); ok(r3.code !== "FORBIDDEN", `use ได้ FORBIDDEN ${fmt(r3)}`);
  });
  groupLine("AC");

  // ═══════════════ UI จอ ═══════════════
  console.log("\n── UI: เรนเดอร์จอจริงด้วย VM จริง ──");
  await st("UI-1", "[render] ลิ้นชัก RV (READY · เจ้าของ): ปุ่ม trips-bk-late อยู่ในแถบปุ่ม trips-bk-actions ข้อความ bookings.late.open (th/en · en ไม่มีไทย) · ไม่มี trips-bk-late-money / trips-bk-late-blocked · ป้ายหัวไม่ใช่ alert · ตัวควบคุม: ลิ้นชัก NORM2 (CONFIRMED) ไม่มี trips-bk-late", async () => {
    const { html } = await drawerAt("oa", B("RV"), NV); const acts = byTestid(html, "trips-bk-actions");
    ok(has(acts, "trips-bk-late"), "ไม่มีปุ่มในแถบปุ่ม"); ok(unent(byTestid(html, "trips-bk-late")).includes(tpl("th", P_ + "open")), `ข้อความปุ่ม "${unent(byTestid(html, "trips-bk-late"))}"`);
    const enB = unent(byTestid((await drawerAt("oa", B("RV"), NV, "en")).html, "trips-bk-late")); ok(enB.includes(tpl("en", P_ + "open")) && !THAI.test(enB), `en "${enB}"`);
    ok(!has(html, "trips-bk-late-money") && !has(html, "trips-bk-late-blocked"), "มีกล่องเงิน/บรรทัดบล็อก"); ok(!has((await drawerAt("oa", B("NORM2"), NV)).html, "trips-bk-late"), "NORM2 มีปุ่ม");
  });
  await st("UI-2", "[render] ลิ้นชัก RQ (QUOTED · เจ้าของ): trips-bk-status data-shape=alert ข้อความ \"หมดเวลา · มีเงินรอคืน\" · ก้อน trips-bk-money มี รับหลังหมดเวลา ฿2,100.00 · รอคืน และกล่อง trips-bk-late-money ไม่ซ้ำสองบรรทัดนั้น (K3) · trips-bk-late-request[data-status=QUOTED] มียอด + ข้อความยื่น (วันนี้/วัน) + \"เหตุ: โอนหลังหมดเวลา — เต็ม\" · ฟอร์มอนุมัติ (ปุ่ม \"อนุมัติคืนเงินเต็ม ฿2,100.00\") · ไม่มีฟอร์มโอนคืน · trips-bk-refund-open ต่อท้าย \"โอนหลังหมดเวลา\" · trips-bk-payments ใบรับต่อท้าย \"รับหลังหมดเวลา\" · มติรอบ 1: ก้อน trips-bk-money ไม่มี \"จ่ายแล้ว\"/\"ค้างจ่าย\" แต่มี \"รอคืน\"", async () => {
    const { html } = await drawerAt("oa", B("RQ"), NV); const bad: string[] = [];
    const stt = byTestid(html, "trips-bk-status"); if (attrOf(stt, "data-shape") !== "alert" || !unent(stt).includes(tpl("th", "bookings.attention.LATE_REFUND"))) bad.push(`ป้าย ${fmt([attrOf(stt, "data-shape"), unent(stt)])}`);
    const box = byTestid(html, "trips-bk-late-money"); const bt = unent(box); if (!box) bad.push("ไม่มี trips-bk-late-money");
    // มติ K3: ยอด (รับหลังหมดเวลา · รอคืน) อยู่ในก้อน "เงิน" ครั้งเดียว — กล่อง trips-bk-late-money ไม่ซ้ำสองบรรทัดนั้น
    const boxLeaf = [...box.matchAll(/<(\w+)\b[^>]*>([^<]*)<\/\1>/g)].map((m) => norm(decode(m[2] ?? ""))); // ORACLE รอบ 2: เทียบป้ายเป็นองค์ประกอบ (หัว "เงินที่รับหลังหมดเวลา" มีคำว่า "รับหลังหมดเวลา" อยู่ในตัว)
    if (boxLeaf.includes(tpl("th", P_ + "received")) || boxLeaf.includes(tpl("th", P_ + "held"))) bad.push(`กล่องเงินซ้ำยอด (K3) "${bt.slice(0, 160)}"`);
    const rqf = byTestid(box, "trips-bk-late-request"); const rt = unent(rqf);
    if (attrOf(rqf, "data-status") !== "QUOTED" || !rt.includes(baht(DEP1)) || !(rt.includes(head(tpl("th", P_ + "requestToday"))) || rt.includes(head(tpl("th", P_ + "request"))))) bad.push(`คำขอ "${rt}"`);
    if (!rt.includes(tpl("th", P_ + "requestReason", { reason: tpl("th", P_ + "reason.SOLD_OUT") })) && !bt.includes(tpl("th", P_ + "requestReason", { reason: tpl("th", P_ + "reason.SOLD_OUT") }))) bad.push("ไม่มีบรรทัดเหตุ");
    const ap = byTestid(html, "trips-bk-late-approve"); if (!/^<form\b/.test(ap) || !unent(ap).includes(tpl("th", P_ + "approve", { amount: baht(DEP1) }))) bad.push(`ฟอร์มอนุมัติ "${unent(ap)}"`);
    if (has(html, "trips-bk-late-transfer")) bad.push("มีฟอร์มโอนคืน (QUOTED)");
    if (!unent(byTestid(html, "trips-bk-refund-open")).includes(tpl("th", "bookings.refunds.reason.LATE_PAYMENT"))) bad.push("trips-bk-refund-open ไม่มีป้าย P9");
    if (!unent(byTestid(html, "trips-bk-payments")).includes(tpl("th", "bookings.detail.lateReceipt"))) bad.push("trips-bk-payments ไม่มีป้ายใบรับ");
    const mt = unent(byTestid(html, "trips-bk-money")); if (mt.includes(tpl("th", "bookings.detail.paid")) || mt.includes(tpl("th", "bookings.detail.outstanding"))) bad.push(`ก้อนเงินยังมี จ่ายแล้ว/ค้างจ่าย: "${mt.slice(0, 160)}"`);
    if (!mt.includes(tpl("th", P_ + "held")) || !mt.includes(tpl("th", P_ + "received")) || !mt.includes(baht(DEP1))) bad.push(`ก้อนเงินไม่มี "รับหลังหมดเวลา ฿2,100.00 / รอคืน" (K3): "${mt.slice(0, 160)}"`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("UI-3", "[render] สิทธิ์ 4 ระดับ + ผู้อนุมัติบนลิ้นชัก RQ/RA (ค่าคาดจาก rbac จริง): ปุ่ม trips-bk-late ⇔ view ∧ payment.record ∧ booking.create · trips-bk-late-money เห็นทุกระดับ · ฟอร์มอนุมัติ (RQ) ⇔ refund.approve · ฟอร์มโอน (RA) ⇔ refund.execute · ไม่มีสิทธิ์อนุมัติ (QUOTED) ⇒ needApprover · อนุมัติแล้วแต่ไม่มีสิทธิ์บันทึกโอน (APPROVED) ⇒ idle needExecutor (L5) · ตัวควบคุม: เจ้าของเห็นปุ่ม lvl ไม่เห็น", async () => {
    const bad: string[] = []; const need = tpl("th", P_ + "needApprover");
    for (const tag of ["oa", "mg", "use", "lvl", "view", "appr"]) {
      const hq = (await drawerAt(tag, B("RQ"), NV)).html, ha = (await drawerAt(tag, B("RA"), NV)).html;
      const want = { late: canLate(tag), appr: can(tag, "trips.refund.approve"), exe: can(tag, "trips.refund.execute") };
      if (has(hq, "trips-bk-late") !== want.late) bad.push(`${tag}: ปุ่มรับเงิน ${!want.late}`);
      if (!has(hq, "trips-bk-late-money") || !has(ha, "trips-bk-late-money")) bad.push(`${tag}: ไม่เห็นกล่องเงิน`);
      if (has(hq, "trips-bk-late-approve") !== want.appr) bad.push(`${tag}: ฟอร์มอนุมัติ ${!want.appr}`);
      if (has(ha, "trips-bk-late-transfer") !== want.exe) bad.push(`${tag}: ฟอร์มโอน ${!want.exe}`);
      if (!want.appr && !unent(byTestid(hq, "trips-bk-late-money")).includes(need)) bad.push(`${tag}: ไม่มี needApprover (RQ)`);
      if (!want.exe && attrOf(byTestid(ha, "trips-bk-late-idle"), "data-kind") !== "needExecutor") bad.push(`${tag}: RA ไม่มี needExecutor (L5)`); // ORACLE รอบ 3 · L5
    }
    ok(canLate("oa") && !canLate("lvl"), "ตัวควบคุม rbac"); ok(bad.length === 0, bad.join(" · "));
  });
  await st("UI-4", "[render] สถานะคำขอบนลิ้นชัก: RA (APPROVED · appr) ฟอร์ม trips-bk-late-transfer มีช่อง requestId + bankTender (TRANSFER/PROMPTPAY เท่านั้น) · request[data-status=APPROVED] · RD (DONE) บรรทัด \"คืนแล้ว ฿2,100.00\" ไม่มีฟอร์ม · held 0", async () => {
    const ha = (await drawerAt("appr", B("RA"), NV)).html; const f = byTestid(ha, "trips-bk-late-transfer"); const inp = inputsOf(f);
    const opts = [...f.matchAll(/<option\b[^>]*\svalue="([^"]*)"/g)].map((m) => m[1]);
    eq([inp.requestId, (await curLate(B("RA").id))?.id === inp.requestId, [...new Set(opts)].sort(), attrOf(byTestid(ha, "trips-bk-late-request"), "data-status")], [inp.requestId, true, ["PROMPTPAY", "TRANSFER"], "APPROVED"], "APPROVED");
    const hd = (await drawerAt("appr", B("RD"), NV)).html; const t = unent(byTestid(hd, "trips-bk-late-money"));
    ok(t.includes(tpl("th", P_ + "done", { amount: baht(DEP1) })) && !has(hd, "trips-bk-late-approve") && !has(hd, "trips-bk-late-transfer"), `DONE "${t.slice(0, 160)}"`);
  });
  await st("UI-5", "[render] R4-7: ลิ้นชัก RR ⇒ trips-bk-late-replaced role=alert มียอดเดิม ฿2,100.00 และวันที่อนุมัติ · RQQ ไม่มี · กล่องรับเงินของ RA (คำขอ LATE APPROVED) ⇒ trips-late-replaces ข้อความ replacesApproved (฿2,100.00) · ของ RQ (QUOTED) ⇒ replacesQuoted · RV ไม่มี trips-late-replaces", async () => {
    const h = (await drawerAt("oa", B("RR"), NV)).html; const r = byTestid(h, "trips-bk-late-replaced"); const at = String(asRec((await lateReqs(B("RR").id)).find((x) => x.status === "WITHDRAWN")?.computed)?.approvedAt ?? "");
    ok(attrOf(r, "role") === "alert" && unent(r).includes(baht(DEP1)) && unent(r).includes(head(tpl("th", P_ + "replaced"))), `replaced "${unent(r)}"`);
    const day = ymdBkk(at); const dd = Number(day.slice(8, 10)); ok(unent(r).includes(day) || unent(r).includes(String(dd)), `ไม่มีวันที่อนุมัติ (${day}) ใน "${unent(r)}"`);
    ok(!has((await drawerAt("oa", B("RQQ"), NV)).html, "trips-bk-late-replaced"), "RQQ มีคำเตือน");
    const da = unent(byTestid((await dialogAt("oa", B("RA"), NV)).html, "trips-late-replaces")); ok(da === norm(tpl("th", P_ + "replacesApproved", { amount: baht(DEP1) })) || da.includes(norm(tpl("th", P_ + "replacesApproved", { amount: baht(DEP1) }))), `RA "${da}"`);
    const dq = unent(byTestid((await dialogAt("oa", B("RQ"), NV)).html, "trips-late-replaces")); ok(dq.includes(norm(tpl("th", P_ + "replacesQuoted", { amount: baht(DEP1) }))), `RQ "${dq}"`);
    ok(!has((await dialogAt("oa", B("RV"), NV)).html, "trips-late-replaces"), "RV มี replaces");
  });
  await st("UI-6", "[render] ผู้จองถูกลบ (PG1) ⇒ trips-bk-late-blocked ข้อความ bookings.late.purged · ไม่มีปุ่ม trips-bk-late", async () => {
    const h = (await drawerAt("oa", B("PG1"), NV)).html; ok(unent(byTestid(h, "trips-bk-late-blocked")).includes(tpl("th", P_ + "purged")) && !has(h, "trips-bk-late"), `"${unent(byTestid(h, "trips-bk-late-blocked"))}"`);
  });
  await st("UI-7", "[render] กล่องรับเงิน RV (READY · ภาพ 21ก ก่อนพิมพ์): trips-late-dialog · summary มี \"2 ที่\" + ฿8,200.00 + บรรทัด dueNowNoGrace (X11 0) ฿2,100.00 · ยอดว่าง (Q-B3) · ปุ่มวิธีรับ TRANSFER/PROMPTPAY เท่านั้น (ไม่มี CASH/CARD) · เลขอ้างอิงว่าง · ผลคาด data-outcome=wait predictWait (฿2,100.00 · ฿8,200.00) · ยอดรวมเป็นองค์ประกอบแยก (K5) · predictNote · ปุ่มยืนยัน \"บันทึกเงิน\" disabled · ไม่มีพี่น้อง/คำขอเดิม/ผล/ข้อผิดพลาด/notyet · GR (X11 24) ⇒ บรรทัด dueNow มี 24", async () => {
    const { html } = await dialogAt("oa", B("RV"), NV); const bad: string[] = [];
    for (const id of ["trips-late-dialog", "trips-late-summary", "trips-late-amount", "trips-late-tender-TRANSFER", "trips-late-tender-PROMPTPAY", "trips-late-reference", "trips-late-predict", "trips-late-confirm"]) if (!has(html, id)) bad.push(`ไม่มี ${id}`);
    for (const id of ["trips-late-tender-CASH", "trips-late-tender-CARD", "trips-late-sibling", "trips-late-replaces", "trips-late-result", "trips-late-error", "trips-late-notyet"]) if (has(html, id)) bad.push(`มี ${id}`);
    const sm = unent(byTestid(html, "trips-late-summary")); if (!sm.includes("2 ที่") || !sm.includes(baht(PAYABLE)) || !sm.includes(norm(tpl("th", P_ + "dueNowNoGrace", { amount: baht(DEP1) })))) bad.push(`summary "${sm}"`);
    const amt = byTestid(html, "trips-late-amount"); if ((attrOf(amt, "value") ?? "") !== "") bad.push(`ยอดเริ่ม ${attrOf(amt, "value")}`);
    if ((attrOf(byTestid(html, "trips-late-reference"), "value") ?? "") !== "") bad.push("เลขอ้างอิงไม่ว่าง");
    if (attrOf(byTestid(html, "trips-late-predict"), "data-outcome") !== "wait") bad.push(`predict data-outcome ${attrOf(byTestid(html, "trips-late-predict"), "data-outcome")} ต้อง wait (K6)`);
    // มติ K5: ยอดรวมของการจองเป็นองค์ประกอบแยก (ชิดขวา) ไม่ใช่อยู่ในบรรทัดคำอธิบายบรรทัดเดียว
    const smh = byTestid(html, "trips-late-summary"); const leaf = [...smh.matchAll(/<(\w+)\b[^>]*>([^<]*)<\/\1>/g)].map((m) => norm(decode(m[2] ?? "")));
    if (!leaf.some((x) => x.includes(baht(PAYABLE)) && x.length <= 24)) bad.push(`ยอดรวมไม่แยกเป็นองค์ประกอบของตัวเอง (K5): ${fmt(leaf)}`);
    const pr = unent(byTestid(html, "trips-late-predict")); if (!pr.includes(head(tpl("th", P_ + "predictWait"))) || !pr.includes(baht(DEP1)) || !pr.includes(baht(PAYABLE))) bad.push(`predict "${pr}"`);
    if (!unent(html).includes(tpl("th", P_ + "predictNote"))) bad.push("ไม่มี predictNote");
    const cf = byTestid(html, "trips-late-confirm"); if (!isDisabled(cf) || !unent(cf).includes(tpl("th", P_ + "confirm"))) bad.push(`ปุ่มยืนยัน "${unent(cf)}" disabled=${isDisabled(cf)}`);
    const g = unent(byTestid((await dialogAt("oa", B("GR"), NV)).html, "trips-late-summary")); if (!g.includes(norm(tpl("th", P_ + "dueNow", { amount: baht(DEP1), hours: 24 })))) bad.push(`GR "${g}"`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("UI-8", "[render] กล่องรับเงินสภาพอื่น: NY (NOT_EXPIRED_YET) ⇒ trips-late-notyet role=status ข้อความ notYet + trips-late-reload · ไม่มียอด/เลขอ้างอิง/ปุ่มยืนยัน · SIB (พี่น้อง · ภาพ 21ค) ⇒ trips-late-sibling มีรหัสการจองใหม่ · trips-late-sibling-confirm ยังไม่ติ๊ก · ปุ่มยืนยัน disabled · SIB ผลคาดก่อนพิมพ์ใช้ base REFUND (ข้อความ predictWait มีเหตุ \"เต็ม\")", async () => {
    const ny = (await dialogAt("oa", B("NY"), addMs(RNOW, -HOUR))).html; const bad: string[] = [];
    const nt = byTestid(ny, "trips-late-notyet"); if (attrOf(nt, "role") !== "status" || !unent(nt).includes(tpl("th", P_ + "notYet"))) bad.push(`notyet "${unent(nt)}"`);
    if (!has(ny, "trips-late-reload")) bad.push("ไม่มีปุ่มโหลดใหม่"); for (const id of ["trips-late-amount", "trips-late-reference", "trips-late-confirm"]) if (has(ny, id)) bad.push(`notyet มี ${id}`);
    const sb = (await dialogAt("oa", B("SIB"), NV)).html; const s = byTestid(sb, "trips-late-sibling");
    if (!unent(s).includes(B("sib_SIB").code)) bad.push(`sibling "${unent(s)}"`);
    const cb = byTestid(sb, "trips-late-sibling-confirm"); if (!cb || /\schecked(=""|\s|>)/.test(cb)) bad.push(`ช่องติ๊ก ${cb.slice(0, 80)}`);
    if (!isDisabled(byTestid(sb, "trips-late-confirm"))) bad.push("ปุ่มยืนยันกดได้");
    if (!unent(byTestid(sb, "trips-late-predict")).includes(tpl("th", P_ + "reason.SOLD_OUT"))) bad.push(`predict SIB "${unent(byTestid(sb, "trips-late-predict"))}"`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("UI-9", "[render] ภาษาอังกฤษ (21ช): กล่อง RV/SIB/NY + ลิ้นชัก RQ (ส่วนของใบ) ⇒ ข้อความ en ของคีย์ (title/open/predictNote · attention LATE_REFUND · needApprover/approve) · ไม่มีอักษรไทยในกล่องทั้งก้อน และใน trips-bk-late-money / trips-bk-status (ชื่อลูกค้า/สินค้าไม่อยู่ในก้อนเหล่านี้)", async () => {
    const bad: string[] = [];
    for (const [k, now] of [["RV", NV], ["SIB", NV], ["NY", addMs(RNOW, -HOUR)]] as const) { const h = unent((await dialogAt("oa", B(k), now, "en")).html); if (THAI.test(h)) bad.push(`กล่อง ${k} มีไทย: "${(h.match(/.{0,20}[฀-๿]+.{0,20}/) ?? [""])[0]}"`); }
    const rv = unent((await dialogAt("oa", B("RV"), NV, "en")).html); if (!rv.includes(tpl("en", P_ + "predictNote"))) bad.push("en ไม่มี predictNote");
    const d = (await drawerAt("oa", B("RQ"), NV, "en")).html;
    for (const id of ["trips-bk-late-money", "trips-bk-status"]) { const t = unent(byTestid(d, id)); if (!t || THAI.test(t)) bad.push(`${id} en "${t.slice(0, 100)}"`); }
    if (!unent(byTestid(d, "trips-bk-status")).includes(tpl("en", "bookings.attention.LATE_REFUND"))) bad.push("ป้าย en");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("UI-10", "[render] รายการ + ชิป (ภาพ 23 · BookingsScreen กับ VM จริง ณ createdAt ของคำขอ RQ + 3 วัน): ชิป trips-bk-filter-late เป็นลิงก์ GET <a href> ไป when=all & dep=late:refund ข้อความ \"…{n}\" · เมื่อกรองอยู่ aria-current · แถว/การ์ดของ RQ คอลัมน์เงินมี \"รอคืน ฿2,100.00 · <สถานะ>\" + \"ค้าง 3 วัน\" ไม่มี \"จ่ายแล้ว\"/\"จ่ายครบ\" (M11) · ป้ายแถว \"หมดเวลา · มีเงินรอคืน\" · ณ วันเดียวกับคำขอ ⇒ \"ยื่นวันนี้\" · หน่วย uR (ไม่มีรายการ) ไม่มีชิป (Q-B6)", async () => {
    const at = (await curLate(B("RQ").id))?.createdAt as Date; const bad: string[] = [];
    const vm = await listVM("oa", { dep: "late:refund" }, addMs(at, 3 * DAY)); const h = screenOf(uA, vm); const chip = byTestid(h, "trips-bk-filter-late");
    const href = hrefOf(h, "trips-bk-filter-late"); const sp = new URL(href ?? "/x", "http://x").searchParams;
    if (!href || sp.get("when") !== "all" || sp.get("dep") !== "late:refund") bad.push(`ลิงก์ชิป ${href}`);
    if (!unent(chip).includes(head(tpl("th", "bookings.filter.late"))) || !unent(chip).includes(String(asRec(vm.chips)?.late))) bad.push(`ชิป "${unent(chip)}"`);
    if (!/\saria-current="/.test(chip.slice(0, chip.indexOf(">") + 1))) bad.push("ชิปไม่มี aria-current ตอนกรอง");
    const stTh = tpl("th", "bookings.refundStatus.QUOTED");
    for (const id of [`trips-bk-row-${B("RQ").id}`, `trips-bk-card-${B("RQ").id}`]) {
      const t = unent(byTestid(h, id)); if (!t) { bad.push(`ไม่มี ${id}`); continue; }
      if (!t.includes("รอคืน") || !t.includes(baht(DEP1)) || !t.includes(stTh) || !t.includes(norm(tpl("th", "bookings.moneyText.lateAge", { days: 3 })))) bad.push(`${id.slice(0, 13)} เงิน "${t.slice(0, 200)}"`);
      if (t.includes(head(tpl("th", "bookings.moneyText.partPaid"))) || t.includes(tpl("th", "bookings.money.PAID"))) bad.push(`${id.slice(0, 13)} มีจ่ายแล้ว/จ่ายครบ`);
      if (!t.includes(tpl("th", "bookings.attention.LATE_REFUND"))) bad.push(`${id.slice(0, 13)} ไม่มีป้าย`);
    }
    const h0 = screenOf(uA, await listVM("oa", { dep: "late:refund" }, at)); if (!unent(byTestid(h0, `trips-bk-row-${B("RQ").id}`)).includes(tpl("th", "bookings.moneyText.lateAgeToday"))) bad.push("ไม่มี ยื่นวันนี้");
    const hr = screenOf(uR, V(await call("loadBookingListVM", tc("oa"), { unitId: uR }, { now: NV }), "uR")); if (has(hr, "trips-bk-filter-late")) bad.push("uR มีชิป");
    const hn = screenOf(uA, await listVM("oa", {}, NV)); if (!has(hn, "trips-bk-filter-late") || /\saria-current="/.test(byTestid(hn, "trips-bk-filter-late").split(">")[0] ?? "")) bad.push("ไม่กรอง: ชิปหาย/มี aria-current");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("UI-11", "[page] ไม่ต้องมี JS: หน้าการจองจริง ?when=all&dep=late:refund (เจ้าของ) ⇒ ชิปเป็น <a> + aria-current · มีแถว RQ · ?b=<RQ> ลิ้นชักฝั่งเซิร์ฟเวอร์มี trips-bk-late-money · ผู้ lvl ?b=<RV> ไม่มีปุ่ม trips-bk-late (เจ้าของมี)", async () => {
    const h = await bookingsPage("oa", { when: "all", dep: "late:refund" }); const chip = byTestid(h, "trips-bk-filter-late");
    ok(/^<a\b/.test(chip) && /\saria-current="/.test(chip.split(">")[0] ?? ""), `ชิป ${chip.slice(0, 120)}`); ok(has(h, `trips-bk-row-${B("RQ").id}`), "ไม่มีแถว RQ");
    ok(has(await bookingsPage("oa", { b: B("RQ").id }), "trips-bk-late-money"), "ลิ้นชัก RQ ไม่มีกล่องเงิน");
    ok(has(await bookingsPage("oa", { b: B("RV").id }), "trips-bk-late") && !has(await bookingsPage("lvl", { b: B("RV").id }), "trips-bk-late"), "ปุ่มตามสิทธิ์บนหน้า");
  });
  await st("UI-12", "[render] เงินสดรายวัน (ภาพ 24 · CashDialog กับ VM จริงของวัน TL): ส่วน trips-cash-late หัว lateTitle · แถว trips-cash-late-row = จำนวนรายการ · แต่ละแถวมีรหัส · ยอด · เลขอ้างอิง · \"บันทึกโดย\" + ชื่อหรือ \"—\" · ผล (ยืนยันการจองเดิม / เปิดคำขอคืน (เหตุ)) · ลิงก์เปิดลิ้นชัก (?b=) · ไม่เป็น <table> · trips-cash-late-total มี \"{n} รายการ\" + ยอดรวม · วันว่าง ⇒ ไม่มีส่วน · en ไม่มีไทยในส่วน", async () => {
    await alignLateAudits(); // ORACLE-EDIT T1.9b รอบ 3: audit ที่ข้อก่อนหน้าสร้างเพิ่มให้ตรงเวลาใบรับ (ฟิกซ์เจอร์ไม่ขึ้นกับนาฬิกา · ดู VM-13)
    const vm = await cashVM("oa", DAY_TL, NV); const items = asArr(asRec(vm.late)?.items); const h = cashOf(vm); const sec = byTestid(h, "trips-cash-late"); const bad: string[] = [];
    if (items.some((it) => it.outcome === "REFUND" && !it.reason)) bad.push(`รายการ REFUND ไม่มีเหตุจากตัวโหลด: ${items.filter((it) => it.outcome === "REFUND" && !it.reason).map((it) => String(it.code)).join(",")}`); // ORACLE-EDIT T1.9b รอบ 3: ไม่ปล่อย "reason.null" ผ่าน
    if (!sec) bad.push("ไม่มี trips-cash-late"); if (/<table\b/.test(sec)) bad.push("เป็นตาราง"); if (!unent(sec).includes(tpl("th", "bookings.cash.lateTitle"))) bad.push("ไม่มีหัว");
    const rows = allByTestid(sec, "trips-cash-late-row"); if (rows.length !== items.length) bad.push(`แถว ${rows.length} ≠ ${items.length}`);
    for (const it of items) {
      const r = rows.find((x) => unent(x).includes(String(it.code)) && unent(x).includes(baht(num(it.amountSatang)))); if (!r) { bad.push(`ไม่มีแถว ${String(it.code)}`); continue; }
      const t = unent(r); const res = it.outcome === "REVIVED" ? tpl("th", "bookings.cash.lateRevived") : tpl("th", "bookings.cash.lateRefund", { reason: tpl("th", `${P_}reason.${String(it.reason)}`) });
      if (!t.includes(String(it.reference)) || !t.includes(head(tpl("th", "bookings.cash.lateMeta").split("·")[1] ?? "บันทึกโดย")) || !t.includes(res) || !t.includes(it.actorName ? String(it.actorName) : "—")) bad.push(`แถว ${String(it.code)} "${t.slice(0, 160)}"`);
      if (!/href="[^"]*(\?|&amp;|&)b=/.test(r)) bad.push(`แถว ${String(it.code)} ไม่มีลิงก์ลิ้นชัก`);
    }
    const tot = unent(byTestid(sec, "trips-cash-late-total")); if (!tot.includes(norm(tpl("th", "bookings.cash.lateTotal").split("·")[0]?.replace("{n}", String(items.length)) ?? "")) || !tot.includes(baht(num(asRec(vm.late)?.sumSatang)))) bad.push(`รวม "${tot}"`);
    if (has(cashOf(await cashVM("oa", "2020-01-01", NV)), "trips-cash-late")) bad.push("วันว่างมีส่วน");
    const se = unent(byTestid(cashOf(vm, "en"), "trips-cash-late")); if (THAI.test(se.replace(/ผู้ทดสอบ \w+/g, ""))) bad.push("en มีไทย");
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  groupLine("UI");

  // ═══════════════ TX ข้อความ ═══════════════
  console.log("\n── TX: ข้อความ (§9 · §4.7) ──");
  await st("TX-1", "[code] ทุกคีย์ของตาราง §9.1 อยู่ใน trips.json ทั้ง th/en · §9.2 อยู่ใน book.json ทั้ง th/en · ไม่ว่าง · en ไม่มีอักษรไทย · ตัวแปร {x} ชุดเดียวกันทั้งสองภาษา · คีย์ใหม่ th = en (ชุดคีย์ที่เพิ่มเทียบ BASE เท่ากัน)", () => {
    const bad: string[] = []; const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]))].sort();
    for (const [rows, a, b, w] of [[TRIPS_KEYS, fth, fen, "trips"], [BOOK_KEYS, bth, ben, "book"]] as const) for (const [k] of rows) {
      const x = a[k], y = b[k]; if (!x || !y) { bad.push(`${w}:${k} ขาด ${!x ? "th" : ""}${!y ? "en" : ""}`); continue; }
      if (THAI.test(y)) bad.push(`${w}:${k} en มีไทย`); if (!isDeepStrictEqual(vars(x), vars(y))) bad.push(`${w}:${k} ตัวแปร ${fmt(vars(x))}/${fmt(vars(y))}`);
    }
    for (const rel of ["trips", "book"]) { const bt0 = Object.keys(flat(baseJson(`src/messages/th/${rel}.json`))), be0 = Object.keys(flat(baseJson(`src/messages/en/${rel}.json`))); const nt = Object.keys(rel === "trips" ? fth : bth).filter((k) => !bt0.includes(k)).sort(), ne = Object.keys(rel === "trips" ? fen : ben).filter((k) => !be0.includes(k)).sort(); if (!isDeepStrictEqual(nt, ne)) bad.push(`${rel} คีย์ใหม่ th/en ต่างกัน`); }
    ok(bad.length === 0, bad.slice(0, 8).join(" · "));
  });
  /** มติ K2: อังกฤษ "฿{x}" ⇒ "THB {x}" · dueNow "ภายใน {hours} ชั่วโมง" ⇒ "ในอีก {hours} ชั่วโมงข้างหน้า" / "within" ⇒ "in the next" */
  const k2 = (k: string, t: string, e: string): [string, string] => {
    let tt = t, ee = e.replace(/฿\{/g, "THB {").replace(/฿/g, "THB"); // ORACLE รอบ 2: "(฿)" ในป้ายอังกฤษ ⇒ "(THB)" (เจตนา K2: ฿ อยู่ในช่วงอักษรไทย)
    if (k === P_ + "dueNow") { tt = tt.replace("ภายใน {hours} ชั่วโมง", "ในอีก {hours} ชั่วโมงข้างหน้า"); ee = ee.replace("due within {", "due in the next {"); }
    return [tt, ee];
  };
  await st("TX-2", "[code] ข้อความตรงตามตารางของใบ (§9.1 · §9.2 ตรงตัวหลังรวมช่องว่าง · แก้สองจุดตามมติ K2: อังกฤษ THB · dueNow \"ในอีก … ข้างหน้า / in the next\") · คีย์ cash.lateLine ไม่มี (K6) — รายการที่ไม่ตรงพิมพ์ให้ผู้คุมตัดสิน", () => {
    ok(!fth["bookings.cash.lateLine"] && !fen["bookings.cash.lateLine"], "ยังมีคีย์ cash.lateLine (K6)");
    const bad: string[] = [];
    for (const [rows, a, b, w] of [[TRIPS_KEYS, fth, fen, "trips"], [BOOK_KEYS, bth, ben, "book"]] as const) for (const [k, t, e] of rows) {
      const [t2, e2] = k2(k, t, e); if (norm(a[k] ?? "") !== norm(t2)) bad.push(`${w}:${k} th "${a[k] ?? "∅"}"`); if (norm(b[k] ?? "") !== norm(e2)) bad.push(`${w}:${k} en "${b[k] ?? "∅"}"`);
    }
    ok(bad.length === 0, `${bad.length} ไม่ตรง: ${bad.slice(0, 6).join(" · ")}`);
  });
  /** ORACLE-EDIT T1.9b รอบ 2 (U3): ตัวตรวจคำต้องห้ามของ TX-3 ต่อคีย์ (เดิมอยู่ในลูป) · lineExempt = คีย์ setup.* ของ T1.9 */
  const tx3Issues = (k: string, s: string, exemptDur: readonly string[], lineExempt: boolean): string[] => {
    const out: string[] = []; const plain = s.replace(/\{[^{}]*\{[^{}]*\}[^{}]*\}/g, "").replace(/\{[^}]*\}/g, "");
    if (/อัตโนมัติ|automatic/i.test(s)) out.push(`${k}: อัตโนมัติ`); if (/ทันที|immediately/i.test(s)) out.push(`${k}: ทันที`); if (/ระบบคืนเงิน/.test(s)) out.push(`${k}: ระบบคืนเงิน`);
    if (!lineExempt && /\bLINE\b/.test(s)) out.push(`${k}: LINE`); if (/เหตุภายนอก/.test(s)) out.push(`${k}: เหตุภายนอก`);
    if (!exemptDur.includes(k) && (/ภายใน|\bwithin\b/i.test(plain) || /\d+\s*(วัน|ชั่วโมง|นาที|days?|hours?|minutes?)\b/i.test(plain))) out.push(`${k}: ระยะเวลา "${s.slice(0, 40)}"`);
    return out;
  };
  await st("TX-3", "[code] คำต้องห้าม (§9) ในทุกคีย์ใหม่ th/en ของ trips.json + book.json: อัตโนมัติ/automatic · ทันที/immediately · ระบบคืนเงิน · LINE · เหตุภายนอก · ระยะเวลา (ภายใน/within/ตัวเลข+วัน|ชั่วโมง|นาที|day|hour|minute) — ยกเว้นตัวแปร {hours}/{days} และคีย์ dueNow ที่ใบเขียนเอง (\"ภายใน {hours} ชั่วโมง\" — ดู Q-O6)", () => {
    const bad: string[] = []; const EXEMPT_DUR = [P_ + "dueNow"];
    // ORACLE-EDIT T1.6b2 รอบ 1 (มติรอบ 11): "ภายในวันที่ {date}" ของ res.depCancel.deadline* (T1.6b2 §5.5 · เส้นตายเป็นวันที่ ไม่ใช่ระยะเวลา) ไม่นับ — เฉพาะวลีนี้ในคีย์นี้ · ตัวจับยังแดงกับ "ภายใน 3 วัน"/"within 3 days" (ตัวควบคุมด้านล่าง)
    // ORACLE-EDIT L1.5 b2 r1 (ผู้คุมอนุมัติ 23 ธ.ค. 2569): + คีย์ la.cancelUntil ("ยกเลิกภายในวันที่ {date}" = เส้นตายเป็นวันที่ ไม่ใช่ระยะเวลา) เฉพาะวลีเดียวกัน
    const dateDeadline = (rel0: string, k: string, s0: string) => (rel0 === "book" && (/^res\.depCancel\.deadline/.test(k) || k === "la.cancelUntil") ? s0.replace(/ภายในวันที่\s*\{date\}/g, "") : s0);
    const durHit = (rel0: string, k: string, s0: string) => { const p0 = dateDeadline(rel0, k, s0).replace(/\{[^{}]*\{[^{}]*\}[^{}]*\}/g, "").replace(/\{[^}]*\}/g, ""); return /ภายใน|\bwithin\b/i.test(p0) || /\d+\s*(วัน|ชั่วโมง|นาที|days?|hours?|minutes?)\b/i.test(p0); };
    ok(durHit("book", "res.depCancel.deadline", "ร้านจะคืนเงินภายใน 3 วัน") && durHit("book", "res.depCancel.deadline", "refund within 3 days") && !durHit("book", "res.depCancel.deadline", "ภายในวันที่ {date} ร้านจะคืน") && durHit("book", "res.other", "ภายในวันที่ {date}"), "ตัวควบคุม TX-3: ข้อยกเว้นวันที่ต้องแคบ และ \"ภายใน 3 วัน\" ยังแดง");
    ok(durHit("book", "la.cancelUntil", "ยกเลิกภายใน 3 วัน") && durHit("book", "la.cancelUntil", "Cancel within 3 days") && !durHit("book", "la.cancelUntil", "ยกเลิกภายในวันที่ {date} — คืน {pct}%") && durHit("book", "la.cancelRow", "ภายในวันที่ {date}"), "ตัวควบคุม TX-3 (la.cancelUntil): ข้อยกเว้นแคบ และ \"ภายใน 3 วัน\" ยังแดง");
    for (const [rel, a, b] of [["trips", fth, fen], ["book", bth, ben]] as const) {
      const base0 = Object.keys(flat(baseJson(`src/messages/th/${rel}.json`)));
      const a2Keys = (k: string) => rel === "trips" && k.startsWith("depCancel.") && fromT16a2Lane(ROOT, "src/messages/th/trips.json"); // ORACLE-EDIT T1.6a2 รอบ 3: คีย์ depCancel.* ใหม่ของ a2 (จอร้าน · ชื่อช่องทางยินยอม LINE ตามมติ A6 · ตรวจที่ t1.6 S-8) ไม่ใช่ข้อความของ W1.4b2
      // ORACLE-EDIT T1.9b รอบ 2 (ผู้เขียนข้อสอบ · มติ T1.9 รอบ 7 U3): ข้อห้ามคำ "LINE" ไม่ครอบคีย์ใต้ setup.* ของ T1.9 (§5 ให้พูดถึง LINE) — เฉพาะเมื่อข้อความเป็นของเลน T1.9 ในงบ (fromT19Lane)
      //   ยกเว้นเฉพาะคำ LINE · คำต้องห้ามอื่นยังตรวจคีย์ setup.* ตามเดิม · คีย์ใหม่นอก setup.* ที่มี LINE ยังแดง (ตัวควบคุมข้างล่าง)
      const t19Line = (k: string) => rel === "trips" && k.startsWith("setup.") && fromT19Lane(ROOT, "src/messages/th/trips.json");
      for (const k of Object.keys(a).filter((x) => !base0.includes(x) && !a2Keys(x))) for (const s of [a[k] ?? "", b[k] ?? ""]) bad.push(...tx3Issues(k, dateDeadline(rel, k, s), EXEMPT_DUR, t19Line(k))) /* รวม T1.9b + T1.6b2 (ผู้คุม 7 ธ.ค.): ข้อยกเว้น "ภายในวันที่ {date}" ของ res.depCancel.deadline* ผ่าน dateDeadline */;
    }
    // ตัวควบคุม U3: คีย์ใหม่นอก setup.* ที่มี LINE ⇒ แดง · คีย์ setup.* ที่มี LINE (ยกเว้น) ⇒ ไม่แดงเฉพาะ LINE แต่คำต้องห้ามอื่นยังแดง
    eq([tx3Issues("bk.newKey", "ส่งทาง LINE", [], false).length, tx3Issues("setup.line.none", "ยังไม่ได้ต่อ LINE", [], true).length, tx3Issues("setup.x", "LINE อัตโนมัติ", [], true).length, tx3Issues("bk.x", "ไม่มีคำห้าม", [], false).length], [1, 0, 1, 0], "ตัวควบคุม TX-3 (U3)");
    ok(bad.length === 0, bad.slice(0, 8).join(" · "));
  });
  await st("TX-4", "[code] คลังรหัสผิดพลาดของ b1 (ไล่จาก session/trips late-payment.ts: fail()/abort()/CapacityAbort INTEGRITY + moneyBookingGate/slipGate ของ money.ts) ⊆ ตาราง §4.7 · ทุกคีย์ของตารางมีข้อความ th/en เฉพาะ (ไม่ซ้ำ err.other / common.failed)", () => {
    const src = stripComments(git(["show", `session/trips:${MOD}late-payment.ts`])); const mon = stripComments(git(["show", `session/trips:${MOD}money.ts`])); ok(src && mon, "อ่าน b1 จาก session/trips ไม่ได้");
    const found = new Set<string>();
    for (const m of src.matchAll(/\b(?:fail|abort)\(\s*"([A-Z_]+)"(?:\s*,\s*"([A-Z_]+)")?/g)) found.add(m[2] ? `${m[1]}|${m[2]}` : `${m[1]}|`);
    for (const m of src.matchAll(/reason:\s*"([A-Z_]+)"/g)) found.add(`STATE_CONFLICT|${m[1]}`);
    const gate = (name: string) => mon.slice(Math.max(0, mon.indexOf(`function ${name}`)), mon.indexOf("\n}\n", mon.indexOf(`function ${name}`)));
    for (const g of ["moneyBookingGate", "slipGate"]) for (const m of gate(g).matchAll(/sellFail\(\s*"([A-Z_]+)"\s*,\s*\{\s*reason:\s*"([A-Z_]+)"/g)) found.add(`${m[1]}|${m[2]}`);
    ok(found.size >= 15, `คลังรหัสเล็กผิดปกติ (${found.size}) — ตัวไล่โค้ดพัง`);
    const reasons = new Set(ERR_TABLE.map((r) => r[1]).filter(Boolean) as string[]), codes = new Set(ERR_TABLE.filter((r) => !r[1]).map((r) => r[0]));
    const miss = [...found].filter((x) => { const [c, r] = x.split("|"); return r ? !reasons.has(r) : !codes.has(c ?? ""); }); ok(miss.length === 0, `b1 มีรหัสที่ตารางไม่ครอบ: ${miss.join(", ")}`);
    const bad: string[] = []; const generic = [tpl("th", P_ + "err.other"), tpl("th", "common.failed")];
    for (const [, , key] of ERR_TABLE) { if (!fth[key] || !fen[key]) bad.push(`${key} ขาด`); else if (key !== P_ + "err.other" && generic.includes(fth[key] as string)) bad.push(`${key} = ข้อความทั่วไป`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("TX-5", "[pure] ตัวแปลงรหัสผิดพลาด lateFailKeyOf (มติ K6 · booking-view-core) — ทุกแถวของตาราง §4.7 (ผลจำลองที่ message เป็นไทยของบริการ) + ผลจริงที่เก็บจาก AC (FORBIDDEN · VALIDATION · TENDER_NOT_ALLOWED · NOT_EXPIRED · STATE_CONFLICT สองแท็บ · IDEMPOTENCY_CONFLICT · REFERENCE_ALREADY_USED · SIBLING_BOOKING) ⇒ key ตรงคีย์ที่คาด · vars.code = siblingCode (SIBLING) · next ตรงคอลัมน์ทำต่อ L/R/T · ข้อความของคีย์มีทั้ง th/en (en ไม่มีอักษรไทย) · รหัสนอกชุด ⇒ err.other · ไม่ throw", () => {
    const f = bvc("lateFailKeyOf"); ok(typeof f === "function", "lateFailKeyOf ไม่ใช่ฟังก์ชัน");
    const rows: [Rec, string, Rec, string | null][] = [];
    for (const [code, reason, key, next] of ERR_TABLE) rows.push([{ ok: false, code, message: "ข้อความไทยของบริการ", ...(reason ? { details: { reason, ...(reason === "SIBLING_BOOKING" ? { siblingCode: "TR-QC-0001" } : {}) } } : {}) }, key, reason === "SIBLING_BOOKING" ? { code: "TR-QC-0001" } : {}, next]);
    const realMap: Record<string, string> = { FORBIDDEN: P_ + "err.FORBIDDEN", VALIDATION: P_ + "err.VALIDATION", TENDER_NOT_ALLOWED: P_ + "err.TENDER_NOT_ALLOWED", NOT_EXPIRED: P_ + "notYet", STATE_CONFLICT: P_ + "err.STATE_CONFLICT", IDEMPOTENCY_CONFLICT: P_ + "err.IDEMPOTENCY_CONFLICT", REFERENCE_ALREADY_USED: P_ + "err.REFERENCE_ALREADY_USED", SIBLING_BOOKING: P_ + "sibling" };
    const realMissing = Object.keys(realMap).filter((k) => !REAL_OUT[k]);
    for (const [k, key] of Object.entries(realMap)) if (REAL_OUT[k]) rows.push([REAL_OUT[k] as Rec, key, k === "SIBLING_BOOKING" ? { code: String(asRec((REAL_OUT[k] as Rec).details)?.siblingCode ?? "") } : {}, null]);
    const bad: string[] = [];
    for (const [out, key, vars, next] of rows) {
      let r: Rec | null = null; try { r = asRec((f as AnyFn)(out)); } catch (e) { bad.push(`throw ${fmt(out.code)}: ${errMsg(e)}`); continue; }
      const w = `${String(out.code)}/${String(asRec(out.details)?.reason ?? "")}`;
      if (r?.key !== key) { bad.push(`${w}: key ${fmt(r?.key)} ≠ ${key}`); continue; }
      for (const [vk, vv] of Object.entries(vars)) if (String(asRec(r.vars)?.[vk] ?? "") !== String(vv)) bad.push(`${w}: vars.${vk} ${fmt(asRec(r.vars)?.[vk])}`);
      if (next && r.next !== next) bad.push(`${w}: next ${fmt(r.next)} ≠ ${next}`);
      const thT = tpl("th", key, asRec(r.vars) ?? {}), enT = tpl("en", key, asRec(r.vars) ?? {});
      if (thT.startsWith("∅") || enT.startsWith("∅") || THAI.test(enT)) bad.push(`${w}: ข้อความ ${fmt([thT.slice(0, 30), enT.slice(0, 30)])}`);
    }
    ok(bad.length === 0, bad.slice(0, 6).join(" · ")); ok(realMissing.length === 0, `ผลจริงยังไม่ได้เก็บ (AC ไม่ผ่าน): ${realMissing.join(", ")}`);
  });
  groupLine("TX");

  // ═══════════════ CU หน้าลูกค้า ═══════════════
  console.log("\n── CU: หน้าลูกค้า my/[token] (server component · HTML ฝั่งเซิร์ฟเวอร์ = ใช้ได้เมื่อปิด JS) ──");
  const resLate = async (k: string, lang: "th" | "en" = "th") => { const h = await resHtml(B(k), lang); return { h, blk: byTestid(h, "book-res-late"), exp: byTestid(h, "book-res-expired") }; };
  await st("CU-1", "[page] RQ (QUOTED · ภาพ 25): book-res-late role=status อยู่ใน book-res-expired แทน book-res-expired-paid · หัว res.lateTitle · received = res.lateRefund (2,100) · status[data-status=QUOTED] = res.lateQuoted · ask = res.lateAsk มีเบอร์ร้าน + รหัสการจอง · ไม่มี book-res-expired-money · ไม่มีลิงก์ถือใหม่ (book-res-rehold) / ก้อนรอบเต็ม (book-full) · ไม่มีก้อนจัดการ (book-manage · book-refund-status) และเงื่อนไขการยกเลิกทั้งชุด (book-cancel · book-cancel-until) ตามมติ K4 (ตัวควบคุม PC-5)", async () => {
    const { h, blk, exp: ex } = await resLate("RQ"); const bad: string[] = []; const t = unent(blk);
    if (!blk) bad.push("ไม่มี book-res-late"); if (attrOf(blk, "role") !== "status") bad.push("role ไม่ใช่ status"); if (!ex.includes('data-testid="book-res-late"')) bad.push("ไม่อยู่ใน book-res-expired");
    if (has(h, "book-res-expired-paid")) bad.push("ยังมี book-res-expired-paid");
    if (!t.includes(btpl("th", "res.lateTitle"))) bad.push("หัว"); const rcv = unent(byTestid(blk, "book-res-late-received")); if (!rcv.includes(head(btpl("th", "res.lateRefund"))) || !rcv.includes("2,100")) bad.push(`received "${rcv}"`);
    const s = byTestid(blk, "book-res-late-status"); if (attrOf(s, "data-status") !== "QUOTED" || unent(s) !== norm(btpl("th", "res.lateQuoted"))) bad.push(`status "${unent(s)}"`);
    const ask = unent(byTestid(blk, "book-res-late-ask")); if (!ask.includes(head(btpl("th", "res.lateAsk"))) || !ask.includes(SHOP_PHONE) || !ask.includes(B("RQ").code)) bad.push(`ask "${ask}"`);
    for (const id of ["book-res-expired-money", "book-res-rehold", "book-full", "book-refund-status", "book-manage", "book-cancel", "book-cancel-until"]) if (has(h, id)) bad.push(`มี ${id}`); // K4: ซ่อนก้อนจัดการทั้งก้อน + เงื่อนไขการยกเลิกทั้งชุด
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("CU-2", "[page] RA (APPROVED) ⇒ status = res.lateApproved · received เดิม (lateRefund) · RD (DONE) ⇒ received = res.lateReceived (2,100) · status[data-status=DONE] = res.lateDone (2,100) · PNR (มีเงิน ไม่มีคำขอ) ⇒ res.lateReceived ไม่มีบรรทัดสถานะ", async () => {
    const bad: string[] = [];
    const a = (await resLate("RA")).blk; if (attrOf(byTestid(a, "book-res-late-status"), "data-status") !== "APPROVED" || unent(byTestid(a, "book-res-late-status")) !== norm(btpl("th", "res.lateApproved"))) bad.push(`RA "${unent(a).slice(0, 120)}"`);
    if (!unent(byTestid(a, "book-res-late-received")).includes(head(btpl("th", "res.lateRefund")))) bad.push("RA received");
    const d = (await resLate("RD")).blk; const dr = unent(byTestid(d, "book-res-late-received")), ds = byTestid(d, "book-res-late-status");
    if (!dr.includes(head(btpl("th", "res.lateReceived"))) || !dr.includes("2,100")) bad.push(`RD received "${dr}"`);
    if (attrOf(ds, "data-status") !== "DONE" || !unent(ds).includes(head(btpl("th", "res.lateDone"))) || !unent(ds).includes("2,100")) bad.push(`RD status "${unent(ds)}"`);
    const p = (await resLate("PNR")).blk; if (!unent(byTestid(p, "book-res-late-received")).includes(head(btpl("th", "res.lateReceived"))) || has(p, "book-res-late-status")) bad.push(`PNR "${unent(p).slice(0, 120)}"`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("CU-3", "[page] ภาษาอังกฤษ (?lang=en · 25 QUOTED อังกฤษ): ก้อน book-res-late ข้อความ en ของ lateTitle/lateQuoted · ไม่มีอักษรไทยในก้อน", async () => {
    const t = unent((await resLate("RQ", "en")).blk); const noShop = t.replace(`ทดสอบ W1.4b2 ${STAMP}`, ""); // ORACLE รอบ 2: ชื่อร้าน (ข้อมูลร้าน ไม่ใช่ข้อความระบบ) อยู่ใน {contact}
    ok(t.includes(btpl("en", "res.lateTitle")) && t.includes(btpl("en", "res.lateQuoted")) && !THAI.test(noShop), `en "${t.slice(0, 400)}"`);
  });
  await st("CU-4", "[page] ข้อมูลภายในไม่รั่ว: HTML ทั้งหน้าของ RQ/PU2 ไม่มีเลขอ้างอิงการโอน · id คำขอ · id ใบรับ · ชื่อพนักงาน (ผู้ทดสอบ …) · รหัสเหตุ (SOLD_OUT/PROMO_UNAVAILABLE) · ข้อความเหตุภายใน (\"โค้ดส่วนลดยืนยันไม่ได้\") · คำว่า LINE ในก้อน", async () => {
    const bad: string[] = [];
    for (const k of ["RQ", "PU2"]) {
      const h = await resHtml(B(k)); const rq = await curLate(B(k).id); const rc = (await lateRcv(B(k).id))[0];
      for (const [w, x] of [["เลขอ้างอิง", REF[k]], ["id คำขอ", rq?.id], ["id ใบรับ", rc?.id], ["ชื่อพนักงาน", "ผู้ทดสอบ"], ["รหัสเหตุ", "SOLD_OUT"], ["รหัสเหตุ", "PROMO_UNAVAILABLE"], ["เหตุภายใน", tpl("th", P_ + "reason.PROMO_UNAVAILABLE")]] as const) if (x && h.includes(String(x))) bad.push(`${k}: มี${w}`);
      if (/\bLINE\b/.test(unent(byTestid(h, "book-res-late")))) bad.push(`${k}: LINE ในก้อน`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("CU-5", "[page] ไม่มีปุ่ม/ฟอร์ม/ลิงก์ใหม่ (§7 · ใช้ได้เมื่อปิด JS): ก้อน book-res-late ไม่มี <form> <button> <input> onclick และไม่มีลิงก์ไปหน้าสินค้า (/t/) · ทั้งก้อนอยู่ใน HTML ที่เรนเดอร์ฝั่งเซิร์ฟเวอร์ (มีข้อความครบ 3 ส่วน)", async () => {
    const { blk } = await resLate("RQ"); ok(blk, "ไม่มีก้อน"); ok(!/<form\b|<button\b|<input\b|onclick/i.test(blk), "ก้อนมีองค์ประกอบโต้ตอบ"); ok(!/href="[^"]*\/t\//.test(blk), "ก้อนมีลิงก์ถือใหม่");
    for (const id of ["book-res-late-received", "book-res-late-status", "book-res-late-ask"]) ok(unent(byTestid(blk, id)), `ไม่มีข้อความ ${id}`);
  });
  await st("CU-6", "[page] ฟื้นแล้ว (LV) ⇒ หน้าจ่าย/วอเชอร์เดิม (book-pay หรือ book-voucher) ไม่มี book-res-late/book-res-expired · ร้านไม่มีช่องทางติดต่อ (NC · หน่วย uN) ⇒ ask = res.lateAskNoContact (มีรหัสการจอง ไม่มีชื่อร้านลอย) · E0 (ไม่มีเงิน) ⇒ ไม่มี book-res-late · res.expiredPaidHow ข้อความใหม่ (OQ76)", async () => {
    const bad: string[] = [];
    const lv = await resHtml(B("LV")); if (!(has(lv, "book-pay") || has(lv, "book-voucher")) || has(lv, "book-res-late") || has(lv, "book-res-expired")) bad.push("LV ไม่ใช่หน้าจ่าย");
    const nc = unent(byTestid((await resLate("NC")).blk, "book-res-late-ask")); if (nc !== norm(btpl("th", "res.lateAskNoContact", { code: B("NC").code }))) bad.push(`NC "${nc}"`);
    const e0 = await resHtml(B("E0")); if (has(e0, "book-res-late")) bad.push("E0 มีก้อน"); if (!unent(e0).includes(btpl("th", "res.expiredPaidHow"))) bad.push("E0 ไม่มี expiredPaidHow ใหม่");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("CU");

  // ═══════════════ L1 อนุมัติคำขอคืนเต็มที่ใบเสนอไม่สด (มติ L1 · ORACLE รอบ 3) ═══════════════
  console.log("\n── L1: คำขอคืนเต็มที่ QUOTED + version ขยับจากเหตุที่ไม่ใช่เงิน (ลบลูกค้า) ──");
  /** ลบลูกค้าผ่านตัวรับเหตุการณ์ลบของ CRM/สมาชิกจริง (onBookerPartyErased · แบบ qc-trips-w1.4b PR-6) ⇒ version ของการจองขยับ */
  const erase = async (b: Bk) => {
    const pid = (await bk(b.id)).bookerPartyId; ok(pid, `${b.key} ไม่มี bookerPartyId`); const v0 = num((await bk(b.id)).version);
    const r = await call("onBookerPartyErased", { tenantId: tA, payload: { partyId: pid } }); ok(num((await bk(b.id)).version) > v0, `ลบลูกค้า ${b.key} ไม่ขยับ version: ${fmt(r)}`);
  };
  const staleOf = async (b: Bk, rq: Rec | undefined) => num(asRec(rq?.computed)?.bookingVersion) !== num((await bk(b.id)).version);
  /** ฟอร์มที่เรนเดอร์จริงในลิ้นชัก ⇒ action จริง (นาฬิกาจริง) */
  const submitForm = async (tag: string, b: Bk, testid: string, action: string, patch: Record<string, string> = {}) => {
    const h = (await drawerAt(tag, b, new Date())).html; const f = byTestid(h, testid); ok(/^<form\b/.test(f), `${b.key}: ไม่มีฟอร์ม ${testid}`);
    const inp = { ...inputsOf(f), ...patch }; return { inp, r: await runAction(MACT.mod?.[action], tag, b.unit, [UNIT_SLUG[b.unit], inp]) };
  };
  const L1R: Record<string, string> = {}; // ผลทีละกรณีสำหรับรายงาน
  await st("L1-1", "[action] ตัวควบคุม (ทางอื่นไม่ถูกผ่อน): คำขอคืนตามตารางยกเลิกปกติ QS (หน่วยไม่อนุมัติเอง · QUOTED) → ลบลูกค้า (version ขยับ · ใบเสนอไม่สด) → decideTripRefundAction APPROVE (ส่ง expectedAmountSatang = ยอดของคำขอ) ⇒ STATE_CONFLICT STALE_QUOTE ตามเดิม · คำขอยัง QUOTED ยอดเดิม · ไม่มี APPROVED", async () => {
    const b = B("QS"); const rq = (await reqs(b.id))[0]; ok(rq?.status === "QUOTED", `QS ${fmt(rq?.status)} (ต้อง QUOTED)`); await erase(b); ok(await staleOf(b, rq), "ใบเสนอยังสด");
    const r = await runAction(MACT.mod?.decideTripRefundAction, "appr", uR, [UNIT_SLUG[uR], { requestId: rq?.id, decision: "APPROVE", expectedAmountSatang: String(rq?.amountSatang), idempotencyKey: `l1${hex(6)}` }]);
    L1R.control = fmt([r.code, asRec(r.details)?.reason]); codeR(r, "STATE_CONFLICT", "ทางตารางปกติ", "STALE_QUOTE");
    const a = (await reqs(b.id))[0]; eq([a?.status, num(a?.amountSatang)], ["QUOTED", num(rq?.amountSatang)], "คำขอไม่เปลี่ยน");
  });
  await st("L1-2", "[render+action] ป้าย LATE (QA · QUOTED 210,000) → ลบลูกค้า ⇒ คำขอยัง QUOTED (ไม่มีการอนุมัติเองจากตัวรับเหตุการณ์) และใบเสนอไม่สดจริง (computed.bookingVersion ≠ version — ก่อนแก้ L1 จุดนี้ได้ STALE_QUOTE ถาวร) · ผู้ไม่มีสิทธิ์อนุมัติ (use) ⇒ FORBIDDEN ไม่มีการเขียน · appr กดฟอร์มอนุมัติในลิ้นชัก (expectedAmountSatang = ยอดบนปุ่ม 210,000) ⇒ APPROVED 210,000 · บันทึกโอนคืนต่อด้วยฟอร์ม ⇒ DONE · refunded = paid", async () => {
    const b = B("QA"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED", `QA ${fmt(rq?.status)}`); await erase(b);
    eq((await curLate(b.id))?.status, "QUOTED", "หลังลบลูกค้า (ไม่มีคนกด)"); ok(await staleOf(b, rq), "ใบเสนอยังสด (ฟิกซ์เจอร์ไม่ได้สร้างอาการ)");
    const w0 = await writeCount(b); const nf = await runAction(MACT.mod?.decideTripRefundAction, "use", b.unit, [UNIT_SLUG[b.unit], { requestId: rq?.id, decision: "APPROVE", expectedAmountSatang: String(DEP1), idempotencyKey: `l1${hex(6)}` }]);
    ok(nf.ok !== true && (nf.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(nf.e ?? ""))), `use: ${fmt(nf)}`); eq(await writeCount(b), w0, "use ไม่มีการเขียน"); L1R.forbidden = String(nf.code ?? nf.e);
    const { inp, r } = await submitForm("appr", b, "trips-bk-late-approve", "decideTripRefundAction"); eq(inp.expectedAmountSatang, String(DEP1), "ยอดบนปุ่มในฟอร์ม");
    L1R.lateApprove = fmt([r.ok, r.code, asRec(r.details)?.reason]); ok(r.ok === true, `อนุมัติหลังลบลูกค้า: ${fmt(r)}`);
    const a = await curLate(b.id); eq([a?.status, num(a?.amountSatang)], ["APPROVED", DEP1], "APPROVED");
    const x = await submitForm("appr", b, "trips-bk-late-transfer", "executeTripRefundAction"); L1R.lateExecute = fmt([x.r.ok, x.r.code]); ok(x.r.ok === true, `โอนคืน: ${fmt(x.r)}`);
    const row = await bk(b.id); eq([(await curLate(b.id))?.status, num(row.refundedSatang), num(row.paidSatang)], ["DONE", DEP1, DEP1], "DONE");
  });
  await st("L1-3", "[render+action] QUOTE_CHANGED (QB): ลบลูกค้า + มีเงินก้อนใหม่ 50,000 เข้าหลังยื่น (แถวตรง: ใบรับ + paid) → ฟอร์มอนุมัติ (ยอดบนปุ่ม 210,000) ⇒ STATE_CONFLICT QUOTE_CHANGED details.amountSatang 260,000 · requestId = คำขอ · คำขอยัง QUOTED · ยอดในคำขอเป็น 260,000 · ใบเสนอสด (bookingVersion = version) · ไม่มีการเขียน APPROVED · เรนเดอร์ใหม่ปุ่ม/ฟอร์มยอด 260,000 ⇒ กดอีกครั้ง ⇒ APPROVED 260,000 ⇒ โอนคืน ⇒ DONE refunded 260,000", async () => {
    const b = B("QB"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED", `QB ${fmt(rq?.status)}`); await erase(b);
    await insertRow("TripMoneyEvent", { id: rid("tme"), tenantId: tA, unitId: uA, bookingId: b.id, kind: "RECEIVED", amountSatang: 50_000, vatSatang: 0, passThroughSatang: 0, dueId: null, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `rcv:qcrow:${hex(8)}:1`, reference: `QB2 ${hex(3)}`, createdAt: addMs(TL, 30 * MIN), updatedAt: addMs(TL, 30 * MIN) });
    await pool.query(`UPDATE "TripBooking" SET "paidSatang" = "paidSatang" + 50000, version = version + 1 WHERE id = $1`, [b.id]);
    const { inp, r } = await submitForm("appr", b, "trips-bk-late-approve", "decideTripRefundAction"); eq(inp.expectedAmountSatang, String(DEP1), "ยอดบนปุ่มเดิม");
    L1R.quoteChanged = fmt([r.code, asRec(r.details)?.reason, asRec(r.details)?.amountSatang]);
    codeR(r, "STATE_CONFLICT", "ยอดต่าง", "QUOTE_CHANGED"); eq([num(asRec(r.details)?.amountSatang), asRec(r.details)?.requestId], [DEP1 + 50_000, rq?.id], "details");
    const c = await curLate(b.id); eq([c?.id, c?.status, num(c?.amountSatang), await staleOf(b, c)], [rq?.id, "QUOTED", DEP1 + 50_000, false], "คำขออัปเดต · ยัง QUOTED");
    const again = await submitForm("appr", b, "trips-bk-late-approve", "decideTripRefundAction"); eq(again.inp.expectedAmountSatang, String(DEP1 + 50_000), "ยอดบนปุ่มใหม่");
    L1R.quoteChangedRetry = fmt([again.r.ok, again.r.code]); ok(again.r.ok === true, `กดอีกครั้ง: ${fmt(again.r)}`); eq([(await curLate(b.id))?.status, num((await curLate(b.id))?.amountSatang)], ["APPROVED", DEP1 + 50_000], "APPROVED");
    const x = await submitForm("appr", b, "trips-bk-late-transfer", "executeTripRefundAction"); ok(x.r.ok === true, `โอนคืน: ${fmt(x.r)}`);
    eq([(await curLate(b.id))?.status, num((await bk(b.id)).refundedSatang)], ["DONE", DEP1 + 50_000], "DONE");
  });
  await st("L1-4", "[render+action] ทางร้านยกเลิกรอบ (DX · คำขอ DEPARTURE_CANCEL QUOTED จากเงินเข้าหลังยกเลิก) อาการเดียวกัน: ลบลูกค้า ⇒ ยัง QUOTED · ใบเสนอไม่สด · ฟอร์ม trips-bk-depcancel-approve ส่ง expectedAmountSatang = ยอดบนปุ่ม · ส่งยอดผิด (+1) ⇒ QUOTE_CHANGED ยอดใหม่ = ยอดที่คิดจากใบรับ · ยัง QUOTED · ฟอร์มใหม่ (ยอดบนปุ่ม) ⇒ APPROVED", async () => {
    const b = B("DX"); const rq = (await reqs(b.id)).filter((x) => asRec(x.computed)?.path === "DEPARTURE_CANCEL").pop(); ok(rq?.status === "QUOTED", `DX ${fmt(rq?.status)} (ต้อง QUOTED · F1)`);
    await erase(b); eq((await reqRowOf(rq?.id)).status, "QUOTED", "หลังลบลูกค้า"); ok(await staleOf(b, rq), "ใบเสนอยังสด");
    const h = (await drawerAt("appr", b, new Date())).html; const f0 = inputsOf(byTestid(h, "trips-bk-depcancel-approve")); eq(f0.expectedAmountSatang, String(rq?.amountSatang), "ฟอร์มส่งยอดบนปุ่ม");
    const w = await submitForm("appr", b, "trips-bk-depcancel-approve", "decideTripRefundAction", { expectedAmountSatang: String(num(rq?.amountSatang) + 1) });
    L1R.depcancelChanged = fmt([w.r.code, asRec(w.r.details)?.reason, asRec(w.r.details)?.amountSatang]); codeR(w.r, "STATE_CONFLICT", "ยอดผิด", "QUOTE_CHANGED");
    const c = await reqRowOf(rq?.id); eq([c.status, num(asRec(w.r.details)?.amountSatang), num(c.amountSatang)], ["QUOTED", num(c.amountSatang), num(c.amountSatang)], "ยัง QUOTED · ยอดใหม่ตรงคำขอ");
    const ok2 = await submitForm("appr", b, "trips-bk-depcancel-approve", "decideTripRefundAction"); L1R.depcancelApprove = fmt([ok2.r.ok, ok2.r.code]); ok(ok2.r.ok === true, `อนุมัติ: ${fmt(ok2.r)}`);
    eq((await reqRowOf(rq?.id)).status, "APPROVED", "APPROVED");
  });
  groupLine("L1");

  // ═══════════════ N มติรอบ 4 (N1–N3 + ผู้ตรวจโค้ดเงิน · ORACLE รอบ 4) ═══════════════
  console.log("\n── N: ยอดบนปุ่มบังคับเสมอบนทางคืนเต็ม · สตริงว่าง · audit/event หลังคิดใหม่ ──");
  const decideAct = (tag: string, b: Bk, rqId: unknown, expected?: string) => runAction(MACT.mod?.decideTripRefundAction, tag, b.unit, [UNIT_SLUG[b.unit], { requestId: rqId, decision: "APPROVE", ...(expected === undefined ? {} : { expectedAmountSatang: expected }), idempotencyKey: `n${hex(6)}` }]);
  /** ภาพถ่ายสิ่งที่การอนุมัติอาจเขียน: แถวคำขอ (status amount computed updatedAt) · audit ที่ targetId = คำขอ · outbox ที่ payload.requestId = คำขอ */
  const reqSnap = async (id: unknown) => {
    const r = await reqRowOf(id); const au = num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2`, [tA, String(id)]))[0]?.n);
    const ob = num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND payload->>'requestId' = $2`, [tA, String(id)]).catch(() => [{ n: -1 }]))[0]?.n);
    return [r.status, num(r.amountSatang), JSON.stringify(r.computed), isoOf(r.updatedAt), au, ob];
  };
  const NR: Record<string, string> = {};
  await st("N-1", "[action] N1 ใบเสนอสดแต่ยอดบนปุ่มเก่า (แท็บค้าง): ทาง LATE (N1L) และทางร้านยกเลิกรอบ (N1D) — expectedAmountSatang = ยอด − 100 ⇒ STATE_CONFLICT QUOTE_CHANGED details.amountSatang = ยอดปัจจุบัน · แถวคำขอ/audit/event ไม่เปลี่ยน (ไม่มีการเขียนใด ๆ) · คำขอยัง QUOTED · ส่งยอดตรง ⇒ APPROVED · ตัวควบคุม: ทางตารางยกเลิกปกติ (N1S · สด) ส่งยอดผิดมาก็อนุมัติตามทางเดิม (ไม่อ่านช่องนี้)", async () => {
    const bad: string[] = [];
    for (const [k, path] of [["N1L", "LATE_PAYMENT"], ["N1D", "DEPARTURE_CANCEL"]] as const) {
      const b = B(k); const rq = (await reqs(b.id)).filter((x) => asRec(x.computed)?.path === path).pop(); if (rq?.status !== "QUOTED") { bad.push(`${k} ${fmt(rq?.status)}`); continue; }
      if (await staleOf(b, rq)) bad.push(`${k}: ใบเสนอไม่สด (ฟิกซ์เจอร์)`); const amt = num(rq.amountSatang); const s0 = await reqSnap(rq.id);
      const r = await decideAct("appr", b, rq.id, String(amt - 100)); NR[`${k}.stale-tab`] = fmt([r.code, asRec(r.details)?.reason, asRec(r.details)?.amountSatang]);
      if (!(r.ok === false && r.code === "STATE_CONFLICT" && asRec(r.details)?.reason === "QUOTE_CHANGED" && num(asRec(r.details)?.amountSatang) === amt)) bad.push(`${k} ยอดเก่า: ${fmt(r)}`);
      if (!isDeepStrictEqual(await reqSnap(rq.id), s0)) bad.push(`${k}: มีการเขียน ${fmt(await reqSnap(rq.id))} ≠ ${fmt(s0)}`);
      const r2 = await decideAct("appr", b, rq.id, String(amt)); NR[`${k}.exact`] = fmt([r2.ok, r2.code]); if (r2.ok !== true || (await reqRowOf(rq.id)).status !== "APPROVED") bad.push(`${k} ยอดตรง: ${fmt(r2)}`);
    }
    const sb = B("N1S"); const sq = (await reqs(sb.id))[0]; const r3 = await decideAct("appr", sb, sq?.id, String(num(sq?.amountSatang) + 12_345)); NR["N1S.ladder-wrong-amount"] = fmt([r3.ok, r3.code]);
    if (r3.ok !== true || (await reqRowOf(sq?.id)).status !== "APPROVED") bad.push(`ตัวควบคุมทางตารางปกติ: ${fmt(r3)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("N-2", "[action] N2 expectedAmountSatang เป็นสตริงว่าง = ไม่ได้ส่ง: คำขอ LATE สด (N2L) ⇒ APPROVED ยอดเต็ม (ไม่ได้ QUOTE_CHANGED ยอด 0) · ตัวควบคุม: \"0\" ⇒ QUOTE_CHANGED ไม่มีการเขียน", async () => {
    const b = B("N2L"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED", `N2L ${fmt(rq?.status)}`); const s0 = await reqSnap(rq?.id);
    const z = await decideAct("appr", b, rq?.id, "0"); codeR(z, "STATE_CONFLICT", "\"0\"", "QUOTE_CHANGED"); eq(await reqSnap(rq?.id), s0, "\"0\" ไม่มีการเขียน");
    const r = await decideAct("appr", b, rq?.id, ""); NR["N2L.empty"] = fmt([r.ok, r.code, asRec(r.details)?.reason]); ok(r.ok === true, `สตริงว่าง: ${fmt(r)}`);
    eq([(await reqRowOf(rq?.id)).status, num((await reqRowOf(rq?.id)).amountSatang)], ["APPROVED", DEP1], "APPROVED");
  });
  await st("N-3", "[db] N3 audit/event หลังคิดใหม่: QA (L1-2 · อนุมัติผ่านทางคิดใหม่ ยอดเท่า) ⇒ audit trips.refund.approve มี requotedFrom = gen เดิม · computed.gen ของคำขอ = requotedFrom + 1 · event trips.refund.approved ใช้ gen ใหม่ (คีย์ …:g<gen ใหม่>) · audit trips.refund.requote: QB (ยอดเปลี่ยน) changedFacts มี amount · DX (แค่ version · ส่งยอดผิด) มี bookingVersion ไม่มี amount ไม่มี moneyFacts (ORACLE รอบ 5 · Q5) · QB มี moneyFacts — สองกรณีต่างกัน · ไม่มีชื่อ/เบอร์ผู้จองใน audit/event ของคำขอเหล่านี้", async () => {
    const qa = B("QA"); const rq = await curLate(qa.id); ok(rq?.status === "DONE" || rq?.status === "APPROVED", `ต้องผ่าน L1-2 ก่อน (${fmt(rq?.status)})`);
    const ap = (await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.refund.approve' AND "targetId" = $2`, [tA, rq?.id]))[0]; const from = asRec(ap?.after)?.requotedFrom;
    ok(typeof from === "number", `audit อนุมัติไม่มี requotedFrom: ${fmt(ap?.after)}`); NR["QA.requotedFrom"] = String(from);
    const gen = num(asRec(rq?.computed)?.gen); eq(gen, num(from) + 1, "gen ใหม่ = requotedFrom + 1");
    const evk = (await q<Rec>(`SELECT "idempotencyKey" FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.refund.approved' AND payload->>'requestId' = $2`, [tA, rq?.id])).map((e) => String(e.idempotencyKey));
    eq(evk.map((k) => k.endsWith(`:g${gen}`)), [true], `event approved ${fmt(evk)}`);
    const cf = async (k: string, path: string) => { const id = (await reqs(B(k).id)).filter((x) => asRec(x.computed)?.path === path).pop()?.id; const a = await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.refund.requote' AND "targetId" = $2`, [tA, id]); return a.map((x) => String(asRec(x.after)?.changedFacts ?? "")); };
    const qb = await cf("QB", "LATE_PAYMENT"), dx = await cf("DX", "DEPARTURE_CANCEL"); NR["requote.QB"] = fmt(qb); NR["requote.DX"] = fmt(dx);
    ok(qb.length === 1 && qb[0]?.split(",").includes("amount"), `QB changedFacts ${fmt(qb)}`); ok(dx.length === 1 && dx[0]?.split(",").includes("bookingVersion") && !dx[0]?.split(",").includes("amount"), `DX changedFacts ${fmt(dx)}`);
    // ORACLE รอบ 5 · มติ Q5: แค่ version (DX ลบลูกค้าอย่างเดียว) ⇒ ไม่ติด moneyFacts (เดิมรอบ 4 บันทึกว่า DX ติด moneyFacts) · มีเงินก้อนใหม่ (QB) ⇒ ติด moneyFacts
    ok(!dx[0]?.split(",").includes("moneyFacts"), `DX (แค่ version) ติด moneyFacts: ${fmt(dx)} (มติ Q5)`); ok(qb[0]?.split(",").includes("moneyFacts"), `QB (เงินก้อนใหม่) ไม่ติด moneyFacts: ${fmt(qb)}`); ok(qb[0] !== dx[0], "สองกรณีเหมือนกัน");
    const bad: string[] = [];
    for (const k of ["QA", "QB", "DX"]) { const b = BK[k] as Bk; const ids = (await reqs(b.id)).map((x) => String(x.id));
      const txt = JSON.stringify([...(await q<Rec>(`SELECT after, before FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = ANY($2::text[])`, [tA, ids])), ...(await q<Rec>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1 AND payload->>'requestId' = ANY($2::text[])`, [tA, ids]))]);
      if (txt.includes(b.name) || txt.includes(b.phone)) bad.push(`${k}: มีชื่อ/เบอร์ผู้จอง`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("N-4", "[service] ผู้อนุมัติสองคนกดพร้อมกัน (Promise.all · appr + เจ้าของ · คำขอ LATE สด N2C) ⇒ APPROVED รายเดียว: สำเร็จ ≤ 1 ใหม่ (อีกรายเป็นผลพลาด/replay) · audit trips.refund.approve 1 แถว · event trips.refund.approved 1 แถว · ไม่มี deadlock/throw", async () => {
    const b = B("N2C"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED", `N2C ${fmt(rq?.status)}`); const at = addMs(TL, 40 * MIN);
    const one = (who: string) => call("decideTripRefund", staff({ unit: b.unit, now: at, who }), { requestId: rq?.id, decision: "APPROVE", expectedAmountSatang: DEP1, idempotencyKey: `nc${hex(6)}` });
    const rs = await Promise.all([one("appr"), one("oa")]); NR["N2C.concurrent"] = fmt(rs.map((r) => [r.ok, r.code, asRec(r.details)?.reason]));
    for (const r of rs) ok(r.ok !== "THROW" && !/40P01|deadlock/i.test(fmt(r)), `ผลแข่งกัน ${fmt(r)}`);
    const au = await q<Rec>(`SELECT id FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.refund.approve' AND "targetId" = $2`, [tA, rq?.id]);
    const ev = await q<Rec>(`SELECT id FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.refund.approved' AND payload->>'requestId' = $2`, [tA, rq?.id]);
    eq([(await reqRowOf(rq?.id)).status, au.length, ev.length, rs.filter((r) => r.ok === true && asRec(r.value)?.replayed !== true).length], ["APPROVED", 1, 1, 1], "APPROVED รายเดียว");
  });
  await st("N-5", "[service] คำขอ LATE ที่การจองไม่ใช่ EXPIRED แล้ว (N1R · แถวตรง: สถานะ PART_PAID + version + 1 ⇒ ใบเสนอไม่สด) ⇒ ไม่ถูกคิดใหม่: ผลพลาด (รายงานรหัสจริง · คาด STATE_CONFLICT NOT_REFUNDABLE_STATUS) · คำขอยัง QUOTED ไม่มีการเขียน (คืนสถานะการจองใน finally) · ตัวควบคุม: หลังคืนเป็น EXPIRED อนุมัติด้วยยอดบนปุ่ม ⇒ APPROVED", async () => {
    const b = B("N1R"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED", `N1R ${fmt(rq?.status)}`); const row0 = await bk(b.id);
    await pool.query(`UPDATE "TripBooking" SET status = 'PART_PAID', version = version + 1 WHERE id = $1`, [b.id]); let r: Rec = {}; const s0 = await reqSnap(rq?.id);
    try { r = await call("decideTripRefund", staff({ unit: b.unit, now: addMs(TL, 41 * MIN), who: "appr" }), { requestId: rq?.id, decision: "APPROVE", expectedAmountSatang: DEP1, idempotencyKey: `nr${hex(6)}` }); NR["N1R.revived"] = fmt([r.ok, r.code, asRec(r.details)?.reason]); eq(await reqSnap(rq?.id), s0, "ไม่มีการเขียน"); }
    finally { await pool.query(`UPDATE "TripBooking" SET status = $2 WHERE id = $1`, [b.id, row0.status]); }
    codeR(r, "STATE_CONFLICT", "ฟื้นแล้ว", "NOT_REFUNDABLE_STATUS");
    V(await call("decideTripRefund", staff({ unit: b.unit, now: addMs(TL, 42 * MIN), who: "appr" }), { requestId: rq?.id, decision: "APPROVE", expectedAmountSatang: DEP1, idempotencyKey: `nr${hex(6)}` }), "ตัวควบคุม EXPIRED");
  });
  await st("N-6", "[service] หลังอนุมัติแล้ว version ขยับอีก (ลบลูกค้าของ N1L ที่ APPROVED จาก N-1) ⇒ บันทึกโอนคืนยังผ่าน ⇒ DONE · refunded = paid", async () => {
    const b = B("N1L"); const rq = await curLate(b.id); ok(rq?.status === "APPROVED", `ต้องผ่าน N-1 ก่อน (${fmt(rq?.status)})`); await erase(b);
    const x = await call("executeTripRefund", staff({ unit: b.unit, now: addMs(TL, 45 * MIN), who: "appr" }), { requestId: rq?.id, idempotencyKey: `nx${hex(6)}` }); NR["N1L.execute-after-erase"] = fmt([x.ok, x.code, asRec(x.details)?.reason]);
    V(x, "โอนคืนหลังลบลูกค้า"); const row = await bk(b.id); eq([(await curLate(b.id))?.status, num(row.refundedSatang), num(row.paidSatang)], ["DONE", DEP1, DEP1], "DONE");
  });
  console.log(`     · ผลจริงกลุ่ม N: ${JSON.stringify(NR)}`);
  groupLine("N");

  // ═══════════════ LR มติ L2–L9 (ORACLE รอบ 3) ═══════════════
  console.log("\n── LR: มติ L2–L9 ──");
  await st("LR-1", "[pure+code] L2 lateAmountOf: 2,100 · 12,345.50 · 2100 · 2100.5 ⇒ สตางค์ถูก · 2100,00 · 1,2,3 · 21 00 · 2.100,00 · -5 · 0 · เลขไทย · ทศนิยม 3 ตำแหน่ง · ยอดเกิน INT4 ⇒ satang null · กล่องใช้ lateAmountOf · ตัวแปลงของกล่องรับเงินปกติ (parseAmountSatang) ตรง BASE ทุกไบต์ (ℹ️ scope: ส่วนนี้เป็นข้อมูล) · trips-late-over role=alert คีย์ overTotal อยู่ในกล่อง (พฤติกรรมเมื่อพิมพ์ = นักล่า)", async () => {
    const f = bvc("lateAmountOf"); ok(typeof f === "function", "ไม่มี lateAmountOf"); const g = (x: string) => asRec((f as AnyFn)(x))?.satang ?? null;
    eq(["2,100", "12,345.50", "2100", "2100.5"].map(g), [210_000, 1_234_550, 210_000, 210_050], "ผ่าน");
    const badIn = ["2100,00", "1,2,3", "21 00", "2.100,00", "-5", "0", "๒๑๐๐", "2100.505", "99999999999"]; const leak = badIn.filter((x) => g(x) !== null); ok(leak.length === 0, `ผ่านทั้งที่ผิด: ${fmt(leak.map((x) => [x, g(x)]))}`);
    const body = (txt: string) => { const i = txt.indexOf("export function parseAmountSatang"); return i < 0 ? "" : txt.slice(i, txt.indexOf("\n}\n", i)); };
    const now0 = body(read(MOD + "booking-view-core.ts")), base0 = body(git(["show", `${BASE}:${MOD}booking-view-core.ts`])); ok(now0, "ไม่มี parseAmountSatang"); await scopeInfo("LR-1", () => ok(now0 === base0, "parseAmountSatang ต่างจาก BASE")); // scope-cleanup: ส่วนเทียบ BASE เป็นข้อมูล
    const dlg = stripComments(read(F_DIALOG)); ok(/lateAmountOf/.test(dlg) && /data-testid="trips-late-over"[^>]*role="alert"|role="alert"[^>]*data-testid="trips-late-over"/.test(dlg) && /late\.overTotal/.test(dlg), "กล่องไม่มี lateAmountOf / trips-late-over role=alert / overTotal");
  });
  await st("LR-2", "[pure] L4 lateFailKeyOf: VALIDATION + เหตุนอกชุด (TOO_MANY_DUES) ⇒ err.other next L (ล็อก) · VALIDATION ที่มีแต่ fields ⇒ err.VALIDATION next R · VALIDATION SNAPSHOT_INVALID (ในชุด) ⇒ err.SNAPSHOT_INVALID L", () => {
    const f = bvc("lateFailKeyOf") as AnyFn; const k = (o: Rec) => { const r = asRec(f(o)) ?? {}; return [r.key, r.next]; };
    eq([k({ code: "VALIDATION", details: { reason: "TOO_MANY_DUES" } }), k({ code: "VALIDATION", details: { fields: ["amountSatang"] } }), k({ code: "VALIDATION", details: { reason: "SNAPSHOT_INVALID" } })],
      [[P_ + "err.other", "L"], [P_ + "err.VALIDATION", "R"], [P_ + "err.SNAPSHOT_INVALID", "L"]], "คีย์");
  });
  await st("LR-3", "[render] L5 trips-bk-late-idle[data-kind] ทุกแบบ: RQ (QUOTED) ผู้ lvl ⇒ needApprover · RA (APPROVED) ผู้ use ⇒ needExecutor · RA แถวตรงเป็น FAILED (เจ้าของ · ไม่มีปุ่ม) ⇒ noAction (คืนสถานะใน finally) · ข้อความตรงคีย์ th · ตัวควบคุม: เจ้าของบน RQ (มีฟอร์ม) และ RD (DONE) ไม่มี idle", async () => {
    const kind = async (tag: string, k: string) => { const h = (await drawerAt(tag, B(k), NV)).html; const e = byTestid(h, "trips-bk-late-idle"); return [attrOf(e, "data-kind"), unent(e)]; };
    eq(await kind("lvl", "RQ"), ["needApprover", tpl("th", P_ + "needApprover")], "needApprover"); eq(await kind("use", "RA"), ["needExecutor", tpl("th", P_ + "needExecutor")], "needExecutor");
    eq([(await kind("oa", "RQ"))[0], (await kind("lvl", "RD"))[0]], [null, null], "ตัวควบคุม");
    const ra = await curLate(B("RA").id); await pool.query(`UPDATE "TripRefundRequest" SET status = 'FAILED' WHERE id = $1`, [ra?.id]);
    try { eq(await kind("oa", "RA"), ["noAction", tpl("th", P_ + "noAction")], "noAction"); } finally { await pool.query(`UPDATE "TripRefundRequest" SET status = 'APPROVED' WHERE id = $1`, [ra?.id]); }
  });
  await st("LR-4", "[render] L6 dueNowSatang ไม่มีค่า (INT4 · VM ของ RV ที่แก้ช่องนี้) ⇒ กล่องไม่มีบรรทัด dueNow/dueNowNoGrace และไม่มี \"21,474,836.47\" · ตัวควบคุม: VM จริงมีบรรทัด dueNowNoGrace", async () => {
    const vm = await detail("oa", B("RV"), NV); const lead = head(tpl("th", P_ + "dueNowNoGrace"));
    const h0 = render(dialogComp(), { unitSlug: UNIT_SLUG[uA], vm, onClose: () => undefined }); ok(unent(h0).includes(lead), "ตัวควบคุมไม่มีบรรทัด dueNow");
    const vm2 = { ...vm, late: { ...(asRec(vm.late) ?? {}), dueNowSatang: INT4 } }; const t = unent(render(dialogComp(), { unitSlug: UNIT_SLUG[uA], vm: vm2, onClose: () => undefined }));
    ok(!t.includes("21,474,836.47") && !t.includes(lead), `ยังมีบรรทัด dueNow: "${t.slice(0, 200)}"`);
  });
  await st("LR-5", "[vm+db] L7 เงินสดรายวัน: คิวรี audit ของ trips.booking.late_payment มีขอบบนของเวลา (มีเงื่อนไข createdAt < …) · ผู้กดไม่มีชื่อ (NN · ผู้ใช้ name ว่าง) ⇒ actorName null ไม่ใช่ส่วนหน้าอีเมล · ผู้กดมีชื่อ ⇒ ชื่อ · พิมพ์จำนวน SQL ของลิ้นชัก RQ (เทียบ 47 ของรอบ 2) และเงินสดรายวัน", async () => {
    const m = await measure(() => cashVM("oa", DAY_TL, NV)); const au = m.sql.filter((x) => /"AuditLog"/.test(x));
    ok(au.length >= 1, "ไม่พบคิวรี AuditLog"); ok(au.every((x) => /"createdAt"\s*</.test(x) && /"createdAt"\s*>=/.test(x)), `คิวรี audit ไม่มีขอบบน/ล่าง: ${au.map((x) => x.slice(0, 200)).join(" | ")}`);
    const it = asArr(asRec(asRec(m.r)?.late)?.items).find((i) => i.bookingId === B("NN").id); ok(it, "ไม่มีรายการของ NN"); const local = `${EMAIL_PREFIX}nn-${STAMP}`;
    ok(it?.actorName === null || it?.actorName === undefined, `NN actorName ${fmt(it?.actorName)} (ต้อง null · ไม่ใช่ ${local})`);
    const d = await measure(() => detail("oa", B("RQ"), NV)); console.log(`     · SQL ลิ้นชัก RQ ${d.n} (รอบ 2: 47) · เงินสดรายวัน ${m.n} (late ${asArr(asRec(asRec(m.r)?.late)?.items).length} รายการ)`);
  });
  await st("LR-6", "[vm+render] L8 เกินเพดาน: วัน 2020-02-02 แถวตรง 101 ใบรับ rcv:late: (กลุ่มละใบ · การจอง VMRO · ลบ + คืน paid ใน finally) ⇒ late.count 101 · items ≤ 100 · truncated true · จอมี trips-cash-late-truncated role=status ข้อความ lateShown {shown, total} · ตัวควบคุม: วันของ TL ไม่มี trips-cash-late-truncated · พิมพ์จำนวน SQL", async () => {
    const b = B("VMRO"); const at = BKK("2020-02-02", "10:00"); const tag = `w14b2trc${hex(3)}`;
    await pool.query(`INSERT INTO "TripMoneyEvent" ("id", "tenantId", "unitId", "bookingId", "kind", "amountSatang", "vatSatang", "passThroughSatang", "dueId", "tender", "postingStatus", "postingAttempts", "idempotencyKey", "reference", "createdAt", "updatedAt")
      SELECT $5 || g, $1, $2, $3, 'RECEIVED', 1000, 0, 0, NULL, 'TRANSFER', 'UNPOSTED', 0, 'rcv:late:' || md5($5 || g) || ':1', 'TRC ' || $5 || g, $4::timestamp + (g || ' seconds')::interval, $4::timestamp FROM generate_series(1, 101) g`, [tA, uA, b.id, at, tag]);
    await pool.query(`UPDATE "TripBooking" SET "paidSatang" = "paidSatang" + 101000 WHERE id = $1`, [b.id]);
    try {
      const m = await measure(() => cashVM("oa", "2020-02-02", NV)); const l = asRec(asRec(m.r)?.late) ?? {}; const n = asArr(l.items).length;
      eq([l.count, n <= 100, l.truncated], [101, true, true], "เพดาน"); const h = cashOf(asRec(m.r) ?? {}); const tr = byTestid(h, "trips-cash-late-truncated");
      ok(attrOf(tr, "role") === "status" && unent(tr) === norm(tpl("th", "bookings.cash.lateShown", { shown: n, total: 101 })), `ข้อความ "${unent(tr)}"`);
      ok(!has(cashOf(await cashVM("oa", DAY_TL, NV)), "trips-cash-late-truncated"), "วันปกติมี truncated"); console.log(`     · SQL เงินสดรายวัน 101 รายการ late: ${m.n}`);
    } finally { await pool.query(`DELETE FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND id LIKE $2`, [b.id, `${tag}%`]); await pool.query(`UPDATE "TripBooking" SET "paidSatang" = "paidSatang" - 101000 WHERE id = $1`, [b.id]); }
  });
  await st("LR-7", "[render+code] L9: trips-late-predict มี aria-live=\"polite\" · ช่องซ่อน <input type=hidden name=reference> + ช่องที่มองเห็น referenceText · ช่องยอด/เลขอ้างอิงผูก aria-describedby กับ trips-late-amount-error / trips-late-reference-error (โค้ด — เมื่อมีข้อผิดพลาดเป็นของนักล่า) · หัวสรุปใช้ summaryLead (L10)", async () => {
    const { html } = await dialogAt("oa", B("RV"), NV); const bad: string[] = [];
    if (attrOf(byTestid(html, "trips-late-predict"), "aria-live") !== "polite") bad.push("predict ไม่มี aria-live=polite");
    if (!/<input\b(?=[^>]*\stype="hidden")(?=[^>]*\sname="reference")[^>]*>/.test(html)) bad.push("ไม่มีช่องซ่อน reference"); if (attrOf(byTestid(html, "trips-late-reference"), "name") !== "referenceText") bad.push("ช่องที่มองเห็นไม่ใช่ referenceText");
    const dlg = stripComments(read(F_DIALOG)); for (const id of ["trips-late-amount-error", "trips-late-reference-error"]) if (!new RegExp(`aria-describedby=\\{[^}]*"${id}"`).test(dlg)) bad.push(`ไม่ผูก aria-describedby ${id}`);
    if (!unent(byTestid(html, "trips-late-summary")).includes(tpl("th", P_ + "summaryLead", { seats: 2 }))) bad.push("ไม่มี summaryLead");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("LR");

  // ═══════════════ R5 มติผู้คุม รอบ 5 (Q1–Q7 · ORACLE รอบ 5 · เขียนจากมติ — Q4 เป็นฉากภาพของผู้คุม) ═══════════════
  console.log("\n── R5: มติรอบ 5 (Q1 แพ้การแข่งหลังอีกแท็บฟื้น · Q2 โฟกัส [โค้ด] · Q3 หน้าลูกค้า · Q5 audit คิดใหม่ · Q6 เงินสดวันเก่า · Q7 ป้ายไม่ตัด [โค้ด]) ──");
  const Q1_TH = "การจองนี้ถูกยืนยันแล้วจากอีกหน้าจอ — ปิดกล่องแล้วเปิดดูการจองใหม่"; // ข้อความของมติ Q1 ตรงตัว
  const FORBID = (s: string): string[] => { const out: string[] = []; const plain = s.replace(/\{[^{}]*\{[^{}]*\}[^{}]*\}/g, "").replace(/\{[^}]*\}/g, "");
    if (/อัตโนมัติ|automatic/i.test(s)) out.push("อัตโนมัติ"); if (/ทันที|immediately/i.test(s)) out.push("ทันที"); if (/ระบบคืนเงิน/.test(s)) out.push("ระบบคืนเงิน"); if (/\bLINE\b/.test(s)) out.push("LINE"); if (/เหตุภายนอก/.test(s)) out.push("เหตุภายนอก");
    if (/ภายใน|\bwithin\b/i.test(plain) || /\d+\s*(วัน|ชั่วโมง|นาที|days?|hours?|minutes?)\b/i.test(plain)) out.push("ระยะเวลา"); return out; };
  const R5R: Record<string, string> = {};
  await st("R5-1", "[pure+code] Q1 lateFailKeyOf(fail, สภาพตอนเปิด): STATE_CONFLICT NOT_EXPIRED + READY ⇒ bookings.late.revivedElsewhere next L (ล็อก) · + NOT_EXPIRED_YET / ไม่ระบุ ⇒ notYet next T (เดิม) · ตัวควบคุม: รหัสอื่นกับ READY ไม่เปลี่ยน (STATE_CONFLICT ไม่มีเหตุ ⇒ err.STATE_CONFLICT L · BUSY ⇒ err.BUSY T · SIBLING ⇒ sibling R) · ข้อความ th = มติตรงตัว · en มี ไม่มีอักษรไทย ไม่มีคำต้องห้าม · กล่องส่งสภาพตอนเปิดเป็นอาร์กิวเมนต์ที่ 2", () => {
    const f = bvc("lateFailKeyOf") as AnyFn; const k = (o: Rec, s?: string) => { const r = asRec(s === undefined ? f(o) : f(o, s)) ?? {}; return [r.key, r.next]; };
    const ne = { ok: false, code: "STATE_CONFLICT", message: "ข้อความไทยของบริการ", details: { reason: "NOT_EXPIRED" } };
    eq([k(ne, "READY"), k(ne, "NOT_EXPIRED_YET"), k(ne)], [[P_ + "revivedElsewhere", "L"], [P_ + "notYet", "T"], [P_ + "notYet", "T"]], "NOT_EXPIRED ตามสภาพตอนเปิด");
    eq([k({ code: "STATE_CONFLICT" }, "READY"), k({ code: "BUSY" }, "READY"), k({ code: "STATE_CONFLICT", details: { reason: "SIBLING_BOOKING", siblingCode: "X" } }, "READY")], [[P_ + "err.STATE_CONFLICT", "L"], [P_ + "err.BUSY", "T"], [P_ + "sibling", "R"]], "ตัวควบคุมรหัสอื่น");
    const th0 = fth[P_ + "revivedElsewhere"] ?? "", en0 = fen[P_ + "revivedElsewhere"] ?? "";
    eq(norm(th0), Q1_TH, "ข้อความ th"); ok(en0 && !THAI.test(en0) && en0 !== th0, `en "${en0}"`); const fb = [...FORBID(th0), ...FORBID(en0)]; ok(fb.length === 0, `คำต้องห้าม ${fb.join(",")}`);
    ok(/lateFailKeyOf\(\s*[\w.]+\s*,\s*[\w.?]+\s*\)/.test(stripComments(read(F_DIALOG))), "กล่องไม่ส่งสภาพตอนเปิดให้ lateFailKeyOf (อาร์กิวเมนต์ที่ 2)");
  });
  await st("R5-2", "[render+action] Q1 เส้นจริง (Q1R · หมดเวลาในรอบที่ยังว่าง): เรนเดอร์กล่องสองชุด (สองแท็บ · สภาพ READY ทั้งคู่ · กุญแจต่างกัน) → ชุดแรกส่งผ่าน acceptLatePaymentAction ⇒ REVIVED → ชุดที่สองส่ง (เลขอ้างอิงใหม่) ⇒ STATE_CONFLICT NOT_EXPIRED จาก action จริง · ไม่มีการเขียน · ใบรับ rcv:late: ใบเดียว · ตัวแปลงกับสภาพตอนเปิด (READY) ⇒ revivedElsewhere ล็อก · ตัวควบคุม: ผลเดียวกันไม่ส่งสภาพ ⇒ notYet · NY (เปิดมาเป็นยังไม่ถูกปิด) ผลจริง NOT_EXPIRED + สภาพของ NY ⇒ notYet T", async () => {
    const b = B("Q1R"); const t1 = await dialogAt("use", b, new Date()), t2 = await dialogAt("use", b, new Date()); const s1 = String(asRec(t1.vm.late)?.state), s2 = String(asRec(t2.vm.late)?.state);
    eq([s1, s2], ["READY", "READY"], "สภาพตอนเปิดของสองแท็บ"); const f1 = dialogFields(t1.html), f2 = dialogFields(t2.html); ok(f1.idempotencyKey && f1.idempotencyKey !== f2.idempotencyKey && f1.expectedVersion === f2.expectedVersion, `กุญแจ/version ${fmt([f1, f2])}`);
    const v1 = V(await lateAction("use", b, { ...f1, amountSatang: String(DEP1), tender: "TRANSFER", reference: `Q1A ${hex(3)}` }), "แท็บแรก"); eq([v1.outcome, (await bk(b.id)).status], ["REVIVED", "PART_PAID"], "แท็บแรกฟื้น");
    const w1 = await writeCount(b); const r2 = await lateAction("use", b, { ...f2, amountSatang: String(DEP1), tender: "TRANSFER", reference: `Q1B ${hex(3)}` }); R5R["Q1R.tab2"] = fmt([r2.ok, r2.code, asRec(r2.details)?.reason]);
    codeR(r2, "STATE_CONFLICT", "แท็บที่สอง (หลังอีกแท็บฟื้น)", "NOT_EXPIRED"); eq([await writeCount(b), (await lateRcv(b.id)).length], [w1, 1], "ไม่มีการเขียน · ใบรับเดียว");
    const f = bvc("lateFailKeyOf") as AnyFn; const kk = (o: Rec, s?: string) => { const r = asRec(s === undefined ? f(o) : f(o, s)) ?? {}; return [r.key, r.next]; };
    eq([kk(r2, s2), kk(r2)], [[P_ + "revivedElsewhere", "L"], [P_ + "notYet", "T"]], "ตัวแปลงกับผลจริง");
    const nyS = String(asRec((await detail("oa", B("NY"), addMs(RNOW, -HOUR))).late)?.state); ok(nyS !== "READY", `NY เปิดมาเป็น ${nyS}`); ok(REAL_OUT.NOT_EXPIRED, "ไม่มีผลจริงของ NY (AC-7)");
    eq(kk(REAL_OUT.NOT_EXPIRED as Rec, nyS), [P_ + "notYet", "T"], "NY");
  });
  await st("R5-3", "[code+render] Q2 (ระดับโค้ด/DOM — พฤติกรรมโฟกัสจริงเป็นของนักล่า): ช่องยอด trips-late-amount ไม่ใช่ช่องซ่อน มี ref และมีการเรียก <ref>.current?.focus() · ก้อน trips-late-result และ trips-late-error มี tabIndex={-1} และ ref ที่ถูกใช้ (โฟกัสได้) · ตัวควบคุม: กล่อง RV ที่เรนเดอร์มีช่องยอดที่มองเห็น (type ไม่ใช่ hidden)", async () => {
    const src = stripComments(read(F_DIALOG)); const bad: string[] = [];
    const tagOf = (id: string) => (new RegExp(`<\\w+\\b[^<>]*data-testid="${id}"[^<>]*>`).exec(src)?.[0] ?? "");
    const am = tagOf("trips-late-amount"); const amRef = /\sref=\{(\w+)\}/.exec(am)?.[1];
    if (!am) bad.push("ไม่พบช่องยอด"); else if (/type="hidden"/.test(am)) bad.push("ช่องยอดเป็นช่องซ่อน");
    if (!amRef) bad.push("ช่องยอดไม่มี ref"); else if (!new RegExp(`\\b${amRef}\\.current\\??\\.focus\\(`).test(src)) bad.push(`ไม่มี ${amRef}.current?.focus()`);
    for (const id of ["trips-late-result", "trips-late-error"]) { const tg = tagOf(id); const rf = /\sref=\{(\w+)\}/.exec(tg)?.[1];
      if (!tg) { bad.push(`ไม่พบ ${id}`); continue; } if (!/\stabIndex=\{-1\}/.test(tg)) bad.push(`${id} ไม่มี tabIndex={-1}`);
      if (!rf) bad.push(`${id} ไม่มี ref`); else if ((src.match(new RegExp(`\\b${rf}\\b`, "g")) ?? []).length < 3) bad.push(`${id} ref ${rf} ไม่ถูกใช้โฟกัส`); }
    const h = (await dialogAt("oa", B("RV"), NV)).html; const ai = byTestid(h, "trips-late-amount"); if (!ai || /\stype="hidden"/.test(ai)) bad.push(`กล่อง RV ช่องยอด ${ai.slice(0, 80)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("R5-4", "[page] Q3 (ภาพ 25): หน้าลูกค้าที่มีก้อน book-res-late ไม่มีบรรทัด book-res-expired-now ทั้งรอบเต็ม (RQ) และรอบว่าง (Q3V · SHORT) · ตัวควบคุม: การจองหมดเวลาที่ไม่มีเงินหลังหมดเวลายังมีบรรทัดนี้ — รอบว่าง (E0) และรอบเต็ม (Q3E · data-state FULL)", async () => {
    const bad: string[] = [];
    for (const k of ["RQ", "Q3V"]) { const h = await resHtml(B(k)); if (!has(h, "book-res-late")) bad.push(`${k}: ไม่มี book-res-late (ฟิกซ์เจอร์)`); if (has(h, "book-res-expired-now")) bad.push(`${k}: มี book-res-expired-now "${unent(byTestid(h, "book-res-expired-now"))}"`); }
    for (const [k, st0] of [["E0", null], ["Q3E", "FULL"]] as const) { const h = await resHtml(B(k)); const n = byTestid(h, "book-res-expired-now");
      if (has(h, "book-res-late")) bad.push(`${k}: มี book-res-late`); if (!n) bad.push(`ตัวควบคุม ${k}: ไม่มี book-res-expired-now`); else if (st0 && attrOf(n, "data-state") !== st0) bad.push(`ตัวควบคุม ${k}: data-state ${attrOf(n, "data-state")}`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("R5-5", "[action+db] Q5 audit trips.refund.requote: คำขอ LATE (Q5L · QUOTED 210,000) → ลบลูกค้าอย่างเดียว (ไม่มีเงินก้อนใหม่) → ฟอร์มอนุมัติส่งยอดผิด (+1) ⇒ QUOTE_CHANGED ยอดเดิม 210,000 → audit requote changedFacts = bookingVersion เท่านั้น (ไม่มี moneyFacts · ไม่มี amount) → กดด้วยยอดบนปุ่ม ⇒ APPROVED 210,000 (ยอด/การอนุมัติไม่เปลี่ยน) · ตัวควบคุม: QB (เงินก้อนใหม่ · L1-3) changedFacts มี amount และ moneyFacts", async () => {
    const b = B("Q5L"); const rq = await curLate(b.id); ok(rq?.status === "QUOTED" && num(rq?.amountSatang) === DEP1, `Q5L ${fmt([rq?.status, rq?.amountSatang])}`); const e0 = (await evs(b.id)).length;
    await erase(b); ok(await staleOf(b, rq), "ใบเสนอยังสด"); eq((await evs(b.id)).length, e0, "ลบลูกค้าไม่เพิ่มเงิน");
    const w = await submitForm("appr", b, "trips-bk-late-approve", "decideTripRefundAction", { expectedAmountSatang: String(DEP1 + 1) }); R5R["Q5L.wrong"] = fmt([w.r.code, asRec(w.r.details)?.reason, asRec(w.r.details)?.amountSatang]);
    codeR(w.r, "STATE_CONFLICT", "ยอดผิด", "QUOTE_CHANGED"); eq([num(asRec(w.r.details)?.amountSatang), (await reqRowOf(rq?.id)).status, num((await reqRowOf(rq?.id)).amountSatang)], [DEP1, "QUOTED", DEP1], "ยอดเดิม · ยัง QUOTED");
    const au = (await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.refund.requote' AND "targetId" = $2`, [tA, rq?.id])).map((x) => String(asRec(x.after)?.changedFacts ?? "")); R5R["Q5L.changedFacts"] = fmt(au);
    eq(au.map((x) => x.split(",").filter(Boolean).sort()), [["bookingVersion"]], "changedFacts (แค่ version)");
    const okA = await submitForm("appr", b, "trips-bk-late-approve", "decideTripRefundAction"); eq(okA.inp.expectedAmountSatang, String(DEP1), "ยอดบนปุ่ม"); ok(okA.r.ok === true, `อนุมัติ: ${fmt(okA.r)}`);
    eq([(await reqRowOf(rq?.id)).status, num((await reqRowOf(rq?.id)).amountSatang)], ["APPROVED", DEP1], "APPROVED ยอดเดิม");
    const qbId = (await lateReqs(B("QB").id)).pop()?.id; const qb = (await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.refund.requote' AND "targetId" = $2`, [tA, qbId])).map((x) => String(asRec(x.after)?.changedFacts ?? "").split(","));
    ok(qb.length === 1 && qb[0]?.includes("amount") && qb[0]?.includes("moneyFacts"), `ตัวควบคุม QB ${fmt(qb)}`);
  });
  await st("R5-6", "[vm+render] Q6 เงินสดรายวัน ส่วนรับเงินหลังหมดเวลา: วันเก่า (วันของ PRV · ดู ณ NV) ⇒ trips-cash-late-total ใช้ lateTotalPast (th \"…(อยู่ในยอดรับของวันนั้นแล้ว)\" ไม่มี \"ของวันนี้\" · en \"that day's\" ไม่มี \"today's\" · ไม่มีอักษรไทย) · วันนี้ (วันของ TL ดู ณ TL · unit.today = วันนั้น) ⇒ lateTotal เดิม (th \"ของวันนี้\" · en \"today's\") · ทั้งสองมี \"{n} รายการ\" + ยอดรวม", async () => {
    const dayP = ymdBkk(addMs(TL, -DAY)); const bad: string[] = [];
    const chk = async (day: string, now: Date, past: boolean) => {
      const vm = await cashVM("oa", day, now); const l = asRec(vm.late) ?? {}; const n = num(l.count), sum = num(l.sumSatang);
      if (n < 1) { bad.push(`${day}: ไม่มีรายการ (ฟิกซ์เจอร์)`); return; }
      if (past === (String(asRec(vm.unit)?.today) === day)) bad.push(`${day}: unit.today ${fmt(asRec(vm.unit)?.today)} (ฟิกซ์เจอร์)`);
      const th1 = unent(byTestid(cashOf(vm), "trips-cash-late-total")), en1 = unent(byTestid(cashOf(vm, "en"), "trips-cash-late-total"));
      const want = norm(tpl("th", past ? "bookings.cash.lateTotalPast" : "bookings.cash.lateTotal", { n, amount: "" }).replace(/รวม\s+\(/, "รวม ("));
      const tail = past ? "(อยู่ในยอดรับของวันนั้นแล้ว)" : "(อยู่ในยอดรับของวันนี้แล้ว)";
      if (!th1.includes(`${n} รายการ`) || !th1.includes(baht(sum)) || !th1.endsWith(tail) || (past && th1.includes("ของวันนี้"))) bad.push(`${day} th "${th1}" (คาดท้าย ${tail} · แม่แบบ ${want})`);
      if (THAI.test(en1) || !en1.includes(baht(sum)) || !en1.includes(past ? "already in that day's received total" : "already in today's received total") || (past && /today/i.test(en1))) bad.push(`${day} en "${en1}"`);
    };
    await chk(dayP, NV, true); await chk(DAY_TL, TL, false);
    ok(norm(tpl("th", "bookings.cash.lateTotalPast")).endsWith("(อยู่ในยอดรับของวันนั้นแล้ว)"), `คีย์ lateTotalPast th "${tpl("th", "bookings.cash.lateTotalPast")}"`);
    const fb = [...FORBID(fth["bookings.cash.lateTotalPast"] ?? ""), ...FORBID(fen["bookings.cash.lateTotalPast"] ?? "")]; if (fb.length) bad.push(`คำต้องห้าม ${fb.join(",")}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("R5-7", "[render+code] Q7 → มติ R2 (ORACLE รอบ 6 · ระดับโค้ด/เรนเดอร์ — ความกว้างตารางจริงที่ 1024/1280/1440 เป็นของผู้คุมบนเบราว์เซอร์): ป้าย alert LATE_REFUND (BookingBadge) — ไทย: องค์ประกอบข้อความไม่ตัดบรรทัดตั้งแต่ 1280 (xl:whitespace-nowrap หรือ min-[1280px]:whitespace-nowrap) · อังกฤษ: ไม่มี nowrap ทุกเบรกพอยต์ (ตัดที่ช่องว่างได้) · ทุกภาษา: ไม่มี nowrap ที่เบรกพอยต์ต่ำกว่า xl (ไม่มี md:/lg:/sm:whitespace-nowrap ⇒ จอ 1024 ไม่กว้างกว่าก่อน Q7) ไม่มี whitespace-nowrap/truncate ไร้เงื่อนไข · ข้อความตรงคีย์ th/en · ตัวควบคุม: ป้าย EXPIRED ธรรมดาเรนเดอร์ได้", () => {
    const Badge = PARTS.mod?.BookingBadge; const bad: string[] = [];
    const classesOf = (lang: "th" | "en") => {
      const h = render(Badge, { row: { badge: { kind: "LATE_REFUND", shape: "alert" }, hold: null, status: "EXPIRED" }, today: ymdBkk(RNOW), "data-testid": "qc-badge" }, lang);
      const label = tpl(lang, "bookings.attention.LATE_REFUND"); const el = [...h.matchAll(/<(\w+)\b([^>]*)>([^<]*)<\/\1>/g)].find((m) => norm(decode(m[3] ?? "")) === norm(label));
      if (!el) { bad.push(`${lang}: ไม่พบองค์ประกอบข้อความ "${label}" ใน ${h.slice(0, 200)}`); return null; }
      const cls = (/\sclass="([^"]*)"/.exec(el[2] ?? "")?.[1] ?? "").split(/\s+/).filter(Boolean); const outer = (/\sclass="([^"]*)"/.exec(/^<\w+\b[^>]*>/.exec(h)?.[0] ?? "")?.[1] ?? "").split(/\s+/).filter(Boolean);
      return { cls, all: [...cls, ...outer] };
    };
    const XL = new Set(["xl:whitespace-nowrap", "min-[1280px]:whitespace-nowrap"]);
    const NOWRAP = (c: string) => /(^|:)whitespace-nowrap$/.test(c) || /(^|:)truncate$/.test(c) || /(^|:)text-nowrap$/.test(c);
    const th = classesOf("th"), en = classesOf("en");
    if (th) { if (!th.cls.some((c) => XL.has(c))) bad.push(`ไทย: ไม่มี nowrap ตั้งแต่ 1280 ${fmt(th.cls)}`); const low = th.all.filter((c) => NOWRAP(c) && !XL.has(c) && !/^2xl:/.test(c)); if (low.length) bad.push(`ไทย: nowrap ต่ำกว่า xl/ไร้เงื่อนไข ${fmt(low)}`); }
    if (en) { const nw = en.all.filter(NOWRAP); if (nw.length) bad.push(`อังกฤษ: มี nowrap ${fmt(nw)} (ต้องตัดได้)`); }
    const h0 = render(Badge, { row: { badge: { kind: "EXPIRED", shape: "muted" }, hold: null, status: "EXPIRED" }, today: ymdBkk(RNOW), "data-testid": "qc-badge" }); if (!unent(h0).includes(tpl("th", "bookings.status.EXPIRED"))) bad.push("ตัวควบคุม EXPIRED");
    ok(bad.length === 0, bad.join(" · "));
  });
  console.log(`     · ผลจริงกลุ่ม R5: ${JSON.stringify(R5R)}`);
  groupLine("R5");

  // ═══════════════ R6 มติผู้คุม รอบ 6 · R1 (ORACLE รอบ 6 · ระดับโค้ด/เรนเดอร์ — การกด Esc จริงบนเบราว์เซอร์เป็นของผู้คุม) ═══════════════
  console.log("\n── R6: มติรอบ 6 R1 (หลังผลบันทึกขึ้น Esc ปิดทันทีไม่ถาม · ก่อนบันทึกยังถาม) [โค้ด] ──");
  await st("R6-1", "[code+render] R1: (ก) กล่องรับเงินหลังหมดเวลาบอก BkDialog ว่างานจบเมื่อผลบันทึกขึ้น (settled ผูกกับสภาพที่เรนเดอร์ trips-late-result) · (ข) BkDialog มีตัวดัก keydown แบบ capture (ทำงานก่อนตัวดักของ Dialog ซึ่งถาม) ที่เมื่อ settled: Escape ⇒ หยุดการส่งต่อ + เรียก onClose ตรง (ไม่ผ่าน window.confirm) · ตัวดักนี้ไม่มี confirm · (ค) ตัวควบคุม ก่อนบันทึกยังถาม: เมื่อไม่ settled ตัวดักไม่ปิดเอง (ค่าที่ใช้ = null) · close ของ BkDialog ยังมี window.confirm เมื่อ dirty · Dialog (ProductsScreenParts.tsx) ตรงกับ BASE และยังถามเมื่อ dirty/พิมพ์ · กล่องอื่นที่ใช้ BkDialog ไม่ส่ง settled (พฤติกรรมเดิม) · กล่อง RV ก่อนบันทึกเรนเดอร์ได้ ไม่มีก้อนผล", async () => {
    const bad: string[] = []; const dlg = stripComments(read(F_DIALOG)); const parts = stripComments(read(CMP + "BookingParts.tsx"));
    const bkTag = /<BkDialog\b[^>]*data-testid="trips-late-dialog"[^>]*>/.exec(dlg)?.[0] ?? ""; const sv = /\ssettled=\{([^}]*)\}/.exec(bkTag)?.[1]?.trim() ?? "";
    const doneVar = /^(?:(\w+)\s*!==?\s*null|!!\s*(\w+)|(\w+)\s*!=\s*null|Boolean\(\s*(\w+)\s*\))$/.exec(sv); const dv = doneVar ? (doneVar[1] ?? doneVar[2] ?? doneVar[3] ?? doneVar[4]) : "";
    if (!bkTag) bad.push("ไม่พบ <BkDialog data-testid=trips-late-dialog>"); else if (!dv) bad.push(`กล่องไม่ส่ง settled ที่ผูกกับผล (settled={${sv}})`);
    else if (!new RegExp(`\\{\\s*${dv}\\s*\\?[\\s\\S]{0,400}data-testid="trips-late-result"`).test(dlg)) bad.push(`ก้อนผล trips-late-result ไม่ได้เรนเดอร์ใต้ ${dv} (settled ไม่ผูกกับก้อนผล)`);
    const i0 = parts.indexOf("export function BkDialog"); const bkd = i0 < 0 ? "" : parts.slice(i0, parts.indexOf("\nexport function", i0 + 10));
    if (!bkd) bad.push("ไม่พบ BkDialog"); else {
      if (!/^export function BkDialog\(\{[^}]*\bsettled\b/.test(bkd)) bad.push("BkDialog ไม่รับ settled");
      const cap = /addEventListener\(\s*"keydown"\s*,\s*(\w+)\s*,\s*true\s*\)/.exec(bkd); const hn = cap?.[1] ?? "";
      if (!hn) bad.push("ไม่มีตัวดัก keydown แบบ capture"); else {
        const hs = bkd.indexOf(`const ${hn} =`); const body = hs < 0 ? "" : bkd.slice(hs, bkd.indexOf("\n    };", hs) + 7);
        if (!/Escape/.test(body)) bad.push("ตัวดักไม่ดู Escape"); if (/confirm\(/.test(body)) bad.push("ตัวดัก capture มี confirm");
        if (!/stopPropagation\(\)/.test(body) && !/stopImmediatePropagation\(\)/.test(body)) bad.push("ตัวดักไม่หยุดการส่งต่อ (Dialog จะถามต่อ)");
        const ref = /(\w+)\.current\s*=\s*settled\s*\?\s*onClose\s*:\s*null/.exec(bkd); const direct = /if\s*\(\s*settled\s*\)[^;]*onClose\(/.test(body);
        if (!ref && !direct) bad.push("เมื่อ settled ไม่เรียก onClose ตรง (หรือไม่เป็น null เมื่อไม่ settled)");
        else if (ref && !new RegExp(`${ref[1]}\\.current`).test(body)) bad.push(`ตัวดักไม่อ่าน ${ref[1]}`);
      }
      const close = /const close = \(\) => \{[\s\S]*?\n  \};/.exec(bkd)?.[0] ?? ""; if (!/dirty[\s\S]*window\.confirm\(/.test(close)) bad.push("ตัวควบคุม: close ของ BkDialog ไม่ถามเมื่อ dirty แล้ว");
    }
    const psp = "src/components/trips/ProductsScreenParts.tsx"; await scopeInfo("R6-1", () => ok(!git(["diff", "--name-only", BASE, "--", psp]).trim(), "Dialog (ProductsScreenParts.tsx) ต่างจาก BASE")); // scope-cleanup: ส่วนเทียบ BASE เป็นข้อมูล · พฤติกรรมถามเมื่อ dirty ตรวจบรรทัดถัดไป
    if (!/\(st\.dirty \|\| touchedRef\.current\) && !window\.confirm\(/.test(read(psp))) bad.push("ตัวควบคุม: Dialog ไม่ถามเมื่อ dirty/พิมพ์");
    const others = git(["grep", "-l", "<BkDialog", "--", "src"]).split("\n").filter((f) => f && f !== F_DIALOG); const withSettled = others.filter((f) => /<BkDialog\b[^>]*\ssettled=/.test(read(f))); if (!others.length) bad.push("ตัวควบคุม: ไม่พบกล่องอื่นที่ใช้ BkDialog"); if (withSettled.length) bad.push(`กล่องอื่นส่ง settled: ${withSettled.join(", ")}`);
    const h = (await dialogAt("oa", B("RV"), NV)).html; if (!has(h, "trips-late-dialog") || has(h, "trips-late-result")) bad.push("ตัวควบคุมเรนเดอร์ RV ก่อนบันทึก");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("R6");

  // ═══════════════ PF ต้นทุน ═══════════════
  console.log("\n── PF: ต้นทุน ──");
  await st("PF-1", "[vm] ไม่ N+1: จำนวนคำสั่ง SQL ของ loadBookingListVM (when=all · หลายแถว) เท่ากับของ dep=late:refund (แถวน้อยกว่า) ±2 และเท่ากันเมื่อเรียกซ้ำ · พิมพ์จำนวนของลิ้นชัก RQ (เจ้าของ · มี quote) ไว้ให้ wo-notes", async () => {
    await listVM("oa", { when: "all" }, NV); // อุ่นแคช
    const a = await measure(() => listVM("oa", { when: "all" }, NV)), b = await measure(() => listVM("oa", { dep: "late:refund" }, NV)), c = await measure(() => listVM("oa", { when: "all" }, NV));
    const na = asArr(asRec(a.r)?.rows).length, nb = asArr(asRec(b.r)?.rows).length; ok(na > nb, `แถว when=all ${na} ต้องมากกว่า ${nb}`);
    const d = await measure(() => detail("oa", B("RQ"), NV)); const cd = await measure(() => cashVM("oa", DAY_TL, NV)); // ORACLE รอบ 2: + เงินสดรายวัน (เพิ่มหลังรันรอบ 4 · ยังไม่ได้รัน)
    console.log(`     · SQL รายการ ${a.n} (${na} แถว) · late:refund ${b.n} (${nb} แถว) · ลิ้นชัก RQ ${d.n} · เงินสดรายวัน ${cd.n} (late ${asArr(asRec(asRec(cd.r)?.late)?.items).length} รายการ)`);
    ok(Math.abs(a.n - b.n) <= 2 && a.n === c.n, `จำนวน SQL ${a.n} / ${b.n} / ${c.n}`);
  });
  groupLine("PF");

  // ═══════════════ H ค่าคงที่ ═══════════════
  console.log("\n── H: ค่าคงที่ ──");
  await st("H-1", "[db] ทุกการจองของร้านทดสอบ: paid = Σ RECEIVED · refunded = Σ REFUNDED · ทุกการจอง EXPIRED ที่ paid − refunded > 0 (ยกเว้น PNR แถวตรง) มีคำขอป้าย LATE เปิด (QUOTED/APPROVED) หนึ่งใบยอด = ส่วนต่าง", async () => {
    needFix(); const bad: string[] = [];
    for (const b of await q<Rec>(`SELECT id, status, "paidSatang", "refundedSatang" FROM "TripBooking" WHERE "tenantId" = $1`, [tA])) {
      const e = await evs(String(b.id)); const sum = (k: string) => e.filter((x) => x.kind === k).reduce((s, x) => s + num(x.amountSatang), 0);
      if (num(b.paidSatang) !== sum("RECEIVED") || num(b.refundedSatang) !== sum("REFUNDED")) bad.push(`${String(b.id).slice(-6)} เงินไม่ตรงแถว`);
      const net = num(b.paidSatang) - num(b.refundedSatang);
      if (b.status === "EXPIRED" && net > 0 && b.id !== BK.PNR?.id) { const open = (await lateReqs(String(b.id))).filter((r) => ["QUOTED", "APPROVED"].includes(String(r.status))); if (open.length !== 1 || num(open[0]?.amountSatang) !== net) bad.push(`${String(b.id).slice(-6)} net ${net} คำขอ ${fmt(open.map((r) => [r.status, r.amountSatang]))}`); }
    }
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  groupLine("H");

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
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
console.log(`\n===== QC TRIPS W1.4b2 · จอร้าน + หน้าลูกค้า ของรับเงินที่โอนหลังหมดเวลา =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
const PRE_WORK_GREEN = ["PC-0", "PC-1", "PC-2", "PC-3", "PC-4", "PC-5", "S-1", "S-2", "S-3"];
console.log(`ตัวควบคุมก่อนงานที่ไม่เขียว: ${PRE_WORK_GREEN.filter((id) => failed.some((c) => c.id === id)).join(" ") || "ไม่มี"}`);
const EXPECTED_RED: string[] = []; // ร่างแรก — ยังไม่มีแดงที่คาด
const knownRed = failed.filter((c) => EXPECTED_RED.includes(c.id)).map((c) => c.id), otherRed = failed.filter((c) => !EXPECTED_RED.includes(c.id)).map((c) => c.id);
console.log(`แดงที่คาด: ${knownRed.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), knownRed, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
