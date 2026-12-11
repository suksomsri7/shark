// ─────────────────────────────────────────────────────────────
// trips/agency-cancel.ts — ร้านยกเลิกการจองเอเจนซี่ (CONFIRMED · ทั้งใบ OQ116) · QUOTE / EXECUTE · RUN TRIPS A1.5a4
// ใบสั่ง ledger/trips-briefs/A1.5.md "A1.5a4 — ใบสรุปปัจจุบัน" + §4.4 ง + มติผู้คุม 9 ธ.ค. 2569 (ข้อสอบ qc-trips-a1.5a4 = สัญญา)
//
// 🔴 บริการตรวจสิทธิ์ trips.refund.approve เอง (ctx STAFF · สมาชิกร้าน + หน่วย) · ไม่ใช่การจองเอเจนซี่ที่เอเจนซี่เก็บเงิน / ไม่ CONFIRMED / ร้านอื่น / ไม่มี ⇒ NOT_FOUND ข้อความเดียว
// 🔴 ยอด: refundQuoteFromSnapshot (money-core) → cancellationOf (agent-ledger-core · A23 จาก snapshot · n = 1) ⇒ แถว CANCELLATION เดียวผ่าน postBookingLedgerInTx
//    (ctx SYSTEM agency.cancel · คีย์ cxl:<bookingId>:1 · refEntryId = แถว CHARGE) · ยอด 0 ⇒ ไม่มีแถว แต่ยกเลิกสำเร็จ · คอมฯ status/clawback ตาม cancellationOf
// 🔴 ที่นั่ง: บรรทัด SEAT ที่มี allotmentId ⇒ returnAllotSeatsInTx (returnToQuota = X25 ของ snapshot · รอบที่ร้านยกเลิก ⇒ false เสมอ · MINOR 13) · ที่เหลือ ⇒ returnSoldInTx
// 🔴 การจอง CONFIRMED→CANCELLED ผ่าน casStatus ตรง (ภายใน) — ด่านเอเจนซี่ของ transitionBookingInTx (booking.ts) ไม่เปิดให้ใคร: ด่านนั้นไม่ถูกแก้ ไฟล์นี้ไม่เรียก transitionBookingInTx
// 🔴 ลำดับล็อก EXECUTE: 0 advisory refund:<bookingId> (lockMoneyKey · คีย์ต่างจากคำขอคืนเงินของ refund.ts ซึ่งใช้ id คำขอ) → อ่านไม่ล็อก (กันซ้ำ) →
//    1a รอบ → 1b โควตาของบรรทัด (เรียง id) → 2b การจอง FOR UPDATE (ตรวจซ้ำใต้ล็อก) → คืนที่นั่ง (ล็อกเดิม) → 2b CAS → กฎโค้ด → 2e คอมฯ → 2f สมุด → แถวผล → 2h event + audit
//    เทียบ: รับยอดส่ง (pay:<id> → 1a → 1b → 2b) · ยืนยัน (ตะกร้า → บัญชี → สินค้า → 1a → 1b → 2e → 2f) · ร้านยกเลิกรอบ T1.6 (1a → 2b) · งานเลยเส้นตาย (1a → 2b → แถวผล) · ตัวกวาด (1a → hold)
// 🔴 ไม่ใช้ prisma ดิบ (tenantDb) · ไม่มี any
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import type { SellCtx, SellResult } from "@/lib/core/sellable";
import { tourRefundFloorPctAt } from "@/lib/core/settings/legal/th-tour-2569";
import { bookingEventPayload, emitMoney, lockMoneyKey } from "./money";
import { refundQuoteFromSnapshot } from "./money-core";
import { BookingAbort, casStatus } from "./booking";
import { bookingColumnsFromSnapshot, seatsOfSnapshot, type SnapshotShape } from "./booking-core";
import { cancellationOf } from "./agent-ledger-core";
import { postBookingLedgerInTx } from "./agent-ledger";
import { holdRequestHash, parseCtx, returnSoldInTx, sellFail, type CapacityPolicies, type Ctx, type Failure, type Gate, type Tx } from "./capacity";
import { gateOf, loadCapacityPolicies, runTxC } from "./capacity-service";
import { lockDeparturesInTx, returnAllotSeatsInTx } from "./quota";
import { releasePromoInTx } from "./promo";
import { snapshotValue, type TripsBookingSnapshot } from "./snapshot";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const SYS_JOB = "agency.cancel";
const AUDIT_ACTION = "trips.booking.agency_cancel";
const REASON_KINDS = ["CUSTOMER", "EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"] as const;
type ReasonKind = (typeof REASON_KINDS)[number];

