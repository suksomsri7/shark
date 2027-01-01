// kind-tables.ts — ตารางชนิดข้อเสนอ (สิทธิ์ของคนกดยืนยัน · ชุดที่ต้องยืนยัน 2 ชั้น) · **pure ล้วน** (SEC S1.7 · R-S1.7d)
//
// ทำไมแยกจาก proposals.ts: `secretary/kind-class.ts` (ชั้นความเสี่ยง) ต้องใช้ตารางนี้โดยไม่ลากฐานข้อมูล/service ทั้งโมดูลมาด้วย
//   ⇒ ไฟล์นี้ **ห้าม import อะไรเลย** (ไม่มี prisma · db · service · ทะเบียน op) — มีแต่ค่าคงที่ + ฟังก์ชันอ่านตาราง
// ส่วนที่ derive จากทะเบียน op ของโมดูล (บัญชี · บอร์ดงาน · สมาชิก · CRM · POS) อยู่ในไฟล์ที่ import service อยู่แล้ว
//   ⇒ proposals.ts เติมเข้าตารางนี้ด้วย `registerDerivedKinds` ตอนโหลดโมดูล (ครั้งเดียว · ก่อนใครเรียก executeProposal/runKind)
//   ผู้ใช้ฝั่ง pure ที่ไม่ได้โหลด proposals.ts จะเห็นแค่ชุดคงที่ — kind ที่ไม่รู้จักถือว่าเสี่ยงทุกชั้น (fail-closed ที่ kind-class)
// proposals.ts re-export `DESTRUCTIVE_KINDS` · `isKnownKind` · `kindAccessOf` ชื่อเดิม (ผู้เรียกเดิมไม่ต้องแก้)

/**
 * ประเภทข้อเสนอที่เขียนไว้ทีละตัว (โมดูลเดิม 63 tool)
 * บัญชี (WO E1) ไม่อยู่ในนี้ — สร้างจากทะเบียน op อัตโนมัติเป็น `account.<op id>` ดู `./account-ops`
 */
export type StaticProposalKind =
  | "inventory_receive"
  | "hr_decide_leave"
  | "marketing_create_campaign"
  | "member_create"
  | "open_system"
  | "inventory_create_item"
  | "inventory_adjust"
  | "hr_create_employee"
  | "coupon_create"
  | "kanban_create_card"
  | "kanban_create_board"
  | "record_expense"
  // ── Phase B1: ทำแทนโมดูลเงินเดิน (proposal NORMAL ทั้งหมด) ──
  | "pos_create_sale"
  | "pos_draft_po" // POS P3.9 ▸ R5 ◂
  | "booking_create_appointment"
  | "hotel_create_reservation"
  | "queue_issue_ticket"
  | "shop_confirm_order"
  // ── Phase B2 (ชุดปิด): CRM·KB·โรงเรียน·คลินิก·เช่า·สายอนุมัติ·คลังตัดออก (NORMAL ทั้งหมด) ──
  | "crm_create_lead"
  | "kb_create_article"
  | "school_enroll"
  | "school_mark_paid"
  | "clinic_create_patient"
  | "rental_create_booking"
  | "approval_decide"
  | "inventory_consume"
  | "reward_redeem"
  // ── Wave5-B: สั่งงานแทนโมดูลที่เดิม AI ทำแทนไม่ได้ (แต้ม/ตั๋ว/ร้านอาหาร) ──
  | "point_adjust"
  | "ticket_mark_paid"
  // ── agentic-3: ตั้งงานประจำให้ผู้ช่วย AI (NORMAL — ยืนยันชั้นเดียว) ──
  | "ai_schedule_task"
  // ── automation: ตั้งกฎอัตโนมัติแบบแจ้งเตือน (NORMAL — ยืนยันชั้นเดียว) ──
  | "automation_create_rule"
  // ── destructive (ลบ/void/ยกเลิก/ปิดบิล — ต้องยืนยัน 2 ชั้น) ──
  | "void_sale"
  | "cancel_appointment"
  | "cancel_reservation"
  | "kanban_archive_card"
  | "shop_refund_order"
  | "restaurant_close_bill"
  // SEC S1.12 ▸ ส่งข้อความถึงลูกค้าผ่านโมดูลแชท (R-K15) · คืนมัดจำนัดหมาย (เส้นสาธิต 3 · R-K16) ◂
  | "chat.send"
  | "booking_refund_deposit"
  // SEC S3a.1-S2 ▸ R-Z22: ในห้องเลขา คลังความรู้/ลบความจำ = ข้อเสนอ (ไม่เขียนทันที) ◂
  | "kb.save"
  | "memory.forget"
  // SEC S3a.1-S2 ▸ R-Z34: เปิดเคสแจ้งทีมงานจากห้องบริบทลูกค้า = ข้อเสนอ ◂
  | "support.open"
  // HR H4.3 ▸ ร่างตารางกะ · บันทึกข้อสังเกตส่วนตัว (ข้อเสนอของเครื่องมือ HR — ไม่ใช่ DESTRUCTIVE) ◂
  | "hr_draft_roster"
  | "hr_flag_pattern"
  // MCP batch B ▸ ข้อเสนอเขียนของ 8 ระบบ (เครื่องมือ tools-write-*.ts · ลงมือที่ proposals-batch-b.ts) ◂
  | BatchBKind;

