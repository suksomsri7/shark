// my-tasks.ts — "งานของฉัน" ใหม่ + ปัดเสร็จ/เก็บบนมือถือ + undo 5 นาที (K1.13 · KANBAN-RUN §K1.13)
//
// 🔴 ไฟล์นี้แตะ prisma โดยตรง ⇒ **server-only** — ห้าม client component import จากที่นี่เด็ดขาด
//    (บทเรียนจาก K1.11/K1.12: Turbopack ลากทั้งไฟล์เข้าบันเดิลฝั่ง browser ถ้า client component
//    import ชื่อใดก็ได้จากไฟล์เดียวกัน) — DTO ทั้งหมดอยู่ใน `types.ts` (บริสุทธิ์) ให้ `MyTasks.tsx`
//    `import type` ตรง ๆ ได้โดยไม่ลาก `db.ts` → `pg` ไปด้วย
//
// ═══ myTasksOverview ═══
// รวมการ์ดที่ actor เป็นผู้รับผิดชอบ (assigneeUserId ∪ KanbanCardAssignee — เหมือน listMyCards เดิม)
// เฉพาะบอร์ดที่ยังใช้งาน (K3l) และมองเห็น (`visibleBoardsWhere`) แล้วจัดกลุ่มตามกำหนดส่งด้วยสูตรเดียวกับตัวกรอง K1.11
// (`dueBucketOf` ของ `filters.ts`) — ปฏิทินไทย จันทร์–อาทิตย์ (Asia/Bangkok)
//
// ═══ ปัดเสร็จ/เก็บ + undo ═══
// `completeCard`/`archiveWithUndo` เรียกฟังก์ชัน service เดิมที่ตรวจสิทธิ์/เขียนกิจกรรมไว้แล้ว
// (`moveCard`/`archiveCard`) แล้วสร้างแถว `KanbanUndoToken` เก็บ "ข้อมูลย้อนกลับ" พอให้ `undo()`
// คืนสภาพเดิมได้เอง — รูปแบบเดียวกับ `AccountUndoToken`/`undo-stack.ts` ของบัญชี (one-shot · อายุ
// 5 นาที · ผูก tenant+system+**user เดียวกันเท่านั้น** ที่เลิกทำได้)

import { Prisma } from "@prisma/client";
import { KanbanForbiddenError, KanbanNotFoundError, visibleBoardsWhere } from "./access";
import { archiveCard, restoreCard } from "./cards";
import { listMyChecklistItems } from "./checklists";
import { undoCreateLabel, type LabelCreateUndo } from "./labels";
import { prisma } from "./db";
import { BKK_OFFSET_MS, bkkDayStartMs, dayIndexOf, dueBucketOf } from "./filters";
import { assertBoardRole, assertCardRole } from "./members";
import { moveCardToBoard, type MoveToBoardUndo } from "./move-to-board";
import { moveCard, type MoveCardFailCode } from "./moves";
import { undoCardSet, type CardSetUndo } from "./undo-set";
import { myWatched } from "./watch";
import type { KanbanActor, KanbanCtx, KanbanTagColor, MyTaskCardDto, MyTasksOverviewDto } from "./types";

/** งานค้างที่คืนต่อครั้ง — เกินนี้ตัดใบที่กำหนดส่งไกลสุด และบอกด้วย `truncated` */
const MY_TASKS_MAX = 300;

const UNDO_TTL_MS = 5 * 60 * 1000; // 5 นาที (เท่า AccountUndoToken) — toast บนจอโชว์แค่ 5 วิ แต่ token อยู่ได้นานกว่านั้น

// ───────────────────────── myTasksOverview ─────────────────────────

