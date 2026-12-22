// serialize-adjust.ts — คำตอบของรายการเพิ่ม/หัก · หักค่าของ · ยอดยกมาต้นปี (ใบ HRAPI-8) — ทีละช่อง ไม่ spread แถว
//   ไม่มีชื่อคนในคำตอบงานเขียน · ไม่มีหมายเหตุ/รายละเอียดที่พิมพ์/เลขที่หนังสือยินยอม · ยอดเงินคืนเฉพาะที่ผู้ทำเห็นอยู่แล้ว
import type { MyFiledStockCharge } from "../stock-charge";

export const serializeRequested = (r: { adjustmentId: string; status: string; amountSatang?: number }, period: string) => ({ adjustmentId: r.adjustmentId, status: r.status, period, ...(r.amountSatang === undefined ? {} : { amountSatang: r.amountSatang }) });
export const serializeDecided = (r: { adjustmentId: string; status: string; movedTo?: string }) => ({ adjustmentId: r.adjustmentId, status: r.status, ...(r.movedTo ? { movedTo: r.movedTo } : {}) });
export const serializeMoved = (r: { adjustmentId: string; movedFrom?: string; movedTo?: string }) => ({ adjustmentId: r.adjustmentId, movedFrom: r.movedFrom ?? null, movedTo: r.movedTo ?? null });
export const serializeStockRequested = (r: { chargeId: string; adjustmentId: string; periodKey: string; movementId: string | null }) => ({ chargeId: r.chargeId, adjustmentId: r.adjustmentId, status: "PENDING", period: r.periodKey, stockTaken: r.movementId !== null });
export const serializeStockWithdrawn = (chargeId: string, r: { outcome: string; refundOwedSatang?: number }, money: boolean) => ({ chargeId, outcome: r.outcome, ...(money && r.refundOwedSatang !== undefined ? { refundOwedSatang: r.refundOwedSatang } : {}) });
/** รายการที่ฉันยื่นและยังรออนุมัติ — ไม่มียอดเงิน/ต้นทุน (เท่าหน้าจอของผู้ยื่น) */
export const serializeMyFiled = (r: MyFiledStockCharge) => ({ chargeId: r.id, kind: r.kind, employeeName: r.employeeName, itemName: r.itemName, description: r.description, qty: r.qty, period: r.periodKey, createdAt: r.createdAt });
export const serializeOpeningSaved = (employeeId: string, taxYear: number, rev: number, warnings: readonly string[]) => ({ employeeId, taxYear, rev, warnings: [...warnings] });
export const serializeOpeningBulk = (taxYear: number, r: { saved: { employeeId: string; rev: number }[]; unchanged: number; warnings: { employeeId: string; warning: string }[] }) => ({
  taxYear, saved: r.saved.map((s) => ({ employeeId: s.employeeId, rev: s.rev })), unchanged: r.unchanged, warnings: r.warnings.map((w) => ({ employeeId: w.employeeId, warning: w.warning })),
});
