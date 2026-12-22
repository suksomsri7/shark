// payroll-gated.ts — ตัวห่อที่มีด่านของงานเงินเดือน (ใบ HRAPI-SVC) — ด่าน/ลำดับ/ผลเดียวกับ payroll-actions.ts · payroll-pay-year-actions.ts
//   🔴 บริการใน payroll.ts รับแค่ผู้ทำ ({ userId, isOwner }) ไม่ตรวจคีย์/สาขา — ห้าม op เรียกตรง · createPayrollRunV2 ตรวจเฉพาะ "เห็นเงินเดือน" (ไม่ตรวจ
//      hr.payroll.create และทุกสาขา) ⇒ ใช้ createPayrollRunAs ที่นี่เสมอ
//   ด่านรอบจ่าย: คีย์ของงาน + ผู้ดูเงินเดือน (OWNER/hr.payroll.read) + ผู้ดูแลทุกสาขา · ด่านรายการเงิน: คีย์ + ผู้ดูเงินเดือน + ขอบเขตค่าจ้าง (สาขาประจำ)
//   เครื่องรุ่น 1/2: หน้าจอมี action คนละตัว — ที่นี่เลือกตามรุ่นของรอบ (runEngineVersion) แล้วทำตาม action ของรุ่นนั้น
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canViewPayroll } from "@/lib/core/rbac";
import { writeAudit } from "@/lib/modules/account";
import { assertRunAllBranches, payTarget } from "./action-gates";
import { actorRefusal, branchCodeOf, branchGate, canHr, codeFromPrefix, deny, GATE_CODE, gateAuthOf, memberOfViewer, parseInput, refusedBy, type Gated, type GatedFail } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import { ATT_TEXT } from "./attendance-pay-rules";
import { OT_TEXT } from "./ot-rules";
import {
  approveRun,
  cancelAdjustment,
  createPayrollRun,
  createPayrollRunV2,
  decideAdjustment,
  deleteDraftRun,
  getPayrollAccounting,
  getPayrollEngine,
  giveBackPeriodOf,
  h37PageText,
  listAdjustments,
  listRuns,
  listSalaryProfiles,
  markPaidRun,
  MONEY2_TEXT,
  moveStrandedAdjustment,
  PAY_TYPE_NOT_SUPPORTED_TH,
  PAY_YEAR_CHOICES,
  payAccountsOfRun,
  PayrollInputError,
  PERIOD_RE,
  recomputeDraftRun,
  requestAdjustment,
  reverseRun,
  RUN2_TEXT,
  runEngineVersion,
  runExclusions,
  setSalaryProfile,
  strandedAdjustments,
  type AdjustDry, // HRAPI-8 ◂
  type AdjustOpts, // HRAPI-8 ◂
  type PayrollActor,
  type RecomputeV2Opts,
} from "./payroll";
import { adjustmentReplyForViewer, adjustmentReplyOutOfPayScope, screenOtHoursForViewer, type HrViewer } from "./privacy";
import { payrollItemsDigest } from "./payroll-digest";
import { employeeIdOfAdjustment, employeeUnitsOf, hrScopeOf, inPayScope, isAllBranches, payScopeEmployeeIds, payScopeWhere } from "./scope";
import type { Ctx } from "./service";
import { canManageHrSettings } from "./settings";

const ID = z.string().trim().min(1);
const INT4_MAX = 2_147_483_647; // ช่องเงินเป็น int4 — เกินนี้หน้าจอได้ข้อผิดพลาดฐานข้อมูล ที่นี่ได้ INVALID_INPUT
const SATANG = z.number().int().min(0).max(INT4_MAX);
const PERIOD = z.string().trim().regex(PERIOD_RE);
const actorOf = (v: HrViewer): PayrollActor => ({ userId: v.userId, isOwner: v.role === "OWNER" });
/** "YYYY-MM-DD" ที่มีจริงในปฏิทิน (2026-02-31 = ไม่ใช่) */
const DAY = z.string().trim().refine((v) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
  return !!d && Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}, { message: "not a calendar day" });

// ── ด่าน ──
/** assertHrCan ของ payroll-actions: คีย์ (+ สาขา) และผู้ดูเงินเดือน */
export const payCan = (v: HrViewer, action: string, unitId?: string): boolean => canHr(v, action, unitId) && canViewPayroll(memberOfViewer(v));
/** ด่านรอบจ่าย: คนจริง → คีย์ทุกตัว + ผู้ดูเงินเดือน → ทุกสาขา (assertRunAllBranches) */
async function runGate(v: HrViewer, actions: string[]): Promise<GatedFail | null> {
  const no = actorRefusal(v);
  if (no) return no;
  if (!actions.every((a) => payCan(v, a))) return deny(GATE_CODE.forbidden);
  const g = await branchGate(() => assertRunAllBranches(gateAuthOf(v)));
  return refusedBy(g) ? g : null;
}

