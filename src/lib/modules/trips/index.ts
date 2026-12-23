// ─────────────────────────────────────────────────────────────
// modules/trips — facade เดียวที่โมดูลอื่น import (ทัวร์ · เดย์ทริป · Liveaboard) · RUN TRIPS
// 🔴 ส่งออกเป็นรายการชัดเจน (ห้าม export *) · แต่ละใบเพิ่มบล็อกของตัวเอง
// ─────────────────────────────────────────────────────────────

// TRIPS T0.1 ▸ รูป JSON ของคอลัมน์ Json (CC §N.2) ◂
export {
  isYmd,
  tripScheduleRuleSchema,
  tripScheduleExceptionsSchema,
  tripPriceRuleParamsSchema,
  tripDepartureStopSellSchema,
  tripDepartureInsuranceSchema,
} from "./json-schemas";
export type {
  TripScheduleRule,
  TripScheduleExceptions,
  TripPriceRuleParams,
  TripDepartureStopSell,
  TripDepartureInsurance,
} from "./json-schemas";
// ◂ TRIPS T0.1

// TRIPS T0.2 ▸ สินค้า · ตัวเลือก · ประเภทคน · รายการเสริม · เนื้อหาไทย/อังกฤษ (ใบสั่ง ledger/trips-briefs/T0.2.md) ◂
export {
  createProduct,
  updateProduct,
  setProductContent,
  publishProduct,
  unpublishProduct,
  archiveProduct,
  restoreProduct,
  listProducts,
  getProduct,
  getProductBySlug,
  createOption,
  updateOption,
  setOptionActive,
  reorderOptions,
  createPaxType,
  updatePaxType,
  setPaxTypeActive,
  createExtra,
  updateExtra,
  setExtraActive,
  // r2 ▸ ด่าน "ขายได้" ในธุรกรรมของผู้เรียก (T0.3 กฎรอบ/รอบ · T0.5 ราคา) ◂
  assertProductSellableInTx,
  TripProductNotSellableError,
  // TRIPS S1.1a1 ▸ ผูก/เปลี่ยน/ปลดผู้ให้บริการของสินค้าฉบับร่าง ◂
  setProductSupplier,
} from "./products";
export type { ProductSellableCode as TripProductSellableCode } from "./products";
export {
  CONTENT_SECTIONS,
  PROSPECTUS_ITEMS,
  TRIP_PRODUCT_ERROR_CODES,
  PRODUCT_TYPES,
  EXTRA_KINDS,
  EXTRA_BASES,
  TAX_KINDS,
  effectivePaxBand,
  paxTypeForAge,
  localize,
  prospectusChecklist,
} from "./products-core";
export type {
  Ctx as TripProductCtx,
  Fail as TripProductFail,
  TripProductErrorCode,
  I18n as TripI18n,
  I18nText as TripI18nText,
  Localized as TripLocalized,
  ContentSection as TripContentSection,
  ProspectusItem as TripProspectusItem,
  PublishMissing as TripPublishMissing,
  Band as TripPaxBand,
  T27Value as TripChildAgeBand,
  ProductDTO as TripProductDTO,
  OptionDTO as TripOptionDTO,
  PaxTypeDTO as TripPaxTypeDTO,
  ExtraDTO as TripExtraDTO,
  ProductListItem as TripProductListItem,
} from "./products-core";
// ◂ TRIPS T0.2
// ── T0.3 departures ──
// TRIPS T0.3 ▸ รอบ · กฎซ้ำ · สถานะ · ความจุ · ขั้นต่ำ · ปิดรับ · หยุดขาย · ทรัพยากร · งานตามเวลา (ใบสั่ง T0.3 §3) ◂
export {
  DEPARTURE_STATUSES,
  DEPARTURE_TRANSITIONS,
  TRIP_DEPARTURE_ERROR_CODES,
  DEPARTURE_SELL_CHANNELS,
  canTransitionDeparture,
  normalizeTimezone,
  localToUtc,
  utcToLocal,
  weekdayOfYmd,
  addDaysYmd,
  expandSchedule,
  cutoffFor,
  cutoffsFor,
  cutoffAtColumn,
  decisionAtFor,
  needsDecision,
  stopSellBlocks,
  saleBlockReason,
} from "./departures-core";
export type {
  DepartureStatus,
  DepartureActor,
  TripDepartureErrorCode,
  DepartureConflict,
  DepartureFail,
  ScheduleShape,
  ExpandedDay,
  CutoffSpec,
  T6Value,
  T7Value,
  SaleBlockReason,
} from "./departures-core";
export {
  createSchedule,
  updateSchedule,
  pauseSchedule,
  resumeSchedule,
  listSchedules,
  materializeSchedule,
  createDeparture,
  updateDeparture,
  setDepartureCapacity,
  setDepartureStatus,
  cancelDeparture,
  getDeparture,
  listDepartures,
  refreshDeparturePolicy,
  setDepartureStopSell,
  evaluateMinPax,
  // r2 ▸ นิพจน์ SQL เดียวของ "สถานะหลังตัวนับ/ความจุเปลี่ยน" — T0.4 ใช้ตัวนี้ (มติผู้คุม G) ◂
  departureStatusAfterCountersSql,
  departureGuaranteedAtAfterCountersSql,
  departureCountersUnchangedSql,
} from "./departures";
export type { DepartureCountersAfterSql, DepartureDTO, ScheduleItem, MaterializeResult, MaterializeConflict, MinPaxResult, MinPaxFailure, DepartureEventType } from "./departures";
export {
  RESOURCE_KINDS,
  createResource,
  updateResource,
  setResourceActive,
  listResources,
  assignResource,
  unassignResource,
} from "./resources";
export type { TripCtx, TripOpts, ResourceItem } from "./resources";
export { runGenerateDepartures, runMinPaxCheck } from "./jobs";
export type { TripJobOpts, TripJobFailure } from "./jobs";
// ◂ TRIPS T0.3
// ── /T0.3 departures ──

