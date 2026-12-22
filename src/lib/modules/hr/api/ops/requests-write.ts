// ops/requests-write.ts — ยื่น/ยกเลิกคำขอประจำวัน: แก้เวลา · โอที · ยกเลิกใบลา (ใบ HRAPI-2 · A13 A16 O2 O5 L6)
//   บริการเดียวกับหน้าจอ (correction.ts · ot.ts · service.ts cancelLeave) — ตรวจสิทธิ์/สาขา/สถานะเองทั้งหมด
//   🔴 คำขอแก้เวลาที่ "เจ้าของร้าน" ยื่น = ใช้ผลทันที (มติ Q4 ของ H2.6) และคีย์ API = เจ้าของร้านผู้ออกคีย์ ⇒ คีย์ยื่นตรงไม่ได้ ต้องให้คนกดยืนยัน (tier 3 · HRAPI-5-FIX)
//   ยกเลิกได้เฉพาะคำขอที่ผู้กระทำยื่นเองหรือเป็นของเขาเอง — ของคนอื่น = ไม่พบ
//   ข้อความเหตุผลรับเข้าอย่างเดียว (requestNote) ไม่ส่งกลับ ไม่ขึ้นการ์ด · สลับกะไม่อยู่ที่นี่: ยื่นแทนไม่ได้ (swap.ts Q4) ⇒ เป็นงานของตัวพนักงานเอง
import { z } from "zod";
import { formatThaiDateFull, formatThaiDateTimeFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { hrConfirmFirst, hrForbidden } from "../http-errors";
import { change, defineHrOp, HR_DAY, HR_ID, isRealDay, line, privateLine, typed, type HrApiOp, type HrTargetCtx } from "../op";
import type { HrTarget, HrViewer } from "../access";
import { serializeCancelled, serializeOtFiled, serializeRequestFiled } from "../serialize-write";
import { correctionLite, coversEmployeeOn, employeeLabel, employeeLite, leaveLite, otRequestLite, punchesOn, punchFor } from "../write-lookup";
import { notPossible, writeRefusal, type RefusalTable } from "../write-refusal";
import { cancelCorrection, requestCorrection } from "../../correction";
import { CORRECTION_ACTIONS, CORRECTION_RULES, CORRECTION_TEXT as C, PUNCH_KINDS } from "../../correction-rules";
import { cancelOtRequest, requestOt } from "../../ot";
import { OT_TEXT as O } from "../../ot-rules";
import { CANCEL_NOT_FOUND, cancelLeave } from "../../service";
import { bkkDayKey } from "../../time-rules";
import thMessages from "@/messages/th/common.json"; // ตารางผลของ cancelLeave = คีย์ hr.leave.cancelMsg (ตารางเดียวกับ cancelLeaveAction)

const TEST = "qc-hr-api-2";
const ID = HR_ID;
const SCOPE = "hr.time.write";
const ctxOf = (a: HrTargetCtx["actor"]) => ({ tenantId: a.tenantId, systemId: a.systemId });
const NOTE_MAX = CORRECTION_RULES.REASON_MAX;
const auditAs = (targetType: string) => ({ data }: { data: unknown }) => {
  const id = data && typeof data === "object" ? (data as { id?: unknown }).id : null;
  return typeof id === "string" ? { targetType, targetId: id } : null;
};

// ═════════════ แก้เวลา ═════════════
const CORRECTION_TABLE: RefusalTable = [
  [C.empNf, "NOT_FOUND"], [C.targetNf, "NOT_FOUND"], [C.notOwn, "NOT_FOUND"], [C.stale, "ALREADY_DECIDED"], [C.dupPending, "DUPLICATE"], [C.dup, "DUPLICATE"], [C.paid, "PAYROLL_LOCKED"], [C.period, "PAYROLL_LOCKED"],
  [C.tooMany, "TOO_MANY_PENDING"], [C.reason, "NOTE"], [C.badInput, "INPUT"], [C.future, "FUTURE"], [C.tooOld, "TOO_OLD"], [C.outOfEmployment, "OUT_OF_EMPLOYMENT"], [C.order, "ORDER"], [C.tooLong, "TOO_LONG"], [C.same, "SAME_TIME"],
];
/** เวลาไทยแบบช่องกรอกของหน้าจอ "YYYY-MM-DDTHH:mm" */
const BKK_AT = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/)
  .refine((v) => isRealDay(v.slice(0, 10)), { message: "วันเวลาไม่ถูกต้อง (YYYY-MM-DDTHH:mm)" });
