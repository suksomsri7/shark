// giftcard/index.ts — facade เดียวที่โมดูลอื่นได้รับอนุญาตให้ import (fitness F2)
//
// 🔴 ห่อบาง ๆ ล้วน: ห้ามมีตรรกะธุรกิจ (ตรรกะอยู่ที่ service.ts)
// 🔴 ผู้เรียกภายในโมดูลเอง (หน้า/action) import ไฟล์ย่อยตรงได้ตามปกติ

export type {
  GiftCardCtx,
  GiftCardSettingsDto,
  GiftCardRowDto,
  GiftCardKpi,
  BalanceDto,
  SellInput,
  SellResult,
  SellRecipient,
  UseInput,
  UseResult,
  ReloadInput,
  CustomerGiftCardDto,
  StaffCard,
  StaffBalanceDto,
  ReissuePinResult,
  AfterCommit,
} from "./service";

export {
  GiftCardNotFoundError,
  GiftCardForbiddenError,
  GiftCardInputError,
  GiftCardStateError,
  GiftCardUnbookedError, // native M5b ◂
  GiftCardTenderError, // POS P2.9 ◂
  type GiftCardTenderCode,
} from "./errors";

// POS P2.9 ▸ บัตรของขวัญ/เครดิตร้านเป็นวิธีชำระ — โมดูลอื่นเรียกผ่าน member facade (member/tender.ts) เท่านั้น ◂
export {
  maskTenderNumber,
  tenderLookup,
  prepareGiftTender,
  recheckGiftTender,
  prepareStoreCreditTender,
  storeCreditCardOf,
  lockTenderCards,
  useTender,
  serviceTenderTax, // TAXOPT F1 ◂ · TAXOPT2 REVIEW-FIX (เดิม serviceVatOnUse) ◂
  type TenderTax,
  serviceTenderOfSale, // TAXOPT F1 ◂
  serviceRestoreOfRefund, // TAXOPT F1 ◂
  isSpecifiedService, // TAXOPT F1 ◂
  useExcludedFromVatOnSale, // TAXOPT2 ◂
  refundTenderUse,
  tenderRefundable,
  refundToCard,
  issueStoreCredit,
  tenderCardInfo,
  tenderEnabled,
  tenderCardNumbers,
  type TenderLookupDto,
} from "./service";

export {
  /** ตั้งค่าบัตรกำนัลของร้าน (ยังไม่เคยตั้ง = ค่าปริยาย) */
  getSettings,
  setSettings,
  /** TAXOPT2 ▸ เจ้าของเลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT ◂ */
  decidePreRegUseVat,
  isPreRegServiceCard,
  PRE_REG_DECISION_MSG,
  preRegUndecidedCount, // TAXOPT2 REVIEW-FIX S3/N4 ◂
  PRE_REG_NO_EVIDENCE_MSG, // TAXOPT2 REVIEW-FIX S2(b) ◂
  preRegCardSaleInfo, // TAXOPT2 REVIEW-FIX S2(b) ◂
  type PreRegSaleInfo,
  SPECIFIED_SERVICE_NEEDS_LINK_MSG, // TAXOPT2 งาน 4 ◂
  /** ขายบัตรใบใหม่ผ่าน POS (ไม่ให้แต้ม · ลงบัญชีเป็นเงินรับล่วงหน้าเมื่อเปิดสวิตช์ผูกบัญชี) */
  sell,
  /** POS HF-GC ▸ ตาข่ายลงบัญชีหนี้สิน 2110 ของบัตรที่ขายแล้ว (idempotent · consumer giftcard.sold เรียก) ◂ */
  ensureGiftCardSalePosted,
  /** ยอดคงเหลือ/สถานะของบัตร — ไม่ต้องใช้ PIN */
  balance,
  /** native M5b — บัตรของระบบสมาชิกนี้จาก id/เลข · ยอดที่หน้าร้านเห็น · ออก PIN ใหม่ */
  staffCard,
  staffBalance,
  reissuePin,
  /** ด่านสาขาของการออก PIN (ไม่ขึ้นกับสวิตช์เห็นทุกสาขา) — `reissuePin` ตรวจเองอยู่แล้ว · ทางเข้าแอปถามก่อนแถวกันซ้ำ */
  mayReissuePin,
  /** ตัดยอดจากบัตร (ใส่ `tx` เพื่อให้อยู่ใน transaction ของบิลผู้เรียก) */
  use,
  /** เติมเงินเข้าบัตรผ่าน POS */
  reload,
  /** โอนเจ้าของบัตรให้สมาชิกอีกคน */
  transfer,
  /** ระงับ/ปลดระงับบัตร (บัตรหาย · สงสัยทุจริต) */
  suspend,
  unsuspend,
  /** คืนยอดกลับบัตรเมื่อบิลที่ใช้บัตรถูกยกเลิก (idempotent) */
  refundUse,
  /** คืนยอดของทุกรายการใช้บัตรในบิลใบหนึ่ง (M2.7 `member.releaseOnVoid` — ผู้เรียกรู้แค่ saleId) */
  refundUsesForSale,
  /** บัตรในมือของสมาชิกคนหนึ่ง — เลขปิดบัง ไม่มี PIN (กระเป๋าสิทธิ์ · LIFF · แผงสิทธิ์หน้าขาย) */
  listForCustomer,
  /** native M5b — ผลเดิมของคีย์กันซ้ำ (ขาย · เติม · ออก PIN) โดยไม่ทำอะไรเพิ่ม */
  soldBy,
  reloadedBy,
  pinReissuedBy,
  /** รายการบัตร + KPI ของหน้าจอ */
  list,
  /** รอบ 17จ — เลขบัตรครบใบ → เลข 8 หลัก (ตัวค้นกับตัวนับเพดานใช้ตัวเดียวกัน) */
  fullCardDigits,
  /** รวมสมาชิกซ้ำ → ย้ายบัตรไปคนที่เก็บไว้ (เรียกจาก member/profile.ts) */
  mergeGiftCards,
  /** ค่าคงที่ของกติกา (หน้าจอ/ข้อความช่วยเหลือใช้ตัวเลขชุดเดียวกับ service) */
  GIFTCARD_MIN_EXPIRY_MONTHS,
  GIFTCARD_PIN_MAX_FAIL,
  GIFTCARD_PIN_LOCK_MINUTES,
  GIFTCARD_SETTINGS_DEFAULT,
  GIFTCARD_VAT_TIMINGS, // TAXOPT F1 ◂
  SPECIFIED_SERVICE_RELOAD_MSG, // TAXOPT F1 ◂
  maskNumber,
} from "./service";

/** native M5b — cron รายวัน: ลงบัญชีรายการขาย/เติมที่ค้าง แล้วกวาดบัตรที่ถึงวันหมดอายุทุกร้าน · รายการที่ค้างลงบัญชีให้อ่าน */
export { expireDue, listUnposted, type UnpostedRow } from "./postings";
/** native M5b รอบแก้ที่สอง — คำสั่งของคนต่อรายการค้าง: ลงเลย · ไม่ต้องลง (ลงเองแล้ว) · ย้อน */
export { postNow, dismissPosting, restorePosting, type PostNowResult } from "./postings";
