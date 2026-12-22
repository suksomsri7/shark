// ops/me-requests.ts — พนักงานยื่น/ถอน/ตอบคำขอของตัวเอง (HRAPI-11 · แถว M9–M17 M20 M24) — ตัวเขียนเดียวกับปุ่มของหน้า /app/me/hr (hr/self.ts)
//
// ทุกตัว: คนเท่านั้น · เจ้าตัวเสนอ เจ้าตัวกดยืนยัน (สะพานบังคับ) · id ต้องเป็นของตัวเอง (self-actor.ts) · basis = สถานะที่เห็นตอนเสนอ + พนักงานที่บัญชีผูกอยู่ (ถูกย้ายไปผูกคนอื่นระหว่างรอ = ข้อเสนอเก่าใช้ไม่ได้)
// 🔴 ส่วนใหญ่แค่ "ส่งคำขอ" ให้คนอื่นตัดสิน แต่บางทางมีผลทันที — การ์ดต้องบอกตรง ๆ:
//    ใบลาของเจ้าของร้าน = อนุมัติเอง · แก้เวลาของเจ้าของร้าน = ใช้ผลเลย · ตอบรับกะเมื่อฝ่ายใดเป็นเจ้าของร้าน = กะย้ายเลย ·
//    ยกเลิกใบลาที่อนุมัติแล้ว (เจ้าของร้าน) = คืนวันลา · รับทราบใบเตือน = หลักฐานถาวร · ยกเลิก LINE = หยุดแจ้งเตือน
//    ใครเป็นเจ้าของร้านอยู่ใน basis ด้วย: บทบาทเปลี่ยนระหว่างรอ = ข้อเสนอเก่าใช้ไม่ได้ (การ์ดเดิมบอกผลผิด)
// ไม่มี: ลงเวลา (M8) · รหัสผูก LINE (M23) · ไฟล์แนบใบลา (ระบบปิดอยู่)
import { createHash } from "node:crypto";
import { z } from "zod";
import { formatThaiDateFull } from "@/lib/ui/date";
import { ApiError } from "@/lib/api/respond";
import { hrNotFound, hrStateConflict, hrUnprocessable, hrValidation } from "../http-errors";
import { change, defineHrOp, HR_DAY, HR_SELF_ACTION, line, type HrApiOp, type HrTargetCtx } from "../op";
import { renderCard, typed } from "../card";
import { bkkOf, cannotNow, GONE, hmOf, isOwnerSelf, leavePlan, mineForWrite, oncePerCall, ownCorrection, ownLeave, ownOt, ownPunch, ownSwap, selfResult, selfSvc, swapTodayFacts, todayTh, type LeaveIn, type Mine, type SwapSide } from "../self-actor";
import { myReviewNotes } from "../../lifecycle";
import { myLineStatus, unlinkMyLine } from "../../line-link";
import { leaveCancelOpen } from "../../service";
import { idTarget } from "./me-pay";
import { ME_TEST } from "./me-read";

const ID = z.string().min(1).max(64);
const NONE = z.object({}).strict();
const HM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "เวลาไม่ถูกต้อง (HH:MM)" });
const ME = { person: true, channel: "tool" } as const;
const WHEN = "เมื่อยืนยัน";
const NOW = "มีผลทันที";
const dayTh = (ymd: string): string => formatThaiDateFull(ymd);
const daysTh = (from: string, to: string): string => (from === to ? dayTh(from) : `${dayTh(from)} ถึง ${dayTh(to)}`);
const atTh = (at: Date | string): string => { const t = bkkOf(at); return `${dayTh(t.day)} ${t.time} น.`; };
const partTh = (half: unknown, hours: unknown): string => [half === "AM" ? "ครึ่งวันเช้า" : half === "PM" ? "ครึ่งวันบ่าย" : "", typeof hours === "number" ? `${hours} ชั่วโมง` : ""].filter(Boolean).join(" + ") || "เต็มวัน";
const LEAVE_TH: Readonly<Record<string, string>> = { SICK: "ลาป่วย", PERSONAL: "ลากิจ", VACATION: "ลาพักร้อน", OTHER: "ลาอื่น ๆ" };
const STATUS_TH: Readonly<Record<string, string>> = { PENDING: "รออนุมัติ", APPROVED: "อนุมัติแล้ว", REJECTED: "ไม่อนุมัติ", CANCELLED: "ยกเลิกแล้ว", AWAITING_PEER: "รอเพื่อนตอบรับ" };
const statusTh = (s: string): string => STATUS_TH[s] ?? s;
const closed = (what: string, status: string): ApiError => hrStateConflict(`${what}นี้${statusTh(status)} — ทำรายการนี้ไม่ได้แล้ว`);
/** คำปฏิเสธของเรา (ตอนเสนอ = บอกเหตุผล · ตอนกด = ข้อมูลเปลี่ยน) */
async function orCannot<T>(c: Pick<HrTargetCtx, "actor">, fn: () => Promise<T>, ok: (x: T) => { ok: true; label: string }) {
  try {
    return ok(await fn());
  } catch (e) {
    if (e instanceof ApiError && e.status !== 403) return cannotNow(c.actor, e);
    throw e;
  }
}