const bkkAt = (v: string): Date => new Date(`${v}:00+07:00`);
const dayOfAt = (v: unknown): string | undefined => (typeof v === "string" ? v.slice(0, 10) : undefined);
const KIND_TH: Readonly<Record<string, string>> = { IN: "เข้างาน", OUT: "ออกงาน", BREAK_START: "เริ่มพัก", BREAK_END: "กลับจากพัก" };
const ACTION_TH: Readonly<Record<string, string>> = { ADD: "เพิ่มการลงเวลาที่ขาด", CHANGE: "แก้เวลาที่ลงไว้", VOID: "ยกเลิกการลงเวลา" };

const correctionInput = z
  .object({
    employeeId: ID.describe("Employee id."),
    action: z.enum([...CORRECTION_ACTIONS] as [string, ...string[]]).describe("ADD a missing punch, CHANGE the time of a punch, or VOID a punch."),
    kind: z.enum([...PUNCH_KINDS] as [string, ...string[]]).optional().describe("ADD only: IN, OUT, BREAK_START or BREAK_END."),
    attendanceId: ID.optional().describe("CHANGE and VOID only: id of the punch."),
    at: BKK_AT.optional().describe("ADD and CHANGE only: the right time, YYYY-MM-DDTHH:mm in Asia/Bangkok, not in the future, at most 35 days back."),
    requestNote: z.string().trim().min(CORRECTION_RULES.REASON_MIN).max(NOTE_MAX).describe("Why the time is wrong (3 to 200 characters). Stored for the approver; never returned by the API."),
  })
  .strict()
  .superRefine((v, x) => {
    const need = (f: "kind" | "attendanceId" | "at", want: boolean) => {
      if (want && v[f] === undefined) x.addIssue({ code: "custom", path: [f], message: `ต้องระบุเมื่อ action เป็น ${v.action}` });
      if (!want && v[f] !== undefined) x.addIssue({ code: "custom", path: [f], message: `ใช้กับ action ${v.action} ไม่ได้` });
    };
    need("kind", v.action === "ADD");
    need("attendanceId", v.action !== "ADD");
    need("at", v.action !== "VOID");
  });

