// employees-gated.ts — ตัวห่อที่มีด่านของงานทะเบียนพนักงาน (ใบ HRAPI-SVC) — ด่าน/ลำดับ/ผลเดียวกับ actions.ts · ให้ op ของ API/MCP เรียกแทน action
//   บริการข้างล่าง (service.ts) ไม่ตรวจสิทธิ์เลย — ห้าม op เรียกบริการตรง · สัญญาของตัวห่อ: gated-common.ts
//   ไม่มี: ตั้ง PIN (R3 ห้ามทาง API) — มีเฉพาะ "ล้าง PIN"
import { z } from "zod";
import { canViewPayroll } from "@/lib/core/rbac";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { hrHomeTarget, hrTarget, keptEndDate, probationStepRefusal, restoreRefusal } from "./action-gates";
import { auditEmployeeDoc } from "./change-audit"; // HR-SCREENFIX-1223 ◂
import { actorRefusal, branchGate, canHr, codeFromPrefix, codeFromTable, deny, GATE_CODE, gateAuthOf, memberOfViewer, parseInput, refusedBy, type Gated, type GatedFail } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import { LIFE_TEXT, offboardEmployee } from "./lifecycle";
import { hrAccessOf, type HrViewer } from "./privacy";
import { HR_NAME_BAD, HR_NAME_BAD_TEXT } from "./privacy-shared";
import { employeeIdOfDoc, employeeInScope, hrScopeOf } from "./scope";
import {
  addEmployeeDoc,
  createEmployee,
  getEmployee,
  getSchedule,
  removeEmployeeDoc,
  saveEmployeeProfile,
  SENSITIVE_EMPLOYEE_FIELDS,
  setEmployeeActive,
  setPin,
  setSchedule,
  updateEmployee,
  type Ctx,
  type EmployeeProfileInput,
} from "./service";
import { SETTINGS_TEXT } from "./settings";

const KEY = "hr.employee.create"; // คีย์เดียวของทุกงานในไฟล์นี้ (actions.ts)
const ID = z.string().trim().min(1);
const NAME = z.string().trim().min(1);
const TEXT = z.string().nullable().optional();

/** ข้อความของ service.ts (ทะเบียน/เอกสาร/ตาราง) → รหัส */
const SERVICE_CODES = [
  ["ไม่พบพนักงาน", GATE_CODE.notFound],
  ["ต้องมีชื่อพนักงาน", "NAME_REQUIRED"],
  [HR_NAME_BAD_TEXT, "NAME_INVALID"],
  ["เลขบัตรประชาชน", "NATIONAL_ID_INVALID"],
  ["วันสิ้นสุดงานต้องไม่ก่อน", "END_BEFORE_START"],
  ["วันเกิดไม่ถูกต้อง", "DATE_INVALID"],
  ["วันเริ่มงานไม่ถูกต้อง", "DATE_INVALID"],
  ["วันสิ้นสุดงานไม่ถูกต้อง", "DATE_INVALID"],
  ["วันครบทดลองงานไม่ถูกต้อง", "DATE_INVALID"],
  ["วันสิ้นสุดสัญญาไม่ถูกต้อง", "DATE_INVALID"],
  ["ตั้งชื่อเอกสารก่อน", "TITLE_REQUIRED"],
  ["ลิงก์ต้องเป็น http(s)", "URL_INVALID"],
  ["เวลาออกงานต้องหลัง", "TIME_RANGE"],
] as const;
const serviceFail = (reason: string | undefined): GatedFail => deny(codeFromPrefix(SERVICE_CODES, reason), reason);
/** คำปฏิเสธของ lifecycle.offboardEmployee → รหัส (คีย์ของ LIFE_TEXT) */
export function lifeRefusalCode(reason: string): string {
  if (reason === LIFE_TEXT.noAccess) return GATE_CODE.notFound;
  if (reason === LIFE_TEXT.ended) return "ALREADY_ENDED";
  if (reason === SETTINGS_TEXT.date) return "DATE_INVALID";
  return codeFromTable(LIFE_TEXT, reason) ?? GATE_CODE.refused;
}

