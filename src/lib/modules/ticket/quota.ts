// ─────────────────────────────────────────────────────────────
// ticket/quota.ts — ตัวนับรอบ/โควตาของตั๋ว V2 = ตัวตัดสินการขาย (คำสั่งอะตอม) · RUN TRIPS K1.1
// ใบ ledger/trips-briefs/K1.1-current.md §3.1 + มติผู้คุม รอบ 2 (ชนะเนื้อใบ) · สัญญา CC §D.0 §D.1 §D.4 §D.5
//
// 🔴 ทุกฟังก์ชัน *Tx ทำงานผ่าน tx ที่ผู้เรียกส่งมา (ไม่ import prisma ดิบ · F5 +0) · SQL ดิบทุกคำสั่งมี "tenantId" + "unitId"
// 🔴 ลำดับล็อก (CC §D.5 + ชั้น 1b′ · มติ 2.10 · K1.2 a1): [E TicketEvent FOR NO KEY UPDATE — เฉพาะ setEventStatus/updateEvent(เวลา)/addTicketType]
//    → 1a TicketSession (เรียง id) → 1b TicketChannelQuota (เรียง id) → 1b′ TicketType (เรียง id) → 2a TicketHold (CAS) →
//    2c SellCounter (ออกเลขก่อน INSERT ออเดอร์ใหม่ได้ — แถว 2b ใหม่ไม่มีผู้รอ) → 2b TicketOrder/TicketAdmission — ทุกเส้นที่แตะ TicketType ถือ 1a ก่อน · ยกเว้นเส้นที่ถือ E แล้วแตะ TicketType แถวเดียว
//    (updateTicketTypeAs · setTypeDefaultQuota NONE · createSessions ที่สร้างแถวของรอบใหม่ — K1.2 a2)
// 🔴 ตัวนับ = UPDATE คำสั่งเดียวต่อแถว เงื่อนไขทั้งหมดใน WHERE + RETURNING · 0 แถว ⇒ throw CapacityAbort (rollback ทั้ง tx · CC §D.0)
//    ไม่ส่ง isolationLevel (READ COMMITTED + FOR UPDATE) · ค่าที่ใช้ตัดสินสาขาอ่านหลังได้ล็อกแถวรอบแล้วเท่านั้น
// 🔴 สูตร I-1 ตัวเดียว = ฟังก์ชัน SQL ticket_v2_i1 (migration ticket_v2) — backfill · สร้างแถว (type,"*") ตอนขาย · ตัวอ่านที่ยังไม่มีแถว
// 🔴 K1.2 a4: หยุดเขียนสำเนา TicketType.sold (เดิม OQ-K1 · มติ 2.10) — คอลัมน์คงอยู่แต่ไม่มีผู้อ่าน/ผู้เขียน · 1b′ = FOR SHARE (ผลตรวจ B-2)
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import type { SellChannel, SellErrorCode } from "@/lib/core/sellable";
import { resolveSettings } from "@/lib/core/settings"; // K1.2 a3-1 ▸ สวิตช์ OQ261 (อ่านก่อนขอ 1a เสมอ · ไม่ใช่ฟังก์ชัน *Tx) ◂
import { validityOf } from "./validity";

export type Tx = Prisma.TransactionClient;
export type Gate = { tenantId: string; unitId: string };

// ═══════════════════════ กลุ่มช่องทาง (K1.2 a1 · ใบ §3) ═══════════════════════
/** แถวช่องทางของ TicketChannelQuota ใช้ชื่อกลุ่มเท่านั้น — คู่กับฟังก์ชัน SQL ticket_v2_qgroup (migration ticket_k12 · เปลี่ยนต้องเปลี่ยนคู่กัน) */
export const QUOTA_GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"] as const;
export type QuotaGroup = (typeof QUOTA_GROUPS)[number];
/** ทุกค่าของ SELL_CHANNELS ต้องมีกลุ่ม — TS บังคับครบตอน compile (ช่องทางใหม่ห้ามตก "ไม่มีเพดานกลุ่ม" เงียบ ๆ · รอบแก้ MINOR-5) */
const SELL_GROUP: Readonly<Record<SellChannel, QuotaGroup>> = {
  WEB: "WEB", LIFF: "WEB", EMBED: "WEB", CHAT_AI: "WEB", API: "WEB",
  COUNTER: "COUNTER", POS: "COUNTER",
  AGENT_PORTAL: "AGENT_PORTAL", AGENT_LINK: "AGENT_PORTAL", AGENT_API: "AGENT_PORTAL",
  OTA: "OTA", IMPORT: "OTA",
};
/** ค่าคอลัมน์ TicketOrder.channel เดิม */
const LEGACY_GROUP: Readonly<Record<"STAFF" | "ONLINE", QuotaGroup>> = { STAFF: "COUNTER", ONLINE: "WEB" };
const GROUP_OF: Readonly<Record<string, QuotaGroup>> = { ...SELL_GROUP, ...LEGACY_GROUP };
/** ช่องทางขาย (SELL_CHANNELS) หรือค่าคอลัมน์ TicketOrder.channel เดิม → กลุ่มของแถวโควตา · ไม่รู้จัก ⇒ null (= ไม่มีแถวช่องทางชั้นนั้น) */
export function quotaChannelOf(channel: string | null | undefined): QuotaGroup | null {
  return typeof channel === "string" && Object.prototype.hasOwnProperty.call(GROUP_OF, channel) ? GROUP_OF[channel] : null;
}
/** กลุ่มของ TicketHold (เก็บช่องทางดิบ · แปลงตอนอ่านทุกที่) */
export const groupOfHoldChannel = (channel: string | null | undefined): QuotaGroup | null => quotaChannelOf(channel);
/** กลุ่มของออเดอร์ = กลุ่มของ hold ที่ผูก (ทุกสถานะ) ไม่งั้นช่องทางเดิม — ตรงกับ ticket_v2_i1c */
export async function orderGroupTx(tx: Tx, g: Gate, orderId: string): Promise<QuotaGroup | null> {
  const rows = await tx.$queryRaw<{ channel: string; holdChannel: string | null }[]>`
    SELECT o."channel", h."channel" AS "holdChannel" FROM "TicketOrder" o
      LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId"
     WHERE o."id" = ${orderId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}`;
  const r = rows[0];
  if (!r) return null;
  return r.holdChannel !== null ? groupOfHoldChannel(r.holdChannel) : quotaChannelOf(legacyChannelOf(r.channel));
}

/** ช่องทางของเส้น createOrder เดิม → ช่องทางของแถวโควตา (OQ-K3 · ได้ค่ากลุ่มอยู่แล้ว) */
export function legacyChannelOf(channel: string | null | undefined): string {
  return channel === "ONLINE" ? "WEB" : "COUNTER";
}
/** ช่องทาง sellable → ค่าคอลัมน์ TicketOrder.channel เดิม (จอเดิมอ่าน STAFF/ONLINE) */
export function orderChannelOf(channel: string): "STAFF" | "ONLINE" {
  return channel === "COUNTER" || channel === "POS" ? "STAFF" : "ONLINE";
}

