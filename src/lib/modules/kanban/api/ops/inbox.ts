// ops/inbox.ts — op ของ "กล่องงานเข้าส่วนตัว" (K2.8 · เปิดผ่าน REST ใน K2.12)
//
// 🔴 กล่องงานเข้าเป็นของ**คนเดียว** เสมอ (แม้เจ้าของร้านก็ดูของคนอื่นไม่ได้ — สัญญา K2.8) ⇒ ทุก op ที่นี่
//    ทำงานกับกล่องของ "ผู้ใช้ที่คีย์นี้ผูกไว้" เท่านั้น (`ctx.actorUserId` — คีย์ที่ไม่รู้ว่าใครสร้างจะถูก
//    ปฏิเสธโดย `inbox.ts#requireActor` เอง ด้วยข้อความไทยเดียวกับหน้าจอ)
// 🔴 `inbox.ts` ตรวจสิทธิ์เองครบแล้ว (ความเป็นเจ้าของ + บทบาทของคอลัมน์ปลายทางตอนส่งเข้าบอร์ด) ⇒ ไม่ต้อง
//    `assertBoardRole`/`assertColumnRole` ซ้ำที่นี่

import { z } from "zod";
import type { ApiOpTool } from "@/lib/api/op";
import { ApiError } from "@/lib/api/respond";
import { assertAssignable } from "../../cards";
import { dismiss, listInbox, moveToBoard, quickAdd, reopenInboxItem } from "../../inbox";
import { kanbanCtxOf } from "../actor";
import { assertKeyScope, boardOpenOrRetry } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";

// K3f: เตรียมไว้ให้ฐานเปิด — วิธีเปิด: หัวไฟล์ `ops/misc.ts`
/** ชั้น 1 — ของผู้เชื่อมต่อเอง */
export const INBOX_LIST_TOOL: ApiOpTool = { name: "kanban_list_inbox", hint: "Use this to see what the person jotted down and has not sorted onto a board yet." };
/** ชั้น 2 แต่เป็นข้อเสนอเสมอ (K3g) — ย้อนได้ครึ่งเดียว และโน้ตส่วนตัวไปอยู่บนบอร์ดที่ทีมเห็น */
export const INBOX_MOVE_TOOL: ApiOpTool = { name: "kanban_inbox_to_board", hint: "Use this to turn an inbox item into a task on a board." };
/** ชั้น 2 */
export const INBOX_DISMISS_TOOL: ApiOpTool = { name: "kanban_inbox_dismiss", hint: "Use this when an inbox item is not needed. kanban_inbox_reopen brings it back." };

const inboxList = defineKanbanOp({
  id: "inbox.list",
  method: "GET",
  path: "/inbox",
  kind: "read",
  action: "kanban.board.read",
  summary: "Open items of the task inbox belonging to the user this key was created by, newest first.",
  label: "รายการกล่องงานเข้า",
  // tool: INBOX_LIST_TOOL,
  test: "K2.12-S3.1",
  async handler({ actor }) {
    const ctx = kanbanCtxOf(actor);
    return listInbox(ctx, ctx.actorUserId ?? "");
  },
});

const inboxQuickAddInput = z
  .object({
    title: z.string().trim().min(1).max(300).describe("What has to be done. Jotted down for later, not yet placed on any board."),
    note: z.string().max(5000).optional().describe("Details, plain text. Becomes the description of the card when the item is moved to a board."),
  })
  .strict();

const inboxQuickAdd = defineKanbanOp({
  id: "inbox.quickAdd",
  method: "POST",
  path: "/inbox",
  kind: "write",
  action: "kanban.card.create",
  summary: "Jot a task into the personal inbox of the user this key was created by, to be sorted onto a board later.",
  label: "จดงานเข้ากล่องงานเข้า",
  tool: { name: "kanban_inbox_add", hint: "Use this when the shop owner mentions something to do but does not say which board or column it belongs on yet." },
  input: inboxQuickAddInput,
  test: "K2.12-S3.1",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    return quickAdd(ctx, { title: input.title, note: input.note ?? null });
  },
});

