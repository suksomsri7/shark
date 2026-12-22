// ─────────────────────────────────────────────────────────────
// agency/api-keys.ts — คีย์ API ของเอเจนซี่ (ออก · รายการ · เพิกถอน) + ตัวตรวจคีย์ฝั่งร้าน + จุดอ่าน 5 จุด (ฉายผลใหม่) · RUN TRIPS A2.4 b
//   ใบ ledger/trips-briefs/A2.4-current.md §1 §2 §3 §5 · สัญญาที่ข้อสอบตรึง ledger/wo-notes/trips-A2.4b-oracle.md
//
// 🔴 ส่งออกทาง agency/agent-side.ts เท่านั้น · ผู้เรียก = platform/agent-auth.ts (PortalScope สร้างที่นั่นที่เดียว · ไม่รับ tenantId/agentAccountId จากคำขอ)
// 🔴 คีย์ดิบ `shark_ag_` + 32 ไบต์ base64url คืนครั้งเดียวตอนออก · ฐานเก็บ sha256(คีย์ดิบทั้งสตริง) hex + last4 เท่านั้น ·
//    คีย์ดิบ/ส่วนลับ/แฮช ไม่ขึ้น audit · outbox · ops · ผลล้ม
// 🔴 ตัวตรวจคีย์ (apiKeyGateOf) หาแฮช "ในร้านของ slug เท่านั้น" (tenantDb) · เทียบแฮชแบบเวลาคงที่ · ตรวจซ้ำทุกคำขอ: ไม่เพิกถอน · ไม่หมดอายุ (นาฬิกาจริง) ·
//    บัญชี ACTIVE · สวิตช์ agency.api.enabled เปิด · ผู้สร้างยังเป็นสมาชิก active บทบาท OWNER/ADMIN ของบัญชีนี้
//    (สถานะ AgentUser/ตัวตน = ตาราง global ⇒ ตรวจต่อที่ platform/agent-auth.ts · F17.1)
// 🔴 จุดอ่าน: สินค้าต้องอยู่ในแค็ตตาล็อกของบัญชี (กติกาเดียวกับ portalCatalogOf) "ก่อน" เรียกบริการพอร์ทัล ·
//    ผล = รายการช่องอนุญาตที่เขียนทีละช่อง (ห้าม spread ผลพอร์ทัล) · Liveaboard ซ่อนทั้งสินค้าและการจอง (L1.5/OQ278 · ผู้คุม: จนถึง L1.12)
// 🔴 ไม่ throw (guarded) · ตาราง tenant ผ่าน tenantDb เท่านั้น
// ─────────────────────────────────────────────────────────────
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { agencyFail, cleanAgencyText, type AgencyFail } from "./accounts-core";
import { PORTAL_READ_LIMITS, PORTAL_WRITE_LIMITS, accountOf, availRangeOk, myBookingOf, portalBookingsPageOf, productMetaOf, quoteOf, requestFirstOf, startTimeOf } from "./agent-portal";
import { agentAvailabilityInScope } from "./agent-sell";
import { agentDevAccountOf, agentDevCreatorsOf, agentDevSwitchesOf, type AgentDevAccount } from "./entry"; // TRIPS A2.4c ◂
import { agentMediaListOf } from "./media";
import { PORTAL_FORM_KEY_RE, portalBookingRowOf, threeNumbersOf, type Numbers, type PortalScope } from "./portal-core";
import { SellAbort, agencyTx, guarded, halt, nowOf, parseIn, trips, type SlotFacts } from "./requests";
import { openAgentApiCursor, safeEqualStr, sealAgentApiCursor } from "./tokens";

// ═══════════════ ค่าคงที่ ═══════════════
/** รูปคีย์ดิบ (ประตูตรวจรูปก่อนแตะฐาน) */
export const AGENT_API_KEY_RE = /^shark_ag_[A-Za-z0-9_-]{43}$/;
const KEY_PREFIX = "shark_ag_";
/** เพดานคีย์ active (ไม่เพิกถอน ∧ ยังไม่หมดอายุ) ต่อบัญชี · ผู้สร้างหลุดบทบาทยังนับ */
export const AGENT_API_KEY_MAX = 5;
export const AGENT_API_SETTING = "agency.api.enabled" as const;
/** เพดานต่อคีย์ (ถัง agency:api:<keyId>) */
export const AGENT_API_RATE = { limit: 60, windowMs: 60_000 } as const;
/** เพดานต่อบัญชีของ API (ถัง agency:api:read:<t>:<acc>) — แยกจากถังอ่านพอร์ทัล */
export const AGENT_API_ACCOUNT_RATE = { limit: 3_000, windowMs: 3_600_000 } as const;
/** เพดานต่อ IP ก่อนยืนยันตัวตน (ถัง agency:api:ip:<hash>) */
export const AGENT_API_IP_RATE = { limit: 120, windowMs: 60_000 } as const;
/** lastUsedAt เขียนไม่เกิน 1 ครั้ง/5 นาที */
const TOUCH_EVERY_MS = 5 * 60_000;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MANAGERS: ReadonlySet<string> = new Set(["OWNER", "ADMIN"]);
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** sha256 hex ของคีย์ดิบทั้งสตริง */
export const agentApiKeyHash = (raw: string): string => createHash("sha256").update(raw, "utf8").digest("hex");

