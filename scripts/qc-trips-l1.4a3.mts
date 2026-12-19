// QC — TRIPS L1.4 รอบ a3 · รับเงินหลังหมดเวลาถือของการจองหน้าร้านบนรอบเตียง Liveaboard ⇒ ถือเตียงชุดเดิมกลับถ้าว่างครบ + ช่องข้อมูลจอรอบ b จากตัวอ่านผังเตียง (เต็ม · เงิน · ตัวนับเตียง · ยิงพร้อมกัน)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด · 19 ธ.ค. 2569 · ฐาน wip/trips-l1.4a3 @4e419a894) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.4-current.md §5.11 (ใบสรุปปัจจุบัน a3 · ชนะทุกที่ที่ขัด) + §5.2–§5.9 · §1.1 I-1…I-6 · มติผู้คุมรอบ 7 (T1–T7)
//        reviews/L1.4-brief-review.md "รอบ a3" (A3-M1 ฟิกซ์เจอร์ทางจริง · A3-M2 XL6 XL7 L-x L-y OVERPAID/SHORT · A3-m1…m9 · คำตอบข้อ 3)
// กลุ่ม: PC ตัวควบคุม (เขียวตั้งแต่รอบ 0) · L ฟื้นเตียงเดิม · R ฟื้นไม่ได้ · Q ตัวทำนาย · X ผู้รอล็อกจริง XL1–XL7 · M เงิน · V ช่องของจอ b (§5.7) · N ทางทัวร์ (เขียวตั้งแต่รอบ 0) · E ปิดท้าย
// 🔴 ฟิกซ์เจอร์ (A3-M1): การจองของหมวด L R Q M X เกิดผ่านทางจริงของ a1b/a2 เท่านั้น — bookTripsNow (STAFF · COUNTER · PAY_NOW) ด้วย wholeCabinIds / บรรทัด BERTH
//    บนรอบเตียงที่เกิดเป็นรอบเตียงตั้งแต่ INSERT (mkBerthDep · deckPlanVersionId ไม่ว่าง) → runExpireHolds กวาดจนการจอง EXPIRED · ไม่มี standIn/berthBooking ในไฟล์นี้
//    ข้อที่ตั้งสภาพตรงฐานเป็น "ตัวควบคุม" (ไม่ใช่การจอง): R-4 ตรึงเตียง BLOCKED (+ capacity −1 ให้ I-1 คงจริง) · R-7 ล้าง TripHold.unitIds · R-9 สถานะรอบ CLOSED · V-6 ลบแถว audit ของ hold หนึ่งตัว · V-7 ท่าเรือของเรือ
// 🔴 ข้อคงที่ I-1…I-6 ด้วย binv() ตัวเดียว (ตัวช่วยร่วมกับ a1a/a1b/a2) หลังทุกคำสั่งที่แตะรอบเตียง · ตัวช่วยถูกพิสูจน์ว่ากัดด้วยตัวกลายพันธุ์ (PC-6)
// 🔴 "ยังไม่สร้าง" (NOTBUILT): ข้อ st2 ทั้งหมดจนกว่า capacity ส่งออก berthReviveFactsTx — ข้อ st2 ที่ผลบนฐานตรงอยู่แล้วก็ยังเป็น NOTBUILT (นับเมื่อมีโค้ด · PREPASS ในข้อมูลท้าย)
//    ฟิกซ์เจอร์ล้ม = FAIL เสมอ (FixFail) แม้ยังไม่สร้าง ⇒ รอบ 0 ที่ไม่มี FAIL = ฟิกซ์เจอร์/harness วิ่งจริงบนฐาน · PC + N ต้องเขียวตั้งแต่รอบ 0
// 🔴 ไม่แตะ seed ร่วม · ทุกอย่างบนร้าน/เรือชั่วคราว slug `trips-l14a3-*` ลบใน finally + กวาดค้างตอนเริ่ม (Vessel* ผ่านทางหนี GUC shark.ledger_purge) · ไม่ยิงเครือข่ายออก
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4a3.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (SN-n) ═══════════════
// SN-1 acceptLatePayment(ctx {tenantId, actorUserId}, {unitId, bookingId, expectedVersion, amountSatang, tender "TRANSFER", reference, idempotencyKey}, {now})
//      ⇒ {ok:true, value:{bookingId, outcome "REVIVED"|"REFUND", reason, status, version, paidSatang, outstandingSatang, refundRequestId, refundSatang, replayed}} | {ok:false, code, details.reason}
// SN-2 quoteLatePayment(ctx, {unitId, bookingId, amountSatang?}, {now}) ⇒ value {dueNowSatang, seats, seatsLeftNow, predicted{outcome, reason}, …} · รอบเตียง: seatsLeftNow = seats (เตียงเดิมว่างครบ) | 0 (A3-m4)
// SN-3 capacity.berthReviveFactsTx(tx, g {tenantId, unitId, tz}, d (แถวจาก lockDepartureWithPlan/readDepartureWithPlanTx), unitIds: string[], {lock: boolean})
//      ⇒ Promise<{reviveable: boolean; free: boolean; cabinTypeId: string | null}> · unitIds ว่าง ⇒ {false,false,null} ไม่มีคำสั่ง SQL · อื่น ≤ 3 คำสั่ง · lock ⇒ FOR UPDATE ของ TripUnit (1c)
// SN-4 เหตุ (LATE_REASONS เดิม · ไม่มีใหม่): ผังเปลี่ยนรุ่น/แชร์บางส่วน/unitIds ว่าง ⇒ NOT_SELLABLE · เตียงเดิมไม่ว่างครบ (HELD/SOLD/BLOCKED) ⇒ SOLD_OUT · ลำดับตาราง D เดิม
//      (LATE_HISTORY → OVERPAID → NOT_SELLABLE → DEPARTURE_CLOSED/STARTED/CUTOFF → SOLD_OUT → SHORT) · คำขอที่สองของการจองเดียวหลังฟื้น ⇒ STATE_CONFLICT details.reason NOT_EXPIRED
// SN-5 REVIVED บนรอบเตียง: hold ใหม่ 1 ตัว (purpose PAYMENT · CONVERTED · bookingId เดิม · unitIds = TripHold.unitIds ของ hold ล่าสุดที่หมดเวลา · qtyPublic = n · qtyAllot 0 ·
//      idempotencyKey = "st:<ผู้รับเงิน>:late_" + sha256(`late:${unitId}:${bookingId}:${idempotencyKey}`)[0..40) + "@<หน่วย>" — รูปเดียวกับทางทัวร์ (insertHoldInTx กำหนดขอบเขต · PC-4)) · เตียงเดิม SOLD · holdId = hold ใหม่ · bookingItemId = บรรทัด SEAT active ของการจอง ·
//      shareSex/paxTypeId = NULL (I-6 · R7-T5) · hold เดิม EXPIRED ไม่ถูกแตะ · ตัวนับ sold += n
// SN-6 REFUND (ทางเดิม W1.4b ทุกบิต): TripMoneyEvent RECEIVED 1 แถว dueId NULL ยอด = amountSatang · TripRefundRequest 1 แถว QUOTED ยอดเต็ม computed.path "LATE_PAYMENT" · การจองคง EXPIRED ·
//      เตียง/ตัวนับ/hold ไม่เปลี่ยน (ลายนิ้วมือ TripUnit ของรอบเท่าเดิม)
// SN-7 loadBerthMapVM(ctx STAFF, {unitId, departureId}, {canViewBookings?, canViewPassengers?, can?}) ⇒ value เพิ่ม: summary.sharedOpen[{cabinId, cabinCode, freeBerths, needsShop, allowedSex}] ·
//      decks[].cabins[].sale.berths {free, state "WHOLE_ONLY"|"NOT_READY"|"NEEDS_SHOP"|"OPEN"} · berths[].hold.bookingCode (string|null) · hold.heldAt (ISO|null) · header.homePort (string|null) ·
//      can.viewPassengers (action berths-actions.ts จาก trips.passenger.view · VM ส่งผ่าน opts.can)
// SN-8 ทางอื่นที่ใช้: placeHold/releaseHold/holdTrips/bookTripsNow/quoteTrips/runExpireHolds/requestTripRefund/decideTripRefund/executeTripRefund/cancelDepartureWithBookings/runPdpaPurge (facade trips)
//      · deckplan.repointDepartures(ctx, {unitId, vesselId, departureIds}) ⇒ {ok, repointed[]} · capacity.lockDepartureWithPlan/readDepartureWithPlanTx (มีอยู่แล้ว)
//
// ═══════════════ OC-n (ใบไม่ชัด · ผู้เขียนข้อสอบเลือกทางที่ปลอดภัยกว่า) ═══════════════
// OC-1  §5.9 วาง "capacity มี berthReviveFactsTx" ไว้ใน PC แต่ PC ต้องเขียวรอบ 0 ⇒ ย้ายเป็น L-1 (st2) · PC ตรวจเฉพาะสิ่งที่มีบนฐาน
// OC-2  จำนวนข้อ: ใบ §5.9 "≥ 50" · ใบสั่งงาน "~45" ⇒ เลือก ≥ 50 (ตามใบ)
// OC-3  ผู้แพ้ XL4 (สองคำขอการจองเดียว): ตรึง STATE_CONFLICT reason NOT_EXPIRED (คำตอบผู้ตรวจข้อ 1) ไม่รับ "ผลตามสถานะ" อื่น · ไม่มีเงินถูกบันทึกจากผู้แพ้
// OC-4  XL1 XL2 XL7: ทดสอบสองลำดับ · XL1/XL2 ตรึง "ผลอย่างใดอย่างหนึ่ง + ไม่มีทั้งคู่ได้เตียง" (ใบไม่บังคับผู้ชนะตามลำดับ) · XL7 ตรึงผลตามลำดับ (ใบระบุ)
// OC-5  รอบยกเลิก/ปิด/เริ่มแล้ว "เหตุเดิม" = เหตุเดียวกับการจองทัวร์คู่เทียบในสภาพเดียวกัน (ทางเดิม W1.4) + ค่าคงที่ที่รู้: ยกเลิก/CLOSED ⇒ DEPARTURE_CLOSED · เริ่มแล้ว ⇒ STARTED|CUTOFF
// OC-6  BLOCKED (R-4) ตั้งตรงฐานพร้อมลด capacity (ไม่ผ่านเผยแพร่+ตรึง) — ทางเผยแพร่ตรึงตรวจใน l1.2a2 แล้ว · ที่นี่ตรวจเฉพาะ "เตียงเดิมไม่ว่าง ⇒ SOLD_OUT"
// OC-7  can.viewPassengers ตรวจระดับโค้ดของ action (เรียก action ได้เฉพาะในคำขอของ Next · แบบ a1c A-16) + VM ส่งผ่าน opts.can
// OC-8  "ไม่เพิ่มคำสั่ง" ของตัวอ่าน = จำนวนคำสั่งเท่าค่าที่วัดบนฐาน @4e419a894 (canViewBookings+canViewPassengers · เรือ 30 เคบิน) และ ≤ 10 และไม่ขึ้นกับขนาดเรือ
// OC-9  sale.berths.free = เตียงหลักขายได้ (bedKind ≠ EXTRA ∧ sellable) ที่ FREE ของทุกเคบิน (รวม WHOLE_ONLY) · state ไม่มีค่าพิเศษเมื่อ free = 0 (A3-m9)
// OC-10 sharedOpen: ลำดับไม่ตรึง (ข้อสอบเรียงด้วย cabinCode) · เทียบเฉพาะ 5 ช่องตามใบ · เคบินที่ผู้อยู่เป็น SOLD นับเป็นผู้อยู่
// OC-11 heldAt เทียบเป็นเวลา (epoch ms) กับ AuditLog.createdAt ของ trips.hold.place แถวแรกของ hold · ไม่ตรึงรูปสตริงนอกจาก ISO ที่ Date.parse อ่านได้
// OC-12 "ไม่มีเลขจองใน JSON ทั้งก้อน" = TripBooking.code ทุกใบของรอบไม่ปรากฏในผลของผู้ไม่มี canViewBookings (bookingId อยู่กติกาเดิม a1c)
// OC-13 L-x ใช้ทางคืนเงินเต็ม (requestTripRefund → decideTripRefund → executeTripRefund) ไม่ใช่ cancelTripBooking
// OC-14 N: ค่าตรึงจำนวนคำสั่ง SQL วัดบนฐาน @4e419a894 หลังอุ่นเครื่องหนึ่งครั้ง (นับแบบ N-5: ไม่นับ BEGIN/COMMIT/SET/SAVEPOINT) · "ผลทุกไบต์" = value ทั้งก้อนเท่าค่าที่คิดจากฐาน
// OC-15 seatsLeftNow ของผล NOT_SELLABLE ไม่ตรึง (ใบนิยามเฉพาะเตียงเดิมว่างครบ/ไม่ครบ)
// r1 (19 ธ.ค. · มติผู้คุม · ผู้สร้างเพิ่มตามผลตรวจข้อสอบซ้ำด้วย mutant + ผลตรวจโค้ด m1): L-13 (M4b) L-14 (M19) R-11 (M11) R-12 (M12 ตรง+กลับ) R-13 (m1 ตัวนับเต็ม) V-9 (M15)
// OC-16 ฟิกซ์เจอร์ใช้สินค้า DRAFT (§5.9: พนักงานขาย DRAFT ได้ · §3.1) — ไม่ตั้ง ACTIVE
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.4a3";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-l1.3a1) ═══════════════
let logging = false; const sqlLog: string[] = [];
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (logging && !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(ev.query)) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const num = (v: unknown) => Number(v ?? NaN);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l14c3${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l14a3-";
const EMAIL_PREFIX = "trips-l14a3-";
const IDN_MARK = "QC-L14A3";

const pgCode = (e: unknown): string => (asRec(e) && "code" in (e as Rec) ? String((e as Rec).code) : "");
const sorted = (xs: string[]) => [...xs].sort();
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
let BUILT = false;
/** ฟิกซ์เจอร์ล้ม (ก่อนถึงสิ่งที่ข้อตรวจ) = FAIL เสมอ แม้ยังไม่สร้าง — รอบ 0 ต้องไม่มีข้อนี้ (ตัวพิสูจน์ว่า harness/ฟิกซ์เจอร์วิ่งจริงบนฐาน) */
class FixFail extends Error {}
const fixt = async <T,>(what: string, f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { if (e instanceof FixFail) throw e; throw new FixFail(`ฟิกซ์เจอร์ ${what}: ${errMsg(e)}`); } };
const PREPASS: string[] = [];
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    // ข้อ st2 ที่ผลบนฐานตรงอยู่แล้ว (เช่น NOT_SELLABLE ของ a1a) ยังนับผ่านไม่ได้จนมีโค้ด a3 — กันข้อเขียวเพราะยังไม่มีอะไรเปลี่ยน
    if (a && !BUILT) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อมีโค้ด a3 (berthReviveFactsTx)"); return; }
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt || e instanceof FixFail ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof FixFail ? "FAIL" : e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
  }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ (ค้าง?)`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══════════════ กับดักเครือข่าย ═══════════════
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(asRec(input)?.url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec;
  const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`);
    const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══════════════ สเปก ═══════════════
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK · รอบทั้งหมดอยู่ พ.ค. 2027
const MIN = 60_000, HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const EFF2 = "2027-05-01";
const ADULT_PRICE = 100_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type BS = [string, string, boolean?];
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: BS[] };
const BUNK: BS[] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const TWN: BS[] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cD = (code: string, berths: BS[] = TWN): CabinSpec => ({ code, deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths });
const cS = (code: string): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: BUNK });
/** ผังภาพ 08: 10 เคบิน 20 เตียงหลัก (D1–D4 + F1 ขายเหมา · S1–S5 sellPerBerth=true) + เตียงเสริม F1/x (EXTRA ขายได้) = 21 แถว · capacity 21 */
const SPEC08: CabinSpec[] = [cD("D1"), cD("D2"), cD("D3"), cD("D4"), cS("S1"), cS("S2"), cS("S3"), cS("S4"), cS("S5"), cD("F1", [["1", "SINGLE"], ["2", "SINGLE"], ["x", "EXTRA"]])];
const ACTIVE_BK = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(
  `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
async function insertRow(c: Qy, table: string, row: Rec): Promise<string> {
  const cs = await cols(table);
  if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...row };
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}"
      : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string]));
  const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
// ── สองการเชื่อมต่อจริง (แบบ l1.3a1/k1.1): ตัวขวางถือล็อก 1a · ยืนยันผู้รอจริงด้วย pg_stat_activity.wait_event_type='Lock' + pg_blocking_pids ก่อนปล่อย (ไม่พึ่งเวลา) ──
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
/** ผู้รอล็อกทั้งสาย (ปิดทรานซิทีฟ) ของตัวขวาง */
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 30_000): Promise<number> => { let b = 0; const t0 = Date.now(); while (Date.now() - t0 < ms && b < want) { await sleep(50); b = await waitersOf(pid); } return b; };
const blocker = async (sql: string, params: unknown[]) => { const c = await newClient(); await c.query("BEGIN"); await c.query(sql, params); return c; };
const lockDep = (depId: string) => blocker(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]);
/** ตัวขวางต้องมีผู้รอจริง ≥ n — ไม่งั้นข้อ X เขียวเพราะคำสั่งวิ่งเรียงกันเฉย ๆ */
const mustWait = async (c: pg.Client, n: number) => { const w = await waitBlocked(await pidOf(c), n); if (w < n) throw new AssertFail(`ตัวขวางมีผู้รอ ${w} < ${n} (คำสั่งไม่ได้รอล็อกจริง)`); };
const release = async (c: pg.Client) => { await c.query("COMMIT").catch(() => undefined); await c.end().catch(() => undefined); };

// ═══════════════ ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const c = await pool.connect();
  try {
    await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); await c.query(GUC_ON);
    for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
    await c.query("COMMIT"); return "GUC";
  } catch (e) { await c.query("ROLLBACK").catch(() => undefined); return `FAILED ${errMsg(e).slice(0, 80)}`; } finally { c.release(); }
}
let tenantTables: string[] | null = null;
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const how = await cleanupPlans(tids);
  if (how && how !== "GUC") console.log(`  ⚠️ ล้างผัง: ${how}`);
  if (!tenantTables) tenantTables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tenantTables];
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) {
      const c = await pool.connect();
      try { await c.query("BEGIN"); await c.query(GUC_ON); await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
      catch { await c.query("ROLLBACK").catch(() => undefined); next.push(t); } finally { c.release(); }
    }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupGlobal(): Promise<void> {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
const DEAD: string[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripUnit"));
  const TRI = await tryImport("@/lib/modules/trips"), CAPI = await tryImport("@/lib/modules/trips/capacity");
  const DPLI = await tryImport("@/lib/modules/trips/liveaboard/deckplan"), DCOREI = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, CAP = CAPI.mod, DPL = DPLI.mod, DCORE = DCOREI.mod;
  const BERI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berths") : { mod: null, err: "ไม่มี liveaboard/berths.ts" };
  const PCI = await tryImport("@/lib/modules/trips/pricing-core"), PRI = await tryImport("@/lib/modules/trips/pricing"), BCI = await tryImport("@/lib/modules/trips/booking-core"), PUBI = await tryImport("@/lib/modules/trips/public-booking");
  const BER = BERI.mod, PCORE = PCI.mod, PRC = PRI.mod, PUBB = PUBI.mod;
  const holdReqShape = R(R(BCI.mod?.holdRequestSchema).shape);
  const VESI = await tryImport("@/lib/modules/trips/liveaboard/vessel"), BMI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berth-map.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berth-map") : { mod: null, err: "" };
  const VES2 = VESI.mod, BMAP = BMI.mod;
  // a3 "สร้างแล้ว" = capacity ส่งออก berthReviveFactsTx (§5.3 · ฟังก์ชันใหม่ตัวเดียวของใบ) — ก่อนนั้นข้อ st2 = ยังไม่สร้าง
  BUILT = typeof CAP?.berthReviveFactsTx === "function";
  console.log(`  ℹ️ สถานะ a3: capacity.berthReviveFactsTx ${BUILT ? "มี" : "ไม่มี"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL: [string, Rec][] = [];
  const trf = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 80)})`); return f as AnyFn; };
  /** เรียกแบบทน throw (ทางขาย · ตัดสินเอง) */
  const tsoft = async (name: string, ...a: unknown[]): Promise<Rec> => { let r: Rec; try { r = asRec(await trf(name)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const fsoft = async (f: unknown, name: string, ...a: unknown[]): Promise<Rec> => { if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name}`); let r: Rec; try { r = asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const V = (r: Rec, what: string): Rec => R(okR(r, what).value);
  const reasonOf = (r: Rec) => String(R(r.details).reason ?? r.reason ?? "");
  const failR = (r: Rec, code: string | readonly string[], what: string, reason?: string): Rec => {
    const cs: readonly string[] = typeof code === "string" ? [code] : code;
    if (r.ok !== false || !cs.includes(String(r.code)) || (reason !== undefined && reasonOf(r) !== reason)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}${reason ? ` reason ${reason}` : ""}`);
    return r;
  };
  const berthClosed = (r: Rec, what: string) => failR(r, "SLOT_CLOSED", what, "BERTH_MODE");
  const noDead = (r: Rec, what: string) => { if (/40P01|deadlock/i.test(JSON.stringify(r))) { DEAD.push(what); throw new AssertFail(`${what}: 40P01 ${fmt(r)}`); } };
  const nowD = () => new Date();

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.4a3 ${tag}`, updatedAt: nowD() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
  };
  const unitSet = (u: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: u, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const baseSettings = (u: string): Rec[] => [
    unitSet(u, "trips.sell.departureHorizonDays", 365), unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"),
    unitSet(u, "trips.pay.balanceDueDaysBefore", 20), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", 100_000_000), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet(u, "trips.cancel.moveFreeWithinDays", 60),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.4a3 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await setS(tA, "oa", baseSettings(uA));
    await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ═══════════════ ฟิกซ์เจอร์: เรือ · ผัง (แบบ l1.3a1) ═══════════════
  type P = { versionId: string };
  type Ves = { t: string; u: string; vessel: string; v1: P; v2: P | null; types: Record<string, string> };
  type Mut = { op: "add"; cabin: string; code: string; kind: string; sellable?: boolean } | { op: "addCabin"; code: string; berths: BS[] } | { op: "rm"; path: string } | { op: "type"; cabin: string; type: string };
  const rowsOf = async (versionId: string): Promise<Rec> => ({
    decks: await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [versionId]),
    cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [versionId]),
    berths: await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId]),
  });
  async function mkPlanRows(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>): Promise<void> {
    const deckIds = new Map<number, string>();
    for (const d of [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b)) { const id = rid("dk"); await insertRow(c, "VesselDeck", { id, tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${d}`, en: `Deck ${d}` }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() }); deckIds.set(d, id); }
    const perDeck = new Map<number, number>();
    for (const s of specs) {
      const ck = rid("ck");
      await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
      const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
      const cid = rid("cb");
      await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId, vesselId, deckId: deckIds.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: s.bedType, sellPerBerth: s.sell, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 }, sortOrder: cs, updatedAt: nowD() });
      for (const [i, [bc, kind, sell]] of s.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: t, unitId: u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
    }
  }
  async function copyPlan(c: Qy, from: string, to: string, suf: string): Promise<void> {
    const remap: Record<string, Record<string, string>> = { VesselDeck: { id: `x.id || '${suf}'`, versionId: `'${to}'` }, VesselCabin: { id: `x.id || '${suf}'`, versionId: `'${to}'`, deckId: `x."deckId" || '${suf}'` }, VesselBerth: { id: `x.id || '${suf}'`, versionId: `'${to}'`, cabinId: `x."cabinId" || '${suf}'` } };
    for (const t of ["VesselDeck", "VesselCabin", "VesselBerth"]) { const cl = (await cols(t)).map((x) => x.column_name); const m = remap[t] ?? {}; await c.query(`INSERT INTO "${t}" (${cl.map((k) => `"${k}"`).join(", ")}) SELECT ${cl.map((k) => m[k] ?? `x."${k}"`).join(", ")} FROM "${t}" x WHERE x."versionId" = $1`, [from]); }
  }
  async function applyMut(c: Qy, v: { t: string; u: string; types?: Record<string, string> }, versionId: string, m: Mut): Promise<void> {
    const cab = async (code: string) => (await c.query(`SELECT c.id, c."sortOrder" so, d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c.code = $2`, [versionId, code])).rows[0] as Rec | undefined;
    if (m.op === "type") { const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`); await c.query(`UPDATE "VesselCabin" SET "cabinTypeId" = $2 WHERE id = $1`, [cb.id, v.types?.[m.type] ?? ""]); return; }
    if (m.op === "rm") { const [cc, bc] = m.path.split("/"); const cb = await cab(cc ?? ""); await c.query(`DELETE FROM "VesselBerth" WHERE "cabinId" = $1 AND code = $2`, [cb?.id, bc]); return; }
    if (m.op === "add") {
      const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`);
      const n = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselBerth" WHERE "cabinId" = $1`, [cb.id])).rows[0]?.n ?? 0);
      await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cb.id, berthKey: rid("bk"), code: m.code, sortOrder: n, sortKey: sk(Number(cb.dso), Number(cb.so), n), bedKind: m.kind, sellable: m.sellable !== false, updatedAt: nowD() });
      return;
    }
    const any = (await c.query(`SELECT c."deckId", c."vesselId", c."cabinTypeId", d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c."bedType" = 'BUNK' LIMIT 1`, [versionId])).rows[0] as Rec;
    const so = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselCabin" WHERE "deckId" = $1`, [any.deckId])).rows[0]?.n ?? 0);
    const ck = rid("ck"), cid = rid("cb");
    await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: v.t, unitId: v.u, vesselId: any.vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
    await insertRow(c, "VesselCabin", { id: cid, tenantId: v.t, unitId: v.u, versionId, vesselId: any.vesselId, deckId: any.deckId, cabinKey: ck, code: m.code, cabinTypeId: any.cabinTypeId, bedType: "BUNK", sellPerBerth: true, layout: { x: so * 2, y: 2, w: 2, h: 1 }, sortOrder: so, updatedAt: nowD() });
    for (const [i, [bc, kind, sell]] of m.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(Number(any.dso), so, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
  }
  /** เรือชั่วคราว · v1 PUBLISHED 1 ม.ค. · v2 = สำเนา v1 + muts (ร่าง หรือ PUBLISHED eff2 ถ้า pub2) */
  async function mkVes(code: string, o: { t?: string; u?: string; spec?: CabinSpec[]; muts?: Mut[]; pub2?: boolean } = {}): Promise<Ves> {
    const t = o.t ?? tA, u = o.u ?? uA;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vessel = rid("ves");
      await insertRow(c, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `${code}${hex(2).toUpperCase()}`.slice(0, 12), name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, updatedAt: nowD() });
      const types: Record<string, string> = {};
      for (const k of ["S", "D", "E"]) { const id = rid("typ"); await insertRow(c, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
      const v1 = rid("ver");
      await insertRow(c, "VesselDeckPlanVersion", { id: v1, tenantId: t, unitId: u, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: nowD() });
      await mkPlanRows(c, t, u, vessel, v1, o.spec ?? SPEC08, types);
      await c.query(pubSql(v1, "2027-01-01"));
      let v2: string | null = null;
      if (o.muts) {
        v2 = rid("ver");
        await insertRow(c, "VesselDeckPlanVersion", { id: v2, tenantId: t, unitId: u, vesselId: vessel, version: 2, status: "DRAFT", basedOnVersionId: v1, effectiveFrom: EFF2, updatedAt: nowD() });
        await copyPlan(c, v1, v2, `v2${hex(2)}`);
        for (const m of o.muts) await applyMut(c, { t, u, types }, v2, m);
        if (o.pub2) await c.query(pubSql(v2, EFF2));
      }
      await c.query("COMMIT");
      return { t, u, vessel, v1: { versionId: v1 }, v2: v2 ? { versionId: v2 } : null, types };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  }
  const v2of = (v: Ves): string => { if (!v.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มี v2"); return v.v2.versionId; };
  type Prod = { id: string; opt: string; t: string; u: string; adult: string; child: string; infant: string; park: string };
  /** สินค้า LIVEABOARD (DRAFT · ผูกเรือ) + ตัวเลือก 3 คืน · ประเภทคน ADULT CHILD (นับที่) INFANT (ไม่นับ) · ราคากลาง ADULT ฿1,000 (บรรทัดทัวร์)
   *  ราคาเคบิน (L1.3 · paxTypeId null): S ฿27,900 · D ฿32,900 · E ไม่มีแถว (PRICE_MISSING) · INFANT ฿0 ทุกเคบิน · ค่าอุทยาน PER_PAX ฿1,800 เก็บแทน */
  const CABIN_PRICE: Record<string, number> = { S: 2_790_000, D: 3_290_000 };
  const mkProd = async (v: Ves | null, o: { status?: string } = {}): Promise<Prod> => {
    const t = v?.t ?? tA, u = v?.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt"), park = rid("xp");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l14b-${hex(5)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปเรือทดสอบ L1.4b", en: "QC L1.4b" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: v?.vessel ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    for (const [pid, code, cc, so] of [[adult, "ADULT", true, 0], [child, "CHILD", true, 1], [infant, "INFANT", false, 2]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: nowD() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: nowD() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    if (v) for (const [k, amt] of Object.entries(CABIN_PRICE)) { await price(null, v.types[k] ?? "", amt); await price(infant, v.types[k] ?? "", 0); }
    await insertRow(pool, "TripExtra", { id: park, tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: nowD() });
    return { id, opt, t, u, adult, child, infant, park };
  };
  let hmSeq = 0;
  const nextStart = (date: string) => new Date(`${date}T01:00:00Z`).getTime() + (hmSeq++ % 300) * MIN;
  /** รอบเตียงจากฟิกซ์เจอร์ (แถวเตียงตรงฐานด้วย unitsForVersion แบบ l1.3a1 · v = ผังที่รอบชี้) */
  const mkBerthDep = async (v: Ves, p: Prod, date: string, o: { version?: string } = {}): Promise<string> => {
    const ver = o.version ?? v.v1.versionId;
    const rows = await rowsOf(ver); const ufv = DCORE?.unitsForVersion; if (typeof ufv !== "function") throw new AssertFail("deckplan-core ไม่มี unitsForVersion");
    const us = asArr((ufv as AnyFn)(rows));
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: "OPEN", capacity: us.filter((x) => x.status === "FREE").length, vesselId: v.vessel, deckPlanVersionId: ver, cutoffAt: startsAt, updatedAt: nowD() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
    return id;
  };
  /** รอบนับที่นั่ง (deckPlanVersionId NULL) */
  const mkSeatDep = async (p: Prod, date: string, o: { capacity?: number; sold?: number; status?: string } = {}): Promise<string> => {
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: o.status ?? "OPEN", capacity: o.capacity ?? 21, sold: o.sold ?? 0, cutoffAt: startsAt, updatedAt: nowD() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT id, status, capacity, sold, held, reserved, version, "vesselId" AS ves, "deckPlanVersionId" AS v, "tenantId", "unitId" FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const counters = async (id: string) => { const d = await depRow(id); return [num(d.capacity), num(d.sold), num(d.held), num(d.reserved)]; };
  type URow = { id: string; cab: string; bc: string; kind: string; status: string; holdId: string | null; bookingItemId: string | null; sortKey: string };
  const unitsOf = async (dep: string): Promise<URow[]> => q<URow>(`SELECT u.id, c.code AS cab, b.code AS bc, b."bedKind" AS kind, u.status, u."holdId", u."bookingItemId", u."sortKey" FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" JOIN "VesselCabin" c ON c.id = u."cabinId" WHERE u."departureId" = $1 ORDER BY u."sortKey", u.id`, [dep]);
  /** id ของเตียงในเคบิน (เตียงหลักทั้งหมด · extra ⇒ รวมเตียงเสริม) เรียง sortKey */
  const ids = async (dep: string, cabins: string[], o: { extra?: boolean } = {}) => (await unitsOf(dep)).filter((u) => cabins.includes(u.cab) && (o.extra || u.kind !== "EXTRA")).map((u) => u.id);
  const fpUnits = async (dep: string) => (await q<{ h: string }>(`SELECT md5(string_agg(concat_ws('|', id, status, "holdId", "bookingItemId", "berthId", version), ',' ORDER BY id)) AS h FROM "TripUnit" WHERE "departureId" = $1`, [dep]))[0]?.h ?? "";
  const holdRow = async (id: string) => (await q<Rec>(`SELECT id, status, purpose, "qtyPublic", "qtyAllot", "unitIds", "bookingId", "basketId", "expiresAt", "requestHash" FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const bkRow = async (id: string) => (await q<Rec>(`SELECT id, status, version, "paidSatang", "refundedSatang", "departureId", "policySnapshot" FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};

  /**
   * ข้อคงที่ §1.1 I-1…I-5 ของรอบเตียง (ตัวช่วยเดียว · เรียกหลังทุกคำสั่ง) — คืนรายการที่ผิด (ว่าง = ผ่าน)
   * I-3 ใช้ departureIntegrity ของ L1.2 กับผังที่รอบชี้ ณ ตอนตรวจ
   */
  let I6COL: boolean | null = null;
  const invOf = async (depId: string): Promise<string[]> => {
    const d = await depRow(depId); const bad: string[] = [];
    if (!d.id) return [`ไม่พบรอบ ${depId}`];
    const us = await q<Rec>(`SELECT id, "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId" FROM "TripUnit" WHERE "departureId" = $1`, [depId]);
    const cnt = (s: string) => us.filter((u) => u.status === s).length;
    if (cnt("SOLD") !== num(d.sold)) bad.push(`I-1 SOLD ${cnt("SOLD")} ≠ sold ${String(d.sold)}`);
    if (cnt("HELD") !== num(d.held)) bad.push(`I-1 HELD ${cnt("HELD")} ≠ held ${String(d.held)}`);
    if (cnt("ALLOTTED") !== num(d.reserved)) bad.push(`I-1 ALLOTTED ${cnt("ALLOTTED")} ≠ reserved ${String(d.reserved)}`);
    if (us.filter((u) => u.status !== "BLOCKED").length !== num(d.capacity)) bad.push(`I-1 ไม่ BLOCKED ${us.filter((u) => u.status !== "BLOCKED").length} ≠ capacity ${String(d.capacity)}`);
    const stale = us.filter((u) => (u.status === "FREE" || u.status === "BLOCKED") && (u.holdId !== null || u.bookingItemId !== null));
    if (stale.length) bad.push(`I-2 เตียง FREE/BLOCKED ยังผูก holdId/bookingItemId ${stale.length} แถว`);
    if (us.some((u) => u.status === "HELD" && u.bookingItemId !== null)) bad.push("I-2 เตียง HELD มี bookingItemId");
    // ORACLE-EDIT L1.4a2 (a2-m6 · §4.11): I-6 เตียงที่ไม่ใช่ HELD/SOLD ไม่มี shareSex/paxTypeId — ตรวจเมื่อคอลัมน์มี (ไม่แดงย้อนหลัง)
    if (I6COL === null) I6COL = (await cols("TripUnit")).some((c) => c.column_name === "shareSex");
    if (I6COL) { const n6 = await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND status NOT IN ('HELD', 'SOLD') AND ("shareSex" IS NOT NULL OR "paxTypeId" IS NOT NULL)`, [depId]); if (n6) bad.push(`I-6 เตียงที่ไม่ใช่ HELD/SOLD มีเพศ/ประเภทคน ${n6} แถว`); }
    const hids = [...new Set(us.filter((u) => u.holdId).map((u) => String(u.holdId)))];
    const holds = new Map((await q<Rec>(`SELECT h.id, h.status, h."unitIds", h."qtyPublic", h."qtyAllot", h."bookingId", b.status AS bst FROM "TripHold" h LEFT JOIN "TripBooking" b ON b.id = h."bookingId" WHERE h.id = ANY($1::text[])`, [hids])).map((h) => [String(h.id), h] as [string, Rec]));
    const items = new Map((await q<Rec>(`SELECT id, "bookingId", active FROM "TripBookingItem" WHERE id = ANY($1::text[])`, [us.filter((u) => u.bookingItemId).map((u) => String(u.bookingItemId))])).map((i) => [String(i.id), i] as [string, Rec]));
    for (const u of us) {
      if (u.status === "HELD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "ACTIVE" || !strs(h.unitIds).includes(String(u.id))) { bad.push(`I-4 เตียง HELD ${String(u.id).slice(-6)} ไม่ชี้ hold ACTIVE ที่มี id ใน unitIds (${fmt(h ? [h.status, strs(h.unitIds).length] : null)})`); break; }
      }
      if (u.status === "SOLD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "CONVERTED" || h.bookingId === null || !ACTIVE_BK.includes(String(h.bst))) { bad.push(`I-4 เตียง SOLD ${String(u.id).slice(-6)} ไม่ชี้ hold CONVERTED ของการจอง active (${fmt(h ? [h.status, h.bst] : null)})`); break; }
        if (u.bookingItemId !== null) { const it = items.get(String(u.bookingItemId)); if (!it || it.active !== true || it.bookingId !== h.bookingId) { bad.push(`I-4 เตียง SOLD ชี้บรรทัดที่ไม่ active/ไม่ใช่ของการจอง`); break; } }
      }
    }
    const act = await q<Rec>(`SELECT id, "unitIds", "qtyPublic", "qtyAllot" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [depId]);
    const sumAct = act.reduce((s, h) => s + num(h.qtyPublic) + num(h.qtyAllot), 0);
    if (sumAct !== num(d.held)) bad.push(`I-5 held ${String(d.held)} ≠ Σ hold ACTIVE ${sumAct}`);
    for (const h of act) { const u = strs(h.unitIds); if (u.length && (u.length !== num(h.qtyPublic) || num(h.qtyAllot) !== 0 || us.filter((x) => x.holdId === h.id && x.status === "HELD").length !== u.length)) { bad.push(`I-5 hold ${String(h.id).slice(-6)} |unitIds| ${u.length} · qtyPublic ${String(h.qtyPublic)} · แถว HELD ไม่ตรง`); break; } }
    if (d.v) {
      const ver = (await q<Rec>(`SELECT status, "vesselId" FROM "VesselDeckPlanVersion" WHERE id = $1`, [d.v]))[0];
      const di = DCORE?.departureIntegrity;
      if (typeof di !== "function") bad.push("ไม่มี departureIntegrity");
      else { const ig = (di as AnyFn)(ver ? { rows: await rowsOf(String(d.v)), vesselOk: ver.vesselId === d.ves, status: ver.status } : null, us, { capacity: num(d.capacity), sold: num(d.sold), held: num(d.held), reserved: num(d.reserved) }); if (ig) bad.push(`I-3 departureIntegrity: ${fmt(ig)}`); }
    }
    return bad;
  };
  const binv = async (depId: string, what = ""): Promise<void> => { const b = await invOf(depId); if (b.length) throw new AssertFail(`${what} ข้อคงที่: ${b.slice(0, 4).join(" · ")}`); };
  // ── ctx ของทางขาย ──
  const SC = (o: { unit?: string; tenant?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U[o.tenant === tB ? "ob" : "oa"] ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const SCB = (now?: Date) => SC({ tenant: tB, unit: uB, now });
  const PUB = (now?: Date): Rec => SC({ ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` }, now });
  const key = () => `qck${hex(8)}`;
  const hold = (ctx: Rec, dep: string, unitIds: string[], o: { qty?: number; purpose?: string; bookingId?: string; idem?: string; capKey?: string } = {}) =>
    tsoft("placeHold", ctx, { departureId: dep, qty: o.qty ?? unitIds.length, unitIds, idempotencyKey: o.idem ?? key(), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}), ...(o.capKey ? { capKey: o.capKey } : {}) });
  const holdOk = async (ctx: Rec, dep: string, unitIds: string[], o: Parameters<typeof hold>[3] = {}): Promise<string> => String(V(await hold(ctx, dep, unitIds, o), "placeHold เตียง").holdId);
  const sweep = (now: Date, tid = tA) => tsoft("runExpireHolds", now, { tenantIds: [tid] });
  /** runExpireHolds คืน {expired, departures, offered, failed} (ไม่ใช่ {ok}) — สำเร็จ = ไม่ throw + failed ว่าง */
  const sweepOk = (r: Rec, what: string): Rec => { if (r.ok === "THROW" || r.ok === false || asArr(r.failed).length) throw new AssertFail(`${what}: ${fmt(r)}`); return r; };
  const inTx = async (body: (tx: unknown) => Promise<unknown>, tid = tA, uid = uA): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId: tid, unitId: uid })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { return R(await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 })); }
    catch (e) { const c = (e as { code?: unknown; details?: unknown }).code; return typeof c === "string" ? { ok: false, code: c, details: (e as { details?: unknown }).details ?? null, thrown: true } : { ok: "THROW", e: errMsg(e) }; }
  };
  /** ยืนยัน hold เตียงผ่านการจอง (ทางเดียวที่ถูกตาม MJ-3(ก)) */
  const convertFor = (holdId: string, bookingId: string, now = NOW) => inTx((tx) => (CAP?.convertHoldForBookingInTx as AnyFn)(tx, SC({ now }), { holdId }, bookingId) as Promise<unknown>);
  const returnInTx = (dep: string, qty: number, bookingId?: string, now = NOW) => inTx((tx) => trf("returnSoldInTx")(tx, SC({ now }), { departureId: dep, qty, ...(bookingId ? { bookingId } : {}) }) as Promise<unknown>);

  // ── การจองด้วยบริการจริง (a3: ห้าม STAND-IN — ไม่มี standIn/berthBooking ในไฟล์นี้ · A3-M1) ──
  const lineOf = (p: Prod, dep: string, a: number): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  let bkN = 0;
  const booker = () => { bkN++; return { name: `ลูกค้าทดสอบ L14 ${bkN}`, phone: `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}` }; };
  const quote = async (ctx: Rec, lines: Rec[]) => V(await tsoft("quoteTrips", ctx, { lines }, {}), "quoteTrips");
  type Bk = { id: string; holdId: string; dep: string; payable: number };
  /** STAFF bookTripsNow (PAY_LATER ⇒ CONFIRMED + hold CONVERTED · PAY_NOW ⇒ HOLD + hold PAYMENT ACTIVE) บนรอบนับที่นั่ง */
  const book = async (p: Prod, dep: string, o: { a?: number; pay?: "PAY_LATER" | "PAY_NOW"; now?: Date } = {}): Promise<Bk> => {
    const ctx = SC({ now: o.now ?? NOW }); const lines = [lineOf(p, dep, o.a ?? 2)];
    const qv = await quote(ctx, lines);
    const v = await tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" } }, {});
    const ref = asArr(okR(v, "bookTripsNow").value)[0] ?? {};
    const id = String(ref.bookingId);
    const h = (await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [id]))[0]?.id ?? "";
    const snap = R((await bkRow(id)).policySnapshot);
    return { id, holdId: h, dep, payable: num(R(snap.totals).payableSatang) };
  };
  const refundFlow = async (b: Bk, now = at(2 * HOUR)): Promise<Rec> => {
    const ctx = SC({ now });
    const r = V(await tsoft("requestTripRefund", ctx, { bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), "requestTripRefund");
    if (r.status === "QUOTED") V(await tsoft("decideTripRefund", ctx, { requestId: r.requestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "decideTripRefund");
    return tsoft("executeTripRefund", ctx, { requestId: r.requestId, idempotencyKey: `x${hex(6)}` });
  };
  // ORACLE-EDIT L1.4a1a r1 (ผู้เขียนข้อสอบ · ตรวจกับโค้ดแล้ว): บริการยกเลิกรอบนับ confirmBookings เฉพาะการจองที่ขายแล้ว (cancel-departure.ts:53 SOLD · :231–232)
  //   เดิมนับ HOLD/PENDING ด้วย ⇒ C-3 ได้ BOOKINGS_CHANGED ก่อนถึงทางปล่อยเตียง (ข้อสอบผิด · ผู้สร้างรายงานถูก)
  const confirmBookingsOf = (dep: string) => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 AND status = ANY($2::text[])`, [dep, ["CONFIRMED", "PART_PAID", "PAID"]]);
  const cancelDep = async (dep: string, now = at(HOUR)) => fsoft(TR?.cancelDepartureWithBookings, "cancelDepartureWithBookings", OA(), { unitId: uA, departureId: dep, expectedVersion: num((await depRow(dep)).version), kind: "EXTERNAL", reason: "พายุเข้า ทดสอบยกเลิกรอบ", confirmBookings: await confirmBookingsOf(dep), idempotencyKey: `cd${hex(6)}` }, { now });
  const revOf = async (vid: string) => Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [vid]))[0]?.r ?? 0);
  const preview = (vid: string) => fsoft(DPL?.previewImpact, "previewImpact", OA(), { unitId: uA, versionId: vid, effectiveFrom: EFF2 });
  const publishV = async (vid: string, o: { pin?: string[]; token?: string } = {}) => fsoft(DPL?.publishVersion, "publishVersion", OA(), { unitId: uA, versionId: vid, expectedRevision: await revOf(vid), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, ...(o.token ? { impactToken: o.token } : {}), pin: (o.pin ?? []).map((departureId) => ({ departureId })) });
  const retireV = (vid: string) => fsoft(DPL?.retireVersion, "retireVersion", OA(), { unitId: uA, versionId: vid, idempotencyKey: `qc-${hex(8)}` });
  const depImpact = (r: Rec, dep: string) => asArr(R(r.report).departures).find((x) => x.departureId === dep) ?? {};
  /** ตรวจรูป {ok} ของการถือที่แพ้: BERTH_TAKEN เท่านั้น */
  const taken = (r: Rec, what: string) => failR(r, "BERTH_TAKEN", what);

  // ═══════════════ ตัวช่วยของรอบ a1b ═══════════════
  let VES: Ves | null = null; let PRD: Prod | null = null;
  const fx = async () => { needSetup(); if (!VES) VES = await mkVes("FX"); if (!PRD) PRD = await mkProd(VES); return { v: VES, p: PRD }; };
  let dateN = 0;
  const nextDate = () => `2027-05-${pad(10 + (dateN++ % 18), 2)}`;
  /** id VesselCabin ของผังที่รอบชี้ ตามรหัสเคบิน */
  const cab = async (dep: string, code: string): Promise<string> => (await q<{ id: string }>(`SELECT c.id FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.id ?? `nocab-${code}`;
  const cabs = async (dep: string, codes: string[]) => Promise.all(codes.map((c) => cab(dep, c)));
  type Pax = { a?: number; c?: number; i?: number };
  const paxOf = (p: Prod, x: Pax): Rec[] => [[p.adult, x.a ?? 0], [p.child, x.c ?? 0], [p.infant, x.i ?? 0]].filter(([, n]) => Number(n) > 0).map(([paxTypeId, qty]) => ({ paxTypeId, qty }));
  /** บรรทัดเตียง (SN-1): เหมาเคบิน (wholeCabinIds) + เตียงเสริม (unitIds) */
  const bl = (p: Prod, dep: string, wholeCabinIds: string[], x: Pax = { a: 2 }, o: { unitIds?: string[]; extras?: Rec[]; promo?: string } = {}): Rec => ({
    productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: paxOf(p, x), ...(wholeCabinIds.length ? { wholeCabinIds } : {}), ...(o.unitIds ? { unitIds: o.unitIds } : {}), extras: o.extras ?? [], ...(o.promo ? { promoCode: o.promo } : {}),
  });
  const tl = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  const qt = (ctx: Rec, lines: Rec[]) => tsoft("quoteTrips", ctx, { lines }, {});
  const qtl = (ctx: Rec, line: Rec) => fsoft(PRC?.quoteTripLine ?? TR?.quoteTripLine, "quoteTripLine", ctx, line, {});
  type HB = { r: Rec; v: Rec; q: Rec; lines: Rec[]; key: string; ctx: Rec };
  const holdB = async (ctx: Rec, lines: Rec[], o: { key?: string; purpose?: "SHOP_CONFIRM"; split?: boolean; q?: Rec; token?: string } = {}): Promise<HB> => {
    const qv = o.q ?? V(await qt(ctx, lines), "quoteTrips");
    const key = o.key ?? `h${hex(6)}`;
    const r = await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: key, ...(o.purpose ? { holdPurpose: o.purpose } : {}), ...(o.split ? { acceptSplit: true } : {}), ...(o.token ? { basketToken: o.token } : {}) }, {});
    return { r, v: R(r.value), q: qv, lines, key, ctx };
  };
  const holdBOk = async (ctx: Rec, lines: Rec[], o: Parameters<typeof holdB>[2] = {}): Promise<HB> => { const h = await holdB(ctx, lines, o); okR(h.r, "holdTrips"); return h; };
  const confirmB = async (h: HB, o: { ctx?: Rec; pay?: "PAY_LATER" | "PAY_NOW"; lines?: Rec[]; q?: Rec | null; onExpired?: "REHOLD"; split?: boolean; key?: string } = {}): Promise<Rec> => {
    const ctx = o.ctx ?? h.ctx; const lines = o.lines ?? h.lines;
    const qv = o.q === null ? h.q : (o.q ?? V(await qt(ctx, lines), "quoteTrips (ยืนยัน)"));
    return tsoft("confirmTrips", ctx, { basketId: h.v.basketId, holdIds: h.v.holdIds, idempotencyKey: o.key ?? `c${hex(6)}`, quoteId: qv.quoteId, quote: { lines }, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.onExpired ? { onExpired: o.onExpired } : {}), ...(o.split ? { acceptSplit: true } : {}) }, {});
  };
  const bookNowB = async (ctx: Rec, lines: Rec[], o: { split?: boolean; q?: Rec; pay?: "PAY_LATER" | "PAY_NOW" } = {}): Promise<Rec> => {
    const qv = o.q ?? V(await qt(ctx, lines), "quoteTrips");
    return tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.split ? { acceptSplit: true } : {}) }, {});
  };
  const refs = (r: Rec) => asArr(r.value);
  const basketRows = async (basketId: unknown) => q<Rec>(`SELECT id, status FROM "TripBooking" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]);
  const holdsOfBasket = async (basketId: unknown) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "expiresAt", "bookingId", "departureId" FROM "TripHold" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]);
  const nBaskets = () => n1(`SELECT count(*)::int AS n FROM "SellBasket" WHERE "tenantId" = $1`, [tA]);
  const nHolds = () => n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tA]);
  const nBookings = () => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]);
  /** ไม่มีการเขียน: ตะกร้า/hold/การจอง/เตียง/ตัวนับเท่าเดิม */
  const snap = async (deps: string[]) => JSON.stringify([await nBaskets(), await nHolds(), await nBookings(), ...(await Promise.all(deps.map(async (d) => [await fpUnits(d), await counters(d)])))]);
  const sameSnap = async (s0: string, deps: string[], what: string) => eq(await snap(deps), s0, `${what}: มีการเขียน`);
  /** ผลแกนจริง: loadPricingInput ของบรรทัดที่ไม่มีเตียง + cabinTypeId → resolveTripPrice (ฟังก์ชันบริสุทธิ์ของแกน) */
  const coreOf = async (ctx: Rec, line: Rec, cabinTypeId: string | null): Promise<Rec> => {
    const lpi = PRC?.loadPricingInput, rtp = PCORE?.resolveTripPrice; if (typeof lpi !== "function" || typeof rtp !== "function") throw new AssertFail("ไม่มี loadPricingInput/resolveTripPrice");
    const { wholeCabinIds: _w, unitIds: _u, ...plain } = line;
    const li = R(await (lpi as AnyFn)(ctx, plain, {})); if (li.ok !== true) throw new AssertFail(`loadPricingInput: ${fmt(li)}`);
    const input = { ...R(li.value), ...(cabinTypeId ? { cabinTypeId } : {}) };
    const r = R((rtp as AnyFn)(input)); if (r.ok !== true) return r;
    return R(r.value);
  };
  const moneyView = (pq: Rec) => ({ totals: pq.totals, items: asArr(pq.items).map((i) => [i.kind, i.itemRef ?? i.label, i.qty, i.unitMinor, i.amountSatang, i.vatSatang ?? null]) });
  const ctOf = async (dep: string, code: string) => (await q<{ t: string }>(`SELECT c."cabinTypeId" AS t FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.t ?? "";
  const extraUnit = async (dep: string, cabCode: string) => (await unitsOf(dep)).find((u) => u.cab === cabCode && u.kind === "EXTRA")?.id ?? "";
  /** PRICE_MISSING ของแกน = VALIDATION details.reason PRICE_MISSING (หรือรหัสตรง) */
  const priceMissing = (r: Rec, what: string) => { if (!(r.ok === false && (r.code === "PRICE_MISSING" || reasonOf(r) === "PRICE_MISSING"))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง PRICE_MISSING`); };
  const quoteLinePayable = (qv: Rec, i: number) => asArr(asArr(qv.lines)[i]?.items).reduce((s, it) => s + num(R(it.amount).satang), 0);

  // ═══════════════ ตัวช่วยของรอบ a2 ═══════════════
  const SEXRE = /berthSex|shareSex|"sex"\s*:/;
  type Sex = "M" | "F" | "X";
  const t31 = (dep: string, value: string) => setS(tA, "oa", [{ key: "trips.pax.cabinSharing", scope: "DEPARTURE", scopeId: dep, value }]);
  const sw = (dep: string, on: boolean) => setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope: "DEPARTURE", scopeId: dep, value: on }]);
  /** รอบเตียงพร้อมกติกาแชร์ (ตั้งค่าระดับรอบ ⇒ ข้อไม่รบกวนกัน) */
  const shareDep = async (mode: "SAME_GENDER" | "ANY" | "SHOP_CONFIRM", on = false, o: { v?: Ves; p?: Prod } = {}) => {
    const f = o.v && o.p ? { v: o.v, p: o.p } : await fx(); const d = await mkBerthDep(f.v, f.p, nextDate()); await t31(d, mode); await sw(d, on); return { ...f, d };
  };
  const berthOf = async (dep: string, cabin: string, bc: string) => (await unitsOf(dep)).find((u) => u.cab === cabin && u.bc === bc)?.id ?? "";
  const sexMap = (ids2: string[], s: Sex | Sex[]): Rec[] => ids2.map((unitId, i) => ({ unitId, sex: Array.isArray(s) ? s[i] : s }));
  /** placeHold แยกเตียง (SN-1 a2: holdInput.berthSex/confirmShare/extraBerthPaxTypeId) */
  const holdS = (dep: string, unitIds: string[], o: { sex?: Sex | Sex[]; confirm?: boolean; purpose?: string; ctx?: Rec; bookingId?: string } = {}) =>
    tsoft("placeHold", o.ctx ?? SC(), { departureId: dep, qty: unitIds.length, unitIds, idempotencyKey: key(), ...(o.sex ? { berthSex: sexMap(unitIds, o.sex) } : {}), ...(o.confirm ? { confirmShare: true } : {}), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}) });
  /** บรรทัด BERTH ของตะกร้า (unitIds เตียงหลัก · ไม่มี wholeCabinIds) */
  const sl = (p: Prod, dep: string, unitIds: string[], x: Pax = { a: 1 }, o: { sex?: Sex | Sex[]; confirm?: boolean } = {}): Rec => ({
    productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: paxOf(p, x), unitIds, extras: [], ...(o.sex ? { berthSex: sexMap(unitIds, o.sex) } : {}), ...(o.confirm ? { confirmShare: true } : {}),
  });
  const sexOf = async (dep: string) => Object.fromEntries((await q<Rec>(`SELECT id, "shareSex" FROM "TripUnit" WHERE "departureId" = $1`, [dep])).map((r) => [String(r.id), r.shareSex ?? null]));
  const unitCols = async (id: string) => (await q<Rec>(`SELECT status, "shareSex", "paxTypeId" FROM "TripUnit" WHERE id = $1`, [id]))[0] ?? {};

  // ═══════════════ ตัวช่วยของรอบ a3 ═══════════════
  const LATE_AT = at(2 * HOUR);
  const GA = (): Rec => ({ tenantId: tA, unitId: uA, tz: "Asia/Bangkok" });
  const GB = (): Rec => ({ tenantId: tB, unitId: uB, tz: "Asia/Bangkok" });
  const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
  /** คีย์ของ hold ที่ฟื้น = "late_"+sha40 ผ่านตัวกำหนดขอบเขตของ insertHoldInTx (st:<ผู้รับเงิน>:<คีย์>@<หน่วย> · วัดจากทางทัวร์ PC-4) */
  const lateHoldKey = (bookingId: string, idem: string) => `st:${U.oa}:late_${sha256(`late:${uA}:${bookingId}:${idem}`).slice(0, 40)}@${uA}`;
  type LB = { id: string; dep: string; holdId: string; unitIds: string[]; payable: number; seats: number; v: Ves; p: Prod };
  /**
   * ฟิกซ์เจอร์การจองที่หมดเวลาบนรอบเตียง (A3-M1 · ทางจริง): bookTripsNow STAFF/COUNTER PAY_NOW (เหมาเคบิน wholeCabinIds [+ เตียงเสริม] หรือบรรทัด BERTH) ณ at0
   * → hold PAYMENT ACTIVE มี unitIds → runExpireHolds ณ sweepAt ⇒ การจอง EXPIRED · hold EXPIRED (unitIds คงอยู่) · เตียง FREE
   */
  const lateBooking = (o: { cabins?: string[]; extra?: boolean; a?: number; split?: [string, string][]; d?: string; v?: Ves; p?: Prod; at0?: number; sweepAt?: number } = {}): Promise<LB> => fixt("การจองหมดเวลาบนรอบเตียง (bookTripsNow PAY_NOW → กวาด)", async () => {
    const f = o.v && o.p ? { v: o.v, p: o.p } : await fx();
    const d = o.d ?? (await mkBerthDep(f.v, f.p, nextDate()));
    const now = at(o.at0 ?? 0);
    let line: Rec; let seats: number;
    if (o.split) { const us: string[] = []; for (const [c, b] of o.split) us.push(await berthOf(d, c, b)); line = sl(f.p, d, us, { a: us.length }); seats = us.length; }
    else { const cabins = o.cabins ?? ["D1"]; const ex = o.extra ? [await extraUnit(d, cabins[0] ?? "")] : undefined; line = bl(f.p, d, await cabs(d, cabins), { a: o.a ?? 2 }, ex ? { unitIds: ex } : {}); seats = o.a ?? 2; }
    const ref = refs(okR(await bookNowB(SC({ now }), [line], { pay: "PAY_NOW" }), "bookTripsNow PAY_NOW"))[0] ?? {};
    const id = String(ref.bookingId); eq(ref.status, "HOLD", "สถานะหลังจอง");
    const h = (await q<Rec>(`SELECT id, "unitIds", status, purpose FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC, id DESC LIMIT 1`, [id]))[0] ?? {};
    ok(h.status === "ACTIVE" && h.purpose === "PAYMENT" && strs(h.unitIds).length === seats, `hold ของการจอง ${fmt(h)}`);
    sweepOk(await sweep(at(o.sweepAt ?? (o.at0 ?? 0) + 30 * MIN)), "กวาด");
    const bk = await bkRow(id); eq([bk.status, (await holdRow(String(h.id))).status], ["EXPIRED", "EXPIRED"], "หมดเวลา");
    return { id, dep: d, holdId: String(h.id), unitIds: sorted(strs(h.unitIds)), payable: num(R(R(bk.policySnapshot).totals).payableSatang), seats, v: f.v, p: f.p };
  });
  /** การจองทัวร์คู่เทียบ (รอบนับที่นั่ง · ทางเดิม W1.4) หมดเวลาแล้ว */
  const tourExpired = (p?: Prod): Promise<LB> => fixt("การจองทัวร์หมดเวลา", async () => {
    const f = await fx(); const pp = p ?? f.p; const dep = await mkSeatDep(pp, nextDate()); const b = await book(pp, dep, { pay: "PAY_NOW" });
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(b.id)).status, "EXPIRED", "หมดเวลา");
    return { id: b.id, dep, holdId: b.holdId, unitIds: [], payable: b.payable, seats: 2, v: f.v, p: pp };
  });
  const lateIn = async (b: { id: string; payable: number }, o: { amount?: number; key?: string; ref?: string } = {}): Promise<Rec> => ({ unitId: uA, bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), amountSatang: o.amount ?? b.payable, tender: "TRANSFER", reference: o.ref ?? `L14A3 ${hex(4)}`, idempotencyKey: o.key ?? `lt${hex(8)}` });
  const acceptRaw = (input: Rec, now = LATE_AT, ctx: Rec = OA()) => fsoft(TR?.acceptLatePayment, "acceptLatePayment", ctx, input, { now });
  const quoteRaw = (bookingId: string, amount?: number, now = LATE_AT, ctx: Rec = OA()) => fsoft(TR?.quoteLatePayment, "quoteLatePayment", ctx, { unitId: uA, bookingId, ...(amount !== undefined ? { amountSatang: amount } : {}) }, { now });
  type QPair = { what: string; berth: boolean; pred: unknown[]; act: unknown[]; left: number; seats: number };
  const QPAIRS: QPair[] = [];
  /** ทำนาย (quoteLatePayment ยอดเดียวกัน) แล้วรับจริง — จดคู่ให้ Q-5 */
  const lateQA = async (what: string, b: { id: string; payable: number; unitIds?: string[] }, o: { amount?: number; key?: string; ref?: string } = {}, now = LATE_AT) => {
    const inp = await lateIn(b, o); const qr = await quoteRaw(b.id, num(inp.amountSatang), now); const r = await acceptRaw(inp, now);
    if (qr.ok === true && r.ok === true) { const qv = R(qr.value), rv = R(r.value); QPAIRS.push({ what, berth: (b.unitIds ?? []).length > 0, pred: [R(qv.predicted).outcome, R(qv.predicted).reason ?? null], act: [rv.outcome, rv.reason ?? null], left: num(qv.seatsLeftNow), seats: num(qv.seats) }); }
    return { inp, q: qr, r };
  };
  const unitRows = async (idsX: string[]) => q<Rec>(`SELECT id, status, "holdId", "bookingItemId", "shareSex", "paxTypeId" FROM "TripUnit" WHERE id = ANY($1::text[]) ORDER BY id`, [idsX]);
  const holdsOfBk = async (bid: string) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "qtyAllot", "bookingId", "idempotencyKey" FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const moneyOf = async (bid: string) => q<Rec>(`SELECT kind, "amountSatang", "dueId" FROM "TripMoneyEvent" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const refundsOf = async (bid: string) => q<Rec>(`SELECT id, status, "amountSatang", computed FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const noIntegrity = (rs: Rec[], what: string) => { for (const r of rs) if (/INTEGRITY|LATE_REVIVE_HOLD_FAILED/.test(JSON.stringify(r))) throw new AssertFail(`${what}: เกิด INTEGRITY ${fmt(r)}`); };
  /** ผล REVIVED บนรอบเตียงครบสัญญา SN-5 + ข้อคงที่ */
  const revivedOk = async (b: LB, r: Rec, inp: Rec, what: string, o: { status?: string } = {}): Promise<{ val: Rec; newHold: string }> => {
    const val = V(r, what); eq([val.outcome, val.reason ?? null, val.replayed], ["REVIVED", null, false], `${what}: ผล`);
    if (o.status) eq(val.status, o.status, `${what}: สถานะ`);
    eq((await bkRow(b.id)).status, val.status, `${what}: สถานะการจองตรงผล`);
    const hs = await holdsOfBk(b.id); const old = hs.find((h) => h.id === b.holdId); const nw = hs.filter((h) => h.id !== b.holdId);
    eq(old ? [old.status, sorted(strs(old.unitIds))] : null, ["EXPIRED", b.unitIds], `${what}: hold เดิมไม่ถูกแตะ`);
    eq(nw.length, 1, `${what}: hold ใหม่ 1 ตัว ${fmt(nw)}`);
    const h = nw[0] ?? {};
    eq([h.status, h.purpose, sorted(strs(h.unitIds)), num(h.qtyPublic), num(h.qtyAllot), h.idempotencyKey], ["CONVERTED", "PAYMENT", b.unitIds, b.unitIds.length, 0, lateHoldKey(b.id, String(inp.idempotencyKey))], `${what}: hold ใหม่`);
    const us = await unitRows(b.unitIds); eq(us.length, b.unitIds.length, `${what}: เตียงเดิมครบ`);
    eq(us.map((u) => [u.status, u.holdId, u.shareSex ?? null, u.paxTypeId ?? null]), us.map(() => ["SOLD", h.id, null, null]), `${what}: เตียงเดิม SOLD ผูก hold ใหม่ · ไม่มีเพศ/ประเภทคน`);
    const items = us.map((u) => u.bookingItemId); ok(items.length > 0 && items.every((x) => x !== null), `${what}: bookingItemId ว่าง ${fmt(items)}`);
    const its = await q<Rec>(`SELECT id, "bookingId", active, kind FROM "TripBookingItem" WHERE id = ANY($1::text[])`, [[...new Set(items.map(String))]]);
    ok(its.length === new Set(items.map(String)).size && its.every((i) => i.bookingId === b.id && i.active === true && i.kind === "SEAT"), `${what}: บรรทัดที่ผูก ${fmt(its)}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "holdId" = $1 AND NOT (id = ANY($2::text[]))`, [h.id, b.unitIds]), 0, `${what}: hold ใหม่ไม่ผูกเตียงอื่น`);
    await binv(b.dep, what);
    return { val, newHold: String(h.id) };
  };
  /** เงินของผล REFUND (SN-6) */
  const refundMoneyOk = async (b: { id: string }, val: Rec, amount: number, what: string) => {
    eq((await moneyOf(b.id)).map((e) => [e.kind, num(e.amountSatang), e.dueId]), [["RECEIVED", amount, null]], `${what}: ใบรับไม่ผูกงวด 1 แถว`);
    eq((await refundsOf(b.id)).map((x) => [x.status, num(x.amountSatang), R(x.computed).path, x.id]), [["QUOTED", amount, "LATE_PAYMENT", val.refundRequestId]], `${what}: คำขอคืนเต็ม`);
    eq([(await bkRow(b.id)).status, num(val.refundSatang), val.status], ["EXPIRED", amount, "EXPIRED"], `${what}: การจองคง EXPIRED · ยอดคืน`);
  };
  /** ผล REFUND บนรอบเตียง: เหตุ · เงิน · ไม่มี hold ใหม่ · เตียง/ตัวนับไม่ถูกแตะ · ข้อคงที่ */
  const refundOk = async (b: LB, r: Rec, inp: Rec, reason: string | string[], fp0: string, c0: number[], what: string): Promise<Rec> => {
    noIntegrity([r], what);
    const val = V(r, what); const rs = typeof reason === "string" ? [reason] : reason;
    ok(val.outcome === "REFUND" && rs.includes(String(val.reason)), `${what}: ได้ ${fmt([val.outcome, val.reason])} ต้อง REFUND ${rs.join("|")}`);
    await refundMoneyOk(b, val, num(inp.amountSatang), what);
    eq((await holdsOfBk(b.id)).length, 1, `${what}: ไม่มี hold ใหม่`);
    eq([await fpUnits(b.dep), await counters(b.dep)], [fp0, c0], `${what}: เตียง/ตัวนับไม่ถูกแตะ`);
    await binv(b.dep, what);
    return val;
  };
  const state0 = async (dep: string) => ({ fp: await fpUnits(dep), c: await counters(dep) });
  const sqlOf = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[] }> => { sqlLog.length = 0; logging = true; let r: T; try { r = await f(); } finally { logging = false; } return { r, sql: [...sqlLog] }; };
  /** เรียก berthReviveFactsTx ในธุรกรรมของร้าน A (lock ⇒ ถือ 1a ก่อน) — คืนผล + SQL ของตัวช่วยเท่านั้น */
  const bfCall = async (dep: string, unitIds: string[], lock: boolean, o: { gate?: Rec; tid?: string; uid?: string; row?: Rec } = {}): Promise<{ out: Rec; sql: string[] }> => {
    const f = CAP?.berthReviveFactsTx; if (typeof f !== "function") throw new NotBuilt("capacity ไม่มี berthReviveFactsTx");
    let out: Rec = {}; let sql: string[] = [];
    const r = await inTx(async (tx) => {
      const dr = o.row ?? R(await (lock ? (CAP?.lockDepartureWithPlan as AnyFn)(tx, GA(), dep) : (CAP?.readDepartureWithPlanTx as AnyFn)(tx, GA(), dep)));
      const m = await sqlOf(async () => R(await (f as AnyFn)(tx, o.gate ?? GA(), dr, unitIds, { lock }))); out = m.r; sql = m.sql; return { ok: true };
    }, o.tid ?? tA, o.uid ?? uA);
    okR(r, "ธุรกรรม bf"); return { out, sql };
  };
  const bfView = (o: Rec) => [o.reviveable, o.free, o.cabinTypeId ?? null];
  // ── ค่าตรึงทางทัวร์ (OC-14 · วัดบนฐาน @4e419a894 หลังอุ่นเครื่อง) ──
  const N_PINS = { acceptRevived: 59, acceptRefund: 43, quote: 22 }; // วัดรอบ 0 บน @4e419a894 (ข้อมูล N-1…N-3)
  const VM_SQL_PIN = 7; // OC-8 · วัดรอบ 0 บน @4e419a894 (เรือเล็ก 7 = เรือ 30 เคบิน 7) · loadBerthMapVM (canViewBookings + canViewPassengers) บนฐาน
  /** จำนวนคำสั่งของ VM (สิทธิ์ครบ) บนเรือ 10 เคบิน และ 30 เคบิน (มีถือ/ขาย/รอชำระ) หลังอุ่นแคช */
  const vmBudget = async (): Promise<{ small: number; big: number }> => {
    const f = BMAP?.loadBerthMapVM; if (typeof f !== "function") throw new AssertFail("ไม่มี loadBerthMapVM");
    const fr = await fixt("เรือ 30 เคบิน + เรือ 10 เคบิน", async () => {
      const big = await mkVes("V8", { spec: Array.from({ length: 30 }, (_, i) => cS(`S${pad(i + 1, 2)}`)) }); const pb = await mkProd(big); const db2 = await mkBerthDep(big, pb, nextDate());
      await holdOk(SC(), db2, await ids(db2, ["S01"])); okR(await bookNowB(SC(), [bl(pb, db2, await cabs(db2, ["S02"]))]), "ขาย"); okR(await bookNowB(SC(), [bl(pb, db2, await cabs(db2, ["S03"]))], { pay: "PAY_NOW" }), "รอชำระ");
      const { v, p } = await fx(); const d1 = await mkBerthDep(v, p, nextDate()); await holdOk(SC(), d1, await ids(d1, ["D1"])); okR(await bookNowB(SC(), [bl(p, d1, await cabs(d1, ["D2"]))]), "ขาย D2");
      return { d1, db2 };
    });
    const call = (d: string) => (f as AnyFn)(SC(), { unitId: uA, departureId: d }, { canViewBookings: true, canViewPassengers: true }) as Promise<unknown>;
    await call(fr.d1); await call(fr.db2);
    return { small: (await sqlOf(() => call(fr.d1))).sql.length, big: (await sqlOf(() => call(fr.db2))).sql.length };
  };
  let nWarmed = false;
  /** อุ่นทางทัวร์ครั้งเดียว (โมดูล/แคชค่าตั้ง) ก่อนนับ SQL ของหมวด N */
  const nWarm = async () => { if (nWarmed) return; nWarmed = true; await fixt("อุ่นทางทัวร์", async () => { const b = await tourExpired(); await acceptRaw(await lateIn(b)); const c = await tourExpired(); await quoteRaw(c.id, c.payable); await acceptRaw(await lateIn(c, { amount: c.payable + 1 })); }); };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: facade · ฟิกซ์เจอร์ทางจริง (snapshot มีผัง) · สองการเชื่อมต่อ · ทัวร์ยังฟื้น · ตัวนับ SQL · ตัวตรวจข้อคงที่กัด");
  await st("PC-1", "facade/โมดูลมีครบ (acceptLatePayment quoteLatePayment placeHold releaseHold holdTrips bookTripsNow quoteTrips runExpireHolds requestTripRefund decideTripRefund executeTripRefund cancelDepartureWithBookings runPdpaPurge recordTripPayment · berth-map.loadBerthMapVM · deckplan.repointDepartures · capacity.lockDepartureWithPlan/readDepartureWithPlanTx · departureIntegrity)", () => {
    needSetup();
    const miss = ["acceptLatePayment", "quoteLatePayment", "placeHold", "releaseHold", "holdTrips", "bookTripsNow", "quoteTrips", "runExpireHolds", "requestTripRefund", "decideTripRefund", "executeTripRefund", "cancelDepartureWithBookings", "runPdpaPurge", "recordTripPayment"].filter((n) => typeof TR?.[n] !== "function");
    if (typeof BMAP?.loadBerthMapVM !== "function") miss.push("berth-map.loadBerthMapVM");
    if (typeof DPL?.repointDepartures !== "function") miss.push("deckplan.repointDepartures");
    for (const n of ["lockDepartureWithPlan", "readDepartureWithPlanTx"]) if (typeof CAP?.[n] !== "function") miss.push(`capacity.${n}`);
    if (typeof DCORE?.departureIntegrity !== "function") miss.push("deckplan-core.departureIntegrity");
    eq(miss, [], "ขาด");
  });
  await st("PC-2", "ฟิกซ์เจอร์ทางจริง (A3-M1): bookTripsNow PAY_NOW เหมา D1 บนรอบเตียง ⇒ policySnapshot.deckPlanVersionId = ผังของรอบ · hold PAYMENT unitIds = เตียงหลัก D1 · กวาด ⇒ การจอง/hold EXPIRED · unitIds คงอยู่ · เตียง FREE ไม่ผูก · ข้อคงที่", async () => {
    const b = await lateBooking({ cabins: ["D1"] });
    eq(R((await bkRow(b.id)).policySnapshot).deckPlanVersionId, (await depRow(b.dep)).v, "snapshot.deckPlanVersionId");
    ok(typeof (await depRow(b.dep)).v === "string", "รอบเป็นรอบเตียง");
    eq(b.unitIds, sorted(await ids(b.dep, ["D1"])), "unitIds = เตียงหลัก D1");
    eq((await unitRows(b.unitIds)).map((u) => [u.status, u.holdId, u.bookingItemId]), b.unitIds.map(() => ["FREE", null, null]), "เตียง FREE");
    await binv(b.dep, "หลังกวาด");
  });
  await st("PC-3", "สองการเชื่อมต่อจริง (ผู้รอ 1 · wait_event_type Lock) — กลไกเดียวกับ a2", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const b = await lockDep(d); const o = await newClient();
    try { await o.query("BEGIN"); let done = false; const pr = o.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d]).then(() => { done = true; }); ok((await waitBlocked(await pidOf(b), 1)) === 1 && !done, "ไม่รอ"); await release(b); await pr; await o.query("ROLLBACK"); }
    finally { await release(b); await o.end().catch(() => undefined); }
  });
  await st("PC-4", "ตัวควบคุมบวกทางทัวร์ (L-3 ของ a1a): การจองหมดเวลาบนรอบนับที่นั่งของสินค้าเดียวกัน ⇒ REVIVED · hold ใหม่ key = late_+sha40 (สูตร SN-5) · ไม่มี unitIds", async () => {
    const b = await tourExpired(); const inp = await lateIn(b);
    const val = V(await acceptRaw(inp), "acceptLatePayment ทัวร์"); eq([val.outcome, val.reason ?? null], ["REVIVED", null], "ผล");
    const nw = (await holdsOfBk(b.id)).filter((h) => h.id !== b.holdId);
    eq(nw.map((h) => [h.status, h.idempotencyKey, strs(h.unitIds).length]), [["CONVERTED", lateHoldKey(b.id, String(inp.idempotencyKey)), 0]], "hold ใหม่ทางทัวร์");
  });
  await st("PC-5", "ตัวนับ SQL (ตัวควบคุมของ L-1 L-2 L-12 V-8 N): นับคำสั่งในธุรกรรม (lockDepartureWithPlan) > 0 · นับนอกธุรกรรม (quoteTrips) > 0 คงที่สองครั้ง", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    let n = -1; okR(await inTx(async (tx) => { n = (await sqlOf(() => (CAP?.lockDepartureWithPlan as AnyFn)(tx, GA(), d) as Promise<unknown>)).sql.length; return { ok: true }; }), "tx");
    const s = await mkSeatDep(p, nextDate()); const ln = [lineOf(p, s, 2)]; await tsoft("quoteTrips", SC(), { lines: ln }, {});
    const a = (await sqlOf(() => tsoft("quoteTrips", SC(), { lines: ln }, {}))).sql.length, c = (await sqlOf(() => tsoft("quoteTrips", SC(), { lines: ln }, {}))).sql.length;
    ok(n > 0 && a > 0 && a === c, `นับ ${n} · ${a} ${c}`);
  });
  await st("PC-6", "ตัวตรวจข้อคงที่กัดจริง (ตัวกลายพันธุ์): sold +1 ตรงฐาน ⇒ invOf รายงาน I-1 · เตียง FREE ตั้ง paxTypeId ไม่ได้ (CHECK) · คืนค่าแล้วสะอาด", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); eq(await invOf(d), [], "ก่อน");
    await pool.query(`UPDATE "TripDeparture" SET sold = sold + 1 WHERE id = $1`, [d]); const bad = await invOf(d);
    await pool.query(`UPDATE "TripDeparture" SET sold = sold - 1 WHERE id = $1`, [d]);
    ok(bad.some((x) => x.startsWith("I-1")), `ตัวตรวจไม่กัด ${fmt(bad)}`); eq(await invOf(d), [], "หลังคืน");
  });
  groupLine("PC");

  // ═══════════════ L ฟื้นเตียงเดิม ═══════════════
  section("L", "ฟื้นเตียงเดิม: berthReviveFactsTx · REVIVED เหมาเคบินเดียว/สองเคบิน/เตียงเสริม/เคบินแชร์ · bookingItemId · ตัวนับ · L-x คืนเงิน · L-y คีย์ซ้ำ · ลำดับล็อก");
  await st2("L-1", "berthReviveFactsTx ส่งออก (§5.3 · OC-1) · unitIds ว่าง ⇒ {reviveable:false, free:false, cabinTypeId:null} · ไม่มีคำสั่ง SQL", async () => {
    const { v, p } = await fx(); const d = await fixt("รอบ", () => mkBerthDep(v, p, nextDate()));
    const m = await bfCall(d, [], true); eq([bfView(m.out), m.sql.length], [[false, false, null], 0], "unitIds ว่าง");
  });
  await st2("L-2", "berthReviveFactsTx ข้อเท็จจริง (ใต้ 1a): เหมา D1 ว่าง ⇒ {true,true,ประเภท D} · S1 ครึ่งเคบิน ⇒ reviveable false · D1+S1 (สองประเภท) ⇒ false · D1 หนึ่งเตียงถูกถือ ⇒ {true,false} · id ไม่ใช่ของรอบ ⇒ false · ร้าน B ⇒ false · lock ⇒ ≤ 3 คำสั่ง มี FOR UPDATE ของ TripUnit · ไม่ล็อก ⇒ ≤ 3 ไม่มี FOR UPDATE", async () => {
    const { v, p } = await fx(); const d = await fixt("รอบ", () => mkBerthDep(v, p, nextDate()));
    const d1 = sorted(await ids(d, ["D1"])), s1lo = await berthOf(d, "S1", "ล่าง"), s1 = sorted(await ids(d, ["S1"]));
    const a = await bfCall(d, d1, true); eq(bfView(a.out), [true, true, v.types.D], "D1 ว่าง");
    ok(a.sql.length <= 3 && a.sql.some((x) => /"TripUnit"/.test(x) && /FOR UPDATE/i.test(x)), `lock: ${a.sql.length} คำสั่ง ${fmt(a.sql.map((x) => x.slice(0, 60)))}`);
    const b = await bfCall(d, d1, false); eq(bfView(b.out), [true, true, v.types.D], "D1 ว่าง (ไม่ล็อก)"); ok(b.sql.length <= 3 && !b.sql.some((x) => /FOR UPDATE/i.test(x)), `ไม่ล็อก: ${fmt(b.sql.map((x) => x.slice(0, 60)))}`);
    eq((await bfCall(d, [s1lo], true)).out.reviveable, false, "S1 ครึ่งเคบิน");
    eq((await bfCall(d, sorted([...d1, ...s1]), true)).out.reviveable, false, "สองประเภท");
    eq((await bfCall(d, [...d1, rid("nounit")], true)).out.reviveable, false, "id ไม่ใช่ของรอบ");
    const row = R(await inTx(async (tx) => R(await (CAP?.readDepartureWithPlanTx as AnyFn)(tx, GA(), d))));
    eq((await bfCall(d, d1, false, { gate: GB(), tid: tB, uid: uB, row })).out.reviveable, false, "ร้าน B");
    await fixt("ถือหนึ่งเตียงของ D1 ตรงฐาน (ตัวควบคุม)", async () => { await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [d1[0]]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = $1`, [d]); });
    eq(bfView((await bfCall(d, d1, true)).out), [true, false, v.types.D], "D1 เตียงหนึ่งไม่ว่าง");
    eq(bfView((await bfCall(d, sorted(await ids(d, ["D2"])), false)).out), [true, true, v.types.D], "D2 ไม่เกี่ยว");
    eq(s1.length, 2, "S1 มีสองเตียง");
  });
  await st2("L-3", "REVIVED เหมา D1 (จ่ายเต็ม) ⇒ PAID · เตียงเดิม SOLD id เดิม · hold ใหม่ CONVERTED ของการจองเดิม · bookingItemId ไม่ว่างชี้ SEAT ของการจอง · ตัวนับ sold +2 · การจองอื่นบน D2 ไม่ถูกแตะ · I-1…I-6", async () => {
    const b = await lateBooking({ cabins: ["D1"] });
    await fixt("การจองอื่น D2 (PAY_LATER)", async () => okR(await bookNowB(SC({ now: at(HOUR) }), [bl(b.p, b.dep, await cabs(b.dep, ["D2"]))]), "D2"));
    const d2 = await ids(b.dep, ["D2"]); const fpD2 = fmt(await unitRows(d2)); const c0 = await counters(b.dep);
    const { inp, r } = await lateQA("L-3", b);
    await revivedOk(b, r, inp, "L-3", { status: "PAID" });
    eq((await counters(b.dep)).slice(1, 3), [c0[1]! + 2, c0[2]], "sold +2 · held เดิม"); eq(fmt(await unitRows(d2)), fpD2, "D2 ไม่ถูกแตะ");
  });
  await st2("L-4", "REVIVED เหมาสองเคบิน D1+D2 (4 คน · จ่ายเท่ายอดถึงกำหนด) ⇒ PART_PAID · outstanding = payable − paid · เตียง 4 SOLD · I-1…I-6", async () => {
    const b = await lateBooking({ cabins: ["D1", "D2"], a: 4 }); eq(b.unitIds.length, 4, "unitIds 4");
    const due = num(R(V(await quoteRaw(b.id), "quote")).dueNowSatang); ok(Number.isInteger(due) && due > 0 && due < b.payable, `dueNow ${due}`);
    const { inp, r } = await lateQA("L-4", b, { amount: due });
    const { val } = await revivedOk(b, r, inp, "L-4", { status: "PART_PAID" });
    eq([num(val.paidSatang), num(val.outstandingSatang)], [due, b.payable - due], "ยอด");
  });
  await st2("L-5", "REVIVED เหมา F1 + เตียงเสริม (3 คน) ⇒ 3 เตียง SOLD รวมเตียงเสริม · bookingItemId ไม่ว่างทั้ง 3 · paxTypeId NULL (R7-T5) · I-1…I-6", async () => {
    const b = await lateBooking({ cabins: ["F1"], extra: true, a: 3 }); eq(b.unitIds.length, 3, "unitIds 3");
    const { inp, r } = await lateQA("L-5", b); await revivedOk(b, r, inp, "L-5", { status: "PAID" });
  });
  await st2("L-6", "REVIVED เหมาเคบินแชร์ได้ S2 (sellPerBerth) บนรอบ SAME_GENDER + สวิตช์เปิด ⇒ เหมา · ไม่เก็บเพศ (shareSex NULL) · I-6", async () => {
    const f = await fx(); const d = await fixt("รอบ SAME_GENDER", async () => (await shareDep("SAME_GENDER", true, f)).d);
    const b = await lateBooking({ ...f, d, cabins: ["S2"] }); const { inp, r } = await lateQA("L-6", b); await revivedOk(b, r, inp, "L-6");
  });
  await st2("L-7", "A3-m3: hold แยกเตียง (บรรทัด BERTH · T31 ANY) ที่ครอบทั้งเคบิน S3 ⇒ ฟื้นเป็นเหมา (REVIVED · hold ใหม่ unitIds = ทั้งสองเตียง)", async () => {
    const f = await fx(); const d = await fixt("รอบ ANY", async () => (await shareDep("ANY", false, f)).d);
    const b = await lateBooking({ ...f, d, split: [["S3", "ล่าง"], ["S3", "บน"]] }); const { inp, r } = await lateQA("L-7", b); await revivedOk(b, r, inp, "L-7");
  });
  await st2("L-8", "L-x: ฟื้นแล้วคืนเงินเต็ม (requestTripRefund → decide → executeTripRefund) ⇒ เตียง n = |unitIds| กลับ FREE ไม่ผูก (คืนผ่าน hold ใหม่) · sold กลับค่าก่อนฟื้น · hold เก่า EXPIRED ไม่ถูกแตะ · I-1…I-6", async () => {
    const b = await lateBooking({ cabins: ["D3"] }); const c0 = await counters(b.dep); const old0 = fmt(await holdRow(b.holdId));
    const { inp, r } = await lateQA("L-8", b); await revivedOk(b, r, inp, "L-8");
    const x = V(await refundFlow({ id: b.id, holdId: b.holdId, dep: b.dep, payable: b.payable }, at(3 * HOUR)), "executeTripRefund");
    eq(x.status, "DONE", "คืนเงิน");
    eq((await unitRows(b.unitIds)).map((u) => [u.status, u.holdId, u.bookingItemId]), b.unitIds.map(() => ["FREE", null, null]), "เตียงกลับ FREE");
    eq((await counters(b.dep)).slice(1, 3), c0.slice(1, 3), "ตัวนับกลับ"); eq(fmt(await holdRow(b.holdId)), old0, "hold เก่าไม่ถูกแตะ"); await binv(b.dep, "หลังคืน");
  });
  await st2("L-9", "L-y: ส่งซ้ำคีย์เดิม (อินพุตเดิมทุกช่อง) หลัง REVIVED ⇒ replayed true · REVIVED · ไม่มี hold ที่สอง · เงิน/audit/เตียงไม่เพิ่ม", async () => {
    const b = await lateBooking({ cabins: ["D4"] }); const { inp, r } = await lateQA("L-9", b); await revivedOk(b, r, inp, "L-9");
    const s0 = fmt([await holdsOfBk(b.id), await moneyOf(b.id), await refundsOf(b.id), await fpUnits(b.dep), await counters(b.dep)]);
    const r2 = V(await acceptRaw(inp, at(3 * HOUR)), "ส่งซ้ำ"); eq([r2.replayed, r2.outcome, r2.bookingId], [true, "REVIVED", b.id], "replay");
    eq(fmt([await holdsOfBk(b.id), await moneyOf(b.id), await refundsOf(b.id), await fpUnits(b.dep), await counters(b.dep)]), s0, "ไม่เขียนเพิ่ม");
    eq(await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.late_payment' AND "targetId" = $2`, [tA, b.id]), 1, "audit รับเงิน 1");
    eq((await holdsOfBk(b.id)).length, 2, "hold ของการจอง = เดิม 1 + ใหม่ 1"); await binv(b.dep);
  });
  await st2("L-10", "เตียงเดิมเคยถูกคนอื่นถือแล้วปล่อย (placeHold → releaseHold) ⇒ ว่างครบ ⇒ REVIVED · I-1…I-6", async () => {
    const b = await lateBooking({ cabins: ["D2"] });
    await fixt("ถือแล้วปล่อย", async () => { const h = await holdOk(SC({ now: at(HOUR) }), b.dep, b.unitIds); okR(await tsoft("releaseHold", SC({ now: at(HOUR) }), { holdId: h, reason: "L-10" }), "ปล่อย"); });
    const { inp, r } = await lateQA("L-10", b); await revivedOk(b, r, inp, "L-10");
  });
  await st2("L-11", "audit ของ hold ใหม่ (trips.hold.place · ทาง insertHoldInTx แบบ pre) มี unitIds = ชุดเดิม · audit รับเงิน (late_payment) after.holdId = hold ใหม่ · outbox paid_after_expiry outcome REVIVED", async () => {
    const b = await lateBooking({ cabins: ["D3"] }); const { inp, r } = await lateQA("L-11", b); const { newHold } = await revivedOk(b, r, inp, "L-11");
    const a = (await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2`, [tA, newHold]))[0];
    const au = R(a?.after).unitIds; eq(sorted(Array.isArray(au) ? strs(au) : String(au ?? "").split(",").filter(Boolean)), b.unitIds, "audit hold.place unitIds");
    eq(R((await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.late_payment' AND "targetId" = $2`, [tA, b.id]))[0]?.after).holdId, newHold, "audit รับเงิน holdId");
  });
  await st2("L-12", "ลำดับล็อก §5.5 (จุดเสี่ยง 1): ใน acceptLatePayment บนรอบเตียง คำสั่ง TripUnit … FOR UPDATE (1c ของ bf) เกิดหลังล็อกรอบ (TripDeparture FOR UPDATE) และก่อนอ่าน TripRefundRequest ของตัวตัดสิน · ไม่มีคำสั่งล็อก TripUnit ด้วย holdId (ห้าม {holds} ของ hold เก่า)", async () => {
    const b = await lateBooking({ cabins: ["D4"] }); const inp = await lateIn(b);
    const { r, sql } = await sqlOf(() => acceptRaw(inp)); await revivedOk(b, r, inp, "L-12");
    const iDep = sql.findIndex((x) => /"TripDeparture"/.test(x) && /FOR UPDATE/i.test(x)), iUnit = sql.findIndex((x) => /"TripUnit"/.test(x) && /FOR UPDATE/i.test(x)), iRef = sql.findIndex((x) => /"TripRefundRequest"/.test(x));
    ok(iDep >= 0 && iUnit > iDep && iRef > iUnit, `ลำดับ 1a ${iDep} · 1c ${iUnit} · ตัดสิน ${iRef}`);
    ok(!sql.slice(0, iRef).some((x) => /"TripUnit"/.test(x) && /"holdId"\s*=\s*ANY/i.test(x) && /FOR UPDATE/i.test(x)), "ล็อก TripUnit ด้วย holdId ก่อนตัดสิน");
  });
  // ── r1 (ผลตรวจข้อสอบซ้ำด้วย mutant · M4b M19 รอด) ──
  await st2("L-13", "r1 M4b: berthReviveFactsTx unitIds ซ้ำ [u1,u1,u2] ของ D1 (ใต้ 1a · lock) ⇒ {reviveable:false, free:false, cabinTypeId:null} · ไม่มีคำสั่ง SQL · ตัวควบคุมบวก [u1,u2] ⇒ true", async () => {
    const { v, p } = await fx(); const d = await fixt("รอบ", () => mkBerthDep(v, p, nextDate()));
    const d1 = sorted(await ids(d, ["D1"])); eq(d1.length, 2, "D1 สองเตียง");
    const m = await bfCall(d, [d1[0], d1[0], d1[1]], true); eq([bfView(m.out), m.sql.length], [[false, false, null], 0], "unitIds ซ้ำ");
    eq(bfView((await bfCall(d, d1, true)).out), [true, true, v.types.D], "ตัวควบคุมบวก");
  });
  await st2("L-14", "r1 M19: เตียงที่ไม่อยู่ในผังของเคบินที่แตะ (ตั้งตรงฐาน: แถวเตียงเสริม F1/x ย้าย cabinId ไป D1 · berthId ยังเป็นของ F1) ⇒ [D1 หลัก + แถวนั้น] reviveable false · ตัวควบคุมบวก D1 หลัก ⇒ true · คืนค่าแล้ว", async () => {
    const { v, p } = await fx(); const d = await fixt("รอบ", () => mkBerthDep(v, p, nextDate()));
    const d1 = sorted(await ids(d, ["D1"])); const x = await extraUnit(d, "F1"); ok(x !== "", "มีเตียงเสริม F1");
    const d1cab = await cab(d, "D1"), f1cab = await cab(d, "F1");
    eq(bfView((await bfCall(d, d1, true)).out), [true, true, v.types.D], "ตัวควบคุมบวก");
    await fixt("ย้าย cabinId ของแถว F1/x ไป D1", async () => { await pool.query(`UPDATE "TripUnit" SET "cabinId" = $2 WHERE id = $1`, [x, d1cab]); });
    try {
      eq((await bfCall(d, sorted([...d1, x]), true)).out.reviveable, false, "เตียงนอกผังของเคบิน D1");
      eq((await bfCall(d, sorted([...d1, x]), false)).out.reviveable, false, "เตียงนอกผังของเคบิน D1 (ไม่ล็อก)");
    } finally { await pool.query(`UPDATE "TripUnit" SET "cabinId" = $2 WHERE id = $1`, [x, f1cab]); }
    eq(await invOf(d), [], "คืนค่าแล้วสะอาด");
  });
  groupLine("L");

  // ═══════════════ R ฟื้นไม่ได้ ═══════════════
  section("R", "ฟื้นไม่ได้ ⇒ REFUND (ใบรับไม่ผูกงวด + คำขอคืนเต็ม QUOTED) · เตียงไม่ถูกแตะ: ไม่ว่าง ⇒ SOLD_OUT · ผังเปลี่ยน/แชร์บางส่วน/unitIds ว่าง ⇒ NOT_SELLABLE · รอบปิด ⇒ เหตุเดิม · แยกร้าน");
  await st2("R-1", "เตียงเดิมทั้งเคบินถูกคนอื่นถือ (placeHold D1 หลังหมดเวลา) ⇒ REFUND SOLD_OUT · hold ของผู้ถือยัง ACTIVE · เตียงไม่ถูกแตะ", async () => {
    const b = await lateBooking({ cabins: ["D1"] }); const other = await fixt("ผู้อื่นถือ D1", () => holdOk(SC({ now: at(HOUR) }), b.dep, b.unitIds));
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-1", b); await refundOk(b, r, inp, "SOLD_OUT", s.fp, s.c, "R-1"); eq((await holdRow(other)).status, "ACTIVE", "ผู้ถือ");
  });
  await st2("R-2", "หนึ่งเตียงของเคบินเดิม S1 ถูกคนอื่นถือแยกเตียง (T31 ANY) ⇒ REFUND SOLD_OUT (หนึ่งเตียงพอ)", async () => {
    const f = await fx(); const d = await fixt("รอบ ANY", async () => (await shareDep("ANY", false, f)).d);
    const b = await lateBooking({ ...f, d, cabins: ["S1"] }); await fixt("ถือ S1/บน", async () => okR(await holdS(d, [await berthOf(d, "S1", "บน")], { ctx: SC({ now: at(HOUR) }) }), "ถือ"));
    const s = await state0(d); const { inp, r } = await lateQA("R-2", b); await refundOk(b, r, inp, "SOLD_OUT", s.fp, s.c, "R-2");
  });
  await st2("R-3", "เตียงเดิมถูกขายให้การจองอื่น (bookTripsNow PAY_LATER เหมา D2) ⇒ REFUND SOLD_OUT · การจองอื่นคง", async () => {
    const b = await lateBooking({ cabins: ["D2"] }); await fixt("ขาย D2", async () => okR(await bookNowB(SC({ now: at(HOUR) }), [bl(b.p, b.dep, await cabs(b.dep, ["D2"]))]), "ขาย"));
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-3", b); await refundOk(b, r, inp, "SOLD_OUT", s.fp, s.c, "R-3");
  });
  await st2("R-4", "เตียงเดิมหนึ่งเตียงถูกตรึง BLOCKED (ตรงฐาน + capacity −1 · OC-6) ⇒ REFUND SOLD_OUT", async () => {
    const b = await lateBooking({ cabins: ["D3"] });
    await fixt("ตรึง BLOCKED", async () => { await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [b.unitIds[0]]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = $1`, [b.dep]); eq(await invOf(b.dep), [], "ข้อคงที่หลังตรึง"); });
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-4", b); await refundOk(b, r, inp, "SOLD_OUT", s.fp, s.c, "R-4");
  });
  let RV: { v: Ves; p: Prod } | null = null;
  const repointVes = () => fixt("เรือที่มี v2 เผยแพร่แล้ว (เพิ่มเคบิน S9)", async () => { needSetup(); if (!RV) { const v = await mkVes("R5", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); RV = { v, p: await mkProd(v) }; } return RV; });
  const repoint = (v: Ves, d: string) => fsoft(DPL?.repointDepartures, "repointDepartures", OA(), { unitId: uA, vesselId: v.vessel, departureIds: [d] });
  await st2("R-5", "ผังเปลี่ยนรุ่น (repointDepartures v1 → v2 หลังหมดเวลา · id เตียงเดิม) ⇒ REFUND NOT_SELLABLE (R7-T4) · เตียงไม่ถูกแตะ", async () => {
    const f = await repointVes(); const b = await lateBooking({ ...f, cabins: ["D1"] });
    await fixt("repoint", async () => { const rp = okR(await repoint(f.v, b.dep), "repoint"); ok(strs(rp.repointed).includes(b.dep) || (await depRow(b.dep)).v === v2of(f.v), `repoint ${fmt(rp)}`); eq((await depRow(b.dep)).v, v2of(f.v), "รอบชี้ v2"); });
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-5", b); await refundOk(b, r, inp, "NOT_SELLABLE", s.fp, s.c, "R-5");
  });
  await st2("R-6", "hold เดิมแยกเตียงบางส่วน (S1/ล่าง เดียว · T31 ANY) ⇒ REFUND NOT_SELLABLE (R7-T2) แม้เตียงว่าง", async () => {
    const f = await fx(); const d = await fixt("รอบ ANY", async () => (await shareDep("ANY", false, f)).d);
    const b = await lateBooking({ ...f, d, split: [["S1", "ล่าง"]] }); const s = await state0(d); const { inp, r } = await lateQA("R-6", b); await refundOk(b, r, inp, "NOT_SELLABLE", s.fp, s.c, "R-6");
  });
  await st2("R-7", "A3-m1: TripHold.unitIds ของ hold ล่าสุดว่างบนรอบเตียง (ตั้งตรงฐาน · ตัวควบคุม) ⇒ ok REFUND NOT_SELLABLE · ไม่ใช่ STATE_CONFLICT INTEGRITY · ไม่ throw", async () => {
    const b = await lateBooking({ cabins: ["D4"] }); await fixt("ล้าง unitIds", async () => { await pool.query(`UPDATE "TripHold" SET "unitIds" = '{}'::text[] WHERE id = $1`, [b.holdId]); });
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-7", b); await refundOk(b, r, inp, "NOT_SELLABLE", s.fp, s.c, "R-7");
  });
  await st2("R-8", "ร้านยกเลิกรอบหลังหมดเวลา (cancelDepartureWithBookings) ⇒ REFUND DEPARTURE_CLOSED (เหตุเดิม · OC-5) · เตียงไม่ถูกแตะโดยการรับเงิน", async () => {
    const b = await lateBooking({ cabins: ["D1"] }); await fixt("ยกเลิกรอบ", async () => okR(await cancelDep(b.dep, at(HOUR)), "ยกเลิกรอบ"));
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-8", b); await refundOk(b, r, inp, "DEPARTURE_CLOSED", s.fp, s.c, "R-8");
  });
  await st2("R-9", "รอบปิดรับ (status CLOSED ตรงฐาน) ⇒ DEPARTURE_CLOSED · รอบเริ่มแล้ว (now หลัง startsAt) ⇒ STARTED|CUTOFF — ทั้งสองเท่าเหตุของการจองทัวร์คู่เทียบสภาพเดียวกัน (OC-5) · เงินทางเดิม · เตียงไม่ถูกแตะ", async () => {
    const tw = async (b: LB, mut: (dep: string) => Promise<void>, now: Date) => { await fixt("ตั้งสภาพรอบ", () => mut(b.dep)); const s = await state0(b.dep); const x = await lateQA(`R-9 ${b.unitIds.length ? "เตียง" : "ทัวร์"}`, b, {}, now); return { ...x, s }; };
    const closed = async (dep: string) => { await pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [dep]); };
    const bC = await lateBooking({ cabins: ["D2"] }), tC = await tourExpired();
    const xC = await tw(bC, closed, LATE_AT), yC = await tw(tC, closed, LATE_AT);
    const tReason = V(yC.r, "ทัวร์ CLOSED").reason;
    const vC = await refundOk(bC, xC.r, xC.inp, "DEPARTURE_CLOSED", xC.s.fp, xC.s.c, "R-9 CLOSED"); eq(vC.reason, tReason, "CLOSED เท่าทัวร์");
    const bS = await lateBooking({ cabins: ["D3"] }), tS = await tourExpired();
    const startOf = async (dep: string) => new Date(String((await q<Rec>(`SELECT "startsAt" FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.startsAt)).getTime();
    const xS = await tw(bS, async () => undefined, new Date((await startOf(bS.dep)) + HOUR)), yS = await tw(tS, async () => undefined, new Date((await startOf(tS.dep)) + HOUR));
    const vS = await refundOk(bS, xS.r, xS.inp, ["STARTED", "CUTOFF"], xS.s.fp, xS.s.c, "R-9 เริ่มแล้ว"); eq(vS.reason, V(yS.r, "ทัวร์เริ่มแล้ว").reason, "เริ่มแล้วเท่าทัวร์");
  });
  await st2("R-10", "แยกร้าน: เจ้าของร้าน B รับเงินช้า/ทำนาย การจองร้าน A (unitId ของ A หรือของ B) ⇒ ok:false (NOT_FOUND|FORBIDDEN) · ไม่มีเงิน/คำขอคืน/hold/เตียงเปลี่ยน", async () => {
    const b = await lateBooking({ cabins: ["D4"] }); const s0 = fmt([await moneyOf(b.id), await refundsOf(b.id), await holdsOfBk(b.id), await fpUnits(b.dep), await counters(b.dep), (await bkRow(b.id)).version]);
    const inp = await lateIn(b);
    const rs = [await acceptRaw(inp, LATE_AT, cx("ob")), await acceptRaw({ ...inp, unitId: uB, idempotencyKey: `lt${hex(8)}` }, LATE_AT, cx("ob")), await quoteRaw(b.id, b.payable, LATE_AT, cx("ob"))];
    for (const r of rs) ok(r.ok === false && ["NOT_FOUND", "FORBIDDEN"].includes(String(r.code)), `ข้ามร้าน ${fmt(r)}`);
    eq(fmt([await moneyOf(b.id), await refundsOf(b.id), await holdsOfBk(b.id), await fpUnits(b.dep), await counters(b.dep), (await bkRow(b.id)).version]), s0, "ไม่มีการเขียน");
    // ตัวควบคุมบวก: ร้าน A รับได้ (ผลใดก็ได้ที่ ok) ⇒ ข้อนี้ไม่เขียวเพราะการจองรับเงินไม่ได้เลย
    const own = await acceptRaw(inp); ok(own.ok === true, `ร้าน A ${fmt(own)}`);
  });
  // ── r1 (ผลตรวจข้อสอบซ้ำด้วย mutant · M11 M12 รอด) + ผลตรวจโค้ด m1 ──
  await st2("R-11", "r1 M11: |unitIds| ≠ ที่นั่ง (เหมา F1 2 คน แล้วต่อ TripHold.unitIds ด้วยเตียงเสริม F1/x ตรงฐาน ⇒ 3 id · ครอบเคบิน · ประเภทเดียว · อยู่ในผัง · ว่าง) ⇒ REFUND NOT_SELLABLE · ทำนายตรง · เตียง/ตัวนับไม่ถูกแตะ", async () => {
    const b = await lateBooking({ cabins: ["F1"] }); const x = await extraUnit(b.dep, "F1"); ok(x !== "" && !b.unitIds.includes(x), "เตียงเสริม F1 ไม่อยู่ในชุดเดิม");
    await fixt("ต่อ unitIds", async () => { await pool.query(`UPDATE "TripHold" SET "unitIds" = array_append("unitIds", $2) WHERE id = $1`, [b.holdId, x]); });
    const qv = V(await quoteRaw(b.id, b.payable), "quote"); eq([R(qv.predicted).outcome, R(qv.predicted).reason], ["REFUND", "NOT_SELLABLE"], "ทำนาย");
    const s = await state0(b.dep); const { inp, r } = await lateQA("R-11", b); await refundOk(b, r, inp, "NOT_SELLABLE", s.fp, s.c, "R-11");
  });
  /** hold เก่ากว่าของการจองเดียวกัน (ตัวควบคุม · ตั้งตรงฐาน): สำเนาแถว hold ล่าสุด · EXPIRED · createdAt − 1 ชม. · unitIds ที่ให้ */
  const olderHold = async (srcId: string, unitIds: string[]): Promise<string> => {
    const cl = (await cols("TripHold")).map((c) => c.column_name); const nid = rid("h0");
    const sel = cl.map((k) => (k === "id" ? "$2" : k === "idempotencyKey" ? `"idempotencyKey" || '_h0'` : k === "createdAt" ? `"createdAt" - interval '1 hour'` : k === "unitIds" ? "$3::text[]" : k === "status" ? "'EXPIRED'" : `"${k}"`));
    await pool.query(`INSERT INTO "TripHold" (${cl.map((k) => `"${k}"`).join(",")}) SELECT ${sel.join(",")} FROM "TripHold" WHERE id = $1`, [srcId, nid, unitIds]);
    return nid;
  };
  await st2("R-12", "r1 M12: อ่าน hold ล่าสุด ไม่ใช่เก่าสุด — การจองมี hold เก่ากว่า (EXPIRED · unitIds = D2 · ตั้งตรงฐาน) · ฉากตรง: D2 ถูกคนอื่นถือ · D1 (hold ล่าสุด) ว่าง ⇒ ทำนาย+รับ REVIVED บน D1 · D2 ไม่ถูกแตะ · ฉากกลับ: D1 ถูกถือ · D2 ว่าง ⇒ ทำนาย+รับ REFUND SOLD_OUT (ไม่ฟื้นบน D2)", async () => {
    // ฉากตรง
    const a = await lateBooking({ cabins: ["D1"] }); const a2 = sorted(await ids(a.dep, ["D2"]));
    const h0a = await fixt("hold เก่า D2 + ผู้อื่นถือ D2", async () => { const h0 = await olderHold(a.holdId, a2); await holdOk(SC({ now: at(HOUR) }), a.dep, a2); return h0; });
    const d2fp0 = fmt(await unitRows(a2));
    const qa = V(await quoteRaw(a.id, a.payable), "quote ตรง"); eq([R(qa.predicted).outcome, R(qa.predicted).reason ?? null], ["REVIVED", null], "ทำนาย ฉากตรง");
    const ia = await lateIn(a); const ra = await acceptRaw(ia); noIntegrity([ra], "ฉากตรง");
    const va = V(ra, "ฉากตรง"); eq([va.outcome, va.reason ?? null], ["REVIVED", null], "ผล ฉากตรง");
    const nw = (await holdsOfBk(a.id)).filter((h) => h.id !== a.holdId && h.id !== h0a);
    eq(nw.map((h) => [h.status, sorted(strs(h.unitIds))]), [["CONVERTED", a.unitIds]], "hold ใหม่ = เตียง D1 (hold ล่าสุด)");
    eq((await unitRows(a.unitIds)).map((u) => u.status), a.unitIds.map(() => "SOLD"), "D1 SOLD");
    eq(fmt(await unitRows(a2)), d2fp0, "D2 ไม่ถูกแตะ"); await binv(a.dep, "R-12 ฉากตรง");
    // ฉากกลับ
    const b = await lateBooking({ cabins: ["D1"] }); const b2 = sorted(await ids(b.dep, ["D2"]));
    await fixt("hold เก่า D2 + ผู้อื่นถือ D1", async () => { await olderHold(b.holdId, b2); await holdOk(SC({ now: at(HOUR) }), b.dep, b.unitIds); });
    const qb = V(await quoteRaw(b.id, b.payable), "quote กลับ"); eq([R(qb.predicted).outcome, R(qb.predicted).reason], ["REFUND", "SOLD_OUT"], "ทำนาย ฉากกลับ");
    const s = await state0(b.dep); const ib = await lateIn(b); const rb = await acceptRaw(ib); noIntegrity([rb], "ฉากกลับ");
    const vb = V(rb, "ฉากกลับ"); eq([vb.outcome, vb.reason], ["REFUND", "SOLD_OUT"], "ผล ฉากกลับ");
    await refundMoneyOk(b, vb, num(ib.amountSatang), "R-12 ฉากกลับ");
    eq([await fpUnits(b.dep), await counters(b.dep)], [s.fp, s.c], "ฉากกลับ: เตียง/ตัวนับไม่ถูกแตะ"); await binv(b.dep, "R-12 ฉากกลับ");
  });
  await st2("R-13", "ผลตรวจโค้ด m1: ตัวนับรอบเต็มตรงฐาน (held = capacity − sold − reserved · ตัวควบคุม) ขณะเตียงเดิมว่างครบ ⇒ ทำนาย+รับ ok REFUND SOLD_OUT · บันทึกเงิน RECEIVED 1 + คำขอคืน QUOTED · ไม่ throw · ไม่ INTEGRITY · เตียงไม่ถูกแตะ · คืนตัวนับแล้วข้อคงที่สะอาด", async () => {
    const b = await lateBooking({ cabins: ["D2"] });
    const held0 = await fixt("ตัวนับเต็ม", async () => { const h = num((await depRow(b.dep)).held); await pool.query(`UPDATE "TripDeparture" SET held = capacity - sold - reserved WHERE id = $1`, [b.dep]); return h; });
    try {
      const fp0 = await fpUnits(b.dep);
      const qv = V(await quoteRaw(b.id, b.payable), "quote"); eq([R(qv.predicted).outcome, R(qv.predicted).reason, num(qv.seatsLeftNow)], ["REFUND", "SOLD_OUT", 0], "ทำนาย");
      const inp = await lateIn(b); const r = await acceptRaw(inp); noIntegrity([r], "R-13");
      ok(r.ok === true, `รับเงินไม่ได้ ${fmt(r)}`); const val = V(r, "R-13"); eq([val.outcome, val.reason], ["REFUND", "SOLD_OUT"], "ผล");
      await refundMoneyOk(b, val, num(inp.amountSatang), "R-13"); eq((await holdsOfBk(b.id)).length, 1, "ไม่มี hold ใหม่"); eq(await fpUnits(b.dep), fp0, "เตียงไม่ถูกแตะ");
    } finally { await pool.query(`UPDATE "TripDeparture" SET held = $2 WHERE id = $1`, [b.dep, held0]); }
    await binv(b.dep, "R-13 หลังคืนตัวนับ");
  });
  groupLine("R");

  // ═══════════════ Q ตัวทำนาย ═══════════════
  section("Q", "quoteLatePayment บนรอบเตียง: ทำนายตรงผลจริง · seatsLeftNow = เตียงเดิมว่างครบ (seats) / ไม่ครบ (0) · ไม่เขียน");
  await st2("Q-1", "เตียงเดิมว่างครบบนรอบที่ยังว่างอีกมาก ⇒ predicted REVIVED · seatsLeftNow = seats (2) ไม่ใช่ที่ว่างทั้งลำ · รับจริง REVIVED", async () => {
    const b = await lateBooking({ cabins: ["D1"] }); const free = (await unitsOf(b.dep)).filter((u) => u.status === "FREE").length; ok(free > 10, `ที่ว่างทั้งลำ ${free}`);
    const qv = V(await quoteRaw(b.id, b.payable), "quote"); eq([R(qv.predicted).outcome, R(qv.predicted).reason ?? null, num(qv.seats), num(qv.seatsLeftNow)], ["REVIVED", null, 2, 2], "ทำนาย");
    const { inp, r } = await lateQA("Q-1", b); await revivedOk(b, r, inp, "Q-1");
  });
  await st2("Q-2", "หนึ่งเตียงเดิมไม่ว่าง (S2/ล่าง ถูกถือ · ANY) บนรอบที่ว่างอีกมาก ⇒ predicted REFUND SOLD_OUT · seatsLeftNow 0 · รับจริง SOLD_OUT", async () => {
    const f = await fx(); const d = await fixt("รอบ ANY", async () => (await shareDep("ANY", false, f)).d);
    const b = await lateBooking({ ...f, d, cabins: ["S2"] }); await fixt("ถือ S2/ล่าง", async () => okR(await holdS(d, [await berthOf(d, "S2", "ล่าง")], { ctx: SC({ now: at(HOUR) }) }), "ถือ"));
    const qv = V(await quoteRaw(b.id, b.payable), "quote"); eq([R(qv.predicted).outcome, R(qv.predicted).reason, num(qv.seatsLeftNow)], ["REFUND", "SOLD_OUT", 0], "ทำนาย");
    const s = await state0(d); const { inp, r } = await lateQA("Q-2", b); await refundOk(b, r, inp, "SOLD_OUT", s.fp, s.c, "Q-2");
  });
  await st2("Q-3", "ทำนาย NOT_SELLABLE ตรงผลจริง: hold เดิมแยกเตียงบางส่วน และ ผังเปลี่ยนรุ่น", async () => {
    const f = await fx(); const d = await fixt("รอบ ANY", async () => (await shareDep("ANY", false, f)).d);
    const b1 = await lateBooking({ ...f, d, split: [["S4", "บน"]] });
    const g = await repointVes(); const b2 = await lateBooking({ ...g, cabins: ["D2"] }); await fixt("repoint", async () => { okR(await repoint(g.v, b2.dep), "repoint"); eq((await depRow(b2.dep)).v, v2of(g.v), "v2"); });
    for (const [n, b] of [["แยกบางส่วน", b1], ["ผังเปลี่ยน", b2]] as const) {
      const qv = V(await quoteRaw(b.id, b.payable), `quote ${n}`); eq([R(qv.predicted).outcome, R(qv.predicted).reason], ["REFUND", "NOT_SELLABLE"], `ทำนาย ${n}`);
      const s = await state0(b.dep); const { inp, r } = await lateQA(`Q-3 ${n}`, b); await refundOk(b, r, inp, "NOT_SELLABLE", s.fp, s.c, `Q-3 ${n}`);
    }
  });
  await st2("Q-4", "ทำนายไม่เขียน: quoteLatePayment 3 ครั้ง (ไม่ใส่ยอด · ยอดเต็ม · ยอดเกิน) บนการจองที่ฟื้นได้ ⇒ ตะกร้า/hold/การจอง/เตียง/ตัวนับ/เงิน/คำขอคืน/audit เท่าเดิม · dueNow ไม่ใส่ยอด = ยอดถึงกำหนด", async () => {
    const b = await lateBooking({ cabins: ["D3"] });
    const fp = async () => fmt([await snap([b.dep]), await moneyOf(b.id), await refundsOf(b.id), await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [tA])]);
    const s0 = await fp(); const a = V(await quoteRaw(b.id), "ไม่ใส่ยอด"); V(await quoteRaw(b.id, b.payable), "เต็ม"); const c = V(await quoteRaw(b.id, b.payable + 1), "เกิน");
    eq(await fp(), s0, "ไม่เขียน"); eq([R(a.predicted).outcome, R(c.predicted).reason], ["REVIVED", "OVERPAID"], "ทำนาย");
  });
  groupLine("Q");

  // ═══════════════ X ผู้รอล็อกจริง ═══════════════
  section("X", "ผู้รอล็อกจริง XL1–XL7 (ตัวขวางถือ 1a/แถวการจอง · ยืนยัน wait_event_type Lock ของผู้รอทุกตัวก่อนปล่อย) · ไม่มี 40P01 · ไม่มี INTEGRITY · ข้อคงที่");
  /** สองคำสั่งพร้อมกันหลังตัวขวาง: เริ่ม A → รอจริง → เริ่ม B → รอจริง 2 → ปล่อย */
  const race2 = async (blk: () => Promise<pg.Client>, fa: () => Promise<Rec>, fb: () => Promise<Rec>, what: string): Promise<[Rec, Rec]> => {
    const bl = await blk(); let ra: Rec = {}, rb: Rec = {};
    try { const pa = fa(); await mustWait(bl, 1); const pb = fb(); await mustWait(bl, 2); await release(bl); ra = await withTimeout(pa, 180_000, `${what} A`); rb = await withTimeout(pb, 180_000, `${what} B`); } finally { await release(bl); }
    noDead(ra, `${what} A`); noDead(rb, `${what} B`); noIntegrity([ra, rb], what); return [ra, rb];
  };
  const isRevived = (r: Rec) => r.ok === true && R(r.value).outcome === "REVIVED";
  const lateVsHolder = async (b: LB, inp: Rec, rl: Rec, rh: Rec, what: string, holderUnits: () => Promise<string | null>) => {
    if (isRevived(rl)) { taken(rh, `${what}: ผู้ถือหลังฟื้น`); await revivedOk(b, rl, inp, what); INFO.push(`${what}: รับเงินชนะ`); }
    else {
      okR(rh, `${what}: ผู้ถือ`); const val = V(rl, `${what}: รับเงิน`); eq([val.outcome, val.reason], ["REFUND", "SOLD_OUT"], `${what}: ผลรับเงิน`);
      await refundMoneyOk(b, val, num(inp.amountSatang), what); const hid = await holderUnits();
      eq((await unitRows(b.unitIds)).map((u) => [u.status, u.holdId]), b.unitIds.map(() => ["HELD", hid]), `${what}: เตียงเป็นของผู้ถือ`); await binv(b.dep, what); INFO.push(`${what}: ผู้ถือชนะ`);
    }
  };
  await st2("X-1", "XL1 รับเงินช้า ∥ placeHold เหมาเคบินเดิม (STAFF · สองลำดับ · ผู้รอ 2) ⇒ REVIVED + BERTH_TAKEN หรือ ถือได้ + REFUND SOLD_OUT · ไม่มีทั้งคู่ได้เตียง · ข้อคงที่", async () => {
    for (const order of ["late", "hold"] as const) {
      const b = await lateBooking({ cabins: ["D3"] }); const inp = await lateIn(b);
      const fl = () => acceptRaw(inp), fh = () => hold(SC({ now: LATE_AT }), b.dep, b.unitIds);
      const [r1, r2] = await race2(() => lockDep(b.dep), order === "late" ? fl : fh, order === "late" ? fh : fl, `XL1 ${order}`);
      const [rl, rh] = order === "late" ? [r1, r2] : [r2, r1];
      await lateVsHolder(b, inp, rl, rh, `XL1 ${order}`, async () => String(R(rh.value).holdId));
    }
  });
  await st2("X-2", "XL2 รับเงินช้า ∥ ตะกร้า holdTrips เหมาเคบินเดิม (สองลำดับ · ผู้รอ 2) ⇒ ผลอย่างใดอย่างหนึ่ง · ไม่มีทั้งคู่ได้เตียง · ข้อคงที่", async () => {
    for (const order of ["late", "basket"] as const) {
      const b = await lateBooking({ cabins: ["D4"] }); const inp = await lateIn(b); const ctx = SC({ now: LATE_AT }); const lines = [bl(b.p, b.dep, await cabs(b.dep, ["D4"]))];
      const qv = await fixt("ใบเสนอ", async () => V(await qt(ctx, lines), "quoteTrips"));
      const fl = () => acceptRaw(inp), fh = async () => (await holdB(ctx, lines, { q: qv })).r;
      const [r1, r2] = await race2(() => lockDep(b.dep), order === "late" ? fl : fh, order === "late" ? fh : fl, `XL2 ${order}`);
      const [rl, rh] = order === "late" ? [r1, r2] : [r2, r1];
      await lateVsHolder(b, inp, rl, rh, `XL2 ${order}`, async () => String(strs(R(rh.value).holdIds)[0] ?? ""));
    }
  });
  await st2("X-3", "XL3 รับเงินช้า ∥ repointDepartures ไป v2 (สองลำดับ · ผู้รอ 2): repoint ก่อน ⇒ NOT_SELLABLE · รับเงินก่อน ⇒ REVIVED แล้ว repoint ย้ายแถว SOLD id เดิม · รอบชี้ v2 · I-3", async () => {
    const f = await repointVes();
    for (const order of ["repoint", "late"] as const) {
      const b = await lateBooking({ ...f, cabins: ["D3"] }); const inp = await lateIn(b);
      const fl = () => acceptRaw(inp), fp = () => repoint(f.v, b.dep);
      const [r1, r2] = await race2(() => lockDep(b.dep), order === "late" ? fl : fp, order === "late" ? fp : fl, `XL3 ${order}`);
      const [rl, rp] = order === "late" ? [r1, r2] : [r2, r1];
      okR(rp, `XL3 ${order}: repoint`); eq((await depRow(b.dep)).v, v2of(f.v), `XL3 ${order}: รอบชี้ v2`);
      if (order === "late") await revivedOk(b, rl, inp, "XL3 late");
      else { const val = V(rl, "XL3 repoint"); eq([val.outcome, val.reason], ["REFUND", "NOT_SELLABLE"], "XL3 repoint ก่อน"); await refundMoneyOk(b, val, num(inp.amountSatang), "XL3"); await binv(b.dep, "XL3"); }
    }
  });
  await st2("X-4", "XL4 รับเงินช้าสองคำขอ (เลขอ้างอิง/คีย์ต่าง) การจองเดียวกัน (เรียงที่ pay: · ผู้รอ 2 ทรานซิทีฟ) ⇒ หนึ่ง REVIVED · อีกหนึ่ง STATE_CONFLICT NOT_EXPIRED (OC-3) · เงินของผู้ชนะเท่านั้น · ไม่มีคำขอคืน · hold ใหม่ 1", async () => {
    const b = await lateBooking({ cabins: ["D1"] }); const i1 = await lateIn(b), i2 = await lateIn(b);
    const [r1, r2] = await race2(() => lockDep(b.dep), () => acceptRaw(i1), () => acceptRaw(i2), "XL4");
    const win = isRevived(r1) ? 0 : isRevived(r2) ? 1 : -1; ok(win >= 0, `ไม่มีผู้ฟื้น ${fmt([r1, r2])}`);
    const lose = win === 0 ? r2 : r1; failR(lose, "STATE_CONFLICT", "XL4 ผู้แพ้", "NOT_EXPIRED");
    await revivedOk(b, win === 0 ? r1 : r2, win === 0 ? i1 : i2, "XL4");
    const ms = await moneyOf(b.id); eq([ms.filter((e) => e.kind === "RECEIVED").reduce((s, e) => s + num(e.amountSatang), 0), (await refundsOf(b.id)).length], [b.payable, 0], "เงินของผู้ชนะเท่านั้น");
  });
  await st2("X-5", "XL6 (A3-M2) การจอง A และ B คนละใบที่เคยถือเคบินเดียวกัน (A ถือ→หมดเวลา→B ถือ→หมดเวลา) รับเงินช้าพร้อมกัน (ผู้รอ 2 ที่ 1a) ⇒ หนึ่ง REVIVED · อีกหนึ่ง REFUND SOLD_OUT + RECEIVED 1 + คำขอคืน QUOTED · ไม่มีเตียงขายสองการจอง · I-1…I-6", async () => {
    const a = await lateBooking({ cabins: ["D2"] }); const b = await lateBooking({ v: a.v, p: a.p, d: a.dep, cabins: ["D2"], at0: 40 * MIN, sweepAt: 70 * MIN });
    eq(b.unitIds, a.unitIds, "เคบินเดียวกัน"); const ia = await lateIn(a), ib = await lateIn(b);
    const [ra, rb] = await race2(() => lockDep(a.dep), () => acceptRaw(ia), () => acceptRaw(ib), "XL6");
    ok([ra, rb].filter(isRevived).length === 1, `ฟื้นได้หนึ่งเท่านั้น ${fmt([R(ra.value).outcome, R(rb.value).outcome])}`);
    const [w, wi, l, li, lr] = isRevived(ra) ? [a, ia, b, ib, rb] : [b, ib, a, ia, ra];
    await revivedOk(w, isRevived(ra) ? ra : rb, wi, "XL6 ผู้ชนะ");
    const lv = V(lr, "XL6 ผู้แพ้"); eq([lv.outcome, lv.reason], ["REFUND", "SOLD_OUT"], "XL6 ผู้แพ้"); await refundMoneyOk(l, lv, num(li.amountSatang), "XL6 ผู้แพ้");
    const owners = await q<Rec>(`SELECT DISTINCT i."bookingId" FROM "TripUnit" u JOIN "TripBookingItem" i ON i.id = u."bookingItemId" WHERE u.id = ANY($1::text[])`, [a.unitIds]);
    eq(owners.map((x) => x.bookingId), [w.id], "เตียงเป็นของผู้ชนะเท่านั้น"); await binv(a.dep, "XL6");
  });
  await st2("X-6", "XL7 ร้านปล่อย hold ที่ถือเตียงเดิมอยู่ (releaseHold) ∥ รับเงินช้า (สองลำดับ · ผู้รอ 2) ⇒ ปล่อยก่อน = REVIVED · รับเงินก่อน = REFUND SOLD_OUT แล้วปล่อยสำเร็จ (เตียง FREE) · ข้อคงที่", async () => {
    for (const order of ["release", "late"] as const) {
      const b = await lateBooking({ cabins: ["D4"] }); const h = await fixt("ผู้อื่นถือเตียงเดิม", () => holdOk(SC({ now: at(110 * MIN) }), b.dep, b.unitIds)); const inp = await lateIn(b);
      const fl = () => acceptRaw(inp), fr = () => tsoft("releaseHold", SC({ now: LATE_AT }), { holdId: h, reason: "XL7" });
      const [r1, r2] = await race2(() => lockDep(b.dep), order === "late" ? fl : fr, order === "late" ? fr : fl, `XL7 ${order}`);
      const [rl, rr] = order === "late" ? [r1, r2] : [r2, r1];
      okR(rr, `XL7 ${order}: ปล่อย`);
      if (order === "release") await revivedOk(b, rl, inp, "XL7 ปล่อยก่อน");
      else { const val = V(rl, "XL7 รับเงินก่อน"); eq([val.outcome, val.reason], ["REFUND", "SOLD_OUT"], "XL7 รับเงินก่อน"); await refundMoneyOk(b, val, num(inp.amountSatang), "XL7"); eq((await unitRows(b.unitIds)).map((u) => [u.status, u.holdId]), b.unitIds.map(() => ["FREE", null]), "ปล่อยแล้ว FREE"); await binv(b.dep, "XL7"); }
    }
  });
  await st2("X-7", "XL5 (X21 บนเหมาเคบิน) รับเงินช้า ∥ งานลบผู้จองที่ทิ้ง runPdpaPurge (ตัวขวางถือแถวการจอง · ผู้รอ 2) ⇒ ไม่มี 40P01 · ไม่ THROW · REVIVED ครบสัญญา หรือ BOOKER_PURGED โดยไม่มีเงิน/เตียงเปลี่ยน · ข้อคงที่", async () => {
    const b = await lateBooking({ cabins: ["D1"] }); const inp = await lateIn(b); const s = await state0(b.dep);
    const [rl, rp] = await race2(() => blocker(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [b.id]), () => acceptRaw(inp), () => tsoft("runPdpaPurge", at(40 * 86_400_000), { tenantIds: [tA] }), "XL5");
    ok(rl.ok !== "THROW" && rp.ok !== "THROW", `ผล ${fmt([rl, rp])}`);
    if (isRevived(rl)) await revivedOk(b, rl, inp, "XL5");
    else { failR(rl, "STATE_CONFLICT", "XL5", "BOOKER_PURGED"); eq([(await moneyOf(b.id)).length, await fpUnits(b.dep), await counters(b.dep)], [0, s.fp, s.c], "ไม่มีเงิน/เตียงเปลี่ยน"); await binv(b.dep, "XL5"); }
  });
  groupLine("X");

  // ═══════════════ M เงิน ═══════════════
  section("M", "เงิน: สตางค์จำนวนเต็ม · ยอดเท่าทางทัวร์ · ลำดับ D เดิมบนรอบเตียง (OVERPAID/SHORT) · จ่ายซ้ำ · ไม่มีเงินค้างไร้เจ้าของ");
  const dues = async (bid: string) => (await q<Rec>(`SELECT status, "amountSatang", "paidSatang" FROM "TripPaymentDue" WHERE "bookingId" = $1 AND status <> 'CANCELLED' ORDER BY seq`, [bid])).map((x) => [x.status, num(x.paidSatang) === num(x.amountSatang)]);
  const moneyShape = async (bid: string, amount: number) => { const ms = await moneyOf(bid); return { kinds: [...new Set(ms.map((e) => String(e.kind)))].sort(), sum: ms.filter((e) => e.kind === "RECEIVED").reduce((s, e) => s + num(e.amountSatang), 0) === amount, ints: ms.every((e) => Number.isSafeInteger(num(e.amountSatang))), withDue: ms.every((e) => e.dueId !== null), status: (await bkRow(bid)).status, paid: num((await bkRow(bid)).paidSatang) === amount, dues: await dues(bid) }; };
  await st2("M-1", "REVIVED: รูปเงินบนรอบเตียงเท่าทางทัวร์ที่ยอดเดียวกัน (จ่ายเต็ม ⇒ PAID · จ่ายเท่ายอดถึงกำหนด ⇒ PART_PAID) — ชนิดแถว · Σ RECEIVED = ยอด · ผูกงวดทุกแถว · สถานะงวด · สตางค์จำนวนเต็ม", async () => {
    for (const part of [false, true]) {
      const b = await lateBooking({ cabins: ["D1"] }), t = await tourExpired();
      const amt = async (x: LB) => (part ? num(R(V(await quoteRaw(x.id), "quote")).dueNowSatang) : x.payable);
      const ab = await amt(b), at2 = await amt(t);
      const xb = await lateQA("M-1 เตียง", b, { amount: ab }), xt = await lateQA("M-1 ทัวร์", t, { amount: at2 });
      await revivedOk(b, xb.r, xb.inp, `M-1 ${part ? "PART" : "FULL"}`); eq(V(xt.r, "ทัวร์").outcome, "REVIVED", "ทัวร์ฟื้น");
      eq(await moneyShape(b.id, ab), await moneyShape(t.id, at2), `รูปเงิน ${part ? "PART_PAID" : "PAID"}`);
      eq((await bkRow(b.id)).status, part ? "PART_PAID" : "PAID", "สถานะ");
    }
  });
  await st2("M-2", "REFUND: รูปเงินบนรอบเตียง (SOLD_OUT) เท่าทางทัวร์ (OVERPAID ยอดเกิน 1 สตางค์) — RECEIVED 1 แถวไม่ผูกงวด · คำขอคืนยอดเต็ม QUOTED · การจอง EXPIRED · ไม่มี REFUNDED/RETAINED", async () => {
    const b = await lateBooking({ cabins: ["D2"] }); await fixt("ผู้อื่นถือ D2", () => holdOk(SC({ now: at(HOUR) }), b.dep, b.unitIds)); const t = await tourExpired();
    const xb = await lateQA("M-2 เตียง", b), xt = await lateQA("M-2 ทัวร์", t, { amount: t.payable + 1 });
    const vb = V(xb.r, "เตียง"), vt = V(xt.r, "ทัวร์"); eq([vb.reason, vt.reason], ["SOLD_OUT", "OVERPAID"], "เหตุ");
    const shape = async (bid: string, amount: number) => ({ m: (await moneyOf(bid)).map((e) => [e.kind, num(e.amountSatang) === amount, e.dueId]), r: (await refundsOf(bid)).map((x) => [x.status, num(x.amountSatang) === amount, R(x.computed).path]), st: (await bkRow(bid)).status });
    eq(await shape(b.id, num(xb.inp.amountSatang)), await shape(t.id, num(xt.inp.amountSatang)), "รูปเงิน REFUND");
  });
  await st2("M-3", "ลำดับ D บนรอบเตียง (A3-M2): โอนเกินยอด + เตียงเดิมไม่ว่าง ⇒ OVERPAID (ไม่ใช่ SOLD_OUT) · เตียงไม่ถูกแตะ", async () => {
    const b = await lateBooking({ cabins: ["D3"] }); await fixt("ผู้อื่นถือ D3", () => holdOk(SC({ now: at(HOUR) }), b.dep, b.unitIds));
    const s = await state0(b.dep); const { inp, r } = await lateQA("M-3", b, { amount: b.payable + 1 }); await refundOk(b, r, inp, "OVERPAID", s.fp, s.c, "M-3");
  });
  await st2("M-4", "ลำดับ D บนรอบเตียง: โอนขาดกว่ายอดถึงกำหนด + เตียงเดิมว่าง ⇒ SHORT · เตียงไม่ถูกแตะ (ไม่ถือแล้วคืน)", async () => {
    const b = await lateBooking({ cabins: ["D4"] }); const due = num(R(V(await quoteRaw(b.id), "quote")).dueNowSatang); ok(due > 1, `dueNow ${due}`);
    const s = await state0(b.dep); const { inp, r } = await lateQA("M-4", b, { amount: due - 1 }); await refundOk(b, r, inp, "SHORT", s.fp, s.c, "M-4");
  });
  await st2("M-5", "ลำดับ D: โอนขาด + เตียงเดิมไม่ว่าง ⇒ SOLD_OUT (มาก่อน SHORT) · จ่ายซ้ำหลัง REVIVED ด้วยคีย์/เลขอ้างอิงใหม่ ⇒ STATE_CONFLICT NOT_EXPIRED · ไม่มีเงิน/คำขอคืน/hold เพิ่ม", async () => {
    const b = await lateBooking({ cabins: ["D1"] }); await fixt("ผู้อื่นถือ D1", () => holdOk(SC({ now: at(HOUR) }), b.dep, b.unitIds));
    const due = num(R(V(await quoteRaw(b.id), "quote")).dueNowSatang); const s = await state0(b.dep);
    const x = await lateQA("M-5", b, { amount: due - 1 }); await refundOk(b, x.r, x.inp, "SOLD_OUT", s.fp, s.c, "M-5 ขาด+ไม่ว่าง");
    const c = await lateBooking({ cabins: ["D2"] }); const y = await lateQA("M-5 ฟื้น", c); await revivedOk(c, y.r, y.inp, "M-5 ฟื้น");
    const s0 = fmt([await moneyOf(c.id), await refundsOf(c.id), await holdsOfBk(c.id), await fpUnits(c.dep)]);
    failR(await acceptRaw(await lateIn(c), at(3 * HOUR)), "STATE_CONFLICT", "จ่ายซ้ำ", "NOT_EXPIRED");
    eq(fmt([await moneyOf(c.id), await refundsOf(c.id), await holdsOfBk(c.id), await fpUnits(c.dep)]), s0, "ไม่มีการเขียน");
  });
  await st2("M-6", "ไม่มีเงินค้างไร้เจ้าของ (ทั้งร้านทดสอบหลังทุกหมวด): ทุกการจองที่มี RECEIVED ⇒ การจองยัง active หรือมีคำขอคืน · ชนิดแถวเงิน ⊆ ชนิดเดิม · ทุกยอดเป็นจำนวนเต็ม · ตรวจ ≥ 15 การจอง", async () => {
    needSetup();
    const rows = await q<Rec>(`SELECT b.id, b.status, (SELECT count(*)::int FROM "TripRefundRequest" r WHERE r."bookingId" = b.id) AS nreq FROM "TripBooking" b WHERE b."tenantId" = $1 AND EXISTS (SELECT 1 FROM "TripMoneyEvent" e WHERE e."bookingId" = b.id AND e.kind = 'RECEIVED')`, [tA]);
    ok(rows.length >= 15, `ตรวจได้ ${rows.length} การจอง (น้อยเกินไป)`);
    const orphan = rows.filter((x) => !ACTIVE_BK.includes(String(x.status)) && num(x.nreq) === 0); eq(orphan.map((x) => [x.id, x.status]), [], "เงินไร้เจ้าของ");
    const kinds = (await q<{ k: string }>(`SELECT DISTINCT kind AS k FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [tA])).map((x) => x.k);
    eq(kinds.filter((k) => !["RECEIVED", "REFUNDED", "RETAINED", "REVENUE_RECOGNISED", "PASS_THROUGH_PAID", "CREDIT_ISSUED"].includes(k)), [], "ชนิดแถวเงินใหม่");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1 AND "amountSatang" < 0`, [tA]), 0, "ยอดติดลบ");
  });
  groupLine("M");

  // ═══════════════ Q-5 (หลัง L R Q X M) ═══════════════
  await st2("Q-5", "ทุกคู่ ทำนาย/ผลจริง ของหมวด L R Q M (ยอดเดียวกัน · ไม่มีใครแทรก) ตรงกัน · seatsLeftNow = seats เมื่อ REVIVED บนรอบเตียง (ทัวร์คู่เทียบ = ที่ว่างทั้งรอบ) · ครอบ ≥ 15 คู่ และเหตุ REVIVED SOLD_OUT NOT_SELLABLE OVERPAID SHORT", async () => {
    ok(QPAIRS.length >= 15 && QPAIRS.filter((x) => x.berth).length >= 12, `คู่ ${QPAIRS.length} (รอบเตียง ${QPAIRS.filter((x) => x.berth).length})`);
    eq(QPAIRS.filter((x) => !isDeepStrictEqual(x.pred, x.act)).map((x) => `${x.what}: ${fmt(x.pred)}≠${fmt(x.act)}`), [], "ทำนายไม่ตรง");
    eq(QPAIRS.filter((x) => x.berth && x.act[0] === "REVIVED" && x.left !== x.seats).map((x) => `${x.what}: ${x.left}/${x.seats}`), [], "seatsLeftNow ของ REVIVED");
    const seen = new Set(QPAIRS.map((x) => String(x.act[0] === "REVIVED" ? "REVIVED" : x.act[1])));
    eq(["REVIVED", "SOLD_OUT", "NOT_SELLABLE", "OVERPAID", "SHORT"].filter((k) => !seen.has(k)), [], "ครอบเหตุ");
  });

  // ═══════════════ V ช่องของจอ b (§5.7) ═══════════════
  section("V", "loadBerthMapVM ช่องใหม่ของจอ b: sharedOpen · sale.berths · can.viewPassengers · hold.bookingCode · hold.heldAt · header.homePort · งบคำสั่งเท่าเดิม");
  const vmOf = async (dep: string, o: { bk?: boolean; pax?: boolean; can?: Rec } = {}): Promise<Rec> => {
    const f = BMAP?.loadBerthMapVM; if (typeof f !== "function") throw new AssertFail("ไม่มี loadBerthMapVM");
    const r = R(await (f as AnyFn)(SC(), { unitId: uA, departureId: dep }, { canViewBookings: o.bk === true, canViewPassengers: o.pax === true, ...(o.can ? { can: o.can } : {}) }));
    if (r.ok !== true) throw new AssertFail(`loadBerthMapVM: ${fmt(r)}`); return R(r.value);
  };
  const cabinsVM = (vm: Rec) => asArr(vm.decks).flatMap((d) => asArr(d.cabins));
  const cabinVM = (vm: Rec, code: string) => cabinsVM(vm).find((c) => c.code === code) ?? {};
  const holdsVM = (vm: Rec): Rec[] => { const m = new Map<string, Rec>(); for (const c of cabinsVM(vm)) for (const b of asArr(c.berths)) { const h = asRec(b.hold); if (h) m.set(String(h.holdId), h); } return [...m.values()]; };
  const sharedOf = (vm: Rec) => { const s = R(vm.summary).sharedOpen; if (!Array.isArray(s)) throw new AssertFail(`summary.sharedOpen ไม่มี (${fmt(R(vm.summary))})`); return asArr(s).map((x) => ({ cabinId: x.cabinId, cabinCode: x.cabinCode, freeBerths: x.freeBerths, needsShop: x.needsShop, allowedSex: x.allowedSex })).sort((a, b) => String(a.cabinCode).localeCompare(String(b.cabinCode))); };
  const saleB = (vm: Rec, code: string) => { const s = R(R(cabinVM(vm, code).sale).berths); return [s.free, s.state]; };
  await st2("V-1", "sharedOpen (T31 ANY): เคบิน sellPerBerth ที่มีผู้อยู่ ≥ 1 (HELD หรือ SOLD) และเตียงหลัก FREE ≥ 1 เท่านั้น — S1 (ถือ 1) · S4 (ขาย 1) อยู่ · S2 เหมาเต็ม · S3 ว่าง · D1 เหมา ไม่อยู่ · ช่องตรงฐาน", async () => {
    const f = await fx(); const d = await fixt("รอบ ANY + ผู้อยู่", async () => {
      const dd = (await shareDep("ANY", false, f)).d;
      okR(await holdS(dd, [await berthOf(dd, "S1", "ล่าง")]), "S1 ล่าง"); okR(await hold(SC(), dd, await ids(dd, ["S2"])), "S2 เหมา"); okR(await hold(SC(), dd, await ids(dd, ["D1"])), "D1 เหมา");
      okR(await bookNowB(SC(), [sl(f.p, dd, [await berthOf(dd, "S4", "บน")], { a: 1 })]), "S4 ขาย 1"); return dd;
    });
    const vm = await vmOf(d, { bk: true, pax: true });
    eq(sharedOf(vm), [{ cabinId: await cab(d, "S1"), cabinCode: "S1", freeBerths: 1, needsShop: false, allowedSex: null }, { cabinId: await cab(d, "S4"), cabinCode: "S4", freeBerths: 1, needsShop: false, allowedSex: null }], "sharedOpen");
  });
  await st2("V-2", "sharedOpen.allowedSex (SAME_GENDER + สวิตช์เปิด · S3 ผู้อยู่ F): ผู้มีสิทธิ์ดูผู้เดินทาง ⇒ 'F' · ผู้ไม่มีสิทธิ์ ⇒ null (R7-T7) และ JSON ทั้งก้อนไม่มี allowedSex 'F' · needsShop false ทั้งคู่", async () => {
    const f = await fx(); const d = await fixt("รอบ SAME_GENDER เปิด + F", async () => { const dd = (await shareDep("SAME_GENDER", true, f)).d; okR(await holdS(dd, [await berthOf(dd, "S3", "ล่าง")], { sex: "F" }), "F"); return dd; });
    const yes = await vmOf(d, { pax: true }), no = await vmOf(d, { pax: false }); const cid = await cab(d, "S3");
    eq(sharedOf(yes), [{ cabinId: cid, cabinCode: "S3", freeBerths: 1, needsShop: false, allowedSex: "F" }], "มีสิทธิ์");
    eq(sharedOf(no), [{ cabinId: cid, cabinCode: "S3", freeBerths: 1, needsShop: false, allowedSex: null }], "ไม่มีสิทธิ์");
    ok(!/"allowedSex":"F"/.test(JSON.stringify(no)), "ผู้ไม่มีสิทธิ์เห็น allowedSex F");
  });
  await st2("V-3", "sale.berths {free, state} ครบ 4 ค่า + free 0: SAME_GENDER สวิตช์ปิด ⇒ D1 [2,WHOLE_ONLY] · D2 เหมาแล้ว [0,WHOLE_ONLY] · S1 ว่าง [2,NOT_READY] · S2 เหมาแล้ว [0,NEEDS_SHOP] · F1 [2,WHOLE_ONLY] (ไม่นับเตียงเสริม) · ANY ⇒ S1 ถือ 1 [1,OPEN] · S3 [2,OPEN] · SHOP_CONFIRM ⇒ S1 ถือ 1 [1,NEEDS_SHOP] · S3 [2,OPEN]", async () => {
    const f = await fx();
    const d1 = await fixt("รอบ SAME_GENDER ปิด", async () => { const dd = (await shareDep("SAME_GENDER", false, f)).d; okR(await hold(SC(), dd, await ids(dd, ["S2"])), "S2 เหมา"); okR(await hold(SC(), dd, await ids(dd, ["D2"])), "D2 เหมา"); return dd; });
    const d2 = await fixt("รอบ ANY", async () => { const dd = (await shareDep("ANY", false, f)).d; okR(await holdS(dd, [await berthOf(dd, "S1", "ล่าง")]), "S1"); return dd; });
    const d3 = await fixt("รอบ SHOP_CONFIRM", async () => { const dd = (await shareDep("SHOP_CONFIRM", false, f)).d; const u = await berthOf(dd, "S1", "ล่าง"); const r0 = await holdS(dd, [u]); if (r0.ok !== true) okR(await holdS(dd, [u], { confirm: true }), "S1 ยืนยัน"); return dd; });
    const a = await vmOf(d1), b = await vmOf(d2), c = await vmOf(d3);
    eq([saleB(a, "D1"), saleB(a, "D2"), saleB(a, "S1"), saleB(a, "S2"), saleB(a, "F1")], [[2, "WHOLE_ONLY"], [0, "WHOLE_ONLY"], [2, "NOT_READY"], [0, "NEEDS_SHOP"], [2, "WHOLE_ONLY"]], "SAME_GENDER ปิด");
    eq([saleB(b, "S1"), saleB(b, "S3")], [[1, "OPEN"], [2, "OPEN"]], "ANY");
    eq([saleB(c, "S1"), saleB(c, "S3")], [[1, "NEEDS_SHOP"], [2, "OPEN"]], "SHOP_CONFIRM");
    ok(cabinsVM(a).length === 10 && cabinsVM(a).every((x) => typeof R(R(x.sale).berths).free === "number"), "ทุกเคบินมี sale.berths");
  });
  await st2("V-4", "can.viewPassengers: action berths-actions.ts ใส่ viewPassengers ใน can (จาก trips.passenger.view · OC-7) · VM ส่ง opts.can ผ่านครบรวม viewPassengers", async () => {
    const src = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths-actions.ts")) ? readFileSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths-actions.ts"), "utf8").replace(/\/\/.*$/gm, "") : "";
    const can = src.match(/can\s*:\s*\{([^}]*)\}/)?.[1] ?? ""; const ent = can.split(",").map((x) => x.trim()).find((x) => /^viewPassengers\b/.test(x)) ?? "";
    ok(ent !== "", `can ของ action ไม่มี viewPassengers (${can.slice(0, 160)})`);
    const nm = src.match(/const\s+(\w+)\s*=\s*has\(\s*["']trips\.passenger\.view["']\s*\)/)?.[1] ?? "";
    ok(ent === "viewPassengers" ? nm === "viewPassengers" : (nm !== "" && new RegExp(`^viewPassengers\\s*:\\s*${nm}$`).test(ent)) || /^viewPassengers\s*:\s*has\(\s*["']trips\.passenger\.view["']\s*\)$/.test(ent), `viewPassengers ไม่ได้มาจาก trips.passenger.view (${ent} · ${nm})`);
    const { v, p } = await fx(); const d = await fixt("รอบ", () => mkBerthDep(v, p, nextDate()));
    const want = { hold: true, release: false, extend: true, confirm: false, viewBookings: false, viewPassengers: true };
    eq((await vmOf(d, { can: want })).can, want, "VM ส่ง can ผ่าน");
  });
  await st2("V-5", "hold.bookingCode: hold ของการจองที่รอชำระ (PAY_NOW D3) ⇒ เลขจองเมื่อ canViewBookings · hold ไม่มีการจอง (placeHold D1) ⇒ null · ผู้ไม่มีสิทธิ์ ⇒ null ทุก hold และ JSON ทั้งก้อนไม่มีเลขจองใดของรอบ (รวมเตียงที่ขาย D4 · OC-12)", async () => {
    const { v, p } = await fx();
    const fxr = await fixt("รอบ + การจอง", async () => { const d = await mkBerthDep(v, p, nextDate()); const pn = refs(okR(await bookNowB(SC(), [bl(p, d, await cabs(d, ["D3"]))], { pay: "PAY_NOW" }), "PAY_NOW"))[0] ?? {}; const pl = refs(okR(await bookNowB(SC(), [bl(p, d, await cabs(d, ["D4"]))]), "PAY_LATER"))[0] ?? {}; const h = await holdOk(SC(), d, await ids(d, ["D1"])); return { d, pn: String(pn.bookingId), pl: String(pl.bookingId), h }; });
    const codeOf = async (id: string) => String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [id]))[0]?.code ?? "");
    const c3 = await codeOf(fxr.pn), c4 = await codeOf(fxr.pl); ok(c3.length >= 4 && c4.length >= 4, "เลขจอง");
    const hv = (vm: Rec) => Object.fromEntries(holdsVM(vm).map((h) => [String(h.holdId), h.bookingCode]));
    const yes = await vmOf(fxr.d, { bk: true }), no = await vmOf(fxr.d, { bk: false });
    const hp = String((await q<Rec>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1 AND status = 'ACTIVE'`, [fxr.pn]))[0]?.id ?? "");
    eq([hv(yes)[hp], hv(yes)[fxr.h]], [c3, null], "มีสิทธิ์");
    ok(holdsVM(no).length === 2 && holdsVM(no).every((h) => "bookingCode" in h && h.bookingCode === null), `ไม่มีสิทธิ์ ${fmt(holdsVM(no))}`);
    const s = JSON.stringify(no); ok(!s.includes(c3) && !s.includes(c4), "เลขจองรั่วถึงผู้ไม่มีสิทธิ์");
  });
  await st2("V-6", "hold.heldAt = AuditLog.createdAt ของ trips.hold.place ทุก hold (placeHold และตะกร้า holdTrips · OC-11) · hold ที่ไม่มีแถว audit ⇒ null", async () => {
    const { v, p } = await fixt("เรือ", () => fx());
    const fr = await fixt("รอบ + hold สองทาง", async () => { const d = await mkBerthDep(v, p, nextDate()); const hp = await holdOk(SC(), d, await ids(d, ["D1"])); const hb = await holdBOk(SC(), [bl(p, d, await cabs(d, ["D2"]))]); return { d, hp, hb: String(strs(hb.v.holdIds)[0]) }; });
    const auditMs = async (hid: string) => num((await q<Rec>(`SELECT (extract(epoch FROM "createdAt") * 1000)::float8 AS ms FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2 ORDER BY "createdAt" LIMIT 1`, [tA, hid]))[0]?.ms);
    const hm = (vm: Rec) => Object.fromEntries(holdsVM(vm).map((h) => [String(h.holdId), h.heldAt]));
    const a = hm(await vmOf(fr.d));
    for (const hid of [fr.hp, fr.hb]) { const ms = await auditMs(hid); ok(Number.isFinite(ms) && typeof a[hid] === "string" && Math.abs(Date.parse(String(a[hid])) - ms) < 1, `heldAt ${hid.slice(-6)}: ${fmt(a[hid])} vs ${ms}`); }
    await fixt("ลบ audit ของ placeHold (ตัวควบคุม)", async () => { const c = await pool.connect(); try { await c.query("BEGIN"); await c.query(GUC_ON); await c.query(`DELETE FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2`, [tA, fr.hp]); await c.query("COMMIT"); } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); } });
    const b = hm(await vmOf(fr.d)); ok(fr.hp in b && b[fr.hp] === null && typeof b[fr.hb] === "string", `ไม่มี audit ⇒ null ${fmt(b)}`);
  });
  await st2("V-7", "header.homePort = Vessel.homePort ของเรือของรอบ · เรือที่ไม่ตั้ง ⇒ null (มีคีย์)", async () => {
    const fr = await fixt("เรือมีท่าเรือ", async () => { const v = await mkVes("V7"); await pool.query(`UPDATE "Vessel" SET "homePort" = $2 WHERE id = $1`, [v.vessel, "ท่าเรือรัษฎา QC"]); const p = await mkProd(v); return { d: await mkBerthDep(v, p, nextDate()) }; });
    const f0 = await fx(); const d0 = await fixt("เรือไม่มีท่าเรือ", async () => { await pool.query(`UPDATE "Vessel" SET "homePort" = NULL WHERE id = $1`, [f0.v.vessel]); return mkBerthDep(f0.v, f0.p, nextDate()); });
    const h1 = R((await vmOf(fr.d)).header), h0 = R((await vmOf(d0)).header);
    eq([h1.homePort, "homePort" in h0, h0.homePort], ["ท่าเรือรัษฎา QC", true, null], "homePort");
  });
  await st2("V-8", `งบคำสั่ง (OC-8): VM (canViewBookings + canViewPassengers) ของเรือ 30 เคบิน (มีถือ/ขาย/การจองรอชำระ) ≤ 10 · เท่าเรือ 10 เคบิน · เท่าค่าบนฐาน (${VM_SQL_PIN}) — ไม่เพิ่มคำสั่ง`, async () => {
    const m = await vmBudget(); INFO.push(`V-8: คำสั่ง VM เรือเล็ก ${m.small} · เรือ 30 เคบิน ${m.big}`);
    ok(m.small <= 10 && m.big <= 10 && m.small === m.big, `คำสั่ง ${m.small} / ${m.big}`); eq(m.big, VM_SQL_PIN, "เท่าค่าบนฐาน");
  });
  await st2("V-9", "r1 M15: sharedOpen เฉพาะเคบิน sellPerBerth — D1 (ขายเหมาเท่านั้น) มีผู้อยู่ 1 เตียง (ตั้งตรงฐาน HELD ผูก hold ของ D2 · ตัวควบคุม) + FREE 1 ⇒ ไม่อยู่ใน sharedOpen · sale.berths [1, WHOLE_ONLY] · ตัวควบคุมบวก S1 ถือ 1 (ANY) อยู่", async () => {
    const f = await fx(); const fr = await fixt("รอบ ANY + D1 ผู้อยู่ 1 + S1 ถือ 1", async () => {
      const dd = (await shareDep("ANY", false, f)).d; const hD2 = await holdOk(SC(), dd, await ids(dd, ["D2"]));
      okR(await holdS(dd, [await berthOf(dd, "S1", "ล่าง")]), "S1 ล่าง");
      const u = sorted(await ids(dd, ["D1"]))[0]; await pool.query(`UPDATE "TripUnit" SET status = 'HELD', "holdId" = $2 WHERE id = $1`, [u, hD2]); return { dd, u };
    });
    try {
      const vm = await vmOf(fr.dd, { bk: true, pax: true });
      eq(sharedOf(vm).map((x) => x.cabinCode), ["S1"], "sharedOpen มีเฉพาะ S1");
      eq(saleB(vm, "D1"), [1, "WHOLE_ONLY"], "D1 sale.berths");
    } finally { await pool.query(`UPDATE "TripUnit" SET status = 'FREE', "holdId" = NULL WHERE id = $1`, [fr.u]); }
  });
  groupLine("V");

  // ═══════════════ N ทางทัวร์ ═══════════════
  section("N", "ทางทัวร์ (รอบนับที่นั่ง): รับเงินช้า/ทำนาย ผลทุกไบต์เดิม + จำนวน SQL เท่าค่าบนฐาน · ไม่มีคำสั่ง TripUnit (เขียวตั้งแต่รอบ 0)");
  await st("N-1", `acceptLatePayment ทัวร์ REVIVED (จ่ายเต็ม): value ทั้งก้อน = {REVIVED · null · PAID · version ฐาน · paid = payable · outstanding 0 · null · 0 · false} · SQL = ${N_PINS.acceptRevived} · ไม่มี "TripUnit"`, async () => {
    await nWarm(); const b = await tourExpired(); const inp = await lateIn(b);
    const { r, sql } = await sqlOf(() => acceptRaw(inp)); INFO.push(`N-1: SQL acceptLatePayment ทัวร์ REVIVED ${sql.length}`);
    const bk = await bkRow(b.id);
    eq(V(r, "ทัวร์"), { bookingId: b.id, outcome: "REVIVED", reason: null, status: "PAID", version: num(bk.version), paidSatang: b.payable, outstandingSatang: 0, refundRequestId: null, refundSatang: 0, replayed: false }, "value");
    eq([sql.filter((x) => /"TripUnit"/.test(x)).length, sql.length], [0, N_PINS.acceptRevived], "SQL");
  });
  await st("N-2", `acceptLatePayment ทัวร์ REFUND OVERPAID: value ทั้งก้อน · RECEIVED 1 ไม่ผูกงวด · คำขอคืน QUOTED · SQL = ${N_PINS.acceptRefund} · ไม่มี "TripUnit"`, async () => {
    await nWarm(); const b = await tourExpired(); const inp = await lateIn(b, { amount: b.payable + 1 });
    const { r, sql } = await sqlOf(() => acceptRaw(inp)); INFO.push(`N-2: SQL acceptLatePayment ทัวร์ REFUND ${sql.length}`);
    const bk = await bkRow(b.id); const rq = (await refundsOf(b.id))[0] ?? {};
    eq(V(r, "ทัวร์"), { bookingId: b.id, outcome: "REFUND", reason: "OVERPAID", status: "EXPIRED", version: num(bk.version), paidSatang: b.payable + 1, outstandingSatang: 0, refundRequestId: rq.id, refundSatang: b.payable + 1, replayed: false }, "value");
    await refundMoneyOk(b, V(r, "ทัวร์"), b.payable + 1, "N-2");
    eq([sql.filter((x) => /"TripUnit"/.test(x)).length, sql.length], [0, N_PINS.acceptRefund], "SQL");
  });
  await st("N-3", `quoteLatePayment ทัวร์: value ทั้งก้อน (seatsLeftNow = ที่ว่างทั้งรอบ 21 · predicted REVIVED · dueNow = Σ งวดที่ถึงกำหนด) · SQL = ${N_PINS.quote} · ไม่มี "TripUnit"`, async () => {
    await nWarm(); const b = await tourExpired();
    const { r, sql } = await sqlOf(() => quoteRaw(b.id, b.payable)); INFO.push(`N-3: SQL quoteLatePayment ทัวร์ ${sql.length}`);
    const bk = await bkRow(b.id); const val = V(r, "quote");
    const due = num((await q<Rec>(`SELECT COALESCE(sum("amountSatang" - "paidSatang"), 0)::int AS n FROM "TripPaymentDue" WHERE "bookingId" = $1 AND status <> 'CANCELLED' AND "dueAt" <= $2`, [b.id, LATE_AT]))[0]?.n);
    eq(val, { bookingId: b.id, version: num(bk.version), dueNowSatang: due, graceHours: 0, payableSatang: b.payable, outstandingSatang: b.payable, seats: 2, seatsLeftNow: 21, predicted: { outcome: "REVIVED", reason: null }, sibling: null, openRequest: null }, "value");
    eq([sql.filter((x) => /"TripUnit"/.test(x)).length, sql.length], [0, N_PINS.quote], "SQL");
  });
  groupLine("N");
  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย: ไม่มี 40P01 · เครือข่าย · ผลไม่รั่ว · ลบร้านชั่วคราว");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01 ในกลุ่ม X", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("E-2", "ผลของบริการที่ชุดนี้เรียกไม่มีข้อความดิบของฐาน/ชื่อ constraint/tenantId", () => {
    const pats = [new RegExp(`${tA}|${tB}`), /violates|duplicate key|SQLSTATE|relation "/i, /[A-Za-z]_(key|fkey|check|pkey)\b/];
    const bad: string[] = []; for (const [n, r] of ALL) { const s = JSON.stringify(r); for (const re of pats) if (re.test(s)) { bad.push(`${n}:${re.source.slice(0, 16)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  await st("E-3", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้ของชุด", async () => {
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripHold", "TripBooking"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    tenantIds.length = 0;
  });
  groupLine("E");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupGlobal(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (PREPASS.length) INFO.push(`PREPASS (st2 ที่ผลบนฐานตรงแล้ว · นับเป็น NOTBUILT จนมี berthReviveFactsTx): ${PREPASS.join(" ")}`);
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.4 a3 · รับเงินหลังหมดเวลาถือเตียงเดิม + ข้อมูลจอ b =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
