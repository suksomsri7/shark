// ops/payroll-run-write.ts — รอบจ่ายเงินเดือน: สร้าง · คำนวณใหม่ · ลบร่าง · อนุมัติ · จ่าย · จ่ายข้ามปีภาษี · กลับรายการ + เตรียมงวด (คำนวณรายการหักสาย/ขาด · ปิดผลวันที่ค้าง) (ใบ HRAPI-7)
//   🔴 ทุกตัว tier 3 · channel tool: คีย์ยิง REST ตรง = 403 human_confirmation_required · คนกดยืนยันต้องมีสิทธิ์ของปุ่มจริง + เห็นเงินเดือน + ดูแลทุกสาขา
//   เรียกเฉพาะตัวห่อ …As (payroll-gated.ts) — ตัวห่อเลือกเครื่องรุ่น 1/2 จากรอบ/ค่าตั้งเอง · การ์ดบอกพฤติกรรมของรุ่นนั้นเท่านั้น
//   กันยอดเลื่อน 3 ชั้น: ลายนิ้วมือก่อนลงมือ (basis) → ยอดที่คนเห็นเทียบใต้ล็อกแถวรอบในธุรกรรมของบริการ (expect) → เครื่องสถานะของรอบ (จ่ายซ้ำ/อนุมัติซ้ำ = ปฏิเสธ)
//   ผลบางส่วนบอกตรง ๆ: ข้อความสำเร็จ = หมายเหตุของบริการ (ลงบัญชีแล้ว/ไม่ได้ลง) · บริการคืน ok:false = ข้อเสนอล้ม ไม่ใช่สำเร็จ
import { createHash } from "node:crypto";
import { z } from "zod";
import thMessages from "@/messages/th/common.json"; // คำเตือนชุดเดียวกับหน้าจ่ายข้ามปีภาษี (TAXOPT2)
import { nothingWritten } from "@/lib/api/respond";
import { hrPersonCan, type HrViewer } from "../access";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrNotFound, hrResultRefusal } from "../http-errors";
import { allBranches, assertNearPeriod, bahtTh, defineHrOp, gates, HR_DAY, HR_ID, HR_MONTH, line, payView, typed, type HrApiOp, type HrTargetCtx } from "../op";
import {
  approvePostingLine, assertPostable, assertYear, dayTh, engineTh, factsAfter, hoursLines, info, isPerson, must, NOT_A_TRANSFER, payBasis, payLines, payPlan, periodTh, refuse, RUN_EXPECT, runBasis, runExpect, runFactsOf, runLines, runTarget,
  ownRunTh, runWarnings, some, targetOf, TAX_YEAR_FIELD, totalsTh, v1YearLines, yearTh,
} from "../payroll-card";
import { ctxOf } from "../read-scope";
import { serializeAttSync, serializeFinalized, serializeRunResult, type RunResult } from "../serialize-payroll-write";
import { attendanceDeductionPreview, canSyncAttendancePay, syncAttendanceDeductions } from "../../attendance-pay";
import { ATT_TEXT } from "../../attendance-pay-rules";
import { LAW_MSG, lawDayOf, loadLawSet } from "../../law";
import { approveNegativeNetText, PAY_TYPE_NOT_SUPPORTED_TH, PAY_YEAR_TEXT, payrollCreateRefusal, previewPayrollRunV2, RUN2_REVERSE_TEXT, RUN2_TEXT } from "../../payroll";
import {
  approvePayrollRunAs, createPayrollRunAs, deleteDraftPayrollRunAs, payPayrollRunAs, payrollHoursFactsAs, payrollPeriodFactsAs, recomputePayrollRunAs, reversePayrollRunAs, type PayrollPeriodFacts, type PayrollRunFacts,
} from "../../payroll-gated";
import { canBuildWorkEntries, finalizeWorkEntryDays, WE_TEXT } from "../../work-entries";
import type { ApiActor } from "@/lib/api/actor";

const TEST = "qc-hr-api-7";
const SKILL = "hr_payroll";
const WRITE = "hr.payroll.write";
const PAY = "hr.payroll.pay";
/** ด่านปุ่มของรอบจ่าย (payroll-actions.ts assertHrCan + assertRunAllBranches) */
const RUN_GATE = gates(payView, allBranches);
const RUN_ID = { runId: { description: "Payroll run id." } };
const ID = z.string().min(1).max(64);
const EMPTY = z.object({}).strict();
const D = { kind: "write", tier: 3 } as const;
const done = (d: unknown): RunResult => d as RunResult;
/** แถวประวัติของ op ชี้ที่รอบ — เปิดประวัติของรอบแล้วเห็นคนกดที่มาทางผู้ช่วยด้วย */
const RUN_AUDIT = ({ params }: { params: Record<string, string> }) => ({ targetType: "HrPayrollRun", targetId: params.runId ?? "" });
const noteTh = (d: unknown, fallback: string): string => `${done(d).note ?? fallback}`;
const sumTh = (d: unknown): string => (done(d).employeeCount === null ? "" : totalsTh({ count: done(d).employeeCount!, netSatang: done(d).netSatang! }));

/** ยอดทุกช่องของร่างที่เพิ่งคิด — คนเห็นยอดครั้งแรกตรงนี้ (HRAPI-78) */
const fullTh = (d: unknown): string => {
  const r = done(d);
  if (r.employeeCount === null || r.grossSatang === undefined) return sumTh(d);
  return `${sumTh(d)} · ก่อนภาษี/ประกันสังคม ${bahtTh(r.grossSatang)} · เพิ่ม ${bahtTh(r.addSatang)} · หัก ${bahtTh(r.deductSatang)} · ประกันสังคมลูกจ้าง ${bahtTh(r.ssoEmployeeSatang)} นายจ้าง ${bahtTh(r.ssoEmployerSatang)} · ภาษี ${bahtTh(r.whtSatang)}`;
};

