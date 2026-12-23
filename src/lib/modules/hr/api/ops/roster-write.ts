// ops/roster-write.ts — แก้ตารางกะ: สร้างจากแม่แบบ · คัดลอกสัปดาห์ · เพิ่ม · ย้าย/เปลี่ยนกะ · ลบ (ใบ HRAPI-2 · R4–R8)
//   บริการเดียวกับปุ่มบนบอร์ด (roster.ts — ตรวจคีย์ hr.employee.create + สาขาของวันนั้นเองใต้ล็อก) · ไม่รับหมายเหตุ เหมือนบอร์ด (rosterOpCore Q17)
//   แถวใหม่ (สร้าง/คัดลอก/เพิ่ม) = "ยังไม่ประกาศ" ไม่มีใครเห็น ไม่มีผลกับเวลาทำงานจนกว่าจะเผยแพร่
//   🔴 แถวที่เคยประกาศ (`publishedAt`): ย้าย/ลบ = พนักงานเห็นทันที และตัวตัดสินเวลา (judge.ts ใช้ publishedAt) คิดสาย/ขาด/วันหยุดด้วยค่าใหม่ทันที = ค่าจ้าง
//      ⇒ คีย์ยิง REST ตรง = 403 human_confirmation_required (มติผู้คุม HRAPI-24-FIX B1) · ทางเครื่องมือมีคนกดเสมอ การ์ดบอกผลจริง
//   ย้าย/ลบ ยกเลิกคำขอสลับกะที่ค้างบนแถวนั้น (มติ Q16)
//   กติกาชั่วโมงทำงาน (checkRules) = เตือน ไม่บล็อก เหมือนหน้าจอ
import { z } from "zod";
import { formatThaiDateFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { hrConfirmFirst, hrNotFound, hrUnprocessable } from "../http-errors";
import { punchesOnEntry } from "../../decision-view";
import { change, defineHrOp, HR_DAY, HR_ID, line, typed, type HrApiOp, type HrTargetCtx } from "../op";
import { serializeEntryRemoved, serializeEntryWrite, serializeRosterBulk, serializeRosterCopy } from "../serialize-write";
import { coversUnit, employeeLabel, employeeLite, rosterEntryLite, shiftLite, unitNameFor, unitOnDay, type RosterEntryLite } from "../write-lookup";
import { notPossible, writeRefusal, type RefusalTable } from "../write-refusal";
import { addEntry, checkEntryDraft, checkRules, copyWeek, generateFromTemplate, moveEntry, removeEntry, ROSTER_MAX_RANGE_DAYS, ROSTER_TEXT as R } from "../../roster";
import { timeRange } from "../../roster-board-shared";
import { daysBetween, ROSTER_RULE_TEXT, weekStartOf, type RosterRule } from "../../roster-rules";
import { createHash } from "node:crypto";
import { HR_OTHER_BRANCH_TEXT, HR_UNASSIGNED_TEXT, unitNamesOf } from "../../scope";
import { SETTINGS_TEXT } from "../../settings";
import { addDays, bkkDayKey } from "../../time-rules";

const TEST = "qc-hr-api-2";
const ID = HR_ID;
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
/** คีย์ที่อ่านใบลาไม่ได้ ไม่รู้จากคำเตือนว่าใครลา — คำตอบบอก `leaveChecked: false` เหมือนกันทุกครั้ง (NOTE 7) */
const mayReadLeave = (a: HrTargetCtx["actor"]): boolean => a.kind !== "apikey" || a.can("hr.leave.read");
const seen = <T extends { rule: string }>(a: HrTargetCtx["actor"], ws: readonly T[]): T[] => ws.filter((w) => w.rule !== "ON_LEAVE" || mayReadLeave(a));
/** คำเตือนของแถวที่เพิ่งเขียน — อ่านไม่ได้ = null (งานเขียนสำเร็จไปแล้ว ห้ามตอบว่าล้ม) */
async function warningsFor(c: Pick<HrTargetCtx, "actor">, entryId: string) {
  try {
    const row = await rosterEntryLite(ctxOf(c.actor), entryId);
    if (!row) return null;
    const r = await checkRules(ctxOf(c.actor), await hrOpViewer(c.actor), { from: row.day, to: row.day });
    return r.ok ? seen(c.actor, r.warnings.filter((w) => w.entryIds.includes(entryId))) : null;
  } catch {
    return null;
  }
}
const DRAFT_TH = "ยังไม่ประกาศ ทีมเห็นเมื่อเผยแพร่ตารางกะ";
const LIVE_TH = "กะนี้ประกาศไปแล้ว พนักงานเห็นทันทีโดยไม่มีการแจ้งเตือน และมีผลกับการคิดเวลาทำงานทันที";
const doneWith = (head: string) => (data: unknown): string => {
  const { warnings: w, liveNow } = data as { warnings?: { rule: string }[] | null; liveNow?: boolean };
  return [`${head} — ${liveNow ? LIVE_TH : DRAFT_TH}`, w?.length ? `เตือน: ${[...new Set(w.map(RULE_TH))].join(", ")}` : ""].filter(Boolean).join(" · ");
};
const bulkDone = (head: string) => (data: unknown): string => {
  const d = data as { created: number; skipped: number };
  return `${head} ${d.created} กะ${d.skipped ? ` · ข้าม ${d.skipped} วัน` : ""} — ${DRAFT_TH}`;
};

/** สาขาที่เลือกต้องอยู่ในขอบเขตของผู้กระทำ (ไม่รู้จัก = ไม่พบ — ไม่ตกไปเป็น "สร้างได้ 0 กะ" เงียบ ๆ) */
async function unitOk(c: Pick<HrTargetCtx, "actor">, unitId: unknown): Promise<string | null> {
  return typeof unitId === "string" ? unitNameFor(ctxOf(c.actor), await hrOpViewer(c.actor), unitId) : "ทุกสาขาที่ดูแล";
}
const unitLine = async (c: HrTargetCtx, unitId: unknown) => line("unitId", "สาขา", typeof unitId === "string" ? typed(await unitOk(c, unitId)) : "ทุกสาขาที่ดูแล");

/** จำนวนที่จะเกิดจริง (บริการตัวเดียวกัน แบบนับอย่างเดียว) — ขึ้นการ์ดและเป็น basis: ต้นทาง/ปลายทาง/กะเปลี่ยนหลังเสนอ = ไม่เขียน */
type Bulk = Awaited<ReturnType<typeof generateFromTemplate>>;
const bulkBasis = (r: Bulk): string => (r.ok ? createHash("sha256").update(JSON.stringify([r.plan, r.skipped])).digest("hex") : `refused:${r.reason}`);
const SKIP_TH: Readonly<Record<string, string>> = { EXISTS: "มีกะอยู่แล้ว", PAST: "วันที่ผ่านไปแล้ว", HOLIDAY: "วันหยุดร้านปิด", NO_SHIFT: "ไม่มีกะที่เวลาตรงกับตารางประจำ", SHIFT_ARCHIVED: "กะเลิกใช้แล้ว", ENDED: "พ้นสภาพ", OUT_OF_EMPLOYMENT: "นอกช่วงการจ้าง" };
function bulkLines(r: Bulk) {
  if (!r.ok) throw hrUnprocessable(r.reason);
  const by = new Map<string, number>();
  for (const s of r.skipped) by.set(s.reason, (by.get(s.reason) ?? 0) + 1);
  const people = new Set(r.plan.map((p) => p.split("|")[0])).size;
  return [
    line([], "จำนวน", r.created ? `${r.created} กะ ของพนักงาน ${people} คน` : "0 กะ — ไม่มีกะให้สร้าง กดแล้วไม่มีอะไรเปลี่ยน"),
    ...(by.size ? [line([], "ข้าม", `${r.skipped.length} รายการ (${[...by].map(([k, n]) => `${SKIP_TH[k] ?? k} ${n}`).join(" · ")})`)] : []),
  ];
}
const genInput = (i: Record<string, unknown>) => ({ from: String(i.from), to: String(i.to), unitId: typeof i.unitId === "string" ? i.unitId : null });
const cpInput = (i: Record<string, unknown>) => ({ fromWeek: String(i.fromWeek), toWeek: String(i.toWeek), unitId: typeof i.unitId === "string" ? i.unitId : null });
const planGenerate = async (c: HrTargetCtx) => generateFromTemplate(c.ctx, await hrOpViewer(c.actor), genInput(c.input), { dryRun: true });
const planCopy = async (c: HrTargetCtx) => copyWeek(c.ctx, await hrOpViewer(c.actor), cpInput(c.input), { dryRun: true });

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
  summary: "Fill the roster from each employee's weekly schedule for a date range (at most 31 days). Days that already have an entry, closed holidays, past days and days with no matching shift are skipped and counted in skippedBy. New entries are unpublished: staff see them only after the roster is published. entryIds lists the entries created (at most 2,000, else entryIdsTruncated: true), so they can be moved or deleted again.",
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
    card: async (i, c) => [line("from", "ตั้งแต่", formatThaiDateFull(String(i.from))), line("to", "ถึง", formatThaiDateFull(String(i.to))), await unitLine(c, i.unitId), ...bulkLines(await planGenerate(c))],
    basis: async (c) => bulkBasis(await planGenerate(c)),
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
  summary: "Copy one week of the roster (Monday to Sunday) into another week. Days that already have an entry, past days, closed holidays, ended employees and archived shifts are skipped and counted in skippedBy. The copies are unpublished. warnings lists copies on a holiday or an approved leave (leaveChecked: false = this key cannot read leave, so leave is not mentioned). entryIds lists the entries created (at most 2,000).",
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
    card: async (i, c) => [line("fromWeek", "จากสัปดาห์", weekTh(i.fromWeek)), line("toWeek", "ไปสัปดาห์", weekTh(i.toWeek)), await unitLine(c, i.unitId), ...bulkLines(await planCopy(c))],
    basis: async (c) => bulkBasis(await planCopy(c)),
    doneTh: bulkDone("คัดลอกแล้ว"),
  },
  test: TEST,
  input: copyInput,
  async handler({ actor, input }) {
    if (!(await unitOk({ actor }, input.unitId))) throw hrNotFound();
    const r = await copyWeek(ctxOf(actor), await hrOpViewer(actor), { fromWeek: input.fromWeek, toWeek: input.toWeek, unitId: input.unitId ?? null });
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeRosterCopy({ ...r, warnings: seen(actor, r.warnings) }, mayReadLeave(actor));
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
/** สิ่งที่จะถูกคัดลอกลงแถวจากกะ + สาขาของวันปลายทาง */
async function slotBasis(c: HrTargetCtx, employeeId: string, day: string, shiftId: string): Promise<string> {
  const s = await shiftLite(c.ctx, shiftId);
  return JSON.stringify([s ? [s.id, s.startMin, s.endMin, s.breakMin, s.crossesMidnight, s.active, s.unitId] : null, await unitOnDay(c.ctx, employeeId, day)]);
}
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
        line("shiftId", "กะ", s ? `${typed(s.name)} (${timeRange(s.startMin, s.endMin)})` : "ไม่พบ"),
        line(["startMin", "endMin"], "เวลา", own ? `${timeRange(i.startMin as number, i.endMin as number)} (กำหนดเอง)` : "ตามกะ"),
      ];
    },
    // เวลา/พัก/สถานะของกะ และสาขาของวันนั้น ถูกแก้หลังเสนอ = สิ่งที่จะเขียนไม่ตรงการ์ด
    basis: async (c) => slotBasis(c, String(c.input.employeeId), String(c.input.date), String(c.input.shiftId)),
    doneTh: doneWith("เพิ่มกะแล้ว"),
  },
  test: TEST,
  input: createInput,
  auditTarget: entryAudit,
  async handler({ actor, input }) {
    const times = input.startMin !== undefined && input.endMin !== undefined ? { startMin: input.startMin, endMin: input.endMin } : {};
    const r = await addEntry(ctxOf(actor), await hrOpViewer(actor), { employeeId: input.employeeId, date: input.date, shiftId: input.shiftId, ...times });
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeEntryWrite(r.id, await warningsFor({ actor }, r.id), { liveNow: false, leaveChecked: mayReadLeave(actor) });
  },
});

