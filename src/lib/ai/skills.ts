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

import { accountToolAllowedForScopes, accountToolNames } from "./account-ops";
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
      // เขียน (ผ่านการยืนยันของเจ้าของ)
      "account_create_document", "account_issue_document", "account_convert_document",
      "account_approve_document", "account_record_payment", "account_create_payment_link",
      "account_create_contact", "account_update_contact", "account_create_product",
      "account_issue_goods", "account_post_journal", "account_close_period",
      "account_run_depreciation", "account_transfer_funds", "account_email_document",
      "account_create_recurring", "account_upload_file", "account_read_bill_image",
      // อันตราย (ยืนยัน 2 ชั้น)
      "account_void_document", "account_void_payment", "account_merge_contacts", "account_reopen_period",
    ],
    systems: ["ACCOUNT"],
  },
  {
    id: "inventory",
    label: "สินค้า/บริการ",
    summary: "Products, services and stock: search items, item detail, movement history, stock summary, low stock; receive, create, adjust, consume or transfer stock; edit or archive an item.",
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
    summary: "Staff: who is on today, lateness report, labour cost % of sales, leave balances, pending leave requests, approve or reject leave, add an employee, draft a roster or a private attendance note (proposals need a human to confirm).",
    tools: ["pending_leaves", "hr_decide_leave", "hr_create_employee", "hr_who_is_on_today", "hr_late_report", "hr_labor_percent", "hr_leave_balance", "hr_draft_roster", "hr_flag_pattern"],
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
    summary: "Knowledge base: list articles and categories, read one article in full, write or edit an article, save a durable business fact learned in conversation.",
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
  const declared = new Set(SKILLS.find((s) => s.id === "account")?.tools ?? []);
  const fromRegistry = accountToolNames();
  const missing = fromRegistry.filter((n) => !declared.has(n));
  const extra = [...declared].filter((n) => !fromRegistry.includes(n));
  if (missing.length > 0) problems.push(`สกิล account ขาด tool ของทะเบียน: ${missing.join(", ")}`);
  if (extra.length > 0) problems.push(`สกิล account มี tool ที่ทะเบียนไม่มีแล้ว: ${extra.join(", ")}`);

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
