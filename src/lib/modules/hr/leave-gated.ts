// leave-gated.ts — ตัวห่อที่มีด่านของงานใบลา (ใบ HRAPI-SVC) — ด่าน/ลำดับ/ผลเดียวกับ requestLeaveAction · decideLeaveAction · bulkDecideLeaveAction (actions.ts)
//   ตัดสินใบที่ "รออนุมัติ" ใช้ decideLeaveAs (leave.ts) ที่มีอยู่แล้ว — ที่นี่เติมรหัสผล + ทางถอนอนุมัติ (จากสถานะ APPROVED) ที่ตัวนั้นไม่มี
//   ยกเลิกใบลาของตัวเอง = cancelLeave(ctx, id, { actorUserId, hideForeign: true }) ใน service.ts (ตรวจผู้ยื่นเองแล้ว — ไม่ต้องมีตัวห่อ)
import { z } from "zod";
import thMessages from "@/messages/th/common.json"; // ตารางรหัสผลของการยื่น = คีย์ของ hr.leave.requestMsg (ตารางเดียวกับ requestLeaveAction)
import { hrTarget } from "./action-gates";
import { actorRefusal, branchCodeOf, branchGate, canHr, codeFromPrefix, codeFromTable, deny, GATE_CODE, gateAuthOf, parseInput, refusedBy, type Gated, type GatedFail } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import { INBOX_TEXT } from "./inbox-shared";
import { activeLeavePolicies, decideLeaveAs, LEAVE_TEXT } from "./leave";
import { hrPageAccessOf, type HrViewer } from "./privacy";
import { leaveTargetOf } from "./scope";
import { decideLeave, employeeOfUser, HrLeaveDecisionError, HrLeaveRequestError, requestLeave, type Ctx } from "./service";

const ID = z.string().trim().min(1);
const REQUEST_MSG = thMessages.hr.leave.requestMsg as Record<string, string>;

// ── ยื่นใบลา ──
export const LEAVE_CATEGORIES = ["SICK", "PERSONAL", "VACATION", "OTHER"] as const;
export const requestLeaveInput = z.object({
  /** ไม่ส่ง = ของตัวเอง (บัญชีที่ผูกกับพนักงาน) · ส่ง = ยื่นแทน (ต้องมี hr.employee.create หรือ hr.leave.decide) */
  employeeId: ID.optional(),
  /** ไม่ส่ง + มี policyId = หมวดของประเภทนั้น · ไม่ส่งทั้งคู่ = PERSONAL */
  type: z.enum(LEAVE_CATEGORIES).optional(),
  policyId: z.string().trim().nullable().optional(),
  fromDate: ID,
  toDate: ID,
  halfDay: z.enum(["AM", "PM"]).nullable().optional(),
  hours: z.number().int().min(1).max(7).nullable().optional(),
  /** อาจเป็นข้อมูลสุขภาพ — รับเข้าได้ ห้ามส่งกลับให้คีย์ (R3) */
  reason: z.string().nullable().optional(),
}).strict();
/** คำปฏิเสธของ requestLeave → รหัส (คีย์ของ requestMsg เป็น UPPER_SNAKE) */
export function leaveRequestCode(reason: string): string {
  const { noPermission: _drop, ...table } = REQUEST_MSG;
  void _drop;
  return codeFromTable(table, reason) ?? "FAILED";
}
/**
 * ⚠️ ใบลาของพนักงานที่ผูกบัญชี "เจ้าของร้าน" ถูกอนุมัติทันที (H0.7 R4 — บริการทำเอง)
 * ต่างจาก action จุดเดียว (เข้มกว่า ไม่เขียนอะไร): ผู้ไม่มีสิทธิ์ยื่นแทนส่ง employeeId ของคนอื่น — หน้าจอทิ้งช่องนี้แล้วยื่นเป็น "ของตัวเอง" · ที่นี่ปฏิเสธ FORBIDDEN
 */