/** ด่านร่วม: คนจริง + คีย์ระดับร้าน (ก่อนอ่าน input — ลำดับเดียวกับ action) */
function keyGate(v: HrViewer): GatedFail | null {
  return actorRefusal(v) ?? (canHr(v, KEY) ? null : deny(GATE_CODE.forbidden));
}
/** สาขาประจำของพนักงานเป้าหมายอยู่ในขอบเขต + คีย์ ณ สาขานั้น (hrTarget → assertHrCan) */
async function homeGate(ctx: Ctx, v: HrViewer, employeeId: string): Promise<GatedFail | null> {
  const t = await branchGate(() => hrTarget(gateAuthOf(v), ctx, employeeId));
  if (refusedBy(t)) return t;
  return canHr(v, KEY, t.value.unitId) ? null : deny(GATE_CODE.forbidden);
}

// ── เพิ่มพนักงาน (createEmployeeAction · actions.ts) ──
export const createEmployeeInput = z.object({
  name: NAME,
  phone: TEXT,
  position: TEXT,
  /** สาขาประจำ — ว่าง/ไม่ส่ง = ยังไม่ระบุ (เฉพาะผู้ดูแลทุกสาขา) */
  unitId: TEXT,
}).strict();
export async function createEmployeeAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof createEmployeeInput>): Promise<Gated<{ employeeId: string; unitId: string | null }>> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(createEmployeeInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const home = await branchGate(() => hrHomeTarget(gateAuthOf(viewer), ctx, p.data.unitId ?? null));
  if (refusedBy(home)) return home;
  if (!canHr(viewer, KEY, home.value.checkUnit)) return deny(GATE_CODE.forbidden);
  if (HR_NAME_BAD.test(p.data.name)) return deny("NAME_INVALID", HR_NAME_BAD_TEXT); // บริการโยน Error ข้อความนี้ — ที่นี่คืนเป็นผล
  const unitId = home.value.unitId ?? null;
  const r = await createEmployee(ctx, { unitId, name: p.data.name, phone: p.data.phone?.trim() || null, position: p.data.position?.trim() || null });
  return { ok: true, employeeId: r.id, unitId };
}

// ── แก้ข้อมูลพื้นฐาน (updateEmployeeAction) — ช่องที่ไม่ส่ง = ไม่แตะ (หน้าจอส่งครบสามช่องเสมอ) · ส่ง ""/null = ล้าง ──
export const updateEmployeeInput = z.object({ employeeId: ID, name: NAME, position: TEXT, phone: TEXT }).strict();
export async function updateEmployeeAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof updateEmployeeInput>): Promise<Gated<{ employeeId: string }>> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(updateEmployeeInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const { employeeId, name, position, phone } = p.data;
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const r = await updateEmployee(ctx, employeeId, { name, ...(position !== undefined ? { position } : {}), ...(phone !== undefined ? { phone } : {}) });
  return r.ok ? { ok: true, employeeId } : serviceFail(r.reason);
}

// ── ลบออกจากทะเบียน = สิ้นสุดการจ้าง เหตุผล "อื่น ๆ" (removeEmployeeAction) — ต้องเลือกเหตุผล/วัน ใช้ offboardEmployee (lifecycle.ts) ตรง ──
export const employeeIdInput = z.object({ employeeId: ID }).strict();
export async function removeEmployeeAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof employeeIdInput>): Promise<Gated<{ employeeId: string; pinRevoked: boolean; accessRevoked: boolean; accessKept: boolean }>> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(employeeIdInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const { employeeId } = p.data;
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const r = await offboardEmployee(ctx, viewer, employeeId, { reason: "OTHER", endDate: await keptEndDate(ctx, employeeId) });
  return r.ok ? { ok: true, employeeId, pinRevoked: r.pinRevoked, accessRevoked: r.accessRevoked, accessKept: r.accessKept } : deny(lifeRefusalCode(r.reason), r.reason);
}

