// ─────────────────────────────────────────────────────────────
// platform/agent-auth.ts — ล็อกอินเอเจนซี่ด้วยรหัสทางอีเมล · session · ประตูต่อร้าน · ตัวห่อฝั่งเอเจนซี่ · งานกวาด · RUN TRIPS A1.2a
//   ใบสั่ง ledger/trips-briefs/A1.2.md §5 (มติผู้คุม R1–R5) · ผลตรวจความปลอดภัยของแบบ R1–R12
//
// 🔴 ไฟล์ที่สอง (คู่ agency/entry.ts) ที่ fitness F17.1 ยอมให้แตะตาราง global ของตัวตนเอเจนซี่
// 🔴 ไม่ตั้งคุกกี้ · ไม่มี route (A1.2b) — ที่นี่มีแค่ชื่อ/ตัวเลือกคุกกี้ที่ A1.2b ต้องใช้ (§5.5)
// 🔴 ขอรหัส: ไม่อ่าน AgentUser/AgentLogin/AgentIdentity เลย · ผลรูปเดียวกัน · จดหมายเหมือนกันทุกไบต์ ⇒ ไม่มี oracle ว่ามีบัญชี
// 🔴 รหัส/token เก็บเป็น agentAuthHash เท่านั้น · เทียบเวลาคงที่ · ไม่ขึ้น log/event/audit/error · ไม่มีกุญแจ ⇒ BUSY SERVER_KEY_MISSING
// 🔴 ถังต่ออีเมล + ต่อรหัส fail closed (ผลไม่มี count = RATE_LIMITED) · clientKey ตรวจรูป · ไม่มี IP ⇒ ปฏิเสธ (ไม่มีถัง "unknown")
// 🔴 agentScope = ประตูเดียวของบริการพอร์ทัล: คืน { agentAccountId, memberId, tenantId, role } — ไม่มี agentUserId/identityId
// 🔴 meta.now / meta.deps = จุดต่อของข้อสอบ · ตัวห่อ A1.2b สร้าง meta เองจากเซิร์ฟเวอร์ ห้ามส่งค่าจากคำขอเข้า meta.now/meta.deps
// 🔴 r2 (มติ §10 ข้อ 7): ความใช้ได้ของ session ตัดสินด้วย **นาฬิกาจริงในทุกฟังก์ชันที่ส่งออก** (resolve · agentScope · select · my · ตัวห่อทั้งหมด) —
//    meta.now มีผลกับกติกาธุรกิจ (อายุรหัส · ช่วงรอ · เวลาบนแถวที่สร้าง) และหน้าต่างของถัง rate เท่านั้น
// 🔴 r2 ลำดับล็อกของการยืนยันรหัส (ข้อ 6 ข้อ 18): agency.login.v1 (อีเมล) → agency.identity.v1 → แถวรหัส — ลำดับเดียวกับ disable/erase/close ⇒ ไม่ deadlock
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { sendEmailRich } from "@/lib/core/email";
import { emailEnabled, env, secureCookies } from "@/lib/env";
import {
  AGENT_AUTH_LIMITS as LIMITS,
  AGENT_CLIENT_KEY_RE,
  AGENT_LOGIN_CODE_ID_RE,
  AGENT_ROLES,
  AgentKeyMissing,
  acceptShopInvite,
  agencyFail,
  agentActorNow,
  agentAuthHash,
  agentAuthKeyReady,
  agentLoginCodeMail,
  agentTeammateInviteMail,
  agentUserOfEmailLoginInTx,
  applyToShop,
  bucketOpts,
  canonicalAgentIp,
  cleanAgencyText,
  cleanAgentEmailInput,
  closeAgentIdentity,
  consumeTeammateJtiInTx,
  createAgentIdentityInTx,
  createTeammateUserInTx,
  disableAgentUser,
  eraseAgentUser,
  isAgentLoginCodeShape,
  isAgentSessionTokenShape,
  isPgRetryable,
  listAgentTeam,
  lockAgencyKeyInTx,
  maskEmail,
  newAgentLoginCode,
  newAgentRowId,
  newAgentSessionToken,
  normalizeAgentLogin,
  openTeammateToken,
  pgErrorCode,
  pgErrorHints,
  safeEqualStr,
  setAgentAccountMember,
  setAgentUserRole,
  signTeammateToken,
  teammateInviterValidInTx,
  withdrawApplication,
  portalAvailabilityOf,
  portalBookOf,
  portalBookReplayOf,
  portalCancelRequestOf,
  portalCatalogOf,
  portalConfirmOf,
  portalHoldOf,
  portalHomeOf,
  portalLinkResultsOf,
  portalQuoteOf,
  portalReleaseOf,
  portalBookingsOf,
  portalBookingOf,
  portalPaxPrepareOf,
  portalPaxSaveOf,
  portalVoucherOf,
  portalLogoOf,
  portalSetLogoOf,
  portalAlertsOf,
  portalDeskOf,
  portalTableOf,
  portalExportOf,
  portalStatementsOf,
  portalStatementOf,
  portalPayOf,
  portalQuotaOf,
  portalMediaOf,
  apiAvailabilityOf, // TRIPS A2.4b ▸ คีย์ API ของเอเจนซี่ (บล็อกท้ายไฟล์) ◂
  apiBookingOf,
  apiBookingsOf,
  apiKeyGateOf,
  apiKeyRateOf,
  apiIpRateOf,
  apiKeyTouchOf,
  apiMediaOf,
  apiProductsOf,
  portalApiKeysOf,
  portalCreateApiKeyOf,
  portalRevokeApiKeyOf,
  portalCreateWebhookOf, // TRIPS A2.4c ▸ webhook ของเอเจนซี่ (บล็อกท้ายไฟล์) ◂
  portalDeleteWebhookOf,
  portalTestWebhookOf,
  portalUpdateWebhookOf,
  portalWebhookDeliveriesOf,
  portalWebhooksOf,
  type AgentWebhookEventType,
  type AgentApiOk,
  type PortalOpts,
  type PortalScope,
  type AccountWriteResult,
  type AgencyFail,
  type AgentApplication,
  type AgentAuthLimits,
  type AgentIdentityPublic,
  type AgentRole,
} from "@/lib/modules/agency/agent-side";
import { bookVoucherQrPayload } from "./trips-book"; // TRIPS A2.2a ▸ QR วอเชอร์ตัวเดิม (ฉีดเข้าบริการวอเชอร์ฉบับเอเจนซี่) ◂

// ═══════════════ ค่าคงที่ · คุกกี้ (§5.0 · §5.5) ═══════════════
/** ตาราง §5.0 ตรงตัว (ชุดเดียว — นิยามที่ agency/accounts-core.ts เพื่อให้บริการฝั่งร้านใช้ค่าเดียวกัน) */
export const AGENT_AUTH_LIMITS: AgentAuthLimits = LIMITS;
/** secureCookies ? "__Host-shark_agent" : "shark_agent" — กติกาเดียวกับ __Host-shark_session (core/session.ts) */
export function agentCookieName(): string {
  return secureCookies ? "__Host-shark_agent" : "shark_agent";
}
/** Path=/ · HttpOnly · SameSite=Lax · Secure ตามสภาพแวดล้อม · ไม่มีโดเมน · ไม่มี maxAge (ผู้ตั้งคุกกี้ใช้ expires = session.expiresAt) */
export function agentCookieOptions(): { name: string; path: "/"; httpOnly: true; secure: boolean; sameSite: "lax" } {
  return { name: agentCookieName(), path: "/", httpOnly: true, secure: secureCookies, sameSite: "lax" };
}

// ═══════════════ ชนิด ═══════════════
export type AgentAuthDeps = {
  sendAgentMail?: (m: { to: string; kind: "LOGIN_CODE" | "SHOP_INVITE" | "TEAMMATE_INVITE"; code?: string; token?: string; url?: string }) => Promise<void>;
  rateLimit?: (key: string, opts: { limit: number; windowMs: number }, nowMs: number) => Promise<{ ok: boolean; retryAfterSec?: number; count?: number }>;
};
export type AgentAuthMeta = { clientKey: string; ip?: string; userAgent?: string; now?: Date; deps?: AgentAuthDeps };
export type AgentSessionView = { agentUserId: string; role: AgentRole; displayName: string; identity: AgentIdentityPublic; activeAgentAccountId: string | null };
export type AgentScope = { agentAccountId: string; memberId: string; tenantId: string; role: AgentRole };

const DAY_MS = 86_400_000;
const SLIDE_EVERY_MS = 5 * 60_000; // เลื่อน idle ≤ 1 ครั้ง/5 นาที (§5.3)
const TX_OPTS = { maxWait: 10_000, timeout: 30_000 } as const;
const VERIFY_TX_TRIES = 3;
const SLUG_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DEFAULT_TEAMMATE_NAME = "สมาชิกทีม";
const isRole = (r: unknown): r is AgentRole => typeof r === "string" && (AGENT_ROLES as readonly string[]).includes(r);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const keyMissing = (): AgencyFail => agencyFail("BUSY", { reason: "SERVER_KEY_MISSING" });
const relogin = (): AgencyFail => agencyFail("FORBIDDEN", { reason: "SESSION" });

