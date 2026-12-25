// app-access.ts — op ของ CRM ที่เรียกผ่านประตูแอป `/api/mobile/v1/crm/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// ขอบเขตแถว (เจ้าของ/ทีม/สาขา) อยู่ในบริการของ CRM ทุกตัว (`visibility.ts` → contactWhere/dealWhere) — ปุ่มเว็บกับ op เรียกบริการเดียวกัน
// 🔴 `undecided` = ยังไม่มีใครเทียบกับปุ่มเว็บ (งานของ session CRM) — ประตูตอบ 404 · พอร์ทัลลูกค้าอยู่คนละทะเบียน (`PORTAL_OPS`) ไม่ผ่านประตูนี้

import type { AppAccessTable } from "@/lib/api/app-access";
import { asAllowed, contactsFound, dealAsOnWeb, ownerCanUseCrm } from "./app-view";

/** ฟอร์มเปิดดีลของเว็บไม่มีช่องพวกนี้ — ใส่ได้เมื่อมีคีย์ของปุ่มที่ใช้แก้ช่องนั้นทีหลัง · ผู้ร่วมดูแลไม่มีปุ่มบนเว็บ (ใส่แล้วคนนั้นเห็นดีล) = ไม่รับ */
const NEW_DEAL = {
  lines: ["crm.deal.lines"], discountBp: ["crm.deal.lines"], probabilityOverride: ["crm.deal.update"], tags: ["crm.deal.update"], fields: ["crm.deal.update"], collaboratorUserIds: [],
};

