// app-access.ts — op ของระบบสมาชิกที่เรียกผ่านประตูแอป `/api/mobile/v1/member/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// 🔴 op ที่อ้างสมาชิกหนึ่งคน (`/members/{id}/…` หรือ `customerId` ใน body) ต้องผ่านการมองเห็นตัวเดียวกับ `members.get`
//    (สาขาหลัก หรือเคยใช้บริการที่สาขาตน) — บริการของแต้ม/ตรา/voucher/ระดับ/ความยินยอมไม่ตรวจให้ ⇒ เปิดเพิ่มต้องใส่ `guard: visibleMember`
// 🔴 `undecided` = ยังไม่มีใครเทียบกับปุ่มเว็บ (งานของ session สมาชิก) — ประตูตอบ 404

import type { AppAccessTable, AppGuard } from "@/lib/api/app-access";
import { loadVisibleMember } from "../profile";
import { memberActorOf, memberCtxOf } from "./actor";
import { filterableByCaller } from "./app-contact";
import { briefAsAllowed, createdAsAllowed, namesAsAllowed, profileAsOnWeb, vouchersAsOnWeb } from "./app-profile";

const COUPONS = "M3: op ใช้ member.promo.* แต่ปุ่มเว็บของคูปองใช้ coupon.coupon.* — แก้คีย์สิทธิ์ก่อนเปิด";
const CUSTOMER_LANE = "เลนของลูกค้า (/me/*) — ไม่ใช่ของพนักงาน";
const PUBLIC_LANE = "เลนสาธารณะ (/join/*) — ไม่ใช่ของพนักงาน";

/** มองไม่เห็นสมาชิกคนนี้ (คนละสาขา · คนละระบบ · ไม่มีจริง) = 404 เหมือนหน้าโปรไฟล์ */
const visibleMember: AppGuard = async ({ actor, params }) => {
  await loadVisibleMember(memberCtxOf(actor), memberActorOf(actor), params.id ?? "");
};