// ═════════════ สร้างรอบ (P9 + P11) ═════════════
const EXCLUDE_TH: Record<string, string> = { ENDED_BEFORE: "ออกก่อนงวด", STARTS_AFTER: "เริ่มงานหลังงวด", REMOVED_NO_END_DATE: "พ้นสภาพแต่ไม่มีวันสิ้นสุด" };
async function periodFacts(c: HrTargetCtx): Promise<PayrollPeriodFacts> {
  const r = await payrollPeriodFactsAs(c.ctx, await hrOpViewer(c.actor), { periodKey: String(c.input.period) });
  must(r);
  return r;
}
const runsCreate = defineHrOp({
  id: "payrollRuns.create",
  method: "POST",
  path: "/payroll/runs",
  ...D,
  action: WRITE,
  summary: "Create the draft payroll run of a period (one live run per period). Computes every employee with a salary profile, binds the approved additions and deductions of the period. Nothing is approved, paid or posted to accounting. The totals are known only after the draft exists and are reported then.",
  label: "สร้างรอบจ่ายเงินเดือน (ร่าง)",
  tool: { name: "hr_payroll_runs_create", skill: SKILL, hint: "After it is confirmed, show the totals and let the user review before proposing approval." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "makes a draft only: no money moves, nothing is posted, and the draft can be deleted" },
    personKeys: ["hr.payroll.create"],
    personGate: RUN_GATE,
    target: async (c) => targetOf(await payrollPeriodFactsAs(c.ctx, await hrOpViewer(c.actor), { periodKey: String(c.input.period) }), () => `งวด ${periodTh(String(c.input.period))}`),
    card: async (i, c) => {
      assertNearPeriod(String(i.period));
      const f = await periodFacts(c);
      if (f.liveRun) refuse("DUPLICATE", `มีรอบจ่ายงวด ${String(i.period)} อยู่แล้ว — ลบหรือเลือกงวดอื่น`);
      if (!f.people) refuse("NO_MEMBERS", "ไม่มีพนักงานที่ตั้งเงินเดือนไว้และทำงานในงวดนี้ — ตั้งเงินเดือนก่อนสร้างรอบ");
      if (f.nonMonthly) refuse("VARIABLE_PAY", f.engine === 1 ? PAY_TYPE_NOT_SUPPORTED_TH : RUN2_TEXT.variablePay);
      if (f.engine === 2 && f.zeroBase) refuse("VARIABLE_PAY", `${RUN2_TEXT.variablePay} (มี ${f.zeroBase} คนที่เงินเดือนฐานเป็น 0)`);
      const day = String(i.payDate);
      const no = await payrollCreateRefusal(c.ctx, String(i.period), day);
      if (no) refuse(no.code, no.reason);
      if (f.engine === 2) {
        const law = await loadLawSet(lawDayOf(new Date(`${day}T12:00:00+07:00`)));
        if (!law.ok) refuse(law.code, LAW_MSG[law.code]);
      }
      return [
        line("period", "งวด", periodTh(String(i.period))),
        line("payDate", "วันจ่ายตามแผน", `${dayTh(day)} · ${yearTh(day)}`),
        info(`${engineTh(f.engine)}${f.engine === 2 ? " — คิดจากชั่วโมงทำงานและตารางกฎหมาย ระบบดึงชั่วโมงทำงานใหม่ก่อนคิด" : " — คิดเงินเดือนเต็มเดือน ไม่ใช้ชั่วโมงทำงาน"}`),
        info(`พนักงานที่จะเข้ารอบ: ${f.people} คน · เงินเดือนฐานรวม ${bahtTh(f.baseSatang)}`),
        info(`รายการที่อนุมัติแล้วและจะเข้ารอบ: เพิ่ม ${bahtTh(f.addSatang)} · หัก ${bahtTh(f.deductSatang)}`),
        info("ภาษี ประกันสังคม และยอดสุทธิ คิดตอนสร้าง — ระบบจะบอกยอดหลังสร้าง ยังไม่อนุมัติ ไม่จ่าย และไม่ลงบัญชี"),
        ...(f.pendingAdjustments ? [info(`ระวัง: รายการเพิ่ม/หักที่ยังรออนุมัติ ${f.pendingAdjustments} รายการจะไม่เข้ารอบ`)] : []),
        ...(f.noProfile.length ? [info(`ระวัง: ยังไม่ได้ตั้งเงินเดือน จึงไม่เข้ารอบ ${f.noProfile.length} คน — ${some(f.noProfile.map((n) => typed(n) ?? "ไม่มีชื่อ"))}`)] : []),
        ...(f.excluded.length ? [info(`ไม่เข้ารอบ ${f.excluded.length} คน — ${some(f.excluded.map((x) => `${typed(x.name) ?? "ไม่มีชื่อ"} ${EXCLUDE_TH[x.reason] ?? x.reason}`))}`)] : []),
        ...(f.engine === 2 ? await hoursLines(c, String(i.period)) : []),
        ...(f.draftPeriods.length ? [info(`มีรอบร่างค้างอยู่: งวด ${f.draftPeriods.join(", ")}`)] : []),
      ];
    },
    basis: async (c) => {
      const f = await periodFacts(c);
      return { engine: f.engine, live: f.liveRun?.status ?? "", people: f.people, baseSatang: f.baseSatang, version: f.version };
    },
    doneTh: (d) => `สร้างร่างรอบจ่ายแล้ว${fullTh(d)} — ตรวจยอดก่อนอนุมัติ ยังไม่จ่ายและยังไม่ลงบัญชี`,
  },
  auditTarget: ({ data }) => { const id = done(data)?.runId; return id ? { targetType: "HrPayrollRun", targetId: id } : null; },
  test: TEST,
  input: z.object({ period: HR_MONTH.describe("Payroll period, YYYY-MM."), payDate: HR_DAY.describe("Planned pay date, YYYY-MM-DD (within one year of the period). Its year is the tax year.") }).strict(),
  async handler({ actor, input }) {
    const r = await createPayrollRunAs(ctxOf(actor), await hrOpViewer(actor), { periodKey: input.period, payDate: input.payDate });
    refusedAfterPull(r, "ยังไม่ได้สร้างรอบ แต่ระบบดึงชั่วโมงทำงานของงวดใหม่ไปแล้ว");
    must(r); // ปฏิเสธ = ไม่มีแถวรอบ/ไม่ผูกรายการ
    return serializeRunResult(r.runId, await factsAfter(actor, r.runId), { totals: true });
  },
});

