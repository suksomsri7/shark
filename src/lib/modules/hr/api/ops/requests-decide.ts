// ops/requests-decide.ts — ตัดสินคำขอของพนักงาน (ใบ HRAPI-3 · inventory L7 L8 A15 O3 O4 R13 I2)
//   บริการเดียวกับปุ่มบนจอ: decideLeaveGatedAs · bulkDecideLeaveAs · decideCorrection · decideSwap · decideOtRequest · revokeOtRequest · decideInbox
//   ด่าน/404/การ์ด = decision-view.ts (แถวที่ผู้กระทำตัดสินได้เท่านั้น) · บริการตรวจซ้ำเองทุกข้อ
// กติกาที่คงเท่าหน้าจอ:
//   • ของตัวเองตัดสินไม่ได้ — ผู้ตัดสิน = คนที่กดยืนยันในแอป
//   • 🔴 มติผู้คุม 22 ธ.ค. (กติกาเจ้าของ: อะไรที่กลายเป็นค่าจ้างต้องมีคนยืนยัน) — ทุก op ในไฟล์นี้ = tier 3 เสนออย่างเดียว · คีย์ยิง REST ตรง = 403 human_confirmation_required
//     ใบลา → วันลาไม่ได้ค่าจ้าง/เกินโควตา · แก้เวลา → นาทีทำงาน · OT → ค่าล่วงเวลา · สลับกะ → กะที่ประกาศแล้ว (รวมของวันนี้) เปลี่ยนเจ้าของทันที และตัวตัดสินเวลาใช้กะนั้นคิดสาย/ขาด/วันหยุด
//   • คำขอที่อยู่ในสายอนุมัติ ตัดสินที่นี่ไม่ได้ (IN_APPROVAL_CHAIN) — ไปหน้าอนุมัติ / approval_decide · ไม่มีทางลัดผ่านสาย
//   • กล่องคำขอรวมรับเฉพาะ ลา/แก้เวลา/สลับกะ — OT (ต้องเห็นเงินเดือน) · รายการเงิน · หนังสือรับรอง มี op/ใบของตัวเอง
//   • สำเร็จบางใบ = คำตอบบอกทีละใบ (`partial`) · ไม่สำเร็จเลย = คำปฏิเสธ
// 🔴 scope ตัดสิน = hr.time.decide (ห้าม hr.leave.decide — คีย์ hr-leave ที่ออกไปแล้วถือไว้แค่ยื่นแทน)
import { createHash } from "node:crypto";
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { SELF_DECIDE_REFUSED } from "@/lib/modules/approval/service";
import { plainText } from "../../ai-rules";
import { decideCorrection } from "../../correction";
import { applyCodeText, CORRECTION_TEXT, type ApplyCode } from "../../correction-rules";
import { correctionFacts, isExplicitHrDecider, leaveFacts, otFacts, STATUS_TH, swapFacts, type DecisionFacts } from "../../decision-view";
import { INBOX_TEXT } from "../../inbox-shared";
import { bulkDecideLeaveAs, decideLeaveGatedAs, leaveDecisionCode } from "../../leave-gated";
import { decideOtRequest, revokeOtRequest } from "../../ot";
import { OT_TEXT } from "../../ot-rules";
import { HR_OTHER_BRANCH_TEXT, HR_UNASSIGNED_TEXT } from "../../scope";
import { decideSwap } from "../../swap";
import { SWAP_TEXT } from "../../swap-rules";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrNotFound, hrStateConflict, hrValidation } from "../http-errors";
import { defineHrOp, line, payView, privateLine, type HrApiOp, type HrCardLine, type HrTarget, type HrTargetCtx } from "../op";
import { serializeBatch, serializeDecision, serializeOtDecision, serializeSwapDecision, type BatchOut, type BatchRow } from "../serialize-decide";

const TEST = "qc-hr-api-3";
const DECISION = z.enum(["APPROVED", "REJECTED"]);
const DECISION_TH: Readonly<Record<string, string>> = { APPROVED: "อนุมัติ", REJECTED: "ไม่อนุมัติ" };
/** ต่อครั้ง: การ์ดต้องแสดงครบทุกรายการ (HR_CARD_MAX) */
const BATCH_MAX = 20;
const ID = z.string().regex(/^[\w-]{1,64}$/);

type C = Pick<HrTargetCtx, "actor" | "ctx">;
type Status = "PENDING" | "APPROVED";
const ctxOf = (actor: ApiActor) => ({ tenantId: actor.tenantId, systemId: actor.systemId });
const CHAIN_TH = "คำขอนี้อยู่ในสายอนุมัติ — ตัดสินที่หน้า “อนุมัติ” หรือให้ผู้ช่วยใช้เครื่องมือ approval_decide";

