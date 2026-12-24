// pending.ts — เกณฑ์เดียวของ "รายการบัตรที่รับเงินแล้ว ควรอยู่ในสมุด แต่ยังไม่อยู่" (native M5b รอบแก้ที่สอง · ม1 ม2) · อ่านอย่างเดียว
//
// ผู้ใช้เกณฑ์: ตัวกวาดรายวัน · รายการค้างบนจอ (`postings.ts`) · การเติมเงินที่ถามว่า "การขายของบัตรใบนี้จะถูกลงไหม" (`service.ts` `reload`)
// 🔴 ทุกที่ต้องถามจากที่นี่ — เคยมีเกณฑ์สองชุด: การเติมรอการขายที่ตัวกวาดไม่มีวันลง = ค้างปลอมตลอดไป
//
// สถานะของรายการที่ยังไม่ลง:
//   `auto`      ระบบลงให้เอง — มีแถวช่วยจำที่โค้ดรุ่นนี้เปิดตอนรับเงิน และรับเงินตั้งแต่ `POST_AUTO_SINCE` · หรือมีคนสั่ง "ลงรายการนี้เลย" แล้ว
//   `decide`    แสดงอย่างเดียว ห้ามลงเอง — เงินรับก่อนรุ่นนี้ หรือไม่มีหลักฐานว่าโค้ดรุ่นนี้เคยรับผิดชอบ (ร้านอาจลงมือไว้แล้ว)
//   `dismissed` คนทำเครื่องหมายว่าลงเองแล้ว/ไม่ต้องลง
//   null        ไม่ต้องลง: ขายตอนปิดลงบัญชี · จุดขายยังไม่เชื่อมสมุดตอนรับเงิน · บิลถูกยกเลิก
// 🔴 อ่าน `AccountSystemLink` และ `AccountJournalEntry` ตรง (อ่านอย่างเดียว) เพราะ facade ของบัญชีไม่บอก "เชื่อมตั้งแต่เมื่อไร" และ "คีย์นี้มีใบสำคัญในสมุดเล่มไหนก็ตามของร้านไหม"

import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { NOTE_KEY } from "./posting-notes";

/** จุดตัด (UTC): รายการที่รับเงินก่อนนี้ไม่ลงเองเด็ดขาด · 🔴 ขึ้นระบบจริงวันหลังจากนี้ ให้เลื่อนเป็นเวลาที่ขึ้น (M5B-COMMANDS ข้อ 8) */
export const POST_AUTO_SINCE = "2026-12-24 17:00:00"; // = 25 ธ.ค. 2026 00:00 เวลาไทย

export type PostState = "auto" | "decide" | "dismissed";
export type PendingRow = {
  id: string;
  tenantId: string;
  giftCardId: string;
  number: string;
  satang: number;
  balanceAfter: number;
  soldAt: Date;
  unitId: string;
  type: "SELL" | "RELOAD";
  note: string | null;
  state: PostState;
  /** การขายของบัตรใบเดียวกัน: ลงแล้ว · สถานะที่ค้าง · null = จะไม่ถูกลง (แถวขายเอง = null เสมอ) */
  saleState: "posted" | PostState | null;
};
export type PendingLoader = (scope: Prisma.Sql, tail: Prisma.Sql) => Promise<PendingRow[]>;

const SINCE = Prisma.sql`CAST(${POST_AUTO_SINCE} AS timestamp)`;

const noteOn = (n: Prisma.Sql, t: Prisma.Sql) => Prisma.sql`LEFT JOIN "GiftCardTxn" ${n} ON ${n}."tenantId" = ${t}."tenantId" AND ${n}."idempotencyKey" = ${NOTE_KEY} || ${t}.id`;
const stateOf = (n: Prisma.Sql, t: Prisma.Sql) => Prisma.sql`
  CASE substring(${n}."refId" from '"hold":"([A-Z]+)"')
    WHEN 'DISMISSED' THEN 'dismissed' WHEN 'ASK' THEN 'decide' WHEN 'APPROVED' THEN 'auto'
    ELSE CASE WHEN ${n}.id IS NOT NULL AND ${t}."createdAt" >= ${SINCE} THEN 'auto' ELSE 'decide' END END`;
/** จุดขายเชื่อมสมุดอยู่ก่อนรับเงิน และการเชื่อมไม่ถูกแก้อีก (เชื่อมทีหลัง = ยอดยกมาของสมุดนับหนี้สินนั้นไปแล้วได้) */
const linkedBefore = (posSystemId: Prisma.Sql, at: Prisma.Sql) => Prisma.sql`
  EXISTS (SELECT 1 FROM "AccountSystemLink" l
           WHERE l."tenantId" = c."tenantId" AND l."linkedKind" = 'POS' AND l."linkedId" = ${posSystemId} AND l."archivedAt" IS NULL AND l.enabled AND l."updatedAt" <= ${at})`;

const [ST, SN, T, N] = [Prisma.sql`st`, Prisma.sql`sn`, Prisma.sql`t`, Prisma.sql`n`];

