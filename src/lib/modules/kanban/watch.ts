// watch.ts — "ติดตาม" การ์ด/คอลัมน์/บอร์ด (K2.11 · พิมพ์เขียว 13-kanban-v2 §7.4 · สัญญา ledger/KANBAN-RUN.md §K2.11)
//
// ติดตาม = ขอรับแจ้งเตือนของงานที่ตัวเองไม่ได้รับผิดชอบ (หัวหน้าเฝ้าคอลัมน์ "รอตรวจ" · เจ้าของร้าน
// เฝ้าบอร์ดสาขา) — เป็น **ของส่วนตัว**: ติดตามแล้วไม่มีใครเห็น ไม่เปลี่ยนสิทธิ์ ไม่เปลี่ยนสถานะงาน
//
// 🔴 สิทธิ์: ต้อง VIEWER+ ของบอร์ดที่เป้าหมายสังกัด (มองไม่เห็นบอร์ด = 404 ตาม §6.3 — ห้ามยืนยันว่ามีอยู่)
//    ⇒ ติดตามบอร์ดลับของสาขาอื่นไม่ได้ · ติดตามการ์ดในบอร์ดที่ไม่ได้ถูกเชิญไม่ได้
// 🔴 การ์ด 1 ใบมีผู้ติดตาม 3 ทาง (การ์ด/คอลัมน์ปัจจุบัน/บอร์ด) + ผู้รับผิดชอบ ⇒ `resolveWatchersForCard`
//    เป็นที่เดียวที่รวมทั้งหมด (notify.ts เรียกตัวนี้ตัวเดียว ไม่ประกอบเอง)
// 🔴 ผู้ติดตามที่ "มองบอร์ดไม่เห็นแล้ว" (ถูกถอดออกจากบอร์ด/บอร์ดเปลี่ยนเป็น PRIVATE) ถูกตัดออกตอนส่ง
//    — แถวติดตามยังอยู่ (เชิญกลับเข้ามาแล้วได้รับเหมือนเดิม) แต่ไม่ได้เนื้อหาระหว่างที่มองไม่เห็น
//    ยกเว้น **ผู้รับผิดชอบ**: คนที่ถูกมอบหมายงานได้แจ้งเตือนเสมอ (แบบเดียวกับ `notifyCardAssigned`
//    ที่แจ้งพนักงานทุกคนของร้านที่ถูกมอบหมาย ไม่ว่าจะเป็นสมาชิกบอร์ดหรือไม่ — งานของเขาคือของเขา)
//    K3k: ใบเตือนกำหนดส่ง (ใกล้ถึง/เลยกำหนด) **ไม่**ยกเว้น — ผู้รับผิดชอบที่เปิดบอร์ดไม่ได้แล้วไม่ได้ใบ (เปิดใบสะท้อนได้ = ได้ ลิงก์ไปใบสะท้อน · `dueAudience`)
//    K3k-R2 (มติเจ้าของ): ใบเตือนกำหนดส่งนับเฉพาะผู้ติดตาม **การ์ดใบนั้นโดยตรง** — ติดตามคอลัมน์/บอร์ดได้ข่าวอื่นครบ (ความเห็น/ย้าย/เก็บ) แต่ไม่ได้ใบนี้
//    K3k-R1: คนที่ถูกถอนสิทธิ์จากร้านไม่ได้อะไรเลยทุกกรณี — กรองซ้ำที่จุดส่งร่วม `notify.ts` `notifyKanbanUsers`

import type { Prisma, Role } from "@prisma/client";
import { boardRole, KanbanNotFoundError, toActor, visibleBoardsWhere } from "./access";
import { prisma } from "./db";
import { assertBoardRole, keyIssuerSeesBoard, loadActor } from "./members";
import { personName } from "./people";
import type { KanbanActor, KanbanCtx, MyWatchingCardDto } from "./types";

export type KanbanWatchTargetType = "CARD" | "COLUMN" | "BOARD";
export type WatchTarget = { targetType: KanbanWatchTargetType; targetId: string };

/** จำนวนสูงสุดของบล็อก "ที่ฉันติดตาม" ในหน้างานของฉัน — เป็นรายการเฝ้าดู ไม่ใช่รายงาน */
const MY_WATCHED_MAX = 100;

/**
 * เป้าหมาย → บอร์ดที่มันสังกัด (พร้อมด่านสิทธิ์ VIEWER+)
 * 🔴 หา boardId จากตัวเป้าหมายเองเสมอ ไม่เชื่อ boardId ที่ผู้เรียกส่งมา (แพตเทิร์นเดียวกับ `assertColumnRole`)
 */
