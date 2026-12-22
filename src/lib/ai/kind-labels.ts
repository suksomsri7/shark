// kind-labels.ts — ชื่อไทยสั้นของชนิดข้อเสนอ (ป้ายบนการ์ดรออนุมัติของแอป/เว็บ) · **pure** (import แค่ชนิดจาก kind-tables)
//
// ทำไมมีที่เซิร์ฟเวอร์: แอปมือถือมีชื่อ kind ของตัวเอง (i18n sec.kind.*) แต่ kind ใหม่ที่เพิ่มฝั่งเซิร์ฟเวอร์ภายหลังจะขึ้น "งานใน <ระบบ>"
//   จนกว่าจะออกแอปรุ่นใหม่ ⇒ DTO ของกล่องรออนุมัติ/ข้อเสนอส่ง `kindLabel` (ไทย) ไปด้วย — แอปใช้เมื่อไม่มีคำของตัวเอง
// ตารางพิมพ์ชนิดเป็น Record<StaticProposalKind, …> ⇒ เพิ่ม kind ในตารางคงที่แล้วลืมตั้งชื่อ = typecheck ล้ม
// kind ที่ derive จากทะเบียน op (บัญชี account.* · บอร์ดงาน · สมาชิก · CRM · POS) ไม่อยู่ที่นี่ — ไม่มีชื่อ = null (แอปใช้คำของตัวเอง/ทางสำรอง)
import type { StaticProposalKind } from "./kind-tables";

export const KIND_LABEL_TH: Readonly<Record<StaticProposalKind, string>> = {
  inventory_receive: "รับสินค้าเข้าคลัง",
  hr_decide_leave: "อนุมัติ/ไม่อนุมัติใบลา",
  marketing_create_campaign: "สร้างแคมเปญ",
  member_create: "เพิ่มสมาชิก",
  open_system: "เปิดระบบใหม่",
  inventory_create_item: "เพิ่มสินค้า",
  inventory_adjust: "ปรับยอดสต็อก",
  hr_create_employee: "เพิ่มพนักงาน",
  coupon_create: "สร้างคูปอง",
  kanban_create_card: "สร้างการ์ดงาน",
  kanban_create_board: "สร้างบอร์ดงาน",
  record_expense: "บันทึกค่าใช้จ่าย",
  pos_create_sale: "เปิดบิลขาย",
  pos_draft_po: "ร่างใบสั่งซื้อ",
  booking_create_appointment: "สร้างนัดหมาย",
  hotel_create_reservation: "จองห้องพัก",
  queue_issue_ticket: "ออกบัตรคิว",
  shop_confirm_order: "ยืนยันออเดอร์",
  crm_create_lead: "เพิ่มลูกค้าใหม่",
  kb_create_article: "เพิ่มบทความ",
  school_enroll: "ลงทะเบียนเรียน",
  school_mark_paid: "บันทึกรับค่าเรียน",
  clinic_create_patient: "เพิ่มคนไข้",
  rental_create_booking: "จองเช่าของ",
  approval_decide: "ตัดสินคำขออนุมัติ",
  inventory_consume: "ตัดสต็อกใช้ไป",
  reward_redeem: "แลกรางวัล",
  point_adjust: "ปรับแต้ม",
  ticket_mark_paid: "บันทึกรับเงินค่าตั๋ว",
  ai_schedule_task: "ตั้งงานประจำ",
  automation_create_rule: "ตั้งกฎอัตโนมัติ",
  void_sale: "ยกเลิกบิลขาย",
  cancel_appointment: "ยกเลิกนัด",
  cancel_reservation: "ยกเลิกการจองห้อง",
  kanban_archive_card: "เก็บการ์ดงาน",
  shop_refund_order: "คืนเงินออเดอร์",
  restaurant_close_bill: "ปิดบิลโต๊ะ",
  "chat.send": "ส่งข้อความถึงลูกค้า",
  booking_refund_deposit: "คืนมัดจำ",
  "kb.save": "บันทึกความรู้",
  "memory.forget": "ลบความจำของร้าน",
  "support.open": "เปิดเคสถึงทีมเลขา",
  hr_draft_roster: "ร่างตารางกะ",
  hr_flag_pattern: "บันทึกข้อสังเกตพนักงาน",
  // MCP batch B (26 ชนิด)
  booking_set_status: "เปลี่ยนสถานะนัด",
  booking_reschedule: "เลื่อนนัด",
  booking_add_closure: "เพิ่มวันหยุด",
  booking_remove_closure: "ลบวันหยุด",
  booking_set_service_offered: "เปิด/ปิดบริการ",
  queue_call_next: "เรียกคิวถัดไป",
  queue_recall: "เรียกคิวซ้ำ",
  queue_skip: "ข้ามคิว",
  queue_serve: "เริ่มให้บริการคิว",
  queue_mark_done: "ปิดคิวว่าเสร็จ",
  queue_cancel_ticket: "ยกเลิกบัตรคิว",
  queue_recall_skipped: "เรียกคิวที่ข้ามไปกลับมา",
  queue_transfer: "โอนคิว",
  chat_assign: "มอบหมายห้องแชท",
  chat_set_status: "เปลี่ยนสถานะห้องแชท",
  chat_link_customer: "ผูกแชทกับลูกค้า",
  chat_tag: "ติดแท็กห้องแชท",
  meeting_post: "โพสต์ในแชททีม",
  meeting_create_channel: "สร้างห้องแชททีม",
  meeting_join_channel: "เข้าห้องแชททีม",
  meeting_invite: "ชวนเข้าห้องแชททีม",
  kb_update_article: "แก้บทความ",
  coupon_set_active: "เปิด/ปิดคูปอง",
  inventory_update_item: "แก้ข้อมูลสินค้า",
  inventory_transfer: "โอนสต็อก",
  inventory_archive_item: "เก็บสินค้าถาวร (เลิกขาย)",
};

const has = (k: string): k is StaticProposalKind => Object.prototype.hasOwnProperty.call(KIND_LABEL_TH, k);

/** ชื่อไทยของ kind · ไม่รู้จัก (รวม kind ของทะเบียน op) = null */
export function kindLabelTh(kind: string | null | undefined): string | null {
  return typeof kind === "string" && has(kind) ? KIND_LABEL_TH[kind] : null;
}
