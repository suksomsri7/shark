// search.ts — ค้นหาข้ามบอร์ด (K1.11 · พิมพ์เขียว 13-kanban-v2 §11.8/§11.9 · สัญญา ledger/KANBAN-RUN.md §K1.11)
//
// 🔴 ไฟล์นี้แตะ prisma โดยตรง (`searchCards`) ⇒ **server-only** — ห้ามมี client component ใด import
//    จากไฟล์นี้เด็ดขาด (ตอน build production เจอจริง: Turbopack ลากทั้งไฟล์ที่ import prisma เข้าบันเดิล
//    ฝั่ง browser ทันทีที่ client component import ชื่อใดก็ได้จากไฟล์เดียวกัน แม้ prisma จะถูกใช้ใน
//    ฟังก์ชันอื่นที่ฝั่ง client ไม่เคยเรียกก็ตาม) — ตรรกะที่ client ต้องใช้ร่วม (`parseSearchQuery`
//    `filterBoardCards` `hasAnyFilter` ฯลฯ) ย้ายไปอยู่ `filters.ts` (บริสุทธิ์ ไม่แตะ prisma) แล้ว
//    re-export ออกจากที่นี่ทั้งหมด — `BoardView.tsx`/`FilterBar.tsx`/`SearchPalette.tsx` (client)
//    ต้อง import จาก `@/lib/modules/kanban/filters` เท่านั้น ห้าม import จาก `./search` โดยเด็ดขาด
import { prisma } from "./db";
import type { Prisma } from "@prisma/client";
import { visibleBoardsWhere } from "./access";
import { exceptCards, hrCardIds, TOOL_ROWS } from "./hr-cards";
import { bkkDayStartMs, dayIndexOf, BKK_OFFSET_MS } from "./filters";
import type { BoardFilters, DueBucket, SearchCardDto, SearchCardsResult } from "./filters";
import type { KanbanActor, KanbanCtx } from "./types";

// ── re-export ตรรกะบริสุทธิ์ให้ oracle/actions เรียกจากที่เดียว (`@/lib/modules/kanban/search`) ──
// (client component ห้าม import ผ่านที่นี่ — ดูหมายเหตุหัวไฟล์ — ใช้ `./filters` ตรง ๆ แทน)
// 🔴 Prisma `contains` ไม่ escape wildcard ของ LIKE — พิมพ์ "%" หรือ "_" แล้วเจอทุกใบ (Fable probe K1.11) → escape เอง
const likeSafe = (s: string): string => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export {
  parseSearchQuery,
  filterBoardCards,
  hasAnyFilter,
  boardFiltersFromParams,
  dueBucketOf,
} from "./filters";
export type {
  BoardFilters,
  DueBucket,
  CardStatus,
  FilterableCard,
  SearchCardDto,
  SearchLabelDto,
  SearchAssigneeDto,
  SearchCardsResult,
} from "./filters";
import { personName } from "./people";

/** ตำแหน่งของแถวสุดท้าย — `due`/`done` มีเฉพาะการเรียงตามกำหนดส่ง (K3d) · cursor ของอีกแบบ = เริ่มหน้าแรก (เหมือน cursor เพี้ยน) */
type SearchPos = { createdAt: Date; id: string; due?: Date | null; done?: Date | null };

function encodeCursor(row: SearchPos, byDue: boolean): string {
  const due = byDue ? { d: row.due?.toISOString() ?? null, x: row.done?.toISOString() ?? null } : {};
  return Buffer.from(JSON.stringify({ c: row.createdAt.toISOString(), i: row.id, ...due })).toString("base64");
}

function decodeCursor(cursor: string, byDue: boolean): SearchPos | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64").toString("utf8")) as { c?: unknown; i?: unknown; d?: unknown; x?: unknown };
    if (typeof parsed.c !== "string" || typeof parsed.i !== "string") return null;
    const d = new Date(parsed.c);
    if (Number.isNaN(d.getTime())) return null;
    if (byDue !== (parsed.d !== undefined)) return null;
    if (byDue) {
      const [due, done] = [parsed.d, parsed.x].map((v) => (typeof v === "string" ? new Date(v) : null));
      if ([due, done].some((v) => v && Number.isNaN(v.getTime()))) return null;
      return { createdAt: d, id: parsed.i, due, done };
    }
    return { createdAt: d, id: parsed.i };
  } catch {
    return null;
  }
}

