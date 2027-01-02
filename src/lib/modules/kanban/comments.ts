// comments.ts — ความเห็นในการ์ด + @mention (K1.8 · พิมพ์เขียว 13-kanban-v2 §3.4 · KANBAN-RUN §K1.8)
//
// markup ของ mention ในเนื้อความ = `@[ชื่อ](userId)` — เก็บชื่อไว้ในข้อความด้วยตั้งใจ:
// ชื่อคือค่า ณ เวลาที่พิมพ์ ⇒ คนเปลี่ยนชื่อ/ลาออกทีหลัง ข้อความเก่ายังอ่านรู้เรื่อง
// ส่วน `mentions` (Json string[]) = userId ที่ถอดจาก markup แล้ว **กรองเหลือเฉพาะพนักงานจริงของร้าน**
//
// 🔴 เขียนความเห็น = EDITOR ขึ้นไปของบอร์ด (`assertCardRole … "EDITOR"`) — มองไม่เห็นบอร์ด = 404 (§6.3)
// 🔴 แก้ได้เฉพาะผู้เขียน (แม้ OWNER ก็แก้คำพูดคนอื่นไม่ได้) · ลบได้ผู้เขียนหรือ ADMIN ของบอร์ด
// 🔴 ลบ = soft delete (`deletedAt`) — ประวัติกิจกรรม (K1.10) ต้องยังอ้างถึงได้
// 🔴 แจ้งเตือนยิง "ตรงคน" ผ่าน `notify.ts` (in-app + push รายคน + อีเมล) ไม่มีประกาศทั้งร้าน
//    คนที่ถูก mention แต่ยังมองไม่เห็นบอร์ด (PRIVATE) → ได้สิทธิ์ VIEWER อัตโนมัติ + บอกไว้ในข้อความ
//    ไม่งั้นแจ้งเตือนจะพาเขาไปหน้า 404 ซึ่งแย่กว่าไม่แจ้ง
// 🔴 K3c (S1): สิทธิ์ที่แถมจาก @ ให้ได้เฉพาะ **บอร์ดที่ผู้เขียนเปิดอยู่และเป็นผู้แก้ไข** — เขียนผ่านการ์ดสะท้อน
//    ห้ามเปิดบอร์ดต้นฉบับให้ใคร (ผู้เขียนอาจมองไม่เห็นบอร์ดนั้นเอง) ไม่ว่าผู้เขียนจะเป็นใคร

import type { KanbanComment } from "@prisma/client";
import { emitOutbox } from "@/lib/core/outbox";
import { scheduleDrain } from "@/lib/outbox-consumers";
import { KanbanForbiddenError, KanbanNotFoundError } from "./access";
import { logActivity } from "./activity-log";
import { prisma } from "./db";
import { publishBoardSignal, boardSignal } from "./realtime";
import { KANBAN_LIMITS } from "./limits";
import { assertBoardRole, assertCardRole, boardRoleOfUser, grantViewerForMention } from "./members";
// K3.7 — ความเห็นเป็น "เนื้อหาการ์ด": เขียน/อ่านผ่าน cardId ที่ส่งมาต้อง resolve ไปต้นฉบับก่อนเสมอ
import { MIRROR_SOURCE_ARCHIVED_TH, resolveMirror } from "./mirror";
import { cardLink, notifyKanbanUser, notifyWatchers, noticeName, shortenForNotice } from "./notify";
import { hrCardsOrAll } from "./hr-cards";
import type { KanbanCommentDto, KanbanCtx } from "./types";
import { commentText, outwardMentions, outwardPersonName, personName } from "./people";

/** `@[ชื่อ](userId)` — ชื่อห้ามมี `]` และห้ามข้ามบรรทัด · userId เป็น cuid (ตัวอักษร/เลข/-/_) */
const MENTION_RE = /@\[([^\]\n]{1,80})\]\(([A-Za-z0-9_-]{1,64})\)/g;