// ═══════════════════════ ผลพลาดในธุรกรรม ═══════════════════════
/** ชั้นที่ล้ม — เส้นเดิมใช้เลือกชื่อประเภทในข้อความ (OC-3) */
export type AbortLayer = "SESSION" | "TYPE_ALL" | "TYPE_CHANNEL" | "ALL_CHANNEL" | "HOLD" | "COPY" | "ORDER";
export class CapacityAbort extends Error {
  readonly code: SellErrorCode;
  readonly layer: AbortLayer;
  readonly ticketTypeId: string | null;
  readonly details?: Record<string, unknown>;
  constructor(code: SellErrorCode, layer: AbortLayer, ticketTypeId: string | null = null, details?: Record<string, unknown>) {
    super(`TICKET_CAPACITY:${code}`);
    this.name = "CapacityAbort";
    this.code = code;
    this.layer = layer;
    this.ticketTypeId = ticketTypeId;
    this.details = details;
  }
}
export const newId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, "")}`;

// ═══════════════════════ รอบ (ชั้น 1a) ═══════════════════════
export type SessionRow = {
  id: string;
  eventId: string;
  startsAt: Date;
  endsAt: Date | null;
  localDate: string;
  status: string;
  capacity: number | null;
  sold: number;
  held: number;
  reserved: number;
  cutoffAt: Date | null;
};
const SESSION_COLS = Prisma.raw(
  `"id", "eventId", "startsAt", "endsAt", to_char("localDate", 'YYYY-MM-DD') AS "localDate", "status", "capacity", "sold", "held", "reserved", "cutoffAt"`,
);

/** รอบเริ่มต้นของอีเวนต์ที่ยังไม่มีรอบ (แบบ backfill ข้อ 1 · ON CONFLICT DO NOTHING) + ผูกออเดอร์/ตั๋ว sessionId NULL ของอีเวนต์ (ข้อ 2) */
export async function ensureDefaultSessionTx(tx: Tx, g: Gate, eventId: string): Promise<void> {
  const made = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "TicketSession" ("id", "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", "status", "capacity", "sold", "held", "reserved", "version", "createdAt", "updatedAt")
    SELECT 'tks_' || md5(e."id" || '|' || e."startAt"::text), e."tenantId", e."unitId", e."id", e."startAt", e."endAt",
           ((e."startAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date,
           CASE e."status"::text WHEN 'ENDED' THEN 'CLOSED' WHEN 'CANCELLED' THEN 'CANCELLED' ELSE 'OPEN' END,
           NULL, 0, 0, 0, 0, now(), now()
      FROM "TicketEvent" e
     WHERE e."id" = ${eventId} AND e."tenantId" = ${g.tenantId} AND e."unitId" = ${g.unitId}
       AND NOT EXISTS (SELECT 1 FROM "TicketSession" s WHERE s."eventId" = e."id" AND s."tenantId" = e."tenantId")
    ON CONFLICT DO NOTHING
    RETURNING "id"`;
  const sid = made[0]?.id;
  if (!sid) return;
  await tx.$executeRaw`UPDATE "TicketOrder" SET "sessionId" = ${sid} WHERE "eventId" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sessionId" IS NULL`;
  await tx.$executeRaw`UPDATE "TicketAdmission" SET "sessionId" = ${sid} WHERE "eventId" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sessionId" IS NULL`;
}

/** รอบของอีเวนต์ (อ่านไม่ล็อก · เรียง startsAt) */
export async function sessionsOfEventTx(tx: Tx, g: Gate, eventId: string): Promise<SessionRow[]> {
  return tx.$queryRaw<SessionRow[]>`
    SELECT ${SESSION_COLS} FROM "TicketSession" WHERE "eventId" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "startsAt", "id"`;
}