/** จันทร์–อาทิตย์ (เวลาไทย) ที่ครอบเวลา `nowMs` — คืนช่วง [start, end) เป็น ms ของ UTC สำหรับคิวรี/เทียบ */
function currentWeekRangeMs(nowMs: number): { startMs: number; endMs: number } {
  const nowDay = dayIndexOf(nowMs);
  const nowWeekday = new Date(nowMs + BKK_OFFSET_MS).getUTCDay(); // 0 = อาทิตย์
  const mondayOffset = (nowWeekday + 6) % 7;
  const weekStartDay = nowDay - mondayOffset;
  return { startMs: bkkDayStartMs(weekStartDay), endMs: bkkDayStartMs(weekStartDay + 7) };
}

/**
 * งานของฉันข้ามทุกบอร์ดที่ `actor` มองเห็น จัดกลุ่มตามกำหนดส่ง (ปฏิทินไทย) + รายการเช็คลิสต์ที่มอบหมายให้ฉัน
 * — เฉพาะการ์ด ACTIVE ที่ยังไม่เสร็จ (`completedAt === null`) เท่านั้นที่อยู่ในกลุ่ม `groups.*`
 *   (การ์ดที่เสร็จแล้วนับใน `counts.doneThisWeek` อย่างเดียว ไม่โผล่ในกลุ่มไหนเลย — ตามสัญญา §K1.13)
 * `watching` (K2.11) = การ์ดที่ฉัน "ติดตาม" แต่ไม่ได้รับผิดชอบ — บล็อกล่างขวาของภาพ 06
 * `ofUserId` (K3c) = ดูงานของคนอื่น: 🔴 การมองเห็นบอร์ดยังเป็นของ `actor` (ผู้ถาม) เสมอ — ห้ามเอา id ของเขามาใส่ใน actor
 *   (บทบาทของฉัน + id ของเขา = เห็นการ์ดในบอร์ดลับที่เขาเป็นสมาชิก)
 */