// ═══════════════ ตัวช่วย ═══════════════
// TRIPS A2.4c ▸ ตัวอ่านบัญชี/สวิตช์ย้ายไป entry.ts (ใช้ร่วมกับ webhook และ portalDesk · ตรรกะเดิม) ◂
/** สวิตช์ agency.api.enabled ของบัญชี (ไม่มีหน่วยอ้างอิง/ค่าเสีย ⇒ ปิด) */
const apiEnabledOf = async (tenantId: string, agentAccountId: string, acc: AgentDevAccount, now: Date): Promise<boolean> =>
  (await agentDevSwitchesOf(tenantId, agentAccountId, acc, [AGENT_API_SETTING], now))[AGENT_API_SETTING];
/** ถังของพอร์ทัล (ชื่อ/เพดานเดียวกับ agent-portal readGate/writeGate): สมาชิกก่อน แล้วบัญชี */
async function portalBucket(kind: "read" | "write", s: PortalScope, now: Date): Promise<void> {
  const lim = kind === "read" ? PORTAL_READ_LIMITS : PORTAL_WRITE_LIMITS;
  for (const [key, limit] of [
    [`agency:portal:${kind}:${s.tenantId}:${s.agentAccountId}:${s.memberId}`, lim.perMemberPerHour],
    [`agency:portal:${kind}:${s.tenantId}:${s.agentAccountId}`, lim.perAccountPerHour],
  ] as const) {
    const v = await checkRateLimitDb(key, { limit, windowMs: HOUR_MS }, now.getTime());
    if (!v.ok) throw new SellAbort(agencyFail("RATE_LIMITED", { retryAfterSec: Math.max(1, Math.ceil(v.retryAfterSec ?? 60)) }));
  }
}
const managerOrStop = (s: PortalScope): void => {
  if (!MANAGERS.has(s.role)) halt("FORBIDDEN"); // ก่อนแตะ id/ถัง/ฐาน ⇒ id จริง/มั่ว ผลเท่ากัน
};
/** id ของแถวผูกกับ (ร้าน · บัญชี · formKey) ⇒ ส่งซ้ำด้วย formKey เดิม = แถวเดิม (ไม่ต้องมีคอลัมน์ใหม่) */
const keyIdOf = (s: PortalScope, formKey: string): string =>
  `agk_${createHash("sha256").update(`agent-api-key|${s.tenantId}|${s.agentAccountId}|${formKey}`, "utf8").digest("base64url").slice(0, 24)}`;
const isoOf = (d: Date | null): string | null => (d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : null);

// ═══════════════ บริการคีย์ (พอร์ทัล · session) ═══════════════
export type AgentApiKeyRow = { id: string; name: string; last4: string; createdAt: string; expiresAt: string | null; lastUsedAt: string | null; revoked: boolean; usable: boolean; whyNot: "REVOKED" | "EXPIRED" | "CREATOR" | null };
export type AgentApiKeyList = { ok: true; enabled: boolean; max: number; keys: AgentApiKeyRow[] };
/**
 * รายการคีย์ของบัญชี (รวมที่เพิกถอน/หมดอายุ · ไม่มีแฮช) · OWNER/ADMIN · สวิตช์ปิด ⇒ enabled:false (ยังเห็นรายการเพื่อเพิกถอน)
 * TRIPS A2.4c ▸ คีย์ที่ยังไม่เพิกถอนมาก่อนเสมอ (ไม่หลุด take 200) · usable/whyNot = คีย์นี้ผ่านประตูไหม (ไม่นับสวิตช์ = enabled ของรายการ):
 *   CREATOR = ผู้สร้างไม่ใช่สมาชิก active OWNER/ADMIN ของบัญชีแล้ว (รวมผู้ใช้/ตัวตนถูกปิด) ◂
 */
export async function portalApiKeysOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalApiKeys", s.tenantId, async (): Promise<AgentApiKeyList | AgencyFail> => {
    managerOrStop(s);
    const now = nowOf(opts);
    parseIn(z.strictObject({}), input ?? {});
    await portalBucket("read", s, now);
    const acc = await agentDevAccountOf(s.tenantId, s.agentAccountId);
    if (!acc) return halt("NOT_FOUND");
    const enabled = await apiEnabledOf(s.tenantId, s.agentAccountId, acc, new Date());
    const rows = await tenantDb({ tenantId: s.tenantId }).agentApiKey.findMany({
      where: { tenantId: s.tenantId, agentAccountId: s.agentAccountId },
      select: { id: true, name: true, last4: true, createdAt: true, expiresAt: true, lastUsedAt: true, revokedAt: true, createdByAgentUserId: true },
      orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }, { id: "asc" }],
      take: 200,
    });
    const real = Date.now(); // อายุคีย์ตัดสินด้วยนาฬิกาจริง (เหมือนประตู)
    const open = rows.filter((r) => r.revokedAt === null);
    const creators = await agentDevCreatorsOf(s.tenantId, s.agentAccountId, open.flatMap((r) => (r.createdByAgentUserId ? [r.createdByAgentUserId] : [])));
    const keys = rows.map((r): AgentApiKeyRow => {
      const whyNot = r.revokedAt !== null ? "REVOKED" : !r.expiresAt || r.expiresAt.getTime() <= real ? "EXPIRED" : !r.createdByAgentUserId || !creators.has(r.createdByAgentUserId) ? "CREATOR" : null;
      return {
        id: r.id, name: r.name, last4: r.last4, createdAt: r.createdAt.toISOString(), expiresAt: isoOf(r.expiresAt), lastUsedAt: isoOf(r.lastUsedAt), revoked: r.revokedAt !== null, usable: whyNot === null, whyNot,
      };
    });
    return { ok: true as const, enabled, max: AGENT_API_KEY_MAX, keys };
  });
}

