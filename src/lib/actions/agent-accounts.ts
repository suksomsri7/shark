"use server";
// ─────────────────────────────────────────────────────────────
// actions/agent-accounts.ts — server action ของจอ "ทะเบียนเอเจนซี่" ฝั่งร้าน (RUN TRIPS A1.2b รอบ c · ภาพ 04c-shop-agents C28–C34)
// 🔴 ส่งออกเฉพาะ async function · requireUnit (ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า) — ไม่รับ tenantId/unitId/actor/now/opts จากฟอร์ม
// 🔴 สิทธิ์สองชั้น (แบบ link-actions): assertCan จากสมาชิกภาพของ session (ชั้นแรก) + บริการ accounts.ts (สิทธิ์ · สาขา · การมองเห็นแถว) — ไม่มีสิทธิ์ ⇒ { ok:false, code:"FORBIDDEN" } ไม่ throw
// 🔴 อินพุตเลือกเฉพาะคีย์ที่รู้จัก + จำกัดความยาว · ผลล้มส่งต่อแค่ code/reason/retryAfterSec
// 🔴 ลิงก์เชิญเต็ม (มีกุญแจใน fragment) คืนให้ผู้มีสิทธิ์เชิญเท่านั้น เพื่อคัดลอกส่งเอง (มติผู้คุม 10 ธ.ค. "ร้านคัดลอกลิงก์เชิญส่งเองได้") — จอแสดงแบบย่อ
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { env } from "@/lib/env";
import {
  approveAgentAccount,
  closeAgentAccount,
  getAgentAccount,
  inviteAgent,
  lookupAgentIdentityByCode,
  maskEmail,
  reinstateAgentAccount,
  reissueAgentInvite,
  rejectAgentAccount,
  removeAgentAccountMember,
  revokeAgentInvite,
  setAgentAccountTier,
  suspendAgentAccount,
  updateAgentAccountProfile,
  type AgentProfilePatch,
} from "@/lib/modules/agency";

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {});
const str = (o: Rec, k: string, max = 200): string | undefined => (typeof o[k] === "string" && (o[k] as string).length <= max ? (o[k] as string) : undefined);
export type AgentAccountActionResult =
  | { ok: true; status?: string; inviteUrl?: string | null; inviteExpiresAt?: string | null; maskedTo?: string | null; identity?: { publicCode: string; displayName: string } | null; warn?: string }
  | { ok: false; code: string; reason?: string; retryAfterSec?: number };
const fail = (r: { code: string; reason?: string; retryAfterSec?: number }): AgentAccountActionResult => ({ ok: false, code: r.code, ...(r.reason ? { reason: r.reason } : {}), ...(typeof r.retryAfterSec === "number" ? { retryAfterSec: r.retryAfterSec } : {}) });
const PAYEES = ["TH_JURISTIC", "TH_FOUNDATION", "TH_PERSON", "FOREIGN"] as const;
const TIERS = ["A", "B", "C"] as const;

/** ร้าน/ผู้ใช้/หน่วยจาก session + ด่านสิทธิ์ชั้นแรก (บริการตรวจซ้ำจากสมาชิกภาพสดเสมอ) */
async function ctxOf(unitSlug: unknown, needs: readonly string[]) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? "").slice(0, 120));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  let allowed = false;
  for (const action of needs) {
    try {
      assertCan(m, { module: "agency", action });
      allowed = true;
      break;
    } catch (err) {
      if (!(err instanceof ForbiddenError)) throw err;
    }
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, tenantSlug: auth.active.tenant.slug, allowed };
}
/** ลิงก์เชิญเต็ม (origin จาก APP_URL · ไม่ฝังโดเมน) */
const inviteUrlOf = (tenantSlug: string, token: string | null): string | null => {
  if (!token) return null;
  try {
    return `${new URL(env.APP_URL).origin}/agent/${encodeURIComponent(tenantSlug)}/invite#${token}`;
  } catch {
    return null;
  }
};
/** หน่วยที่ขายได้: "ALL" = ทุกหน่วย (ไม่ส่ง unitIds) · "UNIT" = หน่วยของหน้าเท่านั้น */
const unitsOf = (v: unknown, unitId: string): string[] | undefined => (v === "UNIT" ? [unitId] : undefined);

