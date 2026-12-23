// app-access.ts — op ของบอร์ดงานที่เรียกผ่านประตูแอป `/api/mobile/v1/kanban/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// ด่านของปุ่มเว็บมี 2 ชั้นเสมอ: คีย์สิทธิ์ (server action) + บทบาทในบอร์ด (service) — op ส่วนใหญ่เรียก service ตัวเดียวกันจึงได้ชั้นที่สองมาเอง
// 🔴 3 op ที่ service ไม่ตรวจบทบาทให้และ op ก็ไม่ได้ตรวจ (คีย์ API เห็นทุกบอร์ดอยู่แล้วจึงไม่มีผลที่ REST) ⇒ ต้องมี `guard`:
//    `cards.assignees.set` · `cards.labels.set` (การ์ดของบอร์ดที่มองไม่เห็น) · `cards.create` (คอลัมน์ของบอร์ดอื่น — op สร้างการ์ดก่อนแล้วค่อยตรวจ)

import { ApiError } from "@/lib/api/respond";
import type { AppAccessTable, AppGuard } from "@/lib/api/app-access";
import { KanbanForbiddenError } from "../access";
import { canManageAutomation } from "../automation";
import { assertBoardRole, assertCardRole, assertColumnRole } from "../members";
import { kanbanActorOf, kanbanCtxOf } from "./actor";

const NO_WEB_BUTTON = "เว็บไม่มีปุ่มนี้ — ไม่มีสิทธิ์ของปุ่มให้เทียบ";

const COMMENT = ["kanban.card.comment", "kanban.card.update"] as const;
const ATTACH = ["kanban.card.attach", "kanban.card.update"] as const;

const cardEditor: AppGuard = async ({ actor, params }) => {
  await assertCardRole(kanbanCtxOf(actor), params.id ?? "", "EDITOR");
};

/** คอลัมน์ปลายทางต้องแก้ได้จริง และอยู่ในบอร์ดของ path — ตรวจก่อนสร้างการ์ด */
const columnOfBoard: AppGuard = async ({ actor, params, input }) => {
  const { boardId } = await assertColumnRole(kanbanCtxOf(actor), String(input.columnId ?? ""), "EDITOR");
  if (boardId !== params.id) {
    throw new ApiError(422, "validation", "คอลัมน์ที่ระบุไม่ได้อยู่ในบอร์ดนี้", "The column does not belong to the board in the path.", undefined, [{ path: "columnId", message: "ต้องเป็นคอลัมน์ของบอร์ดใน path" }]);
  }
};

/** รายชื่อสมาชิกมีอีเมล — บนเว็บอยู่ในหน้าตั้งค่าบอร์ด (ผู้ดูแลบอร์ดเท่านั้น) */
const boardAdmin: AppGuard = async ({ actor, params }) => {
  await assertBoardRole(kanbanCtxOf(actor), params.id ?? "", "ADMIN");
};

/** หน้ากฎอัตโนมัติ: ผู้ดูแลบอร์ด + ได้รับสิทธิ์ตั้งกฎชัด ๆ (ผู้จัดการไม่ได้โดยปริยาย) */
const rulesAdmin: AppGuard = async (ctx) => {
  await boardAdmin(ctx);
  if (!canManageAutomation(kanbanActorOf(ctx.actor))) throw new KanbanForbiddenError("ต้องมีสิทธิ์ “ตั้งกฎอัตโนมัติของบอร์ด” ถึงจะดูกฎได้");
};

/** เว็บมีแต่งานของตัวเอง — op อ่านด้วยบทบาทของฉันแต่ id ของเขา จึงเห็นการ์ดในบอร์ดส่วนตัวของเขาได้ */
const ownTasks: AppGuard = ({ actor, input }) => {
  if (input.userId !== undefined && input.userId !== actor.userId) {
    throw new ApiError(403, "forbidden", "ดูงานของคนอื่นจากหน้านี้ไม่ได้ — ดูได้เฉพาะงานของคุณ", "Only your own tasks are available here.");
  }
};