async function requireTargetBoard(ctx: KanbanCtx, target: WatchTarget): Promise<string> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  let boardId: string | null = null;
  if (target.targetType === "CARD") {
    const card = await prisma.kanbanCard.findFirst({ where: { id: target.targetId, ...scope }, select: { boardId: true } });
    boardId = card?.boardId ?? null;
  } else if (target.targetType === "COLUMN") {
    const col = await prisma.kanbanColumn.findFirst({ where: { id: target.targetId, ...scope }, select: { boardId: true } });
    boardId = col?.boardId ?? null;
  } else {
    const board = await prisma.kanbanBoard.findFirst({ where: { id: target.targetId, ...scope }, select: { id: true } });
    boardId = board?.id ?? null;
  }
  if (!boardId) throw new KanbanNotFoundError("ไม่พบสิ่งที่จะติดตาม");
  await assertBoardRole(ctx, boardId, "VIEWER");
  return boardId;
}

/** ติดตาม (ซ้ำ = แถวเดิม ไม่ error) — VIEWER+ ของบอร์ดของเป้าหมาย */
export async function watch(ctx: KanbanCtx, actor: KanbanActor, target: WatchTarget): Promise<{ watching: true }> {
  await requireTargetBoard(ctx, target);
  await prisma.kanbanWatcher.upsert({
    where: {
      targetType_targetId_userId: { targetType: target.targetType, targetId: target.targetId, userId: actor.userId },
    },
    update: {},
    create: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      targetType: target.targetType,
      targetId: target.targetId,
      userId: actor.userId,
    },
  });
  return { watching: true };
}

/** เลิกติดตาม (ซ้ำ = เงียบ) — hard delete (§11.6: ถอนความสนใจไม่ใช่ประวัติที่ต้องเก็บ) */
export async function unwatch(ctx: KanbanCtx, actor: KanbanActor, target: WatchTarget): Promise<{ watching: false }> {
  await requireTargetBoard(ctx, target);
  await prisma.kanbanWatcher.deleteMany({
    where: { tenantId: ctx.tenantId, targetType: target.targetType, targetId: target.targetId, userId: actor.userId },
  });
  return { watching: false };
}

/** ฉันติดตามเป้าหมายนี้อยู่ไหม (ปุ่ม 👁 บนหลังการ์ด/หัวบอร์ดใช้ตัดสินคำบนปุ่ม) */
export async function isWatching(ctx: KanbanCtx, actor: KanbanActor, target: WatchTarget): Promise<boolean> {
  await requireTargetBoard(ctx, target);
  const row = await prisma.kanbanWatcher.findFirst({
    where: { tenantId: ctx.tenantId, targetType: target.targetType, targetId: target.targetId, userId: actor.userId },
    select: { id: true },
  });
  return row !== null;
}

