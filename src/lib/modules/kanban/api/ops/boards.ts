// ops/boards.ts — op ของ "บอร์ด": รายการ · เปิดบอร์ด · สรุป · สร้าง/แก้/เก็บ/กู้คืน · ดาว · สมาชิก · ประวัติ · คลัง
//
// 🔴 กติกาของทุก op ในโมดูลนี้ (ทำตามให้ครบทุกไฟล์ `ops/*.ts`):
//   1. เรียก **service เดิม** เท่านั้น — ห้ามเขียน query เอง (ตรรกะ/ประวัติ/เหตุการณ์อยู่ที่ service แล้ว)
//   2. ด่านบทบาทบอร์ดต้องมีเสมอ: service ตัวไหนตรวจให้แล้วก็ปล่อยผ่าน · ตัวไหนไม่ตรวจ (ตัวรุ่นเก่าที่รับ
//      `tenantId, systemId` ตรง ๆ) ต้อง `assertBoardRole(...)` เองก่อน — แบบเดียวกับที่ `actions.ts` ทำ
//   3. คืนค่าผ่าน `../serialize.ts` เสมอ (ห้ามคืนแถว Prisma ดิบ — Date/tenantId จะหลุด)
//   4. บอร์ดที่คีย์มองไม่เห็น = 404 (`KanbanNotFoundError`) ไม่ใช่ 403 — แกน REST แปลงให้เองแล้ว

import { z } from "zod";
import { listArchived, listArchivedBoards } from "../../archive";
import { listBoardActivity } from "../../activity";
import { EXTERNAL_MAX_DAYS, listBoardCalendar } from "../../calendar";
import { listAssignable } from "../../cards";
import { fieldsOnCardForCards } from "../../fields";
import type { BoardFilters } from "../../filters";
import {
  addMember,
  assertBoardRole,
  boardRolesOf,
  isBoardStarred,
  listMembers,
  previewBoardAccess,
  removeMember,
  setBoardVisibility,
  setMemberRole,
  starBoard,
  unstarBoard,
} from "../../members";
import {
  archiveBoard,
  assertUnitOfShop,
  createBoard,
  getBoardFor,
  listBoardUnits,
  listBoardsFor,
  renameBoard,
  unarchiveBoard,
  unitNamesOf,
  updateBoardFields,
} from "../../service";
import { hrCardIds, hrRowsLast } from "../../hr-cards";
import { personName } from "../../people";
import { activeCountsByBoard, openCountsByBoard, openUnassignedCount } from "../../overview";
import { boardThroughput } from "../../summary";
import { exportCardsCsv } from "../../reports";
import { listBoardTable } from "../../table";
import { listBoardTimeline, TIMELINE_ZOOMS, timelineWindow } from "../../timeline";
import { createBoardFromTemplate, saveBoardAsTemplate } from "../../templates";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { assertKeyScope, assertSeesBoardMembers, hrCheckOrRetry, seesBoardMembers } from "../guards";
import { isAgentActor, type ApiActor } from "@/lib/api/actor";
import type { ApiOpTool } from "@/lib/api/op";
import { ApiError, nothingWritten, withExtra } from "@/lib/api/respond";
import { evaluate } from "@/lib/core/rbac";
import { hasBoardRole, type BoardRole } from "../../access";
import { boardWatchState } from "../../watch";
import { defineKanbanOp, type ApiOp } from "../op";
import { boardRow, cardRow, columnRow, csvFile } from "../serialize";
import { BOARD_SETTINGS_BUTTONS, callerMay, callerUnknown, isEditor, viaAssistant } from "../viewer-can";
import { boardViewerCan, CARDS_BULK, CARDS_RESTORE } from "./cards";
import { LABEL_WRITES } from "./labels";
import { COLUMN_WRITES } from "./columns";

// 🔴 K3d: `// tool:` = เครื่องมือที่เตรียมไว้ให้ฐานเปิด — วิธีเปิด: หัวไฟล์ `ops/misc.ts` · ตารางรวม K3d-notes.md
/** ชั้น 1 = อ่าน */
export const BOARD_ARCHIVED_TOOL: ApiOpTool = { name: "kanban_list_archived", hint: "Use this to find a task or a column that was put in the archive, before restoring it." };
export const UNITS_LIST_TOOL: ApiOpTool = { name: "kanban_list_units", hint: "Use this to turn a branch name into the unitId that kanban_create_board accepts." };
/** ชั้น 2 */
export const BOARD_STAR_TOOL: ApiOpTool = { name: "kanban_star_board", hint: "Use this when someone wants a board at the top of their own list, or no longer wants it there." };
/** ชั้น 2 → 4 เมื่อส่ง visibility / unitId (เปลี่ยนว่าใครเห็นบอร์ด) */
export const BOARD_UPDATE_TOOL: ApiOpTool = { name: "kanban_update_board", hint: "Use this to rename a board or change its description or colour. Changing visibility or the branch changes who can see the board." };
/** ชั้น 4 */
export const BOARD_ARCHIVE_TOOL: ApiOpTool = { name: "kanban_archive_board", hint: "Use this when a whole board should disappear for the entire team. For one task use kanban_archive_card.", risk: "DESTRUCTIVE" };

/** K3k — ชั้น 3 (ทั้งทีมได้บอร์ดคืน ใบเตือน งานประจำ และกฎกลับมาทำงาน · คำสั่งย้อนของมัน = เก็บบอร์ด ชั้น 4) */
export const BOARD_RESTORE_TOOL: ApiOpTool = { name: "kanban_restore_board", hint: "Use this to bring a whole archived board back for the team. Get the board id from kanban_list_archived_boards. API keys do not have that tool: call kanban_list_boards with includeArchived \"true\" and pick a board whose status is ARCHIVED." };
/** ชั้น 1 */
export const BOARDS_ARCHIVED_TOOL: ApiOpTool = { name: "kanban_list_archived_boards", hint: "Use this to find a board that was archived, before restoring it. It lists only the boards this person may restore." };

/**
 * ตัวกรองการ์ด — ใช้ร่วมกันระหว่าง `boards.table`/`boards.calendar` (ทะเบียนเดียวกับ `filters.ts`
 * `BoardFilters` ที่หน้าจอใช้ — ห้ามเขียนตรรกะกรองซ้ำที่นี่ ผ่านให้ `listBoardTable`/`listBoardCalendar` ทั้งหมด)
 */
const boardFiltersInput = {
  q: z.string().max(200).optional().describe("Free text on the card title."),
  assignee: z.string().max(40).optional().describe("User id, `me` (the key's owning user) or `none` (unassigned cards)."),
  label: z.string().max(60).optional().describe("Label name, or `none` for cards without a label."),
  due: z.enum(["overdue", "today", "week", "none"]).optional().describe("Due bucket."),
  status: z.enum(["open", "done"]).optional().describe("open = not completed, done = completed."),
  column: z.string().max(40).optional().describe("Column id — only cards currently in that column."),
};

