// ─────────────────────────────────────────────────────────────
// platform/trips-crew.ts — ทางลิงก์ทีมงาน `/crew/[shop]` ฝั่งเซิร์ฟเวอร์ + ทาง QR ของพนักงาน (RUN TRIPS T1.5 รอบ a1 · SN-6)
//   redeemCrewLink   — โทเค็นจาก fragment (#k=…) ที่หน้าเว็บส่งมาใน body → คุกกี้ httpOnly path `/crew/<shop>` อายุไม่เกินลิงก์ + หัว no-referrer/no-store
//   loadCrewRoster · submitCrewCheckins · submitCrewReport — คุกกี้ (session) → ตรวจลายเซ็น → แถวลิงก์สดใน trips (เพิกถอน/หมดอายุมีผลทันที)
//   submitStaffCheckins · loadStaffCheckinRoster — พนักงาน (ctx แบบ sell ctx) · ตรวจ QR วอเชอร์ (verifyBookVoucherQr) แล้วส่งรหัสการจองเข้า facade
// 🔴 ไม่ใช้คุกกี้ /app · ทุกฟังก์ชันไม่ throw (อินพุตทุกรูป ⇒ ผลที่มีรหัส) · โทเค็น/session ไม่เข้า log/ops/audit/outbox
// 🔴 จำกัดอัตราทุกคำขอฝั่งลิงก์: ถัง ChatRateBucket `trips:crew:<clientKey>` (fixed window 1 นาที) — นับก่อนถามฐาน ·
//    + ถังต่อลิงก์ `trips:crew:link:<crewLinkId>` หลังตรวจคุกกี้ผ่าน (MJ-3 มติรอบ 5) · ตัวนับล่ม ⇒ ปิด (RATE_LIMITED LIMITER_DOWN แบบ trips-public)
// 🔴 clientKey ต้องมาจาก bookRequestFromHeaders(...) ของ route เท่านั้น (ผู้ใช้กำหนดเองไม่ได้ · ไม่มีค่า ⇒ ปิด)
// 🔴 คุกกี้แยกต่อลิงก์ (MN-7): ชื่อ `trips_crew_<12 ตัวของ sha256(linkId)>` path `/crew/<shop>` — route อ่านทุกคุกกี้ที่ขึ้นต้น CREW_COOKIE_PREFIX แล้วส่งตัวของรอบที่เปิด
// 🔴 voucherDigest = sha256 hex ของ payload QR (เครื่องเทียบในเครื่องได้ · payload ดิบไม่ออก · MINOR 14) · ไม่มีชื่อโดเมนของแพลตฟอร์ม
// ─────────────────────────────────────────────────────────────
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import {
  crewLinkByToken,
  crewRecordCheckins,
  crewRoster,
  crewSessionOf,
  crewSubmitReport,
  loadCheckinRoster,
  recordCheckinEvents,
  type CheckinBatchValue,
  type CheckinRosterRow,
  type CrewReportValue,
  type CrewRosterVM,
  type StaffRosterVM,
} from "@/lib/modules/trips";
import { bookVoucherQrPayload, verifyBookVoucherQr } from "./trips-book";
import { resolveBookShop } from "./trips-public";