/** เชิญ — input: { mode: "EMAIL"|"CODE", email? | publicCode?, legalName, payeeType, code?, units: "ALL"|"UNIT", idempotencyKey } */
export async function inviteAgentAction(unitSlug: string, input: unknown): Promise<AgentAccountActionResult> {
  const { ctx, unitId, tenantSlug, allowed } = await ctxOf(unitSlug, ["agency.account.invite"]);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const i = rec(input);
  const payeeType = PAYEES.find((x) => x === i.payeeType);
  const mode = i.mode === "CODE" ? "CODE" : i.mode === "EMAIL" ? "EMAIL" : null;
  if (!payeeType || !mode) return { ok: false, code: "VALIDATION" };
  const code = (str(i, "code", 32) ?? "").trim();
  const unitIds = unitsOf(i.units, unitId);
  const common = { legalName: str(i, "legalName", 400) ?? "", payeeType, ...(code ? { code } : {}), ...(unitIds ? { unitIds } : {}), idempotencyKey: str(i, "idempotencyKey", 90) ?? "" };
  const email = (str(i, "email", 400) ?? "").trim();
  const r = await inviteAgent(ctx, mode === "EMAIL" ? { mode, email, ...common } : { mode, publicCode: str(i, "publicCode", 32) ?? "", ...common });
  if (!r.ok) return fail(r);
  return { ok: true, status: r.status, inviteUrl: inviteUrlOf(tenantSlug, r.inviteToken), inviteExpiresAt: r.inviteExpiresAt, maskedTo: mode === "EMAIL" ? maskEmail(email) : null };
}

/** ค้นเอเจนซี่ด้วยรหัส AG- (ก่อนเชิญด้วยรหัส) — input: { publicCode } · ไม่พบ ⇒ identity null */
export async function lookupAgentCodeAction(unitSlug: string, input: unknown): Promise<AgentAccountActionResult> {
  const { ctx, allowed } = await ctxOf(unitSlug, ["agency.account.invite"]);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const r = await lookupAgentIdentityByCode(ctx, { publicCode: (str(rec(input), "publicCode", 32) ?? "").trim() });
  if (!r.ok) return fail(r);
  // r1 (ผู้ตรวจรอบ c ข้อ 5): ตัวตนที่ไม่ ACTIVE (ปิดแล้ว) = เหมือนไม่พบ
  return { ok: true, identity: r.identity && r.identity.status === "ACTIVE" ? { publicCode: r.identity.publicCode, displayName: r.identity.displayName } : null };
}

const OPS = {
  approve: "agency.account.approve",
  reject: "agency.account.approve",
  block: "agency.account.suspend",
  suspend: "agency.account.suspend",
  reinstate: "agency.account.suspend",
  close: "agency.account.suspend",
  revoke: "agency.account.invite",
  reissue: "agency.account.invite",
} as const;
type Op = keyof typeof OPS;

/**
 * เปลี่ยนสถานะ — input: { op, agentAccountId, expectedUpdatedAt? (approve/reject ต้องมี), code?, units?, tierCode? }
 * บล็อกผู้สมัคร = suspend จาก PENDING (มติ R1 ข้อ 6) · อนุมัติ + ระดับ: ตั้งระดับหลังอนุมัติ (ล้ม ⇒ ok พร้อม warn TIER)
 */
