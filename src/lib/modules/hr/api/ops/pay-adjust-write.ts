// ops/pay-adjust-write.ts — รายการเพิ่ม/หักเงินเดือน: ยื่น · อนุมัติ · ไม่อนุมัติ · ลบ · ย้ายรายการค้าง · คืนเงินที่หักไว้ (ใบ HRAPI-8 · P19–P23) + งวดที่คืนเงินได้ (อ่าน)
//   🔴 งานเขียนทุกตัว tier 3 · channel tool: คีย์ยิง REST ตรง = 403 human_confirmation_required · คนกดยืนยันต้องมีคีย์ของปุ่มนั้น + เห็นเงินเดือน + ขอบเขตค่าจ้าง
//   อนุมัติ/ไม่อนุมัติแยกเป็นสอง op เพราะปุ่มใช้คนละคีย์ (hr.payadjust.approve / .reject) ⇒ ถือคีย์เดียวกดอีกปุ่มไม่ได้ ตั้งแต่ก่อนจองข้อเสนอ
//   เรียกเฉพาะตัวห่อ …As (payroll-gated.ts · adjustment-facts-gated.ts) และ giveBackClaim (บริการอ่านสมาชิกภาพจากฐานเอง)
//   การ์ด = ผลตรวจล่วงหน้าของบริการตัวเดียวกัน (dryRun) ⇒ งวดที่จะเข้า/คำปฏิเสธตรงกับตอนลงมือ · ตอนลงมือส่งแถวที่คนเห็น (expect) ให้บริการเทียบ
//   🔴 หนังสือยินยอมให้หักเงิน: ไม่มี op บันทึก (P24 — หน้าจอไม่มีปุ่ม) · การ์ดบอกตรง ๆ ว่ามีบันทึกหรือไม่ · รายการหักค่าของที่ไม่มีหนังสือยินยอม = ไม่ให้อนุมัติทางนี้
import { z } from "zod";
import { auditPayRead, hrExpected, hrOpViewer } from "../actor";
import {
  ADJUST_EXPECT, adjustmentBasis, adjustmentLines, type AdjustBasis, assertNotSelf, CONSENT_LAW_TH, DRAFT_V2_TH, info, isPerson, isPlus, KIND_TH, must, oldPeriodLines, ONE_OFF, ownMoneyLines, periodTh, personTh, refuse, signedBaht, signTh, targetOf, toExpect,
} from "../adjust-card";
import { assertNearPeriod, bahtTh, defineHrOp, HR_MONTH, line, payView, textLine, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeDecided, serializeMoved, serializeRequested } from "../serialize-adjust";
import { adjustPersonAs, draftOfPeriod, latestRunPeriodOf, offGridHoursText, payAdjustmentFactsAs, type AdjustmentFacts, type AdjustPersonFacts } from "../../adjustment-facts-gated";
import { giveBackClaim } from "../../payroll";
import { ADJUST_KINDS_INPUT, cancelPayAdjustmentAs, decidePayAdjustmentAs, giveBackPeriodAs, moveStrandedPayAdjustmentAs, payrollSettingsAs, requestPayAdjustmentAs } from "../../payroll-gated";

const TEST = "qc-hr-api-8";
const SKILL = "hr_payroll";
const WRITE = "hr.payroll.write";
const ID = z.string().min(1).max(64);
const INT4 = 2_147_483_647;
const SATANG = z.number().int().min(1).max(INT4);
const EMPTY = z.object({}).strict();
const D = { kind: "write", action: WRITE, test: TEST } as const;
const APPROVE = ["hr.payadjust.approve"] as const;
const REQUEST = ["hr.payadjust.request"] as const;
const ADJ_ID = { adjustmentId: { description: "Id of the pay addition or deduction." } };
const HOW_CONFIRMED = "Proposal only: a person confirms it in the app.";

