// ทะเบียน action กลางของทั้งระบบ (WO-CW2) — "ที่เดียว" ที่บอกว่ามีสิทธิ์อะไรให้ติ๊กได้บ้าง
//
// ทำไมต้องมี: `Membership.permissions` เป็น `Json` เปล่า ๆ ⇒ ก่อนหน้านี้ไม่มีใครรู้ว่าคีย์ที่ใส่ได้
// มีอะไรบ้าง และไม่มีอะไรกันการเขียนคีย์มั่วลง DB (คีย์ที่สะกดผิด = สิทธิ์ที่ไม่มีวันตรงกับ assertCan
// = ผู้ใช้กดแล้วถูกปฏิเสธโดยไม่มีใครอธิบายได้)
//
// 🔴 กติกา 3 ข้อของไฟล์นี้
//   1. **หน้า UI ต้องอ่านจากที่นี่ที่เดียว** ห้ามพิมพ์ลิสต์ซ้ำในหน้าจอ
//      (บทเรียน AS-6.1/6.3 ของรีโปนี้: ลิสต์ที่พิมพ์มือแยกกันเพี้ยนจากของจริงเสมอ)
//   2. **คีย์ในนี้ต้องตรงกับ string ที่โค้ดจริงยิงเข้า `assertCan()` เป๊ะ ๆ** — ไม่ใช่ชื่อที่อ่านสวย
//      คีย์ทั้งหมดด้านล่างสกัดจากซอร์สจริงเมื่อ 31 ส.ค. 2026 (`grep assertCan/evaluate` ทั้ง src/)
//      ไม่ใช่รายการที่นึกขึ้นเอง
//   3. `updateStaffAccess` ต้อง validate ทุกคีย์กับทะเบียนนี้ก่อนเขียน DB (fail-closed)
//
// ⚠️ ไฟล์นี้เป็น **ทะเบียนสิทธิ์** คนละเรื่องกับ `AUDIT_ACTION_LABELS` ใน
//    `src/lib/modules/account/access.ts` ซึ่งเป็นป้ายอ่าน AuditLog (ครอบ event ระดับแพลตฟอร์ม
//    อย่าง `billing.paid` / `tenant.suspend` ที่ไม่ใช่สิทธิ์ให้ติ๊ก) — จงใจไม่ยุบรวม
//
// วิธีที่ `evaluate()` (core/rbac.ts) อ่านค่า:
//   OWNER → ผ่านทุกอย่าง · MANAGER → ผ่านทุกอย่างในหน่วยที่เข้าถึงได้
//   STAFF → `permissions[action] === true` **หรือ** `permissions["<module>.*"] === true`
//   ⇒ ทะเบียนนี้จึงต้องรองรับทั้ง action เดี่ยว และ wildcard ระดับโมดูล

/** กลุ่มใหญ่สำหรับจัดหน้าจอ — ไม่มีผลต่อการตัดสินสิทธิ์ */
export type PermissionGroupKey =
  | "chat"
  | "sales"
  | "booking"
  | "customer"
  | "back"
  | "work"
  | "admin";

export const PERMISSION_GROUPS: readonly { key: PermissionGroupKey; label: string }[] = [
  { key: "chat", label: "แชทลูกค้า" },
  { key: "sales", label: "การขาย" },
  { key: "booking", label: "จอง คิว และบริการ" },
  { key: "customer", label: "ลูกค้าและการตลาด" },
  { key: "back", label: "หลังบ้าน (คลัง บุคคล บัญชี)" },
  { key: "work", label: "งานภายในและเครื่องมือ" },
  { key: "admin", label: "ตั้งค่าร้าน" },
] as const;

export type PermissionDef = {
  /** คีย์ที่เขียนลง `Membership.permissions` — ต้องตรงกับที่ assertCan ใช้เป๊ะ */
  key: string;
  /** ชื่อโมดูล (มิติที่ 3 ของ RBAC) */
  module: string;
  /** คำอธิบายภาษาไทยที่คนทั่วไปอ่านรู้เรื่อง */
  label: string;
  group: PermissionGroupKey;
  /** true = ยังไม่มีโค้ดไหนเรียก (จองคีย์ไว้ให้สายที่ทำต่อ) — หน้าจอเอาไปขึ้นป้าย "เร็ว ๆ นี้" ได้ */
  planned?: boolean;
};

/** ค่าตัวเลขของสิทธิ์ (ไม่ใช่ติ๊กถูก/ผิด) — อ่านผ่าน `permissionValue()` */
export type PermissionParamDef = {
  key: string;
  module: string;
  label: string;
  group: PermissionGroupKey;
  /** หน่วยของค่าที่กรอก เพื่อให้หน้าจอบอกคนกรอกได้ถูก */
  unit: string;
  /**
   * ตัวคูณจาก "หน่วยที่คนกรอก" → "หน่วยที่เก็บใน DB" (default 1)
   * เช่นเงินเก็บเป็นสตางค์แต่ให้คนกรอกเป็นบาท ⇒ factor 100
   * 🔴 มีที่นี่ที่เดียว — หน้าจอกับ action ต้องอ่านจากตรงนี้ ห้ามฮาร์ดโค้ด ×100 เอง
   */
  factor?: number;
  hint?: string;
  /** CRM C1.7 ▸ ค่าที่ระบบใช้เมื่อยังไม่ได้ตั้ง (เก็บในหน่วยของ DB) — ไม่มี = "ไม่จำกัด" ◂ */
  default?: number;
};

type ModuleDef = {
  module: string;
  label: string;
  group: PermissionGroupKey;
  /** key → คำอธิบายไทย · คีย์ต้องเป็น string เดียวกับที่ assertCan ใช้ */
  actions: Record<string, string>;
  /** คีย์ที่ยังไม่มีใครเรียก (ของรอบนี้ที่จองไว้ให้สายอื่น) */
  planned?: string[];
};

