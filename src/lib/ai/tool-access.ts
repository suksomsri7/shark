// tool-access.ts — ด่านสิทธิ์ของเครื่องมือผู้ช่วย AI ต่อ "ผู้กระทำ" (CRM C5.5-G1)
//
// หลัก (เดียวกับ hotfix 1 ต.ค.): เครื่องมือที่แตะข้อมูลของโมดูลใด ใช้ **คีย์สิทธิ์ตัวเดียวกับประตูเว็บ/REST ของข้อมูลนั้น**
//   ตัดสินด้วยตัวตัดสินของโมดูลนั้นเอง (CRM `crmCan` · สมาชิก `canReadMember`/`hasMemberPerm` · บัญชี `membershipCanAccount` ·
//   บอร์ดงาน `kanbanMembershipCan` · โมดูลอื่น `evaluate` ของ RBAC กลาง) — ไม่มีคีย์สิทธิ์ใหม่
//   ประตูเว็บที่ไม่มีคีย์อ่าน (ลา · นัด · คิว ฯลฯ — สมาชิกทุกคนของร้านเปิดหน้าได้) = ไม่มีคีย์เพิ่มจาก `ai.chat.send`
//   ขอบเขตการมองเห็นรายแถว (สาขา/ทีม/ระบบ CRM/ผู้อนุมัติ) ตรวจในตัวเครื่องมือด้วย helper ของโมดูล (tools.ts)
//
// ใช้ 2 ที่ (ตารางเดียวกัน):
//   1) `service.sendMessage` — **ไม่ยื่น** เครื่องมือ/สกิลที่ผู้ถามใช้ไม่ได้ให้โมเดลเลย (ประหยัด token ด้วย)
//   2) `tools.runTool` — ตรวจซ้ำทุกครั้งก่อนรัน (defence in depth: ประตู REST / โมเดลเรียกชื่อที่ไม่ได้ยื่น)
// ไม่ผ่าน = ข้อความปฏิเสธสั้น ๆ ให้โมเดลบอกผู้ใช้ — ไม่มีข้อมูลบางส่วน ไม่โยน error ทั้งแชท
//
// เครื่องมือเสนอการกระทำ (action) ใช้คีย์ของ "คนกดยืนยัน" ของ kind นั้น (`kindAccessOf` = ตารางเดียวกับ executeProposal)
//   ⇒ คนที่กดยืนยันเองไม่ได้ ก็ไม่ได้รับเครื่องมือเสนอ (สรุปของข้อเสนอหลายตัวอ่านข้อมูลของโมดูลนั้นมาแสดง)
//
// คีย์ API: เครื่องมือของ 4 โมดูลที่มีทะเบียน scope (บัญชี · บอร์ดงาน · สมาชิก · CRM) = scope ของคีย์ (`toolAllowedForApiKey`
//   ตัวเดียวกับ route) · เครื่องมือเขียนมือที่แตะข้อมูลของ 4 โมดูลนั้น = ปฏิเสธทุกคีย์ (มีคู่ในทะเบียนที่ผูก scope แล้ว —
//   กติกาเดียวกับ AUDIT H1 ของสมาชิก) · เครื่องมือที่เขียนทันที (ความจำ · คลังความรู้ · เปิดเคส) = ปฏิเสธทุกคีย์ (คำสัญญาของ route:
//   AI ภายนอกเปลี่ยนข้อมูลเองไม่ได้ ต้องผ่านข้อเสนอ) · เครื่องมือเขียนมืออื่น = "คีย์กลาง" เท่านั้น (scope ว่าง ไม่ผูกระบบ — ผลเดียวกับ
//   ด่าน `generalToolGate` ของ hotfix/apiv1-scope ที่ route · ที่นี่คือชั้นที่สอง ไม่ได้แทน)
//
// 🔴 ห้าม import บริการที่ลาก `@/lib/env` (fitness F10 โหลดทะเบียนนี้ในโหมดไร้ env)

