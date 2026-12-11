// ─────────────────────────────────────────────────────────────
// agency/agent-portal.ts — บริการฝั่งเอเจนซี่ของพอร์ทัลมือถือ · RUN TRIPS A2.1a (ใบสั่ง ledger/trips-briefs/A2.1.md §2–§6 + มติผู้คุม รอบ 1 D1–D6 m1–m12 · รอบ 2 ข้อ 1–11)
//   สรุปหน้าแรก · แค็ตตาล็อก · ที่ว่าง+ราคาต่อหัว · ดูราคา (3 ตัวเลข) · ถือ · จองแทนลูกค้า (ถือ → ยืนยัน) · ยืนยัน hold · ปล่อย · ถอนคำขอ · ผลลิงก์ของฉัน
//
// 🔴 ส่งออกทาง agency/agent-side.ts เท่านั้น · ผู้เรียก = platform/agent-auth.ts หลังประตูพอร์ทัล — PortalScope สร้างที่นั่นที่เดียว (ไม่รับ tenantId/agentAccountId จากคำขอ)
// 🔴 ฟังก์ชันฝั่งเอเจนซี่ที่ใช้ = ชุด …InScope เท่านั้น (D2) · ช่องทาง AGENT_PORTAL เสมอ (ไม่รับจากอินพุต · zod strict)
// 🔴 ไม่มีสูตรเงินใหม่: ราคา = quoteTripLine(ctx AGENT, บรรทัดเดียวกับ prepareAgencyConfirm) → threeNumbersOf (portal-core) · การยืนยันตัดสินที่แกนเดิม (PRICE_CHANGED/วงเงิน ใต้ล็อก)
// 🔴 D1: NET/MARKUP/มีราคาขายขั้นต่ำ ⇒ ปิดที่นี่ (quote bookable false · ถือ/จอง/ยืนยัน = VALIDATION NET_NOT_YET ก่อนถือ) · ร้านเก็บ ⇒ FORBIDDEN SHOP_COLLECTS_A18 ก่อนถือ (มติรอบ 2 ข้อ 6)
// 🔴 VM = รายการช่องอนุญาต (ไม่มี agentAccountId tenantId agentUserId identityId publicLeft priceSource priceTrace refId rateSource policySnapshot ต้นทุน · ไม่มีชื่อ/เบอร์ลูกค้า)
// 🔴 ถัง rate อ่าน (m2 · ค่าป้องกันระบบ): สมาชิก 600/ชม. แล้วบัญชี 2,000/ชม. (น้ำหนัก 1 ต่อคำขอ — น้ำหนักตามจำนวน quote = หนี้ มติรอบ 2 ข้อ 7)
// 🔴 บริการไม่ throw (guarded) · ตาราง tenant ผ่าน tenantDb เท่านั้น
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { resolveSettingsMany } from "@/lib/core/settings";
import type { PricedQuote } from "@/lib/modules/trips";
import { agencyFail, type AgencyFail } from "./accounts-core";
import { SELL_POLICY_KEYS } from "./allotment-core";
import { confirmAgentBookingInScope, confirmReplayInScope, failOfTrips, myMoneyInScope, type AgentConfirmResult } from "./agent-book";
import { myOpenStatementDue } from "./agent-money-statement";
import { agentAvailabilityInScope, cancelAgentRequestInScope, listMyHoldsInScope, placeAgentHoldInScope, releaseAgentHoldInScope } from "./agent-sell";
import {
  PORTAL_FORM_KEY_RE, PORTAL_SELL_ROLES, portalConfirmKey, portalHhmm, portalHoldKey, portalTextOf, seatsOf, threeNumbersOf, withHoldCause,
  type Numbers, type PortalFail, type PortalPaxType, type PortalScope, type PortalText,
} from "./portal-core";
import { agentLinkUrlOf } from "./links-vm";
import { installAgencyPricingPort } from "./rates";
import { SellAbort, departureFacts, guarded, halt, nowOf, parseIn, trips, ymdOf, type SlotFacts } from "./requests";
// TRIPS A2.2a ▸ การจองของฉัน · ผู้เดินทาง (AGENT) · วอเชอร์ · โลโก้ · ฟีด ◂
import { resolveSettings } from "@/lib/core/settings";
import { logOps } from "@/lib/core/ops";
import { deleteFileAsset, isPrivateFileUrl, uploadFile, type DeleteDeps, type UploadDeps } from "@/lib/storage/service";
import { sniffedAttachmentType } from "@/lib/storage/sniff";
import { agencyTx } from "./requests";
import { identityPublicByIds } from "./entry";
import {
  PORTAL_ALERTS_MAX,
  PORTAL_BOOKINGS_PAGE,
  PORTAL_LOGO_MAX_BYTES,
  PORTAL_LOGO_ROLES,
  PORTAL_LOGO_TYPES,
  decodePortalCursor,
  encodePortalCursor,
  portalAddDays,
  portalLogoTypeOf,
  paxLabelOf,
  portalAlertOf,
  portalBookingRowOf,
  portalRangeOk,
  portalVoucherVMOf,
  portalVoucherStateOf,
  type PortalAlert,
  type PortalBookingRow,
  type PortalVoucherContact,
  type PortalVoucherVM,
} from "./portal-core";

export type PortalOpts = { now?: Date };
/** ค่าป้องกันระบบของถังอ่าน (ใบ §4 · m2 · ชื่อถังตามข้อสอบ = สัญญา มติรอบ 2 ข้อ 7) */
export const PORTAL_READ_LIMITS = { perMemberPerHour: 600, perAccountPerHour: 2_000 } as const;
/** ค่าป้องกันระบบของถังเขียน (มติรอบ 3 ข้อ 1 · M1): แยกจากถังอ่าน · ไม่ตัดถังของแกนเดิม (agency:confirm/ถือ ยังนับต่อ) */
export const PORTAL_WRITE_LIMITS = { perMemberPerHour: 200, perAccountPerHour: 600 } as const;
const HOUR_MS = 3_600_000;
const CATALOG_PAGE = 20;
const PRICED_SLOTS_MAX = 20;
const ID = z.string().trim().min(1).max(128);
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PAX = z.array(z.strictObject({ paxTypeId: ID, qty: z.number().int().min(1).max(500) })).min(1).max(20);
const BOOKER = z.strictObject({ name: z.string().trim().min(1).max(120), phone: z.string().trim().min(1).max(40).optional(), email: z.string().trim().max(200).optional() });
const FORM_KEY = z.string().regex(PORTAL_FORM_KEY_RE);
const REMIT = z.number().int().min(0).max(2_147_483_647);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// ═══════════════ ตัวช่วย ═══════════════
/** ถังอ่าน: สมาชิกก่อน (พนักงานคนเดียวไม่ปิดพอร์ทัลทั้งบัญชี) แล้วบัญชี */
async function readGate(s: PortalScope, now: Date): Promise<void> {
  for (const [key, limit] of [
    [`agency:portal:read:${s.tenantId}:${s.agentAccountId}:${s.memberId}`, PORTAL_READ_LIMITS.perMemberPerHour],
    [`agency:portal:read:${s.tenantId}:${s.agentAccountId}`, PORTAL_READ_LIMITS.perAccountPerHour],
  ] as const) {
    const v = await checkRateLimitDb(key, { limit, windowMs: HOUR_MS }, now.getTime());
    if (!v.ok) throw new SellAbort(agencyFail("RATE_LIMITED", { retryAfterSec: Math.max(1, Math.ceil(v.retryAfterSec ?? 60)) }));
  }
}
/**
 * ถังเขียน (มติรอบ 3 ข้อ 1 · M1): ตัวห่อเขียนทั้ง 5 เรียกหลังตรวจบทบาท ก่อนแตะ id/ก่อนคิดราคา — สมาชิกก่อน แล้วบัญชี ·
 * คำขอที่ถูกปฏิเสธใช้แค่คิวรีของถัง (ไม่แตะตารางสินค้า/รอบ/ราคา/การจอง/สมุด)
 */
