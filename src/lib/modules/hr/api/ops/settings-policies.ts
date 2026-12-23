// ops/settings-policies.ts — ค่าตั้งแบบ "ชุดเดียวต่อระบบ" ของงานบุคคล (ใบ HRAPI-5 · S12–S18 + P40)
//   บริการเดียวกับหน้าตั้งค่า — แต่ละตัวตรวจสิทธิ์/ทุกสาขา/ช่วงค่าเอง · ด่านของคน (personGate) = เงื่อนไขที่หน้าจอใช้โชว์ฟอร์มนั้น:
//     จุด/รอบลงเวลา · ตัดสินผล · วงจรพนักงาน = OWNER หรือคีย์ hr.employee.create ตรง ๆ (MANAGER ตามบทบาทไม่พอ) · ชั่วโมงปกติ = OWNER · ที่เหลือ = ผู้ตั้งค่าทุกสาขา
//   PATCH = ช่องที่ไม่ส่งคงเดิม (บริการรวมค่าใต้ล็อก) · PUT = ส่งครบทุกช่อง (บริการเขียนทับทั้งชุด ไม่มีการเดาค่าเดิม)
//   🔴 เปลี่ยนเงินของงวดที่ยังไม่อนุมัติ ⇒ channel tool + ยืนยัน 2 ชั้น: ชั่วโมงปกติ (ตัวหารค่าจ้าง) · ขั้นปัดนาที OT ที่จ่าย ·
//      เกณฑ์ตัดสินขาด/ออกก่อน/OT (judge-rules.ts → attendance-pay-rules.ts) · รอบลงเวลา (การผูกรอบเข้ากะ) — ช่องแจ้งเตือนล้วนแยกเป็น attendanceAlerts.put (แก้ตรงได้)
//   🔴 คีย์เรียก REST ตรงทำให้การป้องกันหย่อนลงไม่ได้ (ช่องอื่นของ op เดียวกันยังสั่งตรงได้): จุดลงเวลา (ปิดบังคับตำแหน่ง · รัศมีกว้างขึ้น · ย้ายพิกัด) · วงจรพนักงาน (ปิดการล้าง PIN / ถอนสิทธิ์)
//   🔴 การรับรองว่า "แจ้งพนักงานเรื่องเก็บตำแหน่งแล้ว" (PDPA) คนต้องติ๊กเองในหน้าตั้งค่า — op ไม่รับช่องนี้ ⇒ เปิดจุดครั้งแรกผ่าน API ไม่ได้
//   บริการที่ลากโมดูลหนัก (labor/lifecycle/line/ot/work-entries) โหลดใน handler
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrUnprocessable } from "../http-errors";
import { allBranches, bahtTh, defineHrOp, gates, type HrApiOp, type HrCardLine, line, change, ownerOnly, typed } from "../op";
import { serializeAttendancePolicy, serializeClockPolicy, serializeClockSite, serializeLaborSettings, serializeLifecyclePolicy, serializeLinePolicy, serializeOtPolicy } from "../serialize-settings";
import { assertSaved, assertWriteUnit, changeLines, type Field, fingerprint, ID, minutes, needsPerson, noRight, NOT_EMPTY, note, notEmpty, oneLine, onOff, SETTINGS_KEYS, SETTINGS_TEST as TEST, unitField } from "./settings-shared";
import { CLOCK_POLICY_RANGE } from "../../clock-rules";
import { canManageClockSettings, CLOCK_SETTINGS_TEXT, getAttendancePolicy, getClockPolicy, listClockSites, saveAttendancePolicy, saveClockPolicy, saveClockSite, type ClockSiteItem } from "../../clock-settings";
import { ATTENDANCE_POLICY_RANGE } from "../../judge-rules";
import { LABOR_BOUNDS, LABOR_TEXT } from "../../labor-rules";
import { LINE_CAP_RANGE } from "../../line-rules";
import { OT_POLICY_RANGE } from "../../ot-rules";
import { NORMAL_DAY_RANGE } from "../../work-entries-rules";

const SKILL = "hr_settings";
const ACTION = "hr.settings.write";
const ctxOf = (actor: ApiActor) => ({ tenantId: actor.tenantId, systemId: actor.systemId });
const int = (r: { min: number; max: number }) => z.number().int().min(r.min).max(r.max);
const oneOf = (list: readonly number[]) => z.union(list.map((n) => z.literal(n)) as unknown as [z.ZodLiteral<number>, z.ZodLiteral<number>]);
/** ผู้ตั้งค่าการลงเวลา/วงจรพนักงานที่ดูแลทุกสาขา (canManageClockSettings = เงื่อนไขเดียวกับ lifecycle canSeeLifecycle) */
const keyHolderAllBranches = gates(canManageClockSettings, allBranches);
/** ค่าตั้งทั้งชุดของระบบ */
const WIDE = async () => ({ ok: true as const, label: "ใช้ทั้งร้าน" });