class Abort extends Error {
  constructor(readonly fail: AgencyFail) {
    super(fail.code);
  }
}
/** ops ของ error ที่ไม่คาด: ชื่อ · รหัส · stack frame — ไม่มีข้อความ (อาจมีอีเมล) ไม่มีอินพุต */
async function logUnexpected(where: string, e: unknown): Promise<void> {
  const err = e instanceof Error ? e : null;
  const o = err ? (err as unknown as Record<string, unknown>) : {};
  const frames = err?.stack ? err.stack.split("\n").filter((l) => /^\s+at\s/.test(l)).slice(0, 8).map((l) => l.trim().slice(0, 200)) : [];
  const detail = { where, name: err ? err.name || "Error" : typeof e, code: typeof o.code === "string" ? o.code.slice(0, 16) : null, frames };
  await logOps("ERROR", "agency.auth", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where}`, { detail: JSON.stringify(detail) }).catch(() => undefined);
}
/** ไม่ throw · Abort ⇒ ผลมีชื่อ · ไม่มีกุญแจ ⇒ BUSY SERVER_KEY_MISSING · deadlock/serialization/รอล็อกนาน (SQLSTATE จริงใต้ P2010) ⇒ BUSY LOCK ไม่ใช่ ERROR */
async function guard<T>(where: string, fn: () => Promise<T | AgencyFail>): Promise<T | AgencyFail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Abort) return e.fail;
    if (e instanceof AgentKeyMissing) return keyMissing();
    const code = pgErrorCode(e);
    if (isPgRetryable(code) || code === "55P03" || code === "TX_TIMEOUT") return agencyFail("BUSY", { reason: "LOCK" });
    await logUnexpected(where, e);
    return agencyFail("BUSY", { reason: "UNEXPECTED" });
  }
}

// ═══════════════ meta · rate limit · จดหมาย ═══════════════
type Meta = { clientKey: string; ip: string; ipBucket: string; ua: string | null; now: Date; deps: AgentAuthDeps | undefined };
/**
 * §5.4: clientKey ตรวจรูป (VALIDATION) · ไม่มี IP/ผิดรูป (และบน production: IP ที่ไม่ใช่ของลูกค้าจริง · r4) ⇒ RATE_LIMITED NO_CLIENT (ไม่มีถัง "unknown" ร่วม)
 * r2 (มติ §10 ข้อ 16): IP ทำรูปมาตรฐานก่อน — ip = ที่อยู่เต็มรูปเดียว (แฮชลง session) · ipBucket = คีย์ถัง (IPv6 = /64)
 */
/** ที่อยู่รูปมาตรฐาน (canonicalAgentIp.addr) ที่ลูกค้าจริงบนอินเทอร์เน็ตมีไม่ได้: IPv4 0/8 · 10/8 · 127/8 · 169.254/16 · 172.16/12 · 192.168/16 — IPv6 :: · ::1 · fc00::/7 · fe80::/10 */
function isNonClientIp(addr: string): boolean {
  if (addr.includes(":")) {
    if (addr === "0000:0000:0000:0000:0000:0000:0000:0000" || addr === "0000:0000:0000:0000:0000:0000:0000:0001") return true;
    const head = parseInt(addr.slice(0, 4), 16);
    return (head & 0xfe00) === 0xfc00 || (head & 0xffc0) === 0xfe80;
  }
  const [a, b] = addr.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
function metaOf(meta: unknown): Meta | AgencyFail {
  if (!isRec(meta) || typeof meta.clientKey !== "string" || !AGENT_CLIENT_KEY_RE.test(meta.clientKey)) return agencyFail("VALIDATION", { reason: "CLIENT_KEY" });
  const ip = canonicalAgentIp(meta.ip);
  if (!ip) return agencyFail("RATE_LIMITED", { reason: "NO_CLIENT", retryAfterSec: 60 });
  // r4 (มติ §12 ข้อ 5 · N3): บน production ที่อยู่ที่ไม่ใช่ของลูกค้าจริง (unspecified/loopback/private/link-local) ไม่ใช้เป็นคีย์ถัง —
  //   route อ่าน header ผิดจะไม่ทำให้ทุกคนตกถังเดียวกัน (ถัง "unknown" ในชื่ออื่น) · นอก production (dev/QC ใช้ 10.x) รับตามเดิม
  if (process.env.NODE_ENV === "production" && isNonClientIp(ip.addr)) return agencyFail("RATE_LIMITED", { reason: "NO_CLIENT", retryAfterSec: 60 });
  const now = meta.now instanceof Date && !Number.isNaN(meta.now.getTime()) ? meta.now : new Date();
  const ua = typeof meta.userAgent === "string" && meta.userAgent.length > 0 ? meta.userAgent.slice(0, 512) : null;
  return { clientKey: meta.clientKey, ip: ip.addr, ipBucket: ip.bucket, ua, now, deps: isRec(meta.deps) ? (meta.deps as AgentAuthDeps) : undefined };
}
const isFail = (v: unknown): v is AgencyFail => isRec(v) && v.ok === false;
const limiter = (deps: AgentAuthDeps | undefined) => deps?.rateLimit ?? ((key: string, o: { limit: number; windowMs: number }, nowMs: number) => checkRateLimitDb(key, o, nowMs));
/** คีย์ = prefix + agentAuthHash("rate", ค่าดิบ) (ไม่มีอีเมล/IP/clientKey ดิบในคีย์) · failClosed: ผลไม่มี count ⇒ RATE_LIMITED 60 */
async function hit(m: Meta, prefix: string, raw: string, b: { limit: number; windowMin: number }, failClosed = false): Promise<AgencyFail | null> {
  const v = await limiter(m.deps)(`${prefix}${agentAuthHash("rate", raw)}`, bucketOpts(b), m.now.getTime());
  if (failClosed && typeof v.count !== "number") return agencyFail("RATE_LIMITED", { retryAfterSec: 60 });
  if (!v.ok) return agencyFail("RATE_LIMITED", { retryAfterSec: Math.max(1, Math.ceil(v.retryAfterSec ?? 60)) });
  return null;
}
type AgentMail = { to: string; kind: "LOGIN_CODE" | "TEAMMATE_INVITE"; code?: string; token?: string; url?: string };
/**
 * ส่งจดหมาย: deps (ข้อสอบ) รอผล · ไม่งั้น sendEmailRich นอกเส้นทางคำขอแบบ sendOtpMailOffPath ·
 * ล้ม ⇒ ops { kind, ref } เท่านั้น · ไม่เคยโยน · ไม่พิมพ์รหัสในสภาพแวดล้อมใด
 * r2 (มติ §10 ข้อ 4): ไม่มีผู้ให้บริการส่งเมล (ไม่มี RESEND_API_KEY) ⇒ **ไม่เรียกตัวส่งเลย** — ทางสำรองของ sendEmailRich พิมพ์หัวเรื่องลง console
 *   (core/email.ts ทางสำรอง dev) · บันทึก ops WARN { kind, ref, reason } (ไม่มีรหัส/อีเมล) แล้วผู้เรียกตอบรูปเดิม
 */
async function deliver(deps: AgentAuthDeps | undefined, m: AgentMail, body: { subject: string; text: string; html: string }, ref: string): Promise<void> {
  const fail = (reason?: string) => logOps("WARN", "agency.mail", "ส่งจดหมายเอเจนซี่ไม่สำเร็จ", { detail: JSON.stringify(reason ? { kind: m.kind, ref, reason } : { kind: m.kind, ref }) }).catch(() => undefined);
  if (deps?.sendAgentMail) {
    try {
      await deps.sendAgentMail(m);
    } catch {
      await fail();
    }
    return;
  }
  if (!emailEnabled) {
    await fail("NO_MAIL_PROVIDER");
    return;
  }
  const send = async (): Promise<void> => {
    try {
      const r = await sendEmailRich({ to: [m.to], subject: body.subject, html: body.html, text: body.text });
      if (!r.ok) await fail();
    } catch {
      await fail();
    }
  };
  let scheduled = false;
  try {
    const { after } = await import("next/server");
    after(send);
    scheduled = true;
  } catch {
    // นอกขอบเขตคำขอ — ยิงทิ้งพร้อม catch
  }
  if (!scheduled) void send();
}
/** r2 (มติ §10 ข้อ 17): ด่านเดียวกับฝั่งร้าน (cleanAgentEmailInput ปฏิเสธอักขระควบคุม/zero-width/bidi/NUL) → normalizeAgentLogin — ก่อนแตะฐาน/ถัง */
const emailOf = (raw: unknown): string | null => {
  const s = cleanAgentEmailInput(raw);
  return s ? (normalizeAgentLogin({ kind: "EMAIL", providerId: "email", subject: s })?.subject ?? null) : null;
};
const platformOrigin = (): string => new URL(env.APP_URL).origin;

/** แถวรหัสใหม่ (แยกจากตัวฟังก์ชันขอรหัส — ข้อสอบ A-4 ตรวจซอร์สของฟังก์ชันนั้น) */
async function insertLoginCode(emailNorm: string, codeId: string, code: string, now: Date, expiresAt: Date): Promise<void> {
  await prisma.agentLoginCode.create({
    data: { id: codeId, target: agentAuthHash("login-target", emailNorm), codeHash: agentAuthHash("login-code", `${codeId}:${code}`), expiresAt, createdAt: now },
  });
}

// ═══════════════ §5.2 ขอรหัส ═══════════════
/**
 * ขอรหัสเข้าระบบ — ไม่มี oracle ว่ามีบัญชี: ไม่อ่านตารางตัวตน · ไม่ปิดรหัสที่ค้างอยู่ · สร้างแถวใหม่ · ส่งจดหมายเดียวกันทุกครั้ง · ผลรูปเดียวกัน
 * ถัง: เครื่อง → IP (รูปมาตรฐาน · IPv6 = /64) → อีเมล 15 นาที (fail closed) → อีเมลรายวัน (fail closed)
 */
export async function requestAgentLoginCode(input: { email: string }, meta: AgentAuthMeta): Promise<{ ok: true; codeId: string; expiresAt: string; maskedTo: string } | AgencyFail> {
  const m = metaOf(meta);
  if (isFail(m)) return m;
  const email = emailOf(isRec(input) ? input.email : null);
  if (!email) return agencyFail("VALIDATION", { reason: "EMAIL" });
  if (!agentAuthKeyReady()) return keyMissing();
  return guard("requestAgentLoginCode", async () => {
    const rl =
      (await hit(m, "agent:code:c:", m.clientKey, LIMITS.codePerClient)) ??
      (await hit(m, "agent:code:ip:", m.ipBucket, LIMITS.codePerIp)) ??
      (await hit(m, "agent:code:t:", email, LIMITS.codePerTarget, true)) ??
      (await hit(m, "agent:code:td:", email, LIMITS.codePerTargetDay, true));
    if (rl) return rl;
    const codeId = newAgentRowId("alc_");
    const code = newAgentLoginCode();
    const expiresAt = new Date(m.now.getTime() + LIMITS.codeTtlMin * 60_000);
    await insertLoginCode(email, codeId, code, m.now, expiresAt);
    await deliver(m.deps, { to: email, kind: "LOGIN_CODE", code }, agentLoginCodeMail(code), codeId);
    return { ok: true as const, codeId, expiresAt: expiresAt.toISOString(), maskedTo: maskEmail(email) };
  });
}

// ═══════════════ §5.3 ยืนยันรหัส ═══════════════
type VerifyInput = { email: string; codeId: string; code: string; signup?: { agencyName: string; ownerName: string }; teammateInvite?: string; teammateName?: string };
const VERIFY_KEYS = new Set(["email", "codeId", "code", "signup", "teammateInvite", "teammateName"]);
type Created = "NONE" | "IDENTITY" | "TEAMMATE";
/** session ใหม่ใน tx: ปิดใบเก่าสุดจนเหลือ max−1 ก่อน · tokenHash · อายุสัมบูรณ์ + ไม่ใช้งาน · ipHash/uaHash */
async function openSessionInTx(tx: Prisma.TransactionClient, agentUserId: string, m: Meta): Promise<{ token: string; expiresAt: Date }> {
  const live = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "AgentSession" WHERE "agentUserId" = ${agentUserId} AND "revokedAt" IS NULL AND "expiresAt" > ${m.now}
    ORDER BY "createdAt" ASC, id ASC FOR UPDATE`;
  const over = live.length - (LIMITS.maxSessionsPerUser - 1);
  if (over > 0) {
    const ids = live.slice(0, over).map((r) => r.id);
    await tx.agentSession.updateMany({ where: { id: { in: ids }, revokedAt: null }, data: { revokedAt: m.now } });
  }
  const token = newAgentSessionToken();
  const expiresAt = new Date(m.now.getTime() + LIMITS.sessionTtlDays * DAY_MS);
  const idle = new Date(Math.min(m.now.getTime() + LIMITS.sessionIdleHours * 3_600_000, expiresAt.getTime()));
  await tx.agentSession.create({
    data: {
      id: newAgentRowId("ags_"),
      agentUserId,
      tokenHash: agentAuthHash("session", token),
      expiresAt,
      idleExpiresAt: idle,
      ipHash: agentAuthHash("ip", m.ip),
      uaHash: m.ua ? agentAuthHash("ua", m.ua) : null,
      createdAt: m.now,
      updatedAt: m.now,
    },
  });
  return { token, expiresAt };
}