// ── กู้คืน (restoreEmployeeAction) — สถานะยังเป็น ENDED = ไม่กู้คืน (เปลี่ยนสถานะที่โปรไฟล์ก่อน · R12.4) ──
/** `clearEndDate` = ล้างวันสิ้นสุดเดิมพร้อมกัน (มีวันเดิมแล้วไม่ส่ง = END_DATE_CHOICE เท่าหน้าจอ — HR-SCREENFIX-1223) — เหลือวันเดิมไว้ คนนั้นไม่อยู่ในรอบจ่าย/ไม่ถูกตัดสินเวลา */
export const restoreEmployeeInput = z.object({ employeeId: ID, clearEndDate: z.boolean().optional() }).strict(); // HRAPI-24-FIX ◂
export async function restoreEmployeeAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof restoreEmployeeInput>): Promise<Gated<{ employeeId: string; pinCleared: boolean }>> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(restoreEmployeeInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const { employeeId, clearEndDate } = p.data;
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const refused = restoreRefusal(await getEmployee(ctx, employeeId), clearEndDate); // HR-SCREENFIX-1223 ▸ B5 B16 ◂
  if (refused) return deny(refused.code, refused.reason || undefined);
  const r = await setEmployeeActive(ctx, employeeId, true, { clearEndDate });
  return r.ok ? { ok: true, employeeId, pinCleared: r.pinCleared === true } : serviceFail(r.reason);
}

// ── โปรไฟล์เต็ม (saveEmployeeProfileAction) — ช่องที่ไม่ส่ง = ไม่แตะ ──
//   🔒 ช่องอ่อนไหว 6 ช่องของผู้ที่ไม่ใช่ผู้ดูเงินเดือน = ถูกตัดทิ้งก่อนถึงบริการ (หน้าจอทำแบบเดียวกัน) · ชื่อช่องที่ถูกตัดคืนใน `ignored`
//   (op ของ API ห้ามรับช่องอ่อนไหวเลย — R3/E4 · ที่นี่รับเพื่อให้ตรงกับหน้าจอ)
export const employeeProfileInput = z.object({
  name: z.string().optional(),
  nickname: TEXT,
  code: TEXT,
  phone: TEXT,
  email: TEXT,
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  birthDate: TEXT,
  maritalStatus: z.enum(["SINGLE", "MARRIED", "DIVORCED", "WIDOWED", "OTHER"]).nullable().optional(),
  position: TEXT,
  department: TEXT,
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "DAILY", "PROBATION"]).nullable().optional(),
  startDate: TEXT,
  endDate: TEXT,
  addressLine: TEXT,
  subdistrict: TEXT,
  district: TEXT,
  province: TEXT,
  postcode: TEXT,
  emergencyName: TEXT,
  emergencyPhone: TEXT,
  emergencyRelation: TEXT,
  note: TEXT,
  unitId: TEXT,
  employmentStatus: z.enum(["PROBATION", "ACTIVE", "ENDED"]).nullable().optional(),
  probationEndAt: TEXT,
  contractEndAt: TEXT,
  nationalId: TEXT,
  ssoNumber: TEXT,
  houseRegAddress: TEXT,
  bankName: TEXT,
  bankAccountNo: TEXT,
  bankAccountName: TEXT,
}).strict();
export const saveEmployeeProfileInput = z.object({ employeeId: ID, profile: employeeProfileInput }).strict();
export async function saveEmployeeProfileAs(
  ctx: Ctx,
  viewer: HrViewer,
  input: z.input<typeof saveEmployeeProfileInput>,
): Promise<({ ok: true; employeeId: string; ignored: string[]; offboarded: boolean; accessKept: boolean }) | (GatedFail & { profileSaved?: true })> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(saveEmployeeProfileInput, input);
  if (refusedBy(p)) return p;
  const { employeeId } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const patch: EmployeeProfileInput = { ...p.data.profile };
  const ignored: string[] = [];
  if (!canViewPayroll(memberOfViewer(viewer))) {
    for (const k of SENSITIVE_EMPLOYEE_FIELDS) {
      if (patch[k] !== undefined) ignored.push(k);
      delete patch[k];
    }
  }
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  if (patch.unitId !== undefined) {
    const home = await branchGate(() => hrHomeTarget(gateAuthOf(viewer), ctx, patch.unitId ?? null));
    if (refusedBy(home)) return home;
    if (!canHr(viewer, KEY, home.value.checkUnit)) return deny(GATE_CODE.forbidden);
    patch.unitId = home.value.unitId ?? null;
  }
  const was = await getEmployee(ctx, employeeId);
  const step = probationStepRefusal(was, patch.employmentStatus); // HR-SCREENFIX-1223 ▸ B15 ◂
  if (step) return deny("PROBATION_STEP", step);
  // HR H4.4 ▸ R9 สถานะ "สิ้นสุด" ของคนที่ยังทำงาน = สิ้นสุดการจ้าง (ไม่บันทึกสถานะ/วันผ่านโปรไฟล์) — ช่องอื่นบันทึกก่อน
  const ending = patch.employmentStatus === "ENDED" && !!was?.active;
  const formEnd = patch.endDate;
  if (ending) {
    delete patch.employmentStatus;
    delete patch.endDate;
  }
  const res = await saveEmployeeProfile(ctx, employeeId, patch);
  if (!res.ok) return serviceFail(res.reason);
  if (!ending) return { ok: true, employeeId, ignored, offboarded: false, accessKept: false };
  const off = await offboardEmployee(ctx, viewer, employeeId, { reason: "OTHER", endDate: await keptEndDate(ctx, employeeId, formEnd) });
  // เหมือนหน้าจอ: ช่องอื่นถูกบันทึกไปแล้วแม้สิ้นสุดการจ้างไม่ผ่าน — บอกผู้เรียกด้วย profileSaved
  return off.ok ? { ok: true, employeeId, ignored, offboarded: true, accessKept: off.accessKept } : { ...deny(lifeRefusalCode(off.reason), off.reason), profileSaved: true };
}

