"use server";
// ─────────────────────────────────────────────────────────────
// trips/vehicle-plan-actions.ts — server action ของแผนรถของรอบ (RUN TRIPS T1.4b รอบ a · จอแก้ = รอบ b)
// 🔴 ส่งออกเฉพาะ export async function · ทุกตัว requireUnit + ด่านสิทธิ์ (assertCan · จับ ForbiddenError — มติ N3) · บริการตรวจซ้ำในตัว (B-m10)
// 🔴 unitId จากหน่วยของ slug ทับค่าใน input · ไม่รับเวลาจากผู้เรียก (บริการใช้นาฬิกาเซิร์ฟเวอร์)
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { loadDriverSheetVM, saveVehiclePlan } from "./vehicle-plan";

const VIEW = ["trips.departure.view", "trips.passenger.view"] as const;
const EDIT = [...VIEW, "trips.departure.edit"] as const;
type Denied = { ok: false; code: "FORBIDDEN"; message: string };
const FORBIDDEN: Denied = { ok: false, code: "FORBIDDEN", message: "บัญชีนี้ยังไม่ได้รับสิทธิ์จัดรถ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์" };
type Entered = { ctx: { tenantId: string; actorUserId: string }; unitId: string; body: Record<string, unknown> };

async function enter(unitSlug: string, input: unknown, needs: readonly string[]): Promise<Entered | Denied> {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  try {
    for (const action of needs) assertCan(m, { module: "trips", action, unitId: unit.id });
  } catch (err) {
    if (err instanceof ForbiddenError) return FORBIDDEN;
    throw err;
  }
  const body = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, body };
}

/** บันทึกแผนรถทั้งแผน — input: { departureId, expectedVersion, idempotencyKey, runs, self } */
export async function saveVehiclePlanAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, EDIT);
  if ("ok" in e) return e;
  const b = e.body;
  return saveVehiclePlan(e.ctx, { unitId: e.unitId, departureId: b.departureId, expectedVersion: b.expectedVersion, idempotencyKey: b.idempotencyKey, runs: b.runs, self: b.self });
}

/** ใบคนขับต่อคัน (อ่าน) — input: { departureId, runId } */
export async function loadDriverSheetAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, VIEW);
  if ("ok" in e) return e;
  return loadDriverSheetVM(e.ctx, { unitId: e.unitId, departureId: e.body.departureId, runId: e.body.runId });
}
