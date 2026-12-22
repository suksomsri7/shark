// ops/payroll-prep.ts — เตรียมงวดเงินเดือน: ชั่วโมงทำงานของงวด · รายการหักสาย/ขาด (อ่าน) · ดึงชั่วโมงทำงาน · ยืนยันชั่วโมงของสาขา (เสนอให้คนยืนยัน) (ใบ HRAPI-6 · P5 A7 P25 P18)
//   🔴 สองงานเขียนที่นี่เป็นต้นทางของค่าจ้างงวดที่ยังไม่อนุมัติ ⇒ tier 3 · channel tool · คีย์ยิง REST ตรงไม่ได้ · คนกดยืนยันต้องมีสิทธิ์ของปุ่มจริง
//   ดึงชั่วโมงทำงาน: ปุ่มบนจอทำ "ทุกสาขาที่คนกดดูแล" — ที่นี่ต้องบอกสาขาเมื่อผู้ทำไม่ได้ดูแลทุกสาขา ⇒ การ์ดบอกขอบเขตจริง และคนที่ดูแลไม่ครบกดใบของทั้งร้านไม่ได้
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import type { ApiActor } from "@/lib/api/actor";
import { auditPayRead, hrExpected, hrOpViewer } from "../actor";
import { hrForbidden, hrNotFound, hrResultRefusal, hrUnprocessable } from "../http-errors";
import { defineHrOp, HR_MONTH, line, payView, typed, type HrApiOp, type HrTarget, type HrTargetCtx } from "../op";
import { afterCursor, CURSOR, LIMIT, PAGED_EN, PAGED_HINT, pageOut, takeOf } from "../paging";
import { assertPayEmployee, assertRead, filtersOf, HOURS_VIEWER, ID, nameFrom, PAY_SCOPE, PAY_TEST, PAY_VIEWER } from "../payroll-common";
import { askedUnit, ctxOf } from "../read-scope";
import { serializeAttDeduction, serializeBuild, serializeWorkEntryRow } from "../serialize-payroll";
import { HR_AI_TEXT } from "../../ai-rules";
import { attendanceDeductionLines, attendanceDeductionPreview } from "../../attendance-pay";
import { periodLabel } from "../../period-label";
import { confirmBranchHours, RUN2_TEXT } from "../../payroll";
import type { HrViewer } from "../../privacy";
import { hrScopeOf, isAllBranches } from "../../scope";
import { buildWorkEntrySnapshot, WE_TEXT, workEntryPreview, type WorkEntryPreview, type WorkEntryState } from "../../work-entries";
import { coversUnit } from "../write-lookup";
import { notPossible } from "../write-refusal";

const PERIOD = HR_MONTH.describe("Payroll period, YYYY-MM.");
const STATES = ["MISSING", "OUTDATED", "REVIEW", "CURRENT", "FROZEN"] as const;
const stateCounts = (rows: readonly { state: WorkEntryState }[]) => Object.fromEntries(STATES.map((s) => [s, rows.filter((r) => r.state === s).length]).filter(([, n]) => n !== 0)) as Partial<Record<WorkEntryState, number>>;

