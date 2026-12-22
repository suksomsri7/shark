// ─────────────────────────────────────────────────────────────
// ticket/public-buy.ts — ตัวอ่าน/คำสั่งของหน้าซื้อตั๋วออนไลน์ (ลูกค้าไม่ล็อกอิน) · RUN TRIPS K1.3 a1
// ใบ ledger/trips-briefs/K1.3-current.md §3 · K1.3.md §3.3 (M5 M8 m4)
//
// 🔴 ไม่ throw: ทุกฟังก์ชันคืน { ok: true, … } | { ok: false, code, … } · g = { tenantId, unitId } จากผู้เรียก (a2 ได้จาก resolvePublicUnit) — ทุกคิวรีผูกทั้งสอง
// 🔴 ผลออกไม่มี id ภายใน (ออเดอร์/อีเวนต์/รอบ/hold/ประเภท/ร้าน/หน่วย/Party) · ไม่มีชื่อเต็ม/เบอร์เต็ม (เบอร์ปิดบังเหลือ 4 ตัวท้าย) — ยกเว้น publicEventsOf คืน id อีเวนต์ (จอเลือกงาน)
// 🔴 ไม่ import prisma ดิบ (tenantDb เท่านั้น) · ลำดับล็อกของ releasePublicHold = 1a → (type,"*") ที่ขาด → 1b → 1b′ → 2a (แบบตัวกวาด)
// 🔴 ตัวสร้าง QR = payment/receiver.promptpayQrFor (ยอดล็อก · ref = เลขออเดอร์) · ไม่เขียนฐานในตัวอ่าน
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { tenantDb } from "@/lib/core/db";
import { Prisma } from "@prisma/client";
import { resolveSettingsMany } from "@/lib/core/settings";
import { promptpayQrFor } from "@/lib/payment/receiver";
import type { SlipStatus } from "@/lib/payment/slip-shared";
import {
  CapacityAbort,
  OPEN_DATED_KEY,
  SALE_MODE_OPEN_DATED,
  applyHoldLinesTx,
  effectiveCutoffOf,
  ensureStarRowsTx,
  groupOfHoldChannel,
  holdLinesOf,
  isLockTimeoutError,
  lockQuotaRowsTx,
  lockSessionsTx,
  lockTypesTx,
  openDatedOf,
  windowLastDayOf,
  type Gate,
  type SessionRow,
  type Tx,
  type TypeRow,
} from "./quota";
import { ONLINE_KEY, publicCapKeyHash, PUBLIC_SELL_CHANNELS } from "./sellable-impl";
import { cancelPendingOrderByBuyer, PUBLIC_CANCEL_REASON } from "./service";
import { refundModeOf } from "./snapshot";

// ═══════════════════════ ผลพลาด ═══════════════════════
export type PublicBuyCode = "VALIDATION" | "NOT_FOUND" | "EVENT_CLOSED" | "STATE_CONFLICT" | "TOO_LATE" | "NO_RECEIVER" | "NO_PAYMENT_NEEDED" | "HOLD_NOT_FOUND" | "BUSY" | "UNKNOWN";
export type PublicBuyFail = { ok: false; code: PublicBuyCode; details?: Record<string, unknown> };
const nope = (code: PublicBuyCode, details?: Record<string, unknown>): PublicBuyFail => (details ? { ok: false, code, details } : { ok: false, code });
/** ไม่พบ (ทุกกรณี: token มั่ว · ร้าน/หน่วยอื่น) ⇒ รูปเดียวกันทุกไบต์ */
const NOT_FOUND: PublicBuyFail = Object.freeze({ ok: false, code: "NOT_FOUND" }) as PublicBuyFail;

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
export const gateOf = (g: unknown): Gate | null => {
  const x = g as { tenantId?: unknown; unitId?: unknown } | null;
  return x && typeof x.tenantId === "string" && typeof x.unitId === "string" && ID_RE.test(x.tenantId) && ID_RE.test(x.unitId) ? { tenantId: x.tenantId, unitId: x.unitId } : null;
};
const raw = (g: Gate) => tenantDb(g) as unknown as Tx;
export const tokenOk = (t: unknown): t is string => typeof t === "string" && t.length >= 8 && t.length <= 256;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const thaiYmd = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
/** ระยะเผื่อก่อน hold หมด — QR หยุดออกก่อนหมด 180 วิ (Q2 · K1.3.md §5) */
export const PAY_MARGIN_MS = 180_000;
export const K2_KEY = "ticket.sell.cutoffMinutes";

