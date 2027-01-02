// cards.ts — การ์ด: ส่วนที่ K1.2 รับผิดชอบ = "ผู้รับผิดชอบหลายคน"
// (createCard/updateCard/moveCard ยังอยู่ service.ts — จะทยอยย้ายมาที่นี่ตามพิมพ์เขียว §5.4 ใน WO ถัดไป)
//
// 🔴 เขียนคู่ตลอด P1 (§4.6 ข้อ 5): `KanbanCardAssignee` (หลายคน) คู่กับ `KanbanCard.assigneeUserId`
//    (= คนแรกของลิสต์ · null เมื่อไม่มีใคร) เพราะหน้าจอ/รายงาน/AI รอบ deploy ก่อนยังอ่านช่องเดิมอยู่

import type { KanbanCard, Prisma } from "@prisma/client";
import { KanbanNotFoundError } from "./access";
import { emitOutbox } from "@/lib/core/outbox";
// K3.5 — "ร้านนี้ใช้ผู้ช่วย AI ได้ไหม" (อ่าน env ล้วน ไม่แตะ DB) — ดู `ai.ts` สำหรับตัวเรียกจริง
import { resolveProvider } from "@/lib/ai/provider";
import { birthMark, logActivity } from "./activity-log";
import { listAttachments } from "./attachments";
import { getCardChecklists } from "./checklists";
import { prisma } from "./db";
import { getCardFieldValues } from "./fields";
import { replaceCardLabels } from "./labels";
import { KANBAN_LIMITS } from "./limits";
import { replaceOpenTagCi, stripTags, trimBlanksBeforeNewlines } from "@/lib/core/linear-text"; // CRM C5.5-fix5 ▸ RV-9 ◂
// K3.1 — "เชื่อมข้อมูล SHARK" ของหลังการ์ด · อ่านจาก `link-resolvers.ts` โดยตรง (ไม่ผ่าน `links.ts`
// ที่เป็นฝั่งเขียนและ import `service.ts` → `cards.ts` อยู่แล้ว = import วนกลับ)
import { listCardLinks } from "./link-resolvers";
import { assertBoardOpen, assertBoardRole, assertCardRole, loadActor, visibleCardTitles } from "./members";
import { listComments } from "./comments";
// K3.7 — ประตูเดียวของ "แก้ที่ไหนก็เห็นเหมือนกัน" (mirror.ts ไม่ import ไฟล์นี้กลับ — ไม่มี import วงกลม)
import { MIRROR_SOURCE_ARCHIVED_TH, resolveMirror } from "./mirror";
import { lockColumns, moveCard, TX_OPTS } from "./moves";
import { cardLink, notifyCardAssigned, notifyWatchers } from "./notify";
import { cardWatchState, forgetSoonNotices, soonNoticeAt } from "./watch";
import { contentVersionOf } from "./content-version";
import { keyBetween } from "./ordering";
import { describeRecurrence } from "./recurrence";
import { publishBoardSignal, boardSignal } from "./realtime";
import { descriptionForUpdate, sanitizeDescription } from "./sanitize";
import type { CardDetailDto, CardFullDetailDto, CardMirrorRefDto, KanbanCtx } from "./types";
import { personName } from "./people";
import { applyListChange, type ListChange } from "./list-change";
import type { CardTrail, RemovedSeat } from "./undo-set";

type Tx = Prisma.TransactionClient;

type CardKey = { id: string; title: string; boardId: string };

async function requireCard(ctx: KanbanCtx, cardId: string): Promise<CardKey> {
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, title: true, boardId: true },
  });
  if (!card) throw new Error("ไม่พบการ์ดนี้");
  return card;
}

/** ใครมอบหมายงานได้ = พนักงานของร้านนี้ที่รับคำเชิญแล้ว — ที่มาเดียวของด่านตรวจ (`assertMembers`) และรายชื่อให้เลือก (`listAssignable`) */
const assignableWhere = (tenantId: string) => ({ tenantId, acceptedAt: { not: null } }) satisfies Prisma.MembershipWhereInput;

/**
 * ทุก userId ต้องเป็นสมาชิก (Membership ที่ accepted) ของร้านนี้
 * ตรวจ **ทั้งชุดก่อนเขียนสักแถว** — ส่งมา 3 คนแล้วมีคนหนึ่งไม่ใช่พนักงาน = ไม่เขียนเลย ไม่ใช่เขียน 2 คนแล้วค่อยล้ม
 */
async function assertMembers(tenantId: string, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  const rows = await prisma.membership.findMany({
    where: { ...assignableWhere(tenantId), userId: { in: userIds } },
    select: { userId: true },
  });
  const ok = new Set(rows.map((r) => r.userId));
  const bad = userIds.filter((u) => !ok.has(u));
  if (bad.length > 0) {
    throw new Error(`มอบหมายได้เฉพาะพนักงานในร้านนี้ — มี ${bad.length} คนที่ไม่ใช่สมาชิกของร้าน`);
  }
}

/**
 * เขียนแถวผู้รับผิดชอบให้ตรงกับลิสต์ + ตั้ง `assigneeUserId` = คนแรก (ใช้ร่วมกับ createCard/updateCard)
 * คืน userId ของ "คนที่เพิ่งถูกเพิ่ม" เพื่อให้ผู้เรียกไปแจ้งเตือนหลัง commit (ไม่แจ้งซ้ำคนเดิม)
 */
async function writeAssignees(
  tx: Tx,
  ctx: KanbanCtx,
  cardId: string,
  before: string[],
  userIds: string[],
): Promise<{ added: string[]; removed: string[] }> {
  const had = new Set(before);
  await tx.kanbanCardAssignee.deleteMany({
    where: { cardId, userId: { notIn: userIds.length ? userIds : ["__none__"] } },
  });
  const added = userIds.filter((u) => !had.has(u));
  const removed = [...had].filter((u) => !userIds.includes(u));
  if (userIds.length > 0) {
    await tx.kanbanCardAssignee.createMany({
      data: userIds.map((userId) => ({
        cardId,
        userId,
        tenantId: ctx.tenantId,
        assignedById: ctx.actorUserId ?? null,
      })),
      skipDuplicates: true,
    });
  }
  await tx.kanbanCard.update({ where: { id: cardId }, data: { assigneeUserId: userIds[0] ?? null } });
  return { added, removed };
}

/**
 * ผู้รับผิดชอบปัจจุบัน — คนหลัก (`assigneeUserId`) มาก่อนเสมอ ที่เหลือตามเวลาที่ถูกมอบหมาย (K3b)
 * แถวเก่าที่มีแค่ช่องเดิม (ยังไม่ backfill) นับด้วย ไม่งั้นเพิ่มคนที่สองแล้วคนแรกหาย
 */
async function assigneeIdsOf(db: Tx, cardId: string, primary: string | null): Promise<string[]> {
  const rows = await db.kanbanCardAssignee.findMany({ where: { cardId }, orderBy: [{ assignedAt: "asc" }, { userId: "asc" }], select: { userId: true } });
  const ids = rows.map((r) => r.userId);
  return primary ? [primary, ...ids.filter((u) => u !== primary)] : ids;
}

/**
 * ตัวจริงของการเปลี่ยนผู้รับผิดชอบทุกแบบ (K3b): ตั้งทั้งชุด · เพิ่ม 1 คน · เอาออก 1 คน — `next` คิดชุดใหม่จาก "ชุดล่าสุดหลังได้ล็อก"
 * 🔴 ล็อกแถวการ์ดก่อนอ่าน: สองคนเพิ่มพร้อมกันต้องได้ครบทั้งสองคน ไม่ใช่คนหลังทับคนแรก
 * `next` คืนชุดเดิม (อ้างอิงเดียวกัน) = ไม่มีอะไรเปลี่ยน ⇒ ไม่เขียน/ไม่แจ้ง/ไม่มีประวัติ
 */