const CREATE_IN = z.strictObject({
  name: z.string(),
  ttlDays: z.union([z.literal(90), z.literal(365)]).optional(),
  formKey: z.string().regex(PORTAL_FORM_KEY_RE),
});
export type AgentApiKeyCreated = { ok: true; id: string; rawKey: string; name: string; last4: string; expiresAt: string; createdAt: string };
export type AgentApiKeyReplay = { ok: true; id: string; name: string; last4: string; expiresAt: string | null; createdAt: string; replayed: true };
/**
 * ออกคีย์ (OWNER/ADMIN · สวิตช์เปิด · ถังเขียนพอร์ทัล) — อายุ 90/365 วัน (ไม่ส่ง = 365) · ชื่อ ≤ 80 · ≤ 5 active ต่อบัญชี (ล็อกแถวบัญชี) ·
 * formKey ซ้ำ ⇒ แถวเดิม ไม่มีคีย์ดิบ · audit agency.apikey.created (id · last4 · ไม่มีคีย์ดิบ/แฮช)
 */
export async function portalCreateApiKeyOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalCreateApiKey", s.tenantId, async (): Promise<AgentApiKeyCreated | AgentApiKeyReplay | AgencyFail> => {
    managerOrStop(s);
    const now = nowOf(opts);
    const i = parseIn(CREATE_IN, input);
    const name = cleanName(i.name);
    if (!name) return halt("VALIDATION", "NAME");
    const ttlDays = i.ttlDays ?? 365;
    await portalBucket("write", s, now);
    const acc = await agentDevAccountOf(s.tenantId, s.agentAccountId);
    if (!acc) return halt("NOT_FOUND");
    if (!(await apiEnabledOf(s.tenantId, s.agentAccountId, acc, new Date()))) return halt("FORBIDDEN", "API_DISABLED");
    const id = keyIdOf(s, i.formKey);
    const replay = async (): Promise<AgentApiKeyReplay | null> => {
      const r = await tenantDb({ tenantId: s.tenantId }).agentApiKey.findFirst({
        where: { id, tenantId: s.tenantId, agentAccountId: s.agentAccountId }, select: { id: true, name: true, last4: true, expiresAt: true, createdAt: true },
      });
      return r ? { ok: true as const, id: r.id, name: r.name, last4: r.last4, expiresAt: isoOf(r.expiresAt), createdAt: r.createdAt.toISOString(), replayed: true as const } : null;
    };
    const prior = await replay();
    if (prior) return prior;
    const rawKey = `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
    const last4 = rawKey.slice(-4);
    const real = new Date(); // เวลาบนแถว = นาฬิกาจริง (อายุคีย์ตัดสินด้วยนาฬิกาจริงที่ประตู)
    const expiresAt = new Date(real.getTime() + ttlDays * DAY_MS);
    try {
      await agencyTx(s.tenantId, async (tx) => {
        const lock = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "AgentAccount" WHERE "id" = ${s.agentAccountId} AND "tenantId" = ${s.tenantId} AND "status" = 'ACTIVE' FOR UPDATE`;
        if (!lock[0]) return halt("NOT_FOUND");
        const active = await tx.agentApiKey.count({ where: { tenantId: s.tenantId, agentAccountId: s.agentAccountId, revokedAt: null, expiresAt: { gt: real } } });
        if (active >= AGENT_API_KEY_MAX) return halt("BAD_STATE", "KEY_LIMIT");
        await tx.agentApiKey.create({
          data: { id, tenantId: s.tenantId, agentAccountId: s.agentAccountId, name, keyHash: agentApiKeyHash(rawKey), last4, scopes: ["read"], createdByAgentUserId: s.agentUserId, expiresAt, createdAt: real },
          select: { id: true },
        });
        await tx.auditLog.create({
          data: {
            tenantId: s.tenantId, actorType: "SYSTEM", actorId: s.memberId, action: "agency.apikey.created", targetType: "AgentApiKey", targetId: id,
            after: { memberId: s.memberId, agentAccountId: s.agentAccountId, name, last4, ttlDays, expiresAt: expiresAt.toISOString(), actorKind: "AGENT" },
          },
        });
      });
    } catch (e) {
      // แข่งกันด้วย formKey เดิม (id ชน) ⇒ ผลเดิมไม่มีคีย์ดิบ
      if (isRec(e) && e.code === "P2002") {
        const again = await replay();
        if (again) return again;
      }
      throw e;
    }
    return { ok: true as const, id, rawKey, name, last4, expiresAt: expiresAt.toISOString(), createdAt: real.toISOString() };
  });
}
/** ชื่อคีย์: ด่านเดียวกับข้อความเอเจนซี่ (trim · NFC · ไม่ว่าง · ≤ 80 ตัว · ไม่มีอักขระควบคุม/ล่องหน) */
const cleanName = (raw: string): string | null => cleanAgencyText(raw, 80);