export const CRM_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/crm/access.ts:72 crmCan" },
    "contacts.list": { input: "companyId cursor includeArchived leadStatus owner q scoreBand sort source stage take team", web: "app/app/sys/[id]/crm/contacts/page.tsx:110 listContacts" },
    "contacts.get": { input: "", web: "app/app/sys/[id]/crm/contacts/[contactId]/page.tsx:76 getContact360" },
    "contacts.create": { input: "companyId department email fields firstName force jobTitle lastName lineUserId ownerUserId phone sourceChannel sourceDetail sourceKind tags titleTh", web: "lib/modules/crm/contacts-actions.ts:76 createContactAction" },
    "contacts.update": { input: "companyId department email fields firstName jobTitle lastName lineUserId moveOpenDeals phone titleTh", web: "lib/modules/crm/contacts-actions.ts:96 updateContactAction" },
    "contacts.setTags": { input: "add remove", web: "lib/modules/crm/contacts-actions.ts:119 setTagsAction" },
    "contacts.archive": { input: "reason", web: "lib/modules/crm/contacts-actions.ts:186 archiveContactAction" },
    // ── C2a ชุด 1: จอดีล + ดีลรายตัว (หลักฐานราย op: ledger/native-plan/crm/briefs/C2a-notes.md) ──
    "deals.list": { input: "closeFrom closeTo companyId contactId cursor kind owner pipelineId q sort stage stale tag take team", web: "app/app/sys/[id]/crm/deals/page.tsx:178 listDeals", filter: asAllowed },
    "deals.board": { input: "owner pipelineId q team", web: "app/app/sys/[id]/crm/deals/page.tsx:177 getBoard", filter: asAllowed },
    "deals.get": { input: "", web: "app/app/sys/[id]/crm/deals/[dealId]/page.tsx:70 getDeal360", filter: dealAsOnWeb },
    "deals.create": { input: "collaboratorUserIds companyId contactId discountBp expectedCloseAt fields forecastCategory lines nextStep ownerUserId pipelineId probabilityOverride stageId tags title valueSatang", web: "lib/modules/crm/deals-actions.ts:75 createDealAction", fields: NEW_DEAL, precondition: ownerCanUseCrm, filter: asAllowed },
    "deals.update": { input: "expectedCloseAt fields forecastCategory nextStep probabilityOverride tags title valueSatang", web: "lib/modules/crm/deals-actions.ts:125 updateDealAction", fields: { forecastCategory: ["crm.deal.forecast"] }, filter: asAllowed },
    "deals.move": { input: "lostNote lostReasonId note requireFieldsValues stageId", web: "lib/modules/crm/deals-actions.ts:92 moveDealAction", filter: asAllowed },
    "deals.reopen": { input: "reason stageId", web: "lib/modules/crm/deals-actions.ts:103 reopenDealAction", can: ["crm.deal.move"], filter: asAllowed },
    "deals.reassign": { input: "ownerUserId teamId", web: "lib/modules/crm/deals-actions.ts:169 reassignDealAction", fields: { teamId: [] }, precondition: ownerCanUseCrm, filter: asAllowed },
    "deals.nextStep.set": { input: "nextStep", web: "lib/modules/crm/deals-actions.ts:191 setNextStepAction", filter: asAllowed },
    "deals.lostReasons.list": { input: "", web: "app/app/sys/[id]/crm/deals/page.tsx:93 lostReasonOptions" },
    "deals.stageFields.list": { input: "", web: "app/app/sys/[id]/crm/deals/page.tsx:94 dealFieldLayout" },
    "deals.owners.list": { input: "", web: "app/app/sys/[id]/crm/deals/page.tsx:91 ownerOptions" },
    "pipelines.list": { input: "includeArchived", web: "app/app/sys/[id]/crm/pipelines/page.tsx:30 listPipelines", fields: { includeArchived: ["crm.settings.manage"] } },
    "activities.list": { input: "companyId contactId cursor customRecordId dealId from scope status take to type", web: "app/app/sys/[id]/crm/activities/page.tsx:58 listActivities", filter: asAllowed },
    "activities.due.list": { input: "contactId cursor dealId scope status take type", web: "app/app/sys/[id]/crm/activities/page.tsx:58 listActivities", filter: asAllowed },
    "activities.log": { input: "attendees body channel companyId contactId customRecordId dealId direction done dueAt durationSec endAt location mentions nextTask outcome pinned priority remindAt startAt title type", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:64 logActivityAction", filter: asAllowed },
    "activities.complete": { input: "outcome", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:84 completeActivityAction", filter: asAllowed },
    "activities.reschedule": { input: "dueAt endAt startAt", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:95 rescheduleActivityAction", filter: asAllowed },
    "contacts.search": { input: "q take", web: "app/app/sys/[id]/crm/contacts/page.tsx:110 listContacts", filter: contactsFound },
  },
  closed: {
    "records.export": "เว็บไม่มีปุ่มนี้ · op ตรวจแค่ crm.record.read (REST กันด้วยคีย์ผู้ดูแล)",
  },
  undecided: [
    "search", "contacts.brief", "contacts.duplicates.list", "contacts.import.start", "contacts.export", "contacts.byParty",
    "contacts.setLeadStatus", "contacts.assign", "contacts.setOptOut", "contacts.setTrackingOptOut", "contacts.convert", "contacts.merge",
    "companies.list", "companies.duplicates.list", "companies.get", "companies.create", "companies.update", "companies.setOwner", "companies.contacts.add",
    "companies.contacts.remove", "companies.archive", "companies.merge", "deals.forecast",
    "deals.lines.set", "deals.quote", "deals.delete", "calendar.list", "activities.get", "activities.delete", "objects.list",
    "records.list", "records.get", "records.create", "records.update", "records.archive", "teams.list", "teams.create", "teams.get",
    "teams.update", "teams.members.set", "teams.archive", "settings.get", "settings.set", "emails.threads.list", "emails.thread.get",
    "emails.send", "emails.sendBulk", "emails.schedule", "emails.draft", "emails.userSettings.get", "emails.userSettings.set", "emails.routing.get",
    "emails.routing.set", "emails.inbound.rotate", "emails.templates.list", "emails.templates.upsert", "emails.templates.delete", "sequences.list",
    "sequences.get", "sequences.create", "sequences.enroll", "sequences.bulkEnroll", "sequences.stop", "sequences.stats", "assignment.rules.list",
    "assignment.rules.create", "assignment.simulate", "scoring.rules.list", "scoring.rules.create", "scoring.explain", "scoring.recompute",
    "tracking.links.list", "tracking.links.create", "tracking.links.stats", "notifications.prefs.get", "notifications.prefs.set", "automation.rules.list",
    "automation.dryRun", "deals.stale.list", "deals.atRisk.list", "activities.taskCard.open",
    "reports.get", "quotas.progress", "commissions.mine", "reports.export.start", "reports.export.get", "quotas.list", "quotas.set",
    "quotas.board", "commissions.list", "commissions.pending", "commissions.approve", "commissions.reject", "portal.access.list", "portal.invite",
    "portal.revoke", "objects.schema.get", "integrations.status", "integrations.targets.get", "integrations.targets.set", "deals.invoice",
    "pipelines.create", "pipelines.update", "stages.add", "stages.update", "stages.reorder", "activities.update",
  ],
};
