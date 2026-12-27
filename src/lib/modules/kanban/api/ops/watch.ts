// ops/watch.ts — op ของ "ติดตามการ์ด/คอลัมน์/บอร์ด" (K2.11 · การ์ดเปิดผ่าน REST ใน K2.12 · บอร์ด/คอลัมน์/รายการใน K2a)
//
// 🔴 `watch.ts#requireTargetBoard` ตรวจ VIEWER ของบอร์ดที่เป้าหมายสังกัดเองแล้ว (มองไม่เห็น = 404) ⇒
//    ไม่ต้อง `assertCardRole` ซ้ำที่นี่ · ซ้ำ/เลิกติดตามซ้ำ = เงียบ (idempotent ตามสัญญา K2.11)

import { myWatched, unwatch, watch } from "../../watch";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { hideNotFound } from "../guards";
import type { ApiOpTool } from "@/lib/api/op";
import { defineKanbanOp, type ApiOp } from "../op";

// 🔴 K3d: `// tool:` = เครื่องมือที่เตรียมไว้ให้ฐานเปิด — วิธีเปิด: หัวไฟล์ `ops/misc.ts` · ตารางรวม K3d-notes.md
/** ชั้น 2 ทั้งสี่ — ของส่วนตัวของผู้เชื่อมต่อ */
export const CARD_WATCH_TOOL: ApiOpTool = { name: "kanban_watch_card", hint: "Use this when someone wants to be told about changes on a task that is not theirs, including its due date reminders." };
export const CARD_UNWATCH_TOOL: ApiOpTool = { name: "kanban_unwatch_card", hint: "Use this when someone no longer wants notifications about a task." };
export const BOARD_WATCH_TOOL: ApiOpTool = { name: "kanban_watch_board", hint: "Use this when someone wants to be told about new comments and about tasks moved or archived on a board. It does not send due date reminders or add these tasks to the summary e-mail: for those watch the card itself." };
export const BOARD_UNWATCH_TOOL: ApiOpTool = { name: "kanban_unwatch_board", hint: "Use this when someone no longer wants notifications about a whole board." };

const cardsWatch = defineKanbanOp({
  id: "cards.watch",
  method: "PUT",
  path: "/cards/{id}/watch",
  kind: "write",
  action: "kanban.board.read",
  summary: "Start watching a card: get notified of new comments, moves and archiving, and get its due date reminders, even when not assigned to it. On a mirrored card that means moves and archiving of the mirror and the due date reminders of the task, not new comments. Watching again is a no-op.",
  label: "ติดตามการ์ด",
  // tool: CARD_WATCH_TOOL,
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await watch(ctx, kanbanActorOf(actor), { targetType: "CARD", targetId: params.id! });
    return { ok: true, cardId: params.id!, watching: true };
  },
});

const cardsUnwatch = defineKanbanOp({
  id: "cards.unwatch",
  method: "DELETE",
  path: "/cards/{id}/watch",
  kind: "write",
  action: "kanban.board.read",
  summary: "Stop watching a card. Unwatching a card that was not watched is a no-op.",
  label: "เลิกติดตามการ์ด",
  // tool: CARD_UNWATCH_TOOL,
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await hideNotFound("ไม่พบการ์ดนี้", () => unwatch(ctx, kanbanActorOf(actor), { targetType: "CARD", targetId: params.id! }));
    return { ok: true, cardId: params.id!, watching: false };
  },
});

const boardsWatch = defineKanbanOp({
  id: "boards.watch",
  method: "PUT",
  path: "/boards/{id}/watch",
  kind: "write",
  action: "kanban.board.read",
  summary: "Start watching a board: get notified of new comments, moves and archiving of every card in it. Due date reminders are not included, and these cards are not in the work summary e-mail either: both go to the people responsible for a card and to those who watch that card itself. Watching again is a no-op.",
  label: "ติดตามบอร์ด",
  // tool: BOARD_WATCH_TOOL,
  test: "NK2A-5.S1",
  async handler({ actor, params }) {
    await hideNotFound("ไม่พบบอร์ดนี้", () => watch(kanbanCtxOf(actor), kanbanActorOf(actor), { targetType: "BOARD", targetId: params.id! }));
    return { ok: true, boardId: params.id!, watching: true };
  },
});

const boardsUnwatch = defineKanbanOp({
  id: "boards.unwatch",
  method: "DELETE",
  path: "/boards/{id}/watch",
  kind: "write",
  action: "kanban.board.read",
  summary: "Stop watching a board. Unwatching a board that was not watched is a no-op.",
  label: "เลิกติดตามบอร์ด",
  // tool: BOARD_UNWATCH_TOOL,
  test: "NK2A-5.S1",
  async handler({ actor, params }) {
    await hideNotFound("ไม่พบบอร์ดนี้", () => unwatch(kanbanCtxOf(actor), kanbanActorOf(actor), { targetType: "BOARD", targetId: params.id! }));
    return { ok: true, boardId: params.id!, watching: false };
  },
});

const columnsWatch = defineKanbanOp({
  id: "columns.watch",
  method: "PUT",
  path: "/columns/{id}/watch",
  kind: "write",
  action: "kanban.board.read",
  summary: "Start watching a column: get notified of new comments, moves and archiving of every card in it. Due date reminders are not included, and these cards are not in the work summary e-mail either: both go to the people responsible for a card and to those who watch that card itself. Watching again is a no-op.",
  label: "ติดตามคอลัมน์",
  test: "NK2A-6.S1",
  async handler({ actor, params }) {
    await hideNotFound("ไม่พบคอลัมน์นี้", () => watch(kanbanCtxOf(actor), kanbanActorOf(actor), { targetType: "COLUMN", targetId: params.id! }));
    return { ok: true, columnId: params.id!, watching: true };
  },
});

const columnsUnwatch = defineKanbanOp({
  id: "columns.unwatch",
  method: "DELETE",
  path: "/columns/{id}/watch",
  kind: "write",
  action: "kanban.board.read",
  summary: "Stop watching a column. Unwatching a column that was not watched is a no-op.",
  label: "เลิกติดตามคอลัมน์",
  test: "NK2A-6.S1",
  async handler({ actor, params }) {
    await hideNotFound("ไม่พบคอลัมน์นี้", () => unwatch(kanbanCtxOf(actor), kanbanActorOf(actor), { targetType: "COLUMN", targetId: params.id! }));
    return { ok: true, columnId: params.id!, watching: false };
  },
});

const watchingList = defineKanbanOp({
  id: "watching.list",
  method: "GET",
  path: "/watching",
  kind: "read",
  action: "kanban.board.read",
  summary: "Open cards the calling user watches (directly, or through a column or a board) without being assigned to them, by due date. At most 100. Cards on boards the user can no longer see are left out.",
  label: "การ์ดที่ฉันติดตาม",
  test: "NK2A-7.S1",
  async handler({ actor }) {
    return myWatched(kanbanCtxOf(actor), kanbanActorOf(actor));
  },
});

export const WATCH_OPS: ApiOp[] = [cardsWatch, cardsUnwatch, boardsWatch, boardsUnwatch, columnsWatch, columnsUnwatch, watchingList];