// ─────────────────────────────────────────────────────────────────────────────
// ทะเบียนจริง — เรียงตามโมดูล
// ─────────────────────────────────────────────────────────────────────────────
const MODULE_DEFS: readonly ModuleDef[] = [
  {
    module: "chat",
    label: "แชทลูกค้า",
    group: "chat",
    // 10 ตัวแรก = ของจริงที่ `src/lib/modules/chat/actions.ts` ยิงเข้า assertCan อยู่แล้ววันนี้
    actions: {
      "chat.conversation.read": "เปิดดูกล่องแชทและอ่านข้อความลูกค้า",
      "chat.message.send": "ตอบข้อความลูกค้า",
      "chat.conversation.assign": "มอบหมาย/รับผิดชอบห้องแชท",
      "chat.conversation.setStatus": "ปิด/เปิดห้องแชทใหม่",
      "chat.conversation.markRead": "ทำเครื่องหมายว่าอ่านแล้ว",
      "chat.customer.link": "ผูกผู้ติดต่อในแชทเข้ากับสมาชิกของร้าน",
      "chat.connection.create": "เชื่อมช่องทางแชทใหม่ (LINE ฯลฯ)",
      "chat.connection.disable": "ปิดการเชื่อมช่องทางแชท",
      "chat.setting.setMemberSystem": "ตั้งว่าแชทผูกกับระบบสมาชิกชุดไหน",
      "chat.setting.setBusinessHours": "ตั้งเวลาทำการและข้อความนอกเวลา",
      "chat.setting.setRetention": "ตั้งอายุการเก็บข้อความ (PDPA)",
      "chat.ai.suggest": "ใช้ AI ช่วยร่างคำตอบ (มีค่าใช้จ่ายต่อครั้ง)",
      "chat.translate.use": "ใช้การแปลข้อความ (มีค่าใช้จ่ายต่อครั้ง)",
      // 🔴 แยกจาก `chat.message.send` โดยตั้งใจ (Fable 31 ส.ค.) — "ตอบลูกค้า 1 ครั้ง" เป็นงานประจำวัน
      //    แต่ "บันทึก/ถอดตัวอย่างคำตอบ" ไป **แก้คลังที่ AI ใช้อ้างอิงถาวร** ⇒ ผิดพลาดแล้วส่งผลกับ
      //    คำตอบของทุกคนในร้านตลอดไป · OWNER/MANAGER ได้อัตโนมัติ · STAFF ต้องได้รับสิทธิ์เจาะจง
      "chat.example.manage": "จัดการคลังตัวอย่างคำตอบที่ AI ใช้อ้างอิง",
      // ── WO-CV6 (1 ก.ย.) ──
      // 🔴 แยกจาก `chat.message.send` ด้วยเหตุผลเดียวกับ `chat.example.manage`:
      //    "ตอบลูกค้า 1 ครั้ง" = ของชั่วคราว ผิดแล้วขอโทษในห้องนั้นจบ
      //    แต่คลังคำตอบสำเร็จรูปคือ **ข้อความที่ทุกคนในร้านจะกดส่งซ้ำ ๆ ทุกวัน** (เลขบัญชี ราคา เงื่อนไข)
      //    แก้ผิดตัวเดียว = ส่งข้อมูลผิดให้ลูกค้าทุกคนจนกว่าจะมีคนสังเกตเห็น
      //    ⇒ ใช้คลังได้ = มีสิทธิ์ตอบลูกค้าก็พอ · **แก้คลัง** ต้องได้รับสิทธิ์นี้เจาะจง
      "chat.quickreply.manage": "จัดการคลังคำตอบสำเร็จรูป (เพิ่ม/แก้/ถอด)",
      // ป้ายกำกับห้องแชทเป็นข้อมูลปฏิบัติการรายห้อง (เหมือนมอบหมายงาน) ไม่ใช่ของถาวรระดับร้าน
      // ⇒ เป็นสิทธิ์ของตัวเอง แยกจาก `chat.conversation.assign` เพราะ "ติดป้าย" ไม่ได้แปลว่ารับผิดชอบห้อง
      "chat.conversation.tag": "ติด/ถอดป้ายกำกับห้องแชท",
    },
    // 🔴 ถอดธงหมดแล้ว 1 ก.ย. — ทุกคีย์ในโมดูลนี้ถูก `assertChatCan` เรียกจริงทั้งหมด
    //    (`chat.example.manage` ถูกเรียกตั้งแต่ 31 ส.ค. ที่ `chat/actions.ts` แต่ลืมถอดธง —
    //     สาย D รายงานแทนที่จะแก้เอง เพราะไม่ใช่ไฟล์ของเขา · Fable ถอดให้)
    //    ⚠️ ธง `planned` ที่ค้างไว้ = หน้าจอขึ้นป้าย "กำลังพัฒนา" ทั้งที่ใช้ได้จริง ⇒ แอดมินไม่กล้าติ๊กให้พนักงาน
  },
  {
    module: "pos",
    label: "ขายหน้าร้าน (POS)",
    group: "sales",
    actions: {
      "pos.sale.create": "บันทึกการขาย / เปิดหน้าขาย / ดึงรายงานขายรายวัน",
      "pos.product.setPrice": "ตั้งราคาขายสินค้า",
      "pos.product.manage": "เพิ่ม/แก้/เก็บสินค้าและหมวดในแคตตาล็อกขาย", // POS P1.1a ▸ แคตตาล็อกเดียว (pos/catalog.ts) ◂
      "pos.sale.void": "ยกเลิกบิลขาย (ใช้กับข้อเสนอของผู้ช่วย AI)",
      "pos.sale.refund": "คืนเงินบางส่วน/ทั้งบิล (ออกใบคืนเงิน · ใบลดหนี้)", // POS P1.8 ▸ คืนเงิน (Q2: เจ้าของ/ผู้จัดการได้อยู่แล้ว · พนักงานต้องได้คีย์นี้) ◂
      "pos.sale.priceOverride": "ขายด้วยราคาที่กำหนดเอง (รายการกำหนดเอง / ราคาเปิด / แก้ราคาในบิล)", // POS P1.3 ▸ หน้าขายใหม่ (register.ts) ◂
      "pos.shift.operate": "เปิด/ปิดกะของตัวเอง · เงินเข้า-ออกลิ้นชัก · ดูรายงาน X", // POS P1.9 ▸ กะ ◂
      "pos.shift.manage": "ปิดกะของคนอื่น · ดู Z/ประวัติกะทั้งหมด · เงินสดนอกกะ · เห็นยอดที่ควรมีตอนปิดแบบไม่เห็นยอด", // POS P1.9 ▸ กะ ◂
      "pos.report.view": "ดูรายงานขาย กำไร พนักงาน ภาษี และส่งออก CSV", // POS P1.17 ▸ รายงาน (Q17.4) ◂
      "pos.report.anomaly": "ดูรายงานจุดผิดปกติของพนักงาน", // POS P2.12 ▸ มติ 4 (PDPA): ต้องมีคู่กับ pos.report.view · เจ้าของ/ผู้จัดการได้ตามบทบาท ◂
      "pos.stock.count": "ตรวจนับสต็อกจากหน้าขาย (เปิดรอบ · สแกน/กรอกจำนวน · ยกเลิกรอบที่ตัวเองเปิด)", // POS P1.14 ▸ ตรวจนับ (R12) ◂
      "pos.device.manage": "ลงทะเบียน/แก้/เพิกถอนเครื่องขาย · ตั้งค่าเครื่องพิมพ์และใบเสร็จ", // POS P1.10 ▸ เครื่อง · ใบเสร็จ (R2 R4) ◂
      "pos.sale.read": "ดูบิลขาย · พิมพ์ใบเสร็จ/สำเนาใบเสร็จ (ผู้มี pos.sale.create ได้โดยนัย)", // POS P1.10 ▸ มติ CD3 ◂
      "pos.staff.manage": "ตั้ง/ปลดล็อก PIN ของพนักงานคนอื่นในสาขา (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P1.15 ▸ R7 ◂
      "pos.sale.manage": "ใช้บิลพัก/ส่วนลดที่อนุมัติแล้วของพนักงานคนอื่น (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P1.15 ▸ fix F1 · register.ts regDiscountOver ① ◂
      "pos.taxinvoice.issue": "ออกใบกำกับภาษีเต็มรูปให้บิลที่ชำระแล้ว · อนุมัติ/ปฏิเสธคำขอจากใบเสร็จออนไลน์ (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P1.13 ▸ R3 R4 ◂
      "pos.channel.manage": "ตั้งค่าช่องทางขายและค่าคอมมิชชันแพลตฟอร์ม (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P2.1 ▸ R3 ◂
      "pos.price.rule": "ตั้งโปรราคาและ happy hour (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P2.2 ▸ R3 Q5 ◂
      "pos.order.accept": "รับ/เตรียม/พร้อม/ส่งมอบ/ตั้งเวลาเตรียมและพักรับออเดอร์ออนไลน์ (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P2.8 ▸ CD8 จอ 09 ◂
      "pos.order.reject": "ปฏิเสธ/ยกเลิกออเดอร์ออนไลน์ (ยกเลิกออเดอร์ที่มีบิลแล้วต้องมีสิทธิ์ยกเลิกบิลด้วย · เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P2.8 ▸ CD8 ◂
      "pos.settings.manage": "ตั้งค่าหน้าขาย (ทั่วไป · พนักงานและสิทธิ์ · การเชื่อมต่อ)", // POS P1.18 ▸ R1 CD4 ◂
      "pos.settings.payment": "ตั้งค่าวิธีรับเงิน (เจ้าของร้านเท่านั้นโดยปริยาย)", // POS P1.18 ▸ มติ Q2 (ความหมายเดิมของ P1.7U) ◂
      "pos.offline.sync": "ซิงก์บิลที่ขายตอนออฟไลน์ผ่าน API (คีย์ของแอป/คีออสก์ภายนอก · หน้าขายของร้านไม่ต้องใช้คีย์นี้)", // POS P3.4 ▸ มติ 2 C-13 ◂
      "pos.credit.manage": "ตั้งวงเงิน/เทอมลูกค้าเครดิต (วางบิล) · อนุญาตวางบิลเกินวงเงิน · เห็นตัวเลขวงเงินที่หน้าขาย (เจ้าของ/ผู้จัดการได้อยู่แล้ว)", // POS P3.6 ▸ มติ 1 2 · CD-4 ◂
    },
  },
  {
    module: "restaurant",
    label: "ร้านอาหาร",
    group: "sales",
    actions: {
      "restaurant.setting.update": "แก้ตั้งค่าร้านอาหาร",
      "restaurant.zone.create": "เพิ่มโซนโต๊ะ",
      "restaurant.zone.archive": "เก็บโซนโต๊ะออกจากผัง",
      "restaurant.table.create": "เพิ่มโต๊ะ",
      "restaurant.table.archive": "เก็บโต๊ะออกจากผัง",
      "restaurant.table.setStatus": "เปลี่ยนสถานะโต๊ะ",
      "restaurant.table.rotateQr": "เปลี่ยน QR ประจำโต๊ะ",
      "restaurant.category.create": "เพิ่มหมวดเมนู",
      "restaurant.category.archive": "เก็บหมวดเมนู",
      "restaurant.item.create": "เพิ่ม/แก้เมนู",
      "restaurant.item.duplicate": "คัดลอกเมนู",
      "restaurant.item.archive": "เก็บเมนูออกจากหน้าสั่ง",
      "restaurant.item.setStock": "ตั้งจำนวนเมนูที่เหลือ",
      "restaurant.item.resetStock": "รีเซ็ตจำนวนเมนูที่เหลือ",
      "restaurant.optionGroup.create": "เพิ่มกลุ่มตัวเลือกเมนู",
      "restaurant.optionGroup.archive": "เก็บกลุ่มตัวเลือกเมนู",
      "restaurant.choice.setStock": "ตั้งจำนวนตัวเลือกที่เหลือ",
      "restaurant.station.create": "เพิ่มจุดผลิต (ครัว/บาร์)",
      "restaurant.session.open": "เปิดโต๊ะ",
      "restaurant.session.close": "ปิดโต๊ะ",
      "restaurant.session.move": "ย้ายโต๊ะ",
      "restaurant.session.merge": "รวมโต๊ะ",
      "restaurant.session.linkMember": "ผูกโต๊ะกับสมาชิก",
      "restaurant.order.create": "รับออร์เดอร์",
      "restaurant.order.confirm": "ยืนยันออร์เดอร์",
      "restaurant.order.cancelItem": "ยกเลิกรายการในออร์เดอร์",
      "restaurant.order.rush": "เร่งออร์เดอร์",
      "restaurant.kds.advance": "เดินสถานะงานในครัว",
      "restaurant.kds.recall": "ดึงงานในครัวกลับ",
      "restaurant.kitchen.pause": "พักรับออร์เดอร์เข้าครัว",
      "restaurant.request.ack": "รับเรื่องที่ลูกค้าเรียก",
      "restaurant.request.done": "ปิดเรื่องที่ลูกค้าเรียก",
      "restaurant.checkout.create": "ปิดบิล/รับชำระเงิน",
      "restaurant.checkout.void": "ยกเลิกบิลที่ปิดไปแล้ว",
    },
  },
  {
    module: "shop",
    label: "ร้านค้าออนไลน์",
    group: "sales",
    actions: {
      "shop.product.create": "เพิ่มสินค้าในร้านออนไลน์",
      "shop.product.update": "แก้ไขสินค้าในร้านออนไลน์",
      "shop.order.confirm": "ยืนยันคำสั่งซื้อ",
      "shop.order.cancel": "ยกเลิกคำสั่งซื้อ",
      "shop.order.refund": "คืนเงินคำสั่งซื้อ",
    },
  },
  {
    module: "delivery",
    label: "การจัดส่ง",
    group: "sales",
    actions: {
      "delivery.shipment.create": "สร้างรายการจัดส่ง",
      "delivery.shipment.update": "อัปเดตสถานะการจัดส่ง",
    },
  },
  {
    module: "booking",
    label: "นัดหมาย",
    group: "booking",
    actions: {
      "booking.appointment.create": "สร้างนัดหมาย (ใช้กับข้อเสนอของผู้ช่วย AI)",
      "booking.appointment.setStatus": "เปลี่ยนสถานะนัดหมาย",
      "booking.service.create": "เพิ่มบริการที่จองได้",
      "booking.service.update": "แก้ไขบริการที่จองได้",
      "booking.service.setDeposit": "ตั้งค่ามัดจำของบริการ",
      "booking.deposit.record": "บันทึกรับมัดจำ",
      "booking.deposit.refund": "คืนมัดจำ",
      "booking.staff.create": "เพิ่ม/ตั้งค่าผู้ให้บริการ",
      "booking.staff.delete": "เอาผู้ให้บริการออก",
      "booking.hours.set": "ตั้งเวลาทำการและวันหยุด",
      "booking.settings.edit": "แก้ค่าตั้งจองคิว", // SVC B.0 (คีย์อื่นใน CC §8 = B.11)
      "booking.settings.money": "แก้ค่าตั้งจองคิวเรื่องเงิน (มัดจำ · ค่าคอมฯ)", // SVC B.0
      // SVC B.11 ▸ คีย์ CC §8 + แถวของตารางสิทธิ์จอง 14 (BOOKING_ROLE_ROWS ท้ายไฟล์) ◂
      "booking.queue.operate": "จัดคิวหน้าร้าน (เรียก/ย้ายคิวของทุกคน)",
      "booking.checkin": "เช็กอินลูกค้าที่มาถึง",
      "booking.walkin.create": "ออกบัตรคิว walk-in ให้ลูกค้า",
      "booking.job.run": "เรียก · เริ่ม · เสร็จ งานของตัวเอง",
      "booking.job.runAny": "เรียก/ย้าย/จบงานของผู้ให้บริการคนอื่น",
      "booking.deposit.confirm": "ยืนยันสลิปมัดจำ",
      "booking.devices.manage": "ตั้งค่าจอทีวี · ตู้รับบัตร · เครื่องพิมพ์บัตร",
      "booking.appointment.reschedule": "ยกเลิก/เลื่อนนัดแทนลูกค้า",
      "booking.deposit.waive": "ยกเว้นมัดจำ",
      "booking.deposit.forfeit": "ยึดมัดจำเมื่อลูกค้าไม่มา",
      "booking.customer.phoneFull": "เห็นเบอร์โทรลูกค้าเต็ม (ไม่ซ่อนเลขกลาง)",
      "booking.customer.notes": "เห็นความชอบ/ข้อห้ามของลูกค้าบนการ์ดงาน (ข้อมูลอ่อนไหวตามนโยบายสมาชิก)", // SVC B.16
      "booking.report.view": "ดูรายงานและยอดเงินของระบบจอง",
    },
    // SVC B.11 ▸ คีย์ที่ยังไม่มีโค้ดเรียก assertCan/evaluate/canBookingAction (ใช้ผ่านตารางสิทธิ์ · ใบหลังเปิดใช้จริง) ◂
    // SVC B.5 ▸ booking.queue.operate · booking.walkin.create ใช้จริงแล้ว (booking/line-access.ts · จอคิววันนี้) ⇒ ออกจาก planned ◂
    // SVC B.17 ▸ booking.deposit.waive ใช้จริงแล้ว (booking/no-show-rule.ts excuseNoShow · "ยกเว้นไม่มาครั้งนี้") ⇒ ออกจาก planned ◂
    planned: [
      "booking.report.view",
    ],
  },
  {
    module: "hotel",
    label: "ที่พัก",
    group: "booking",
    actions: {
      "hotel.reservation.create": "สร้างการจองห้องพัก",
      "hotel.reservation.checkIn": "เช็คอิน",
      "hotel.reservation.checkOut": "เช็คเอาท์",
      "hotel.reservation.cancel": "ยกเลิกการจอง",
      "hotel.reservation.refund": "คืนเงินการจอง",
      "hotel.room.create": "เพิ่มห้องพัก",
      "hotel.room.delete": "ลบห้องพัก",
      "hotel.room.setStatus": "เปลี่ยนสถานะห้องพัก",
      "hotel.roomType.create": "เพิ่มประเภทห้องพัก",
      "hotel.roomType.delete": "ลบประเภทห้องพัก",
      // SVC H.0 ▸ โรงแรม V2 (ใบสั่ง h.0 §7) ◂
      "hotel.rates.read": "ดูราคาห้องพัก",
      "hotel.rates.write": "ตั้งราคา/ฤดู/แผนราคา",
      "hotel.settings.edit": "ตั้งค่าโรงแรม",
      "hotel.booking.manage": "จัดการการจอง (ย้าย/ต่อ/ย่น/ไม่มา)",
      "hotel.folio.post": "ลงรายการบิลห้อง",
      "hotel.folio.void": "ยกเลิกรายการบิลห้อง",
      "hotel.guest.register": "ลงทะเบียนผู้เข้าพัก (ร.ร.3/ตม.30)",
      "hotel.guest.viewId": "ดูเลขบัตร/พาสปอร์ตเต็ม",
      "hotel.housekeeping": "แม่บ้าน",
      "hotel.housekeeping.inspect": "ตรวจห้องแม่บ้าน",
      "hotel.audit.run": "ปิดวัน (night audit)",
      "hotel.reports.read": "รายงานโรงแรม",
      "hotel.channel.manage": "ช่องทาง OTA",
    },
    // SVC H.0 ▸ คีย์ที่ยังไม่มีหน้า/โค้ดเรียก (H.1–H.10 เปิดใช้จริง · hotel.settings.edit ใช้แล้วที่ค่าตั้ง rooms.hotel.*) ◂
    // SVC H.3 ▸ hotel.booking.manage ใช้จริงแล้ว (hotel/booking.ts + actions จอง V2) ⇒ ออกจาก planned ◂
    // SVC H.4 ▸ hotel.guest.register/viewId ใช้จริงแล้ว (hotel/guest.ts · checkin.ts · tm30.ts + actions ทะเบียนผู้พัก) ⇒ ออกจาก planned ◂
    // SVC H.5 ▸ hotel.folio.post / hotel.folio.void ใช้จริงแล้ว (hotel/folio.ts + actions บิลระหว่างพัก) ⇒ ออกจาก planned ◂
    // SVC H.10 ▸ hotel.channel.manage ใช้จริงแล้ว (hotel/channel/* + actions/หน้า /hotel/channels) ⇒ ออกจาก planned ◂
    // SVC H.6 ▸ hotel.housekeeping / hotel.housekeeping.inspect ใช้จริงแล้ว (hotel/housekeeping.ts + บอร์ดแม่บ้าน) ⇒ ออกจาก planned ◂
    // SVC H.7 ▸ hotel.audit.run / hotel.reports.read ใช้จริงแล้ว (hotel/night-audit.ts · reports.ts + หน้ารายงาน/ปิดวัน) ⇒ ออกจาก planned ◂
    planned: [
      "hotel.rates.read",
      "hotel.rates.write",
    ],
  },
  {
    module: "dorm",
    label: "หอพัก",
    group: "booking",
    actions: {
      "dorm.view": "ดูผังห้องและข้อมูลหอ", // SVC D.6 (คีย์หออื่นใน CC §8 = D.13)
      "dorm.meter.read": "จดเลขมิเตอร์", // SVC D.6
      "dorm.bill.run": "เตรียมรอบบิล · ใส่บิลค่าน้ำไฟจากการไฟฟ้า/ประปา", // SVC D.7
      "dorm.lease.manage": "จัดการผู้เช่าและสัญญา", // SVC D.5
      "dorm.bill.send": "ส่งบิลให้ผู้เช่า · แก้บิลหลังส่ง (ใบลดหนี้/เพิ่มหนี้)", // SVC D.8
      // SVC D.13 ▸ คีย์หอที่เหลือตาม CC §8 ◂
      "dorm.import": "นำเข้าข้อมูลห้อง/ผู้เช่าจากไฟล์",
      "dorm.slip.review": "ตรวจและยืนยันสลิปค่าเช่า",
      "dorm.payment.manual": "บันทึกรับเงินค่าเช่าด้วยมือ (เงินสด/โอน)",
      "dorm.latefee.waive": "ยกเว้นค่าปรับจ่ายช้า",
      "dorm.moveout.manage": "จัดการย้ายออกและคืนห้อง",
      "dorm.deposit.deduct.approve": "อนุมัติหักเงินประกัน",
      "dorm.repair.manage": "รับและจัดการงานแจ้งซ่อม",
      "dorm.announce": "ส่งประกาศถึงผู้เช่า",
      "dorm.parcel.manage": "รับและแจ้งพัสดุผู้เช่า",
      "dorm.settings.edit": "แก้ค่าตั้งหอพัก (นโยบาย · ข้อความ · สิทธิ์)",
      "dorm.settings.legal": "เปลี่ยนโหมดตามกฎหมาย (เจ้าของเท่านั้น)",
    },
    // SVC D.13 ▸ คีย์ที่ยังไม่มีหน้า/โค้ดเรียก (ใบหลังเปิดใช้จริง) ◂
    planned: [
      // SVC D.12 ▸ dorm.moveout.manage · dorm.deposit.deduct.approve ใช้จริงแล้ว ◂ (D.16/D.17/D.18 ถอดของตัวเองแล้ว)
      // SVC D.15-K4 ▸ คงไว้โดยตั้งใจ: หน้าโหมดกฎหมาย (/dorm/settings/utility) ใช้งานแล้ว แต่ด่านคือ "เจ้าของสด" (law.ts setDormLegalMode · isLiveOwner)
      //   ไม่ได้อ่านคีย์นี้ ⇒ ติ๊กให้ STAFF/MANAGER ไม่มีผล — ป้าย "กำลังพัฒนา" กันแอดมินเข้าใจผิด · ถอดเมื่อมติให้ผู้ถือคีย์เปลี่ยนโหมดได้ ◂
      "dorm.settings.legal",
    ],
  },
  {
    module: "queue",
    label: "คิว",
    group: "booking",
    actions: {
      "queue.type.create": "เพิ่มประเภทคิว",
      "queue.type.delete": "ลบประเภทคิว",
      "queue.counter.create": "เพิ่มช่องบริการ",
      "queue.counter.delete": "ลบช่องบริการ",
      "queue.counter.open": "เปิดช่องบริการ",
      "queue.counter.close": "ปิดช่องบริการ",
      "queue.counter.setTypes": "ตั้งว่าช่องนี้รับคิวประเภทไหน",
      "queue.display.create": "สร้างจอแสดงคิว",
      "queue.display.revoke": "ยกเลิกจอแสดงคิว",
      "queue.ticket.issue": "ออกบัตรคิว",
      "queue.ticket.callNext": "เรียกคิวถัดไป",
      "queue.ticket.recall": "เรียกซ้ำ",
      "queue.ticket.recallSkipped": "เรียกคิวที่ข้ามไปแล้วกลับมา",
      "queue.ticket.serve": "เริ่มให้บริการ",
      "queue.ticket.done": "จบคิว",
      "queue.ticket.skip": "ข้ามคิว",
      "queue.ticket.cancel": "ยกเลิกคิว",
      "queue.ticket.transfer": "โอนคิวไปช่องอื่น",
    },
  },
  {
    module: "ticket",
    label: "บัตรอีเวนต์",
    group: "booking",
    actions: {
      "ticket.event.create": "สร้างอีเวนต์",
      "ticket.event.setStatus": "เปลี่ยนสถานะอีเวนต์",
      "ticket.event.archive": "เก็บอีเวนต์",
      "ticket.type.create": "เพิ่มประเภทบัตร",
      "ticket.type.delete": "ลบประเภทบัตร",
      "ticket.order.create": "สร้างคำสั่งซื้อบัตร",
      "ticket.order.markPaid": "บันทึกรับชำระค่าบัตร",
      "ticket.order.cancel": "ยกเลิกคำสั่งซื้อบัตร",
      "ticket.checkin.scan": "สแกนบัตรหน้างาน",
      "ticket.settings.edit": "แก้ค่าตั้งการขายตั๋ว", // TRIPS K1.1 ▸ ค่าตั้งโดเมน ticket (จอ = K1.2) ◂
      "ticket.settings.money": "แก้ค่าตั้งตั๋วที่เกี่ยวกับเงิน (ถือที่ · คืนเงิน · ภาษี · เลขออเดอร์)", // TRIPS K1.1 ◂
      "ticket.session.edit": "สร้าง/แก้/ปิดรอบ", // TRIPS K1.2 ◂
      "ticket.quota.edit": "แก้ความจุและโควตาตั๋ว", // TRIPS K1.2 ◂
    },
  },
  {
    module: "rental",
    label: "ให้เช่า",
    group: "booking",
    actions: {
      "rental.asset.create": "เพิ่มของให้เช่า",
      "rental.asset.update": "แก้ไขของให้เช่า",
      "rental.booking.create": "สร้างรายการเช่า",
      "rental.booking.update": "แก้ไขรายการเช่า",
      "rental.booking.return": "รับคืนของ",
      "rental.booking.cancel": "ยกเลิกรายการเช่า",
      "rental.booking.refund": "คืนเงินค่าเช่า",
    },
  },
  {
    module: "clinic",
    label: "คลินิก",
    group: "booking",
    // ⚠️ 3 คีย์ล่างเป็น 2 ท่อน (clinic.bill) ไม่ใช่ <module>.<entity>.<verb> ตาม convention
    //    — ของจริงในโค้ดเป็นแบบนี้ (clinic/actions.ts) ทะเบียนต้องพูดความจริง ไม่ใช่ดัดให้สวย
    actions: {
      "clinic.patient.create": "เพิ่ม/แก้ข้อมูลคนไข้",
      "clinic.visit.create": "เปิดการเข้ารับบริการ",
      "clinic.appointment.confirm": "ยืนยันนัดหมายคนไข้",
      "clinic.appointment.reject": "ปฏิเสธนัดหมายคนไข้",
      "clinic.appointment.complete": "ปิดนัดหมายคนไข้",
      "clinic.dispense": "จ่ายยา",
      "clinic.bill": "เก็บเงินค่ารักษา",
      "clinic.refund": "คืนเงินค่ารักษา",
    },
  },
  {
    module: "school",
    label: "โรงเรียน/คอร์สเรียน",
    group: "booking",
    actions: {
      "school.course.create": "เพิ่มคอร์ส",
      "school.course.update": "แก้ไขคอร์ส",
      "school.class.create": "เปิดคาบเรียน",
      "school.enrollment.create": "ลงทะเบียนเรียน",
      "school.enrollment.pay": "บันทึกรับค่าเรียน",
      "school.enrollment.cancel": "ยกเลิกการลงทะเบียน",
      "school.enrollment.refund": "คืนค่าเรียน",
      "school.attendance.mark": "เช็คชื่อผู้เรียน",
    },
  },
  {
    module: "member",
    label: "สมาชิก/ลูกค้า",
    group: "customer",
    // M1.3 (§6.1): ชุดคีย์ v2 ครบ 30 ตัว + คีย์เดิม 5 ตัวที่ไม่อยู่ในชุด v2 (tier.update/plan.*/subscription.*
    // — โมดูลแพ็กเกจ/สมัครสมาชิกรายงวดเดิมยังเรียกอยู่จริงใน subscription-actions.ts/tier-actions.ts)
    // 🔴 คีย์ที่ทับกัน (customer.create/update/import) ใช้ป้าย v2 — ไม่พิมพ์ซ้ำสอง entry
    actions: {
      "member.customer.read": "ดูข้อมูลสมาชิก",
      "member.customer.create": "เพิ่มสมาชิกใหม่",
      "member.customer.update": "แก้ไขข้อมูลสมาชิก",
      "member.customer.merge": "รวมสมาชิกที่ซ้ำกัน",
      "member.customer.import": "นำเข้าสมาชิกจากไฟล์",
      "member.customer.export": "ส่งออกรายชื่อสมาชิก",
      "member.customer.delete": "ลบข้อมูลสมาชิกถาวร (คำขอ PDPA)",
      "member.sensitive.read": "ดูข้อมูลอ่อนไหวของสมาชิก",
      "member.tier.read": "ดูระดับสมาชิก",
      "member.tier.manage": "จัดการระดับสมาชิกและกฎเลื่อนระดับ",
      "member.tier.setManual": "ตั้งระดับสมาชิกด้วยมือ",
      "member.point.read": "ดูแต้มสะสม",
      "member.point.adjust": "ปรับแต้มด้วยมือ",
      "member.point.transfer": "โอนแต้มระหว่างสมาชิก",
      "member.loyalty.read": "ดูสแตมป์และรางวัล",
      "member.loyalty.manage": "จัดการสแตมป์และรางวัล",
      "member.loyalty.stamp": "ประทับสแตมป์ให้สมาชิก",
      "member.loyalty.fulfil": "ส่งมอบของรางวัล",
      "member.promo.read": "ดู voucher/คูปอง/โปรโมชัน",
      "member.promo.issue": "ออก voucher/คูปองให้สมาชิก",
      "member.promo.manage": "จัดการเทมเพลตโปรโมชัน/journey/แคมเปญ",
      "member.giftcard.sell": "ขายบัตรกำนัล (gift card)",
      "member.giftcard.manage": "จัดการตั้งค่าบัตรกำนัล",
      "member.review.read": "ดูรีวิวลูกค้า",
      "member.review.reply": "ตอบกลับรีวิว",
      "member.referral.manage": "จัดการโปรแกรมแนะนำเพื่อน",
      "member.report.view": "ดูรายงานระบบสมาชิก",
      "member.settings.manage": "ตั้งค่าระบบสมาชิก (ฟิลด์/ระดับ/แต้ม)",
      "member.privacy.manage": "จัดการความเป็นส่วนตัว/PDPA ของระบบสมาชิก",
      "member.api.manage": "จัดการคีย์ API ของระบบสมาชิก",
      // ── คีย์เดิม (ก่อน v2) ยังใช้อยู่จริงใน tier-actions.ts/subscription-actions.ts — คงไว้ (backward compat) ──
      "member.tier.update": "ตั้งระดับสมาชิก (แบบเดิม)",
      "member.plan.create": "สร้างแพ็กเกจสมาชิก",
      "member.plan.update": "แก้ไขแพ็กเกจสมาชิก",
      "member.subscription.create": "เปิดการสมัครสมาชิกรายงวด",
      "member.subscription.cancel": "ยกเลิกการสมัครสมาชิกรายงวด",
    },
  },
  {
    module: "point",
    label: "แต้มสะสม",
    group: "customer",
    actions: {
      "point.adjust.create": "ปรับ/แจกแต้มด้วยมือ",
      "point.settings.update": "ตั้งอัตราการสะสมแต้ม",
    },
  },
  {
    module: "reward",
    label: "ของรางวัล",
    group: "customer",
    actions: {
      "reward.redemption.create": "รับแลกของรางวัล",
      "reward.redemption.fulfill": "ส่งมอบของรางวัล",
      "reward.redemption.cancel": "ยกเลิกการแลกของรางวัล",
    },
  },
  {
    module: "coupon",
    label: "คูปอง",
    group: "customer",
    actions: {
      "coupon.coupon.create": "สร้างคูปอง",
      "coupon.coupon.toggle": "เปิด/ปิดคูปอง",
    },
  },
  {
    module: "crm",
    label: "งานขาย (CRM)",
    group: "customer",
    // CRM C1.7 ▸ คีย์ครบตามพิมพ์เขียว §6.1 (51 คีย์ · + 3 คีย์ของ C4.2-fix r2 = 54) — 6 คีย์เดิม (contact.create · deal.create · deal.move · deal.quote ·
    //   activity.create · activity.complete) คงชื่อเดิมทุกตัวอักษร · ค่าเริ่มต้นต่อบทบาท + read-โดยนัย อยู่ที่ `crm/access.ts`
    //   (MANAGER ไม่ได้ settings/api/object/visibility/team.manage จนกว่าเจ้าของร้านให้เอง — ตัดสินใน access.ts ไม่ใช่ rbac.evaluate)
    actions: {
      "crm.contact.read": "ดูผู้ติดต่อ",
      "crm.contact.create": "เพิ่มผู้ติดต่อ",
      "crm.contact.update": "แก้ไขผู้ติดต่อ",
      "crm.contact.delete": "ลบ/เก็บถาวรผู้ติดต่อ",
      "crm.contact.convert": "แปลงผู้สนใจเป็นลูกค้า/ดีล",
      "crm.contact.import": "นำเข้าผู้ติดต่อจากไฟล์",
      "crm.contact.export": "ส่งออกรายชื่อผู้ติดต่อ",
      "crm.contact.merge": "รวมผู้ติดต่อที่ซ้ำกัน",
      "crm.company.read": "ดูบริษัท",
      "crm.company.create": "เพิ่มบริษัท",
      "crm.company.update": "แก้ไขบริษัท",
      "crm.company.delete": "ลบ/เก็บถาวรบริษัท",
      "crm.company.merge": "รวมบริษัทที่ซ้ำกัน",
      // CRM C4.2-fix r2 ▸ SF-3 (มติผู้คุมงาน 30 ก.ย.): 3 คีย์ที่ action ตรวจอยู่แล้วแต่ไม่มีในทะเบียน (ให้พนักงานไม่ได้เลย) —
      //   ลงทะเบียนตามแบบคีย์ของผู้ติดต่อ · ค่าเริ่มต้นเท่าคีย์พี่น้อง: company.import ≈ contact.import · company.export ≈ contact.export ·
      //   deal.export ≈ contact.export (ไม่อยู่ในชุดแนะนำของ STAFF · MANAGER ได้โดยปริยายเหมือนเดิม — ไม่มีใครได้/เสียสิทธิ์) ◂
      "crm.company.import": "นำเข้าบริษัทจากไฟล์",
      "crm.company.export": "ส่งออกรายชื่อบริษัท",
      "crm.deal.read": "ดูดีล",
      "crm.deal.create": "เปิดดีล",
      "crm.deal.update": "แก้ไขดีล",
      "crm.deal.move": "ย้ายขั้นของดีล",
      "crm.deal.delete": "ลบดีล",
      "crm.deal.quote": "ออกใบเสนอราคาจากดีล",
      "crm.deal.reassign": "โอนดีลให้คนอื่น/ข้ามทีม",
      "crm.deal.lines": "แก้รายการสินค้าและส่วนลดในดีล",
      "crm.deal.forecast": "ตั้งหมวดพยากรณ์ยอดขายของดีล",
      "crm.deal.export": "ส่งออกรายการดีล", // CRM C4.2-fix r2 ▸ SF-3 ◂
      "crm.activity.read": "ดูกิจกรรมติดตาม",
      "crm.activity.create": "บันทึกกิจกรรมติดตาม",
      "crm.activity.complete": "ปิดกิจกรรมติดตาม",
      "crm.activity.delete": "ลบกิจกรรมติดตาม",
      "crm.email.read": "อ่านอีเมลของลูกค้าใน CRM",
      "crm.email.send": "ส่งอีเมลหาลูกค้าจาก CRM",
      "crm.email.settings": "ตั้งค่าอีเมลของ CRM",
      "crm.sequence.manage": "สร้าง/แก้ลำดับการติดตามอัตโนมัติ",
      "crm.sequence.enroll": "ใส่ลูกค้าเข้าลำดับการติดตาม",
      "crm.automation.manage": "ตั้งกฎอัตโนมัติของ CRM",
      "crm.score.manage": "ตั้งเกณฑ์ให้คะแนนลูกค้า",
      "crm.assignment.manage": "ตั้งกติกาแจกลีดให้พนักงาน",
      "crm.object.manage": "ออกแบบวัตถุกำหนดเอง",
      "crm.record.read": "ดูรายการของวัตถุกำหนดเอง",
      "crm.record.create": "เพิ่มรายการของวัตถุกำหนดเอง",
      "crm.record.update": "แก้ไขรายการของวัตถุกำหนดเอง",
      "crm.record.delete": "ลบรายการของวัตถุกำหนดเอง",
      "crm.team.manage": "จัดการทีมขาย",
      "crm.visibility.manage": "ตั้งค่าการมองเห็นข้อมูลขาย",
      "crm.quota.manage": "ตั้งเป้ายอดขาย",
      "crm.commission.view": "ดูค่าคอมมิชชัน",
      "crm.commission.approve": "อนุมัติค่าคอมมิชชัน",
      "crm.report.view": "ดูรายงานขายของตัวเอง",
      "crm.report.team": "ดูรายงานขายทั้งทีม",
      "crm.report.all": "ดูรายงานขายทั้งร้าน",
      "crm.tracking.manage": "ตั้งค่าการติดตามเว็บ/ลิงก์",
      "crm.portal.manage": "จัดการพอร์ทัลลูกค้าบริษัท",
      "crm.settings.manage": "ตั้งค่าระบบ CRM (pipeline ขั้น เหตุผลที่แพ้)",
      "crm.api.manage": "จัดการคีย์ API ของ CRM",
    },
    // ◂ CRM C1.7
  },
  {
    module: "marketing",
    label: "การตลาด",
    group: "customer",
    actions: {
      "marketing.campaign.create": "สร้างแคมเปญ",
      "marketing.campaign.send": "ส่งแคมเปญออกไปหาลูกค้า",
    },
  },
  {
    module: "inventory",
    label: "คลังสินค้า",
    group: "back",
    actions: {
      "inventory.item.read": "ดูรายการสินค้าในคลัง",
      "inventory.item.create": "เพิ่มสินค้าในคลัง",
      "inventory.item.update": "แก้ไขสินค้าในคลัง",
      "inventory.item.import": "นำเข้าสินค้าจากไฟล์",
      "inventory.location.create": "เพิ่มที่เก็บของ",
      "inventory.movement.receive": "รับของเข้าคลัง",
      "inventory.movement.consume": "เบิก/ตัดสต็อก",
      "inventory.movement.transfer": "ย้ายของระหว่างที่เก็บ",
      "inventory.movement.adjust": "ปรับยอดสต็อก",
      "inventory.lot.expiring": "ดูล็อตที่ใกล้หมดอายุ",
      "inventory.supplier.create": "เพิ่มผู้ขาย",
      "inventory.supplier.update": "แก้ไขผู้ขาย",
      "inventory.po.create": "สร้างใบสั่งซื้อ",
      "inventory.po.order": "ส่งใบสั่งซื้อให้ผู้ขาย",
      "inventory.po.receive": "รับของตามใบสั่งซื้อ",
      "inventory.po.cancel": "ยกเลิกใบสั่งซื้อ",
    },
  },
  {
    module: "hr",
    label: "งานบุคคล",
    group: "back",
    actions: {
      "hr.employee.create": "เพิ่ม/แก้ทะเบียนพนักงาน",
      "hr.attendance.clock": "ลงเวลาเข้า-ออกแทนพนักงาน",
      "hr.leave.request": "ยื่นใบลา",
      "hr.leave.read": "ดูข้อมูลการลาของทั้งร้าน",
      "hr.leave.decide": "อนุมัติ/ปฏิเสธการลา",
      "hr.payadjust.request": "ขอปรับเงินเดือน/เบี้ยเลี้ยง",
      "hr.payadjust.approve": "อนุมัติการปรับเงิน",
      "hr.payadjust.reject": "ปฏิเสธการปรับเงิน",
      "hr.payroll.read": "🔒 ดูเงินเดือนและข้อมูลอ่อนไหว (เลขบัตร ปชช./บัญชีธนาคาร)",
      "hr.payroll.create": "สร้างรอบเงินเดือน",
      "hr.payroll.approve": "อนุมัติรอบเงินเดือน",
      "hr.payroll.pay": "บันทึกจ่ายเงินเดือน",
      "hr.payroll.reverse": "กลับรายการเงินเดือน",
    },
  },
  {
    module: "account",
    label: "บัญชี",
    group: "back",
    actions: {
      // V2 (WO 0.3): แยก "ดู" ออกจาก "สร้าง/แก้" — หน้าอ่านอย่างเดียว (list/detail/print) ใช้ตัวนี้
      // ⚠️ ใครที่มี account.doc.create อยู่เดิม ได้ account.doc.view อัตโนมัติ (ตาราง IMPLIES ใน account/access.ts)
      "account.doc.view": "ดูเอกสารบัญชี",
      "account.doc.create": "สร้าง/แก้เอกสารบัญชี",
      "account.doc.issue": "ออกเอกสารบัญชี (มีผลทางบัญชี)",
      "account.doc.approve": "อนุมัติเอกสารบัญชี",
      "account.doc.void": "ยกเลิกเอกสารบัญชี",
      "account.doc.public_link": "สร้างลิงก์ให้ลูกค้าขอใบกำกับภาษี",
      "account.payment.record": "บันทึกรับ/จ่ายเงิน",
      "account.payment.void": "ยกเลิกการชำระเงิน",
      "account.contact.manage": "จัดการผู้ติดต่อทางบัญชี",
      "account.product.manage": "จัดการสินค้า/บริการทางบัญชี",
      "account.document.manage": "จัดการแฟ้มเอกสารบัญชี",
      "account.settings.manage": "แก้ตั้งค่าระบบบัญชี",
      "account.chart.manage": "จัดการผังบัญชี",
      "account.mapping.manage": "จัดการการผูกบัญชีอัตโนมัติ",
      "account.journal.view": "ดูสมุดรายวัน",
      "account.journal.adjust": "ลงรายการปรับปรุงเอง",
      "account.period.close": "ปิดงวดบัญชี",
      "account.period.reopen": "เปิดงวดบัญชีที่ปิดไปแล้ว",
      "account.tax.view": "ดูรายงานภาษี",
      "account.wht.manage": "จัดการภาษีหัก ณ ที่จ่าย",
      // V2 (WO 5.4) — เหมือน account.period.reopen: ยกเลิกเครื่องหมายนำส่ง ภ.ง.ด. ที่ยื่นแล้ว (สิทธิ์ระดับเจ้าของ)
      "account.wht.unmark": "🔒 ยกเลิกเครื่องหมายนำส่งภาษีหัก ณ ที่จ่าย",
      "account.report.view": "ดูงบการเงิน",
      "account.finance.manage": "จัดการบัญชีธนาคาร/เงินสด",
      "account.asset.manage": "จัดการทะเบียนสินทรัพย์",
      "account.asset.register": "ขึ้นทะเบียนสินทรัพย์",
      "account.asset.dispose": "จำหน่ายสินทรัพย์",
      "account.asset.writeoff": "ตัดจำหน่ายสินทรัพย์",
      "account.cheque.manage": "จัดการเช็ค",
      "account.cheque.deposit": "นำเช็คเข้าธนาคาร",
      "account.cheque.clear": "บันทึกเช็คผ่าน",
      "account.cheque.bounce": "บันทึกเช็คคืน",
      "account.cheque.void": "ยกเลิกเช็ค",
      // V2 (WO 0.3) — ของใหม่ที่เฟส 1+ จะใช้ (SPEC §14.11)
      "account.reconcile": "กระทบยอดธนาคาร",
      "account.contact.merge": "รวมผู้ติดต่อซ้ำ",
      "account.import": "นำเข้าข้อมูลบัญชี",
      "account.approve.limit": "เพดานยอดอนุมัติ",
    },
  },
  {
    module: "approval",
    label: "สายอนุมัติ",
    group: "back",
    actions: {
      "approval.policy.create": "สร้างสายอนุมัติ",
      "approval.policy.update": "แก้ไขสายอนุมัติ",
      "approval.request.decide": "อนุมัติ/ปฏิเสธคำขอ",
    },
  },
  {
    module: "kanban",
    label: "บอร์ดงาน",
    group: "work",
    actions: {
      // 🔴 K1.3: `kanban.board.read` เป็นคีย์ใหม่ — ก่อนหน้านี้ "มีสิทธิ์โมดูล = เห็นทุกบอร์ด"
      //    (รวมบอร์ดเงินเดือน/เรื่องร้องเรียน) · ชั้นที่ 2 (`kanban/access.ts`) ตรวจคีย์นี้เป็นขั้นต่ำ
      //    ผู้ใช้เดิมไม่หลุดสิทธิ์: มีคีย์ `kanban.*` ตัวใดตัวหนึ่งอยู่แล้ว = ได้ read โดยนัย (IMPLIES ในโค้ด ไม่ backfill DB)
      "kanban.board.read": "เห็นบอร์ดงาน",
      "kanban.board.create": "สร้างบอร์ด",
      "kanban.board.rename": "เปลี่ยนชื่อบอร์ด",
      "kanban.board.delete": "ลบบอร์ด",
      "kanban.board.member.manage": "จัดการสมาชิกบอร์ด",
      "kanban.column.create": "เพิ่มคอลัมน์",
      "kanban.column.delete": "ลบคอลัมน์",
      "kanban.card.create": "สร้างการ์ดงาน",
      "kanban.card.update": "แก้ไขการ์ดงาน",
      "kanban.card.move": "ย้ายการ์ดงาน",
      "kanban.card.delete": "ลบการ์ดงาน",
      "kanban.card.comment": "เขียนความเห็นในการ์ด",
      "kanban.card.attach": "แนบไฟล์ในการ์ด",
      "kanban.label.manage": "จัดการป้ายกำกับ",
      "kanban.automation.manage": "ตั้งกฎอัตโนมัติของบอร์ด",
      "kanban.report.view": "ดูรายงานบอร์ดงาน",
      "kanban.template.manage": "จัดการเทมเพลตบอร์ด",
    },
  },
  {
    module: "meeting",
    label: "ห้องคุยภายใน",
    group: "work",
    actions: {
      "meeting.channel.create": "สร้างห้องคุย",
      "meeting.channel.delete": "ลบห้องคุย",
      "meeting.channel.invite": "ชวนคนเข้าห้อง",
      "meeting.channel.join": "เข้าห้องคุย",
      "meeting.channel.leave": "ออกจากห้องคุย",
      "meeting.message.post": "ส่งข้อความในห้องคุย",
      "meeting.message.edit": "แก้ข้อความของตัวเอง",
      "meeting.message.delete": "ลบข้อความ",
    },
  },
  {
    module: "kb",
    label: "คลังความรู้",
    group: "work",
    actions: {
      "kb.article.create": "เพิ่มบทความ",
      "kb.article.update": "แก้ไขบทความ",
    },
  },
  {
    module: "forms",
    label: "ฟอร์ม",
    group: "work",
    actions: {
      "forms.form.create": "สร้างฟอร์ม",
      "forms.form.update": "แก้ไขฟอร์ม",
    },
  },
  {
    module: "calendar",
    label: "ปฏิทินรวม",
    group: "work",
    actions: { "calendar.event.read": "ดูปฏิทินรวมของร้าน" },
  },
  {
    module: "reports",
    label: "รายงาน",
    group: "work",
    actions: {
      "reports.report.run": "ดู/รัน/ส่งออกรายงาน",
      "reports.report.save": "บันทึก/ลบนิยามรายงาน",
    },
  },
  {
    module: "dashboard",
    label: "หน้าแรก",
    group: "work",
    actions: { "dashboard.layout.update": "ปรับหน้าแรกของร้าน" },
  },
  {
    module: "pages",
    label: "หน้าเว็บของร้าน",
    group: "work",
    actions: { "pages.page.manage": "จัดการหน้าเว็บและ widget" },
  },
  {
    module: "ai",
    label: "ผู้ช่วย AI",
    group: "work",
    actions: {
      "ai.chat.send": "คุยกับผู้ช่วย AI (มีค่าใช้จ่ายต่อข้อความ)",
      "ai.schedule.create": "ตั้งงานประจำให้ผู้ช่วย AI",
    },
  },
  {
    module: "automation",
    label: "ระบบอัตโนมัติ",
    group: "work",
    actions: { "automation.rule.create": "สร้าง/แก้กฎอัตโนมัติ" },
  },
  {
    module: "settings",
    label: "ผู้ใช้งานและสิทธิ์",
    group: "admin",
    // ใหม่ในรอบนี้ — ด่านของหน้า /app/settings/staff เอง
    actions: {
      "settings.staff.read": "ดูรายชื่อผู้ใช้งานและสิทธิ์",
      "settings.staff.write": "ให้/แก้/ถอนสิทธิ์การเข้าใช้งานของคนอื่น",
      // SVC R0.5 ▸ ศูนย์เชื่อมต่อ (/app/settings/integrations) — เจ้าของร้านโดยปริยาย · MANAGER ไม่ได้โดยปริยาย · ให้ต่อได้เฉพาะเจ้าของร้าน ◂
      "settings.integrations.manage": "จัดการศูนย์เชื่อมต่อ (วาง/เปลี่ยนคีย์ผู้ให้บริการ · ทดสอบ · ถอดการเชื่อมต่อ)",
      // SVC R0.3 ▸ ค่าตั้งร่วมของเครื่องยนต์ค่าตั้ง (core/settings · defs/payments · defs/messaging) ◂
      "settings.payments.edit": "แก้ค่าตั้งรับเงินและตรวจสลิป",
      "settings.messaging.edit": "แก้ค่าตั้งการส่งข้อความหาลูกค้า",
    },
  },
  // SVC R0.6 ▸ ตรวจสลิปกลาง (src/lib/payment/slip-verify.ts) — ด่าน decideSlip/slipQueue/slipFileUrl ผ่าน evaluate ต่อสาขาของสลิป ·
  //   OWNER ได้ทุกสาขา · MANAGER ได้ในสาขาที่คุม · STAFF ต้องได้คีย์นี้ (หรือ payments.*) ◂
  {
    module: "payments",
    label: "รับเงินและตรวจสลิป",
    group: "sales",
    actions: {
      "payments.slip.review": "ตรวจ/อนุมัติสลิปโอนเงิน",
    },
  },
  {
    module: "systems",
    label: "ทะเบียนระบบของร้าน",
    group: "admin",
    actions: {
      "systems.system.create": "เพิ่ม/เอาระบบออกจากร้าน",
      "systems.unit.update": "แก้ที่อยู่/แผนที่/ข้อมูลสาขา",
      "systems.link.create": "ผูกระบบเข้าด้วยกัน",
      "systems.link.delete": "ยกเลิกการผูกระบบ",
      "systems.reward.create": "เพิ่มของรางวัลในทะเบียน",
      "systems.reward.delete": "ลบของรางวัลในทะเบียน",
    },
  },
  {
    module: "system",
    label: "ทะเบียนระบบ (ผ่านผู้ช่วย AI)",
    group: "admin",
    // ⚠️ ของจริงในโค้ดเป็นแบบนี้: ปุ่มจริงใช้ `systems.system.create` (module "systems")
    //    แต่ข้อเสนอของผู้ช่วย AI (ai/proposals.ts KIND_ACCESS.open_system) ใช้ "system.system.create"
    //    (module "system") ⇒ คนละคีย์ ต้องให้ทั้งคู่ถึงจะทำได้ทั้งสองทาง — รายงานไว้แล้ว ไม่ดัดเงียบ ๆ
    actions: { "system.system.create": "เปิดระบบใหม่ผ่านข้อเสนอของผู้ช่วย AI" },
  },
  {
    module: "api",
    label: "API นักพัฒนา",
    group: "admin",
    actions: {
      "api.key.create": "ออกคีย์ API",
      "api.key.revoke": "เพิกถอนคีย์ API",
    },
  },
  {
    module: "webhook",
    label: "Webhook",
    group: "admin",
    actions: {
      "webhook.endpoint.create": "เพิ่มปลายทาง webhook",
      "webhook.endpoint.update": "แก้ไขปลายทาง webhook",
      "webhook.endpoint.delete": "ลบปลายทาง webhook",
    },
  },
  {
    module: "branding",
    label: "หน้าตาแบรนด์",
    group: "admin",
    actions: { "branding.setting.update": "แก้โลโก้/สี/ชื่อที่แสดง" },
  },
  {
    module: "marketplace",
    label: "ตลาดเทมเพลต",
    group: "admin",
    actions: { "marketplace.template.install": "ติดตั้งเทมเพลตลงร้าน" },
  },
  // TRIPS T0.1 ▸ ทัวร์ · เดย์ทริป · Liveaboard — ค่าตั้งของโดเมน trips (คีย์อื่นของโมดูลเพิ่มในใบของตัวเอง) ◂
  {
    module: "trips",
    label: "ทัวร์และทริป",
    group: "booking",
    actions: {
      "trips.settings.edit": "ตั้งค่าทัวร์",
      "trips.settings.money": "ตั้งค่าทัวร์เรื่องเงิน",
      // TRIPS T0.2 ▸ สินค้า · ตัวเลือก · ประเภทคน · รายการเสริม · เนื้อหา ◂
      "trips.product.view": "ดูสินค้าทัวร์",
      "trips.product.edit": "แก้สินค้าทัวร์",
      "trips.product.publish": "เปิด/ปิดขายและเก็บสินค้าทัวร์",
      // TRIPS T0.3 ▸ รอบ · กฎซ้ำ · ทรัพยากร (ใบสั่ง T0.3 §6) ◂
      "trips.departure.view": "ดูรอบและที่ว่าง",
      "trips.departure.edit": "สร้าง/แก้รอบและกฎซ้ำ",
      "trips.departure.status": "เปิด/ปิดรับ ยืนยันออก และยกเลิกรอบ",
      "trips.resource.edit": "จัดการเรือ รถ ไกด์",
      // ◂ TRIPS T0.3
      // TRIPS L1.2 ▸ เรือ Liveaboard + ผังเรือ (ใบ L1.2 §5 · ดู = vessel.edit ∨ vessel.publish ∨ product.view ∨ departure.view) ◂
      "trips.vessel.edit": "จัดการเรือและผังเรือ",
      "trips.vessel.publish": "เผยแพร่ผังเรือเวอร์ชันใหม่",
      // ── T0.5 pricing ── TRIPS T0.5 ▸ ราคา ฤดูกาล โปรโมชัน · ราคาแก้มือ ◂
      "trips.price.edit": "ตั้งราคา ฤดูกาล และโปรโมชันทัวร์",
      "trips.price.override": "แก้ราคามือในการจอง",
      // ── /T0.5 pricing ──
      // TRIPS T1.10a ▸ นำเข้าจากไฟล์ (ต้องมีสิทธิ์ของงานปลายทางด้วย: สินค้า/ราคา/รอบ) ◂
      "trips.import": "นำเข้าสินค้าและรอบทัวร์จากไฟล์ Excel/CSV",
      // ── T0.4 capacity ── TRIPS T0.4 ▸ ถือ/ขายที่นั่ง · คืน/ย้าย · รายการรอ (ใบสั่ง T0.4 §5) ◂
      "trips.seat.sell": "ถือ/ขายที่นั่งหน้าร้าน",
      "trips.seat.manage": "คืน/ย้ายที่นั่ง และจัดการรายการรอ",
      // ── /T0.4 capacity ──
      // ── T0.6 booking ── TRIPS T0.6 ▸ การจองทัวร์ (ใบสั่ง T0.6 §7) ◂
      "trips.booking.view": "ดูการจองทัวร์",
      "trips.booking.create": "สร้างการจองทัวร์หน้าร้าน",
      "trips.booking.edit": "แก้ไข/เลื่อนวันการจองทัวร์",
      "trips.booking.approve": "อนุมัติหรือปฏิเสธคำขอจองทัวร์",
      "trips.booking.cancel": "ยกเลิกการจองทัวร์ที่ยังไม่ชำระ",
      // ── /T0.6 booking ──
      // ── T0.7 money ── TRIPS T0.7 ▸ รับเงิน · คำขอคืนเงินทัวร์ (ใบสั่ง T0.7 §14) ◂
      "trips.payment.record": "บันทึกรับเงินการจองทัวร์",
      "trips.refund.request": "ยื่นคำขอคืนเงินทัวร์",
      "trips.refund.approve": "อนุมัติหรือปฏิเสธคำขอคืนเงินทัวร์",
      "trips.refund.execute": "บันทึกการโอนคืนเงินทัวร์",
      // ── /T0.7 money ──
      // ── T0.8 passengers ── TRIPS T0.8 ▸ ผู้เดินทาง · ข้อมูลอ่อนไหว · คำขอเจ้าของข้อมูล (ใบสั่ง T0.8 §9 · reveal/health = สิทธิ์แคบ: OWNER หรือระบุตรง) ◂
      "trips.passenger.view": "ดูข้อมูลผู้เดินทาง (ข้อมูลอ่อนไหวปิดบัง)",
      "trips.passenger.edit": "แก้ข้อมูลผู้เดินทาง ส่งลิงก์กรอกเอง และรับเอกสาร",
      "trips.passenger.reveal": "เปิดดูเลขเอกสารเต็ม",
      "trips.passenger.health": "ดูข้อมูลสุขภาพและแบบฟอร์มแพทย์",
      "trips.pdpa.manage": "จัดการคำขอข้อมูลส่วนบุคคลของผู้เดินทาง",
      // ── /T0.8 passengers ──
      // ── T1.7a1 costs ── TRIPS T1.7a1 ▸ รายงาน · ต้นทุนรอบ (cost.view/cost.edit = สิทธิ์แคบ: OWNER/MANAGER หรือระบุตรง · trips.* ไม่นับ) ◂
      "trips.report.view": "ดูรายงานทัวร์ (ยอดขาย อัตราเต็ม ระยะจองล่วงหน้า ช่องทาง)",
      "trips.cost.view": "ดูต้นทุนรอบ คอมมิชชัน และกำไร (ต้องติ๊กเอง — ไม่รวมใน 'ทุกอย่างในหัวข้อนี้' ของทัวร์และทริป)",
      "trips.cost.edit": "บันทึกต้นทุนรอบ (ต้องติ๊กเอง — ไม่รวมใน 'ทุกอย่างในหัวข้อนี้' ของทัวร์และทริป)",
      // ── /T1.7a1 costs ──
      // ── T1.5 ops ── TRIPS T1.5a1 ▸ เช็กอินหน้างาน · ลิงก์ทีมงาน · ปิดทริป · แก้ "ไม่มา" (ใบสั่ง T1.5 §2 · CC :702) ◂
      "trips.ops.checkin": "เช็กอินลูกค้าขึ้นเรือ/ขึ้นรถ และยกเลิกเช็กอิน",
      "trips.ops.share": "ส่งลิงก์ให้ไกด์และคนขับ (ออก/เพิกถอนลิงก์ทีมงาน)",
      "trips.trip.close": "ปิดทริปและยืนยันลูกค้าที่ไม่มา",
      "trips.booking.fix": "แก้การจองที่บันทึกว่า \"ไม่มา\" เป็น \"เดินทางแล้ว\"",
      // ── /T1.5 ops ──
      // ── S1.1 supplier ── TRIPS S1.1a1 ▸ ทะเบียนผู้ให้บริการ (ใบ S1.1 §2.1 · edit ⇒ ดูได้ · ต้นทุนใช้ trips.cost.* แยก) ◂
      "trips.supplier.view": "ดูทะเบียนผู้ให้บริการ",
      "trips.supplier.edit": "เพิ่ม/แก้/เก็บผู้ให้บริการ",
      // ── /S1.1 supplier ──
    },
  },
  // TRIPS A1.1 ▸ ชั้นเอเจนซี่ — ค่าตั้งโดเมน agency (คีย์อื่นของโมดูลเพิ่มในใบของตัวเอง A1.2–A2.5) ◂
  {
    module: "agency",
    label: "เอเจนซี่",
    group: "booking",
    actions: {
      "agency.settings.edit": "ตั้งค่าเอเจนซี่",
      "agency.settings.money": "ตั้งค่าเอเจนซี่เรื่องเงิน",
      // TRIPS A1.2a ▸ ทะเบียนเอเจนซี่ต่อร้าน (ใบสั่ง §12) ◂
      "agency.account.view": "ดูทะเบียนเอเจนซี่",
      "agency.account.invite": "เชิญเอเจนซี่",
      "agency.account.approve": "อนุมัติ/ปฏิเสธใบสมัครเอเจนซี่",
      "agency.account.suspend": "ระงับ/บล็อก/คืนสิทธิ์/ปิดบัญชีเอเจนซี่",
      "agency.account.edit": "แก้ข้อมูลเอเจนซี่ + ผูก CRM",
      "agency.account.money": "แก้ข้อมูลภาษี/บัญชีธนาคารของเอเจนซี่",
      // TRIPS A1.3a ▸ ระดับ · ตารางราคา · ช่วงพิเศษ (ใบสั่ง §10) ◂
      "agency.rate.view": "ดูระดับและราคาของเอเจนซี่",
      "agency.rate.edit": "แก้ระดับ ตารางราคา และช่วงพิเศษของเอเจนซี่",
      "agency.quota.view": "ดูโควตาเอเจนซี่", // TRIPS A1.4a1 ▸ (ใบสั่ง §5.7) ◂
      "agency.quota.edit": "ตั้ง/คืนโควตาและหยุดขายของเอเจนซี่",
      "agency.request.decide": "อนุมัติหรือปฏิเสธคำขอจองของเอเจนซี่", // TRIPS A1.4a2 ▸ (§5.7 · Q-10) ◂
      // TRIPS A1.5a2 ▸ สมุดเงินเอเจนซี่ (ใบสั่ง §5.6 · ส่วน money = อ่อนไหวอัตโนมัติ staff/levels.ts) ◂
      "agency.ledger.view": "ดูสมุดบัญชีและยอดค้างของเอเจนซี่",
      "agency.money.receive": "บันทึกเงินรับจากเอเจนซี่และเติมกระเป๋า",
      "agency.money.refund": "คืนเงินคงเหลือให้เอเจนซี่ (ต้องมีคำอนุมัติ)",
      "agency.money.adjust": "ปรับยอดสมุดเอเจนซี่ (ต้องมีคำอนุมัติ)",
      "agency.money.statement": "สร้าง/ออก/ยกเลิกใบแจ้งยอดเอเจนซี่", // TRIPS A1.6a2 ▸ (ใบ A1.6 §3.3 · R11 · ส่วน money = อ่อนไหวอัตโนมัติ) ◂
      "agency.link.manage": "สร้าง/เพิกถอนลิงก์ขายของเอเจนซี่", // TRIPS A1.8a ▸ (ใบ A1.8 §3.1 · อ่านรายการด้วย agency.account.view) ◂
      "agency.media.manage": "อัปโหลด/แก้/ลบสื่อการขายสำหรับเอเจนซี่", // TRIPS A2.4a ▸ (ใบ A2.4 §2 · อ่านรายการด้วย agency.account.view) ◂
    },
  },
] as const;