/** ผู้ติดตาม "ตรงตัว" ของเป้าหมายเดียว (ไม่รวมทางอ้อม) — ใช้โชว์จำนวนบนปุ่ม */
export async function listWatchers(ctx: KanbanCtx, target: WatchTarget): Promise<string[]> {
  const rows = await prisma.kanbanWatcher.findMany({
    where: { tenantId: ctx.tenantId, targetType: target.targetType, targetId: target.targetId },
    orderBy: { createdAt: "asc" },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

/**
 * ผู้รับแจ้งเตือนทั้งหมดของการ์ด 1 ใบ (§7.4)
 * = ผู้ติดตามการ์ด ∪ ผู้ติดตาม **คอลัมน์ปัจจุบัน** ∪ ผู้ติดตามบอร์ด ∪ ผู้รับผิดชอบ
 *
 * ผู้ติดตามที่มองบอร์ดไม่เห็นแล้วถูกตัดออก (ดูหัวไฟล์) — ผู้รับผิดชอบไม่ถูกตัด
 * ⚠️ ไม่ตัดตัว actor ออกที่นี่ (ผู้เรียกเป็นคนตัด — บางเส้นทาง เช่น cron ไม่มี actor)
 */
export async function resolveWatchersForCard(ctx: KanbanCtx, cardId: string): Promise<Set<string>> {
  const c = await cardCandidates(ctx, cardId);
  if (!c) return new Set();
  const watchers = c.watchers.filter((u) => !c.assignees.includes(u));
  // ด่าน "ยังมองเห็นบอร์ดอยู่ไหม" — คนที่สมัครติดตามไว้แล้วถูกถอดออกจากบอร์ด ไม่ควรได้เนื้อหาต่อ
  return new Set([...c.assignees, ...(await visibleAmong(ctx.tenantId, c.board, watchers))]);
}

type BoardGate = { unitId: string | null; visibility: "PRIVATE" | "TENANT"; members: { userId: string; role: "VIEWER" | "EDITOR" | "ADMIN" }[] };
const BOARD_GATE = { unitId: true, visibility: true, members: { select: { userId: true, role: true } } } as const;

/** ผู้ติดตาม 3 ทาง + ผู้รับผิดชอบของการ์ดใบเดียว พร้อมบอร์ดที่ใช้ตัดสินว่าใครเปิดได้ (อ่านรอบเดียว · ยังไม่กรอง) */
async function cardCandidates(ctx: KanbanCtx, cardId: string): Promise<{ board: BoardGate; assignees: string[]; watchers: string[] } | null> {
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { boardId: true, columnId: true, assigneeUserId: true, assignees: { select: { userId: true } }, board: { select: BOARD_GATE } },
  });
  if (!card) return null;
  const rows = await prisma.kanbanWatcher.findMany({
    where: {
      tenantId: ctx.tenantId,
      OR: [
        { targetType: "CARD", targetId: cardId },
        { targetType: "COLUMN", targetId: card.columnId },
        { targetType: "BOARD", targetId: card.boardId },
      ],
    },
    select: { userId: true },
  });
  return {
    board: card.board,
    assignees: [...new Set([...card.assignees.map((a) => a.userId), ...(card.assigneeUserId ? [card.assigneeUserId] : [])])],
    watchers: [...new Set(rows.map((r) => r.userId))],
  };
}

/**
 * สมาชิกภาพของคนเหล่านี้ที่ยังใช้งานได้ (K3k-R1 S1) — ถอนสิทธิ์/พ้นสภาพ = `acceptedAt` เป็น null โดยแถว บทบาท และสิทธิ์เดิมยังอยู่ครบ
 * (`staff/service.ts` `revokeStaffAccess` · `hr/lifecycle.ts`) ⇒ มีแถวไม่ได้แปลว่ายังเข้าร้านได้
 */
const activeStaff = (tenantId: string, userIds: string[]) =>
  prisma.membership.findMany({
    where: { tenantId, userId: { in: userIds }, acceptedAt: { not: null } },
    select: { userId: true, role: true, unitAccess: true, permissions: true },
  });

const seesBoard = (m: { userId: string; role: Role; unitAccess: unknown; permissions: unknown }, board: BoardGate): boolean => boardRole(toActor(m.userId, m), board, board.members) !== null;

/** กรองรายชื่อให้เหลือเฉพาะพนักงานที่ยังใช้งานอยู่และ "มองเห็นบอร์ดใบนี้" ตอนนี้ (คิวรี Membership ครั้งเดียว) */
async function visibleAmong(tenantId: string, board: BoardGate, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return [];
  return (await activeStaff(tenantId, userIds)).filter((m) => seesBoard(m, board)).map((m) => m.userId);
}

/**
 * ผู้รับที่ "เปิดการ์ดใบนี้ได้จริง" ตอนนี้ — ด่านสุดท้ายก่อนส่งแจ้งเตือนของผู้ติดตาม (K2.11)
 *
 * 🔴 ทำไมต้องกรองอีกชั้นนอกเหนือจาก `resolveWatchersForCard`: ผู้รับผิดชอบถูกนับเข้ามาโดยไม่สนบทบาทบอร์ด
 *    (มอบหมายงานให้พนักงานคนไหนก็ได้ของร้าน — `setCardAssignees` ตรวจแค่ว่าเป็นพนักงานจริง) ⇒ อาจมีคนที่
 *    ถูกมอบหมายแต่ยังไม่ได้ถูกเชิญเข้าบอร์ด PRIVATE · ใบ "ได้รับมอบหมายงาน" ยังส่งถึงเขาเหมือนเดิม
 *    (มีคนเรียกเขาโดยตรง) แต่ **ข่าวคราวของบอร์ด** (ความเห็นใหม่/ย้ายคอลัมน์/เก็บเข้าคลัง) ต้องไม่หลุด —
 *    ทั้งเรื่องความเป็นส่วนตัวของบอร์ดลับ และเพราะลิงก์ในใบจะพาเขาไปหน้า 404 อยู่ดี
 */
export async function notifiableWatchersForCard(ctx: KanbanCtx, cardId: string): Promise<string[]> {
  const c = await cardCandidates(ctx, cardId);
  return c ? visibleAmong(ctx.tenantId, c.board, [...new Set([...c.assignees, ...c.watchers])]) : [];
}

// ───────────────────────── ผู้รับใบเตือนกำหนดส่ง (K3k · R1) ─────────────────────────

export type DueCard = { id: string; systemId: string; boardId: string; assigneeUserId: string | null; createdById: string | null };
/** ใบที่ผู้รับกลุ่มนี้เปิดได้: ตัวการ์ดเอง หรือใบสะท้อนของมัน — ลิงก์ในใบเตือนต้องเป็นของใบนี้เท่านั้น */
export type DueSeat = { cardId: string; boardId: string; userIds: string[] };
/**
 * `asked` = คนที่ควรได้ก่อนกรองสิทธิ์ (ว่าง = การ์ดนี้ไม่มีใครให้เตือนเลย) · `owners` = ส่วนที่ไม่ใช่ผู้ติดตาม (payload ของ event) · `seats` ว่าง = ไม่มีใครเปิดได้ตอนนี้
 * `complete` = มีผู้รับผิดชอบ และทุกคนอยู่ใน `seats` (K3l) — ผู้ติดตาม/ผู้สร้างที่ได้แทนไม่นับ: ผู้รับผิดชอบที่มาทีหลังต้องยังได้ใบของรอบนั้น
 */
export type DueAudience = { asked: string[]; owners: string[]; seats: DueSeat[]; complete: boolean };

/**
 * หลักฐาน "คนนี้ได้ใบใกล้ถึงกำหนดของรอบนี้แล้ว" (K3l R2-2) — เก็บใน `KanbanDigestSent` (ร้าน + คน + รอบ ไม่ซ้ำ) ตารางเดียวกับหลักฐานอีเมลสรุป คนละคำนำหน้า
 * ไม่มีคอลัมน์ใหม่: `KanbanCard.reminderSentAt` เหลือความหมาย "รอบนี้จบแล้ว ไม่ต้องกวาดอีก"
 */
export const soonKey = (cardId: string, dueAt?: Date): string => `soon:${cardId}:${dueAt?.toISOString() ?? ""}`;

/**
 * กำหนดส่งปัจจุบันของการ์ดนี้ถูกเตือน "ใกล้ถึงกำหนด" ไปแล้วเมื่อไร (K3s) · `null` = ยัง
 * `reminderSentAt` = รอบนี้ปิดแล้ว · ยังไม่ปิดแต่มีคนได้ใบแล้ว (การ์ดที่มีแต่ผู้สร้าง/ผู้ติดตาม) = ใบแรกของรอบ
 * 🔴 K4b R2: ใบออกเฉพาะเมื่อผู้รับเปิดบอร์ดได้ ⇒ ค่านี้บอกว่าใครเปิดบอร์ดลับได้ — คีย์ API ได้ค่าเฉพาะเมื่อคนออกคีย์เปิดทุกบอร์ดที่เกี่ยวได้
 *    ทุกทางที่บอกเวลานี้ต้องผ่านตัวนี้ ห้ามส่งคอลัมน์ `reminderSentAt` ตรง ๆ · `card` = ต้นฉบับ ไม่ใช่ใบสะท้อน
 */
export async function soonNoticeAt(ctx: KanbanCtx, card: { id: string; dueAt: Date | null; reminderSentAt: Date | null }): Promise<Date | null> {
  // ด่านก่อนเสมอ ไม่ว่าเตือนแล้วหรือยัง — ไม่งั้นเวลาตอบที่ต่างกันบอกเรื่องเดียวกันได้ (T1)
  if (ctx.actor?.apiRole && !(await keyIssuerSeesAudience(ctx, card.id))) return null;
  if (card.reminderSentAt || !card.dueAt) return card.reminderSentAt;
  const first = await prisma.kanbanDigestSent.findFirst({ where: { tenantId: ctx.tenantId, periodKey: soonKey(card.id, card.dueAt) }, orderBy: { sentAt: "asc" }, select: { sentAt: true } });
  return first?.sentAt ?? null;
}

/**
 * คนออกคีย์เปิดได้ครบไหม: บอร์ดของต้นฉบับ + บอร์ดของใบสะท้อนทุกใบ (`dueAudience` ใช้ตัดสินผู้รับทั้งคู่)
 * + บอร์ดที่การ์ดเคยอยู่ — ไม่งั้นรอให้เตือนในบอร์ดลับแล้วย้ายการ์ดออกมาอ่านได้ (หาบอร์ดเดิมไม่เจอ = ไม่ผ่าน)
 */
async function keyIssuerSeesAudience(ctx: KanbanCtx, cardId: string): Promise<boolean> {
  const cards = await prisma.kanbanCard.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, OR: [{ id: cardId }, { mirrorOfId: cardId }] }, select: { id: true, boardId: true } });
  const moves = await prisma.kanbanActivity.findMany({ where: { tenantId: ctx.tenantId, cardId: { in: cards.map((c) => c.id) }, type: "CARD_MOVED", data: { path: ["crossBoard"], equals: "in" } }, select: { data: true } });
  const from = [...new Set(moves.map((m) => String((m.data as { fromColumnId?: unknown } | null)?.fromColumnId)))];
  const columns = from.length === 0 ? [] : await prisma.kanbanColumn.findMany({ where: { id: { in: from }, tenantId: ctx.tenantId }, select: { boardId: true } });
  if (columns.length < from.length) return false;
  for (const boardId of new Set([...cards, ...columns].map((x) => x.boardId))) if (!(await keyIssuerSeesBoard(ctx, boardId))) return false;
  return true;
}