/** ข้อความของเหตุใหม่ (ใบสรุป a4 "ข้อความ" · ไทยใช้ใน messageTh · อังกฤษสำหรับจอรอบ b) */
export const AGENCY_CANCEL_TEXT = {
  CANCEL_POLICY_CONTRACT: {
    th: "นโยบายยกเลิกตามสัญญาเอเจนซี่ยังไม่รองรับในรุ่นนี้ — ใช้เหตุ 'ร้าน/ภายนอก' (คืนเต็ม) แล้วบันทึกค่ายกเลิกตามสัญญาเป็น 'ปรับยอด' ที่มีผู้อนุมัติ",
    en: "Contract cancellation terms are not supported yet — cancel with a shop/external reason (full refund), then record the contract fee as an approved adjustment",
  },
  DEPARTURE_STARTED: { th: "รอบนี้ออกเดินทางแล้ว ยกเลิกด้วยเหตุจากลูกค้าไม่ได้", en: "The trip has started; customer-reason cancellation is closed" },
  REASON_KIND_ON_CANCELLED_DEPARTURE: { th: "รอบที่ร้านยกเลิกแล้วต้องใช้เหตุจากร้านหรือภายนอก", en: "Use a shop or external reason for a shop-cancelled departure" },
  CANCELLATION_CHANGED: { th: "ยอดยกเลิกเปลี่ยนจากที่เสนอไว้ — ดูยอดใหม่แล้วยืนยันอีกครั้ง", en: "The cancellation amount changed since the quote — review the new amount and confirm again" },
  ALREADY_CANCELLED: { th: "การจองนี้ถูกยกเลิกแล้ว", en: "This booking is already cancelled" },
  COMMISSION_STATE: { th: "สถานะค่าคอมมิชชันของการจองนี้เปลี่ยนแล้ว ยกเลิกทางนี้ไม่ได้", en: "The commission of this booking is no longer pending" },
} as const;
const failText = (code: Failure["code"], reason: keyof typeof AGENCY_CANCEL_TEXT): Failure => sellFail(code, { reason }, AGENCY_CANCEL_TEXT[reason].th);
function abortText(code: Failure["code"], reason: keyof typeof AGENCY_CANCEL_TEXT): never {
  const e = new BookingAbort(code, { reason });
  Object.assign(e, { messageTh: AGENCY_CANCEL_TEXT[reason].th });
  throw e;
}
const NF = (): Failure => sellFail("NOT_FOUND");
/** r2 m-3: การจองเอเจนซี่ของร้านนี้ที่ยกเลิกแล้ว (คีย์ใหม่/QUOTE) ⇒ STATE_CONFLICT ALREADY_CANCELLED · อื่นที่ไม่ใช่ของทางนี้ ⇒ NOT_FOUND */
const goneOrNF = (b: BookingRow | undefined): Failure => (b && b.collectMode === "AGENT" && b.agentAccountId !== null && b.status === "CANCELLED" ? failText("STATE_CONFLICT", "ALREADY_CANCELLED") : NF());

const INPUT = z.strictObject({
  bookingId: z.string().trim().min(1).max(128),
  mode: z.enum(["QUOTE", "EXECUTE"]),
  reasonKind: z.enum(REASON_KINDS),
  reason: z.string().trim().min(1).max(120),
  expectedVersion: z.number().int().min(0).optional(),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_:.-]{8,100}$/).optional(),
  /** r2 m-1: ยอดมีเครื่องหมายจาก QUOTE — EXECUTE ต้องส่ง · ยอดใต้ล็อกต่าง ⇒ PRICE_CHANGED ไม่เขียน */
  expectedCancellationSatang: z.number().int().min(-2_147_483_647).max(2_147_483_647).optional(),
});
type In = z.infer<typeof INPUT>;
export type AgencyCancelQuote = { refundBp: number; cancellationSatang: number; keepSatang: number; commissionClawSatang: number; seatsBack: { allot: number; public: number }; warnings: string[] };
export type AgencyCancelValue = AgencyCancelQuote & { bookingId: string; version: number; replayed: boolean };