// ── เอกสารแนบ 🔒 (addEmployeeDocAction · removeEmployeeDocAction) = คีย์ + ผู้ดูเงินเดือน + สาขาประจำ ──
function docGate(v: HrViewer): GatedFail | null {
  return keyGate(v) ?? (canViewPayroll(memberOfViewer(v)) ? null : deny(GATE_CODE.forbidden));
}
export const EMPLOYEE_DOC_KINDS = ["ID_CARD", "HOUSE_REG", "CONTRACT", "CERTIFICATE", "SSO_FORM", "BANK_BOOK", "OTHER"] as const;
export const addEmployeeDocInput = z.object({ employeeId: ID, kind: z.enum(EMPLOYEE_DOC_KINDS).default("OTHER"), title: NAME, url: z.string().trim().min(1), note: TEXT }).strict();
export async function addEmployeeDocAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof addEmployeeDocInput>): Promise<Gated<{ employeeId: string }>> {
  const no = docGate(viewer);
  if (no) return no;
  const p = parseInput(addEmployeeDocInput, input);
  if (refusedBy(p)) return p;
  const { employeeId, kind, title, url, note } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const r = await addEmployeeDoc(ctx, employeeId, { kind, title, url, note: note ?? "" });
  if (r.ok && r.id) await auditEmployeeDoc(ctx, viewer.userId!, "add", { docId: r.id, employeeId, kind: r.kind ?? "OTHER" }); // HR-SCREENFIX-1223 ▸ B7 ◂
  return r.ok ? { ok: true, employeeId } : serviceFail(r.reason);
}
export const removeEmployeeDocInput = z.object({ docId: ID }).strict();
export async function removeEmployeeDocAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof removeEmployeeDocInput>): Promise<Gated<{ docId: string; employeeId: string }>> {
  const no = docGate(viewer);
  if (no) return no;
  const p = parseInput(removeEmployeeDocInput, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  const employeeId = await employeeIdOfDoc(ctx, p.data.docId); // เจ้าของเอกสารจาก DB
  if (!employeeId) return deny(GATE_CODE.notFound);
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const gone = await removeEmployeeDoc(ctx, p.data.docId);
  if (gone.kind) await auditEmployeeDoc(ctx, viewer.userId!, "remove", { docId: p.data.docId, employeeId, kind: gone.kind }); // HR-SCREENFIX-1223 ▸ B7 ◂
  return { ok: true, docId: p.data.docId, employeeId };
}

// ── ล้าง PIN (setPinAction ที่ส่ง pin ว่าง) — ถังจำกัดเดียวกับหน้าจอ 10 ครั้ง/10 นาที ต่อผู้กด · ตั้ง PIN ไม่มีทางนี้ (R3) ──
export async function clearEmployeePinAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof employeeIdInput>): Promise<Gated<{ employeeId: string }>> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(employeeIdInput, input);
  if (refusedBy(p)) return p;
  const { employeeId } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const gate = await checkRateLimitDb(`hr-setpin:${ctx.tenantId}:${viewer.userId}`, { limit: 10, windowMs: 10 * 60_000 });
  if (!gate.ok) return deny("RATE_LIMITED", String(gate.retryAfterSec ?? 60));
  const r = await setPin(ctx, employeeId, "", { actorId: viewer.userId });
  return r.ok ? { ok: true, employeeId } : serviceFail(r.reason);
}

