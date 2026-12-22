// ops/time-decide.ts — งานของผู้จัดตาราง/ผู้ดูแลเวลา (ใบ HRAPI-3 · inventory R9 A8 A12): เผยแพร่ตารางกะ · ลงเวลาแทนพนักงาน · คิดผลลงเวลาใหม่
//   บริการเดียวกับปุ่มบนจอ: rosterOpCore("publish") · clockForEmployeeAs · recomputeAttendanceDay
//   🔴 ลงเวลาแทน: ไม่มีช่องเวลา/พิกัด/อุปกรณ์/รูป — เวลา = ขณะที่ลงมือจริง · จอหน้าร้าน/PIN/GPS ไม่มีทาง API (มติ R3)
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { evaluate } from "@/lib/core/rbac";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { formatThaiDateFull, formatThaiTime, thaiDateKey } from "@/lib/ui/date";
import { plainText } from "../../ai-rules";
import { clockForEmployeeAs } from "../../attendance-gated";
import { attendanceDayFacts, clockForFacts, PUNCH_TH, rosterPublishFacts } from "../../decision-view";
import { memberOfViewer } from "../../gated-common";
import { JUDGE_TEXT, recomputeAttendanceDay } from "../../judge";
import { rosterOpCore } from "../../roster-board";
import { addDaysKey, mondayOf, ROSTER_MSG, type RosterMsgCode } from "../../roster-board-shared";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrNotFound, hrStateConflict, hrUnprocessable } from "../http-errors";
import { defineHrOp, HR_DAY, line, privateLine, type HrApiOp, type HrTargetCtx } from "../op";
import { serializeClockFor, serializePublish, serializeRecompute } from "../serialize-decide";

const TEST = "qc-hr-api-3";
const ID = z.string().regex(/^[\w-]{1,64}$/);
type C = Pick<HrTargetCtx, "actor" | "ctx">;
const ctxOf = (actor: ApiActor) => ({ tenantId: actor.tenantId, systemId: actor.systemId });

// ═════════════ เผยแพร่ตารางกะ ═════════════
type PublishInput = { from: string; to: string; unitId?: string };
const publishFacts = async (c: C, input: Record<string, unknown>) => rosterPublishFacts(c.ctx, await hrOpViewer(c.actor), input as PublishInput);
const rangeTh = (i: PublishInput): string => (i.from === i.to ? formatThaiDateFull(i.from) : `${formatThaiDateFull(i.from)} ถึง ${formatThaiDateFull(i.to)}`);
const PUBLISH_CODES: Partial<Record<RosterMsgCode, string>> = { noPerm: "FORBIDDEN", noSystem: "NOT_FOUND", otherUnit: "NOT_FOUND", publishRace: "ROSTER_CHANGED", range: "RANGE", rangeOrder: "RANGE", date: "RANGE", tooMany: "TOO_MANY", failed: "FAILED" };
/**
 * มติผู้คุม 22 ธ.ค.: ตัวตัดสินเวลาใช้กะที่ประกาศแล้ว ⇒ เผยแพร่กะของวันที่ผ่านมา/วันนี้/สัปดาห์นี้ = เปลี่ยนสาย/ขาด/วันหยุด (ค่าจ้าง)
 *   คีย์ทำเองได้เฉพาะช่วงที่เริ่มหลังวันอาทิตย์ของสัปดาห์นี้ (เวลาไทย) · นอกนั้นต้องเสนอให้คนยืนยัน
 */
export function publishNeedsHuman(from: string, now: Date = new Date()): boolean {
  const monday = mondayOf(thaiDateKey(now));
  return !monday || from <= addDaysKey(monday, 6);
}
const publishHuman = (): ApiError =>
  nothingWritten(new ApiError(403, "human_confirmation_required", "เผยแพร่กะของสัปดาห์นี้หรือวันที่ผ่านมามีผลกับการตัดสินเวลาทำงาน (ค่าจ้าง) จึงต้องมีคนในร้านกดยืนยันในแอป — คีย์ API ทำเองได้เฉพาะช่วงที่เริ่มตั้งแต่สัปดาห์หน้า", "Publishing the current week or earlier changes how attendance is judged, so a person must confirm it in the app. An API key can publish directly only a range that starts after the current week; otherwise propose it with the MCP tool named in hint.", "ใช้เครื่องมือ hr_roster_publish (MCP /api/v1/mcp)"));