/** input ของตัวกรอง → `BoardFilters` (ตัดช่องว่างทิ้ง) */
function boardFiltersOf(input: { [K in keyof typeof boardFiltersInput]?: z.output<(typeof boardFiltersInput)[K]> }): BoardFilters {
  return {
    ...(input.q ? { q: input.q } : {}),
    ...(input.assignee ? { assignee: input.assignee } : {}),
    ...(input.label ? { label: input.label } : {}),
    ...(input.due ? { due: input.due } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.column ? { column: input.column } : {}),
  };
}

const BOARD_COLORS = ["SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE"] as const;
const VISIBILITY = ["PRIVATE", "TENANT"] as const;
const BOARD_ROLES = ["VIEWER", "EDITOR", "ADMIN"] as const;

/** ธงใน query string มาเป็นข้อความเสมอ — `"true"`/`"false"` เท่านั้น (ค่าอื่นเด้ง 422 ไม่ใช่เดาให้) */
const flag = z.enum(["true", "false"]).transform((v) => v === "true");

const boardsListInput = z
  .object({
    includeArchived: flag.optional().describe("Include boards that were archived. Default false."),
  })
  .strict();

const boardsList = defineKanbanOp({
  id: "boards.list",
  method: "GET",
  path: "/boards",
  kind: "read",
  action: "kanban.board.read",
  summary:
    "List every board of this task board system with its card count, branch name, how many cards are open (`openCount`) and overdue (`overdueCount`; mirrored cards are counted on their source board only), and what the caller can do with it (`viewerCan`: `createCard`, `archiveBoard`, `restoreBoard`; null when the caller is not known). Next to `data`, the answer has `viewerCan.createBoard`: whether the caller may create boards here (not sent through assistant tools). Read through an assistant tool, cards opened from HR records are not counted.",
  label: "รายการบอร์ด",
  tool: { name: "kanban_list_boards", hint: "Use this first to turn a board name into the boardId other tools need." },
  input: boardsListInput,
  test: "K1.15-S2.3",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    const rows = await listBoardsFor(ctx, kanbanActorOf(actor), input.includeArchived === true);
    const ids = rows.map((b) => b.id);
    // K3h: ทางเครื่องมือไม่นับการ์ดงานบุคคล (`hr-cards.ts`)
    const tool = viaAssistant(actor);
    const hr = tool ? await hrCardIds(ctx, ids) : undefined;
    const cardCounts = tool ? await activeCountsByBoard(ctx, ids, hr) : null;
    const [counts, units, roles] = await Promise.all([openCountsByBoard(ctx, ids, new Date(), hr), unitNamesOf(ctx.tenantId, rows.map((b) => b.unitId)), boardRolesOf(ctx, ids)]);
    const list = rows.map((b) => {
      const n = counts.get(b.id);
      const can = boardViewerCan(actor, roles.get(b.id) ?? null, b.status === "ARCHIVED");
      return {
        ...boardRow(b, cardCounts ? { cardCount: cardCounts.get(b.id) ?? 0 } : {}),
        unitName: b.unitId ? (units.get(b.unitId) ?? null) : null,
        openCount: n?.open ?? 0,
        overdueCount: n?.overdue ?? 0,
        viewerCan: can && { createCard: can.createCard, ...boardArchiveCan(actor, roles.get(b.id) ?? null, b.status === "ARCHIVED") },
      };
    });
    // ช่องระดับบนทำให้ผลของเครื่องมือเปลี่ยนรูป (`runKanbanTool` ห่อเป็น {data, …}) ⇒ ทางเครื่องมือยังได้รายการล้วนเหมือนเดิม
    return tool ? list : withExtra(list, { viewerCan: { createBoard: callerMay(actor, boardsCreate) } });
  },
});

const ACCESS_ACTION = "kanban.board.member.manage";
/** เปลี่ยนการมองเห็น/สาขา = เปลี่ยนว่าใครเห็นบอร์ด ⇒ สิทธิ์เดียวกับจัดการสมาชิก (K3i · สิทธิ์เปลี่ยนชื่ออย่างเดียวไม่พอ) */
const mayChangeAccess = (actor: ApiActor): boolean => (actor.kind === "user" ? evaluate(actor.membership, { module: "kanban", action: ACCESS_ACTION }) : actor.can(ACCESS_ACTION));

function assertMayChangeAccess(actor: ApiActor): void {
  if (mayChangeAccess(actor)) return;
  throw nothingWritten(new ApiError(403, "scope_missing", "การเปลี่ยนว่าใครเห็นบอร์ดต้องมีสิทธิ์จัดการสมาชิกบอร์ด", "Changing the visibility or the branch of a board needs the permission to manage board members.", `ต้องการสิทธิ์ ${ACCESS_ACTION}`));
}

/** จอตั้งค่าบอร์ด/สมาชิก/ป้าย (K3i · ชื่อช่องตามที่จอ K7a รออ่าน) — ส่งเมื่อ `BOARD_SETTINGS_BUTTONS` เปิด */
function boardSettingsCan(actor: ApiActor, role: BoardRole) {
  const admin = hasBoardRole(role, "ADMIN");
  const access = admin && callerMay(actor, boardsUpdate) && mayChangeAccess(actor);
  return {
    manageMembers: admin && [boardsMembersAdd, boardsMembersUpdate, boardsMembersRemove].every((op) => callerMay(actor, op)),
    setVisibility: access,
    setUnit: access,
    editLabel: isEditor(role) && callerMay(actor, LABEL_WRITES.update),
    // หลุดจากทุกการ์ด กู้ไม่ได้ ⇒ ผู้ดูแลบอร์ดเท่านั้น ทุกทาง (K3k)
    deleteLabel: admin && callerMay(actor, LABEL_WRITES.delete),
  };
}

/** ปุ่มเก็บ/กู้ทั้งบอร์ด (K3k) — เกณฑ์เดียวกันสองทิศ: ผู้ดูแลบอร์ดหรือเจ้าของร้าน + สิทธิ์เก็บบอร์ด · จริงเฉพาะทิศที่มีผลตอนนี้ */
function boardArchiveCan(actor: ApiActor, role: BoardRole, archived: boolean) {
  const admin = hasBoardRole(role, "ADMIN");
  return { archiveBoard: !archived && admin && callerMay(actor, boardsArchive), restoreBoard: archived && admin && callerMay(actor, boardsRestore) };
}

