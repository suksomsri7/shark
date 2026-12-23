// ─────────────────────────────────────────────────────────────
// trips/cancel-departure.ts — ร้านยกเลิกรอบที่มีคนจอง (RUN TRIPS T1.6a1 · ใบสั่ง ledger/trips-briefs/T1.6.md §5 · มติ N1–N14 C10–C14)
//   cancelDepartureWithBookings — ยกเลิกในธุรกรรมเดียว: ปล่อยถือที่/คำขอจอง/รายการรอ · ถอนคำขอคืนเงินเปิดทุกใบ · แถวผล PENDING ทุกการจองที่ยืนยันแล้ว (C11)
//   resolveCancelledBooking — ร้านบันทึกทางออกต่อการจอง: REFUND (คืน 100 % จากใบรับจริง · อนุมัติให้เอง) · NO_MONEY (settleNoMoneyInTx) · MOVE = a2
//   withdrawForPaymentInTx — เงินเข้าหลังร้านยกเลิก (N13): ถอนคำขอเปิดแล้วยื่นใหม่ในธุรกรรมของ recordTripPayment
// 🔴 สิทธิ์ตรวจในบริการจาก membership เอง (N3) · ไม่รับสิทธิ์ผ่าน opts · หน่วย/ร้านอื่น ⇒ NOT_FOUND
// 🔴 ลำดับล็อก (CC :495): advisory ของรอบ → 1a รอบ FOR UPDATE → ถือที่ → การจองเรียง id FOR UPDATE → คำขอ → แถวผล
// 🔴 ทางเงินที่เดียว: คำขอคืนเงินผ่าน fileRefundRequestInTx / withdrawRefundInTx ของ refund.ts · ไม่มีแถวเงินในไฟล์นี้ · นาฬิกา = now ที่ฉีด (ไม่ใช้นาฬิกาฐาน)
// 🔴 payload/audit ไม่มีข้อมูลบุคคล · ไม่มี decideBy ในอีเวนต์ต่อการจอง (N1 · จนกว่า T1.6b)
// ─────────────────────────────────────────────────────────────
import { agentHoldsCustomerMoney, agentHoldsCustomerMoneySql, isAgencyBooking } from "./agency-collect-core"; // TRIPS A1.5a3b r2 m-4 ◂
import { createHash } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings } from "@/lib/core/settings";
import { transitionBookingInTx, runTripsTx } from "./booking";
import { seatsOfSnapshot, type SnapshotShape } from "./booking-core";
import { CANCEL_KINDS, cancelOptionsOf, decideByOf } from "./cancel-departure-core";
import { parseCtx, releaseHoldForBookingInTx, releaseHoldInTx, returnSoldInTx, type Ctx, type Gate as CGate, type Tx } from "./capacity";
import { normalizeTimezone } from "./departures-core";
import { auditMoney, bookingEventPayload, emitMoney, receivedAfterCancelOf, lockMoneyBookingInTx, moneyNsKey, moneyRowId, moneySellCtx, openRefundOf, readMoneyBooking, type MoneyBooking, type MoneyEvt } from "./money";
import { releasePromoInTx } from "./promo";
import { fileRefundRequestInTx, withdrawRefundInTx } from "./refund";
import { closeSupplierRequestsInTx, hasSupplierRequest } from "./supplier-sale"; // TRIPS S1.2a2b ◂
import { lateReceiptOf } from "./money"; // TRIPS W1.4b ▸ R4-2 ◂
import { auditTx, lockDeparture, releaseUsesTx, type Gate, type TripCtx, type TripOpts } from "./resources";
// ── T1.6a2 ▸ ย้ายรอบ (ใบสั่ง §4.2 §5.2 · มติ A1–A10 C1–C7) ◂
import { moveCancelledBookingInTx } from "./booking";
import { CONSENT_CHANNELS, consentNoteHasPii, evidenceRefHasPii, instantOf, moveTargetProblemOf, type MoveSource, type MoveTargetFacts } from "./cancel-departure-core";
import { DEP_COLS, blockOf, type CapacityPolicies, type DepRow } from "./capacity";
import { loadCapacityPolicies } from "./capacity-service";
import { payableOfSnapshot } from "./money";
import { quoteTrips } from "./pricing";
import { rebaseSnapshotTravel, snapshotValue } from "./snapshot";
// ── T1.6b1 ▸ งานเลยเส้นตาย · ถอนเพื่อย้าย · การ์ด/ลิ้นชัก (ใบ T1.6b §1 §4 §6 [b1]) ◂
import { Prisma } from "@prisma/client";
import { DEFAULT_COOLDOWN_MS, DEFAULT_GEN_CAP, DEFAULT_JOB, defaultRefundKeyOf, depCancelReconOf, reconBucketOf, type DepCancelRecon } from "./cancel-departure-core";

// ── T1.6a1 cancel-departure ──
const INT4 = 2_147_483_647;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ID = z.string().trim().min(1).max(128);
const IDEM_KEY = z.string().regex(/^[A-Za-z0-9_-]{8,90}$/);
const VERSION = z.number().int().min(0).max(INT4);
const REASON = z.string().trim().min(3).max(500);
const K_T22 = "trips.cancel.shopCancelOptions";
const P_STATUS = "trips.departure.status";
const P_APPROVE = "trips.refund.approve";
const P_REQUEST = "trips.refund.request";
const P_CANCEL = "trips.booking.cancel";
const P_EDIT = "trips.booking.edit";
const SOLD: ReadonlySet<string> = new Set(["CONFIRMED", "PART_PAID", "PAID"]);
const UNPAID: ReadonlySet<string> = new Set(["HOLD", "PENDING"]);
/** ข้อความในคำขอคืนเงินของทางนี้เมื่อร้านไม่ได้พิมพ์ (แสดงผล · ไม่ใช่ค่าธุรกิจ) */
const DEFAULT_REFUND_REASON = "ร้านยกเลิกรอบ — คืนเงินเต็มจำนวน";
const REFILE_REASON = "รับเงินเพิ่มหลังร้านยกเลิกรอบ — ยื่นคำขอใหม่ด้วยยอดใหม่";

export type CancelFail = { ok: false; code: string; message: string; details?: Record<string, unknown> };
const MESSAGES: Record<string, string> = {
  NOT_FOUND: "ไม่พบรายการ",
  FORBIDDEN: "ไม่มีสิทธิ์ทำรายการนี้",
  VALIDATION: "ข้อมูลไม่ถูกต้อง",
  STATE_CONFLICT: "ข้อมูลเปลี่ยนไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง",
  IDEMPOTENCY_CONFLICT: "คำขอนี้ถูกใช้กับข้อมูลอื่นไปแล้ว",
  FORBIDDEN_TRANSITION: "รอบนี้ยกเลิกแล้ว",
  BUSY: "ระบบกำลังทำรายการเดียวกันอยู่ ลองใหม่อีกครั้ง",
};
const REASON_TH: Record<string, string> = {
  BOOKINGS_CHANGED: "จำนวนการจองไม่ตรงกับที่พิมพ์ยืนยัน — มีการจองเปลี่ยนระหว่างนี้ โหลดหน้าใหม่แล้วยืนยันอีกครั้ง",
  DEPARTURE_STARTED: "รอบนี้ออกเดินทางแล้ว ยกเลิกทางนี้ไม่ได้",
  NO_MONEY_USE_CLOSE: "การจองนี้ไม่มีเงินรับไว้ — ใช้ปุ่มปิดการจอง",
  HAS_MONEY_USE_REFUND: "การจองนี้มีเงินรับไว้ — ใช้ปุ่มคืนเงินเต็ม",
  MOVE_NOT_AVAILABLE_YET: "การย้ายรอบยังไม่เปิดใช้",
  CHOICE_ALREADY_MADE: "การจองนี้บันทึกทางออกไปแล้ว",
  AGENCY_NOT_ENABLED: "การจองของเอเจนซี่ที่มีเงินในระบบยังจัดการทางนี้ไม่ได้",
  NOT_CANCELLED_BY_SHOP: "การจองนี้ไม่ได้อยู่ในรอบที่ร้านยกเลิก",
  REASON_REQUIRED: "การจองของเอเจนซี่ต้องระบุเหตุผล",
  SETTINGS_INVALID: "ค่าตั้งตัวเลือกเมื่อร้านยกเลิกรอบไม่ถูกต้อง",
  MOVE_NOT_OFFERED: "รอบนี้ไม่ได้เสนอการย้ายวัน — ใช้คืนเงินเต็ม",
  MOVE_TARGET_INVALID: "ย้ายไปรอบนี้ไม่ได้ — เลือกรอบของสินค้าและตัวเลือกเดียวกันที่ยังเปิดขายและอยู่ในช่วงที่ย้ายได้",
  SOLD_OUT: "รอบปลายทางที่นั่งไม่พอ",
  CONSENT_NOTE_PII: "บันทึกความยินยอมหรือเลขอ้างอิงมีรูปแบบเบอร์โทรหรืออีเมล — ลบออกแล้วลองใหม่",
  BALANCE_DUE_AT_INVALID: "วันครบกำหนดจ่ายต้องห่างจากตอนนี้อย่างน้อย 24 ชั่วโมง (หรือช่วงผ่อนผันถ้ายาวกว่า) และไม่หลังเวลาออกเดินทาง",
  REFUND_IN_PROGRESS: "การจองนี้มีคำขอคืนเงินค้างอยู่ — ถอนคำขอก่อนจึงย้ายได้",
  SUPPLIER_CHANGE_NOT_READY: "การจองนี้เป็นสินค้าของผู้ให้บริการ ยังย้ายไปรอบอื่นไม่ได้ — ใช้คืนเงินเต็มแทน", // TRIPS S1.2a2b ◂
  CONSENT_AT_INVALID: "เวลาที่ลูกค้ายินยอมต้องอยู่หลังเวลาที่ร้านยกเลิกรอบ และไม่เลยเวลาปัจจุบัน",
};
const fail = (code: string, reason?: string, extra?: Record<string, unknown>): CancelFail => ({
  ok: false,
  code,
  message: (reason && REASON_TH[reason]) || MESSAGES[code] || MESSAGES.VALIDATION,
  ...(reason || extra ? { details: { ...(reason ? { reason } : {}), ...(extra ?? {}) } } : {}),
});
/** ผลพลาดในธุรกรรม — โยนเพื่อ rollback ทั้งก้อน แล้วแปลงกลับนอก tx */
class CancelAbort extends Error {
  constructor(readonly fail: CancelFail) {
    super(fail.code);
  }
}
const abort = (code: string, reason?: string, extra?: Record<string, unknown>): never => {
  throw new CancelAbort(fail(code, reason, extra));
};
/** ธุรกรรม (runTripsTx ของ T0.6: ลองใหม่เมื่อ deadlock · BookingAbort ⇒ ผลพลาด) + CancelAbort ⇒ ผลพลาด */
async function txOf<T>(g: CGate, fn: (tx: Tx) => Promise<T>): Promise<{ ok: true; value: T } | CancelFail> {
  try {
    const r = await runTripsTx(g, fn);
    return r.ok ? { ok: true, value: r.value } : { ok: false, code: r.code, message: r.messageTh, ...(r.details ? { details: r.details } : {}) };
  } catch (e) {
    if (e instanceof CancelAbort) return e.fail;
    throw e;
  }
}
/** ชั้น 0: advisory ของรอบ `trips.depcancel:<departureId>` (ผู้ยกเลิกพร้อมกันเข้าทีละคน) */
async function advisoryLockTx(tx: Tx, departureId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips.depcancel'), hashtext(${departureId}))`;
}

/** ด่านสิทธิ์ของทางนี้ (N3): membership สด → หน่วยของร้าน + canAccessUnit (ไม่ได้ ⇒ NOT_FOUND) → TRIPS → ทุกคีย์ต้องผ่าน (ไม่ผ่าน ⇒ FORBIDDEN) */
export async function gateAll(ctx: TripCtx, unitId: unknown, actions: readonly string[]): Promise<Gate | CancelFail> { // TRIPS W1.4b ▸ ส่งออก (late-payment.ts) ◂
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || !ctx.tenantId || typeof ctx.actorUserId !== "string" || !ctx.actorUserId) return fail("NOT_FOUND");
  if (typeof unitId !== "string" || !unitId) return fail("VALIDATION", undefined, { fields: ["unitId"] });
  const db = tenantDb({ tenantId: ctx.tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return fail("NOT_FOUND");
  const m: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await db.businessUnit.findFirst({ where: { id: unitId }, select: { id: true, type: true, settings: true } });
  if (!unit || !canAccessUnit(m, unit.id) || unit.type !== "TRIPS") return fail("NOT_FOUND");
  if (!actions.every((action) => evaluate(m, { module: "trips", action, unitId: unit.id }))) return fail("FORBIDDEN");
  return { tenantId: ctx.tenantId, unitId: unit.id, tz: normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null), actorId: ctx.actorUserId, actorType: "USER" };
}
const isGateFail = (x: Gate | CancelFail): x is CancelFail => "ok" in x && x.ok === false;
const nowOf = (opts?: TripOpts): Date | null => {
  const n = opts?.now ?? new Date();
  return n instanceof Date && Number.isFinite(n.getTime()) ? n : null;
};
const staffCtx = (g: Gate, userId: string, now: Date) => ({ tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId }, now });
const ctxOf = (g: Gate, userId: string, now: Date): Ctx => {
  const pc = parseCtx(staffCtx(g, userId, now));
  if (!pc.ok) throw new Error("trips.cancel-departure: ctx ไม่ถูกต้อง");
  return pc.c;
};
const isAgency = isAgencyBooking; // TRIPS A1.5a3b r2 m-4 ▸ ด่าน a3 = "เป็นการจองเอเจนซี่" (agency-collect-core) ◂
/** audit ที่จดคีย์กันซ้ำ (after.idemKeyHash) ของเป้าหมายนี้ */
async function idemAuditOf(db: Tx, tenantId: string, action: string, targetId: string, keyHash: string): Promise<Record<string, unknown> | null> {
  const rows = await db.$queryRaw<{ after: unknown }[]>`
    SELECT "after" FROM "AuditLog" WHERE "tenantId" = ${tenantId} AND "action" = ${action} AND "targetId" = ${targetId} AND "after"->>'idemKeyHash' = ${keyHash} LIMIT 1`;
  const a = rows[0]?.after;
  return isRec(a) ? a : null;
}

