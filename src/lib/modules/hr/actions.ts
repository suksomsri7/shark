"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation"; // HR H4.4 r3 ◂
import { getTranslations } from "next-intl/server"; // HR H4.4 r3 ◂
import { requireTenant } from "@/lib/core/context";
import { assertCan, canViewPayroll, evaluate } from "@/lib/core/rbac";
import type { HrAttendanceKind, HrLeaveType } from "@prisma/client";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db"; // HR H0.3 ▸ ตัวจำกัดบน DB (ข้าม instance) แทน in-memory ◂
import {
  addEmployeeDoc,
  clock,
  ClockRefusedError,
  createEmployee,
  decideLeave,
  bulkDecideLeave,
  cancelLeave, // HR H0.7 ▸ R5 ◂
  employeeOfUser, // HR H0.7 ▸ R3 ◂
  getEmployee, // HR H1.1 R12 ◂
  HrLeaveRequestError, // HR H0.7 ◂
  removeEmployeeDoc,
  requestLeave,
  saveEmployeeProfile,
  setEmployeeActive,
  setPin,
  setSchedule,
  updateEmployee,
  type Ctx,
  CANCEL_NOT_FOUND, // HR TENANT-V2 ◂
  LEAVE_EMPLOYEE_NOT_FOUND, // HR HF-TENANT ▸ merge port — ผลปฏิเสธของด่านระบบใน requestLeaveAction ◂
} from "./service";
import { kioskClock } from "./clock"; // HR H2.4 ▸ R9 kiosk · r2 ▸ R1 ชื่อ + PIN ◂
import { PIN_TEXT } from "./pin"; // HR HF-TENANT ▸ merge port — คำตอบของด่านระบบที่จอลงเวลา (มติ R3) ◂
import { canRunKiosk, KIOSK_REFUSED_TEXT } from "./clock-settings"; // VIS-1 C ▸ ด่านจอลงเวลา ◂
import { LIFE_TEXT, offboardEmployee } from "./lifecycle"; // HR PRIV-3 ▸ + LIFE_TEXT (R12) ◂ // HR H4.4 ▸ R9 ลบ/สถานะสิ้นสุด = สิ้นสุดการจ้างทางเดียว (PIN · สิทธิ์แอป · คำขอค้าง ในธุรกรรมเดียว) ◂
import thMessages from "@/messages/th/common.json"; // HR VIS-5e · D ◂
import { employeeProfileInputFromForm, hrPageAccessOf, hrViewerOf } from "./privacy"; // HR PRIV-3 ▸ + hrPageAccessOf (ยื่นใบลาแทน) ◂
import { hrTargetOwned } from "./hr-target"; // HR PRIV-3 ▸ R12 ◂
import { activeLeavePolicies, attachLeaveFile, leaveAttachmentLink } from "./leave"; // HR H2.7 ▸ R10 ไฟล์แนบใบลา ◂
import { LEAVE_TEXT } from "./leave"; // HR TENANT-V2 ◂
// HR H1.1 ▸ R5 ขอบเขตสาขาของผู้กด — สาขาของเป้าหมายอ่านจากแถวใน DB เสมอ (ไม่เชื่อฟอร์ม) ◂
import {
  employeeIdOfDoc,
  HrBranchError,
  hrScopeOf,
  leaveTargetOf,
} from "./scope";
import { branchText, hrHomeTarget, hrTarget, keptEndDate, probationStepRefusal, restoreRefusal } from "./action-gates"; // HRAPI-SVC ◂ // HR-SCREENFIX-1223 ▸ + probationStepRefusal · restoreRefusal ◂
import { auditEmployeeDoc, auditHrChanges, auditHrScreen, profileDiff } from "./change-audit"; // HR-SCREENFIX-1223 ▸ B7 ◂
import { getSchedule } from "./service"; // HR-SCREENFIX-1223 ◂

type Auth = Awaited<ReturnType<typeof requireTenant>>;
const memberOf = (auth: Auth) => ({
  role: auth.active.role,
  unitAccess: (Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess : []) as string[],
  permissions: auth.active.permissions as Record<string, unknown>,
});

// ตรวจสิทธิ์โมดูล HR (system-scoped) — OWNER/MANAGER ผ่าน · STAFF ตาม permission
// convention action = "hr.<entity>.<verb>" (F6 ratchet บังคับให้ไฟล์นี้เรียก assertCan)
// HR H1.1 ▸ R5: unitId = สาขาของเป้าหมาย (จาก hrTarget/hrHomeTarget) ส่งต่อเข้า assertCan · ไม่ส่ง = ด่านคีย์ระดับร้าน
//   (ทุกจุดที่ไม่ส่งมีหมายเหตุ "ทุกสาขา" กำกับ — oracle H1.1 S5.10) ◂
function assertHrCan(auth: Auth, action: string, unitId?: string) {
  assertCan(memberOf(auth), { module: "hr", action, ...(unitId ? { unitId } : {}) });
}

// HRAPI-SVC ▸ hrTarget · hrHomeTarget · branchText · keptEndDate ย้ายไป ./action-gates (ตัวห่อ *-gated.ts ใช้ตัวเดียวกัน) — ตัวฟังก์ชันไม่เปลี่ยน ◂
// HR H1.1 R12 ▸ ข้อความคงที่ (ไม่มีชื่อ) ◂
const RESTORE_ENDED_TEXT = "พนักงานคนนี้มีสถานะสิ้นสุดการจ้าง — เปลี่ยนสถานะที่หน้าโปรไฟล์ก่อนจึงจะกู้คืนได้";

const KINDS = new Set<HrAttendanceKind>(["IN", "OUT"]);
const LEAVE_TYPES = new Set<HrLeaveType>(["SICK", "PERSONAL", "VACATION", "OTHER"]);

const revalidate = (systemId: string) => revalidatePath(`/app/sys/${systemId}`);

// HR-SCREENFIX-1223 ▸ B7: ประวัติการแก้ข้อมูลพนักงานจากหน้าจอ (ชื่อ/ช่องเดียวกับทาง API — change-audit.ts) ◂
const whoOf = (auth: Auth, ctx: Ctx) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId, actorId: auth.user.id });
async function auditProfile(auth: Auth, ctx: Ctx, employeeId: string, before: Record<string, unknown> | null): Promise<void> {
  const after = await getEmployee(ctx, employeeId);
  if (!before || !after) return;
  const d = profileDiff(before, after);
  if (Object.keys(d.after).length || d.changed.length) await auditHrChanges(whoOf(auth, ctx), "employees.update", employeeId, d.before, d.after, { channel: "screen", ...(d.changed.length ? { changed: d.changed } : {}) });
}

