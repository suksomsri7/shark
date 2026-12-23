// ─────────────────────────────────────────────────────────────
// trips/supplier-booking.ts — คำตอบของผู้ให้บริการต่อการจอง: ตอบทางลิงก์ · ร้านบันทึกแทน · ส่งรอบใหม่ · RUN TRIPS S1.2 a2b · ระดับเต็ม (เงิน/ที่นั่ง)
// ใบ ledger/trips-briefs/S1.2-current.md §2 §3 §7
//
// 🔴 ลำดับล็อก: 1a รอบ → อ่านคำขอซ้ำ (ไม่ล็อก) → 2a ที่ถือ → 2b การจอง FOR UPDATE + CAS → 2d งวด/โค้ดส่วนลด → 2g คำขอ (CAS ตัดสินสุดท้าย) → 2h
//    ห้ามแตะชั้นใดก่อน 1a · แพ้ที่ 2g (งานหมดเวลา/ลิงก์ใหม่ที่แตะ 2g อย่างเดียว) ⇒ rollback ทั้งก้อน การจองคง PENDING
// 🔴 ผู้กระทำมาจากฟังก์ชันที่เรียก ไม่รับจากอินพุต: ลิงก์ = SUPPLIER_LINK/SYSTEM · ร้าน = STAFF (สิทธิ์ตรวจในนี้จาก membership)
// 🔴 ไม่ล็อก/ไม่ตรวจสินค้า · ผู้ให้บริการถูกเก็บ · รอบปิดรับ · เวลาปิดรับ (NQ4 — รับคำขอไปแล้วต้องตอบได้) · ไม่มีสาขาเงินใหม่: ยืนยันแล้วเข้าเส้นจ่ายเดิม
// 🔴 ไม่ส่งออกทาง trips/index.ts · trips/public.ts · ผลปฏิเสธเป็นรหัส ไม่มีข้อความ (a4/b1 แปล) · ชื่อผู้ตอบ/หมายเหตุ/เลขอ้างอิงอยู่ในแถวคำขอเท่านั้น
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import type { SellActor, SellCtx } from "@/lib/core/sellable";
import {
  SUPPLIER_DECLINE_REASONS,
  SUPPLIER_REQUEST_LIMITS,
  SupplierRequestError,
  casRequestInTx,
  reopenRequestInTx,
  type SupplierRequestErrorCode,
  type SupplierRequestStatus,
} from "@/lib/modules/supplier";
import { auditBooking, emitBooking, optionalPolicies, runTripsTx, transitionBookingInTx, tripsSafely } from "./booking";
import { dueNowOfSnapshot, type SnapshotShape } from "./booking-core";
import { ID, convertHoldForBookingInTx, lockDeparture, releaseHoldForBookingInTx, type DepRow, type Gate, type Tx } from "./capacity";
import { supplierPayUntilOf, supplierWindowFor } from "./capacity-core";
import { gateOf, loadCapacityPolicies, unitClient } from "./capacity-service";
import { gateAll } from "./cancel-departure";
import { deferTripDuesInTx, lockMoneyBookingInTx, payableOfSnapshot, type MoneyBooking } from "./money";
import { releasePromoInTx } from "./promo";
import type { TripCtx, TripOpts } from "./resources";

export type SupplierAnswerCode = Exclude<SupplierRequestErrorCode, "DUPLICATE" | "SERVER_KEY_MISSING"> | "FORBIDDEN" | "SUPPLIER_TOO_LATE" | "BUSY";
export type SupplierAnswerFail = { ok: false; code: SupplierAnswerCode; details?: Record<string, unknown> };
type Result<T> = { ok: true; value: T } | SupplierAnswerFail;
export type SupplierAnswerValue = { requestId: string; bookingId: string; requestStatus: SupplierRequestStatus; requestVersion: number; bookingStatus: string; payUntil: string | null; replayed: boolean };
export type SupplierResendValue = { requestId: string; bookingId: string; round: number; requestVersion: number; respondBy: string; holdUntil: string };

const P_ANSWER = "trips.booking.approve";
const JOB = "trips.supplier.respond";
const DECLINED_REASON = "SUPPLIER_DECLINED";