// ── T0.5 pricing ──
// TRIPS T0.5 ▸ ตัวเลือกราคา 8 ขั้น · ฤดูกาล/ราคา/กฎราคา/โค้ดส่วนลด · snapshot + recompute · quote ของ Sellable (ใบสั่ง ledger/trips-briefs/T0.5.md) ◂
export {
  BP_UNIT,
  MICROS_UNIT,
  mulBpHalfUp,
  mulDivHalfUp,
  divCeil,
  divFloor,
  vatOfInclusive,
  vatOfExclusive,
  minorToSatang,
  allocateLastRemainder,
  allocateWithin,
  satangToMinor,
  productLess,
} from "./money-math";
export {
  PRICE_STEPS,
  PRICING_POLICY_KEYS,
  PricingAbort,
  tripPricingInputSchema,
  agencyPricingInputSchema,
  resolveTripPrice,
  priceFingerprint,
  normalizeReason,
  reasonOk,
} from "./pricing-core";
export type {
  PriceStep,
  TripPricingInput,
  AgencyPricingInput,
  AgencyLevel,
  PricedQuote,
  PricedItem,
  PricedTotals,
  CommissionBlock,
  PricingResult,
  PricingWarning,
} from "./pricing-core";
export { toTripsSnapshot, snapshotValue, recomputeFromSnapshot, SnapshotKeyMissing } from "./snapshot";
export type { TripsBookingSnapshot, RecomputeEvent, CancelComputed, CommissionComputed } from "./snapshot";
export {
  loadPricingInput,
  quoteTripLine,
  quoteTrips,
  buildTripBookingSnapshot,
  registerAgencyPricingPort,
  registerTripPromoProvider,
} from "./pricing";
export type { AgencyPricingPort, AgencyPricingQuery, TripPromoProvider, QuoteLineOpts, TripQuoteLine, QuotedRef } from "./pricing";
export { listSeasons, saveSeason, archiveSeason, listPrices, setPrice, removePrice, savePriceRule, setPriceRuleActive } from "./prices";
export type { SeasonDTO, PriceDTO } from "./prices";
export { redeemPromoInTx, redeemPromosInTx, releasePromoInTx } from "./promo";
export type { Redemption as TripPromoRedemptionResult } from "./promo";
export { tripSellable } from "./sellable-impl";
// ── /T0.5 pricing ──
// ── T0.4 capacity ──
// TRIPS T0.4 ▸ ที่ว่าง (R2) · ถือ/แปลง/ปล่อย/คืน/ย้าย · เพดานถือ · ตัวกวาด · รายการรอ · Sellable เฟส 1 (ใบสั่ง ledger/trips-briefs/T0.4.md §3) ◂
export {
  HOLD_STATUSES,
  HOLD_PURPOSES,
  WAITLIST_STATUSES,
  canTransitionHold,
  canTransitionWaitlist,
  publicLeftOf,
  holdExpiresAt,
  sortCapacityRows,
  idemKeyFor,
} from "./capacity-core";
export type { HoldStatus, HoldPurpose, WaitlistStatus, HoldDurations, CounterShape } from "./capacity-core";
// ชั้นในธุรกรรม (capacity.ts · รับ tx ของผู้เรียก · ไม่ขอ connection ที่สอง) — ลำดับล็อก: 0 (ตะกร้า → advisory) → สินค้า SHARE → 1a (เรียง id) → 2a → 2a′ → 2b → 2h
export {
  CapacityAbort,
  expectRows,
  holdCapKeyHash,
  holdRequestHash,
  releaseHoldInTx,
  convertHoldInTx,
  returnSoldInTx,
  moveSoldInTx,
  reserveInTx,
  insertHoldInTx,
  acquireHoldCapInTx,
  rekeyHoldsToContactInTx,
} from "./capacity";
export type { CapacityPolicies, DeparturePolicy, PlaceHoldValue, ConvertValue, ReleaseValue, CountersValue, MoveValue, TripReserveIntent, ExitValue, OfferFailure } from "./capacity";
// ชั้นเปิดธุรกรรมเอง (capacity-service.ts) — ตัวโหลดค่าตั้งรันก่อนเปิด tx แล้วส่งผลให้ *InTx
export {
  loadCapacityPolicies,
  reportCapacityIncident,
  reportOfferFailures,
  getAvailability,
  listAvailability,
  placeHold,
  extendHold,
  releaseHold,
  convertHold,
  returnSold,
  moveSold,
  capacityRowsOf,
} from "./capacity-service";
export type { AvailabilityValue } from "./capacity-service";
export { joinWaitlist, leaveWaitlist, declineWaitlistOffer, offerWaitlist, listWaitlist, onWaitlistTrigger } from "./waitlist";
export type { JoinValue, WaitlistItem } from "./waitlist";
// tripSellable ส่งออกในบล็อก T0.5 ข้างบน (ไฟล์เดียวกัน sellable-impl.ts · รวมสมาชิก T0.4 + quote ของ T0.5)
export { runExpireHolds, runWaitlistOffers } from "./jobs";
export type { CapacityJobOpts, CapacityJobFailure } from "./jobs";
// ◂ TRIPS T0.4
// ── /T0.4 capacity ──

// ── T1.1 screens ──
// TRIPS T1.1 ▸ จอสินค้าทัวร์ (ภาพ 16) · โซนรับส่ง (บริการใหม่ · polygon JSON v1 ชั่วคราว) · จอค่าตั้ง trips (ภาพ 17) · ด่านหน้า/แถบ TRIPS (ใบสั่ง ledger/trips-briefs/T1.1.md) ◂
export {
  PICKUP_ZONE_KINDS,
  PICKUP_ERROR_CODES,
  PICKUP_ZONE_LIMIT,
  pickupZoneInputSchema,
  pickupZonePatchSchema,
  pickupWindowFor,
} from "./pickup-core";
export type { PickupZoneKind, PickupErrorCode, PickupZoneDTO, PickupWindow, PickupAreas } from "./pickup-core";
export { listPickupZones, createPickupZone, updatePickupZone, setPickupZoneActive, reorderPickupZones } from "./pickup";
export type { TripsScreenCtx, TripsFail } from "./pickup";
export { tripsPageGate, loadTripsNav, loadProductListVM, loadProductEditorVM, loadTripsSettingsVM } from "./screens";
export type {
  TripsNavVM,
  ProductListVM,
  ProductListItemVM,
  ProductEditorVM,
  PaxRowVM,
  SeasonRowVM,
  DepartureRowVM,
  ExtraRowVM,
  ExampleVM,
  TripsSettingsVM,
} from "./screens";
export { saveTripsSettings, resetTripsSetting } from "./trips-settings";
// ◂ TRIPS T1.1
// ── /T1.1 screens ──
// ── T0.6 booking ──
// TRIPS T0.6 ▸ การจอง: ถือผ่านตะกร้า · ยืนยันในธุรกรรมเดียว · ผังสถานะ · เลขจอง · อนุมัติ/ยกเลิกก่อนจ่าย · แก้คน/เลื่อนวัน (ใบสั่ง ledger/trips-briefs/T0.6.md) ◂
export {
  BOOKING_STATUSES,
  BOOKING_TERMINAL_STATUSES,
  BOOKING_SOLD_STATUSES,
  BOOKING_UNPAID_STATUSES,
  BOOKING_TRANSITIONS,
  canTransitionBooking,
  initialBookingStatus,
  isBookingStatus,
} from "./state";
export type { BookingStatus, BookingActorKind, BookingTransition, InitialHoldMode, InitialStatusInput, InitialStatusResult } from "./state";
export { contactKeyOf, phoneE164, bookingColumnsFromSnapshot, seatsOfSnapshot, dueNowOfSnapshot } from "./booking-core";
export type { TripHoldRequest, TripConfirmRequest, TripBookNowRequest, TripChangeRequest, BookingColumns, BookingItemColumns } from "./booking-core";
export { BOOKING_CODE_RE, bookingPeriodOf, formatBookingCode, nextSeqInTx, nextBookingCodeInTx } from "./numbering";
export {
  BookingAbort,
  TRIP_PRICE_OVERRIDE_ENTITY,
  tripPriceOverrideEntityId,
  tripsUnexpectedCount,
  bookingPublicToken,
  holdTrips,
  prepareTripConfirm,
  confirmTrips,
  finalizeTripsInTx,
  bookTripsNow,
  getTripBooking,
  listTripBookings,
  transitionBookingInTx,
  cancelTripBooking,
  approveTripBooking,
  changeTripBooking,
  onTripBookingExpired,
} from "./booking";
export type { BookingOpts, PreparedConfirm, PreparedLine, TripBookingDTO } from "./booking";
// ◂ TRIPS T0.6
// ── /T0.6 booking ──