/** userId ทั้งหมดที่ถูกพูดถึงในข้อความ (ตามลำดับที่พิมพ์ · ไม่ซ้ำ) — ยังไม่ตรวจว่ามีตัวตนจริง */
export function parseMentionIds(body: string): string[] {
  const ids: string[] = [];
  for (const m of body.matchAll(MENTION_RE)) {
    const id = m[2]!;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * กรอง mention ให้เหลือเฉพาะ "พนักงานจริงของร้านนี้" (Membership ที่ accepted แล้ว)
 * 🔴 ด่านนี้สำคัญ: `mentions` ถูกใช้เป็นรายชื่อ "คนที่จะได้สิทธิ์ดูบอร์ดอัตโนมัติ" ⇒ ถ้าปล่อยให้ใครก็ตาม
 *    ยัด userId มั่ว ๆ ในเนื้อความได้ ก็เท่ากับเปิดบอร์ดลับให้ id ที่เดาไว้ล่วงหน้า
 */
async function resolveMentions(tenantId: string, body: string): Promise<string[]> {
  const ids = parseMentionIds(body);
  if (ids.length === 0) return [];
  const rows = await prisma.membership.findMany({
    where: { tenantId, userId: { in: ids }, acceptedAt: { not: null } },
    select: { userId: true },
  });
  const ok = new Set(rows.map((r) => r.userId));
  return ids.filter((id) => ok.has(id));
}

function normalizeBody(raw: string): string {
  const body = raw.trim();
  if (!body) throw new Error("ต้องพิมพ์ข้อความก่อนจึงส่งความเห็นได้");
  if (body.length > KANBAN_LIMITS.commentMaxChars) {
    throw new Error(`ความเห็นยาวเกิน ${KANBAN_LIMITS.commentMaxChars} ตัวอักษร — ตัดให้สั้นลงก่อนส่ง`);
  }
  return body;
}

/** ความเห็นต้องอยู่ในร้านของ ctx และการ์ดต้นทางต้องอยู่ใน systemId เดียวกัน (defense-in-depth) */
async function requireComment(
  ctx: KanbanCtx,
  commentId: string,
): Promise<{ id: string; cardId: string; authorUserId: string; body: string; mentions: string[]; deletedAt: Date | null }> {
  const row = await prisma.kanbanComment.findFirst({
    where: { id: commentId, tenantId: ctx.tenantId, card: { systemId: ctx.systemId } },
    select: { id: true, cardId: true, authorUserId: true, body: true, mentions: true, deletedAt: true },
  });
  if (!row) throw new KanbanNotFoundError("ไม่พบความเห็นนี้");
  return { ...row, mentions: toIdList(row.mentions) };
}

/** `mentions` ใน DB เป็น Json — อ่านออกมาเป็น string[] เสมอ (แถวเก่า/ค่าแปลก ๆ → []) */
function toIdList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * แจ้งคนที่ถูก mention (ยกเว้นผู้เขียนเอง) — คนละใบต่อคน ยิงตรงคนเสมอ
 * คนที่ยังมองไม่เห็นบอร์ด → ให้สิทธิ์ VIEWER ก่อน แล้วบอกไว้ในข้อความว่าได้สิทธิ์ดูมาแล้ว
 * `cardId`/`boardId` = ใบที่ผู้เขียนเปิดอยู่จริง (ใบสะท้อนถ้ามาทางนั้น) — ลิงก์และสิทธิ์อยู่ในขอบเขตของบอร์ดนี้เท่านั้น
 * `source` = ต้นฉบับของใบสะท้อน: ใช้เป็นลิงก์ให้คนที่ **เห็นต้นฉบับอยู่แล้ว** แต่ไม่เห็นบอร์ดนี้ (ไม่ต้องแถมสิทธิ์ที่ไหนเลย)
 */
async function notifyMentions(
  ctx: KanbanCtx,
  args: { cardId: string; boardId: string; authorUserId: string; targets: string[]; source?: { cardId: string; boardId: string } },
): Promise<void> {
  const targets = args.targets.filter((u) => u !== args.authorUserId);
  if (targets.length === 0) return;
  const source = args.source;
  const [card, boards, author] = await Promise.all([
    prisma.kanbanCard.findFirst({ where: { id: args.cardId, tenantId: ctx.tenantId }, select: { title: true } }),
    prisma.kanbanBoard.findMany({ where: { id: { in: [args.boardId, ...(source ? [source.boardId] : [])] }, tenantId: ctx.tenantId }, select: { id: true, name: true } }),
    prisma.user.findUnique({ where: { id: args.authorUserId }, select: { name: true } }),
  ]);
  const who = author ? outwardPersonName(args.authorUserId, author.name) : "เพื่อนร่วมงาน";
  // การ์ดงานบุคคลใช้คำกลางเหมือนใบอื่นทุกชนิด (มติเจ้าของ 2 ม.ค. · K4a) — ใบนี้ออกทั้ง push และอีเมลทันที
  const name = noticeName(card?.title ?? "งาน", (await hrCardsOrAll(ctx.tenantId, [args.cardId])).has(args.cardId));
  for (const userId of targets) {
    const sees = async (boardId: string) => (await boardRoleOfUser(ctx, boardId, userId)) !== null;
    const viaSource = source !== undefined && !(await sees(args.boardId)) && (await sees(source.boardId));
    const at = viaSource ? source : { cardId: args.cardId, boardId: args.boardId };
    const board = boards.find((b) => b.id === at.boardId);
    const link = cardLink(ctx.systemId, at.boardId, at.cardId);
    // ให้สิทธิ์ก่อนแจ้ง — ถ้าให้ไม่ได้ (บอร์ดเต็ม/ไม่มีสิทธิ์โมดูล) ก็ยังแจ้งตามปกติ
    const granted = viaSource ? false : await grantViewerForMention(ctx, args.boardId, userId).catch(() => false);
    await notifyKanbanUser({
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      recipientUserId: userId,
      title: "มีคนพูดถึงคุณในการ์ด",
      body:
        `${who} พูดถึงคุณในการ์ด ${name}${board ? ` · บอร์ด ${board.name}` : ""} · ${link}` +
        (granted ? " · คุณได้รับสิทธิ์ดูบอร์ดนี้แล้ว (ผู้ดู)" : ""),
      data: { cardId: at.cardId, boardId: at.boardId, systemId: ctx.systemId },
      email: true,
    });
  }
}

// ───────────────────────── เขียน ─────────────────────────

/**
 * เพิ่มความเห็น (EDITOR+ ของบอร์ด) → แจ้งคนที่ถูก mention + ยิง outbox `kanban.comment.added`
 * idempotencyKey = `kanban.comment.added#<commentId>` (ความเห็น 1 ใบ = event 1 ใบตลอดกาล)
 * payload ไม่มี `tenantId` — ร้านอยู่ในตัว OutboxEvent อยู่แล้ว (ซ้ำ = ให้โอกาสหลุดข้ามร้าน)
 */
export async function addComment(
  ctx: KanbanCtx,
  cardId: string,
  rawBody: string,
  opts: { aiGenerated?: boolean } = {},
): Promise<KanbanComment> {
  // ด่านสิทธิ์อยู่ที่การ์ด **ตามที่ขอมา** (K3.7 — เขียนผ่านตัวสะท้อนใช้สิทธิ์บอร์ดปลายทาง)
  const { boardId: viewedBoardId } = await assertCardRole(ctx, cardId, "EDITOR");
  const mirror = await resolveMirror(ctx, cardId);
  if (mirror.isMirror && mirror.sourceArchived) throw new Error(MIRROR_SOURCE_ARCHIVED_TH);
  const effectiveCardId = mirror.effectiveCardId;
  const boardId = mirror.effectiveBoardId;
  const authorUserId = ctx.actorUserId;
  if (!authorUserId) throw new KanbanForbiddenError("ต้องเข้าสู่ระบบก่อนจึงเขียนความเห็นได้");
  const body = normalizeBody(rawBody);
  const mentions = await resolveMentions(ctx.tenantId, body);

  const comment = await prisma.$transaction(async (tx) => {
    const row = await tx.kanbanComment.create({
      // K3.5: `aiGenerated` = ผู้ช่วย AI เขียนแทนคนที่กดปุ่ม (คนกดยังเป็นเจ้าของแถวเพื่อรู้ว่าใครสั่ง)
      data: { tenantId: ctx.tenantId, cardId: effectiveCardId, authorUserId, body, mentions, aiGenerated: opts.aiGenerated === true },
    });
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      type: "kanban.comment.added",
      idempotencyKey: `kanban.comment.added#${row.id}`,
      payload: { commentId: row.id, cardId: effectiveCardId, boardId, authorUserId, mentions },
      systemId: ctx.systemId,
    });
    // K1.10: ประวัติกิจกรรมใน tx เดียวกับความเห็น (แท็บ "กิจกรรม" ซ่อนตัวความเห็น จึงต้องมีบรรทัดนี้บอกว่าเคยมี)
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId,
      cardId: effectiveCardId,
      actorUserId: authorUserId,
      type: "COMMENT_ADDED",
      data: { commentId: row.id, ...(mirror.isMirror ? { viaMirror: true } : {}) },
    });
    return row;
  });
  scheduleDrain();

  // 🔴 ส่ง "ใบที่ผู้เขียนเปิดอยู่" ไม่ใช่ต้นฉบับ (K3c S1) — ผู้แก้ไขของบอร์ดปลายทางเคยใช้ @ เปิดบอร์ดลับต้นฉบับให้คนอื่นได้
  await notifyMentions(ctx, { cardId, boardId: viewedBoardId, authorUserId, targets: mentions, ...(mirror.isMirror ? { source: { cardId: effectiveCardId, boardId } } : {}) });
  // K2.11 — ผู้ติดตามการ์ด/คอลัมน์/บอร์ด ได้ใบ "มีความเห็นใหม่" (นอก tx · best-effort)
  // 🔴 ตัดคนที่ถูก mention ออก: เขาได้ใบ "มีคนพูดถึงคุณ" ไปแล้ว — เรื่องเดียวกันต้องไม่ได้ 2 ใบ
  {
    const card = await prisma.kanbanCard.findFirst({
      where: { id: effectiveCardId, tenantId: ctx.tenantId },
      select: { title: true },
    });
    const link = cardLink(ctx.systemId, boardId, effectiveCardId);
    await notifyWatchers(ctx, {
      cardId: effectiveCardId,
      kind: "COMMENT",
      actorUserId: authorUserId,
      excludeUserIds: mentions,
      title: "มีความเห็นใหม่ในการ์ดที่คุณติดตาม",
      // ไม่ใส่เนื้อความเต็ม (§7.4) — ตัด ≤ 80 ตัวอักษร แล้วให้ไปอ่านต่อที่การ์ด
      cardTitle: card?.title ?? "งาน",
      body: (name) => `การ์ด ${name} · "${shortenForNotice(outwardMentions(body))}" · ${link}`,
    });
  }
  // K1.14 — สัญญาณหลัง commit · ไม่มีเนื้อความในนี้ (จอที่ได้รับไปดึงความเห็นจากเซิร์ฟเวอร์เราเอง)
  await publishBoardSignal(ctx, boardId, boardSignal({ type: "card.comment", boardId, cardId: effectiveCardId }));
  if (mirror.isMirror) {
    // K3.7 — บอร์ดปลายทาง (ที่กำลังแก้อยู่) ก็ต้อง refresh ด้วย ไม่ใช่แค่บอร์ดต้นฉบับ
    await publishBoardSignal(ctx, viewedBoardId, boardSignal({ type: "card.comment", boardId: viewedBoardId, cardId }));
  }
  return comment;
}

