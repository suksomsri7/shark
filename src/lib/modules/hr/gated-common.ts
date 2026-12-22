// gated-common.ts — ของกลางของตัวห่อ `*-gated.ts` (ใบ HRAPI-SVC): ผลลัพธ์แบบมีรหัสคงที่ + ตัวแปลงคำปฏิเสธของด่าน/บริการเป็นรหัส
//
// สัญญาของตัวห่อทุกตัว `xxxAs(ctx, viewer, input)`:
//   • ctx = ร้าน + ระบบ HR ที่ผู้เรียก "ยืนยันแล้ว" ว่า viewer เป็นสมาชิกของ ctx.tenantId (ตัวห่อไม่อ่าน Membership ซ้ำ — action ก็ไม่อ่าน: ได้จาก session)
//   • viewer = สมาชิกภาพจริงของ "คน" (HrViewer) · userId ถูกเขียนลงคอลัมน์ผู้ทำ/ประวัติ ⇒ ว่าง หรือ "apikey:…" = ACTOR_REQUIRED (มติ R2 ของ HRAPI)
//   • ปฏิเสธ = คืน { ok:false, code, reason? } ไม่โยน · `code` คงที่ (UPPER_SNAKE) · `reason` = ข้อความไทยคงที่ของด่าน/บริการเดิม (มีเมื่อส่งถึงผู้ใช้ได้)
//   • ข้อผิดพลาดที่ไม่คาดคิด (ฐานข้อมูลล่ม ฯลฯ) ยังโยนตามเดิม — ผู้เรียกแปลงเป็น 500
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { tenantDb } from "@/lib/core/db";
import type { ZodType } from "zod";
import { branchText, RUN_ALL_BRANCHES_TH, type GateAuth } from "./action-gates";
import type { HrViewer } from "./privacy";
import { HR_CREATE_NEEDS_UNIT_TEXT, HR_OTHER_BRANCH_TEXT, HR_UNASSIGNED_TEXT, HR_UNIT_NOT_FOUND_TEXT, PAY_SCOPE_NO_ACCESS_TEXT } from "./scope";

export type GatedFail = { ok: false; code: string; reason?: string };
export type Gated<T extends object = object> = ({ ok: true } & T) | GatedFail;

/** รหัสของด่าน (ใช้ร่วมกันทุกตัวห่อ) */
export const GATE_CODE = {
  forbidden: "FORBIDDEN", // ไม่มีคีย์ของงาน (หรือไม่เห็นข้อมูลเงินเดือน เมื่องานต้องเห็น)
  actor: "ACTOR_REQUIRED", // viewer ไม่ใช่คนจริง
  input: "INVALID_INPUT", // ไม่ผ่าน schema
  notFound: "NOT_FOUND", // ระบบ HR/แถวไม่อยู่ในร้านของ ctx (คำตอบเดียวกับไม่มีอยู่)
  otherBranch: "OTHER_BRANCH",
  unassigned: "BRANCH_UNASSIGNED",
  branchRequired: "BRANCH_REQUIRED",
  branchNotFound: "BRANCH_NOT_FOUND",
  allBranches: "ALL_BRANCHES_REQUIRED",
  payScope: "NOT_FOUND_OR_PAY_SCOPE",
  refused: "REFUSED", // บริการปฏิเสธด้วยเหตุที่ไม่มีรหัสเฉพาะ — อ่าน reason
} as const;

const BRANCH_CODES = new Map<string, string>([
  [HR_OTHER_BRANCH_TEXT, GATE_CODE.otherBranch],
  [HR_UNASSIGNED_TEXT, GATE_CODE.unassigned],
  [HR_CREATE_NEEDS_UNIT_TEXT, GATE_CODE.branchRequired],
  [HR_UNIT_NOT_FOUND_TEXT, GATE_CODE.branchNotFound],
  [RUN_ALL_BRANCHES_TH, GATE_CODE.allBranches],
  [PAY_SCOPE_NO_ACCESS_TEXT, GATE_CODE.payScope],
]);
/** รหัสของข้อความด่านสาขา (null = ไม่ใช่ข้อความของด่านสาขา) */
export const branchCodeOf = (text: string | null | undefined): string | null => (text ? (BRANCH_CODES.get(text) ?? null) : null);

export const deny = (code: string, reason?: string | null): GatedFail => ({ ok: false, code, ...(reason ? { reason } : {}) });