// ═════════════ ยื่นรายการ (P19) ═════════════
type AskInput = { employeeId: string; period: string; kind: (typeof ADJUST_KINDS_INPUT)[number]; amountSatang?: number; hours?: number; note?: string };
const asked = (c: HrTargetCtx) => c.input as unknown as AskInput;
async function personOf(c: HrTargetCtx): Promise<AdjustPersonFacts> {
  const p = await adjustPersonAs(c.ctx, await hrOpViewer(c.actor), asked(c).employeeId);
  must(p);
  return p;
}
const askArgs = (i: AskInput) => ({ employeeId: i.employeeId, periodKey: i.period, kind: i.kind, ...(i.amountSatang === undefined ? {} : { amountSatang: i.amountSatang }), ...(i.hours === undefined ? {} : { hours: i.hours }), ...(i.note === undefined ? {} : { note: i.note }) });
/** ตรวจทุกข้อเหมือนตอนเขียน แล้วหยุดก่อนเขียน — ยอดมีเฉพาะผู้ดูยอดของคนนี้ */
async function askPlan(c: HrTargetCtx): Promise<{ amountSatang?: number }> {
  const r = await requestPayAdjustmentAs(c.ctx, await hrOpViewer(c.actor), askArgs(asked(c)), { dryRun: true });
  must(r);
  return r;
}
/** ยอด OT ที่คิดจากค่าจ้างซึ่งผู้ยื่นไม่มีสิทธิ์เห็น ⇒ ไม่อยู่บนการ์ดและไม่อยู่ในข้อมูลของข้อเสนอ */
const HIDDEN_AMOUNT = -1;
const create = defineHrOp({
  ...D,
  id: "payAdjustments.create",
  method: "POST",
  path: "/payroll/adjustments",
  summary: `File one pay addition or deduction for one employee in one payroll period: OT, COMMISSION, BONUS, ALLOWANCE (added) or DEDUCTION, ADVANCE (taken off). One-off, not recurring. Send amountSatang (1 baht = 100 satang), or hours for OT priced from the employee's own rate. It waits for an approver; nothing is paid before that. A period that already has a payroll run is refused. A DEDUCTION needs the employee's signed consent on paper. ${HOW_CONFIRMED}`,
  label: "ยื่นรายการเพิ่ม/หักเงินเดือน",
  tool: { name: "hr_pay_adjustments_create", skill: SKILL, hint: "Ask for the amount in baht and the period first. For goods taken or damaged use hr_stock_charges_create." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "files a request that waits for an approver: nothing is added to or taken from pay until another confirmation" },
    personKeys: REQUEST,
    noPayGate: "the form asks only for the request key; amounts computed from the wage are hidden from people who cannot see pay",
    private: true,
    target: async (c) => {
      const p = await adjustPersonAs(c.ctx, await hrOpViewer(c.actor), asked(c).employeeId);
      return targetOf(p, () => personTh(p as AdjustPersonFacts));
    },
    card: async (_i, c) => {
      const i = asked(c);
      assertNearPeriod(i.period);
      const p = await personOf(c);
      const off = offGridHoursText(p.payView, i.kind, i.hours);
      if (off) refuse("NOT_AVAILABLE", off);
      const plan = await askPlan(c);
      const money = i.hours === undefined ? signedBaht(i.kind, i.amountSatang!) : plan.amountSatang === undefined ? "คิดจากอัตราค่าจ้าง — ผู้ดูแลเงินเดือนจะเห็นยอด" : signedBaht(i.kind, plan.amountSatang);
      return [
        line("employeeId", "พนักงาน", `${personTh(p)}${p.ended ? " · พ้นสภาพแล้ว" : ""}`),
        line("kind", "รายการ", `${signTh(i.kind)} · ${KIND_TH[i.kind]} · ${ONE_OFF}`),
        ...(i.hours === undefined ? [line("amountSatang", "จำนวนเงิน", money)] : [line("hours", "ชั่วโมงโอที", `${i.hours} ชั่วโมง`), info(`จำนวนเงิน: ${money}`)]),
        line("period", "เข้างวด", `${periodTh(i.period)} — ยังไม่มีรอบจ่ายของงวดนี้`),
        ...oldPeriodLines(i.period, await latestRunPeriodOf(c.ctx, i.employeeId)),
        ...ownMoneyLines(isPerson(c.actor) && p.self),
        ...(i.note === undefined ? [] : [textLine("note", "หมายเหตุ", i.note)]),
        info("หลังยืนยันยังเป็น รออนุมัติ — ยังไม่กระทบยอดเงินเดือน"),
        ...(i.kind === "DEDUCTION" ? [info(CONSENT_LAW_TH)] : []),
      ];
    },
    basis: async (c) => {
      const plan = await askPlan(c);
      return { amountSatang: asked(c).amountSatang ?? plan.amountSatang ?? HIDDEN_AMOUNT };
    },
    expect: ["amountSatang"],
    doneTh: "ยื่นรายการแล้ว — รออนุมัติ",
  },
  input: z
    .object({
      employeeId: ID.describe("Employee id (from hr_employees_list)."),
      period: HR_MONTH.describe("Payroll period the item belongs to, YYYY-MM."),
      kind: z.enum(ADJUST_KINDS_INPUT).describe("OT, COMMISSION, BONUS, ALLOWANCE = added to pay. DEDUCTION, ADVANCE = taken off pay."),
      amountSatang: SATANG.optional().describe("Always positive, in satang (500 baht = 50000). The kind gives the sign."),
      hours: z.number().gt(0).max(744).optional().describe("OT only, instead of amountSatang: overtime hours, priced from the employee's own rate. Use steps of 0.25."),
      note: z.string().max(500).optional().describe("Optional note for the approver."),
    })
    .strict()
    .refine((v) => (v.amountSatang === undefined) !== (v.hours === undefined), { message: "ส่งจำนวนเงิน (amountSatang) หรือชั่วโมงโอที (hours) อย่างใดอย่างหนึ่ง", path: ["amountSatang"] })
    .refine((v) => v.hours === undefined || v.kind === "OT", { message: "hours ใช้กับ OT เท่านั้น", path: ["hours"] }),
  auditTarget: ({ data }) => adjTarget(data),
  async handler({ actor, input }) {
    const e = hrExpected<{ amountSatang: number }>(actor);
    const r = await requestPayAdjustmentAs(ctxOf(actor), await hrOpViewer(actor), askArgs(input), e.amountSatang === HIDDEN_AMOUNT ? {} : { expectAmountSatang: e.amountSatang });
    must(r);
    return serializeRequested(r, input.period);
  },
});
const adjTarget = (data: unknown): { targetType: string; targetId: string } | null => {
  const id = (data as { adjustmentId?: unknown } | null)?.adjustmentId;
  return typeof id === "string" ? { targetType: "HrPayAdjustment", targetId: id } : null;
};