/** เมนูบอร์ด/คอลัมน์ (K3d) — สิทธิ์ของคำสั่งนั้น ∩ บทบาทที่ service ขอ · บอร์ดในคลัง = ปุ่มของการ์ดและคอลัมน์ปิด (K3l · คำสั่งตอบ 409) เหลือปุ่มตั้งค่าบอร์ด · ข้อสอบ NK3D-6.3 NK3L-2.5 เทียบกับผลจริงทุกคู่ */
function boardMenuCan(actor: ApiActor, role: BoardRole, archived: boolean) {
  const admin = hasBoardRole(role, "ADMIN");
  const [edits, runs] = [!archived && isEditor(role), !archived && admin];
  const { create, update, move, archive, restore } = COLUMN_WRITES;
  return {
    restoreCard: edits && callerMay(actor, CARDS_RESTORE),
    bulkUpdate: edits && callerMay(actor, CARDS_BULK.update),
    // K3g (มติผู้คุมชั่วคราว): โชว์เฉพาะคนที่เก็บทีละใบได้ด้วย · ด่านของ `cards.bulkArchive` เองยังเท่าหน้าเดิม (ขอแค่ card.update) รอเจ้าของตัดสิน
    bulkArchive: edits && callerMay(actor, CARDS_BULK.archive) && callerMay(actor, CARDS_BULK.archiveOne),
    createColumn: edits && callerMay(actor, create),
    renameColumn: edits && callerMay(actor, update),
    configureColumn: runs && callerMay(actor, update),
    moveColumn: edits && callerMay(actor, move),
    archiveColumn: runs && callerMay(actor, archive),
    restoreColumn: runs && callerMay(actor, restore),
    rename: admin && callerMay(actor, boardsUpdate),
    archive: admin && callerMay(actor, boardsArchive),
    createLabel: isEditor(role) && callerMay(actor, LABEL_WRITES.create),
    ...(BOARD_SETTINGS_BUTTONS.on ? boardSettingsCan(actor, role) : {}),
  };
}

const boardsGet = defineKanbanOp({
  id: "boards.get",
  method: "GET",
  path: "/boards/{id}",
  kind: "read",
  action: "kanban.board.read",
  summary: "Open one board with its active columns and the cards inside each column, plus the role of the caller on it, whether the caller starred it (`starred`) and gets notified of comments, moves and archiving on it (`watching`), and `viewerCan`: what the caller can actually do here, permission and role together - cards (`moveCard`, `createCard`, `restoreCard` from the archive, `bulkUpdate` and `bulkArchive` for many cards at once; moving in bulk with a key also needs `moveCard`), columns (`createColumn`, `renameColumn`, `moveColumn`, `archiveColumn`, `restoreColumn`, and `configureColumn` for the work-in-progress limit and the done column), labels (`createLabel`) and the board itself (`rename`, `archive`, plus `archiveBoard` / `restoreBoard`: only the one that would change something now). `editLabel`, `deleteLabel`, `setVisibility`, `setUnit` and `manageMembers` are only present once this shop system offers the board settings screens; a missing field says nothing about the permission. While the board is archived (`status`) its cards cannot be read or changed until it is restored: the columns come without cards (`cardCount` still counts them) and the card and column buttons are false. `unitName` is the name of the branch. `watching` and `viewerCan` are null when the caller is not known. Read through an assistant tool, cards opened from HR records are not in `cardCount` and come last in their column, only while the column has 20 cards or fewer. Each card also has `isRecurring` (it creates a new card on a schedule) and `fieldsOnCard`: the filled custom fields that the board shows on the card, in display order, as text. Both are empty on a mirrored card. `fieldsOnCard` is not sent when the board is read through an assistant tool.",
  label: "เปิดบอร์ด",
  tool: { name: "kanban_get_board", hint: "Use this to see the columns of a board and what is currently on it." },
  test: "K1.15-S2.4",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    const board = await getBoardFor(ctx, kanbanActorOf(actor), params.id!);
    const [starred, watch, units] = await Promise.all([isBoardStarred(ctx, board.id), boardWatchState(ctx, board.id, []), unitNamesOf(ctx.tenantId, [board.unitId])]);
    const archived = board.status === "ARCHIVED";
    const can = boardViewerCan(actor, board.role, archived);
    const hr = viaAssistant(actor) ? await hrCardIds(ctx, [board.id]) : undefined; // K3h: `hr-cards.ts`
    // K3s: สองคิวรีต่อบอร์ด ไม่ขึ้นกับจำนวนการ์ด
    // 🔴 K3t: ค่าช่องคือข้อมูลที่ร้านกรอกเอง (ชื่อ/เบอร์ลูกค้าได้) ⇒ ไม่ออกทางผู้ช่วย/MCP จนกว่าฐานจะเพิ่มในตารางความเสี่ยง · เปิดเมื่อไรต้องตัดการ์ดงานบุคคล (`hr`) ออกด้วย
    const chips = archived || viaAssistant(actor) ? null : await fieldsOnCardForCards(ctx.tenantId, board.id, board.columns.flatMap((c) => c.cards.map((x) => x.id)));
    const boardCard = (c: (typeof board.columns)[number]["cards"][number]) => ({ ...cardRow(c), isRecurring: c.recurrenceRule !== null, ...(chips ? { fieldsOnCard: chips.get(c.id) ?? [] } : {}) });
    const menu = boardMenuCan(actor, board.role, archived);
    // K4b: เรื่องสมาชิกและใครเห็นบอร์ด ต้องเป็นบอร์ดที่คนออกคีย์เปิดได้ — เท่าด่านของคำสั่งจริง
    if ("manageMembers" in menu && !(await seesBoardMembers(actor, board.id))) Object.assign(menu, { manageMembers: false, setVisibility: false, setUnit: false });
    const cardsOf = (c: (typeof board.columns)[number]) => (hr ? hrRowsLast(c.cards, (x) => hr.has(x.id)) : c.cards);
    return {
      ...boardRow(board, { cardCount: board.columns.reduce((n, c) => n + c.cards.filter((x) => !hr?.has(x.id)).length, 0), starred }),
      unitName: board.unitId ? (units.get(board.unitId) ?? null) : null,
      role: board.role,
      watching: ctx.actorUserId ? watch.board : null,
      viewerCan: can && { ...can, ...menu, ...boardArchiveCan(actor, board.role, archived) },
      // K3l: หัวบอร์ดในคลังยังเปิดได้ (แอปใช้บอกสถานะ + ปุ่มกู้) แต่ไม่ส่งการ์ด — เท่าคำสั่งอ่านการ์ดอื่น · `cardCount` ยังบอกจำนวน
      columns: board.columns.map((c) => ({ ...columnRow(c), cards: archived ? [] : cardsOf(c).map(boardCard) })),
    };
  },
});