/**
 * MCP batch B (16 ธ.ค.) ▸ kind ใหม่ — ทุกตัวลงมือผ่าน `proposals-batch-b.ts` (ด่านก่อนจอง + service เดิมของปุ่มเว็บ)
 *   คีย์ใน STATIC_KIND_ACCESS = คีย์ของปุ่มจริง · ปุ่มที่ยอม "คีย์ใดคีย์หนึ่ง" (เปลี่ยนสถานะนัด) ประกาศชุดใน KIND_ACCESS_ANY_OF ·
 *   ด่านรายสาขา/รายแถว/สถานะ ตรวจด้วยตัวตัดสินของโมดูลใน proposals-batch-b.ts (ด้วยสิทธิ์ของ "คนกด") ◂
 */
export const BATCH_B_KINDS = [
  "booking_set_status", "booking_reschedule", "booking_add_closure", "booking_remove_closure", "booking_set_service_offered",
  "queue_call_next", "queue_recall", "queue_skip", "queue_serve", "queue_mark_done", "queue_cancel_ticket", "queue_recall_skipped", "queue_transfer",
  "chat_assign", "chat_set_status", "chat_link_customer", "chat_tag",
  "meeting_post", "meeting_create_channel", "meeting_join_channel", "meeting_invite",
  "kb_update_article",
  "coupon_set_active",
  "inventory_update_item", "inventory_transfer", "inventory_archive_item",
] as const;
export type BatchBKind = (typeof BATCH_B_KINDS)[number];
const BATCH_B_SET: ReadonlySet<string> = new Set(BATCH_B_KINDS);
export const isBatchBKind = (kind: string): kind is BatchBKind => BATCH_B_SET.has(kind);

