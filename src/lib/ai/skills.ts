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
import { HR_OP_SKILLS, hrToolAllowedForScopes, hrToolInfos } from "@/lib/modules/hr/api/tools"; // HRAPI-0 ◂
import { toolRegistry } from "./tools";
import type { LekhaScreenName } from "@/lib/api/lekha-contract";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H1-R1 ◂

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
  /** ACC T7.9 ▸ โหลดสกิลนี้ = โหลดสกิลเหล่านี้ด้วย (หมวดบัญชี `account_*` → แกน `account`) · ไม่ระบุ = โหลดตัวเดียว ◂ */
  alsoLoads?: string[];
  /**
   * AI-COVERAGE (20 ธ.ค.) ▸ false = ไม่ขึ้นบรรทัดของตัวเองในสารบัญสกิล (ติดทุกคำขอ — qc-ai-skills SK-3.3 เพดาน 1,500 ตัวอักษร) ·
   * ชื่อหมวดไปต่อท้ายบรรทัดของสกิลที่มัน alsoLoads ("More tools: …") · ยังอยู่ใน enum ของ load_skill + manifest /api/v1/ai/skills ตามเดิม ◂
   */
  listed?: false;
  /** (REVIEW-FIX S7) 3–6 คำอังกฤษบอกว่าหมวดย่อยนี้ครอบอะไร — ต่อท้ายชื่อในสารบัญ ("members_offers (tiers, vouchers, coupons)") ให้โมเดลเลือกโหลดถูกโดยไม่ต้องเดา */
  keywords?: string;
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