const boardsSummary = defineKanbanOp({
  id: "boards.summary",
  method: "GET",
  path: "/boards/{id}/summary",
  kind: "read",
  action: "kanban.board.read",
  summary: "Counts for one board. `cardCount`, `doneCount`, `unassignedCount` and `columns[].cardCount` count every active card, mirrors and completed ones included. `openCount`, `overdueCount`, `unassignedOpenCount` and `columns[].openCount` count cards that are not completed, without mirrors (they are counted on their source board), so they match GET /boards and GET /overview. `throughput` = cards created and completed per week (Monday to Sunday, Thai time; oldest first, this week last), archived cards included, mirrors not. Read through an assistant tool, cards opened from HR records are not counted.",
  label: "สรุปบอร์ด",
  tool: { name: "kanban_board_summary", hint: "Use this to answer 'how is board X doing' without listing every card." },
  test: "K1.15-S1.3",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    const board = await getBoardFor(ctx, kanbanActorOf(actor), params.id!);
    const hr = viaAssistant(actor) ? await hrCardIds(ctx, [board.id]) : undefined; // K3h: ตัวเลขไม่นับการ์ดงานบุคคล (`hr-cards.ts`)
    const columns = board.columns.map((c) => ({ ...c, cards: c.cards.filter((x) => !hr?.has(x.id)) }));
    const cards = columns.flatMap((c) => c.cards);
    const now = new Date();
    const isOpen = (c: (typeof cards)[number]) => c.completedAt === null && c.mirrorOfId === null;
    const [counts, unassigned, weeks] = await Promise.all([openCountsByBoard(ctx, [board.id], now, hr), openUnassignedCount(ctx, board.id, hr), boardThroughput(ctx, board.id, now, { mirrors: false, ...(hr ? { except: hr } : {}) })]);
    return {
      boardId: board.id,
      name: board.name,
      cardCount: cards.length,
      doneCount: cards.filter((c) => c.completedAt !== null).length,
      overdueCount: cards.filter((c) => c.completedAt === null && c.dueAt !== null && c.dueAt.getTime() < now.getTime()).length,
      unassignedCount: cards.filter((c) => c.assigneeUserId === null).length,
      openCount: counts.get(board.id)?.open ?? 0,
      unassignedOpenCount: unassigned,
      columns: columns.map((c) => ({
        id: c.id,
        name: c.name,
        cardCount: c.cards.length,
        openCount: c.cards.filter(isOpen).length,
        wipLimit: c.wipLimit,
        isDoneColumn: c.isDoneColumn,
      })),
      throughput: weeks,
    };
  },
});

const boardsCreateInput = z
  .object({
    name: z.string().trim().min(1).max(120).describe("Board name."),
    description: z.string().max(2000).nullable().optional(),
    unitId: z.string().max(40).nullable().optional().describe("Business unit (branch) the board belongs to. Null = whole company."),
    visibility: z.enum(VISIBILITY).optional().describe("PRIVATE (default) or TENANT (everyone in the shop can read it)."),
    color: z.enum(BOARD_COLORS).optional(),
    template: z
      .string()
      .max(60)
      .optional()
      .describe("Key or id of a board template (from GET /templates). When given, the board is created with the template columns, labels and cards."),
  })
  .strict();

const boardsCreate = defineKanbanOp({
  id: "boards.create",
  method: "POST",
  path: "/boards",
  kind: "write",
  action: "kanban.board.create",
  summary: "Create a board, optionally from a template. The caller becomes an ADMIN of it (for a key: the user who created the key). Without a template it gets three columns and none of them is the done column: set `isDoneColumn` with PATCH /columns/{id} before completing cards.",
  label: "สร้างบอร์ด",
  tool: { name: "kanban_create_board", hint: "Use this when the shop asks for a new board of work." },
  input: boardsCreateInput,
  test: "K1.15-S1.3",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    await assertUnitOfShop(ctx.tenantId, input.unitId);
    if (input.template) {
      const board = await createBoardFromTemplate(ctx, kanbanActorOf(actor), input.template, {
        name: input.name,
        unitId: input.unitId ?? null,
        ...(input.visibility ? { visibility: input.visibility } : {}),
      });
      return boardRow(board, { cardCount: 0 });
    }
    const board = await createBoard({
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      name: input.name,
      description: input.description ?? null,
      unitId: input.unitId ?? null,
      ...(input.visibility ? { visibility: input.visibility } : {}),
      ...(input.color ? { color: input.color } : {}),
      createdById: ctx.actorUserId ?? null,
    });
    return boardRow(board, { cardCount: 0 });
  },
});

// K3d — ช่อง "สาขา" ตอนสร้างบอร์ด · ไม่มีคำสั่งกลางของแพลตฟอร์มที่คนมีแค่สิทธิ์บอร์ดงานเรียกได้ (hr/pos `units.list` ผูกระบบและสิทธิ์ของตัวเอง)
const unitsList = defineKanbanOp({
  id: "units.list",
  method: "GET",
  path: "/units",
  kind: "read",
  action: "kanban.board.create",
  summary: "Branches (business units) a new board can belong to: the active ones of this shop, id and name only. Use an id as `unitId` in POST /boards. Managers of that branch can then edit the board.",
  label: "สาขาที่เลือกได้ตอนสร้างบอร์ด",
  // tool: UNITS_LIST_TOOL,
  test: "NK3D-7.7",
  async handler({ actor }) {
    return listBoardUnits(actor.tenantId);
  },
});

const boardsUpdateInput = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(2000).nullable().optional(),
    unitId: z.string().max(40).nullable().optional(),
    visibility: z.enum(VISIBILITY).optional(),
    color: z.enum(BOARD_COLORS).optional(),
  })
  .strict();

const boardsUpdate = defineKanbanOp({
  id: "boards.update",
  method: "PATCH",
  path: "/boards/{id}",
  kind: "write",
  action: "kanban.board.rename",
  summary: "Change the name, description, colour, branch or visibility of a board. Requires the ADMIN role on that board; `visibility` and `unitId` change who can see it and also need the permission kanban.board.member.manage. With an API key they also need the person who created the key to be able to open the board; otherwise the answer is a 404, as if the board did not exist, and nothing is changed. GET /boards/{id}/access-preview tells beforehand how many people would lose or gain the board.",
  label: "แก้ไขบอร์ด",
  // tool: BOARD_UPDATE_TOOL,
  input: boardsUpdateInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const boardId = params.id!;
    // ตั้งค่าบอร์ด = ADMIN ของบอร์ดใบนั้น (เหมือน `renameBoardAction`) · มองไม่เห็น = 404
    await assertBoardRole(ctx, boardId, "ADMIN");
    if (input.visibility !== undefined || input.unitId !== undefined) {
      // K4b R1: ไม่มีด่านนี้ คีย์เปิดบอร์ดลับให้ทั้งร้าน (หรือย้ายเข้าสาขาของคนออกคีย์) แล้วอ่านรายชื่อได้
      await assertSeesBoardMembers(actor, boardId);
      assertMayChangeAccess(actor);
    }
    await assertUnitOfShop(ctx.tenantId, input.unitId);
    if (input.name !== undefined) await renameBoard(ctx.tenantId, ctx.systemId, boardId, input.name, ctx.actorUserId ?? null);
    await updateBoardFields(ctx, boardId, {
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.unitId !== undefined ? { unitId: input.unitId } : {}),
    });
    if (input.visibility !== undefined) await setBoardVisibility(ctx, boardId, input.visibility);
    const board = await getBoardFor(ctx, kanbanActorOf(actor), boardId);
    return { ...boardRow(board, { cardCount: board.columns.reduce((n, c) => n + c.cards.length, 0), starred: await isBoardStarred(ctx, boardId) }), role: board.role };
  },
});