/** ≤ 100 ตามมติรอบ 2 ข้อ 7 — คำขอฝั่งลิงก์ต่อ clientKey ต่อนาที (แลก/รายชื่อ/ส่ง รวมกัน) */
export const CREW_RATE_PER_MIN = 60;
const RATE_WINDOW_MS = 60_000;
export const CREW_COOKIE = "trips_crew";
/** MN-7: คุกกี้ต่อลิงก์ = CREW_COOKIE_PREFIX + 12 ตัวแรกของ sha256(linkId) */
export const CREW_COOKIE_PREFIX = `${CREW_COOKIE}_`;
/** MJ-3: คำขอต่อลิงก์ต่อนาที (หลังตรวจคุกกี้ · ไม่ขึ้นกับ clientKey) */
export const CREW_LINK_RATE_PER_MIN = 120;
const LIMITER_DOWN_RETRY_SEC = 30;
const SECRET_MIN = 32;
const SESSION_RE = /^cs1\.([A-Za-z0-9_-]{1,128})\.([A-Za-z0-9_-]{43})$/;
const CLIENT_KEY_MAX = 200;
const CREW_HEADERS = { "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } as const;

type Locale = "th" | "en";
export type CrewOpts = { now?: Date; locale?: Locale };
export type CrewFail = { ok: false; code: string; message?: string; details?: Record<string, unknown>; retryAfterSec?: number; headers: Record<string, string> };
export type CrewCookie = { name: string; value: string; path: string; httpOnly: true; secure: true; sameSite: "lax"; expires: Date };
export type RedeemCrewValue = { ok: true; cookie: CrewCookie; headers: Record<string, string>; location: string };

const nowOf = (o?: CrewOpts): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const secretOf = (): string | null => {
  const s = process.env.SESSION_SECRET;
  return typeof s === "string" && s.length >= SECRET_MIN ? s : null;
};
const sessionMac = (secret: string, tenantId: string, linkId: string) => createHmac("sha256", secret).update(`trips.crew.session.v1:${tenantId}:${linkId}`).digest("base64url");
const fail = (code: string, extra: Partial<Omit<CrewFail, "ok" | "code" | "headers">> = {}): CrewFail => ({ ok: false, code, ...extra, headers: { ...CREW_HEADERS } });
const withHeaders = <T extends { ok: false }>(f: T): T & { headers: Record<string, string> } => ({ ...f, headers: { ...CREW_HEADERS } });
const crewPathOf = (slug: string) => `/crew/${encodeURIComponent(slug)}`;
const cookieNameOf = (linkId: string) => `${CREW_COOKIE_PREFIX}${sha256hex(linkId).slice(0, 12)}`;
/** ถังอัตรา · ตัวนับล่ม (count ไม่มา = fail-open ของ rate-limit-db) ⇒ ปิด */
async function bucket(key: string, limit: number, now: Date): Promise<CrewFail | null> {
  const v = await checkRateLimitDb(key, { limit, windowMs: RATE_WINDOW_MS }, now.getTime());
  if (v.ok && v.count === undefined) return fail("RATE_LIMITED", { retryAfterSec: LIMITER_DOWN_RETRY_SEC, details: { reason: "LIMITER_DOWN" } });
  return v.ok ? null : fail("RATE_LIMITED", { retryAfterSec: v.retryAfterSec ?? 60 });
}

/** ด่านอัตราของคีย์เครื่อง (นับทุกคำขอ · ฐานล่ม = ผ่านตามกติกาของ rate-limit-db) */
async function rateGate(clientKey: unknown, now: Date): Promise<CrewFail | null> {
  if (typeof clientKey !== "string" || !clientKey || clientKey.length > CLIENT_KEY_MAX || /[\u0000-\u001f\u007f]/.test(clientKey)) return fail("VALIDATION", { details: { fields: ["clientKey"] } });
  return bucket(`trips:crew:${clientKey}`, CREW_RATE_PER_MIN, now);
}
async function shopOf(shop: unknown): Promise<{ tenantId: string; slug: string } | null> {
  const r = await resolveBookShop(shop);
  return r.ok ? { tenantId: r.shop.tenantId, slug: r.shop.slug } : null;
}
/** คุกกี้ → (ร้าน, ลิงก์) · ลายเซ็นผูกร้าน (คุกกี้ของร้านอื่นใช้ไม่ได้) · ไม่มีกุญแจ ⇒ ปิด */
function linkIdOfSession(tenantId: string, session: unknown): string | null {
  const secret = secretOf();
  if (!secret || typeof session !== "string") return null;
  const m = SESSION_RE.exec(session);
  if (!m) return null;
  const linkId = m[1] ?? "";
  const want = Buffer.from(sessionMac(secret, tenantId, linkId));
  const got = Buffer.from(m[2] ?? "");
  return want.length === got.length && timingSafeEqual(want, got) ? linkId : null;
}
const digestOf = (tenantId: string, code: string): string | null => {
  const p = bookVoucherQrPayload(tenantId, code);
  return p ? sha256hex(p) : null;
};
type DigestRow = CheckinRosterRow & { voucherDigest: string | null };
const withDigests = <V extends { rows: CheckinRosterRow[] }>(tenantId: string, vm: V): Omit<V, "rows"> & { rows: DigestRow[] } => ({
  ...vm,
  rows: vm.rows.map((r) => ({ ...r, voucherDigest: digestOf(tenantId, r.code) })),
});
async function guard<T>(fn: () => Promise<T>): Promise<T | CrewFail> {
  try {
    return await fn();
  } catch {
    return fail("BUSY");
  }
}

// ═══════════════ ทางลิงก์ ═══════════════
/**
 * แลกโทเค็นเป็นคุกกี้ (MINOR 9 · SN-6): ok ⇒ cookie (httpOnly · path /crew/<shop> · หมดพร้อมลิงก์) + headers + location (ไม่มีโทเค็น)
 * โทเค็นผิด/ร้านอื่น ⇒ UNAUTHORIZED (reason INVALID) · หมดอายุ/เพิกถอน/รอบยกเลิก ⇒ LINK_GONE (reason EXPIRED|REVOKED|CANCELLED) · เกินอัตรา ⇒ RATE_LIMITED
 */
export async function redeemCrewLink(input: unknown, opts?: CrewOpts): Promise<RedeemCrewValue | CrewFail> {
  return guard(async () => {
    const now = nowOf(opts);
    const i = isRec(input) ? input : {};
    const rl = await rateGate(i.clientKey, now);
    if (rl) return rl;
    const secret = secretOf();
    const shop = await shopOf(i.shop);
    if (!shop || !secret) return fail("UNAUTHORIZED", { details: { reason: "INVALID" } });
    const s = await crewLinkByToken(shop.tenantId, i.token, now);
    if (!s.ok) return fail(s.reason === "INVALID" ? "UNAUTHORIZED" : "LINK_GONE", { details: { reason: s.reason } });
    const path = crewPathOf(shop.slug);
    const value = `cs1.${s.session.linkId}.${sessionMac(secret, shop.tenantId, s.session.linkId)}`;
    return { ok: true as const, cookie: { name: cookieNameOf(s.session.linkId), value, path, httpOnly: true as const, secure: true as const, sameSite: "lax" as const, expires: s.session.expiresAt }, headers: { ...CREW_HEADERS }, location: path };
  });
}
/** ด่านร่วมของคำขอที่ใช้คุกกี้: อัตรา → ร้าน → ลายเซ็น */
async function sessionGate(i: Record<string, unknown>, now: Date): Promise<{ tenantId: string; linkId: string } | CrewFail> {
  const rl = await rateGate(i.clientKey, now);
  if (rl) return rl;
  const shop = await shopOf(i.shop);
  if (!shop) return fail("UNAUTHORIZED", { details: { reason: "INVALID" } });
  const linkId = linkIdOfSession(shop.tenantId, i.session);
  if (!linkId) return fail("UNAUTHORIZED", { details: { reason: "INVALID" } });
  const lb = await bucket(`trips:crew:link:${linkId}`, CREW_LINK_RATE_PER_MIN, now); // MJ-3 ▸ ถังต่อลิงก์ (เปลี่ยน clientKey ไม่ช่วย) ◂
  if (lb) return lb;
  return { tenantId: shop.tenantId, linkId };
}
const isFail = (x: unknown): x is CrewFail => isRec(x) && x.ok === false;

export type CrewRosterWithDigest = CrewRosterVM | (Omit<Extract<CrewRosterVM, { role: "GUIDE" }>, "rows"> & { rows: DigestRow[] });
/** รายชื่อของผู้ถือลิงก์ (+ voucherDigest ต่อแถว) */
export async function loadCrewRoster(input: unknown, opts?: CrewOpts): Promise<{ ok: true; vm: CrewRosterWithDigest; headers: Record<string, string> } | CrewFail> {
  return guard(async () => {
    const now = nowOf(opts);
    const g = await sessionGate(isRec(input) ? input : {}, now);
    if (isFail(g)) return g;
    const r = await crewRoster(g.tenantId, g.linkId, { now, locale: opts?.locale });
    if (!r.ok) return withHeaders(r);
    // MJ-2 ▸ คนขับไม่ได้ voucherDigest (ไม่มีรหัสการจองในแถว) ◂
    const vm: CrewRosterWithDigest = r.vm.role === "GUIDE" ? withDigests(g.tenantId, r.vm) : r.vm;
    return { ok: true as const, vm, headers: { ...CREW_HEADERS } };
  });
}
/** เหตุการณ์เช็กอินของผู้ถือลิงก์ (รูปเดียวกับ SN-4 · QR ตรวจด้วยกุญแจของร้านนี้) */
export async function submitCrewCheckins(input: unknown, opts?: CrewOpts): Promise<({ ok: true; headers: Record<string, string> } & CheckinBatchValue) | CrewFail> {
  return guard(async () => {
    const now = nowOf(opts);
    const i = isRec(input) ? input : {};
    const g = await sessionGate(i, now);
    if (isFail(g)) return g;
    const r = await crewRecordCheckins(g.tenantId, g.linkId, { events: i.events }, { now, locale: opts?.locale, resolveQr: (qr) => verifyBookVoucherQr(g.tenantId, qr) });
    if (!r.ok) return withHeaders(r);
    return { ok: true as const, ...r.value, headers: { ...CREW_HEADERS } };
  });
}
/** บันทึกของไกด์ถึงร้าน (มติรอบ 3 D2) — { shop, session, clientKey, incident?, equipment? } */
export async function submitCrewReport(input: unknown, opts?: CrewOpts): Promise<{ ok: true; value: CrewReportValue; headers: Record<string, string> } | CrewFail> {
  return guard(async () => {
    const now = nowOf(opts);
    const i = isRec(input) ? input : {};
    const g = await sessionGate(i, now);
    if (isFail(g)) return g;
    const body: Record<string, unknown> = {};
    if (i.incident !== undefined) body.incident = i.incident;
    if (i.equipment !== undefined) body.equipment = i.equipment;
    const r = await crewSubmitReport(g.tenantId, g.linkId, body, { now, locale: opts?.locale });
    if (!r.ok) return withHeaders(r);
    return { ok: true as const, value: r.value, headers: { ...CREW_HEADERS } };
  });
}
/** สถานะลิงก์ของคุกกี้ (จอรอบ b ใช้ตอนเปิดหน้า: ใช้ได้/หมดอายุ/เพิกถอน/ยกเลิก) — ไม่แตะ lastUsedAt แต่นับโควตาอัตรา (NT-4) */
export async function crewLinkStatus(input: unknown, opts?: CrewOpts): Promise<{ ok: true; role: string; expiresAt: string } | CrewFail> {
  return guard(async () => {
    const now = nowOf(opts);
    const g = await sessionGate(isRec(input) ? input : {}, now);
    if (isFail(g)) return g;
    const s = await crewSessionOf(g.tenantId, g.linkId, now);
    if (!s.ok) return fail(s.reason === "INVALID" ? "UNAUTHORIZED" : "LINK_GONE", { details: { reason: s.reason } });
    return { ok: true as const, role: s.session.role, expiresAt: s.session.expiresAt.toISOString() };
  });
}

// ═══════════════ ทางพนักงาน ═══════════════
const tenantOfCtx = (ctx: unknown): string => (isRec(ctx) && typeof ctx.tenantId === "string" ? ctx.tenantId : "");
/** พนักงานส่งเหตุการณ์ (สแกน QR วอเชอร์หรือแตะชื่อ): QR ตรวจลายเซ็นของร้านใน ctx แล้วผูกรหัสการจอง · ผลรูปเดียวกับ recordCheckinEvents */
export async function submitStaffCheckins(ctx: unknown, input: unknown, _opts?: CrewOpts): Promise<{ ok: true; value: CheckinBatchValue } | { ok: false; code: string; message: string; details?: Record<string, unknown> }> {
  try {
    const tenantId = tenantOfCtx(ctx);
    return await recordCheckinEvents(ctx, input, { resolveQr: (qr) => (tenantId ? verifyBookVoucherQr(tenantId, qr) : null) });
  } catch {
    return { ok: false, code: "BUSY", message: "ระบบกำลังทำรายการอื่นอยู่ — ลองใหม่อีกครั้ง" };
  }
}
export type StaffRosterWithDigest = Omit<StaffRosterVM, "rows"> & { rows: DigestRow[] };
/** รายชื่อเช็กอินของพนักงาน + voucherDigest (มติรอบ 2 ข้อ ค · จอ /ops รอบ b) */
export async function loadStaffCheckinRoster(ctx: unknown, input: unknown): Promise<{ ok: true; vm: StaffRosterWithDigest } | { ok: false; code: string; message: string; details?: Record<string, unknown> }> {
  try {
    const r = await loadCheckinRoster(ctx, input);
    if (!r.ok) return r;
    return { ok: true, vm: withDigests(tenantOfCtx(ctx), r.vm) };
  } catch {
    return { ok: false, code: "BUSY", message: "ระบบกำลังทำรายการอื่นอยู่ — ลองใหม่อีกครั้ง" };
  }
}
