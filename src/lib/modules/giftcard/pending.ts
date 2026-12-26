// pending.ts — เกณฑ์เดียวของ "รายการบัตรที่รับเงินแล้ว ควรอยู่ในสมุด แต่ยังไม่อยู่" (native M5b รอบแก้ที่สอง · ม1 ม2) · อ่านอย่างเดียว
//
// ผู้ใช้เกณฑ์: ตัวกวาดรายวัน · รายการค้างบนจอ (`postings.ts`) · การเติมเงินที่ถามว่า "การขายของบัตรใบนี้จะถูกลงไหม" (`service.ts` `reload`)
// 🔴 ทุกที่ต้องถามจากที่นี่ — เคยมีเกณฑ์สองชุด: การเติมรอการขายที่ตัวกวาดไม่มีวันลง = ค้างปลอมตลอดไป
//
// สถานะของรายการที่ยังไม่ลง:
//   `auto`      ระบบลงให้เอง — มีแถวช่วยจำที่โค้ดรุ่นนี้เปิดตอนรับเงิน และรับเงินตั้งแต่ `POST_AUTO_SINCE` · หรือมีคนสั่ง "ลงรายการนี้เลย" แล้ว
//   `decide`    แสดงอย่างเดียว ห้ามลงเอง — เงินรับก่อนจุดตัด · ไม่มีหลักฐานว่าโค้ดรุ่นนี้เคยรับผิดชอบ (ร้านอาจลงมือไว้แล้ว) · จุดขายถูกผูกเข้าสมุดอื่นหลังรับเงิน/หลังมีคนสั่ง
//   `dismissed` คนทำเครื่องหมายว่าลงเองแล้ว/ไม่ต้องลง
//   null        ไม่ต้องลง: ขาย/เติมตอนปิดลงบัญชี · จุดขายยังไม่เชื่อมสมุดตอนรับเงิน · บิลถูกยกเลิก
// 🔴 รายการที่ "ควรอยู่ในสมุดแต่ไม่มีหลักฐาน" ต้องขึ้นเป็น `decide` เสมอไม่ว่าเกิดก่อนหรือหลังจุดตัด — ห้ามหายเงียบ
// 🔴 อ่าน `AccountSystemLink` และ `AccountJournalEntry` ตรง (อ่านอย่างเดียว) เพราะ facade ของบัญชีไม่บอก "เชื่อมตั้งแต่เมื่อไร" และ "คีย์นี้มีใบสำคัญในสมุดเล่มไหนก็ตามของร้านไหม"

import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { NOTE_KEY } from "./posting-notes";

/**
 * จุดตัด (UTC): รายการที่รับเงินก่อนนี้ระบบไม่ลงย้อนหลังให้เอง (การลงทันทีตอนขาย/เติมทำตามปกติ)
 * 🔴 ผู้รวม (ฐาน) ต้องตั้งเป็นเวลาหลังขึ้นระบบจริงเล็กน้อยในวันขึ้น (REQUESTS.md · M5B-COMMANDS ข้อ 8):
 *    ช้าไป = รายการที่ลงไม่สำเร็จในช่วงนั้นรอคนตัดสิน ไม่มีการลงผิด · เร็วไป (ก่อนขึ้นจริง) = รายการของรุ่นเก่าถูกถือเป็นของรุ่นนี้ ห้าม
 */