export const KANBAN_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { web: "lib/modules/kanban/access.ts:59 canReadKanban" },
    "boards.list": { web: "app/app/sys/[id]/kanban/boards/page.tsx:19 canReadKanban", fields: { includeArchived: [] } },
    "boards.get": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "boards.summary": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:158 boardSummary" },
    "boards.create": { web: "lib/modules/kanban/actions.ts:1184 createBoardFromTemplateAction", fields: { description: [], color: [] } },
    "boards.update": { web: "lib/modules/kanban/actions.ts:226 renameBoardAction", fields: { description: [], color: [], unitId: [], visibility: [] } },
    "boards.archive": { web: "lib/modules/kanban/actions.ts:250 archiveBoardAction" },
    "boards.star": { web: "lib/modules/kanban/actions.ts:239 starBoardAction" },
    "boards.members.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/settings/[tab]/page.tsx:129 listMembers", guard: boardAdmin },
    "boards.activity": { web: "lib/modules/kanban/actions.ts:1122 listBoardActivityAction" },
    "boards.archived": { web: "lib/modules/kanban/actions.ts:1334 listArchivedAction" },
    "boards.table": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:188 listBoardTable" },
    "boards.calendar": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:152 listBoardCalendar" },
    "columns.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "columns.create": { web: "lib/modules/kanban/actions.ts:264 createColumnAction" },
    "columns.update": { web: "lib/modules/kanban/actions.ts:298 renameColumnAction" },
    "columns.move": { web: "lib/modules/kanban/actions.ts:308 moveColumnAction", can: ["kanban.column.create"] },
    "columns.archive": { web: "lib/modules/kanban/actions.ts:277 archiveColumnAction" },
    "columns.restore": { web: "lib/modules/kanban/actions.ts:1351 restoreColumnAction" },
    "columns.move-all": { web: "lib/modules/kanban/actions.ts:356 moveAllCardsAction" },
    "cards.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "cards.get": { web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "cards.create": { web: "lib/modules/kanban/actions.ts:372 createCardAction", fields: { labels: ["kanban.label.manage"], description: ["kanban.card.update"], startAt: ["kanban.card.update"] }, guard: columnOfBoard },
    "cards.update": { web: "lib/modules/kanban/actions.ts:522 updateCardFieldsAction" },
    "cards.move": { web: "lib/modules/kanban/actions.ts:443 moveCardAction", fields: { force: [] } },
    "cards.archive": { web: "lib/modules/kanban/actions.ts:582 archiveCardAction" },
    "cards.restore": { web: "lib/modules/kanban/actions.ts:599 restoreCardAction", can: ["kanban.card.update"] },
    "cards.duplicate": { web: "lib/modules/kanban/actions.ts:560 duplicateCardAction" },
    "cards.mirror": { web: "lib/modules/kanban/actions.ts:695 mirrorCardAction" },
    "cards.complete": { web: "lib/modules/kanban/actions.ts:1272 completeCardAction" },
    "cards.assignees.set": { web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction", guard: cardEditor },
    "cards.labels.set": { web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"], guard: cardEditor },
    "cards.activity": { web: "lib/modules/kanban/actions.ts:1095 listCardTimelineAction" },
    "cards.fields.set": { web: "lib/modules/kanban/actions.ts:1840 setCardFieldValueAction" },
    "cards.recurrence.set": { web: "lib/modules/kanban/actions.ts:1995 setCardRecurrenceAction" },
    "cards.detail": { web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "cards.setDue": { web: "lib/modules/kanban/actions.ts:522 updateCardFieldsAction" },
    "labels.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "labels.create": { web: "lib/modules/kanban/actions.ts:716 createLabelAction" },
    "checklists.create": { web: "lib/modules/kanban/actions.ts:743 createChecklistAction" },
    "checklists.update": { web: "lib/modules/kanban/actions.ts:762 renameChecklistAction" },
    "checklists.delete": { web: "lib/modules/kanban/actions.ts:782 deleteChecklistAction" },
    "checklist-items.create": { web: "lib/modules/kanban/actions.ts:801 addChecklistItemAction" },
    "checklist-items.update": { web: "lib/modules/kanban/actions.ts:846 editChecklistItemAction" },
    "checklist-items.delete": { web: "lib/modules/kanban/actions.ts:872 deleteChecklistItemAction" },
    "checklist-items.move": { web: "lib/modules/kanban/actions.ts:891 moveChecklistItemAction" },
    "comments.list": { web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "comments.create": { web: "lib/modules/kanban/actions.ts:925 addCommentAction", can: COMMENT },
    "comments.update": { web: "lib/modules/kanban/actions.ts:944 editCommentAction", can: COMMENT },
    "comments.delete": { web: "lib/modules/kanban/actions.ts:964 deleteCommentAction", can: COMMENT },
    "attachments.list": { web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "attachments.create": { web: "lib/modules/kanban/actions.ts:1018 uploadAttachmentAction", can: ATTACH },
    "attachments.delete": { web: "lib/modules/kanban/actions.ts:1046 removeAttachmentAction", can: ATTACH },
    "cards.cover": { web: "lib/modules/kanban/actions.ts:1065 setCoverAction", can: ATTACH },
    "search": { web: "lib/modules/kanban/actions.ts:1155 searchCardsAction" },
    "my-tasks": { web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:26 myTasksOverview", guard: ownTasks },
    "templates.list": { web: "app/app/sys/[id]/kanban/boards/page.tsx:23 boardsHome" },
    "views.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:125 listViews" },
    "views.create": { web: "lib/modules/kanban/actions.ts:1646 saveViewAction" },
    "views.delete": { web: "lib/modules/kanban/actions.ts:1697 deleteViewAction" },
    "fields.list": { web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "fields.create": { web: "lib/modules/kanban/actions.ts:1745 createFieldAction" },
    "fields.update": { web: "lib/modules/kanban/actions.ts:1773 updateFieldAction" },
    "fields.delete": { web: "lib/modules/kanban/actions.ts:1800 deleteFieldAction" },
    "templates.cards.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:194 listCardTemplates" },
    "templates.cards.create": { web: "lib/modules/kanban/actions.ts:1872 saveCardTemplateAction", can: ["kanban.board.read"] },
    "inbox.list": { web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:27 listInbox" },
    "inbox.quickAdd": { web: "lib/modules/kanban/actions.ts:2018 quickAddInboxAction", can: ["kanban.board.read"] },
    "inbox.move": { web: "lib/modules/kanban/actions.ts:2035 moveInboxToBoardAction" },
    "automation.rules.list": { web: "app/app/sys/[id]/kanban/automation/page.tsx:34 canManageAutomation", can: ["kanban.automation.manage"], guard: rulesAdmin },
    "automation.rules.create": { web: "lib/modules/kanban/automation-actions.ts:58 createRuleAction" },
    "automation.rules.toggle": { web: "lib/modules/kanban/automation-actions.ts:87 toggleRuleAction" },
    "automation.rules.dryRun": { web: "lib/modules/kanban/automation-actions.ts:114 dryRunAction" },
    "reports.overdue": { web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "reports.workload": { web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "reports.throughput": { web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "reports.aging": { web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "cards.watch": { web: "lib/modules/kanban/actions.ts:1576 watchAction" },
    "cards.unwatch": { web: "lib/modules/kanban/actions.ts:1594 unwatchAction" },
    "cards.links.list": { web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "cards.links.add": { web: "lib/modules/kanban/actions.ts:2085 addCardLinkAction" },
    "cards.links.remove": { web: "lib/modules/kanban/actions.ts:2111 removeCardLinkAction" },
  },
  closed: {
    "boards.restore": NO_WEB_BUTTON,
    "boards.members.add": NO_WEB_BUTTON,
    "boards.members.update": NO_WEB_BUTTON,
    "boards.members.remove": NO_WEB_BUTTON,
    "labels.update": NO_WEB_BUTTON,
    "labels.delete": NO_WEB_BUTTON,
  },
  // K2 (session บอร์ดงาน 23 ธ.ค.): op ใหม่ 38 ตัว — ยังไม่ตัดสิน = ปิดที่ประตูแอป รอใบ K2c ตัดสินรายตัว
  undecided: [
    "automation.buttons.run",
    "automation.rules.delete",
    "automation.rules.update",
    "automation.runs.list",
    "boards.email.enable",
    "boards.email.get",
    "boards.email.rotate",
    "boards.export.csv",
    "boards.saveAsTemplate",
    "boards.timeline",
    "boards.unwatch",
    "boards.watch",
    "calendar",
    "cards.bulk",
    "cards.bulkArchive",
    "cards.createFromTemplate",
    "columns.unwatch",
    "columns.watch",
    "fields.reorder",
    "inbox.dismiss",
    "overview",
    "reports.export.csv",
    "settings.apiKeys.create",
    "settings.apiKeys.list",
    "settings.apiKeys.revoke",
    "settings.integrations.get",
    "settings.integrations.set",
    "settings.notify.get",
    "settings.notify.set",
    "templates.cards.delete",
    "templates.cards.reorder",
    "templates.cards.update",
    "undo",
    "views.reorder",
    "views.system.create",
    "views.system.list",
    "views.update",
    "watching.list",
  ],
};