/** เป้าหมายของข้อเสนอ: มองไม่เห็น = ปฏิเสธ · คนกดเป็นเจ้าของคำขอเอง = ปฏิเสธก่อนจอง (ข้อเสนอคง PENDING ให้คนอื่นกด) */
function targetOf(f: DecisionFacts | null | undefined, actor: ApiActor): HrTarget {
  if (!f) return { ok: false };
  if (f.own && actor.kind === "user") throw hrForbidden("ตัดสินคำขอของตัวเองไม่ได้ — ให้ผู้มีสิทธิ์คนอื่นกดยืนยัน", "You cannot decide your own request. Another entitled person must confirm.");
  return { ok: true, label: plainText(f.who) };
}
/** ผู้ยื่นแทน (ไม่ใช่เจ้าของร้าน) กดอนุมัติ OT ที่ตัวเองยื่น = ปฏิเสธก่อนจอง ให้คนอื่นกดต่อได้ (กติกาสี่ตาของ ot.ts) */
async function otTarget(c: HrTargetCtx): Promise<HrTarget> {
  const f = await otOf(c, c.params.otRequestId!);
  if (f?.filedByViewer && c.actor.kind === "user" && c.input.decision === "APPROVED" && (await hrOpViewer(c.actor)).role !== "OWNER") throw hrForbidden(OT_TEXT.fourEyes, "The person who filed this overtime cannot approve it. Another entitled person must confirm.");
  return targetOf(f, c.actor);
}
/** บรรทัดของการ์ด (รายการเดียว) — สถานะต้องยังเปิดให้ทำ ไม่งั้นไม่เสนอ */
function cardLines(f: DecisionFacts | null | undefined, want: Status): HrCardLine[] {
  if (!f) throw hrNotFound();
  if (f.chain) throw hrStateConflict(want === "APPROVED" ? "ใบลานี้อนุมัติผ่านสายอนุมัติแล้ว — ถอนผลทางนี้ไม่ได้ ดูที่หน้า “อนุมัติ”" : CHAIN_TH);
  if (f.status !== want) throw hrStateConflict(`รายการนี้${STATUS_TH[f.status] ?? "เปลี่ยนสถานะไปแล้ว"} — ทำรายการนี้ไม่ได้แล้ว`);
  return [...f.lines.map(([label, value]) => line([], label, value)), line([], "สถานะตอนนี้", STATUS_TH[f.status] ?? f.status)];
}
const decisionLine = (v: unknown): HrCardLine => line("decision", "ผลที่จะบันทึก", DECISION_TH[String(v)] ?? v);
const markOf = (f: DecisionFacts | null | undefined): string => f?.mark ?? "gone";

const DECIDER = "It can change pay, so a person must always confirm it in the app and that person is the decider";
const CHAIN_EN = "A request that is routed through an approval chain is refused with code=IN_APPROVAL_CHAIN in hint: decide it on the Approvals page (approval_decide).";

// ═════════════ รหัสของคำปฏิเสธที่บริการคืนเป็นข้อความ ═════════════
type Refusal = { ok: false; code: string; reason: string };
/** บริการแก้เวลา/สลับกะที่ใช้ผลไม่ได้ จะ "ยกเลิกคำขอ" ไปแล้ว — ผู้เรียกต้องรู้ */
const CANCELLED_TH = " (คำขอนี้ถูกยกเลิกแล้ว — ให้พนักงานยื่นใหม่ถ้ายังต้องการ)";
const APPLY_CODES: readonly ApplyCode[] = ["TARGET", "SAME", "DUP", "ORDER", "TOO_LONG", "PAID", "EMPLOYMENT", "PERIOD"];
const BRANCH: readonly (readonly [string, string])[] = [[HR_OTHER_BRANCH_TEXT, "OTHER_BRANCH"], [HR_UNASSIGNED_TEXT, "BRANCH_UNASSIGNED"], [SELF_DECIDE_REFUSED, "SELF_DECISION"]];
const inTable = (t: readonly (readonly [string, string])[], reason: string): string | null => t.find(([x]) => x === reason)?.[1] ?? null;

function correctionRefusal(reason: string): Refusal {
  const code = inTable([...BRANCH, [CORRECTION_TEXT.noPerm, "FORBIDDEN"], [CORRECTION_TEXT.stale, "STALE"], [CORRECTION_TEXT.inChain, "IN_APPROVAL_CHAIN"]], reason);
  if (code) return { ok: false, code, reason };
  const apply = APPLY_CODES.find((c) => applyCodeText(c) === reason);
  return apply ? { ok: false, code: `${apply}_CANCELLED`, reason: `${reason}${CANCELLED_TH}` } : { ok: false, code: "REFUSED", reason };
}
function swapRefusal(reason: string): Refusal {
  const code = inTable([...BRANCH, [SWAP_TEXT.stale, "STALE"], [SWAP_TEXT.inChain, "IN_APPROVAL_CHAIN"], [SWAP_TEXT.failed, "FAILED"], ["คุณไม่มีสิทธิ์จัดตารางกะ", "FORBIDDEN"]], reason);
  return code ? { ok: false, code, reason } : { ok: false, code: reason === SWAP_TEXT.expired ? "EXPIRED_CANCELLED" : "ROSTER_NOT_ALLOWED_CANCELLED", reason: `${reason}${CANCELLED_TH}` };
}
const otRefusal = (reason: string): Refusal => ({
  ok: false,
  code: inTable([[OT_TEXT.notFound, "NOT_FOUND"], [OT_TEXT.self, "SELF_DECISION"], [OT_TEXT.fourEyes, "SELF_DECISION"], [OT_TEXT.decided, "STALE"], [OT_TEXT.leaveDay, "LEAVE_DAY"], [OT_TEXT.revokeReason, "INVALID_INPUT"], [OT_TEXT.failed, "FAILED"]], reason) ?? "REFUSED",
  reason,
});

