"use server";
// ─────────────────────────────────────────────────────────────
// trips/close-actions.ts — server actions ของจอปิดทริป (/departures/[id]/close · ภาพ 12b ฉาก 7–8 · ใบ T1.5 §3 + มติผู้คุม รอบ 1–6)
// 🔴 ส่งออกเฉพาะ export async function · ทุกตัว requireUnit + assertCan (F6) · บริการ a2 (close.ts) ตรวจสิทธิ์/ล็อก/planHash ซ้ำเอง — ชั้นนี้ไม่คิดเงินหรือสถานะ
// 🔴 unitId จาก slug · ผู้กระทำจาก session · ไม่รับเวลาจากผู้เรียก · คีย์อ่อนไหว: ปิดทริป = trips.trip.close · แก้ไม่มา = trips.booking.fix
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { closeLateBooking, closeTrip, confirmNoShowFix } from "./index";
import { loadCloseScreenVM } from "./close-screens";

type Denied = { ok: false; code: "FORBIDDEN"; message: string };
const FORBIDDEN: Denied = { ok: false, code: "FORBIDDEN", message: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์" };
type Entered = { ctx: { tenantId: string; actorUserId: string }; unitId: string; body: Record<string, unknown> };
const isDenied = (x: Entered | Denied): x is Denied => "ok" in x && x.ok === false;

async function enter(unitSlug: string, input: unknown, action: string): Promise<Entered | Denied> {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  try {
    assertCan(m, { module: "trips", action, unitId: unit.id });
  } catch (err) {
    if (err instanceof ForbiddenError) return FORBIDDEN;
    throw err;
  }
  const body = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, body };
}

/** ดูตัวอย่างใหม่ (ปุ่ม "ดูตัวอย่างใหม่" · สลับ "ทุกคนเดินทาง") — input: { departureId, allTravelled? } */
export async function previewCloseAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, "trips.trip.close");
  if (isDenied(e)) return e;
  return loadCloseScreenVM(e.ctx, { unitId: e.unitId, departureId: e.body.departureId, ...(e.body.allTravelled === true ? { allTravelled: true } : {}) });
}

/** ยืนยันปิดทริป — input: { departureId, planHash, idempotencyKey, confirmNoShow?, allTravelled?, confirmEarly?, notes? } */
export async function closeTripAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, "trips.trip.close");
  if (isDenied(e)) return e;
  const b = e.body;
  const pick: Record<string, unknown> = { unitId: e.unitId, departureId: b.departureId, planHash: b.planHash, idempotencyKey: b.idempotencyKey };
  for (const k of ["confirmNoShow", "allTravelled", "confirmEarly", "notes"] as const) if (b[k] !== undefined) pick[k] = b[k];
  return closeTrip(e.ctx, pick);
}

/** แก้ "ไม่มา" → "เดินทางแล้ว" — input: { bookingId, idempotencyKey } */
export async function confirmNoShowFixAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, "trips.booking.fix");
  if (isDenied(e)) return e;
  return confirmNoShowFix(e.ctx, { unitId: e.unitId, bookingId: e.body.bookingId, idempotencyKey: e.body.idempotencyKey });
}

/** ปิดรายการขายหลังปิดทริป — input: { bookingId, outcome: TRAVELLED|NO_SHOW, idempotencyKey } */
export async function closeLateBookingAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, "trips.trip.close");
  if (isDenied(e)) return e;
  return closeLateBooking(e.ctx, { unitId: e.unitId, bookingId: e.body.bookingId, outcome: e.body.outcome, idempotencyKey: e.body.idempotencyKey });
}