/** หาเจ้าของ + เปิด session ใน tx เดียว (ผู้เรียกลองใหม่ทั้ง tx เมื่อ deadlock/รหัสสาธารณะชน) */
type VerifyOwner = { email: string; codeId: string; target: string; signup: { agencyName: string; ownerName: string } | null; teammateInvite: string | undefined; teammateName: string | null };
async function verifyOwnerTx(tx: Prisma.TransactionClient, v: VerifyOwner, m: Meta): Promise<{ ok: true; token: string; expiresAt: string; created: Created }> {
  const invalid = () => agencyFail("INVALID_CODE");
  // 🔴 ล็อกต่ออีเมลก่อนทุกอย่าง ⇒ การเข้าระบบพร้อมกันของอีเมลเดียวเรียงคิว (ไม่แย่งแถวรหัสสลับลำดับกัน ⇒ ไม่ deadlock)
  await lockAgencyKeyInTx(tx, "agency.login.v1", v.target);
  let agentUserId: string | null = null;
  let created: Created = "NONE";
  let teammate: { identityId: string; role: AgentRole } | null = null;
  if (v.teammateInvite !== undefined) {
    const t = openTeammateToken(v.teammateInvite, v.email, m.now);
    if (!t) throw new Abort(agencyFail("INVITE_INVALID"));
    await lockAgencyKeyInTx(tx, "agency.identity.v1", t.i);
    if (!(await teammateInviterValidInTx(tx, { inviterId: t.b, identityId: t.i, role: t.r }))) throw new Abort(agencyFail("INVITE_INVALID"));
    // 🔴 ใช้ครั้งเดียวตลอดกาล: jti ที่เคยรับแล้ว ⇒ INVITE_INVALID (ก่อนดูว่าอีเมลมีล็อกอินไหม — ลบผู้ถูกเชิญแล้ว token เดิมก็ไม่กลับมา) · tx ถอย ⇒ ยังไม่นับว่าใช้
    if (!(await consumeTeammateJtiInTx(tx, { jti: t.n, expiresAt: new Date(t.e * 1000), now: m.now }))) throw new Abort(agencyFail("INVITE_INVALID"));
    if ((await agentUserOfEmailLoginInTx(tx, v.email)).loginExists) throw new Abort(agencyFail("LOGIN_UNAVAILABLE"));
    teammate = { identityId: t.i, role: t.r };
  } else {
    const pre = await agentUserOfEmailLoginInTx(tx, v.email);
    if (pre.user) {
      // 🔴 ล็อกตัวตนเดียวกับ disable/erase/close แล้วอ่านสถานะผู้ใช้ใหม่ใต้ล็อก ⇒ ไม่มี session ใหม่ของผู้ใช้ที่เพิ่งถูกปิด/ลบ (มติ §10 ข้อ 6)
      await lockAgencyKeyInTx(tx, "agency.identity.v1", pre.user.identityId);
      const again = await agentUserOfEmailLoginInTx(tx, v.email);
      if (!again.user || again.user.id !== pre.user.id) throw new Abort(agencyFail("LOGIN_UNAVAILABLE"));
      agentUserId = again.user.id;
    } else if (pre.loginExists || !v.signup) throw new Abort(agencyFail("LOGIN_UNAVAILABLE"));
  }
  const used = await tx.$executeRaw`UPDATE "AgentLoginCode" SET "usedAt" = ${m.now} WHERE id = ${v.codeId} AND target = ${v.target} AND "usedAt" IS NULL`;
  if (used !== 1) throw new Abort(invalid());
  await tx.$executeRaw`UPDATE "AgentLoginCode" SET "usedAt" = ${m.now} WHERE target = ${v.target} AND "usedAt" IS NULL AND id <> ${v.codeId}`;
  if (teammate) {
    agentUserId = await createTeammateUserInTx(tx, { identityId: teammate.identityId, role: teammate.role, displayName: v.teammateName ?? DEFAULT_TEAMMATE_NAME, emailNorm: v.email, now: m.now });
    created = "TEAMMATE";
  } else if (!agentUserId && v.signup) {
    agentUserId = (await createAgentIdentityInTx(tx, { displayName: v.signup.agencyName, ownerName: v.signup.ownerName, emailNorm: v.email, now: m.now })).agentUserId;
    created = "IDENTITY";
  }
  if (!agentUserId) throw new Abort(agencyFail("LOGIN_UNAVAILABLE"));
  const s = await openSessionInTx(tx, agentUserId, m);
  await tx.agentUser.update({ where: { id: agentUserId }, data: { lastLoginAt: m.now }, select: { id: true } });
  await tx.agentLogin.updateMany({ where: { agentUserId, kind: "EMAIL", providerId: "email", subject: v.email }, data: { lastUsedAt: m.now } });
  return { ok: true as const, token: s.token, expiresAt: s.expiresAt.toISOString(), created };
}

/**
 * ยืนยันรหัส → session ใหม่ (ไม่คืน agentUserId) — ถัง: เครื่อง → ต่อรหัส (fail closed) · นับครั้งด้วยคำสั่งเดียว (attempts < max · ยังไม่ใช้ · ยังไม่หมด · target ตรง) ·
 * ถูก ⇒ tx เดียว (verifyOwnerTx): ล็อกอีเมล → ล็อกตัวตน + อ่านสถานะใหม่ → ใช้รหัส (ต้อง 1 แถว) + ปิดรหัสอื่นของอีเมลนี้ → เจ้าของ (เพื่อน → มีอยู่ → สมัครใหม่) → session ·
 * ล้มทุกแบบของรหัส = INVALID_CODE ข้อความเดียว
 * r2 (มติ §10 ข้อ 17): อีเมล/codeId ตรวจรูปก่อนแตะฐาน (codeId ผิดรูป = INVALID_CODE ไม่มีคำสั่ง SQL · ไม่มี ops ERROR จากอินพุต) ·
 * (ข้อ 18) deadlock/serialization ⇒ ลองทั้ง tx ใหม่ แล้ว BUSY LOCK · (ข้อ 13) รหัสสาธารณะชน ⇒ ลองใหม่ · ล็อกอินชน ⇒ LOGIN_UNAVAILABLE
 */
