// ทะเบียน "สกิล" — จัดกลุ่มเครื่องมือ 63 ตัวเป็นชุดความสามารถที่โหลดตามต้องการ
//
// ทำไมต้องมี (วัดจริงบน prod 8 ส.ค. 2026):
//   ส่ง tool ครบ 63 ตัวทุกคำขอ = **76,703 token** = 94.5% ของค่าใช้จ่ายต่อข้อความ
//   ("สวัสดี" คำเดียวจึงราคา $0.083 ทั้งที่ AI ตอบแค่ 314 token)
//   → เปลี่ยนเป็น: ส่งสารบัญสกิลสั้น ๆ + เครื่องมือแกน แล้วให้ AI สั่ง `load_skill` เอาชุดที่ต้องใช้
//
// ออกแบบให้โมเดลค่ายอื่นใช้ได้ด้วย (และรองรับ "ลูกค้าเอา AI ของตัวเองมาเสียบ" ในอนาคต):
//   - `summary` เขียนเป็นภาษาอังกฤษสั้น ๆ — โมเดลนอกค่าย Claude อ่านไทยได้แย่กว่ามาก
//   - โครง manifest (id/label/summary/tools) เป็น JSON ล้วน ส่งออกเป็น API ได้ตรง ๆ
//   - `systems` = โชว์สกิลนี้เฉพาะร้านที่เปิดระบบนั้นจริง (ร้านตัดผมไม่ต้องเห็นเครื่องมือโรงแรม)
//
// 🔴 กติกาเหล็ก: **ทุก tool ต้องอยู่ในสกิลใดสกิลหนึ่งเสมอ พอดี 1 ที่**
//    ตรวจโดย assertSkillRegistryComplete() + ข้อสอบ qc-ai-skills
//    (ลืมลงทะเบียน tool ใหม่ = AI เรียกไม่ได้เลย ซึ่งจะเงียบมากถ้าไม่มีด่านนี้)

import { accountToolAllowedForScopes, accountToolNames, accountToolSkillMap } from "./account-ops";
import { kanbanToolAllowedForScopes, kanbanToolNames } from "./kanban-ops";
import { memberToolAllowedForScopes, memberToolNames } from "@/lib/modules/member/api/tools";
// CRM C1.10 ▸ สกิล `crm` — 14 tool จากทะเบียน op ของ REST CRM (R-E.4) ◂
import { crmApi } from "@/lib/modules/crm";
import { posToolAllowedForScopes, posToolInfos } from "@/lib/modules/pos/api/tools"; // POS P3.9 ▸ R1 ◂
import { toolRegistry } from "./tools";

/** สกิล 1 ชุด — โครงนี้คือสิ่งที่จะกลายเป็น manifest สาธารณะสำหรับ AI ภายนอก */
export type Skill = {
  id: string;
  /** ชื่อไทยสำหรับหน้าจอคน */
  label: string;
  /** คำอธิบายสั้นภาษาอังกฤษ — สิ่งเดียวที่อยู่ใน context ตลอด ต้องสั้นและชี้ชัดว่าเมื่อไหร่ควรโหลด */
  summary: string;
  tools: string[];
  /** โชว์เฉพาะร้านที่เปิดระบบเหล่านี้ (ไม่ระบุ = ทุกร้านเห็น) — ชื่อตรงกับ SystemType ใน Prisma */
  systems?: string[];
};

/**
 * แกนกลาง — โหลดติดตัวเสมอทุกคำขอ ไม่ต้องสั่ง load_skill
 * เก็บให้เล็กที่สุด: มีเฉพาะตัวที่ AI ต้องใช้ "เพื่อจะรู้ว่าต้องโหลดอะไรต่อ" และตัวที่ใช้แทบทุกบทสนทนา
 */
export const CORE_TOOLS = [
  "list_systems",
  "ask_clarify",
  "propose_plan",
  "open_system",
  "kb_search",
  "remember_fact",
  "list_memories",
  "support_open_case",
] as const;