/** รอบเริ่มต้นของอีเวนต์ (startsAt = TicketEvent.startAt · อ่านไม่ล็อก) */
export async function defaultSessionIdTx(tx: Tx, g: Gate, eventId: string): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT s."id" FROM "TicketSession" s JOIN "TicketEvent" e ON e."id" = s."eventId" AND e."tenantId" = s."tenantId" AND e."startAt" = s."startsAt"
     WHERE s."eventId" = ${eventId} AND s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId}`;
  return rows[0]?.id ?? null;
}

/** ชั้น 1a: ล็อกรอบ (เรียง id) */
export async function lockSessionsTx(tx: Tx, g: Gate, ids: readonly string[]): Promise<SessionRow[]> {
  const sorted = [...new Set(ids)].sort();
  if (!sorted.length) return [];
  return tx.$queryRaw<SessionRow[]>`
    SELECT ${SESSION_COLS} FROM "TicketSession" WHERE "id" = ANY(${sorted}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "id" FOR UPDATE`;
}

// ═══════════════════════ ชั้น E · สถานะอีเวนต์ (K1.2 a1 · ใบ §5.1–§5.2) ═══════════════════════
/**
 * ชั้น E: ล็อกแถวอีเวนต์ด้วย FOR NO KEY UPDATE (ห้าม FOR UPDATE/FOR SHARE — FK ของ INSERT ลูกขอ KEY SHARE บนแถวนี้หลังถือ 1a · เข้ากันได้เฉพาะ NO KEY UPDATE)
 * ขอก่อน 1a เสมอ (setEventStatus · updateEvent(เวลา) · addTicketType) · เส้นขาย/ยกเลิก/ตัวกวาดไม่ขอ E · คืน false = ไม่พบในร้าน/หน่วยนี้
 */
export async function lockEventTx(tx: Tx, g: Gate, eventId: string): Promise<boolean> {
  return (await lockEventModeTx(tx, g, eventId)) !== null;
}
/** ชั้น E เดียวกัน (คำสั่งเดิม · คอลัมน์ saleMode เพิ่ม · K1.2 a3 r1) · ไม่พบ ⇒ null */
export async function lockEventModeTx(tx: Tx, g: Gate, eventId: string): Promise<{ saleMode: string } | null> {
  const rows = await tx.$queryRaw<{ id: string; saleMode: string }[]>`
    SELECT "id", "saleMode" FROM "TicketEvent" WHERE "id" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR NO KEY UPDATE`;
  return rows[0] ? { saleMode: rows[0].saleMode } : null;
}
/** สถานะอีเวนต์ — SELECT ธรรมดา (ไม่มี FOR …) ใช้อ่านซ้ำหลังได้ 1a ในเส้นขาย (ถ้าล็อก = ขอ E หลังชั้นสูงกว่า ⇒ deadlock) · ไม่พบ ⇒ null */
export async function eventStatusTx(tx: Tx, g: Gate, eventId: string): Promise<string | null> {
  const rows = await tx.$queryRaw<{ status: string }[]>`
    SELECT "status"::text AS "status" FROM "TicketEvent" WHERE "id" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0]?.status ?? null;
}
/** อีเวนต์ปิดการขาย (ยกเลิก/จบ ⇒ ทุกรอบปิด โดยไม่ต้องเปลี่ยนสถานะรอบ) */
export const eventClosed = (status: string | null) => status === "ENDED" || status === "CANCELLED";
/** สถานะ + เก็บถาวร (+ saleMode · K1.2 a3-1) ของอีเวนต์ — SELECT ธรรมดา (ใช้หลังได้ 1a ในเส้น sellable · K1.2 a2) · คำสั่งเดียวเดิม */
export async function eventSaleStateTx(tx: Tx, g: Gate, eventId: string): Promise<{ status: string; archivedAt: Date | null; saleMode: string } | null> {
  const rows = await tx.$queryRaw<{ status: string; archivedAt: Date | null; saleMode: string }[]>`
    SELECT "status"::text AS "status", "archivedAt", "saleMode" FROM "TicketEvent" WHERE "id" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}

// ═══════════════════════ โหมด OPEN_DATED (K1.2 a3-1 · ใบ §8.2.4) ═══════════════════════
export const SALE_MODE_OPEN_DATED = "OPEN_DATED";
/** ⚖️ OQ261 สวิตช์ขายตั๋วไม่ระบุวัน (ชั้น UNIT · ค่าเริ่ม false ทุกแม่แบบ) */
export const OPEN_DATED_KEY = "ticket.sell.openDatedEnabled";
/** ค่าสวิตช์จากผลของ resolveSettings ที่ขอคีย์นี้ร่วมกับคีย์อื่น (ไม่เพิ่มคำสั่ง SQL) · ไม่ใช่ true = ปิด */
export const openDatedOf = (resolved: Record<string, { value: unknown } | undefined>): boolean => resolved[OPEN_DATED_KEY]?.value === true;
/** อ่านสวิตช์ของหน่วย (เฉพาะเมื่อรู้แล้วว่าอีเวนต์เป็น OPEN_DATED · ห้ามเรียกขณะถือล็อกชั้นใด) */
export async function openDatedEnabledOf(g: Gate): Promise<boolean> {
  return openDatedOf(await resolveSettings({ tenantId: g.tenantId }, [OPEN_DATED_KEY], { unitId: g.unitId }));
}
/**
 * ตัวช่วยกลางของเวลาปิดขาย (ที่เดียว · si cutoffOf/slotStatus · sc · แกน createOrder/ตัวห่อ):
 *   SESSION = cutoffAt ?? startsAt − K2 (เดิม) · OPEN_DATED = cutoffAt ?? endsAt (ไม่ใช้ K2 · A3-M3)
 */
export function effectiveCutoffOf(s: { startsAt: Date; endsAt: Date | null; cutoffAt: Date | null }, saleMode: string | null | undefined, k2Minutes: number): Date {
  if (saleMode === SALE_MODE_OPEN_DATED) return s.cutoffAt ?? s.endsAt ?? s.startsAt;
  return s.cutoffAt ?? new Date(s.startsAt.getTime() - k2Minutes * 60_000);
}
/** วันสุดท้าย (YYYY-MM-DD ไทย) ของช่วง [startsAt, endsAt) — สูตรเดียวกับ validityOf (L) · endsAt null ⇒ วันของ startsAt */
export function windowLastDayOf(s: { startsAt: Date; endsAt: Date | null }): string {
  const v = validityOf({ now: s.startsAt, startsAt: s.startsAt, endsAt: s.endsAt, validDays: null });
  return v ? v.lastDay : new Date(Math.floor((s.startsAt.getTime() + 7 * 3_600_000) / 86_400_000) * 86_400_000).toISOString().slice(0, 10);
}
/**
 * เส้น sellable ขายได้บนอีเวนต์นี้ไหม (K1.2 a2 · มติรอบ 4 QA2-1): ENDED/CANCELLED ⇒ "EVENT_CLOSED" · ไม่ PUBLISHED หรือเก็บถาวร ⇒ "EVENT_NOT_PUBLISHED" · ได้ ⇒ null
 * (createOrder เดิมไม่ใช้ตัวนี้ — ขายบน DRAFT ได้เหมือนเดิม)
 */
export function eventSellableBySellable(st: { status: string; archivedAt: Date | null } | null): "EVENT_CLOSED" | "EVENT_NOT_PUBLISHED" | null {
  if (!st) return "EVENT_NOT_PUBLISHED";
  if (eventClosed(st.status)) return "EVENT_CLOSED";
  if (st.status !== "PUBLISHED" || st.archivedAt !== null) return "EVENT_NOT_PUBLISHED";
  return null;
}
/** ตัวตรวจกลาง: รอล็อกเกิน lock_timeout (55P03 · ทั้ง raw P2010 meta และข้อความของ model op) ⇒ ผู้เรียกแปลงเป็น BUSY */
export function isLockTimeoutError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const o = e as { code?: unknown; message?: unknown; meta?: unknown };
  return /55P03|lock timeout/i.test(`${String(o.code ?? "")} ${String(o.message ?? "")} ${JSON.stringify(o.meta ?? "")}`);
}

// ═══════════════════════ แถวโควตา (ชั้น 1b) ═══════════════════════
export type QuotaRow = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number };
const QUOTA_COLS = Prisma.raw(`"id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held"`);

/**
 * แถว (type,"*") ที่ยังไม่มีของรอบนี้ ⇒ สร้างจาก TicketType.quota + ตัวนับ I-1 (ห้ามตีความว่าไม่จำกัด · ตรวจ B-3) · ต้องถือ 1a ของรอบแล้ว
 * คืนชุดประเภทที่เพิ่งสร้างแถว
 * สร้างแถวแล้ว ⇒ TicketSession.sold/held = Σ แถว (type,"*") ของรอบ ในธุรกรรมเดียวกัน (I-1 · รอบเพิ่งสร้างหรือมีอยู่แล้วก็ตาม · แถวอื่นของรอบนิ่งเพราะถือ 1a)
 */
export async function ensureStarRowsTx(tx: Tx, g: Gate, sessionId: string, typeIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(typeIds)].sort();
  if (!ids.length) return new Set();
  const made = await tx.$queryRaw<{ ticketTypeId: string; sold: number; held: number }[]>`
    INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
    SELECT 'tkq_' || md5(s."id" || '|' || t."id"), t."tenantId", t."unitId", s."id", t."id", '*', t."quota", i."sold", i."held", now(), now()
      FROM "TicketType" t
      JOIN "TicketSession" s ON s."id" = ${sessionId} AND s."tenantId" = t."tenantId" AND s."unitId" = t."unitId" AND s."eventId" = t."eventId"
      CROSS JOIN LATERAL ticket_v2_i1(s."tenantId", s."unitId", s."id", t."id") i
     WHERE t."id" = ANY(${ids}::text[]) AND t."tenantId" = ${g.tenantId} AND t."unitId" = ${g.unitId}
       AND NOT EXISTS (SELECT 1 FROM "TicketChannelQuota" q WHERE q."sessionId" = s."id" AND q."ticketTypeId" = t."id" AND q."channel" = '*' AND q."tenantId" = t."tenantId")
    ON CONFLICT DO NOTHING
    RETURNING "ticketTypeId", "sold", "held"`;
  if (made.length) {
    // เขียนเฉพาะเมื่อค่าต่าง (ไม่ bump version เปล่า) · คืนค่าก่อนแก้ (CTE o อ่าน snapshot เดียวกับคำสั่ง) เพื่อแยก "ยอดแถวใหม่" กับ "ซ่อมยอดเพี้ยน"
    const upd = await tx.$queryRaw<{ oldSold: number; oldHeld: number; sold: number; held: number }[]>`
      WITH o AS (SELECT "sold", "held" FROM "TicketSession" WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}),
           c AS (SELECT COALESCE(sum(q."sold"), 0)::int AS "sold", COALESCE(sum(q."held"), 0)::int AS "held" FROM "TicketChannelQuota" q
                  WHERE q."sessionId" = ${sessionId} AND q."tenantId" = ${g.tenantId} AND q."channel" = '*' AND q."ticketTypeId" IS NOT NULL)
      UPDATE "TicketSession" s SET "sold" = c."sold", "held" = c."held", "version" = s."version" + 1, "updatedAt" = now()
        FROM c, o
       WHERE s."id" = ${sessionId} AND s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId} AND (s."sold", s."held") IS DISTINCT FROM (c."sold", c."held")
      RETURNING o."sold" AS "oldSold", o."held" AS "oldHeld", s."sold", s."held"`;
    const u = upd[0];
    const addSold = made.reduce((a, r) => a + Number(r.sold), 0), addHeld = made.reduce((a, r) => a + Number(r.held), 0);
    if (u && (Number(u.sold) - Number(u.oldSold) !== addSold || Number(u.held) - Number(u.oldHeld) !== addHeld)) {
      // รอบแก้ MINOR-1: ยอดรอบเดิม ≠ Σ แถว (type,"*") ⇒ ซ่อมเป็น Σ แล้วบันทึกร่องรอย (ไม่กลบเงียบ)
      await logOps("WARN", "ticket.counters", "ยอดรอบไม่ตรงผลรวมแถวโควตา — ตั้งตามผลรวมแล้ว", {
        tenantId: g.tenantId,
        detail: `session=${sessionId} sold ${u.oldSold}→${u.sold} held ${u.oldHeld}→${u.held} แถวใหม่ sold ${addSold} held ${addHeld}`,
      });
    }
  }
  return new Set(made.map((r) => r.ticketTypeId));
}

/**
 * K1.2 a2 (MINOR-6): แถว (type,"*") ของประเภทเดียวบนหลายรอบด้วยคำสั่งเดียว (I-1 · ON CONFLICT DO NOTHING) + ตั้งยอดรอบ = Σ แบบ ensureStarRowsTx
 * เฉพาะรอบที่ค่าต่าง · ยอดเดิม + แถวใหม่ ≠ Σ ⇒ logOps WARN · ต้องถือ 1a ของทุกรอบ (หรือรอบใหม่ที่ธุรกรรมนี้สร้าง) · คืนจำนวนแถวที่สร้าง + มียอด ≠ 0 ไหม
 */
export async function ensureStarRowsManyTx(tx: Tx, g: Gate, sessionIds: readonly string[], typeId: string): Promise<{ created: number; nonZero: boolean }> {
  const ids = [...new Set(sessionIds)].sort();
  if (!ids.length) return { created: 0, nonZero: false };
  const made = await tx.$queryRaw<{ sessionId: string; sold: number; held: number }[]>`
    INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
    SELECT 'tkq_' || md5(s."id" || '|' || t."id"), t."tenantId", t."unitId", s."id", t."id", '*', t."quota", i."sold", i."held", now(), now()
      FROM "TicketSession" s
      JOIN "TicketType" t ON t."id" = ${typeId} AND t."tenantId" = s."tenantId" AND t."unitId" = s."unitId" AND t."eventId" = s."eventId"
      CROSS JOIN LATERAL ticket_v2_i1(s."tenantId", s."unitId", s."id", t."id") i
     WHERE s."id" = ANY(${ids}::text[]) AND s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId}
       AND NOT EXISTS (SELECT 1 FROM "TicketChannelQuota" q WHERE q."sessionId" = s."id" AND q."ticketTypeId" = t."id" AND q."channel" = '*' AND q."tenantId" = s."tenantId")
    ON CONFLICT DO NOTHING
    RETURNING "sessionId", "sold", "held"`;
  if (!made.length) return { created: 0, nonZero: false };
  const touched = [...new Set(made.map((r) => r.sessionId))].sort();
  const upd = await tx.$queryRaw<{ id: string; oldSold: number; oldHeld: number; sold: number; held: number }[]>`
    WITH o AS (SELECT "id", "sold", "held" FROM "TicketSession" WHERE "id" = ANY(${touched}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}),
         c AS (SELECT q."sessionId" AS "id", COALESCE(sum(q."sold"), 0)::int AS "sold", COALESCE(sum(q."held"), 0)::int AS "held" FROM "TicketChannelQuota" q
                WHERE q."sessionId" = ANY(${touched}::text[]) AND q."tenantId" = ${g.tenantId} AND q."channel" = '*' AND q."ticketTypeId" IS NOT NULL GROUP BY q."sessionId")
    UPDATE "TicketSession" s SET "sold" = c."sold", "held" = c."held", "version" = s."version" + 1, "updatedAt" = now()
      FROM c, o
     WHERE s."id" = c."id" AND o."id" = s."id" AND s."tenantId" = ${g.tenantId} AND s."unitId" = ${g.unitId} AND (s."sold", s."held") IS DISTINCT FROM (c."sold", c."held")
    RETURNING s."id", o."sold" AS "oldSold", o."held" AS "oldHeld", s."sold", s."held"`;
  const addBy = new Map<string, { sold: number; held: number }>();
  for (const r of made) addBy.set(r.sessionId, { sold: Number(r.sold), held: Number(r.held) });
  const drift = upd.filter((u) => {
    const a = addBy.get(u.id) ?? { sold: 0, held: 0 };
    return Number(u.sold) - Number(u.oldSold) !== a.sold || Number(u.held) - Number(u.oldHeld) !== a.held;
  });
  if (drift.length) {
    await logOps("WARN", "ticket.counters", "ยอดรอบไม่ตรงผลรวมแถวโควตา — ตั้งตามผลรวมแล้ว", {
      tenantId: g.tenantId,
      detail: drift.slice(0, 20).map((u) => `session=${u.id} sold ${u.oldSold}→${u.sold} held ${u.oldHeld}→${u.held}`).join(" · "),
    });
  }
  return { created: made.length, nonZero: made.some((r) => Number(r.sold) !== 0 || Number(r.held) !== 0) };
}

/** ชั้น 1b ของคำสั่งโควตาประเภท: แถว (type,"*") ของทุกรอบในชุด — คำสั่งเดียว ORDER BY id FOR UPDATE (K1.2 a2 · ลดเวลาถือ 1a) */
export async function lockStarRowsTx(tx: Tx, g: Gate, sessionIds: readonly string[] | null, typeId: string): Promise<QuotaRow[]> {
  const ids = sessionIds ? [...new Set(sessionIds)] : null;
  return tx.$queryRaw<QuotaRow[]>`
    SELECT ${QUOTA_COLS} FROM "TicketChannelQuota"
     WHERE "ticketTypeId" = ${typeId} AND "channel" = '*' AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
       AND (${ids === null} OR "sessionId" = ANY(${ids ?? []}::text[]))
     ORDER BY "id" FOR UPDATE`;
}

/**
 * ชั้น 1b: ล็อกแถว (type,"*") + (type,กลุ่ม) + (null,กลุ่ม) ของประเภทเหล่านี้ (เรียง id ครั้งเดียว) · groups ว่าง ⇒ เฉพาะ (type,"*")
 * K1.2 a1: หาแถวช่องทางด้วยกลุ่ม ไม่ใช่ lines[].rowIds (แถวที่สร้าง/ลบระหว่างมี hold ⇒ ปล่อย/แปลงไม่ล้ม)
 */
export async function lockQuotaRowsTx(tx: Tx, g: Gate, sessionId: string, typeIds: readonly string[], groups: readonly (string | null)[]): Promise<QuotaRow[]> {
  const ids = [...new Set(typeIds)];
  const gs = [...new Set(groups.filter((x): x is string => typeof x === "string"))];
  return tx.$queryRaw<QuotaRow[]>`
    SELECT ${QUOTA_COLS} FROM "TicketChannelQuota"
     WHERE "sessionId" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
       AND (("ticketTypeId" = ANY(${ids}::text[]) AND ("channel" = '*' OR "channel" = ANY(${gs}::text[])))
            OR ("ticketTypeId" IS NULL AND "channel" = ANY(${gs}::text[])))
     ORDER BY "id" FOR UPDATE`;
}

/** อ่านแถวของรอบ (ไม่ล็อก) — ตัวอ่าน */
export async function quotaRowsOfSessionsTx(tx: Tx, g: Gate, sessionIds: readonly string[]): Promise<QuotaRow[]> {
  const ids = [...new Set(sessionIds)];
  if (!ids.length) return [];
  return tx.$queryRaw<QuotaRow[]>`
    SELECT ${QUOTA_COLS} FROM "TicketChannelQuota" WHERE "sessionId" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "ticketTypeId" NULLS LAST, "channel", "id"`;
}

/** I-1 ของ (รอบ, ประเภท) ที่ยังไม่มีแถว (ตัวอ่าน · ไม่เขียน) */
export async function i1CountsTx(tx: Tx, g: Gate, sessionId: string, typeId: string): Promise<{ sold: number; held: number }> {
  const rows = await tx.$queryRaw<{ sold: number; held: number }[]>`SELECT "sold", "held" FROM ticket_v2_i1(${g.tenantId}, ${g.unitId}, ${sessionId}, ${typeId})`;
  return { sold: Number(rows[0]?.sold ?? 0), held: Number(rows[0]?.held ?? 0) };
}

// ═══════════════════════ ประเภท (ชั้น 1b′) ═══════════════════════
// K1.2 a4 ▸ หยุดเขียนสำเนา TicketType.sold (คอลัมน์คงอยู่ · ไม่มีผู้อ่าน/ผู้เขียน) · ตัวนับจริง = แถว (type,"*") / I-1 ◂
export type TypeRow = {
  id: string; eventId: string; name: string; nameEn: string | null; description: string | null; priceSatang: number; quota: number; active: boolean; sortOrder: number;
  validDays: number | null; maxEntries: number; // K1.2 a3-1 ▸ ตั๋วไม่ระบุวัน (คำสั่งเดิม · เพิ่มคอลัมน์) ◂
};
const TYPE_COLS = Prisma.raw(`"id", "eventId", "name", "nameEn", "description", "priceSatang", "quota", "active", "sortOrder", "validDays", "maxEntries"`);

/**
 * ชั้น 1b′: ล็อกประเภท (เรียง id) แบบ FOR SHARE — ต้องถือ 1a แล้ว · เส้นขาย/ถือ/ยกเลิก/ตัวกวาด/คำสั่งรอบ (K1.2 a4 · ผลตรวจ B-2)
 * ขายต่างรอบของประเภทเดียวไม่รอกันที่ชั้นนี้ · ยังรอคำสั่งที่ถือ FOR UPDATE (updateTicketType{quota} · setTypeDefaultQuota) และ UPDATE แถวประเภท (deactivateTicketType)
 */
export async function lockTypesTx(tx: Tx, g: Gate, typeIds: readonly string[]): Promise<Map<string, TypeRow>> {
  const ids = [...new Set(typeIds)].sort();
  if (!ids.length) return new Map();
  const rows = await tx.$queryRaw<TypeRow[]>`
    SELECT ${TYPE_COLS} FROM "TicketType" WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "id" FOR SHARE`;
  return new Map(rows.map((r) => [r.id, r]));
}
/** ชั้น 1b′ แบบ FOR UPDATE (เรียง id) — เฉพาะคำสั่งที่เปลี่ยนแถวประเภท/โควตาทุกรอบ: updateTicketType{quota} · setTypeDefaultQuota (K1.2 a4) */
export async function lockTypesForUpdateTx(tx: Tx, g: Gate, typeIds: readonly string[]): Promise<Map<string, TypeRow>> {
  const ids = [...new Set(typeIds)].sort();
  if (!ids.length) return new Map();
  const rows = await tx.$queryRaw<TypeRow[]>`
    SELECT ${TYPE_COLS} FROM "TicketType" WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "id" FOR UPDATE`;
  return new Map(rows.map((r) => [r.id, r]));
}
/** อ่านประเภท (ไม่ล็อก) */
export async function readTypesTx(tx: Tx, g: Gate, typeIds: readonly string[]): Promise<Map<string, TypeRow>> {
  const ids = [...new Set(typeIds)];
  if (!ids.length) return new Map();
  const rows = await tx.$queryRaw<TypeRow[]>`SELECT ${TYPE_COLS} FROM "TicketType" WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return new Map(rows.map((r) => [r.id, r]));
}
/** ประเภททั้งหมดของอีเวนต์ (ไม่ล็อก · เรียง sortOrder, createdAt) */
export async function typesOfEventTx(tx: Tx, g: Gate, eventId: string): Promise<TypeRow[]> {
  return tx.$queryRaw<TypeRow[]>`
    SELECT ${TYPE_COLS} FROM "TicketType" WHERE "eventId" = ${eventId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} ORDER BY "sortOrder", "createdAt", "id"`;
}