export async function verifyAgentLoginCode(input: VerifyInput, meta: AgentAuthMeta): Promise<{ ok: true; token: string; expiresAt: string; created: Created } | AgencyFail> {
  const m = metaOf(meta);
  if (isFail(m)) return m;
  if (!isRec(input) || Object.keys(input).some((k) => !VERIFY_KEYS.has(k))) return agencyFail("VALIDATION");
  const email = emailOf(input.email);
  if (!email || typeof input.codeId !== "string" || input.codeId.length < 1 || input.codeId.length > 64) return agencyFail("VALIDATION");
  let signup: { agencyName: string; ownerName: string } | null = null;
  if (input.signup !== undefined) {
    const s = isRec(input.signup) && Object.keys(input.signup).every((k) => k === "agencyName" || k === "ownerName") ? input.signup : null;
    const agencyName = s ? cleanAgencyText(s.agencyName, 120) : null;
    const ownerName = s ? cleanAgencyText(s.ownerName, 120) : null;
    if (!agencyName || !ownerName) return agencyFail("VALIDATION");
    signup = { agencyName, ownerName };
  }
  const teammateName = input.teammateName === undefined ? null : cleanAgencyText(input.teammateName, 120);
  if (input.teammateName !== undefined && !teammateName) return agencyFail("VALIDATION");
  if (input.teammateInvite !== undefined && (typeof input.teammateInvite !== "string" || input.teammateInvite.length > 1024)) return agencyFail("VALIDATION");
  const codeId = input.codeId;
  const code = input.code;
  if (!agentAuthKeyReady()) return keyMissing();
  const invalid = () => agencyFail("INVALID_CODE");
  return guard("verifyAgentLoginCode", async () => {
    const rl = await hit(m, "agent:verify:c:", m.clientKey, LIMITS.verifyPerClient);
    if (rl) return rl;
    // codeId ที่ไม่ใช่รูปของแถวรหัส = ไม่มีรหัสใบนั้น (ผลเดียวกับรหัสผิด) — ไม่ไปถึงถังต่อรหัส/ฐาน
    if (!AGENT_LOGIN_CODE_ID_RE.test(codeId)) return invalid();
    // ถังต่อรหัส: ตัวจำกัดล้ม (ไม่มี count) ⇒ RATE_LIMITED (fail closed) · เกินเพดาน ⇒ รหัสใบนี้ใช้ไม่ได้แล้ว = INVALID_CODE (ล้มทุกแบบของรหัส = ข้อความเดียว §5.3)
    const perCode = await limiter(m.deps)(`agent:verify:k:${agentAuthHash("rate", codeId)}`, bucketOpts(LIMITS.verifyPerCode), m.now.getTime());
    if (typeof perCode.count !== "number") return agencyFail("RATE_LIMITED", { retryAfterSec: 60 });
    if (!perCode.ok) return invalid();
    if (!isAgentLoginCodeShape(code)) return invalid();
    const target = agentAuthHash("login-target", email);
    // 🔴 คำสั่งเดียว: นับครั้ง + ตรวจเงื่อนไข (กันเดาพร้อมกัน — ไม่มีช่วงอ่าน-แล้ว-เขียน)
    const rows = await prisma.$queryRaw<{ codeHash: string }[]>`
      UPDATE "AgentLoginCode" SET attempts = attempts + 1
      WHERE id = ${codeId} AND target = ${target} AND "usedAt" IS NULL AND attempts < ${LIMITS.codeMaxAttempts} AND "expiresAt" > ${m.now}
      RETURNING "codeHash"`;
    const stored = rows[0]?.codeHash;
    if (!stored || !safeEqualStr(stored, agentAuthHash("login-code", `${codeId}:${code}`))) return invalid();
    const owner: VerifyOwner = { email, codeId, target, signup, teammateInvite: input.teammateInvite, teammateName };
    for (let attempt = 1; ; attempt++) {
      try {
        return await prisma.$transaction((tx) => verifyOwnerTx(tx, owner, m), TX_OPTS);
      } catch (e) {
        if (e instanceof Abort || e instanceof AgentKeyMissing) throw e;
        const pg = pgErrorCode(e);
        if (isPgRetryable(pg) && attempt < VERIFY_TX_TRIES) continue;
        if (pg === "23505") {
          const hints = pgErrorHints(e);
          // รหัสสาธารณะของตัวตนใหม่ชน (สุ่มซ้ำ/แข่งกัน) ⇒ สุ่มใหม่ทั้ง tx · วิธีล็อกอินถูกจองพร้อมกัน ⇒ LOGIN_UNAVAILABLE · อื่น ⇒ ไม่คาด (ops)
          if (/publicCode/.test(hints)) {
            if (attempt < VERIFY_TX_TRIES) continue;
            return agencyFail("BUSY", { reason: "PUBLIC_CODE_EXHAUSTED" });
          }
          if (/AgentLogin(?!Code)|providerId|subject/.test(hints)) return agencyFail("LOGIN_UNAVAILABLE");
        }
        throw e;
      }
    }
  });
}

// ═══════════════ session ═══════════════
type SessionRow = {
  id: string;
  agentUserId: string;
  activeAgentAccountId: string | null;
  expiresAt: Date;
  updatedAt: Date;
  role: string;
  displayName: string;
  identityId: string;
  identityName: string;
  publicCode: string;
  identityStatus: string;
};
/** session ที่ใช้ได้ ณ now (ไม่ revoke · ไม่หมดสัมบูรณ์/ไม่ใช้งาน · ผู้ใช้ ACTIVE + ตัวตน ACTIVE) · เลื่อน idle ≤ 1 ครั้ง/5 นาที */
async function liveSession(token: unknown, now: Date): Promise<SessionRow | null> {
  if (!isAgentSessionTokenShape(token) || !agentAuthKeyReady()) return null;
  const rows = await prisma.$queryRaw<SessionRow[]>`
    SELECT s.id, s."agentUserId", s."activeAgentAccountId", s."expiresAt", s."updatedAt", u.role, u."displayName",
           i.id AS "identityId", i."displayName" AS "identityName", i."publicCode", i.status AS "identityStatus"
    FROM "AgentSession" s JOIN "AgentUser" u ON u.id = s."agentUserId" JOIN "AgentIdentity" i ON i.id = u."identityId"
    WHERE s."tokenHash" = ${agentAuthHash("session", token)} AND s."revokedAt" IS NULL AND s."expiresAt" > ${now} AND s."idleExpiresAt" > ${now}
      AND u.status = 'ACTIVE' AND i.status = 'ACTIVE'`;
  const r = rows[0];
  if (!r || !isRole(r.role)) return null;
  if (now.getTime() - r.updatedAt.getTime() >= SLIDE_EVERY_MS) {
    const idle = new Date(Math.min(now.getTime() + LIMITS.sessionIdleHours * 3_600_000, r.expiresAt.getTime()));
    await prisma.$executeRaw`UPDATE "AgentSession" SET "idleExpiresAt" = ${idle}, "updatedAt" = ${now} WHERE id = ${r.id} AND "revokedAt" IS NULL AND "updatedAt" = ${r.updatedAt}`;
  }
  return r;
}
const viewOf = (r: SessionRow): AgentSessionView => ({
  agentUserId: r.agentUserId,
  role: r.role as AgentRole,
  displayName: r.displayName,
  identity: { id: r.identityId, displayName: r.identityName, publicCode: r.publicCode, status: r.identityStatus },
  activeAgentAccountId: r.activeAgentAccountId,
});
/**
 * มุมมองของเอเจนซี่เอง (ห้ามส่งเข้าโค้ดฝั่งร้าน) · token ผิดรูป ⇒ null ก่อนแฮช · ไม่ผ่านทุกแบบ ⇒ null
 * r2 (มติ §10 ข้อ 7): อายุ session ตัดสินด้วยนาฬิกาจริงเสมอ — พารามิเตอร์ที่สองคงไว้ตามลายเซ็น §5.1 แต่ **ไม่มีผล** (now เก่าปลุก session ที่หมดอายุไม่ได้)
 */
export async function resolveAgentSession(token: string, _meta?: { now?: Date }): Promise<AgentSessionView | null> {
  try {
    const r = await liveSession(token, new Date());
    return r ? viewOf(r) : null;
  } catch (e) {
    await logUnexpected("resolveAgentSession", e);
    return null;
  }
}
/** ออกจากระบบเครื่องนี้ (เพิกถอน session ของ token) */
export async function logoutAgentSession(token: string): Promise<{ ok: true }> {
  try {
    if (isAgentSessionTokenShape(token) && agentAuthKeyReady()) {
      await prisma.agentSession.updateMany({ where: { tokenHash: agentAuthHash("session", token), revokedAt: null }, data: { revokedAt: new Date() } });
    }
  } catch (e) {
    await logUnexpected("logoutAgentSession", e);
  }
  return { ok: true };
}
/** "ออกจากระบบทุกเครื่อง" ของผู้ใช้เอง */
export async function logoutAllAgentSessions(token: string, _meta?: { now?: Date }): Promise<{ ok: true; revoked: number } | AgencyFail> {
  return guard("logoutAllAgentSessions", async () => {
    const now = new Date();
    const s = await liveSession(token, now);
    if (!s) return relogin();
    const n = await prisma.agentSession.updateMany({ where: { agentUserId: s.agentUserId, revokedAt: null }, data: { revokedAt: now } });
    return { ok: true as const, revoked: n.count };
  });
}

// ═══════════════ ประตูต่อร้าน ═══════════════
type Shop = { tenantId: string; slug: string; name: string };
/** ร้านจาก slug ของ URL: Tenant ACTIVE ที่มีหน่วย TRIPS/TICKET ACTIVE — อื่น ⇒ null (ผลเดียวกับร้านที่ไม่มีจริง) */
async function shopBySlug(slug: unknown): Promise<Shop | null> {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) return null;
  const rows = await prisma.$queryRaw<{ id: string; slug: string; name: string }[]>`
    SELECT t.id, t.slug, t.name FROM "Tenant" t
    WHERE t.slug = ${slug} AND t.status = 'ACTIVE'
      AND EXISTS (SELECT 1 FROM "BusinessUnit" b WHERE b."tenantId" = t.id AND b.type IN ('TRIPS', 'TICKET') AND b.status = 'ACTIVE')`;
  const r = rows[0];
  return r ? { tenantId: r.id, slug: r.slug, name: r.name } : null;
}
type AccMember = { agentAccountId: string; status: string; memberId: string | null; memberRole: string | null; memberActive: boolean | null };
async function accountAtShop(s: SessionRow, tenantId: string): Promise<AccMember | null> {
  const rows = await prisma.$queryRaw<AccMember[]>`
    SELECT a.id AS "agentAccountId", a.status, m.id AS "memberId", m.role AS "memberRole", m.active AS "memberActive"
    FROM "AgentAccount" a LEFT JOIN "AgentAccountMember" m ON m."agentAccountId" = a.id AND m."agentUserId" = ${s.agentUserId} AND m."tenantId" = a."tenantId"
    WHERE a."tenantId" = ${tenantId} AND a."identityId" = ${s.identityId}`;
  return rows[0] ?? null;
}
const shopFromInput = (input: unknown): unknown => (isRec(input) ? input.shopSlug : null);