export const SKILLS: Skill[] = [
  {
    id: "sales",
    label: "ขายหน้าร้านและการเงิน",
    summary: "Point of sale: open bills, void sales, sales figures by day, best sellers, shifts, busiest hours, anomalies, prices and sold out items, draft purchase orders, expenses, financial summary.",
    // POS P3.9 ▸ R1 มติ 1: 6 ตัวเดิม (ชื่อคงที่) + 9 ตัวใหม่ — 11 ตัวมาจาก op ที่ประกาศ tool ใน POS_OPS (assertSkillRegistryComplete ตรวจไม่ขาด) · pos_draft_po เขียนมือ ◂
    tools: [
      "sales_summary", "sales_by_day", "pos_create_sale", "void_sale", "record_expense", "financial_summary",
      "pos_top_products", "pos_shift_report", "pos_shift_now", "pos_anomalies", "pos_hourly", "pos_find_product", "pos_set_price", "pos_set_availability", "pos_draft_po",
    ],
    systems: ["POS", "ACCOUNT"],
  },
  {
    id: "account",
    label: "บัญชี",
    summary:
      "Full Thai accounting: quotations, invoices, receipts and tax invoices, expenses and purchase orders, contacts, products, cash/bank accounts, payments and payment links, withholding tax, journal entries, financial statements (P&L, balance sheet, trial balance, cash flow, VAT PP30, aging), period close and fixed assets. Use for any question about money owed or paid, revenue, expenses, taxes, or to create accounting documents.",
    // 🔴 รายชื่อนี้ต้องตรงกับ op ที่ประกาศ `tool` ในทะเบียน API บัญชีเป๊ะ ๆ
    //    เขียนไว้เป็นตัวหนังสือด้วยเหตุผลเดียว: ด่าน fitness F13.3 อ่าน "ไฟล์นี้" เพื่อยืนยันว่า tool ใหม่
    //    มีบ้านจริง (ทะเบียนที่ generate มาไม่มีอะไรให้ด่านอ่าน) · ความตรงกันบังคับด้วย
    //    assertSkillRegistryComplete() ซึ่งเทียบกับ accountToolNames() ทุกครั้งที่ boot/รันข้อสอบ
    tools: [
      // อ่าน
      "account_dashboard", "account_list_documents", "account_get_document", "account_report",
      "account_search_contacts", "account_get_contact", "account_search_products",
      "account_finance_balances", "account_wht_summary", "account_list_journal", "account_assets",
      "account_chart_of_accounts", "account_settings", "account_parse_quick_create",
      "account_tax_settings", // ACC T0.2 ▸ ประเภทผู้ประกอบการ + ตารางค่ากฎหมาย (อ่าน) ◂
      "account_parked_vat", // ACC T1.2 ▸ ภาษีขายที่ค้างพัก + คำเตือนข้ามเดือน (อ่าน) ◂
      "account_revenue_without_vat", // ACC T1.9 ▸ รายได้ที่ไม่มี VAT ต่อเดือน (ยกเว้น / 0% / ไม่คิด VAT) (อ่าน) ◂
      "account_pending_input_vat", // ACC T1.5 ▸ ใบกำกับภาษีซื้อรอรับ + เพดานเดือนที่ยังเคลมได้ (อ่าน) ◂
      "account_purchase_tax_report", // ACC T1.6 ▸ รายงานภาษีซื้อ (ลำดับที่ต่อเดือน · หักไม่ได้ · รอใบกำกับ · ข้อตรวจ) (อ่าน) ◂
      "account_document_legal_warnings", // ACC T2.1 ▸ คำเตือนกฎหมายของเอกสาร (ใบกำกับเต็มรูปขาดชื่อ/ที่อยู่ผู้ซื้อ ฯลฯ) (อ่าน) ◂
      "account_deposit_settlement", // ACC T2.4 ▸ ดูก่อนคืน/ริบเงินมัดจำ (ยอดคงเหลือ · VAT · ใบลดหนี้ไหม) (อ่าน) ◂
      "account_wht_context", // ACC T3.1/T3.2 ▸ อัตราหัก ณ ที่จ่ายตามตาราง × ผู้จ่าย × ผู้รับ × ช่องทาง + ฐานรายบรรทัดของเอกสาร (อ่าน) ◂
      "account_tax_deadlines", // ACC T3.7 ▸ กำหนดยื่น ภ.พ.30/ภ.ง.ด. ที่กำลังจะถึง จากตาราง (อ่าน) ◂
      "account_wht_pnd_report", "account_wht_pnd1k", "account_wht_filing_state", "account_wht_credits_owed", // ACC T3.4 ▸ ภ.ง.ด. แยกแบบ 1/2/3/53/54 · T3.5 ▸ ค้างรับ 50 ทวิ จากลูกค้า (อ่าน) ◂
      "account_audit_changes", // ACC T4.4 ▸ รายงานการแก้ไขของบัญชี (ใคร ยกเลิก/แก้/กลับรายการ อะไร เมื่อไร เหตุผล · log เข้าระบบ) (อ่าน) ◂
      "account_books_retention", "account_compliance_values", // ACC T4.5 ▸ หน้าที่เก็บบัญชีก่อนลบร้าน · ค่ากฎหมายอื่น + วิธีลงทิป (อ่าน) ◂
      "account_pos_unposted", "account_pos_daily_recon", "account_pos_shift_variances", // ACC T4.7 ▸ บิลยังไม่ลง · กระทบยอดรายวัน · เงินขาด/เกิน (อ่าน) ◂
      "account_stock_issue_reasons", "account_dorm_deposit_check", "account_points_outstanding", // ACC T4.8 ▸ สาเหตุเบิก · เงินประกันหอ · แต้มคงค้าง (อ่าน) ◂
      "account_equity_statement", "account_goods_report", "account_waste_log", "account_deemed_sales", "account_deferrals", "account_branches", "account_branch_tax_report", // ACC T5.8–T5.11 ▸ งบส่วนของเจ้าของ · สินค้า · ของเสีย · ถือเป็นขาย · รายได้รับล่วงหน้า · สาขา (อ่าน) ◂
      "account_legal_lookup", "account_legal_warnings", // ACC T7.7 ▸ ค่ากฎหมาย/ทะเบียนคำเตือน = แหล่งเดียวของตัวเลข/ข้อความกฎหมาย (อ่าน) ◂
      "account_vat_threshold", "account_tax_add_back", "account_tax_checks", "account_bad_debt", "account_etax_status", // ACC T5.4 ▸ สถานะ e-Tax ประทับเวลาของเอกสาร (อ่าน) ◂ // ACC T5.3 T5.5 T5.6 T5.7 ▸ เกณฑ์จด VAT · บวกกลับ · ตรวจภาษีประจำเดือน · หนี้สูญ (อ่าน) ◂ // ACC T3.4 ▸ ภ.ง.ด. แยกแบบ 1/2/3/53/54 · T3.5 ▸ ค้างรับ 50 ทวิ จากลูกค้า (อ่าน) ◂
      // เขียน (ผ่านการยืนยันของเจ้าของ)
      "account_create_document", "account_issue_document", "account_convert_document",
      "account_approve_document", "account_record_payment", "account_create_payment_link",
      "account_create_contact", "account_update_contact", "account_create_product",
      "account_issue_goods", "account_post_journal", "account_close_period",
      "account_run_depreciation", "account_transfer_funds", "account_email_document",
      "account_create_recurring", "account_upload_file", "account_read_bill_image",
      "account_update_tax_settings", // ACC T0.1/T0.2 ▸ ตั้งประเภทผู้ประกอบการ / แถวตารางค่ากฎหมาย (ข้อเสนอ) ◂
      "account_set_waste_evidence", "account_create_deferral", "account_recognize_deferrals", "account_cancel_deferral", "account_set_deposit_kind", "account_set_discount_funder", "account_update_branches", "account_set_document_branch", // ACC T5.9–T5.11 (ข้อเสนอ) ◂
      "account_file_vat_return", "account_file_vat_additional", "account_set_vat_credit_carry", // ACC T1.3 ▸ ภ.พ.30 ยื่น · แบบเพิ่มเติม · แก้เครดิตยกมา (ข้อเสนอ) ◂
      "account_release_parked_vat", // ACC T1.2 ▸ ออกใบกำกับปล่อยภาษีขายที่ค้างพัก (ข้อเสนอ · ร้านเลือกวันที่) ◂
      "account_replace_tax_invoice", // ACC T2.2 ▸ ยกเลิกและออกใบกำกับภาษีแทน (ข้อเสนอ · เลขใหม่ วันที่เดิม) ◂
      "account_input_vat_not_claimable", // ACC T1.4 ▸ ใบกำกับภาษีซื้อไม่มา → ภาษีซื้อไม่ขอคืน (ข้อเสนอ) ◂
      "account_approve_journal", // ACC T4.1 ▸ อนุมัติ JV มือ (ข้อเสนอ) ◂
      "account_set_asset_tax_class", // ACC T4.3 ▸ ประเภททางภาษีของสินทรัพย์ — ที่ดินไม่คิดค่าเสื่อม (ข้อเสนอ) ◂
      "account_set_tax_add_back", "account_set_stamp_duty_ref", "account_write_off_bad_debt", "account_set_doubtful_allowance", // ACC T5.5 T5.6 T5.7 ▸ ธงบวกกลับ · รหัสอากร · ตัดหนี้สูญ · ค่าเผื่อ (ข้อเสนอ) ◂
      "account_recover_bad_debt", "account_set_statement_meeting", // ACC T5c ▸ หนี้สูญได้รับคืน (รายได้) · วันประชุมใหญ่อนุมัติงบ (ข้อเสนอ) ◂
      "account_etax_send", "account_etax_record_stamped", "account_update_etax_settings", // ACC T5.4 ▸ ส่ง e-Tax ประทับเวลา · บันทึกไฟล์ประทับเวลา · ค่าตั้ง e-Tax (ข้อเสนอ) ◂
      "account_wht_replace_cert", "account_wht_additional_filing", "account_wht_mark_received", "account_wht_unmark_received", // ACC T3.3 ▸ ออก 50 ทวิ แทน · T3.4 ▸ แบบเพิ่มเติม ภ.ง.ด. · T3.5 ▸ ได้รับ 50 ทวิ แล้ว/ยกเลิก (ข้อเสนอ) ◂
      "account_update_compliance_values", "account_post_shift_variances", // ACC T4.5/T4.7 ▸ แก้ค่ากฎหมายอื่น/วิธีลงทิป · ลงบัญชีเงินขาด/เกินปิดกะ (ข้อเสนอ) ◂
      // อันตราย (ยืนยัน 2 ชั้น)
      "account_void_document", "account_void_payment", "account_merge_contacts", "account_reopen_period",
      "account_void_bad_debt_recovery", // ACC T5c ▸ ยกเลิกรายการหนี้สูญได้รับคืน (กลับรายการ) ◂
      "account_refund_deposit", "account_forfeit_deposit", // ACC T2.4 ▸ คืนมัดจำ (ใบลดหนี้เมื่อมีใบกำกับ) · ริบมัดจำ (ค่าตั้ง [U]) ◂
    ],
    systems: ["ACCOUNT"],
  },
  {
    // ACC T7.1 ▸ หมวดย่อยของบัญชี — เครื่องมือที่เปิดเพิ่มใน T7.1 (op ที่ประกาศ tool.skill = "account_records") · ตรวจตรงทะเบียนใน assertSkillRegistryComplete ◂
    id: "account_records",
    label: "บัญชี: ดูแลเอกสาร ผู้ติดต่อ สินค้า และไฟล์",
    summary:
      "Accounting upkeep: edit or delete drafts, answer quotations, reject or receive documents, apply deposits, recurring documents, archive/merge/link contacts, product details and opening stock, document inbox, files and CSV import. Load together with account.",
    tools: [
      "account_document_files", "account_list_recurring", "account_recurring_runs", "account_update_draft", "account_delete_draft",
      "account_respond_quotation", "account_reject_document", "account_receive_tax_invoice", "account_document_deposits", "account_apply_deposits",
      "account_set_document_tags", "account_remove_document_file", "account_update_recurring", "account_pause_recurring", "account_delete_recurring",
      "account_run_recurring_now", "account_archive_contact", "account_restore_contact", "account_merge_candidates", "account_dismiss_merge",
      "account_link_contact", "account_contact_link_suggestions", "account_lookup_tax_id", "account_get_product", "account_product_movements",
      "account_product_bundle", "account_opening_stock", "account_update_product", "account_archive_product", "account_set_product_bundle",
      "account_add_opening_stock", "account_approve_stock_document", "account_list_files", "account_inbox", "account_update_file",
      "account_inbox_create_expense", "account_import_csv",
      "account_set_document_currency", "account_set_document_print_template", "account_set_document_dimensions", // ACC T6.5 T6.6 T6.7 (เลน 2) ▸ ตั้งสกุลเงิน/แม่แบบพิมพ์/มิติของเอกสารใบเดียว (ข้อเสนอ) ◂
    ],
    systems: ["ACCOUNT"],
  },
  {
    // ACC T7.1 ▸ หมวดย่อยของบัญชี — เครื่องมือที่เปิดเพิ่มใน T7.1 (op ที่ประกาศ tool.skill = "account_money") · ตรวจตรงทะเบียนใน assertSkillRegistryComplete ◂
    id: "account_money",
    label: "บัญชี: เงินเข้าออก เช็ค และกระทบยอดธนาคาร",
    summary:
      "Accounting money: cash and bank accounts, statements and cash calendar, petty cash, cheques, PromptPay payment requests, group payments, and bank reconciliation (import a statement, match lines, confirm the month).",
    tools: [
      "account_list_payments", "account_list_payment_requests", "account_create_payment_request", "account_confirm_payment_request",
      "account_cancel_payment_request", "account_group_payment_candidates", "account_record_group_payment", "account_void_group_payment",
      "account_get_finance_account", "account_finance_statement", "account_finance_overview", "account_cash_calendar", "account_petty_cash",
      "account_create_finance_account", "account_update_finance_account", "account_archive_finance_account", "account_set_finance_opening",
      "account_petty_cash_top_up", "account_petty_cash_reimburse", "account_list_cheques", "account_get_cheque", "account_create_cheque",
      "account_deposit_cheque", "account_clear_cheque", "account_bounce_cheque", "account_void_cheque", "account_reconcile_channels",
      "account_reconcile_status", "account_import_bank_statement", "account_auto_match_statement", "account_match_statement_line",
      "account_unmatch_statement_line", "account_skip_statement_line", "account_statement_line_entry", "account_confirm_reconciliation",
      "account_reopen_reconciliation",
      "account_smart_match_statement", "account_accept_match_proposal", // ACC T6.3 (เลน 2) ▸ จับคู่พร้อมความมั่นใจ · รับข้อเสนอ 1 คลิก ◂
    ],
    systems: ["ACCOUNT"],
  },
  {
    // ACC T7.1 ▸ หมวดย่อยของบัญชี — เครื่องมือที่เปิดเพิ่มใน T7.1 (op ที่ประกาศ tool.skill = "account_ledger") · ตรวจตรงทะเบียนใน assertSkillRegistryComplete ◂
    id: "account_ledger",
    label: "บัญชี: สมุดรายวัน ผังบัญชี ปิดงวด สินทรัพย์ ภาษีหัก ณ ที่จ่าย",
    summary:
      "Accounting ledger: journal entries (read, reverse, flag), chart of accounts and automatic posting accounts, period list and close checklist, VAT filed months, fixed assets, withholding tax certificates and PND filing marks, report e-mails, e-Tax settings, auditing the books (findings and proposed fixes) and the month-close checklist and pack.",
    tools: [
      "account_get_journal", "account_reverse_journal", "account_flag_journal", "account_create_ledger_account", "account_update_ledger_account",
      "account_set_ledger_account_active", "account_mappings", "account_doc_type_accounts", "account_set_mapping", "account_set_doc_type_account",
      "account_list_periods", "account_period_checklist", "account_filed_differences", "account_unfile_vat", "account_get_asset",
      "account_depreciation_preview", "account_register_asset", "account_dispose_asset", "account_get_wht_cert", "account_wht_credits",
      "account_wht_filings", "account_issue_wht_cert", "account_wht_mark_filed", "account_wht_unmark_filed", "account_email_report",
      "account_etax_settings",
      "account_audit_run", "account_audit_findings", "account_audit_dismiss", "account_audit_reopen", "account_audit_propose_fix", // ACC T7.3 ▸ ตรวจสมุด ◂
      "account_month_close_status", "account_month_close_prepare", // ACC T7.4 ▸ ปิดเดือน ◂
      "account_fx_open_items", "account_fx_revalue", "account_pl_by_dimension", // ACC T6.5 T6.7 (เลน 2) ▸ ยอดค้างสกุลต่างประเทศ · ปรับค่าสิ้นงวด (ข้อเสนอ) · กำไรขาดทุนแยกมิติ ◂
    ],
    systems: ["ACCOUNT"],
  },
  {
    // ACC T7.1 ▸ หมวดย่อยของบัญชี — เครื่องมือที่เปิดเพิ่มใน T7.1 (op ที่ประกาศ tool.skill = "account_settings") · ตรวจตรงทะเบียนใน assertSkillRegistryComplete ◂
    id: "account_settings",
    label: "บัญชี: ตั้งค่าสมุดบัญชี",
    summary:
      "Accounting settings: business details of the books, document numbering and notes, tags, accounting policy, connections to other systems, settings history.",
    tools: [
      "account_policy", "account_document_settings", "account_connections", "account_settings_audit", "account_update_business_settings",
      "account_update_document_settings", "account_set_next_doc_no", "account_create_tag", "account_update_policy", "account_connect_system",
      "account_update_connection", "account_disconnect_system",
      "account_assistant_limits", "account_set_assistant_limits", // ACC T7.6 ▸ วงเงินของเลขาต่อบทบาท (อ่าน · ข้อเสนอสองชั้น) ◂
      // ACC T6.5 T6.6 T6.7 T6.11 (เลน 2) ▸ ค่าตั้ง: อัตราแลกเปลี่ยน · แม่แบบพิมพ์ · ตรา/ลายเซ็น · สายอนุมัติ · มิติ · ค่าเผื่อรับสินค้า ◂
      "account_fx_settings", "account_update_fx_settings", "account_print_templates", "account_update_print_templates", "account_set_print_image",
      "account_approval_settings", "account_update_approval_settings", "account_dimensions", "account_update_dimensions", "account_gr_settings", "account_update_gr_settings",
      // ACC T6.1 T6.3 T6.8 T6.9 (เลน 2 · T6b) ▸ เตือนชำระอัตโนมัติ · รูปแบบ/การจับคอลัมน์ไฟล์ธนาคาร · ชื่อผู้โอน · ภาพรวมการเชื่อม · การจับคอลัมน์ไฟล์แพลตฟอร์ม ◂
      "account_reminder_settings", "account_update_reminder_settings", "account_bank_formats", "account_statement_mapping", "account_update_statement_mapping",
      "account_bank_aliases", "account_add_bank_alias", "account_remove_bank_alias", "account_integration_overview", "account_marketplace_mappings", "account_update_marketplace_mapping",
    ],
    systems: ["ACCOUNT"],
  },
  {
    // ACC T6 (เลน 2) ▸ หมวดย่อยที่ 5 ของบัญชี — งานเดินเอกสาร: สายอนุมัติ · รับสินค้า (op ที่ประกาศ tool.skill = "account_workflow") ◂
    id: "account_workflow",
    label: "บัญชี: อนุมัติเอกสาร รับสินค้า ส่งเอกสาร และงานของนักบัญชี",
    summary:
      "Accounting workflow: approval chains (who must approve, approve or reject a step, resubmit, what waits for me), goods receipts against purchase orders (receive, issue, void, turn into a purchase record), sending documents and payment reminders to customers by e-mail/LINE and who to chase, the accountant's review queue and month sign-off, and marketplace (Shopee/Lazada/TikTok Shop) settlement file imports.",
    tools: [
      "account_document_approval", "account_decide_approval", "account_submit_approval", "account_pending_approvals",
      "account_po_receipt_status", "account_create_goods_receipt", "account_issue_goods_receipt", "account_void_goods_receipt", "account_goods_receipt_to_purchase",
      // ACC T6.1 (เลน 2 · T6b) ▸ ส่งเอกสาร/เตือนชำระ (อ่าน · ข้อเสนอ) ◂
      "account_document_send_status", "account_preview_document_message", "account_send_document", "account_set_document_dispute", "account_set_contact_reminder_opt_out", "account_collections_due",
      // ACC T6.4 ▸ พื้นที่นักบัญชี: รอตรวจ · ลงนามปิดงวด (เชิญ/ถอนนักบัญชี = การควบคุมสิทธิ์ ไม่เปิดให้เลขา) ◂
      "account_accountants", "account_review_queue", "account_add_review_note", "account_resolve_review_note", "account_period_signoffs", "account_signoff_period", "account_revoke_period_signoff",
      // ACC T6.9 ▸ ตลาดออนไลน์ (ไฟล์รายงานของแพลตฟอร์ม) ◂
      "account_preview_marketplace_file", "account_import_marketplace_file", "account_marketplace_imports", "account_set_marketplace_fee_invoice", "account_post_marketplace_import", "account_void_marketplace_import",
    ],
    systems: ["ACCOUNT"],
  },
  {
    id: "inventory",
    label: "สินค้า/บริการ",
    summary: "Stock: low-stock alerts, receive goods, create items, adjust or consume stock.",
    tools: ["low_stock", "inventory_receive", "inventory_create_item", "inventory_adjust", "inventory_consume"],
    systems: ["INVENTORY"],
  },
  {
    id: "members",
    label: "สมาชิก แต้ม และรางวัล",
    summary: "Customers and loyalty: find and summarise members, what to offer them, points, rewards, vouchers, coupons; customer segments, campaign drafts, journeys, reviews, referrals and membership reports.",
    // 🔴 สองชุดในสกิลเดียว (M1.11):
    //   (ก) 8 ตัวแรก = tool รุ่นแรกที่เขียนมือใน `tools.ts` — **คงชื่อไว้ตลอดไป** (โมเดล/สกิลของลูกค้าอ้างอยู่)
    //   (ข) ที่เหลือ = generate จากทะเบียน op ของ REST ระบบสมาชิก (`MEMBER_OPS`) — เขียนเป็นตัวหนังสือ
    //       ที่นี่ด้วยเหตุผลเดียวกับบัญชี/บอร์ดงาน: ด่าน fitness F13.9 อ่าน "ไฟล์นี้" เพื่อยืนยันว่า tool ใหม่
    //       มีบ้านจริง · ความตรงกันบังคับด้วย assertSkillRegistryComplete() ที่เทียบกับ memberToolNames()
    tools: [
      // (ก) รุ่นแรก — ห้ามเปลี่ยนชื่อ
      "member_count", "member_create", "customer_search", "customer_points",
      "point_adjust", "reward_redeem", "reward_list_redemptions", "coupon_create",
      // (ข) จากทะเบียน REST — อ่าน
      "member_channels", "member_list", "member_search", "member_get", "member_activity",
      "member_duplicates", "member_field_layout", "member_source_report",
      "member_tier_list", "member_tier_simulate", "member_tier_status", "member_tier_history",
      "member_import_preview",
      // (ข) จากทะเบียน REST — เขียน (ผ่านการยืนยันของเจ้าของ)
      "member_register", "member_update", "member_set_tags", "member_link_identity",
      "member_resolve", "member_field_create", "member_consent_set",
      // (ข) จากทะเบียน REST — อันตราย (ยืนยัน 2 ชั้น)
      "member_merge", "member_tier_set_manual",
      // (ข) ชุดสอง M2.10 — อ่าน
      "member_points_balance", "member_wallet", "member_wallet_quote",
      "member_stamp_cards", "member_rewards_list", "member_giftcard_balance",
      // (ข) ชุดสอง M2.10 — เขียน (ผ่านการยืนยันของเจ้าของ)
      "member_points_credit", "member_stamps_add", "member_rewards_redeem",
      "member_vouchers_issue", "member_giftcards_sell",
      // (ข) ชุดสาม M3.10 — อ่าน (สมาชิกรายคน · กลุ่ม · แคมเปญ · journey · รีวิว · แนะนำเพื่อน · รายงาน)
      "member_summary", "member_recommend_offer", "member_history",
      "segment_list", "segment_count", "campaign_list", "campaign_stats",
      "journey_list", "journey_presets", "journey_stats",
      "review_list", "review_summary", "review_stats",
      "referral_leaderboard", "referral_stats", "report_overview", "report_rfm",
      // (ข) ชุดสาม M3.10 — เขียน (ผ่านการยืนยันของเจ้าของ · แคมเปญเกิดเป็นร่างเท่านั้น)
      "segment_save", "campaign_draft_message", "review_reply", "notification_test_send",
    ],
    systems: ["MEMBER", "POINT", "REWARD", "COUPON"],
  },
  {
    id: "booking",
    label: "นัดหมายและคิว",
    summary: "Appointments and walk-in queue: today's bookings, create an appointment, refund a deposit that is due, waiting queue, issue a queue ticket, upcoming schedule.",
    tools: ["today_appointments", "booking_create_appointment", "refund_booking_deposit", "queue_waiting", "queue_issue_ticket", "upcoming_schedule"], // SEC S1.12 ▸ + refund_booking_deposit ◂
    systems: ["BOOKING", "QUEUE"],
  },
  {
    id: "shop",
    label: "ร้านค้าออนไลน์",
    summary: "Online store orders: list pending orders, confirm an order, refund an order.",
    tools: ["shop_pending_orders", "shop_confirm_order", "shop_refund_order"],
    systems: ["SHOP"],
  },
  {
    id: "restaurant",
    label: "ร้านอาหาร",
    summary: "Restaurant floor: today's tables and orders, close a bill.",
    tools: ["restaurant_today", "restaurant_close_bill"],
    systems: ["RESTAURANT"],
  },
  {
    id: "hotel",
    label: "โรงแรมและที่พัก",
    summary: "Hotel: create a room reservation.",
    tools: ["hotel_create_reservation"],
    systems: ["HOTEL"],
  },
  {
    id: "rental",
    label: "เช่าของ",
    summary: "Rental: active rental contracts, create a rental booking.",
    tools: ["rental_active", "rental_create_booking"],
    systems: ["RENTAL"],
  },
  {
    id: "ticket",
    label: "ตั๋วและอีเวนต์",
    summary: "Event ticketing: sales per event, mark a ticket order as paid.",
    tools: ["ticket_event_sales", "ticket_mark_paid"],
    systems: ["TICKET"],
  },
  {
    id: "school",
    label: "โรงเรียนและคอร์ส",
    summary: "Courses: enroll a student, mark tuition paid.",
    tools: ["school_enroll", "school_mark_paid"],
    systems: ["SCHOOL"],
  },
  {
    id: "clinic",
    label: "คลินิก",
    summary: "Clinic: register a patient.",
    tools: ["clinic_create_patient"],
    systems: ["CLINIC"],
  },
  {
    id: "hr",
    label: "พนักงานและการลา",
    summary: "Staff: pending leave requests, approve or reject leave, add an employee.",
    tools: ["pending_leaves", "hr_decide_leave", "hr_create_employee"],
    systems: ["HR"],
  },
  {
    id: "crm",
    label: "ลูกค้ามุ่งหวังและการตลาด",
    summary: "Leads and marketing: recent leads, create a lead, launch a campaign, growth suggestions.",
    // CRM C1.10 ▸ label/summary/ลำดับ 4 ตัวแรก = ของเดิมทุกไบต์ (ร้าน CRM รุ่นเดิม + คีย์รุ่นเก่าเห็น manifest เดิม — มติผู้คุมงาน "Production v1")
    //   ต่อท้ายด้วย tool ของทะเบียน op REST CRM อีก 13 ตัว (R-E.4 รวม crm_create_lead = 14) — คีย์ต้องมี scope `crm.*` จึงเห็น ◂
    tools: [
      "recent_leads", "crm_create_lead", "marketing_create_campaign", "growth_recommendations",
      "crm_search", "crm_contact_360", "crm_company_360", "crm_deal_360", "crm_pipeline_summary", "crm_forecast", "crm_records_query",
      "crm_create_company", "crm_create_deal", "crm_move_deal", "crm_update_deal", "crm_log_activity", "crm_convert",
      // CRM C2.11 ▸ ชุดที่สอง 10 ตัว (R-E.4) — `crm_records_query` นับอยู่ในบรรทัดข้างบนแล้ว (op เดียวกัน) ⇒ ที่นี่ 9 ชื่อ
      //   อ่านทันที: crm_email_thread · crm_score_explain · crm_stale_deals · crm_activities_due
      //   ร่างเท่านั้น (ไม่เคยกลายเป็นการส่ง): crm_draft_email
      //   ข้อเสนอให้คนกดยืนยัน: crm_send_email · crm_enroll_sequence · crm_assign · crm_set_next_step ◂
      "crm_email_thread", "crm_score_explain", "crm_stale_deals", "crm_activities_due", "crm_draft_email",
      "crm_send_email", "crm_enroll_sequence", "crm_assign", "crm_set_next_step",
      // CRM C3.4 ▸ ชุดสุดท้าย 9 ตัว (addendum ข้อ 1 · รวม 32): อ่านทันที crm_deals_at_risk · crm_reports · crm_quota_progress · crm_commissions_mine
      //   ข้อเสนอให้คนกดยืนยัน: crm_issue_quotation · crm_stop_sequence · crm_create_record · crm_update_record · crm_create_task_card ◂
      "crm_deals_at_risk", "crm_reports", "crm_quota_progress", "crm_commissions_mine",
      "crm_issue_quotation", "crm_stop_sequence", "crm_create_record", "crm_update_record", "crm_create_task_card",
    ],
    systems: ["CRM", "MARKETING"],
  },
  {
    id: "tasks",
    label: "งานและบอร์ด",
    summary:
      "Task boards (Kanban): list boards and what is on them, board summaries, search cards across boards, read one card in full (card detail), one person's task inbox, jot a task into the inbox, overdue and workload reports, list a board's automation rules, create boards and cards, create a card from a chat thread, move cards between columns, edit or complete a card, set due dates, assign people, set labels, add checklists and comments, archive a card.",
    // 🔴 K1.15: รายชื่อนี้ต้องตรงกับ op ที่ประกาศ `tool` ในทะเบียน API บอร์ดงานเป๊ะ ๆ
    //    เขียนเป็นตัวหนังสือด้วยเหตุผลเดียวกับสกิลบัญชี: ด่าน fitness F13.3 อ่าน "ไฟล์นี้"
    //    ความตรงกันบังคับด้วย assertSkillRegistryComplete() ที่เทียบกับ kanbanToolNames() ทุกครั้ง
    //    ⚠️ 3 ชื่อแรกเป็นชื่อเดิมตั้งแต่ WO-0045/W5B-R1 — ห้ามเปลี่ยน (ลูกค้า/ข้อสอบเก่าอ้างอยู่)
    tools: [
      // อ่าน
      "kanban_my_tasks", "kanban_list_boards", "kanban_get_board", "kanban_board_summary",
      "kanban_list_cards", "kanban_search_cards",
      // K2.12: อ่าน — รายงาน + รายการกฎอัตโนมัติ
      "kanban_overdue_report", "kanban_workload_report", "kanban_list_rules",
      // K3.5: อ่าน — การ์ดฉบับเต็ม (ข้อความล้วน + เช็คลิสต์ + ความเห็น + การเชื่อมข้อมูล)
      "kanban_card_detail",
      // เขียน (ผ่านการยืนยันของเจ้าของ)
      "kanban_create_board", "kanban_create_card", "kanban_update_card", "kanban_move_card",
      "kanban_complete_card", "kanban_assign_card", "kanban_set_labels", "kanban_add_checklist",
      "kanban_add_comment",
      // K2.12: เขียน — จดงานเข้ากล่องงานเข้า (ข้อเสนอเสมอ ไม่เคยเขียนตรง)
      "kanban_inbox_add",
      // K3.5: เขียน — ตั้งกำหนดส่ง · เปิดงานจากบทสนทนาแชท (ตัวหลังไม่มี endpoint REST — ดู kanban-op-from-chat.ts)
      "kanban_set_due", "kanban_card_from_chat",
      // อันตราย (ยืนยัน 2 ชั้น)
      "kanban_archive_card",
    ],
    systems: ["KANBAN"],
  },
  {
    id: "approvals",
    label: "สายอนุมัติ",
    summary: "Approval flow: requests waiting on me, approve or reject a request.",
    tools: ["approvals_pending", "approval_decide"],
  },
  {
    id: "chat",
    label: "แชทลูกค้า",
    summary: "Customer chat: conversations with unread messages; propose a message to a customer linked to a member/CRM record (sent only after approval).",
    tools: ["chat_unread_conversations", "send_customer_message"], // SEC S1.12 ▸ + ข้อเสนอส่งถึงลูกค้า ◂
    systems: ["CHAT"],
  },
  {
    id: "knowledge",
    label: "คลังความรู้",
    summary: "Knowledge base: write an article, save a durable business fact learned in conversation.",
    tools: ["kb_create_article", "kb_auto_save"],
  },
  {
    id: "automation",
    label: "งานประจำและระบบอัตโนมัติ",
    summary: "Automation: schedule a recurring AI task, create an event-triggered rule.",
    tools: ["schedule_task", "automation_create_rule"],
  },
  {
    // CAL1.7 ▸ ปฏิทินส่วนตัว (เตือนฉัน/นัดส่วนตัว) — เฉพาะห้องเลขา ◂
    id: "calendar",
    label: "ปฏิทินส่วนตัว",
    summary: "Personal calendar: change, cancel or list the user's own reminders and appointments (confirm a draft repeating reminder).",
    // calendar_b ▸ review b m1: ทั้ง 5 ตัวอยู่สกิลนี้ — ห้องเลขา (AiRoom) เท่านั้นที่เห็นสกิล · service ยื่น calendar_add/calendar_agenda ตั้งแต่รอบแรกในห้องเลขา (CALENDAR_ROOM_CORE) ◂
    tools: ["calendar_add", "calendar_agenda", "calendar_update", "calendar_cancel", "calendar_list"],
  },
  {
    id: "memory",
    label: "ความจำผู้ช่วย",
    summary: "Assistant memory: forget a previously remembered fact.",
    tools: ["forget_fact"],
  },
];

