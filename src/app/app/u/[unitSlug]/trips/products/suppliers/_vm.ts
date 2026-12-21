// ─────────────────────────────────────────────────────────────
// trips/products/suppliers/_vm.ts — ตัวประกอบข้อมูลของหน้าทะเบียนผู้ให้บริการ (RUN TRIPS S1.1 b1) — เรียกบริการผ่าน facade เท่านั้น (ไม่อ่านฐานเอง)
//   ด่านหน้า = tripsPageGate("products") (ใต้แท็บสินค้า · Q9) แล้ว listSuppliers/getSupplier (สิทธิ์ trips.supplier.view|edit) · ร้าน/ผู้ใช้/หน่วยจาก session
//   🔴 OQ281: ช่องติดต่อ/เงื่อนไขจ่าย/หมายเหตุ บริการคืนเฉพาะผู้มีสิทธิ์แก้ — หน้านี้ส่งต่อ DTO ตามที่ได้ (ไม่มีคีย์นั้นในผลของผู้ดูอย่างเดียว)
// ─────────────────────────────────────────────────────────────
import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { tripsPageGate } from "@/lib/modules/trips";

export type SCtxPage = { ctx: { tenantId: string; actorUserId: string }; unitId: string; unitSlug: string; canEdit: boolean };
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** null = ไม่มีสิทธิ์หน้า (แสดง TripsForbidden) */
export async function supplierPage(unitSlug: string): Promise<SCtxPage | null> {
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "products" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return null;
    notFound();
  }
  const p = auth.active.permissions;
  const m: MembershipCtx = { role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(p) ? p : {} };
  // สิทธิ์แสดงปุ่ม = กฎเดียวกับด่านของบริการ (บริการตรวจซ้ำทุกคำขอ)
  return { ctx, unitId: unit.id, unitSlug, canEdit: evaluate(m, { module: "trips", action: "trips.supplier.edit", unitId: unit.id }) };
}