export async function requestLeaveAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof requestLeaveInput>): Promise<Gated<{ leaveId: string; employeeId: string; systemId: string }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!canHr(viewer, "hr.leave.request")) return deny(GATE_CODE.forbidden);
  const onBehalf = hrPageAccessOf(viewer).leaveOnBehalf;
  const p = parseInput(requestLeaveInput, input);
  if (refusedBy(p)) return p;
  const { fromDate, toDate, halfDay, hours, reason } = p.data;
  const posted = onBehalf ? (p.data.employeeId ?? "") : "";
  if (!(await hrTargetOwned(ctx, posted ? { employeeId: posted } : {}))) return deny(GATE_CODE.notFound, REQUEST_MSG.employeeNotFound);
  let employeeId = posted;
  let target: Ctx = ctx;
  if (posted) {
    // ยื่นแทน = แถวที่มีวันที่ ⇒ สาขาประจำ หรือยืมตัวที่ครอบวันเริ่มลา · นอกสาขา = ผลเดียวกับไม่มีคีย์ (action: noPermission — ไม่บอกว่าอยู่สาขาอื่น)
    const t = await branchGate(() => hrTarget(gateAuthOf(viewer), ctx, posted, /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? new Date(`${fromDate}T00:00:00Z`) : new Date()));
    if (refusedBy(t) || !canHr(viewer, "hr.leave.request", t.value.unitId)) return deny(GATE_CODE.forbidden);
  } else {
    const own = await employeeOfUser(ctx.tenantId, viewer.userId);
    if (p.data.employeeId && p.data.employeeId !== own?.employeeId) return deny(GATE_CODE.forbidden);
    if (!own) return deny("NO_EMPLOYEE", REQUEST_MSG.noEmployee);
    employeeId = own.employeeId;
    target = { tenantId: ctx.tenantId, systemId: own.systemId }; // ใบลาอยู่ในระบบ HR ของแถวพนักงานตัวเอง (เหมือน action)
  }
  const policyId = p.data.policyId || null;
  const type = p.data.type ?? (policyId ? (await activeLeavePolicies(target)).find((x) => x.id === policyId)?.category : undefined) ?? "PERSONAL";
  try {
    const r = await requestLeave(target, { employeeId, actorUserId: viewer.userId, type, fromDate, toDate, reason: reason?.trim() || null, policyId, halfDay: halfDay ?? null, hours: hours ?? null });
    return { ok: true, leaveId: r.id, employeeId, systemId: target.systemId };
  } catch (e) {
    if (e instanceof HrLeaveRequestError) return deny(leaveRequestCode(e.message), e.message);
    throw e;
  }
}

// ── ตัดสินใบลา ──
/** ต้นข้อความของ decideLeave (service.ts · ข้อความคงที่) → รหัส */
const DECISION_CODES = [
  [INBOX_TEXT.noRight, GATE_CODE.forbidden],
  ["ไม่พบใบลา", GATE_CODE.notFound],
  ["สถานะใบลาเปลี่ยนไปแล้ว", "STALE"],
  ["ใบลานี้เป็นของบัญชีผู้ตัดสินเอง", "SELF_DECISION"],
  ["ใบลานี้อยู่ในสายอนุมัติ", "IN_APPROVAL_CHAIN"],
  ["ใบลานี้อนุมัติผ่านสายอนุมัติแล้ว", "DECIDED_BY_CHAIN"],
  ["ใบลานี้ตัดสินผ่านสายอนุมัติแล้ว", "DECIDED_BY_CHAIN"],
  ["ใบลานี้เคยผ่านขั้นอนุมัติบางขั้น", "OWNER_REQUIRED"],
  ["เดือนนี้อนุมัติเงินเดือนแล้ว", "PAYROLL_APPROVED"],
  [LEAVE_TEXT.balanceDecide, "BALANCE"],
  [LEAVE_TEXT.outOfEmploymentDecide, "OUT_OF_EMPLOYMENT"],
  [LEAVE_TEXT.zeroDaysDecide, "ZERO_DAYS_CANCELLED"],
  ["ใบลานี้", "ALREADY_DECIDED"], // "ใบลานี้อนุมัติแล้ว/ไม่อนุมัติแล้ว/ยกเลิกแล้ว — เปลี่ยนผลไม่ได้"
] as const;
/** คำปฏิเสธของ decideLeave / decideLeaveAs → รหัส · ⚠️ ZERO_DAYS_CANCELLED = ใบถูก "ยกเลิก" ไปแล้วจริง (บริการเขียนแล้วจึงแจ้ง) */
export const leaveDecisionCode = (reason: string): string => branchCodeOf(reason) ?? codeFromPrefix(DECISION_CODES, reason);
const decisionFail = (reason: string): GatedFail => deny(leaveDecisionCode(reason), reason);