export async function agentAccountTransitionAction(unitSlug: string, input: unknown): Promise<AgentAccountActionResult> {
  const i = rec(input);
  const op = (Object.keys(OPS) as Op[]).find((k) => k === i.op);
  if (!op) return { ok: false, code: "VALIDATION" };
  const { ctx, unitId, tenantSlug, allowed } = await ctxOf(unitSlug, [OPS[op]]);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const agentAccountId = str(i, "agentAccountId", 64) ?? "";
  const expectedUpdatedAt = str(i, "expectedUpdatedAt", 40) ?? "";
  if (op === "approve") {
    const code = (str(i, "code", 32) ?? "").trim().toUpperCase();
    // r1 (ผู้ตรวจรอบ c ข้อ 4): "ทุกหน่วย" ⇒ unitIds [] (ล้างการจำกัดหน่วยเดิม · บริการถือ [] = ไม่จำกัด: visible/links-vm/allotment ใช้ unitIds.length === 0)
    const unitIds = i.units === "UNIT" ? [unitId] : [];
    const r = await approveAgentAccount(ctx, { agentAccountId, expectedUpdatedAt, ...(code ? { code } : {}), unitIds });
    if (!r.ok) return fail(r);
    const tierCode = TIERS.find((x) => x === i.tierCode);
    if (tierCode) {
      const fresh = await getAgentAccount(ctx, { agentAccountId });
      const t = fresh.ok ? await setAgentAccountTier(ctx, { agentAccountId, tierCode, expectedUpdatedAt: fresh.account.updatedAt }) : fresh;
      if (!t.ok) return { ok: true, status: r.status, warn: "TIER" };
    }
    return { ok: true, status: r.status };
  }
  if (op === "reissue") {
    const r = await reissueAgentInvite(ctx, { agentAccountId });
    if (!r.ok) return fail(r);
    return { ok: true, status: r.status, inviteUrl: inviteUrlOf(tenantSlug, r.inviteToken), inviteExpiresAt: r.inviteExpiresAt };
  }
  if (op === "block") {
    // r1 (ผู้ตรวจรอบ c ข้อ 1): บล็อกได้เฉพาะใบสมัคร PENDING ฉบับที่ร้านเปิดดู — สถานะ/เวลาไม่ตรง ⇒ STALE (ไม่ระงับบัญชีที่เพิ่งถูกอนุมัติ)
    const cur = await getAgentAccount(ctx, { agentAccountId });
    if (!cur.ok) return fail(cur);
    if (cur.account.status !== "PENDING" || cur.account.updatedAt !== expectedUpdatedAt) return { ok: false, code: "STALE", reason: "STATE_CONFLICT" };
  }
  const r =
    op === "reject"
      ? await rejectAgentAccount(ctx, { agentAccountId, expectedUpdatedAt })
      : op === "suspend" || op === "block"
        ? await suspendAgentAccount(ctx, { agentAccountId })
        : op === "reinstate"
          ? await reinstateAgentAccount(ctx, { agentAccountId })
          : op === "close"
            ? await closeAgentAccount(ctx, { agentAccountId })
            : await revokeAgentInvite(ctx, { agentAccountId });
  if (!r.ok) return fail(r);
  return { ok: true, status: r.status };
}

/** ช่องว่าง ⇒ null (ล้างค่า) · ไม่ส่ง ⇒ ไม่แก้ */
const textOrNull = (o: Rec, k: string, max: number): string | null | undefined => {
  if (!(k in o)) return undefined;
  const v = str(o, k, max);
  if (v === undefined) return undefined;
  return v.trim() === "" ? null : v.trim();
};
/**
 * แก้ข้อมูล — input: { agentAccountId, expectedUpdatedAt, patch: { legalName?, code?, contact?: {name, phone, email, lineId}, licenceNo?, licenceExpiry?, payeeType?, taxId?, bankAccount? } }
 * ช่องเงิน/ภาษี (payeeType · taxId · bankAccount) ต้องมี agency.account.money (บริการตรวจซ้ำ — ไม่มี ⇒ FORBIDDEN ทั้ง patch)
 */