// ═══════════════════════ คำสั่งตัวนับ (คำสั่งเดียวต่อแถว · CC §D.0/§D.1) ═══════════════════════
export type CounterOp = "SELL" | "HOLD" | "CONVERT" | "RELEASE" | "UNSELL";

/** รอบ: SELL/HOLD ตรวจ capacity (NULL = ไม่มีเพดาน · OQ-K2) · CONVERT/RELEASE/UNSELL ตรวจไม่ติดลบ */
export async function sessionCounterTx(tx: Tx, g: Gate, sessionId: string, op: CounterOp, n: number): Promise<void> {
  if (n <= 0) return;
  const rows =
    op === "SELL"
      ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketSession" SET "sold" = "sold" + ${n}, "version" = "version" + 1, "updatedAt" = now()
          WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND ("capacity" IS NULL OR "sold" + "held" + "reserved" + ${n} <= "capacity") RETURNING "id"`
      : op === "HOLD"
        ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketSession" SET "held" = "held" + ${n}, "version" = "version" + 1, "updatedAt" = now()
          WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND ("capacity" IS NULL OR "sold" + "held" + "reserved" + ${n} <= "capacity") RETURNING "id"`
        : op === "CONVERT"
          ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketSession" SET "held" = "held" - ${n}, "sold" = "sold" + ${n}, "version" = "version" + 1, "updatedAt" = now()
          WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${n} RETURNING "id"`
          : op === "RELEASE"
            ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketSession" SET "held" = "held" - ${n}, "version" = "version" + 1, "updatedAt" = now()
          WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${n} RETURNING "id"`
            : await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketSession" SET "sold" = "sold" - ${n}, "version" = "version" + 1, "updatedAt" = now()
          WHERE "id" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" >= ${n} RETURNING "id"`;
  if (!rows.length) throw new CapacityAbort(op === "SELL" || op === "HOLD" ? "SOLD_OUT" : "STATE_CONFLICT", "SESSION");
}