async function unitIsTicket(g: Gate): Promise<boolean> {
  const rows = await raw(g).$queryRaw<{ type: string }[]>`SELECT "type"::text AS "type" FROM "BusinessUnit" WHERE "id" = ${g.unitId} AND "tenantId" = ${g.tenantId}`;
  return rows[0]?.type === "TICKET";
}

// ═══════════════════════ publicEventsOf ═══════════════════════
/** K1.3 c2 (หนี้ b1) ▸ ราคาเริ่มต้นไม่นับประเภทราคา 0 (ซื้อออนไลน์ไม่ได้ · จอเขียนว่า "เริ่ม ฿0" ผิดความจริง) · มีแต่ราคา 0 ⇒ 0 ◂ */
const minPriceOf = (ts: readonly TypeRow[]): number => {
  const paid = ts.map((t) => Number(t.priceSatang)).filter((n) => n > 0);
  return paid.length ? Math.min(...paid) : 0;
};
export type PublicEventCard = { id: string; name: string; nameEn: string | null; venue: string | null; cover: string | null; minPriceSatang: number; nextSession: { startsAt: string } };
// K1.3 a2 ▸ หนี้ a1 ข้อ 8 + r1: คำสั่ง SQL คงที่ (ไม่วนต่ออีเวนต์) + สวิตช์ ticket.sell.onlineEnabled (หน่วยปิด ⇒ NOT_FOUND · ชั้น PRODUCT ปิด ⇒ ไม่แสดง) ◂
const SESSION_COLS_ALL = Prisma.raw(
  `"id", "eventId", "startsAt", "endsAt", to_char("localDate", 'YYYY-MM-DD') AS "localDate", "status", "capacity", "sold", "held", "reserved", "cutoffAt"`,
);
const TYPE_COLS_ALL = Prisma.raw(`"id", "eventId", "name", "nameEn", "description", "priceSatang", "quota", "active", "sortOrder", "validDays", "maxEntries"`);
/**
 * อีเวนต์ที่ขายออนไลน์ได้ในช่วงวันไทย [from, to] (รวมปลาย): PUBLISHED ∧ ไม่เก็บถาวร ∧ มีรอบ OPEN ที่ยังไม่ถึงเวลาปิดขาย ∧ มีประเภท active ∧ สวิตช์ชั้น PRODUCT เปิด ·
 * OPEN_DATED แสดงเมื่อสวิตช์ ticket.sell.openDatedEnabled ของหน่วยเปิด (ช่วงใช้ได้ทับ [from, to]) · สวิตช์ ticket.sell.onlineEnabled ของหน่วยปิด ⇒ NOT_FOUND ·
 * จำนวนคำสั่ง SQL คงที่: หน่วย 1 · อีเวนต์ 1 · รอบ 1 · ประเภท 1 · ค่าตั้งทุกอีเวนต์ชุดเดียว (resolveSettingsMany ≤ 2) — ไม่ขึ้นกับจำนวนอีเวนต์
 */