// ═════════════ รายการที่มีอยู่แล้ว ═════════════
type Act = "APPROVE" | "REJECT" | "CANCEL" | "MOVE";
const KEY_OF = { APPROVE: "hr.payadjust.approve", REJECT: "hr.payadjust.reject", CANCEL: "hr.payadjust.approve", MOVE: "hr.payadjust.approve" } as const;
const readRow = async (c: HrTargetCtx, action: Parameters<typeof payAdjustmentFactsAs>[2]["action"]) => payAdjustmentFactsAs(c.ctx, await hrOpViewer(c.actor), { adjustmentId: c.params.adjustmentId ?? "", action });
async function rowOf(c: HrTargetCtx, action: Parameters<typeof readRow>[1]): Promise<AdjustmentFacts> {
  const r = await readRow(c, action);
  must(r);
  return r;
}
const rowLabel = (f: AdjustmentFacts): string => `${KIND_TH[f.kind] ?? f.kind} ของ ${personTh(f)}`;
/** มองเห็นแถวนี้ + ไม่ใช่เงิน/คำขอของตัวเอง (เจ้าของร้านยกเว้น) — ตรวจทั้งตอนเสนอและก่อนจองตอนกด */
const rowTarget = (act: Act) => async (c: HrTargetCtx) => {
  const viewer = await hrOpViewer(c.actor);
  const r = await readRow(c, KEY_OF[act]);
  if (r.ok) assertNotSelf(c.actor, viewer, r, act);
  return targetOf(r, () => rowLabel(r as AdjustmentFacts));
};
/** งวดที่จะไปเข้า ถ้าลงมือตอนนี้ (ผลตรวจล่วงหน้าของบริการ) — ลงมือไม่ได้ = ปฏิเสธด้วยเหตุผลของบริการ */
async function landing(c: HrTargetCtx, act: Act, f: AdjustmentFacts): Promise<string> {
  const [ctx, viewer, adjustmentId] = [c.ctx, await hrOpViewer(c.actor), f.id];
  if (act === "CANCEL") {
    must(await cancelPayAdjustmentAs(ctx, viewer, { adjustmentId }, { dryRun: true }));
    return "";
  }
  if (act === "MOVE") {
    const r = await moveStrandedPayAdjustmentAs(ctx, viewer, { adjustmentId }, { dryRun: true });
    must(r);
    return r.movedTo!;
  }
  const r = await decidePayAdjustmentAs(ctx, viewer, { adjustmentId, status: act === "APPROVE" ? "APPROVED" : "REJECTED" }, { dryRun: true });
  must(r);
  return act === "APPROVE" ? (r.movedTo ?? f.periodKey) : "";
}
const rowBasis = (act: Act) => async (c: HrTargetCtx) => {
  const f = await rowOf(c, KEY_OF[act]);
  return adjustmentBasis(f, await landing(c, act, f));
};
const seen = (actor: Parameters<typeof hrExpected>[0], lands: boolean) => toExpect(hrExpected<AdjustBasis>(actor), lands);
/** ผลต่อยอดเงินเดือนของคนนี้ */
async function effectLines(c: HrTargetCtx, f: AdjustmentFacts, lands: string): Promise<HrCardLine[]> {
  const moved = lands !== f.periodKey;
  const e = isPlus(f.kind) ? null : await payrollSettingsAs(c.ctx, await hrOpViewer(c.actor));
  if (e) must(e);
  // เครื่องคิดรุ่น 2 หักได้ไม่เกินเพดาน/ยอดที่จ่ายได้ — ส่วนที่เหลือยกไปงวดถัดไป ⇒ ห้ามบอกว่าหักเต็มแน่นอน (payroll-run-rules.ts ▸ เพดาน ม.76)
  const v2 = e?.engineVersion === 2;
  const pct = (bp: number, law: number): string => `${(f.consent ? bp : Math.min(bp, law)) / 100}%`;
  const cap = e && v2 ? (f.kind === "ADVANCE" ? " (ไม่เกินยอดที่เหลือจ่ายของงวด ส่วนที่เกินยกไปงวดถัดไป)" : ` (งวดละไม่เกินเพดานหัก ${pct(e.catCapBp, 1_000)} ของค่าจ้างงวดนั้นต่อประเภท และรวมทุกประเภทไม่เกิน ${pct(e.totalCapBp, 2_000)} ส่วนที่เกินยกไปงวดถัดไป)`) : "";
  const lift = e && v2 && f.kind === "DEDUCTION" ? [info(f.consent ? `มีบันทึกหนังสือยินยอม จึงใช้เพดานของร้าน ${e.catCapBp / 100}% / ${e.totalCapBp / 100}% แทน 10% / 20% ตามกฎหมาย` : "ไม่มีบันทึกหนังสือยินยอม จึงหักได้ไม่เกิน 10% ต่อประเภท และรวม 20%")] : [];
  const run = await draftOfPeriod(c.ctx, f.employeeId, f.periodKey);
  const net = run?.netSatang === null || run?.netSatang === undefined ? "" : ` · ยอดสุทธิของคนนี้ในรอบนั้นตอนนี้ ${bahtTh(run.netSatang)}`;
  return [
    ...(moved ? [info(`งวด ${f.periodKey} มีรอบจ่ายแล้ว${run?.status === "DRAFT" ? " (ร่าง)" : ""} รอบนั้นไม่เปลี่ยน${net}`)] : run ? [info(`มีรอบร่างของงวดนี้แล้ว ต้องคำนวณใหม่จึงจะมีรายการนี้${net}`)] : []),
    info(`หลังอนุมัติ: เข้ารอบจ่ายงวด ${periodTh(lands)} · ${isPlus(f.kind) ? f.kind === "REFUND" ? `ยอดจ่ายของงวดนั้นเพิ่ม ${bahtTh(f.amountSatang)} (เงินคืน ไม่ใช่เงินได้ ไม่คิดภาษีและประกันสังคม)` : `เงินได้ของงวดนั้นเพิ่ม ${bahtTh(f.amountSatang)} (ภาษีและประกันสังคมคิดตอนสร้างรอบ)` : `ยอดสุทธิของงวดนั้นลด ${bahtTh(f.amountSatang)}${cap}`}`),
    ...lift,
    ...oldPeriodLines(lands, await latestRunPeriodOf(c.ctx, f.employeeId)),
  ];
}
const approve = defineHrOp({
  ...D,
  id: "payAdjustments.approve",
  method: "POST",
  path: "/payroll/adjustments/{adjustmentId}/approve",
  summary: `Approve one waiting pay addition or deduction. It enters the payroll run of its period; when that period already has a run it moves to the next period without one (movedTo). A person cannot approve what they filed themselves or their own pay (the shop owner can). ${HOW_CONFIRMED}`,
  label: "อนุมัติรายการเพิ่ม/หักเงินเดือน",
  tool: { name: "hr_pay_adjustments_approve", skill: SKILL, risk: "DESTRUCTIVE", hint: "Tell the user the employee, amount and period first. For a deduction ask whether the signed consent was checked." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: APPROVE,
    personGate: payView,
    params: ADJ_ID,
    target: rowTarget("APPROVE"),
    ownTh: async (c) => { const r = await readRow(c, KEY_OF.APPROVE); return r.ok && r.ownRow ? "เป็นเงินเดือนของผู้กดยืนยันเอง" : null; },
    card: async (_i, c) => {
      const f = await rowOf(c, KEY_OF.APPROVE);
      const lands = await landing(c, "APPROVE", f);
      if (f.sourceType === "INVENTORY_ISSUE" && !f.consent) refuse("CONSENT_MISSING", "รายการหักค่าของนี้ไม่มีบันทึกหนังสือยินยอมของพนักงาน — อนุมัติผ่านผู้ช่วยไม่ได้ ตรวจที่หน้าเงินเดือน");
      return [...adjustmentLines(f, isPerson(c.actor)), ...(await effectLines(c, f, lands)), ...(f.kind === "DEDUCTION" ? [info(CONSENT_LAW_TH)] : [])];
    },
    basis: rowBasis("APPROVE"),
    expect: ADJUST_EXPECT,
    doneTh: (d) => { const to = (d as { movedTo?: string }).movedTo; return to ? `อนุมัติรายการแล้ว — ย้ายไปเข้างวด ${to} เพราะงวดเดิมมีรอบจ่ายแล้ว` : "อนุมัติรายการแล้ว — จะเข้ารอบจ่ายของงวดนั้น"; },
  },
  input: EMPTY,
  async handler({ actor, params }) {
    const r = await decidePayAdjustmentAs(ctxOf(actor), await hrOpViewer(actor), { adjustmentId: params.adjustmentId ?? "", status: "APPROVED" }, { expect: seen(actor, true) });
    must(r);
    return serializeDecided(r);
  },
  auditTarget: ({ data }) => adjTarget(data),
});
const reject = defineHrOp({
  ...D,
  id: "payAdjustments.reject",
  method: "POST",
  path: "/payroll/adjustments/{adjustmentId}/reject",
  summary: `Turn down one waiting pay addition or deduction. It never enters payroll. A person cannot turn down what they filed themselves, or a deduction from their own pay (the shop owner can). Final: a new request is needed afterwards. ${HOW_CONFIRMED}`,
  label: "ไม่อนุมัติรายการเพิ่ม/หักเงินเดือน",
  tool: { name: "hr_pay_adjustments_reject", skill: SKILL },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "only closes a waiting request: no money moves and the same request can be filed again" },
    personKeys: ["hr.payadjust.reject"],
    personGate: payView,
    params: ADJ_ID,
    target: rowTarget("REJECT"),
    card: async (_i, c) => {
      const f = await rowOf(c, KEY_OF.REJECT);
      await landing(c, "REJECT", f);
      return [...adjustmentLines(f, isPerson(c.actor)), info("หลังยืนยัน: รายการนี้ถูกปิด ไม่เข้ารอบจ่ายใด — ต้องการอีกครั้งต้องยื่นใหม่")];
    },
    basis: rowBasis("REJECT"),
    expect: ADJUST_EXPECT,
    doneTh: "ไม่อนุมัติรายการแล้ว",
  },
  input: EMPTY,
  async handler({ actor, params }) {
    const r = await decidePayAdjustmentAs(ctxOf(actor), await hrOpViewer(actor), { adjustmentId: params.adjustmentId ?? "", status: "REJECTED" }, { expect: seen(actor, false) });
    must(r);
    return serializeDecided(r);
  },
  auditTarget: ({ data }) => adjTarget(data),
});