/** `confirm` ถูกตรวจและถอดออกที่ dispatch กลางแล้ว — schema ของ danger เห็นแค่ `reason` */
const dangerInput = z.object({ reason: z.string().min(5).describe("Why this is being archived. Stored in the audit log.") }).strict();

const boardsArchive = defineKanbanOp({
  id: "boards.archive",
  method: "DELETE",
  path: "/boards/{id}",
  kind: "danger",
  action: "kanban.board.delete",
  summary: "Archive a whole board. The board and everything on it disappears from the app until it is restored. Requires the ADMIN role on that board (the shop owner always has it). `changed` is false when it was already archived.",
  label: "เก็บบอร์ดเข้าคลัง",
  // tool: BOARD_ARCHIVE_TOOL,
  input: dangerInput,
  test: "K1.15-S1.4",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await assertBoardRole(ctx, params.id!, "ADMIN");
    const changed = await archiveBoard(ctx.tenantId, ctx.systemId, params.id!, ctx.actorUserId ?? null);
    return { ok: true, boardId: params.id!, status: "ARCHIVED", changed };
  },
});

const boardsRestore = defineKanbanOp({
  id: "boards.restore",
  method: "POST",
  path: "/boards/{id}/restore",
  kind: "write",
  action: "kanban.board.delete",
  summary: "Bring an archived board back into the app, with its columns, cards and members. Who may restore it = who may archive it: the ADMIN role on that board (the shop owner always has it). A board that is not archived is left as it is (`changed` = false).",
  label: "กู้บอร์ดคืน",
  tool: BOARD_RESTORE_TOOL,
  test: "K1.15-S1.3",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await assertBoardRole(ctx, params.id!, "ADMIN");
    const changed = await unarchiveBoard(ctx.tenantId, ctx.systemId, params.id!, ctx.actorUserId ?? null);
    return { ok: true, boardId: params.id!, status: "ACTIVE", changed };
  },
});

const boardsArchivedList = defineKanbanOp({
  id: "boards.archivedList",
  method: "GET",
  path: "/boards/archived",
  kind: "read",
  // สิทธิ์จริง (เก็บบอร์ดได้) ตรวจใน handler + ประตูแอป — ชุดอ่านของผู้ช่วยไม่มีสิทธิ์นั้น ตั้งตรงนี้ = เจ้าของร้านใช้เครื่องมือไม่ได้ (เหตุเดียวกับ `boards.access.preview`)
  action: "kanban.board.read",
  summary: "Archived boards the caller may restore with POST /boards/{id}/restore, last archived first: name, when and by whom it was archived (`archivedByName`; null when not recorded) and how many active cards it holds. Boards the caller can see but is not an ADMIN of are left out. Needs the permission kanban.board.delete. For the archived cards and columns of one board use GET /boards/{id}/archive. Read through an assistant tool, cards opened from HR records are not counted.",
  label: "บอร์ดที่เก็บเข้าคลัง",
  tool: BOARDS_ARCHIVED_TOOL,
  test: "NK3K-6.1",
  async handler({ actor }) {
    // ผู้ช่วยที่ผ่านคีย์ไม่รู้ว่าใครถาม — ปฏิเสธ ไม่ตอบรายการว่างที่อ่านว่า "ไม่มีบอร์ดในคลัง"
    if (callerUnknown(actor) || !callerMay(actor, boardsRestore)) {
      throw new ApiError(403, "scope_missing", "การดูบอร์ดในคลังต้องมีสิทธิ์เก็บบอร์ด", "Listing archived boards needs the permission to archive boards.", `ต้องการสิทธิ์ ${boardsRestore.action}`);
    }
    const ctx = kanbanCtxOf(actor);
    return listArchivedBoards(ctx, viaAssistant(actor) ? (ids) => hrCardIds(ctx, ids) : undefined);
  },
});

const boardsStarInput = z.object({ starred: z.boolean().describe("true = star the board, false = remove the star.") }).strict();

const boardsStar = defineKanbanOp({
  id: "boards.star",
  method: "PUT",
  path: "/boards/{id}/star",
  kind: "write",
  action: "kanban.board.read",
  summary: "Star or unstar a board. The star belongs to the user who created this API key.",
  label: "ติดดาวบอร์ด",
  // tool: BOARD_STAR_TOOL,
  input: boardsStarInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    if (input.starred) await starBoard(ctx, params.id!);
    else await unstarBoard(ctx, params.id!);
    return { ok: true, boardId: params.id!, starred: input.starred };
  },
});

// K3i: สมาชิก + สิทธิ์ของบอร์ด — เตรียมไว้ให้ฐานเปิด (วิธีเปิด: หัวไฟล์ `ops/misc.ts`)
/** ชั้น 1 — ชื่อและบทบาทเท่านั้น ไม่มีอีเมล */
export const BOARD_MEMBERS_TOOL: ApiOpTool = { name: "kanban_list_board_members", hint: "Use this to see who was invited to a board and with which role. Only board admins may ask." };
export const BOARD_ACCESS_PREVIEW_TOOL: ApiOpTool = { name: "kanban_preview_board_access", hint: "Use this before proposing a new visibility or branch with kanban_update_board, to say how many people would lose or gain the board." };
/** ชั้น 4 ทั้งสาม — ให้/ถอนสิทธิ์เห็นและแก้บอร์ดของคนอื่น */
export const BOARD_MEMBER_ADD_TOOL: ApiOpTool = { name: "kanban_add_board_member", hint: "Use this to let a staff member see or edit a board. Get the user id from kanban_list_assignees." };
export const BOARD_MEMBER_ROLE_TOOL: ApiOpTool = { name: "kanban_set_board_member_role", hint: "Use this to change what someone already invited to a board may do there." };
export const BOARD_MEMBER_REMOVE_TOOL: ApiOpTool = { name: "kanban_remove_board_member", hint: "Use this to take a person off a board. On a private board they stop seeing it at once.", risk: "DESTRUCTIVE" };

