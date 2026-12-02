"use server";
// ─────────────────────────────────────────────────────────────
// trips/onboarding-actions.ts — server action ของตัวช่วยเปิดร้าน 4 ขั้น (RUN TRIPS T1.9a · ใบสั่ง T1.9 §3.4)
// ทุกตัว: (unitSlug, input) → requireUnit (หน่วยของร้านที่เข้าได้ ไม่งั้น 404) → assertCan สิทธิ์ trips อย่างน้อยหนึ่งตัว (ชั้นแรก · F6)
//   → unitId จาก slug ทับค่าที่ส่งมา → บริการ (ด่านสิทธิ์รวมต่อขั้นตัดสินที่บริการจากสมาชิกภาพสด — ชั้นนี้ไม่แทน)
// 🔴 "use server" ⇒ ส่งออกเฉพาะ async function · ไม่รับเวลาจากหน้าจอ (บริการใช้นาฬิกาเครื่อง) · สำเร็จแล้ว refresh() (ยกเว้นลองเป็นลูกค้า = อ่านอย่างเดียว)
// ─────────────────────────────────────────────────────────────
import { refresh } from "next/cache";
import { requireUnit } from "@/lib/core/context";
import { ForbiddenError, assertCan, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { applySetupType, createSetupProduct, openSetupBooking, previewSetupBooking, saveSetupPromptpay } from "./onboarding";

type Ctx = { tenantId: string; actorUserId: string };
type Service<R> = (ctx: Ctx, input: unknown) => Promise<R>;
/** สิทธิ์ trips ที่ตัวช่วยใช้ได้อย่างน้อยหนึ่งขั้น — ไม่มีเลย ⇒ ปฏิเสธก่อนถึงบริการ */
const ANY_SETUP = ["trips.settings.edit", "trips.settings.money", "trips.product.edit", "trips.product.publish", "trips.product.view"] as const;
const FORBIDDEN = { ok: false as const, code: "FORBIDDEN" as const, message: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำขั้นนี้ — ให้เจ้าของร้านหรือผู้จัดการทำ", details: { missing: [...ANY_SETUP] } };

/** ร้าน/ผู้ใช้จาก session · unitId จาก slug ของหน้าเสมอ (ทับ unitId ที่หน้าส่งมา) */
async function call<R extends { ok: boolean }>(unitSlug: string, input: unknown, service: Service<R>, refreshOnOk: boolean): Promise<R | typeof FORBIDDEN> {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  try {
    assertCan(m, { module: "trips", action: ANY_SETUP.find((action) => evaluate(m, { module: "trips", action, unitId: unit.id })) ?? ANY_SETUP[0], unitId: unit.id });
  } catch (e) {
    if (e instanceof ForbiddenError) return FORBIDDEN;
    throw e;
  }
  const body = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const r = await service({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { ...body, unitId: unit.id });
  if (r.ok && refreshOnOk) refresh();
  return r;
}

export async function applySetupTypeAction(unitSlug: string, input: unknown) {
  return call(unitSlug, input, applySetupType, true);
}
export async function createSetupProductAction(unitSlug: string, input: unknown) {
  return call(unitSlug, input, createSetupProduct, true);
}
export async function saveSetupPromptpayAction(unitSlug: string, input: unknown) {
  return call(unitSlug, input, saveSetupPromptpay, true);
}
export async function openSetupBookingAction(unitSlug: string, input: unknown) {
  return call(unitSlug, input, openSetupBooking, true);
}
export async function previewSetupBookingAction(unitSlug: string, input: unknown) {
  return call(unitSlug, input, previewSetupBooking, false);
}