// ── เพิ่มพนักงาน ──
export async function createEmployeeAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน (ข้อความเดิม) — สาขาประจำที่เลือกตรวจด้วย hrHomeTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  const systemId = String(formData.get("systemId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!systemId || !name) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return; // HR PRIV-3 ▸ R12: ระบบ HR ของร้านอื่น/ไม่มีอยู่ = คำตอบเดิมของรหัสระบบที่ไม่มี (ไม่สร้าง/แก้อะไร) ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  // HR H1.1 ▸ R5: สาขาประจำต้องอยู่ในสาขาของผู้กด (ไม่ระบุ = ผู้ดูแลทุกสาขาเท่านั้น) · นอกสาขา = HrBranchError ข้อความไทยคงที่ ◂
  const home = await hrHomeTarget(auth, ctx, String(formData.get("unitId") ?? ""));
  assertHrCan(auth, "hr.employee.create", home.checkUnit);
  const made = await createEmployee(ctx, {
    unitId: home.unitId ?? null,
    name,
    phone: String(formData.get("phone") ?? "").trim() || null,
    position: String(formData.get("position") ?? "").trim() || null,
    // HR H0.5 r3 ▸ R3.4 (hunt F6) ไม่รับ pin จากฟอร์มสร้างพนักงานแล้ว — ฟอร์มไม่มีช่องนี้ และถ้ารับไว้จะเป็นช่องถาม "PIN นี้มีคนใช้ไหม"
    //   ที่ไม่ผ่านตัวจำกัด hr-setpin · ตั้ง PIN ทำที่ setPinAction เท่านั้น (มีถัง 10/10 นาที) ◂
  });
  await auditHrScreen(whoOf(auth, ctx), "employees.create", { targetType: "HrEmployee", targetId: made.id }); // HR-SCREENFIX-1223 ▸ B7 ◂
  revalidate(systemId);
}

// ── ลงเวลา (เข้า/ออก) "แทน" พนักงาน (ไม่มี PIN) ──
// HR H0.3 ▸ D7a: ลงเวลาแทนคนอื่นต้องมีสิทธิ์จัดการพนักงาน (hr.employee.create) เพิ่มจาก hr.attendance.clock
//   เดิมคีย์ hr.attendance.clock คีย์เดียว = บัญชีแท็บเล็ต kiosk ลงเวลาให้ใครก็ได้โดยไม่ใส่ PIN (ตอกบัตรแทนกัน)
//   คนที่มีแต่ hr.attendance.clock ยังใช้จอ kiosk (PIN ของพนักงานเอง) ได้ตามเดิม
//   ตอบข้อความไทยคงที่ ไม่ throw ข้อความระบบ · แถวที่ลงแทนมี note "ลงเวลาแทนโดย <ชื่อผู้กด>" (ไม่มี schema ใหม่)
//   พนักงานต้องเป็นของระบบนี้และยังไม่พ้นสภาพ (X2/R5) · กันกดซ้ำชนิดเดียวกันใน 60 วินาที อยู่ใน clock() ◂
export type ClockActionResult = { ok: true; deduped: boolean } | { ok: false; reason: string };
export async function clockAction(formData: FormData): Promise<ClockActionResult> {
  const auth = await requireTenant();
  if (!evaluate(memberOf(auth), { module: "hr", action: "hr.attendance.clock" })) return { ok: false, reason: "ไม่มีสิทธิ์ลงเวลาแทนผู้อื่น ให้พนักงานลงเวลาด้วย PIN ของตนเอง" }; // HR WALK-FIX ▸ ไม่มี hr.attendance.clock = ข้อความปฏิเสธเดิม (เดิม ForbiddenError → HTTP 500) · assertHrCan ด้านล่างคงเดิม ◂
  // ทุกสาขา: ด่านคีย์ระดับร้าน (ข้อความเดิม) — สาขาของพนักงาน ณ วันนี้ตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.attendance.clock");
  const member = {
    role: auth.active.role,
    unitAccess: auth.active.unitAccess as string[],
    permissions: auth.active.permissions as Record<string, unknown>,
  };
  if (!evaluate(member, { module: "hr", action: "hr.employee.create" })) {
    return { ok: false, reason: "ไม่มีสิทธิ์ลงเวลาแทนผู้อื่น ให้พนักงานลงเวลาด้วย PIN ของตนเอง" };
  }
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  const rawKind = String(formData.get("kind") ?? "");
  if (!systemId || !employeeId || !KINDS.has(rawKind as HrAttendanceKind)) return { ok: false, reason: "ข้อมูลไม่ครบ" };
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }, { employeeId }))) return { ok: false, reason: "ไม่พบพนักงาน" }; // HR HF-TENANT ▸ merge port — r2 ระบบ HR ของร้านอื่น/ไม่มีอยู่/พนักงานไม่อยู่ในระบบนี้ = คำตอบเดิมของ V2 สำหรับรหัสที่ไม่มี (clock() ปฏิเสธ → "ไม่พบพนักงาน") · ไม่เขียนอะไร (มติ R2) ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  // HR H1.1 ▸ R5: แถวลงเวลามีวันที่ = วันนี้ ⇒ สาขาประจำ หรือยืมตัวที่เปิดวันนี้ (มติ 4) · นอกสาขา = ข้อความคงที่ ไม่มีแถว ◂
  try {
    const t = await hrTarget(auth, ctx, employeeId, new Date());
    assertHrCan(auth, "hr.attendance.clock", t.unitId);
  } catch (e) {
    if (branchText(e)) return { ok: false, reason: branchText(e)! };
    throw e;
  }
  const note = String(formData.get("note") ?? "").trim() || `ลงเวลาแทนโดย ${auth.user.name ?? auth.user.email}`;
  let res: Awaited<ReturnType<typeof clock>>;
  try {
    res = await clock(ctx, { employeeId, kind: rawKind as HrAttendanceKind, note, requireActive: true, source: "MANAGER" }); // HR H2.4 ▸ R7 ◂
  } catch (e) {
    if (e instanceof ClockRefusedError) return { ok: false, reason: "ไม่พบพนักงาน" };
    throw e;
  }
  revalidate(systemId);
  return { ok: true, deduped: res.deduped };
}

// ── แก้ข้อมูลพนักงาน / ลบ (soft) / กู้คืน ──
export async function updateEmployeeAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงานตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!systemId || !employeeId || !name) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return; // HR PRIV-3 ▸ R12: ระบบ HR ของร้านอื่น/ไม่มีอยู่ = คำตอบเดิมของรหัสระบบที่ไม่มี (ไม่สร้าง/แก้อะไร) ◂
  const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId); // HR H1.1 ▸ สาขาประจำ ◂
  assertHrCan(auth, "hr.employee.create", t.unitId);
  const was = await getEmployee({ tenantId: auth.active.tenantId, systemId }, employeeId); // HR-SCREENFIX-1223 ▸ B7 ◂
  await updateEmployee({ tenantId: auth.active.tenantId, systemId }, employeeId, {
    name,
    position: String(formData.get("position") ?? ""),
    phone: String(formData.get("phone") ?? ""),
  });
  await auditProfile(auth, { tenantId: auth.active.tenantId, systemId }, employeeId, was); // HR-SCREENFIX-1223 ▸ B7 ◂
  revalidatePath(`/app/sys/${systemId}/hr/employees`);
}