const boardsMembersList = defineKanbanOp({
  id: "boards.members.list",
  method: "GET",
  path: "/boards/{id}/members",
  kind: "read",
  action: "kanban.board.read",
  summary: "List the people explicitly invited to this board and their board role. People need the ADMIN role on the board; an API key may read it with any scope, but only on a board that the person who created the key can open right now. Any other board is a 404, exactly as if it did not exist. Returns the user id, display name and roles only, never an e-mail or phone number.",
  label: "รายชื่อสมาชิกบอร์ด",
  // tool: BOARD_MEMBERS_TOOL,
  test: "K1.15-S2.15",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    await assertSeesBoardMembers(actor, params.id!);
    // K3i: ด่านอยู่ที่ op (เดิมอยู่แค่ประตูแอป) — เท่าหน้าตั้งค่าบอร์ดบนเว็บ · คีย์อ่านรายชื่อได้ทุกชุดสิทธิ์
    if (actor.kind !== "apikey") await assertBoardRole(ctx, params.id!, "ADMIN");
    const rows = await listMembers(ctx, params.id!);
    // 🔴 K4b: `listMembers` เป็นค่าของหน้าตั้งค่าบอร์ด — มีอีเมล และคนไม่มีชื่อได้อีเมลหรือรหัสมาในช่อง name · ห้ามส่งแถวออกทั้งก้อน
    return rows.map((m) => ({ userId: m.userId, name: personName(m.userId, m.name === m.email || m.name === m.userId ? null : m.name), role: m.role, tenantRole: m.tenantRole }));
  },
});

const boardsAccessPreview = defineKanbanOp({
  id: "boards.access.preview",
  method: "GET",
  path: "/boards/{id}/access-preview",
  kind: "read",
  // สิทธิ์จริงตรวจใน handler (ผู้ดูแลบอร์ด + จัดการสมาชิก) — ชุดอ่านของผู้ช่วยไม่มีสิทธิ์นั้น ตั้งตรงนี้ = เจ้าของร้านใช้เครื่องมือไม่ได้ (เหตุเดียวกับ `automation.rules.list`)
  action: "kanban.board.read",
  summary: "What would happen if the visibility or the branch of this board changed: how many staff members would lose (`losing`) or gain (`gaining`) the board, how many of those who lose it are still responsible for open cards on it (`losingAssignees`; they stay on the cards), and how many of its cards are mirrored on other boards (`mirrorsElsewhere`; people there keep seeing them). Changes nothing; without a parameter it compares the board with itself, so nobody loses or gains it. Requires the ADMIN role on that board and the permission kanban.board.member.manage. An API key also needs the person who created it to be able to open the board; otherwise 404.",
  label: "ดูผลก่อนเปลี่ยนว่าใครเห็นบอร์ด",
  // tool: BOARD_ACCESS_PREVIEW_TOOL,
  input: z
    .object({
      visibility: z.enum(VISIBILITY).optional().describe("The visibility to try."),
      unitId: z.string().max(40).optional().describe("The branch to try. `none` = whole company."),
    })
    .strict(),
  test: "NK3I-4.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    await assertSeesBoardMembers(actor, params.id!);
    await assertBoardRole(ctx, params.id!, "ADMIN");
    assertMayChangeAccess(actor);
    const unitId = input.unitId === undefined ? undefined : input.unitId === "none" ? null : input.unitId;
    await assertUnitOfShop(ctx.tenantId, unitId);
    return previewBoardAccess(ctx, params.id!, { ...(input.visibility ? { visibility: input.visibility } : {}), ...(unitId !== undefined ? { unitId } : {}) });
  },
});

/** เครื่องมือของเลขา/MCP (K3a) — ชั้นความเสี่ยง 1: อ่านอย่างเดียว ไม่มีข้อมูลติดต่อ */
export const BOARD_ASSIGNEES_TOOL: ApiOpTool = {
  name: "kanban_list_assignees",
  hint: "Use this to turn a person's name into the userId that kanban_assign_card needs. Pass q with part of the name when the shop has many staff.",
};

const boardsAssigneesList = defineKanbanOp({
  id: "boards.assignees.list",
  method: "GET",
  path: "/boards/{id}/assignees",
  kind: "read",
  action: "kanban.board.read",
  summary: "List the people a card on this board can be assigned to: every staff member who has joined the shop, invited to the board or not. Returns the user id and display name only, never an e-mail or phone number.",
  label: "รายชื่อคนที่มอบหมายงานได้",
  // 🔴 เปิดเครื่องมือ = เอา `//` หน้าบรรทัดล่างออก **พร้อมกับ** เติม "kanban_list_assignees" ในสกิล `tasks` ของ `src/lib/ai/skills.ts`
  //    (ไฟล์กลางของฐาน) — เปิดฝั่งเดียว `assertSkillRegistryComplete` และ fitness F13.6 แดงทันที
  // tool: BOARD_ASSIGNEES_TOOL,
  input: z.object({ q: z.string().max(120).optional().describe("Part of the person's name. Leave out to get everyone.") }).strict(),
  test: "NK3A-2.1",
  async handler({ actor, params, input }) {
    return listAssignable(kanbanCtxOf(actor), params.id!, input.q ? { q: input.q } : {});
  },
});

const memberAddInput = z
  .object({
    userId: z.string().min(1).max(40).describe("User id of a staff member of this shop."),
    role: z.enum(BOARD_ROLES).optional().describe("Board role. Default EDITOR."),
  })
  .strict();

const boardsMembersAdd = defineKanbanOp({
  id: "boards.members.add",
  method: "POST",
  path: "/boards/{id}/members",
  kind: "write",
  action: "kanban.board.member.manage",
  summary: "Invite a staff member who has joined the shop to a board. Inviting someone who is already on it changes their role; the last declared ADMIN cannot be demoted this way. An API key can only do this on a board that the person who created the key can open; any other board is a 404, as if it did not exist.",
  label: "เพิ่มสมาชิกบอร์ด",
  // tool: BOARD_MEMBER_ADD_TOOL,
  input: memberAddInput,
  test: "K1.15-S2.15",
  async handler({ actor, params, input }) {
    await assertSeesBoardMembers(actor, params.id!);
    const row = await addMember(kanbanCtxOf(actor), params.id!, input.userId, input.role ?? "EDITOR");
    return { ok: true, boardId: params.id!, userId: row.userId, role: row.role };
  },
});

const memberUpdateInput = z.object({ role: z.enum(BOARD_ROLES).describe("New board role.") }).strict();

