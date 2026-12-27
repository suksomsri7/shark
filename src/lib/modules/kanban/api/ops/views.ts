// ops/views.ts — op ของ "มุมมองที่บันทึกไว้" (K2.5 · เปิดผ่าน REST ใน K2.12)
//
// กติกาเดียวกับ `ops/boards.ts` (อ่านหัวไฟล์นั้นก่อน) — ตัวตัดสินสิทธิ์จริงอยู่ที่ `views.ts` เอง
// (`saveView`/`loadEditableView`/`loadVisibleView`) ⇒ op ที่นี่ไม่ต้อง `assertBoardRole` ซ้ำ:
//   - อ่าน/บันทึก PRIVATE = เห็นบอร์ด (VIEWER+) ก็พอ
//   - บันทึก/ลบมุมมองของทั้งทีม (scope BOARD) = ADMIN ของบอร์ดนั้น (`views.ts` โยน Forbidden เอง)
//   - มุมมอง PRIVATE ของคนอื่น = 404 เสมอ (§6.3 — ไม่บอกว่ามีอยู่จริง)

import { z } from "zod";
import type { ApiOpTool } from "@/lib/api/op";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { KanbanNotFoundError } from "../../access";
import { assertBoardRole } from "../../members";
import { deleteView, listViews, reorderViews, saveView, updateView } from "../../views";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { hideNotFound } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";
import { assertNoDuplicates } from "../order";

// K3f: เตรียมไว้ให้ฐานเปิด — วิธีเปิด: หัวไฟล์ `ops/misc.ts`
/** ชั้น 1 */
export const SYSTEM_VIEWS_LIST_TOOL: ApiOpTool = { name: "kanban_list_overview_views", hint: "Use this to find a saved filter of the cross-board overview by name. Pass its filters to kanban_overview." };
/** ชั้น 2 · `scope: BOARD` (ทั้งทีมเห็น) = ข้อเสนอเสมอ (K3g) */
export const SYSTEM_VIEW_SAVE_TOOL: ApiOpTool = { name: "kanban_save_overview_view", hint: "Use this when the person wants to keep the filters of the cross-board overview under a name." };
/** ชั้น 4 — ลบถาวร กู้คืนไม่ได้ (มุมมองของบอร์ดและของภาพรวม) */
export const VIEW_DELETE_TOOL: ApiOpTool = { name: "kanban_delete_view", hint: "Use this only when a saved view should be removed for good. The tasks themselves are not touched.", risk: "DESTRUCTIVE" };

const viewsList = defineKanbanOp({
  id: "views.list",
  method: "GET",
  path: "/boards/{id}/views",
  kind: "read",
  action: "kanban.board.read",
  summary: "Saved views of a board: the whole team's first, then this key's own private ones.",
  label: "รายการมุมมองที่บันทึกไว้",
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    return listViews(ctx, kanbanActorOf(actor), params.id!);
  },
});

const viewsCreateInput = z
  .object({
    name: z.string().trim().min(1).max(60).describe("Name of the saved view."),
    scope: z.enum(["PRIVATE", "BOARD"]).optional().describe("PRIVATE (default, only this key's owning user) or BOARD (the whole team — requires the ADMIN role)."),
    config: z
      .record(z.string(), z.unknown())
      .describe("View configuration: { view: 'board'|'table'|'calendar'|'summary'|'timeline', filters?, sort?, group?, zoom? } — same shape the app writes into the URL."),
  })
  .strict();

const viewsCreate = defineKanbanOp({
  id: "views.create",
  method: "POST",
  path: "/boards/{id}/views",
  kind: "write",
  action: "kanban.board.read",
  summary: "Save the current filters/sort/grouping of a board as a named view.",
  label: "บันทึกมุมมอง",
  input: viewsCreateInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    return saveView(ctx, kanbanActorOf(actor), {
      boardId: params.id!,
      name: input.name,
      ...(input.scope ? { scope: input.scope } : {}),
      config: input.config,
    });
  },
});

const VIEW_NOT_FOUND_TH = "ไม่พบมุมมองนี้";

const viewsDelete = defineKanbanOp({
  id: "views.delete",
  method: "DELETE",
  path: "/views/{id}",
  kind: "write",
  action: "kanban.board.read",
  summary: "Delete a saved view. A private view may only be deleted by the key it belongs to; a team view needs the ADMIN role on that board.",
  label: "ลบมุมมองที่บันทึกไว้",
  // tool: VIEW_DELETE_TOOL,
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await hideNotFound(VIEW_NOT_FOUND_TH, () => deleteView(ctx, kanbanActorOf(actor), params.id!));
    return { ok: true, viewId: params.id! };
  },
});