// ═════════════ ลา ═════════════
/** ผลคำนวณของใบลานี้ — ครั้งเดียวต่อการเรียก (target · basis · card เห็นภาพเดียวกัน) */
const planOf = (c: Pick<HrTargetCtx, "actor">, m: Mine, i: LeaveIn) => oncePerCall(c.actor, ["leave", i], () => leavePlan(m, i));
/** เจ้าของร้านยื่นลาที่เริ่มวันนี้หรือย้อนหลัง: อนุมัติทันทีและถอนเองไม่ได้แล้ว (service.ts cancelLeave — CANCEL_STARTED) */
const lateOwnLeave = (owner: boolean, i: LeaveIn): boolean => owner && i.fromDate <= todayTh();
const leaveCreate = defineHrOp({
  id: "me.leaves.create", method: "POST", path: "/me/leaves", kind: "write", action: HR_SELF_ACTION,
  summary: "File the employee's own leave request. It goes to the shop's approver; leave of the shop owner is approved at once, with nobody checking it, and the card says so. The reason is the person's own words and is only shown on their own card and to the approver. No attachments.",
  label: "ยื่นใบลาของฉัน",
  tool: { name: "hr_me_leaves_create", skill: "hr_self", hint: "Get policyId from hr_me_leave_balances_list and check hr_me_leaves_preview first. Never invent a reason: ask, or leave it out." },
  hr: {
    ...ME, tier: 3, private: true, risk: { level: "NORMAL", reason: "เป็นคำขอที่คนอื่นตัดสิน และถอนเองได้ระหว่างรอ · ของเจ้าของร้าน (อนุมัติทันที) ยกเป็นสองชั้นด้วย escalate" },
    escalate: async ({ actor }) => isOwnerSelf(await mineForWrite(actor)),
    target: async (c) => { const m = await mineForWrite(c.actor); return orCannot(c, () => planOf(c, m, c.input as LeaveIn), (p) => ({ ok: true, label: typed(p.name) ?? "" })); },
    basis: async ({ actor, input }) => {
      const m = await mineForWrite(actor);
      const p = await planOf({ actor }, m, input as LeaveIn).catch((e: unknown) => { if (e instanceof ApiError) return null; throw e; });
      const owner = await isOwnerSelf(m);
      return JSON.stringify([m.employeeId, owner, p, lateOwnLeave(owner, input as LeaveIn)]);
    },
    card: async (raw, { actor }) => {
      const i = raw as LeaveIn & { reason?: string };
      const m = await mineForWrite(actor);
      const [p, owner] = [await planOf({ actor }, m, i), await isOwnerSelf(m)];
      return [
        line("policyId", "ประเภทการลา", p.name === LEAVE_TH[p.category] ? typed(p.name) : `${typed(p.name) ?? ""} (${LEAVE_TH[p.category] ?? p.category})`),
        line(["fromDate", "toDate"], "วันที่ลา", daysTh(i.fromDate, i.toDate)),
        line(["halfDay", "hours"], "ช่วงเวลา", partTh(i.halfDay, i.hours)),
        line([], "นับเป็นวันลา", `${p.days} วัน${p.after === null ? (p.unlimited ? " · ประเภทนี้ไม่จำกัดวัน" : "") : ` · คงเหลือหลังลา ${p.after} วัน`}${p.after?.startsWith("-") ? " (เกินวันที่เหลือ — ส่วนที่เกินอาจไม่ได้ค่าจ้าง หรือยื่นไม่ผ่าน)" : ""}`),
        line([], "กะของคุณที่ทับ", p.shifts.length ? `${p.shifts.length} กะ (${p.shifts.slice(0, 5).map((x) => `${dayTh(x.date)} ${typed(x.shiftName) ?? ""}`).join(", ")}${p.shifts.length > 5 ? " …" : ""})` : "ไม่มี"),
        line("reason", "เหตุผลของคุณ", typed(i.reason)),
        owner
          ? line([], NOW, "คุณเป็นเจ้าของร้าน ใบลานี้อนุมัติทันทีเมื่อกดยืนยัน ไม่มีใครตรวจอีก — หักวันลาและนับเป็นวันลาเลย")
          : line([], WHEN, "ส่งคำขอให้ผู้อนุมัติ ยังไม่ถือว่าได้ลาจนกว่าจะอนุมัติ"),
        ...(lateOwnLeave(owner, i) ? [line([], "ถอนเองไม่ได้", i.fromDate === todayTh() ? "ใบนี้เริ่มลาวันนี้ — ยืนยันแล้วยกเลิกเองไม่ได้อีก" : "ใบนี้เริ่มลาไปแล้ว (ย้อนหลัง) — ยืนยันแล้วยกเลิกเองไม่ได้อีก")] : []),
      ];
    },
    doneTh: (d) => ((d as { status?: unknown } | null)?.status === "APPROVED" ? "ยื่นใบลาแล้ว — อนุมัติทันที (เจ้าของร้าน)" : "ยื่นใบลาแล้ว — รออนุมัติ"),
  },
  test: ME_TEST,
  input: z.object({
    policyId: ID.describe("Leave type id from hr_me_leave_balances_list."),
    fromDate: HR_DAY.describe("First day, YYYY-MM-DD."), toDate: HR_DAY.describe("Last day, YYYY-MM-DD."),
    halfDay: z.enum(["AM", "PM"]).optional().describe("Half day (one day only, when the type allows it)."),
    hours: z.number().int().min(1).max(7).optional().describe("Hours, 1 to 7 (one day only, when the type allows it)."),
    reason: z.string().max(500).optional().describe("The person's own reason, in their words. Optional."),
  }).strict(),
  auditTarget: ({ data }) => idTarget("HrLeave", data),
  async handler({ actor, input }) {
    const m = await mineForWrite(actor);
    const r = await selfResult(await (await selfSvc()).selfRequestLeave(m.sa, input));
    return r.ok ? { id: r.id, status: (await ownLeave(m, r.id))?.status ?? "PENDING" } : r;
  },
});

