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

const NO_WEB_BUTTON = "เว็บไม่มีปุ่มนี้ — ไม่มีสิทธิ์ของปุ่มให้เทียบ";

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
    "ping": { web: "lib/modules/kanban/access.ts:59 canReadKanban" },
    "boards.list": { web: "app/app/sys/[id]/kanban/boards/page.tsx:19 canReadKanban", fields: { includeArchived: [] } },
    "boards.get": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "boards.summary": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:158 boardSummary" },
    "boards.create": { web: "lib/modules/kanban/actions.ts:1184 createBoardFromTemplateAction", fields: { description: [], color: [] } },
    "boards.update": { web: "lib/modules/kanban/actions.ts:226 renameBoardAction", fields: { description: [], color: [], unitId: [ACCESS], visibility: [ACCESS] } },
    "boards.archive": { web: "lib/modules/kanban/actions.ts:250 archiveBoardAction" },
    "boards.star": { web: "lib/modules/kanban/actions.ts:239 starBoardAction" },
    "boards.members.list": { web: "app/app/sys/[id]/kanban/b/[boardId]/settings/[tab]/page.tsx:129 listMembers", guard: boardAdmin },
    // K3i: เว็บยังไม่มีปุ่มจัดการสมาชิก ("เร็ว ๆ นี้") — เทียบกับปุ่มของผู้ดูแลบอร์ดที่ใช้คีย์สิทธิ์เดียวกัน · บทบาทผู้ดูแลตรวจใน service หลังล็อก
    "boards.members.add": { web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.members.update": { web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.members.remove": { web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.access.preview": { web: "app/app/sys/[id]/kanban/b/[boardId]/settings/[tab]/page.tsx:129 listMembers", guard: boardAdmin },
    "boards.assignees.list": { web: "lib/modules/kanban/actions.ts:976 listMentionTargetsAction" },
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
    "labels.update": { web: "lib/modules/kanban/actions.ts:716 createLabelAction" },
    // มติผู้คุม (K3i): ทางแอปลบได้เฉพาะผู้ดูแลบอร์ด · ด่านของ op (ผู้แก้ไข) สำหรับคีย์ API คงเดิม รอเจ้าของตัดสิน
    "labels.delete": { web: "lib/modules/kanban/actions.ts:716 createLabelAction", guard: labelBoardAdmin },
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
    "my-tasks": { web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:26 myTasksOverview" }, // งานของคนอื่น = 403 ในตัว op (K3c)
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
    // ── K2c: op ใหม่ของ K2 (38) ──
    //   `boards.saveAsTemplate` (`saveBoardAsTemplateAction`) · `settings.notify.set` (`setKanbanNotifyPrefsAction`): server action ของปุ่มไม่ตรวจคีย์ชั้น 1 เลย ⇒ อ้างหน้าที่ปุ่มอยู่ (ต้องเปิดหน้าได้ก่อน) · ด่านจริงอยู่ใน service (ผู้ดูแลบอร์ด / ของตัวเอง)
    //   `boards.email.get`: หน้าตั้งค่าบอร์ดแสดงให้ผู้ดูแลบอร์ดทุกคน แต่ op ขอสิทธิ์จัดการสมาชิกด้วยเท่าปุ่มเปิดที่อยู่ (ซึ่งคืนที่อยู่เดียวกัน)
    "automation.buttons.run": { web: "lib/modules/kanban/automation-actions.ts:128 runButtonAction" },
    "automation.rules.update": { web: "lib/modules/kanban/automation-actions.ts:72 updateRuleAction" },
    "automation.rules.delete": { web: "lib/modules/kanban/automation-actions.ts:102 deleteRuleAction" },
    "automation.runs.list": { web: "app/app/sys/[id]/kanban/automation/page.tsx:34 canManageAutomation" },
    "boards.email.get": { web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.email.enable": { web: "lib/modules/kanban/actions.ts:2168 ensureEmailKeyAction" },
    "boards.email.rotate": { web: "lib/modules/kanban/actions.ts:2185 rotateEmailKeyAction" },
    "boards.export.csv": { web: "lib/modules/kanban/actions.ts:1419 exportBoardCsvAction" },
    "boards.saveAsTemplate": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:97 getBoardView" },
    "boards.timeline": { web: "app/app/sys/[id]/kanban/b/[boardId]/page.tsx:178 listBoardTimeline" },
    "boards.watch": { web: "lib/modules/kanban/actions.ts:1568 watchAction" },
    "boards.unwatch": { web: "lib/modules/kanban/actions.ts:1586 unwatchAction" },
    "columns.watch": { web: "lib/modules/kanban/actions.ts:1568 watchAction" },
    "columns.unwatch": { web: "lib/modules/kanban/actions.ts:1586 unwatchAction" },
    "watching.list": { web: "app/app/sys/[id]/kanban/my-tasks/page.tsx:26 myTasksOverview" },
    "calendar": { web: "app/app/sys/[id]/kanban/calendar/page.tsx:37 canReadKanban" },
    "overview": { web: "app/app/sys/[id]/kanban/overview/page.tsx:49 canReadKanban" },
    "cards.bulk": { web: "lib/modules/kanban/actions.ts:1386 bulkUpdateAction" },
    "cards.bulkArchive": { web: "lib/modules/kanban/actions.ts:1386 bulkUpdateAction" },
    "cards.createFromTemplate": { web: "lib/modules/kanban/actions.ts:1886 createCardFromTemplateAction" },
    "templates.cards.update": { web: "lib/modules/kanban/actions.ts:1921 updateCardTemplateAction" },
    "templates.cards.delete": { web: "lib/modules/kanban/actions.ts:1947 deleteCardTemplateAction" },
    "templates.cards.reorder": { web: "lib/modules/kanban/actions.ts:1967 reorderCardTemplatesAction" },
    "fields.reorder": { web: "lib/modules/kanban/actions.ts:1812 reorderFieldsAction" },
    "inbox.dismiss": { web: "lib/modules/kanban/actions.ts:2057 dismissInboxAction" },
    "reports.export.csv": { web: "lib/modules/kanban/actions.ts:1444 exportReportCsvAction" },
    // ── K3b: op ใหม่ 8 ── ปุ่มเว็บที่ทำงานเดียวกัน (แผ่นคน/ป้ายส่งทั้งชุด · ย้ายออกจากคอลัมน์เสร็จ · ปัดรายการทิ้ง) — บทบาทบอร์ด/เจ้าของรายการตรวจใน op เอง
    "cards.assignees.change": { web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction" },
    "cards.labels.change": { web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"] },
    "cards.assignees.add": { web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction" },
    "cards.assignees.remove": { web: "lib/modules/kanban/actions.ts:643 setCardAssigneesAction" },
    "cards.labels.add": { web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"] },
    "cards.labels.remove": { web: "lib/modules/kanban/actions.ts:623 setCardLabelsAction", can: ["kanban.label.manage"] },
    "cards.reopen": { web: "lib/modules/kanban/actions.ts:443 moveCardAction" },
    "inbox.reopen": { web: "lib/modules/kanban/actions.ts:2057 dismissInboxAction" },
    // ── K3d ── เว็บไม่มีปุ่มย้ายข้ามบอร์ด (`moveCard` ปฏิเสธ) — เปิดเพราะแบบจอแอปที่อนุมัติแล้วมีแถวนี้ · สิทธิ์ = ปุ่มย้ายการ์ด (แถวนี้)
    //   + สิทธิ์เพิ่มการ์ด + เก็บการ์ด และผู้แก้ไขทั้งสองบอร์ด (ตรวจใน op เอง)
    "cards.moveToBoard": { web: "lib/modules/kanban/actions.ts:443 moveCardAction" },
    "units.list": { web: "lib/modules/kanban/actions.ts:1184 createBoardFromTemplateAction" }, // ช่อง "สาขา" ของกล่องสร้างบอร์ด
    "undo": { web: "lib/modules/kanban/actions.ts:1308 undoAction" },
    "views.update": { web: "lib/modules/kanban/actions.ts:1666 updateViewAction" },
    "views.reorder": { web: "lib/modules/kanban/actions.ts:1710 reorderViewsAction" },
    "views.system.list": { web: "app/app/sys/[id]/kanban/overview/page.tsx:73 listViews" },
    "views.system.create": { web: "lib/modules/kanban/actions.ts:1638 saveViewAction" },
    "settings.notify.get": { web: "app/app/sys/[id]/kanban/settings/page.tsx:42 getUserPreferences" },
    "settings.notify.set": { web: "app/app/sys/[id]/kanban/settings/page.tsx:73 NotifyPrefs" },
    "settings.integrations.get": { web: "app/app/sys/[id]/kanban/settings/page.tsx:46 getIntegrations" },
    "settings.integrations.set": { web: "lib/modules/kanban/actions.ts:2144 setIntegrationsAction" },
    "settings.apiKeys.list": { web: "app/app/sys/[id]/kanban/settings/page.tsx:81 ApiKeysPanel", can: ["kanban.board.read"], guard: keyManager() },
    "settings.apiKeys.create": { web: "app/app/sys/[id]/kanban/settings/page.tsx:84 createKanbanApiKeyAction", can: ["kanban.board.read"], guard: keyManager("api.key.create") },
    "settings.apiKeys.revoke": { web: "app/app/sys/[id]/kanban/settings/page.tsx:85 revokeKanbanApiKeyAction", can: ["kanban.board.read"], guard: keyManager("api.key.revoke") },
  },
  closed: {
    "boards.restore": NO_WEB_BUTTON,
  },
  undecided: [],
};