// action string ต่อ kind — ต้องตรงกับ assertCan ของปุ่มจริงในแต่ละโมดูล (ดู */actions.ts)
export const STATIC_KIND_ACCESS: Record<StaticProposalKind, { module: string; action: string }> = {
  inventory_receive: { module: "inventory", action: "inventory.movement.receive" },
  hr_decide_leave: { module: "hr", action: "hr.leave.decide" },
  marketing_create_campaign: { module: "marketing", action: "marketing.campaign.create" },
  member_create: { module: "member", action: "member.customer.create" },
  open_system: { module: "system", action: "system.system.create" },
  inventory_create_item: { module: "inventory", action: "inventory.item.create" },
  inventory_adjust: { module: "inventory", action: "inventory.movement.adjust" },
  hr_create_employee: { module: "hr", action: "hr.employee.create" },
  coupon_create: { module: "coupon", action: "coupon.coupon.create" },
  kanban_create_card: { module: "kanban", action: "kanban.card.create" },
  kanban_create_board: { module: "kanban", action: "kanban.board.create" },
  // บันทึกค่าใช้จ่ายเข้าบัญชี → ใช้ action จริงของโมดูลบัญชี (สร้างเอกสาร) = account.doc.create
  record_expense: { module: "account", action: "account.expense.create" }, // audit 1214 รอบ 2 (A) ▸ ค่าใช้จ่าย = ฝั่งรายจ่าย ◂
  // Phase B1 — action string ตรงกับปุ่มจริง (ดู */actions.ts)
  pos_create_sale: { module: "pos", action: "pos.sale.create" },
  pos_draft_po: { module: "inventory", action: "inventory.po.create" }, // POS P3.9 ▸ R5 มติ 8: ร่าง PO (DRAFT) ◂
  booking_create_appointment: { module: "booking", action: "booking.appointment.create" },
  hotel_create_reservation: { module: "hotel", action: "hotel.reservation.create" },
  queue_issue_ticket: { module: "queue", action: "queue.ticket.issue" },
  shop_confirm_order: { module: "shop", action: "shop.order.confirm" },
  // Phase B2 — action string ตรงกับปุ่มจริง (ดู */actions.ts · kb ที่ src/app/app/kb/actions.ts)
  crm_create_lead: { module: "crm", action: "crm.contact.create" },
  kb_create_article: { module: "kb", action: "kb.article.create" },
  school_enroll: { module: "school", action: "school.enrollment.create" },
  school_mark_paid: { module: "school", action: "school.enrollment.pay" },
  clinic_create_patient: { module: "clinic", action: "clinic.patient.create" },
  rental_create_booking: { module: "rental", action: "rental.booking.create" },
  approval_decide: { module: "approval", action: "approval.request.decide" },
  inventory_consume: { module: "inventory", action: "inventory.movement.consume" },
  reward_redeem: { module: "reward", action: "reward.redemption.create" },
  // Wave5-B — action string ตรงกับปุ่มจริง (point forms · ticket/restaurant actions.ts)
  point_adjust: { module: "point", action: "point.adjust.create" },
  ticket_mark_paid: { module: "ticket", action: "ticket.order.markPaid" },
  restaurant_close_bill: { module: "restaurant", action: "restaurant.checkout.create" },
  // agentic-3 — ตั้งงานประจำผู้ช่วย AI (module ai · action เฉพาะ AI schedule)
  ai_schedule_task: { module: "ai", action: "ai.schedule.create" },
  // automation — ตั้งกฎอัตโนมัติ (module automation · action สร้างกฎ)
  automation_create_rule: { module: "automation", action: "automation.rule.create" },
  // destructive — action string ตรงกับปุ่มจริงในแต่ละโมดูล (ดู */actions.ts)
  void_sale: { module: "pos", action: "pos.sale.void" },
  cancel_appointment: { module: "booking", action: "booking.appointment.setStatus" },
  cancel_reservation: { module: "hotel", action: "hotel.reservation.cancel" },
  kanban_archive_card: { module: "kanban", action: "kanban.card.delete" },
  shop_refund_order: { module: "shop", action: "shop.order.refund" },
  // SEC S1.12 ▸ R-K14 คีย์ตอบแชทเดิม (ไม่สร้างคีย์ใหม่) · คืนมัดจำ = คีย์ปุ่มคิวมัดจำของร้าน (booking/access.ts refundDueDepositAction) ◂
  "chat.send": { module: "chat", action: "chat.message.send" },
  booking_refund_deposit: { module: "booking", action: "booking.deposit.refund" },
  // SEC S3a.1-S2 ▸ R-Z22: kb.save = คีย์เดียวกับ kb_create_article (ปุ่มเพิ่มบทความ) · memory.forget = คีย์ใช้เลขา (สิทธิ์ลบจริงตรวจใน forgetMemory ด้วยตัวผู้อนุมัติ) ◂
  "kb.save": { module: "kb", action: "kb.article.create" },
  "memory.forget": { module: "ai", action: "ai.chat.send" },
  "support.open": { module: "ai", action: "ai.chat.send" },
  // HR H4.3 ▸ คีย์ของปุ่มจริง (ตารางกะ/บันทึก = hr.employee.create) · ด่านละเอียด (สาขาของทุกช่อง · canSeeLifecycle) ตรวจซ้ำก่อนจองใน hr/ai.ts ◂
  hr_draft_roster: { module: "hr", action: "hr.employee.create" },
  hr_flag_pattern: { module: "hr", action: "hr.employee.create" },
  // MCP batch B ▸ คีย์ของปุ่มเว็บจริง (booking/access.ts BOOKING_ACTIONS · queue/actions.ts · chat/actions.ts · meeting/actions.ts ·
  //   app/kb/actions.ts · coupon/actions.ts · inventory/actions.ts) — ด่านรายสาขา/รายแถวอยู่ใน proposals-batch-b.ts ◂
  booking_set_status: { module: "booking", action: "booking.appointment.setStatus" }, // + ชุด any-of ข้างล่าง (STATUS_KEYS ของ CONFIRMED/ARRIVED)
  booking_reschedule: { module: "booking", action: "booking.appointment.reschedule" },
  booking_add_closure: { module: "booking", action: "booking.hours.set" },
  booking_remove_closure: { module: "booking", action: "booking.hours.set" },
  booking_set_service_offered: { module: "booking", action: "booking.service.update" },
  queue_call_next: { module: "queue", action: "queue.ticket.callNext" },
  queue_recall: { module: "queue", action: "queue.ticket.recall" },
  queue_skip: { module: "queue", action: "queue.ticket.skip" },
  queue_serve: { module: "queue", action: "queue.ticket.serve" },
  queue_mark_done: { module: "queue", action: "queue.ticket.done" },
  queue_cancel_ticket: { module: "queue", action: "queue.ticket.cancel" },
  queue_recall_skipped: { module: "queue", action: "queue.ticket.recallSkipped" },
  queue_transfer: { module: "queue", action: "queue.ticket.transfer" },
  chat_assign: { module: "chat", action: "chat.conversation.assign" },
  chat_set_status: { module: "chat", action: "chat.conversation.setStatus" },
  chat_link_customer: { module: "chat", action: "chat.customer.link" },
  chat_tag: { module: "chat", action: "chat.conversation.tag" },
  meeting_post: { module: "meeting", action: "meeting.message.post" },
  meeting_create_channel: { module: "meeting", action: "meeting.channel.create" },
  meeting_join_channel: { module: "meeting", action: "meeting.channel.join" },
  meeting_invite: { module: "meeting", action: "meeting.channel.invite" },
  kb_update_article: { module: "kb", action: "kb.article.update" },
  coupon_set_active: { module: "coupon", action: "coupon.coupon.toggle" },
  inventory_update_item: { module: "inventory", action: "inventory.item.update" },
  inventory_transfer: { module: "inventory", action: "inventory.movement.transfer" },
  inventory_archive_item: { module: "inventory", action: "inventory.item.update" },
};