async function writeGate(s: PortalScope, now: Date): Promise<void> {
  for (const [key, limit] of [
    [`agency:portal:write:${s.tenantId}:${s.agentAccountId}:${s.memberId}`, PORTAL_WRITE_LIMITS.perMemberPerHour],
    [`agency:portal:write:${s.tenantId}:${s.agentAccountId}`, PORTAL_WRITE_LIMITS.perAccountPerHour],
  ] as const) {
    const v = await checkRateLimitDb(key, { limit, windowMs: HOUR_MS }, now.getTime());
    if (!v.ok) throw new SellAbort(agencyFail("RATE_LIMITED", { retryAfterSec: Math.max(1, Math.ceil(v.retryAfterSec ?? 60)) }));
  }
}
const sellRoleOrStop = (s: PortalScope): void => {
  if (!PORTAL_SELL_ROLES.has(s.role)) halt("FORBIDDEN"); // ตาราง §3: ACCOUNTING ถือ/ยืนยัน/ปล่อยไม่ได้ (ก่อนแตะ id ใด ⇒ ไม่เผยว่ามีรายการ)
};
/** ctx ผู้กระทำ AGENT ของ trips — ช่องทาง AGENT_PORTAL เสมอ */
const agentCtxOf = (s: PortalScope, unitId: string, now: Date) => ({ tenantId: s.tenantId, unitId, channel: "AGENT_PORTAL" as const, actor: { kind: "AGENT" as const, agentAccountId: s.agentAccountId, agentUserId: s.agentUserId }, now, locale: "th" as const });
async function accountOf(s: PortalScope): Promise<{ unitIds: string[]; tierId: string | null }> {
  const a = await tenantDb({ tenantId: s.tenantId }).agentAccount.findFirst({ where: { id: s.agentAccountId, tenantId: s.tenantId }, select: { unitIds: true, tierId: true } });
  return a ?? halt("NOT_FOUND");
}
/** รอบของร้านในขอบเขต + หน่วยที่บัญชีรับ (agentAccountAdmits · ด่านหน่วยก่อนบทบาท) — อื่น ⇒ NOT_FOUND ข้อความเดียวกับไม่มีจริง */
async function slotIn(s: PortalScope, departureId: string): Promise<SlotFacts> {
  const d = await departureFacts(tenantDb({ tenantId: s.tenantId }), s.tenantId, departureId);
  if (!d) return halt("NOT_FOUND");
  const acc = await accountOf(s);
  if (!(await trips()).agentAccountAdmits({ status: "ACTIVE", unitIds: acc.unitIds }, d.unitId)) return halt("NOT_FOUND");
  return d;
}
/** ใบเสนอราคาของเอเจนซี่ — บรรทัดเดียวกับ prepareAgencyConfirm ทุกช่อง (D3: productKind unitId productId slotId optionId pax extras []) */
async function quoteOf(s: PortalScope, d: SlotFacts, pax: { paxTypeId: string; qty: number }[], now: Date): Promise<PricedQuote> {
  await installAgencyPricingPort();
  const t = await trips();
  const r = await t.quoteTripLine(agentCtxOf(s, d.unitId, now), { productKind: "TRIP", unitId: d.unitId, productId: d.productId, slotId: d.id, ...(d.optionId ? { optionId: d.optionId } : {}), pax, extras: [] });
  if (!r.ok) throw new SellAbort(failOfTrips(r.code, r.details, r.messageTh));
  return r.value;
}
/** ประเภทผู้เดินทางแรกที่นับที่นั่ง (ผู้ใหญ่) ของสินค้า — ราคาต่อหัว (ข) · จำนวนที่ถือ */
async function adultPaxTypeOf(s: PortalScope, d: { unitId: string; productId: string }): Promise<string | null> {
  const r = await tenantDb({ tenantId: s.tenantId, unitId: d.unitId }).$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripPaxType" WHERE "tenantId" = ${s.tenantId} AND "productId" = ${d.productId} AND "active" AND "countsCapacity" ORDER BY "sortOrder", "id" LIMIT 1`;
  return r[0]?.id ?? null;
}
/** D1 · มติรอบ 2 ข้อ 5–6: ปิดก่อนถือ (ไม่มี hold ค้าง) */
async function blockOrStop(n: Numbers): Promise<void> {
  if (n.blockReason === null) return;
  if (n.blockReason === "NET_NOT_YET") halt("VALIDATION", "NET_NOT_YET");
  if (n.blockReason === "PRICE_INVALID") halt("BAD_STATE", "PRICE_INVALID"); // m5: ราคาเสีย ⇒ ไม่ถือ
  const t = await trips();
  throw new SellAbort(failOfTrips("FORBIDDEN", { reason: n.blockReason }, t.tripsFailTextOf("FORBIDDEN", { reason: n.blockReason })));
}
const tooMany = (input: unknown, allowed: readonly string[]): boolean => isRec(input) && Object.keys(input).some((k) => !allowed.includes(k));
/** งานเสริมหลังจอ b ▸ วันที่ (date/timestamp ของฐาน) ⇒ "YYYY-MM-DD" · ISO */
const ymdOfDb = (v: unknown): string | null => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v.slice(0, 10) : null);
const isoOfDb = (v: unknown): string | null => (v instanceof Date && Number.isFinite(v.getTime()) ? v.toISOString() : null);
/** เวลาออกเป็นเวลาร้าน "HH:mm" (เขตเวลาของหน่วย) */
async function startTimeOf(tz: string, v: unknown): Promise<string | null> {
  if (!(v instanceof Date) || !Number.isFinite(v.getTime())) return null;
  return portalHhmm((await trips()).utcToLocal(tz, v).minutes);
}
const tzOfSettings = async (settings: unknown): Promise<string> => (await trips()).normalizeTimezone(isRec(settings) ? settings.timezone : null);
/** ต้นทางแอป (APP_URL → NEXT_PUBLIC_APP_URL · กติกาเดียวกับจอลิงก์ของร้าน A1.8b · ไม่อ่าน Host · ไม่ฝังโดเมน) · ไม่มี ⇒ "" (agentLinkUrlOf คืน null) */
function appOriginOf(): string {
  for (const raw of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const u = new URL(raw.trim());
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch {
      /* ค่าเพี้ยน — ลองตัวถัดไป */
    }
  }
  return "";
}

// ═══════════════ สรุปหน้าแรก (§6 · ก) ═══════════════
const HOME_IN = z.strictObject({ period: z.enum(["MONTH", "YEAR"]).optional() });
/** งานเสริมหลังจอ b: title/localDate/startsAt/startTime ของรอบ (เวลาร้าน "HH:mm") — รอบหาไม่พบ ⇒ null */
export type PortalTodo = {
  holdId: string; requestId: string | null; requestStatus: string | null; departureId: string; purpose: string; qty: number; expiresAt: string;
  title: PortalText | null; localDate: string | null; startsAt: string | null; startTime: string | null;
};
/** แถว "เดินทางเร็ว ๆ นี้" · งานเสริมหลังจอ b: title/localDate/startsAt/startTime */
export type PortalUpcoming = { code: string; travelDate: string; pax: number; status: string; title: PortalText | null; localDate: string | null; startsAt: string | null; startTime: string | null };
/**
 * ยอดขาย/คอมฯ (ตัวอ่าน trips ตามวันจอง · SALES = ของตัวเอง D6) · เงิน (myMoneyInScope · SALES เห็นแค่จองต่อได้อีก m12 · ครบกำหนดจากใบแจ้งยอดที่เปิด OQ-A21-9) ·
 * ต้องทำ (hold ACTIVE ของบัญชี · ACCOUNTING = null) · เดินทางเร็ว ๆ นี้ (≤ 10 · ACCOUNTING = null)
 */
export async function portalHomeOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalHome", s.tenantId, async () => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(HOME_IN, input ?? {});
    const t = await trips();
    const mine = s.role === "SALES" ? s.agentUserId : null;
    const sum = await t.agentSalesOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: mine, now, period: i.period ?? "MONTH" });
    if (!sum) return halt("NOT_FOUND");
    const mm = await myMoneyInScope(s, undefined, { now });
    let money: Record<string, unknown> | null = null;
    if (mm.ok) {
      if (s.role === "SALES") money = { method: mm.method, creditLeftSatang: mm.creditLeftSatang };
      else {
        const due = mm.method === "CREDIT" ? await myOpenStatementDue({ tenantId: s.tenantId, agentAccountId: s.agentAccountId }, { now }) : null;
        money = {
          method: mm.method, creditLimitSatang: mm.creditLimitSatang, creditLeftSatang: mm.creditLeftSatang, balanceSatang: mm.balanceSatang, overdue: mm.overdue,
          dueDate: due && due.ok ? due.dueDate : null, statementOutstandingSatang: due && due.ok ? due.outstandingSatang : null, statementComplete: due && due.ok ? due.complete : null,
        };
      }
    }
    let todo: PortalTodo[] | null = null;
    let upcoming: PortalUpcoming[] | null = null;
    if (s.role !== "ACCOUNTING") {
      const h = await listMyHoldsInScope(s, { now });
      if (!h.ok) return h;
      const dep = await todoDeparturesOf(s, h.items.map((x) => x.departureId)); // งานเสริมหลังจอ b: +1 คิวรีเมื่อมีรายการ (ไม่ต่อแถว)
      todo = h.items.map((x) => {
        const d = dep.get(x.departureId);
        return {
          holdId: x.holdId, requestId: x.requestId, requestStatus: x.requestStatus, departureId: x.departureId, purpose: x.purpose, qty: x.qtyPublic + x.qtyAllot, expiresAt: x.expiresAt,
          title: d?.title ?? null, localDate: d?.localDate ?? null, startsAt: d?.startsAt ?? null, startTime: d?.startTime ?? null,
        };
      });
      upcoming = ((await t.agentUpcomingOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: mine, now })) ?? []).map((u) => ({
        code: u.code, travelDate: u.travelDate, pax: u.pax, status: u.status, title: u.title, localDate: u.localDate, startsAt: u.startsAt, startTime: u.startTime,
      }));
    }
    return {
      ok: true as const,
      period: { kind: i.period ?? "MONTH", fromYmd: sum.fromYmd, toYmd: sum.toYmd },
      sales: { bookings: sum.bookings, pax: sum.pax, saleSatang: sum.saleSatang },
      commission: { nettedSatang: sum.nettedSatang, linkSatang: sum.linkSatang, travelledSatang: sum.travelledSatang },
      money,
      todo,
      upcoming,
    };
  });
}

