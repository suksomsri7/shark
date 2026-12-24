// postings.ts — ตัวกวาด + ตัวอ่าน "รายการบัตรที่รับเงินแล้วแต่ยังไม่ลงบัญชี" (native M5b รอบแก้ที่หนึ่ง · P1)
//
// เดิม: ลงบัญชีหลังรับเงินล้ม ⇒ การขายมีผู้รับเหตุการณ์ลองให้ครั้งเดียว · การเติมไม่มีใครลองอีก และไม่มีที่ให้ร้านเห็น
//   ขายที่ไม่ลง = `accountingDocId` ว่าง ⇒ การใช้และการหมดอายุของบัตรใบนั้นไม่ลงบัญชีตาม
// ตอนนี้: งานรายวันของบัตร (`expireDue` ที่ facade ส่งออก = ตัวในไฟล์นี้) ลงให้ซ้ำจนสำเร็จ และ `listUnposted` ให้อ่านว่าอะไรค้าง เพราะอะไร ลองกี่ครั้ง
//
// 🔴 "ค้าง" ต้องพิสูจน์ได้ว่าควรลงตั้งแต่ตอนขาย — ห้ามลงย้อนหลังให้ร้านที่ขายตอนปิดลงบัญชี หรือเพิ่งเชื่อมสมุดทีหลัง (ยอดยกมาของสมุดนับหนี้สินนั้นไปแล้วได้):
//    ขายตอนสวิตช์ลงบัญชีเปิด (เหตุการณ์ `giftcard.sold` ที่เขียนในธุรกรรมขาย) และ (เคยลงแล้วล้ม หรือ การเชื่อมสมุดของจุดขายนั้นมีอยู่ก่อนขายและไม่ถูกแก้อีก)
// 🔴 อ่าน `AccountSystemLink` ตรง (อ่านอย่างเดียว) เพราะต้องรู้ "เชื่อมตั้งแต่เมื่อไร" ซึ่ง facade ของบัญชีไม่บอก

import { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import { coversUnit, isUnitScoped, type MemberActor } from "@/lib/modules/member/access";
import { prisma } from "./db";
import { NEEDS_ACTION, POST_NOTE_REF, noteFailure, parseNote, type PostReason } from "./posting-notes";
import * as service from "./service";
import type { GiftCardCtx } from "./service";

export type UnpostedRow = {
  /** รายการบัตร (`GiftCardTxn.id`) */
  id: string;
  type: "SELL" | "RELOAD";
  giftCardId: string;
  numberMasked: string;
  satang: number;
  soldAt: Date;
  unitId: string;
  attempts: number;
  reason: PostReason;
  message: string | null;
  lastTriedAt: string | null;
  /** true = ระบบลองเองกี่ครั้งก็ไม่ผ่านจนกว่าจะมีคนแก้เหตุ */
  needsAction: boolean;
};

type Raw = { id: string; tenantId: string; giftCardId: string; number: string; satang: number; balanceAfter: number; soldAt: Date; unitId: string; type: "SELL" | "RELOAD"; note: string | null };

const PAGE = 200;

/** การขายที่ค้าง เรียงตาม id ต่อจาก `after` */
const unpostedSales = (scope: Prisma.Sql, after: string): Promise<Raw[]> => prisma.$queryRaw<Raw[]>`
  SELECT t.id, t."tenantId", t."giftCardId", c.number, t.satang, t."balanceAfter", t."createdAt" AS "soldAt", s."unitId", 'SELL' AS type, n."refId" AS note
    FROM "GiftCard" c
    JOIN "GiftCardTxn" t ON t."giftCardId" = c.id AND t.type = 'SELL'
    JOIN "PosSale" s ON s.id = c."saleId" AND s.status = 'PAID'
    JOIN "OutboxEvent" e ON e."tenantId" = c."tenantId" AND e."idempotencyKey" = 'giftcard.sold#' || c.id AND e.payload->>'accountingLink' = 'true'
    LEFT JOIN "GiftCardTxn" n ON n."tenantId" = t."tenantId" AND n."idempotencyKey" = 'giftcard-post-' || t.id
   WHERE c."accountingDocId" IS NULL AND c.kind = 'GIFT' AND t.id > ${after} AND ${scope}
     AND (n.id IS NOT NULL OR EXISTS (
       SELECT 1 FROM "AccountSystemLink" l
        WHERE l."tenantId" = c."tenantId" AND l."linkedKind" = 'POS' AND l."linkedId" = s."systemId" AND l."archivedAt" IS NULL AND l.enabled AND l."updatedAt" <= c."createdAt"))
   ORDER BY t.id LIMIT ${PAGE}`;

/** การเติมที่ค้าง = แถวช่วยจำที่ชี้รายการเติม */
const unpostedReloads = (scope: Prisma.Sql, after: string): Promise<Raw[]> => prisma.$queryRaw<Raw[]>`
  SELECT t.id, t."tenantId", t."giftCardId", c.number, t.satang, t."balanceAfter", t."createdAt" AS "soldAt", s."unitId", 'RELOAD' AS type, n."refId" AS note
    FROM "GiftCardTxn" n
    JOIN "GiftCardTxn" t ON t."giftCardId" = n."giftCardId" AND n."idempotencyKey" = 'giftcard-post-' || t.id AND t.type = 'RELOAD'
    JOIN "GiftCard" c ON c.id = t."giftCardId"
    JOIN "PosSale" s ON s.id = t."refId" AND s.status = 'PAID'
   WHERE n."refType" = ${POST_NOTE_REF} AND t.id > ${after} AND ${scope}
   ORDER BY t.id LIMIT ${PAGE}`;

async function* pages(load: (scope: Prisma.Sql, after: string) => Promise<Raw[]>, scope: Prisma.Sql): AsyncGenerator<Raw> {
  for (let after = ""; ; ) {
    const rows = await load(scope, after);
    yield* rows;
    if (rows.length < PAGE) return;
    after = rows.at(-1)!.id;
  }
}

/** ลงบัญชีรายการที่ค้างของทุกร้าน — ขายก่อนเติม (หนี้สินของบัตรต้องเกิดก่อน) · รายการเดียวล้มไม่ล้มทั้งรอบ */
export async function sweepUnposted(): Promise<{ posted: number; left: number }> {
  let posted = 0;
  let left = 0;
  for (const [load, post] of [
    [unpostedSales, async (r: Raw) => {
      if (await service.ensureGiftCardSalePosted(r.tenantId, r.giftCardId, { accountingLink: true })) return true;
      await noteFailure(r, "book_unlinked");
      return false;
    }],
    [unpostedReloads, (r: Raw) => service.postReload(r.tenantId, r.id)],
  ] as const) {
    for await (const r of pages(load, Prisma.sql`true`)) {
      try {
        if (await post(r)) posted += 1;
        else left += 1;
      } catch (e) {
        left += 1; // เหตุผลและจำนวนครั้งถูกจดไว้บนรายการแล้ว (`listUnposted`)
        await logOps("WARN", "giftcard-post", "บัตรกำนัล: รายการที่รับเงินแล้วยังลงบัญชีไม่ได้ (รอบหน้าลองใหม่)", { tenantId: r.tenantId, detail: `txnId=${r.id} type=${r.type} error=${e instanceof Error ? e.message.slice(0, 160) : "unknown"}` });
      }
    }
  }
  return { posted, left };
}

/** งานรายวันของบัตร: ลงบัญชีที่ค้างก่อน แล้วค่อยกวาดบัตรหมดอายุ (การหมดอายุลงบัญชีได้เฉพาะบัตรที่การขายลงแล้ว) */
export async function expireDue(now: Date = new Date()): Promise<{ expired: number }> {
  try {
    await sweepUnposted();
  } catch (e) {
    await logOps("ERROR", "giftcard-post", "บัตรกำนัล: งานลงบัญชีรายการค้างหยุดกลางทาง (รอบหน้าทำต่อ)", { detail: e instanceof Error ? e.message.slice(0, 300) : "unknown" });
  }
  return service.expireDue(now);
}

/** รายการค้างของระบบสมาชิกนี้ เก่าก่อน · คนที่ถูกจำกัดสาขาเห็นเฉพาะที่รับเงินในสาขาตน · ไม่มีเลขบัตรเต็ม */
export async function listUnposted(ctx: GiftCardCtx, actor: MemberActor): Promise<{ items: UnpostedRow[]; total: number }> {
  const scope = Prisma.sql`c."tenantId" = ${ctx.tenantId} AND c."systemId" = ${ctx.systemId}`;
  const all: Raw[] = [];
  for (const load of [unpostedSales, unpostedReloads]) for await (const r of pages(load, scope)) if (!isUnitScoped(actor) || coversUnit(actor, r.unitId)) all.push(r);
  all.sort((a, b) => a.soldAt.getTime() - b.soldAt.getTime() || a.id.localeCompare(b.id));
  return {
    total: all.length,
    items: all.slice(0, PAGE).map((r) => {
      const n = parseNote(r.note);
      return { id: r.id, type: r.type, giftCardId: r.giftCardId, numberMasked: service.maskNumber(r.number), satang: r.satang, soldAt: r.soldAt, unitId: r.unitId, attempts: n.attempts, reason: n.reason, message: n.message, lastTriedAt: n.at, needsAction: NEEDS_ACTION.has(n.reason) };
    }),
  };
}