/**
 * MCP batch B ▸ kind ที่ปุ่มเว็บยอม "คีย์ใดคีย์หนึ่ง" (booking/access.ts `bookingActionKeys`) — คนกด/ผู้เสนอผ่านเมื่อถือคีย์ใดก็ได้ในชุด
 *   (ชุดนี้ = ด่านหยาบระดับร้าน · ด่านจริงรายสถานะ/รายสาขา = `canBookingAction` ใน proposals-batch-b.ts) · kind ที่ไม่อยู่ที่นี่ = คีย์เดียวตาม KIND_ACCESS ◂
 */
export const KIND_ACCESS_ANY_OF: Record<string, readonly string[]> = {
  // setStatusAction → CONFIRMED [setStatus | reschedule] · ARRIVED [setStatus | checkin] (เครื่องมือเสนอได้เฉพาะ 2 สถานะนี้)
  booking_set_status: ["booking.appointment.setStatus", "booking.appointment.reschedule", "booking.checkin"],
};

/** คีย์ทุกตัวที่ kind นี้ยอม (ตัวแรก = KIND_ACCESS) · ไม่รู้จัก = [] */
export function kindAccessKeysOf(kind: string): KindAccess[] {
  const q = kindAccessOf(kind);
  if (!q) return [];
  const any = Object.prototype.hasOwnProperty.call(KIND_ACCESS_ANY_OF, kind) ? KIND_ACCESS_ANY_OF[kind]! : [q.action];
  return any.map((action) => ({ module: q.module, action }));
}

/**
 * AIGAP2 ▸ ช่องใน payload ที่เซิร์ฟเวอร์ตั้งเองตอนเสนอเท่านั้น (AI ใส่มา = ถูกลบ) · `unitUnpicked` = การ์ดเขียนไว้ว่ายังไม่ได้เลือกสาขา ·
 *   `courseId` `classId` `priceSatang` = การสมัครเรียนที่การ์ดแสดง · `fromStep` = แถวที่ขั้นนั้นของแผนเดียวกันจะสร้าง ◂
 */
export const UNIT_UNPICKED = "unitUnpicked";
export const SERVER_PINS: readonly string[] = ["unitId", "orderId", "enrollmentId", "courseId", "classId", "priceSatang", "fromStep", "customerId", "rewardId", "pointsCost", "tableId", "sessionId", "totalSatang", UNIT_UNPICKED];
/**
 * AIGAP2 ▸ งานเงิน/แต้มที่ใบต้องมีรหัสแถวที่เซิร์ฟเวอร์ตรึงตอนเสนอ — ไม่มี = ใบที่เสนอก่อนขึ้นระบบ (หรือจากเครื่องรุ่นเก่าระหว่างสลับรุ่น):
 *   การ์ดไม่ได้บอกว่าแถว/สาขาไหน การหาใหม่ตามสิทธิ์คนกดจึงลงผิดสาขา/ผิดคนได้ ⇒ ปฏิเสธ คง PENDING ให้สั่งใหม่ ·
 *   เครื่องมือเดี่ยวทุกตัวของกลุ่มนี้ใส่ pin เสมอ (รวมร้านสาขาเดียว) · เปิดบิลที่ยังไม่ได้เลือกสาขา (`unitUnpicked`) มีข้อความของตัวเอง ◂
 */