const boardsMembersUpdate = defineKanbanOp({
  id: "boards.members.update",
  method: "PATCH",
  path: "/boards/{id}/members/{userId}",
  kind: "write",
  action: "kanban.board.member.manage",
  summary: "Change the board role of one member. The last declared ADMIN of a board cannot be demoted. An API key can only do this on a board that the person who created the key can open; any other board is a 404, as if it did not exist.",
  label: "เปลี่ยนบทบาทสมาชิกบอร์ด",
  // tool: BOARD_MEMBER_ROLE_TOOL,
  input: memberUpdateInput,
  test: "K1.15-S2.15",
  async handler({ actor, params, input }) {
    await assertSeesBoardMembers(actor, params.id!);
    await setMemberRole(kanbanCtxOf(actor), params.id!, params.userId!, input.role);
    return { ok: true, boardId: params.id!, userId: params.userId!, role: input.role };
  },
});

/** เหตุผลของการถอดสมาชิก — ข้อความต่างจาก `dangerInput` (ไม่ได้ "เก็บเข้าคลัง" อะไรทั้งนั้น) */
const memberRemoveInput = z
  .object({ reason: z.string().min(5).describe("Why this person is being removed from the board. Stored in the audit log.") })
  .strict();

const boardsMembersRemove = defineKanbanOp({
  id: "boards.members.remove",
  method: "DELETE",
  path: "/boards/{id}/members/{userId}",
  kind: "danger",
  action: "kanban.board.member.manage",
  summary: "Remove a member from a board. On a private board that person immediately stops seeing it. The last declared ADMIN of a board cannot be removed. An API key can only do this on a board that the person who created the key can open; any other board is a 404, as if it did not exist.",
  label: "ถอดสมาชิกออกจากบอร์ด",
  // tool: BOARD_MEMBER_REMOVE_TOOL,
  input: memberRemoveInput,
  test: "K1.15-S1.4",
  async handler({ actor, params }) {
    await assertSeesBoardMembers(actor, params.id!);
    await removeMember(kanbanCtxOf(actor), params.id!, params.userId!);
    return { ok: true, boardId: params.id!, userId: params.userId!, removed: true };
  },
});

const activityInput = z
  .object({
    take: z.coerce.number().int().min(1).max(100).optional().describe("How many entries to return. Default 20."),
    cursor: z.string().max(200).optional().describe("`nextCursor` of the previous page."),
  })
  .strict();

const boardsActivity = defineKanbanOp({
  id: "boards.activity",
  method: "GET",
  path: "/boards/{id}/activity",
  kind: "read",
  action: "kanban.board.read",
  summary: "History of everything that happened on a board, newest first. For an API key whose creator cannot open the board, the entries about board members (`MEMBER_ADDED`, `MEMBER_ROLE_CHANGED`, `MEMBER_REMOVED`) are left out.",
  label: "ประวัติของบอร์ด",
  input: activityInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    const page = await listBoardActivity(kanbanCtxOf(actor), params.id!, {
      take: input.take,
      cursor: input.cursor ?? null,
      withoutMembers: !(await seesBoardMembers(actor, params.id!)),
    });
    return { items: page.items, nextCursor: page.nextCursor };
  },
});

const archivedInput = z.object({ q: z.string().max(200).optional().describe("Filter by card or column name.") }).strict();

const boardsArchived = defineKanbanOp({
  id: "boards.archived",
  method: "GET",
  path: "/boards/{id}/archive",
  kind: "read",
  action: "kanban.board.read",
  summary: "What is in the archive of this board: archived cards and archived columns.",
  label: "คลังเก็บของบอร์ด",
  // tool: BOARD_ARCHIVED_TOOL,
  input: archivedInput,
  test: "K1.15-S1.3",
  async handler({ actor, params, input }) {
    const res = await listArchived(kanbanCtxOf(actor), params.id!, { q: input.q });
    return {
      cards: res.cards.map((c) => ({
        id: c.id,
        cardNo: c.cardNo,
        title: c.title,
        columnName: c.columnName,
        archivedAt: c.archivedAt,
        archivedBy: c.archivedBy,
      })),
      columns: res.columns.map((c) => ({
        id: c.id,
        name: c.name,
        cardCount: c.cardCount,
        archivedAt: c.archivedAt,
      })),
    };
  },
});

// ───────────────────────── K2.12: มุมมองตาราง/ปฏิทินของบอร์ดผ่าน API ─────────────────────────

const boardsTableInput = z
  .object({
    ...boardFiltersInput,
    group: z.enum(["column", "assignee", "label"]).optional().describe("Group rows by column, assignee or label."),
    sort: z.enum(["position", "due", "created", "updated"]).optional().describe("Sort order. Default position (the board's own order)."),
    page: z.coerce.number().int().min(1).optional().describe("Page number. Default 1."),
    pageSize: z.coerce.number().int().min(1).max(500).optional().describe("Rows per page. Default the shop's table page size."),
  })
  .strict();

const boardsTable = defineKanbanOp({
  id: "boards.table",
  method: "GET",
  path: "/boards/{id}/table",
  kind: "read",
  action: "kanban.board.read",
  summary: "Spreadsheet-shaped view of a board's cards: one row per card, with filters, grouping, sorting and paging — the same data as the Table view of the app.",
  label: "มุมมองตารางของบอร์ด",
  input: boardsTableInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const filters = {
      ...(input.q ? { q: input.q } : {}),
      ...(input.assignee ? { assignee: input.assignee } : {}),
      ...(input.label ? { label: input.label } : {}),
      ...(input.due ? { due: input.due } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.column ? { column: input.column } : {}),
    };
    return listBoardTable(ctx, kanbanActorOf(actor), params.id!, {
      now: new Date(),
      filters,
      ...(input.group ? { group: input.group } : {}),
      ...(input.sort ? { sort: input.sort } : {}),
      ...(input.page ? { page: input.page } : {}),
      ...(input.pageSize ? { pageSize: input.pageSize } : {}),
    });
  },
});

const isoDateTime = z.iso.datetime({ offset: true }).describe("ISO-8601 timestamp in UTC, for example 2026-10-05T00:00:00.000Z");

const boardsCalendarInput = z
  .object({
    ...boardFiltersInput,
    from: isoDateTime.describe("Start of the window (inclusive)."),
    to: isoDateTime.describe("End of the window (exclusive)."),
    includeExternal: z.enum(["true", "false"]).transform((v) => v === "true").optional().describe("Mix in read-only events from the shop's other calendars, limited to what the caller may see: bookings and hotel stays (with the customer's name) need calendar.event.read, leave needs hr.leave.read; the rest is left out without an error. The window may then be at most 62 days and `to` must not be before `from` (422 otherwise). Default false."),
  })
  .strict();