export async function publicEventsOf(gIn: unknown, range: { from: string; to: string }): Promise<{ ok: true; events: PublicEventCard[] } | PublicBuyFail> {
  try {
    const g = gateOf(gIn);
    if (!g) return NOT_FOUND;
    const from = range?.from, to = range?.to;
    if (typeof from !== "string" || typeof to !== "string" || !YMD_RE.test(from) || !YMD_RE.test(to) || from > to) return nope("VALIDATION", { fields: ["range"] });
    if (!(await unitIsTicket(g))) return NOT_FOUND;
    const now = new Date();
    // r1 (m-1) ▸ กรองก่อน LIMIT 200 ด้วยเงื่อนไขจำเป็นใน SQL (รอบ OPEN ในช่วง · ยังไม่ถึง cutoffAt/startsAt (OPEN_DATED: endsAt) · มีประเภท active) — K2/สวิตช์/ช่วง OPEN_DATED ตัดสินละเอียดด้านล่าง ◂
    const events = await raw(g).$queryRaw<{ id: string; name: string; nameEn: string | null; venue: string | null; coverImageUrl: string | null; saleMode: string }[]>`
      SELECT "id", "name", "nameEn", "venue", "coverImageUrl", "saleMode" FROM "TicketEvent"
       WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status"::text = 'PUBLISHED' AND "archivedAt" IS NULL
         AND EXISTS (SELECT 1 FROM "TicketType" t WHERE t."eventId" = "TicketEvent"."id" AND t."tenantId" = "TicketEvent"."tenantId" AND t."active")
         AND EXISTS (
           SELECT 1 FROM "TicketSession" s
            WHERE s."eventId" = "TicketEvent"."id" AND s."tenantId" = "TicketEvent"."tenantId" AND s."status" = 'OPEN'
              AND CASE WHEN "TicketEvent"."saleMode" = ${SALE_MODE_OPEN_DATED}
                       THEN s."localDate" <= ${to}::date AND COALESCE(s."cutoffAt", s."endsAt", s."startsAt") > ${now.toISOString()}::timestamp
                       ELSE s."localDate" BETWEEN ${from}::date AND ${to}::date AND COALESCE(s."cutoffAt", s."startsAt") > ${now.toISOString()}::timestamp END)
       ORDER BY "startAt", "id" LIMIT 200`;
    const ids = events.map((e) => e.id);
    const [settings, sessions, types] = await Promise.all([
      resolveSettingsMany({ tenantId: g.tenantId }, [ONLINE_KEY, K2_KEY, OPEN_DATED_KEY], [{ unitId: g.unitId }, ...ids.map((productId) => ({ unitId: g.unitId, productId }))], now),
      raw(g).$queryRaw<SessionRow[]>`
        SELECT ${SESSION_COLS_ALL} FROM "TicketSession" WHERE "eventId" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "startsAt", "id"`,
      raw(g).$queryRaw<TypeRow[]>`
        SELECT ${TYPE_COLS_ALL} FROM "TicketType" WHERE "eventId" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortOrder", "createdAt", "id"`,
    ]);
    if (settings[0]?.[ONLINE_KEY]?.value !== true) return NOT_FOUND;
    const openDated = openDatedOf(settings[0] ?? {});
    const sessBy = new Map<string, SessionRow[]>();
    for (const s of sessions) sessBy.set(s.eventId, [...(sessBy.get(s.eventId) ?? []), s]);
    const typesBy = new Map<string, TypeRow[]>();
    for (const t of types) if (t.active) typesBy.set(t.eventId, [...(typesBy.get(t.eventId) ?? []), t]);
    const out: PublicEventCard[] = [];
    events.forEach((e, i) => {
      const r = settings[i + 1] ?? {};
      if (r[ONLINE_KEY]?.value !== true) return;
      const od = e.saleMode === SALE_MODE_OPEN_DATED;
      if (od && !openDated) return;
      const ss = (sessBy.get(e.id) ?? []).filter((s) => s.status === "OPEN" && (od ? s.localDate <= to && windowLastDayOf(s) >= from : s.localDate >= from && s.localDate <= to));
      if (!ss.length) return;
      const k2 = typeof r[K2_KEY]?.value === "number" ? (r[K2_KEY].value as number) : 0;
      const live = ss.filter((s) => effectiveCutoffOf(s, e.saleMode, k2).getTime() > now.getTime());
      if (!live.length) return;
      const ts = typesBy.get(e.id) ?? [];
      if (!ts.length) return;
      out.push({
        id: e.id,
        name: e.name,
        nameEn: e.nameEn,
        venue: e.venue,
        cover: e.coverImageUrl,
        minPriceSatang: minPriceOf(ts),
        nextSession: { startsAt: live[0].startsAt.toISOString() },
      });
    });
    return { ok: true, events: out };
  } catch (e) {
    console.error("[ticket.public-buy] publicEventsOf", e instanceof Error ? e.name : "error");
    return nope("UNKNOWN");
  }
}