// ลบ = soft delete (ประวัติลงเวลา/ลา/เงินเดือน + นัดในระบบจองยังอ่านได้) · กู้คืนได้
export async function removeEmployeeAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงานตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!systemId || !employeeId) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) throw new HrBranchError(LIFE_TEXT.noAccess); // HR PRIV-3 ▸ R12: ระบบ HR ของร้านอื่น/ไม่มีอยู่ = คำตอบเดิมของรหัสระบบที่ไม่มี (ไม่สร้าง/แก้อะไร) ◂
  const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId); // HR H1.1 ▸ สาขาประจำ ◂
  assertHrCan(auth, "hr.employee.create", t.unitId);
  // HR H4.4 ▸ R9: ลบออกจากทะเบียน = สิ้นสุดการจ้าง (เหตุผล "อื่น ๆ") — วันสิ้นสุด = วันที่บันทึกไว้แล้วถ้าไม่เกินวันนี้ ไม่งั้นวันนี้ ·
  //   ไม่สำเร็จ = ข้อความไทยคงที่ของ lifecycle (ไม่มีชื่อ/id) ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  const r = await offboardEmployee(ctx, hrViewerOf(auth), employeeId, { reason: "OTHER", endDate: await keptEndDate(ctx, employeeId) });
  if (!r.ok) throw new HrBranchError(r.reason);
  revalidatePath(`/app/sys/${systemId}/hr/employees`);
  // HR H4.4 r3 ▸ ร้านปิดการถอนสิทธิ์ (เจ้าของร้าน) ⇒ บอกว่า "เก็บสิทธิ์บัญชีไว้" ที่หน้าโปรไฟล์ (?life=ok.kept → savedKept) ◂
  if (r.accessKept) redirect(`/app/sys/${encodeURIComponent(systemId)}/hr/employees/${encodeURIComponent(employeeId)}?life=ok.kept#hr-life`);
}

export async function restoreEmployeeAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงานตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!systemId || !employeeId) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return; // HR PRIV-3 ▸ R12: ระบบ HR ของร้านอื่น/ไม่มีอยู่ = คำตอบเดิมของรหัสระบบที่ไม่มี (ไม่สร้าง/แก้อะไร) ◂
  const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId); // HR H1.1 ▸ สาขาประจำ ◂
  assertHrCan(auth, "hr.employee.create", t.unitId);
  // HR H1.1 R12 ▸ R12.4: สถานะยังเป็น "สิ้นสุด" ⇒ ไม่กู้คืน (เปลี่ยนสถานะที่โปรไฟล์ก่อน) · ทางนี้ทางเดียว — service คงเดิม (S7.3) ◂
  // HR-SCREENFIX-1223 ▸ B5 B16: กติกาเดียวกับ op employees.restore — คนที่ยังทำงานอยู่ = ไม่มีอะไรให้กู้คืน (เดิมทดลองงาน → ประจำเงียบ ๆ) ·
  //   มีวันสิ้นสุดเดิม = ผู้กดต้องเลือก "ล้าง" หรือ "เก็บไว้" (oldEndDate) — เก็บไว้เงียบ ๆ ทำให้คนนั้นไม่อยู่ในรอบเงินเดือนถัดไป ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  const emp = await getEmployee(ctx, employeeId);
  const pick = String(formData.get("oldEndDate") ?? "");
  const no = restoreRefusal(emp, pick === "clear" ? true : pick === "keep" ? false : undefined);
  if (no) throw new HrBranchError(no.code === "STATUS_ENDED" ? RESTORE_ENDED_TEXT : no.reason);
  const r = await setEmployeeActive(ctx, employeeId, true, { clearEndDate: pick === "clear" });
  if (r.ok && emp) {
    const target = { targetType: "HrEmployee" as const, targetId: employeeId };
    await auditHrScreen(whoOf(auth, ctx), "employees.restore", target, { endDateKept: !!emp.endDate && pick !== "clear", pinCleared: r.pinCleared === true });
    if (emp.endDate && pick === "clear") await auditHrChanges(whoOf(auth, ctx), "employees.restore", employeeId, { endDate: emp.endDate.toISOString().slice(0, 10) }, { endDate: null }, { channel: "screen" });
  }
  revalidatePath(`/app/sys/${systemId}/hr/employees`);
}

// ── โปรไฟล์พนักงานเต็มรูปแบบ (ข้อ 8) ──
// 🔒 PDPA: ช่องอ่อนไหว (เลขบัตร/ประกันสังคม/ทะเบียนบ้าน/บัญชีธนาคาร) + เอกสารแนบ
//    ต้องมีสิทธิ์เดียวกับเงินเดือน (OWNER หรือ hr.payroll.read) — คนอื่นแก้ช่องทั่วไปได้เท่านั้น
function canSeeSensitive(auth: Awaited<ReturnType<typeof requireTenant>>): boolean {
  return canViewPayroll({
    role: auth.active.role,
    unitAccess: auth.active.unitAccess as string[],
    permissions: auth.active.permissions as Record<string, unknown>,
  });
}

export type ProfileState = { status: "idle" } | { status: "ok"; message: string } | { status: "error"; message: string };