const REVOKE_IN = z.strictObject({ id: z.string() });
/** เพิกถอน (OWNER/ADMIN · ทำได้แม้สวิตช์ปิด · ซ้ำ = ok) — id ที่ไม่ใช่ของบัญชีนี้ในร้านนี้ ⇒ NOT_FOUND รูปเดียว · audit agency.apikey.revoked */
export async function portalRevokeApiKeyOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalRevokeApiKey", s.tenantId, async (): Promise<{ ok: true } | AgencyFail> => {
    managerOrStop(s);
    const now = nowOf(opts);
    const i = parseIn(REVOKE_IN, input);
    if (!ID_RE.test(i.id)) return halt("NOT_FOUND");
    await portalBucket("write", s, now);
    await agencyTx(s.tenantId, async (tx) => {
      const rows = await tx.$queryRaw<{ id: string; revokedAt: Date | null; last4: string }[]>`
        SELECT "id", "revokedAt", "last4" FROM "AgentApiKey" WHERE "id" = ${i.id} AND "tenantId" = ${s.tenantId} AND "agentAccountId" = ${s.agentAccountId} FOR UPDATE`;
      const k = rows[0];
      if (!k) return halt("NOT_FOUND");
      if (k.revokedAt !== null) return;
      const at = new Date();
      await tx.agentApiKey.updateMany({ where: { id: k.id, tenantId: s.tenantId, revokedAt: null }, data: { revokedAt: at } });
      await tx.auditLog.create({
        data: { tenantId: s.tenantId, actorType: "SYSTEM", actorId: s.memberId, action: "agency.apikey.revoked", targetType: "AgentApiKey", targetId: k.id, after: { memberId: s.memberId, agentAccountId: s.agentAccountId, last4: k.last4, actorKind: "AGENT" } },
      });
    });
    return { ok: true as const };
  });
}

// ═══════════════ ตัวตรวจคีย์ (ประตู API · ผู้เรียก = platform/agent-auth.ts) ═══════════════
/** ผลผ่านของคีย์ในร้านนี้ — ผู้เรียกยังต้องตรวจ AgentUser/ตัวตนของผู้สร้าง (ตาราง global) ก่อนสร้าง PortalScope */
export type AgentApiKeyPass = { keyId: string; agentAccountId: string; identityId: string; creatorUserId: string; memberId: string; role: "OWNER" | "ADMIN"; lastUsedAt: Date | null };
/**
 * ข้อ 3–6 ของประตู (ไม่ throw · ไม่ผ่านทุกแบบ ⇒ null เดียวกัน): แฮชในร้านนี้ (เทียบเวลาคงที่) → ไม่เพิกถอน ∧ ยังไม่หมดอายุ (นาฬิกาจริง) →
 * บัญชี ACTIVE → สวิตช์เปิด → ผู้สร้างเป็นสมาชิก active บทบาท OWNER/ADMIN ของบัญชีนี้
 */