// ═══════════════════════ ออเดอร์จาก token ═══════════════════════
type OrderRow = {
  id: string;
  code: string | null;
  orderNo: string;
  status: string;
  totalSatang: number;
  buyerPhone: string | null;
  policySnapshot: unknown;
  eventName: string;
  eventStatus: string;
  eventArchivedAt: Date | null;
  eventStartAt: Date;
  eventEndAt: Date | null;
  startsAt: Date | null;
  endsAt: Date | null;
  localDate: string | null;
  sessionStatus: string | null;
  holdId: string | null;
  holdStatus: string | null;
  holdExpiresAt: Date | null;
  holdChannel: string | null;
  holdKey: string | null;
  releasedReason: string | null;
};
/** หาออเดอร์ของร้าน+หน่วยนี้จาก token: publicTokenHash = sha256(token) (si) หรือทางสำรอง publicToken = token (หน้าเดิม) */
export async function orderByToken(g: Gate, token: string): Promise<OrderRow | null> {
  const hash = sha256(token);
  const rows = await raw(g).$queryRaw<OrderRow[]>`
    SELECT o."id", o."code", o."orderNo", o."status"::text AS "status", o."totalSatang", o."buyerPhone", o."policySnapshot",
           e."name" AS "eventName", e."status"::text AS "eventStatus", e."archivedAt" AS "eventArchivedAt", e."startAt" AS "eventStartAt", e."endAt" AS "eventEndAt",
           s."startsAt", s."endsAt", to_char(s."localDate", 'YYYY-MM-DD') AS "localDate", s."status" AS "sessionStatus",
           h."id" AS "holdId", h."status" AS "holdStatus", h."expiresAt" AS "holdExpiresAt", h."channel" AS "holdChannel", h."idempotencyKey" AS "holdKey", h."releasedReason"
      FROM "TicketOrder" o
      JOIN "TicketEvent" e ON e."id" = o."eventId" AND e."tenantId" = o."tenantId" AND e."unitId" = o."unitId"
      LEFT JOIN "TicketSession" s ON s."id" = o."sessionId" AND s."tenantId" = o."tenantId" AND s."unitId" = o."unitId"
      LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."unitId" = o."unitId"
     WHERE o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId} AND (o."publicTokenHash" = ${hash} OR o."publicToken" = ${token})
     LIMIT 1`;
  const r = rows[0];
  return r ? { ...r, totalSatang: Number(r.totalSatang) } : null;
}
export type PublicCancelReason = "EXPIRED" | "SELF" | "SHOP" | "EVENT_CANCELLED";
/** เหตุยกเลิก: อีเวนต์/รอบยกเลิก (มาก่อน · OC-10) → ลูกค้ายกเลิกเอง (hold public.cancel) → hold หมดเวลา → ร้านยกเลิก */
function cancelReasonOf(o: OrderRow): PublicCancelReason | null {
  if (o.status !== "CANCELLED") return null;
  if (o.eventStatus === "CANCELLED" || o.sessionStatus === "CANCELLED") return "EVENT_CANCELLED";
  if (o.releasedReason === PUBLIC_CANCEL_REASON) return "SELF";
  if (o.holdStatus === "EXPIRED") return "EXPIRED";
  return "SHOP";
}
export type PublicOrderSource = "WEB" | "LIFF" | "EMBED" | "STAFF";
/** ต้นทาง: hold ช่องทาง WEB/LIFF/EMBED ที่ลูกค้าถือเอง (คีย์ pu:) ⇒ ช่องทางนั้น · อื่น/ไม่มี hold ⇒ STAFF */
export function sourceOf(o: OrderRow): PublicOrderSource {
  const ch = o.holdChannel;
  return ch && (PUBLIC_SELL_CHANNELS as readonly string[]).includes(ch) && o.holdKey?.startsWith("pu:") ? (ch as PublicOrderSource) : "STAFF";
}
export function maskPhone(phone: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length < 4) return null;
  return `${"•".repeat(Math.max(0, d.length - 4))}${d.slice(-4)}`;
}

/** K1.3 c1 ▸ สลิปของออเดอร์ในสายตาลูกค้า: สถานะ + เวลาที่ส่ง เท่านั้น (ไม่มี id/เหตุ/ยอด/ชื่อผู้โอน) ◂ */
export type PublicSlipView = { status: SlipStatus; at: string };
async function latestSlipOf(g: Gate, orderId: string): Promise<PublicSlipView | null> {
  const [s] = await raw(g).$queryRaw<{ status: SlipStatus; createdAt: Date }[]>`
    SELECT "status", "createdAt" FROM "PaymentSlip"
     WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "domain" = 'TICKET' AND "refType" = 'TICKET_ORDER' AND "refId" = ${orderId}
     ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`;
  return s ? { status: s.status, at: s.createdAt.toISOString() } : null;
}

