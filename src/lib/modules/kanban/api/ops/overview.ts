// ops/overview.ts — อ่านข้ามบอร์ด: ภาพรวม (K3.8) · ปฏิทินงาน (K2.12) — เปิดผ่าน REST ใน K2b
//
// 🔴 ทั้งสองตัวกรองบอร์ดด้วย `visibleBoardsWhere(actor)` ใน service แล้ว ⇒ id ของบอร์ดที่มองไม่เห็น/ร้านอื่น/ไม่มีจริง
//    ในช่อง `board` ถูกข้ามเหมือนกันหมด (ผลลัพธ์เดียวกันทุกกรณี — ไม่บอกว่าบอร์ดลับมีอยู่)

import { z } from "zod";
import { crossBoardTotals, listCrossBoard } from "../../overview";
import { calendarMonthWindow, listSystemCalendar } from "../../system-calendar";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import type { ApiOpTool } from "@/lib/api/op";
import { defineKanbanOp, type ApiOp } from "../op";
import { viaAssistant } from "../viewer-can";

/** ชั้น 1 (K3f) — วิธีเปิด: หัวไฟล์ `ops/misc.ts` */
export const OVERVIEW_TOOL: ApiOpTool = { name: "kanban_overview", hint: "Use this to answer what is open or overdue across all boards, for everyone or for one person. For one board use kanban_board_summary." };

const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 366;

/** รายชื่อบอร์ดคั่นด้วย "," — รูปเดียวกับ `?board=` ของหน้าเว็บ */
const boardListInput = z.string().max(4000).optional().describe("Comma-separated board ids. Omit for every board the caller can see. Ids the caller cannot see are ignored.");
const boardIdsOf = (raw: string | undefined): string[] => (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const overview = defineKanbanOp({
  id: "overview",
  method: "GET",
  path: "/overview",
  kind: "read",
  action: "kanban.board.read",
  summary: "Open cards of every board the caller can see in one table, with filters, grouping, sorting and paging, plus four totals (open, overdue, due today, due this week). `totals` always cover every visible board and ignore the filters; `filteredTotals` are the same four numbers for the cards that match the filters, across all pages. Completed cards and mirrors are not included. Called as a tool, cards the system opened from HR (leave, employment, HR approvals) are left out of the rows and of every number (`hrCardsExcluded: true`).",
  label: "ภาพรวมข้ามบอร์ด",
  // tool: OVERVIEW_TOOL,
  input: z
    .object({
      board: boardListInput,
      assignee: z.string().max(80).optional().describe("User id, `me` or `none` (unassigned cards)."),
      label: z.string().max(80).optional().describe("Label name (matched across boards), or `none`."),
      due: z.enum(["overdue", "today", "week", "none"]).optional().describe("Due bucket."),
      status: z.enum(["open", "done"]).optional().describe("The overview only holds open cards, so done returns no rows."),
      q: z.string().max(200).optional().describe("Free text on the card title."),
      column: z.string().max(40).optional().describe("Column id."),
      group: z.enum(["board", "assignee", "due"]).optional().describe("Adds `groups` with the card ids of each group, across all pages."),
      sort: z.enum(["due", "created", "updated", "position"]).optional().describe("Default position (board order, then column, then card). created currently sorts by last update, as in the app."),
      page: z.coerce.number().int().min(1).optional().describe("Page number. Default 1."),
      pageSize: z.coerce.number().int().min(1).max(200).optional().describe("Rows per page. Default 50."),
    })
    .strict(),
  test: "NK2B-4.S1",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    const self = kanbanActorOf(actor);
    const now = new Date();
    const board = boardIdsOf(input.board);
    // K3g C3: ทางเครื่องมือ op ไม่รู้ว่าแอปที่เชื่อมได้รับอนุญาตดูงานบุคคลไหม ⇒ ตัดการ์ดงานบุคคลออกเสมอ แล้วบอกตรง ๆ (ค่าคงที่ — ไม่ขึ้นกับว่ามีจริงไหม)
    const withoutHr = viaAssistant(actor);
    const [data, totals] = await Promise.all([
      listCrossBoard(ctx, self, {
        now,
        withoutHr,
        filters: {
          ...(input.assignee ? { assignee: input.assignee } : {}),
          ...(input.label ? { label: input.label } : {}),
          ...(input.due ? { due: input.due } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.q ? { q: input.q } : {}),
          ...(input.column ? { column: input.column } : {}),
          ...(board.length > 0 ? { board } : {}),
        },
        ...(input.group ? { group: input.group } : {}),
        ...(input.sort ? { sort: input.sort } : {}),
        ...(input.page ? { page: input.page } : {}),
        ...(input.pageSize ? { pageSize: input.pageSize } : {}),
      }),
      crossBoardTotals(ctx, self, { now, withoutHr }),
    ]);
    return { ...data, totals, ...(withoutHr ? { hrCardsExcluded: true } : {}) };
  },
});

const isoDateTime = z.iso.datetime({ offset: true });

const calendar = defineKanbanOp({
  id: "calendar",
  method: "GET",
  path: "/calendar",
  kind: "read",
  action: "kanban.board.read",
  summary: "Cards with a due date on every board the caller can see, grouped by Thai calendar day. Send month (the window is that month plus 6 days on each side, as in the app) or from and to (both inclusive, at most 366 days). Default: the current month.",
  label: "ปฏิทินงานรวมทุกบอร์ด",
  input: z
    .object({
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().describe("YYYY-MM in Thai time."),
      from: isoDateTime.optional().describe("Start of the window (inclusive). Needs `to`."),
      to: isoDateTime.optional().describe("End of the window (inclusive). Needs `from`."),
      board: boardListInput,
    })
    .strict()
    .refine((v) => (v.from === undefined) === (v.to === undefined), "Send from and to together.")
    .refine((v) => !(v.month && v.from), "Send month, or from and to, not both.")
    .refine((v) => {
      if (!v.from || !v.to) return true;
      const span = Date.parse(v.to) - Date.parse(v.from);
      return span >= 0 && span <= MAX_RANGE_DAYS * DAY_MS;
    }, `to must be after from, and at most ${MAX_RANGE_DAYS} days later.`),
  test: "NK2B-5.S1",
  async handler({ actor, input }) {
    const now = new Date();
    const range = input.from && input.to ? { from: new Date(input.from), to: new Date(input.to) } : calendarMonthWindow(input.month, now);
    const boardIds = boardIdsOf(input.board);
    return listSystemCalendar(kanbanCtxOf(actor), kanbanActorOf(actor), { ...range, now, ...(boardIds.length > 0 ? { boardIds } : {}) });
  },
});

export const OVERVIEW_OPS: ApiOp[] = [overview, calendar];