// ── T1.2 departures-screen ──
// TRIPS T1.2 ▸ ปฏิทินรอบและที่ว่าง ฝั่งร้าน (ภาพ 11) · แผงรอบ · ต่ำกว่าขั้นต่ำ → ออกขาดทุน/รวมรอบ/ยกเลิก (ใบสั่ง ledger/trips-briefs/T1.2.md) ◂
export { DEPARTURE_CELL_STATES, departureCellState, calendarWeekDays, calendarMonthDays, defaultWeekStart } from "./departure-view-core";
export type { DepartureCellState } from "./departure-view-core";
export { loadDepartureCalendarVM, loadDeparturePanelVM, loadDepartureSchedulesVM, TRIPS_CALENDAR_DEPARTURE_CAP, TRIPS_CALENDAR_PRODUCT_CAP } from "./departure-screens";
export type {
  DepartureCalendarVM,
  DeparturePanelVM,
  DepartureSchedulesVM,
  DepartureCellVM,
  CalendarProductVM,
  DecisionVM,
  PanelActions,
  PriceRowVM,
  MergeTargetVM,
  ScheduleItemVM,
  CalendarView,
  CalendarFilter,
} from "./departure-screens";
export { decideBelowMin, DEPARTURE_DESK_ERROR_CODES } from "./departure-desk";
export type { DepartureDeskErrorCode, DecideBelowMinResult } from "./departure-desk";
// ◂ TRIPS T1.2
// ── /T1.2 departures-screen ──
// ── T0.7 money ──
// TRIPS T0.7 ▸ เงินฝั่ง trips: งวดจ่าย · รับเงิน · QR พร้อมเพย์ยอดล็อก · คำขอคืนเงิน G.3 · ข้อมูลเอกสาร · ข้อมูลเงินสดรายวัน · งาน trips.paymentDue (ใบสั่ง ledger/trips-briefs/T0.7.md) ◂
export {
  TRIP_TENDERS,
  TRIP_REFUND_STATUSES,
  TRIP_REFUND_OPEN_STATUSES,
  TRIP_REFUND_TRANSITIONS,
  TRIP_REFUND_TRANSITIONS_OPS,
  TRIP_REFUND_ENTITY,
  TRIP_DUE_OPEN_STATUSES,
  tenderGroupOf,
  canTransitionRefund,
  canTransitionRefundOps,
  dueDraftsFromSnapshot,
  allocatePayment,
  receiptVatSatang,
  receiptVatCtxOf,
  bookingStatusAfterPayment,
  refundQuoteFromSnapshot,
  planRefundSlices,
  tripRefundEntityId,
  moneyDocumentOf,
  unavailablePostingPort,
} from "./money-core";
export type {
  TripTender,
  TenderGroup,
  TripRefundStatus,
  DueDraft,
  ReceiptVatCtx,
  DueState,
  PaymentSlice,
  RefundReasonKind,
  RefundQuoteInput,
  RefundQuote,
  ReceiptRow,
  RefundSlice,
  MoneyDocument,
  PostingOutcome,
  TripsPostingPort,
} from "./money-core";
export { ensureTripDuesInTx, listTripDues, recordTripPayment, tripPaymentIntent, tripMoneySummary, tripCashDay } from "./money";
export type { DueRow, TripDueDTO, PaymentEventDTO, PaymentValue, PaymentIntentValue, TripMoneySummary, TripCashDay } from "./money";
export { requestTripRefund, decideTripRefund, withdrawTripRefund, executeTripRefund, getTripRefund, listTripRefunds } from "./refund";
export type { TripRefundDTO, RefundRequestValue, DecideValue, ExecuteValue, RefundMoneyEventDTO, RefundOpts } from "./refund";
export type { CancelOpts } from "./booking";
export { runPaymentDue } from "./jobs";
// ◂ TRIPS T0.7
// ── /T0.7 money ──
// ── T1.3 bookings-screen ──
// TRIPS T1.3 ▸ จอการจองฝั่งร้าน (ภาพ 18): ตัวโหลด รายการ/ค้นหา/ชิป · รายละเอียด · คิวเอกสารเงินรอออก · เงินสดหน้าร้านรายวัน + ตัวช่วยบริสุทธิ์ (ใบสั่ง ledger/trips-briefs/T1.3.md ส่วน a) ◂
export {
  BOOKING_LIST_WHENS,
  BOOKING_LIST_CHIPS,
  BOOKING_ATTENTION_KINDS,
  BOOKING_MONEY_STATES,
  BOOKING_OWES_STATUSES,
  TRIPS_BOOKING_LIST_CAP,
  TRIPS_MONEY_DOCS_CAP,
  TRIPS_CASH_EVENTS_CAP,
  outstandingOf,
  moneyStateOf,
  bookingBadgeOf,
  listWindowOf,
  bookingCodeQuery,
  parseAmountSatang,
  maskPhone,
  intentKey,
} from "./booking-view-core";
export type { BookingAttention, BookingMoneyState, BookingListWhen, BookingListChip, BookingBadgeShape } from "./booking-view-core";
export { loadBookingListVM, loadBookingDetailVM, loadBookingDocsVM, loadCashDayVM } from "./booking-screens";
export type { BookingListVM, BookingRowVM, BookingDetailVM, BookingDocsVM, CashDayVM, BookingUnitVM } from "./booking-screens";
// ◂ TRIPS T1.3
// ── /T1.3 bookings-screen ──
// ── T0.8 passengers ──
// TRIPS T0.8 ▸ ผู้เดินทาง: แบบฟอร์มต่อสินค้า · ลิงก์กรอกเอง · ความยินยอมสุขภาพ (ผู้ปกครองของผู้เยาว์) · เลขเอกสาร/สุขภาพปิดผนึก · เอกสารรับทราบความเสี่ยง · ไฟล์ส่วนตัว + ผู้ดู LINK_CUSTOMER · ลบอัตโนมัติ · คำขอเจ้าของข้อมูล (ใบสั่ง ledger/trips-briefs/T0.8.md) ◂
export {
  PAX_FIELD_KEYS,
  HEALTH_CONSENT_V1,
  resolveFormSpec,
  waiverTemplateHash,
  ageAt,
  minorStatus,
  normalizeDocNumber,
  docLast4Of,
  maskDoc,
  maskDob,
  retentionDueYmd,
  canSeeSensitive,
} from "./passengers-core";
export type { PaxFieldKey, FieldReq, FormSpec, Purpose as TripPassengerPurpose, HealthView as TripPassengerHealthView } from "./passengers-core";
export {
  getTripPassengers,
  ensurePassengerSlots,
  updateTripPassenger,
  setPassengerFormStatus,
  issuePassengerFormLink,
  issueBookingFormLinks,
  revokePassengerFormLink,
  recordWitnessedWaiver,
  uploadPassengerDocumentStaff,
  passengerDocumentUrl,
  revealPassengerData,
  withdrawHealthConsentStaff,
  openPassengerForm,
  submitPassengerForm,
  signPassengerWaiver,
  uploadPassengerDocument,
  withdrawHealthConsent,
  customerDocumentUrl,
  linkCustomerMayOpenFile,
  passengersUnexpectedCount,
  purgeInstant,
} from "./passengers";
export type { PassengerDTO, PublicFormView, PublicFormCtx } from "./passengers";
export { purgeTripPersonalDataForUnit, recordPdpaRequest, listPdpaRequests, resolvePdpaRequest, exportPassengerData } from "./pdpa";
export type { PdpaRequestItem, PurgeUnitResult } from "./pdpa";
export { onBookerPartyErased } from "./pdpa"; // TRIPS W1.2b ▸ ตัวรับการลบลูกค้าของ CRM/สมาชิก (มติ E1) ◂
export { runPdpaPurge } from "./jobs";
// TRIPS T1.8a ▸ ข้อความถึงลูกค้าทริป (ใบ T1.8 §4.10) ◂
export { notifyTripBooking, onTripsNotifyEvent } from "./notify";
export { runCustomerMessages } from "./jobs";
export { TRIPS_MSG_KINDS_A } from "./notify-core";
export type { PdpaPurgeOpts, PdpaPurgeResult } from "./jobs";
// ◂ TRIPS T0.8
// ── /T0.8 passengers ──
// ── T1.4 manifest ──
// TRIPS T1.4 ▸ ใบรายชื่อรายวันของรอบ (ภาพ 12 ส่วนจอใหญ่): ตัวโหลด 2 มุมมอง · ส่งออก CSV · เปิดดูข้อมูลสุขภาพแบบมีบันทึก · บันทึกการพิมพ์ + ตัวช่วยบริสุทธิ์ (ใบสั่ง ledger/trips-briefs/T1.4.md ส่วน a) ◂
export {
  TRIPS_MANIFEST_BOOKING_CAP,
  TRIPS_MANIFEST_PAX_CAP,
  RUN_STOPS_MAX,
  MANIFEST_VIEWS,
  MANIFEST_BOOKING_STATUSES,
  MANIFEST_DOC_STATES,
  MANIFEST_HEALTH_PURPOSES,
  MANIFEST_CSV_COLUMNS,
  parseRunStops,
  manifestDocState,
  csvCell,
  manifestCsv,
  manifestFileName,
} from "./manifest-core";
export type { ManifestVM, ManifestGroupVM, ManifestRowVM, ManifestPaxVM, ManifestView, ManifestDocState, ManifestHealthPurpose, ManifestPaxQty, ManifestExtraQty, ManifestWaiver, RunStop } from "./manifest-core";
export { loadManifestVM, exportManifestCsv, revealManifestHealth, recordManifestPrint } from "./manifest";
export type { ManifestCsvOut, ManifestHealthItem, ManifestHealthOut, ManifestPrintOut } from "./manifest";
// ◂ TRIPS T1.4
// ── /T1.4 manifest ──
// ── T1.4b vehicle plan ──
// TRIPS T1.4b ▸ แผนรถของรอบ: ตัวแก้ (อ่าน) · บันทึกทั้งแผน (CAS) · ค่าเสนอเวลา/จุดรับ · ใบคนขับต่อคัน (ใบสั่ง ledger/trips-briefs/T1.4b.md รอบ a) ◂
export { VEHICLE_PLAN_ERRORS, VEHICLE_PLAN_REASONS, VEHICLE_PLAN_WARNINGS, DRIVER_NAME_MAX, END_PLACE_MAX, VEHICLE_RUNS_MAX, proposeStops, selfDefaultOf } from "./vehicle-plan-core";
export type { VehiclePlanInput, VehiclePlanErrorCode, VehiclePlanReason, Proposal, ProposalSource } from "./vehicle-plan-core";
export { loadVehiclePlanVM, saveVehiclePlan, loadDriverSheetVM } from "./vehicle-plan";
export type { VehiclePlanVM, VehiclePlanFail, VehiclePlanSaved, VehiclePlanWarnings, DriverSheetVM } from "./vehicle-plan";
// ── /T1.4b vehicle plan ──
// ── W1.1 public ──
// TRIPS W1.1 ▸ ตัวอ่านสินค้าทัวร์ของหน้าจองสาธารณะ /book/[shop] (อ่านอย่างเดียว · ผู้เรียก = platform/trips-public หลัง resolve ร้าน · ใบสั่ง ledger/trips-briefs/W1.1.md) ◂
export { findPublicProduct, loadPublicCatalog, loadPublicProduct } from "./public-catalog";
export type { PublicRef, PublicText, PublicCatalog, PublicSlot, PublicPrice, PublicPriceResult, PublicProduct, PublicFound, PublicCatalogQuery, PublicProductQuery, PublicOpts } from "./public-catalog";
// ── /W1.1 public ──
// ── W1.2 public booking ──
// TRIPS W1.2 ▸ ตัวอ่านของเส้นจองหน้าสาธารณะ (ref ↔ id · ตัวเลือก · ตะกร้า/ที่ถือ/การจองจาก tokenHash · อ่านอย่างเดียว · ผู้เรียก = platform/trips-book · ใบสั่ง ledger/trips-briefs/W1.2.md) ◂
export { loadBookCatalog, loadBookDay, loadBookDeparture, findBookBasket, findBookReservation } from "./public-booking";
export type { BookCatalog, BookDaySlot, BookDepartureRow, BookBasketRow, BookReservationRow } from "./public-booking";
export { hhmm as tripsHhmm } from "./departures-core";
// ── /W1.2 public booking ──
export { loadSameDayProducts } from "./public-booking"; // TRIPS W1.4a ▸ ทริปอื่นวันเดียวกันของก้อนรอบเต็ม (อ่านอย่างเดียว) ◂
// ── W1.3 self-service ──
// TRIPS W1.3 ▸ การจองของฉัน: ข้อเท็จจริงของก้อนจัดการ (อ่านอย่างเดียว) · เหตุผลคงที่ของลูกค้า (K16) · หาผลเดิมของฟอร์มเดิม (K5) · ผู้เรียก = platform/trips-self · ใบสั่ง ledger/trips-briefs/W1.3.md ◂
export { findBookSelfFacts } from "./public-booking";
export type { BookSelfFacts } from "./public-booking";
export { findBookDepCancel, type BookDepCancelRow } from "./public-booking"; // TRIPS T1.6b ▸ หน้าลูกค้าหลังร้านยกเลิกรอบ (§5.2) ◂
export { TRIPS_PUBLIC_SELF_REASON, selfReplayOf } from "./booking";
export type { PublicSelf } from "./booking";
export { normalizePartyPhone } from "@/lib/modules/party"; // L4: เทียบเบอร์ด้วยตัว normalise เดียวกับ Party
// ── /W1.3 self-service ──
// ── T1.7a1 costs ──
// TRIPS T1.7a1 ▸ เงินระดับรอบ: ต้นทุนรอบ · กำไรขั้นต้น (ตัวเลขบริหาร) · การ์ดเงินแผงรอบ · จอต้นทุน + ตัวแก้ (ใบสั่ง ledger/trips-briefs/T1.7.md · สิทธิ์ต้นทุนแคบ costAccessOf) ◂
export {
  TRIP_COST_KINDS,
  TRIP_COST_ROWS_MAX,
  TRIP_COST_AMOUNT_MAX,
  TRIP_COST_NOTE_MAX,
  REPORT_LIVE_STATUSES,
  REPORT_PENDING_STATUSES,
  MONEY_COUNTED,
  CHANNEL_GROUPS,
  DEPARTURE_REPORT_STATES,
  MONEY_WARNING_CODES,
  bookingMoneyOf,
  sumMoney,
  profitOf,
  loadFactorBp,
  channelGroupOf,
  departureReportStateOf,
  charterLikeOf,
  costAccessOf,
  parseCostRows,
  costRowsFromForm,
  costContentKey,
} from "./report-core";
export type { BookingMoneyIn, BookingMoney, MoneyTotals, DepartureReportState, TripCostKind, MoneyWarningCode, ChannelGroup } from "./report-core";
export { loadDepartureCostsVM, saveDepartureCosts, departureMoneySummary } from "./costs";
export type { DepartureMoneyVM, DepartureCostsVM, CostRowVM, SavedCosts } from "./costs";
// ◂ TRIPS T1.7a1
// ── /T1.7a1 costs ──