/** คำปฏิเสธที่เกิดก่อนดึงชั่วโมงทำงาน (รุ่น 2) — นอกนี้ชั่วโมงทำงานถูกเขียนไปแล้ว ⇒ ห้ามบอกว่า "ยังไม่ได้เขียนอะไร" (NOTE 7) */
const BEFORE_PULL: ReadonlySet<string> = new Set(["NO", "PERIOD", "PAYDATE", "ENGINE_V1", "FORBIDDEN", "ACTOR_REQUIRED", "ALL_BRANCHES_REQUIRED", "NOT_FOUND", "NOT_FOUND_OR_PAY_SCOPE", "OTHER_BRANCH", "BRANCH_UNASSIGNED", "INVALID_INPUT", "REFUSED"]);
function refusedAfterPull(r: { ok: boolean; code?: string; reason?: string }, tail: string): void {
  if (r.ok || !r.code || BEFORE_PULL.has(r.code)) return;
  throw hrResultRefusal({ ok: false, code: r.code, reason: `${r.reason ?? "ทำรายการไม่ได้"} · ${tail}` });
}

// ═════════════ คำนวณใหม่ · ลบร่าง (P12 · P17) ═════════════
const mustDraft = (f: PayrollRunFacts, th: string): void => {
  if (f.status !== "DRAFT") refuse("NOT_DRAFT", th);
  if (f.hasEntry) refuse("DRAFT_HAS_JV", "รอบนี้มีรายการบัญชีผูกอยู่แล้ว จึงแก้ร่างไม่ได้ — ให้ผู้ดูแลบัญชีตรวจสอบรายการบัญชีของงวดนี้ก่อน");
};
const runsRecompute = defineHrOp({
  id: "payrollRuns.recompute",
  method: "POST",
  path: "/payroll/runs/{runId}/recompute",
  ...D,
  action: WRITE,
  summary: "Compute a draft payroll run again from the current salary profiles, approved additions and deductions and (engine 2) work hours. Same period and planned pay date. Old rows are replaced. Only a draft can be recomputed.",
  label: "คำนวณรอบจ่ายใหม่",
  tool: { name: "hr_payroll_runs_recompute", skill: SKILL },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "replaces the rows of a draft only: no money moves and nothing is posted" },
    personKeys: ["hr.payroll.create"],
    personGate: RUN_GATE,
    params: RUN_ID,
    ownTh: ownRunTh,
    target: (c) => runTarget(c),
    card: async (_i, c) => {
      const f = await runFactsOf(c);
      mustDraft(f, "คำนวณใหม่ได้เฉพาะรอบที่ยังเป็นร่าง");
      return [
        info("ยอดด้านล่างคือยอดเดิม — ระบบจะบอกยอดใหม่หลังคำนวณ"),
        ...runLines(f),
        info(`รายการเพิ่ม/หักในรอบตอนนี้ ${f.adjustments} รายการ — รายการที่อนุมัติเพิ่มหลังสร้างร่างจะถูกดึงเข้ามา`),
        ...(f.engine === 2 ? [info("ดึงชั่วโมงทำงานใหม่ · ล้างการยืนยันชั่วโมงของสาขา · คนที่กดยืนยันจะนับเป็นผู้สร้างรอบ จึงอนุมัติรอบนี้เองไม่ได้ (เว้นเจ้าของร้าน)")] : []),
        ...runWarnings(f, { person: isPerson(c.actor) }),
      ];
    },
    basis: async (c) => runBasis(await runFactsOf(c)),
    expect: RUN_EXPECT,
    doneTh: (d) => `คำนวณรอบจ่ายใหม่แล้ว${fullTh(d)} — ยังเป็นร่าง`,
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: EMPTY,
  async handler({ actor, params }) {
    const { expect, seen } = runExpect(actor);
    const runId = params.runId ?? "";
    const r = await recomputePayrollRunAs(ctxOf(actor), await hrOpViewer(actor), { runId }, { expect });
    if (seen.engine === 2) refusedAfterPull(r, "ร่างไม่เปลี่ยน แต่ระบบดึงชั่วโมงทำงานของงวดใหม่ไปแล้ว");
    must(r);
    return serializeRunResult(runId, await factsAfter(actor, runId), { totals: true });
  },
});