const rosterPublish = defineHrOp({
  id: "roster.publish",
  method: "POST",
  path: "/roster/publish",
  kind: "write",
  action: "hr.roster.write",
  summary: "Publish the draft shifts of a date range (at most 31 days; the app publishes one week, Monday to Sunday) for one branch or, without unitId, for every branch of the acting person. Everything unpublished in that range is published together or not at all. The affected employees are notified (app and LINE) exactly as when the button in the app is pressed. published=0 when there was nothing new. An API key can do this directly only for a range that starts after the current week (Monday to Sunday, Asia/Bangkok); a range that touches the current week or earlier changes attendance judgement and answers 403 human_confirmation_required: propose it with the tool.",
  label: "เผยแพร่ตารางกะ",
  tool: { name: "hr_roster_publish", skill: "hr_time", hint: "Use Monday to Sunday of the week the user means." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: ["hr.employee.create"],
    target: async (c) => {
      const f = await publishFacts(c, c.input);
      if (typeof f === "string") throw hrUnprocessable(f);
      return f ? { ok: true, label: `${rangeTh(c.input as PublishInput)} · ${plainText(f.unit)}` } : { ok: false };
    },
    card: async (input, c) => {
      const f = await publishFacts(c, input);
      if (typeof f === "string") throw hrUnprocessable(f);
      if (!f) throw hrNotFound();
      if (!f.entries && !f.removed) throw hrStateConflict("ช่วงนี้ไม่มีกะที่ยังไม่เผยแพร่ — ไม่มีอะไรให้ทำ");
      return [
        line(["from", "to"], "ช่วงวันที่", rangeTh(input as PublishInput)),
        line("unitId", "สาขา", f.unit),
        line([], "จำนวน", `${f.entries} กะ ของพนักงาน ${f.people} คน`),
        ...(f.removed ? [line([], "กะที่เคยเผยแพร่แล้วถูกลบ", `${f.removed} กะ`)] : []),
        ...(f.warnings ? [line([], "คำเตือนตารางกะ", `${f.warnings} ข้อ (ชั่วโมงงาน/เวลาพัก) — ดูที่หน้าจอตารางกะ`)] : []),
        line([], "ผลที่จะเกิด", "พนักงานเห็นกะเหล่านี้ และได้รับแจ้งเตือนในแอป/LINE ตามที่ร้านตั้งไว้"),
        line([], "ผลต่อการตัดสินเวลา", `กะของวันที่เริ่มไปแล้วมีผลกับสาย/ขาด/วันหยุดทันที${String(input.from) <= thaiDateKey(new Date()) ? " — ช่วงนี้มีวันที่เริ่มไปแล้ว" : ""}`),
      ];
    },
    basis: async (c) => {
      const f = await publishFacts(c, c.input);
      return f && typeof f === "object" ? f.mark : "gone";
    },
    doneTh: (d) => {
      const n = (d as { published?: number }).published ?? 0;
      return n ? `เผยแพร่ตารางกะแล้ว ${n} กะ — แจ้งพนักงานแล้ว` : "บันทึกการเผยแพร่แล้ว — ไม่มีกะใหม่ที่ต้องแจ้งพนักงาน";
    },
  },
  test: TEST,
  input: z.object({ from: HR_DAY.describe("First day, YYYY-MM-DD."), to: HR_DAY.describe("Last day, YYYY-MM-DD (at most 31 days)."), unitId: ID.optional().describe("Only this branch (GET /units). Omit for every branch.") }).strict(),
  auditTarget: () => ({ targetType: "HrRosterEntry", targetId: "publish" }),
  async handler({ actor, input }) {
    if (actor.kind === "apikey" && publishNeedsHuman(input.from)) throw publishHuman();
    const f = await publishFacts({ actor, ctx: ctxOf(actor) }, input);
    if (typeof f === "string") throw hrUnprocessable(f);
    if (!f) throw hrNotFound();
    const v = await hrOpViewer(actor);
    const r = await rosterOpCore({ user: { id: v.userId }, active: { tenantId: actor.tenantId, role: v.role, unitAccess: v.unitAccess, permissions: v.permissions } }, { kind: "publish", systemId: actor.systemId, from: input.from, to: input.to, unitId: input.unitId ?? null });
    return r.ok ? serializePublish(input, r.published) : { ok: false, code: PUBLISH_CODES[r.code] ?? "REFUSED", reason: ROSTER_MSG[r.code] };
  },
});

