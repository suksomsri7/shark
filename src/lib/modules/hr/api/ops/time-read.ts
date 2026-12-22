// ops/time-read.ts — คิดผลใหม่ · คำขอแก้เวลา · แถวลงเวลา · ชั่วโมงทำงาน · ค่าแรงต่อยอดขาย · สลับกะ · ผลกระทบใบลา · OT (HRAPI-1 · A3–A6 R3 R14 L4 O1)
//   ตัวอ่านเดียวกับหน้าลงเวลา/ตารางกะ/ใบลา · ด่าน+สาขาอยู่ในตัวอ่าน · ผู้ดู = hrOpViewer ⇒ คำตอบผ่าน serialize-read.ts เสมอ
//   เงิน (ค่าแรง · ยอด OT) เฉพาะผู้ดูเงินเดือน/คีย์ hr.payroll.read และลงประวัติทุกครั้งที่ส่งเงินออกจริง · เหตุผลไม่ส่งให้คีย์
import { z } from "zod";
import { withExtra } from "@/lib/api/respond";
import type { ApiActor } from "@/lib/api/actor";
import { auditPayRead, endedAmong, hrCan, hrOpViewer } from "../actor";
import { thaiDateKey } from "@/lib/ui/date";
import { hrNotFound, hrUnprocessable, hrValidation } from "../http-errors";
import { defineHrOp, HR_DAY, HR_ID, HR_MONTH, type HrApiOp } from "../op";
import { askedUnit, assertKnownEmployee, ctxOf, dayInScope, seeOf } from "../read-scope";
import { serializeCorrection, serializeCoverage, serializeHeadcount, serializePublishedHeadcount, serializeLaborDay, serializeLaborWeek, serializeOtRequest, serializePunch, serializeRecomputeNeeded, serializeSwap, serializeWorkEntryDays } from "../serialize-read";
import { leaveDutyHints } from "../../availability";
import { correctablePunches, listCorrections } from "../../correction";
import { attendanceNeedsRecompute } from "../../judge";
import { laborDay, laborWeek, publishedHeadcount } from "../../labor";
import { otRequestList } from "../../ot";
import { mondayOf } from "../../roster-board-shared";
import { listSwapsForManager } from "../../swap";
import { workEntryDays } from "../../work-entries";

const TEST = "qc-hr-api-1";
const ID = HR_ID;
const DECISION = z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]);
/** เพดานของตัวอ่าน correctablePunches / listSwapsForManager */
const PUNCH_CAP = 5_000;
const PUNCH_DAYS = 62;
const SWAP_CAP = 500;
const DAY_MS = 86_400_000;
const listOf = (out: unknown[], truncated: boolean) => (truncated ? withExtra(out, { truncated: true }) : out);

const recompute = defineHrOp({
  id: "attendance.recomputeNeeded",
  method: "GET",
  path: "/attendance/recompute-needed",
  kind: "read",
  rate: "report",
  action: "hr.roster.read",
  summary: "Attendance days of the last 35 days whose stored result no longer matches the roster (the shift was moved, removed or unpublished after the day was closed) and must be recomputed: count and the days with their employees, oldest first; dayIds are the stored results to propose with the tool hr_attendance_recompute (dayId = the first one). Former employees are left out for API keys. truncated: true means the shop has too many attendance rows and the latest days may be missing.",
  label: "วันที่ต้องคิดผลลงเวลาใหม่",
  tool: { name: "hr_attendance_recompute_needed", skill: "hr_time" },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const r = await attendanceNeedsRecompute(ctxOf(actor), await hrOpViewer(actor));
    if (!r) throw hrNotFound();
    const out = serializeRecomputeNeeded(r, actor.kind === "apikey" ? await endedAmong(ctxOf(actor), r.days.map((d) => d.employeeId)) : new Set());
    return r.capped ? withExtra(out, { truncated: true }) : out;
  },
});

const corrections = defineHrOp({
  id: "corrections.list",
  method: "GET",
  path: "/corrections",
  kind: "read",
  action: "hr.requests.read",
  summary: "Time correction requests, newest first (at most 200, then truncated: true): which clock row to ADD, CHANGE or VOID, old and proposed time (ISO UTC), status, POS shifts of that day as evidence and how often the employee asked this month. Reasons are never returned to API keys.",
  label: "คำขอแก้เวลา",
  tool: { name: "hr_corrections_list", skill: "hr_time", hint: "Send status PENDING for the ones waiting for a decision." },
  hr: { personKeys: ["hr.employee.create"], exposes: ["reason"], private: { strip: ["reason"] } },
  test: TEST,
  input: z.object({ status: DECISION.optional().describe("Only this status. Default all."), employeeId: ID.optional().describe("Only this employee.") }).strict(),
  async handler({ actor, input }) {
    const viewer = await hrOpViewer(actor);
    await assertKnownEmployee(actor, viewer, input.employeeId);
    const r = await listCorrections(ctxOf(actor), viewer, input);
    if (!r.ok) throw hrNotFound();
    const see = seeOf(actor);
    return listOf(r.items.map((x) => serializeCorrection(x, see)), r.capped === true);
  },
});