export async function saveEmployeeProfileAction(
  systemId: string,
  employeeId: string,
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const auth = await requireTenant();
  if (typeof systemId !== "string" || typeof employeeId !== "string") return { status: "error", message: "ไม่พบพนักงาน" }; // HR HF-TENANT ▸ merge port — r3 รหัสจากอาร์กิวเมนต์ตรงที่ไม่ใช่ string = คำตอบเดิมของรหัสที่ไม่มี ◂
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงาน (และสาขาที่จะย้ายไป) ตรวจด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }, { employeeId }))) return { status: "error", message: "ไม่พบพนักงาน" }; // HR HF-TENANT ▸ merge port — r2 ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  const input = employeeProfileInputFromForm(formData, hrViewerOf(auth));
  // HR H1.1 ▸ R5 · มติ 4: แก้ได้เฉพาะพนักงานที่สาขาประจำอยู่ในสาขาของผู้กด · ย้ายสาขาประจำ = ผู้ดูแลทุกสาขา หรือย้ายเข้าสาขาของผู้กดเท่านั้น ◂
  try {
    const t = await hrTarget(auth, ctx, employeeId);
    assertHrCan(auth, "hr.employee.create", t.unitId);
    if (input.unitId !== undefined) {
      const home = await hrHomeTarget(auth, ctx, input.unitId);
      assertHrCan(auth, "hr.employee.create", home.checkUnit);
      input.unitId = home.unitId ?? null;
    }
  } catch (e) {
    if (branchText(e)) return { status: "error", message: branchText(e)! };
    throw e;
  }
  // HF-HR-0: ช่องอ่อนไหวผ่านเข้า service เฉพาะผู้ดูเงินเดือน — ตัวกรองกลางอยู่ที่ privacy.ts (oracle เรียกตัวเดียวกัน)
  // HR H4.4 ▸ R9: สถานะ "สิ้นสุด" ของคนที่ยังทำงาน = สิ้นสุดการจ้าง (offboardEmployee เหตุผล "อื่น ๆ") — สถานะ + วันสิ้นสุดไม่บันทึกผ่านฟอร์มโปรไฟล์
  //   (ไม่งั้นได้ "ENDED แต่ยังใช้งาน" เมื่อสิ้นสุดไม่ผ่าน) · ช่องอื่นบันทึกตามปกติก่อน · ทดลองงาน/ประจำ ไม่แตะ active ◂
  const was = await getEmployee(ctx, employeeId); // HR-SCREENFIX-1223 ◂
  const step = probationStepRefusal(was, input.employmentStatus); // HR-SCREENFIX-1223 ▸ B15: ออกจากทดลองงานต้องใช้ปุ่ม "ผ่านทดลองงาน" (มีด่านและประวัติของตัวเอง) ◂
  if (step) return { status: "error", message: step };
  const ending = input.employmentStatus === "ENDED" && !!was?.active;
  const formEnd = input.endDate;
  if (ending) {
    delete input.employmentStatus;
    delete input.endDate;
  }
  const res = await saveEmployeeProfile(ctx, employeeId, input);
  if (!res.ok) return { status: "error", message: res.reason ?? "บันทึกไม่ได้" };
  await auditProfile(auth, ctx, employeeId, was); // HR-SCREENFIX-1223 ▸ B7 ◂
  if (ending) {
    const off = await offboardEmployee(ctx, hrViewerOf(auth), employeeId, { reason: "OTHER", endDate: await keptEndDate(ctx, employeeId, formEnd) });
    if (!off.ok) return { status: "error", message: off.reason };
    // HR H4.4 r3 ▸ เก็บสิทธิ์บัญชีไว้ (ร้านปิดการถอนสิทธิ์) ⇒ ข้อความเดียวกับแผงสิ้นสุดการจ้าง (hr.life.savedKept) ◂
    if (off.accessKept) {
      revalidatePath(`/app/sys/${systemId}/hr/employees/${employeeId}`);
      revalidatePath(`/app/sys/${systemId}/hr/employees`);
      return { status: "ok", message: (await getTranslations("hr.life"))("savedKept") };
    }
  }
  revalidatePath(`/app/sys/${systemId}/hr/employees/${employeeId}`);
  revalidatePath(`/app/sys/${systemId}/hr/employees`);
  return { status: "ok", message: "บันทึกแล้ว" };
}

export async function addEmployeeDocAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงานตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  if (!canSeeSensitive(auth)) return; // 🔒 เอกสารพนักงาน = ข้อมูลอ่อนไหวทั้งชุด
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!systemId || !employeeId) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }, { employeeId }))) return; // HR HF-TENANT ▸ merge port — r2 ◂
  const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId); // HR H1.1 ▸ สาขาประจำ ◂
  assertHrCan(auth, "hr.employee.create", t.unitId);
  const doc = await addEmployeeDoc({ tenantId: auth.active.tenantId, systemId }, employeeId, {
    kind: String(formData.get("kind") ?? "OTHER"),
    title: String(formData.get("title") ?? ""),
    url: String(formData.get("url") ?? ""),
    note: String(formData.get("note") ?? ""),
  });
  if (doc.ok && doc.id) await auditEmployeeDoc({ tenantId: auth.active.tenantId, systemId }, auth.user.id, "add", { docId: doc.id, employeeId, kind: doc.kind ?? "OTHER" }); // HR-SCREENFIX-1223 ▸ B7 ◂
  revalidatePath(`/app/sys/${systemId}/hr/employees/${employeeId}`);
}

export async function removeEmployeeDocAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาของเจ้าของเอกสาร (จาก DB) ตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  if (!canSeeSensitive(auth)) return;
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  const docId = String(formData.get("docId") ?? "");
  if (!systemId || !docId) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return; // HR HF-TENANT ▸ merge port — r2 (เอกสารหาด้วย docId ภายในระบบ) ◂
  const owner = await employeeIdOfDoc({ tenantId: auth.active.tenantId, systemId }, docId); // HR H1.1 ▸ เจ้าของเอกสารจาก DB ◂
  if (!owner) return;
  const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, owner);
  assertHrCan(auth, "hr.employee.create", t.unitId);
  const gone = await removeEmployeeDoc({ tenantId: auth.active.tenantId, systemId }, docId);
  if (gone.kind) await auditEmployeeDoc({ tenantId: auth.active.tenantId, systemId }, auth.user.id, "remove", { docId, employeeId: owner, kind: gone.kind }); // HR-SCREENFIX-1223 ▸ B7 ◂
  revalidatePath(`/app/sys/${systemId}/hr/employees/${employeeId}`);
}

// ── kiosk: ตั้ง PIN + พนักงานลงเวลาเอง ──
// ตั้ง PIN = สิทธิ์ระดับจัดการพนักงาน (เท่ากับเพิ่มพนักงาน)
export type PinState = { status: "idle" } | { status: "ok"; message: string } | { status: "error"; message: string };
export async function setPinAction(systemId: string, employeeId: string, _prev: PinState, formData: FormData): Promise<PinState> {
  const auth = await requireTenant();
  if (typeof systemId !== "string" || typeof employeeId !== "string") return { status: "error", message: "ไม่พบพนักงาน" }; // HR HF-TENANT ▸ merge port — r3 รหัสจากอาร์กิวเมนต์ตรงที่ไม่ใช่ string = คำตอบเดิมของรหัสที่ไม่มี ◂
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงานตรวจด้วย hrTarget ด้านล่าง (ก่อนนับถังตั้ง PIN)
  assertHrCan(auth, "hr.employee.create");
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }, { employeeId }))) return { status: "error", message: "ไม่พบพนักงาน" }; // HR HF-TENANT ▸ merge port — r2 ก่อนนับถังตั้ง PIN ◂
  try {
    const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId); // HR H1.1 ▸ สาขาประจำ ◂
    assertHrCan(auth, "hr.employee.create", t.unitId);
  } catch (e) {
    if (branchText(e)) return { status: "error", message: branchText(e)! };
    throw e;
  }
  const pin = String(formData.get("pin") ?? "");
  // HR H0.3 ▸ D8 (ชั่วคราวก่อน H0.5): ข้อความ "PIN นี้ใช้ไม่ได้" ยังบอกได้ว่ามีคนใช้ PIN นั้น ⇒ จำกัด 10 ครั้ง/10 นาที ต่อผู้กด (ถังบน DB) ◂
  const gate = await checkRateLimitDb(`hr-setpin:${auth.active.tenantId}:${auth.user.id}`, { limit: 10, windowMs: 10 * 60_000 });
  if (!gate.ok) return { status: "error", message: `ตั้ง PIN บ่อยเกินไป ลองใหม่ในอีก ${gate.retryAfterSec ?? 60} วินาที` };
  const res = await setPin({ tenantId: auth.active.tenantId, systemId }, employeeId, pin, { actorId: auth.user.id }); // HR H0.5 ▸ audit hr.pin.set/clear มีผู้กด ◂
  if (!res.ok) return { status: "error", message: res.reason ?? "บันทึกไม่ได้" };
  revalidatePath(`/app/sys/${systemId}/hr/employees`);
  return { status: "ok", message: pin.trim() ? "ตั้ง PIN แล้ว" : "ปิดการลงเวลาเองของคนนี้แล้ว" };
}