// CRM C1.7 ▸ 5 คีย์ตั้งค่าของ CRM ที่ MANAGER ไม่ได้โดยปริยาย (§6.1) — ให้ได้เฉพาะเจ้าของร้าน (ผู้อ่าน: crm/access.ts ·
//   staff/service.ts ด่านห้ามยกระดับ) · `crm.*` ครอบทั้งห้าคีย์ จึงให้ได้เฉพาะเจ้าของร้านเช่นกัน
export const CRM_OWNER_ONLY_KEYS: readonly string[] = [
  "crm.settings.manage",
  "crm.api.manage",
  "crm.object.manage",
  "crm.visibility.manage",
  "crm.team.manage",
];
// ◂ CRM C1.7
// SVC R0.5 ▸ คีย์ที่ "ให้ต่อ" ได้เฉพาะเจ้าของร้าน (ใบสั่ง R0.5 §8 ข้อ 10) — ผู้ที่ไม่ใช่ OWNER (รวม MANAGER ที่ถือคีย์เอง) แจกไม่ได้
//   ผู้อ่าน: staff/service.ts ด่านห้ามยกระดับ · ผู้ตรวจสิทธิ์จริง: core/integrations/service.ts (OWNER หรือคีย์ตรงตัว — `settings.*` ไม่นับ)
export const SETTINGS_OWNER_ONLY_KEYS: readonly string[] = ["settings.integrations.manage"];
// ◂ SVC R0.5