/** หลักฐาน "คนนี้ได้ใบมอบหมายของใบลูกงานซ้ำแล้ว" (K3v) — ตารางเดียวกับ `soonKey` คนละคำนำหน้า */
export const assignKey = (cardId: string): string => `assign:${cardId}`;

/** หลักฐาน "คนนี้ได้ใบของกฎที่รอเช้าแล้ว" (K3y) ต่อขั้นของการทำงานหนึ่งครั้ง — คำนำหน้าของตัวเอง ตารางเดียวกัน */
export const ruleKey = (cardId: string, runId = "", step = 0): string => `rule:${cardId}:${runId ? `${runId}:${step}` : ""}`;

/** กำหนดส่งเปลี่ยน = รอบใหม่ของทุกคน (เลื่อนออกแล้วเลื่อนกลับวันเดิมก็ต้องได้ใบอีก) */
export async function forgetSoonNotices(tx: Prisma.TransactionClient, tenantId: string, cardId: string): Promise<void> {
  await tx.kanbanDigestSent.deleteMany({ where: { tenantId, periodKey: { startsWith: soonKey(cardId) } } });
}

/** หลักฐานใช้กันซ้ำแค่ช่วงรอบกำหนดส่งยังเปิด (ออกก่อนกำหนดไม่เกิน 2 วัน และปิดเมื่อถึงกำหนด) — 90 วันจึงพ้นมานานแล้ว */
const SOON_KEEP_MS = 90 * 86_400_000;

