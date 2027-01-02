// ops/cards.ts — op ของ "การ์ดงาน": รายการ (+CSV) · รายละเอียด · สร้าง/แก้/ย้าย/ทำสำเนา · เสร็จ · เก็บ/กู้คืน ·
//                 ผู้รับผิดชอบ · ป้าย · ประวัติ
//
// กติกาเดียวกับ `ops/boards.ts` (อ่านหัวไฟล์นั้นก่อน) — เพิ่มอีก 2 ข้อที่เป็นของการ์ดโดยเฉพาะ:
//   · `moveCard` / `completeCard` คืน `{ok:false, code}` เมื่อ "ผู้ใช้ทำถูกแต่โลกเปลี่ยนไปแล้ว"
//     (การ์ดถูกเก็บ · คอลัมน์เต็ม WIP · คอลัมน์คนละบอร์ด) ⇒ REST ต้องแปลงเป็น 409 พร้อมรหัสที่แยกออกจากกันได้
//     ไม่ใช่ 200 ที่มี ok:false ปนอยู่ (ผู้เชื่อมต่อจะเข้าใจว่าย้ายสำเร็จ)
//   · `createCard` เป็นบริการรุ่นเก่าที่ไม่ตรวจบทบาทบอร์ดให้ ⇒ ต้อง `assertBoardRole(..., "EDITOR")` เอง
//     และต้องตรวจว่า "คอลัมน์ที่ส่งมาอยู่ในบอร์ดตาม path จริง" **ก่อนสร้าง** (K2c ก3) ไม่งั้นการ์ดไปเกิดที่บอร์ดอื่นแล้วค่อยตอบ error

import { z } from "zod";
import { csvRow } from "@/lib/core/csv";
import { GENERIC_ACTION_FAILED, isSafeUserMessage } from "@/lib/core/errors";
import { evaluate } from "@/lib/core/rbac";
import type { KanbanCardSourceType, Prisma } from "@prisma/client";
import { actorVia, type ApiActor } from "@/lib/api/actor";
import type { ApiOpTool } from "@/lib/api/op";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { listCardActivity } from "../../activity";
import { KanbanNotFoundError, type BoardRole } from "../../access";
import {
  cardContentVersion,
  CardContentChangedError,
  changeCardAssignees,
  archiveCard,
  assertAssignable,
  assertBulkTargets,
  bulkUpdate,
  descriptionPatchOf,
  duplicateCard,
  findBulkProblem,
  getCardDetail,
  getCardFullDetail,
  moveTrail,
  BULK_BUDGET,
  descriptionToText,
  restoreCard,
  setCardAssignees,
  updateCardFields,
  type BulkUpdatePatch,
  type BulkUpdateResult,
} from "../../cards";
import { fieldValueVersion, getCardFieldValues, setCardFieldValue } from "../../fields";
import { changeCardLabelSet, LABEL_NAME_MAX, missingLabelNames, setCardLabels } from "../../labels";
import type { ListChange } from "../../list-change";
import { assertBoardOpen, assertBoardRole, assertCardRole, boardOfActiveColumn, boardRoleOf } from "../../members";
// K3.7 — การ์ดสะท้อน (mirror)
import { mirrorCard } from "../../mirror";
import { moveCard } from "../../moves";
import { moveCardToBoard, type MoveToBoardFailCode } from "../../move-to-board";
import { completeCard, issueArchiveUndoToken, issueCardSetUndoToken, issueMoveToBoardUndoToken, reopenCard, undoDetailed } from "../../my-tasks";
import { describeRecurrence, setCardRecurrence, whyCannotRepeat } from "../../recurrence";
import { hrCardIds, hrCardsOrAll, hrRowsLast } from "../../hr-cards";
import type { CardSetUndo, CardTrail } from "../../undo-set";
import { assertNotShelved } from "../../open-board";
import type { KanbanCtx } from "../../types";
import { assigneesWhoCannotOpen, soonNoticeAt } from "../../watch";
import { KANBAN_LIMITS } from "../../limits";
import { descriptionFromInput } from "../../sanitize";
import { createCard, getBoardFor } from "../../service";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { assertCardEditor, assertKeyScope, boardOpenOrRetry, hideNotFound, seesBoardMembers, staleFieldOr409 } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";
import { cardRow, type ApiCardRow } from "../serialize";
import { callerMay, callerUnknown, isEditor, viaAssistant } from "../viewer-can";
import { COMMENTS_CREATE } from "./comments";
import { TEMPLATES_CARDS_CREATE } from "./templates";

/** วันเวลาที่ผู้เรียกส่งมา (ISO-8601) → Date · `null` = ล้างค่า */
const isoDate = z.iso.datetime({ offset: true }).describe("ISO-8601 timestamp in UTC, for example 2026-10-05T10:00:00.000Z");

function toDate(v: string | null | undefined): Date | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  return new Date(v);
}

const cardsListInput = z
  .object({
    columnId: z.string().max(40).optional().describe("Only cards in this column."),
    assignee: z.string().max(40).optional().describe("Only cards assigned to this user id."),
    status: z.enum(["open", "done", "all"]).optional().describe("open (not completed, default), done, or all."),
    q: z.string().max(200).optional().describe("Free text on the card title."),
    includeArchived: z.enum(["true", "false"]).transform((v) => v === "true").optional().describe("Include archived cards. Default false."),
  })
  .strict();

const cardsList = defineKanbanOp({
  id: "cards.list",
  method: "GET",
  path: "/boards/{id}/cards",
  kind: "read",
  action: "kanban.board.read",
  summary: "List the cards of one board, with column, assignee, status and text filters. Read through an assistant tool, cards opened from HR records come last, and only while the list has 20 rows or fewer.",
  label: "รายการการ์ดของบอร์ด",
  tool: { name: "kanban_list_cards", hint: "Use this to see what is on a board, optionally filtered by column or assignee." },
  input: cardsListInput,
  test: "K1.15-S2.16",
  // ตารางแบบแบน (ไม่มีคอลัมน์ซ้อน) — เจ้าของร้านเอาไปเปิดใน Excel ได้ตรง ๆ
  // 🔴 ทุกช่องผ่าน `csvRow` เสมอ (กัน CSV injection) · BOM เติมที่ dispatch กลางที่เดียว
  csv: (_ctx, data) => {
    const rows = Array.isArray(data) ? (data as ApiCardRow[]) : [];
    const head = csvRow(["cardNo", "title", "columnId", "status", "assigneeUserId", "dueAt", "completedAt", "labels"]);
    const body = rows.map((c) =>
      csvRow([c.cardNo, c.title, c.columnId, c.status, c.assigneeUserId, c.dueAt, c.completedAt, c.labels.join(" ")]),
    );
    return [head, ...body].join("\n");
  },
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const board = await getBoardFor(ctx, kanbanActorOf(actor), params.id!);
    const q = input.q?.trim().toLowerCase();
    const status = input.status ?? "open";
    const rows = board.columns
      .flatMap((c) => c.cards)
      .filter((c) => (input.columnId ? c.columnId === input.columnId : true))
      .filter((c) => (input.assignee ? c.assigneeUserId === input.assignee : true))
      .filter((c) => (status === "all" ? true : status === "done" ? c.completedAt !== null : c.completedAt === null))
      .filter((c) => (q ? c.title.toLowerCase().includes(q) : true))
      .map(cardRow);
    if (!viaAssistant(actor)) return rows;
    const hr = await hrCardIds(ctx, [board.id]);
    return hrRowsLast(rows, (c) => hr.has(c.id));
  },
});

export type CardViewerCan = Record<"update" | "move" | "moveToBoard" | "complete" | "archive" | "restore" | "comment" | "assign" | "label", boolean>;

/** ป้าย: คนต้องมีสิทธิ์จัดการป้ายเท่าปุ่มเว็บ (`cards.labels.set` ตรวจเพิ่มในตัว) · คีย์ใช้ scope ของ op */
const mayLabel = (actor: ApiActor): boolean => callerMay(actor, cardsLabels) && (actor.kind !== "user" || evaluate(actor.membership, { module: "kanban", action: LABEL_ACTION }));

/** สิ่งที่ผู้เรียกทำกับการ์ดใบนี้ได้จริง (K3b) — สิทธิ์ ∩ บทบาทบอร์ด ∩ สถานะการ์ด · `null` = ไม่รู้ว่าใครเรียก */
export function cardViewerCan(actor: ApiActor, card: { role: BoardRole; archived: boolean; sourceArchived: boolean; isMirror?: boolean }): CardViewerCan | null {
  if (callerUnknown(actor)) return null;
  const editor = isEditor(card.role);
  const content = editor && !card.sourceArchived; // ต้นฉบับอยู่ในคลัง = เนื้อหาอ่านอย่างเดียว ที่นั่งยังย้าย/เก็บได้
  const active = editor && !card.archived;
  const person = Boolean(actor.userId); // ทำเสร็จ/ความเห็นต้องรู้ว่าใครทำ (คีย์รุ่นเก่าที่ไม่รู้ผู้ออกทำไม่ได้)
  return {
    update: content && callerMay(actor, cardsUpdate),
    move: active && callerMay(actor, cardsMove),
    // ที่บอร์ดนี้ — บอร์ดปลายทางที่เพิ่มการ์ดได้ดูจาก `viewerCan.createCard` ของ boards.list
    moveToBoard: active && !card.isMirror && [cardsMoveToBoard, cardsCreate, cardsArchive].every((op) => callerMay(actor, op)),
    complete: active && person && callerMay(actor, cardsComplete),
    archive: active && callerMay(actor, cardsArchive),
    restore: editor && card.archived && callerMay(actor, cardsRestore),
    comment: content && person && callerMay(actor, COMMENTS_CREATE),
    assign: content && callerMay(actor, cardsAssignees),
    label: content && mayLabel(actor),
  };
}

