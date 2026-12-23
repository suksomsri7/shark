// ─────────────────────────────────────────────────────────────
// ticket/index.ts — facade โมดูลตั๋ว V2 (RUN TRIPS K1.1) · โมดูลอื่น/แพลตฟอร์มเรียกผ่านไฟล์นี้
//   ticketSellable (Sellable kind "TICKET" · ลงทะเบียนที่ platform/sellables.ts) · expireHolds (งาน ticket.expireHolds)
//   sellView (หน้าซื้อ K1.3) · sessionCounters (จอร้าน K1.2)
// เส้นเดิม (service.ts: createOrder · cancelOrder · markPaid · checkIn …) ยังเรียกตรงจากจอ/AI เดิม — ไม่ย้ายในใบนี้
// ─────────────────────────────────────────────────────────────
export { ticketSellable, sellView, sessionCounters } from "./sellable-impl";
export type { TicketSellView, TicketSessionCounters } from "./sellable-impl";
export { expireHolds } from "./jobs";
// K1.2 a4 (MINOR-12) ▸ ถอด setChannelQuota (ไม่ตรวจสิทธิ์/ไม่ audit) ออกจาก facade — จอ/action ใช้ setChannelQuotaAs · ข้อสอบ import ตรงจาก ./sessions ◂
export type { SetChannelQuotaResult, ChannelQuotaRow } from "./sessions";
export { ticketUnitGate } from "./gate"; // TRIPS K1.2 a2 ◂
export type { TicketScreenCtx, TicketUnitGate } from "./gate";
export { createSessions, updateSession, setSessionStatus, setSessionCapacity, setTypeQuota, setTypeDefaultQuota, setChannelQuotaAs } from "./sessions"; // TRIPS K1.2 a2 ◂
export type { TicketCmdFail } from "./sessions";
export { createOrderAs, updateTicketTypeAs } from "./service"; // TRIPS K1.2 a2 ◂
export { createEventAs, updateEventAs, setEventStatusAs, archiveEventAs, addTicketTypeAs, sellAtCounterAs, markPaidAs, cancelOrderAs, checkInAs } from "./service"; // TRIPS K1.2 a3-0 ◂
export type { CheckInAsResult } from "./service"; // TRIPS K1.2 a3-2 ◂
export type { ExpireHoldsOpts, ExpireHoldsResult } from "./jobs";
export { loadTicketListVM, loadTicketEventVM, listSessionOrders, previewTypeDefaultQuota } from "./screens"; // TRIPS K1.2 a2v ◂
export type { ScreenOpts } from "./screens";
export { validityOf } from "./validity"; // TRIPS K1.2 a2v ◂
export type { Validity, ValidityInput } from "./validity";
// TRIPS K1.3 a1 ▸ หน้าซื้อตั๋วออนไลน์ (ลูกค้าไม่ล็อกอิน · ไม่ throw) + รับเงินระบุ tender ◂
export { publicEventsOf, publicOrderOf, ticketPaymentIntent, releasePublicHold, cancelPublicOrder, publicNamesOf } from "./public-buy";
export type { PublicEventCard, PublicOrderView, PublicCancelReason, PublicOrderSource, TicketPaymentIntent, PublicBuyFail, PublicBuyCode } from "./public-buy";
export type { MarkPaidOpts } from "./service";
export { publicShopContactOf } from "./shop-contact"; // K1.3 b2c ▸ ช่องทางติดต่อร้านบนหน้าลูกค้า ◂
// TRIPS K1.3 c1 ▸ สลิปโอนของออเดอร์ตั๋วออนไลน์ (consumer onTicketSlipApproved/onTicketPaidAfterCancel เรียกจาก outbox-consumers ตรงที่ ./slip) ◂
export { submitTicketSlip, ticketSlipStateOf, TICKET_SLIP_LIMIT, TICKET_SLIP_HOLD_MIN } from "./slip";
export type { TicketSlipCode, TicketSlipFail, TicketSlipFile, TicketSlipOpts, PaidAfterCancelReason } from "./slip";
export type { PublicSlipView } from "./public-buy";
// TRIPS K1.3 c2 ▸ ตัวอ่านสลิปฝั่งร้าน · b2a ▸ คำสั่งของคิว (ตัดสิน = decideTicketSlipAs แล้วผู้เรียกต้อง scheduleDrain) ◂
export { listTicketSlipQueue, ticketSlipFlags, ticketSlipOrderFlags, ticketSlipBlocksPay, listTicketSlipUnapplied, ticketSlipWaitingCount, decideTicketSlipAs, resolveTicketSlipUnapplied, ticketSlipImageAs, markPaidNoSlipAs } from "./slip-review";
export type { TicketSlipCmdFail } from "./slip-review";
export type { TicketSlipQueueItem, TicketSlipUnappliedItem, TicketSlipUnappliedReason } from "./slip-review";