// ── ย้าย / ลบ: คนกดเห็นแถว ณ ตอนเสนอ ⇒ แถวเปลี่ยนไปแล้ว = ข้อมูลเก่า ไม่เขียน (basis) ──
const entryBasis = async (c: HrTargetCtx): Promise<string> => {
  const e = await rosterEntryLite(c.ctx, c.params.entryId ?? "");
  return e ? [e.employeeId, e.day, e.shiftId, e.unitId, e.startMin, e.endMin, e.published, !!e.publishedAt, e.openSwaps, await punchesOnEntry(c.ctx, e.id)].join("|") : "gone";
};
type Move = { employeeId: string; day: string; shiftId: string };
const moveOf = (i: Record<string, unknown>, e: RosterEntryLite): Move => ({ employeeId: String(i.employeeId ?? e.employeeId), day: String(i.date ?? e.day), shiftId: String(i.shiftId ?? e.shiftId) });
const updateBasis = async (c: HrTargetCtx): Promise<string> => {
  const e = await rosterEntryLite(c.ctx, c.params.entryId ?? "");
  if (!e) return "gone";
  const m = moveOf(c.input, e);
  return `${await entryBasis(c)}|${await slotBasis(c, m.employeeId, m.day, m.shiftId)}`;
};
/** คีย์ยิง REST กับแถวที่ประกาศแล้ว = 403 (ก่อนเขียน) · คืนว่าแถวนี้พนักงานเห็นอยู่ไหม — บริการตรวจซ้ำใต้ล็อกด้วย `draftOnly` */
async function liveEntry(actor: HrTargetCtx["actor"], id: string, tool: string): Promise<boolean> {
  const live = !!(await rosterEntryLite(ctxOf(actor), id))?.publishedAt;
  if (live && actor.kind === "apikey") throw publishedHuman(tool);
  return live;
}
const publishedHuman = (tool: string) => hrConfirmFirst(tool, "กะนี้ประกาศแล้ว การแก้หรือลบมีผลกับการคิดเวลาทำงาน (ค่าจ้าง) ทันที", "This entry was already published, so changing or removing it affects attendance and pay at once.");
const entryLabel = (e: RosterEntryLite): string => `${employeeLabel(e.employee)} · ${formatThaiDateFull(e.day)} · ${typed(e.shift.name)} ${timeRange(e.startMin, e.endMin)}`;
/** แถวที่ผู้กระทำแก้ได้ (สาขาของแถว · ไม่ย้อนหลัง) */
async function ownEntry(c: HrTargetCtx) {
  const e = await rosterEntryLite(c.ctx, c.params.entryId ?? "");
  if (!e) return { no: { ok: false as const, gone: true } };
  if (!coversUnit(await hrOpViewer(c.actor), e.unitId)) return { no: { ok: false as const } };
  return e.day < today() ? { no: notPossible(c, R.past) } : { e };
}
const TIME_TH = "คิดสาย ขาด และวันหยุดด้วยค่าใหม่ทันที แม้ยังไม่เผยแพร่รอบใหม่ — มีผลกับค่าจ้างของงวดที่ยังไม่อนุมัติ";
/** `unbind` = การลงเวลาที่จะถูกปลดออกจากกะนี้ · `weekMoves` = วันอื่นของสัปดาห์อาจเปลี่ยนตาม (เหลือ/ไม่เหลือกะประกาศในสัปดาห์) */
const stateLines = (e: RosterEntryLite | null, o: { removing: boolean; unbind: number; weekMoves: boolean }) => [
  line([], "สถานะ", !e?.publishedAt ? "ยังไม่ประกาศ — พนักงานยังไม่เห็น" : `ประกาศแล้ว — ${o.removing ? "ลบแล้วหายจากตารางของพนักงานทันที" : "พนักงานเห็นกะใหม่ทันที"} ไม่มีการแจ้งเตือน`),
  ...(e?.publishedAt ? [line([], "ผลต่อเวลาทำงาน", TIME_TH)] : []),
  ...(e?.publishedAt && o.weekMoves ? [line([], "วันอื่นในสัปดาห์", "สัปดาห์ที่มีกะประกาศ วันที่ไม่มีกะ = วันหยุด · สัปดาห์ที่ไม่เหลือกะประกาศ = กลับไปใช้ตารางประจำ (รวมวันที่ผ่านไปแล้ว)")] : []),
  ...(o.unbind ? [line([], "การลงเวลาที่ผูกกับกะนี้", `${o.unbind} รายการ จะถูกปลดออกจากกะ`)] : []),
  ...(e?.openSwaps ? [line([], "คำขอสลับกะที่ค้าง", `${e.openSwaps} คำขอ จะถูกยกเลิกไปด้วย`)] : []),
];
const ENTRY_PARAM = { entryId: { type: "string", description: "Roster entry id (from hr_roster_list or the answer of hr_roster_entries_create)." } };

