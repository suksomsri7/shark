// hr-cards.ts — การ์ดที่ระบบเปิดจากงานบุคคล ในคำตอบของทางเครื่องมือ (K3g C3 · K3h H2)
//
// แอปที่คนเชื่อมโดยไม่ได้ติ๊กงานบุคคล: ฐานตัดแถวการ์ดพวกนี้ออกจากผล (`lib/ai/kanban-hr-mask.ts`) **หลัง** op ตอบแล้ว
//   ⇒ จำนวน หน้า cursor ธง ที่คิดรวมการ์ดพวกนี้ ยังบอกได้ว่ามีใบลาของคนที่ถาม · op ไม่รู้ว่าผู้ถามได้รับอนุญาตไหม
// กติกาของทุก op ที่อ่านผ่านเครื่องมือ (`viaAssistant`):
//   1) ทุกตัวเลข/หน้า/ธง คิดจากการ์ดทั่วไปเท่านั้น — ผู้ที่ถูกตัดแถวได้คำตอบเหมือนร้านที่ไม่มีการ์ดงานบุคคลเลย
//   2) แถวงานบุคคลยังส่งไป (คนที่ได้รับอนุญาตต้องเห็น) ต่อท้าย และ**ไม่ทำให้รายการยาวเกิน `TOOL_ROWS`** —
//      เกินนั้นฐานใส่ข้อความ "…แสดง 20 จาก N รายการ" ซึ่ง N นับก่อนตัด
// จอแอปและ REST ไม่ผ่านไฟล์นี้

import { Prisma } from "@prisma/client";
import { hrCardsIn } from "@/lib/ai/kanban-hr-mask";
import { logOps } from "@/lib/core/ops";
import { prisma } from "./db";
import type { KanbanCtx } from "./types";

/** = `MAX_ROWS` ของ `lib/ai/kanban-ops.ts` (โมดูลนี้ import ไม่ได้ — ข้อสอบ K3h เทียบไว้) */
export const TOOL_ROWS = 20;

/**
 * id ของการ์ดงานบุคคลบนบอร์ดเหล่านี้ (ทุกสถานะ) — **ตัดสินด้วยตัวปิดของฐานตัวเดียวกัน** (`hrCardsIn` ปิดทุกหัวข้อ): ใบที่ระบบเปิดจาก HR
 * และทุกใบที่แตกออกจากมัน (สะท้อน · ลูกงานประจำ · ทำสำเนา · แม่แบบ · กฎอัตโนมัติ) ⇒ ใบที่ฐานตัดแถว = ใบที่ที่นี่ไม่นับ เสมอ
 * คัดเฉพาะใบที่มีโอกาสเป็นก่อน (เงื่อนไขกว้างกว่าตัวปิด) — ไม่ไล่ประวัติของการ์ดทั้งบอร์ดทุกครั้งที่อ่าน
 */
export async function hrCardIds(ctx: KanbanCtx, boardIds: string[]): Promise<Set<string>> {
  if (boardIds.length === 0) return new Set();
  return hrAmong(ctx.tenantId, Prisma.sql`c."systemId" = ${ctx.systemId} AND c."boardId" IN (${Prisma.join(boardIds)})`);
}

/** การ์ดงานบุคคลในบรรดาการ์ดเหล่านี้ (K3k) — ตัวตัดสินเดียวกับ `hrCardIds` */
export async function hrCardsAmong(tenantId: string, cardIds: string[]): Promise<Set<string>> {
  if (cardIds.length === 0) return new Set();
  return hrAmong(tenantId, Prisma.sql`c."id" IN (${Prisma.join(cardIds)})`);
}

/** ชื่อแทนของการ์ดงานบุคคลในใบเตือน/อีเมลสรุป (K3k) — ใบเตือนออกไปถึงกล่องอีเมลและจอล็อก ใครเปิดบอร์ดได้กดลิงก์ไปอ่านชื่อจริง */
export const HR_CARD_NOTICE_TH = "การ์ดงานบุคคล";

/**
 * เหมือน `hrCardsAmong` แต่ตัดสินไม่ได้ (คิวรีล้ม) = ถือว่าเป็นงานบุคคลทั้งหมด (K3k-R1 M1) — ปิดชื่อไว้ก่อนดีกว่าหลุด
 * และร้านเดียวล้มต้องไม่ทำให้ร้านอื่นไม่ได้ใบเตือน · เรียกต่อร้าน
 */
export async function hrCardsOrAll(tenantId: string, cardIds: string[]): Promise<Set<string>> {
  try {
    return await hrCardsAmong(tenantId, cardIds);
  } catch (e) {
    await logOps("ERROR", "kanban.notice", `ตัดสินการ์ดงานบุคคลไม่ได้ — ใช้คำกลางแทนชื่อการ์ด ${cardIds.length} ใบ`, { detail: errKind(e), tenantId });
    return new Set(cardIds);
  }
}

