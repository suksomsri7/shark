// undo-set.ts — ย้อนกลับการทำกับการ์ดเป็นชุดในธุรกรรมเดียว (K3f) — ใช้กับ `cards.bulk` · `cards.bulkArchive` · `cards.move`
//
// ทำงานคู่: คำสั่งไปจด "ร่องรอย" ต่อใบ (`CardTrail` = ค่าก่อนทำ + ค่าหลังทำ เฉพาะช่องที่แตะจริง) → เก็บใน `KanbanUndoToken.payload` → ที่นี่คืนค่าก่อนทำ
// 🔴 คืนเฉพาะใบที่ **ยังเป็นอย่างที่คำสั่งนั้นทิ้งไว้** ทุกช่อง: ถูกย้าย/แก้ต่อ/ไปบอร์ดอื่นแล้ว = ข้ามทั้งใบ บอกใน `skipped` (บทเรียน K3e C3 —
//    ห้ามดึงของที่คนอื่นทำต่อกลับมา) · เหตุผลเดียวกันทุกแบบ จึงไม่บอกว่าใบนั้นไปอยู่บอร์ดที่มองไม่เห็น
// 🔴 ลำดับล็อก: คอลัมน์ (เรียง id) → การ์ด (เรียง id) — เท่า `moveCard` · งานทั้งชุดเขียนด้วยคำสั่งรวม ไม่ใช่ทีละใบ
// คืน `completedAt` เดิม (ไม่ใช่เวลาที่กดย้อน) จึงไม่ยิงเหตุการณ์ "เสร็จ" ซ้ำ · ไม่แจ้งเตือนใคร (การย้อนไม่ใช่ข่าวใหม่ — เท่าการกู้การ์ด)

import { Prisma } from "@prisma/client";
import { emitOutboxMany } from "@/lib/core/outbox";
import { logActivities, type LogActivityInput } from "./activity-log";
import { prisma } from "./db";
import { KANBAN_LIMITS } from "./limits";
import { assertBoardRole } from "./members";
import { lockColumns, maxKeyLength, rebalanceColumnCards, renumberCardSortOrder, type Tx } from "./moves";
import { keyBetween } from "./ordering";
import { boardSignal, publishBoardSignal } from "./realtime";
import type { KanbanCtx } from "./types";

type Place = { columnId: string; position: string | null; completedAt: string | null };
type Due = { dueAt: string | null; reminderMinutesBefore: number | null; reminderSentAt: string | null };

/** แถวผู้รับผิดชอบที่คำสั่งถอดออก — ย้อนแล้วต้องได้เวลามอบหมายเดิม (K3v R1) */
export type RemovedSeat = { userId: string; assignedAt: string; assignedById: string | null };

/** สิ่งที่คำสั่งเปลี่ยนบนการ์ดหนึ่งใบ — มีเฉพาะช่องที่แตะ · เวลาเป็น ISO (เก็บใน Json) */
export type CardTrail = {
  id: string;
  move?: { from: Place; toColumnId: string };
  /** เรียงคนหลักก่อน · `removed` ไม่มีใน token ที่ออกก่อน K3v R1 */
  people?: { before: string[]; after: string[]; removed?: RemovedSeat[] };
  labels?: { before: string[]; after: string[] };
  /** ของต้นฉบับเมื่อเป็นใบสะท้อน (ใบสะท้อนไม่มีกำหนดส่งของตัวเอง) */
  due?: { before: Due; after: { dueAt: string | null; reminderMinutesBefore: number | null } };
  archive?: { archivedAt: string };
};
export type CardSetUndo = { boardId: string; cards: CardTrail[] };
export type CardSetUndoResult = { restored: string[]; skipped: { id: string; reason: string }[] };