/** สถานะการขายของบัตร `c` ที่ยังไม่ลงสมุด — ตัวตัดสินเดียว (null = จะไม่ถูกลง) */
const SALE_STATE = Prisma.sql`(
  SELECT ${stateOf(SN, ST)}
    FROM "GiftCardTxn" st
    JOIN "PosSale" ss ON ss.id = c."saleId" AND ss.status = 'PAID'
    ${noteOn(SN, ST)}
   WHERE st."giftCardId" = c.id AND st.type = 'SELL' AND c.kind = 'GIFT'
     AND (sn.id IS NOT NULL OR (
       EXISTS (SELECT 1 FROM "OutboxEvent" e WHERE e."tenantId" = c."tenantId" AND e."idempotencyKey" = 'giftcard.sold#' || c.id AND e.payload->>'accountingLink' = 'true')
       AND ${linkedBefore(Prisma.sql`ss."systemId"`, Prisma.sql`c."createdAt"`)}))
   LIMIT 1)`;

/** การขายที่ค้าง (`scope` อ้างบัตร `c` / รายการ `t` / แถวช่วยจำ `n` · `tail` อ้างผลลัพธ์ `q`) */
export const pendingSales: PendingLoader = (scope, tail) => prisma.$queryRaw<PendingRow[]>`
  SELECT * FROM (
    SELECT t.id, t."tenantId", t."giftCardId", c.number, t.satang, t."balanceAfter", t."createdAt" AS "soldAt", s."unitId", 'SELL' AS type,
           n."refId" AS note, ${SALE_STATE} AS state, NULL::text AS "saleState", substring(n."refId" from '"nextAt":"([^"]+)"') AS "nextAt"
      FROM "GiftCard" c
      JOIN "GiftCardTxn" t ON t."giftCardId" = c.id AND t.type = 'SELL'
      JOIN "PosSale" s ON s.id = c."saleId"
      ${noteOn(N, T)}
     WHERE c."accountingDocId" IS NULL AND ${scope}
  ) q WHERE q.state IS NOT NULL AND ${tail}`;

/**
 * การเติมที่ค้าง: มีแถวช่วยจำ · หรือเติมก่อนรุ่นนี้ (ไม่มีแถว) แล้วไม่มีใบสำคัญ ทั้งที่จุดขายเชื่อมสมุดอยู่และการขายของบัตรอยู่ในสมุด/ควรอยู่
 * (รุ่นก่อนไม่ได้จดว่าตอนเติมร้านเปิดลงบัญชีไหม ⇒ รายการเก่าอาจเป็นของที่ร้านตั้งใจไม่ลง — คนตัดสิน)
 */
export const pendingReloads: PendingLoader = (scope, tail) => prisma.$queryRaw<PendingRow[]>`
  SELECT * FROM (
    SELECT t.id, t."tenantId", t."giftCardId", c.number, t.satang, t."balanceAfter", t."createdAt" AS "soldAt", s."unitId", 'RELOAD' AS type,
           n."refId" AS note, ${stateOf(N, T)} AS state, CASE WHEN c."accountingDocId" IS NOT NULL THEN 'posted' ELSE ${SALE_STATE} END AS "saleState",
           substring(n."refId" from '"nextAt":"([^"]+)"') AS "nextAt", n.id AS "noteId"
      FROM "GiftCardTxn" t
      JOIN "GiftCard" c ON c.id = t."giftCardId"
      JOIN "PosSale" s ON s.id = t."refId" AND s.status = 'PAID'
      ${noteOn(N, T)}
     WHERE t.type = 'RELOAD' AND ${scope}
       AND (n.id IS NOT NULL OR (
         t."createdAt" < ${SINCE}
         AND NOT EXISTS (SELECT 1 FROM "AccountJournalEntry" j WHERE j."tenantId" = t."tenantId" AND j."idempotencyKey" = 'GiftCardTxn#' || t.id || '#GIFTCARD_SOLD')
         AND ${linkedBefore(Prisma.sql`s."systemId"`, Prisma.sql`t."createdAt"`)}))
  ) q WHERE (q."noteId" IS NOT NULL OR q."saleState" IS NOT NULL) AND ${tail}`;

/** การขายของบัตรใบนี้: ลงสมุดแล้ว · จะถูกลง/รอคนตัดสิน/ถูกกันไว้ · null = จะไม่ถูกลงเลย */
export async function salePostingOf(tenantId: string, giftCardId: string): Promise<"posted" | PostState | null> {
  const rows = await prisma.$queryRaw<{ state: "posted" | PostState | null }[]>`
    SELECT CASE WHEN c."accountingDocId" IS NOT NULL THEN 'posted' ELSE ${SALE_STATE} END AS state FROM "GiftCard" c WHERE c.id = ${giftCardId} AND c."tenantId" = ${tenantId}`;
  return rows[0]?.state ?? null;
}

/** ใบสำคัญรับล่วงหน้าของการขาย/เติมนี้ ไม่ว่าอยู่สมุดเล่มไหนของร้าน (คีย์ไม่ซ้ำทั้งร้าน) */
export async function receiptEntryId(tenantId: string, refType: "GiftCard" | "GiftCardTxn" | "PosSale", refId: string): Promise<string | null> {
  const e = await prisma.accountJournalEntry.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: `${refType}#${refId}#GIFTCARD_SOLD` } }, select: { id: true } });
  return e?.id ?? null;
}
