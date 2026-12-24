// app-access.ts — op ของ CRM ที่เรียกผ่านประตูแอป `/api/mobile/v1/crm/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// ขอบเขตแถว (เจ้าของ/ทีม/สาขา) อยู่ในบริการของ CRM ทุกตัว (`visibility.ts` → contactWhere/dealWhere) — ปุ่มเว็บกับ op เรียกบริการเดียวกัน
// 🔴 `undecided` = ยังไม่มีใครเทียบกับปุ่มเว็บ (งานของ session CRM) — ประตูตอบ 404 · พอร์ทัลลูกค้าอยู่คนละทะเบียน (`PORTAL_OPS`) ไม่ผ่านประตูนี้

import type { AppAccessTable } from "@/lib/api/app-access";

export const CRM_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/crm/access.ts:72 crmCan" },
    "contacts.list": { input: "companyId cursor includeArchived leadStatus owner q scoreBand sort source stage take team", web: "app/app/sys/[id]/crm/contacts/page.tsx:110 listContacts" },
    "contacts.get": { input: "", web: "app/app/sys/[id]/crm/contacts/[contactId]/page.tsx:76 getContact360" },
    "contacts.create": { input: "companyId department email fields firstName force jobTitle lastName lineUserId ownerUserId phone sourceChannel sourceDetail sourceKind tags titleTh", web: "lib/modules/crm/contacts-actions.ts:76 createContactAction" },
    "contacts.update": { input: "companyId department email fields firstName jobTitle lastName lineUserId moveOpenDeals phone titleTh", web: "lib/modules/crm/contacts-actions.ts:96 updateContactAction" },
    "contacts.setTags": { input: "add remove", web: "lib/modules/crm/contacts-actions.ts:119 setTagsAction" },
    "contacts.archive": { input: "reason", web: "lib/modules/crm/contacts-actions.ts:186 archiveContactAction" },
  },
  closed: {
    "records.export": "เว็บไม่มีปุ่มนี้ · op ตรวจแค่ crm.record.read (REST กันด้วยคีย์ผู้ดูแล)",
  },
  undecided: [
    "search", "contacts.search", "contacts.brief", "contacts.duplicates.list", "contacts.import.start", "contacts.export", "contacts.byParty",
    "contacts.setLeadStatus", "contacts.assign", "contacts.setOptOut", "contacts.setTrackingOptOut", "contacts.convert", "contacts.merge",
    "companies.list", "companies.duplicates.list", "companies.get", "companies.create", "companies.update", "companies.setOwner", "companies.contacts.add",
    "companies.contacts.remove", "companies.archive", "companies.merge", "deals.list", "deals.board", "deals.forecast", "pipelines.list",
    "deals.get", "deals.create", "deals.update", "deals.move", "deals.reassign", "deals.lines.set", "deals.quote", "deals.delete", "activities.list",
    "calendar.list", "activities.get", "activities.log", "activities.complete", "activities.reschedule", "activities.delete", "objects.list",
    "records.list", "records.get", "records.create", "records.update", "records.archive", "teams.list", "teams.create", "teams.get",
    "teams.update", "teams.members.set", "teams.archive", "settings.get", "settings.set", "emails.threads.list", "emails.thread.get",
    "emails.send", "emails.sendBulk", "emails.schedule", "emails.draft", "emails.userSettings.get", "emails.userSettings.set", "emails.routing.get",
    "emails.routing.set", "emails.inbound.rotate", "emails.templates.list", "emails.templates.upsert", "emails.templates.delete", "sequences.list",
    "sequences.get", "sequences.create", "sequences.enroll", "sequences.bulkEnroll", "sequences.stop", "sequences.stats", "assignment.rules.list",
    "assignment.rules.create", "assignment.simulate", "scoring.rules.list", "scoring.rules.create", "scoring.explain", "scoring.recompute",
    "tracking.links.list", "tracking.links.create", "tracking.links.stats", "notifications.prefs.get", "notifications.prefs.set", "automation.rules.list",
    "automation.dryRun", "deals.stale.list", "activities.due.list", "deals.nextStep.set", "deals.atRisk.list", "activities.taskCard.open",
    "reports.get", "quotas.progress", "commissions.mine", "reports.export.start", "reports.export.get", "quotas.list", "quotas.set",
    "quotas.board", "commissions.list", "commissions.pending", "commissions.approve", "commissions.reject", "portal.access.list", "portal.invite",
    "portal.revoke", "objects.schema.get", "integrations.status", "integrations.targets.get", "integrations.targets.set", "deals.invoice",
    "pipelines.create", "pipelines.update", "stages.add", "stages.update", "stages.reorder", "activities.update",
  ],
};