const CARD_PINS: Readonly<Record<string, readonly string[]>> = {
  shop_confirm_order: ["unitId"],
  shop_refund_order: ["unitId"],
  restaurant_close_bill: ["unitId", "tableId", "sessionId"],
  pos_create_sale: ["unitId"],
  ticket_mark_paid: ["orderId"],
  school_mark_paid: ["enrollmentId"],
  school_enroll: ["classId"],
  point_adjust: ["customerId"],
  reward_redeem: ["customerId", "rewardId"],
};
export const needsPin = (kind: unknown): boolean => typeof kind === "string" && Object.prototype.hasOwnProperty.call(CARD_PINS, kind);
export const hasCardPin = (kind: string, payload: Readonly<Record<string, unknown>>): boolean =>
  !needsPin(kind) || (kind === "pos_create_sale" && payload[UNIT_UNPICKED] === true) || CARD_PINS[kind]!.every((k) => typeof payload[k] === "string" && payload[k] !== "");
export const STALE_CARD_NOTE = "ใบนี้เสนอก่อนระบบปรับปรุง ให้สั่งใหม่";
export const STALE_PLAN_NOTE = "แผนนี้เสนอก่อนระบบปรับปรุง ให้สั่งใหม่";
/**
 * AIGAP2 ▸ งานเขียนมือ → ช่องที่ dispatch ใช้จริง (ชุดเดียวกับ payload ของเครื่องมือเดี่ยว)
 *   ขั้นของแผนเก็บเฉพาะช่องเหล่านี้: ช่องอื่นที่ AI ใส่ (ยอด · สาขา · วิธีรับเงินของงานที่ไม่ใช้) ต้องไม่ขึ้นการ์ดเป็นค่าจริง ·
 *   งานของทะเบียน op ({opId, input, params}) ไม่อยู่ที่นี่ — schema ของ op ตรวจเอง ◂
 */
export const PLAN_FIELDS: Readonly<Record<string, readonly string[]>> = {
  booking_create_appointment: ["unitName", "serviceName", "staffName", "dateStr", "startMin", "customerName", "customerPhone"],
  queue_issue_ticket: ["unitName", "typeName", "customerName"],
  hotel_create_reservation: ["unitName", "roomTypeName", "guestName", "guestPhone", "checkInDate", "checkOutDate"],
  school_enroll: ["unitName", "courseName", "className", "studentName", "studentPhone"],
  clinic_create_patient: ["unitName", "name", "phone", "allergies"],
  rental_create_booking: ["unitName", "assetName", "customerName", "customerPhone", "startDate", "endDate"],
  restaurant_close_bill: ["unitName", "tableName", "payMethod"],
  pos_create_sale: ["unitName", "lines", "payType", "memberId", "memberCode"], // memberCode = ตัวระบุที่เครื่องมือแปลงเป็น memberId ตอนเสนอ (ไม่ถูกเก็บ)
  shop_confirm_order: ["unitName", "orderCode"],
  shop_refund_order: ["unitName", "orderCode"],
  school_mark_paid: ["unitName", "studentName", "studentPhone", "courseName", "className"],
  ticket_mark_paid: ["unitName", "orderNo", "eventName", "buyerName", "buyerPhone", "payType"],
  // ── ไม่เลือกสาขา ──
  cancel_appointment: ["appointmentId"],
  cancel_reservation: ["reservationId", "reason"],
  kanban_archive_card: ["cardId"],
  kanban_create_card: ["title", "detail", "boardName"],
  kanban_create_board: ["name", "description"],
  inventory_receive: ["sku", "qty", "costSatang"],
  inventory_create_item: ["sku", "name", "reorderPoint", "costSatang"],
  inventory_adjust: ["sku", "newQty", "note"],
  inventory_consume: ["sku", "qty", "note"],
  marketing_create_campaign: ["name", "channel", "segment"],
  member_create: ["name", "phone", "email"],
  open_system: ["type", "name"],
  hr_create_employee: ["name", "position"],
  coupon_create: ["code", "type", "percent", "valueSatang", "usageLimit"],
  record_expense: ["vendor", "note", "amountSatang", "date"],
  crm_create_lead: ["name", "phone", "email"],
  kb_create_article: ["title", "body", "category"],
  "kb.save": ["title", "body", "category"],
  reward_redeem: ["rewardName", "memberCode", "customerPhone", "customerName"],
  point_adjust: ["delta", "reason", "memberCode", "customerPhone", "customerName"],
  ai_schedule_task: ["instruction", "hourBkk", "frequency", "days"],
  automation_create_rule: ["name", "event", "minAmountSatang", "notifyTitle"],
};