// ── T1.7a2 reports ──
// TRIPS T1.7a2 ▸ รายงานทัวร์ตามช่วงเวลา: 4 แท็บ · ตารางรอบแบ่งหน้า · CSV ข้อมูลล้วน · เพดาน (ใบสั่ง ledger/trips-briefs/T1.7a2.md · สูตรเดียวกับ a1) ◂
export {
  REPORT_TABS,
  REPORT_GROUPS,
  REPORT_BASES,
  REPORT_QUERY_PARAMS,
  REPORT_RANGE_MAX_DAYS,
  REPORT_DAY_GROUP_MAX_DAYS,
  REPORT_PAGE_SIZE,
  REPORT_PAGE_MAX,
  REPORT_PRODUCTS_MAX,
  REPORT_DEPARTURE_CAP,
  REPORT_BOOKING_CAP,
  TRIPS_REPORT_CSV_CAP,
  REPORT_EXPORT_RATE,
  LEAD_BUCKETS,
  REPORT_CSV_COLUMNS,
  REPORT_CSV_COST_COLUMNS,
  bookingMoneyInOfRow,
  reportQueryOf,
  reportRangeOf,
  reportGroupOf,
  reportUtcBoundsOf,
  reportPresetsOf,
  periodKeyOf,
  periodsOf,
  leadDaysOf,
  leadBucketOf,
  medianOf,
  bahtPlain,
  pctPlain,
  reportCsv,
  reportFileName,
} from "./report-core";
export type { BookingMoneyRow, ReportQuery, ReportCell, ReportTab, ReportGroup, ReportBasis, LeadBucketKey } from "./report-core";
export { loadTripReportVM, exportTripReportCsv } from "./reports";
export type { TripReportVM, ReportTotals, ReportPeriodVM, ReportLoadVM, ReportLeadVM, ReportChannelsVM, ReportDepartureRowVM, ReportCsvOut } from "./reports";
// ◂ TRIPS T1.7a2
// TRIPS A2.5a1 ▸ รายงานเอเจนซี่ฝั่งร้าน (แท็บเอเจนซี่ + คอมมิชชัน · ด่านสิทธิ์อยู่ในตัว) ◂
export { loadAgencyReportVM } from "./agency-report";
export { exportAgencyReportCsv, type AgencyReportCsvOut } from "./agency-report-export";
export type { AgencyReportVM, AgencyReportFail, AgencyReportField, AgencyReportOpts } from "./agency-report";
export type { AgencyAgentRow, AgencyAgentSums, AgencyDirectSums, AgencyReconcile, AgencyPayableRow, AgencyPayableSums, AgencyRangeRow, AgencyRangeSums, AgencyReportTab, AgencyQuotaRow, AgencyQuotaSums, AgencyProfitBlock, AgencyProfitGroup, AgencyProfitSums } from "./agency-report-core";
// ── /T1.7a2 reports ──