/**
 * เครื่องมือ meta สำหรับโหลดสกิล — อยู่ชั้น service ไม่ใช่ tool ธุรกิจ (ไม่แตะฐานข้อมูล)
 * enum ใส่เฉพาะสกิลที่ยังไม่โหลด → AI เลือกผิดชื่อไม่ได้ และไม่สั่งโหลดซ้ำ
 */
export function LOAD_SKILL_TOOL(availableIds: string[]) {
  return {
    name: "load_skill",
    description:
      "Load one or more skills to get their tools. Call this first when the request needs a capability you don't have a tool for yet. Tools become callable on the next step.",
    parameters: {
      type: "object",
      properties: {
        skills: {
          type: "array",
          description: "Skill ids to load",
          items: { type: "string", enum: availableIds },
        },
      },
      required: ["skills"],
      additionalProperties: false,
    },
  };
}

/** ชื่อ tool → สกิลที่สังกัด (null = อยู่ในแกนกลาง) */
export function skillOfTool(toolName: string): Skill | null {
  return SKILLS.find((s) => s.tools.includes(toolName)) ?? null;
}

export function skillById(id: string): Skill | null {
  return SKILLS.find((s) => s.id === id) ?? null;
}

/**
 * สกิลที่ร้านนี้เห็น — กรองตามระบบที่เปิดใช้จริง
 * ร้านตัดผมไม่ควรเห็นเครื่องมือโรงแรม/โรงเรียน ทั้งเปลืองและทำให้ AI เลือกผิด
 * สกิลที่ไม่ระบุ systems = เห็นเสมอ (สายอนุมัติ/คลังความรู้/งานอัตโนมัติ/ความจำ)
 */
