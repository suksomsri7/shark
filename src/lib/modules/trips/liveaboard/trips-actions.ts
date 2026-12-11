"use server";
// ─────────────────────────────────────────────────────────────
// trips/liveaboard/trips-actions.ts — server action ของจอ Liveaboard (RUN TRIPS L1.3 รอบ b · ภาพ 09c B1–B8)
// 🔴 "use server" ⇒ ส่งออกเฉพาะ async function · requireUnit (ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า) — ไม่รับ tenantId/unitId/actor/เวลา จากฟอร์ม (mn-9)
// 🔴 ด่านชั้นแรก assertCan จากสมาชิกภาพของ session แล้วเรียกบริการ (import สัมพัทธ์ในโมดูล) · บริการตรวจสิทธิ์/สถานะซ้ำเอง · ไม่มีเส้นเขียนใหม่ (ใช้ของ a1/a2)
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { setProductVessel } from "./trips";
import { applyCabinBasePrices } from "./trip-prices";
import { loadDepartureBerthVM, loadLiveaboardProductVM, previewCabinPrices } from "./trip-views";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const FORBIDDEN = { ok: false as const, code: "FORBIDDEN" as const, message: "บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้" };
const VIEW = ["trips.price.edit", "trips.product.view", "trips.product.edit", "trips.departure.view", "trips.departure.edit", "trips.departure.status"];

async function ctxOf(unitSlug: unknown, needAny: readonly string[]) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = { role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(p) ? p : {} };
  const allowed = needAny.some((action) => evaluate(m, { module: "trips", action, unitId: unit.id }));
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, allowed };
}
const str = (input: unknown, k: string): unknown => (isRec(input) ? input[k] : undefined);

/** VM แท็บ "เรือและเคบิน" — { productId } */
export async function loadLiveaboardProductAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, VIEW);
  if (!allowed) return FORBIDDEN;
  return loadLiveaboardProductVM(ctx, { unitId, productId: str(input, "productId") });
}
/** ราคาเคบินของรอบ (B7) — { departureId } */
export async function previewCabinPricesAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, VIEW);
  if (!allowed) return FORBIDDEN;
  return previewCabinPrices(ctx, { unitId, departureId: str(input, "departureId") });
}
/** ผัง/เตียงของรอบ (B6) — { departureIds } */
export async function loadDepartureBerthAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, VIEW);
  if (!allowed) return FORBIDDEN;
  return loadDepartureBerthVM(ctx, { unitId, departureIds: str(input, "departureIds") });
}
/** ผูก/เปลี่ยน/ปลดเรือ (B1) — { productId, vesselId | null } */
export async function setProductVesselAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.product.edit"]);
  if (!allowed) return FORBIDDEN;
  return setProductVessel(ctx, { unitId, productId: str(input, "productId"), vesselId: str(input, "vesselId") }); // mn-11: ไม่ส่ง = ให้บริการปฏิเสธ (ไม่แปลงเป็นปลดเรือ)
}
/** ใช้ราคาประเภท (B2) — { productId, seasonId? } */
export async function applyCabinBasePricesAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.price.edit"]);
  if (!allowed) return FORBIDDEN;
  const seasonId = str(input, "seasonId");
  return applyCabinBasePrices(ctx, { unitId, productId: str(input, "productId"), ...(seasonId !== undefined ? { seasonId } : {}) });
}
