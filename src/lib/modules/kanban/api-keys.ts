// api-keys.ts — คีย์ API ของระบบบอร์ดงานหนึ่งใบ: ออก · เพิกถอน · รายการ (แยกจาก `settings-actions.ts` ใน K2b ให้ op เรียกตัวเดียวกับปุ่มเว็บ)
//
// 🔴 ไฟล์นี้ **ไม่ตรวจสิทธิ์** — ผู้เรียกต้องผ่าน `assertCanManageKanbanKeys` ก่อนเสมอ (action ผ่าน `gate` · op ผ่าน `ops/settings.ts`)
//    และห้ามให้ผู้เรียกที่ยืนยันตัวด้วยคีย์ API มาถึงที่นี่ (คีย์ออก/เพิกถอนคีย์ไม่ได้ ไม่ว่ากรณีใด)
import { assertCan, type MembershipCtx } from "@/lib/core/rbac";
import { writeAudit } from "@/lib/core/audit";
import { createApiKey, revokeApiKey } from "@/lib/api-keys/service";
import { bundleLabelForScopes, DEFAULT_KEY_TTL_DAYS, expandBundles, isApiScope, KANBAN_SCOPE_KEYS } from "@/lib/api-keys/scopes";
import { safeReason } from "@/lib/core/errors";
import { prisma } from "./db";

// CRM C5.5-fix8 ▸ (รีวิว authz-sweep F4) ชุดสิทธิ์ที่หน้านี้ออกให้ได้ — นอกรายการนี้ = ปฏิเสธ (เดิมรับทุกชุด ⇒ ผู้ดูแลบอร์ดออกคีย์ผูกบอร์ดงาน
//   ที่ถือ `crm.admin` / `member-admin` / ชุดของบัญชีได้ โดยไม่ผ่านด่านออกคีย์ของ CRM (`crm.api.manage`) หรือสมาชิก (`member.api.manage`))
//   แบบเดียวกับ MEMBER_BUNDLE_IDS ของหน้าสมาชิก และ BUNDLES ของหน้า CRM ◂
export const KANBAN_BUNDLE_IDS = ["kanban-read", "kanban-edit", "kanban-admin"] as const;

/** ผู้ลงมือ = คนในร้านเสมอ (`userId` ลงเป็นผู้ออกคีย์และผู้กระทำใน AuditLog) */
export type KanbanKeyOwner = { tenantId: string; systemId: string; userId: string };

/** ด่าน 2 ชั้น: จัดการสมาชิกบอร์ดได้ (คีย์ทำงานได้ทุกบอร์ด D18) + สิทธิ์คีย์ของแพลตฟอร์ม · ไม่ผ่าน = `ForbiddenError` */
export function assertCanManageKanbanKeys(mc: MembershipCtx, platformAction: "api.key.create" | "api.key.revoke"): void {
  assertCan(mc, { module: "kanban", action: "kanban.board.member.manage" });
  assertCan(mc, { module: "api", action: platformAction });
}

export type IssuedKanbanKey = { id: string; rawKey: string; prefix: string; scopes: string[]; expiresAt: Date | null };

/**
 * ออกคีย์ API ของระบบบอร์ดงานนี้ — ผูก `systemId` เสมอ (คีย์ทำงานได้เฉพาะระบบที่ผูก)
 * คืนคีย์ดิบครั้งเดียว (DB เก็บแต่ hash) · `ttlDays` ไม่ระบุ = ค่าปริยาย · 0 = ไม่หมดอายุ
 */
