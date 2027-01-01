// ops/labels.ts — op ของ "ป้ายกำกับ": รายการ · สร้าง · แก้ชื่อ/สี · ลบ
//
// 🔴 กติกาเดียวกับ `ops/boards.ts` (อ่านหัวไฟล์นั้นก่อน): เรียก service เดิมเท่านั้น · ด่านบทบาทบอร์ดต้องมีเสมอ ·
//    ไม่คืนแถวดิบ · บอร์ด/ป้ายที่คีย์มองไม่เห็น = 404
//
// 🔴 `labels.ts` ทั้งไฟล์ตรวจแค่ "ป้าย/บอร์ดนี้อยู่ในร้าน+ระบบเดียวกับ ctx ไหม" (`requireBoard`/`requireLabel`)
//    **ไม่ตรวจบทบาทในบอร์ด** ⇒ ทุก op ที่นี่ต้อง `assertBoardRole(...)` เองก่อน เหมือนที่ `createLabelAction` ทำ
//    (ป้ายเป็นของบอร์ด: อ่าน = VIEWER · แก้ = EDITOR ขึ้นไป)

import { z } from "zod";
import { createLabel, deleteLabel, listLabels, updateLabel } from "../../labels";
import { assertBoardRole, assertLabelRole } from "../../members";
import { issueLabelUndoToken } from "../../my-tasks";
import { kanbanCtxOf } from "../actor";
import type { ApiActor } from "@/lib/api/actor";
import type { ApiOpTool } from "@/lib/api/op";
import { hideNotFound } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";

// 🔴 K3d: `// tool:` = เครื่องมือที่เตรียมไว้ให้ฐานเปิด — วิธีเปิด: หัวไฟล์ `ops/misc.ts` · ตารางรวม K3d-notes.md
/** ชั้น 1 */
export const LABELS_LIST_TOOL: ApiOpTool = { name: "kanban_list_labels", hint: "Use this to turn a label name into the label id that kanban_set_labels needs." };

/** ชั้น 2 ทั้งสอง (K3i) */
export const LABEL_CREATE_TOOL: ApiOpTool = { name: "kanban_create_label", hint: "Use this when a board needs a new label. Check kanban_list_labels first: names are unique inside a board." };
export const LABEL_UPDATE_TOOL: ApiOpTool = { name: "kanban_update_label", hint: "Use this to rename a label or change its colour. Every card that carries it changes with it." };
/** ชั้น 4 — ลบถาวรและหลุดจากทุกการ์ด */
export const LABEL_DELETE_TOOL: ApiOpTool = { name: "kanban_delete_label", hint: "Use this only when a label should disappear from every card for good. To take it off one card use kanban_set_labels.", risk: "DESTRUCTIVE" };

/** ป้ายของบอร์ดที่มองไม่เห็น = ไม่มีป้ายนี้ (ข้อความเดียวกัน · K3i) */
const labelRole = (actor: ApiActor, labelId: string, need: "EDITOR" | "ADMIN") => hideNotFound("ไม่พบป้ายกำกับนี้", () => assertLabelRole(kanbanCtxOf(actor), labelId, need));

/** 6 สีตามดีไซน์ (D9) — ตรงกับ `KanbanLabelColor` ใน schema · เขียนเป็น literal เพื่อให้ OpenAPI เห็นค่าที่รับได้ */
const LABEL_COLORS = ["SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE"] as const;

const labelsList = defineKanbanOp({
  id: "labels.list",
  method: "GET",
  path: "/boards/{id}/labels",
  kind: "read",
  action: "kanban.board.read",
  summary: "List the labels of a board with how many cards carry each one.",
  label: "รายการป้ายกำกับ",
  // tool: LABELS_LIST_TOOL,
  test: "K1.15-S1.2",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    const boardId = params.id!;
    // อ่านป้ายของบอร์ดลับได้ = รู้ว่าบอร์ดนั้นมีจริง ⇒ ต้องผ่านด่าน VIEWER ก่อน (มองไม่เห็น = 404)
    await assertBoardRole(ctx, boardId, "VIEWER");
    const rows = await listLabels(ctx, boardId);
    return rows.map((l) => ({ id: l.id, name: l.name, color: l.color, sortOrder: l.sortOrder, cardCount: l.cardCount }));
  },
});

const labelsCreateInput = z
  .object({
    name: z.string().trim().min(1).max(40).describe("Label name. Must be unique inside the board."),
    color: z.enum(LABEL_COLORS).describe("One of the six label colours."),
  })
  .strict();

