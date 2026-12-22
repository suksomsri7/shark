"use server";
// ─────────────────────────────────────────────────────────────
// actions/trips-suppliers.ts — server action ของจอทะเบียนผู้ให้บริการ + แผง "ผู้ให้บริการและต้นทุน" ในตัวแก้สินค้า (RUN TRIPS S1.1 b1/b2)
// 🔴 ส่งออกเฉพาะ async function · requireUnit (ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า) — ไม่รับ tenantId/unitId/actor/now/opts จากฟอร์ม
// 🔴 สิทธิ์สองชั้น: assertCan จากสมาชิกภาพของ session (ชั้นแรก) + บริการ (สมาชิกภาพสด · สิทธิ์แคบต้นทุน supplierCostAccessOf) — ไม่มีสิทธิ์ ⇒ { ok:false, code:"FORBIDDEN" } ไม่ throw
// 🔴 อยู่นอกโมดูล เพราะ supplier ห้าม import trips (CC :106) แต่แผงสินค้าต้องเรียกทั้งสองฝั่ง (getProduct/setProductSupplier + ทะเบียน/ต้นทุน)
// 🔴 m3 (ผลตรวจ a2): ข้อผิดที่บริการ throw (ฐานหลุด · หมดเวลา · CHECK ที่ข้อความมีตัวเลขเงิน) ⇒ { ok:false, code:"UNKNOWN" } ข้อความกลาง — ห้ามส่ง e.message ดิบถึงผู้ใช้
// 🔴 ผู้ไม่มีสิทธิ์ดูต้นทุน: ผลไม่มีคีย์ costs เลย (ไม่ใช่ null ที่มีรูป) · ผู้มีแค่ trips.supplier.view: ทะเบียนไม่มี contact/paymentTerms/note (บริการตัดให้)
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { archiveSupplier, createSupplier, getSupplierCosts, listSuppliers, restoreSupplier, setSupplierCosts, updateSupplier } from "@/lib/modules/supplier";
import { getProduct, setProductSupplier } from "@/lib/modules/trips";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
type Fail = { ok: false; code: string; message?: string; row?: number };
const FORBIDDEN: Fail = { ok: false, code: "FORBIDDEN", message: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์" };
const UNKNOWN: Fail = { ok: false, code: "UNKNOWN", message: "ทำรายการไม่สำเร็จ — ลองอีกครั้ง ถ้ายังไม่ได้ให้ติดต่อผู้ดูแลระบบ" };
/** คัดเฉพาะคีย์ที่บริการรับ (คีย์ที่ไม่ได้ส่ง = ไม่ใส่ · zod strict ของบริการตรวจชนิดต่อ) */
const pick = (input: unknown, keys: readonly string[]): Rec => {
  const i = isRec(input) ? input : {};
  const out: Rec = {};
  for (const k of keys) if (k in i && i[k] !== undefined) out[k] = i[k];
  return out;
};

const PRODUCT_VIEW = ["trips.product.view", "trips.product.edit", "trips.product.publish"] as const;
const SUPPLIER_VIEW = ["trips.supplier.view", "trips.supplier.edit"] as const;

/** ร้าน/ผู้ใช้/หน่วยจาก session + ด่านสิทธิ์ชั้นแรก (บริการตรวจซ้ำจากสมาชิกภาพสดเสมอ) */
async function ctxOf(unitSlug: unknown, needs: readonly string[]) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? "").slice(0, 120));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(p) ? p : {},
  };
  const can = (action: string): boolean => {
    try {
      assertCan(m, { module: "trips", action, unitId: unit.id });
      return true;
    } catch (err) {
      if (err instanceof ForbiddenError) return false;
      throw err;
    }
  };
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, allowed: needs.some(can), can };
}

/** m3: throw จากบริการ ⇒ ข้อความกลาง (ไม่ส่งข้อความฐานดิบ · ไม่ลงล็อกตัวข้อความเพราะอาจมีตัวเลขเงิน) — ข้อผิดของ Next (notFound/redirect) ส่งต่อ */
async function safe<T>(fn: () => Promise<T>): Promise<T | Fail> {
  try {
    return await fn();
  } catch (e) {
    if (isRec(e) && typeof e.digest === "string" && e.digest.startsWith("NEXT_")) throw e;
    console.error("[trips-suppliers] action ล้ม", e instanceof Error ? e.name : typeof e);
    return UNKNOWN;
  }
}
/** ผลล้มของบริการ ⇒ ส่งต่อแค่ code/message/row */
const failOf = (r: Rec): Fail => ({ ok: false, code: String(r.code ?? "UNKNOWN"), ...(typeof r.message === "string" ? { message: r.message } : {}), ...(typeof r.row === "number" ? { row: r.row } : {}) });

const SUPPLIER_FIELDS = ["name", "code", "payeeType", "contact", "defaultChannel", "paymentTerms", "vatRegistered", "sellerRole", "note"] as const;