export function skillsForTenant(openedSystemTypes: string[]): Skill[] {
  const opened = new Set(openedSystemTypes);
  return SKILLS.filter((s) => !s.systems || s.systems.some((t) => opened.has(t)));
}

/**
 * tool ตัวนี้ "คีย์ API ใบนี้" เรียกได้ไหม (WO E2)
 *
 * ปัจจุบันมีสกิลเดียวที่ผูก scope รายเครื่องมือคือ `account` — เพราะทะเบียน op ของ REST บัญชี
 * ประกาศ `action` (= permission key) ไว้ให้ทุกตัวอยู่แล้ว จึง derive ได้โดยไม่ต้องมีตารางที่สอง
 * สกิลอื่นยังไม่มีแผนที่ tool → permission key ⇒ ยังคงพฤติกรรมเดิม (คีย์ที่ยืนยันตัวตนได้เรียกได้)
 */
export function toolAllowedForApiKey(
  toolName: string,
  scopes: string[],
  // CRM C1.10 ▸ ร้านที่ระบบ CRM ยังเป็นรุ่นเดิม: `crm_create_lead` เปิดให้ทุกคีย์เหมือนก่อน C1.10 (ผู้เรียกคำนวณด้วย crmApi.crmLegacyLeadOpen) ◂
  opts: { crmLegacyLead?: boolean } = {},
): boolean {
  // สกิลที่ผูก scope รายเครื่องมือแล้วมี 3 สกิล: `account` (WO E2) · `tasks` (K1.15) · `members` (M1.11)
  // ทุกตัว derive จาก `op.action` ของทะเบียน API ของตัวเอง · tool นอกสามสกิลนี้คืน true ทั้งหมด
  return (
    accountToolAllowedForScopes(toolName, scopes) &&
    kanbanToolAllowedForScopes(toolName, scopes) &&
    memberToolAllowedForScopes(toolName, scopes) &&
    // CRM C1.10 ▸ AUDIT H1: คีย์ที่ไม่มี `crm.*` ใช้ tool ของ CRM ไม่ได้เลย (รวม crm_create_lead รุ่นเดิม) ◂
    ((opts.crmLegacyLead === true && toolName === "crm_create_lead") || crmApi.crmToolAllowedForScopes(toolName, scopes)) &&
    // POS P3.9 ▸ R1 มติ 1 (แทนตาราง POS P2.13): tool ของสกิล `sales` ⇐ `op.action` ของทะเบียน POS (sales_summary/sales_by_day ⇐ pos.report.view ·
    //   void_sale ⇐ pos.sale.void · …) · pos_create_sale (เขียนมือ) ⇐ pos.sale.create · คีย์กลางรุ่นเดิม (scope []) ใช้ชื่อเดิมได้ตามเดิม (CD-7) ◂
    posToolAllowedForScopes(toolName, scopes)
  );
}