/** ค่าตัวเลขของสิทธิ์ — อ่านผ่าน `permissionValue()` ใน core/rbac.ts */
// วันนี้มีตัวเดียวที่โค้ดจริงอ่าน: account/expense-actions.ts:323
// (`_maxDiscountBp` ที่เขียนไว้ในคอมเมนต์ของ rbac.ts เป็นแค่ตัวอย่าง ไม่มีโค้ดไหนอ่าน — ไม่ใส่)
export const PERMISSION_PARAMS: readonly PermissionParamDef[] = [
  {
    key: "_maxApproveSatang",
    module: "account",
    label: "วงเงินอนุมัติค่าใช้จ่ายสูงสุด",
    group: "back",
    unit: "บาท",
    factor: 100, // เก็บเป็นสตางค์ (ดู account/expense-actions.ts:323)
    hint: "ไม่กรอก = ไม่จำกัดวงเงิน",
  },
  // CRM C1.7 ▸ ค่าตัวเลขของสิทธิ์ CRM (พิมพ์เขียว §6.1) — ผู้อ่าน: deals.ts (ส่วนลด · โอนข้ามทีม) · C3.3 (คอมมิชชัน)
  {
    key: "crm._maxDealDiscountBp",
    module: "crm",
    label: "เพดานส่วนลดในดีลที่ให้ได้เอง",
    group: "customer",
    unit: "%",
    factor: 100, // เก็บเป็น basis point (1% = 100)
    default: 1000, // = DEAL_DISCOUNT_CAP_BP_DEFAULT (10%) — เกินนี้ต้องขออนุมัติ crm.discount
    hint: "ไม่กรอก = 10% · เกินเพดานต้องขออนุมัติ",
  },
  {
    key: "crm._maxCommissionApproveSatang",
    module: "crm",
    label: "วงเงินอนุมัติค่าคอมมิชชันสูงสุด",
    group: "customer",
    unit: "บาท",
    factor: 100,
    hint: "ไม่กรอก = ไม่จำกัดวงเงิน",
  },
  {
    key: "crm._maxReassignPerDay",
    module: "crm",
    label: "จำนวนดีลที่โอนข้ามทีมได้ต่อวัน",
    group: "customer",
    unit: "ดีล",
    hint: "ไม่กรอก = ไม่จำกัด · เกินต้องขออนุมัติ",
  },
  // ◂ CRM C1.7
] as const;

