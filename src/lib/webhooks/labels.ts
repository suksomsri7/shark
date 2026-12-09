// Webhooks ขาออก (WO-0062) — รายการเหตุการณ์ที่สมัครฮุคได้ + ป้ายไทย
// รวม event ของ Automation (POS/inventory) + Approval (ผ่าน/ปฏิเสธ) — ป้ายไทยล้วน ไม่โชว์ code
import { AUTOMATION_EVENTS, type AutomationEventDef } from "@/lib/automation/labels";

export const WEBHOOK_EVENTS: AutomationEventDef[] = [
  ...AUTOMATION_EVENTS,
  // SVC R0.8 ▸ `rooms.occupancy.changed` มาจาก spread ข้างบน (ประกาศที่ automation/labels.ts ที่เดียว — ห้ามซ้ำที่นี่) ◂
  // SVC B.4 ▸ booking.created/rescheduled/cancelled/checked_in/late/started + queue.ticket.called/done มาจาก spread ข้างบน
  //   (ประกาศที่ automation/labels.ts ที่เดียว — ห้ามซ้ำที่นี่) ◂
  // SVC B.10 ▸ booking.paid มาจาก spread ข้างบน (ห้ามประกาศซ้ำที่นี่) ◂
  // ── บัญชี (WO 8.3 · SPEC §9.5 "แอปภายนอก/API") ────────────────────────────
  // 🔴 ทุกตัวต้องมี consumer ใน outbox-consumers.ts ด้วย ไม่งั้น event ค้าง PENDING + ฮุคไม่เคยยิง
  { value: "account.document.approved", label: "เมื่ออนุมัติเอกสารบัญชี" },
  { value: "account.payment.recorded", label: "เมื่อบันทึกรับ/จ่ายเงิน" },
  { value: "account.invoice.paid", label: "เมื่อใบแจ้งหนี้ถูกชำระครบ" },
  { value: "account.period.closed", label: "เมื่อปิดงวดบัญชี" },
  // ── บัญชี ชุดที่ 2 (WO C4 · ledger/ACCOUNT-API-RUN.md §C4) ─────────────────
  //    ยิงจาก service ทุกตัว ⇒ เข้าทางไหนก็ได้เหมือนกัน (ปุ่มบนจอ · REST · สกิล AI)
  { value: "account.document.issued", label: "เมื่อออกเอกสารบัญชี (ได้เลขที่แล้ว)" },
  { value: "account.document.voided", label: "เมื่อยกเลิกเอกสารบัญชี" },
  { value: "account.quotation.responded", label: "เมื่อลูกค้าตอบรับ/ปฏิเสธใบเสนอราคา" },
  { value: "account.payment.voided", label: "เมื่อยกเลิกการรับ/จ่ายเงิน" },
  { value: "account.payment_request.paid", label: "เมื่อลูกค้าจ่ายผ่านลิงก์ขอชำระเงิน" },
  { value: "account.payment_request.expired", label: "เมื่อลิงก์ขอชำระเงินหมดอายุ" },
  { value: "account.contact.created", label: "เมื่อเพิ่มผู้ติดต่อใหม่" },
  { value: "account.contact.updated", label: "เมื่อแก้ไขข้อมูลผู้ติดต่อ" },
  { value: "account.contact.merged", label: "เมื่อรวมผู้ติดต่อซ้ำเข้าด้วยกัน" },
  { value: "account.product.created", label: "เมื่อเพิ่มสินค้า/บริการใหม่" },
  { value: "account.product.updated", label: "เมื่อแก้ไขสินค้า/บริการ" },
  // ── บัญชี ชุดที่ 3 (WO D4 · ledger/ACCOUNT-API-RUN.md §D4) ──────────────────
  { value: "account.cheque.changed", label: "เมื่อสถานะเช็คเปลี่ยน (นำฝาก/เรียกเก็บ/เด้ง/ยกเลิก)" },
  { value: "account.reconcile.confirmed", label: "เมื่อยืนยันกระทบยอดธนาคารของเดือน" },
  { value: "account.period.reopened", label: "เมื่อเปิดงวดบัญชีที่ปิดแล้วกลับมา" },
  { value: "account.asset.depreciated", label: "เมื่อคิดค่าเสื่อมสินทรัพย์ประจำงวด" },
  { value: "account.asset.disposed", label: "เมื่อขาย/ตัดจำหน่ายสินทรัพย์" },
  { value: "account.recurring.ran", label: "เมื่อเอกสารประจำทำงานแล้ว" },
  // ── บอร์ดงาน (K1.15 · D15 · ledger/KANBAN-RUN.md §K1.15) ───────────────────
  // 🔴 5 ตัวเดิม (`card.moved` `card.assigned` `card.completed` `checklist.completed` `comment.added`)
  //    มาจาก `AUTOMATION_EVENTS` ที่ spread ไว้ข้างบนแล้ว — **ห้ามประกาศซ้ำที่นี่** ไม่งั้นหน้าตั้งค่า
  //    ฮุคจะมีช่องติ๊กซ้ำ 2 แถวต่อ event และคู่มือ/OpenAPI จะลิสต์ซ้ำ (เจอตอน K1.15 generate คู่มือ)
  // 🔴 ทุกตัวที่เพิ่มที่นี่ต้องมี consumer ใน outbox-consumers.ts ด้วย ไม่งั้น event ค้าง PENDING + ฮุคไม่เคยยิง
  //    ยิงจาก service ⇒ เข้าทางไหนก็ได้เหมือนกัน (ปุ่มบนจอ · REST `/api/v1/kanban/*` · สกิล AI)
  // 🔴 K2.9 ย้าย `card.created` / `card.due_soon` / `card.overdue` ไปประกาศที่ `AUTOMATION_EVENTS`
  //    (ครบ 8 ตัวของ §7.2 ที่นั่นแล้ว) ⇒ ที่นี่เหลือเฉพาะตัวที่ **ไม่ใช่** ทริกเกอร์ของกฎอัตโนมัติ
  //    "เก็บการ์ดเข้าคลัง" ต่อเว็บฮุคได้ แต่ไม่ใช่ตัวเลือกในตัวสร้างกฎ (ไม่มีอะไรให้ทำต่อกับการ์ดที่เก็บแล้ว)
  { value: "kanban.card.archived", label: "เมื่อเก็บการ์ดเข้าคลัง" },
  // 🔴 K3.3 — `hr.leave.submitted` ("เมื่อพนักงานยื่นใบลา") **สมัครฮุคได้แล้ว** แต่ประกาศอยู่ที่
  //    `AUTOMATION_EVENTS` (spread ไว้ข้างบน) — ห้ามประกาศซ้ำที่นี่ ไม่งั้นหน้าตั้งค่าฮุคมีช่องติ๊ก 2 แถว
  //    ต่อ event เดียว (บทเรียนเดียวกับ 5 ตัวของบอร์ดงานด้านบน)
  // ── ระบบสมาชิก v2 (M1.4) ───────────────────────────────────────────────────
  // 🔴 อีก 4 ตัว (`member.created` `member.updated` `member.merged` `member.identity.linked`)
  //    ประกาศอยู่ที่ `AUTOMATION_EVENTS` ซึ่ง spread ไว้ข้างบนแล้ว — **ห้ามประกาศซ้ำที่นี่**
  //    (บทเรียนเดียวกับ 5 ตัวของบอร์ดงาน: ประกาศ 2 ที่ = หน้าตั้งค่าฮุคมีช่องติ๊กซ้ำ 2 แถว)
  // M3.5 — `referral.joined` / `referral.converted` ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่
  // M3.7 — `booking.completed` / `booking.no_show` / `crm.deal.won` / `shop.order.paid` สมัครฮุคได้ครบแล้ว
  //   ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ (ช่องติ๊ก 2 แถวต่อ event)
  // CRM C1.1 ▸ `team.updated` ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // CRM C1.2b ▸ `custom.record.created/updated/archived` ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // CRM C1.3 ▸ `crm.company.created/updated/merged` ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // CRM C1.4 ▸ `crm.contact.created/updated/assigned/converted/merged` ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // CRM C2.2 ▸ ลำดับการติดตาม — ประกาศที่นี่ที่เดียว (ไม่ใช่ทริกเกอร์ของตัวสร้างกฎ CRM · consumer อยู่ใน outbox-consumers.ts)
  { value: "crm.sequence.enrolled", label: "เมื่อใส่ผู้ติดต่อเข้าลำดับการติดตาม (CRM)" },
  { value: "crm.sequence.finished", label: "เมื่อลำดับการติดตามของผู้ติดต่อจบหรือถูกหยุด (CRM)" },
  // ◂ CRM C2.2
  // CRM C2.4 ▸ เตือนงาน/นัดที่ถึงเวลา — ประกาศที่นี่ที่เดียว (ไม่ใส่ `AUTOMATION_EVENTS` โดยเจตนา: มันคือ "ธงกันซ้ำ" ของงาน
  //   รายนาที ไม่ใช่เหตุการณ์ทางธุรกิจที่ร้านจะตั้งกฎต่อ — และ `CRM_RULE_TRIGGERS` ของ C2.1 ผูกกับรายการนั้นทั้งก้อน)
  //   payload = id ล้วน (activityId · activityType · ownerUserId · contactId · dealId · companyId) · consumer อยู่ใน outbox-consumers.ts
  { value: "crm.activity.reminder", label: "เมื่อถึงเวลาเตือนงานหรือนัดใน CRM" },
  // ◂ CRM C2.4
  // CRM C3.4 ▸ แจ้งห้องทีม (MEETING) แล้ว — ประกาศที่นี่ที่เดียว (ไม่ใส่ `AUTOMATION_EVENTS`: เป็น "ธงกันซ้ำ" ของการโพสต์ ไม่ใช่เหตุการณ์ธุรกิจ
  //   ที่ร้านจะตั้งกฎต่อ — แบบเดียวกับ `crm.activity.reminder`) · payload id ล้วน · consumer no-op อยู่ใน outbox-consumers.ts ◂
  { value: "crm.teamroom.posted", label: "เมื่อ CRM แจ้งข่าวเข้าห้องแชทของทีมขาย" },
  // CRM C2.5 ▸ อีเมล — ประกาศที่นี่ที่เดียว (ไม่ใช่ทริกเกอร์ของตัวสร้างกฎ CRM · consumer อยู่ใน outbox-consumers.ts)
  //   ร้านที่ต่อระบบอื่นอยู่ (ศูนย์บริการลูกค้า · แดชบอร์ดของตัวเอง) ต้องรู้ว่า "ลูกค้าตอบจดหมายแล้ว" ได้ทันที
  { value: "crm.email.sent", label: "เมื่อส่งอีเมลถึงผู้ติดต่อ (CRM)" },
  { value: "crm.email.received", label: "เมื่อมีอีเมลเข้ามาที่กล่อง CRM" },
  { value: "crm.email.opened", label: "เมื่อผู้ติดต่อเปิดอ่านอีเมล (CRM)" },
  { value: "crm.email.clicked", label: "เมื่อผู้ติดต่อกดลิงก์ในอีเมล (CRM)" },
  { value: "crm.email.replied", label: "เมื่อผู้ติดต่อตอบอีเมลกลับมา (CRM)" },
  { value: "crm.email.bounced", label: "เมื่ออีเมลถึงผู้ติดต่อตีกลับถาวร (CRM)" },
  // ◂ CRM C2.5
  // CRM C2.9 ▸ เหตุการณ์ธุรกิจ 6 ตัว (ตั๋ว · เช่า · เรียน · ที่พัก · คลินิก · คิว) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) ·
  //   ห้ามประกาศซ้ำที่นี่ (ช่องติ๊ก 2 แถวต่อ event) — `booking.completed` / `shop.order.paid` ก็สมัครฮุคได้อยู่แล้วตั้งแต่ M3.7 ◂
  // CRM C2.6 ▸ ติดตามเว็บ — ประกาศที่นี่ที่เดียว (ไม่ใส่ `AUTOMATION_EVENTS`: ทะเบียนนั้นผูกกับ `CRM_RULE_TRIGGERS` ของ C2.1
  //   ทั้งก้อน · ตัวบริโภคจริงคือใบ C2.8 คะแนน) · payload id/ตัวเลขล้วน
  { value: "crm.web.identified", label: "เมื่อรู้ว่าผู้เข้าชมเว็บคือลูกค้าคนไหน (CRM)" },
  // ◂ CRM C2.6
  // CRM C2.11 ▸ `crm.deal.stale` / `crm.activity.overdue` ประกาศที่ `AUTOMATION_EVENTS` ของใบ C2.10 (spread ข้างบน) — ห้ามประกาศซ้ำที่นี่
  //   ไม่งั้นหน้าตั้งค่าฮุคมีช่องติ๊ก 2 แถวต่อ event เดียว (บทเรียนของบอร์ดงาน · ข้อสอบ C2.11-S4.2 จับ duplicate ทั้งทะเบียน) ◂
  // CRM C3.3 ▸ คอมมิชชัน → เงินเดือน — ประกาศที่นี่ที่เดียว (ไม่ใส่ `AUTOMATION_EVENTS`: ทะเบียนนั้นผูกกับ `CRM_RULE_TRIGGERS` ของ C2.1
  //   ทั้งก้อน · `hr.payroll.paid` ไม่ใช่ทริกเกอร์ของตัวสร้างกฎ CRM) · consumer อยู่ใน outbox-consumers.ts บล็อก C3.3 · payload id ล้วน
  { value: "hr.payroll.paid", label: "เมื่อบันทึกจ่ายเงินเดือนของงวดแล้ว (HR)" },
  { value: "crm.commission.created", label: "เมื่อเกิดรายการคอมมิชชันใหม่ (CRM)" },
  { value: "crm.commission.approved", label: "เมื่ออนุมัติคอมมิชชันแล้ว (CRM)" },
  { value: "crm.commission.reversed", label: "เมื่อถอนคืนคอมมิชชัน (CRM)" },
  { value: "crm.commission.removed", label: "เมื่อลบคอมมิชชันที่ยังไม่อนุมัติ เพราะเงินถูกยกเลิกหรือดีลถูกเปิดใหม่ (CRM)" },
  // ◂ CRM C3.3
  // CRM C3.2 ▸ `crm.quota.reached` ประกาศที่ `AUTOMATION_EVENTS` (บล็อก C3.2 · spread ข้างบน) — ร้านสมัครเว็บฮุคได้ทันที · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC H.10 ▸ `channel.ari.*` / `channel.reservation.*` (ช่องทาง OTA) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC R0.5 ▸ "integration.connected" / "integration.failed" (ศูนย์เชื่อมต่อ) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) ·
  //   ห้ามประกาศซ้ำที่นี่ (ช่องติ๊ก 2 แถวต่อ event) — consumer no-op อยู่ใน outbox-consumers.ts ◂
  // SVC R0.6 ▸ "payment.slip.submitted" / "payment.slip.approved" / "payment.slip.rejected" (ตรวจสลิปกลาง) ประกาศที่ `AUTOMATION_EVENTS`
  //   (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ (ช่องติ๊ก 2 แถวต่อ event) — consumer no-op อยู่ใน outbox-consumers.ts ◂
  // CRM C3.9 ▸ PDPA — ประกาศที่นี่ที่เดียว (ไม่ใช่ทริกเกอร์ของตัวสร้างกฎ: `CRM_RULE_TRIGGERS` ผูกกับ AUTOMATION_EVENTS ทั้งก้อน) ·
  //   payload id ล้วน · consumer อยู่ใน outbox-consumers.ts (บล็อก C3.9) — ระบบภายนอกที่ถือสำเนาข้อมูลลูกค้าต้องรู้เพื่อลบตาม
  { value: "crm.contact.erased", label: "เมื่อผู้ติดต่อถูกลบข้อมูลส่วนบุคคลตามคำขอ PDPA (CRM)" },
  { value: "member.erased", label: "เมื่อสมาชิกถูกลบข้อมูลส่วนบุคคลตามคำขอ PDPA" },
  // ◂ CRM C3.9
  { value: "member.sensitive.viewed", label: "เมื่อมีคนเปิดดูข้อมูลอ่อนไหวของสมาชิก" },
  { value: "approval.request.submitted", label: "เมื่อมีคำขออนุมัติใหม่" },
  { value: "approval.request.approved", label: "เมื่อคำขออนุมัติผ่าน" },
  { value: "approval.request.rejected", label: "เมื่อคำขออนุมัติถูกปฏิเสธ" },
  // ── แชท (WO-C3/C3b) ────────────────────────────────────────────────────────
  // 🔴 ก่อนหน้านี้ไม่มี event ของแชทในรายการนี้เลย ⇒ ร้านที่ต้องการรับเฉพาะ "ทีมตอบแล้ว"
  // (เช่น SiamDive ที่เอาไปยิงแจ้งเตือนหาลูกค้า) เลือกไม่ได้ ต้องปล่อยว่าง = รับทุกเหตุการณ์
  // ซึ่งจะได้ `chat.message.mirrored` ติดมาด้วย → แจ้งเตือนลูกค้าซ้ำ
  { value: "chat.message.received", label: "เมื่อลูกค้าทักเข้ามา (แชท)" },
  { value: "chat.message.sent", label: "เมื่อทีมตอบลูกค้า (แชท)" },
  { value: "chat.conversation.status", label: "เมื่อสถานะห้องแชทเปลี่ยน" },
  // ยิงตอนทีมกดอ่าน **โดยยังไม่ต้องพิมพ์ตอบ** — ปลายทางเอาไปทำติ๊กคู่ ✓✓ แบบ WhatsApp
  // ยิงเฉพาะตอนที่ยังมี unread ค้างอยู่จริง (เปิดห้องซ้ำ ๆ ไม่ยิงซ้ำ)
  { value: "chat.conversation.read", label: "เมื่อทีมเปิดอ่านข้อความของลูกค้า (แชท)" },
  // 🔴 ตัวนี้เกิดตอน "ระบบภายนอกส่งคำตอบของทีมเข้ามาเอง" ผ่าน /api/v1/chat/replies
  // ⇒ ระบบที่เป็นคนส่งเข้ามาเอง **ห้ามสมัครรับตัวนี้** ไม่งั้นมันจะได้ยินเสียงตัวเองแล้วแจ้งซ้ำ
  { value: "chat.message.mirrored", label: "เมื่อคัดลอกคำตอบจากระบบอื่นเข้ามา (อย่าเลือกถ้าคุณเป็นระบบนั้น)" },
  // SVC H.3 ▸ เหตุการณ์จองโรงแรม V2 7 ชนิด (hotel.booking.*) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC H.4 ▸ เช็กอิน/ทะเบียนผู้พัก/ตม.30 6 ชนิด (hotel.checked_in · hotel.guest.* · hotel.tm30.*) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC H.5 ▸ เหตุการณ์ folio/เงินประกันโรงแรม 8 ชนิด (hotel.folio.* · hotel.security_deposit.*) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC H.6 ▸ เหตุการณ์แม่บ้าน 4 ชนิด (hotel.hk.*) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC H.7 ▸ เหตุการณ์ปิดวันโรงแรม 2 ชนิด (hotel.audit.closed · hotel.audit.reopened) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // ── T0.5 pricing ── TRIPS T0.5 ▸ trips.price.changed · trips.promo.redeemed · trips.promo.exhausted ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // ── T0.6 booking ── TRIPS T0.6 ▸ trips.booking.created · .confirmed · .cancelled · .changed ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // ── T0.7 money ── TRIPS T0.7 ▸ trips.payment.* (3) · trips.booking.part_paid/.paid · trips.refund.* (4 รวม .requoted) ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // TRIPS T1.5a2 ▸ trips.booking.travelled ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // TRIPS L1.2 ▸ trips.deckplan.published ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // ── T0.8 passengers ── TRIPS T0.8 ▸ trips.passenger.form_completed · trips.document.purged ประกาศที่ `AUTOMATION_EVENTS` (spread ข้างบน) · ห้ามประกาศซ้ำที่นี่ ◂
  // SVC R0.3 ▸ "settings.changed" (ค่าตั้งแบบชั้นเปลี่ยน) มาจาก spread ข้างบน (ประกาศที่ automation/labels.ts ที่เดียว —
  //   ห้ามประกาศซ้ำที่นี่ · ช่องติ๊ก 2 แถวต่อ event · G1-A1 ผู้คุม 31 ต.ค.) ◂
];