/**
 * ประตูเดียวของบริการพอร์ทัล (A2.x): ร้านจาก shopSlug ของ URL · บัญชีของร้านนั้นที่เป็นของตัวตนของผู้ใช้ · ACTIVE · สมาชิก active ·
 * อ่านใหม่ทุกครั้ง · ไม่ใช้ activeAgentAccountId · ไม่ผ่านทุกกรณี = null เดียวกัน · ผลไม่มี agentUserId/identityId
 */
export async function agentScope(token: string, input: { shopSlug: string }, _meta?: { now?: Date }): Promise<AgentScope | null> {
  try {
    const s = await liveSession(token, new Date());
    if (!s) return null;
    const shop = await shopBySlug(shopFromInput(input));
    if (!shop) return null;
    const a = await accountAtShop(s, shop.tenantId);
    if (!a || a.status !== "ACTIVE" || !a.memberId || a.memberActive !== true || !isRole(a.memberRole)) return null;
    return { agentAccountId: a.agentAccountId, memberId: a.memberId, tenantId: shop.tenantId, role: a.memberRole };
  } catch (e) {
    await logUnexpected("agentScope", e);
    return null;
  }
}

/** ตั้ง activeAgentAccountId (คำใบ้ UI เท่านั้น) — ACTIVE/PENDING ที่เป็นสมาชิก active · INVITED ของตัวตน (OWNER/ADMIN) · อื่น ⇒ NOT_FOUND ข้อความเดียวกับร้านที่ไม่มีจริง */
export async function selectAgentAccount(token: string, input: { shopSlug: string }, _meta?: { now?: Date }): Promise<{ ok: true; agentAccountId: string; status: string; role: AgentRole } | AgencyFail> {
  return guard("selectAgentAccount", async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    const shop = await shopBySlug(shopFromInput(input));
    if (!shop) return agencyFail("NOT_FOUND");
    const a = await accountAtShop(s, shop.tenantId);
    if (!a) return agencyFail("NOT_FOUND");
    let role: AgentRole | null = null;
    if ((a.status === "ACTIVE" || a.status === "PENDING") && a.memberActive === true && isRole(a.memberRole)) role = a.memberRole;
    else if (a.status === "INVITED" && (s.role === "OWNER" || s.role === "ADMIN")) role = s.role as AgentRole;
    if (!role) return agencyFail("NOT_FOUND");
    await prisma.agentSession.updateMany({ where: { id: s.id, revokedAt: null }, data: { activeAgentAccountId: a.agentAccountId } });
    return { ok: true as const, agentAccountId: a.agentAccountId, status: a.status, role };
  });
}

/** บัญชีของผู้ใช้ข้ามร้าน (มุมมองเอเจนซี่เอง): สมาชิก active + แถว INVITED ของตัวตน (OWNER/ADMIN) · ไม่มีคีย์ภายใน */
export async function myAgentAccounts(token: string, _meta?: { now?: Date }): Promise<{ ok: true; items: { agentAccountId: string; shopSlug: string; shopName: string; status: string; role: AgentRole }[] } | AgencyFail> {
  return guard("myAgentAccounts", async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    const invitedToo = s.role === "OWNER" || s.role === "ADMIN";
    const rows = await prisma.$queryRaw<{ id: string; status: string; role: string; slug: string; name: string }[]>`
      SELECT a.id, a.status, m.role, t.slug, t.name FROM "AgentAccountMember" m
        JOIN "AgentAccount" a ON a.id = m."agentAccountId" AND a."tenantId" = m."tenantId" AND a."identityId" = ${s.identityId}
        JOIN "Tenant" t ON t.id = a."tenantId"
      WHERE m."agentUserId" = ${s.agentUserId} AND m.active
      UNION
      SELECT a.id, a.status, ${s.role}::text AS role, t.slug, t.name FROM "AgentAccount" a JOIN "Tenant" t ON t.id = a."tenantId"
      WHERE ${invitedToo} AND a."identityId" = ${s.identityId} AND a.status = 'INVITED'
      ORDER BY slug, id LIMIT 500`;
    return { ok: true as const, items: rows.filter((r) => isRole(r.role)).map((r) => ({ agentAccountId: r.id, shopSlug: r.slug, shopName: r.name, status: r.status, role: r.role as AgentRole })) };
  });
}

// ═══════════════ ตัวห่อฝั่งเอเจนซี่ (§6) ═══════════════
/** สมัครกับร้าน — ถังต่อเครื่องก่อน · ร้านจาก slug (ไม่มี/ไม่ขายทริป = NOT_FOUND เดียวกัน) */
export async function agentApply(token: string, input: { shopSlug: string; application: AgentApplication }, meta: AgentAuthMeta): Promise<AccountWriteResult> {
  const m = metaOf(meta);
  if (isFail(m)) return m;
  if (!agentAuthKeyReady()) return keyMissing();
  return guard("agentApply", async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    const rl = await hit(m, "agent:apply:c:", m.clientKey, LIMITS.applyPerClient);
    if (rl) return rl;
    const shop = await shopBySlug(shopFromInput(input));
    if (!shop) return agencyFail("NOT_FOUND");
    return applyToShop({ agentUserId: s.agentUserId }, { tenantId: shop.tenantId, application: isRec(input) ? (input.application as AgentApplication) : (null as unknown as AgentApplication) }, { now: m.now, deps: m.deps });
  });
}
/** รับคำเชิญของร้าน — ถังต่อเครื่อง (inviteAcceptPerClient) · token ของร้านอื่น = INVITE_INVALID */
export async function agentAcceptInvite(token: string, input: { shopSlug: string; inviteToken?: string }, meta: AgentAuthMeta): Promise<AccountWriteResult> {
  const m = metaOf(meta);
  if (isFail(m)) return m;
  if (!agentAuthKeyReady()) return keyMissing();
  return guard("agentAcceptInvite", async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    const rl = await hit(m, "agent:invite:c:", m.clientKey, LIMITS.inviteAcceptPerClient);
    if (rl) return rl;
    const shop = await shopBySlug(shopFromInput(input));
    if (!shop) return agencyFail("NOT_FOUND");
    const inviteToken = isRec(input) && input.inviteToken !== undefined ? input.inviteToken : undefined;
    return acceptShopInvite({ agentUserId: s.agentUserId }, { tenantId: shop.tenantId, ...(inviteToken !== undefined ? { inviteToken: inviteToken as string } : {}) }, { now: m.now, deps: m.deps });
  });
}
/** ถอนใบสมัคร */
export async function agentWithdraw(token: string, input: { shopSlug: string }, meta: AgentAuthMeta): Promise<AccountWriteResult> {
  const m = metaOf(meta);
  if (isFail(m)) return m;
  return guard("agentWithdraw", async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    const shop = await shopBySlug(shopFromInput(input));
    if (!shop) return agencyFail("NOT_FOUND");
    return withdrawApplication({ agentUserId: s.agentUserId }, { tenantId: shop.tenantId }, { now: m.now, deps: m.deps });
  });
}

// ═══════════════ เพื่อนร่วมทีม · ทีม (§9) ═══════════════
/** เชิญเพื่อน (OWNER/ADMIN · ADMIN เชิญ OWNER ไม่ได้) — token มีผู้เชิญ + jti ในตัว (ใช้ครั้งเดียว) · อายุ teammateInviteTtlMin · ไม่สร้างแถว · ไม่อ่าน AgentLogin · เพดานต่อผู้เชิญ/ต่อตัวตน */
export async function createTeammateInvite(token: string, input: { email: string; role: AgentRole }, meta: AgentAuthMeta): Promise<{ ok: true; teammateToken: string; expiresAt: string } | AgencyFail> {
  const m = metaOf(meta);
  if (isFail(m)) return m;
  if (!agentAuthKeyReady()) return keyMissing();
  return guard("createTeammateInvite", async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    const who = await agentActorNow(s.agentUserId);
    if (!who || (who.role !== "OWNER" && who.role !== "ADMIN")) return agencyFail("FORBIDDEN");
    const role = isRec(input) ? input.role : null;
    if (!isRole(role) || !isRec(input) || Object.keys(input).some((k) => k !== "email" && k !== "role")) return agencyFail("VALIDATION");
    if (role === "OWNER" && who.role !== "OWNER") return agencyFail("FORBIDDEN");
    const email = emailOf(input.email);
    if (!email) return agencyFail("VALIDATION");
    // r2 (มติ §10 ข้อ 3): เพดานจดหมายเชิญ — ต่อผู้เชิญ/ชม. → ต่อตัวตน/วัน · ตัวจำกัดล้ม = ปฏิเสธ (fail closed)
    const rl = (await hit(m, "agent:tminv:u:", who.id, LIMITS.teammateInvitePerInviter, true)) ?? (await hit(m, "agent:tminv:i:", who.identityId, LIMITS.teammateInvitePerIdentity, true));
    if (rl) return rl;
    const expiresAt = new Date(m.now.getTime() + LIMITS.teammateInviteTtlMin * 60_000);
    const teammateToken = signTeammateToken({ identityId: who.identityId, role, inviterAgentUserId: who.id, emailNorm: email, expiresAtSec: Math.floor(expiresAt.getTime() / 1000) });
    const url = `${platformOrigin()}/agent/join#${teammateToken}`;
    await deliver(m.deps, { to: email, kind: "TEAMMATE_INVITE", token: teammateToken, url }, agentTeammateInviteMail(url), "teammate");
    return { ok: true as const, teammateToken, expiresAt: expiresAt.toISOString() };
  });
}
async function asActor<T>(where: string, token: string, fn: (actor: { agentUserId: string }) => Promise<T | AgencyFail>): Promise<T | AgencyFail> {
  return guard(where, async () => {
    const s = await liveSession(token, new Date());
    if (!s) return relogin();
    return fn({ agentUserId: s.agentUserId });
  });
}
export const agentTeam = (token: string, _meta?: { now?: Date }) => asActor("agentTeam", token, (a) => listAgentTeam(a));
export const setTeammateRole = (token: string, input: { targetUserId: string; role: AgentRole }, _meta?: { now?: Date }) => asActor("setTeammateRole", token, (a) => setAgentUserRole(a, input));
export const disableTeammate = (token: string, input: { targetUserId: string }) => asActor("disableTeammate", token, (a) => disableAgentUser(a, input));
export const eraseTeammate = (token: string, input: { targetUserId: string }) => asActor("eraseTeammate", token, (a) => eraseAgentUser(a, input));
export const closeMyIdentity = (token: string, input: { confirm: true }) => asActor("closeMyIdentity", token, (a) => closeAgentIdentity(a, input));
export const setAccountMember = (token: string, input: { agentAccountId: string; targetUserId: string; role: AgentRole | null }) =>
  asActor("setAccountMember", token, (a) => (isRec(input) ? setAgentAccountMember(a, { agentAccountId: input.agentAccountId, agentUserId: input.targetUserId, role: input.role }) : Promise.resolve(agencyFail("VALIDATION"))));

