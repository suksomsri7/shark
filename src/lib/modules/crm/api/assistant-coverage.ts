// assistant-coverage.ts — สถานะของ "เลขา" (AI + MCP) ต่อคำสั่ง REST CRM ทุกตัว (AI-COVERAGE 20 ธ.ค.)
//
// กลไกเดียวกับบัญชี (ACC T7.1): ทุก op ใน `CRM_OPS` ต้อง (1) มี `tool` · (2) ผ่านเครื่องมืออื่น · (3) ไม่เปิด + เหตุผล
// ด่าน: fitness F13.21 (ไม่มี op ที่ยังไม่ตัดสิน) + F13.22 (ตาราง ledger/wo-notes/CRM-AI-coverage.md ไม่ stale) · ข้อสอบ qc-crm-ai-coverage
// 🔴 กติกาถาวร: เพิ่ม op ใหม่ของ CRM = ใส่ tool หรือเพิ่มเหตุผลที่นี่ในวันเดียวกัน
// 🔴 op ไดนามิกต่อวัตถุ (`/objects/<key>/records…` ที่ OpenAPI ของร้านสร้างจาก `records-dynamic.ts`) ไม่ใช่ op แยก — เป็น op ต้นแบบ
//    `records.*` ตัวเดียวกัน (สถานะตามต้นแบบ · เครื่องมือรับ `objectKey`) ⇒ ไม่ต้องตัดสินซ้ำต่อวัตถุ
// 🔴 MCP: เครื่องมือ "อ่าน" ของ CRM อ่านด้วยสิทธิ์ของคนที่ถามเท่านั้น (คีย์ API/MCP ไม่ใช่คน ⇒ ไม่ยื่นให้ · tool-access DENY_KEY_CRM_READ) —
//    คีย์อ่านทาง REST · เครื่องมือเขียน (ข้อเสนอ) ใช้ผ่าน MCP ได้ตาม scope ของคีย์

import type { CoverageConfig } from "@/lib/api/assistant-coverage";

export const CRM_NOT_EXPOSED_REASON_TH = {
  test: "คำสั่งทดสอบการเชื่อมต่อของผู้พัฒนา (ping) — ไม่มีข้อมูลธุรกิจ",
  dup_search: "ซ้ำกับ crm_search / crm_contact_360 / crm_company_360 (ค้นและอ่านผู้ติดต่อ/บริษัทชุดเดียวกัน)",
  people_export: "ส่งออกข้อมูลผู้ติดต่อ/เรคคอร์ดเป็นไฟล์ (ข้อมูลส่วนบุคคลจำนวนมากออกนอกระบบ) — คนกดเองบนจอเท่านั้น",
  file_export: "ส่งออกรายงานเป็นไฟล์ (ข้อมูลออกนอกระบบ) — คนกดเองบนหน้ารายงาน · ตัวเลขชุดเดียวกันอ่านได้ด้วย crm_reports",
  bulk_send: "ส่งหาลูกค้าจำนวนมากพร้อมกัน (อีเมลหลายคน · ใส่หลายคนเข้าลำดับติดตาม) — คนกดเองบนจอ · รายคนมี crm_send_email / crm_enroll_sequence",
  email_setup: "ตั้งค่าการส่งอีเมล (ผู้ส่ง/ลายเซ็นส่วนตัว · เส้นทางของร้าน) — ตั้งบนหน้าตั้งค่าอีเมล",
  credentials: "หมุนที่อยู่รับเมลเข้า (กุญแจลับของกล่องรับ) — ข้อมูลรับรอง ทำบนหน้าตั้งค่าเท่านั้น",
  integration_setup: "การเชื่อมกับระบบอื่นของร้าน (สมาชิก/บัญชี/บอร์ดงาน/แชท/คลัง) — เจ้าของร้านตั้งบนหน้าตั้งค่า",
  personal_prefs: "ช่องทาง/เวลาเงียบของการแจ้งเตือนส่วนตัวของคนนั้นเอง — ตั้งเองบนหน้าแจ้งเตือน",
  portal_access: "ถอนสิทธิ์เข้าพอร์ทัลของลูกค้า (สิทธิ์เข้าระบบ) — คนทำเองบนจอ/ผ่าน REST",
  settings_blob: "ตั้งค่ารวมของระบบ CRM ในก้อนเดียว (รุ่นหน้าจอ · ระยะเก็บข้อมูล · ช่วงคะแนน ฯลฯ) — ตั้งบนหน้าตั้งค่า",
  danger_rule: "กติกาของ CRM (C2.11-X9.1 · มติผู้คุมงาน 24 ก.ย.): op ชนิด danger (ลบ · รวม · เก็บ · ปฏิเสธคอมมิชชัน · คิดคะแนนใหม่ทั้งร้าน) ไม่เป็นเครื่องมือของผู้ช่วย — คนทำบนจอหรือผ่าน REST (confirm + เหตุผล)",
  access: "ทีมขายกำหนดว่าใครเห็นข้อมูลของใคร (การมองเห็น) — เจ้าของร้านจัดเองบนจอ เลขาไม่แตะการควบคุมสิทธิ์",
  awaiting_skill: "คำสั่งใหม่ของแอป (C2a) — ชื่อเครื่องมือต้องลงทะเบียนในสกิลซึ่งเป็นไฟล์กลาง · รอ session ฐานเพิ่ม แล้วย้ายไปประกาศ tool ที่ op",
} as const;
export type CrmNotExposedReason = keyof typeof CRM_NOT_EXPOSED_REASON_TH;