export async function apiKeyGateOf(tenantId: string, rawKey: string): Promise<AgentApiKeyPass | null> {
  if (!AGENT_API_KEY_RE.test(rawKey)) return null;
  const now = new Date();
  const hash = agentApiKeyHash(rawKey);
  const db = tenantDb({ tenantId });
  const k = await db.agentApiKey.findFirst({
    where: { tenantId, keyHash: hash },
    select: { id: true, keyHash: true, agentAccountId: true, createdByAgentUserId: true, expiresAt: true, revokedAt: true, lastUsedAt: true },
  });
  if (!k || !safeEqualStr(k.keyHash, hash)) return null;
  if (k.revokedAt !== null || !k.expiresAt || k.expiresAt.getTime() <= now.getTime() || !k.createdByAgentUserId) return null;
  const acc = await agentDevAccountOf(tenantId, k.agentAccountId);
  if (!acc || acc.status !== "ACTIVE" || !acc.identityId) return null;
  if (!(await apiEnabledOf(tenantId, k.agentAccountId, acc, now))) return null;
  const m = await db.agentAccountMember.findFirst({
    where: { tenantId, agentAccountId: k.agentAccountId, agentUserId: k.createdByAgentUserId, active: true, role: { in: ["OWNER", "ADMIN"] } },
    select: { id: true, role: true },
  });
  if (!m || (m.role !== "OWNER" && m.role !== "ADMIN")) return null;
  return { keyId: k.id, agentAccountId: k.agentAccountId, identityId: acc.identityId, creatorUserId: k.createdByAgentUserId, memberId: m.id, role: m.role, lastUsedAt: k.lastUsedAt };
}
/** ถังของ API (ก่อนบริการ · แยกจากถังพอร์ทัล — มติ r1 ข้อ 1): ต่อคีย์ 60/60 วิ แล้วต่อบัญชี agency:api:read:<t>:<acc> 3,000/ชม. */
export async function apiKeyRateOf(keyId: string, tenantId: string, agentAccountId: string): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  for (const [key, o] of [[`agency:api:${keyId}`, AGENT_API_RATE], [`agency:api:read:${tenantId}:${agentAccountId}`, AGENT_API_ACCOUNT_RATE]] as const) {
    const v = await checkRateLimitDb(key, o, Date.now());
    if (!v.ok) return { ok: false, retryAfterSec: Math.min(3600, Math.max(1, Math.ceil(v.retryAfterSec ?? 60))) };
  }
  return { ok: true };
}
/** ถังต่อ IP ของคำขอที่ยังไม่ยืนยันตัวตน (120/นาที · ก่อนหาร้าน) — คีย์ถัง = agentAuthHash ของ IP รูปมาตรฐาน (ไม่มี IP ดิบในฐาน) */
export async function apiIpRateOf(ipBucketKey: string): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const v = await checkRateLimitDb(`agency:api:ip:${ipBucketKey}`, AGENT_API_IP_RATE, Date.now());
  return v.ok ? { ok: true } : { ok: false, retryAfterSec: Math.min(60, Math.max(1, Math.ceil(v.retryAfterSec ?? 60))) };
}
/** lastUsedAt ≤ 1 ครั้ง/5 นาที (null หรือเก่ากว่า 5 นาทีเท่านั้น · เงื่อนไขซ้ำใน WHERE กันแข่ง) */
export async function apiKeyTouchOf(tenantId: string, pass: AgentApiKeyPass): Promise<void> {
  const now = new Date();
  if (pass.lastUsedAt && now.getTime() - pass.lastUsedAt.getTime() < TOUCH_EVERY_MS) return;
  const cut = new Date(now.getTime() - TOUCH_EVERY_MS);
  await tenantDb({ tenantId }).agentApiKey.updateMany({
    where: { id: pass.keyId, tenantId, OR: [{ lastUsedAt: null }, { lastUsedAt: { lt: cut } }] },
    data: { lastUsedAt: now },
  });
}

// ═══════════════ จุดอ่าน 5 จุด (ฉายผลใหม่ · รายการช่องอนุญาต · ไม่นับถังอ่านพอร์ทัล) ═══════════════
// 🔴 มติผู้คุม (รอบแก้ r1 ข้อ 1): คำขอ API ไม่นับเข้าถังอ่านพอร์ทัลของสมาชิก/บัญชี — ใช้ถังของ API เอง (ต่อคีย์ + ต่อบัญชี ที่ประตู) ·
//    ตัวอ่านประกอบจากชั้นในของพอร์ทัล (accountOf requestFirstOf productMetaOf quoteOf startTimeOf myBookingOf — export อย่างเดียว ไม่แก้ตรรกะ)
//    /bookings = portalBookingsPageOf (ตัวชั้นในที่แยกจาก portalBookingsOf แบบย้ายโค้ดอย่างเดียว · คำตัดสินผู้คุม ทาง ก)
// 🔴 cursor ทึบ: AES-256-GCM ผูก (ร้าน · บัญชี · จุดอ่าน) — ถอดไม่ได้/แก้ไบต์/ของบัญชีอื่น ⇒ VALIDATION
export type AgentApiText = { th: string; en: string };
export type AgentApiProduct = { id: string; type: string; title: AgentApiText; requestFirst: boolean };
export type AgentApiSlot = {
  departureId: string; date: string; time: string | null; status: string; seatsLeft: number; requestFirst: boolean;
  price: { collectFromCustomerSatang: number | null; remitToShopSatang: number | null; agentEarnsSatang: number | null } | null;
};
export type AgentApiBooking = { code: string | null; agentRef: string | null; productTitle: AgentApiText; travelDate: string; time: string | null; pax: number; status: string; holdExpiresAt: string | null };
export type AgentApiBookingDetail = AgentApiBooking & { lines: { paxType: string; qty: number }[]; remitSatang: number; commissionSatang: number | null; payMethod: string };
export type AgentApiMedia = { id: string; title: AgentApiText; caption: AgentApiText; kind: string; url: string; bytes: number; product: { id: string; title: AgentApiText } | null };
export type AgentApiOk<T> = { ok: true; data: T; nextCursor?: string | null };
const textOf = (v: unknown): AgentApiText => ({ th: isRec(v) && typeof v.th === "string" ? v.th : "", en: isRec(v) && typeof v.en === "string" ? v.en : "" });
const CATALOG_PAGE = 20;
const PRICED_SLOTS_MAX = 20;
const BOOKINGS_REFILL_MAX = 5;