export async function myTasksOverview(
  ctx: KanbanCtx,
  actor: KanbanActor,
  opts: { now: Date; ofUserId?: string },
): Promise<MyTasksOverviewDto> {
  const nowMs = opts.now.getTime();
  const userId = opts.ofUserId ?? actor.userId;

  const assigned = await prisma.kanbanCardAssignee.findMany({
    where: { tenantId: ctx.tenantId, userId },
    select: { cardId: true },
  });
  const assignedIds = assigned.map((a) => a.cardId);

  const mine = {
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    status: "ACTIVE",
    OR: [{ assigneeUserId: userId }, ...(assignedIds.length ? [{ id: { in: assignedIds } }] : [])],
    board: { status: "ACTIVE", ...visibleBoardsWhere(actor) }, // K3l: บอร์ดในคลัง = งานพักไว้ กู้บอร์ดแล้วกลับมาเอง
  } satisfies Prisma.KanbanCardWhereInput;
  const { startMs: weekStartMs, endMs: weekEndMs } = currentWeekRangeMs(nowMs);

  // 🔴 K3b: กรอง "ยังไม่เสร็จ" ที่ฐาน — เดิมดึงรวมงานที่เสร็จแล้วแล้วตัดที่ 300 ⇒ คนที่ปิดงานสะสมเยอะ (กำหนดส่งเก่าเรียงมาก่อน) งานค้างหายจากหน้า
  const [found, doneThisWeek] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { ...mine, completedAt: null },
      include: {
        board: { select: { name: true } },
        column: { select: { name: true } },
        cardLabels: { include: { label: { select: { id: true, name: true, color: true } } } },
      },
      orderBy: [
        { dueAt: { sort: "asc", nulls: "last" } },
        { position: { sort: "asc", nulls: "first" } },
        { sortOrder: "asc" },
        { createdAt: "asc" },
      ],
      take: MY_TASKS_MAX + 1,
    }),
    prisma.kanbanCard.count({ where: { ...mine, completedAt: { gte: new Date(weekStartMs), lt: new Date(weekEndMs) } } }),
  ]);
  const cards = found.slice(0, MY_TASKS_MAX);

  // K1.7: ตราความคืบหน้าเช็คลิสต์ — คิวรีเดียว (group by cardId) ไม่ใช่ต่อการ์ด (กัน N+1 แบบ getBoardView)
  const cardIds = cards.map((c) => c.id);
  const checklistRows = cardIds.length
    ? await prisma.$queryRaw<{ cardId: string; total: bigint; done: bigint }[]>`
        SELECT ch."cardId" as "cardId", COUNT(i.id) as total, COUNT(i.id) FILTER (WHERE i.done) as done
        FROM "KanbanChecklist" ch JOIN "KanbanChecklistItem" i ON i."checklistId" = ch.id
        WHERE ch."cardId" IN (${Prisma.join(cardIds)}) GROUP BY ch."cardId"
      `
    : [];
  const checklistOf = new Map(checklistRows.map((r) => [r.cardId, { done: Number(r.done), total: Number(r.total) }]));

  const toDto = (c: (typeof cards)[number]): MyTaskCardDto => {
    const checklistProgress = checklistOf.get(c.id);
    return {
      id: c.id,
      cardNo: c.cardNo,
      title: c.title,
      boardId: c.boardId,
      boardName: c.board.name,
      columnName: c.column.name,
      dueAt: c.dueAt ? c.dueAt.toISOString() : null,
      labels: c.cardLabels.map((cl) => ({ id: cl.label.id, name: cl.label.name, color: cl.label.color as KanbanTagColor })),
      ...(checklistProgress ? { checklistProgress } : {}),
    };
  };

  const groups: MyTasksOverviewDto["groups"] = { overdue: [], today: [], week: [], later: [], none: [] };
  for (const c of cards) {
    const bucket = dueBucketOf({ id: c.id, title: c.title, dueAt: c.dueAt, completedAt: null }, nowMs);
    const dto = toDto(c);
    if (bucket === "overdue") groups.overdue.push(dto);
    else if (bucket === "today") groups.today.push(dto);
    else if (bucket === "week") groups.week.push(dto);
    else if (bucket === "none") groups.none.push(dto);
    else groups.later.push(dto); // null = มีกำหนดส่งแต่เลยสัปดาห์นี้ไปแล้ว
  }

  const [checklistItems, watching] = await Promise.all([
    listMyChecklistItems(ctx, userId),
    // K2.11: ของที่ฉันเฝ้าดูอยู่ (ไม่ได้รับผิดชอบ) — ไม่ซ้ำกับกลุ่มด้านบนของหน้าเดียวกัน
    myWatched(ctx, actor, userId),
  ]);

  return {
    counts: {
      overdue: groups.overdue.length,
      today: groups.today.length,
      week: groups.week.length,
      none: groups.none.length,
      doneThisWeek,
    },
    groups,
    truncated: found.length > MY_TASKS_MAX,
    checklistItems,
    watching,
  };
}

// ───────────────────────── ปัดขวา = เสร็จ / ปัดซ้าย = เก็บ + undo ─────────────────────────

export type CompleteCardResult =
  | { ok: true; fromColumnId: string; undoToken: string }
  | { ok: false; code: "NO_DONE_COLUMN" | MoveCardFailCode; message: string };

/**
 * ปัดขวา = "เสร็จ" — ย้ายการ์ดเข้าคอลัมน์ที่ตั้งธง `isDoneColumn` ของบอร์ดใบนั้น (คอลัมน์แรกถ้ามีหลายคอลัมน์
 * ที่ตั้งธงไว้) ผ่าน `moveCard` เดิม (ได้ WIP/กิจกรรม/เหตุการณ์/`completedAt` ครบชุดตามที่ K1.4 ทำไว้แล้ว —
 * ไม่เขียนตรรกะย้ายซ้ำที่นี่) แล้วสร้าง undo token ให้กด "เลิกทำ" ได้ภายใน 5 นาที
 * บอร์ดไม่มีคอลัมน์เสร็จเลย → `{ok:false, code:"NO_DONE_COLUMN"}` (ไม่ย้ายอะไรทั้งสิ้น)
 */
