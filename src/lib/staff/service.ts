// ผู้ใช้งานของร้าน + สิทธิ์ (WO-CW2 · ปิดช่องโหว่ G6/G7)
//
// เรื่องเดิม: `prisma.membership.create/update` ไม่มีที่ไหนในรีโปเลย นอกจาก account-deletion.ts
// (ตอนส่งมอบ OWNER) ⇒ ร้านมีผู้ใช้งานได้แค่คนที่ "สมัครเอง" · และ `HrEmployee.linkedUserId`
// เป็นฟิลด์ตายที่ไม่มีโค้ดไหนอ่านหรือเขียนเลย ⇒ ทะเบียนพนักงาน HR กับ "คนที่ล็อกอินได้" ไม่เคยเชื่อมกัน
//
// มติเจ้าของ (W2 · 31 ส.ค. 2026): **ไม่มีพิธีเชิญ** — แอดมินเลือกพนักงานจากทะเบียน HR
// แล้วกดให้สิทธิ์ได้เลย · พนักงานล็อกอินเองด้วย magic link/OTP ที่มีอยู่แล้ว (ระบบเป็น passwordless)
//
// 🔴 กติกาความปลอดภัยของไฟล์นี้ (fail-closed ทุกข้อ)
//   1. สิทธิ์ของ "ผู้สั่ง" อ่านจาก DB เสมอ — ห้ามเชื่อ role/permissions ที่ส่งมาจากฟอร์ม
//   2. ห้ามให้สิทธิ์ที่ตัวเองไม่มี (ไม่งั้นคนเดียวยกระดับตัวเองผ่านบัญชีอื่นได้)
//   3. ห้ามแก้สิทธิ์ตัวเอง ยกเว้น OWNER
//   4. OWNER คนสุดท้ายห้ามถูกลดสิทธิ์/ถอนออก (แบบเดียวกับมติใน platform/account-deletion.ts)
//   5. คีย์ที่เขียนลง `Membership.permissions` (คอลัมน์ Json) ต้องอยู่ในทะเบียน core/permissions.ts
//   6. ถอนสิทธิ์ = **ไม่ลบแถว** (ประวัติ `ChatMessage.senderUserId` / AuditLog ต้องยังอ้างชื่อคนได้)
//
// 📌 ทำไมใช้ `prisma` ตรง ไม่ใช่ `tenantDb`:
//   · `Membership` / `User` เป็นแกน **global** ในทะเบียน core/scope.ts (auth ต้อง list ข้ามร้านได้)
//   · `HrEmployee` เป็นแกน **system** ⇒ `tenantDb({tenantId})` จะโยนเพราะไม่มี systemId
//     แต่งานนี้ต้องรวมพนักงานจาก **ทุกระบบ HR** ของร้าน ⇒ query ด้วย tenantId ตรง
//     ทุก where ด้านล่างจึงมี `tenantId` กำกับมือเสมอ (fail-closed ด้วยตัวเอง)

import type { Membership, Prisma, Role, User } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit"; // HR H0.7 ▸ audit hr.employee.link ◂
import { clearImmediateInTx, revokeGrantsInTx } from "@/lib/oauth/revoke"; // HRAPI-FINAL-FIX (F5) ◂
import { endLineLinksForAccountInTx } from "@/lib/modules/hr"; // HR H4.5 ▸ การผูก LINE ของพนักงานใช้ได้เฉพาะ (แถวพนักงาน, บัญชีที่ขอรหัส) — ปิดในธุรกรรมเดียวกับการเปลี่ยนบัญชี ◂
import { isPhonePlaceholderEmail } from "@/lib/core/phone-auth";
import {
  canAssignRole,
  canGrantPermission,
  canGrantPermissionValue,
  canGrantUnitAccess,
  canViewPayroll,
  evaluate,
  type MembershipCtx,
} from "@/lib/core/rbac";
import {
  // CRM C1.7 ▸ คีย์ CRM ที่ให้ได้เฉพาะเจ้าของร้าน ◂
  CRM_OWNER_ONLY_KEYS,
  // SVC R0.5 ▸ คีย์ตั้งค่าที่ให้ได้เฉพาะเจ้าของร้าน (settings.integrations.manage) ◂
  SETTINGS_OWNER_ONLY_KEYS,
  isApiKeyOnlyPermission, // HR H4.8 ▸ คีย์ของคีย์ API เท่านั้น ◂
  isPermissionKey,
  isPermissionParamKey,
  moduleOfPermissionKey,
  permissionLabel,
} from "@/lib/core/permissions";

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "เจ้าของกิจการ",
  MANAGER: "ผู้จัดการ",
  STAFF: "พนักงาน",
};

export const ROLE_HINTS: Record<Role, string> = {
  OWNER: "ทำได้ทุกอย่างในร้าน รวมถึงตั้งสิทธิ์คนอื่น",
  // CRM C1.7 ▸ ยกเว้น 5 คีย์ตั้งค่าของ CRM ที่เจ้าของร้านต้องให้เอง (§6.1) ◂
  MANAGER: "ทำได้ทุกอย่างเฉพาะในสาขาที่ดูแล ยกเว้นงานตั้งค่าของระบบ CRM (ตั้งค่า pipeline · คีย์ API · วัตถุกำหนดเอง · การมองเห็น · ทีมขาย) และการจัดการศูนย์เชื่อมต่อ (คีย์ผู้ให้บริการภายนอก) ที่เจ้าของร้านต้องเปิดให้เอง",
  STAFF: "ทำได้เฉพาะข้อที่ติ๊กให้เท่านั้น",
};

/** action ที่ต้องมีถึงจะจัดการผู้ใช้งานคนอื่นได้ — ตรงกับทะเบียน core/permissions.ts */
export const STAFF_ADMIN_ACTION = "settings.staff.write";
export const STAFF_READ_ACTION = "settings.staff.read";
const STAFF_MODULE = "settings";

export type StaffOk = { ok: true; userId?: string; membershipId?: string };
export type StaffFail = { ok: false; reason: string };
export type StaffResult = StaffOk | StaffFail;

const fail = (reason: string): StaffFail => ({ ok: false, reason });

// ─────────────────────────────────────────────────────────────────────────────
// ตัวช่วยภายใน
// ─────────────────────────────────────────────────────────────────────────────

type PermissionMap = Record<string, unknown>;

function ctxOf(m: Pick<Membership, "role" | "unitAccess" | "permissions">): MembershipCtx {
  return {
    role: m.role,
    unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [],
    permissions: (m.permissions ?? {}) as PermissionMap,
  };
}