// ═══════════════ อินพุต (ตรวจก่อนแตะฐาน · แกนคำขอตรวจซ้ำที่ 2g) ═══════════════
const text = (max: number) => z.string().trim().refine((s) => [...s].length <= max);
const VERSION = z.number().int().min(0).max(2_147_483_647);
const answerShape = {
  answer: z.enum(["CONFIRM", "DECLINE"]),
  name: text(SUPPLIER_REQUEST_LIMITS.nameMax).min(1),
  reference: text(SUPPLIER_REQUEST_LIMITS.referenceMax).nullish(),
  reason: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.enum(SUPPLIER_DECLINE_REASONS).nullish()), // ช่องว่างจากฟอร์ม = ไม่ส่ง
  note: text(SUPPLIER_REQUEST_LIMITS.noteMax).nullish(),
  expectedVersion: VERSION,
};
/** ปฏิเสธต้องมีเหตุ · ยืนยันห้ามมีเหตุปฏิเสธ (ขัดกันเอง) */
const reasonFits = (v: { answer: string; reason?: unknown }) => (v.answer === "DECLINE") === Boolean(v.reason);
const linkInput = z.strictObject(answerShape).refine(reasonFits, { path: ["reason"] });
const staffInput = z.strictObject({ unitId: ID, requestId: ID, ...answerShape, note: text(SUPPLIER_REQUEST_LIMITS.noteMax).min(1) }).refine(reasonFits, { path: ["reason"] });
const resendInput = z.strictObject({ unitId: ID, requestId: ID, expectedVersion: VERSION });
type Answer = z.infer<typeof linkInput>;

// ═══════════════ ผลปฏิเสธ ═══════════════
const fail = (code: SupplierAnswerCode, details?: Record<string, unknown>): SupplierAnswerFail => ({ ok: false, code, ...(details ? { details } : {}) });
const invalid = (e: z.ZodError): SupplierAnswerFail => fail("INVALID", { fields: [...new Set(e.issues.map((i) => i.path.join(".")))].slice(0, 8) });
/** โยนในธุรกรรมเพื่อ rollback ทั้งก้อน แล้วแปลงกลับนอกธุรกรรม */
class AnswerAbort extends Error {
  constructor(readonly fail: SupplierAnswerFail) {
    super(fail.code);
  }
}
const abort = (code: SupplierAnswerCode, details?: Record<string, unknown>): never => {
  throw new AnswerAbort(fail(code, details));
};
const nowOf = (opts?: TripOpts): Date | null => {
  const n = opts?.now ?? new Date();
  return n instanceof Date && Number.isFinite(n.getTime()) ? n : null;
};
/** error ที่ไม่คาดคิด ⇒ บันทึก ops (ไม่มีข้อมูลบุคคล) + BUSY แบบเดียวกับบริการการจอง */
async function guarded<T>(where: string, ctx: unknown, fn: () => Promise<Result<T>>): Promise<Result<T>> {
  const r = await tripsSafely(where, ctx, async () => ({ ok: true as const, value: await fn() }));
  return r.ok ? r.value : fail("BUSY", r.details);
}
/** ธุรกรรมเดียว (40P01 ลองใหม่ด้วย runTripsTx) · ที่ถือหลุดระหว่างทาง = คำขอปิดแล้วในสายตาผู้ตอบ */
async function txOf<T>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<Result<T>> {
  try {
    const r = await runTripsTx(g, fn);
    if (r.ok) return r;
    if (r.code === "HOLD_EXPIRED" || r.code === "HOLD_NOT_FOUND") return fail("REQUEST_CLOSED");
    return r.code === "BUSY" || r.code === "NOT_FOUND" ? fail(r.code) : fail("STATE_CONFLICT", r.details);
  } catch (e) {
    if (e instanceof AnswerAbort) return e.fail;
    if (e instanceof SupplierRequestError && e.code !== "DUPLICATE" && e.code !== "SERVER_KEY_MISSING") return fail(e.code, e.details);
    throw e;
  }
}