// ═════════════ S12 จุดลงเวลาด้วยมือถือ ═════════════
const siteUnit = (param: string): string | null => (param === "all" ? null : param);
async function siteOf(actor: ApiActor, param: string): Promise<ClockSiteItem | null> {
  const r = await listClockSites(ctxOf(actor), await hrOpViewer(actor));
  if (!r.ok) throw hrForbidden(r.reason, "Not allowed to read the clock-in points.");
  return r.items.find((x) => x.unitId === siteUnit(param)) ?? null;
}
const noticeNeeded = (): ApiError =>
  nothingWritten(
    new ApiError(
      403, "human_confirmation_required",
      "เปิดลงเวลาด้วยมือถือของจุดนี้ครั้งแรก ต้องให้คนในร้านติ๊กรับรองเองว่าได้แจ้งพนักงานเรื่องการเก็บตำแหน่งแล้ว (PDPA) — ทำที่ ตั้งค่างานบุคคล > กติกาสายและ OT",
      "Switching mobile clock-in on for the first time needs a person to tick the staff privacy notice on the HR settings screen. Everything else can be set here first with mobileEnabled false.",
    ),
  );
const SITE_FIELDS: readonly Field[] = [
  ["mobileEnabled", "ลงเวลาด้วยมือถือ", onOff],
  ["gpsRequired", "ต้องอยู่ในรัศมีร้าน", onOff],
  ["radiusM", "รัศมี", (v: number) => `${v} เมตร`],
  ["minAccuracyM", "ความแม่นยำขั้นต่ำ", (v: number) => `${v} เมตร`],
];
/** ตำแหน่งใหม่ = ค่าที่ผู้เสนอส่งมาเอง · ตำแหน่งเดิมไม่แสดงพิกัด (มติ R3) และไม่บอกว่าตรงกับที่ส่งมาหรือไม่ (ไม่งั้นเดาพิกัดได้ · F3) */
function placeLines(i: { centerLat?: number | null; centerLng?: number | null }, cur: ClockSiteItem | null): HrCardLine[] {
  if (i.centerLat === undefined) return [];
  const f = ["centerLat", "centerLng"] as const;
  const had = !!cur && cur.centerLat !== null && cur.centerLng !== null;
  if (i.centerLat === null || typeof i.centerLng !== "number") return [change(f, "ตำแหน่งร้าน", had ? "ตำแหน่งที่ตั้งไว้แล้ว" : "ยังไม่ได้ตั้ง", "ล้างตำแหน่ง")];
  return [change(f, "ตำแหน่งร้าน", had ? "ตำแหน่งที่ตั้งไว้แล้ว" : "ยังไม่ได้ตั้ง", `ละติจูด ${i.centerLat} ลองจิจูด ${i.centerLng}`)];
}
/** ทำให้ลงเวลาหลวมขึ้นไหม (N8): เลิกบังคับตำแหน่ง · รัศมีกว้างขึ้น · รับสัญญาณที่แม่นยำน้อยลง · แตะพิกัดที่ตั้งไว้แล้ว (ไม่เทียบว่าต่างจากเดิม — คำตอบจะกลายเป็นตัวเดาพิกัด) */
const loosensSite = (i: { gpsRequired?: boolean; radiusM?: number; minAccuracyM?: number; centerLat?: number | null }, cur: ClockSiteItem | null): boolean => {
  const was = cur ?? NEW_SITE;
  return (i.gpsRequired === false && was.gpsRequired) || (i.radiusM ?? 0) > was.radiusM || (i.minAccuracyM ?? 0) > was.minAccuracyM || (i.centerLat !== undefined && !!cur && cur.centerLat !== null);
};
const NEW_SITE = { mobileEnabled: false, gpsRequired: true, radiusM: 150, minAccuracyM: 100 };
const clockSitesPut = defineHrOp({
  id: "clockSites.put",
  method: "PATCH",
  path: "/settings/clock-sites/{unitId}",
  kind: "write",
  action: ACTION,
  summary: "Set the mobile clock-in point of one branch, or of the whole shop (unitId = all). Only the fields sent change. Switching mobile clock-in on for the first time answers 403 human_confirmation_required: a person must tick the staff privacy notice in the app. The same answer is given to an API key that stops requiring the location, widens the radius, accepts a weaker accuracy or changes a location already set; propose those with the MCP tool. Stored coordinates are never returned, only locationSet.",
  label: "ตั้งจุดลงเวลาด้วยมือถือ",
  tool: { name: "hr_clock_sites_update", skill: SKILL, hint: "Never guess coordinates; ask the user for the shop location." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    personGate: canManageClockSettings,
    // การ์ดมีพิกัดร้าน จึงออกได้เฉพาะแชทส่วนตัวของผู้เสนอ (หน้าจอไม่ให้ผู้จัดการที่ไม่มีคีย์เห็น)
    private: (c) => typeof c.input.centerLat === "number",
    params: { unitId: { description: "Branch id (from hr_units_list), or the word all for the shop-wide point." } },
    target: async (c) => {
      const at = await assertWriteUnit(c, siteUnit(c.params.unitId!));
      const cur = await siteOf(c.actor, c.params.unitId!);
      if (c.input.mobileEnabled === true && !cur?.noticeAcceptedAt) throw noticeNeeded();
      const next = { mobileEnabled: c.input.mobileEnabled ?? cur?.mobileEnabled ?? false, gps: c.input.gpsRequired ?? cur?.gpsRequired ?? true, place: c.input.centerLat === undefined ? (cur?.centerLat ?? null) : c.input.centerLat };
      if (next.mobileEnabled && next.gps && next.place === null && c.actor.kind !== "user") throw hrUnprocessable(CLOCK_SETTINGS_TEXT.sCenter);
      return { ok: true, label: at };
    },
    card: async (i, c) => {
      const cur = await siteOf(c.actor, c.params.unitId!);
      return [...changeLines(c, SITE_FIELDS, cur ?? NEW_SITE), ...placeLines(i, cur)];
    },
    basis: async (c) => fingerprint(await siteOf(c.actor, c.params.unitId!)),
    doneTh: "บันทึกจุดลงเวลาด้วยมือถือแล้ว",
  },
  test: TEST,
  input: z
    .object({
      mobileEnabled: z.boolean().optional(),
      gpsRequired: z.boolean().optional().describe("true = staff must be inside the radius. Needs the shop location."),
      centerLat: z.number().min(-90).max(90).nullable().optional().describe("Shop latitude. Send together with centerLng, null clears both."),
      centerLng: z.number().min(-180).max(180).nullable().optional().describe("Shop longitude."),
      radiusM: z.number().int().min(30).max(2000).optional(),
      minAccuracyM: z.number().int().min(10).max(500).optional().describe("Worst phone accuracy accepted, metres."),
    })
    .strict()
    .refine(notEmpty, NOT_EMPTY)
    .refine((v) => (v.centerLat === undefined) === (v.centerLng === undefined) && (v.centerLat === null) === (v.centerLng === null), { message: "ต้องส่ง centerLat และ centerLng คู่กัน", path: ["centerLat"] }),
  auditTarget: ({ data }) => {
    const id = (data as { id?: unknown } | null)?.id;
    return typeof id === "string" ? { targetType: "HrClockSite", targetId: id } : null;
  },
  async handler({ actor, input, params }) {
    if (actor.kind === "apikey" && loosensSite(input, await siteOf(actor, params.unitId!)))
      throw needsPerson("เลิกบังคับตำแหน่ง ขยายรัศมี ลดความแม่นยำที่ต้องการ หรือเปลี่ยนตำแหน่งร้านที่ตั้งไว้แล้ว ทำให้ลงเวลานอกร้านได้ จึงต้องมีคนในร้านกดยืนยันก่อน", "Not requiring the location, a wider radius, a weaker accuracy or a change of the location already set lets staff clock in away from the shop, so a person must confirm it. Propose it with the MCP tool named in hint.", "hr_clock_sites_update");
    const r = await saveClockSite(ctxOf(actor), await hrOpViewer(actor), { ...input, unitId: siteUnit(params.unitId!) });
    if (!r.ok && r.reason === CLOCK_SETTINGS_TEXT.sNotice) throw noticeNeeded();
    assertSaved(r);
    return serializeClockSite(await siteOf(actor, params.unitId!));
  },
});