export type KioskState =
  | { status: "idle" }
  | { status: "ok"; message: string; detail?: string }
  | { status: "error"; message: string };

/**
 * พนักงานกดลงเวลาเองบนจอ kiosk (หน้านี้เปิดค้างด้วยเซสชันของร้าน)
 * HR H2.4 r2 ▸ R1/R2 (มติผู้คุม 12 พ.ย. — กลับทาง Q8): เลือกชื่อ + PIN แบบเดิมของร้าน → kioskClock
 *   PIN เทียบกับคนที่เลือกคนเดียว (pin.ts) · ตัวจำกัด = ถังของ H0.5 ชุดเดียว (ผู้เรียก = kiosk:<user id ของบัญชีจอ>:<ชื่อที่เลือก> ·
 *   เซิร์ฟเวอร์ประกอบเอง ไม่รับจากฟอร์ม · ผิด 10 ครั้ง/10 นาที ล็อกชื่อนั้นที่จอนี้ · ถังร้านคงเดิม) — ไม่มีตัวจำกัดชุดที่สอง
 *   ขอบเขตสาขา = hrScopeOf ของบัญชีจอ (ชุดเดียวกับรายชื่อบนจอ) · ชื่อนอกขอบเขต/ปลอม = "PIN ไม่ถูกต้อง" นับเหมือนผิด
 *   ปุ่ม: ลงเวลา (NEXT) / เริ่มพัก (BREAK_START) ◂
 */
const KIOSK_KIND_TEXT: Record<string, string> = { IN: "เข้างาน", OUT: "ออกงาน", BREAK_START: "เริ่มพัก", BREAK_END: "กลับจากพัก" };
export async function kioskClockAction(systemId: string, _prev: KioskState, formData: FormData): Promise<KioskState> {
  const auth = await requireTenant();
  if (typeof systemId !== "string") return { status: "error", message: "ไม่พบพนักงาน" }; // HR HF-TENANT ▸ merge port — r3 รหัสจากอาร์กิวเมนต์ตรงที่ไม่ใช่ string = คำตอบเดิมของรหัสที่ไม่มี ◂
  // VIS-1 C ▸ ด่านเดียวกับหน้า /hr/kiosk (canRunKiosk) — คนอื่นได้ข้อความคงที่ ไม่แตะ PIN/ตัวจำกัด ◂
  if (!canRunKiosk(memberOf(auth))) return { status: "error", message: KIOSK_REFUSED_TEXT };
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาของพนักงานตรวจใน kioskClock (ขอบเขตของบัญชีจอ)
  assertHrCan(auth, "hr.attendance.clock");
  const employeeId = String(formData.get("employeeId") ?? "");
  const pin = String(formData.get("pin") ?? "");
  if (!employeeId) return { status: "error", message: "เลือกชื่อของคุณก่อน" };
  if (!/^\d{4,6}$/.test(pin.trim())) return { status: "error", message: "ใส่ PIN 4-6 หลัก" };
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return { status: "error", message: PIN_TEXT.wrong }; // HR HF-TENANT ▸ merge port — r2 ตรวจเฉพาะระบบ (มติ R3): ระบบ HR ของร้านอื่น/ไม่มีอยู่/ไม่ใช่ HR = คำตอบเดิมของ V2 ที่จอ ("PIN ไม่ถูกต้อง") ไม่แตะ PIN/ตัวจำกัด · รหัสพนักงานปลอม/ไม่มี ยังไปถึงตัวตรวจ PIN (นับเหมือน PIN ผิด — H2.4 r2 R2) ◂
  const kind = String(formData.get("kind") ?? "") === "BREAK_START" ? "BREAK_START" : "NEXT";
  const res = await kioskClock(
    { tenantId: auth.active.tenantId, systemId },
    { employeeId, pin, callerKey: `kiosk:${auth.user.id}`, scope: hrScopeOf(memberOf(auth)), kind },
  );
  if (!res.ok) return { status: "error", message: res.reason };
  revalidatePath(`/app/sys/${systemId}/hr/attendance`);
  const time = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(res.at);
  const what = KIOSK_KIND_TEXT[res.kind] ?? "ลงเวลา";
  // HR H0.3 ▸ แตะซ้ำภายใน 60 วินาที = ไม่บันทึกเพิ่ม · บอกว่าลงไว้แล้ว (ไม่กลายเป็นออกงาน) ◂
  if (res.deduped) {
    // ข้อความเดิมก่อน H2.4 สำหรับเข้า/ออก ("เพิ่งลงเวลาเข้า/ออกไปเมื่อ") · พัก = "เพิ่งเริ่มพัก/กลับจากพักไปเมื่อ"
    const again = res.kind === "IN" || res.kind === "OUT" ? `ลงเวลา${res.kind === "IN" ? "เข้า" : "ออก"}` : what;
    return { status: "ok", message: `${res.employeeName} · เพิ่ง${again}ไปเมื่อ ${time}`, detail: "บันทึกไว้แล้ว ไม่ต้องกดซ้ำ" };
  }
  const detail =
    res.judgement === "LATE"
      ? `สาย ${res.lateMin} นาที`
      : res.judgement === "ON_TIME"
        ? "ตรงเวลา"
        : res.judgement === "DAY_OFF"
          ? "วันหยุดของคุณ (บันทึกไว้แล้ว)"
          : res.judgement === "NO_SCHEDULE"
            ? "ยังไม่ได้ตั้งตารางของคุณ — ระบบไม่ตัดสินว่าสาย"
            : undefined;
  return {
    status: "ok",
    message: `${res.employeeName} · ${what} ${time}`,
    ...(detail ? { detail } : {}),
  };
}