// event code → ป้ายไทย (สำหรับตารางการส่ง) — ไม่รู้จัก → คืน code เดิม
export const webhookEventLabel = (event: string): string =>
  WEBHOOK_EVENTS.find((e) => e.value === event)?.label ?? event;

// CRM C5.5 ▸ (fix3b · รีวิว F4) "ครอบครัวเหตุการณ์ที่ต้องมีตัวกัน" — แพลตฟอร์มเป็นเจ้าของรายการนี้ที่เดียว
//   ปลายทาง webhook ที่รับเหตุการณ์ของครอบครัวใด (หรือ "ทุกเหตุการณ์" = รายการว่าง ⇒ ทุกครอบครัว) ต้องมีตัวกันที่ลงทะเบียนในชื่อครอบครัวนั้น
//   (`registerWebhookEventGuard(<ครอบครัว>, …)` ที่ composition root `src/lib/webhook-guards.ts`) ไม่งั้นบริการปฏิเสธ (fail closed)
//   · โมดูลอ่านคำนำหน้าของตัวเองจากที่นี่ (CRM: `CRM_EVENT_PREFIXES = WEBHOOK_GUARDED_FAMILIES.crm`) — ไม่มีสำเนาในบริการ/โมดูลอีกต่อไป
//   · ไฟล์นี้ไม่ import โมดูลใด (แพลตฟอร์มไม่พึ่งโมดูล · RV-8) ◂
export const WEBHOOK_GUARDED_FAMILIES = {
  /** CRM: ของ CRM · รายการวัตถุกำหนดเอง (C1.2b) · ทีมขาย (core · C1.1) */
  crm: ["crm.", "custom.record.", "team."],
} as const;
export type WebhookGuardedFamily = keyof typeof WEBHOOK_GUARDED_FAMILIES;