const cursorAad = (s: PortalScope, op: "products" | "bookings"): string => `agency-api-cursor|v1|${s.tenantId}|${s.agentAccountId}|${op}`;
const sealCursor = (s: PortalScope, op: "products" | "bookings", inner: string): string => sealAgentApiCursor(cursorAad(s, op), inner);
/** cursor ของคำขอ → ค่าภายใน (ไม่มี ⇒ null · เสีย ⇒ VALIDATION) */
function openCursor(s: PortalScope, op: "products" | "bookings", raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const v = openAgentApiCursor(cursorAad(s, op), raw);
  return v ?? halt("VALIDATION", "CURSOR");
}

/** เงื่อนไขแค็ตตาล็อก (ชุดเดียวกับ portalCatalogOf): ACTIVE · ไม่ใช่ Liveaboard · THB · หน่วย TRIPS ACTIVE · หน่วยที่บัญชีรับ */
async function catalogRowsOf(s: PortalScope, unitIds: string[], o: { productId?: string; after?: string | null; limit: number }) {
  const one = o.productId ?? null;
  const after = o.after ?? null;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ id: string; unitId: string; title: unknown; productType: string }[]>`
    SELECT p."id", p."unitId", p."title", p."productType"::text AS "productType" FROM "TripProduct" p
      JOIN "BusinessUnit" u ON u."id" = p."unitId" AND u."tenantId" = p."tenantId" AND u."type" = 'TRIPS' AND u."status" = 'ACTIVE'
    WHERE p."tenantId" = ${s.tenantId} AND p."status" = 'ACTIVE' AND p."productType" <> 'LIVEABOARD' AND p."currency" = 'THB'
      AND (cardinality(${unitIds}::text[]) = 0 OR p."unitId" = ANY(${unitIds}::text[]))
      AND (${one === null}::boolean OR p."id" = ${one ?? ""})
      AND (${after === null}::boolean OR p."id" > ${after ?? ""})
    ORDER BY p."id" LIMIT ${o.limit}`;
  const t = await trips();
  return { rows: rows.filter((r) => t.agentAccountAdmits({ status: "ACTIVE", unitIds }, r.unitId)), raw: rows.length };
}
/** สินค้าอยู่ในแค็ตตาล็อกของบัญชี */
async function inCatalog(s: PortalScope, productId: string): Promise<boolean> {
  if (!ID_RE.test(productId)) return false;
  const acc = await accountOf(s);
  return (await catalogRowsOf(s, acc.unitIds, { productId, limit: 1 })).rows.length === 1;
}

const PRODUCTS_IN = z.strictObject({ cursor: z.string().optional() });
/** GET /products — แค็ตตาล็อก (ลำดับ/หน้า/ป้ายเดียวกับ portalCatalogOf) ฉาย { id type title requestFirst } */
export async function apiProductsOf(s: PortalScope, input: unknown) {
  return guarded("apiProducts", s.tenantId, async (): Promise<AgentApiOk<AgentApiProduct[]> | AgencyFail> => {
    const i = parseIn(PRODUCTS_IN, input ?? {});
    const after = openCursor(s, "products", i.cursor);
    if (after !== null && !ID_RE.test(after)) return halt("VALIDATION", "CURSOR");
    const acc = await accountOf(s);
    const r = await catalogRowsOf(s, acc.unitIds, { after, limit: CATALOG_PAGE + 1 });
    const page = r.rows.slice(0, CATALOG_PAGE);
    const last = page[page.length - 1];
    const nextCursor = r.raw > CATALOG_PAGE && last ? sealCursor(s, "products", last.id) : null;
    const rf = await requestFirstOf(s, acc, page, new Date());
    const label = (v: unknown, k: "th" | "en"): string => (isRec(v) && typeof v[k] === "string" ? (v[k] as string) : isRec(v) && typeof v.th === "string" ? (v.th as string) : "");
    const data = page.map((x): AgentApiProduct => ({ id: x.id, type: x.productType, title: { th: label(x.title, "th"), en: label(x.title, "en") }, requestFirst: rf.get(x.id) === true }));
    return { ok: true as const, data, nextCursor };
  });
}