// ═══════════════ §5.7 งานกวาด (ตาราง global เท่านั้น) ═══════════════
/** ลบ AgentLoginCode ที่หมดอายุเกิน 1 วัน · AgentSession ที่หมดอายุ หรือถูกเพิกถอนเกิน 30 วัน · ต่อชนิด ≤ batch · idempotent · เคารพ signal */
export async function sweepAgentAuth(opts: { now?: Date; batch?: number; signal?: AbortSignal } = {}): Promise<{ codes: number; sessions: number }> {
  const now = opts.now instanceof Date ? opts.now : new Date();
  const batch = Number.isInteger(opts.batch) && (opts.batch as number) > 0 ? Math.min(opts.batch as number, LIMITS.sweepBatch) : LIMITS.sweepBatch;
  const codeCut = new Date(now.getTime() - DAY_MS);
  const revokedCut = new Date(now.getTime() - 30 * DAY_MS);
  const codes = await prisma.$executeRaw`
    DELETE FROM "AgentLoginCode" WHERE id IN (SELECT id FROM "AgentLoginCode" WHERE "expiresAt" < ${codeCut} ORDER BY "expiresAt" LIMIT ${batch})`;
  if (opts.signal?.aborted) return { codes, sessions: 0 };
  const sessions = await prisma.$executeRaw`
    DELETE FROM "AgentSession" WHERE id IN (SELECT id FROM "AgentSession" WHERE "expiresAt" < ${now} OR "revokedAt" < ${revokedCut} ORDER BY "expiresAt" LIMIT ${batch})`;
  return { codes, sessions };
}

// ═══════════════ TRIPS A2.1a ▸ ตัวห่อพอร์ทัลมือถือของเอเจนซี่ (ใบ A2.1 §3 · มติ D2 D5 m10) ═══════════════
// 🔴 บล็อกต่อท้ายของ A2.1a (A1.2b rebase หลังบล็อกนี้ · m10) · ทุกตัวรับ (token, { shopSlug, … }) — ร้านมาจาก URL · tenantId/agentAccountId ไม่รับจากผู้เรียกเด็ดขาด
// 🔴 ประตู = session ที่ใช้ได้ (นาฬิกาจริง) → ร้าน ACTIVE จาก slug → บัญชีของตัวตนที่ร้านนั้น ACTIVE → สมาชิก active — กติกาเดียวกับ agentScope · อ่านใหม่ทุกคำขอ
//    ไม่ผ่านทุกแบบ ⇒ { ok:false, code:"NOT_FOUND", message } เท่ากันทุกไบต์ (ไม่บอกว่าร้าน/บัญชีมีจริง) · PortalScope สร้างที่นี่ที่เดียว
// 🔴 ช่องทาง AGENT_PORTAL ผูกในบริการ (ไม่รับจากคำขอ) · meta.deps ไม่มี · meta.now = นาฬิกากติกาธุรกิจของข้อสอบเท่านั้น (A1.2b สร้าง meta เองจากเซิร์ฟเวอร์)
// 🔴 D5: portalBook เท่านั้นที่ลองทาง "ผลเดิม" เมื่อบัญชีไม่ ACTIVE แล้ว (สมาชิก active ของผู้ใช้ยังต้องมี) — ไม่มีผลเดิม ⇒ NOT_FOUND เดียวกัน
type PortalGate = { scope: PortalScope | null; replay: PortalScope | null };
const NO_GATE: PortalGate = { scope: null, replay: null };
async function portalGateOf(token: unknown, input: unknown): Promise<PortalGate> {
  const s = await liveSession(token, new Date());
  if (!s) return NO_GATE;
  const shop = await shopBySlug(shopFromInput(input));
  if (!shop) return NO_GATE;
  const a = await accountAtShop(s, shop.tenantId);
  if (!a || !a.memberId || a.memberActive !== true || !isRole(a.memberRole)) return NO_GATE;
  const sc: PortalScope = Object.freeze({ agentUserId: s.agentUserId, tenantId: shop.tenantId, agentAccountId: a.agentAccountId, memberId: a.memberId, role: a.memberRole });
  if (a.status === "ACTIVE") return { scope: sc, replay: null };
  // m10: ทางผลเดิม (D5) เฉพาะบัญชีที่ถูกระงับ/ปิดหลังเคยขาย — INVITED/PENDING/สถานะอื่น ⇒ ไม่ผ่านประตู
  return a.status === "SUSPENDED" || a.status === "CLOSED" ? { scope: null, replay: sc } : NO_GATE;
}
const portalNotFound = (): AgencyFail => agencyFail("NOT_FOUND");
/** อินพุตของบริการ = อินพุตของคำขอที่ตัด shopSlug (บริการตรวจรูปแบบ strict เอง) */
const portalRest = (input: unknown): unknown => {
  if (!isRec(input)) return input;
  const { shopSlug: _slug, ...rest } = input;
  void _slug;
  return rest;
};
const portalOpts = (meta: unknown): PortalOpts => (isRec(meta) && meta.now instanceof Date && !Number.isNaN(meta.now.getTime()) ? { now: meta.now } : {});
async function portalCall<T>(where: string, token: string, input: unknown, meta: unknown, fn: (scope: PortalScope, rest: unknown, opts: PortalOpts) => Promise<T | AgencyFail>): Promise<T | AgencyFail> {
  return guard(where, async () => {
    const g = await portalGateOf(token, input);
    if (!g.scope) return portalNotFound();
    return fn(g.scope, portalRest(input), portalOpts(meta));
  });
}
type PortalPax = { paxTypeId: string; qty: number }[];
type PortalBooker = { name: string; phone?: string; email?: string };
// งานเสริมหลังจอ b ▸ ชนิดของฟิลด์อ่านที่เพิ่ม (ให้จอใช้ผ่านไฟล์นี้ไฟล์เดียว · F-AG1) — ค่ามาจากบริการเดิม ตัวห่อส่งต่อทั้งผล ◂
export type {
  PortalAvailability, PortalSlot, PortalPaxType, PortalText, PortalTodo, PortalUpcoming, PortalLink, PortalLinkUrls, PortalFail, PortalFailCode, PortalTripsFailCode, PortalHoldCause,
} from "@/lib/modules/agency/agent-side";
/** สรุปหน้าแรก (ก) */
export async function portalHome(token: string, input: { shopSlug: string; period?: "MONTH" | "YEAR" }, meta?: { now?: Date }) {
  return portalCall("portalHome", token, input, meta, portalHomeOf);
}
/** แค็ตตาล็อกที่บัญชีขายได้ (หน้าละ ≤ 20 · ไม่มีราคา) */
export async function portalCatalog(token: string, input: { shopSlug: string; cursor?: string }, meta?: { now?: Date }) {
  return portalCall("portalCatalog", token, input, meta, portalCatalogOf);
}
/** ที่ว่าง (≤ 14 วัน) + ราคาต่อ 1 ผู้ใหญ่ของวันที่เลือก (ข) */
export async function portalAvailability(token: string, input: { shopSlug: string; productId: string; from: string; to: string; date: string }, meta?: { now?: Date }) {
  return portalCall("portalAvailability", token, input, meta, portalAvailabilityOf);
}
/** 3 ตัวเลข + วงเงินก่อน/หลังจอง (ค) — ไม่ถือ ไม่เขียนฐาน (D4) */
export async function portalQuote(token: string, input: { shopSlug: string; departureId: string; pax: PortalPax }, meta?: { now?: Date }) {
  return portalCall("portalQuote", token, input, meta, portalQuoteOf);
}
/** ถือที่อย่างเดียว (คีย์ pbh_<formKey>) */
export async function portalHold(token: string, input: { shopSlug: string; departureId: string; qty: number; formKey: string }, meta?: { now?: Date }) {
  return portalCall("portalHold", token, input, meta, portalHoldOf);
}
/** จองแทนลูกค้า = ถือ → ยืนยัน ในคำขอเดียว (คีย์ pbh_/pbc_<formKey>) · D5 ผลเดิมหลังระงับ */
export async function portalBook(token: string, input: { shopSlug: string; departureId: string; pax: PortalPax; booker: PortalBooker; agentRef?: string; expectedRemitSatang: number; formKey: string }, meta?: { now?: Date }) {
  return guard("portalBook", async () => {
    const g = await portalGateOf(token, input);
    if (g.scope) return portalBookOf(g.scope, portalRest(input), portalOpts(meta));
    if (g.replay) return portalBookReplayOf(g.replay, portalRest(input), portalOpts(meta));
    return portalNotFound();
  });
}
/** ยืนยัน hold ที่ถือไว้แล้ว (คีย์ pbc_<formKey>) */
export async function portalConfirm(token: string, input: { shopSlug: string; holdId: string; pax: PortalPax; booker: PortalBooker; agentRef?: string; expectedRemitSatang: number; formKey: string }, meta?: { now?: Date }) {
  return portalCall("portalConfirm", token, input, meta, portalConfirmOf);
}
/** ปล่อย hold ของบัญชี */
export async function portalRelease(token: string, input: { shopSlug: string; holdId: string }, meta?: { now?: Date }) {
  return portalCall("portalRelease", token, input, meta, portalReleaseOf);
}
/** ถอนคำขอ "ต้องขอก่อน" ที่ยัง PENDING */
export async function portalCancelRequest(token: string, input: { shopSlug: string; requestId: string }, meta?: { now?: Date }) {
  return portalCall("portalCancelRequest", token, input, meta, portalCancelRequestOf);
}
/** ผลลิงก์ขายของฉัน (อ่านอย่างเดียว · ช่วงวันเดินทาง) */
export async function portalLinkResults(token: string, input: { shopSlug: string; from: string; to: string; linkId?: string }, meta?: { now?: Date }) {
  return portalCall("portalLinkResults", token, input, meta, portalLinkResultsOf);
}
// ◂ TRIPS A2.1a