const viewsUpdateInput = z
  .object({
    name: z.string().trim().min(1).max(60).optional().describe("New name."),
    config: z.record(z.string(), z.unknown()).optional().describe("Replaces the whole view configuration (same shape as in POST /boards/{id}/views)."),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.config !== undefined, "Send name or config.");

const viewsUpdate = defineKanbanOp({
  id: "views.update",
  method: "PATCH",
  path: "/views/{id}",
  kind: "write",
  action: "kanban.board.read",
  summary: "Rename a saved view or replace its configuration. A private view may only be changed by its owner (404 for everyone else); a team view needs the ADMIN role on that board.",
  label: "แก้ไขมุมมองที่บันทึกไว้",
  input: viewsUpdateInput,
  test: "NK2A-17.S1",
  async handler({ actor, params, input }) {
    const patch = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.config !== undefined ? { config: input.config } : {}),
    };
    return hideNotFound(VIEW_NOT_FOUND_TH, () => updateView(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!, patch));
  },
});

const viewsReorder = defineKanbanOp({
  id: "views.reorder",
  method: "PUT",
  path: "/boards/{id}/views/order",
  kind: "write",
  action: "kanban.board.read",
  summary: "Set the display order of saved views of a board. Including a team view needs the ADMIN role. An id the caller cannot see on this board rejects the whole call.",
  label: "จัดลำดับมุมมองที่บันทึกไว้",
  input: z.object({ viewIds: z.array(z.string().min(1).max(40)).min(1).max(200).describe("View ids in the new order (from GET /boards/{id}/views).") }).strict(),
  test: "NK2A-17R.S1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const self = kanbanActorOf(actor);
    // `reorderViews` ข้ามแถวที่แก้ไม่ได้แบบเงียบ ๆ (พอสำหรับหน้าเว็บ) ⇒ ตรวจครบก่อนที่นี่ แล้วค่อยเรียกตัวเดียวกัน
    const visible = new Map((await listViews(ctx, self, params.id!)).map((v) => [v.id, v.scope]));
    assertNoDuplicates("viewIds", input.viewIds);
    if (input.viewIds.some((id) => !visible.has(id))) throw new KanbanNotFoundError("ไม่พบมุมมองนี้");
    if (input.viewIds.some((id) => visible.get(id) === "BOARD")) await assertBoardRole(ctx, params.id!, "ADMIN");
    await reorderViews(ctx, self, input.viewIds);
    return { ok: true, boardId: params.id!, viewIds: input.viewIds };
  },
});

// ───────────────────────── K2b: มุมมองระดับระบบ (ข้ามบอร์ด · หน้าภาพรวม · `boardId` = null) ─────────────────────────
// แก้ชื่อ/ลบ ใช้ `views.update` / `views.delete` ข้างบนได้เลย (service ตรวจมุมมองที่ไม่มีบอร์ดให้แล้ว)

const viewsSystemList = defineKanbanOp({
  id: "views.system.list",
  method: "GET",
  path: "/views",
  kind: "read",
  action: "kanban.board.read",
  summary: "Saved views of the cross-board overview: the whole team's first, then the caller's own private ones. Rename or delete one with PATCH or DELETE /views/{id}.",
  label: "รายการมุมมองของหน้าภาพรวม",
  // tool: SYSTEM_VIEWS_LIST_TOOL,
  test: "NK2B-6.S1",
  async handler({ actor }) {
    return listViews(kanbanCtxOf(actor), kanbanActorOf(actor), null);
  },
});

const viewsSystemCreate = defineKanbanOp({
  id: "views.system.create",
  method: "POST",
  path: "/views",
  kind: "write",
  action: "kanban.board.read",
  summary: "Save filters, sorting and grouping of the cross-board overview as a named view. scope BOARD (the whole team) is only for the shop owner in person; API keys can save private views of the user who created the key. Known limit: at most 20 team views and 20 private views per person. This count is not yet kept per shop, so the limit can be reported even when this shop has fewer views.",
  label: "บันทึกมุมมองของหน้าภาพรวม",
  // tool: SYSTEM_VIEW_SAVE_TOOL,
  input: z
    .object({
      name: viewsCreateInput.shape.name,
      scope: z.enum(["PRIVATE", "BOARD"]).optional().describe("PRIVATE (default, only the caller) or BOARD (the whole team - shop owner only)."),
      config: z
        .record(z.string(), z.unknown())
        .describe("{ view: 'table', filters?: { assignee, label, due, status, q, column, board }, sort?: 'due'|'created'|'updated'|'position', group?: 'board'|'assignee'|'due' }. filters.board is a comma-separated list of board ids."),
    })
    .strict(),
  test: "NK2B-6.S1",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    // มุมมองส่วนตัวต้องมีเจ้าของเป็นคน — คีย์ที่ไม่รู้ผู้ออกจะกลายเป็น "ของ id คีย์" ที่ไม่มีใครเห็น/ลบได้อีก
    if (!ctx.actorUserId) {
      throw nothingWritten(new ApiError(403, "forbidden", "คีย์นี้ไม่ได้ผูกกับผู้ใช้คนใด จึงบันทึกมุมมองไม่ได้", "This key has no owning user, so it cannot save views."));
    }
    return saveView(ctx, kanbanActorOf(actor), { boardId: null, name: input.name, ...(input.scope ? { scope: input.scope } : {}), config: input.config });
  },
});

export const VIEWS_OPS: ApiOp[] = [viewsList, viewsCreate, viewsDelete, viewsUpdate, viewsReorder, viewsSystemList, viewsSystemCreate];