/** ผลของการย้าย: สาขาของแถวตามวัน/คนใหม่ · การลงเวลาที่ถูกปลด (ย้ายวัน = ทุกแถว · ย้ายคน = ของคนเดิม) */
async function moveLines(c: HrTargetCtx, e: RosterEntryLite, i: Record<string, unknown>) {
  const m = moveOf(i, e);
  const unit = await unitOnDay(c.ctx, m.employeeId, m.day);
  const names = await unitNamesOf(c.ctx.tenantId, [e.unitId, unit]);
  const th = (id: string | null) => (id ? (typed(names.get(id)) ?? "ไม่ทราบชื่อสาขา") : "ยังไม่ระบุสาขา");
  const moved = m.employeeId !== e.employeeId || m.day !== e.day;
  return [...(unit !== e.unitId ? [change([], "สาขาของกะ", th(e.unitId), th(unit))] : []), ...stateLines(e, { removing: false, unbind: moved ? await punchesOnEntry(c.ctx, e.id) : 0, weekMoves: moved })];
}
const updateInput = z
  .object({
    employeeId: ID.optional().describe("Give the shift to this employee."),
    date: HR_DAY.optional().describe("Move to this day, YYYY-MM-DD, today or later."),
    shiftId: ID.optional().describe("Change to another shift: its times replace the entry's times. The shift the entry already has changes nothing (own times stay)."),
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
  summary: "Move a roster entry to another day or employee, or change its shift. Send at least one field. Open swap requests on it are cancelled and clock rows bound to it are released. Past entries cannot be moved. An entry that was never published stays a draft. An entry that was already published (liveNow: true in the answer) changes for the employee and for attendance judgement at once, without a notification, so an API key gets 403 human_confirmation_required and must propose it with the tool.",
  label: "ย้ายหรือเปลี่ยนกะ",
  tool: { name: "hr_roster_entries_update", skill: "hr_time" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: KEYS,
    params: ENTRY_PARAM,
    basis: updateBasis,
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
        ...(i.employeeId ? [change("employeeId", "พนักงาน", employeeLabel(e?.employee), employeeLabel(await employeeLite(c.ctx, String(i.employeeId))), [e?.employeeId, i.employeeId])] : []),
        ...(i.date ? [change("date", "วันที่", formatThaiDateFull(e?.day ?? ""), formatThaiDateFull(String(i.date)))] : []),
        ...(i.shiftId ? [change("shiftId", "กะ", typed(e?.shift.name), s ? `${typed(s.name)} (${timeRange(s.startMin, s.endMin)})` : "ไม่พบ", [e?.shiftId, i.shiftId])] : []),
        ...(e ? await moveLines(c, e, i) : stateLines(null, { removing: false, unbind: 0, weekMoves: false })),
      ];
    },
    doneTh: doneWith("แก้กะแล้ว"),
  },
  test: TEST,
  input: updateInput,
  auditTarget: entryAudit,
  async handler({ actor, input, params }) {
    const live = await liveEntry(actor, params.entryId ?? "", "hr_roster_entries_update");
    const r = await moveEntry(ctxOf(actor), await hrOpViewer(actor), params.entryId ?? "", { ...(input.date ? { date: input.date } : {}), ...(input.shiftId ? { shiftId: input.shiftId } : {}), ...(input.employeeId ? { employeeId: input.employeeId } : {}) }, { draftOnly: actor.kind === "apikey" });
    if (!r.ok) throw r.reason === R.publishedLocked ? publishedHuman("hr_roster_entries_update") : writeRefusal(r.reason, TABLE);
    return serializeEntryWrite(r.id, await warningsFor({ actor }, r.id), { liveNow: live, leaveChecked: mayReadLeave(actor) });
  },
});