// ═════════════ อ่าน ═════════════
const workEntries = defineHrOp({
  id: "workEntries.preview",
  method: "GET",
  path: "/payroll/work-entries",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Work hours of a payroll period as payroll will read them, one row per employee: state MISSING (never pulled), OUTDATED (attendance changed since), REVIEW, CURRENT or FROZEN (payroll approved), days to review, days by kind and minutes by kind. A kind that is not listed is 0. state and stateCounts cover every employee of the viewer's branches. Minutes only, no money. ${PAGED_EN} Audited.`,
  label: "ชั่วโมงทำงานของงวดเงินเดือน",
  tool: { name: "hr_payroll_work_entries_list", skill: "hr_payroll", hint: `${PAGED_HINT} For one employee day by day use hr_work_entries_days.` },
  hr: HOURS_VIEWER,
  test: PAY_TEST,
  input: z.object({ period: PERIOD, unitId: ID.optional().describe("Only employees whose home branch is this unit."), state: z.enum(STATES).optional().describe("Only employees in this state."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    const unitId = await askedUnit(actor, viewer, input.unitId);
    const p = await workEntryPreview(ctx, viewer, { periodKey: input.period });
    if (!p.ok) throw hrNotFound();
    const inUnit = unitId ? new Set(await homeEmployees(ctx, unitId)) : null;
    const rows = p.rows.filter((r) => (!inUnit || inUnit.has(r.employeeId)) && (!input.state || r.state === input.state));
    const from = afterCursor(rows, input.cursor, (r) => r.employeeId);
    const some = from.slice(0, takeOf(input.limit));
    const nameOf = nameFrom(actor, some);
    const out = pageOut(actor, some.map((r) => serializeWorkEntryRow(r, nameOf)), (r) => r.employeeId, { limit: input.limit, more: from.length > some.length, head: { period: p.periodKey, state: p.state, stateCounts: stateCounts(p.rows), headcount: p.rows.length, matched: rows.length } });
    await auditPayRead(actor, "hr.api.work_entries.read", "HrWorkDay", unitId ?? "all", { period: p.periodKey, ...filtersOf({ unitId, state: input.state }), count: out.returned });
    return out;
  },
});

const attDeductions = defineHrOp({
  id: "attendanceDeductions.list",
  method: "GET",
  path: "/payroll/attendance-deductions",
  kind: "read",
  rate: "report",
  action: PAY_SCOPE,
  summary: `Late and absence deductions of a month by the shop's rule, one row per employee: minutes late and absent that count, days, amount due now (satang) next to what is already waiting or approved as pay adjustments (adjustmentIds). problem tells why a person cannot be computed or must be computed again (for example MISSING, OUTDATED, REVIEW, NO_BASE, RUN_STALE). recalculateIds are approved adjustments that no longer match. enabled: false means the rule is off. A person without pay access sees minutes only. ${PAGED_EN} Audited.`,
  label: "รายการหักสาย/ขาดของเดือน",
  tool: { name: "hr_attendance_deductions_list", skill: "hr_payroll", hint: PAGED_HINT },
  hr: HOURS_VIEWER,
  test: PAY_TEST,
  input: z.object({ period: HR_MONTH.describe("Month worked, YYYY-MM."), employeeId: ID.optional().describe("Only this employee."), limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    await assertPayEmployee(actor, viewer, input.employeeId);
    const p = await attendanceDeductionPreview(ctx, viewer, { periodKey: input.period, ...(input.employeeId ? { employeeIds: [input.employeeId] } : {}) });
    assertRead(p);
    const from = afterCursor(p.rows, input.cursor, (r) => r.employeeId);
    const some = from.slice(0, takeOf(input.limit));
    const nameOf = nameFrom(actor, some);
    const sum = (k: "lateSatang" | "absentSatang" | "pendingSatang" | "approvedSatang") => p.rows.reduce((n, r) => n + (r[k] ?? 0), 0);
    const money = p.rows.some((r) => r.lateSatang !== undefined);
    const head = {
      period: p.periodKey, enabled: p.enabled, total: p.rows.length,
      totals: { lateMin: p.rows.reduce((n, r) => n + r.lateMin, 0), absentMin: p.rows.reduce((n, r) => n + r.absentMin, 0), ...(money ? { lateSatang: sum("lateSatang"), absentSatang: sum("absentSatang"), pendingSatang: sum("pendingSatang"), approvedSatang: sum("approvedSatang") } : {}) },
      recalculateCount: p.staleIds.length,
      recalculateIds: p.staleIds.slice(0, 20),
    };
    const out = pageOut(actor, some.map((r) => serializeAttDeduction(r, nameOf)), (r) => r.employeeId, { limit: input.limit, more: from.length > some.length, head });
    await auditPayRead(actor, "hr.api.attendance_deductions.read", "HrAttendanceDeduction", input.employeeId ?? "all", { period: p.periodKey, ...filtersOf({ employeeId: input.employeeId }), count: out.returned });
    return out;
  },
});

const attDeductionGet = defineHrOp({
  id: "attendanceDeductions.get",
  method: "GET",
  path: "/payroll/attendance-deductions/{adjustmentId}",
  kind: "read",
  action: PAY_SCOPE,
  summary: `Day by day detail of one late or absence deduction: rule (LATE_RULE or ABSENT_RULE), month worked, amount due by the rule and the amount of the adjustment (satang), and minutes and amount per day. ${PAGED_EN} Audited.`,
  label: "ที่มารายวันของรายการหักสาย/ขาด",
  tool: { name: "hr_attendance_deductions_get", skill: "hr_payroll" },
  hr: { ...PAY_VIEWER, params: { adjustmentId: { description: "One of adjustmentIds from hr_attendance_deductions_list." } } },
  test: PAY_TEST,
  input: z.object({ limit: LIMIT, cursor: CURSOR }).strict(),
  async handler({ actor, params, input }) {
    const r = await attendanceDeductionLines(ctxOf(actor), await hrOpViewer(actor), { adjustmentId: params.adjustmentId ?? "" });
    if (!r.ok) throw hrNotFound();
    const days = r.lines.map((l) => ({ day: l.day, minutes: l.minutes, amountSatang: l.amountSatang }));
    const out = pageOut(actor, afterCursor(days, input.cursor, (d) => d.day), (d) => d.day, { limit: input.limit, head: { adjustmentId: r.adjustmentId, employeeId: r.employeeId, period: r.workPeriodKey, rule: String(r.rule), entitledSatang: r.entitledSatang, amountSatang: r.amountSatang, total: days.length } });
    await auditPayRead(actor, "hr.api.attendance_deduction.read", "HrPayAdjustment", r.adjustmentId, { employeeId: r.employeeId, period: r.workPeriodKey });
    return out;
  },
});

// ═════════════ P25 ดึงชั่วโมงทำงานของงวด ═════════════
type Ctx = { tenantId: string; systemId: string };
const homeEmployees = async (ctx: Ctx, unitId: string): Promise<string[]> => (await tenantDb(ctx).hrEmployee.findMany({ where: { unitId }, select: { id: true }, orderBy: { id: "asc" }, take: 5_000 })).map((e) => e.id);
const unitNameOf = async (ctx: Ctx, id: string): Promise<string | null> => (await tenantDb({ tenantId: ctx.tenantId }).businessUnit.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { name: true } }))?.name ?? null;
/** ชื่อสาขาบนการ์ด — ร้านส่วนใหญ่ตั้งชื่อขึ้นต้นด้วย "สาขา" อยู่แล้ว */
const branchTh = (name: string): string => (name.startsWith("สาขา") ? (typed(name) ?? "") : `สาขา ${typed(name) ?? "ที่ไม่มีชื่อ"}`);
const NEED_UNIT_TH = "บัญชีนี้ดูแลเฉพาะบางสาขา — ระบุสาขา (unitId) ที่จะดึงชั่วโมงทำงาน";

/** ขอบเขตของใบนี้ในสายตาผู้ทำ: ไม่ระบุสาขา = ทั้งร้าน (ผู้ดูแลทุกสาขาเท่านั้น) · ระบุ = สาขาประจำนั้น · null = นอกขอบเขต */
async function buildScope(ctx: Ctx, viewer: HrViewer, unitId: string | null): Promise<{ label: string; employeeIds: string[] | null } | null> {
  if (!unitId) return isAllBranches(hrScopeOf(viewer)) ? { label: "ทุกสาขา", employeeIds: null } : null;
  const name = coversUnit(viewer, unitId) ? await unitNameOf(ctx, unitId) : null;
  return name === null ? null : { label: branchTh(name), employeeIds: await homeEmployees(ctx, unitId) };
}
const unitArg = (c: Pick<HrTargetCtx, "input">): string | null => (typeof c.input.unitId === "string" ? c.input.unitId : null);
/** ตอนเสนอ: คนที่ดูแลไม่ครบทุกสาขาต้องระบุสาขา (ตอนกดใบของทั้งร้าน = ไม่มีสิทธิ์ ใบคงรออยู่ — target) */
const needsUnit = (c: HrTargetCtx, viewer: HrViewer): boolean => !unitArg(c) && c.actor.kind !== "user" && !isAllBranches(hrScopeOf(viewer));
/** สาขาที่ยืนยันชั่วโมงไว้แล้วของรอบ (stepsJson.branches) */
const branchesOf = (steps: unknown): Record<string, unknown> => {
  const b = steps && typeof steps === "object" && !Array.isArray(steps) ? (steps as { branches?: unknown }).branches : null;
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
};
/** ภาพของงวดที่จะถูกแทน (ตัวอ่านของหน้าชั่วโมงทำงาน) + รอบร่างของงวด */
async function buildState(c: HrTargetCtx) {
  const viewer = await hrOpViewer(c.actor);
  if (needsUnit(c, viewer)) throw hrUnprocessable(NEED_UNIT_TH); // basis ถูกอ่านก่อน target ⇒ บอกเหตุผลตั้งแต่ที่นี่
  const s = await buildScope(c.ctx, viewer, unitArg(c));
  if (!s) throw hrNotFound();
  const p = await workEntryPreview(c.ctx, viewer, { periodKey: String(c.input.period) });
  if (!p.ok) throw hrNotFound();
  const only = s.employeeIds && new Set(s.employeeIds);
  const rows = only ? p.rows.filter((r) => only.has(r.employeeId)) : p.rows;
  const db = tenantDb(c.ctx);
  const [stored, found] = await Promise.all([
    db.hrWorkDay.count({ where: { systemId: c.ctx.systemId, periodKey: p.periodKey, ...(only ? { employeeId: { in: [...only] } } : {}) } }),
    db.hrPayrollRun.findFirst({ where: { systemId: c.ctx.systemId, periodKey: p.periodKey, status: { not: "REVERSED" } }, select: { id: true, status: true, inputDigest: true, stepsJson: true } }),
  ]);
  const run = found && { id: found.id, status: found.status, inputDigest: found.inputDigest, confirmed: Object.keys(branchesOf(found.stepsJson)).length };
  return { s, p, rows, stored, run };
}
const STATE_TH: Record<WorkEntryState, string> = { MISSING: "ยังไม่เคยดึง", OUTDATED: "ข้อมูลเปลี่ยนหลังดึง", REVIEW: "มีวันที่ต้องตรวจ", CURRENT: "เป็นปัจจุบัน", FROZEN: "ล็อกแล้ว" };
const statesTh = (rows: WorkEntryPreview["rows"]): string => STATES.flatMap((s) => { const n = rows.filter((r) => r.state === s).length; return n ? [`${STATE_TH[s]} ${n} คน`] : []; }).join(" · ") || "ไม่มีพนักงาน";

/** หนึ่งคำขอดึงได้ราว 20 วินาทีต่อครั้ง (work-entries.ts) — ทำต่อให้อีกครั้งเมื่อยังไม่หมดเวลา · เกินนั้นบอกว่ายังไม่ครบ */
const BUILD_MORE_BEFORE_MS = 25_000;
async function buildAll(ctx: Ctx, viewer: HrViewer, period: string, employeeIds: string[] | null) {
  const total = { periodKey: period, employees: 0, written: 0, unchanged: 0, removed: 0, blocking: 0, complete: true };
  const started = Date.now();
  const db = tenantDb(ctx);
  /** ไม่ครบ: คนที่ยังไม่ระบุสาขาประจำดึงทีละสาขาไม่ได้ */
  const partial = async (stopped: { code: string; message: string } | null) => ({ ...total, complete: false, stopped, noBranch: employeeIds ? 0 : await db.hrEmployee.count({ where: { systemId: ctx.systemId, unitId: null, active: true } }) });
  for (let after = "", first = true; ; first = false) {
    const r = await buildWorkEntrySnapshot(ctx, viewer, { periodKey: period, ...(employeeIds ? { employeeIds } : {}), ...(after ? { after } : {}) });
    if (!r.ok) {
      const code = r.reason === WE_TEXT.frozen ? "PERIOD_LOCKED" : r.reason === WE_TEXT.tooMuch ? "TOO_MUCH" : r.reason === WE_TEXT.buildNo ? "FORBIDDEN" : "FAILED";
      // บริการเขียนทีละ 25 คน — ถูกปฏิเสธที่กลุ่มหลัง ๆ ของการเรียกครั้งแรกก็มีของที่แทนไปแล้ว (ดูจากเวลาที่เขียน) ⇒ บอกว่าได้บางส่วน + เหตุผลจริง
      if (first && !(await db.hrWorkDay.count({ where: { systemId: ctx.systemId, periodKey: period, builtAt: { gte: new Date(started) }, ...(employeeIds ? { employeeId: { in: employeeIds } } : {}) } }))) throw hrResultRefusal({ ok: false, code, reason: r.reason });
      return partial({ code, message: r.reason });
    }
    for (const k of ["employees", "written", "unchanged", "removed", "blocking"] as const) total[k] += r[k];
    if (!r.next) return total;
    if (Date.now() - started > BUILD_MORE_BEFORE_MS) return partial(null);
    after = r.next;
  }
}

const workEntriesBuild = defineHrOp({
  id: "workEntries.build",
  method: "POST",
  path: "/payroll/work-entries/build",
  kind: "write",
  action: "hr.payroll.write",
  summary: "Pull the work hours of a payroll period again from the roster, clock-ins, leaves and holidays, for the whole shop or one branch. The stored hours of those employees are replaced; days that did not change stay as they are. Payroll of a period reads these hours, so a draft run must be recalculated afterwards. Refused once payroll of the period is approved. It saves employees in groups: complete false means some were not reached (stopped tells why when it was refused half way), run it again. An API key can only propose it; a person who can see pay must confirm.",
  label: "ดึงชั่วโมงทำงานเข้าเงินเดือน",
  tool: { name: "hr_payroll_work_entries_build", skill: "hr_payroll", hint: "Check hr_payroll_work_entries_list first: only MISSING and OUTDATED people need it. Someone who manages only some branches must send unitId." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.read"], // ปุ่มจริง = ผู้ดูเงินเดือน (canBuildWorkEntries) — ไม่ใช่ hr.payroll.create
    personGate: payView,
    risk: { level: "NORMAL", reason: "ดึงซ้ำได้เสมอจนกว่างวดจะอนุมัติ และไม่เปลี่ยนยอดเงินเองจนกว่าจะคำนวณรอบใหม่และมีคนอนุมัติ" },
    target: async (c): Promise<HrTarget> => {
      const viewer = await hrOpViewer(c.actor);
      if (needsUnit(c, viewer)) throw hrUnprocessable(NEED_UNIT_TH);
      const s = await buildScope(c.ctx, viewer, unitArg(c));
      if (!s) return { ok: false };
      const period = String(c.input.period);
      if (await tenantDb(c.ctx).hrPayrollRun.findFirst({ where: { systemId: c.ctx.systemId, periodKey: period, status: { in: ["APPROVED", "PAID"] } }, select: { id: true } })) return notPossible(c, WE_TEXT.frozen);
      return { ok: true, label: `งวด ${periodLabel(period, "th")} · ${s.label}` };
    },
    card: async (i, c) => {
      const { s, rows, stored, run } = await buildState(c);
      return [
        line("period", "งวด", periodLabel(String(i.period), "th")),
        line("unitId", "สาขา", s.label),
        line([], "พนักงาน", `${rows.length} คน`),
        line([], "สถานะตอนนี้", statesTh(rows)),
        line([], "ข้อมูลเดิมที่จะถูกแทน", stored ? `ชั่วโมงทำงาน ${stored} วัน (วันที่ผลเท่าเดิมไม่เปลี่ยน)` : "ไม่มี ดึงครั้งแรก"),
        line([], "รอบจ่ายของงวด", run ? "มีรอบร่างอยู่ ต้องกดคำนวณรอบใหม่หลังดึง" : "ยังไม่มี"),
        ...(run?.confirmed ? [line([], "สาขาที่ยืนยันชั่วโมงแล้ว", `${run.confirmed} สาขา — คำนวณรอบใหม่แล้วการยืนยันหายไป ต้องยืนยันใหม่`)] : []),
        line([], "ถ้าหยุดกลางทาง", "บันทึกทีละกลุ่ม คนที่ดึงไปแล้วไม่ย้อนกลับ — สั่งดึงซ้ำได้"),
      ];
    },
    basis: async (c) => {
      const { s, p, rows, stored, run } = await buildState(c);
      return JSON.stringify([p.periodKey, unitArg(c), s.label, stored, run, rows.map((r) => [r.employeeId, r.state, r.reviewCount, r.summary])]);
    },
    doneTh: (data) => {
      const d = data as ReturnType<typeof serializeBuild>;
      const review = d.daysToReview ? `ต้องตรวจ ${d.daysToReview} วันก่อนอนุมัติเงินเดือน` : "";
      if (d.stopped) return [`ดึงได้บางส่วน — ข้อมูลของบางคนถูกแทนไปแล้ว ที่เหลือยังเป็นของเดิม · หยุดเพราะ: ${d.stopped.message}`, review].filter(Boolean).join(" · ");
      const more = d.complete ? "" : `ยังไม่ครบทุกคน — สั่งดึงซ้ำอีกครั้ง หรือดึงต่อทีละสาขา${d.noBranch ? ` (พนักงานที่ยังไม่ระบุสาขาประจำ ${d.noBranch} คน ดึงทีละสาขาไม่ได้ ต้องสั่งทั้งร้าน)` : ""}`;
      return [`ดึงชั่วโมงทำงานแล้ว ${d.employees} คน · เปลี่ยน ${d.daysWritten} วัน`, review, more].filter(Boolean).join(" · ");
    },
  },
  test: PAY_TEST,
  input: z.object({ period: PERIOD, unitId: ID.optional().describe("Only employees whose home branch is this unit. Default: every branch (only for someone who manages all branches).") }).strict(),
  async handler({ actor, input }) {
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    const s = await buildScope(ctx, viewer, input.unitId ?? null);
    if (!s) throw hrNotFound();
    return serializeBuild(await buildAll(ctx, viewer, input.period, s.employeeIds), input.unitId ?? null);
  },
});

// ═════════════ P18 ยืนยันชั่วโมงของสาขาในรอบร่าง ═════════════
/** ด่านของ confirmBranchHours (บทบาท — ไม่ใช่คีย์ RBAC): เจ้าของร้าน หรือผู้จัดการที่ระบุสาขาไว้ — บริการปฏิเสธผู้จัดการ "ทุกสาขา" (["*"] / []) เหมือนกัน (HRAPI-INT) */
const confirmGate = (v: HrViewer): boolean => v.role === "OWNER" || (v.role === "MANAGER" && Array.isArray(v.unitAccess) && !v.unitAccess.includes("*") && v.unitAccess.length > 0);
const mayConfirm = (v: HrViewer, unitId: string): boolean => v.role === "OWNER" || (confirmGate(v) && v.unitAccess.includes(unitId));
const HOUR_KEYS = ["workMin", "holidayWorkMin", "paidLeaveMin", "unpaidLeaveMin"] as const;
const hm = (min: number): string => `${Math.floor(min / 60)} ชม.${min % 60 ? ` ${min % 60} นาที` : ""}`;

/** สาขานี้ในรอบนี้: คนที่อยู่ในรอบ + ชั่วโมงที่เก็บไว้ (นาทีเท่านั้น — คนยืนยันอาจไม่เห็นเงินเดือน) */
type BranchDb = Pick<Prisma.TransactionClient, "hrPayrollRun" | "hrPayrollItem" | "hrEmployee" | "hrWorkDay">;
async function branchOf(ctx: Ctx, runId: string, unitId: string, db: BranchDb = tenantDb(ctx) as unknown as BranchDb) {
  const run = await db.hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, periodKey: true, status: true, engineVersion: true, inputDigest: true, stepsJson: true } });
  const name = run && (await unitNameOf(ctx, unitId));
  if (!run || !name) return null;
  const inRun = (await db.hrPayrollItem.findMany({ where: { runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { employeeId: true }, take: 5_000 })).map((x) => x.employeeId);
  const people = (await db.hrEmployee.findMany({ where: { id: { in: inRun }, tenantId: ctx.tenantId, systemId: ctx.systemId, unitId }, select: { id: true }, orderBy: { id: "asc" } })).map((e) => e.id);
  const days = await db.hrWorkDay.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, periodKey: run.periodKey, employeeId: { in: people } }, select: { employeeId: true, date: true, digest: true, review: true, workMin: true, holidayWorkMin: true, paidLeaveMin: true, unpaidLeaveMin: true }, orderBy: [{ employeeId: "asc" }, { date: "asc" }] });
  const sum = Object.fromEntries(HOUR_KEYS.map((k) => [k, days.reduce((n, d) => n + d[k], 0)])) as Record<(typeof HOUR_KEYS)[number], number>;
  const digest = createHash("sha256").update(JSON.stringify(days.map((d) => [d.employeeId, d.date.toISOString().slice(0, 10), d.digest]))).digest("base64url");
  return { run, name, people, days: days.length, review: days.filter((d) => d.review.length > 0).length, sum, digest, done: branchesOf(run.stepsJson)[unitId] ?? null };
}
type Branch = NonNullable<Awaited<ReturnType<typeof branchOf>>>;
const branchMark = (b: Branch | null): string => (b ? createHash("sha256").update(JSON.stringify([b.run.id, b.run.periodKey, b.run.status, b.run.engineVersion, b.run.inputDigest, b.done, b.people, b.days, b.digest])).digest("base64url") : "gone");
const branchArgs = (params: Record<string, string>) => [params.runId ?? "", params.unitId ?? ""] as const;