// ── T1.6a1 cancel-departure ──
// TRIPS T1.6a1 ▸ ร้านยกเลิกรอบที่มีคนจอง (ใบสั่ง ledger/trips-briefs/T1.6.md · a1) — ตัวช่วยบริสุทธิ์ (บริการ/action ยังไม่สร้าง · ดู ledger/wo-notes/trips-T1.6a1.md) ◂
export { CANCEL_KINDS, CANCEL_OUTCOMES, CONSENT_CHANNELS, decideByOf, cancelOptionsOf, cancelOutcomeOf, fullRefundSplitOf } from "./cancel-departure-core";
export type { CancelKind, CancelOutcome, ConsentChannel, CancelReceipt } from "./cancel-departure-core";
export { cancelDepartureWithBookings, resolveCancelledBooking } from "./cancel-departure";
export type { CancelDepartureValue, CancelFail, ResolveValue } from "./cancel-departure";
export { fullRefundQuoteFromReceipts } from "./money-core";
export type { FullRefundQuote } from "./money-core";
// ── T1.6b1 ▸ งานเลยเส้นตาย + กระทบยอดของการ์ดรอบ (ใบ T1.6b §8.2) ◂
export { runDepartureCancelDefault } from "./jobs";
export type { DepartureCancelDefaultOpts, DepartureCancelDefaultResult, DepartureCancelHeldReason } from "./jobs";
export { DEFAULT_GEN_CAP, DEFAULT_COOLDOWN_MS, defaultRefundKeyOf, depCancelReconOf } from "./cancel-departure-core";
export type { DepCancelRecon, DepCancelReconRow } from "./cancel-departure-core";
// ── /T1.6a1 cancel-departure ──

// TRIPS W1.4b ▸ ร้านรับเงินที่ลูกค้าโอนหลังถือที่หมดเวลา (ใบสั่ง ledger/trips-briefs/W1.4b.md · b1 บริการ — จอ = b2) ◂
export { LATE_OUTCOMES, LATE_REASONS, LATE_PAYMENT_PATH, dueNowOf, lateDecisionOf } from "./late-payment-core";
export type { LateOutcome, LateReason, LateFacts, LateDecision, LateDue } from "./late-payment-core";
export { lateSplitOf, remainingReceiptsOf } from "./money-core";
export type { FullRefundPath, LateSplit } from "./money-core";
export { acceptLatePayment, quoteLatePayment, lateStateOf } from "./late-payment";
export type { LatePaymentValue, LateQuoteValue, LateStateValue, LateFail } from "./late-payment";

// TRIPS T1.9 ▸ ตัวช่วยเปิดร้าน 4 ขั้น: บริการ + ตัวเรียงลำดับ (ใบสั่ง ledger/trips-briefs/T1.9.md · a — จอ = b) ◂
export { SETUP_BUSINESS_TYPES, SETUP_ERROR_CODES, SETUP_DEFAULT_ROWS, SETUP_TODO_KEYS, setupStepsOf, setupTodoOf, setupSlugOf, templateChangesOf, differsOf } from "./onboarding-core";
export type { SetupVM, SetupStep, SetupTodoItem, SetupLineVM, SetupErrorCode, SetupBusinessType, TemplateChange } from "./onboarding-core";
export { loadSetupGate, loadSetupVM, applySetupType, createSetupProduct, saveSetupPromptpay, openSetupBooking, previewSetupBooking } from "./onboarding";
export type { SetupPreviewVM } from "./onboarding";
// ◂ TRIPS T1.9