// ═════════════ S13 รอบลงเวลา ═════════════
const CLOCK_FIELDS: readonly Field[] = [
  ["earlyInMin", "เข้างานก่อนเริ่มกะได้", minutes],
  ["closeGraceMin", "ปิดรอบอัตโนมัติหลังเลิกกะ", minutes],
];
const clockPolicyPut = defineHrOp({
  id: "clockPolicy.put",
  method: "PATCH",
  path: "/settings/clock",
  kind: "write",
  action: ACTION,
  summary: "Set the shop-wide clock-in window. A person must confirm it: it decides which shift a clock-in belongs to, so days already closed may have to be recomputed and the work hours of open pay periods change: how early staff may clock in before a shift and how long after it an open round closes by itself. Only the fields sent change.",
  label: "ตั้งรอบลงเวลา",
  tool: { name: "hr_clock_policy_update", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    personGate: keyHolderAllBranches,
    target: WIDE,
    card: async (_i, c) => [...changeLines(c, CLOCK_FIELDS, await getClockPolicy(c.ctx)), note("มีผลกับการจับคู่การลงเวลาเข้ากะ — วันที่ปิดผลแล้วบางวันอาจต้องคิดผลใหม่ และชั่วโมงทำงานของงวดที่ยังไม่อนุมัติเปลี่ยนได้")],
    basis: async (c) => fingerprint(await getClockPolicy(c.ctx)),
    doneTh: "บันทึกรอบลงเวลาแล้ว",
  },
  test: TEST,
  input: z.object({ earlyInMin: int(CLOCK_POLICY_RANGE.earlyInMin).optional(), closeGraceMin: int(CLOCK_POLICY_RANGE.closeGraceMin).optional() }).strict().refine(notEmpty, NOT_EMPTY),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    assertSaved(await saveClockPolicy(ctx, await hrOpViewer(actor), input));
    return serializeClockPolicy(await getClockPolicy(ctx));
  },
});

