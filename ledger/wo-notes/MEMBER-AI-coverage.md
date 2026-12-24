# ระบบสมาชิก — ความครอบคลุมของเลขา/MCP ต่อคำสั่ง REST (สร้างอัตโนมัติ)

> ไฟล์นี้สร้างจากทะเบียน `MEMBER_OPS` + `src/lib/modules/member/api/assistant-coverage.ts` ด้วย `pnpm exec tsx scripts/gen-module-ai-coverage.mts --write` — **ห้ามแก้มือ** (fitness F13.19/F13.20 · ข้อสอบ qc-member-ai-coverage)
> กติกาถาวร: op ใหม่ทุกตัวต้องมี `tool` · ผ่านเครื่องมืออื่น · หรือเหตุผลที่ไม่เปิด ในวันเดียวกับที่เพิ่ม op

## สรุป

- คำสั่งทั้งหมด **236**
- เปิดเป็นเครื่องมือของตัวเอง **144** — อ่าน 71 · เขียน (ข้อเสนอ) 68 · ยืนยันสองชั้น 5
- ใช้ผ่านเครื่องมืออื่น **5**
- ไม่เปิด (มีเหตุผล) **87** — test 1 · dup_summary 1 · await_skill 17 · people_export 1 · layout 5 · policy_text 3 · access 3 · await_m3 5 · pdpa 4 · beacon 1 · customer_only 1 · document_flow 1 · checkout 4 · dup_voucher_issue 2 · giftcard_lane 6 · await_m3_money 1 · bulk_send 1 · dup_source_report 1 · dup_report_csv 1 · settings_blob 1 · credentials 3 · developer 6 · public_lane 4 · customer_lane 14
- ยังไม่ตัดสิน **0**
- สกิล: `members` 64 · `members_loyalty` 21 · `members_offers` 16 · `members_marketing` 19 · `members_setup` 19 · `members_records` 13

## เหตุผลที่ไม่เปิด