const boardsCalendar = defineKanbanOp({
  id: "boards.calendar",
  method: "GET",
  path: "/boards/{id}/calendar",
  kind: "read",
  action: "kanban.board.read",
  summary: "Cards of a board grouped by due day inside a window, plus the tray of cards with no due date — the same data as the Calendar view of the app.",
  label: "มุมมองปฏิทินของบอร์ด",
  input: boardsCalendarInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    // K3n L-c: ตารางความเสี่ยงตัด `includeExternal` จากเครื่องมือ แต่ตัวรันกลางยังไม่บังคับ ⇒ ผู้ช่วย/MCP ที่อ่านแทนคนไม่ได้รายการระบบอื่นแม้ส่งช่องนี้มา
    const includeExternal = input.includeExternal === true && !isAgentActor(actor);
    if (includeExternal && Date.parse(input.to) < Date.parse(input.from)) {
      const th = "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม";
      throw new ApiError(422, "validation", th, "`to` must not be before `from`.", undefined, [{ path: "to", message: th }]);
    }
    if (includeExternal && Date.parse(input.to) - Date.parse(input.from) > EXTERNAL_MAX_DAYS * 86_400_000) {
      const th = `ขอรายการจากระบบอื่นได้ครั้งละไม่เกิน ${EXTERNAL_MAX_DAYS} วัน`;
      throw new ApiError(422, "validation", th, `With includeExternal the window may be at most ${EXTERNAL_MAX_DAYS} days. Ask for shorter windows.`, undefined, [{ path: "to", message: th }]);
    }
    const filters = {
      ...(input.q ? { q: input.q } : {}),
      ...(input.assignee ? { assignee: input.assignee } : {}),
      ...(input.label ? { label: input.label } : {}),
      ...(input.due ? { due: input.due } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.column ? { column: input.column } : {}),
    };
    return listBoardCalendar(ctx, kanbanActorOf(actor), params.id!, {
      from: new Date(input.from),
      to: new Date(input.to),
      now: new Date(),
      filters,
      includeExternal,
    });
  },
});

// K2a — เมนู ⋯ ของหัวบอร์ด "บันทึกเป็นเทมเพลต" · คีย์ชั้น 1 เท่าปุ่มเว็บ (เข้าโมดูลได้) · ด่านจริง = ADMIN ของบอร์ดใน service
const boardsSaveAsTemplate = defineKanbanOp({
  id: "boards.saveAsTemplate",
  method: "POST",
  path: "/boards/{id}/save-as-template",
  kind: "write",
  action: "kanban.board.read",
  summary: "Save a board as a new board template of the shop: columns, labels and active cards with their checklists. Assignees, due dates and archived cards are left out. Cards that come from HR records (leave, employees, HR approvals), copies and mirrors included, are left out too, because everyone who can read task boards can read the template. Requires the ADMIN role on the board; a key also needs the scope kanban.template.manage.",
  label: "บันทึกบอร์ดเป็นเทมเพลต",
  input: z
    .object({
      name: z.string().trim().min(1).max(120).describe("Name of the new template."),
      description: z.string().trim().max(500).optional().describe("What the template is for."),
    })
    .strict(),
  test: "NK2A-8.S1",
  async handler({ actor, params, input }) {
    assertKeyScope(actor, "kanban.template.manage");
    const t = await hrCheckOrRetry(() => saveBoardAsTemplate(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!, input));
    return { id: t.id, scope: t.scope, name: t.name, description: t.description, icon: t.icon, structure: t.structure, createdAt: t.createdAt };
  },
});

// ───────────────────────── K2b: ส่งออก CSV · ไทม์ไลน์ ─────────────────────────

const boardsExportCsv = defineKanbanOp({
  id: "boards.export.csv",
  method: "GET",
  path: "/boards/{id}/export",
  kind: "read",
  // รายงานหนึ่งใบอ่านทั้งบอร์ด ไม่แบ่งหน้า ⇒ ถังเพดานเดียวกับรายงาน
  rate: "report",
  action: "kanban.board.read",
  summary: "Every card of a board that matches the filters as a CSV file (Thai headers, UTF-8 with BOM), identical to the Export CSV button of the Table view. Send Accept: text/csv to get the file itself; otherwise the answer is { filename, csv }. There is no row limit, so use the filters on very large boards. Contains the names of the people responsible.",
  label: "ส่งออกการ์ดของบอร์ดเป็น CSV",
  input: z.object(boardFiltersInput).strict(),
  test: "NK2B-1.S1",
  csv: (_ctx, data) => (data as { csv: string }).csv,
  async handler({ actor, params, input }) {
    const csv = await exportCardsCsv(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!, { now: new Date(), filters: boardFiltersOf(input) });
    return csvFile("kanban-board", csv);
  },
});

const boardsTimeline = defineKanbanOp({
  id: "boards.timeline",
  method: "GET",
  path: "/boards/{id}/timeline",
  kind: "read",
  action: "kanban.board.read",
  summary: "Cards of a board as bars from start date to due date, grouped into rows, plus how many cards have no due date - the same data as the Timeline view of the app. The window starts on the Monday (Thai time) of the given day and covers 14, 42 or 91 days.",
  label: "มุมมองไทม์ไลน์ของบอร์ด",
  input: z
    .object({
      ...boardFiltersInput,
      zoom: z.enum(TIMELINE_ZOOMS).optional().describe("week = 14 days, month = 42 days (default), quarter = 91 days."),
      group: z.enum(["column", "assignee", "label"]).optional().describe("What each row stands for. Default column."),
      from: z.iso.date().optional().describe("Day the window starts, YYYY-MM-DD in Thai time, moved back to the Monday of that week. Default today."),
    })
    .strict(),
  test: "NK2B-3.S1",
  async handler({ actor, params, input }) {
    const now = new Date();
    const zoom = input.zoom ?? "month";
    const { from, to, fromDay } = timelineWindow(zoom, now, input.from);
    const data = await listBoardTimeline(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!, {
      from,
      to,
      now,
      filters: boardFiltersOf(input),
      ...(input.group ? { group: input.group } : {}),
    });
    return { ...data, zoom, from: fromDay };
  },
});

export const BOARDS_OPS: ApiOp[] = [
  boardsList,
  boardsGet,
  boardsSummary,
  boardsCreate,
  unitsList,
  boardsUpdate,
  boardsArchive,
  boardsRestore,
  boardsArchivedList,
  boardsStar,
  boardsMembersList,
  boardsAccessPreview,
  boardsAssigneesList,
  boardsMembersAdd,
  boardsMembersUpdate,
  boardsMembersRemove,
  boardsActivity,
  boardsArchived,
  boardsTable,
  boardsCalendar,
  boardsSaveAsTemplate,
  boardsExportCsv,
  boardsTimeline,
];