const cancel = defineHrOp({
  ...D,
  id: "payAdjustments.delete",
  method: "DELETE",
  path: "/payroll/adjustments/{adjustmentId}",
  summary: `Delete one pay addition or deduction that is not in an approved or paid run. In a draft run the run is recomputed at once. Items made by CRM commissions, overtime requests, the late and absence rules, or a stock charge with a refund recorded are refused (change them at their source). ${HOW_CONFIRMED}`,
  label: "ลบรายการเพิ่ม/หักเงินเดือน",
  tool: { name: "hr_pay_adjustments_delete", skill: SKILL, risk: "DESTRUCTIVE", hint: "To turn down a waiting request use hr_pay_adjustments_reject; for stock charges prefer hr_stock_charges_withdraw." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: APPROVE,
    personGate: payView,
    params: ADJ_ID,
    target: rowTarget("CANCEL"),
    card: async (_i, c) => {
      const f = await rowOf(c, KEY_OF.CANCEL);
      await landing(c, "CANCEL", f);
      return [
        ...adjustmentLines(f, isPerson(c.actor)),
        f.runId
          ? info(`หลังยืนยัน: ลบถาวร และคำนวณรอบร่างงวด ${f.runPeriodKey} ใหม่ทันที · ยอดสุทธิของคนนี้ในรอบร่างตอนนี้ ${bahtTh(f.draftNetSatang)} จะ${isPlus(f.kind) ? "ลดลง" : "เพิ่มขึ้น"}ตามรายการที่ลบ`)
          : info("หลังยืนยัน: ลบถาวร ไม่เข้ารอบจ่ายใด"),
        ...(f.draftV2 ? [info(DRAFT_V2_TH)] : []),
        ...(f.kind === "DEDUCTION" ? [info("การคืนเงินที่อ้างรายการหักนี้และยังไม่เข้ารอบ จะถูกยกเลิกด้วย")] : []),
      ];
    },
    basis: rowBasis("CANCEL"),
    expect: ADJUST_EXPECT,
    doneTh: "ลบรายการแล้ว",
  },
  input: EMPTY,
  async handler({ actor, params }) {
    const r = await cancelPayAdjustmentAs(ctxOf(actor), await hrOpViewer(actor), { adjustmentId: params.adjustmentId ?? "" }, { expect: seen(actor, false) });
    must(r);
    return { adjustmentId: r.adjustmentId, deleted: true };
  },
  auditTarget: ({ data }) => adjTarget(data),
});

