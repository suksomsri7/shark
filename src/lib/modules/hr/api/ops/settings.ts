// ops/settings.ts — ค่าตั้งแบบ "รายการ" ของงานบุคคล: กะ · ประเภทการลา · วันหยุด (ใบ HRAPI-5 · S2–S11)
//   บริการเดียวกับหน้าตั้งค่า (settings.ts · leave-presets-service.ts · holidays.ts) — ตรวจ OWNER/hr.employee.create + ขอบเขตสาขาเองทุกตัว
//   ช่องที่รับ = ช่องที่ action ของหน้าจอส่งต่อ (ลาเป็นชั่วโมงยังปิดตามมติ H2.7 · ไม่มีหมายเหตุ/ปีชุดวันหยุด)
//   🔴 "ได้รับค่าจ้าง" ของประเภทการลาที่ใช้อยู่ เปลี่ยนเงินของเดือนที่ยังไม่อนุมัติ ⇒ op แยก (setPaid) เสนอให้คนยืนยัน 2 ชั้นเท่านั้น
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { formatThaiDateFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { hrNotFound } from "../http-errors";
import { allBranches, defineHrOp, HR_DAY, line, type HrApiOp, type HrTargetCtx } from "../op";
import { serializeLeavePolicy, serializeShift } from "../serialize";
import { serializeLeavePreset, serializeSettingsHoliday } from "../serialize-settings";
import { assertSaved, assertWriteUnit, changeLines, type Field, fingerprint, hm, ID, minutes, newLines, NOT_EMPTY, note, notEmpty, onOff, rowTarget, SETTINGS_KEYS, SETTINGS_TEST as TEST, text, UNIT, unitField } from "./settings-shared";
import { applyHolidayPreset, holidayPreset, HOLIDAY_PRESET_YEARS } from "../../holidays";
import { LEAVE_PRESET_KEYS, LEAVE_PRESET_TEXT, leavePolicyWarnings, leavePresetOf, leavePresetRows, type StatKind } from "../../leave-presets";
import { addLeavePreset } from "../../leave-presets-service";
import { LEAVE_TEXT } from "../../leave-rules";
import { HR_ALL_BRANCHES, hrScopeOf } from "../../scope";
import { archiveLeavePolicy, archiveShift, createLeavePolicy, createShift, deleteHoliday, listHolidays, listLeavePolicies, updateLeavePolicy, updateShift, upsertHoliday } from "../../settings";
import type { ApiActor } from "@/lib/api/actor";

const SKILL = "hr_settings";
const ACTION = "hr.settings.write";
const NAME = z.string().trim().min(1).max(60);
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
const shiftFields = {
  code: z.string().trim().max(20).nullable().optional().describe("Short code shown on the roster, at most 20 characters."),
  breakMin: z.number().int().min(0).max(720).optional().describe("Break in minutes."),
  graceMin: z.number().int().min(0).max(240).optional().describe("Minutes after the start that do not count as late. Default 15 on a new shift."),
  crossesMidnight: z.boolean().optional().describe("Leave out to derive it from the times (end before start)."),
  colour: z.string().regex(/^shift-([1-9]|1[0-2])$/).nullable().optional().describe("Theme colour key shift-1 to shift-12."),
  sortOrder: z.number().int().min(-9999).max(9999).optional().describe("Position in lists, lowest first."),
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
      return { ok: true, label: String(c.input.name) };
    },
    card: async (_i, c) => newLines(c, [...SHIFT_FIELDS, await unitField(c, null)], { breakMin: 0, graceMin: 15, unitId: null }),
    doneTh: "เพิ่มกะแล้ว",
  },
  test: TEST,
  input: z.object({ name: NAME, startMin: START, endMin: END, unitId: UNIT_IN, ...shiftFields }).strict(),
  auditTarget: auditOf("HrShift"),
  async handler({ actor, input }) {
    const r = await createShift(ctxOf(actor), await hrOpViewer(actor), input);
    assertSaved(r);
    return shiftOut(actor, r.id);
  },
});

