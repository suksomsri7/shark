// ─────────────────────────────────────────────────────────────
// trips/departure-desk.ts — ตัดสินรอบต่ำกว่าขั้นต่ำ (ภาพ 11 การ์ด "ต้องตัดสินใจ" · RUN TRIPS T1.2 §6)
//   RUN = ออกขาดทุน (→ GUARANTEED) · CANCEL = ยกเลิก + เหตุผล · MERGE = รวมกับรอบอื่นวันเดียวกัน (รอบนี้ต้องว่าง ⇒ ยกเลิกพร้อมเหตุผลชี้เป้า)
// 🔴 เขียนผ่าน setDepartureStatus / cancelDeparture ของ T0.3 เท่านั้น (ไม่มี SQL เขียนเอง · event/audit มาจากบริการ T0.3)
// 🔴 รวมรอบที่มีคน (ขาย/ถือ/โควตา > 0) ต้องย้ายการจอง ⇒ MERGE_NEEDS_BOOKINGS ก่อนเขียนอะไร (ย้ายจริง = T1.6)
// ⚠️ พร้อมกัน: RUN แล้ว CANCEL ที่ผ่านด่านก่อนหน้าสำเร็จได้ทั้งคู่ (T0.3 ยอม GUARANTEED → CANCELLED) — ผลสุดท้าย GUARANTEED หรือ CANCELLED เสมอ
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { cancelDeparture, setDepartureStatus } from "./departures";
import { cancelDepartureWithBookings } from "./cancel-departure"; // TRIPS T1.6a1 ▸ CANCEL บนรอบที่มีคน (N3) ◂
import { hhmm, utcToLocal } from "./departures-core";
import { gateUnit, isFail, unitDb, type TripCtx, type TripOpts } from "./resources";
import { departureCellState, encodeMergeReason, isMergeTarget, looksLikeReasonCode, parseReason } from "./departure-view-core";
import { quotaOnlyOf } from "./quota"; // TRIPS A1.4a1 ▸ รอบที่มีแต่โควตา (ใบ A1.4 §1.7 · H1 H2) ◂
import type { Tx } from "./resources";

export const DEPARTURE_DESK_ERROR_CODES = ["NOT_BELOW_MIN", "MERGE_NEEDS_BOOKINGS", "MERGE_TARGET_INVALID"] as const;
export type DepartureDeskErrorCode = (typeof DEPARTURE_DESK_ERROR_CODES)[number];
export const DEPARTURE_DESK_MESSAGES: Record<DepartureDeskErrorCode, string> = {
  NOT_BELOW_MIN: "รอบนี้ไม่ได้อยู่ในสถานะต่ำกว่าขั้นต่ำแล้ว — โหลดหน้าใหม่แล้วดูอีกครั้ง",
  MERGE_NEEDS_BOOKINGS: "รอบที่มีผู้จองยังรวมไม่ได้ — ต้องย้ายการจองไปรอบอื่น ซึ่งยังไม่เปิดใช้",
  MERGE_TARGET_INVALID: "รอบที่เลือกรับรวมไม่ได้ — ต้องเป็นรอบวันเดียวกันที่ยังเปิดขายและมีที่ว่างพอ",
};
type DeskFail = { ok: false; code: string; message: string; used?: number; details?: Record<string, unknown> };
const REASON_SPOOF = "เหตุผลที่พิมพ์เองขึ้นต้นด้วย \"preset:\" หรือ \"merge:\" ไม่ได้ — เลือกเหตุผลสำเร็จรูปหรือพิมพ์ข้อความอื่น";
const deskFail = (code: DepartureDeskErrorCode | "INVALID_INPUT" | "NOT_FOUND" | "VALIDATION", message?: string): DeskFail => ({
  ok: false,
  code,
  message: message ?? (code === "INVALID_INPUT" || code === "VALIDATION" ? "ข้อมูลไม่ถูกต้อง" : code === "NOT_FOUND" ? "ไม่พบรายการ" : DEPARTURE_DESK_MESSAGES[code]),
});