const punches = defineHrOp({
  id: "punches.list",
  method: "GET",
  path: "/employees/{employeeId}/punches",
  kind: "read",
  action: "hr.roster.read",
  summary: "Clock rows of one working employee that still count (voided rows left out), between from and to (Thai dates, inclusive, at most 62 days), oldest first: id, IN / OUT / BREAK_START / BREAK_END and time in ISO UTC. No position, photo, device or note. A person limited to branches gets only the days the employee worked at those branches (a loan counts on its days), and 404 when that is not so on the last day.",
  label: "แถวลงเวลาของพนักงาน",
  tool: { name: "hr_punches_list", skill: "hr_time", hint: "For late, absent and worked minutes use hr_attendance_month." },
  test: TEST,
  input: z.object({ from: HR_DAY.describe("First day, YYYY-MM-DD (Asia/Bangkok)."), to: HR_DAY.describe("Last day, YYYY-MM-DD, at most 62 days after from.") }).strict(),
  async handler({ actor, params, input }) {
    const viewer = await hrOpViewer(actor);
    const ctx = ctxOf(actor);
    const id = params.employeeId ?? "";
    const span = (Date.parse(input.to) - Date.parse(input.from)) / DAY_MS;
    // ตัวอ่านคืนรายการว่างทั้งเมื่อช่วงผิดและเมื่อไม่มีสิทธิ์ ⇒ แยกให้ผู้เรียกรู้ก่อนเรียก (กติกาสาขาเดียวกัน: สาขาของวันสุดท้าย — ยืมตัวชนะสาขาประจำ)
    if (span < 0 || span > PUNCH_DAYS) throw hrValidation(`ช่วงวันต้องไม่ติดลบและไม่เกิน ${PUNCH_DAYS} วัน`, `to must be on or after from, at most ${PUNCH_DAYS} days later.`, "to");
    const inScope = await dayInScope(actor, viewer, id);
    if (!inScope?.(input.to)) throw hrNotFound();
    const rows = await correctablePunches(ctx, viewer, { employeeIds: [id], from: input.from, to: input.to });
    // ตัวอ่านดูสาขาของวันสุดท้ายวันเดียว ⇒ ยืมตัววันเดียวเห็นวันของสาขาอื่นทั้งช่วง — กรองซ้ำตามสาขาของวันไทยของแถว (F1)
    return listOf(rows.filter((r) => inScope(thaiDateKey(new Date(r.at)))).map(serializePunch), rows.length >= PUNCH_CAP);
  },
});

const workEntries = defineHrOp({
  id: "workEntries.days",
  method: "GET",
  path: "/work-entries",
  kind: "read",
  action: "hr.payrun.read",
  summary: "Work entries of one working employee for one month, as payroll will read them: per day the class, status, minutes by kind (work, overtime, holiday, leave, absent, late), leave days and review flags, plus totals of the whole month and its state (MISSING, OUTDATED, REVIEW, CURRENT, FROZEN = payroll of the month is approved). A kind of minutes that is not in minutes is 0. Empty until the shop pulls the entries. Minutes only, no money.",
  label: "ชั่วโมงทำงานรายเดือน",
  tool: { name: "hr_work_entries_days", skill: "hr_time", hint: "Answer month questions (late minutes, absent days) from totals, never by adding up days." },
  hr: { personKeys: ["hr.roster.read", "hr.payroll.read"], money: false, private: { strip: ["leaveLabel"] } /* N1: ชื่อประเภทการลา */ },
  test: TEST,
  input: z.object({ employeeId: ID.describe("Employee id (from GET /employees)."), month: HR_MONTH.describe("YYYY-MM (Asia/Bangkok).") }).strict(),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const viewer = await hrOpViewer(actor);
    if ((await endedAmong(ctx, [input.employeeId])).size) throw hrNotFound();
    const r = await workEntryDays(ctx, viewer, { employeeId: input.employeeId, periodKey: input.month });
    if (!r.ok) throw hrNotFound();
    // คน: ตัวอ่านตัดชื่อประเภทลาตามสิทธิ์แล้ว · คีย์: ผู้ดูคือเจ้าของร้าน ⇒ ตัดตาม scope ของคีย์
    return serializeWorkEntryDays(r, actor.kind !== "apikey" || hrCan(actor, "hr.leave.read"));
  },
});