// ═══════════════ TRIPS A2.2a ▸ การจองของฉัน · ผู้เดินทาง (AGENT) · วอเชอร์ฉบับเอเจนซี่ · โลโก้ · ฟีด (ใบ A2.2 §2 · SN-1 · มติรอบ 1–2) ═══════════════
// 🔴 ต่อท้ายบล็อก A2.1a · ทุกตัว (token, { shopSlug, … }, meta?) → portalCall เดิม (ประตูไม่ผ่าน = NOT_FOUND ทุกไบต์) · ไม่มี portalPaxLink (มติรอบ 1 B2)
// 🔴 meta.now = นาฬิกากติกาของข้อสอบ · meta.storage (portalSetLogo) = ตัวฉีดที่เก็บไฟล์ของข้อสอบ (OC-6) — ตัวห่อของเว็บไม่ส่ง
const portalStorageOf = (meta: unknown): { storage?: { put?: (path: string, data: Uint8Array, contentType: string) => Promise<void>; del?: (path: string) => Promise<number> } } => {
  if (!isRec(meta) || !isRec(meta.storage)) return {};
  const st = meta.storage;
  return { storage: { ...(typeof st.put === "function" ? { put: st.put as (path: string, data: Uint8Array, contentType: string) => Promise<void> } : {}), ...(typeof st.del === "function" ? { del: st.del as (path: string) => Promise<number> } : {}) } };
};
type BookingsStatus = "ALL" | "HOLD" | "ACTIVE" | "NAMES_MISSING" | "CANCELLED";
/** รายการการจองของฉัน (หน้าละ 20 · ไม่มีเงิน) */
export async function portalBookings(token: string, input: { shopSlug: string; status?: BookingsStatus; from?: string; to?: string; q?: string; cursor?: string }, meta?: { now?: Date }) {
  return portalCall("portalBookings", token, input, meta, portalBookingsOf);
}
/** รายละเอียดการจองของฉัน (ยอดส่งร้าน/คอมฯ ของการจอง · รายชื่อ — ACCOUNTING ไม่มีรายชื่อ) */
export async function portalBooking(token: string, input: { shopSlug: string; code: string }, meta?: { now?: Date }) {
  return portalCall("portalBooking", token, input, meta, portalBookingOf);
}
/** เตรียมช่องผู้เดินทางตามที่นั่ง (ถังเขียน · ทำซ้ำได้ผลเดิม) */
export async function portalPaxPrepare(token: string, input: { shopSlug: string; code: string }, meta?: { now?: Date }) {
  return portalCall("portalPaxPrepare", token, input, meta, portalPaxPrepareOf);
}
/** บันทึกผู้เดินทางในฐานะเอเจนซี่ (writeCore เดิม · ผู้เขียน AGENT) */
export async function portalPaxSave(token: string, input: { shopSlug: string; code: string; passengerId: string; expectedRev: number; idempotencyKey: string; fields?: Record<string, unknown> }, meta?: { now?: Date }) {
  return portalCall("portalPaxSave", token, input, meta, portalPaxSaveOf);
}
/** วอเชอร์ฉบับเอเจนซี่ (ไม่มีราคา · QR ตัวเดิม) */
export async function portalVoucher(token: string, input: { shopSlug: string; code: string; lang?: "th" | "en" }, meta?: { now?: Date }) {
  return portalCall("portalVoucher", token, input, meta, (s, rest, o) => portalVoucherOf(s, rest, { ...o, qrOf: bookVoucherQrPayload }));
}
/** โลโก้ของบัญชีที่ร้านนี้ */
export async function portalLogo(token: string, input: { shopSlug: string }, meta?: { now?: Date }) {
  return portalCall("portalLogo", token, input, meta, portalLogoOf);
}
/** ตั้งโลโก้ (OWNER/ADMIN · png/jpeg/webp ≤ 512 KB) */
export async function portalSetLogo(token: string, input: { shopSlug: string; file: { contentType: string; data: Uint8Array } }, meta?: { now?: Date }) {
  return portalCall("portalSetLogo", token, input, meta, (s, rest, o) => portalSetLogoOf(s, rest, { ...o, ...portalStorageOf(meta) }));
}
/** ฟีดแจ้งเตือนในพอร์ทัล (≤ 20 · ACCOUNTING = []) */
export async function portalAlerts(token: string, input: { shopSlug: string }, meta?: { now?: Date }) {
  return portalCall("portalAlerts", token, input, meta, portalAlertsOf);
}
// ◂ TRIPS A2.2a

// ═══════════════ TRIPS A2.3a ▸ ตัวห่อพอร์ทัลจอใหญ่ (ใบ A2.3 §2.1 · SN-1) ═══════════════
// 🔴 ต่อท้ายบล็อก A2.2a · ทุกตัว (token, { shopSlug, … }, meta?) → portalCall เดิม (ประตูไม่ผ่าน = NOT_FOUND ทุกไบต์) · meta.now = นาฬิกาของข้อสอบเท่านั้น
type TableStatus = "ALL" | "HOLD" | "ACTIVE" | "NAMES_MISSING" | "CANCELLED";
/** แผงหน้าแรกจอใหญ่ (ถังอ่านครั้งเดียว · SALES ไม่มีช่องเงินระดับบัญชี) */
export async function portalDesk(token: string, input: { shopSlug: string; period?: "MONTH" | "YEAR" }, meta?: { now?: Date }) {
  return portalCall("portalDesk", token, input, meta, portalDeskOf);
}
/** ตารางการจอง + เงินต่อแถว + counts (หน้าละ 20) */
export async function portalTable(token: string, input: { shopSlug: string; status?: TableStatus; from?: string; to?: string; q?: string; cursor?: string }, meta?: { now?: Date }) {
  return portalCall("portalTable", token, input, meta, portalTableOf);
}
/** ไฟล์ CSV ของตาราง (≤ 2,000 แถว · AuditLog 1 แถว) */
export async function portalExport(token: string, input: { shopSlug: string; status?: TableStatus; from?: string; to?: string; q?: string; lang?: "th" | "en" }, meta?: { now?: Date }) {
  return portalCall("portalExport", token, input, meta, portalExportOf);
}
/** ใบแจ้งยอดของบัญชี (cursor = รหัสใบ · SALES = FORBIDDEN) */
export async function portalStatements(token: string, input: { shopSlug: string; cursor?: string }, meta?: { now?: Date }) {
  return portalCall("portalStatements", token, input, meta, portalStatementsOf);
}
/** รายละเอียดใบแจ้งยอดตามรหัส (SALES = FORBIDDEN) */
export async function portalStatement(token: string, input: { shopSlug: string; code: string }, meta?: { now?: Date }) {
  return portalCall("portalStatement", token, input, meta, portalStatementOf);
}
/** QR พร้อมเพย์ยอดล็อก: {} ระดับบัญชี (SALES = FORBIDDEN) · { code } การจอง PAY_NOW */
export async function portalPay(token: string, input: { shopSlug: string; code?: string }, meta?: { now?: Date }) {
  return portalCall("portalPay", token, input, meta, portalPayOf);
}
/** โควตาของบัญชี (1–14 วัน · ค่าเริ่ม 7) */
export async function portalQuota(token: string, input: { shopSlug: string; days?: number }, meta?: { now?: Date }) {
  return portalCall("portalQuota", token, input, meta, portalQuotaOf);
}
// ◂ TRIPS A2.3a

// TRIPS A2.4a ▸ คลังสื่อการขาย (ใบ A2.4-current §2 ข้อ 12) — ทุกบทบาท · productId = กรองสินค้าเดียว ◂
export type { PortalMedia, AgentMediaItem, AgentMediaKind } from "@/lib/modules/agency/agent-side";
export async function portalMedia(token: string, input: { shopSlug: string; productId?: string }, meta?: { now?: Date }) {
  return portalCall("portalMedia", token, input, meta, portalMediaOf);
}
// ◂ TRIPS A2.4a