const correctionsCreate = defineHrOp({
  id: "corrections.create",
  method: "POST",
  path: "/corrections",
  kind: "write",
  action: SCOPE,
  summary: "File a time correction for an employee: ADD, CHANGE or VOID one punch. A person must confirm it, because worked time decides pay: an API key can only propose it with the MCP tool. When the shop owner confirms, the correction takes effect at once (status APPROVED), exactly as in the app; confirmed by a manager it stays PENDING for approval. Months with an approved payroll are refused.",
  label: "ยื่นแก้เวลาแทนพนักงาน",
  tool: { name: "hr_corrections_create", skill: "hr_time", hint: "Ask the user why; put it in requestNote." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "แก้เวลาผิดยื่นแก้ซ้ำได้ และเดือนที่อนุมัติเงินเดือนแล้วบริการปฏิเสธเอง" },
    private: true, // เหตุผล (requestNote) เป็นเรื่องของพนักงาน
    personKeys: ["hr.employee.create"], // correction-actions.ts keyGate
    target: async (c) => {
      const e = await employeeLite(c.ctx, String(c.input.employeeId));
      if (!e) return { ok: false, gone: true };
      const v = await hrOpViewer(c.actor);
      const punch = c.input.attendanceId ? await punchFor(c.ctx, v, e.id, String(c.input.attendanceId), dayOfAt(c.input.at)) : null;
      if (!coversEmployeeOn(v, e, dayOfAt(c.input.at) ?? bkkDayKey(punch ? new Date(punch.at) : new Date()))) return { ok: false };
      if (c.input.attendanceId && !punch) return { ok: false, gone: true };
      return { ok: true, label: employeeLabel(e) };
    },
    card: async (i, c) => {
      const e = await employeeLite(c.ctx, String(i.employeeId));
      const p = i.attendanceId ? await punchFor(c.ctx, await hrOpViewer(c.actor), String(i.employeeId), String(i.attendanceId), dayOfAt(i.at)) : null;
      const was = p ? formatThaiDateTimeFull(p.at) : null;
      return [
        line("employeeId", "พนักงาน", employeeLabel(e)),
        line("action", "เรื่อง", ACTION_TH[String(i.action)] ?? i.action),
        ...(i.kind ? [line("kind", "ชนิด", KIND_TH[String(i.kind)] ?? i.kind)] : []),
        ...(i.attendanceId ? [line("attendanceId", "รายการเดิม", p ? `${KIND_TH[String(p.kind)] ?? p.kind} ${was}` : "ไม่พบ")] : []),
        ...(i.at ? [was ? change("at", "เวลา", was, formatThaiDateTimeFull(bkkAt(String(i.at)))) : line("at", "เวลา", formatThaiDateTimeFull(bkkAt(String(i.at))))] : []),
        privateLine("requestNote", "เหตุผล", i.requestNote),
        line([], "ผล", "เจ้าของร้านเป็นผู้กดยืนยัน = แก้เวลาทันที · ผู้อื่นกด = รออนุมัติ — มีผลกับชั่วโมงทำงานและเงินของงวดที่ยังไม่อนุมัติ"),
      ];
    },
    basis: async (c) => {
      const v = await hrOpViewer(c.actor);
      const e = String(c.input.employeeId);
      if (!c.input.attendanceId) return (await punchesOn(c.ctx, v, e, dayOfAt(c.input.at) ?? "")).join("|") || "ไม่มีการลงเวลา";
      const p = await punchFor(c.ctx, v, e, String(c.input.attendanceId), dayOfAt(c.input.at));
      return p ? `${p.id}:${p.kind}:${new Date(p.at).toISOString()}` : "ไม่พบ";
    },
    doneTh: (d) => ((d as { status?: unknown }).status === "APPROVED" ? "แก้เวลาแล้ว — เจ้าของร้านเป็นผู้ยื่น จึงมีผลทันที" : "ยื่นแก้เวลาแล้ว — รออนุมัติ"),
  },
  test: TEST,
  input: correctionInput,
  auditTarget: auditAs("HrTimeCorrection"),
  async handler({ actor, input }) {
    const r = await requestCorrection(ctxOf(actor), await hrOpViewer(actor), {
      employeeId: input.employeeId,
      action: input.action,
      kind: input.kind ?? null,
      attendanceId: input.attendanceId ?? null,
      at: input.at ? bkkAt(input.at) : null,
      reason: input.requestNote,
    });
    if (!r.ok) throw writeRefusal(r.reason, CORRECTION_TABLE);
    return serializeRequestFiled(r);
  },
});

// ═════════════ ยกเลิกคำขอของตัวเอง ═════════════
type OwnRow = { status: string; requestedByUserId: string | null; employee: { linkedUserId: string | null } };
/** คำขอที่ผู้กระทำยื่นหรือเป็นของเขา และยังรออนุมัติ — ของคนอื่น = ไม่เห็น */
async function cancelTarget(c: HrTargetCtx, r: OwnRow | null, label: string, closedTh: string): Promise<HrTarget> {
  if (!r) return { ok: false, gone: true };
  const uid = (await hrOpViewer(c.actor)).userId;
  if (r.requestedByUserId !== uid && r.employee.linkedUserId !== uid) return { ok: false };
  return r.status === "PENDING" ? { ok: true, label } : notPossible(c, closedTh);
}
const idParam = (name: string, tool: string) => ({ [name]: { type: "string", description: `Id of a PENDING request filed by the acting person (from ${tool}).` } });