const CHANGED_TH = "การ์ดนี้ถูกแก้หรือย้ายต่อหลังจากนั้นแล้ว — ไม่ได้ย้อน";
const GONE_COLUMN_TH = "คอลัมน์เดิมถูกเก็บเข้าคลังแล้ว — ไม่ได้ย้อน";
const FULL_COLUMN_TH = "คอลัมน์เดิมเต็มเพดานงานแล้ว — ไม่ได้ย้อน";

const UNDO_TX = { maxWait: 30_000, timeout: 60_000 } as const;
const iso = (d: Date | null): string | null => d?.toISOString() ?? null;
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** วางคีย์เดิมคืน — ถ้ามีใบอื่นใช้คีย์นั้นไปแล้ว วางต่อจากใบนั้น · ไม่มีคีย์เดิม = ท้ายคอลัมน์ · `taken` เรียงจากน้อยไปมากและถูกเติมที่นี่ */
function placeBack(taken: string[], wanted: string | null): string {
  if (wanted === null) {
    const key = keyBetween(taken.at(-1) ?? null, null);
    taken.push(key);
    return key;
  }
  const at = taken.findIndex((k) => k >= wanted);
  if (at < 0 || taken[at] !== wanted) {
    taken.splice(at < 0 ? taken.length : at, 0, wanted);
    return wanted;
  }
  let last = at;
  while (taken[last + 1] === wanted) last++; // คีย์ซ้ำที่มีอยู่ก่อน (ข้อมูลเก่า)
  const key = keyBetween(wanted, taken[last + 1] ?? null);
  taken.splice(last + 1, 0, key);
  return key;
}