// ═════════════ ใบลา ═════════════
const leaveOf = async (c: C, id: string) => (await leaveFacts(c.ctx, await hrOpViewer(c.actor), [id])).get(id);
const leavesDecide = defineHrOp({
  id: "leaves.decide",
  method: "POST",
  path: "/leaves/{leaveId}/decision",
  kind: "write",
  action: "hr.time.decide",
  summary: `Approve or reject one PENDING leave request (same rules as the app: branch of the employee on the first leave day, leave balance, approved payroll months). ${DECIDER}: nobody decides their own leave. ${CHAIN_EN} Approving a leave whose days have all become holidays cancels it (code=ZERO_DAYS_CANCELLED).`,
  label: "ตัดสินใบลา",
  tool: { name: "hr_leaves_decide", skill: "hr_time", hint: "Read hr_leaves_list first for the leaveId." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "ถอนอนุมัติได้ (leaves.revoke) จนกว่าเงินเดือนของเดือนนั้นจะอนุมัติ" },
    private: true, // การ์ดบอกประเภทการลา (ลาป่วย)
    personKeys: ["hr.leave.decide"],
    params: { leaveId: { description: "Leave request id (hr_leaves_list)." } },
    target: async (c) => targetOf(await leaveOf(c, c.params.leaveId!), c.actor),
    card: async (input, c) => [...cardLines(await leaveOf(c, c.params.leaveId!), "PENDING"), decisionLine(input.decision)],
    basis: async (c) => markOf(await leaveOf(c, c.params.leaveId!)),
    doneTh: (d) => ((d as { status?: string }).status === "APPROVED" ? "อนุมัติใบลาแล้ว" : "บันทึกว่าไม่อนุมัติใบลาแล้ว"),
  },
  test: TEST,
  input: z.object({ decision: DECISION.describe("APPROVED or REJECTED.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrLeave", targetId: params.leaveId! }),
  async handler({ actor, params, input }) {
    const [ctx, id] = [ctxOf(actor), params.leaveId!];
    if (!(await leaveOf({ actor, ctx }, id))) throw hrNotFound();
    const r = await decideLeaveGatedAs(ctx, await hrOpViewer(actor), { leaveId: id, status: input.decision, from: "PENDING" });
    return r.ok ? serializeDecision(id, r.status) : r;
  },
});

