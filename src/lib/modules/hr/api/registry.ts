// registry.ts — ทะเบียนกลางของ op ระบบงานบุคคล (ใบ H4.8 · brief §4 · แบบ pos/api/registry.ts)
//
// 🔴 "ทะเบียนเดียว หลายทางออก": op ที่ลงทะเบียนที่นี่คือแหล่งความจริงเดียวของ
//    (1) REST `/api/v1/hr/*`  (2) OpenAPI + คู่มือ docs/api/HR-API.md + สกิล `shark-hr-api` (references/endpoints.md)
//    ⇒ เพิ่ม endpoint = เพิ่ม op ที่ `ops/*.ts` แล้วต่อเข้าทะเบียนนี้ที่เดียว
//    (3) เครื่องมือผู้ช่วย AI / MCP (`tools.ts` — op ที่ประกาศ `tool`) · HRAPI-0
// ช่องทางของแต่ละ op = `hr.channel` (access.ts) — REST เรียกได้เฉพาะ op ที่ไม่ใช่ `tool`
// 🔴 ไม่มีวันลงทะเบียน (มติ R3): ตั้ง PIN · ลงเวลา (จอลงเวลา/GPS/POS) · ออกคีย์ · รหัสผูก LINE · ไฟล์แนบใบลา · เลขบัตรเต็มในทะเบียนลูกจ้าง
import { allowedMethodsIn, matchOpIn } from "@/lib/api/dispatch";
import type { HrApiOp } from "./op";
import { BANK_FILE_OPS } from "./ops/bank-files"; // HRAPI-9 ◂
import { CERT_WRITE_OPS } from "./ops/certs-write"; // HRAPI-9 ◂
import { EMPLOYEES_OPS } from "./ops/employees";
import { FILE_DOWNLOAD_OPS } from "./ops/files-download"; // HRAPI-9 ◂
import { FILING_WRITE_OPS } from "./ops/filings-write"; // HRAPI-9 ◂
import { LEAVE_OPS } from "./ops/leave";
import { PAYSLIPS_OPS } from "./ops/payslips";
import { PEOPLE_READ_OPS } from "./ops/people-read"; // HRAPI-1 ◂
import { REPORTS_OPS } from "./ops/reports";
import { REQUESTS_READ_OPS } from "./ops/requests-read"; // HRAPI-1 ◂
import { ROSTER_OPS } from "./ops/roster";
import { SETTINGS_READ_OPS } from "./ops/settings-read"; // HRAPI-1 ◂
import { TIME_READ_OPS } from "./ops/time-read"; // HRAPI-1 ◂
import { SETTINGS_ROW_OPS } from "./ops/settings"; // HRAPI-5 ◂
import { SETTINGS_POLICY_OPS } from "./ops/settings-policies"; // HRAPI-5 ◂
import { CHECKLIST_WRITE_OPS } from "./ops/checklist-write"; // HRAPI-2 ◂
import { REQUESTS_WRITE_OPS } from "./ops/requests-write"; // HRAPI-2 ◂
import { ROSTER_WRITE_OPS } from "./ops/roster-write"; // HRAPI-2 ◂
import { API_KEYS_OPS } from "./ops/api-keys"; // HRAPI-4 ◂
import { EMPLOYEES_WRITE_OPS } from "./ops/employees-write"; // HRAPI-4 ◂
import { LIFECYCLE_WRITE_OPS } from "./ops/lifecycle-write"; // HRAPI-4 ◂
import { REQUESTS_DECIDE_OPS } from "./ops/requests-decide"; // HRAPI-3 ◂
import { TIME_DECIDE_OPS } from "./ops/time-decide"; // HRAPI-3 ◂
import { PAYROLL_PREP_OPS } from "./ops/payroll-prep"; // HRAPI-6 ◂
import { PAYROLL_READ_OPS } from "./ops/payroll-read"; // HRAPI-6 ◂
import { STATUTORY_READ_OPS } from "./ops/statutory-read"; // HRAPI-6 ◂
import { PAYROLL_RUN_WRITE_OPS } from "./ops/payroll-run-write"; // HRAPI-7 ◂
import { PAYROLL_SETTINGS_WRITE_OPS } from "./ops/payroll-settings-write"; // HRAPI-7 ◂
import { SALARY_PROFILE_WRITE_OPS } from "./ops/salary-profile-write"; // HRAPI-7 ◂
import { PAY_ADJUST_WRITE_OPS } from "./ops/pay-adjust-write"; // HRAPI-8 ◂
import { STOCK_CHARGE_WRITE_OPS } from "./ops/stock-charge-write"; // HRAPI-8 ◂
import { OPENING_YTD_WRITE_OPS } from "./ops/opening-ytd-write"; // HRAPI-8 ◂
import { ME_READ_OPS } from "./ops/me-read"; // HRAPI-10 ◂
import { ME_PAY_OPS } from "./ops/me-pay"; // HRAPI-10 ◂
import { ME_REQUESTS_OPS } from "./ops/me-requests"; // HRAPI-11 ◂

export * from "./op";

/** ทุก op ของ API ระบบงานบุคคล — เรียงตามตาราง brief §4 */
export const HR_OPS: HrApiOp[] = [
  ...EMPLOYEES_OPS, ...ROSTER_OPS, ...LEAVE_OPS, ...REPORTS_OPS, ...PAYSLIPS_OPS,
  ...PEOPLE_READ_OPS, ...TIME_READ_OPS, ...REQUESTS_READ_OPS, ...SETTINGS_READ_OPS, // HRAPI-1 ◂
  ...SETTINGS_ROW_OPS, ...SETTINGS_POLICY_OPS, // HRAPI-5 ◂
  ...ROSTER_WRITE_OPS, ...REQUESTS_WRITE_OPS, ...CHECKLIST_WRITE_OPS, // HRAPI-2 ◂
  ...EMPLOYEES_WRITE_OPS, ...LIFECYCLE_WRITE_OPS, ...API_KEYS_OPS, // HRAPI-4 ◂
  ...REQUESTS_DECIDE_OPS, ...TIME_DECIDE_OPS, // HRAPI-3 ◂
  ...PAYROLL_READ_OPS, ...PAYROLL_PREP_OPS, ...STATUTORY_READ_OPS, // HRAPI-6 ◂
  ...SALARY_PROFILE_WRITE_OPS, ...PAYROLL_RUN_WRITE_OPS, ...PAYROLL_SETTINGS_WRITE_OPS, // HRAPI-7 ◂
  ...PAY_ADJUST_WRITE_OPS, ...STOCK_CHARGE_WRITE_OPS, ...OPENING_YTD_WRITE_OPS, // HRAPI-8 ◂
  ...BANK_FILE_OPS, ...FILING_WRITE_OPS, ...CERT_WRITE_OPS, ...FILE_DOWNLOAD_OPS, // HRAPI-9 ◂
  ...ME_READ_OPS, ...ME_PAY_OPS, ...ME_REQUESTS_OPS, // HRAPI-10/11 ◂
];

/** หา op ที่ตรงทั้ง method และ path */
export function matchOp(method: string, segments: string[]): { op: HrApiOp; params: Record<string, string> } | null {
  return matchOpIn(HR_OPS, method, segments) as { op: HrApiOp; params: Record<string, string> } | null;
}

/** method ที่ path นี้รองรับ (หัว `Allow` ของ 405) */
export function allowedMethods(segments: string[]): string[] {
  return allowedMethodsIn(HR_OPS, segments);
}