/** รอบของรายการ "ต้องทำ" (hold ของบัญชีในขอบเขต — รอบมาจาก listMyHoldsInScope) ⇒ ชื่อทริป · วัน · เวลาออกตามเขตเวลาของหน่วย · คิวรีเดียว */
async function todoDeparturesOf(s: PortalScope, ids: string[]): Promise<Map<string, { title: PortalText; localDate: string | null; startsAt: string | null; startTime: string | null }>> {
  const out = new Map<string, { title: PortalText; localDate: string | null; startsAt: string | null; startTime: string | null }>();
  const uniq = [...new Set(ids)];
  if (!uniq.length) return out;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ id: string; localDate: unknown; startsAt: unknown; title: unknown; settings: unknown }[]>`
    SELECT d."id", d."localDate", d."startsAt", p."title", u."settings" FROM "TripDeparture" d
      JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
      LEFT JOIN "BusinessUnit" u ON u."id" = d."unitId" AND u."tenantId" = d."tenantId"
    WHERE d."tenantId" = ${s.tenantId} AND d."id" = ANY(${uniq}::text[])`;
  for (const r of rows) {
    out.set(r.id, { title: portalTextOf(r.title), localDate: ymdOfDb(r.localDate), startsAt: isoOfDb(r.startsAt), startTime: await startTimeOf(await tzOfSettings(r.settings), r.startsAt) });
  }
  return out;
}

// ═══════════════ แค็ตตาล็อก (§4) ═══════════════
const CATALOG_IN = z.strictObject({ cursor: z.string().regex(ID_RE).optional() });
export type PortalCatalogItem = { productId: string; title: { th: string; en: string }; productType: string; requestFirst: boolean };
/** สินค้า ACTIVE สกุล THB ที่ไม่ใช่ Liveaboard (OQ-A21-4) ในหน่วย TRIPS ที่บัญชีรับ (unitIds ว่าง = ทุกหน่วย) · หน้าละ 20 (cursor = รหัสสินค้าสุดท้าย) · ไม่มีราคา · ป้ายต้องขอก่อน */
export async function portalCatalogOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalCatalog", s.tenantId, async () => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(CATALOG_IN, input ?? {});
    const acc = await accountOf(s);
    const t = await trips();
    const cur = i.cursor ?? null;
    const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ id: string; unitId: string; title: unknown; productType: string }[]>`
      SELECT p."id", p."unitId", p."title", p."productType"::text AS "productType" FROM "TripProduct" p
        JOIN "BusinessUnit" u ON u."id" = p."unitId" AND u."tenantId" = p."tenantId" AND u."type" = 'TRIPS' AND u."status" = 'ACTIVE'
      WHERE p."tenantId" = ${s.tenantId} AND p."status" = 'ACTIVE' AND p."productType" <> 'LIVEABOARD' AND p."currency" = 'THB'
        AND (cardinality(${acc.unitIds}::text[]) = 0 OR p."unitId" = ANY(${acc.unitIds}::text[]))
        AND (${cur === null}::boolean OR p."id" > ${cur ?? ""})
      ORDER BY p."id" LIMIT ${CATALOG_PAGE + 1}`;
    const page = rows.filter((r) => t.agentAccountAdmits({ status: "ACTIVE", unitIds: acc.unitIds }, r.unitId)).slice(0, CATALOG_PAGE);
    const nextCursor = rows.length > CATALOG_PAGE && page.length ? page[page.length - 1].id : null;
    const rf = await requestFirstOf(s, acc, page, now);
    const label = (v: unknown, k: "th" | "en"): string => (isRec(v) && typeof v[k] === "string" ? (v[k] as string) : isRec(v) && typeof v.th === "string" ? (v.th as string) : "");
    const items: PortalCatalogItem[] = page.map((r) => ({ productId: r.id, title: { th: label(r.title, "th"), en: label(r.title, "en") }, productType: r.productType, requestFirst: rf.get(r.id) === true }));
    return { ok: true as const, items, nextCursor };
  });
}
/** ป้าย "ต้องขอก่อน" ต่อสินค้า (ป้ายเท่านั้น · ความจริงตัดสินตอนถือ): แม่แบบที่เปิดอยู่ของบัญชี (ตัวแรก) ชนะค่าตั้ง A19 ณ {หน่วย สินค้า ระดับ เอเจนซี่} */
async function requestFirstOf(s: PortalScope, acc: { tierId: string | null }, page: { id: string; unitId: string }[], now: Date): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>();
  if (!page.length) return out;
  const key = SELL_POLICY_KEYS.requestFirst;
  const per = await resolveSettingsMany({ tenantId: s.tenantId }, [key], page.map((p) => ({ unitId: p.unitId, productId: p.id, agentId: s.agentAccountId, ...(acc.tierId ? { agentTierId: acc.tierId } : {}) })), now);
  const blocks = await tenantDb({ tenantId: s.tenantId }).agentAllotmentBlock.findMany({
    where: { tenantId: s.tenantId, agentAccountId: s.agentAccountId, productKind: "TRIP", productId: { in: page.map((p) => p.id) }, active: true, requestFirst: { not: null } },
    select: { productId: true, requestFirst: true },
    orderBy: { id: "asc" },
  });
  page.forEach((p, k) => {
    const b = blocks.find((x) => x.productId === p.id);
    out.set(p.id, b ? b.requestFirst === true : per[k]?.[key]?.value === true);
  });
  return out;
}

// ═══════════════ ที่ว่าง + ราคาต่อหัว (§4 · ข) ═══════════════
const AVAIL_IN = z.strictObject({ productId: ID, from: YMD, to: YMD, date: YMD });
const AVAIL_MAX_DAYS = 14;
const ymdMs = (v: string): number => Date.UTC(Number(v.slice(0, 4)), Number(v.slice(5, 7)) - 1, Number(v.slice(8, 10)));
const realYmd = (v: string): boolean => new Date(ymdMs(v)).toISOString().slice(0, 10) === v;
/** m6: วันจริง · from ≤ to · ช่วง ≤ 14 วัน (นับรวมทั้งสองปลาย) · date ∈ [from, to] */
const availRangeOk = (i: { from: string; to: string; date: string }): boolean =>
  realYmd(i.from) && realYmd(i.to) && realYmd(i.date) && i.from <= i.to && (ymdMs(i.to) - ymdMs(i.from)) / 86_400_000 + 1 <= AVAIL_MAX_DAYS && i.date >= i.from && i.date <= i.to;
