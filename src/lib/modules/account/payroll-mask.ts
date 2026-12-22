// payroll-mask.ts — audit 1214 A2 (มติข้อ 12 ส่วนเงินเดือน): รายการบัญชีเงินเดือนจากระบบ HR ในสมุดรายวัน/แยกประเภท/ไฟล์ส่งออก
//   สำหรับผู้ที่ไม่มี `hr.payroll.read` (สิทธิ์ดูเงินเดือนของระบบ HR):
//     · สมุดรายวัน (รายการ · ใบสำคัญ · สมุดรายวันพิมพ์/ส่งออก · ZIP สมุด · ชุดปิดบัญชี) — ใบสำคัญเงินเดือน 1 ใบ = บรรทัดเดียว
//       "เงินเดือน (รายละเอียดจำกัดสิทธิ์)" ยอดรวมเดบิต/เครดิตของใบ (ไม่แยกบัญชี: เงินเดือนสุทธิ · ภาษีหัก ณ ที่จ่าย · ประกันสังคม · ลูกหนี้/หักค่าเสียหายพนักงาน
//       ซึ่งในร้านเล็กบอกค่าจ้างรายคนได้) · คำอธิบาย/หมายเหตุบรรทัด/ไฟล์แนบของใบ = ซ่อน
//     · บัญชีแยกประเภท (รายบัญชี) — ยอดของบรรทัดคงไว้ (ยอดคงเหลือสะสม = งบทดลอง/งบการเงินที่ report.view เห็นอยู่แล้ว) · คำอธิบาย = ป้ายเดียวกัน
//   งบทดลอง/งบการเงิน (ยอดรวมต่อบัญชี) ไม่เปลี่ยน — ยอดรวมของสมุดรายวัน (เดบิต = เครดิต) ไม่เปลี่ยน
//   ฟังก์ชันอ่านของสมุด "ปิดไว้ก่อน" (ไม่ส่ง showPayroll = ปิด) — ผู้เรียกที่มีสิทธิ์ต้องส่ง true เอง (fail-closed)
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import type { ApiActor } from "@/lib/api/actor";
import { tenantDb } from "@/lib/core/db";

export const PAYROLL_MASK_LABEL = "เงินเดือน (รายละเอียดจำกัดสิทธิ์)";
/** refType ของใบสำคัญที่ระบบเงินเดือนลง (gl.ts PAYROLL_REF_TYPE) */
const PAYROLL_REF = "hr-payroll";
/** JV มือที่ระบบเงินเดือนลง (gl.ts — คีย์กันซ้ำ `AccountManualJV#<runId>#HR_PAYROLL_V1:<figures>`) */
const PAYROLL_JV_MARK = "#HR_PAYROLL_V1:";
export const HR_PAYROLL_READ = "hr.payroll.read";

/** ใบสำคัญนี้มาจากระบบเงินเดือนไหม (ต้องอ่าน `idempotencyKey` มาด้วยเพื่อจับ JV มือของเงินเดือน) */
export function isPayrollEntry(e: { refType: string | null; idempotencyKey?: string | null }): boolean {
  if (e.refType === PAYROLL_REF) return true;
  return e.refType === "AccountManualJV" && (e.idempotencyKey ?? "").includes(PAYROLL_JV_MARK);
}

/** audit 1214 RV3 (M1) ▸ ข้อมูลใบสำคัญที่ตัวระบุเงินเดือนต้องใช้ */
export type PayrollProbe = { id: string; refType: string | null; idempotencyKey?: string | null; reversalOfId?: string | null; book?: string | null };

/**
 * audit 1214 RV3 (M1) ▸ ตัวระบุเงินเดือนแบบ fail-closed สำหรับชุดใบสำคัญที่ผู้อ่านถืออยู่ — เครื่องหมาย (refType/คีย์) **หรือ**
 *   ใบที่รอบจ่ายเงินเดือนผูกไว้ (`HrPayrollRun.journalEntryId` ผ่าน facade ของ HR — JV รุ่น 1 แบบไม่มีคีย์ทั้งหมดก่อน H3.7)
 *   **หรือ** ใบกลับรายการของใบเงินเดือน (reversalOfId ชี้ใบที่ผูก/มีเครื่องหมาย — คีย์ใบกลับ `…#REVERSAL:` ไม่มีเครื่องหมายเอง)
 *   ถามเฉพาะใบ refType `AccountManualJV` เล่ม PAYMENTS ที่ยังไม่มีเครื่องหมาย (ตัวลงรุ่น 1 ทั้งสองแบบ) ⇒ หน้าที่ไม่มีใบแบบนี้ = ไม่มีคิวรีเพิ่ม
 */