/** ตัดสินการ์ดงานบุคคลไม่ได้ตอนกำลังจะบันทึกแม่แบบ (K3x) — ยังไม่ได้เขียนอะไร ลองใหม่ได้ */
export class HrCheckFailedError extends Error {
  constructor() {
    super("ตรวจการ์ดก่อนบันทึกไม่สำเร็จ จึงยังไม่ได้บันทึกเทมเพลต ลองใหม่อีกครั้ง");
    this.name = "HrCheckFailedError";
  }
}

/**
 * เหมือน `hrCardsAmong` สำหรับการคัดเนื้อหาการ์ดไปไว้ในแม่แบบ (K3x): ตัดสินไม่ได้ = ไม่บันทึก
 * ข้อความเดิมของ error ไม่ออกไป (ปุ่มเว็บแสดง `message` ตรง ๆ) — เหลือแต่ชนิดในบันทึกระบบ
 */
export async function hrCardsBeforeSave(tenantId: string, cardIds: string[]): Promise<Set<string>> {
  try {
    return await hrCardsAmong(tenantId, cardIds);
  } catch (e) {
    await logOps("ERROR", "kanban.template", `ตัดสินการ์ดงานบุคคลไม่ได้ — ไม่บันทึกแม่แบบ (${cardIds.length} ใบ)`, { detail: errKind(e), tenantId });
    throw new HrCheckFailedError();
  }
}

/**
 * เวลาที่ร้านมีการ์ดซึ่งระบบเปิดจากงานบุคคลใบแรก (ทุกสถานะ ทุกบอร์ด) · null = ไม่เคยมี (K3x)
 * คัดใบแรกของแต่ละชนิดคำขอ แล้วให้ตัวตัดสินเดียวกับตัวปิดของฐานชี้ว่าชนิดไหนเป็นงานบุคคล (คำขอที่หาไม่เจอแล้ว = นับ)
 */
export async function firstHrCardAt(tenantId: string): Promise<Date | null> {
  const firsts = await prisma.$queryRaw<{ id: string; createdAt: Date }[]>`
    SELECT DISTINCT ON (r."entityType") c."id", c."createdAt" FROM "KanbanCard" c
      LEFT JOIN "ApprovalRequest" r ON c."sourceKey" LIKE 'approval:%' AND r."id" = substring(c."sourceKey" FROM 10) AND r."tenantId" = c."tenantId"
     WHERE c."tenantId" = ${tenantId}
       AND (c."sourceKey" LIKE 'hrleave:%' OR c."sourceKey" LIKE 'hrlife:%' OR c."sourceKey" LIKE 'hrtask:%' OR c."sourceKey" LIKE 'approval:%')
     ORDER BY r."entityType", c."createdAt"
  `;
  const hr = await hrCardsAmong(tenantId, firsts.map((c) => c.id));
  return firsts.filter((c) => hr.has(c.id)).reduce<Date | null>((min, c) => (min && min <= c.createdAt ? min : c.createdAt), null);
}

/** ชนิดของ error อย่างเดียว ไม่มีข้อความ — ข้อความอาจมีชื่อการ์ด/ชื่อคนติดมา */
export function errKind(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  return `${e instanceof Error ? e.name : "ไม่ใช่ Error"}${typeof code === "string" ? ` [${code}]` : ""}`;
}

async function hrAmong(tenantId: string, where: Prisma.Sql): Promise<Set<string>> {
  const suspects = await prisma.$queryRaw<{ id: string }[]>`
    SELECT c."id" FROM "KanbanCard" c
     WHERE c."tenantId" = ${tenantId} AND ${where}
       AND (c."mirrorOfId" IS NOT NULL OR c."recurrenceParentId" IS NOT NULL OR c."sourceType"::text IN ('TEMPLATE', 'AUTOMATION')
            OR c."sourceKey" LIKE 'hrleave:%' OR c."sourceKey" LIKE 'hrlife:%' OR c."sourceKey" LIKE 'hrtask:%' OR c."sourceKey" LIKE 'approval:%'
            OR EXISTS (SELECT 1 FROM "KanbanActivity" a WHERE a."cardId" = c."id" AND a."type"::text = 'CARD_CREATED'
                          AND (a."data" ->> 'duplicatedFromCardId' IS NOT NULL OR a."data" ->> 'copiedFromCardId' IS NOT NULL)))
  `;
  const hr = await hrCardsIn(tenantId, { leave: true, people: true, approvals: true }, suspects);
  return new Set(suspects.map((c) => c.id).filter((id) => hr.ids.has(id)));
}

/** เงื่อนไข "ไม่ใช่การ์ดงานบุคคล" สำหรับต่อเข้า where */
export const exceptCards = (ids: ReadonlySet<string> | undefined): { id?: { notIn: string[] } } => (ids?.size ? { id: { notIn: [...ids] } } : {});

/** แถวทั่วไปครบทุกแถว แล้วตามด้วยแถวงานบุคคลเท่าที่ยังไม่เกิน `TOOL_ROWS` (กติกาข้อ 2) */
export function hrRowsLast<T>(rows: readonly T[], isHr: (row: T) => boolean): T[] {
  const plain = rows.filter((r) => !isHr(r));
  return [...plain, ...rows.filter(isHr).slice(0, Math.max(0, TOOL_ROWS - plain.length))];
}