/** ข้อความคงที่ของบริการรอบจ่าย (ที่ไม่มีรหัสของตัวเอง) → รหัส */
const RUN_CODES = [
  ["ไม่พบรอบจ่าย", GATE_CODE.notFound],
  ["รอบนี้เปลี่ยนไปแล้ว", "STALE"],
  ["ลบได้เฉพาะรอบที่ยังเป็นร่าง", "NOT_DRAFT"],
  ["คำนวณใหม่ได้เฉพาะรอบที่ยังเป็นร่าง", "NOT_DRAFT"],
  ["รอบนี้มีรายการบัญชีผูกอยู่แล้ว", "DRAFT_HAS_JV"],
  ["งวดต้องเป็นปี-เดือน", "PERIOD"],
  ["วันที่จ่าย", "PAYDATE"],
  ["มีรอบจ่ายงวด", "DUPLICATE"],
  ["งวดนี้มีรอบจ่ายที่กลับรายการไว้ก่อนหน้า", "LEGACY"],
  ["ไม่มีพนักงานที่ต้องจ่าย", "NO_MEMBERS"],
  ["ยังไม่มีโปรไฟล์เงินเดือน", "NO_PROFILE"],
  [PAY_TYPE_NOT_SUPPORTED_TH, "VARIABLE_PAY"],
  [RUN2_TEXT.engineV2, "ENGINE_V2"],
  [MONEY2_TEXT.runLimit, "RUN_LIMIT"],
  [ATT_TEXT.lockRetry, "ATTENDANCE_LOCK"],
] as const;
const runFail = (reason: string, code?: unknown): GatedFail => deny(typeof code === "string" && code ? code : codeFromPrefix(RUN_CODES, reason), reason);

// ═══ โปรไฟล์เงินเดือน (setSalaryProfileAction) ═══
//   🔴 ต่างจากหน้าจอโดยตั้งใจ (มติผู้คุม HRAPI-SVC รอบ 2 ข้อ 1): ช่องที่ไม่ส่ง = คงค่าที่เก็บไว้ · `ssoEligible: false` = ปิดจริง · ล้าง taxId ต้องส่ง null ชัด ๆ
//      หน้าจอ: ทุกการบันทึกล้าง taxId และ checkbox ประกันสังคมที่ไม่ติ๊กกลายเป็น true (รายงานเจ้าของแล้ว — action ไม่ถูกแก้)
//   โปรไฟล์ที่ยังไม่มี: ต้องส่ง baseSalarySatang · ช่องอื่นที่ไม่ส่ง = ค่าเริ่มต้นของบริการ (ไม่มีคู่สมรส · บุตร 0 · หักประกันสังคม)
export const setSalaryProfileInput = z.object({
  employeeId: ID,
  baseSalarySatang: SATANG.optional(),
  spouse: z.boolean().optional(),
  children: z.number().int().min(0).max(99).optional(),
  ssoEligible: z.boolean().optional(),
  taxId: z.string().nullable().optional(),
  /** null = ล้าง (คิดจากค่าจ้าง) · ต่ำกว่า 1.5 เท่าตามกฎหมาย = บริการปฏิเสธ */
  otHourlyRateSatang: z.number().int().min(1).max(INT4_MAX).nullable().optional(),
}).strict();
const PROFILE_CODES = [
  [OT_TEXT.rateBad, "OT_RATE_INVALID"],
  [OT_TEXT.rateBelowLaw, "OT_RATE_BELOW_LAW"],
  [OT_TEXT.rateRecheck, "OT_RATE_RECHECK"],
  [OT_TEXT.rateNoBase, "OT_RATE_NO_BASE"],
] as const;
export async function setSalaryProfileAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof setSalaryProfileInput>): Promise<Gated<{ profileId: string; employeeId: string }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!payCan(viewer, "hr.payroll.create")) return deny(GATE_CODE.forbidden);
  const p = parseInput(setSalaryProfileInput, input);
  if (refusedBy(p)) return p;
  const { employeeId, otHourlyRateSatang, ...sent } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const t = await branchGate(() => payTarget(gateAuthOf(viewer), ctx, employeeId)); // สาขาประจำ (ยืมตัวไม่นับ)
  if (refusedBy(t)) return t;
  if (!payCan(viewer, "hr.payroll.create", t.value.unitId)) return deny(GATE_CODE.forbidden);
  const cur = await tenantDb(ctx).hrSalaryProfile.findFirst({ where: { employeeId }, select: { baseSalarySatang: true, ssoEligible: true, taxId: true, personalDeductionJson: true } });
  const baseSalarySatang = sent.baseSalarySatang ?? cur?.baseSalarySatang;
  if (baseSalarySatang === undefined) return deny("BASE_SALARY_REQUIRED");
  const kept = (cur?.personalDeductionJson && typeof cur.personalDeductionJson === "object" && !Array.isArray(cur.personalDeductionJson) ? cur.personalDeductionJson : {}) as { spouse?: unknown; children?: unknown };
  try {
    const r = await setSalaryProfile(ctx, {
      employeeId,
      baseSalarySatang,
      ssoEligible: sent.ssoEligible ?? cur?.ssoEligible ?? true,
      taxId: sent.taxId !== undefined ? sent.taxId?.trim() || null : (cur?.taxId ?? null),
      deductions: { spouse: sent.spouse ?? kept.spouse === true, children: sent.children ?? (typeof kept.children === "number" ? kept.children : 0) },
      ...(otHourlyRateSatang !== undefined ? { otHourlyRateSatang } : {}),
    });
    return { ok: true, profileId: r.id, employeeId };
  } catch (e) {
    if (e instanceof PayrollInputError) return deny(codeFromPrefix(PROFILE_CODES, e.message), e.message); // action โยน (หน้า error)
    throw e;
  }
}

