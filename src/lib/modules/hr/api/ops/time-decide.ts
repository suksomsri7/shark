// ops/time-decide.ts — งานของผู้จัดตาราง/ผู้ดูแลเวลา (ใบ HRAPI-3 · inventory R9 A8 A12): เผยแพร่ตารางกะ · ลงเวลาแทนพนักงาน · คิดผลลงเวลาใหม่
//   บริการเดียวกับปุ่มบนจอ: rosterOpCore("publish") · clockForEmployeeAs · recomputeAttendanceDay
//   🔴 ลงเวลาแทน: ไม่มีช่องเวลา/พิกัด/อุปกรณ์/รูป — เวลา = นาทีที่เสนอ (การ์ดแสดง · ใช้ได้ 15 นาที) · จอหน้าร้าน/PIN/GPS ไม่มีทาง API (มติ R3)
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { evaluate } from "@/lib/core/rbac";
import { formatThaiDateFull, formatThaiTime } from "@/lib/ui/date";
import { plainText } from "../../ai-rules";
import { clockForEmployeeAs } from "../../attendance-gated";
import { attendanceDayFacts, CLOCK_FOR_MINUTES, clockForFacts, PUNCH_TH, rosterPublishFacts } from "../../decision-view";
import { memberOfViewer } from "../../gated-common";
import { JUDGE_TEXT, recomputeAttendanceDay } from "../../judge";
import { rosterOpCore } from "../../roster-board";
import { ROSTER_MSG, type RosterMsgCode } from "../../roster-board-shared";
import { hrExpected, hrOpViewer } from "../actor";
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
const rosterPublish = defineHrOp({
  id: "roster.publish",
  method: "POST",
  path: "/roster/publish",
  kind: "write",
  action: "hr.roster.write",
  summary: "Publish the draft shifts of a date range (at most 31 days; the app publishes one week, Monday to Sunday) for one branch or, without unitId, for every branch of the acting person. Everything unpublished in that range is published together or not at all. The affected employees are notified (app and LINE) exactly as when the button in the app is pressed. published=0 when there was nothing new. Published shifts decide late, absent and day-off results and how many days a waiting leave counts, so a person must always confirm.",
  label: "เผยแพร่ตารางกะ",
  tool: { name: "hr_roster_publish", skill: "hr_time", hint: "Use Monday to Sunday of the week the user means." },
  hr: {
    channel: "tool", // กะที่ประกาศแล้ว = สาย/ขาด/วันหยุด + จำนวนวันลา (ค่าจ้างของงวดที่ยังไม่อนุมัติ) แม้เป็นสัปดาห์หน้า ⇒ ต้องมีคนยืนยันเสมอ (มติ B1)
    tier: 3,
    risk: { level: "NORMAL", reason: "แก้หรือลบกะที่ประกาศแล้วได้ที่หน้าตารางกะ จนกว่าเงินเดือนของเดือนนั้นจะอนุมัติ" },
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
        line([], "มีผลทันที", "คิดสาย ขาด วันหยุดด้วยกะเหล่านี้ และนับจำนวนวันของใบลาที่รออนุมัติใหม่ตามกะ (มีผลกับค่าจ้าง)"),
        line([], "คนที่ใช้ตารางประจำ", f.firstShift ? `${f.firstShift} คนได้กะแรกของสัปดาห์ — วันอื่นในสัปดาห์นั้นที่ไม่มีกะจะกลายเป็นวันหยุด` : "ไม่มีคนที่ได้กะแรกของสัปดาห์"),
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
    const f = await publishFacts({ actor, ctx: ctxOf(actor) }, input);
    if (typeof f === "string") throw hrUnprocessable(f);
    if (!f) throw hrNotFound();
    const v = await hrOpViewer(actor);
    const r = await rosterOpCore({ user: { id: v.userId }, active: { tenantId: actor.tenantId, role: v.role, unitAccess: v.unitAccess, permissions: v.permissions } }, { kind: "publish", systemId: actor.systemId, from: input.from, to: input.to, unitId: input.unitId ?? null });
    return r.ok ? serializePublish(input, r.published) : { ok: false, code: PUBLISH_CODES[r.code] ?? "REFUSED", reason: ROSTER_MSG[r.code] };
  },
});

// ═════════════ ลงเวลาแทน ═════════════
/**
 * เวลาที่บันทึก = นาทีที่เสนอ (ตามการ์ด) ไม่ใช่เวลาที่กด: ตอนเสนอตรึงไว้ต่อคำขอ → เก็บใน basis → ตอนกดหยิบจากข้อเสนอ · เก่าเกิน CLOCK_FOR_MINUTES = ไม่บันทึก
 */