const correctionsCancel = defineHrOp({
  id: "corrections.cancel",
  method: "POST",
  path: "/corrections/{correctionId}/cancel",
  kind: "write",
  action: SCOPE,
  summary: "Cancel a time correction that is still PENDING. Only the person who filed it, or the employee it belongs to, can cancel; anything else answers 404. An API key acts as the shop owner who issued it, and corrections the owner confirms are applied at once, so for a key this only covers a correction someone else filed for the owner.",
  label: "ยกเลิกคำขอแก้เวลา",
  tool: { name: "hr_corrections_cancel", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: ["hr.employee.create"], // ผู้ยื่นแทนได้ = คีย์นี้ · ของตัวพนักงานเองที่ไม่มีคีย์ = me.corrections.cancel
    params: idParam("correctionId", "the list of corrections"),
    target: async (c) => {
      const r = await correctionLite(c.ctx, c.params.correctionId ?? "");
      return cancelTarget(c, r, r ? `${typed(r.employee.name)} · ${ACTION_TH[r.action] ?? r.action} ${KIND_TH[String(r.kind)] ?? ""} ${formatThaiDateTimeFull(r.proposedAt)}` : "", C.stale);
    },
    card: () => [],
    doneTh: "ยกเลิกคำขอแก้เวลาแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditAs("HrTimeCorrection"),
  async handler({ actor, params }) {
    const id = params.correctionId ?? "";
    const r = await cancelCorrection(ctxOf(actor), await hrOpViewer(actor), id);
    if (!r.ok) throw writeRefusal(r.reason, CORRECTION_TABLE);
    return serializeCancelled(id);
  },
});

// ═════════════ โอที ═════════════
const OT_HIDDEN_TH = "ยื่นโอทีให้พนักงานคนนี้ในวันนี้ไม่ได้ — ตรวจข้อมูลของพนักงานที่หน้าจองานบุคคล";
const OT_TABLE: RefusalTable = [
  [O.noPermRequest, "NOT_FOUND"], [O.notFound, "NOT_FOUND"], [O.cancelNo, "ALREADY_DECIDED"], [O.overlap, "OVERLAP"], [O.dayOffOne, "DUPLICATE"],
  [O.range, "RANGE"], [O.tooShort, "TOO_SHORT"], [O.tooLong, "TOO_LONG"], [O.late, "LATE"], [O.tooFar, "TOO_FAR"], [O.outOfEmployment, "OUT_OF_EMPLOYMENT"], [O.ended, "EMPLOYEE_ENDED"], [O.leaveDay, "ON_LEAVE"], [O.noRate, "NO_PAY_RATE"],
  [OT_HIDDEN_TH, "NOT_ELIGIBLE"],
];
/** ผู้ยื่นแทนของหน้าจอ (ot.ts canRequestFor): เจ้าของร้าน · ผู้จัดการ · คีย์ hr.payadjust.request ที่ให้ไว้ชัด — สาขาตรวจที่แถวพนักงาน */
const mayRequestOt = (v: HrViewer): boolean => v.role === "OWNER" || v.role === "MANAGER" || v.permissions["hr.payadjust.request"] === true || v.permissions["hr.*"] === true;
const HM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const otCreate = defineHrOp({
  id: "otRequests.create",
  method: "POST",
  path: "/ot-requests",
  kind: "write",
  action: SCOPE,
  summary: "File an overtime request for an employee. It is always created PENDING and pays nothing until someone approves it. end not later than start means the next day. The shop's own limits apply (how late after the work, how far ahead, 15 minutes to 16 hours). warnWeek true = more than 36 hours of overtime that week. A key files as the shop owner who issued it.",
  label: "ยื่นคำขอโอทีแทนพนักงาน",
  tool: { name: "hr_ot_requests_create", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    // ด่านจริงของหน้าจอ = mayRequestOt (รวมพนักงานที่ถือ hr.payadjust.request อย่างเดียว) · ประกาศคีย์นั้นใน personKeys ไม่ได้ (ฐานบังคับ tier 3)
    //   ⇒ ใช้ hr.employee.create + ด่านจริง = แคบกว่าหน้าจอสำหรับพนักงานกลุ่มนั้นกลุ่มเดียว (ledger/wo-notes/hrapi-2.md)
    personKeys: ["hr.employee.create"],
    personGate: mayRequestOt,
    private: true, // เหตุผล (requestNote) เป็นเรื่องของพนักงาน
    target: async (c) => {
      const e = await employeeLite(c.ctx, String(c.input.employeeId));
      if (!e) return { ok: false, gone: true };
      return coversEmployeeOn(await hrOpViewer(c.actor), e, String(c.input.date)) ? { ok: true, label: employeeLabel(e) } : { ok: false };
    },
    card: async (i, c) => {
      const next = String(i.end) <= String(i.start);
      return [
        line("employeeId", "พนักงาน", employeeLabel(await employeeLite(c.ctx, String(i.employeeId)))),
        line("date", "วันที่", formatThaiDateFull(String(i.date))),
        line(["start", "end"], "เวลา", `${String(i.start)}–${String(i.end)}${next ? " (เลิกวันถัดไป)" : ""}`),
        ...(i.requestNote !== undefined ? [privateLine("requestNote", "เหตุผล", i.requestNote)] : []),
      ];
    },
    doneTh: (d) => `ยื่นคำขอโอทีแล้ว — รออนุมัติ${(d as { warnWeek?: unknown }).warnWeek === true ? " · เตือน: โอทีสัปดาห์นี้เกิน 36 ชั่วโมง" : ""}`,
  },
  test: TEST,
  input: z
    .object({
      employeeId: ID.describe("Employee id."),
      date: HR_DAY.describe("Day the overtime starts, YYYY-MM-DD (Asia/Bangkok)."),
      start: HM.describe("Start time HH:mm (Asia/Bangkok)."),
      end: HM.describe("End time HH:mm. Not later than start = the next day."),
      requestNote: z.string().trim().max(NOTE_MAX).optional().describe("Why (optional, at most 200 characters). Stored for the approver; never returned by the API."),
    })
    .strict(),
  auditTarget: auditAs("HrOtRequest"),
  async handler({ actor, input }) {
    const r = await requestOt(ctxOf(actor), await hrOpViewer(actor), { employeeId: input.employeeId, date: input.date, start: input.start, end: input.end, reason: input.requestNote ?? "" });
    if (!r.ok) {
      // NOTE 7: คีย์ที่อ่านค่าจ้าง/ใบลาไม่ได้ ต้องไม่รู้จากคำปฏิเสธว่าคนนี้ไม่มีฐานค่าจ้าง หรือลาอยู่ — สองเหตุนี้ตอบรวมกัน
      const hidden = actor.kind === "apikey" && ((r.reason === O.noRate && !actor.can("hr.payroll.read") && !actor.can("hr.payrun.read")) || (r.reason === O.leaveDay && !actor.can("hr.leave.read")));
      throw writeRefusal(hidden ? OT_HIDDEN_TH : r.reason, OT_TABLE);
    }
    return serializeOtFiled(r);
  },
});

const otCancel = defineHrOp({
  id: "otRequests.cancel",
  method: "POST",
  path: "/ot-requests/{otRequestId}/cancel",
  kind: "write",
  action: SCOPE,
  summary: "Cancel an overtime request that is still PENDING. Only the person who filed it, or the employee it belongs to, can cancel; anything else answers 404. A key acts as the shop owner who issued it, so it can cancel what it filed itself.",
  label: "ยกเลิกคำขอโอที",
  tool: { name: "hr_ot_requests_cancel", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: ["hr.employee.create"], // เท่ากับ otRequests.create · ของตัวพนักงานเองที่ไม่มีคีย์ = me.ot.cancel
    params: idParam("otRequestId", "the list of overtime requests"),
    target: async (c) => {
      const r = await otRequestLite(c.ctx, c.params.otRequestId ?? "");
      return cancelTarget(c, r, r ? `${typed(r.employee.name)} · ${formatThaiDateTimeFull(r.startAt)} ถึง ${formatThaiDateTimeFull(r.endAt)}` : "", O.cancelNo);
    },
    card: () => [],
    doneTh: "ยกเลิกคำขอโอทีแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditAs("HrOtRequest"),
  async handler({ actor, params }) {
    const id = params.otRequestId ?? "";
    const r = await cancelOtRequest(ctxOf(actor), await hrOpViewer(actor), id, { hideForeign: true });
    if (!r.ok) throw writeRefusal(r.reason, OT_TABLE);
    return serializeCancelled(id);
  },
});

// ═════════════ ใบลา ═════════════
const LM = thMessages.hr.leave.cancelMsg;
const LEAVE_TABLE: RefusalTable = [
  [CANCEL_NOT_FOUND, "NOT_FOUND"], [LM.notMine, "FORBIDDEN"], [LM.decided, "ALREADY_DECIDED"], [LM.closedRejected, "ALREADY_DECIDED"], [LM.closedCancelled, "ALREADY_DECIDED"], [LM.stale, "STALE"], [LM.started, "ALREADY_STARTED"], [LM.paid, "PAYROLL_LOCKED"],
];
const NOT_FILER_EN = "This leave waits in an approval chain under the employee's own account; only that employee can cancel it.";
const LEAVE_TH: Readonly<Record<string, string>> = { SICK: "ลาป่วย", PERSONAL: "ลากิจ", VACATION: "ลาพักร้อน", OTHER: "ลาอื่น ๆ" };
const leavesCancel = defineHrOp({
  id: "leaves.cancel",
  method: "POST",
  path: "/leaves/{leaveId}/cancel",
  kind: "write",
  action: SCOPE, // + scope ใบลาทั้งคู่ใน needs — คีย์ hr-leave ที่ออกไปแล้ว (ไม่มี hr.time.write) ต้องไม่ได้ความสามารถนี้เพิ่มเอง
  summary: "Cancel a leave request that is still PENDING, together with its approval request. Only a party to the leave can: the employee it belongs to, or the person who filed it for them; anything else answers 404. When the employee has an own SHARK account and the leave waits in an approval chain, only that employee can cancel it (403 for the filer). A decided leave cannot be cancelled here (409). A key acts as the shop owner who issued it; the owner's own approved leave can be cancelled until the day it starts. A key can do this directly only for a PENDING leave that starts after today; for an approved leave, or one that has started, the days become working days again (absence, pay), so it answers 403 human_confirmation_required: propose it with the tool.",
  label: "ยกเลิกใบลา",
  tool: { name: "hr_leaves_cancel", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    needs: ["hr.leave.request", "hr.leave.decide"], // คู่เดียวกับ leaves.create (F3)
    private: true, // การ์ดบอกประเภทการลา (ลาป่วย)
    personKeys: ["hr.leave.request"], // ปุ่ม "ยกเลิก" ในคำขอของฉัน = ผู้ยื่น (ยื่นได้ด้วยคีย์นี้)
    params: idParam("leaveId", "hr_leaves_list"),
    target: async (c) => {
      const l = await leaveLite(c.ctx, c.params.leaveId ?? "", (await hrOpViewer(c.actor)).userId);
      if (!l) return { ok: false, gone: true };
      if (!l.mine) return { ok: false };
      // APPROVED ยกเลิกเองได้เฉพาะใบของเจ้าของร้านที่อนุมัติทันที (ไม่มีผู้ตัดสิน) — นอกนั้นบอกเหตุผลตั้งแต่ตอนเสนอ
      if (l.status !== "PENDING" && !(l.status === "APPROVED" && l.linked && !l.decidedById)) return notPossible(c, LM.decided);
      if (l.status === "PENDING" && !l.canCancel) throw hrForbidden(LM.notMine, NOT_FILER_EN);
      return { ok: true, label: `${typed(l.employee.name)} · ${formatThaiDateFull(l.from)}${l.to === l.from ? "" : ` ถึง ${formatThaiDateFull(l.to)}`}` };
    },
    basis: async (c) => {
      const l = await leaveLite(c.ctx, c.params.leaveId ?? "", (await hrOpViewer(c.actor)).userId);
      return l ? [l.status, l.type, l.from, l.to, String(l.days ?? ""), l.decidedById ?? "", l.from <= bkkDayKey(new Date())].join("|") : "gone";
    },
    card: async (_i, c) => {
      const l = await leaveLite(c.ctx, c.params.leaveId ?? "", (await hrOpViewer(c.actor)).userId);
      if (!l) return [];
      const [approved, started] = [l.status === "APPROVED", l.from <= bkkDayKey(new Date())];
      return [
        line([], "ประเภท", LEAVE_TH[String(l.type)] ?? "ใบลา"),
        line([], "สถานะ", approved ? "อนุมัติแล้ว → ยกเลิก" : "รออนุมัติ → ยกเลิก"),
        line([], "วันลา", `${l.days === null ? "" : `${Number(l.days)} วัน `}${approved ? "คืนเข้าโควตา" : "ที่กันไว้กลับเข้าโควตา"}`),
        ...(approved || started ? [line([], "ผลต่อค่าจ้าง", `วันเหล่านี้กลับเป็นวันทำงานปกติ${started ? " รวมวันที่เริ่มไปแล้ว — วันที่ไม่ได้ลงเวลาอาจกลายเป็นขาดงาน" : ""} มีผลกับงวดที่ยังไม่อนุมัติ`)] : []),
      ];
    },
    doneTh: "ยกเลิกใบลาแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditAs("HrLeave"),
  async handler({ actor, params }) {
    const id = params.leaveId ?? "";
    const uid = (await hrOpViewer(actor)).userId;
    // F2: ใบที่อนุมัติแล้ว/ลาที่เริ่มแล้ว = วันทำงานและค่าจ้างเปลี่ยน ⇒ คีย์ต้องให้คนกด · ใบที่ยกเลิกทางนี้ไม่ได้อยู่แล้ว (คนอื่นตัดสิน/ปฏิเสธ/ยกเลิก) ให้บริการตอบเหตุจริง
    if (actor.kind === "apikey") {
      const l = await leaveLite(ctxOf(actor), id, uid);
      if (l?.mine && ((l.status === "PENDING" && l.canCancel && l.from <= bkkDayKey(new Date())) || (l.status === "APPROVED" && l.linked && !l.decidedById)))
        throw hrConfirmFirst("hr_leaves_cancel", "ใบลานี้อนุมัติแล้วหรือเริ่มลาแล้ว การยกเลิกทำให้วันเหล่านั้นกลับเป็นวันทำงาน (ค่าจ้าง)", "This leave is approved or has already started, so cancelling it turns its days back into working days.");
    }
    const r = await cancelLeave(ctxOf(actor), id, { actorUserId: uid, hideForeign: true });
    // บริการตอบ "ยกเลิกได้เฉพาะใบที่คุณยื่นเอง" กับผู้ยื่นแทนเมื่อใบถูกตัดสินแล้วด้วย — ที่นี่บอกเหตุจริง (ไม่ได้เขียนอะไรทั้งสองกรณี)
    if (!r.ok && r.reason === LM.notMine && (await leaveLite(ctxOf(actor), id, uid))?.status !== "PENDING") throw writeRefusal(LM.decided, LEAVE_TABLE);
    if (!r.ok) throw writeRefusal(r.reason, LEAVE_TABLE);
    return serializeCancelled(id);
  },
});

export const REQUESTS_WRITE_OPS: HrApiOp[] = [correctionsCreate, correctionsCancel, otCreate, otCancel, leavesCancel];
