// ops/fields.ts — op ของ "ฟิลด์กำหนดเอง" ของบอร์ด (K2.6 · เปิดผ่าน REST ใน K2.12)
//
// กติกาเดียวกับ `ops/boards.ts` (อ่านหัวไฟล์นั้นก่อน) — ตัวตัดสินสิทธิ์จริงอยู่ที่ `fields.ts` เอง
// (`assertBoardRole` เรียกจากในนั้นแล้ว: อ่าน = VIEWER · นิยามฟิลด์ (สร้าง/แก้/ลบ) = ADMIN) ⇒ ไม่ต้องตรวจซ้ำที่นี่

import { z } from "zod";
import { createField, deleteField, fieldVersion, listFields, reorderFields, updateField } from "../../fields";
import type { CustomFieldDto } from "../../types";
import { assertBoardRole } from "../../members";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { hideNotFound, staleFieldOr409 } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";
import { assertCompleteOrder } from "../order";

const FIELD_TYPES = ["TEXT", "NUMBER", "DATE", "CHECKBOX", "SELECT"] as const;

const optionsInput = z
  .object({
    choices: z.array(z.string().trim().min(1).max(60)).max(50).optional().describe("SELECT only: the list of choices. Required (at least one) when type is SELECT."),
    unit: z.string().trim().max(20).optional().describe("NUMBER only: unit label shown after the value, for example 'บาท'."),
    decimals: z.number().int().min(0).max(4).optional().describe("NUMBER only: how many decimal places to display."),
  })
  .strict();

/** K3s: `contentVersion` = รุ่นที่ส่งกลับใน `ifContentVersion` ของ `fields.update` */
const versioned = (f: CustomFieldDto) => ({ ...f, contentVersion: fieldVersion(f) });

const fieldsList = defineKanbanOp({
  id: "fields.list",
  method: "GET",
  path: "/boards/{id}/fields",
  kind: "read",
  action: "kanban.board.read",
  summary: "List the custom fields defined on a board, in display order. Each field has a `contentVersion` (name, options, show on card) to send back as `ifContentVersion` when changing it.",
  label: "รายการฟิลด์กำหนดเอง",
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    return (await listFields(ctx, kanbanActorOf(actor), params.id!)).map(versioned);
  },
});

const fieldsCreateInput = z
  .object({
    name: z.string().trim().min(1).max(60).describe("Field name. Must be unique inside the board."),
    type: z.enum(FIELD_TYPES).describe("TEXT, NUMBER, DATE, CHECKBOX or SELECT. Cannot be changed after creation."),
    options: optionsInput.optional(),
    showOnCard: z.boolean().optional().describe("Show this field as a chip on the card face and as a table column. Default false."),
  })
  .strict();

const fieldsCreate = defineKanbanOp({
  id: "fields.create",
  method: "POST",
  path: "/boards/{id}/fields",
  kind: "write",
  action: "kanban.board.read",
  summary: "Create a custom field on a board (up to 20 per board). Requires the ADMIN role on that board.",
  label: "สร้างฟิลด์กำหนดเอง",
  input: fieldsCreateInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    return versioned(await createField(ctx, kanbanActorOf(actor), params.id!, {
      name: input.name,
      type: input.type,
      ...(input.options ? { options: input.options } : {}),
      ...(input.showOnCard !== undefined ? { showOnCard: input.showOnCard } : {}),
    }));
  },
});

const FIELD_NOT_FOUND_TH = "ไม่พบฟิลด์นี้";

const fieldsUpdateInput = z
  .object({
    name: z.string().trim().min(1).max(60).optional().describe("New field name. Must stay unique inside the board."),
    options: optionsInput.optional().describe("SELECT choices / NUMBER unit and decimals. Replaces the previous options object."),
    showOnCard: z.boolean().optional(),
    ifContentVersion: z.string().min(1).max(40).optional().describe("`contentVersion` of the field you read. If its name, options or show-on-card setting changed since, nothing is written and the answer is 409 `state_conflict`: read GET /boards/{id}/fields again. Leave out to write anyway."),
  })
  .strict();

const fieldsUpdate = defineKanbanOp({
  id: "fields.update",
  method: "PATCH",
  path: "/fields/{id}",
  kind: "write",
  action: "kanban.board.read",
  summary: "Rename a field, change its SELECT choices / NUMBER unit, or toggle whether it shows on the card face. The field type itself cannot change. Requires the ADMIN role.",
  label: "แก้ไขฟิลด์กำหนดเอง",
  input: fieldsUpdateInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const field = await staleFieldOr409("อ่านรายการช่องใหม่แล้วลองอีกครั้ง (GET /boards/{id}/fields)", () => hideNotFound(FIELD_NOT_FOUND_TH, () => updateField(ctx, kanbanActorOf(actor), params.id!, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.options !== undefined ? { options: input.options } : {}),
      ...(input.showOnCard !== undefined ? { showOnCard: input.showOnCard } : {}),
    }, { ifContentVersion: input.ifContentVersion })));
    return versioned(field);
  },
});

const fieldsDelete = defineKanbanOp({
  id: "fields.delete",
  method: "DELETE",
  path: "/fields/{id}",
  // kind = write ไม่ใช่ danger: ลบฟิลด์เอาค่าของทุกการ์ดออกไปด้วยจริง แต่ไม่มี "งาน" ใบไหนหายไป —
  // เข้าเกณฑ์เดียวกับ `labels.delete` (ย้อนกลับยากในแง่ข้อมูล แต่ไม่ใช่ความเสียหายเชิงธุรกิจ)
  kind: "write",
  action: "kanban.board.read",
  summary: "Delete a custom field. The value stored on every card is removed too; no card is deleted. Requires the ADMIN role.",
  label: "ลบฟิลด์กำหนดเอง",
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await hideNotFound(FIELD_NOT_FOUND_TH, () => deleteField(ctx, kanbanActorOf(actor), params.id!));
    return { ok: true, fieldId: params.id! };
  },
});

const fieldsReorder = defineKanbanOp({
  id: "fields.reorder",
  method: "PUT",
  path: "/boards/{id}/fields/order",
  kind: "write",
  action: "kanban.board.read",
  summary: "Set the display order of a board's custom fields. Send every field id of the board exactly once; anything else is rejected and nothing changes. Requires the ADMIN role.",
  label: "จัดลำดับฟิลด์กำหนดเอง",
  input: z.object({ fieldIds: z.array(z.string().min(1).max(40)).min(1).max(50).describe("All field ids of the board, in the new order.") }).strict(),
  test: "NK2A-16.S1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const self = kanbanActorOf(actor);
    // สิทธิ์ก่อนเสมอ (404/403) แล้วค่อยตรวจรายการ — ไม่งั้น 422 จะบอกคนที่ไม่มีสิทธิ์ว่าบอร์ดมีฟิลด์อะไรบ้าง
    await assertBoardRole(ctx, params.id!, "ADMIN");
    assertCompleteOrder("fieldIds", (await listFields(ctx, self, params.id!)).map((f) => f.id), input.fieldIds);
    await reorderFields(ctx, self, params.id!, input.fieldIds);
    return { ok: true, boardId: params.id!, fieldIds: input.fieldIds };
  },
});

export const FIELDS_OPS: ApiOp[] = [fieldsList, fieldsCreate, fieldsUpdate, fieldsDelete, fieldsReorder];