// ═══ รอบจ่าย ═══
/** สร้างรอบร่าง — รุ่น 1 = createPayrollRunAction · รุ่น 2 = createPayrollRunV2Action (เลือกตามค่าตั้งของระบบ) */
export const createPayrollRunInput = z.object({ periodKey: PERIOD, payDate: DAY }).strict();
export async function createPayrollRunAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof createPayrollRunInput>): Promise<Gated<{ runId: string; engineVersion: 1 | 2 }>> {
  const no = await runGate(viewer, ["hr.payroll.create"]);
  if (no) return no;
  const p = parseInput(createPayrollRunInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const { periodKey, payDate } = p.data;
  if ((await getPayrollEngine(ctx)).engineVersion === 2) {
    const r = await createPayrollRunV2(ctx, viewer, { periodKey, payDate: new Date(`${payDate}T12:00:00+07:00`) }, { actor: actorOf(viewer) });
    return r.ok ? { ok: true, runId: r.id, engineVersion: 2 } : runFail(r.reason, r.code);
  }
  try {
    const r = await createPayrollRun(ctx, { periodKey, payDate: new Date(`${payDate}T00:00:00Z`) });
    return { ok: true, runId: r.id, engineVersion: 1 };
  } catch (e) {
    if (e instanceof PayrollInputError) return runFail(e.message);
    throw e;
  }
}

const runIdInput = z.object({ runId: ID }).strict();
/** คำนวณร่างใหม่ — recomputeDraftRunAction · recomputeRunV2Action (viewer = สร้างชั่วโมงทำงานใหม่ของรอบรุ่น 2) */
export const recomputePayrollRunInput = runIdInput;
export async function recomputePayrollRunAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof runIdInput>): Promise<Gated<{ runId: string; note: string }>> {
  const no = await runGate(viewer, ["hr.payroll.create"]);
  if (no) return no;
  const p = parseInput(runIdInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  // อาร์กิวเมนต์ที่ 4 อ่านด้วย arguments[3] ในบริการ (ลายเซ็นคงเดิม) — แปลงชนิดแบบเดียวกับ recomputeRunV2Action · รอบรุ่น 1 ไม่อ่าน
  const fn = recomputeDraftRun as unknown as (c: Ctx, id: string, a: PayrollActor, o: RecomputeV2Opts) => ReturnType<typeof recomputeDraftRun>;
  const r = await fn(ctx, p.data.runId, actorOf(viewer), { viewer });
  return r.ok ? { ok: true, runId: p.data.runId, note: r.note } : runFail(r.reason, (r as { code?: unknown }).code);
}

/** ลบร่าง — deleteDraftRunAction */
export const deleteDraftPayrollRunInput = runIdInput;
export async function deleteDraftPayrollRunAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof runIdInput>): Promise<Gated<{ runId: string }>> {
  const no = await runGate(viewer, ["hr.payroll.create"]);
  if (no) return no;
  const p = parseInput(runIdInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const r = await deleteDraftRun(ctx, p.data.runId, actorOf(viewer));
  return r.ok ? { ok: true, runId: p.data.runId } : runFail(r.reason);
}

/** อนุมัติรอบ — approvePayrollRunAction (รุ่น 1) · approveRunV2Action (รุ่น 2) · ต้องส่งตัวเลขที่ผู้อนุมัติเห็นเสมอ (ไม่มีทางอนุมัติแบบไม่เห็นยอด) */
export const approvePayrollRunInput = z.object({
  runId: ID,
  expect: z.object({
    totalNetSatang: z.number().int(),
    itemCount: z.number().int().min(0),
    totalGrossSatang: z.number().int().optional(),
    itemsDigest: z.string().trim().regex(/^[0-9a-f]{64}$/).optional(),
  }).strict(),
}).strict();
export async function approvePayrollRunAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof approvePayrollRunInput>): Promise<Gated<{ runId: string; note: string }>> {
  const no = await runGate(viewer, ["hr.payroll.approve"]);
  if (no) return no;
  const p = parseInput(approvePayrollRunInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const { runId, expect } = p.data;
  const v2 = (await runEngineVersion(ctx, runId)) === 2;
  const r = await approveRun(ctx, runId, expect, actorOf(viewer));
  if (!v2) await auditRunResult(ctx, viewer, "hr.payroll.approve", runId, r); // รุ่น 2: บริการลงประวัติเอง
  if (r.ok) return { ok: true, runId, note: r.note };
  // รุ่น 1 ลงบัญชีล้ม: note = ข้อความดิบของ error — ห้ามส่งต่อ (action ก็แทนด้วยข้อความคงที่)
  return deny(r.code ?? "NOT_DRAFT", !v2 && r.code === "POST_FAILED" ? null : v2 ? h37PageText(r) : r.note);
}
/** ประวัติผลของรอบรุ่น 1 ที่ action เป็นผู้ลง (อนุมัติ · จ่าย) — ลงทั้งสำเร็จและไม่สำเร็จ เหมือน action */
async function auditRunResult(ctx: Ctx, viewer: HrViewer, action: string, runId: string, r: { ok: boolean; note: string }): Promise<void> {
  await writeAudit({ tenantId: ctx.tenantId, actorId: viewer.userId, action, targetType: "HrPayrollRun", targetId: runId, after: { ok: r.ok, note: r.note } });
}

/** บันทึกว่าจ่ายแล้ว — markPaidAction (รุ่น 1) · payRunV2Action · payRunV2YearAction (yearChoice) · 🔴 ลงบัญชีจ่ายจริง */
export const payPayrollRunInput = z.object({
  runId: ID,
  financeAccountId: z.string().trim().nullable().optional(),
  /** วันจ่ายจริง (ไม่ส่ง = วันนี้) */
  paidOn: DAY.nullable().optional(),
  /** จ่ายข้ามปีภาษี (รหัส PAY_YEAR_CHANGED): recalculate = กลับรอบ + สร้างรอบใหม่ (ต้องมีคีย์ reverse + create ด้วย) */
  yearChoice: z.enum(PAY_YEAR_CHOICES as unknown as ["recalculate", "pay_as_calculated"]).nullable().optional(),
  yearReason: z.string().max(500).nullable().optional(),
}).strict();
export async function payPayrollRunAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof payPayrollRunInput>): Promise<Gated<{ runId: string; note: string; code?: string; newRunId?: string }>> {
  const no = await runGate(viewer, ["hr.payroll.pay"]);
  if (no) return no;
  const p = parseInput(payPayrollRunInput, input);
  if (refusedBy(p)) return p;
  const { runId, financeAccountId, paidOn, yearChoice, yearReason } = p.data;
  if (yearChoice === "recalculate" && !(payCan(viewer, "hr.payroll.reverse") && payCan(viewer, "hr.payroll.create"))) return deny(GATE_CODE.forbidden);
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const v2 = (await runEngineVersion(ctx, runId)) === 2;
  const r: { ok: boolean; note: string; code?: string; newRunId?: string } = await markPaidRun(ctx, runId, {
    financeAccountId: financeAccountId || null,
    paidOn: paidOn ?? null,
    actor: actorOf(viewer),
    ...(yearChoice ? { yearChoice, yearReason: yearReason ?? "", viewer } : {}),
  });
  if (!v2) await auditRunResult(ctx, viewer, "hr.payroll.pay", runId, r);
  if (!r.ok) return deny(r.code ?? "NOT_APPROVED", h37PageText(r));
  return { ok: true, runId, note: r.note, ...(r.code ? { code: r.code } : {}), ...(r.newRunId ? { newRunId: r.newRunId } : {}) };
}