/** ผู้แก้ของบอร์ดเท่านั้น (โยน 404/403) · ทั้งชุดสำเร็จหรือล้มด้วยกัน ยกเว้นใบที่ข้ามตามเหตุผลข้างบน */
export async function undoCardSet(ctx: KanbanCtx, undo: CardSetUndo): Promise<CardSetUndoResult> {
  const { board } = await assertBoardRole(ctx, undo.boardId, "EDITOR");
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const boardId = board.id;
  const ids = undo.cards.map((c) => c.id);

  const done = await prisma.$transaction(async (tx: Tx) => {
    const boardColumns = await tx.kanbanColumn.findMany({
      where: { boardId, ...scope, status: "ACTIVE" },
      orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    const touched = undo.cards.some((c) => c.move || c.archive) ? boardColumns.map((c) => c.id) : [];
    await lockColumns(tx, ctx, touched);
    const seats = await tx.kanbanCard.findMany({ where: { id: { in: ids }, ...scope }, select: { id: true, mirrorOfId: true } });
    const contentOf = new Map(seats.map((c) => [c.id, c.mirrorOfId ?? c.id]));
    const all = [...new Set([...seats.map((c) => c.id), ...contentOf.values()])];
    if (all.length > 0) await tx.$queryRaw`SELECT "id" FROM "KanbanCard" WHERE "id" IN (${Prisma.join(all)}) ORDER BY "id" FOR UPDATE`;

    const rows = new Map((await tx.kanbanCard.findMany({ where: { id: { in: all }, ...scope } })).map((c) => [c.id, c]));
    const [people, labels, columns] = [
      await tx.kanbanCardAssignee.findMany({ where: { cardId: { in: all } }, select: { cardId: true, userId: true } }),
      await tx.kanbanCardLabel.findMany({ where: { cardId: { in: all } }, select: { cardId: true, labelId: true } }),
      new Map((await tx.kanbanColumn.findMany({ where: { boardId, ...scope, status: "ACTIVE" }, select: { id: true, wipLimit: true } })).map((c) => [c.id, c])),
    ];
    const active = await tx.kanbanCard.findMany({ where: { boardId, ...scope, status: "ACTIVE", columnId: { in: touched } }, select: { id: true, columnId: true, position: true }, orderBy: { position: "asc" } });
    const now = new Date();

    const skipped: CardSetUndoResult["skipped"] = [];
    const go: { trail: CardTrail; contentId: string; back: Place | null }[] = [];
    const inColumn = new Map<string, number>();
    for (const a of active) inColumn.set(a.columnId, (inColumn.get(a.columnId) ?? 0) + 1);
    for (const trail of undo.cards) {
      const card = rows.get(trail.id);
      const contentId = contentOf.get(trail.id) ?? "";
      const content = rows.get(contentId);
      const still =
        card && content && card.boardId === boardId &&
        (trail.archive ? card.status === "ARCHIVED" && iso(card.archivedAt) === trail.archive.archivedAt : card.status === "ACTIVE") &&
        (!trail.move || card.columnId === trail.move.toColumnId) &&
        (!trail.people || sameSet(people.filter((p) => p.cardId === contentId).map((p) => p.userId), trail.people.after)) &&
        (!trail.labels || sameSet(labels.filter((l) => l.cardId === contentId).map((l) => l.labelId), trail.labels.after)) &&
        // เตือนล่วงหน้าผูกกับกำหนดส่ง: คนอื่นตั้งใหม่หลังจากนั้น = ใบนี้ถูกแก้ต่อแล้ว แม้คำสั่งเดิมไม่ได้แตะช่องนั้น (K3g C1)
        (!trail.due || (iso(content.dueAt) === trail.due.after.dueAt && content.reminderMinutesBefore === trail.due.after.reminderMinutesBefore));
      if (!still) {
        skipped.push({ id: trail.id, reason: CHANGED_TH });
        continue;
      }
      let back: Place | null = trail.move?.from ?? null;
      if (trail.archive) {
        // กู้จากคลัง: คอลัมน์เดิมหายไปแล้ว = คอลัมน์แรก (กติกาเดียวกับ `restoreCard`) · ไม่บังคับเพดานงานเช่นกัน
        const home = columns.has(card.columnId) ? card.columnId : boardColumns[0]?.id;
        back = home ? { columnId: home, position: home === card.columnId ? card.position : null, completedAt: iso(card.completedAt) } : null;
        if (!back) {
          skipped.push({ id: trail.id, reason: GONE_COLUMN_TH });
          continue;
        }
      } else if (back) {
        const home = columns.get(back.columnId);
        if (!home) {
          skipped.push({ id: trail.id, reason: GONE_COLUMN_TH });
          continue;
        }
        if (back.columnId !== card.columnId) {
          const n = inColumn.get(home.id) ?? 0;
          if (home.wipLimit !== null && n >= home.wipLimit) {
            skipped.push({ id: trail.id, reason: FULL_COLUMN_TH });
            continue;
          }
          inColumn.set(home.id, n + 1);
          inColumn.set(card.columnId, (inColumn.get(card.columnId) ?? 1) - 1);
        }
      }
      go.push({ trail, contentId, back });
    }

    // ── ที่นั่ง (คอลัมน์ ลำดับ เสร็จ คลัง) ──
    const moving = go.flatMap((g) => (g.back ? [{ id: g.trail.id, back: g.back }] : []));
    const movingIds = new Set(moving.map((m) => m.id));
    const takenOf = new Map<string, string[]>();
    for (const a of active) if (!movingIds.has(a.id) && a.position !== null) takenOf.set(a.columnId, [...(takenOf.get(a.columnId) ?? []), a.position]);
    const seated = moving
      .map((m) => {
        const taken = takenOf.get(m.back.columnId) ?? [];
        takenOf.set(m.back.columnId, taken);
        return { ...m, taken, clash: m.back.position === null || taken.includes(m.back.position) };
      })
      // ใบที่ได้คีย์เดิมคืนลงก่อน — ใบที่ต้องหาที่ใหม่จึงแทรกตรงช่องของมัน ไม่ข้ามเพื่อนในชุดที่เคยอยู่ถัดไป
      .sort((a, b) => Number(a.clash) - Number(b.clash) || ((a.back.position ?? "~") < (b.back.position ?? "~") ? -1 : 1))
      .map(({ id, back, taken }) => ({ id, back, position: placeBack(taken, back.position) }));
    if (seated.length > 0) {
      const values = Prisma.join(seated.map((s) => Prisma.sql`(${s.id}::text, ${s.back.columnId}::text, ${s.position}::text, ${s.back.completedAt}::timestamp)`));
      await tx.$executeRaw`
        UPDATE "KanbanCard" c
           SET "columnId" = v.col, "position" = v.pos, "completedAt" = v.done, "status" = 'ACTIVE', "archivedAt" = NULL, "archivedById" = NULL, "updatedAt" = ${now.toISOString()}::timestamp
          FROM (VALUES ${values}) AS v(id, col, pos, done)
         WHERE c."id" = v.id AND c."tenantId" = ${ctx.tenantId}
      `;
      const dirty = new Set(seated.flatMap((s) => [s.back.columnId, rows.get(s.id)!.columnId]));
      for (const columnId of [...dirty].filter((id) => columns.has(id)).sort()) {
        if ((await maxKeyLength(tx, ctx, columnId)) > KANBAN_LIMITS.positionRebalanceLength) await rebalanceColumnCards(tx, ctx, columnId);
        await renumberCardSortOrder(tx, ctx, columnId);
      }
    }

    // ── เนื้อหา (คน ป้าย กำหนดส่ง) — คนที่ออกจากร้าน/ป้ายที่ถูกลบไประหว่างนั้น ไม่ถูกใส่กลับ ──
    const peopleBack = go.filter((g) => g.trail.people);
    if (peopleBack.length > 0) {
      const wanted = [...new Set(peopleBack.flatMap((g) => g.trail.people!.before))];
      const staff = new Set((await tx.membership.findMany({ where: { tenantId: ctx.tenantId, userId: { in: wanted }, acceptedAt: { not: null } }, select: { userId: true } })).map((m) => m.userId));
      // 🔴 K3v R1 (M1): แตะเฉพาะคนที่ต่าง และคืนเวลามอบหมายเดิม — ใบมอบหมายตอนเช้าของงานซ้ำดูว่า `assignedAt` = เวลาเกิดของการ์ด (`reminders.ts`)
      //    เขียนทับทุกแถวด้วยเวลาที่กดย้อน = ใบเช้าของทุกคนบนการ์ดหาย ทั้งคนที่ไม่ถูกแตะ
      const back = peopleBack.map((g) => ({ cardId: g.contentId, removed: g.trail.people!.removed ?? [], userIds: g.trail.people!.before.filter((u) => staff.has(u)) }));
      await tx.kanbanCardAssignee.deleteMany({ where: { OR: back.map((b) => ({ cardId: b.cardId, userId: { notIn: b.userIds } })) } });
      await tx.kanbanCardAssignee.createMany({
        // ไม่รู้เวลาเดิม (token รุ่นก่อน) = เวลาไล่ห่างกันทีละวินาที คนหลักก่อน (ตัวอ่านเรียงตาม `assignedAt`)
        data: back.flatMap((b) => b.userIds.map((userId, i) => {
          const was = b.removed.find((r) => r.userId === userId);
          return { cardId: b.cardId, userId, tenantId: ctx.tenantId, assignedById: was ? was.assignedById : (ctx.actorUserId ?? null), assignedAt: was ? new Date(was.assignedAt) : new Date(now.getTime() - 60_000 + i * 1000) };
        })),
        skipDuplicates: true, // คนที่ยังอยู่บนการ์ด — แถวเดิมไม่ถูกเขียนทับ
      });
      for (const g of peopleBack) await tx.kanbanCard.update({ where: { id: g.contentId }, data: { assigneeUserId: g.trail.people!.before.find((u) => staff.has(u)) ?? null } });
    }
    const labelsBack = go.filter((g) => g.trail.labels);
    if (labelsBack.length > 0) {
      const alive = await tx.kanbanLabel.findMany({ where: { id: { in: [...new Set(labelsBack.flatMap((g) => g.trail.labels!.before))] }, tenantId: ctx.tenantId }, select: { id: true, name: true, sortOrder: true } });
      await tx.kanbanCardLabel.deleteMany({ where: { cardId: { in: labelsBack.map((g) => g.contentId) } } });
      const of = (g: (typeof labelsBack)[number]) => alive.filter((l) => g.trail.labels!.before.includes(l.id)).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "th"));
      await tx.kanbanCardLabel.createMany({ data: labelsBack.flatMap((g) => of(g).map((l) => ({ cardId: g.contentId, labelId: l.id, tenantId: ctx.tenantId }))) });
      for (const g of labelsBack) await tx.kanbanCard.update({ where: { id: g.contentId }, data: { labels: of(g).map((l) => l.name) } });
    }
    for (const g of go) {
      if (!g.trail.due) continue;
      const { before: b, after } = g.trail.due;
      await tx.kanbanCard.update({ where: { id: g.contentId }, data: { dueAt: b.dueAt ? new Date(b.dueAt) : null, ...(after.reminderMinutesBefore !== b.reminderMinutesBefore ? { reminderMinutesBefore: b.reminderMinutesBefore } : {}), reminderSentAt: b.reminderSentAt ? new Date(b.reminderSentAt) : null } });
    }

    // ── ประวัติ + เหตุการณ์ — ชนิดเดียวกับการทำด้วยมือ ──
    const history: LogActivityInput[] = [];
    const events: Parameters<typeof emitOutboxMany>[1] = [];
    for (const { trail, contentId, back } of go) {
      const card = rows.get(trail.id)!;
      const seat = { tenantId: ctx.tenantId, boardId, cardId: trail.id, actorUserId: ctx.actorUserId ?? null };
      const content = { ...seat, boardId: rows.get(contentId)!.boardId, cardId: contentId };
      if (trail.archive) history.push({ ...seat, type: "CARD_RESTORED", data: { columnId: back!.columnId, undo: true } });
      else if (back && back.columnId !== card.columnId) {
        history.push({ ...seat, type: "CARD_MOVED", data: { fromColumnId: card.columnId, toColumnId: back.columnId, undo: true } });
        events.push({ ...scope, unitId: board.unitId, type: "kanban.card.moved", idempotencyKey: `kanban.card.moved#${card.id}#${now.getTime()}`, payload: { cardId: card.id, boardId, fromColumnId: card.columnId, toColumnId: back.columnId, cardNo: card.cardNo, title: card.title } });
      }
      const diff = (d: { before: string[]; after: string[] }) => ({ added: d.before.filter((x) => !d.after.includes(x)), removed: d.after.filter((x) => !d.before.includes(x)) });
      if (trail.people) {
        const d = diff(trail.people);
        if (d.added.length) history.push({ ...content, type: "CARD_ASSIGNED", data: { userIds: d.added, undo: true } });
        if (d.removed.length) history.push({ ...content, type: "CARD_UNASSIGNED", data: { userIds: d.removed, undo: true } });
      }
      if (trail.labels) {
        const d = diff(trail.labels);
        if (d.added.length) history.push({ ...content, type: "CARD_LABELED", data: { labelIds: d.added, undo: true } });
        if (d.removed.length) history.push({ ...content, type: "CARD_UNLABELED", data: { labelIds: d.removed, undo: true } });
      }
      if (trail.due) history.push({ ...content, type: "CARD_DUE_SET", data: { dueAt: trail.due.before.dueAt, undo: true } });
    }
    await logActivities(tx, history);
    await emitOutboxMany(tx, events);
    return { restored: go.map((g) => g.trail.id), skipped, boards: [...new Set([boardId, ...go.map((g) => rows.get(g.contentId)!.boardId)])] };
  }, UNDO_TX);

  if (done.restored.length > 0) for (const id of done.boards) await publishBoardSignal(ctx, id, boardSignal({ type: "card.updated", boardId: id }));
  return { restored: done.restored, skipped: done.skipped };
}