// ═══════════════════════ §5.1 ยกเลิกรอบที่มีคน ═══════════════════════
const cancelInput = z.strictObject({
  unitId: ID,
  departureId: ID,
  expectedVersion: VERSION,
  kind: z.enum(CANCEL_KINDS),
  reason: REASON,
  confirmBookings: VERSION,
  idempotencyKey: IDEM_KEY,
});
export type CancelDepartureValue = { departureId: string; status: "CANCELLED"; kind: string; decideBy: string; outcomes: number; heldSatang: number; replayed: boolean };
type BookingLockRow = { id: string; status: string; version: number; paidSatang: number; refundedSatang: number; collectMode: string; agentAccountId: string | null; channel: string; payable: number; netToShopSatang: number; supplier: boolean };
type OpenReqRow = { id: string; status: string; bookingId: string };

/**
 * ยกเลิกรอบที่มีการจอง (ใบสั่ง §5.1): สิทธิ์ departure.status ∧ refund.approve · confirmBookings = จำนวนการจองที่ยืนยันแล้ว ·
 * กันซ้ำ: คีย์เดิมเนื้อหาเดิม ⇒ ผลเดิม (replayed) · เนื้อหาต่าง ⇒ IDEMPOTENCY_CONFLICT · รอบยกเลิกแล้ว ⇒ FORBIDDEN_TRANSITION
 */
export async function cancelDepartureWithBookings(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: CancelDepartureValue } | CancelFail> {
  const g = await gateAll(ctx, isRec(input) ? input.unitId : undefined, [P_STATUS, P_APPROVE]);
  if (isGateFail(g)) return g;
  const p = cancelInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 8) });
  const v = p.data;
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: g.tz };
  const c = ctxOf(g, ctx.actorUserId, now);
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const keyHash = sha256hex(`depcancel:${g.unitId}:${v.departureId}:${v.idempotencyKey}`);
  const bodyHash = sha256hex(JSON.stringify(["trips.depcancel.v1", v.departureId, v.expectedVersion, v.kind, v.reason, v.confirmBookings]));
  const replay = (a: Record<string, unknown>): { ok: true; value: CancelDepartureValue } | CancelFail =>
    a.bodyHash === bodyHash
      ? { ok: true, value: { departureId: v.departureId, status: "CANCELLED", kind: String(a.kind), decideBy: String(a.decideBy), outcomes: Number(a.bookings), heldSatang: Number(a.heldSatang), replayed: true } }
      : fail("IDEMPOTENCY_CONFLICT");
  const prior = await idemAuditOf(db, g.tenantId, "trips.departure.cancel", v.departureId, keyHash);
  if (prior) return replay(prior);
  // นอก tx: สินค้าของรอบ → T22 ปัจจุบัน (ตัวเลือก ณ ตอนยกเลิก · REFUND_100 ใส่เสมอ · N9) → เส้นตาย (N7)
  const dep0 = (await db.$queryRaw<{ productId: string }[]>`SELECT "productId" FROM "TripDeparture" WHERE "id" = ${v.departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!dep0) return fail("NOT_FOUND");
  const t22 = (await resolveSettings({ tenantId: g.tenantId }, [K_T22], { unitId: g.unitId, productId: dep0.productId }, now))[K_T22]?.value;
  const days = isRec(t22) ? t22.autoRefundAfterDays : undefined;
  if (!isRec(t22) || typeof days !== "number" || !Number.isSafeInteger(days) || days < 0) return fail("VALIDATION", "SETTINGS_INVALID");
  const shopOptions = cancelOptionsOf(t22 as { options?: unknown[] });
  const decideBy = decideByOf(now, days, g.tz);
  const iso = now.toISOString();
  const r = await txOf(cg, async (tx): Promise<{ replay: Record<string, unknown> } | { value: CancelDepartureValue }> => {
    await advisoryLockTx(tx, v.departureId); // ชั้น 0
    const again = await idemAuditOf(tx, g.tenantId, "trips.departure.cancel", v.departureId, keyHash);
    if (again) return { replay: again };
    // 1a รอบ
    const dep = await lockDeparture(tx, g, v.departureId);
    if (!dep) return abort("NOT_FOUND");
    if (dep.status === "CANCELLED") return abort("FORBIDDEN_TRANSITION");
    if (dep.version !== v.expectedVersion) return abort("STATE_CONFLICT");
    if (now.getTime() >= new Date(dep.startsAt).getTime()) return abort("STATE_CONFLICT", "DEPARTURE_STARTED");
    // รายการรอที่ยังรอ ⇒ ปิดก่อนปล่อยถือที่ (ไม่ให้การปล่อยเสนอที่ว่างให้รายการรอของรอบที่กำลังยกเลิก)
    await tx.$queryRaw`
      UPDATE "TripWaitlist" SET "status" = 'CANCELLED', "updatedAt" = ${iso}::timestamp
      WHERE "departureId" = ${dep.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'WAITING' RETURNING "id"`;
    // ถือที่ ACTIVE ทั้งรอบ (CAS ปล่อย · ข้อเสนอรายการรอปิดตามไปด้วย) — การจอง HOLD/PENDING ยกเลิกด้านล่าง
    const sc = staffCtx(g, ctx.actorUserId, now);
    const holds = await tx.$queryRaw<{ id: string; bookingId: string | null }[]>`
      SELECT "id", "bookingId" FROM "TripHold" WHERE "departureId" = ${dep.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' ORDER BY "id"`;
    for (const h of holds) {
      const rel = h.bookingId
        ? await releaseHoldForBookingInTx(tx, sc, { holdId: h.id, reason: "DEPARTURE_CANCELLED" }, undefined, h.bookingId)
        : await releaseHoldInTx(tx, sc, { holdId: h.id, reason: "DEPARTURE_CANCELLED" });
      if (!rel.ok) abort(rel.code, typeof rel.details?.reason === "string" ? rel.details.reason : undefined);
    }
    // 2b การจองทั้งรอบ เรียง id
    const bookings = await tx.$queryRaw<BookingLockRow[]>`
      SELECT "id", "status", "version", "paidSatang", "refundedSatang", "collectMode", "agentAccountId", "channel", "netToShopSatang",
        COALESCE(("policySnapshot"->'totals'->>'payableSatang')::int, 0) AS "payable", ("policySnapshot"->'supplier') IS NOT NULL AS "supplier"
      FROM "TripBooking" WHERE "departureId" = ${dep.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
        AND "status" IN ('HOLD', 'PENDING', 'CONFIRMED', 'PART_PAID', 'PAID') ORDER BY "id" FOR UPDATE`;
    // TRIPS S1.2a2b ▸ รอบที่มีการจองของผู้ให้บริการ: ไม่เสนอย้ายวัน (ผู้ให้บริการไม่รู้วันใหม่ · ก้อนทุนเป็นของวันเดิม) — คอลัมน์/event/audit ใช้ชุดเดียวกัน ◂
    const supplierIds = bookings.filter((b) => b.supplier).map((b) => b.id);
    const options = supplierIds.length ? shopOptions.filter((o) => o !== "MOVE_DATE") : shopOptions;
    const sold = bookings.filter((b) => SOLD.has(b.status));
    if (sold.length !== v.confirmBookings) return abort("STATE_CONFLICT", "BOOKINGS_CHANGED", { bookings: sold.length });
    // 2b′ ถอนคำขอคืนเงินเปิดทุกใบ (N10 · ไม่ว่าเหตุ) — EXECUTING ไม่ค้างในฐาน · FAILED ไม่มีในทางนี้
    const open = sold.length
      ? await tx.$queryRaw<OpenReqRow[]>`
          SELECT "id", "status", "bookingId" FROM "TripRefundRequest" WHERE "bookingId" = ANY(${sold.map((b) => b.id)}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
            AND "status" IN ('QUOTED', 'APPROVED') ORDER BY "id" FOR UPDATE`
      : [];
    for (const q of open) await withdrawRefundInTx(tx, cg, q, `ร้านยกเลิกรอบ: ${v.reason}`);
    if (sold.some((b) => b.paidSatang - b.refundedSatang < 0)) return abort("STATE_CONFLICT", "INTEGRITY");
    // HOLD/PENDING ⇒ CANCELLED (ถือที่ปล่อยแล้วข้างบน) → คืนโค้ด
    const evts: MoneyEvt[] = [];
    for (const b of bookings.filter((x) => UNPAID.has(x.status))) {
      const tr = await transitionBookingInTx(tx, sc, { bookingId: b.id, from: b.status, to: "CANCELLED", expectedVersion: b.version, reason: v.reason });
      if (!tr.ok) abort(tr.code);
      await releasePromoInTx(tx, sc, { bookingId: b.id });
      evts.push({ type: "trips.booking.cancelled", key: b.id, payload: bookingEventPayload(g, { id: b.id, departureId: dep.id, channel: b.channel }, "CANCELLED", Number(b.payable)) });
    }
    await closeSupplierRequestsInTx(tx, g, supplierIds, "CANCELLED", now); // TRIPS S1.2a2b ▸ 2g ทุกใบของรอบ รวมที่ขายแล้วรอคืนเงิน (Q4: ผู้ให้บริการต้องรู้ทันทีว่ารอบไม่ไป) ◂
    // รายการรอของรอบ ⇒ ปิด
    await tx.$queryRaw`
      UPDATE "TripWaitlist" SET "status" = 'CANCELLED', "updatedAt" = ${iso}::timestamp
      WHERE "departureId" = ${dep.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('WAITING', 'OFFERED') RETURNING "id"`;
    await releaseUsesTx(tx, g, dep.id, now); // N14
    // แถวผล: ทุกการจองที่ยืนยันแล้ว (C11) · เอเจนซี่มีเงิน ⇒ AGENCY_MONEY_HELD (N11)
    let agencyHeld = 0;
    let noMoney = 0;
    let heldSatang = 0;
    for (const b of sold) {
      const money = b.paidSatang - b.refundedSatang;
      heldSatang += money;
      if (money === 0) noMoney++;
      const choice = isAgency(b) ? "AGENCY_MONEY_HELD" : "PENDING"; // TRIPS A1.5a3 ▸ B-1: การจองเอเจนซี่ที่ขายแล้ว ⇒ AGENCY_MONEY_HELD เสมอ (เงินอยู่ที่สมุดเอเจนซี่) ◂
      if (choice === "AGENCY_MONEY_HELD") agencyHeld++;
      await tx.$queryRaw`
        INSERT INTO "TripDepartureCancelOutcome" ("id", "tenantId", "unitId", "departureId", "bookingId", "choice", "by", "refundRequestId", "consent", "at", "createdAt", "updatedAt")
        VALUES (${moneyRowId("tdco_")}, ${g.tenantId}, ${g.unitId}, ${dep.id}, ${b.id}, ${choice}, 'STAFF', NULL, NULL, ${iso}::timestamp, ${iso}::timestamp, ${iso}::timestamp)
        RETURNING "id"`;
      evts.push({
        type: "trips.booking.cancel_choice_offered",
        key: `${b.id}:${dep.id}`,
        payload: { bookingId: b.id, departureId: dep.id, options, recipient: isAgency(b) ? "AGENT" : "CUSTOMER", agentAccountId: b.agentAccountId, paidSatang: money,
          ...(agentHoldsCustomerMoney(b) ? { agencyRemitSatang: Number(b.netToShopSatang) } : {}) }, // TRIPS A1.5a3b ▸ ยอดสมุดเอเจนซี่ (การจองตรง: ช่องเท่าเดิม) ◂
      });
    }
    // T1.6b §7 [b1] ▸ offered ต่อการจองมีเส้นตาย (ISO · ตัวเดียวกับ cancelDecideBy ของรอบ) ◂
    for (const e of evts) if (e.type === "trips.booking.cancel_choice_offered") e.payload.decideBy = decideBy.toISOString();
    // รอบ CANCELLED + cancelKind/cancelDecideBy/cancelOptions (CHECK รวมของ migration) · ตัวนับของการปล่อยถือที่ข้างบนขยับ version ภายใน tx นี้ —
    // ผู้อื่นไม่เคยเห็นค่าระหว่างทาง (ถือแถวรอบตลอด) ⇒ version สุดท้าย = ที่ผู้ยกเลิกเห็น + 1 (CAS ของจอทำงานตามเดิม)
    const upd = await tx.$queryRaw<{ version: number }[]>`
      UPDATE "TripDeparture" SET "status" = 'CANCELLED', "version" = ${dep.version + 1}, "cancelReason" = ${v.reason}, "cancelledAt" = ${iso}::timestamp, "updatedAt" = ${iso}::timestamp,
        "cancelKind" = ${v.kind}, "cancelDecideBy" = ${decideBy.toISOString()}::timestamp, "cancelOptions" = ${JSON.stringify(options)}::jsonb
      WHERE "id" = ${dep.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" <> 'CANCELLED'
      RETURNING "version"`;
    if (upd.length !== 1) return abort("STATE_CONFLICT");
    evts.unshift({
      type: "trips.departure.cancelled",
      key: dep.id,
      payload: { id: dep.id, productId: dep.productId, status: "CANCELLED", sold: dep.sold, minPax: dep.minPax, kind: v.kind, decideBy: decideBy.toISOString(), affected: sold.length, noMoney, agencyHeld },
    });
    await emitMoney(tx, cg, evts);
    const after = {
      status: "CANCELLED",
      kind: v.kind,
      reason: v.reason,
      decideBy: decideBy.toISOString(),
      options,
      bookings: sold.length,
      outcomes: { PENDING: sold.length - agencyHeld, AGENCY_MONEY_HELD: agencyHeld },
      noMoney,
      heldSatang,
      releasedBookings: bookings.length - sold.length,
      releasedHolds: holds.length,
      withdrawnRequests: open.length,
      idemKeyHash: keyHash,
      bodyHash,
    };
    await auditTx(tx, g, "trips.departure.cancel", "TripDeparture", dep.id, after, { status: dep.status, version: dep.version, sold: dep.sold, held: dep.held });
    return { value: { departureId: dep.id, status: "CANCELLED", kind: v.kind, decideBy: decideBy.toISOString(), outcomes: sold.length, heldSatang, replayed: false } };
  });
  if (!r.ok) return r;
  return "replay" in r.value ? replay(r.value.replay) : { ok: true, value: r.value.value };
}

