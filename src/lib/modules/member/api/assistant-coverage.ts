// assistant-coverage.ts — สถานะของ "เลขา" (AI + MCP) ต่อคำสั่ง REST ระบบสมาชิกทุกตัว (AI-COVERAGE 20 ธ.ค.)
//
// กลไกเดียวกับบัญชี (ACC T7.1): ทุก op ใน `MEMBER_OPS` ต้อง (1) มี `tool` · (2) ผ่านเครื่องมืออื่น · (3) ไม่เปิด + เหตุผล
// ด่าน: fitness F13.19 (ไม่มี op ที่ยังไม่ตัดสิน) + F13.20 (ตาราง ledger/wo-notes/MEMBER-AI-coverage.md ไม่ stale) · ข้อสอบ qc-member-ai-coverage
// 🔴 กติกาถาวร: เพิ่ม op ใหม่ของระบบสมาชิก = ใส่ tool หรือเพิ่มเหตุผลที่นี่ในวันเดียวกัน
// 🔴 MCP = รายชื่อเครื่องมือของเลขาชุดเดียวกัน ⇒ สถานะที่นี่ = สถานะของ MCP ด้วย (คีย์ API ไม่เห็นเครื่องมือรุ่นแรกที่ไม่มี scope — LEGACY_MEMBER_TOOLS)

import type { CoverageConfig } from "@/lib/api/assistant-coverage";