/** AIGAP2 ▸ payload ของขั้นที่ไม่มีเครื่องหมายว่าเซิร์ฟเวอร์ตรึง (`pinned`) — ช่องของเซิร์ฟเวอร์ที่อยู่ในนั้น AI ใส่มาเอง ⇒ ไม่เชื่อ ◂ */
export function trustedPlanPayload(step: { kind?: unknown; payload?: unknown; pinned?: unknown }): Record<string, unknown> {
  const p = (step.payload && typeof step.payload === "object" && !Array.isArray(step.payload) ? step.payload : {}) as Record<string, unknown>;
  if (step.pinned === true || !Object.prototype.hasOwnProperty.call(PLAN_FIELDS, String(step.kind ?? ""))) return p;
  return Object.fromEntries(Object.entries(p).filter(([k]) => !SERVER_PINS.includes(k)));
}

/** MCP batch B ▸ kind ที่ต้องมี "ตัวคน" เป็นผู้กดและผู้เสนอ (ลงมือในนามคนกด · คีย์ API/งานภายใน = ไม่ยื่น + ปฏิเสธ) ◂ */
export const PERSON_ONLY_KIND_MODULES: ReadonlySet<string> = new Set(["meeting"]);

export type KindAccess = { module: string; action: string };

// kind ที่ "ลบข้อมูล/ยกเลิกถาวร" → risk=DESTRUCTIVE (ยืนยัน 2 ชั้นก่อนทำจริง)
// AI Plan (plans.ts) ใช้คำนวณ hasDestructive ระดับแผน (ค่าเดียวกัน ไม่ซ้ำ logic) · ส่วน derive (op ชนิด `danger` ของ 5 ทะเบียน) เติมโดย proposals.ts
export const DESTRUCTIVE_KINDS = new Set<string>([
  "void_sale",
  "cancel_appointment",
  "cancel_reservation",
  "kanban_archive_card",
  "shop_refund_order",
  // ปิดบิลโต๊ะ = สร้างธุรกรรมเงิน + ปิดโต๊ะถาวร → ยืนยัน 2 ชั้น
  "restaurant_close_bill",
  // MCP batch B ▸ ยกเลิกบัตรคิว · ลบวันพิเศษ · เก็บสินค้าถาวร (ไม่มีปุ่มคืนสภาพบนเว็บ) = ยืนยัน 2 ชั้น ◂
  "queue_cancel_ticket",
  "booking_remove_closure",
  "inventory_archive_item",
]);

/**
 * ประเภทของการยืนยันสองชั้น — ส่งไปกับข้อเสนอเป็นช่อง `confirmKind` (หน้าจอห้ามเดาจากชื่อชนิดงาน · ไม่มีช่องนี้/ไม่รู้จัก = ข้อความเดิม)
 *   remove = ลบ/ยกเลิกถาวร (ข้อความเดิม) · important = มีผลสำคัญแต่ไม่ใช่การลบ (งานบุคคล · ออกเลขที่/ปิดงวด/ค่าตั้งของบัญชี — ถ้อยคำกลางเดิม) · send = ส่งอีเมล/ข้อความถึงลูกค้าจริง
 */
export type ConfirmKind = "remove" | "important" | "send";

/**
 * ประเภทของการยืนยันสองชั้นต่อชนิดงาน (ที่เดียวของระบบ · ใช้เลือกข้อความเท่านั้น ไม่ใช่สิทธิ์/ชั้นความเสี่ยง)
 * 🔴 ชนิดใหม่ที่เข้าชุด `DESTRUCTIVE_KINDS` ต้องประกาศที่นี่ (ไม่ประกาศ = scripts/qc-confirm-kind.mts แดง · ตอนรันใช้ข้อความเดิม "ลบ/ยกเลิกถาวร") ·
 *   งานบุคคล `hr.*` = important ทั้งทะเบียน (HRAPI-INT) ไม่ต้องลงแถว · งานบัญชี `account.*` = ตามหมวดรั้ว (`FENCE_CONFIRM_KINDS`) ไม่ต้องลงแถว · ประกาศล่วงหน้าให้ชนิดที่ยังเป็นชั้นเดียวได้
 */