const leavesRevoke = defineHrOp({
  id: "leaves.revoke",
  method: "POST",
  path: "/leaves/{leaveId}/revoke",
  kind: "write",
  action: "hr.time.decide",
  summary: `Withdraw the approval of an APPROVED leave: it becomes REJECTED and the leave days go back to the balance. Refused when the month's payroll is already approved (code=PAYROLL_APPROVED) or when the leave was approved by an approval chain (code=DECIDED_BY_CHAIN). ${DECIDER}: nobody decides their own leave.`,
  label: "ถอนอนุมัติใบลา",
  tool: { name: "hr_leaves_revoke", skill: "hr_time", risk: "DESTRUCTIVE", hint: "Only for a leave that is already APPROVED; use the decide tool for a pending one." },
  hr: {
    channel: "tool",
    tier: 3,
    private: true, // การ์ดบอกประเภทการลา (ลาป่วย)
    personKeys: ["hr.leave.decide"],
    params: { leaveId: { description: "Id of an APPROVED leave (hr_leaves_list status=HISTORY)." } },
    target: async (c) => targetOf(await leaveOf(c, c.params.leaveId!), c.actor),
    card: async (_input, c) => [...cardLines(await leaveOf(c, c.params.leaveId!), "APPROVED"), line([], "ผลที่จะบันทึก", "ถอนอนุมัติ — ใบลาเป็น “ไม่อนุมัติ” คืนวันลา และวันลากลับเป็นวันทำงาน")],
    basis: async (c) => markOf(await leaveOf(c, c.params.leaveId!)),
    doneTh: "ถอนอนุมัติใบลาแล้ว — คืนวันลา วันเหล่านั้นกลับเป็นวันทำงาน ตรวจวันที่ผ่านไปแล้วที่หน้าลงเวลา",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrLeave", targetId: params.leaveId! }),
  async handler({ actor, params }) {
    const [ctx, id] = [ctxOf(actor), params.leaveId!];
    if (!(await leaveOf({ actor, ctx }, id))) throw hrNotFound();
    const r = await decideLeaveGatedAs(ctx, await hrOpViewer(actor), { leaveId: id, status: "REJECTED", from: "APPROVED" });
    return r.ok ? serializeDecision(id, r.status) : r;
  },
});

// ═════════════ ชุดหลายรายการ ═════════════
type Item = { type: "LEAVE" | "CORRECTION" | "SWAP"; id: string };
const TYPE_TH: Readonly<Record<Item["type"], string>> = { LEAVE: "ใบลา", CORRECTION: "แก้เวลา", SWAP: "สลับกะ" };
const keyOf = (i: Item): string => `${i.type}:${i.id}`;
async function factsOf(c: C, items: readonly Item[]): Promise<Map<string, DecisionFacts>> {
  const v = await hrOpViewer(c.actor);
  const pick = (t: Item["type"]) => items.filter((i) => i.type === t).map((i) => i.id);
  const [l, k, s] = [await leaveFacts(c.ctx, v, pick("LEAVE")), await correctionFacts(c.ctx, v, pick("CORRECTION")), await swapFacts(c.ctx, v, pick("SWAP"))];
  return new Map(items.flatMap((i): [string, DecisionFacts][] => {
    const f = (i.type === "LEAVE" ? l : i.type === "CORRECTION" ? k : s).get(i.id);
    return f ? [[keyOf(i), f]] : [];
  }));
}
function noDuplicates(items: readonly Item[], path: string): void {
  if (new Set(items.map(keyOf)).size !== items.length) throw hrValidation("มีรายการซ้ำในชุดนี้ — ส่งรายการละครั้ง", "The same request appears twice in this batch.", path);
}
async function batchTarget(c: C, items: readonly Item[]): Promise<HrTarget> {
  const f = await factsOf(c, items);
  return items.every((i) => f.has(keyOf(i))) ? { ok: true, label: `${items.length} รายการ` } : { ok: false };
}
async function batchCard(c: C, items: readonly Item[], field: string, path: string): Promise<HrCardLine[]> {
  noDuplicates(items, path);
  const f = await factsOf(c, items);
  const bad = items.flatMap((i, n) => {
    const x = f.get(keyOf(i));
    return x && !x.chain && x.status === "PENDING" ? [] : [`รายการที่ ${n + 1} ${!x ? "ไม่พบ" : x.chain ? "อยู่ในสายอนุมัติ (ตัดสินที่หน้าอนุมัติ)" : (STATUS_TH[x.status] ?? "เปลี่ยนสถานะแล้ว")}`];
  });
  if (bad.length) throw hrStateConflict(`เสนอชุดนี้ไม่ได้ — ${bad.slice(0, 5).join(" · ")} · เอาออกแล้วเสนอใหม่`);
  return items.map((i, n) => {
    const x = f.get(keyOf(i))!;
    return line(field, `${n + 1}. ${TYPE_TH[i.type]} (${STATUS_TH.PENDING})`, `${x.who} · ${x.what}`);
  });
}
const batchBasis = async (c: C, items: readonly Item[]): Promise<string> => {
  const f = await factsOf(c, items);
  return JSON.stringify(items.map((i) => markOf(f.get(keyOf(i)))));
};
const MISSING_TH = "ไม่พบรายการนี้ หรือไม่มีสิทธิ์ตัดสิน";
/** สำเร็จอย่างน้อยหนึ่ง = ผลต่อรายการ · ไม่สำเร็จเลย = คำปฏิเสธ (ไม่ใช่ "เสร็จ") */
function batchResult(decision: string, rows: BatchRow[]): BatchOut | Refusal {
  if (rows.some((r) => r.ok)) return serializeBatch(decision, rows);
  const codes = [...new Set(rows.map((r) => r.code ?? "REFUSED"))];
  return { ok: false, code: codes.length === 1 ? codes[0]! : "NONE_DECIDED", reason: `ไม่มีรายการใดสำเร็จ — ${failuresTh(rows)}` };
}
function failuresTh(rows: readonly BatchRow[]): string {
  const by = new Map<string, number[]>();
  for (const r of rows) if (!r.ok) by.set(r.message ?? "ไม่สำเร็จ", [...(by.get(r.message ?? "ไม่สำเร็จ") ?? []), r.n]);
  // บอกเลขรายการที่ไม่สำเร็จครบทุกตัวเสมอ — เหตุที่ 4 เป็นต้นไปรวมกัน (N5)
  const all = [...by];
  const rest = all.slice(3).flatMap(([, n]) => n).sort((a, b) => a - b);
  return `${all.slice(0, 3).map(([m, n]) => `รายการที่ ${n.join(", ")}: ${m}`).join(" · ")}${rest.length ? ` · รายการที่ ${rest.join(", ")}: เหตุอื่น (ดูที่หน้าจอคำขอ)` : ""}`;
}
function batchDone(d: unknown): string {
  const r = d as BatchOut;
  const verb = DECISION_TH[r.decision] ?? "ตัดสิน";
  return r.failed === 0 ? `${verb}ครบ ${r.done} รายการแล้ว` : `สำเร็จบางส่วน: ${verb}แล้ว ${r.done} จาก ${r.results.length} รายการ · ไม่สำเร็จ ${r.failed} — ${failuresTh(r.results)}`;
}
const missing = (i: Item, n: number): BatchRow => ({ n, type: i.type, id: i.id, ok: false, status: null, code: "NOT_FOUND", message: MISSING_TH });

/** บรรทัดแรกของการ์ดชุด: จำนวนต่อชนิด — จอที่ตัดข้อความยังเห็นว่ากำลังตัดสินกี่รายการ (F8) */
const batchHead = (decision: unknown, items: readonly Item[]): HrCardLine =>
  line("decision", `${DECISION_TH[String(decision)] ?? String(decision)} ${items.length} รายการ`, (["LEAVE", "CORRECTION", "SWAP"] as const).flatMap((t) => { const n = items.filter((i) => i.type === t).length; return n ? [`${TYPE_TH[t]} ${n}`] : []; }).join(" · "));
const leaveItems = (input: Record<string, unknown>): Item[] => (input.leaveIds as string[]).map((id) => ({ type: "LEAVE", id }));
const leavesDecideBatch = defineHrOp({
  id: "leaves.decideBatch",
  method: "POST",
  path: "/leaves/decisions",
  kind: "write",
  action: "hr.time.decide",
  summary: `Approve or reject up to ${BATCH_MAX} PENDING leave requests with one decision. Not atomic: each leave is decided on its own and results lists every item (ok, status, code, message). partial=true when only some succeeded; when none succeeded the call is an error. ${DECIDER}: nobody decides their own leave. ${CHAIN_EN}`,
  label: "ตัดสินใบลาหลายใบ",
  tool: { name: "hr_leaves_decide_batch", skill: "hr_time", risk: "DESTRUCTIVE", hint: "Read hr_leaves_list first for the ids. The card must list every item; when it is refused as too long, propose fewer." },
  hr: {
    channel: "tool",
    tier: 3,
    private: true, // การ์ดบอกประเภทการลา (ลาป่วย)
    personKeys: ["hr.leave.decide"],
    target: (c) => batchTarget(c, leaveItems(c.input)),
    card: async (input, c) => [batchHead(input.decision, leaveItems(input)), ...(await batchCard(c, leaveItems(input), "leaveIds", "leaveIds"))],
    basis: (c) => batchBasis(c, leaveItems(c.input)),
    doneTh: batchDone,
  },
  test: TEST,
  input: z.object({ leaveIds: z.array(ID).min(1).max(BATCH_MAX).describe(`Leave ids, 1 to ${BATCH_MAX}, no duplicates.`), decision: DECISION.describe("APPROVED or REJECTED, applied to every leave.") }).strict(),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const items = leaveItems(input);
    noDuplicates(items, "leaveIds");
    const seen = await factsOf({ actor, ctx }, items);
    const mine = input.leaveIds.filter((id) => seen.has(`LEAVE:${id}`));
    if (!mine.length) throw hrNotFound();
    const r = await bulkDecideLeaveAs(ctx, await hrOpViewer(actor), { leaveIds: mine, status: input.decision });
    if (!r.ok) return r;
    const failed = new Map(r.failed.map((x) => [x.leaveId, x] as const));
    return batchResult(input.decision, items.map((i, k) => {
      if (!seen.has(keyOf(i))) return missing(i, k + 1);
      const no = failed.get(i.id);
      return { n: k + 1, type: i.type, id: i.id, ok: !no, status: no ? null : input.decision, code: no?.code ?? null, message: no?.reason ?? null };
    }));
  },
});