const AVAIL_API_IN = z.strictObject({ productId: z.string(), from: z.string(), to: z.string(), date: z.string().optional() });
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
/** GET /products/{id}/availability — ตรวจแค็ตตาล็อกก่อน (นอก = NOT_FOUND) · ≤ 14 วัน · date ค่าเริ่ม from · ราคา 1 ผู้ใหญ่เฉพาะรอบของ date (กติกาเดียวกับ portalAvailabilityOf) */
export async function apiAvailabilityOf(s: PortalScope, input: unknown) {
  return guarded("apiAvailability", s.tenantId, async (): Promise<AgentApiOk<{ tz: string; slots: AgentApiSlot[] }> | AgencyFail> => {
    const i = parseIn(AVAIL_API_IN, input);
    if (!(await inCatalog(s, i.productId))) return halt("NOT_FOUND");
    const q = { from: i.from, to: i.to, date: i.date ?? i.from };
    if (!YMD_RE.test(q.from) || !YMD_RE.test(q.to) || !YMD_RE.test(q.date) || !availRangeOk(q)) return halt("VALIDATION", "BAD_INPUT");
    const now = new Date();
    const av = await agentAvailabilityInScope(s, { productId: i.productId, from: q.from, to: q.to }, { now });
    if (!av.ok) return av;
    const meta = await productMetaOf(s, i.productId);
    const ymd = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : "");
    const pick = av.items.filter((x) => ymd(x.localDate) === q.date && !x.saleBlock).slice(0, PRICED_SLOTS_MAX);
    const per = new Map<string, Numbers>();
    const starts = new Map<string, unknown>();
    if (av.items.length) {
      const all = await tenantDb({ tenantId: s.tenantId }).$queryRaw<(SlotFacts & { startsAt: unknown })[]>`
        SELECT d."id", d."unitId", d."productId", d."optionId", d."localDate", d."startsAt", p."productType"::text AS "productType"
        FROM "TripDeparture" d JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
        WHERE d."tenantId" = ${s.tenantId} AND d."productId" = ${i.productId} AND d."id" = ANY(${av.items.map((x) => x.slotId)}::text[])`;
      for (const d of all) starts.set(d.id, d.startsAt);
      const picked = new Set(pick.map((x) => x.slotId));
      const deps = all.filter((d) => picked.has(d.id));
      const adult = deps[0] ? (meta.paxTypes.find((x) => x.countsCapacity)?.paxTypeId ?? null) : null;
      if (adult) {
        for (const d of deps) {
          try {
            per.set(d.id, threeNumbersOf(await quoteOf(s, d, [{ paxTypeId: adult, qty: 1 }], now), null));
          } catch (e) {
            if (!(e instanceof SellAbort)) throw e;
          }
        }
      }
    }
    const slots: AgentApiSlot[] = [];
    for (const x of av.items) {
      const n = per.get(x.slotId);
      slots.push({
        departureId: x.slotId,
        date: ymd(x.localDate),
        time: await startTimeOf(meta.tz, starts.get(x.slotId)),
        status: x.saleBlock ?? "OPEN",
        seatsLeft: x.agentLeft,
        requestFirst: x.requestFirst,
        price: n ? { collectFromCustomerSatang: n.collectFromCustomerSatang, remitToShopSatang: n.remitToShopSatang, agentEarnsSatang: n.agentEarnsSatang } : null,
      });
    }
    return { ok: true as const, data: { tz: meta.tz, slots } };
  });
}

/** การจองของสินค้า Liveaboard ของบัญชีนี้ (ซ่อนจากทางเอเจนซี่จนถึง L1.12) */
async function liveaboardCodesOf(s: PortalScope, codes: string[]): Promise<Set<string>> {
  if (!codes.length) return new Set();
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ code: string }[]>`
    SELECT b."code" FROM "TripBooking" b JOIN "TripProduct" p ON p."id" = b."productId" AND p."tenantId" = b."tenantId"
    WHERE b."tenantId" = ${s.tenantId} AND b."agentAccountId" = ${s.agentAccountId} AND b."code" = ANY(${codes}::text[]) AND p."productType" = 'LIVEABOARD'`;
  return new Set(rows.map((r) => r.code));
}
/** แถวถือที่ (ไม่มีรหัส) ของ Liveaboard: ลายเซ็น (วันเดินทาง · หมดเวลาถือ · จำนวน) — บริการพอร์ทัลไม่ส่ง id ของ hold */
async function liveaboardHoldSigsOf(s: PortalScope): Promise<Set<string>> {
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ localDate: unknown; expiresAt: Date; pax: number }[]>`
    SELECT d."localDate", h."expiresAt", (h."qtyPublic" + h."qtyAllot")::int AS "pax" FROM "TripHold" h
      JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId"
      JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
    WHERE h."tenantId" = ${s.tenantId} AND h."agentAccountId" = ${s.agentAccountId} AND h."status" = 'ACTIVE' AND h."bookingId" IS NULL AND p."productType" = 'LIVEABOARD'`;
  const ymd = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v.slice(0, 10) : "");
  return new Set(rows.map((r) => `${ymd(r.localDate)}|${r.expiresAt.toISOString()}|${Number(r.pax)}`));
}
type PortalRowLike = { code: string | null; agentRef: string | null; product: { titles: unknown }; travelDate: string; timeText: string | null; pax: number; status: string; holdExpiresAt: string | null };
const bookingOf = (x: PortalRowLike): AgentApiBooking => ({
  code: x.code, agentRef: x.agentRef, productTitle: textOf(x.product.titles), travelDate: x.travelDate, time: x.timeText, pax: x.pax, status: x.status, holdExpiresAt: x.holdExpiresAt,
});

const BOOKINGS_API_IN = z.strictObject({ status: z.string().optional(), from: z.string().optional(), to: z.string().optional(), cursor: z.string().optional() });
/**
 * GET /bookings — รายการพอร์ทัล (ไม่มี q) ฉาย 8 ช่อง · ไม่มีชื่อคน · Liveaboard ไม่ออก ·
 * หน้าว่างหลังกรอง ⇒ ดึงหน้าถัดไปฝั่งเซิร์ฟเวอร์ ≤ 5 รอบ (ครบแล้วยังว่าง ⇒ หน้าว่าง + nextCursor) · cursor ทึบ
 */