export async function payrollMatcher(tenantId: string, entries: PayrollProbe[]): Promise<(e: PayrollProbe) => boolean> {
  // ตัวลงรุ่น 1 ทั้งสองแบบลงเล่ม PAYMENTS เสมอ (ใบกลับคงเล่มเดิม) ⇒ ใบมือเล่มอื่นไม่ต้องถาม · ไม่รู้เล่ม = ถาม (fail-closed)
  const cand = entries.filter((e) => e.refType === "AccountManualJV" && !isPayrollEntry(e) && (e.book == null || e.book === "PAYMENTS"));
  if (cand.length === 0) return (e) => isPayrollEntry(e);
  const revIds = [...new Set(cand.map((e) => e.reversalOfId).filter((x): x is string => !!x))];
  const origs = revIds.length
    ? await tenantDb({ tenantId }).$queryRaw<{ id: string; refType: string | null; idempotencyKey: string | null }[]>`
        SELECT "id", "refType", "idempotencyKey" FROM "AccountJournalEntry" WHERE "tenantId" = ${tenantId} AND "id" = ANY(${revIds}::text[])`
    : [];
  const hr = await import("@/lib/modules/hr");
  const linked = new Set(await hr.payrollJournalEntryIds(tenantId, [...cand.map((e) => e.id), ...revIds]));
  const origMarked = new Set(origs.filter((o) => isPayrollEntry(o)).map((o) => o.id));
  return (e) =>
    isPayrollEntry(e) || linked.has(e.id) || (!!e.reversalOfId && (linked.has(e.reversalOfId) || origMarked.has(e.reversalOfId)));
}

/** สมาชิก/บทบาทนี้ดูรายละเอียดเงินเดือนได้ไหม (สิทธิ์ของระบบ HR — เจ้าของ/ผู้จัดการผ่านตามกติกาเดิมของแพลตฟอร์ม) */
export function canSeePayroll(ctx: MembershipCtx | null | undefined): boolean {
  return !!ctx && evaluate(ctx, { module: "hr", action: HR_PAYROLL_READ });
}

/** ผู้เรียก REST/เครื่องมือ AI ดูรายละเอียดเงินเดือนได้ไหม — คีย์ = scope ของคีย์ · คนกดยืนยัน = สมาชิกภาพ · ผู้ช่วย = ผู้ถาม */
export function actorCanSeePayroll(actor: ApiActor): boolean {
  if (actor.kind === "apikey") return actor.scopes.includes(HR_PAYROLL_READ);
  if (actor.kind === "user") return canSeePayroll(actor.membership);
  const a = actor.asker;
  if (!a || a.role === "CUSTOMER" || a.payHidden === true) return false;
  return canSeePayroll({ role: a.role, unitAccess: a.unitAccess, permissions: a.permissions });
}

/** HRAPI-FINAL-FIX (B1) ▸ ผู้ถามมาทางแอปภายนอกที่ไม่ได้รับอนุญาตเรื่องเงินเดือน — ยอดที่รวมมาจากระบบเงินเดือน (ภ.ง.ด.1 · รอบที่ยังไม่ลงบัญชี) ต้องไม่ออก แม้คนนั้นเองเห็นในหน้าบัญชี ◂ */
export const payHiddenFrom = (actor: ApiActor): boolean => actor.asker?.payHidden === true;

/** บรรทัดเดียวแทนทั้งใบ (รูปแบบบรรทัดของสมุดรายวัน v2) */
export function maskedJournalLine(entryId: string, totalDebit: number, totalCredit: number) {
  return { id: `${entryId}:payroll`, accountId: "", code: "", name: PAYROLL_MASK_LABEL, note: null, contactName: null, debit: totalDebit, credit: totalCredit, suspense: false };
}