export async function completeCard(ctx: KanbanCtx, cardId: string): Promise<CompleteCardResult> {
  const { boardId } = await assertCardRole(ctx, cardId, "EDITOR");
  const actorUserId = ctx.actorUserId;
  if (!actorUserId) throw new KanbanForbiddenError("ต้องเข้าสู่ระบบก่อน");

  const doneColumn = await prisma.kanbanColumn.findFirst({
    where: { boardId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE", isDoneColumn: true },
    orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  if (!doneColumn) {
    return {
      ok: false,
      code: "NO_DONE_COLUMN",
      message: "บอร์ดนี้ยังไม่มีคอลัมน์ที่ตั้งเป็น 'เสร็จแล้ว' — ไปตั้งค่าคอลัมน์เสร็จก่อนจึงจะปัดเสร็จได้",
    };
  }

  const before = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { columnId: true },
  });
  if (!before) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  const fromColumnId = before.columnId;

  const moved = await moveCard(ctx, { cardId, toColumnId: doneColumn.id });
  if (!moved.ok) return { ok: false, code: moved.code, message: moved.message };

  const token = await prisma.kanbanUndoToken.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      userId: actorUserId,
      kind: "card.complete",
      payload: { cardId, fromColumnId } satisfies Prisma.InputJsonValue,
      expiresAt: new Date(Date.now() + UNDO_TTL_MS),
    },
    select: { id: true },
  });

  return { ok: true, fromColumnId, undoToken: token.id };
}

export type ReopenCardResult =
  | { ok: true; changed: boolean; columnId: string; columnName: string }
  | { ok: false; code: "NO_OPEN_COLUMN" | MoveCardFailCode; message: string };

/** ย้อนดูประวัติการย้ายล่าสุดกี่แถวเพื่อหาคอลัมน์ก่อนเสร็จ (เกินนี้ใช้คอลัมน์แรก) */
const REOPEN_LOOKBACK = 50;

/**
 * ยกเลิก "ทำเสร็จ" ของการ์ดที่เสร็จไปแล้วนานเท่าไรก็ได้ (K3b · คำสั่งตรงข้ามของ `completeCard` — ไม่ต้องมี undo token)
 * กลับไปคอลัมน์ล่าสุดที่ยังไม่เสร็จตามประวัติการย้าย · ไม่มีประวัติ/คอลัมน์นั้นถูกเก็บไปแล้ว → คอลัมน์แรกที่ไม่ใช่คอลัมน์เสร็จ
 * ย้ายผ่าน `moveCard` เดิม (WIP/กิจกรรม/เหตุการณ์/`completedAt` ชุดเดียวกัน) · การ์ดที่ยังไม่เสร็จ = ไม่ทำอะไร ตอบสำเร็จ
 */
