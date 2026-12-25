// hr-cards.ts — การ์ดที่ระบบเปิดจากงานบุคคล ในคำตอบของทางเครื่องมือ (K3g C3 · K3h H2)
//
// แอปที่คนเชื่อมโดยไม่ได้ติ๊กงานบุคคล: ฐานตัดแถวการ์ดพวกนี้ออกจากผล (`lib/ai/kanban-hr-mask.ts`) **หลัง** op ตอบแล้ว
//   ⇒ จำนวน หน้า cursor ธง ที่คิดรวมการ์ดพวกนี้ ยังบอกได้ว่ามีใบลาของคนที่ถาม · op ไม่รู้ว่าผู้ถามได้รับอนุญาตไหม
// กติกาของทุก op ที่อ่านผ่านเครื่องมือ (`viaAssistant`):
//   1) ทุกตัวเลข/หน้า/ธง คิดจากการ์ดทั่วไปเท่านั้น — ผู้ที่ถูกตัดแถวได้คำตอบเหมือนร้านที่ไม่มีการ์ดงานบุคคลเลย
//   2) แถวงานบุคคลยังส่งไป (คนที่ได้รับอนุญาตต้องเห็น) ต่อท้าย และ**ไม่ทำให้รายการยาวเกิน `TOOL_ROWS`** —
//      เกินนั้นฐานใส่ข้อความ "…แสดง 20 จาก N รายการ" ซึ่ง N นับก่อนตัด
// จอแอปและ REST ไม่ผ่านไฟล์นี้

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { KanbanCtx } from "./types";

/** = `MAX_ROWS` ของ `lib/ai/kanban-ops.ts` (โมดูลนี้ import ไม่ได้ — ข้อสอบ K3h เทียบไว้) */
export const TOOL_ROWS = 20;

// คำนำหน้า `sourceKey` ชุดเดียวกับตัวปิดของฐาน: ใบลา · วงจรการจ้าง · คำขออนุมัติของ HR
const HR_SOURCES = ["hrleave:", "hrlife:", "hrtask:"] as const;
const APPROVAL_SOURCE = "approval:";
/** กติกาเดียวกับ `isHrApprovalEntity` ของโมดูล hr (โมดูลนี้ import ไม่ได้ — ข้อสอบ K3g เทียบสองตัวไว้) */
export const isHrRequestType = (entityType: string): boolean => /^hr([A-Z._]|$)/i.test(entityType);

const requestOf = (key: string | null) => (key?.startsWith(APPROVAL_SOURCE) ? key.slice(APPROVAL_SOURCE.length) : null);
const maybeHr = { OR: [...HR_SOURCES, APPROVAL_SOURCE].map((p) => ({ sourceKey: { startsWith: p } })) } satisfies Prisma.KanbanCardWhereInput;

/** id ของการ์ดงานบุคคลบนบอร์ดเหล่านี้ (ทุกสถานะ · รวมใบสะท้อนของมัน) · คำขอที่หาไม่เจอแล้ว = ไม่รู้ชนิด ⇒ นับเป็นงานบุคคล */
export async function hrCardIds(ctx: KanbanCtx, boardIds: string[]): Promise<Set<string>> {
  if (boardIds.length === 0) return new Set();
  const base = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const [own, mirrors] = await Promise.all([
    prisma.kanbanCard.findMany({ where: { ...base, boardId: { in: boardIds }, ...maybeHr }, select: { id: true, sourceKey: true } }),
    prisma.kanbanCard.findMany({ where: { ...base, boardId: { in: boardIds }, mirrorOfId: { not: null } }, select: { id: true, mirrorOfId: true } }),
  ]);
  const sources = mirrors.length ? await prisma.kanbanCard.findMany({ where: { ...base, id: { in: mirrors.map((m) => m.mirrorOfId!) }, ...maybeHr }, select: { id: true, sourceKey: true } }) : [];
  const cards = [...own, ...sources];
  const requestIds = cards.flatMap((c) => requestOf(c.sourceKey) ?? []);
  const requests = requestIds.length ? await prisma.approvalRequest.findMany({ where: { tenantId: ctx.tenantId, id: { in: requestIds } }, select: { id: true, entityType: true } }) : [];
  const other = new Set(requests.filter((r) => !isHrRequestType(r.entityType)).map((r) => r.id));
  const hr = new Set(cards.filter((c) => !other.has(requestOf(c.sourceKey) ?? "")).map((c) => c.id));
  return new Set([...own.map((c) => c.id).filter((id) => hr.has(id)), ...mirrors.filter((m) => hr.has(m.mirrorOfId!)).map((m) => m.id)]);
}

/** เงื่อนไข "ไม่ใช่การ์ดงานบุคคล" สำหรับต่อเข้า where */
export const exceptCards = (ids: ReadonlySet<string> | undefined): { id?: { notIn: string[] } } => (ids?.size ? { id: { notIn: [...ids] } } : {});

/** แถวทั่วไปครบทุกแถว แล้วตามด้วยแถวงานบุคคลเท่าที่ยังไม่เกิน `TOOL_ROWS` (กติกาข้อ 2) */
export function hrRowsLast<T>(rows: readonly T[], isHr: (row: T) => boolean): T[] {
  const plain = rows.filter((r) => !isHr(r));
  return [...plain, ...rows.filter(isHr).slice(0, Math.max(0, TOOL_ROWS - plain.length))];
}