/** อ่านสิทธิ์ของผู้สั่งจาก DB + ตรวจด่านของหน้าตั้งสิทธิ์เอง (ไม่เชื่อค่าที่ส่งเข้ามา) */
async function loadActor(
  tenantId: string,
  actorUserId: string,
): Promise<{ ok: true; membership: Membership; ctx: MembershipCtx } | StaffFail> {
  if (!tenantId || !actorUserId) return fail("ระบบยังไม่รู้ว่าคุณกำลังทำรายการในกิจการไหน กรุณาเข้าสู่ระบบใหม่อีกครั้ง");
  const membership = await prisma.membership.findFirst({
    where: { userId: actorUserId, tenantId, acceptedAt: { not: null } },
  });
  if (!membership) return fail("บัญชีของคุณยังไม่ได้อยู่ในกิจการนี้ กรุณาเข้าสู่ระบบใหม่ หรือให้เจ้าของร้านเพิ่มคุณเข้ากิจการก่อน");
  const ctx = ctxOf(membership);
  if (!evaluate(ctx, { module: STAFF_MODULE, action: STAFF_ADMIN_ACTION })) {
    return fail("บัญชีของคุณยังไม่ได้รับสิทธิ์ “จัดการผู้ใช้งาน” ให้เจ้าของร้านหรือผู้จัดการเปิดสิทธิ์นี้ให้ก่อน");
  }
  return { ok: true, membership, ctx };
}

/**
 * SEC S3a.1-S2 ▸ R-Z15 (L1 M-3 · m-3): ด่านระดับของ "เป้าหมาย" อยู่ใน lib (ทุกทาง — เว็บ · แอป · setStaffLevels):
 *   OWNER แตะได้ทุกคน · MANAGER และ STAFF ที่มี settings.staff.write แตะได้เฉพาะ STAFF และตั้งบทบาทได้แค่ STAFF ◂
 */
const MSG_STAFF_ONLY_TARGET = "ผู้จัดการ (และผู้ดูแลผู้ใช้งาน) แก้ไข ระงับ หรือเปิดคืนได้เฉพาะ “พนักงาน” — ให้เจ้าของกิจการเป็นผู้ทำรายการนี้";
function targetRoleProblem(actorRole: Role, targetRole: Role, nextRole?: Role): StaffFail | null {
  if (actorRole === "OWNER") return null;
  if (targetRole !== "STAFF") return fail(MSG_STAFF_ONLY_TARGET);
  if (nextRole !== undefined && nextRole !== "STAFF") return fail(MSG_STAFF_ONLY_TARGET);
  return null;
}

/** นับ OWNER คนอื่นที่ยังใช้งานอยู่ในร้าน (ไม่รวมคนที่กำลังจะถูกแก้) */
async function countOtherActiveOwners(tenantId: string, exceptUserId: string): Promise<number> {
  return prisma.membership.count({
    where: { tenantId, role: "OWNER", acceptedAt: { not: null }, userId: { not: exceptUserId } },
  });
}

const LAST_OWNER_REASON =
  "คนนี้เป็นเจ้าของกิจการคนสุดท้าย ถ้าลดสิทธิ์หรือถอนออกจะไม่มีใครเข้าไปตั้งค่าร้านได้อีกเลย — ตั้งให้อีกคนเป็นเจ้าของกิจการก่อน แล้วค่อยกลับมาทำรายการนี้";

/** เขียน AuditLog แบบไม่ทำให้งานหลักพัง (แพตเทิร์นเดียวกับ modules/account/access.ts) */
async function writeStaffAudit(input: {
  tenantId: string;
  actorId: string;
  action: string;
  targetId: string;
  before?: unknown;
  after?: unknown;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorType: "USER",
        actorId: input.actorId,
        action: input.action,
        targetType: "Membership",
        targetId: input.targetId,
        before: (input.before ?? undefined) as never,
        after: (input.after ?? undefined) as never,
      },
    });
  } catch {
    // audit ล้มเหลวห้ามทำให้การตั้งสิทธิ์พัง (แต่ก็ห้ามเงียบจนไม่มีร่องรอย — ดู ops log ที่ชั้นบน)
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (v: string) => v.trim().toLowerCase();

/** ล้าง unitAccess ให้เหลือค่าที่ใช้ได้จริง — `["*"]` = ทุกสาขา */
function normalizeUnitAccess(input: string[]): string[] {
  const clean = [...new Set(input.map((s) => String(s).trim()).filter(Boolean))];
  return clean.includes("*") ? ["*"] : clean;
}

export type PermissionValidation =
  | { ok: true; value: PermissionMap }
  | { ok: false; reason: string };

/**
 * ตรวจว่าคีย์ที่รับมาอยู่ในทะเบียนกลางจริง — `Membership.permissions` เป็น Json
 * ถ้าไม่กั้นตรงนี้ จะเขียนคีย์อะไรก็ได้ลง DB แล้วไม่มีวันตรงกับ assertCan (สิทธิ์ผี)
 */
export function validatePermissionInput(input: PermissionMap): PermissionValidation {
  const value: PermissionMap = {};
  for (const [key, raw] of Object.entries(input)) {
    if (isPermissionParamKey(key)) {
      if (raw === null || raw === undefined || raw === "") continue; // ไม่กรอก = ไม่จำกัด
      const n = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        return { ok: false, reason: `ค่าของ “${permissionLabel(key)}” ต้องเป็นตัวเลขที่ไม่ติดลบ` };
      }
      value[key] = Math.trunc(n);
      continue;
    }
    if (!isPermissionKey(key)) {
      return {
        ok: false,
        reason: `ระบบไม่รู้จักสิทธิ์ “${key}” จึงยังบันทึกให้ไม่ได้ — กรุณารีเฟรชหน้านี้แล้วติ๊กใหม่อีกครั้ง`,
      };
    }
    // HR H4.8 ▸ คีย์ของคีย์ API เท่านั้น (hr.employee.read / hr.roster.read) ให้พนักงานไม่ได้ ◂
    if (isApiKeyOnlyPermission(key) && (raw === true || raw === "true" || raw === "on" || raw === "1")) return { ok: false, reason: `สิทธิ์ “${permissionLabel(key)}” ใช้ได้กับคีย์ API เท่านั้น — ให้พนักงานไม่ได้` }; // HR H4.8 ◂
    if (raw === true || raw === "true" || raw === "on" || raw === "1") value[key] = true;
    // ค่าอื่น (false / ไม่ติ๊ก) = ไม่ให้สิทธิ์ → ไม่เขียนคีย์ลงไปเลย
  }
  return { ok: true, value };
}

