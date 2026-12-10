"use server";
// ─────────────────────────────────────────────────────────────
// trips/liveaboard/vessel-actions.ts — server action ของจอเรือ/ประเภทเคบิน (RUN TRIPS L1.2 b1 · ใบ L1.2b-current §2 ข้อ 6)
// 🔴 "use server" ⇒ ส่งออกเฉพาะ async function · requireUnit (ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า) — ไม่รับ tenantId/unitId/actor จากฟอร์ม
// 🔴 ด่านชั้นแรก assertCan จากสมาชิกภาพของ session (แบบ product-actions/link-actions) · บาง ๆ: คัดเฉพาะฟิลด์ที่บริการรับ (ไม่มี now/opts · mn-9) แล้วเรียกบริการแบบ import สัมพัทธ์ในโมดูล (แบบ product-actions · ข้อ S-8 ห้าม import facade ของ trips จากในโมดูลเอง) · สิทธิ์/การมองเห็น/สถานะตรวจในบริการทั้งหมด
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { copyVessel, createCabinType, createVessel, setCabinTypeStatus, setVesselStatus, updateCabinType, updateVessel } from "./vessel";
import type { VesselFail } from "./deckplan-core";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
/** คัดเฉพาะคีย์ที่บริการรับ (คีย์ที่ไม่ได้ส่ง = ไม่ใส่ · zod strict ของบริการตรวจชนิดต่อ) */
const pick = (input: unknown, keys: readonly string[]): Rec => {
  const i = isRec(input) ? input : {};
  const out: Rec = {};
  for (const k of keys) if (k in i && i[k] !== undefined) out[k] = i[k];
  return out;
};
/** ด่านชั้นแรกจากสมาชิกภาพของ session (บริการตรวจซ้ำจากสมาชิกภาพสดเสมอ) — ไม่มีสิทธิ์ ⇒ ผลพลาด FORBIDDEN ไม่ throw */
type Need = "view" | "edit" | "publish";
const NEEDS: Record<Need, readonly string[]> = { view: ["trips.vessel.edit", "trips.vessel.publish", "trips.product.view", "trips.departure.view"], edit: ["trips.vessel.edit"], publish: ["trips.vessel.publish"] };
const FORBIDDEN: VesselFail = { ok: false, code: "FORBIDDEN", message: "บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้" };
async function ctxOf(unitSlug: unknown, need: Need) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = { role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(p) ? p : {} };
  let allowed = false;
  for (const action of NEEDS[need]) {
    try {
      assertCan(m, { module: "trips", action, unitId: unit.id });
      allowed = true;
      break;
    } catch (err) {
      if (!(err instanceof ForbiddenError)) throw err;
    }
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, allowed };
}

const VESSEL_FIELDS = ["name", "maxGuests", "licenceCapacity", "grossTonnage", "lengthM", "homePort", "resource"] as const;

/** เพิ่มเรือ — { code, name{th,en}, maxGuests, licenceCapacity?, grossTonnage?, lengthM?, homePort?, resource? } (รูปไม่รับจากจอนี้) */
export async function createVesselAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return createVessel(ctx, { ...pick(input, ["code", ...VESSEL_FIELDS]), unitId });
}
/** แก้ข้อมูลเรือ — { vesselId, expectedUpdatedAt, …ฟิลด์ที่แก้ } (รหัสแก้ไม่ได้ · OQ11) */
export async function updateVesselAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return updateVessel(ctx, { ...pick(input, ["vesselId", "expectedUpdatedAt", ...VESSEL_FIELDS]), unitId });
}
/** เก็บ/นำกลับ — { vesselId, status: ACTIVE|ARCHIVED, expectedUpdatedAt } */
export async function setVesselStatusAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return setVesselStatus(ctx, { ...pick(input, ["vesselId", "status", "expectedUpdatedAt"]), unitId });
}
/** คัดลอกเป็นเรือลำใหม่ — { sourceVesselId, fromVersionId?, code, name{th,en} } */
export async function copyVesselAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return copyVessel(ctx, { ...pick(input, ["sourceVesselId", "fromVersionId", "code", "name"]), unitId });
}

const TYPE_FIELDS = ["code", "name", "description", "basePriceMinor", "sortOrder"] as const;
/** เพิ่มประเภทเคบิน — { vesselId (null = ใช้ร่วม), code, name{th,en}, description?, basePriceMinor?, sortOrder } (สกุลเงิน = ค่าเริ่มของบริการ THB) */
export async function createCabinTypeAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return createCabinType(ctx, { ...pick(input, ["vesselId", ...TYPE_FIELDS]), unitId });
}
/** แก้ประเภทเคบิน — { cabinTypeId, expectedUpdatedAt, vesselId?, …ฟิลด์ที่แก้ } */
export async function updateCabinTypeAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return updateCabinType(ctx, { ...pick(input, ["cabinTypeId", "expectedUpdatedAt", "vesselId", ...TYPE_FIELDS]), unitId });
}
/** เลิกใช้/นำกลับ — { cabinTypeId, status, expectedUpdatedAt } */
export async function setCabinTypeStatusAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return setCabinTypeStatus(ctx, { ...pick(input, ["cabinTypeId", "status", "expectedUpdatedAt"]), unitId });
}
