// approval-cap.ts — เพดานอนุมัติเป็นบาท + การส่งต่อให้ผู้มีอำนาจสูงกว่า (WO 8.3 · SPEC §9.4 · เฟรม g13)
//
// 🔴 ที่เก็บเพดาน = `Membership.permissions._maxApproveSatang` (ของเดิมของแพลตฟอร์ม — ไม่ได้สร้างใหม่)
//    · ทะเบียนอยู่ที่ core/permissions.ts `PERMISSION_PARAMS` (unit บาท · factor 100 = สตางค์)
//    · ด่านห้ามยกระดับอยู่ที่ core/rbac.ts `canGrantPermissionValue` (แจกเพดานเกินของตัวเองไม่ได้)
//    · จุดบังคับใช้เดิม: `expense-actions.approvePOAction` → `expense.approvePurchaseOrder({maxSatang})`
//
// สิ่งที่ WO 8.3 เพิ่ม (ไม่แตะ 3 ข้อบน):
//    1) เกินเพดาน = **ไม่ใช่แค่ปฏิเสธ** — ยื่นเข้าสายอนุมัติของแพลตฟอร์ม (`approval.submitForApproval`)
//       เพื่อให้ "คนอื่นที่มีเพดานสูงกว่า" มากดอนุมัติแทน (เกณฑ์ผ่าน BLUEPRINT: เพดาน 50,000 → PO 60,000)
//    2) ห้ามอนุมัติเอกสารที่ตัวเองเป็นคนสร้างเมื่อยอดเกินเพดาน (self-approval)
//    3) ข้อความไทยบอกตัวเลขจริงทั้งเพดานและยอดเอกสาร + เขียน AuditLog ทุกครั้ง

import type { MembershipCtx } from "@/lib/core/rbac";
import { permissionValue } from "@/lib/core/rbac";
import { submitForApproval } from "@/lib/modules/approval/service";
import { APPROVE_CAP_KEY } from "./permissions-matrix";

/** entityType ที่ใช้กับโมดูล approval (ต้องคงที่ — ApprovalPolicy ของร้านผูกกับสตริงนี้) */
export const ACCOUNT_APPROVAL_ENTITY = "AccountDocument";

/** ชนิดเอกสารที่มี "เพดานอนุมัติ" (§9.4 — ฝั่งซื้อ/ค่าใช้จ่าย) */
export const CAPPED_DOC_TYPES = [
  "PURCHASE_ORDER",
  "ASSET_PURCHASE_ORDER",
  "PURCHASE",
  "EXPENSE",
  "ASSET_PURCHASE",
] as const;

export type CappedDocType = (typeof CAPPED_DOC_TYPES)[number];

export const isCappedDocType = (t: string): t is CappedDocType =>
  (CAPPED_DOC_TYPES as readonly string[]).includes(t);

/** เพดานของผู้ใช้คนนี้เป็นสตางค์ — undefined = ไม่จำกัด (OWNER/MANAGER ที่ไม่ได้ตั้งค่า) */
export function capOf(m: MembershipCtx): number | undefined {
  return permissionValue(m, APPROVE_CAP_KEY);
}

