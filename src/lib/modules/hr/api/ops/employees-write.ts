// ops/employees-write.ts — เพิ่ม/แก้ทะเบียนพนักงาน · กู้คืน · ตารางประจำ · ล้าง PIN · เลิกผูก LINE (ใบ HRAPI-4 · E10 E11 E12 E14 E17 E18 E25)
//   บริการ = ตัวห่อที่มีด่านของหน้าจอ (employees-gated.ts · line-link.ts adminUnlinkLine) · พนักงาน = สาขาประจำในขอบเขตเท่านั้น
//   🔴 ช่องที่รับ = ข้อมูลหลักที่ไม่อ่อนไหวเท่านั้น (มติผู้คุม): ไม่มีเบอร์ อีเมล ที่อยู่ วันเกิด เลขบัตร ประกันสังคม ธนาคาร ผู้ติดต่อฉุกเฉิน เอกสาร หมายเหตุ — ส่งมา = 422
//   🔴 มติผู้คุม HRAPI-24-FIX: ช่องที่เปลี่ยนค่าจ้างของงวดที่ยังไม่อนุมัติ (วันเริ่มงาน สาขา) หรือชื่อผู้รับเงิน (ชื่อ) และตารางประจำ/กู้คืน = ต้องมีคนกดยืนยัน — คีย์ยิง REST ตรง = 403
//   ช่องที่ไม่ส่ง = ไม่แตะ · PIN: ล้างได้อย่างเดียว ตั้งไม่ได้ (R3)
import { z } from "zod";
import { actorAuditId, actorAuditType, type ApiActor } from "@/lib/api/actor";
import { writeAudit } from "@/lib/core/audit";
import { formatThaiDateFull, formatThaiDateTimeFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { assertDone, dayKey, employeeBasis, employeeTarget, engineVersionOf, homeRow, pinStateOf, scheduleSince, type MasterRow } from "../employee-target";
import { hrConfirmFirst, hrForbidden, hrNotFound, hrStateConflict, hrUnprocessable } from "../http-errors";
import { change, defineHrOp, HR_DAY, line, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeEmployeeCreated, serializeEmployeeUpdated, serializeRestored, serializeScheduleSaved, serializeUnlinked } from "../serialize-employees";
import { hrHomeTarget } from "../../action-gates";
import { punchStateOf } from "../../decision-view";
import { clearEmployeePinAs, createEmployeeAs, getWorkScheduleAs, restoreEmployeeAs, saveEmployeeProfileAs, setWorkScheduleAs } from "../../employees-gated";
import { branchGate, canHr, gateAuthOf, refusedBy } from "../../gated-common";
import { adminUnlinkLine, employeeLineStatus } from "../../line-link";
import { HR_NAME_BAD, HR_NAME_BAD_TEXT } from "../../privacy-shared";
import { unitNamesOf } from "../../scope";

const TEST = "qc-hr-api-4";
const SCOPE = "hr.employee.write";
const KEYS = ["hr.employee.create"] as const;
const NONE = z.object({}).strict();
/** รหัส: ช่องว่างต้องไม่กลายเป็น "ไม่ระบุสาขา" (F6) — รูปเดียวกับ HR_ID ของ wip/hr-api-5fix (รวมแล้วเปลี่ยนไปใช้ตัวกลาง) */
const ID = z.string().regex(/^[\w.-]{1,64}$/, { message: "รหัสไม่ถูกต้อง" });
const NAME = z.string().trim().min(1).max(200).refine((v) => !HR_NAME_BAD.test(v), { message: HR_NAME_BAD_TEXT });
const SHORT = z.string().trim().max(120);
const REASON = z.string().trim().min(5).max(300).describe("Why (at least 5 characters). Shown on the confirmation card and stored in the audit log.");
const info = (th: string): HrCardLine => ({ f: [], th });
const NO_UNIT = "ยังไม่ระบุสาขาประจำ";
const TYPE_TH: Readonly<Record<string, string>> = { FULL_TIME: "ประจำเต็มเวลา", PART_TIME: "พาร์ทไทม์", CONTRACT: "สัญญาจ้าง", DAILY: "รายวัน", PROBATION: "ทดลองงาน" };
const STATUS_TH: Readonly<Record<string, string>> = { PROBATION: "ทดลองงาน", ACTIVE: "ประจำ", ENDED: "สิ้นสุดการจ้าง" };
const thDay = (d: string | null | undefined): string | null => (d ? formatThaiDateFull(d) : null);
const auditEmployee = ({ params }: { params: Record<string, string> }) => ({ targetType: "HrEmployee", targetId: params.employeeId ?? "" });

/** ค่าเดิม → ค่าใหม่ของช่องที่แก้ (F8) — แถวประวัติแยกจาก `hr.api.*` ของแกน เพราะแกนเก็บแค่ opId/requestId · ช่องไม่อ่อนไหวเท่านั้น */
async function auditChange(actor: ApiActor, opId: string, employeeId: string, before: Record<string, unknown>, after: Record<string, unknown>): Promise<void> {
  await writeAudit({ tenantId: actor.tenantId, actorType: actorAuditType(actor), actorId: actorAuditId(actor), action: `hr.api.${opId}.changes`, targetType: "HrEmployee", targetId: employeeId, before: before as never, after: { systemId: actor.systemId, ...after } as never });
}
async function unitText(tenantId: string, unitId: unknown): Promise<string> {
  if (typeof unitId !== "string" || !unitId) return NO_UNIT;
  return (await unitNamesOf(tenantId, [unitId])).get(unitId) ?? "ไม่พบสาขา";
}
/** สาขาประจำปลายทางต้องเป็นของร้านและอยู่ในขอบเขตของผู้กระทำ (ไม่ระบุ = ผู้ดูแลทุกสาขาเท่านั้น) — ไม่ผ่าน = โยน */
async function assertHomeUnit(c: Pick<HrTargetCtx, "actor" | "ctx">, unitId: unknown): Promise<void> {
  const v = await hrOpViewer(c.actor);
  const home = await branchGate(() => hrHomeTarget(gateAuthOf(v), c.ctx, typeof unitId === "string" ? unitId : null));
  if (refusedBy(home)) throw home.code === "BRANCH_NOT_FOUND" ? hrUnprocessable(home.reason ?? "") : hrForbidden(home.reason ?? "", "This branch is outside the acting person's branches.");
  if (!canHr(v, KEYS[0], home.value.checkUnit)) throw hrForbidden("บัญชีนี้ยังไม่มีสิทธิ์จัดการพนักงานของสาขานี้", "The acting person may not manage employees of this branch.");
}

const create = defineHrOp({
  id: "employees.create",
  method: "POST",
  path: "/employees",
  kind: "write",
  action: SCOPE,
  summary: "Register a new employee (name, position, home branch). The employee starts as ACTIVE without a PIN, app account, schedule or salary. Use PATCH /employees/{employeeId} for the other fields. Contact, identity and bank details are not accepted through the API.",
  label: "เพิ่มพนักงาน",
  tool: { name: "hr_employees_create", skill: "hr", hint: "Look for the person with hr_employees_list first, so nobody is registered twice." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: KEYS,
    private: { none: "ชื่อ ตำแหน่ง และรหัสในทะเบียน — ทุกคนที่กดยืนยันได้เห็นอยู่แล้ว" },
    target: async (c) => {
      await assertHomeUnit(c, c.input.unitId);
      return { ok: true, label: String(c.input.name) };
    },
    card: async (i, { ctx }) => [line("name", "ชื่อ", i.name), line("position", "ตำแหน่ง", i.position), line("unitId", "สาขาประจำ", await unitText(ctx.tenantId, i.unitId))],
    doneTh: "เพิ่มพนักงานแล้ว — ตั้ง PIN เงินเดือน และตารางงานต่อที่หน้าจอ",
  },
  test: TEST,
  input: z
    .object({
      name: NAME.describe("Full name."),
      position: SHORT.optional().describe("Job title."),
      unitId: ID.optional().describe("Home branch (from GET /units). Leave it out only when the branch is not decided yet."),
    })
    .strict(),
  auditTarget: ({ data }) => {
    const id = (data as { employeeId?: unknown } | null)?.employeeId;
    return typeof id === "string" ? { targetType: "HrEmployee", targetId: id } : null;
  },
  async handler({ actor, input }) {
    const r = await createEmployeeAs(ctxOf(actor), await hrOpViewer(actor), { name: input.name, position: input.position ?? null, unitId: input.unitId ?? null });
    assertDone(r);
    return serializeEmployeeCreated(r);
  },
});

// ── แก้ทะเบียน (แทนปุ่ม "บันทึกข้อมูล" E11 และ "บันทึก" ของฟอร์มโปรไฟล์ E12 — ช่องของ E11 เป็นส่วนย่อยของ E12) ──
/** [ช่อง, ป้าย, ค่าเดิมจากแถว, แปลงเป็นข้อความ] */
const FIELDS: readonly (readonly [string, string, (r: MasterRow) => unknown, (v: unknown) => string | null])[] = [
  ["name", "ชื่อ", (r) => r.name, (v) => v as string],
  ["nickname", "ชื่อเล่น", (r) => r.nickname, (v) => v as string | null],
  ["code", "รหัสพนักงาน", (r) => r.code, (v) => v as string | null],
  ["position", "ตำแหน่ง", (r) => r.position, (v) => v as string | null],
  ["department", "แผนก", (r) => r.department, (v) => v as string | null],
  ["employmentType", "ประเภทการจ้าง", (r) => r.employmentType, (v) => (v ? (TYPE_TH[String(v)] ?? String(v)) : null)],
  ["startDate", "วันเริ่มงาน", (r) => dayKey(r.startDate), (v) => thDay(v as string | null)],
  ["probationEndAt", "วันครบทดลองงาน", (r) => dayKey(r.probationEndAt), (v) => thDay(v as string | null)],
  ["contractEndAt", "วันสิ้นสุดสัญญา", (r) => dayKey(r.contractEndAt), (v) => thDay(v as string | null)],
  ["employmentStatus", "สถานะการจ้าง", (r) => r.employmentStatus, (v) => (v ? (STATUS_TH[String(v)] ?? String(v)) : null)],
];
const PROBATION_TH = "ผ่านทดลองงานต้องใช้คำสั่งยืนยันผ่านทดลองงาน (มีด่านและประวัติของตัวเอง) — แก้สถานะตรงนี้ไม่ได้";
/** ทดลองงาน → ประจำ ของคนที่ยังทำงาน = คำสั่ง employees.confirmProbation เท่านั้น */
function assertStatusStep(row: MasterRow, status: unknown): void {
  if (status === "ACTIVE" && row.active && row.employmentStatus === "PROBATION") throw hrStateConflict(PROBATION_TH);
}
/** ช่องที่คีย์เปลี่ยนตรงไม่ได้ (B2 F9) */
const PAY_FIELDS = ["startDate", "unitId", "name"] as const;
const HUMAN_TOOL = "hr_employees_update";
function assertKeyMay(actor: ApiActor, row: MasterRow, input: Readonly<Record<string, unknown>>): void {
  if (actor.kind !== "apikey") return;
  const hit = PAY_FIELDS.filter((f) => input[f] !== undefined);
  if (hit.length) throw hrConfirmFirst(HUMAN_TOOL, `ช่อง ${hit.join(", ")} มีผลกับเงินเดือนของงวดที่ยังไม่อนุมัติหรือชื่อผู้รับเงินในไฟล์ธนาคาร`, `The field(s) ${hit.join(", ")} can change pay of an open period or the payee name of the bank file. Nothing was written; send the other fields without them.`);
  if (input.employmentStatus === "PROBATION" && row.active && row.employmentStatus !== "PROBATION") throw hrConfirmFirst(HUMAN_TOOL, "การเปลี่ยนคนที่ทำงานอยู่กลับเป็นทดลองงานเป็นเรื่องสถานะการจ้าง", "Putting a working employee back on probation changes their employment status.");
}
/** ผลของช่องที่กระทบเงิน — คนกดต้องเห็นก่อน */
async function effectLines(c: HrTargetCtx, i: Record<string, unknown>): Promise<HrCardLine[]> {
  const out: HrCardLine[] = [];
  if (i.startDate !== undefined) out.push(info(`ผลของวันเริ่มงาน: วันก่อนวันเริ่มไม่ถูกคิดเวลาทำงาน · เริ่มหลังวันสุดท้ายของงวด = ไม่อยู่ในรอบจ่ายงวดนั้น · เริ่มกลางเดือน = ${(await engineVersionOf(c)) === 2 ? "ได้เงินเดือนตามสัดส่วนวัน (ไม่มีวันเริ่ม = ได้เต็มเดือน)" : "เครื่องเงินเดือนรุ่น 1 จ่ายเต็มเดือน แค่ติดธงให้ตรวจ"} — มีผลกับทุกงวดที่ยังไม่อนุมัติ`));
  if (i.unitId !== undefined) out.push(info("ผลของสาขา: วันหยุดของสาขาใหม่ใช้กับทุกวันของงวดที่ยังไม่อนุมัติ รวมวันที่ผ่านไปแล้ว (มีผลกับค่าวันหยุด) · ผู้ดูแลที่เห็นพนักงานคนนี้เปลี่ยนตามสาขา"));
  if (i.name !== undefined) out.push(info("ผลของชื่อ: ใช้บนสลิปและแบบยื่น และเป็นชื่อผู้รับเงินในไฟล์ธนาคารเมื่อไม่ได้ตั้งชื่อบัญชีไว้"));
  return out;
}
const update = defineHrOp({
  id: "employees.update",
  method: "PATCH",
  path: "/employees/{employeeId}",
  kind: "write",
  action: SCOPE,
  summary: "Change the basic record of an employee: only the fields sent are changed, null clears a field. employmentStatus sets PROBATION or ACTIVE; passing probation has its own operation and ending employment is proposed with the tool hr_employees_offboard. A former employee needs employmentStatus here before POST /employees/{employeeId}/restore. Contact, identity, address and bank details are not accepted (422). startDate, unitId and name can change pay of an open period or the payee of the bank file, and PROBATION for a working employee changes their status: an API key gets 403 human_confirmation_required for these (nothing is written) and must propose them with the tool; the other fields are direct.",
  label: "แก้ข้อมูลพนักงาน",
  tool: { name: "hr_employees_update", skill: "hr", hint: "Send only the fields that change." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: KEYS,
    private: { none: "ชื่อ ตำแหน่ง และรหัสในทะเบียน — ทุกคนที่กดยืนยันได้เห็นอยู่แล้ว" },
    target: employeeTarget({ rights: async (c) => (c.input.unitId === undefined ? undefined : assertHomeUnit(c, c.input.unitId)) }),
    basis: employeeBasis((c, r) => {
      assertStatusStep(r, c.input.employmentStatus);
      return [r.active, r.unitId, ...FIELDS.map(([, , get]) => get(r))];
    }),
    card: async (i, c) => {
      const row = await homeRow(c);
      if (!row) throw hrNotFound();
      const out = FIELDS.filter(([k]) => i[k] !== undefined).map(([k, th, get, show]) => change(k, th, show(get(row)), show(i[k])));
      if (i.unitId !== undefined) out.push(change("unitId", "สาขาประจำ", await unitText(c.ctx.tenantId, row.unitId), await unitText(c.ctx.tenantId, i.unitId)));
      out.push(...(await effectLines(c, i)));
      return row.active ? out : [...out, info("พนักงานคนนี้พ้นสภาพแล้ว — แก้ข้อมูลอย่างเดียว ยังไม่ได้กู้คืน")];
    },
    doneTh: "บันทึกข้อมูลพนักงานแล้ว",
  },
  test: TEST,
  input: z
    .object({
      name: NAME.optional().describe("Full name."),
      nickname: SHORT.nullable().optional().describe("Nickname."),
      code: SHORT.nullable().optional().describe("Employee code of the shop."),
      position: SHORT.nullable().optional().describe("Job title."),
      department: SHORT.nullable().optional().describe("Department."),
      employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "DAILY", "PROBATION"]).nullable().optional().describe("Kind of employment."),
      startDate: HR_DAY.nullable().optional().describe("First working day, YYYY-MM-DD. Needs a person to confirm."),
      probationEndAt: HR_DAY.nullable().optional().describe("Day the probation is due, YYYY-MM-DD."),
      contractEndAt: HR_DAY.nullable().optional().describe("Last day of a fixed-term contract, YYYY-MM-DD. Shifts and leave after it are refused."),
      unitId: ID.nullable().optional().describe("Home branch (from GET /units). null = not decided. Needs a person to confirm."),
      employmentStatus: z.enum(["PROBATION", "ACTIVE"]).optional().describe("PROBATION or ACTIVE."),
    })
    .strict()
    .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" }),
  auditTarget: auditEmployee,
  async handler({ actor, input, params }) {
    const c = { actor, ctx: ctxOf(actor), params };
    const row = await homeRow(c);
    if (!row) throw hrNotFound();
    assertStatusStep(row, input.employmentStatus);
    assertKeyMay(actor, row, input);
    // หยิบทีละช่อง: ช่องที่ไม่ส่งต้องไม่มีชื่ออยู่ใน profile เลย (บริการ: undefined = ไม่แตะ)
    const profile = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    assertDone(await saveEmployeeProfileAs(c.ctx, await hrOpViewer(actor), { employeeId: row.id, profile }));
    const old: Record<string, unknown> = { ...Object.fromEntries(FIELDS.map(([k, , get]) => [k, get(row)])), unitId: row.unitId };
    const moved = Object.keys(profile).filter((k) => (old[k] ?? null) !== (profile[k] ?? null));
    if (moved.length) await auditChange(actor, "employees.update", row.id, Object.fromEntries(moved.map((k) => [k, old[k] ?? null])), Object.fromEntries(moved.map((k) => [k, profile[k] ?? null])));
    return serializeEmployeeUpdated(row.id, Object.keys(profile));
  },
});

