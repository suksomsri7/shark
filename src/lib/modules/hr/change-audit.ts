// change-audit.ts — แถวประวัติของการแก้ข้อมูลงานบุคคล (HR-SCREENFIX-1223 · B7) — ชื่อ/ช่องเดียวกันทั้งหน้าจอและ API/ผู้ช่วย ⇒ ประวัติของคน/รายการหนึ่งดูจากที่เดียวได้ครบ
//   hr.api.<op>          = "ทำอะไร" (แกน API ลงเองพร้อม requestId · หน้าจอลงที่นี่พร้อม channel "screen")
//   hr.api.<op>.changes  = ค่าเดิม → ค่าใหม่ ของช่องที่ไม่อ่อนไหวเท่านั้น
//   🔴 ห้ามมีค่าของช่องอ่อนไหว/ติดต่อ (เลขบัตร ประกันสังคม บัญชีธนาคาร เลขผู้เสียภาษี เบอร์ อีเมล ที่อยู่ วันเกิด ผู้ติดต่อฉุกเฉิน หมายเหตุ) และยอดเงินเดือน — มีได้แค่ "ชื่อช่อง" ใน changed
import type { ActorType } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { tenantDb } from "@/lib/core/db";

type Who = { tenantId: string; systemId: string; actorId: string | null; actorType?: ActorType };
type Target = { targetType: "HrEmployee" | "HrPayAdjustment"; targetId: string };
/** ค่าเดิม → ค่าใหม่ (รูปเดียวกับที่ ops/employees-write.ts ลงมาตั้งแต่ HRAPI-24-FIX) */
export async function auditHrChanges(who: Who, opId: string, employeeId: string, before: Record<string, unknown>, after: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<void> {
  await writeAudit({ tenantId: who.tenantId, actorType: who.actorType ?? "USER", actorId: who.actorId, action: `hr.api.${opId}.changes`, targetType: "HrEmployee", targetId: employeeId, before: before as never, after: { systemId: who.systemId, ...after, ...more } as never });
}
/** หน้าจอทำงานของ op นี้สำเร็จ */
export async function auditHrScreen(who: Who, opId: string, target: Target, after: Record<string, unknown> = {}): Promise<void> {
  await writeAudit({ tenantId: who.tenantId, actorType: "USER", actorId: who.actorId, action: `hr.api.${opId}`, ...target, after: { opId, channel: "screen", systemId: who.systemId, ...after } });
}
/** แนบ/ลบเอกสารพนักงาน — ชนิดเอกสารเท่านั้น (ชื่อเอกสาร ลิงก์ หมายเหตุ อาจมีข้อมูลส่วนตัว) · หน้าจอและตัวห่อของ API ลงแถวเดียวกัน */
export async function auditEmployeeDoc(ctx: { tenantId: string; systemId: string }, actorId: string, what: "add" | "remove", d: { docId: string; employeeId: string; kind: string }): Promise<void> {
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId, action: `hr.employee.doc.${what}`, targetType: "HrEmployee", targetId: d.employeeId, after: { systemId: ctx.systemId, docId: d.docId, kind: d.kind } });
}

/** ช่องทะเบียนที่ลงค่าเดิม → ใหม่ได้ (= FIELDS + unitId ของ op employees.update) · endDate = ช่องที่ op employees.restore ลงค่า */
export const OPEN_PROFILE_FIELDS = ["name", "nickname", "code", "position", "department", "employmentType", "startDate", "probationEndAt", "contractEndAt", "employmentStatus", "unitId", "endDate"] as const;
/** ช่องที่ลงได้แค่ "ชื่อช่องที่เปลี่ยน" */
export const PRIVATE_PROFILE_FIELDS = ["phone", "email", "gender", "birthDate", "maritalStatus", "addressLine", "subdistrict", "district", "province", "postcode", "emergencyName", "emergencyPhone", "emergencyRelation", "note", "nationalId", "ssoNumber", "houseRegAddress", "bankName", "bankAccountNo", "bankAccountName"] as const;
type Row = Readonly<Record<string, unknown>>;
const flat = (v: unknown): unknown => (v instanceof Date ? v.toISOString().slice(0, 10) : v === undefined || v === "" ? null : v);
/** เทียบแถวพนักงานก่อน/หลัง → ช่องเปิดเผยได้ (ค่า) + ชื่อช่องส่วนตัวที่เปลี่ยน */
export function profileDiff(before: Row, after: Row): { before: Record<string, unknown>; after: Record<string, unknown>; changed: string[] } {
  const moved = (ks: readonly string[]) => ks.filter((k) => flat(before[k]) !== flat(after[k]));
  const open = moved(OPEN_PROFILE_FIELDS);
  const pick = (r: Row) => Object.fromEntries(open.map((k) => [k, flat(r[k])]));
  return { before: pick(before), after: pick(after), changed: moved(PRIVATE_PROFILE_FIELDS) };
}

// ── เงินเดือน: ชื่อช่องที่เปลี่ยนเท่านั้น (แถว hr.api.salaryProfiles.put — `changed` เหมือน op เดียวกัน) ──
type SalaryRow = { baseSalarySatang: number; ssoEligible: boolean; taxId: string | null; personalDeductionJson: unknown; otHourlyRateSatang: number | null };
export const salaryRowOf = (ctx: { tenantId: string; systemId: string }, employeeId: string): Promise<SalaryRow | null> =>
  tenantDb(ctx).hrSalaryProfile.findFirst({ where: { systemId: ctx.systemId, employeeId }, select: { baseSalarySatang: true, ssoEligible: true, taxId: true, personalDeductionJson: true, otHourlyRateSatang: true } });
export async function auditSalaryProfile(who: Who, employeeId: string, was: SalaryRow | null): Promise<void> {
  const now = await salaryRowOf(who, employeeId);
  if (!now) return;
  const d = (r: SalaryRow | null) => { const j = (r?.personalDeductionJson ?? {}) as { spouse?: unknown; children?: unknown }; return r && { baseSalarySatang: r.baseSalarySatang, ssoEligible: r.ssoEligible, spouse: j.spouse === true, children: Number(j.children ?? 0), otHourlyRateSatang: r.otHourlyRateSatang, taxId: r.taxId }; };
  const [a, b] = [d(was) as Record<string, unknown> | null, d(now) as Record<string, unknown>];
  const changed = Object.keys(b).filter((k) => (a ? a[k] !== b[k] : b[k] !== null));
  if (!changed.length) return;
  await auditHrScreen(who, "salaryProfiles.put", { targetType: "HrEmployee", targetId: employeeId }, { created: !was, changed });
}