/** ค่าที่เก็บใน DB → ค่าที่โชว์ให้คนกรอก */
export function permissionParamToInput(def: PermissionParamDef, stored: number): number {
  return stored / (def.factor ?? 1);
}

/** ค่าที่คนกรอก → ค่าที่เก็บใน DB */
export function permissionParamToStored(def: PermissionParamDef, input: number): number {
  return Math.round(input * (def.factor ?? 1));
}

export function permissionParam(key: string): PermissionParamDef | undefined {
  return PERMISSION_PARAMS.find((p) => p.key === key);
}

// ─────────────────────────────────────────────────────────────────────────────
// ดัชนีที่คำนวณจากทะเบียน — ห้ามพิมพ์ซ้ำที่อื่น
// ─────────────────────────────────────────────────────────────────────────────

export const PERMISSIONS: readonly PermissionDef[] = MODULE_DEFS.flatMap((m) =>
  Object.entries(m.actions).map(([key, label]) => ({
    key,
    module: m.module,
    label,
    group: m.group,
    ...(m.planned?.includes(key) ? { planned: true as const } : {}),
  })),
);

export type PermissionModuleView = {
  module: string;
  label: string;
  group: PermissionGroupKey;
  /** คีย์ wildcard ของโมดูลนี้ (`<module>.*`) — ติ๊กแล้วได้ทุก action ในโมดูล */
  wildcardKey: string;
  actions: readonly PermissionDef[];
  params: readonly PermissionParamDef[];
};