export type PublicOrderView = {
  serverNow: string;
  code: string;
  status: string;
  cancelReason: PublicCancelReason | null;
  source: PublicOrderSource;
  eventName: string;
  session: { startsAt: string; localDate: string; endsAt: string | null };
  lines: { typeName: string; qty: number; unitSatang: number }[];
  totalSatang: number;
  holdExpiresAt: string | null;
  phoneMasked: string | null;
  policy: { changeSession: unknown; refund: string };
  slip: PublicSlipView | null;
  tickets: { code: string; typeName: string; status: string }[];
};
/** สถานะออเดอร์สำหรับลูกค้า (token ดิบจากคุกกี้/ลิงก์) · ไม่พบ/ร้านอื่น ⇒ NOT_FOUND รูปเดียว · tickets เฉพาะ PAID · slip = สลิปล่าสุด (K1.3 c1) */
export async function publicOrderOf(gIn: unknown, token: unknown): Promise<{ ok: true; order: PublicOrderView } | PublicBuyFail> {
  try {
    const g = gateOf(gIn);
    if (!g || !tokenOk(token)) return NOT_FOUND;
    const o = await orderByToken(g, token);
    if (!o) return NOT_FOUND;
    const adm = await raw(g).$queryRaw<{ code: string; status: string; priceSatang: number; ticketTypeId: string; typeName: string }[]>`
      SELECT a."code", a."status"::text AS "status", a."priceSatang", a."ticketTypeId", t."name" AS "typeName"
        FROM "TicketAdmission" a JOIN "TicketType" t ON t."id" = a."ticketTypeId" AND t."tenantId" = a."tenantId"
       WHERE a."orderId" = ${o.id} AND a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId}
       ORDER BY a."createdAt", a."code"`;
    const lineBy = new Map<string, { typeName: string; qty: number; unitSatang: number }>();
    for (const a of adm) {
      const k = `${a.ticketTypeId}|${Number(a.priceSatang)}`;
      const cur = lineBy.get(k);
      if (cur) cur.qty++;
      else lineBy.set(k, { typeName: a.typeName, qty: 1, unitSatang: Number(a.priceSatang) });
    }
    const snap = o.policySnapshot as { policy?: { ticket?: { values?: Record<string, unknown> } } } | null;
    const startsAt = o.startsAt ?? o.eventStartAt;
    const order: PublicOrderView = {
      serverNow: new Date().toISOString(),
      code: o.code ?? o.orderNo,
      status: o.status,
      cancelReason: cancelReasonOf(o),
      source: sourceOf(o),
      eventName: o.eventName,
      session: { startsAt: startsAt.toISOString(), localDate: o.localDate ?? thaiYmd(startsAt), endsAt: iso(o.startsAt ? o.endsAt : o.eventEndAt) },
      lines: [...lineBy.values()],
      totalSatang: o.totalSatang,
      holdExpiresAt: o.status === "PENDING" && o.holdStatus === "ACTIVE" ? iso(o.holdExpiresAt) : null, // r1 m-5 ▸ เฉพาะค้างจ่าย ◂
      phoneMasked: maskPhone(o.buyerPhone),
      policy: { changeSession: snap?.policy?.ticket?.values?.["ticket.change.session"] ?? null, refund: refundModeOf(o.policySnapshot) },
      slip: await latestSlipOf(g, o.id),
      tickets: o.status === "PAID" ? adm.map((a) => ({ code: a.code, typeName: a.typeName, status: a.status })) : [],
    };
    return { ok: true, order };
  } catch (e) {
    console.error("[ticket.public-buy] publicOrderOf", e instanceof Error ? e.name : "error");
    return nope("UNKNOWN");
  }
}

// ═══════════════════════ publicNamesOf (K1.3 c2 · หนี้ b1) ═══════════════════════
/** ชื่ออังกฤษของงาน + ประเภทตั๋ว จาก token ของออเดอร์ หรือ eventId ของ hold (ผู้เรียกได้จากคุกกี้ที่เข้ารหัสเท่านั้น) · จับคู่ด้วยชื่อไทยที่จอแสดง · ชื่อไทยซ้ำแต่อังกฤษต่าง ⇒ ไม่คืน (จอใช้ชื่อไทย) ·
 *  r1 (m1) ▸ เฉพาะประเภทที่ยังขาย หรืออยู่ในออเดอร์/hold นี้ (typeIds = บรรทัดของ hold) — ประเภทที่ปิดขายไม่ใช่ข้อมูลสาธารณะ ◂ */