const SHIFT_FIELDS: readonly Field[] = [
  ["name", "ชื่อ", text],
  ["startMin", "เริ่ม", hm],
  ["endMin", "เลิก", hm],
  ["crossesMidnight", "ข้ามคืน", (v: boolean) => (v ? "ใช่" : "ไม่ใช่")],
  ["breakMin", "พัก", minutes],
  ["graceMin", "ผ่อนผันสาย", minutes],
  ["code", "รหัส", text],
  ["colour", "สี", text],
  ["sortOrder", "ลำดับ", String],
];
const shiftParam = { shiftId: { description: "Shift id (from hr_shifts_list / GET /shifts)." } };
async function shiftTarget(c: HrTargetCtx) {
  const r = await shiftRow(c.ctx, c.params.shiftId!);
  return rowTarget(c, r, (at) => (r ? `${r.name} (${at})` : ""));
}
const shiftChanges = async (c: HrTargetCtx) => {
  const r = await shiftRow(c.ctx, c.params.shiftId!);
  return changeLines(c, [...SHIFT_FIELDS, await unitField(c, r?.unitId ?? null)], r);
};
const shiftBasis = async (c: HrTargetCtx) => fingerprint(await shiftRow(c.ctx, c.params.shiftId!));

const shiftsUpdate = defineHrOp({
  id: "shifts.update",
  method: "PATCH",
  path: "/shifts/{shiftId}",
  kind: "write",
  action: ACTION,
  summary: "Change a shift. Only the fields sent change. Roster entries already planned keep the times they were planned with; the late grace is read live, so it also affects days that are not closed yet.",
  label: "แก้ไขกะ",
  tool: { name: "hr_shifts_update", skill: SKILL },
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
  input: z.object({ name: NAME.optional(), startMin: START.optional(), endMin: END.optional(), unitId: UNIT_IN, ...shiftFields }).strict().refine(notEmpty, NOT_EMPTY),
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
      return r ? [note(`เวลา: ${hm(r.startMin)}–${hm(r.endMin)}`), note(ARCHIVE(r.active))] : [];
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

const policiesCreate = defineHrOp({
  id: "leavePolicies.create",
  method: "POST",
  path: "/leave-policies",
  kind: "write",
  action: ACTION,
  summary: "Add a leave type. paid defaults to true and quotaDays to no limit. The answer carries legalWarnings when it is below the Thai labour law minimum (it is saved anyway, like on the screen).",
  label: "เพิ่มประเภทการลา",
  tool: { name: "hr_leave_policies_create", skill: SKILL, hint: "For a leave type set by law use hr_leave_policies_add_preset instead." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    target: async (c) => {
      await assertWriteUnit(c, c.input.unitId);
      return { ok: true, label: String(c.input.name) };
    },
    card: async (_i, c) => newLines(c, [...POLICY_FIELDS, await unitField(c, null)], { quotaDays: null, paid: true, unitId: null }),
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
  return rowTarget(c, r, (at) => (r ? `${r.name} (${at})` : ""));
}
const policyChanges = async (c: HrTargetCtx) => {
  const r = await policyRow(c.ctx, c.params.policyId!);
  return changeLines(c, [...POLICY_FIELDS, await unitField(c, r?.unitId ?? null)], r);
};
const policyBasis = async (c: HrTargetCtx) => fingerprint(await policyRow(c.ctx, c.params.policyId!));

const policiesUpdate = defineHrOp({
  id: "leavePolicies.update",
  method: "PATCH",
  path: "/leave-policies/{policyId}",
  kind: "write",
  action: ACTION,
  summary: "Change a leave type. Only the fields sent change. Whether it is paid is a separate operation (it changes pay). Refused with 409 state_conflict when the new quota would leave someone below zero or the leave year start is already in use.",
  label: "แก้ไขประเภทการลา",
  tool: { name: "hr_leave_policies_update", skill: SKILL, hint: "Paid or unpaid is changed with hr_leave_policies_set_paid." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    params: policyParam,
    target: policyTarget,
    card: (_i, c) => policyChanges(c),
    basis: policyBasis,
    doneTh: "แก้ไขประเภทการลาแล้ว",
  },
  test: TEST,
  input: z.object({ name: NAME.optional(), category: CATEGORY.optional(), unitId: UNIT_IN, ...policyFields }).strict().refine(notEmpty, NOT_EMPTY),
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
    card: async (_i, c) => [...(await policyChanges(c)), note("มีผลกับค่าจ้างของใบลาในเดือนที่ยังไม่อนุมัติเงินเดือน")],
    basis: policyBasis,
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
  summary: "Stop using a leave type. Existing leave and balances stay. There is no way to switch it back on. Archiving twice changes nothing.",
  label: "ปิดใช้ประเภทการลา",
  tool: { name: "hr_leave_policies_archive", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    params: policyParam,
    target: policyTarget,
    card: async (_i, c) => {
      const r = await policyRow(c.ctx, c.params.policyId!);
      return r ? [note(`โควตาต่อปี: ${days(r.quotaDays)}`), note(ARCHIVE(r.active))] : [];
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
  summary: "Add one leave type set by Thai labour law to the whole shop (key from GET /leave-policies/presets). Values left out use the preset; the shop may override them. Already present answers 409 duplicate.",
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
    card: (_i, c) => {
      const { key, quotaDays, paid, minServiceDays, attachmentAfterDays, category } = leavePresetOf(c.input.key)!;
      return newLines(c, [["key", "ชุดตามกฎหมาย", (k: StatKind) => PRESET_NAME_TH[k]], ...POLICY_FIELDS], { key, name: PRESET_NAME_TH[key], category, quotaDays, paid, minServiceDays, attachmentAfterDays });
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
  summary: "Add a holiday for the whole shop or one branch. One holiday per day and branch: a second one answers 409 duplicate.",
  label: "เพิ่มวันหยุด",
  tool: { name: "hr_holidays_create", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    target: async (c) => {
      await assertWriteUnit(c, c.input.unitId);
      return { ok: true, label: String(c.input.name) };
    },
    card: async (_i, c) => newLines(c, [...HOLIDAY_FIELDS, await unitField(c, null)], { kind: "SHOP", shopOpen: false, unitId: null }),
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
  return rowTarget(c, r, (at) => (r ? `${dayTh(r.date)} ${r.name} (${at})` : ""));
}
const holidayChanges = async (c: HrTargetCtx) => {
  const r = await holidayRow(c.ctx, c.params.holidayId!);
  return changeLines(c, [...HOLIDAY_FIELDS, await unitField(c, r?.unitId ?? null)], r);
};
const holidayBasis = async (c: HrTargetCtx) => fingerprint(await holidayRow(c.ctx, c.params.holidayId!));

const holidaysUpdate = defineHrOp({
  id: "holidays.update",
  method: "PATCH",
  path: "/holidays/{holidayId}",
  kind: "write",
  action: ACTION,
  summary: "Change a holiday. Only the fields sent change.",
  label: "แก้ไขวันหยุด",
  tool: { name: "hr_holidays_update", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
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
  summary: "Delete a holiday. The day becomes a normal working day. Can be added again.",
  label: "ลบวันหยุด",
  tool: { name: "hr_holidays_delete", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    params: holidayParam,
    target: holidayTarget,
    card: async (_i, c) => {
      const r = await holidayRow(c.ctx, c.params.holidayId!);
      return r ? [note(`ชนิด: ${kindTh(r.kind)}`), note("วันหยุด → วันทำงานปกติ")] : [];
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
async function presetMissing(c: HrTargetCtx): Promise<{ year: number; missing: string[]; total: number }> {
  const p = holidayPreset(c.input.year as number);
  if (!p) return { year: 0, missing: [], total: 0 };
  const have = new Set((await listHolidays(c.ctx, { year: p.year, scope: { unitIds: [] } })).map((h) => h.date.toISOString().slice(0, 10)));
  return { year: p.year, missing: p.days.map((d) => d.date).filter((d) => !have.has(d)), total: p.days.length };
}
const holidaysPreset = defineHrOp({
  id: "holidays.applyPreset",
  method: "POST",
  path: "/holidays/preset",
  kind: "write",
  action: ACTION,
  summary: `Add the fixed-date Thai public holidays of one year to the whole shop. Days that already have a shop-wide holiday are skipped. Lunar, substitution and special holidays are not included; add them one by one. Years available: ${HOLIDAY_PRESET_YEARS.join(", ")}.`,
  label: "ใส่ชุดวันหยุดราชการ",
  tool: { name: "hr_holidays_apply_preset", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    personGate: allBranches,
    target: async (c) => {
      const m = await presetMissing(c);
      if (!m.year) assertSaved({ ok: false, reason: LEAVE_TEXT.presetNone });
      return { ok: true, label: `ปี พ.ศ. ${m.year + 543} (ทั้งร้าน)` };
    },
    card: async (_i, c) => {
      const m = await presetMissing(c);
      return [line("year", "ปี", `พ.ศ. ${m.year + 543} (ค.ศ. ${m.year})`), note(`เพิ่ม ${m.missing.length} วัน · มีอยู่แล้ว ${m.total - m.missing.length} วัน`), ...(m.missing.length ? [note(`วันที่เพิ่ม: ${m.missing.map(dayTh).join(", ")}`)] : []), note("ไม่รวมวันจันทรคติและวันหยุดชดเชย")];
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
  shiftsCreate, shiftsUpdate, shiftsArchive,
  presetsList, policiesCreate, policiesUpdate, policiesSetPaid, policiesArchive, policiesAddPreset,
  holidaysCreate, holidaysUpdate, holidaysDelete, holidaysPreset,
];
