// ops/roster-write.ts — แก้ตารางกะ: สร้างจากแม่แบบ · คัดลอกสัปดาห์ · เพิ่ม · ย้าย/เปลี่ยนกะ · ลบ (ใบ HRAPI-2 · R4–R8)
//   บริการเดียวกับปุ่มบนบอร์ด (roster.ts — ตรวจคีย์ hr.employee.create + สาขาของวันนั้นเองใต้ล็อก) · ไม่รับหมายเหตุ เหมือนบอร์ด (rosterOpCore Q17)
//   🔴 ทุกงานที่นี่ได้แถว "ยังไม่ประกาศ" และไม่แจ้งเตือนใคร — ทีมเห็นเมื่อเผยแพร่ (งานเผยแพร่เป็นคนละ op ใบ HRAPI-3)
//      ยกเว้นลบแถวที่ประกาศแล้ว: หายทันที · ย้าย/ลบ ยกเลิกคำขอสลับกะที่ค้างบนแถวนั้น (มติ Q16)
//   กติกาชั่วโมงทำงาน (checkRules) = เตือน ไม่บล็อก เหมือนหน้าจอ
import { z } from "zod";
import { formatThaiDateFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { hrNotFound } from "../http-errors";
import { change, defineHrOp, HR_DAY, line, type HrApiOp, type HrTargetCtx } from "../op";
import { serializeEntryRemoved, serializeEntryWrite, serializeRosterBulk, serializeRosterCopy } from "../serialize-write";
import { coversUnit, employeeLabel, employeeLite, rosterEntryLite, shiftLite, unitNameFor, type RosterEntryLite } from "../write-lookup";
import { notPossible, writeRefusal, type RefusalTable } from "../write-refusal";
import { addEntry, checkEntryDraft, checkRules, copyWeek, generateFromTemplate, moveEntry, removeEntry, ROSTER_MAX_RANGE_DAYS, ROSTER_TEXT as R } from "../../roster";
import { timeRange } from "../../roster-board-shared";
import { daysBetween, ROSTER_RULE_TEXT, weekStartOf, type RosterRule } from "../../roster-rules";
import { HR_OTHER_BRANCH_TEXT, HR_UNASSIGNED_TEXT } from "../../scope";
import { SETTINGS_TEXT } from "../../settings";
import { addDays, bkkDayKey } from "../../time-rules";

const TEST = "qc-hr-api-2";
const ID = z.string().min(1).max(64);
const SCOPE = "hr.roster.write";
const KEYS = ["hr.employee.create"] as const; // ปุ่มของบอร์ด (roster-board.ts rosterOpCore)
const ctxOf = (a: HrTargetCtx["actor"]) => ({ tenantId: a.tenantId, systemId: a.systemId });
const today = () => bkkDayKey(new Date());

/** นอกสาขา = คำตอบเดียวกับไม่พบ (R6) */
const TABLE: RefusalTable = [
  [R.noPermission, "FORBIDDEN"], [R.employeeNotFound, "NOT_FOUND"], [R.shiftNotFound, "NOT_FOUND"], [R.entryNotFound, "NOT_FOUND"], [HR_OTHER_BRANCH_TEXT, "NOT_FOUND"], [HR_UNASSIGNED_TEXT, "NOT_FOUND"], [SETTINGS_TEXT.otherUnit, "NOT_FOUND"],
  [R.duplicate, "DUPLICATE"], [R.entryChanged, "ENTRY_CHANGED"],
  [R.past, "PAST"], [R.ended, "EMPLOYEE_ENDED"], [R.outOfEmployment, "OUT_OF_EMPLOYMENT"], [R.shiftArchived, "SHIFT_ARCHIVED"], [R.shiftOtherUnit, "SHIFT_OTHER_BRANCH"], [R.sameWeek, "SAME_WEEK"], [R.range, "RANGE"], [R.rangeOrder, "RANGE"], [R.date, "DATE"],
  ["เวลาเริ่มกับเวลาเลิกกะต้องไม่เท่ากัน", "SHIFT_TIMES"],
];
const NF_TEXT: ReadonlySet<string> = new Set([R.employeeNotFound, R.shiftNotFound, R.entryNotFound]);

/** ช่องนี้ลงกะได้ไหมในสายตาผู้กระทำ (ด่านเดียวกับตอนเขียน) — null = ได้ */
async function slotRefusal(c: HrTargetCtx, e: { employeeId: string; date: string; shiftId: string }) {
  const d = await checkEntryDraft(c.ctx, await hrOpViewer(c.actor), e);
  if (d.ok) return null;
  if (d.scope) return { ok: false as const };
  return NF_TEXT.has(d.reason) ? { ok: false as const, gone: true } : notPossible(c, d.reason);
}
const RULE_TH = (w: { rule: string }): string => ROSTER_RULE_TEXT[w.rule as RosterRule] ?? w.rule;
/** คำเตือนของแถวที่เพิ่งเขียน — อ่านไม่ได้ = null (งานเขียนสำเร็จไปแล้ว ห้ามตอบว่าล้ม) */
async function warningsFor(c: Pick<HrTargetCtx, "actor">, entryId: string) {
  try {
    const row = await rosterEntryLite(ctxOf(c.actor), entryId);
    if (!row) return null;
    const r = await checkRules(ctxOf(c.actor), await hrOpViewer(c.actor), { from: row.day, to: row.day });
    return r.ok ? r.warnings.filter((w) => w.entryIds.includes(entryId)) : null;
  } catch {
    return null;
  }
}
const DRAFT_TH = "ยังไม่ประกาศ ทีมเห็นเมื่อเผยแพร่ตารางกะ";
const doneWith = (head: string) => (data: unknown): string => {
  const w = (data as { warnings?: { rule: string }[] | null }).warnings;
  return [`${head} — ${DRAFT_TH}`, w?.length ? `เตือน: ${[...new Set(w.map(RULE_TH))].join(", ")}` : ""].filter(Boolean).join(" · ");
};
const bulkDone = (head: string) => (data: unknown): string => {
  const d = data as { created: number; skipped: number };
  return `${head} ${d.created} กะ${d.skipped ? ` · ข้าม ${d.skipped} วัน` : ""} — ${DRAFT_TH}`;
};

/** สาขาที่เลือกต้องอยู่ในขอบเขตของผู้กระทำ (ไม่รู้จัก = ไม่พบ — ไม่ตกไปเป็น "สร้างได้ 0 กะ" เงียบ ๆ) */
async function unitOk(c: Pick<HrTargetCtx, "actor">, unitId: unknown): Promise<string | null> {
  return typeof unitId === "string" ? unitNameFor(ctxOf(c.actor), await hrOpViewer(c.actor), unitId) : "ทุกสาขาที่ดูแล";
}
const unitLine = async (c: HrTargetCtx, unitId: unknown) => line("unitId", "สาขา", await unitOk(c, unitId));

const UNIT = ID.optional().describe("Only this branch (id from units.list). Default: every branch the actor manages.");
const generateInput = z
  .object({ from: HR_DAY.describe("First day, YYYY-MM-DD (Asia/Bangkok)."), to: HR_DAY.describe(`Last day, at most ${ROSTER_MAX_RANGE_DAYS} days from the first.`), unitId: UNIT })
  .strict()
  .superRefine((v, x) => {
    if (v.from > v.to) x.addIssue({ code: "custom", path: ["to"], message: R.rangeOrder });
    else if (daysBetween(v.from, v.to) + 1 > ROSTER_MAX_RANGE_DAYS) x.addIssue({ code: "custom", path: ["to"], message: R.range });
  });
const rosterGenerate = defineHrOp({
  id: "roster.generate",
  method: "POST",
  path: "/roster/generate",
  kind: "write",
  action: SCOPE,
  summary: "Fill the roster from each employee's weekly schedule for a date range (at most 31 days). Days that already have an entry, closed holidays, past days and days with no matching shift are skipped and counted in skippedBy. New entries are unpublished: staff see them only after the roster is published.",
  label: "สร้างตารางกะจากแม่แบบ",
  tool: { name: "hr_roster_generate", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: KEYS,
    target: async (c) => {
      if (!(await unitOk(c, c.input.unitId))) return { ok: false };
      if (String(c.input.to) < today()) return notPossible(c, R.past);
      return { ok: true, label: "ตารางกะ" };
    },
    card: async (i, c) => [line("from", "ตั้งแต่", formatThaiDateFull(String(i.from))), line("to", "ถึง", formatThaiDateFull(String(i.to))), await unitLine(c, i.unitId)],
    doneTh: bulkDone("สร้างแล้ว"),
  },
  test: TEST,
  input: generateInput,
  async handler({ actor, input }) {
    if (!(await unitOk({ actor }, input.unitId))) throw hrNotFound();
    const r = await generateFromTemplate(ctxOf(actor), await hrOpViewer(actor), { from: input.from, to: input.to, unitId: input.unitId ?? null });
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeRosterBulk(r);
  },
});

const weekTh = (day: unknown): string => {
  const m = weekStartOf(String(day));
  return `${formatThaiDateFull(m)} ถึง ${formatThaiDateFull(addDays(m, 6))}`;
};
const copyInput = z
  .object({ fromWeek: HR_DAY.describe("Any day of the week to copy from (Monday to Sunday weeks)."), toWeek: HR_DAY.describe("Any day of the week to copy into."), unitId: UNIT })
  .strict()
  .superRefine((v, x) => {
    if (weekStartOf(v.fromWeek) === weekStartOf(v.toWeek)) x.addIssue({ code: "custom", path: ["toWeek"], message: R.sameWeek });
  });
const rosterCopyWeek = defineHrOp({
  id: "roster.copyWeek",
  method: "POST",
  path: "/roster/copy-week",
  kind: "write",
  action: SCOPE,
  summary: "Copy one week of the roster (Monday to Sunday) into another week. Days that already have an entry, past days, closed holidays, ended employees and archived shifts are skipped and counted in skippedBy. The copies are unpublished. warnings lists copies on a holiday or an approved leave.",
  label: "คัดลอกตารางกะทั้งสัปดาห์",
  tool: { name: "hr_roster_copy_week", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: KEYS,
    target: async (c) => {
      if (!(await unitOk(c, c.input.unitId))) return { ok: false };
      if (addDays(weekStartOf(String(c.input.toWeek)), 6) < today()) return notPossible(c, R.past);
      return { ok: true, label: "ตารางกะ" };
    },
    card: async (i, c) => [line("fromWeek", "จากสัปดาห์", weekTh(i.fromWeek)), line("toWeek", "ไปสัปดาห์", weekTh(i.toWeek)), await unitLine(c, i.unitId)],
    doneTh: bulkDone("คัดลอกแล้ว"),
  },
  test: TEST,
  input: copyInput,
  async handler({ actor, input }) {
    if (!(await unitOk({ actor }, input.unitId))) throw hrNotFound();
    const r = await copyWeek(ctxOf(actor), await hrOpViewer(actor), { fromWeek: input.fromWeek, toWeek: input.toWeek, unitId: input.unitId ?? null });
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeRosterCopy(r);
  },
});

const entryAudit = ({ data }: { data: unknown }) => {
  const id = data && typeof data === "object" ? (data as { id?: unknown }).id : null;
  return typeof id === "string" ? { targetType: "HrRosterEntry", targetId: id } : null;
};
const MIN = z.number().int().min(0).max(1440);
const createInput = z
  .object({
    employeeId: ID.describe("Employee id."),
    date: HR_DAY.describe("Work day, YYYY-MM-DD (Asia/Bangkok), today or later."),
    shiftId: ID.describe("Shift id (from shifts.list): a shop-wide shift or one of the employee's branch on that day."),
    startMin: MIN.optional().describe("Own start time in minutes after midnight. Send with endMin; default: the shift's times."),
    endMin: MIN.optional().describe("Own end time in minutes after midnight. Smaller than startMin means the next day."),
  })
  .strict()
  .superRefine((v, x) => {
    if ((v.startMin === undefined) !== (v.endMin === undefined)) x.addIssue({ code: "custom", path: [v.startMin === undefined ? "startMin" : "endMin"], message: "ระบุเวลาเริ่มและเวลาเลิกคู่กัน" });
  });
const entriesCreate = defineHrOp({
  id: "rosterEntries.create",
  method: "POST",
  path: "/roster/entries",
  kind: "write",
  action: SCOPE,
  summary: "Add one shift for one employee on one day. The entry is unpublished until the roster is published. Working-hour rules only warn (warnings), they do not block. The same shift twice on one day is refused.",
  label: "เพิ่มกะให้พนักงาน",
  tool: { name: "hr_roster_entries_create", skill: "hr_time", hint: "One shift per call. For many empty slots of one week a person can use hr_draft_roster instead." },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: KEYS,
    target: async (c) => {
      const no = await slotRefusal(c, { employeeId: String(c.input.employeeId), date: String(c.input.date), shiftId: String(c.input.shiftId) });
      return no ?? { ok: true, label: employeeLabel(await employeeLite(c.ctx, String(c.input.employeeId))) };
    },
    card: async (i, c) => {
      const s = await shiftLite(c.ctx, String(i.shiftId));
      const own = typeof i.startMin === "number" && typeof i.endMin === "number";
      return [
        line("employeeId", "พนักงาน", employeeLabel(await employeeLite(c.ctx, String(i.employeeId)))),
        line("date", "วันที่", formatThaiDateFull(String(i.date))),
        line("shiftId", "กะ", s ? `${s.name} (${timeRange(s.startMin, s.endMin)})` : "ไม่พบ"),
        line(["startMin", "endMin"], "เวลา", own ? `${timeRange(i.startMin as number, i.endMin as number)} (กำหนดเอง)` : "ตามกะ"),
      ];
    },
    doneTh: doneWith("เพิ่มกะแล้ว"),
  },
  test: TEST,
  input: createInput,
  auditTarget: entryAudit,
  async handler({ actor, input }) {
    const times = input.startMin !== undefined && input.endMin !== undefined ? { startMin: input.startMin, endMin: input.endMin } : {};
    const r = await addEntry(ctxOf(actor), await hrOpViewer(actor), { employeeId: input.employeeId, date: input.date, shiftId: input.shiftId, ...times });
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeEntryWrite(r.id, await warningsFor({ actor }, r.id));
  },
});