/** โมดูลทั้งหมดพร้อม action ในนั้น — รูปที่หน้าจอใช้วาดได้ตรง ๆ */
export const PERMISSION_MODULES: readonly PermissionModuleView[] = MODULE_DEFS.map((m) => ({
  module: m.module,
  label: m.label,
  group: m.group,
  wildcardKey: `${m.module}.*`,
  actions: PERMISSIONS.filter((p) => p.module === m.module),
  params: PERMISSION_PARAMS.filter((p) => p.module === m.module),
}));

const BY_KEY = new Map<string, PermissionDef>(PERMISSIONS.map((p) => [p.key, p]));
const PARAM_BY_KEY = new Map<string, PermissionParamDef>(PERMISSION_PARAMS.map((p) => [p.key, p]));
const WILDCARDS = new Map<string, string>(MODULE_DEFS.map((m) => [`${m.module}.*`, m.module]));
const MODULE_LABELS = new Map<string, string>(MODULE_DEFS.map((m) => [m.module, m.label]));

/** ชุดคีย์ที่ยอมให้เขียนลง `Membership.permissions` ได้ (action + wildcard) */
export const PERMISSION_KEYS: ReadonlySet<string> = new Set([
  ...PERMISSIONS.map((p) => p.key),
  ...WILDCARDS.keys(),
]);