async function changeAssignees(
  ctx: KanbanCtx,
  cardId: string,
  mustBeStaff: string[],
  next: (current: string[]) => string[],
  opts?: { notify?: boolean },
): Promise<{ assigneeUserIds: string[]; before: string[]; added: string[]; removed: string[]; removedSeats: RemovedSeat[]; changed: boolean }> {
  const card = await requireCard(ctx, cardId);
  // K3.7 — ผู้รับผิดชอบเป็น "เนื้อหาการ์ด" (สัญญา §K3.7) → เขียนที่ต้นฉบับเสมอ ถ้า cardId ที่ส่งมาเป็นตัวสะท้อน
  const mirror = await resolveMirror(ctx, cardId);
  if (mirror.isMirror && mirror.sourceArchived) throw new Error(MIRROR_SOURCE_ARCHIVED_TH);
  const effective = { id: mirror.effectiveCardId, title: card.title, boardId: mirror.effectiveBoardId };
  await assertMembers(ctx.tenantId, mustBeStaff);

  // K1.10: กิจกรรมเขียนใน tx เดียวกับการมอบหมาย — มอบหมายสำเร็จแต่ประวัติหายเกิดไม่ได้
  const { ids, before, added, removed, removedSeats, changed } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" = ${effective.id} FOR UPDATE`;
    const row = await tx.kanbanCard.findUniqueOrThrow({ where: { id: effective.id }, select: { assigneeUserId: true } });
    const before = await assigneeIdsOf(tx, effective.id, row.assigneeUserId);
    const ids = next(before);
    if (ids === before) return { ids, before, added: [], removed: [], removedSeats: [], changed: false };
    const seats = await tx.kanbanCardAssignee.findMany({ where: { cardId: effective.id, userId: { notIn: ids } }, select: { userId: true, assignedAt: true, assignedById: true } });
    const result = await writeAssignees(tx, ctx, effective.id, before, ids);
    await logAssigneeChange(tx, ctx, effective, result);
    return { ids, before, ...result, removedSeats: seats.map((s) => ({ ...s, assignedAt: s.assignedAt.toISOString() })), changed: true };
  });
  if (!changed) return { assigneeUserIds: ids, before, added, removed, removedSeats, changed };
  // K2.9 — กฎอัตโนมัติปิดการแจ้ง "ได้รับมอบหมายงาน" ของขั้นนี้ (`notify: false`)
  // 🔴 ไม่ใช่การกลืนแจ้งเตือน แต่เพราะกฎมีการกระทำ `notify` ของตัวเองให้ผู้ตั้งกฎเลือกข้อความเอง
  //    ปล่อยให้ยิงทั้งคู่ = ผู้รับได้ 2 ใบเรื่องเดียวกันทุกครั้งที่กฎวิ่ง (เรื่องที่ผู้ใช้ปิดเองไม่ได้)
  if (opts?.notify !== false) {
    for (const userId of added) {
      await notifyCardAssigned(ctx.tenantId, ctx.systemId, effective, userId, mirror.isMirror ? { id: card.id, boardId: card.boardId } : undefined);
    }
  }
  await publishBoardSignal(ctx, effective.boardId, boardSignal({ type: "card.assignees", boardId: effective.boardId, cardId: effective.id }));
  if (mirror.isMirror) {
    await publishBoardSignal(ctx, card.boardId, boardSignal({ type: "card.assignees", boardId: card.boardId, cardId: card.id }));
  }
  return { assigneeUserIds: ids, before, added, removed, removedSeats, changed };
}

/**
 * ตั้งผู้รับผิดชอบของการ์ด (แทนที่ทั้งชุด)
 * - ลำดับในลิสต์มีความหมาย: คนแรก = ค่าที่เขียนลง `assigneeUserId` (ช่องเดิม)
 * - แจ้งเตือนเฉพาะ "คนที่เพิ่งถูกเพิ่ม" — คนเดิมที่ยังอยู่ในลิสต์ไม่โดนแจ้งซ้ำ
 */
export async function setCardAssignees(
  ctx: KanbanCtx,
  cardId: string,
  userIds: string[],
  opts?: { notify?: boolean },
): Promise<{ assigneeUserIds: string[]; before: string[]; added: string[]; removedSeats: RemovedSeat[] }> {
  const ids = [...new Set(userIds)];
  const { assigneeUserIds, before, added, removedSeats } = await changeAssignees(ctx, cardId, ids, () => ids, opts);
  return { assigneeUserIds, before, added, removedSeats };
}

/**
 * เพิ่ม/เอาออกผู้รับผิดชอบโดยไม่แตะคนอื่น (K3b) — ทั้งคำสั่งอยู่ในธุรกรรมเดียว · ผู้เรียกตรวจบทบาทบอร์ดเอง (เท่า `setCardAssignees`)
 * ตรวจเฉพาะคนที่ขอเพิ่ม: คนที่ออกจากร้านแล้วแต่ยังค้างบนการ์ดไม่ทำให้คำสั่งล้ม และเอาออกได้
 */
export function changeCardAssignees(ctx: KanbanCtx, cardId: string, change: ListChange, opts?: { notify?: boolean }) {
  return changeAssignees(ctx, cardId, [...new Set(change.add ?? [])], (now) => {
    const next = applyListChange(now, change);
    if (next.length > now.length && next.length > KANBAN_LIMITS.assigneesPerCard) throw new Error(`การ์ด 1 ใบมีผู้รับผิดชอบได้ไม่เกิน ${KANBAN_LIMITS.assigneesPerCard} คน — เอาคนอื่นออกก่อน`);
    return next;
  }, opts);
}

/** ผู้รับผิดชอบของการ์ด (เรียงตามเวลาที่ถูกมอบหมาย — คนแรก = เจ้าของช่องเดิม) */
export async function listCardAssignees(ctx: KanbanCtx, cardId: string): Promise<string[]> {
  const card = await requireCard(ctx, cardId);
  const rows = await prisma.kanbanCardAssignee.findMany({
    where: { cardId: card.id, tenantId: ctx.tenantId },
    orderBy: { assignedAt: "asc" },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

/**
 * ตัวเชื่อมช่วงเปลี่ยนผ่านสำหรับโค้ดที่ยังส่ง `assigneeUserId` เดี่ยว ๆ (createCard/updateCard/AI/actions เดิม)
 * — ทำให้ตารางผู้รับผิดชอบตรงกับช่องเดิมเสมอ โดยไม่แจ้งเตือน (ผู้เรียกแจ้งเองอยู่แล้ว)
 */
export async function syncSingleAssignee(
  ctx: KanbanCtx,
  cardId: string,
  assigneeUserId: string | null,
  /** การมอบหมายที่เป็นส่วนหนึ่งของการสร้างการ์ด — จดในประวัติ ไม่ให้นับเป็น "มีคนทำต่อ" (native B2-R5) */
  onCreate = false,
  /** ใบแจ้งรอเช้า = เวลาที่การ์ดเกิด ให้ตัวส่งตอนเช้ารู้ว่าเป็นคนที่ติดมาตั้งแต่เกิด (`reminders.ts` · K4a) */
  assignedAt?: Date,
): Promise<void> {
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, boardId: true },
  });
  if (!card) return;
  await prisma.$transaction(async (tx) => {
    const before = await tx.kanbanCardAssignee.findMany({ where: { cardId }, select: { userId: true } });
    const had = before.map((r) => r.userId);
    await tx.kanbanCardAssignee.deleteMany({
      where: { cardId, userId: { notIn: assigneeUserId ? [assigneeUserId] : ["__none__"] } },
    });
    if (assigneeUserId) {
      await tx.kanbanCardAssignee.createMany({
        data: [{ cardId, userId: assigneeUserId, tenantId: ctx.tenantId, assignedById: ctx.actorUserId ?? null, ...(assignedAt ? { assignedAt } : {}) }],
        skipDuplicates: true,
      });
    }
    // K1.10: เส้นทางเก่า (createCard/updateCard/AI) ก็ต้องมีประวัติ — เขียนใน tx เดียวกันเหมือนเส้นทางใหม่
    await logAssigneeChange(tx, ctx, card, {
      added: assigneeUserId && !had.includes(assigneeUserId) ? [assigneeUserId] : [],
      removed: had.filter((u) => u !== assigneeUserId),
    }, onCreate);
  });
}

/**
 * K1.10 — CARD_ASSIGNED/CARD_UNASSIGNED ของการเปลี่ยนผู้รับผิดชอบ 1 ครั้ง (เขียนใน tx ที่ส่งเข้ามา)
 * มอบเพิ่ม 1 คน + ปลด 1 คนในคราวเดียว = 2 แถว (คนละความหมาย ไม่ยุบรวม)
 */
async function logAssigneeChange(
  tx: Tx,
  ctx: KanbanCtx,
  card: { id: string; boardId: string },
  change: { added: string[]; removed: string[] },
  onCreate = false,
): Promise<void> {
  const base = { tenantId: ctx.tenantId, boardId: card.boardId, cardId: card.id, actorUserId: ctx.actorUserId ?? null, automation: ctx.automation };
  if (change.added.length > 0) {
    await logActivity(tx, { ...base, type: "CARD_ASSIGNED", data: { userIds: change.added, ...(onCreate ? { onCreate: true } : {}) } });
  }
  if (change.removed.length > 0) {
    await logActivity(tx, { ...base, type: "CARD_UNASSIGNED", data: { userIds: change.removed, ...birthMark(ctx) } });
  }
}

// ═══════════════════════════ K1.6: หลังการ์ด ═══════════════════════════
// แก้ฟิลด์ · ทำสำเนา · เก็บ/กู้คืน (พิมพ์เขียว §5.3 · KANBAN-RUN §K1.6)
// 🔴 ทุกตัวผ่าน `assertCardRole`/`assertBoardRole` ก่อนเสมอ (404 มองไม่เห็น · 403 ต่ำกว่า EDITOR)
// 🔴 K1.10: ทุกฟังก์ชันที่เขียนในบล็อกนี้ `logActivity` ใน **ทรานแซกชันเดียวกับงาน**
//    (UPDATED/DUE_SET/CREATED/ARCHIVED/RESTORED) — ของเดิมเป็น update เดี่ยว ๆ จึงถูกห่อ tx เพิ่มให้

/**
 * ส่วนของการ์ดที่หน้าบอร์ดไม่ดึงมา (description/startAt/reminder/สถานะคลัง) — `CardBack` เรียกตอนเปิด
 * VIEWER อ่านได้ (แค่ดู ไม่ใช่แก้)
 */