/** แถวโควตา: SELL/HOLD ตรวจ sold + held + n ≤ quota · อื่นตรวจไม่ติดลบ · 0 แถว ⇒ (type,"*") SOLD_OUT · แถวช่องทาง INSUFFICIENT_ALLOTMENT */
export async function quotaCounterTx(tx: Tx, g: Gate, row: Pick<QuotaRow, "id" | "ticketTypeId" | "channel">, op: CounterOp, n: number): Promise<void> {
  if (n <= 0) return;
  const id = row.id;
  const rows =
    op === "SELL"
      ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketChannelQuota" SET "sold" = "sold" + ${n}, "updatedAt" = now()
          WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" + "held" + ${n} <= "quota" RETURNING "id"`
      : op === "HOLD"
        ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketChannelQuota" SET "held" = "held" + ${n}, "updatedAt" = now()
          WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" + "held" + ${n} <= "quota" RETURNING "id"`
        : op === "CONVERT"
          ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketChannelQuota" SET "held" = "held" - ${n}, "sold" = "sold" + ${n}, "updatedAt" = now()
          WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${n} RETURNING "id"`
          : op === "RELEASE"
            ? await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketChannelQuota" SET "held" = "held" - ${n}, "updatedAt" = now()
          WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${n} RETURNING "id"`
            : await tx.$queryRaw<{ id: string }[]>`UPDATE "TicketChannelQuota" SET "sold" = "sold" - ${n}, "updatedAt" = now()
          WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" >= ${n} RETURNING "id"`;
  if (!rows.length) {
    const layer: AbortLayer = row.channel === "*" ? "TYPE_ALL" : row.ticketTypeId ? "TYPE_CHANNEL" : "ALL_CHANNEL";
    const code: SellErrorCode = op === "SELL" || op === "HOLD" ? (layer === "TYPE_ALL" ? "SOLD_OUT" : "INSUFFICIENT_ALLOTMENT") : "STATE_CONFLICT";
    throw new CapacityAbort(code, layer, row.ticketTypeId);
  }
}

// ═══════════════════════ ขาย/ถือ (เส้น createOrder · hold · reserveInTx) ═══════════════════════
export type SaleLine = { ticketTypeId: string; qty: number };
export type LockedSale = { session: SessionRow; rows: QuotaRow[]; types: Map<string, TypeRow> };
/** แถวที่ตัวนับของบรรทัดหนึ่งแตะ — จดใน TicketHold.lines[].rowIds เพื่อดูย้อนหลังเท่านั้น (K1.2 a1: ไม่ใช้ตัดสิน · ปล่อย/แปลงหาแถวด้วยกลุ่ม) */
export type LineRows = { ticketTypeId: string; qty: number; rowIds: string[] };

/**
 * ล็อกตามลำดับ 1a → (สร้างแถว (type,"*") ที่ขาด) → 1b → 1b′ ของการขาย/ถือบนรอบเดียว · คืนแถวที่ล็อกแล้วให้ผู้เรียกตรวจสถานะ/ประเภท
 * รอบไม่พบ ⇒ null (ผู้เรียกแปลงเป็น "ไม่พบ") · 1b′ = FOR SHARE (K1.2 a4)
 */
export async function lockForSaleTx(tx: Tx, g: Gate, sessionId: string, typeIds: readonly string[], group: string | null): Promise<LockedSale | null> {
  const [session] = await lockSessionsTx(tx, g, [sessionId]);
  if (!session) return null;
  await ensureStarRowsTx(tx, g, session.id, typeIds);
  const rows = await lockQuotaRowsTx(tx, g, session.id, typeIds, [group]);
  const types = await lockTypesTx(tx, g, typeIds);
  return { session, rows, types };
}

/**
 * ตัวนับของการขาย (SELL) หรือถือ (HOLD) — ต้องผ่าน lockForSaleTx แล้ว · ลำดับ: รอบ (รวม) → ต่อบรรทัด (type,"*") → (type,กลุ่ม) → (null,กลุ่ม) (รวม)
 * ล้ม ⇒ throw CapacityAbort (layer + ticketTypeId ของชั้นที่ล้ม · ชั้นรวมใช้ประเภทของบรรทัดแรก — OC-3)
 */
export async function applySaleTx(tx: Tx, g: Gate, locked: LockedSale, lines: readonly SaleLine[], group: string | null, op: "SELL" | "HOLD"): Promise<LineRows[]> {
  const first = lines[0]?.ticketTypeId ?? null;
  const total = lines.reduce((s, l) => s + l.qty, 0);
  try {
    await sessionCounterTx(tx, g, locked.session.id, op, total);
  } catch (e) {
    if (e instanceof CapacityAbort) throw new CapacityAbort(e.code, "SESSION", first);
    throw e;
  }
  const all = group ? (locked.rows.find((r) => r.ticketTypeId === null && r.channel === group) ?? null) : null;
  const out: LineRows[] = [];
  for (const l of lines) {
    const star = locked.rows.find((r) => r.ticketTypeId === l.ticketTypeId && r.channel === "*");
    if (!star) throw new CapacityAbort("STATE_CONFLICT", "TYPE_ALL", l.ticketTypeId);
    const chRow = group ? locked.rows.find((r) => r.ticketTypeId === l.ticketTypeId && r.channel === group) : undefined;
    await quotaCounterTx(tx, g, star, op, l.qty);
    if (chRow) await quotaCounterTx(tx, g, chRow, op, l.qty);
    out.push({ ticketTypeId: l.ticketTypeId, qty: l.qty, rowIds: [star.id, ...(chRow ? [chRow.id] : []), ...(all ? [all.id] : [])] });
  }
  if (all) {
    try {
      await quotaCounterTx(tx, g, all, op, total);
    } catch (e) {
      if (e instanceof CapacityAbort) throw new CapacityAbort(e.code, "ALL_CHANNEL", first);
      throw e;
    }
  }
  return out;
}