/**
 * ล้างหลักฐานใบใกล้ถึงกำหนด/ใบมอบหมายของงานซ้ำ/ใบของกฎที่รอเช้า ที่เก่ากว่า 90 วันของทุกร้าน (K3m L7) — ไม่แตะหลักฐานอีเมลสรุป
 * K3n L-d: ทีละก้อน (`size` แถว ไม่เกิน `rounds` ก้อน) และไม่เริ่มก้อนใหม่หลัง `until` — ที่เหลือรอบวันถัดไป · `cardIds` = จำกัดเฉพาะการ์ด (ข้อสอบบนฐานร่วม)
 */
export async function purgeSoonNotices(now: Date, limit: { until: number; size: number; rounds: number }, cardIds?: string[]): Promise<void> {
  const keys = cardIds ? cardIds.flatMap((id) => [soonKey(id), assignKey(id), ruleKey(id)]) : ["soon:", "assign:", "rule:"];
  const where = { sentAt: { lt: new Date(now.getTime() - SOON_KEEP_MS) }, OR: keys.map((k) => ({ periodKey: { startsWith: k } })) };
  for (let i = 0; i < limit.rounds && Date.now() < limit.until; i++) {
    const old = await prisma.kanbanDigestSent.findMany({ where, select: { id: true }, take: limit.size });
    if (old.length > 0) await prisma.kanbanDigestSent.deleteMany({ where: { id: { in: old.map((r) => r.id) } } });
    if (old.length < limit.size) return;
  }
}

/**
 * ใครได้ใบเตือนกำหนดส่งของการ์ดเหล่านี้ (ร้านเดียวกัน) — อ่านเป็นก้อน ไม่ใช่ต่อการ์ด
 * - ผู้รับผิดชอบ + คนที่ติดตาม **การ์ดใบนี้โดยตรง** ทั้ง `overdue` และ `soon` · `soon` ที่ไม่มีผู้รับผิดชอบเลย = ผู้สร้างการ์ดแทน (เขาตั้งเตือนให้ตัวเอง)
 * - 🔴 K3k-R2 (มติเจ้าของ 26 ธ.ค.): ผู้ติดตามคอลัมน์/บอร์ด **ไม่ได้** — ไม่อย่างนั้นอีเมลท่วม · ข่าวเรื่องอื่นของเขาอยู่ที่ `cardCandidates` ห้ามรวมสองตัวนี้เข้าด้วยกัน
 * - ต้องเป็นพนักงานที่ยังใช้งาน และเปิดบอร์ดของการ์ดได้ตอนส่ง
 * - 🔴 L2 (มติผู้คุม): **ผู้รับผิดชอบ**ที่เปิดต้นฉบับไม่ได้แต่เปิดใบสะท้อนได้ = ได้ใบ โดยชี้ไปใบสะท้อน — ห้ามมีรหัส/ชื่อของบอร์ดต้นฉบับในใบ
 *   ใบสะท้อนที่เก็บหรือปิดงานไปแล้วไม่นับ (ฝั่งเขาจบแล้ว · ปิดใบสะท้อนไม่ปิดต้นฉบับ) · ผู้ติดตามต้นฉบับไม่ได้ทางนี้: เขาติดตามต้นฉบับที่ถูกปิดไปแล้ว
 * - 🔴 K3l (R2-1): คนที่กดติดตาม **ที่ใบสะท้อน** ได้ใบของใบสะท้อนใบนั้น เมื่อเปิดบอร์ดของมันได้ — ลิงก์เป็นใบที่เขากดเสมอ (แม้เปิดต้นฉบับได้ เว้นแต่ได้ทางต้นฉบับอยู่แล้ว)
 *   แถวติดตามเก็บรหัสใบที่กด ไม่ย้ายไปต้นฉบับ: ต้นฉบับอาจอยู่บอร์ดที่เขามองไม่เห็น
 */