const move = defineHrOp({
  ...D,
  id: "payAdjustments.move",
  method: "POST",
  path: "/payroll/adjustments/{adjustmentId}/move",
  summary: `Move a left-behind pay addition or deduction (its period already has a run without it) to the next period without a run, so it gets paid or deducted there. Items that are not left behind are refused. ${HOW_CONFIRMED}`,
  label: "ย้ายรายการค้างไปงวดถัดไป",
  tool: { name: "hr_pay_adjustments_move", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: APPROVE,
    personGate: payView,
    params: ADJ_ID,
    target: rowTarget("MOVE"),
    card: async (_i, c) => {
      const f = await rowOf(c, KEY_OF.MOVE);
      const to = await landing(c, "MOVE", f);
      return [
        ...adjustmentLines(f, isPerson(c.actor)),
        info(`หลังยืนยัน: ย้ายจากงวด ${periodTh(f.periodKey)} ไปงวด ${periodTh(to)} · ${signedBaht(f.kind, f.amountSatang)}${f.status === "PENDING" ? " · ยังต้องอนุมัติก่อนจึงเข้ารอบ" : ""}`),
        info(`รอบจ่ายของงวด ${f.periodKey} ไม่เปลี่ยน`),
      ];
    },
    basis: rowBasis("MOVE"),
    expect: ADJUST_EXPECT,
    doneTh: (d) => `ย้ายไปงวด ${(d as { movedTo?: string }).movedTo ?? "ถัดไป"} แล้ว`,
  },
  input: EMPTY,
  async handler({ actor, params }) {
    const r = await moveStrandedPayAdjustmentAs(ctxOf(actor), await hrOpViewer(actor), { adjustmentId: params.adjustmentId ?? "" }, { expect: seen(actor, true) });
    must(r);
    return serializeMoved(r);
  },
  auditTarget: ({ data }) => adjTarget(data),
});