// ═══════════════ TRIPS A2.4b ▸ คีย์ API ของเอเจนซี่ (ใบ A2.4-current §1 §3 · สัญญา wo-notes/trips-A2.4b-oracle.md) ═══════════════
// 🔴 ต่อท้ายบล็อก A2.4a · ตัวห่อบริการคีย์ = portalCall เดิม (ประตู session · ไม่ผ่าน = NOT_FOUND ทุกไบต์) · OWNER/ADMIN ตรวจในบริการก่อนแตะ id
// 🔴 ประตูคีย์ (agentApiGate) ลำดับตายตัว: 1 Bearer ตรงรูป (ไม่ตรง ⇒ 0 คิวรี) → 2 ร้าน ACTIVE จาก slug → 3–6 คีย์ในร้านนี้เท่านั้น · ไม่เพิกถอน/หมดอายุ ·
//    บัญชี ACTIVE · สวิตช์ · สมาชิกผู้สร้าง OWNER/ADMIN active (agency/api-keys.ts) → 6′ AgentUser + ตัวตนของผู้สร้าง ACTIVE และเป็นตัวตนของบัญชี (ตาราง global · F17.1) →
//    ถังต่อคีย์ 60/60 วิ → lastUsedAt (≤ 1 ครั้ง/5 นาที) → PortalScope จริงของผู้สร้าง
// 🔴 ไม่อ่านคุกกี้ · ไม่รับ meta.now (นาฬิกาจริงเสมอ) · ไม่ผ่านทุกเหตุ ⇒ UNAUTHORIZED รูปเดียว (ผู้เรียกตอบ 401 เดียวกัน) · คีย์ดิบไม่ขึ้น log
// 🔴 ผลผ่าน = ตั๋วทึบ (ไม่มี tenantId/agentAccountId/agentUserId ให้ผู้เรียกเห็น) · agentApiRead รับเฉพาะตั๋วที่ประตูนี้ออก (WeakMap)
/** รายการคีย์ของบัญชี (OWNER/ADMIN · รวมที่เพิกถอน · ไม่มีแฮช) */
export async function portalApiKeys(token: string, input: { shopSlug: string }, meta?: { now?: Date }) {
  return portalCall("portalApiKeys", token, input, meta, portalApiKeysOf);
}
/** ออกคีย์ (OWNER/ADMIN · สวิตช์เปิด · ≤ 5 active) — rawKey คืนครั้งเดียว */
export async function portalCreateApiKey(token: string, input: { shopSlug: string; name: string; ttlDays?: 90 | 365; formKey: string }, meta?: { now?: Date }) {
  return portalCall("portalCreateApiKey", token, input, meta, portalCreateApiKeyOf);
}
/** เพิกถอนคีย์ (OWNER/ADMIN · ซ้ำ = ok · ทำได้แม้สวิตช์ปิด) */
export async function portalRevokeApiKey(token: string, input: { shopSlug: string; id: string }, meta?: { now?: Date }) {
  return portalCall("portalRevokeApiKey", token, input, meta, portalRevokeApiKeyOf);
}

declare const AGENT_API_GATE: unique symbol;
/** ตั๋วทึบของคำขอที่ผ่านประตูคีย์ */
export type AgentApiGate = { readonly [AGENT_API_GATE]: true };
export type AgentApiGateResult = { ok: true; gate: AgentApiGate } | { ok: false; kind: "UNAUTHORIZED" } | { ok: false; kind: "RATE_LIMITED"; retryAfterSec: number } | { ok: false; kind: "BUSY" };
export type AgentApiOp = "products" | "availability" | "bookings" | "booking" | "media";
export type AgentApiReadResult = AgentApiOk<unknown> | AgencyFail;
const AGENT_API_BEARER_RE = /^Bearer (shark_ag_[A-Za-z0-9_-]{43})$/;
const AGENT_API_GATES = new WeakMap<object, PortalScope>();
const AGENT_API_DENY: AgentApiGateResult = Object.freeze({ ok: false as const, kind: "UNAUTHORIZED" as const });
/** ประตูคีย์ของ /api/v1/agent/{shop}/… (ไม่ throw) */
export async function agentApiGate(authorization: string | null, shopSlug: unknown, clientIp: string | null): Promise<AgentApiGateResult> {
  const m = typeof authorization === "string" ? AGENT_API_BEARER_RE.exec(authorization) : null;
  if (!m) return AGENT_API_DENY; // ข้อ 1: ไม่แตะฐาน
  try {
    // r1 ข้อ 3: ถังต่อ IP ก่อนหาร้าน (IP รูปมาตรฐานจากผู้เรียก · ไม่มี IP นอก production ⇒ ข้าม · บน production ⇒ ถังร่วม "none" — ไม่ปล่อยไร้เพดาน)
    const ipKey = clientIp ? agentAuthHash("rate", `api-ip:${clientIp}`) : process.env.NODE_ENV === "production" ? "none" : null;
    if (ipKey) {
      const ip = await apiIpRateOf(ipKey);
      if (!ip.ok) return { ok: false, kind: "RATE_LIMITED", retryAfterSec: ip.retryAfterSec };
    }
    const shop = await shopBySlug(shopSlug);
    if (!shop) return AGENT_API_DENY;
    const k = await apiKeyGateOf(shop.tenantId, m[1]);
    if (!k) return AGENT_API_DENY;
    const live = await prisma.$queryRaw<{ id: string }[]>`
      SELECT u.id FROM "AgentUser" u JOIN "AgentIdentity" i ON i.id = u."identityId"
      WHERE u.id = ${k.creatorUserId} AND u."identityId" = ${k.identityId} AND u.status = 'ACTIVE' AND i.status = 'ACTIVE'`;
    if (!live[0]) return AGENT_API_DENY;
    const rl = await apiKeyRateOf(k.keyId, shop.tenantId, k.agentAccountId);
    if (!rl.ok) return { ok: false, kind: "RATE_LIMITED", retryAfterSec: rl.retryAfterSec };
    await apiKeyTouchOf(shop.tenantId, k);
    const scope: PortalScope = Object.freeze({ agentUserId: k.creatorUserId, tenantId: shop.tenantId, agentAccountId: k.agentAccountId, memberId: k.memberId, role: k.role });
    const gate = Object.freeze({}) as AgentApiGate;
    AGENT_API_GATES.set(gate, scope);
    return { ok: true, gate };
  } catch (e) {
    await logUnexpected("agentApiGate", e);
    return { ok: false, kind: "BUSY" };
  }
}
/** จุดอ่าน 5 จุด (ผลฉายใหม่จาก agency/api-keys.ts) — ตั๋วที่ไม่ได้ออกจาก agentApiGate ⇒ NOT_FOUND */
export async function agentApiRead(gate: AgentApiGate, op: AgentApiOp, input: Record<string, string>): Promise<AgentApiReadResult> {
  return guard("agentApiRead", async () => {
    const s = AGENT_API_GATES.get(gate as object);
    if (!s) return portalNotFound();
    switch (op) {
      case "products":
        return apiProductsOf(s, input);
      case "availability":
        return apiAvailabilityOf(s, input);
      case "bookings":
        return apiBookingsOf(s, input);
      case "booking":
        return apiBookingOf(s, input);
      case "media":
        return apiMediaOf(s, input);
      default:
        return portalNotFound();
    }
  });
}
// ◂ TRIPS A2.4b

// ═══════════════ TRIPS A2.4c ▸ webhook ขาออกของเอเจนซี่ (ใบ A2.4 §4.1) ═══════════════
// 🔴 ต่อท้ายบล็อก A2.4b · ทุกตัว (token, { shopSlug, … }, meta?) → portalCall เดิม · OWNER/ADMIN ตรวจในบริการก่อนแตะ id · secret คืนครั้งเดียวตอนสร้าง
export type { AgentWebhookCreated, AgentWebhookDeliveryRow, AgentWebhookError, AgentWebhookEventType, AgentWebhookList, AgentWebhookReplay, AgentWebhookRow, AgentWebhookTestResult } from "@/lib/modules/agency/agent-side";
/** รายการฮุค + เพดาน + เหตุที่เลือกได้ + สวิตช์ */
export async function portalWebhooks(token: string, input: { shopSlug: string }, meta?: { now?: Date }) {
  return portalCall("portalWebhooks", token, input, meta, portalWebhooksOf);
}
/** สร้างฮุค (สวิตช์เปิด · ≤ 3 ต่อบัญชี · https พอร์ต 443) — secret คืนครั้งเดียว */
export async function portalCreateWebhook(token: string, input: { shopSlug: string; url: string; events: AgentWebhookEventType[]; formKey: string }, meta?: { now?: Date }) {
  return portalCall("portalCreateWebhook", token, input, meta, portalCreateWebhookOf);
}
/** แก้เหตุที่รับ / เปิด-ปิด (URL แก้ไม่ได้) */
export async function portalUpdateWebhook(token: string, input: { shopSlug: string; id: string; events?: AgentWebhookEventType[]; active?: boolean }, meta?: { now?: Date }) {
  return portalCall("portalUpdateWebhook", token, input, meta, portalUpdateWebhookOf);
}
/** ลบฮุค + ประวัติการส่งของฮุค */
export async function portalDeleteWebhook(token: string, input: { shopSlug: string; id: string }, meta?: { now?: Date }) {
  return portalCall("portalDeleteWebhook", token, input, meta, portalDeleteWebhookOf);
}
/** ส่งข่าวทดสอบ 1 ครั้ง (10 ครั้ง/ชม. ต่อบัญชี) */
export async function portalTestWebhook(token: string, input: { shopSlug: string; id: string }, meta?: { now?: Date }) {
  return portalCall("portalTestWebhook", token, input, meta, portalTestWebhookOf);
}
/** การส่ง 20 รายการล่าสุดของฮุค */
export async function portalWebhookDeliveries(token: string, input: { shopSlug: string; id: string }, meta?: { now?: Date }) {
  return portalCall("portalWebhookDeliveries", token, input, meta, portalWebhookDeliveriesOf);
}
// ◂ TRIPS A2.4c