// ═══════════════ ทะเบียน (b1) ═══════════════
/** สร้างผู้ให้บริการ — คืน { ok, id } */
export async function createSupplierAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.supplier.edit"]);
  if (!allowed) return FORBIDDEN;
  return safe(async () => {
    const r = await createSupplier(ctx, { ...pick(input, SUPPLIER_FIELDS), unitId });
    return r.ok ? { ok: true as const, id: r.id } : failOf(r);
  });
}
/** แก้ผู้ให้บริการ — { supplierId, expectedUpdatedAt, …ฟิลด์ที่แก้ } */
export async function updateSupplierAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.supplier.edit"]);
  if (!allowed) return FORBIDDEN;
  return safe(async () => {
    const r = await updateSupplier(ctx, { ...pick(input, ["supplierId", "expectedUpdatedAt", ...SUPPLIER_FIELDS]), unitId });
    return r.ok ? { ok: true as const, id: r.id } : failOf(r);
  });
}
/** เก็บ (to = ARCHIVED) / คืน (to = ACTIVE) — { supplierId, to } */
export async function setSupplierStatusAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.supplier.edit"]);
  if (!allowed) return FORBIDDEN;
  const i = isRec(input) ? input : {};
  const ref = { ...pick(input, ["supplierId"]), unitId };
  return safe(async () => {
    const r = i.to === "ACTIVE" ? await restoreSupplier(ctx, ref) : i.to === "ARCHIVED" ? await archiveSupplier(ctx, ref) : null;
    if (r === null) return { ok: false as const, code: "INVALID_INPUT" };
    return r.ok ? { ok: true as const, id: r.id, status: r.status } : failOf(r);
  });
}
/** ผู้ให้บริการที่ใช้งานอยู่ (ชื่อ/รหัสเท่านั้น) สำหรับตัวเลือกในกล่องสร้างสินค้า/แผงสินค้า */
export async function listActiveSuppliersAction(unitSlug: string) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, SUPPLIER_VIEW);
  if (!allowed) return FORBIDDEN;
  return safe(async () => {
    const r = await listSuppliers(ctx, { unitId, status: "ACTIVE" });
    return r.ok ? { ok: true as const, items: r.items.map((x) => ({ id: x.id, name: x.name, code: x.code })) } : failOf(r);
  });
}

// ═══════════════ แผงสินค้า (b2) ═══════════════
/**
 * ที่มาของสินค้า + (ถ้าเป็นของผู้ให้บริการและมีสิทธิ์ดูต้นทุน) ตารางต้นทุนจาก getSupplierCosts
 * ไม่มีสิทธิ์ดูต้นทุน ⇒ ไม่มีคีย์ costs (บริการตอบ FORBIDDEN · ไม่มีตัวเลข) · canChange = มีสิทธิ์แก้สินค้า (บริการตัดสินสถานะเอง)
 */
export async function loadProductSupplierAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed, can } = await ctxOf(unitSlug, PRODUCT_VIEW);
  if (!allowed) return FORBIDDEN;
  const productId = isRec(input) && typeof input.productId === "string" ? input.productId.slice(0, 100) : "";
  return safe(async () => {
    const g = await getProduct(ctx, { unitId, productId });
    if (!g.ok) return failOf(g as unknown as Rec);
    const p = g.product;
    const base = { ok: true as const, productId: p.id, status: String(p.status), productType: String(p.productType), sourceKind: String(p.sourceKind), supplierId: p.supplierId, supplierName: p.supplierName, canChange: can("trips.product.edit") };
    if (p.sourceKind !== "SUPPLIER") return base;
    const c = await getSupplierCosts(ctx, { unitId, productId: p.id });
    if (!c.ok) return { ...base, costAccess: c.code === "FORBIDDEN" ? ("none" as const) : ("error" as const), costError: c.code === "FORBIDDEN" ? null : c.code };
    const { ok: _ok, ...costs } = c;
    void _ok;
    return { ...base, costAccess: costs.canEdit ? ("edit" as const) : ("view" as const), costs };
  });
}
/** ผูก/เปลี่ยน/ปลดผู้ให้บริการของสินค้า — { productId, sourceKind, supplierId|null } (บริการตรวจ DRAFT/เรือ/การจอง/ต้นทุนเดิม) */
export async function setProductSupplierAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.product.edit"]);
  if (!allowed) return FORBIDDEN;
  return safe(async () => {
    const r = await setProductSupplier(ctx, { ...pick(input, ["productId", "sourceKind", "supplierId"]), unitId });
    return r.ok ? { ok: true as const, sourceKind: r.sourceKind, supplierId: r.supplierId } : failOf(r as unknown as Rec);
  });
}
/** บันทึกต้นทุนแทนทั้งชุด — { productId, expectedKey, currency (สกุลที่จอเห็น · S1.1c), rows[] } (แถวเป็นจำนวนเต็มแล้ว: จอแปลงข้อความด้วยสตริง) · ชนกัน ⇒ STATE_CONFLICT */
export async function setSupplierCostsAction(unitSlug: string, input: unknown) {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, ["trips.cost.edit"]);
  if (!allowed) return FORBIDDEN;
  return safe(async () => {
    const r = await setSupplierCosts(ctx, { ...pick(input, ["productId", "expectedKey", "rows", "currency"]), unitId });
    return r.ok ? { ok: true as const, applied: r.applied, key: r.key } : failOf(r);
  });
}