export const POST_AUTO_SINCE = "2027-01-04 17:00:00"; // = 5 ม.ค. 2027 00:00 เวลาไทย
/** `GIFTCARD_POST_AUTO_SINCE` (รูปเดียวกัน · UTC) = ทับค่าข้างบน — ชุดข้อสอบใช้เลื่อนจุดตัด · รูปไม่ถูก/ไม่มีวันเวลานั้นจริง = ใช้ค่าในโค้ด */
export const postAutoSince = (): string => {
  const v = process.env.GIFTCARD_POST_AUTO_SINCE ?? "";
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(v)) return POST_AUTO_SINCE;
  // แปลงไปกลับต้องได้ค่าเดิม: `Date` ปัด 30 ก.พ. เป็น 2 มี.ค. เงียบ ๆ แต่ฐานโยนข้อผิด
  const at = new Date(`${v.replace(" ", "T")}Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 19).replace("T", " ") === v ? v : POST_AUTO_SINCE;
};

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
  /** จุดขาย (AppSystem.id) ที่รับเงิน */
  posSystemId: string;
  type: "SELL" | "RELOAD";
  note: string | null;
  state: PostState;
  /** การขายของบัตรใบเดียวกัน: ลงแล้ว · สถานะที่ค้าง · null = จะไม่ถูกลง (แถวขายเอง = null เสมอ) */
  saleState: "posted" | PostState | null;
  /** จุดขายถูกผูกเข้าสมุดอื่นแล้ว (ไม่ใช่เล่มที่จดไว้ตอนรับเงิน/ตอนคนสั่งลง) */
  moved: boolean;
};
/** `fresh` = กำลังลงทันทีหลังรับเงิน (ไม่ถามจุดตัด) · `db` = อ่านในธุรกรรมที่ถือล็อกแถวบัตร */
export type PendingOpts = { fresh?: boolean; db?: Pick<Prisma.TransactionClient, "$queryRaw"> };
export type PendingLoader = (scope: Prisma.Sql, tail: Prisma.Sql, opts?: PendingOpts) => Promise<PendingRow[]>;

const noteOn = (n: Prisma.Sql, t: Prisma.Sql) => Prisma.sql`LEFT JOIN "GiftCardTxn" ${n} ON ${n}."tenantId" = ${t}."tenantId" AND ${n}."idempotencyKey" = ${NOTE_KEY} || ${t}.id`;
/** จุดขายเชื่อมสมุดอยู่ แต่ไม่ใช่เล่มที่จดในแถวช่วยจำ (ตัดการเชื่อมเฉย ๆ = ยังไม่ย้าย — ลองลงแล้วได้เหตุ `book_unlinked`) */
const movedOf = (n: Prisma.Sql, posSystemId: Prisma.Sql) => Prisma.sql`
  coalesce(substring(${n}."refId" from '"book":"([^"]+)"') <> (
    SELECT l."systemId" FROM "AccountSystemLink" l
     WHERE l."tenantId" = ${n}."tenantId" AND l."linkedKind" = 'POS' AND l."linkedId" = ${posSystemId} AND l."archivedAt" IS NULL AND l.enabled
     ORDER BY l."systemId" = substring(${n}."refId" from '"book":"([^"]+)"') DESC LIMIT 1), false)`;
const stateOf = (n: Prisma.Sql, t: Prisma.Sql, posSystemId: Prisma.Sql, fresh = false) => Prisma.sql`
  CASE substring(${n}."refId" from '"hold":"([A-Z]+)"')
    WHEN 'OFF' THEN NULL WHEN 'DISMISSED' THEN 'dismissed' WHEN 'ASK' THEN 'decide'
    ELSE CASE WHEN ${movedOf(n, posSystemId)} THEN 'decide'
              WHEN ${n}."refId" LIKE '%"hold":"APPROVED"%' THEN 'auto'
              WHEN ${n}.id IS NOT NULL AND (${fresh}::boolean OR ${t}."createdAt" >= CAST(${postAutoSince()} AS timestamp)) THEN 'auto'
              ELSE 'decide' END END`;
/** จุดขายเชื่อมสมุดอยู่ก่อนรับเงิน และการเชื่อมไม่ถูกแก้อีก (เชื่อมทีหลัง = ยอดยกมาของสมุดนับหนี้สินนั้นไปแล้วได้) */
const linkedBefore = (posSystemId: Prisma.Sql, at: Prisma.Sql) => Prisma.sql`
  EXISTS (SELECT 1 FROM "AccountSystemLink" l
           WHERE l."tenantId" = c."tenantId" AND l."linkedKind" = 'POS' AND l."linkedId" = ${posSystemId} AND l."archivedAt" IS NULL AND l.enabled AND l."updatedAt" <= ${at})`;

const [ST, SN, T, N] = [Prisma.sql`st`, Prisma.sql`sn`, Prisma.sql`t`, Prisma.sql`n`];
const [SALE_POS, POS] = [Prisma.sql`ss."systemId"`, Prisma.sql`s."systemId"`];

/**
 * สถานะการขายของบัตร `c` ที่ยังไม่ลงสมุด — ตัวตัดสินเดียว (null = จะไม่ถูกลง)
 * บัตรแลกบริการที่มีภาษีขาย: ภาษีบนบัตรคือหลักฐานว่าจุดขายเชื่อมสมุดที่จด VAT ตอนขาย ⇒ การเชื่อมถูกแก้ทีหลังก็ยังต้องขึ้นให้คนตัดสิน (บัตรใช้ไม่ได้จนกว่าจะลง ต้องมีทางสั่งลง)
 */
const saleState = (fresh = false) => Prisma.sql`(
  SELECT ${stateOf(SN, ST, SALE_POS, fresh)}
    FROM "GiftCardTxn" st
    JOIN "PosSale" ss ON ss.id = c."saleId" AND ss.status = 'PAID'
    ${noteOn(SN, ST)}
   WHERE st."giftCardId" = c.id AND st.type = 'SELL' AND c.kind = 'GIFT'
     AND (sn.id IS NOT NULL OR (
       EXISTS (SELECT 1 FROM "OutboxEvent" e WHERE e."tenantId" = c."tenantId" AND e."idempotencyKey" = 'giftcard.sold#' || c.id AND e.payload->>'accountingLink' = 'true')
       AND (${linkedBefore(SALE_POS, Prisma.sql`c."createdAt"`)} OR (c."vatTiming" = 'SPECIFIED_SERVICE' AND c."saleVatSatang" > 0))))
   LIMIT 1)`;

/** การขายที่ค้าง (`scope` อ้างบัตร `c` / รายการ `t` / แถวช่วยจำ `n` · `tail` อ้างผลลัพธ์ `q`) */
export const pendingSales: PendingLoader = (scope, tail, { fresh, db = prisma } = {}) => db.$queryRaw<PendingRow[]>`
  SELECT * FROM (
    SELECT t.id, t."tenantId", t."giftCardId", c.number, t.satang, t."balanceAfter", t."createdAt" AS "soldAt", s."unitId", s."systemId" AS "posSystemId", 'SELL' AS type,
           n."refId" AS note, ${saleState(fresh)} AS state, NULL::text AS "saleState", ${movedOf(N, POS)} AS moved, substring(n."refId" from '"nextAt":"([^"]+)"') AS "nextAt"
      FROM "GiftCard" c
      JOIN "GiftCardTxn" t ON t."giftCardId" = c.id AND t.type = 'SELL'
      JOIN "PosSale" s ON s.id = c."saleId"
      ${noteOn(N, T)}
     WHERE c."accountingDocId" IS NULL AND ${scope}
  ) q WHERE q.state IS NOT NULL AND ${tail}`;

/**
 * การเติมที่ค้าง: มีแถวช่วยจำ · หรือไม่มีแถว (เติมด้วยรุ่นก่อน ไม่ว่าก่อนหรือหลังจุดตัด) แล้วไม่มีใบสำคัญ ทั้งที่จุดขายเชื่อมสมุดอยู่และการขายของบัตรอยู่ในสมุด/ควรอยู่
 * (รุ่นก่อนไม่ได้จดว่าตอนเติมร้านเปิดลงบัญชีไหม ⇒ รายการของรุ่นก่อนอาจเป็นของที่ร้านตั้งใจไม่ลง — คนตัดสิน · รุ่นนี้จดไว้เป็น `hold: OFF` จึงไม่ขึ้น)
 */
export const pendingReloads: PendingLoader = (scope, tail, { fresh, db = prisma } = {}) => db.$queryRaw<PendingRow[]>`
  SELECT * FROM (
    SELECT t.id, t."tenantId", t."giftCardId", c.number, t.satang, t."balanceAfter", t."createdAt" AS "soldAt", s."unitId", s."systemId" AS "posSystemId", 'RELOAD' AS type,
           n."refId" AS note, ${stateOf(N, T, POS, fresh)} AS state, CASE WHEN c."accountingDocId" IS NOT NULL THEN 'posted' ELSE ${saleState()} END AS "saleState", ${movedOf(N, POS)} AS moved,
           substring(n."refId" from '"nextAt":"([^"]+)"') AS "nextAt", n.id AS "noteId"
      FROM "GiftCardTxn" t
      JOIN "GiftCard" c ON c.id = t."giftCardId"
      JOIN "PosSale" s ON s.id = t."refId" AND s.status = 'PAID'
      ${noteOn(N, T)}
     WHERE t.type = 'RELOAD' AND ${scope}
       AND (n.id IS NOT NULL OR (
         NOT EXISTS (SELECT 1 FROM "AccountJournalEntry" j WHERE j."tenantId" = t."tenantId" AND j."idempotencyKey" = 'GiftCardTxn#' || t.id || '#GIFTCARD_SOLD')
         AND ${linkedBefore(POS, Prisma.sql`t."createdAt"`)}))
  ) q WHERE q.state IS NOT NULL AND (q."noteId" IS NOT NULL OR q."saleState" IS NOT NULL) AND ${tail}`;

/** การขายของบัตรใบนี้: ลงสมุดแล้ว · จะถูกลง/รอคนตัดสิน/ถูกกันไว้ · null = จะไม่ถูกลงเลย */
export async function salePostingOf(tenantId: string, giftCardId: string, db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma): Promise<"posted" | PostState | null> {
  const rows = await db.$queryRaw<{ state: "posted" | PostState | null }[]>`
    SELECT CASE WHEN c."accountingDocId" IS NOT NULL THEN 'posted' ELSE ${saleState()} END AS state FROM "GiftCard" c WHERE c.id = ${giftCardId} AND c."tenantId" = ${tenantId}`;
  return rows[0]?.state ?? null;
}

/** ใบสำคัญรับล่วงหน้าของการขาย/เติมนี้ ไม่ว่าอยู่สมุดเล่มไหนของร้าน (คีย์ไม่ซ้ำทั้งร้าน) */
export async function receiptEntryId(tenantId: string, refType: "GiftCard" | "GiftCardTxn" | "PosSale", refId: string): Promise<string | null> {
  return (await receiptEntry(tenantId, refType, refId))?.id ?? null;
}

/** ใบเดียวกัน พร้อมสมุดที่ใบนั้นอยู่ */
export async function receiptEntry(tenantId: string, refType: "GiftCard" | "GiftCardTxn" | "PosSale", refId: string, db: Pick<Prisma.TransactionClient, "accountJournalEntry"> = prisma): Promise<{ id: string; book: string } | null> {
  const e = await db.accountJournalEntry.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: `${refType}#${refId}#GIFTCARD_SOLD` } }, select: { id: true, systemId: true } });
  return e && { id: e.id, book: e.systemId };
}