const runsDelete = defineHrOp({
  id: "payrollRuns.delete",
  method: "DELETE",
  path: "/payroll/runs/{runId}",
  ...D,
  action: WRITE,
  summary: "Delete a draft payroll run. Its additions and deductions go back to waiting for a run (still approved), so the period can be created again. Only a draft can be deleted; an approved or paid run is reversed instead.",
  label: "ลบร่างรอบจ่าย",
  tool: { name: "hr_payroll_runs_delete", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.create"],
    personGate: RUN_GATE,
    params: RUN_ID,
    target: (c) => runTarget(c),
    card: async (_i, c) => {
      const f = await runFactsOf(c);
      mustDraft(f, "ลบได้เฉพาะรอบที่ยังเป็นร่าง");
      return [...runLines(f), info(`ลบแถวของพนักงานทั้ง ${f.count} คน · รายการเพิ่ม/หัก ${f.adjustments} รายการกลับไปรอเข้ารอบใหม่`), info("ลบแล้วกู้คืนไม่ได้ — สร้างรอบของงวดนี้ใหม่ได้")];
    },
    basis: async (c) => runBasis(await runFactsOf(c)),
    expect: RUN_EXPECT,
    doneTh: "ลบร่างรอบจ่ายแล้ว",
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: EMPTY,
  async handler({ actor, params }) {
    const { expect } = runExpect(actor);
    const r = await deleteDraftPayrollRunAs(ctxOf(actor), await hrOpViewer(actor), { runId: params.runId ?? "" }, { expect });
    must(r);
    return { runId: r.runId, deleted: true };
  },
});

// ═════════════ อนุมัติ (P10 + P13) ═════════════
/** รุ่น 2: คนสร้างอนุมัติเองไม่ได้ · มีเงินเดือนตัวเองในรอบ = เจ้าของร้านอนุมัติ — ไม่ใช่สิทธิ์ที่คีย์บอกได้ ⇒ ปฏิเสธก่อนจอง ใบคงรอให้คนที่กดได้ */
function assertApprover(actor: ApiActor, viewer: HrViewer, f: PayrollRunFacts): void {
  if (!isPerson(actor) || f.engine !== 2 || viewer.role === "OWNER") return;
  if (f.madeByViewer) throw hrForbidden(RUN2_TEXT.samePerson, "The person who made this run cannot approve it.");
  if (f.ownPay) throw hrForbidden(RUN2_TEXT.ownPay, "This run contains the pay of the acting person; the shop owner must approve it.");
}
const RV_TH: Record<string, string> = { PENDING_LEAVE: "ใบลารออนุมัติ", YTD_REBUILD: "ยอดยกมาต้นปีเปลี่ยน ต้องคำนวณใหม่", YTD_OPENING: "ยังไม่กรอกยอดยกมาต้นปี", RECEIVABLE: "ยอดหักที่เก็บไม่ได้", RECEIVABLE_ATT: "รายการหักสาย/ขาดที่เก็บไม่ได้", WORKED_ON_LEAVE: "ทำงานในวันลา", UNPLANNED: "ทำงานนอกตาราง", HOLIDAY_LEAVE: "ลาในวันหยุด" };
async function reviewLines(c: HrTargetCtx, f: PayrollRunFacts) {
  if (f.engine !== 2) return [];
  const pv = await previewPayrollRunV2(c.ctx, await hrOpViewer(c.actor), { runId: f.runId });
  if (!pv.ok || !("review" in pv)) throw hrNotFound();
  const n = new Map<string, number>();
  for (const r of pv.review) n.set(r.code, (n.get(r.code) ?? 0) + 1);
  return n.size ? [info(`รายการที่จอให้ตรวจ: ${[...n].map(([k, v]) => `${RV_TH[k] ?? k} ${v}`).join(" · ")}`)] : [];
}
const POST_FAILED_TH = "ลงบัญชีไม่สำเร็จ รอบนี้ยังเป็นร่าง — ลองอนุมัติอีกครั้ง หรือให้ผู้ดูแลบัญชีตรวจสอบ";
const runsApprove = defineHrOp({
  id: "payrollRuns.approve",
  method: "POST",
  path: "/payroll/runs/{runId}/approve",
  ...D,
  action: WRITE,
  summary: "Approve a draft payroll run with exactly the figures shown on the card. Payslips are fixed and, when a book is linked, the run is posted to accounting. If the figures changed or posting fails, nothing is approved. Engine 2: the person who made the run cannot approve it, and a run with one's own pay needs the shop owner.",
  label: "อนุมัติรอบจ่ายเงินเดือน",
  tool: { name: "hr_payroll_runs_approve", skill: SKILL, risk: "DESTRUCTIVE", hint: "Show the totals to the user first." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.approve"],
    personGate: RUN_GATE,
    params: RUN_ID,
    ownTh: ownRunTh,
    target: async (c) => {
      const viewer = await hrOpViewer(c.actor);
      return runTarget(c, (f) => assertApprover(c.actor, viewer, f));
    },
    card: async (_i, c) => {
      const f = await runFactsOf(c);
      // รุ่น 2 ที่อนุมัติค้างกลางทาง (ยังไม่ลงบัญชี) กดอนุมัติซ้ำเพื่อทำให้เสร็จได้ — เหมือนหน้าจอ
      if (f.status !== "DRAFT" && !(f.engine === 2 && f.status === "APPROVED" && !f.finalized)) refuse("NOT_DRAFT", "รอบนี้อนุมัติหรือจ่ายไปแล้ว");
      if (f.negative) refuse("NEGATIVE_NET", approveNegativeNetText(f.negative));
      assertPostable(f);
      return [
        ...runLines(f),
        approvePostingLine(f),
        ...(f.engine === 2 ? await hoursLines(c, f.periodKey) : []),
        ...(await reviewLines(c, f)),
        ...(f.carry.people ? [info(`หักไม่หมดเพราะติดเพดาน ${f.carry.people} คน รวม ${bahtTh(f.carry.satang)} — อนุมัติแล้วระบบเขียนเป็นรายการหักที่อนุมัติแล้วของงวดถัดไปทันที`)] : []),
        // รุ่นเดิม (และเจ้าของร้านทุกรุ่น) สร้างเองอนุมัติเองได้ — คนกดต้องเห็นว่าไม่มีคนที่สองตรวจ (มติผู้คุม HRAPI-78) · ข้อเสนอจากคีย์ไม่รู้ว่าใครจะกด จึงบอกชื่อผู้สร้างเสมอ
        info(`ผู้สร้างรอบนี้: ${typed(f.makerName) ?? "ไม่ทราบ (เครื่องคิดรุ่นเดิมไม่บันทึกชื่อเมื่อสร้างจากหน้าจอ)"}${isPerson(c.actor) && f.madeByViewer ? " — คุณเป็นคนสร้างรอบนี้เองด้วย ไม่มีคนที่สองตรวจ" : ""}`),
        ...runWarnings(f, { person: isPerson(c.actor) }),
        info("หลังอนุมัติแก้ยอดไม่ได้ ต้องกลับรายการทั้งรอบ"),
      ];
    },
    basis: async (c) => {
      const f = await runFactsOf(c);
      return runBasis(f, { bookId: f.posting.bookId, link: f.posting.link });
    },
    expect: RUN_EXPECT,
    doneTh: (d) => `${noteTh(d, "อนุมัติแล้ว")}${sumTh(d)}`,
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: EMPTY,
  async handler({ actor, params }) {
    const { expect: e } = runExpect(actor);
    const runId = params.runId ?? "";
    const res = await approvePayrollRunAs(ctxOf(actor), await hrOpViewer(actor), { runId, expect: { totalNetSatang: e.totalNetSatang, itemCount: e.itemCount, itemsDigest: e.itemsDigest } });
    // ลงบัญชีล้ม = บริการคืนรอบเป็นร่าง ⇒ ไม่ใช่สำเร็จ (รุ่น 1 ไม่ส่งข้อความดิบมา — บอกข้อความเดียวกับหน้าจอ)
    const r = !res.ok && res.code === "POST_FAILED" && !res.reason ? { ...res, reason: POST_FAILED_TH } : res;
    must(r);
    return serializeRunResult(runId, await factsAfter(actor, runId), { note: r.note });
  },
});

// ═════════════ จ่าย (P14) + จ่ายข้ามปีภาษี (P15) ═════════════
const PAY_INPUT = {
  financeAccountId: ID.optional().describe("Money account the salaries were paid from (engine 2 runs posted to accounting only). Omit = the shop's default pay account."),
  paidOn: HR_DAY.optional().describe("Real pay date, YYYY-MM-DD, from the first day of the period to today. Omit = today. Not accepted for engine 1 runs."),
};
const payHandler = (yearChoice?: "recalculate" | "pay_as_calculated") => async ({ actor, params, input }: { actor: ApiActor; params: Record<string, string>; input: unknown }) => {
  const { expect, seen } = runExpect(actor);
  const runId = params.runId ?? "";
  const { reason, acknowledgeOtherTaxYear } = input as { reason?: string; acknowledgeOtherTaxYear?: boolean };
  // บัญชีและวันที่ = ค่าที่คนเห็นบนการ์ด (ไม่ใช่ "ค่าเริ่มต้น/วันนี้" ตอนลงมือ)
  const r = await payPayrollRunAs(
    ctxOf(actor),
    await hrOpViewer(actor),
    { runId, financeAccountId: (seen.financeAccountId as string | null) ?? null, paidOn: (seen.paidOn as string | null) ?? null, ...(yearChoice ? { yearChoice, yearReason: reason ?? null } : {}), ...(acknowledgeOtherTaxYear === true ? { acknowledgeOtherTaxYear } : {}) },
    { expect },
  );
  // recalculate: กลับรอบเดิมสำเร็จแต่สร้างใหม่ไม่ได้ (PAY_YEAR_RECALC_CREATE) = เขียนไปครึ่งหนึ่งแล้ว ⇒ ล้มพร้อมบอกว่าอะไรเกิดขึ้น และไม่ติดธง "ยังไม่ได้เขียน"
  if (!r.ok && r.code === "PAY_YEAR_RECALC_CREATE") throw hrResultRefusal(r);
  must(r);
  return serializeRunResult(runId, await factsAfter(actor, runId), { note: r.note, ...(r.newRunId ? { newRun: await factsAfter(actor, r.newRunId) } : {}), ...(r.newRunId ? { newRunId: r.newRunId } : {}), ...(r.code ? { code: r.code } : {}) });
};
const runsPay = defineHrOp({
  id: "payrollRuns.pay",
  method: "POST",
  path: "/payroll/runs/{runId}/pay",
  ...D,
  action: PAY,
  summary: "Record that an approved payroll run was paid. Does not transfer money. A run posted to accounting (engine 2) also gets the payment entry from the chosen money account. If the real pay date is in another tax year than planned this is refused; use hr_payroll_runs_recalculate_pay_year or hr_payroll_runs_pay_as_calculated. Engine 1 has no such choice: a run paid in another tax year needs acknowledgeOtherTaxYear.",
  label: "บันทึกว่าจ่ายเงินเดือนแล้ว",
  tool: { name: "hr_payroll_runs_pay", skill: SKILL, risk: "DESTRUCTIVE", hint: "Ask which money account and pay date when the user did not say." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.pay"],
    personGate: RUN_GATE,
    params: RUN_ID,
    ownTh: ownRunTh,
    target: (c) => runTarget(c),
    card: async (i, c) => {
      const p = await payPlan(c);
      assertYear(p, false);
      return [...v1YearLines(p, i[TAX_YEAR_FIELD]), ...runLines(p.f), ...payLines(p), ...runWarnings(p.f, { person: isPerson(c.actor) }), NOT_A_TRANSFER];
    },
    basis: async (c) => {
      const p = await payPlan(c);
      assertYear(p, false);
      return payBasis(p);
    },
    expect: RUN_EXPECT,
    doneTh: (d) => `${noteTh(d, "บันทึกจ่ายเงินเดือนแล้ว")}${sumTh(d)}${done(d).accounting === "NOT_POSTED" ? " · รอบนี้ไม่ได้ลงบัญชี" : ""}`,
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: z.object({ ...PAY_INPUT, acknowledgeOtherTaxYear: z.boolean().optional().describe("Engine 1 runs only. Send true only after the user said they know the salaries are paid in another tax year than the period or plan and the tax is not calculated again.") }).strict(),
  handler: payHandler(),
});

const runsPayKeep = defineHrOp({
  id: "payrollRuns.payAsCalculated",
  method: "POST",
  path: "/payroll/runs/{runId}/pay-as-calculated",
  kind: "danger",
  action: PAY,
  summary: "Pay an approved engine 2 run in another tax year than planned and keep the withholding tax as calculated. The income counts in the year it is really paid (PND 1, 1 Kor, withholding certificate, payslip year). Needs a reason, which is stored in the audit log.",
  label: "จ่ายข้ามปีภาษี ตามที่คำนวณไว้",
  tool: { name: "hr_payroll_runs_pay_as_calculated", skill: SKILL, risk: "DESTRUCTIVE", hint: "Not the usual way: prefer hr_payroll_runs_recalculate_pay_year, and use this one only when the user insists and gives a reason." },
  hr: {
    channel: "tool",
    tier: 3,
    private: true,
    personKeys: ["hr.payroll.pay"],
    personGate: RUN_GATE,
    params: RUN_ID,
    ownTh: ownRunTh,
    target: (c) => runTarget(c),
    card: async (_i, c) => {
      const p = await payPlan(c, "keep");
      assertYear(p, true);
      return [
        ...runLines(p.f), ...payLines(p),
        info(`ข้ามปีภาษี: แผน ${yearTh(p.f.payDate)} จ่ายจริง ${yearTh(p.paidOn!)} — ใช้ภาษีที่คำนวณไว้เดิม ${bahtTh(p.f.whtSatang)}`),
        info(`เงินได้และภาษีของรอบนี้นับใน${yearTh(p.paidOn!)} (ภ.ง.ด.1 / 1ก / 50 ทวิ) และรอบถัดไปของปีนั้นจะคิดภาษีชดเชยจากยอดสะสมนี้`),
        info(`ระวัง: ${thMessages.hr.payyear.keepCaution}`), // หน้าจอแสดงคำเตือนนี้ข้างปุ่มเดียวกัน (TAXOPT2 · HRAPI-INT-2B)
        ...runWarnings(p.f, { person: isPerson(c.actor) }), NOT_A_TRANSFER,
      ];
    },
    basis: async (c) => {
      const p = await payPlan(c, "keep");
      assertYear(p, true);
      return payBasis(p);
    },
    expect: RUN_EXPECT,
    doneTh: (d) => `${noteTh(d, "บันทึกจ่ายเงินเดือนแล้ว")} (จ่ายข้ามปีภาษีตามที่คำนวณไว้)${sumTh(d)}${done(d).accounting === "NOT_POSTED" ? " · รอบนี้ไม่ได้ลงบัญชี" : ""}`,
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: z.object({ ...PAY_INPUT, reason: z.string().trim().min(5).max(500).describe("Why the tax is not calculated again (at least 5 characters). Ask the user.") }).strict(),
  handler: payHandler("pay_as_calculated"),
});

const canRecalcYear = (v: HrViewer): boolean => hrPersonCan(v, "hr.payroll.reverse") && hrPersonCan(v, "hr.payroll.create");
const runsRecalcYear = defineHrOp({
  id: "payrollRuns.recalculatePayYear",
  method: "POST",
  path: "/payroll/runs/{runId}/recalculate-pay-year",
  ...D,
  action: PAY,
  summary: "An approved engine 2 run will really be paid in another tax year: reverse it and create a new draft of the same period with the real pay date, so tax is computed for that year. Nothing is paid; the new draft must be reviewed, approved and then paid.",
  label: "จ่ายข้ามปีภาษี คำนวณภาษีใหม่",
  tool: { name: "hr_payroll_runs_recalculate_pay_year", skill: SKILL, risk: "DESTRUCTIVE", hint: "The recommended way when a run is paid in another tax year than planned." },
  hr: {
    channel: "tool",
    tier: 3,
    needs: [WRITE],
    personKeys: ["hr.payroll.pay"],
    personGate: gates(payView, allBranches, canRecalcYear),
    params: RUN_ID,
    ownTh: ownRunTh,
    target: (c) => runTarget(c),
    card: async (_i, c) => {
      const p = await payPlan(c, "recalc");
      assertYear(p, true);
      return [
        ...runLines(p.f),
        line("paidOn", "วันที่จะจ่ายจริง", `${dayTh(p.paidOn!)} · ${yearTh(p.paidOn!)}`),
        info(`ข้ามปีภาษี: แผน ${yearTh(p.f.payDate)} จ่ายจริง ${yearTh(p.paidOn!)} — กลับรายการรอบนี้ แล้วสร้างร่างใหม่ของงวดเดิม คิดภาษีเป็นของปีที่จ่าย`),
        info(p.f.booked ? `กลับรายการบัญชีของรอบนี้ในสมุด ${typed(p.f.booked.name) ?? "เดิม"} · รอบใหม่ตั้งค้างจ่ายเมื่ออนุมัติ` : "รอบนี้ไม่ได้ลงบัญชีไว้ จึงไม่มีรายการบัญชีให้กลับ"),
        info("ยังไม่จ่าย — ต้องตรวจ อนุมัติ และบันทึกจ่ายรอบใหม่อีกครั้ง"),
        info("รอบใหม่ดึงข้อมูลล่าสุดทั้งหมด รวมรายการเพิ่ม/หักที่อนุมัติหลังรอบเดิม ยอดจึงอาจต่างจากเดิมมากกว่าภาษี — ระบบจะบอกยอดใหม่หลังทำ"),
        info("ผู้กดยืนยันจะนับเป็นผู้สร้างรอบใหม่ จึงอนุมัติรอบใหม่เองไม่ได้ (เว้นเจ้าของร้าน)"),
        ...runWarnings(p.f, { person: isPerson(c.actor) }),
      ];
    },
    basis: async (c) => {
      const p = await payPlan(c, "recalc");
      assertYear(p, true);
      return payBasis(p);
    },
    expect: RUN_EXPECT,
    doneTh: (d) => { const r = done(d) as RunResult & { newRunEmployeeCount?: number | null; newRunNetSatang?: number | null }; return `${noteTh(d, PAY_YEAR_TEXT.recalcDone)}${typeof r.newRunNetSatang === "number" ? ` · รอบใหม่${totalsTh({ count: r.newRunEmployeeCount ?? 0, netSatang: r.newRunNetSatang })}` : ""}`; },
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: z.object({ paidOn: HR_DAY.optional().describe("Real pay date, YYYY-MM-DD, not after today. Omit = today.") }).strict(),
  handler: payHandler("recalculate"),
});

// ═════════════ กลับรายการ (P16) ═════════════
const runsReverse = defineHrOp({
  id: "payrollRuns.reverse",
  method: "POST",
  path: "/payroll/runs/{runId}/reverse",
  kind: "danger",
  action: PAY,
  summary: "Reverse an approved or paid payroll run: its accounting entries are reversed, its additions and deductions go back to waiting for a run, payslips are withdrawn, and the period can be created again. Money already transferred does not come back by itself. Later approved runs must be reversed first.",
  label: "กลับรายการรอบจ่ายเงินเดือน",
  tool: { name: "hr_payroll_runs_reverse", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    private: true,
    personKeys: ["hr.payroll.reverse"],
    personGate: RUN_GATE,
    params: RUN_ID,
    ownTh: ownRunTh,
    target: (c) => runTarget(c),
    card: async (_i, c) => {
      const f = await runFactsOf(c);
      if (f.status === "REVERSED") refuse("ALREADY_REVERSED", RUN2_REVERSE_TEXT.ALREADY_REVERSED!);
      if (f.status === "DRAFT" || !(f.hasEntry || f.booked || (f.engine === 2 && f.finalized))) refuse("NO_JV", RUN2_REVERSE_TEXT.NO_JV!);
      return [
        ...runLines(f),
        info(f.booked ? `กลับรายการบัญชีในสมุด ${typed(f.booked.name) ?? "ของรอบนี้"}: ${f.status === "PAID" ? "รายการจ่ายและรายการตั้งค้างจ่าย" : "รายการตั้งค้างจ่าย"}` : f.hasEntry ? "กลับรายการบัญชีที่ลงไว้ตอนอนุมัติ" : "รอบนี้ไม่ได้ลงบัญชีไว้ จึงไม่มีรายการบัญชีให้กลับ"),
        info(`รายการเพิ่ม/หัก ${f.adjustments} รายการกลับไปรอเข้ารอบใหม่ · สลิปของรอบนี้ถูกถอน`),
        ...(f.hasEntry || f.booked ? [info("รายการกลับลงวันที่วันนี้ — ถ้างวดบัญชีของวันนี้ปิดแล้ว ลงวันแรกของงวดถัดไปที่ยังเปิด")] : []),
        ...(f.refunds.open ? [info(`คำขอคืนเงินที่อ้างรายการหักของรอบนี้ ${f.refunds.open} รายการจะถูกยกเลิกด้วย`)] : []),
        ...(f.refunds.bound ? [info(`ระวัง: คำขอคืนเงินของรอบนี้ ${f.refunds.bound} รายการอยู่ในรอบจ่ายงวดหลังแล้ว — ต้องลบร่างหรือกลับรายการรอบนั้นก่อน`)] : []),
        ...(f.status === "PAID" ? [info("ระวัง: รอบนี้บันทึกจ่ายไปแล้ว — เงินที่โอนไปแล้วไม่ย้อนกลับเอง")] : []),
        ...runWarnings(f, { person: isPerson(c.actor) }),
      ];
    },
    basis: async (c) => runBasis(await runFactsOf(c)),
    expect: RUN_EXPECT,
    doneTh: (d) => noteTh(d, "กลับรายการเงินเดือนแล้ว"),
  },
  auditTarget: RUN_AUDIT,
  test: TEST,
  input: z.object({ reason: z.string().trim().min(5).max(500).describe("Why the run is reversed (at least 5 characters). Shown on the run and stored in the audit log. Ask the user.") }).strict(),
  async handler({ actor, params, input }) {
    const { expect } = runExpect(actor);
    const runId = params.runId ?? "";
    const r = await reversePayrollRunAs(ctxOf(actor), await hrOpViewer(actor), { runId, reason: input.reason }, { expect });
    must(r);
    return serializeRunResult(runId, await factsAfter(actor, runId), { note: r.note });
  },
});

/** งานที่ทำทีละหน้า (หน้าละหนึ่งธุรกรรม) ล้มกลางทาง — หน้าแรก ๆ บันทึกไปแล้ว (NOTE 8) */
const PARTLY_TH = "พนักงานบางส่วนอาจทำเสร็จไปแล้ว — สั่งซ้ำได้ รายการที่ทำแล้วไม่ถูกทำซ้ำ";
/** ลายนิ้วมือของตารางหลายแถว */
const stateKey = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex");
// ═════════════ A17 คำนวณรายการหักสาย/ขาดของงวด ═════════════
async function attState(c: HrTargetCtx) {
  const p = await attendanceDeductionPreview(c.ctx, await hrOpViewer(c.actor), { periodKey: String(c.input.period) });
  if (!p.ok) throw hrNotFound();
  const after = typeof c.input.after === "string" ? c.input.after : null;
  const from = after ? p.rows.find((r) => r.employeeId === after) : null;
  if (after && !from) throw hrNotFound();
  return { p, from };
}
const attSync = defineHrOp({
  id: "attendanceDeductions.sync",
  method: "POST",
  path: "/payroll/attendance-deductions/sync",
  ...D,
  action: WRITE,
  summary: "Compute the late and absence deductions of a month by the shop's rule from the pulled work hours: creates pending deductions, withdraws ones that no longer match and gives back what was deducted too much. Every new deduction still needs an approval of its own. Processes the branches of the person who confirms. When next is not null, propose again with after = next.",
  label: "คำนวณรายการหักสาย/ขาดของงวด",
  tool: { name: "hr_attendance_deductions_sync", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.read"],
    personGate: gates(payView, (v) => canSyncAttendancePay(v)), // OWNER หรือ hr.payroll.read + hr.payadjust.request (ปุ่มจริงไม่บังคับทุกสาขา — ทำเฉพาะสาขาที่ดูแล)
    target: async (c) => {
      await attState(c);
      return { ok: true, label: `งวด ${periodTh(String(c.input.period))}` };
    },
    card: async (i, c) => {
      assertNearPeriod(String(i.period));
      const { p, from } = await attState(c);
      // บริการทำเรียงตามรหัสพนักงาน (> after) ⇒ การ์ดของรอบต่อนับเฉพาะคนที่เหลือ (FIX-5)
      const rows = i.after === undefined ? p.rows : p.rows.filter((r) => r.employeeId > String(i.after));
      const ids = new Set(rows.flatMap((r) => r.adjustmentIds));
      const stale = p.staleIds.filter((x) => i.after === undefined || ids.has(x)).length;
      const sum = (k: "lateSatang" | "absentSatang" | "pendingSatang" | "approvedSatang") => rows.reduce((n, r) => n + (r[k] ?? 0), 0);
      const stuck = rows.filter((r) => r.code !== null).length;
      return [
        line("period", "งวดที่ทำงาน", periodTh(String(i.period))),
        ...(i.after !== undefined ? [line("after", "ทำต่อจากพนักงาน", typed(from?.name))] : []),
        info(`พนักงานในสาขาที่คุณดูแล${i.after === undefined ? "" : "ที่ยังเหลือ"} ${rows.length} คน — คนที่กดยืนยันทำได้เฉพาะสาขาของตัวเอง`),
        info(`ควรหักตามกฎ: สาย/ออกก่อน ${bahtTh(sum("lateSatang"))} · ขาดงาน ${bahtTh(sum("absentSatang"))}`),
        info(`มีรายการอยู่แล้ว: รออนุมัติ ${bahtTh(sum("pendingSatang"))} · อนุมัติแล้ว ${bahtTh(sum("approvedSatang"))}`),
        ...(stuck ? [info(`ระวัง: ${stuck} คนยังคิดไม่ได้ (ชั่วโมงทำงานยังไม่พร้อมหรือไม่มีฐานเงินเดือน) จะถูกข้าม`)] : []),
        ...(stale ? [info(`รายการที่อนุมัติแล้ว ${stale} รายการไม่ตรงข้อมูลล่าสุด จะถูกถอนและแทนที่`)] : []),
        ...(p.enabled ? [] : [info("กฎหักสาย/ขาดปิดอยู่ — จะถอนหรือคืนเงินเท่านั้น ไม่สร้างรายการหักใหม่")]),
        info("รายการหักใหม่ทุกรายการยังต้องมีคนอนุมัติแยกต่างหาก"),
      ];
    },
    basis: async (c) => {
      const { p } = await attState(c);
      return { enabled: p.enabled, rows: stateKey([p.rows.map((r) => [r.employeeId, r.code, r.lateSatang ?? 0, r.absentSatang ?? 0, r.pendingSatang ?? 0, r.approvedSatang ?? 0, r.adjustmentIds]), p.staleIds]) };
    },
    doneTh: (d) => {
      const r = d as ReturnType<typeof serializeAttSync>;
      const wait = Object.values(r.waiting).reduce((a, b) => a + b, 0);
      return `คำนวณรายการหักสาย/ขาดแล้ว ${r.employees} คน: สร้าง ${r.created} · ถอน ${r.withdrawn} · คืนเงิน ${r.givenBack}${wait ? ` · ยังคิดไม่ได้ ${wait} คน (ชั่วโมงทำงานยังไม่พร้อม)` : ""}${r.next ? ` · ยังไม่ครบทุกคน — สั่งคำนวณงวด ${r.period} ต่อด้วย after=${r.next}` : ""}${r.created ? " · รายการใหม่รออนุมัติ" : ""}`;
    },
  },
  auditTarget: ({ systemId }) => ({ targetType: "AppSystem", targetId: systemId }),
  test: TEST,
  input: z.object({ period: HR_MONTH.describe("Month worked, YYYY-MM."), after: HR_ID.optional().describe("Continue after this employee id (the next value of the previous result).") }).strict(),
  async handler({ actor, input }) {
    const r = await syncAttendanceDeductions(ctxOf(actor), await hrOpViewer(actor), { periodKey: input.period, ...(input.after ? { after: input.after } : {}) });
    if (!r.ok) throw hrResultRefusal({ ok: false, code: r.reason === ATT_TEXT.off ? "RULE_OFF" : r.reason === ATT_TEXT.syncNo ? "FORBIDDEN" : "FAILED", reason: r.reason === ATT_TEXT.off || r.reason === ATT_TEXT.syncNo ? r.reason : `${r.reason} · ${PARTLY_TH}` }); // FAILED: หน้าก่อนหน้าอาจเขียนไปแล้ว — ไม่ติดธง
    return serializeAttSync(r);
  },
});
// ═════════════ P26 ปิดผลวันที่ค้างของงวด ═════════════
const hoursOf = async (c: HrTargetCtx) => {
  const h = await payrollHoursFactsAs(c.ctx, await hrOpViewer(c.actor), { periodKey: String(c.input.period) });
  must(h);
  return h;
};
const finalizeDays = defineHrOp({
  id: "workEntries.finalize",
  method: "POST",
  path: "/payroll/work-entries/finalize",
  ...D,
  action: WRITE,
  summary: "Close the attendance result of past days of a payroll period that were never closed (older than the automatic 7 day window), so the work hours can be pulled again. Processes the branches of the person who confirms. Refused once the payroll of the period is approved.",
  label: "ปิดผลการลงเวลาของวันที่ค้างในงวด",
  tool: { name: "hr_payroll_work_entries_finalize", skill: SKILL, risk: "DESTRUCTIVE", hint: "Pull the work hours again afterwards." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.read"],
    personGate: gates(payView, (v) => canBuildWorkEntries(v)), // ปุ่มจริงไม่บังคับทุกสาขา — ปิดเฉพาะสาขาที่ดูแล
    target: async (c) => {
      await hoursOf(c);
      return { ok: true, label: `งวด ${periodTh(String(c.input.period))}` };
    },
    card: async (i, c) => {
      assertNearPeriod(String(i.period));
      const h = await hoursOf(c);
      if (h.frozen) refuse("FROZEN_CLOSED", WE_TEXT.frozen);
      return [
        line("period", "งวด", periodTh(String(i.period))),
        info(`พนักงานในสาขาที่คุณดูแล ${h.people} คน — คนที่กดยืนยันปิดได้เฉพาะสาขาของตัวเอง`),
        info(h.notStoredDays ? `วันที่ค้างจากการดึงชั่วโมงครั้งล่าสุด: ${h.notStoredDays} วัน ของ ${h.notStoredPeople} คน` : "การดึงชั่วโมงครั้งล่าสุดไม่พบวันที่ค้าง — อาจไม่มีอะไรให้ปิด"),
        info("ผลมา สาย ขาด ของวันที่ปิดใช้คิดชั่วโมงทำงานและรายการหัก — ต้องดึงชั่วโมงทำงานใหม่หลังปิด"),
      ];
    },
    basis: async (c) => {
      const h = await hoursOf(c);
      return { frozen: h.frozen, version: h.version, days: h.notStoredDays };
    },
    doneTh: (d) => {
      const n = (d as { finalized: number }).finalized;
      return n ? `ปิดผลวันที่ค้างแล้ว ${n} รายการ — ดึงชั่วโมงทำงานใหม่ต่อ` : "ตรวจแล้ว ไม่มีวันที่ค้างให้ปิด";
    },
  },
  auditTarget: ({ systemId }) => ({ targetType: "AppSystem", targetId: systemId }),
  test: TEST,
  input: z.object({ period: HR_MONTH.describe("Payroll period, YYYY-MM.") }).strict(),
  async handler({ actor, input }) {
    const r = await finalizeWorkEntryDays(ctxOf(actor), await hrOpViewer(actor), { periodKey: input.period });
    if (!r.ok) {
      const e = hrResultRefusal({ ok: false, code: r.reason === WE_TEXT.frozen ? "FROZEN_CLOSED" : r.reason === WE_TEXT.buildNo ? "FORBIDDEN" : "TOO_MUCH", reason: r.reason === WE_TEXT.tooMuch ? `${r.reason} · ${PARTLY_TH}` : r.reason });
      throw r.reason === WE_TEXT.tooMuch ? e : nothingWritten(e); // มากเกินไป = บางหน้าอาจปิดไปแล้ว
    }
    return serializeFinalized(input.period, r.finalized);
  },
});

export const PAYROLL_RUN_WRITE_OPS: HrApiOp[] = [runsCreate, runsRecompute, runsDelete, runsApprove, runsPay, runsPayKeep, runsRecalcYear, runsReverse, attSync, finalizeDays];
