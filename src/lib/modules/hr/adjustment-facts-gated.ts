// adjustment-facts-gated.ts — ข้อเท็จจริงของรายการเพิ่ม/หักหนึ่งแถว + คนหนึ่งคน สำหรับการ์ดยืนยัน (ใบ HRAPI-8) — อ่านอย่างเดียว
//   ด่านเดียวกับปุ่มของแถว (adjustmentGate ใน payroll-gated.ts): คนจริง → ผู้ดูเงินเดือน → ระบบของร้าน → ขอบเขตค่าจ้าง (สาขาประจำ) → คีย์ ณ สาขา
//   แยกไฟล์จาก payroll-gated.ts เพื่อไม่ชนกับใบเงินเดือนอื่น · ผลสร้างทีละช่อง ไม่มีหมายเหตุ/เลขประจำตัว
import { tenantDb } from "@/lib/core/db";
import { canViewPayroll } from "@/lib/core/rbac";
import { payTarget } from "./action-gates";
import { actorRefusal, branchGate, canHr, deny, GATE_CODE, gateAuthOf, memberOfViewer, refusedBy, type Gated, type GatedFail } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import { stockGiveBackClosed } from "./payroll"; // HRAPI-78 · HRAPI-INT-3 X2 ◂
import { adjustmentGate, payCan } from "./payroll-gated";
import { screenOtHoursForViewer, type HrViewer } from "./privacy";
import { employeeUnitsOf, hrScopeOf, inPayScope, isAllBranches, unitNamesOf } from "./scope";
import type { Ctx } from "./service";
import { stockConsentByAdjustment } from "./stock-charge";