// ── กู้คืน ──
const STILL_TH = "พนักงานคนนี้ยังทำงานอยู่ ไม่ต้องกู้คืน";
const ENDED_TH = "สถานะยังเป็นสิ้นสุดการจ้าง — เปลี่ยนสถานะเป็นทดลองงานหรือประจำก่อน แล้วจึงกู้คืน";
/** หน้าจอมีปุ่มนี้เฉพาะคนที่พ้นสภาพ — บริการไม่ตรวจ (กู้คืนคนที่ทำงานอยู่ = เปลี่ยน "ทดลองงาน" เป็น "ประจำ" เงียบ ๆ) */
function assertRestorable(row: MasterRow): void {
  if (row.active) throw hrStateConflict(STILL_TH);
  if (row.employmentStatus === "ENDED") throw hrStateConflict(ENDED_TH);
}
const restore = defineHrOp({
  id: "employees.restore",
  method: "POST",
  path: "/employees/{employeeId}/restore",
  kind: "write",
  action: SCOPE,
  summary: "Bring a former employee back to work. Set employmentStatus with PATCH /employees/{employeeId} first (409 while it is still ENDED). The status becomes ACTIVE; app access, leave and shifts removed when the employment ended do not come back. A person must always confirm, because it decides pay: with clearEndDate true (or no old end date) the employee is back in open pay runs; with clearEndDate false the old end date stays (endDateStillSet: true) and the employee can clock in but is left out of pay runs, attendance judgement, shifts and leave until it is cleared on screen. clockCodeCleared: true means the old clock-in code is used by somebody else now and must be set again on screen.",
  label: "กู้คืนพนักงาน",
  tool: { name: "hr_employees_restore", skill: "hr", hint: "Former employees: hr_employees_list with status ENDED. Ask the user whether to clear the old end date." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "สิ้นสุดการจ้างซ้ำได้ และค่าจ้างยังต้องมีคนอนุมัติรอบจ่ายอีกชั้น" },
    personKeys: KEYS,
    target: employeeTarget(),
    basis: employeeBasis((_c, r) => (assertRestorable(r), [r.active, r.employmentStatus, dayKey(r.endDate)])),
    card: async (i, c) => {
      const end = thDay(dayKey((await homeRow(c))?.endDate));
      const back = !end || i.clearEndDate === true;
      return [
        info("กลับมาทำงานในสถานะประจำ และลงเวลาได้"),
        line("clearEndDate", "วันสิ้นสุดงานเดิม", !end ? "ไม่มี" : i.clearEndDate === true ? `${end} → ล้างออก` : `${end} — คงไว้`),
        info(back
          ? "เงินเดือน: กลับเข้ารอบจ่ายของงวดที่ยังไม่อนุมัติทันทีถ้าตั้งเงินเดือนไว้ — ระบบไม่ตัดช่วงที่ไม่ได้ทำงานออกให้เอง ตรวจยอดก่อนอนุมัติรอบ"
          : "เงินเดือน: ยังไม่ได้ค่าจ้างหลังวันนั้น — ไม่อยู่ในรอบจ่าย ไม่ถูกคิดเวลาทำงาน จัดกะและลาไม่ได้ จนกว่าจะล้างวันสิ้นสุดที่หน้าจอ (แต่ลงเวลาได้ จึงทำงานโดยไม่ได้ค่าจ้างได้)"),
        info("สิทธิ์เข้าแอป ใบลา และกะที่ถูกยกเลิกตอนสิ้นสุดการจ้างไม่กลับมา · PIN เดิมถ้าซ้ำกับคนอื่นจะถูกล้าง"),
      ];
    },
    doneTh: (d) => {
      const r = d as { clockCodeCleared?: boolean; endDateStillSet?: boolean };
      return ["กู้คืนพนักงานแล้ว", r.endDateStillSet ? "วันสิ้นสุดเดิมยังอยู่ จึงยังไม่อยู่ในรอบเงินเดือนและตารางกะ จนกว่าจะล้างวันสิ้นสุดที่หน้าจอ" : "", r.clockCodeCleared ? "PIN เดิมซ้ำกับคนอื่นจึงถูกล้าง ต้องตั้งใหม่ที่หน้าจอ" : ""].filter(Boolean).join(" — ");
    },
  },
  test: TEST,
  input: z.object({ clearEndDate: z.boolean().describe("true = remove the old last day of employment, so pay runs, attendance, shifts and leave include the employee again. false = keep it: the employee can clock in but is not paid.") }).strict(),
  auditTarget: auditEmployee,
  async handler({ actor, input, params }) {
    const c = { actor, ctx: ctxOf(actor), params };
    const row = await homeRow(c);
    if (!row) throw hrNotFound();
    assertRestorable(row);
    const r = await restoreEmployeeAs(c.ctx, await hrOpViewer(actor), { employeeId: row.id, clearEndDate: input.clearEndDate });
    assertDone(r);
    if (input.clearEndDate && row.endDate) await auditChange(actor, "employees.restore", row.id, { endDate: dayKey(row.endDate) }, { endDate: null });
    return serializeRestored(r, !!row.endDate && !input.clearEndDate);
  },
});