export const MEMBER_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/member/access.ts:107 canReadMember" },
    "members.list": { input: "f.* page q sort source status tag take tier unit viewId", web: "app/app/sys/[id]/member/members/page.tsx:81 listMembers", guard: filterableByCaller, filter: namesAsAllowed },
    "members.search": { input: "q take", web: "app/app/sys/[id]/member/members/page.tsx:81 listMembers", filter: namesAsAllowed },
    "members.brief": { input: "ids", web: "lib/modules/member/members-actions.ts:76 briefForAction", filter: namesAsAllowed },
    "members.get": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:50 getMember360", filter: profileAsOnWeb },
    "members.create": { input: "birthDate consents email fields firstName gender homeUnitId lastName name nickname phone referralCode source sourceChannel sourceDetail tags", web: "lib/modules/member/members-actions.ts:40 createMemberAction", filter: createdAsAllowed },
    "members.setTags": { input: "add remove", web: "lib/modules/member/members-list-actions.ts:37 bulkSetTagsAction", filter: briefAsAllowed },
    "fields.layout": { input: "audience includeArchived", web: "app/app/sys/[id]/member/members/new/page.tsx:30 listLayout", fields: { includeArchived: ["member.settings.manage"] } },
    "consents.get": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:50 getMember360", guard: visibleMember },
    "tiers.evaluate": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:50 getMember360", can: ["member.customer.read"], guard: visibleMember },
    "stamps.progress": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:63 getWallet", can: ["member.customer.read"], guard: visibleMember },
    // เข้มกว่าเว็บ: คงคีย์ `member.promo.read` ของ op (แท็บกระเป๋าสิทธิ์เปิดได้ด้วยสิทธิ์อ่านสมาชิก) · โค้ดปิดบังทุกบทบาท
    "vouchers.forMember": { input: "status", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:63 getWallet", guard: visibleMember, filter: vouchersAsOnWeb },
    "segments.delete": { input: "reason", web: "lib/modules/member/segments-actions.ts:99 deleteSegmentAction", can: ["member.customer.read"] },
  },
  closed: {
    "members.update": "เว็บไม่มีปุ่มนี้ (แก้ข้อมูลสมาชิกได้เฉพาะแท็กจากหน้ารายชื่อ และการนำเข้า) — ต้องออกแบบสิทธิ์รายช่องก่อน",
    "members.setStatus": "เว็บไม่มีปุ่มนี้",
    "members.setOwner": "เว็บไม่มีปุ่มนี้",
    "members.identities.link": "M1: ผูกบัญชีแชทของตัวเองกับสมาชิกคนอื่นได้ด้วยสิทธิ์แก้สมาชิก",
    "members.resolve": "M1: ผูกบัญชีแชทกับสมาชิกจากเบอร์/อีเมลที่รู้ได้ — ทางของระบบแชท ไม่ใช่ปุ่มของคน",
    "consents.set": "S3: ไม่ตรวจสาขา · เว็บไม่มีปุ่มนี้",
    "privacy.erase": "S1: op ตรวจ member.customer.delete แต่เว็บบังคับ member.privacy.manage (ผู้จัดการลบสมาชิกถาวรได้) · S3",
    "sources.touch": "S3: ไม่ตรวจสาขา · เว็บไม่มีปุ่มนี้",
    "points.balance": "S3: เว็บแสดงแค่ยอดรวมในกระเป๋าสิทธิ์ — op คืนล็อตแต้มทั้งหมด ต้องตกลงสิทธิ์ก่อน",
    "points.ledger": "S3: ไม่ตรวจสาขา · เว็บไม่มีจอรายการแต้มรายคน",
    "wallet.apply": "S2: ตัดแต้ม/voucher จริงด้วยเลขบิลที่ผู้เรียกส่งเอง ไม่ตรวจสาขา/สิทธิ์ขาย · เว็บไม่มีปุ่มนี้ · S3",
    "vouchers.redeem": "S3: ไม่ตรวจสาขา · เว็บไม่มีปุ่มนี้",
    "vouchers.release": "S3: ไม่ตรวจสาขา · เว็บไม่มีปุ่มนี้",
    "coupons.list": COUPONS,
    "coupons.create": COUPONS,
    "coupons.update": COUPONS,
    "coupons.toggle": COUPONS,
    "coupons.validate": COUPONS,
    "coupons.issuePerMember": COUPONS,
    "coupons.saveToWallet": COUPONS,
    "reviews.request": "S3: ไม่ตรวจสาขา · เว็บไม่มีปุ่มนี้",
    "join.form": PUBLIC_LANE,
    "join.start": PUBLIC_LANE,
    "join.verify": PUBLIC_LANE,
    "join.complete": PUBLIC_LANE,
    "me.get": CUSTOMER_LANE,
    "me.update": CUSTOMER_LANE,
    "me.card": CUSTOMER_LANE,
    "me.wallet": CUSTOMER_LANE,
    "me.vouchers": CUSTOMER_LANE,
    "me.stamps": CUSTOMER_LANE,
    "me.giftcards": CUSTOMER_LANE,
    "me.redeem": CUSTOMER_LANE,
    "me.transfer": CUSTOMER_LANE,
    "me.reviews.submit": CUSTOMER_LANE,
    "me.referral": CUSTOMER_LANE,
    "me.history": CUSTOMER_LANE,
    "me.pushDevices.register": CUSTOMER_LANE,
    "me.pushDevices.remove": CUSTOMER_LANE,
  },
  undecided: [
    "channels.list", "members.activity", "members.identities.list", "members.duplicates.list", "members.duplicates.compare", "members.duplicates.dismiss",
    "members.identities.unlink", "members.import.start", "members.import.status", "members.export", "members.merge", "fields.sections.create",
    "fields.sections.update", "fields.sections.reorder", "fields.sections.delete", "fields.create", "fields.update", "fields.reorder",
    "fields.archive", "fields.choices.replace", "fields.templates.apply", "privacy.policies.list", "privacy.policies.create", "privacy.policies.publish",
    "privacy.sensitive.list", "privacy.sensitive.set", "privacy.hrPositions", "privacy.accessLog", "privacy.requests.list", "privacy.export",
    "sources.links.list", "sources.links.create", "sources.links.update", "sources.links.toggle", "sources.report", "tiers.list", "tiers.create",
    "tiers.update", "tiers.reorder", "tiers.archive", "tiers.benefits.set", "tiers.rules.get", "tiers.rules.set", "tiers.rules.dryRun",
    "tiers.setManual", "tiers.history", "tiers.reviewNow", "points.quoteEarn", "points.quoteBurn", "points.credit", "points.adjust",
    "points.transfer", "points.reverse", "points.expiring", "points.rules.list", "points.rules.upsert", "points.rules.toggle", "points.settings.get",
    "points.settings.set", "stamps.cards.list", "stamps.cards.create", "stamps.cards.update", "stamps.cards.toggle", "stamps.add", "stamps.void",
    "stamps.stats", "rewards.list", "rewards.create", "rewards.update", "rewards.toggle", "rewards.redeem", "rewards.redemptions.list",
    "rewards.redemptions.lookup", "rewards.fulfil", "rewards.cancel", "wallet.get", "wallet.quote", "vouchers.templates.list", "vouchers.templates.create",
    "vouchers.templates.update", "vouchers.templates.toggle", "vouchers.list", "vouchers.issue", "vouchers.validate", "vouchers.cancel",
    "giftcards.list", "giftcards.sell", "giftcards.balance", "giftcards.use", "giftcards.reload", "giftcards.transfer", "giftcards.suspend",
    "giftcards.settings.get", "giftcards.settings.set", "giftcards.preRegVat", "members.summary", "members.recommendOffer", "members.history",
    "segments.fields", "segments.list", "segments.get", "segments.create", "segments.update", "segments.count", "segments.members",
    "campaigns.list", "campaigns.get", "campaigns.create", "campaigns.update", "campaigns.preview", "campaigns.testSend", "campaigns.send",
    "campaigns.cancel", "campaigns.stats", "journeys.list", "journeys.presets", "journeys.get", "journeys.create", "journeys.update",
    "journeys.toggle", "journeys.stats", "journeys.runs", "reviews.list", "reviews.summary", "reviews.stats", "reviews.settings.get",
    "reviews.settings.set", "reviews.get", "reviews.reply", "reviews.hide", "reviews.escalate", "referrals.program.get", "referrals.program.set",
    "referrals.list", "referrals.leaderboard", "referrals.stats", "referrals.reject", "notifications.templates.list", "notifications.templates.set",
    "notifications.settings.set", "notifications.stats", "notifications.testSend", "reports.overview", "reports.rfm", "reports.tiers",
    "reports.points", "reports.promotions", "reports.sources", "reports.cohort", "reports.export", "settings.get", "settings.set", "apikeys.list",
    "apikeys.create", "apikeys.revoke", "webhooks.list", "webhooks.create", "webhooks.update", "webhooks.delete", "webhooks.deliveries",
    "webhooks.test",
  ],
};