// ═══════════════════════ ปล่อย/แปลง/คืน ตามแถวที่จดไว้ ═══════════════════════
export type HoldLine = { ticketTypeId: string; qty: number; rowIds: string[] };
/** บรรทัดของ TicketHold.lines (รับรูปฟิกซ์เจอร์เก่า { ticketTypeId|paxTypeId, qty } — ไม่มี rowIds ⇒ แถว (type,"*") ของรอบ) */
export function holdLinesOf(raw: unknown): HoldLine[] {
  if (!Array.isArray(raw)) return [];
  const out: HoldLine[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const typeId = typeof o.ticketTypeId === "string" ? o.ticketTypeId : typeof o.paxTypeId === "string" ? o.paxTypeId : null;
    const qty = typeof o.qty === "number" && Number.isInteger(o.qty) ? o.qty : 0;
    if (!typeId || qty <= 0) continue;
    out.push({ ticketTypeId: typeId, qty, rowIds: Array.isArray(o.rowIds) ? o.rowIds.filter((r): r is string => typeof r === "string") : [] });
  }
  return out;
}

/** แถวที่ตัวนับของประเภทหนึ่งในกลุ่มหนึ่งแตะ (จากแถวที่ล็อกแล้ว): (type,"*") บังคับ · (type,กลุ่ม) · (null,กลุ่ม) ถ้ามี */
function groupRowsOf(rows: readonly QuotaRow[], sessionId: string, typeId: string, group: string | null): { star: QuotaRow | undefined; extra: QuotaRow[] } {
  const mine = rows.filter((r) => r.sessionId === sessionId);
  const star = mine.find((r) => r.ticketTypeId === typeId && r.channel === "*");
  const extra = group ? mine.filter((r) => r.channel === group && (r.ticketTypeId === typeId || r.ticketTypeId === null)) : [];
  return { star, extra };
}

/**
 * ตัวนับของ hold — RELEASE (held −) · CONVERT (held → sold) · แถวที่แตะ = (type,"*") + (type,กลุ่มของ hold) + (null,กลุ่มของ hold) ที่ล็อกไว้ (ใบ K1.2 §3)
 * ไม่มีแถวช่องทาง = ข้าม · ไม่มี (type,"*") = STATE_CONFLICT · (null,กลุ่ม) ได้ qty ของแต่ละบรรทัด (รวม = ตอนถือ)
 */
export async function applyHoldLinesTx(tx: Tx, g: Gate, sessionId: string, rows: readonly QuotaRow[], lines: readonly HoldLine[], op: "RELEASE" | "CONVERT", group: string | null): Promise<void> {
  const total = lines.reduce((s, l) => s + l.qty, 0);
  await sessionCounterTx(tx, g, sessionId, op, total);
  for (const l of lines) {
    const { star, extra } = groupRowsOf(rows, sessionId, l.ticketTypeId, group);
    if (!star) throw new CapacityAbort("STATE_CONFLICT", "TYPE_ALL", l.ticketTypeId);
    for (const r of [star, ...extra]) await quotaCounterTx(tx, g, r, op, l.qty);
  }
}

// ═══════════════════════ ยกเลิกออเดอร์ (เส้นเดิม cancelOrder + sellable cancel · มติ 2.8 BLOCKER-1) ═══════════════════════
export type CancelOutcome = { cancelled: boolean; wasPaid: boolean; status: string | null };
type OrderHead = { id: string; status: string; eventId: string; sessionId: string | null; holdId: string | null; channel: string };
type AdmRow = { ticketTypeId: string; sessionId: string | null; n: number };