const labelsCreate = defineKanbanOp({
  id: "labels.create",
  method: "POST",
  path: "/boards/{id}/labels",
  kind: "write",
  action: "kanban.label.manage",
  summary: "Create a label on a board. Labels belong to one board, not to the whole shop. `undoToken` for POST /undo (5 minutes, single use; null when the key has no owning user) removes the label again while no card carries it and nobody changed it; it only needs the EDITOR role.",
  label: "สร้างป้ายกำกับ",
  // tool: LABEL_CREATE_TOOL,
  input: labelsCreateInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const boardId = params.id!;
    await assertBoardRole(ctx, boardId, "EDITOR");
    const label = await createLabel(ctx, boardId, { name: input.name, color: input.color });
    // K3l (L1): ผู้แก้ไขย้อนป้ายที่เพิ่งพิมพ์ผิดเองได้ โดยไม่ได้สิทธิ์ลบป้าย · สร้างแล้ว ⇒ ออก token ไม่ได้ไม่ทำให้ล้ม
    const undoToken = ctx.actorUserId ? await issueLabelUndoToken(ctx, ctx.actorUserId, { labelId: label.id, boardId, name: label.name, color: label.color }).catch(() => null) : null;
    return { id: label.id, boardId: label.boardId, name: label.name, color: label.color, sortOrder: label.sortOrder, undoToken };
  },
});

const labelsUpdateInput = z
  .object({
    name: z.string().trim().min(1).max(40).optional().describe("New label name. Must stay unique inside the board."),
    color: z.enum(LABEL_COLORS).optional().describe("New colour."),
  })
  // ไม่รับ `sortOrder`: ลำดับป้ายเป็นเรื่องของหน้าจอ ยังไม่มีคนสั่งจากภายนอก (เปิดทีหลังได้ ไม่ผิดสัญญา)
  .strict();

const labelsUpdate = defineKanbanOp({
  id: "labels.update",
  method: "PATCH",
  path: "/labels/{id}",
  kind: "write",
  action: "kanban.label.manage",
  summary: "Rename a label or change its colour. Renaming updates every card that carries it.",
  label: "แก้ไขป้ายกำกับ",
  // tool: LABEL_UPDATE_TOOL,
  input: labelsUpdateInput,
  test: "K1.15-S1.2",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const labelId = params.id!;
    // ป้ายอยู่บอร์ดไหน หาเองจากตัวป้าย (path ไม่มี boardId) แล้วค่อยตรวจบทบาท EDITOR — 404 ถ้ามองไม่เห็น
    await labelRole(actor, labelId, "EDITOR");
    const label = await updateLabel(ctx, labelId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
    });
    return { id: label.id, boardId: label.boardId, name: label.name, color: label.color, sortOrder: label.sortOrder };
  },
});

const labelsDelete = defineKanbanOp({
  id: "labels.delete",
  method: "DELETE",
  path: "/labels/{id}",
  // kind = write ไม่ใช่ danger: ลบป้ายแค่ปลดมันออกจากการ์ด — ไม่มีการ์ด/งานใบไหนหายไป
  // (ของที่ย้อนกลับยาก เช่น เก็บบอร์ด/คอลัมน์/การ์ด จึงจะเป็น danger ที่ต้อง confirm + reason)
  kind: "write",
  action: "kanban.label.manage",
  summary: "Delete a label for good. It is removed from every card that carried it (`cardsTouched`); no card is deleted. It cannot be restored. Requires the ADMIN role on the board; a key has it only with the scope kanban.board.member.manage.",
  label: "ลบป้ายกำกับ",
  // tool: LABEL_DELETE_TOOL,
  test: "K1.15-S1.2",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    const labelId = params.id!;
    // ป้ายอยู่บอร์ดไหน หาเองจากตัวป้าย (path ไม่มี boardId) แล้วค่อยตรวจบทบาท — 404 ถ้ามองไม่เห็น
    // K3k (มติเจ้าของ 26 ธ.ค.): ผู้ดูแลบอร์ดเท่านั้น ทุกทางรวมคีย์ REST · สร้าง/แก้ป้าย = ผู้แก้ไข
    await labelRole(actor, labelId, "ADMIN");
    const res = await deleteLabel(ctx, labelId);
    return { ok: true, labelId, cardsTouched: res.cardsTouched };
  },
});

/** ใช้คิด `viewerCan` ของ boards.get (K3i) */
export const LABEL_WRITES = { create: labelsCreate, update: labelsUpdate, delete: labelsDelete };

export const LABELS_OPS: ApiOp[] = [labelsList, labelsCreate, labelsUpdate, labelsDelete];