// ═════════════ S14 การตัดสินผล/การเตือน ═════════════
const ATT_FIELDS: readonly Field[] = [
  ["absentAfterMin", "นับว่าไม่มาหลังเริ่มกะ", (v: number | null) => (v === null ? "ถึงเวลาเลิกกะ" : minutes(v))],
  ["earlyOutGraceMin", "ผ่อนผันออกก่อนเวลา", minutes],
  ["flagEarlyOut", "นับการออกก่อนเวลา", onOff],
  ["otStepMin", "ปัด OT ทีละ", minutes],
];
const ALERT_FIELDS: readonly Field[] = [
  ["notInAlertMin", "เตือนเมื่อยังไม่เข้างานหลังเริ่มกะ", minutes],
  ["alertsOn", "เตือนผู้จัดการ", onOff],
  ["alertEmployee", "เตือนตัวพนักงาน", onOff],
];
const attendancePolicyPut = defineHrOp({
  id: "attendancePolicy.put",
  method: "PATCH",
  path: "/settings/attendance",
  kind: "write",
  action: ACTION,
  summary: "Set the shop-wide rules that judge a day: absent after, early leave, overtime step. A person must confirm it: these figures feed the deductions of pay periods not approved yet, and days already closed whose result changes must be recomputed. Only the fields sent change. The alerts are a separate operation.",
  label: "ตั้งการตัดสินผลการลงเวลา",
  tool: { name: "hr_attendance_policy_update", skill: SKILL, risk: "DESTRUCTIVE", hint: "Alerts are changed with hr_attendance_alerts_update." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    personGate: keyHolderAllBranches,
    target: WIDE,
    card: async (_i, c) => [...changeLines(c, ATT_FIELDS, await getAttendancePolicy(c.ctx)), note("มีผลกับการหักเงินขาดงาน/ออกก่อนเวลา และชั่วโมงทำงานของงวดที่ยังไม่อนุมัติ — วันที่ปิดผลแล้วและผลเปลี่ยนต้องคิดผลใหม่")],
    basis: async (c) => fingerprint(await getAttendancePolicy(c.ctx)),
    doneTh: "บันทึกการตัดสินผลการลงเวลาแล้ว",
  },
  test: TEST,
  input: z
    .object({
      absentAfterMin: int(ATTENDANCE_POLICY_RANGE.absentAfterMin).nullable().optional().describe("null = only at the end of the shift."),
      earlyOutGraceMin: int(ATTENDANCE_POLICY_RANGE.earlyOutGraceMin).optional(),
      flagEarlyOut: z.boolean().optional(),
      otStepMin: oneOf(ATTENDANCE_POLICY_RANGE.otStepMin).optional(),
    })
    .strict()
    .refine(notEmpty, NOT_EMPTY),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    assertSaved(await saveAttendancePolicy(ctx, await hrOpViewer(actor), input));
    return serializeAttendancePolicy(await getAttendancePolicy(ctx));
  },
});

const attendanceAlertsPut = defineHrOp({
  id: "attendanceAlerts.put",
  method: "PATCH",
  path: "/settings/attendance/alerts",
  kind: "write",
  action: ACTION,
  summary: "Set the shop-wide not-clocked-in alerts: after how many minutes, and whether the managers and the employee are alerted. Only the fields sent change. Does not change how a day is judged or paid.",
  label: "ตั้งการเตือนยังไม่เข้างาน",
  tool: { name: "hr_attendance_alerts_update", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    personGate: keyHolderAllBranches,
    target: WIDE,
    card: async (_i, c) => changeLines(c, ALERT_FIELDS, await getAttendancePolicy(c.ctx)),
    basis: async (c) => fingerprint(await getAttendancePolicy(c.ctx)),
    doneTh: "บันทึกการเตือนยังไม่เข้างานแล้ว",
  },
  test: TEST,
  input: z
    .object({
      notInAlertMin: int(ATTENDANCE_POLICY_RANGE.notInAlertMin).optional(),
      alertsOn: z.boolean().optional().describe("Alert the managers."),
      alertEmployee: z.boolean().optional().describe("Alert the employee too."),
    })
    .strict()
    .refine(notEmpty, NOT_EMPTY),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    assertSaved(await saveAttendancePolicy(ctx, await hrOpViewer(actor), input));
    return serializeAttendancePolicy(await getAttendancePolicy(ctx));
  },
});