/** กลับรายการ — reverseRunAction · reverseRunV2Action (ด่านเดียวกัน · บริการลงประวัติเองทั้งสำเร็จและปฏิเสธ) */
export const reversePayrollRunInput = z.object({ runId: ID, reason: z.string().trim().nullable().optional() }).strict();
export async function reversePayrollRunAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof reversePayrollRunInput>): Promise<Gated<{ runId: string; note: string }>> {
  const no = await runGate(viewer, ["hr.payroll.reverse"]);
  if (no) return no;
  const p = parseInput(reversePayrollRunInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const r = await reverseRun(ctx, p.data.runId, p.data.reason || undefined, actorOf(viewer));
  return r.ok ? { ok: true, runId: p.data.runId, note: r.note } : deny(r.code ?? "TX_FAILED", r.note);
}

// ═══ รายการเพิ่ม/หัก ═══
/** ข้อความคงที่ของบริการรายการเพิ่ม/หัก → รหัส */
const ADJ_CODES = [
  ["ไม่พบรายการ", GATE_CODE.notFound],
  ["ไม่พบพนักงาน", GATE_CODE.notFound],
  ["รายการนี้ตัดสินไปแล้ว", "ALREADY_DECIDED"],
  ["รายการนี้เข้ารอบจ่ายแล้ว", "IN_RUN"],
  ["รายการนี้อยู่ในรอบจ่ายที่อนุมัติแล้ว", "RUN_LOCKED"],
  ["รายการนี้เปลี่ยนไปแล้ว", "STALE"],
  ["รอบจ่ายเพิ่งเปลี่ยน", "STALE"],
  ["รายการนี้ไม่ได้ค้างแล้ว", "NOT_STRANDED"],
  ["งวดของรายการนี้ยังไม่มีรอบจ่าย", "NOT_STRANDED"],
  ["อนุมัติรายการที่ตัวเองยื่นไม่ได้", "SELF_DECISION"],
  ["อนุมัติรายการของตัวเองไม่ได้", "SELF_DECISION"],
  ["ปฏิเสธรายการหักเงินของตัวเองไม่ได้", "SELF_DECISION"],
  ["ลบรายการของตัวเองไม่ได้", "SELF_DECISION"],
  ["ย้ายรายการของตัวเองไม่ได้", "SELF_DECISION"],
  ["รายการนี้มาจาก CRM", "FROM_CRM"],
  ["รายการคอมมิชชันจาก CRM", "FROM_CRM"],
  [OT_TEXT.otRow, "FROM_OT_REQUEST"],
  [ATT_TEXT.attRow, "FROM_ATTENDANCE_RULE"],
  [ATT_TEXT.stale, "ATTENDANCE_STALE"],
  ["รายการนี้มาจากการหักค่าของ", "FROM_STOCK_CHARGE"],
  ["งวดต้องเป็นรูปแบบ", "PERIOD"],
  ["ชั่วโมง OT ต่อรายการต้องไม่เกิน", "HOURS_LIMIT"],
  ["ระบุจำนวนเงิน", "AMOUNT_REQUIRED"],
  ["พนักงานคนนี้มีเบิกล่วงหน้าอีกรายการ", "ADVANCE_OPEN"], // HRAPI-8 ◂
  ["ย้ายเงินคืนรายการนี้ไม่ได้", "REFUND_AFTER_LEAVING"], // HRAPI-8 ◂
] as const;
const adjFail = (reason: string | undefined, code?: unknown): GatedFail => deny(typeof code === "string" && code ? code : (branchCodeOf(reason) ?? codeFromPrefix(ADJ_CODES, reason)), reason);

/** ยื่นรายการ — requestAdjustmentAction · ไม่ต้องเห็นเงินเดือน (คำตอบต้องไม่บอกยอดที่คิดจากค่าจ้าง) · ชนิดตามฟอร์มของหน้าจอ (คืนเงิน REFUND = giveBackClaim) */
export const ADJUST_KINDS_INPUT = ["OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE"] as const;
export const requestPayAdjustmentInput = z.object({
  employeeId: ID,
  periodKey: PERIOD,
  kind: z.enum(ADJUST_KINDS_INPUT),
  amountSatang: z.number().int().max(INT4_MAX).optional(),
  /** เฉพาะ OT — ระบบคิดยอดจากอัตราให้ · ผู้ไม่ดูเงินเดือน: ทีละ 0.25 ตั้งแต่ 0.25 ถึง 744 */
  hours: z.number().optional(),
  note: z.string().nullable().optional(),
}).strict();
export type RequestPayAdjustmentResult =
  /** amountSatang มีเฉพาะผู้ดูเงินเดือนที่พนักงานอยู่ในขอบเขตค่าจ้าง */
  | { ok: true; adjustmentId: string; status: "PENDING"; message: string; amountSatang?: number }
  | GatedFail;
export async function requestPayAdjustmentAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof requestPayAdjustmentInput>, opts: AdjustDry & { expectAmountSatang?: number } = {} /* HRAPI-8 ◂ */): Promise<RequestPayAdjustmentResult> {
  const KEY = "hr.payadjust.request";
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!canHr(viewer, KEY)) return deny(GATE_CODE.forbidden);
  const p = parseInput(requestPayAdjustmentInput, input);
  if (refusedBy(p)) return p;
  const { employeeId, periodKey, kind, amountSatang, hours, note } = p.data;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const t = await branchGate(() => payTarget(gateAuthOf(viewer), ctx, employeeId, new Date())); // สาขาประจำ หรือยืมตัวที่เปิดวันนี้ (ยื่นได้ · Q6)
  if (refusedBy(t)) return t;
  if (!canHr(viewer, KEY, t.value.unitId)) return deny(GATE_CODE.forbidden);
  // HR PREPROD-1 ▸ V7: ผู้ดูยอด = ผู้ดูเงินเดือน และพนักงานอยู่ในขอบเขตค่าจ้าง (สาขาประจำ — ยืมตัวไม่นับ)
  const scope = hrScopeOf(viewer);
  const inPay = isAllBranches(scope) || inPayScope(scope, (await employeeUnitsOf(ctx, employeeId))?.unitId);
  const payView = canViewPayroll(memberOfViewer(viewer)) && inPay;
  const offGrid = screenOtHoursForViewer(payView, { kind, hours }); // ก่อนอ่านอะไรที่ขึ้นกับเงินเดือน (HF-HR-0 R5.2)
  if (offGrid) return deny("NOT_AVAILABLE", offGrid.message);
  const res = await requestAdjustment(ctx, { employeeId, periodKey, kind, ...(amountSatang !== undefined ? { amountSatang } : {}), ...(hours !== undefined ? { hours } : {}), note: note ?? "", requestedById: viewer.userId }, opts);
  const reply = inPay ? adjustmentReplyForViewer(payView, res, { byHours: kind === "OT" && hours !== undefined }) : adjustmentReplyOutOfPayScope(res);
  if (res.ok) return { ok: true, adjustmentId: res.id!, status: "PENDING", message: reply.message, ...(payView ? { amountSatang: res.amountSatang } : {}) };
  // ข้อความถูกแทนด้วยข้อความกลาง = ผู้ยื่นห้ามรู้เหตุจริง ⇒ รหัสกลางเดียวกัน (รหัสจริงจะเป็นช่องเดาค่าจ้าง)
  return reply.message === res.reason ? adjFail(res.reason, res.code) : deny("NOT_AVAILABLE", reply.message);
}

