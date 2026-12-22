// Automation v1 (WO-0026) — ป้ายไทยกลางของ trigger/action (ใช้ทั้ง engine body + UI)
// event ที่รองรับ v1 = outbox event ของ POS (ขายสด/ยกเลิกบิล)

export type AutomationEventDef = { value: string; label: string };

/**
 * K2.9 — event ของ "บอร์ดงาน" ครบ 8 ตัวตามพิมพ์เขียว 13-kanban-v2 §7.2
 *
 * 🔴 แยก export ไว้ต่างหากเพราะ dropdown ของ **ตัวสร้างกฎบอร์ด** (`/kanban/automation`) ต้องเห็นแค่ 8 ตัวนี้
 *    ไม่ใช่ทั้งทะเบียนของร้าน (กฎ POS/คลัง/ธีมกิจการไม่เกี่ยวกับบอร์ดงาน — เลือกไปก็ไม่มีวันวิ่ง)
 *    `automation.ts` ของโมดูลบอร์ดงานใช้ชุดนี้เป็น allowlist ตอนตรวจ input ด้วย (ไม่ใช่แค่ตอนวาดจอ)
 * 🔴 ทุกตัวในลิสต์นี้ **ต้องมี consumer ใน `src/lib/outbox-consumers.ts`** ไม่งั้นคิวตันทั้งระบบเงียบ ๆ
 *    (`reference_outbox_new_event_needs_consumer`) — ตรวจแล้ว ณ K2.9: ครบทั้ง 8
 */
export const KANBAN_AUTOMATION_EVENTS: AutomationEventDef[] = [
  { value: "kanban.card.created", label: "เมื่อมีการ์ดใหม่" },
  { value: "kanban.card.moved", label: "เมื่อการ์ดถูกย้ายคอลัมน์" },
  { value: "kanban.card.assigned", label: "เมื่อมอบหมายงาน" },
  { value: "kanban.card.completed", label: "เมื่องานเสร็จ" },
  { value: "kanban.card.due_soon", label: "เมื่อใกล้ถึงกำหนดส่ง" },
  { value: "kanban.card.overdue", label: "เมื่อเลยกำหนดส่ง" },
  { value: "kanban.checklist.completed", label: "เมื่อเช็คลิสต์ครบทุกข้อ" },
  { value: "kanban.comment.added", label: "เมื่อมีความเห็นใหม่ในการ์ด" },
];