// ═════════════ S15 นโยบาย OT (ขั้นปัดนาที = เงิน) ═════════════
const OT_FIELDS: readonly Field[] = [
  ["afterHours", "ยื่นย้อนหลังได้ไม่เกิน", (v: number) => `${v} ชั่วโมง`],
  ["maxAheadDays", "ยื่นล่วงหน้าได้ไม่เกิน", (v: number) => `${v} วัน`],
  ["otRoundMin", "ปัดนาที OT ที่จ่ายลงทีละ", minutes],
];
const otPolicyNow = async (ctx: { tenantId: string; systemId: string }) => (await import("../../ot")).getOtPolicy(ctx);
const otPolicyPut = defineHrOp({
  id: "otPolicy.put",
  method: "PATCH",
  path: "/settings/ot",
  kind: "write",
  action: ACTION,
  summary: "Set the shop-wide overtime request rules: how late and how far ahead a request may be filed, and the step paid overtime minutes are rounded down to (changes overtime pay not settled yet). Only the fields sent change.",
  label: "ตั้งกฎคำขอ OT",
  tool: { name: "hr_ot_policy_update", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    personGate: allBranches,
    target: WIDE,
    card: async (i, c) => [...changeLines(c, OT_FIELDS, await otPolicyNow(c.ctx)), ...(i.otRoundMin === undefined ? [] : [note("มีผลกับค่า OT ที่ยังไม่ได้คิดเงิน")])],
    basis: async (c) => fingerprint(await otPolicyNow(c.ctx)),
    doneTh: "บันทึกกฎคำขอ OT แล้ว",
  },
  test: TEST,
  input: z
    .object({ afterHours: int(OT_POLICY_RANGE.afterHours).optional().describe("Hours after the overtime ended in which it can still be filed."), maxAheadDays: int(OT_POLICY_RANGE.maxAheadDays).optional(), otRoundMin: oneOf(OT_POLICY_RANGE.otRoundMin).optional() })
    .strict()
    .refine(notEmpty, NOT_EMPTY),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    assertSaved(await (await import("../../ot")).saveOtPolicy(ctx, await hrOpViewer(actor), input));
    return serializeOtPolicy(await otPolicyNow(ctx));
  },
});

// ═════════════ S16 ค่าแรงต่อยอดขาย ═════════════
const pct = (v: number): string => `${v / 10}%`;
const LABOR_FIELDS: readonly Field[] = [
  ["targetTenths", "เป้าค่าแรงต่อยอดขาย", pct],
  ["splhSatang", "ยอดขายต่อคนต่อชั่วโมง", (v: number | null) => (v === null ? "ไม่ตั้ง" : bahtTh(v))],
  ["minStaff", "คนขั้นต่ำต่อชั่วโมง", (v: number) => `${v} คน`],
];
async function laborNow(actor: ApiActor) {
  const r = await (await import("../../labor")).getLaborSettings(ctxOf(actor), await hrOpViewer(actor));
  if (!r.ok) throw hrForbidden(r.reason, "Not allowed to read the labour-cost settings.");
  return r.settings;
}
const laborSettingsPut = defineHrOp({
  id: "laborSettings.put",
  method: "PUT",
  path: "/settings/labor",
  kind: "write",
  action: ACTION,
  summary: "Set the labour-cost targets of the dashboards and the roster: target labour cost of sales in tenths of a percent (280 = 28%), sales per staff-hour in satang (whole baht, null = not used) and minimum staff per hour. Send all three. Does not change anyone's pay.",
  label: "ตั้งเป้าค่าแรงต่อยอดขาย",
  tool: { name: "hr_labor_settings_update", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    personGate: allBranches,
    money: true,
    target: WIDE,
    card: async (_i, c) => changeLines(c, LABOR_FIELDS, await laborNow(c.actor)),
    basis: async (c) => fingerprint(await laborNow(c.actor)),
    doneTh: "บันทึกเป้าค่าแรงต่อยอดขายแล้ว",
  },
  test: TEST,
  input: z
    .object({
      targetTenths: z.number().int().min(LABOR_BOUNDS.targetTenths[0]).max(LABOR_BOUNDS.targetTenths[1]),
      splhSatang: z.number().int().min(LABOR_BOUNDS.splhSatang[0]).max(LABOR_BOUNDS.splhSatang[1]).multipleOf(100).nullable(),
      minStaff: z.number().int().min(LABOR_BOUNDS.minStaff[0]).max(LABOR_BOUNDS.minStaff[1]),
    })
    .strict(),
  async handler({ actor, input }) {
    const r = await (await import("../../labor")).setLaborSettings(ctxOf(actor), await hrOpViewer(actor), input);
    assertSaved(r, [LABOR_TEXT.no, LABOR_TEXT.settingsNo]);
    return serializeLaborSettings(r.settings);
  },
});