/** ลำดับ "ใกล้กำหนดก่อน" (K3d): ยังไม่เสร็จตามกำหนดส่ง (เลยกำหนดมาก่อน · ไม่กำหนดวันท้าย) แล้วค่อยงานที่เสร็จ ล่าสุดก่อน */
const DUE_ORDER = [
  { completedAt: { sort: "desc", nulls: "first" } },
  { dueAt: { sort: "asc", nulls: "last" } },
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.KanbanCardOrderByWithRelationInput[];

/** แถวที่อยู่หลัง `p` ตาม `DUE_ORDER` */
function afterByDue(p: SearchPos): Prisma.KanbanCardWhereInput {
  const tie: Prisma.KanbanCardWhereInput = { OR: [{ createdAt: { gt: p.createdAt } }, { createdAt: p.createdAt, id: { gt: p.id } }] };
  const sameDone = { completedAt: p.done ?? null };
  const laterDue: Prisma.KanbanCardWhereInput = p.due
    ? { OR: [{ dueAt: { gt: p.due } }, { dueAt: null }, { AND: [{ dueAt: p.due }, tie] }] }
    : { AND: [{ dueAt: null }, tie] };
  return { OR: [p.done ? { completedAt: { lt: p.done } } : { completedAt: { not: null } }, { AND: [sameDone, laterDue] }] };
}

/** ช่วง `dueAt` ของแต่ละบั๊กเก็ต แปลงเป็น Prisma where — คู่กับตรรกะ `dueBucketOf` (`filters.ts`) ให้ผลตรงกันเป๊ะ */
function dueRangeWhere(due: SearchDue | undefined, nowMs: number): Prisma.KanbanCardWhereInput {
  if (!due) return {};
  // K3d: สัปดาห์นี้รวมวันนี้ = สองบั๊กเก็ตเดิมรวมกัน (ค่าเดิม `week` ไม่รวมวันนี้ — หน้าเว็บใช้อยู่ ห้ามเปลี่ยน)
  if (due === "this_week") return { OR: [dueRangeWhere("today", nowMs), dueRangeWhere("week", nowMs)] };
  if (due === "none") return { dueAt: null };

  const nowDate = new Date(nowMs);
  const nowDay = dayIndexOf(nowMs);
  const todayStart = new Date(bkkDayStartMs(nowDay));
  const todayEnd = new Date(bkkDayStartMs(nowDay + 1));

  if (due === "overdue") return { completedAt: null, dueAt: { lt: nowDate, not: null } };

  if (due === "today") {
    return {
      AND: [
        { dueAt: { gte: todayStart, lt: todayEnd } },
        { OR: [{ completedAt: { not: null } }, { dueAt: { gte: nowDate } }] },
      ],
    };
  }

  // week — วันในอนาคตของสัปดาห์นี้เท่านั้น (วันนี้แยกไปบั๊กเก็ต "today" แล้ว)
  const nowWeekday = new Date(nowMs + BKK_OFFSET_MS).getUTCDay();
  const mondayOffset = (nowWeekday + 6) % 7;
  const weekEndDay = nowDay - mondayOffset + 6;
  const weekEnd = new Date(bkkDayStartMs(weekEndDay + 1));
  return { dueAt: { gte: todayEnd, lt: weekEnd } };
}

/** ตัวกรองของการค้น = ของหน้าจอ + ของที่มีเฉพาะ op `search` (K3d) */
type SearchDue = DueBucket | "this_week";
export type SearchCardsInput = Omit<BoardFilters, "due"> & { due?: SearchDue; boardId?: string; sort?: "created" | "due"; take?: number; cursor?: string | null; /** ทางเครื่องมือ (K3h): ดู `hr-cards.ts` */ hrApart?: boolean };

/**
 * ค้นหาการ์ดข้ามทุกบอร์ดที่ `actor` มองเห็น (`visibleBoardsWhere`) — ไม่มี `now` ให้ส่งเข้ามาเพราะ
 * เป็นคิวรีสด (ใช้เวลาปัจจุบันจริงเสมอ ต่างจาก `filterBoardCards` ที่ oracle ต้องตรึงเวลาได้)
 */
export async function searchCards(
  ctx: KanbanCtx,
  actor: KanbanActor,
  filters: SearchCardsInput,
): Promise<SearchCardsResult & { hrItems?: SearchCardDto[] }> {
  const take = Math.min(Math.max(filters.take ?? 20, 1), 100);
  const nowMs = Date.now();

  const boards = await prisma.kanbanBoard.findMany({
    where: {
      AND: [
        { tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE" },
        visibleBoardsWhere(actor),
        ...(filters.boardId ? [{ id: filters.boardId }] : []), // มองไม่เห็น/ไม่มีจริง/อยู่ในคลัง = ผลว่างเหมือนกัน
        ...(filters.board ? [{ name: { contains: likeSafe(filters.board), mode: "insensitive" as const } }] : []),
      ],
    },
    select: { id: true },
  });
  if (boards.length === 0) return { items: [], total: 0, ...(filters.hrApart ? { hrItems: [] } : {}) };
  const boardIds = boards.map((b) => b.id);

  let assigneeWhere: Prisma.KanbanCardWhereInput = {};
  if (filters.assignee) {
    const target = filters.assignee === "me" ? actor.userId : filters.assignee;
    assigneeWhere = { OR: [{ assigneeUserId: target }, { assignees: { some: { userId: target } } }] };
  }

  const dueWhere = dueRangeWhere(filters.due, nowMs);
  const statusWhereClause: Prisma.KanbanCardWhereInput =
    filters.status === "done" ? { completedAt: { not: null } } : filters.status === "open" ? { completedAt: null } : {};
  const labelWhereClause: Prisma.KanbanCardWhereInput = filters.label
    ? { cardLabels: { some: { label: { name: filters.label } } } }
    : {};
  const qText = filters.q?.trim();
  const qWhereClause: Prisma.KanbanCardWhereInput = qText
    ? {
        OR: [
          { title: { contains: likeSafe(qText), mode: "insensitive" } },
          { description: { contains: likeSafe(qText), mode: "insensitive" } },
          { cardLabels: { some: { label: { name: { contains: likeSafe(qText), mode: "insensitive" } } } } },
        ],
      }
    : {};

  const baseWhere: Prisma.KanbanCardWhereInput = {
    AND: [
      { tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE", boardId: { in: boardIds } },
      assigneeWhere,
      dueWhere,
      statusWhereClause,
      labelWhereClause,
      qWhereClause,
    ],
  };

  const byDue = filters.sort === "due";
  const cursor = filters.cursor ? decodeCursor(filters.cursor, byDue) : null;
  const cursorWhere: Prisma.KanbanCardWhereInput = cursor && byDue ? afterByDue(cursor) : cursor
    ? { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] }
    : {};

  // K3h: หน้า/cursor/ยอด เดินบนการ์ดทั่วไปล้วน ๆ · การ์ดงานบุคคลที่ตรงคำค้นอยู่แยก เฉพาะหน้าแรก
  const hr = filters.hrApart ? await hrCardIds(ctx, boardIds) : new Set<string>();
  const plainWhere: Prisma.KanbanCardWhereInput = { AND: [baseWhere, exceptCards(hr)] };
  const rowsOf = (where: Prisma.KanbanCardWhereInput, n: number) =>
    prisma.kanbanCard.findMany({
      where,
      orderBy: byDue ? DUE_ORDER : [{ createdAt: "asc" }, { id: "asc" }],
      take: n,
      include: {
        board: { select: { name: true } },
        column: { select: { name: true } },
        cardLabels: { include: { label: { select: { name: true, color: true } } } },
        assignees: { select: { userId: true } },
      },
    });
  const [total, rows, hrRows] = await Promise.all([
    prisma.kanbanCard.count({ where: plainWhere }),
    rowsOf({ AND: [plainWhere, cursorWhere] }, take + 1),
    hr.size > 0 && !cursor ? rowsOf({ AND: [baseWhere, { id: { in: [...hr] } }] }, TOOL_ROWS) : [],
  ]);

  const page = rows.slice(0, take);
  const last = page.at(-1);
  const assigneeIds = Array.from(new Set([...page, ...hrRows].flatMap((r) => r.assignees.map((a) => a.userId))));
  const users = assigneeIds.length
    ? await prisma.user.findMany({ where: { id: { in: assigneeIds } }, select: { id: true, name: true } })
    : [];
  const nameOf = new Map(users.map((u) => [u.id, personName(u.id, u.name)]));

  const dto = (r: (typeof rows)[number]): SearchCardDto => ({
    id: r.id,
    cardNo: r.cardNo,
    title: r.title,
    boardId: r.boardId,
    boardName: r.board.name,
    columnName: r.column.name,
    dueAt: r.dueAt ? r.dueAt.toISOString() : null,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    labels: r.cardLabels.map((cl) => ({ name: cl.label.name, color: cl.label.color })),
    assignees: r.assignees.map((a) => ({ userId: a.userId, name: nameOf.get(a.userId) ?? a.userId })),
  });

  return {
    items: page.map(dto),
    ...(filters.hrApart ? { hrItems: hrRows.map(dto) } : {}),
    ...(last && rows.length > take ? { nextCursor: encodeCursor({ createdAt: last.createdAt, id: last.id, due: last.dueAt, done: last.completedAt }, byDue) } : {}),
    total,
  };
}