/** งานเสริมหลังจอ b: startsAt (ISO) + startTime (เวลาร้าน "HH:mm" ตาม tz ของผล) — แยกหลายรอบในวันเดียว */
export type PortalSlot = {
  slotId: string; localDate: string; agentLeft: number; allotLeft: number; releaseAt: string | null; requestFirst: boolean; saleBlock: string | null; perAdult: Numbers | null;
  startsAt: string | null; startTime: string | null;
};
/** ผลระดับบน: items (เดิม) + tz (เขตเวลาของหน่วยของสินค้า) + paxTypes (ประเภทที่ขายได้ · ลำดับของร้าน) — งานเสริมหลังจอ b */
export type PortalAvailability = { ok: true; items: PortalSlot[]; tz: string; paxTypes: PortalPaxType[] };
/** เขตเวลาของหน่วย + ประเภทผู้เดินทาง active ของสินค้า (เรียง sortOrder, id — ลำดับเดียวกับ adultPaxTypeOf) · คิวรีเดียว */
async function productMetaOf(s: PortalScope, productId: string): Promise<{ tz: string; paxTypes: PortalPaxType[] }> {
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ settings: unknown; id: string | null; label: unknown; ageMin: number | null; ageMax: number | null; countsCapacity: boolean | null }[]>`
    SELECT u."settings", t."id", t."label", t."ageMin", t."ageMax", t."countsCapacity" FROM "TripProduct" p
      LEFT JOIN "BusinessUnit" u ON u."id" = p."unitId" AND u."tenantId" = p."tenantId"
      LEFT JOIN "TripPaxType" t ON t."productId" = p."id" AND t."tenantId" = p."tenantId" AND t."active"
    WHERE p."tenantId" = ${s.tenantId} AND p."id" = ${productId}
    ORDER BY t."sortOrder", t."id"`;
  const tz = await tzOfSettings(rows[0]?.settings);
  const paxTypes: PortalPaxType[] = rows
    .filter((r): r is typeof r & { id: string } => typeof r.id === "string")
    .map((r) => ({ paxTypeId: r.id, label: portalTextOf(r.label), countsCapacity: r.countsCapacity === true, minAge: typeof r.ageMin === "number" ? r.ageMin : null, maxAge: typeof r.ageMax === "number" ? r.ageMax : null }));
  return { tz, paxTypes };
}
/** agentAvailabilityInScope (ช่วง ≤ 14 วัน · ไม่มี publicLeft) + ราคา 1 ผู้ใหญ่ของรอบในวันที่เลือก (≤ 20 quote · ไม่แคช · m3 ราคาสำหรับ 1 ผู้ใหญ่ ห้ามคูณ) */
export async function portalAvailabilityOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalAvailability", s.tenantId, async () => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(AVAIL_IN, input);
    if (!availRangeOk(i)) return halt("VALIDATION", "BAD_INPUT");
    const av = await agentAvailabilityInScope(s, { productId: i.productId, from: i.from, to: i.to }, { now });
    if (!av.ok) return av;
    const meta = await productMetaOf(s, i.productId); // งานเสริมหลังจอ b: tz + paxTypes (แทนคิวรีหาผู้ใหญ่เดิม — ผลเดียวกัน)
    const ymd = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : "");
    const pick = av.items.filter((x) => ymd(x.localDate) === i.date && !x.saleBlock).slice(0, PRICED_SLOTS_MAX);
    const per = new Map<string, Numbers>();
    const starts = new Map<string, unknown>();
    if (av.items.length) {
      // งานเสริมหลังจอ b: คิวรีรอบเดิมขยายเป็นทุกรอบของช่วง (เพื่อ startsAt) · ราคายังคิดเฉพาะรอบที่เลือก (pick) เหมือนเดิม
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
            if (!(e instanceof SellAbort)) throw e; // ราคาไม่ได้ ⇒ perAdult null (ปุ่มจองตัดสินที่ portalQuote)
          }
        }
      }
    }
    const items: PortalSlot[] = [];
    for (const x of av.items) {
      items.push({
        slotId: x.slotId, localDate: ymd(x.localDate), agentLeft: x.agentLeft, allotLeft: x.allotLeft, releaseAt: x.releaseAt, requestFirst: x.requestFirst, saleBlock: x.saleBlock, perAdult: per.get(x.slotId) ?? null,
        startsAt: isoOfDb(starts.get(x.slotId)), startTime: await startTimeOf(meta.tz, starts.get(x.slotId)),
      });
    }
    const out: PortalAvailability = { ok: true as const, items, tz: meta.tz, paxTypes: meta.paxTypes };
    return out;
  });
}

// ═══════════════ ดูราคา (§2 · ค · D4: ไม่ถือ ไม่เขียนฐาน) ═══════════════
const QUOTE_IN = z.strictObject({ departureId: ID, pax: PAX });
/** m9: รอบต้องอยู่ในที่ว่างของเอเจนซี่และขายได้ (saleBlock null) · วงเงิน = หน่วยของรอบ (m11) · expectedRemitSatang = ยอดส่งร้านของ quote นี้ (ส่งต่อให้ portalBook) */
export async function portalQuoteOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalQuote", s.tenantId, async () => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(QUOTE_IN, input);
    const d = await slotIn(s, i.departureId);
    const day = ymdOf(d.localDate);
    const av = await agentAvailabilityInScope(s, { productId: d.productId, from: day, to: day }, { now });
    if (!av.ok) return av;
    const slot = av.items.find((x) => x.slotId === d.id);
    if (!slot) return halt("NOT_FOUND");
    if (slot.saleBlock) return halt("BAD_STATE", slot.saleBlock);
    const q = await quoteOf(s, d, i.pax, now);
    const mm = await myMoneyInScope(s, { unitId: d.unitId }, { now });
    const n = threeNumbersOf(q, mm.ok ? mm : null);
    // m7: canSell แยกจาก bookable — ACCOUNTING ดูราคาได้แต่ถือ/จองไม่ได้ (ตาราง §3)
    return { ok: true as const, numbers: n, expectedRemitSatang: n.remitToShopSatang, bookable: n.bookable, blockReason: n.blockReason, canSell: PORTAL_SELL_ROLES.has(s.role), requestFirst: slot.requestFirst, agentLeft: slot.agentLeft };
  });
}

// ═══════════════ ถือที่อย่างเดียว (A16 · "ถือที่ N ชม.") ═══════════════
const HOLD_IN = z.strictObject({ departureId: ID, qty: z.number().int().min(1).max(50), formKey: FORM_KEY });
export type PortalHoldResult = { ok: true; holdId: string; status: string; expiresAt: string; requestId?: string };
/** บทบาทขาย → รอบในขอบเขต → ปิด NET/ร้านเก็บก่อนถือ (มติรอบ 2 ข้อ 5) → placeAgentHoldInScope คีย์ pbh_<คีย์ฟอร์ม> */
export async function portalHoldOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalHold", s.tenantId, async (): Promise<PortalHoldResult | PortalFail> => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    const i = parseIn(HOLD_IN, input);
    const d = await slotIn(s, i.departureId);
    const adult = await adultPaxTypeOf(s, d);
    if (!adult) return halt("NOT_FOUND");
    await blockOrStop(threeNumbersOf(await quoteOf(s, d, [{ paxTypeId: adult, qty: i.qty }], now), null));
    const h = await placeAgentHoldInScope(s, { departureId: d.id, qty: i.qty, idempotencyKey: portalHoldKey(i.formKey) }, { now });
    if (!h.ok) return withHoldCause(h); // งานเสริมหลังจอ b: + cause (code/reason/message เดิม)
    return { ok: true as const, holdId: h.holdId, status: h.status, expiresAt: h.expiresAt, ...(h.requestId ? { requestId: h.requestId } : {}) };
  });
}

// ═══════════════ จองแทนลูกค้า (§5 · D4: ถือ → ยืนยัน ในคำขอเดียว) ═══════════════
const BOOK_IN = z.strictObject({ departureId: ID, pax: PAX, booker: BOOKER, agentRef: z.string().trim().min(1).max(64).optional(), expectedRemitSatang: REMIT, formKey: FORM_KEY });
export type PortalBookResult = {
  ok: true; status: "CONFIRMED" | "HOLD" | "REQUESTED"; holdId: string; requestId?: string; bookingId?: string; code?: string; remitSatang?: number; creditLeftSatang?: number | null; warning?: string | null; duplicated: boolean;
};
const bookOk = (holdId: string, c: AgentConfirmResult): PortalBookResult => ({
  ok: true, status: c.status, holdId, bookingId: c.bookingId, code: c.code, remitSatang: c.remitSatang, creditLeftSatang: c.creditLeftSatang, warning: c.warning, duplicated: c.duplicated,
});
type BookIn = z.infer<typeof BOOK_IN>;
/**
 * m1 (มติรอบ 3 ข้อ 3 · รอบ 4): ผลเดิมของคีย์ฟอร์ม — hold คีย์ pbh_<คีย์> ของบัญชีในขอบเขต + รอบเดียวกัน (departureId) · ไม่ตรวจหน่วยที่บัญชียังรับ (หน่วยถูกเอาออกภายหลังยังได้ผลเดิม) ·
 * แล้ว confirmReplayInScope (agent-book → agencyConfirmReplayOf · อ่านอย่างเดียว · ตะกร้า ag:<บัญชี>:pbc_<คีย์> · แฮชคำขอตรงทุกช่อง: holdId pax booker agentRef ยอดส่งร้าน) ⇒ ผล duplicated ·
 * ไม่พบ/แฮชต่าง/ยังไม่มีการจอง ⇒ null (ไปทางปกติ — ไม่คืนผลของคำขออื่น · ทางปกติตัดสินคีย์ชนตามเดิม)
 */