const INBOX_CODES: readonly (readonly [string, string])[] = [[INBOX_TEXT.noAccess, "FORBIDDEN"], [INBOX_TEXT.rejectReason, "REASON_REQUIRED"], [INBOX_TEXT.batchDiff, "BATCH_CHANGED"], [INBOX_TEXT.inProgress, "BATCH_LOCKED"]];
const inboxCode = (t: Item["type"], reason: string): Refusal => (reason === INBOX_TEXT.noRight ? { ok: false, code: "FORBIDDEN", reason } : t === "LEAVE" ? { ok: false, code: leaveDecisionCode(reason), reason } : t === "CORRECTION" ? correctionRefusal(reason) : swapRefusal(reason));
function needReason(input: { decision?: unknown; reason?: unknown }): void {
  const n = Array.from(String(input.reason ?? "").trim()).length;
  if (input.decision === "REJECTED" && (n < 3 || n > 200)) throw hrValidation(INBOX_TEXT.rejectReason, "A reason of 3 to 200 characters is required when rejecting.", "reason");
  if (input.decision === "APPROVED" && input.reason !== undefined) throw hrValidation("เหตุผลใช้กับการไม่อนุมัติเท่านั้น", "reason is only used when rejecting.", "reason");
}
const inboxItems = (input: Record<string, unknown>): Item[] => input.items as Item[];
const requestsDecideBatch = defineHrOp({
  id: "requests.decideBatch",
  method: "POST",
  path: "/requests/decisions",
  kind: "write",
  action: "hr.time.decide",
  summary: `The manager's request inbox: decide up to ${BATCH_MAX} waiting requests of mixed types (LEAVE, CORRECTION, SWAP) with one decision. Rejecting needs a reason (3 to 200 characters; kept in the audit log, never returned). Not atomic: results lists every item. Overtime, pay adjustments and salary certificates are not accepted here. ${DECIDER}: their own requests, and time corrections they filed, are refused. ${CHAIN_EN}`,
  label: "ตัดสินคำขอหลายรายการ",
  tool: { name: "hr_requests_decide_batch", skill: "hr_time", risk: "DESTRUCTIVE", hint: "The card must list every item; when it is refused as too long, propose fewer (about 10 swaps or corrections). Use for several waiting requests at once; ids come from the matching list tools." },
  hr: {
    channel: "tool",
    tier: 3,
    private: ({ input }) => input.reason !== undefined || inboxItems(input).some((i) => i.type === "LEAVE"), // เหตุผลที่ไม่อนุมัติ · ประเภทการลาบนการ์ด
    // ตัวใดตัวหนึ่งเปิดกล่องได้ — แต่ละชนิดตรวจคีย์ของตัวเองต่อรายการ (facts + บริการ)
    personKeys: ["hr.leave.decide", "hr.employee.create"],
    target: (c) => batchTarget(c, inboxItems(c.input)),
    card: async (input, c) => {
      needReason(input);
      return [batchHead(input.decision, inboxItems(input)), ...(input.reason === undefined ? [] : [privateLine("reason", "เหตุผลที่ไม่อนุมัติ", input.reason)]), ...(await batchCard(c, inboxItems(input), "items", "items"))];
    },
    basis: (c) => batchBasis(c, inboxItems(c.input)),
    doneTh: batchDone,
  },
  test: TEST,
  input: z
    .object({
      items: z.array(z.object({ type: z.enum(["LEAVE", "CORRECTION", "SWAP"]), id: ID }).strict()).min(1).max(BATCH_MAX).describe(`1 to ${BATCH_MAX} requests, no duplicates.`),
      decision: DECISION.describe("APPROVED or REJECTED, applied to every item."),
      reason: z.string().max(200).optional().describe("Required when rejecting: 3 to 200 characters."),
    })
    .strict(),
  async handler({ actor, input, idempotencyKey, requestId }) {
    const ctx = ctxOf(actor);
    needReason(input);
    noDuplicates(input.items, "items");
    const seen = await factsOf({ actor, ctx }, input.items);
    const mine = input.items.filter((i) => seen.has(keyOf(i)));
    if (!mine.length) throw hrNotFound();
    // รหัสชุดของกล่อง = คีย์กันซ้ำของคำขอนี้ (id ข้อเสนอ / Idempotency-Key ของคีย์ใบนี้) ⇒ บริการเล่นผลเดิม ไม่ตัดสินซ้ำ
    const batchKey = `api-${createHash("sha256").update(`${actor.keyId ?? actor.userId ?? ""}:${idempotencyKey ?? requestId}`).digest("hex").slice(0, 40)}`;
    const { decideInbox } = await import("../../inbox"); // ลาก payslip → env (fitness F10) ⇒ โหลดตอนใช้
    const r = await decideInbox(ctx, await hrOpViewer(actor), { batchKey, items: mine, decision: input.decision, ...(input.reason === undefined ? {} : { reason: input.reason }) });
    if (!r.ok) return { ok: false, code: inTable(INBOX_CODES, r.reason) ?? "REFUSED", reason: r.reason };
    const got = new Map<string, (typeof r.results)[number]>(r.results.map((x) => [`${x.type}:${x.id}`, x]));
    return batchResult(input.decision, input.items.map((i, k) => {
      const x = got.get(keyOf(i));
      if (!x) return missing(i, k + 1);
      const no = x.ok ? null : inboxCode(i.type, x.reason);
      return { n: k + 1, type: i.type, id: i.id, ok: x.ok, status: x.ok ? x.status : null, code: no?.code ?? null, message: no?.reason ?? null };
    }));
  },
});