const DAY_OR_WEEK = z
  .object({
    day: HR_DAY.optional().describe("One day, YYYY-MM-DD. Send this or week."),
    week: HR_DAY.optional().describe("Any day of the week (Monday to Sunday) wanted, YYYY-MM-DD."),
    unitId: ID.optional().describe("Only this branch. Needed when the shop has more than 20 branches."),
  })
  .strict()
  .refine((v) => (v.day === undefined) !== (v.week === undefined), { message: "ต้องส่ง day หรือ week อย่างใดอย่างหนึ่ง", path: ["day"] });
/** ตัวอ่านเดียวกับแถบค่าแรง/แผงความต้องการคนของหน้าตารางกะ (นับร่างด้วย) */
async function laborOf(actor: ApiActor, input: z.output<typeof DAY_OR_WEEK>) {
  const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
  const unitId = await askedUnit(actor, viewer, input.unitId);
  const r = input.day ? await laborDay(ctx, viewer, { unitId, day: input.day }, { drafts: true }) : await laborWeek(ctx, viewer, { unitId, week: mondayOf(input.week) });
  if (r.ok) return { r, unitId };
  if (r.code === "NO") throw hrNotFound();
  throw hrUnprocessable(r.reason);
}

const headcount = defineHrOp({
  id: "labor.headcount",
  method: "GET",
  path: "/labor/headcount",
  kind: "read",
  rate: "report",
  action: "hr.roster.read",
  summary: "How many people the roster (drafts included) has against how many are needed, for one day (hour by hour, hours with nobody and no need left out) or one week (at the busiest hour of each day), like the staffing line of the roster screen. No sales, no labour cost, no names. needed is null, and hours is null, when the shop has no sales target per staff-hour or no sales history. Send day or week. An API key gets the published roster only (publishedOnly: true) and never the need: needed is always null, and peakHour is the hour with most people.",
  label: "จำนวนคนที่จัดและที่ต้องการ",
  tool: { name: "hr_labor_headcount", skill: "hr_time", hint: "null means unknown, not zero." },
  hr: { money: false },
  test: "qc-hr-api-1b",
  input: DAY_OR_WEEK,
  async handler({ actor, input }) {
    if (actor.kind !== "apikey") return serializeHeadcount((await laborOf(actor, input)).r);
    // มติผู้คุม 22 ธ.ค.: scope นี้อยู่ในคีย์รุ่นเดิม — ไม่บอกจำนวนที่ต้องการ (คิดจากยอดขายคาดการณ์) และไม่นับกะร่าง
    const [ctx, viewer] = [ctxOf(actor), await hrOpViewer(actor)];
    const week = input.day ? null : mondayOf(input.week);
    const days = week ? Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${week}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)) : [input.day!];
    const r = await publishedHeadcount(ctx, viewer, { unitId: await askedUnit(actor, viewer, input.unitId), days });
    if (r.ok) return serializePublishedHeadcount(r, week);
    if (r.code === "NO") throw hrNotFound();
    throw hrUnprocessable(r.reason);
  },
});

const labor = defineHrOp({
  id: "labor.get",
  method: "GET",
  path: "/labor",
  kind: "read",
  rate: "report",
  action: "hr.payrun.read",
  summary: "Staffing and labour cost of the roster, drafts included, for one day (hour by hour) or one week (per day): people scheduled against people needed from the sales forecast, estimated labour cost, sales and percent of sales (tenths of a percent, target too). Send day or week. No pay per person. Every answer is audited.",
  label: "ค่าแรงและความต้องการคนของตารางกะ",
  tool: { name: "hr_labor_get", skill: "hr_payroll" /* HRAPI-FINAL-FIX F2: ค่าแรง+ยอดขาย = หัวข้อเงินเดือน */, hint: "For a plain labour percent of a day or month a person can use hr_labor_percent. People without pay access use hr_labor_headcount." },
  hr: { money: true },
  test: TEST,
  input: DAY_OR_WEEK,
  async handler({ actor, input }) {
    const see = { ...seeOf(actor), pay: true }; // scope/ด่านของ op นี้ = ผู้ดูเงินเดือนอยู่แล้ว · ค่าจ้างนอกขอบเขตของคนถูกตัดที่ labor.ts
    const { r, unitId } = await laborOf(actor, input);
    const out = "week" in r ? serializeLaborWeek(r, see) : serializeLaborDay(r, see);
    await auditPayRead(actor, "hr.api.labor.read", "HrLabor", unitId ?? "all", { day: input.day ?? null, week: "week" in r ? r.week : null, unitId });
    return out;
  },
});