async function orderHeadTx(tx: Tx, g: Gate, orderId: string): Promise<OrderHead | null> {
  const rows = await tx.$queryRaw<OrderHead[]>`
    SELECT "id", "status"::text AS "status", "eventId", "sessionId", "holdId", "channel" FROM "TicketOrder" WHERE "id" = ${orderId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
/** ตั๋วไม่ VOID ของออเดอร์ ต่อ (รอบที่นับตาม I-1, ประเภท) — รอบของตั๋วถ้าเป็นของอีเวนต์ของประเภท ไม่งั้นรอบเริ่มต้นของอีเวนต์ของประเภท */
async function liveAdmissionsTx(tx: Tx, g: Gate, orderId: string): Promise<{ rows: AdmRow[]; eventsWithoutSession: string[] }> {
  const rows = await tx.$queryRaw<{ ticketTypeId: string; sessionId: string | null; eventId: string; n: number }[]>`
    SELECT a."ticketTypeId", COALESCE(own."id", d."id") AS "sessionId", t."eventId", count(*)::int AS "n"
      FROM "TicketAdmission" a
      JOIN "TicketType" t ON t."id" = a."ticketTypeId" AND t."tenantId" = a."tenantId"
      JOIN "TicketEvent" e ON e."id" = t."eventId" AND e."tenantId" = t."tenantId"
      LEFT JOIN "TicketSession" own ON own."id" = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId"
      LEFT JOIN "TicketSession" d ON d."eventId" = t."eventId" AND d."tenantId" = t."tenantId" AND d."startsAt" = e."startAt"
     WHERE a."orderId" = ${orderId} AND a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId} AND a."status"::text <> 'VOID'
     GROUP BY 1, 2, 3`;
  return { rows: rows.map((r) => ({ ticketTypeId: r.ticketTypeId, sessionId: r.sessionId, n: Number(r.n) })), eventsWithoutSession: [...new Set(rows.filter((r) => !r.sessionId).map((r) => r.eventId))] };
}

/**
 * ยกเลิกออเดอร์ในธุรกรรมของผู้เรียก — อ่านไม่ล็อก → 1a (ทุกรอบที่เกี่ยว · เรียง id) → 1b → 1b′ → อ่านสถานะซ้ำ →
 *   2a: hold ACTIVE ⇒ CAS RELEASED + คืน held ตามบรรทัดที่ RETURNING (BLOCKER-1) · ไม่มี/ไม่ ACTIVE ⇒ unsell ตามตั๋วไม่ VOID ต่อประเภท →
 *   2b: claim ออเดอร์ (CAS) → void ตั๋ว
 * onlyPending: ออเดอร์ PAID ⇒ ไม่เขียน คืน status "PAID" (sellable ⇒ REQUIRES_APPROVAL) · ไม่พบ ⇒ throw ORDER_NOT_FOUND (ข้อความเดิม)
 * ข้อมูลไม่คงที่ (ตัวนับน้อยกว่าที่ต้องคืน) ⇒ throw CapacityAbort STATE_CONFLICT (rollback ทั้งธุรกรรม · เส้นเดิม = ข้อผิดพลาดไม่คาด)
 */
export async function cancelOrderInTx(tx: Tx, g: Gate, orderId: string, opts: { now: Date; onlyPending: boolean; reason: string }): Promise<CancelOutcome> {
  const head = await orderHeadTx(tx, g, orderId);
  if (!head) throw new Error("ORDER_NOT_FOUND");
  if (head.status === "CANCELLED") return { cancelled: false, wasPaid: false, status: head.status };
  if (opts.onlyPending && head.status !== "PENDING") return { cancelled: false, wasPaid: false, status: head.status };

  let adm = await liveAdmissionsTx(tx, g, orderId);
  if (adm.eventsWithoutSession.length) {
    for (const ev of adm.eventsWithoutSession.sort()) await ensureDefaultSessionTx(tx, g, ev);
    adm = await liveAdmissionsTx(tx, g, orderId);
  }
  const hold = head.holdId
    ? ((await tx.$queryRaw<{ id: string; sessionId: string; lines: unknown; channel: string }[]>`
        SELECT "id", "sessionId", "lines", "channel" FROM "TicketHold" WHERE "id" = ${head.holdId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0] ?? null)
    : null;
  const hLines = hold ? holdLinesOf(hold.lines) : [];

  // ── 1a ──
  const sessionIds = [...new Set([...adm.rows.map((r) => r.sessionId).filter((s): s is string => !!s), ...(hold ? [hold.sessionId] : [])])].sort();
  await lockSessionsTx(tx, g, sessionIds);
  // อ่านซ้ำหลังได้ล็อกรอบ (ผู้ยกเลิก/ตัวกวาดทุกตัวถือ 1a ก่อนเปลี่ยนสถานะ) — ใช้ออกเร็วเท่านั้น · สถานะที่ตัดสินจริงอ่านด้วย FOR UPDATE ที่ 2b ข้างล่าง (markPaid ไม่ถือ 1a)
  const now = await orderHeadTx(tx, g, orderId);
  if (!now || now.status === "CANCELLED") return { cancelled: false, wasPaid: false, status: now?.status ?? null };
  if (opts.onlyPending && now.status !== "PENDING") return { cancelled: false, wasPaid: false, status: now.status };
  adm = await liveAdmissionsTx(tx, g, orderId);

  // ── 1b (แถว (type,"*") ของทุกคู่ + แถวกลุ่มของออเดอร์ (K1.2 a1 · = orderGroupTx: กลุ่มของ hold ที่ผูก ไม่งั้นช่องทางเดิม)) → 1b′ ──
  const group = await orderGroupTx(tx, g, orderId);
  const bySession = new Map<string, Set<string>>();
  for (const r of adm.rows) if (r.sessionId) bySession.set(r.sessionId, (bySession.get(r.sessionId) ?? new Set()).add(r.ticketTypeId));
  if (hold) for (const l of hLines) bySession.set(hold.sessionId, (bySession.get(hold.sessionId) ?? new Set()).add(l.ticketTypeId));
  const rowsBySession = new Map<string, QuotaRow[]>();
  for (const sid of [...bySession.keys()].sort()) await ensureStarRowsTx(tx, g, sid, [...(bySession.get(sid) ?? [])]);
  for (const sid of [...bySession.keys()].sort()) {
    rowsBySession.set(sid, await lockQuotaRowsTx(tx, g, sid, [...(bySession.get(sid) ?? [])], [group]));
  }
  const typeIds = [...new Set([...adm.rows.map((r) => r.ticketTypeId), ...hLines.map((l) => l.ticketTypeId)])];
  await lockTypesTx(tx, g, typeIds);

  // ── 2a ── (CAS hold ก่อน · ลำดับล็อก 2a → 2b)
  const released = hold
    ? await tx.$queryRaw<{ id: string; sessionId: string; lines: unknown }[]>`
        UPDATE "TicketHold" SET "status" = 'RELEASED', "releasedReason" = ${opts.reason}, "updatedAt" = now()
         WHERE "id" = ${hold.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE'
        RETURNING "id", "sessionId", "lines"`
    : [];
  // ── 2b ── ล็อกแถวออเดอร์แล้วอ่านสถานะ (รอบแก้ MAJOR-1): markPaid ไม่ถือ 1a จึงเปลี่ยน PENDING → PAID ได้ระหว่างที่เส้นนี้รอ 1b′ ·
  //   สถานะที่ใช้ตัดสิน (wasPaid · onlyPending) มาจากแถวที่ล็อกแล้วเท่านั้น — markPaid ที่มาหลังจากนี้รอจน commit แล้วพบ CANCELLED (ไม่ทำอะไร)
  //   ก่อนเขียนตัวนับใด ๆ (ตัวนับแถว 1a/1b ที่ล็อกไว้แล้ว — การ UPDATE ภายหลังไม่ใช่การขอล็อกใหม่ · CC §D.1)
  const lockedOrder = await tx.$queryRaw<{ status: string }[]>`
    SELECT "status"::text AS "status" FROM "TicketOrder" WHERE "id" = ${orderId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`;
  const status = lockedOrder[0]?.status ?? null;
  if (!status || status === "CANCELLED") {
    if (released[0]) throw new CapacityAbort("STATE_CONFLICT", "ORDER"); // ปล่อย hold แล้วแต่ออเดอร์หาย/ยกเลิกไปแล้ว = ข้อมูลไม่คงที่ ⇒ ย้อนทั้งหมด
    return { cancelled: false, wasPaid: false, status };
  }
  if (opts.onlyPending && status !== "PENDING") {
    if (released[0]) throw new CapacityAbort("REQUIRES_APPROVAL", "ORDER"); // ย้อนการปล่อย hold (sellable ⇒ REQUIRES_APPROVAL)
    return { cancelled: false, wasPaid: false, status };
  }
  if (released[0]) {
    const s = released[0].sessionId;
    await applyHoldLinesTx(tx, g, s, rowsBySession.get(s) ?? [], holdLinesOf(released[0].lines), "RELEASE", group);
  } else {
    for (const r of adm.rows) {
      if (!r.sessionId) throw new CapacityAbort("STATE_CONFLICT", "SESSION", r.ticketTypeId);
      const { star, extra } = groupRowsOf(rowsBySession.get(r.sessionId) ?? [], r.sessionId, r.ticketTypeId, group);
      if (!star) throw new CapacityAbort("STATE_CONFLICT", "TYPE_ALL", r.ticketTypeId);
      await sessionCounterTx(tx, g, r.sessionId, "UNSELL", r.n);
      await quotaCounterTx(tx, g, star, "UNSELL", r.n);
      for (const x of extra) await quotaCounterTx(tx, g, x, "UNSELL", r.n); // แถวกลุ่มของออเดอร์ (ไม่มี = ข้าม)
    }
  }

  // ── 2b (แถวล็อกแล้ว) ──
  const claim = await tx.ticketOrder.updateMany({
    where: { id: orderId, tenantId: g.tenantId, unitId: g.unitId, status: opts.onlyPending ? "PENDING" : { not: "CANCELLED" } },
    data: { status: "CANCELLED", cancelledAt: opts.now },
  });
  if (claim.count === 0) throw new CapacityAbort("STATE_CONFLICT", "ORDER");
  await tx.ticketAdmission.updateMany({ where: { orderId, tenantId: g.tenantId, unitId: g.unitId, status: { not: "VOID" } }, data: { status: "VOID" } });
  return { cancelled: true, wasPaid: status === "PAID", status: "CANCELLED" };
}

// ═══════════════════════ ตัวกวาดที่ถือหมดเวลา ต่อรอบ (มติ 2.9 BLOCKER-2) ═══════════════════════
export type ExpireOutcome = { expired: number; cancelledOrders: number; converted: number; convertedOrderIds: string[] };

/**
 * ธุรกรรมต่อรอบ: 1a → 1b ((type,"*") + แถวกลุ่มของทุก hold ในชุด) → 1b′ → 2a CAS hold ACTIVE→EXPIRED (expiresAt ≤ now ตามอาร์กิวเมนต์) →
 *   2b CAS ออเดอร์ที่ผูก PENDING→CANCELLED (+ void ตั๋ว) → ปล่อย held · ออเดอร์ PAID แล้ว (รับเงินหลังหมดเวลาแต่ก่อนตัวกวาด) ⇒ hold CONVERTED + แปลง held→sold · ห้าม release
 */