const ID = z.string().trim().min(1).max(128);
const REASON = z.string().trim().min(3).max(500);
const INPUT = z
  .strictObject({
    unitId: ID,
    departureId: ID,
    decision: z.enum(["RUN", "CANCEL", "MERGE"]),
    reason: REASON.optional(),
    targetDepartureId: ID.optional(),
    confirmBookings: z.number().int().min(0).optional(), expectedVersion: z.number().int().min(0).optional(), idempotencyKey: z.string().optional(), // TRIPS T1.6a1 ▸ บังคับเฉพาะรอบที่มีคน (มติรอบ 2) ◂
    releaseAgentQuota: z.boolean().optional(), // TRIPS A1.4a1 ▸ H2: รอบที่มีแต่โควตา ⇒ คืนโควตาแล้วยกเลิก/รวม (ทางยกเลิกแบบง่าย) ◂
  })
  .refine((v) => v.decision !== "CANCEL" || v.reason !== undefined, { message: "ยกเลิกต้องมีเหตุผล" })
  .refine((v) => (v.decision === "MERGE") === (v.targetDepartureId !== undefined), { message: "รวมรอบต้องเลือกเป้า (และส่งเป้าได้เฉพาะรวมรอบ)" });

const DEP_SELECT = { id: true, productId: true, localDate: true, startsAt: true, status: true, capacity: true, sold: true, held: true, reserved: true, minPax: true } as const;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export type DecideBelowMinResult = { ok: true; decision: "RUN" | "CANCEL" | "MERGE"; status: string; replayed?: boolean } | DeskFail;