/** สิทธิ์ต่อแถวของรายการงาน (`my-tasks`) — การ์ดในรายการใช้งานอยู่เสมอ */
export function taskViewerCan(actor: ApiActor, role: BoardRole): Pick<CardViewerCan, "complete" | "update"> | null {
  const can = cardViewerCan(actor, { role, archived: false, sourceArchived: false });
  return can && { complete: can.complete, update: can.update };
}

/** สิทธิ์ระดับบอร์ด (`boards.get` · `boards.list`) */
export function boardViewerCan(actor: ApiActor, role: BoardRole, archived: boolean): { moveCard: boolean; createCard: boolean } | null {
  if (callerUnknown(actor)) return null;
  return { moveCard: !archived && isEditor(role) && callerMay(actor, cardsMove), createCard: !archived && isEditor(role) && callerMay(actor, cardsCreate) };
}

/** บทบาท + สิทธิ์ที่แนบกับคำตอบอ่านการ์ด */
/** `saveAsTemplate` (K3v) = ผู้ดูแลบอร์ด + สิทธิ์ของคำสั่ง และการ์ดไม่ได้มาจากงานบุคคล · ถามตัวตัดสินเฉพาะเมื่อสองข้อแรกผ่าน */
async function viewerOf(actor: ApiActor, cardId: string, card: { archived: boolean; sourceArchived: boolean; isMirror: boolean }) {
  const ctx = kanbanCtxOf(actor);
  const { boardId } = await assertCardRole(ctx, cardId, "VIEWER");
  const role = await boardRoleOf(ctx, boardId);
  const can = cardViewerCan(actor, { role, ...card });
  const saveAsTemplate = can !== null && role === "ADMIN" && callerMay(actor, TEMPLATES_CARDS_CREATE) && !(await hrCardsOrAll(ctx.tenantId, [cardId])).has(cardId);
  return { role: callerUnknown(actor) ? null : role, viewerCan: can && { ...can, saveAsTemplate } };
}

const cardsGet = defineKanbanOp({
  id: "cards.get",
  method: "GET",
  path: "/cards/{id}",
  kind: "read",
  action: "kanban.board.read",
  summary:
    "Read one card with its description, checklists, comments and attachments. `role`, `viewerCan` and `reminderSentAt` have the same meaning as in GET /cards/{id}/detail. Each entry of `customFields` has a `contentVersion` to send back as `ifContentVersion` when setting its value.",
  label: "เปิดการ์ด",
  test: "K1.15-S1.3",
  async handler({ actor, params }) {
    const d = await getCardDetail(kanbanCtxOf(actor), params.id!);
    const customFields = d.customFields.map((f) => ({ ...f, contentVersion: fieldValueVersion(d.id, f.fieldId, f.value) }));
    return { ...d, customFields, ...(await viewerOf(actor, params.id!, { archived: d.status === "ARCHIVED", sourceArchived: d.mirror.sourceArchived, isMirror: d.mirror.isMirror })) };
  },
});

const cardsCreateInput = z
  .object({
    columnId: z.string().min(1).max(40).describe("Column the card starts in (must belong to this board)."),
    title: z.string().trim().min(1).max(300).describe("What has to be done."),
    description: z.string().max(20000).nullable().optional().describe("Longer description: plain text (- lists, **bold**, *italic*, links) or HTML. Stored as sanitised HTML."),
    assigneeUserId: z.string().max(40).nullable().optional().describe("User id responsible for the card. Must be a member of this shop, otherwise 422 and no card is created."),
    dueAt: isoDate.nullable().optional().describe("Due date and time."),
    startAt: isoDate.nullable().optional().describe("Start date and time."),
    labels: z.array(z.string().min(1).max(60)).max(10).optional().describe("Label names, cut to 40 characters. Labels that do not exist yet are created on the board, which needs the permission kanban.label.manage; without it 403 and no card is created."),
  })
  .strict();

const COLUMN_NOT_FOUND_TH = "ไม่พบคอลัมน์ปลายทางในบอร์ดนี้";
/** ที่มาของการ์ดตามช่องทางที่สั่ง (K2c ก4) · enum ยังไม่มีค่า `API` ⇒ คีย์ใช้ `AUTOMATION` = "ระบบภายนอกเป็นคนสร้าง" (ค่าเดิม) */
const SOURCE_OF_VIA: Record<string, KanbanCardSourceType> = { rest: "AUTOMATION", app: "MANUAL", "ai-proposal": "AI", "mcp-auto": "AI" };

const LABEL_ACTION = "kanban.label.manage";
/** สิทธิ์จัดการป้ายเท่าปุ่มเว็บ (`createLabelAction` / `setCardLabelsAction`) */
function assertLabelManage(actor: ApiActor, th: string): void {
  if (actor.can(LABEL_ACTION)) return;
  throw new ApiError(403, "scope_missing", th, "The caller does not have the permission required for this operation.", `ต้องการสิทธิ์ ${LABEL_ACTION}`);
}

const cardsCreate = defineKanbanOp({
  id: "cards.create",
  method: "POST",
  path: "/boards/{id}/cards",
  kind: "write",
  action: "kanban.card.create",
  summary: "Create a card in a column of this board. 409 when the board is archived.",
  label: "สร้างการ์ดงาน",
  tool: { name: "kanban_create_card", hint: "Use this to put a new task on a board." },
  input: cardsCreateInput,
  test: "K1.15-S2.5",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const boardId = params.id!;
    // `createCard` (บริการรุ่นเก่า) ไม่ตรวจบทบาท ⇒ ด่านอยู่ที่นี่ เหมือน `createCardAction`
    await assertBoardRole(ctx, boardId, "EDITOR");
    await boardOpenOrRetry(() => assertBoardOpen(ctx, boardId));
    // 🔴 ตรวจให้ครบก่อนสร้าง — `createCard` เดินเลขการ์ดและส่งเหตุการณ์ในตัว ปฏิเสธทีหลัง = การ์ดค้างในบอร์ดอื่น/ผู้รับที่ไม่ใช่คนในร้าน
    const columnBoardId = await boardOfActiveColumn(ctx, input.columnId);
    // คอลัมน์ของบอร์ดที่ผู้เรียกมองไม่เห็น = ไม่มีจริง (คีย์ API เห็นทุกบอร์ด จึงได้ 422 เหมือนเดิมเสมอ)
    if (!columnBoardId || (columnBoardId !== boardId && (await boardRoleOf(ctx, columnBoardId)) === null)) throw new KanbanNotFoundError(COLUMN_NOT_FOUND_TH);
    if (columnBoardId !== boardId) {
      throw new ApiError(
        422,
        "validation",
        "คอลัมน์ที่ระบุไม่ได้อยู่ในบอร์ดนี้",
        "The column does not belong to the board in the path.",
        undefined,
        [{ path: "columnId", message: "ต้องเป็นคอลัมน์ของบอร์ดใน path" }],
      );
    }
    if (input.assigneeUserId) await assertAssignable(ctx, [input.assigneeUserId]);
    // `createCard` สร้างป้ายที่ยังไม่มีให้เอง ⇒ ต้องมีสิทธิ์เดียวกับปุ่มสร้างป้าย · ติดป้ายที่มีอยู่แล้วใช้สิทธิ์เดิม
    // ป้ายเก็บชื่อได้ 40 ตัว ⇒ ตัดก่อนเทียบ ไม่งั้นชื่อที่ยาวกว่านั้นหาป้ายเดิมของตัวเองไม่เจอ (ติดป้ายไม่ได้ + ถูกนับเป็นป้ายใหม่ทุกครั้ง)
    const labels = [...new Set((input.labels ?? []).map((n) => n.trim().slice(0, LABEL_NAME_MAX).trim()))];
    const newLabels = await missingLabelNames(boardId, labels);
    if (newLabels.length > 0) assertLabelManage(actor, `ยังไม่มีป้าย “${newLabels.join("” “")}” ในบอร์ดนี้ และไม่มีสิทธิ์สร้างป้ายใหม่ — เลือกป้ายที่มีอยู่แล้ว`);
    const card = await createCard({
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      columnId: input.columnId,
      title: input.title,
      description: descriptionFromInput(input.description),
      assigneeUserId: input.assigneeUserId ?? null,
      dueAt: toDate(input.dueAt) ?? null,
      startAt: toDate(input.startAt) ?? null,
      labels,
      sourceType: SOURCE_OF_VIA[actorVia(actor)] ?? "AUTOMATION",
      createdById: ctx.actorUserId ?? null,
      // B2-R3 ▸ AI ทำทันที: ผูกรหัสข้อเสนอกับการ์ด + ตรวจสวิตช์และผลต่อเนื่องซ้ำในธุรกรรมที่สร้าง ◂
      ...(actor.atOnce ? { sourceKey: actor.atOnce.ref, guardInTx: atOnceGuard(actor.atOnce) } : {}),
    });
    if (!card) throw new KanbanNotFoundError(COLUMN_NOT_FOUND_TH); // ถูกเก็บเข้าคลังระหว่างตรวจกับสร้าง
    return cardRow(card);
  },
});

