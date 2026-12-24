// kanban-risk-state.ts — ตัวตรวจ `byState` ของตารางชั้นบอร์ดงาน (native B2-R1 · `lib/modules/kanban/api/risk-tiers.ts`)
//
// คืนชื่อเงื่อนไขที่ตรวจฐานแล้วว่า **ไม่** เข้า ⇒ ส่งต่อให้ `tierOf(op, { input, cleared })` · หาไม่เจอ/ไม่แน่ใจ = ไม่คืน = ถือว่าเข้า (ชั้นสูง)
// อยู่ชั้น AI ไม่ใช่ในโมดูลบอร์ดงาน: ต้องอ่านกิจกรรม CRM ที่ชี้มาหาการ์ด (โมดูลบอร์ดงานไม่รู้จัก CRM)
// 🔴 ผู้เรียกคือ B2d (ทำทันที) — วันนี้ใช้ในข้อสอบเท่านั้น

import { prisma } from "@/lib/core/db";

/** `sourceKey` ของการ์ดแจ้งซ่อมหอ (= `REPAIR_CARD_PREFIX` ของ platform/kanban-bridges.ts) */
const REPAIR_SOURCE_PREFIX = "dorm.repair#";

type Input = Record<string, unknown>;

export async function kanbanRiskCleared(ctx: { tenantId: string; systemId: string }, opId: string, params: Record<string, string>, input: Input): Promise<ReadonlySet<string>> {
  const cleared = new Set<string>();
  const ids = [...new Set(opId === "cards.bulk" ? (Array.isArray(input.cardIds) ? input.cardIds.map(String) : []) : params.id ? [params.id] : [])];
  if (!["cards.move", "cards.complete", "cards.bulk", "cards.mirror"].includes(opId) || ids.length === 0) return cleared;
  const cards = await prisma.kanbanCard.findMany({ where: { id: { in: ids }, ...ctx }, select: { id: true, mirrorOfId: true, board: { select: { visibility: true } } } });
  if (cards.length !== ids.length) return cleared;

  if (opId === "cards.mirror") {
    if (cards.every((c) => c.board.visibility === "TENANT")) cleared.add("sourceBoardPrivate");
    return cleared;
  }

  // ต้นฉบับ + การ์ดสะท้อนทุกใบ: ปิดใบใดใบหนึ่งมีผลถึงกัน
  const sources = cards.map((c) => c.mirrorOfId ?? c.id);
  const family = await prisma.kanbanCard.findMany({ where: { tenantId: ctx.tenantId, OR: [{ id: { in: [...ids, ...sources] } }, { mirrorOfId: { in: sources } }] }, select: { id: true, sourceKey: true } });
  if (!family.some((c) => c.sourceKey?.startsWith(REPAIR_SOURCE_PREFIX))) cleared.add("dormRepairCard");
  if (opId !== "cards.move") return cleared;

  const all = family.map((c) => c.id);
  const [links, activities, column] = await Promise.all([
    prisma.kanbanCardLink.count({ where: { tenantId: ctx.tenantId, cardId: { in: all }, removedAt: null, linkType: { not: "URL" } } }),
    prisma.crmActivity.count({ where: { tenantId: ctx.tenantId, kanbanCardId: { in: all } } }),
    typeof input.toColumnId === "string" ? prisma.kanbanColumn.findFirst({ where: { id: input.toColumnId, ...ctx, status: "ACTIVE" }, select: { isDoneColumn: true } }) : null,
  ]);
  if (links === 0 && activities === 0) cleared.add("linkedCard");
  if (column?.isDoneColumn === false) cleared.add("doneColumn");
  return cleared;
}