export async function dueAudience(tenantId: string, cards: readonly DueCard[], kind: "soon" | "overdue"): Promise<Map<string, DueAudience>> {
  if (cards.length === 0) return new Map();
  const ids = cards.map((c) => c.id);
  const uniq = (v: string[]) => [...new Set(v)];
  const [assigneeRows, boards, mirrors] = await Promise.all([
    prisma.kanbanCardAssignee.findMany({ where: { tenantId, cardId: { in: ids } }, select: { cardId: true, userId: true } }),
    prisma.kanbanBoard.findMany({ where: { tenantId, id: { in: uniq(cards.map((c) => c.boardId)) } }, select: { id: true, ...BOARD_GATE } }),
    prisma.kanbanCard.findMany({
      where: { tenantId, mirrorOfId: { in: ids }, status: "ACTIVE", completedAt: null, board: { status: "ACTIVE" } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, systemId: true, boardId: true, mirrorOfId: true, board: { select: BOARD_GATE } },
    }),
  ]);
  const watchRows = await prisma.kanbanWatcher.findMany({ where: { tenantId, targetType: "CARD", targetId: { in: [...ids, ...mirrors.map((m) => m.id)] } }, orderBy: { createdAt: "asc" }, select: { targetId: true, userId: true } });
  const plan = cards.map((card) => {
    const assignees = uniq([...assigneeRows.filter((r) => r.cardId === card.id).map((r) => r.userId), ...(card.assigneeUserId ? [card.assigneeUserId] : [])]);
    const owners = kind === "soon" && assignees.length === 0 && card.createdById ? [card.createdById] : assignees;
    const viaSource = uniq([...owners, ...watchRows.filter((w) => w.targetId === card.id).map((w) => w.userId)]);
    const seatsOfCard = mirrors.filter((m) => m.mirrorOfId === card.id && m.systemId === card.systemId);
    const viaMirror = watchRows.filter((w) => seatsOfCard.some((m) => m.id === w.targetId));
    return { card, assignees, owners, viaSource, seatsOfCard, viaMirror, asked: uniq([...viaSource, ...viaMirror.map((w) => w.userId)]) };
  });
  const everyone = uniq(plan.flatMap((p) => p.asked));
  const staff = new Map((everyone.length ? await activeStaff(tenantId, everyone) : []).map((m) => [m.userId, m]));
  const boardOf = new Map(boards.map((b) => [b.id, b]));
  return new Map(plan.map(({ card, assignees, owners, viaSource, seatsOfCard, viaMirror, asked }) => {
    const seats = new Map<string, DueSeat>();
    const own = boardOf.get(card.boardId);
    for (const userId of asked) {
      const m = staff.get(userId);
      if (!m) continue;
      const watched = viaMirror.filter((w) => w.userId === userId).map((w) => w.targetId);
      const at = viaSource.includes(userId) && own && seesBoard(m, own)
        ? { id: card.id, boardId: card.boardId }
        : seatsOfCard.find((x) => watched.includes(x.id) && seesBoard(m, x.board)) ?? (assignees.includes(userId) ? seatsOfCard.find((x) => seesBoard(m, x.board)) : undefined);
      if (!at) continue;
      const seat = seats.get(at.id) ?? { cardId: at.id, boardId: at.boardId, userIds: [] };
      seat.userIds.push(userId);
      seats.set(at.id, seat);
    }
    const got = new Set([...seats.values()].flatMap((s) => s.userIds));
    return [card.id, { asked, owners, seats: [...seats.values()], complete: assignees.length > 0 && assignees.every((u) => got.has(u)) }];
  }));
}

