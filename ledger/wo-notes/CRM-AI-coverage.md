# CRM — ความครอบคลุมของเลขา/MCP ต่อคำสั่ง REST (สร้างอัตโนมัติ)

> ไฟล์นี้สร้างจากทะเบียน `CRM_OPS` + `src/lib/modules/crm/api/assistant-coverage.ts` ด้วย `pnpm exec tsx scripts/gen-module-ai-coverage.mts --write` — **ห้ามแก้มือ** (fitness F13.21/F13.22 · ข้อสอบ qc-crm-ai-coverage)
> กติกาถาวร: op ใหม่ทุกตัวต้องมี `tool` · ผ่านเครื่องมืออื่น · หรือเหตุผลที่ไม่เปิด ในวันเดียวกับที่เพิ่ม op

## สรุป

- คำสั่งทั้งหมด **144**
- เปิดเป็นเครื่องมือของตัวเอง **98** — อ่าน 47 · เขียน (ข้อเสนอ) 45 · ยืนยันสองชั้น 6
- ใช้ผ่านเครื่องมืออื่น **0**
- ไม่เปิด (มีเหตุผล) **46** — test 1 · dup_search 5 · people_export 2 · danger_rule 12 · access 6 · settings_blob 2 · bulk_send 2 · email_setup 4 · credentials 1 · personal_prefs 2 · file_export 2 · portal_access 1 · integration_setup 3 · await_base 3
- ยังไม่ตัดสิน **0**
- สกิล: `crm` 35 · `crm_records` 15 · `crm_work` 25 · `crm_sales` 12 · `crm_automation` 14
- op ไดนามิกต่อวัตถุ (`/objects/<key>/records…` ใน OpenAPI ของร้าน · id `<op>.<key>`) = op ต้นแบบ 6 ตัวข้างล่าง (`records.list` `records.export` `records.get` `records.create` `records.update` `records.archive`) ตัวเดียวกัน — สถานะตามต้นแบบ: `records.list` crm_records_query · `records.export` ไม่เปิด (people_export) · `records.get` crm_record_get · `records.create` crm_create_record · `records.update` crm_update_record · `records.archive` crm_archive_record · เครื่องมือรับ `objectKey` จึงใช้ได้กับวัตถุใหม่ทันที

## เหตุผลที่ไม่เปิด

- `test` — คำสั่งทดสอบการเชื่อมต่อของผู้พัฒนา (ping) — ไม่มีข้อมูลธุรกิจ
- `dup_search` — ซ้ำกับ crm_search / crm_contact_360 / crm_company_360 (ค้นและอ่านผู้ติดต่อ/บริษัทชุดเดียวกัน)
- `people_export` — ส่งออกข้อมูลผู้ติดต่อ/เรคคอร์ดเป็นไฟล์ (ข้อมูลส่วนบุคคลจำนวนมากออกนอกระบบ) — คนกดเองบนจอเท่านั้น
- `file_export` — ส่งออกรายงานเป็นไฟล์ (ข้อมูลออกนอกระบบ) — คนกดเองบนหน้ารายงาน · ตัวเลขชุดเดียวกันอ่านได้ด้วย crm_reports
- `bulk_send` — ส่งหาลูกค้าจำนวนมากพร้อมกัน (อีเมลหลายคน · ใส่หลายคนเข้าลำดับติดตาม) — คนกดเองบนจอ · รายคนมี crm_send_email / crm_enroll_sequence
- `email_setup` — ตั้งค่าการส่งอีเมล (ผู้ส่ง/ลายเซ็นส่วนตัว · เส้นทางของร้าน) — ตั้งบนหน้าตั้งค่าอีเมล
- `credentials` — หมุนที่อยู่รับเมลเข้า (กุญแจลับของกล่องรับ) — ข้อมูลรับรอง ทำบนหน้าตั้งค่าเท่านั้น
- `integration_setup` — การเชื่อมกับระบบอื่นของร้าน (สมาชิก/บัญชี/บอร์ดงาน/แชท/คลัง) — เจ้าของร้านตั้งบนหน้าตั้งค่า
- `personal_prefs` — ช่องทาง/เวลาเงียบของการแจ้งเตือนส่วนตัวของคนนั้นเอง — ตั้งเองบนหน้าแจ้งเตือน
- `portal_access` — ถอนสิทธิ์เข้าพอร์ทัลของลูกค้า (สิทธิ์เข้าระบบ) — คนทำเองบนจอ/ผ่าน REST
- `settings_blob` — ตั้งค่ารวมของระบบ CRM ในก้อนเดียว (รุ่นหน้าจอ · ระยะเก็บข้อมูล · ช่วงคะแนน ฯลฯ) — ตั้งบนหน้าตั้งค่า
- `danger_rule` — กติกาของ CRM (C2.11-X9.1 · มติผู้คุมงาน 24 ก.ย.): op ชนิด danger (ลบ · รวม · เก็บ · ปฏิเสธคอมมิชชัน · คิดคะแนนใหม่ทั้งร้าน) ไม่เป็นเครื่องมือของผู้ช่วย — คนทำบนจอหรือผ่าน REST (confirm + เหตุผล)
- `await_base` — ตัดสินแล้วว่าเปิดเป็นข้อเสนอให้คนยืนยัน (CONTRACT ข้อ 3 · มติเจ้าของ 1 ม.ค.) — รอห้องฐานลงชื่อเครื่องมือในสกิลและชนิดการยืนยัน (ledger/native-plan/crm/briefs/D-E3-mcp-tools.patch) · ระหว่างนี้คนทำเองในแอป
- `access` — ทีมขายกำหนดว่าใครเห็นข้อมูลของใคร (การมองเห็น) — เจ้าของร้านจัดเองบนจอ เลขาไม่แตะการควบคุมสิทธิ์