// ═════════════ S17 วงจรพนักงาน ═════════════
type KanbanIn = { enabled: boolean; boardId: string | null };
type TemplateRow = { key: string; title: string; dueDays: number };
const lifeNow = async (ctx: { tenantId: string; systemId: string }) => (await import("../../lifecycle")).getLifecyclePolicy(ctx);
const KEPT_MAX = 300;
/** แม่แบบ: จำนวนข้อ แล้วบรรทัดละข้อที่เพิ่ม (บอกตำแหน่ง) / ตัด / แก้ · ข้อเดิมสลับลำดับกัน = บอกเสมอ แม้มีการเพิ่มหรือตัดพร้อมกัน (F4 N6) */
function templateLines(field: string, label: string, before: TemplateRow[], after: TemplateRow[] | undefined): HrCardLine[] {
  if (!after) return [];
  const [was, now] = [new Map(before.map((r) => [r.key, r])), new Set(after.map((r) => r.key))];
  const row = (r: TemplateRow) => `${typed(r.title)} ภายใน ${r.dueDays} วัน`;
  const kept = (rows: TemplateRow[], other: (k: string) => boolean) => rows.map((r) => r.key).filter(other).join();
  const moved = kept(before, (k) => now.has(k)) !== kept(after, (k) => was.has(k));
  const at = (th: string): HrCardLine => ({ f: field, th: `${label} — ${th}` });
  const items = [
    ...after.flatMap((r, i) => {
      const b = was.get(r.key);
      if (!b) return [at(`เพิ่มเป็นข้อที่ ${i + 1}: ${row(r)}`)];
      return b.title !== r.title || b.dueDays !== r.dueDays ? [at(`แก้ข้อที่ ${i + 1}: ${row(b)} → ${row(r)}`)] : [];
    }),
    ...before.filter((r) => !now.has(r.key)).map((r) => at(`ตัด: ${typed(r.title)}`)),
    ...(moved ? [at(`เรียงข้อเดิมใหม่เป็น: ${after.filter((r) => was.has(r.key)).map((r) => typed(r.title)).join(" ")}`)] : []),
  ];
  // ทุกข้อที่ส่งมาต้องอยู่บนการ์ด — ข้อที่ไม่เปลี่ยนก็บันทึกซ้ำพร้อมกัน (L3) · แม่แบบยาว: บอกจำนวนพอ เพราะเทียบแล้วว่าตรงกับที่บันทึกอยู่ทุกตัว (HRAPI-INT-3 X4)
  const rest = after.filter((r) => was.get(r.key)?.title === r.title && was.get(r.key)?.dueDays === r.dueDays);
  const keptTh = rest.map((r) => typed(r.title)).join(" ");
  return [{ ...line(field, label, `${before.length} → ${after.length} ข้อ${items.length ? "" : " (เท่าเดิม)"}`), same: !items.length }, ...items, ...(rest.length ? [{ ...at(`คงเดิม ${rest.length} ข้อ${keptTh.length <= KEPT_MAX ? `: ${keptTh}` : " ไม่มีการแก้ข้อความหรือจำนวนวัน"}`), kept: rest.map((r) => r.title) }] : [])];
}
const LIFE_FIELDS: readonly Field[] = [
  ["probationLeadDays", "แจ้งก่อนครบทดลองงาน", (v: number) => `${v} วัน`],
  ["contractLeadDays", "แจ้งก่อนสัญญาหมด", (v: number) => `${v} วัน`],
  ["assignTo", "การ์ดไปที่", (v: string) => (v === "OWNER" ? "เจ้าของร้าน" : "ผู้จัดการสาขา")],
  ["autoRevokePin", "ล้าง PIN เมื่อสิ้นสุดการจ้าง", onOff],
  ["revokeAppAccess", "ถอนสิทธิ์บัญชีเลขา เมื่อสิ้นสุดการจ้าง", onOff],
];
const template = z
  .array(z.object({ key: z.string().regex(/^[a-z0-9_]{1,32}$/).describe("Stable key; keep it when renaming a row."), title: oneLine(1, 80, "|"), dueDays: z.number().int().min(0).max(90) }).strict())
  .min(1)
  .max(20)
  .refine((rows) => new Set(rows.map((r) => r.key)).size === rows.length, { message: "รหัส (key) ของแต่ละข้อต้องไม่ซ้ำกัน" });