/**
 * เครื่องมือของสกิลนี้ที่คีย์ใบนี้เรียกได้จริง (manifest ต้องไม่โฆษณาสิ่งที่เรียกแล้วโดนปฏิเสธ)
 * ว่างเปล่า = คีย์ไม่มีสิทธิ์แตะสกิลนี้เลย ⇒ route ตอบ 404 เหมือนสกิลไม่มีอยู่
 */
export function skillToolsForApiKey(skill: Skill, scopes: string[], opts: { crmLegacyLead?: boolean } = {}): string[] {
  return skill.tools.filter((n) => toolAllowedForApiKey(n, scopes, opts));
}

/**
 * สารบัญสกิลที่ฉีดเข้า system prompt — สั้นที่สุดเท่าที่ยังชี้ทางถูก
 * ภาษาอังกฤษล้วน: วัดแล้วไทยกิน token ~4 เท่าของอังกฤษ และส่วนนี้อยู่ใน context ทุกคำขอ
 */
export function skillIndexPrompt(skills: Skill[]): string {
  if (skills.length === 0) return "";
  const lines = skills.map((s) => `- ${s.id}: ${s.summary}`);
  return [
    "AVAILABLE SKILLS (tools are not loaded yet — call load_skill first, then use the tools it returns):",
    ...lines,
    'Load only what the current request needs. You may load several at once: load_skill({"skills":["sales","inventory"]}).',
  ].join("\n");
}

