// ─────────────────────────────────────────────────────────────
// modules/trips/public — facade ที่สองแบบบาง: ทางอ่าน/ถือที่/ยืนยันของหน้าจองสาธารณะ `/book` (RUN TRIPS W1.5c · ใบ ledger/trips-briefs/W1.5.md "W1.5c")
// เหตุผล: facade หลัก (index.ts) ส่งออกจอหลังร้าน (booking-screens → staff → calendar → ai → account/ui.tsx) ⇒ หน้าที่มี client component
//   ของ /book ลากชุด chunk ของบัญชีเข้า JS โหลดแรก (V5) · ไฟล์นี้ส่งออกเฉพาะชื่อที่ platform/trips-public · trips-book · trips-self ใช้
// 🔴 ส่งออกเป็นรายการชัดเจน (ห้าม export *) · ห้าม import จอหลังร้าน (*-screens · *-actions) หรือ re-export จาก ./index
// ─────────────────────────────────────────────────────────────
export { findPublicProduct, loadPublicCatalog, loadPublicProduct } from "./public-catalog";
export type { PublicRef, PublicSlot } from "./public-catalog";
export { loadBookCatalog, loadBookDay, loadBookDeparture, findBookBasket, findBookReservation, loadSameDayProducts, findBookSelfFacts, findBookDepCancel } from "./public-booking";
export type { BookCatalog, BookDaySlot, BookDepartureRow, BookReservationRow, BookSelfFacts } from "./public-booking";
export { findPublicLiveaboard, loadBookCabins, loadBookingCabinIds, loadBookBerthRange, findFirstBerthMonth, loadBookReservationLa, type BookCabinRow, type BookBerthDepRow, type BookResLaRow } from "./public-booking"; // TRIPS L1.5a1b ▸ หน้าจองลูกค้าเรือ ◂ · L1.5a2 loadBookBerthRange loadBookReservationLa
export { getAvailability, listAvailability, releaseHold } from "./capacity-service";
export { normalizeTimezone, utcToLocal, hhmm as tripsHhmm } from "./departures-core";
export { bookingPublicToken, holdTrips, confirmTrips, cancelTripBooking, selfReplayOf, TRIPS_PUBLIC_SELF_REASON } from "./booking";
export { outstandingOf } from "./booking-view-core";
export { basketAttributionOf, linkBrandOf, bookingLinkBrandOf } from "./agency-link"; // TRIPS A1.8a ▸ attribution ของตะกร้า (หน้ายืนยันเชื่อค่านี้เท่านั้น · L2) ◂
export { loadPricingInput, quoteTripLine, quoteTrips } from "./pricing";
export { resolveTripPrice } from "./pricing-core";
export { tripPaymentIntent } from "./money";
export { lateStateOf } from "./late-payment";
export { normalizePartyPhone } from "@/lib/modules/party";