const lifecyclePolicyPut = defineHrOp({
  id: "lifecyclePolicy.put",
  method: "PATCH",
  path: "/settings/lifecycle",
  kind: "write",
  action: ACTION,
  summary: "Set the shop-wide employee lifecycle rules: reminder days, task-board cards, what happens to the PIN and the Lekha account when employment ends, and the joining and leaving checklists. Only the fields sent change; a checklist sent replaces the whole checklist. Only the shop owner can switch the two automatic revocations off, and an API key cannot do it directly (403 human_confirmation_required; propose it with the MCP tool).",
  label: "ตั้งค่าวงจรพนักงาน",
  tool: { name: "hr_lifecycle_policy_update", skill: SKILL, hint: "Read the current checklists first; a checklist is replaced as a whole." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    private: { none: "หัวข้อรายการตรวจเป็นแม่แบบของทั้งร้าน ไม่ใช่เรื่องของพนักงานคนใด" },
    personKeys: SETTINGS_KEYS,
    personGate: keyHolderAllBranches,
    target: async (c) => {
      const L = await import("../../lifecycle");
      const [cur, v] = [await L.getLifecyclePolicy(c.ctx), await hrOpViewer(c.actor)];
      if ((["autoRevokePin", "revokeAppAccess"] as const).some((k) => c.input[k] === false && cur[k]) && v.role !== "OWNER") return noRight(L.LIFE_TEXT.ownerSwitch);
      const kb = c.input.kanban as KanbanIn | undefined;
      if (kb && c.actor.kind !== "user" && ((kb.enabled && !kb.boardId) || (kb.boardId && !(await L.lifecycleBoards(c.ctx, v)).some((b) => b.id === kb.boardId)))) throw hrUnprocessable(L.LIFE_TEXT.board);
      return WIDE();
    },
    card: async (i, c) => {
      const L = await import("../../lifecycle");
      const cur = await L.getLifecyclePolicy(c.ctx);
      const kb = i.kanban as KanbanIn | undefined;
      const names = new Map(kb ? (await L.lifecycleBoards(c.ctx, await hrOpViewer(c.actor))).map((b) => [b.id, b.name]) : []);
      const board = (k: KanbanIn) => `${onOff(k.enabled)}${k.boardId ? ` (บอร์ด ${typed(names.get(k.boardId)) ?? "ที่ไม่พบแล้ว"})` : ""}`;
      return [
        ...changeLines(c, LIFE_FIELDS, cur),
        ...(kb ? [change("kanban", "สร้างการ์ดในบอร์ดงาน", board(cur.kanban), board(kb), [`${cur.kanban.enabled}|${cur.kanban.boardId ?? ""}`, `${kb.enabled}|${kb.boardId ?? ""}`])] : []),
        ...templateLines("onboardingTemplate", "รายการรับพนักงานใหม่", cur.onboardingTemplate, i.onboardingTemplate as TemplateRow[] | undefined),
        ...templateLines("offboardingTemplate", "รายการออกจากงาน", cur.offboardingTemplate, i.offboardingTemplate as TemplateRow[] | undefined),
      ];
    },
    basis: async (c) => fingerprint(await lifeNow(c.ctx)),
    doneTh: "บันทึกค่าตั้งวงจรพนักงานแล้ว",
  },
  test: TEST,
  input: z
    .object({
      probationLeadDays: z.number().int().min(0).max(90).optional(),
      contractLeadDays: z.number().int().min(0).max(180).optional(),
      assignTo: z.enum(["UNIT_MANAGER", "OWNER"]).optional().describe("Who gets the reminder cards."),
      kanban: z.object({ enabled: z.boolean(), boardId: ID.nullable() }).strict().optional().describe("boardId from GET /settings/lifecycle/boards; required when enabled."),
      autoRevokePin: z.boolean().optional(),
      revokeAppAccess: z.boolean().optional(),
      onboardingTemplate: template.optional(),
      offboardingTemplate: template.optional(),
    })
    .strict()
    .refine(notEmpty, NOT_EMPTY),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const L = await import("../../lifecycle");
    if (actor.kind === "apikey") {
      const cur = await L.getLifecyclePolicy(ctx);
      if ((["autoRevokePin", "revokeAppAccess"] as const).some((k) => input[k] === false && cur[k]))
        throw needsPerson("ปิดการล้าง PIN หรือการถอนสิทธิ์บัญชีอัตโนมัติ ทำให้คนที่พ้นสภาพยังเข้าระบบได้ จึงต้องมีเจ้าของร้านกดยืนยันก่อน", "Switching off the automatic PIN reset or access removal leaves former staff with access, so the shop owner must confirm it. Propose it with the MCP tool named in hint.", "hr_lifecycle_policy_update");
    }
    assertSaved(await L.saveLifecyclePolicy(ctx, await hrOpViewer(actor), input), [L.LIFE_TEXT.ownerSwitch]);
    return serializeLifecyclePolicy(await lifeNow(ctx));
  },
});
const lifecycleBoardsList = defineHrOp({
  id: "lifecycleBoards.list",
  method: "GET",
  path: "/settings/lifecycle/boards",
  kind: "read",
  action: "hr.settings.read",
  summary: "Active task boards that the lifecycle rules can create cards on (id and name): boards of every task-board system of the shop, like the settings screen, not only of one system. Use id as kanban.boardId.",
  label: "บอร์ดงานสำหรับวงจรพนักงาน",
  tool: { name: "hr_lifecycle_boards_list", skill: SKILL },
  hr: { channel: "rest+tool", personKeys: SETTINGS_KEYS, personGate: canManageClockSettings },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const rows = await (await import("../../lifecycle")).lifecycleBoards(ctxOf(actor), await hrOpViewer(actor));
    return rows.map((b) => ({ id: b.id, name: b.name }));
  },
});