// ตัวเลือก trigger ในฟอร์มสร้างกติกา (dropdown) — ป้ายไทยล้วน ไม่โชว์ event code ให้ user
export const AUTOMATION_EVENTS: AutomationEventDef[] = [
  { value: "pos.sale.paid", label: "เมื่อขายสำเร็จ (POS)" },
  { value: "pos.sale.voided", label: "เมื่อยกเลิกบิล" },
  // POS P1.9 ▸ กะ/ลิ้นชัก (consumer = withAutomation เปล่าใน outbox-consumers.ts) ◂
  { value: "pos.shift.opened", label: "เมื่อเปิดกะ (POS)" },
  { value: "pos.shift.closed", label: "เมื่อปิดกะ (POS)" },
  // POS P1.14 ▸ ตรวจนับสต็อก (consumer = withAutomation เปล่า) ◂
  { value: "pos.stockCount.confirmed", label: "เมื่อยืนยันผลตรวจนับสต็อก (POS)" },
  // POS P1.8 ▸ คืนเงิน (consumer = refund-consumer.ts ครอบ withAutomation) ◂
  { value: "pos.sale.refunded", label: "เมื่อคืนเงิน (POS)" },
  // POS P1.7 ▸ เงินเข้าใบขอรับเงิน PromptPay/Beam (consumer = withAutomation เปล่า) ◂
  { value: "pos.payment.intent_paid", label: "เมื่อเงินเข้า (PromptPay/บัตร · POS)" },
  { value: "pos.sale.taxInvoiceIssued", label: "เมื่อออกใบกำกับภาษีเต็มรูปให้บิล (POS)" }, // POS P1.13 ▸ R2 R3 ◂
  // POS P2.8 ▸ ออเดอร์ทุกช่องทาง (จอ 09 · consumer = withAutomation เปล่า · rejected ของเว็บร้าน = ยกเลิก ShopOrder ที่ composition root) ◂
  { value: "pos.order.received", label: "เมื่อมีออเดอร์ออนไลน์เข้า (POS)" },
  { value: "pos.order.accepted", label: "เมื่อรับออเดอร์ออนไลน์ (POS)" },
  { value: "pos.order.rejected", label: "เมื่อปฏิเสธออเดอร์ออนไลน์ (POS)" },
  { value: "pos.order.ready", label: "เมื่อออเดอร์ออนไลน์พร้อมส่ง (POS)" },
  { value: "pos.order.completed", label: "เมื่อส่งมอบออเดอร์ออนไลน์แล้ว (POS)" },
  { value: "pos.order.cancelled", label: "เมื่อยกเลิกออเดอร์ออนไลน์ (POS)" },
  // POS P2.6 ▸ ของหมด (86) / กลับมาขาย ต่อสาขา (consumer = กระจายไป adapter ทุกช่องทางของสาขา) ◂
  { value: "pos.product.availability", label: "เมื่อสินค้าหมด/กลับมาขาย (86 · POS)" },
  { value: "inventory.lot.expiring", label: "เมื่อสินค้าใกล้หมดอายุ" },
  // ── บอร์ดงาน (K1.4 → ครบ 8 ตัวใน K2.9 · พิมพ์เขียว 13-kanban-v2 §7.2) ─────
  // 🔴 ประกาศที่ `KANBAN_AUTOMATION_EVENTS` ข้างบนที่เดียว แล้ว spread เข้ามาที่นี่
  //    (รายการนี้ถูก spread ต่อเข้า `WEBHOOK_EVENTS` ⇒ เพิ่มที่เดียวได้ทั้งกฎอัตโนมัติและเว็บฮุคขาออก
  //     — `webhooks/labels.ts` จึงต้อง **ไม่** ประกาศ 8 ตัวนี้ซ้ำ ไม่งั้นหน้าตั้งค่าฮุคมีช่องติ๊กซ้ำ)
  ...KANBAN_AUTOMATION_EVENTS,
  // ── บุคคล/HR (K3.3 · ledger/KANBAN-RUN.md §K3.3) ───────────────────────────
  // ยิงจาก `hr/service.ts#requestLeave` หลังเขียนแถวใบลา
  // 🔴 ต้องมี consumer ใน `outbox-consumers.ts` ด้วย (ตัวนั้นต่อสะพาน "การ์ดหาคนแทน" ของบอร์ดงาน)
  //    ขาดไป = event ค้าง PENDING ตลอดกาล แล้วคิวทั้งระบบตันตามไปด้วย (บทเรียน 30 ส.ค. 2026)
  //    รายการนี้ถูก spread ต่อเข้า `WEBHOOK_EVENTS` ⇒ ประกาศที่นี่ที่เดียวได้ทั้งกฎอัตโนมัติและเว็บฮุค
  { value: "hr.leave.submitted", label: "เมื่อพนักงานยื่นใบลา" },
  // ── ธีมกิจการ (B1 · ledger/BRANDING-RUN.md) ────────────────────────────────
  // ยิงจาก `branding/service.ts#setBranding` ใน tx เดียวกับการบันทึกแถว
  // 🔴 ต้องมี consumer ใน `outbox-consumers.ts` ด้วย (ตัวนั้นล้างแคชธีมของอินสแตนซ์ที่ระบายคิว)
  //    ปลายทางที่สนใจ = แอป/ระบบภายนอกที่แคชโลโก้-สีไว้ในเครื่อง แล้วต้องรู้ว่าต้องดึงใหม่
  { value: "tenant.branding.updated", label: "เมื่อเปลี่ยนตราสินค้า/ธีมของกิจการ" },
  // ── ระบบสมาชิก v2 (M1.4 · พิมพ์เขียว 06-member-v2 §7.1/§7.3) ────────────────
  // 🔴 ต้องมี consumer ใน `outbox-consumers.ts` ทุกตัว ไม่งั้น event ค้าง PENDING แล้วคิวตันทั้งระบบ
  // 🔴 `member.sensitive.viewed` **ไม่อยู่ที่นี่โดยตั้งใจ**: "มีคนเปิดดูข้อมูลอ่อนไหว" ไม่ใช่ทริกเกอร์
  //    ที่ร้านควรเอาไปตั้งกฎอัตโนมัติทำอะไรต่อ (เป็นเรื่องของการตรวจสอบ) — สมัครเว็บฮุคได้อย่างเดียว
  { value: "member.created", label: "เมื่อมีสมาชิกใหม่" },
  { value: "member.updated", label: "เมื่อข้อมูลสมาชิกถูกแก้ไข" },
  { value: "member.merged", label: "เมื่อรวมสมาชิกที่ซ้ำกัน" },
  { value: "member.identity.linked", label: "เมื่อผูกช่องทางติดต่อเข้ากับสมาชิก" },
  // M1.9 (D1 · §7.1/§7.3) — ยิงจาก `member/tiers.ts` ใน tx เดียวกับแถวประวัติระดับ
  //   `member.tier.changed` = เลื่อน/ลด/ตั้งมือ (payload มี from · to · reason)
  //   `member.tier.at_risk` = ยังไม่หลุดระดับ แต่ยอดไม่ถึงเกณฑ์คงระดับแล้ว (payload มี shortfall · reviewAt)
  { value: "member.tier.changed", label: "เมื่อระดับสมาชิกเปลี่ยน" },
  { value: "member.tier.at_risk", label: "เมื่อสมาชิกเสี่ยงหลุดระดับ" },
  // M1.7 (D19 · §7.1) — ยิงจาก `member/privacy.ts#setConsent` ใน tx เดียวกับแถวความยินยอม
  //   payload มี customerId · channel (key จากทะเบียนช่องทางกลาง) · granted (true = ให้ / false = ถอน)
  { value: "member.consent.changed", label: "เมื่อความยินยอมของสมาชิกเปลี่ยน" },
  // M2.1 (D2 · §7.1) — ยิงจาก `point/lots.ts` ใน tx เดียวกับ ledger/ล็อต (earn/burn/expire) และจาก cron
  //   payload มี customerId · points · lotId เสมอ · `point.expiring` มี daysLeft (30/7 ตาม remindDays)
  //   🔴 ทุกตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  //   `point.transferred` ยิงจริงที่ M2.2 (โอนแต้มด้วย OTP) — ลงทะเบียนพร้อมกันเป็นชุดเดียว
  { value: "point.earned", label: "เมื่อสมาชิกได้แต้ม" },
  { value: "point.burned", label: "เมื่อสมาชิกใช้แต้ม" },
  { value: "point.expiring", label: "เมื่อแต้มของสมาชิกใกล้หมดอายุ" },
  { value: "point.expired", label: "เมื่อแต้มของสมาชิกหมดอายุ" },
  { value: "point.transferred", label: "เมื่อสมาชิกโอนแต้มให้กัน" },
  // M2.6 (D3 · §7.1) — ยิงจาก `giftcard/service.ts` ใน tx เดียวกับตัวบัตร/รายการบนบัตร
  //   `giftcard.sold` payload: giftCardId · number · satang · buyerCustomerId · ownerCustomerId · saleId
  //   `giftcard.used` payload: giftCardId · number · satang · saleId · balanceAfter
  //   🔴 ทั้งคู่มี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "giftcard.sold", label: "เมื่อขายบัตรกำนัล" },
  { value: "giftcard.used", label: "เมื่อลูกค้าใช้บัตรกำนัล" },
  // M2.3 (§7.1) — ยิงจาก `stamp/service.ts` ใน tx เดียวกับใบสะสม/รายการตรา และจาก cron (หมดอายุ)
  //   `stamp.added` payload: customerId · cardId · progressId · stamps · cycle · count · eventId
  //   `stamp.completed` payload: + rewardKind · rewardConfig (ครบใบแล้วจ่ายรางวัลอะไร)
  //   `stamp.expired` payload: + stamps ที่หายไปเพราะใบหมดอายุ
  //   🔴 ทั้ง 3 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "stamp.added", label: "เมื่อสมาชิกได้รับตราสะสม" },
  { value: "stamp.completed", label: "เมื่อสมาชิกสะสมตราครบใบ" },
  { value: "stamp.expired", label: "เมื่อใบสะสมตราหมดอายุ" },
  // M2.4 (§7.1) — ยิงจาก `reward/v2.ts` ใน tx เดียวกับรายการแลก/ส่งมอบ
  //   `reward.redeemed`  payload: customerId · rewardId · redemptionId
  //   `reward.fulfilled` payload: customerId · rewardId · redemptionId
  //   🔴 ทั้ง 2 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "reward.redeemed", label: "เมื่อสมาชิกแลกของรางวัล" },
  { value: "reward.fulfilled", label: "เมื่อส่งมอบของรางวัลแล้ว" },
  // M2.5 (§7.1) — ยิงจาก `voucher/service.ts` ใน tx เดียวกับตัวใบ และจาก cron (หมดอายุ/ใกล้หมดอายุ)
  //   `voucher.issued`   payload: customerId · voucherId · origin · code · templateId · expiresAt · notify
  //   `voucher.used`     payload: + saleId / appointmentId · discountSatang (M3.2 ใช้นับผลแคมเปญ)
  //   `voucher.expiring` payload: + expiresAt · daysLeft (7 หรือ 1 · วันไทย)
  //   `voucher.expired`  payload: customerId · voucherId · origin · code
  //   🔴 ทั้ง 4 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "voucher.issued", label: "เมื่อสมาชิกได้รับ voucher" },
  { value: "voucher.used", label: "เมื่อลูกค้าใช้ voucher" },
  { value: "voucher.expiring", label: "เมื่อ voucher ของสมาชิกใกล้หมดอายุ" },
  { value: "voucher.expired", label: "เมื่อ voucher ของสมาชิกหมดอายุ" },
  // M2.3 (§9.2) — ยิงจาก `booking/service.ts#setAppointmentStatus` เมื่อนัดเปลี่ยนเป็น "มาแล้ว (DONE)"
  //   payload: appointmentId · unitId · customerId · serviceId — สแตมป์ชนิด "จองที่มาจริง" กินทริกเกอร์นี้
  { value: "booking.completed", label: "เมื่อลูกค้ามาตามนัดจริง" },
  // M3.3 (§7.1 · journey "จองแล้วไม่มา") — ยิงจาก `booking/service.ts#setAppointmentStatus` เมื่อนัดเปลี่ยนเป็น NO_SHOW
  //   payload: appointmentId · unitId · customerId · serviceId — idempotencyKey ผูกตัวนัด (กดซ้ำไม่ยิงซ้ำ)
  //   🔴 ต้องมี consumer ใน `outbox-consumers.ts` ด้วย (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "booking.no_show", label: "เมื่อลูกค้าจองแล้วไม่มาตามนัด" },
  // M3.3 (§7.3 §7.5) — ทริกเกอร์ "รอบเวลา" ของ journey: cron รายวัน `emitJourneyCronEvents` เป็นคนยิง
  //   เฉพาะค่าพารามิเตอร์ที่มี journey เปิดใช้อยู่จริง · payload: customerId + daysBefore / days · day (วันไทย)
  //   🔴 ทั้ง 3 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "member.birthday.upcoming", label: "เมื่อใกล้วันเกิดสมาชิก" },
  { value: "member.inactive", label: "เมื่อสมาชิกไม่ซื้อ/ไม่จองมานาน" },
  { value: "member.tier.review_due", label: "เมื่อใกล้ถึงรอบทบทวนระดับสมาชิก" },
  // M1.12 (§7.1 §9.3) — ยิงจาก `member/chat-bridge.ts#linkContact` (ทั้งจับคู่อัตโนมัติและเลือกมือ)
  //   payload มี contactId · partyId · customerId · method (PHONE/EMAIL/CHANNEL_ID/MANUAL)
  { value: "chat.contact.linked", label: "เมื่อผูกห้องแชทเข้ากับสมาชิก" },
  // M3.2 (§7.1) — ยิงจาก `marketing/campaigns.ts#sendCampaignV2` หลังส่งจบ (เฉพาะรอบที่ส่งจริง > 0)
  //   payload: campaignId · name · sent · holdout · variants { A, B, HOLDOUT }
  //   🔴 ต้องมี consumer ใน `outbox-consumers.ts` ด้วย (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "campaign.sent", label: "เมื่อส่งแคมเปญถึงลูกค้าแล้ว" },
  // M3.4 (§7.1 · รีวิว) — ยิงจาก `member/reviews.ts`
  //   `review.requested` payload: customerId · reviewId · refType · refId · sent (ส่งลิงก์ทาง LINE สำเร็จไหม)
  //   `review.received`  payload: customerId · reviewId · rating · refType · refId · escalated
  //   `review.replied`   payload: customerId · reviewId · rating (ตอบซ้ำข้อความเดิม = ไม่ยิงซ้ำ)
  //   🔴 ทั้ง 3 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ขาดไป = คิวตันทั้งระบบเงียบ ๆ)
  { value: "review.requested", label: "เมื่อส่งคำขอรีวิวให้ลูกค้า" },
  { value: "review.received", label: "เมื่อได้รับรีวิวจากลูกค้า" },
  { value: "review.replied", label: "เมื่อร้านตอบกลับรีวิว" },
  // M3.5 (§7.1 · แนะนำเพื่อน) — ยิงจาก `member/referrals.ts`
  //   `referral.joined`    payload: referrerId · refereeId · referralId · customerId (= ผู้แนะนำ) · code
  //   `referral.converted` payload: referrerId · refereeId · referralId · customerId (= ผู้แนะนำ) · rewards { referrer, referee }
  //   🔴 ทั้ง 2 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว · เว็บฮุคได้จาก spread ใน webhooks/labels.ts (ห้ามประกาศซ้ำ)
  { value: "referral.joined", label: "เมื่อเพื่อนสมัครสมาชิกด้วยโค้ดแนะนำ" },
  { value: "referral.converted", label: "เมื่อแนะนำเพื่อนสำเร็จ (จ่ายรางวัลสองฝั่งแล้ว)" },
  // M3.7 (§7.1 · ไทม์ไลน์สมาชิก) — event ใหม่ 2 ตัว · ทั้งคู่มี consumer ใน `outbox-consumers.ts` แล้ว
  //   `crm.deal.won`    ยิงจาก `crm/deals.ts#moveCore` (C1.5) เมื่อดีล "เข้า" WON จากขั้นชนิดอื่น — ใน tx เดียวกับการย้าย ·
  //                     key: ทาง v1 (`service.moveDeal`) = `crm.deal.won#<dealId>` (ครั้งเดียวต่อดีล) · ทาง v2 = `crm.deal.won#<dealId>#<histId>` (ต่อการเข้า WON)
  //                     payload (CRM C1.8 ▸ id ล้วน — ไม่มีชื่อ/เบอร์/อีเมล/ชื่อดีลแล้ว ◂): dealId · contactId · companyId? · partyId? · valueSatang · ownerUserId?
  //   `shop.order.paid` ยิงจาก `shop/service.ts#confirmOrderPaid` (หน้าร้านเว็บ) / ตัวเชื่อมตลาดออนไลน์
  //                     payload: orderId · unitId · code · customerName · customerPhone · totalSatang · posSaleId? · channel (SHOP|SHOPEE|LAZADA|TIKTOK)
  //   🔴 เว็บฮุคได้จาก spread ใน webhooks/labels.ts (ห้ามประกาศซ้ำที่นั่น)
  { value: "crm.deal.won", label: "เมื่อปิดดีล CRM สำเร็จ" },
  { value: "shop.order.paid", label: "เมื่อออเดอร์ออนไลน์ชำระเงินแล้ว" },
  // CRM C1.1 ▸ ทีม (core · `src/lib/core/teams.ts`) — payload: teamId · change · userId? (id ล้วน)
  //   🔴 มี consumer (no-op) ใน outbox-consumers.ts แล้ว · เว็บฮุคได้จาก spread ใน webhooks/labels.ts (ห้ามประกาศซ้ำ)
  { value: "team.updated", label: "เมื่อทีมหรือสมาชิกทีมเปลี่ยน" },
  // ◂ CRM C1.1
  // CRM C1.2b ▸ วัตถุกำหนดเอง (`crm/objects.ts`) — payload: recordId · objectId · objectKey · parentType · parentId? · partyId? (id ล้วน)
  //   🔴 มี consumer ใน outbox-consumers.ts แล้ว · เว็บฮุคได้จาก spread ใน webhooks/labels.ts (ห้ามประกาศซ้ำ)
  { value: "custom.record.created", label: "เมื่อเพิ่มรายการในวัตถุกำหนดเอง (CRM)" },
  { value: "custom.record.updated", label: "เมื่อแก้ไขหรือย้ายรายการของวัตถุกำหนดเอง (CRM)" },
  { value: "custom.record.archived", label: "เมื่อเก็บถาวรรายการของวัตถุกำหนดเอง (CRM)" },
  // ◂ CRM C1.2b
  // CRM C1.3 ▸ บริษัท (`crm/companies.ts`) — payload: created {companyId, partyId} · updated {companyId, changedKeys[], contactId?} ·
  //   merged {keptId, mergedId} (id/คีย์ล้วน · X8) · 🔴 มี consumer ใน outbox-consumers.ts แล้ว · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำ)
  { value: "crm.company.created", label: "เมื่อเพิ่มบริษัทใน CRM" },
  { value: "crm.company.updated", label: "เมื่อแก้ไขข้อมูลบริษัทหรือผู้ติดต่อในบริษัท (CRM)" },
  { value: "crm.company.merged", label: "เมื่อรวมบริษัทที่ซ้ำกัน (CRM)" },
  // ◂ CRM C1.3
  // CRM C1.4 ▸ ผู้ติดต่อ (`crm/contacts.ts`) — payload id/คีย์ล้วน (X8) · 🔴 มี consumer ใน outbox-consumers.ts แล้ว · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำ)
  { value: "crm.contact.created", label: "เมื่อเพิ่มผู้ติดต่อใน CRM" },
  { value: "crm.contact.updated", label: "เมื่อแก้ไขข้อมูล สถานะ หรือความยินยอมของผู้ติดต่อ (CRM)" },
  { value: "crm.contact.assigned", label: "เมื่อมอบหมายผู้ดูแลผู้ติดต่อ (CRM)" },
  { value: "crm.contact.converted", label: "เมื่อแปลง lead เป็นสมาชิก/บริษัท/ดีล (CRM)" },
  { value: "crm.contact.merged", label: "เมื่อรวมผู้ติดต่อที่ซ้ำกัน (CRM)" },
  // ◂ CRM C1.4
  // CRM C1.5 ▸ ดีล (`crm/deals.ts`) — payload id/คีย์ล้วน (X8) · 🔴 มี consumer ใน outbox-consumers.ts แล้ว · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำ)
  //   (`crm.deal.won` ประกาศไว้แล้วข้างบนตั้งแต่ M3.7 — ไม่ประกาศซ้ำ)
  { value: "crm.deal.created", label: "เมื่อเปิดดีลใหม่ใน CRM" },
  { value: "crm.deal.stage.changed", label: "เมื่อดีลย้ายขั้น (CRM)" },
  { value: "crm.deal.lost", label: "เมื่อดีลปิดเป็นแพ้ (CRM)" },
  { value: "crm.deal.reopened", label: "เมื่อเปิดดีลที่ปิดแล้วกลับมาใหม่ (CRM)" },
  { value: "crm.deal.reassigned", label: "เมื่อโอนผู้ดูแลดีล (CRM)" },
  { value: "crm.deal.updated", label: "เมื่อแก้ไขดีล รายการสินค้า หรือเอกสารของดีล (CRM)" },
  // ◂ CRM C1.5
  // CRM C1.6 ▸ กิจกรรม (`crm/activities.ts`) — payload id/คีย์ล้วน (X8) · 🔴 มี consumer ใน outbox-consumers.ts แล้ว · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำ)
  { value: "crm.activity.logged", label: "เมื่อบันทึกกิจกรรม (โทร นัดพบ งาน โน้ต …) ใน CRM" },
  { value: "crm.activity.completed", label: "เมื่อปิดกิจกรรมหรืองานติดตามใน CRM" },
  // ◂ CRM C1.6
  // CRM C2.8 ▸ คะแนนผู้ติดต่อ (`crm/scoring.ts`) — ยิงใน tx เดียวกับแถวแต้ม + การขยับคะแนน · key ตาม R-C.8:
  //   `crm.score.changed#<contactId>#<logId>`            payload { contactId, from, to, band, ruleId }  (id/ตัวเลข/ระดับ ล้วน — X8)
  //   `crm.score.threshold#<contactId>#<band>#<logId>`   payload { contactId, band } — ยิง **ครั้งเดียวต่อการข้ามระดับ**
  //     (ขึ้นหรือลงก็ยิง: ป้ายของ trigger ใน C2.1 มีทั้ง ร้อน/อุ่น/เย็น ⇒ "กลายเป็นเย็น" ต้องไปถึงกฎได้) ·
  //     งานรายวันที่ทำแต้มหมดอายุใช้ท้ายกุญแจ `#decay#<วันไทย>` แทน logId
  //   🔴 ทั้งคู่มี consumer ใน `outbox-consumers.ts` แล้ว (ขาด consumer = คิวตันทั้งระบบเงียบ ๆ) · เว็บฮุคได้จาก spread
  //      ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  //   🔴 `crm.score.threshold` เป็น trigger ตามรอบเวลาของ C2.1 อยู่แล้ว (`CRM_CRON_TRIGGERS`) — `CRM_RULE_TRIGGERS`
  //      จึงข้ามค่าที่อยู่ในทะเบียนนั้นเวลา spread รายการนี้ (ไม่ให้ลิสต์ซ้ำสองแถว · ดู automation-shared.ts)
  //   🔴 event เสมือน `crm.contact.inactive` **ไม่อยู่** ในทะเบียนนี้โดยเจตนา: ไม่มีตัวยิง ไม่มี consumer —
  //      งานรายวัน `crm.scoring.decay` เป็นคนตัดสินเอง (แบบ R-B)
  { value: "crm.score.changed", label: "เมื่อคะแนนผู้ติดต่อเปลี่ยน (CRM)" },
  { value: "crm.score.threshold", label: "เมื่อคะแนนผู้ติดต่อข้ามระดับ ร้อน/อุ่น/เย็น (CRM)" },
  //   🔴 รอบแก้ 25 ก.ย.: `crm.deal.quotation.issued` เคยเป็น "หนี้" (กฎคะแนนเริ่มต้น "ได้รับใบเสนอราคา" +8 อ้างไว้ แต่ไม่มีใครยิง)
  //      ⇒ ใบนี้เติมให้ครบ 3 ทะเบียน: ตัวยิงใน `crm/deals.ts` (tx เดียวกับการผูก `quotationDocId` · key
  //      `crm.deal.quotation.issued#<dealId>#<docId>` · payload { dealId, contactId, docId } = id ล้วน — X8) · ป้ายที่นี่ ·
  //      consumer ใน `outbox-consumers.ts` (no-op + สะพานคะแนน) — ขาดตัวใดตัวหนึ่ง = คิวตันหรือกฎไม่ทำงาน
  { value: "crm.deal.quotation.issued", label: "เมื่อออกใบเสนอราคาจากดีล (CRM)" },
  // ◂ CRM C2.8
  // CRM C2.10 ▸ ดีลนิ่ง + งานเลยกำหนด (ใบ C2.10 · พิมพ์เขียว §7.5) — ยิงจากงานเบื้องหลัง ไม่ใช่จากการกดของคน:
  //   `crm.deal.stale#<days>#<dealId>#<จุดยึดของช่วงที่นิ่ง ISO>`  payload { dealId, days, stageId, ownerUserId, teamId }
  //     ตัวยิง = `crm/deals.ts#markStale` (งานรายวัน `crm.deals.stale`) · 1 ใบต่อ "ช่วงที่นิ่ง" (มีกิจกรรมใหม่ = ช่วงใหม่)
  //   `crm.activity.overdue#<activityId>`                        payload { activityId, activityType, ownerUserId, contactId, dealId, companyId }
  //     ตัวยิง = `crm/activities.ts#overdueSweep` (งานรายชั่วโมง `crm.activities.overdue`) · ครั้งเดียวต่องาน
  //   🔴 ทั้งคู่เป็น **trigger ตามรอบเวลา** ของ C2.1 อยู่แล้ว (`CRM_CRON_TRIGGERS` · cron: true + params) และคีย์ที่
  //      งานของใบนี้สร้าง **ตรงกับคีย์ที่ตัวตามเก็บของ C2.1 สร้างเป๊ะ** ⇒ สองทางไม่มีวันทำให้กฎเดียวกันทำงานสองรอบ
  //      (บทเรียนตรงข้ามของ `crm.score.threshold` ที่ C2.8 ต้องถอด cron ออก) · `CRM_RULE_TRIGGERS` ข้ามค่าที่อยู่ใน
  //      ทะเบียน cron เวลา spread รายการนี้ ⇒ ไม่มีแถวซ้ำในตัวเลือก trigger ของหน้ากฎอัตโนมัติ
  //   🔴 มี consumer ใน `outbox-consumers.ts` ทั้งคู่ (ขาด consumer = คิวตันทั้งระบบเงียบ ๆ · บทเรียน 30 ส.ค.) ·
  //      เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "crm.deal.stale", label: "เมื่อดีลนิ่ง (ไม่มีความเคลื่อนไหว) เกินกำหนดของขั้นนั้น (CRM)" },
  { value: "crm.activity.overdue", label: "เมื่องานติดตามเลยกำหนดแล้วยังไม่เสร็จ (CRM)" },
  // ◂ CRM C2.10
  // CRM C2.9 ▸ เหตุการณ์ธุรกิจของ 6 โมดูล (มติ C11 · ใบ C2.9) — ยิง **ใน transaction เดียวกับการเปลี่ยนสถานะ** ของโมดูลนั้น ·
  //   คีย์ `<type>#<id ของแถว>` (R-C.8) · payload = id + `unitId` + `partyId?` + จำนวนสตางค์ ตามแต่ละแถว (id ล้วน — X8:
  //   ไม่มีชื่อ/เบอร์/อีเมล และคลินิกไม่มีอาการ/การวินิจฉัย/ยา/ค่าบริการ)
  //     ticket.order.paid   ← `ticket/service.ts#markPaid`      (PENDING → PAID)
  //     rental.returned     ← `rental/service.ts#returnAsset`   (PICKED_UP → RETURNED)
  //     school.enrolled     ← `school/service.ts#markPaid`      (ENROLLED → PAID · R-B: ไม่มี `school.completed` ในรอบนี้)
  //     hotel.checked_out   ← `hotel/service.ts#checkOut`       (CHECKED_IN → CHECKED_OUT)
  //     clinic.visit.done   ← `clinic/service.ts#billVisit`     (OPEN → BILLED — "มีการมารับบริการ" เท่านั้น)
  //     queue.served        ← `queue/service.ts#markDone`       (CALLED|SERVING → DONE)
  //   🔴 ทั้ง 6 ตัวมี consumer ใน `outbox-consumers.ts` แล้ว (ไม่มี consumer = แถวค้าง PENDING ตลอดกาล คิวตันเงียบ ๆ) ·
  //      เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น) · ไม่เข้า `CRM_RULE_TRIGGERS` (ไม่ใช่ event `crm.*`)
  //   (`booking.completed` / `shop.order.paid` = อีกสองระบบของ "8 × 3" ประกาศไว้ข้างบนแล้วตั้งแต่ M3.7 — ไม่ประกาศซ้ำ)
  { value: "ticket.order.paid", label: "เมื่อออเดอร์บัตรเข้างานชำระเงินแล้ว" },
  // TRIPS K1.3 c1 ▸ ตัวยิง `ticket/slip.ts` (ครั้งเดียวต่อสลิป) · payload { orderId, unitId, slipId, reason, amountSatang } พอดี · เว็บฮุคได้จาก spread ◂
  { value: "ticket.order.paidAfterCancel", label: "เมื่อมีเงินค่าบัตรเข้างานที่ลงออเดอร์ไม่ได้ (ยกเลิกแล้ว จ่ายซ้ำ ยอดขาด หรือลงเงินไม่สำเร็จ)" },
  { value: "rental.returned", label: "เมื่อลูกค้าคืนของที่เช่าแล้ว" },
  { value: "school.enrolled", label: "เมื่อผู้เรียนชำระค่าเรียนของรอบเรียนแล้ว" },
  { value: "hotel.checked_out", label: "เมื่อผู้เข้าพักเช็คเอาท์แล้ว" },
  { value: "clinic.visit.done", label: "เมื่อปิดการเข้ารับบริการของคลินิก (เก็บเงินแล้ว)" },
  { value: "queue.served", label: "เมื่อคิวได้รับบริการเสร็จแล้ว" },
  // ◂ CRM C2.9
  // SVC R0.8 ▸ แกนห้อง — การครองห้องเปลี่ยน (จอง/ปล่อย/ย้าย/ปรับช่วง/กันห้องหมดเวลา) · ตัวยิง `rooms/occupancy.ts` (ใน tx เดียวกับการเขียน)
  //   payload { unitId, roomId, from, to } (from/to = "YYYY-MM-DD" · to ไม่รวม) — ไม่มีชื่อ/เบอร์/ref ของสัญญาหรือการจอง (X8)
  //   🔴 consumer อยู่ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น) ◂
  { value: "rooms.occupancy.changed", label: "เมื่อการใช้ห้องเปลี่ยน (จอง/ปล่อย/ย้ายห้อง/ปรับช่วงวัน)" },
  // SVC D.6 ▸ หอพัก — เลขมิเตอร์ผิดปกติ (สูง/ต่ำกว่าปกติ · เลขถอยหลัง · ห้องว่างใช้น้ำไฟ) · ตัวยิง `dorm/meter.ts` ใน tx เดียวกับแถวเลข
  //   payload { unitId, meterId, roomId, readingId, periodKey, flag } — ไม่มีชื่อ/เบอร์/ค่าเงิน (X8) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.meter.flagged", label: "เมื่อเลขมิเตอร์หอผิดปกติ (สูง/ต่ำกว่าปกติ · เลขถอยหลัง · ห้องว่างใช้น้ำไฟ)" },
  // SVC D.5 ▸ หอพัก — ลงชื่อสัญญาเช่าแล้ว · ตัวยิง `dorm/lease.ts#signLease` ใน tx เดียวกับ signedAt
  //   payload { unitId, leaseId, roomId } — ไม่มีชื่อ/เบอร์/เงิน (X8) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.lease.signed", label: "เมื่อผู้เช่าลงชื่อสัญญาเช่าหอแล้ว" },
  // SVC D.8 ▸ หอพัก — ส่งบิลรายเดือนให้ผู้เช่าแล้ว (ต่อบิล) · ตัวยิง `dorm/billing.ts#sendBillRun` ใน tx เดียวกับการตั้ง SENT
  //   payload { unitId, runId, billId, leaseId, periodKey, amountSatang } — ไม่มีชื่อ/เบอร์ (X8) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.billrun.sent", label: "เมื่อส่งบิลรายเดือนหอพักให้ผู้เช่าแล้ว" },
  // SVC D.11 ▸ หอพัก — บิลเลยกำหนดชำระและยังค้าง (ครั้งเดียวต่อบิล) · ตัวยิง `dorm/dunning.ts#runDormDunningJobs`
  //   payload { unitId, billId, leaseId, periodKey, dueDate, outstandingSatang, daysLate } — ไม่มีชื่อ/เบอร์ (X8) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.bill.overdue", label: "เมื่อบิลหอพักเลยกำหนดชำระและยังค้างอยู่" },
  // SVC D.18 ▸ หอพัก — พัสดุ · ตัวยิง `dorm/parcel.ts` (รับพัสดุ / ผู้เช่ารับของแล้ว) · payload { unitId, parcelId, roomId } — ไม่มีชื่อ/เบอร์ (X8)
  //   เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.parcel.received", label: "เมื่อหอรับพัสดุของผู้เช่าไว้แล้ว" },
  { value: "dorm.parcel.picked_up", label: "เมื่อผู้เช่ารับพัสดุจากหอแล้ว" },
  // SVC D.17 ▸ หอพัก — เผยแพร่ประกาศถึงผู้เช่าแล้ว · ตัวยิง `dorm/announce.ts#publishDormAnnouncement` ใน tx เดียวกับ publishedAt
  //   payload { unitId, announcementId, audience } (audience = ALL|BUILDING|FLOOR|ROOM) — ไม่มีหัวเรื่อง/เนื้อหา/ชื่อ/เบอร์ (X8) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.announcement.published", label: "เมื่อหอพักเผยแพร่ประกาศถึงผู้เช่าแล้ว" },
  { value: "dorm.bill.paid", label: "เมื่อบิลหอพักชำระครบแล้ว" }, // SVC D.10 ◂
  { value: "dorm.bill.partially_paid", label: "เมื่อบิลหอพักรับชำระบางส่วน" }, // SVC D.10 ◂
  // SVC D.16 ▸ หอพัก — แจ้งซ่อม · ตัวยิง `dorm/repair.ts` (ผู้เช่าแจ้งซ่อม / งานซ่อมเสร็จ — การ์ดเสร็จ หรือช่างกดเสร็จ)
  //   payload { unitId, repairId, roomId, category } — ไม่มีชื่อ/เบอร์/ข้อความผู้เช่า (X8) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "dorm.repair.created", label: "เมื่อผู้เช่าหอแจ้งซ่อม" },
  { value: "dorm.repair.done", label: "เมื่องานซ่อมของหอเสร็จแล้ว" },
  // SVC D.12 ▸ หอพัก — ย้ายออก/คืนประกัน/ต่อสัญญา · ตัวยิง `dorm/moveout.ts` · `dorm/lease-change.ts` · payload id/ยอด ล้วน (X8) · เว็บฮุคได้จาก spread ◂
  { value: "dorm.moveout.settled", label: "เมื่อปิดเงินประกันผู้เช่าที่ย้ายออกแล้ว (หอพัก)" },
  { value: "dorm.deposit.refund_due", label: "เมื่อถึงกำหนดต้องคืนเงินประกันผู้เช่าที่ย้ายออก (เตือนวันละครั้ง)" },
  { value: "dorm.lease.renewed", label: "เมื่อต่อสัญญาเช่าหอพัก" },
  { value: "dorm.lease.ended", label: "เมื่อสัญญาเช่าหอพักสิ้นสุด (ย้ายออก · ย้ายห้อง · ต่อสัญญา)" },
  // CRM C3.2 ▸ โควตาถึงเกณฑ์ (80 % / 100 %) — ตัวยิง = `crm/quotas.ts#checkReached` (หลัง tx ของการรับเงิน COUNTED / การเข้า WON commit)
  //   key `crm.quota.reached#<systemId>:<ownerType>:<ownerId>:<periodKey>#<threshold>` (R-C.8 · ครั้งเดียวต่อเจ้าของ+งวด+เกณฑ์ ตลอดไป ·
  //   INSERT … ON CONFLICT DO NOTHING) · payload { quotaId, ownerType, ownerId, periodKey, threshold, pct } = id ล้วน (X8)
  //   🔴 consumer อยู่ใน `outbox-consumers.ts` (บล็อก C3.2 → notifyStaff เทมเพลต quota.progress) · เว็บฮุคได้จาก spread ใน
  //      `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "crm.quota.reached", label: "เมื่อโควตาของพนักงานหรือทีมถึง 80% หรือครบ 100% (CRM)" },
  // ◂ CRM C3.2
  // CRM C3.5 ▸ พอร์ทัลลูกค้าองค์กร — ตัวยิง `crm/portal.ts` · payload id ล้วน (X8):
  //   `crm.portal.viewed#<accessId>#<YYYY-MM-DD ไทย>` {companyId, contactId, accessId, day} (ครั้งแรกต่อวัน)
  //   `crm.portal.quote.responded#<docId>` {companyId, contactId, docId, action ACCEPT|REJECT} (tx เดียวกับบัญชี · คำตอบที่ชนะเท่านั้น)
  //   `crm.portal.request.created#<requestId>` {companyId, contactId, requestId, kind}
  //   🔴 consumer อยู่ที่ `outbox-consumers.ts` (บล็อก C3.5) · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "crm.portal.viewed", label: "เมื่อลูกค้าบริษัทเปิดดูพอร์ทัล (ครั้งแรกของวัน · CRM)" },
  { value: "crm.portal.quote.responded", label: "เมื่อลูกค้าบริษัทตอบรับหรือปฏิเสธใบเสนอราคาในพอร์ทัล (CRM)" },
  { value: "crm.portal.request.created", label: "เมื่อลูกค้าบริษัทส่งคำขอหรือแจ้งเรื่องผ่านพอร์ทัล (CRM)" },
  // ◂ CRM C3.5
  // SVC R0.5 ▸ ศูนย์เชื่อมต่อ — ตัวยิง `core/integrations/service.ts` (ใน tx เดียวกับการเปลี่ยนสถานะ · ครั้งเดียวต่อการเปลี่ยน) ·
  //   payload = { integrationId, kind, provider } พอดี (ไม่มีค่าลับ/ข้อความดิบ) · consumer no-op ใน `outbox-consumers.ts` ·
  //   เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "integration.connected", label: "เมื่อเชื่อมต่อผู้ให้บริการภายนอกสำเร็จ (ศูนย์เชื่อมต่อ)" },
  { value: "integration.failed", label: "เมื่อการเชื่อมต่อผู้ให้บริการภายนอกล้มติดกันจนหยุดใช้งาน (ศูนย์เชื่อมต่อ)" },
  // ◂ SVC R0.5
  // SVC R0.6 ▸ ตรวจสลิปกลาง — ตัวยิง `payment/slip-verify.ts` (tx เดียวกับการเขียนสลิป · ครั้งเดียวต่อสลิป/การตัดสิน) ·
  //   payload = { slipId, domain, refType, refId, amountSatang, status } พอดี (ไม่มีชื่อผู้โอน/รูป) · consumer no-op ใน `outbox-consumers.ts` ·
  //   เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "payment.slip.submitted", label: "เมื่อลูกค้าส่งสลิปโอนเงิน (ตรวจสลิป)" },
  { value: "payment.slip.approved", label: "เมื่อสลิปโอนเงินได้รับการอนุมัติ (อัตโนมัติหรือโดยพนักงาน)" },
  { value: "payment.slip.rejected", label: "เมื่อสลิปโอนเงินถูกปฏิเสธ (ซ้ำ หรือพนักงานไม่รับ)" },
  // ◂ SVC R0.6
  // SVC R0.3 ▸ ค่าตั้งแบบชั้นเปลี่ยน (payload ไม่มีค่า — มีแค่คีย์/ชั้น) ◂
  { value: "settings.changed", label: "เมื่อค่าตั้งของร้านหรือสาขาเปลี่ยน" },
  // SVC B.4 ▸ จองคิวโหมดแถวเดียว (CC §7) — ตัวยิง `booking/queue-line.ts` (walk-in · เช็กอิน · เริ่ม · เรียก/เสร็จของบัตร · ยกเลิก/เลื่อนฝั่งร้าน)
  //   และ `booking/planner-run.ts` (สาย) · ยิงใน tx เดียวกับ CAS ของงาน · payload ⊇ { appointmentId, unitId, staffId, kind, channel } (+ ticketId
  //   ของ queue.*) id ล้วน — ไม่มีชื่อ/เบอร์/อีเมล (X8) · consumer no-op ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts`
  //   (ห้ามประกาศซ้ำที่นั่น) · created/cancelled ของทางออนไลน์ = B.7
  { value: "booking.created", label: "เมื่อมีงานจองคิวใหม่ (walk-in รับบัตรคิว)" },
  { value: "booking.rescheduled", label: "เมื่อร้านเลื่อนนัด" },
  { value: "booking.cancelled", label: "เมื่อร้านยกเลิกนัดหรืองานคิว" },
  { value: "booking.checked_in", label: "เมื่อลูกค้าเช็กอินตามนัด (ได้บัตรคิว)" },
  { value: "booking.late", label: "เมื่อลูกค้ามาสายเลยเวลาผ่อนผัน" },
  { value: "booking.started", label: "เมื่อเริ่มให้บริการตามนัดหรือคิว" },
  { value: "queue.ticket.called", label: "เมื่อเรียกบัตรคิวของงานจองคิว" },
  { value: "queue.ticket.done", label: "เมื่อบัตรคิวของงานจองคิวเสร็จแล้ว" },
  // ◂ SVC B.4
  // SVC B.10 ▸ งานจองคิวรับเงินแล้ว (บิลจากคิวที่หน้าขาย หรือปุ่ม "รับเงินแล้ว" ของสาขาไม่มี POS) — ครั้งเดียวต่อนัด (คีย์ booking.paid#<นัด>) ·
  //   ตัวยิง `booking/finish.ts` · payload { appointmentId, unitId, staffId, kind, channel, saleId, amountSatang, via } id+เงินล้วน (X8) ·
  //   เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` ◂
  { value: "booking.paid", label: "เมื่องานจองคิวรับเงินแล้ว" },
  // SVC B.8 ▸ มัดจำจองคิว — ตัวยิง `booking/service.ts` (ผูกใบรับ · ริบ) + `booking/deposit.ts` (คืน) · payload id + ยอดล้วน (X8) ·
  //   consumer no-op ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "booking.deposit_paid", label: "เมื่อรับมัดจำนัดจองคิว (สลิปอนุมัติหรือร้านยืนยัน)" },
  { value: "booking.deposit_forfeited", label: "เมื่อร้านเก็บมัดจำนัดจองคิว (ไม่มาหรือยกเลิกช้า)" },
  { value: "booking.deposit_refunded", label: "เมื่อคืนมัดจำนัดจองคิว" },
  // ◂ SVC B.8
  // SVC H.3 ▸ จองโรงแรม V2 — ตัวยิง `hotel/booking.ts` (ใน tx เดียวกับสถานะ) · payload { tenantId, unitId, reservationId, groupId, code, status, source }
  //   id ล้วน (X8) · consumer no-op ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "hotel.booking.created", label: "เมื่อมีการจองห้องพักใหม่ (โรงแรม)" },
  { value: "hotel.booking.confirmed", label: "เมื่อยืนยันการจองห้องพัก (รับมัดจำแล้วหรือผู้จัดการอนุมัติ)" },
  { value: "hotel.booking.cancelled", label: "เมื่อยกเลิกการจองห้องพัก" },
  { value: "hotel.booking.hold_expired", label: "เมื่อหมดเวลาถือห้องรอมัดจำ (ยกเลิกอัตโนมัติ)" },
  { value: "hotel.booking.no_show", label: "เมื่อผู้เข้าพักไม่มาตามการจอง" },
  { value: "hotel.booking.changed", label: "เมื่อการจองห้องพักเปลี่ยน (ต่อคืน · ย่นคืน · ย้ายห้อง · เลื่อนวัน)" },
  { value: "hotel.booking.deposit_after_expiry", label: "เมื่อรับมัดจำหลังหมดเวลาถือห้องแต่ห้องเต็มแล้ว (คืนเงินอัตโนมัติ — พนักงานติดต่อลูกค้า)" },
  // ◂ SVC H.3
  // SVC H.8 ▸ หน้าจองเว็บโรงแรม — ตัวยิง `platform/hotel-web.ts` · payload id + สตางค์ล้วน (ไม่มีชื่อ/เบอร์/อีเมล/รหัสที่แขกกรอก · X8)
  //   consumer no-op ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "hotel.web.hold_created", label: "เมื่อลูกค้าจองห้องพักผ่านหน้าเว็บ (ถือห้องรอมัดจำ)" },
  { value: "hotel.web.deposit_paid", label: "เมื่อรับมัดจำการจองห้องพักจากหน้าเว็บ (สลิปอนุมัติแล้ว)" },
  { value: "hotel.web.slip_attached", label: "เมื่อลูกค้าแนบสลิปมัดจำห้องพักจากหน้าเว็บ (รอตรวจ)" },
  { value: "hotel.web.cancelled_by_guest", label: "เมื่อลูกค้ายกเลิกการจองห้องพักเองจากลิงก์การจอง" },
  { value: "hotel.web.lookup_failed", label: "เมื่อมีการค้นหาการจองห้องพักด้วยรหัสและอีเมลที่ไม่ตรง (หน้าเว็บ)" },
  { value: "hotel.web.slip_unapplied", label: "เมื่อสลิปมัดจำห้องพักอนุมัติแล้วแต่ลงเป็นมัดจำไม่ได้ (การจองยกเลิก/รับมัดจำทางอื่นแล้ว — คืนเงินอัตโนมัติ พนักงานติดต่อลูกค้า)" }, // SVC H.8 r3 ◂
  // ◂ SVC H.8
  // SVC H.4 ▸ เช็กอิน V2/ทะเบียนผู้พัก/ตม.30 — ตัวยิง `hotel/checkin.ts` · `guest.ts` · `tm30.ts` · payload id/จำนวนล้วน (X8) ·
  //   consumer no-op ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น)
  { value: "hotel.checked_in", label: "เมื่อผู้เข้าพักเช็กอิน (โรงแรม)" },
  { value: "hotel.guest.registered", label: "เมื่อลงทะเบียนผู้เข้าพัก (ร.ร.3)" },
  { value: "hotel.guest.id_revealed", label: "เมื่อพนักงานเปิดดูเลขบัตร/พาสปอร์ตเต็มของผู้เข้าพัก" },
  { value: "hotel.tm30.due", label: "เมื่อใกล้ครบหรือเลยกำหนดแจ้งที่พักคนต่างด้าว (ตม.30 ภายใน 24 ชม.)" },
  { value: "hotel.tm30.filed", label: "เมื่อบันทึกว่าแจ้ง ตม.30 แล้ว (มีเลขรับแจ้ง)" },
  { value: "hotel.guest.purged", label: "เมื่อระบบลบข้อมูลอ่อนไหวของผู้เข้าพักที่พ้นระยะเวลาเก็บ" },
  // ◂ SVC H.4
  // SVC H.5 ▸ บิลระหว่างพัก (folio) · เช็กเอาต์ POS ใบเดียว · เงินประกันห้อง — ตัวยิง hotel/folio.ts · checkout.ts · room-charge.ts (ใน tx เดียวกับการเขียน)
  //   payload { tenantId, unitId, reservationId, groupId?, folioId, saleId?, itemId?, amountSatang, type?, reason? } id + สตางค์ล้วน (X8) · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำที่ webhooks)
  { value: "hotel.folio.posted", label: "เมื่อลงรายการในบิลห้องพัก (ค่าห้อง · มินิบาร์ · บริการ · ลงห้องจาก POS)" },
  { value: "hotel.folio.voided", label: "เมื่อยกเลิกรายการในบิลห้องพัก" },
  { value: "hotel.folio.settled", label: "เมื่อปิดบิลห้องพักตอนเช็กเอาต์ (บิล POS ใบเดียว)" },
  { value: "hotel.folio.charge_unmatched", label: "เมื่อบิลร้านค้าที่จ่ายแบบลงห้องหาห้องไม่เจอ (รอพนักงานผูกห้อง)" },
  { value: "hotel.folio.posting_warn", label: "เมื่อปรับบัญชีบิลร้านที่ลงห้องไม่สำเร็จ (ให้ฝ่ายบัญชีตรวจ)" },
  { value: "hotel.security_deposit.taken", label: "เมื่อรับเงินประกันห้อง" },
  { value: "hotel.security_deposit.refunded", label: "เมื่อคืนเงินประกันห้อง" },
  { value: "hotel.security_deposit.forfeited", label: "เมื่อริบเงินประกันห้อง (ค่าเสียหาย)" },
  // ◂ SVC H.5
  // SVC H.10 ▸ ช่องทาง OTA (channel manager) — ตัวยิง hotel/channel/* · payload id/วัน/รหัสเหตุผลล้วน (ไม่มีชื่อ/เบอร์/อีเมลแขก)
  { value: "channel.ari.dirty", label: "เมื่อห้องว่าง/ราคาที่ต้องส่งช่องทาง OTA เปลี่ยน" },
  { value: "channel.ari.pushed", label: "เมื่อส่งราคา/ห้องว่างให้ช่องทาง OTA สำเร็จ" },
  { value: "channel.ari.failed", label: "เมื่อส่งราคา/ห้องว่างให้ช่องทาง OTA ไม่สำเร็จครบ 5 ครั้ง" },
  { value: "channel.reservation.received", label: "เมื่อได้รับการจองจากช่องทาง OTA" },
  { value: "channel.reservation.applied", label: "เมื่อการจองจากช่องทาง OTA ลงปฏิทินห้องแล้ว" },
  { value: "channel.reservation.needs_room", label: "เมื่อการจองจากช่องทาง OTA ต้องจัดห้อง (ห้องเต็ม)" },
  { value: "channel.reservation.rejected", label: "เมื่อปฏิเสธการจองจากช่องทาง OTA" },
  { value: "channel.reservation.cancelled", label: "เมื่อช่องทาง OTA แจ้งยกเลิกการจอง" },
  // ◂ SVC H.10
  // SVC H.6 ▸ แม่บ้าน — ตัวยิง hotel/housekeeping.ts (ใน tx เดียวกับ HotelHousekeepingLog) · payload { tenantId, unitId, roomId, from?, to?, byUserId?, reservationId?, items?, amountSatang?, action?, repairId?, blockId? } (X8)
  { value: "hotel.hk.changed", label: "เมื่อสถานะแม่บ้านของห้องเปลี่ยน (สกปรก · สะอาด · ตรวจแล้ว · ปิดซ่อม)" },
  { value: "hotel.hk.minibar_posted", label: "เมื่อแม่บ้านลงมินิบาร์เข้าบิลห้องแขก" },
  { value: "hotel.hk.minibar_unbilled", label: "เมื่อมีมินิบาร์ค้างเก็บ (แขกออกไปแล้ว — หน้าเคาน์เตอร์เลือกเรียกเก็บหรือยกให้)" },
  { value: "hotel.hk.defect", label: "เมื่อแม่บ้านแจ้งของเสีย/ของหาย (ปิดห้องซ่อม หรือ แจ้งช่าง)" },
  // ◂ SVC H.6
  // SVC H.7 ▸ ปิดวันโรงแรม — ตัวยิง hotel/night-audit.ts (ใน tx เดียวกับแถว HotelNightAudit) · payload { tenantId, unitId, auditId, businessDate, kpi? , byUserId? } (X8)
  { value: "hotel.audit.closed", label: "เมื่อปิดวันโรงแรม (night audit) เสร็จ" },
  { value: "hotel.audit.reopened", label: "เมื่อผู้จัดการเปิดวันที่ปิดแล้วของโรงแรมอีกครั้ง" },
  // ◂ SVC H.7
  // TRIPS T0.2 ▸ สินค้าทัวร์ — ตัวยิง trips/products.ts (ใน tx เดียวกับ CAS สถานะ) · payload { productId, unitId, productType, status } ล้วน · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำที่ webhooks)
  { value: "trips.product.published", label: "เมื่อเปิดขายสินค้าทัวร์" },
  { value: "trips.product.unpublished", label: "เมื่อปิดขายสินค้าทัวร์ (กลับเป็นร่าง)" },
  { value: "trips.product.archived", label: "เมื่อเก็บสินค้าทัวร์เข้าคลัง (เลิกขาย)" },
  // ◂ TRIPS T0.2
  // TRIPS T0.3 ▸ รอบทัวร์ — ตัวยิง `trips/departures.ts` (ใน tx เดียวกับการเขียน) · payload ตรง 6 คีย์ { departureId, productId, unitId, status, paxSold, minPax }
  //   ไม่มีข้อมูลบุคคล (X8) · consumer อยู่ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น) ◂
  { value: "trips.departure.created", label: "เมื่อสร้างรอบทัวร์" },
  { value: "trips.departure.status_changed", label: "เมื่อสถานะรอบเปลี่ยน" },
  { value: "trips.departure.below_min", label: "เมื่อรอบต่ำกว่าขั้นต่ำ ณ เวลาตัดสิน" },
  { value: "trips.departure.cancelled", label: "เมื่อยกเลิกรอบ" },
  { value: "trips.booking.cancel_choice_offered", label: "เมื่อร้านยกเลิกรอบแล้วเสนอทางเลือกให้การจอง" },
  { value: "trips.booking.cancel_choice_made", label: "เมื่อบันทึกทางเลือกของการจองในรอบที่ร้านยกเลิก" },
  { value: "trips.booking.paid_after_expiry", label: "เมื่อร้านรับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา" }, // TRIPS W1.4b ◂
  // ◂ TRIPS T0.3
  // TRIPS L1.2 ▸ ผังเรือ Liveaboard เผยแพร่เวอร์ชันใหม่ — ตัวยิง `trips/liveaboard/deckplan.ts` (tx เดียวกับการเผยแพร่) · payload { vesselId, versionId, effectiveFrom, unitId } (CC :916 · MN-15)
  //   ไม่มีข้อมูลบุคคล · consumer ใน `outbox-consumers.ts` · เว็บฮุคได้จาก spread ใน `webhooks/labels.ts` (ห้ามประกาศซ้ำที่นั่น) ◂
  { value: "trips.deckplan.published", label: "เมื่อเผยแพร่ผังเรือเวอร์ชันใหม่" },
  // ── T0.5 pricing ── TRIPS T0.5 ▸ ตัวยิง trips/prices.ts · trips/promo.ts · payload id/จำนวน/สตางค์ล้วน · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำที่ webhooks) ◂
  { value: "trips.price.changed", label: "เมื่อแก้ราคา/ฤดูกาล/กฎราคาทัวร์" },
  { value: "trips.promo.redeemed", label: "เมื่อใช้โค้ดส่วนลดทัวร์" },
  { value: "trips.promo.exhausted", label: "เมื่อโค้ดส่วนลดทัวร์ถูกใช้ครบ" },
  // ── /T0.5 pricing ──
  // ── T0.4 capacity ── TRIPS T0.4 ▸ ที่นั่งทัวร์ — ตัวยิง `trips/capacity.ts` · payload hold {holdId, departureId, qty, channel} · รายการรอ {waitlistId, departureId, holdId} ·
  //   การจอง {bookingId, unitId, departureId, status, channel, amountSatang (+agentAccountId)} — ไม่มีข้อมูลบุคคล (X8) · เว็บฮุคได้จาก spread ◂
  { value: "trips.hold.created", label: "เมื่อถือที่นั่ง" },
  { value: "trips.hold.expired", label: "เมื่อที่ถือหมดเวลา" },
  { value: "trips.waitlist.offered", label: "เมื่อเสนอที่ให้คนในรายการรอ" },
  { value: "trips.booking.expired", label: "เมื่อการจองหมดเวลา" },
  // ── /T0.4 capacity ──
  // ── T0.6 booking ── TRIPS T0.6 ▸ การจองทัวร์ — ตัวยิง `trips/booking.ts` ในธุรกรรมเดียวกับการเขียน · payload {bookingId, unitId, departureId, status, channel, amountSatang}
  //   (ไม่มีชื่อ/เบอร์/อีเมล/เลขจอง · X8) · เว็บฮุคได้จาก spread (ห้ามประกาศซ้ำที่ webhooks) ◂
  { value: "trips.booking.created", label: "เมื่อมีการจองทัวร์ใหม่" },
  { value: "trips.booking.confirmed", label: "เมื่อยืนยันการจองทัวร์" },
  { value: "trips.booking.cancelled", label: "เมื่อยกเลิกการจองทัวร์" },
  { value: "trips.booking.changed", label: "เมื่อแก้ไข/เลื่อนวันการจองทัวร์" },
  // ── /T0.6 booking ──
  // ── T0.7 money ── TRIPS T0.7 ▸ เงินฝั่ง trips — ตัวยิง `trips/money.ts` · `trips/refund.ts` · payload {dueId, bookingId, amountSatang, dueAt} /
  //   ชุดการจองของ T0.6 / {requestId, bookingId, amountSatang, choice} (ไม่มีข้อมูลบุคคล) · เว็บฮุคได้จาก spread ◂
  { value: "trips.payment.received", label: "เมื่อรับเงินการจองทัวร์" },
  { value: "trips.payment.due_soon", label: "เมื่องวดจ่ายทัวร์ใกล้ครบกำหนด" },
  { value: "trips.payment.overdue", label: "เมื่องวดจ่ายทัวร์เลยกำหนด" },
  { value: "trips.booking.part_paid", label: "เมื่อการจองทัวร์ชำระบางส่วน" },
  { value: "trips.booking.paid", label: "เมื่อการจองทัวร์ชำระครบ" },
  { value: "trips.booking.travelled", label: "เมื่อการจองทัวร์เดินทางแล้ว (ปิดทริป)" }, // TRIPS T1.5a2 ◂
  { value: "trips.refund.requested", label: "เมื่อมีคำขอคืนเงินทัวร์" },
  { value: "trips.refund.approved", label: "เมื่ออนุมัติคำขอคืนเงินทัวร์" },
  { value: "trips.refund.requoted", label: "เมื่อคำขอคืนเงินทัวร์ถูกคำนวณใหม่หลังอนุมัติ" },
  { value: "trips.refund.done", label: "เมื่อบันทึกการโอนคืนเงินทัวร์" },
  // ── /T0.7 money ──
  // ── T0.8 passengers ── TRIPS T0.8 ▸ ผู้เดินทาง — ตัวยิง trips/passengers.ts · trips/pdpa.ts · payload {bookingId, passengerId, kind} (ไม่มีข้อมูลบุคคล) · เว็บฮุคได้จาก spread ◂
  { value: "trips.passenger.form_completed", label: "เมื่อผู้เดินทางกรอกข้อมูลครบ" },
  { value: "trips.document.purged", label: "เมื่อลบเอกสาร/ข้อมูลส่วนบุคคลของผู้เดินทางตามกำหนด" },
  // ── /T0.8 passengers ──
  // TRIPS A1.2a ▸ ทะเบียนเอเจนซี่ — ตัวยิง `agency/accounts.ts` · payload { agentAccountId } (ไม่มีชื่อ/อีเมล) · เว็บฮุคได้จาก spread ◂
  { value: "agency.account.applied", label: "เมื่อเอเจนซี่สมัครหรือรอร้านอนุมัติ" },
  { value: "agency.account.approved", label: "เมื่อเอเจนซี่ได้รับอนุมัติ/เริ่มใช้งาน" },
  { value: "agency.account.suspended", label: "เมื่อระงับบัญชีเอเจนซี่" },
  { value: "agency.allotment.released", label: "เมื่อโควตาเอเจนซี่ที่ยังไม่ขายคืนเข้าที่ว่างรวม" }, // TRIPS A1.4a1 ▸ ตัวยิง trips/quota.ts · เว็บฮุคได้จาก spread ◂
  { value: "agency.request.created", label: "เมื่อเอเจนซี่ส่งคำขอจองที่ต้องให้ร้านอนุมัติ" }, // TRIPS A1.4a2 ▸ ตัวยิง trips/quota.ts · payload id + จำนวน ◂
  { value: "agency.request.decided", label: "เมื่อร้านอนุมัติ/ปฏิเสธ หรือเอเจนซี่ถอนคำขอจอง" },
  { value: "agency.request.expired", label: "เมื่อคำขอจองของเอเจนซี่หมดเวลาโดยร้านยังไม่ตอบ" },
  { value: "agency.credit.exceeded", label: "เมื่อเอเจนซี่ยืนยันการจองเกินวงเงินเครดิต (เตือนอย่างเดียว)" }, // TRIPS A1.5a3 ◂
];

// event code → ป้ายไทย (สำหรับ body แจ้งเตือน + รายการกติกา) — ไม่รู้จัก → คืน code เดิม
export const eventLabel = (event: string): string =>
  AUTOMATION_EVENTS.find((e) => e.value === event)?.label ?? event;

// action type → ป้ายไทย
export const ACTION_LABEL: Record<string, string> = {
  NOTIFY: "แจ้งเตือนในแอป",
  WEBHOOK: "ส่งเว็บฮุค",
};

export const actionLabel = (t: string): string => ACTION_LABEL[t] ?? t;
