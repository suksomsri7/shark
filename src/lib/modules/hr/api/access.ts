// access.ts — "คน" ทำ op ของ HR ได้ไหม (HRAPI-0 · มติ R2/R4) — ตัวตัดสินเดียวของเครื่องมือผู้ช่วย · ด่านกดยืนยัน · ตัวรัน op
//
// `op.action` = scope ของ "คีย์ API" (บางตัวไม่มีคนถือได้เลย — API_KEY_ONLY_PERMISSIONS) ⇒ คนต้องตัดสินด้วย **ด่านของหน้าจอ** ไม่ใช่ชื่อ scope:
//   hr.employee.read → หน้าทะเบียนพนักงาน (hrPageAccessOf.register) · hr.roster.read → ผู้อ่านตารางกะ (canReadRoster)
//   hr.payroll.read  → ผู้ดูเงินเดือน (canViewPayroll — MANAGER ไม่ผ่านเอง · แคบกว่า evaluate โดยตั้งใจ)
//   hr.{roster,employee,settings}.write → ปุ่มของหน้านั้น = hr.employee.create
//   hr.{time.write,time.decide,payroll.write} · hr.files.read → แต่ละ op ใช้คีย์ต่างกัน ⇒ op ต้องประกาศ `personKeys` เอง (ไม่ประกาศ = ปฏิเสธคน)
//   คีย์ RBAC จริง (hr.leave.* · hr.payroll.create/approve/pay/reverse · hr.payadjust.*) → evaluate ตรงตัว
// 🔴 ห้าม import ของที่ลาก `@/lib/env` (ทะเบียน AI โหลดไฟล์นี้ในโหมดไร้ env — fitness F10)
import { canViewPayroll, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { API_KEY_ONLY_PERMISSIONS } from "@/lib/core/permissions";
import type { ApiOp } from "@/lib/api/op";
import { hrPageAccessOf, type HrViewer } from "../privacy";
import { canReadRoster } from "../roster-board";

export type { HrViewer } from "../privacy";

/**
 * ช่องทางของ op (มติ R1): `rest+tool` = REST ด้วยคีย์ + เครื่องมือผู้ช่วย/MCP · `tool` = เสนอให้คนยืนยันเท่านั้น (คีย์ยิง REST ตรง = 403
 * human_confirmation_required) · `rest` = REST เท่านั้น (ไฟล์ · ของที่ไม่ให้ผู้ช่วยเห็น)
 */
export type HrChannel = "rest+tool" | "tool" | "rest";
export type HrTarget = { ok: true; label: string } | { ok: false; gone?: boolean };
export type HrOpMeta = {
  channel: HrChannel;
  /** ของ "ตัวพนักงานเอง" — คีย์ API (REST และ MCP) = 403 person_required */
  person: boolean;
  /** scope ที่คีย์ต้องถือเพิ่มจาก `action` */
  needs: readonly string[];
  /** คีย์ RBAC ของปุ่มจริง (มีตัวใดตัวหนึ่ง) — ไม่ระบุ = แปลงจาก `action` */
  personKeys?: readonly string[];
  /** กติกาของหน้าจอที่คีย์ตัวเดียวบอกไม่ได้ (ตรวจเพิ่มจาก personKeys) */
  personGate?: (v: HrViewer) => boolean;
  /** เครื่องมือเขียนมือของเดิมที่ครอบ op นี้ให้ "คน" แล้ว ⇒ เครื่องมือของทะเบียนยื่นให้คีย์ API เท่านั้น (คนไม่เห็นของซ้ำ) */
  handTool?: string;
  /** คำอธิบาย/ค่าที่ใช้ได้ของตัวแปรใน path (JSON Schema) — ให้โมเดลไม่ต้องเดา */
  params?: Readonly<Record<string, Record<string, unknown>>>;
  /** ข้อเสนอ: ของที่จะถูกแตะ ในสายตาของผู้กระทำ — label ขึ้นการ์ดยืนยัน · ok:false = มองไม่เห็น/ไม่มีสิทธิ์ (`gone` = ข้อมูลหายไปหลังเสนอ) */
  target?: (c: HrTargetCtx) => Promise<HrTarget>;
  /** ข้อเสนอ: ลายนิ้วมือของข้อมูลที่ใช้ตัดสินใจ — ตอนยืนยันไม่ตรงกับตอนเสนอ = ข้อมูลเปลี่ยน ไม่เขียนอะไร */
  basis?: (c: HrTargetCtx) => Promise<string>;
  /** ข้อความไทยเมื่อยืนยันแล้วทำสำเร็จ (ไม่ระบุ = "<label>เรียบร้อยแล้ว") */
  doneTh?: string;
};
export type HrTargetCtx = { actor: import("@/lib/api/actor").ApiActor; ctx: { tenantId: string; systemId: string }; params: Record<string, string>; input: Record<string, unknown> };
export type HrApiOp = ApiOp & { readonly hr: HrOpMeta };

/** scope งานเขียนที่ปุ่มบนจอใช้คีย์เดียวกันทั้งหน้า */
const BUTTON_KEY: Readonly<Record<string, string>> = { "hr.roster.write": "hr.employee.create", "hr.employee.write": "hr.employee.create", "hr.settings.write": "hr.employee.create" };

/** คนถือสิทธิ์ที่ตรงกับ scope/คีย์นี้ไหม (ด่านของหน้าจอ) */
export function hrPersonCan(v: HrViewer | null | undefined, key: string): boolean {
  if (!v || !v.userId || v.userId.startsWith("apikey:")) return false;
  if (key === "hr.employee.read") return hrPageAccessOf(v).register;
  if (key === "hr.roster.read") return canReadRoster(v);
  if (key === "hr.payroll.read") return canViewPayroll(v);
  const real = Object.prototype.hasOwnProperty.call(BUTTON_KEY, key) ? BUTTON_KEY[key]! : key;
  if (API_KEY_ONLY_PERMISSIONS.has(real)) return false; // hr.time.* · hr.payroll.write · hr.files.read ต้องมี personKeys ของ op
  return evaluate(v, { module: "hr", action: real });
}

/** คีย์ RBAC ของคนที่กดปุ่มนี้บนจอได้ (ตัวแรก = คีย์หลักของตารางข้อเสนอ) */
export function hrPersonKeysOf(op: Pick<HrApiOp, "action" | "hr">): readonly string[] {
  return op.hr.personKeys ?? [BUTTON_KEY[op.action] ?? op.action];
}

/** คนนี้ทำ op นี้ได้ไหม (ระดับร้าน — สาขา/แถวตรวจใน op/บริการ) */
export function hrPersonCanOp(v: HrViewer | null | undefined, op: Pick<HrApiOp, "action" | "hr">): boolean {
  if (!v || !hrPersonKeysOf(op).some((k) => hrPersonCan(v, k))) return false;
  return op.hr.personGate ? op.hr.personGate(v) === true : true;
}

/** scope ที่ไม่มีคีย์ของปุ่มเดียวให้แปลง — op ที่เปิดเป็นเครื่องมือด้วย scope เหล่านี้ต้องประกาศ personKeys */
export const hrScopeNeedsPersonKeys = (action: string): boolean =>
  API_KEY_ONLY_PERMISSIONS.has(action) && !(action in BUTTON_KEY) && action !== "hr.employee.read" && action !== "hr.roster.read";

/** Membership ของคนใน actor ของ AI → ผู้ดูของ HR */
export const hrViewerFrom = (m: MembershipCtx, userId: string): HrViewer => ({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? [...m.unitAccess] : [], permissions: { ...(m.permissions ?? {}) }, userId });
