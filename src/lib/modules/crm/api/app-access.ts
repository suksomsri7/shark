// app-access.ts — op ของ CRM ที่เรียกผ่านประตูแอป `/api/mobile/v1/crm/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// ขอบเขตแถว (เจ้าของ/ทีม/สาขา) อยู่ในบริการของ CRM ทุกตัว (`visibility.ts` → contactWhere/dealWhere) — ปุ่มเว็บกับ op เรียกบริการเดียวกัน
// 🔴 `undecided` = ยังไม่มีใครเทียบกับปุ่มเว็บ (งานของ session CRM) — ประตูตอบ 404 · พอร์ทัลลูกค้าอยู่คนละทะเบียน (`PORTAL_OPS`) ไม่ผ่านประตูนี้

import type { AppAccessTable } from "@/lib/api/app-access";
import { aboutSomethingSeen, asAllowed, companyAsOnWeb, contactAsOnWeb, contactsFound, dealAsOnWeb, newContactOwnerCanUseCrm, ownerCanUseCrm, quoteBeforeInvoice, recordedByStaff, searchWhatIsShown, userCanUseCrm } from "./app-view";

/** ฟอร์มเปิดดีลของเว็บไม่มีช่องพวกนี้ — ใส่ได้เมื่อมีคีย์ของปุ่มที่ใช้แก้ช่องนั้นทีหลัง · ผู้ร่วมดูแลไม่มีปุ่มบนเว็บ (ใส่แล้วคนนั้นเห็นดีล) = ไม่รับ */
const NEW_DEAL = {
  lines: ["crm.deal.lines"], discountBp: ["crm.deal.lines"], probabilityOverride: ["crm.deal.update"], tags: ["crm.deal.update"], fields: ["crm.deal.update"], collaboratorUserIds: [],
};