export async function reopenCard(ctx: KanbanCtx, cardId: string): Promise<ReopenCardResult> {
  const { boardId } = await assertCardRole(ctx, cardId, "EDITOR");
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { status: true, completedAt: true, columnId: true, column: { select: { name: true, isDoneColumn: true } } },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  if (card.status !== "ACTIVE") return { ok: false, code: "CARD_ARCHIVED", message: "การ์ดนี้ถูกเก็บเข้าคลังไปแล้ว — กู้คืนก่อนจึงเปิดงานใหม่ได้" };
  if (!card.completedAt && !card.column.isDoneColumn) return { ok: true, changed: false, columnId: card.columnId, columnName: card.column.name };

  const [open, moves] = await Promise.all([
    prisma.kanbanColumn.findMany({
      where: { boardId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE", isDoneColumn: false },
      orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.kanbanActivity.findMany({ where: { tenantId: ctx.tenantId, cardId, type: "CARD_MOVED" }, orderBy: { createdAt: "desc" }, take: REOPEN_LOOKBACK, select: { data: true } }),
  ]);
  const openById = new Map(open.map((c) => [c.id, c]));
  const before = moves.map((m) => (m.data as { fromColumnId?: string } | null)?.fromColumnId).find((id) => id !== undefined && openById.has(id));
  const target = openById.get(before ?? "") ?? open[0];
  if (!target) return { ok: false, code: "NO_OPEN_COLUMN", message: "บอร์ดนี้ไม่มีคอลัมน์ที่ยังไม่เสร็จให้ย้ายกลับไป — เพิ่มคอลัมน์ก่อน" };

  const moved = await moveCard(ctx, { cardId, toColumnId: target.id });
  if (!moved.ok) return { ok: false, code: moved.code, message: moved.message };
  return { ok: true, changed: true, columnId: target.id, columnName: target.name };
}

export type ArchiveWithUndoResult = { ok: true; undoToken: string };

/** ปัดซ้าย = "เก็บ" — เรียก `archiveCard` เดิม (ตรวจสิทธิ์/เขียนกิจกรรมให้แล้ว) แล้วสร้าง undo token */
export async function archiveWithUndo(ctx: KanbanCtx, cardId: string): Promise<ArchiveWithUndoResult> {
  const actorUserId = ctx.actorUserId;
  if (!actorUserId) throw new KanbanForbiddenError("ต้องเข้าสู่ระบบก่อน");
  await assertCardRole(ctx, cardId, "EDITOR");
  await archiveCard(ctx, cardId);
  return { ok: true, undoToken: await issueArchiveUndoToken(ctx, actorUserId, cardId) };
}

/** ออก token เลิกทำของการเก็บการ์ดที่ **ทำสำเร็จไปแล้ว** (เว็บเรียกผ่าน `archiveWithUndo` · REST `cards.archive` เรียกตรง) */
export async function issueArchiveUndoToken(ctx: KanbanCtx, userId: string, cardId: string): Promise<string> {
  const token = await prisma.kanbanUndoToken.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      userId,
      kind: "card.archive",
      payload: { cardId } satisfies Prisma.InputJsonValue,
      expiresAt: new Date(Date.now() + UNDO_TTL_MS),
    },
    select: { id: true },
  });
  return token.id;
}

/** token ที่ย้อนด้วย `undoCardSet` (K3f) */
const SET_KINDS = ["card.move", "cards.bulk", "cards.bulkArchive"] as const;
export type CardSetKind = (typeof SET_KINDS)[number];
const isSetKind = (k: string): k is CardSetKind => (SET_KINDS as readonly string[]).includes(k);

/** ออก token เลิกทำของชุดที่ **ทำสำเร็จไปแล้ว** · ไม่มีอะไรเปลี่ยน/ไม่รู้ว่าใครทำ = null */
export async function issueCardSetUndoToken(ctx: KanbanCtx, kind: CardSetKind, undo: CardSetUndo): Promise<string | null> {
  if (!ctx.actorUserId || undo.cards.length === 0) return null;
  const token = await prisma.kanbanUndoToken.create({
    data: { tenantId: ctx.tenantId, systemId: ctx.systemId, userId: ctx.actorUserId, kind, payload: undo satisfies Prisma.InputJsonValue, expiresAt: new Date(Date.now() + UNDO_TTL_MS) },
    select: { id: true },
  });
  return token.id;
}

/** ออก token เลิกทำของการย้ายข้ามบอร์ดที่ **ทำสำเร็จไปแล้ว** (K3d) */
export async function issueMoveToBoardUndoToken(ctx: KanbanCtx, userId: string, payload: MoveToBoardUndo): Promise<string> {
  const token = await prisma.kanbanUndoToken.create({
    data: { tenantId: ctx.tenantId, systemId: ctx.systemId, userId, kind: "card.moveToBoard", payload: payload satisfies Prisma.InputJsonValue, expiresAt: new Date(Date.now() + UNDO_TTL_MS) },
    select: { id: true },
  });
  return token.id;
}