/** ใครในรายชื่อเป็นพนักงานที่ยังใช้งานและเปิดบอร์ดนี้ได้ตอนนี้ (K3l · ใบแจ้งของกฎอัตโนมัติ) — เรียงตามเดิม */
export async function whoSeesBoard(tenantId: string, boardId: string, userIds: string[]): Promise<string[]> {
  const board = await prisma.kanbanBoard.findFirst({ where: { id: boardId, tenantId }, select: BOARD_GATE });
  const seen = new Set(board ? await visibleAmong(tenantId, board, [...new Set(userIds)]) : []);
  return [...new Set(userIds)].filter((u) => seen.has(u));
}

/** ใครในรายชื่อเปิดการ์ดใบนี้ได้ตอนนี้ (มองเห็นบอร์ดที่การ์ดอยู่) */
async function whoCanOpen(tenantId: string, cardId: string, userIds: string[]): Promise<Set<string>> {
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId },
    select: { board: { select: BOARD_GATE } },
  });
  return new Set(card ? await visibleAmong(tenantId, card.board, userIds) : []);
}

/** ผู้รับผิดชอบที่มองไม่เห็นบอร์ดของการ์ดนี้ (K3e) — บอกคนที่ย้ายการ์ด · ไม่ถอดใครออก ไม่เพิ่มใครเข้าบอร์ด */
export async function assigneesWhoCannotOpen(ctx: KanbanCtx, cardId: string): Promise<{ userId: string; name: string }[]> {
  const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { assigneeUserId: true, assignees: { select: { userId: true }, orderBy: { assignedAt: "asc" } }, checklists: { select: { items: { where: { done: false, assigneeUserId: { not: null } }, select: { assigneeUserId: true } } } } } });
  const onSteps = (card?.checklists ?? []).flatMap((c) => c.items.map((i) => i.assigneeUserId!)); // คนที่รับเฉพาะขั้นตอนที่ยังไม่ติ๊ก (K3f r3)
  const ids = [...new Set([...(card?.assigneeUserId ? [card.assigneeUserId] : []), ...(card?.assignees ?? []).map((a) => a.userId), ...onSteps])];
  if (ids.length === 0) return [];
  const open = await whoCanOpen(ctx.tenantId, cardId, ids);
  const out = ids.filter((id) => !open.has(id));
  const users = out.length ? await prisma.user.findMany({ where: { id: { in: out } }, select: { id: true, name: true } }) : [];
  return out.map((id) => ({ userId: id, name: personName(id, users.find((u) => u.id === id)?.name ?? null) }));
}

/** ใครในรายชื่อเปิดการ์ดใบนี้ได้ตอนนี้ (เรียงตามเดิม) — ใบเตือนกำหนดส่งใช้ `dueAudience` ที่รู้จักใบสะท้อนด้วย */
export async function reminderTargets(tenantId: string, cardId: string, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return userIds;
  const open = await whoCanOpen(tenantId, cardId, userIds);
  return userIds.filter((u) => open.has(u));
}

/**
 * ผู้รับใบ "ได้รับมอบหมายงาน" ของรอบใหม่ของงานประจำ (K3e/K3f · K3k ไม่เปลี่ยน — ไม่ใช่ใบเตือนกำหนดส่ง)
 * งานที่เคยย้ายข้ามบอร์ด: ตัดคนที่เปิดไม่ได้ · ไม่เคยย้าย: ทุกคน — มอบหมายในบอร์ดลับโดยตรงเป็นการเรียกเขาเอง (ดูหัวไฟล์)
 */
export async function repeatAssigneeTargets(tenantId: string, cardId: string, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return userIds;
  // ลูกที่สร้างรอบถัดไปไม่มีประวัติย้ายของตัวเอง — ดูของแม่ด้วย (K3f r1)
  const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, tenantId }, select: { recurrenceParentId: true } });
  const moved = await prisma.kanbanActivity.count({ where: { tenantId, cardId: { in: [cardId, ...(card?.recurrenceParentId ? [card.recurrenceParentId] : [])] }, type: "CARD_MOVED", data: { path: ["crossBoard"], equals: "in" } } });
  return moved === 0 ? userIds : reminderTargets(tenantId, cardId, userIds);
}

/**
 * บล็อก "ที่ฉันติดตาม (ไม่ได้รับผิดชอบ)" ในหน้างานของฉัน (ภาพ 06 ฝั่งขวาล่าง)
 * = การ์ด ACTIVE ที่ฉันติดตาม (ตรง ๆ / ผ่านคอลัมน์ / ผ่านบอร์ด) บนบอร์ดที่ฉันมองเห็น
 *   (`userId` อื่น = รายการของคนนั้น เท่าที่ `actor` มองเห็นบอร์ด · K3c)
 *   และ **ไม่ได้** เป็นผู้รับผิดชอบ (ของที่ฉันรับผิดชอบอยู่ในกลุ่มด้านบนของหน้าอยู่แล้ว — ไม่ซ้ำสองที่)
 */