const leaveCancel = defineHrOp({
  id: "me.leaves.cancel", method: "POST", path: "/me/leaves/{leaveId}/cancel", kind: "write", action: HR_SELF_ACTION,
  summary: "Withdraw the employee's own leave request while it is waiting. The shop owner can also cancel own leave that was approved at once, until the first day: the days go back to the balance and the days become working days again.",
  label: "ยกเลิกใบลาของฉัน",
  tool: { name: "hr_me_leaves_cancel", skill: "hr_self" },
  hr: {
    ...ME, tier: 3, private: true, risk: { level: "NORMAL", reason: "ยื่นใบลาใหม่ได้ทันที · ทางที่คืนวันลาทำได้เฉพาะก่อนถึงวันลา และการ์ดบอกจำนวนวันที่คืน" },
    params: { leaveId: { description: "id of a leave from hr_me_requests_list." } },
    target: async ({ actor, params }) => {
      const m = await mineForWrite(actor);
      const l = await ownLeave(m, params.leaveId);
      if (!l) return GONE;
      if (!leaveCancelOpen({ status: l.status, decidedById: l.decidedById, fromDate: l.from }, { isOwner: m.role === "OWNER", today: todayTh() })) return cannotNow(actor, closed("ใบลา", l.status));
      return { ok: true, label: `${typed(l.policyName) ?? LEAVE_TH[l.type] ?? l.type} ${daysTh(l.from, l.to)}` };
    },
    basis: async ({ actor, params }) => JSON.stringify((await ownLeave(await mineForWrite(actor), params.leaveId)) ?? "gone"),
    card: async (_i, { actor, params }) => {
      const l = await ownLeave(await mineForWrite(actor), params.leaveId);
      return [
        line([], "สถานะตอนนี้", statusTh(l?.status ?? "")),
        line([], "ช่วงเวลา", partTh(l?.halfDay, l?.hours)),
        l?.status === "APPROVED"
          ? line([], NOW, `ใบลาที่อนุมัติแล้วถูกยกเลิก · คืนวันลา ${l.days ?? 0} วัน · วันเหล่านั้นกลับเป็นวันทำงานตามกะ ไม่มาทำงานจะนับเป็นขาดงาน`)
          : line([], NOW, "คำขอถูกถอน ผู้อนุมัติจะไม่เห็นอีก · วันนั้นยังเป็นวันทำงานตามกะ"),
      ];
    },
    doneTh: "ยกเลิกใบลาแล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrLeave", targetId: params.leaveId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await selfSvc()).selfCancelLeave((await mineForWrite(actor)).sa, params.leaveId), "BAD_STATUS"),
});

// ═════════════ โอที ═════════════
const otCreate = defineHrOp({
  id: "me.ot.create", method: "POST", path: "/me/ot", kind: "write", action: HR_SELF_ACTION,
  summary: "Ask for the employee's own overtime on a day, from start to end (Asia/Bangkok; an end at or before the start means the next day). An approver decides; it is never approved here, also not for the shop owner.",
  label: "ขอ OT ของฉัน",
  tool: { name: "hr_me_ot_create", skill: "hr_self" },
  hr: {
    ...ME, tier: 1, private: true,
    // กติกาของการยื่น (ช่วงเวลา · ค่าจ้าง · วันลา · ซ้อนใบเดิม) ตรวจตั้งแต่ตอนเสนอ — ไม่เสนอการ์ดที่จะล้มแน่ · ตอนกด บริการตรวจเองอีกครั้ง
    target: async ({ actor, input }) => {
      const m = await mineForWrite(actor);
      const r = actor.kind === "assistant" ? await selfResult(await (await selfSvc()).selfRequestOt(m.sa, input, { check: true })) : { ok: true as const };
      return r.ok ? { ok: true, label: "ของฉัน" } : cannotNow(actor, hrUnprocessable(r.reason));
    },
    basis: async ({ actor }) => (await mineForWrite(actor)).employeeId,
    card: (i) => [
      line("date", "วันที่", dayTh(String(i.date))),
      line(["start", "end"], "เวลา", `${i.start} ถึง ${i.end} น.${String(i.end) <= String(i.start) ? " (เลิกวันถัดไป)" : ""}`),
      line("reason", "เหตุผลของคุณ", typed(i.reason)),
      line([], WHEN, "ส่งคำขอให้ผู้อนุมัติ ยังไม่นับเป็น OT จนกว่าจะอนุมัติ"),
    ],
    doneTh: (d) => ((d as { warnWeek?: unknown } | null)?.warnWeek === true ? "ส่งคำขอ OT แล้ว — รออนุมัติ · OT ของสัปดาห์นี้เกิน 36 ชั่วโมงแล้ว" : "ส่งคำขอ OT แล้ว — รออนุมัติ"),
  },
  test: ME_TEST,
  input: z.object({ date: HR_DAY, start: HM.describe("Start, HH:MM."), end: HM.describe("End, HH:MM."), reason: z.string().max(200).optional().describe("The person's own reason, in their words. Optional.") }).strict(),
  auditTarget: ({ data }) => idTarget("HrOtRequest", data),
  async handler({ actor, input }) {
    const r = await selfResult(await (await selfSvc()).selfRequestOt((await mineForWrite(actor)).sa, input));
    return r.ok ? { id: r.id, status: "PENDING", timing: r.timing, warnWeek: r.warnWeek } : r;
  },
});
const otCancel = defineHrOp({
  id: "me.ot.cancel", method: "POST", path: "/me/ot/{otId}/cancel", kind: "write", action: HR_SELF_ACTION,
  summary: "Withdraw the employee's own overtime request that is still waiting for a decision.",
  label: "ยกเลิกคำขอ OT ของฉัน",
  tool: { name: "hr_me_ot_cancel", skill: "hr_self" },
  hr: {
    ...ME, tier: 1, private: true,
    params: { otId: { description: "id of an ot row from hr_me_requests_list." } },
    target: async ({ actor, params }) => {
      const o = await ownOt(await mineForWrite(actor), params.otId);
      if (!o) return GONE;
      return o.status === "PENDING" ? { ok: true, label: `${dayTh(o.day)} ${bkkOf(o.startAt).time}–${bkkOf(o.endAt).time}` } : cannotNow(actor, closed("คำขอ OT", o.status));
    },
    basis: async ({ actor, params }) => JSON.stringify((await ownOt(await mineForWrite(actor), params.otId)) ?? "gone"),
    card: () => [line([], NOW, "คำขอถูกถอน ผู้อนุมัติจะไม่เห็นอีก · ถ้ายังต้องการต้องยื่นใหม่")],
    doneTh: "ยกเลิกคำขอ OT แล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrOtRequest", targetId: params.otId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await selfSvc()).selfCancelOt((await mineForWrite(actor)).sa, params.otId), "BAD_STATUS"),
});