// ═════════════ คำขอแก้เวลา · สลับกะ ═════════════
const correctionOf = async (c: C, id: string) => (await correctionFacts(c.ctx, await hrOpViewer(c.actor), [id])).get(id);
const correctionsDecide = defineHrOp({
  id: "corrections.decide",
  method: "POST",
  path: "/corrections/{correctionId}/decision",
  kind: "write",
  action: "hr.time.decide",
  summary: `Approve or reject one PENDING time correction. Approving writes the corrected punch and recomputes the affected attendance days; if it can no longer be applied (payroll month approved, punches changed) the request is cancelled and the answer is an error whose code ends in _CANCELLED. ${DECIDER}: a correction of their own time, or one they filed, is refused. ${CHAIN_EN}`,
  label: "ตัดสินคำขอแก้เวลา",
  tool: { name: "hr_corrections_decide", skill: "hr_time" },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "แก้กลับได้ด้วยคำขอแก้เวลาใบใหม่ จนกว่าเงินเดือนของเดือนนั้นจะอนุมัติ" },
    personKeys: ["hr.employee.create"],
    personGate: isExplicitHrDecider, // บทบาทผู้จัดการอย่างเดียวไม่พอ (correction.ts isDecider)
    params: { correctionId: { description: "Time correction request id." } },
    target: async (c) => targetOf(await correctionOf(c, c.params.correctionId!), c.actor),
    card: async (input, c) => [...cardLines(await correctionOf(c, c.params.correctionId!), "PENDING"), decisionLine(input.decision)],
    basis: async (c) => markOf(await correctionOf(c, c.params.correctionId!)),
    doneTh: (d) => ((d as { status?: string }).status === "APPROVED" ? "อนุมัติคำขอแก้เวลาแล้ว — แก้เวลาและคิดผลของวันนั้นใหม่แล้ว" : "บันทึกว่าไม่อนุมัติคำขอแก้เวลาแล้ว"),
  },
  test: TEST,
  input: z.object({ decision: DECISION.describe("APPROVED or REJECTED.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrTimeCorrection", targetId: params.correctionId! }),
  async handler({ actor, params, input }) {
    const [ctx, id] = [ctxOf(actor), params.correctionId!];
    if (!(await correctionOf({ actor, ctx }, id))) throw hrNotFound();
    const r = await decideCorrection(ctx, await hrOpViewer(actor), id, { decision: input.decision });
    return r.ok ? serializeDecision(id, r.status) : correctionRefusal(r.reason);
  },
});