export const bahtText = (satang: number): string =>
  `฿${(satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type CapDecision =
  | { ok: true }
  | { ok: false; reason: string; routed: boolean; capSatang: number };

/**
 * ตัดสินว่าคนนี้อนุมัติเอกสารยอดนี้ได้ไหม — เกิน = ยื่นเข้าสายอนุมัติแล้วปฏิเสธการกดครั้งนี้
 *
 * ผลลัพธ์ที่ผู้ใช้เห็น: เอกสารยัง "รออนุมัติ" เหมือนเดิม (ไม่เปลี่ยนสถานะ ไม่เสียเลขที่)
 * แต่มีคำขออนุมัติค้างอยู่ให้คนที่มีเพดานสูงกว่ามากด — ซึ่งเมื่ออนุมัติผ่านสายแล้ว
 * `approval-effects.ts` จะดันเอกสารเป็น APPROVED ให้เอง (idempotent · guard สถานะ)
 */
export async function checkApprovalCap(input: {
  m: MembershipCtx;
  ctx: { tenantId: string };
  systemId: string;
  docId: string;
  docType: string;
  amountSatang: number;
  approverUserId: string;
  /** ผู้สร้างเอกสาร — ใช้กันการอนุมัติงานของตัวเองเมื่อเกินเพดาน */
  createdById?: string | null;
}): Promise<CapDecision> {
  const cap = capOf(input.m);
  if (cap === undefined) return { ok: true }; // ไม่ตั้งเพดาน = ไม่จำกัด (พฤติกรรมเดิม)
  if (input.amountSatang <= cap) {
    // อยู่ในเพดาน — แต่ถ้าเป็นเอกสารของตัวเองและ "เกินเพดาน" ไม่เข้าเงื่อนไขนี้อยู่แล้ว
    return { ok: true };
  }

  const self = !!input.createdById && input.createdById === input.approverUserId;
  let routed = false;
  // audit 1214 RV2 (A2 ข้อ 4c ทาง ข) ▸ ยื่นสายอนุมัติของแพลตฟอร์มเฉพาะใบสั่งซื้อ (ตัวรับผล approval-effects ดัน AWAITING_APPROVAL → APPROVED ได้) —
  //   การ "ออก" ซื้อ/ค่าใช้จ่าย/ซื้อสินทรัพย์ เป็นร่าง ตัวรับผลจับไม่ได้และไม่ได้ออกเลข/ลงบัญชี ⇒ คำขอค้างที่ไม่มีวันมีผล · ปฏิเสธพร้อมบอกให้คนที่วงเงินพอเป็นผู้ออก ◂
  const routable = input.docType === "PURCHASE_ORDER" || input.docType === "ASSET_PURCHASE_ORDER";
  if (routable) try {
    const res = await submitForApproval(input.ctx, {
      entityType: ACCOUNT_APPROVAL_ENTITY,
      entityId: input.docId,
      systemId: input.systemId,
      amountSatang: input.amountSatang,
      requestedById: input.approverUserId,
    });
    routed = !("autoApproved" in res);
  } catch {
    routed = false; // ยื่นไม่สำเร็จ = ยังต้องปฏิเสธการกดครั้งนี้อยู่ดี (fail-closed)
  }

  const head = self
    ? `เอกสารนี้คุณเป็นคนสร้างเอง และยอด ${bahtText(input.amountSatang)} เกินเพดานอนุมัติของคุณ (${bahtText(cap)})`
    : `ยอด ${bahtText(input.amountSatang)} เกินเพดานอนุมัติของคุณ (${bahtText(cap)} ต่อรายการ)`;
  const tail = routed
    ? " — ส่งให้ผู้มีอำนาจอนุมัติที่สูงกว่าแล้ว รออีกคนกดอนุมัติ"
    : routable
      ? " — ให้ผู้ที่มีเพดานสูงกว่าเป็นผู้อนุมัติแทน"
      : " — ให้ผู้ที่มีวงเงินสูงกว่าเป็นผู้ออกเอกสารนี้แทน (ไม่ได้ส่งคำขออนุมัติ)";
  return { ok: false, reason: head + tail, routed, capSatang: cap };
}

// ─────────────────── audit 1214 S2-A (S4-M3 · R2 กลาง 5) — เพดานรายคนทุกทางเข้า ───────────────────

/** audit 1214 RV2 (SF5) — คีย์ API รุ่นเดิมที่ไม่รู้ผู้ออก: ออก/อนุมัติเอกสารชนิดที่มีวงเงินไม่ได้ (ไม่มีคนให้ตรวจวงเงิน) */
export const LEGACY_KEY_CAP_TEXT = "คีย์ API นี้ไม่รู้ว่าใครเป็นผู้ออก จึงตรวจวงเงินอนุมัติไม่ได้ — ออก/อนุมัติเอกสารซื้อ ค่าใช้จ่าย ใบสั่งซื้อ หรือซื้อสินทรัพย์ด้วยคีย์นี้ไม่ได้ ให้เจ้าของร้านออกคีย์ใหม่";

/**
 * audit 1214 RV2 (SF4 · MF2 · SF5) — ด่านวงเงินแบบ "ไม่ยื่นสายอนุมัติ" (ใช้ใต้ล็อกแถวตอนออก และกับการออกอัตโนมัติของเอกสารประจำ)
 *   ชนิดไม่มีเพดาน = ผ่าน (null) · ไม่รู้ตัวคน (m null) = ปฏิเสธ · เพดานไม่ตั้ง = ผ่าน · ยอดเกินเพดาน = ปฏิเสธ (ข้อความไทยพร้อมตัวเลข)
 */
export function personCapRefusal(m: MembershipCtx | null, docType: string, amountSatang: number): string | null {
  if (!isCappedDocType(docType)) return null;
  if (!m) return "ไม่รู้ว่าใครเป็นผู้รับผิดชอบวงเงินของรายการนี้ — เอกสารซื้อ/ค่าใช้จ่ายต้องออกในนามคนที่มีวงเงินอนุมัติ";
  const cap = capOf(m);
  if (cap === undefined || amountSatang <= cap) return null;
  return `ยอด ${bahtText(amountSatang)} เกินวงเงินอนุมัติ (${bahtText(cap)} ต่อรายการ) — ให้ผู้ที่มีวงเงินสูงกว่าเป็นผู้ออก`;
}

/** Membership ของผู้ใช้ในร้าน (ใช้หาเพดานของ "คนจริงเบื้องหลัง" คีย์ API / ผู้อนุมัติขั้นสุดท้ายของสาย) — ไม่อยู่ในร้าน = null */
export async function membershipCtxOfUser(tenantId: string, userId: string | null | undefined): Promise<MembershipCtx | null> {
  if (!userId) return null;
  const { tenantDb } = await import("@/lib/core/db");
  const m = await tenantDb({ tenantId }).membership.findFirst({
    where: { tenantId, userId, acceptedAt: { not: null } },
    select: { role: true, unitAccess: true, permissions: true },
  });
  if (!m) return null;
  return {
    role: m.role,
    unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [],
    permissions: (m.permissions && typeof m.permissions === "object" && !Array.isArray(m.permissions) ? m.permissions : {}) as Record<string, unknown>,
  };
}

/**
 * ตรวจเพดานอนุมัติของ "คน" ก่อนออก/อนุมัติเอกสารชนิดที่มีเพดาน (CAPPED_DOC_TYPES) — ทางเดียวของหน้าจอ · REST · AI · ขั้นสุดท้ายของสายอนุมัติ
 *   `m` = สิทธิ์ของคนนั้น (null = ไม่รู้ตัวคน เช่นคีย์รุ่นเดิมที่ไม่มีผู้ออก ⇒ ไม่มีเพดานให้ตรวจ — ตามพฤติกรรมเดิม)
 *   ชนิดที่ไม่มีเพดาน/ไม่พบเอกสาร = ผ่าน (ด่านอื่นจัดการ)
 */
export async function checkPersonCapForDoc(input: {
  tenantId: string;
  systemId: string;
  docId: string;
  m: MembershipCtx | null;
  userId: string | null;
}): Promise<CapDecision> {
  if (!input.m) return { ok: true };
  const { tenantDb } = await import("@/lib/core/db");
  const doc = await tenantDb({ tenantId: input.tenantId, systemId: input.systemId }).accountDocument.findFirst({
    where: { id: input.docId, tenantId: input.tenantId, systemId: input.systemId },
    select: { docType: true, grandTotal: true, createdById: true },
  });
  if (!doc || !isCappedDocType(doc.docType)) return { ok: true };
  return checkApprovalCap({
    m: input.m,
    ctx: { tenantId: input.tenantId },
    systemId: input.systemId,
    docId: input.docId,
    docType: doc.docType,
    amountSatang: doc.grandTotal,
    approverUserId: input.userId ?? "",
    createdById: doc.createdById,
  });
}
