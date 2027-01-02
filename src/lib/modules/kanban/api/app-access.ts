// app-access.ts — op ของบอร์ดงานที่เรียกผ่านประตูแอป `/api/mobile/v1/kanban/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// ด่านของปุ่มเว็บมี 2 ชั้นเสมอ: คีย์สิทธิ์ (server action) + บทบาทในบอร์ด (service) — op ส่วนใหญ่เรียก service ตัวเดียวกันจึงได้ชั้นที่สองมาเอง
// `guard` ของ `cards.assignees.set` · `cards.labels.set` · `cards.create`: ตัว op ตรวจเองแล้วตั้งแต่ K2c (ก1–ก3) — guard คงไว้ซ้ำสองชั้น รอฐานเป็นคนถอด

import { ApiError } from "@/lib/api/respond";
import type { AppAccessTable, AppGuard } from "@/lib/api/app-access";
import { evaluate } from "@/lib/core/rbac";
import { KanbanForbiddenError } from "../access";
import { canManageAutomation } from "../automation";
import { assertBoardRole, assertColumnRole, assertLabelRole } from "../members";
import { kanbanActorOf, kanbanCtxOf } from "./actor";
import { assertCardEditor, hideNotFound } from "./guards";

const COMMENT = ["kanban.card.comment", "kanban.card.update"] as const;
const ATTACH = ["kanban.card.attach", "kanban.card.update"] as const;

const cardEditor: AppGuard = async ({ actor, params }) => {
  await assertCardEditor(actor, params.id ?? "");
};

/** คอลัมน์ปลายทางต้องแก้ได้จริง และอยู่ในบอร์ดของ path — ตรวจก่อนสร้างการ์ด */
const columnOfBoard: AppGuard = async ({ actor, params, input }) => {
  const { boardId } = await hideNotFound("ไม่พบคอลัมน์ปลายทางในบอร์ดนี้", () => assertColumnRole(kanbanCtxOf(actor), String(input.columnId ?? ""), "EDITOR"));
  if (boardId !== params.id) {
    throw new ApiError(422, "validation", "คอลัมน์ที่ระบุไม่ได้อยู่ในบอร์ดนี้", "The column does not belong to the board in the path.", undefined, [{ path: "columnId", message: "ต้องเป็นคอลัมน์ของบอร์ดใน path" }]);
  }
};

/** รายชื่อสมาชิกมีอีเมล — บนเว็บอยู่ในหน้าตั้งค่าบอร์ด (ผู้ดูแลบอร์ดเท่านั้น) */
const boardAdmin: AppGuard = async ({ actor, params }) => {
  await assertBoardRole(kanbanCtxOf(actor), params.id ?? "", "ADMIN");
};

const ACCESS = "kanban.board.member.manage";

const labelBoardAdmin: AppGuard = async ({ actor, params }) => {
  await hideNotFound("ไม่พบป้ายกำกับนี้", () => assertLabelRole(kanbanCtxOf(actor), params.id ?? "", "ADMIN"));
};

/** หน้ากฎอัตโนมัติ: ผู้ดูแลบอร์ด + ได้รับสิทธิ์ตั้งกฎชัด ๆ (ผู้จัดการไม่ได้โดยปริยาย) */
const rulesAdmin: AppGuard = async (ctx) => {
  await boardAdmin(ctx);
  if (!canManageAutomation(kanbanActorOf(ctx.actor))) throw new KanbanForbiddenError("ต้องมีสิทธิ์ “ตั้งกฎอัตโนมัติของบอร์ด” ถึงจะดูกฎได้");
};

/**
 * คีย์ API: หน้าตั้งค่าเปิดให้ทุกคนที่เข้าโมดูลได้ แล้วตรวจ 2 ชั้นใน `gate()` ของ settings-actions.ts — ตัวตรวจเดียวกับที่นี่
 * (ดูรายการไม่ต้องมีสิทธิ์แพลตฟอร์ม แต่เข้มกว่าเว็บ: ต้องจัดการสมาชิกบอร์ดได้ · คำตัดสิน K2b)
 */
