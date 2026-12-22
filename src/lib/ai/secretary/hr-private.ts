// hr-private.ts — ข้อเสนอใบนี้เป็นเรื่องเงิน/เรื่องส่วนตัวของพนักงานไหม (HRAPI-FINAL-FIX · N6)
//   งานของ HR = `isHrSecretKind` ที่เดียว · `approval_decide` เป็นงานกลางของสายอนุมัติ: ตัดสินคำขอของ HR (ใบลา · สลับกะ · แก้เวลา) ก็เป็นเรื่องส่วนตัว
//   ใช้กับสิ่งที่ผู้ตีกลับพิมพ์ ("ลาป่วยบ่อย") — ห้ามเข้าความจำร้าน บทเรียน หรือชุดฝึก
import { tenantDb } from "@/lib/core/db";
import { isHrApprovalEntity } from "@/lib/modules/hr/api/caller";
import { isHrSecretKind } from "@/lib/modules/hr/api/tools";

export async function isHrPrivateProposal(tenantId: string, p: { kind: string; payload: unknown }): Promise<boolean> {
  if (isHrSecretKind(p.kind)) return true;
  if (p.kind !== "approval_decide") return false;
  const x = p.payload && typeof p.payload === "object" ? (p.payload as { requestId?: unknown }) : {};
  if (typeof x.requestId !== "string" || !x.requestId) return true; // ไม่รู้ว่าเป็นคำขอใบไหน (เสนอด้วยคำค้น) = ถือว่าใช่ไว้ก่อน
  const r = await tenantDb({ tenantId }).approvalRequest.findFirst({ where: { id: x.requestId }, select: { entityType: true } });
  return !r || isHrApprovalEntity(r.entityType);
}
