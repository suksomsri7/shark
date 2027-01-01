// ops/templates.ts — op ของ "เทมเพลตการ์ด" ของบอร์ด (K2.7 · เปิดผ่าน REST ใน K2.12)
//
// 🔴 ต่างจาก `templates.list` ของ `ops/misc.ts` (เทมเพลต**บอร์ด** — โครงคอลัมน์/ป้าย/การ์ดตั้งต้นทั้งบอร์ด):
//    ที่นี่คือเทมเพลต**การ์ด** — บันทึกการ์ดที่มีอยู่แล้วเป็นต้นแบบของบอร์ดใบเดียว แล้วใช้สร้างการ์ดใหม่ซ้ำได้
//
// กติกาเดียวกับ `ops/boards.ts` — ตัวตัดสินสิทธิ์จริงอยู่ที่ `card-templates.ts` เอง (`assertBoardRole`/
// `assertCardRole` เรียกจากในนั้นแล้ว: อ่าน = VIEWER · บันทึกเทมเพลตใหม่จากการ์ด = ADMIN) ⇒ ไม่ต้องตรวจซ้ำ

import { z } from "zod";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import {
  createCardFromTemplate,
  deleteCardTemplate,
  HrCardTemplateError,
  listCardTemplates,
  reorderCardTemplates,
  saveAsCardTemplate,
  updateCardTemplate,
} from "../../card-templates";
import { assertAssignable } from "../../cards";
import { assertActiveColumnRole, assertBoardRole } from "../../members";
import { sanitizeDescription } from "../../sanitize";
import { listCardLabelDtos } from "../../service";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { assertKeyScope, boardOpenOrRetry, hideNotFound } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";
import { assertCompleteOrder } from "../order";
import { cardRow } from "../serialize";

const templatesCardsList = defineKanbanOp({
  id: "templates.cards.list",
  method: "GET",
  path: "/boards/{id}/card-templates",
  kind: "read",
  action: "kanban.board.read",
  summary: "List the card templates saved on a board (name, label count, checklist item count), in display order.",
  label: "รายการเทมเพลตการ์ด",
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    return listCardTemplates(ctx, kanbanActorOf(actor), params.id!);
  },
});

const templatesCardsCreateInput = z
  .object({ name: z.string().trim().min(1).max(60).describe("Name of the new template.") })
  .strict();

const templatesCardsCreate = defineKanbanOp({
  id: "templates.cards.create",
  method: "POST",
  path: "/cards/{id}/card-templates",
  kind: "write",
  action: "kanban.template.manage",
  summary: "Save the given card as a new template of its board: title, description, labels, checklists (text only) and custom field values. Due date, assignees, attachments and ticked state are never copied. Requires the ADMIN role on the board. 409 when the card comes from HR records (leave, employees, HR approvals), copies and mirrors included; `viewerCan.saveAsTemplate` of GET /cards/{id} says so beforehand.",
  label: "บันทึกเป็นเทมเพลตการ์ด",
  input: templatesCardsCreateInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    try {
      return await saveAsCardTemplate(ctx, kanbanActorOf(actor), params.id!, { name: input.name });
    } catch (e) {
      if (!(e instanceof HrCardTemplateError)) throw e;
      throw nothingWritten(new ApiError(409, "state_conflict", e.message, "Cards that come from HR records cannot be saved as a template. Nothing was saved."));
    }
  },
});

// ───────────────────────── K2a: ใช้เทมเพลต · แก้/ลบ/จัดลำดับ ─────────────────────────
// 🔴 แก้/ลบ/จัดลำดับ ใช้คีย์ชั้น 1 = `kanban.board.read` เหมือนปุ่มบนเว็บ (ด่านจริง = ADMIN ของบอร์ดใน service)
//    — คน = เท่าเว็บ · คีย์ API ต้องมี `kanban.template.manage` เหมือน `templates.cards.create` ข้างบน (`TEMPLATE_SCOPE`)

const TEMPLATE_SCOPE = templatesCardsCreate.action;
const TEMPLATE_NOT_FOUND_TH = "ไม่พบเทมเพลตนี้";

const cardsCreateFromTemplateInput = z
  .object({
    columnId: z.string().min(1).max(40).describe("Column the card starts in. Must be on the same board as the template."),
    title: z.string().trim().min(1).max(300).optional().describe("Card title. Default: the title stored in the template."),
    dueAt: z.iso.datetime({ offset: true }).nullable().optional().describe("Due date and time, ISO-8601. Templates never carry a due date."),
    assigneeUserIds: z.array(z.string().min(1).max(40)).max(20).optional().describe("People responsible for the card."),
  })
  .strict();