export async function updateAgentProfileAction(unitSlug: string, input: unknown): Promise<AgentAccountActionResult> {
  const i = rec(input);
  const p = rec(i.patch);
  const money = "payeeType" in p || "taxId" in p || "bankAccount" in p;
  const { ctx, allowed } = await ctxOf(unitSlug, money ? ["agency.account.money"] : ["agency.account.edit"]);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  // r1 (ผู้ตรวจรอบ c ข้อ 6): ช่องข้อความยาวเกินเพดานของบริการ ⇒ VALIDATION ชี้ช่อง (ไม่ตัด/ไม่ล้างค่าเดิม)
  const c0 = rec(p.contact);
  const LIMITS: [Rec, string, number, string][] = [
    [p, "legalName", 200, "legalName"], [p, "code", 16, "code"], [p, "licenceNo", 40, "licenceNo"], [p, "licenceExpiry", 10, "licenceExpiry"], [p, "taxId", 40, "taxId"], [p, "bankAccount", 40, "bank"],
    [c0, "name", 120, "name"], [c0, "phone", 40, "phone"], [c0, "email", 320, "email"], [c0, "lineId", 64, "lineId"],
  ];
  for (const [o, k, max, field] of LIMITS) {
    const v = o[k];
    if (v !== undefined && v !== null && (typeof v !== "string" || v.trim().length > max)) return { ok: false, code: "VALIDATION", reason: `FIELD:${field}` };
  }
  // นักล่า H6: ผู้ติดต่อบังคับตอนสมัคร ⇒ เว้นว่าง/ช่องว่างล้วน = VALIDATION (ไม่บันทึกเป็นช่องว่าง)
  if ("contact" in p && (typeof c0.name !== "string" || c0.name.trim() === "")) return { ok: false, code: "VALIDATION", reason: "FIELD:name" };
  if ("legalName" in p && (typeof p.legalName !== "string" || p.legalName.trim() === "")) return { ok: false, code: "VALIDATION", reason: "FIELD:legalName" };
  const patch: AgentProfilePatch = {};
  const legalName = str(p, "legalName", 400);
  if (legalName !== undefined && legalName.trim()) patch.legalName = legalName.trim();
  const code = str(p, "code", 32);
  if (code !== undefined && code.trim()) patch.code = code.trim().toUpperCase();
  const lic = textOrNull(p, "licenceNo", 80);
  if (lic !== undefined) patch.licenceNo = lic;
  const exp = textOrNull(p, "licenceExpiry", 10);
  if (exp !== undefined) patch.licenceExpiry = exp;
  if ("contact" in p) {
    const c = rec(p.contact);
    patch.contact = { name: textOrNull(c, "name", 400) ?? null, phone: textOrNull(c, "phone", 80) ?? null, email: textOrNull(c, "email", 400) ?? null, lineId: textOrNull(c, "lineId", 128) ?? null };
  }
  const payeeType = PAYEES.find((x) => x === p.payeeType);
  if (payeeType) patch.payeeType = payeeType;
  const taxId = textOrNull(p, "taxId", 40);
  if (taxId) patch.taxId = taxId;
  const bank = textOrNull(p, "bankAccount", 40);
  if (bank) patch.bankAccount = bank;
  if (Object.keys(patch).length === 0) return { ok: false, code: "VALIDATION", reason: "EMPTY" };
  const r = await updateAgentAccountProfile(ctx, { agentAccountId: str(i, "agentAccountId", 64) ?? "", expectedUpdatedAt: str(i, "expectedUpdatedAt", 40) ?? "", patch });
  if (!r.ok) return fail(r);
  return { ok: true };
}

/** ถอดสมาชิกที่เอเจนซี่ปิดการใช้งานแล้ว — input: { agentAccountId, memberId } */
export async function removeAgentMemberAction(unitSlug: string, input: unknown): Promise<AgentAccountActionResult> {
  const { ctx, allowed } = await ctxOf(unitSlug, ["agency.account.edit"]);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const i = rec(input);
  const r = await removeAgentAccountMember(ctx, { agentAccountId: str(i, "agentAccountId", 64) ?? "", memberId: str(i, "memberId", 64) ?? "" });
  if (!r.ok) return fail(r);
  return { ok: true };
}