export async function publicNamesOf(gIn: unknown, by: { token?: unknown; eventId?: unknown; typeIds?: readonly string[] }): Promise<{ ok: true; eventNameEn: string | null; types: { typeName: string; nameEn: string }[] } | PublicBuyFail> {
  try {
    const g = gateOf(gIn);
    const hash = tokenOk(by.token) ? sha256(by.token) : null;
    const eventId = typeof by.eventId === "string" && ID_RE.test(by.eventId) ? by.eventId : null;
    if (!g || (!hash && !eventId)) return NOT_FOUND;
    const held = eventId ? (by.typeIds ?? []).filter((x) => ID_RE.test(x)) : [];
    const rows = await raw(g).$queryRaw<{ eventNameEn: string | null; name: string | null; nameEn: string | null }[]>`
      WITH o AS (SELECT o."id", o."eventId" FROM "TicketOrder" o WHERE ${eventId}::text IS NULL AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId} AND (o."publicTokenHash" = ${hash} OR o."publicToken" = ${hash ? String(by.token) : null}) LIMIT 1)
      SELECT e."nameEn" AS "eventNameEn", t."name", t."nameEn"
        FROM "TicketEvent" e LEFT JOIN "TicketType" t ON t."eventId" = e."id" AND t."tenantId" = e."tenantId" AND t."unitId" = e."unitId"
             AND (t."active" OR t."id" = ANY(${held}::text[]) OR EXISTS (SELECT 1 FROM "TicketAdmission" a JOIN o ON o."id" = a."orderId" WHERE a."ticketTypeId" = t."id" AND a."tenantId" = ${g.tenantId}))
       WHERE e."tenantId" = ${g.tenantId} AND e."unitId" = ${g.unitId}
         AND e."id" = COALESCE(${eventId}::text, (SELECT o."eventId" FROM o))
       ORDER BY t."sortOrder", t."createdAt", t."id"`;
    if (!rows.length) return NOT_FOUND;
    const names = new Map<string, Set<string | null>>();
    for (const r of rows) if (r.name !== null) names.set(r.name, (names.get(r.name) ?? new Set()).add(r.nameEn || null));
    const types = [...names].flatMap(([typeName, en]) => {
      const [only] = en;
      return en.size === 1 && only ? [{ typeName, nameEn: only }] : [];
    });
    return { ok: true, eventNameEn: rows[0].eventNameEn || null, types };
  } catch (e) {
    console.error("[ticket.public-buy] publicNamesOf", e instanceof Error ? e.name : "error");
    return nope("UNKNOWN");
  }
}

// ═══════════════════════ ticketPaymentIntent ═══════════════════════
export type TicketPaymentIntent = { ok: true; amountSatang: number; svgDataUrl: string; displayName: string; payBy: string; serverNow: string };
/**
 * QR พร้อมเพย์ยอดล็อกของออเดอร์ค้างจ่าย (ไม่เขียนฐาน · M8 m4): อีเวนต์ไม่ CANCELLED/ENDED ∧ รอบ OPEN ⇒ ไม่งั้น EVENT_CLOSED · PENDING ⇒ ไม่งั้น STATE_CONFLICT{status} ·
 *   hold ACTIVE ∧ expiresAt − 180 วิ > now ⇒ ไม่งั้น TOO_LATE · ผู้รับ = receiverFor ของหน่วย (ไม่มี ⇒ NO_RECEIVER) · payBy = expiresAt − 180 วิ
 */