/** ตัดสินรอบต่ำกว่าขั้นต่ำ — ด่าน gateUnit "status" ของ T0.3 (ไม่มี trips.departure.status ⇒ FORBIDDEN) */
export async function decideBelowMin(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<DecideBelowMinResult> {
  const unitId = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as { unitId?: unknown }).unitId : undefined;
  const g = await gateUnit(ctx, unitId, "status");
  if (isFail(g)) return g;
  const p = INPUT.safeParse(input);
  if (!p.success) return deskFail("INVALID_INPUT", p.error.issues[0]?.message);
  const v = p.data;
  // เหตุผลอิสระห้ามปลอมรหัส: CANCEL รับรหัสสำเร็จรูปที่ถอดได้ หรือข้อความที่ไม่ขึ้นต้นด้วย preset:/merge: · MERGE = หมายเหตุอิสระเท่านั้น
  if (v.reason !== undefined && looksLikeReasonCode(v.reason) && (v.decision !== "CANCEL" || parseReason(v.reason).kind !== "preset")) return deskFail("VALIDATION", REASON_SPOOF);
  const now = opts?.now instanceof Date && !Number.isNaN(opts.now.getTime()) ? opts.now : new Date();
  const today = utcToLocal(g.tz, now).ymd;
  const db = unitDb(g);
  const row = await db.tripDeparture.findFirst({ where: { id: v.departureId, tenantId: g.tenantId, unitId: g.unitId }, select: DEP_SELECT });
  if (!row) return deskFail("NOT_FOUND");
  const src = { ...row, localDate: ymd(row.localDate) };
  // TRIPS T1.6a1 ▸ ทางใหม่ (รอบที่มีคน · kind MIN_NOT_MET) · H5: คีย์เดิมหลังสำเร็จ ⇒ replayed — ตรวจก่อนด่าน "ยังต่ำกว่าขั้นต่ำ" ◂
  const withBookings = () => cancelDepartureWithBookings(ctx, { unitId: g.unitId, departureId: row.id, kind: "MIN_NOT_MET", reason: v.reason ?? "", confirmBookings: v.confirmBookings, expectedVersion: v.expectedVersion, idempotencyKey: v.idempotencyKey }, opts);
  if (v.decision === "CANCEL" && v.idempotencyKey && row.status === "CANCELLED") {
    const w = await withBookings();
    return w.ok ? { ok: true, decision: "CANCEL", status: "CANCELLED", replayed: w.value.replayed } : w;
  }
  if (departureCellState(src, { now, today, lowAtOrBelow: null }) !== "BELOW_MIN") return deskFail("NOT_BELOW_MIN");
  // TRIPS A1.4a1 ▸ H2: sold = held = 0 ∧ reserved > 0 ⇒ ไม่เข้า T1.6 · CANCEL ส่งธงต่อให้ cancelDeparture (ไม่ส่ง ⇒ HAS_BOOKINGS + QUOTA_ONLY) · MERGE ไม่ส่ง ⇒ MERGE_NEEDS_BOOKINGS + QUOTA_ONLY ◂
  const quotaOnly = row.sold + row.held === 0 && row.reserved > 0;

  if (v.decision === "RUN") {
    const r = await setDepartureStatus(ctx, { unitId: g.unitId, departureId: row.id, status: "GUARANTEED" }, opts);
    return r.ok ? { ok: true, decision: "RUN", status: r.status } : r;
  }
  if (v.decision === "CANCEL") {
    // TRIPS T1.6a1 ▸ รอบที่มีคน ⇒ ยกเลิกทางใหม่ kind MIN_NOT_MET (สิทธิ์ departure.status ∧ refund.approve ตรวจในบริการ) · รอบว่างคงทางเดิม ◂
    const w = row.sold + row.held + row.reserved > 0 && !quotaOnly ? await withBookings() : null;
    if (w) return w.ok ? { ok: true, decision: "CANCEL", status: "CANCELLED", replayed: w.value.replayed } : w;
    const r = await cancelDeparture(ctx, { unitId: g.unitId, departureId: row.id, reason: v.reason ?? "", releaseAgentQuota: v.releaseAgentQuota }, opts);
    return r.ok ? { ok: true, decision: "CANCEL", status: r.status } : r;
  }
  // MERGE
  const used = row.sold + row.held + row.reserved;
  if (quotaOnly && !v.releaseAgentQuota) return { ...deskFail("MERGE_NEEDS_BOOKINGS"), used, details: (await quotaOnlyOf(db as unknown as Tx, g, row.id)).details };
  if (used > 0 && !(quotaOnly && v.releaseAgentQuota)) return { ...deskFail("MERGE_NEEDS_BOOKINGS"), used };
  const tgt = await db.tripDeparture.findFirst({ where: { id: v.targetDepartureId ?? "", tenantId: g.tenantId, unitId: g.unitId }, select: DEP_SELECT });
  if (!tgt) return deskFail("NOT_FOUND");
  const product = await db.tripProduct.findFirst({ where: { id: tgt.productId, tenantId: g.tenantId, unitId: g.unitId }, select: { title: true, status: true } });
  const tgtView = { ...tgt, localDate: ymd(tgt.localDate) };
  if (!product || product.status === "ARCHIVED" || !isMergeTarget({ ...src, reserved: 0 }, tgtView, { now, today })) return deskFail("MERGE_TARGET_INVALID"); // A1.4a1: โควตาคืน ไม่ย้าย
  const title = typeof product.title === "object" && product.title !== null && !Array.isArray(product.title) && typeof (product.title as { th?: unknown }).th === "string" ? String((product.title as { th: string }).th) : "";
  // รหัส "merge:<HH:MM>|<productId เป้า>|<ชื่อไทยสำรอง>|<หมายเหตุ>" — จอแปลชื่อจาก productId ตามภาษาผู้ดู (departure-view-core)
  const reason = encodeMergeReason(hhmm(utcToLocal(g.tz, tgt.startsAt).minutes), tgt.productId, title, v.reason);
  const r = await cancelDeparture(ctx, { unitId: g.unitId, departureId: row.id, reason, releaseAgentQuota: v.releaseAgentQuota }, opts);
  return r.ok ? { ok: true, decision: "MERGE", status: r.status } : r;
}
