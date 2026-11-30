"use server";
// ─────────────────────────────────────────────────────────────
// trips/late-payment-actions.ts — server action ของ "รับเงินที่โอนหลังหมดเวลา" (RUN TRIPS W1.4b1 · ใบสั่ง §9 · จอ = b2)
// 🔴 ส่งออกเฉพาะ export async function · requireUnit (หน่วยของ slug ทับ unitId ในฟอร์ม) → assertCan payment.record ∧ booking.create
//    (ForbiddenError ⇒ { ok:false, code:"FORBIDDEN" }) → อ่านช่องตามชื่อ (FormData หรือ object) → บริการ (ตรวจสิทธิ์ซ้ำจาก membership เอง) · ไม่รับเวลา
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { ForbiddenError, assertCan, type MembershipCtx } from "@/lib/core/rbac";
import { acceptLatePayment, quoteLatePayment } from "./late-payment";

const FORBIDDEN = { ok: false as const, code: "FORBIDDEN", message: "ไม่มีสิทธิ์ทำรายการนี้" };
const FIELDS = ["bookingId", "expectedVersion", "amountSatang", "tender", "reference", "slipId", "confirmSibling", "idempotencyKey"] as const;
const NUMERIC: ReadonlySet<string> = new Set(["expectedVersion", "amountSatang"]);

/** FormData หรือ object → ค่าของช่องที่รู้จักเท่านั้น (ตัวเลข → number · confirmSibling → boolean · ช่องว่างไม่ส่ง) */
function fieldsOf(form: unknown, names: readonly string[]): Record<string, unknown> {
  const get = (k: string): unknown => (form instanceof FormData ? form.get(k) : typeof form === "object" && form !== null && !Array.isArray(form) ? (form as Record<string, unknown>)[k] : undefined);
  const out: Record<string, unknown> = {};
  for (const k of names) {
    const raw = get(k);
    if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) continue;
    if (k === "confirmSibling") out[k] = raw === true || raw === "true" || raw === "on" || raw === "1";
    else out[k] = NUMERIC.has(k) && typeof raw === "string" && /^\d{1,10}$/.test(raw.trim()) ? Number(raw.trim()) : typeof raw === "string" || typeof raw === "number" ? raw : String(raw);
  }
  return out;
}
async function enter(unitSlug: string) {
  const { auth, unit } = await requireUnit(unitSlug);
  const m = auth.active as unknown as MembershipCtx;
  try {
    for (const action of ["trips.payment.record", "trips.booking.create"]) assertCan(m, { module: "trips", action, unitId: unit.id });
  } catch (e) {
    if (e instanceof ForbiddenError) return null;
    throw e;
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id };
}

/** รับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา (กล่องยืนยันของ b2) */
export async function acceptLatePaymentAction(unitSlug: string, form: unknown) {
  const e = await enter(unitSlug);
  return e ? acceptLatePayment(e.ctx, { ...fieldsOf(form, FIELDS), unitId: e.unitId }) : FORBIDDEN;
}
/** ผลที่คาดของกล่องยืนยัน (อ่านอย่างเดียว) */
export async function quoteLatePaymentAction(unitSlug: string, form: unknown) {
  const e = await enter(unitSlug);
  return e ? quoteLatePayment(e.ctx, { ...fieldsOf(form, ["bookingId", "amountSatang"]), unitId: e.unitId }) : FORBIDDEN;
}