export async function ticketPaymentIntent(gIn: unknown, token: unknown): Promise<TicketPaymentIntent | PublicBuyFail> {
  try {
    const g = gateOf(gIn);
    if (!g || !tokenOk(token)) return NOT_FOUND;
    const o = await orderByToken(g, token);
    if (!o) return NOT_FOUND;
    if (o.eventStatus !== "PUBLISHED" || o.eventArchivedAt !== null) return nope("EVENT_CLOSED"); // K1.3 a2 r1 (m-9) ▸ ไม่ PUBLISHED (รวม CANCELLED/ENDED/DRAFT) หรือเก็บถาวร ⇒ ไม่ออก QR ◂
    if (o.sessionStatus !== null && o.sessionStatus !== "OPEN") return nope("EVENT_CLOSED");
    if (o.status !== "PENDING") return nope("STATE_CONFLICT", { status: o.status });
    if (o.totalSatang <= 0) return nope("NO_PAYMENT_NEEDED"); // r1 m-8 ▸ ยอด 0 ไม่ออก QR (ทางออกตั๋วฟรีอัตโนมัติ = หนี้) ◂
    const now = new Date();
    if (o.holdStatus !== "ACTIVE" || !o.holdExpiresAt || o.holdExpiresAt.getTime() - PAY_MARGIN_MS <= now.getTime()) return nope("TOO_LATE");
    const qr = await promptpayQrFor({ tenantId: g.tenantId }, { unitId: g.unitId, amountSatang: o.totalSatang, ref: o.code ?? o.orderNo });
    if (!qr.ok) return qr.code === "NO_RECEIVER" ? nope("NO_RECEIVER") : qr.code === "NOT_FOUND" ? NOT_FOUND : nope("VALIDATION", { reason: qr.code });
    return { ok: true, amountSatang: o.totalSatang, svgDataUrl: qr.svgDataUrl, displayName: qr.displayName, payBy: new Date(o.holdExpiresAt.getTime() - PAY_MARGIN_MS).toISOString(), serverNow: now.toISOString() };
  } catch (e) {
    console.error("[ticket.public-buy] ticketPaymentIntent", e instanceof Error ? e.name : "error");
    return nope("UNKNOWN");
  }
}

// ═══════════════════════ releasePublicHold (M5) ═══════════════════════
const TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
/**
 * ลูกค้าปล่อยที่ที่ถือไว้ (ยังไม่ยืนยัน): capKey ของเครื่องตรง ∧ ACTIVE ∧ ไม่มีออเดอร์ ⇒ RELEASED public.release + คืน held ·
 *   ไม่พบ/เครื่องอื่น ⇒ HOLD_NOT_FOUND · มีออเดอร์แล้ว ⇒ STATE_CONFLICT (ใช้ cancelPublicOrder) · ไม่ ACTIVE ⇒ STATE_CONFLICT{status}
 *   ล็อก: 1a → ensureStarRowsTx → 1b (กลุ่มของ hold) → 1b′ (FOR SHARE) → 2a CAS (ไม่ล็อกแถวออเดอร์)
 */
export async function releasePublicHold(gIn: unknown, input: { holdId: string; clientKey: string }): Promise<{ ok: true } | PublicBuyFail> {
  try {
    const g = gateOf(gIn);
    const holdId = input?.holdId, clientKey = input?.clientKey;
    if (!g || typeof holdId !== "string" || !ID_RE.test(holdId) || typeof clientKey !== "string" || !clientKey || clientKey.length > 256) return nope("HOLD_NOT_FOUND");
    const cap = publicCapKeyHash(clientKey);
    const readHold = async () =>
      (
        await raw(g).$queryRaw<{ sessionId: string; lines: unknown; channel: string; status: string; orderId: string | null; capKeyHash: string }[]>`
          SELECT "sessionId", "lines", "channel", "status", "orderId", "capKeyHash" FROM "TicketHold" WHERE "id" = ${holdId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`
      )[0] ?? null;
    const judge = (h: Awaited<ReturnType<typeof readHold>>): PublicBuyFail | null => {
      if (!h || h.capKeyHash !== cap) return nope("HOLD_NOT_FOUND");
      if (h.orderId) return nope("STATE_CONFLICT", { status: "ORDERED" });
      if (h.status !== "ACTIVE") return nope("STATE_CONFLICT", { status: h.status });
      return null;
    };
    const h = await readHold();
    const bad = judge(h);
    if (bad || !h) return bad ?? nope("HOLD_NOT_FOUND");
    const group = groupOfHoldChannel(h.channel);
    const typeIds = [...new Set(holdLinesOf(h.lines).map((l) => l.ticketTypeId))];
    const done = await tenantDb(g).$transaction(async (t) => {
      const tx = t as unknown as Tx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      const [s] = await lockSessionsTx(tx, g, [h.sessionId]);
      if (!s) return false;
      await ensureStarRowsTx(tx, g, h.sessionId, typeIds);
      const rows = await lockQuotaRowsTx(tx, g, h.sessionId, typeIds, [group]);
      await lockTypesTx(tx, g, typeIds);
      const rel = await tx.$queryRaw<{ lines: unknown }[]>`
        UPDATE "TicketHold" SET "status" = 'RELEASED', "releasedReason" = 'public.release', "updatedAt" = now()
         WHERE "id" = ${holdId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' AND "orderId" IS NULL AND "capKeyHash" = ${cap}
        RETURNING "lines"`;
      if (!rel.length) return false;
      await applyHoldLinesTx(tx, g, h.sessionId, rows, holdLinesOf(rel[0].lines), "RELEASE", group);
      return true;
    }, TX_OPTS);
    if (done) return { ok: true };
    return judge(await readHold()) ?? nope("STATE_CONFLICT");
  } catch (e) {
    if (e instanceof CapacityAbort || isLockTimeoutError(e)) return nope("BUSY");
    console.error("[ticket.public-buy] releasePublicHold", e instanceof Error ? e.name : "error");
    return nope("UNKNOWN");
  }
}