const cardsUpdateInput = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().max(20000).nullable().optional().describe("Same format as in POST /boards/{id}/cards. null clears it. Sending back the value you read leaves it unchanged."),
    descriptionFormat: z
      .enum(["auto", "text"])
      .optional()
      .describe("How to read `description`. auto (default): HTML when it contains HTML tags, otherwise plain text. text: always plain text as a person typed it, so <b> stays on the card as those characters; - lists, **bold**, *italic* and links still work."),
    dueAt: isoDate.nullable().optional(),
    startAt: isoDate.nullable().optional(),
    reminderMinutesBefore: z.number().int().min(0).max(43200).nullable().optional().describe("Remind this many minutes before the due time."),
    ifContentVersion: z
      .string()
      .min(1)
      .max(40)
      .optional()
      .describe("`contentVersion` from the read your change is based on. If the title, description, dates or reminder were changed since, nothing is written and the answer is 409 `state_conflict`: read the card again (`details`, when present, holds the current values). Moving the card or changing people or labels does not count. Leave out to write anyway."),
  })
  .strict();

const cardsUpdate = defineKanbanOp({
  id: "cards.update",
  method: "PATCH",
  path: "/cards/{id}",
  kind: "write",
  action: "kanban.card.update",
  summary: "Change the title, description, dates or reminder of a card. `reminderSentAt` in the answer says when people were already reminded of the current due date: then changing only `reminderMinutesBefore` does not remind them again, moving `dueAt` does. Null for an API key in the cases listed in GET /cards/{id}/detail.",
  label: "แก้ไขการ์ดงาน",
  tool: { name: "kanban_update_card", hint: "Use this to rename a task or change its due date." },
  input: cardsUpdateInput,
  test: "K1.15-S2.8",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const description = input.description === undefined ? undefined : await descriptionPatchOf(ctx, params.id!, input.description, input.descriptionFormat === "text");
    const card = await updateCardFields(ctx, params.id!, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(input.dueAt !== undefined ? { dueAt: toDate(input.dueAt) ?? null } : {}),
      ...(input.startAt !== undefined ? { startAt: toDate(input.startAt) ?? null } : {}),
      ...(input.reminderMinutesBefore !== undefined ? { reminderMinutesBefore: input.reminderMinutesBefore } : {}),
    }, { ifContentVersion: input.ifContentVersion }).catch((e: unknown) => {
      throw e instanceof CardContentChangedError ? staleCard(e) : e;
    });
    return updatedCard(kanbanCtxOf(actor), card);
  },
});

/** แถวหลังแก้ + รุ่นใหม่ + สถานะใบเตือน (K3s) ⇒ แก้ต่อได้โดยไม่ต้องอ่านซ้ำ */
const updatedCard = async (ctx: KanbanCtx, card: Parameters<typeof cardRow>[0]) => ({
  ...cardRow(card),
  reminderMinutesBefore: card.reminderMinutesBefore,
  reminderSentAt: (await soonNoticeAt(ctx, card))?.toISOString() ?? null,
  contentVersion: cardContentVersion(card),
});

/**
 * 409 พร้อมค่าล่าสุด — ซองข้อผิดพลาดมีแค่ `details[{path, message}]` จึงส่งทีละช่อง (ว่าง = ไม่มีค่า) · ยังไม่เขียนอะไร
 * ⚠️ วันนี้ `lib/api/idempotency.ts` (ไฟล์กลาง) ทิ้ง `details` ของคำสั่งเขียน ⇒ ทาง REST/แอปได้แค่ `hint` จนกว่าฐานจะส่งต่อ (ขอไว้ใน K3b)
 */
function staleCard(e: CardContentChangedError): ApiError {
  const c = e.latest;
  const now: Record<string, string> = {
    contentVersion: cardContentVersion(c),
    title: c.title,
    description: descriptionToText(c.description),
    dueAt: c.dueAt?.toISOString() ?? "",
    startAt: c.startAt?.toISOString() ?? "",
    reminderMinutesBefore: c.reminderMinutesBefore === null ? "" : String(c.reminderMinutesBefore),
  };
  return nothingWritten(new ApiError(409, "state_conflict", e.message, "Someone changed this card since you read it. Nothing was written. `details` holds the current values.", "อ่านการ์ดใหม่แล้วลองอีกครั้ง (GET /cards/{id}/detail)", Object.entries(now).map(([path, message]) => ({ path, message }))));
}

const cardsMoveInput = z
  .object({
    toColumnId: z.string().min(1).max(40).describe("Column the card ends up in (same board; for another board use POST /cards/{id}/move-to-board)."),
    beforeCardId: z.string().max(40).nullable().optional().describe("Put the card immediately before this card."),
    afterCardId: z.string().max(40).nullable().optional().describe("Put the card immediately after this card. Ignored when beforeCardId is given."),
    force: z.boolean().optional().describe("Ignore the WIP limit of the target column. Requires the ADMIN role on the board."),
  })
  .strict();

/** `{ok:false,code}` ของ moves.ts → สถานะ HTTP ที่ผู้เชื่อมต่อแยกแยะได้ (ห้ามตอบ 200 ทั้งที่ไม่ได้ย้าย) */
function moveFailure(code: string, message: string): ApiError {
  if (code === "NOT_FOUND") {
    return new ApiError(404, "not_found", message, "The card or the target column was not found.");
  }
  if (code === "WIP_LIMIT") {
    return new ApiError(409, "state_conflict", message, "The target column is at its WIP limit. Send force: true as a board ADMIN to override.", "ส่ง force: true (ต้องเป็น ADMIN ของบอร์ด) เพื่อข้ามเพดาน");
  }
  return new ApiError(409, "state_conflict", message, "The card is not in a state that allows this move.");
}

/** AI ทำ/ย้อนทันที: เงื่อนไขเปลี่ยนก่อนเขียน = ไม่เขียน */
const atOnceGuard = (at: NonNullable<ApiActor["atOnce"]>) => async (tx: Prisma.TransactionClient): Promise<void> => {
  if (!(await at.recheckInTx(tx))) throw moveFailure("NEEDS_PERSON", "เงื่อนไขเพิ่งเปลี่ยน — ต้องให้คนยืนยันรายการนี้");
};

const cardsMove = defineKanbanOp({
  id: "cards.move",
  method: "POST",
  path: "/cards/{id}/move",
  kind: "write",
  action: "kanban.card.move",
  summary: "Move a card to another column and/or another position, by naming its new neighbours. `undoToken` for POST /undo (5 minutes, single use) puts it back in its old column and place with its old completion time; null when the card stayed in its column or the key has no owning user.",
  label: "ย้ายการ์ดงาน",
  tool: { name: "kanban_move_card", hint: "Use this to move a task to another column, for example into 'doing' or 'done'." },
  input: cardsMoveInput,
  test: "K1.15-S2.7",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const res = await moveCard(ctx, {
      cardId: params.id!,
      toColumnId: input.toColumnId,
      beforeCardId: input.beforeCardId ?? null,
      afterCardId: input.afterCardId ?? null,
      ...(input.force !== undefined ? { force: input.force } : {}),
      ...(actor.atOnce ? { atOnce: actor.atOnce } : {}), // B2d ◂
    });
    if (!res.ok) throw moveFailure(res.code, res.message);
    // K3f: ย้ายข้ามคอลัมน์ย้อนได้ตรงที่เดิมพร้อมเวลาเสร็จเดิม (ย้ายกลับเองด้วยคำสั่งนี้ = เวลาเสร็จเป็นตอนที่ย้าย) · ย้ายแล้ว ⇒ ออก token ไม่ได้ไม่ทำให้ล้ม
    const undo = res.from.columnId === res.card.columnId ? [] : [{ id: res.card.id, move: moveTrail(res.from, res.card.columnId) }];
    return {
      ok: true,
      cardId: res.card.id,
      columnId: res.card.columnId,
      position: res.position,
      placedAt: res.placedAt,
      completedAt: res.card.completedAt ? res.card.completedAt.toISOString() : null,
      undoToken: await issueCardSetUndoToken(ctx, "card.move", { boardId: res.card.boardId, cards: undo }).catch(() => null),
    };
  },
});

/**
 * สิทธิ์ของการย้ายข้ามบอร์ดและการย้อนกลับ (ตรวจทุกผู้เรียก ไม่ใช่แค่คีย์)
 * 🔴 ต้องมี `card.delete` (K3e C2): สำหรับทีมเดิม การ์ดหายไปเหมือนถูกเก็บ — ไม่งั้นคนที่เก็บการ์ดไม่ได้ย้ายงานทีมเข้าบอร์ดส่วนตัวของตัวเองได้
 */