// TRIPS A1.4 ▸ โควตาเอเจนซี่ รอบ a1 (ใบสั่ง ledger/trips-briefs/A1.4.md §5.3 · ผู้กระทำ STAFF/SYSTEM) — ฝั่งโควตาของตัวนับ (quota.ts เจ้าของคำสั่งแหล่งเดียว · Q-9) ·
//   สี่ตัวห่อครึ่งฝั่งรอบ (reserve/unreserve/holdFromReserved/unholdToReserved) เลิกส่งออก (§1.9 · MAJOR-5) · primitive ภายใน (allowAllot · returnAllotSeatsInTx) ไม่ส่งออก ◂
export {
  setAllotmentInTx,
  grantFromBlockInTx,
  releaseAllotmentsInTx,
  pullAllotmentForCounterInTx,
  departureAllotmentsOf,
  departuresForBlock,
  lockDeparturesInTx,
  lockProductForStopSellInTx,
  ALLOTMENT_RELEASED_EVENT,
} from "./quota";
export type { SetAllotmentValue, GrantValue, ReleasedAllotment, ReleaseAllotmentsValue, PullValue, DepartureAllotmentRow, BlockDepartureRow, QuotaOnlyDetails } from "./quota";
export { agentAccountAdmits, releaseAtOf } from "./capacity-core";
export { runReleaseAllotments } from "./jobs";
export type { ReleaseAllotmentsJobResult } from "./jobs";
// TRIPS A1.4a2 ▸ ผู้กระทำ AGENT (§5.3 รอบ a2): ถือ/ขอ/ปล่อย (ctx AGENT ผ่าน parseAgentCtx) · ร้านตัดสินคำขอ/ต่ออายุ · ที่ว่างของเอเจนซี่ · ตัวสำรองคำขอ ◂
export { agentHoldInTx, agentReleaseInTx } from "./capacity";
export type { AgentHoldValue } from "./capacity";
export { decideAgentRequestInTx, extendAgentHoldInTx } from "./quota";
export type { DecideValue as AgentRequestDecideValue } from "./quota";
export { agentSlotsOf } from "./capacity-service";
export type { AgentSlotRow } from "./capacity-service";
export { runRequestsReconcile } from "./jobs";
export type { RequestsReconcileResult } from "./jobs";
// ◂ TRIPS A1.4

// TRIPS A1.5 ▸ สมุดบัญชีเอเจนซี่ รอบ a1 (ใบสั่ง ledger/trips-briefs/A1.5.md §5.3 · มติ §10): ตัวเขียนเดียว (ชนิดที่ร้านบันทึก 4 ชนิด) · คำอนุมัติคืน/ปรับยอด ·
//   ตัวอ่าน · งานกระทบยอด — ตัวเขียนชนิดของการจอง (postBookingLedgerInTx) และตัวคิดบริสุทธิ์ไม่ส่งออกจากที่นี่ (ใช้ภายใน trips · ข้อสอบ import ระดับไฟล์) ◂
export { postAgentLedgerInTx, requestAgentLedgerApproval, verifyAgentLedgerApproval, agentLedgerFactsOf, agentLedgerPageOf, pendingLedgerDocsOf } from "./agent-ledger";
export type { PostLedgerValue, LedgerGuard, ApprovalProof, AgentLedgerFacts, AgentLedgerRow, PendingLedgerDoc } from "./agent-ledger";
export { referenceOk as agentLedgerReferenceOk, REASON_CODES as AGENT_LEDGER_REASON_CODES } from "./agent-ledger-core"; // TRIPS A1.5a2 ▸ ตัวจับ PDPA ตัวเดียว (§14 ข้อ 5) + รายการเหตุ ◂
export { runAgentLedgerReconcile } from "./jobs";
export type { AgentLedgerReconcileResult } from "./jobs";
// TRIPS A1.5a3 ▸ เอเจนซี่ยืนยันการจอง (CREDIT · WALLET · PAY_NOW) · ร้านรับยอดส่ง PAY_NOW · ตัวอ่านเงินของเอเจนซี่ · คำเตือนเลขอ้างอิงซ้ำ (agent-money) ◂
export { prepareAgencyConfirm, confirmAgencyHoldInTx, recordAgencyRemittance, agentMoneyFactsOf, agencyConfirmReplayOf, tripsFailTextOf } from "./agency-booking";
export type { PreparedAgency, AgencyConfirmValue, AgencyRemittanceValue, AgentMoneyFacts } from "./agency-booking";
export { cancelAgencyBooking, AGENCY_CANCEL_TEXT } from "./agency-cancel"; // TRIPS A1.5a4 ◂
export type { AgencyCancelQuote, AgencyCancelValue } from "./agency-cancel";
export { referenceSeenTx as agentLedgerReferenceSeenTx } from "./agent-ledger";
// ◂ TRIPS A1.5
// TRIPS A1.6a1 ▸ ใบแจ้งยอดรายงวดเอเจนซี่ (ใบสั่ง ledger/trips-briefs/A1.6.md · มติรอบ 1–3): สร้าง/ออก/VOID + แคชสถานะ — ผูก/ปลดสมุดอยู่ใน agent-ledger.ts (ไม่ส่งออก) ◂
export { generateStatement, issueStatement, voidStatement, refreshStatementStatusesInTx, STATEMENT_REASON_TH } from "./agent-statement";
export type { GenerateStatementValue, IssueStatementValue, VoidStatementValue } from "./agent-statement";
// TRIPS A1.6a2 ▸ ตัวอ่านใบแจ้งยอด + งานรายวัน — ผู้เรียกได้เฉพาะ agency/agent-money-statement.ts และ trips/jobs.ts (fitness F18.4) ◂
export { statementsPageOf, statementDetailOf, agentAgingRowsOf } from "./agent-statement";
export type { StatementListRow, StatementDetail, AgentAgingRow } from "./agent-statement";
export { runAgentStatements } from "./jobs";
export type { AgentStatementsJobResult } from "./jobs";