async function priorBookOf(s: PortalScope, i: BookIn, now: Date): Promise<PortalBookResult | null> {
  const t = await trips();
  const key = t.idemKeyFor({ kind: "AGENT", agentAccountId: s.agentAccountId, agentUserId: s.agentUserId }, portalHoldKey(i.formKey));
  const h = (await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ id: string; unitId: string }[]>`
    SELECT "id", "unitId" FROM "TripHold" WHERE "tenantId" = ${s.tenantId} AND "agentAccountId" = ${s.agentAccountId} AND "idempotencyKey" = ${key} AND "departureId" = ${i.departureId}`)[0];
  if (!h) return null; // มติผู้คุมรอบ 4 (M-6c): ไม่ใช้การรับหน่วย "ปัจจุบัน" ของบัญชีเป็นเงื่อนไขผลเดิม — การจองนี้เป็นของบัญชีอยู่แล้ว · ทางปกติยังผ่านด่านหน่วยของ slotIn
  const c = await confirmReplayInScope(s, h.unitId, {
    holdId: h.id, pax: i.pax, booker: i.booker, ...(i.agentRef ? { agentRef: i.agentRef } : {}), expectedRemitSatang: i.expectedRemitSatang, idempotencyKey: portalConfirmKey(i.formKey),
  }, { now });
  return c ? bookOk(h.id, c) : null;
}
/**
 * บทบาทขาย → ถังเขียน → ผลเดิมของคีย์ฟอร์ม (m1) → รอบในขอบเขต → quote (ปิด NET/ร้านเก็บก่อนถือ) → placeAgentHoldInScope (pbh_<คีย์ฟอร์ม>) → REQUESTED ⇒ หยุด "ส่งคำขอแล้ว" ·
 * อื่น ⇒ confirmAgentBookingInScope (pbc_<คีย์ฟอร์ม> · expectedRemitSatang จากจอ — แกนตัดสิน PRICE_CHANGED/วงเงินใต้ล็อก) · ยืนยันล้ม ⇒ ผลพลาด + holdId (hold คงอยู่ · OQ-A21-3)
 */
export async function portalBookOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalBook", s.tenantId, async (): Promise<PortalBookResult | PortalFail> => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    const i = parseIn(BOOK_IN, input);
    const prior = await priorBookOf(s, i, now); // m1: ผลเดิมของคีย์ฟอร์มก่อน slot/quote/ตัวปิด
    if (prior) return prior;
    const d = await slotIn(s, i.departureId);
    const q = await quoteOf(s, d, i.pax, now);
    await blockOrStop(threeNumbersOf(q, null));
    const qty = seatsOf(q);
    if (qty < 1) return halt("VALIDATION", "BAD_INPUT");
    const h = await placeAgentHoldInScope(s, { departureId: d.id, qty, idempotencyKey: portalHoldKey(i.formKey) }, { now });
    if (!h.ok) return withHoldCause(h); // งานเสริมหลังจอ b: + cause (code/reason/message เดิม)
    if (h.status === "REQUESTED") return { ok: true as const, status: "REQUESTED" as const, holdId: h.holdId, ...(h.requestId ? { requestId: h.requestId } : {}), duplicated: false };
    const c = await confirmAgentBookingInScope(s, { holdId: h.holdId, pax: i.pax, booker: i.booker, ...(i.agentRef ? { agentRef: i.agentRef } : {}), expectedRemitSatang: i.expectedRemitSatang, idempotencyKey: portalConfirmKey(i.formKey) }, { now });
    if (!c.ok) return { ...c, holdId: h.holdId };
    return bookOk(h.holdId, c);
  });
}
/**
 * D5: ทางคืน "ผลเดิม" อย่างเดียว เมื่อประตูไม่ผ่านเพราะบัญชีไม่ ACTIVE แล้ว (ขอบเขตจาก agent-auth: บัญชีของตัวตนที่ร้านนั้น สถานะใดก็ได้ + สมาชิก active) —
 * hold ของคีย์ฟอร์มนี้ + การยืนยันซ้ำคีย์เดิมที่สำเร็จแล้ว ⇒ ผลเดิม (duplicated) · อื่นทุกแบบ ⇒ NOT_FOUND ข้อความเดียวกับประตู (ไม่ถือ ไม่ยืนยันใหม่)
 */