/** ด่านรายการที่มีอยู่แล้ว: คีย์ + ผู้ดูเงินเดือน → ระบบ → ขอบเขตค่าจ้างของเจ้าของรายการ (payTarget pay=true) → คีย์ ณ สาขา */
export async function adjustmentGate(ctx: Ctx, v: HrViewer, id: string, action: string): Promise<GatedFail | null> {
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const owner = await employeeIdOfAdjustment(ctx, id);
  const t = await branchGate(() => payTarget(gateAuthOf(v), ctx, owner, new Date(), true));
  if (refusedBy(t)) return t;
  return payCan(v, action, t.value.unitId) ? null : deny(GATE_CODE.forbidden);
}
const unexpected = (tag: string, e: unknown): GatedFail => {
  console.error(tag, e);
  return deny("UNEXPECTED");
};
/**
 * ตัดสินรายการ — decideAdjustmentAction · อนุมัติ = hr.payadjust.approve · ไม่อนุมัติ = hr.payadjust.reject
 * ⚠️ ต่างจาก decideAdjustmentAs (payroll.ts · กล่องคำขอรวม) ที่ใช้คีย์ approve ทั้งสองทางและไม่รับแถวจากคำขอ OT
 */
export const decidePayAdjustmentInput = z.object({ adjustmentId: ID, status: z.enum(["APPROVED", "REJECTED"]) }).strict();
export async function decidePayAdjustmentAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof decidePayAdjustmentInput>, opts: AdjustOpts = {} /* HRAPI-8 ◂ */): Promise<Gated<{ adjustmentId: string; status: "APPROVED" | "REJECTED"; movedTo?: string; message?: string }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  const key = (input as { status?: unknown } | null)?.status === "REJECTED" ? "hr.payadjust.reject" : "hr.payadjust.approve";
  if (!payCan(viewer, key)) return deny(GATE_CODE.forbidden);
  const p = parseInput(decidePayAdjustmentInput, input);
  if (refusedBy(p)) return p;
  const { adjustmentId, status } = p.data;
  const g = await adjustmentGate(ctx, viewer, adjustmentId, key);
  if (g) return g;
  try {
    const r = await decideAdjustment(ctx, adjustmentId, status, actorOf(viewer), opts);
    if (!r.ok) return adjFail(r.reason);
    if (opts.dryRun) return { ok: true, adjustmentId, status, ...(r.movedTo ? { movedTo: r.movedTo } : {}) }; // HRAPI-8 ◂
    await writeAudit({
      tenantId: ctx.tenantId,
      actorId: viewer.userId,
      action: key,
      targetType: "HrPayAdjustment",
      targetId: adjustmentId,
      ...(r.movedTo ? { before: { periodKey: r.movedFrom }, after: { periodKey: r.movedTo, reason: r.reason } } : {}),
    });
    return { ok: true, adjustmentId, status, ...(r.movedTo ? { movedTo: r.movedTo } : {}), ...(r.reason ? { message: r.reason } : {}) };
  } catch (e) {
    return unexpected("[hr.payadjust.decide]", e);
  }
}