/** รวมชื่อ tool ของหลายสกิล (ไม่ซ้ำ) */
export function toolNamesOfSkills(ids: string[]): string[] {
  const out = new Set<string>();
  for (const id of ids) for (const n of skillById(id)?.tools ?? []) out.add(n);
  return [...out];
}

/**
 * ด่านความครบถ้วน — ทุก tool ในทะเบียนต้องอยู่ในแกนกลางหรือสกิล **พอดี 1 ที่**
 * เรียกตอน boot + ข้อสอบ · โยน error พร้อมชื่อที่ผิด (ไม่ปล่อยผ่านเงียบ ๆ)
 */
export function assertSkillRegistryComplete(): void {
  const all = toolRegistry().map((t) => t.def.name);
  const core = new Set<string>(CORE_TOOLS);
  const problems: string[] = [];

  for (const name of all) {
    const inCore = core.has(name);
    const owners = SKILLS.filter((s) => s.tools.includes(name));
    if (inCore && owners.length > 0) problems.push(`${name}: อยู่ทั้งแกนกลางและสกิล ${owners.map((o) => o.id).join(",")}`);
    else if (!inCore && owners.length === 0) problems.push(`${name}: ไม่ได้อยู่ในสกิลใดเลย`);
    else if (owners.length > 1) problems.push(`${name}: อยู่หลายสกิล (${owners.map((o) => o.id).join(",")})`);
  }
  // ชื่อในทะเบียนสกิลที่ไม่มี tool จริงรองรับ = สะกดผิด/ลบ tool แล้วลืมลบชื่อ
  const known = new Set(all);
  for (const s of SKILLS) for (const n of s.tools) if (!known.has(n)) problems.push(`สกิล ${s.id} อ้าง tool ที่ไม่มีจริง: ${n}`);
  for (const n of core) if (!known.has(n)) problems.push(`แกนกลางอ้าง tool ที่ไม่มีจริง: ${n}`);

  // สกิลบัญชี generate มาจากทะเบียน op — รายชื่อในไฟล์นี้ต้องตรงกับทะเบียน "ไม่ขาดไม่เกิน"
  // (ใส่ tool ให้ op แล้วลืมเติมชื่อที่นี่ = ผู้ช่วยเรียกไม่ได้และเงียบสนิท — บทเรียนเดียวกับ F10)
  // ACC T7.1 ▸ บัญชีแบ่งเป็นสกิลหลัก `account` + หมวดย่อย `account_*` — แต่ละ tool ต้องอยู่ในสกิลที่ op ประกาศ (`tool.skill` · ไม่ระบุ = account) ◂
  const accountSkills = SKILLS.filter((s) => s.id === "account" || s.id.startsWith("account_"));
  const declared = new Set(accountSkills.flatMap((s) => s.tools));
  const fromRegistry = accountToolNames();
  const missing = fromRegistry.filter((n) => !declared.has(n));
  const extra = [...declared].filter((n) => !fromRegistry.includes(n));
  if (missing.length > 0) problems.push(`สกิลบัญชี (account/account_*) ขาด tool ของทะเบียน: ${missing.join(", ")}`);
  if (extra.length > 0) problems.push(`สกิลบัญชี (account/account_*) มี tool ที่ทะเบียนไม่มีแล้ว: ${extra.join(", ")}`);
  for (const [name, skillId] of accountToolSkillMap()) {
    const owner = accountSkills.find((s) => s.tools.includes(name));
    if (owner && owner.id !== skillId) problems.push(`${name}: op ประกาศสกิล ${skillId} แต่ลงทะเบียนไว้ที่ ${owner.id}`);
  }

  // สกิลบอร์ดงาน (K1.15) — เงื่อนไขเดียวกับบัญชี: รายชื่อในไฟล์นี้ต้องตรงกับทะเบียน op "ไม่ขาดไม่เกิน"
  const declaredKanban = new Set(SKILLS.find((s) => s.id === "tasks")?.tools ?? []);
  const fromKanbanRegistry = kanbanToolNames();
  const missingKanban = fromKanbanRegistry.filter((n) => !declaredKanban.has(n));
  const extraKanban = [...declaredKanban].filter((n) => !fromKanbanRegistry.includes(n));
  if (missingKanban.length > 0) problems.push(`สกิล tasks ขาด tool ของทะเบียน: ${missingKanban.join(", ")}`);
  if (extraKanban.length > 0) problems.push(`สกิล tasks มี tool ที่ทะเบียนไม่มีแล้ว: ${extraKanban.join(", ")}`);

  // สกิลสมาชิก (M1.11) — เงื่อนไขเดียวกัน **แต่ทางเดียว**: ทุกชื่อในทะเบียน op ต้องอยู่ในสกิล
  // (ไม่ตรวจ "เกิน" เพราะสกิลนี้ถือ tool รุ่นแรก 8 ตัวที่เขียนมือไว้ตั้งแต่ก่อนมีทะเบียน — ดู skills `members`)
  const declaredMember = new Set(SKILLS.find((s) => s.id === "members")?.tools ?? []);
  const missingMember = memberToolNames().filter((n) => !declaredMember.has(n));
  if (missingMember.length > 0) problems.push(`สกิล members ขาด tool ของทะเบียน: ${missingMember.join(", ")}`);

  // CRM C1.10 ▸ สกิล crm — ทุกชื่อในทะเบียน op ของ CRM ต้องอยู่ในสกิล (ทางเดียว: สกิลนี้ถือ tool รุ่นแรก 3 ตัวด้วย) ◂
  const declaredCrm = new Set(SKILLS.find((s) => s.id === "crm")?.tools ?? []);
  const missingCrm = crmApi.crmToolNames().filter((n) => !declaredCrm.has(n));
  if (missingCrm.length > 0) problems.push(`สกิล crm ขาด tool ของทะเบียน: ${missingCrm.join(", ")}`);
  // POS P3.9 ▸ R1: ทุกชื่อในทะเบียน op ของ POS ต้องอยู่ในสกิล sales (ทางเดียว: สกิลนี้ถือ tool เขียนมือ 4 ตัวด้วย) ◂
  const declaredPos = new Set(SKILLS.find((s) => s.id === "sales")?.tools ?? []);
  const missingPos = posToolInfos().map((t) => t.name).filter((n) => !declaredPos.has(n));
  if (missingPos.length > 0) problems.push(`สกิล sales ขาด tool ของทะเบียน POS: ${missingPos.join(", ")}`);

  if (problems.length > 0) {
    throw new Error(`ทะเบียนสกิลไม่ครบ/ขัดกัน:\n  - ${problems.join("\n  - ")}`);
  }
}
