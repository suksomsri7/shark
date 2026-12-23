// components/ticket-buy/tb-slip.ts — สถานะส่วนสลิปของหน้าออเดอร์ (ตารางฉาก 02b-ticket-slip.md §1) · RUN TRIPS K1.3 b2b · pure
// 🔴 ตัดสินจากผลอ่าน (ออเดอร์ + loadTicketSlip) เท่านั้น — `serr`/`err` ใน URL เป็นคำอธิบายเสริม แก้เองได้และค้างอยู่ได้หลังสถานะเปลี่ยน ⇒ แสดงเฉพาะเมื่อยังจริง

export type TbSlip = { status: string; at: string };
export type TbSlipRead = { ok: true; enabled: boolean; canSubmit: boolean; remaining: number; slip: TbSlip | null } | { ok: false; code: string };
export type TbSlipState = "NONE" | "REJECTED" | "WAITING" | "APPROVED" | "LIMIT" | "CLOSED";

/** เครื่องหมายของสลิปล่าสุด = เวลาส่ง (มิลลิวินาที · แสดงบนจออยู่แล้ว ไม่ใช่ id) · ไม่มีสลิป ⇒ "0" */
export const slipMark = (s: TbSlip | null): string => (s ? String(Date.parse(s.at)) : "0");

/** มีสลิปที่ร้านรับไว้ (ทุกสถานะยกเว้นถูกปฏิเสธ — สถานะที่ไม่รู้จักนับด้วย) ⇒ ห้ามแสดง QR/ปุ่มยกเลิก */
export const slipLive = (s: TbSlip | null): boolean => !!s && s.status !== "REJECTED";

/** ออเดอร์ค้างจ่าย → ฉากของส่วนสลิป · null = ไม่มีส่วนสลิป (ร้านไม่รับสลิปและไม่เคยส่ง) */
export function slipState(slip: TbSlip | null, read: TbSlipRead | null, payCode: string | null): TbSlipState | null {
  if (slip && slipLive(slip)) return slip.status === "APPROVED" || slip.status === "AUTO_APPROVED" ? "APPROVED" : "WAITING";
  if (read?.ok && read.canSubmit) return payCode === "EVENT_CLOSED" ? "CLOSED" : slip ? "REJECTED" : "NONE";
  if (!slip) return null;
  return read?.ok && read.enabled && read.remaining === 0 ? "LIMIT" : "REJECTED";
}

/** `serr` ที่ยังจริงกับสถานะที่อ่านได้ · null = ไม่แสดง · BUSY/EXISTING/SLIP_CONTACT_SHOP พูดถึงสลิปใบหนึ่ง ⇒ ต้องตรงกับใบล่าสุด (`sat` · ไม่มี = "0" ยังไม่เคยมีสลิป) */
export function slipNote(serr: string, sat: string, state: TbSlipState | null, slip: TbSlip | null, read: TbSlipRead | null): string | null {
  if ((serr === "BUSY" || serr === "EXISTING" || serr === "SLIP_CONTACT_SHOP") && (sat || "0") !== slipMark(slip)) return null;
  if (slipLive(slip)) return serr === "EXISTING" && state === "WAITING" ? serr : null;
  if (serr === "UNAVAILABLE") return read?.ok && !read.enabled && !slip ? serr : null;
  if (serr !== "SLIP_CONTACT_SHOP" && serr !== "INVALID" && serr !== "BUSY" && serr !== "RATE_LIMITED") return null;
  return !read?.ok || read.canSubmit ? serr : null; // ส่งต่อไม่ได้แล้ว ⇒ ข้อความของ LIMIT/ปิดรับ ครอบ
}