// ── ขอลา (สถานะเริ่มต้น = รออนุมัติ) ──
// HR H0.7 ▸ R3 (HQ19 ค่าเริ่มต้น · COMMON §C.7): พนักงานทั่วไป (ไม่มี hr.employee.create และไม่มี hr.leave.decide) ยื่นได้เฉพาะของตัวเอง —
//   ไม่เชื่อ employeeId จากฟอร์ม ใช้ employeeOfUser() (ไม่มีแถวพนักงานที่ผูกบัญชี = ข้อความไทยคงที่) ·
//   ผู้จัดการ/เจ้าของ/ผู้ถือคีย์ข้างต้น ยื่นแทนพนักงานของระบบนี้ได้ (ระบบอื่น/ร้านอื่น = ไม่พบ — ตรวจใน requestLeave) + "ยื่นโดย" (filedById)
//   ผู้กด (auth user id) ส่งเข้า requestLeave เสมอ ⇒ ผู้ยื่นในสายอนุมัติ = user id (R2) · ปฏิเสธ = โยน HrLeaveRequestError (ข้อความไทย) ◂
const LEAVE_NO_EMPLOYEE = "บัญชีของคุณยังไม่ได้ผูกกับรายชื่อพนักงาน — ให้ผู้จัดการยื่นใบลาแทน หรือขอให้ผู้ดูแลผูกบัญชีก่อน";
export async function requestLeaveAction(formData: FormData): Promise<{ ok: true } | { ok: false; code: string; reason: string }> { // HR VIS-5e · D ◂ F2-3: ปฏิเสธ = คืนผล { ok:false, code, reason } ไม่โยน
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — ยื่นแทนคนอื่นตรวจสาขา (ณ วันเริ่มลา) ด้วย hrTarget ด้านล่าง · ยื่นของตัวเอง = แถวของตัวเอง
  if (!evaluate(memberOf(auth), { module: "hr", action: "hr.leave.request" })) return leaveRefusal("noPermission"); // HR VIS-5e · D ◂ F2-3: ด่านเดิม (คีย์ระดับร้าน) — ไม่ผ่าน = คืนผลเดียวกันทุกคน
  const onBehalf = hrPageAccessOf(hrViewerOf(auth)).leaveOnBehalf; // HR PRIV-3 ▸ ยื่นแทน = สองคีย์เดิม (hr.employee.create ∨ hr.leave.decide) ย้ายไปที่ privacy.ts ที่เดียว — ฟอร์มหน้าใบลาใช้ค่าเดียวกัน ◂
  let systemId = String(formData.get("systemId") ?? "");
  const posted = onBehalf ? String(formData.get("employeeId") ?? "").trim() : ""; // พนักงานทั่วไป: ไม่อ่านช่องนี้เลย
  const rawType = String(formData.get("type") ?? "PERSONAL");
  const type = (LEAVE_TYPES.has(rawType as HrLeaveType) ? rawType : "PERSONAL") as HrLeaveType;
  const fromDate = String(formData.get("fromDate") ?? "").trim();
  const toDate = String(formData.get("toDate") ?? "").trim();
  if (!systemId || !fromDate || !toDate) return { ok: true }; // HR VIS-5e · D ◂ F2-3: ฟอร์มไม่ครบ = ไม่ทำอะไรตามเดิม
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }, posted ? { employeeId: posted } : {}))) return leaveRefusalOf(LEAVE_EMPLOYEE_NOT_FOUND); // HR HF-TENANT ▸ merge port — r2 ระบบ HR ในฟอร์มของร้านอื่น/ไม่มีอยู่/พนักงานที่ยื่นแทนไม่อยู่ในระบบนั้น = ผลเดิมของรหัสที่ไม่มี (requestLeave ตอบ employeeNotFound) · ทางยื่นเองก็ปฏิเสธด้วย (มติ Q2) · ไม่เขียนอะไร ◂
  let employeeId = posted;
  if (employeeId) {
    // HR H1.1 ▸ R5: ยื่นแทน = แถวที่มีวันที่ ⇒ สาขาประจำ หรือยืมตัวที่ครอบวันเริ่มลา ◂
    let t: { unitId?: string }; // HR VIS-5e · D ◂ G1: เป้าหมายนอกสาขา ณ วันเริ่มลา (HrBranchError) = ผลไม่มีสิทธิ์ ไบต์เดียวกับด่านคีย์ ไม่มีรหัสสาขา
    try { // HR VIS-5e · D ◂ G1
      t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId, /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? new Date(`${fromDate}T00:00:00Z`) : new Date()); // HR VIS-5e · D ◂ G1
    } catch (e) { // HR VIS-5e · D ◂ G1
      if (branchText(e)) return leaveRefusal("noPermission"); // HR VIS-5e · D ◂ G1
      throw e; // HR VIS-5e · D ◂ G1
    } // HR VIS-5e · D ◂ G1
    if (!evaluate(memberOf(auth), { module: "hr", action: "hr.leave.request", ...(t.unitId ? { unitId: t.unitId } : {}) })) return leaveRefusal("noPermission"); // HR VIS-5e · D ◂ F2-3: ด่านเดิม (คีย์ ณ สาขาของเป้าหมาย) — ผลเดียวกับด่านแรก ไม่มีรหัสสาขา
  }
  if (!employeeId) {
    const own = await employeeOfUser(auth.active.tenantId, auth.active.userId);
    if (!own) return leaveRefusalOf(LEAVE_NO_EMPLOYEE); // HR VIS-5e · D ◂ F2-3
    employeeId = own.employeeId;
    systemId = own.systemId; // ใบลาอยู่ในระบบ HR ของแถวพนักงานตัวเอง
  }
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  // VIS-1 D3 ▸ ฟอร์มมีช่องประเภทช่องเดียว: ส่งประเภทการลา (policyId) โดยไม่มี type ⇒ หมวด = หมวดของประเภทนั้น (ไม่พบ = ตามเดิม · planLeaveRequest ตอบ policyNf เอง) ◂
  const postedPolicy = String(formData.get("policyId") ?? "").trim();
  const leaveType = !formData.has("type") && postedPolicy ? ((await activeLeavePolicies(ctx)).find((p) => p.id === postedPolicy)?.category ?? type) : type;
  try { // HR VIS-5e · D ◂ F2-3: คำปฏิเสธของ requestLeave (HrLeaveRequestError) = คืนผล · ข้อผิดพลาดอื่นโยนต่อ
  await requestLeave(ctx, {
    employeeId,
    actorUserId: auth.active.userId,
    type: leaveType,
    fromDate,
    toDate,
    reason: String(formData.get("reason") ?? "").trim() || null,
    // HR H2.7 ▸ R3: ประเภทการลา · ครึ่งวัน · ชั่วโมง (เฉพาะประเภทที่เปิด — ร้านยังเปิดเองไม่ได้ D-H27-hourly) · ว่าง = ไม่ส่ง
    policyId: String(formData.get("policyId") ?? "").trim() || null,
    halfDay: String(formData.get("halfDay") ?? "").trim() || null,
    hours: String(formData.get("hours") ?? "").trim() || null,
    // ◂ HR H2.7
  });
  } catch (e) { // HR VIS-5e · D ◂ F2-3
    if (e instanceof HrLeaveRequestError) return leaveRefusalOf(e.message);
    throw e;
  }
  revalidate(systemId);
  return { ok: true }; // HR VIS-5e · D ◂ F2-3
}
// HR VIS-5e · D ▸ F2-3: รหัสผลของการยื่นใบลา = คีย์ของ hr.leave.requestMsg ที่ข้อความไทยตรงกับคำปฏิเสธเดิมทุกตัวอักษร (ไม่พบ = failed) ◂
const REQUEST_MSG = thMessages.hr.leave.requestMsg as Record<string, string>; // HR VIS-5e · D ◂
function leaveRefusal(code: string): { ok: false; code: string; reason: string } { // HR VIS-5e · D ◂
  return { ok: false, code, reason: REQUEST_MSG[code] ?? "" };
}
function leaveRefusalOf(reason: string): { ok: false; code: string; reason: string } { // HR VIS-5e · D ◂
  return { ok: false, code: Object.entries(REQUEST_MSG).find(([k, t]) => k !== "noPermission" && t === reason)?.[0] ?? "failed", reason };
}