const confirmBranch = defineHrOp({
  id: "payrollRuns.confirmBranch",
  method: "POST",
  path: "/payroll/runs/{runId}/branches/{unitId}/confirm",
  kind: "write",
  action: "hr.payroll.write",
  summary: "Record that the work hours of one branch in a draft payroll run (engine 2) were checked. It does not change hours or pay and does not block approval; recalculating the run clears it. Only the owner or the manager of that branch can confirm. An API key can only propose it.",
  label: "ยืนยันชั่วโมงทำงานของสาขา",
  tool: { name: "hr_payroll_runs_confirm_branch", skill: "hr_payroll", hint: "hr_payroll_runs_get shows in branches which ones are not confirmed yet." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.employee.create"], // ปุ่มนี้ไม่มีคีย์ RBAC ของตัวเอง — ด่านจริงคือบทบาท + สาขา (personGate · target · บริการ)
    personGate: confirmGate,
    risk: { level: "NORMAL", reason: "เป็นการบันทึกว่าตรวจแล้วเท่านั้น ไม่เปลี่ยนชั่วโมงหรือยอดเงิน และหายไปเมื่อคำนวณรอบใหม่" },
    params: { runId: { description: "Draft payroll run id (runId from hr_payroll_runs_list)." }, unitId: { description: "Branch id (from branches of hr_payroll_runs_get)." } },
    target: async (c): Promise<HrTarget> => {
      const [runId, unitId] = branchArgs(c.params);
      if (!mayConfirm(await hrOpViewer(c.actor), unitId)) return { ok: false };
      const b = await branchOf(c.ctx, runId, unitId);
      if (!b || !b.people.length) return { ok: false }; // ปุ่มมีเฉพาะสาขาที่มีคนในรอบ
      if (b.run.engineVersion !== 2 || b.run.status !== "DRAFT") return notPossible(c, "ยืนยันชั่วโมงของสาขาได้เฉพาะรอบร่างของเครื่องคิดเงินเดือนรุ่นใหม่");
      if (b.done) return notPossible(c, "สาขานี้ยืนยันชั่วโมงของรอบนี้แล้ว");
      return { ok: true, label: `${branchTh(b.name)} · งวด ${periodLabel(b.run.periodKey, "th")}` };
    },
    card: async (_i, c) => {
      const b = await branchOf(c.ctx, ...branchArgs(c.params));
      if (!b) throw hrNotFound();
      return [
        line([], "พนักงานของสาขาในรอบ", `${b.people.length} คน`),
        line([], "วันที่เก็บไว้", b.days ? `${b.days} วัน` : "ยังไม่ได้ดึงชั่วโมงทำงาน"),
        line([], "ชั่วโมงทำงาน", hm(b.sum.workMin)),
        line([], "ทำงานวันหยุด", hm(b.sum.holidayWorkMin)),
        line([], "ลาได้ค่าจ้าง / ไม่ได้ค่าจ้าง", `${hm(b.sum.paidLeaveMin)} / ${hm(b.sum.unpaidLeaveMin)}`),
        line([], "วันที่ต้องตรวจ", b.review ? `${b.review} วัน` : "ไม่มี"),
      ];
    },
    basis: async (c) => ({ mark: branchMark(await branchOf(c.ctx, ...branchArgs(c.params))) }),
    expect: ["mark"], // เทียบซ้ำใต้ล็อกของบริการ (N3)
    doneTh: "ยืนยันชั่วโมงทำงานของสาขาแล้ว",
  },
  test: PAY_TEST,
  input: z.object({}).strict(),
  async handler({ actor, params }) {
    const [runId, unitId] = branchArgs(params);
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    if (!mayConfirm(viewer, unitId)) throw hrForbidden(RUN2_TEXT.confirmNo, "Only the owner or the manager of this branch can confirm its hours.");
    // กติกาของปุ่มบนจอที่บริการไม่ตรวจ: สาขาต้องมีคนในรอบ และยังไม่ยืนยัน (บริการเขียนทับชื่อผู้ยืนยันเดิมเงียบ ๆ)
    //   ตรวจใต้ล็อกงวด + แถวรอบเดียวกับการเขียน (การดึงชั่วโมงและการคำนวณรอบใช้ล็อกงวดตัวเดียวกัน) ⇒ สองคนกดพร้อมกัน คนหลังถูกปฏิเสธ ไม่ทับชื่อคนแรก
    const { mark } = hrExpected<{ mark: string }>(actor);
    if (!(await branchOf(ctx, runId, unitId))?.people.length) throw hrNotFound();
    const r = await confirmBranchHours(ctx, viewer, { runId, unitId }, {
      guard: async (tx) => {
        const b = await branchOf(ctx, runId, unitId, tx);
        if (b?.done) return { ok: false, code: "ALREADY_CONFIRMED", reason: "สาขานี้ยืนยันชั่วโมงของรอบนี้แล้ว" };
        return branchMark(b) === mark ? null : { ok: false, code: "STALE", reason: HR_AI_TEXT.th.stale };
      },
    });
    if (!r.ok && r.code) throw hrResultRefusal({ ok: false, code: r.code, reason: r.reason });
    if (!r.ok) throw hrResultRefusal({ ok: false, code: "NOT_DRAFT", reason: "ยืนยันไม่ได้ เพราะรอบนี้ไม่ใช่รอบร่างแล้ว" });
    return { runId, unitId, confirmed: true };
  },
});

export const PAYROLL_PREP_OPS: HrApiOp[] = [workEntries, attDeductions, attDeductionGet, workEntriesBuild, confirmBranch];
