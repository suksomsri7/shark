// app-access.ts — op ของระบบสมาชิกที่เรียกผ่านประตูแอป `/api/mobile/v1/member/*` ได้ (native B1-R1 · ความหมายของช่อง: `lib/api/app-access.ts`)
//
// 🔴 op ที่อ้างสมาชิกหนึ่งคน (`/members/{id}/…` หรือ `customerId` ใน body) ต้องผ่านการมองเห็นตัวเดียวกับ `members.get`
//    (สาขาหลัก หรือเคยใช้บริการที่สาขาตน) — บริการของแต้ม/ตรา/voucher/ระดับ/ความยินยอมไม่ตรวจให้ ⇒ เปิดเพิ่มต้องใส่ `guard: visibleMember`
// 🔴 `undecided` = ยังไม่มีใครเทียบกับปุ่มเว็บ (งานของ session สมาชิก) — ประตูตอบ 404

import type { AppAccessTable } from "@/lib/api/app-access";
import { cancelGuard, createGuard, earnPurchaseGuard, fulfilGuard, giftBalanceGuard, giftPinGuard, giftReloadGuard, giftSellGuard, giftSettingsForApp, lookupForApp, quoteEarnGuard, redeemGuard, redemptionsForApp, rewardsForApp, stampAddGuard, stampPin, stampVoidGuard, visibleMember, walletForApp } from "./app-loyalty";
import { filterableByCaller } from "./app-contact";
import { briefAsAllowed, createdAsAllowed, namesAsAllowed, profileAsOnWeb, vouchersAsOnWeb } from "./app-profile";

const COUPONS = "M3: op ใช้ member.promo.* แต่ปุ่มเว็บของคูปองใช้ coupon.coupon.* — แก้คีย์สิทธิ์ก่อนเปิด";
const CUSTOMER_LANE = "เลนของลูกค้า (/me/*) — ไม่ใช่ของพนักงาน";
const PUBLIC_LANE = "เลนสาธารณะ (/join/*) — ไม่ใช่ของพนักงาน";