const MOVE_TO_BOARD_ACTIONS = ["kanban.card.move", "kanban.card.create", "kanban.card.delete"];
function assertMayMoveToBoard(actor: ApiActor): void {
  const missing = MOVE_TO_BOARD_ACTIONS.filter((a) => !actor.can(a));
  if (missing.length === 0) return;
  throw nothingWritten(new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Moving a card to another board needs the permissions to move, create and archive cards.", `ต้องการสิทธิ์ ${missing.join(", ")}`));
}

/** เครื่องมือของเลขา/MCP (K3d) — ชั้นความเสี่ยง 4: เปลี่ยนว่าใครเห็นการ์ด */
export const CARD_MOVE_TO_BOARD_TOOL: ApiOpTool = { name: "kanban_move_card_to_board", hint: "Use this to move a task to a different board. For another column on the same board use kanban_move_card." };

const cardsMoveToBoard = defineKanbanOp({
  id: "cards.moveToBoard",
  method: "POST",
  path: "/cards/{id}/move-to-board",
  kind: "write",
  action: "kanban.card.move",
  summary:
    "Move a card to another board of the same task board system. Needs the EDITOR role on both boards and the permissions kanban.card.create and kanban.card.delete as well (the card leaves its old board as if archived). People, dates, checklists, comments, attachments and links go with the card; it gets a new card number (`from` holds the old place). Labels are matched by name: a missing label is created on the target board when the caller may manage labels (`createdLabels`), otherwise it comes off the card (`droppedLabels`). Custom field values follow when the target board has a field with the same name and type; the others are kept but not shown until the card goes back (`hiddenFields`). Members of the target board can see everything on the card afterwards, and people who cannot see that board lose it: `unseenAssignees` lists the people responsible who stay on the card but cannot open it any more (null for an API key whose creator cannot open the target board). `activeMirrors` counts mirrors on other boards, whose members keep seeing the card. 409 when either board or the card is archived, the target column is at its WIP limit, the card is a mirrored card, or the target board already holds a mirror of it. `undoToken` for POST /undo takes the move back (5 minutes, single use; null when the key has no owning user) as long as nobody moved or archived the card since; labels created on the target board stay there.",
  label: "ย้ายการ์ดไปบอร์ดอื่น",
  // tool: CARD_MOVE_TO_BOARD_TOOL,
  input: z
    .object({
      boardId: z.string().min(1).max(40).describe("Board the card moves to (GET /boards: `viewerCan.createCard` says where this is possible)."),
      columnId: z.string().min(1).max(40).optional().describe("Column of that board. Default: its first column."),
      beforeCardId: z.string().max(40).nullable().optional().describe("Put the card immediately before this card of the target column. Default: at the end."),
      afterCardId: z.string().max(40).nullable().optional().describe("Put the card immediately after this card. Ignored when beforeCardId is given."),
    })
    .strict(),
  test: "NK3D-1.1",
  async handler({ actor, params, input }) {
    assertMayMoveToBoard(actor);
    const ctx = kanbanCtxOf(actor);
    const res = await moveCardToBoard(ctx, { cardId: params.id!, toBoardId: input.boardId, toColumnId: input.columnId ?? null, beforeCardId: input.beforeCardId ?? null, afterCardId: input.afterCardId ?? null, mayCreateLabels: actor.can(LABEL_ACTION) });
    if (!res.ok) throw nothingWritten(moveToBoardFailure(res.code, res.message)); // ยังไม่เขียนอะไร ⇒ แก้เหตุแล้วส่งรหัสกันซ้ำเดิมได้
    // ย้ายสำเร็จแล้ว ⇒ ออก token ไม่ได้ต้องไม่ทำให้ดูเหมือนล้ม (เหมือน cards.archive)
    const undoToken = ctx.actorUserId ? await issueMoveToBoardUndoToken(ctx, ctx.actorUserId, res.undo).catch(() => null) : null;
    const { id, boardId, columnId, cardNo, position, completedAt } = res.card;
    return { ok: true, cardId: id, boardId, boardName: res.boardName, columnId, cardNo, position, placedAt: res.placedAt, completedAt: completedAt?.toISOString() ?? null, from: res.from, createdLabels: res.createdLabels, droppedLabels: res.droppedLabels, hiddenFields: res.hiddenFields, unseenAssignees: (await seesBoardMembers(actor, boardId)) ? await assigneesWhoCannotOpen(ctx, id).catch(() => null) : null, activeMirrors: res.activeMirrors, undoToken };
  },
});

const MOVE_TO_BOARD_EN: Record<Exclude<MoveToBoardFailCode, "NOT_FOUND" | "SAME_BOARD">, string> = {
  CARD_ARCHIVED: "The card is archived.",
  BOARD_ARCHIVED: "One of the two boards is archived. Restore it first.",
  MIRROR: "A mirrored card cannot move to another board. Move the source card, or mirror it to that board.",
  HAS_MIRROR: "The target board already holds a mirror of this card. Archive that mirror first.",
  WIP_LIMIT: "The target column is at its WIP limit.",
  CHANGED: "Someone moved this card first. Read it again.",
};
function moveToBoardFailure(code: MoveToBoardFailCode, message: string): ApiError {
  if (code === "NOT_FOUND") return new ApiError(404, "not_found", message, "The target column was not found on that board.");
  if (code === "SAME_BOARD") return new ApiError(422, "validation", message, "The card is already on that board. Use POST /cards/{id}/move.", undefined, [{ path: "boardId", message }]);
  return new ApiError(409, "state_conflict", message, MOVE_TO_BOARD_EN[code]);
}

const dangerInput = z.object({ reason: z.string().min(5).describe("Why the card is being archived. Stored in the audit log.") }).strict();

const cardsArchive = defineKanbanOp({
  id: "cards.archive",
  method: "DELETE",
  path: "/cards/{id}",
  kind: "danger",
  action: "kanban.card.delete",
  summary:
    "Archive a card. It leaves the board and lives in the board archive until restored. The answer carries `undoToken` for POST /undo (5 minutes, single use; null when the key has no owning user).",
  label: "เก็บการ์ดเข้าคลัง",
  tool: { name: "kanban_archive_card", hint: "Use this when a task should disappear from the board.", risk: "DESTRUCTIVE" },
  input: dangerInput,
  test: "K1.15-S2.12",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    const card = await archiveCard(ctx, params.id!, actor.atOnce ? { guardInTx: atOnceGuard(actor.atOnce) } : {}); // B2-R4: AI ย้อนการสร้างของตัวเอง ◂
    // K2a: token เลิกทำแบบเดียวกับปุ่มเว็บ (ช่องใหม่ช่องเดียว) · คีย์รุ่นเก่าที่ไม่รู้ผู้ออก = null
    //   🔴 การ์ดถูกเก็บไปแล้ว ⇒ ออก token ไม่สำเร็จต้องไม่ทำให้คำสั่งดูเหมือนล้ม (กู้ด้วย cards.restore ได้เสมอ)
    const undoToken = ctx.actorUserId ? await issueArchiveUndoToken(ctx, ctx.actorUserId, card.id).catch(() => null) : null;
    return { ...cardRow(card), undoToken };
  },
});

// K3d: คำสั่งเดิมที่จอแอปใช้ เตรียมไว้ให้ฐานเปิด (ชั้น 2) — วิธีเปิดเหมือนด้านล่าง (K3b)
export const CARD_RESTORE_TOOL: ApiOpTool = { name: "kanban_restore_card", hint: "Use this to bring a task back from the archive. Find it with kanban_list_archived." };
export const CARD_DUPLICATE_TOOL: ApiOpTool = { name: "kanban_duplicate_card", hint: "Use this when someone wants the same task again as a separate card." };

const cardsRestore = defineKanbanOp({
  id: "cards.restore",
  method: "POST",
  path: "/cards/{id}/restore",
  kind: "write",
  action: "kanban.card.delete",
  summary: "Bring an archived card back onto the board, at the end of its column. A card that is not archived is left exactly as it is.",
  label: "กู้การ์ดคืน",
  // tool: CARD_RESTORE_TOOL,
  test: "K1.15-S1.3",
  async handler({ actor, params }) {
    const card = await hideNotFound(CARD_NOT_FOUND_TH, () => restoreCard(kanbanCtxOf(actor), params.id!));
    return cardRow(card);
  },
});

const cardsDuplicate = defineKanbanOp({
  id: "cards.duplicate",
  method: "POST",
  path: "/cards/{id}/duplicate",
  kind: "write",
  action: "kanban.card.create",
  summary: "Copy a card (description, dates, labels, assignees and checklists) into the same column.",
  label: "ทำสำเนาการ์ด",
  // tool: CARD_DUPLICATE_TOOL,
  test: "K1.15-S1.3",
  async handler({ actor, params }) {
    const card = await boardOpenOrRetry(() => duplicateCard(kanbanCtxOf(actor), params.id!));
    return cardRow(card);
  },
});

const cardsMirrorInput = z
  .object({
    toBoardId: z.string().min(1).max(40).describe("Board to reflect this card onto (must not be the card's own board)."),
    toColumnId: z.string().max(40).optional().describe("Column on the target board. Defaults to the board's first column."),
  })
  .strict();

// K3.7 — สะท้อนการ์ดไปบอร์ดอื่น: EDITOR ทั้ง 2 บอร์ด (ตรวจใน mirrorCard เอง) · idempotent (มีอยู่แล้ว → คืน id เดิม)
const cardsMirror = defineKanbanOp({
  id: "cards.mirror",
  method: "POST",
  path: "/cards/{id}/mirror",
  kind: "write",
  action: "kanban.card.create",
  summary: "Reflect a card onto another board — one shared task, editable from either board. Not for cards that are already a mirror.",
  label: "สะท้อนการ์ด",
  input: cardsMirrorInput,
  test: "K3.7-S2.1",
  async handler({ actor, params, input }) {
    await assertCardEditor(actor, params.id!); // K3n L-a: `mirrorCard` ตรวจ "เป็นใบสะท้อน/บอร์ดเดียวกัน" ก่อนบทบาท ⇒ 422 จะยืนยันการ์ดบนบอร์ดลับ
    const res = await boardOpenOrRetry(() => mirrorCard(kanbanCtxOf(actor), { cardId: params.id!, toBoardId: input.toBoardId, toColumnId: input.toColumnId ?? null }));
    return { ok: true, mirrorId: res.mirrorId, boardId: res.boardId, boardName: res.boardName, cardNo: res.cardNo };
  },
});