## ตาราง

| op | method path | ชนิด | สถานะของเลขา |
|---|---|---|---|
| `ping` | GET `/ping` | read | ไม่เปิด · `test` |
| `search` | GET `/search` | read | `crm_search` (crm) · อ่าน — ทำทันที |
| `contacts.list` | GET `/contacts` | read | ไม่เปิด · `dup_search` |
| `contacts.search` | GET `/contacts/search` | read | ไม่เปิด · `dup_search` |
| `contacts.brief` | GET `/contacts/brief` | read | ไม่เปิด · `dup_search` |
| `contacts.duplicates.list` | GET `/contacts/duplicates` | read | `crm_contact_duplicates` (crm_records) · อ่าน — ทำทันที |
| `contacts.import.start` | POST `/contacts/import` | write | `crm_import_contacts` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.export` | POST `/contacts/export` | danger | ไม่เปิด · `people_export` |
| `contacts.byParty` | GET `/contacts/by-party/{partyId}` | read | ไม่เปิด · `dup_search` |
| `contacts.get` | GET `/contacts/{id}` | read | `crm_contact_360` (crm) · อ่าน — ทำทันที |
| `contacts.create` | POST `/contacts` | write | `crm_create_lead` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.update` | PATCH `/contacts/{id}` | write | `crm_update_contact` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.setLeadStatus` | PUT `/contacts/{id}/lead-status` | write | `crm_set_lead_status` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.assign` | PUT `/contacts/{id}/owner` | write | `crm_assign` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.setTags` | PUT `/contacts/{id}/tags` | write | `crm_set_contact_tags` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.setOptOut` | PUT `/contacts/{id}/opt-out` | write | `crm_set_contact_opt_out` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.setTrackingOptOut` | PUT `/contacts/{id}/tracking-opt-out` | write | `crm_set_tracking_opt_out` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.archive` | POST `/contacts/{id}/archive` | danger | ไม่เปิด · `danger_rule` |
| `contacts.convert` | POST `/contacts/{id}/convert` | write | `crm_convert` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.merge` | POST `/contacts/{id}/merge` | danger | ไม่เปิด · `danger_rule` |
| `companies.list` | GET `/companies` | read | ไม่เปิด · `dup_search` |
| `companies.duplicates.list` | GET `/companies/duplicates` | read | `crm_company_duplicates` (crm_records) · อ่าน — ทำทันที |
| `companies.get` | GET `/companies/{id}` | read | `crm_company_360` (crm) · อ่าน — ทำทันที |
| `companies.create` | POST `/companies` | write | `crm_create_company` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `companies.update` | PATCH `/companies/{id}` | write | `crm_update_company` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `companies.setOwner` | PUT `/companies/{id}/owner` | write | `crm_set_company_owner` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `companies.contacts.add` | POST `/companies/{id}/contacts` | write | `crm_company_add_contact` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `companies.contacts.remove` | DELETE `/companies/{id}/contacts/{contactId}` | write | `crm_company_remove_contact` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `companies.archive` | POST `/companies/{id}/archive` | danger | ไม่เปิด · `danger_rule` |
| `companies.merge` | POST `/companies/{id}/merge` | danger | ไม่เปิด · `danger_rule` |
| `deals.list` | GET `/deals` | read | `crm_list_deals` (crm_work) · อ่าน — ทำทันที |
| `deals.board` | GET `/deals/board` | read | `crm_pipeline_summary` (crm) · อ่าน — ทำทันที |
| `deals.forecast` | GET `/deals/forecast` | read | `crm_forecast` (crm) · อ่าน — ทำทันที |
| `pipelines.list` | GET `/pipelines` | read | `crm_pipelines` (crm_work) · อ่าน — ทำทันที |
| `deals.get` | GET `/deals/{id}` | read | `crm_deal_360` (crm) · อ่าน — ทำทันที |
| `deals.create` | POST `/deals` | write | `crm_create_deal` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.update` | PATCH `/deals/{id}` | write | `crm_update_deal` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.move` | PUT `/deals/{id}/stage` | write | `crm_move_deal` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.reassign` | PUT `/deals/{id}/owner` | write | `crm_reassign_deal` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.lines.set` | PUT `/deals/{id}/lines` | write | `crm_set_deal_lines` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.quote` | POST `/deals/{id}/quotation` | write | `crm_issue_quotation` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.delete` | DELETE `/deals/{id}` | danger | ไม่เปิด · `danger_rule` |
| `activities.list` | GET `/activities` | read | `crm_list_activities` (crm_work) · อ่าน — ทำทันที |
| `calendar.list` | GET `/calendar` | read | `crm_calendar` (crm_work) · อ่าน — ทำทันที |
| `activities.get` | GET `/activities/{id}` | read | `crm_activity_get` (crm_work) · อ่าน — ทำทันที |
| `activities.log` | POST `/activities` | write | `crm_log_activity` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `activities.complete` | POST `/activities/{id}/complete` | write | `crm_complete_activity` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `activities.reschedule` | PUT `/activities/{id}/schedule` | write | `crm_reschedule_activity` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `activities.delete` | DELETE `/activities/{id}` | danger | ไม่เปิด · `danger_rule` |
| `objects.list` | GET `/objects` | read | `crm_objects` (crm_work) · อ่าน — ทำทันที |
| `records.list` | GET `/objects/{key}/records` | read | `crm_records_query` (crm) · อ่าน — ทำทันที |
| `records.export` | POST `/objects/{key}/records/export` | danger | ไม่เปิด · `people_export` |
| `records.get` | GET `/objects/{key}/records/{id}` | read | `crm_record_get` (crm_work) · อ่าน — ทำทันที |
| `records.create` | POST `/objects/{key}/records` | write | `crm_create_record` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `records.update` | PATCH `/objects/{key}/records/{id}` | write | `crm_update_record` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `records.archive` | POST `/objects/{key}/records/{id}/archive` | write | `crm_archive_record` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `teams.list` | GET `/teams` | read | ไม่เปิด · `access` |
| `teams.create` | POST `/teams` | write | ไม่เปิด · `access` |
| `teams.get` | GET `/teams/{id}` | read | ไม่เปิด · `access` |
| `teams.update` | PATCH `/teams/{id}` | write | ไม่เปิด · `access` |
| `teams.members.set` | PUT `/teams/{id}/members` | write | ไม่เปิด · `access` |
| `teams.archive` | POST `/teams/{id}/archive` | write | ไม่เปิด · `access` |
| `settings.get` | GET `/settings` | read | ไม่เปิด · `settings_blob` |
| `settings.set` | PUT `/settings` | write | ไม่เปิด · `settings_blob` |
| `emails.threads.list` | GET `/emails/threads` | read | `crm_email_thread` (crm) · อ่าน — ทำทันที |
| `emails.thread.get` | GET `/emails/threads/{threadKey}` | read | `crm_email_thread_get` (crm_sales) · อ่าน — ทำทันที |
| `emails.send` | POST `/emails/send` | write | `crm_send_email` (crm) · ยืนยันสองชั้น |
| `emails.sendBulk` | POST `/emails/send-bulk` | danger | ไม่เปิด · `bulk_send` |
| `emails.schedule` | POST `/emails/schedule` | write | `crm_schedule_email` (crm_sales) · ยืนยันสองชั้น |
| `emails.draft` | POST `/emails/draft` | read | `crm_draft_email` (crm) · อ่าน — ทำทันที |
| `emails.userSettings.get` | GET `/emails/user-settings` | read | ไม่เปิด · `email_setup` |
| `emails.userSettings.set` | PUT `/emails/user-settings` | write | ไม่เปิด · `email_setup` |
| `emails.routing.get` | GET `/emails/routing` | read | ไม่เปิด · `email_setup` |
| `emails.routing.set` | PUT `/emails/routing` | write | ไม่เปิด · `email_setup` |
| `emails.inbound.rotate` | POST `/emails/inbound/rotate-key` | danger | ไม่เปิด · `credentials` |
| `emails.templates.list` | GET `/emails/templates` | read | `crm_email_templates` (crm_sales) · อ่าน — ทำทันที |
| `emails.templates.upsert` | PUT `/emails/templates` | write | `crm_save_email_template` (crm_sales) · เขียน — ข้อเสนอให้คนยืนยัน |
| `emails.templates.delete` | DELETE `/emails/templates/{id}` | danger | ไม่เปิด · `danger_rule` |
| `sequences.list` | GET `/sequences` | read | `crm_sequences` (crm_automation) · อ่าน — ทำทันที |
| `sequences.get` | GET `/sequences/{id}` | read | `crm_sequence_get` (crm_automation) · อ่าน — ทำทันที |
| `sequences.create` | POST `/sequences` | write | `crm_create_sequence` (crm_automation) · เขียน — ข้อเสนอให้คนยืนยัน |
| `sequences.enroll` | POST `/sequences/{id}/enroll` | write | `crm_enroll_sequence` (crm) · ยืนยันสองชั้น |
| `sequences.bulkEnroll` | POST `/sequences/{id}/bulk-enroll` | danger | ไม่เปิด · `bulk_send` |
| `sequences.stop` | POST `/sequences/enrollments/{id}/stop` | write | `crm_stop_sequence` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `sequences.stats` | GET `/sequences/{id}/stats` | read | `crm_sequence_stats` (crm_automation) · อ่าน — ทำทันที |
| `assignment.rules.list` | GET `/assignment/rules` | read | `crm_assignment_rules` (crm_automation) · อ่าน — ทำทันที |
| `assignment.rules.create` | POST `/assignment/rules` | write | `crm_create_assignment_rule` (crm_automation) · เขียน — ข้อเสนอให้คนยืนยัน |
| `assignment.simulate` | POST `/assignment/simulate` | read | `crm_assignment_simulate` (crm_automation) · อ่าน — ทำทันที |
| `scoring.rules.list` | GET `/scoring/rules` | read | `crm_scoring_rules` (crm_automation) · อ่าน — ทำทันที |
| `scoring.rules.create` | POST `/scoring/rules` | write | `crm_create_scoring_rule` (crm_automation) · เขียน — ข้อเสนอให้คนยืนยัน |
| `scoring.explain` | GET `/contacts/{id}/score` | read | `crm_score_explain` (crm) · อ่าน — ทำทันที |
| `scoring.recompute` | POST `/scoring/recompute` | danger | ไม่เปิด · `danger_rule` |
| `tracking.links.list` | GET `/tracking/links` | read | `crm_tracking_links` (crm_automation) · อ่าน — ทำทันที |
| `tracking.links.create` | POST `/tracking/links` | write | `crm_create_tracking_link` (crm_automation) · เขียน — ข้อเสนอให้คนยืนยัน |
| `tracking.links.stats` | GET `/tracking/links/{id}/stats` | read | `crm_tracking_link_stats` (crm_automation) · อ่าน — ทำทันที |
| `notifications.prefs.get` | GET `/notifications/prefs` | read | ไม่เปิด · `personal_prefs` |
| `notifications.prefs.set` | PUT `/notifications/prefs` | write | ไม่เปิด · `personal_prefs` |
| `automation.rules.list` | GET `/automation/rules` | read | `crm_automation_rules` (crm_automation) · อ่าน — ทำทันที |
| `automation.dryRun` | POST `/automation/dry-run` | read | `crm_automation_dry_run` (crm_automation) · อ่าน — ทำทันที |
| `deals.stale.list` | GET `/deals/stale` | read | `crm_stale_deals` (crm) · อ่าน — ทำทันที |
| `activities.due.list` | GET `/activities/due` | read | `crm_activities_due` (crm) · อ่าน — ทำทันที |
| `deals.nextStep.set` | PUT `/deals/{id}/next-step` | write | `crm_set_next_step` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.atRisk.list` | GET `/deals/at-risk` | read | `crm_deals_at_risk` (crm) · อ่าน — ทำทันที |
| `activities.taskCard.open` | POST `/activities/{id}/task-card` | write | `crm_create_task_card` (crm) · เขียน — ข้อเสนอให้คนยืนยัน |
| `reports.get` | GET `/reports/{tab}` | read | `crm_reports` (crm) · อ่าน — ทำทันที |
| `quotas.progress` | GET `/quotas/progress` | read | `crm_quota_progress` (crm) · อ่าน — ทำทันที |
| `commissions.mine` | GET `/commissions/mine` | read | `crm_commissions_mine` (crm) · อ่าน — ทำทันที |
| `reports.export.start` | POST `/reports/{tab}/export` | danger | ไม่เปิด · `file_export` |
| `reports.export.get` | GET `/reports/exports/{jobId}` | read | ไม่เปิด · `file_export` |
| `quotas.list` | GET `/quotas` | read | `crm_quotas` (crm_sales) · อ่าน — ทำทันที |
| `quotas.set` | PUT `/quotas` | write | `crm_set_quota` (crm_sales) · เขียน — ข้อเสนอให้คนยืนยัน |
| `quotas.board` | GET `/quotas/board` | read | `crm_quota_board` (crm_sales) · อ่าน — ทำทันที |
| `commissions.list` | GET `/commissions` | read | `crm_commissions` (crm_sales) · อ่าน — ทำทันที |
| `commissions.pending` | GET `/commissions/pending` | read | `crm_commissions_pending` (crm_sales) · อ่าน — ทำทันที |
| `commissions.approve` | POST `/commissions/{id}/approve` | write | `crm_approve_commission` (crm_sales) · ยืนยันสองชั้น |
| `commissions.reject` | POST `/commissions/{id}/reject` | danger | ไม่เปิด · `danger_rule` |
| `portal.access.list` | GET `/companies/{id}/portal-access` | read | `crm_portal_access` (crm_sales) · อ่าน — ทำทันที |
| `portal.invite` | POST `/companies/{id}/portal-invites` | write | `crm_portal_invite` (crm_sales) · ยืนยันสองชั้น |
| `portal.revoke` | POST `/portal-access/{id}/revoke` | danger | ไม่เปิด · `portal_access` |
| `objects.schema.get` | GET `/objects/{key}/schema` | read | `crm_object_schema` (crm_work) · อ่าน — ทำทันที |
| `integrations.status` | GET `/integrations` | read | ไม่เปิด · `integration_setup` |
| `integrations.targets.get` | GET `/integrations/targets` | read | ไม่เปิด · `integration_setup` |
| `integrations.targets.set` | PUT `/integrations/targets` | write | ไม่เปิด · `integration_setup` |
| `deals.invoice` | POST `/deals/{id}/invoice` | write | `crm_issue_invoice` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `pipelines.create` | POST `/pipelines` | write | `crm_create_pipeline` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `pipelines.update` | PATCH `/pipelines/{id}` | write | `crm_update_pipeline` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stages.add` | POST `/pipelines/{id}/stages` | write | `crm_add_stage` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stages.update` | PATCH `/stages/{id}` | write | `crm_update_stage` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `stages.reorder` | PUT `/pipelines/{id}/stage-order` | write | `crm_reorder_stages` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `activities.update` | PATCH `/activities/{id}` | write | `crm_update_activity` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.lostReasons.list` | GET `/deals/lost-reasons` | read | `crm_lost_reasons` (crm_work) · อ่าน — ทำทันที |
| `deals.stageFields.list` | GET `/deals/stage-fields` | read | `crm_stage_fields` (crm_work) · อ่าน — ทำทันที |
| `deals.owners.list` | GET `/deals/owners` | read | `crm_owners` (crm_records) · อ่าน — ทำทันที |
| `deals.reopen` | POST `/deals/{id}/reopen` | danger | ไม่เปิด · `danger_rule` |
| `activities.calls.prompt` | GET `/activities/calls/prompt` | read | `crm_call_options` (crm_work) · อ่าน — ทำทันที |
| `activities.calls.log` | POST `/activities/calls` | write | `crm_log_call` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `deals.pipeline.set` | PUT `/deals/{id}/pipeline` | write | `crm_set_deal_pipeline` (crm_work) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.restore` | POST `/contacts/{id}/restore` | danger | ไม่เปิด · `danger_rule` |
| `contacts.consents.set` | PUT `/contacts/{id}/consents` | write | `crm_set_contact_consent` (crm_records) · ยืนยันสองชั้น |
| `companies.restore` | POST `/companies/{id}/restore` | danger | ไม่เปิด · `danger_rule` |
| `companies.setParent` | PUT `/companies/{id}/parent` | write | `crm_set_company_parent` (crm_records) · เขียน — ข้อเสนอให้คนยืนยัน |
| `contacts.privacy.eraseRequest` | POST `/contacts/{id}/privacy/erase-request` | danger | ไม่เปิด · `await_base` |
| `contacts.privacy.eraseCancel` | POST `/contacts/{id}/privacy/erase-cancel` | write | ไม่เปิด · `await_base` |
| `contacts.privacy.eraseList` | GET `/contacts/privacy/erase-requests` | read | ไม่เปิด · `await_base` |