// ── ย้าย / ลบ: คนกดเห็นแถว ณ ตอนเสนอ ⇒ แถวเปลี่ยนไปแล้ว = ข้อมูลเก่า ไม่เขียน (basis) ──
const entryBasis = async (c: HrTargetCtx): Promise<string> => {
  const e = await rosterEntryLite(c.ctx, c.params.entryId ?? "");
  return e ? [e.employeeId, e.day, e.shiftId, e.unitId, e.startMin, e.endMin, e.published, e.openSwaps].join("|") : "gone";
};
const entryLabel = (e: RosterEntryLite): string => `${employeeLabel(e.employee)} · ${formatThaiDateFull(e.day)} · ${e.shift.name} ${timeRange(e.startMin, e.endMin)}`;
/** แถวที่ผู้กระทำแก้ได้ (สาขาของแถว · ไม่ย้อนหลัง) */
async function ownEntry(c: HrTargetCtx) {
  const e = await rosterEntryLite(c.ctx, c.params.entryId ?? "");
  if (!e) return { no: { ok: false as const, gone: true } };
  if (!coversUnit(await hrOpViewer(c.actor), e.unitId)) return { no: { ok: false as const } };
  return e.day < today() ? { no: notPossible(c, R.past) } : { e };
}
const stateLines = (e: RosterEntryLite | null, removing: boolean) => [
  line([], "สถานะ", !e?.publishedAt ? "ยังไม่ประกาศ" : removing ? "ประกาศแล้ว — ลบแล้วหายจากตารางของพนักงานทันที" : "ประกาศแล้ว — หลังแก้ต้องเผยแพร่ใหม่"),
  ...(e?.openSwaps ? [line([], "คำขอสลับกะที่ค้าง", `${e.openSwaps} คำขอ จะถูกยกเลิกไปด้วย`)] : []),
];
const ENTRY_PARAM = { entryId: { type: "string", description: "Roster entry id (from hr_roster_list or the answer of hr_roster_entries_create)." } };

