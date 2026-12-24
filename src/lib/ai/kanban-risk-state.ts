// kanban-risk-state.ts — ตัวตรวจ `byState` ของตารางชั้นบอร์ดงาน (native B2-R1 · `lib/modules/kanban/api/risk-tiers.ts`)
//
// คืนชื่อเงื่อนไขที่ตรวจฐานแล้วว่า **ไม่** เข้า ⇒ ส่งต่อให้ `tierOf(op, { input, cleared })` · หาไม่เจอ/ไม่แน่ใจ = ไม่คืน = ถือว่าเข้า (ชั้นสูง)
// อยู่ชั้น AI ไม่ใช่ในโมดูลบอร์ดงาน: ต้องอ่านกิจกรรม CRM ที่ชี้มาหาการ์ด (โมดูลบอร์ดงานไม่รู้จัก CRM)
// 🔴 ผู้เรียกคือ `ai/immediate.ts` (ทำทันที): ก่อนลงมือ และซ้ำในธุรกรรมของ `moveCard` (ส่ง `db`)

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/core/db";

/** `sourceKey` ของการ์ดแจ้งซ่อมหอ (= `REPAIR_CARD_PREFIX` ของ platform/kanban-bridges.ts) */
const REPAIR_SOURCE_PREFIX = "dorm.repair#";

type Input = Record<string, unknown>;

/** คำสั่งที่ทำกับการ์ดที่มีอยู่แล้วและตารางชั้นมี `byState` → การ์ดใบไหน (ข้อในเช็คลิสต์ = การ์ดของข้อนั้น) */
const ON_CARD = new Set(["cards.move", "cards.complete", "cards.mirror", "cards.assignees.set", "comments.create"]);
async function cardIdsOf(db: Prisma.TransactionClient, tenantId: string, opId: string, params: Record<string, string>, input: Input): Promise<string[]> {
  if (opId === "cards.bulk") return Array.isArray(input.cardIds) ? [...new Set(input.cardIds.map(String))] : [];
  if (!params.id) return [];
  if (ON_CARD.has(opId)) return [params.id];
  if (opId !== "checklist-items.update") return [];
  const item = await db.kanbanChecklistItem.findFirst({ where: { id: params.id, tenantId }, select: { checklist: { select: { cardId: true } } } });
  return item ? [item.checklist.cardId] : [];
}

export async function kanbanRiskCleared(ctx: { tenantId: string; systemId: string }, opId: string, params: Record<string, string>, input: Input, db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient): Promise<ReadonlySet<string>> {
  const cleared = new Set<string>();
  const ids = await cardIdsOf(db, ctx.tenantId, opId, params, input);
  if (ids.length === 0) return cleared;
  const cards = await db.kanbanCard.findMany({ where: { id: { in: ids }, ...ctx }, select: { id: true, mirrorOfId: true, board: { select: { visibility: true } } } });
  if (cards.length !== ids.length) return cleared;

  if (opId === "cards.mirror" && cards.every((c) => c.board.visibility === "TENANT")) cleared.add("sourceBoardPrivate");

  // ต้นฉบับ + การ์ดสะท้อนทุกใบ: ปิดใบใดใบหนึ่งมีผลถึงกัน
  const sources = cards.map((c) => c.mirrorOfId ?? c.id);
  const family = await db.kanbanCard.findMany({ where: { tenantId: ctx.tenantId, OR: [{ id: { in: [...ids, ...sources] } }, { mirrorOfId: { in: sources } }] }, select: { id: true, sourceKey: true } });
  if (!family.some((c) => c.sourceKey?.startsWith(REPAIR_SOURCE_PREFIX))) cleared.add("dormRepairCard");

  const all = family.map((c) => c.id);
  const [links, activities, column] = await Promise.all([
    db.kanbanCardLink.count({ where: { tenantId: ctx.tenantId, cardId: { in: all }, removedAt: null, linkType: { not: "URL" } } }),
    db.crmActivity.count({ where: { tenantId: ctx.tenantId, kanbanCardId: { in: all } } }),
    opId === "cards.move" && typeof input.toColumnId === "string" ? db.kanbanColumn.findFirst({ where: { id: input.toColumnId, ...ctx, status: "ACTIVE" }, select: { isDoneColumn: true } }) : null,
  ]);
  if (links === 0 && activities === 0) cleared.add("linkedCard");
  if (column?.isDoneColumn === false) cleared.add("doneColumn");
  return cleared;
}