/** ออก token เลิกทำของป้ายที่ **สร้างสำเร็จไปแล้ว** (K3l) */
export async function issueLabelUndoToken(ctx: KanbanCtx, userId: string, payload: LabelCreateUndo): Promise<string> {
  const token = await prisma.kanbanUndoToken.create({
    data: { tenantId: ctx.tenantId, systemId: ctx.systemId, userId, kind: "label.create", payload: payload satisfies Prisma.InputJsonValue, expiresAt: new Date(Date.now() + UNDO_TTL_MS) },
    select: { id: true },
  });
  return token.id;
}

export type UndoResult = { ok: true } | { ok: false };

/**
 * เลิกทำ — one-shot: token ต้องยังไม่หมดอายุ ยังไม่ถูกใช้ และเป็นของ tenant+system+**user เดียวกัน**เท่านั้น
 * (คนอื่นแม้ในร้าน/ระบบเดียวกันก็เลิกทำแทนไม่ได้ — เหมือน `consumeUndoToken` ของบัญชี) · token ปลอม/ไม่พบ/
 * ใช้ไปแล้ว/หมดอายุ → `{ok:false}` เงียบ ๆ (ไม่ throw — ฝั่งจอโชว์แค่ว่าเลิกทำไม่ได้)
 */
export async function undo(ctx: KanbanCtx, token: string): Promise<UndoResult> {
  // K3g (m1): หน้าเว็บออกเองแค่สองชนิดนี้ · ชนิดอื่นมาจาก REST/แอปและมีด่านสิทธิ์ซ้ำที่ op `undo` เท่านั้น
  const row = await prisma.kanbanUndoToken.findFirst({ where: { id: token, tenantId: ctx.tenantId }, select: { kind: true } });
  if (row && row.kind !== "card.complete" && row.kind !== "card.archive") return { ok: false };
  const res = await undoDetailed(ctx, token);
  // ย้ายกลับไม่ได้ (เช่น คอลัมน์เดิมเต็ม WIP): หน้าเว็บเดิมตอบว่าสำเร็จ — คงพฤติกรรมไว้ (ผู้เรียกใหม่ใช้ `undoDetailed`)
  return res.ok || res.code === "MOVE_REJECTED" ? { ok: true } : { ok: false };
}

export type UndoDetailedResult =
  | { ok: true; kind: string; cardId: string }
  | { ok: true; kind: string; labelId: string }
  | { ok: true; kind: string; restored: number; skipped: { id: string; reason: string }[] }
  | { ok: false; code: "UNUSABLE" }
  | { ok: false; code: "MOVE_REJECTED"; message: string };