const cardsComplete = defineKanbanOp({
  id: "cards.complete",
  method: "POST",
  path: "/cards/{id}/complete",
  kind: "write",
  action: "kanban.card.move",
  summary: "Mark a card done by moving it into the board's done column.",
  label: "ทำเครื่องหมายว่าเสร็จ",
  tool: { name: "kanban_complete_card", hint: "Use this when someone says a task is finished." },
  test: "K1.15-S1.3",
  async handler({ actor, params }) {
    const res = await completeCard(kanbanCtxOf(actor), params.id!);
    if (!res.ok) {
      if (res.code === "NO_DONE_COLUMN") {
        throw new ApiError(409, "state_conflict", res.message, "This board has no column flagged as the done column.");
      }
      throw moveFailure(res.code, res.message);
    }
    return { ok: true, cardId: params.id!, fromColumnId: res.fromColumnId, undoToken: res.undoToken };
  },
});

const CARD_NOT_FOUND_TH = "ไม่พบการ์ดนี้";

/** เครื่องมือของเลขา/MCP (K3b) — ชั้นความเสี่ยง 2: คู่กับ `cards.complete` */
export const CARD_REOPEN_TOOL: ApiOpTool = {
  name: "kanban_reopen_card",
  hint: "Use this when a task that was marked done turns out not to be finished. To put it in a specific column use kanban_move_card instead.",
};

const cardsReopen = defineKanbanOp({
  id: "cards.reopen",
  method: "POST",
  path: "/cards/{id}/reopen",
  kind: "write",
  action: "kanban.card.move",
  summary:
    "Take back 'done' on a card, however long ago it was completed. The card goes back to the last column it was in before the done column, or to the first column that is not a done column when that one is gone; the completion time is cleared. A card that is not done is left as it is (`changed: false`). 409 when that column is at its WIP limit or the card is archived: use POST /cards/{id}/move or /restore.",
  label: "ยกเลิกทำเสร็จ (เปิดงานใหม่)",
  // 🔴 เปิดเครื่องมือ = เอา `//` หน้าบรรทัดล่างออก **พร้อมกับ** เติม "kanban_reopen_card" ในสกิล `tasks` ของ `src/lib/ai/skills.ts` (ไฟล์กลางของฐาน)
  // tool: CARD_REOPEN_TOOL,
  test: "NK3B-4.1",
  async handler({ actor, params }) {
    const res = await hideNotFound(CARD_NOT_FOUND_TH, () => reopenCard(kanbanCtxOf(actor), params.id!));
    if (!res.ok) {
      if (res.code === "NO_OPEN_COLUMN") throw nothingWritten(new ApiError(409, "state_conflict", res.message, "Every active column of this board is a done column.")); // K3d (N4): ยังไม่เขียนอะไร เหมือน WIP_LIMIT
      // ยังไม่ได้ย้ายอะไร ⇒ ไม่จำคำตอบนี้ไว้กับรหัสกันซ้ำ (คอลัมน์ว่างแล้วส่งซ้ำได้)
      if (res.code === "WIP_LIMIT") throw nothingWritten(new ApiError(409, "state_conflict", res.message, "The previous column is at its WIP limit. Move the card to another column with POST /cards/{id}/move."));
      throw moveFailure(res.code, res.message);
    }
    return { ok: true, cardId: params.id!, columnId: res.columnId, columnName: res.columnName, completedAt: null, changed: res.changed };
  },
});

const assigneesInput = z
  .object({
    userIds: z.array(z.string().min(1).max(40)).max(20).describe("Complete list of user ids responsible for this card (from GET /boards/{id}/assignees). The first one owns the legacy single-assignee field."),
  })
  .strict();

const cardsAssignees = defineKanbanOp({
  id: "cards.assignees.set",
  method: "PUT",
  path: "/cards/{id}/assignees",
  kind: "write",
  action: "kanban.card.update",
  summary: "Replace the list of people responsible for a card. Everyone newly added is notified.",
  label: "ตั้งผู้รับผิดชอบการ์ด",
  tool: { name: "kanban_assign_card", hint: "Use this to give a task to one or more staff members." },
  input: assigneesInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    await assertCardEditor(actor, params.id!); // service ไม่ตรวจบทบาทให้ (ก1)
    const res = await setCardAssignees(kanbanCtxOf(actor), params.id!, input.userIds);
    return { ok: true, cardId: params.id!, assigneeUserIds: res.assigneeUserIds, added: res.added };
  },
});

// ── K3b: ส่งส่วนต่างแทนทั้งชุด — จอที่ข้อมูลเก่าและ agent สองตัวแก้พร้อมกันไม่ทับกัน (ต่างจาก `.set`) ──
//    ทางหลัก = `.change {add, remove}` (จอแอป + เครื่องมือ) · `.add` / `.remove` ทีละรายการสำหรับผู้เชื่อมต่อ REST — ตรรกะตัวเดียวกัน ไม่เปิดเป็นเครื่องมือแยก
//    กติกาเดียวกับ `.set` ทุกข้อ (`changeAssignees` / `changeCardLabels`) · ทำซ้ำ = 200 `changed: false`
//    🔴 เปิดเครื่องมือ = เอา `//` หน้าบรรทัด `tool:` ออก **พร้อมกับ** เติมชื่อในสกิล `tasks` ของ `src/lib/ai/skills.ts` (ไฟล์กลางของฐาน)

/** เครื่องมือของเลขา/MCP (K3b) — ชั้นความเสี่ยง 2: สลับ add/remove = ย้อนกลับ */
export const CARD_CHANGE_ASSIGNEES_TOOL: ApiOpTool = { name: "kanban_change_assignees", hint: "Use this to add people to a task or take people off it without touching the others. Get the user ids from kanban_list_assignees." };
export const CARD_CHANGE_LABELS_TOOL: ApiOpTool = { name: "kanban_change_labels", hint: "Use this to put labels on a task or take labels off it without touching the others, for example urgent." };

/** `{ add, remove }` — อย่างน้อย 1 รายการ · ตัวเดียวกันอยู่สองฝั่งไม่ได้ (ไม่รู้ว่าผู้เรียกต้องการอะไร) */
const changeInput = (what: string, from: string) => {
  const ids = z.array(z.string().min(1).max(40)).max(20).optional();
  return z
    .object({ add: ids.describe(`${what} to put on the card (from ${from}). Already there = no change.`), remove: ids.describe(`${what} to take off the card. Not there = no change.`) })
    .strict()
    .refine((v) => (v.add?.length ?? 0) + (v.remove?.length ?? 0) > 0, "Send at least one id in add or remove.")
    .refine((v) => !v.add?.some((x) => v.remove?.includes(x)), "The same id cannot be in both add and remove.");
};

const cardsAssigneesChange = defineKanbanOp({
  id: "cards.assignees.change",
  method: "PATCH",
  path: "/cards/{id}/assignees",
  kind: "write",
  action: "kanban.card.update",
  summary:
    "Add and take off people responsible for a card in one step, leaving everyone else as they are now, even if somebody else changed the list since you read it. All or nothing. Answers the full list, the main person first, plus `added` and `removed` (who really changed) and `changed`. To take the step back, swap those two; the main person may differ afterwards. Newly added people are notified. On a mirrored card the change is made on the source card.",
  label: "เพิ่ม/เอาออกผู้รับผิดชอบการ์ด",
  // tool: CARD_CHANGE_ASSIGNEES_TOOL,
  input: changeInput("User ids", "GET /boards/{id}/assignees"),
  test: "NK3B-3.16",
  async handler({ actor, params, input }) {
    return changePeople(actor, params.id!, input);
  },
});

/** ทางเดียวของ `.change` `.add` `.remove` — ผู้ดู/คนนอกบอร์ดถูกปฏิเสธก่อนแตะข้อมูล (service ไม่ตรวจบทบาทให้) */
async function changePeople(actor: ApiActor, cardId: string, change: ListChange) {
  await assertCardEditor(actor, cardId);
  const res = await changeCardAssignees(kanbanCtxOf(actor), cardId, change);
  return { ok: true, cardId, assigneeUserIds: res.assigneeUserIds, added: res.added, removed: res.removed, changed: res.changed };
}

const cardsAssigneesAdd = defineKanbanOp({
  id: "cards.assignees.add",
  method: "POST",
  path: "/cards/{id}/assignees",
  kind: "write",
  action: "kanban.card.update",
  summary: "Add one person to the people responsible for a card; everyone already there stays. The person is notified. Adding someone who is already there changes nothing (`changed: false`). On a mirrored card the change is made on the source card.",
  label: "เพิ่มผู้รับผิดชอบการ์ด",
  input: z.object({ userId: z.string().min(1).max(40).describe("User id of a staff member of this shop (from GET /boards/{id}/assignees).") }).strict(),
  test: "NK3B-3.1",
  async handler({ actor, params, input }) {
    return changePeople(actor, params.id!, { add: [input.userId] });
  },
});