const swapOf = async (c: C, id: string) => (await swapFacts(c.ctx, await hrOpViewer(c.actor), [id])).get(id);
const swapsDecide = defineHrOp({
  id: "swaps.decide",
  method: "POST",
  path: "/swaps/{swapId}/decision",
  kind: "write",
  action: "hr.time.decide",
  summary: `Approve or reject one shift swap that the co-worker has already accepted (status PENDING). Approving moves the shifts in the roster and returns roster rule warnings (rest time, weekly hours). If the roster changed meanwhile the request is cancelled and the answer is an error whose code ends in _CANCELLED. ${DECIDER}: a swap in which they take part is refused. ${CHAIN_EN}`,
  label: "ตัดสินคำขอสลับกะ",
  tool: { name: "hr_swaps_decide", skill: "hr_time" },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "ย้ายกะกลับได้ที่หน้าตารางกะ" },
    personKeys: ["hr.employee.create"],
    personGate: isExplicitHrDecider, // swap.ts isDecider
    params: { swapId: { description: "Shift swap request id." } },
    target: async (c) => targetOf(await swapOf(c, c.params.swapId!), c.actor),
    card: async (input, c) => [...cardLines(await swapOf(c, c.params.swapId!), "PENDING"), decisionLine(input.decision)],
    basis: async (c) => markOf(await swapOf(c, c.params.swapId!)),
    doneTh: (d) => {
      const r = d as { status?: string; warnings?: unknown[] };
      return r.status !== "APPROVED" ? "บันทึกว่าไม่อนุมัติคำขอสลับกะแล้ว" : `อนุมัติสลับกะแล้ว — ย้ายกะในตารางให้แล้ว${r.warnings?.length ? ` · มีคำเตือนตารางกะ ${r.warnings.length} ข้อ ดูที่หน้าตารางกะ` : ""}`;
    },
  },
  test: TEST,
  input: z.object({ decision: DECISION.describe("APPROVED or REJECTED.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrShiftSwapRequest", targetId: params.swapId! }),
  async handler({ actor, params, input }) {
    const [ctx, id] = [ctxOf(actor), params.swapId!];
    if (!(await swapOf({ actor, ctx }, id))) throw hrNotFound();
    const r = await decideSwap(ctx, await hrOpViewer(actor), id, { decision: input.decision });
    return r.ok ? serializeSwapDecision(id, r.status, r.warnings) : swapRefusal(r.reason);
  },
});