/** ตัวจริงของ `undo` แต่บอกความจริงเมื่อการ์ดย้ายกลับไม่ได้ (K2a · REST/แอป) — token ถูกใช้ไปแล้วทั้งสองกรณี */
export async function undoDetailed(ctx: KanbanCtx, token: string, beforeClaim?: (kind: string, payload: unknown) => void | Promise<void>): Promise<UndoDetailedResult> {
  const actorUserId = ctx.actorUserId;
  if (!actorUserId) return { ok: false, code: "UNUSABLE" };

  const row = await prisma.kanbanUndoToken.findFirst({ where: { id: token } });
  if (!row) return { ok: false, code: "UNUSABLE" };
  if (row.tenantId !== ctx.tenantId || row.systemId !== ctx.systemId) return { ok: false, code: "UNUSABLE" };
  if (row.userId !== actorUserId) return { ok: false, code: "UNUSABLE" };
  if (row.usedAt) return { ok: false, code: "UNUSABLE" };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, code: "UNUSABLE" };

  await beforeClaim?.(row.kind, row.payload); // K2a-fix: ด่านสิทธิ์ของคีย์ · K3l: บอร์ดในคลัง — โยนก่อน token ถูกใช้ (หน้าเว็บไม่ส่ง)

  // อะตอมมิก: claim ก่อนทำจริง กันกดเลิกทำพร้อมกัน 2 ครั้ง (เช่น 2 แท็บ) แย่งกันย้อนสภาพซ้ำ
  const claim = await prisma.kanbanUndoToken.updateMany({ where: { id: token, usedAt: null }, data: { usedAt: new Date() } });
  if (claim.count === 0) return { ok: false, code: "UNUSABLE" };

  if (isSetKind(row.kind)) {
    try {
      const res = await undoCardSet(ctx, row.payload as CardSetUndo);
      if (row.kind !== "card.move") return { ok: true, kind: row.kind, restored: res.restored.length, skipped: res.skipped };
      const no = res.skipped[0];
      return no ? { ok: false, code: "MOVE_REJECTED", message: no.reason } : { ok: true, kind: row.kind, cardId: res.restored[0]! };
    } catch (e) {
      // ทั้งชุดถูกม้วนกลับแล้ว ⇒ คืน token ให้ลองใหม่ได้ (ไม่งั้นการ์ดเป็นร้อยใบค้างในคลังเพราะเน็ตสะดุดครั้งเดียว)
      await prisma.kanbanUndoToken.updateMany({ where: { id: token }, data: { usedAt: null } }).catch(() => {});
      if (e instanceof KanbanNotFoundError || e instanceof KanbanForbiddenError) return { ok: false, code: "UNUSABLE" };
      throw e;
    }
  }

  if (row.kind === "label.create") {
    const u = row.payload as LabelCreateUndo;
    try {
      await assertBoardRole(ctx, u.boardId, "EDITOR");
      const why = await undoCreateLabel(ctx, u);
      return why ? { ok: false, code: "MOVE_REJECTED", message: why } : { ok: true, kind: row.kind, labelId: u.labelId };
    } catch (e) {
      if (e instanceof KanbanNotFoundError || e instanceof KanbanForbiddenError) return { ok: false, code: "UNUSABLE" };
      await prisma.kanbanUndoToken.updateMany({ where: { id: token }, data: { usedAt: null } }).catch(() => {}); // ม้วนกลับทั้งธุรกรรมแล้ว — ลองใหม่ได้
      throw e;
    }
  }

  const payload = row.payload as { cardId?: string; fromColumnId?: string };
  if (!payload.cardId) return { ok: false, code: "UNUSABLE" };

  try {
    if (row.kind === "card.complete" && payload.fromColumnId) {
      // ย้ายกลับคอลัมน์เดิม (ต่อท้าย) ผ่าน moveCard เดิม — ปลายทางไม่ใช่คอลัมน์เสร็จ ⇒ completedAt เป็น null ให้เอง
      const moved = await moveCard(ctx, { cardId: payload.cardId, toColumnId: payload.fromColumnId });
      if (!moved.ok) return { ok: false, code: "MOVE_REJECTED", message: moved.message };
    } else if (row.kind === "card.moveToBoard") {
      // ผู้แก้ทั้งสองบอร์ดตรวจซ้ำในตัว · ป้ายที่เคยหลุดติดกลับด้วย id เดิม จึงไม่ต้องสร้างป้าย
      const u = row.payload as MoveToBoardUndo;
      const moved = await moveCardToBoard(ctx, { cardId: u.cardId, toBoardId: u.boardId, toColumnId: u.columnId, beforeCardId: u.beforeCardId, mayCreateLabels: false, restore: u, expect: u.movedTo });
      if (!moved.ok) return { ok: false, code: "MOVE_REJECTED", message: moved.message };
    } else if (row.kind === "card.archive") {
      await restoreCard(ctx, payload.cardId);
    } else {
      return { ok: false, code: "UNUSABLE" };
    }
  } catch {
    return { ok: false, code: "UNUSABLE" };
  }
  return { ok: true, kind: row.kind, cardId: payload.cardId };
}