// ═══════════════════════ §5.2 ทางออกต่อการจอง ═══════════════════════
const resolveInput = z.strictObject({
  unitId: ID,
  bookingId: ID,
  expectedVersion: z.number().int().min(-INT4).max(INT4), // รุ่นเก่า/ผิดใด ๆ ⇒ STATE_CONFLICT (ไม่ใช่ VALIDATION)
  choice: z.enum(["REFUND", "NO_MONEY", "MOVE"]),
  reason: REASON.optional(),
  targetDepartureId: ID.optional(), // a2
  consent: z.unknown().optional(), // a2
  balanceDueAt: z.string().trim().min(16).max(40).optional(), // T1.6a2 A2 · C5 (ISO หรือ datetime-local เวลาหน่วย · ไม่บังคับ)
  idempotencyKey: IDEM_KEY,
});
/** MOVE (T1.6a2 A3): departureId = รอบใหม่ · version = รุ่นใหม่ของการจอง · balanceDueAt = วันครบที่ใช้จริง · amountSatang = เงินที่ย้ายตามไป */
export type ResolveValue = { bookingId: string; choice: "REFUND" | "NO_MONEY" | "MOVE"; refundRequestId: string | null; amountSatang: number; replayed: boolean; departureId?: string; version?: number; balanceDueAt?: string };
type OutcomeRow = { id: string; departureId: string; choice: string };
const PERM_OF = { REFUND: P_REQUEST, NO_MONEY: P_CANCEL, MOVE: P_EDIT } as const;