type BookingRow = { id: string; status: string; version: number; collectMode: string; agentAccountId: string | null; netToShopSatang: number; policySnapshot: unknown; departureId: string; channel: string };
type DepRow = { status: string; startsAt: Date; cancelKind: string | null };
const BOOKING_SQL_COLS = `"id", "status", "version", "collectMode", "agentAccountId", "netToShopSatang", "policySnapshot", "departureId", "channel"`;

/** สิทธิ์ trips.refund.approve ของผู้ใช้ (สมาชิกที่ยอมรับแล้ว · หน่วยของ ctx) */
async function canApprove(c: Ctx): Promise<boolean> {
  if (c.actor.kind !== "STAFF") return false;
  const mem = await tenantDb({ tenantId: c.tenantId }).membership.findFirst({ where: { tenantId: c.tenantId, userId: c.actor.userId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return false;
  const m: MembershipCtx = { role: mem.role, unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(mem.permissions) ? mem.permissions : {} };
  return evaluate(m, { module: "trips", action: "trips.refund.approve", unitId: c.unitId });
}
const snapOpt = (s: unknown, key: string): unknown => { try { return snapshotValue(s, "agency", key); } catch { return undefined; } };
/** การจองที่ทางนี้รับ: เอเจนซี่เก็บเงิน (collectMode AGENT + บัญชี) · CONFIRMED */
const isOurs = (b: BookingRow | undefined): b is BookingRow & { agentAccountId: string } => !!b && b.collectMode === "AGENT" && b.agentAccountId !== null && b.status === "CONFIRMED";
async function readBooking(db: Tx, g: Gate, id: string, lock: boolean): Promise<BookingRow | undefined> {
  return lock
    ? (await db.$queryRawUnsafe<BookingRow[]>(`SELECT ${BOOKING_SQL_COLS} FROM "TripBooking" WHERE "id" = $1 AND "tenantId" = $2 AND "unitId" = $3 FOR UPDATE`, id, g.tenantId, g.unitId))[0]
    : (await db.$queryRawUnsafe<BookingRow[]>(`SELECT ${BOOKING_SQL_COLS} FROM "TripBooking" WHERE "id" = $1 AND "tenantId" = $2 AND "unitId" = $3`, id, g.tenantId, g.unitId))[0];
}
const readDep = async (db: Tx, g: Gate, id: string): Promise<DepRow | undefined> =>
  (await db.$queryRaw<DepRow[]>`SELECT "status", "startsAt", "cancelKind" FROM "TripDeparture" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
/** หลักฐานเงินเก็บแทนจ่ายออกแล้ว (ของการจอง หรือของรอบ) — แบบเดียวกับ refund.ts */
const passThroughPaidOut = async (db: Tx, g: Gate, b: BookingRow): Promise<boolean> =>
  (await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripPassThroughEvidence" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
      AND ("bookingId" = ${b.id} OR ("bookingId" IS NULL AND "departureId" = ${b.departureId})) LIMIT 1`).length > 0;
/** บรรทัด SEAT ที่มาจากโควตา (ต่อแถวโควตา เรียง id) */
const allotLinesOf = async (db: Tx, g: Gate, bookingId: string) =>
  (await db.$queryRaw<{ allotmentId: string; qty: number }[]>`
    SELECT "allotmentId", sum("qty")::int AS "qty" FROM "TripBookingItem"
    WHERE "bookingId" = ${bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "kind" = 'SEAT' AND "active" AND "allotmentId" IS NOT NULL
    GROUP BY "allotmentId" ORDER BY "allotmentId"`).map((r) => ({ allotmentId: r.allotmentId, qty: Number(r.qty) }));

/** ด่านเหตุ/นโยบาย (QUOTE และ EXECUTE · ใต้ล็อกใน EXECUTE): A9 สัญญา · รอบที่ร้านยกเลิก · ออกเดินทางแล้ว */
function policyFail(b: BookingRow, d: DepRow, reasonKind: ReasonKind, now: Date): Failure | null {
  if (reasonKind !== "CUSTOMER") return null;
  if (snapOpt(b.policySnapshot, "agency.cancel.policySource") === "CONTRACT") return failText("FORBIDDEN", "CANCEL_POLICY_CONTRACT");
  if (d.cancelKind !== null) return failText("VALIDATION", "REASON_KIND_ON_CANCELLED_DEPARTURE");
  if (now.getTime() >= new Date(d.startsAt).getTime()) return failText("STATE_CONFLICT", "DEPARTURE_STARTED");
  return null;
}

type Plan = { quote: AgencyCancelQuote; entry: ReturnType<typeof cancellationOf>; seats: number; allot: { allotmentId: string; qty: number }[]; toQuota: boolean; whtPart: { all: boolean; num: number; den: number } }; // A1.6 F4: ส่วนของ WHT คิดจากคอลัมน์ใต้ล็อก
/** ยอด + ที่นั่ง (ไม่เขียน) · allots = แถวโควตาที่อ่าน (releasedAt) */
async function planOf(db: Tx, g: Gate, c: Ctx, b: BookingRow, d: DepRow, reasonKind: ReasonKind): Promise<Plan | Failure> {
  const s = b.policySnapshot as TripsBookingSnapshot;
  const cols = isRec(s) ? bookingColumnsFromSnapshot(s as unknown as SnapshotShape) : null;
  const cm = isRec(s) ? s.commission : null;
  if (!cols || !cm || !isRec(s.totals)) return sellFail("VALIDATION", { reason: "SNAPSHOT_INVALID" });
  const payable = s.totals.payableSatang;
  const q = refundQuoteFromSnapshot(s, {
    at: c.clock.iso, reasonKind, paidSatang: payable, deductionsSatang: 0, passThroughPaidOut: await passThroughPaidOut(db, g, b),
    statutoryFloorBpAt: (days: number) => { const pct = tourRefundFloorPctAt(days); return pct === null ? null : pct * 100; },
  });
  if (!q.ok) return sellFail("VALIDATION", { reason: q.reason === "SETTINGS_INVALID" ? "SETTINGS_INVALID" : "SNAPSHOT_INVALID" });
  const x = cancellationOf({
    bookingId: b.id, payableSatang: payable, passThroughSatang: cols.booking.passThroughSatang, commissionSatang: cm.commissionSatang, commissionVatSatang: cm.commissionVatSatang,
    whtSatang: cm.wht.whtSatang ?? 0, whtGrossUp: cm.wht.grossUp === true,
    refundNonPtSatang: q.value.refundNonPtSatang, refundPassThroughSatang: q.value.refundPassThroughSatang, clawbackOnCancel: snapOpt(s, "agency.comm.clawbackOnCancel") !== false,
  });
  const seats = seatsOfSnapshot(s as unknown as SnapshotShape);
  const allot = await allotLinesOf(db, g, b.id);
  const nAllot = allot.reduce((a, r) => a + r.qty, 0);
  if (nAllot > seats) return sellFail("STATE_CONFLICT", { reason: "INTEGRITY" });
  // MINOR 13: รอบที่ร้านยกเลิกแล้ว ⇒ ไม่คืนเข้าโควตาเสมอ · X25 ไม่ได้จด ⇒ ค่าเริ่ม (true)
  const toQuota = d.status !== "CANCELLED" && d.cancelKind === null && snapOpt(s, "agency.quota.returnCancelledToQuota") !== false;
  const rel = allot.length
    ? await db.$queryRaw<{ id: string; releasedAt: Date | null }[]>`SELECT "id", "releasedAt" FROM "AgentAllotment" WHERE "id" = ANY(${allot.map((a) => a.allotmentId)}::text[]) AND "tenantId" = ${g.tenantId}`
    : [];
  const back = toQuota ? allot.filter((a) => rel.find((r) => r.id === a.allotmentId)?.releasedAt === null).reduce((n, a) => n + a.qty, 0) : 0;
  return {
    quote: { refundBp: q.value.refundBp, cancellationSatang: x.amountSatang, keepSatang: b.netToShopSatang + x.amountSatang, commissionClawSatang: x.clawbackSatang, seatsBack: { allot: back, public: seats - back }, warnings: [...q.value.warnings] },
    entry: x, seats, allot, toQuota, whtPart: { all: snapOpt(s, "agency.comm.clawbackOnCancel") !== false, num: q.value.refundNonPtSatang, den: payable - cols.booking.passThroughSatang },
  };
}

/** ผลเดิมของคีย์ (audit trips.booking.agency_cancel · keyHash) · คำขอต่าง ⇒ IDEMPOTENCY_CONFLICT · ไม่มี ⇒ null */
async function replayOf(db: Tx, g: Gate, bookingId: string, keyHash: string | null, bodyHash: string): Promise<SellResult<AgencyCancelValue> | null> {
  if (!keyHash) return null;
  const a = (await db.$queryRaw<{ after: unknown }[]>`
    SELECT "after" FROM "AuditLog" WHERE "tenantId" = ${g.tenantId} AND "action" = ${AUDIT_ACTION} AND "targetId" = ${bookingId} AND "after"->>'keyHash' = ${keyHash} LIMIT 1`)[0]?.after;
  if (!isRec(a)) return null;
  if (a.bodyHash !== bodyHash) return sellFail("IDEMPOTENCY_CONFLICT");
  const sb = isRec(a.seatsBack) ? a.seatsBack : {};
  return { ok: true, value: {
    bookingId, refundBp: Number(a.refundBp), cancellationSatang: Number(a.cancellationSatang), keepSatang: Number(a.keepSatang), commissionClawSatang: Number(a.commissionClawSatang),
    seatsBack: { allot: Number(sb.allot ?? 0), public: Number(sb.public ?? 0) }, warnings: Array.isArray(a.warnings) ? a.warnings.map(String) : [], version: Number(a.version), replayed: true,
  } };
}

/**
 * cancelAgencyBooking (ctx STAFF · สิทธิ์ trips.refund.approve): QUOTE ⇒ ยอด/ที่นั่งไม่เขียน · EXECUTE ⇒ ยกเลิกทั้งใบ (ลำดับหัวไฟล์) · คีย์เดิม ⇒ replayed
 * ปฏิเสธ: รูป ⇒ VALIDATION · ไม่มีสิทธิ์ ⇒ FORBIDDEN · ไม่ใช่ของทางนี้ ⇒ NOT_FOUND · รุ่นผิด ⇒ STATE_CONFLICT · A9 ⇒ FORBIDDEN CANCEL_POLICY_CONTRACT ·
 * รอบที่ร้านยกเลิก + CUSTOMER ⇒ VALIDATION REASON_KIND_ON_CANCELLED_DEPARTURE · ออกเดินทางแล้ว + CUSTOMER ⇒ STATE_CONFLICT DEPARTURE_STARTED
 */
export async function cancelAgencyBooking(ctx: unknown, input: unknown): Promise<SellResult<AgencyCancelQuote | AgencyCancelValue>> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const c = pc.c;
  const p = INPUT.safeParse(input);
  if (!p.success) return sellFail("VALIDATION", { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 5) });
  const v = p.data;
  // r2 m-1 m-3: EXECUTE ต้องมีคีย์กันซ้ำ + ยอดที่ QUOTE แสดง
  if (v.mode === "EXECUTE" && v.idempotencyKey === undefined) return sellFail("VALIDATION", { field: "idempotencyKey", fields: ["idempotencyKey"] });
  if (v.mode === "EXECUTE" && v.expectedCancellationSatang === undefined) return sellFail("VALIDATION", { field: "expectedCancellationSatang", fields: ["expectedCancellationSatang"] });
  if (!(await canApprove(c))) return sellFail("FORBIDDEN");
  const g = await gateOf(c);
  if (!g) return NF();
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const keyHash = v.idempotencyKey ? holdRequestHash({ op: "trips.agency.cancel.v1", key: v.idempotencyKey }) : null;
  const bodyHash = holdRequestHash({ op: "trips.agency.cancel.v1", bookingId: v.bookingId, reasonKind: v.reasonKind, reason: v.reason });
  const b = await readBooking(db, g, v.bookingId, false);
  if (!isOurs(b)) {
    const rp = v.mode === "EXECUTE" && b && b.collectMode === "AGENT" && b.agentAccountId !== null ? await replayOf(db, g, b.id, keyHash, bodyHash) : null;
    return rp ?? goneOrNF(b);
  }
  if (v.mode === "EXECUTE") {
    const rp = await replayOf(db, g, b.id, keyHash, bodyHash);
    if (rp) return rp;
    if (v.expectedVersion !== undefined && v.expectedVersion !== b.version) return sellFail("STATE_CONFLICT");
  }
  const d = await readDep(db, g, b.departureId);
  if (!d) return NF();
  const pf = policyFail(b, d, v.reasonKind, c.clock.now);
  if (pf) return pf;
  if (v.mode === "QUOTE") {
    const plan = await planOf(db, g, c, b, d, v.reasonKind);
    return "ok" in plan ? plan : { ok: true, value: plan.quote };
  }
  // r2 m-2: ค่าตั้งความจุก่อนเปิด tx (แบบ refund.ts executeTripRefund) ⇒ ที่คืนสาธารณะเสนอรายการรอใน tx เดียวกัน
  const pol = await loadCapacityPolicies({ tenantId: g.tenantId, unitId: g.unitId, channel: c.channel, actor: c.actor, now: c.clock.now }, { departureIds: [b.departureId] });
  const policies = pol.ok ? pol.value : undefined;
  const r = await runTxC(g, c, (tx) => executeTx(tx, g, c, v, keyHash, bodyHash, policies)); // runTxC: ข้อเสนอรายการรอที่ล้ม ⇒ รายงานหลัง commit (แบบ T0.6)
  if (r.ok) return r.value;
  const reason = typeof r.details?.reason === "string" ? r.details.reason : "";
  return reason in AGENCY_CANCEL_TEXT ? { ...r, messageTh: AGENCY_CANCEL_TEXT[reason as keyof typeof AGENCY_CANCEL_TEXT].th } : r;
}

async function executeTx(t: Tx, g: Gate, c: Ctx, v: In, keyHash: string | null, bodyHash: string, policies: CapacityPolicies | undefined): Promise<SellResult<AgencyCancelValue>> {
  await lockMoneyKey(t, "refund", v.bookingId); // 0
  const b0 = await readBooking(t, g, v.bookingId, false);
  if (!isOurs(b0)) {
    const rp = b0 ? await replayOf(t, g, b0.id, keyHash, bodyHash) : null;
    return rp ?? goneOrNF(b0);
  }
  const sc: SellCtx = { tenantId: g.tenantId, unitId: g.unitId, channel: c.channel, actor: c.actor, now: c.clock.now };
  const lk = await lockDeparturesInTx(t, sc, { departureIds: [b0.departureId] }); // 1a
  if (!lk.ok) throw new BookingAbort(lk.code, lk.details);
  const allot0 = await allotLinesOf(t, g, b0.id);
  if (allot0.length) {
    await t.$queryRaw`SELECT "id" FROM "AgentAllotment" WHERE "id" = ANY(${allot0.map((a) => a.allotmentId)}::text[]) AND "tenantId" = ${g.tenantId} AND "slotId" = ${b0.departureId} ORDER BY "id" FOR UPDATE`; // 1b
  }
  const b = await readBooking(t, g, b0.id, true); // 2b
  if (!isOurs(b) || b.departureId !== b0.departureId) return goneOrNF(b);
  if (v.expectedVersion !== undefined && v.expectedVersion !== b.version) return sellFail("STATE_CONFLICT");
  const d = await readDep(t, g, b.departureId);
  if (!d) return NF();
  const pf = policyFail(b, d, v.reasonKind, c.clock.now);
  if (pf) throw Object.assign(new BookingAbort(pf.code, pf.details), { messageTh: pf.messageTh });
  const plan = await planOf(t, g, c, b, d, v.reasonKind);
  if ("ok" in plan) throw new BookingAbort(plan.code, plan.details);
  // r2 m-1: ยอดใต้ล็อกต้องเท่ายอดที่ QUOTE แสดง (เช่น ข้ามขั้นตารางคืนเงินตอนเที่ยงคืน) · ต่าง ⇒ PRICE_CHANGED พร้อมใบเสนอใหม่ · ยังไม่เขียนอะไร
  if (plan.quote.cancellationSatang !== v.expectedCancellationSatang) {
    throw Object.assign(new BookingAbort("PRICE_CHANGED", { reason: "CANCELLATION_CHANGED", quote: plan.quote }), { messageTh: AGENCY_CANCEL_TEXT.CANCELLATION_CHANGED.th });
  }
  const agent = b.agentAccountId;
  // ที่นั่ง: โควตา (5b/5c · ล็อกเดิม) → สาธารณะ
  for (const a of plan.allot) {
    const rr = await returnAllotSeatsInTx(t, sc, { departureId: b.departureId, allotmentId: a.allotmentId, qty: a.qty, returnToQuota: plan.toQuota });
    if (!rr.ok) throw new BookingAbort(rr.code, rr.details);
  }
  const nPublic = plan.seats - plan.allot.reduce((n, a) => n + a.qty, 0);
  if (nPublic > 0) {
    const rr = await returnSoldInTx(t, sc, { departureId: b.departureId, qty: nPublic, bookingId: b.id }, policies); // r2 m-2: เสนอรายการรอ (returnCoreTx → offerNextInTx · ทางเดียวกับ refund.ts) · ที่คืนเข้าโควตาไม่เสนอ
    if (!rr.ok) throw new BookingAbort(rr.code, rr.details);
    if (rr.value.offerFailures?.length) c.offerFailures.push(...rr.value.offerFailures);
  }
  const version = await casStatus(t, g, b.id, "CONFIRMED", "CANCELLED", b.version, c.clock.iso, v.reason); // 2b (ภายใน · ไม่ผ่าน transitionBookingInTx)
  await releasePromoInTx(t, sc, { bookingId: b.id });
  // 2e คอมฯ (A23 จาก snapshot)
  const cm = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentCommission" SET "status" = ${plan.entry.commissionStatus}, "clawbackSatang" = ${plan.entry.clawbackSatang}, "clawbackWhtSatang" = CASE WHEN ${plan.whtPart.all} THEN GREATEST(COALESCE("whtSatang", 0), 0) WHEN ${plan.whtPart.den}::bigint > 0
      THEN LEAST(GREATEST(COALESCE("whtSatang", 0), 0), (GREATEST(COALESCE("whtSatang", 0), 0)::bigint * GREATEST(${plan.whtPart.num}::bigint, 0) * 2 + ${plan.whtPart.den}::bigint) / (2 * ${plan.whtPart.den}::bigint))::int ELSE 0 END, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "bookingKind" = 'TRIP' AND "bookingId" = ${b.id} AND "agentAccountId" = ${agent} AND "status" = 'PENDING' RETURNING "id"`;
  if (cm.length !== 1) abortText("STATE_CONFLICT", "COMMISSION_STATE");
  // 2f สมุด (แถว CANCELLATION เดียว · ยอด 0 ⇒ ไม่มีแถว)
  if (plan.entry.entry) {
    const ref = (await t.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "AgentLedgerEntry" WHERE "tenantId" = ${g.tenantId} AND "agentAccountId" = ${agent} AND "bookingId" = ${b.id}
      ORDER BY ("kind" = 'CHARGE') DESC, "seq" ASC LIMIT 1`)[0];
    if (!ref) throw new BookingAbort("STATE_CONFLICT", { reason: "INTEGRITY" });
    const sys: Ctx = { tenantId: g.tenantId, unitId: g.unitId, channel: c.channel, actor: { kind: "SYSTEM", job: SYS_JOB }, clock: c.clock, offerFailures: [] };
    await postBookingLedgerInTx(t, sys, agent, [{ ...plan.entry.entry, unitId: g.unitId, refEntryId: ref.id }]);
  }
  // แถวผลของรอบที่ร้านยกเลิก: AGENCY_MONEY_HELD → AGENCY_SETTLED (OQ117)
  await t.$queryRaw`
    UPDATE "TripDepartureCancelOutcome" SET "choice" = 'AGENCY_SETTLED', "by" = 'STAFF', "at" = ${c.clock.iso}::timestamp, "updatedAt" = ${c.clock.iso}::timestamp
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "bookingId" = ${b.id} AND "departureId" = ${b.departureId} AND "choice" = 'AGENCY_MONEY_HELD' RETURNING "id"`;
  // 2h
  const payable = isRec(b.policySnapshot) && isRec(b.policySnapshot.totals) ? Number(b.policySnapshot.totals.payableSatang) || 0 : 0;
  await emitMoney(t, g, [{ type: "trips.booking.cancelled", key: b.id, payload: bookingEventPayload(g, b, "CANCELLED", payable) }]);
  const q = plan.quote;
  await t.auditLog.create({ data: { tenantId: g.tenantId, unitId: g.unitId, actorType: c.actor.kind === "STAFF" ? "USER" : "SYSTEM", actorId: c.actor.kind === "STAFF" ? c.actor.userId : SYS_JOB, action: AUDIT_ACTION,
    targetType: "TripBooking", targetId: b.id,
    after: { bookingId: b.id, reasonKind: v.reasonKind, cancellationSatang: q.cancellationSatang, seats: plan.seats, refundBp: q.refundBp, keepSatang: q.keepSatang, commissionClawSatang: q.commissionClawSatang,
      seatsBack: q.seatsBack, warnings: q.warnings, version, agentAccountId: agent, departureId: b.departureId, keyHash, bodyHash },
    before: { status: b.status, version: b.version } } });
  return { ok: true, value: { ...q, bookingId: b.id, version, replayed: false } };
}