export const CONFIRM_KINDS: Readonly<Record<string, ConfirmKind>> = {
  // ส่งอีเมล/ข้อความถึงลูกค้าจริง — เครื่องมือ crm_send_email · crm_schedule_email · crm_enroll_sequence · crm_portal_invite · review_request · journey_toggle (ตอนเปิด)
  "crm.emails.send": "send",
  "crm.emails.schedule": "send",
  "crm.sequences.enroll": "send",
  "crm.portal.invite": "send",
  "member.reviews.request": "send",
  "member.journeys.toggle": "send",
  "chat.send": "send", // สองชั้นเฉพาะใบเสนอราคาฉบับร่าง (proposals.ts quoteIssueFence)
  // มีผลสำคัญแต่ไม่ลบ ไม่ยกเลิก ไม่ย้อนเงิน (ตรวจจากตัวลงมือแล้ว) — งานอื่นที่ก้ำกึ่งคงเป็น remove
  restaurant_close_bill: "important", // รับชำระและปิดโต๊ะ
  "crm.commissions.approve": "important", // PENDING → APPROVED พร้อมจ่าย
  "member.tiers.setManual": "important", // เปลี่ยนระดับ + เก็บประวัติเดิมไว้
  // ลบ/ยกเลิก/กลับรายการ และงานเดิมที่ใช้ข้อความนี้มาแต่แรก
  // บัญชี: หมวดรั้วเป็นออกเลขที่/งวด แต่ผลจริงคือยกเลิกของเดิม (ชนะหมวดรั้ว)
  "account.documents.replace-tax-invoice": "remove",
  "account.wht.replace-cert": "remove",
  "account.periods.signoff-revoke": "remove",
  void_sale: "remove",
  cancel_appointment: "remove",
  cancel_reservation: "remove",
  kanban_archive_card: "remove",
  shop_refund_order: "remove",
  queue_cancel_ticket: "remove",
  booking_remove_closure: "remove",
  inventory_archive_item: "remove",
  "crm.contacts.consents.set": "remove", // ถอนความยินยอม · บันทึกว่ายินยอม = important (`byInput`)
  "kanban.cards.archive": "remove",
  "member.members.merge": "remove",
  "member.segments.delete": "remove",
  "pos.sales.void": "remove",
};

/**
 * หมวดงานที่กลับไม่ได้ของรั้วบัญชี (account-fence.ts `IrreversibleCategory`) → ประเภทของการยืนยัน · รั้วยกเป็นสองชั้นรายใบได้แม้ชนิดไม่อยู่ใน `DESTRUCTIVE_KINDS`
 * 🔴 หมวดใหม่ต้องลงแถวที่นี่ (account-fence.ts ตรวจชนิดให้ครบ · qc-confirm-kind แดง)
 */
export const FENCE_CONFIRM_KINDS = {
  SEND: "send",
  ETAX: "send",
  VOID: "remove",
  NUMBERED: "important",
  FILING: "important",
  PERIOD: "important",
  SHOP_SETTINGS: "important",
  FILED_MONTH: "important",
} as const satisfies Record<string, ConfirmKind>;
const FENCE: Readonly<Record<string, ConfirmKind | undefined>> = FENCE_CONFIRM_KINDS;

/** หมวดรั้วของงานบัญชีต่อชนิด (เติมจากทะเบียน op ด้วย `registerDerivedKinds`) — ใช้เมื่อไม่มี payload ให้อ่านรั้วของใบ */
const FENCE_CATEGORY: Record<string, string> = {};

/** ชนิดที่ผลจริงขึ้นกับค่าที่ส่ง (เปิด/ปิด · ให้/ถอน · ตั้ง/ลบรูป) — ไม่เข้าเงื่อนไข = ใช้ประเภทประจำชนิด */
function byInput(kind: string, payload: unknown): ConfirmKind | null {
  const input = (payload as { input?: Record<string, unknown> | null } | null | undefined)?.input;
  if (!input || typeof input !== "object") return null;
  if (kind === "member.journeys.toggle") return input.enabled === false ? "remove" : null; // ปิด = ยกเลิกขั้นที่รอ ไม่ได้ส่งอะไร
  if (kind === "crm.contacts.consents.set") return input.granted === true ? "important" : null;
  if (kind === "account.print.images.update") return input.dataBase64 ? null : "remove"; // ไม่มีรูป = ลบรูปเดิม
  if (kind === "account.reminders.settings.update") return input.enabled === true ? "send" : null; // เปิดทวงอัตโนมัติ = ระบบเริ่มส่งถึงลูกค้า
  return null;
}

/** ประเภทที่ประกาศไว้ของชนิดงาน · ไม่ได้ประกาศ = null · `payload` = ค่าจริงของข้อเสนอ */
export function confirmKindOf(kind: string, payload?: unknown): ConfirmKind | null {
  const own = byInput(kind, payload);
  if (own) return own;
  if (Object.prototype.hasOwnProperty.call(CONFIRM_KINDS, kind)) return CONFIRM_KINDS[kind]!;
  if (kind.startsWith("account.")) {
    const category = (payload as { _fence?: { irreversible?: { category?: unknown } | null } } | null | undefined)?._fence?.irreversible?.category; // รั้วของใบนี้เอง
    return FENCE[typeof category === "string" ? category : (FENCE_CATEGORY[kind] ?? "")] ?? null;
  }
  return kind.startsWith("hr.") ? "important" : null;
}