- `test` — คำสั่งทดสอบการเชื่อมต่อของผู้พัฒนา (ping) — ไม่มีข้อมูลธุรกิจ
- `public_lane` — เส้นสมัครสมาชิกสาธารณะ (OTP ไปที่เบอร์/อีเมลของลูกค้า) — ลูกค้าทำเองบนหน้าสมัคร ไม่ใช่งานของพนักงาน
- `customer_lane` — เส้นของลูกค้าเอง (โทเคนเซสชันของลูกค้า) — ทำในนามลูกค้าคนนั้นเท่านั้น เลขาของร้านไม่ถือโทเคนลูกค้า
- `credentials` — คีย์ API เป็นข้อมูลรับรองการเข้าระบบ — ออก/เพิกถอนบนหน้าผู้พัฒนาเท่านั้น
- `developer` — webhook ขาออกของผู้พัฒนา (URL ปลายทาง · ความลับที่ใช้เซ็น) — ตั้งบนหน้าผู้พัฒนาเท่านั้น
- `policy_text` — ข้อความนโยบายความเป็นส่วนตัว (เอกสารทางกฎหมาย) — เจ้าของร่างและประกาศเองบนหน้าความเป็นส่วนตัว
- `access` — สิทธิ์เห็นข้อมูลอ่อนไหว (ใครเห็นอะไร) — เจ้าของร้านตั้งเองบนจอ เลขาไม่แตะการควบคุมสิทธิ์
- `pdpa` — คำขอตาม PDPA (ส่งออกข้อมูลรายคน · ลบถาวร · บันทึกการเข้าถึง/รายการคำขอ) — ทำบนหน้าความเป็นส่วนตัวพร้อมหลักฐาน ไม่ผ่านเลขา
- `people_export` — ส่งออกรายชื่อสมาชิกเป็นไฟล์ (ข้อมูลส่วนบุคคลจำนวนมากออกนอกระบบ) — คนกดเองบนจอเท่านั้น
- `bulk_send` — ส่งแคมเปญจริงหาลูกค้าจำนวนมาก — คนกดส่งเองบนจอ (เลขาร่าง/ดูตัวอย่าง/ส่งทดสอบ/ยกเลิกได้)
- `dup_summary` — ซ้ำกับ member_summary (สรุปสมาชิกรายคนชุดเดียวกัน)
- `dup_report_csv` — ไฟล์ CSV ของรายงานชุดเดียวกับเครื่องมือ report_* ที่คืนเป็นข้อมูล — ไฟล์ดาวน์โหลดจากหน้ารายงาน
- `dup_source_report` — ซ้ำกับ member_source_report (สมัครตามแหล่งที่มาชุดเดียวกัน)
- `customer_only` — โอนแต้มระหว่างสมาชิกทำได้เฉพาะเจ้าของแต้มจากเซสชันลูกค้า + รหัสครั้งเดียว (op ปฏิเสธคีย์ร้านโดยเจตนา)
- `document_flow` — กลับรายการแต้มตามเอกสารต้นทางที่ถูกยกเลิก (บิล/การจอง) — ระบบต้นทางเรียกเองตอนยกเลิกเอกสาร
- `checkout` — ขั้นตอนตอนคิดเงิน (ตรวจ/ใช้/คืน voucher · ใช้กระเป๋าสิทธิ์) ผูกกับบิลที่กำลังเปิดอยู่ที่เครื่องขาย — เลขาคิดให้ดูได้ด้วย member_wallet_quote
- `dup_voucher_issue` — ออกโค้ดคูปองเฉพาะคนซ้ำกับ member_vouchers_issue (สิทธิ์เฉพาะคนผ่าน voucher ที่มีบันทึกเจ้าของ)
- `layout` — จัดลำดับ/ลบหมวด/แทนตัวเลือกทั้งชุดบนหน้าจัดฟอร์ม (ลากวาง) — งานจัดหน้าจอที่ต้องเห็นผลทันที
- `settings_blob` — ตั้งค่ารวมทั้งระบบในก้อนเดียว (ปนค่าบัตรกำนัลและรอบส่งรายงาน) — แต่ละเรื่องมีเครื่องมือของตัวเอง (review_settings_set · referral_program_set · notification_settings_set · member_point_settings_set)
- `await_skill` — รอขึ้นทะเบียนชื่อเครื่องมือในสกิลของเลขา (src/lib/ai/skills.ts เป็นของกลาง — คำขออยู่ที่ ledger/native-plan/REQUESTS.md) · REST ใช้ได้แล้ว · ได้รายชื่อเมื่อไรใส่ tool แล้วลบออกจากรายการนี้
- `await_m3_money` — รอ M3 (ชั้น 3: รับเงิน ออกบิล ลงบัญชี) — เปิดเป็นข้อเสนอที่คนยืนยันในแอปเมื่อกลไกประกาศชั้นความเสี่ยงของ session ฐานเสร็จ
- `await_m3` — รอ M3 (ชั้น 4: ลบ · สิทธิ์ · PDPA) — เปิดเป็นข้อเสนอที่คนมีสิทธิ์ยืนยันบนจอเมื่อกลไกประกาศชั้นความเสี่ยงของ session ฐานเสร็จ
- `beacon` — ตัวนับการเปิดลิงก์สมัคร (หน้าสมัครเรียกเอง) — ไม่ใช่คำสั่งของคน
- `giftcard_lane` — บัตรกำนัล (ขายแล้วถือเป็นเงินรับล่วงหน้า · ภาษีตอนขาย/ตอนใช้) — งานตัดยอด/เติม/โอน/ระงับบัตรทำที่หน้าจอหรือจุดขาย (มี PIN · เงินจริง) · ขาย/เช็กยอด + ตั้งค่าบัตร + การเลือกการคิด VAT ของบัตรที่ขายก่อนจด VAT มีเครื่องมือแล้ว (ข้อเสนอให้คนยืนยัน — เลนภาษีบัตรกำนัล TAXOPT2)
- op ที่ขึ้นต้น `giftcards.` และยังไม่มี tool → `giftcard_lane`

## ตาราง