export async function expireSessionHoldsTx(tx: Tx, g: Gate, sessionId: string, holdIds: readonly string[], now: Date): Promise<ExpireOutcome> {
  const out: ExpireOutcome = { expired: 0, cancelledOrders: 0, converted: 0, convertedOrderIds: [] };
  const ids = [...new Set(holdIds)].sort();
  if (!ids.length) return out;
  const pre = await tx.$queryRaw<{ id: string; lines: unknown; channel: string }[]>`
    SELECT "id", "lines", "channel" FROM "TicketHold" WHERE "id" = ANY(${ids}::text[]) AND "sessionId" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  const lines = pre.flatMap((h) => holdLinesOf(h.lines));
  const groups = [...new Set(pre.map((h) => groupOfHoldChannel(h.channel)))]; // ล็อกแถวของทุกกลุ่มที่ hold ในชุดใช้ (เรียง id ครั้งเดียว)
  const typeIds = [...new Set(lines.map((l) => l.ticketTypeId))];

  const [session] = await lockSessionsTx(tx, g, [sessionId]);
  if (!session) return out;
  await ensureStarRowsTx(tx, g, sessionId, typeIds);
  const rows = await lockQuotaRowsTx(tx, g, sessionId, typeIds, groups);
  await lockTypesTx(tx, g, typeIds);

  const iso = now.toISOString();
  const done = await tx.$queryRaw<{ id: string; lines: unknown; orderId: string | null; channel: string }[]>`
    UPDATE "TicketHold" SET "status" = 'EXPIRED', "releasedReason" = 'EXPIRED', "updatedAt" = now()
     WHERE "id" = ANY(${ids}::text[]) AND "sessionId" = ${sessionId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
       AND "status" = 'ACTIVE' AND "expiresAt" <= ${iso}::timestamp
    RETURNING "id", "lines", "orderId", "channel"`;
  done.sort((a, b) => (a.orderId ?? "").localeCompare(b.orderId ?? "") || a.id.localeCompare(b.id));
  for (const h of done) {
    const hl = holdLinesOf(h.lines);
    const hg = groupOfHoldChannel(h.channel);
    if (h.orderId) {
      const cancelled = await tx.ticketOrder.updateMany({
        where: { id: h.orderId, tenantId: g.tenantId, unitId: g.unitId, status: "PENDING" },
        data: { status: "CANCELLED", cancelledAt: now },
      });
      if (cancelled.count === 0) {
        const o = await tx.ticketOrder.findFirst({ where: { id: h.orderId, tenantId: g.tenantId, unitId: g.unitId }, select: { status: true } });
        if (o?.status === "PAID") {
          await tx.$executeRaw`UPDATE "TicketHold" SET "status" = 'CONVERTED', "releasedReason" = NULL, "updatedAt" = now()
            WHERE "id" = ${h.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'EXPIRED'`;
          await applyHoldLinesTx(tx, g, sessionId, rows, hl, "CONVERT", hg);
          out.converted++;
          out.convertedOrderIds.push(h.orderId);
          continue;
        }
      } else {
        await tx.ticketAdmission.updateMany({ where: { orderId: h.orderId, tenantId: g.tenantId, unitId: g.unitId, status: { not: "VOID" } }, data: { status: "VOID" } });
        out.cancelledOrders++;
      }
    }
    await applyHoldLinesTx(tx, g, sessionId, rows, hl, "RELEASE", hg);
    out.expired++;
  }
  return out;
}

// ═══════════════════════ ตัวอ่าน (ไม่เขียน) ═══════════════════════
export type StarTotal = { quota: number; sold: number; held: number };
/**
 * ยอดรวมทุกรอบของแถว (type,"*") ต่อประเภท (OC-5) · ประเภทที่ยังไม่มีแถว ⇒ quota = TicketType.quota + ตัวนับ I-1 ของรอบเริ่มต้น (ไม่เขียน)
 * ทางสำรอง — ประเภทไม่มีแถว (type,"*") และอีเวนต์ไม่มีรอบเริ่มต้น (ไม่มีรอบเลย หรือมีรอบแต่ไม่มีรอบใดเริ่มตรง TicketEvent.startAt) ⇒ นับทั้งประเภท (K1.2 a4 · OC-3 + รอบแก้ผู้ตรวจ):
 *   sold = ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID ที่ไม่ผูก hold ACTIVE · held = Σ qty บรรทัดของประเภทใน TicketHold ACTIVE · quota = TicketType.quota
 *   (ร้าน/หน่วยเดียวกันเท่านั้น · ไม่อ่านสำเนา TicketType.sold อีก)
 */
export async function starTotalsTx(tx: Tx, g: Gate, types: readonly Pick<TypeRow, "id" | "eventId" | "quota">[]): Promise<Map<string, StarTotal>> {
  const out = new Map<string, StarTotal>();
  if (!types.length) return out;
  const ids = [...new Set(types.map((t) => t.id))];
  const sums = await tx.$queryRaw<{ id: string; quota: number; sold: number; held: number; n: number }[]>`
    SELECT q."ticketTypeId" AS "id", sum(q."quota")::int AS "quota", sum(q."sold")::int AS "sold", sum(q."held")::int AS "held", count(*)::int AS "n"
      FROM "TicketChannelQuota" q
     WHERE q."ticketTypeId" = ANY(${ids}::text[]) AND q."channel" = '*' AND q."tenantId" = ${g.tenantId} AND q."unitId" = ${g.unitId}
     GROUP BY q."ticketTypeId"`;
  const byId = new Map(sums.map((r) => [r.id, r]));
  const defaults = new Map<string, string | null>();
  const fallback: string[] = [];
  for (const t of types) {
    const s = byId.get(t.id);
    if (s) {
      out.set(t.id, { quota: Number(s.quota), sold: Number(s.sold), held: Number(s.held) });
      continue;
    }
    if (!defaults.has(t.eventId)) defaults.set(t.eventId, await defaultSessionIdTx(tx, g, t.eventId));
    const sid = defaults.get(t.eventId) ?? null;
    if (!sid) {
      out.set(t.id, { quota: t.quota, sold: 0, held: 0 });
      fallback.push(t.id);
      continue;
    }
    const c = await i1CountsTx(tx, g, sid, t.id);
    out.set(t.id, { quota: t.quota, sold: c.sold, held: c.held });
  }
  if (fallback.length) {
    const fids = [...new Set(fallback)];
    const cs = await tx.$queryRaw<{ id: string; n: number }[]>`
      SELECT a."ticketTypeId" AS "id", count(*)::int AS "n"
        FROM "TicketAdmission" a
        JOIN "TicketOrder" o ON o."id" = a."orderId" AND o."tenantId" = a."tenantId"
        LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId"
       WHERE a."ticketTypeId" = ANY(${fids}::text[]) AND a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId}
         AND a."status"::text <> 'VOID' AND o."status"::text IN ('PENDING', 'PAID') AND (h."id" IS NULL OR h."status" <> 'ACTIVE')
       GROUP BY a."ticketTypeId"`;
    for (const c of cs) {
      const cur = out.get(c.id);
      if (cur) out.set(c.id, { ...cur, sold: Number(c.n) });
    }
    const hs = await tx.$queryRaw<{ id: string; n: number }[]>`
      SELECT COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') AS "id", COALESCE(sum((l ->> 'qty')::int), 0)::int AS "n"
        FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h."lines") l
       WHERE h."tenantId" = ${g.tenantId} AND h."unitId" = ${g.unitId} AND h."status" = 'ACTIVE'
         AND COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = ANY(${fids}::text[])
       GROUP BY 1`;
    for (const h of hs) {
      const cur = out.get(h.id);
      if (cur) out.set(h.id, { ...cur, held: Number(h.n) });
    }
  }
  return out;
}

export type SessionLeft = { left: Record<string, number>; publicLeft: number };
/**
 * ที่ว่างของรอบต่อประเภท (มติ 2.7 · OC-7): left[type] = min((type,"*"), (type,ch), (null,ch), ที่ว่างรอบถ้ามี capacity) ตัดที่ 0
 * publicLeft = min(ที่ว่างรอบถ้ามี capacity, Σ left ของประเภทที่ส่งมา, (null,ch)) · แถว (type,"*") ที่ไม่มี ⇒ I-1 + TicketType.quota (ไม่เขียน)
 */
export async function sessionLeftTx(tx: Tx, g: Gate, session: SessionRow, rows: readonly QuotaRow[], types: readonly Pick<TypeRow, "id" | "quota">[], group: string | null): Promise<SessionLeft> {
  const free = (q: number, s: number, h: number) => Math.max(0, q - s - h);
  const capLeft = session.capacity === null ? null : Math.max(0, session.capacity - session.sold - session.held - session.reserved);
  const allRow = group ? rows.find((r) => r.sessionId === session.id && r.ticketTypeId === null && r.channel === group) : undefined;
  const allLeft = allRow ? free(allRow.quota, allRow.sold, allRow.held) : null;
  const left: Record<string, number> = {};
  let sum = 0;
  for (const t of types) {
    const star = rows.find((r) => r.sessionId === session.id && r.ticketTypeId === t.id && r.channel === "*");
    let v: number;
    if (star) v = free(star.quota, star.sold, star.held);
    else {
      const c = await i1CountsTx(tx, g, session.id, t.id);
      v = free(t.quota, c.sold, c.held);
    }
    const ch = group ? rows.find((r) => r.sessionId === session.id && r.ticketTypeId === t.id && r.channel === group) : undefined;
    if (ch) v = Math.min(v, free(ch.quota, ch.sold, ch.held));
    if (allLeft !== null) v = Math.min(v, allLeft);
    if (capLeft !== null) v = Math.min(v, capLeft);
    left[t.id] = Math.max(0, v);
    sum += left[t.id];
  }
  let publicLeft = sum;
  if (allLeft !== null) publicLeft = Math.min(publicLeft, allLeft);
  if (capLeft !== null) publicLeft = Math.min(publicLeft, capLeft);
  return { left, publicLeft: Math.max(0, publicLeft) };
}