/** คีย์นี้เป็นสิทธิ์แบบติ๊กถูก/ผิด ที่ทะเบียนรู้จักไหม (รวม `<module>.*`) */
export function isPermissionKey(key: string): boolean {
  return BY_KEY.has(key) || WILDCARDS.has(key);
}

/** คีย์นี้เป็นค่าตัวเลขของสิทธิ์ที่ทะเบียนรู้จักไหม */
export function isPermissionParamKey(key: string): boolean {
  return PARAM_BY_KEY.has(key);
}

/** โมดูลของคีย์ — ใช้ประกอบ `AccessQuery` ตอนตรวจการยกระดับสิทธิ์ (มิติที่ 3 ของ RBAC) */
export function moduleOfPermissionKey(key: string): string | undefined {
  return BY_KEY.get(key)?.module ?? WILDCARDS.get(key) ?? PARAM_BY_KEY.get(key)?.module;
}

/** คำอธิบายไทยของคีย์ — ไม่รู้จักก็ยังคืนคีย์ดิบ (ไม่ทำหน้าจอว่าง) */
export function permissionLabel(key: string): string {
  const wildcardModule = WILDCARDS.get(key);
  if (wildcardModule) return `ทุกอย่างในระบบ${MODULE_LABELS.get(wildcardModule) ?? wildcardModule}`;
  return BY_KEY.get(key)?.label ?? PARAM_BY_KEY.get(key)?.label ?? key;
}

