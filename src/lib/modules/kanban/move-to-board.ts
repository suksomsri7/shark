// move-to-board.ts — ย้ายการ์ดไปอีกบอร์ดของระบบเดียวกัน (K3d · โครงการ native) — หน้าเว็บเดิมไม่มีปุ่มนี้ (`moveCard` ปฏิเสธ `CROSS_BOARD`)
//
// กติกา (เหตุผลเต็ม: ledger/native-plan/kanban-briefs/K3d.md)
//   · ผู้แก้ทั้งสองบอร์ด (เท่า `mirrorCard`) · มองไม่เห็นบอร์ดใด = 404 เหมือนไม่มีจริง
//   · ตำแหน่ง เพดานงาน คอลัมน์เสร็จ เหตุการณ์ = กติกาเดียวกับ `moves.moveCard` (ใช้ตัวช่วยชุดเดียวกัน)
//   · เนื้อหา คน ขั้นตอน ความเห็น ไฟล์ ลิงก์ ผู้ติดตาม ผูกกับการ์ด ⇒ ตามไปเอง · ป้าย/ช่องข้อมูลเป็นของบอร์ด ⇒ เทียบด้วยชื่อ
// 🔴 ใบสะท้อนย้ายไม่ได้: ผู้แก้ของบอร์ดที่มีใบสะท้อนอาจมองไม่เห็นต้นฉบับ — ถ้าย้ายได้ = พาเนื้อหาของบอร์ดลับไปเปิดบอร์ดอื่น
// 🔴 ลำดับล็อก: บอร์ด (เรียง id) → คอลัมน์ (เรียง id) → การ์ด · บอร์ดใช้ NO KEY UPDATE เพราะแถวลูกที่คนอื่นกำลังเขียน (การ์ด/ประวัติ)
//    ถือ KEY SHARE ของบอร์ดอยู่ — ล็อกแบบ FOR UPDATE จะค้างกับการย้ายปกติ

import type { Prisma } from "@prisma/client";
import { emitOutbox } from "@/lib/core/outbox";
import { KanbanNotFoundError } from "./access";
import { logActivity } from "./activity-log";
import { prisma } from "./db";
import { carryCardFields } from "./fields";
import { carryCardLabels } from "./labels";
import { KANBAN_LIMITS } from "./limits";
import { assertBoardRole } from "./members";
import { lockColumns, maxKeyLength, rebalanceColumnCards, renumberCardSortOrder, resolveNeighbors, TX_OPTS, type Tx } from "./moves";
import { cardLink, notifyWatchers } from "./notify";
import { keyBetween } from "./ordering";
import { boardSignal, publishBoardSignal } from "./realtime";
import type { KanbanCtx } from "./types";

export type MoveToBoardFailCode = "CARD_ARCHIVED" | "BOARD_ARCHIVED" | "SAME_BOARD" | "MIRROR" | "HAS_MIRROR" | "NOT_FOUND" | "WIP_LIMIT" | "CHANGED";

/** ของที่ต้องคืนเมื่อย้อนกลับ (`my-tasks.undoDetailed`) */
export type MoveToBoardRestore = { cardNo: number | null; completedAt: string | null; labelIds: string[] };

export type MoveToBoardInput = {
  cardId: string;
  toBoardId: string;
  /** ไม่บอก = คอลัมน์แรกของบอร์ด */
  toColumnId?: string | null;
  beforeCardId?: string | null;
  afterCardId?: string | null;
  /** ผู้สั่งสร้างป้ายในบอร์ดปลายทางได้ไหม (`kanban.label.manage`) — ไม่ได้ = ป้ายที่ไม่มีชื่อนั้นถูกเอาออก */
  mayCreateLabels: boolean;
  restore?: MoveToBoardRestore;
  /** การ์ดต้องยังอยู่ตรงนี้ (ย้อนกลับ) — ย้ายต่อไปที่อื่นแล้ว = `CHANGED` ไม่ดึงเนื้อหาของบอร์ดที่สามกลับมา (K3e C3) */
  expect?: { boardId: string; columnId: string };
};

/** `payload` ของ `KanbanUndoToken` ชนิด `card.moveToBoard` */
export type MoveToBoardUndo = { cardId: string; boardId: string; columnId: string; beforeCardId: string | null; movedTo: { boardId: string; columnId: string } } & MoveToBoardRestore;

