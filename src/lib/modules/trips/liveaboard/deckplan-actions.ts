"use server";
// ─────────────────────────────────────────────────────────────
// trips/liveaboard/deckplan-actions.ts — server action ของผังเรือ (RUN TRIPS L1.2 b1 · ใบ L1.2b-current §2 ข้อ 6 · b2 ใช้ต่อ)
// 🔴 "use server" ⇒ ส่งออกเฉพาะ async function · requireUnit (ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า) — ไม่รับ tenantId/unitId/actor จากฟอร์ม
// 🔴 ด่านชั้นแรก assertCan จากสมาชิกภาพของ session (แบบ product-actions/link-actions) · บาง ๆ: คัดเฉพาะฟิลด์ที่บริการรับ · import บริการแบบสัมพัทธ์ในโมดูล (แบบ product-actions · ข้อ S-8) — ไม่มี now/opts จากลูกข่าย (mn-9) · idempotencyKey มาจากจอ (สร้างใหม่ทุกคำขอ) · สิทธิ์ตรวจในบริการ
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { applyTemplate, discardDraft, loadDeckPlanVM, openDraft, previewImpact, publishVersion, repointDepartures, retireVersion, saveDraft } from "./deckplan";
import type { VesselFail } from "./deckplan-core";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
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

/** เปิดร่างใหม่ — { vesselId, fromVersionId? } (มีร่างอยู่แล้ว ⇒ คืนร่างเดิม) */
export async function openDraftAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return openDraft(ctx, { ...pick(input, ["vesselId", "fromVersionId"]), unitId });
}
/** ทิ้งร่าง — { versionId, expectedRevision } */
export async function discardDraftAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return discardDraft(ctx, { ...pick(input, ["versionId", "expectedRevision"]), unitId });
}
/** บันทึกร่างทั้งผัง (b2 ใช้กับตัวสร้างผัง · b1 ใช้บันทึกวันเริ่มใช้/บันทึกสั้นก่อนเผยแพร่) — { versionId, expectedRevision, idempotencyKey, plan, effectiveFrom?, note? } */
export async function saveDraftAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return saveDraft(ctx, { ...pick(input, ["versionId", "expectedRevision", "idempotencyKey", "plan", "effectiveFrom", "note"]), unitId });
}
/** อ่านผังของเวอร์ชัน (ตัวสร้างผัง b2 อ่านซ้ำหลังบันทึก: id/กุญแจของแถวใหม่ · ข้อผิด · checklist) — { vesselId, versionId? } */
export async function loadDeckPlanAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "view");
  if (!allowed) return FORBIDDEN;
  return loadDeckPlanVM(ctx, { ...pick(input, ["vesselId", "versionId"]), unitId });
}
/** แม่แบบ 6/8/10/12 บนร่างว่าง (b2 · B5) — { versionId, expectedRevision, idempotencyKey, template, cabinTypeId? } */
export async function applyTemplateAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "edit");
  if (!allowed) return FORBIDDEN;
  return applyTemplate(ctx, { ...pick(input, ["versionId", "expectedRevision", "idempotencyKey", "template", "cabinTypeId"]), unitId });
}
/** ตัวอย่างผลกระทบ (ไม่เขียน) — { versionId, effectiveFrom } */
export async function previewImpactAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "view");
  if (!allowed) return FORBIDDEN;
  return previewImpact(ctx, { ...pick(input, ["versionId", "effectiveFrom"]), unitId });
}
/** เผยแพร่ — { versionId, expectedRevision, idempotencyKey, effectiveFrom, impactToken?, pin?: [{departureId}] } */
export async function publishVersionAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "publish");
  if (!allowed) return FORBIDDEN;
  return publishVersion(ctx, { ...pick(input, ["versionId", "expectedRevision", "idempotencyKey", "effectiveFrom", "impactToken", "pin"]), unitId });
}
/** ย้ายทริปค้างไปผังที่ควรใช้ — { vesselId, departureIds? } (ไม่ระบุ = ทีละ ≤ 300 ไม่รวมทริปที่ตรึงไว้) */
export async function repointDeparturesAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "publish");
  if (!allowed) return FORBIDDEN;
  return repointDepartures(ctx, { ...pick(input, ["vesselId", "departureIds"]), unitId });
}
/** เลิกใช้เวอร์ชัน — { versionId, idempotencyKey } */
export async function retireVersionAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, "publish");
  if (!allowed) return FORBIDDEN;
  return retireVersion(ctx, { ...pick(input, ["versionId", "idempotencyKey"]), unitId });
}