/** สมาชิกภาพของผู้ดูในรูปที่ evaluate รับ (รูปร่างผิด = ค่าว่าง ⇒ ไม่มีสิทธิ์) — ค่าเดียวกับ memberOf ใน actions.ts */
export function memberOfViewer(v: HrViewer): MembershipCtx {
  return {
    role: v.role,
    unitAccess: (Array.isArray(v.unitAccess) ? v.unitAccess : []) as string[],
    permissions: (v.permissions && typeof v.permissions === "object" ? v.permissions : {}) as Record<string, unknown>,
  };
}
export const gateAuthOf = (v: HrViewer): GateAuth => ({ active: { role: v.role, unitAccess: v.unitAccess } });
/** คีย์ hr.* ของผู้ดู (+ สาขาเป้าหมายเมื่อด่านสาขาคืนมา) — ตัวตัดสินเดียวกับ assertHrCan ของหน้าจอ */
export const canHr = (v: HrViewer, action: string, unitId?: string): boolean => evaluate(memberOfViewer(v), { module: "hr", action, ...(unitId ? { unitId } : {}) });
/** ผู้ทำต้องเป็นคนจริง — null = ผ่าน */
export function actorRefusal(v: HrViewer | null | undefined): GatedFail | null {
  const uid = v && typeof v.userId === "string" ? v.userId.trim() : "";
  return !v || typeof v.role !== "string" || !uid || uid.startsWith("apikey:") ? deny(GATE_CODE.actor) : null;
}
/**
 * สัญญา "viewer เป็นสมาชิกจริงของร้านใน ctx" — ตรวจกับฐาน (1 คำสั่ง): มีแถว Membership ที่ยอมรับแล้วของ ctx.tenantId และบทบาทตรงกับที่ส่งมา · null = ผ่าน
 *   ไม่ต้องเรียกเมื่อ viewer มาจาก `hrOpViewer(actor)` (hr/api/actor.ts) และ ctx = { actor.tenantId, actor.systemId } ของ actor ตัวเดียวกัน — ตัวนั้นอ่านแถวเดียวกันมาแล้ว
 *   ผู้เรียกอื่น (cron · สะพานโมดูล · งานที่ประกอบ viewer เอง) ต้องเรียกก่อนตัวห่อ
 */
export async function assertViewerOfTenant(ctx: { tenantId: string }, v: HrViewer | null | undefined): Promise<GatedFail | null> {
  const no = actorRefusal(v);
  if (no) return no;
  const m = ctx?.tenantId ? await tenantDb({ tenantId: ctx.tenantId }).membership.findFirst({ where: { tenantId: ctx.tenantId, userId: v!.userId, acceptedAt: { not: null } }, select: { role: true } }) : null;
  return m && m.role === v!.role ? null : deny(GATE_CODE.actor);
}
/** รันด่านที่โยน HrBranchError (action-gates) → ค่า หรือคำปฏิเสธพร้อมรหัส · ข้อผิดพลาดอื่นโยนต่อ */
export async function branchGate<T>(fn: () => T | Promise<T>): Promise<{ value: T } | GatedFail> {
  try {
    return { value: await fn() };
  } catch (e) {
    const text = branchText(e);
    if (text === null) throw e;
    return deny(branchCodeOf(text) ?? GATE_CODE.otherBranch, text);
  }
}
export const refusedBy = (x: object): x is GatedFail => (x as { ok?: unknown }).ok === false;

/** ตรวจ input ด้วย schema ของตัวห่อ — ไม่ผ่าน = INVALID_INPUT + ชื่อช่องแรกที่ผิด (ไม่สะท้อนค่าที่ส่งมา) */
export function parseInput<T>(schema: ZodType<T>, input: unknown): { data: T } | GatedFail {
  const r = schema.safeParse(input);
  if (r.success) return { data: r.data };
  const path = r.error.issues[0]?.path.map(String).join(".") ?? "";
  return deny(GATE_CODE.input, path || undefined);
}

/** "revokeOwner" → "REVOKE_OWNER" */
export const upperSnake = (k: string): string => k.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();
/** รหัสจากตารางข้อความคงที่ของโมดูล (คีย์ของตาราง) — ไม่พบ = null */
export function codeFromTable(table: Readonly<Record<string, string>>, reason: string | null | undefined): string | null {
  if (!reason) return null;
  const hit = Object.entries(table).find(([, t]) => t === reason);
  return hit ? upperSnake(hit[0]) : null;
}
/** รหัสจากต้นข้อความ (บริการที่คืนแต่ข้อความ) — ไม่พบ = REFUSED · ข้อสอบ qc-hr-api-svc ตรวจว่ารหัสออกจริงจากบริการ */
export function codeFromPrefix(table: readonly (readonly [prefix: string, code: string])[], reason: string | null | undefined): string {
  return table.find(([p]) => !!reason && reason.startsWith(p))?.[1] ?? GATE_CODE.refused;
}