export const MEMBER_APP_ACCESS: AppAccessTable = {
  open: {
    "ping": { input: "", web: "lib/modules/member/access.ts:107 canReadMember" }, // ชั้น 1
    "members.list": { input: "f.* page q sort source status tag take tier unit viewId", web: "app/app/sys/[id]/member/members/page.tsx:81 listMembers", guard: filterableByCaller, filter: namesAsAllowed }, // ชั้น 1
    "members.search": { input: "q take", web: "app/app/sys/[id]/member/members/page.tsx:81 listMembers", filter: namesAsAllowed }, // ชั้น 1
    "members.brief": { input: "ids", web: "lib/modules/member/members-actions.ts:76 briefForAction", filter: namesAsAllowed }, // ชั้น 1
    "members.get": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:50 getMember360", filter: profileAsOnWeb }, // ชั้น 1
    "members.create": { input: "birthDate consents email fields firstName gender homeUnitId lastName marketingConsent name nickname phone referralCode source sourceChannel sourceDetail tags", web: "lib/modules/member/members-actions.ts:40 createMemberAction", guard: createGuard, filter: createdAsAllowed }, // ชั้น 3
    "members.setTags": { input: "add remove", web: "lib/modules/member/members-list-actions.ts:37 bulkSetTagsAction", filter: briefAsAllowed },
    "fields.layout": { input: "audience includeArchived", web: "app/app/sys/[id]/member/members/new/page.tsx:30 listLayout", fields: { includeArchived: ["member.settings.manage"] } }, // ชั้น 1
    "consents.get": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:50 getMember360", guard: visibleMember },
    "tiers.evaluate": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:50 getMember360", can: ["member.customer.read"], guard: visibleMember },
    "stamps.progress": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:63 getWallet", can: ["member.customer.read"], guard: visibleMember }, // ชั้น 1
    // ── M5a: จอชุดแรก (คู่มือจอ ledger/native-plan/member/M5A-COMMANDS.md · ข้อสอบ scripts/qc-member-m5a.mts) ──
    "wallet.get": { input: "", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:63 getWallet", guard: visibleMember, filter: walletForApp }, // ชั้น 1
    "stamps.cards.list": { input: "", web: "app/app/sys/[id]/member/stamps/page.tsx:31 listCards", can: ["member.customer.read"] }, // ชั้น 1
    // เว็บไม่มีปุ่มประทับ — เกณฑ์ของจอแอปเดิม: สิทธิ์ประทับ + มองเห็นสมาชิก + PIN ของใบ + ครั้งละ 1 ดวง
    "stamps.add": { input: "byPin cardId count unitId", web: "lib/modules/member/staff-app.ts:221 staffStamp", fields: { count: [] }, guard: stampAddGuard, precondition: stampPin }, // ชั้น 3
    // เว็บมี action แต่ไม่มีปุ่ม · จอเดิมไม่มี — คีย์จัดการตรา = ของใครก็ได้ · คีย์ประทับ = เฉพาะตราที่ตัวเองเพิ่งประทับ ≤ 2 นาที (op แยกทางเองด้วย `voidOwnStamp`)
    "stamps.void": { input: "", web: "lib/modules/stamp/stamp-actions.ts:135 voidStampEventAction", can: ["member.loyalty.manage", "member.loyalty.stamp"], guard: stampVoidGuard }, // ชั้น 3
    // เว็บไม่มีปุ่ม (ใช้ตอนขาย) — อ่านล้วน ถือคีย์ดูแต้มของ op
    "points.quoteEarn": { input: "cart customerId event", web: "lib/modules/point/rules.ts:255 computeEarn", guard: quoteEarnGuard }, // ชั้น 1
    // เว็บไม่มีปุ่ม (ใกล้สุด = ปรับแต้มด้วยมือ ซึ่งเว็บให้คนที่อ่านสมาชิกได้) — ถือคีย์ปรับแต้ม · จำนวนแต้มคิดที่เซิร์ฟเวอร์จากยอดเงิน ใต้เพดานต่อวัน
    "points.earnPurchase": { input: "amountSatang note unitId", web: "lib/modules/point/points-actions.ts:145 adjustPointsAction", guard: earnPurchaseGuard }, // ชั้น 3
    // ตัวเลือกสาขาของจอ — id + ชื่อ ของสาขาที่คนนี้ดูแลอยู่แล้ว (ชุดเดียวกับตัวกรองสาขาของแท็บประวัติ)
    "units.mine": { input: "", web: "lib/modules/member/history.ts:740 historyUnitOptions" }, // ชั้น 1
    // เว็บยังไม่มีสวิตช์นี้ — คำตอบมีธงเดียว ไม่มีข้อมูลสมาชิก
    "settings.visibility.get": { input: "", web: "lib/modules/member/visibility.ts:23 seesAllBranches" }, // ชั้น 1
    "rewards.redemptions.list": { input: "status take unitId", web: "app/app/sys/[id]/member/rewards/redemptions/page.tsx:25 listRedemptionsV2", can: ["member.loyalty.read", "member.loyalty.fulfil"], filter: redemptionsForApp }, // ชั้น 3 (อ่านรวมทั้งร้านที่คืนรหัสรับของ)
    "rewards.redemptions.lookup": { input: "code", web: "lib/modules/reward/reward-actions.ts:123 lookupRedemptionAction", filter: lookupForApp }, // ชั้น 1
    "rewards.fulfil": { input: "unitId", web: "lib/modules/reward/reward-actions.ts:134 fulfilRewardAction", guard: fulfilGuard }, // ชั้น 4 (ของออกจากร้านแล้ว ย้อนไม่ได้)
    "rewards.cancel": { input: "reason", web: "lib/modules/reward/reward-actions.ts:147 cancelRewardAction", guard: cancelGuard }, // ชั้น 4 (คืนแต้ม/ตรา/สต็อก — ย้อนไม่ได้)
    // ── M5b: จอชุดที่สอง (คู่มือจอ ledger/native-plan/member/M5B-COMMANDS.md · ข้อสอบ scripts/qc-member-m5b.mts) ──
    // แลกให้ลูกค้า = คนที่ส่งมอบของได้ (มติผู้คุม: เข้มกว่าเว็บซึ่งใช้ member.loyalty.read)
    "rewards.list": { input: "", web: "app/app/sys/[id]/member/rewards/page.tsx:33 listRewardsV2", can: ["member.loyalty.fulfil"], filter: rewardsForApp }, // ชั้น 1
    "rewards.redeem": { input: "rewardId unitId", web: "lib/modules/reward/reward-actions.ts:100 redeemRewardAction", can: ["member.loyalty.fulfil"], guard: redeemGuard }, // ชั้น 3
    // เว็บอ่านค่านี้ได้ทุกคนที่เปิดหน้าบัตรได้ — ทางแอปเหลือเฉพาะช่องของหน้าร้าน
    "giftcards.settings.get": { input: "", web: "lib/modules/giftcard/giftcard-actions.ts:189 getGiftCardSettingsAction", can: ["member.customer.read"], filter: giftSettingsForApp }, // ชั้น 1
    // เว็บค้นยอดได้จากรายการบัตร (สิทธิ์อ่านสมาชิก) — ทางแอปต้องพิมพ์เลขเต็ม + จำกัดครั้งกันไล่เลข
    "giftcards.balance": { input: "", web: "lib/modules/giftcard/giftcard-actions.ts:239 listGiftCardsAction", guard: giftBalanceGuard }, // ชั้น 2 (อ่านที่เขียนตัวนับการค้นเลขบัตร)
    "giftcards.sell": { input: "buyerCustomerId expiresAt message payMethods recipient satang unitId", web: "lib/modules/giftcard/giftcard-actions.ts:90 sellGiftCardAction", fields: { expiresAt: [] }, guard: giftSellGuard }, // ชั้น 3
    // เว็บมี action แต่ไม่มีปุ่ม — สิทธิ์เดียวกับการขาย + เงินลงสาขาของคนรับ
    "giftcards.reload": { input: "payMethods satang unitId", web: "lib/modules/giftcard/giftcard-actions.ts:123 reloadGiftCardAction", guard: giftReloadGuard }, // ชั้น 3
    // เว็บไม่มีปุ่ม — คีย์ดูแลบัตร (ผู้จัดการไม่ได้โดยปริยาย) + ยืนยัน + เหตุผล + บัตรของสาขา/สมาชิกที่มองเห็น
    "giftcards.pin.reissue": { input: "reason", web: "lib/modules/giftcard/giftcard-actions.ts:202 suspendGiftCardAction", guard: giftPinGuard }, // ชั้น 4 (PIN เดิมใช้ไม่ได้ทันที — ย้อนไม่ได้)
    // รับเงินแล้วแต่ยังไม่ลงบัญชี — หน้ารายการบัตรบนเว็บ (คีย์ดูแลบัตร) ไม่แสดงสถานะนี้ · คำตอบไม่มีเลขเต็ม/ชื่อเจ้าของ · คนจำกัดสาขาเห็นเฉพาะสาขาตน (บริการกรอง)
    "giftcards.postings.pending": { input: "status", web: "lib/modules/giftcard/giftcard-actions.ts:239 listGiftCardsAction" }, // ชั้น 1
    // คำสั่งต่อรายการค้าง — คีย์ดูแลบัตร · สาขาที่ไม่ได้ดูแล = 404 (บริการตรวจ) · ทำซ้ำได้ ไม่ลงซ้ำ
    "giftcards.postings.post": { input: "", web: "lib/modules/giftcard/giftcard-actions.ts:202 suspendGiftCardAction" }, // ชั้น 3
    "giftcards.postings.dismiss": { input: "reason", web: "lib/modules/giftcard/giftcard-actions.ts:202 suspendGiftCardAction" }, // ชั้น 3 · คู่ = restore
    "giftcards.postings.restore": { input: "", web: "lib/modules/giftcard/giftcard-actions.ts:202 suspendGiftCardAction" }, // ชั้น 3 · คู่ = dismiss
    // เข้มกว่าเว็บ: คงคีย์ `member.promo.read` ของ op (แท็บกระเป๋าสิทธิ์เปิดได้ด้วยสิทธิ์อ่านสมาชิก) · โค้ดปิดบังทุกบทบาท
    "vouchers.forMember": { input: "status", web: "app/app/sys/[id]/member/members/[memberId]/page.tsx:63 getWallet", guard: visibleMember, filter: vouchersAsOnWeb }, // ชั้น 1
    "segments.delete": { input: "reason", web: "lib/modules/member/segments-actions.ts:99 deleteSegmentAction", can: ["member.customer.read"] },
  },
  closed: {
    "points.credit": "จอให้แต้มใช้ points.earnPurchase (คิดจากยอดเงินที่เซิร์ฟเวอร์) — ตัวนี้รับจำนวนแต้มจากแอปและไม่นับเพดานต่อวัน · รอแบบจอ \"ชดเชยแต้ม\"",
    "settings.visibility.set": "ขยายการเห็นข้อมูลส่วนบุคคล (ชั้น 4 · member.privacy.manage) — รอจอตั้งค่าของระบบสมาชิก",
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
    "channels.list", "members.activity", "members.identities.list", "members.duplicates.list", "members.duplicates.compare", "members.duplicates.scan", "members.duplicates.dismiss",
    "members.identities.unlink", "members.import.start", "members.import.status", "members.export", "members.merge", "fields.sections.create",
    "fields.sections.update", "fields.sections.reorder", "fields.sections.delete", "fields.create", "fields.update", "fields.reorder",
    "fields.archive", "fields.choices.replace", "fields.templates.apply", "privacy.policies.list", "privacy.policies.create", "privacy.policies.publish",
    "privacy.sensitive.list", "privacy.sensitive.set", "privacy.hrPositions", "privacy.accessLog", "privacy.requests.list", "privacy.export",
    "sources.links.list", "sources.links.create", "sources.links.update", "sources.links.toggle", "sources.report", "tiers.list", "tiers.create",
    "tiers.update", "tiers.reorder", "tiers.archive", "tiers.benefits.set", "tiers.rules.get", "tiers.rules.set", "tiers.rules.dryRun",
    "tiers.setManual", "tiers.history", "tiers.reviewNow", "points.quoteBurn", "points.adjust",
    "points.transfer", "points.reverse", "points.expiring", "points.rules.list", "points.rules.upsert", "points.rules.toggle", "points.settings.get",
    "points.settings.set", "stamps.cards.create", "stamps.cards.update", "stamps.cards.toggle",
    "stamps.stats", "rewards.create", "rewards.update", "rewards.toggle",
    "wallet.quote", "vouchers.templates.list", "vouchers.templates.create",
    "vouchers.templates.update", "vouchers.templates.toggle", "vouchers.list", "vouchers.issue", "vouchers.validate", "vouchers.cancel",
    "giftcards.list", "giftcards.use", "giftcards.transfer", "giftcards.suspend",
    "giftcards.settings.set", "giftcards.preRegVat", "members.summary", "members.recommendOffer", "members.history",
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