/**
 * แก้ความเห็นของตัวเอง — `editedAt` ประทับเสมอ · `mentions` คำนวณใหม่จากข้อความใหม่
 * คนที่ "เพิ่งถูกเพิ่มเข้ามาใน mention" ได้แจ้งเตือนเหมือนตอนเขียนใหม่ (ไม่งั้นถูกพูดถึงแล้วไม่มีใครรู้)
 */
export async function editComment(ctx: KanbanCtx, commentId: string, rawBody: string): Promise<KanbanComment> {
  const current = await requireComment(ctx, commentId);
  const { boardId } = await assertCardRole(ctx, current.cardId, "EDITOR");
  if (!ctx.actorUserId || current.authorUserId !== ctx.actorUserId) {
    throw new KanbanForbiddenError("แก้ได้เฉพาะความเห็นที่ตัวเองเขียน");
  }
  if (current.deletedAt) throw new KanbanNotFoundError("ความเห็นนี้ถูกลบไปแล้ว");
  const body = normalizeBody(rawBody);
  const mentions = await resolveMentions(ctx.tenantId, body);

  const updated = await prisma.kanbanComment.update({
    where: { id: current.id },
    data: { body, mentions, editedAt: new Date() },
  });
  const added = mentions.filter((u) => !current.mentions.includes(u));
  await notifyMentions(ctx, { cardId: current.cardId, boardId, authorUserId: current.authorUserId, targets: added });
  return updated;
}