// ═════════════ S18 แจ้งเตือน LINE ═════════════
const lineNow = async (ctx: { tenantId: string; systemId: string }) => (await import("../../line-link")).linePolicyOf(ctx);
const EVENT_TH = { ROSTER: "ตารางกะ", LEAVE: "ผลใบลา", OT: "ผลคำขอ OT", SWAP: "สลับกะ", SLIP: "สลิปเงินเดือน" } as const;
const eventsTh = (v: Record<string, boolean>): string => Object.entries(EVENT_TH).filter(([k]) => v[k]).map(([, l]) => l).join(", ") || "ไม่ส่งเรื่องใดเลย";
const LINE_FIELDS: readonly Field[] = [
  ["enabled", "แจ้งเตือนพนักงานทาง LINE", onOff],
  ["events", "เรื่องที่ส่ง", eventsTh],
  ["mode", "รูปแบบการส่ง", (v: string) => (v === "DIGEST" ? "สรุปวันละครั้ง" : "ส่งทันที")],
  ["digestAt", "เวลาส่งสรุป", (v: string) => `${v} น.`],
  ["monthlyCap", "เพดานต่อเดือน", (v: number) => `${v} ข้อความ`],
];
const on = z.boolean();
const linePolicyPut = defineHrOp({
  id: "linePolicy.put",
  method: "PUT",
  path: "/settings/line",
  kind: "write",
  action: ACTION,
  summary: "Set LINE notifications to staff for the whole shop. Send every field. Switching off (or switching one kind off) drops the messages of that kind that are still waiting. Messages use the LINE quota of the shop.",
  label: "ตั้งแจ้งเตือนพนักงานทาง LINE",
  tool: { name: "hr_line_policy_update", skill: SKILL },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: SETTINGS_KEYS,
    personGate: allBranches,
    target: async (c) => {
      if (c.input.unitId !== null) await assertWriteUnit(c, c.input.unitId);
      return WIDE();
    },
    card: async (_i, c) => {
      const cur = await lineNow(c.ctx);
      const i = c.input as { enabled: boolean; events: Record<string, boolean>; mode: string };
      const [, , unitText] = await unitField(c, cur.unitId);
      const drops = (cur.enabled && !i.enabled) || Object.keys(EVENT_TH).some((k) => cur.events[k as keyof typeof EVENT_TH] && !i.events[k]) || (cur.mode === "DIGEST" && i.mode !== "DIGEST");
      return [...changeLines(c, [...LINE_FIELDS, ["unitId", "OA สำรอง", (v: string | null) => (v === null ? "ไม่ใช้" : unitText(v as never))]], cur), ...(drops ? [note("ข้อความที่รอส่งของส่วนที่ปิดจะถูกยกเลิก")] : [])];
    },
    basis: async (c) => fingerprint(await lineNow(c.ctx)),
    doneTh: "บันทึกการแจ้งเตือนพนักงานทาง LINE แล้ว",
  },
  test: TEST,
  input: z
    .object({
      enabled: on,
      events: z.object({ ROSTER: on, LEAVE: on, OT: on, SWAP: on, SLIP: on }).strict().describe("What to send: roster, leave result, overtime result, shift swap, payslip."),
      mode: z.enum(["IMMEDIATE", "DIGEST"]),
      digestAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("HH:MM of the daily summary (used in DIGEST mode)."),
      monthlyCap: int(LINE_CAP_RANGE).describe("Messages per month; sending stops at the cap."),
      unitId: ID.nullable().describe("Branch whose LINE account is used when an employee's branch has none, null = none."),
    })
    .strict(),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const N = await import("../../line-notify");
    assertSaved(await N.saveLineNotifyPolicy(ctx, await hrOpViewer(actor), input), [N.LINE_SETTINGS_TEXT.noPermission, N.LINE_SETTINGS_TEXT.shopWide]);
    return serializeLinePolicy(await lineNow(ctx));
  },
});

// ═════════════ P40 ชั่วโมงทำงานปกติต่อวัน (ตัวหารค่าจ้างต่อชั่วโมง) ═════════════
const normalNow = async (ctx: { tenantId: string; systemId: string }) => ({ normalMinutesPerDay: await (await import("../../work-entries")).getNormalMinutesPerDay(ctx) });
const hoursTh = (v: number): string => `${Math.floor(v / 60)} ชม.${v % 60 ? ` ${v % 60} นาที` : ""} (${v} นาที)`;
const normalMinutesPut = defineHrOp({
  id: "normalMinutes.put",
  method: "PUT",
  path: "/settings/normal-minutes",
  kind: "write",
  action: ACTION,
  summary: "Set the normal working minutes per day (60 to 720). It is the divisor of hourly pay: overtime, late and absence deductions of periods not approved yet change. Only the shop owner can confirm it. Work hours of open periods must be pulled again afterwards.",
  label: "ตั้งชั่วโมงทำงานปกติต่อวัน",
  tool: { name: "hr_normal_minutes_update", skill: SKILL, risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: SETTINGS_KEYS,
    personGate: ownerOnly,
    target: WIDE,
    card: async (_i, c) => [...changeLines(c, [["normalMinutesPerDay", "ชั่วโมงทำงานปกติต่อวัน", hoursTh]], await normalNow(c.ctx)), note("เปลี่ยนค่าจ้างต่อชั่วโมง OT และรายการหักของงวดที่ยังไม่อนุมัติ")],
    basis: async (c) => fingerprint(await normalNow(c.ctx)),
    doneTh: "บันทึกชั่วโมงทำงานปกติต่อวันแล้ว — กด 'ดึงชั่วโมงทำงาน' ใหม่ในงวดที่ยังไม่อนุมัติ",
  },
  test: TEST,
  input: z.object({ normalMinutesPerDay: int(NORMAL_DAY_RANGE) }).strict(),
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const W = await import("../../work-entries");
    const r = await W.setNormalMinutesPerDay(ctx, await hrOpViewer(actor), input.normalMinutesPerDay);
    assertSaved(r, [W.WE_TEXT.normalOwner]);
    return normalNow(ctx);
  },
});

export const SETTINGS_POLICY_OPS: HrApiOp[] = [clockSitesPut, clockPolicyPut, attendancePolicyPut, attendanceAlertsPut, otPolicyPut, laborSettingsPut, lifecycleBoardsList, lifecyclePolicyPut, linePolicyPut, normalMinutesPut];