export async function issueKanbanApiKey(
  who: KanbanKeyOwner,
  input: { name: string; bundle?: string; ttlDays?: number },
): Promise<({ ok: true } & IssuedKanbanKey) | { ok: false; reason: string }> {
  const { tenantId, systemId, userId } = who;
  const name = input.name;
  if (!name) return { ok: false, reason: "กรุณาตั้งชื่อคีย์ให้จำง่าย เช่น ระบบแจ้งงานของช่าง" };
  const bundle = input.bundle || "kanban-read";
  if (!(KANBAN_BUNDLE_IDS as readonly string[]).includes(bundle)) return { ok: false, reason: "ชุดสิทธิ์ที่เลือกไม่ใช่ชุดของบอร์ดงาน — สิทธิ์ของระบบอื่นออกที่หน้าตั้งค่า API ของระบบนั้น" }; // CRM C5.5-fix8 ◂
  let scopes: string[];
  try {
    scopes = expandBundles([bundle]);
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ชุดสิทธิ์ที่เลือกไม่ถูกต้อง") };
  }
  for (const sc of scopes) {
    if (!isApiScope(sc)) return { ok: false, reason: `สิทธิ์ "${sc}" ใช้เป็นขอบเขตของคีย์ไม่ได้` };
    // CRM C5.5-fix8 ▸ ชั้นที่สอง (ทะเบียนชุดเปลี่ยนในอนาคต): ทุกสิทธิ์ต้องเป็นของบอร์ดงาน ◂
    if (!KANBAN_SCOPE_KEYS.includes(sc)) return { ok: false, reason: `หน้านี้ออกคีย์ได้เฉพาะสิทธิ์ของบอร์ดงาน — สิทธิ์ "${sc}" ต้องออกที่หน้าตั้งค่า API ของระบบนั้น` };
  }
  const ttlDays = input.ttlDays ?? DEFAULT_KEY_TTL_DAYS;
  if (!Number.isFinite(ttlDays) || ttlDays < 0) return { ok: false, reason: "จำนวนวันหมดอายุไม่ถูกต้อง" };
  const expiresAt = ttlDays === 0 ? null : new Date(Date.now() + ttlDays * 86_400_000);
  try {
    const { id, rawKey, prefix } = await createApiKey({ tenantId }, name, { scopes, systemId, expiresAt, createdById: userId });
    await writeAudit({
      tenantId,
      actorId: userId,
      action: "kanban.board.member.manage",
      targetType: "ApiKey",
      after: { created: name, bundle, scopes, systemId, expiresAt },
    });
    return { ok: true, id, rawKey, prefix, scopes, expiresAt };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "สร้างคีย์ไม่สำเร็จ") };
  }
}

export const KEY_NOT_IN_SYSTEM_TH = "ไม่พบคีย์นี้ในระบบบอร์ดงานนี้ — รีเฟรชหน้าแล้วลองใหม่อีกครั้ง";

/** เพิกถอนคีย์ (มีผลทันที — คำขอถัดไปของคีย์นั้นได้ 401) */
export async function revokeKanbanApiKey(who: KanbanKeyOwner, keyId: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { tenantId, systemId, userId } = who;
  if (!keyId) return { ok: false, reason: "ไม่พบคีย์ที่จะเพิกถอน" };
  // HF-APIV1 ▸ (แบบเดียวกับ AUDIT L9 ของระบบสมาชิก) เพิกถอนได้เฉพาะคีย์ที่ผูก **ระบบบอร์ดงานนี้** —
  //   เดิมส่ง keyId ตรง ๆ ⇒ หน้านี้เพิกถอนคีย์กลางของร้าน/คีย์ของระบบอื่นในร้านเดียวกันได้ ◂
  const owned = await prisma.apiKey.findFirst({ where: { id: keyId, tenantId, systemId }, select: { id: true } });
  if (!owned) return { ok: false, reason: KEY_NOT_IN_SYSTEM_TH };
  try {
    await revokeApiKey({ tenantId }, keyId);
    await writeAudit({
      tenantId,
      actorId: userId,
      action: "kanban.board.member.manage",
      targetType: "ApiKey",
      targetId: keyId,
      after: { revoked: true, systemId },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "เพิกถอนคีย์ไม่สำเร็จ") };
  }
}

export type KanbanKeyRow = { id: string; name: string; prefix: string; bundleLabel: string; expiresAt: string | null; lastUsedAt: string | null; createdAt: string };

/** คีย์ที่ยังไม่ถูกเพิกถอนของระบบนี้ (ชุดเดียวกับตารางในหน้าตั้งค่า) — ไม่อ่าน `keyHash` ออกมาเลย */
export async function listKanbanApiKeys(tenantId: string, systemId: string): Promise<KanbanKeyRow[]> {
  const rows = await prisma.apiKey.findMany({
    where: { tenantId, systemId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, prefix: true, scopesJson: true, expiresAt: true, lastUsedAt: true, createdAt: true },
  });
  return rows.map((k) => ({
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    bundleLabel: bundleLabelForScopes(Array.isArray(k.scopesJson) ? k.scopesJson.filter((s): s is string => typeof s === "string") : []),
    expiresAt: k.expiresAt?.toISOString() ?? null,
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    createdAt: k.createdAt.toISOString(),
  }));
}