/** ลบความเห็น (ผู้เขียน หรือ ADMIN ของบอร์ด) — soft delete เสมอ · ลบซ้ำไม่ error */
export async function deleteComment(ctx: KanbanCtx, commentId: string): Promise<void> {
  const current = await requireComment(ctx, commentId);
  const card = await prisma.kanbanCard.findFirst({
    where: { id: current.cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { boardId: true },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  const { role } = await assertBoardRole(ctx, card.boardId, "VIEWER");
  const isAuthor = !!ctx.actorUserId && current.authorUserId === ctx.actorUserId;
  if (!isAuthor && role !== "ADMIN") {
    throw new KanbanForbiddenError("ลบได้เฉพาะความเห็นของตัวเอง — ความเห็นของคนอื่นต้องเป็นผู้ดูแลบอร์ด");
  }
  if (current.deletedAt) return;
  await prisma.kanbanComment.update({ where: { id: current.id }, data: { deletedAt: new Date() } });
}

// ───────────────────────── อ่าน ─────────────────────────

/** ความเห็นทั้งหมดของการ์ด เรียงเก่า→ใหม่ (ไม่รวมที่ถูกลบ) — VIEWER อ่านได้ · K3.7: ตัวสะท้อนอ่านของต้นฉบับ */
export async function listComments(ctx: KanbanCtx, cardId: string): Promise<KanbanCommentDto[]> {
  await assertCardRole(ctx, cardId, "VIEWER");
  const { effectiveCardId } = await resolveMirror(ctx, cardId);
  const rows = await prisma.kanbanComment.findMany({
    where: { cardId: effectiveCardId, tenantId: ctx.tenantId, deletedAt: null },
    orderBy: { createdAt: "asc" },
  });
  if (rows.length === 0) return [];
  const userIds = Array.from(new Set(rows.map((r) => r.authorUserId)));
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(users.map((u) => [u.id, personName(u.id, u.name)]));
  return rows.map((r) => ({
    id: r.id,
    body: commentText(r.body),
    author: { userId: r.authorUserId, name: nameOf.get(r.authorUserId) ?? r.authorUserId },
    mentions: toIdList(r.mentions),
    createdAt: r.createdAt.toISOString(),
    editedAt: r.editedAt ? r.editedAt.toISOString() : null,
    automationRuleId: r.automationRuleId,
    aiGenerated: r.aiGenerated,
  }));
}

/** จำนวนความเห็นของการ์ด 1 ใบ (ตราท้ายการ์ด — ใช้ตอนคืนการ์ดเดี่ยวจาก action) */
export async function commentCountOfCard(ctx: KanbanCtx, cardId: string): Promise<number> {
  await assertCardRole(ctx, cardId, "VIEWER");
  const { effectiveCardId } = await resolveMirror(ctx, cardId);
  return prisma.kanbanComment.count({ where: { cardId: effectiveCardId, tenantId: ctx.tenantId, deletedAt: null } });
}

/**
 * รายชื่อ "คนที่ mention ได้" = พนักงานของร้านนี้ที่ยัง accepted (เมนู `@` ในกล่องเขียนความเห็น)
 * 🔴 ผูกกับบอร์ดเสมอ: ต้องมองเห็นบอร์ดใบนั้นก่อนถึงจะขอรายชื่อได้ (ห้ามใช้เป็นช่องดูดรายชื่อพนักงาน)
 */
export async function listMentionTargets(
  ctx: KanbanCtx,
  boardId: string,
): Promise<{ userId: string; name: string }[]> {
  await assertBoardRole(ctx, boardId, "VIEWER");
  const rows = await prisma.membership.findMany({
    where: { tenantId: ctx.tenantId, acceptedAt: { not: null } },
    select: { userId: true, user: { select: { name: true } } },
  });
  return rows
    .map((r) => ({ userId: r.userId, name: personName(r.userId, r.user.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, "th"));
}