// ── ตารางประจำทั้งสัปดาห์ (แทนที่) ──
const WEEKDAY_TH = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] as const;
const hm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
type Day = { weekday: number; set?: boolean; dayOff?: boolean; startMin?: number; endMin?: number };
const dayText = (d: Day | undefined): string => (!d || d.set === false ? "ยังไม่ตั้ง" : d.dayOff ? "หยุด" : `${hm(d.startMin ?? 0)} ถึง ${hm(d.endMin ?? 0)}`);
const scheduleOf = async (c: HrTargetCtx) => {
  const r = await getWorkScheduleAs(c.ctx, await hrOpViewer(c.actor), { employeeId: c.params.employeeId ?? "" });
  return r.ok ? r : null;
};
/** ตารางของคนที่พ้นสภาพ = 404 เหมือน schedule.get */
async function workingRow(c: Parameters<typeof homeRow>[0]): Promise<MasterRow | null> {
  const row = await homeRow(c);
  return row && row.active && row.employmentStatus !== "ENDED" ? row : null;
}
const workingTarget = async (c: HrTargetCtx) => {
  const row = await homeRow(c);
  if (!row) return { ok: false as const };
  return (await workingRow(c)) ? employeeTarget()(c) : { ok: false as const, gone: true };
};
const MIN = z.number().int().min(0).max(1439);
const schedulePut = defineHrOp({
  id: "schedule.put",
  method: "PUT",
  path: "/employees/{employeeId}/schedule",
  kind: "write",
  action: SCOPE,
  summary: "Replace the fixed weekly schedule of a working employee. Send all 7 weekdays (0 = Sunday), so no day is dropped by accident: set: false leaves a day without a schedule, dayOff: true is a weekly day off, otherwise startMin and endMin are minutes after midnight. graceMin applies to the whole week. It works backwards: every day since the schedule was first set that has no published roster week is judged again with the new times (late, absent, day off, holiday work), closed days can turn STALE and block payroll approval until recomputed. So a person must always confirm; an API key can only propose it. The dated roster itself is not changed.",
  label: "ตั้งตารางงานประจำของพนักงาน",
  tool: { name: "hr_schedule_set", skill: "hr_time", risk: "DESTRUCTIVE", hint: "Read hr_schedule_get first and send the whole week back with the changes." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: KEYS,
    target: workingTarget,
    basis: employeeBasis(async (c) => (await scheduleOf(c)) ?? "none"),
    card: async (i, c) => {
      const old = await scheduleOf(c);
      const next = i.days as Day[];
      const since = await scheduleSince(c);
      return [
        ...WEEKDAY_TH.map((th, wd) => change("days", th, dayText(old?.days.find((d) => d.weekday === wd)), dayText(next.find((d) => d.weekday === wd)))),
        change("graceMin", "ผ่อนผันสาย", old?.graceMin === null || old?.graceMin === undefined ? null : `${old.graceMin} นาที`, `${String(i.graceMin)} นาที`),
        info(since ? `มีผลย้อนหลังทุกวันตั้งแต่ ${thDay(since)} ที่ไม่ได้ใช้ตารางกะ (วันที่เพิ่งตั้งครั้งแรกมีผลตั้งแต่วันนี้): สาย ขาด วันหยุด และค่าทำงานวันหยุดของงวดที่ยังไม่อนุมัติเปลี่ยนตาม` : "มีผลตั้งแต่วันนี้กับวันที่ไม่ได้ใช้ตารางกะ: คิดสาย ขาด และวันหยุดตามตารางนี้"),
        ...(since ? [info("วันที่ปิดผลไปแล้วอาจขึ้นว่าต้องคิดผลใหม่ และอนุมัติรอบเงินเดือนไม่ได้จนกว่าจะคิดใหม่ครบ")] : []),
      ];
    },
    doneTh: "บันทึกตารางงานประจำแล้ว — ตรวจวันที่ต้องคิดผลใหม่ที่หน้าลงเวลาก่อนอนุมัติเงินเดือน",
  },
  test: TEST,
  input: z
    .object({
      graceMin: z.number().int().min(0).max(120).describe("Minutes a late arrival is forgiven, for every day of the week."),
      days: z
        .array(
          z
            .object({
              weekday: z.number().int().min(0).max(6).describe("0 = Sunday."),
              set: z.boolean().optional().describe("false = no schedule for this day. Default true."),
              dayOff: z.boolean().optional().describe("true = weekly day off."),
              startMin: MIN.optional().describe("Start, minutes after midnight."),
              endMin: MIN.optional().describe("End, minutes after midnight, later than startMin."),
            })
            .strict()
            .refine((d) => d.set === false || d.dayOff === true || (d.startMin !== undefined && d.endMin !== undefined && d.endMin > d.startMin), { message: "วันทำงานต้องมี startMin และ endMin ที่หลัง startMin" }),
        )
        .length(7)
        .refine((d) => new Set(d.map((x) => x.weekday)).size === 7, { message: "ต้องส่งครบ 7 วัน ไม่ซ้ำ (weekday 0 ถึง 6)" })
        .describe("All 7 weekdays."),
    })
    .strict(),
  auditTarget: auditEmployee,
  async handler({ actor, input, params }) {
    const c = { actor, ctx: ctxOf(actor), params };
    const row = await workingRow(c);
    if (!row) throw hrNotFound();
    const days = input.days
      .filter((d) => d.set !== false)
      .map((d) => ({ weekday: d.weekday, dayOff: d.dayOff === true, ...(d.startMin !== undefined && d.endMin !== undefined ? { startMin: d.startMin, endMin: d.endMin } : {}) }));
    const old = await getWorkScheduleAs(c.ctx, await hrOpViewer(actor), { employeeId: row.id });
    const r = await setWorkScheduleAs(c.ctx, await hrOpViewer(actor), { employeeId: row.id, graceMin: input.graceMin, days });
    assertDone(r);
    await auditChange(actor, "schedule.put", row.id, old.ok ? { graceMin: old.graceMin, days: old.days } : {}, { graceMin: input.graceMin, days });
    return serializeScheduleSaved(row.id, r.days);
  },
});