const adjustmentIdInput = z.object({ adjustmentId: ID }).strict();
/** ลบรายการ — cancelAdjustmentAction (บริการลงประวัติเอง) */
export const cancelPayAdjustmentInput = adjustmentIdInput;
export async function cancelPayAdjustmentAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof adjustmentIdInput>, opts: AdjustOpts = {} /* HRAPI-8 ◂ */): Promise<Gated<{ adjustmentId: string }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!payCan(viewer, "hr.payadjust.approve")) return deny(GATE_CODE.forbidden);
  const p = parseInput(adjustmentIdInput, input);
  if (refusedBy(p)) return p;
  const { adjustmentId } = p.data;
  const g = await adjustmentGate(ctx, viewer, adjustmentId, "hr.payadjust.approve");
  if (g) return g;
  try {
    const r = await cancelAdjustment(ctx, adjustmentId, actorOf(viewer), opts);
    return r.ok ? { ok: true, adjustmentId } : adjFail(r.reason);
  } catch (e) {
    return unexpected("[hr.payadjust.delete]", e);
  }
}

/** ย้ายรายการค้างไปงวดถัดไป — moveStrandedAdjustmentAction (บริการลงประวัติเอง) */
export const moveStrandedPayAdjustmentInput = adjustmentIdInput;
export async function moveStrandedPayAdjustmentAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof adjustmentIdInput>, opts: AdjustOpts = {} /* HRAPI-8 ◂ */): Promise<Gated<{ adjustmentId: string; movedFrom?: string; movedTo?: string }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!payCan(viewer, "hr.payadjust.approve")) return deny(GATE_CODE.forbidden);
  const p = parseInput(adjustmentIdInput, input);
  if (refusedBy(p)) return p;
  const { adjustmentId } = p.data;
  const g = await adjustmentGate(ctx, viewer, adjustmentId, "hr.payadjust.approve");
  if (g) return g;
  const r = await moveStrandedAdjustment(ctx, adjustmentId, actorOf(viewer), opts);
  return r.ok ? { ok: true, adjustmentId, movedFrom: r.movedFrom, movedTo: r.movedTo } : adjFail(r.reason);
}

// ═══ ตัวอ่าน (ด่านของหน้า /hr/payroll — PayrollSection ใน payroll-ui.tsx) ═══
//   ผู้ดูเงินเดือน (canViewPayroll) + ขอบเขตค่าจ้าง (สาขาประจำ · ยืมตัวไม่นับ) · บริการข้างล่างไม่มี viewer และบางตัวคืนทุกคน ⇒ ห้าม op เรียกตรง
//   ผลสร้างทีละช่อง (ไม่ spread แถว) · ไม่มีเลขผู้เสียภาษี/ชื่อ — มีแค่ hasTaxId
/** ด่านร่วมของตัวอ่าน + รหัสพนักงานในขอบเขตค่าจ้าง (null = ทุกคน) */
async function payRead(ctx: Ctx, v: HrViewer): Promise<GatedFail | { ids: Set<string> | null }> {
  const no = actorRefusal(v);
  if (no) return no;
  if (!canViewPayroll(memberOfViewer(v))) return deny(GATE_CODE.forbidden);
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const ids = await payScopeEmployeeIds(ctx, hrScopeOf(v));
  return { ids: ids && new Set(ids) };
}
const TAKE = (max: number, def: number) => z.number().int().min(1).max(max).default(def);