export const MEMBER_NOT_EXPOSED_REASON_TH = {
  test: "คำสั่งทดสอบการเชื่อมต่อของผู้พัฒนา (ping) — ไม่มีข้อมูลธุรกิจ",
  public_lane: "เส้นสมัครสมาชิกสาธารณะ (OTP ไปที่เบอร์/อีเมลของลูกค้า) — ลูกค้าทำเองบนหน้าสมัคร ไม่ใช่งานของพนักงาน",
  customer_lane: "เส้นของลูกค้าเอง (โทเคนเซสชันของลูกค้า) — ทำในนามลูกค้าคนนั้นเท่านั้น เลขาของร้านไม่ถือโทเคนลูกค้า",
  credentials: "คีย์ API เป็นข้อมูลรับรองการเข้าระบบ — ออก/เพิกถอนบนหน้าผู้พัฒนาเท่านั้น",
  developer: "webhook ขาออกของผู้พัฒนา (URL ปลายทาง · ความลับที่ใช้เซ็น) — ตั้งบนหน้าผู้พัฒนาเท่านั้น",
  policy_text: "ข้อความนโยบายความเป็นส่วนตัว (เอกสารทางกฎหมาย) — เจ้าของร่างและประกาศเองบนหน้าความเป็นส่วนตัว",
  access: "สิทธิ์เห็นข้อมูลอ่อนไหว (ใครเห็นอะไร) — เจ้าของร้านตั้งเองบนจอ เลขาไม่แตะการควบคุมสิทธิ์",
  pdpa: "คำขอตาม PDPA (ส่งออกข้อมูลรายคน · ลบถาวร · บันทึกการเข้าถึง/รายการคำขอ) — ทำบนหน้าความเป็นส่วนตัวพร้อมหลักฐาน ไม่ผ่านเลขา",
  people_export: "ส่งออกรายชื่อสมาชิกเป็นไฟล์ (ข้อมูลส่วนบุคคลจำนวนมากออกนอกระบบ) — คนกดเองบนจอเท่านั้น",
  bulk_send: "ส่งแคมเปญจริงหาลูกค้าจำนวนมาก — คนกดส่งเองบนจอ (เลขาร่าง/ดูตัวอย่าง/ส่งทดสอบ/ยกเลิกได้)",
  dup_summary: "ซ้ำกับ member_summary (สรุปสมาชิกรายคนชุดเดียวกัน)",
  dup_report_csv: "ไฟล์ CSV ของรายงานชุดเดียวกับเครื่องมือ report_* ที่คืนเป็นข้อมูล — ไฟล์ดาวน์โหลดจากหน้ารายงาน",
  dup_source_report: "ซ้ำกับ member_source_report (สมัครตามแหล่งที่มาชุดเดียวกัน)",
  customer_only: "โอนแต้มระหว่างสมาชิกทำได้เฉพาะเจ้าของแต้มจากเซสชันลูกค้า + รหัสครั้งเดียว (op ปฏิเสธคีย์ร้านโดยเจตนา)",
  document_flow: "กลับรายการแต้มตามเอกสารต้นทางที่ถูกยกเลิก (บิล/การจอง) — ระบบต้นทางเรียกเองตอนยกเลิกเอกสาร",
  checkout: "ขั้นตอนตอนคิดเงิน (ตรวจ/ใช้/คืน voucher · ใช้กระเป๋าสิทธิ์) ผูกกับบิลที่กำลังเปิดอยู่ที่เครื่องขาย — เลขาคิดให้ดูได้ด้วย member_wallet_quote",
  dup_voucher_issue: "ออกโค้ดคูปองเฉพาะคนซ้ำกับ member_vouchers_issue (สิทธิ์เฉพาะคนผ่าน voucher ที่มีบันทึกเจ้าของ)",
  layout: "จัดลำดับ/ลบหมวด/แทนตัวเลือกทั้งชุดบนหน้าจัดฟอร์ม (ลากวาง) — งานจัดหน้าจอที่ต้องเห็นผลทันที",
  settings_blob: "ตั้งค่ารวมทั้งระบบในก้อนเดียว (ปนค่าบัตรกำนัลและรอบส่งรายงาน) — แต่ละเรื่องมีเครื่องมือของตัวเอง (review_settings_set · referral_program_set · notification_settings_set · member_point_settings_set)",
  await_skill: "รอขึ้นทะเบียนชื่อเครื่องมือในสกิลของเลขา (src/lib/ai/skills.ts เป็นของกลาง — คำขออยู่ที่ ledger/native-plan/REQUESTS.md) · REST ใช้ได้แล้ว · ได้รายชื่อเมื่อไรใส่ tool แล้วลบออกจากรายการนี้",
  await_m3_money: "รอ M3 (ชั้น 3: รับเงิน ออกบิล ลงบัญชี) — เปิดเป็นข้อเสนอที่คนยืนยันในแอปเมื่อกลไกประกาศชั้นความเสี่ยงของ session ฐานเสร็จ",
  await_m3: "รอ M3 (ชั้น 4: ลบ · สิทธิ์ · PDPA) — เปิดเป็นข้อเสนอที่คนมีสิทธิ์ยืนยันบนจอเมื่อกลไกประกาศชั้นความเสี่ยงของ session ฐานเสร็จ",
  beacon: "ตัวนับการเปิดลิงก์สมัคร (หน้าสมัครเรียกเอง) — ไม่ใช่คำสั่งของคน",
  // INTEGRATION (TAXOPT2 × AI-COVERAGE) ▸ เลนภาษีบัตรกำนัลตัดสินแล้ว: เปิดเป็นเครื่องมือ **เฉพาะ** ตั้งค่าบัตร (`member_giftcards_settings_set`) + การเลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT
  //   (`member_giftcards_prereg_vat`) — ทั้งคู่เป็นข้อเสนอให้คนยืนยันทุกครั้ง · การ์ดบอก ก่อน → หลัง ของทุกช่อง + คำเตือนเมื่อปิดลงบัญชี/ปิดใช้บัตร (TAXOPT2 REVIEW-FIX S6) · จำนวนบัตร/ข้อมูลตอนขาย (N4 · S2b) ·
  //   ไม่อยู่ในหมวดต้องห้ามของ F13.24 (คีย์ API · webhook · PDPA · ส่งออก · ส่งหลายคน · ทีม/สิทธิ์ · เงินเดือน) · op ที่เหลือของ giftcards.* (ใช้/เติม/โอน/ระงับ/รายการ) ยังไม่เปิดด้วยเหตุผลนี้ ◂
  giftcard_lane: "บัตรกำนัล (ขายแล้วถือเป็นเงินรับล่วงหน้า · ภาษีตอนขาย/ตอนใช้) — งานตัดยอด/เติม/โอน/ระงับบัตรทำที่หน้าจอหรือจุดขาย (มี PIN · เงินจริง) · ขาย/เช็กยอด + ตั้งค่าบัตร + การเลือกการคิด VAT ของบัตรที่ขายก่อนจด VAT มีเครื่องมือแล้ว (ข้อเสนอให้คนยืนยัน — เลนภาษีบัตรกำนัล TAXOPT2)",
} as const;
export type MemberNotExposedReason = keyof typeof MEMBER_NOT_EXPOSED_REASON_TH;