// HR H2.7 ▸ R10 (Q10) · r2 มติ D3: ไฟล์แนบใบลาปิดในใบนี้ — สองทางนี้ปฏิเสธทุกครั้งด้วยข้อความไทยคงที่ ไม่รับรหัสไฟล์ ไม่เขียนอะไร ไม่สร้างลิงก์ ·
//   เปิดได้เมื่อมีที่อัปโหลดของ HR เอง + กันใช้ไฟล์ซ้ำทั้งร้าน (หนี้ D-H27-attach) ◂
export type LeaveFileResult = { ok: true } | { ok: false; reason: string };
export async function attachLeaveFileAction(formData: FormData): Promise<LeaveFileResult> {
  const auth = await requireTenant();
  const systemId = String(formData.get("systemId") ?? "").trim();
  const leaveId = String(formData.get("leaveId") ?? "").trim();
  if (!systemId || !leaveId) return { ok: false, reason: LEAVE_TEXT.attachOff }; // HR TENANT-V2 ▸ รหัสว่าง = คำตอบเดิมของทางนี้ ◂
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return { ok: false, reason: LEAVE_TEXT.attachOff }; // HR TENANT-V2 ▸ ระบบ HR ต้องเป็นของร้านผู้กด (ร้านอื่น/ไม่มีอยู่/ไม่ใช่ HR = คำตอบเดิม · ไม่เขียนอะไร · ก่อนล็อกใด ๆ) ◂
  return attachLeaveFile({ tenantId: auth.active.tenantId, systemId }, hrViewerOf(auth), leaveId, { fileId: "" });
}
export type LeaveLinkResult = { ok: true; url: string } | { ok: false; reason: string };
export async function leaveAttachmentLinkAction(formData: FormData): Promise<LeaveLinkResult> {
  const auth = await requireTenant();
  const systemId = String(formData.get("systemId") ?? "").trim();
  const leaveId = String(formData.get("leaveId") ?? "").trim();
  if (!systemId || !leaveId) return { ok: false, reason: CANCEL_FORM_INVALID };
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return { ok: false, reason: LEAVE_TEXT.linkNo }; // HR TENANT-V2 ▸ ระบบ HR ต้องเป็นของร้านผู้กด (ร้านอื่น/ไม่มีอยู่/ไม่ใช่ HR = คำตอบเดิม · ไม่เขียนอะไร · ก่อนล็อกใด ๆ) ◂
  return leaveAttachmentLink({ tenantId: auth.active.tenantId, systemId }, hrViewerOf(auth), leaveId);
}
// ◂ HR H2.7

// HR H0.7 ▸ R5: ผู้ยื่นยกเลิกใบลาของตัวเอง (ปุ่มในหน้า "อนุมัติ" → คำขอของฉัน) — ตัวกันอยู่ใน cancelLeave (ผู้ยื่นเท่านั้น · ยังรอ ·
//   ใบของเจ้าของร้านที่ยังไม่ถึงวันลา) · ร้าน = ร้านที่ล็อกอินอยู่ · ไม่ผ่าน = โยนข้อความไทยคงที่ (ไม่ส่งข้อความระบบ) ◂
const CANCEL_FORM_INVALID = "ข้อมูลใบลาไม่ครบ กรุณาเปิดหน้าใหม่แล้วลองอีกครั้ง";
export async function cancelLeaveAction(formData: FormData): Promise<{ ok: true } | { ok: false; code: string; reason: string }> { // HR VIS-5e · D ◂ B2: refusal = result
  const auth = await requireTenant();
  const systemId = String(formData.get("systemId") ?? "");
  const leaveId = String(formData.get("leaveId") ?? "");
  if (!systemId || !leaveId) return { ok: false, code: cancelCodeOf(CANCEL_FORM_INVALID), reason: CANCEL_FORM_INVALID }; // HR VIS-5e · D ◂
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return { ok: false, code: cancelCodeOf(CANCEL_NOT_FOUND), reason: CANCEL_NOT_FOUND }; // HR TENANT-V2 ▸ ระบบ HR ต้องเป็นของร้านผู้กด (ร้านอื่น/ไม่มีอยู่/ไม่ใช่ HR = คำตอบเดิม · ไม่เขียนอะไร · ก่อนล็อกใด ๆ) ◂
  const res = await cancelLeave({ tenantId: auth.active.tenantId, systemId }, leaveId, { actorUserId: auth.active.userId, hideForeign: true }); // HR PRIV-3 ▸ R7 ◂
  if (!res.ok) return { ok: false, code: cancelCodeOf(res.reason), reason: res.reason }; // HR VIS-5e · D ◂
  revalidate(systemId);
  revalidatePath("/app/approvals");
  return { ok: true }; // HR VIS-5e · D ◂
}
/** ข้อความปฏิเสธ → รหัส (คีย์ hr.leave.cancelMsg ที่ค่าไทยตรงทุกไบต์) · ไม่รู้จัก = failed */ // HR VIS-5e · D ◂
function cancelCodeOf(reason: string): string { // HR VIS-5e · D ◂
  return Object.entries(thMessages.hr.leave.cancelMsg as Record<string, string>).find(([, t]) => t === reason)?.[0] ?? "failed";
}