const entriesDelete = defineHrOp({
  id: "rosterEntries.delete",
  method: "DELETE",
  path: "/roster/entries/{entryId}",
  kind: "write",
  action: SCOPE,
  summary: "Remove one roster entry (today or later). A published entry disappears from the employee's roster at once, without a notification. Open swap requests on it are cancelled. Removing a published entry changes attendance judgement at once, so an API key can remove only an entry that was never published; otherwise 403 human_confirmation_required (propose it with the tool). Send Content-Type: application/json with an empty body {}.",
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
    card: async (_i, c) => stateLines(await rosterEntryLite(c.ctx, c.params.entryId ?? ""), { removing: true, unbind: await punchesOnEntry(c.ctx, c.params.entryId ?? ""), weekMoves: true }),
    doneTh: (d) => ((d as { wasLive?: boolean }).wasLive ? "ลบกะแล้ว — หายจากตารางของพนักงานทันที และมีผลกับการคิดเวลาทำงานทันที" : "ลบกะแล้ว"),
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: entryAudit,
  async handler({ actor, params }) {
    const id = params.entryId ?? "";
    const live = await liveEntry(actor, id, "hr_roster_entries_delete");
    const r = await removeEntry(ctxOf(actor), await hrOpViewer(actor), id, { draftOnly: actor.kind === "apikey" });
    if (!r.ok) throw r.reason === R.publishedLocked ? publishedHuman("hr_roster_entries_delete") : writeRefusal(r.reason, TABLE);
    return serializeEntryRemoved(id, live);
  },
});

export const ROSTER_WRITE_OPS: HrApiOp[] = [rosterGenerate, rosterCopyWeek, entriesCreate, entriesUpdate, entriesDelete];