export const decideLeaveInput = z.object({
  leaveId: ID,
  status: z.enum(["APPROVED", "REJECTED"]),
  /** สถานะที่ผู้ตัดสินเห็น · APPROVED = ถอนอนุมัติ (ใช้คู่กับ status REJECTED) */
  from: z.enum(["PENDING", "APPROVED"]).default("PENDING"),
}).strict();
export async function decideLeaveGatedAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof decideLeaveInput>): Promise<Gated<{ leaveId: string; status: "APPROVED" | "REJECTED" }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!canHr(viewer, "hr.leave.decide")) return deny(GATE_CODE.forbidden);
  const p = parseInput(decideLeaveInput, input);
  if (refusedBy(p)) return p;
  const { leaveId, status, from } = p.data;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  if (from === "PENDING") {
    const r = await decideLeaveAs(ctx, viewer, leaveId, status);
    return r.ok ? { ok: true, leaveId, status: r.status } : decisionFail(r.reason);
  }
  const lt = await leaveTargetOf(ctx, leaveId);
  if (lt) {
    const t = await branchGate(() => hrTarget(gateAuthOf(viewer), ctx, lt.employeeId, lt.fromDate));
    if (refusedBy(t)) return t;
    if (!canHr(viewer, "hr.leave.decide", t.value.unitId)) return deny(GATE_CODE.forbidden);
  }
  try {
    await decideLeave(ctx, leaveId, status, viewer.userId, { from });
    return { ok: true, leaveId, status };
  } catch (e) {
    if (e instanceof HrLeaveDecisionError) return decisionFail(e.message);
    throw e;
  }
}

/** เพดานต่อครั้ง = จำนวนใบรออนุมัติที่หน้าจอแสดงได้ (pendingLeaves take 100) — action ไม่มีเพดานของตัวเอง */
export const BULK_LEAVE_MAX = 100;
export const bulkDecideLeaveInput = z.object({ leaveIds: z.array(ID).min(1).max(BULK_LEAVE_MAX), status: z.enum(["APPROVED", "REJECTED"]) }).strict();
/** หลายใบ — แต่ละใบแยกธุรกรรม (ไม่ atomic) · ok:true แม้บางใบไม่ผ่าน ⇒ อ่าน `failed` · ตัดสินเฉพาะใบที่ยังรอ */
export async function bulkDecideLeaveAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof bulkDecideLeaveInput>): Promise<Gated<{ done: number; failed: { leaveId: string; code: string; reason: string }[] }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!canHr(viewer, "hr.leave.decide")) return deny(GATE_CODE.forbidden);
  const p = parseInput(bulkDecideLeaveInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  let done = 0;
  const failed: { leaveId: string; code: string; reason: string }[] = [];
  for (const leaveId of p.data.leaveIds) {
    const r = await decideLeaveAs(ctx, viewer, leaveId, p.data.status);
    if (r.ok) done += 1;
    else failed.push({ leaveId, code: leaveDecisionCode(r.reason), reason: r.reason });
  }
  return { ok: true, done, failed };
}