/** โปรไฟล์เงินเดือน (listSalaryProfiles · payroll-ui.tsx) — เฉพาะพนักงานที่ยังทำงานในขอบเขตค่าจ้าง (รายชื่อเดียวกับฟอร์มบนหน้า) */
export const listSalaryProfilesInput = z.object({ employeeId: ID.optional() }).strict();
export type SalaryProfileItem = { employeeId: string; baseSalarySatang: number; payType: string; dailyRateSatang: number | null; hourlyRateSatang: number | null; otHourlyRateSatang: number | null; ssoEligible: boolean; spouse: boolean; children: number; hasTaxId: boolean };
export async function listSalaryProfilesAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof listSalaryProfilesInput> = {}): Promise<Gated<{ items: SalaryProfileItem[] }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const p = parseInput(listSalaryProfilesInput, input);
  if (refusedBy(p)) return p;
  const live = new Set((await tenantDb(ctx).hrEmployee.findMany({ where: { active: true, ...payScopeWhere(hrScopeOf(viewer)), ...(p.data.employeeId ? { id: p.data.employeeId } : {}) }, select: { id: true }, take: 5000 })).map((e) => e.id));
  const items = (await listSalaryProfiles(ctx)).filter((r) => live.has(r.employeeId)).map((r) => {
    const d = (r.personalDeductionJson && typeof r.personalDeductionJson === "object" ? r.personalDeductionJson : {}) as { spouse?: unknown; children?: unknown };
    return { employeeId: r.employeeId, baseSalarySatang: r.baseSalarySatang, payType: String(r.payType), dailyRateSatang: r.dailyRateSatang, hourlyRateSatang: r.hourlyRateSatang, otHourlyRateSatang: r.otHourlyRateSatang, ssoEligible: r.ssoEligible, spouse: d.spouse === true, children: typeof d.children === "number" ? d.children : 0, hasTaxId: !!r.taxId };
  });
  return { ok: true, items };
}

/** รายการเพิ่ม/หัก (listAdjustments) ล่าสุดก่อน */
export const listPayAdjustmentsInput = z.object({ periodKey: PERIOD.optional(), take: TAKE(200, 200) }).strict();
export type PayAdjustmentItem = { id: string; employeeId: string; periodKey: string; kind: string; status: string; amountSatang: number; hours: number | null; runId: string | null; sourceType: string | null; hasConsent: boolean };
export async function listPayAdjustmentsAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof listPayAdjustmentsInput> = {}): Promise<Gated<{ items: PayAdjustmentItem[] }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const p = parseInput(listPayAdjustmentsInput, input);
  if (refusedBy(p)) return p;
  const rows = await listAdjustments(ctx, p.data.periodKey, p.data.take, hrScopeOf(viewer));
  return { ok: true, items: rows.map((a) => ({ id: a.id, employeeId: a.employeeId, periodKey: a.periodKey, kind: String(a.kind), status: String(a.status), amountSatang: a.amountSatang, hours: a.hours === null ? null : Number(a.hours), runId: a.runId, sourceType: a.sourceType === null ? null : String(a.sourceType), hasConsent: !!a.consentAt })) };
}

/** รายการค้างในงวดที่มีรอบแล้ว (strandedAdjustments — บริการคืนทุกคน · หน้ากรองขอบเขตค่าจ้างเอง) */
export type StrandedPayAdjustmentItem = { id: string; employeeId: string; periodKey: string; kind: string; status: string; amountSatang: number; fromCrm: boolean; reason?: "REFUND_BEHIND" };
export async function strandedPayAdjustmentsAs(ctx: Ctx, viewer: HrViewer): Promise<Gated<{ items: StrandedPayAdjustmentItem[] }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const rows = (await strandedAdjustments(ctx)).filter((a) => !g.ids || g.ids.has(a.employeeId));
  return { ok: true, items: rows.map((a) => ({ id: a.id, employeeId: a.employeeId, periodKey: a.periodKey, kind: a.kind, status: a.status, amountSatang: a.amountSatang, fromCrm: !!a.crmCommissionId, ...(a.reason ? { reason: a.reason } : {}) })) };
}

/** คนที่ตั้งเงินเดือนแล้วแต่ไม่อยู่ในรอบของงวด + เหตุผล (runExclusions — กรองแบบหน้า) */
export const payrollRunExclusionsInput = z.object({ periodKey: PERIOD }).strict();
export async function payrollRunExclusionsAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof payrollRunExclusionsInput>): Promise<Gated<{ items: { employeeId: string; reason: string }[] }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const p = parseInput(payrollRunExclusionsInput, input);
  if (refusedBy(p)) return p;
  return { ok: true, items: (await runExclusions(ctx, p.data.periodKey)).filter((x) => !g.ids || g.ids.has(x.employeeId)).map((x) => ({ employeeId: x.employeeId, reason: x.reason })) };
}

/**
 * รอบจ่าย (listRuns) งวดล่าสุดก่อน — ผู้ดูทุกสาขา: ยอดของรอบ + itemsDigest (ส่งเป็น expect ตอนอนุมัติ) ·
 * ผู้จำกัดสาขา: เฉพาะแถวในขอบเขต · ยอด = ผลรวมของแถวที่เห็น · `excluded` = จำนวนคนที่ไม่รวม (เหมือนหน้าจอ — ไม่มียอดทั้งรอบ)
 */