const swaps = defineHrOp({
  id: "swaps.list",
  method: "GET",
  path: "/swaps",
  kind: "read",
  action: "hr.requests.read",
  summary: "Shift swap requests, open ones first, then newest (at most 500, then truncated: true): who asks whom, the shifts on both sides and the status (AWAITING_PEER, PENDING, APPROVED, REJECTED, CANCELLED). Reasons are never returned to API keys.",
  label: "คำขอสลับกะ",
  tool: { name: "hr_swaps_list", skill: "hr_time", hint: "PENDING means a manager must decide; AWAITING_PEER means the other employee has not answered yet." },
  hr: { personKeys: ["hr.employee.create"], exposes: ["reason"], private: { strip: ["reason"] } },
  test: TEST,
  input: z.object({ status: z.enum(["AWAITING_PEER", "PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional().describe("Only this status. Default all."), unitId: ID.optional().describe("Only swaps of a shift of this branch.") }).strict(),
  async handler({ actor, input }) {
    const viewer = await hrOpViewer(actor);
    const unitId = await askedUnit(actor, viewer, input.unitId);
    const r = await listSwapsForManager(ctxOf(actor), viewer, { status: input.status ?? null, unitId });
    if (!r.ok) throw hrNotFound();
    const see = seeOf(actor);
    return listOf(r.items.map((x) => serializeSwap(x, see)), r.items.length >= SWAP_CAP);
  },
});

const coverage = defineHrOp({
  id: "leaves.coverage",
  method: "GET",
  path: "/leaves/{leaveId}/coverage",
  kind: "read",
  action: "hr.leave.read",
  summary: "Effect of one leave request on the published roster: each shift the employee would miss, how many others work it, how many colleagues of the branch are free (candidateCount) and the first 5 of them, fewest minutes that week first. Never the leave type or reason. Works for a former employee's leave too. Needs hr.roster.read as well. incomplete: true means the list may miss something. The viewer's own leave answers 404.",
  label: "ผลกระทบของใบลาต่อกะ",
  tool: { name: "hr_leaves_coverage", skill: "hr_time", hint: "Get leaveId from hr_leaves_list." },
  hr: { needs: ["hr.roster.read"], personKeys: ["hr.leave.decide"] },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor, params }) {
    const leaveId = params.leaveId ?? "";
    const r = await leaveDutyHints(ctxOf(actor), await hrOpViewer(actor), { leaveId });
    if (!r.ok) throw hrNotFound();
    return serializeCoverage(leaveId, r);
  },
});

const otRequests = defineHrOp({
  id: "otRequests.list",
  method: "GET",
  path: "/ot-requests",
  kind: "read",
  action: "hr.requests.read",
  summary: "Overtime requests by work date, newest first (at most 500, then truncated: true): time, minutes asked and paid, multiplier (basis points), day class, weekly-limit warning and status. Default dates: 35 days back to 31 days ahead. Money (satang) only with hr.payroll.read, and such answers are audited. Reasons are never returned to API keys.",
  label: "คำขอ OT",
  tool: { name: "hr_ot_requests_list", skill: "hr_time", hint: "For requests still waiting for approval use hr_requests_list: this list covers only 35 days back unless from is sent." },
  // ผู้จัดการผ่านทาง hr.employee.create (ตัวอ่านตัดสินซ้ำ) · ยอดเงินออกเฉพาะผู้ดูเงินเดือน ⇒ คนนั้นใช้ได้เฉพาะแชทส่วนตัว
  hr: { personKeys: ["hr.employee.create", "hr.payadjust.approve", "hr.payroll.read"], money: ({ actor }) => hrCan(actor, "hr.payroll.read"), exposes: ["reason"], private: { strip: ["reason"] } },
  test: TEST,
  input: z
    .object({
      status: DECISION.optional().describe("Only this status. Default all."),
      from: HR_DAY.optional().describe("First work date, YYYY-MM-DD."),
      to: HR_DAY.optional().describe("Last work date, YYYY-MM-DD."),
    })
    .strict(),
  async handler({ actor, input }) {
    const r = await otRequestList(ctxOf(actor), await hrOpViewer(actor), input);
    if (!r.ok) throw hrNotFound();
    const see = seeOf(actor);
    const out = r.items.map((x) => serializeOtRequest(x, see));
    if (out.some((x) => x.amountSatang !== null)) await auditPayRead(actor, "hr.api.ot.read", "HrOtRequest", "list", { from: input.from ?? null, to: input.to ?? null, count: out.length });
    return listOf(out, r.capped === true);
  },
});

export const TIME_READ_OPS: HrApiOp[] = [recompute, corrections, punches, workEntries, headcount, labor, swaps, coverage, otRequests];