const updateInput = z
  .object({
    employeeId: ID.optional().describe("Give the shift to this employee."),
    date: HR_DAY.optional().describe("Move to this day, YYYY-MM-DD, today or later."),
    shiftId: ID.optional().describe("Change to this shift (its times replace the entry's times)."),
  })
  .strict()
  .superRefine((v, x) => {
    if (!v.employeeId && !v.date && !v.shiftId) x.addIssue({ code: "custom", path: [], message: "ระบุอย่างน้อยหนึ่งอย่าง: พนักงาน วันที่ หรือกะ" });
  });
const entriesUpdate = defineHrOp({
  id: "rosterEntries.update",
  method: "PATCH",
  path: "/roster/entries/{entryId}",
  kind: "write",
  action: SCOPE,
  summary: "Move a roster entry to another day or employee, or change its shift. Send at least one field. The entry becomes unpublished until the roster is published again, and open swap requests on it are cancelled. Past entries cannot be moved.",
  label: "ย้ายหรือเปลี่ยนกะ",
  tool: { name: "hr_roster_entries_update", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: KEYS,
    params: ENTRY_PARAM,
    basis: entryBasis,
    target: async (c) => {
      const { e, no } = await ownEntry(c);
      if (!e) return no;
      const refused = await slotRefusal(c, { employeeId: String(c.input.employeeId ?? e.employeeId), date: String(c.input.date ?? e.day), shiftId: String(c.input.shiftId ?? e.shiftId) });
      return refused ?? { ok: true, label: entryLabel(e) };
    },
    card: async (i, c) => {
      const e = await rosterEntryLite(c.ctx, c.params.entryId ?? "");
      const s = i.shiftId ? await shiftLite(c.ctx, String(i.shiftId)) : null;
      return [
        ...(i.employeeId ? [change("employeeId", "พนักงาน", employeeLabel(e?.employee), employeeLabel(await employeeLite(c.ctx, String(i.employeeId))))] : []),
        ...(i.date ? [change("date", "วันที่", formatThaiDateFull(e?.day ?? ""), formatThaiDateFull(String(i.date)))] : []),
        ...(i.shiftId ? [change("shiftId", "กะ", e?.shift.name, s ? `${s.name} (${timeRange(s.startMin, s.endMin)})` : "ไม่พบ")] : []),
        ...stateLines(e, false),
      ];
    },
    doneTh: doneWith("แก้กะแล้ว"),
  },
  test: TEST,
  input: updateInput,
  auditTarget: entryAudit,
  async handler({ actor, input, params }) {
    const r = await moveEntry(ctxOf(actor), await hrOpViewer(actor), params.entryId ?? "", { ...(input.date ? { date: input.date } : {}), ...(input.shiftId ? { shiftId: input.shiftId } : {}), ...(input.employeeId ? { employeeId: input.employeeId } : {}) });
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeEntryWrite(r.id, await warningsFor({ actor }, r.id));
  },
});

const entriesDelete = defineHrOp({
  id: "rosterEntries.delete",
  method: "DELETE",
  path: "/roster/entries/{entryId}",
  kind: "write",
  action: SCOPE,
  summary: "Remove one roster entry (today or later). A published entry disappears from the employee's roster at once, without a notification. Open swap requests on it are cancelled. Send Content-Type: application/json with an empty body {}.",
  label: "ลบกะออกจากตาราง",
  tool: { name: "hr_roster_entries_delete", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: KEYS,
    params: ENTRY_PARAM,
    basis: entryBasis,
    target: async (c) => {
      const { e, no } = await ownEntry(c);
      return e ? { ok: true, label: entryLabel(e) } : no;
    },
    card: async (_i, c) => stateLines(await rosterEntryLite(c.ctx, c.params.entryId ?? ""), true),
    doneTh: "ลบกะแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: entryAudit,
  async handler({ actor, params }) {
    const id = params.entryId ?? "";
    const r = await removeEntry(ctxOf(actor), await hrOpViewer(actor), id);
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeEntryRemoved(id);
  },
});

export const ROSTER_WRITE_OPS: HrApiOp[] = [rosterGenerate, rosterCopyWeek, entriesCreate, entriesUpdate, entriesDelete];