const keyManager = (platform?: "api.key.create" | "api.key.revoke"): AppGuard => ({ actor }) => {
  const mc = actor.membership;
  if (evaluate(mc, { module: "kanban", action: "kanban.board.member.manage" }) && (!platform || evaluate(mc, { module: "api", action: platform }))) return;
  throw new KanbanForbiddenError("ต้องมีสิทธิ์จัดการสมาชิกบอร์ดและสิทธิ์จัดการคีย์ API จึงจะทำรายการนี้ได้");
};

export const KANBAN_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/kanban/access.ts:59 canReadKanban" },
    "boards.list": { input: "includeArchived", web: "app/app/sys/[id]/kanban/boards/page.tsx:19 canReadKanban", fields: { includeArchived: [] } },
    "boards.get": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "boards.summary": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:158 boardSummary" },
    "boards.create": { input: "color description name template unitId visibility", web: "lib/modules/kanban/actions.ts:1184 createBoardFromTemplateAction", fields: { description: [], color: [] } },
    "boards.update": { input: "color description name unitId visibility", web: "lib/modules/kanban/actions.ts:226 renameBoardAction", fields: { description: [], color: [], unitId: [ACCESS], visibility: [ACCESS] } },
    "boards.archive": { input: "reason", web: "lib/modules/kanban/actions.ts:250 archiveBoardAction" },
    // K3k: เว็บไม่มีปุ่มกู้ — เกณฑ์กู้ = เกณฑ์เก็บ (สิทธิ์ของปุ่มเก็บ + ผู้ดูแลบอร์ด) · ตัว op ตรวจเองด้วย
    "boards.restore": { input: "", web: "lib/modules/kanban/actions.ts:250 archiveBoardAction", guard: boardAdmin },
    "boards.archivedList": { input: "", web: "lib/modules/kanban/actions.ts:250 archiveBoardAction", can: ["kanban.board.delete"] },
    "boards.star": { input: "starred", web: "lib/modules/kanban/actions.ts:239 starBoardAction" },
    "boards.members.list": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/settings/[tab]/page.tsx:129 listMembers", pageCan: ["kanban.board.read"], guard: boardAdmin },
    // K3i: เว็บยังไม่มีปุ่มจัดการสมาชิก ("เร็ว ๆ นี้") — เทียบกับปุ่มของผู้ดูแลบอร์ดที่ใช้คีย์สิทธิ์เดียวกัน · บทบาทผู้ดูแลตรวจใน service หลังล็อก
    "boards.members.add": { input: "role userId", web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.members.update": { input: "role", web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.members.remove": { input: "reason", web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.access.preview": { input: "unitId visibility", web: "app/app/sys/[id]/kanban/b/[boardId]/settings/[tab]/page.tsx:129 listMembers", pageCan: ["kanban.board.read"], guard: boardAdmin },
    "boards.assignees.list": { input: "q", web: "lib/modules/kanban/actions.ts:976 listMentionTargetsAction" },
    "boards.activity": { input: "cursor take", web: "lib/modules/kanban/actions.ts:1122 listBoardActivityAction" },
    "boards.archived": { input: "q", web: "lib/modules/kanban/actions.ts:1334 listArchivedAction" },
    "boards.table": { input: "assignee column due group label page pageSize q sort status", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:188 listBoardTable" },
    "boards.calendar": { input: "assignee column due from includeExternal label q status to", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:152 listBoardCalendar" },
    "columns.list": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "columns.create": { input: "name", web: "lib/modules/kanban/actions.ts:264 createColumnAction" },
    "columns.update": { input: "isDoneColumn name wipLimit", web: "lib/modules/kanban/actions.ts:298 renameColumnAction" },
    "columns.move": { input: "afterColumnId beforeColumnId", web: "lib/modules/kanban/actions.ts:308 moveColumnAction", can: ["kanban.column.create"] },
    "columns.archive": { input: "reason", web: "lib/modules/kanban/actions.ts:277 archiveColumnAction" },
    "columns.restore": { input: "", web: "lib/modules/kanban/actions.ts:1351 restoreColumnAction" },
    "columns.move-all": { input: "toColumnId", web: "lib/modules/kanban/actions.ts:356 moveAllCardsAction" },
    "cards.list": { input: "assignee columnId includeArchived q status", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "cards.get": { input: "", web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "cards.create": { input: "assigneeUserId columnId description dueAt labels startAt title", web: "lib/modules/kanban/actions.ts:372 createCardAction", fields: { labels: ["kanban.label.manage"], description: ["kanban.card.update"], startAt: ["kanban.card.update"] }, guard: columnOfBoard },
    "cards.update": { input: "description descriptionFormat dueAt ifContentVersion reminderMinutesBefore startAt title", web: "lib/modules/kanban/actions.ts:522 updateCardFieldsAction" },
    "cards.move": { input: "afterCardId beforeCardId force toColumnId", web: "lib/modules/kanban/actions.ts:443 moveCardAction", fields: { force: [] } },
    "cards.archive": { input: "reason", web: "lib/modules/kanban/actions.ts:582 archiveCardAction" },
    "cards.restore": { input: "", web: "lib/modules/kanban/actions.ts:599 restoreCardAction", can: ["kanban.card.update"] },
    "cards.duplicate": { input: "", web: "lib/modules/kanban/actions.ts:560 duplicateCardAction" },
    "cards.mirror": { input: "toBoardId toColumnId", web: "lib/modules/kanban/actions.ts:695 mirrorCardAction" },
    "cards.complete": { input: "", web: "lib/modules/kanban/actions.ts:1272 completeCardAction" },
    "cards.assignees.set": { input: "userIds", web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction", guard: cardEditor },
    "cards.labels.set": { input: "labelIds", web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"], guard: cardEditor },
    "cards.activity": { input: "cursor take", web: "lib/modules/kanban/actions.ts:1095 listCardTimelineAction" },
    "cards.fields.set": { input: "ifContentVersion value", web: "lib/modules/kanban/actions.ts:1840 setCardFieldValueAction" },
    "cards.recurrence.set": { input: "rule", web: "lib/modules/kanban/actions.ts:1995 setCardRecurrenceAction" },
    "cards.detail": { input: "", web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "cards.setDue": { input: "dueAt reminderMinutesBefore startAt", web: "lib/modules/kanban/actions.ts:522 updateCardFieldsAction" },
    "labels.list": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "labels.create": { input: "color name", web: "lib/modules/kanban/actions.ts:716 createLabelAction" },
    "labels.update": { input: "color name", web: "lib/modules/kanban/actions.ts:716 createLabelAction" },
    // ผู้ดูแลบอร์ดเท่านั้น — ตัว op ตรวจเองทุกทางแล้ว (K3k) guard คงไว้ซ้ำสองชั้น
    "labels.delete": { input: "", web: "lib/modules/kanban/actions.ts:716 createLabelAction", guard: labelBoardAdmin },
    "checklists.create": { input: "title", web: "lib/modules/kanban/actions.ts:743 createChecklistAction" },
    "checklists.update": { input: "title", web: "lib/modules/kanban/actions.ts:762 renameChecklistAction" },
    "checklists.delete": { input: "", web: "lib/modules/kanban/actions.ts:782 deleteChecklistAction" },
    "checklist-items.create": { input: "assigneeUserId dueAt text", web: "lib/modules/kanban/actions.ts:801 addChecklistItemAction" },
    "checklist-items.update": { input: "assigneeUserId done dueAt text", web: "lib/modules/kanban/actions.ts:846 editChecklistItemAction" },
    "checklist-items.delete": { input: "", web: "lib/modules/kanban/actions.ts:872 deleteChecklistItemAction" },
    "checklist-items.move": { input: "afterItemId beforeItemId", web: "lib/modules/kanban/actions.ts:891 moveChecklistItemAction" },
    "comments.list": { input: "", web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "comments.create": { input: "body", web: "lib/modules/kanban/actions.ts:925 addCommentAction", can: COMMENT },
    "comments.update": { input: "body", web: "lib/modules/kanban/actions.ts:944 editCommentAction", can: COMMENT },
    "comments.delete": { input: "", web: "lib/modules/kanban/actions.ts:964 deleteCommentAction", can: COMMENT },
    "attachments.list": { input: "", web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "attachments.create": { input: "contentType dataBase64 filename", web: "lib/modules/kanban/actions.ts:1018 uploadAttachmentAction", can: ATTACH },
    "attachments.delete": { input: "", web: "lib/modules/kanban/actions.ts:1046 removeAttachmentAction", can: ATTACH },
    "cards.cover": { input: "attachmentId", web: "lib/modules/kanban/actions.ts:1065 setCoverAction", can: ATTACH },
    "search": { input: "assignee board boardId cursor due label q sort status take", web: "lib/modules/kanban/actions.ts:1155 searchCardsAction" },
    "my-tasks": { input: "userId", web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:26 myTasksOverview", pageCan: ["kanban.board.read"] }, // งานของคนอื่น = 403 ในตัว op (K3c)
    "templates.list": { input: "", web: "app/app/sys/[id]/kanban/boards/page.tsx:23 boardsHome" },
    "views.list": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:125 listViews" },
    "views.create": { input: "config name scope", web: "lib/modules/kanban/actions.ts:1646 saveViewAction" },
    "views.delete": { input: "", web: "lib/modules/kanban/actions.ts:1697 deleteViewAction" },
    "fields.list": { input: "", web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "fields.create": { input: "name options showOnCard type", web: "lib/modules/kanban/actions.ts:1745 createFieldAction" },
    "fields.update": { input: "ifContentVersion name options showOnCard", web: "lib/modules/kanban/actions.ts:1773 updateFieldAction" },
    "fields.delete": { input: "", web: "lib/modules/kanban/actions.ts:1800 deleteFieldAction" },
    "templates.cards.list": { input: "", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:194 listCardTemplates" },
    "templates.cards.create": { input: "name", web: "lib/modules/kanban/actions.ts:1872 saveCardTemplateAction", can: ["kanban.board.read"] },
    "inbox.list": { input: "", web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:27 listInbox", pageCan: ["kanban.board.read"] },
    "inbox.quickAdd": { input: "note title", web: "lib/modules/kanban/actions.ts:2018 quickAddInboxAction", can: ["kanban.board.read"] },
    "inbox.move": { input: "assigneeUserIds boardId columnId dueAt", web: "lib/modules/kanban/actions.ts:2035 moveInboxToBoardAction" },
    "automation.rules.list": { input: "", web: "app/app/sys/[id]/kanban/automation/page.tsx:34 canManageAutomation", can: ["kanban.automation.manage"], guard: rulesAdmin },
    "automation.rules.create": { input: "actions conditions dueOffsetDays event kind name scheduleCron", web: "lib/modules/kanban/automation-actions.ts:59 createRuleAction" },
    "automation.rules.toggle": { input: "enabled", web: "lib/modules/kanban/automation-actions.ts:88 toggleRuleAction" },
    "automation.rules.dryRun": { input: "actions conditions days dueOffsetDays event kind name scheduleCron", web: "lib/modules/kanban/automation-actions.ts:115 dryRunAction" },
    "reports.overdue": { input: "boardId", web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "reports.workload": { input: "boardId", web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "reports.throughput": { input: "boardId weeks", web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "reports.aging": { input: "boardId", web: "app/app/sys/[id]/kanban/reports/page.tsx:34 canViewReports" },
    "cards.watch": { input: "", web: "lib/modules/kanban/actions.ts:1576 watchAction" },
    "cards.unwatch": { input: "", web: "lib/modules/kanban/actions.ts:1594 unwatchAction" },
    "cards.links.list": { input: "", web: "lib/modules/kanban/actions.ts:507 getCardDetailAction" },
    "cards.links.add": { input: "label linkId linkType role", web: "lib/modules/kanban/actions.ts:2085 addCardLinkAction" },
    "cards.links.remove": { input: "linkRowId", web: "lib/modules/kanban/actions.ts:2111 removeCardLinkAction" },
    // ── K2c: op ใหม่ของ K2 (38) ──
    //   `boards.saveAsTemplate` (`saveBoardAsTemplateAction`) · `settings.notify.set` (`setKanbanNotifyPrefsAction`): server action ของปุ่มไม่ตรวจคีย์ชั้น 1 เลย ⇒ อ้างหน้าที่ปุ่มอยู่ (ต้องเปิดหน้าได้ก่อน) · ด่านจริงอยู่ใน service (ผู้ดูแลบอร์ด / ของตัวเอง)
    //   `boards.email.get`: หน้าตั้งค่าบอร์ดแสดงให้ผู้ดูแลบอร์ดทุกคน แต่ op ขอสิทธิ์จัดการสมาชิกด้วยเท่าปุ่มเปิดที่อยู่ (ซึ่งคืนที่อยู่เดียวกัน)
    "automation.buttons.run": { input: "cardId", web: "lib/modules/kanban/automation-actions.ts:129 runButtonAction" },
    "automation.rules.update": { input: "actions conditions dueOffsetDays event kind name scheduleCron", web: "lib/modules/kanban/automation-actions.ts:73 updateRuleAction" },
    "automation.rules.delete": { input: "reason", web: "lib/modules/kanban/automation-actions.ts:103 deleteRuleAction" },
    "automation.runs.list": { input: "cursor take", web: "app/app/sys/[id]/kanban/automation/page.tsx:34 canManageAutomation" },
    "boards.email.get": { input: "", web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.email.enable": { input: "", web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.email.rotate": { input: "reason", web: "lib/modules/kanban/actions.ts:2185 rotateEmailKeyAction" },
    "boards.export.csv": { input: "assignee column due label q status", web: "lib/modules/kanban/actions.ts:1419 exportBoardCsvAction" },
    "boards.saveAsTemplate": { input: "description name", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "boards.timeline": { input: "assignee column due from group label q status zoom", web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:178 listBoardTimeline" },
    "boards.watch": { input: "", web: "lib/modules/kanban/actions.ts:1568 watchAction" },
    "boards.unwatch": { input: "", web: "lib/modules/kanban/actions.ts:1586 unwatchAction" },
    "columns.watch": { input: "", web: "lib/modules/kanban/actions.ts:1568 watchAction" },
    "columns.unwatch": { input: "", web: "lib/modules/kanban/actions.ts:1586 unwatchAction" },
    "watching.list": { input: "", web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:26 myTasksOverview", pageCan: ["kanban.board.read"] },
    "calendar": { input: "board from month to", web: "app/app/sys/[id]/kanban/calendar/page.tsx:37 canReadKanban" },
    "overview": { input: "assignee board column due group label page pageSize q sort status", web: "app/app/sys/[id]/kanban/overview/page.tsx:49 canReadKanban" },
    "cards.bulk": { input: "addAssigneeUserIds addLabelIds cardIds dueAt removeAssigneeUserIds removeLabelIds skipProblems toColumnId", web: "lib/modules/kanban/actions.ts:1386 bulkUpdateAction" },
    "cards.bulkArchive": { input: "cardIds reason skipProblems", web: "lib/modules/kanban/actions.ts:1386 bulkUpdateAction" },
    "cards.createFromTemplate": { input: "assigneeUserIds columnId dueAt title", web: "lib/modules/kanban/actions.ts:1886 createCardFromTemplateAction" },
    "templates.cards.update": { input: "description name title", web: "lib/modules/kanban/actions.ts:1921 updateCardTemplateAction" },
    "templates.cards.delete": { input: "", web: "lib/modules/kanban/actions.ts:1947 deleteCardTemplateAction" },
    "templates.cards.reorder": { input: "templateIds", web: "lib/modules/kanban/actions.ts:1967 reorderCardTemplatesAction" },
    "fields.reorder": { input: "fieldIds", web: "lib/modules/kanban/actions.ts:1812 reorderFieldsAction" },
    "inbox.dismiss": { input: "", web: "lib/modules/kanban/actions.ts:2057 dismissInboxAction" },
    "reports.export.csv": { input: "boardId kind", web: "lib/modules/kanban/actions.ts:1444 exportReportCsvAction" },
    // ── K3b: op ใหม่ 8 ── ปุ่มเว็บที่ทำงานเดียวกัน (แผ่นคน/ป้ายส่งทั้งชุด · ย้ายออกจากคอลัมน์เสร็จ · ปัดรายการทิ้ง) — บทบาทบอร์ด/เจ้าของรายการตรวจใน op เอง
    "cards.assignees.change": { input: "add remove", web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction" },
    "cards.labels.change": { input: "add remove", web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"] },
    "cards.assignees.add": { input: "userId", web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction" },
    "cards.assignees.remove": { input: "", web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction" },
    "cards.labels.add": { input: "labelId", web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"] },
    "cards.labels.remove": { input: "", web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"] },
    "cards.reopen": { input: "", web: "lib/modules/kanban/actions.ts:443 moveCardAction" },
    "inbox.reopen": { input: "", web: "lib/modules/kanban/actions.ts:2057 dismissInboxAction" },
    // ── K3d ── เว็บไม่มีปุ่มย้ายข้ามบอร์ด (`moveCard` ปฏิเสธ) — เปิดเพราะแบบจอแอปที่อนุมัติแล้วมีแถวนี้ · สิทธิ์ = ปุ่มย้ายการ์ด (แถวนี้)
    //   + สิทธิ์เพิ่มการ์ด + เก็บการ์ด และผู้แก้ไขทั้งสองบอร์ด (ตรวจใน op เอง)
    "cards.moveToBoard": { input: "afterCardId beforeCardId boardId columnId", web: "lib/modules/kanban/actions.ts:443 moveCardAction" },
    "units.list": { input: "", web: "lib/modules/kanban/actions.ts:1184 createBoardFromTemplateAction" }, // ช่อง "สาขา" ของกล่องสร้างบอร์ด
    "undo": { input: "token", web: "lib/modules/kanban/actions.ts:1308 undoAction" },
    "views.update": { input: "config name", web: "lib/modules/kanban/actions.ts:1666 updateViewAction" },
    "views.reorder": { input: "viewIds", web: "lib/modules/kanban/actions.ts:1710 reorderViewsAction" },
    "views.system.list": { input: "", web: "app/app/sys/[id]/kanban/overview/page.tsx:73 listViews" },
    "views.system.create": { input: "config name scope", web: "lib/modules/kanban/actions.ts:1638 saveViewAction" },
    "settings.notify.get": { input: "", web: "app/app/sys/[id]/kanban/settings/page.tsx:42 getUserPreferences" },
    "settings.notify.set": { input: "digest emailMode", web: "app/app/sys/[id]/kanban/settings/page.tsx:73 NotifyPrefs" },
    "settings.integrations.get": { input: "", web: "app/app/sys/[id]/kanban/settings/page.tsx:46 getIntegrations" },
    "settings.integrations.set": { input: "cardFromApproval cardFromEmail cardFromForm cardOnLeave cardOnVoidedSale closeCardOnDocApproved openTaskFromChat", web: "lib/modules/kanban/actions.ts:2144 setIntegrationsAction" },
    "settings.apiKeys.list": { input: "", web: "app/app/sys/[id]/kanban/settings/page.tsx:81 ApiKeysPanel", can: ["kanban.board.read"], guard: keyManager() },
    "settings.apiKeys.create": { input: "bundle name ttlDays", web: "app/app/sys/[id]/kanban/settings/page.tsx:84 createKanbanApiKeyAction", can: ["kanban.board.read"], guard: keyManager("api.key.create") },
    "settings.apiKeys.revoke": { input: "reason", web: "app/app/sys/[id]/kanban/settings/page.tsx:85 revokeKanbanApiKeyAction", can: ["kanban.board.read"], guard: keyManager("api.key.revoke") },
  },
  closed: {},
  undecided: [],
};