const cardsAssigneesRemove = defineKanbanOp({
  id: "cards.assignees.remove",
  method: "DELETE",
  path: "/cards/{id}/assignees/{userId}",
  kind: "write",
  action: "kanban.card.update",
  summary: "Take one person off a card; everyone else stays. Removing someone who is not on the card changes nothing (`changed: false`). On a mirrored card the change is made on the source card.",
  label: "เอาผู้รับผิดชอบออกจากการ์ด",
  test: "NK3B-3.3",
  async handler({ actor, params }) {
    return changePeople(actor, params.id!, { remove: [params.userId!] });
  },
});

const labelsInput = z
  .object({
    labelIds: z.array(z.string().min(1).max(40)).max(20).describe("Complete list of label ids of this board (from GET /boards/{id}/labels)."),
  })
  .strict();

const cardsLabels = defineKanbanOp({
  id: "cards.labels.set",
  method: "PUT",
  path: "/cards/{id}/labels",
  kind: "write",
  action: "kanban.card.update",
  summary: "Replace the labels on a card.",
  label: "ตั้งป้ายกำกับของการ์ด",
  tool: { name: "kanban_set_labels", hint: "Use this to tag a task, for example as urgent." },
  input: labelsInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    // ปุ่มเว็บใช้ `kanban.label.manage` · `op.action` เป็น `card.update` มาแต่เดิม ⇒ คนต้องมีทั้งคู่ คีย์เหมือนเดิม (ก2)
    if (actor.kind === "user") assertLabelManage(actor, LABEL_DENY_TH);
    await assertCardEditor(actor, params.id!); // service ไม่ตรวจบทบาทให้
    const labelIds = await setCardLabels(kanbanCtxOf(actor), params.id!, input.labelIds);
    return { ok: true, cardId: params.id!, labelIds };
  },
});

const LABEL_DENY_TH = "คุณไม่มีสิทธิ์จัดการป้ายกำกับในบอร์ดงาน";

const cardsLabelsChange = defineKanbanOp({
  id: "cards.labels.change",
  method: "PATCH",
  path: "/cards/{id}/labels",
  kind: "write",
  action: "kanban.card.update",
  summary:
    "Put on and take off labels of a card in one step, leaving the other labels as they are now, even if somebody else changed them since you read the card. All or nothing. Answers the full list of label ids, plus `added` and `removed` (what really changed) and `changed`. On a mirrored card the labels must belong to the board of the source card.",
  label: "ติด/เอาออกป้ายของการ์ด",
  // tool: CARD_CHANGE_LABELS_TOOL,
  input: changeInput("Label ids", "GET /boards/{id}/labels"),
  test: "NK3B-3.17",
  async handler({ actor, params, input }) {
    return changeLabels(actor, params.id!, input);
  },
});

/** เหมือน `changePeople` + สิทธิ์จัดการป้ายเท่าปุ่มเว็บ (คนต้องมีทั้งคู่ · คีย์ใช้ scope ของ op) */
async function changeLabels(actor: ApiActor, cardId: string, change: ListChange) {
  if (actor.kind === "user") assertLabelManage(actor, LABEL_DENY_TH);
  await assertCardEditor(actor, cardId);
  const res = await changeCardLabelSet(kanbanCtxOf(actor), cardId, change);
  return { ok: true, cardId, labelIds: res.labelIds, added: res.added, removed: res.removed, changed: res.changed };
}

const cardsLabelsAdd = defineKanbanOp({
  id: "cards.labels.add",
  method: "POST",
  path: "/cards/{id}/labels",
  kind: "write",
  action: "kanban.card.update",
  summary: "Put one label on a card; the labels already there stay. Adding a label that is already there changes nothing (`changed: false`). On a mirrored card the label must belong to the board of the source card.",
  label: "ติดป้ายให้การ์ด",
  input: z.object({ labelId: z.string().min(1).max(40).describe("Label id of this board (from GET /boards/{id}/labels).") }).strict(),
  test: "NK3B-3.7",
  async handler({ actor, params, input }) {
    return changeLabels(actor, params.id!, { add: [input.labelId] });
  },
});

const cardsLabelsRemove = defineKanbanOp({
  id: "cards.labels.remove",
  method: "DELETE",
  path: "/cards/{id}/labels/{labelId}",
  kind: "write",
  action: "kanban.card.update",
  summary: "Take one label off a card; the other labels stay. Removing a label that is not on the card changes nothing (`changed: false`). On a mirrored card the change is made on the source card.",
  label: "เอาป้ายออกจากการ์ด",
  test: "NK3B-3.7",
  async handler({ actor, params }) {
    return changeLabels(actor, params.id!, { remove: [params.labelId!] });
  },
});

const activityInput = z
  .object({
    take: z.coerce.number().int().min(1).max(100).optional().describe("How many entries to return. Default 20."),
    cursor: z.string().max(200).optional().describe("`nextCursor` of the previous page."),
  })
  .strict();

const cardsActivity = defineKanbanOp({
  id: "cards.activity",
  method: "GET",
  path: "/cards/{id}/activity",
  kind: "read",
  action: "kanban.board.read",
  summary: "History of one card, newest first.",
  label: "ประวัติของการ์ด",
  input: activityInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    const page = await listCardActivity(kanbanCtxOf(actor), params.id!, {
      take: input.take,
      cursor: input.cursor ?? null,
    });
    return { items: page.items, nextCursor: page.nextCursor };
  },
});

// ───────────────────────── K2.12: ค่าฟิลด์กำหนดเอง + กำหนดส่งซ้ำ ─────────────────────────

const cardsFieldsSetInput = z
  .object({
    value: z
      .union([z.string().max(500), z.number(), z.boolean()])
      .nullable()
      .describe("Value matching the field's type (text/number/checkbox/select option/ISO date string). null clears the value."),
    ifContentVersion: z.string().min(1).max(40).optional().describe("`contentVersion` of this field in `customFields` of GET /cards/{id}, or of the answer to your previous change. If the value was changed since, nothing is written and the answer is 409 `state_conflict`. Other fields of the card do not count. Leave out to write anyway."),
  })
  .strict();

const cardsFieldsSet = defineKanbanOp({
  id: "cards.fields.set",
  method: "PUT",
  path: "/cards/{id}/fields/{fieldId}",
  kind: "write",
  action: "kanban.card.update",
  summary: "Set (or clear with null) the value of one custom field on a card.",
  label: "ตั้งค่าฟิลด์กำหนดเองของการ์ด",
  input: cardsFieldsSetInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const cardId = params.id!;
    const fieldId = params.fieldId!;
    let value: unknown = input.value ?? null;
    if (value !== null) {
      // ต้องรู้ชนิดฟิลด์ก่อนแปลงสตริงวันที่ให้เป็น Date จริง (`fields.ts#coerceValue` รับ Date instance
      // ของชนิด DATE เท่านั้น) — เรียกผ่าน service เดิม ไม่ query prisma ตรง ๆ (กติกาข้อ 1 ของโมดูล ops/*)
      const existing = await getCardFieldValues(ctx, kanbanActorOf(actor), cardId);
      const field = existing.find((f) => f.fieldId === fieldId);
      if (field?.type === "DATE" && typeof value === "string") {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) {
          throw new ApiError(422, "validation", "รูปแบบวันที่ไม่ถูกต้อง", "value must be a valid ISO-8601 date for this field.", undefined, [
            { path: "value", message: "must be a valid date" },
          ]);
        }
        value = d;
      }
    }
    return staleFieldOr409("อ่านการ์ดใหม่แล้วลองอีกครั้ง (GET /cards/{id})", () => setCardFieldValue(ctx, kanbanActorOf(actor), cardId, fieldId, value, { ifContentVersion: input.ifContentVersion }));
  },
});

const cardsRecurrenceSetInput = z
  .object({
    rule: z
      .string()
      .max(120)
      .nullable()
      .describe("RRULE subset: FREQ=DAILY[;INTERVAL=n] | FREQ=WEEKLY;BYDAY=MO,TH[;INTERVAL=n] | FREQ=MONTHLY;BYMONTHDAY=d[;INTERVAL=n]. null clears the recurrence."),
  })
  .strict();

const cardsRecurrenceSet = defineKanbanOp({
  id: "cards.recurrence.set",
  method: "PUT",
  path: "/cards/{id}/recurrence",
  kind: "write",
  action: "kanban.card.update",
  summary: "Set (or clear with null) the recurrence rule of a card. The card must already have a due date. 409 on a mirrored card (use the source card) and when setting a rule on a card that a repeating card created (use that card): it would never repeat.",
  label: "ตั้งกำหนดส่งซ้ำของการ์ด",
  input: cardsRecurrenceSetInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const why = await whyCannotRepeat(ctx, params.id!, input.rule ?? null);
    if (why) throw nothingWritten(new ApiError(409, "state_conflict", why, "A rule on this card has no effect: it is a mirror, or it was created by a repeating card. Nothing was changed."));
    await setCardRecurrence(ctx, kanbanActorOf(actor), params.id!, input.rule ?? null);
    return { ok: true, cardId: params.id!, rule: input.rule ?? null, label: input.rule ? describeRecurrence(input.rule) : null };
  },
});