const PROPOSED_AT = new WeakMap<ApiActor, string>();
function clockAt(actor: ApiActor): Date {
  if (actor.kind !== "user") {
    if (!PROPOSED_AT.has(actor)) PROPOSED_AT.set(actor, new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString());
    return new Date(PROPOSED_AT.get(actor)!);
  }
  const at = new Date(String(hrExpected<{ at: string }>(actor).at));
  const age = Date.now() - at.getTime();
  if (!(age >= 0 && age <= CLOCK_FOR_MINUTES * 60_000)) throw hrStateConflict(`การ์ดลงเวลานี้หมดอายุแล้ว (ใช้ได้ ${CLOCK_FOR_MINUTES} นาทีหลังเสนอ) — ไม่ได้บันทึก เสนอใหม่ หรือยื่นแก้เวลาถ้าเลยเวลาจริงไปแล้ว`);
  return at;
}
const clockOf = async (c: C, input: { employeeId?: unknown; kind?: unknown }, at: Date) => clockForFacts(c.ctx, await hrOpViewer(c.actor), String(input.employeeId), at, String(input.kind ?? ""));
/** ลงเวลาให้ตัวเองผ่านผู้ช่วยไม่ได้ (ข้าม PIN/GPS/จอหน้าร้าน) — เว้นเจ้าของร้าน */
async function notOwnClock(actor: ApiActor, own: boolean): Promise<void> {
  if (own && (await hrOpViewer(actor)).role !== "OWNER") throw hrForbidden("ลงเวลาให้ตัวเองทางนี้ไม่ได้ — ลงที่จอหน้าร้านหรือในแอปของคุณ หรือให้ผู้จัดการคนอื่นกดยืนยัน", "You cannot clock yourself in or out this way. Another manager must confirm.");
}
const clockFor = defineHrOp({
  id: "attendance.clockFor",
  method: "POST",
  path: "/attendance/punches",
  kind: "write",
  action: "hr.time.write",
  summary: "A manager records an employee's clock-in or clock-out. The time is the server time at the moment of the proposal, shown on the card; it cannot be sent (to fix a past time, file a time correction). The person has 15 minutes to confirm, then nothing is recorded. A person cannot confirm their own clocking unless they are the shop owner. A repeat within 60 seconds returns the first punch with deduped=true. The punch is marked as made by a manager, with a note naming the acting person (whoever confirms it in the app). It can change pay, so a person must always confirm. No location, device or photo is accepted.",
  label: "ลงเวลาแทนพนักงาน",
  tool: { name: "hr_attendance_clock_for", skill: "hr_time", hint: "Only for now: tell the user to confirm within 15 minutes; for a forgotten punch in the past use a time correction." },
  hr: {
    channel: "tool", // การลงเวลา/นาทีที่ตัดสิน = ค่าจ้าง ⇒ ต้องมีคนยืนยัน (มติ 22 ธ.ค.)
    tier: 3,
    risk: { level: "NORMAL", reason: "แก้กลับได้ด้วยคำขอแก้เวลา จนกว่าเงินเดือนของเดือนนั้นจะอนุมัติ" },
    private: true, // หมายเหตุ + เวลาทำงานของคน
    personKeys: ["hr.attendance.clock"],
    personGate: (v) => evaluate(memberOfViewer(v), { module: "hr", action: "hr.employee.create" }), // หน้าจอบังคับทั้งสองคีย์
    target: async (c) => {
      const f = await clockOf(c, c.input, new Date());
      if (!f) return { ok: false };
      if (c.actor.kind !== "apikey") await notOwnClock(c.actor, f.own);
      return { ok: true, label: plainText(f.who) };
    },
    card: async (input, c) => {
      const f = await clockOf(c, input, clockAt(c.actor));
      if (!f) throw hrNotFound();
      return [
        line("employeeId", "พนักงาน", f.who),
        line("kind", "ลงเวลา", PUNCH_TH[String(input.kind)]),
        ...f.lines.map(([label, value]) => line([], label, value)),
        ...(input.note === undefined ? [] : [privateLine("note", "หมายเหตุ", input.note)]),
      ];
    },
    basis: async (c) => {
      const at = clockAt(c.actor);
      return { at: at.toISOString(), mark: (await clockOf(c, c.input, at))?.mark ?? "gone" };
    },
    expect: ["at"],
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
    const at = clockAt(actor);
    const f = await clockOf({ actor, ctx }, input, at);
    if (!f) throw hrNotFound();
    await notOwnClock(actor, f.own);
    const r = await clockForEmployeeAs(ctx, await hrOpViewer(actor), { employeeId: input.employeeId, kind: input.kind, note: input.note ?? null }, { at });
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
    private: true, // เหตุผล + ผลของวันนั้น (ลา/ขาด)
    params: { dayId: { description: "Stored attendance day id: dayId of a slot in hr_attendance_month, or dayIds in hr_attendance_recompute_needed." } },
    target: async (c) => {
      const f = await dayFactsOf(c, c.params.dayId!);
      if (f?.own && c.actor.kind === "user") throw hrForbidden(JUDGE_TEXT.rOwn, "You cannot recompute your own attendance day.");
      return f ? { ok: true, label: plainText(f.who) } : { ok: false };
    },
    card: async (input, c) => {
      const f = await dayFactsOf(c, c.params.dayId!);
      if (!f) throw hrNotFound();
      if (f.next.state === "refused") throw hrStateConflict(f.next.reason);
      if (f.next.state === "unchanged") throw hrStateConflict("คิดใหม่แล้วได้ผลเหมือนเดิม — ไม่มีอะไรให้ทำ");
      return [...f.lines.map(([label, value]) => line([], label, value)), privateLine("reason", "เหตุผลที่คิดผลใหม่", input.reason)];
    },
    basis: async (c) => (await dayFactsOf(c, c.params.dayId!))?.mark ?? "gone",
    doneTh: (d) => { const r = d as { changed?: boolean; removed?: boolean }; return r.removed ? "คิดผลลงเวลาใหม่แล้ว — แถวผลของวันนั้นถูกลบ เพราะไม่มีกะหรือรอบงานรองรับแล้ว" : r.changed ? "คิดผลลงเวลาใหม่แล้ว — ผลของวันนั้นเปลี่ยน" : "คิดผลลงเวลาใหม่แล้ว — ผลเหมือนเดิม"; },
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