// ═══════════════════════ cancelPublicOrder (M5) ═══════════════════════
/** ลูกค้ายกเลิกออเดอร์ค้างจ่ายของตัวเอง (ต้นทาง PUBLIC เท่านั้น · อื่น ⇒ NOT_FOUND): PENDING ⇒ แกนยกเลิกเดิม onlyPending (เหตุ SELF) · PAID/ยกเลิกแล้ว ⇒ STATE_CONFLICT{status} · มีสลิปที่ไม่ถูกปฏิเสธ (รอตรวจ/อนุมัติแล้วรอลงเงิน) ⇒ STATE_CONFLICT{reason:"SLIP_PENDING"} · ไม่พบ ⇒ NOT_FOUND */
export async function cancelPublicOrder(gIn: unknown, input: { token: string }): Promise<{ ok: true } | PublicBuyFail> {
  try {
    const g = gateOf(gIn);
    const token = input?.token;
    if (!g || !tokenOk(token)) return NOT_FOUND;
    const o = await orderByToken(g, token);
    if (!o || sourceOf(o) === "STAFF") return NOT_FOUND; // r1 m-10 ▸ ลูกค้ายกเลิกได้เฉพาะออเดอร์ที่ตัวเองถือ/ยืนยันผ่านหน้าซื้อ ◂
    if (o.status !== "PENDING") return nope("STATE_CONFLICT", { status: o.status });
    // K1.3 c1 (OQ286 Q6) ▸ มีสลิปที่ไม่ถูกปฏิเสธ (รอตรวจ · อนุมัติแล้วรอคิวลงเงิน · อนุมัติบางส่วน) = เงินโอนแล้ว ⇒ ยกเลิกเองไม่ได้ ติดต่อร้าน ◂
    //   ช่องที่เหลือ (c2 r1 m5): ตรวจนอกธุรกรรมยกเลิก และชั้นสลิปกลางไม่เขียนสลิปใต้ล็อกแถวออเดอร์ ⇒ สลิปที่แทรกหลังจุดนี้ไม่ถูกเห็น — ผู้ส่งได้ CANCELLED + slipReceived
    //   หรือ (อ่านซ้ำก่อนยกเลิก commit) ได้ ok ทั้งคู่ · เงินไม่เงียบ: สลิปยังอยู่ในคิวร้าน และถ้าอนุมัติ consumer แจ้ง ORDER_CANCELLED
    const waiting = (await latestSlipOf(g, o.id))?.status;
    if (waiting && waiting !== "REJECTED") return nope("STATE_CONFLICT", { status: o.status, reason: "SLIP_PENDING" });
    try {
      const r = await cancelPendingOrderByBuyer(g, o.id);
      if (r.cancelled) return { ok: true };
    } catch (e) {
      if (!(e instanceof CapacityAbort) && !isLockTimeoutError(e)) throw e;
      if (isLockTimeoutError(e)) return nope("BUSY");
    }
    const now = await orderByToken(g, token);
    return nope("STATE_CONFLICT", { status: now?.status ?? "CANCELLED" });
  } catch (e) {
    console.error("[ticket.public-buy] cancelPublicOrder", e instanceof Error ? e.name : "error");
    return nope("UNKNOWN");
  }
}