export const MEMBER_OPS_NOT_EXPOSED: Readonly<Record<string, MemberNotExposedReason>> = {
  ping: "test",
  "join.form": "public_lane",
  "join.start": "public_lane",
  "join.verify": "public_lane",
  "join.complete": "public_lane",
  "me.get": "customer_lane",
  "me.update": "customer_lane",
  "me.card": "customer_lane",
  "me.wallet": "customer_lane",
  "me.vouchers": "customer_lane",
  "me.stamps": "customer_lane",
  "me.giftcards": "customer_lane",
  "me.redeem": "customer_lane",
  "me.transfer": "customer_lane",
  "me.reviews.submit": "customer_lane",
  "me.referral": "customer_lane",
  "me.history": "customer_lane",
  "me.pushDevices.register": "customer_lane",
  "me.pushDevices.remove": "customer_lane",
  "apikeys.list": "credentials",
  "apikeys.create": "credentials",
  "apikeys.revoke": "credentials",
  "webhooks.list": "developer",
  "webhooks.create": "developer",
  "webhooks.update": "developer",
  "webhooks.delete": "developer",
  "webhooks.deliveries": "developer",
  "webhooks.test": "developer",
  "privacy.policies.list": "policy_text",
  "privacy.policies.create": "policy_text",
  "privacy.policies.publish": "policy_text",
  "privacy.sensitive.list": "access",
  "privacy.sensitive.set": "access",
  "privacy.hrPositions": "access",
  "privacy.accessLog": "pdpa",
  "privacy.requests.list": "pdpa",
  "privacy.export": "pdpa",
  "privacy.erase": "pdpa",
  "members.export": "people_export",
  "campaigns.send": "bulk_send",
  "members.brief": "dup_summary",
  "reports.export": "dup_report_csv",
  "reports.sources": "dup_source_report",
  "points.transfer": "customer_only",
  "points.reverse": "document_flow",
  "vouchers.validate": "checkout",
  "vouchers.redeem": "checkout",
  "vouchers.release": "checkout",
  "wallet.apply": "checkout",
  "coupons.issuePerMember": "dup_voucher_issue",
  "coupons.saveToWallet": "dup_voucher_issue",
  "tiers.reorder": "layout",
  "fields.reorder": "layout",
  "fields.sections.reorder": "layout",
  "fields.sections.delete": "layout",
  "fields.choices.replace": "layout",
  "settings.set": "settings_blob",
  "sources.touch": "beacon",
  // native M2a (23 ธ.ค.)
  "members.bulkSetTags": "await_skill",
  "members.views.list": "await_skill",
  "members.views.create": "await_skill",
  "members.views.delete": "await_skill",
  "members.joinLink": "await_skill",
  "points.ledger.shop": "await_skill",
  "journeys.duplicate": "await_skill",
  "journeys.dryRun": "await_skill",
  "reviews.draftReply": "await_skill",
  "reviews.unhide": "await_skill",
  "reviews.summary.refresh": "await_skill",
  "fields.restore": "await_skill",
  "fields.templates.preview": "await_skill",
  "points.rules.delete": "await_m3",
  "privacy.sensitive.reset": "await_m3",
  "privacy.autoErase.set": "await_m3",
  // native M2b (24 ธ.ค.)
  "plans.list": "await_skill",
  "plans.create": "await_skill",
  "plans.toggle": "await_skill",
  "subscriptions.list": "await_skill",
  "subscriptions.create": "await_m3_money",
  "subscriptions.cancel": "await_m3",
  "privacy.autoErase.get": "await_m3",
};

/**
 * op ที่เลขาทำผ่านเครื่องมือรุ่นแรก (เขียนมือใน `ai/tools.ts` · `ai/tools-coupon.ts`) — ทางเดียวต่อความสามารถ ไม่เปิดชื่อที่สอง
 * 🔴 เครื่องมือรุ่นแรก 8 ตัวใช้ได้เฉพาะเลขาในแอป (คีย์ API/MCP ไม่เห็น — LEGACY_MEMBER_TOOLS) · คีย์ใช้ member_points_credit แทนการปรับแต้ม
 */
export const MEMBER_OPS_VIA_TOOL: Readonly<Record<string, string>> = {
  "points.adjust": "point_adjust",
  "rewards.redemptions.list": "reward_list_redemptions",
  "coupons.list": "coupon_list",
  "coupons.create": "coupon_create",
  "coupons.validate": "coupon_validate",
};

export const MEMBER_COVERAGE: CoverageConfig = {
  reasons: MEMBER_NOT_EXPOSED_REASON_TH,
  notExposed: MEMBER_OPS_NOT_EXPOSED,
  via: MEMBER_OPS_VIA_TOOL,
  // บัตรกำนัล: เลนภาษีบัตรกำนัลเป็นเจ้าของการเปิดเครื่องมือ (ค่าตั้ง/vatTiming/การตัดสินรายใบ) — op ของมันที่ยังไม่มี tool ถือว่าตัดสินแล้ว
  prefixRules: [{ prefix: "giftcards.", reason: "giftcard_lane" }],
};