export async function portalBookReplayOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalBookReplay", s.tenantId, async (): Promise<PortalBookResult | AgencyFail> => {
    const nf = agencyFail("NOT_FOUND");
    if (!PORTAL_SELL_ROLES.has(s.role)) return nf;
    const p = BOOK_IN.safeParse(input);
    if (!p.success) return nf;
    const i = p.data;
    const t = await trips();
    const key = t.idemKeyFor({ kind: "AGENT", agentAccountId: s.agentAccountId, agentUserId: s.agentUserId }, portalHoldKey(i.formKey));
    const h = (await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "TripHold" WHERE "tenantId" = ${s.tenantId} AND "agentAccountId" = ${s.agentAccountId} AND "idempotencyKey" = ${key} AND "departureId" = ${i.departureId}`)[0];
    if (!h) return nf;
    const c = await confirmAgentBookingInScope(s, { holdId: h.id, pax: i.pax, booker: i.booker, ...(i.agentRef ? { agentRef: i.agentRef } : {}), expectedRemitSatang: i.expectedRemitSatang, idempotencyKey: portalConfirmKey(i.formKey) }, { now: nowOf(opts) });
    return c.ok && c.duplicated ? bookOk(h.id, c) : nf;
  });
}

// ═══════════════ ยืนยัน hold ที่ถือไว้ (จาก "ต้องทำ") ═══════════════
const CONFIRM_IN = z.strictObject({ holdId: ID, pax: PAX, booker: BOOKER, agentRef: z.string().trim().min(1).max(64).optional(), expectedRemitSatang: REMIT, formKey: FORM_KEY });
/** บทบาทขาย → hold ของบัญชีในขอบเขต (ร้าน/บัญชีอื่น = NOT_FOUND) → รอบในหน่วยที่รับ → ปิด NET/ร้านเก็บ → confirmAgentBookingInScope (pbc_<คีย์ฟอร์ม>) */
export async function portalConfirmOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalConfirm", s.tenantId, async (): Promise<AgentConfirmResult | PortalFail> => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    const i = parseIn(CONFIRM_IN, input);
    const h = (await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ departureId: string }[]>`
      SELECT "departureId" FROM "TripHold" WHERE "tenantId" = ${s.tenantId} AND "id" = ${i.holdId} AND "agentAccountId" = ${s.agentAccountId}`)[0];
    if (!h) return halt("NOT_FOUND");
    const d = await slotIn(s, h.departureId);
    await blockOrStop(threeNumbersOf(await quoteOf(s, d, i.pax, now), null));
    return confirmAgentBookingInScope(s, { holdId: i.holdId, pax: i.pax, booker: i.booker, ...(i.agentRef ? { agentRef: i.agentRef } : {}), expectedRemitSatang: i.expectedRemitSatang, idempotencyKey: portalConfirmKey(i.formKey) }, { now });
  });
}

// ═══════════════ ปล่อย · ถอนคำขอ ═══════════════
export async function portalReleaseOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalRelease", s.tenantId, async () => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    if (tooMany(input, ["holdId"])) return halt("VALIDATION", "BAD_INPUT");
    return releaseAgentHoldInScope(s, input, { now });
  });
}
export async function portalCancelRequestOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalCancelRequest", s.tenantId, async () => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    if (tooMany(input, ["requestId"])) return halt("VALIDATION", "BAD_INPUT");
    return cancelAgentRequestInScope(s, input, { now });
  });
}

// ═══════════════ ผลลิงก์ของฉัน (§5 ง · D6 · อ่านอย่างเดียว) ═══════════════
const LINKS_IN = z.strictObject({ from: YMD, to: YMD, linkId: z.string().regex(ID_RE).optional() });
export type PortalLink = { linkId: string; code: string; views: number; bookings: number; pax: number; dueSatang: number; awaitingSatang: number; discountGivenSatang: number };
/**
 * งานเสริมหลังจอ b: URL ลิงก์ขายแบบที่จอร้านแสดง (agentLinkUrlOf ของ A1.8b · ต้นทางแอปจาก env) ต่อ linkId — ผลระดับบน `urls` (links/rows คงรูปเดิมทุกไบต์ · ข้อสอบ L-1 ตรึง) ·
 * ไม่มีต้นทาง/slug ร้าน ⇒ null
 */
export type PortalLinkUrls = Record<string, string | null>;
export type PortalLinkRow = {
  bookingId: string; code: string; linkId: string; travelDate: string; status: string; saleSatang: number; discountSatang: number; effectiveCommissionSatang: number; pax: number;
  baseSatang: number; receivedNonPtSatang: number; refundedNonPtSatang: number; bucket: "DUE" | "AWAITING" | null;
};
/** ลิงก์ของบัญชีในขอบเขตเท่านั้น (ไม่มี linkIds จากคำขอ) · SALES = ลิงก์ที่ salesUserId = ตัวเอง · ช่วงวันเดินทาง (แกน A1.8) · ไม่มี agentAccountId/ชื่อลูกค้าในผล */
export async function portalLinkResultsOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalLinkResults", s.tenantId, async () => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(LINKS_IN, input);
    if (i.from > i.to) return halt("VALIDATION", "BAD_INPUT");
    const t = await trips();
    const r = await t.agentLinkResultsOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, salesUserId: s.role === "SALES" ? s.agentUserId : null, from: i.from, to: i.to, ...(i.linkId ? { linkId: i.linkId } : {}) });
    if (!r.ok) return failOfTrips(r.code, r.details, r.messageTh);
    const links: PortalLink[] = r.links.map((l) => ({ linkId: l.linkId, code: l.code, views: l.views, bookings: l.bookings, pax: l.pax, dueSatang: l.dueSatang, awaitingSatang: l.awaitingSatang, discountGivenSatang: l.discountGivenSatang }));
    const rows: PortalLinkRow[] = r.rows.map((x) => ({
      bookingId: x.bookingId, code: x.code, linkId: x.linkId, travelDate: x.travelDate, status: x.status, saleSatang: x.saleSatang, discountSatang: x.discountSatang, effectiveCommissionSatang: x.effectiveCommissionSatang, pax: x.pax,
      baseSatang: x.baseSatang, receivedNonPtSatang: x.receivedNonPtSatang, refundedNonPtSatang: x.refundedNonPtSatang, bucket: x.bucket,
    }));
    const url = await linkUrlsOf(s, links.map((l) => l.linkId)); // งานเสริมหลังจอ b: +1 คิวรีเมื่อมีลิงก์
    const urls: PortalLinkUrls = Object.fromEntries(links.map((l) => [l.linkId, url.get(l.linkId) ?? null]));
    return { ok: true as const, links, rows, urls };
  });
}
/** URL ของลิงก์ของบัญชีในขอบเขต (slug ร้าน + slug ทริปของลิงก์ทริป) · คิวรีเดียว · ใช้ agentLinkUrlOf ตัวเดียวกับจอร้าน (A1.8b) */
async function linkUrlsOf(s: PortalScope, ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!ids.length) return out;
  const origin = appOriginOf();
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ id: string; code: string; shop: string | null; trip: string | null }[]>`
    SELECT l."id", l."code", t."slug" AS "shop", p."slug" AS "trip" FROM "AgentLink" l
      JOIN "Tenant" t ON t."id" = l."tenantId"
      LEFT JOIN "TripProduct" p ON p."id" = l."productId" AND p."tenantId" = l."tenantId"
    WHERE l."tenantId" = ${s.tenantId} AND l."agentAccountId" = ${s.agentAccountId} AND l."id" = ANY(${ids}::text[])`;
  for (const r of rows) out.set(r.id, agentLinkUrlOf(origin, r.shop, r.trip, r.code));
  return out;
}

// ═══════════════ TRIPS A2.2a ▸ การจองของฉัน · ผู้เดินทาง (AGENT) · วอเชอร์ฉบับเอเจนซี่ · โลโก้ · ฟีดแจ้งเตือน (ใบ A2.2 §2 · มติรอบ 1–2) ═══════════════
// 🔴 ผู้เรียก = platform/agent-auth.ts หลังประตูพอร์ทัล · ขอบเขตการจอง = ร้านใน URL ∧ agentAccountId ของ scope ∧ linkId IS NULL ∧ หน่วยของบัญชี ∧ SALES ⇒ ของตัวเอง
//    ไม่พบ/นอกขอบเขต ⇒ agencyFail("NOT_FOUND") ตัวเดียวกับประตู (ทุกไบต์) · บทบาทตรวจก่อนแตะ id · ถังก่อนแตะ id
// 🔴 ผลส่งออก = อ็อบเจ็กต์ใหม่จากรายการช่องอนุญาต (portal-core / trips) · วอเชอร์ไม่มีช่องเงิน · ไม่มีอีเมล (มติรอบ 1 ข้อ 7)
// 🔴 ผู้เดินทาง: เรียก trips agentSavePassenger → writeCore เดิม (ผู้เขียน AGENT) · สุขภาพ/ผู้ปกครอง/ประกาศผู้เยาว์/docNumber:null ⇒ FORBIDDEN ก่อนแตะ id (B1 · T-PDPA-03)
const CODE = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
/** ผลพลาดของทางผู้เดินทาง (STATE_CONFLICT/IDEMPOTENCY_CONFLICT/VALIDATION+reason) — NOT_FOUND ⇒ รูปเดียวกับประตู */
export type PortalPaxFail = { ok: false; code: string; message: string; reason?: string; rev?: number | null; fields?: string[] };
function paxFailOf(r: { code: string; messageTh: string; details?: Record<string, unknown> }): PortalPaxFail | AgencyFail {
  if (r.code === "NOT_FOUND") return agencyFail("NOT_FOUND");
  const d = r.details ?? {};
  const out: PortalPaxFail = { ok: false, code: r.code, message: r.messageTh };
  if (typeof d.reason === "string") out.reason = d.reason;
  if (typeof d.rev === "number" || d.rev === null) out.rev = d.rev as number | null;
  if (Array.isArray(d.fields)) out.fields = d.fields.filter((x): x is string => typeof x === "string").slice(0, 10);
  return out;
}
const mineOf = (s: PortalScope): string | null => (s.role === "SALES" ? s.agentUserId : null);
/** การจองของฉันตามรหัส (ขอบเขตเต็ม) — ไม่พบ ⇒ NOT_FOUND รูปประตู */
async function myBookingOf(s: PortalScope, code: string, now: Date) {
  const t = await trips();
  const b = await t.agentBookingOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: mineOf(s), now, code });
  return b ?? halt("NOT_FOUND");
}

// ── รายการ (SN-1 portalBookings) ──
const BOOKINGS_IN = z.strictObject({
  status: z.enum(["ALL", "HOLD", "ACTIVE", "NAMES_MISSING", "CANCELLED"]).optional(),
  from: YMD.optional(),
  to: YMD.optional(),
  q: z.string().trim().min(1).max(64).optional(),
  cursor: z.string().min(1).max(400).optional(),
});
/**
 * หน้าละ 20 · ค่าเริ่มช่วง = วันนี้ตามเขตเวลาร้าน −7..+60 (A2.2b D1 · ไม่ส่งทั้งคู่ ⇒ คิดในคิวรีของขอบเขต) · ช่วง ≤ 92 วัน ·
 * ไม่มีเงิน ไม่มีชื่อผู้จอง (ผู้เดินทางคนแรกแทน) · ผลระดับบนมี tz ของร้าน
 */
export async function portalBookingsOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalBookings", s.tenantId, async (): Promise<{ ok: true; items: PortalBookingRow[]; nextCursor: string | null; tz: string } | AgencyFail> => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(BOOKINGS_IN, input ?? {});
    const t = await trips();
    let from: string | null = i.from ?? null;
    let to: string | null = i.to ?? null;
    if ((from === null) !== (to === null)) {
      // ส่งมาข้างเดียว ⇒ อีกข้างคิดจากวันนี้ตามเขตเวลาร้าน
      const z = await t.agentPortalTzOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: mineOf(s), now });
      if (!z) return halt("NOT_FOUND");
      const today = t.agentTodayYmd(z.tz, now);
      from = from ?? portalAddDays(today, -7);
      to = to ?? portalAddDays(today, 60);
    }
    if (from !== null && to !== null && !portalRangeOk(from, to)) return halt("VALIDATION", "BAD_INPUT");
    const cursor = i.cursor === undefined ? null : decodePortalCursor(i.cursor);
    if (i.cursor !== undefined && !cursor) return halt("VALIDATION", "BAD_INPUT");
    const r = await t.agentBookingsOf({
      tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: mineOf(s), now, status: i.status ?? "ALL", from, to, q: i.q ?? null, cursor, limit: PORTAL_BOOKINGS_PAGE,
    });
    if (!r) return halt("NOT_FOUND");
    const page = r.rows.slice(0, PORTAL_BOOKINGS_PAGE);
    const last = page[page.length - 1];
    const nextCursor = r.rows.length > PORTAL_BOOKINGS_PAGE && last ? encodePortalCursor({ td: last.travelDate, k: last.k, key: last.key }) : null;
    const items = page.map((x) =>
      portalBookingRowOf({
        code: x.code, agentRef: x.agentRef, title: x.title, travelDate: x.travelDate, timeText: t.agentTimeText(r.tz, x.startsAt), pax: x.pax, slots: x.slots, pending: x.pending, status: x.status, holdExpiresAt: x.holdExpiresAt, lead: x.lead,
        bookedAt: x.bookedAt, payMethod: x.payMethod,
      }),
    );
    return { ok: true as const, items, nextCursor, tz: r.tz };
  });
}

// ── รายละเอียด (SN-1 portalBooking) ──
const CODE_IN = z.strictObject({ code: CODE });
type ShopPhone = string | null;
async function shopPhoneOf(s: PortalScope, unitId: string, now: Date): Promise<ShopPhone> {
  try {
    const r = await resolveSettings({ tenantId: s.tenantId }, ["trips.public.shopContact"], { unitId }, now);
    const v = r["trips.public.shopContact"]?.value;
    const p = isRec(v) && typeof v.phone === "string" ? v.phone.trim() : "";
    return p ? p.slice(0, 30) : null;
  } catch {
    return null;
  }
}
export type PortalBookingDetail = PortalBookingRow & {
  ok: true;
  /** A2.2b D1 เขตเวลาร้าน */
  tz: string;
  lines: { paxType: string; qty: number; label: PortalText }[];
  remitSatang: number;
  commissionSatang: number | null;
  payMethod: string;
  shopContact: { name: string; phone: string | null };
  passengers: unknown[] | null;
  slotsMissing: number;
  voucherReady: boolean;
  cancel: "CONTACT_SHOP";
  /** A2.2b D5: สเปกช่องผู้เดินทาง (ไม่มี OFF/สุขภาพ) · ฝ่ายบัญชี = null (OC-B2) */
  fields: Record<string, "OPTIONAL" | "REQUIRED"> | null;
  /** A2.2b D7: ร้านยกเลิกรอบปัจจุบันของการจองนี้ */
  departureCancelled: boolean;
};
/** ทุกบทบาท · ACCOUNTING ⇒ passengers null (ชื่อผู้เดินทางคนแรกยังแสดง · MINOR) · CANCELLED/EXPIRED ⇒ commissionSatang null · ยกเลิก/เลื่อน = ติดต่อร้าน (OQ-A22-3) */
export async function portalBookingOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalBooking", s.tenantId, async (): Promise<PortalBookingDetail | AgencyFail | PortalPaxFail> => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(CODE_IN, input);
    const t = await trips();
    const b = await myBookingOf(s, i.code, now);
    let passengers: unknown[] | null = null;
    let fields: Record<string, "OPTIONAL" | "REQUIRED"> | null = null;
    let slotsMissing = Math.max(0, b.pax - b.slots);
    if (s.role !== "ACCOUNTING") {
      const px = await t.agentPassengersOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, bookingId: b.id, now });
      if (!px.ok) return paxFailOf(px);
      passengers = px.value.passengers;
      slotsMissing = px.value.slotsMissing;
      fields = { ...px.value.fields } as Record<string, "OPTIONAL" | "REQUIRED">;
    }
    const row = portalBookingRowOf({
      code: b.code, agentRef: b.agentRef, title: b.title, travelDate: b.travelDate, timeText: t.agentTimeText(b.tz, b.startsAt), pax: b.pax, slots: b.slots, pending: b.pending, status: b.status, holdExpiresAt: b.holdExpiresAt, lead: b.lead,
      bookedAt: b.createdAt, payMethod: b.payMethod,
    });
    const closedMoney = b.status === "CANCELLED" || b.status === "EXPIRED";
    return {
      ok: true as const,
      ...row,
      tz: b.tz,
      lines: b.lines.map((l) => ({ paxType: l.paxType, qty: l.qty, label: paxLabelOf(l.label, l.paxType) })),
      remitSatang: b.netToShopSatang,
      commissionSatang: closedMoney ? null : b.commissionSatang,
      payMethod: b.payMethod,
      shopContact: { name: b.shopName, phone: await shopPhoneOf(s, b.unitId, now) },
      passengers,
      slotsMissing,
      voucherReady: portalVoucherStateOf(b) === "VALID",
      cancel: "CONTACT_SHOP" as const,
      fields,
      departureCancelled: b.depCancelled,
    };
  });
}

// ── เตรียมช่อง (M4 · ทางของ AGENT เอง · มติรอบ 2 ข้อ 2) ──
export async function portalPaxPrepareOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalPaxPrepare", s.tenantId, async (): Promise<{ ok: true; passengerIds: string[]; created: number } | AgencyFail | PortalPaxFail> => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    const i = parseIn(CODE_IN, input);
    const b = await myBookingOf(s, i.code, now);
    const r = await (await trips()).agentEnsurePassengerSlots({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, bookingId: b.id, now, memberId: s.memberId });
    if (!r.ok) return paxFailOf(r);
    return { ok: true as const, passengerIds: [...r.value.passengerIds], created: r.value.created };
  });
}

// ── บันทึกผู้เดินทาง (SN-4) ──
const PAX_SAVE_IN = z.strictObject({
  code: CODE,
  passengerId: ID,
  expectedRev: z.number().int().min(0).max(2_147_483_647),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,90}$/),
  fields: z.record(z.string(), z.unknown()).optional(),
  health: z.unknown().optional(),
  guardian: z.unknown().optional(),
  isMinorDeclared: z.unknown().optional(),
});
export type PortalPaxSaveResult = { ok: true; rev: number; formStatus: string; healthErased: boolean; replayed?: true };
export async function portalPaxSaveOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalPaxSave", s.tenantId, async (): Promise<PortalPaxSaveResult | AgencyFail | PortalPaxFail> => {
    sellRoleOrStop(s);
    const now = nowOf(opts);
    await writeGate(s, now);
    const i = parseIn(PAX_SAVE_IN, input);
    // B1 · T-PDPA-03 [V] (ม.26 ม.27 ม.37(2)): A34 ปิด (ค่าเริ่ม) และ A34 เปิดยังไม่รองรับ (OQ-A22-5) ⇒ ไม่มีทางเขียนสุขภาพ/ผู้ปกครองของ AGENT — ก่อนแตะ id
    if (i.health !== undefined || i.guardian !== undefined) return agencyFail("FORBIDDEN", { reason: "SENSITIVE_PERMISSION" });
    if (i.isMinorDeclared !== undefined) return agencyFail("FORBIDDEN", { reason: "MINOR_DECLARATION" });
    if (i.fields && Object.prototype.hasOwnProperty.call(i.fields, "docNumber") && i.fields.docNumber === null) return agencyFail("FORBIDDEN", { reason: "DOC_NUMBER_CLEAR" });
    const b = await myBookingOf(s, i.code, now);
    const r = await (await trips()).agentSavePassenger(
      { tenantId: s.tenantId, agentAccountId: s.agentAccountId, bookingId: b.id, now, memberId: s.memberId },
      { passengerId: i.passengerId, expectedRev: i.expectedRev, idempotencyKey: i.idempotencyKey, ...(i.fields ? { fields: i.fields } : {}) },
    );
    if (!r.ok) return paxFailOf(r);
    return { ok: true as const, rev: r.value.rev, formStatus: r.value.formStatus, healthErased: r.value.healthErased, ...(r.value.replayed ? { replayed: true as const } : {}) };
  });
}

// ── โลโก้ (M6) ──
async function logoUrlOf(s: PortalScope): Promise<string | null> {
  const db = tenantDb({ tenantId: s.tenantId });
  const a = await db.agentAccount.findFirst({ where: { id: s.agentAccountId, tenantId: s.tenantId }, select: { logoFileId: true } });
  if (!a?.logoFileId) return null;
  const f = await db.fileAsset.findFirst({ where: { id: a.logoFileId, tenantId: s.tenantId, kind: "LOGO" }, select: { cdnUrl: true } });
  return f && f.cdnUrl && !isPrivateFileUrl(f.cdnUrl) ? f.cdnUrl : null;
}
export async function portalLogoOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalLogo", s.tenantId, async () => {
    await readGate(s, nowOf(opts));
    parseIn(z.strictObject({}), input ?? {});
    return { ok: true as const, url: await logoUrlOf(s) };
  });
}
export type PortalStorageOpts = PortalOpts & { storage?: { put?: UploadDeps["put"]; del?: DeleteDeps["del"] } };
const LOGO_IN = z.strictObject({ file: z.strictObject({ contentType: z.string().trim().min(1).max(100), data: z.instanceof(Uint8Array) }) });
/** OWNER/ADMIN · magic bytes png/jpeg/webp ตรงชนิดที่ประกาศ · ≤ 512 KB · public (โลโก้ไม่ใช่ข้อมูลบุคคล) · ตั้งใหม่ ⇒ ลบ FileAsset LOGO เดิมของร้าน · audit */
export async function portalSetLogoOf(s: PortalScope, input: unknown, opts?: PortalStorageOpts) {
  return guarded("portalSetLogo", s.tenantId, async (): Promise<{ ok: true; url: string } | AgencyFail> => {
    if (!PORTAL_LOGO_ROLES.has(s.role)) return halt("FORBIDDEN");
    const now = nowOf(opts);
    await writeGate(s, now);
    const i = parseIn(LOGO_IN, input);
    const data = i.file.data;
    if (data.length < 8 || data.length > PORTAL_LOGO_MAX_BYTES) return halt("VALIDATION", "LOGO_SIZE");
    const real = sniffedAttachmentType(data, i.file.contentType);
    if (!real || !PORTAL_LOGO_TYPES.has(real) || portalLogoTypeOf(data) !== real) return halt("VALIDATION", "LOGO_TYPE"); // W-10: ลายเซ็นตรงชนิดที่ประกาศ + โครงสร้างจริง
    const put = opts?.storage?.put;
    const del = opts?.storage?.del;
    const up = await uploadFile({ tenantId: s.tenantId }, { kind: "LOGO", filename: "agent-logo", contentType: real, data, maxBytes: PORTAL_LOGO_MAX_BYTES }, put ? { put } : undefined);
    if (!up.ok) return halt("BUSY", "UPLOAD_FAILED");
    let old: string | null = null;
    try {
      old = await agencyTx(s.tenantId, async (tx) => {
        const rows = await tx.$queryRaw<{ logoFileId: string | null }[]>`
          SELECT "logoFileId" FROM "AgentAccount" WHERE "id" = ${s.agentAccountId} AND "tenantId" = ${s.tenantId} FOR UPDATE`;
        if (!rows[0]) return halt("NOT_FOUND");
        const prev = rows[0].logoFileId;
        await tx.agentAccount.updateMany({ where: { id: s.agentAccountId, tenantId: s.tenantId }, data: { logoFileId: up.assetId } });
        await tx.auditLog.create({
          data: { tenantId: s.tenantId, actorType: "SYSTEM", actorId: s.memberId, action: "agency.agent.logo_set", targetType: "AgentAccount", targetId: s.agentAccountId, after: { memberId: s.memberId, contentType: real, bytes: data.length, replaced: prev !== null, actorKind: "AGENT" } },
        });
        return prev;
      });
    } catch (e) {
      await deleteFileAsset({ tenantId: s.tenantId }, up.assetId, del ? { del } : undefined).catch(() => undefined);
      throw e;
    }
    if (old && old !== up.assetId) {
      const prevAsset = await tenantDb({ tenantId: s.tenantId }).fileAsset.findFirst({ where: { id: old, tenantId: s.tenantId, kind: "LOGO" }, select: { id: true } });
      // MINOR 5: ตั้งสำเร็จแล้ว ⇒ ลบไฟล์เดิมล้ม = WARN (งานเก็บกวาด) ไม่ทำให้ผลเป็นข้อผิดพลาด
      try {
        const d = prevAsset ? await deleteFileAsset({ tenantId: s.tenantId }, prevAsset.id, del ? { del } : undefined) : { ok: true as const };
        if (!d.ok) await logOps("WARN", "agency.portal", "ลบโลโก้เดิมของเอเจนซี่ไม่สำเร็จ", { tenantId: s.tenantId, detail: JSON.stringify({ fileAssetId: old }) }).catch(() => undefined);
      } catch {
        await logOps("WARN", "agency.portal", "ลบโลโก้เดิมของเอเจนซี่ไม่สำเร็จ", { tenantId: s.tenantId, detail: JSON.stringify({ fileAssetId: old }) }).catch(() => undefined);
      }
    }
    return { ok: true as const, url: up.cdnUrl };
  });
}

// ── วอเชอร์ฉบับเอเจนซี่ (SN-5 · §2.3) ──
export type PortalVoucherOpts = PortalOpts & { qrOf?: (tenantId: string, code: string) => string | null };
const VOUCHER_IN = z.strictObject({ code: CODE, lang: z.enum(["th", "en"]).optional() });
/** ทุกบทบาท · ไม่มีเงินโดยโครงสร้าง · QR = bookVoucherQrPayload เดิม (ฉีดจาก platform) เฉพาะ VALID · โลโก้เฉพาะ FileAsset LOGO ของร้านนี้ */
export async function portalVoucherOf(s: PortalScope, input: unknown, opts?: PortalVoucherOpts) {
  return guarded("portalVoucher", s.tenantId, async (): Promise<{ ok: true; voucher: PortalVoucherVM } | AgencyFail> => {
    const now = nowOf(opts);
    await readGate(s, now);
    const i = parseIn(VOUCHER_IN, input);
    const lang = i.lang ?? "th";
    const t = await trips();
    const b = await myBookingOf(s, i.code, now);
    const acc = await tenantDb({ tenantId: s.tenantId }).agentAccount.findFirst({ where: { id: s.agentAccountId, tenantId: s.tenantId }, select: { identityId: true, tierId: true, contact: true, legalName: true } });
    if (!acc) return halt("NOT_FOUND");
    const idn = acc.identityId ? (await identityPublicByIds([acc.identityId])).get(acc.identityId) : undefined;
    const agentName = idn?.displayName ?? acc.legalName;
    const state = portalVoucherStateOf(b);
    const qr = state === "VALID" && opts?.qrOf ? opts.qrOf(s.tenantId, b.code) : null;
    let route: unknown = "VIA_AGENT";
    try {
      const r = await resolveSettings({ tenantId: s.tenantId }, ["agency.crm.customerContactRoute"], { unitId: b.unitId, productId: b.productId, agentId: s.agentAccountId, ...(acc.tierId ? { agentTierId: acc.tierId } : {}) }, now);
      route = r["agency.crm.customerContactRoute"]?.value ?? "VIA_AGENT";
    } catch {
      route = "VIA_AGENT";
    }
    const agentPhone = isRec(acc.contact) && typeof acc.contact.phone === "string" && acc.contact.phone.trim() ? acc.contact.phone.trim().slice(0, 30) : null;
    const contact: PortalVoucherContact = route === "DIRECT" ? { kind: "SHOP", name: b.shopName, phone: await shopPhoneOf(s, b.unitId, now) } : { kind: "AGENT", name: agentName, phone: agentPhone };
    const pickupAt = b.zone ? new Date(b.startsAt.getTime() - b.zone.pickupOffsetMin * 60_000) : null;
    const timeWindow = pickupAt
      ? b.zone?.windowMin
        ? `${t.agentTimeText(b.tz, pickupAt)}–${t.agentTimeText(b.tz, new Date(pickupAt.getTime() + b.zone.windowMin * 60_000))}`
        : t.agentTimeText(b.tz, pickupAt)
      : null;
    const zoneName = b.zone ? (lang === "en" && b.zone.nameEn ? b.zone.nameEn : b.zone.name) : null;
    const hotel = s.role === "ACCOUNTING" ? null : b.leadPickupHotel; // MINOR 4: บัญชี/การเงินไม่เห็นโรงแรมรับส่งของผู้เดินทาง
    const pickup = zoneName || hotel ? { zone: zoneName, hotel, timeWindow } : null;
    const voucher = portalVoucherVMOf({
      agentName, logoUrl: await logoUrlOf(s), agentRef: b.agentRef, code: b.code, title: b.title, lang, date: b.localDate, timeText: t.agentTimeText(b.tz, b.startsAt),
      lines: b.lines, leadName: b.lead, pickup, operatedBy: b.shopName, contact, qr, state,
    });
    return { ok: true as const, voucher };
  });
}

// ── ฟีดแจ้งเตือน (SN-6 · คิดจากสถานะตอนอ่าน) ──
export async function portalAlertsOf(s: PortalScope, input: unknown, opts?: PortalOpts) {
  return guarded("portalAlerts", s.tenantId, async (): Promise<{ ok: true; items: PortalAlert[]; tz: string } | AgencyFail> => {
    const now = nowOf(opts);
    await readGate(s, now);
    parseIn(z.strictObject({}), input ?? {});
    const t = await trips();
    if (s.role === "ACCOUNTING") {
      // A2.2b D1: tz ระดับบนเสมอ (ฝ่ายบัญชีไม่มีรายการ)
      const z0 = await t.agentPortalTzOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: null, now });
      if (!z0) return halt("NOT_FOUND");
      return { ok: true as const, items: [], tz: z0.tz };
    }
    const r = await t.agentAlertsOf({ tenantId: s.tenantId, agentAccountId: s.agentAccountId, agentUserId: mineOf(s), now, limit: PORTAL_ALERTS_MAX });
    if (!r) return halt("NOT_FOUND");
    return { ok: true as const, items: r.items.slice(0, PORTAL_ALERTS_MAX).map(portalAlertOf), tz: r.tz };
  });
}
// ◂ TRIPS A2.2a