export const CRM_OPS_NOT_EXPOSED: Readonly<Record<string, CrmNotExposedReason>> = {
  ping: "test",
  "contacts.list": "dup_search",
  "contacts.search": "dup_search",
  "contacts.brief": "dup_search",
  "contacts.byParty": "dup_search",
  "companies.list": "dup_search",
  "contacts.export": "people_export",
  "records.export": "people_export",
  "reports.export.start": "file_export",
  "reports.export.get": "file_export",
  "emails.sendBulk": "bulk_send",
  "sequences.bulkEnroll": "bulk_send",
  "emails.userSettings.get": "email_setup",
  "emails.userSettings.set": "email_setup",
  "emails.routing.get": "email_setup",
  "emails.routing.set": "email_setup",
  "emails.inbound.rotate": "credentials",
  "integrations.status": "integration_setup",
  "integrations.targets.get": "integration_setup",
  "integrations.targets.set": "integration_setup",
  "notifications.prefs.get": "personal_prefs",
  "notifications.prefs.set": "personal_prefs",
  "portal.revoke": "portal_access",
  "settings.get": "settings_blob",
  "settings.set": "settings_blob",
  "teams.list": "access",
  "teams.get": "access",
  "teams.create": "access",
  "teams.update": "access",
  "teams.members.set": "access",
  "teams.archive": "access",
  "contacts.archive": "danger_rule",
  "contacts.merge": "danger_rule",
  "companies.archive": "danger_rule",
  "companies.merge": "danger_rule",
  "deals.delete": "danger_rule",
  "activities.delete": "danger_rule",
  "emails.templates.delete": "danger_rule",
  "scoring.recompute": "danger_rule",
  "commissions.reject": "danger_rule",
  "deals.reopen": "danger_rule",
  "deals.lostReasons.list": "awaiting_skill",
  "deals.stageFields.list": "awaiting_skill",
  "deals.owners.list": "awaiting_skill",
  "activities.calls.prompt": "awaiting_skill",
  "activities.calls.log": "awaiting_skill",
  "deals.pipeline.set": "awaiting_skill",
  "contacts.consents.set": "awaiting_skill",
  "companies.setParent": "awaiting_skill",
  "contacts.restore": "danger_rule",
  "companies.restore": "danger_rule",
};

export const CRM_OPS_VIA_TOOL: Readonly<Record<string, string>> = {};

export const CRM_COVERAGE: CoverageConfig = {
  reasons: CRM_NOT_EXPOSED_REASON_TH,
  notExposed: CRM_OPS_NOT_EXPOSED,
  via: CRM_OPS_VIA_TOOL,
};
