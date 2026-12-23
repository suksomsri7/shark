// action-gates.ts — ด่านสาขา/เป้าหมายของ server action งานบุคคล (ใบ HRAPI-SVC) — ย้ายมาจาก actions.ts และ payroll-actions.ts โดยไม่เปลี่ยนพฤติกรรม
//   เหตุที่ย้าย: ไฟล์ "use server" ส่งออกตัวช่วยเหล่านี้ไม่ได้ ⇒ ตัวห่อ `*-gated.ts` (ที่ API/MCP เรียก) ต้องใช้ฟังก์ชัน "ตัวเดียวกัน" กับหน้าจอ ไม่ใช่สำเนา
//   ไฟล์นี้ไม่อ่าน session · ไม่มีด่านคีย์ (assertHrCan ยังอยู่ในไฟล์ action แต่ละไฟล์ — ratchet F6 / H1.1 S5.10) · ปฏิเสธ = โยน HrBranchError ข้อความไทยคงที่ ◂
import type { MembershipCtx } from "@/lib/core/rbac";
import { thaiDateKey } from "@/lib/ui/date"; // HR H4.4 ◂
import { getEmployee, type Ctx } from "./service";
import { employeeUnitsOf, homeUnitTarget, HrBranchError, hrScopeOf, inPayScope, isAllBranches, PAY_SCOPE_NO_ACCESS_TEXT, unitTargetOf } from "./scope";

/** ส่วนของผลลัพธ์ requireTenant() ที่ด่านนี้ใช้ — ตัวห่อส่ง `{ active: viewer }` */
export type GateAuth = { active: { role: MembershipCtx["role"]; unitAccess: unknown } };

/**
 * HR H1.1 ▸ R5 สาขาของพนักงานเป้าหมาย: ระดับพนักงาน (ไม่มี `day`) = สาขาประจำ · แถวที่มีวันที่ = สาขาประจำ หรือยืมตัวที่ครอบวันนั้น
 * นอกสาขา / ยังไม่ระบุสาขา (ผู้กดไม่ใช่ผู้ดูแลทุกสาขา) ⇒ HrBranchError ข้อความไทยคงที่ · ไม่พบ ⇒ {} (service ตอบ "ไม่พบพนักงาน" ตามเดิม) ◂
 */
export async function hrTarget(auth: GateAuth, ctx: Ctx, employeeId: string, day?: Date): Promise<{ unitId?: string }> {
  const emp = await employeeUnitsOf(ctx, employeeId);
  if (!emp) return {};
  const t = unitTargetOf(hrScopeOf(auth.active), emp, day);
  if (!t.ok) throw new HrBranchError(t.reason);
  return t.unitId ? { unitId: t.unitId } : {};
}
/** HR H1.1 ▸ ข้อความไทยคงที่ของ HrBranchError (ข้อความที่ scope.ts เขียนเอง — ไม่ใช่ข้อความระบบ) · อื่น ๆ = null ⇒ ผู้เรียก throw ต่อ ◂ */
export function branchText(x: unknown): string | null {
  return x instanceof HrBranchError ? x.message : null;
}
/** HR H1.1 ▸ สาขาประจำที่ผู้กดเลือกให้พนักงาน (สร้างใหม่ / ย้าย) — ต้องอยู่ในสาขาของผู้กด · ไม่ระบุ = เฉพาะผู้ดูแลทุกสาขา ◂ */
// HR H1.1 R12 ▸ R12.1: unitId = ค่าที่เก็บลงแถว · checkUnit = ค่าที่ส่งเข้า assertCan (เฉพาะผู้ที่จำกัดสาขาเป็นรายการ — ทุกสาขาไม่ส่ง) ◂
export async function hrHomeTarget(auth: GateAuth, ctx: Ctx, unitId: string | null): Promise<{ unitId?: string; checkUnit?: string }> {
  const scope = hrScopeOf(auth.active);
  const t = await homeUnitTarget(ctx, scope, unitId);
  if (!t.ok) throw new HrBranchError(t.reason);
  if (!t.unitId) return {};
  return isAllBranches(scope) ? { unitId: t.unitId } : { unitId: t.unitId, checkUnit: t.unitId };
}

/** HR H4.4 ▸ วันสิ้นสุดที่บันทึกไว้ (ไม่เกินวันนี้ตามเวลาไทย) — ไม่มี/อนาคต = undefined (lifecycle ใช้วันนี้) ◂ */
export async function keptEndDate(ctx: Ctx, employeeId: string, fromForm?: string | null): Promise<string | undefined> {
  const today = thaiDateKey(new Date());
  if (typeof fromForm === "string" && fromForm.trim()) return fromForm.trim();
  const d = (await getEmployee(ctx, employeeId))?.endDate;
  const day = d ? d.toISOString().slice(0, 10) : "";
  return day && day <= today ? day : undefined;
}