export type MoveToBoardResult =
  | {
      ok: true;
      card: { id: string; boardId: string; columnId: string; cardNo: number | null; position: string | null; completedAt: Date | null; title: string };
      boardName: string;
      columnName: string;
      placedAt: "between" | "end";
      from: { boardId: string; columnId: string; cardNo: number | null };
      createdLabels: { id: string; name: string }[];
      droppedLabels: string[];
      hiddenFields: string[];
      /** ใบสะท้อนที่ยังใช้งานบนบอร์ดอื่น — คนของบอร์ดเหล่านั้นยังเห็นเนื้อหาต่อ */
      activeMirrors: number;
      undo: MoveToBoardUndo;
    }
  | { ok: false; code: MoveToBoardFailCode; message: string };

const CHANGED_TH = "มีคนย้ายการ์ดนี้ไปก่อนแล้ว — โหลดใหม่แล้วลองอีกครั้ง";
const CARD_NOT_FOUND_TH = "ไม่พบการ์ดนี้";
const fail = (code: MoveToBoardFailCode, message: string): MoveToBoardResult => ({ ok: false, code, message });

/** ล็อกบอร์ด (เรียง id) แล้วคืนตัวที่ยังใช้งานอยู่ */
async function lockActiveBoards(tx: Tx, ctx: KanbanCtx, ids: readonly string[]): Promise<Set<string>> {
  const active = new Set<string>();
  for (const id of [...ids].sort()) {
    const rows = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status"::text AS status FROM "KanbanBoard"
       WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
       FOR NO KEY UPDATE
    `;
    if (rows[0]?.status === "ACTIVE") active.add(id);
  }
  return active;
}

/** เลขการ์ดของบอร์ดปลายทาง — ย้อนกลับใช้เลขเดิม (เลขเดินหน้าอย่างเดียว จึงว่างเสมอ · ตรวจไว้กันข้อมูลเก่า) */
async function takeCardNo(tx: Tx, boardId: string, old: number | null): Promise<number | null> {
  if (old !== null && (await tx.kanbanCard.count({ where: { boardId, cardNo: old } })) === 0) return old;
  const seq = await tx.$queryRaw<{ cardNoSeq: number }[]>`
    UPDATE "KanbanBoard" SET "cardNoSeq" = "cardNoSeq" + 1 WHERE id = ${boardId} RETURNING "cardNoSeq"
  `;
  return seq[0]?.cardNoSeq ?? null;
}

/** ไม่มีสิทธิ์ = โยน (404/403 ตาม §6.3) · ผู้ใช้ทำถูกแต่สภาพไม่ให้ = `{ok:false, code}` และยังไม่เขียนอะไร */
export async function moveCardToBoard(ctx: KanbanCtx, input: MoveToBoardInput): Promise<MoveToBoardResult> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const card = await prisma.kanbanCard.findFirst({ where: { id: input.cardId, ...scope }, select: { id: true, boardId: true, columnId: true, status: true, mirrorOfId: true } });
  if (!card) throw new KanbanNotFoundError(CARD_NOT_FOUND_TH);
  await assertBoardRole(ctx, card.boardId, "EDITOR").catch((e: unknown) => {
    throw e instanceof KanbanNotFoundError ? new KanbanNotFoundError(CARD_NOT_FOUND_TH) : e;
  });
  const { board: toBoard } = await assertBoardRole(ctx, input.toBoardId, "EDITOR");
  const fromBoardId = card.boardId;
  if (input.expect && input.expect.boardId !== fromBoardId) return fail("CHANGED", CHANGED_TH);
  if (toBoard.id === fromBoardId) return fail("SAME_BOARD", "การ์ดนี้อยู่ในบอร์ดนี้อยู่แล้ว");
  if (card.mirrorOfId) return fail("MIRROR", "การ์ดสะท้อนย้ายไปบอร์ดอื่นไม่ได้ — ย้ายที่การ์ดต้นฉบับ หรือสะท้อนไปบอร์ดนั้นแทน");
  if (card.status !== "ACTIVE") return fail("CARD_ARCHIVED", "การ์ดนี้ถูกเก็บเข้าคลังไปแล้ว");

  const result = await prisma.$transaction(async (tx): Promise<MoveToBoardResult> => {
    const active = await lockActiveBoards(tx, ctx, [fromBoardId, toBoard.id]);
    if (!active.has(toBoard.id)) return fail("BOARD_ARCHIVED", "บอร์ดปลายทางถูกเก็บเข้าคลังแล้ว — กู้คืนบอร์ดก่อนจึงย้ายการ์ดไปได้");
    if (!active.has(fromBoardId)) return fail("BOARD_ARCHIVED", "บอร์ดของการ์ดนี้ถูกเก็บเข้าคลังแล้ว — กู้คืนบอร์ดก่อนจึงย้ายการ์ดได้");
    const columnWhere = { boardId: toBoard.id, ...scope, status: "ACTIVE" as const };
    const wanted = await tx.kanbanColumn.findFirst({
      where: { ...columnWhere, ...(input.toColumnId ? { id: input.toColumnId } : {}) },
      orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    if (!wanted) return fail("NOT_FOUND", "ไม่พบคอลัมน์ปลายทางในบอร์ดนี้");
    await lockColumns(tx, ctx, [card.columnId, wanted.id]);
    await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" = ${card.id} FOR UPDATE`;

    // อ่านซ้ำหลังได้ล็อก
    const [fresh, col] = [
      await tx.kanbanCard.findFirst({ where: { id: card.id, ...scope } }),
      await tx.kanbanColumn.findFirst({ where: { ...columnWhere, id: wanted.id }, select: { id: true, name: true, isDoneColumn: true, wipLimit: true } }),
    ];
    if (!fresh || fresh.boardId !== fromBoardId || (input.expect && input.expect.columnId !== fresh.columnId)) return fail("CHANGED", CHANGED_TH);
    if (fresh.status !== "ACTIVE") return fail("CARD_ARCHIVED", "การ์ดนี้ถูกเก็บเข้าคลังไปแล้ว");
    if (!col) return fail("NOT_FOUND", "ไม่พบคอลัมน์ปลายทางในบอร์ดนี้");
    if ((await tx.kanbanCard.count({ where: { ...scope, boardId: toBoard.id, mirrorOfId: fresh.id, status: "ACTIVE" } })) > 0) {
      return fail("HAS_MIRROR", "บอร์ดปลายทางมีการ์ดสะท้อนของการ์ดนี้อยู่แล้ว — เก็บการ์ดสะท้อนเข้าคลังก่อนจึงย้ายไปได้");
    }
    if (col.wipLimit !== null) {
      const inColumn = await tx.kanbanCard.count({ where: { columnId: col.id, ...scope, status: "ACTIVE" } });
      if (inColumn >= col.wipLimit) return fail("WIP_LIMIT", `คอลัมน์เต็ม (${inColumn}/${col.wipLimit}) — ปิดงานที่ค้างก่อน`);
    }

    // ใบถัดไปในคอลัมน์เดิม = ที่ที่การย้อนกลับจะวางคืน
    const next = fresh.position === null ? null : await tx.kanbanCard.findFirst({ where: { columnId: fresh.columnId, ...scope, status: "ACTIVE", position: { gt: fresh.position } }, orderBy: { position: "asc" }, select: { id: true } });
    const nb = await resolveNeighbors(tx, ctx, col.id, fresh.id, input.beforeCardId ?? null, input.afterCardId ?? null);
    const doneAt = fresh.completedAt ?? (input.restore?.completedAt ? new Date(input.restore.completedAt) : null);
    const now = new Date();
    const completedAt = col.isDoneColumn ? (doneAt ?? now) : null;
    const justCompleted = col.isDoneColumn && doneAt === null;
    const updated = await tx.kanbanCard.update({
      where: { id: fresh.id },
      data: { boardId: toBoard.id, columnId: col.id, position: keyBetween(nb.prev, nb.next), cardNo: await takeCardNo(tx, toBoard.id, input.restore?.cardNo ?? null), completedAt } satisfies Prisma.KanbanCardUncheckedUpdateInput,
    });
    const labels = await carryCardLabels(tx, ctx, fresh.id, toBoard.id, { mayCreate: input.mayCreateLabels, restoreIds: input.restore?.labelIds });
    const hiddenFields = await carryCardFields(tx, fresh.id, fromBoardId, toBoard.id);
    if ((await maxKeyLength(tx, ctx, col.id)) > KANBAN_LIMITS.positionRebalanceLength) await rebalanceColumnCards(tx, ctx, col.id);
    await renumberCardSortOrder(tx, ctx, col.id);
    await renumberCardSortOrder(tx, ctx, fresh.columnId);

    // ประวัติ 2 แถว: บนการ์ด (ตามการ์ดไป) และที่บอร์ดเดิม (ไม่ผูกการ์ด จดแค่เลขเดิม)
    // 🔴 ห้ามใส่ชื่อการ์ดในแถวที่ไม่มี cardId: ตัวลบข้อมูลส่วนบุคคล (`links.maskCardsInTx`) หาแถวด้วย cardId — ชื่อลูกค้าจะค้าง (K3e S1)
    const by = { tenantId: ctx.tenantId, actorUserId: ctx.actorUserId ?? null };
    await logActivity(tx, { ...by, boardId: toBoard.id, cardId: fresh.id, type: "CARD_MOVED", data: { crossBoard: "in", fromColumnId: fresh.columnId, toColumnId: col.id } });
    await logActivity(tx, { ...by, boardId: fromBoardId, type: "CARD_MOVED", data: { crossBoard: "out", fromColumnId: fresh.columnId, cardNo: fresh.cardNo } });
    if (justCompleted) await logActivity(tx, { ...by, boardId: toBoard.id, cardId: fresh.id, type: "CARD_COMPLETED", data: { toColumnId: col.id, completedAt: now.toISOString() } });

    // เหตุการณ์ชุดเดียวกับ `moveCard` · `boardId` = บอร์ดใหม่ ⇒ กฎอัตโนมัติของบอร์ดใหม่ทำงาน
    const event = { ...scope, unitId: toBoard.unitId };
    const about = { cardId: fresh.id, boardId: toBoard.id, cardNo: updated.cardNo };
    await emitOutbox(tx, { ...event, type: "kanban.card.moved", idempotencyKey: `kanban.card.moved#${fresh.id}#${updated.updatedAt.getTime()}`, payload: { ...about, fromBoardId, fromColumnId: fresh.columnId, toColumnId: col.id, title: updated.title } });
    if (justCompleted) {
      await emitOutbox(tx, { ...event, type: "kanban.card.completed", idempotencyKey: `kanban.card.completed#${fresh.id}#${now.getTime()}`, payload: { ...about, columnId: col.id, completedAt: now.toISOString(), actorUserId: ctx.actorUserId ?? null } });
    }

    const from = { boardId: fromBoardId, columnId: fresh.columnId, cardNo: fresh.cardNo };
    return {
      ok: true,
      card: await tx.kanbanCard.findUniqueOrThrow({ where: { id: fresh.id }, select: { id: true, boardId: true, columnId: true, cardNo: true, position: true, completedAt: true, title: true } }),
      boardName: toBoard.name,
      columnName: col.name,
      placedAt: nb.placedAt,
      from,
      createdLabels: labels.created,
      droppedLabels: labels.dropped.map((l) => l.name),
      hiddenFields,
      undo: { cardId: fresh.id, ...from, beforeCardId: next?.id ?? null, completedAt: fresh.completedAt?.toISOString() ?? null, labelIds: labels.dropped.map((l) => l.id), movedTo: { boardId: toBoard.id, columnId: col.id } },
      activeMirrors: await tx.kanbanCard.count({ where: { ...scope, mirrorOfId: fresh.id, status: "ACTIVE" } }),
    };
  }, TX_OPTS);
  if (!result.ok) return result;

  for (const boardId of [fromBoardId, toBoard.id]) await publishBoardSignal(ctx, boardId, boardSignal({ type: "card.moved", boardId, cardId: card.id }));
  // อ่านผู้รับจากบอร์ดที่การ์ดอยู่ตอนนี้ ⇒ คนที่มองไม่เห็นบอร์ดใหม่ไม่ได้ใบนี้
  await notifyWatchers(ctx, {
    cardId: card.id,
    kind: "MOVED",
    actorUserId: ctx.actorUserId ?? null,
    title: "การ์ดที่คุณติดตามถูกย้ายไปบอร์ดอื่น",
    cardTitle: result.card.title,
    body: (name) => `${name} ถูกย้ายไปบอร์ด "${toBoard.name}" คอลัมน์ "${result.columnName}" · ${cardLink(ctx.systemId, toBoard.id, card.id)}`,
  });
  return result;
}