// ── อนุมัติ/ปฏิเสธการลา — availability เปลี่ยนเฉพาะเมื่ออนุมัติ (C-2) ──
export async function decideLeaveAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาของพนักงาน ณ วันเริ่มลาตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.leave.decide");
  const systemId = String(formData.get("systemId") ?? "");
  const leaveId = String(formData.get("leaveId") ?? "");
  const rawStatus = String(formData.get("status") ?? "");
  if (!systemId || !leaveId || (rawStatus !== "APPROVED" && rawStatus !== "REJECTED")) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return; // HR HF-TENANT ▸ merge port — r2 ระบบ HR ของร้านอื่น/ไม่มีอยู่ (ใบลาหาด้วย leaveId ภายในระบบ) = คำตอบเดิมของรหัสที่ไม่มี (ไม่เขียนอะไร) ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  // HR H1.1 ▸ R5: ใบลา = แถวที่มีวันที่ ⇒ สาขาประจำ หรือยืมตัวที่ครอบ fromDate (มติ 4/7) · ไม่พบ = service ตอบตามเดิม ◂
  const lt = await leaveTargetOf(ctx, leaveId);
  if (lt) {
    const t = await hrTarget(auth, ctx, lt.employeeId, lt.fromDate);
    assertHrCan(auth, "hr.leave.decide", t.unitId);
  }
  // HF-HR-0: สถานะที่ผู้ใช้เห็นบนจอ (ไม่ส่ง = รายการรออนุมัติ) — จอค้างแล้วสถานะเปลี่ยน = ปฏิเสธ ไม่เปลี่ยนผลเงียบ ๆ
  const from = String(formData.get("from") ?? "") === "APPROVED" ? "APPROVED" : "PENDING";
  await decideLeave(ctx, leaveId, rawStatus, auth.active.userId, { from });
  revalidate(systemId);
}

// ── อนุมัติ/ปฏิเสธใบลาหลายใบพร้อมกัน (checkbox) — สิทธิ์เดียวกับตัดสินรายใบ ──
// คืนสรุปผลให้ useActionState แสดง inline (สำเร็จ N · ล้มเหลว M)
export type BulkLeaveState =
  | { status: "idle" }
  | { status: "done"; done: number; failed: { id: string; reason: string }[] }
  | { status: "error"; message: string };

export async function bulkDecideLeaveAction(
  systemId: string,
  _prev: BulkLeaveState,
  formData: FormData,
): Promise<BulkLeaveState> {
  const auth = await requireTenant();
  if (typeof systemId !== "string") return { status: "error", message: "ไม่พบระบบ" }; // HR HF-TENANT ▸ merge port — r3 รหัสจากอาร์กิวเมนต์ตรงที่ไม่ใช่ string = คำตอบเดิมของรหัสที่ไม่มี ◂
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาของแต่ละใบตรวจในลูปด้านล่าง
  assertHrCan(auth, "hr.leave.decide");
  const postedIds = formData.getAll("leaveIds").map(String).filter(Boolean);
  const rawStatus = String(formData.get("status") ?? "");
  if (!systemId) return { status: "error", message: "ไม่พบระบบ" };
  if (rawStatus !== "APPROVED" && rawStatus !== "REJECTED") {
    return { status: "error", message: "การตัดสินไม่ถูกต้อง" };
  }
  if (postedIds.length === 0) return { status: "error", message: "กรุณาเลือกอย่างน้อย 1 ใบลา" };
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return { status: "error", message: "ไม่พบระบบ" }; // HR HF-TENANT ▸ merge port — r2 ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  // HR H1.1 ▸ R5: ใบที่อยู่นอกสาขาของผู้กด ⇒ ไม่ตัดสิน · อยู่ในรายการล้มเหลวพร้อมข้อความคงที่ ◂
  const leaveIds: string[] = [];
  const outOfBranch: { id: string; reason: string }[] = [];
  for (const id of postedIds) {
    const lt = await leaveTargetOf(ctx, id);
    try {
      const t = lt ? await hrTarget(auth, ctx, lt.employeeId, lt.fromDate) : {};
      assertHrCan(auth, "hr.leave.decide", t.unitId);
      leaveIds.push(id);
    } catch (e) {
      if (!branchText(e)) throw e;
      outOfBranch.push({ id, reason: branchText(e)! });
    }
  }
  // HF-HR-0: ปุ่มนี้อยู่บนรายการ "รออนุมัติ" ⇒ ตัดสินเฉพาะใบที่ยังรอ (ไม่ถอนใบที่มีคนอนุมัติไปก่อนแบบเงียบ ๆ)
  const res = leaveIds.length ? await bulkDecideLeave(ctx, leaveIds, rawStatus, auth.active.userId, { from: "PENDING" }) : { done: 0, failed: [] };
  revalidate(systemId);
  return { status: "done", done: res.done, failed: [...res.failed, ...outOfBranch] };
}

// ── ตารางเวลาทำงานรายพนักงาน (11 ส.ค. 2026) ──
// ฟอร์มส่งมาทั้งสัปดาห์ในครั้งเดียว: off-<wd> (ติ๊ก=หยุด) · start-<wd> · end-<wd> · grace
export async function setWorkScheduleAction(formData: FormData) {
  const auth = await requireTenant();
  // ทุกสาขา: ด่านคีย์ระดับร้าน — สาขาประจำของพนักงานตรวจด้วย hrTarget ด้านล่าง
  assertHrCan(auth, "hr.employee.create");
  const systemId = String(formData.get("systemId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  if (!systemId || !employeeId) return;
  if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }, { employeeId }))) return; // HR HF-TENANT ▸ merge port — r2 ◂
  const t = await hrTarget(auth, { tenantId: auth.active.tenantId, systemId }, employeeId); // HR H1.1 ▸ สาขาประจำ ◂
  assertHrCan(auth, "hr.employee.create", t.unitId);
  const toMin = (v: FormDataEntryValue | null): number | null => {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(v ?? ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const grace = Math.max(0, Math.min(120, Number(formData.get("graceMin") ?? 15) || 0));
  const rows = [];
  for (let wd = 0; wd < 7; wd++) {
    // ไม่ติ๊ก "ทำงาน" = วันนั้นไม่อยู่ในตาราง (ต่างจาก "หยุด" ที่ตั้งใจกำหนดว่าเป็นวันหยุดประจำ)
    if (formData.get(`on-${wd}`) == null) continue;
    const dayOff = formData.get(`off-${wd}`) != null;
    const startMin = toMin(formData.get(`start-${wd}`)) ?? 540;
    const endMin = toMin(formData.get(`end-${wd}`)) ?? 1080;
    rows.push({ weekday: wd, dayOff, startMin, endMin, graceMin: grace });
  }
  // HR-SCREENFIX-1223 ▸ B7: เดิม → ใหม่ ช่องเดียวกับ op schedule.put ◂
  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  const old = (await getSchedule(ctx, employeeId)).filter((r): r is NonNullable<typeof r> => !!r);
  const saved = await setSchedule(ctx, employeeId, rows);
  const dayOf = (r: { weekday: number; dayOff: boolean; startMin: number; endMin: number }) => ({ weekday: r.weekday, dayOff: r.dayOff, startMin: r.startMin, endMin: r.endMin });
  if (saved.ok) await auditHrChanges(whoOf(auth, ctx), "schedule.put", employeeId, { graceMin: old[0]?.graceMin ?? null, days: old.map(dayOf) }, { graceMin: grace, days: rows.map(dayOf) }, { channel: "screen" });
  revalidatePath(`/app/sys/${systemId}/hr/employees`);
}