// ─────────── HR-SCREENFIX-1223 ▸ กติกาเดียวของหน้าจอและ API (B5 B15 B16) ───────────
export const PROBATION_STEP_TH = "พนักงานคนนี้อยู่ระหว่างทดลองงาน — เปลี่ยนเป็นประจำได้ด้วยปุ่ม “ผ่านทดลองงาน” เท่านั้น แก้สถานะในฟอร์มนี้ไม่ได้";
/** คนที่ยังทำงานและทดลองงานอยู่: ฟอร์มโปรไฟล์คงสถานะไว้ หรือสิ้นสุดการจ้างได้เท่านั้น (ว่าง = ก้าวแรกของการข้ามด่าน ⇒ ปฏิเสธด้วย) · ไม่ส่งช่องนี้ = ไม่แตะ */
export function probationStepRefusal(emp: { active: boolean; employmentStatus: unknown } | null, next: unknown): string | null {
  return emp?.active && emp.employmentStatus === "PROBATION" && next !== undefined && next !== "PROBATION" && next !== "ENDED" ? PROBATION_STEP_TH : null;
}
export const RESTORE_STILL_TH = "พนักงานคนนี้ยังทำงานอยู่ ไม่ต้องกู้คืน";
export const RESTORE_END_DATE_TH = "พนักงานคนนี้มีวันสิ้นสุดงานเดิมค้างอยู่ — เลือกก่อนว่าจะล้างวันนั้น (กลับเข้ารอบเงินเดือน) หรือเก็บไว้";
export function restoreRefusal(emp: { active: boolean; employmentStatus: unknown; endDate: Date | null } | null, clearEndDate: boolean | undefined): { code: "STILL_ACTIVE" | "STATUS_ENDED" | "END_DATE_CHOICE"; reason: string } | null {
  if (!emp) return null; // ไม่พบ = บริการตอบเอง
  if (emp.active) return { code: "STILL_ACTIVE", reason: RESTORE_STILL_TH };
  if (emp.employmentStatus === "ENDED") return { code: "STATUS_ENDED", reason: "" };
  return emp.endDate && clearEndDate === undefined ? { code: "END_DATE_CHOICE", reason: RESTORE_END_DATE_TH } : null;
}

// ─────────── เงินเดือน (เดิมอยู่ใน payroll-actions.ts) ───────────
// HR H1.1 R12 ▸ R12.3 (M-2): รอบจ่าย = ทั้งระบบ HR (HQ20 · มติ 8 = รูปร่างของรอบ) ⇒ สร้าง/อนุมัติ/จ่าย/กลับรายการ/ลบร่าง/คำนวณใหม่
//   ต้องเป็นผู้ดูแลทุกสาขา (OWNER · "*" · []) · ผู้ดูเงินเดือนที่จำกัดสาขาเป็นรายการ ⇒ ข้อความคงที่ ไม่เขียนอะไร ◂
export const RUN_ALL_BRANCHES_TH = "รอบจ่ายเงินเดือนครอบคลุมทุกสาขา — ต้องเป็นผู้ดูแลทุกสาขาจึงทำรายการได้";
export function assertRunAllBranches(auth: GateAuth): void {
  if (!isAllBranches(hrScopeOf({ role: auth.active.role, unitAccess: auth.active.unitAccess }))) throw new HrBranchError(RUN_ALL_BRANCHES_TH);
}
/** HR H1.1 ▸ สาขาของพนักงานเป้าหมาย (ระดับพนักงาน = สาขาประจำ · `day` = รวมยืมตัวที่ครอบวันนั้น) — นอกสาขา = HrBranchError ◂ */
export async function payTarget(auth: GateAuth, ctx: Ctx, employeeId: string | null, day?: Date, pay = false): Promise<{ unitId?: string }> { // HR PREPROD-1 ▸ + pay (R4) ◂
  const emp = employeeId ? await employeeUnitsOf(ctx, employeeId) : null;
  // HR PREPROD-1 ▸ R4 (`pay` = แตะรายการเงินของแถวที่มีอยู่: ตัดสิน · ลบ · ย้ายงวด): ผู้ดูที่จำกัดสาขา — ไม่พบแถว/พนักงาน หรือสาขาประจำนอกขอบเขต (ยืมตัวไม่นับ)
  //   ⇒ คำตอบเดียวกัน PAY_SCOPE_NO_ACCESS_TEXT · ผู้ดูทุกสาขา = ทางเดิม ◂
  const pscope = hrScopeOf({ role: auth.active.role, unitAccess: auth.active.unitAccess }); // HR PREPROD-1 ◂
  if (pay && !isAllBranches(pscope)) { if (!emp || !inPayScope(pscope, emp.unitId)) throw new HrBranchError(PAY_SCOPE_NO_ACCESS_TEXT); return { unitId: emp.unitId! }; } // HR PREPROD-1 ◂
  if (!emp) return {};
  const t = unitTargetOf(hrScopeOf({ role: auth.active.role, unitAccess: auth.active.unitAccess }), emp, day);
  if (!t.ok) throw new HrBranchError(t.reason);
  return t.unitId ? { unitId: t.unitId } : {};
}
