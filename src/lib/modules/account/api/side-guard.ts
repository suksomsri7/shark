// side-guard.ts — audit 1214 รอบ 2 (A): สิทธิ์ฝั่งรายจ่ายของ op ที่ทำกับ "เอกสารใบเดียว" (REST + เครื่องมือ AI ใช้ทะเบียนเดียวกัน)
//
// op ที่ path ขึ้นต้น `/documents/{id}` · `/goods-receipts/{id}` · `/purchase-orders/{id}` รับเอกสารชนิดใดก็ได้
//   ด่านแรก (แกนกลาง runOpAsActor) ตรวจ `op.action` ตามที่ประกาศ (คีย์ฝั่งรายรับ `account.doc.*` หรือคีย์ฝั่งจ่ายของ op ฝั่งจ่ายล้วน)
//   ด่านนี้ (ก่อน handler) อ่านชนิดของเอกสารจริง แล้ว:
//     ฝั่งรายจ่าย + ผู้เรียกดูฝั่งรายจ่ายไม่ได้ (account.expense.view) ⇒ 404 "ไม่พบเอกสาร" (เหมือนเอกสารของร้านอื่น — ไม่ยืนยันว่ามี id นี้)
//     ฝั่งรายจ่าย + ดูได้แต่ไม่มีคีย์คู่ของ action (account.expense.create|issue|approve) ⇒ 403 scope_missing
//   ฝั่งรายรับ/action ที่ไม่ได้แยกฝั่ง (void · payment) = ตามเดิม
// ข้อจำกัด (ตั้งใจ · เปลี่ยนน้อยที่สุด): ผู้ที่มีแต่สิทธิ์ฝั่งรายจ่าย (ไม่มี account.doc.view) ใช้ op เอกสารทั่วไปทาง REST ไม่ได้ — ด่านแรกถามคีย์ฝั่งรายรับ
import { tenantDb } from "@/lib/core/db";
import { ApiError } from "@/lib/api/respond";
import type { ApiOp } from "./op";
import { actorCan } from "./actor";
import { docSideAction, EXPENSE_VIEW, isExpenseDocType } from "../doc-side";

const DOC_SCOPED = /^\/(documents|goods-receipts|purchase-orders)\/\{id\}(\/|$)/;

/** op นี้ทำกับเอกสารใบเดียวที่ระบุใน path ไหม */
export function isDocScopedOp(op: Pick<ApiOp, "path">): boolean {
  return DOC_SCOPED.test(op.path);
}

/** ห่อ handler ของ op ที่ทำกับเอกสารใบเดียวด้วยด่านฝั่งรายจ่าย (op อื่นคืนตัวเดิม) */
export function withDocSideGuard(op: ApiOp): ApiOp {
  if (!isDocScopedOp(op)) return op;
  const inner = op.handler;
  return {
    ...op,
    handler: async (ctx) => {
      const id = ctx.params?.id ?? "";
      if (id) {
        const row = await tenantDb({ tenantId: ctx.actor.tenantId, systemId: ctx.actor.systemId }).accountDocument.findFirst({
          where: { id, tenantId: ctx.actor.tenantId, systemId: ctx.actor.systemId },
          select: { docType: true },
        });
        if (row && isExpenseDocType(row.docType)) {
          if (!actorCan(ctx.actor, EXPENSE_VIEW)) throw new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");
          const need = docSideAction(op.action, row.docType);
          if (need !== op.action && !actorCan(ctx.actor, need)) {
            throw new ApiError(403, "scope_missing", ctx.actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "The actor does not have the permission required for this operation.", `ต้องการสิทธิ์ ${need}`);
          }
        }
      }
      return inner(ctx);
    },
  };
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