// ── ตารางเวลาทำงานทั้งสัปดาห์ (setWorkScheduleAction) — แทนที่ทั้งสัปดาห์: วันที่ไม่ส่ง = "ยังไม่ตั้ง" (แถวเดิมของวันนั้นถูกลบ) ──
const MIN = z.number().int().min(0).max(1439); // ช่องเวลา HH:MM ของหน้าจอ = 00:00–23:59
export const setWorkScheduleInput = z.object({
  employeeId: ID,
  /** ผ่อนผันสาย (นาที) ทั้งสัปดาห์ */
  graceMin: z.number().int().min(0).max(120).default(15),
  days: z.array(z.object({ weekday: z.number().int().min(0).max(6), dayOff: z.boolean().default(false), startMin: MIN.default(540), endMin: MIN.default(1080) }).strict()).max(7)
    .refine((d) => new Set(d.map((x) => x.weekday)).size === d.length, { message: "duplicate weekday" }),
}).strict();
export async function setWorkScheduleAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof setWorkScheduleInput>): Promise<Gated<{ employeeId: string; days: number }>> {
  const no = keyGate(viewer);
  if (no) return no;
  const p = parseInput(setWorkScheduleInput, input);
  if (refusedBy(p)) return p;
  const { employeeId, graceMin, days } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const g = await homeGate(ctx, viewer, employeeId);
  if (g) return g;
  const r = await setSchedule(ctx, employeeId, days.map((d) => ({ ...d, graceMin })));
  return r.ok ? { ok: true, employeeId, days: days.length } : serviceFail(r.reason);
}

/**
 * อ่านตารางเวลาทำงานประจำสัปดาห์ (getSchedule — บริการไม่ตรวจอะไรเลย) — ด่านของแท็บ "ตารางงาน" ในโปรไฟล์ (loadEmployeeProfileForViewer):
 * เปิดโปรไฟล์ได้ (คีย์แก้ทะเบียน/อ่านใบลา/ผู้ดูเงินเดือน) + พนักงานอยู่ในสาขาวันนี้ (บ้านหรือยืมตัว) · ไม่ผ่าน = NOT_FOUND คำตอบเดียวกัน (หน้าตอบ 404)
 */
export async function getWorkScheduleAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof employeeIdInput>): Promise<Gated<{ employeeId: string; graceMin: number | null; days: { weekday: number; dayOff: boolean; startMin: number; endMin: number }[] }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  if (!hrAccessOf(viewer).openProfile) return deny(GATE_CODE.forbidden);
  const p = parseInput(employeeIdInput, input);
  if (refusedBy(p)) return p;
  const { employeeId } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId })) || !(await employeeInScope(ctx, hrScopeOf(viewer), employeeId))) return deny(GATE_CODE.notFound);
  const rows = (await getSchedule(ctx, employeeId)).filter((r): r is NonNullable<typeof r> => !!r);
  return { ok: true, employeeId, graceMin: rows[0]?.graceMin ?? null, days: rows.map((r) => ({ weekday: r.weekday, dayOff: r.dayOff, startMin: r.startMin, endMin: r.endMin })) };
}