const inboxMoveInput = z
  .object({
    boardId: z.string().min(1).max(40).describe("Board the inbox item becomes a card on."),
    columnId: z.string().min(1).max(40).describe("Column of that board the card starts in."),
    dueAt: z.iso.datetime({ offset: true }).nullable().optional().describe("Due date and time, ISO-8601 UTC."),
    assigneeUserIds: z.array(z.string().min(1).max(40)).max(20).optional().describe("Extra people to assign, on top of the user this key was created by (who owns the inbox item). Everyone must be a member of this shop, otherwise 422 and the item stays in the inbox."),
  })
  .strict();

const inboxMove = defineKanbanOp({
  id: "inbox.move",
  method: "POST",
  path: "/inbox/{id}/move",
  kind: "write",
  action: "kanban.card.create",
  summary: "Turn an inbox item into a real card on a board and close the inbox item. 409 when the board is archived; the item stays in the inbox.",
  label: "ส่งเข้าบอร์ด",
  // tool: INBOX_MOVE_TOOL,
  input: inboxMoveInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    // service มอบหมาย **หลัง** สร้างการ์ดและปิดรายการ ⇒ ตรวจทั้งชุดก่อน (เจ้าของรายการถูกใส่เป็นผู้รับผิดชอบด้วยเสมอ)
    if (input.assigneeUserIds?.length) await assertAssignable(ctx, [...(ctx.actorUserId ? [ctx.actorUserId] : []), ...input.assigneeUserIds]);
    return boardOpenOrRetry(() => moveToBoard(ctx, {
      itemId: params.id!,
      boardId: input.boardId,
      columnId: input.columnId,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      ...(input.assigneeUserIds ? { assigneeUserIds: input.assigneeUserIds } : {}),
    }));
  },
});

const inboxDismiss = defineKanbanOp({
  id: "inbox.dismiss",
  method: "POST",
  path: "/inbox/{id}/dismiss",
  kind: "write",
  action: "kanban.board.read",
  summary: "Close an inbox item without making a card. Only the owner of the inbox can do this, and only while the item is open; anything else is 404. A key also needs the scope kanban.card.create, and POST /inbox/{id}/reopen brings the item back.",
  label: "ไม่เอาแล้ว (ปิดรายการในกล่องงานเข้า)",
  // tool: INBOX_DISMISS_TOOL,
  test: "NK2A-15.S1",
  async handler({ actor, params }) {
    assertKeyScope(actor, inboxQuickAdd.action); // คนเท่าเว็บ · คีย์อ่านอย่างเดียวต้องไม่ปิดงานที่รอทำ
    await dismiss(kanbanCtxOf(actor), params.id!);
    return { ok: true, itemId: params.id!, status: "DISMISSED" };
  },
});

/** เครื่องมือของเลขา/MCP (K3b) — ชั้นความเสี่ยง 2: คู่ย้อนกลับของ `inbox.dismiss` */
export const INBOX_REOPEN_TOOL: ApiOpTool = { name: "kanban_inbox_reopen", hint: "Use this to bring back an inbox item that was dismissed by mistake." };

const inboxReopen = defineKanbanOp({
  id: "inbox.reopen",
  method: "POST",
  path: "/inbox/{id}/reopen",
  kind: "write",
  action: "kanban.board.read",
  summary: "Bring a dismissed inbox item back. Only the owner of the inbox can do this; anything else is 404. An item that is already open is returned as it is; one that became a card is 409. A key also needs the scope kanban.card.create.",
  label: "เปิดรายการในกล่องงานเข้าคืน",
  // 🔴 เปิดเครื่องมือ = เอา `//` หน้าบรรทัดล่างออก **พร้อมกับ** เติม "kanban_inbox_reopen" ในสกิล `tasks` ของ `src/lib/ai/skills.ts` (ไฟล์กลางของฐาน)
  // tool: INBOX_REOPEN_TOOL,
  test: "NK3B-6.1",
  async handler({ actor, params }) {
    assertKeyScope(actor, inboxQuickAdd.action); // เท่า `inbox.dismiss`
    const item = await reopenInboxItem(kanbanCtxOf(actor), params.id!);
    if (!item) throw new ApiError(409, "state_conflict", "รายการนี้ถูกส่งเข้าบอร์ดเป็นการ์ดไปแล้ว — เปิดคืนไม่ได้", "This item already became a card.");
    return { ok: true, itemId: item.id, status: item.status, item };
  },
});

export const INBOX_OPS: ApiOp[] = [inboxList, inboxQuickAdd, inboxMove, inboxDismiss, inboxReopen];