export async function myWatched(ctx: KanbanCtx, actor: KanbanActor, userId = actor.userId): Promise<MyWatchingCardDto[]> {
  const rows = await prisma.kanbanWatcher.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, userId },
    select: { targetType: true, targetId: true },
  });
  if (rows.length === 0) return [];
  const cardIds = rows.filter((r) => r.targetType === "CARD").map((r) => r.targetId);
  const columnIds = rows.filter((r) => r.targetType === "COLUMN").map((r) => r.targetId);
  const boardIds = rows.filter((r) => r.targetType === "BOARD").map((r) => r.targetId);

  const assigned = await prisma.kanbanCardAssignee.findMany({
    where: { tenantId: ctx.tenantId, userId },
    select: { cardId: true },
  });
  const assignedIds = new Set(assigned.map((a) => a.cardId));

  const cards = await prisma.kanbanCard.findMany({
    where: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      status: "ACTIVE",
      OR: [
        ...(cardIds.length ? [{ id: { in: cardIds } }] : []),
        ...(columnIds.length ? [{ columnId: { in: columnIds } }] : []),
        ...(boardIds.length ? [{ boardId: { in: boardIds } }] : []),
      ],
      // บอร์ดที่มองไม่เห็นแล้ว = ไม่โผล่ (แถวติดตามยังอยู่ — ดูหัวไฟล์)
      board: { status: "ACTIVE", ...visibleBoardsWhere(actor) },
    },
    select: {
      id: true,
      cardNo: true,
      title: true,
      boardId: true,
      dueAt: true,
      assigneeUserId: true,
      board: { select: { name: true } },
      column: { select: { name: true } },
    },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: MY_WATCHED_MAX + 50,
  });

  return cards
    .filter((c) => !assignedIds.has(c.id) && c.assigneeUserId !== userId)
    .slice(0, MY_WATCHED_MAX)
    .map((c) => ({
      id: c.id,
      cardNo: c.cardNo,
      title: c.title,
      boardId: c.boardId,
      boardName: c.board.name,
      columnName: c.column.name,
      dueAt: c.dueAt ? c.dueAt.toISOString() : null,
    }));
}

/**
 * ตัวช่วยของหน้าบอร์ด: "ฉันติดตามบอร์ดใบนี้ไหม + คอลัมน์ไหนบ้าง" ในคิวรีเดียว
 * (หน้าบอร์ดโหลดครั้งเดียวแล้วส่งลง `BoardHeader`/`Column` — ไม่ยิงต่อคอลัมน์)
 */
export async function boardWatchState(
  ctx: KanbanCtx,
  boardId: string,
  columnIds: string[],
): Promise<{ board: boolean; columnIds: string[] }> {
  const userId = ctx.actorUserId;
  if (!userId) return { board: false, columnIds: [] };
  const rows = await prisma.kanbanWatcher.findMany({
    where: {
      tenantId: ctx.tenantId,
      userId,
      OR: [
        { targetType: "BOARD", targetId: boardId },
        ...(columnIds.length ? [{ targetType: "COLUMN" as const, targetId: { in: columnIds } }] : []),
      ],
    },
    select: { targetType: true, targetId: true },
  });
  return {
    board: rows.some((r) => r.targetType === "BOARD"),
    columnIds: rows.filter((r) => r.targetType === "COLUMN").map((r) => r.targetId),
  };
}

/** จำนวนผู้ติดตามการ์ด + ฉันติดตามอยู่ไหม (หลังการ์ด K1.6 โหลดพร้อมรายละเอียดที่เหลือ) */
export async function cardWatchState(ctx: KanbanCtx, cardId: string): Promise<{ watching: boolean; count: number }> {
  const rows = await prisma.kanbanWatcher.findMany({
    where: { tenantId: ctx.tenantId, targetType: "CARD", targetId: cardId },
    select: { userId: true },
  });
  return { watching: !!ctx.actorUserId && rows.some((r) => r.userId === ctx.actorUserId), count: rows.length };
}

/** actor ของคนที่ล็อกอินอยู่ (ทางลัดให้ action ที่ต้องใช้ทั้ง ctx และ actor) — ไม่มี = 404 */
export async function requireActor(ctx: KanbanCtx): Promise<KanbanActor> {
  const actor = await loadActor(ctx);
  if (!actor) throw new KanbanNotFoundError();
  return actor;
}