// ═══════════════ คำขอ + การจอง + ที่ถือ (คำสั่งเดียว · ไม่ล็อก) ═══════════════
type Row = {
  requestId: string; bookingId: string; status: SupplierRequestStatus; version: number; round: number; respondBy: Date; payHours: number; respondedVia: string | null;
  bookingStatus: string; departureId: string; channel: string; payMethod: string; holdId: string | null; holdStatus: string | null; holdExpiresAt: Date | null;
};
async function readRow(db: Tx, g: Gate, requestId: string): Promise<Row | null> {
  const rows = await db.$queryRaw<Row[]>`
    SELECT r."id" AS "requestId", r."bookingId", r."status", r."version", r."round", r."respondBy", r."payHours", r."respondedVia",
      b."status" AS "bookingStatus", b."departureId", b."channel", b."payMethod", h."id" AS "holdId", h."status" AS "holdStatus", h."expiresAt" AS "holdExpiresAt"
    FROM "TripSupplierRequest" r
      JOIN "TripBooking" b ON b."id" = r."bookingId" AND b."tenantId" = r."tenantId" AND b."unitId" = r."unitId"
      LEFT JOIN LATERAL (
        SELECT "id", "status", "expiresAt" FROM "TripHold" WHERE "bookingId" = b."id" AND "tenantId" = b."tenantId" AND "unitId" = b."unitId" ORDER BY ("status" = 'ACTIVE') DESC, "createdAt" DESC LIMIT 1
      ) h ON true
    WHERE r."id" = ${requestId} AND r."tenantId" = ${g.tenantId} AND r."unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
/** 1a แล้วอ่านซ้ำ: ทุกเส้นที่ทำให้การจอง/ที่ถือหลุดถือ 1a ⇒ แถวนี้นิ่งจนจบธุรกรรม (เหลือ 2g เดี่ยว ๆ ให้ CAS ตัดสิน) */
async function lockAndRead(tx: Tx, g: Gate, r0: Row): Promise<{ dep: DepRow; row: Row }> {
  const dep = await lockDeparture(tx, g, r0.departureId);
  const row = dep && (await readRow(tx, g, r0.requestId));
  if (!dep || !row) return abort("NOT_FOUND");
  if (row.departureId !== dep.id) return abort("STATE_CONFLICT");
  return { dep, row };
}
/** การจองยังรอคำตอบ และที่ถือยังไม่หมดเวลา (แม้ตัวกวาดยังไม่รัน) — คืน id ที่ถือ */
const waitingHoldOf = (r: Row, now: Date): string | null =>
  r.bookingStatus === "PENDING" && r.holdId && r.holdStatus === "ACTIVE" && r.holdExpiresAt && new Date(r.holdExpiresAt).getTime() > now.getTime() ? r.holdId : null;
const staleOf = (r: Row, expectedVersion: number): SupplierAnswerFail | null => (r.version === expectedVersion ? null : fail("STATE_CONFLICT", { current: r.status, version: r.version }));

// ═══════════════ ตอบ ═══════════════
type By = { via: "LINK" | "STAFF"; actor: SellActor; userId: string | null };
/** ผลที่ตัดสินได้จากแถว: กดซ้ำคำตอบเดิมทางเดิม ⇒ ผลเดิม · ตอบ/ปิด/หมดเวลาแล้ว ⇒ เหตุ · null = ยังตอบได้ */
function settledOf(r: Row, a: Answer, by: By, now: Date): Result<SupplierAnswerValue> | null {
  const link = by.via === "LINK";
  if (r.status === "CONFIRMED" || r.status === "DECLINED") {
    if (r.status !== (a.answer === "CONFIRM" ? "CONFIRMED" : "DECLINED") || r.respondedVia !== by.via) return fail("ALREADY_ANSWERED", { current: r.status });
    const payUntil = r.bookingStatus === "HOLD" && r.holdExpiresAt ? new Date(r.holdExpiresAt).toISOString() : null;
    return { ok: true, value: { requestId: r.requestId, bookingId: r.bookingId, requestStatus: r.status, requestVersion: r.version, bookingStatus: r.bookingStatus, payUntil, replayed: true } };
  }
  if (r.status === "CANCELLED") return fail("REQUEST_CLOSED", { current: r.status });
  if (link && (r.status === "EXPIRED" || now.getTime() >= new Date(r.respondBy).getTime())) return fail("REQUEST_EXPIRED", { current: r.status });
  if (!waitingHoldOf(r, now)) return fail("REQUEST_CLOSED", { current: r.status });
  return staleOf(r, a.expectedVersion);
}
async function answerCore(g: Gate, requestId: string, a: Answer, by: By, now: Date): Promise<Result<SupplierAnswerValue>> {
  const r0 = await readRow(unitClient(g), g, requestId);
  if (!r0) return fail("NOT_FOUND");
  const early = settledOf(r0, a, by, now);
  if (early) return early;
  const sc: SellCtx = { tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor: by.actor, now };
  const confirm = a.answer === "CONFIRM";
  const policies = confirm ? undefined : await optionalPolicies(sc, r0.departureId); // ค่าตั้งใช้เสนอที่ที่คืนให้รายการรอเท่านั้น (นอก tx)
  const r = await txOf(g, async (tx): Promise<Result<SupplierAnswerValue>> => {
    const { dep, row } = await lockAndRead(tx, g, r0);
    const done = settledOf(row, a, by, now);
    if (done) return done; // ยังไม่ได้เขียนอะไร
    const holdId = waitingHoldOf(row, now) ?? abort("REQUEST_CLOSED");
    const b = confirm ? await confirmBooking(tx, sc, g, row, dep, holdId, now) : await declineBooking(tx, sc, g, row, holdId, policies);
    // 2g ตัดสินสุดท้าย (งานหมดเวลา/ลิงก์ใหม่แทรกได้ถึงตรงนี้) — แพ้ ⇒ โยน ⇒ rollback ทั้งก้อน
    const q = await casRequestInTx(tx, g, {
      requestId: row.requestId,
      actor: by.via === "LINK" ? "SUPPLIER_LINK" : "STAFF",
      to: confirm ? "CONFIRMED" : "DECLINED",
      expectedVersion: a.expectedVersion,
      now,
      response: { name: a.name, reference: a.reference, reason: a.reason, note: a.note, userId: by.userId },
    });
    if (q.bookingId !== b.row.id) return abort("STATE_CONFLICT");
    // 2h
    if (b.status !== "HOLD") {
      await emitBooking(tx, g, b.status === "CONFIRMED" ? "trips.booking.confirmed" : "trips.booking.cancelled", b.row.id, { id: b.row.id, departureId: b.row.departureId, status: b.status, channel: b.row.channel, amountSatang: payableOfSnapshot(b.row.policySnapshot) ?? 0 });
    }
    await auditBooking(tx, { tenantId: g.tenantId, unitId: g.unitId, actor: by.actor }, "trips.supplier.respond", b.row.id, { answer: a.answer, status: b.status, requestId: q.requestId, round: q.round, by: by.via === "LINK" ? "SUPPLIER" : "STAFF" });
    return { ok: true, value: { requestId: q.requestId, bookingId: b.row.id, requestStatus: q.status, requestVersion: q.version, bookingStatus: b.status, payUntil: b.status === "HOLD" ? b.payUntil : null, replayed: false } };
  });
  return r.ok ? r.value : r;
}
/** 2b: รุ่นใต้ล็อก (งานลบข้อมูลบุคคลขยับรุ่นได้โดยไม่ถือ 1a) — ต้องยัง PENDING */
async function lockPending(tx: Tx, g: Gate, bookingId: string): Promise<MoneyBooking> {
  const b = await lockMoneyBookingInTx(tx, g, bookingId);
  return b?.status === "PENDING" ? b : abort("REQUEST_CLOSED");
}
type Settled = { row: MoneyBooking; status: "HOLD" | "CONFIRMED" | "CANCELLED"; payUntil: string | null };
/** ยืนยัน: ที่ถือ → รอจ่ายถึง payUntil (จ่ายทีหลัง/ยอดตอนจอง 0 ⇒ แปลงขายเลย) → การจอง → เลื่อนงวด */
async function confirmBooking(tx: Tx, sc: SellCtx, g: Gate, r: Row, dep: DepRow, holdId: string, now: Date): Promise<Settled> {
  const until = supplierPayUntilOf({ now, startsAt: new Date(dep.startsAt), payHours: r.payHours }) ?? abort("SUPPLIER_TOO_LATE"); // ชั่วโมงจากแถวคำขอ ไม่ใช่ค่าตั้งสด
  const held = await tx.$queryRaw<{ schedule: unknown }[]>`
    UPDATE "TripHold" h SET "purpose" = 'PAYMENT', "expiresAt" = ${until.toISOString()}::timestamp, "updatedAt" = now()
    FROM "TripBooking" b
    WHERE h."id" = ${holdId} AND h."tenantId" = ${g.tenantId} AND h."unitId" = ${g.unitId} AND h."status" = 'ACTIVE' AND h."purpose" = 'SUPPLIER_REQUEST' AND h."expiresAt" > ${now.toISOString()}::timestamp
      AND b."id" = h."bookingId" AND b."tenantId" = h."tenantId"
    RETURNING b."policySnapshot"->'paymentSchedule' AS "schedule"`;
  const schedule = held[0] ? held[0].schedule : abort("REQUEST_CLOSED");
  if (!Array.isArray(schedule)) return abort("STATE_CONFLICT", { reason: "SNAPSHOT_INVALID" });
  const status = r.payMethod === "PAY_LATER" || dueNowOfSnapshot({ paymentSchedule: schedule as SnapshotShape["paymentSchedule"] }) === 0 ? "CONFIRMED" : "HOLD";
  if (status === "CONFIRMED") await convertHoldForBookingInTx(tx, sc, { holdId }, r.bookingId);
  const b = await lockPending(tx, g, r.bookingId);
  await transitionBookingInTx(tx, sc, { bookingId: b.id, from: "PENDING", to: status, expectedVersion: b.version });
  await deferTripDuesInTx(tx, g, b.id, until);
  return { row: b, status, payUntil: until.toISOString() };
}
/** ปฏิเสธ: คืนที่นั่ง → การจอง CANCELLED → คืนโค้ด — ลำดับเดียวกับยกเลิกก่อนจ่าย (booking.ts cancelUnpaidInTx) แต่ผู้ปิดคำขอคือ CAS → DECLINED ไม่ใช่ตัวปิดรวม */
async function declineBooking(tx: Tx, sc: SellCtx, g: Gate, r: Row, holdId: string, policies: Awaited<ReturnType<typeof optionalPolicies>>): Promise<Settled> {
  await releaseHoldForBookingInTx(tx, sc, { holdId, reason: DECLINED_REASON }, policies, r.bookingId);
  const b = await lockPending(tx, g, r.bookingId);
  await transitionBookingInTx(tx, sc, { bookingId: b.id, from: "PENDING", to: "CANCELLED", expectedVersion: b.version, reason: DECLINED_REASON });
  await releasePromoInTx(tx, sc, { bookingId: b.id });
  return { row: b, status: "CANCELLED", payUntil: null };
}

/** ผู้ถือลิงก์ตอบ — 🔴 ผู้เรียก (a4) ตรวจ token ก่อน และ ref/expectedVersion ต้องมาจากการอ่านครั้งเดียวกับที่ตรวจ token */
export async function respondSupplierRequestByLink(ref: { tenantId: string; unitId: string; requestId: string }, input: unknown, opts?: TripOpts): Promise<Result<SupplierAnswerValue>> {
  return guarded("respondSupplierRequestByLink", ref, async () => {
    const p = linkInput.safeParse(input);
    if (!p.success) return invalid(p.error);
    const now = nowOf(opts);
    if (!now) return fail("INVALID", { fields: ["now"] });
    const g = await gateOf(ref);
    return g ? answerCore(g, ref.requestId, p.data, { via: "LINK", actor: { kind: "SYSTEM", job: JOB }, userId: null }, now) : fail("NOT_FOUND");
  });
}
/** สิทธิ์ของร้าน (สมาชิกภาพสด · หน่วยอื่น/ร้านอื่น ⇒ NOT_FOUND) */
async function staffGate(ctx: TripCtx, input: unknown): Promise<Gate | SupplierAnswerFail> {
  const g = await gateAll(ctx, typeof input === "object" && input !== null ? (input as Record<string, unknown>).unitId : undefined, [P_ANSWER]);
  if (!("ok" in g)) return g;
  return g.code === "NOT_FOUND" || g.code === "FORBIDDEN" ? fail(g.code) : fail("INVALID", g.details);
}
/** ร้านบันทึกคำตอบแทนหลังติดต่อผู้ให้บริการ (`note` = หลักฐาน บังคับ) — ทำได้แม้เลยเวลาตอบ จนที่ถือหมด */
export async function recordSupplierAnswer(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<Result<SupplierAnswerValue>> {
  return guarded("recordSupplierAnswer", ctx, async () => {
    const g = await staffGate(ctx, input);
    if ("ok" in g) return g;
    const p = staffInput.safeParse(input);
    if (!p.success) return invalid(p.error);
    const now = nowOf(opts);
    if (!now) return fail("INVALID", { fields: ["now"] });
    return answerCore(g, p.data.requestId, p.data, { via: "STAFF", actor: { kind: "STAFF", userId: ctx.actorUserId }, userId: ctx.actorUserId }, now);
  });
}

// ═══════════════ ส่งรอบใหม่ (EXPIRED → DRAFT · ลิงก์เดิม) ═══════════════
function resendRefusal(r: Row, expectedVersion: number, now: Date): SupplierAnswerFail | null {
  if (r.status === "CONFIRMED" || r.status === "DECLINED") return fail("ALREADY_ANSWERED", { current: r.status });
  if (!waitingHoldOf(r, now)) return fail("REQUEST_CLOSED", { current: r.status });
  if (r.status !== "EXPIRED") return fail("STATE_CONFLICT", { current: r.status, version: r.version }); // รอบปัจจุบันยังไม่หมดเวลา/มีคนส่งรอบใหม่ไปแล้ว
  return staleOf(r, expectedVersion);
}
/** ต่ออายุที่ถือ + เปิดคำขอรอบใหม่ในธุรกรรมเดียว · เวลาทั้งหมดจากค่าตั้งปัจจุบัน · การจองช่อง WEB ใช้กติกา 60/120 นาทีของลูกค้าออนไลน์ (Q6) · รุ่นของการจองไม่ขยับ */
export async function resendSupplierRequest(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<Result<SupplierResendValue>> {
  return guarded("resendSupplierRequest", ctx, async () => {
    const g = await staffGate(ctx, input);
    if ("ok" in g) return g;
    const p = resendInput.safeParse(input);
    if (!p.success) return invalid(p.error);
    const v = p.data;
    const now = nowOf(opts);
    if (!now) return fail("INVALID", { fields: ["now"] });
    const r0 = await readRow(unitClient(g), g, v.requestId);
    if (!r0) return fail("NOT_FOUND");
    const early = resendRefusal(r0, v.expectedVersion, now);
    if (early) return early;
    const actor: SellActor = { kind: "STAFF", userId: ctx.actorUserId };
    const pol = await loadCapacityPolicies({ tenantId: g.tenantId, unitId: g.unitId, channel: "COUNTER", actor, now }, { departureIds: [r0.departureId] });
    const d = pol.ok ? pol.value.departures[r0.departureId]?.durations : undefined;
    const payHours = d?.supplierPayHours;
    if (!d || payHours === undefined) return fail("STATE_CONFLICT", { reason: "SETTINGS_INVALID" });
    return txOf(g, async (tx): Promise<SupplierResendValue> => {
      const { dep, row } = await lockAndRead(tx, g, r0);
      const no = resendRefusal(row, v.expectedVersion, now);
      if (no) throw new AnswerAbort(no);
      const w = supplierWindowFor(d, { public: row.channel === "WEB", now, startsAt: new Date(dep.startsAt) }) ?? abort("SUPPLIER_TOO_LATE");
      const held = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "TripHold" SET "expiresAt" = ${w.holdUntil.toISOString()}::timestamp, "updatedAt" = now()
        WHERE "id" = ${row.holdId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' AND "purpose" = 'SUPPLIER_REQUEST' AND "expiresAt" > ${now.toISOString()}::timestamp
        RETURNING "id"`;
      if (held.length !== 1) abort("REQUEST_CLOSED");
      const b = await lockPending(tx, g, row.bookingId);
      const q = await reopenRequestInTx(tx, g, { requestId: row.requestId, expectedVersion: v.expectedVersion, respondBy: w.respondBy, payHours, now });
      if (q.bookingId !== b.id) abort("STATE_CONFLICT");
      await auditBooking(tx, { tenantId: g.tenantId, unitId: g.unitId, actor }, "trips.supplier.resend", b.id, { status: b.status, requestId: q.requestId, round: q.round, by: "STAFF" });
      return { requestId: q.requestId, bookingId: b.id, round: q.round, requestVersion: q.version, respondBy: w.respondBy.toISOString(), holdUntil: w.holdUntil.toISOString() };
    });
  });
}