// ═════════════ คืนเงินที่หักไปแล้ว (P23) ═════════════
const GIVE_CODE: Readonly<Record<string, string>> = { NO: "NOT_DEDUCTED", ENGINE: "ENGINE_V1", AMOUNT: "AMOUNT", PERIOD: "PERIOD", STALE: "STALE" };
type GiveInput = { amountSatang: number; period: string };
/** เงินของรายการหักค่าของคืนได้ทางเดียว (HRAPI-78 · F1) — สองทางพร้อมกัน = พนักงานได้เงินก้อนเดียวกันสองครั้ง */
const FROM_STOCK_TH = "รายการนี้มาจากการหักค่าของ/ค่าเสียหาย — คืนเงินด้วยการถอนรายการหักค่าของ (hr_stock_charges_withdraw) แล้วบันทึกว่าคืนแล้ว ไม่คืนผ่านเงินเดือน";
const assertNotStock = (f: AdjustmentFacts): void => { if (f.fromStock) refuse("STOCK_CHARGE", FROM_STOCK_TH); };
async function giveBackPlan(c: HrTargetCtx): Promise<number> {
  const i = c.input as unknown as GiveInput;
  const r = await giveBackClaim(c.ctx, { userId: (await hrOpViewer(c.actor)).userId }, { claimId: c.params.adjustmentId ?? "", amountSatang: i.amountSatang, periodKey: i.period }, { dryRun: true });
  if (!r.ok) refuse(GIVE_CODE[r.code] ?? r.code, r.reason);
  return r.remainingSatang!;
}
const giveBack = defineHrOp({
  ...D,
  id: "payAdjustments.giveBack",
  method: "POST",
  path: "/payroll/adjustments/{adjustmentId}/give-back",
  summary: `Give money back for a DEDUCTION already taken in an approved or paid run: files a REFUND in a later period, up to the amount not given back yet. Stock charges are refused (withdraw them instead) unless part of the same charge was already given back this way: then the rest is given back here too. It waits for an approver. Payroll engine 2 only. ${HOW_CONFIRMED}`,
  label: "คืนเงินรายการที่หักไปแล้ว",
  tool: { name: "hr_pay_adjustments_give_back", skill: SKILL, hint: "Get the period from hr_pay_adjustments_give_back_period." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "files a refund that waits for an approver: no money moves until another confirmation" },
    personKeys: REQUEST,
    personGate: payView,
    params: ADJ_ID,
    target: async (c) => {
      const r = await readRow(c, "hr.payadjust.request");
      return targetOf(r, () => rowLabel(r as AdjustmentFacts));
    },
    card: async (_i, c) => {
      const f = await rowOf(c, "hr.payadjust.request");
      assertNotStock(f);
      assertNearPeriod(String(c.input.period));
      const left = await giveBackPlan(c);
      const i = c.input as unknown as GiveInput;
      return [
        ...adjustmentLines(f, isPerson(c.actor)),
        line("amountSatang", "คืนเงิน", `${bahtTh(i.amountSatang)} · คืนได้อีกไม่เกิน ${bahtTh(left)}`),
        line("period", "คืนในงวด", periodTh(i.period)),
        info("หลังยืนยันยังเป็น รออนุมัติ — อนุมัติแล้วจึงเข้ารอบจ่ายของงวดนั้น"),
      ];
    },
    basis: async (c) => {
      const f = await rowOf(c, "hr.payadjust.request");
      assertNotStock(f);
      return { ...adjustmentBasis(f, ""), remainingSatang: await giveBackPlan(c) };
    },
    expect: ["remainingSatang"],
    doneTh: "บันทึกการคืนเงินแล้ว — รออนุมัติ",
  },
  input: z.object({ amountSatang: SATANG.describe("Amount to give back, in satang."), period: HR_MONTH.describe("Period the refund is paid in, YYYY-MM: after the employee's latest run and without a run of its own.") }).strict(),
  async handler({ actor, params, input }) {
    const e = hrExpected<{ remainingSatang: number }>(actor);
    const viewer = await hrOpViewer(actor);
    const f = await payAdjustmentFactsAs(ctxOf(actor), viewer, { adjustmentId: params.adjustmentId ?? "", action: "hr.payadjust.request" });
    must(f);
    assertNotStock(f);
    const r = await giveBackClaim(ctxOf(actor), { userId: viewer.userId }, { claimId: params.adjustmentId ?? "", amountSatang: input.amountSatang, periodKey: input.period }, { expect: { remainingSatang: e.remainingSatang } });
    if (!r.ok) refuse(GIVE_CODE[r.code] ?? r.code, r.reason);
    return { ...serializeRequested({ adjustmentId: r.id, status: "PENDING", amountSatang: input.amountSatang }, input.period), refundOf: params.adjustmentId ?? "" };
  },
  auditTarget: ({ data }) => adjTarget(data),
});
const giveBackPeriod = defineHrOp({
  id: "payAdjustments.giveBackPeriod",
  method: "GET",
  path: "/payroll/adjustments/{adjustmentId}/give-back-period",
  kind: "read",
  action: "hr.payrun.read",
  summary: "The first period in which a deduction already taken in a run can be given back (first period after the employee's latest run that has no run yet). period null = it cannot be given back through payroll (not in a run, or the employee has left). Audited.",
  label: "งวดที่คืนเงินรายการหักได้",
  tool: { name: "hr_pay_adjustments_give_back_period", skill: SKILL, hint: "Use before hr_pay_adjustments_give_back." },
  hr: { personKeys: ["hr.payroll.read"], personGate: payView, params: ADJ_ID },
  test: TEST,
  input: EMPTY,
  async handler({ actor, params }) {
    const adjustmentId = params.adjustmentId ?? "";
    const r = await giveBackPeriodAs(ctxOf(actor), await hrOpViewer(actor), { adjustmentId });
    must(r);
    await auditPayRead(actor, "hr.api.pay_adjustments.read", "HrPayAdjustment", adjustmentId, { period: r.periodKey });
    return { adjustmentId, period: r.periodKey };
  },
});

export const PAY_ADJUST_WRITE_OPS: HrApiOp[] = [create, approve, reject, cancel, move, giveBack, giveBackPeriod];