// HRAPI-0 ▸ สกิลที่ยังไม่มีเครื่องมือ (บ้านที่เตรียมไว้ให้ใบถัดไป) ไม่ถูกยื่น/โฆษณา — ใส่ชื่อเครื่องมือตัวแรกเมื่อไร สกิลโผล่เอง ◂
const SKILL_TABLE: Skill[] = [
  {
    id: "sales",
    label: "ขายหน้าร้านและการเงิน",
    summary: "Point of sale: bills, voids, sales by day, best sellers, shifts, prices, sold-out items, purchase orders, expenses, finances.",
    // POS P3.9 ▸ R1 มติ 1: 6 ตัวเดิม (ชื่อคงที่) + 9 ตัวใหม่ — 11 ตัวมาจาก op ที่ประกาศ tool ใน POS_OPS (assertSkillRegistryComplete ตรวจไม่ขาด) · pos_draft_po เขียนมือ ◂
    tools: [
      "sales_summary", "sales_by_day", "pos_create_sale", "void_sale", "record_expense", "financial_summary",
      "pos_top_products", "pos_shift_report", "pos_shift_now", "pos_anomalies", "pos_hourly", "pos_find_product", "pos_set_price", "pos_set_availability", "pos_draft_po",
    ],
    systems: ["POS", "ACCOUNT"],
  },
  // ACC T7.9 ▸ บัญชีแบ่งเป็นแกน `account` + 13 หมวด (ledger/wo-notes/T7.9-token-cost.md) — เดิมสกิล account 107 เครื่องมือ ≈ 51k token ต่อรอบ
  //   🔴 รายชื่อต้องตรงกับ op ที่ประกาศ `tool` (`tool.skill` · ไม่ระบุ = account) ในทะเบียน API บัญชีเป๊ะ ๆ — เขียนเป็นตัวหนังสือเพราะ
  //   ด่าน fitness F13.3 อ่าน "ไฟล์นี้" · ความตรงกันบังคับด้วย assertSkillRegistryComplete() · เพดานต่อสกิล ACCOUNT_SKILL_BUDGET (F13.18)
  //   หมวด `account_*` ประกาศ alsoLoads ["account"] ⇒ โหลดหมวดเดียวได้แกนติดมาเอง ◂
  {
    id: "account",
    label: "บัญชี",
    summary:
      "Accounting core, loaded with every account_* skill: dashboard, today's to-do digest, find documents, contacts and products, read one document, statements and tax reports (P&L, balance sheet, trial balance, cash flow, VAT PP30, aging, ledgers), cash/bank balances, filing deadlines, legal values and warning codes. Load alone to answer questions; load an account_* skill to act.",
    tools: [
      "account_dashboard", "account_list_documents", "account_get_document", "account_search_contacts", "account_get_contact",
      "account_search_products", "account_report", "account_finance_balances", "account_legal_lookup", "account_legal_warnings",
      "account_tax_deadlines", "account_settings", "account_tax_settings", "account_daily_digest",
    ],
    systems: ["ACCOUNT"],
  },
  {
    id: "account_documents",
    label: "บัญชี: เอกสารขายและซื้อ",
    summary:
      "Sales and purchase documents: create a quotation, invoice, receipt, credit/debit note, expense or purchase order; edit or delete drafts; issue, convert, approve, void, e-mail, print link (copy); answer quotations; receive vendor tax invoices; replace a tax invoice; tags, files, branch.",
    tools: [
      "account_create_document", "account_issue_document", "account_convert_document", "account_approve_document", "account_void_document",
      "account_email_document", "account_parse_quick_create", "account_document_legal_warnings", "account_update_draft", "account_delete_draft",
      "account_respond_quotation", "account_reject_document", "account_receive_tax_invoice", "account_set_document_tags", "account_document_files",
      "account_remove_document_file", "account_replace_tax_invoice", "account_set_document_branch", "account_set_discount_funder",
      "account_document_print_link", // AI-COVERAGE ▸ ลิงก์หน้าพิมพ์ (สำเนาเสมอ) ◂
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_records",
    label: "บัญชี: ผู้ติดต่อ เอกสารประจำ ไฟล์",
    summary:
      "Contacts (create, edit, merge, archive, link), tax id lookup, recurring documents, files and CSV import.",
    tools: [
      "account_create_contact", "account_update_contact", "account_merge_contacts", "account_archive_contact", "account_restore_contact",
      "account_merge_candidates", "account_dismiss_merge", "account_link_contact", "account_contact_link_suggestions", "account_lookup_tax_id",
      "account_list_recurring", "account_recurring_runs", "account_create_recurring", "account_update_recurring", "account_pause_recurring",
      "account_delete_recurring", "account_run_recurring_now", "account_list_files", "account_update_file", "account_upload_file",
      "account_import_csv",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_stock",
    label: "บัญชี: สินค้าและสต็อก",
    summary:
      "Products and stock: create or edit products and bundles, opening stock, stock movements, goods issue, waste, deemed sales, goods report.",
    tools: [
      "account_create_product", "account_get_product", "account_product_movements", "account_product_bundle", "account_opening_stock",
      "account_update_product", "account_archive_product", "account_set_product_bundle", "account_add_opening_stock",
      "account_approve_stock_document", "account_issue_goods", "account_stock_issue_reasons", "account_goods_report", "account_waste_log",
      "account_set_waste_evidence", "account_deemed_sales",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_payments",
    label: "บัญชี: รับและจ่ายชำระ",
    summary:
      "Payments against documents: record or void a payment, payment links and PromptPay requests, group payments, deposits (apply, refund, forfeit), payment-list files in the shop's own format (preview, keep, mark as given to the bank; nothing is sent to a bank) and vendor bank details.",
    tools: [
      "account_record_payment", "account_void_payment", "account_list_payments", "account_create_payment_link", "account_list_payment_requests",
      "account_create_payment_request", "account_confirm_payment_request", "account_cancel_payment_request", "account_group_payment_candidates",
      "account_record_group_payment", "account_void_group_payment", "account_document_deposits", "account_apply_deposits",
      "account_deposit_settlement", "account_refund_deposit", "account_forfeit_deposit", "account_set_deposit_kind",
      // ACC T6.10 ▸ ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) · บัญชีรับเงินของผู้ขาย ◂
      "account_preview_payment_file", "account_prepare_payment_file", "account_payment_files", "account_mark_payment_file_sent", "account_void_payment_file",
      "account_set_contact_payee_bank",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_money",
    label: "บัญชี: เงินสด ธนาคาร เช็ค",
    summary:
      "Cash and bank accounts, statements, cash calendar, transfers, petty cash, cheques.",
    tools: [
      "account_get_finance_account", "account_finance_statement", "account_finance_overview", "account_cash_calendar", "account_petty_cash",
      "account_create_finance_account", "account_update_finance_account", "account_archive_finance_account", "account_set_finance_opening",
      "account_petty_cash_top_up", "account_petty_cash_reimburse", "account_transfer_funds", "account_list_cheques", "account_get_cheque",
      "account_create_cheque", "account_deposit_cheque", "account_clear_cheque", "account_bounce_cheque", "account_void_cheque",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_reconcile",
    label: "บัญชี: กระทบยอดธนาคาร",
    summary:
      "Bank reconciliation: import a bank statement (bank formats, column mapping), match lines or accept suggested matches, remembered payer names, confirm or reopen a month.",
    tools: [
      "account_reconcile_channels", "account_reconcile_status", "account_import_bank_statement", "account_auto_match_statement",
      "account_match_statement_line", "account_unmatch_statement_line", "account_skip_statement_line", "account_statement_line_entry",
      "account_confirm_reconciliation", "account_reopen_reconciliation",
      // ACC T6.3 (เลน 2 · ย้ายบ้านตอน merge) ▸ จับคู่พร้อมความมั่นใจ · รับข้อเสนอ · รูปแบบ/การจับคอลัมน์ไฟล์ธนาคาร · ชื่อผู้โอน ◂
      "account_smart_match_statement", "account_accept_match_proposal", "account_bank_formats", "account_statement_mapping", "account_update_statement_mapping",
      "account_bank_aliases", "account_add_bank_alias", "account_remove_bank_alias",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_vat",
    label: "บัญชี: ภาษีมูลค่าเพิ่ม",
    summary:
      "VAT: parked output VAT, pending or non-claimable input VAT, purchase tax report, PP30 filing marks and additional returns, VAT registration threshold, e-Tax, branches.",
    tools: [
      "account_parked_vat", "account_release_parked_vat", "account_revenue_without_vat", "account_pending_input_vat", "account_purchase_tax_report",
      "account_input_vat_not_claimable", "account_file_vat_return", "account_file_vat_additional", "account_set_vat_credit_carry",
      "account_vat_threshold", "account_filed_differences", "account_unfile_vat", "account_etax_status", "account_etax_send",
      "account_etax_record_stamped", "account_update_etax_settings", "account_etax_settings", "account_branches", "account_branch_tax_report",
      "account_update_branches",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_wht",
    label: "บัญชี: ภาษีหัก ณ ที่จ่าย",
    summary:
      "Withholding tax: rate for a payment, 50 Tawi certificates (issue, replace), PND1/2/3/53/54 reports and filing marks, certificates owed by customers.",
    tools: [
      "account_wht_summary", "account_wht_context", "account_wht_pnd_report", "account_wht_pnd1k", "account_wht_filing_state",
      "account_wht_credits_owed", "account_wht_replace_cert", "account_wht_additional_filing", "account_wht_mark_received",
      "account_wht_unmark_received", "account_get_wht_cert", "account_wht_credits", "account_wht_filings", "account_issue_wht_cert",
      "account_wht_mark_filed", "account_wht_unmark_filed",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_ledger",
    label: "บัญชี: สมุดรายวัน ผังบัญชี สินทรัพย์",
    summary:
      "Journal entries (post, approve, reverse, flag), chart of accounts and posting mappings, fixed assets and depreciation.",
    tools: [
      "account_list_journal", "account_chart_of_accounts", "account_get_journal", "account_post_journal", "account_approve_journal",
      "account_reverse_journal", "account_flag_journal", "account_create_ledger_account", "account_update_ledger_account",
      "account_set_ledger_account_active", "account_mappings", "account_doc_type_accounts", "account_set_mapping", "account_set_doc_type_account",
      "account_assets", "account_get_asset", "account_depreciation_preview", "account_register_asset", "account_dispose_asset",
      "account_run_depreciation", "account_set_asset_tax_class",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_close",
    label: "บัญชี: ตรวจสมุดและปิดงวด",
    summary:
      "Audit the books and fix findings (for example approve a journal entry that is still waiting for approval), postings from POS and other systems that failed or are stuck (list, retry, acknowledge), month-close checklist and pack, close or reopen a period, change history, report e-mails, equity statement, year-end statements laid out on the DBD line items (an export for the bookkeeper, not a filing file).",
    tools: [
      "account_audit_run", "account_audit_findings", "account_audit_dismiss", "account_audit_reopen", "account_audit_propose_fix",
      "account_month_close_status", "account_month_close_prepare", "account_list_periods", "account_period_checklist", "account_close_period",
      "account_reopen_period", "account_audit_changes", "account_email_report", "account_equity_statement", "account_set_statement_meeting",
      "account_dbd_export", // ACC T6.13 ▸ ส่งออกงบตามผังสำหรับกรอก DBD e-Filing (อ่าน) ◂
      "account_posting_issues", "account_retry_postings", "account_acknowledge_postings", // AI-COVERAGE ▸ คิวลงบัญชีจากระบบอื่นที่ค้าง ◂
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_tax",
    label: "บัญชี: ภาษีเงินได้และค่ากฎหมาย",
    summary:
      "Income tax items and legal settings: add-back expenses, tax checks, bad debts, stamp duty, records retention, deferred revenue, dorm deposits, loyalty points, entity kind and legal value tables.",
    tools: [
      "account_tax_add_back", "account_set_tax_add_back", "account_tax_checks", "account_bad_debt", "account_write_off_bad_debt",
      "account_set_doubtful_allowance", "account_recover_bad_debt", "account_void_bad_debt_recovery", "account_set_stamp_duty_ref",
      "account_books_retention", "account_compliance_values", "account_update_compliance_values", "account_update_tax_settings", "account_set_vat_rounding", "account_deferrals",
      "account_create_deferral", "account_recognize_deferrals", "account_cancel_deferral", "account_dorm_deposit_check", "account_points_outstanding",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_settings",
    label: "บัญชี: ตั้งค่าสมุดบัญชี",
    summary:
      "Book settings: business details, document numbering and notes, tags, accounting policy, connections to other systems and integration overview, assistant limits, settings history.",
    tools: [
      "account_policy", "account_document_settings", "account_connections", "account_settings_audit", "account_update_business_settings",
      "account_update_document_settings", "account_set_next_doc_no", "account_create_tag", "account_update_policy", "account_connect_system",
      "account_update_connection", "account_disconnect_system", "account_assistant_limits", "account_set_assistant_limits",
      "account_integration_overview", // ACC T6.8 (เลน 2) ▸ ภาพรวมการเชื่อมต่อ (อ่าน) ◂
      "account_update_dbd_mapping", // ACC T6.13 ▸ จับคู่บัญชีกับบรรทัดผังงบ DBD (ข้อเสนอ) ◂
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_daily",
    label: "บัญชี: งานประจำวันของเลขา",
    summary:
      "Daily work: turn inbox bills into expense drafts (input VAT claim mode, withholding hint), draft a quotation or invoice from a sales request, follow up overdue customers, POS bills not posted and shift cash differences.",
    tools: [
      "account_inbox_draft_expenses", "account_sales_draft", "account_collections_followup", "account_inbox", "account_inbox_create_expense",
      "account_read_bill_image", "account_pos_unposted", "account_pos_daily_recon", "account_pos_shift_variances", "account_post_shift_variances",
      "account_set_collection_hold", "account_clear_collection_hold", // ACC T7.9 Job C ▸ พักการตามหนี้ ◂
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  // ACC merge เลน 1 × เลน 2 (19 พ.ย.) ▸ เครื่องมือ T6 ของเลน 2 (เดิมหมวด account_workflow 28 + records/ledger/money/settings เพดาน 40)
  //   ย้ายบ้านเข้าโครง 13 หมวดของ T7.9 + 5 หมวดใหม่ด้านล่าง (≤25 เครื่องมือ · ≤8k token) — ledger/wo-notes/T7.9-token-cost.md §7 ◂
  {
    id: "account_advanced",
    label: "บัญชี: สกุลเงิน แม่แบบใบพิมพ์ กติกาอนุมัติ",
    summary:
      "Advanced book settings: foreign currency (rate source, document currency, open foreign balances, month-end revaluation), print templates, English prints, stamp and signature images, approval chain rules, project and cost centre codes, goods receipt tolerances.",
    tools: [
      "account_fx_settings", "account_update_fx_settings", "account_fx_open_items", "account_fx_revalue", "account_set_document_currency",
      "account_print_templates", "account_update_print_templates", "account_set_print_image", "account_set_document_print_template", "account_approval_settings",
      "account_update_approval_settings", "account_dimensions", "account_update_dimensions", "account_gr_settings", "account_update_gr_settings",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_approvals",
    label: "บัญชี: อนุมัติเอกสาร รับสินค้า โครงการ",
    summary:
      "Approval chains in use (what waits for me, approve or reject a step, resubmit), goods receipts against purchase orders (receive, issue, void, turn into a purchase record), project or cost centre of a document, profit and loss by project.",
    tools: [
      "account_document_approval", "account_decide_approval", "account_submit_approval", "account_pending_approvals", "account_po_receipt_status",
      "account_create_goods_receipt", "account_issue_goods_receipt", "account_void_goods_receipt", "account_goods_receipt_to_purchase", "account_set_document_dimensions",
      "account_pl_by_dimension",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_sending",
    label: "บัญชี: ส่งเอกสาร เตือนชำระ",
    summary:
      "Send a document or a payment reminder to a customer by e-mail or LINE (preview first), send history, who is due for a reminder, automatic reminder rules, customer opt-out.",
    tools: [
      "account_document_send_status", "account_preview_document_message", "account_send_document", "account_set_contact_reminder_opt_out", "account_collections_due",
      "account_reminder_settings", "account_update_reminder_settings",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_accountant",
    label: "บัญชี: งานของนักบัญชี",
    summary:
      "Accountant workspace: who has accountant access, review queue and review notes, month sign-off by the accountant or owner.",
    tools: [
      "account_accountants", "account_review_queue", "account_add_review_note", "account_resolve_review_note", "account_period_signoffs",
      "account_signoff_period", "account_revoke_period_signoff",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "account_marketplace",
    label: "บัญชี: ตลาดออนไลน์",
    summary:
      "Marketplace settlement files (Shopee, Lazada, TikTok Shop): column mapping and payout account, preview and import a file, fee tax invoice status, post or void an import.",
    tools: [
      "account_marketplace_mappings", "account_update_marketplace_mapping", "account_preview_marketplace_file", "account_import_marketplace_file", "account_marketplace_imports",
      "account_set_marketplace_fee_invoice", "account_post_marketplace_import", "account_void_marketplace_import",
    ],
    systems: ["ACCOUNT"],
    alsoLoads: ["account"],
  },
  {
    id: "inventory",
    label: "สินค้า/บริการ",
    summary: "Products and stock: search items, movements, low stock; receive, create, adjust, transfer; edit or archive.",
    tools: [
      "low_stock", "inventory_receive", "inventory_create_item", "inventory_adjust", "inventory_consume",
      // MCP batch A ▸ อ่าน (คีย์ = canReadInventory ของหน้าคลัง) ◂
      "inventory_search_items", "inventory_get_item", "inventory_item_movements", "inventory_stock_summary",
      // MCP batch B ▸ เสนอ: แก้ข้อมูลสินค้า (ราคาบริการแยกบรรทัดในข้อเสนอ) · โอนระหว่างคลัง · เก็บถาวร ◂
      "inventory_update_item", "inventory_transfer_stock", "inventory_archive_item",
    ],
    systems: ["INVENTORY"],
  },
  {
    id: "members",
    label: "สมาชิก แต้ม และรางวัล",
    summary: "Customers and loyalty: find members, what to offer, campaign drafts, journeys, reviews, referrals, reports.",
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
      // TAXOPT2 งาน 4 ▸ เขียน (ผ่านการยืนยันของเจ้าของ) — ชนิดบัตร (VAT) · การคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT
      "member_giftcards_settings_set", "member_giftcards_prereg_vat",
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
  // AI-COVERAGE (20 ธ.ค.) ▸ op ของ REST ระบบสมาชิกที่เดิมเปิดแค่ REST — แบ่งเป็น 5 หมวด `members_*` (แบบเดียวกับบัญชี T7.9: เพดาน ≤25 เครื่องมือต่อหมวด)
  //   แต่ละหมวด alsoLoads ["members"] ⇒ ได้เครื่องมือค้นสมาชิก/สรุปติดมาเอง · ทุก op ตัดสินใน `member/api/assistant-coverage.ts` (fitness F13.19) ◂
  {
    id: "members_loyalty",
    label: "สมาชิก: แต้ม ของรางวัล บัตรสะสมแสตมป์",
    summary: "Run the loyalty programme: point history, expiring points, earn and burn quotes, point rules and settings; create or change rewards, look up, hand over or cancel redemptions; set up stamp cards, stamp progress, void a stamping.",
    tools: [
      "member_points_ledger", "member_points_expiring", "member_points_quote_earn", "member_points_quote_burn",
      "member_point_rules", "member_point_rule_save", "member_point_rule_toggle", "member_point_settings", "member_point_settings_set",
      "member_reward_create", "member_reward_update", "member_reward_toggle", "member_reward_lookup", "member_reward_fulfil", "member_reward_cancel",
      "member_stamp_card_create", "member_stamp_card_update", "member_stamp_card_toggle", "member_stamp_progress", "member_stamp_void", "member_stamp_stats",
    ],
    systems: ["MEMBER", "POINT", "REWARD", "COUPON"],
    alsoLoads: ["members"],
    keywords: "points, rewards, stamps",
    listed: false,
  },
  {
    id: "members_offers",
    label: "สมาชิก: ระดับ voucher คูปอง",
    summary: "Membership tiers and offers: create, rename or retire tiers, set tier benefits and upgrade/keep rules, run the tier review now; voucher templates, issued vouchers, a member's vouchers, void a voucher; change or switch off a public coupon code.",
    tools: [
      "member_tier_create", "member_tier_update", "member_tier_archive", "member_tier_benefits_set", "member_tier_rules", "member_tier_rules_set", "member_tier_review_now",
      "member_voucher_templates", "member_voucher_template_create", "member_voucher_template_update", "member_voucher_template_toggle",
      "member_vouchers_list", "member_vouchers_of_member", "member_voucher_cancel", "member_coupon_update", "member_coupon_toggle",
    ],
    systems: ["MEMBER", "POINT", "REWARD", "COUPON"],
    alsoLoads: ["members"],
    keywords: "tiers, vouchers, coupons",
    listed: false,
  },
  {
    id: "members_marketing",
    label: "สมาชิก: แคมเปญ journey กลุ่ม แนะนำเพื่อน",
    summary: "Marketing to members: read, change, preview, test-send or cancel a campaign (sending stays on screen); create, change, switch on/off automated journeys and see their runs; read, change, list members of or delete saved segments; referral programme settings, referral list, reject a referral.",
    tools: [
      "campaign_get", "campaign_update", "campaign_preview", "campaign_test_send", "campaign_cancel",
      "journey_get", "journey_create", "journey_update", "journey_toggle", "journey_runs",
      "segment_get", "segment_update", "segment_members", "segment_fields", "segment_delete",
      "referral_program", "referral_program_set", "referral_list", "referral_reject",
    ],
    systems: ["MEMBER", "POINT", "REWARD", "COUPON"],
    alsoLoads: ["members"],
    keywords: "campaigns, journeys, segments",
    listed: false,
  },
  {
    id: "members_setup",
    label: "สมาชิก: รีวิว ข้อความแจ้งเตือน ลิงก์สมัคร ฟิลด์",
    summary: "Member system setup: review settings, ask a member for a review, hide or escalate a review; member notification texts, quiet hours and delivery stats; signup links and QR codes per source; member fields and field sections.",
    tools: [
      "review_get", "review_settings", "review_settings_set", "review_request", "review_hide", "review_escalate",
      "notification_templates", "notification_template_set", "notification_settings_set", "notification_stats",
      "member_source_links", "member_source_link_create", "member_source_link_update", "member_source_link_toggle",
      "member_field_update", "member_field_archive", "member_field_section_create", "member_field_section_update", "member_field_template_apply",
    ],
    systems: ["MEMBER", "POINT", "REWARD", "COUPON"],
    alsoLoads: ["members"],
    keywords: "reviews, notices, signup links",
    listed: false,
  },
  {
    id: "members_records",
    label: "สมาชิก: ดูแลข้อมูลสมาชิกและรายงาน",
    summary: "Member upkeep and reports: suspend or reactivate a member, set the staff owner, compare or dismiss duplicates, linked chat accounts and unlinking, import progress, a member's consents, member system settings; tier, points, promotion and cohort reports.",
    tools: [
      "member_set_status", "member_set_owner", "member_duplicate_compare", "member_duplicate_dismiss", "member_identities", "member_unlink_identity",
      "member_import_status", "member_consents", "member_settings", "report_tiers", "report_points", "report_promotions", "report_cohort",
    ],
    systems: ["MEMBER", "POINT", "REWARD", "COUPON"],
    alsoLoads: ["members"],
    keywords: "duplicates, consents, reports",
    listed: false,
  },
  {
    id: "booking",
    label: "นัดหมายและคิว",
    summary: "Appointments and walk-in queue: services, providers, free slots, opening hours and holidays, appointments by date/status/customer, one appointment, create, confirm, check in or reschedule an appointment, set holidays and which services are bookable, refund a due deposit; queue board, ticket status, daily queue stats, issue, call, serve, skip, finish, cancel or transfer tickets; upcoming schedule.",
    tools: [
      "today_appointments", "booking_create_appointment", "refund_booking_deposit", "queue_waiting", "queue_issue_ticket", "upcoming_schedule", // SEC S1.12 ▸ + refund_booking_deposit ◂
      // MCP batch A ▸ อ่าน — นัด (requireUnit + lineAccess) · คิว (requireUnit) ◂
      "booking_list_services", "booking_list_staff", "booking_available_slots", "booking_appointments", "booking_get_appointment", "booking_opening_hours", "booking_closures",
      "queue_board", "queue_setup", "queue_ticket_status", "queue_day_stats",
      // MCP batch B ▸ เสนอ — นัด (ยืนยัน/มาถึง · เลื่อน · วันพิเศษ · เปิด/ปิดรับจองบริการ) · คิว (ปุ่มของเคาน์เตอร์ทีละปุ่ม) ◂
      "booking_set_appointment_status", "booking_reschedule_appointment", "booking_add_closure", "booking_remove_closure", "booking_set_service_offered",
      "queue_call_next", "queue_recall_ticket", "queue_skip_ticket", "queue_serve_ticket", "queue_mark_done", "queue_cancel_ticket", "queue_recall_skipped", "queue_transfer_ticket",
    ],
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
    // HR H4.3 ▸ + 6 เครื่องมือ (อ่าน 4 · เสนอ 2) · ข้อเสนอต้องมีคนยืนยัน ◂
    // HR H4.9 ▸ summary ต้องเป็นอังกฤษล้วน (qc-ai-skills SK-4.2) — "(ข้อเสนอต้องมีคนยืนยัน)" → "(proposals need a human to confirm)" ◂
    // HRAPI-SYNC ▸ สั้นลงตามเพดานสารบัญของ main (1,500 ตัว) — รายละเอียดของแต่ละเครื่องมืออยู่ใน description ◂
    summary: "Staff: records, reports, who is on today, lateness, labour cost (proposals need a human to confirm).",
    tools: ["pending_leaves", "hr_who_is_on_today", "hr_late_report", "hr_labor_percent", "hr_leave_balance", "hr_draft_roster", "hr_flag_pattern",
      // HRAPI-0 ▸ จากทะเบียน op ของ REST HR — รายชื่อต้องตรงกับ `tool.skill` ของ op เป๊ะ (assertSkillRegistryComplete · fitness F13.27) ◂
      "hr_units_list", "hr_employees_list", "hr_employees_get", "hr_reports_get",
      "hr_lifecycle_get", "hr_lifecycle_due", "hr_line_link_get", // HRAPI-1 ◂
      "hr_checklists_start", "hr_checklist_tasks_update", // HRAPI-2 ◂
      "hr_employees_create", "hr_employees_update", "hr_employees_restore", "hr_employees_offboard", "hr_employees_confirm_probation", "hr_notes_create", "hr_pin_clear", "hr_line_link_delete", // HRAPI-4 ◂
    ],
    systems: ["HR"],
  },
  // HRAPI-0 ▸ งานบุคคลแบ่งตามหมวด (มติ R5) — คีย์/ผู้ถามไม่ต้องแบกเครื่องมือทั้ง ~170 ตัวพร้อมกัน ◂
  // HRAPI-SYNC ▸ หมวดย่อยใช้ `listed: false` + `keywords` ของ main (สารบัญบรรทัดสั้น) แต่ **ไม่มี alsoLoads** ⇒ ขึ้นบรรทัดของตัวเอง —
  //   บนหน้าความยินยอมของ OAuth สกิลที่ติดมา = ได้ข้อมูลที่คนไม่ได้ติ๊ก (ติ๊ก "ของฉัน" ต้องไม่ได้ทะเบียนพนักงาน) ◂
  {
    id: "hr_time",
    label: "งานบุคคล: กะ เวลา และการลา",
    summary: "HR time: shifts, published roster, daily and monthly attendance, leave types, leave requests and balances, requests waiting for approval (leave, overtime, swaps, time corrections), clock rows, work entries, staffing head counts, file a leave for an employee, set the fixed weekly schedule, decide leave, time corrections, shift swaps and overtime, publish the roster, clock an employee in or out, recompute an attendance day (a human confirms).",
    tools: [
      "hr_shifts_list", "hr_roster_list", "hr_attendance_day", "hr_attendance_month",
      "hr_leave_policies_list", "hr_leaves_list", "hr_leave_balances_list", "hr_leaves_create",
      "hr_schedule_get", "hr_attendance_recompute_needed", "hr_corrections_list", "hr_punches_list", "hr_work_entries_days", "hr_labor_headcount", "hr_swaps_list", "hr_leaves_coverage", "hr_ot_requests_list", "hr_requests_list", // HRAPI-1 ◂
      // HRAPI-2 ▸ แก้ตารางกะ · ยื่น/ยกเลิกคำขอ ◂
      "hr_roster_generate", "hr_roster_copy_week", "hr_roster_entries_create", "hr_roster_entries_update", "hr_roster_entries_delete",
      "hr_corrections_create", "hr_corrections_cancel", "hr_ot_requests_create", "hr_ot_requests_cancel", "hr_leaves_cancel",
      "hr_schedule_set", // HRAPI-4 ◂
      // HRAPI-3 ▸ ตัดสินคำขอ · เผยแพร่ตารางกะ · ลงเวลาแทน · คิดผลใหม่ ◂
      "hr_leaves_decide", "hr_leaves_decide_batch", "hr_leaves_revoke", "hr_corrections_decide", "hr_swaps_decide", "hr_ot_requests_decide", "hr_ot_requests_revoke", "hr_requests_decide_batch",
      "hr_roster_publish", "hr_attendance_clock_for", "hr_attendance_recompute",
    ],
    systems: ["HR"],
    keywords: "shifts, attendance, leave, OT",
    listed: false,
  },
  {
    id: "hr_payroll",
    label: "งานบุคคล: เงินเดือน",
    summary: "HR payroll: payslips, payroll runs and pay per employee; labour cost against sales by day and hour; set salaries; create, approve, pay and reverse payroll runs; pull work hours or confirm a branch's hours; payroll settings; file, approve, move or give back pay additions and deductions; charge staff for goods or damage; late and absence deductions; make bank transfer files and tax or social security filing files; issue or void 50 Tawi and salary certificates; opening year-to-date figures (pay viewers only, every read is logged, a human confirms every change).",
    tools: [
      "hr_payslips_history", "hr_payslips_get", "hr_labor_get" /* HRAPI-FINAL-FIX F2 ▸ ค่าแรง+ยอดขาย (เดิมอยู่ hr_time) ◂ */,
      // HRAPI-6 ▸ อ่านงวดเงินเดือน + เตรียมงวด (เสนอให้คนยืนยัน) ◂
      "hr_payroll_runs_list", "hr_payroll_runs_get", "hr_payroll_runs_employee_get", "hr_payroll_left_out_list", "hr_salary_profiles_list", "hr_pay_adjustments_list", "hr_payroll_settings_get", "hr_stock_charges_list",
      "hr_payroll_work_entries_list", "hr_attendance_deductions_list", "hr_attendance_deductions_get", "hr_payroll_work_entries_build", "hr_payroll_runs_confirm_branch",
      "hr_bank_files_list", "hr_filings_list", "hr_tax_certs_summary", "hr_salary_certs_list", "hr_opening_ytd_list",
      "hr_salary_profiles_update", "hr_payroll_runs_create", "hr_payroll_runs_recompute", "hr_payroll_runs_delete", "hr_payroll_runs_approve", "hr_payroll_runs_pay", // HRAPI-7 ◂
      "hr_payroll_runs_pay_as_calculated", "hr_payroll_runs_recalculate_pay_year", "hr_payroll_runs_reverse", "hr_attendance_deductions_sync", "hr_payroll_work_entries_finalize", // HRAPI-7 ◂
      "hr_payroll_settings_engine_update", "hr_payroll_settings_book_update", "hr_payroll_settings_pay_account_update", "hr_payroll_settings_posting_update", "hr_payroll_settings_attendance_pay_update", // HRAPI-7 ◂
      "hr_pay_adjustments_create", "hr_pay_adjustments_approve", "hr_pay_adjustments_reject", "hr_pay_adjustments_delete", "hr_pay_adjustments_move", "hr_pay_adjustments_give_back", "hr_pay_adjustments_give_back_period", // HRAPI-8 ◂
      "hr_stock_charges_create", "hr_stock_charges_withdraw", "hr_stock_charges_withdraw_mine", "hr_stock_charges_mark_repaid", "hr_stock_charges_mine", "hr_opening_ytd_update", "hr_opening_ytd_none", "hr_opening_ytd_bulk_update", // HRAPI-8 ◂
      // HRAPI-9 ▸ ไฟล์โอน · แบบยื่น · 50 ทวิ · หนังสือรับรองเงินเดือน (เสนอให้คนยืนยัน — ดาวน์โหลดไฟล์ไม่มีเครื่องมือ) ◂
      "hr_bank_settings_get", "hr_bank_files_create", "hr_bank_profile_update", "hr_bank_presets_create", "hr_bank_presets_delete",
      "hr_filings_create", "hr_filing_profile_update", "hr_filing_person_update", "hr_tax_certs_list", "hr_tax_certs_create", "hr_tax_certs_create_bulk", "hr_tax_certs_void",
      "hr_salary_certs_create", "hr_salary_certs_reject", "hr_salary_certs_void",
    ],
    systems: ["HR"],
    keywords: "payslips, salaries, runs",
    listed: false,
  },
  {
    id: "hr_settings",
    label: "งานบุคคล: ตั้งค่า",
    summary: "HR settings: read the HR settings, holidays, payroll law tables and API keys; revoke a key; change shifts, leave types, holidays, attendance and payroll settings (a human confirms).",
    tools: [
      "hr_settings_get", "hr_holidays_list", "hr_law_get", // HRAPI-1 ◂
      "hr_shifts_create", "hr_shifts_update", "hr_shifts_set_times", "hr_shifts_archive",
      "hr_leave_presets_list", "hr_leave_policies_create", "hr_leave_policies_update", "hr_leave_policies_set_paid", "hr_leave_policies_archive", "hr_leave_policies_add_preset",
      "hr_holidays_create", "hr_holidays_update", "hr_holidays_delete", "hr_holidays_apply_preset",
      "hr_clock_sites_update", "hr_clock_policy_update", "hr_attendance_policy_update", "hr_attendance_alerts_update", "hr_ot_policy_update", "hr_labor_settings_update",
      "hr_lifecycle_boards_list", "hr_lifecycle_policy_update", "hr_line_policy_update", "hr_normal_minutes_update",
      "hr_api_keys_list", "hr_api_keys_revoke", // HRAPI-4 ◂
    ],
    systems: ["HR"],
    keywords: "holidays, leave types, rules",
    listed: false,
  },
  {
    id: "hr_self",
    label: "งานบุคคล: ของฉัน",
    summary: "My HR: self-service of the signed-in employee - own shifts, attendance, leave, requests and payslips.",
    // HRAPI-10/11 ▸ คนที่ผูกกับพนักงานเท่านั้น (คีย์ API ใช้ไม่ได้ทุกตัว) ◂
    tools: [
      "hr_me_get", "hr_me_today", "hr_me_week", "hr_me_shifts_list", "hr_me_punches_list", "hr_me_leave_balances_list", "hr_me_leaves_preview", "hr_me_requests_list", "hr_me_swaps_targets", "hr_me_stock_charges_list", "hr_me_notes_list",
      "hr_me_payslips_list", "hr_me_payslips_get", "hr_me_certs_list",
      "hr_me_advances_create", "hr_me_advances_cancel", "hr_me_salary_certs_request", "hr_me_salary_certs_cancel",
      "hr_me_leaves_create", "hr_me_leaves_cancel", "hr_me_ot_create", "hr_me_ot_cancel", "hr_me_swaps_create", "hr_me_swaps_respond", "hr_me_swaps_cancel",
      "hr_me_corrections_create", "hr_me_corrections_cancel", "hr_me_notes_ack", "hr_me_line_delete",
    ],
    systems: ["HR"],
    keywords: "my shifts, leave, payslips",
    listed: false,
  },
  {
    id: "crm",
    label: "ลูกค้ามุ่งหวังและการตลาด",
    summary: "Leads and marketing: recent leads, create a lead, launch a campaign, growth ideas.",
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
  // AI-COVERAGE (20 ธ.ค.) ▸ op ของ REST CRM ที่เดิมเปิดแค่ REST + op ใหม่ (ไปป์ไลน์/ขั้น · ออกใบแจ้งหนี้จากดีล · แก้กิจกรรม) — แบ่ง 4 หมวด `crm_*`
  //   (เพดาน ≤25 เครื่องมือต่อหมวด) · alsoLoads ["crm"] ⇒ ได้ crm_search/360 ติดมาเอง · ทุก op ตัดสินใน `crm/api/assistant-coverage.ts` (fitness F13.21) ◂
  {
    id: "crm_records",
    label: "CRM: แก้ผู้ติดต่อและบริษัท",
    summary: "Keep CRM contacts and companies tidy: edit a contact or company, lead status, tags, marketing and tracking opt-out, company owner and parent company, per-channel consent, who can own records, link or unlink contacts and companies, find duplicates, import contact rows.",
    tools: [
      "crm_update_contact", "crm_set_lead_status", "crm_set_contact_tags", "crm_set_contact_opt_out", "crm_set_tracking_opt_out",
      "crm_contact_duplicates", "crm_import_contacts",
      "crm_update_company", "crm_set_company_owner", "crm_company_add_contact", "crm_company_remove_contact", "crm_company_duplicates",
      // native C2a ▸ ผู้ดูแลที่เลือกได้ · ความยินยอมรายช่องทาง · บริษัทแม่ ◂
      "crm_owners", "crm_set_contact_consent", "crm_set_company_parent",
    ],
    systems: ["CRM"],
    alsoLoads: ["crm"],
    keywords: "contacts, companies, opt-out",
    listed: false,
  },
  {
    id: "crm_work",
    label: "CRM: ดีล ไปป์ไลน์ กิจกรรม วัตถุ",
    summary: "Day-to-day CRM work: list deals, reassign deals, move a deal to another pipeline, lost reasons, set deal product lines, issue an invoice from a won deal; pipelines and stages (create, rename, add, change, reorder); list, read, edit, complete or reschedule activities, log a phone call, calendar; custom object types, their fields, read or archive a record.",
    tools: [
      "crm_list_deals", "crm_reassign_deal", "crm_set_deal_lines", "crm_issue_invoice", "crm_pipelines",
      "crm_create_pipeline", "crm_update_pipeline", "crm_add_stage", "crm_update_stage", "crm_reorder_stages",
      "crm_list_activities", "crm_calendar", "crm_activity_get", "crm_update_activity", "crm_complete_activity", "crm_reschedule_activity",
      "crm_record_get", "crm_archive_record", "crm_objects", "crm_object_schema",
      // native C2a ▸ เหตุผลที่แพ้ · ช่องที่ขั้นบังคับ · ย้ายสายงาน · บันทึกสาย (หมวดนี้เต็มเพดาน 25 แล้ว) ◂
      "crm_lost_reasons", "crm_stage_fields", "crm_set_deal_pipeline", "crm_call_options", "crm_log_call",
    ],
    systems: ["CRM"],
    alsoLoads: ["crm"],
    keywords: "deals, pipelines, invoice, activities",
    listed: false,
  },
  {
    id: "crm_sales",
    label: "CRM: เป้า คอมมิชชัน อีเมล พอร์ทัล",
    summary: "Sales management: quotas (read, set, leaderboard), commissions (list, pending, approve), e-mail threads and templates (read, save), schedule an e-mail to a contact, customer portal access and invitations.",
    tools: [
      "crm_quotas", "crm_set_quota", "crm_quota_board", "crm_commissions", "crm_commissions_pending", "crm_approve_commission",
      "crm_email_thread_get", "crm_email_templates", "crm_save_email_template", "crm_schedule_email",
      "crm_portal_access", "crm_portal_invite",
    ],
    systems: ["CRM"],
    alsoLoads: ["crm"],
    keywords: "quotas, commissions, emails, portal",
    listed: false,
  },
  {
    id: "crm_automation",
    label: "CRM: ลำดับติดตาม แจกลีด คะแนน ลิงก์ กฎอัตโนมัติ",
    summary: "CRM automation setup: follow-up sequences (list, read, stats, create), lead assignment rules (list, add, simulate), lead scoring rules (list, add), tracked links (list, create, clicks), automation rules (list, dry run).",
    tools: [
      "crm_sequences", "crm_sequence_get", "crm_sequence_stats", "crm_create_sequence",
      "crm_assignment_rules", "crm_create_assignment_rule", "crm_assignment_simulate",
      "crm_scoring_rules", "crm_create_scoring_rule",
      "crm_tracking_links", "crm_create_tracking_link", "crm_tracking_link_stats", "crm_automation_rules", "crm_automation_dry_run",
    ],
    systems: ["CRM"],
    alsoLoads: ["crm"],
    keywords: "sequences, lead rules, links",
    listed: false,
  },
  {
    id: "tasks",
    label: "งานและบอร์ด",
    summary:
      "Task boards (Kanban): list boards and what is on them, board summaries, search cards across boards, read one card in full (card detail), one person's task inbox, jot a task into the inbox, overdue and workload reports, list a board's automation rules, create boards and cards, create a card from a chat thread, move cards between columns, edit or complete a card, set due dates, assign people, set labels, add checklists and comments, archive a card, find archived boards and restore one.",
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
      // K3k: อ่าน — บอร์ดในคลังที่คนที่เชื่อมกู้ได้ (ไม่ยื่นให้คีย์ API เพราะไม่รู้ว่าใครถาม — `tool-access.ts` DENY_KEY_KANBAN_ARCHIVED)
      "kanban_list_archived_boards",
      // เขียน (ผ่านการยืนยันของเจ้าของ)
      "kanban_create_board", "kanban_create_card", "kanban_update_card", "kanban_move_card",
      "kanban_complete_card", "kanban_assign_card", "kanban_set_labels", "kanban_add_checklist",
      "kanban_add_comment",
      // K2.12: เขียน — จดงานเข้ากล่องงานเข้า (ข้อเสนอเสมอ ไม่เคยเขียนตรง)
      "kanban_inbox_add",
      // K3.5: เขียน — ตั้งกำหนดส่ง · เปิดงานจากบทสนทนาแชท (ตัวหลังไม่มี endpoint REST — ดู kanban-op-from-chat.ts)
      "kanban_set_due", "kanban_card_from_chat",
      // K3k: เขียน — กู้บอร์ดจากคลัง
      "kanban_restore_board",
      // อันตราย (ยืนยัน 2 ชั้น)
      "kanban_archive_card",
    ],
    systems: ["KANBAN"],
  },
  {
    id: "approvals",
    label: "สายอนุมัติ",
    summary: "Approvals: requests waiting on me; approve or reject.",
    tools: ["approvals_pending", "approval_decide"],
  },
  {
    id: "chat",
    label: "แชทลูกค้า",
    summary: "Customer chat: list and filter conversations, read a conversation, unread chats, connected channels, chat business hours; assign a conversation, change its status, label it or link the customer to a member; propose a message to a customer linked to a member/CRM record (sent only after approval).",
    tools: [
      "chat_unread_conversations", "send_customer_message", // SEC S1.12 ▸ + ข้อเสนอส่งถึงลูกค้า ◂
      "chat_list_conversations", "chat_get_thread", "chat_channels", "chat_business_hours", // MCP batch A ▸ อ่าน (chat.conversation.read + สาขา) ◂
      "chat_assign_conversation", "chat_set_conversation_status", "chat_link_customer", "chat_tag_conversation", // MCP batch B ▸ เสนอ ◂
    ],
    systems: ["CHAT"],
  },
  {
    id: "knowledge",
    label: "คลังความรู้",
    summary: "Knowledge base: list, read, write or edit articles; save a business fact.",
    tools: ["kb_create_article", "kb_auto_save", "kb_list_articles", "kb_list_categories", "kb_get_article", "kb_update_article"], // MCP batch A ▸ + อ่าน 3 ◂ · batch B ▸ + แก้บทความ ◂
  },
  {
    // MCP batch A ▸ แชทภายในองค์กร (Meeting) — อ่านอย่างเดียว · เห็นตามตัวคน (ห้องสาธารณะ + ห้องที่เป็นสมาชิก) ◂
    id: "meeting",
    label: "แชทภายในองค์กร",
    summary: "Internal team chat: rooms you can see, latest messages of a room you belong to, a thread, room members; post or reply, create a room, join a public room, invite a member.",
    tools: ["meeting_list_channels", "meeting_channel_messages", "meeting_thread", "meeting_channel_members", "meeting_post_message", "meeting_create_channel", "meeting_join_channel", "meeting_invite_member"],
    systems: ["MEETING"],
  },
  {
    // MCP batch A ▸ คูปอง (อ่าน) — แยกจากสกิล members เพื่อไม่ปน tool รุ่นแรก (ก) ของสกิลนั้น · coupon_create คงอยู่ที่เดิม ◂
    id: "coupons",
    label: "คูปองส่วนลด",
    summary: "Discount coupons: list coupons and their status, one coupon in full, check a code against a bill amount, switch a coupon on or off.",
    tools: ["coupon_list", "coupon_get", "coupon_validate", "coupon_set_active"],
    systems: ["COUPON"],
  },
  {
    id: "automation",
    // H1-R1 ▸ สวิตช์ปิด = เหลือแต่กฎอัตโนมัติ (schedule_task ไม่ถูกยื่น) — ชื่อ/คำอธิบายที่ AI ภายนอกและหน้ายินยอมเห็นต้องตรง ◂
    get label() { return ownAiEnabled() ? "งานประจำและระบบอัตโนมัติ" : "กฎแจ้งเตือนอัตโนมัติ"; },
    get summary() { return ownAiEnabled() ? "Automation: schedule a recurring AI task or an event-triggered rule." : "Automation: create an event-triggered notification rule."; },
    tools: ["schedule_task", "automation_create_rule"],
  },
  {
    // CAL1.7 ▸ ปฏิทินส่วนตัว (เตือนฉัน/นัดส่วนตัว) — เฉพาะห้องเลขา ◂
    id: "calendar",
    label: "ปฏิทินส่วนตัว",
    summary: "Personal calendar: change, cancel or list own reminders and appointments.",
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
export const SKILLS: Skill[] = SKILL_TABLE.filter((s) => s.tools.length > 0); // HRAPI-0 ◂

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
    posToolAllowedForScopes(toolName, scopes) &&
    hrToolAllowedForScopes(toolName, scopes) // HRAPI-0 ▸ op.action + scope เพิ่มของ op · ของตัวพนักงานเอง = ไม่ได้ทุกคีย์ ◂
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
  const shown = new Set(skills.filter((s) => s.listed !== false).map((s) => s.id));
  const tag = (x: Skill) => (x.keywords ? `${x.id} (${x.keywords})` : x.id);
  const lines = skills
    .filter((s) => s.listed !== false)
    .map((s) => {
      const subs = skills.filter((x) => x.listed === false && (x.alsoLoads ?? [])[0] === s.id).map(tag);
      return `- ${s.id}: ${s.summary}${subs.length ? ` More tools: ${subs.join(", ")}.` : ""}`;
    });
  // REVIEW-FIX S7: หมวดย่อยที่สกิลแม่ไม่อยู่ในรายการของผู้ใช้นี้ (ถูกกรองด้วยระบบที่เปิด) ต้องไม่หาย — ขึ้นบรรทัดของตัวเอง
  for (const x of skills) {
    if (x.listed === false && !shown.has((x.alsoLoads ?? [])[0] ?? "")) lines.push(`- ${tag(x)}: ${x.summary.split(/[:;]/)[0]}.`);
  }
  return [
    "AVAILABLE SKILLS (tools are not loaded yet — call load_skill first, then use the tools it returns):",
    ...lines,
    'Load only what the request needs; several at once: load_skill({"skills":["sales","inventory"]}).',
  ].join("\n");
}

/** รวมชื่อ tool ของหลายสกิล (ไม่ซ้ำ) */
export function toolNamesOfSkills(ids: string[]): string[] {
  const out = new Set<string>();
  for (const id of ids) for (const n of skillById(id)?.tools ?? []) out.add(n);
  return [...out];
}

/** ACC T7.9 ▸ สกิลที่ขอ + สกิลที่ติดมา (`alsoLoads`) · ลำดับ: ที่ติดมาก่อน แล้วตัวที่ขอ · ไม่ซ้ำ ◂ */
export function expandSkillIds(ids: readonly string[]): string[] {
  const out: string[] = [];
  const add = (id: string) => {
    if (!out.includes(id)) out.push(id);
  };
  for (const id of ids) {
    for (const dep of skillById(id)?.alsoLoads ?? []) add(dep);
    add(id);
  }
  return out;
}

/**
 * ACC T7.9 ▸ หน้าบัญชีที่ผู้ใช้เปิดอยู่ (pageContext.path ของห้องเลขา) → หมวดที่น่าจะใช้ — service โหลดให้ตั้งแต่รอบแรก
 * (กลไกเดียวกับ load_skill: ใส่ loadedSkillIds + activeToolNames · ไม่ใช่ทางที่สอง) · หน้าที่ไม่รู้จัก/หน้ารายงาน = แกนอย่างเดียว ◂
 */
const ACCOUNT_PAGE_SKILL: [RegExp, string | null][] = [
  [/^documents\/inbox/, "account_daily"],
  [/^(documents|po|purchase|purchase-tax-invoice|asset-po|asset-buy|expense|credit-note-received|debit-note-received|deposit-payment|combined-payment|print)(\/|$)/, "account_documents"],
  [/^(contacts|recurring)(\/|$)/, "account_records"],
  [/^(products|goods-issue|units|cost-adjustment)(\/|$)/, "account_stock"],
  [/^finance\/marketplace(\/|$)/, "account_marketplace"], // ACC merge ▸ หน้าใหม่ของเลน 2 ◂
  [/^(finance|cheque)(\/|$)/, "account_money"],
  [/^goods-receipt(\/|$)/, "account_approvals"],
  [/^reports\/dimensions(\/|$)/, "account_approvals"],
  [/^reports\/fx(\/|$)/, "account_advanced"],
  [/^reports\/dbd(\/|$)/, "account_close"], // ACC T6.13 ◂
  [/^payment-files(\/|$)/, "account_payments"], // ACC T6.10 ◂
  [/^accountant(\/|$)/, "account_accountant"],
  [/^settings\/advanced(\/|$)/, "account_advanced"],
  [/^aging(\/|$)/, "account_daily"],
  [/^tax(\/|$)/, "account_vat"],
  [/^wht(\/|$)/, "account_wht"],
  [/^(journal|ledger|accounts|assets)(\/|$)/, "account_ledger"],
  [/^(audit|periods|month-close)(\/|$)/, "account_close"],
  [/^settings(\/|$)/, "account_settings"],
  [/^reports(\/|$)/, null],
  [/^$/, "account_daily"],
];
export function accountSkillsForPage(page: { system?: string | null; path?: string | null } | null | undefined): string[] {
  if (!page || page.system !== "ACCOUNT" || typeof page.path !== "string") return [];
  const m = /\/account(?:\/([^?#]*))?/.exec(page.path);
  if (!m) return ["account"];
  const rest = (m[1] ?? "").replace(/\/+$/, "");
  const hit = ACCOUNT_PAGE_SKILL.find(([re]) => re.test(rest));
  return hit?.[1] ? expandSkillIds([hit[1]]) : ["account"];
}

/**
 * ก6 ของข้อตกลงกลาง Lekha AI (CONTRACT ข้อ 9.6) — จอของแอป → สกิลที่ยื่นให้โมเดลตั้งแต่รอบแรก · แอปส่งแค่ชื่อจอ
 * ไม่ใช่ด่านสิทธิ์: ผู้เรียกยังต้องกรองด้วยระบบที่ร้านเปิดและ tool-access เหมือน load_skill · ยังไม่มีผู้เรียก (ขั้น 2ค)
 */
const SCREEN_SKILL: Partial<Record<LekhaScreenName, string>> = {
  "kanban.home": "tasks",
  "kanban.search": "tasks",
  "kanban.overview": "tasks",
  "kanban.archived-boards": "tasks",
  "kanban.reports": "tasks",
  "kanban.calendar-all": "tasks",
  "kanban.board": "tasks",
  "kanban.list": "tasks",
  "kanban.calendar": "tasks",
  "kanban.timeline": "tasks",
  "kanban.summary": "tasks",
  "kanban.archive": "tasks",
  "kanban.settings": "tasks",
  "kanban.members": "tasks",
  "kanban.labels": "tasks",
  "kanban.rules": "tasks",
  "kanban.card": "tasks",
};
/** จอที่ไม่รู้จัก/ระบบที่ยังไม่ลงตาราง = [] (แกนกลางอย่างเดียว โมเดลขอเพิ่มด้วย load_skill) */
export function skillsForScreen(screen: string | null | undefined): string[] {
  const id = screen && Object.hasOwn(SCREEN_SKILL, screen) ? SCREEN_SKILL[screen as LekhaScreenName] : undefined;
  return id ? expandSkillIds([id]) : [];
}

/**
 * ACC T7.9 ▸ เพดานต่อสกิลบัญชี — กันค่า token ไหลกลับ (เดิม 107 เครื่องมือ ≈ 51k token ต่อรอบโมเดล)
 * ตัวประมาณ token เดียวกับ dry-run ของ T7.8: ASCII/4 + อักขระอื่น/1.5 จาก JSON ที่ยื่นโมเดลจริง ({name, description, parameters})
 */
export const ACCOUNT_SKILL_BUDGET = { maxTools: 25, maxSchemaTokens: 8_000 } as const;

export function estimateTokens(s: string): number {
  let a = 0;
  let o = 0;
  for (const ch of s) (ch.charCodeAt(0) < 128 ? a++ : o++);
  return Math.ceil(a / 4 + o / 1.5);
}

/** token โดยประมาณของสคีมาเครื่องมือทั้งสกิล (ไม่รวมสกิลที่ติดมา) */
export function skillSchemaTokens(skill: Skill): number {
  const reg = new Map(toolRegistry().map((t) => [t.def.name, t.def]));
  return estimateTokens(JSON.stringify(skill.tools.map((n) => reg.get(n) ?? {})));
}

/** ปัญหาเพดาน (ว่าง = ผ่าน) — fitness F13.18 + ข้อสอบ qc-account-api-ai-coverage C3.6 */
export function accountSkillBudgetProblems(): string[] {
  const out: string[] = [];
  for (const s of SKILLS.filter((x) => x.id === "account" || x.id.startsWith("account_"))) {
    const tokens = skillSchemaTokens(s);
    if (s.tools.length > ACCOUNT_SKILL_BUDGET.maxTools) out.push(`${s.id}: ${s.tools.length} เครื่องมือ (เพดาน ${ACCOUNT_SKILL_BUDGET.maxTools})`);
    if (tokens > ACCOUNT_SKILL_BUDGET.maxSchemaTokens) out.push(`${s.id}: ≈${tokens} token (เพดาน ${ACCOUNT_SKILL_BUDGET.maxSchemaTokens})`);
    for (const dep of s.alsoLoads ?? []) {
      const d = skillById(dep);
      if (!d) out.push(`${s.id}: alsoLoads อ้างสกิลที่ไม่มี ${dep}`);
      else if (tokens + skillSchemaTokens(d) > ACCOUNT_SKILL_BUDGET.maxSchemaTokens * 1.5) out.push(`${s.id}+${dep}: ≈${tokens + skillSchemaTokens(d)} token รวมแกน (เพดาน ${ACCOUNT_SKILL_BUDGET.maxSchemaTokens * 1.5})`);
    }
  }
  return out;
}

/**
 * ด่านความครบถ้วน — ทุก tool ในทะเบียนต้องอยู่ในแกนกลางหรือสกิล **พอดี 1 ที่**
 * เรียกตอน boot + ข้อสอบ · โยน error พร้อมชื่อที่ผิด (ไม่ปล่อยผ่านเงียบ ๆ)
 */
/** HRAPI-24-FIX ▸ เครื่องมือที่เลิกยื่นให้โมเดล แต่ยังเรียกตามชื่อได้ (บทสนทนา/ข้อเสนอเก่าไม่พัง) — ต้องไม่อยู่ในสกิลใด ◂ */
export const RETIRED_TOOLS: ReadonlySet<string> = new Set(["hr_create_employee", "hr_decide_leave"]);
export function assertSkillRegistryComplete(): void {
  const all = toolRegistry().map((t) => t.def.name);
  const core = new Set<string>(CORE_TOOLS);
  const problems: string[] = [];

  for (const name of all) {
    const inCore = core.has(name);
    const owners = SKILLS.filter((s) => s.tools.includes(name));
    if (RETIRED_TOOLS.has(name)) {
      if (inCore || owners.length) problems.push(`${name}: เลิกยื่นแล้ว ต้องไม่อยู่ในสกิล`); // HRAPI-24-FIX ◂
    } else if (inCore && owners.length > 0) problems.push(`${name}: อยู่ทั้งแกนกลางและสกิล ${owners.map((o) => o.id).join(",")}`);
    else if (!inCore && owners.length === 0) problems.push(`${name}: ไม่ได้อยู่ในสกิลใดเลย`);
    else if (owners.length > 1) problems.push(`${name}: อยู่หลายสกิล (${owners.map((o) => o.id).join(",")})`);
  }
  // ชื่อในทะเบียนสกิลที่ไม่มี tool จริงรองรับ = สะกดผิด/ลบ tool แล้วลืมลบชื่อ
  const known = new Set(all);
  for (const s of SKILLS) for (const n of s.tools) if (!known.has(n)) problems.push(`สกิล ${s.id} อ้าง tool ที่ไม่มีจริง: ${n}`);
  for (const n of core) if (!known.has(n)) problems.push(`แกนกลางอ้าง tool ที่ไม่มีจริง: ${n}`);
  // ACC T7.9 ▸ alsoLoads ต้องชี้สกิลที่มีจริง และเห็นในร้านชุดเดียวกัน (systems ไม่แคบกว่า) ◂
  for (const s of SKILLS) for (const dep of s.alsoLoads ?? []) {
    const d = skillById(dep);
    if (!d) problems.push(`สกิล ${s.id} alsoLoads สกิลที่ไม่มีจริง: ${dep}`);
    else if (d.systems && !(s.systems ?? []).every((t) => d.systems!.includes(t))) problems.push(`สกิล ${s.id} alsoLoads ${dep} ที่ร้านบางแบบไม่เห็น`);
  }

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
  // AI-COVERAGE (20 ธ.ค.) ▸ สกิล `members` + หมวด `members_*` ◂
  const declaredMember = new Set(SKILLS.filter((s) => s.id === "members" || s.id.startsWith("members_")).flatMap((s) => s.tools));
  const missingMember = memberToolNames().filter((n) => !declaredMember.has(n));
  if (missingMember.length > 0) problems.push(`สกิล members ขาด tool ของทะเบียน: ${missingMember.join(", ")}`);

  // CRM C1.10 ▸ สกิล crm — ทุกชื่อในทะเบียน op ของ CRM ต้องอยู่ในสกิล (ทางเดียว: สกิลนี้ถือ tool รุ่นแรก 3 ตัวด้วย) ◂
  // AI-COVERAGE (20 ธ.ค.) ▸ สกิล `crm` + หมวด `crm_*` ◂
  const declaredCrm = new Set(SKILLS.filter((s) => s.id === "crm" || s.id.startsWith("crm_")).flatMap((s) => s.tools));
  const missingCrm = crmApi.crmToolNames().filter((n) => !declaredCrm.has(n));
  if (missingCrm.length > 0) problems.push(`สกิล crm ขาด tool ของทะเบียน: ${missingCrm.join(", ")}`);
  // POS P3.9 ▸ R1: ทุกชื่อในทะเบียน op ของ POS ต้องอยู่ในสกิล sales (ทางเดียว: สกิลนี้ถือ tool เขียนมือ 4 ตัวด้วย) ◂
  const declaredPos = new Set(SKILLS.find((s) => s.id === "sales")?.tools ?? []);
  const missingPos = posToolInfos().map((t) => t.name).filter((n) => !declaredPos.has(n));
  if (missingPos.length > 0) problems.push(`สกิล sales ขาด tool ของทะเบียน POS: ${missingPos.join(", ")}`);

  // HRAPI-0 ▸ เครื่องมือของทะเบียน HR ต้องอยู่ในสกิลที่ op ประกาศ (`tool.skill`) — สกิล hr ถือเครื่องมือเขียนมือด้วยจึงตรวจทางเดียว ◂
  for (const t of hrToolInfos()) {
    if (!(HR_OP_SKILLS as readonly string[]).includes(t.skill)) problems.push(`${t.name}: op ประกาศสกิล ${t.skill} ที่ไม่ใช่สกิลของ HR`);
    else if (!SKILL_TABLE.find((s) => s.id === t.skill)?.tools.includes(t.name)) problems.push(`สกิล ${t.skill} ขาด tool ของทะเบียน HR: ${t.name}`);
  }

  if (problems.length > 0) {
    throw new Error(`ทะเบียนสกิลไม่ครบ/ขัดกัน:\n  - ${problems.join("\n  - ")}`);
  }
}