/**
 * รวมชุดสิทธิ์ใหม่กับของเดิม — เก็บคีย์เก่าที่ทะเบียน "ยังไม่รู้จัก" ไว้ตามเดิม
 * เหตุผล: ถ้าลบทิ้ง จะเป็นการถอนสิทธิ์/ถอนเพดานเงียบ ๆ ตอนแอดมินแค่มากดบันทึกหน้าเดิม
 * (เช่นเพดานวงเงินอนุมัติที่หายไป = จากจำกัด กลายเป็นไม่จำกัด — อันตรายกว่าเก็บไว้)
 */
function mergePermissions(current: PermissionMap, next: PermissionMap): PermissionMap {
  const legacy: PermissionMap = {};
  for (const [k, v] of Object.entries(current)) {
    if (!isPermissionKey(k) && !isPermissionParamKey(k)) legacy[k] = v;
  }
  return { ...legacy, ...next };
}

/** ตรวจการยกระดับสิทธิ์: ทุกข้อที่ "เพิ่มขึ้นจากของเดิม" ผู้สั่งต้องมีเองก่อน · SEC S1.25 ▸ export ให้คำเชิญ (staff/invite.ts) ใช้ตัวตรวจชุดเดียวกัน ◂ */
export function checkNoEscalation(actor: MembershipCtx, current: PermissionMap, next: PermissionMap): StaffFail | null {
  for (const [key, val] of Object.entries(next)) {
    if (val === true) {
      if (current[key] === true) continue; // มีอยู่แล้ว ไม่ใช่การเพิ่ม
      const moduleName = moduleOfPermissionKey(key);
      if (!moduleName) return fail(`ระบบไม่รู้จักสิทธิ์ “${key}” จึงยังบันทึกให้ไม่ได้`);
      // CRM C1.7 ▸ 5 คีย์ตั้งค่าของ CRM (และ `crm.*` ที่ครอบมัน) ให้ได้เฉพาะเจ้าของร้าน — MANAGER ไม่มีคีย์เหล่านี้โดยปริยาย (§6.1)
      //   แต่ rbac.evaluate ให้ MANAGER ผ่านทุกอย่าง ⇒ ถ้าไม่กันตรงนี้ ผู้จัดการจะแจกคีย์ที่ตัวเองไม่มีได้ (ยกระดับสิทธิ์) ◂
      if ((key === "crm.*" || CRM_OWNER_ONLY_KEYS.includes(key)) && actor.role !== "OWNER") {
        return fail(`สิทธิ์ “${permissionLabel(key)}” ของระบบ CRM ให้ได้เฉพาะเจ้าของร้าน — ให้เจ้าของร้านเป็นผู้เปิดสิทธิ์ข้อนี้แทน`);
      }
      // SVC R0.5 ▸ ศูนย์เชื่อมต่อ (คีย์ผู้ให้บริการภายนอก) — ให้ได้เฉพาะเจ้าของร้าน แม้ผู้สั่งจะถือคีย์นี้เองก็ตาม (ใบสั่ง R0.5 §8 ข้อ 10) ◂
      if (SETTINGS_OWNER_ONLY_KEYS.includes(key) && actor.role !== "OWNER") {
        return fail(`สิทธิ์ “${permissionLabel(key)}” ให้ได้เฉพาะเจ้าของร้าน — ให้เจ้าของร้านเป็นผู้เปิดสิทธิ์ข้อนี้แทน`);
      }
      // SEC S1.25 ▸ R-S1.25e: สิทธิ์เงินเดือน (`hr.payroll.*`) แจกได้เฉพาะคนที่ดูเงินเดือนได้เอง (OWNER / hr.payroll.read) — MANAGER ผ่าน evaluate แต่ไม่เห็นเงินเดือน ◂
      if (key.startsWith("hr.payroll.") && !canViewPayroll(actor)) {
        return fail(`สิทธิ์ “${permissionLabel(key)}” ให้ได้เฉพาะเจ้าของกิจการหรือผู้มีสิทธิ์ดูเงินเดือน`);
      }
      if (!canGrantPermission(actor, moduleName, key)) {
        return fail(
          `คุณยังไม่มีสิทธิ์ “${permissionLabel(key)}” จึงมอบให้คนอื่นไม่ได้ — ให้เจ้าของร้านเป็นผู้เปิดสิทธิ์ข้อนี้แทน`,
        );
      }
      continue;
    }
    if (typeof val === "number") {
      const cur = typeof current[key] === "number" ? (current[key] as number) : undefined;
      if (cur !== undefined && val <= cur) continue; // ลดลง/เท่าเดิม ไม่ใช่การเพิ่ม
      if (!canGrantPermissionValue(actor, key, val)) {
        return fail(
          `ค่าของ “${permissionLabel(key)}” ที่ตั้งให้เกินเพดานของคุณเอง — ให้เจ้าของร้านเป็นผู้ตั้งค่านี้แทน`,
        );
      }
    }
  }
  // audit 1214 RV2 (SF6) ▸ "เอาเพดานออก" (ค่าตัวเลขเดิมหายไปจากชุดใหม่) = ไม่จำกัด = ยกระดับ — ทำได้เฉพาะผู้ที่เพดานของตัวเองไม่จำกัด
  //   (เดิมตรวจเฉพาะค่าที่ส่งมา ⇒ ผู้มีเพดาน ฿50,000 ล้างเพดานของเพื่อนร่วมงานให้ไม่จำกัดได้) ◂
  for (const [key, cur] of Object.entries(current)) {
    if (typeof cur !== "number" || !isPermissionParamKey(key)) continue;
    if (typeof next[key] === "number") continue;
    if (!canGrantPermissionValue(actor, key, Number.POSITIVE_INFINITY)) {
      return fail(`การเอา “${permissionLabel(key)}” ออก (= ไม่จำกัด) เกินเพดานของคุณเอง — ให้เจ้าของร้านเป็นผู้ตั้งค่านี้แทน`);
    }
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// อ่านข้อมูลสำหรับหน้าจอ
// ─────────────────────────────────────────────────────────────────────────────

export type StaffAccessRow = {
  membershipId: string;
  userId: string;
  email: string;
  name: string;
  role: Role;
  /** ["*"] = ทุกสาขา */
  unitAccess: string[];
  permissions: PermissionMap;
  /** false = ถูกถอนสิทธิ์ (แถวยังอยู่ ประวัติยังอ้างชื่อได้) */
  active: boolean;
  joinedAt: Date;
  /** พนักงานในทะเบียน HR ที่ผูกกับบัญชีนี้ (ปิดหนี้ G7) */
  employee: { id: string; name: string; position: string | null; systemId: string } | null;
};

/**
 * ผู้ใช้งานทั้งหมดของร้าน (รวมคนที่ถูกถอนสิทธิ์ เพื่อให้เปิดคืนได้)
 * SEC S1.25 ▸ R-S1.25j: `{ includeInvites: true }` ⇒ ต่อท้ายแถว "รอรับคำเชิญ" (`pending: true` · ไม่มี membershipId · เบอร์ปิดเลขกลาง) —
 *   ปริยาย (ไม่ส่ง) = ชุดเดิมทุกไบต์ ◂
 */
export async function listStaffAccess(tenantId: string): Promise<StaffAccessRow[]>;
export async function listStaffAccess(
  tenantId: string,
  opts: { includeInvites: true },
): Promise<(StaffAccessRow | import("./invite").PendingInviteRow)[]>;
export async function listStaffAccess(
  tenantId: string,
  opts?: { includeInvites?: boolean },
): Promise<(StaffAccessRow | import("./invite").PendingInviteRow)[]> {
  const rows = await listStaffAccessRows(tenantId);
  if (!opts?.includeInvites) return rows;
  const { pendingInviteRows } = await import("./invite"); // lazy — invite.ts import service.ts (กันวงตอนโหลด)
  return [...rows, ...(await pendingInviteRows(tenantId))];
}

async function listStaffAccessRows(tenantId: string): Promise<StaffAccessRow[]> {
  const memberships = await prisma.membership.findMany({
    where: { tenantId },
    include: { user: true },
    orderBy: { createdAt: "asc" },
  });
  const userIds = memberships.map((m) => m.userId);
  const employees = userIds.length
    ? await prisma.hrEmployee.findMany({ where: { tenantId, linkedUserId: { in: userIds } } })
    : [];
  const empByUser = new Map(employees.map((e) => [e.linkedUserId as string, e]));

  return memberships.map((m) => {
    const u = (m as Membership & { user: User }).user;
    const emp = empByUser.get(m.userId);
    return {
      membershipId: m.id,
      userId: m.userId,
      email: u?.email ?? "",
      // SEC S3a.1-S2 ▸ R-Z26: อีเมล placeholder ของบัญชีเบอร์โทร (local-part = เบอร์) ⇒ "สมาชิก" ไม่โชว์เบอร์ ◂
      name: u?.name?.trim() || (isPhonePlaceholderEmail(u?.email) ? "สมาชิก" : (u?.email ?? "").split("@")[0]) || "ผู้ใช้งาน",
      role: m.role,
      unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [],
      permissions: (m.permissions ?? {}) as PermissionMap,
      active: m.acceptedAt != null,
      joinedAt: m.createdAt,
      employee: emp ? { id: emp.id, name: emp.name, position: emp.position, systemId: emp.systemId } : null,
    };
  });
}

/** ชื่ออื่นที่คงไว้ให้เรียกได้ตามสัญญาของแผน §4.2 */
export const listStaffWithAccess = listStaffAccess;

export type GrantableEmployee = {
  id: string;
  name: string;
  position: string | null;
  email: string | null;
  systemId: string;
  systemName: string;
};

/**
 * พนักงานในทะเบียน HR ที่ยังไม่มีบัญชีเข้าใช้งาน — รวมจาก **ทุกระบบ HR** ของร้าน
 * (ร้านหนึ่งเปิดระบบ HR ได้หลายชุด · HrEmployee ผูก systemId)
 */
export async function listGrantableEmployees(tenantId: string): Promise<GrantableEmployee[]> {
  const employees = await prisma.hrEmployee.findMany({
    where: { tenantId, active: true, linkedUserId: null },
    orderBy: { name: "asc" },
  });
  if (employees.length === 0) return [];
  const systems = await prisma.appSystem.findMany({
    where: { tenantId, id: { in: [...new Set(employees.map((e) => e.systemId))] } },
    select: { id: true, name: true },
  });
  const nameById = new Map(systems.map((s) => [s.id, s.name]));
  return employees.map((e) => ({
    id: e.id,
    name: e.name,
    position: e.position,
    email: e.email,
    systemId: e.systemId,
    systemName: nameById.get(e.systemId) ?? "งานบุคคล",
  }));
}

/** สาขาของร้าน (ให้หน้าจอวาดช่องติ๊ก "เข้าถึงสาขาไหนได้บ้าง") */
export async function listTenantUnits(tenantId: string): Promise<{ id: string; name: string }[]> {
  const units = await prisma.businessUnit.findMany({
    where: { tenantId, status: { not: "ARCHIVED" } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true },
  });
  return units;
}

// ─────────────────────────────────────────────────────────────────────────────
// เขียน
// ─────────────────────────────────────────────────────────────────────────────

/** error ภายในทรานแซกชัน — ใช้พาเหตุผลภาษาไทยออกมาแล้ว rollback ทั้งก้อน */
class StaffRuleError extends Error {
  constructor(public readonly reason: string) {
    super(reason);
    this.name = "StaffRuleError";
  }
}

export type GrantStaffAccessInput = {
  tenantId: string;
  actorUserId: string;
  /** HrEmployee.id ในร้านนี้ */
  employeeId: string;
  email: string;
};

/**
 * ให้พนักงานในทะเบียน HR เข้าใช้งานระบบได้ (มติ W2 — ไม่มีพิธีเชิญ)
 *
 * 🔴 ทั้งก้อนอยู่ในทรานแซกชันเดียว: สร้าง User สำเร็จแต่ Membership ล้ม = ผู้ใช้ผีที่ล็อกอินได้
 *    แต่ไม่มีร้าน และพนักงานคนนั้นจะถูกกันออกจากการให้สิทธิ์รอบหน้าเพราะอีเมลถูกใช้ไปแล้ว
 */
export async function grantStaffAccess(input: GrantStaffAccessInput): Promise<StaffResult> {
  const actor = await loadActor(input.tenantId, input.actorUserId);
  if (!actor.ok) return actor;

  const email = normalizeEmail(String(input.email ?? ""));
  if (!EMAIL_RE.test(email)) {
    return fail("กรุณากรอกอีเมลที่ใช้เข้าระบบได้จริง เช่น somchai@example.com (พนักงานจะใช้อีเมลนี้รับลิงก์เข้าระบบ)");
  }
  if (!input.employeeId) return fail("กรุณาเลือกพนักงานจากทะเบียนก่อน");

  try {
    const attempt = () => prisma.$transaction(async (tx) => {
      // 1) พนักงานต้องอยู่ในร้านนี้จริง (กันส่ง employeeId ของร้านอื่นมาจากฟอร์ม)
      const employee = await tx.hrEmployee.findFirst({
        where: { id: input.employeeId, tenantId: input.tenantId },
      });
      if (!employee) {
        throw new StaffRuleError("ไม่พบพนักงานคนนี้ในทะเบียนของกิจการนี้ — กรุณารีเฟรชหน้าแล้วเลือกใหม่อีกครั้ง");
      }
      if (!employee.active) {
        throw new StaffRuleError(`“${employee.name}” ถูกปิดสถานะในทะเบียนพนักงานอยู่ — เปิดสถานะในระบบงานบุคคลก่อน แล้วค่อยให้สิทธิ์เข้าใช้งาน`);
      }

      // 2) upsert User ตามอีเมล — ระบบเป็น passwordless ไม่มีรหัสผ่านให้ตั้ง
      //    มีบัญชีอยู่แล้ว = ใช้ตัวเดิม (คนเดียวอยู่ได้หลายร้าน)
      const user = await tx.user.upsert({
        where: { email },
        update: {},
        create: { email, name: employee.name },
      });
      // HF-HR-0 ▸ รอบ 5 (R5.3): ให้สิทธิ์ "บัญชีเดียวกัน" หลายรายการพร้อมกัน ต่อคิวกันต่อ (ร้าน, บัญชี) ด้วยล็อกระดับธุรกรรม — ก่อนตรวจ
      //   "บัญชีนี้ผูกกับพนักงานอื่นแล้ว" ⇒ รายการที่สองเห็นผลของรายการแรกเสมอ (ไม่มี schema ใหม่ · ด่านแถวของ R4.3 ยังอยู่ข้างล่าง)
      //   ลำดับล็อก: แถว User (upsert ข้างบน) → advisory คีย์นี้ → แถว HrEmployee/Membership · คีย์ `staff-link:*` ไม่มีที่อื่นถือ ⇒ ไม่มีวงล็อกกลับด้าน ◂
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`staff-link:${input.tenantId}:${user.id}`}, 0))`;

      if (employee.linkedUserId && employee.linkedUserId !== user.id) {
        throw new StaffRuleError(`“${employee.name}” ผูกกับบัญชีผู้ใช้อื่นไปแล้ว — ถ้าต้องการเปลี่ยนอีเมล ให้แก้ที่หน้าผู้ใช้งานคนนั้นแทน`);
      }
      // HF-HR-0 ▸ การผูกบัญชี = สิทธิ์ "ตัวพนักงานเอง" (เช่นเปิดสลิปเงินเดือนของตัวเอง) ⇒ ห้ามเป็นทางลัด:
      //   (ก) ห้ามผูกเข้าบัญชีของผู้ทำรายการเอง · (ข) 1 บัญชี ↔ พนักงาน 1 คนต่อร้าน ·
      //   (ค) พนักงานที่มีโปรไฟล์เงินเดือน ต้องผูกโดยผู้ดูเงินเดือน (OWNER / hr.payroll.read)
      // HF-HR-0 ▸ รอบ 4 (R4.4): (ก) ใช้กับผู้ที่ไม่ใช่ผู้ดูเงินเดือนเท่านั้น — เจ้าของร้านคนเดียวต้องผูกแถวพนักงานของตัวเองได้ ◂
      if (user.id === input.actorUserId && !canViewPayroll(actor.ctx)) {
        throw new StaffRuleError("ผูกพนักงานเข้ากับบัญชีของผู้ทำรายการเองไม่ได้ — กรุณาใช้อีเมลของพนักงานคนนั้น หรือให้ผู้ดูแลคนอื่นเป็นผู้ให้สิทธิ์");
      }
      const otherLink = await tx.hrEmployee.findFirst({
        where: { tenantId: input.tenantId, linkedUserId: user.id, NOT: { id: employee.id } },
        select: { id: true },
      });
      if (otherLink) {
        throw new StaffRuleError("บัญชีนี้ผูกกับพนักงานอีกคนในกิจการนี้อยู่แล้ว (1 บัญชีผูกได้กับพนักงาน 1 คน) — กรุณาใช้อีเมลอื่น");
      }
      const hasSalary = await tx.hrSalaryProfile.count({ where: { tenantId: input.tenantId, employeeId: employee.id } });
      if (hasSalary > 0 && !canViewPayroll(actor.ctx)) {
        // HR H0.7 ▸ R6 (R4.7 "ผูกก่อนเงินเดือน"): ข้อความใหม่ตามมติ (Q-B) ◂
        throw new StaffRuleError("พนักงานคนนี้มีข้อมูลเงินเดือน — ให้ผู้ดูแลเงินเดือนเป็นคนผูกบัญชี");
      }
      // ◂ HF-HR-0

      // 3) Membership — มีอยู่แล้วในร้านนี้ใช้ตัวเดิม (@@unique([userId, tenantId]))
      const existing = await tx.membership.findFirst({
        where: { userId: user.id, tenantId: input.tenantId },
      });
      // HR H0.7 R11 ▸ R11.1 (review M1): บัญชีที่เป็นเจ้าของกิจการ (role OWNER) ผูกกับแถวพนักงานได้โดยเจ้าของคนนั้นเอง หรือ OWNER ของร้านเท่านั้น —
      //   ไม่งั้นผู้ถือ settings.staff.write ผูกบัญชีเจ้าของเข้ากับพนักงานคนใดก็ได้ แล้วใบลาของพนักงานนั้นเข้าทาง "เจ้าของลาเอง" (R4) ไม่ผ่านการอนุมัติ
      //   ปฏิเสธ = โยนในธุรกรรม ⇒ ไม่เขียนอะไรเลย (ไม่มี audit ตามมติ) · บัญชี MANAGER/STAFF ผูกได้ตามเดิม ◂
      if (existing?.role === "OWNER" && user.id !== input.actorUserId && actor.membership.role !== "OWNER") {
        throw new StaffRuleError("ผูกบัญชีเจ้าของกิจการได้เฉพาะเจ้าของกิจการเอง — ให้เจ้าของกิจการเป็นผู้ทำรายการนี้");
      }
      let membershipId: string;
      let createdNew = false;
      if (existing) {
        membershipId = existing.id;
        if (existing.acceptedAt == null) {
          // SEC S3a.1-S2 ▸ R-Z15: เปิดคืนผ่านการให้สิทธิ์ = เปิดคืน (restore) — ผู้ที่ไม่ใช่ OWNER เปิดคืนได้เฉพาะ STAFF ◂
          if (targetRoleProblem(actor.membership.role, existing.role)) throw new StaffRuleError(MSG_STAFF_ONLY_TARGET);
          // SVC R0.5 ▸ เปิดคืนสมาชิกภาพที่ถือคีย์ owner-only (settings.integrations.manage) = คืนขอบเขตคีย์ผู้ให้บริการภายนอก
          //   ⇒ เฉพาะเจ้าของร้าน (มติผู้ตรวจ R0.5 ข้อ 2 — ทางเดียวกับการขยาย unitAccess ใน updateStaffAccess) ◂
          const prevPerms = (existing.permissions ?? {}) as PermissionMap;
          if (actor.membership.role !== "OWNER" && SETTINGS_OWNER_ONLY_KEYS.some((k) => prevPerms[k] === true)) {
            throw new StaffRuleError(`ผู้ใช้คนนี้ถือสิทธิ์ “${permissionLabel(SETTINGS_OWNER_ONLY_KEYS[0]!)}” — การเปิดสิทธิ์คืนให้คนนี้ทำได้เฉพาะเจ้าของร้าน`);
          }
          // เคยถูกถอนสิทธิ์ไว้ → เปิดคืน (คงบทบาท/สิทธิ์เดิมไว้ ไม่รีเซ็ตให้เสียของ)
          await tx.membership.updateMany({
            where: { id: existing.id, tenantId: input.tenantId },
            data: { acceptedAt: new Date() },
          });
        }
      } else {
        // 🔴 fail-closed: เริ่มจากไม่มีสิทธิ์อะไรเลย แอดมินค่อยเปิดทีละข้อ
        const created = await tx.membership.create({
          data: {
            userId: user.id,
            tenantId: input.tenantId,
            role: "STAFF",
            unitAccess: [],
            permissions: {},
            acceptedAt: new Date(),
          },
        });
        membershipId = created.id;
        createdNew = true;
      }

      // 4) ปิดหนี้ G7 — ผูกทะเบียนพนักงานเข้ากับบัญชีที่ล็อกอินได้
      // HF-HR-0 ▸ รอบ 4 (R4.3): ผูกแบบมีเงื่อนไขในคำสั่งเดียว (ยังว่าง หรือเป็นบัญชีเดิม) — ให้สิทธิ์พร้อมกัน 2 บัญชีได้ผลทางเดียว
      //   ทางที่แพ้ได้ 0 แถว ⇒ โยน ⇒ ธุรกรรมทั้งก้อน (รวมสมาชิกภาพที่เพิ่งสร้าง) ถูกย้อน ◂
      // HR H0.7 ▸ R6: linkApprovedById = ผู้ยืนยันการผูก · DB เป็นผู้ตัดสินสุดท้ายของ 1 บัญชี ↔ พนักงาน 1 คน
      //   (partial unique HrEmployee_tenantId_linkedUserId_key — ชน = P2002 ⇒ ลองใหม่ 1 ครั้งข้างล่าง แล้วด่าน otherLink ตอบข้อความไทย) ◂
      const linked = await tx.hrEmployee.updateMany({
        where: { id: employee.id, tenantId: input.tenantId, OR: [{ linkedUserId: null }, { linkedUserId: user.id }] },
        data: { linkedUserId: user.id, linkApprovedById: input.actorUserId },
      });
      if (linked.count !== 1) {
        throw new StaffRuleError(`“${employee.name}” เพิ่งถูกผูกกับบัญชีผู้ใช้อื่น — กรุณารีเฟรชหน้าแล้วตรวจอีกครั้ง`);
      }
      await endLineLinksForAccountInTx(tx, { tenantId: input.tenantId, employeeIds: [employee.id], keepUserId: user.id }); // HR H4.5 ▸ การผูก LINE ที่ออกให้บัญชีอื่น ⇒ ENDED(ACCOUNT) ◂

      return { userId: user.id, membershipId, createdNew, employeeName: employee.name };
    });
    // HF-HR-0 ▸ รอบ 5 (R5.3): ชน unique (อีเมลบัญชี / สมาชิกภาพ) เพราะอีกรายการเพิ่งสร้างแถวเดียวกัน ⇒ ลองใหม่ 1 ครั้ง
    //   ให้ด่านปกติใต้ล็อกตอบเหตุผลที่ชัด (เช่น "1 บัญชีผูกได้กับพนักงาน 1 คน") แทน "ระบบขัดข้องชั่วคราว" ◂
    const out = await attempt().catch((e: unknown) => {
      if ((e as { code?: unknown } | null)?.code === "P2002") return attempt();
      throw e;
    });

    await writeStaffAudit({
      tenantId: input.tenantId,
      actorId: input.actorUserId,
      action: "membership.access.grant",
      targetId: out.membershipId,
      after: { email, employeeId: input.employeeId, role: "STAFF", createdNew: out.createdNew },
    });
    // HR H0.7 ▸ R6: ประวัติการผูกบัญชี — id เท่านั้น (ไม่มีชื่อ/อีเมล) ◂
    await writeAudit({
      tenantId: input.tenantId,
      actorId: input.actorUserId,
      action: "hr.employee.link",
      targetType: "HrEmployee",
      targetId: input.employeeId,
      after: { employeeId: input.employeeId, userId: out.userId, approvedById: input.actorUserId },
    });

    return { ok: true, userId: out.userId, membershipId: out.membershipId };
  } catch (e) {
    if (e instanceof StaffRuleError) return fail(e.reason);
    return fail("บันทึกไม่สำเร็จ ระบบขัดข้องชั่วคราว กรุณาลองอีกครั้ง");
  }
}

export type UpdateStaffAccessInput = {
  tenantId: string;
  actorUserId: string;
  membershipId: string;
  role?: Role;
  unitAccess?: string[];
  permissions?: PermissionMap;
};

/** แก้บทบาท / สาขาที่เข้าถึงได้ / สิทธิ์รายข้อ ของผู้ใช้งานคนหนึ่ง */
export async function updateStaffAccess(input: UpdateStaffAccessInput): Promise<StaffResult> {
  const actor = await loadActor(input.tenantId, input.actorUserId);
  if (!actor.ok) return actor;

  const target = await prisma.membership.findFirst({
    where: { id: input.membershipId, tenantId: input.tenantId },
  });
  if (!target) return fail("ไม่พบผู้ใช้งานคนนี้ในกิจการนี้ — กรุณารีเฟรชหน้าแล้วลองใหม่");

  // กติกา 3: ห้ามแก้สิทธิ์ตัวเอง (ยกเว้น OWNER) — กันคนตั้งสิทธิ์ยกระดับตัวเองตรง ๆ
  if (target.userId === input.actorUserId && actor.membership.role !== "OWNER") {
    return fail("คุณแก้สิทธิ์ของตัวเองไม่ได้ ให้เจ้าของกิจการเป็นผู้แก้ให้");
  }
  const tgt = targetRoleProblem(actor.membership.role, target.role, input.role); // R-Z15 ◂
  if (tgt) return tgt;

  // Json columns → ต้องเป็น Prisma.InputJsonValue (Record<string, unknown> ไม่ผ่าน type ของ Prisma 7)
  const data: { role?: Role; unitAccess?: Prisma.InputJsonValue; permissions?: Prisma.InputJsonValue } = {};

  if (input.role !== undefined && input.role !== target.role) {
    if (!canAssignRole(actor.membership.role, input.role)) {
      return fail(
        `คุณตั้งบทบาท “${ROLE_LABELS[input.role]}” ให้คนอื่นไม่ได้ เพราะสูงกว่าสิทธิ์ของคุณเอง — ให้เจ้าของกิจการเป็นผู้ตั้งแทน`,
      );
    }
    // กติกา 4: OWNER คนสุดท้าย
    if (target.role === "OWNER" && input.role !== "OWNER") {
      if ((await countOtherActiveOwners(input.tenantId, target.userId)) === 0) return fail(LAST_OWNER_REASON);
    }
    data.role = input.role;
  }

  if (input.unitAccess !== undefined) {
    const units = normalizeUnitAccess(input.unitAccess);
    if (!canGrantUnitAccess(actor.ctx, units)) {
      return fail("คุณให้สิทธิ์เข้าถึงสาขาที่ตัวเองยังเข้าไม่ถึงไม่ได้ — ให้เจ้าของกิจการเป็นผู้เพิ่มสาขาให้");
    }
    data.unitAccess = units;
  }

  if (input.permissions !== undefined) {
    const parsed = validatePermissionInput(input.permissions);
    if (!parsed.ok) return fail(parsed.reason);
    const current = (target.permissions ?? {}) as PermissionMap;
    const escalation = checkNoEscalation(actor.ctx, current, parsed.value);
    if (escalation) return escalation;
    data.permissions = mergePermissions(current, parsed.value) as Prisma.InputJsonValue;
  }

  // SVC R0.5 ▸ ขยายสาขาของคนที่ถือคีย์ owner-only (settings.integrations.manage) = ขยายขอบเขตการแก้คีย์ผู้ให้บริการภายนอก
  //   ⇒ ทำได้เฉพาะเจ้าของร้าน (มติผู้ตรวจ R0.5 ข้อ 2) · ลด/คงสาขา หรือคนที่ไม่ถือคีย์ = ตามกติกาเดิม ◂
  if (data.unitAccess !== undefined && actor.membership.role !== "OWNER") {
    const nextPerms = (data.permissions ?? target.permissions ?? {}) as PermissionMap;
    const holdsOwnerOnly = SETTINGS_OWNER_ONLY_KEYS.some((k) => nextPerms[k] === true);
    const before = Array.isArray(target.unitAccess) ? (target.unitAccess as string[]) : [];
    const after = data.unitAccess as string[];
    const widened = !before.includes("*") && after.some((u) => !before.includes(u));
    if (holdsOwnerOnly && widened) {
      return fail(`ผู้ใช้คนนี้ถือสิทธิ์ “${permissionLabel(SETTINGS_OWNER_ONLY_KEYS[0]!)}” — การเพิ่มสาขาให้คนนี้ทำได้เฉพาะเจ้าของร้าน`);
    }
  }

  if (Object.keys(data).length === 0) return { ok: true, membershipId: target.id };

  // Leka MCP phase 2 (A9) ▸ สิทธิ์ใหม่ใช้ผู้ช่วยไม่ได้แล้ว (ai.chat.send) ⇒ ตัดการเชื่อมผู้ช่วยภายนอก (OAuth) ของคนนี้ในร้านนี้ ·
  //   HRAPI-FINAL-FIX (F5) ▸ ธุรกรรมเดียวกับการเปลี่ยนสิทธิ์ (ล้ม = ไม่เปลี่ยน) ◂
  {
    const after = { role: (data.role ?? target.role) as string, unitAccess: Array.isArray(data.unitAccess ?? target.unitAccess) ? ((data.unitAccess ?? target.unitAccess) as string[]) : [], permissions: (data.permissions ?? target.permissions ?? {}) as Record<string, unknown> };
    const noAi = !evaluate(after as never, { module: "ai", action: "ai.chat.send" });
    await prisma.$transaction(async (tx) => {
      await tx.membership.updateMany({ where: { id: target.id, tenantId: input.tenantId }, data });
      if (noAi) await revokeGrantsInTx(tx, { tenantId: input.tenantId, userId: target.userId }, { actorId: input.actorUserId, reason: "ai_permission_removed" });
      if (data.role && data.role !== target.role) await clearImmediateInTx(tx, { tenantId: input.tenantId, userId: target.userId }, { actorId: input.actorUserId, reason: "role_changed" }); // native B2-R2 (F5) ◂
    });
  }

  await writeStaffAudit({
    tenantId: input.tenantId,
    actorId: input.actorUserId,
    action: data.role ? "membership.role.changed" : "membership.access.update",
    targetId: target.id,
    before: { role: target.role, unitAccess: target.unitAccess, permissions: target.permissions },
    after: data,
  });

  return { ok: true, membershipId: target.id };
}

export type RevokeStaffAccessInput = { tenantId: string; actorUserId: string; membershipId: string };

/**
 * ถอนสิทธิ์เข้าใช้งาน — **ไม่ลบแถว Membership**
 *
 * วิธีที่เลือก: ตั้ง `acceptedAt = null`
 *   · เป็นฟิลด์เดียวที่มีอยู่แล้วซึ่ง "ทุกทางเข้า" ของระบบเช็คอยู่จริง
 *     (core/context.ts getAuth · mobile/auth.ts · api/mobile/me · chat/meeting/kanban/pages staff list)
 *     ⇒ ถอนแล้วมีผลทันทีทุกทาง ไม่ต้องไล่แก้ callsite ใหม่ทั้งระบบ
 *   · แถวยังอยู่ ⇒ `ChatMessage.senderUserId` / AuditLog ยังหาชื่อคนได้ตามเดิม
 *   ⚖️ ข้อแลกเปลี่ยน: `acceptedAt` เดิมแปลว่า "ตอบรับคำเชิญแล้ว" ⇒ หลังจากนี้ค่า null
 *     มีความหมายทับกัน 2 อย่าง ("ยังไม่ตอบรับ" กับ "ถูกถอนสิทธิ์") แยกไม่ออกจากฟิลด์เดียว
 *     วันนี้ไม่กระทบเพราะระบบไม่มีพิธีเชิญแล้ว (มติ W2) — ถ้าวันหน้าจะทำคำเชิญจริง
 *     ต้องเพิ่มฟิลด์ใหม่ใน core.prisma (แช่แข็งอยู่ในรอบนี้ ⇒ ไม่ทำ)
 */
export async function revokeStaffAccess(input: RevokeStaffAccessInput): Promise<StaffResult> {
  const actor = await loadActor(input.tenantId, input.actorUserId);
  if (!actor.ok) return actor;

  const target = await prisma.membership.findFirst({
    where: { id: input.membershipId, tenantId: input.tenantId },
  });
  if (!target) return fail("ไม่พบผู้ใช้งานคนนี้ในกิจการนี้ — กรุณารีเฟรชหน้าแล้วลองใหม่");

  if (target.userId === input.actorUserId && actor.membership.role !== "OWNER") {
    return fail("คุณถอนสิทธิ์ของตัวเองไม่ได้ ให้เจ้าของกิจการเป็นผู้ทำให้");
  }
  const tgt = targetRoleProblem(actor.membership.role, target.role); // R-Z15 ◂
  if (tgt) return tgt;
  if (target.role === "OWNER" && (await countOtherActiveOwners(input.tenantId, target.userId)) === 0) {
    return fail(LAST_OWNER_REASON);
  }
  // HR H0.7 ▸ R6 (Q-C): ถอนสิทธิ์ = เลิกผูกบัญชีกับแถวพนักงานด้วย (ล้าง linkedUserId + linkApprovedById ในธุรกรรมเดียวกับการถอน) —
  //   บัญชีที่ถูกถอนต้องไม่เหลือสิทธิ์ "ตัวพนักงานเอง" (สลิปเงินเดือน) · เปิดสิทธิ์คืน (restore) ไม่ผูกคืนเอง — ต้องให้สิทธิ์ (ผูก) ใหม่
  //   ถอนไปแล้วแต่ยังผูกค้าง (แถวเก่า) ⇒ ล้างการผูกได้ · audit hr.employee.link {unlinked:true} ต่อแถวพนักงาน (id เท่านั้น) ◂
  const unlinked = await prisma.$transaction(async (tx) => {
    const rows = await tx.hrEmployee.findMany({
      where: { tenantId: input.tenantId, linkedUserId: target.userId },
      select: { id: true },
    });
    if (rows.length > 0) {
      await tx.hrEmployee.updateMany({
        where: { tenantId: input.tenantId, linkedUserId: target.userId },
        data: { linkedUserId: null, linkApprovedById: null },
      });
    }
    if (target.acceptedAt != null) {
      await tx.membership.updateMany({
        where: { id: target.id, tenantId: input.tenantId },
        data: { acceptedAt: null },
      });
    }
    // Leka MCP phase 2 (A9) ▸ ถอนสิทธิ์ = ตัดการเชื่อมผู้ช่วยภายนอก (OAuth) ของคนนี้ในร้านนี้ — เชิญกลับ/เปิดสิทธิ์คืนแล้วต้องอนุญาตใหม่ ·
    //   HRAPI-FINAL-FIX (F5) ▸ ในธุรกรรมเดียวกับการถอน (เดิมอยู่หลัง commit และกลืน error) ◂
    await revokeGrantsInTx(tx, { tenantId: input.tenantId, userId: target.userId }, { actorId: input.actorUserId, reason: "membership_removed" });
    await clearImmediateInTx(tx, { tenantId: input.tenantId, userId: target.userId }, { actorId: input.actorUserId, reason: "membership_removed" }); // native B2-R2 (F5) ◂
    await endLineLinksForAccountInTx(tx, { tenantId: input.tenantId, employeeIds: rows.map((r) => r.id), issuedForUserId: target.userId }); // HR H4.5 ▸ ถอนสิทธิ์ ⇒ การผูก LINE ENDED(ACCOUNT) ทันที ◂
    return rows.map((r) => r.id);
  });
  for (const employeeId of unlinked) {
    await writeAudit({
      tenantId: input.tenantId,
      actorId: input.actorUserId,
      action: "hr.employee.link",
      targetType: "HrEmployee",
      targetId: employeeId,
      after: { employeeId, userId: target.userId, approvedById: null, unlinked: true },
    });
  }
  // SEC S1.25 ▸ R-S1.25j/N5: เครื่องของคนที่ถูกถอน ไม่ผูกร้านนี้อีก (push เรื่องของร้านไม่ไปถึง) — ทุกทาง (เว็บ/แอป) ◂
  await prisma.pushDevice.updateMany({ where: { userId: target.userId, tenantId: input.tenantId }, data: { tenantId: null } });
  if (target.acceptedAt == null) return { ok: true, membershipId: target.id }; // ถอนไปแล้ว
  // ◂ HR H0.7

  await writeStaffAudit({
    tenantId: input.tenantId,
    actorId: input.actorUserId,
    action: "membership.access.revoke",
    targetId: target.id,
    before: { active: true, role: target.role },
    after: { active: false },
  });

  return { ok: true, membershipId: target.id };
}

/** เปิดสิทธิ์คืนให้คนที่เคยถูกถอน (บทบาท/สิทธิ์เดิมยังอยู่ครบ) */
export async function restoreStaffAccess(input: RevokeStaffAccessInput): Promise<StaffResult> {
  const actor = await loadActor(input.tenantId, input.actorUserId);
  if (!actor.ok) return actor;

  const target = await prisma.membership.findFirst({
    where: { id: input.membershipId, tenantId: input.tenantId },
  });
  if (!target) return fail("ไม่พบผู้ใช้งานคนนี้ในกิจการนี้ — กรุณารีเฟรชหน้าแล้วลองใหม่");
  if (target.acceptedAt != null) return { ok: true, membershipId: target.id };
  const tgt = targetRoleProblem(actor.membership.role, target.role); // R-Z15 ◂
  if (tgt) return tgt;

  // เปิดคืนให้ OWNER ได้เฉพาะคนที่ตั้ง OWNER ได้อยู่แล้ว (ไม่งั้นเป็นช่องยกระดับผ่านคนที่ถูกถอน)
  if (!canAssignRole(actor.membership.role, target.role)) {
    return fail(
      `คุณเปิดสิทธิ์คืนให้ “${ROLE_LABELS[target.role]}” ไม่ได้ เพราะสูงกว่าสิทธิ์ของคุณเอง — ให้เจ้าของกิจการเป็นผู้ทำแทน`,
    );
  }

  await prisma.membership.updateMany({
    where: { id: target.id, tenantId: input.tenantId },
    data: { acceptedAt: new Date() },
  });
  // CAL review M5 ▸ เตือนส่วนตัวที่ถูกพักระหว่างระงับ — ปลุกให้คิดใหม่ทันที (ไม่รอรอบตรวจ 1 ชม.) ◂
  try {
    const { wakeMemberCalendar } = await import("@/lib/modules/calendar/items");
    await wakeMemberCalendar({ userId: target.userId, tenantId: input.tenantId });
  } catch {
    /* ไม่บล็อกการคืนสิทธิ์ — job ตรวจใหม่เองภายใน 1 ชม. */
  }

  await writeStaffAudit({
    tenantId: input.tenantId,
    actorId: input.actorUserId,
    action: "membership.access.restore",
    targetId: target.id,
    after: { active: true, role: target.role },
  });

  return { ok: true, membershipId: target.id };
}