// TRIPS W3.2a ▸ โดเมนฝังที่ยืนยันเจ้าของ (ใบ W3.2 §3 · มติ S1–S11 · OC-1…OC-12): บริการเพิ่ม/ลบ/ขอตรวจ · ตัวหาหลักฐาน · งาน trips.embedDomainVerify · VM จอช่องทาง ◂
//   K7: ตัวหาหลักฐาน (verifyEmbedHost) และชนิดที่ฉีดตัวยิงได้ (EmbedVerifyDeps · EmbedDomainJobOpts.deps) ไม่ออกทาง facade —
//   ผู้เรียกผ่าน facade ส่งได้แค่ signal/deadline (ชนิดแคบ) · ชุดตรวจ import ตรงจาก ./embed-domains และ ./jobs
export { addEmbedDomain, removeEmbedDomain, requestEmbedDomainCheck } from "./embed-domains";
export type { AddEmbedDomainValue, RemoveEmbedDomainValue, RequestEmbedCheckValue, EmbedDomainFail, EmbedDomainFailCode, EmbedDomainRowView } from "./embed-domains";
export { normalizeEmbedHost, embedHostProblem, embedProofOf, EMBED_DOMAIN_CAP } from "./embed-domains-core";
export type { EmbedVerifyResult, EmbedDomainStatus, EmbedProof } from "./embed-domains-core";
import { runEmbedDomainChecks as runEmbedDomainChecksWithDeps, type EmbedDomainJobResult } from "./jobs";
export const runEmbedDomainChecks: (now: Date, opts?: { signal?: AbortSignal; deadline?: number }) => Promise<EmbedDomainJobResult> = runEmbedDomainChecksWithDeps;
export type { EmbedDomainJobResult } from "./jobs";
export { loadTripsChannelsVM } from "./channels";
export type { TripsChannelsVM, TripsChannelsDomainVM, TripsChannelsFail } from "./channels";
// ◂ TRIPS W3.2a
// TRIPS T1.10a ▸ นำเข้า Excel/CSV รอบ a (ใบ ledger/trips-briefs/T1.10.md · มติผู้คุม รอบ 1/2): แกนนำเข้า + PRODUCTS + DEPARTURES
//   อัปโหลด → เดาคอลัมน์ → ตรวจแห้ง → ยืนยัน (ทีละ ≤ 100 แถว) → ย้อนทั้งชุด · รายงานแถวผิด CSV · ลบตามกำหนด ◂
export {
  uploadTripImport,
  guessTripImport,
  previewTripImport,
  applyTripImport,
  undoTripImport,
  getTripImport,
  listTripImports,
  tripImportIssuesCsv,
  purgeTripImports,
  loadTripImportVM, // T1.10d ▸ ส่วนอ่านของจอ ◂
  canOpenTripImport,
  canImportTripKind, // T1.10d r2 ▸ ปุ่มทางเข้าต่อชนิด ◂
  tripImportTemplateCsv,
} from "./import";
export type {
  TripImportCtx,
  TripImportOpts,
  TripImportStatus,
  TripImportAction,
  TripImportSeverity,
  TripImportIssue,
  TripImportOptions,
  TripImportSummary,
  TripImportPreviewRow,
  TripImportFail,
  TripImportBlocker,
  TripImportView,
  TripImportUploadResult,
  TripImportPreviewResult,
  TripImportApplyResult,
  TripImportUndoResult,
  TripImportPurgeResult,
  TripImportCaps, // T1.10d ◂
  TripImportScreenVM,
} from "./import";
export { runTripImportPurge } from "./jobs"; // T1.10d ▸ งานลบตามกำหนดของการนำเข้า (รายชั่วโมง) ◂
export type { TripImportPurgeJobResult } from "./jobs";
export { TRIP_IMPORT_FIELDS, TRIP_IMPORT_KINDS } from "./import-fields";
export type { TripImportKind, TripImportFieldKey, TripImportMapping, TripImportField } from "./import-fields";
// ◂ TRIPS T1.10a
// TRIPS A1.8a ▸ ลิงก์ขายของเอเจนซี่ (ใบสั่ง ledger/trips-briefs/A1.8.md · มติรอบ 1–2): "ใช้ได้" ตัวเดียว (agency ใช้ใน port/ตัวแก้หน้าเปิด) · คอมฯ ที่มีผล ·
//   เอเจนซี่ของการจอง (m-6) · ผลของลิงก์ + CSV (ร้าน) — ตัวเขียนแถวคอมฯ ใต้ล็อก/attribution ของตะกร้าไม่ส่งออก (ใช้ใน booking.ts) ◂
export { agentLinkUsable, effectiveLinkCommission, linkCommissionBucket, linkResultRowShown } from "./agency-link-core"; // TRIPS A1.8b รอบแก้ ▸ + linkResultRowShown ◂
export type { AgentLinkFacts, AgentLinkAccountFacts, LinkEffectiveIn } from "./agency-link-core";
export { attributedAgentOf, linkResults, exportLinkResultsCsv, linkBrandOf, bookingLinkBrandOf } from "./agency-link"; // TRIPS A1.8b ▸ + ป้ายเอเจนซี่ของหน้าจอง ◂
export type { LinkResultsCtx, LinkResultsQuery, LinkResultsValue, LinkResultLink, LinkResultRow } from "./agency-link";
// TRIPS A2.1a ▸ ตัวอ่านพอร์ทัลเอเจนซี่ (ผู้เรียก = agency/agent-portal.ts เท่านั้น · fitness F18.5) ◂
export { agentLinkResultsOf } from "./agency-link";
export { agentSalesOf, agentUpcomingOf } from "./agency-portal-read";
export type { AgentPortalReadQuery, AgentSalesValue, AgentUpcomingRow } from "./agency-portal-read";
// TRIPS A2.2a ▸ การจองของฉัน · รายละเอียด · ฟีด · ผู้เดินทางทาง AGENT (ผู้เรียก = agency/agent-portal.ts เท่านั้น · fitness F18.5) ◂
export { agentBookingsOf, agentBookingOf, agentAlertsOf, agentPortalTzOf, agentTodayYmd, agentTimeText, AGENT_ALERT_WINDOWS } from "./agency-portal-read";
export type { AgentBookingsStatus, AgentBookingsCursor, AgentBookingsQuery, AgentBookingRaw, AgentBookingFacts, AgentAlertKind, AgentAlertRaw } from "./agency-portal-read";
// TRIPS A2.3a ▸ ตาราง/ส่งออก (money · holds · counts ของ agentBookingsOf) · โควตาของบัญชี (ผู้เรียก = agency/agent-portal.ts เท่านั้น · fitness F18.5) ◂
export { agentQuotaOf } from "./agency-portal-read";
export type { AgentBookingsMoneyOpts, AgentBookingMoneyRaw, AgentBookingsCounts, AgentBookingsMoneyValue, AgentQuotaRow } from "./agency-portal-read";
export { agentPassengersOf, agentEnsurePassengerSlots, agentSavePassenger } from "./passengers";
export type { AgentPax, AgentPaxFull, AgentPaxLimited, AgentPaxEditable, AgentPaxQuery } from "./passengers";
// TRIPS T1.5a1 ▸ เช็กอินหน้างาน + ลิงก์ทีมงาน + บันทึกไกด์ (ใบ ledger/trips-briefs/T1.5.md §2 §4 §5 · มติผู้คุม รอบ 1–3 · SN-3 SN-5):
//   ไม่มีเงิน · ไม่เปลี่ยนสถานะการจอง · ฝั่งลิงก์ (crew*) เรียกจาก platform/trips-crew.ts เท่านั้นหลังตรวจคุกกี้/จำกัดอัตรา ◂
export { recordCheckinEvents, undoCheckin, loadCheckinRoster, latestCrewReport } from "./ops";
export { submitCrewReportStaff as submitCrewReport } from "./ops";
export { listCrewReports } from "./ops"; // TRIPS T1.5a1 รอบแก้ (MJ-3) ▸ ร้านอ่านบันทึกทุกแถวของรอบ ◂
export type { DriverRosterRow } from "./crew"; // TRIPS T1.5a1 รอบแก้ (MJ-2) ◂
export type { CheckinBatchValue, CheckinItemResult, CheckinRosterRow, CheckinRosterVM, StaffRosterVM, UndoCheckinValue, CrewReportValue, CrewReportView, QrResolver } from "./ops";
export { issueCrewLink, revokeCrewLink, listCrewLinks, crewLinkByToken, crewSessionOf, crewRoster, crewRecordCheckins, crewSubmitReport } from "./crew";
export type { CrewLinkView, IssueCrewLinkValue, CrewRosterVM, CrewSession, CrewSessionResult } from "./crew";
export { CHECKIN_EVENTS_MAX, CHECKIN_REASONS, CHECKIN_RESULTS, CREW_LINK_DEAD_REASONS, CREW_REPORT_TEXT_MAX } from "./ops-core";
export type { CheckinReason, CheckinResult, CrewLinkDeadReason, CrewRole, OpsFail, OpsFailCode } from "./ops-core";
// ◂ TRIPS T1.5a1
// TRIPS T1.5a2 ▸ ปิดทริป + เงิน (ใบ ledger/trips-briefs/T1.5.md §3 · มติผู้คุม รอบ 1–4 · สัญญาชื่อ qc-trips-t1.5a2): ดูตัวอย่าง → ปิด (planHash) · แก้ไม่มา ·
//   ปิดรายการขายหลังปิด · รายการรอปิด · งาน trips.autoClose — ทางของงานต่อรอบ/การจอง (autoClose*/settle*ForJob) ไม่ส่งออก (เรียกจาก jobs.ts เท่านั้น) ◂
export { previewTripClose, closeTrip, confirmNoShowFix, closeLateBooking, listTripsAwaitingClose, AWAITING_REASONS } from "./close";
export type { CloseFail, CloseValue, ClosePreviewValue, ClosePreviewBooking, FixValue, LateCloseValue, AwaitingItem, AwaitingReason } from "./close";
export { runTripAutoClose } from "./jobs";
export type { TripAutoCloseResult } from "./jobs";
// ◂ TRIPS T1.5a2
// TRIPS L1.1 ▸ ผังเรือ Liveaboard (ใบสั่ง ledger/trips-briefs/L1.1.md · มติรอบ 1–2): ตัวคิดบริสุทธิ์ (sortKey · ตรวจผัง · เทียบเวอร์ชันต่อ berthKey) + รูป JSON
//   ใบนี้ไม่มีทางเขียนจากผู้ใช้ (บริการเรือ/ผัง = L1.2) ◂
export { berthSortKey, validatePlan, diffPlans } from "./liveaboard/plan-core";
export type { Plan as VesselPlan, PlanDeck, PlanCabin, PlanBerth, PlanCabinType, PlanIssue, PlanIssueCode, ValidatePlanOptions, PlanDiffRow, PlanDiffKind } from "./liveaboard/plan-core";
export { vesselDeckCanvasSchema, vesselDeckAreasSchema, vesselCabinLayoutSchema, vesselCabinFeaturesSchema } from "./json-schemas";
export type { VesselDeckCanvas, VesselDeckAreas, VesselCabinLayout, VesselCabinFeatures } from "./json-schemas";
// ◂ TRIPS L1.1
// TRIPS L1.2 ▸ บริการเรือ Liveaboard + ผังเรือ รอบ a1 (ใบสั่ง ledger/trips-briefs/L1.2.md · มติรอบ 1–2 · สัญญาชื่อ qc-trips-l1.2a1): เรือ · ประเภทเคบิน · หน้าตาเคบิน ·
//   ร่าง/แม่แบบ/บันทึก/ทิ้ง · เผยแพร่เมื่อไม่มีรอบให้ย้าย (มีรอบ ⇒ REPOINT_NOT_READY · a2 = ตัวตรวจผลกระทบ/ย้ายรอบ/เลิกใช้) ◂
export {
  listVessels,
  getVessel,
  createVessel,
  updateVessel,
  setVesselStatus,
  copyVessel,
  listCabinTypes,
  createCabinType,
  updateCabinType,
  setCabinTypeStatus,
  updateCabinProfile,
  VESSEL_PERM,
} from "./liveaboard/vessel";
export type { VesselDTO, VesselListItem, VesselVersionDTO, CabinTypeDTO, PinnedDepartureDTO } from "./liveaboard/vessel";
export { loadDeckPlanVM, openDraft, saveDraft, applyTemplate, discardDraft, publishVersion, previewImpact, repointDepartures, repointDeparturesSystem, retireVersion } from "./liveaboard/deckplan"; // a2 ▸ ผลกระทบ · ย้ายรอบ · เลิกใช้ ◂
export type { DeckPlanVM } from "./liveaboard/deckplan";
export { VESSEL_ERROR_CODES, VESSEL_MESSAGES, TEMPLATE_SIZES, mapDbError as mapVesselDbError, REPOINT_MAX, unitsForVersion } from "./liveaboard/deckplan-core"; // a2 ▸ unitsForVersion = ตัวสร้างแถวเตียงของ L1.3 (MJ-8) ◂
export type { VesselErrorCode, VesselFail, PlanPayload as VesselPlanPayload } from "./liveaboard/deckplan-core";
// ◂ TRIPS L1.2
// TRIPS L1.3 ▸ ทริป Liveaboard รอบ a1 (ใบสั่ง ledger/trips-briefs/L1.3.md · มติรอบ 1–2 · สัญญาชื่อ qc-trips-l1.3a1 SN-1): ผูกสินค้ากับเรือ
//   (สร้างรอบโหมดเตียงอยู่ใน createDeparture/materializeSchedule เดิม · ตัดสินด้วย TripProduct.vesselId) ◂
export { setProductVessel } from "./liveaboard/trips";
export type { ProductVesselResult, ProductVesselWarning } from "./liveaboard/trips";
// a2 ▸ ราคาเคบิน: ปุ่ม "ใช้ราคาประเภท" (setPrice เคบิน + ตัวเลือกราคารับ cabinTypeId อยู่ใน prices.ts/pricing-core.ts เดิม) ◂
export { applyCabinBasePrices } from "./liveaboard/trip-prices";
export type { ApplyCabinBasePricesResult, CabinBaseSkipReason } from "./liveaboard/trip-prices";
// b ▸ ตัวอ่านจอ Liveaboard (09c D1 D3–D8 · มติรอบ 4 Q2) ◂
export { loadLiveaboardProductVM, previewCabinPrices, loadDepartureBerthVM } from "./liveaboard/trip-views";
export type { LiveaboardProductVM, LiveaboardProductVMResult, LvbVessel, LvbVersion, LvbCabinType, LvbPrice, LvbWarning, CabinPriceCell, CabinPricePreview, CabinPricePreviewResult, DepartureBerthItem, DepartureBerthVMResult } from "./liveaboard/trip-views";
// ◂ TRIPS L1.3
// TRIPS L1.4 ▸ รอบ a1c (ใบ ledger/trips-briefs/L1.4-current.md §3.11): ตัวอ่านผังเตียงของจอร้าน + รูปสาธารณะ (ยังไม่ต่อ route · L1.5) ◂
export { loadBerthMapVM, berthAvailability } from "./liveaboard/berth-map";
export type { BerthMapVM, BerthAvailability, BerthSale } from "./liveaboard/berth-map";
// ◂ TRIPS L1.4
// TRIPS A2.3c ▸ ข้อเท็จจริงของอีเมลแจ้งเอเจนซี่ (ผู้เรียก = agency/agent-notify.ts เท่านั้น · fitness F18.5) ◂
export { agentNotifyFactsOf } from "./agency-portal-read";
export type { AgentNotifyFacts } from "./agency-portal-read";
// TRIPS A2.4c ▸ ข้อเท็จจริงของ webhook ขาออกของเอเจนซี่ (ผู้เรียก = agency/agent-webhooks.ts เท่านั้น · fitness F18.5) ◂
export { agentWebhookFactsOf } from "./agency-portal-read";
export type { AgentWebhookFacts, AgentWebhookRef } from "./agency-portal-read";