export const CRM_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/crm/access.ts:72 crmCan" },
    "contacts.list": { input: "archivedOnly companyId cursor includeArchived leadStatus owner q scoreBand sort source stage take team", web: "app/app/sys/[id]/crm/contacts/page.tsx:110 listContacts", precondition: searchWhatIsShown, filter: contactAsOnWeb },
    "contacts.get": { input: "", web: "app/app/sys/[id]/crm/contacts/[contactId]/page.tsx:76 getContact360", filter: contactAsOnWeb },
    "contacts.create": { input: "companyId department email fields firstName force jobTitle lastName lineUserId ownerUserId phone sourceChannel sourceDetail sourceKind tags titleTh", web: "lib/modules/crm/contacts-actions.ts:76 createContactAction", precondition: newContactOwnerCanUseCrm, filter: contactAsOnWeb },
    "contacts.update": { input: "companyId department email fields firstName jobTitle lastName lineUserId moveOpenDeals phone titleTh", web: "lib/modules/crm/contacts-actions.ts:96 updateContactAction", filter: contactAsOnWeb },
    "contacts.setTags": { input: "add remove", web: "lib/modules/crm/contacts-actions.ts:119 setTagsAction", filter: contactAsOnWeb },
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
    "activities.list": { input: "companyId contactId cursor customRecordId dealId from scope status take to type", web: "app/app/sys/[id]/crm/activities/page.tsx:58 listActivities", precondition: aboutSomethingSeen, filter: asAllowed },
    "activities.due.list": { input: "contactId cursor dealId scope status take type", web: "app/app/sys/[id]/crm/activities/page.tsx:58 listActivities", precondition: aboutSomethingSeen, filter: asAllowed },
    "activities.log": { input: "attendees body channel companyId contactId customRecordId dealId direction done dueAt durationSec endAt location mentions nextTask outcome pinned priority remindAt startAt title type", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:64 logActivityAction", filter: asAllowed },
    "activities.complete": { input: "outcome", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:84 completeActivityAction", filter: asAllowed },
    "activities.reschedule": { input: "dueAt endAt startAt", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:95 rescheduleActivityAction", filter: asAllowed },
    "contacts.search": { input: "q take", web: "app/app/sys/[id]/crm/contacts/page.tsx:110 listContacts", precondition: searchWhatIsShown, filter: contactsFound },
    // ── C2a ชุด 2: เงินของดีล · งาน · บันทึกสาย · ลูกค้า · บริษัท ──
    "deals.lines.set": { input: "discountBp expected lines", web: "lib/modules/crm/deals-actions.ts:136 setLinesAction", filter: asAllowed },
    "deals.quote": { input: "note validDays", web: "lib/modules/crm/deals-actions.ts:147 issueQuotationAction", precondition: quoteBeforeInvoice },
    "deals.invoice": { input: "", web: "lib/modules/crm/deals-actions.ts:158 issueInvoiceAction" },
    "deals.delete": { input: "reason", web: "lib/modules/crm/deals-actions.ts:213 deleteDealAction" },
    "deals.pipeline.set": { input: "pipelineId", web: "lib/modules/crm/deals-actions.ts:114 changePipelineAction", can: ["crm.deal.move"], filter: asAllowed },
    "deals.stale.list": { input: "cursor owner pipelineId take team", web: "app/app/sys/[id]/crm/deals/page.tsx:178 listDeals", filter: asAllowed },
    "activities.get": { input: "", web: "app/app/sys/[id]/crm/activities/page.tsx:58 listActivities", filter: asAllowed },
    "activities.update": { input: "body mentions outcome pinned title", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:106 updateActivityAction", filter: asAllowed },
    "activities.delete": { input: "reason", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:128 deleteActivityAction" },
    "activities.taskCard.open": { input: "boardId columnId", web: "app/app/sys/[id]/crm/activities/_components/actions.ts:140 openTaskCardAction", fields: { columnId: [] } },
    "activities.calls.prompt": { input: "contactId dealId", web: "lib/modules/crm/calls-actions.ts:92 logCallAction", filter: asAllowed },
    "activities.calls.log": { input: "body companyId contactId dealId direction durationSec nextTask outcome remindAt startAt", web: "lib/modules/crm/calls-actions.ts:92 logCallAction", filter: asAllowed },
    "search": { input: "q take", web: "app/app/sys/[id]/crm/contacts/page.tsx:110 listContacts", precondition: searchWhatIsShown, filter: asAllowed },
    "contacts.brief": { input: "ids", web: "app/app/sys/[id]/crm/deals/new/page.tsx:47 contactBrief", filter: asAllowed },
    "contacts.setLeadStatus": { input: "expected leadStatus", web: "lib/modules/crm/contacts-actions.ts:107 setStatusAction", filter: contactAsOnWeb },
    "contacts.assign": { input: "userId", web: "lib/modules/crm/contacts-actions.ts:164 assignContactAction", precondition: userCanUseCrm, filter: contactAsOnWeb },
    "contacts.setOptOut": { input: "optOut source", web: "lib/modules/crm/contacts-actions.ts:130 setOptOutAction", guard: recordedByStaff },
    "contacts.setTrackingOptOut": { input: "optOut source", web: "lib/modules/crm/contacts-actions.ts:142 setTrackingOptOutAction", guard: recordedByStaff },
    "contacts.consents.set": { input: "channel expected granted", web: "lib/modules/crm/contacts-actions.ts:153 setConsentAction" },
    "contacts.convert": { input: "company deal member", web: "lib/modules/crm/contacts-actions.ts:199 convertContactAction", filter: asAllowed },
    "contacts.restore": { input: "reason", web: "lib/modules/crm/contacts-actions.ts:186 archiveContactAction" },
    "companies.list": { input: "archivedOnly cursor hasOpenDeals includeArchived industry owner q size sort take team", web: "app/app/sys/[id]/crm/companies/page.tsx:77 listCompanies", filter: companyAsOnWeb },
    "companies.get": { input: "", web: "app/app/sys/[id]/crm/companies/[companyId]/page.tsx:68 getCompany360", filter: companyAsOnWeb },
    "companies.create": { input: "branchCode email emailDomain fields force industry legalName name note ownerUserId parentCompanyId phone size taxId teamId website", web: "lib/modules/crm/companies-actions.ts:88 createCompanyAction", fields: { teamId: [] }, precondition: ownerCanUseCrm, filter: companyAsOnWeb },
    "companies.update": { input: "branchCode email emailDomain fields industry legalName name note phone size taxId website", web: "lib/modules/crm/companies-actions.ts:111 updateCompanyAction", filter: companyAsOnWeb },
    "companies.setOwner": { input: "userId", web: "lib/modules/crm/companies-actions.ts:146 setOwnerAction", precondition: userCanUseCrm },
    "companies.setParent": { input: "parentCompanyId", web: "lib/modules/crm/companies-actions.ts:157 setParentAction" },
    "companies.contacts.add": { input: "contactId isPrimary jobTitle role", web: "lib/modules/crm/companies-actions.ts:169 addContactAction" },
    "companies.contacts.remove": { input: "", web: "lib/modules/crm/companies-actions.ts:184 removeContactAction" },
    "companies.archive": { input: "reason", web: "lib/modules/crm/companies-actions.ts:122 archiveCompanyAction" },
    "companies.restore": { input: "reason", web: "lib/modules/crm/companies-actions.ts:239 restoreCompanyAction" },
    // ── ใบ ง-E3: เว็บมีแต่ปุ่มขอลบ (ใบ ง-E4) — ยกเลิก/รายการใช้คีย์เดียวกัน (มติเจ้าของ 1 ม.ค.: ยกเลิกได้จากแอป) ──
    "contacts.privacy.eraseRequest": { input: "reason", web: "lib/modules/crm/privacy-actions.ts:47 eraseContactAction" },
    "contacts.privacy.eraseCancel": { input: "reason", web: "lib/modules/crm/privacy-actions.ts:47 eraseContactAction" },
    "contacts.privacy.eraseList": { input: "contactId cursor take", web: "lib/modules/crm/privacy-actions.ts:47 eraseContactAction", filter: asAllowed },
  },
  closed: {
    "records.export": "เว็บไม่มีปุ่มนี้ · op ตรวจแค่ crm.record.read (REST กันด้วยคีย์ผู้ดูแล)",
  },
  undecided: [
    "contacts.duplicates.list", "contacts.import.start", "contacts.export", "contacts.byParty", "contacts.merge", "companies.duplicates.list",
    "companies.merge", "deals.forecast", "calendar.list", "objects.list", "records.list", "records.get", "records.create", "records.update",
    "records.archive", "teams.list", "teams.create", "teams.get", "teams.update", "teams.members.set", "teams.archive", "settings.get",
    "settings.set", "emails.threads.list", "emails.thread.get", "emails.send", "emails.sendBulk", "emails.schedule", "emails.draft",
    "emails.userSettings.get", "emails.userSettings.set", "emails.routing.get", "emails.routing.set", "emails.inbound.rotate",
    "emails.templates.list", "emails.templates.upsert", "emails.templates.delete", "sequences.list", "sequences.get", "sequences.create",
    "sequences.enroll", "sequences.bulkEnroll", "sequences.stop", "sequences.stats", "assignment.rules.list", "assignment.rules.create",
    "assignment.simulate", "scoring.rules.list", "scoring.rules.create", "scoring.explain", "scoring.recompute", "tracking.links.list",
    "tracking.links.create", "tracking.links.stats", "notifications.prefs.get", "notifications.prefs.set", "automation.rules.list",
    "automation.dryRun", "deals.atRisk.list", "reports.get", "quotas.progress", "commissions.mine", "reports.export.start", "reports.export.get",
    "quotas.list", "quotas.set", "quotas.board", "commissions.list", "commissions.pending", "commissions.approve", "commissions.reject",
    "portal.access.list", "portal.invite", "portal.revoke", "objects.schema.get", "integrations.status", "integrations.targets.get",
    "integrations.targets.set", "pipelines.create", "pipelines.update", "stages.add", "stages.update", "stages.reorder",
  ],
};