const cardsCreateFromTemplate = defineKanbanOp({
  id: "cards.createFromTemplate",
  method: "POST",
  path: "/card-templates/{id}/cards",
  kind: "write",
  action: "kanban.card.create",
  summary: "Create a card from a card template: description, labels, checklists (nothing ticked) and custom field values come from the template. Requires the EDITOR role on the board. Unlike POST /boards/{id}/cards, this does not send the kanban.card.created event, so automation rules and webhooks do not run. 409 when the board is archived.",
  label: "สร้างการ์ดจากเทมเพลต",
  input: cardsCreateFromTemplateInput,
  test: "NK2A-9.S1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const people = [...new Set(input.assigneeUserIds ?? [])];
    // service มอบหมายงาน **หลัง** สร้างการ์ด — คนที่ไม่ใช่พนักงานต้องถูกปฏิเสธก่อน ไม่งั้นได้ error พร้อมการ์ดค้าง
    await hideNotFound("ไม่พบคอลัมน์นี้", () => assertActiveColumnRole(ctx, input.columnId, "EDITOR"));
    await assertAssignable(ctx, people);
    // คีย์ที่ไม่รู้ผู้ออก: ไม่ส่ง actor ⇒ ผู้สร้าง = null เท่า `cards.create` (ไม่งั้น service ใช้ id ของคีย์เป็น "คน" · N2) — สิทธิ์ตรวจจาก `ctx.actor`
    const card = await boardOpenOrRetry(() => createCardFromTemplate(ctx, ctx.actorUserId ? kanbanActorOf(actor) : undefined, {
      templateId: params.id!,
      columnId: input.columnId,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.dueAt ? { dueAt: new Date(input.dueAt) } : {}),
      ...(people.length > 0 ? { assigneeUserIds: people } : {}),
    }));
    // แถวที่ service คืนถูกอ่านก่อนติดป้าย/มอบหมาย — เติมค่าจริงให้คำตอบ
    const labels = await listCardLabelDtos(ctx, card.id);
    return { ...cardRow(card), assigneeUserId: people[0] ?? null, labels: labels.map((l) => l.name) };
  },
});

const templatesCardsUpdateInput = z
  .object({
    name: z.string().trim().min(1).max(60).optional().describe("Name of the template."),
    title: z.string().trim().min(1).max(300).optional().describe("Title that cards made from it start with."),
    description: z.string().max(20000).nullable().optional().describe("Description that cards made from it start with. null clears it."),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.title !== undefined || v.description !== undefined, "Send name, title or description.");

const templatesCardsUpdate = defineKanbanOp({
  id: "templates.cards.update",
  method: "PATCH",
  path: "/card-templates/{id}",
  kind: "write",
  action: "kanban.board.read",
  summary: "Change the name, card title or description of a card template. Cards already made from it do not change. Requires the ADMIN role on the board; a key also needs the scope kanban.template.manage.",
  label: "แก้ไขเทมเพลตการ์ด",
  input: templatesCardsUpdateInput,
  test: "NK2A-10.S1",
  async handler({ actor, params, input }) {
    assertKeyScope(actor, TEMPLATE_SCOPE);
    const patch = { ...input, ...(input.description ? { description: sanitizeDescription(input.description) } : {}) };
    return hideNotFound(TEMPLATE_NOT_FOUND_TH, () => updateCardTemplate(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!, patch));
  },
});

const templatesCardsDelete = defineKanbanOp({
  id: "templates.cards.delete",
  method: "DELETE",
  path: "/card-templates/{id}",
  // write ไม่ใช่ danger — เกณฑ์เดียวกับ `fields.delete`/`labels.delete`: ไม่มีงานใบไหนหายไป (แต่กู้เทมเพลตคืนไม่ได้)
  kind: "write",
  action: "kanban.board.read",
  summary: "Delete a card template for good. Cards already made from it are not touched. Requires the ADMIN role on the board; a key also needs the scope kanban.template.manage.",
  label: "ลบเทมเพลตการ์ด",
  test: "NK2A-11.S1",
  async handler({ actor, params }) {
    assertKeyScope(actor, TEMPLATE_SCOPE);
    await hideNotFound(TEMPLATE_NOT_FOUND_TH, () => deleteCardTemplate(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!));
    return { ok: true, templateId: params.id! };
  },
});

const templatesCardsReorder = defineKanbanOp({
  id: "templates.cards.reorder",
  method: "PUT",
  path: "/boards/{id}/card-templates/order",
  kind: "write",
  action: "kanban.board.read",
  summary: "Set the display order of a board's card templates. Send every template id of the board exactly once; anything else is rejected and nothing changes. Requires the ADMIN role; a key also needs the scope kanban.template.manage.",
  label: "จัดลำดับเทมเพลตการ์ด",
  input: z.object({ templateIds: z.array(z.string().min(1).max(40)).min(1).max(100).describe("All card template ids of the board, in the new order.") }).strict(),
  test: "NK2A-12.S1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const self = kanbanActorOf(actor);
    assertKeyScope(actor, TEMPLATE_SCOPE);
    await assertBoardRole(ctx, params.id!, "ADMIN");
    assertCompleteOrder("templateIds", (await listCardTemplates(ctx, self, params.id!)).map((t) => t.id), input.templateIds);
    await reorderCardTemplates(ctx, self, params.id!, input.templateIds);
    return { ok: true, boardId: params.id!, templateIds: input.templateIds };
  },
});

/** ใช้คิด `viewerCan.saveAsTemplate` ของการ์ด (K3v) */
export const TEMPLATES_CARDS_CREATE = templatesCardsCreate;

export const TEMPLATES_CARDS_OPS: ApiOp[] = [
  templatesCardsList,
  templatesCardsCreate,
  cardsCreateFromTemplate,
  templatesCardsUpdate,
  templatesCardsDelete,
  templatesCardsReorder,
];