export async function apiBookingsOf(s: PortalScope, input: unknown) {
  return guarded("apiBookings", s.tenantId, async (): Promise<AgentApiOk<AgentApiBooking[]> | AgencyFail> => {
    const i = parseIn(BOOKINGS_API_IN, input ?? {});
    const base: Record<string, string> = {};
    for (const k of ["status", "from", "to"] as const) if (i[k] !== undefined) base[k] = i[k] as string;
    let inner = openCursor(s, "bookings", i.cursor);
    let holdSigs: Set<string> | null = null;
    for (let round = 0; ; round++) {
      const r = await portalBookingsPageOf(s, inner === null ? base : { ...base, cursor: inner }, new Date()); // ตัวอ่านชั้นใน (ไม่นับถังอ่านพอร์ทัล · คำตัดสินผู้คุม ทาง ก)
      const lvb = await liveaboardCodesOf(s, r.items.flatMap((x) => (x.code ? [x.code] : [])));
      if (holdSigs === null && r.items.some((x) => x.code === null)) holdSigs = await liveaboardHoldSigsOf(s);
      const sigs = holdSigs ?? new Set<string>();
      const data = r.items.filter((x) => (x.code !== null ? !lvb.has(x.code) : !sigs.has(`${x.travelDate}|${x.holdExpiresAt ?? ""}|${x.pax}`))).map(bookingOf);
      const next = r.nextCursor;
      if (data.length > 0 || next === null || round + 1 >= BOOKINGS_REFILL_MAX) return { ok: true as const, data, nextCursor: next === null ? null : sealCursor(s, "bookings", next) };
      inner = next;
    }
  });
}

const BOOKING_API_IN = z.strictObject({ code: z.string() });
const CODE_RE = /^[A-Za-z0-9_-]{1,40}$/;
/**
 * GET /bookings/{code} — 8 ช่อง + lines{paxType qty} + remitSatang commissionSatang payMethod · ตัวอ่านรายใบที่ไม่โหลดรายชื่อผู้เดินทาง (myBookingOf) ·
 * Liveaboard / ไม่พบ / รหัสผิดรูป / รหัสพลาดอื่นของบริการ ⇒ NOT_FOUND (throw จริงเท่านั้น ⇒ BUSY)
 */
export async function apiBookingOf(s: PortalScope, input: unknown) {
  return guarded("apiBooking", s.tenantId, async (): Promise<AgentApiOk<AgentApiBookingDetail> | AgencyFail> => {
    const i = parseIn(BOOKING_API_IN, input);
    if (!CODE_RE.test(i.code)) return halt("NOT_FOUND");
    let b: Awaited<ReturnType<typeof myBookingOf>>;
    try {
      b = await myBookingOf(s, i.code, new Date());
    } catch (e) {
      if (e instanceof SellAbort) return halt("NOT_FOUND");
      throw e;
    }
    const pt = (await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ productType: string }[]>`
      SELECT p."productType"::text AS "productType" FROM "TripProduct" p WHERE p."tenantId" = ${s.tenantId} AND p."id" = ${b.productId}`)[0];
    if (!pt || pt.productType === "LIVEABOARD") return halt("NOT_FOUND");
    const t = await trips();
    const row = portalBookingRowOf({
      code: b.code, agentRef: b.agentRef, title: b.title, travelDate: b.travelDate, timeText: t.agentTimeText(b.tz, b.startsAt), pax: b.pax, slots: b.slots, pending: b.pending, status: b.status, holdExpiresAt: b.holdExpiresAt, lead: null,
      bookedAt: b.createdAt, payMethod: b.payMethod,
    });
    const closedMoney = b.status === "CANCELLED" || b.status === "EXPIRED";
    const data: AgentApiBookingDetail = {
      ...bookingOf(row),
      lines: b.lines.map((l) => ({ paxType: l.paxType, qty: l.qty })),
      remitSatang: b.netToShopSatang,
      commissionSatang: closedMoney ? null : b.commissionSatang,
      payMethod: b.payMethod,
    };
    return { ok: true as const, data };
  });
}

const MEDIA_API_IN = z.strictObject({ productId: z.string().optional() });
/** GET /media — สื่อที่บัญชีเห็น (agentMediaListOf · ชุดเดียวกับ portalMediaOf) · productId นอกแค็ตตาล็อก ⇒ [] */
export async function apiMediaOf(s: PortalScope, input: unknown) {
  return guarded("apiMedia", s.tenantId, async (): Promise<AgentApiOk<AgentApiMedia[]> | AgencyFail> => {
    const i = parseIn(MEDIA_API_IN, input ?? {});
    if (i.productId !== undefined && !(await inCatalog(s, i.productId))) return { ok: true as const, data: [] };
    const acc = await accountOf(s);
    const r = await agentMediaListOf({ tenantId: s.tenantId, status: "ACTIVE", unitIds: acc.unitIds }, i.productId ?? null);
    const data = r.items.map((x): AgentApiMedia => ({
      id: x.id, title: textOf(x.title), caption: textOf(x.caption), kind: x.kind, url: x.url, bytes: x.bytes, product: x.product ? { id: x.product.id, title: textOf(x.product.title) } : null,
    }));
    return { ok: true as const, data };
  });
}