// ═════════════ OT — อนุมัติแล้วกลายเป็นรายการค่าแรง ⇒ คีย์ hr.payadjust.approve = tier 3 (เสนอให้คนยืนยันเท่านั้น) ═════════════
const otOf = async (c: C, id: string) => otFacts(c.ctx, await hrOpViewer(c.actor), id);
const otDecide = defineHrOp({
  id: "otRequests.decide",
  method: "POST",
  path: "/ot-requests/{otRequestId}/decision",
  kind: "write",
  action: "hr.time.decide",
  summary: "Approve or reject one PENDING overtime request. Approved overtime turns into pay, so a person must always confirm it. The person who confirms is the decider: nobody decides their own overtime, and a non-owner cannot approve overtime they filed for someone else. settled=false means the pay is computed later, when that day's attendance is closed.",
  label: "ตัดสินคำขอ OT",
  tool: { name: "hr_ot_requests_decide", skill: "hr_time" },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "ยกเลิก OT ที่อนุมัติแล้วได้ (otRequests.revoke) และยังไม่มีการจ่ายเงินจนกว่ารอบเงินเดือนจะอนุมัติ" },
    money: false, // การ์ดและคำตอบไม่มีจำนวนเงิน
    personKeys: ["hr.payadjust.approve"],
    personGate: payView,
    params: { otRequestId: { description: "Overtime request id." } },
    target: otTarget,
    card: async (input, c) => [...cardLines(await otOf(c, c.params.otRequestId!), "PENDING"), decisionLine(input.decision)],
    basis: async (c) => markOf(await otOf(c, c.params.otRequestId!)),
    doneTh: (d) => {
      const r = d as { status?: string; settled?: boolean };
      return r.status !== "APPROVED" ? "บันทึกว่าไม่อนุมัติคำขอ OT แล้ว" : r.settled ? "อนุมัติ OT แล้ว — คิดค่าแรงจากนาทีที่ทำจริงแล้ว" : "อนุมัติ OT แล้ว — ระบบจะคิดค่าแรงเมื่อปิดผลลงเวลาของวันนั้น";
    },
  },
  test: TEST,
  input: z.object({ decision: DECISION.describe("APPROVED or REJECTED.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrOtRequest", targetId: params.otRequestId! }),
  async handler({ actor, params, input }) {
    const [ctx, id] = [ctxOf(actor), params.otRequestId!];
    if (!(await otOf({ actor, ctx }, id))) throw hrNotFound();
    const r = await decideOtRequest(ctx, await hrOpViewer(actor), id, input.decision);
    return r.ok ? serializeOtDecision(id, r.status, r.settled) : otRefusal(r.reason);
  },
});

const otRevoke = defineHrOp({
  id: "otRequests.revoke",
  method: "POST",
  path: "/ot-requests/{otRequestId}/revoke",
  kind: "danger",
  action: "hr.time.decide",
  summary: "Cancel overtime that was already APPROVED. Unpaid overtime pay is withdrawn; when it is already in a payroll run, the difference is deducted in the next open month. A person must confirm in two steps; the reason is kept. Nobody can cancel their own overtime this way.",
  label: "ยกเลิก OT ที่อนุมัติแล้ว",
  tool: { name: "hr_ot_requests_revoke", skill: "hr_time" },
  hr: {
    channel: "tool",
    tier: 3,
    money: false,
    private: true, // เหตุผลเต็มอยู่บนการ์ด (danger)
    personKeys: ["hr.payadjust.approve"],
    personGate: payView,
    params: { otRequestId: { description: "Id of an APPROVED overtime request." } },
    target: async (c) => targetOf(await otOf(c, c.params.otRequestId!), c.actor),
    card: async (_input, c) => [...cardLines(await otOf(c, c.params.otRequestId!), "APPROVED"), line([], "ผลที่จะเกิด", "ยกเลิก OT นี้ — ถอนค่าแรงที่ยังไม่เข้ารอบ ส่วนที่เข้ารอบแล้วจะหักคืนในงวดที่ยังเปิด")], // บรรทัด "เหตุผล" สะพานเติมให้ (danger)
    basis: async (c) => markOf(await otOf(c, c.params.otRequestId!)),
    doneTh: "ยกเลิก OT ที่อนุมัติแล้วเรียบร้อย — ระบบปรับค่าแรงให้แล้ว",
  },
  test: TEST,
  input: z.object({ reason: z.string().trim().min(5).max(200).describe("Why the approved overtime is cancelled (5 to 200 characters).") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrOtRequest", targetId: params.otRequestId! }),
  async handler({ actor, params, input }) {
    const [ctx, id] = [ctxOf(actor), params.otRequestId!];
    if (!(await otOf({ actor, ctx }, id))) throw hrNotFound();
    const r = await revokeOtRequest(ctx, await hrOpViewer(actor), id, { reason: input.reason });
    return r.ok ? serializeDecision(id, "CANCELLED") : otRefusal(r.reason);
  },
});

export const REQUESTS_DECIDE_OPS: HrApiOp[] = [leavesDecide, leavesDecideBatch, leavesRevoke, correctionsDecide, swapsDecide, otDecide, otRevoke, requestsDecideBatch];