| op | method path | ชนิด | สถานะของเลขา |
|---|---|---|---|
| `ping` | GET `/ping` | read | ไม่เปิด · `test` |
| `channels.list` | GET `/channels` | read | `member_channels` (members) · อ่าน — ทำทันที |
| `members.list` | GET `/members` | read | `member_list` (members) · อ่าน — ทำทันที |
| `members.search` | GET `/members/search` | read | `member_search` (members) · อ่าน — ทำทันที |
| `members.brief` | GET `/members/brief` | read | ไม่เปิด · `dup_summary` |
| `members.get` | GET `/members/{id}` | read | `member_get` (members) · อ่าน — ทำทันที |
| `members.activity` | GET `/members/{id}/activity` | read | `member_activity` (members) · อ่าน — ทำทันที |
| `members.identities.list` | GET `/members/{id}/identities` | read | `member_identities` (members_records) · อ่าน — ทำทันที |
| `members.duplicates.list` | GET `/members/duplicates` | read | `member_duplicates` (members) · อ่าน — ทำทันที |
| `members.duplicates.compare` | GET `/members/duplicates/{pairId}` | read | `member_duplicate_compare` (members_records) · อ่าน — ทำทันที |
| `members.create` | POST `/members` | write | `member_register` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.update` | PATCH `/members/{id}` | write | `member_update` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.setStatus` | PUT `/members/{id}/status` | write | `member_set_status` (members_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.setTags` | PUT `/members/{id}/tags` | write | `member_set_tags` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.bulkSetTags` | POST `/members/tags` | write | ไม่เปิด · `await_skill` |
| `members.views.list` | GET `/members/views` | read | ไม่เปิด · `await_skill` |
| `members.views.create` | POST `/members/views` | write | ไม่เปิด · `await_skill` |
| `members.views.delete` | DELETE `/members/views/{id}` | write | ไม่เปิด · `await_skill` |
| `members.joinLink` | GET `/members/join-link` | read | ไม่เปิด · `await_skill` |
| `members.setOwner` | PUT `/members/{id}/owner` | write | `member_set_owner` (members_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.duplicates.dismiss` | POST `/members/duplicates/{pairId}/dismiss` | write | `member_duplicate_dismiss` (members_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.identities.link` | POST `/members/{id}/identities` | write | `member_link_identity` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.identities.unlink` | DELETE `/members/{id}/identities/{identityId}` | write | `member_unlink_identity` (members_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.resolve` | POST `/members/resolve` | write | `member_resolve` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.import.start` | POST `/members/import` | write | `member_import_preview` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `members.import.status` | GET `/members/import/{jobId}` | read | `member_import_status` (members_records) · อ่าน — ทำทันที |
| `members.export` | POST `/members/export` | write | ไม่เปิด · `people_export` |
| `members.merge` | POST `/members/{id}/merge` | danger | `member_merge` (members) · ยืนยันสองชั้น |
| `fields.layout` | GET `/fields/layout` | read | `member_field_layout` (members) · อ่าน — ทำทันที |
| `fields.sections.create` | POST `/fields/sections` | write | `member_field_section_create` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `fields.sections.update` | PATCH `/fields/sections/{id}` | write | `member_field_section_update` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `fields.sections.reorder` | PUT `/fields/sections/order` | write | ไม่เปิด · `layout` |
| `fields.sections.delete` | DELETE `/fields/sections/{id}` | write | ไม่เปิด · `layout` |
| `fields.create` | POST `/fields` | write | `member_field_create` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `fields.update` | PATCH `/fields/{id}` | write | `member_field_update` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `fields.reorder` | PUT `/fields/order` | write | ไม่เปิด · `layout` |
| `fields.archive` | POST `/fields/{id}/archive` | write | `member_field_archive` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `fields.restore` | POST `/fields/{id}/restore` | write | ไม่เปิด · `await_skill` |
| `fields.choices.replace` | POST `/fields/{id}/choices/replace` | write | ไม่เปิด · `layout` |
| `fields.templates.preview` | GET `/fields/templates/{key}/preview` | read | ไม่เปิด · `await_skill` |
| `fields.templates.apply` | POST `/fields/templates/{key}/apply` | write | `member_field_template_apply` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `consents.get` | GET `/members/{id}/consents` | read | `member_consents` (members_records) · อ่าน — ทำทันที |
| `consents.set` | PUT `/members/{id}/consents` | write | `member_consent_set` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `privacy.policies.list` | GET `/privacy/policies` | read | ไม่เปิด · `policy_text` |
| `privacy.policies.create` | POST `/privacy/policies` | write | ไม่เปิด · `policy_text` |
| `privacy.policies.publish` | POST `/privacy/policies/{version}/publish` | write | ไม่เปิด · `policy_text` |
| `privacy.sensitive.list` | GET `/privacy/sensitive` | read | ไม่เปิด · `access` |
| `privacy.sensitive.set` | PUT `/privacy/sensitive` | write | ไม่เปิด · `access` |
| `privacy.sensitive.reset` | DELETE `/privacy/sensitive/{id}` | danger | ไม่เปิด · `await_m3` |
| `privacy.hrPositions` | GET `/privacy/hr-positions` | read | ไม่เปิด · `access` |
| `privacy.accessLog` | GET `/privacy/access-log` | read | ไม่เปิด · `pdpa` |
| `privacy.requests.list` | GET `/privacy/requests` | read | ไม่เปิด · `pdpa` |
| `privacy.export` | POST `/members/{id}/privacy/export` | write | ไม่เปิด · `pdpa` |
| `privacy.erase` | POST `/members/{id}/privacy/erase` | danger | ไม่เปิด · `pdpa` |
| `privacy.autoErase.get` | GET `/privacy/auto-erase` | read | ไม่เปิด · `await_m3` |
| `privacy.autoErase.set` | PUT `/privacy/auto-erase` | danger | ไม่เปิด · `await_m3` |
| `sources.links.list` | GET `/sources/links` | read | `member_source_links` (members_setup) · อ่าน — ทำทันที |
| `sources.links.create` | POST `/sources/links` | write | `member_source_link_create` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `sources.links.update` | PATCH `/sources/links/{id}` | write | `member_source_link_update` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `sources.links.toggle` | PUT `/sources/links/{id}/active` | write | `member_source_link_toggle` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `sources.report` | GET `/sources/report` | read | `member_source_report` (members) · อ่าน — ทำทันที |
| `sources.touch` | POST `/members/{id}/touch` | write | ไม่เปิด · `beacon` |
| `tiers.list` | GET `/tiers` | read | `member_tier_list` (members) · อ่าน — ทำทันที |
| `tiers.create` | POST `/tiers` | write | `member_tier_create` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `tiers.update` | PATCH `/tiers/{id}` | write | `member_tier_update` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `tiers.reorder` | PUT `/tiers/order` | write | ไม่เปิด · `layout` |
| `tiers.archive` | POST `/tiers/{id}/archive` | write | `member_tier_archive` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `tiers.benefits.set` | PUT `/tiers/{id}/benefits` | write | `member_tier_benefits_set` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `tiers.rules.get` | GET `/tiers/{id}/rules` | read | `member_tier_rules` (members_offers) · อ่าน — ทำทันที |
| `tiers.rules.set` | PUT `/tiers/{id}/rules` | write | `member_tier_rules_set` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `tiers.rules.dryRun` | POST `/tiers/rules/dry-run` | read | `member_tier_simulate` (members) · อ่าน — ทำทันที |
| `tiers.evaluate` | GET `/members/{id}/tier` | read | `member_tier_status` (members) · อ่าน — ทำทันที |
| `tiers.setManual` | POST `/members/{id}/tier` | danger | `member_tier_set_manual` (members) · ยืนยันสองชั้น |
| `tiers.history` | GET `/members/{id}/tier/history` | read | `member_tier_history` (members) · อ่าน — ทำทันที |
| `tiers.reviewNow` | POST `/tiers/review` | write | `member_tier_review_now` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `points.balance` | GET `/members/{id}/points` | read | `member_points_balance` (members) · อ่าน — ทำทันที |
| `points.ledger` | GET `/members/{id}/points/ledger` | read | `member_points_ledger` (members_loyalty) · อ่าน — ทำทันที |
| `points.ledger.shop` | GET `/points/ledger` | read | ไม่เปิด · `await_skill` |
| `points.quoteEarn` | POST `/points/quote-earn` | read | `member_points_quote_earn` (members_loyalty) · อ่าน — ทำทันที |
| `points.quoteBurn` | POST `/points/quote-burn` | read | `member_points_quote_burn` (members_loyalty) · อ่าน — ทำทันที |
| `points.credit` | POST `/members/{id}/points/credit` | write | `member_points_credit` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `points.adjust` | POST `/members/{id}/points/adjust` | danger | ผ่าน `point_adjust` |
| `points.transfer` | POST `/members/{id}/points/transfer` | write | ไม่เปิด · `customer_only` |
| `points.reverse` | POST `/points/reverse` | write | ไม่เปิด · `document_flow` |
| `points.expiring` | GET `/points/expiring` | read | `member_points_expiring` (members_loyalty) · อ่าน — ทำทันที |
| `points.rules.list` | GET `/points/rules` | read | `member_point_rules` (members_loyalty) · อ่าน — ทำทันที |
| `points.rules.upsert` | POST `/points/rules` | write | `member_point_rule_save` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `points.rules.toggle` | POST `/points/rules/{id}/toggle` | write | `member_point_rule_toggle` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `points.rules.delete` | DELETE `/points/rules/{id}` | danger | ไม่เปิด · `await_m3` |
| `points.settings.get` | GET `/points/settings` | read | `member_point_settings` (members_loyalty) · อ่าน — ทำทันที |
| `points.settings.set` | PUT `/points/settings` | write | `member_point_settings_set` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stamps.cards.list` | GET `/stamps/cards` | read | `member_stamp_cards` (members) · อ่าน — ทำทันที |
| `stamps.cards.create` | POST `/stamps/cards` | write | `member_stamp_card_create` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stamps.cards.update` | PATCH `/stamps/cards/{id}` | write | `member_stamp_card_update` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stamps.cards.toggle` | POST `/stamps/cards/{id}/toggle` | write | `member_stamp_card_toggle` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stamps.progress` | GET `/members/{id}/stamps` | read | `member_stamp_progress` (members_loyalty) · อ่าน — ทำทันที |
| `stamps.add` | POST `/members/{id}/stamps` | write | `member_stamps_add` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stamps.void` | POST `/stamps/events/{id}/void` | write | `member_stamp_void` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stamps.stats` | GET `/stamps/cards/{id}/stats` | read | `member_stamp_stats` (members_loyalty) · อ่าน — ทำทันที |
| `rewards.list` | GET `/rewards` | read | `member_rewards_list` (members) · อ่าน — ทำทันที |
| `rewards.create` | POST `/rewards` | write | `member_reward_create` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `rewards.update` | PATCH `/rewards/{id}` | write | `member_reward_update` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `rewards.toggle` | POST `/rewards/{id}/toggle` | write | `member_reward_toggle` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `rewards.redeem` | POST `/members/{id}/rewards/redeem` | write | `member_rewards_redeem` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `rewards.redemptions.list` | GET `/rewards/redemptions` | read | ผ่าน `reward_list_redemptions` |
| `rewards.redemptions.lookup` | GET `/rewards/redemptions/lookup` | read | `member_reward_lookup` (members_loyalty) · อ่าน — ทำทันที |
| `rewards.fulfil` | POST `/rewards/redemptions/{id}/fulfil` | write | `member_reward_fulfil` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `rewards.cancel` | POST `/rewards/redemptions/{id}/cancel` | write | `member_reward_cancel` (members_loyalty) · เขียน — ข้อเสนอให้คนยืนยัน |
| `wallet.get` | GET `/members/{id}/wallet` | read | `member_wallet` (members) · อ่าน — ทำทันที |
| `wallet.quote` | POST `/members/{id}/wallet/quote` | read | `member_wallet_quote` (members) · อ่าน — ทำทันที |
| `wallet.apply` | POST `/members/{id}/wallet/apply` | write | ไม่เปิด · `checkout` |
| `vouchers.templates.list` | GET `/vouchers/templates` | read | `member_voucher_templates` (members_offers) · อ่าน — ทำทันที |
| `vouchers.templates.create` | POST `/vouchers/templates` | write | `member_voucher_template_create` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `vouchers.templates.update` | PATCH `/vouchers/templates/{id}` | write | `member_voucher_template_update` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `vouchers.templates.toggle` | POST `/vouchers/templates/{id}/toggle` | write | `member_voucher_template_toggle` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `vouchers.list` | GET `/vouchers` | read | `member_vouchers_list` (members_offers) · อ่าน — ทำทันที |
| `vouchers.forMember` | GET `/members/{id}/vouchers` | read | `member_vouchers_of_member` (members_offers) · อ่าน — ทำทันที |
| `vouchers.issue` | POST `/vouchers` | write | `member_vouchers_issue` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `vouchers.validate` | POST `/vouchers/validate` | read | ไม่เปิด · `checkout` |
| `vouchers.redeem` | POST `/vouchers/{id}/redeem` | write | ไม่เปิด · `checkout` |
| `vouchers.release` | POST `/vouchers/{id}/release` | write | ไม่เปิด · `checkout` |
| `vouchers.cancel` | POST `/vouchers/{id}/cancel` | write | `member_voucher_cancel` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `coupons.list` | GET `/coupons` | read | ผ่าน `coupon_list` |
| `coupons.create` | POST `/coupons` | write | ผ่าน `coupon_create` |
| `coupons.update` | PATCH `/coupons/{id}` | write | `member_coupon_update` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `coupons.toggle` | POST `/coupons/{id}/toggle` | write | `member_coupon_toggle` (members_offers) · เขียน — ข้อเสนอให้คนยืนยัน |
| `coupons.validate` | POST `/coupons/validate` | read | ผ่าน `coupon_validate` |
| `coupons.issuePerMember` | POST `/coupons/{id}/per-member` | write | ไม่เปิด · `dup_voucher_issue` |
| `coupons.saveToWallet` | POST `/members/{id}/coupons` | write | ไม่เปิด · `dup_voucher_issue` |
| `giftcards.list` | GET `/giftcards` | read | ไม่เปิด · `giftcard_lane` |
| `giftcards.sell` | POST `/giftcards` | write | `member_giftcards_sell` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `giftcards.balance` | GET `/giftcards/{number}/balance` | read | `member_giftcard_balance` (members) · อ่าน — ทำทันที |
| `giftcards.use` | POST `/giftcards/{number}/use` | write | ไม่เปิด · `giftcard_lane` |
| `giftcards.reload` | POST `/giftcards/{number}/reload` | write | ไม่เปิด · `giftcard_lane` |
| `giftcards.transfer` | POST `/giftcards/{number}/transfer` | write | ไม่เปิด · `giftcard_lane` |
| `giftcards.suspend` | POST `/giftcards/{number}/suspend` | write | ไม่เปิด · `giftcard_lane` |
| `giftcards.settings.get` | GET `/giftcards/settings` | read | ไม่เปิด · `giftcard_lane` |
| `giftcards.settings.set` | PUT `/giftcards/settings` | write | `member_giftcards_settings_set` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `giftcards.preRegVat` | POST `/giftcards/pre-registration-vat` | write | `member_giftcards_prereg_vat` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `plans.list` | GET `/plans` | read | ไม่เปิด · `await_skill` |
| `plans.create` | POST `/plans` | write | ไม่เปิด · `await_skill` |
| `plans.toggle` | POST `/plans/{id}/toggle` | write | ไม่เปิด · `await_skill` |
| `subscriptions.list` | GET `/subscriptions` | read | ไม่เปิด · `await_skill` |
| `subscriptions.create` | POST `/members/{id}/subscriptions` | write | ไม่เปิด · `await_m3_money` |
| `subscriptions.cancel` | POST `/subscriptions/{id}/cancel` | danger | ไม่เปิด · `await_m3` |
| `members.summary` | GET `/members/{id}/summary` | read | `member_summary` (members) · อ่าน — ทำทันที |
| `members.recommendOffer` | GET `/members/{id}/recommend-offer` | read | `member_recommend_offer` (members) · อ่าน — ทำทันที |
| `members.history` | GET `/members/{id}/history` | read | `member_history` (members) · อ่าน — ทำทันที |
| `segments.fields` | GET `/segments/fields` | read | `segment_fields` (members_marketing) · อ่าน — ทำทันที |
| `segments.list` | GET `/segments` | read | `segment_list` (members) · อ่าน — ทำทันที |
| `segments.get` | GET `/segments/{id}` | read | `segment_get` (members_marketing) · อ่าน — ทำทันที |
| `segments.create` | POST `/segments` | write | `segment_save` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `segments.update` | PATCH `/segments/{id}` | write | `segment_update` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `segments.delete` | DELETE `/segments/{id}` | danger | `segment_delete` (members_marketing) · ยืนยันสองชั้น |
| `segments.count` | POST `/segments/count` | read | `segment_count` (members) · อ่าน — ทำทันที |
| `segments.members` | GET `/segments/{id}/members` | read | `segment_members` (members_marketing) · อ่าน — ทำทันที |
| `campaigns.list` | GET `/campaigns` | read | `campaign_list` (members) · อ่าน — ทำทันที |
| `campaigns.get` | GET `/campaigns/{id}` | read | `campaign_get` (members_marketing) · อ่าน — ทำทันที |
| `campaigns.create` | POST `/campaigns` | write | `campaign_draft_message` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `campaigns.update` | PATCH `/campaigns/{id}` | write | `campaign_update` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `campaigns.preview` | POST `/campaigns/{id}/preview` | read | `campaign_preview` (members_marketing) · อ่าน — ทำทันที |
| `campaigns.testSend` | POST `/campaigns/{id}/test` | write | `campaign_test_send` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `campaigns.send` | POST `/campaigns/{id}/send` | danger | ไม่เปิด · `bulk_send` |
| `campaigns.cancel` | POST `/campaigns/{id}/cancel` | write | `campaign_cancel` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `campaigns.stats` | GET `/campaigns/{id}/stats` | read | `campaign_stats` (members) · อ่าน — ทำทันที |
| `journeys.list` | GET `/journeys` | read | `journey_list` (members) · อ่าน — ทำทันที |
| `journeys.presets` | GET `/journeys/presets` | read | `journey_presets` (members) · อ่าน — ทำทันที |
| `journeys.get` | GET `/journeys/{id}` | read | `journey_get` (members_marketing) · อ่าน — ทำทันที |
| `journeys.create` | POST `/journeys` | write | `journey_create` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `journeys.update` | PATCH `/journeys/{id}` | write | `journey_update` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `journeys.toggle` | POST `/journeys/{id}/toggle` | write | `journey_toggle` (members_marketing) · ยืนยันสองชั้น |
| `journeys.duplicate` | POST `/journeys/{id}/duplicate` | write | ไม่เปิด · `await_skill` |
| `journeys.dryRun` | POST `/journeys/dry-run` | read | ไม่เปิด · `await_skill` |
| `journeys.stats` | GET `/journeys/{id}/stats` | read | `journey_stats` (members) · อ่าน — ทำทันที |
| `journeys.runs` | GET `/journeys/{id}/runs` | read | `journey_runs` (members_marketing) · อ่าน — ทำทันที |
| `reviews.list` | GET `/reviews` | read | `review_list` (members) · อ่าน — ทำทันที |
| `reviews.summary` | GET `/reviews/summary` | read | `review_summary` (members) · อ่าน — ทำทันที |
| `reviews.summary.refresh` | POST `/reviews/summary/refresh` | write | ไม่เปิด · `await_skill` |
| `reviews.stats` | GET `/reviews/stats` | read | `review_stats` (members) · อ่าน — ทำทันที |
| `reviews.settings.get` | GET `/reviews/settings` | read | `review_settings` (members_setup) · อ่าน — ทำทันที |
| `reviews.settings.set` | PUT `/reviews/settings` | write | `review_settings_set` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `reviews.get` | GET `/reviews/{id}` | read | `review_get` (members_setup) · อ่าน — ทำทันที |
| `reviews.request` | POST `/members/{id}/reviews/request` | write | `review_request` (members_setup) · ยืนยันสองชั้น |
| `reviews.draftReply` | POST `/reviews/{id}/draft-reply` | write | ไม่เปิด · `await_skill` |
| `reviews.reply` | POST `/reviews/{id}/reply` | write | `review_reply` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `reviews.hide` | POST `/reviews/{id}/hide` | write | `review_hide` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `reviews.unhide` | POST `/reviews/{id}/unhide` | write | ไม่เปิด · `await_skill` |
| `reviews.escalate` | POST `/reviews/{id}/escalate` | write | `review_escalate` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `referrals.program.get` | GET `/referrals/program` | read | `referral_program` (members_marketing) · อ่าน — ทำทันที |
| `referrals.program.set` | PUT `/referrals/program` | write | `referral_program_set` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `referrals.list` | GET `/referrals` | read | `referral_list` (members_marketing) · อ่าน — ทำทันที |
| `referrals.leaderboard` | GET `/referrals/leaderboard` | read | `referral_leaderboard` (members) · อ่าน — ทำทันที |
| `referrals.stats` | GET `/referrals/stats` | read | `referral_stats` (members) · อ่าน — ทำทันที |
| `referrals.reject` | POST `/referrals/{id}/reject` | write | `referral_reject` (members_marketing) · เขียน — ข้อเสนอให้คนยืนยัน |
| `notifications.templates.list` | GET `/notifications/templates` | read | `notification_templates` (members_setup) · อ่าน — ทำทันที |
| `notifications.templates.set` | PUT `/notifications/templates/{key}` | write | `notification_template_set` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `notifications.settings.set` | PUT `/notifications/settings` | write | `notification_settings_set` (members_setup) · เขียน — ข้อเสนอให้คนยืนยัน |
| `notifications.stats` | GET `/notifications/stats` | read | `notification_stats` (members_setup) · อ่าน — ทำทันที |
| `notifications.testSend` | POST `/notifications/templates/{key}/test` | write | `notification_test_send` (members) · เขียน — ข้อเสนอให้คนยืนยัน |
| `reports.overview` | GET `/reports/overview` | read | `report_overview` (members) · อ่าน — ทำทันที |
| `reports.rfm` | GET `/reports/rfm` | read | `report_rfm` (members) · อ่าน — ทำทันที |
| `reports.tiers` | GET `/reports/tiers` | read | `report_tiers` (members_records) · อ่าน — ทำทันที |
| `reports.points` | GET `/reports/points` | read | `report_points` (members_records) · อ่าน — ทำทันที |
| `reports.promotions` | GET `/reports/promotions` | read | `report_promotions` (members_records) · อ่าน — ทำทันที |
| `reports.sources` | GET `/reports/sources` | read | ไม่เปิด · `dup_source_report` |
| `reports.cohort` | GET `/reports/cohort` | read | `report_cohort` (members_records) · อ่าน — ทำทันที |
| `reports.export` | GET `/reports/{tab}/csv` | read | ไม่เปิด · `dup_report_csv` |
| `settings.get` | GET `/settings` | read | `member_settings` (members_records) · อ่าน — ทำทันที |
| `settings.set` | PUT `/settings` | write | ไม่เปิด · `settings_blob` |
| `apikeys.list` | GET `/api-keys` | read | ไม่เปิด · `credentials` |
| `apikeys.create` | POST `/api-keys` | write | ไม่เปิด · `credentials` |
| `apikeys.revoke` | DELETE `/api-keys/{id}` | danger | ไม่เปิด · `credentials` |
| `webhooks.list` | GET `/webhooks` | read | ไม่เปิด · `developer` |
| `webhooks.create` | POST `/webhooks` | write | ไม่เปิด · `developer` |
| `webhooks.update` | PATCH `/webhooks/{id}` | write | ไม่เปิด · `developer` |
| `webhooks.delete` | DELETE `/webhooks/{id}` | danger | ไม่เปิด · `developer` |
| `webhooks.deliveries` | GET `/webhooks/{id}/deliveries` | read | ไม่เปิด · `developer` |
| `webhooks.test` | POST `/webhooks/{id}/test` | write | ไม่เปิด · `developer` |
| `join.form` | GET `/join/{tenantSlug}/form` | read | ไม่เปิด · `public_lane` |
| `join.start` | POST `/join/{tenantSlug}/start` | write | ไม่เปิด · `public_lane` |
| `join.verify` | POST `/join/{tenantSlug}/verify` | write | ไม่เปิด · `public_lane` |
| `join.complete` | POST `/join/{tenantSlug}/complete` | write | ไม่เปิด · `public_lane` |
| `me.get` | GET `/me` | read | ไม่เปิด · `customer_lane` |
| `me.update` | PATCH `/me` | write | ไม่เปิด · `customer_lane` |
| `me.card` | GET `/me/card` | read | ไม่เปิด · `customer_lane` |
| `me.wallet` | GET `/me/wallet` | read | ไม่เปิด · `customer_lane` |
| `me.vouchers` | GET `/me/vouchers` | read | ไม่เปิด · `customer_lane` |
| `me.stamps` | GET `/me/stamps` | read | ไม่เปิด · `customer_lane` |
| `me.giftcards` | GET `/me/giftcards` | read | ไม่เปิด · `customer_lane` |
| `me.redeem` | POST `/me/rewards/redeem` | write | ไม่เปิด · `customer_lane` |
| `me.transfer` | POST `/me/points/transfer` | write | ไม่เปิด · `customer_lane` |
| `me.reviews.submit` | POST `/me/reviews` | write | ไม่เปิด · `customer_lane` |
| `me.referral` | GET `/me/referral` | read | ไม่เปิด · `customer_lane` |
| `me.history` | GET `/me/history` | read | ไม่เปิด · `customer_lane` |
| `me.pushDevices.register` | POST `/me/push-devices` | write | ไม่เปิด · `customer_lane` |
| `me.pushDevices.remove` | DELETE `/me/push-devices/{id}` | write | ไม่เปิด · `customer_lane` |