async function lockOutcomeTx(tx: Tx, g: { tenantId: string; unitId: string }, departureId: string, bookingId: string): Promise<OutcomeRow | null> {
  const rows = await tx.$queryRaw<OutcomeRow[]>`
    SELECT "id", "departureId", "choice" FROM "TripDepartureCancelOutcome" WHERE "departureId" = ${departureId} AND "bookingId" = ${bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`;
  return rows[0] ?? null;
}
/** ลำดับของ cancel_choice_made ต่อการจอง (คีย์ …:<choice>:<seq>) */
async function choiceSeqOf(tx: Tx, g: { tenantId: string }, bookingId: string): Promise<number> {
  const rows = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "AuditLog" WHERE "tenantId" = ${g.tenantId} AND "action" = 'trips.booking.cancel_choice' AND "targetId" = ${bookingId}`;
  return Number(rows[0]?.n ?? 0) + 1;
}
const madeEvt = (bookingId: string, departureId: string, choice: string, seq: number, by: string, refundRequestId: string | null): MoneyEvt => ({
  type: "trips.booking.cancel_choice_made",
  key: `${bookingId}:${departureId}:${choice}:${seq}`,
  payload: { bookingId, departureId, choice, by, ...(refundRequestId ? { refundRequestId } : {}) },
});

/**
 * ทางไม่มีเงิน (N12 · ตัวช่วยเดียวของร้าน (a1) และงานเลยเส้นตาย (b)) — ผู้เรียกไม่ถือล็อกใดไว้:
 * 1a คืนที่นั่ง (returnSoldInTx · ลำดับเดียวกับบันทึกโอนคืน) → 2b การจอง (รุ่น/สถานะ/ไม่มีเงิน ใต้ล็อก) → แถวผล PENDING ใต้ล็อก → งวดเปิด ⇒ CANCELLED →
 * คืนโค้ด → การจอง ⇒ CANCELLED → แถวผล NO_MONEY → trips.booking.cancelled + cancel_choice_made → audit trips.booking.cancel_choice
 */
async function settleNoMoneyInTx(
  tx: Tx,
  c: Ctx,
  ag: Gate,
  b0: MoneyBooking,
  o: { by: "STAFF" | "SYSTEM_DEFAULT"; reason: string; expectedVersion: number; keyHash: string; bodyHash: string },
): Promise<ResolveValue> {
  const g = { tenantId: ag.tenantId, unitId: ag.unitId };
  const sc = moneySellCtx(c);
  const seats = seatsOfSnapshot(b0.policySnapshot as SnapshotShape);
  if (seats > 0) {
    const rr = await returnSoldInTx(tx, sc, { departureId: b0.departureId, qty: seats, bookingId: b0.id }); // L1.4a1a ▸ B-3 ◂
    if (!rr.ok) abort(rr.code);
  }
  const b = await lockMoneyBookingInTx(tx, g, b0.id);
  if (!b) return abort("NOT_FOUND");
  if (isAgency(b)) return abort("FORBIDDEN", "AGENCY_NOT_ENABLED"); // TRIPS A1.5a3 ▸ B-1 เข็มขัด: แถวผลเก่า PENDING ของการจองเอเจนซี่ ◂
  if (b.version !== o.expectedVersion || b.status !== b0.status || b.departureId !== b0.departureId || !SOLD.has(b.status)) return abort("STATE_CONFLICT");
  if (b.paidSatang - b.refundedSatang !== 0) return abort("VALIDATION", "HAS_MONEY_USE_REFUND");
  const out = await lockOutcomeTx(tx, g, b.departureId, b.id);
  if (!out) return abort("STATE_CONFLICT", "NOT_CANCELLED_BY_SHOP");
  if (out.choice !== "PENDING") return abort("STATE_CONFLICT", "CHOICE_ALREADY_MADE");
  const iso = c.clock.iso;
  await tx.$queryRaw`
    UPDATE "TripPaymentDue" SET "status" = 'CANCELLED', "updatedAt" = ${iso}::timestamp
    WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('OPEN', 'PARTLY_PAID', 'OVERDUE') RETURNING "id"`;
  await releasePromoInTx(tx, sc, { bookingId: b.id });
  const tr = await transitionBookingInTx(tx, sc, { bookingId: b.id, from: b.status, to: "CANCELLED", expectedVersion: b.version, reason: o.reason });
  if (!tr.ok) return abort(tr.code);
  await tx.$queryRaw`
    UPDATE "TripDepartureCancelOutcome" SET "choice" = 'NO_MONEY', "by" = ${o.by}, "at" = ${iso}::timestamp, "updatedAt" = ${iso}::timestamp
    WHERE "id" = ${out.id} AND "tenantId" = ${g.tenantId} AND "choice" = 'PENDING' RETURNING "id"`;
  const seq = await choiceSeqOf(tx, g, b.id);
  await emitMoney(tx, g, [
    { type: "trips.booking.cancelled", key: b.id, payload: bookingEventPayload(g, b, "CANCELLED", Number(isRec(b.policySnapshot) && isRec(b.policySnapshot.totals) ? b.policySnapshot.totals.payableSatang : 0) || 0) },
    madeEvt(b.id, b.departureId, "NO_MONEY", seq, o.by, null),
  ]);
  await auditTx(tx, ag, "trips.booking.cancel_choice", "TripBooking", b.id, { choice: "NO_MONEY", by: o.by, departureId: b.departureId, seats, version: tr.value.version, idemKeyHash: o.keyHash, bodyHash: o.bodyHash, ...(o.by === "SYSTEM_DEFAULT" ? { job: DEFAULT_JOB, amountSatang: 0, seq } : {}) }, { status: b.status, version: b.version }); // T1.6b1 §1.3 ▸ งานจดชื่องาน/ยอด/ลำดับ ◂
  return { bookingId: b.id, choice: "NO_MONEY", refundRequestId: null, amountSatang: 0, replayed: false };
}

/** ยื่นคำขอคืนเต็ม (ป้าย DEPARTURE_CANCEL) ในธุรกรรมของผู้เรียก — ผู้เรียกถือแถวการจองแล้ว · อนุมัติให้เอง (ไม่ผ่าน X12 · N5) · แถวผล ⇒ REFUND */
async function fileFullRefundInTx(tx: Tx, c: Ctx, lb: MoneyBooking, o: { kind: string; reason: string; key: string; outcomeId: string; lateMoney?: boolean }): Promise<{ requestId: string; amountSatang: number; status: string }> {
  const g: CGate = { tenantId: c.tenantId, unitId: c.unitId, tz: "" };
  // T1.6b1 M5 ▸ ผู้ยื่นตัดสินจากผู้กระทำ (ใบ §2 ให้เป็นพารามิเตอร์ by/approveUpTo — งบบรรทัดลบ §8.1 ไม่พอแก้ลายเซ็น · ผลเท่ากัน · wo-notes):
  //   งานเลยเส้นตาย (SYSTEM trips.departureCancelDefault) ⇒ by SYSTEM_DEFAULT + เพดานอนุมัติให้เอง = ยอดขายของ snapshot (ยอดคืน > ยอดขาย ⇒ QUOTED)
  //   ยื่นใหม่ใน payTx (lateMoney) ⇒ คงค่าเดิมของแถวผล · ร้าน ⇒ STAFF ◂
  const byJob = c.actor.kind === "SYSTEM" && c.actor.job === DEFAULT_JOB;
  const approveUpTo = byJob ? (payableOfSnapshot(lb.policySnapshot) ?? 0) : INT4;
  const by: string | null = byJob ? "SYSTEM_DEFAULT" : o.lateMoney === true ? null : "STAFF";
  // T1.6b1 M1 ▸ ปิดเมื่อไม่รู้จัก: ผู้กระทำที่ไม่ใช่ STAFF · ไม่ใช่งานนี้ · ไม่ใช่ทางยื่นใหม่ของ payTx ⇒ ห้ามตกเป็น STAFF + อนุมัติเองไม่จำกัด ◂
  if (!byJob && o.lateMoney !== true && c.actor.kind !== "STAFF") abort("STATE_CONFLICT", "INTEGRITY");
  // F1 (ข): มีใบรับบันทึกหลังแถวผล (เงินเข้าหลังร้านยกเลิก) ⇒ ไม่อนุมัติให้เอง — QUOTED (ยังติดป้าย · ปรับยอดไม่ได้) รอผู้ถือ trips.refund.approve
  const late = o.lateMoney === true || (await receivedAfterCancelOf(tx, g, lb.id, lb.departureId)); // H7: ยื่นใหม่ใน payTx = หลังยกเลิกเสมอ
  const requestHash = sha256hex(JSON.stringify(["trips.depcancel.refund.v1", lb.id, o.kind, o.reason]));
  const f = await fileRefundRequestInTx(tx, c, g, lb, {
    reasonKind: o.kind as "EXTERNAL" | "MIN_NOT_MET" | "SHOP_FAULT",
    reason: o.reason,
    deductions: [],
    deductionsSatang: 0,
    key: o.key,
    requestHash,
    autoApproveUpTo: late ? 0 : approveUpTo,
    fullRefund: true,
  });
  if (f.status !== (late || f.amountSatang > approveUpTo || (await lateReceiptOf(tx, g, lb.id)) ? "QUOTED" : "APPROVED")) abort("STATE_CONFLICT", "INTEGRITY"); // TRIPS W1.4b ▸ R4-2 กฎกลาง P6: มีใบรับหลังหมดเวลา ⇒ QUOTED · นอกนั้นตามเดิม ◂
  // F5: เวลาอนุมัติแรก (นาฬิกาของคำขอ) — คำเตือนโอนค้างนับจากเวลานี้ · requote/ยื่นใหม่ไม่รีเซ็ต
  if (f.status === "APPROVED") await tx.$queryRaw`UPDATE "TripRefundRequest" SET "computed" = "computed" || ${JSON.stringify({ approvedAt: c.clock.iso })}::jsonb WHERE "id" = ${f.requestId} AND "tenantId" = ${g.tenantId} RETURNING "id"`;
  // T1.6b1 M7 ▸ แถวผลต้องเปลี่ยนจริง 1 แถว (0 ⇒ คำขอเปิดที่แถวผลไม่ชี้ ⇒ INTEGRITY) ◂
  const upd: unknown =
  await tx.$queryRaw`
    UPDATE "TripDepartureCancelOutcome" SET "choice" = 'REFUND', "refundRequestId" = ${f.requestId}, "by" = COALESCE(${by}::text, "by"), "at" = ${c.clock.iso}::timestamp, "updatedAt" = ${c.clock.iso}::timestamp
    WHERE "id" = ${o.outcomeId} AND "tenantId" = ${g.tenantId} AND "choice" = 'PENDING' RETURNING "id"`;
  if (!Array.isArray(upd) || upd.length !== 1) abort("STATE_CONFLICT", "INTEGRITY");
  return { requestId: f.requestId, amountSatang: f.amountSatang, status: f.status };
}

// ═══════════════════════ T1.6a2 ย้ายรอบ (§4.2 · มติ A1–A9 C2–C7) ═══════════════════════
const CONSENT_IN = z.strictObject({ channel: z.enum(CONSENT_CHANNELS), at: z.string().trim().min(16).max(40), note: z.string().trim().min(3).max(300), evidenceRef: z.string().trim().regex(/^[A-Za-z0-9 ._/-]{1,120}$/).optional() }); // D2 ▸ เลขอ้างอิงแบบเงิน ◂
type MoveIn = { ok: true; target: string; consent: { channel: string; at: string; note: string; evidenceRef?: string }; balanceDueAt: Date | null };
/** ช่องของ MOVE: ปลายทาง · ความยินยอม { channel, at ≤ now, note 3–300 ไม่มีเบอร์/อีเมล, evidenceRef? } (A6) · AGENT เฉพาะการจองเอเจนซี่ · balanceDueAt (ISO หรือเวลาหน่วย · C5) */
function moveInputOf(v: z.infer<typeof resolveInput>, b: MoneyBooking, tz: string, now: Date): MoveIn | CancelFail {
  if (!v.targetDepartureId) return fail("VALIDATION", undefined, { fields: ["targetDepartureId"] });
  const cp = CONSENT_IN.safeParse(v.consent);
  if (!cp.success) return fail("VALIDATION", undefined, { fields: [...new Set(cp.error.issues.map((i) => ["consent", ...i.path].join(".")))].slice(0, 8) });
  const at = instantOf(cp.data.at, tz);
  if (!at || at.getTime() > now.getTime()) return fail("VALIDATION", "CONSENT_AT_INVALID", { fields: ["consent.at"] }); // D3 (ขอบล่าง = เวลาที่ร้านยกเลิกรอบ · ตรวจใน moveChosen)
  if (consentNoteHasPii(cp.data.note)) return fail("VALIDATION", "CONSENT_NOTE_PII", { fields: ["consent.note"] });
  if (cp.data.evidenceRef !== undefined && evidenceRefHasPii(cp.data.evidenceRef)) return fail("VALIDATION", "CONSENT_NOTE_PII", { fields: ["consent.evidenceRef"] }); // F3 ▸ เฉพาะรูปเบอร์ไทย/อีเมล · เลขอ้างอิงล้วนตัวเลขผ่าน ◂
  if (cp.data.channel === "AGENT" && !isAgency(b)) return fail("VALIDATION", undefined, { fields: ["consent.channel"] });
  const due = v.balanceDueAt === undefined ? null : instantOf(v.balanceDueAt, tz);
  if (v.balanceDueAt !== undefined && !due) return fail("VALIDATION", undefined, { fields: ["balanceDueAt"] });
  const consent = { channel: cp.data.channel, at: at.toISOString(), note: cp.data.note, ...(cp.data.evidenceRef ? { evidenceRef: cp.data.evidenceRef } : {}) };
  return { ok: true, target: v.targetDepartureId, consent, balanceDueAt: due };
}
type TargetRow = DepRow & { deckPlanVersionId: string | null; cancelKind: string | null };
type MoveTarget = { facts: MoveTargetFacts; problem: ReturnType<typeof moveTargetProblemOf>; policies: CapacityPolicies | null };
/**
 * ปลายทางของการย้าย (A8): only = รอบเดียว (บริการ · ทุกสภาพ ⇒ problem) · ไม่ระบุ = รายการของลิ้นชัก (สินค้า/ตัวเลือกเดียวกัน · OPEN/GUARANTEED · ยังไม่เริ่ม · ใน X16 · สูงสุด 12)
 * ปิดรับ/หยุดขายของช่อง COUNTER จากค่าตั้งของรอบ (loadCapacityPolicies · นอก tx · ชุดเดียวกับที่ moveCoreTx ใช้)
 */
async function moveTargetsOf(db: Tx, g: CGate, s: MoveSource, x16: number | null, now: Date, only?: string): Promise<MoveTarget[]> {
  const rows = only
    ? await db.$queryRaw<TargetRow[]>`SELECT ${DEP_COLS}, d."deckPlanVersionId", d."cancelKind" FROM "TripDeparture" d WHERE d."id" = ${only} AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId}`
    : await db.$queryRaw<TargetRow[]>`
        SELECT ${DEP_COLS}, d."deckPlanVersionId", d."cancelKind" FROM "TripDeparture" d
        WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."productId" = ${s.productId} AND d."optionId" IS NOT DISTINCT FROM ${s.optionId}::text AND d."id" <> ${s.departureId}
          AND d."status" IN ('OPEN', 'GUARANTEED') AND d."cancelKind" IS NULL AND d."startsAt" > ${now.toISOString()}::timestamp AND abs(d."localDate" - ${s.localDate}::date) <= ${x16 ?? -1}
        ORDER BY d."startsAt", d."id" LIMIT 12`;
  if (!rows.length) return [];
  const pol = await loadCapacityPolicies({ tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor: { kind: "SYSTEM", job: "trips.departureCancel.move" }, now }, { departureIds: [s.departureId, ...rows.map((d) => d.id)] });
  const policies = pol.ok ? pol.value : null;
  return rows.map((d) => {
    const p = policies?.departures[d.id];
    const facts: MoveTargetFacts = { id: d.id, productId: d.productId, optionId: d.optionId, deckPlanVersionId: d.deckPlanVersionId, localDate: d.localDate, startsAt: new Date(d.startsAt), status: d.status, cancelKind: d.cancelKind, free: d.capacity - d.sold - d.held - d.reserved, saleBlock: p ? blockOf(d, p, g.tz, "COUNTER", now, true) : "SETTINGS" };
    return { facts, problem: moveTargetProblemOf(s, facts, now, x16), policies };
  });
}
/** F4 ▸ ต้นนาทีของเวลา (ช่อง datetime-local ละเอียดระดับนาที ⇒ ยินยอมในนาทีเดียวกับที่ร้านยกเลิกผ่าน) ◂ */
const minuteOf = (d: Date): number => Math.floor(d.getTime() / 60_000) * 60_000;
/** ต้นทางของการย้าย: รอบที่ร้านยกเลิก (ตัวเลือก · วัน · ทางเลือกของรอบ) + snapshot ของการจอง (ที่นั่ง · ผัง · X16) */
async function moveSourceOf(db: Tx, g: CGate, b: MoneyBooking): Promise<{ s: MoveSource; x16: number | null; options: unknown; cancelledAt: Date | null; berth: boolean } | null> {
  // TRIPS L1.2 a2 ▸ MJ-6 (แทน §4.5 · ไม่แตะ snapshot.ts): การจองที่ถือเตียง (บรรทัด tripUnitId ไม่ว่าง หรือ BERTH/CABIN แบบ :878) ย้ายวันไม่ได้จนกว่า L1.11 ◂
  const d = (await db.$queryRaw<{ options: unknown; optionId: string | null; localDate: string; cancelledAt: Date | null; berth: boolean }[]>`
    SELECT "cancelOptions" AS "options", "optionId", to_char("localDate", 'YYYY-MM-DD') AS "localDate", "cancelledAt",
      (EXISTS (SELECT 1 FROM "TripBookingItem" i WHERE i."bookingId" = ${b.id} AND i."tenantId" = ${g.tenantId} AND i."unitId" = ${g.unitId} AND i."active" AND (i."tripUnitId" IS NOT NULL OR i."kind" IN ('BERTH', 'CABIN'))) OR "deckPlanVersionId" IS NOT NULL) AS "berth" -- L1.4a1a: รอบเตียง (บรรทัดคง SEAT)
    FROM "TripDeparture" WHERE "id" = ${b.departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!d) return null;
  const snap = b.policySnapshot;
  let x16: number | null = null;
  try {
    const raw = snapshotValue(snap, "trips", "trips.cancel.moveFreeWithinDays");
    x16 = typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  } catch {
    x16 = null; // ไม่ได้จด ⇒ ย้ายไม่ได้ (ไม่ตกไปอ่านค่าตั้งสด)
  }
  const deck = isRec(snap) && typeof snap.deckPlanVersionId === "string" ? snap.deckPlanVersionId : null;
  if (d.berth) x16 = null; // MJ-6: ไม่มีช่วงย้าย ⇒ ไม่เสนอปลายทาง และทุกปลายทาง = MOVE_TARGET_INVALID (moveTargetProblemOf)
  return { berth: d.berth, s: { departureId: b.departureId, productId: b.productId, optionId: d.optionId, deckPlanVersionId: deck, localDate: d.localDate, seats: seatsOfSnapshot(snap as SnapshotShape) }, x16, options: d.options, cancelledAt: d.cancelledAt ? new Date(d.cancelledAt) : null };
}
/**
 * MOVE หลังด่านร่วม (แถวผล PENDING · เอเจนซี่ · รุ่น): MOVE_DATE ∈ cancelOptions → ไม่มีคำขอคืนเปิด (A4) → ปลายทาง → วันครบ (ตรวจก่อน) →
 * ธุรกรรม: moveCancelledBookingInTx (advisory → สินค้า/สองรอบ → การจอง → งวด) → แถวผล FOR UPDATE ยัง PENDING · ไม่มีคำขอเปิด → MOVED + consent → อีเวนต์ → audit
 */