// ═════════════ ลงเวลาแทน ═════════════
const clockOf = async (c: C, employeeId: unknown) => clockForFacts(c.ctx, await hrOpViewer(c.actor), String(employeeId));
const clockFor = defineHrOp({
  id: "attendance.clockFor",
  method: "POST",
  path: "/attendance/punches",
  kind: "write",
  action: "hr.time.write",
  summary: "A manager records an employee's clock-in or clock-out. The time is always the server time at the moment it is carried out; it cannot be sent (to fix a past time, file a time correction). A repeat within 60 seconds returns the first punch with deduped=true. The punch is marked as made by a manager, with a note naming the acting person (whoever confirms it in the app). It can change pay, so a person must always confirm. No location, device or photo is accepted.",
  label: "ลงเวลาแทนพนักงาน",
  tool: { name: "hr_attendance_clock_for", skill: "hr_time", hint: "Only for now; for a forgotten punch in the past use a time correction." },
  hr: {
    channel: "tool", // การลงเวลา/นาทีที่ตัดสิน = ค่าจ้าง ⇒ ต้องมีคนยืนยัน (มติ 22 ธ.ค.)
    tier: 3,
    risk: { level: "NORMAL", reason: "แก้กลับได้ด้วยคำขอแก้เวลา จนกว่าเงินเดือนของเดือนนั้นจะอนุมัติ" },
    private: { none: "การ์ดบอกแค่ว่ามีหมายเหตุกี่ตัวอักษร ไม่แสดงเนื้อ" },
    personKeys: ["hr.attendance.clock"],
    personGate: (v) => evaluate(memberOfViewer(v), { module: "hr", action: "hr.employee.create" }), // หน้าจอบังคับทั้งสองคีย์
    target: async (c) => {
      const f = await clockOf(c, c.input.employeeId);
      return f ? { ok: true, label: plainText(f.who) } : { ok: false };
    },
    card: async (input, c) => {
      const f = await clockOf(c, input.employeeId);
      if (!f) throw hrNotFound();
      return [
        line("employeeId", "พนักงาน", f.who),
        line("kind", "ลงเวลา", PUNCH_TH[String(input.kind)]),
        ...f.lines.map(([label, value]) => line([], label, value)),
        ...(input.note === undefined ? [] : [privateLine("note", "หมายเหตุ", input.note)]),
      ];
    },
    basis: async (c) => (await clockOf(c, c.input.employeeId))?.mark ?? "gone",
    doneTh: (d) => {
      const r = d as { kind?: string; at?: string | null; deduped?: boolean };
      const at = r.at ? ` เวลา ${formatThaiTime(r.at)}` : "";
      return r.deduped ? `มีการลงเวลา${PUNCH_TH[r.kind ?? ""] ?? ""}${at} อยู่แล้ว — ไม่ได้บันทึกซ้ำ` : `ลงเวลา${PUNCH_TH[r.kind ?? ""] ?? ""}แทนแล้ว${at}`;
    },
  },
  test: TEST,
  input: z.object({ employeeId: ID.describe("Employee id (GET /employees)."), kind: z.enum(["IN", "OUT"]).describe("IN = clock in, OUT = clock out."), note: z.string().trim().min(1).max(200).optional().describe("Optional note. Omit it to record who made the punch.") }).strict(),
  auditTarget: ({ data }) => ({ targetType: "HrAttendance", targetId: String((data as { attendanceId?: unknown } | null)?.attendanceId ?? "") }),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    if (!(await clockOf({ actor, ctx }, input.employeeId))) throw hrNotFound();
    const r = await clockForEmployeeAs(ctx, await hrOpViewer(actor), { employeeId: input.employeeId, kind: input.kind, note: input.note ?? null });
    return r.ok ? serializeClockFor(r) : r;
  },
});