// ───────────────────── K3.5: อ่านการ์ดฉบับเต็ม + ตั้งกำหนดส่ง (เครื่องมือ AI §8.2) ─────────────────────
// 🔴 ทำไมต้องมี `cards.detail` ทั้งที่มี `cards.get` อยู่แล้ว: `cards.get` คืน `CardDetailDto` ซึ่งเป็น
//    "ส่วนที่หน้าบอร์ดยังไม่มี" (ไม่มีชื่อการ์ด/บอร์ด/คอลัมน์/ผู้รับผิดชอบ · รายละเอียดเป็น HTML)
//    ผู้ช่วย AI กับผู้เชื่อมต่อภายนอกต้องการ "การ์ดทั้งใบเป็นข้อความล้วน" ในคำขอเดียว ⇒ op แยกตัว
//    (สัญญาของ `cards.get` เป็นของหน้าจอมาตั้งแต่ K1.15 — เปลี่ยนรูปร่างมันคือการหักสัญญาผู้เชื่อมต่อเดิม)

const cardsDetail = defineKanbanOp({
  id: "cards.detail",
  method: "GET",
  path: "/cards/{id}/detail",
  kind: "read",
  action: "kanban.board.read",
  summary:
    "Read one card in full: description as plain text, board and column, assignees, due date, labels, checklists with their items, the 20 latest comments, attachments, the columns of the board and the Lekha records the card is linked to. Checklists, items, comments and attachments carry the ids other calls need. `role` is the caller's role on the board and `viewerCan` says what the caller can actually do with this card (permission and role together); both are null when the caller is not known. On a mirrored card (`isMirror`) the content, people and labels are those of the source card, while board, column and completion are of the card you opened; `sourceArchived` means the content cannot be changed. `viewerCan.saveAsTemplate` is false for a card that comes from HR records. Attachments have no `url` when read through an assistant tool. `viewerCan.complete` does not look at the board: completing still answers 409 when the board has no done column. `reminderSentAt` = when people were reminded that the current due date is near (null = not yet); moving the due date clears it. For an API key it is also null when the person who created the key cannot open the board of the card, a board it is mirrored on or a board it was moved from.",
  label: "อ่านการ์ดฉบับเต็ม",
  tool: {
    name: "kanban_card_detail",
    hint: "Use this before answering any question about one specific task, or before drafting a reply about it.",
  },
  test: "K3.5-S2.1",
  async handler({ actor, params }) {
    const d = await getCardFullDetail(kanbanCtxOf(actor), params.id!);
    // K3c (C5): ลิงก์ไฟล์เปิดได้โดยไม่ล็อกอินและไม่หมดอายุ ⇒ ไม่ออกทางเครื่องมือจนกว่า ก7 จะมีลิงก์หมดอายุ (`K3-risk-table.md`) · จอแอป/REST ได้เหมือนเดิม
    const attachments = viaAssistant(actor) ? d.attachments.map(({ url: _url, ...a }) => a) : d.attachments;
    return { ...d, attachments, ...(await viewerOf(actor, params.id!, { archived: d.status === "ARCHIVED", sourceArchived: d.sourceArchived, isMirror: d.isMirror })) };
  },
});

const cardsSetDueInput = z
  .object({
    dueAt: isoDate.nullable().describe("Due date and time. null clears the due date."),
    startAt: isoDate.nullable().optional().describe("Start date and time."),
    reminderMinutesBefore: z
      .number()
      .int()
      .min(0)
      .max(43200)
      .nullable()
      .optional()
      .describe("Remind the people responsible this many minutes before the due time."),
  })
  .strict();

const cardsSetDue = defineKanbanOp({
  id: "cards.setDue",
  method: "POST",
  path: "/cards/{id}/due",
  kind: "write",
  action: "kanban.card.update",
  summary: "Set or clear the due date of a card, with an optional start date and reminder.",
  label: "ตั้งกำหนดส่งของการ์ด",
  tool: { name: "kanban_set_due", hint: "Use this when someone says when a task has to be finished." },
  input: cardsSetDueInput,
  test: "K3.5-S3.1",
  async handler({ actor, params, input }) {
    const card = await updateCardFields(kanbanCtxOf(actor), params.id!, {
      dueAt: toDate(input.dueAt) ?? null,
      ...(input.startAt !== undefined ? { startAt: toDate(input.startAt) ?? null } : {}),
      ...(input.reminderMinutesBefore !== undefined ? { reminderMinutesBefore: input.reminderMinutesBefore } : {}),
    });
    return updatedCard(kanbanCtxOf(actor), card);
  },
});

// ───────────────────────── K2a: เลิกทำ · หลายใบพร้อมกัน ─────────────────────────

// K3f: เตรียมไว้ให้ฐานเปิด (วิธีเปิด: หัวไฟล์ `ops/misc.ts`) · ชั้นของ `undo` ตาม `KanbanUndoToken.kind` — ตารางใน K3f-notes.md
export const UNDO_TOOL: ApiOpTool = { name: "kanban_undo", hint: "Use this right after a change that returned an undoToken, when the person says it was a mistake." };
/** ชั้น 2 → 3 */
export const CARDS_BULK_TOOL: ApiOpTool = { name: "kanban_bulk_update_cards", hint: "Use this to move, assign, label or set the due date of many tasks of one board at once. For one task use the single-task tools." };
/** ชั้น 4 */
export const CARDS_BULK_ARCHIVE_TOOL: ApiOpTool = { name: "kanban_bulk_archive_cards", hint: "Use this to put many tasks of one board in the archive at once.", risk: "DESTRUCTIVE" };