async function moveChosen(g: Gate, c: Ctx, db: Tx, b: MoneyBooking, mv: MoveIn, h: { keyHash: string; bodyHash: string; expectedVersion: number }, now: Date): Promise<{ ok: true; value: ResolveValue } | CancelFail> {
  if (hasSupplierRequest(b.policySnapshot)) return fail("STATE_CONFLICT", "SUPPLIER_CHANGE_NOT_READY"); // TRIPS S1.2a2b ▸ m5 (เข็มขัดของรอบที่จดตัวเลือกย้ายไว้ก่อน) ◂
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: g.tz };
  const src = await moveSourceOf(db, cg, b);
  if (!src || !Array.isArray(src.options) || !src.options.includes("MOVE_DATE")) return fail("VALIDATION", "MOVE_NOT_OFFERED");
  if (!src.cancelledAt || Date.parse(mv.consent.at) < minuteOf(src.cancelledAt)) return fail("VALIDATION", "CONSENT_AT_INVALID", { fields: ["consent.at"] }); // D3 ▸ ยินยอมก่อนร้านยกเลิกรอบไม่ได้ ◂
  if (await openRefundOf(db, cg, b.id)) return fail("STATE_CONFLICT", "REFUND_IN_PROGRESS");
  const t = (await moveTargetsOf(db, cg, src.s, src.x16, now, mv.target))[0];
  const problem = t ? t.problem : "MOVE_TARGET_INVALID";
  if (!t || problem) return problem === "SOLD_OUT" ? fail("SOLD_OUT", "SOLD_OUT") : fail("VALIDATION", "MOVE_TARGET_INVALID");
  const policies = t.policies;
  if (!policies) return fail("VALIDATION", "SETTINGS_INVALID");
  if (src.berth) return fail("VALIDATION", "MOVE_TARGET_INVALID"); // TRIPS L1.2 a2 ▸ MJ-6 กันซ้ำชั้นที่สอง (การจองที่ถือเตียง ย้ายวันไม่ได้จนกว่า L1.11) ◂
  const to = { id: t.facts.id, localDate: t.facts.localDate, startsAt: t.facts.startsAt.toISOString(), deckPlanVersionId: t.facts.deckPlanVersionId };
  const pre = rebaseSnapshotTravel(b.policySnapshot, to, now, mv.balanceDueAt);
  if (!pre.ok) return fail("VALIDATION", pre.reason, pre.reason === "BALANCE_DUE_AT_INVALID" ? { fields: ["balanceDueAt"] } : undefined); // K2 ▸ ชี้ช่องวันครบ ◂
  const money = b.paidSatang - b.refundedSatang;
  const r = await txOf(cg, async (tx): Promise<ResolveValue> => {
    const m = await moveCancelledBookingInTx(tx, c, cg, policies, { bookingId: b.id, expectedVersion: h.expectedVersion, fromDepartureId: b.departureId, to, seats: src.s.seats, balanceDueAt: mv.balanceDueAt });
    const o2 = await lockOutcomeTx(tx, cg, b.departureId, b.id);
    if (!o2) return abort("STATE_CONFLICT", "NOT_CANCELLED_BY_SHOP");
    if (o2.choice !== "PENDING") return abort("STATE_CONFLICT", "CHOICE_ALREADY_MADE");
    if (await openRefundOf(tx, cg, b.id)) return abort("STATE_CONFLICT", "REFUND_IN_PROGRESS");
    // ความยินยอมเต็ม + วันครบที่ใช้จริงอยู่ในแถวผลเท่านั้น (C13 · C6) — audit/อีเวนต์มีแค่ช่องทาง
    // D4 ▸ ผู้จองถูกลบแล้ว (ตัวตัดสินเดียวกับ T1.8a V8 · อ่านใต้ล็อกการจองของ tx นี้) ⇒ ไม่เก็บ note/evidenceRef ◂
    const erased = (await tx.$queryRaw<{ e: boolean }[]>`
      SELECT ("piiPurgedAt" IS NOT NULL OR "bookerPartyId" IS NULL OR COALESCE("policySnapshot"->'booker'->>'erased', '') = 'true') AS "e" FROM "TripBooking" WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0]?.e !== false;
    const kept = erased ? { channel: mv.consent.channel, at: mv.consent.at } : mv.consent;
    await tx.$queryRaw`
      UPDATE "TripDepartureCancelOutcome" SET "choice" = 'MOVED', "by" = 'STAFF', "refundRequestId" = NULL, "consent" = ${JSON.stringify({ ...kept, balanceDueAt: m.dueAt })}::jsonb, "at" = ${c.clock.iso}::timestamp, "updatedAt" = ${c.clock.iso}::timestamp
      WHERE "id" = ${o2.id} AND "tenantId" = ${g.tenantId} AND "choice" = 'PENDING' RETURNING "id"`;
    const seq = await choiceSeqOf(tx, cg, b.id);
    const made = madeEvt(b.id, b.departureId, "MOVE", seq, "STAFF", null);
    await emitMoney(tx, cg, [
      { ...made, payload: { ...made.payload, targetDepartureId: to.id } },
      { type: "trips.booking.changed", key: `${b.id}:${m.version}`, payload: bookingEventPayload(cg, { id: b.id, departureId: to.id, channel: b.channel }, m.status, payableOfSnapshot(b.policySnapshot) ?? 0) },
    ]);
    const after = { choice: "MOVE", by: "STAFF", departureId: b.departureId, targetDepartureId: to.id, version: m.version, seats: src.s.seats, amountSatang: money, consentChannel: mv.consent.channel, balanceDueAt: m.dueAt };
    await auditTx(tx, g, "trips.booking.cancel_choice", "TripBooking", b.id, { ...after, snapshotSha256Before: m.snapshotSha256Before, idemKeyHash: h.keyHash, bodyHash: h.bodyHash }, { departureId: b.departureId, version: b.version, status: b.status, seats: src.s.seats });
    return { bookingId: b.id, choice: "MOVE", refundRequestId: null, amountSatang: money, departureId: to.id, version: m.version, balanceDueAt: m.dueAt, replayed: false };
  });
  // ปลายทางถูกปิด/ยกเลิกระหว่างทาง (ตัวนับของ moveCoreTx) ⇒ MOVE_TARGET_INVALID · ที่ไม่พอ ⇒ SOLD_OUT ตามตัวนับ (A8)
  return !r.ok && (r.code === "SLOT_CLOSED" || r.code === "CUTOFF_PASSED") ? fail("VALIDATION", "MOVE_TARGET_INVALID") : r;
}

/**
 * ร้านบันทึกทางออกของการจองในรอบที่ร้านยกเลิก (ใบสั่ง §5.2): REFUND (refund.request · ต้องมีเงิน · ได้แม้เลยเส้นตาย) · NO_MONEY (booking.cancel · ต้องไม่มีเงิน)
 * MOVE (booking.edit · T1.6a2 moveChosen · ความยินยอมบังคับ · รุ่นผิด ⇒ STATE_CONFLICT ก่อนเสมอ) · แถวผลต้อง PENDING ใต้ล็อก · เอเจนซี่มีเงิน ⇒ FORBIDDEN AGENCY_NOT_ENABLED · เอเจนซี่ต้องมีเหตุผล
 */
export async function resolveCancelledBooking(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: ResolveValue } | CancelFail> {
  const p = resolveInput.safeParse(input);
  const choice = p.success ? p.data.choice : isRec(input) && (input.choice === "REFUND" || input.choice === "NO_MONEY" || input.choice === "MOVE") ? input.choice : "REFUND";
  const g = await gateAll(ctx, isRec(input) ? input.unitId : undefined, [PERM_OF[choice]]);
  if (isGateFail(g)) return g;
  if (!p.success) return fail("VALIDATION", undefined, { fields: [...new Set(p.error.issues.map((i) => i.path.join(".")))].slice(0, 8) });
  const v = p.data;
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: g.tz };
  const c = ctxOf(g, ctx.actorUserId, now);
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const b = await readMoneyBooking(db, cg, v.bookingId);
  if (!b) return fail("NOT_FOUND");
  const mv = v.choice === "MOVE" ? moveInputOf(v, b, g.tz, now) : null; // T1.6a2 ▸ ปลายทาง + ความยินยอม (A6) ตรวจรูปก่อนอ่านสถานะ ◂
  if (mv && !mv.ok) return mv;
  const keyHash = sha256hex(`depresolve:${g.unitId}:${b.id}:${v.idempotencyKey}`);
  const bodyHash = sha256hex(JSON.stringify(["trips.depresolve.v1", b.id, v.expectedVersion, v.choice, v.reason ?? null, ...(mv ? [mv.target, mv.consent, mv.balanceDueAt?.toISOString() ?? null] : [])])); // T1.6a2 A3 ▸ MOVE รวมปลายทาง/ความยินยอม/วันครบ ◂
  // F4: คีย์เดิม ⇒ ผลตามสถานะปัจจุบันของแถวผล (คำขอถูกถอน/ปฏิเสธแล้ว ⇒ STATE_CONFLICT CHOICE_CHANGED · ไม่ replay ความสำเร็จเก่า)
  const replay = async (a: Record<string, unknown>): Promise<{ ok: true; value: ResolveValue } | CancelFail> => {
    if (a.bodyHash !== bodyHash) return fail("IDEMPOTENCY_CONFLICT");
    const srcDep = mv && typeof a.departureId === "string" ? a.departureId : b.departureId; // T1.6a2 A3 ▸ MOVE: แถวผลของรอบต้นทางที่จดใน audit (การจองย้ายไปแล้ว) ◂
    const cur = (await db.$queryRaw<{ choice: string; reqId: string | null; amount: number | null }[]>`
      SELECT o."choice", o."refundRequestId" AS "reqId", r."amountSatang" AS "amount" FROM "TripDepartureCancelOutcome" o LEFT JOIN "TripRefundRequest" r ON r."id" = o."refundRequestId" AND r."tenantId" = o."tenantId"
      WHERE o."departureId" = ${srcDep} AND o."bookingId" = ${b.id} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}`)[0];
    if (!cur || cur.choice !== (mv ? "MOVED" : v.choice)) return fail("STATE_CONFLICT", "CHOICE_CHANGED");
    if (mv) return { ok: true, value: { bookingId: b.id, choice: "MOVE", refundRequestId: null, amountSatang: Number(a.amountSatang ?? 0), departureId: String(a.targetDepartureId), version: Number(a.version), balanceDueAt: String(a.balanceDueAt), replayed: true } };
    return { ok: true, value: { bookingId: b.id, choice: v.choice as "REFUND" | "NO_MONEY", refundRequestId: cur.reqId, amountSatang: Number(cur.amount ?? 0), replayed: true } };
  };
  const prior = await idemAuditOf(db, g.tenantId, "trips.booking.cancel_choice", b.id, keyHash);
  if (prior) return replay(prior);
  if (mv && b.version !== v.expectedVersion) return fail("STATE_CONFLICT"); // T1.6a2 C3 ▸ รุ่นผิดก่อนรหัสอื่นเสมอ ◂
  const dep = (await db.$queryRaw<{ cancelKind: string | null; cancelReason: string | null }[]>`
    SELECT "cancelKind", "cancelReason" FROM "TripDeparture" WHERE "id" = ${b.departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!dep?.cancelKind) return fail("STATE_CONFLICT", "NOT_CANCELLED_BY_SHOP");
  const out = (await db.$queryRaw<OutcomeRow[]>`
    SELECT "id", "departureId", "choice" FROM "TripDepartureCancelOutcome" WHERE "departureId" = ${b.departureId} AND "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!out) return fail("STATE_CONFLICT", "NOT_CANCELLED_BY_SHOP");
  if (out.choice === "AGENCY_MONEY_HELD") return fail("FORBIDDEN", "AGENCY_NOT_ENABLED");
  if (out.choice !== "PENDING") return fail("STATE_CONFLICT", "CHOICE_ALREADY_MADE");
  if (v.choice === "NO_MONEY" && isAgency(b)) return fail("FORBIDDEN", "AGENCY_NOT_ENABLED"); // TRIPS A1.5a3 ▸ B-1: ร้านปิดการจองเอเจนซี่เป็น "ไม่มีเงิน" ไม่ได้ (แถวผลเก่า PENDING) ◂
  if (isAgency(b) && !v.reason) return fail("VALIDATION", "REASON_REQUIRED", { fields: ["reason"] });
  const money = b.paidSatang - b.refundedSatang;
  if (v.choice === "REFUND" && money <= 0) return fail("VALIDATION", "NO_MONEY_USE_CLOSE");
  if (v.choice === "REFUND" && b.currency !== "THB") return fail("CURRENCY_NOT_ALLOWED", "CURRENCY_NOT_THB"); // F6 ▸ บันทึกโอนคืนได้เฉพาะ THB (moneyBookingGate) ◂
  if (v.choice === "NO_MONEY" && money !== 0) return fail("VALIDATION", "HAS_MONEY_USE_REFUND");
  if (b.version !== v.expectedVersion) return fail("STATE_CONFLICT");
  const reason = v.reason ?? dep.cancelReason ?? DEFAULT_REFUND_REASON;
  const r = mv ? await moveChosen(g, c, db, b, mv, { keyHash, bodyHash, expectedVersion: v.expectedVersion }, now) : await txOf(cg, async (tx): Promise<ResolveValue> => {
    if (v.choice === "NO_MONEY") return settleNoMoneyInTx(tx, c, g, b, { by: "STAFF", reason, expectedVersion: v.expectedVersion, keyHash, bodyHash });
    // REFUND: 2b การจอง → แถวผลใต้ล็อก → คำขอ (ใบเสนอเต็มจากใบรับ · อนุมัติให้เอง) → แถวผล REFUND
    const lb = await lockMoneyBookingInTx(tx, cg, b.id);
    if (!lb) return abort("NOT_FOUND");
    if (lb.version !== v.expectedVersion || !SOLD.has(lb.status) || lb.departureId !== b.departureId) return abort("STATE_CONFLICT");
    if (isAgency(lb)) return abort("FORBIDDEN", "AGENCY_NOT_ENABLED");
    if (lb.currency !== "THB") return abort("CURRENCY_NOT_ALLOWED", "CURRENCY_NOT_THB");
    if (lb.paidSatang - lb.refundedSatang <= 0) return abort("VALIDATION", "NO_MONEY_USE_CLOSE");
    const o2 = await lockOutcomeTx(tx, cg, lb.departureId, lb.id);
    if (!o2) return abort("STATE_CONFLICT", "NOT_CANCELLED_BY_SHOP");
    if (o2.choice !== "PENDING") return abort("STATE_CONFLICT", "CHOICE_ALREADY_MADE");
    if (await openRefundOf(tx, cg, lb.id)) return abort("STATE_CONFLICT", "REFUND_IN_PROGRESS");
    const f = await fileFullRefundInTx(tx, c, lb, { kind: dep.cancelKind as string, reason, key: `depcancel:${lb.id}:${moneyNsKey(c, v.idempotencyKey)}`, outcomeId: o2.id });
    const seq = await choiceSeqOf(tx, cg, lb.id);
    await emitMoney(tx, cg, [madeEvt(lb.id, lb.departureId, "REFUND", seq, "STAFF", f.requestId)]);
    await auditTx(tx, g, "trips.booking.cancel_choice", "TripBooking", lb.id, { choice: "REFUND", by: "STAFF", departureId: lb.departureId, refundRequestId: f.requestId, amountSatang: f.amountSatang, requestStatus: f.status, idemKeyHash: keyHash, bodyHash });
    return { bookingId: lb.id, choice: "REFUND", refundRequestId: f.requestId, amountSatang: f.amountSatang, replayed: false };
  });
  if (!r.ok) {
    if (r.code === "IDEMPOTENCY_CONFLICT" || r.code === "BUSY") {
      const late = await idemAuditOf(db, g.tenantId, "trips.booking.cancel_choice", b.id, keyHash);
      if (late) return replay(late);
    }
    return r;
  }
  return { ok: true, value: r.value };
}

// ═══════════════════════ §4.5 เงินเข้าหลังร้านยกเลิก (N13) ═══════════════════════
/**
 * เรียกจาก payTx (money.ts) ใต้ล็อกแถวการจอง เมื่อรอบมี cancelKind: ถอนคำขอเปิด (ถ้ามี) ตอนนี้ แล้วคืนตัวยื่นใหม่ที่ payTx เรียกหลังบันทึกเงิน
 * (ยอดใหม่จากใบรับรวมใบใหม่ · แถวผลชี้คำขอใหม่ · ธุรกรรมเดียวกัน) · ไม่มีคำขอเปิด ⇒ null (เงินนับเข้ายอดคืนเต็มตอนร้านกดคืน)
 */
export async function withdrawForPaymentInTx(tx: Tx, c: Ctx, g: CGate, b: MoneyBooking): Promise<(() => Promise<void>) | null> {
  const open = (await tx.$queryRaw<OpenReqRow[]>`
    SELECT "id", "status", "bookingId" FROM "TripRefundRequest" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('QUOTED', 'APPROVED') ORDER BY "id" FOR UPDATE`)[0];
  if (!open) return null;
  await withdrawRefundInTx(tx, g, open, REFILE_REASON);
  return async () => {
    const lb = await lockMoneyBookingInTx(tx, g, b.id);
    if (!lb) throw new CancelAbort(fail("NOT_FOUND"));
    const dep = (await tx.$queryRaw<{ cancelKind: string | null; cancelReason: string | null }[]>`
      SELECT "cancelKind", "cancelReason" FROM "TripDeparture" WHERE "id" = ${lb.departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
    const out = await lockOutcomeTx(tx, g, lb.departureId, lb.id);
    if (!dep?.cancelKind || !out || out.choice !== "PENDING") return;
    const f = await fileFullRefundInTx(tx, c, lb, { kind: dep.cancelKind, reason: dep.cancelReason ?? DEFAULT_REFUND_REASON, key: `depcancel:${lb.id}:refile:${open.id}`, outcomeId: out.id, lateMoney: true });
    // T1.6b1 M5 ▸ audit/อีเวนต์ของการยื่นใหม่จดผู้ยื่นจากแถวผล (คงค่าเดิม · งานยื่น ⇒ SYSTEM_DEFAULT) ◂
    const by = (await tx.$queryRaw<{ by: string }[]>`SELECT "by" FROM "TripDepartureCancelOutcome" WHERE "id" = ${out.id} AND "tenantId" = ${g.tenantId}`)[0]?.by ?? "STAFF";
    // F2: ลำดับใหม่ (audit ของทางเลือกนับลำดับ) + audit ของการยื่นใหม่ ⇒ อีเวนต์ไม่ชนกุญแจเดิม (ไม่ถูก skipDuplicates กลืน)
    const seq = await choiceSeqOf(tx, g, lb.id);
    await emitMoney(tx, g, [madeEvt(lb.id, lb.departureId, "REFUND", seq, by, f.requestId)]);
    await auditMoney(tx, { tenantId: g.tenantId, unitId: g.unitId, actor: c.actor }, "trips.booking.cancel_choice", { type: "TripBooking", id: lb.id }, {
      choice: "REFUND", by, departureId: lb.departureId, refundRequestId: f.requestId, amountSatang: f.amountSatang, requestStatus: f.status, refiledFrom: open.id, seq,
    });
  };
}
// ═══════════════════════ T1.6b1 งานเลยเส้นตาย (ใบ T1.6b §1.2 §1.3 §1.5 · มติผู้คุมรอบ 1–2) ═══════════════════════
/**
 * ตัวตัดสินชุดของงาน (ใช้ทั้งงานและการ์ดรอบ · นาฬิกา = now ที่ฉีด · ผู้เรียก JOIN o = แถวผล · d = รอบ · b = การจอง):
 *   "where" = แถวที่งานลงมือ · "held" = เหตุแรกที่ไม่ยื่นของแถว PENDING/AGENCY_MONEY_HELD ที่เลยเส้นตาย (ลำดับ A5) · NULL = อยู่ในชุดหรือยังไม่เลยเส้นตาย
 *   เอเจนซี่ที่มีเงิน = AGENCY_HELD (A13) · เอเจนซี่ไม่มีเงิน = ปิดได้ตามปกติ · ครบ 24 ชม. พอดี = ยื่นได้ (A4)
 */
export function defaultEligibleSql(now: Date, as: "where" | "held" = "where"): Prisma.Sql {
  const at = now.toISOString();
  const overdue = Prisma.sql`d."cancelKind" IS NOT NULL AND d."cancelDecideBy" < ${at}::timestamp`;
  // T1.6b1 M4 ▸ เงินติดลบ · ไม่มีเงินแต่ที่ขายของรอบน้อยกว่าที่นั่งของการจอง (returnSoldInTx จะปฏิเสธ) ⇒ ไม่อยู่ในชุด ⇒ ANOMALY (ไม่ raced เงียบทุกรอบ) ◂
  const seats = Prisma.sql`(SELECT COALESCE(sum(CASE WHEN jsonb_typeof(l->'qty') = 'number' THEN (l->>'qty')::numeric ELSE 0 END), 0) FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(b."policySnapshot"->'lines') = 'array' THEN b."policySnapshot"->'lines' ELSE '[]'::jsonb END) l
    WHERE l->>'kind' = 'SEAT' AND COALESCE(l->>'usesCapacity', '') <> 'false')`;
  const sane = Prisma.sql`(b."paidSatang" - b."refundedSatang" > 0 OR (b."paidSatang" - b."refundedSatang" = 0 AND d."sold" >= ${seats}))`;
  const sold = Prisma.sql`(b."departureId" = o."departureId" AND b."status" IN ('CONFIRMED', 'PART_PAID', 'PAID')
    AND EXISTS (SELECT 1 FROM "BusinessUnit" u WHERE u."id" = o."unitId" AND u."tenantId" = o."tenantId" AND u."type" = 'TRIPS' AND u."status" = 'ACTIVE') AND ${sane})`;
  const agency = Prisma.sql`(o."choice" = 'AGENCY_MONEY_HELD' OR b."collectMode" = 'AGENT' OR b."agentAccountId" IS NOT NULL)`; // TRIPS A1.5a3 ▸ B-1 ◂
  const thb = Prisma.sql`(b."currency" = 'THB' OR b."paidSatang" - b."refundedSatang" = 0)`;
  const open = Prisma.sql`EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."tenantId" = b."tenantId" AND r."bookingId" = b."id"
    AND r."status" IN ('REQUESTED', 'QUOTED', 'APPROVED', 'EXECUTING', 'FAILED'))`;
  const cooling = Prisma.sql`EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."tenantId" = b."tenantId" AND r."bookingId" = b."id"
    AND r."computed"->>'path' = 'DEPARTURE_CANCEL' AND r."status" IN ('WITHDRAWN', 'REJECTED') AND r."updatedAt" > ${at}::timestamp - ${DEFAULT_COOLDOWN_MS}::int * interval '1 millisecond')`;
  const prefix = Prisma.sql`('refund:' || o."bookingId" || ':sys:' || ${DEFAULT_JOB}::text || ':' || o."departureId" || ':')`;
  const capped = Prisma.sql`(SELECT count(*) FROM "TripRefundRequest" r WHERE r."tenantId" = o."tenantId"
    AND r."idempotencyKey" >= ${prefix} || 'g' AND r."idempotencyKey" < ${prefix} || 'h') >= ${DEFAULT_GEN_CAP}::int`;
  if (as === "held") {
    return Prisma.sql`CASE WHEN NOT (o."choice" IN ('PENDING', 'AGENCY_MONEY_HELD') AND ${overdue}) THEN NULL WHEN NOT ${sold} THEN 'ANOMALY' WHEN ${agency} THEN 'AGENCY_HELD'
      WHEN NOT ${thb} THEN 'CURRENCY' WHEN ${open} THEN 'OPEN_REFUND' WHEN ${cooling} THEN 'COOLING' WHEN ${capped} THEN 'CAP' END`;
  }
  return Prisma.sql`o."choice" = 'PENDING' AND ${overdue} AND ${sold} AND NOT ${agency} AND ${thb} AND NOT ${open} AND NOT ${cooling} AND NOT ${capped}`;
}
/** ผลต่อการจองของงาน: REFUND = ยื่นแล้ว APPROVED · QUOTED = ยื่นแล้วรอคนอนุมัติ · NO_MONEY = ปิด · RACED = แพ้การแข่ง (รอบหน้าอ่านใหม่) · failed = ไม่คาด */
export type DefaultOutcome = "REFUND" | "QUOTED" | "NO_MONEY" | "RACED" | { failed: string };
/** แพ้การแข่ง (§1.3 ข้อ 3): สถานะ/รุ่น/รอบ/แถวผลเปลี่ยน · คำขอเปิดใต้ล็อก · เงินเปลี่ยนระหว่างอ่านกับล็อก (MINOR 1) — INTEGRITY/OVER_REFUND/อื่น = failed */
const DEFAULT_RACED_REASONS = ["HAS_MONEY_USE_REFUND", "NO_MONEY_USE_CLOSE", "AGENCY_NOT_ENABLED", "CURRENCY_NOT_THB"];
/**
 * ทางออกต่อการจองหนึ่งราย (ธุรกรรมของตัวเอง · ผู้กระทำ SYSTEM ของงาน · g = systemGate ของหน่วย):
 *   เงิน 0 (อ่านนอก tx) ⇒ settleNoMoneyInTx (ตัวนับรอบ → การจอง → แถวผล) · มีเงิน ⇒ การจอง FOR UPDATE → ตรวจซ้ำ → แถวผล FOR UPDATE ยัง PENDING → รุ่น n < 3 → fileFullRefundInTx
 *   ไม่ส่งข้อความ · ไม่มีแถวเงิน/อีเวนต์ trips.payment.* · ไม่อ่าน consent · ฐานล้ม ⇒ โยนให้งานนับ failed
 */
export async function defaultResolveOne(g: Gate, row: { outcomeId: string; bookingId: string; departureId: string }, now: Date): Promise<DefaultOutcome> {
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: g.tz };
  const sys: Gate = { ...g, actorId: null, actorType: "SYSTEM" };
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const b0 = await readMoneyBooking(db, cg, row.bookingId);
  const dep = (await db.$queryRaw<{ cancelKind: string | null; cancelReason: string | null }[]>`
    SELECT "cancelKind", "cancelReason" FROM "TripDeparture" WHERE "id" = ${row.departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!b0 || b0.departureId !== row.departureId || !dep?.cancelKind) return "RACED";
  const pc = parseCtx({ tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor: { kind: "SYSTEM", job: DEFAULT_JOB }, now });
  if (!pc.ok) return { failed: "VALIDATION" };
  const c = pc.c;
  const kind = dep.cancelKind;
  const reason = dep.cancelReason ?? DEFAULT_REFUND_REASON;
  const keyHash = sha256hex(`${DEFAULT_JOB}:${row.outcomeId}:${b0.version}`);
  const r = await txOf(cg, async (tx): Promise<DefaultOutcome> => {
    if (b0.paidSatang - b0.refundedSatang === 0) {
      await settleNoMoneyInTx(tx, c, sys, b0, { by: "SYSTEM_DEFAULT", reason, expectedVersion: b0.version, keyHash, bodyHash: sha256hex(JSON.stringify([DEFAULT_JOB, "NO_MONEY", b0.id, row.departureId])) });
      return "NO_MONEY";
    }
    const lb = await lockMoneyBookingInTx(tx, cg, b0.id);
    if (!lb || lb.version !== b0.version || lb.departureId !== row.departureId || !SOLD.has(lb.status)) return abort("STATE_CONFLICT");
    if (lb.paidSatang - lb.refundedSatang <= 0) return abort("VALIDATION", "NO_MONEY_USE_CLOSE");
    if (lb.currency !== "THB") return abort("CURRENCY_NOT_ALLOWED", "CURRENCY_NOT_THB");
    if (isAgency(lb)) return abort("FORBIDDEN", "AGENCY_NOT_ENABLED");
    const o2 = await lockOutcomeTx(tx, cg, lb.departureId, lb.id);
    if (!o2) return abort("STATE_CONFLICT", "NOT_CANCELLED_BY_SHOP");
    if (o2.choice !== "PENDING") return abort("STATE_CONFLICT", "CHOICE_ALREADY_MADE");
    if (await openRefundOf(tx, cg, lb.id)) return abort("STATE_CONFLICT", "REFUND_IN_PROGRESS");
    // T1.6b1 M2 ▸ ตรวจชุดซ้ำใต้ล็อกการจอง+แถวผล (รวมช่วงพัก 24 ชม.): ร้านยื่น+ถอนเพื่อย้ายหลังงานอ่านหน้า ⇒ ไม่อยู่ในชุดแล้ว ⇒ raced ไม่ยื่นทับ ◂
    const still = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS "n" FROM "TripDepartureCancelOutcome" o JOIN "TripDeparture" d ON d."id" = o."departureId" AND d."tenantId" = o."tenantId"
        JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId"
      WHERE o."id" = ${o2.id} AND o."tenantId" = ${g.tenantId} AND ${defaultEligibleSql(now)}`;
    if (Number(still[0]?.n ?? 0) !== 1) return abort("STATE_CONFLICT");
    // §1.5 รุ่น n = จำนวนคำขอในช่วงกุญแจของงานต่อ (การจอง, รอบ) — คำขอที่ร้านยื่น/ยื่นใหม่ของ payTx ไม่อยู่ในช่วงนี้
    const prefix = defaultRefundKeyOf(lb.id, lb.departureId, 0).slice(0, -2); // `refund:<b>:sys:<งาน>:<d>:`
    const gens = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS "n" FROM "TripRefundRequest" WHERE "tenantId" = ${g.tenantId} AND "idempotencyKey" >= ${`${prefix}g`} AND "idempotencyKey" < ${`${prefix}h`}`;
    const n = Number(gens[0]?.n ?? 0);
    if (n >= DEFAULT_GEN_CAP) return abort("STATE_CONFLICT");
    const key = defaultRefundKeyOf(lb.id, lb.departureId, n);
    const f = await fileFullRefundInTx(tx, c, lb, { kind, reason, key, outcomeId: o2.id });
    const seq = await choiceSeqOf(tx, cg, lb.id);
    await emitMoney(tx, cg, [madeEvt(lb.id, lb.departureId, "REFUND", seq, "SYSTEM_DEFAULT", f.requestId)]);
    await auditTx(tx, sys, "trips.booking.cancel_choice", "TripBooking", lb.id, {
      choice: "REFUND", by: "SYSTEM_DEFAULT", job: DEFAULT_JOB, departureId: lb.departureId, refundRequestId: f.requestId, amountSatang: f.amountSatang, requestStatus: f.status, gen: n, seq, idemKeyHash: sha256hex(key),
    });
    return f.status === "APPROVED" ? "REFUND" : "QUOTED";
  });
  if (r.ok) return r.value;
  const why = r.details?.reason;
  if (r.code === "STATE_CONFLICT" && why !== "INTEGRITY") return "RACED";
  if (typeof why === "string" && DEFAULT_RACED_REASONS.includes(why)) return "RACED";
  return { failed: why === "INTEGRITY" || why === "OVER_REFUND" ? why : r.code };
}
// ═══════════════════════ §9 ข้อมูลจอ (อ่านอย่างเดียว) ═══════════════════════
/** ค่าของตัวกรองรายการการจอง (ผ่านช่อง `dep` ของ URL เดิม — หน้า/ชิปเดิมไม่ต้องเปลี่ยน) */
export const CANCEL_PENDING_DEP = "cancel:pending";
export const CANCEL_OVERDUE_DEP = "cancel:overdue";
/** คำขอที่อนุมัติแล้วยังไม่บันทึกโอนเกินกี่วัน ⇒ เตือนในร้าน (N5 · ไม่ใช่คำสัญญากับลูกค้า) */
export const TRANSFER_DUE_DAYS = 3;
const DAY_MS = 86_400_000;
export type DepartureCancelVM = {
  /** ก่อนยกเลิก: สรุปของกล่องยืนยัน (จำนวน = ค่าที่ต้องพิมพ์ยืนยัน) */
  confirm: { bookings: number; heldSatang: number; agency: number; noMoney: number; agencyRemitSatang: number };
  /** หลังร้านยกเลิก: การ์ดสถานะ · null = รอบไม่ได้ถูกยกเลิกทางนี้ */
  status: {
    kind: string; decideBy: string; pending: number; overdue: number; moved: number; refunding: number; refunded: number; noMoney: number; agencyHeld: number;
    /** TRIPS A1.5a4 ▸ แถวผล AGENCY_SETTLED (ร้านยกเลิกการจองเอเจนซี่แล้ว · ไม่นับเป็นรอใน recon) ◂ */
    agencySettled: number;
    /** H1 + T1.6b1 M6: จำนวนคำขอรออนุมัติ (REQUESTED/QUOTED) · อนุมัติแล้วรอโอน (APPROVED/EXECUTING/FAILED) — ถังเดียวกับยอดของ recon (reconBucketOf) · ยอดเงินอ่านจาก recon */
    awaitingApproval: number; approved: number;
    /** T1.6b1 §6.2: งานยื่นคืน/ปิดให้ · เลยกำหนดแต่งานไม่ยื่น (ต่อเหตุ) · อยู่ในช่วงพักหลังถอน/ปฏิเสธ · กระทบยอด (depCancelReconOf) */
    systemRefund: number; systemClosed: number; notFiled: Record<DepCancelNotFiled, number>; cooling: number; recon: DepCancelRecon;
    /** TRIPS A1.5a3b ▸ Σ netToShopSatang ของแถวผล AGENCY_MONEY_HELD (ยอดในสมุดเอเจนซี่ · ไม่ใช่เงินลูกค้า ⇒ ไม่อยู่ใน recon) ◂ */
    agencyLedgerSatang: number;
  } | null;
};
type SummaryRow = { n: number; held: number | bigint | null; agency: number; nomoney: number; remit: number | bigint | null };
type OutcomeStatRow = { choice: string; reqStatus: string | null; amount: number | null };
/** สรุปของรอบสำหรับแผงรอบ (กล่องยืนยัน + การ์ดสถานะ) — ดัชนี TripBooking (departureId) · TripDepartureCancelOutcome (departureId, bookingId) */
export async function departureCancelSummaryOf(db: Tx, g: { tenantId: string; unitId: string }, departureId: string, now: Date): Promise<DepartureCancelVM> {
  const [sum, dep] = await Promise.all([
    db.$queryRaw<SummaryRow[]>`
      SELECT count(*)::int AS "n", COALESCE(sum("paidSatang" - "refundedSatang"), 0)::bigint AS "held",
        (count(*) FILTER (WHERE "collectMode" = 'AGENT' OR "agentAccountId" IS NOT NULL))::int AS "agency",
        (count(*) FILTER (WHERE "paidSatang" - "refundedSatang" = 0))::int AS "nomoney",
        COALESCE(sum("netToShopSatang") FILTER (WHERE ${Prisma.raw(agentHoldsCustomerMoneySql())}), 0)::bigint AS "remit"
      FROM "TripBooking" WHERE "departureId" = ${departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('CONFIRMED', 'PART_PAID', 'PAID')`,
    db.$queryRaw<{ cancelKind: string | null; cancelDecideBy: Date | null }[]>`
      SELECT "cancelKind", "cancelDecideBy" FROM "TripDeparture" WHERE "id" = ${departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`,
  ]);
  const s = sum[0];
  const confirm = { bookings: Number(s?.n ?? 0), heldSatang: Number(s?.held ?? 0), agency: Number(s?.agency ?? 0), noMoney: Number(s?.nomoney ?? 0), agencyRemitSatang: Number(s?.remit ?? 0) };
  const d = dep[0];
  if (!d?.cancelKind || !d.cancelDecideBy) return { confirm, status: null };
  const rows = await db.$queryRaw<OutcomeStatRow[]>`
    SELECT o."choice", r."status" AS "reqStatus", r."amountSatang" AS "amount" FROM "TripDepartureCancelOutcome" o
    LEFT JOIN "TripRefundRequest" r ON r."id" = o."refundRequestId" AND r."tenantId" = o."tenantId"
    WHERE o."departureId" = ${departureId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}`;
  const decideBy = new Date(d.cancelDecideBy);
  const n = (f: (r: OutcomeStatRow) => boolean) => rows.filter(f).length;
  const refunding = rows.filter((r) => r.choice === "REFUND" && r.reqStatus !== "DONE");
  return {
    confirm,
    status: {
      kind: d.cancelKind,
      decideBy: decideBy.toISOString(),
      pending: n((r) => r.choice === "PENDING"),
      overdue: n((r) => r.choice === "PENDING" && now.getTime() > decideBy.getTime()),
      moved: n((r) => r.choice === "MOVED"),
      refunding: refunding.length,
      awaitingApproval: n((r) => reconBucketOf(r.choice, r.reqStatus) === "AWAITING"),
      approved: n((r) => reconBucketOf(r.choice, r.reqStatus) === "TRANSFER"),
      refunded: n((r) => r.choice === "REFUND" && r.reqStatus === "DONE"),
      noMoney: n((r) => r.choice === "NO_MONEY"),
      agencyHeld: n((r) => r.choice === "AGENCY_MONEY_HELD"),
      agencySettled: n((r) => r.choice === "AGENCY_SETTLED"), // TRIPS A1.5a4 ◂
      ...(await systemStatusOf(db, g, departureId, now)),
    },
  };
}
export type DepCancelNotFiled = "AGENCY_HELD" | "CURRENCY" | "OPEN_REFUND" | "CAP" | "ANOMALY";
type SystemStatRow = { bookingId: string; choice: string; by: string; reqStatus: string | null; amount: number | null; held: number; nf: string | null; remit: number; collectMode: string };
/**
 * T1.6b1 §6.2 ▸ ส่วนของงานเลยเส้นตายบนการ์ดรอบ (คิวรีเพิ่ม 2): แถวผล + การจอง + คำขอ + เหตุที่งานไม่ยื่น ณ เวลาเปิดจอ (defaultEligibleSql "held") ·
 * ยอดที่ย้าย = Σ after.amountSatang ของ audit cancel_choice MOVE ที่ after.departureId = รอบนี้ (ข้อยกเว้น N2 ที่ใบระบุ · AuditLog_action_idx)
 */
async function systemStatusOf(db: Tx, g: { tenantId: string; unitId: string }, departureId: string, now: Date) {
  const rows = await db.$queryRaw<SystemStatRow[]>`
    SELECT o."bookingId", o."choice", o."by", r."status" AS "reqStatus", r."amountSatang" AS "amount", (b."paidSatang" - b."refundedSatang")::int AS "held", b."netToShopSatang" AS "remit", b."collectMode", ${defaultEligibleSql(now, "held")} AS "nf"
    FROM "TripDepartureCancelOutcome" o JOIN "TripDeparture" d ON d."id" = o."departureId" AND d."tenantId" = o."tenantId"
    JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId"
    LEFT JOIN "TripRefundRequest" r ON r."id" = o."refundRequestId" AND r."tenantId" = o."tenantId"
    WHERE o."departureId" = ${departureId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}`;
  const moved = await db.$queryRaw<{ bookingId: string; n: number }[]>`
    SELECT "targetId" AS "bookingId", COALESCE(sum(("after"->>'amountSatang')::int), 0)::int AS "n" FROM "AuditLog"
    WHERE "tenantId" = ${g.tenantId} AND "action" = 'trips.booking.cancel_choice' AND "after"->>'choice' = 'MOVE' AND "after"->>'departureId' = ${departureId} GROUP BY "targetId"`;
  const movedOf = new Map(moved.map((m) => [m.bookingId, Number(m.n)]));
  const nf = (k: string) => rows.filter((r) => r.nf === k).length;
  return {
    systemRefund: rows.filter((r) => r.choice === "REFUND" && r.by === "SYSTEM_DEFAULT").length,
    systemClosed: rows.filter((r) => r.choice === "NO_MONEY" && r.by === "SYSTEM_DEFAULT").length,
    notFiled: { AGENCY_HELD: nf("AGENCY_HELD"), CURRENCY: nf("CURRENCY"), OPEN_REFUND: nf("OPEN_REFUND"), CAP: nf("CAP"), ANOMALY: nf("ANOMALY") },
    cooling: nf("COOLING"),
    agencyLedgerSatang: rows.filter((r) => r.choice === "AGENCY_MONEY_HELD" && agentHoldsCustomerMoney(r)).reduce((a, r) => a + Number(r.remit), 0), // TRIPS A1.5a3b ◂
    recon: depCancelReconOf(rows.map((r) => ({
      choice: r.choice,
      heldSatang: Number(r.held),
      request: r.reqStatus ? { status: r.reqStatus, amountSatang: Number(r.amount ?? 0) } : null,
      movedSatang: r.choice === "MOVED" ? (movedOf.get(r.bookingId) ?? 0) : 0,
      review: r.nf === "ANOMALY", // r4 Q1 ▸ ANOMALY อยู่ในถัง "ต้องตรวจ" ไม่หายจากยอดรวม ◂
    }))),
  };
}
export type BookingCancelChoiceVM = {
  departureId: string;
  choice: string;
  overdue: boolean;
  decideBy: string;
  moneySatang: number;
  version: number;
  canRefund: boolean;
  canClose: boolean;
  /** ต้องใส่เหตุผล (การจองของเอเจนซี่) */
  reasonRequired: boolean;
  /** H1: อนุมัติคำขอ QUOTED (trips.refund.approve) · บันทึกโอนคืนของคำขอ APPROVED (trips.refund.execute) — action เดิม */
  canApprove: boolean;
  canExecute: boolean;
  refund: { requestId: string; status: string; amountSatang: number; transferDue: boolean } | null;
  /** T1.6a2: ย้ายรอบ (booking.edit · MOVE_DATE ∈ cancelOptions · แถวผล PENDING · ไม่ใช่เอเจนซี่ที่มีเงิน) · priceSatang = ราคารอบปลายทางตามจำนวนคนเดิม ไม่รวมของเสริม (null = เทียบไม่ได้ · A9) */
  move: { targets: { id: string; localDate: string; startsAt: string; free: number; priceSatang: number | null }[]; payableSatang: number; agency: boolean; noWindow: boolean; cancelledAt: string | null } | null; // noWindow (D7) = snapshot ไม่มี X16 ⇒ ย้ายในระบบไม่ได้ · cancelledAt (F4) = เวลาที่ร้านยกเลิกรอบ (ขอบล่างของ consentAt)
  /** T1.6b1 §6.1: ผู้บันทึกทางออก · ถอนคำขอคืนเพื่อย้ายรอบได้ (§4 · refund.request ∧ refund.approve) · สิ้นช่วงพัก (ISO · เฉพาะแถวผล PENDING · null = ไม่อยู่ในช่วงพัก) */
  by: "STAFF" | "SYSTEM_DEFAULT";
  canWithdrawForMove: boolean;
  coolingUntil: string | null;
  /** r4 Q1: งานจัดการจองนี้เป็น ANOMALY (defaultEligibleSql "held" · เลยกำหนดเท่านั้น) ⇒ ลิ้นชักเตือน ไม่เสนอทางออก · Q3: เหตุที่คำขอซึ่งระบบยื่นต้องให้คนอนุมัติ (QUOTED · by SYSTEM_DEFAULT) */
  anomaly: boolean;
  quotedWhy: ("LATE_MONEY" | "OVER_SALE")[];
};
/** T1.6a2 ▸ ตัวโหลดรอบปลายทางของลิ้นชัก (A8 A9): ปลายทางที่ย้ายได้ (moveTargetsOf · problem = null) + ราคารอบปลายทางเทียบ (ยอดการจองคงเดิม · N6) ◂ */
async function moveOptionsOf(db: Tx, g: { tenantId: string; unitId: string; actorUserId?: string }, bookingId: string, now: Date): Promise<BookingCancelChoiceVM["move"]> {
  const unit = (await db.$queryRaw<{ tz: string | null }[]>`SELECT "settings"->>'timezone' AS "tz" FROM "BusinessUnit" WHERE "id" = ${g.unitId} AND "tenantId" = ${g.tenantId}`)[0];
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: normalizeTimezone(unit?.tz ?? null) };
  const b = await readMoneyBooking(db, cg, bookingId);
  const src = b ? await moveSourceOf(db, cg, b) : null;
  if (!b || !src) return null;
  if (src.x16 === null) return { targets: [], payableSatang: payableOfSnapshot(b.policySnapshot) ?? 0, agency: isAgency(b), noWindow: true, cancelledAt: src.cancelledAt?.toISOString() ?? null }; // D7 ▸ ลิ้นชักบอกเหตุแทนปุ่ม ◂
  const targets = (await moveTargetsOf(db, cg, src.s, src.x16, now)).filter((t) => t.problem === null);
  const items = await db.$queryRaw<{ kind: string; paxTypeId: string | null; tripUnitId: string | null; qty: number }[]>`
    SELECT "kind", "paxTypeId", "tripUnitId", "qty" FROM "TripBookingItem" WHERE "bookingId" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "active"`;
  const byPax = new Map<string, number>();
  for (const i of items) if (i.kind === "SEAT" && i.paxTypeId) byPax.set(i.paxTypeId, (byPax.get(i.paxTypeId) ?? 0) + i.qty);
  const pax = [...byPax].map(([paxTypeId, qty]) => ({ paxTypeId, qty }));
  const priceable = !!g.actorUserId && pax.length > 0 && !items.some((i) => i.tripUnitId !== null || i.kind === "BERTH" || i.kind === "CABIN");
  const sc = { tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: g.actorUserId ?? "" }, now };
  const priced = await Promise.all(targets.map(async ({ facts: t }) => {
    const q = priceable ? await quoteTrips(sc, { lines: [{ productKind: "TRIP", unitId: g.unitId, productId: b.productId, slotId: t.id, ...(src.s.optionId ? { optionId: src.s.optionId } : {}), pax }] }) : null;
    return { id: t.id, localDate: t.localDate, startsAt: t.startsAt.toISOString(), free: t.free, priceSatang: q?.ok ? q.value.totals.payable.satang : null };
  }));
  return { targets: priced, payableSatang: payableOfSnapshot(b.policySnapshot) ?? 0, agency: isAgency(b), noWindow: false, cancelledAt: src.cancelledAt?.toISOString() ?? null };
}
/** T1.6b1 M5 ▸ ย้ายได้จริงตอนนี้: snapshot มี X16 ∧ มีรอบปลายทางในหน้าต่างที่ย้ายได้ (moveTargetsOf · problem = null — ตัวเดียวกับฟอร์มย้าย) ◂ */
async function movableNow(db: Tx, g: { tenantId: string; unitId: string }, bookingId: string, now: Date): Promise<boolean> {
  const unit = (await db.$queryRaw<{ tz: string | null }[]>`SELECT "settings"->>'timezone' AS "tz" FROM "BusinessUnit" WHERE "id" = ${g.unitId} AND "tenantId" = ${g.tenantId}`)[0];
  const cg: CGate = { tenantId: g.tenantId, unitId: g.unitId, tz: normalizeTimezone(unit?.tz ?? null) };
  const b = await readMoneyBooking(db, cg, bookingId);
  const src = b ? await moveSourceOf(db, cg, b) : null;
  if (!src || src.x16 === null) return false;
  return (await moveTargetsOf(db, cg, src.s, src.x16, now)).some((t) => t.problem === null);
}
/** ทางออกของการจองบนรอบที่ร้านยกเลิก (ลิ้นชัก) · null = ไม่อยู่ในรอบที่ร้านยกเลิก */
export async function bookingCancelChoiceOf(
  db: Tx,
  g: { tenantId: string; unitId: string; actorUserId?: string; can?: (action: string) => boolean }, // T1.6a2 ▸ ผู้เรียก (booking-screens) ส่ง gate ของหน่วยทั้งก้อน — can/actorUserId ใช้กับปุ่มย้าย (booking.edit) ◂
  b: { id: string; departureId: string; version: number; paidSatang: number; refundedSatang: number; collectMode: string; agentAccountId: string | null },
  now: Date,
  can: { refund: boolean; close: boolean; approve?: boolean; execute?: boolean },
): Promise<BookingCancelChoiceVM | null> {
  const rows = await db.$queryRaw<{ choice: string; decideBy: Date | null; reqId: string | null; reqStatus: string | null; amount: number | null; approvedAt: string | null; options: unknown }[]>`
    SELECT o."choice", d."cancelDecideBy" AS "decideBy", r."id" AS "reqId", r."status" AS "reqStatus", r."amountSatang" AS "amount",
      d."cancelOptions" AS "options",
      ${defaultEligibleSql(now, "held")} AS "nf", b."policySnapshot" AS "snap",
      o."by" AS "by", (SELECT max(x."updatedAt") FROM "TripRefundRequest" x WHERE x."bookingId" = o."bookingId" AND x."tenantId" = o."tenantId" AND x."computed"->>'path' = 'DEPARTURE_CANCEL' AND x."status" IN ('WITHDRAWN', 'REJECTED')) AS "closedAt",
      (SELECT min(x."computed"->>'approvedAt') FROM "TripRefundRequest" x WHERE x."bookingId" = o."bookingId" AND x."tenantId" = o."tenantId" AND x."computed"->>'path' = 'DEPARTURE_CANCEL') AS "approvedAt"
    FROM "TripDepartureCancelOutcome" o JOIN "TripDeparture" d ON d."id" = o."departureId" AND d."tenantId" = o."tenantId"
    JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId"
    LEFT JOIN "TripRefundRequest" r ON r."id" = o."refundRequestId" AND r."tenantId" = o."tenantId"
    WHERE o."bookingId" = ${b.id} AND o."departureId" = ${b.departureId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId} AND d."cancelKind" IS NOT NULL LIMIT 1`;
  const o = rows[0];
  if (!o?.decideBy) return null;
  const decideBy = new Date(o.decideBy);
  const money = b.paidSatang - b.refundedSatang;
  const agency = isAgency(b);
  const pending = o.choice === "PENDING";
  const approvedAt = o.approvedAt ? Date.parse(o.approvedAt) : NaN;
  const canMove = pending && Array.isArray(o.options) && o.options.includes("MOVE_DATE") && g.can?.(P_EDIT) === true && !(agency && money > 0);
  // T1.6b1 §4 §6.1 ▸ ช่องที่เพิ่มในคิวรีเดียวกัน (by · closedAt = คำขอติดป้ายที่ถูกถอน/ปฏิเสธล่าสุด) ◂
  const ext = o as typeof o & { by: string; closedAt: Date | null; nf: string | null; snap: unknown };
  // r4 Q3 ▸ เหตุของ QUOTED ตามด่านของ fileFullRefundInTx: เงินเข้าหลังร้านยกเลิกรอบ · ยอดคืนเกินยอดขายของ snapshot ◂
  const sysQuoted = o.choice === "REFUND" && o.reqStatus === "QUOTED" && ext.by === "SYSTEM_DEFAULT";
  const overSale = sysQuoted && Number(o.amount ?? 0) > (payableOfSnapshot(ext.snap) ?? 0);
  const lateMoney = sysQuoted && (await receivedAfterCancelOf(db, g, b.id, b.departureId));
  const coolEnd = pending && ext.closedAt ? new Date(ext.closedAt).getTime() + DEFAULT_COOLDOWN_MS : Number.NaN;
  const withdrawable = o.choice === "REFUND" && (o.reqStatus === "QUOTED" || o.reqStatus === "APPROVED") && Array.isArray(o.options) && o.options.includes("MOVE_DATE");
  return {
    by: ext.by === "SYSTEM_DEFAULT" ? "SYSTEM_DEFAULT" : "STAFF",
    canWithdrawForMove: withdrawable && !agency && can.refund && can.approve === true && g.can?.(P_EDIT) === true && (await movableNow(db, g, b.id, now)), // T1.6b1 M5 ▸ ย้ายได้จริง ◂
    coolingUntil: coolEnd > now.getTime() ? new Date(coolEnd).toISOString() : null,
    anomaly: ext.nf === "ANOMALY",
    quotedWhy: [...(lateMoney ? ["LATE_MONEY" as const] : []), ...(overSale ? ["OVER_SALE" as const] : [])],
    departureId: b.departureId,
    choice: o.choice,
    overdue: pending && now.getTime() > decideBy.getTime(),
    decideBy: decideBy.toISOString(),
    moneySatang: money,
    version: b.version,
    canRefund: pending && money > 0 && !agency && can.refund,
    canClose: pending && money === 0 && can.close,
    reasonRequired: agency,
    canApprove: o.choice === "REFUND" && o.reqStatus === "QUOTED" && can.approve === true,
    canExecute: o.choice === "REFUND" && o.reqStatus === "APPROVED" && can.execute === true,
    refund: o.reqId
      ? { requestId: o.reqId, status: String(o.reqStatus), amountSatang: Number(o.amount ?? 0), transferDue: o.reqStatus === "APPROVED" && Number.isFinite(approvedAt) && now.getTime() - approvedAt > TRANSFER_DUE_DAYS * DAY_MS }
      : null,
    move: canMove ? await moveOptionsOf(db, g, b.id, now) : null,
  };
}
// ── /T1.6a1 cancel-departure ──