// ═════════════ คิดผลลงเวลาใหม่ ═════════════
const dayFactsOf = async (c: C, dayId: string) => attendanceDayFacts(c.ctx, await hrOpViewer(c.actor), dayId);
const RECOMPUTE_CODES: Readonly<Record<string, string>> = { [JUDGE_TEXT.rNoPerm]: "FORBIDDEN", [JUDGE_TEXT.rNotFound]: "NOT_FOUND", [JUDGE_TEXT.rOwn]: "SELF_DECISION", [JUDGE_TEXT.rReason]: "INVALID_INPUT", [JUDGE_TEXT.rPaid]: "PAYROLL_APPROVED" };
const recompute = defineHrOp({
  id: "attendance.recompute",
  method: "POST",
  path: "/attendance/days/{dayId}/recompute",
  kind: "write",
  action: "hr.time.decide",
  summary: "Recompute one stored attendance day from the punches, shifts and leave that exist now. Running it again without new data changes nothing (changed=false). Late, worked and overtime minutes can change, and approved overtime of that day is then re-priced; a day whose shift no longer exists is moved or removed. Refused when that month's payroll is already approved or paid (code=PAYROLL_APPROVED). It can change pay, so a person must always confirm. Needs a reason of 3 to 200 characters, stored and never returned.",
  label: "คิดผลลงเวลาใหม่",
  tool: { name: "hr_attendance_recompute", skill: "hr_time" },
  hr: {
    channel: "tool", // การลงเวลา/นาทีที่ตัดสิน = ค่าจ้าง ⇒ ต้องมีคนยืนยัน (มติ 22 ธ.ค.)
    tier: 3,
    risk: { level: "NORMAL", reason: "คิดจากข้อมูลจริงที่มีอยู่ ทำซ้ำได้ผลเดิม และทำไม่ได้เมื่อเงินเดือนของเดือนนั้นอนุมัติแล้ว" },
    personKeys: ["hr.employee.create"],
    private: { none: "การ์ดบอกแค่ว่ามีเหตุผลกี่ตัวอักษร ไม่แสดงเนื้อ" },
    params: { dayId: { description: "Stored attendance day id." } },
    target: async (c) => {
      const f = await dayFactsOf(c, c.params.dayId!);
      if (f?.own && c.actor.kind === "user") throw hrForbidden(JUDGE_TEXT.rOwn, "You cannot recompute your own attendance day.");
      return f ? { ok: true, label: plainText(f.who) } : { ok: false };
    },
    card: async (input, c) => {
      const f = await dayFactsOf(c, c.params.dayId!);
      if (!f) throw hrNotFound();
      return [...f.lines.map(([label, value]) => line([], label, value)), privateLine("reason", "เหตุผลที่คิดผลใหม่", input.reason)];
    },
    basis: async (c) => (await dayFactsOf(c, c.params.dayId!))?.mark ?? "gone",
    doneTh: (d) => ((d as { changed?: boolean }).changed ? "คิดผลลงเวลาใหม่แล้ว — ผลของวันนี้เปลี่ยน" : "คิดผลลงเวลาใหม่แล้ว — ผลเหมือนเดิม"),
  },
  test: TEST,
  input: z.object({ reason: z.string().trim().min(3).max(200).describe("Why the day is recomputed (3 to 200 characters).") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrAttendanceDay", targetId: params.dayId! }),
  async handler({ actor, params, input }) {
    const ctx = ctxOf(actor);
    if (!(await dayFactsOf({ actor, ctx }, params.dayId!))) throw hrNotFound();
    const r = await recomputeAttendanceDay(ctx, await hrOpViewer(actor), { dayId: params.dayId, reason: input.reason });
    return r.ok ? serializeRecompute(r) : { ok: false, code: RECOMPUTE_CODES[r.reason] ?? "REFUSED", reason: r.reason };
  },
});

export const TIME_DECIDE_OPS: HrApiOp[] = [rosterPublish, clockFor, recompute];
