// ops/payslips.ts — ประวัติสลิปรายปี · สลิปรายงวด (ใบ H4.8 · brief §4 ข้อ 13–14 · มติ Q7/Q9 · O1)
//   ตัวอ่านเดียวกับหน้าจอ: payslip.ts slipHistory / slipForViewer — อ่านสมาชิกภาพจริงจากฐาน ⇒ ผู้ดู = hrOpViewer (ผู้ออกคีย์ = เจ้าของร้าน · คน = ผู้ดูเงินเดือนตามสาขาของเขา)
//   คำตอบผ่าน serializer (ไม่มี bankMasked · ไม่มีลิงก์) · สลิปที่ยังไม่ออก/ถูกถอน = 409 state_conflict · ไม่พบ/ไม่มีสิทธิ์ = 404 เดียวกัน
//   ถังเพดาน report · ทุกการอ่านที่ส่งข้อมูลออก = ประวัติ 1 แถว (R8: id + ปีภาษีเท่านั้น) ก่อนตอบ
import { z } from "zod";
import { auditPayRead, endedEmployeeIds, hrOpViewer } from "../actor";
import { hrNotFound, hrStateConflict } from "../http-errors";
import { defineHrOp, type HrApiOp } from "../op";
import { serializeHistory, serializeSlip } from "../serialize";
import { SLIP_TEXT } from "../../payslip-rules";

// โหลดตอนเรียก: payslip.ts ลาก `@/lib/env` (ทะเบียนนี้ถูกทะเบียน AI โหลดในโหมดไร้ env — fitness F10)
const svc = () => import("../../payslip");

const TEST = "qc-hr-h4.8";

const history = defineHrOp({
  id: "payslips.history",
  method: "GET",
  path: "/employees/{employeeId}/payslips",
  kind: "read",
  rate: "report",
  action: "hr.payroll.read",
  summary: "Issued payslips of one employee in one tax year with the yearly totals (satang). unpaid true = approved but not paid yet: payDate is null, plannedPayDate is only the date the shop plans, and the slip is not in the totals; netSatang null = the payslip data has a problem. opening = figures from before the shop used the system, already included in the yearly income, tax and social security; null = none. Audited. No bank details and no links. An ended employee answers 404 not_found like an unknown id.",
  label: "ประวัติสลิปเงินเดือนรายปี",
  tool: { name: "hr_payslips_history", skill: "hr_payroll" },
  test: TEST,
  input: z.object({ taxYear: z.coerce.number().int().min(2000).max(2400).describe("Tax year (Gregorian), e.g. 2026.") }).strict(),
  async handler({ actor, params, input }) {
    const viewer = await hrOpViewer(actor);
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    // brief ไม่ได้เปิดสลิปของพนักงานที่พ้นสภาพ ⇒ 404 เหมือน id ที่ไม่มี (มติรอบแก้ ข้อ 5)
    if ((await endedEmployeeIds(ctx)).has(params.employeeId ?? "")) throw hrNotFound();
    const h = await (await svc()).slipHistory(ctx, viewer, { employeeId: params.employeeId ?? "", taxYear: input.taxYear });
    if (!h.ok) throw hrNotFound();
    await auditPayRead(actor, "hr.api.payslip.history", "HrEmployee", h.employeeId, { employeeId: h.employeeId, taxYear: input.taxYear });
    return serializeHistory(h);
  },
});

const STATE_TEXT: Record<string, string> = { DRAFT: SLIP_TEXT.notIssued, NOT_FINAL: SLIP_TEXT.notFinal, WITHDRAWN: SLIP_TEXT.withdrawn };

const slipGet = defineHrOp({
  id: "payslips.get",
  method: "GET",
  path: "/payslips/{runId}/{employeeId}",
  kind: "read",
  rate: "report",
  action: "hr.payroll.read",
  summary: "One issued payslip (earnings, deductions, net, SSO, satang). unpaid true = approved but the money has not been paid yet: payDate is null and plannedPayDate is only the date the shop plans; never say it was paid. A run that is still a draft, not finished or reversed answers 409 state_conflict. Audited. No bank details. An ended employee answers 404 not_found like an unknown id.",
  label: "สลิปเงินเดือน",
  tool: { name: "hr_payslips_get", skill: "hr_payroll", hint: "Get runId from hr_payslips_history." },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor, params }) {
    const viewer = await hrOpViewer(actor);
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    if ((await endedEmployeeIds(ctx)).has(params.employeeId ?? "")) throw hrNotFound();
    const s = await (await svc()).slipForViewer(ctx, viewer, { runId: params.runId ?? "", employeeId: params.employeeId ?? "" });
    if (!s.ok) {
      if (s.code === "SLIP_DATA") throw hrStateConflict(s.reason);
      throw hrNotFound();
    }
    if (s.state !== "ISSUED") throw hrStateConflict(STATE_TEXT[s.state] ?? SLIP_TEXT.notIssued);
    await auditPayRead(actor, "hr.api.payslip.read", "HrPayrollRun", s.runId, { runId: s.runId, employeeId: params.employeeId ?? "" });
    return serializeSlip(s);
  },
});

export const PAYSLIPS_OPS: HrApiOp[] = [history, slipGet];