export type AdjustmentFacts = {
  id: string; employeeId: string; employeeName: string; unitName: string | null; employeeEnded: boolean; kind: string; amountSatang: number; hours: number | null; periodKey: string; status: string;
  sourceType: string | null; fromCrm: boolean; hasNote: boolean; requesterName: string | null; runId: string | null; runStatus: string | null; runPeriodKey: string | null;
  /** ผู้ดูคนนี้เป็นผู้ยื่น · เงินของแถวพนักงานที่ผูกกับบัญชีผู้ดู */
  requestedByViewer: boolean; ownRow: boolean;
  /** หนังสือยินยอมที่ระบบมีบันทึก (รายการหัก) — ของที่หัก = เลขที่/วันที่ · รายการหักทั่วไป = วันที่บันทึก · null = ไม่มีบันทึก */
  consent: { ref: string | null; day: string } | null;
  /** ยอดสุทธิของคนนี้ในรอบร่างที่รายการผูกอยู่ (ไม่ผูกรอบร่าง = null) */
  draftNetSatang: number | null;
  /** HRAPI-78 ▸ รอบร่างที่ผูกอยู่เป็นเครื่องคิดรุ่น 2 (แก้แล้วดึงข้อมูลใหม่ทั้งรอบ · ผู้กดกลายเป็นผู้สร้าง) · เงินของรายการหักค่าของ (รวมส่วนที่ยกยอดมา) ◂ */
  draftV2: boolean; fromStock: boolean;
};
export async function payAdjustmentFactsAs(ctx: Ctx, viewer: HrViewer, input: { adjustmentId: string; action: "hr.payadjust.approve" | "hr.payadjust.reject" | "hr.payadjust.request" }): Promise<Gated<AdjustmentFacts>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!payCan(viewer, input.action)) return deny(GATE_CODE.forbidden);
  const g = await adjustmentGate(ctx, viewer, input.adjustmentId, input.action);
  if (g) return g;
  const db = tenantDb(ctx);
  const a = await db.hrPayAdjustment.findFirst({
    where: { id: input.adjustmentId, systemId: ctx.systemId },
    select: { id: true, employeeId: true, kind: true, amountSatang: true, hours: true, periodKey: true, status: true, sourceType: true, crmCommissionId: true, note: true, requestedById: true, runId: true, consentAt: true },
  });
  if (!a) return deny(GATE_CODE.notFound);
  const [e, run, asker, stock] = await Promise.all([
    db.hrEmployee.findFirst({ where: { id: a.employeeId }, select: { name: true, unitId: true, linkedUserId: true, active: true, employmentStatus: true } }),
    a.runId ? db.hrPayrollRun.findFirst({ where: { id: a.runId, systemId: ctx.systemId }, select: { status: true, periodKey: true, engineVersion: true, inputDigest: true } }) : null,
    a.requestedById ? tenantDb({ tenantId: ctx.tenantId }).user.findFirst({ where: { id: a.requestedById }, select: { name: true } }) : null,
    a.sourceType === "INVENTORY_ISSUE" ? stockConsentByAdjustment(ctx, viewer, [a.id]) : null,
  ]);
  if (!e) return deny(GATE_CODE.notFound);
  const item = a.runId && String(run?.status) === "DRAFT" ? await db.hrPayrollItem.findFirst({ where: { runId: a.runId, employeeId: a.employeeId }, select: { netSatang: true } }) : null;
  const paper = stock?.get(a.id);
  return {
    ok: true, id: a.id, employeeId: a.employeeId, employeeName: e.name, unitName: e.unitId ? ((await unitNamesOf(ctx.tenantId, [e.unitId])).get(e.unitId) ?? null) : null,
    employeeEnded: !e.active || String(e.employmentStatus ?? "") === "ENDED", kind: String(a.kind), amountSatang: a.amountSatang, hours: a.hours === null ? null : Number(a.hours), periodKey: a.periodKey, status: String(a.status),
    sourceType: a.sourceType === null ? null : String(a.sourceType), fromCrm: a.crmCommissionId !== null, hasNote: !!a.note?.trim(), requesterName: asker?.name ?? null,
    runId: a.runId, runStatus: run ? String(run.status) : null, runPeriodKey: run?.periodKey ?? null, requestedByViewer: a.requestedById === viewer.userId, ownRow: e.linkedUserId === viewer.userId,
    consent: paper ? { ref: paper.ref, day: paper.at } : a.consentAt ? { ref: null, day: a.consentAt.toISOString().slice(0, 10) } : null,
    draftNetSatang: item?.netSatang ?? null,
    draftV2: String(run?.status) === "DRAFT" && run?.engineVersion === 2 && !!run.inputDigest, fromStock: String(a.kind) === "DEDUCTION" && (await stockGiveBackClosed(db, ctx, a.id)), // HRAPI-78 ◂
  };
}

