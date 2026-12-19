// side-guard.ts — audit 1214 รอบ 2 (A): สิทธิ์ฝั่งรายจ่ายของ op ที่ทำกับ "เอกสารใบเดียว" (REST + เครื่องมือ AI ใช้ทะเบียนเดียวกัน)
//
// op ที่ path ขึ้นต้น `/documents/{id}` · `/goods-receipts/{id}` · `/purchase-orders/{id}` รับเอกสารชนิดใดก็ได้
//   ด่านแรก (แกนกลาง runOpAsActor) ตรวจ `op.action` ตามที่ประกาศ (คีย์ฝั่งรายรับ `account.doc.*` หรือคีย์ฝั่งจ่ายของ op ฝั่งจ่ายล้วน)
//   ด่านนี้ (ก่อน handler) อ่านชนิดของเอกสารจริง แล้ว:
//     ฝั่งรายจ่าย + ผู้เรียกดูฝั่งรายจ่ายไม่ได้ (account.expense.view) ⇒ 404 "ไม่พบเอกสาร" (เหมือนเอกสารของร้านอื่น — ไม่ยืนยันว่ามี id นี้)
//     ฝั่งรายจ่าย + ดูได้แต่ไม่มีคีย์คู่ของ action (account.expense.create|issue|approve) ⇒ 403 scope_missing
//   ฝั่งรายรับ/action ที่ไม่ได้แยกฝั่ง (void · payment) = ตามเดิม
// audit 1214 S2-A ▸ (เดิมเป็นข้อจำกัดของรอบ 2) ผู้ที่มีแต่สิทธิ์ฝั่งรายจ่ายใช้ op เอกสารทั่วไปได้แล้ว: ด่านแรกรับคีย์คู่ฝั่งจ่าย (`altActions`) ·
//   เอกสารฝั่งรายรับของผู้ที่ผ่านมาด้วยคีย์ฝั่งจ่ายอย่างเดียว = 404
import { tenantDb } from "@/lib/core/db";
import { ApiError } from "@/lib/api/respond";
import type { ApiOp } from "./op";
import { actorCan } from "./actor";
import { docSideAction, docSideActionOf, EXPENSE_SIDE_KEY, EXPENSE_VIEW, isExpenseSideDoc } from "../doc-side";

const DOC_SCOPED = /^\/(documents|goods-receipts|purchase-orders)\/\{id\}(\/|$)/;

/** op นี้ทำกับเอกสารใบเดียวที่ระบุใน path ไหม */
export function isDocScopedOp(op: Pick<ApiOp, "path">): boolean {
  return DOC_SCOPED.test(op.path);
}

/** ห่อ handler ของ op ที่ทำกับเอกสารใบเดียวด้วยด่านฝั่งรายจ่าย (op อื่นคืนตัวเดิม) */
export function withDocSideGuard(op: ApiOp): ApiOp {
  if (!isDocScopedOp(op)) return withSideAlt(op);
  const inner = op.handler;
  const alt = EXPENSE_SIDE_KEY[op.action];
  return {
    ...op,
    // audit 1214 S2-A (ของค้างรอบ 2) ▸ ด่านแรกรับคีย์ฝั่งรายจ่ายคู่กันด้วย — ผู้ที่มีแต่สิทธิ์ฝั่งจ่ายใช้ op เอกสารทั่วไปได้ · ฝั่งจริงตัดสินข้างล่าง ◂
    ...(alt ? { altActions: [alt] } : {}),
    handler: async (ctx) => {
      const id = ctx.params?.id ?? "";
      if (id) {
        const row = await tenantDb({ tenantId: ctx.actor.tenantId, systemId: ctx.actor.systemId }).accountDocument.findFirst({
          where: { id, tenantId: ctx.actor.tenantId, systemId: ctx.actor.systemId },
          select: { docType: true, direction: true },
        });
        // audit 1214 RV2 (SF1) ▸ ฝั่งตามเอกสารจริง — 50 ทวิ ทิศ IN (ออกให้ผู้ขาย) = ฝั่งรายจ่าย ◂
        const expenseSide = !!row && isExpenseSideDoc(row.docType, row.direction);
        // ผ่านด่านแรกมาด้วยคีย์ฝั่งรายจ่ายอย่างเดียว ⇒ เอกสารฝั่งรายรับ (หรือไม่พบ) = เหมือนไม่มี (ไม่ยืนยันว่ามี id นี้)
        if (alt && !actorCan(ctx.actor, op.action) && (!row || !expenseSide)) throw new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");
        // audit 1214 RV2 (SF2) ▸ ยกเลิกเอกสารฝั่งรายรับต้องดูฝั่งรายรับได้ด้วย (เดิมผู้ถือ doc.void อย่างเดียวยกเลิกใบที่ตัวเองมองไม่เห็นได้ · ฝั่งจ่ายมีด่าน expense.view อยู่แล้ว) ◂
        if (row && !expenseSide && op.action === "account.doc.void" && !actorCan(ctx.actor, "account.doc.view")) throw new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");
        if (row && expenseSide) {
          if (!actorCan(ctx.actor, EXPENSE_VIEW)) throw new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");
          const need = docSideActionOf(op.action, row);
          if (need !== op.action && !actorCan(ctx.actor, need)) {
            throw new ApiError(403, "scope_missing", ctx.actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "The actor does not have the permission required for this operation.", `ต้องการสิทธิ์ ${need}`);
          }
        }
      }
      return inner(ctx);
    },
  };
}

/**
 * audit 1214 S2-A (ของค้างรอบ 2) — op ที่ไม่ได้ผูกเอกสารใบเดียวแต่รู้ชนิดเอกสารจาก input แล้วตรวจฝั่งเองในตัว
 *   (สร้าง · รายการ) ⇒ ด่านแรกรับคีย์ฝั่งรายจ่ายคู่กันด้วย · op อื่นคืนตัวเดิม
 */
const SIDE_CHECKED_IN_HANDLER = new Set(["documents.create", "documents.list"]);
function withSideAlt(op: ApiOp): ApiOp {
  const alt = EXPENSE_SIDE_KEY[op.action];
  return alt && SIDE_CHECKED_IN_HANDLER.has(op.id) ? { ...op, altActions: [alt] } : op;
}

/** 403 แบบเดียวกับด่านแรก — ใช้ใน handler ที่รู้ชนิดเอกสารจาก input (สร้างเอกสาร · รายการตามชนิด · ภาพรวมฝั่งจ่าย) */
export function sideDenied(actor: { denyMessageTh?: string }, need: string): ApiError {
  return new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "The actor does not have the permission required for this operation.", `ต้องการสิทธิ์ ${need}`);
}

/** handler ที่รู้ชนิดเอกสาร: ต้องมีคีย์ตามฝั่งของชนิดนั้น (ฝั่งรายรับ = action เดิม ซึ่งด่านแรกตรวจแล้ว) */
export function assertActorDocSide(actor: Parameters<typeof actorCan>[0], action: string, docType: string | null | undefined): void {
  const need = docSideAction(action, docType);
  if (!actorCan(actor, need)) throw sideDenied(actor, need);
}