// ── ล้าง PIN (ตั้ง PIN ไม่มีวันเป็น op — R3) ──
const pinClear = defineHrOp({
  id: "pin.clear",
  method: "DELETE",
  path: "/employees/{employeeId}/pin",
  kind: "danger",
  action: SCOPE,
  summary: "Clear the clock-in code of a working employee. They cannot clock in or confirm themselves with it until a manager sets a new one on screen; it can never be read or set through the API.",
  label: "ล้าง PIN ของพนักงาน",
  tool: { name: "hr_pin_clear", skill: "hr", risk: "DESTRUCTIVE" },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: KEYS,
    private: true, // เหตุผลเต็มอยู่บนการ์ด (danger)
    target: workingTarget,
    basis: employeeBasis(async (c, r) => [r.active, await pinStateOf(c)]),
    card: async (i, c) => {
      const p = await pinStateOf(c);
      const { openSince } = await punchStateOf(c.ctx, c.params.employeeId ?? "");
      return [
        info(p.set ? `PIN ปัจจุบัน: ตั้งไว้แล้ว${p.at ? `เมื่อ ${formatThaiDateFull(new Date(Date.parse(p.at) + 7 * 3_600_000).toISOString())}` : ""}` : "PIN ปัจจุบัน: ยังไม่ได้ตั้ง (กดแล้วไม่มีอะไรเปลี่ยน)"),
        info("หลังล้าง พนักงานลงเวลาหรือยืนยันตัวด้วย PIN ไม่ได้ จนกว่าจะมีคนตั้ง PIN ใหม่ที่หน้าจอ · PIN เดิมเรียกคืนไม่ได้"),
        ...(openSince ? [info(`กำลังลงเวลาอยู่ (เข้างาน ${formatThaiDateTimeFull(openSince)}) — ล้างแล้วลงเวลาออกด้วย PIN ไม่ได้ วันที่ไม่มีเวลาออกอนุมัติรอบเงินเดือนไม่ได้จนกว่าจะแก้เวลา`)] : []),
        line("reason", "เหตุผล", i.reason),
      ];
    },
    doneTh: "ล้าง PIN แล้ว — ตั้ง PIN ใหม่ที่หน้าจอทะเบียนพนักงานก่อนพนักงานลงเวลาครั้งถัดไป",
  },
  test: TEST,
  input: z.object({ reason: REASON }).strict(),
  auditTarget: auditEmployee,
  async handler({ actor, params }) {
    const c = { actor, ctx: ctxOf(actor), params };
    const row = await workingRow(c);
    if (!row) throw hrNotFound();
    const r = await clearEmployeePinAs(c.ctx, await hrOpViewer(actor), { employeeId: row.id });
    if (!r.ok && r.code === "RATE_LIMITED") throw hrStateConflict(`ล้างหรือตั้ง PIN บ่อยเกินไป — รออีก ${r.reason ?? "60"} วินาทีแล้วลองใหม่`);
    assertDone(r);
    return { employeeId: row.id };
  },
});

