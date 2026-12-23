// ─────────────────────────────────────────────────────────────
// ticket/settings/ticket-settings-notes.ts — ส่วนเฉพาะจอค่าตั้งตั๋ว B6 (K1.2 รอบ b2 · ภาพ ledger/design-trips/26-ticket-shop-settings*)
//   pure (ไม่ import อะไร) — จอ + ชุดตรวจ qc-trips-k1.2b2 ใช้ร่วมกัน
//
// ▸ D11 / Q5 (มติผู้คุมรอบ 3): ป้าย "ยังไม่มีผล" = รายการคงที่ในจอ b2 (ไม่แตะทะเบียนกลาง) — ย้ายเข้าทะเบียนเมื่อมีรอบแตะ defs
//   ที่มา: 26-ticket-shop.md §5 D11 (K8 K9 K10 K13 K14 K15 ไม่มีผู้อ่าน · K4 K6 ลง snapshot เท่านั้น) + ภาพ settings #1
//   K7 (vatMode) ใช้กล่อง "ยังไม่มีผลกับใบเสร็จ" แทนป้าย · K12 ไม่ติดป้าย (พฤติกรรมเช็กอินเดิมตรงค่า) · K11 ใช้แล้วใน a2
// ▸ B6 ไทยอย่างเดียว (Q6 · D14) — ทะเบียนค่าตั้งยังไม่มีชื่ออังกฤษ
// ─────────────────────────────────────────────────────────────

/** คีย์ที่ตั้งได้แต่ระบบยังไม่ใช้ → ป้าย "ยังไม่มีผล" (+ บรรทัดอธิบายเมื่อมี) */
export const NOT_IN_EFFECT: Readonly<Record<string, string | null>> = {
  "ticket.change.session": "ยังไม่มีผล: การเปลี่ยนรอบจะมาในรุ่นถัดไป",
  "ticket.cancel.venueCancelRefundPct": "ยังไม่มีผล: การยกเลิกรอบที่มีคนซื้อพร้อมคืนเงินจะมาในรุ่นถัดไป",
  "ticket.tax.invoiceForm": null,
  "ticket.tax.resellerBase": null,
  "ticket.agent.batch": null,
  "ticket.msg.enabled": null,
  "ticket.pdpa.buyerRetentionDays": null,
  "ticket.consumer.withdraw7Days": null,
};

/** คีย์สวิตช์ขายตั๋วไม่ระบุวัน (⚖️ OQ261) */
export const OPEN_DATED_KEY = "ticket.sell.openDatedEnabled";
/** คีย์อักษรนำเลขออเดอร์ (X4 · Q4) */
export const ORDER_PREFIX_KEY = "ticket.sell.orderPrefix";
/** คีย์ VAT ค่าเข้าชม (K7) */
export const VAT_KEY = "ticket.tax.vatMode";

/** คีย์สวิตช์รับสลิปค่าตั๋วออนไลน์ (K1.3 b2a · มติ Q5) */
export const SLIP_KEY = "ticket.sell.slipEnabled";

/** คีย์สวิตช์ขายตั๋วออนไลน์ (K1.3 b2c · มติ Q9) */
export const ONLINE_KEY = "ticket.sell.onlineEnabled";

/** กล่องคำเตือนต่อคีย์ (แสดงทั้งบนการ์ดและตอนแก้) */
export const FIELD_NOTES: Readonly<Record<string, { tone: "legal" | "info"; title: string; body: string }>> = {
  [OPEN_DATED_KEY]: {
    tone: "legal",
    title: "ข้อกฎหมายยังไม่ยืนยัน",
    body: "ปิดอยู่ = สร้างและขายอีเวนต์แบบไม่ระบุวันไม่ได้ · บัตรไม่ระบุวันที่หมดอายุแล้วไม่คืนเงิน และนับวันใช้ได้จากวันซื้อ · เปิดขายจริงเมื่อเจ้าของร้านตรวจเงื่อนไขกับที่ปรึกษากฎหมายแล้วเท่านั้น · ระบบไม่ได้รับรองว่าถูกกฎหมาย",
  },
  [VAT_KEY]: {
    tone: "legal",
    title: "ยังไม่มีผลกับใบเสร็จ",
    body: "ค่านี้จดไว้กับออเดอร์ตั๋ว แต่ใบเสร็จยังออกแบบเดิม · ร้านที่ยกเว้น VAT (ห้องสมุด · พิพิธภัณฑ์ · สวนสัตว์) ควรตรวจกับนักบัญชีก่อนเลือก",
  },
  [ORDER_PREFIX_KEY]: {
    tone: "info",
    title: "ใช้กับออเดอร์จากหน้าเว็บ/ช่องทางออนไลน์",
    body: "ขายหน้าร้านในหน้าอีเวนต์ขึ้นต้น TO เสมอ · ใช้ตัวอักษรภาษาอังกฤษพิมพ์ใหญ่ 1–4 ตัว ห้ามใช้ TR LB ST CR TO (ใช้กับเอกสารชนิดอื่นแล้ว)",
  },
  [ONLINE_KEY]: {
    tone: "info",
    title: "ตรวจบัญชีรับเงินก่อนเปิด",
    body: "ลูกค้าโอนเข้าพร้อมเพย์ของร้าน/หน่วยนี้ · เลขพร้อมเพย์รายสาขาที่ตั้งใน POS ไม่ใช้กับตั๋วออนไลน์ · ยังไม่ตั้งพร้อมเพย์ของร้าน ลูกค้าจะไม่เห็น QR · พนักงานต้องดูว่าเงินเข้าแล้วจึงกดรับเงินเอง",
  },
  [SLIP_KEY]: {
    tone: "info",
    title: "พนักงานต้องตรวจสลิปเองทุกใบ",
    body: "ระบบไม่ได้ตรวจกับธนาคารให้ · ต้องมีคนที่มีสิทธิ์ “ตรวจ/อนุมัติสลิปโอนเงิน” คอยดูแท็บสลิปสม่ำเสมอ · ที่นั่งถูกกันให้ลูกค้าไม่เกิน 120 นาทีหลังส่งสลิป ถ้าไม่มีใครตรวจทันออเดอร์จะถูกยกเลิก และร้านต้องคืนเงินเอง",
  },
};

/** ลำดับหมวดตามภาพ (เมนูซ้าย + การ์ด) — กลุ่มที่ทะเบียนไม่มีจะไม่แสดง */
export const GROUP_ORDER: readonly string[] = ["sell", "types", "change", "cancel", "tax", "agent", "channel", "scan", "msg", "pdpa", "consumer"];