// ═════════════ สลับกะ ═════════════
const sideTh = (s: SwapSide | null): string => (s ? `${dayTh(s.day)} ${typed(s.shiftName) ?? ""} ${hmOf(s.startMin)}–${hmOf(s.endMin)}${s.crossesMidnight ? " (เลิกวันถัดไป)" : ""}` : "ไม่มีกะนี้แล้ว");
type SwapIn = { fromEntryId: string; targetEmployeeId: string; toEntryId?: string };
/** กะของตัวเอง + เพื่อนที่บริการยอมรับ (ไม่ใช่กะของตัวเอง / เพื่อนที่เลือกไม่ได้ = 404 เดียวกัน) */
async function swapPlan(m: Mine, i: SwapIn) {
  const s = await selfSvc();
  const [ahead, t] = await Promise.all([s.myShiftsAhead(m.sa), s.mySwapTargets(m.sa, { fromEntryId: i.fromEntryId })]);
  if (!t.ok) throw hrNotFound();
  const from = ahead.ok ? ahead.items.find((x) => x.entryId === i.fromEntryId) : undefined;
  const peer = t.items.find((x) => x.employeeId === i.targetEmployeeId);
  if (!peer || (i.toEntryId && i.toEntryId !== peer.entryId)) throw hrNotFound();
  if (!from) throw hrUnprocessable("ขอเปลี่ยนกะผ่านผู้ช่วยได้เฉพาะกะใน 28 วันข้างหน้า");
  return { from, peer };
}
const swapOf = (c: Pick<HrTargetCtx, "actor">, m: Mine, i: SwapIn) => oncePerCall(c.actor, ["swap", i.fromEntryId, i.targetEmployeeId, i.toEntryId ?? null], () => swapPlan(m, i));
const swapCreate = defineHrOp({
  id: "me.swaps.create", method: "POST", path: "/me/swaps", kind: "write", action: HR_SELF_ACTION,
  summary: "Ask a colleague to take one of the employee's own future shifts, or to exchange it for their shift of that day (toEntryId). The colleague answers first, then the roster manager approves; the shift does not move yet.",
  label: "ขอเปลี่ยนกะของฉัน",
  tool: { name: "hr_me_swaps_create", skill: "hr_self", hint: "fromEntryId from hr_me_shifts_list; targetEmployeeId and toEntryId from hr_me_swaps_targets." },
  hr: {
    ...ME, tier: 1, private: true,
    target: async (c) => { const m = await mineForWrite(c.actor); return orCannot(c, () => swapOf(c, m, c.input as SwapIn), (p) => ({ ok: true, label: `กะ ${dayTh(p.from.date)}` })); },
    basis: async ({ actor, input }) => {
      const m = await mineForWrite(actor);
      const p = await swapOf({ actor }, m, input as SwapIn).catch((e: unknown) => { if (e instanceof ApiError) return null; throw e; });
      return JSON.stringify(p ? [p.from, p.peer.name, input.toEntryId ? p.peer.shiftName : null] : "gone");
    },
    card: async (raw, { actor }) => {
      const i = raw as SwapIn & { reason?: string };
      const p = await swapOf({ actor }, await mineForWrite(actor), i);
      return [
        line("fromEntryId", "กะของคุณที่จะยกให้", `${dayTh(p.from.date)} ${typed(p.from.shiftName) ?? ""} ${hmOf(p.from.startMin)}–${hmOf(p.from.endMin)}`),
        line("targetEmployeeId", "ถึง", [typed(p.peer.name), typed(p.peer.position)].filter(Boolean).join(" · ")),
        line("toEntryId", "แลกกับ", i.toEntryId ? `กะ ${typed(p.peer.shiftName) ?? ""} ของเพื่อนในวันเดียวกัน` : "ไม่แลก — ยกกะให้เพื่อน"),
        line("reason", "เหตุผลของคุณ", typed(i.reason)),
        line([], WHEN, "ส่งถึงเพื่อนให้ตอบก่อน แล้วผู้จัดตารางอนุมัติ — ระหว่างนี้กะยังเป็นของคุณ · ถ้าฝ่ายใดเป็นเจ้าของร้าน กะย้ายทันทีที่เพื่อนตอบรับ"),
      ];
    },
    doneTh: "ส่งคำขอเปลี่ยนกะแล้ว — รอเพื่อนตอบ",
  },
  test: ME_TEST,
  input: z.object({ fromEntryId: ID, targetEmployeeId: ID, toEntryId: ID.optional().describe("Only for an exchange: entryId of the colleague's shift."), reason: z.string().max(200).optional().describe("The person's own reason, in their words. Optional.") }).strict(),
  auditTarget: ({ data }) => idTarget("HrShiftSwapRequest", data),
  async handler({ actor, input }) {
    const r = await selfResult(await (await selfSvc()).selfRequestSwap((await mineForWrite(actor)).sa, input));
    return r.ok ? { id: r.id, status: "AWAITING_PEER" } : r;
  },
});
const swapRespond = defineHrOp({
  id: "me.swaps.respond", method: "POST", path: "/me/swaps/{swapId}/respond", kind: "write", action: HR_SELF_ACTION,
  summary: "Answer a shift swap a colleague asked this employee to take. Accepting sends it to the roster manager, or moves the shifts at once when either side is the shop owner (the card says which). Refusing closes the request. An answer cannot be changed.",
  label: "ตอบคำขอเปลี่ยนกะ",
  tool: { name: "hr_me_swaps_respond", skill: "hr_self", risk: "DESTRUCTIVE", hint: "Only requests with canRespond true in hr_me_requests_list. Ask the person whether to accept." },
  hr: {
    ...ME, tier: 3, private: true,
    params: { swapId: { description: "id of a swap from hr_me_requests_list." } },
    target: async ({ actor, params }) => {
      const s = await ownSwap(await mineForWrite(actor), params.swapId, "TARGET");
      if (!s) return GONE;
      return s.status === "AWAITING_PEER" ? { ok: true, label: `จาก ${typed(s.peerName) ?? "เพื่อนร่วมงาน"}` } : cannotNow(actor, closed("คำขอเปลี่ยนกะ", s.status));
    },
    basis: async ({ actor, params, input }) => { const m = await mineForWrite(actor); const s = await ownSwap(m, params.swapId, "TARGET"); return s ? JSON.stringify([s, input.accept === true ? await swapTodayFacts(m, s) : null]) : "gone"; },
    card: async (i, { actor, params }) => {
      const m = await mineForWrite(actor);
      const s = await ownSwap(m, params.swapId, "TARGET");
      const yes = i.accept === true;
      const now = yes && s ? await swapTodayFacts(m, s) : null;
      return [
        line("accept", "คำตอบของคุณ", yes ? "รับกะ" : "ไม่รับกะ"),
        line([], "กะที่คุณจะได้", sideTh(s?.from ?? null)),
        ...(now?.started ? [line([], "ระวัง", now.over ? "กะที่คุณจะได้เป็นของวันนี้และเลิกไปแล้ว รับแล้วอาจนับเป็นขาดงาน" : "กะที่คุณจะได้เป็นของวันนี้และเริ่มไปแล้ว รับแล้วอาจนับเป็นมาสายหรือขาดงาน")] : []),
        line([], "กะของคุณที่จะเสียไป", s?.trade ? sideTh(s.to) : "ไม่มี (เพื่อนยกกะให้)"),
        ...(now?.clockedIn ? [line([], "ระวัง", "คุณลงเวลาเข้ากะวันนี้ที่จะเสียไปไว้แล้ว")] : []),
        !yes
          ? line([], NOW, "คำขอนี้ปิดทันที กะไม่ย้าย · เปลี่ยนคำตอบไม่ได้")
          : s?.ownerParty
            ? line([], NOW, "กะย้ายเป็นของคุณทันทีเมื่อกดยืนยัน ไม่มีผู้จัดการตรวจอีก (มีเจ้าของร้านอยู่ในคำขอนี้) · คุณต้องมาทำงานกะนี้ ไม่มาจะนับเป็นขาดงาน")
            : line([], WHEN, "ส่งให้ผู้จัดตารางอนุมัติ กะย้ายเมื่ออนุมัติ · ตอบรับแล้วถอนเองไม่ได้"),
      ];
    },
    doneTh: (d) => ({ APPROVED: "ตอบรับแล้ว — กะย้ายเป็นของคุณแล้ว", PENDING: "ตอบรับแล้ว — รอผู้จัดตารางอนุมัติ", REJECTED: "ตอบไม่รับแล้ว — คำขอปิด" })[String((d as { status?: unknown } | null)?.status)] ?? "ตอบคำขอเปลี่ยนกะแล้ว",
  },
  test: ME_TEST,
  input: z.object({ accept: z.boolean().describe("true = take the shift, false = refuse.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrShiftSwapRequest", targetId: params.swapId ?? "" }),
  async handler({ actor, params, input }) {
    const r = await selfResult(await (await selfSvc()).selfRespondSwap((await mineForWrite(actor)).sa, params.swapId, input.accept), "BAD_STATUS");
    return r.ok ? { id: params.swapId, status: r.status } : r;
  },
});
const swapCancel = defineHrOp({
  id: "me.swaps.cancel", method: "POST", path: "/me/swaps/{swapId}/cancel", kind: "write", action: HR_SELF_ACTION,
  summary: "Withdraw a shift swap the employee asked for, while the colleague or the manager has not finished it.",
  label: "ยกเลิกคำขอเปลี่ยนกะของฉัน",
  tool: { name: "hr_me_swaps_cancel", skill: "hr_self" },
  hr: {
    ...ME, tier: 1, private: true,
    params: { swapId: { description: "id of a swap from hr_me_requests_list (role REQUESTER)." } },
    target: async ({ actor, params }) => {
      const s = await ownSwap(await mineForWrite(actor), params.swapId, "REQUESTER");
      if (!s) return GONE;
      return s.status === "AWAITING_PEER" || s.status === "PENDING" ? { ok: true, label: `ที่ขอ ${typed(s.peerName) ?? "เพื่อนร่วมงาน"}` } : cannotNow(actor, closed("คำขอเปลี่ยนกะ", s.status));
    },
    basis: async ({ actor, params }) => JSON.stringify((await ownSwap(await mineForWrite(actor), params.swapId, "REQUESTER")) ?? "gone"),
    card: async (_i, { actor, params }) => {
      const s = await ownSwap(await mineForWrite(actor), params.swapId, "REQUESTER");
      return [line([], "กะ", sideTh(s?.from ?? null)), line([], "สถานะตอนนี้", statusTh(s?.status ?? "")), line([], NOW, "คำขอถูกถอน กะยังเป็นของคุณ ต้องมาทำงานตามเดิม")];
    },
    doneTh: "ยกเลิกคำขอเปลี่ยนกะแล้ว — กะยังเป็นของคุณ",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrShiftSwapRequest", targetId: params.swapId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await selfSvc()).selfCancelSwap((await mineForWrite(actor)).sa, params.swapId), "BAD_STATUS"),
});

// ═════════════ แก้เวลา ═════════════
const PUNCH_TH: Readonly<Record<string, string>> = { IN: "เข้างาน", OUT: "ออกงาน", BREAK_START: "เริ่มพัก", BREAK_END: "กลับจากพัก" };
const ACTION_TH: Readonly<Record<string, string>> = { ADD: "เพิ่มเวลาที่ลืมลง", CHANGE: "แก้เวลาที่ลงไว้", VOID: "ยกเลิกเวลาที่ลงผิด" };
type CorrIn = { action: "ADD" | "CHANGE" | "VOID"; attendanceId?: string; kind?: string; date?: string; time?: string; reason: string };
/** ช่องที่แต่ละแบบต้องมี/ต้องไม่มี (ฟอร์มของหน้าจอซ่อนช่องที่ไม่ใช้ — ที่นี่ปฏิเสธ ไม่ทิ้งเงียบ) */
function corrShape(i: CorrIn): void {
  const bad = (path: string, th: string, en: string): never => { throw hrValidation(th, en, path); };
  if (i.action === "ADD") {
    if (i.attendanceId) bad("attendanceId", "เพิ่มเวลาใหม่ไม่ต้องระบุรายการเดิม", "attendanceId is not used with ADD.");
    if (!i.kind) bad("kind", "ต้องบอกชนิดของเวลา (เข้างาน ออกงาน เริ่มพัก กลับจากพัก)", "kind is required with ADD.");
  } else {
    if (!i.attendanceId) bad("attendanceId", "ต้องเลือกเวลาที่ลงไว้", "attendanceId is required with CHANGE and VOID.");
    if (i.kind) bad("kind", "เปลี่ยนชนิดของเวลาที่ลงไว้ไม่ได้", "kind is only used with ADD.");
  }
  if (i.action === "VOID" ? i.date || i.time : !i.date || !i.time) bad("time", i.action === "VOID" ? "ยกเลิกเวลาไม่ต้องระบุวันและเวลาใหม่" : "ต้องระบุวันและเวลา", i.action === "VOID" ? "date and time are not used with VOID." : "date and time are required.");
}
/** รูปเดียวกับฟอร์มของหน้าจอ (self-ui.tsx) */
const corrInput = (i: CorrIn) => ({ action: i.action, attendanceId: i.attendanceId, kind: i.kind, at: i.date && i.time ? `${i.date}T${i.time}:00+07:00` : undefined, reason: i.reason });
const corrCreate = defineHrOp({
  id: "me.corrections.create", method: "POST", path: "/me/corrections", kind: "write", action: HR_SELF_ACTION,
  summary: "Ask to correct the employee's own clock record: ADD a missing event (kind, date, time), CHANGE the time of an event (attendanceId, date, time) or VOID one (attendanceId). Times are Asia/Bangkok, at most 35 days back. An approver decides; for the shop owner the change is applied at once and marked as self-made, and the card says so.",
  label: "ขอแก้เวลาของฉัน",
  tool: { name: "hr_me_corrections_create", skill: "hr_self", hint: "attendanceId comes from hr_me_punches_list. The reason is required: ask the person, never invent it." },
  hr: {
    ...ME, tier: 3, private: true, risk: { level: "NORMAL", reason: "เป็นคำขอที่คนอื่นตัดสิน เวลาเดิมยังใช้อยู่ · ของเจ้าของร้าน (มีผลทันที) ยกเป็นสองชั้นด้วย escalate" },
    escalate: async ({ actor }) => isOwnerSelf(await mineForWrite(actor)),
    target: async ({ actor, input }) => {
      const i = input as CorrIn;
      corrShape(i);
      const m = await mineForWrite(actor);
      if (i.attendanceId && !(await ownPunch(m, i.attendanceId))) return GONE;
      if (actor.kind === "assistant") {
        // ลองทำทั้งธุรกรรมแล้วย้อน (ลำดับเข้าออก · งวดที่ปิด · เกิน 35 วัน · คำขอซ้ำ) — ไม่เสนอการ์ดที่จะล้มแน่
        const r = await selfResult(await (await selfSvc()).selfRequestCorrection(m.sa, corrInput(i), { check: true }));
        if (!r.ok) return cannotNow(actor, hrUnprocessable(r.reason));
      }
      return { ok: true, label: ACTION_TH[i.action] ?? i.action };
    },
    basis: async ({ actor, input }) => { const m = await mineForWrite(actor); const p = (input as CorrIn).attendanceId ? await ownPunch(m, (input as CorrIn).attendanceId) : "new"; return JSON.stringify([m.employeeId, m.role === "OWNER", p]); },
    card: async (raw, { actor }) => {
      const i = raw as CorrIn;
      const m = await mineForWrite(actor);
      const p = i.attendanceId ? await ownPunch(m, i.attendanceId) : null;
      const next = i.date && i.time ? `${dayTh(i.date)} ${i.time} น.` : null;
      return [
        line("action", "ต้องการ", ACTION_TH[i.action]),
        line("kind", "ชนิด", PUNCH_TH[p?.kind ?? i.kind ?? ""] ?? i.kind),
        i.action === "ADD" ? line(["date", "time", "attendanceId"], "เวลาที่จะเพิ่ม", next) : i.action === "CHANGE" ? change(["attendanceId", "date", "time"], "เวลา", p ? atTh(p.at) : null, next) : line(["attendanceId", "date", "time"], "เวลาที่จะยกเลิก", p ? atTh(p.at) : null),
        line("reason", "เหตุผลของคุณ", typed(i.reason)),
        m.role === "OWNER"
          ? line([], NOW, "คุณเป็นเจ้าของร้าน บันทึกเวลาเปลี่ยนทันทีเมื่อกดยืนยัน ไม่มีใครตรวจอีก · ชั่วโมงทำงานและค่าจ้างของงวดที่ยังไม่อนุมัติคิดใหม่ตามนี้ · ติดป้ายว่าแก้โดยเจ้าของเอง")
          : line([], WHEN, "ส่งคำขอให้ผู้อนุมัติ เวลาเดิมยังใช้อยู่จนกว่าจะอนุมัติ"),
      ];
    },
    doneTh: (d) => ((d as { status?: unknown } | null)?.status === "APPROVED" ? "แก้เวลาแล้ว — มีผลทันที (เจ้าของร้าน)" : "ส่งคำขอแก้เวลาแล้ว — รออนุมัติ"),
  },
  test: ME_TEST,
  input: z.object({
    action: z.enum(["ADD", "CHANGE", "VOID"]),
    attendanceId: ID.optional().describe("The clock event to change or void."),
    kind: z.enum(["IN", "OUT", "BREAK_START", "BREAK_END"]).optional().describe("Only with ADD."),
    date: HR_DAY.optional().describe("Correct day, YYYY-MM-DD."), time: HM.optional().describe("Correct time, HH:MM (Asia/Bangkok)."),
    reason: z.string().trim().min(3).max(200).describe("The person's own reason, in their words (3 to 200 characters)."),
  }).strict(),
  auditTarget: ({ data }) => idTarget("HrTimeCorrection", data),
  async handler({ actor, input }) {
    corrShape(input);
    const m = await mineForWrite(actor);
    const r = await selfResult(await (await selfSvc()).selfRequestCorrection(m.sa, corrInput(input)));
    return r.ok ? { id: r.id, status: r.status } : r;
  },
});
const corrCancel = defineHrOp({
  id: "me.corrections.cancel", method: "POST", path: "/me/corrections/{correctionId}/cancel", kind: "write", action: HR_SELF_ACTION,
  summary: "Withdraw the employee's own time correction request that is still waiting for a decision.",
  label: "ยกเลิกคำขอแก้เวลาของฉัน",
  tool: { name: "hr_me_corrections_cancel", skill: "hr_self" },
  hr: {
    ...ME, tier: 1, private: true,
    params: { correctionId: { description: "id of a correction from hr_me_requests_list." } },
    target: async ({ actor, params }) => {
      const x = await ownCorrection(await mineForWrite(actor), params.correctionId);
      if (!x) return GONE;
      return x.status === "PENDING" ? { ok: true, label: `${ACTION_TH[x.action] ?? x.action}${x.day ? ` ${dayTh(x.day)}` : ""}` } : cannotNow(actor, closed("คำขอแก้เวลา", x.status));
    },
    basis: async ({ actor, params }) => JSON.stringify((await ownCorrection(await mineForWrite(actor), params.correctionId)) ?? "gone"),
    card: async (_i, { actor, params }) => {
      const x = await ownCorrection(await mineForWrite(actor), params.correctionId);
      return [line([], "เวลาที่ขอไว้", x?.proposedAt ? `${PUNCH_TH[x.kind] ?? x.kind} ${atTh(x.proposedAt)}` : null), line([], NOW, "คำขอถูกถอน เวลาเดิมยังใช้อยู่")];
    },
    doneTh: "ยกเลิกคำขอแก้เวลาแล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrTimeCorrection", targetId: params.correctionId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await selfSvc()).selfCancelCorrection((await mineForWrite(actor)).sa, params.correctionId), "BAD_STATUS"),
});

// ═════════════ รับทราบบันทึก / ใบเตือน ═════════════
const NOTE_TH: Readonly<Record<string, string>> = { NOTE: "บันทึก", VERBAL_WARNING: "ตักเตือนด้วยวาจา", WRITTEN_WARNING: "ตักเตือนเป็นหนังสือ", REVIEW: "ประเมินผล" };
/** รับทราบ = หลักฐานถาวรว่าได้อ่าน ⇒ การ์ดต้องมีเนื้อครบทุกตัวอักษร ใส่ไม่ครบ = ไม่เสนอเลย (HRAPI-10-FIX · F2) */
const NOTE_LONG_TH = "บันทึกนี้ยาวเกินกว่าจะแสดงครบบนการ์ดยืนยัน จึงรับทราบผ่านผู้ช่วยไม่ได้ — เปิดหน้า ของฉัน อ่านให้ครบ แล้วกดรับทราบที่นั่น";
type MyNote = NonNullable<Awaited<ReturnType<typeof noteOf>>>;
const noteLabel = (n: MyNote): string => `${NOTE_TH[String(n.kind)] ?? String(n.kind)} · ${typed(n.title) ?? ""}`;
const noteLines = (n: MyNote | null) => [
  line([], "วันที่ออกบันทึก", n ? dayTh(bkkOf(n.createdAt).day) : null),
  ...(n?.periodLabel ? [line([], "รอบ", typed(n.periodLabel))] : []),
  ...(n?.score != null ? [line([], "คะแนน", typed(n.score))] : []),
  line([], "เนื้อหา", typed(n?.body)),
  line([], NOW, "บันทึกวันเวลาที่คุณรับทราบไว้ถาวร ใช้เป็นหลักฐานว่าคุณได้รับแจ้งแล้ว ยกเลิกไม่ได้"),
];
/** การ์ดเต็มใบอยู่ในเพดานไหม (เผื่อชื่อระบบที่หัวการ์ด · ถ้าเผื่อไม่พอ สะพานปฏิเสธเองเมื่อประกอบการ์ดจริง) */
const noteFits = (n: MyNote): boolean => renderCard([noteAck.label, noteLabel(n), "x".repeat(90)], noteLines(n)) !== null;
const noteOf = async (m: Mine, id: string | undefined) => (await myReviewNotes({ tenantId: m.ctx.tenantId, userId: m.userId })).items.find((n) => n.id === id) ?? null;
const noteAck: HrApiOp = defineHrOp({
  id: "me.notes.ack", method: "POST", path: "/me/notes/{noteId}/ack", kind: "write", action: HR_SELF_ACTION,
  summary: "Record that the employee has read a note, review or warning addressed to them. The date is stored for good and serves as evidence that they were informed; it cannot be taken back. The whole text must fit on the confirmation card; a longer note is refused here and has to be read and acknowledged on the My page.",
  label: "รับทราบบันทึกถึงฉัน",
  tool: { name: "hr_me_notes_ack", skill: "hr_self", risk: "DESTRUCTIVE", hint: "Show the person the note first (hr_me_notes_list). Never suggest acknowledging a warning on your own." },
  hr: {
    ...ME, tier: 3, private: true,
    params: { noteId: { description: "id of a note from hr_me_notes_list." } },
    target: async ({ actor, params }) => {
      const n = await noteOf(await mineForWrite(actor), params.noteId);
      if (!n) return GONE;
      if (n.acknowledgedAt) return cannotNow(actor, hrStateConflict(`รับทราบบันทึกนี้ไปแล้วเมื่อ ${dayTh(bkkOf(n.acknowledgedAt).day)}`));
      return noteFits(n) ? { ok: true, label: noteLabel(n) } : cannotNow(actor, hrUnprocessable(NOTE_LONG_TH));
    },
    basis: async ({ actor, params }) => { const n = await noteOf(await mineForWrite(actor), params.noteId); return n ? createHash("sha256").update(JSON.stringify([n.kind, n.title, n.body, n.periodLabel, n.score, n.acknowledgedAt])).digest("hex") : "gone"; },
    card: async (_i, { actor, params }) => {
      return noteLines(await noteOf(await mineForWrite(actor), params.noteId));
    },
    doneTh: "บันทึกการรับทราบแล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: ({ params }) => ({ targetType: "HrReviewNote", targetId: params.noteId ?? "" }),
  handler: async ({ actor, params }) => selfResult(await (await selfSvc()).selfAcknowledgeNote((await mineForWrite(actor)).sa, params.noteId), "BAD_STATUS"),
});

// ═════════════ LINE ═════════════
const NO_LINE_TH = "ยังไม่ได้ผูก LINE กับบัญชีนี้ — ไม่มีอะไรให้ยกเลิก";
const lineUnlink = defineHrOp({
  id: "me.line.delete", method: "DELETE", path: "/me/line", kind: "write", action: HR_SELF_ACTION,
  summary: "Unlink the employee's own LINE from the shop's HR notifications. Messages stop at once. Linking again is done by the person on the My page.",
  label: "ยกเลิกการผูก LINE ของฉัน",
  tool: { name: "hr_me_line_delete", skill: "hr_self" },
  hr: {
    ...ME, tier: 2,
    target: async ({ actor }) => { const l = await myLineStatus((await mineForWrite(actor)).sa, { readOnly: true }); return l.ok && l.state === "ACTIVE" ? { ok: true, label: "ของฉัน" } : cannotNow(actor, hrStateConflict(NO_LINE_TH)); },
    basis: async ({ actor }) => { const l = await myLineStatus((await mineForWrite(actor)).sa, { readOnly: true }); return l.ok ? `${l.state}|${l.linkedAt}` : "none"; },
    card: async (_i, { actor }) => { const l = await myLineStatus((await mineForWrite(actor)).sa, { readOnly: true }); return [line([], "ผูกไว้ตั้งแต่", l.ok && l.linkedAt ? dayTh(bkkOf(l.linkedAt).day) : null), line([], NOW, "หยุดส่งแจ้งเตือนงานบุคคลเข้า LINE ของคุณ · ผูกใหม่ได้เองที่หน้า ของฉัน")]; },
    doneTh: "ยกเลิกการผูก LINE แล้ว",
  },
  test: ME_TEST, input: NONE,
  auditTarget: () => ({ targetType: "HrLineLink", targetId: "self" }),
  async handler({ actor }) {
    const r = await selfResult(await unlinkMyLine((await mineForWrite(actor)).sa));
    return r.ok && r.ended === 0 ? { ok: false, code: "BAD_STATUS", reason: NO_LINE_TH } : r.ok ? { state: "NONE" } : r;
  },
});

export const ME_REQUESTS_OPS: HrApiOp[] = [leaveCreate, leaveCancel, otCreate, otCancel, swapCreate, swapRespond, swapCancel, corrCreate, corrCancel, noteAck, lineUnlink];