export async function getCardDetail(ctx: KanbanCtx, cardId: string): Promise<CardDetailDto> {
  // ด่านสิทธิ์อยู่ที่การ์ด **ตามที่ขอมา** เสมอ (บอร์ดปลายทางพอ ไม่ต้องมีสิทธิ์บอร์ดต้นทาง — K3.7 "ที่นั่ง")
  const { boardId } = await assertCardRole(ctx, cardId, "VIEWER");
  // K3.7 — ตัวสะท้อน: เนื้อหาทั้งหมด (description/dueAt/checklists/comments/attachments/customFields)
  // มาจากต้นฉบับเสมอ · checklists/comments/attachments/customFields เรียกด้วย `cardId` เดิม (ไม่ resolve
  // ซ้ำที่นี่) เพราะฟังก์ชันย่อยเหล่านั้น resolve เองข้างใน หลัง assertCardRole ของ id ที่ส่งเข้าไป
  const mirror = await resolveMirror(ctx, cardId);
  const card = await prisma.kanbanCard.findFirst({
    where: { id: mirror.effectiveCardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: {
      id: true,
      cardNo: true,
      boardId: true,
      title: true,
      description: true,
      dueAt: true,
      startAt: true,
      reminderMinutesBefore: true,
      reminderSentAt: true,
      archivedAt: true,
      archivedById: true,
      status: true,
      recurrenceRule: true,
      recurrenceParentId: true,
      board: { select: { name: true } },
    },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  const [mirrorRows, ownStatusRow] = await Promise.all([
    // K3.7 — ตัวสะท้อนของการ์ดนี้บนบอร์ดอื่น (เฉพาะ ACTIVE) — ว่างเสมอเมื่อการ์ดที่เปิดเป็นตัวสะท้อนอยู่แล้ว
    prisma.kanbanCard.findMany({
      where: { mirrorOfId: card.id, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
      select: { id: true, boardId: true, cardNo: true, board: { select: { name: true } } },
    }),
    // K3.7 — สถานะคลัง "ของใบที่เปิดอยู่จริง" (ที่นั่งบนบอร์ดนี้) ต้องแยกจากสถานะคลังของต้นฉบับเสมอ
    // (ตัวสะท้อนยัง ACTIVE ได้แม้ต้นฉบับถูกเก็บไปแล้ว — D22 · sourceArchived บอกอีกเรื่องแยกกัน)
    mirror.isMirror
      ? prisma.kanbanCard.findFirst({
          where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
          select: { status: true, archivedAt: true, archivedById: true },
        })
      : Promise.resolve(null),
  ]);
  const mirrors: CardMirrorRefDto[] = mirrorRows.map((m) => ({ cardId: m.id, boardId: m.boardId, boardName: m.board.name, cardNo: m.cardNo }));
  const own = ownStatusRow ?? { status: card.status, archivedAt: card.archivedAt, archivedById: card.archivedById };
  // K1.7/K1.8/K1.9/K2.6: หลังการ์ดโหลดเช็คลิสต์ + ความเห็น + ไฟล์แนบ + ค่าฟิลด์กำหนดเอง พร้อมกับส่วนที่
  // เหลือของการ์ดในเที่ยวเดียว (ทุกตัวตรวจสิทธิ์ซ้ำในตัวเอง — เปิดหลังการ์ด 1 ครั้ง = ไม่ต้องยิง action เพิ่มอีกหลายรอบ)
  // K3.1 — ผู้ดูของบล็อก "เชื่อมข้อมูล SHARK" คือคนที่กำลังเปิดการ์ดนี้ (ctx.actorUserId / คีย์ API)
  //         สิทธิ์รายชิ้นถูกคิดใหม่ทุกครั้งใน `listCardLinks` ⇒ ไม่มีการจำผลข้ามผู้ใช้
  const viewer = await loadActor(ctx);
  const [checklists, comments, attachments, customFields, parentTitles, cardButtons, watchState, links, remindedAt] = await Promise.all([
    getCardChecklists(ctx, cardId),
    listComments(ctx, cardId),
    listAttachments(ctx, cardId),
    getCardFieldValues(ctx, undefined, cardId),
    // K2.7: ลูกของงานประจำ — ดึงชื่อการ์ดแม่ให้ "เกิดจากงานประจำ: {ชื่อแม่}" เรนเดอร์ได้โดยไม่ต้องยิงซ้ำ
    card.recurrenceParentId
      ? visibleCardTitles(ctx, [card.recurrenceParentId]) // แม่ย้ายไปบอร์ดที่ผู้ดูมองไม่เห็นได้ (K3e C1)
      : Promise.resolve(null),
    // K2.9 — ปุ่มอัตโนมัติของบอร์ด (kind CARD_BUTTON) · อ่าน prisma ตรงที่นี่ ไม่ import `automation.ts`
    // (ไฟล์นั้น import `cards.ts` อยู่แล้ว — เรียกกลับจะเป็น import วงกลม)
    prisma.automationRule.findMany({
      where: { tenantId: ctx.tenantId, boardId, kind: "CARD_BUTTON", enabled: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
    // K2.11 — ฉันติดตามใบนี้ไหม + มีคนติดตามกี่คน (โหลดมาพร้อมกันในเที่ยวเดียว)
    cardWatchState(ctx, cardId),
    viewer ? listCardLinks(ctx, viewer, cardId) : Promise.resolve([]),
    soonNoticeAt(ctx, card),
  ]);
  return {
    id: card.id,
    contentVersion: cardContentVersion(card),
    // 🔴 HOTFIX 2026-10-01: ตัดซ้ำตอนอ่าน — CardBack แสดงด้วย `dangerouslySetInnerHTML` และมีทางเขียนที่ไม่ผ่านตัวตัด
    //    (REST/AI `service.createCard`, เทมเพลตการ์ด) + แถวที่ตัวตัดรุ่นเก่าปล่อย `<svg/onload=…>` ไว้ · idempotent ⇒ ของปกติไม่เปลี่ยน
    description: card.description === null ? null : sanitizeDescription(card.description),
    dueAt: card.dueAt ? card.dueAt.toISOString() : null,
    startAt: card.startAt ? card.startAt.toISOString() : null,
    reminderMinutesBefore: card.reminderMinutesBefore,
    reminderSentAt: remindedAt?.toISOString() ?? null,
    // K3.7 — สถานะคลัง/เก็บ เป็นของ "ที่นั่งที่กำลังเปิดอยู่" (own) ไม่ใช่ของต้นฉบับ (card อาจถูก resolve แล้ว)
    archivedAt: own.archivedAt ? own.archivedAt.toISOString() : null,
    archivedById: own.archivedById,
    status: own.status as CardDetailDto["status"],
    checklists,
    comments,
    attachments,
    customFields,
    recurrenceRule: card.recurrenceRule,
    recurrenceLabel: card.recurrenceRule ? describeRecurrence(card.recurrenceRule) : null,
    recurrenceParentId: card.recurrenceParentId,
    recurrenceParentTitle: (card.recurrenceParentId && parentTitles?.get(card.recurrenceParentId)) || null,
    cardButtons,
    watching: watchState.watching,
    watcherCount: watchState.count,
    links,
    // K3.5 — ไม่แตะ DB (อ่านจาก env ของแพลตฟอร์ม) ⇒ พ่วงมากับหลังการ์ดได้ฟรี ไม่ต้องยิง action เพิ่ม
    aiAvailable: resolveProvider("smart") !== null,
    // K3.7 — การ์ดสะท้อน: `card` ข้างบน (ถ้า isMirror) คือแถวของ**ต้นฉบับ**อยู่แล้ว (resolveMirror แปลงให้)
    mirror: {
      isMirror: mirror.isMirror,
      sourceCardId: mirror.isMirror ? card.id : null,
      sourceBoardId: mirror.isMirror ? card.boardId : null,
      sourceBoardName: mirror.isMirror ? card.board.name : null,
      sourceCardNo: mirror.isMirror ? card.cardNo : null,
      sourceArchived: mirror.sourceArchived,
    },
    mirrors,
  };
}

// ═══════════════════════ K3.5: การ์ดฉบับเต็ม (REST `cards.detail` + ผู้ช่วย AI) ═══════════════════════

/**
 * HTML ของรายละเอียดการ์ด → **ข้อความล้วน**
 * ปลายทางคือโมเดลภาษา/ผู้เชื่อมต่อภายนอก ⇒ ส่ง markup ไปมีแต่โทษ (กิน token · โมเดลลอกแท็กออกมาในคำตอบ)
 * 🔴 แปลงบล็อก (`</p>`, `<br>`, `</li>`) เป็นขึ้นบรรทัดก่อนค่อยลบแท็ก ไม่งั้นทุกย่อหน้าจะติดกันเป็นก้อนเดียว
 */
export function descriptionToText(html: string | null | undefined): string {
  if (!html) return "";
  // CRM C5.5-fix5 ▸ รีวิว RV-9: สามขั้นที่เคยเป็น regex n² (`<li[^>]*>` · `<[^>]+>` · `[ \t]+\n` — รายละเอียดที่ REST/AI/แม่แบบเขียน
  //   เก็บแบบดิบ ⇒ `<` ล้วนยาว ๆ แช่เครื่องตอนอ่าน `cards.detail`) ใช้ตัวเชิงเส้นของ core ที่ให้ผลตรงทุกไบต์ ·
  //   ขั้นอื่นเป็นรูปตายตัว (ไม่มีการย้อน) คงเดิม · ลำดับขั้นเหมือนเดิมทุกขั้น ◂
  const tags = stripTags(
    replaceOpenTagCi(html.replace(/<br\s*\/?>/gi, "\n"), "li", "- ").replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n"),
    "",
    { nonEmpty: true },
  );
  const text = tags
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  return trimBlanksBeforeNewlines(text)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** ความเห็นล่าสุดที่ส่งต่อให้ผู้ช่วย/ผู้เชื่อมต่อ (เก่ากว่านี้ไม่ช่วยให้เข้าใจงานเพิ่ม แต่กิน token) */
const FULL_DETAIL_COMMENTS = 20;

/**
 * การ์ด 1 ใบแบบ "อ่านครบในเที่ยวเดียว" — ชื่อ/รายละเอียดข้อความล้วน/บอร์ด/คอลัมน์/ผู้รับผิดชอบ/
 * ป้าย/เช็คลิสต์/ความเห็น/การเชื่อมข้อมูล SHARK · VIEWER อ่านได้ (สิทธิ์ตรวจใน `getCardDetail`)
 * ⚠️ ใช้ทั้ง REST op `cards.detail` (tool `kanban_card_detail`) และปุ่มผู้ช่วย AI ใน `ai.ts`
 *    ⇒ แหล่งความจริงเดียว: แก้รูปร่างที่นี่ที่เดียว ทั้งสองทางออกได้เหมือนกันเสมอ
 */
export async function getCardFullDetail(ctx: KanbanCtx, cardId: string): Promise<CardFullDetailDto> {
  const detail = await getCardDetail(ctx, cardId);
  // K3b — การ์ดสะท้อนไม่มีคน/ป้ายของตัวเอง: อ่านจากต้นฉบับ (`detail.id`) · ชื่อบอร์ด/คอลัมน์/เวลาเสร็จ = ใบที่เปิด (ที่นั่งนี้)
  //   🔴 คืนเฉพาะคน/ป้ายที่ติดอยู่บนการ์ดใบนี้ ไม่คืนชื่อหรือ id ของบอร์ดต้นฉบับ (ผู้เรียกอาจมองไม่เห็นบอร์ดนั้น)
  const contentId = detail.id;
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: {
      id: true,
      cardNo: true,
      title: true,
      completedAt: true,
      board: { select: { id: true, name: true } },
      column: { select: { id: true, name: true } },
    },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  const [source, labels, columns] = await Promise.all([
    prisma.kanbanCard.findFirst({ where: { id: contentId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { assigneeUserId: true } }),
    prisma.kanbanLabel.findMany({ where: { tenantId: ctx.tenantId, cards: { some: { cardId: contentId } } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, color: true } }),
    prisma.kanbanColumn.findMany({
      where: { boardId: card.board.id, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
      orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, isDoneColumn: true },
    }),
  ]);
  const userIds = await assigneeIdsOf(prisma, contentId, source?.assigneeUserId ?? null);
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const nameOf = new Map(users.map((u) => [u.id, personName(u.id, u.name)]));
  return {
    cardId: card.id,
    contentVersion: detail.contentVersion,
    cardNo: card.cardNo,
    title: card.title,
    description: descriptionToText(detail.description),
    board: { id: card.board.id, name: card.board.name },
    column: { id: card.column.id, name: card.column.name },
    status: detail.status,
    assignees: userIds.map((id) => ({ userId: id, name: nameOf.get(id) ?? id })),
    dueAt: detail.dueAt,
    startAt: detail.startAt,
    reminderMinutesBefore: detail.reminderMinutesBefore,
    reminderSentAt: detail.reminderSentAt,
    completedAt: card.completedAt ? card.completedAt.toISOString() : null,
    labels,
    columns,
    isMirror: detail.mirror.isMirror,
    sourceArchived: detail.mirror.sourceArchived,
    checklists: detail.checklists.map((c) => ({
      id: c.id,
      title: c.title,
      items: c.items.map((i) => ({ id: i.id, text: i.text, done: i.done })),
    })),
    attachments: detail.attachments,
    commentCount: detail.comments.length,
    comments: detail.comments.slice(-FULL_DETAIL_COMMENTS).map((c) => ({
      id: c.id,
      authorUserId: c.author.userId,
      editedAt: c.editedAt,
      byRule: c.automationRuleId !== null,
      author: c.author.name,
      body: c.body,
      at: c.createdAt,
      byAi: c.aiGenerated,
    })),
    links: detail.links
      .filter((l) => l.canView)
      .map((l) => ({ linkType: l.linkType, title: l.title, subtitle: l.subtitle })),
  };
}

type CardContent = Pick<KanbanCard, "id" | "title" | "description" | "dueAt" | "startAt" | "reminderMinutesBefore">;

/**
 * ตัวบอกรุ่นของเนื้อหาที่ `cards.update` แก้ได้ (K3b) — ผู้เรียกส่งกลับมาเพื่อไม่ทับของที่คนอื่นเพิ่งแก้
 * 🔴 ไม่ใช้ `updatedAt`: ย้ายการ์ด/เปลี่ยนคน/ติดป้ายก็ขยับ ⇒ แค่เปลี่ยนคนแล้วบันทึกรายละเอียดจะถูกปฏิเสธทั้งที่ไม่มีใครแก้รายละเอียด
 */
export function cardContentVersion(c: CardContent): string {
  return contentVersionOf([c.id, c.title, c.description ?? "", c.dueAt?.getTime() ?? null, c.startAt?.getTime() ?? null, c.reminderMinutesBefore]);
}

/** เนื้อหาถูกแก้ไปแล้วหลังจากที่ผู้เรียกอ่าน — พกค่าล่าสุดไปให้ผู้เรียกตัดสินใจ */
export class CardContentChangedError extends Error {
  readonly status = 409;
  constructor(readonly latest: CardContent) {
    super("มีคนแก้การ์ดนี้ไปก่อนแล้ว — ยังไม่ได้บันทึก");
    this.name = "CardContentChangedError";
  }
}

export type UpdateCardFieldsInput = {
  title?: string;
  description?: string | null;
  dueAt?: Date | null;
  startAt?: Date | null;
  reminderMinutesBefore?: number | null;
};

/**
 * แก้ฟิลด์หลักของการ์ด (ชื่อ/รายละเอียด/กำหนดส่ง/วันเริ่ม/เตือนล่วงหน้า) — ทุกฟิลด์ optional เขียนเฉพาะที่ส่งมา
 * - ชื่อ trim ว่าง → error ไทย (ไม่เขียนอะไรเลย)
 * - รายละเอียดผ่าน `sanitizeDescription` เสมอ (กันสคริปต์หลุดมาจาก textarea)
 * - วันเริ่มหลังกำหนดส่ง → error ไทย
 * - ล้างกำหนดส่ง (`dueAt: null`) → ล้างเตือนล่วงหน้า + `reminderSentAt` ด้วยเสมอ (แจ้งเตือนที่ตั้งไว้ไม่มีความหมายแล้ว)
 */
export async function updateCardFields(
  ctx: KanbanCtx,
  cardId: string,
  input: UpdateCardFieldsInput,
  opts: { ifContentVersion?: string } = {},
): Promise<KanbanCard> {
  // ด่านสิทธิ์อยู่ที่การ์ด **ตามที่ขอมา** (K3.7 — แก้ผ่านตัวสะท้อนใช้สิทธิ์บอร์ดปลายทาง ไม่ใช่บอร์ดต้นทาง)
  await assertCardRole(ctx, cardId, "EDITOR");
  const mirror = await resolveMirror(ctx, cardId);
  if (mirror.isMirror && mirror.sourceArchived) throw new Error(MIRROR_SOURCE_ARCHIVED_TH);
  const boardId = mirror.effectiveBoardId;
  const before = await prisma.kanbanCard.findFirst({
    where: { id: mirror.effectiveCardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, dueAt: true, startAt: true },
  });
  if (!before) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");

  const data: Prisma.KanbanCardUpdateInput = {};

  if (input.title !== undefined) {
    const title = input.title.trim();
    if (!title) throw new Error("ต้องตั้งชื่อการ์ดก่อนจึงบันทึกได้");
    data.title = title;
  }
  if (input.description !== undefined) {
    data.description = input.description === null ? null : sanitizeDescription(input.description);
  }

  const nextStartAt = input.startAt !== undefined ? input.startAt : before.startAt;
  const nextDueAt = input.dueAt !== undefined ? input.dueAt : before.dueAt;
  if (nextStartAt && nextDueAt && nextStartAt.getTime() > nextDueAt.getTime()) {
    throw new Error("วันเริ่มต้องไม่หลังกำหนดส่ง");
  }

  if (input.reminderMinutesBefore !== undefined) data.reminderMinutesBefore = input.reminderMinutesBefore;
  if (input.startAt !== undefined) data.startAt = input.startAt;
  if (input.dueAt !== undefined) {
    data.dueAt = input.dueAt;
    // ล้างกำหนดส่ง = ล้างเตือนล่วงหน้าเสมอ ไม่ว่าผู้เรียกจะส่ง reminderMinutesBefore มาด้วยหรือไม่
    if (input.dueAt === null) {
      data.reminderMinutesBefore = null;
      data.reminderSentAt = null;
    } else if ((before.dueAt?.getTime() ?? null) !== input.dueAt.getTime()) {
      // K2.11: **เลื่อนวัน = เริ่มนับใหม่** — `reminderSentAt` คือ "เตือนของรอบเดิมไปแล้ว"
      // ถ้าไม่ล้าง งานที่เลื่อนไปสัปดาห์หน้าจะไม่มีใครเตือนอีกเลย (เงียบหายทั้งใบ)
      data.reminderSentAt = null;
    }
  }

  // K1.10 — 2 แถวจากการกดบันทึกครั้งเดียวได้ (เช่นแก้ชื่อ + ตั้งกำหนดส่ง): CARD_UPDATED บอกว่า
  // "แตะฟิลด์ไหนบ้าง" ส่วน CARD_DUE_SET เป็นชนิดของตัวเองเพราะกำหนดส่งคือสิ่งที่ทีมตามหาในประวัติบ่อยที่สุด
  const fields = Object.keys(input).filter((k) => input[k as keyof UpdateCardFieldsInput] !== undefined);
  const updated = await prisma.$transaction(async (tx) => {
    if (data.reminderSentAt === null) await forgetSoonNotices(tx, ctx.tenantId, before.id); // K3l: เลื่อนวันแล้วเลื่อนกลับ = รอบใหม่ของทุกคน
    if (opts.ifContentVersion !== undefined) {
      // K3b: เทียบหลังได้ล็อก — สองคนบันทึกพร้อมกันต้องมีคนเดียวที่ผ่าน
      await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" = ${before.id} FOR UPDATE`;
      const latest = await tx.kanbanCard.findUniqueOrThrow({ where: { id: before.id } });
      if (cardContentVersion(latest) !== opts.ifContentVersion) throw new CardContentChangedError(latest);
    }
    const row = await tx.kanbanCard.update({ where: { id: before.id }, data });
    // K3.7 — แก้ชื่อที่ต้นฉบับ (ไม่ว่าจะแก้ตรง ๆ หรือแก้ผ่านตัวสะท้อนก็ตกมาที่นี่เพราะ `before.id` = ต้นฉบับ
    // เสมอ) → ก๊อปชื่อลงตัวสะท้อนทุกใบให้ค้นหา/ตารางของบอร์ดปลายทางเห็นชื่อล่าสุด
    if (data.title !== undefined) {
      await tx.kanbanCard.updateMany({ where: { mirrorOfId: before.id }, data: { title: data.title as string } });
    }
    const base = { tenantId: ctx.tenantId, boardId, cardId: before.id, actorUserId: ctx.actorUserId ?? null };
    if (fields.length > 0) {
      await logActivity(tx, { ...base, type: "CARD_UPDATED", data: { fields, ...(mirror.isMirror ? { viaMirror: true } : {}) } });
    }
    if (input.dueAt !== undefined) {
      await logActivity(tx, {
        ...base,
        type: "CARD_DUE_SET",
        data: { dueAt: input.dueAt ? input.dueAt.toISOString() : null, ...(mirror.isMirror ? { viaMirror: true } : {}), ...birthMark(ctx) },
      });
    }
    return row;
  });

  // หลัง commit (ดูหัวไฟล์ realtime.ts) — จอของทั้งบอร์ดต้นฉบับและบอร์ดที่กำลังแก้อยู่ต้อง refresh
  await publishBoardSignal(ctx, boardId, boardSignal({ type: "card.updated", boardId, cardId: before.id }));
  if (mirror.isMirror) {
    const { boardId: viewedBoardId } = await assertCardRole(ctx, cardId, "VIEWER").catch(() => ({ boardId: null }));
    if (viewedBoardId) await publishBoardSignal(ctx, viewedBoardId, boardSignal({ type: "card.updated", boardId: viewedBoardId, cardId }));
  }
  return updated;
}

/**
 * รายละเอียดที่ผู้เรียก op ส่งมาแก้ → ค่าที่ส่งให้ `updateCardFields` (`undefined` = เท่าที่อ่านไป ไม่ต้องเขียน) · เทียบกับต้นฉบับเมื่อเป็นการ์ดสะท้อน
 * `plain` (K3b) = ผู้เรียกบอกว่าเป็นข้อความที่คนพิมพ์ ⇒ `<b>` เป็นตัวอักษร ไม่เดาว่าเป็น HTML
 */
export async function descriptionPatchOf(ctx: KanbanCtx, cardId: string, text: string | null, plain = false): Promise<string | null | undefined> {
  await assertCardRole(ctx, cardId, "EDITOR");
  const { effectiveCardId } = await resolveMirror(ctx, cardId);
  const row = await prisma.kanbanCard.findFirst({ where: { id: effectiveCardId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { description: true } });
  const stored = row?.description ?? null;
  return descriptionForUpdate(text, stored, descriptionToText(sanitizeDescription(stored)), plain); // `cards.detail` ล้างก่อนแปลงเป็นข้อความ
}

/**
 * ทำสำเนาการ์ด — คอลัมน์เดียวกัน ต่อจากต้นฉบับทันที · cardNo ใหม่ (D14) · ชื่อ + " (สำเนา)"
 * คัดลอก: description/dueAt/startAt/reminderMinutesBefore/ป้าย/ผู้รับผิดชอบ
 * ไม่คัดลอก: completedAt/reminderSentAt (สำเนาคืองานใหม่ ยังไม่เคยเสร็จ/ยังไม่เคยเตือน)
 */
export async function duplicateCard(ctx: KanbanCtx, cardId: string): Promise<KanbanCard> {
  await assertCardRole(ctx, cardId, "EDITOR");
  const original = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
  });
  if (!original) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  await assertBoardOpen(ctx, original.boardId);

  const [labelIds, assigneeIds, siblings, checklists] = await Promise.all([
    prisma.kanbanCardLabel.findMany({ where: { cardId: original.id }, select: { labelId: true } }).then((r) => r.map((x) => x.labelId)),
    prisma.kanbanCardAssignee.findMany({ where: { cardId: original.id }, select: { userId: true } }).then((r) => r.map((x) => x.userId)),
    prisma.kanbanCard.findMany({
      where: { columnId: original.columnId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
      orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, position: true },
    }),
    // K1.7: เช็คลิสต์ก็อปไปด้วย — รายการเป็น "ยังไม่ทำ" ทั้งหมด ไม่มีผู้รับมอบหมาย (งานใหม่ ยังไม่เคยมอบใคร)
    prisma.kanbanChecklist.findMany({
      where: { cardId: original.id },
      orderBy: { position: "asc" },
      include: { items: { orderBy: { position: "asc" } } },
    }),
  ]);
  const idx = siblings.findIndex((s) => s.id === original.id);
  const nextPos = idx >= 0 ? (siblings[idx + 1]?.position ?? null) : null;
  const position = keyBetween(original.position, nextPos);

  const created = await prisma.$transaction(async (tx) => {
    const seq = await tx.$queryRaw<{ cardNoSeq: number }[]>`
      UPDATE "KanbanBoard" SET "cardNoSeq" = "cardNoSeq" + 1 WHERE id = ${original.boardId} RETURNING "cardNoSeq"
    `;
    const row = await tx.kanbanCard.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        boardId: original.boardId,
        columnId: original.columnId,
        title: `${original.title} (สำเนา)`,
        description: original.description,
        dueAt: original.dueAt,
        startAt: original.startAt,
        reminderMinutesBefore: original.reminderMinutesBefore,
        labels: (original.labels ?? []) as Prisma.InputJsonValue,
        sortOrder: 0,
        position,
        cardNo: seq[0]?.cardNoSeq ?? null,
        sourceType: original.sourceType,
        createdById: ctx.actorUserId ?? null,
      },
    });
    if (labelIds.length > 0) {
      await tx.kanbanCardLabel.createMany({
        data: labelIds.map((labelId) => ({ cardId: row.id, labelId, tenantId: ctx.tenantId })),
        skipDuplicates: true,
      });
    }
    if (assigneeIds.length > 0) {
      await tx.kanbanCardAssignee.createMany({
        data: assigneeIds.map((userId) => ({ cardId: row.id, userId, tenantId: ctx.tenantId, assignedById: ctx.actorUserId ?? null })),
        skipDuplicates: true,
      });
    }
    // K1.7: คัดลอกเช็คลิสต์ — ตำแหน่งเดิมใช้ซ้ำได้ตรง ๆ (position เทียบกันเฉพาะภายในชุด/การ์ดเดียวกัน
    // ไม่ใช่ค่าที่ต้อง unique ข้ามทั้งตาราง) · เก็บกำหนดวันไว้ แต่ล้างสถานะเสร็จ/ผู้รับมอบหมาย
    for (const checklist of checklists) {
      const newChecklist = await tx.kanbanChecklist.create({
        data: { tenantId: ctx.tenantId, cardId: row.id, title: checklist.title, position: checklist.position },
      });
      if (checklist.items.length > 0) {
        await tx.kanbanChecklistItem.createMany({
          data: checklist.items.map((item) => ({
            tenantId: ctx.tenantId,
            checklistId: newChecklist.id,
            text: item.text,
            position: item.position,
            done: false,
            assigneeUserId: null,
            dueAt: item.dueAt,
            doneAt: null,
            doneById: null,
          })),
        });
      }
    }
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId: original.boardId,
      cardId: row.id,
      actorUserId: ctx.actorUserId ?? null,
      type: "CARD_CREATED",
      data: { title: row.title, columnId: row.columnId, duplicatedFromCardId: original.id },
    });
    return row;
  });

  return created;
}

/** เก็บการ์ดเข้าคลัง (ห้ามใช้คำว่า "ลบ" — §12.3) */
export async function archiveCard(ctx: KanbanCtx, cardId: string, opts: { /** native B2-R4 ▸ AI ย้อนการสร้าง: ตรวจซ้ำหลังล็อกแถวการ์ด (โยน = ไม่เก็บ) ◂ */ guardInTx?: (tx: Prisma.TransactionClient) => Promise<void> } = {}): Promise<KanbanCard> {
  const { boardId } = await assertCardRole(ctx, cardId, "EDITOR");
  const archived = await prisma.$transaction(async (tx) => {
    if (opts.guardInTx) {
      // ความเห็น/ลิงก์/ประวัติมี FK มาที่แถวนี้ ⇒ แทรกเข้ามาระหว่างตรวจกับเก็บไม่ได้
      await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" = ${cardId} FOR UPDATE`;
      await opts.guardInTx(tx);
    }
    await tx.kanbanCard.updateMany({
      where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
      data: { status: "ARCHIVED", archivedAt: new Date(), archivedById: ctx.actorUserId ?? null },
    });
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId,
      cardId,
      actorUserId: ctx.actorUserId ?? null,
      type: "CARD_ARCHIVED",
      data: birthMark(ctx),
    });
    const row = await tx.kanbanCard.findFirstOrThrow({ where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId } });
    // K1.15 — เหตุการณ์ `kanban.card.archived` ใน tx เดียวกับการเก็บ · คีย์กันซ้ำผูกเวลาที่เก็บ
    // (เก็บ→กู้คืน→เก็บอีก = คนละใบ ตามความจริง)
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      type: "kanban.card.archived",
      idempotencyKey: `kanban.card.archived#${cardId}#${(row.archivedAt ?? row.updatedAt).getTime()}`,
      payload: { cardId, boardId, cardNo: row.cardNo, title: row.title },
    });
    return row;
  });
  await publishBoardSignal(ctx, boardId, boardSignal({ type: "card.archived", boardId, cardId }));
  // K2.11 — ผู้ติดตามได้ใบ "ถูกเก็บเข้าคลัง" (นอก tx · best-effort · ไม่ push ตาม §7.4)
  await notifyWatchers(ctx, {
    cardId,
    kind: "ARCHIVED",
    actorUserId: ctx.actorUserId ?? null,
    title: "การ์ดที่คุณติดตามถูกเก็บเข้าคลัง",
    cardTitle: archived.title,
    body: (name) => `${name} ถูกเก็บเข้าคลังแล้ว · ${cardLink(ctx.systemId, boardId, cardId)}`,
  });
  return archived;
}