/** สิทธิ์ของคนที่ย้อนชุด (ตรวจซ้ำ เผื่อถูกถอนใน 5 นาที) = สิทธิ์ของคำสั่งไป · คีย์ต้องมีเท่าคำสั่งไปด้วย (ย้าย/เก็บ) */
function assertMayUndoSet(actor: ApiActor, kind: string, payload: unknown): void {
  const main = kind === "card.move" ? "kanban.card.move" : "kanban.card.update";
  if (!actor.can(main)) throw nothingWritten(new ApiError(403, "scope_missing", actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้", "Undoing this needs the permission of the command being undone.", `ต้องการสิทธิ์ ${main}`));
  if (kind === "cards.bulkArchive") assertKeyScope(actor, "kanban.card.delete");
  if (kind === "cards.bulk" && (payload as CardSetUndo).cards.some((c) => c.move)) assertKeyScope(actor, "kanban.card.move");
}

const undoOp = defineKanbanOp({
  id: "undo",
  method: "POST",
  path: "/undo",
  kind: "write",
  // เท่าปุ่ม "เลิกทำ" บนเว็บ: ชั้น 1 แค่อ่านบอร์ดได้ — ด่านจริงคือเจ้าของ token + บทบาท EDITOR ใน moveCard/restoreCard
  action: "kanban.board.read",
  summary:
    "Undo completing, archiving or moving a card, moving it to another board, creating a label nobody used yet, or a whole bulk change (`restored` counts the cards taken back; `skipped` lists cards somebody changed since, which are left alone), with the `undoToken` that call returned. Works once, within 5 minutes, and only for the user it was issued to; otherwise 409 `state_conflict`. A key also needs the scope of the command being undone: kanban.card.move for complete, kanban.card.delete for archive, kanban.card.move, kanban.card.create and kanban.card.delete for a move to another board (people need these too), kanban.label.manage for a label. 409 when the board of the card is archived; the token stays valid.",
  label: "เลิกทำ",
  // tool: UNDO_TOOL,
  input: z.object({ token: z.string().min(1).max(100).describe("`undoToken` from POST /cards/{id}/complete, POST /cards/{id}/move, POST /cards/{id}/move-to-board, DELETE /cards/{id}, POST /boards/{id}/labels or the two bulk calls.") }).strict(),
  test: "NK2A-13.S1",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    const res = await undoDetailed(ctx, input.token, async (kind, payload) => {
      if (kind === "label.create") {
        if (!actor.can(LABEL_ACTION)) throw nothingWritten(new ApiError(403, "scope_missing", actor.denyMessageTh ?? LABEL_DENY_TH, "Undoing this needs the permission of the command being undone.", `ต้องการสิทธิ์ ${LABEL_ACTION}`));
        return;
      }
      if (kind === "card.moveToBoard") assertMayMoveToBoard(actor);
      else if (kind === "card.archive" || kind === "card.complete") assertKeyScope(actor, kind === "card.archive" ? "kanban.card.delete" : "kanban.card.move");
      else assertMayUndoSet(actor, kind, payload);
      // K3l: บอร์ดในคลัง = 409 ก่อน token ถูกใช้ — กู้บอร์ดแล้วยังย้อนได้ (ถ้ายังไม่หมดเวลา)
      const p = payload as { cardId?: string; boardId?: string } | null;
      await boardOpenOrRetry(async () => {
        if (p?.cardId) await assertNotShelved(ctx, "card", p.cardId, "EDITOR");
        if (p?.boardId) await assertNotShelved(ctx, "board", p.boardId, "EDITOR");
      });
    });
    if (res.ok) return res;
    if (res.code === "MOVE_REJECTED") {
      throw new ApiError(409, "state_conflict", `เลิกทำไม่ได้ — ${res.message}`, "It could not be taken back: something changed since. A card that could not go back to its previous place can be moved with POST /cards/{id}/move or /move-to-board instead.");
    }
    throw new ApiError(409, "state_conflict", "เลิกทำไม่ได้แล้ว (อาจใช้ไปแล้วหรือหมดเวลา)", "This undo token is unknown, expired, already used or not yours.");
  },
});

const bulkIds = z
  .array(z.string().min(1).max(40))
  .min(1)
  .max(KANBAN_LIMITS.bulkMax)
  .describe(`Cards to change, all on this board. Up to ${KANBAN_LIMITS.bulkMax}. One id that is not on the board rejects the whole call, unless skipProblems is true.`);
const userIdList = z.array(z.string().min(1).max(40)).min(1).max(20);
const labelIdList = z.array(z.string().min(1).max(40)).min(1).max(20);

/** K3f — ใบที่ทำไม่ได้: ปริยาย = ปฏิเสธทั้งคำสั่ง (สัญญาเดิม) · `true` = ข้ามใบนั้น บอกเหตุใน `skipped` */
const skipProblems = z
  .boolean()
  .optional()
  .describe("false (default): one card that cannot take the change rejects the whole call. true: such cards are left alone and listed in `skipped` with the reason, the rest are changed. A card that is not on this board, whatever the cause, is reported the same way.");

const cardsBulkInput = z
  .object({
    cardIds: bulkIds,
    toColumnId: z.string().min(1).max(40).optional().describe("Move every card to this column of the same board. A key also needs the scope kanban.card.move."),
    addAssigneeUserIds: userIdList.optional().describe("People to add to every card."),
    removeAssigneeUserIds: userIdList.optional().describe("People to take off every card."),
    addLabelIds: labelIdList.optional().describe("Labels of this board to add to every card."),
    removeLabelIds: labelIdList.optional().describe("Labels to take off every card."),
    dueAt: isoDate.nullable().optional().describe("Due date and time for every card. null clears it."),
    skipProblems,
  })
  .strict()
  .refine((v) => Object.entries(v).some(([k, x]) => k !== "cardIds" && k !== "skipProblems" && x !== undefined), "Send at least one change besides cardIds.");

/** ตรวจครบก่อน (`assertBulkTargets` + `findBulkProblem`) แล้วเรียกตัวเดียวกับหน้าเว็บ · เหตุผลรายใบกรองข้อความเทคนิคออก */
async function runBulk(actor: ApiActor, boardId: string, cardIds: string[], patch: BulkUpdatePatch, skip = false): Promise<BulkUpdateResult & { ok: true; undoToken: string | null }> {
  const deadline = Date.now() + BULK_BUDGET.ms;
  const ctx = kanbanCtxOf(actor);
  const wanted = [...new Set(cardIds)];
  const onBoard = new Map((await assertBulkTargets(ctx, boardId, wanted, patch, { allowMissing: skip })).map((c) => [c.id, c]));
  const left: BulkUpdateResult["skipped"] = wanted.filter((id) => !onBoard.has(id)).map((id) => ({ id, reason: "ไม่พบการ์ดนี้ในบอร์ดนี้" }));
  let cards = wanted.flatMap((id) => onBoard.get(id) ?? []);
  let problem = await findBulkProblem(ctx, cards, patch);
  while (skip && problem) {
    const out = new Set(cards.filter((c) => problem!.cardIds.includes(c.id)).slice(problem.room ?? 0).map((c) => c.id));
    left.push(...[...out].map((id) => ({ id, reason: problem!.reasonTh })));
    cards = cards.filter((c) => !out.has(c.id));
    problem = out.size > 0 && cards.length > 0 ? await findBulkProblem(ctx, cards, patch) : null;
  }
  const ids = cards.map((c) => c.id);
  if (problem) {
    const details = problem.cardIds.map((id) => ({ path: "cardIds", message: id }));
    const [status, code] = problem.kind === "invalid" ? ([422, "validation"] as const) : ([409, "state_conflict"] as const);
    // ยังไม่ได้เขียนอะไร ⇒ แก้เหตุแล้วส่งซ้ำด้วย Idempotency-Key เดิมได้
    throw nothingWritten(new ApiError(status, code, `${problem.messageTh} · ยังไม่ได้แก้การ์ดใบไหนเลย`, problem.messageEn, undefined, details));
  }
  // ใบที่อยู่ในคลังแล้ว: ไม่ส่งเข้า `archiveCard` ซ้ำ (จะได้ประวัติ "เก็บเข้าคลัง" สองแถว)
  const already = new Set(patch.archive ? cards.filter((c) => c.status === "ARCHIVED").map((c) => c.id) : []);
  const trails: CardTrail[] = [];
  const res = await bulkUpdate(ctx, ids.filter((id) => !already.has(id)), patch, trails, deadline);
  const undoToken = await issueCardSetUndoToken(ctx, patch.archive ? "cards.bulkArchive" : "cards.bulk", { boardId, cards: trails }).catch(() => null);
  return {
    ok: true,
    updated: res.updated,
    remaining: res.remaining,
    undoToken,
    skipped: [
      ...left,
      ...[...already].map((id) => ({ id, reason: "การ์ดนี้อยู่ในคลังอยู่แล้ว" })),
      ...res.skipped.map((s) => ({ ...s, reason: isSafeUserMessage(s.reason) ? s.reason : GENERIC_ACTION_FAILED })),
    ],
  };
}

const cardsBulk = defineKanbanOp({
  id: "cards.bulk",
  method: "POST",
  path: "/boards/{id}/cards/bulk",
  kind: "write",
  action: "kanban.card.update",
  summary:
    "Change many cards of one board at once: move, assign, label or set the due date. Everything is checked before anything is written: if one card cannot take the change (target column without room under its WIP limit, start date after the new due date, archived card in a move, people or labels of a mirror card), the whole call is rejected, nothing changes and `details` lists the cards. `skipped` is only for cards that someone else changed while the call was running; read such a card again before retrying, because part of the change may already be on it (`partial: true`). Set `skipProblems` to change the cards that can take it and list the others in `skipped`. `undoToken` for POST /undo (5 minutes, single use; null when nothing changed or the key has no owning user) takes the whole call back in one request: column, place, people, labels, due date with its reminder and the old completion time. Cards that were changed again since are left alone. Automation rules and notifications run per card, exactly as if each card had been changed by hand. The server works for about 45 seconds: cards it did not reach are listed in `remaining`, untouched; send them again in a new call with a new Idempotency-Key (each call has its own `undoToken`, so keep them all). If a call is cut off without an answer, repeat it with the same key first: idempotency_in_progress means it is still running, idempotency_outcome_unknown means part of the cards may be done - read the board, then send only the cards that still need the change with a new key.",
  label: "แก้ไขการ์ดหลายใบพร้อมกัน",
  // tool: CARDS_BULK_TOOL,
  input: cardsBulkInput,
  test: "NK2A-14.S1",
  async handler({ actor, params, input }) {
    if (input.toColumnId) assertKeyScope(actor, "kanban.card.move");
    const { cardIds, dueAt, skipProblems: skip, ...rest } = input;
    return runBulk(actor, params.id!, cardIds, { ...rest, ...(dueAt !== undefined ? { dueAt: toDate(dueAt) ?? null } : {}) }, skip);
  },
});

const cardsBulkArchive = defineKanbanOp({
  id: "cards.bulkArchive",
  method: "POST",
  path: "/boards/{id}/cards/bulk-archive",
  // แยกจาก `cards.bulk` เพื่อให้ชั้นความเสี่ยงเท่ากับ `cards.archive` (danger) — ไม่ใช่ทางลัดเลี่ยง confirm/reason
  kind: "danger",
  action: "kanban.card.update",
  summary: "Archive many cards of one board at once. Each can be brought back with POST /cards/{id}/restore. Cards that are already archived are left as they are and listed in `skipped`. `undoToken` for POST /undo (5 minutes, single use; null when nothing changed or the key has no owning user) takes the whole call back in one request: the cards return to their old place. The server works for about 45 seconds: cards it did not reach are listed in `remaining`, untouched; send them again in a new call with a new Idempotency-Key (each call has its own `undoToken`, so keep them all). If a call is cut off without an answer, repeat it with the same key first: idempotency_in_progress means it is still running, idempotency_outcome_unknown means part of the cards may be done - read the board, then send only the cards that still need the change with a new key. A key also needs the scope kanban.card.delete.",
  label: "เก็บการ์ดหลายใบเข้าคลัง",
  // tool: CARDS_BULK_ARCHIVE_TOOL,
  input: z.object({ cardIds: bulkIds, skipProblems, reason: z.string().min(5).describe("Why the cards are being archived. Stored in the audit log.") }).strict(),
  test: "NK2A-14.S1c",
  async handler({ actor, params, input }) {
    assertKeyScope(actor, "kanban.card.delete");
    return runBulk(actor, params.id!, input.cardIds, { archive: true }, input.skipProblems);
  },
});

/** ใช้คิด `viewerCan` ของ boards.get */
export const CARDS_RESTORE = cardsRestore;
export const CARDS_BULK = { update: cardsBulk, archive: cardsBulkArchive, archiveOne: cardsArchive };

export const CARDS_OPS: ApiOp[] = [
  cardsList,
  cardsGet,
  cardsCreate,
  cardsUpdate,
  cardsMove,
  cardsMoveToBoard,
  cardsArchive,
  cardsRestore,
  cardsDuplicate,
  cardsMirror,
  cardsComplete,
  cardsAssignees,
  cardsLabels,
  cardsActivity,
  cardsFieldsSet,
  cardsRecurrenceSet,
  // K3.5 — เครื่องมือ AI §8.2
  cardsDetail,
  cardsSetDue,
  // K2a
  undoOp,
  cardsBulk,
  cardsBulkArchive,
  // K3b
  cardsReopen,
  cardsAssigneesChange,
  cardsLabelsChange,
  cardsAssigneesAdd,
  cardsAssigneesRemove,
  cardsLabelsAdd,
  cardsLabelsRemove,
];