/** ทะเบียนจัดกลุ่มสำหรับหน้าจอ — เรียงตาม PERMISSION_GROUPS */
export function permissionModulesByGroup(): {
  group: PermissionGroupKey;
  label: string;
  modules: readonly PermissionModuleView[];
}[] {
  return PERMISSION_GROUPS.map((g) => ({
    group: g.key,
    label: g.label,
    modules: PERMISSION_MODULES.filter((m) => m.group === g.key),
  })).filter((g) => g.modules.length > 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// SVC B.11 ▸ ตารางสิทธิ์ต่อบทบาทของระบบจอง (ภาพ จอง 14 · ภาคผนวก ก #65 "ค่าเริ่มตามแม่แบบ")
//   แถว = ป้ายที่เจ้าของเห็น + คีย์จริงในทะเบียนข้างบน · ชุด = แถวที่ติ๊กต่อบทบาท (ระบบมี OWNER/MANAGER/STAFF —
//   LEAD/PROVIDER/CASHIER/ASSISTANT คือ "ชุดสิทธิ์" ของบทบาท STAFF ที่ใช้ผ่าน updateStaffAccess เดิม)
//   🔴 PROVIDER/CASHIER ไม่มีคีย์เงิน (settings.money · service.setDeposit · deposit.refund|waive|forfeit) · ช่างไม่ได้รับ/ยืนยันมัดจำโดยปริยาย
// ─────────────────────────────────────────────────────────────────────────────
export const BOOKING_ROLE_ROWS: readonly { id: string; labelTh: string; keys: readonly string[] }[] = [
  { id: "job.own", labelTh: "เรียก · เริ่ม · เสร็จ งานของตัวเอง", keys: ["booking.job.run"] },
  { id: "job.any", labelTh: "เรียก/ย้ายงานของช่างคนอื่น", keys: ["booking.job.runAny", "booking.queue.operate"] },
  { id: "counter", labelTh: "จองให้ลูกค้า · เช็กอิน · ออกบัตร", keys: ["booking.appointment.create", "booking.checkin", "booking.walkin.create"] },
  { id: "deposit.take", labelTh: "รับมัดจำ · ยืนยันสลิปมัดจำ", keys: ["booking.deposit.record", "booking.deposit.confirm"] },
  { id: "reschedule", labelTh: "ยกเลิกนัด · เลื่อนนัดแทนลูกค้า", keys: ["booking.appointment.reschedule"] },
  { id: "deposit.waive", labelTh: "ยกเว้นมัดจำ / คืนมัดจำ", keys: ["booking.deposit.waive", "booking.deposit.refund"] },
  { id: "deposit.forfeit", labelTh: "ยึดมัดจำเมื่อไม่มา (ระบบทำอัตโนมัติ)", keys: ["booking.deposit.forfeit"] },
  { id: "phone", labelTh: "เห็นเบอร์โทรลูกค้าเต็ม", keys: ["booking.customer.phoneFull"] },
  {
    id: "settings",
    labelTh: "แก้ตั้งค่า · บริการ · ช่าง",
    keys: [
      "booking.settings.edit",
      "booking.settings.money",
      "booking.service.create",
      "booking.service.update",
      "booking.service.setDeposit",
      "booking.staff.create",
      "booking.staff.delete",
      "booking.hours.set",
      "booking.devices.manage",
    ],
  },
  { id: "report", labelTh: "ดูรายงาน · ยอดเงิน", keys: ["booking.report.view"] },
  // SVC B.16 ▸ แถวที่ 11 (ต่อท้าย — แถวเดิมไม่เลื่อน) · ฟิลด์อ่อนไหวยังผ่านนโยบายสมาชิกอีกชั้น ◂
  { id: "notes", labelTh: "เห็นความชอบ/ข้อห้ามลูกค้าบนการ์ดงาน", keys: ["booking.customer.notes"] },
];

export type BookingRolePreset = "LEAD" | "PROVIDER" | "CASHIER" | "ASSISTANT";

const SHOP_PRESET: Partial<Record<BookingRolePreset, readonly string[]>> = {
  LEAD: ["job.own", "job.any", "counter", "deposit.take", "reschedule", "deposit.waive", "deposit.forfeit", "phone", "report", "notes"],
  PROVIDER: ["job.own", "counter", "notes"], // SVC B.16: notes (หมอต้องรู้แรงกด/อาการแพ้ก่อนลงมือ · แคชเชียร์ไม่ได้)
  CASHIER: ["counter", "deposit.take", "reschedule", "phone"],
};

/** ชุดสิทธิ์ (id แถว) ต่อแม่แบบ — ตัดผม = นวด (#65 "เหมือนกัน") · คลินิกเพิ่มผู้ช่วย (ซ่อนจนเฟสคลินิก) */
export const BOOKING_ROLE_PRESETS: Record<"BARBER" | "SPA" | "CLINIC", Partial<Record<BookingRolePreset, readonly string[]>>> = {
  BARBER: SHOP_PRESET,
  SPA: SHOP_PRESET,
  CLINIC: { ...SHOP_PRESET, ASSISTANT: ["counter", "reschedule", "phone"] },
};

/** สิทธิ์ของชุด (ทุกคีย์ใน BOOKING_ROLE_ROWS: true/false) · แม่แบบไม่รู้จัก = BARBER · บทบาทที่แม่แบบไม่มี = false ทุกคีย์ */
export function bookingPresetPermissions(templateKey: string, role: BookingRolePreset): Record<string, boolean> {
  const tpl = templateKey === "SPA" || templateKey === "CLINIC" ? templateKey : "BARBER";
  const rows = new Set(BOOKING_ROLE_PRESETS[tpl][role] ?? []);
  const on = new Set(BOOKING_ROLE_ROWS.filter((r) => rows.has(r.id)).flatMap((r) => r.keys));
  return Object.fromEntries(BOOKING_ROLE_ROWS.flatMap((r) => r.keys).map((k) => [k, on.has(k)]));
}
// ◂ SVC B.11