import { ownAiEnabled, OWN_AI_OFF_TH, OWN_AI_ONLY_KINDS, OWN_AI_ONLY_TOOLS } from "@/lib/core/own-ai"; // H1 ◂
import { canReadInventory, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { crmCan, crmApi } from "@/lib/modules/crm";
import { canReadMember, hasMemberPerm, isUnitScoped, toMemberActor } from "@/lib/modules/member/access";
import { membershipCanAccount } from "@/lib/modules/account/api/actor";
import { memberToolInfos, memberToolScope } from "@/lib/modules/member/api/tools";
import { posToolInfos, posToolScope } from "@/lib/modules/pos/api/tools"; // POS P3.9 ▸ R1 ◂
import { hrPersonToolRefusal, hrToolInfos, hrToolScope, isHrSelfKind } from "@/lib/modules/hr/api/tools"; // HRAPI-0 ◂
import { hrViewerFrom } from "@/lib/modules/hr/api/access"; // HRAPI-0 ◂
import { accountToolInfos, accountToolScope } from "./account-ops";
import { kanbanMembershipCan, kanbanToolInfos, kanbanToolScope } from "./kanban-ops";
import { aiActorMembership, isGeneralKeyActor, type AiActor, type AiApiKeyActor } from "./actor";
import { kindAccessOf } from "./proposals";
import { kindAccessKeysOf, PERSON_ONLY_KIND_MODULES } from "./kind-tables";
import { toolAllowedForApiKey } from "./skills";
import { levelVerdict, type AccessMap } from "./secretary/access-rules"; // SEC S1.3 ▸ ระดับต่อระบบ (ไฟล์ pure ไม่ import อะไร) ◂

export type AccessQuery = { module: string; action: string };

/** โมดูลที่มีทะเบียน scope ของคีย์ API เป็นของตัวเอง */
const SCOPED_MODULES = new Set(["crm", "member", "account", "kanban", "pos"]); // POS P3.9 ▸ R1: + pos (ทะเบียน op ของ REST POS) ◂

type HandRule = {
  /** คีย์สิทธิ์ที่ต้องมี **ทุกตัว** (ว่าง = ใครก็ตามที่เข้าผู้ช่วยได้แล้ว — ประตูเว็บไม่มีคีย์อ่าน) */
  needs: readonly AccessQuery[];
  /**
   * ต้องมี **อย่างน้อยหนึ่งตัว** ในชุดนี้ (เพิ่มจาก `needs`) — หน้าเว็บที่ยอมคีย์ใดคีย์หนึ่ง (แบบเดียวกับ KIND_ACCESS_ANY_OF ของข้อเสนอ)
   * คีย์ API ตัดสินแบบเดียวกับ `needs` (โมดูลที่มีทะเบียน scope = ปฏิเสธ · โมดูลอื่น = คีย์กลางเท่านั้น)
   */
  needsAny?: readonly AccessQuery[];
  /** แตะข้อมูลของโมดูลที่มีทะเบียน scope (ตัดสินรายแถว/รายระบบในเครื่องมือ) ⇒ คีย์ API ใช้คู่ในทะเบียนแทน */
  scopedData?: true;
  /** เขียนทันทีไม่ผ่านข้อเสนอ ⇒ คีย์ API ใช้ไม่ได้ทุกใบ (หัว route `/api/v1/ai/tools`: "AI ภายนอกเปลี่ยนข้อมูลร้านเองไม่ได้เลย") */
  writesNow?: true;
  /**
   * r2 (F2) ข้อมูลแยกตามสาขา (ประตูเว็บ `requireUnit`) ⇒ ผู้กระทำที่ไม่มีสาขาใดเปิดได้เลย = **ปฏิเสธ + ไม่ยื่น**
   * ("ไม่มีสิทธิ์" ต้องไม่ดูเหมือน "ไม่มีข้อมูล" — งานประจำเคยประกาศ "วันนี้ไม่มีนัด" ให้ทั้งร้านทั้งที่มีนัด)
   */
  branchScoped?: true;
  /** r2 (F2) แถวที่เห็นขึ้นกับ "ตัวคน" (ผู้อนุมัติ) ⇒ งานภายในที่ไม่มีตัวคน = ปฏิเสธ + ไม่ยื่น */
  needsPerson?: true;
  /** r2 (F7) ตัวเลขรวมทั้งระบบสมาชิก ⇒ ต้องอ่านสมาชิกได้ทั้งร้าน (ผู้ถูกจำกัดสาขาตาม `isUnitScoped` ของโมดูลสมาชิก = ปฏิเสธ) */
  memberWholeShop?: true;
  /** calendar_b ▸ review b m2: ข้อมูลส่วนตัวของ "คน" (ปฏิทินเลขา) — คีย์ API/งานภายใน = ปฏิเสธ + ไม่ยื่น (ยื่น = ใช้ได้จริง) ◂ */
  memberOnly?: true;
};

const BRANCH: HandRule = { needs: [], branchScoped: true };

const OPEN: HandRule = { needs: [] };

/** MCP batch A ▸ ประตูอ่านของหน้าคลัง (inventory/guard.ts INVENTORY_READ_ACTION) — ตัดสินด้วย `canReadInventory` ใน membershipCan */
const INVENTORY_READ: AccessQuery = { module: "inventory", action: "inventory.item.read" };

/**
 * เครื่องมือเขียนมือที่ไม่ใช่ "เสนอ" (tools.ts) — ชื่อที่ไม่อยู่ที่นี่ / HAND_ACTION_KIND / ทะเบียนโมดูล = ปฏิเสธ (ปิดไว้ก่อน)
 * ประตูเว็บ/REST ของแต่ละแถว: ledger/wo-notes/crm-C5.5-G1.md (ตาราง map 2)
 */
export const HAND_TOOL_ACCESS: Readonly<Record<string, HandRule>> = {
  // ── แกนกลาง / ไม่มีข้อมูลของโมดูล ──
  list_systems: OPEN,
  ask_clarify: OPEN,
  support_open_case: { needs: [], writesNow: true },
  growth_recommendations: OPEN, // นับลูกค้า/บิลทั้งร้าน — แดชบอร์ดหน้าแรกโชว์ตัวเลขชุดนี้ให้สมาชิกทุกคน
  // D1 (มติเจ้าของ): ความจำของผู้ช่วยเปิดให้ทุกคนที่ใช้ผู้ช่วยได้ · ความจำเป็นของร้าน (tenant) ตามเดิม — ไม่มีของรายคน
  remember_fact: { needs: [], writesNow: true },
  forget_fact: { needs: [], writesNow: true },
  list_memories: OPEN,
  // ── อ่าน · ประตูเว็บไม่มีคีย์อ่าน ──
  // POS P3.9 ▸ R1 มติ 1: sales_summary / sales_by_day ย้ายเป็นเครื่องมือของทะเบียน POS (pos.report.view + สาขา — moduleToolQuery) ◂
  low_stock: { needs: [INVENTORY_READ] }, // AIGAP ก1 ▸ หน้าคลังทุกหน้า = requireInventoryPage (canReadInventory) — เท่า inventory_* ◂
  pending_leaves: OPEN, // hr/leave
  kb_search: OPEN, // /app/kb
  // ── อ่าน · ประตูเว็บไม่มีคีย์ แต่ผูกสาขา (requireUnit) ⇒ กรองสาขาในเครื่องมือ ──
  today_appointments: BRANCH,
  queue_waiting: BRANCH,
  shop_pending_orders: BRANCH,
  rental_active: BRANCH,
  restaurant_today: BRANCH,
  ticket_event_sales: BRANCH,
  // ── อ่าน · ประตูเว็บกรองรายแถวด้วยผู้อนุมัติ (approval/service listPending) ──
  approvals_pending: { needs: [], needsPerson: true },
  // ── อ่าน · มีคีย์ ──
  // ระบบแลกรางวัลรุ่นเดิม: หน้า reward/history (REWARD_PAGE_KEYS.history ใน modules/reward/ui.tsx) เปิดเมื่อถือคีย์ใดคีย์หนึ่ง — คืนชื่อลูกค้า (โค้ดรับของไม่คืนให้ AI)
  reward_list_redemptions: {
    needs: [],
    needsAny: [
      { module: "reward", action: "reward.redemption.create" },
      { module: "reward", action: "reward.redemption.fulfill" },
      { module: "reward", action: "reward.redemption.cancel" },
    ],
  },
  upcoming_schedule: { needs: [{ module: "calendar", action: "calendar.event.read" }] }, // /app/calendar (+ วันลาต้อง hr.leave.read)
  chat_unread_conversations: { needs: [{ module: "chat", action: "chat.conversation.read" }] }, // chat/guard requireChatRead
  member_count: { needs: [{ module: "member", action: "member.customer.read" }], scopedData: true, memberWholeShop: true },
  customer_search: { needs: [{ module: "member", action: "member.customer.read" }], scopedData: true },
  customer_points: { needs: [{ module: "member", action: "member.customer.read" }], scopedData: true },
  financial_summary: { needs: [{ module: "account", action: "account.report.view" }], scopedData: true },
  // CRM v1 ไม่มีคีย์อ่าน (CrmHub เดิม) · CRM v2 = crm.contact.read + การมองเห็น — ตัดสินรายระบบในเครื่องมือ
  recent_leads: { needs: [], scopedData: true },
  // CAL1.7 ▸ ปฏิทินส่วนตัว (สัญญา 32 §9 · R-CAL-18): ไม่มีคีย์ (ของตัวเอง) · เขียนทันที = คีย์ API ใช้ไม่ได้ · ไม่มีพารามิเตอร์ผู้รับ ◂
  calendar_add: { needs: [], writesNow: true, memberOnly: true },
  calendar_update: { needs: [], writesNow: true, memberOnly: true },
  calendar_cancel: { needs: [], writesNow: true, memberOnly: true },
  calendar_list: { needs: [], memberOnly: true },
  calendar_agenda: { needs: [], memberOnly: true },
  // ── เขียนทันที ──
  kb_auto_save: { needs: [{ module: "kb", action: "kb.article.create" }], writesNow: true }, // app/kb/actions.ts · คู่ข้อเสนอ kb_create_article
  // HR H4.3 ▸ อ่านด้วยสิทธิ์ของคนถาม (ผู้ดูจากแถว Membership ในฐาน · ขอบเขตตัดสินในตัวอ่านของ HR) — ไม่มีคน = ปฏิเสธ · คีย์ API = ปฏิเสธ (REST = H4.8) ◂
  hr_who_is_on_today: { needs: [], needsPerson: true, scopedData: true },
  hr_late_report: { needs: [], needsPerson: true, scopedData: true },
  hr_labor_percent: { needs: [], needsPerson: true, scopedData: true },
  hr_leave_balance: { needs: [], needsPerson: true, scopedData: true },
  // ── MCP batch A (16 ธ.ค.) ▸ เครื่องมืออ่านของระบบบาง — คีย์/ขอบเขต = ประตูเว็บของหน้าที่แสดงข้อมูลเดียวกัน (หัวไฟล์ tools-<โมดูล>.ts) ──
  // นัดหมาย: แท็บ /app/u/[unit]/booking/** = requireUnit (ไม่มีคีย์อ่าน) ⇒ BRANCH แบบ today_appointments · นัดของกิจการคิวแถวเดียวตรวจ lineAccess ในเครื่องมือ
  booking_list_services: BRANCH,
  booking_list_staff: BRANCH,
  booking_available_slots: BRANCH,
  booking_appointments: BRANCH,
  booking_get_appointment: BRANCH,
  booking_opening_hours: BRANCH,
  booking_closures: BRANCH,
  // บัตรคิว: /app/u/[unit]/queue = requireUnit ⇒ BRANCH แบบ queue_waiting
  queue_board: BRANCH,
  queue_setup: BRANCH,
  queue_ticket_status: BRANCH,
  queue_day_stats: BRANCH,
  // แชทลูกค้า: chat/guard requireChatRead (กล่องแชท · ห้อง · หน้าเชื่อมช่องทาง) + unitAccessWhere/canAccessConvUnit ในเครื่องมือ
  chat_list_conversations: { needs: [{ module: "chat", action: "chat.conversation.read" }] },
  chat_get_thread: { needs: [{ module: "chat", action: "chat.conversation.read" }] },
  chat_channels: { needs: [{ module: "chat", action: "chat.conversation.read" }] },
  chat_business_hours: { needs: [{ module: "chat", action: "chat.conversation.read" }] },
  // แชทภายใน: หน้า /app/sys/[id]/meeting ไม่มีคีย์อ่าน · เห็นห้อง/ข้อความตาม "ตัวคน" (listVisibleChannels · isChannelMember) ⇒ คนในร้านเท่านั้น
  meeting_list_channels: { needs: [], memberOnly: true },
  meeting_channel_messages: { needs: [], memberOnly: true },
  meeting_thread: { needs: [], memberOnly: true },
  meeting_channel_members: { needs: [], memberOnly: true },
  // คลังความรู้: /app/kb · /app/kb/[id] = requireTenant ⇒ OPEN แบบ kb_search
  kb_list_articles: OPEN,
  kb_list_categories: OPEN,
  kb_get_article: OPEN,
  // คูปอง: /app/sys/[id]/coupon/list + testValidateAction = requireTenant ⇒ OPEN (โค้ดเฉพาะคนซ่อนในเครื่องมือ)
  coupon_list: OPEN,
  coupon_get: OPEN,
  coupon_validate: OPEN,
  // สินค้า/สต็อก: requireInventoryPage = canReadInventory (HF-INV-0) — membershipCan ตัดสินคีย์นี้ด้วยตัวเดียวกัน (ด้านล่าง)
  inventory_search_items: { needs: [INVENTORY_READ] },
  inventory_get_item: { needs: [INVENTORY_READ] },
  inventory_item_movements: { needs: [INVENTORY_READ] },
  inventory_stock_summary: { needs: [INVENTORY_READ] },
};

/** เครื่องมือเสนอการกระทำที่เขียนมือ → kind ของข้อเสนอ (ชื่อไม่ตรงกันเฉพาะ schedule_task) */
export const HAND_ACTION_KIND: Readonly<Record<string, string>> = {
  inventory_receive: "inventory_receive",
  hr_decide_leave: "hr_decide_leave",
  marketing_create_campaign: "marketing_create_campaign",
  member_create: "member_create",
  reward_redeem: "reward_redeem",
  open_system: "open_system",
  inventory_create_item: "inventory_create_item",
  inventory_adjust: "inventory_adjust",
  hr_create_employee: "hr_create_employee",
  coupon_create: "coupon_create",
  record_expense: "record_expense",
  schedule_task: "ai_schedule_task",
  automation_create_rule: "automation_create_rule",
  // POS P3.9 ▸ R4 มติ 2: void_sale = เครื่องมือของทะเบียน POS (kind pos.sales.void · pos.sale.void) — kind เดิม void_sale ยังกดยืนยันได้ (proposals.ts) ◂
  pos_draft_po: "pos_draft_po", // POS P3.9 ▸ R5 มติ 8 (inventory.po.create) ◂
  pos_create_sale: "pos_create_sale",
  booking_create_appointment: "booking_create_appointment",
  hotel_create_reservation: "hotel_create_reservation",
  queue_issue_ticket: "queue_issue_ticket",
  shop_confirm_order: "shop_confirm_order",
  shop_refund_order: "shop_refund_order",
  kb_create_article: "kb_create_article",
  school_enroll: "school_enroll",
  school_mark_paid: "school_mark_paid",
  clinic_create_patient: "clinic_create_patient",
  rental_create_booking: "rental_create_booking",
  approval_decide: "approval_decide",
  inventory_consume: "inventory_consume",
  point_adjust: "point_adjust",
  ticket_mark_paid: "ticket_mark_paid",
  restaurant_close_bill: "restaurant_close_bill",
  refund_booking_deposit: "booking_refund_deposit", // SEC S1.12 ▸ R-S1.12b booking.deposit.refund ของคนกด ◂
  send_customer_message: "chat.send", // SEC S1.12 ▸ R-K14 chat.message.send ของคนกดอนุมัติ · ระดับ chat ต้อง DRAFT (ค่าเริ่มต้น READ ⇒ ไม่ยื่น) ◂
  hr_draft_roster: "hr_draft_roster", // HR H4.3 ▸ ร่างตารางกะ (คนกด = hr.employee.create + สาขาของทุกช่อง) ◂
  hr_flag_pattern: "hr_flag_pattern", // HR H4.3 ▸ บันทึกข้อสังเกตส่วนตัว (คนกด = ผู้ดูข้อมูลบันทึก) ◂
  // MCP batch B ▸ ข้อเสนอเขียนของ 8 ระบบ — คีย์ของผู้เสนอ = คีย์ของคนกด (kindAccessOf · KIND_ACCESS_ANY_OF) · รายสาขา/รายแถวตรวจในเครื่องมือ ◂
  booking_set_appointment_status: "booking_set_status",
  booking_reschedule_appointment: "booking_reschedule",
  booking_add_closure: "booking_add_closure",
  booking_remove_closure: "booking_remove_closure",
  booking_set_service_offered: "booking_set_service_offered",
  queue_call_next: "queue_call_next",
  queue_recall_ticket: "queue_recall",
  queue_skip_ticket: "queue_skip",
  queue_serve_ticket: "queue_serve",
  queue_mark_done: "queue_mark_done",
  queue_cancel_ticket: "queue_cancel_ticket",
  queue_recall_skipped: "queue_recall_skipped",
  queue_transfer_ticket: "queue_transfer",
  chat_assign_conversation: "chat_assign",
  chat_set_conversation_status: "chat_set_status",
  chat_link_customer: "chat_link_customer",
  chat_tag_conversation: "chat_tag",
  meeting_post_message: "meeting_post",
  meeting_create_channel: "meeting_create_channel",
  meeting_join_channel: "meeting_join_channel",
  meeting_invite_member: "meeting_invite",
  kb_update_article: "kb_update_article",
  coupon_set_active: "coupon_set_active",
  inventory_update_item: "inventory_update_item",
  inventory_transfer_stock: "inventory_transfer",
  inventory_archive_item: "inventory_archive_item",
};

/**
 * SEC S1.3 ▸ เครื่องมือเขียนมือที่ไม่มีคีย์สิทธิ์ (needs ว่าง) แต่อ่านข้อมูลของโมดูลหนึ่ง → โมดูลนั้น (ใช้กับระดับต่อระบบเท่านั้น
 *   ไม่เปลี่ยนด่าน membership) · ไม่อยู่ที่นี่และ needs ว่าง = แกนกลาง (list_systems · ask_clarify · ความจำ · เปิดเคส · คำแนะนำการเติบโต) ◂
 */
export const HAND_TOOL_MODULE: Readonly<Record<string, string>> = {
  low_stock: "inventory",
  pending_leaves: "hr",
  kb_search: "kb",
  reward_list_redemptions: "reward",
  today_appointments: "booking",
  queue_waiting: "queue",
  shop_pending_orders: "shop",
  rental_active: "rental",
  restaurant_today: "restaurant",
  ticket_event_sales: "ticket",
  approvals_pending: "approval",
  recent_leads: "crm",
  // HR H4.3 ▸ เครื่องมือ HR ของผู้ช่วย (ระดับต่อระบบ hr: OFF = ไม่ยื่น · READ = อ่านเท่านั้น) ◂
  hr_who_is_on_today: "hr",
  hr_late_report: "hr",
  hr_labor_percent: "hr",
  hr_leave_balance: "hr",
  hr_draft_roster: "hr",
  hr_flag_pattern: "hr",
  // MCP batch A ▸ เครื่องมืออ่านของระบบบาง (needs ว่าง ⇒ ต้องประกาศโมดูลที่นี่ · แชท/คลังได้โมดูลจาก needs อยู่แล้ว) ◂
  booking_list_services: "booking",
  booking_list_staff: "booking",
  booking_available_slots: "booking",
  booking_appointments: "booking",
  booking_get_appointment: "booking",
  booking_opening_hours: "booking",
  booking_closures: "booking",
  queue_board: "queue",
  queue_setup: "queue",
  queue_ticket_status: "queue",
  queue_day_stats: "queue",
  meeting_list_channels: "meeting",
  meeting_channel_messages: "meeting",
  meeting_thread: "meeting",
  meeting_channel_members: "meeting",
  kb_list_articles: "kb",
  kb_list_categories: "kb",
  kb_get_article: "kb",
  coupon_list: "coupon",
  coupon_get: "coupon",
  coupon_validate: "coupon",
};

/**
 * S1.3b ▸ (รีวิว C3) เครื่องมือแกนกลางที่ประกาศชัด — ไม่แตะข้อมูลของโมดูลใด ⇒ ระดับต่อระบบไม่ตัด (`toolModuleOf` = null)
 *   เครื่องมือเขียนมือที่ `needs` ว่างต้องอยู่ที่นี่ หรือใน HAND_TOOL_MODULE — ไม่อยู่ทั้งคู่ = "__unmapped__" ⇒ `accessVerdict` ปฏิเสธ (ปิดไว้ก่อน)
 *   growth_recommendations: ส่วนที่อ่านลูกค้า/บิลตัดในตัวเครื่องมือตาม TOOL_EXTRA_MODULES (access-rules.ts)
 *   propose_plan / load_skill อยู่ในรายการเพื่อให้ทะเบียนครบ (propose_plan ตรวจระดับรายขั้น · load_skill เป็นของชั้น service) ◂
 */
export const HAND_TOOL_CORE: ReadonlySet<string> = new Set([
  "ask_clarify",
  "list_systems",
  "propose_plan",
  "load_skill",
  "remember_fact",
  "forget_fact",
  "list_memories",
  "support_open_case",
  "growth_recommendations",
  // CAL1.7 ▸ ปฏิทินส่วนตัว — ระดับเลขาของร้านไม่ตัด (ข้อมูลของคน ไม่ใช่ของร้าน · M3/M4 · มติ Q2) · calendar_agenda ตัดแหล่งร้านที่ OFF ในตัว ◂
  "calendar_add",
  "calendar_update",
  "calendar_cancel",
  "calendar_list",
  "calendar_agenda",
]);

/** S1.3b ▸ โมดูลของเครื่องมือที่ไม่มีใครประกาศ — ไม่อยู่ใน AI_MODULES/ALWAYS_ON ⇒ `levelVerdict` ปฏิเสธเสมอ ◂ */
export const UNMAPPED_TOOL_MODULE = "__unmapped__";

/** `propose_plan` — ยื่นให้ทุกคน · แต่ละขั้นตรวจด้วย kind ของขั้นนั้นใน tools.ts (`actorCanConfirmKind`) */
export const PLAN_TOOL = "propose_plan";

/** เครื่องมือของทะเบียนโมดูล → คีย์ของ op (อ่าน = คีย์อ่าน · เขียน = คีย์ของคนกดยืนยัน = KIND_ACCESS ของ kind นั้น) */
function moduleToolQuery(name: string): AccessQuery | null {
  const account = accountToolScope(name);
  if (account) return { module: "account", action: account };
  const kanban = kanbanToolScope(name);
  if (kanban) return { module: "kanban", action: kanban };
  const member = memberToolScope(name);
  if (member) return { module: "member", action: member };
  const crm = crmApi.crmToolScope(name);
  if (crm) return { module: "crm", action: crm };
  // POS P3.9 ▸ R1: tool ของทะเบียน POS → op.action (อ่าน = คีย์อ่าน · เขียน = คีย์ของคนกดยืนยัน = posKindAccess) ◂
  const pos = posToolScope(name);
  if (pos) return { module: "pos", action: pos };
  // HRAPI-0 ▸ เครื่องมือของทะเบียน HR (คีย์ = scope · คน = ด่านของหน้าจอ — membershipToolVerdict) ◂
  const hr = hrToolScope(name);
  if (hr) return { module: "hr", action: hr };
  return null;
}

/** เครื่องมือของทะเบียนที่อ่านข้อมูลของโมดูลที่สองมาประกอบข้อเสนอ ⇒ ต้องมีคีย์ของโมดูลนั้นด้วย */
const EXTRA_MODULE_TOOL_NEEDS: Readonly<Record<string, readonly AccessQuery[]>> = {
  // อ่านข้อความในห้องแชทลูกค้ามาร่างการ์ด — ประตูเว็บของการอ่านแชท = chat.conversation.read (chat/guard.ts requireChatRead)
  kanban_card_from_chat: [{ module: "chat", action: "chat.conversation.read" }],
};

/** B2-R1 (R1-10) ▸ โมดูลที่สองที่เครื่องมือนี้อ่านมาประกอบ — การเชื่อม MCP ต้องได้หัวข้อนั้นด้วย (mcp/tools.ts personSurfaceVerdict) ◂ */
export const secondModulesOf = (name: string): readonly string[] => (Object.hasOwn(EXTRA_MODULE_TOOL_NEEDS, name) ? EXTRA_MODULE_TOOL_NEEDS[name]!.map((q) => q.module) : []);

/** คนในร้าน/งานภายใน ทำ action นี้ได้ไหม — ตัวตัดสินของโมดูลนั้นเอง (ความหมายเดียวกับหน้าจอ) */
export function membershipCan(m: MembershipCtx, q: AccessQuery, userId = ""): boolean {
  switch (q.module) {
    case "crm":
      return crmCan({ role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, q.action);
    case "member": {
      const actor = toMemberActor(userId, m);
      return q.action === "member.customer.read" ? canReadMember(actor) : hasMemberPerm(actor, q.action);
    }
    case "account":
      return membershipCanAccount(m, q.action);
    case "kanban":
      return kanbanMembershipCan(m, q.action);
    case "inventory":
      // MCP batch A ▸ คีย์อ่านของคลัง = ตัวตัดสินเดียวกับหน้าเว็บ (`canReadInventory` · HF-INV-0: สิทธิ์เขียนคลังใด ๆ ⇒ อ่านได้) ·
      //   คีย์อื่นของคลัง (ข้อเสนอ receive/adjust/consume/create/po) = evaluate ตามเดิมทุกไบต์ ◂
      return q.action === INVENTORY_READ.action ? canReadInventory(m) : evaluate(m, q);
    default:
      return evaluate(m, q);
  }
}

export type ToolVerdict = { ok: true } | { ok: false; reason: string };

const OK: ToolVerdict = { ok: true };
const DENY_KEY: ToolVerdict = { ok: false, reason: "คีย์ API นี้ใช้เครื่องมือนี้ไม่ได้ — ใช้เครื่องมือของระบบที่คีย์ได้รับสิทธิ์ หรือคีย์ API กลางของร้าน" };
// CRM C5.5-fix13 ▸ hunt-4 H4-4 (G1 r2 F4 "รายการเครื่องมือไม่ยื่นเครื่องมือที่ตัวรันปฏิเสธ"): เครื่องมือ **อ่าน** ของ CRM อ่านด้วยสิทธิ์ของ "คนที่ถาม"
//   เท่านั้น (มติ C1.10 ข้อ 8 · `crm/api/tools.ts` NO_HUMAN) — คีย์ API ไม่ใช่คน ⇒ ตัวรันปฏิเสธเสมอ ⇒ ด่านนี้ปฏิเสธก่อน: รายการ skill/tool ไม่ยื่นให้คีย์ ·
//   route ตอบ 403 พร้อมทางที่ใช้ได้จริง (REST ของ CRM) · เครื่องมือ **เขียน** ของ CRM (ข้อเสนอให้เจ้าของกดยืนยัน) คงเดิม ◂
const DENY_KEY_CRM_READ: ToolVerdict = {
  ok: false,
  reason: "เครื่องมืออ่านข้อมูล CRM ของผู้ช่วยใช้ได้เฉพาะคนในร้านที่เปิดผู้ช่วยในแอป (ผู้ช่วยอ่านด้วยสิทธิ์ของคนที่ถาม) — คีย์ API อ่านข้อมูล CRM ได้ทาง REST API ที่ /api/v1/crm ด้วยคีย์ใบเดียวกันนี้",
};
const isCrmReadTool = (name: string): boolean => crmApi.crmToolInfos().some((t) => t.name === name && !t.write);
/** K3k ▸ เหตุเดียวกับ CRM: รายการบอร์ดในคลังตอบตาม "คนที่ถามกู้ใบไหนได้" — ตัวรันปฏิเสธคีย์เสมอ (`kanban/api/ops/boards.ts` callerUnknown) ⇒ ไม่ยื่นให้คีย์ ◂ */
const KANBAN_ARCHIVED_TOOL = "kanban_list_archived_boards";
const DENY_KEY_KANBAN_ARCHIVED: ToolVerdict = {
  ok: false,
  reason: 'รายการบอร์ดในคลังแบบ "ที่คนนี้กู้ได้" ใช้ได้เฉพาะเมื่อรู้ว่าใครถาม — คีย์ API หาบอร์ดในคลังได้จาก kanban_list_boards โดยส่ง includeArchived เป็น "true" แล้วดูบอร์ดที่ status เป็น ARCHIVED',
};
const denyMember = (q: AccessQuery): ToolVerdict => ({
  ok: false,
  reason: `คุณไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ (ต้องมีสิทธิ์ ${q.action}) — ขอให้เจ้าของร้านเปิดสิทธิ์ให้ก่อน`,
});

function apiKeyHandOk(actor: AiApiKeyActor, rule: HandRule): boolean {
  if (rule.writesNow || rule.scopedData || [...rule.needs, ...(rule.needsAny ?? [])].some((q) => SCOPED_MODULES.has(q.module))) return false;
  return isGeneralKeyActor(actor);
}

/** ชื่อนี้รู้จักในตารางสิทธิ์ไหม (ทะเบียนเครื่องมือทุกตัวต้องรู้จัก — ข้อสอบ G1 ตรวจ) */
export function toolIsMapped(name: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(HAND_TOOL_ACCESS, name) ||
    (Object.prototype.hasOwnProperty.call(HAND_ACTION_KIND, name) && kindAccessOf(HAND_ACTION_KIND[name]) !== null) ||
    name === PLAN_TOOL ||
    moduleToolQuery(name) !== null
  );
}

/**
 * ผู้กระทำนี้ใช้เครื่องมือนี้ได้ไหม (ด่านคีย์สิทธิ์ — การมองเห็นรายแถวตรวจในเครื่องมือ)
 * `opts.crmLegacyLead` = ร้าน CRM รุ่นเดิม (ผู้เรียกคำนวณ) — `crm_create_lead` เปิดให้คีย์ทุกใบเหมือนก่อน C1.10 (กติกาเดิมของ route)
 */
export function toolVerdict(actor: AiActor, name: string, opts: { crmLegacyLead?: boolean; access?: AccessMap } = {}): ToolVerdict {
  // H1 ▸ เครื่องมือที่มีความหมายเฉพาะกับ AI ของเรา: สวิตช์ปิด = ไม่ยื่น/ไม่ลงรายการ/เรียกไม่ได้ ทุกประตู (MCP คีย์+OAuth · MCP บัญชี · REST · runTool) ◂
  if (OWN_AI_ONLY_TOOLS.has(name) && !ownAiEnabled()) return { ok: false, reason: OWN_AI_OFF_TH };
  const base = membershipToolVerdict(actor, name, opts);
  // SEC S1.3 ▸ สิทธิ์สุทธิ = membership ∩ ระดับต่อระบบของร้าน — ตรวจ membership ก่อน (เหตุผลเดิม) แล้วค่อยระดับ · ไม่ส่ง access = เดิมทุกไบต์ ◂
  if (!base.ok || !opts.access) return base;
  return accessVerdict(opts.access, name);
}

/**
 * H2-R1 (S1) ▸ AI ภายนอกเสนอแผนหลายขั้นไม่ได้ (REST ให้เท่ากับ MCP ที่ตัด propose_plan ออกอยู่แล้ว · ไม่ขึ้นกับสวิตช์ AI ของเราเอง):
 *   สรุปของแต่ละขั้นเป็นข้อความที่ผู้เรียกเขียนเอง ⇒ ให้เสนอทีละรายการ (คำสรุปสร้างจากเซิร์ฟเวอร์) ◂
 */
const DENY_KEY_PLAN: ToolVerdict = { ok: false, reason: "AI ภายนอกเสนอเป็นแผนหลายขั้นไม่ได้ — ให้เรียกเครื่องมือของแต่ละงานเพื่อเสนอทีละรายการ แล้วให้คนในร้านกดยืนยัน" };

function membershipToolVerdict(actor: AiActor, name: string, opts: { crmLegacyLead?: boolean }): ToolVerdict {
  const hand = Object.prototype.hasOwnProperty.call(HAND_TOOL_ACCESS, name) ? HAND_TOOL_ACCESS[name] : null;
  const kind = Object.prototype.hasOwnProperty.call(HAND_ACTION_KIND, name) ? HAND_ACTION_KIND[name] : null;
  const mod = hand || kind || name === PLAN_TOOL ? null : moduleToolQuery(name);
  if (!hand && !kind && name !== PLAN_TOOL && !mod) return { ok: false, reason: `ไม่รู้จักเครื่องมือ "${name}"` };

  if (actor.kind === "apiKey") {
    if (mod) {
      if (mod.module === "crm" && isCrmReadTool(name)) return DENY_KEY_CRM_READ; // CRM C5.5-fix13 ▸ H4-4 ◂
      if (name === KANBAN_ARCHIVED_TOOL && toolAllowedForApiKey(name, actor.scopes, opts)) return DENY_KEY_KANBAN_ARCHIVED; // K3k ▸ คีย์ที่ไม่มีสิทธิ์บอร์ดงาน = ข้อความเดิม ◂
      const extra = EXTRA_MODULE_TOOL_NEEDS[name] ?? [];
      if (extra.length > 0 && !isGeneralKeyActor(actor)) return DENY_KEY;
      return toolAllowedForApiKey(name, actor.scopes, opts) ? OK : DENY_KEY;
    }
    if (hand?.memberOnly) return DENY_KEY; // calendar_b ▸ review b m2 ◂
    if (hand) return apiKeyHandOk(actor, hand) ? OK : DENY_KEY;
    if (kind && kindNeedsPerson(kind)) return DENY_KEY; // MCP batch B ▸ แชทภายใน = คนในร้านเท่านั้น (แบบเครื่องมืออ่าน memberOnly) ◂
    if (kind) return actorCanConfirmKind(actor, kind) ? OK : DENY_KEY;
    return DENY_KEY_PLAN; // propose_plan
  }

  const m = aiActorMembership(actor);
  if (!m) return { ok: false, reason: "ไม่ทราบว่าใครเป็นผู้ใช้เครื่องมือนี้ จึงยังทำรายการให้ไม่ได้" }; // งานภายในปลอม (r2 F5)
  const userId = actor.kind === "member" ? actor.userId : "";
  if (hand?.branchScoped && actorBranches(actor)?.length === 0) {
    return { ok: false, reason: "คุณไม่มีสิทธิ์ดูข้อมูลส่วนนี้: ข้อมูลแยกตามสาขา และบัญชีนี้ยังไม่ได้รับสิทธิ์สาขาใดเลย (ไม่ได้แปลว่าไม่มีข้อมูล) — ขอให้เจ้าของร้านกำหนดสาขาให้ก่อน" };
  }
  if (hand?.memberOnly && actor.kind !== "member") return { ok: false, reason: "ปฏิทินส่วนตัวใช้ได้เฉพาะสมาชิกในแอป" }; // calendar_b ◂
  if (kind && kindNeedsPerson(kind) && actor.kind !== "member") return { ok: false, reason: "รายการนี้ทำในนามคนในร้านเท่านั้น งานอัตโนมัติจึงเสนอไม่ได้" }; // MCP batch B ◂
  // MCP batch B ▸ kind ที่ปุ่มเว็บยอมคีย์ใดคีย์หนึ่ง (KIND_ACCESS_ANY_OF) — ผ่านเมื่อถือคีย์ใดก็ได้ (ตัวเดียวคือ KIND_ACCESS เดิมทุกไบต์) ◂
  if (kind && !hand) {
    const keys = kindAccessKeysOf(kind);
    if (keys.length === 0) return denyMember({ module: "ai", action: "__unknown_kind__" });
    return membershipCanKind(m, kind, userId) ? OK : denyMember(keys[0]!);
  }
  if (hand?.needsPerson && actor.kind !== "member") {
    return { ok: false, reason: "งานอัตโนมัติไม่มีสิทธิ์ดูรายการนี้: รายการรออนุมัติขึ้นกับว่าใครเป็นผู้อนุมัติ (ไม่ได้แปลว่าไม่มีรายการรออนุมัติ)" };
  }
  if (hand?.memberWholeShop && isUnitScoped(toMemberActor(userId, m))) {
    return { ok: false, reason: "คุณไม่มีสิทธิ์ดูตัวเลขนี้: จำนวนสมาชิกเป็นตัวเลขรวมทั้งร้าน แต่บัญชีนี้เห็นสมาชิกเฉพาะบางสาขา — ค้นสมาชิกรายคนได้ตามปกติ" };
  }
  // HRAPI-0 ▸ op.action ของ HR เป็น scope ของคีย์ (คนถือไม่ได้) ⇒ คนตัดสินด้วยด่านของหน้าจอ (hr/api/access.ts) ◂
  if (mod?.module === "hr") {
    const no = hrPersonToolRefusal(name, hrViewerFrom(m, userId));
    return no === null ? OK : { ok: false, reason: no };
  }
  const needs: readonly AccessQuery[] = hand
    ? hand.needs
    : kind
      ? [kindAccessOf(kind) ?? { module: "ai", action: "__unknown_kind__" }]
      : mod
        ? [mod, ...(EXTRA_MODULE_TOOL_NEEDS[name] ?? [])]
        : [];
  for (const q of needs) {
    if (!membershipCan(m, q, userId)) return denyMember(q);
  }
  const any = hand?.needsAny ?? [];
  if (any.length > 0 && !any.some((q) => membershipCan(m, q, userId))) {
    return denyMember({ module: any[0]!.module, action: any.map((q) => q.action).join(" หรือ ") });
  }
  return OK;
}

/** MCP batch B ▸ kind นี้ลงมือ "ในนามคน" (แชทภายใน) — คีย์ API/งานภายในเสนอ/กดไม่ได้ ◂ */
export function kindNeedsPerson(kind: string): boolean {
  const q = kindAccessOf(kind);
  return !!q && PERSON_ONLY_KIND_MODULES.has(q.module);
}

/** MCP batch B ▸ คน/งานภายในถือคีย์ของ kind นี้ไหม (คีย์ใดคีย์หนึ่งของ KIND_ACCESS_ANY_OF · ไม่มีชุด = คีย์เดียวเดิม) — ตัวตัดสินของโมดูลเดิม (membershipCan) ◂ */
export function membershipCanKind(m: MembershipCtx, kind: string, userId = ""): boolean {
  if (isHrSelfKind(kind)) return userId !== ""; // HRAPI-0 รอบแก้ (B5) ▸ งานของตัวพนักงานเอง: คนจริงทุกคน — ใครกดได้ตัดสินที่ hrOpPreClaim ◂
  return kindAccessKeysOf(kind).some((q) => membershipCan(m, q, userId));
}

/** HRAPI-24-FIX ▸ kind เขียนมือที่เลิกใช้แล้ว — คีย์ API (รวมคีย์กลาง) เสนอไม่ได้ทั้งเดี่ยวและในแผน: มีเครื่องมือของทะเบียน HR ที่ตรวจผู้ออกคีย์/สาขาแทน ◂ */
const KEYLESS_KINDS: ReadonlySet<string> = new Set(["hr_create_employee"]);

/** ผู้ถามกดยืนยันข้อเสนอ kind นี้เองได้ไหม — ด่านของเครื่องมือเสนอ + แต่ละขั้นของแผน */
export function actorCanConfirmKind(actor: AiActor, kind: string): boolean {
  const q = kindAccessOf(kind);
  if (!q) return false;
  if (kindNeedsPerson(kind) && actor.kind !== "member") return false; // MCP batch B ◂
  if (actor.kind === "apiKey") {
    if (KEYLESS_KINDS.has(kind)) return false; // HRAPI-24-FIX ◂
    // คีย์: kind ของโมดูลที่มีทะเบียน = เครื่องมือของทะเบียน (route + toolVerdict ตรวจ scope แล้ว) · kind เขียนมือ = คีย์กลางเท่านั้น
    return SCOPED_MODULES.has(q.module) ? false : isGeneralKeyActor(actor);
  }
  const m = aiActorMembership(actor);
  return !!m && membershipCanKind(m, kind, actor.kind === "member" ? actor.userId : "");
}

/**
 * สาขาที่ผู้กระทำเปิดได้ — ประตูเว็บของโมดูลแกนสาขา (นัด/คิว/ร้านค้า/เช่า/ร้านอาหาร/ตั๋ว) = `requireUnit` → `canAccessUnit`
 * null = ไม่จำกัด (OWNER · unitAccess "*" · คีย์ API = ระดับร้านแบบ REST รุ่นเดิมที่วนทุกสาขา) · [] = ไม่มีสาขาใดเลย (⇒ ปฏิเสธที่ toolVerdict)
 * (ความหมายเดียวกับ `canAccessUnit` ของ rbac ทุกกรณี — tools.ts ทำเป็น where เพื่อนับ/รวมยอดในฐานข้อมูล)
 */
export function actorBranches(actor: AiActor): string[] | null {
  if (actor.kind === "apiKey") return null;
  const m = aiActorMembership(actor);
  if (!m) return [];
  if (m.role === "OWNER" || m.unitAccess.includes("*")) return null;
  return [...m.unitAccess];
}

/** ชื่อเครื่องมือที่ผู้กระทำนี้ใช้ได้ (ตัวกรองของการยื่นเครื่องมือ) · SEC S1.3 ▸ `access` = ระดับต่อระบบของร้าน (ไม่ส่ง = เดิม) ◂ */
export function toolsOfferedTo(actor: AiActor, names: readonly string[], access?: AccessMap): string[] {
  return names.filter((n) => toolVerdict(actor, n, access ? { access } : {}).ok);
}

// ─────────────────────────────────────────────────────────────────────────────
// SEC S1.3 ▸ ระดับต่อระบบ (OFF/READ/DRAFT) ของเครื่องมือ — ชื่อเครื่องมือ → โมดูล + เขียนหรือไม่ (ตารางชุดเดียวกับด่าน membership ข้างบน)
//   กติการะดับเอง (`levelVerdict`) อยู่ที่ secretary/access-rules.ts · ผู้ใช้ภายนอก import ผ่าน secretary/access.ts ◂
// ─────────────────────────────────────────────────────────────────────────────

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * โมดูลที่เครื่องมือนี้แตะ · null = แกนกลาง (ไม่ถูกตัดด้วยระดับ)
 * S1.3b ▸ ชื่อที่ไม่ได้ประกาศที่ใดเลย (hand tool needs ว่างที่ไม่อยู่ใน CORE/MODULE · kind ไม่รู้จัก · ชื่อแปลก) = "__unmapped__" (ปิดไว้ก่อน) ◂
 */
export function toolModuleOf(name: string): string | null {
  if (has(HAND_TOOL_ACCESS, name)) {
    if (has(HAND_TOOL_MODULE, name)) return HAND_TOOL_MODULE[name];
    const first = HAND_TOOL_ACCESS[name].needs[0]?.module;
    if (first) return first;
    return HAND_TOOL_CORE.has(name) ? null : UNMAPPED_TOOL_MODULE;
  }
  if (has(HAND_ACTION_KIND, name)) return kindAccessOf(HAND_ACTION_KIND[name])?.module ?? UNMAPPED_TOOL_MODULE;
  if (name === PLAN_TOOL) return null; // แต่ละขั้นตรวจระดับตอนเสนอ (tools.ts propose_plan) + ก่อน claim (plans.ts) + ตอนรัน (runKind)
  if (HAND_TOOL_CORE.has(name)) return null; // load_skill (ชั้น service)
  return moduleToolQuery(name)?.module ?? UNMAPPED_TOOL_MODULE;
}

/** เครื่องมือของทะเบียน op ที่เป็นการเขียน (op.kind ≠ read) · null = ไม่ใช่เครื่องมือของทะเบียน */
function registryToolWrite(name: string): boolean | null {
  for (const infos of [accountToolInfos(), kanbanToolInfos(), memberToolInfos(), crmApi.crmToolInfos(), posToolInfos(), hrToolInfos()]) {
    const t = infos.find((i) => i.name === name);
    if (t) return t.write;
  }
  return null;
}

/** เครื่องมือนี้เขียน/เสนอการเขียนไหม (= `AiTool.action` · เขียนทันที · op เขียนของทะเบียน) — ชื่อที่ไม่รู้จัก = true (ปิดไว้ก่อน) */
export function toolIsWrite(name: string): boolean {
  if (has(HAND_ACTION_KIND, name) || name === PLAN_TOOL) return true;
  if (has(HAND_TOOL_ACCESS, name)) return HAND_TOOL_ACCESS[name].writesNow === true;
  return registryToolWrite(name) ?? true;
}

/** ระดับของร้านยอมให้ใช้เครื่องมือนี้ไหม (OFF = ปฏิเสธ · READ + เขียน = ปฏิเสธ) · โมดูลที่สองที่เครื่องมืออ่านมาประกอบ (แชท) ต้องไม่ OFF */
export function accessVerdict(access: AccessMap, name: string): ToolVerdict {
  const module = toolModuleOf(name);
  if (module === UNMAPPED_TOOL_MODULE) {
    // S1.3b ▸ (C3) ไม่รู้ว่าเครื่องมือนี้แตะระบบไหน ⇒ ไม่ให้ใช้เมื่อร้านตั้งระดับต่อระบบ (ปิดไว้ก่อน) ◂
    return { ok: false, reason: `เครื่องมือ "${name}" ยังไม่ได้ระบุว่าแตะระบบใดของร้าน จึงยังให้เลขาใช้ไม่ได้ — แจ้งทีมงานเลขาได้ที่เมนูช่วยเหลือ` };
  }
  const main = levelVerdict(access, module, toolIsWrite(name));
  if (!main.ok) return main;
  for (const q of EXTRA_MODULE_TOOL_NEEDS[name] ?? []) {
    const extra = levelVerdict(access, q.module, false);
    if (!extra.ok) return extra;
  }
  return OK;
}

/** ระดับของร้านยอมให้ลงมือ kind นี้ไหม (ต้อง DRAFT · โมดูลแกนกลาง = ผ่าน) · kind ที่ไม่รู้จัก = ปฏิเสธ */
export function kindAllowedByAccess(access: AccessMap, kind: string): ToolVerdict {
  // H1-R1 ▸ ข้อเสนอ/ขั้นของแผนที่มีไว้ให้ AI ของเราทำ (สร้างไว้ตอนยังเปิด): สวิตช์ปิด = กล่องไม่ให้กด · ประตูยืนยันปฏิเสธ คง PENDING ◂
  if (OWN_AI_ONLY_KINDS.has(kind) && !ownAiEnabled()) return { ok: false, reason: OWN_AI_OFF_TH };
  const q = kindAccessOf(kind);
  if (!q) return { ok: false, reason: "ไม่รู้จักประเภทข้อเสนอนี้" };
  return levelVerdict(access, q.module, true);
}
