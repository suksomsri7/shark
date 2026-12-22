// ops/settings.ts — ค่าตั้งแบบ "รายการ" ของงานบุคคล: กะ · ประเภทการลา · วันหยุด (ใบ HRAPI-5 · S2–S11)
//   บริการเดียวกับหน้าตั้งค่า (settings.ts · leave-presets-service.ts · holidays.ts) — ตรวจ OWNER/hr.employee.create + ขอบเขตสาขาเองทุกตัว
//   ช่องที่รับ = ช่องที่ action ของหน้าจอส่งต่อ (ลาเป็นชั่วโมงยังปิดตามมติ H2.7 · ไม่มีหมายเหตุ/ปีชุดวันหยุด)
//   🔴 อะไรที่เปลี่ยนวิธีคิดเงินของเดือนที่ยังไม่อนุมัติ ต้องมีคนกดยืนยัน 2 ชั้น (tier 3 · คีย์เรียก REST ตรงไม่ได้ · HRAPI-5-FIX B1 B2):
//      วันหยุดทุกตัว (judge.ts อ่านสด → HOLIDAY_PAY / HOLIDAY_WORK · อัตรา OT · จำนวนวันลา) ·
//      ประเภทการลา สร้าง/แก้/ปิด/สลับค่าจ้าง (โควตาและหมวด = ตัวแบ่งส่วนได้/ไม่ได้ค่าจ้างของลาป่วย · ปิดแล้วสร้างใหม่ชื่อเดิม = เปลี่ยน "ได้รับค่าจ้าง") ·
//      เวลา/พัก/ผ่อนผันสายของกะ (shifts.setTimes: ผ่อนผันอ่านสดตอนคิดผล · เวลาไหลเข้าแถวตารางใหม่) — ชื่อ รหัส สี ลำดับ ของกะยังแก้ตรงได้
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { formatThaiDateFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { hrNotFound } from "../http-errors";
import { allBranches, defineHrOp, HR_DAY, line, typed, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { serializeLeavePolicy, serializeShift } from "../serialize";
import { serializeLeavePreset, serializeSettingsHoliday } from "../serialize-settings";
import { closedDaysChanged, comingEntries, holidaysOn, openApprovedLeaves, pendingLeaves } from "../settings-lookup";
import { assertSaved, assertWriteUnit, changeLines, type Field, fingerprint, hm, minutes, needsPerson, newLines, NOT_EMPTY, note, notEmpty, oneLine, onOff, plain, rowTarget, SETTINGS_KEYS, SETTINGS_TEST as TEST, text, UNIT, unitField } from "./settings-shared";
import { applyHolidayPreset, holidayPreset, HOLIDAY_PRESET_YEARS } from "../../holidays";
import { LEAVE_PRESET_KEYS, LEAVE_PRESET_TEXT, leavePolicyWarnings, leavePresetOf, leavePresetRows, type StatKind } from "../../leave-presets";
import { addLeavePreset } from "../../leave-presets-service";
import { LEAVE_TEXT } from "../../leave-rules";
import { HR_ALL_BRANCHES, hrScopeOf } from "../../scope";
import { archiveLeavePolicy, archiveShift, createLeavePolicy, createShift, deleteHoliday, listHolidays, listLeavePolicies, SETTINGS_TEXT, shiftTimesPreview, updateLeavePolicy, updateShift, upsertHoliday } from "../../settings";
import type { ApiActor } from "@/lib/api/actor";
import thMessages from "@/messages/th/common.json"; // คำเตือนกฎหมาย = ข้อความเดียวกับหน้าตั้งค่า (hr.settings.lawWarn)

const SKILL = "hr_settings";
const ACTION = "hr.settings.write";
const NAME = oneLine(1, 60);
const ctxOf = (actor: ApiActor) => ({ tenantId: actor.tenantId, systemId: actor.systemId });
const auditOf = (targetType: string) => ({ data }: { data: unknown }) => {
  const id = data && typeof data === "object" ? (data as { id?: unknown }).id : null;
  return typeof id === "string" ? { targetType, targetId: id } : null;
};
const ARCHIVE = (active: boolean): string => (active ? "ใช้อยู่ → ปิดใช้ (เปิดกลับไม่ได้)" : "ปิดใช้อยู่แล้ว ไม่มีอะไรเปลี่ยน");
const days = (v: unknown): string => (v === null || v === undefined ? "ไม่จำกัด" : `${Number(String(v))} วัน`);

// ═════════════ กะ (S2–S4) ═════════════
const SHIFT_SELECT = { id: true, unitId: true, name: true, code: true, startMin: true, endMin: true, breakMin: true, graceMin: true, crossesMidnight: true, colour: true, sortOrder: true, active: true } as const;
const shiftRow = (ctx: { tenantId: string; systemId: string }, id: string) => tenantDb(ctx).hrShift.findFirst({ where: { id }, select: SHIFT_SELECT });
async function shiftOut(actor: ApiActor, id: string) {
  const r = await shiftRow(ctxOf(actor), id);
  if (!r) throw hrNotFound();
  return { ...serializeShift(r), active: r.active };
}
const shiftLook = {
  code: oneLine(0, 20).nullable().optional().describe("Short code shown on the roster, at most 20 characters."),
  colour: z.string().regex(/^shift-([1-9]|1[0-2])$/).nullable().optional().describe("Theme colour key shift-1 to shift-12."),
  sortOrder: z.number().int().min(-9999).max(9999).optional().describe("Position in lists, lowest first."),
};
const shiftPay = {
  breakMin: z.number().int().min(0).max(720).optional().describe("Break in minutes."),
  graceMin: z.number().int().min(0).max(240).optional().describe("Minutes after the start that do not count as late. Default 15 on a new shift."),
  crossesMidnight: z.boolean().optional().describe("Leave out to derive it from the times (end before start)."),
};
const START = z.number().int().min(0).max(1439).describe("Start, minutes after midnight (480 = 08:00).");
const END = z.number().int().min(0).max(1440).describe("End, minutes after midnight. Smaller than startMin = ends the next day.");
const UNIT_IN = UNIT.describe("Branch id, or null for the whole shop (people limited to branches must send their own branch).");

const shiftsCreate = defineHrOp({
  id: "shifts.create",
  method: "POST",
  path: "/shifts",
  kind: "write",
  action: ACTION,
  summary: "Add a shift (name, times, break, late grace). A name already used by an active shift of the same branch answers 409 duplicate.",
  label: "เพิ่มกะ",
  tool: { name: "hr_shifts_create", skill: SKILL, hint: "Read hr_shifts_list first to avoid a duplicate." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    target: async (c) => {
      await assertWriteUnit(c, c.input.unitId);
      return { ok: true, label: typed(c.input.name) ?? "" };
    },
    card: async (i, c) => [...newLines(c, [...SHIFT_FIELDS, await unitField(c, null)], { breakMin: 0, graceMin: 15, unitId: null }), savedTimes(i)],
    doneTh: "เพิ่มกะแล้ว",
  },
  test: TEST,
  input: z.object({ name: NAME, startMin: START, endMin: END, unitId: UNIT_IN, ...shiftPay, ...shiftLook }).strict(),
  auditTarget: auditOf("HrShift"),
  async handler({ actor, input }) {
    const r = await createShift(ctxOf(actor), await hrOpViewer(actor), input);
    assertSaved(r);
    return shiftOut(actor, r.id);
  },
});

/** เวลาที่บริการจะเก็บจริง (ธงข้ามคืนที่คิดให้ · 00:00 = สิ้นวัน) + ความยาวกะ — คิดด้วยตัวเดียวกับบริการ · ค่าที่บริการไม่รับ = ปฏิเสธตั้งแต่เสนอ (F5) */
function savedTimes(patch: Record<string, unknown>, row?: Parameters<typeof shiftTimesPreview>[1]): HrCardLine {
  const t = shiftTimesPreview(patch, row);
  assertSaved(t);
  const total = (t.crossesMidnight ? 1440 : 0) + t.endMin - t.startMin;
  const end = t.endMin === 1440 ? "24:00 (เที่ยงคืนสิ้นวัน)" : t.crossesMidnight ? `${hm(t.endMin)} ของวันถัดไป (ข้ามคืน)` : `${hm(t.endMin)} วันเดียวกัน`;
  return note(`เวลาที่จะบันทึก: ${hm(t.startMin)} ถึง ${end} · รวม ${Math.floor(total / 60)} ชม.${total % 60 ? ` ${total % 60} นาที` : ""} (ยังไม่หักพัก)`);
}
const SHIFT_FIELDS: readonly Field[] = [
  ["name", "ชื่อ", text],
  ["startMin", "เริ่ม", hm],
  ["endMin", "เลิก", hm],
  ["crossesMidnight", "ข้ามคืน", (v: boolean) => (v ? "ใช่" : "ไม่ใช่")],
  ["breakMin", "พัก", minutes],
  ["graceMin", "ผ่อนผันสาย", minutes],
  ["code", "รหัส", text],
  ["colour", "สี", plain],
  ["sortOrder", "ลำดับ", String],
];
const shiftParam = { shiftId: { description: "Shift id (from hr_shifts_list / GET /shifts)." } };
async function shiftTarget(c: HrTargetCtx) {
  const r = await shiftRow(c.ctx, c.params.shiftId!);
  return rowTarget(c, r, (at) => (r ? `${typed(r.name)} (${at})` : ""));
}
const shiftChanges = async (c: HrTargetCtx) => changeLines(c, SHIFT_FIELDS, await shiftRow(c.ctx, c.params.shiftId!));
const shiftBasis = async (c: HrTargetCtx) => fingerprint(await shiftRow(c.ctx, c.params.shiftId!));

const shiftsUpdate = defineHrOp({
  id: "shifts.update",
  method: "PATCH",
  path: "/shifts/{shiftId}",
  kind: "write",
  action: ACTION,
  summary: "Change how a shift is shown: name, short code, colour, position. Only the fields sent change. Times, break and late grace change pay, so they are a separate operation that a person must confirm. A shift cannot be moved to another branch.",
  label: "แก้ไขชื่อและสีของกะ",
  tool: { name: "hr_shifts_update", skill: SKILL, hint: "Times, break and late grace are changed with hr_shifts_set_times." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    params: shiftParam,
    target: shiftTarget,
    card: (_i, c) => shiftChanges(c),
    basis: shiftBasis,
    doneTh: "แก้ไขกะแล้ว",
  },
  test: TEST,
  input: z.object({ name: NAME.optional(), ...shiftLook }).strict().refine(notEmpty, NOT_EMPTY),
  auditTarget: auditOf("HrShift"),
  async handler({ actor, input, params }) {
    const r = await updateShift(ctxOf(actor), await hrOpViewer(actor), params.shiftId!, input);
    assertSaved(r);
    return shiftOut(actor, r.id);
  },
});

/** ผลของเวลาผ่อนผันใหม่กับวันที่ปิดผลไปแล้ว (F6) */
async function graceNotes(c: HrTargetCtx, graceMin: unknown): Promise<HrCardLine[]> {
  if (typeof graceMin !== "number") return [];
  const r = await closedDaysChanged(c.ctx, c.params.shiftId!, graceMin);
  const how = r.days === 0 ? "ไม่มีวันที่ปิดผลแล้วต้องคิดใหม่" : `วันที่ปิดผลแล้วต้องคิดผลใหม่ก่อนอนุมัติเงินเดือน ${r.exact ? "" : "ไม่เกิน "}${r.days} วัน`;
  return [note(`ผ่อนผันสาย: ${how} (นับเดือนที่ยังไม่อนุมัติ)`), note("มีผลกับการหักเงินมาสายของงวดที่ยังไม่อนุมัติ — ต้องดึงชั่วโมงทำงานใหม่")];
}
const shiftsSetTimes = defineHrOp({
  id: "shifts.setTimes",
  method: "PATCH",
  path: "/shifts/{shiftId}/times",
  kind: "write",
  action: ACTION,
  summary: "Change the times, break or late grace of a shift. Only the fields sent change. Roster entries already planned keep the times and break they were planned with; new and copied entries use the new ones. The late grace is read live: days already closed under this shift, in months whose payroll is not approved, no longer match and must be recomputed one by one, and the work hours pulled again, before that payroll can be approved.",
  label: "แก้เวลาและผ่อนผันสายของกะ",
  tool: { name: "hr_shifts_set_times", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    params: shiftParam,
    target: shiftTarget,
    card: async (i, c) => {
      const r = await shiftRow(c.ctx, c.params.shiftId!);
      const timed = ["startMin", "endMin", "crossesMidnight"].some((k) => i[k] !== undefined);
      return [
        ...changeLines(c, SHIFT_FIELDS, r),
        ...(r && timed ? [savedTimes(i, r)] : []),
        ...(timed || i.breakMin !== undefined ? [note(`แถวตารางที่จัดไว้แล้วใช้เวลาเดิม (${await comingEntries(c.ctx, c.params.shiftId!)} แถวตั้งแต่วันนี้) — แถวที่เพิ่มหรือคัดลอกต่อจากนี้ใช้เวลาใหม่`)] : []),
        ...(await graceNotes(c, i.graceMin)),
      ];
    },
    basis: shiftBasis,
    doneTh: "แก้เวลาของกะแล้ว — ถ้าเปลี่ยนเวลาผ่อนผัน ให้คิดผลวันที่ค้างใหม่และดึงชั่วโมงทำงานใหม่ก่อนอนุมัติเงินเดือน",
  },
  test: TEST,
  input: z.object({ startMin: START.optional(), endMin: END.optional(), ...shiftPay }).strict().refine(notEmpty, NOT_EMPTY),
  auditTarget: auditOf("HrShift"),
  async handler({ actor, input, params }) {
    const r = await updateShift(ctxOf(actor), await hrOpViewer(actor), params.shiftId!, input);
    assertSaved(r);
    return shiftOut(actor, r.id);
  },
});

const shiftsArchive = defineHrOp({
  id: "shifts.archive",
  method: "POST",
  path: "/shifts/{shiftId}/archive",
  kind: "write",
  action: ACTION,
  summary: "Stop using a shift. Roster entries that use it stay. There is no way to switch it back on; add a new shift instead. Archiving twice changes nothing.",
  label: "ปิดใช้กะ",
  tool: { name: "hr_shifts_archive", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    params: shiftParam,
    target: shiftTarget,
    card: async (_i, c) => {
      const r = await shiftRow(c.ctx, c.params.shiftId!);
      if (!r) return [];
      const left = r.active ? await comingEntries(c.ctx, r.id) : 0;
      return [note(`เวลา: ${hm(r.startMin)}–${hm(r.endMin)}`), note(ARCHIVE(r.active)), ...(left ? [note(`ตารางกะตั้งแต่วันนี้ใช้กะนี้อยู่ ${left} แถว — แถวเดิมคงอยู่ แต่คัดลอกสัปดาห์จะข้ามกะนี้`)] : [])];
    },
    basis: shiftBasis,
    doneTh: "ปิดใช้กะแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditOf("HrShift"),
  async handler({ actor, params }) {
    const r = await archiveShift(ctxOf(actor), await hrOpViewer(actor), params.shiftId!);
    assertSaved(r);
    return shiftOut(actor, r.id);
  },
});

// ═════════════ ประเภทการลา (S5–S8) ═════════════
const POLICY_SELECT = {
  id: true, unitId: true, category: true, name: true, paid: true, quotaDays: true, minServiceDays: true, firstYearProrata: true, carryMaxDays: true, carryExpiresMonthDay: true,
  allowHalfDay: true, allowHours: true, attachmentAfterDays: true, yearStartMonth: true, sortOrder: true, active: true,
} as const;
const policyRow = (ctx: { tenantId: string; systemId: string }, id: string) => tenantDb(ctx).hrLeavePolicy.findFirst({ where: { id }, select: POLICY_SELECT });
/** ประเภทที่บันทึกจริง + คำเตือนที่หน้าจอแสดงใต้แถว (ต่ำกว่าค่าตามกฎหมาย — ไม่บล็อก) */
async function policyOut(actor: ApiActor, id: string) {
  const ctx = ctxOf(actor);
  const r = await policyRow(ctx, id);
  if (!r) throw hrNotFound();
  const all = await listLeavePolicies(ctx, { scope: hrScopeOf(await hrOpViewer(actor)) });
  const legalWarnings = (leavePolicyWarnings(all).get(id) ?? []).map((w) => ({ code: w.code, law: "law" in w ? w.law : null, set: "set" in w ? w.set : null }));
  return { ...serializeLeavePolicy(r), active: r.active, legalWarnings };
}
const CATEGORY_TH = { SICK: "ลาป่วย", PERSONAL: "ลากิจ", VACATION: "ลาพักร้อน", OTHER: "อื่น ๆ" } as const;
const paidTh = (v: unknown): string => (v === true ? "ได้รับค่าจ้าง" : "ไม่ได้รับค่าจ้าง");
const HALF_DAYS = z.number().min(0).max(365).multipleOf(0.5);
const policyFields = {
  quotaDays: HALF_DAYS.nullable().optional().describe("Days per leave year in half days, null = no limit."),
  minServiceDays: z.number().int().min(0).max(3650).optional().describe("Days employed before the leave can be used."),
  firstYearProrata: z.boolean().optional().describe("First year quota in proportion to the days employed."),
  carryMaxDays: HALF_DAYS.optional().describe("Days that may be carried over, not more than quotaDays."),
  carryExpiresMonthDay: z.string().regex(/^\d{2}-\d{2}$/).nullable().optional().describe("MM-DD on which carried days expire, null = never."),
  allowHalfDay: z.boolean().optional(),
  attachmentAfterDays: z.number().int().min(1).max(365).nullable().optional().describe("A document is required from this many days, null = never."),
  yearStartMonth: z.number().int().min(1).max(12).optional().describe("First month of the leave year."),
};
const CATEGORY = z.enum(["SICK", "PERSONAL", "VACATION", "OTHER"]);
const PAID = z.boolean().describe("true = paid leave.");
/** คำเตือนกฎหมายของประเภทนี้หลังเปลี่ยน — ข้อความเดียวกับที่หน้าตั้งค่าแสดงใต้แถว (F5) */
async function lawNotes(c: HrTargetCtx, id: string | null, next: Record<string, unknown>): Promise<HrCardLine[]> {
  const M = thMessages.hr.settings;
  const rows = await listLeavePolicies(c.ctx, { scope: HR_ALL_BRANCHES });
  const key = id ?? "new";
  const after = [...rows.map((r) => (r.id === id ? { ...r, ...next } : r)), ...(id ? [] : [{ id: key, name: "", category: "OTHER", paid: true, quotaDays: null, minServiceDays: 0, unitId: null, active: true, ...next }])];
  return (leavePolicyWarnings(after).get(key) ?? []).map((w) => {
    const v: Record<string, unknown> = { ...w, kind: M.lawPresets.k[w.kind] };
    return note(`คำเตือนกฎหมาย — ${M.lawWarn[w.code].replace(/ · บันทึกแล้ว แต่ควรตรวจอีกครั้ง$/, "").replace(/\{(\w+)\}/g, (_m, k: string) => String(v[k] ?? ""))}`);
  });
}
const LEAVE_PAY = note("เปลี่ยนว่าวันลาวันไหนได้ค่าจ้าง ของใบลาที่อนุมัติต่อจากนี้และงวดเงินเดือนที่ยังไม่อนุมัติ");
/** ประเภททั้งร้านหมวดเดียวกันที่ประเภทใหม่ของสาขาจะมาแทน (ใบลาที่ยื่นด้วยหมวดเลือกแถวของสาขาก่อน — leave.ts policyOrder) */
async function replaced(c: HrTargetCtx): Promise<HrCardLine[]> {
  if (typeof c.input.unitId !== "string") return [];
  const same = (await sameCategory(c)).filter((p) => p.unitId === null);
  return same.length ? [note(`ใบลาหมวดนี้ของสาขาจะใช้ประเภทใหม่ก่อนประเภททั้งร้าน ${same.map((p) => typed(p.name)).join(", ")}`)] : [];
}
const sameCategory = async (c: HrTargetCtx) => (await listLeavePolicies(c.ctx, { scope: HR_ALL_BRANCHES })).filter((p) => p.category === c.input.category).map((p) => ({ id: p.id, unitId: p.unitId, name: p.name, paid: p.paid, quotaDays: p.quotaDays, minServiceDays: p.minServiceDays, sortOrder: p.sortOrder }));

const policiesCreate = defineHrOp({
  id: "leavePolicies.create",
  method: "POST",
  path: "/leave-policies",
  kind: "write",
  action: ACTION,
  summary: "Add a leave type. A person must confirm it: it decides which leave days are paid, and a type of one branch is used there before the shop-wide type of the same category. paid defaults to true and quotaDays to no limit. The answer carries legalWarnings when it is below the Thai labour law minimum (it is saved anyway, like on the screen).",
  label: "เพิ่มประเภทการลา",
  tool: { name: "hr_leave_policies_create", skill: SKILL, risk: "DESTRUCTIVE", hint: "For a leave type set by law use hr_leave_policies_add_preset instead." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    target: async (c) => {
      await assertWriteUnit(c, c.input.unitId);
      return { ok: true, label: typed(c.input.name) ?? "" };
    },
    card: async (i, c) => [...newLines(c, [...POLICY_FIELDS, await unitField(c, null)], { quotaDays: null, paid: true, unitId: null }), ...(await replaced(c)), ...(await lawNotes(c, null, i)), LEAVE_PAY],
    basis: async (c) => fingerprint(await sameCategory(c)),
    doneTh: "เพิ่มประเภทการลาแล้ว",
  },
  test: TEST,
  input: z.object({ name: NAME, category: CATEGORY, paid: PAID.optional(), unitId: UNIT_IN, ...policyFields }).strict(),
  auditTarget: auditOf("HrLeavePolicy"),
  async handler({ actor, input }) {
    const r = await createLeavePolicy(ctxOf(actor), await hrOpViewer(actor), input);
    assertSaved(r);
    return policyOut(actor, r.id);
  },
});

const POLICY_FIELDS: readonly Field[] = [
  ["name", "ชื่อ", text],
  ["category", "หมวด", (v: keyof typeof CATEGORY_TH) => CATEGORY_TH[v]],
  ["quotaDays", "โควตาต่อปี", days],
  ["paid", "ค่าจ้าง", paidTh],
  ["minServiceDays", "อายุงานขั้นต่ำ", days],
  ["firstYearProrata", "ปีแรกคิดตามสัดส่วน", onOff],
  ["carryMaxDays", "สะสมได้สูงสุด", days],
  ["carryExpiresMonthDay", "วันลาสะสมหมดอายุ (เดือน-วัน)", (v: string | null) => v ?? "ไม่หมดอายุ"],
  ["allowHalfDay", "ลาครึ่งวัน", onOff],
  ["attachmentAfterDays", "ต้องมีเอกสารเมื่อลาตั้งแต่", (v: number | null) => (v === null ? "ไม่ต้องมี" : `${v} วัน`)],
  ["yearStartMonth", "เดือนเริ่มปีการลา", String],
];
const policyParam = { policyId: { description: "Leave type id (from hr_leave_policies_list / GET /leave-policies)." } };
async function policyTarget(c: HrTargetCtx) {
  const r = await policyRow(c.ctx, c.params.policyId!);
  return rowTarget(c, r, (at) => (r ? `${typed(r.name)} (${at})` : ""));
}
const policyChanges = async (c: HrTargetCtx) => [...changeLines(c, POLICY_FIELDS, await policyRow(c.ctx, c.params.policyId!)), ...(await lawNotes(c, c.params.policyId!, c.input)), LEAVE_PAY];
const pendingNote = async (c: HrTargetCtx, th: string) => {
  const n = await pendingLeaves(c.ctx, c.params.policyId!);
  return n ? [note(`ใบลาที่รออนุมัติของประเภทนี้ ${n} ใบ — ${th}`)] : [];
};
const policyBasis = async (c: HrTargetCtx) => fingerprint(await policyRow(c.ctx, c.params.policyId!));

const policiesUpdate = defineHrOp({
  id: "leavePolicies.update",
  method: "PATCH",
  path: "/leave-policies/{policyId}",
  kind: "write",
  action: ACTION,
  summary: "Change a leave type. A person must confirm it: category, quota and eligibility decide which leave days are paid. Only the fields sent change. Whether it is paid is a separate operation, and a leave type cannot be moved to another branch. Refused with 409 state_conflict when the new quota would leave someone below zero or the leave year start is already in use.",
  label: "แก้ไขประเภทการลา",
  tool: { name: "hr_leave_policies_update", skill: SKILL, risk: "DESTRUCTIVE", hint: "Paid or unpaid is changed with hr_leave_policies_set_paid." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    params: policyParam,
    target: policyTarget,
    card: async (_i, c) => [...(await policyChanges(c)), ...(await pendingNote(c, "ใช้กติกาใหม่ตอนอนุมัติ"))],
    basis: policyBasis,
    doneTh: "แก้ไขประเภทการลาแล้ว",
  },
  test: TEST,
  input: z.object({ name: NAME.optional(), category: CATEGORY.optional(), ...policyFields }).strict().refine(notEmpty, NOT_EMPTY),
  auditTarget: auditOf("HrLeavePolicy"),
  async handler({ actor, input, params }) {
    const r = await updateLeavePolicy(ctxOf(actor), await hrOpViewer(actor), params.policyId!, input);
    assertSaved(r);
    return policyOut(actor, r.id);
  },
});

const policiesSetPaid = defineHrOp({
  id: "leavePolicies.setPaid",
  method: "PUT",
  path: "/leave-policies/{policyId}/paid",
  kind: "write",
  action: ACTION,
  summary: "Switch a leave type between paid and unpaid. Changes pay for leave in every month whose payroll is not approved yet. Refused when approved leave of this type falls in a month whose payroll is approved.",
  label: "เปลี่ยนการได้รับค่าจ้างของประเภทการลา",
  tool: { name: "hr_leave_policies_set_paid", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    params: policyParam,
    target: policyTarget,
    card: async (_i, c) => [...(await policyChanges(c)), note(`ใบลาที่อนุมัติแล้วในเดือนที่ยังไม่อนุมัติเงินเดือน ${(await openApprovedLeaves(c.ctx, c.params.policyId!)).length} ใบ จะเปลี่ยนค่าจ้างตามค่าใหม่`)],
    basis: async (c) => fingerprint([await policyRow(c.ctx, c.params.policyId!), await openApprovedLeaves(c.ctx, c.params.policyId!)]),
    doneTh: "เปลี่ยนการได้รับค่าจ้างของประเภทการลาแล้ว",
  },
  test: TEST,
  input: z.object({ paid: PAID }).strict(),
  auditTarget: auditOf("HrLeavePolicy"),
  async handler({ actor, input, params }) {
    const r = await updateLeavePolicy(ctxOf(actor), await hrOpViewer(actor), params.policyId!, { paid: input.paid });
    assertSaved(r);
    return policyOut(actor, r.id);
  },
});

const policiesArchive = defineHrOp({
  id: "leavePolicies.archive",
  method: "POST",
  path: "/leave-policies/{policyId}/archive",
  kind: "write",
  action: ACTION,
  summary: "Stop using a leave type. A person must confirm it: later leave of that category falls to another type, or to none, and may be paid differently. Existing leave and balances stay. There is no way to switch it back on. Archiving twice changes nothing.",
  label: "ปิดใช้ประเภทการลา",
  tool: { name: "hr_leave_policies_archive", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    params: policyParam,
    target: policyTarget,
    card: async (_i, c) => {
      const r = await policyRow(c.ctx, c.params.policyId!);
      return r ? [note(`โควตาต่อปี: ${days(r.quotaDays)}`), note(`ค่าจ้าง: ${paidTh(r.paid)}`), note(ARCHIVE(r.active)), ...(await pendingNote(c, "ยังอนุมัติได้หลังปิดใช้")), LEAVE_PAY] : [];
    },
    basis: policyBasis,
    doneTh: "ปิดใช้ประเภทการลาแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditOf("HrLeavePolicy"),
  async handler({ actor, params }) {
    const r = await archiveLeavePolicy(ctxOf(actor), await hrOpViewer(actor), params.policyId!);
    assertSaved(r);
    return policyOut(actor, r.id);
  },
});

/** ชื่อตั้งต้นที่ฟอร์มเติมให้ (messages hr.settings.lawPresets.k — ข้อสอบเทียบให้ตรงกัน) · ตัวจับ "มีแล้ว" ของประเภทอื่น ๆ อ่านจากชื่อ จึงต้องใช้คำเดิม */
export const PRESET_NAME_TH: Readonly<Record<StatKind, string>> = {
  sick: "ลาป่วย", personal: "ลากิจ", annual: "ลาพักร้อน", maternityPaid: "ลาคลอด (ส่วนที่ได้ค่าจ้าง)", maternityUnpaid: "ลาคลอด (ส่วนที่ไม่ได้ค่าจ้าง)",
  paternity: "ลาช่วยภริยาคลอด", military: "ลารับราชการทหาร", unpaid: "ลาไม่รับค่าจ้าง", childcare: "ลาเลี้ยงดูบุตร",
};
const presetsList = defineHrOp({
  id: "leavePresets.list",
  method: "GET",
  path: "/leave-policies/presets",
  kind: "read",
  action: "hr.settings.read",
  summary: "Leave types set by Thai labour law that the shop can add: suggested name and values, the section of the Act, and existingPolicyId when the shop already has one. supported=false cannot be added yet.",
  label: "ประเภทการลาตามกฎหมาย",
  tool: { name: "hr_leave_presets_list", skill: SKILL },
  hr: { channel: "rest+tool", personKeys: SETTINGS_KEYS },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const policies = await listLeavePolicies(ctxOf(actor), { scope: hrScopeOf(await hrOpViewer(actor)) });
    return leavePresetRows(policies).map((r) => serializeLeavePreset(r, PRESET_NAME_TH[r.key]));
  },
});

const policiesAddPreset = defineHrOp({
  id: "leavePolicies.addPreset",
  method: "POST",
  path: "/leave-policies/presets",
  kind: "write",
  action: ACTION,
  summary: "Add one leave type set by Thai labour law to the whole shop (key from GET /leave-policies/presets). Values left out use the preset. Sending quotaDays, paid or minServiceDays with an API key answers 403 human_confirmation_required (they decide which leave days are paid). Already present answers 409 duplicate.",
  label: "เพิ่มประเภทลาตามกฎหมาย",
  tool: { name: "hr_leave_policies_add_preset", skill: SKILL, hint: "Read hr_leave_presets_list first." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    personGate: allBranches,
    target: async (c) => {
      const pr = leavePresetOf(c.input.key)!;
      if (!pr.supported) assertSaved({ ok: false, reason: LEAVE_PRESET_TEXT.unsupported });
      if (leavePresetRows(await listLeavePolicies(c.ctx, { scope: HR_ALL_BRANCHES })).find((r) => r.key === pr.key)?.existing && c.actor.kind !== "user") assertSaved({ ok: false, reason: LEAVE_PRESET_TEXT.exists });
      return { ok: true, label: `${String(c.input.name ?? PRESET_NAME_TH[pr.key])} (ทั้งร้าน)` };
    },
    card: async (i, c) => {
      const { key, quotaDays, paid, minServiceDays, attachmentAfterDays, category } = leavePresetOf(c.input.key)!;
      const preset = { name: PRESET_NAME_TH[key], category, quotaDays, paid, minServiceDays, attachmentAfterDays };
      const { key: _key, ...sent } = i;
      return [...newLines(c, [["key", "ชุดตามกฎหมาย", (k: StatKind) => PRESET_NAME_TH[k]], ...POLICY_FIELDS], { key, ...preset }), ...(await lawNotes(c, null, { ...preset, ...sent }))];
    },
    doneTh: "เพิ่มประเภทลาตามกฎหมายแล้ว",
  },
  test: TEST,
  input: z
    .object({
      key: z.enum(LEAVE_PRESET_KEYS as [StatKind, ...StatKind[]]).describe("Preset key."),
      name: NAME.optional().describe("Default: the suggested Thai name. Keep its key word, the app recognises the type by it."),
      quotaDays: policyFields.quotaDays,
      paid: PAID.optional(),
      minServiceDays: policyFields.minServiceDays,
      attachmentAfterDays: policyFields.attachmentAfterDays,
    })
    .strict(),
  auditTarget: auditOf("HrLeavePolicy"),
  async handler({ actor, input }) {
    if (actor.kind === "apikey" && (["quotaDays", "paid", "minServiceDays"] as const).some((k) => input[k] !== undefined))
      throw needsPerson("เปลี่ยนโควตา การได้รับค่าจ้าง หรืออายุงานขั้นต่ำให้ต่างจากชุดตามกฎหมาย ต้องมีคนในร้านกดยืนยันก่อน — คีย์ API ส่งได้เฉพาะชุดที่เลือก ชื่อ และเอกสารแนบ", "quotaDays, paid and minServiceDays decide which leave days are paid, so a person must confirm them. Leave them out to use the preset, or propose it with the MCP tool named in hint.", "hr_leave_policies_add_preset");
    const r = await addLeavePreset(ctxOf(actor), await hrOpViewer(actor), { ...input, name: input.name ?? PRESET_NAME_TH[input.key] });
    assertSaved(r);
    return policyOut(actor, r.id);
  },
});

// ═════════════ วันหยุด (S9–S11) ═════════════
const HOLIDAY_SELECT = { id: true, unitId: true, date: true, name: true, kind: true, shopOpen: true } as const;
const holidayRow = (ctx: { tenantId: string; systemId: string }, id: string) => tenantDb(ctx).hrHoliday.findFirst({ where: { id }, select: HOLIDAY_SELECT });
async function holidayOut(actor: ApiActor, id: string) {
  const r = await holidayRow(ctxOf(actor), id);
  if (!r) throw hrNotFound();
  return serializeSettingsHoliday(r);
}
const KIND_TH = { PUBLIC: "วันหยุดราชการ", SHOP: "วันหยุดของร้าน" } as const;
const kindTh = (v: keyof typeof KIND_TH): string => KIND_TH[v];
const dayTh = (v: Date | string): string => formatThaiDateFull(v instanceof Date ? v.toISOString().slice(0, 10) : v);
const openTh = (v: unknown): string => (v === true ? "ร้านเปิด" : "ร้านปิด");
/** วันหยุดอ่านสดตอนคิดผลวัน ⇒ เปลี่ยนเงินของงวดที่ยังไม่อนุมัติทันทีที่ดึงชั่วโมงใหม่ */
const HOLIDAY_PAY = note("มีผลกับค่าวันหยุด ค่าทำงานวันหยุด อัตรา OT และจำนวนวันลา ของงวดเงินเดือนที่ยังไม่อนุมัติ");
const holidayFields = {
  kind: z.enum(["PUBLIC", "SHOP"]).optional().describe("PUBLIC = public holiday, SHOP = the shop's own (default)."),
  shopOpen: z.boolean().optional().describe("true = the shop opens although it is a holiday."),
  unitId: UNIT_IN,
};
const holidaysCreate = defineHrOp({
  id: "holidays.create",
  method: "POST",
  path: "/holidays",
  kind: "write",
  action: ACTION,
  summary: "Add a holiday for the whole shop or one branch. A person must confirm it: it changes holiday pay and holiday-work pay of every pay period not approved yet. One holiday per day and branch: a second one answers 409 duplicate.",
  label: "เพิ่มวันหยุด",
  tool: { name: "hr_holidays_create", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    target: async (c) => {
      await assertWriteUnit(c, c.input.unitId);
      return { ok: true, label: typed(c.input.name) ?? "" };
    },
    card: async (_i, c) => [...newLines(c, [...HOLIDAY_FIELDS, await unitField(c, null)], { kind: "SHOP", shopOpen: false, unitId: null }), HOLIDAY_PAY],
    basis: async (c) => fingerprint(await holidaysOn(c.ctx, String(c.input.date))),
    doneTh: "เพิ่มวันหยุดแล้ว",
  },
  test: TEST,
  input: z.object({ date: HR_DAY.describe("YYYY-MM-DD."), name: NAME, ...holidayFields }).strict(),
  auditTarget: auditOf("HrHoliday"),
  async handler({ actor, input }) {
    const r = await upsertHoliday(ctxOf(actor), await hrOpViewer(actor), input);
    assertSaved(r);
    return holidayOut(actor, r.id);
  },
});

const HOLIDAY_FIELDS: readonly Field[] = [
  ["date", "วันที่", dayTh],
  ["name", "ชื่อ", text],
  ["kind", "ชนิด", kindTh],
  ["shopOpen", "ร้านเปิดหรือปิด", openTh],
];
const holidayParam = { holidayId: { description: "Holiday id (from the holiday list)." } };
async function holidayTarget(c: HrTargetCtx) {
  const r = await holidayRow(c.ctx, c.params.holidayId!);
  return rowTarget(c, r, (at) => (r ? `${dayTh(r.date)} ${typed(r.name)} (${at})` : ""));
}
const holidayChanges = async (c: HrTargetCtx) => {
  const r = await holidayRow(c.ctx, c.params.holidayId!);
  return [...changeLines(c, [...HOLIDAY_FIELDS, await unitField(c, r?.unitId ?? null)], r), HOLIDAY_PAY];
};
const holidayBasis = async (c: HrTargetCtx) => fingerprint(await holidayRow(c.ctx, c.params.holidayId!));

const holidaysUpdate = defineHrOp({
  id: "holidays.update",
  method: "PATCH",
  path: "/holidays/{holidayId}",
  kind: "write",
  action: ACTION,
  summary: "Change a holiday (date, name, kind, open or closed, branch). A person must confirm it: it changes holiday pay and holiday-work pay of every pay period not approved yet. Only the fields sent change.",
  label: "แก้ไขวันหยุด",
  tool: { name: "hr_holidays_update", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    params: holidayParam,
    target: holidayTarget,
    card: (_i, c) => holidayChanges(c),
    basis: holidayBasis,
    doneTh: "แก้ไขวันหยุดแล้ว",
  },
  test: TEST,
  input: z.object({ date: HR_DAY.optional().describe("YYYY-MM-DD."), name: NAME.optional(), ...holidayFields }).strict().refine(notEmpty, NOT_EMPTY),
  auditTarget: auditOf("HrHoliday"),
  async handler({ actor, input, params }) {
    const ctx = ctxOf(actor);
    const r = await upsertHoliday(ctx, await hrOpViewer(actor), { ...input, id: params.holidayId! });
    assertSaved(r);
    return holidayOut(actor, r.id);
  },
});

const holidaysDelete = defineHrOp({
  id: "holidays.delete",
  method: "DELETE",
  path: "/holidays/{holidayId}",
  kind: "write",
  action: ACTION,
  summary: "Delete a holiday. A person must confirm it: the day becomes a normal working day, also in the pay periods not approved yet, and its holiday pay is gone. Can be added again.",
  label: "ลบวันหยุด",
  tool: { name: "hr_holidays_delete", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    params: holidayParam,
    target: holidayTarget,
    card: async (_i, c) => {
      const r = await holidayRow(c.ctx, c.params.holidayId!);
      return r ? [note(`ชนิด: ${kindTh(r.kind)}`), note(openTh(r.shopOpen)), note("วันหยุด → วันทำงานปกติ"), HOLIDAY_PAY] : [];
    },
    basis: holidayBasis,
    doneTh: "ลบวันหยุดแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditOf("HrHoliday"),
  async handler({ actor, params }) {
    const r = await deleteHoliday(ctxOf(actor), await hrOpViewer(actor), params.holidayId!);
    assertSaved(r);
    return { id: r.id, deleted: true };
  },
});

/** วันของชุดที่ยังไม่มีแถวทั้งร้าน (นับแบบเดียวกับ ON CONFLICT ของบริการ) */
async function presetMissing(c: HrTargetCtx): Promise<{ year: number; missing: { date: string; name: string }[]; total: number }> {
  const p = holidayPreset(c.input.year as number);
  if (!p) return { year: 0, missing: [], total: 0 };
  const have = new Set((await listHolidays(c.ctx, { year: p.year, scope: { unitIds: [] } })).map((h) => h.date.toISOString().slice(0, 10)));
  return { year: p.year, missing: p.days.filter((d) => !have.has(d.date)).map((d) => ({ date: d.date, name: d.name })), total: p.days.length };
}
const holidaysPreset = defineHrOp({
  id: "holidays.applyPreset",
  method: "POST",
  path: "/holidays/preset",
  kind: "write",
  action: ACTION,
  summary: `Add the fixed-date Thai public holidays of one year to the whole shop, as closed days. A person must confirm it: it changes holiday pay and holiday-work pay of every pay period not approved yet, past days of the year included. Days that already have a shop-wide holiday are skipped. Lunar, substitution and special holidays are not included; add them one by one. Years available: ${HOLIDAY_PRESET_YEARS.join(", ")}.`,
  label: "ใส่ชุดวันหยุดราชการ",
  tool: { name: "hr_holidays_apply_preset", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    personGate: allBranches,
    target: async (c) => {
      const m = await presetMissing(c);
      if (!m.year) assertSaved({ ok: false, reason: LEAVE_TEXT.presetNone });
      return { ok: true, label: `ปี พ.ศ. ${m.year + 543} (ทั้งร้าน)` };
    },
    card: async (_i, c) => {
      const m = await presetMissing(c);
      return [line("year", "ปี", `พ.ศ. ${m.year + 543} (ค.ศ. ${m.year})`), note(`เพิ่ม ${m.missing.length} วัน เป็นวันหยุดราชการ ร้านปิด · มีอยู่แล้ว ${m.total - m.missing.length} วัน`), ...m.missing.map((d) => note(`เพิ่ม ${dayTh(d.date)} ${d.name}`)), note("ไม่รวมวันจันทรคติและวันหยุดชดเชย"), HOLIDAY_PAY];
    },
    basis: async (c) => fingerprint(await presetMissing(c)),
    doneTh: "ใส่ชุดวันหยุดราชการแล้ว",
  },
  test: TEST,
  input: z.object({ year: z.number().int().min(2000).max(2999).describe("Year, e.g. 2026 (or 2569).") }).strict(),
  async handler({ actor, input }) {
    const r = await applyHolidayPreset(ctxOf(actor), await hrOpViewer(actor), { year: input.year });
    assertSaved(r);
    return { year: holidayPreset(input.year)!.year, added: r.added, skipped: r.skipped };
  },
});

export const SETTINGS_ROW_OPS: HrApiOp[] = [
  shiftsCreate, shiftsUpdate, shiftsSetTimes, shiftsArchive,
  presetsList, policiesCreate, policiesUpdate, policiesSetPaid, policiesArchive, policiesAddPreset,
  holidaysCreate, holidaysUpdate, holidaysDelete, holidaysPreset,
];