/** คนที่จะยื่นรายการให้: ด่านของฟอร์มยื่น (คีย์ + สาขาประจำ/ยืมตัววันนี้) · `payView` = ผู้ดูยอดของคนนี้ (ผู้ดูเงินเดือน และสาขาประจำอยู่ในขอบเขตค่าจ้าง) */
export type AdjustPersonFacts = { employeeId: string; employeeName: string; unitName: string | null; ended: boolean; payView: boolean; /** แถวพนักงานของผู้ดูเอง */ self: boolean };
export async function adjustPersonAs(ctx: Ctx, viewer: HrViewer, employeeId: string): Promise<Gated<AdjustPersonFacts>> {
  const KEY = "hr.payadjust.request";
  const no: GatedFail | null = actorRefusal(viewer) ?? (canHr(viewer, KEY) ? null : deny(GATE_CODE.forbidden));
  if (no) return no;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const t = await branchGate(() => payTarget(gateAuthOf(viewer), ctx, employeeId, new Date()));
  if (refusedBy(t)) return t;
  if (!canHr(viewer, KEY, t.value.unitId)) return deny(GATE_CODE.forbidden);
  const e = await tenantDb(ctx).hrEmployee.findFirst({ where: { id: employeeId }, select: { name: true, unitId: true, active: true, employmentStatus: true, linkedUserId: true } });
  if (!e) return deny(GATE_CODE.notFound);
  const scope = hrScopeOf(viewer);
  const inPay = isAllBranches(scope) || inPayScope(scope, (await employeeUnitsOf(ctx, employeeId))?.unitId);
  return {
    ok: true, employeeId, employeeName: e.name, unitName: e.unitId ? ((await unitNamesOf(ctx.tenantId, [e.unitId])).get(e.unitId) ?? null) : null,
    ended: !e.active || String(e.employmentStatus ?? "") === "ENDED", payView: canViewPayroll(memberOfViewer(viewer)) && inPay, self: e.linkedUserId === viewer.userId,
  };
}
/** ชั่วโมง OT นอกตารางของผู้ที่ไม่ดูยอด = คำตอบกลางเดียวกับหน้าจอ (ก่อนอ่านอะไรที่ขึ้นกับค่าจ้าง) */
export const offGridHoursText = (payView: boolean, kind: string, hours: number | undefined): string | null => screenOtHoursForViewer(payView, { kind, ...(hours === undefined ? {} : { hours }) })?.message ?? null;
/** รอบร่างของงวดนี้ + ยอดสุทธิของคนนี้ในรอบร่าง — เฉพาะเมื่อผู้ดูเห็นยอดของคนนี้ (ผู้เรียกตรวจ payView ก่อน) */
export async function draftOfPeriod(ctx: Ctx, employeeId: string, periodKey: string): Promise<{ status: string; netSatang: number | null } | null> {
  const db = tenantDb(ctx);
  const run = await db.hrPayrollRun.findFirst({ where: { systemId: ctx.systemId, periodKey, status: { not: "REVERSED" } }, select: { id: true, status: true } });
  if (!run) return null;
  const item = await db.hrPayrollItem.findFirst({ where: { runId: run.id, employeeId }, select: { netSatang: true } });
  return { status: String(run.status), netSatang: item?.netSatang ?? null };
}
/** HRAPI-78 ▸ F5: งวดของรอบล่าสุดที่มีผลซึ่งมีพนักงานคนนี้ (ไม่มียอดเงิน) ◂ */
export async function latestRunPeriodOf(ctx: Ctx, employeeId: string): Promise<string | null> {
  return (await tenantDb(ctx).hrPayrollRun.findFirst({ where: { systemId: ctx.systemId, status: { not: "REVERSED" }, items: { some: { employeeId } } }, select: { periodKey: true }, orderBy: { periodKey: "desc" } }))?.periodKey ?? null;
}
/** แถวพนักงานในระบบนี้ที่ผูกกับบัญชีของผู้ดูเอง (รวมที่พ้นสภาพ — กติกา "ของตัวเอง" ของยอดยกมาเทียบ linkedUserId ตรง ๆ) */
export async function selfEmployeeIdOf(ctx: Ctx, viewer: HrViewer): Promise<string[]> {
  return actorRefusal(viewer) ? [] : (await tenantDb(ctx).hrEmployee.findMany({ where: { systemId: ctx.systemId, linkedUserId: viewer.userId }, select: { id: true }, take: 50 })).map((e) => e.id);
}
/** HRAPI-78 ▸ N8: ร้านนี้สร้างไฟล์ ภ.ง.ด.1ก ของปีภาษีนี้ไปแล้วไหม — ผู้ดูเงินเดือนเท่านั้น (อื่น = false) ◂ */
export async function annualFilingMadeAs(ctx: Ctx, viewer: HrViewer, taxYear: number): Promise<boolean> {
  if (actorRefusal(viewer) || !payCan(viewer, "hr.payroll.pay")) return false;
  return !!(await tenantDb(ctx).hrFilingFile.findFirst({ where: { systemId: ctx.systemId, kind: "PND1A", period: String(taxYear) }, select: { id: true } }));
}