/**
 * กู้คืนการ์ดจากคลัง — คอลัมน์เดิมยังใช้งานได้ → กลับไปคอลัมน์เดิม (ท้ายคอลัมน์)
 * คอลัมน์เดิมถูกเก็บไปแล้ว → ไปคอลัมน์แรกของบอร์ด (เรียงเหมือน `getBoard`)
 * ไม่ได้อยู่ในคลัง (กู้ซ้ำ) = คืนการ์ดตามที่เป็นอยู่ ไม่ขยับ ไม่มีประวัติ/สัญญาณ (K3d · เท่า `archive.restoreColumn`)
 */
export async function restoreCard(ctx: KanbanCtx, cardId: string): Promise<KanbanCard> {
  await assertCardRole(ctx, cardId, "EDITOR");
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  if (card.status !== "ARCHIVED") return card;

  const originalColumn = await prisma.kanbanColumn.findFirst({
    where: { id: card.columnId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
    select: { id: true },
  });
  let targetColumnId = originalColumn?.id ?? null;
  if (!targetColumnId) {
    const firstColumn = await prisma.kanbanColumn.findFirst({
      where: { boardId: card.boardId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
      orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    if (!firstColumn) throw new Error("บอร์ดนี้ไม่มีคอลัมน์ที่ใช้งานได้แล้ว — สร้างคอลัมน์ก่อนจึงกู้คืนการ์ดได้");
    targetColumnId = firstColumn.id;
  }

  const restored = await prisma.$transaction(async (tx) => {
    // K3d: คิดตำแหน่งหลังได้ล็อกคอลัมน์ (จุดเดียวกับ `moveCard`) — เดิมอ่านนอกธุรกรรม กู้หลายใบพร้อมกันได้คีย์ซ้ำ แล้วลากแทรก/ทำสำเนาตรงคู่นั้นพัง
    await lockColumns(tx, ctx, [targetColumnId]);
    await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" = ${card.id} FOR UPDATE`;
    const now = await tx.kanbanCard.findUniqueOrThrow({ where: { id: card.id } });
    if (now.status !== "ARCHIVED") return { row: now, changed: false }; // อีกคำขอกู้ไปแล้วระหว่างรอล็อก
    const last = await tx.kanbanCard.findFirst({
      where: { columnId: targetColumnId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE", position: { not: null }, id: { not: card.id } },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const position = keyBetween(last?.position ?? null, null);
    await tx.kanbanCard.updateMany({
      where: { id: card.id, tenantId: ctx.tenantId, systemId: ctx.systemId },
      data: { status: "ACTIVE", archivedAt: null, archivedById: null, columnId: targetColumnId, position },
    });
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId: card.boardId,
      cardId: card.id,
      actorUserId: ctx.actorUserId ?? null,
      type: "CARD_RESTORED",
      data: { columnId: targetColumnId },
    });
    return { row: await tx.kanbanCard.findUniqueOrThrow({ where: { id: card.id } }), changed: true };
  }, TX_OPTS);
  if (!restored.changed) return restored.row;
  await publishBoardSignal(ctx, card.boardId, boardSignal({ type: "card.restored", boardId: card.boardId, cardId: card.id, columnId: targetColumnId }));
  return restored.row;
}

export type ArchivedCardRow = {
  id: string;
  cardNo: number | null;
  title: string;
  archivedAt: Date | null;
  archivedById: string | null;
  columnName: string | null;
};

/** รายการการ์ดในคลังของบอร์ด (VIEWER ดูได้ — เป็นแค่การอ่าน) */
export async function listArchivedCards(
  ctx: KanbanCtx,
  boardId: string,
  opts?: { q?: string },
): Promise<ArchivedCardRow[]> {
  await assertBoardRole(ctx, boardId, "VIEWER");
  const q = opts?.q?.trim();
  const rows = await prisma.kanbanCard.findMany({
    where: {
      boardId,
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      status: "ARCHIVED",
      ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
    },
    orderBy: { archivedAt: "desc" },
    include: { column: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    cardNo: r.cardNo,
    title: r.title,
    archivedAt: r.archivedAt,
    archivedById: r.archivedById,
    columnName: r.column?.name ?? null,
  }));
}

// ═══════════════════════════ K2.1: bulkUpdate — แถบ "เลือกหลายรายการ" ของมุมมองตาราง ═══════════════════════════
// สัญญา ledger/KANBAN-RUN.md §K2.1: ต่อใบในทรานแซกชันของตัวเอง (ใบหนึ่งพังไม่ล้มทั้งชุด) · id ต่างบอร์ด/
// ไม่มี → skipped ไม่ throw · EDITOR+ ของบอร์ด (ไม่งั้น throw) · เกิน `KANBAN_LIMITS.bulkMax` → throw ไทย ·
// ย้ายผ่าน `moveCard` (ต่อท้ายคอลัมน์) · กิจกรรมรายใบ (เกิดเองจากฟังก์ชันย่อยที่เรียก) · `publishBoardSignal`
// ครั้งเดียวท้ายชุด
//
// 🔴 "บอร์ดของชุดนี้" คำนวณจาก **การ์ดใบแรกที่มีอยู่จริง** ใน `cardIds` (ฟังก์ชันนี้ไม่รับ `boardId` แยก) —
//    ใบไหนอยู่บอร์ดอื่นถือว่า "ไม่ใช่ชุดนี้" แล้ว skip แม้ actor จะมีสิทธิ์เห็นบอร์ดนั้นด้วยก็ตาม (เช่น OWNER
//    เป็น ADMIN ทุกบอร์ด) — ผู้ใช้เลือกแถวจากตารางของบอร์ดเดียวเสมอ ข้าม id ก็ไม่ควรเผลอไปแตะบอร์ดอื่น

export type BulkUpdatePatch = {
  toColumnId?: string;
  addAssigneeUserIds?: string[];
  removeAssigneeUserIds?: string[];
  addLabelIds?: string[];
  removeLabelIds?: string[];
  /** ไม่ส่งคีย์นี้เลย = ไม่แตะกำหนดส่ง · ส่ง `null` = ล้างกำหนดส่ง */
  dueAt?: Date | null;
  archive?: true;
};

export type BulkUpdateResult = {
  updated: number;
  /** `partial` = ล้มกลางใบ บางอย่างถูกเปลี่ยนไปแล้ว (K3g m6) */
  skipped: { id: string; reason: string; partial?: true }[];
  /** หมดงบเวลาก่อนถึงใบเหล่านี้ — ยังไม่ได้แตะ (K3g · มีเฉพาะเมื่อส่ง `deadline`) */
  remaining: string[];
};

/**
 * งบเวลาของชุดหนึ่งทาง REST/แอป (K3g C2) — ครบแล้วหยุดระหว่างใบ คืนที่เหลือใน `remaining` พร้อม token ของที่ทำแล้ว
 * 45 วิ = ต่ำกว่าเพดานฟังก์ชันที่ต่ำที่สุดที่เส้นทางใน repo ตั้งไว้ (60) และเวลารอคำตอบปริยายของ iOS (60) · ปริยายของแพลตฟอร์ม = 300
 * เป็น object เพื่อให้ข้อสอบย่อเวลาได้
 */
export const BULK_BUDGET = { ms: 45_000 };

/** ทุกคนต้องเป็นพนักงานของร้าน — ให้ผู้เรียกตรวจ **ก่อน** สร้าง/แก้การ์ดใบแรก (K2a) */
export async function assertAssignable(ctx: KanbanCtx, userIds: readonly string[]): Promise<void> {
  await assertMembers(ctx.tenantId, [...new Set(userIds)]);
}

/**
 * รายชื่อคนที่ `assertAssignable` จะยอมรับสำหรับบอร์ดนี้ (K3a · แผ่นเลือกผู้รับผิดชอบของแอป + ผู้ช่วยภายนอก)
 * 🔴 ต้องมองเห็นบอร์ดก่อน (ไม่ใช่ช่องดูดรายชื่อพนักงาน) · ไม่มีอีเมล/เบอร์โทร: คนที่ยังไม่ตั้งชื่อได้ชื่อแทน + ท้าย id ให้แยกกันออก
 */
export async function listAssignable(ctx: KanbanCtx, boardId: string, opts: { q?: string } = {}): Promise<{ userId: string; name: string }[]> {
  await assertBoardRole(ctx, boardId, "VIEWER");
  const rows = await prisma.membership.findMany({ where: assignableWhere(ctx.tenantId), select: { userId: true, user: { select: { name: true } } } });
  const q = opts.q?.trim().toLowerCase();
  return rows
    .map((r) => ({ userId: r.userId, name: personName(r.userId, r.user.name) }))
    .filter((p) => !q || p.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, "th"));
}

/**
 * ด่านก่อนทำหลายใบของ REST/แอป (K2a): บอร์ดมาจาก path · การ์ดทุกใบ + คอลัมน์/ป้าย/คนที่อ้างถึงต้องถูกต้องครบ
 * ไม่ครบ = ปฏิเสธทั้งคำสั่งก่อนเขียนสักแถว (`bulkUpdate` ของหน้าเว็บข้ามเป็นรายใบ — ไม่เปลี่ยน)
 * `allowMissing` (K3f) = คืนเฉพาะใบที่อยู่บนบอร์ดนี้ ให้ผู้เรียกรายงานใบที่เหลือเอง
 * 🔴 ข้อความเดียวกันไม่ว่าการ์ดจะไม่มีจริง/อยู่บอร์ดอื่น/ร้านอื่น — ห้ามบอกว่าการ์ดของบอร์ดลับมีอยู่
 */
export async function assertBulkTargets(ctx: KanbanCtx, boardId: string, cardIds: readonly string[], patch: BulkUpdatePatch, opts: { allowMissing?: boolean } = {}): Promise<BulkTargetCard[]> {
  await assertBoardRole(ctx, boardId, "EDITOR");
  const scope = { boardId, tenantId: ctx.tenantId, systemId: ctx.systemId };
  const cards = [...new Set(cardIds)];
  const rows = await prisma.kanbanCard.findMany({
    where: { id: { in: cards }, ...scope },
    select: { id: true, status: true, columnId: true, startAt: true, mirrorOfId: true },
  });
  if (rows.length !== cards.length && !opts.allowMissing) {
    throw new KanbanNotFoundError("ไม่พบการ์ดบางใบในบอร์ดนี้ — ยังไม่ได้แก้การ์ดใบไหนเลย");
  }
  if (patch.toColumnId && (await prisma.kanbanColumn.count({ where: { id: patch.toColumnId, status: "ACTIVE", ...scope } })) !== 1) {
    throw new KanbanNotFoundError("ไม่พบคอลัมน์ปลายทางในบอร์ดนี้");
  }
  const labels = [...new Set(patch.addLabelIds ?? [])];
  if (labels.length > 0 && (await prisma.kanbanLabel.count({ where: { id: { in: labels }, ...scope } })) !== labels.length) {
    throw new KanbanNotFoundError("ไม่พบป้ายกำกับที่เลือกบางใบในบอร์ดนี้");
  }
  await assertAssignable(ctx, patch.addAssigneeUserIds ?? []);
  return rows;
}

export type BulkTargetCard = { id: string; status: string; columnId: string; startAt: Date | null; mirrorOfId: string | null };
export type BulkProblem = { kind: "conflict" | "invalid"; messageTh: string; messageEn: string; cardIds: string[]; /** เหตุผลของใบเดียว (โหมดข้ามใบที่ทำไม่ได้ · K3f) */ reasonTh: string; /** คอลัมน์รับได้อีกกี่ใบ — เกินจากนี้เท่านั้นที่ต้องข้าม */ room?: number };

/**
 * เหตุที่จะทำให้การ์ดใบใดใบหนึ่งล้ม **กลางทาง** ใน `bulkUpdate` (K2a-fix · REST/แอป) — เจอข้อเดียว = ผู้เรียกปฏิเสธทั้งคำสั่งก่อนเขียน
 * 🔴 `applyBulkPatch` ทำทีละขั้นคนละธุรกรรม (ย้าย → คน → ป้าย → กำหนดส่ง) ⇒ ใบที่ล้มขั้นหลังจะถูกย้ายไปแล้วทั้งที่รายงานว่าข้าม
 * 🔴 ตัวสะท้อน: `applyBulkPatch` อ่านคน/ป้ายเดิมจาก id ตัวสะท้อน (ว่างเสมอ) แล้วแทนที่ทั้งชุดที่ต้นฉบับ = คน/ป้ายเดิมหายหมด
 *    ปุ่มเว็บใช้ `bulkUpdate` ตัวเดียวกันและยังเป็นแบบเดิม (รอคำตัดสินแยก) — ที่นี่กันเฉพาะทาง REST/แอป
 */
export async function findBulkProblem(ctx: KanbanCtx, cards: readonly BulkTargetCard[], patch: BulkUpdatePatch): Promise<BulkProblem | null> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const ids = (list: readonly { id: string }[]) => list.map((c) => c.id);
  const mirrors = cards.filter((c) => c.mirrorOfId);
  const people = (patch.addAssigneeUserIds?.length ?? 0) + (patch.removeAssigneeUserIds?.length ?? 0) > 0;
  const labels = (patch.addLabelIds?.length ?? 0) + (patch.removeLabelIds?.length ?? 0) > 0;

  if (mirrors.length > 0 && (people || labels)) {
    return {
      kind: "conflict",
      messageTh: "มีการ์ดสะท้อนอยู่ในชุด — แก้ผู้รับผิดชอบหรือป้ายของการ์ดสะท้อนแบบหลายใบไม่ได้ ให้แก้ที่ต้นฉบับ",
      messageEn: "Some cards are mirrors. People and labels of a mirror cannot be changed in bulk; change them on the source card. Nothing was changed.",
      cardIds: ids(mirrors),
      reasonTh: "การ์ดสะท้อน — แก้ผู้รับผิดชอบหรือป้ายได้ที่ต้นฉบับ",
    };
  }

  if (patch.toColumnId) {
    const archived = cards.filter((c) => c.status !== "ACTIVE");
    if (archived.length > 0) {
      return { kind: "conflict", messageTh: "มีการ์ดที่ถูกเก็บเข้าคลังแล้วอยู่ในชุด — กู้คืนก่อนจึงย้ายได้", messageEn: "Some cards are archived and cannot be moved. Restore them first. Nothing was changed.", cardIds: ids(archived), reasonTh: "การ์ดนี้อยู่ในคลัง — กู้คืนก่อนจึงย้ายได้" };
    }
    const incoming = cards.filter((c) => c.columnId !== patch.toColumnId);
    const column = await prisma.kanbanColumn.findFirst({ where: { id: patch.toColumnId, ...scope }, select: { wipLimit: true } });
    if (incoming.length > 0 && column && column.wipLimit !== null) {
      const now = await prisma.kanbanCard.count({ where: { columnId: patch.toColumnId, status: "ACTIVE", ...scope } });
      if (now + incoming.length > column.wipLimit) {
        return {
          kind: "conflict",
          messageTh: `คอลัมน์ปลายทางรับไม่พอ (มี ${now} จากเพดาน ${column.wipLimit} · จะย้ายเข้า ${incoming.length})`,
          messageEn: `The target column does not have room: ${now} cards, WIP limit ${column.wipLimit}, ${incoming.length} to move in. Nothing was changed.`,
          cardIds: ids(incoming),
          reasonTh: "คอลัมน์ปลายทางเต็มเพดานงาน",
          room: Math.max(0, column.wipLimit - now),
        };
      }
    }
  }

  if (patch.dueAt !== undefined) {
    const sources = mirrors.length
      ? await prisma.kanbanCard.findMany({ where: { id: { in: mirrors.map((c) => c.mirrorOfId!) }, ...scope }, select: { id: true, status: true, startAt: true } })
      : [];
    const sourceOf = new Map(sources.map((s) => [s.id, s]));
    const dead = mirrors.filter((c) => (sourceOf.get(c.mirrorOfId!)?.status ?? "ARCHIVED") === "ARCHIVED");
    if (dead.length > 0) return { kind: "conflict", messageTh: MIRROR_SOURCE_ARCHIVED_TH, messageEn: "The source of some mirror cards is archived, so their due date cannot change. Nothing was changed.", cardIds: ids(dead), reasonTh: MIRROR_SOURCE_ARCHIVED_TH };
    const due = patch.dueAt;
    const late = due ? cards.filter((c) => { const start = c.mirrorOfId ? sourceOf.get(c.mirrorOfId)?.startAt : c.startAt; return start ? start.getTime() > due.getTime() : false; }) : [];
    if (late.length > 0) return { kind: "invalid", messageTh: "วันเริ่มต้องไม่หลังกำหนดส่ง — มีการ์ดในชุดที่วันเริ่มอยู่หลังกำหนดส่งใหม่", messageEn: "Some cards start after the new due date. Nothing was changed.", cardIds: ids(late), reasonTh: "วันเริ่มอยู่หลังกำหนดส่งใหม่" };
  }

  if (people) {
    // `setCardAssignees` ตรวจทั้งชุดใหม่ ไม่ใช่แค่คนที่เพิ่ม ⇒ คนเดิมที่ออกจากร้านไปแล้วทำให้ใบนั้นล้มหลังย้ายคอลัมน์
    const removed = patch.removeAssigneeUserIds ?? [];
    const current = await prisma.kanbanCardAssignee.findMany({ where: { cardId: { in: ids(cards) }, tenantId: ctx.tenantId, userId: { notIn: removed } }, select: { cardId: true, userId: true } });
    const staff = await prisma.membership.findMany({ where: { ...assignableWhere(ctx.tenantId), userId: { in: [...new Set(current.map((r) => r.userId))] } }, select: { userId: true } });
    const ok = new Set(staff.map((m) => m.userId));
    const gone = current.filter((r) => !ok.has(r.userId));
    if (gone.length > 0) {
      return {
        kind: "conflict",
        messageTh: "มีการ์ดในชุดที่ผู้รับผิดชอบเดิมไม่ใช่พนักงานของร้านแล้ว — เอาคนนั้นออกในคำสั่งเดียวกันก่อน",
        messageEn: `Some cards are still assigned to people who left the shop. Include them in removeAssigneeUserIds: ${[...new Set(gone.map((r) => r.userId))].join(", ")}. Nothing was changed.`,
        cardIds: [...new Set(gone.map((r) => r.cardId))],
        reasonTh: "ผู้รับผิดชอบเดิมไม่ใช่พนักงานของร้านแล้ว — เอาคนนั้นออกก่อน",
      };
    }
  }
  return null;
}

/**
 * งานย่อยของการ์ด 1 ใบ — เก็บเข้าคลังแล้วไม่ทำอย่างอื่นต่อ (จะแก้ป้าย/กำหนดส่งของการ์ดที่เก็บไปแล้วก็ไม่มีความหมาย)
 * `trail` (K3f) = จดค่าก่อน/หลังของแต่ละขั้นทันทีที่ขั้นนั้นสำเร็จ — ใบที่ล้มกลางทางจึงย้อนส่วนที่ทำไปแล้วได้ด้วย
 */
async function applyBulkPatch(ctx: KanbanCtx, cardId: string, patch: BulkUpdatePatch, trail: CardTrail): Promise<void> {
  if (patch.archive) {
    const row = await archiveCard(ctx, cardId);
    if (row.archivedAt) trail.archive = { archivedAt: row.archivedAt.toISOString() };
    return;
  }
  if (patch.toColumnId) {
    const res = await moveCard(ctx, { cardId, toColumnId: patch.toColumnId });
    if (!res.ok) throw new Error(res.message);
    if (res.from.columnId !== patch.toColumnId || res.from.position !== res.position) trail.move = moveTrail(res.from, patch.toColumnId);
  }
  if ((patch.addAssigneeUserIds?.length ?? 0) > 0 || (patch.removeAssigneeUserIds?.length ?? 0) > 0) {
    const current = await prisma.kanbanCardAssignee.findMany({ where: { cardId }, select: { userId: true } });
    const next = new Set(current.map((r) => r.userId));
    for (const u of patch.addAssigneeUserIds ?? []) next.add(u);
    for (const u of patch.removeAssigneeUserIds ?? []) next.delete(u);
    const res = await setCardAssignees(ctx, cardId, [...next]);
    if (!sameMembers(res.before, res.assigneeUserIds)) trail.people = { before: res.before, after: res.assigneeUserIds, removed: res.removedSeats };
  }
  if ((patch.addLabelIds?.length ?? 0) > 0 || (patch.removeLabelIds?.length ?? 0) > 0) {
    const current = await prisma.kanbanCardLabel.findMany({ where: { cardId }, select: { labelId: true } });
    const next = new Set(current.map((r) => r.labelId));
    for (const l of patch.addLabelIds ?? []) next.add(l);
    for (const l of patch.removeLabelIds ?? []) next.delete(l);
    const res = await replaceCardLabels(ctx, cardId, [...next]);
    if (!sameMembers(res.before, res.labelIds)) trail.labels = { before: res.before, after: res.labelIds };
  }
  if ("dueAt" in patch) {
    const { effectiveCardId } = await resolveMirror(ctx, cardId);
    const was = await prisma.kanbanCard.findUniqueOrThrow({ where: { id: effectiveCardId }, select: { dueAt: true, reminderMinutesBefore: true, reminderSentAt: true } });
    const row = await updateCardFields(ctx, cardId, { dueAt: patch.dueAt ?? null });
    // วันเท่าเดิม = ไม่มีอะไรให้ย้อน (และไม่ไปยุ่งกับช่องเตือนที่คำสั่งนี้ไม่ได้เปลี่ยน)
    if (was.dueAt?.getTime() !== row.dueAt?.getTime()) trail.due = {
      before: { dueAt: was.dueAt?.toISOString() ?? null, reminderMinutesBefore: was.reminderMinutesBefore, reminderSentAt: was.reminderSentAt?.toISOString() ?? null },
      after: { dueAt: row.dueAt?.toISOString() ?? null, reminderMinutesBefore: row.reminderMinutesBefore },
    };
  }
}

const sameMembers = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** ร่องรอยของการย้ายหนึ่งครั้ง (`cards.move` + ชุด) */
export function moveTrail(from: { columnId: string; position: string | null; completedAt: Date | null }, toColumnId: string): NonNullable<CardTrail["move"]> {
  return { from: { ...from, completedAt: from.completedAt?.toISOString() ?? null }, toColumnId };
}

/**
 * แก้หลายการ์ดพร้อมกันจากแถบ "เลือกหลายรายการ" ของมุมมองตาราง (K2.1)
 * ผ่านฟังก์ชันย่อยที่มีอยู่แล้ว (`moveCard`/`setCardAssignees`/`setCardLabels`/`updateCardFields`/
 * `archiveCard`) ทั้งหมด — ไม่เขียน query ตรงในนี้ นอกจากอ่านค่าปัจจุบันก่อนรวม add/remove
 * `deadline` (K3g) = เวลาที่ต้องหยุดเริ่มใบใหม่ (ทำอย่างน้อย 1 ใบเสมอ ไม่งั้นส่งต่อกี่ครั้งก็ไม่คืบ)
 * `trails` (K3f · ทาง REST/แอป) = รายการที่จะถูกเติมร่องรอยสำหรับย้อนกลับ · หน้าเว็บไม่ส่ง
 */
export async function bulkUpdate(
  ctx: KanbanCtx,
  cardIds: string[],
  patch: BulkUpdatePatch,
  trails?: CardTrail[],
  deadline?: number,
): Promise<BulkUpdateResult> {
  if (cardIds.length > KANBAN_LIMITS.bulkMax) {
    throw new Error(`เลือกได้ครั้งละไม่เกิน ${KANBAN_LIMITS.bulkMax} การ์ด`);
  }
  if (cardIds.length === 0) return { updated: 0, skipped: [], remaining: [] };

  const found = await prisma.kanbanCard.findMany({
    where: { id: { in: [...new Set(cardIds)] }, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, boardId: true },
  });
  const byId = new Map(found.map((c) => [c.id, c]));

  let boardId: string | null = null;
  for (const id of cardIds) {
    const c = byId.get(id);
    if (c) {
      boardId = c.boardId;
      break;
    }
  }
  if (!boardId) return { updated: 0, skipped: cardIds.map((id) => ({ id, reason: "ไม่พบการ์ดนี้" })), remaining: [] };

  // ด่านสิทธิ์เดียวของทั้งชุด (มองไม่เห็น = 404 · ยศไม่ถึง = 403) — ผ่านแล้วทุกใบที่อยู่บอร์ดนี้ทำได้หมด
  await assertBoardRole(ctx, boardId, "EDITOR");

  const skipped: { id: string; reason: string }[] = [];
  let updated = 0;
  let remaining: string[] = [];
  let tried = 0;
  for (const [i, id] of cardIds.entries()) {
    if (deadline !== undefined && tried > 0 && Date.now() >= deadline) {
      remaining = cardIds.slice(i);
      break;
    }
    const card = byId.get(id);
    if (!card) {
      skipped.push({ id, reason: "ไม่พบการ์ดนี้" });
      continue;
    }
    if (card.boardId !== boardId) {
      skipped.push({ id, reason: "การ์ดนี้อยู่คนละบอร์ดกับชุดที่เลือก" });
      continue;
    }
    const trail: CardTrail = { id };
    tried++;
    try {
      await applyBulkPatch(ctx, id, patch, trail);
      updated++;
    } catch (e) {
      skipped.push({ id, reason: e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ", ...(Object.keys(trail).length > 1 ? { partial: true as const } : {}) });
    }
    if (Object.keys(trail).length > 1) trails?.push(trail);
  }

  // K2.1 — สัญญาณเดียวท้ายชุด (ไม่ใช่ต่อใบ) กันช่องของบอร์ดถูกยิงถี่เกินตอนเลือกทีเดียวหลายสิบใบ
  await publishBoardSignal(ctx, boardId, boardSignal({ type: "card.updated", boardId }));
  return { updated, skipped, remaining };
}