/** ช่อง `confirmKind` ของข้อเสนอ: เฉพาะใบสองชั้น (ใบชั้นเดียว = ไม่มีช่อง) · ไม่ได้ประกาศ = remove (ข้อความเดิม) */
export function confirmKindField(p: { kind: string; risk?: string | null; payload?: unknown }): { confirmKind?: ConfirmKind } {
  return p.risk === "DESTRUCTIVE" ? { confirmKind: confirmKindOf(p.kind, p.payload) ?? "remove" } : {};
}

/**
 * ช่องของแผน (จาก stepsJson) — `confirmKind`: มีลบ/ยกเลิกแม้ขั้นเดียว = remove · ไม่มีลบแต่มีงานสำคัญ = important · สองชั้นทุกขั้นเป็นการส่ง = send · ไม่มีงานสองชั้น = ไม่มีช่อง
 *   `alsoSends` = ประเภทไม่ใช่ send แต่แผนมีขั้นที่ส่งถึงลูกค้าด้วย (นับขั้นชั้นเดียวด้วย)
 */
export type PlanConfirmFields = { confirmKind?: ConfirmKind; alsoSends?: true };
export function planConfirmKindField(steps: unknown): PlanConfirmFields {
  const all = (Array.isArray(steps) ? steps : []).map((s) => (s ?? {}) as { kind?: unknown; payload?: unknown }).map((s) => ({ kind: String(s.kind ?? ""), as: confirmKindOf(String(s.kind ?? ""), s.payload) }));
  const two = all.filter((s) => DESTRUCTIVE_KINDS.has(s.kind)).map((s) => s.as ?? "remove");
  if (two.length === 0) return {};
  const confirmKind = two.includes("remove") ? "remove" : two.includes("important") ? "important" : "send";
  return { confirmKind, ...(confirmKind !== "send" && all.some((s) => s.as === "send") ? { alsoSends: true as const } : {}) };
}

/**
 * ตารางสิทธิ์จริงที่ใช้ตอนกดยืนยัน = ชุดคงที่ + ของทะเบียน op ที่ derive จาก `op.action` (เติมโดย proposals.ts)
 * (บัญชีมี 30+ คำสั่ง และ action ของมันเปลี่ยนได้ตามสัญญา REST — พิมพ์ซ้ำที่นี่คือแหล่งที่สองที่จะเพี้ยน)
 */
export const KIND_ACCESS: Record<string, KindAccess> = { ...STATIC_KIND_ACCESS };

/** HRAPI-FINAL-FIX (L2) ▸ ชั้นที่ทะเบียน op บอกเอง (แทนการเดาจากชื่อ kind) — วันนี้มีงานบุคคล (`hr.*`) ◂ */
export type DerivedClass = { money: boolean; cancels: boolean };
export const DERIVED_CLASS: Record<string, DerivedClass> = {};

/**
 * เติมส่วนที่ derive จากทะเบียน op — เรียกจาก proposals.ts ตอนโหลดโมดูลเท่านั้น
 * ลำดับเดียวกับของเดิม (ชุดคงที่ก่อน · ทะเบียนทับเมื่อชื่อชน) · เรียกซ้ำได้ (ผลเท่าเดิม)
 */
export function registerDerivedKinds(input: { access: Readonly<Record<string, KindAccess>>; destructive: readonly string[]; anyOf?: Readonly<Record<string, readonly string[]>>; classes?: Readonly<Record<string, DerivedClass>>; /** ชนิดงานบัญชี → หมวดรั้ว */ fence?: Readonly<Record<string, string>> }): void {
  for (const [k, v] of Object.entries(input.access)) KIND_ACCESS[k] = v;
  for (const k of input.destructive) DESTRUCTIVE_KINDS.add(k);
  for (const [k, v] of Object.entries(input.fence ?? {})) FENCE_CATEGORY[k] = v;
  for (const [k, v] of Object.entries(input.classes ?? {})) DERIVED_CLASS[k] = v; // HRAPI-FINAL-FIX L2 ◂
  for (const [k, v] of Object.entries(input.anyOf ?? {})) KIND_ACCESS_ANY_OF[k] = v; // HRAPI-0 ▸ ปุ่มที่ยอมหลายคีย์ของทะเบียน HR ◂
}

/** kind นี้รู้จักจริงไหม (มีใน KIND_ACCESS) */
export function isKnownKind(kind: string): boolean {
  return typeof kind === "string" && Object.prototype.hasOwnProperty.call(KIND_ACCESS, kind);
}

/** คีย์สิทธิ์ที่คนกดยืนยันต้องมี · ไม่รู้จัก = null */
export function kindAccessOf(kind: string): KindAccess | null {
  return isKnownKind(kind) ? KIND_ACCESS[kind]! : null;
}