// ── เลิกผูก LINE ──
const NOT_LINKED_TH = "พนักงานคนนี้ไม่ได้ผูก LINE อยู่";
const lineState = async (c: Pick<HrTargetCtx, "actor" | "ctx">, employeeId: string) => {
  const r = await employeeLineStatus(c.ctx, await hrOpViewer(c.actor), { employeeId });
  return r.ok ? r : null;
};
const lineUnlink = defineHrOp({
  id: "lineLink.delete",
  method: "DELETE",
  path: "/employees/{employeeId}/line",
  kind: "write",
  action: SCOPE,
  summary: "End the LINE link of an employee: staff messages stop reaching that LINE account. Only the employee can link again, from their own app. unlinked: false means there was no active link.",
  label: "ยกเลิกการผูก LINE ของพนักงาน",
  tool: { name: "hr_line_link_delete", skill: "hr" },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: KEYS,
    target: employeeTarget(),
    basis: employeeBasis(async (c, r) => {
      const s = await lineState(c, r.id);
      if (s?.state !== "ACTIVE") throw hrStateConflict(NOT_LINKED_TH);
      return s.linkedAt;
    }),
    card: async (_i, c) => {
      const at = (await lineState(c, c.params.employeeId ?? ""))?.linkedAt;
      return [info(`ผูก LINE ไว้เมื่อ ${at ? formatThaiDateFull(new Date(Date.parse(at) + 7 * 3_600_000).toISOString()) : "ไม่ทราบวัน"}`), info("หลังยกเลิก พนักงานไม่ได้รับแจ้งเตือนงานทาง LINE จนกว่าจะผูกใหม่ด้วยตัวเองในแอป (แอปแจ้งให้พนักงานรู้ว่าถูกยกเลิก)")];
    },
    doneTh: "ยกเลิกการผูก LINE แล้ว",
  },
  test: TEST,
  input: NONE,
  auditTarget: auditEmployee,
  async handler({ actor, params }) {
    const c = { actor, ctx: ctxOf(actor), params };
    const row = await homeRow(c);
    if (!row) throw hrNotFound();
    const r = await adminUnlinkLine(c.ctx, await hrOpViewer(actor), { employeeId: row.id });
    if (!r.ok) throw hrNotFound(); // บริการตอบข้อความเดียวทุกกรณี (นอกสาขา · ไม่มี · ไม่มีคีย์)
    return serializeUnlinked(row.id, r.ended);
  },
});

export const EMPLOYEES_WRITE_OPS: HrApiOp[] = [create, update, restore, schedulePut, pinClear, lineUnlink];