export const listPayrollRunsInput = z.object({ take: TAKE(50, 50) }).strict();
export type PayrollRunRow = { employeeId: string; grossSatang: number; addSatang: number; deductSatang: number; ssoEmployeeSatang: number; whtSatang: number; netSatang: number; flags: string[] };
export type PayrollRunItem = { runId: string; periodKey: string; payDate: string; status: string; engineVersion: number; netSatang: number; grossSatang: number; ssoEmployeeSatang: number; whtSatang: number; items: PayrollRunRow[]; excluded: number; itemsDigest?: string };
export async function listPayrollRunsAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof listPayrollRunsInput> = {}): Promise<Gated<{ runs: PayrollRunItem[] }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const p = parseInput(listPayrollRunsInput, input);
  if (refusedBy(p)) return p;
  const all = isAllBranches(hrScopeOf(viewer));
  const runs = (await listRuns(ctx, p.data.take)).map((r): PayrollRunItem => {
    const shown = all ? r.items : r.items.filter((it) => g.ids?.has(it.employeeId));
    const sum = (k: "netSatang" | "grossSatang" | "ssoEmployeeSatang" | "whtSatang") => shown.reduce((x, it) => x + it[k], 0);
    const flags = (j: unknown): string[] => { const f = (j as { flags?: unknown } | null)?.flags; return Array.isArray(f) ? f.filter((x): x is string => typeof x === "string") : []; };
    return {
      runId: r.id,
      periodKey: r.periodKey,
      payDate: r.payDate.toISOString().slice(0, 10),
      status: String(r.status),
      engineVersion: r.engineVersion,
      netSatang: all ? r.totalNetSatang : sum("netSatang"),
      grossSatang: all ? r.totalGrossSatang : sum("grossSatang"),
      ssoEmployeeSatang: all ? r.totalSsoEmployeeSatang : sum("ssoEmployeeSatang"),
      whtSatang: all ? r.totalWhtSatang : sum("whtSatang"),
      items: shown.map((it) => ({ employeeId: it.employeeId, grossSatang: it.grossSatang, addSatang: it.addSatang, deductSatang: it.deductSatang, ssoEmployeeSatang: it.ssoEmployeeSatang, whtSatang: it.whtSatang, netSatang: it.netSatang, flags: flags(it.snapshotJson) })),
      excluded: r.items.length - shown.length,
      ...(all ? { itemsDigest: payrollItemsDigest(r.items) } : {}),
    };
  });
  return { ok: true, runs };
}

/** บัญชีเงินที่เลือกจ่ายรอบนี้ได้ (payAccountsOfRun — PayFields: ผู้ดูเงินเดือน + ทุกสาขา) · รอบที่ไม่ได้ลงบัญชี = [] */
export const payrollRunPayAccountsInput = runIdInput;
export async function payrollRunPayAccountsAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof runIdInput>): Promise<Gated<{ accounts: { id: string; name: string; type: string }[] }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const all = await branchGate(() => assertRunAllBranches(gateAuthOf(viewer)));
  if (refusedBy(all)) return all;
  const p = parseInput(runIdInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx, { runId: p.data.runId }))) return deny(GATE_CODE.notFound);
  return { ok: true, accounts: (await payAccountsOfRun(ctx, p.data.runId)).map((a) => ({ id: a.id, name: a.name, type: a.type })) };
}

/** งวดที่คืนเงินรายการหักได้ (giveBackPeriodOf) · null = คืนในระบบเงินเดือนไม่ได้แล้ว */
export const giveBackPeriodInput = adjustmentIdInput;
export async function giveBackPeriodAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof adjustmentIdInput>): Promise<Gated<{ periodKey: string | null }>> {
  const g = await payRead(ctx, viewer);
  if (refusedBy(g)) return g;
  const p = parseInput(adjustmentIdInput, input);
  if (refusedBy(p)) return p;
  const owner = await employeeIdOfAdjustment(ctx, p.data.adjustmentId);
  if (!owner || (g.ids && !g.ids.has(owner))) return deny(GATE_CODE.notFound);
  return { ok: true, periodKey: await giveBackPeriodOf(ctx, p.data.adjustmentId) };
}

/**
 * ค่าตั้งเงินเดือน: เครื่องคิด + เพดานหัก + สมุดบัญชี/บัญชีจ่าย (getPayrollEngine · getPayrollAccounting)
 * ด่าน = หน้าตั้งค่า (canManageHrSettings) หรือหน้าเงินเดือน (ผู้ดูเงินเดือน) · ไม่มียอดเงิน · ไม่คืนชื่อคนที่ยกเลิกการเชื่อม
 */
export async function payrollSettingsAs(ctx: Ctx, viewer: HrViewer): Promise<Gated<{ engineVersion: 1 | 2; catCapBp: number; totalCapBp: number; link: string; books: { id: string; name: string }[]; bookId: string | null; linkedBookId: string | null; payAccounts: { id: string; name: string; type: string }[]; payFinanceAccountId: string | null }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!canManageHrSettings(viewer) && !canViewPayroll(memberOfViewer(viewer))) return deny(GATE_CODE.forbidden);
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const [e, a] = await Promise.all([getPayrollEngine(ctx), getPayrollAccounting(ctx)]);
  return { ok: true, engineVersion: e.engineVersion, catCapBp: e.catCapBp, totalCapBp: e.totalCapBp, link: a.link, books: a.books.map((b) => ({ id: b.id, name: b.name })), bookId: a.bookId, linkedBookId: a.linkedBookId, payAccounts: a.payAccounts.map((x) => ({ id: x.id, name: x.name, type: x.type })), payFinanceAccountId: a.payFinanceAccountId };
}
